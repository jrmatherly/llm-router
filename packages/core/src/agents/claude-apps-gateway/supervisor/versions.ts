import { randomBytes } from "node:crypto";
import { appsGatewayVersionSha256, isValidAppsGatewayEnvRef, pickAppsGatewayDocument } from "@llmr/core/agents/claude-apps-gateway/supervisor/document";
import {
  type AppsGatewayVersionRow,
  changePersistedAppsGatewayVersionState,
  deletePersistedAppsGatewayData,
  deletePersistedSecretsWithPrefix,
  discardPersistedAppsGatewayDraft,
  insertPersistedAppsGatewayEvent,
  insertPersistedAppsGatewayVersion,
  loadPersistedAppsGatewayEvents,
  loadPersistedAppsGatewayVersion,
  loadPersistedAppsGatewayVersionInState,
  loadPersistedAppsGatewayVersions,
  savePersistedAppsGatewayDraft,
  setPersistedAppsGatewayVersionBinary
} from "@llmr/core/config/config-repository";
import {
  type AppsGatewayActor,
  type AppsGatewayDocument,
  type AppsGatewayDraftRequest,
  type AppsGatewayEvent,
  type AppsGatewayPublishBasis,
  type AppsGatewayVersion,
  type AppsGatewayVersionState,
  isAppsGatewayEventAction
} from "@llmr/core/contracts/app";

// The trailing colon stops id "a" from matching id "ab"; a colon inside an id would let "a" match "a:b", so it is refused.
export function appsGatewaySecretPrefix(gatewayId: string): string {
  if (!gatewayId) throw new Error("A gateway's secrets need its id.");
  if (gatewayId.includes(":")) throw new Error("A gateway id that holds a colon cannot name its secrets.");
  return `apps-gateway-secret:${gatewayId}:`;
}

export function appsGatewaySecretRef(gatewayId: string, name: string): string {
  return `${appsGatewaySecretPrefix(gatewayId)}${name}`;
}

// A new value always takes a new ref, so a ref names one value for good and an earlier version keeps its own.
export function newAppsGatewaySecretRef(gatewayId: string, name: string): string {
  return appsGatewaySecretRef(gatewayId, `${name}-${randomBytes(8).toString("hex")}`);
}

// A ref is handed to the gateway's environment by name and deleted with the gateway, so it must be this gateway's own,
// or a variable of the supervisor's environment. This check takes either kind and does not know the record's mode.
function assertOwnSecretRefs(gatewayId: string, document: AppsGatewayDocument): void {
  const prefix = appsGatewaySecretPrefix(gatewayId);
  const refs: Array<[string, unknown]> = [
    ["oidc.clientSecretRef", document.oidc.clientSecretRef],
    ...document.session.jwtSecretRefs.map((ref, index): [string, unknown] => [`session.jwtSecretRefs[${index}]`, ref]),
    ["store.postgresUrlRef", document.store.postgresUrlRef]
  ];
  if (document.upstream.kind !== "llmr") refs.push(["upstream.keyRef", document.upstream.keyRef]);
  for (const [field, ref] of refs) {
    const own = typeof ref === "string" && ref.startsWith(prefix) && ref.length > prefix.length;
    if (!own && !(typeof ref === "string" && isValidAppsGatewayEnvRef(ref))) {
      throw new Error(`The gateway's ${field} must name one of this gateway's own secrets, or a variable as env:GATEWAY_SECRET_<NAME>.`);
    }
  }
}

// Every write is version 1, so a second write for one gateway is refused.
export async function writeAppsGatewayVersion(gatewayId: string, document: AppsGatewayDocument, event?: AppsGatewayEvent): Promise<{ number: number; sha256: string }> {
  assertOwnSecretRefs(gatewayId, document);
  const written = { number: 1, sha256: appsGatewayVersionSha256(document) };
  const createdAt = new Date().toISOString();
  await insertPersistedAppsGatewayVersion({
    createdAt,
    documentJson: JSON.stringify(pickAppsGatewayDocument(document)),
    gatewayId,
    ...written,
    state: "active",
    updatedAt: createdAt
  }, event && eventRow(event));
  return written;
}

