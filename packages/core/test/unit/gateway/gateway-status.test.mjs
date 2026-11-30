import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  configRepository,
  deletePersistedRuntimeState,
  loadPersistedRuntimeState,
  replacePersistedRuntimeState
} from "@llmr/core/config/config-repository.ts";
import { createDefaultAppConfig } from "@llmr/core/config/default-config.ts";
import { NO_AVAILABLE_GATEWAY_MODELS_MESSAGE } from "@llmr/core/contracts/app.ts";
import { endpoint } from "@llmr/core/gateway/core-runtime/supervisor.ts";
import { gatewayService } from "@llmr/core/gateway/service.ts";
import { mediaService } from "@llmr/core/media/service.ts";
import { rememberProfileApplyFailures } from "@llmr/core/profiles/apply-failures.ts";
import { reserveLoopbackPort } from "../../support/loopback-listener.mjs";

test("gateway endpoints normalize wildcard and IPv6 hosts", () => {
  assert.equal(endpoint("0.0.0.0", 3456), "http://127.0.0.1:3456");
  assert.equal(endpoint("::", 3456), "http://[::1]:3456");
  assert.equal(endpoint("::1", 3456), "http://[::1]:3456");
  assert.equal(endpoint("[::1]", 3456), "http://[::1]:3456");
});

test("gateway start persists preflight validation failures for status polling", async () => {
  await gatewayService.stop();

  const config = createDefaultAppConfig();
  config.gateway.coreHost = "0.0.0.0";

  const startStatus = await gatewayService.start(config);
  const polledStatus = gatewayService.getStatus();

  assert.equal(startStatus.state, "error");
  assert.equal(polledStatus.state, "error");
  assert.equal(polledStatus.lastError, "Core gateway host must be 127.0.0.1 or ::1.");

  await gatewayService.stop();
});

test("a gateway with no provider model is stopped, not failed", async () => {
  await gatewayService.stop();
  try {
    const status = await gatewayService.start(createDefaultAppConfig());
    assert.equal(status.state, "stopped");
    assert.equal(status.lastError, NO_AVAILABLE_GATEWAY_MODELS_MESSAGE);
    assert.equal(status.pid, undefined);
    assert.equal(gatewayService.getStatus().state, "stopped");
  } finally {
    await gatewayService.stop();
  }
});

test("a gateway with no provider model leaves the media tools stopped", async () => {
  await gatewayService.stop();
  const config = createDefaultAppConfig();
  config.mediaTools.enabled = true;
  try {
    assert.equal((await gatewayService.start(config)).state, "stopped");
    assert.equal(mediaService.enabled(), false);
  } finally {
    await gatewayService.stop();
  }
});

test("a gateway stopped for no model starts once a provider is added, and drops the old reason", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "llmr-gateway-first-provider-test-"));
  const gatewayEntry = path.join(dir, "gateway-entry.cjs");
  const previousGatewayEntry = process.env.LLMR_GATEWAY_ENTRY;
  const previousReadySentinel = process.env.LLMR_GATEWAY_READY_SENTINEL;
  writeFileSync(gatewayEntry, delayedHealthyGatewayEntry(), "utf8");

  try {
    await gatewayService.stop();
    process.env.LLMR_GATEWAY_ENTRY = gatewayEntry;
    process.env.LLMR_GATEWAY_READY_SENTINEL = path.join(dir, "gateway-ready");

    const emptyConfig = createDefaultAppConfig();
    emptyConfig.gateway.enabled = true;
    assert.equal((await gatewayService.start(emptyConfig)).state, "stopped");

    const status = await gatewayService.start(gatewayTestConfig(await reserveLoopbackPort()));
    assert.equal(status.state, "running");
    assert.equal(status.lastError, undefined);
  } finally {
    restoreEnv("LLMR_GATEWAY_ENTRY", previousGatewayEntry);
    restoreEnv("LLMR_GATEWAY_READY_SENTINEL", previousReadySentinel);
    await gatewayService.stop();
    await deletePersistedRuntimeState("gateway");
    rmSync(dir, { force: true, recursive: true });
  }
});

