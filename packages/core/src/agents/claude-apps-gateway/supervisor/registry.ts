import { lstatSync, rmSync } from "node:fs";
import path from "node:path";
import type { AppsGatewayAdminTarget } from "@llmr/core/agents/claude-apps-gateway/admin-api";
import { dropAppsGatewayAdminSessionsFor } from "@llmr/core/agents/claude-apps-gateway/admin-sessions";
import { claudeAppsGatewaySessionExpired, claudeAppsGatewayTokenClaims, normalizeClaudeAppsGatewayUrl, removeClaudeAppsGatewaySession } from "@llmr/core/agents/claude-apps-gateway/session-store";
import { ownedAppsGatewayStatus, readAppsGatewayStatus } from "@llmr/core/agents/claude-apps-gateway/status";
import { appsGatewayDocumentHash, appsGatewayDocumentNeedsLoopback, renderAppsGatewayConfig } from "@llmr/core/agents/claude-apps-gateway/supervisor/document";
import { appsGatewayFiles, readAppsGatewayLogEvents, readAppsGatewayLogTail, type OwnedAppsGateway } from "@llmr/core/agents/claude-apps-gateway/supervisor/gateway-process";
import { claimAppsGateway, releaseAppsGateway } from "@llmr/core/agents/claude-apps-gateway/supervisor/ownership";
import {
  type AppsGatewayRemoteAct,
  checkAppsGatewayFromOutside,
  preflightAppsGatewayVersion,
  publishAppsGatewayVersion,
  rollbackAppsGatewayVersion
} from "@llmr/core/agents/claude-apps-gateway/supervisor/publish";
import { resolveAppsGatewayPublisher, resolveAppsGatewayRemotePublisher } from "@llmr/core/agents/claude-apps-gateway/supervisor/publisher";
import { createAppsGatewayRemoteConfig, remoteAppsGatewayDocumentProblems } from "@llmr/core/agents/claude-apps-gateway/supervisor/remote-config";
import {
  type AppsGatewayPublishHandle,
  type AppsGatewaySupervisor,
  type AppsGatewaySupervisorTimings,
  createAppsGatewaySupervisor,
  readAppsGatewaySecrets,
  readUnwatchedAppsGateway
} from "@llmr/core/agents/claude-apps-gateway/supervisor/supervisor";
import {
  addAppsGatewaySupervisor,
  cancelAppsGatewayPublish,
  listAppsGatewaySupervisors,
  readAppsGatewayTurn,
  revokeAppsGatewaySupervisor
} from "@llmr/core/agents/claude-apps-gateway/supervisor/supervisors";
import {
  appsGatewayEnvRef,
  copyAppsGatewayVersionToDraft,
  deleteAppsGatewayData,
  discardAppsGatewayDraft,
  listAppsGatewayVersions,
  readActiveAppsGatewayVersion,
  readAppsGatewayDraft,
  readAppsGatewayEvents,
  readAppsGatewayVersion,
  recordAppsGatewayEvent,
  saveAppsGatewayDraft
} from "@llmr/core/agents/claude-apps-gateway/supervisor/versions";
import { assertAppsGatewayStateDir, listedAppsGateway, loadAppConfig, removeApiKey, removeAppsGateway } from "@llmr/core/config/config";
import {
  type AppsGatewayActivity,
  type AppsGatewayActor,
  type AppsGatewayDocument,
  type AppsGatewayDraftRequest,
  type AppsGatewayDraftSaved,
  type AppsGatewayDraftSecret,
  type AppsGatewayExport,
  type AppsGatewayPreflight,
  type AppsGatewayProcess,
  type AppsGatewayProcessView,
  type AppsGatewayPublishCheck,
  type AppsGatewayPublishResult,
  type AppsGatewayRemoteConfigCreated,
  type AppsGatewayRemoteConfigRequest,
  type AppsGatewayRemoval,
  type AppsGatewayStatus,
  type AppsGatewaySupervisorAdded,
  type AppsGatewaySupervisors,
  type AppsGatewayVersion,
  type AppsGatewayVersions,
  appsGatewayActivityKinds,
  appsGatewayEditorsVersion,
  isAppsGatewayActivityKind,
  type ManagedAppsGateway
} from "@llmr/core/contracts/app";
import { publicGatewayEndpoint } from "@llmr/core/gateway/existing-gateway-probe";

