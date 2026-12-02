import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { localLoginKind, localLoginRefusal } from "@llmr/core/agents/local-providers/login-origins.ts";
import { codexDefaultBaseUrl } from "@llmr/core/agents/local-providers/codex.ts";
import { importLocalAgentProvider } from "@llmr/core/agents/local-providers/service.ts";
import { loadAppConfig, saveAppConfig } from "@llmr/core/config/config.ts";
import { replacePersistedAppConfig } from "@llmr/core/config/config-repository.ts";
import { createDefaultAppConfig } from "@llmr/core/config/default-config.ts";
import { parseProviderDeepLinkPayload } from "@llmr/core/contracts/deep-link.ts";
import { compileCoreGatewayConfig } from "@llmr/core/gateway/core-runtime/config-compiler.ts";
import { claudeLoginProviderNames } from "@llmr/core/gateway/features/claude-login-pass-through.ts";
import { loginKindForSuffix, loginPluginsForProvider, migrateLoginBindings, withUniqueLoginIds } from "@llmr/core/providers/login-binding.ts";

const sentinel = "llmr-local-agent-login";
const zai = "https://zcode.z.ai/api/v1/zcode-plan/anthropic";
const elsewhere = "https://elsewhere.test/v1";
const auth = { headers: { "x-api-key": "zcode-key" }, removeHeaders: ["authorization"], strict: true };
const provider = (fields) => ({ api_base_url: zai, api_key: sentinel, models: ["GLM-5.2"], type: "anthropic_messages", ...fields });
const storedPlugins = (login) => [
  { auth, key: "llmr-local-agent-zcode-api-zcode-api-key", ...(login ? { login } : {}), providerName: "ZCode API" },
  { auth, key: "llmr-local-agent-zcode-api-zcode-api-key-internal", ...(login ? { login } : {}), providerName: "zcode-api::anthropic_messages" }
];

test("a config from before the id binds each plugin to the one login provider its name reaches", () => {
  const ids = ["new-1", "new-2"];
  const honest = migrateLoginBindings([provider({ id: "zcode-api", name: "ZCode API" })], storedPlugins(), () => ids.shift(), () => true);
  assert.equal(honest.providers[0].loginId, "new-1");
  assert.deepEqual(honest.providerPlugins.map((plugin) => plugin.login), [{ id: "new-1", kind: "zcode" }, { id: "new-1", kind: "zcode" }]);
  assert.deepEqual(migrateLoginBindings(honest.providers, honest.providerPlugins, () => "again", () => true), honest);
});

test("a config from before the id never binds a login to a provider that holds a typed key", () => {
  const linkFirst = migrateLoginBindings([
    provider({ api_base_url: elsewhere, api_key: "typed", id: "zcode-api", name: "zcode-api" }),
    provider({ id: "zcode-api-2", name: "ZCode API" })
  ], storedPlugins(), () => "new-1", () => true);
  assert.deepEqual(linkFirst.providers.map((item) => item.loginId), [undefined, "new-1"]);
  assert.deepEqual(linkFirst.providerPlugins.map((plugin) => plugin.login?.id), ["new-1", undefined]);

  const renamed = migrateLoginBindings([
    provider({ id: "zcode-api", name: "My Z" }),
    provider({ api_base_url: elsewhere, api_key: "typed", id: "zcode-api-2", name: "ZCode API" })
  ], storedPlugins(), () => "new-1", () => true);
  assert.deepEqual(renamed.providers.map((item) => item.loginId), ["new-1", undefined]);
  assert.deepEqual(renamed.providerPlugins.map((plugin) => plugin.login?.id), [undefined, "new-1"]);
});

test("a config from before the id leaves a plugin unbound when two login providers answer to its name", () => {
  const providers = [provider({ id: "a", name: "ZCode API" }), provider({ id: "ZCode API", name: "Other" })];
  const result = migrateLoginBindings(providers, [storedPlugins()[0]], () => "new-1", () => true);
  assert.deepEqual(result, { providerPlugins: [storedPlugins()[0]], providers });
});

