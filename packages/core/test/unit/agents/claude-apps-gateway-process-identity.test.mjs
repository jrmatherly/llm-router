import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  findGatewayProcesses,
  isGatewayProcess,
  isSameProcess,
  parseProcStatStart,
  readProcessIdentity
} from "@llmr/core/agents/claude-apps-gateway/supervisor/process-identity.ts";

const skip = process.platform === "win32";

function configFile() {
  return path.join(os.tmpdir(), `llmr process identity ${randomUUID()}`, "gateway.yaml");
}

function startChild(t, command, args) {
  const child = spawn(command, args, { stdio: "ignore" });
  t.after(() => {
    try {
      child.kill("SIGKILL");
    } catch {}
  });
  return child;
}

// A child's command line is its parent's until exec has run, so wait for the new one.
async function identityOnceExeced(pid, word) {
  for (let i = 0; i < 200; i += 1) {
    const identity = readProcessIdentity(pid);
    if (identity?.command.includes(word)) return identity;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`process ${pid} never showed ${word}`);
}

function startFakeGateway(t, file) {
  return startChild(t, process.execPath, ["-e", "setInterval(() => {}, 1e9)", "gateway", "--config", file]);
}

test("this process's identity is read, and a start read through ps is the UTC time the process started", { skip }, () => {
  const first = readProcessIdentity(process.pid);
  assert.ok(first);
  assert.equal(first.pid, process.pid);
  assert.ok(first.start.length > 0);
  assert.ok(first.command.length > 0);
  assert.equal(readProcessIdentity(process.pid)?.start, first.start);
  assert.ok(isSameProcess(process.pid, first.start));
  if (process.platform === "linux") return;

  // Read in the machine's own zone, the start would be hours off on any machine whose zone is not UTC.
  const startedAt = Date.now() - process.uptime() * 1000;
  const read = Date.parse(`${first.start} UTC`);
  assert.ok(Math.abs(read - startedAt) < 5_000, `ps read ${first.start}, the process started at ${new Date(startedAt).toISOString()}`);
});

test("findGatewayProcesses finds the child started on its file and not one started on another", { skip }, async (t) => {
  const file = configFile();
  const other = configFile();
  const mine = startFakeGateway(t, file);
  const theirs = startFakeGateway(t, other);
  const longer = startFakeGateway(t, `${file}.bak`);
  const identity = await identityOnceExeced(mine.pid, "gateway");
  await identityOnceExeced(theirs.pid, "gateway");
  await identityOnceExeced(longer.pid, "gateway");

  assert.deepEqual(findGatewayProcesses(file), [{ pid: mine.pid, start: identity.start }]);
  assert.ok(isGatewayProcess(mine.pid, identity.start, file));
  assert.ok(!isGatewayProcess(mine.pid, identity.start, other));
  assert.ok(!findGatewayProcesses(`${file}.old`).length);
});

test("a gateway whose config path holds a non-ASCII character is found", { skip }, async (t) => {
  const file = path.join(os.tmpdir(), `llmr café ${randomUUID()}`, "gateway.yaml");
  const child = startFakeGateway(t, file);
  const identity = await identityOnceExeced(child.pid, "gateway");

  assert.deepEqual(findGatewayProcesses(file), [{ pid: child.pid, start: identity.start }]);
  assert.ok(isGatewayProcess(child.pid, identity.start, file));
});

test("a child that has exited answers undefined", { skip }, async (t) => {
  const file = configFile();
  const child = startFakeGateway(t, file);
  const identity = await identityOnceExeced(child.pid, "gateway");
  child.kill("SIGKILL");
  await once(child, "exit");
  assert.equal(readProcessIdentity(child.pid), undefined);
  assert.ok(!isSameProcess(child.pid, identity.start));
  assert.ok(!isGatewayProcess(child.pid, identity.start, file));
  assert.deepEqual(findGatewayProcesses(file), []);
});

test("a live child with another start string is not the same process", { skip }, async (t) => {
  const file = configFile();
  const child = startFakeGateway(t, file);
  const identity = await identityOnceExeced(child.pid, "gateway");
  assert.ok(isSameProcess(child.pid, identity.start));
  assert.ok(!isSameProcess(child.pid, `${identity.start}0`));
  assert.ok(!isGatewayProcess(child.pid, `${identity.start}0`, file));
});

test("a live sleep is not a gateway process", { skip }, async (t) => {
  const sleep = startChild(t, "sleep", ["30"]);
  const identity = await identityOnceExeced(sleep.pid, "sleep");
  assert.ok(isSameProcess(sleep.pid, identity.start));
  assert.ok(!isGatewayProcess(sleep.pid, identity.start, configFile()));
});

test("the /proc stat parser reads field 22 past a command name with spaces and a closing bracket", () => {
  const stat = "4242 (my ) (odd) name) S 1 4242 4242 0 -1 4194560 120 0 0 0 3 1 0 0 20 0 1 0 98765432 12345678 900 18446744073709551615 1 1 0 0 0 0 0 4096 0 0 0 17 3 0 0 0 0 0\n";
  assert.equal(parseProcStatStart(stat), "98765432");
  assert.equal(parseProcStatStart("4242 (cut"), undefined);
  assert.equal(parseProcStatStart("4242 (short) S 1 2"), undefined);
});
