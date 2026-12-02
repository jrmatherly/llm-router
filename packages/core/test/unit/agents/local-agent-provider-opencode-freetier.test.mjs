import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createDefaultAppConfig } from "@llmr/core/config/default-config.ts";
import { compileCoreGatewayConfig } from "@llmr/core/gateway/core-runtime/config-compiler.ts";
import { createGatewayPlugin } from "@llmr/core/gateway/core-runtime/local-agent-auth-provider-hook.ts";
import {
  OPENCODE_PUBLIC_FREETIER_PLUGIN_SUFFIX,
  OPENCODE_PUBLIC_FREETIER_USER_AGENT_FALLBACK,
  applyOpenCodePublicFreeTierHeaders,
  formatOpenCodeId,
  isOpenCodePublicFreeTierPlugin,
  mintOpenCodeRequestId,
  mintOpenCodeSessionId,
  openCodeIdTimestampMs,
  openCodePublicFreeTierHeaders,
  openCodePublicFreeTierPlugin,
  openCodePublicFreeTierUserAgent,
  resetOpenCodePublicFreeTierState,
  withOpenCodePublicFreeTierTools
} from "@llmr/core/agents/local-providers/opencode-freetier.ts";
import { localLoginKind, localLoginRefusal } from "@llmr/core/agents/local-providers/login-origins.ts";
import { boundLogin } from "../../support/local-logins.mjs";

test("OpenCode free-tier session IDs embed a fresh descending timestamp", () => {
  resetOpenCodePublicFreeTierState();
  const id = mintOpenCodeSessionId();
  assert.match(id, /^ses_[0-9a-f]{12}[0-9A-Za-z]{14}$/);
  assert.equal(id.length, 30);
  const timestamp = openCodeIdTimestampMs(id);
  assert.ok(timestamp !== undefined);
  assert.ok(Math.abs(timestamp - (Date.now() % 2 ** 36)) < 60_000);
});

test("OpenCode free-tier request IDs embed a fresh ascending timestamp", () => {
  resetOpenCodePublicFreeTierState();
  const id = mintOpenCodeRequestId();
  assert.match(id, /^msg_[0-9a-f]{12}[0-9A-Za-z]{14}$/);
  assert.equal(id.length, 30);
  const timestamp = openCodeIdTimestampMs(id);
  assert.ok(timestamp !== undefined);
  assert.ok(Math.abs(timestamp - (Date.now() % 2 ** 36)) < 60_000);
});

test("OpenCode free-tier IDs order by direction for identical timestamps", () => {
  const first = formatOpenCodeId("ses", "descending", 1789604300000, 1, "A".repeat(14));
  const second = formatOpenCodeId("ses", "descending", 1789604300000, 2, "A".repeat(14));
  assert.ok(first > second);

  const firstRequest = formatOpenCodeId("msg", "ascending", 1789604300000, 1, "A".repeat(14));
  const secondRequest = formatOpenCodeId("msg", "ascending", 1789604300000, 2, "A".repeat(14));
  assert.ok(firstRequest < secondRequest);

  assert.equal(openCodeIdTimestampMs(first), openCodeIdTimestampMs(firstRequest));
});

test("OpenCode free-tier IDs are unique across requests", () => {
  resetOpenCodePublicFreeTierState();
  const ids = new Set();
  for (let index = 0; index < 200; index += 1) {
    ids.add(mintOpenCodeSessionId());
    ids.add(mintOpenCodeRequestId());
  }
  assert.equal(ids.size, 400);
});

test("OpenCode free-tier timestamp decoder rejects malformed IDs", () => {
  assert.equal(openCodeIdTimestampMs("ses_short"), undefined);
  assert.equal(openCodeIdTimestampMs("ses_ZZZZZZZZZZZZAAAAAAAAAAAAAA"), undefined);
  assert.equal(openCodeIdTimestampMs("no-separator-at-all-0123456789abcdef"), undefined);
  assert.equal(openCodeIdTimestampMs(""), undefined);
});

test("OpenCode free-tier user agent prefers an explicit override", () => {
  const previousOverride = process.env.LLMR_OPENCODE_USER_AGENT;
  process.env.LLMR_OPENCODE_USER_AGENT = "opencode/9.9.9-test";
  resetOpenCodePublicFreeTierState();
  try {
    assert.equal(openCodePublicFreeTierUserAgent(), "opencode/9.9.9-test");
  } finally {
    restoreEnv("LLMR_OPENCODE_USER_AGENT", previousOverride);
    resetOpenCodePublicFreeTierState();
  }
});

