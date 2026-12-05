import type {
  AppsGatewayAdminRequest, AppsGatewayAdminResult, AppsGatewayAdminUnavailable, AppsGatewayAdminVia, AppsGatewayAudit, AppsGatewayCap,
  AppsGatewayCapDraft, AppsGatewayCapPeriod, AppsGatewayCapScope, AppsGatewayPeople, AppsGatewaySpend, ManagedAppsGateway
} from "@llmr/core/contracts/app";
import { formatAppError } from "./i18n";

export type AppsGatewayAdminApi = Pick<NonNullable<Window["llmr"]>,
  "clearAppsGatewayAdminKey" | "createAppsGatewayCap" | "deleteAppsGatewayCap" | "getAppsGatewayAudit" | "getAppsGatewayCaps" | "getAppsGatewayPeople" | "getAppsGatewayServed" | "getAppsGatewaySpend" | "setAppsGatewayAdminKey">;
export type AppsGatewayCapForm = { amount: string; groupId: string; noLimit: boolean; period: AppsGatewayCapPeriod; pool: string; scope: "group" | "organization" | "user"; userId: string };
export type AppsGatewayLoad<R> = { state: "loading" } | { error: string; state: "failed" } | { result: R; state: "loaded" };
export type AppsGatewaySection<T> = AppsGatewayLoad<AppsGatewayAdminResult<T>>;
export type AppsGatewayCapList = { caps: AppsGatewayCap[]; more: boolean };
export type AppsGatewayAdminReloaded = {
  audit: AppsGatewaySection<AppsGatewayAudit>;
  caps: AppsGatewaySection<AppsGatewayCapList>;
  people: AppsGatewaySection<AppsGatewayPeople>;
  spend: AppsGatewaySection<AppsGatewaySpend>;
};
export type AppsGatewayAdminShown = { period: AppsGatewayCapPeriod; via?: AppsGatewayAdminVia };

export function formatCents(cents: number | null): string {
  return cents === null ? "No limit" : `$${(cents / 100).toFixed(2)}`;
}

export function formatUsd(usd: number): string {
  return `$${usd.toFixed(2)}`;
}

export function parseDollars(text: string): number | null | undefined {
  if (text === "") return null;
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  return match ? Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0")) : undefined;
}

export function appsGatewayCapPoolAllowed(form: AppsGatewayCapForm): boolean {
  return form.scope === "group" && form.period === "monthly";
}

export function appsGatewayCapDraftError(form: AppsGatewayCapForm): string | undefined {
  const amount = parseDollars(form.amount.trim());
  if (!form.noLimit && amount === null) return "Enter an amount, or tick No limit.";
  if (!form.noLimit && amount === undefined) return "Enter the amount in dollars, like 25 or 25.50.";
  if (form.scope === "group" && !form.groupId.trim()) return "A group cap needs a group id.";
  if (form.scope === "user" && !form.userId.trim()) return "A user cap needs a user id.";
  if (!appsGatewayCapPoolAllowed(form) || !form.pool.trim()) return undefined;
  const pool = parseDollars(form.pool.trim());
  if (typeof pool !== "number") return "Enter the pool in dollars, like 250 or 250.50.";
  return pool === 0 ? "A pool is more than $0.00." : undefined;
}

function appsGatewayCapScope(form: AppsGatewayCapForm): AppsGatewayCapScope {
  if (form.scope === "group") return { groupId: form.groupId.trim(), type: "group" };
  if (form.scope === "user") return { type: "user", userId: form.userId.trim() };
  return { type: "organization" };
}

export function appsGatewayCapDraft(form: AppsGatewayCapForm): AppsGatewayCapDraft {
  const amount = form.noLimit ? null : parseDollars(form.amount.trim());
  if (amount === undefined || (amount === null && !form.noLimit)) throw new Error("Enter the amount in dollars, like 25 or 25.50.");
  const pool = appsGatewayCapPoolAllowed(form) ? parseDollars(form.pool.trim()) : undefined;
  return {
    amountCents: amount,
    period: form.period,
    ...(typeof pool === "number" ? { pooledBudgetCents: pool } : {}),
    scope: appsGatewayCapScope(form)
  };
}

export function appsGatewayUnavailableLine(reason: AppsGatewayAdminUnavailable, message?: string): string {
  if (reason === "key-refused") return message ? `The gateway refused the stored admin key. ${message}` : "The gateway refused the stored admin key.";
  if (reason === "not-admin") return message ? `The gateway does not treat you as an admin. ${message}` : "The gateway does not treat you as an admin.";
  if (reason === "read-only-key" && message) return `The stored key is read-only. Sign in as an admin to change caps. ${message}`;
  return {
    "key-missing": "The stored admin key is missing. Remove it and add it again.",
    "no-admin-api": "This gateway has no admin API.",
    "read-only-key": "The stored key is read-only. Sign in as an admin to change caps.",
    "signed-out": "Sign in to this gateway, or store an admin key, to see this."
  }[reason];
}

export function appsGatewayViaLine(via: "bearer" | "key", who?: string): string {
  if (via === "key") return "With the stored admin key. A change made with it names no person.";
  return who ? `As ${who}.` : "";
}

export function appsGatewayScopeLabel(scope: AppsGatewayCapScope): string {
  if (scope.type === "group") return `Group ${scope.groupId}`;
  if (scope.type === "user") return `User ${scope.userId}`;
  return "Everyone";
}

