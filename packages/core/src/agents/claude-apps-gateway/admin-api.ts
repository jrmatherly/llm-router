import type {
  AppsGatewayAdminResult,
  AppsGatewayAdminUnavailable,
  AppsGatewayAdminVia,
  AppsGatewayAudit,
  AppsGatewayAuditEvent,
  AppsGatewayCap,
  AppsGatewayCapPeriod,
  AppsGatewayCapScope,
  AppsGatewaySpend,
  AppsGatewaySpendRow,
  ManagedAppsGateway
} from "@llmr/core/contracts/app";
import { credentialEchoed, credentialInError, hideCredentials, list, malformed, parseAnswer, record, statusSentence, text } from "@llmr/core/agents/claude-apps-gateway/answer-shape";
import { claudeAppsGatewaySessionExpired, gatewayRequest, type ClaudeAppsGatewayAdminSession } from "@llmr/core/agents/claude-apps-gateway/session-store";
import { readAppsGatewayVersion } from "@llmr/core/agents/claude-apps-gateway/status";
import { isRecord, readString } from "@llmr/core/agents/local-providers/shared";
import { readAppsGatewayAdminKey } from "@llmr/core/config/config";

export type AppsGatewayAdminTarget = { gateway: ManagedAppsGateway; session: ClaudeAppsGatewayAdminSession | undefined; sessionError?: Error };

type AdminCall = {
  body?: unknown;
  label: string;
  maxBytes?: number;
  method: "DELETE" | "GET" | "POST";
  only?: "bearer" | "key";
  path: string;
  write: boolean;
};
type AdminReply = { message?: string; payload: Record<string, unknown> | undefined; status: number };

const capsPath = "/v1/organizations/spend_limits";
const costReportVersion = [2, 1, 317];
const dayMs = 86_400_000;
const largeAnswerBytes = 2 * 1024 * 1024;

export async function readAppsGatewayCaps(target: () => Promise<AppsGatewayAdminTarget>): Promise<AppsGatewayAdminResult<{ caps: AppsGatewayCap[]; more: boolean }>> {
  const call: AdminCall = { label: "caps list", maxBytes: largeAnswerBytes, method: "GET", path: `${capsPath}?limit=1000`, write: false };
  return readAnswer(await target(), call, (payload) => ({ caps: list(payload.data).map(readCap), more: bool(payload.has_more) }));
}

export async function createAppsGatewayCap(target: () => Promise<AppsGatewayAdminTarget>, draft: unknown, via?: unknown): Promise<AppsGatewayAdminResult<AppsGatewayCap>> {
  const call: AdminCall = { body: capBody(draft), label: "cap create", method: "POST", only: namedVia(via), path: capsPath, write: true };
  return readAnswer(await target(), call, readCap);
}

export async function deleteAppsGatewayCap(target: () => Promise<AppsGatewayAdminTarget>, capId: unknown, via?: unknown): Promise<AppsGatewayAdminResult<{ deleted: true }>> {
  if (typeof capId !== "string" || !/^spl_[A-Za-z0-9]+$/.test(capId)) {
    throw new Error("This is not a gateway cap id.");
  }
  const call: AdminCall = { label: "cap delete", method: "DELETE", only: namedVia(via), path: `${capsPath}/${capId}`, write: true };
  const result = await adminCall(await target(), call);
  if (result.state !== "ok") return result;
  const reply = result.value;
  // not_found_error means the cap was already gone.
  const gone = reply.status === 404 && isRecord(reply.payload?.error) && reply.payload.error.type === "not_found_error";
  return { state: "ok", value: gone ? { deleted: true } : readReply(call.label, reply, () => ({ deleted: true as const })), via: result.via };
}

export async function readAppsGatewaySpend(target: () => Promise<AppsGatewayAdminTarget>, period: unknown, nowMs = Date.now()): Promise<AppsGatewayAdminResult<AppsGatewaySpend>> {
  if (!isPeriod(period)) {
    throw new Error("A spend period is daily, weekly or monthly.");
  }
  const resolved = await target();
  const [spend, version] = await Promise.all([readAppsGatewayEffective(resolved, period, 200), readAppsGatewayVersion(resolved.gateway.url)]);
  if (spend.state !== "ok") return spend;
  const cost = await readCostByDay(resolved, spend.via, version, nowMs);
  return { state: "ok", value: { ...cost, more: spend.value.more, period, rows: spend.value.rows }, via: spend.via };
}

