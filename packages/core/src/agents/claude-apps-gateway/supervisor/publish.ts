import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { runAppsGatewayCommand } from "@llmr/core/agents/claude-apps-gateway/supervisor/create";
import { appsGatewayDocumentNeedsLoopback, pickAppsGatewayDocument, renderAppsGatewayConfig } from "@llmr/core/agents/claude-apps-gateway/supervisor/document";
import {
  appsGatewayBinaryMissing,
  appsGatewayEnv,
  appsGatewayFiles,
  findAppsGatewayBinary,
  hideAppsGatewaySecrets,
  type OwnedAppsGateway
} from "@llmr/core/agents/claude-apps-gateway/supervisor/gateway-process";
import { recordAppsGatewayVersionNumber } from "@llmr/core/agents/claude-apps-gateway/supervisor/ownership";
import { publishThroughAppsGatewaySupervisor } from "@llmr/core/agents/claude-apps-gateway/supervisor/registry";
import { type AppsGatewayPublishHandle, readAppsGatewaySecrets } from "@llmr/core/agents/claude-apps-gateway/supervisor/supervisor";
import {
  activateAppsGatewayDraft,
  failAppsGatewayVersion,
  markAppsGatewayCandidate,
  promoteAppsGatewayVersion,
  readActiveAppsGatewayVersion,
  readAppsGatewayCandidateNumber,
  readAppsGatewayVersion,
  recordAppsGatewayBinaryVersion,
  recordAppsGatewayEvent,
  returnAppsGatewayDraft
} from "@llmr/core/agents/claude-apps-gateway/supervisor/versions";
import { loadAppConfig } from "@llmr/core/config/config";
import type { AppsGatewayActor, AppsGatewayDocument, AppsGatewayProcess, AppsGatewayPublishBasis, AppsGatewayPublishResult } from "@llmr/core/contracts/app";
import { publicGatewayEndpoint } from "@llmr/core/gateway/existing-gateway-probe";

export type AppsGatewayPublisher = { actor: AppsGatewayActor; basis: AppsGatewayPublishBasis };
export type AppsGatewayPublishRequest = { number: number; rollbackOf?: number; updatedAt: string };
export type AppsGatewayPreflight = { binaryVersion: string; problems?: undefined } | { problems: string[] };

const commandLimitMs = 10_000;

function formatError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function refused(...problems: string[]): AppsGatewayPublishResult {
  return { outcome: "refused", problems };
}

// Over the stored text, so unlike the version's sha256 it covers the drain time and the secret references.
function documentHash(document: AppsGatewayDocument): string {
  return createHash("sha256").update(JSON.stringify(pickAppsGatewayDocument(document))).digest("hex");
}

// Stops nothing, and writes only in a scratch folder, as the create's check does. A publish never depends on
// --check, so it runs only when the binary's help lists it.
export async function preflightAppsGatewayVersion(
  gateway: OwnedAppsGateway,
  document: AppsGatewayDocument,
  limitMs = commandLimitMs
): Promise<AppsGatewayPreflight> {
  const binary = findAppsGatewayBinary(gateway);
  if (!binary) return { problems: [appsGatewayBinaryMissing(gateway)] };
  const llmrBaseUrl = document.upstream.kind === "llmr" ? publicGatewayEndpoint(await loadAppConfig()) : undefined;
  const { envNames, yaml } = renderAppsGatewayConfig(document, { llmrBaseUrl });
  const secrets = await readAppsGatewaySecrets(gateway, envNames);
  if (secrets.missing) return { problems: [secrets.missing] };
  const scratch = mkdtempSync(path.join(os.tmpdir(), "llmr-apps-gateway-preflight-"));
  try {
    const files = appsGatewayFiles(scratch);
    for (const dir of [files.homeDir, files.claudeDir]) mkdirSync(dir, { mode: 0o700 });
    const plainEnv = appsGatewayEnv(files, {}, process.env, { loopback: false });
    const version = await runAppsGatewayCommand(binary, ["--version"], plainEnv, limitMs);
    if (!version.ok) return { problems: [`${binary} --version failed: ${version.output.trim()}`] };
    const help = await runAppsGatewayCommand(binary, ["gateway", "--help"], plainEnv, limitMs);
    if (help.ok && help.output.includes("--check")) {
      writeFileSync(files.configFile, yaml, { mode: 0o600 });
      const env = appsGatewayEnv(files, secrets.values, process.env, { loopback: appsGatewayDocumentNeedsLoopback(document, { llmrBaseUrl }) });
      const check = await runAppsGatewayCommand(binary, ["gateway", "--config", files.configFile, "--check", "config"], env, limitMs);
      const lines = hideAppsGatewaySecrets(Object.values(secrets.values))(check.output).split("\n").filter((line) => line.trim());
      if (!check.ok) return { problems: lines.length > 0 ? lines : [`${binary} gateway --check config failed and wrote nothing.`] };
    }
    return { binaryVersion: version.output.trim() };
  } finally {
    rmSync(scratch, { force: true, recursive: true });
  }
}

// One queued act of the gateway's supervisor, so no start or stop runs between the trial and the swap.
export function publishAppsGatewayVersion(
  gatewayId: string,
  request: AppsGatewayPublishRequest,
  resolvePublisher: (process: AppsGatewayProcess) => Promise<AppsGatewayPublisher>
): Promise<AppsGatewayPublishResult> {
  return publishThroughAppsGatewaySupervisor(gatewayId, (gateway, handle) => runPublish(gateway, request, resolvePublisher, handle));
}

