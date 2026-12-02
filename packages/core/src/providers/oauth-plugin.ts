import { isRecord } from "@llmr/core/gateway/internal/value";
import { isLocalLoginPlugin, loginStamp } from "@llmr/core/providers/login-binding";

// This file is in the renderer bundle, which cannot import login-origins.ts, so it reads the stamp directly.
export function isLocalClaudeCodeOauthProviderPlugin(value: unknown): value is Record<string, unknown> {
  return isRecord(value) && loginStamp(value)?.kind === "claude-code";
}

// An entry saved before the stamp has none, so it is found by the end of its key, which no provider name can change.
function isStoredClaudeCodeLogin(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false;
  const stamp = loginStamp(value);
  return stamp ? stamp.kind === "claude-code" : isLocalLoginPlugin(value) && /-claude-code-oauth(?:-internal)?$/.test(String(value.key).trim().toLowerCase());
}

// A config saved by an earlier version holds a token in these entries. It is dropped, never sent.
export function withoutClaudeCodeStoredLogin(providerPlugins: unknown[]): unknown[] {
  return providerPlugins.map((plugin) => {
    if (!isStoredClaudeCodeLogin(plugin)) {
      return plugin;
    }
    const { auth: _auth, ...rest } = plugin;
    return rest;
  });
}
