import assert from "node:assert/strict";
import test from "node:test";
import { loginPluginsForProvider, migrateLoginBindings, withUniqueLoginIds } from "@llmr/core/providers/login-binding.ts";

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