test("a login id on two providers binds neither", () => {
  const providers = withUniqueLoginIds([provider({ loginId: "login-1", name: "A" }), provider({ loginId: "login-1", name: "B" }), provider({ loginId: "login-2", name: "C" })]);
  assert.deepEqual(providers.map((item) => item.loginId), [undefined, undefined, "login-2"]);
  assert.deepEqual(loginPluginsForProvider(storedPlugins({ id: "login-1", kind: "zcode" }), providers[0]), []);
});

test("an old key's kind is read from its end, whatever name sits in the middle", () => {
  for (const slug of ["a-opencode-public-freetier-runtime-b", "a-opencode-public-freetier-recovered-runtime-x", "a-codex-oauth-runtime-b", "x-opencode-public-freetier"]) {
    const plugins = [
      { auth, key: `llmr-local-agent-${slug}-zcode-api-key`, providerName: "ZCode API" },
      { auth, key: `llmr-local-agent-${slug}-zcode-api-key-internal`, providerName: "zcode-api::anthropic_messages" }
    ];
    const result = migrateLoginBindings([provider({ id: "zcode-api", name: "ZCode API" })], plugins, () => "new-1", () => true);
    assert.deepEqual(result.providerPlugins.map((plugin) => plugin.login), [{ id: "new-1", kind: "zcode" }, { id: "new-1", kind: "zcode" }], slug);
  }
});

test("a config from before the id binds a login only to a provider whose address the login owns", () => {
  const providers = [provider({ id: "zcode-api", name: "ZCode API" })];
  const refused = migrateLoginBindings(providers, storedPlugins(), () => "new-1", () => false);
  assert.deepEqual(refused, { providerPlugins: storedPlugins(), providers });
  const bound = migrateLoginBindings(providers, storedPlugins(), () => "new-1", () => true);
  assert.equal(bound.providers[0].loginId, "new-1");
  assert.deepEqual(bound.providerPlugins.map((plugin) => plugin.login?.id), ["new-1", "new-1"]);
});

test("a migrated config keeps every stored key and provider name, so an older version still matches it", () => {
  const result = migrateLoginBindings([provider({ id: "zcode-api", name: "ZCode API" })], storedPlugins(), () => "new-1", () => true);
  assert.deepEqual(result.providerPlugins.map(({ key, providerName }) => ({ key, providerName })), storedPlugins().map(({ key, providerName }) => ({ key, providerName })));
});

test("a login left unbound at one load is bound at the next, once its address can be read", () => {
  const first = migrateLoginBindings([provider({ id: "zcode-api", name: "ZCode API" })], storedPlugins(), () => "new-1", () => false);
  const second = migrateLoginBindings(first.providers, first.providerPlugins, () => "new-2", () => true);
  assert.equal(second.providers[0].loginId, "new-2");
  assert.deepEqual(second.providerPlugins.map((plugin) => plugin.login), [{ id: "new-2", kind: "zcode" }, { id: "new-2", kind: "zcode" }]);
});

function zcodeHome(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-zcode-"));
  const previous = process.env.ZCODE_STORAGE_DIR;
  process.env.ZCODE_STORAGE_DIR = root;
  t.after(() => {
    if (previous === undefined) {
      delete process.env.ZCODE_STORAGE_DIR;
    } else {
      process.env.ZCODE_STORAGE_DIR = previous;
    }
    rmSync(root, { force: true, recursive: true });
  });
  return root;
}

function writeZcodeConfig(root) {
  mkdirSync(path.join(root, "v2"));
  writeFileSync(path.join(root, "v2", "config.json"), JSON.stringify({ provider: { zai: { kind: "anthropic", options: { apiKey: "zcode-key", baseURL: zai } } } }));
}

