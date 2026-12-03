import { lstatSync, rmSync } from "node:fs";
import path from "node:path";
import { dropAppsGatewayAdminSessionsFor } from "@llmr/core/agents/claude-apps-gateway/admin-sessions";
import { normalizeClaudeAppsGatewayUrl, removeClaudeAppsGatewaySession } from "@llmr/core/agents/claude-apps-gateway/session-store";
import { ownedAppsGatewayStatus, readAppsGatewayStatus } from "@llmr/core/agents/claude-apps-gateway/status";
import type { OwnedAppsGateway } from "@llmr/core/agents/claude-apps-gateway/supervisor/gateway-process";
import { claimAppsGateway, readAppsGatewayOwner, releaseAppsGateway } from "@llmr/core/agents/claude-apps-gateway/supervisor/ownership";
import { isSameProcess } from "@llmr/core/agents/claude-apps-gateway/supervisor/process-identity";
import { createAppsGatewaySupervisor, type AppsGatewaySupervisor } from "@llmr/core/agents/claude-apps-gateway/supervisor/supervisor";
import { deleteAppsGatewayData, recordAppsGatewayEvent } from "@llmr/core/agents/claude-apps-gateway/supervisor/versions";
import { assertAppsGatewayStateDir, listedAppsGateway, loadAppConfig, removeApiKey, removeAppsGateway } from "@llmr/core/config/config";
import type { AppsGatewayActor, AppsGatewayProcess, AppsGatewayStatus, ManagedAppsGateway } from "@llmr/core/contracts/app";

// `ready` settles once the supervisor this one replaced has let go of the gateway.
type Entry = { gateway: OwnedAppsGateway; ready: Promise<unknown>; supervisor: AppsGatewaySupervisor };

// One supervisor per gateway in this process: two for one gateway would each spawn one.
const supervisors = new Map<string, Entry>();

function isOwned(gateway: ManagedAppsGateway): gateway is OwnedAppsGateway {
  return gateway.mode === "owned";
}

function formatError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function addEntry(gateway: OwnedAppsGateway, ready: Promise<unknown> = Promise.resolve()): Entry {
  const entry = { gateway, ready, supervisor: createAppsGatewaySupervisor(gateway) };
  supervisors.set(gateway.id, entry);
  return entry;
}

// The fields a supervisor starts from. A change of name or onQuit needs no new supervisor.
function sameStart(left: OwnedAppsGateway, right: OwnedAppsGateway): boolean {
  return left.activeVersion === right.activeVersion &&
    left.binaryPath === right.binaryPath &&
    left.forwarderKeyId === right.forwarderKeyId &&
    left.stateDir === right.stateDir;
}

async function ownedRecord(gatewayId: string): Promise<OwnedAppsGateway> {
  const gateway = await listedAppsGateway(gatewayId);
  if (!isOwned(gateway)) throw new Error("This gateway is not run by LLM Router.");
  return gateway;
}

// A supervisor keeps the record it was made with. A new one replaces it once the old one left the gateway running,
// so the new one adopts that gateway instead of starting a second.
function entryFor(gateway: OwnedAppsGateway): Entry {
  const current = supervisors.get(gateway.id);
  if (!current) return addEntry(gateway);
  if (sameStart(current.gateway, gateway)) return current;
  return addEntry(gateway, current.ready.then(() => current.supervisor.stop({ leaveRunning: true })).catch((error) => {
    console.warn(`[apps-gateway] The supervisor of gateway ${gateway.id} could not let go of it: ${formatError(error)}`);
  }));
}

// Safe to call again: a gateway that already has a supervisor is left alone. One failed start stops no other.
export async function startOwnedAppsGateways(gateways: ManagedAppsGateway[]): Promise<void> {
  const starts = gateways.filter(isOwned).filter(({ id }) => !supervisors.has(id)).map((gateway) =>
    addEntry(gateway).supervisor.start().catch((error) => {
      console.error(`[apps-gateway] Gateway ${gateway.id} did not start: ${formatError(error)}`);
    })
  );
  await Promise.all(starts);
}

