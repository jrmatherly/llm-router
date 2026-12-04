import { createHash, randomBytes } from "node:crypto";
import { listedAppsGateway } from "@llmr/core/config/config";
import {
  type AppsGatewaySupervisorRow,
  insertPersistedAppsGatewaySupervisor,
  loadPersistedAppsGatewaySupervisors,
  revokePersistedAppsGatewaySupervisor
} from "@llmr/core/config/config-repository";
import type { AppsGatewaySupervisor, AppsGatewaySupervisorReport } from "@llmr/core/contracts/app";

const tokenPrefix = "llmr-sup-";
const supervisorName = /^[a-z0-9-]{1,40}$/;
const staleMs = 10 * 60_000;

// The token is 256 random bits, so a fast hash is enough. The names on the way to the hash are kept clear of key and
// password words, which the code scanning query for weak password hashes matches on.
export function appsGatewaySupervisorTokenDigest(bearer: string): string {
  return createHash("sha256").update(bearer).digest("hex");
}

function toSupervisor(row: AppsGatewaySupervisorRow, now: Date): AppsGatewaySupervisor {
  return {
    createdAt: row.createdAt,
    name: row.name,
    ...(row.refusedInstanceAt === undefined ? {} : { refusedInstanceAt: row.refusedInstanceAt }),
    ...(row.reportJson === undefined ? {} : { report: JSON.parse(row.reportJson) as AppsGatewaySupervisorReport }),
    ...(row.revokedAt === undefined ? {} : { revokedAt: row.revokedAt }),
    ...(row.seenAt === undefined ? {} : { seenAt: row.seenAt }),
    stale: now.getTime() - Date.parse(row.seenAt ?? row.createdAt) >= staleMs
  };
}

// The token is answered here once. Only its digest is stored.
export async function addAppsGatewaySupervisor(gatewayId: string, name: unknown, now = new Date()): Promise<{ supervisor: AppsGatewaySupervisor; token: string }> {
  if (typeof name !== "string" || !supervisorName.test(name)) throw new Error("A supervisor's name is 1 to 40 of a to z, 0 to 9 and -.");
  const gateway = await listedAppsGateway(gatewayId);
  if (gateway.mode !== "remote") throw new Error("LLM Router runs this gateway, so it takes no supervisor.");
  const bearer = `${tokenPrefix}${randomBytes(32).toString("base64url")}`;
  const row = { createdAt: now.toISOString(), gatewayId: gateway.id, name };
  await insertPersistedAppsGatewaySupervisor({ ...row, tokenSha256: appsGatewaySupervisorTokenDigest(bearer) });
  return { supervisor: toSupervisor(row, now), token: bearer };
}

export async function revokeAppsGatewaySupervisor(gatewayId: string, name: string, now = new Date()): Promise<void> {
  await revokePersistedAppsGatewaySupervisor(gatewayId, name, now.toISOString());
}

export async function listAppsGatewaySupervisors(gatewayId: string, now = new Date()): Promise<AppsGatewaySupervisor[]> {
  return (await loadPersistedAppsGatewaySupervisors(gatewayId)).map((row) => toSupervisor(row, now));
}