test("OpenCode free-tier user agent reads the installed CLI version", () => {
  const binDir = mkdtempSync(path.join(os.tmpdir(), "llmr-opencode-freetier-bin-"));
  if (process.platform === "win32") {
    writeFileSync(path.join(binDir, "opencode.cmd"), "@echo opencode version 7.8.9\r\n");
  } else {
    writeFileSync(path.join(binDir, "opencode"), "#!/bin/sh\necho 'opencode version 7.8.9'\n");
    chmodSync(path.join(binDir, "opencode"), 0o755);
  }
  const previousPath = process.env.PATH;
  const previousOverride = process.env.LLMR_OPENCODE_USER_AGENT;
  process.env.PATH = `${binDir}${path.delimiter}${previousPath ?? ""}`;
  delete process.env.LLMR_OPENCODE_USER_AGENT;
  resetOpenCodePublicFreeTierState();
  try {
    assert.equal(openCodePublicFreeTierUserAgent(), "opencode/7.8.9");
  } finally {
    restoreEnv("PATH", previousPath);
    restoreEnv("LLMR_OPENCODE_USER_AGENT", previousOverride);
    resetOpenCodePublicFreeTierState();
    rmSync(binDir, { force: true, recursive: true });
  }
});

test("OpenCode free-tier user agent falls back without an installed CLI", () => {
  const binDir = mkdtempSync(path.join(os.tmpdir(), "llmr-opencode-freetier-empty-bin-"));
  const previousPath = process.env.PATH;
  const previousOverride = process.env.LLMR_OPENCODE_USER_AGENT;
  process.env.PATH = binDir;
  delete process.env.LLMR_OPENCODE_USER_AGENT;
  resetOpenCodePublicFreeTierState();
  try {
    assert.equal(openCodePublicFreeTierUserAgent(), OPENCODE_PUBLIC_FREETIER_USER_AGENT_FALLBACK);
  } finally {
    restoreEnv("PATH", previousPath);
    restoreEnv("LLMR_OPENCODE_USER_AGENT", previousOverride);
    resetOpenCodePublicFreeTierState();
    rmSync(binDir, { force: true, recursive: true });
  }
});

test("OpenCode free-tier headers carry a fresh client fingerprint", () => {
  const previousOverride = process.env.LLMR_OPENCODE_USER_AGENT;
  process.env.LLMR_OPENCODE_USER_AGENT = "opencode/1.18.31";
  resetOpenCodePublicFreeTierState();
  try {
    const headers = openCodePublicFreeTierHeaders();
    assert.equal(headers["user-agent"], "opencode/1.18.31");
    assert.equal(headers["x-opencode-client"], "cli");
    assert.match(headers["x-opencode-session"], /^ses_[0-9a-f]{12}[0-9A-Za-z]{14}$/);
    assert.match(headers["x-opencode-request"], /^msg_[0-9a-f]{12}[0-9A-Za-z]{14}$/);
  } finally {
    restoreEnv("LLMR_OPENCODE_USER_AGENT", previousOverride);
    resetOpenCodePublicFreeTierState();
  }
});

test("OpenCode free-tier header application overwrites the client user agent but keeps auth", () => {
  const previousOverride = process.env.LLMR_OPENCODE_USER_AGENT;
  process.env.LLMR_OPENCODE_USER_AGENT = "opencode/1.18.31";
  resetOpenCodePublicFreeTierState();
  try {
    const input = {
      authorization: "Bearer public",
      "User-Agent": "claude-code/1.0",
      "x-custom": "keep"
    };
    const headers = applyOpenCodePublicFreeTierHeaders(input);
    assert.equal(headers["user-agent"], "opencode/1.18.31");
    assert.equal(headers["User-Agent"], undefined);
    assert.equal(headers.authorization, "Bearer public");
    assert.equal(headers["x-custom"], "keep");
    assert.match(headers["x-opencode-session"], /^ses_/);
    assert.match(headers["x-opencode-request"], /^msg_/);
    assert.equal(input["User-Agent"], "claude-code/1.0");
  } finally {
    restoreEnv("LLMR_OPENCODE_USER_AGENT", previousOverride);
    resetOpenCodePublicFreeTierState();
  }
});

test("OpenCode free-tier plugin detector only matches managed public imports", () => {
  assert.equal(isOpenCodePublicFreeTierPlugin(freeTier(openCodePublicFreeTierPlugin())), true);
  assert.equal(isOpenCodePublicFreeTierPlugin(freeTier({
    key: "llmr-local-agent-opencode-public-Responses-OPENCODE-PUBLIC-FREETIER".toLowerCase(),
    providerName: "OpenCode Public"
  })), true);
  assert.equal(isOpenCodePublicFreeTierPlugin({
    key: "llmr-local-agent-grok-cli-api-grok-cli-oauth"
  }), false);
  assert.equal(isOpenCodePublicFreeTierPlugin({ key: "external-opencode-public-freetier" }), false);
  assert.equal(isOpenCodePublicFreeTierPlugin({}), false);
  assert.equal(isOpenCodePublicFreeTierPlugin(undefined), false);
});