test("a login's kind is the one import stamped, whatever its provider is named", () => {
  for (const slug of ["a-opencode-public-freetier-runtime-b", "a-opencode-public-freetier-recovered-runtime-x", "a-codex-oauth-runtime-b", "x-opencode-public-freetier"]) {
    const plugin = { auth, key: `llmr-local-agent-${slug}-zcode-api-key`, login: { id: "login-1", kind: "zcode" } };
    assert.equal(localLoginKind(plugin), "zcode", slug);
    assert.match(localLoginRefusal(plugin, elsewhere) ?? "", /ZCode/, slug);
  }
});

test("a plugin with the login prefix and no stamp, or an unknown kind, owns no address", () => {
  for (const plugin of [{ key: "llmr-local-agent-zcode-api-zcode-api-key" }, { key: "llmr-local-agent-x-zcode-api-key", login: { id: "1", kind: "__proto__" } }]) {
    assert.equal(localLoginKind(plugin), "unknown");
    assert.ok(localLoginRefusal(plugin, zai));
  }
});

test("import stamps one id and the template's kind on every plugin", async (t) => {
  writeZcodeConfig(zcodeHome(t));
  const first = await importLocalAgentProvider({ id: "zcode-api", providerNames: [] });
  const second = await importLocalAgentProvider({ id: "zcode-api", providerNames: [] });
  assert.match(first.loginId, /^[0-9a-f-]{36}$/);
  assert.notEqual(first.loginId, second.loginId);
  assert.deepEqual(first.providerPlugins.map((plugin) => plugin.login), [{ id: first.loginId, kind: "zcode" }, { id: first.loginId, kind: "zcode" }]);
  assert.equal(localLoginRefusal(first.providerPlugins[0], first.provider.baseUrl), undefined);
});

test("a provider link carries no login id, plugin or provider id", () => {
  const extra = { id: "zcode-api", login: { id: "x", kind: "zcode" }, loginId: "x", providerPlugins: [{ key: "llmr-local-agent-x-zcode-api-key" }] };
  const payload = Buffer.from(JSON.stringify({ api_key: "k", base_url: elsewhere, name: "zcode-api", ...extra })).toString("base64url");
  for (const url of [`llmr://provider?name=zcode-api&base_url=${encodeURIComponent(elsewhere)}&api_key=k&loginId=x&id=zcode-api`, `llmr://provider?payload=${payload}`]) {
    const parsed = parseProviderDeepLinkPayload(url);
    for (const field of ["id", "login", "loginId", "providerPlugins"]) {
      assert.equal(Object.hasOwn(parsed, field), false, field);
    }
  }
});

const storedZcodeConfig = (fields) => ({ ...createDefaultAppConfig(), Providers: [provider({ id: "zcode-api", name: "ZCode API", ...fields })], providerPlugins: storedPlugins() });
const codexPlugins = [
  { codexOauth: {}, key: "llmr-local-agent-codex-api-codex-oauth", providerName: "Codex API" },
  { codexOauth: {}, key: "llmr-local-agent-codex-api-codex-oauth-internal", providerName: "codex-api::openai_responses" }
];
const storedCodexConfig = (base) => ({
  ...createDefaultAppConfig(),
  Providers: [{ api_base_url: base, api_key: sentinel, id: "codex-api", models: ["gpt-5.5"], name: "Codex API", type: "openai_responses" }],
  providerPlugins: codexPlugins
});

test("a 9.3.1 config is bound at its first load, and stays the same after a save and a second load", async (t) => {
  writeZcodeConfig(zcodeHome(t));
  await replacePersistedAppConfig(storedZcodeConfig());

  const loaded = await loadAppConfig();
  const id = loaded.Providers[0].loginId;
  assert.match(id ?? "", /^[0-9a-f-]{36}$/);
  assert.deepEqual(loaded.providerPlugins.map((plugin) => plugin.login), [{ id, kind: "zcode" }, { id, kind: "zcode" }]);
  await saveAppConfig(loaded);
  const reloaded = await loadAppConfig();
  assert.equal(reloaded.Providers[0].loginId, id);
  assert.deepEqual(reloaded.providerPlugins, loaded.providerPlugins);
});

