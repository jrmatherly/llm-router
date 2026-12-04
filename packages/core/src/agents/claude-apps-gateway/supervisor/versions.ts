import { appsGatewayVersionSha256, pickAppsGatewayDocument } from "@llmr/core/agents/claude-apps-gateway/supervisor/document";
import {
  deletePersistedAppsGatewayData,
  deletePersistedSecretsWithPrefix,
  insertPersistedAppsGatewayEvent,
  insertPersistedAppsGatewayVersion,
  loadPersistedAppsGatewayEvents,
  loadPersistedAppsGatewayVersionInState
} from "@llmr/core/config/config-repository";
import type { AppsGatewayDocument, AppsGatewayEvent } from "@llmr/core/contracts/app";

// The trailing colon stops id "a" from matching id "ab"; a colon inside an id would let "a" match "a:b", so it is refused.
function appsGatewaySecretPrefix(gatewayId: string): string {
  if (!gatewayId) throw new Error("A gateway's secrets need its id.");
  if (gatewayId.includes(":")) throw new Error("A gateway id that holds a colon cannot name its secrets.");
  return `apps-gateway-secret:${gatewayId}:`;
}

export function appsGatewaySecretRef(gatewayId: string, name: string): string {
  return `${appsGatewaySecretPrefix(gatewayId)}${name}`;
}

// A ref is handed to the gateway's environment by name and deleted with the gateway, so it must be this gateway's own.
function assertOwnSecretRefs(gatewayId: string, document: AppsGatewayDocument): void {
  const prefix = appsGatewaySecretPrefix(gatewayId);
  const refs: Array<[string, unknown]> = [
    ["oidc.clientSecretRef", document.oidc.clientSecretRef],
    ...document.session.jwtSecretRefs.map((ref, index): [string, unknown] => [`session.jwtSecretRefs[${index}]`, ref]),
    ["store.postgresUrlRef", document.store.postgresUrlRef]
  ];
  if (document.upstream.kind === "anthropic") refs.push(["upstream.apiKeyRef", document.upstream.apiKeyRef]);
  for (const [field, ref] of refs) {
    if (typeof ref !== "string" || !ref.startsWith(prefix) || ref.length === prefix.length) {
      throw new Error(`The gateway's ${field} must name one of this gateway's own secrets.`);
    }
  }
}

// Every write is version 1, so a second write for one gateway fails on the primary key.
export async function writeAppsGatewayVersion(gatewayId: string, document: AppsGatewayDocument): Promise<{ number: number; sha256: string }> {
  assertOwnSecretRefs(gatewayId, document);
  const written = { number: 1, sha256: appsGatewayVersionSha256(document) };
  await insertPersistedAppsGatewayVersion({
    createdAt: new Date().toISOString(),
    documentJson: JSON.stringify(pickAppsGatewayDocument(document)),
    gatewayId,
    ...written,
    state: "active"
  });
  return written;
}

export async function readActiveAppsGatewayVersion(
  gatewayId: string
): Promise<{ document: AppsGatewayDocument; number: number; sha256: string } | undefined> {
  const row = await loadPersistedAppsGatewayVersionInState(gatewayId, "active");
  if (!row) return undefined;
  let document: AppsGatewayDocument;
  let sha256: string;
  try {
    document = pickAppsGatewayDocument(JSON.parse(row.documentJson));
    sha256 = appsGatewayVersionSha256(document);
  } catch (error) {
    throw new Error(`The stored version ${row.number} of the gateway ${gatewayId} cannot be read.`, { cause: error });
  }
  if (sha256 !== row.sha256) {
    throw new Error(`The stored version ${row.number} of the gateway ${gatewayId} does not match its hash.`);
  }
  return { document, number: row.number, sha256 };
}

export async function deleteAppsGatewaySecrets(gatewayId: string): Promise<void> {
  await deletePersistedSecretsWithPrefix(appsGatewaySecretPrefix(gatewayId));
}

export async function deleteAppsGatewayData(gatewayId: string): Promise<void> {
  await deletePersistedAppsGatewayData(gatewayId, appsGatewaySecretPrefix(gatewayId));
}

export async function recordAppsGatewayEvent(gatewayId: string, event: AppsGatewayEvent): Promise<void> {
  await insertPersistedAppsGatewayEvent(gatewayId, {
    action: event.action,
    actorJson: JSON.stringify(event.actor),
    at: event.at,
    outcome: event.outcome,
    ...(event.version === undefined ? {} : { version: event.version })
  });
}

const appsGatewayActions: ReadonlySet<string> = new Set<AppsGatewayEvent["action"]>(["create", "start", "stop", "restart", "adopt", "remove"]);

function isAppsGatewayAction(action: string): action is AppsGatewayEvent["action"] {
  return appsGatewayActions.has(action);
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
    const { action } = row;
    const actor = parseActor(row.actorJson);
    if (!isAppsGatewayAction(action) || actor === undefined) {
      console.warn(`[apps-gateway] Skipped the event ${row.id} of the gateway ${gatewayId}: ${actor === undefined ? "its actor does not parse" : "its action is unknown"}.`);
      continue;
    }
    events.push({ action, actor, at: row.at, outcome: row.outcome, ...(row.version === undefined ? {} : { version: row.version }) });
  }
  return events;
}