const appsGatewayVersionStates: ReadonlySet<string> = new Set<AppsGatewayVersionState>(["draft", "candidate", "active", "superseded", "failed"]);

// A side field that is not of its shape is dropped with a warning, so the version itself still reads.
function storedField<T>(gatewayId: string, row: AppsGatewayVersionRow, field: "author" | "failure", shape: string, isShape: (value: unknown) => value is T): T | undefined {
  const json = field === "author" ? row.author : row.failureJson;
  if (json === undefined) return undefined;
  let problem = `it is not ${shape}`;
  try {
    const value: unknown = JSON.parse(json);
    if (isShape(value)) return value;
  } catch {
    problem = "it does not parse";
  }
  console.warn(`[apps-gateway] Dropped the ${field} of the version ${row.number} of the gateway ${gatewayId}: ${problem}.`);
  return undefined;
}

export class AppsGatewayVersionUnreadableError extends Error {}

export function toAppsGatewayVersion(gatewayId: string, row: AppsGatewayVersionRow): AppsGatewayVersion {
  let document: AppsGatewayDocument;
  let sha256: string;
  try {
    if (!appsGatewayVersionStates.has(row.state)) throw new Error(`Its state ${JSON.stringify(row.state)} is unknown.`);
    document = pickAppsGatewayDocument(JSON.parse(row.documentJson));
    sha256 = appsGatewayVersionSha256(document);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new AppsGatewayVersionUnreadableError(`The stored version ${row.number} of the gateway ${gatewayId} cannot be read: ${reason}`, { cause: error });
  }
  if (sha256 !== row.sha256) {
    throw new Error(`The stored version ${row.number} of the gateway ${gatewayId} does not match its hash.`);
  }
  const author = storedField(gatewayId, row, "author", "an object", (value): value is AppsGatewayActor => typeof value === "object" && value !== null && !Array.isArray(value));
  const failure = storedField(gatewayId, row, "failure", "a list of strings", (value): value is string[] => Array.isArray(value) && value.every((line) => typeof line === "string"));
  return {
    ...(author === undefined ? {} : { author }),
    ...(row.binaryVersion === undefined ? {} : { binaryVersion: row.binaryVersion }),
    createdAt: row.createdAt,
    document,
    ...(failure === undefined ? {} : { failure }),
    ...(row.note === undefined ? {} : { note: row.note }),
    number: row.number,
    sha256,
    state: row.state as AppsGatewayVersionState,
    updatedAt: row.updatedAt ?? row.createdAt
  };
}

async function readAppsGatewayVersionInState(gatewayId: string, state: AppsGatewayVersionState): Promise<AppsGatewayVersion | undefined> {
  const row = await loadPersistedAppsGatewayVersionInState(gatewayId, state);
  return row ? toAppsGatewayVersion(gatewayId, row) : undefined;
}

export async function readActiveAppsGatewayVersion(
  gatewayId: string
): Promise<{ document: AppsGatewayDocument; number: number; sha256: string } | undefined> {
  const version = await readAppsGatewayVersionInState(gatewayId, "active");
  return version && { document: version.document, number: version.number, sha256: version.sha256 };
}

export function readAppsGatewayDraft(gatewayId: string): Promise<AppsGatewayVersion | undefined> {
  return readAppsGatewayVersionInState(gatewayId, "draft");
}

export async function readAppsGatewayVersion(gatewayId: string, number: number): Promise<AppsGatewayVersion | undefined> {
  const row = await loadPersistedAppsGatewayVersion(gatewayId, number);
  return row ? toAppsGatewayVersion(gatewayId, row) : undefined;
}

// Newest first. One version that cannot be read makes the list fail, as a read of that version does.
export async function listAppsGatewayVersions(gatewayId: string): Promise<AppsGatewayVersion[]> {
  return (await loadPersistedAppsGatewayVersions(gatewayId)).map((row) => toAppsGatewayVersion(gatewayId, row));
}

async function readChanged(gatewayId: string, number: number): Promise<AppsGatewayVersion> {
  const version = await readAppsGatewayVersion(gatewayId, number);
  if (!version) throw new Error(`The gateway ${gatewayId} has no version ${number}.`);
  return version;
}