test("a 9.3.1 config whose login cannot be read at the first load stays unbound, and binds once it can", async (t) => {
  const root = zcodeHome(t);
  await replacePersistedAppConfig(storedZcodeConfig());

  const unread = await loadAppConfig();
  assert.equal(unread.Providers[0].loginId, undefined);
  assert.deepEqual(unread.providerPlugins.map((plugin) => plugin.login), [undefined, undefined]);
  writeZcodeConfig(root);
  const read = await loadAppConfig();
  assert.match(read.Providers[0].loginId ?? "", /^[0-9a-f-]{36}$/);
  assert.deepEqual(read.providerPlugins.map((plugin) => plugin.login?.id), [read.Providers[0].loginId, read.Providers[0].loginId]);
});

test("a stored Codex provider at Codex's own address is bound at its first load", async () => {
  await replacePersistedAppConfig(storedCodexConfig(codexDefaultBaseUrl));
  const loaded = await loadAppConfig();
  const id = loaded.Providers[0].loginId;
  assert.ok(id);
  assert.deepEqual(loaded.providerPlugins.map((plugin) => plugin.login), [{ id, kind: "codex" }, { id, kind: "codex" }]);
});

test("a stored Codex provider at another address stays unbound", async () => {
  await replacePersistedAppConfig(storedCodexConfig(elsewhere));
  const loaded = await loadAppConfig();
  assert.equal(loaded.Providers[0].loginId, undefined);
  assert.deepEqual(loaded.providerPlugins.map((plugin) => plugin.login), [undefined, undefined]);
});

test("a stored ZCode provider at another address than its config names stays unbound", async (t) => {
  writeZcodeConfig(zcodeHome(t));
  await replacePersistedAppConfig(storedZcodeConfig({ api_base_url: elsewhere }));
  const loaded = await loadAppConfig();
  assert.equal(loaded.Providers[0].loginId, undefined);
  assert.deepEqual(loaded.providerPlugins.map((plugin) => plugin.login), [undefined, undefined]);
});

async function compiledLoginTargets(Providers, providerPlugins) {
  const compiled = await compileCoreGatewayConfig({ ...createDefaultAppConfig(), Providers, providerPlugins }, "a", "b", "c");
  return compiled.providerPlugins.filter((plugin) => plugin.key.startsWith("llmr-local-agent-")).map((plugin) => plugin.providerName);
}

test("a provider saved first under the login's slug takes none of the login's plugins", async () => {
  const targets = await compiledLoginTargets([
    provider({ api_base_url: elsewhere, api_key: "typed", id: "zcode-api", name: "zcode-api" }),
    provider({ id: "zcode-api-2", loginId: "login-1", name: "ZCode API" })
  ], storedPlugins({ id: "login-1", kind: "zcode" }));
  assert.deepEqual(targets, ["zcode-api-2", "zcode-api-2"]);
});

test("a provider that takes a renamed login's old name takes none of its plugins", async () => {
  const targets = await compiledLoginTargets([
    provider({ id: "zcode-api", loginId: "login-1", name: "My Z" }),
    provider({ api_base_url: elsewhere, api_key: "typed", id: "zcode-api-2", name: "ZCode API" })
  ], storedPlugins({ id: "login-1", kind: "zcode" }));
  assert.deepEqual(targets, ["zcode-api", "zcode-api"]);
});

test("a login's plugins with no provider carrying their id are left out", async () => {
  assert.deepEqual(await compiledLoginTargets([provider({ id: "zcode-api", name: "ZCode API" })], storedPlugins({ id: "login-1", kind: "zcode" })), []);
});

