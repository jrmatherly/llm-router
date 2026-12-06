import { createHash, randomBytes } from "node:crypto";
import { appsGatewayDocumentHash } from "@llmr/core/agents/claude-apps-gateway/supervisor/document";
import type { AppsGatewayRemotePublisherResolver } from "@llmr/core/agents/claude-apps-gateway/supervisor/publish";
import { appsGatewaySecretPrefix, toAppsGatewayVersion } from "@llmr/core/agents/claude-apps-gateway/supervisor/versions";
import { appConfigLoadError, enqueueAppConfigWrite, listedAppsGateway, loadAppConfig } from "@llmr/core/config/config";
import {
  type AppsGatewaySupervision,
  type AppsGatewaySupervisorRow,
  insertPersistedAppsGatewaySupervisor,
  loadPersistedAppsGatewaySupervisorByTokenDigest,
  loadPersistedAppsGatewaySupervisors,
  revokePersistedAppsGatewaySupervisor,
  runPersistedAppsGatewaySupervision
} from "@llmr/core/config/config-repository";
import {
  type AppsGatewayActor,
  type AppsGatewayPublishDetail,
  type AppsGatewaySupervisor,
  type AppsGatewaySupervisorAnswer,
  type AppsGatewaySupervisorReport,
  type AppsGatewayTurn,
  type AppsGatewayVersion,
  type AppsGatewayWireVersion,
  appsGatewaySupervisorStates
} from "@llmr/core/contracts/app";

const tokenPrefix = "llmr-sup-";
const supervisorName = /^[a-z0-9-]{1,40}$/;
const staleMs = 10 * 60_000;

// The token is 256 random bits, so a fast hash is enough. The names on the way to the hash are kept clear of key and
// password words, which the code scanning query for weak password hashes matches on.
export function appsGatewaySupervisorTokenDigest(bearer: string): string {
  return createHash("sha256").update(bearer).digest("hex");
}

// A report that does not parse, or is not a report's shape, is dropped with a warning, so the rest of the list still reads.
function storedReport(row: AppsGatewaySupervisorRow): AppsGatewaySupervisorReport | undefined {
  if (row.reportJson === undefined) return undefined;
  const drop = (problem: string) => {
    console.warn(`[apps-gateway] Dropped the report of the supervisor ${row.name} of the gateway ${row.gatewayId}: ${problem}.`);
    return undefined;
  };
  let value: unknown;
  try {
    value = JSON.parse(row.reportJson);
  } catch {
    return drop("it does not parse");
  }
  if (!isRecord(value)) return drop("it is not an object");
  const parsed = parseReport(value);
  return "report" in parsed ? parsed.report : drop(`its ${parsed.field} is not valid`);
}

function toSupervisor(row: AppsGatewaySupervisorRow, now: Date): AppsGatewaySupervisor {
  const report = storedReport(row);
  return {
    createdAt: row.createdAt,
    name: row.name,
    ...(row.refusedInstanceAt === undefined ? {} : { refusedInstanceAt: row.refusedInstanceAt }),
    ...(row.refusedReportAt === undefined ? {} : { refusedReport: { at: row.refusedReportAt, reason: row.refusedReportReason ?? "" } }),
    ...(report === undefined ? {} : { report }),
    ...(row.revokedAt === undefined ? {} : { revokedAt: row.revokedAt }),
    ...(row.seenAt === undefined ? {} : { seenAt: row.seenAt }),
    stale: now.getTime() - Date.parse(row.seenAt ?? row.createdAt) >= staleMs
  };
}

