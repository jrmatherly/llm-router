import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { gatewayService } from "@llmr/core/gateway/application/gateway-service.ts";
import { stopGatewayChild } from "@llmr/core/gateway/core-runtime/supervisor.ts";

async function childRunning(t, source) {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-stop-child-"));
  const file = path.join(dir, "child.cjs");
  writeFileSync(file, source);
  const child = fork(file, [], { stdio: "ignore" });
  t.after(() => { child.kill("SIGKILL"); rmSync(dir, { force: true, recursive: true }); });
  await new Promise((resolve) => child.once("message", resolve));
  return child;
}

test("stopGatewayChild asks over IPC and resolves when the child has exited", async (t) => {
  const child = await childRunning(t, `
    process.on("message", (message) => { if (message.type === "gateway:stop" && message.protocolVersion === 1) process.exit(0); });
    process.send("ready");
  `);
  await stopGatewayChild(child, 10000);
  assert.equal(child.exitCode, 0);
});

test("stopGatewayChild kills a child that does not exit within the grace", async (t) => {
  const child = await childRunning(t, `
    process.on("message", () => undefined);
    process.on("SIGTERM", () => undefined);
    setInterval(() => undefined, 1000);
    process.send("ready");
  `);
  const warn = t.mock.method(console, "warn", () => undefined);
  await stopGatewayChild(child, 100);
  assert.notEqual(child.exitCode, 0);
  assert.equal(child.connected, false);
  assert.deepEqual(warn.mock.calls.map((call) => call.arguments.join(" ")), [`[gateway] The gateway child (pid ${child.pid}) did not exit within 100 ms of the stop, so it was killed and its open trace writes were cut.`]);
});

test("stopGatewayChild signals a child that has closed its IPC channel", async (t) => {
  const child = await childRunning(t, `
    setInterval(() => undefined, 1000);
    process.send("ready", () => process.disconnect());
  `);
  if (child.connected) await new Promise((resolve) => child.once("disconnect", resolve));
  await stopGatewayChild(child, 2000);
  assert.deepEqual({ code: child.exitCode, signal: child.signalCode }, { code: null, signal: "SIGTERM" });
});

test("stopGatewayChild resolves at once for a child that has already exited", async (t) => {
  const child = await childRunning(t, `process.send("ready", () => process.exit(3));`);
  await new Promise((resolve) => child.once("exit", resolve));
  await stopGatewayChild(child, 10000);
  assert.equal(child.exitCode, 3);
});

test("stopGatewayChild leaves a child that drains for three seconds to exit on its own", { timeout: 20000 }, async (t) => {
  const child = await childRunning(t, `
    process.on("message", (message) => { if (message.type === "gateway:stop" && message.protocolVersion === 1) setTimeout(() => process.exit(0), 3000); });
    process.send("ready");
  `);
  const warn = t.mock.method(console, "warn", () => undefined);
  await stopGatewayChild(child);
  assert.equal(child.exitCode, 0);
  assert.equal(warn.mock.calls.length, 0);
});

test("a gateway stop asks its child over IPC and returns after the child has exited", async (t) => {
  const child = await childRunning(t, `
    process.on("SIGTERM", () => undefined);
    process.on("message", (message) => { if (message.type === "gateway:stop" && message.protocolVersion === 1) setTimeout(() => process.exit(0), 300); });
    process.send("ready");
  `);
  const service = new gatewayService.constructor();
  service.child = child;
  service.status = { ...service.status, coreEndpoint: "" };
  await service.stop();
  assert.deepEqual({ code: child.exitCode, signal: child.signalCode }, { code: 0, signal: null });
});