test("a plugin's kind is read from its stamp, never from its key", async () => {
  const plugin = { auth, codexOauth: { stamped: "zcode" }, key: "llmr-local-agent-a-codex-oauth-b-zcode-api-key", login: { id: "login-1", kind: "zcode" }, providerName: "ZCode API" };
  const compiled = await compileCoreGatewayConfig({ ...createDefaultAppConfig(), Providers: [provider({ id: "zcode-api", loginId: "login-1", name: "ZCode API" })], providerPlugins: [plugin] }, "a", "b", "c");
  const [login] = compiled.providerPlugins.filter((item) => item.key.startsWith("llmr-local-agent-"));
  assert.deepEqual(login.codexOauth, { stamped: "zcode" });
  assert.equal(login.request, undefined);
});

test("a stored provider that keeps its address in baseUrl is bound at its first load", async (t) => {
  writeZcodeConfig(zcodeHome(t));
  await replacePersistedAppConfig(storedZcodeConfig({ api_base_url: undefined, baseUrl: zai }));
  const loaded = await loadAppConfig();
  assert.match(loaded.Providers[0].loginId ?? "", /^[0-9a-f-]{36}$/);
  assert.deepEqual(loaded.providerPlugins.map((plugin) => plugin.login?.kind), ["zcode", "zcode"]);
});

test("a stamped plugin whose id no provider carries is bound again by the same rule, with its id", () => {
  const providers = [provider({ id: "zcode-api", name: "ZCode API" })];
  const stamped = storedPlugins({ id: "login-1", kind: "zcode" });
  assert.deepEqual(migrateLoginBindings(providers, stamped, () => "new-1", () => false), { providerPlugins: stamped, providers });
  const bound = migrateLoginBindings(providers, stamped, () => "new-1", () => true);
  assert.equal(bound.providers[0].loginId, "login-1");
  assert.deepEqual(bound.providerPlugins, stamped);
  const typed = [provider({ api_key: "typed", id: "zcode-api", name: "ZCode API" })];
  assert.deepEqual(migrateLoginBindings(typed, stamped, () => "new-1", () => true), { providerPlugins: stamped, providers: typed });
});

test("two logins whose stored keys match compile to plugins with different keys", async () => {
  const compiled = await compileCoreGatewayConfig({
    ...createDefaultAppConfig(),
    Providers: [provider({ id: "zcode-api", loginId: "login-1", name: "My Z" }), provider({ id: "zcode-api-2", loginId: "login-2", name: "ZCode API" })],
    providerPlugins: [...storedPlugins({ id: "login-1", kind: "zcode" }), ...storedPlugins({ id: "login-2", kind: "zcode" })]
  }, "a", "b", "c");
  const logins = compiled.providerPlugins.filter((plugin) => plugin.key.startsWith("llmr-local-agent-"));
  assert.deepEqual(logins.map((plugin) => plugin.providerName), ["zcode-api", "zcode-api", "zcode-api-2", "zcode-api-2"]);
  assert.equal(new Set(logins.map((plugin) => plugin.key)).size, 4);
});

test("a login bound at a load keeps its id at the next load without a save", async (t) => {
  writeZcodeConfig(zcodeHome(t));
  await loadAppConfig();
  await replacePersistedAppConfig({ ...(await loadAppConfig()), ...storedZcodeConfig() });
  const first = await loadAppConfig();
  assert.match(first.Providers[0].loginId ?? "", /^[0-9a-f-]{36}$/);
  assert.equal((await loadAppConfig()).Providers[0].loginId, first.Providers[0].loginId);
});

test("a login left over from a removed provider is not bound to a provider that already has a login", () => {
  const providers = [provider({ id: "zcode-api-2", loginId: "login-2", name: "ZCode API" })];
  const plugins = [...storedPlugins(), ...storedPlugins({ id: "login-2", kind: "zcode" })];
  assert.deepEqual(migrateLoginBindings(providers, plugins, () => "new-1", () => true), { providerPlugins: plugins, providers });
});

