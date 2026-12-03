import { appsGatewayVersionSha256, pickAppsGatewayDocument, type AppsGatewayDocument } from "@llmr/core/agents/claude-apps-gateway/supervisor/document";
import {
  deletePersistedAppsGatewayData,
  deletePersistedSecretsWithPrefix,
  insertPersistedAppsGatewayEvent,
  insertPersistedAppsGatewayVersion,
  loadPersistedAppsGatewayEvents,
  loadPersistedAppsGatewayVersionInState
} from "@llmr/core/config/config-repository";
import type { AppsGatewayEvent } from "@llmr/core/contracts/app";

// The trailing colon keeps one gateway's prefix from matching another id that starts with it, so an id cannot hold one.
function appsGatewaySecretPrefix(gatewayId: string): string {
  if (!gatewayId) throw new Error("A gateway's secrets need its id.");
  if (gatewayId.includes(":")) throw new Error("A gateway id that holds a colon cannot name its secrets.");
  return `apps-gateway-secret:${gatewayId}:`;
}

export function appsGatewaySecretRef(gatewayId: string, name: string): string {
  return `${appsGatewaySecretPrefix(gatewayId)}${name}`;
}

// Phase 4a writes only version 1; the primary key refuses a second.
export async function writeAppsGatewayVersion(gatewayId: string, document: AppsGatewayDocument): Promise<{ number: number; sha256: string }> {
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
  return row && { document: JSON.parse(row.documentJson) as AppsGatewayDocument, number: row.number, sha256: row.sha256 };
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

export async function readAppsGatewayEvents(gatewayId: string, limit: number): Promise<AppsGatewayEvent[]> {
  return (await loadPersistedAppsGatewayEvents(gatewayId, limit)).map((row) => ({
    action: row.action as AppsGatewayEvent["action"],
    actor: JSON.parse(row.actorJson) as AppsGatewayEvent["actor"],
    at: row.at,
    outcome: row.outcome,
    ...(row.version === undefined ? {} : { version: row.version })
  }));
}
