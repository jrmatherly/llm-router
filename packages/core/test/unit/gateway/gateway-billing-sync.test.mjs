import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultAppConfig } from "@llmr/core/config/default-config.ts";
import { compileCoreGatewayConfig } from "@llmr/core/gateway/core-runtime/config-compiler.ts";
import { rawTraceSyncHeader, rawTraceSyncPath } from "@llmr/core/gateway/internal/shared.ts";
import { publicGatewayAuthTokens } from "@llmr/core/gateway/core-runtime/supervisor.ts";
import { boundLogin } from "../../support/local-logins.mjs";

test("core gateway disables the full-trace billing webhook without disabling raw-trace observability", async () => {
  const config = createDefaultAppConfig();
  config.gateway.host = "0.0.0.0";
  config.gateway.port = 4567;
  config.observability.requestLogs = true;

  const compiled = await compileCoreGatewayConfig(
    config,
    "raw-trace-token",
    "billing-usage-token",
    "core-auth-token"
  );

  assert.deepEqual(compiled.billingWebhook, { enabled: false });
  assert.deepEqual(compiled.billingQueue, { enabled: false });
  assert.deepEqual(compiled.billing, { enabled: true });
  const upstreamHeaderSanitizer = compiled.plugins?.at(-1);
  assert.equal(upstreamHeaderSanitizer?.enabled, true);
  assert.equal(upstreamHeaderSanitizer?.key, "llmr-upstream-header-sanitizer");
  assert.match(upstreamHeaderSanitizer?.modulePath, /upstream-header-sanitizer\.js$/);
  assert.equal(compiled.rawTrace?.enabled, true);
  assert.deepEqual(compiled.rawTrace?.sync, {
    enabled: true,
    endpoint: `http://127.0.0.1:4567${rawTraceSyncPath}`,
    headers: { [rawTraceSyncHeader]: "raw-trace-token" },
    maxAttempts: 1,
    timeoutMs: 5_000
  });
});

test("core gateway public mode listens on the public gateway endpoint and accepts user API keys", async () => {
  const config = createDefaultAppConfig();
  config.gateway.host = "127.0.0.1";
  config.gateway.port = 4567;
  config.gateway.coreHost = "127.0.0.1";
  config.gateway.corePort = 4568;
  config.APIKEY = "client-key";
  config.APIKEYS = [{ createdAt: new Date(0).toISOString(), id: "client", key: "client-key" }];

  const compiled = await compileCoreGatewayConfig(
    config,
    "raw-trace-token",
    "billing-usage-token",
    "core-auth-token",
    undefined,
    undefined,
    {
      publicGatewayMode: true,
      runtimeHost: config.gateway.host,
      runtimePort: config.gateway.port
    }
  );

  assert.equal(compiled.host, "127.0.0.1");
  assert.equal(compiled.port, 4567);
  assert.equal(compiled.auth.staticApiKeys.keyHeader, "authorization");
  assert.deepEqual(compiled.auth.staticApiKeys.keys, ["core-auth-token", "client-key"]);
  assert.deepEqual(publicGatewayAuthTokens(config, "core-auth-token"), ["core-auth-token", "client-key"]);
  assert.equal(compiled.rawTrace.enabled, true);
  assert.equal(compiled.rawTrace.mode, "body_redacted");
});

test("an expired API key is not handed to the gateway child, the primary key included", async () => {
  const config = createDefaultAppConfig();
  const old = { createdAt: new Date(0).toISOString(), expiresAt: "2020-01-02T00:00:00.000Z", id: "old", key: "old-key" };
  const good = { createdAt: new Date(0).toISOString(), expiresAt: new Date(Date.now() + 86_400_000).toISOString(), id: "good", key: "good-key" };
  const compiledKeys = async () => (await compileCoreGatewayConfig(
    config,
    "raw-trace-token",
    "billing-usage-token",
    "core-auth-token",
    undefined,
    undefined,
    { publicGatewayMode: true }
  )).auth.staticApiKeys.keys;
  config.APIKEYS = [old, good];
  config.APIKEY = "old-key";
  assert.deepEqual(publicGatewayAuthTokens(config, "core-auth-token"), ["core-auth-token", "good-key"]);
  assert.deepEqual(await compiledKeys(), ["core-auth-token", "good-key"]);
  config.APIKEYS = [old];
  assert.deepEqual(publicGatewayAuthTokens(config, "core-auth-token"), ["core-auth-token"]);
  assert.deepEqual(await compiledKeys(), ["core-auth-token"]);
});

test("Codex OAuth providers remove unsupported Responses request fields", async () => {
  const config = createDefaultAppConfig();
  const login = boundLogin({ api_base_url: "https://chatgpt.com/backend-api/codex", api_key: "llmr-local-agent-login", models: ["gpt-5.5"], name: "Codex API", type: "openai_responses" }, [{
    codexOauth: {},
    enabled: true,
    key: "llmr-local-agent-codex-oauth-test",
    providerName: "Codex API::openai_responses",
    request: {
      bodyRemove: ["custom-field"]
    }
  }], "codex");
  config.Providers = [login.provider];
  config.providerPlugins = login.plugins;

  const compiled = await compileCoreGatewayConfig(
    config,
    "raw-trace-token",
    "billing-usage-token",
    "core-auth-token"
  );
  const plugin = compiled.providerPlugins.find((item) => item.key === "llmr-local-agent-codex-oauth-test");

  assert.deepEqual(plugin.request.bodyRemove, ["custom-field", "max_output_tokens", "stop"]);
});