// Unset onQuit follows the LLM Router that quits: the desktop app stops its gateways and a server leaves them running.
export async function stopOwnedAppsGateways(options: { desktop: boolean }): Promise<void> {
  // Read now, not at boot, so a setting changed since counts.
  const records = new Map((await loadAppConfig()).appsGateways.filter(isOwned).map((gateway) => [gateway.id, gateway]));
  const entries = [...supervisors.entries()];
  supervisors.clear();
  await Promise.all(entries.map(async ([id, entry]) => {
    const onQuit = (records.get(id) ?? entry.gateway).onQuit;
    const leaveRunning = onQuit === "leave" || (onQuit === undefined && !options.desktop);
    await entry.ready;
    await entry.supervisor.stop({ leaveRunning }).catch((error) => {
      console.error(`[apps-gateway] Gateway ${id} did not stop: ${formatError(error)}`);
    });
  }));
}

export async function superviseAppsGateway(gatewayId: string, actor?: AppsGatewayActor): Promise<AppsGatewayProcess> {
  const entry = entryFor(await ownedRecord(gatewayId));
  await entry.ready;
  return entry.supervisor.start(actor);
}

export async function haltAppsGateway(gatewayId: string, actor?: AppsGatewayActor): Promise<AppsGatewayProcess> {
  const entry = supervisors.get(gatewayId) ?? addEntry(await ownedRecord(gatewayId));
  await entry.ready;
  return entry.supervisor.stop({ actor });
}

// With no supervisor here, as under --no-gateway, the row is read and nothing is claimed.
export async function appsGatewayProcessSnapshot(gateway: OwnedAppsGateway): Promise<AppsGatewayProcess> {
  const entry = supervisors.get(gateway.id);
  if (entry) return entry.supervisor.snapshot();
  if (process.platform === "win32") return { state: "unsupported" };
  const owner = await readAppsGatewayOwner(gateway.id);
  if (owner && isSameProcess(owner.ownerPid, owner.ownerStart)) return { ownerPid: owner.ownerPid, state: "owned-elsewhere" };
  return { restarts: 0, since: Date.now(), state: "stopped" };
}

// The status handlers' read: an owned gateway listed at this address that does not answer reads as its process.
export async function readListedAppsGatewayStatus(gatewayUrl: string): Promise<AppsGatewayStatus> {
  const status = await readAppsGatewayStatus(gatewayUrl);
  if (status.state !== "unreachable") return status;
  const url = normalizeClaudeAppsGatewayUrl(gatewayUrl);
  const gateway = (await loadAppConfig()).appsGateways.filter(isOwned).find((item) => item.url === url);
  return gateway ? ownedAppsGatewayStatus(await appsGatewayProcessSnapshot(gateway), status) : status;
}

// The assert compares paths as text, so a gateways folder that is a link to elsewhere would pass it.
function checkStateDir(stateDir: string): void {
  assertAppsGatewayStateDir(stateDir);
  if (lstatSync(path.dirname(stateDir), { throwIfNoEntry: false })?.isSymbolicLink()) {
    throw new Error(`The gateways folder ${path.dirname(stateDir)} is a symbolic link, so nothing was removed.`);
  }
}

// Outside the config write queue: removeAppsGateway runs inside it, and the stop can take the full stop limit.
export async function deleteOwnedAppsGateway(gatewayId: string, actor: AppsGatewayActor = { kind: "operator" }): Promise<void> {
  const gateway = await ownedRecord(gatewayId);
  checkStateDir(gateway.stateDir);
  const entry = supervisors.get(gateway.id) ?? addEntry(gateway);
  await entry.ready;
  // The stop claims, and adopts a gateway that runs with or without a row naming it, so it has a process to end.
  const stopped = await entry.supervisor.stop({ actor });
  if (stopped.state === "owned-elsewhere") {
    throw new Error(`Another LLM Router, pid ${stopped.ownerPid}, runs this gateway, so it was not removed.`);
  }
  // Held again until the folder is gone, so no other LLM Router starts it in between.
  const claim = await claimAppsGateway(gateway.id);
  if (!claim.owned) throw new Error(`Another LLM Router, pid ${claim.by.ownerPid}, took this gateway, so it was not removed.`);
  supervisors.delete(gateway.id);
  await removeAppsGateway(gateway.id);
  await removeClaudeAppsGatewaySession(gateway.url);
  dropAppsGatewayAdminSessionsFor(gateway.url);
  if (gateway.forwarderKeyId) await removeApiKey(gateway.forwarderKeyId);
  await deleteAppsGatewayData(gateway.id);
  await releaseAppsGateway(gateway.id);
  checkStateDir(gateway.stateDir);
  rmSync(gateway.stateDir, { force: true, recursive: true });
  await recordAppsGatewayEvent(gateway.id, { action: "remove", actor, at: new Date().toISOString(), outcome: "Removed the gateway, its config, its secrets and its folder." });
}