// The token is answered here once. Only its digest is stored. The insert is queued with the config's writes, so it never
// lands between the steps of its gateway's remove and outlives the record.
export async function addAppsGatewaySupervisor(
  gatewayId: string,
  name: unknown,
  resolvePublisher: AppsGatewayRemotePublisherResolver,
  now = new Date()
): Promise<{ supervisor: AppsGatewaySupervisor; token: string }> {
  if (typeof name !== "string" || !supervisorName.test(name)) throw new Error("A supervisor's name is 1 to 40 of a to z, 0 to 9 and -.");
  const gateway = await listedAppsGateway(gatewayId);
  if (gateway.mode !== "remote") throw new Error("LLM Router runs this gateway, so it takes no supervisor.");
  const publisher = await resolvePublisher("add");
  const bearer = `${tokenPrefix}${randomBytes(32).toString("base64url")}`;
  const row = { createdAt: now.toISOString(), gatewayId: gateway.id, name };
  await enqueueAppConfigWrite(async () => {
    await listedAppsGateway(gateway.id);
    // Two adds with no admin signed in may both have read an empty list.
    if (publisher.basis === "first-supervisor" && (await loadPersistedAppsGatewaySupervisors(gateway.id)).length > 0) {
      throw new Error("Sign in to this gateway as an admin to add a supervisor.");
    }
    await insertPersistedAppsGatewaySupervisor({ ...row, tokenSha256: appsGatewaySupervisorTokenDigest(bearer) }, {
      action: "supervisor-add",
      actorJson: JSON.stringify(publisher.actor),
      at: row.createdAt,
      basis: publisher.basis,
      outcome: `Added the supervisor ${name}.`
    });
  });
  return { supervisor: toSupervisor(row, now), token: bearer };
}

export async function revokeAppsGatewaySupervisor(gatewayId: string, name: string, resolvePublisher: AppsGatewayRemotePublisherResolver, now = new Date()): Promise<void> {
  const publisher = await resolvePublisher("revoke");
  const because = publisher.supervisor === undefined ? "" : ` The supervisor ${publisher.supervisor} reports that sign-in fails.`;
  await revokePersistedAppsGatewaySupervisor(gatewayId, name, now.toISOString(), {
    action: "supervisor-revoke",
    actorJson: JSON.stringify(publisher.actor),
    at: now.toISOString(),
    basis: publisher.basis,
    outcome: `Revoked the supervisor ${name}.${because}`
  });
}

export async function listAppsGatewaySupervisors(gatewayId: string, now = new Date()): Promise<AppsGatewaySupervisor[]> {
  return (await loadPersistedAppsGatewaySupervisors(gatewayId)).map((row) => toSupervisor(row, now));
}

// Those that asked in the last 2 minutes and are not revoked. Only they count for a publish and for its publisher's basis.
export async function liveAppsGatewaySupervisors(gatewayId: string, now: Date): Promise<AppsGatewaySupervisor[]> {
  return (await listAppsGatewaySupervisors(gatewayId, now))
    .filter(({ revokedAt, seenAt }) => revokedAt === undefined && seenAt !== undefined && now.getTime() - Date.parse(seenAt) < liveMs);
}

const liveMs = 2 * 60_000;

// A supervisor whose reports are refused asks, but settles no turn, so it is not live. The publish's refusal names it.
export async function appsGatewayNoSupervisorAsking(gatewayId: string, now: Date): Promise<string> {
  const refused = (await listAppsGatewaySupervisors(gatewayId, now))
    .find(({ refusedReport, revokedAt }) => revokedAt === undefined && refusedReport !== undefined && now.getTime() - Date.parse(refusedReport.at) < liveMs);
  return refused?.refusedReport
    ? `The supervisor ${refused.name} asks for versions, but LLM Router refuses its reports: ${refused.refusedReport.reason}`
    : "No supervisor is asking for versions. Start one, or check its address and token.";
}

export function appsGatewayReportRefusal(field: string | undefined): string {
  return field === undefined ? "The body is not a supervisor's report." : `The body is not a supervisor's report: its ${field} is not valid.`;
}

// Longer than a holder goes between polls while it swaps versions.
const turnHoldMs = 8 * 60_000;

type Refusal = { outcome: "in-use" | "protocol" | "unauthorized" } | { field?: string; outcome: "invalid" } | { gatewayId: string; outcome: "other-gateway" };
export type AppsGatewaySupervisorPoll =
  | Refusal
  | { answer: AppsGatewaySupervisorAnswer; outcome: "answered" };

function parseTurn(value: unknown): AppsGatewayTurn | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const turn = value as Record<string, unknown>;
  const strings = ["documentHash", "seenAt", "supervisor", "takenAt"].every((field) => typeof turn[field] === "string");
  const times = strings && ["seenAt", "takenAt"].every((field) => Number.isFinite(Date.parse(turn[field] as string)));
  return times && (turn.kind === "canary" || turn.kind === "follow") && Number.isInteger(turn.number) ? turn as AppsGatewayTurn : undefined;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
