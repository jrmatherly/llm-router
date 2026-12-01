import { claudeCodeBaseUrl } from "@llmr/core/agents/local-providers/claude-code";
import { codexDefaultBaseUrl } from "@llmr/core/agents/local-providers/codex";
import { grokLoginUrls } from "@llmr/core/agents/local-providers/grok";
import { kimiLoginBaseUrls } from "@llmr/core/agents/local-providers/kimi";
import { openCodeLoginBaseUrls } from "@llmr/core/agents/local-providers/opencode";
import { isRecord, localAgentPluginKeySuffix, readString } from "@llmr/core/agents/local-providers/shared";
import { readZcodeLocalProviderCredential } from "@llmr/core/agents/local-providers/zcode";
import { findProviderPresetByBaseUrl } from "@llmr/core/providers/presets/index";

export type LocalLoginKind = "claude-apps-gateway" | "claude-code" | "codex" | "grok" | "kimi-api-key" | "kimi-oauth" | "opencode" | "unknown" | "zcode";

const kindsBySuffix: Record<string, LocalLoginKind> = {
  "claude-apps-gateway-oauth": "claude-apps-gateway",
  "claude-code-oauth": "claude-code",
  "codex-oauth": "codex",
  "grok-cli-oauth": "grok",
  "kimi-cli-api-key": "kimi-api-key",
  "kimi-cli-oauth": "kimi-oauth",
  opencode: "opencode",
  "zcode-api-key": "zcode"
};

const kindLabels: Record<LocalLoginKind, string> = {
  "claude-apps-gateway": "Claude apps gateway",
  "claude-code": "Claude Code",
  codex: "Codex",
  grok: "Grok",
  "kimi-api-key": "Kimi",
  "kimi-oauth": "Kimi",
  opencode: "OpenCode",
  unknown: "Local agent",
  zcode: "ZCode"
};

// A key with the local-login prefix and no known suffix is a login whose addresses are unknown, so it owns none.
export function localLoginKind(plugin: unknown): LocalLoginKind | undefined {
  const key = isRecord(plugin) ? readString(plugin.key)?.toLowerCase() : undefined;
  if (!key?.startsWith("llmr-local-agent-")) {
    return undefined;
  }
  const suffix = localAgentPluginKeySuffix(key);
  if (suffix === "opencode-public-freetier") {
    return undefined;
  }
  return suffix ? kindsBySuffix[suffix.startsWith("opencode") ? "opencode" : suffix] : "unknown";
}

// Read at the time of use from the login's own files and the code's constants, never from a provider record.
function localLoginUrls(kind: LocalLoginKind, plugin: Record<string, unknown>): string[] {
  switch (kind) {
    case "claude-apps-gateway": {
      const gateway = isRecord(plugin.claudeAppsGateway) ? readString(plugin.claudeAppsGateway.url) : undefined;
      return gateway ? [gateway] : [];
    }
    case "claude-code":
      return [claudeCodeBaseUrl];
    case "codex":
      return [codexDefaultBaseUrl];
    case "grok":
      return grokLoginUrls();
    case "kimi-api-key":
    case "kimi-oauth":
      return withPresetAccountUrls(kimiLoginBaseUrls());
    case "opencode":
      return withPresetAccountUrls(openCodeLoginBaseUrls());
    case "zcode": {
      const baseUrl = readZcodeLocalProviderCredential()?.baseUrl;
      return baseUrl ? withPresetAccountUrls([baseUrl]) : [];
    }
    case "unknown":
      return [];
  }
}

function withPresetAccountUrls(baseUrls: string[]): string[] {
  return baseUrls.flatMap((baseUrl) => [
    baseUrl,
    ...(findProviderPresetByBaseUrl(baseUrl)?.account?.connectors ?? []).flatMap((connector) => {
      const record = connector as Record<string, unknown>;
      return [record.endpoint, ...(Array.isArray(record.endpoints) ? record.endpoints : [])].filter((value): value is string => typeof value === "string");
    })
  ]);
}

// Parsed as fetch parses it, so "https:host/x" names a host. The opaque origin "null" is no origin.
export function urlOrigin(url: string): string | undefined {
  try {
    const origin = new URL(url).origin;
    return origin === "null" ? undefined : origin;
  } catch {
    return undefined;
  }
}

export class LocalLoginRefusalError extends Error {}

// Undefined when the login owns the origin of this exact URL, or when the plugin is not a local login.
// The message names the kind and the refused origin and nothing the request carries.
export function localLoginRefusal(plugin: unknown, url: string, kind = localLoginKind(plugin)): string | undefined {
  if (!kind) {
    return undefined;
  }
  const origin = urlOrigin(url);
  const owned = localLoginUrls(kind, isRecord(plugin) ? plugin : {}).map(urlOrigin);
  if (origin && owned.includes(origin)) {
    return undefined;
  }
  return `A ${kindLabels[kind]} login's credential is sent only to its own address, and ${origin ?? "an address that does not parse"} is not one. If the login moved, import it again from Providers, Add, Import local agent provider.`;
}

// A login's credential follows no redirect, since a header such as x-api-key would go along to the next address.
export function localLoginRedirectRefusal(status: number): string {
  return `The login's address answered with a redirect (HTTP ${status}), and a local login's credential does not follow one.`;
}