export async function readAppsGatewayEffective(
  target: AppsGatewayAdminTarget,
  period: AppsGatewayCapPeriod,
  limit: number,
  label = "spend"
): Promise<AppsGatewayAdminResult<{ more: boolean; rows: AppsGatewaySpendRow[] }>> {
  const query = new URLSearchParams({ "period[]": period, sort: "spend_desc", limit: String(limit) });
  const call: AdminCall = { label, maxBytes: largeAnswerBytes, method: "GET", path: `${capsPath}/effective?${query}`, write: false };
  return readAnswer(target, call, (payload) => ({ more: "next_page" in payload ? payload.next_page !== null : malformed(), rows: list(payload.data).map(readSpendRow) }));
}

export async function readAppsGatewayAudit(target: () => Promise<AppsGatewayAdminTarget>, afterId?: unknown): Promise<AppsGatewayAdminResult<AppsGatewayAudit>> {
  if (afterId !== undefined && (typeof afterId !== "string" || !afterId)) {
    throw new Error("Older audit events are asked for after an event id.");
  }
  const query = new URLSearchParams({ limit: "100", ...(afterId ? { after_id: afterId } : {}) });
  const call: AdminCall = { label: "audit", maxBytes: largeAnswerBytes, method: "GET", path: `${capsPath}/audit?${query}`, write: false };
  return readAnswer(await target(), call, (payload) => ({ events: list(payload.data).map(readAuditEvent), more: bool(payload.has_more) }));
}

async function adminCall(target: AppsGatewayAdminTarget, call: AdminCall): Promise<AppsGatewayAdminResult<AdminReply>> {
  const { gateway, session, sessionError } = target;
  let storedKey: Promise<string | undefined> | undefined;
  const readKey = () => (storedKey ??= readAppsGatewayAdminKey(gateway));
  // A key that cannot be read must not replace the error being reported, and the bearer is still hidden.
  const secrets = async () => [session?.accessToken, await readKey().catch(() => undefined)];
  const send = async (headers: Record<string, string>): Promise<AdminReply> => {
    let answer: Awaited<ReturnType<typeof gatewayRequest>>;
    try {
      answer = await gatewayRequest(`${gateway.url}${call.path}`, {
        ...(call.body === undefined ? {} : { body: JSON.stringify(call.body) }),
        headers: { accept: "application/json", ...(call.body === undefined ? {} : { "content-type": "application/json" }), ...headers },
        method: call.method
      }, call.label, { maxBytes: call.maxBytes ?? 65536, redirect: "manual", timeoutMs: 5000 });
    } catch (error) {
      // fetch names a header value it refuses, such as a credential with a line break.
      throw withoutCredentials(error, await secrets());
    }
    const { payload, response } = answer;
    const message = readString(isRecord(payload?.error) ? payload.error.message : undefined);
    if (!message) return { payload, status: response.status };
    // A gateway that echoes a credential must not get it into an error the page shows or a log keeps.
    return { message: hideCredentials(message, await secrets(), credentialEchoed), payload, status: response.status };
  };
  let refusal: AdminReply | undefined;
  if (session && !claudeAppsGatewaySessionExpired(session) && call.only !== "key") {
    const reply = await send({ authorization: `Bearer ${session.accessToken}` });
    if (reply.status !== 401 && reply.status !== 403) return answered(reply, "bearer");
    refusal = reply;
  }
  const key = call.only === "bearer" ? undefined : await readKey();
  if (!key) {
    if (gateway.adminKey && call.only !== "bearer") return unavailable("key-missing");
    if (refusal) return unavailable("not-admin", refusal.message);
    // A refresh that failed for another reason than a refusal is not a sign-out.
    if (sessionError && call.only !== "key") throw sessionError;
    return unavailable("signed-out");
  }
  if (gateway.adminKey?.access === "read" && call.write) return unavailable("read-only-key");
  const reply = await send({ "x-api-key": key });
  // The gateway answers a write with a read key 403 and keeps serving that key's reads.
  if (reply.status === 403 && call.write) return unavailable("read-only-key", reply.message);
  if (reply.status === 401 || reply.status === 403) return unavailable("key-refused", reply.message);
  return answered(reply, "key");
}

