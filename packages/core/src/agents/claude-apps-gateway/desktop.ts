import type { AppsGatewayIdentity, ClaudeAppsGatewayLoginStartRequest } from "@llmr/core/contracts/app";
import {
  ClaudeAppsGatewayAuthError,
  readClaudeAppsGatewaySession,
  removeClaudeAppsGatewaySession,
  resolveClaudeAppsGatewaySession
} from "@llmr/core/agents/claude-apps-gateway/session-store";
import { readAppsGatewayIdentity } from "@llmr/core/agents/claude-apps-gateway/status";

type AppsGatewayDesktopOptions = { configDir?: string };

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
