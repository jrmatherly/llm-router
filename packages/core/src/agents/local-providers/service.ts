import { randomUUID } from "node:crypto";
import type {
  LocalAgentProviderCandidate,
  LocalAgentProviderImportRequest,
  LocalAgentProviderImportResult,
  LocalAgentProviderImportTemplates,
  LocalAgentProviderProbeRequest,
  LocalAgentProviderProbeResult
} from "@llmr/core/contracts/app";
import { claudeAppsGatewayCandidates, importClaudeAppsGatewayProvider } from "@llmr/core/agents/local-providers/claude-apps-gateway";
import { claudeCodeCandidate, importClaudeCodeProvider } from "@llmr/core/agents/local-providers/claude-code";
import { codexCandidate, importCodexProvider, probeCodexProvider } from "@llmr/core/agents/local-providers/codex";
import { grokCandidate, importGrokProvider } from "@llmr/core/agents/local-providers/grok";
import { importKimiProvider, kimiCandidates } from "@llmr/core/agents/local-providers/kimi";
import { importOpenCodeProvider, opencodeCandidates } from "@llmr/core/agents/local-providers/opencode";
import { isRecord, providerNameSlugPlaceholder } from "@llmr/core/agents/local-providers/shared";
import { importZcodeProvider, zcodeCandidate } from "@llmr/core/agents/local-providers/zcode";
import { localAgentPluginKeyPrefix, loginKindForSuffix } from "@llmr/core/providers/login-binding";

export { ClaudeAppsGatewayAuthError, claudeAppsGatewaySessionExpired, readClaudeAppsGatewaySession, resolveClaudeAppsGatewaySession, type ClaudeAppsGatewaySession } from "@llmr/core/agents/claude-apps-gateway/session-store";
export { CodexRefreshAuthError, codexAccessTokenExpired, codexDefaultBaseUrl, readCodexAuth, resolveCodexAuth, type CodexTokenSet } from "@llmr/core/agents/local-providers/codex";
export { grokDefaultBaseUrl, readGrokAuth, resolveGrokAuth } from "@llmr/core/agents/local-providers/grok";
export { kimiAccessTokenExpired, kimiIdentityHeaders, readKimiAuth, resolveKimiAuth } from "@llmr/core/agents/local-providers/kimi";
export { readZcodeLocalProviderCredential, zcodeDefaultBaseUrl } from "@llmr/core/agents/local-providers/zcode";
export { localAgentProviderApiKey, type OAuthTokenSet } from "@llmr/core/agents/local-providers/shared";

export function getLocalAgentProviderCandidates(): LocalAgentProviderCandidate[] {
  return [
    codexCandidate(),
    claudeCodeCandidate(),
    ...claudeAppsGatewayCandidates(),
    grokCandidate(),
    ...kimiCandidates(),
    ...opencodeCandidates(),
    zcodeCandidate()
  ].filter((candidate) => candidate.status !== "missing");
}

const templateKeyPrefix = `${localAgentPluginKeyPrefix}${providerNameSlugPlaceholder}-`;

// The kind is read from the template key while it still holds the name placeholder, so a provider's name cannot shape it.
export async function importLocalAgentProvider(request: LocalAgentProviderImportRequest): Promise<LocalAgentProviderImportResult> {
  const result = await importLocalAgentProviderTemplates(request);
  const loginId = randomUUID();
  return {
    ...result,
    loginId,
    providerPlugins: result.providerPlugins.map((plugin) => {
      const key = isRecord(plugin) && typeof plugin.key === "string" ? plugin.key : "";
      const kind = key.startsWith(templateKeyPrefix) ? loginKindForSuffix(key.slice(templateKeyPrefix.length)) : undefined;
      if (!kind) {
        throw new Error("Local agent login template has no known kind.");
      }
      return { ...(plugin as Record<string, unknown>), login: { id: loginId, kind } };
    })
  };
}

async function importLocalAgentProviderTemplates(request: LocalAgentProviderImportRequest): Promise<LocalAgentProviderImportTemplates> {
  const candidate = getLocalAgentProviderCandidates().find((item) => item.id === request.id);
  if (!candidate) {
    throw new Error("Local agent provider was not found.");
  }
  if (!candidate.importable) {
    throw new Error(candidate.detail || "Local agent login is not importable.");
  }

  if (candidate.kind === "codex") {
    return importCodexProvider(candidate, request.providerNames ?? []);
  }
  if (candidate.kind === "claude-apps-gateway") {
    return await importClaudeAppsGatewayProvider(candidate, request.providerNames ?? []);
  }
  if (candidate.kind === "claude-code") {
    return await importClaudeCodeProvider(candidate, request.providerNames ?? []);
  }
  if (candidate.kind === "grok") {
    return importGrokProvider(candidate, request.providerNames ?? []);
  }
  if (candidate.kind === "kimi") {
    return importKimiProvider(candidate, request.providerNames ?? []);
  }
  if (candidate.kind === "opencode") {
    return importOpenCodeProvider(candidate, request.providerNames ?? []);
  }
  return importZcodeProvider(candidate, request.providerNames ?? []);
}

export async function probeLocalAgentProvider(request: LocalAgentProviderProbeRequest): Promise<LocalAgentProviderProbeResult> {
  const candidate = getLocalAgentProviderCandidates().find((item) => item.id === request.id);
  if (!candidate) {
    throw new Error("Local agent provider was not found.");
  }
  if (candidate.kind === "codex") {
    return probeCodexProvider(candidate);
  }
  throw new Error("Local agent provider model probing is not supported.");
}
