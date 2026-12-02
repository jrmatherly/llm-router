import type { GatewayProviderConfig } from "@llmr/core/contracts/app";

export type LoginStamp = { id: string; kind: string };

export const localAgentPluginKeyPrefix = "llmr-local-agent-";
export const localAgentLoginApiKey = "llmr-local-agent-login";

const loginKindsBySuffix: Record<string, string> = {
  "claude-apps-gateway-oauth": "claude-apps-gateway",
  "claude-code-oauth": "claude-code",
  "codex-oauth": "codex",
  "grok-cli-oauth": "grok",
  "kimi-cli-api-key": "kimi-api-key",
  "kimi-cli-oauth": "kimi-oauth",
  "opencode-public-freetier": "opencode-public",
  "zcode-api-key": "zcode"
};
const openCodeSuffixText = "opencode(?:-go)?-(?:anthropic-messages|gemini-generate-content|gemini-interactions|openai-chat-completions|openai-responses)-api-key";
const openCodeKeySuffix = new RegExp(`^${openCodeSuffixText}$`);
const openCodeLegacyKeyEnd = new RegExp(`-${openCodeSuffixText}$`);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isLocalLoginPlugin(plugin: unknown): boolean {
  return isRecord(plugin) && typeof plugin.key === "string" && plugin.key.trim().toLowerCase().startsWith(localAgentPluginKeyPrefix);
}

export function loginStamp(plugin: unknown): LoginStamp | undefined {
  const login = isRecord(plugin) && isLocalLoginPlugin(plugin) && isRecord(plugin.login) ? plugin.login : undefined;
  return login && typeof login.id === "string" && login.id && typeof login.kind === "string" && login.kind
    ? { id: login.id, kind: login.kind }
    : undefined;
}

export function loginKindForSuffix(suffix: string): string | undefined {
  const base = suffix.replace(/-internal$/, "");
  return (Object.hasOwn(loginKindsBySuffix, base) ? loginKindsBySuffix[base] : undefined) ?? (openCodeKeySuffix.test(base) ? "opencode" : undefined);
}

export function loginPluginsForProvider(providerPlugins: unknown[] | undefined, provider: Pick<GatewayProviderConfig, "loginId"> | undefined): Record<string, unknown>[] {
  const id = provider?.loginId;
  return id ? (providerPlugins ?? []).filter((plugin): plugin is Record<string, unknown> => loginStamp(plugin)?.id === id) : [];
}

export function loginProviderForPlugin<T extends Pick<GatewayProviderConfig, "loginId">>(plugin: unknown, providers: T[]): T | undefined {
  const id = loginStamp(plugin)?.id;
  return id ? providers.find((provider) => provider.loginId === id) : undefined;
}

// Which of two providers a shared id meant cannot be told from the records, so neither keeps it.
export function withUniqueLoginIds<T extends Pick<GatewayProviderConfig, "loginId">>(providers: T[]): T[] {
  const counts = new Map<string, number>();
  for (const provider of providers) {
    if (provider.loginId) {
      counts.set(provider.loginId, (counts.get(provider.loginId) ?? 0) + 1);
    }
  }
  return providers.map((provider) => provider.loginId && counts.get(provider.loginId) !== 1 ? { ...provider, loginId: undefined } : provider);
}

type LegacyProvider = Pick<GatewayProviderConfig, "api_key" | "apiKey" | "apikey" | "id" | "loginId" | "name" | "type">;

// A config written before the id matched by name, and an older version drops a provider's id on save. A login no
// provider carries is matched by name once more, only to a provider that has no login yet, and tried again at the next load.
export function migrateLoginBindings<T extends LegacyProvider>(
  providers: T[],
  providerPlugins: unknown[],
  newId: () => string,
  ownsAddress: (plugin: Record<string, unknown>, kind: string, provider: T) => boolean
): { providerPlugins: unknown[]; providers: T[] } {
  const nextProviders = [...providers];
  const boundHere = new Set<string>();
  const nextPlugins = providerPlugins.map((plugin) => {
    const stamp = loginStamp(plugin);
    if (!isRecord(plugin) || !isLocalLoginPlugin(plugin) || (stamp && nextProviders.some((provider) => provider.loginId === stamp.id))) {
      return plugin;
    }
    const kind = legacyLoginKind(plugin.key as string);
    const name = typeof plugin.providerName === "string" ? plugin.providerName.trim().toLowerCase() : "";
    const loginKey = kind === "opencode-public" ? "public" : localAgentLoginApiKey;
    const matches = nextProviders
      .map((provider, index) => ({ index, provider }))
      .filter(({ provider }) => (!provider.loginId || boundHere.has(provider.loginId)) && (provider.api_key ?? provider.apiKey ?? provider.apikey) === loginKey && legacyNames(provider).has(name));
    if (!kind || !name || matches.length !== 1 || !ownsAddress(plugin, kind, matches[0].provider)) {
      return plugin;
    }
    const { index, provider } = matches[0];
    const id = provider.loginId ?? stamp?.id ?? newId();
    boundHere.add(id);
    nextProviders[index] = { ...provider, loginId: id };
    return { ...plugin, login: { id, kind } };
  });
  return { providerPlugins: nextPlugins, providers: nextProviders };
}

export function unboundLoginPluginsForProvider(providerPlugins: unknown[] | undefined, provider: LegacyProvider | undefined): Record<string, unknown>[] {
  if (!provider || provider.loginId || (provider.api_key ?? provider.apiKey ?? provider.apikey) !== localAgentLoginApiKey) {
    return [];
  }
  const names = legacyNames(provider);
  return (providerPlugins ?? []).filter((plugin): plugin is Record<string, unknown> =>
    isRecord(plugin) && isLocalLoginPlugin(plugin) && !loginStamp(plugin) && typeof plugin.providerName === "string" && names.has(plugin.providerName.trim().toLowerCase()));
}

function legacyNames(provider: LegacyProvider): Set<string> {
  return new Set([
    provider.id,
    provider.id && provider.type ? `${provider.id}::${provider.type}` : undefined,
    provider.name,
    provider.type ? `${provider.name}::${provider.type}` : undefined
  ].filter((value): value is string => Boolean(value)).map((value) => value.trim().toLowerCase()));
}

// The suffix is read from the end of the stored key, and no known suffix ends with another, so the provider's name in
// the middle cannot change the kind.
function legacyLoginKind(key: string): string | undefined {
  const text = key.trim().toLowerCase().replace(/-internal$/, "");
  const fixed = Object.keys(loginKindsBySuffix).find((suffix) => text.endsWith(`-${suffix}`));
  if (fixed) {
    return loginKindsBySuffix[fixed];
  }
  return openCodeLegacyKeyEnd.test(text) ? "opencode" : undefined;
}
