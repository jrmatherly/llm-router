import type {
  ClaudeAppsGatewaySignOutRequest,
  ClaudeAppsGatewaySignOutResult,
  LocalAgentProviderCandidate,
  LocalAgentProviderImportTemplates
} from "@llmr/core/contracts/app";
import {
  ClaudeAppsGatewayAuthError,
  claudeAppsGatewaySessionExpired,
  claudeAppsGatewaySlug,
  fetchClaudeAppsGatewayModels,
  listClaudeAppsGatewaySessions,
  normalizeClaudeAppsGatewayUrl,
  removeClaudeAppsGatewaySession,
  resolveClaudeAppsGatewaySession,
  type ClaudeAppsGatewaySession
} from "@llmr/core/agents/claude-apps-gateway/session-store";
import { readActiveAppsGatewayVersion } from "@llmr/core/agents/claude-apps-gateway/supervisor/versions";
import { loadAppConfig } from "@llmr/core/config/config";
import { isLocalHostname, urlPort } from "@llmr/core/net/loopback";
import {
  bearerAuthPlugin,
  localAgentProviderApiKey,
  modelDisplayNamesForModels,
  providerInternalNamePlaceholder,
  providerPayload,
  uniqueProviderName
} from "@llmr/core/agents/local-providers/shared";

export function claudeAppsGatewayCandidateId(gatewayUrl: string): string {
  return `claude-apps-gateway:${claudeAppsGatewaySlug(gatewayUrl)}`;
}

export function claudeAppsGatewayCandidates(configDir?: string): LocalAgentProviderCandidate[] {
  return listClaudeAppsGatewaySessions(configDir).map(claudeAppsGatewayCandidate);
}

export async function importClaudeAppsGatewayProvider(
  candidate: LocalAgentProviderCandidate,
  providerNames: string[],
  configDir?: string
): Promise<LocalAgentProviderImportTemplates> {
  const stored = listClaudeAppsGatewaySessions(configDir).find((item) => claudeAppsGatewayCandidateId(item.gatewayUrl) === candidate.id);
  if (stored && await forwardsToThisRouter(stored.gatewayUrl)) {
    throw new Error("This gateway sends its requests to this LLM Router, so it cannot also be one of its providers.");
  }
  const signInAgain = "Claude apps gateway session was not found or is expired. Sign in again.";
  const session = stored
    ? await resolveClaudeAppsGatewaySession(stored.gatewayUrl, configDir).catch((error: unknown) => {
      throw error instanceof ClaudeAppsGatewayAuthError ? new Error(signInAgain) : error;
    })
    : undefined;
  if (!session || claudeAppsGatewaySessionExpired(session, undefined, 0)) {
    throw new Error(signInAgain);
  }
  let catalogError: unknown;
  const catalog = await fetchClaudeAppsGatewayModels(session).catch((error: unknown) => {
    catalogError = error;
    return undefined;
  });
  const models = catalog?.models.length ? catalog.models : session.models;
  if (models.length === 0) {
    throw catalogError ?? new Error("Claude apps gateway offers no models to this account.");
  }
  const nextCandidate: LocalAgentProviderCandidate = {
    ...candidate,
    modelDisplayNames: modelDisplayNamesForModels(catalog?.models.length ? catalog.modelDisplayNames : session.modelDisplayNames, models),
    models
  };
  const plugin = { claudeAppsGateway: { url: session.gatewayUrl } };
  return {
    candidate: nextCandidate,
    provider: providerPayload(nextCandidate, uniqueProviderName(providerNames, candidate.name), session.gatewayUrl),
    // The runtime hook sets the session's token on each request, so a signed-out gateway leaves no token in the config.
    providerPlugins: [
      { ...bearerAuthPlugin("claude-apps-gateway-oauth", localAgentProviderApiKey), ...plugin },
      { ...bearerAuthPlugin("claude-apps-gateway-oauth-internal", localAgentProviderApiKey, {}, providerInternalNamePlaceholder), ...plugin }
    ]
  };
}

export async function signOutClaudeAppsGateway(
  request: ClaudeAppsGatewaySignOutRequest,
  configDir?: string
): Promise<ClaudeAppsGatewaySignOutResult> {
  const stored = listClaudeAppsGatewaySessions(configDir).find((item) => claudeAppsGatewayCandidateId(item.gatewayUrl) === request.candidateId);
  if (!stored) {
    return { signedOut: false };
  }
  await removeClaudeAppsGatewaySession(stored.gatewayUrl, configDir);
  return { signedOut: true };
}

// `localhost`, `[::1]` and `127.0.0.1` are one machine, so an owned gateway is matched by its port, as the create check does.
async function forwardsToThisRouter(gatewayUrl: string): Promise<boolean> {
  const url = new URL(normalizeClaudeAppsGatewayUrl(gatewayUrl));
  if (!isLocalHostname(url.hostname)) return false;
  for (const gateway of (await loadAppConfig()).appsGateways) {
    if (gateway.mode !== "owned") continue;
    const listed = new URL(gateway.url);
    if (!isLocalHostname(listed.hostname) || urlPort(listed) !== urlPort(url)) continue;
    if ((await readActiveAppsGatewayVersion(gateway.id))?.document.upstream.kind === "llmr") return true;
  }
  return false;
}

function claudeAppsGatewayCandidate(session: ClaudeAppsGatewaySession): LocalAgentProviderCandidate {
  const importable = Boolean(session.refreshToken) || !claudeAppsGatewaySessionExpired(session);
  return {
    detail: importable
      ? "Signed in. Click Import to add it as a gateway provider."
      : "Gateway session expired. Sign in again.",
    id: claudeAppsGatewayCandidateId(session.gatewayUrl),
    importable,
    kind: "claude-apps-gateway",
    modelDisplayNames: modelDisplayNamesForModels(session.modelDisplayNames, session.models),
    models: session.models,
    name: `Claude apps gateway (${new URL(session.gatewayUrl).host})`,
    protocol: "anthropic_messages",
    sourceFile: session.sourceFile,
    status: importable ? "available" : "locked"
  };
}