test("gateway stop preserves a runtime marker that this service instance does not own", async () => {
  await gatewayService.stop();
  const marker = {
    pid: 12345,
    runtimeId: "previous-runtime",
    startedAt: new Date(0).toISOString()
  };
  await replacePersistedRuntimeState("gateway", marker);

  try {
    await gatewayService.stop();
    assert.deepEqual(await loadPersistedRuntimeState("gateway"), marker);
  } finally {
    await deletePersistedRuntimeState("gateway");
  }
});

test("gateway start observes an exit that occurs while the runtime marker is being written", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "llmr-gateway-early-exit-test-"));
  const gatewayEntry = path.join(dir, "gateway-entry.cjs");
  const gatewayEntryLoaded = path.join(dir, "gateway-entry-loaded");
  const previousGatewayEntry = process.env.LLMR_GATEWAY_ENTRY;
  const previousGatewayEntryLoaded = process.env.LLMR_GATEWAY_EARLY_EXIT_SENTINEL;
  const replaceRuntimeState = configRepository.replaceRuntimeState;
  writeFileSync(
    gatewayEntry,
    [
      'const { writeFileSync } = require("node:fs");',
      'writeFileSync(process.env.LLMR_GATEWAY_EARLY_EXIT_SENTINEL, "loaded\\n");',
      "process.exit(23);",
      ""
    ].join("\n"),
    "utf8"
  );

  try {
    await gatewayService.stop();
    process.env.LLMR_GATEWAY_ENTRY = gatewayEntry;
    process.env.LLMR_GATEWAY_EARLY_EXIT_SENTINEL = gatewayEntryLoaded;
    configRepository.replaceRuntimeState = async function (...args) {
      await waitForFile(gatewayEntryLoaded);
      await delay(100);
      return replaceRuntimeState.apply(this, args);
    };

    const config = createDefaultAppConfig();
    config.gateway.enabled = true;
    config.gateway.corePort = 0;
    config.gateway.port = 0;
    config.Providers = [{
      api_base_url: "http://127.0.0.1:9/v1",
      api_key: "test-provider-key",
      id: "early-exit-provider",
      models: ["early-exit-model"],
      name: "Early Exit Provider",
      type: "openai_chat_completions"
    }];

    const status = await gatewayService.start(config);

    assert.equal(status.state, "error");
    assert.match(status.lastError ?? "", /Core gateway exited with 23/);
    assert.equal(await loadPersistedRuntimeState("gateway"), undefined);
  } finally {
    configRepository.replaceRuntimeState = replaceRuntimeState;
    if (previousGatewayEntry === undefined) {
      delete process.env.LLMR_GATEWAY_ENTRY;
    } else {
      process.env.LLMR_GATEWAY_ENTRY = previousGatewayEntry;
    }
    if (previousGatewayEntryLoaded === undefined) {
      delete process.env.LLMR_GATEWAY_EARLY_EXIT_SENTINEL;
    } else {
      process.env.LLMR_GATEWAY_EARLY_EXIT_SENTINEL = previousGatewayEntryLoaded;
    }
    await gatewayService.stop();
    await deletePersistedRuntimeState("gateway");
    rmSync(dir, { force: true, recursive: true });
  }
});

test("gateway child IPC uses JSON serialization so a Node with another V8 can read it", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "llmr-gateway-ipc-mode-test-"));
  const gatewayEntry = path.join(dir, "gateway-entry.cjs");
  const ipcMode = path.join(dir, "ipc-mode");
  const previousGatewayEntry = process.env.LLMR_GATEWAY_ENTRY;
  const previousIpcMode = process.env.LLMR_GATEWAY_IPC_MODE_SENTINEL;
  // Only the JSON channel refuses a BigInt, and Node hides the channel's mode from the child.
  writeFileSync(
    gatewayEntry,
    [
      'const { writeFileSync } = require("node:fs");',
      'let mode = "advanced";',
      'try { process.send({ probe: 1n }); } catch { mode = "json"; }',
      "writeFileSync(process.env.LLMR_GATEWAY_IPC_MODE_SENTINEL, mode);",
      "process.exit(23);",
      ""
    ].join("\n"),
    "utf8"
  );

  try {
    await gatewayService.stop();
    process.env.LLMR_GATEWAY_ENTRY = gatewayEntry;
    process.env.LLMR_GATEWAY_IPC_MODE_SENTINEL = ipcMode;

    await gatewayService.start(gatewayTestConfig(await reserveLoopbackPort()));
    await waitForFile(ipcMode);

    assert.equal(readFileSync(ipcMode, "utf8"), "json");
  } finally {
    restoreEnv("LLMR_GATEWAY_ENTRY", previousGatewayEntry);
    restoreEnv("LLMR_GATEWAY_IPC_MODE_SENTINEL", previousIpcMode);
    await gatewayService.stop();
    await deletePersistedRuntimeState("gateway");
    rmSync(dir, { force: true, recursive: true });
  }
});

