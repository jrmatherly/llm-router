import { randomUUID } from "node:crypto";
import {
  ClaudeAppsGatewayAuthError,
  claudeAppsGatewaySessionExpired,
  normalizeClaudeAppsGatewayUrl,
  refreshClaudeAppsGatewaySession,
  type ClaudeAppsGatewayAdminSession
} from "@llmr/core/agents/claude-apps-gateway/session-store";

export const appsGatewayAdminSessionIdleMs = 60 * 60 * 1000;
export const appsGatewayAdminSessionMaxMs = 8 * 60 * 60 * 1000;
const maxAdminSessions = 64;

type AdminSessionEntry = {
  keptAtMs: number;
  lastUsedAtMs: number;
  session: ClaudeAppsGatewayAdminSession;
};

// Map order is use order: a resolve moves its entry to the end, so the first entry is the one used longest ago.
const adminSessions = new Map<string, AdminSessionEntry>();
const refreshesInFlight = new Map<string, Promise<ClaudeAppsGatewayAdminSession | undefined>>();

export function keepAppsGatewayAdminSession(session: ClaudeAppsGatewayAdminSession, nowMs = Date.now()): string {
  dropStaleSessions(nowMs);
  while (adminSessions.size >= maxAdminSessions) {
    const oldest = adminSessions.keys().next().value;
    if (oldest === undefined) break;
    adminSessions.delete(oldest);
  }
  const handle = randomUUID();
  adminSessions.set(handle, { keptAtMs: nowMs, lastUsedAtMs: nowMs, session });
  return handle;
}

export async function resolveAppsGatewayAdminSession(
  handle: string | undefined,
  gatewayUrl: string,
  nowMs = Date.now()
): Promise<ClaudeAppsGatewayAdminSession | undefined> {
  const url = normalizeClaudeAppsGatewayUrl(gatewayUrl);
  dropStaleSessions(nowMs);
  const entry = handle ? adminSessions.get(handle) : undefined;
  if (!handle || !entry || entry.session.gatewayUrl !== url) {
    return undefined;
  }
  if (!entry.session.refreshToken || !claudeAppsGatewaySessionExpired(entry.session, Math.floor(nowMs / 1000))) {
    markAdminSessionUsed(handle, entry, nowMs);
    return entry.session;
  }
  let refresh = refreshesInFlight.get(handle);
  if (!refresh) {
    // A gateway that rotates refresh tokens refuses the second of two refreshes, so one runs per handle.
    refresh = refreshClaudeAppsGatewaySession(entry.session)
      .then((refreshed) => {
        if (adminSessions.get(handle) === entry) {
          entry.session = refreshed;
          // A refresh that keeps failing must not keep the session alive past its idle limit.
          markAdminSessionUsed(handle, entry, nowMs);
        }
        return refreshed;
      })
      .catch((error: unknown) => {
        if (!(error instanceof ClaudeAppsGatewayAuthError)) throw error;
        adminSessions.delete(handle);
        return undefined;
      })
      .finally(() => {
        refreshesInFlight.delete(handle);
      });
    refreshesInFlight.set(handle, refresh);
  }
  return refresh;
}

export function dropAppsGatewayAdminSession(handle: string | undefined, gatewayUrl: string): boolean {
  const url = normalizeClaudeAppsGatewayUrl(gatewayUrl);
  if (!handle || adminSessions.get(handle)?.session.gatewayUrl !== url) return false;
  return adminSessions.delete(handle);
}

export function dropAppsGatewayAdminSessionsFor(gatewayUrl: string): void {
  const url = normalizeClaudeAppsGatewayUrl(gatewayUrl);
  for (const [handle, entry] of adminSessions) {
    if (entry.session.gatewayUrl === url) adminSessions.delete(handle);
  }
}

function markAdminSessionUsed(handle: string, entry: AdminSessionEntry, nowMs: number): void {
  entry.lastUsedAtMs = nowMs;
  adminSessions.delete(handle);
  adminSessions.set(handle, entry);
}

function dropStaleSessions(nowMs: number): void {
  for (const [handle, entry] of adminSessions) {
    if (nowMs - entry.lastUsedAtMs > appsGatewayAdminSessionIdleMs || nowMs - entry.keptAtMs > appsGatewayAdminSessionMaxMs) {
      adminSessions.delete(handle);
    }
  }
}