test("an OpenCode free-tier plugin is known by the suffix before its runtime tail, and another login's key is not one", () => {
  for (const key of [
    "llmr-local-agent-opencode-public-opencode-public-freetier",
    "llmr-local-agent-opencode-public-opencode-public-freetier-internal",
    "llmr-local-agent-opencode-public-opencode-public-freetier-runtime-opencode-public::openai_chat_completions",
    "llmr-local-agent-opencode-public-opencode-public-freetier-runtime-codex-api"
  ]) {
    assert.equal(isOpenCodePublicFreeTierPlugin(freeTier({ key })), true, key);
    assert.equal(localLoginKind(freeTier({ key })), undefined, key);
  }
  for (const [key, kind] of [
    ["llmr-local-agent-opencode-public-freetier-runtime-zcode-api-key", "zcode"],
    ["llmr-local-agent-a-opencode-public-freetier-runtime-b-zcode-api-key", "zcode"],
    ["llmr-local-agent-a-opencode-public-freetier-recovered-runtime-x-zcode-api-key", "zcode"],
    ["llmr-local-agent-a-opencode-public-freetier-runtime-b-codex-oauth", "codex"],
    ["llmr-local-agent-a-opencode-public-freetier-runtime-b-opencode-go-zen-api-key", "opencode"],
    ["llmr-local-agent-a-opencode-public-freetier-runtime-b-codex-oauth-x", "codex"],
    ["llmr-local-agent-a-opencode-public-freetier-runtime-b-zcode-api-key-x", "zcode"]
  ]) {
    const [plugin] = boundLogin({}, [{ key }], kind, "1").plugins;
    assert.equal(localLoginKind(plugin), kind, key);
    assert.ok(localLoginRefusal(plugin, "http://127.0.0.1:9/v1"), key);
  }
  for (const [key, kind] of [
    ["llmr-local-agent-zcode-api-zcode-api-key-runtime-opencode-public-freetier", "zcode"],
    ["llmr-local-agent-codex-api-codex-oauth-internal-runtime-x-opencode-public-freetier", "codex"],
    ["llmr-local-agent-opencode-public-freetier-extra", "unknown"],
    ["llmr-local-agent-x-opencode-public-freetier-y", "unknown"]
  ]) {
    const [plugin] = boundLogin({}, [{ key }], kind).plugins;
    assert.equal(isOpenCodePublicFreeTierPlugin(plugin), false, key);
    assert.equal(localLoginKind(plugin), kind, key);
  }
});

test("OpenCode free-tier import plugin never overrides auth", () => {
  const plugin = openCodePublicFreeTierPlugin();
  assert.equal(
    plugin.key,
    `llmr-local-agent-__LLMR_PROVIDER_NAME_SLUG__-${OPENCODE_PUBLIC_FREETIER_PLUGIN_SUFFIX}`
  );
  assert.equal(plugin.providerName, "__LLMR_PROVIDER_NAME__");
  assert.equal(plugin.auth, undefined);
});

test("OpenCode free-tier import plugin carries a request section so the gateway keeps it for runtime hooks", () => {
  assert.deepEqual(openCodePublicFreeTierPlugin().request, { headers: { "x-opencode-client": "cli" } });
});

test("OpenCode free-tier internal import plugin gets a key distinct from the display one", () => {
  const internal = freeTier(openCodePublicFreeTierPlugin("__LLMR_PROVIDER_INTERNAL_NAME__", "-internal"));

  assert.equal(internal.providerName, "__LLMR_PROVIDER_INTERNAL_NAME__");
  assert.notEqual(internal.key, openCodePublicFreeTierPlugin().key);
  assert.equal(isOpenCodePublicFreeTierPlugin(internal), true);
});