test("gateway start waits for matching runtime health before reporting running", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "llmr-gateway-readiness-test-"));
  const gatewayEntry = path.join(dir, "gateway-entry.cjs");
  const readySentinel = path.join(dir, "gateway-ready");
  const previousGatewayEntry = process.env.LLMR_GATEWAY_ENTRY;
  const previousReadyDelay = process.env.LLMR_GATEWAY_READY_DELAY_MS;
  const previousReadySentinel = process.env.LLMR_GATEWAY_READY_SENTINEL;
  writeFileSync(gatewayEntry, delayedHealthyGatewayEntry(), "utf8");

  try {
    await gatewayService.stop();
    process.env.LLMR_GATEWAY_ENTRY = gatewayEntry;
    process.env.LLMR_GATEWAY_READY_DELAY_MS = "250";
    process.env.LLMR_GATEWAY_READY_SENTINEL = readySentinel;

    const config = gatewayTestConfig(await reserveLoopbackPort());
    const startedAt = Date.now();
    const status = await gatewayService.start(config);
    const elapsedMs = Date.now() - startedAt;

    assert.equal(status.state, "running");
    assert.equal(existsSync(readySentinel), true);
    assert.ok(elapsedMs >= 200, `gateway start returned before delayed health was ready (${elapsedMs}ms)`);
    assert.match(String((await loadPersistedRuntimeState("gateway"))?.runtimeId), /.+/);
  } finally {
    restoreEnv("LLMR_GATEWAY_ENTRY", previousGatewayEntry);
    restoreEnv("LLMR_GATEWAY_READY_DELAY_MS", previousReadyDelay);
    restoreEnv("LLMR_GATEWAY_READY_SENTINEL", previousReadySentinel);
    await gatewayService.stop();
    await deletePersistedRuntimeState("gateway");
    rmSync(dir, { force: true, recursive: true });
  }
});

test("a key added in place to the held config restarts the gateway, and an unchanged config does not", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "llmr-gateway-key-restart-test-"));
  const gatewayEntry = path.join(dir, "gateway-entry.cjs");
  const previousGatewayEntry = process.env.LLMR_GATEWAY_ENTRY;
  const previousReadySentinel = process.env.LLMR_GATEWAY_READY_SENTINEL;
  writeFileSync(gatewayEntry, delayedHealthyGatewayEntry(), "utf8");

  try {
    await gatewayService.stop();
    process.env.LLMR_GATEWAY_ENTRY = gatewayEntry;
    process.env.LLMR_GATEWAY_READY_SENTINEL = path.join(dir, "gateway-ready");

    const config = gatewayTestConfig(await reserveLoopbackPort());
    assert.equal((await gatewayService.start(config)).state, "running");
    const pidBefore = gatewayService.getStatus().pid;

    config.APIKEYS = [...config.APIKEYS, { id: "profile:test", key: "llmr-profile-test-key-0123456789abcdef", name: "Profile: Claude Code" }];
    await gatewayService.updateConfig(config);
    assert.equal(gatewayService.getStatus().state, "running");
    const pidAfterKey = gatewayService.getStatus().pid;
    assert.notEqual(pidAfterKey, pidBefore);

    await gatewayService.updateConfig(structuredClone(config));
    assert.equal(gatewayService.getStatus().pid, pidAfterKey);
  } finally {
    restoreEnv("LLMR_GATEWAY_ENTRY", previousGatewayEntry);
    restoreEnv("LLMR_GATEWAY_READY_SENTINEL", previousReadySentinel);
    await gatewayService.stop();
    await deletePersistedRuntimeState("gateway");
    rmSync(dir, { force: true, recursive: true });
  }
});

