import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { configRepository } from "@llmr/core/config/config-repository.ts";
import { APP_CONFIG_DB_FILE } from "@llmr/core/config/constants.ts";
import { createBetterSqliteDatabase } from "@llmr/core/storage/sqlite-native.ts";
import { readProcessIdentity } from "@llmr/core/agents/claude-apps-gateway/supervisor/process-identity.ts";
import {
  claimAppsGateway,
  readAppsGatewayOwner,
  recordAppsGatewayProcess,
  recordAppsGatewaySpawn,
  recordAppsGatewayVersionNumber,
  releaseAppsGateway
} from "@llmr/core/agents/claude-apps-gateway/supervisor/ownership.ts";

const skip = process.platform === "win32";

function startChild(t) {
  const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1e9)", "ownership-owner"], { stdio: "ignore" });
  t.after(() => {
    try {
      child.kill("SIGKILL");
    } catch {}
  });
  return child;
}

// A child's command line is its parent's until exec has run, so wait for the new one.
async function liveOwner(t) {
  const child = startChild(t);
  for (let i = 0; i < 200; i += 1) {
    const identity = readProcessIdentity(child.pid);
    if (identity?.command.includes("ownership-owner")) return { child, self: { pid: identity.pid, start: identity.start } };
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`process ${child.pid} never started`);
}

async function deadOwner(t) {
  const { child, self } = await liveOwner(t);
  child.kill("SIGKILL");
  await once(child, "exit");
  return self;
}

function me() {
  const identity = readProcessIdentity(process.pid);
  return { pid: identity.pid, start: identity.start };
}

test("updateRuntimeState writes what update answers, deletes on undefined and refuses a Promise", async () => {
  const key = `test:${randomUUID()}`;
  assert.deepEqual(await configRepository.updateRuntimeState(key, (current) => {
    assert.equal(current, undefined);
    return { n: 1 };
  }), { n: 1 });
  assert.deepEqual(await configRepository.readRuntimeState(key), { n: 1 });
  assert.deepEqual(await configRepository.updateRuntimeState(key, (current) => ({ n: current.n + 1 })), { n: 2 });
  await assert.rejects(configRepository.updateRuntimeState(key, async () => ({ n: 9 })), /synchronous/);
  assert.deepEqual(await configRepository.readRuntimeState(key), { n: 2 });
  assert.equal(await configRepository.updateRuntimeState(key, () => undefined), undefined);
  assert.equal(await configRepository.readRuntimeState(key), undefined);
});

test("a first claim owns, and a claim while that owner lives is refused and names it", { skip }, async (t) => {
  const id = randomUUID();
  const { self: other } = await liveOwner(t);
  assert.deepEqual(await claimAppsGateway(id, other), { owned: true });
  const result = await claimAppsGateway(id);
  assert.equal(result.owned, false);
  assert.deepEqual(result.by, { ownerPid: other.pid, ownerStart: other.start });
  assert.deepEqual(await readAppsGatewayOwner(id), { ownerPid: other.pid, ownerStart: other.start });
});

test("a claim by the owner itself owns again and keeps the gateway's pid and start", { skip }, async () => {
  const id = randomUUID();
  const self = me();
  assert.equal((await claimAppsGateway(id, self)).owned, true);
  await recordAppsGatewayProcess(id, 4242, "gateway start", self);
  const again = await claimAppsGateway(id, self);
  assert.equal(again.owned, true);
  const kept = { gatewayPid: 4242, gatewayStart: "gateway start", ownerPid: self.pid, ownerStart: self.start };
  assert.deepEqual(await readAppsGatewayOwner(id), kept);
  assert.deepEqual(again.previous, kept);
});

test("a claim with the live owner's pid and another start time is refused", { skip }, async () => {
  const id = randomUUID();
  const self = me();
  await claimAppsGateway(id, self);

  const result = await claimAppsGateway(id, { pid: self.pid, start: "Thu Jan  1 00:00:00 1970" });

  assert.deepEqual(result, { by: { ownerPid: self.pid, ownerStart: self.start }, owned: false });
});

test("a claim over a dead owner owns and hands back the previous marker", { skip }, async (t) => {
  const id = randomUUID();
  const dead = await deadOwner(t);
  await claimAppsGateway(id, dead);
  await recordAppsGatewayProcess(id, 4242, "gateway start", dead);
  const previous = { gatewayPid: 4242, gatewayStart: "gateway start", ownerPid: dead.pid, ownerStart: dead.start };
  const self = me();
  assert.deepEqual(await claimAppsGateway(id, self), { owned: true, previous });
  assert.deepEqual(await readAppsGatewayOwner(id), { ...previous, ownerPid: self.pid, ownerStart: self.start });
});

test("a claim over an owner pid that lives with another start time owns", { skip }, async (t) => {
  const id = randomUUID();
  const { self: live } = await liveOwner(t);
  const reused = { pid: live.pid, start: "Thu Jan  1 00:00:00 1970" };
  await claimAppsGateway(id, reused);
  const result = await claimAppsGateway(id);
  assert.equal(result.owned, true);
  assert.deepEqual(result.previous, { ownerPid: reused.pid, ownerStart: reused.start });
});