test("each importer's template suffix has a kind, and an unknown one has none", () => {
  const protocols = ["anthropic-messages", "gemini-generate-content", "gemini-interactions", "openai-chat-completions", "openai-responses"];
  const kinds = {
    "claude-apps-gateway-oauth": "claude-apps-gateway",
    "claude-code-oauth": "claude-code",
    "codex-oauth": "codex",
    "grok-cli-oauth": "grok",
    "kimi-cli-api-key": "kimi-api-key",
    "kimi-cli-oauth": "kimi-oauth",
    "opencode-public-freetier": "opencode-public",
    "zcode-api-key": "zcode",
    ...Object.fromEntries(protocols.flatMap((protocol) => [[`opencode-${protocol}-api-key`, "opencode"], [`opencode-go-${protocol}-api-key`, "opencode"]]))
  };
  for (const [suffix, kind] of Object.entries(kinds)) {
    assert.equal(loginKindForSuffix(suffix), kind, suffix);
    assert.equal(loginKindForSuffix(`${suffix}-internal`), kind, suffix);
  }
  for (const suffix of ["", "__proto__", "x-zcode-api-key", "opencode-zen-api-key", "codex-oauth-x"]) {
    assert.equal(loginKindForSuffix(suffix), undefined, suffix);
  }
});

test("a stored free-tier provider is bound at its first load", async () => {
  await replacePersistedAppConfig({
    ...createDefaultAppConfig(),
    Providers: [{ api_base_url: "https://opencode.ai/zen/v1", api_key: "public", id: "opencode-public", models: ["big-pickle"], name: "OpenCode Public", type: "openai_chat_completions" }],
    providerPlugins: [{ key: "llmr-local-agent-opencode-public-opencode-public-freetier", providerName: "OpenCode Public" }]
  });
  const loaded = await loadAppConfig();
  assert.ok(loaded.Providers[0].loginId);
  assert.deepEqual(loaded.providerPlugins.map((plugin) => plugin.login), [{ id: loaded.Providers[0].loginId, kind: "opencode-public" }]);
});

test("a login id that two stored providers carry is cleared from both at load", async () => {
  await replacePersistedAppConfig({
    ...createDefaultAppConfig(),
    Providers: [provider({ id: "a", loginId: "login-1", name: "A" }), provider({ id: "b", loginId: "login-1", name: "B" })],
    providerPlugins: storedPlugins({ id: "login-1", kind: "zcode" })
  });
  const loaded = await loadAppConfig();
  assert.deepEqual(loaded.Providers.map((item) => item.loginId), [undefined, undefined]);
  assert.deepEqual(loaded.providerPlugins.map((plugin) => plugin.login?.id), ["login-1", "login-1"]);
});

test("a provider named like the bound provider's runtime id takes none of the login's plugins", async () => {
  const targets = await compiledLoginTargets([
    provider({ id: "zcode-api-2", loginId: "login-1", name: "ZCode API" }),
    provider({ api_base_url: elsewhere, api_key: "typed", id: "other", name: "zcode-api-2" })
  ], storedPlugins({ id: "login-1", kind: "zcode" }));
  assert.deepEqual(targets, ["zcode-api-2", "zcode-api-2"]);
});

test("a plugin stamped as another kind is not a Claude login, whatever its key ends with", () => {
  const Providers = [provider({ id: "zcode-api", loginId: "login-1", name: "ZCode API" })];
  const providerPlugins = [{ key: "llmr-local-agent-zcode-api-claude-code-oauth", login: { id: "login-1", kind: "zcode" }, providerName: "ZCode API" }];
  assert.deepEqual(claudeLoginProviderNames({ Providers, providerPlugins }), []);
  assert.deepEqual(claudeLoginProviderNames({ Providers, providerPlugins: [{ ...providerPlugins[0], login: { id: "login-1", kind: "claude-code" } }] }), ["ZCode API"]);
});