test("gateway start completes the IPC and health handshake with the bundled runtime", async () => {
  const previousGatewayEntry = process.env.LLMR_GATEWAY_ENTRY;
  try {
    await gatewayService.stop();
    delete process.env.LLMR_GATEWAY_ENTRY;
    const config = gatewayTestConfig(await reserveLoopbackPort());
    // The bundled gateway uses the public port in single-runtime mode.
    config.gateway.port = await reserveLoopbackPort();
    const status = await gatewayService.start(config);
    assert.equal(status.state, "running", status.lastError);
    assert.equal(status.endpoint, `http://127.0.0.1:${config.gateway.port}`);
    assert.equal(status.coreEndpoint, status.endpoint);

    const marker = await loadPersistedRuntimeState("gateway");
    const healthResponse = await fetch(new URL("/health", status.coreEndpoint));
    const health = await healthResponse.json();

    assert.equal(healthResponse.status, 200);
    assert.equal(health.status, "ok");
    assert.equal(health.runtimeId, marker?.runtimeId);
  } finally {
    restoreEnv("LLMR_GATEWAY_ENTRY", previousGatewayEntry);
    await gatewayService.stop();
    await deletePersistedRuntimeState("gateway");
  }
});

test("gateway restart waits for the previous core runtime to stop", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "llmr-gateway-restart-stop-test-"));
  const slowGatewayEntry = path.join(dir, "slow-gateway-entry.cjs");
  const replacementGatewayEntry = path.join(dir, "replacement-gateway-entry.cjs");
  const readySentinel = path.join(dir, "replacement-ready");
  const previousGatewayEntry = process.env.LLMR_GATEWAY_ENTRY;
  const previousTermDelay = process.env.LLMR_GATEWAY_TERM_DELAY_MS;
  const previousReadyDelay = process.env.LLMR_GATEWAY_READY_DELAY_MS;
  const previousReadySentinel = process.env.LLMR_GATEWAY_READY_SENTINEL;
  writeFileSync(slowGatewayEntry, slowTerminatingGatewayEntry(), "utf8");
  writeFileSync(replacementGatewayEntry, delayedHealthyGatewayEntry(), "utf8");

  try {
    await gatewayService.stop();
    process.env.LLMR_GATEWAY_ENTRY = slowGatewayEntry;
    process.env.LLMR_GATEWAY_TERM_DELAY_MS = "800";

    const config = gatewayTestConfig(await reserveLoopbackPort());
    const firstStatus = await gatewayService.start(config);
    assert.equal(firstStatus.state, "running", firstStatus.lastError);

    process.env.LLMR_GATEWAY_ENTRY = replacementGatewayEntry;
    process.env.LLMR_GATEWAY_READY_DELAY_MS = "0";
    process.env.LLMR_GATEWAY_READY_SENTINEL = readySentinel;
    const startedAt = Date.now();
    const secondStatus = await gatewayService.start(config);
    const elapsedMs = Date.now() - startedAt;

    assert.equal(secondStatus.state, "running", secondStatus.lastError);
    assert.equal(existsSync(readySentinel), true);
    assert.ok(elapsedMs >= 700, `gateway restart returned before the old runtime stopped (${elapsedMs}ms)`);
  } finally {
    restoreEnv("LLMR_GATEWAY_ENTRY", previousGatewayEntry);
    restoreEnv("LLMR_GATEWAY_TERM_DELAY_MS", previousTermDelay);
    restoreEnv("LLMR_GATEWAY_READY_DELAY_MS", previousReadyDelay);
    restoreEnv("LLMR_GATEWAY_READY_SENTINEL", previousReadySentinel);
    await gatewayService.stop();
    await deletePersistedRuntimeState("gateway");
    rmSync(dir, { force: true, recursive: true });
  }
});

test("gateway start rejects healthy endpoints owned by a different runtime", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "llmr-gateway-runtime-identity-test-"));
  const gatewayEntry = path.join(dir, "gateway-entry.cjs");
  const previousGatewayEntry = process.env.LLMR_GATEWAY_ENTRY;
  writeFileSync(gatewayEntry, foreignRuntimeGatewayEntry(), "utf8");

  try {
    await gatewayService.stop();
    process.env.LLMR_GATEWAY_ENTRY = gatewayEntry;

    const status = await gatewayService.start(gatewayTestConfig(await reserveLoopbackPort()));

    assert.equal(status.state, "error");
    assert.match(status.lastError ?? "", /owned by a different runtime/);
    assert.equal(await loadPersistedRuntimeState("gateway"), undefined);
  } finally {
    restoreEnv("LLMR_GATEWAY_ENTRY", previousGatewayEntry);
    await gatewayService.stop();
    await deletePersistedRuntimeState("gateway");
    rmSync(dir, { force: true, recursive: true });
  }
});

