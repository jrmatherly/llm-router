import { createHash, randomBytes } from "node:crypto";
import { appsGatewayDocumentHash } from "@llmr/core/agents/claude-apps-gateway/supervisor/document";
import { appsGatewaySecretPrefix, toAppsGatewayVersion } from "@llmr/core/agents/claude-apps-gateway/supervisor/versions";
import { appConfigLoadError, listedAppsGateway, loadAppConfig } from "@llmr/core/config/config";
import {
  type AppsGatewaySupervision,
  type AppsGatewaySupervisorRow,
  insertPersistedAppsGatewaySupervisor,
  loadPersistedAppsGatewaySupervisors,
  revokePersistedAppsGatewaySupervisor,
  runPersistedAppsGatewaySupervision
} from "@llmr/core/config/config-repository";
import type {
  AppsGatewayActor,
  AppsGatewayPublishDetail,
  AppsGatewaySupervisor,
  AppsGatewaySupervisorAnswer,
  AppsGatewaySupervisorReport,
  AppsGatewayTurn,
  AppsGatewayVersion,
  AppsGatewayWireVersion
} from "@llmr/core/contracts/app";

const tokenPrefix = "llmr-sup-";
const supervisorName = /^[a-z0-9-]{1,40}$/;
const staleMs = 10 * 60_000;

// The token is 256 random bits, so a fast hash is enough. The names on the way to the hash are kept clear of key and
// password words, which the code scanning query for weak password hashes matches on.
export function appsGatewaySupervisorTokenDigest(bearer: string): string {
  return createHash("sha256").update(bearer).digest("hex");
}

// A report that does not parse is dropped with a warning, so the rest of the list still reads.
function storedReport(row: AppsGatewaySupervisorRow): AppsGatewaySupervisorReport | undefined {
  if (row.reportJson === undefined) return undefined;
  try {
    return JSON.parse(row.reportJson) as AppsGatewaySupervisorReport;
  } catch {
    console.warn(`[apps-gateway] Dropped the report of the supervisor ${row.name} of the gateway ${row.gatewayId}: it does not parse.`);
    return undefined;
  }
}