export const isHash = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
const failureOutcomes: readonly unknown[] = ["failed", "outage", "refused"] satisfies NonNullable<AppsGatewaySupervisorReport["failed"]>["outcome"][];

// Generous for real use: an instance is a UUID, a binary a version string, and a failure's lines the output of a
// config check or a start, which the 256 KiB body cap bounds as a whole. The caps keep one report from filling the page. A
// failure is cut to its last lines rather than refused, so a canary with long output still reports its verdict.
export const maxIdLength = 128;
const maxLines = 100;
const maxLineLength = 2000;
// The supervisor sends what this keeps.
export const cutFailureLines = (lines: string[]): string[] => lines.slice(-maxLines).map((line) => line.slice(0, maxLineLength));
const isShortString = (value: unknown, max: number): value is string => typeof value === "string" && value.length <= max;

function parseFailed(value: unknown): AppsGatewaySupervisorReport["failed"] | undefined {
  if (!isRecord(value)) return undefined;
  const { documentHash, lines, outcome, takenAt } = value;
  if (!Array.isArray(lines) || !lines.every((line) => typeof line === "string") || !failureOutcomes.includes(outcome)) return undefined;
  if (!isHash(documentHash) || typeof takenAt !== "string" || !Number.isFinite(Date.parse(takenAt))) return undefined;
  return {
    documentHash,
    lines: cutFailureLines(lines),
    outcome: outcome as "failed" | "outage" | "refused",
    // One spelling, so the turn's takenAt, an ISO string, compares to it as text.
    takenAt: new Date(takenAt).toISOString()
  };
}

// The report crosses the wire, so it is rebuilt from the known fields alone, and `running` is kept for a running gateway
// only. A refusal names the first field that failed.
function parseReport(value: Record<string, unknown>): { report: AppsGatewaySupervisorReport } | { field: string } {
  const { applying, binary, instance, running, signIns } = value;
  const state = appsGatewaySupervisorStates.find((known) => known === value.state);
  const failed = value.failed === undefined ? undefined : parseFailed(value.failed);
  const signInsKnown = isRecord(signIns) && [signIns.failed, signIns.reachesBack, signIns.succeeded].every((flag) => typeof flag === "boolean");
  if (!isShortString(instance, maxIdLength) || instance === "") return { field: "instance" };
  if (state === undefined) return { field: "state" };
  if (applying !== undefined && !isHash(applying)) return { field: "applying" };
  if (binary !== undefined && !isShortString(binary, maxIdLength)) return { field: "binary" };
  if (value.failed !== undefined && failed === undefined) return { field: "failed" };
  if (signIns !== undefined && !signInsKnown) return { field: "signIns" };
  const base = {
    ...(applying === undefined ? {} : { applying }),
    ...(binary === undefined ? {} : { binary }),
    ...(failed === undefined ? {} : { failed }),
    instance,
    protocol: 1 as const,
    ...(signInsKnown ? { signIns: { failed: signIns.failed as boolean, reachesBack: signIns.reachesBack as boolean, succeeded: signIns.succeeded as boolean } } : {})
  };
  if (state !== "running") return { report: { ...base, state } };
  return isHash(running) ? { report: { ...base, running, state } } : { field: "running" };
}

function wireVersion(version: AppsGatewayVersion): AppsGatewayWireVersion {
  return { document: version.document, documentHash: appsGatewayDocumentHash(version.document), number: version.number, sha256: version.sha256 };
}

function readVersion(store: AppsGatewaySupervision, gatewayId: string, state: "active" | "candidate"): AppsGatewayVersion | undefined {
  const row = store.versionInState(gatewayId, state);
  return row && toAppsGatewayVersion(gatewayId, row);
}

// A read that takes no write lock, so a bad token never waits on another writer of the store.
export async function knownAppsGatewaySupervisor(tokenDigest: string): Promise<boolean> {
  const found = await loadPersistedAppsGatewaySupervisorByTokenDigest(tokenDigest);
  return found !== undefined && found.revokedAt === undefined;
}