function gatewayTestConfig(corePort) {
  const config = createDefaultAppConfig();
  config.gateway.enabled = true;
  config.gateway.corePort = corePort;
  config.gateway.port = 0;
  config.Providers = [{
    api_base_url: "http://127.0.0.1:9/v1",
    api_key: "test-provider-key",
    id: "readiness-provider",
    models: ["readiness-model"],
    name: "Readiness Provider",
    type: "openai_chat_completions"
  }];
  return config;
}

function delayedHealthyGatewayEntry() {
  return [
    'const { writeFileSync } = require("node:fs");',
    'const { createServer } = require("node:http");',
    "const delayMs = Number(process.env.LLMR_GATEWAY_READY_DELAY_MS || 0);",
    "setTimeout(() => {",
    "  const server = createServer((request, response) => {",
    "    if (request.url === '/health') {",
    "      response.writeHead(200, { 'content-type': 'application/json' });",
    "      response.end(JSON.stringify({",
    "        runtimeId: process.env.CCR_GATEWAY_RUNTIME_ID,",
    "        status: 'ok'",
    "      }));",
    "      return;",
    "    }",
    "    response.writeHead(404);",
    "    response.end();",
    "  });",
    "  server.listen(Number(process.env.PORT), process.env.HOST, () => {",
    "    writeFileSync(process.env.LLMR_GATEWAY_READY_SENTINEL, 'ready\\n');",
    "  });",
    "}, delayMs);",
    ""
  ].join("\n");
}

// The bootstrap answers a stop with process.exit, so only an exit handler can hold the port.
// The test's 800 ms outlasts the 500 ms health probe that runs before the spawn.
function slowTerminatingGatewayEntry() {
  return [
    'const { createServer } = require("node:http");',
    "const server = createServer((request, response) => {",
    "  if (request.url === '/health') {",
    "    response.writeHead(200, { 'content-type': 'application/json' });",
    "    response.end(JSON.stringify({",
    "      runtimeId: process.env.CCR_GATEWAY_RUNTIME_ID,",
    "      status: 'ok'",
    "    }));",
    "    return;",
    "  }",
    "  response.writeHead(404);",
    "  response.end();",
    "});",
    "server.listen(Number(process.env.PORT), process.env.HOST);",
    "process.on('exit', () => {",
    "  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Number(process.env.LLMR_GATEWAY_TERM_DELAY_MS));",
    "});",
    ""
  ].join("\n");
}

function foreignRuntimeGatewayEntry() {
  return [
    'const { createServer } = require("node:http");',
    "createServer((request, response) => {",
    "  if (request.url === '/health') {",
    "    response.writeHead(200, { 'content-type': 'application/json' });",
    "    response.end(JSON.stringify({ runtimeId: 'foreign-runtime', status: 'ok' }));",
    "    return;",
    "  }",
    "  response.writeHead(404);",
    "  response.end();",
    "}).listen(Number(process.env.PORT), process.env.HOST);",
    ""
  ].join("\n");
}

function restoreEnv(key, value) {
  if (value === undefined) {
    delete process.env[key];
  } else {
    process.env[key] = value;
  }
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForFile(file, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (existsSync(file)) {
      return;
    }
    await delay(10);
  }
  assert.fail(`Timed out waiting for gateway entry sentinel: ${file}`);
}

test("the gateway status carries the latest apply's failures and drops the field once there are none", () => {
  const failed = { client: "codex", enabled: true, message: "refused", ok: false, path: "/x/config.toml" };
  try {
    rememberProfileApplyFailures([failed, { client: "pi", enabled: true, message: "fine", ok: true, path: "/x/models.json" }]);
    assert.deepEqual(gatewayService.getStatus().profileApplyFailures, [failed]);
    rememberProfileApplyFailures([]);
    assert.equal(Object.hasOwn(gatewayService.getStatus(), "profileApplyFailures"), false);
  } finally {
    rememberProfileApplyFailures([]);
  }
});