function withoutCredentials(error: unknown, secrets: Array<string | undefined>): Error {
  if (!(error instanceof Error)) return new Error(hideCredentials(String(error), secrets, credentialInError));
  const message = hideCredentials(error.message, secrets, credentialInError);
  if (message !== error.message) Object.assign(error, { message, stack: `${error.name}: ${message}` });
  // hideCredentials does not reach a cause, which a log prints with the error, so the cause is dropped.
  return Object.assign(error, { cause: undefined });
}

function namedVia(via: unknown): AppsGatewayAdminVia | undefined {
  if (via === undefined || via === "bearer" || via === "key") return via;
  throw new Error("A change is made with the sign-in or the stored key.");
}

// An admin route that exists answers its 404 with the error envelope, so a 404 without one is read as no admin API.
function answered(reply: AdminReply, via: "bearer" | "key"): AppsGatewayAdminResult<AdminReply> {
  return reply.status === 404 && !isRecord(reply.payload?.error) ? unavailable("no-admin-api") : { state: "ok", value: reply, via };
}

function unavailable(reason: AppsGatewayAdminUnavailable, message?: string): { message?: string; reason: AppsGatewayAdminUnavailable; state: "unavailable" } {
  return { ...(message ? { message } : {}), reason, state: "unavailable" };
}

async function readAnswer<T>(target: AppsGatewayAdminTarget, call: AdminCall, parse: (payload: Record<string, unknown>) => T): Promise<AppsGatewayAdminResult<T>> {
  const result = await adminCall(target, call);
  return result.state === "ok" ? { state: "ok", value: readReply(call.label, result.value, parse), via: result.via } : result;
}

function readReply<T>(label: string, reply: AdminReply, parse: (payload: Record<string, unknown>) => T): T {
  if (reply.status >= 200 && reply.status < 300) {
    return parseAnswer(label, reply.payload, parse);
  }
  if (reply.status === 400 && reply.message) {
    throw new Error(reply.message);
  }
  throw new Error(statusSentence(reply.status, label));
}

async function readCostByDay(
  target: AppsGatewayAdminTarget,
  only: "bearer" | "key",
  version: string | undefined,
  nowMs: number
): Promise<Pick<AppsGatewaySpend, "costByDay" | "costUnavailable">> {
  if (!costReportSupported(version)) {
    return { costUnavailable: `This gateway runs ${version}, and its cost report needs 2.1.317 or later.` };
  }
  const today = Math.floor(nowMs / dayMs) * dayMs;
  const query = new URLSearchParams({ starting_at: utcStamp(today - 30 * dayMs), ending_at: utcStamp(today + dayMs), time_bucket_width: "1d" });
  try {
    const call: AdminCall = { label: "cost report", method: "GET", only, path: `/v1/organizations/analytics/cost?${query}`, write: false };
    const result = await readAnswer(target, call, (payload) => list(payload.data).map(readCostDay));
    if (result.state === "ok") return { costByDay: result.value };
    if (result.reason === "no-admin-api") return { costUnavailable: "The gateway gave no cost report." };
    if (result.reason === "signed-out") return { costUnavailable: "The sign-in ended before the cost report was read." };
    if (result.reason === "key-missing") return { costUnavailable: "The stored admin key is missing, so the cost report was not read." };
    return { costUnavailable: result.message ? `The gateway refused the cost report. ${result.message}` : "The gateway refused the cost report." };
  } catch (error) {
    return { costUnavailable: error instanceof Error ? error.message : String(error) };
  }
}

// An unreadable version is asked anyway, and a gateway without the route then answers a 404 that reads as no cost report.
function costReportSupported(version: string | undefined): boolean {
  const parts = /^(\d+)\.(\d+)\.(\d+)/.exec(version ?? "")?.slice(1).map(Number);
  if (!parts) return true;
  const index = parts.findIndex((part, position) => part !== costReportVersion[position]);
  return index === -1 || parts[index] > costReportVersion[index];
}

function utcStamp(ms: number): string {
  return `${new Date(ms).toISOString().slice(0, 19)}Z`;
}