async function runPublish(
  gateway: OwnedAppsGateway,
  { number, rollbackOf, updatedAt }: AppsGatewayPublishRequest,
  resolvePublisher: (process: AppsGatewayProcess) => Promise<AppsGatewayPublisher>,
  handle: AppsGatewayPublishHandle
): Promise<AppsGatewayPublishResult> {
  const version = await readAppsGatewayVersion(gateway.id, number);
  if (!version) return refused(`The gateway has no version ${number}.`);
  if (version.state !== "draft") return refused(`Version ${number} is ${version.state}, and only the draft is published. Copy it into the draft to publish it again.`);
  if (Date.parse(version.updatedAt) !== Date.parse(updatedAt)) return refused("The draft changed since you opened it.");

  const current = handle.process();
  if (current.state === "owned-elsewhere") return refused(`Another LLM Router, pid ${current.ownerPid}, runs this gateway.`);
  if (current.state === "unsupported") return refused("LLM Router does not run a gateway on Windows.");
  if (current.state === "stopped") return refused("Start the gateway to publish.");
  let publisher: AppsGatewayPublisher;
  try {
    publisher = await resolvePublisher(current);
  } catch (error) {
    return refused(formatError(error));
  }

  const preflight = await preflightAppsGatewayVersion(gateway, version.document);
  if (preflight.problems) return refused(...preflight.problems);
  const active = await readActiveAppsGatewayVersion(gateway.id);
  if (!active) return refused("This gateway has no active version.");
  const hash = documentHash(version.document);
  // Never throws: the answer stands when its event cannot be written.
  const record = (result: "published" | "failed" | "outage", outcome: string) => recordAppsGatewayEvent(gateway.id, {
    action: rollbackOf === undefined ? "publish" : "rollback",
    actor: publisher.actor,
    at: new Date().toISOString(),
    basis: publisher.basis,
    detail: JSON.stringify({ document: hash, result }),
    outcome,
    version: number
  }).catch(warn(gateway, "could not record its event"));

  // The same stored document as the active version, which the running gateway was started on.
  if (current.state === "running" && hash === documentHash(active.document)) {
    try {
      await activated(gateway, number, activateAppsGatewayDraft(gateway.id, number, updatedAt));
    } catch (error) {
      return refused(formatError(error));
    }
    await recordAppsGatewayVersionNumber(gateway.id, number).catch(warn(gateway, "could not name the version on the marker"));
    await record("published", `Published version ${number} with no restart: the gateway already runs its file.`);
    return { checks: [], outcome: "published", restarted: false, version: number };
  }

  try {
    await markAppsGatewayCandidate(gateway.id, number, updatedAt);
  } catch (error) {
    return refused(formatError(error));
  }
  let swapping = false;
  try {
    const trial = await handle.trial(version);
    if (!trial.ok) {
      // The active version's trial tells a bad version from a broken environment (the store, the binary), which fails
      // both: an outage.
      const activeTrial = await handle.trial(active);
      if (!activeTrial.ok) {
        await returnAppsGatewayDraft(gateway.id, number);
        await record("outage", `Version ${number} and the active version ${active.number} both failed their trial. Nothing was stopped.`);
        return { lines: [...trial.lines, ...activeTrial.lines], outcome: "outage", version: number };
      }
      await failAppsGatewayVersion(gateway.id, number, trial.lines);
      await record("failed", `Version ${number} failed its trial. Nothing was stopped.`);
      return { lines: trial.lines, outcome: "failed", version: number };
    }

    swapping = true;
    const swapped = await handle.swap({ document: version.document, number }, active);
    if (swapped.outcome === "ready") {
      await activated(gateway, number, promoteAppsGatewayVersion(gateway.id, number));
      swapping = false;
      await recordAppsGatewayBinaryVersion(gateway.id, number, preflight.binaryVersion).catch(warn(gateway, "could not record the binary's version"));
      await record("published", `Published version ${number}. ${swapped.started}`);
      return { checks: [], outcome: "published", restarted: true, version: number };
    }
    if (swapped.outcome === "restored") {
      await failAppsGatewayVersion(gateway.id, number, swapped.lines);
      if (swapped.started) await recordAppsGatewayBinaryVersion(gateway.id, active.number, preflight.binaryVersion).catch(warn(gateway, "could not record the binary's version"));
      await record("failed", `Version ${number} failed after its trial, and version ${active.number} runs. ${swapped.started ?? "The running gateway was not touched."}`);
      return { lines: swapped.lines, outcome: "failed", version: number };
    }
    await returnAppsGatewayDraft(gateway.id, number);
    await record("outage", `Version ${number} failed after its trial, and version ${active.number} did not start again. A restart is due.`);
    return { lines: [...swapped.lines, ...swapped.restoreLines], outcome: "outage", version: number };
  } catch (error) {
    // The draft goes back first, so the start inside the recovery finds no candidate. The state is read from the store,
    // because a change can commit before its read-back fails.
    await readAppsGatewayCandidateNumber(gateway.id)
      .then((left) => (left === number ? returnAppsGatewayDraft(gateway.id, number) : undefined))
      .catch(warn(gateway, "could not return its draft"));
    if (swapping) await handle.recover().catch(warn(gateway, "could not start its active version again"));
    throw error;
  }
}

// The change commits before its read-back, so a version found active after an error was published.
async function activated(gateway: OwnedAppsGateway, number: number, change: Promise<unknown>): Promise<void> {
  try {
    await change;
  } catch (error) {
    const state = await readAppsGatewayVersion(gateway.id, number).then((version) => version?.state, () => undefined);
    if (state !== "active") throw error;
    warn(gateway, "could not read back the version it activated")(error);
  }
}

function warn(gateway: OwnedAppsGateway, what: string): (error: unknown) => void {
  return (error) => console.warn(`[apps-gateway] A publish of gateway ${gateway.id} ${what}: ${formatError(error)}`);
}
