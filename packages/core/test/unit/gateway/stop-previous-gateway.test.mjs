import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { loadPersistedRuntimeState } from "@llmr/core/config/config-repository.ts";
import { gatewayStopKillMs } from "@llmr/core/gateway/core-runtime/stop-grace.ts";
import { removeManagedCoreGatewayMarker, stopPreviousManagedCoreGateway, writeManagedCoreGatewayMarker } from "@llmr/core/gateway/core-runtime/supervisor.ts";

async function previousRuntime(t, onTerm) {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-previous-gateway-"));
  const file = path.join(dir, "previous-gateway-runtime.cjs");
  const runtimeId = `previous-${process.pid}-${Date.now()}`;
  writeFileSync(file, `
    const http = require("node:http");
    let silent = false;
    const server = http.createServer((req, res) => {
      if (silent) return;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ runtimeId: ${JSON.stringify(runtimeId)}, status: "ok" }));
    });
    process.on("SIGTERM", () => { ${onTerm} });
    server.listen(0, "127.0.0.1", () => process.send(server.address().port));
  `);
  const child = fork(file, [], { stdio: "ignore" });
  const exit = new Promise((resolve) => child.once("exit", (code, signal) => resolve({ code, signal })));
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill("SIGCONT");
      child.kill("SIGKILL");
    }
    await removeManagedCoreGatewayMarker();
    rmSync(dir, { force: true, recursive: true });
  });
  const port = await new Promise((resolve) => child.once("message", resolve));
  await writeManagedCoreGatewayMarker(child, runtimeId);
  return {
    endpoint: `http://127.0.0.1:${port}`,
    exited: () => Promise.race([exit, new Promise((resolve) => setTimeout(() => resolve({ timedOut: true }), 15000).unref())]),
    pid: child.pid,
    port
  };
}

function binds(port) {
  return new Promise((resolve) => {
    const server = createServer();
    server.once("error", () => resolve(false));
    server.listen(port, "127.0.0.1", () => server.close(() => resolve(true)));
  });
}

test("F-GATEWAY-72 a previous runtime that keeps its port and stops answering after SIGTERM is killed", { timeout: 30000 }, async (t) => {
  const runtime = await previousRuntime(t, "silent = true;");
  const started = Date.now();
  await stopPreviousManagedCoreGateway(runtime.endpoint);
  assert.ok(Date.now() - started >= gatewayStopKillMs);
  assert.equal((await runtime.exited()).signal, "SIGKILL");
  assert.equal(await binds(runtime.port), true);
});

test("F-GATEWAY-72 a previous runtime that drains for three seconds, inside its grace, exits on its own", { timeout: 30000 }, async (t) => {
  const runtime = await previousRuntime(t, "silent = true; setTimeout(() => process.exit(0), 3000);");
  await stopPreviousManagedCoreGateway(runtime.endpoint);
  assert.equal(await binds(runtime.port), true);
  assert.deepEqual(await runtime.exited(), { code: 0, signal: null });
});

test("F-GATEWAY-72 a previous runtime already stuck before the start is named, and its marker is kept", { skip: process.platform === "win32" && "Windows has no SIGSTOP" }, async (t) => {
  const runtime = await previousRuntime(t, "");
  process.kill(runtime.pid, "SIGSTOP");
  await assert.rejects(stopPreviousManagedCoreGateway(runtime.endpoint), new RegExp(`process ${runtime.pid}\\b.*${runtime.endpoint.replace(/[.]/g, "\\.")}`));
  assert.equal((await loadPersistedRuntimeState("gateway"))?.pid, runtime.pid);
});