// `ready` settles once the supervisor this one replaced has let go of the gateway. `publishOnly` marks one a publish made,
// until a start uses it.
type Entry = { gateway: OwnedAppsGateway; publishOnly?: true; ready: Promise<unknown>; supervisor: AppsGatewaySupervisor };

// One supervisor per gateway in this process: two for one gateway would each spawn one.
const supervisors = new Map<string, Entry>();
// Gateways a remove is working on. A start that came after the remove's stop would run with no record, folder or row.
const removing = new Set<string>();
// Set once a quit began: a start the boot chain or an RPC reaches after it would leave a gateway the quit never stops.
let stopping = false;
let supervisorTimings: Partial<AppsGatewaySupervisorTimings> | undefined;

// For tests: the timings of each supervisor made from here on, or the defaults when unset.
export function setAppsGatewaySupervisorTimings(timings?: Partial<AppsGatewaySupervisorTimings>): void {
  supervisorTimings = timings;
}

function refuseStopping(): void {
  if (stopping) throw new Error("LLM Router is stopping.");
}

// Called with no await before the act it guards, so an act let through was queued before the remove's stop.
function refuseRemoving(gatewayId: string): void {
  if (removing.has(gatewayId)) throw new Error("This gateway is being removed.");
}

function isOwned(gateway: ManagedAppsGateway): gateway is OwnedAppsGateway {
  return gateway.mode === "owned";
}

function formatError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function addEntry(gateway: OwnedAppsGateway, ready: Promise<unknown> = Promise.resolve()): Entry {
  refuseStopping();
  const entry = { gateway, ready, supervisor: createAppsGatewaySupervisor(gateway, { timings: supervisorTimings }) };
  supervisors.set(gateway.id, entry);
  return entry;
}

// The fields a supervisor starts from. A change of name or onQuit needs no new supervisor.
function sameStart(left: OwnedAppsGateway, right: OwnedAppsGateway): boolean {
  return left.binaryPath === right.binaryPath &&
    left.forwarderKeyId === right.forwarderKeyId &&
    left.stateDir === right.stateDir;
}

async function ownedRecord(gatewayId: unknown): Promise<OwnedAppsGateway> {
  const gateway = await listedAppsGateway(gatewayId);
  if (!isOwned(gateway)) throw new Error("This gateway is not run by LLM Router.");
  return gateway;
}

type RemoteAppsGateway = Extract<ManagedAppsGateway, { mode: "remote" }>;

async function remoteRecord(gatewayId: unknown, refusal: string): Promise<RemoteAppsGateway> {
  const gateway = await listedAppsGateway(gatewayId);
  if (isOwned(gateway)) throw new Error(refusal);
  return gateway;
}

