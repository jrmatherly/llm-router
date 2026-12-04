import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { type ClaudeAppsGatewayAdminSession, gatewayRequest, type GatewayRequestOptions, normalizeClaudeAppsGatewayUrl } from "@llmr/core/agents/claude-apps-gateway/session-store";
import { errorMessage, readAppsGatewayVersion as readLiveAppsGatewayVersion } from "@llmr/core/agents/claude-apps-gateway/status";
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
  copyAppsGatewayVersionToDraft,
  failAppsGatewayVersion,
  markAppsGatewayCandidate,
  promoteAppsGatewayVersion,
  readActiveAppsGatewayVersion,
  readAppsGatewayCandidateNumber,
  readAppsGatewayDraft,
  readAppsGatewayVersion,
  recordAppsGatewayBinaryVersion,
  recordAppsGatewayEvent,
  returnAppsGatewayDraft
} from "@llmr/core/agents/claude-apps-gateway/supervisor/versions";
import { loadAppConfig } from "@llmr/core/config/config";
import type {
  AppsGatewayActor,
  AppsGatewayDocument,
  AppsGatewayPreflight,
  AppsGatewayProcess,
  AppsGatewayPublishBasis,
  AppsGatewayPublishCheck,
  AppsGatewayPublishDetail,
  AppsGatewayPublishResult
} from "@llmr/core/contracts/app";
import { publicGatewayEndpoint } from "@llmr/core/gateway/existing-gateway-probe";

// `session` is the publisher's own, which the checks after a promotion ask with.
export type AppsGatewayPublisher = { actor: AppsGatewayActor; basis: AppsGatewayPublishBasis; session?: ClaudeAppsGatewayAdminSession };
export type AppsGatewayPublishRequest = { number: number; rollbackOf?: number; updatedAt: string };

const commandLimitMs = 10_000;
const checkRequestOptions: GatewayRequestOptions = { maxBytes: 65536, redirect: "manual", timeoutMs: 5000 };
const signedOut = "No one is signed in.";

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
    const liveVersion = await readLiveAppsGatewayVersion(gateway.url);
    return { binaryPath: binary, binaryVersion: version.output.trim(), ...(liveVersion ? { liveVersion } : {}) };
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

// The copy and its publish are one act, and the publisher is resolved before the copy, so a caller who may not publish,
// or who saw another draft, leaves the draft as it was.
export function rollbackAppsGatewayVersion(
  gatewayId: string,
  { draftUpdatedAt, number }: { draftUpdatedAt?: string; number: number },
  resolvePublisher: (process: AppsGatewayProcess) => Promise<AppsGatewayPublisher>
): Promise<AppsGatewayPublishResult> {
  return publishThroughAppsGatewaySupervisor(gatewayId, async (gateway, handle) => {
    const source = await readAppsGatewayVersion(gateway.id, number);
    if (!source) return refused(`The gateway has no version ${number}.`);
    if (source.state !== "superseded") return refused(`Version ${number} is ${source.state}, and only a superseded version is rolled back to.`);
    const draft = await readAppsGatewayDraft(gateway.id);
    const sawDraft = draft === undefined ? draftUpdatedAt === undefined : draftUpdatedAt !== undefined && Date.parse(draft.updatedAt) === Date.parse(draftUpdatedAt);
    if (!sawDraft) return refused("The draft changed since you opened it.");
    const resolved = await publisherIn(handle.process(), resolvePublisher);
    if ("outcome" in resolved) return resolved;
    const copy = await copyAppsGatewayVersionToDraft(gateway.id, number, `Rollback to version ${number}`, resolved.actor);
    return runPublish(gateway, { number: copy.number, rollbackOf: number, updatedAt: copy.updatedAt }, async () => resolved, handle);
  });
}

// The refusals by the gateway's state come first, so the resolver judges a gateway a publish can reach.
async function publisherIn(
  current: AppsGatewayProcess,
  resolvePublisher: (process: AppsGatewayProcess) => Promise<AppsGatewayPublisher>
): Promise<AppsGatewayPublisher | AppsGatewayPublishResult> {
  if (current.state === "owned-elsewhere") return refused(`Another LLM Router, pid ${current.ownerPid}, runs this gateway.`);
  if (current.state === "unsupported") return refused("LLM Router does not run a gateway on Windows.");
  if (current.state === "stopped") return refused("Start the gateway to publish.");
  try {
    return await resolvePublisher(current);
  } catch (error) {
    return refused(formatError(error));
  }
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
  const publisher = await publisherIn(current, resolvePublisher);
  if ("outcome" in publisher) return publisher;

  const preflight = await preflightAppsGatewayVersion(gateway, version.document);
  if (preflight.problems) return refused(...preflight.problems);
  const active = await readActiveAppsGatewayVersion(gateway.id);
  if (!active) return refused("This gateway has no active version.");
  const hash = documentHash(version.document);
  // Never throws: the answer stands when its event cannot be written.
  const record = (result: AppsGatewayPublishDetail["result"], outcome: string) => recordAppsGatewayEvent(gateway.id, {
    action: rollbackOf === undefined ? "publish" : "rollback",
    actor: publisher.actor,
    at: new Date().toISOString(),
    basis: publisher.basis,
    detail: JSON.stringify({ document: hash, result } satisfies AppsGatewayPublishDetail),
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
      return { checks: await checkFromOutside(gateway, publisher.session), outcome: "published", restarted: true, version: number };
    }
    if (swapped.outcome === "restored") {
      // With no start, the swap refused before it touched the running gateway, so a fault from here stopped nothing.
      if (!swapped.started) swapping = false;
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
    // From the swap on, a throw may come before or after the old process ended, so the swap sentence holds either way.
    await record("fault", swapping
      ? `Publishing version ${number} failed with an error during the swap. LLM Router starts version ${active.number} again if the gateway is not running.`
      : `Publishing version ${number} failed with an error. The gateway's process was not touched.`);
    if (swapping) await handle.recover().catch(warn(gateway, "could not start its active version again"));
    throw error;
  }
}

// A failed check changes no state; the caller decides whether to roll back.
async function checkFromOutside(gateway: OwnedAppsGateway, session: ClaudeAppsGatewayAdminSession | undefined): Promise<AppsGatewayPublishCheck[]> {
  const url = normalizeClaudeAppsGatewayUrl(gateway.url);
  const status = (route: string, bearer?: string) => gatewayRequest(`${url}${route}`, {
    headers: { accept: "application/json", ...(bearer ? { authorization: `Bearer ${bearer}` } : {}) },
    method: "GET"
  }, "publish check", checkRequestOptions).then(({ response }) => response.status, errorMessage);
  const answered = (what: string, answer: number | string) => typeof answer === "number" ? `${what} answered ${answer}.` : `${what} failed: ${answer}`;
  const [open, models, admin] = await Promise.all([
    status("/v1/models"),
    session && status("/v1/models", session.accessToken),
    session && status("/v1/organizations/spend_limits?limit=1", session.accessToken)
  ]);
  return [
    open === 403
      ? { detail: "/v1/models with no token answered 403: an address rule blocks LLM Router.", name: "reachable", ok: false }
      : { detail: answered("/v1/models with no token", open), name: "reachable", ok: open === 401 },
    models === undefined ? { detail: signedOut, name: "models", ok: "skipped" } : { detail: answered("/v1/models", models), name: "models", ok: models === 200 },
    admin === undefined ? { detail: signedOut, name: "admin", ok: "skipped" } : { detail: answered("The admin read", admin), name: "admin", ok: admin === 200 }
  ];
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