test("a claim over a row that is not JSON owns", { skip }, async (t) => {
  const id = randomUUID();
  const database = createBetterSqliteDatabase(APP_CONFIG_DB_FILE);
  t.after(() => database.close());
  await configRepository.readRuntimeState(`apps-gateway:${id}`);
  database.prepare("INSERT INTO runtime_state (key, value_json, updated_at) VALUES (?, ?, ?)").run(`apps-gateway:${id}`, "not json", new Date().toISOString());

  assert.deepEqual(await claimAppsGateway(id), { owned: true });
  assert.equal((await configRepository.readRuntimeState(`apps-gateway:${id}`)).ownerPid, process.pid);
});

test("record and release by a process that is not the owner throw and change nothing", { skip }, async (t) => {
  const id = randomUUID();
  const { self: owner } = await liveOwner(t);
  await claimAppsGateway(id, owner);
  await recordAppsGatewayProcess(id, 4242, "gateway start", owner);
  const before = await readAppsGatewayOwner(id);
  await assert.rejects(recordAppsGatewayProcess(id, 1, "other", me()), /not the owner/);
  await assert.rejects(releaseAppsGateway(id, me()), /not the owner/);
  await assert.rejects(recordAppsGatewayProcess(randomUUID(), 1, "other", me()), /not the owner/);
  assert.deepEqual(await readAppsGatewayOwner(id), before);
  await releaseAppsGateway(id, owner);
  assert.equal(await readAppsGatewayOwner(id), undefined);
});

test("a spawn's write names the version and its drain with no pid, and the process's record and a claim keep them", { skip }, async (t) => {
  const id = randomUUID();
  const dead = await deadOwner(t);
  await claimAppsGateway(id, dead);
  await recordAppsGatewayProcess(id, 4242, "gateway start", dead);

  await recordAppsGatewaySpawn(id, { drainSeconds: 40, version: 3 }, dead);
  const spawning = { drainSeconds: 40, ownerPid: dead.pid, ownerStart: dead.start, version: 3 };
  assert.deepEqual(await readAppsGatewayOwner(id), spawning);

  await recordAppsGatewayProcess(id, 4343, "next start", dead);
  const running = { ...spawning, gatewayPid: 4343, gatewayStart: "next start" };
  assert.deepEqual(await readAppsGatewayOwner(id), running);
  const self = me();
  assert.deepEqual(await claimAppsGateway(id, self), { owned: true, previous: running });
  assert.deepEqual(await readAppsGatewayOwner(id), { ...running, ownerPid: self.pid, ownerStart: self.start });
});

test("a spawn's write by a process that is not the owner, or over no row, throws and changes nothing", { skip }, async (t) => {
  const id = randomUUID();
  const { self: owner } = await liveOwner(t);
  await claimAppsGateway(id, owner);
  await recordAppsGatewayProcess(id, 4242, "gateway start", owner);
  const before = await readAppsGatewayOwner(id);
  await assert.rejects(recordAppsGatewaySpawn(id, { drainSeconds: 25, version: 2 }, me()), /not the owner/);
  assert.deepEqual(await readAppsGatewayOwner(id), before);
  const none = randomUUID();
  await assert.rejects(recordAppsGatewaySpawn(none, { drainSeconds: 25, version: 2 }, me()), /not the owner/);
  assert.equal(await readAppsGatewayOwner(none), undefined);
});

test("a marker whose version or drain is missing or not a whole number reads with neither", { skip }, async () => {
  const self = me();
  for (const extra of [{ version: 2 }, { drainSeconds: 25 }, { drainSeconds: 25, version: "2" }, { drainSeconds: 2.5, version: 2 }]) {
    const id = randomUUID();
    await configRepository.updateRuntimeState(`apps-gateway:${id}`, () => ({ ownerPid: self.pid, ownerStart: self.start, ...extra }));
    assert.deepEqual(await readAppsGatewayOwner(id), { ownerPid: self.pid, ownerStart: self.start });
  }
});

test("a version number written over a marker with no drain throws and changes nothing, and over one with a drain names the version", { skip }, async (t) => {
  const id = randomUUID();
  const dead = await deadOwner(t);
  await claimAppsGateway(id, dead);
  await recordAppsGatewayProcess(id, 4242, "gateway start", dead);
  const before = await readAppsGatewayOwner(id);

  await assert.rejects(recordAppsGatewayVersionNumber(id, 2, dead), /names no drain/);
  assert.deepEqual(await readAppsGatewayOwner(id), before);

  await recordAppsGatewaySpawn(id, { drainSeconds: 25, version: 1 }, dead);
  await recordAppsGatewayVersionNumber(id, 2, dead);
  assert.equal((await readAppsGatewayOwner(id)).version, 2);
});