// listen and the upstream's kind are not fields, but the request arrives over RPC, so a caller that sends them is told why.
function refuseFixedFields(fields: object): void {
  if ("listen" in fields) throw new Error("A version cannot change listen. To move the gateway, remove it and create it again.");
  if ("upstream" in fields) throw new Error("A version cannot change the kind of its upstream.");
}

// Positions are of the list the editor loaded. Rotating, or adding a variable's name, puts the new secret first, so the old
// first goes on verifying.
function signingRefs(refs: string[], signing: AppsGatewayDraftRequest["signing"], first: () => string | undefined): string[] {
  const drop = signing?.drop ?? [];
  for (const position of drop) {
    if (position === 0) throw new Error("The first signing secret signs the gateway's tokens, so it cannot be dropped. Rotate, then drop it.");
    if (!Number.isInteger(position) || position < 0 || position >= refs.length) throw new Error(`The draft has no signing secret at position ${position}.`);
  }
  const kept = refs.filter((_, index) => !drop.includes(index));
  const added = first();
  if (added !== undefined && kept.includes(added)) throw new Error(`The draft already has the signing secret ${added}.`);
  return added === undefined ? kept : [added, ...kept];
}

// A name arrives over RPC untyped: one that is not a string stays as it is, and the remote document's check refuses it
// by its field, where a template would turn a list of one name into that name.
export const appsGatewayEnvRef = (name: unknown): string => (typeof name === "string" ? `env:${name}` : (name as string));

// A remote upstream's key is a named variable, and only `llmr-at` takes an address.
function remoteUpstream(upstream: AppsGatewayDocument["upstream"], keyName: string | undefined, baseUrl: string | undefined): AppsGatewayDocument["upstream"] {
  if (baseUrl !== undefined && upstream.kind !== "llmr-at") throw new Error("The gateway's upstream is Anthropic's API, which takes no address.");
  if (upstream.kind === "llmr") return upstream;
  const keyRef = keyName === undefined ? upstream.keyRef : appsGatewayEnvRef(keyName);
  return upstream.kind === "anthropic" ? { keyRef, kind: "anthropic" } : { baseUrl: baseUrl ?? upstream.baseUrl, keyRef, kind: "llmr-at" };
}

// Built from the draft when there is one, else from the active version. A secret value given takes a new ref, and for a
// remote gateway a name given takes `env:` and the name. The store refuses the save unless `updatedAt` is that of the
// version it was built from.
export async function saveAppsGatewayDraft(request: AppsGatewayDraftRequest, author?: AppsGatewayActor, mode: "owned" | "remote" = "owned"): Promise<AppsGatewayVersion> {
  const { fields, gatewayId } = request;
  const remote = mode === "remote";
  if (remote && (Object.values(request.secrets ?? {}).some((value) => value !== undefined) || request.signing?.rotate)) {
    throw new Error("This gateway's secrets live on its own machine: name each by its variable, not its value.");
  }
  refuseFixedFields(fields);
  const base = (await readAppsGatewayVersionInState(gatewayId, "draft")) ?? (await readAppsGatewayVersionInState(gatewayId, "active"));
  if (!base) throw new Error(`The gateway ${gatewayId} has no active version.`);
  const given = remote ? {} : request.secrets ?? {};
  const names = remote ? request.names ?? {} : {};
  if (given.upstreamApiKey && base.document.upstream.kind !== "anthropic") throw new Error("The gateway's upstream is LLM Router, which takes no API key.");
  const secrets: Record<string, string> = {};
  const fresh = (name: string, value: string) => {
    const ref = newAppsGatewaySecretRef(gatewayId, name);
    secrets[ref] = value;
    return ref;
  };
  const { oidc } = fields;
  const { upstream } = base.document;
  const document: AppsGatewayDocument = {
    ...base.document,
    adminGroups: fields.adminGroups,
    autoIncludeBuiltinModels: fields.autoIncludeBuiltinModels,
    drainSeconds: fields.drainSeconds,
    extra: fields.extra,
    oidc: {
      allowedEmailDomains: oidc.allowedEmailDomains,
      allowedGroups: oidc.allowedGroups,
      clientId: oidc.clientId,
      clientSecretRef: given.clientSecret ? fresh("oidc-client-secret", given.clientSecret) : names.clientSecret === undefined ? base.document.oidc.clientSecretRef : appsGatewayEnvRef(names.clientSecret),
      ...(oidc.groupsClaim === undefined ? {} : { groupsClaim: oidc.groupsClaim }),
      issuer: oidc.issuer
    },
    session: {
      jwtSecretRefs: signingRefs(base.document.session.jwtSecretRefs, request.signing, () => {
        if (request.signing?.rotate) return fresh("jwt-secret", randomBytes(32).toString("base64url"));
        return remote && request.signing?.add !== undefined ? appsGatewayEnvRef(request.signing.add) : undefined;
      }),
      ttlHours: fields.ttlHours
    },
    store: { postgresUrlRef: given.postgresUrl ? fresh("postgres-url", given.postgresUrl) : names.postgresUrl === undefined ? base.document.store.postgresUrlRef : appsGatewayEnvRef(names.postgresUrl) },
    upstream: remote
      ? remoteUpstream(upstream, names.upstreamApiKey, request.upstreamBaseUrl)
      : upstream.kind === "anthropic" && given.upstreamApiKey ? { keyRef: fresh("upstream-api-key", given.upstreamApiKey), kind: "anthropic" } : upstream
  };
  const number = await saveDraft(gatewayId, document, { author, loaded: { updatedAt: request.updatedAt }, note: request.note, secrets });
  return readChanged(gatewayId, number);
}