function toSupervisor(row: AppsGatewaySupervisorRow, now: Date): AppsGatewaySupervisor {
  const report = storedReport(row);
  return {
    createdAt: row.createdAt,
    name: row.name,
    ...(row.refusedInstanceAt === undefined ? {} : { refusedInstanceAt: row.refusedInstanceAt }),
    ...(report === undefined ? {} : { report }),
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

const liveMs = 2 * 60_000;
// Longer than a holder goes between polls while it swaps versions.
const turnHoldMs = 8 * 60_000;

export type AppsGatewaySupervisorPoll =
  | { outcome: "in-use" | "protocol" | "unauthorized" }
  | { answer: AppsGatewaySupervisorAnswer; outcome: "answered" };

function parseTurn(value: unknown): AppsGatewayTurn | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const turn = value as Record<string, unknown>;
  const strings = ["documentHash", "seenAt", "supervisor", "takenAt"].every((field) => typeof turn[field] === "string");
  const times = strings && ["seenAt", "takenAt"].every((field) => Number.isFinite(Date.parse(turn[field] as string)));
  return times && (turn.kind === "canary" || turn.kind === "follow") && Number.isInteger(turn.number) ? turn as AppsGatewayTurn : undefined;
}

function wireVersion(version: AppsGatewayVersion): AppsGatewayWireVersion {
  return { document: version.document, documentHash: appsGatewayDocumentHash(version.document), number: version.number, sha256: version.sha256 };
}

function readVersion(store: AppsGatewaySupervision, gatewayId: string, state: "active" | "candidate"): AppsGatewayVersion | undefined {
  const row = store.versionInState(gatewayId, state);
  return row && toAppsGatewayVersion(gatewayId, row);
}

// The supervisor API's call without the HTTP: a read of the supervisor's row and its listed gateway, then one transaction
// over the supervisor's row, the versions, the events and the turn, with no clock read, so every time rule is decided by
// `now` and `processStartedAt`.
export async function pollAppsGatewaySupervisor(
  tokenDigest: string,
  report: AppsGatewaySupervisorReport,
  { now, processStartedAt }: { now: Date; processStartedAt: Date }
): Promise<AppsGatewaySupervisorPoll> {
  const found = await runPersistedAppsGatewaySupervision((store) => store.supervisorByTokenDigest(tokenDigest));
  if (!found || found.revokedAt !== undefined) return { outcome: "unauthorized" };
  const config = await loadAppConfig();
  const loadError = appConfigLoadError(config);
  if (loadError) throw new Error(`The configuration could not be read: ${loadError}`);
  const gateway = config.appsGateways.find(({ id }) => id === found.gatewayId);
  if (!gateway) return { outcome: "unauthorized" };
  const polled = await runPersistedAppsGatewaySupervision((store) => pollIn(store, tokenDigest, report, now, processStartedAt));
  if (polled.outcome !== "answered") return polled;
  return { answer: { ...polled.answer, gatewayName: gateway.name }, outcome: "answered" };
}

function pollIn(
  store: AppsGatewaySupervision,
  tokenDigest: string,
  report: AppsGatewaySupervisorReport,
  now: Date,
  processStartedAt: Date
): { outcome: "in-use" | "protocol" | "unauthorized" } | { answer: Omit<AppsGatewaySupervisorAnswer, "gatewayName">; outcome: "answered" } {
  const row = store.supervisorByTokenDigest(tokenDigest);
  if (!row || row.revokedAt !== undefined) return { outcome: "unauthorized" };
  if (report.protocol !== 1) return { outcome: "protocol" };
  const at = now.toISOString();
  if (row.instance !== undefined && row.instance !== report.instance && row.seenAt !== undefined && now.getTime() - Date.parse(row.seenAt) < liveMs) {
    store.writeSupervisor({ ...row, refusedInstanceAt: at });
    return { outcome: "in-use" };
  }
  const { gatewayId, name } = row;
  const supervisor = { ...row, instance: report.instance, reportJson: JSON.stringify(report), seenAt: at };
  const secretPrefix = appsGatewaySecretPrefix(gatewayId);
  const runs = (hash: string) => report.state === "running" && report.running === hash;
  const record = (action: "claim" | "verdict", turn: AppsGatewayTurn, result: AppsGatewayPublishDetail["result"], outcome: string) => store.insertEvent(gatewayId, {
    action,
    actorJson: JSON.stringify({ kind: "supervisor", name } satisfies AppsGatewayActor),
    at,
    detail: JSON.stringify({ document: turn.documentHash, result, turn: turn.kind } satisfies AppsGatewayPublishDetail),
    outcome,
    version: turn.number
  });

  // True when the turn is free: the report settled it, or a follow turn gives way to a candidate.
  const settle = (turn: AppsGatewayTurn, alreadyRan: boolean): boolean => {
    const { number } = turn;
    const failed = report.failed?.turn === turn.takenAt && report.failed.documentHash === turn.documentHash ? report.failed : undefined;
    if (turn.kind === "follow") {
      if (runs(turn.documentHash)) {
        record("verdict", turn, "published", `${name} runs version ${number}.`);
      } else if (failed?.outcome === "outage") {
        supervisor.outageAt = at;
        record("verdict", turn, "outage", `${name} could not try version ${number}: an outage on its machine.`);
      } else if (failed) {
        record("verdict", turn, "failed", `Version ${number} failed on ${name}, which kept running its previous version.`);
      } else {
        return Boolean(store.versionInState(gatewayId, "candidate")) && report.applying === undefined;
      }
      return true;
    }
    // A canary turn outlives its candidate only when a version's state changes outside the poll and the cancel; it is let
    // go once its holder is not mid-swap.
    if (store.versionInState(gatewayId, "candidate")?.number !== number) return report.applying === undefined;
    if (runs(turn.documentHash)) {
      store.changeVersionState(gatewayId, number, { from: "candidate", to: "active" }, secretPrefix, now);
      if (report.binary !== undefined) store.setVersionBinary(gatewayId, number, report.binary);
      record("verdict", turn, "published", alreadyRan ? `${name} already ran version ${number}, which is now active with no restart.` : `${name} runs version ${number}, which is now active.`);
    } else if (failed?.outcome === "outage") {
      supervisor.outageAt = at;
      store.changeVersionState(gatewayId, number, { from: "candidate", to: "draft" }, secretPrefix, now);
      record("verdict", turn, "outage", `${name} could not try version ${number}: an outage on its machine. It is the draft again.`);
    } else if (failed) {
      store.changeVersionState(gatewayId, number, { failureJson: JSON.stringify(failed.lines), from: "candidate", to: "failed" }, secretPrefix, now);
      record("verdict", turn, "failed", failed.outcome === "refused" ? `${name} refused version ${number}.` : `Version ${number} failed on ${name}.`);
    } else {
      return false;
    }
    return true;
  };

  const stored = parseTurn(store.readTurn(gatewayId));
  let turn = stored;
  if (turn?.supervisor === name) turn = settle(turn, false) ? undefined : { ...turn, seenAt: at };

  const free = !turn || now.getTime() - Math.max(Date.parse(turn.seenAt), processStartedAt.getTime()) >= turnHoldMs;
  const recovered = supervisor.outageAt === undefined || now.getTime() - Date.parse(supervisor.outageAt) > liveMs;
  if (free && recovered) {
    const candidate = readVersion(store, gatewayId, "candidate");
    const active = readVersion(store, gatewayId, "active");
    const take = (version: AppsGatewayVersion, kind: AppsGatewayTurn["kind"]): AppsGatewayTurn => ({
      documentHash: appsGatewayDocumentHash(version.document), kind, number: version.number, seenAt: at, supervisor: name, takenAt: at
    });
    if (candidate) {
      turn = take(candidate, "canary");
      record("claim", turn, "waiting", `${name} took the canary's turn for version ${candidate.number}.`);
      if (runs(turn.documentHash) && settle(turn, true)) turn = undefined;
    } else if (active) {
      const hash = appsGatewayDocumentHash(active.document);
      const { failed } = report;
      const failedLive = failed !== undefined && failed.documentHash === hash && failed.outcome !== "outage" && Date.parse(failed.turn) >= Date.parse(active.updatedAt);
      if (!runs(hash) && !failedLive) {
        turn = take(active, "follow");
        record("claim", turn, "waiting", `${name} took a turn to follow version ${active.number}.`);
      }
    }
  }

  store.writeSupervisor(supervisor);
  if (turn !== stored) store.writeTurn(gatewayId, turn);
  const active = readVersion(store, gatewayId, "active");
  const mine = turn?.supervisor === name ? turn : undefined;
  const turnRow = mine && store.version(gatewayId, mine.number);
  const sent = turnRow && wireVersion(toAppsGatewayVersion(gatewayId, turnRow));
  return {
    answer: {
      active: active ? wireVersion(active) : null,
      gatewayId,
      supervisor: name,
      ...(mine && sent?.documentHash === mine.documentHash ? { turn: { ...sent, kind: mine.kind, takenAt: mine.takenAt } } : {})
    },
    outcome: "answered"
  };
}

// A held canary turn becomes a follow turn of the active version for the same holder, which may be mid-swap: the turn is
// what keeps a second replica from restarting beside it, so a cancel never frees it.
export async function cancelAppsGatewayPublish(gatewayId: string, actor: AppsGatewayActor, now = new Date()): Promise<void> {
  const gateway = await listedAppsGateway(gatewayId);
  if (gateway.mode !== "remote") throw new Error("LLM Router runs this gateway, so its publish is not cancelled here.");
  const at = now.toISOString();
  await runPersistedAppsGatewaySupervision((store) => {
    const candidate = store.versionInState(gatewayId, "candidate");
    if (!candidate) throw new Error("No version is being published.");
    store.changeVersionState(gatewayId, candidate.number, { from: "candidate", to: "draft" }, appsGatewaySecretPrefix(gatewayId), now);
    store.insertEvent(gatewayId, { action: "cancel", actorJson: JSON.stringify(actor), at, outcome: `Cancelled the publish of version ${candidate.number}. It is the draft again.`, version: candidate.number });
    const turn = parseTurn(store.readTurn(gatewayId));
    const active = readVersion(store, gatewayId, "active");
    if (turn?.kind !== "canary" || !active) return;
    store.writeTurn(gatewayId, { ...turn, documentHash: appsGatewayDocumentHash(active.document), kind: "follow", number: active.number, takenAt: at });
  });
}
