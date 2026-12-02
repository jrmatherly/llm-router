import { isRecord } from "@llmr/core/gateway/internal/value";
import { isLocalLoginPlugin, localAgentLoginApiKey, loginStamp } from "@llmr/core/providers/login-binding";

// This file is in the renderer bundle, which cannot import login-origins.ts, so it reads the stamp directly.
export function isLocalClaudeCodeOauthProviderPlugin(value: unknown): value is Record<string, unknown> {
  return isRecord(value) && loginStamp(value)?.kind === "claude-code";
}

// An entry saved before the stamp has none, so it is found by the end of its key, which no provider name can change.
function isStoredLogin(value: unknown, kind: string, keySuffix: string): value is Record<string, unknown> {
  if (!isRecord(value)) return false;
  const stamp = loginStamp(value);
  return stamp ? stamp.kind === kind : isLocalLoginPlugin(value) && String(value.key).trim().toLowerCase().replace(/-internal$/, "").endsWith(`-${keySuffix}`);
}

// A config saved by an earlier version holds a token in these entries. It is dropped, never sent. A gateway login keeps
// the marker bearer the import writes, since the live hook sets the session's token on each request.
export function withoutStoredLoginTokens(providerPlugins: unknown[]): unknown[] {
  return providerPlugins.map((plugin) => {
    if (isStoredLogin(plugin, "claude-code", "claude-code-oauth")) {
      const { auth: _auth, ...rest } = plugin;
      return rest;
    }
    if (isStoredLogin(plugin, "claude-apps-gateway", "claude-apps-gateway-oauth") && isRecord(plugin.auth)) {
      const headers = Object.fromEntries(Object.entries(isRecord(plugin.auth.headers) ? plugin.auth.headers : {}).filter(([name]) => name.toLowerCase() !== "authorization"));
      return { ...plugin, auth: { ...plugin.auth, headers: { authorization: `Bearer ${localAgentLoginApiKey}`, ...headers } } };
    }
    return plugin;
  });
}