async function saveDraft(
  gatewayId: string,
  document: AppsGatewayDocument,
  { author, loaded, note, secrets = {} }: { author?: AppsGatewayActor; loaded: { updatedAt: string } | "replace"; note?: string; secrets?: Record<string, string> }
): Promise<number> {
  assertOwnSecretRefs(gatewayId, document);
  const picked = pickAppsGatewayDocument(document);
  return savePersistedAppsGatewayDraft({
    ...(author === undefined ? {} : { author: JSON.stringify(author) }),
    documentJson: JSON.stringify(picked),
    gatewayId,
    loaded,
    ...(note === undefined ? {} : { note }),
    secrets,
    sha256: appsGatewayVersionSha256(picked)
  }, appsGatewaySecretPrefix(gatewayId));
}

export async function discardAppsGatewayDraft(gatewayId: string): Promise<void> {
  await discardPersistedAppsGatewayDraft(gatewayId, appsGatewaySecretPrefix(gatewayId));
}

// Overwrites any draft without checking the time an editor loaded.
export async function replaceAppsGatewayDraft(gatewayId: string, document: AppsGatewayDocument, author?: AppsGatewayActor): Promise<AppsGatewayVersion> {
  return readChanged(gatewayId, await saveDraft(gatewayId, document, { author, loaded: "replace" }));
}

// A failed or superseded version is published again through the draft, so a candidate always came from the draft.
export async function copyAppsGatewayVersionToDraft(gatewayId: string, number: number, note?: string, author?: AppsGatewayActor): Promise<AppsGatewayVersion> {
  const source = await readChanged(gatewayId, number);
  return readChanged(gatewayId, await saveDraft(gatewayId, source.document, { author, loaded: "replace", note }));
}

// `updatedAt` is the draft's as the editor loaded it. The mark compares it in its own transaction because a save can
// land at any moment until the draft is the candidate.
export async function markAppsGatewayCandidate(gatewayId: string, number: number, updatedAt: string): Promise<AppsGatewayVersion> {
  await changePersistedAppsGatewayVersionState(gatewayId, number, { from: "draft", to: "candidate", updatedAt }, appsGatewaySecretPrefix(gatewayId));
  return readChanged(gatewayId, number);
}

export async function promoteAppsGatewayVersion(gatewayId: string, number: number): Promise<AppsGatewayVersion> {
  await changePersistedAppsGatewayVersionState(gatewayId, number, { from: "candidate", to: "active" }, appsGatewaySecretPrefix(gatewayId));
  return readChanged(gatewayId, number);
}

