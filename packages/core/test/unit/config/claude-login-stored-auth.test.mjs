import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

const testRoot = path.join(
  process.env.LLMR_INTERNAL_HOME_DIR,
  `claude-login-stored-auth-${process.pid}`
);
process.env.LLMR_INTERNAL_HOME_DIR = path.join(testRoot, "home");
process.env.LLMR_INTERNAL_APP_DATA_DIR = path.join(testRoot, "app-data");
process.env.LLMR_INTERNAL_USER_DATA_DIR = path.join(testRoot, "user-data");

async function modules() {
  const { createDefaultAppConfig } = await import("@llmr/core/config/default-config.ts");
  const { loadAppConfig, saveAppConfig } = await import("@llmr/core/config/config.ts");
  const { loadPersistedAppConfig, replacePersistedAppConfig } = await import("@llmr/core/config/config-repository.ts");
  return { createDefaultAppConfig, loadAppConfig, loadPersistedAppConfig, replacePersistedAppConfig, saveAppConfig };
}

const importedGatewayAuth = { headers: { authorization: "Bearer llmr-local-agent-login" }, removeHeaders: ["x-api-key"], strict: true };

test("a config saved by an earlier version loses the stored auth block on load and on the next save", async () => {
  const { createDefaultAppConfig, loadAppConfig, loadPersistedAppConfig, replacePersistedAppConfig, saveAppConfig } = await modules();
  const auth = { headers: { authorization: "Bearer sk-ant-oat01-FAKE" }, strict: true };
  await replacePersistedAppConfig({
    ...createDefaultAppConfig(),
    providerPlugins: [
      { auth, key: "llmr-local-agent-claude-code-api-claude-code-oauth", providerName: "Claude Code API" },
      { auth, key: "llmr-local-agent-claude-code-api-claude-code-oauth-internal", providerName: "claude-code-api::anthropic_messages" },
      { auth: { headers: { "x-other": "kept" } }, key: "other-plugin", providerName: "Other" }
    ]
  });
  const loaded = await loadAppConfig();
  assert.deepEqual(loaded.providerPlugins.map((plugin) => "auth" in plugin), [false, false, true]);
  assert.equal(loaded.providerPlugins[2].auth.headers["x-other"], "kept");
  await saveAppConfig(loaded);
  assert.equal(JSON.stringify(await loadPersistedAppConfig()).includes("sk-ant-oat01-FAKE"), false);
  const reloaded = await loadAppConfig();
  assert.equal(reloaded.providerPlugins[2].auth.headers["x-other"], "kept");
});

test("F-GATEWAY-15 a stored Claude apps gateway token loads as the marker the import writes", async () => {
  const { createDefaultAppConfig, loadAppConfig, loadPersistedAppConfig, replacePersistedAppConfig, saveAppConfig } = await modules();
  const claudeAppsGateway = { url: "https://gateway.example.test" };
  const stale = { headers: { authorization: "Bearer real-token" }, removeHeaders: ["x-api-key"], strict: true };
  await replacePersistedAppConfig({
    ...createDefaultAppConfig(),
    providerPlugins: [
      { auth: stale, claudeAppsGateway, key: "llmr-local-agent-gw-claude-apps-gateway-oauth", providerName: "Gateway" },
      { auth: stale, claudeAppsGateway, key: "llmr-local-agent-gw-claude-apps-gateway-oauth-internal", providerName: "gw::anthropic_messages" },
      { auth: { ...stale, headers: { Authorization: "Bearer real-token", "x-other": "kept" } }, claudeAppsGateway, key: "llmr-local-agent-x", login: { id: "l1", kind: "claude-apps-gateway" }, providerName: "Stamped" }
    ]
  });
  const loaded = await loadAppConfig();
  assert.deepEqual(loaded.providerPlugins[0].auth, importedGatewayAuth);
  assert.deepEqual(loaded.providerPlugins[1].auth, importedGatewayAuth);
  assert.deepEqual(loaded.providerPlugins[2].auth, { ...importedGatewayAuth, headers: { ...importedGatewayAuth.headers, "x-other": "kept" } });
  assert.deepEqual(loaded.providerPlugins[0].claudeAppsGateway, claudeAppsGateway);
  assert.equal(JSON.stringify(loaded).includes("real-token"), false);
  await saveAppConfig(loaded);
  assert.equal(JSON.stringify(await loadPersistedAppConfig()).includes("real-token"), false);
});

test("a Claude apps gateway login that holds the marker loads unchanged", async () => {
  const { createDefaultAppConfig, loadAppConfig, replacePersistedAppConfig } = await modules();
  const plugin = { auth: importedGatewayAuth, claudeAppsGateway: { url: "https://gateway.example.test" }, key: "llmr-local-agent-gw-claude-apps-gateway-oauth", providerName: "Gateway" };
  await replacePersistedAppConfig({ ...createDefaultAppConfig(), providerPlugins: [plugin] });
  const loaded = await loadAppConfig();
  assert.deepEqual(loaded.providerPlugins, [plugin]);
});