export function appsGatewaySignInEnded(adminHandle: string | undefined, result: { state: string; reason?: string }): boolean {
  return Boolean(adminHandle) && (result.state === "signed-out" || (result.state === "unavailable" && result.reason === "signed-out"));
}

// The identity read can still say signed-in after the served read says signed-out, so a handle whose re-read loaded is not re-read again.
export function appsGatewaySignInEndedRereads(rereadHandles: Set<string>, adminHandle: string | undefined): boolean {
  if (!adminHandle || rereadHandles.has(adminHandle)) return false;
  rereadHandles.add(adminHandle);
  return true;
}

export type AppsGatewayLoadGate = { current(): number; next(): number };

export function appsGatewayLoadGate(): AppsGatewayLoadGate {
  let newest = 0;
  return { current: () => newest, next: () => ++newest };
}

export function appsGatewayShowable<T>(gate: AppsGatewayLoadGate, started: number, value: T): T | undefined {
  return started === gate.current() ? value : undefined;
}

export function appsGatewayReloadEnded(adminHandle: string | undefined, sections: AppsGatewayAdminReloaded): boolean {
  return [sections.audit, sections.caps, sections.people, sections.spend].some((section) => section.state === "loaded" && appsGatewaySignInEnded(adminHandle, section.result));
}

export function appsGatewayRereadFailed(rereadHandles: Set<string>, adminHandle: string): void {
  rereadHandles.delete(adminHandle);
}

// Mirrors claudeAppsGatewaySlug in core, which the renderer bundle cannot import. Throws on a URL that does not parse.
export function appsGatewayCandidateId(url: string): string {
  return `claude-apps-gateway:${new URL(url).host.toLowerCase().replace(/[^a-z0-9.-]/g, "-")}`;
}

export function appsGatewayCandidateListed(candidateId: string, gateways: ManagedAppsGateway[]): boolean {
  return gateways.some((gateway) => {
    try {
      return candidateId === appsGatewayCandidateId(gateway.url);
    } catch {
      return false;
    }
  });
}

export async function loadAppsGatewaySection<R>(read: () => Promise<R>): Promise<AppsGatewayLoad<R>> {
  try {
    return { result: await read(), state: "loaded" };
  } catch (error) {
    return { error: formatAppError(error), state: "failed" };
  }
}

// A failed read after one that loaded keeps the loaded result on show, with the read's error beside it: what it shows, such
// as a token shown once or a publish to cancel, must not vanish with a read.
export function appsGatewayLoadAfterRead<R>(previous: AppsGatewayLoad<R>, next: AppsGatewayLoad<R>): { load: AppsGatewayLoad<R>; readError: string } {
  return next.state === "failed" && previous.state === "loaded" ? { load: previous, readError: next.error } : { load: next, readError: "" };
}

async function reloadAppsGatewayAdminSections(
  api: AppsGatewayAdminApi,
  request: AppsGatewayAdminRequest,
  period: AppsGatewayCapPeriod
): Promise<AppsGatewayAdminReloaded> {
  const [caps, audit, spend, people] = await Promise.all([
    loadAppsGatewaySection(() => api.getAppsGatewayCaps(request)),
    loadAppsGatewaySection(() => api.getAppsGatewayAudit(request)),
    loadAppsGatewaySection(() => api.getAppsGatewaySpend({ ...request, period })),
    loadAppsGatewaySection(() => api.getAppsGatewayPeople({ ...request, period }))
  ]);
  return { audit, caps, people, spend };
}

export async function addAppsGatewayCap(
  api: AppsGatewayAdminApi,
  request: AppsGatewayAdminRequest,
  form: AppsGatewayCapForm,
  shown: AppsGatewayAdminShown
): Promise<{ error?: string; sections?: AppsGatewayAdminReloaded }> {
  const draftError = appsGatewayCapDraftError(form);
  if (draftError) return { error: draftError };
  let error: string | undefined;
  try {
    const created = await api.createAppsGatewayCap({ ...request, draft: appsGatewayCapDraft(form), ...(shown.via ? { via: shown.via } : {}) });
    if (created.state === "unavailable") error = appsGatewayUnavailableLine(created.reason, created.message);
  } catch (createError) {
    return { error: formatAppError(createError) };
  }
  return { ...(error ? { error } : {}), sections: await reloadAppsGatewayAdminSections(api, request, shown.period) };
}

export async function removeAppsGatewayCap(
  api: AppsGatewayAdminApi,
  request: AppsGatewayAdminRequest,
  capId: string,
  shown: AppsGatewayAdminShown
): Promise<{ error?: string; sections: AppsGatewayAdminReloaded }> {
  let error: string | undefined;
  try {
    const deleted = await api.deleteAppsGatewayCap({ ...request, capId, ...(shown.via ? { via: shown.via } : {}) });
    if (deleted.state === "unavailable") error = appsGatewayUnavailableLine(deleted.reason, deleted.message);
  } catch (deleteError) {
    error = formatAppError(deleteError);
  }
  return { ...(error ? { error } : {}), sections: await reloadAppsGatewayAdminSections(api, request, shown.period) };
}

export async function loadOlderAppsGatewayAudit(api: AppsGatewayAdminApi, request: AppsGatewayAdminRequest, shown: AppsGatewayAudit): Promise<AppsGatewayAudit> {
  const older = await api.getAppsGatewayAudit({ ...request, afterId: shown.events.at(-1)?.id });
  if (older.state === "unavailable") throw new Error(appsGatewayUnavailableLine(older.reason, older.message));
  return { events: [...shown.events, ...older.value.events], more: older.value.more };
}