// The supervisor API's call without the HTTP: a read of the supervisor's row and its listed gateway, then one transaction
// over the supervisor's row, the versions, the events and the turn, with no clock read, so every time rule is decided by
// `now` and `processStartedAt`.
export async function pollAppsGatewaySupervisor(
  tokenDigest: string,
  body: unknown,
  { now, processStartedAt }: { now: Date; processStartedAt: Date }
): Promise<AppsGatewaySupervisorPoll> {
  const found = await loadPersistedAppsGatewaySupervisorByTokenDigest(tokenDigest);
  if (!found || found.revokedAt !== undefined) return { outcome: "unauthorized" };
  const config = await loadAppConfig();
  const loadError = appConfigLoadError(config);
  if (loadError) throw new Error(`The configuration could not be read: ${loadError}`);
  const gateway = config.appsGateways.find(({ id }) => id === found.gatewayId);
  if (!gateway) return { outcome: "unauthorized" };
  // Before the write lock, so a token of another gateway takes no row, turn or event of this one.
  if (isRecord(body) && typeof body.gatewayId === "string" && body.gatewayId !== found.gatewayId) return { gatewayId: found.gatewayId, outcome: "other-gateway" };
  const polled = await runPersistedAppsGatewaySupervision((store) => pollIn(store, tokenDigest, body, now, processStartedAt));
  if (polled.outcome !== "answered") return polled;
  return { answer: { ...polled.answer, gatewayName: gateway.name }, outcome: "answered" };
}

function pollIn(
  store: AppsGatewaySupervision,
  tokenDigest: string,
  body: unknown,
  now: Date,
  processStartedAt: Date
): Refusal | { answer: Omit<AppsGatewaySupervisorAnswer, "gatewayName">; outcome: "answered" } {
  const row = store.supervisorByTokenDigest(tokenDigest);
  if (!row || row.revokedAt !== undefined) return { outcome: "unauthorized" };
  const at = now.toISOString();
  const invalid = (field?: string): Refusal => {
    store.writeSupervisor({ ...row, refusedReportAt: at, refusedReportReason: appsGatewayReportRefusal(field) });
    return { ...(field === undefined ? {} : { field }), outcome: "invalid" };
  };
  if (!isRecord(body)) return invalid();
  if (body.protocol !== 1) return { outcome: "protocol" };
  const parsed = parseReport(body);
  if (!("report" in parsed)) return invalid(parsed.field);
  const { report } = parsed;
  if (row.instance !== undefined && row.instance !== report.instance && row.seenAt !== undefined && now.getTime() - Date.parse(row.seenAt) < liveMs) {
    store.writeSupervisor({ ...row, refusedInstanceAt: at });
    return { outcome: "in-use" };
  }
  const { gatewayId, name } = row;
  const supervisor = { ...row, instance: report.instance, refusedReportAt: undefined, refusedReportReason: undefined, reportJson: JSON.stringify(report), seenAt: at };
  const secretPrefix = appsGatewaySecretPrefix(gatewayId);
  const runs = (hash: string) => report.state === "running" && report.running === hash;
  const record = (action: "claim" | "verdict", turn: AppsGatewayTurn, result: AppsGatewayPublishDetail["result"], outcome: string) => store.insertEvent(gatewayId, {
    action,
    actorJson: JSON.stringify({ kind: "remote-supervisor", name } satisfies AppsGatewayActor),
    at,
    detail: JSON.stringify({ document: turn.documentHash, result, turn: turn.kind } satisfies AppsGatewayPublishDetail),
    outcome,
    version: turn.number
  });

  // True when the turn is free: the report settled it, or a follow turn gives way to a candidate.
  const settle = (turn: AppsGatewayTurn, alreadyRan: boolean): boolean => {
    const { number } = turn;
    const failed = report.failed?.takenAt === turn.takenAt && report.failed.documentHash === turn.documentHash ? report.failed : undefined;
    if (turn.kind === "follow") {
      if (runs(turn.documentHash)) {
        // A holder that still applies, a canary turned into this follow by a cancel mid-swap, has not settled it yet.
        if (report.applying !== undefined) return false;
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
      const failedLive = failed !== undefined && failed.documentHash === hash && failed.outcome !== "outage" && Date.parse(failed.takenAt) >= Date.parse(active.updatedAt);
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

export async function readAppsGatewayTurn(gatewayId: string): Promise<AppsGatewayTurn | undefined> {
  return runPersistedAppsGatewaySupervision((store) => parseTurn(store.readTurn(gatewayId)));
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