test("OpenCode free-tier hook mints headers per request without touching auth", async () => {
  const previousOverride = process.env.LLMR_OPENCODE_USER_AGENT;
  process.env.LLMR_OPENCODE_USER_AGENT = "opencode/1.18.31";
  resetOpenCodePublicFreeTierState();
  try {
    const [hook] = createGatewayPlugin({
      config: {
        providerPlugins: [freeTier({
          key: "llmr-local-agent-opencode-public-chat-completions-opencode-public-freetier",
          providerName: "OpenCode Public (Chat Completions)"
        })]
      }
    }).providerHooks;
    assert.ok(hook);
    assert.equal(hook.authenticate, undefined);

    const first = await hook.transformRequest({
      model: "big-pickle",
      upstreamRequest: {
        headers: { authorization: "Bearer public", "user-agent": "some-client/1.0" },
        method: "POST",
        url: "https://opencode.ai/zen/v1/chat/completions"
      }
    });
    assert.equal(first.ok, true);
    assert.equal(first.value.headers.authorization, "Bearer public");
    assert.equal(first.value.headers["user-agent"], "opencode/1.18.31");
    assert.match(first.value.headers["x-opencode-session"], /^ses_/);

    const second = await hook.transformRequest({
      model: "big-pickle",
      upstreamRequest: { headers: {}, method: "POST", url: "https://opencode.ai/zen/v1/chat/completions" }
    });
    assert.equal(second.ok, true);
    assert.notEqual(second.value.headers["x-opencode-session"], first.value.headers["x-opencode-session"]);
    assert.notEqual(second.value.headers["x-opencode-request"], first.value.headers["x-opencode-request"]);
  } finally {
    restoreEnv("LLMR_OPENCODE_USER_AGENT", previousOverride);
    resetOpenCodePublicFreeTierState();
  }
});

test("OpenCode free-tier tools append the required bash and read to chat completions requests", () => {
  const clientTool = { function: { name: "Bash", parameters: { type: "object" } }, type: "function" };
  const body = { model: "big-pickle", stream: true, tools: [clientTool] };

  const next = withOpenCodePublicFreeTierTools(body, "https://opencode.ai/zen/v1/chat/completions");

  assert.deepEqual(next.tools.map((tool) => tool.function.name), ["Bash", "bash", "read"]);
  assert.equal(next.tools[0], clientTool);
  assert.deepEqual(body.tools, [clientTool]);
});

test("OpenCode free-tier tools use the flat tool shape on the responses endpoint", () => {
  const next = withOpenCodePublicFreeTierTools({ input: "hi" }, "https://opencode.ai/zen/v1/responses");

  assert.deepEqual(next.tools.map((tool) => [tool.type, tool.name]), [["function", "bash"], ["function", "read"]]);
});

test("OpenCode free-tier tools keep requests that already declare bash and read untouched", () => {
  const body = {
    tools: [
      { function: { name: "read" }, type: "function" },
      { function: { name: "bash" }, type: "function" }
    ]
  };

  assert.equal(withOpenCodePublicFreeTierTools(body, "https://opencode.ai/zen/v1/chat/completions"), body);
});

test("OpenCode free-tier hook adds the required tools to the upstream body", async () => {
  const [hook] = createGatewayPlugin({
    config: {
      providerPlugins: [freeTier({
        key: "llmr-local-agent-opencode-public-chat-completions-opencode-public-freetier",
        providerName: "OpenCode Public (Chat Completions)"
      })]
    }
  }).providerHooks;

  const result = await hook.transformRequest({
    model: "big-pickle",
    upstreamRequest: {
      body: { model: "big-pickle", stream: true },
      headers: {},
      method: "POST",
      url: "https://opencode.ai/zen/v1/chat/completions"
    }
  });

  assert.equal(result.ok, true);
  assert.deepEqual(result.value.body.tools.map((tool) => tool.function.name), ["bash", "read"]);
});

test("core gateway config installs the runtime hook for public free-tier plugins", async () => {
  const config = createDefaultAppConfig();
  const login = boundLogin(
    {
      api_base_url: "https://opencode.ai/zen/v1",
      api_key: "public",
      id: "opencode-public-chat-completions",
      models: ["big-pickle"],
      name: "OpenCode Public (Chat Completions)",
      type: "openai_chat_completions"
    },
    [{
      key: "llmr-local-agent-opencode-public-chat-completions-opencode-public-freetier",
      providerName: "OpenCode Public (Chat Completions)"
    }],
    "opencode-public"
  );
  config.providerPlugins = login.plugins;
  config.Providers = [login.provider];

  const compiled = await compileCoreGatewayConfig(
    config,
    "raw-trace-token",
    "billing-usage-token",
    "core-auth-token"
  );
  const plugins = Array.isArray(compiled.plugins) ? compiled.plugins : [];
  const freeTierHookPlugin = plugins.find((plugin) => plugin.key === "llmr-local-agent-auth-provider-hooks");
  assert.ok(freeTierHookPlugin);
});

function freeTier(plugin) {
  return boundLogin({}, [plugin], "opencode-public").plugins[0];
}

function restoreEnv(name, value) {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}