// A remote gateway has config once it has a version: the versions table is the one place that says so.
async function configRecord(gatewayId: unknown): Promise<ManagedAppsGateway> {
  const gateway = await listedAppsGateway(gatewayId);
  if (!isOwned(gateway) && (await listAppsGatewayVersions(gateway.id)).length === 0) throw new Error("This gateway has no config in LLM Router yet.");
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

// Called where the host begins serving, never in its boot chain, which a quit can overtake.
export function markAppsGatewayHostRunning(): void {
  stopping = false;
}

// Safe to call again: a gateway that already has a supervisor is left alone. One failed start stops no other.
export async function startOwnedAppsGateways(gateways: ManagedAppsGateway[]): Promise<void> {
  if (stopping) return;
  const starts = gateways.filter(isOwned).filter(({ id }) => !supervisors.has(id) && !removing.has(id)).map((gateway) =>
    addEntry(gateway).supervisor.start().catch((error) => {
      console.error(`[apps-gateway] Gateway ${gateway.id} did not start: ${formatError(error)}`);
    })
  );
  await Promise.all(starts);
}

// Unset onQuit follows the LLM Router that quits: the desktop app stops its gateways and a server leaves them running.
export async function stopOwnedAppsGateways(options: { desktop: boolean }): Promise<void> {
  stopping = true;
  // Read now, not at boot, so a setting changed since counts. A failed read falls back to each supervisor's record.
  const config = await loadAppConfig().catch((error) => {
    console.error(`[apps-gateway] The config could not be read at quit: ${formatError(error)}`);
    return undefined;
  });
  const records = new Map((config?.appsGateways ?? []).filter(isOwned).map((gateway) => [gateway.id, gateway]));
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
  delete entry.publishOnly;
  await entry.ready;
  refuseRemoving(entry.gateway.id);
  refuseStopping();
  return entry.supervisor.start(actor);
}

function refusedPublish(gatewayId: string): AppsGatewayPublishResult | undefined {
  try {
    refuseStopping();
    refuseRemoving(gatewayId);
    return undefined;
  } catch (error) {
    return { outcome: "refused", problems: [formatError(error)] };
  }
}

// One act of the gateway's supervisor, made here as a start makes one. Quit and remove refuse it as they refuse a start.
export async function publishThroughAppsGatewaySupervisor(
  gatewayId: string,
  run: (gateway: OwnedAppsGateway, handle: AppsGatewayPublishHandle) => Promise<AppsGatewayPublishResult>
): Promise<AppsGatewayPublishResult> {
  const gateway = await ownedRecord(gatewayId);
  const early = refusedPublish(gateway.id);
  if (early) return early;
  const created = !supervisors.has(gateway.id);
  const entry = entryFor(gateway);
  if (created) entry.publishOnly = true;
  await entry.ready;
  try {
    return refusedPublish(gateway.id) ?? await entry.supervisor.publish((handle) => run(entry.gateway, handle));
  } finally {
    // A stopped supervisor holds nothing, and the boot's start skips a gateway that has one.
    const left = await entry.supervisor.snapshot();
    if (entry.publishOnly && left.state === "stopped" && supervisors.get(gateway.id) === entry) supervisors.delete(gateway.id);
  }
}

export async function haltAppsGateway(gatewayId: string, actor?: AppsGatewayActor): Promise<AppsGatewayProcess> {
  // Looked up again once the record is read: a start may have added a supervisor meanwhile.
  const entry: Entry = supervisors.get(gatewayId) ?? await ownedRecord(gatewayId).then((gateway) => supervisors.get(gatewayId) ?? addEntry(gateway));
  await entry.ready;
  refuseRemoving(entry.gateway.id);
  return entry.supervisor.stop({ actor });
}

// With no supervisor here, as under --no-gateway, the row is read and nothing is claimed.
export async function appsGatewayProcessSnapshot(gateway: OwnedAppsGateway): Promise<AppsGatewayProcess> {
  const entry = supervisors.get(gateway.id);
  if (entry) return entry.supervisor.snapshot();
  if (process.platform === "win32") return { state: "unsupported" };
  return readUnwatchedAppsGateway(gateway.id, appsGatewayFiles(gateway.stateDir).configFile);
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
function checkStateDir(stateDir: string, outcome: string): void {
  assertAppsGatewayStateDir(stateDir);
  if (lstatSync(path.dirname(stateDir), { throwIfNoEntry: false })?.isSymbolicLink()) {
    throw new Error(`The gateways folder ${path.dirname(stateDir)} is a symbolic link, so ${outcome}`);
  }
}

// Outside the config write queue: removeAppsGateway runs inside it, and the stop can take the full stop limit.
// The record goes after all it names and each step can run again, so a remove that failed before the record went is
// finished by the next.
export async function deleteOwnedAppsGateway(gatewayId: string, actor: AppsGatewayActor = { kind: "operator" }): Promise<void> {
  const gateway = await ownedRecord(gatewayId);
  refuseRemoving(gateway.id);
  removing.add(gateway.id);
  try {
    checkStateDir(gateway.stateDir, "nothing was removed.");
    const entry = supervisors.get(gateway.id) ?? addEntry(gateway);
    await entry.ready;
    // The stop claims, and finds a gateway that runs with or without a row naming it, so it has a process to end.
    const stopped = await entry.supervisor.stop({ actor });
    if (stopped.state === "owned-elsewhere") {
      throw new Error(`Another LLM Router, pid ${stopped.ownerPid}, runs this gateway, so it was not removed.`);
    }
    // Held again until the record is gone, so no other LLM Router starts it in between.
    const claim = await claimAppsGateway(gateway.id);
    if (!claim.owned) throw new Error(`Another LLM Router, pid ${claim.by.ownerPid}, took this gateway, so it was not removed.`);
    await removeClaudeAppsGatewaySession(gateway.url);
    dropAppsGatewayAdminSessionsFor(gateway.url);
    if (gateway.forwarderKeyId) await removeApiKey(gateway.forwarderKeyId);
    await deleteAppsGatewayData(gateway.id);
    checkStateDir(gateway.stateDir, "the folder was not removed. The rest of the gateway was.");
    rmSync(gateway.stateDir, { force: true, recursive: true });
    await removeAppsGateway(gateway.id);
    supervisors.delete(gateway.id);
    await releaseAppsGateway(gateway.id);
    await recordAppsGatewayEvent(gateway.id, { action: "remove", actor, at: new Date().toISOString(), outcome: "Stopped the gateway and removed its config, its secrets, its sign-in, the API key made for it, its folder and its history of events." });
  } finally {
    removing.delete(gateway.id);
  }
}

type AdminTarget = () => Promise<AppsGatewayAdminTarget>;

// A gateway session held for this address makes the act a person's, named by the token's unverified claims. None makes it the operator's.
async function actorFrom(target: AdminTarget): Promise<AppsGatewayActor> {
  const { session } = await target();
  if (!session) return { kind: "operator" };
  const claims = claudeAppsGatewayTokenClaims(session.accessToken);
  const email = session.email ?? claims.email;
  return { ...(email ? { email } : {}), kind: "person", ...(claims.sub ? { sub: claims.sub } : {}) };
}

function requestedGatewayId(request: unknown): unknown {
  return (request as { gatewayId?: unknown } | undefined)?.gatewayId;
}

// Read from the value the act resolved with: a later snapshot could find the other owner gone.
function refuseOwnedElsewhere(left: AppsGatewayProcess, act: string): AppsGatewayProcess {
  if (left.state === "owned-elsewhere") {
    throw new Error(`Another LLM Router, pid ${left.ownerPid}, runs this gateway, so it was not ${act}.`);
  }
  return left;
}

// With no readable version, or a secret missing, a value to hide is unknown, so no secretValues: nothing from the log is shown.
async function appsGatewaySecretsToHide(gateway: OwnedAppsGateway): Promise<{ loopbackAllowed: boolean; secretValues?: string[] }> {
  const version = await readActiveAppsGatewayVersion(gateway.id).catch(() => null);
  if (!version) return { loopbackAllowed: false };
  const llmrBaseUrl = version.document.upstream.kind === "llmr" ? publicGatewayEndpoint(await loadAppConfig()) : undefined;
  const { missing, values } = await readAppsGatewaySecrets(gateway, renderAppsGatewayConfig(version.document, { llmrBaseUrl }).envNames);
  return {
    loopbackAllowed: appsGatewayDocumentNeedsLoopback(version.document, { llmrBaseUrl }),
    ...(missing ? {} : { secretValues: Object.values(values) })
  };
}

export async function readAppsGatewayProcess(request: unknown): Promise<AppsGatewayProcessView> {
  const gateway = await ownedRecord(requestedGatewayId(request));
  const { loopbackAllowed, secretValues } = await appsGatewaySecretsToHide(gateway);
  return {
    events: await readAppsGatewayEvents(gateway.id, 10),
    loopbackAllowed,
    process: await appsGatewayProcessSnapshot(gateway),
    tail: secretValues ? readAppsGatewayLogTail(gateway.stateDir, 40, secretValues) : [],
    ...(secretValues ? {} : { tailWithheld: true as const })
  };
}

// No admin sign-in, like the Process log: whoever can open the page can already read this gateway's log.
export async function readAppsGatewayActivity(request: unknown): Promise<AppsGatewayActivity> {
  const gateway = await ownedRecord(requestedGatewayId(request));
  const kind = (request as { kind?: unknown } | undefined)?.kind;
  if (kind !== undefined && !isAppsGatewayActivityKind(kind)) {
    throw new Error(`The kind must be one of ${appsGatewayActivityKinds.join(", ")}.`);
  }
  const { secretValues } = await appsGatewaySecretsToHide(gateway);
  if (!secretValues) return { events: [], withheld: true };
  return readAppsGatewayLogEvents(gateway.stateDir, { kind, limit: 200 }, secretValues);
}

export async function startAppsGatewayProcess(request: unknown, target: AdminTarget): Promise<AppsGatewayProcess> {
  const gateway = await ownedRecord(requestedGatewayId(request));
  return refuseOwnedElsewhere(await superviseAppsGateway(gateway.id, await actorFrom(target)), "started");
}

export async function stopAppsGatewayProcess(request: unknown, target: AdminTarget): Promise<AppsGatewayProcess> {
  const gateway = await ownedRecord(requestedGatewayId(request));
  return refuseOwnedElsewhere(await haltAppsGateway(gateway.id, await actorFrom(target)), "stopped");
}

function requestedNumber(request: unknown): number {
  const number = (request as { number?: unknown } | undefined)?.number;
  if (!Number.isInteger(number)) throw new Error("A version's number must be a whole number.");
  return number as number;
}

function requestedString(request: unknown, field: "draftUpdatedAt" | "note" | "updatedAt"): string | undefined {
  const value = (request as Record<string, unknown> | undefined)?.[field];
  if (value !== undefined && typeof value !== "string") throw new Error(`The ${field} must be text.`);
  return value;
}

// Compared by ref: a secret given in a draft always takes a new ref, and a variable named anew is one the gateway's
// machine must now have.
function newDraftSecrets(draft: AppsGatewayDocument, active: AppsGatewayDocument): AppsGatewayDraftSecret[] {
  const names: AppsGatewayDraftSecret[] = [];
  if (draft.oidc.clientSecretRef !== active.oidc.clientSecretRef) names.push("clientSecret");
  if (draft.store.postgresUrlRef !== active.store.postgresUrlRef) names.push("postgresUrl");
  if (draft.session.jwtSecretRefs.some((ref) => !active.session.jwtSecretRefs.includes(ref))) names.push("signingSecret");
  if (draft.upstream.kind !== "llmr" && active.upstream.kind !== "llmr" && draft.upstream.keyRef !== active.upstream.keyRef) names.push("upstreamApiKey");
  return names;
}

export async function readAppsGatewayVersionList(request: unknown): Promise<AppsGatewayVersions> {
  const gateway = await configRecord(requestedGatewayId(request));
  const versions = await listAppsGatewayVersions(gateway.id);
  const draft = versions.find(({ state }) => state === "draft");
  const active = versions.find(({ state }) => state === "active");
  return {
    editorsVersion: appsGatewayEditorsVersion,
    newSecrets: draft && active ? newDraftSecrets(draft.document, active.document) : [],
    versions: versions.map((version) => ({ ...version, documentHash: appsGatewayDocumentHash(version.document) }))
  };
}

// Any error of the save, a stale updatedAt among them, is the draft's problem, for the editor to show beside it.
export async function saveAppsGatewayDraftRecord(request: unknown, target: AdminTarget): Promise<AppsGatewayDraftSaved> {
  const gateway = await configRecord(requestedGatewayId(request));
  const draft = request as AppsGatewayDraftRequest;
  try {
    if (isOwned(gateway) && (Object.values(draft.names ?? {}).some((name) => name !== undefined) || draft.signing?.add !== undefined || draft.upstreamBaseUrl !== undefined)) {
      throw new Error("LLM Router keeps this gateway's secrets: a draft gives a secret's value, and names no variable or upstream address.");
    }
    return { draft: await saveAppsGatewayDraft({ ...draft, gatewayId: gateway.id }, await actorFrom(target), gateway.mode) };
  } catch (error) {
    return { problems: [formatError(error)] };
  }
}

export async function discardAppsGatewayDraftRecord(request: unknown): Promise<void> {
  const gateway = await configRecord(requestedGatewayId(request));
  await discardAppsGatewayDraft(gateway.id);
}

// A remote gateway's binary is on its own machine, so its check is the render and the rules of a remote document.
export async function checkAppsGatewayDraftRecord(request: unknown): Promise<AppsGatewayPreflight> {
  const gateway = await configRecord(requestedGatewayId(request));
  const draft = await readAppsGatewayDraft(gateway.id);
  if (!draft) return { problems: ["The gateway has no draft."] };
  if (isOwned(gateway)) return preflightAppsGatewayVersion(gateway, draft.document);
  const problems = remoteAppsGatewayDocumentProblems(draft.document);
  return problems.length > 0 ? { problems } : { rendered: true };
}

// Each is asked only for a gateway of its own mode, which the publish reads from the record.
function publisherResolvers(target: AdminTarget, gateway: ManagedAppsGateway) {
  return {
    owned: (process: AppsGatewayProcess) => isOwned(gateway) ? resolveAppsGatewayPublisher(target, gateway, process) : Promise.reject(new Error("This gateway is not run by LLM Router.")),
    remote: (act: AppsGatewayRemoteAct) => isOwned(gateway) ? Promise.reject(new Error("LLM Router runs this gateway.")) : resolveAppsGatewayRemotePublisher(target, gateway, act)
  };
}

export async function publishAppsGatewayDraftRecord(request: unknown, target: AdminTarget): Promise<AppsGatewayPublishResult> {
  const gateway = await configRecord(requestedGatewayId(request));
  const updatedAt = requestedString(request, "updatedAt");
  if (updatedAt === undefined) throw new Error("A publish needs the updatedAt of the draft it was given.");
  const { owned, remote } = publisherResolvers(target, gateway);
  return publishAppsGatewayVersion(gateway.id, { number: requestedNumber(request), updatedAt }, owned, remote);
}

export async function copyAppsGatewayVersionRecord(request: unknown, target: AdminTarget): Promise<AppsGatewayVersion> {
  const gateway = await configRecord(requestedGatewayId(request));
  return copyAppsGatewayVersionToDraft(gateway.id, requestedNumber(request), requestedString(request, "note"), await actorFrom(target));
}

export async function rollbackAppsGatewayRecord(request: unknown, target: AdminTarget): Promise<AppsGatewayPublishResult> {
  const gateway = await configRecord(requestedGatewayId(request));
  const { owned, remote } = publisherResolvers(target, gateway);
  return rollbackAppsGatewayVersion(gateway.id, { draftUpdatedAt: requestedString(request, "draftUpdatedAt"), number: requestedNumber(request) }, owned, remote);
}

// The file as the gateway reads it, at LLM Router's own address for an `llmr` upstream, with ${VAR} names where the secrets go.
export async function exportAppsGatewayVersionRecord(request: unknown): Promise<AppsGatewayExport> {
  const gateway = await configRecord(requestedGatewayId(request));
  const number = requestedNumber(request);
  const version = await readAppsGatewayVersion(gateway.id, number);
  if (!version) throw new Error(`The gateway has no version ${number}.`);
  const llmrBaseUrl = version.document.upstream.kind === "llmr" ? publicGatewayEndpoint(await loadAppConfig()) : undefined;
  const { envNames, yaml } = renderAppsGatewayConfig(version.document, { llmrBaseUrl });
  return { envNames: Object.keys(envNames), filename: `gateway-v${number}.yaml`, yaml };
}

export async function removeOwnedAppsGatewayRecord(request: unknown, target: AdminTarget): Promise<AppsGatewayRemoval> {
  const gateway = await ownedRecord(requestedGatewayId(request));
  await deleteOwnedAppsGateway(gateway.id, await actorFrom(target));
  const config = await loadAppConfig();
  return { apiKeys: config.APIKEYS, gateways: config.appsGateways };
}

const runsNoSupervisor = "LLM Router runs this gateway, so it has no supervisor.";

function requestedName(request: unknown): string {
  const name = (request as { name?: unknown } | undefined)?.name;
  if (typeof name !== "string") throw new Error("A supervisor's name must be text.");
  return name;
}

// No hash of any token, and the turn without its `documentHash` and `takenAt`.
export async function readAppsGatewaySupervisorList(request: unknown, api: AppsGatewaySupervisors["api"]): Promise<AppsGatewaySupervisors> {
  const gateway = await remoteRecord(requestedGatewayId(request), runsNoSupervisor);
  const turn = await readAppsGatewayTurn(gateway.id);
  return {
    api,
    events: await readAppsGatewayEvents(gateway.id, 20),
    supervisors: await listAppsGatewaySupervisors(gateway.id),
    ...(turn ? { turn: { kind: turn.kind, number: turn.number, seenAt: turn.seenAt, supervisor: turn.supervisor } } : {})
  };
}

export async function addAppsGatewaySupervisorRecord(request: unknown, target: AdminTarget): Promise<AppsGatewaySupervisorAdded> {
  const gateway = await remoteRecord(requestedGatewayId(request), runsNoSupervisor);
  const { remote } = publisherResolvers(target, gateway);
  return addAppsGatewaySupervisor(gateway.id, (request as { name?: unknown } | undefined)?.name, remote);
}

export async function revokeAppsGatewaySupervisorRecord(request: unknown, target: AdminTarget): Promise<void> {
  const gateway = await remoteRecord(requestedGatewayId(request), runsNoSupervisor);
  const { remote } = publisherResolvers(target, gateway);
  await revokeAppsGatewaySupervisor(gateway.id, requestedName(request), remote);
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

// The request names each secret by its variable, so the document holds `env:` references only.
function remoteConfigDocument(request: unknown): AppsGatewayDocument {
  const { fields, names, upstream } = (request ?? {}) as Partial<AppsGatewayRemoteConfigRequest>;
  if (!isObject(fields) || !isObject(fields.oidc) || !isObject(fields.listen) || !isObject(names) || !isObject(upstream)) {
    throw new Error("A remote gateway's config needs its fields, the names of its secrets' variables and its upstream.");
  }
  if (upstream.kind !== "anthropic" && upstream.kind !== "llmr-at") {
    throw new Error("A remote gateway's upstream is Anthropic's API, or LLM Router at an address the gateway's machine reaches.");
  }
  for (const [field, list] of [["adminGroups", fields.adminGroups], ["oidc.allowedEmailDomains", fields.oidc.allowedEmailDomains], ["oidc.allowedGroups", fields.oidc.allowedGroups]] as const) {
    if (!Array.isArray(list) || !list.every((item) => typeof item === "string")) throw new Error(`The gateway's ${field} must be a list of strings.`);
  }
  if (!isObject(fields.extra)) throw new Error("The gateway's extra must be a JSON object.");
  const { allowedEmailDomains, allowedGroups, clientId, groupsClaim, issuer } = fields.oidc;
  const keyRef = appsGatewayEnvRef(names.upstreamApiKey);
  return {
    adminGroups: fields.adminGroups,
    autoIncludeBuiltinModels: fields.autoIncludeBuiltinModels,
    drainSeconds: fields.drainSeconds,
    extra: fields.extra,
    listen: { host: fields.listen.host, port: fields.listen.port, publicUrl: fields.publicUrl },
    oidc: { allowedEmailDomains, allowedGroups, clientId, clientSecretRef: appsGatewayEnvRef(names.clientSecret), ...(groupsClaim === undefined ? {} : { groupsClaim }), issuer },
    session: { jwtSecretRefs: [appsGatewayEnvRef(names.jwtSecret)], ttlHours: fields.ttlHours },
    store: { postgresUrlRef: appsGatewayEnvRef(names.postgresUrl) },
    upstream: upstream.kind === "llmr-at" ? { baseUrl: upstream.baseUrl, keyRef, kind: "llmr-at" } : { keyRef, kind: "anthropic" }
  };
}

// The request's problems are answered one by one, for the form to show beside it. Any other refusal is thrown.
export async function createAppsGatewayRemoteConfigRecord(request: unknown, target: AdminTarget): Promise<AppsGatewayRemoteConfigCreated> {
  const gateway = await remoteRecord(requestedGatewayId(request), "LLM Router runs this gateway, so its config is made when it is created.");
  const { remote } = publisherResolvers(target, gateway);
  let document: AppsGatewayDocument;
  try {
    document = remoteConfigDocument(request);
  } catch (error) {
    return { problems: [formatError(error)] };
  }
  const problems = remoteAppsGatewayDocumentProblems(document);
  if (problems.length > 0) return { problems };
  return { version: await createAppsGatewayRemoteConfig(gateway.id, document, remote) };
}

// No admin: it only takes a publish back.
export async function cancelAppsGatewayPublishRecord(request: unknown, target: AdminTarget): Promise<void> {
  const gateway = await remoteRecord(requestedGatewayId(request), "LLM Router runs this gateway, so its publish is not cancelled here.");
  await cancelAppsGatewayPublish(gateway.id, await actorFrom(target));
}

// For a promotion a supervisor made after the publisher's call had answered.
export async function checkAppsGatewayFromOutsideRecord(target: AdminTarget): Promise<AppsGatewayPublishCheck[]> {
  const { gateway, session } = await target();
  return checkAppsGatewayFromOutside(gateway, session && !claudeAppsGatewaySessionExpired(session) ? session : undefined);
}