// A publish of the active version's document needs no trial, so its draft goes straight to active.
export async function activateAppsGatewayDraft(gatewayId: string, number: number, updatedAt: string): Promise<AppsGatewayVersion> {
  await changePersistedAppsGatewayVersionState(gatewayId, number, { from: "draft", to: "active", updatedAt }, appsGatewaySecretPrefix(gatewayId));
  return readChanged(gatewayId, number);
}

export async function failAppsGatewayVersion(gatewayId: string, number: number, lines: string[]): Promise<AppsGatewayVersion> {
  await changePersistedAppsGatewayVersionState(gatewayId, number, { failureJson: JSON.stringify(lines), from: "candidate", to: "failed" }, appsGatewaySecretPrefix(gatewayId));
  return readChanged(gatewayId, number);
}

export async function returnAppsGatewayDraft(gatewayId: string, number: number): Promise<AppsGatewayVersion> {
  await changePersistedAppsGatewayVersionState(gatewayId, number, { from: "candidate", to: "draft" }, appsGatewaySecretPrefix(gatewayId));
  return readChanged(gatewayId, number);
}

export async function recordAppsGatewayBinaryVersion(gatewayId: string, number: number, binaryVersion: string): Promise<void> {
  await setPersistedAppsGatewayVersionBinary(gatewayId, number, binaryVersion);
}

// The row's number only, so the recovery after a kill reads it when a version, the candidate included, cannot be read.
export async function readAppsGatewayCandidateNumber(gatewayId: string): Promise<number | undefined> {
  return (await loadPersistedAppsGatewayVersionInState(gatewayId, "candidate"))?.number;
}

export async function deleteAppsGatewaySecrets(gatewayId: string): Promise<void> {
  await deletePersistedSecretsWithPrefix(appsGatewaySecretPrefix(gatewayId));
}

export async function deleteAppsGatewayData(gatewayId: string): Promise<void> {
  await deletePersistedAppsGatewayData(gatewayId, appsGatewaySecretPrefix(gatewayId));
}

function eventRow(event: AppsGatewayEvent) {
  return {
    action: event.action,
    actorJson: JSON.stringify(event.actor),
    at: event.at,
    ...(event.basis === undefined ? {} : { basis: event.basis }),
    ...(event.detail === undefined ? {} : { detail: event.detail }),
    outcome: event.outcome,
    ...(event.version === undefined ? {} : { version: event.version })
  };
}

export async function recordAppsGatewayEvent(gatewayId: string, event: AppsGatewayEvent): Promise<void> {
  await insertPersistedAppsGatewayEvent(gatewayId, eventRow(event));
}

const appsGatewayPublishBases: ReadonlySet<string> = new Set<AppsGatewayPublishBasis>(["admin", "first-supervisor", "gateway-down", "llmr", "no-admin-group", "sign-in-failing"]);

function isAppsGatewayPublishBasis(basis: string): basis is AppsGatewayPublishBasis {
  return appsGatewayPublishBases.has(basis);
}

function parseActor(actorJson: string): AppsGatewayEvent["actor"] | undefined {
  try {
    return JSON.parse(actorJson);
  } catch {
    return undefined;
  }
}

// One bad row must not make the whole history unreadable.
export async function readAppsGatewayEvents(gatewayId: string, limit: number): Promise<AppsGatewayEvent[]> {
  const events: AppsGatewayEvent[] = [];
  for (const row of await loadPersistedAppsGatewayEvents(gatewayId, limit)) {
    const { action, basis, detail } = row;
    const actor = parseActor(row.actorJson);
    if (!isAppsGatewayEventAction(action) || actor === undefined || (basis !== undefined && !isAppsGatewayPublishBasis(basis))) {
      const problem = actor === undefined ? "its actor does not parse" : isAppsGatewayEventAction(action) ? "its basis is unknown" : "its action is unknown";
      console.warn(`[apps-gateway] Skipped the event ${row.id} of the gateway ${gatewayId}: ${problem}.`);
      continue;
    }
    events.push({
      action,
      actor,
      at: row.at,
      ...(basis === undefined ? {} : { basis }),
      ...(detail === undefined ? {} : { detail }),
      outcome: row.outcome,
      ...(row.version === undefined ? {} : { version: row.version })
    });
  }
  return events;
}
