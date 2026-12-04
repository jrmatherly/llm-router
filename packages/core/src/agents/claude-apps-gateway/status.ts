import type { AppsGatewayAdmin, AppsGatewayIdentity, AppsGatewayProcess, AppsGatewayStatus } from "@llmr/core/contracts/app";
import {
  claudeAppsGatewaySessionExpired,
  claudeAppsGatewayTokenClaims,
  gatewayRequest,
  normalizeClaudeAppsGatewayUrl,
  type ClaudeAppsGatewayAdminSession,
  type GatewayRequestOptions
} from "@llmr/core/agents/claude-apps-gateway/session-store";

const deviceCodeGrant = "urn:ietf:params:oauth:grant-type:device_code";
const notAGateway = "This address does not answer as a Claude apps gateway.";
const statusRequestOptions: GatewayRequestOptions = { maxBytes: 65536, redirect: "manual", timeoutMs: 5000 };

export async function readAppsGatewayStatus(gatewayUrl: string): Promise<AppsGatewayStatus> {
  const url = normalizeClaudeAppsGatewayUrl(gatewayUrl);
  let health: Awaited<ReturnType<typeof gatewayRequest>>;
  try {
    health = await get(`${url}/healthz`, "health check");
  } catch (error) {
    return { error: errorMessage(error), state: "unreachable" };
  }
  if (health.response.status !== 200) {
    return { reason: `health check answered ${health.response.status}`, state: "not-ready" };
  }
  const [[readiness, discovery], version] = await Promise.all([
    Promise.allSettled([get(`${url}/readyz`, "readiness check"), get(`${url}/.well-known/oauth-authorization-server`, "discovery")]),
    readAppsGatewayVersion(url)
  ]);
  if (discovery.status === "rejected") {
    return { error: errorMessage(discovery.reason), state: "unreachable" };
  }
  const protocolVersion = discovery.value.payload?.gateway_protocol_version;
  if (discovery.value.response.status !== 200 || typeof protocolVersion !== "number") {
    return { reason: notAGateway, state: "not-ready" };
  }
  if (readiness.status === "rejected") {
    return { error: errorMessage(readiness.reason), state: "unreachable" };
  }
  if (readiness.value.response.status === 503) {
    return { reason: readiness.value.text.trim().slice(0, 200) || "readiness check answered 503", state: "not-ready" };
  }
  if (readiness.value.response.status !== 200) {
    return { reason: `readiness check answered ${readiness.value.response.status}`, state: "not-ready" };
  }
  const grants = discovery.value.payload?.grant_types_supported;
  return {
    protocolVersion,
    signIn: Array.isArray(grants) && grants.includes(deviceCodeGrant),
    state: "ready",
    ...(version ? { version } : {})
  };
}

// An owned gateway that does not answer reads as its process state when that state is starting, stopped or crashed.
// Any other answer, and any other state, running included, reads as the HTTP answer.
export function ownedAppsGatewayStatus(process: AppsGatewayProcess, httpStatus: AppsGatewayStatus): AppsGatewayStatus {
  if (httpStatus.state !== "unreachable") return httpStatus;
  if (process.state !== "starting" && process.state !== "stopped" && process.state !== "crashed") return httpStatus;
  const exit = process.lastExit;
  const detail = !exit ? undefined : exit.code !== null ? `The gateway exited with code ${exit.code}.` : `The gateway was ended by ${exit.signal}.`;
  return { ...(detail ? { detail } : {}), state: process.state };
}

export async function readAppsGatewayVersion(gatewayUrl: string): Promise<string | undefined> {
  try {
    const landing = await get(`${normalizeClaudeAppsGatewayUrl(gatewayUrl)}/`, "landing page");
    return landing.response.status === 200 ? /Version\s+(\d[\w.-]*)/.exec(landing.text.replace(/<[^>]+>/g, ""))?.[1] : undefined;
  } catch {
    return undefined;
  }
}

export async function readAppsGatewayIdentity(session: ClaudeAppsGatewayAdminSession | undefined): Promise<AppsGatewayIdentity> {
  if (!session || claudeAppsGatewaySessionExpired(session)) {
    return { state: "signed-out" };
  }
  const { admin, error } = await readAdmin(session);
  if (admin === "rejected") {
    return { rejected: true, state: "signed-out" };
  }
  const claims = claudeAppsGatewayTokenClaims(session.accessToken);
  // The gateway's token response carries no e-mail (seen on 2.1.332); the token's claims do.
  const email = session.email ?? claims.email;
  return {
    admin,
    ...(error ? { adminError: error } : {}),
    canRefresh: Boolean(session.refreshToken),
    ...(email ? { email } : {}),
    expiresAt: session.expiresAt,
    groups: claims.groups,
    state: "signed-in",
    ...(claims.sub ? { sub: claims.sub } : {})
  };
}

export async function readAdmin(session: ClaudeAppsGatewayAdminSession): Promise<{ admin: AppsGatewayAdmin | "rejected"; error?: string }> {
  let status: number;
  try {
    status = (await get(`${session.gatewayUrl}/v1/organizations/spend_limits?limit=1`, "admin check", session.accessToken)).response.status;
  } catch (error) {
    return { admin: "unknown", error: errorMessage(error) };
  }
  if (status === 200) return { admin: "yes" };
  if (status === 403) return { admin: "no" };
  if (status === 404) return { admin: "no-admin-api" };
  if (status !== 401) return { admin: "unknown" };
  // The admin route answers a person who is not an admin and a bearer it rejects with the same 401; this route tells them apart.
  let settingsStatus: number;
  try {
    settingsStatus = (await get(`${session.gatewayUrl}/managed/settings`, "settings check", session.accessToken)).response.status;
  } catch (error) {
    return { admin: "unknown", error: errorMessage(error) };
  }
  if (settingsStatus === 401) return { admin: "rejected" };
  if (settingsStatus === 200 || settingsStatus === 404) return { admin: "no" };
  return { admin: "unknown" };
}

function get(url: string, label: string, bearer?: string): ReturnType<typeof gatewayRequest> {
  return gatewayRequest(url, {
    headers: { accept: "application/json", ...(bearer ? { authorization: `Bearer ${bearer}` } : {}) },
    method: "GET"
  }, label, statusRequestOptions);
}

export function errorMessage(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  // undici says only "fetch failed"; the reason, such as ECONNREFUSED, is in the cause.
  const cause = error.cause;
  if (!(cause instanceof Error)) return error.message;
  // A hostname with several addresses fails with an AggregateError whose own message is empty.
  const detail: unknown = cause.message || (cause instanceof AggregateError ? cause.errors[0]?.message : undefined) || (cause as NodeJS.ErrnoException).code;
  return typeof detail === "string" && detail ? `${error.message}: ${detail}` : error.message;
}
