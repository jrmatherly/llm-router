import type { AppsGatewayAdminRequest, AppsGatewayIdentity, ClaudeAppsGatewayLoginStartRequest } from "@llmr/core/contracts/app";
import {
  ClaudeAppsGatewayAuthError,
  readClaudeAppsGatewaySession,
  removeClaudeAppsGatewaySession,
  resolveClaudeAppsGatewaySession
} from "@llmr/core/agents/claude-apps-gateway/session-store";
import { readAppsGatewayIdentity } from "@llmr/core/agents/claude-apps-gateway/status";
import type { AppsGatewayAdminTarget } from "@llmr/core/agents/claude-apps-gateway/admin-api";
import { loadAppConfig } from "@llmr/core/config/config";

type AppsGatewayDesktopOptions = { configDir?: string };

export async function desktopAppsGatewayAdminTarget(request: unknown, options: AppsGatewayDesktopOptions = {}): Promise<AppsGatewayAdminTarget> {
  const { gatewayId } = (request ?? {}) as Partial<AppsGatewayAdminRequest>;
  const gateway = (await loadAppConfig()).appsGateways.find((item) => item.id === gatewayId);
  if (!gateway) {
    throw new Error("This gateway is not listed.");
  }
  try {
    return { gateway, session: await resolveClaudeAppsGatewaySession(gateway.url, options.configDir) };
  } catch (error) {
    if (error instanceof ClaudeAppsGatewayAuthError) return { gateway, session: undefined };
    return { gateway, session: undefined, sessionError: error instanceof Error ? error : new Error(String(error)) };
  }
}

export async function readDesktopAppsGatewayIdentity(url: string, options: AppsGatewayDesktopOptions = {}): Promise<AppsGatewayIdentity> {
  let session: Awaited<ReturnType<typeof resolveClaudeAppsGatewaySession>>;
  try {
    session = await resolveClaudeAppsGatewaySession(url, options.configDir);
  } catch (error) {
    if (error instanceof ClaudeAppsGatewayAuthError) return { rejected: true, state: "signed-out" };
    throw error;
  }
  return readAppsGatewayIdentity(session);
}

export async function signOutDesktopAppsGateway(url: string, options: AppsGatewayDesktopOptions = {}): Promise<{ signedOut: boolean }> {
  const stored = readClaudeAppsGatewaySession(url, options.configDir);
  await removeClaudeAppsGatewaySession(url, options.configDir);
  return { signedOut: Boolean(stored) };
}

// The desktop app has one user, so its sign-in is always stored.
export function desktopAppsGatewayLoginStartRequest(request: ClaudeAppsGatewayLoginStartRequest): { gatewayUrl: string } {
  return { gatewayUrl: request.gatewayUrl };
}