function capBody(draft: unknown): Record<string, unknown> {
  const { amountCents, period, pooledBudgetCents, scope } = isRecord(draft) ? draft : {};
  if (amountCents !== null && !wholeCents(amountCents)) {
    throw new Error("A cap's amount is a whole number of cents from 0 up, or no limit.");
  }
  if (!isPeriod(period)) {
    throw new Error("A cap's period is daily, weekly or monthly.");
  }
  const gatewayScope = scopeBody(scope);
  if (pooledBudgetCents !== undefined && !(wholeCents(pooledBudgetCents) && pooledBudgetCents > 0 && gatewayScope.type === "rbac_group" && period === "monthly")) {
    throw new Error("A pooled budget is a whole number of cents above 0, on a group's monthly cap only.");
  }
  return {
    amount: amountCents === null ? null : String(amountCents),
    period,
    ...(pooledBudgetCents === undefined ? {} : { pooled_budget: { amount: String(pooledBudgetCents) } }),
    scope: gatewayScope
  };
}

function scopeBody(scope: unknown): Record<string, string> {
  const { groupId, type, userId } = isRecord(scope) ? scope : {};
  if (type === "organization") return { type };
  if (type === "group" && typeof groupId === "string" && groupId.trim()) return { rbac_group_id: groupId.trim(), type: "rbac_group" };
  if (type === "user" && typeof userId === "string" && userId.trim()) return { type, user_id: userId.trim() };
  throw new Error("A cap is for the organization, a named group or a named user.");
}

function wholeCents(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function readCap(value: unknown): AppsGatewayCap {
  const cap = record(value);
  const pool = cap.pooled_budget == null ? undefined : record(cap.pooled_budget);
  return {
    amountCents: cap.amount === null ? null : cents(cap.amount),
    id: text(cap.id),
    period: isPeriod(cap.period) ? cap.period : malformed(),
    ...(pool ? { pooledBudget: { amountCents: cents(pool.amount), paused: bool(pool.paused), spentCents: spentCents(pool.period_to_date_spend) } } : {}),
    scope: readScope(cap.scope)
  };
}

function readScope(value: unknown): AppsGatewayCapScope {
  const scope = record(value);
  if (scope.type === "organization") return { type: "organization" };
  if (scope.type === "rbac_group") return { groupId: text(scope.rbac_group_id), type: "group" };
  if (scope.type === "user") return { type: "user", userId: text(scope.user_id) };
  return malformed();
}

function readSpendRow(value: unknown): AppsGatewaySpendRow {
  const row = record(value);
  const actor = row.actor == null ? {} : record(row.actor);
  const email = readString(actor.email_address);
  const name = readString(actor.name);
  return {
    capCents: row.amount === null ? null : cents(row.amount),
    ...(email ? { email } : {}),
    groups: list(row.groups).map(text),
    ...(name ? { name } : {}),
    ...(row.source == null ? {} : { source: readScope(row.source) }),
    spentCents: spentCents(row.period_to_date_spend),
    userId: text(record(row.scope).user_id)
  };
}

function readAuditEvent(value: unknown): AppsGatewayAuditEvent {
  const event = record(value);
  return {
    action: text(event.action),
    actor: text(event.actor),
    ...(event.after == null ? {} : { after: readCap(event.after) }),
    at: text(event.created_at),
    ...(event.before == null ? {} : { before: readCap(event.before) }),
    id: text(event.id),
    targetId: text(event.target_id)
  };
}

// The cost report's amount is a decimal string of cents, as the Admin API documents it.
function readCostDay(value: unknown): { costUsd: number; day: string } {
  const row = record(value);
  const amount = text(record(row.cost).amount);
  return { costUsd: /^-?\d+(?:\.\d+)?$/.test(amount) ? Number(amount) / 100 : malformed(), day: text(row.starting_at).slice(0, 10) };
}

function cents(value: unknown): number {
  if (wholeCents(value)) return value;
  return typeof value === "string" && /^\d+$/.test(value) ? Number(value) : malformed();
}

// Spend may carry fractions of a cent, up to three decimals; an amount may not.
function spentCents(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) return value;
  return typeof value === "string" && /^\d+(?:\.\d{1,3})?$/.test(value) ? Number(value) : malformed();
}

export function isPeriod(value: unknown): value is AppsGatewayCapPeriod {
  return value === "daily" || value === "monthly" || value === "weekly";
}

function bool(value: unknown): boolean {
  return typeof value === "boolean" ? value : malformed();
}
