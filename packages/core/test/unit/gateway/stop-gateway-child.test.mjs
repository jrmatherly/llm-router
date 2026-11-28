import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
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
  await stopGatewayChild(child, 100);
  assert.notEqual(child.exitCode, 0);
  assert.equal(child.connected, false);
});

test("stopGatewayChild resolves at once for a child that has already exited", async (t) => {
  const child = await childRunning(t, `process.send("ready", () => process.exit(3));`);
  await new Promise((resolve) => child.once("exit", resolve));
  await stopGatewayChild(child, 10000);
  assert.equal(child.exitCode, 3);
});
