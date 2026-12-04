import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";
import test from "node:test";
import { writeFakeAppsGateway } from "../../support/fake-apps-gateway.mjs";
import { reserveLoopbackPort } from "../../support/loopback-listener.mjs";
import { testTempRoot } from "../../support/test-temp-dir.mjs";

const skip = process.platform === "win32";
// The home's path holds a non-ASCII character, so every start and stop here reads a command line that holds one. The
// modules that read the home are imported once it is set, because a bundled file is given a home of its own at load.
const home = mkdtempSync(path.join(testTempRoot, "apps-gateway-supervisor-café-"));
Object.assign(process.env, {
  HOME: home,
  LLMR_INTERNAL_APP_DATA_DIR: path.join(home, "app-data"),
  LLMR_INTERNAL_HOME_DIR: home,
  LLMR_INTERNAL_USER_DATA_DIR: path.join(home, "user-data"),
  USERPROFILE: home
});
let APP_CONFIG_DB_FILE;
let appsGatewayEnv;
let appsGatewayFiles;
let appsGatewayLogCapBytes;
let appsGatewaySecretRef;
let appsGatewayStopWaitMs;
let appsGatewayStateDir;
let claimAppsGateway;
let createAppsGatewaySupervisor;
let createBetterSqliteDatabase;
let defaultAppsGatewayTimings;
let deletePersistedSecret;
let findGatewayProcesses;
let isSameProcess;
let readAppsGatewayEvents;
let readAppsGatewayOwner;
let readAppsGatewaySecrets;
let readProcessIdentity;
let recordAppsGatewayProcess;
let recordAppsGatewaySpawn;
let releaseAppsGateway;
let renderAppsGatewayConfig;
let replacePersistedSecret;
let spawnAppsGateway;
let waitForAppsGatewayReady;
let writeAppsGatewayVersion;

test.before(async () => {
  ({ renderAppsGatewayConfig } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/document.ts"));
  ({ appsGatewayEnv, appsGatewayFiles, appsGatewayLogCapBytes, spawnAppsGateway } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/gateway-process.ts"));
  ({ claimAppsGateway, readAppsGatewayOwner, recordAppsGatewayProcess, recordAppsGatewaySpawn, releaseAppsGateway } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/ownership.ts"));
  ({ findGatewayProcesses, isSameProcess, readProcessIdentity } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/process-identity.ts"));
  ({ appsGatewayStopWaitMs, createAppsGatewaySupervisor, defaultAppsGatewayTimings, readAppsGatewaySecrets, waitForAppsGatewayReady } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/supervisor.ts"));
  ({ appsGatewaySecretRef, readAppsGatewayEvents, writeAppsGatewayVersion } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/versions.ts"));
  ({ appsGatewayStateDir } = await import("@llmr/core/config/config.ts"));
  ({ deletePersistedSecret, replacePersistedSecret } = await import("@llmr/core/config/config-repository.ts"));
  ({ APP_CONFIG_DB_FILE } = await import("@llmr/core/config/constants.ts"));
  ({ createBetterSqliteDatabase } = await import("@llmr/core/storage/sqlite-native.ts"));
  assert.ok(path.resolve(APP_CONFIG_DB_FILE).startsWith(home), "the config database lives in this file's home");
  assert.ok(appsGatewayStateDir(randomUUID()).includes("é"));
});
const timings = { adoptedPollMs: 50, backoffBaseMs: 50, pollMs: 20, readinessLimitMs: 10_000, stopLimitMs: 5_000 };
const fakeBinary = skip ? "" : writeFakeAppsGateway(path.join(testTempRoot, `apps-gateway-supervisor-${randomUUID()}`));
// An owner pid with a start time no process has, so a claim over it takes the row.
const deadOwner = { pid: process.pid, start: "Thu Jan  1 00:00:00 1970" };

async function waitFor(read, what) {
  for (let i = 0; i < 250; i += 1) {
    const value = await read();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`timed out waiting for ${what}`);
}

async function ownedGateway(t, { fields, forwarderKeyId, listen, upstream } = {}) {
  const id = randomUUID();
  const port = await reserveLoopbackPort();
  const gateway = {
    binaryPath: fakeBinary,
    id,
    mode: "owned",
    name: "Test",
    stateDir: appsGatewayStateDir(id),
    url: `http://127.0.0.1:${port}`,
    ...(forwarderKeyId ? { forwarderKeyId } : {})
  };
  const refs = ["oidc-client-secret", "jwt-secret", "postgres-url", "upstream-api-key"].map((name) => appsGatewaySecretRef(id, name));
  for (const ref of refs) await replacePersistedSecret(ref, `value-of-${ref}`);
  const document = {
    adminGroups: ["admins"],
    autoIncludeBuiltinModels: true,
    drainSeconds: 25,
    extra: {},
    listen: { host: "127.0.0.1", port, ...listen },
    oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr", clientSecretRef: refs[0], issuer: "https://idp.example.com" },
    session: { jwtSecretRefs: [refs[1]], ttlHours: 8 },
    store: { postgresUrlRef: refs[2] },
    upstream: upstream ?? { apiKeyRef: refs[3], kind: "anthropic" },
    ...fields
  };
  await writeAppsGatewayVersion(id, document);
  const configFile = path.join(gateway.stateDir, "gateway.yaml");
  t.after(() => {
    for (const { pid } of findGatewayProcesses(configFile)) {
      try {
        process.kill(pid, "SIGKILL");
      } catch {}
    }
  });
  return { configFile, document, gateway, port };
}

// A gateway left by an LLM Router that is gone: started from the same config file, not by the supervisor under test.
async function startOrphan(t, { configFile, document, gateway, port }) {
  mkdirSync(gateway.stateDir, { recursive: true });
  writeFileSync(configFile, renderAppsGatewayConfig(document, {}).yaml);
  const files = appsGatewayFiles(gateway.stateDir);
  const child = spawnAppsGateway(fakeBinary, files, appsGatewayEnv(files, {}, process.env, { loopback: false }));
  child.unref();
  t.after(() => {
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {}
  });
  const identity = await waitFor(() => findGatewayProcesses(configFile)[0], "the orphan's command line");
  await waitFor(() => fetch(`http://127.0.0.1:${port}/readyz`).then((response) => response.ok, () => false), "the orphan to be ready");
  return identity;
}

// The marker an owner leaves for a process it started: the version and its drain, then the pid. No version leaves the
// marker of a build before versions.
async function markProcess(gatewayId, process, version, owner = deadOwner) {
  await claimAppsGateway(gatewayId, owner);
  if (version !== undefined) await recordAppsGatewaySpawn(gatewayId, { drainSeconds: 25, version }, owner);
  await recordAppsGatewayProcess(gatewayId, process.pid, process.start, owner);
}

function signals(stateDir) {
  const file = path.join(stateDir, "fake-signals");
  return existsSync(file) ? readFileSync(file, "utf8") : "";
}

function gatewayPids(configFile) {
  return findGatewayProcesses(configFile).map(({ pid }) => pid);
}

// The stop also ends a restart a test left pending, so no fake gateway outlives the file.
function supervise(t, gateway, overrides = {}) {
  const supervisor = createAppsGatewaySupervisor(gateway, { timings: { ...timings, ...overrides } });
  t.after(() => supervisor.stop());
  return supervisor;
}

// The time of each launch of the fake, from the "started" line it writes first.
function launches(stateDir) {
  const log = path.join(stateDir, "gateway.log");
  if (!existsSync(log)) return [];
  return readFileSync(log, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)).filter(({ msg }) => msg === "started").map(({ at }) => at);
}

function setMode(gateway, mode) {
  mkdirSync(gateway.stateDir, { recursive: true });
  writeFileSync(path.join(gateway.stateDir, mode), "");
}

async function liveSleep(t) {
  const sleep = spawn("/bin/sleep", ["60"], { stdio: "ignore" });
  t.after(() => sleep.kill("SIGKILL"));
  const identity = await waitFor(() => {
    const read = readProcessIdentity(sleep.pid);
    return read?.command.includes("sleep") ? read : undefined;
  }, "the sleep's command line");
  return { identity, sleep };
}

// Each wait the supervisor announced, read as it sits in crashed with a next start, until `count` are seen.
async function announcedWaits(supervisor, count) {
  const waits = new Map();
  await waitFor(async () => {
    const snapshot = await supervisor.snapshot();
    if (snapshot.state === "crashed" && snapshot.nextStartAt !== undefined) waits.set(snapshot.nextStartAt, snapshot.nextStartAt - snapshot.since);
    return waits.size >= count;
  }, `${count} announced waits`);
  return [...waits.values()];
}

async function runningAgain(supervisor, oldPid) {
  return waitFor(async () => {
    const snapshot = await supervisor.snapshot();
    return snapshot.state === "running" && snapshot.pid !== oldPid ? snapshot : undefined;
  }, "a running gateway with a new pid");
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("a start reaches running, records the pid, and writes the last good file", { skip }, async (t) => {
  const { configFile, gateway, port } = await ownedGateway(t);
  const supervisor = supervise(t, gateway);

  await supervisor.start();

  const snapshot = await supervisor.snapshot();
  assert.equal(snapshot.state, "running");
  assert.deepEqual(gatewayPids(configFile), [snapshot.pid]);
  assert.equal((await fetch(`http://127.0.0.1:${port}/readyz`)).status, 200);
  const owner = await readAppsGatewayOwner(gateway.id);
  assert.equal(owner.ownerPid, process.pid);
  assert.equal(owner.gatewayPid, snapshot.pid);
  assert.equal(readFileSync(path.join(gateway.stateDir, "gateway.last-good.yaml"), "utf8"), readFileSync(configFile, "utf8"));
  assert.equal(statSync(configFile).mode & 0o777, 0o600);
  assert.ok(!readFileSync(configFile, "utf8").includes("value-of-"));

  await supervisor.stop();
  assert.deepEqual(gatewayPids(configFile), []);
  assert.equal(await readAppsGatewayOwner(gateway.id), undefined);
  const stopped = await supervisor.snapshot();
  assert.equal(stopped.state, "stopped");
  assert.equal(stopped.lastExit, undefined);
});

test("a supervisor started over a live orphan its marker names with the active version adopts it: one process, the same pid", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const orphan = await startOrphan(t, owned);
  await markProcess(owned.gateway.id, orphan, 1);
  const supervisor = supervise(t, owned.gateway);

  await supervisor.start();

  assert.equal((await supervisor.snapshot()).state, "running");
  assert.equal((await supervisor.snapshot()).pid, orphan.pid);
  assert.deepEqual(gatewayPids(owned.configFile), [orphan.pid]);
  assert.equal((await readAppsGatewayOwner(owned.gateway.id)).ownerPid, process.pid);
  assert.equal((await readAppsGatewayEvents(owned.gateway.id, 1))[0].action, "adopt");
});

for (const [named, version] of [["with another version", 2], ["with no version", undefined], ["not at all", null]]) {
  test(`a start over a process the marker names ${named} ends it and starts the active version`, { skip }, async (t) => {
    const owned = await ownedGateway(t);
    const orphan = await startOrphan(t, owned);
    if (version !== null) await markProcess(owned.gateway.id, orphan, version);
    const supervisor = supervise(t, owned.gateway);

    const { pid, state } = await supervisor.start();

    assert.equal(state, "running");
    assert.notEqual(pid, orphan.pid);
    assert.ok(!isSameProcess(orphan.pid, orphan.start));
    assert.deepEqual(gatewayPids(owned.configFile), [pid]);
    const owner = await readAppsGatewayOwner(owned.gateway.id);
    assert.deepEqual({ gatewayPid: owner.gatewayPid, version: owner.version }, { gatewayPid: pid, version: 1 });
    assert.equal((await readAppsGatewayEvents(owned.gateway.id, 1))[0].action, "start");
  });
}

test("a row naming a live sleep starts a new gateway, and the sleep is still alive after stop()", { skip }, async (t) => {
  const { configFile, gateway } = await ownedGateway(t);
  const { identity, sleep } = await liveSleep(t);
  await claimAppsGateway(gateway.id, deadOwner);
  await recordAppsGatewayProcess(gateway.id, sleep.pid, identity.start, deadOwner);
  const supervisor = supervise(t, gateway);

  await supervisor.start();
  const { pid } = await supervisor.snapshot();
  assert.notEqual(pid, sleep.pid);
  assert.deepEqual(gatewayPids(configFile), [pid]);

  await supervisor.stop();
  assert.deepEqual(gatewayPids(configFile), []);
  assert.ok(isSameProcess(sleep.pid, identity.start));
});

test("stop({ leaveRunning: true }) leaves the process and the row", { skip }, async (t) => {
  const { configFile, gateway } = await ownedGateway(t);
  const supervisor = supervise(t, gateway);
  await supervisor.start();
  const { pid } = await supervisor.snapshot();

  await supervisor.stop({ leaveRunning: true });

  assert.deepEqual(gatewayPids(configFile), [pid]);
  const owner = await readAppsGatewayOwner(gateway.id);
  assert.equal(owner.ownerPid, process.pid);
  assert.equal(owner.gatewayPid, pid);
});

test("a gateway that ignores SIGTERM is gone after the stop limit", { skip }, async (t) => {
  const { configFile, gateway } = await ownedGateway(t);
  mkdirSync(gateway.stateDir, { recursive: true });
  writeFileSync(path.join(gateway.stateDir, "fake-ignores-sigterm"), "");
  const supervisor = supervise(t, gateway, { stopLimitMs: 300 });
  await supervisor.start();

  const started = Date.now();
  await supervisor.stop();

  assert.ok(Date.now() - started >= 300, `stopped after ${Date.now() - started} ms`);
  assert.deepEqual(gatewayPids(configFile), []);
  assert.match(readFileSync(path.join(gateway.stateDir, "gateway.log"), "utf8"), /ignored SIGTERM/);
  assert.equal(await readAppsGatewayOwner(gateway.id), undefined);
});

test("a stop() called while start() is in flight leaves no process", { skip }, async (t) => {
  const { configFile, gateway } = await ownedGateway(t);
  const supervisor = supervise(t, gateway);

  const starting = supervisor.start();
  await supervisor.stop();
  await starting;

  assert.deepEqual(gatewayPids(configFile), []);
  assert.equal((await supervisor.snapshot()).state, "stopped");
  assert.equal(await readAppsGatewayOwner(gateway.id), undefined);
});

test("a port another server holds ends in crashed, nothing is spawned, and the event names the version the start read", { skip }, async (t) => {
  const { configFile, gateway, port } = await ownedGateway(t);
  const server = createServer();
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  t.after(() => server.close());
  const supervisor = supervise(t, gateway);

  await supervisor.start();

  const snapshot = await supervisor.snapshot();
  assert.equal(snapshot.state, "crashed");
  assert.equal(snapshot.nextStartAt, undefined);
  assert.deepEqual(gatewayPids(configFile), []);
  assert.equal(existsSync(path.join(gateway.stateDir, "gateway.log")), false);
  const [refused] = await readAppsGatewayEvents(gateway.id, 1);
  assert.match(refused.outcome, /port .*in use/i);
  assert.equal(refused.version, 1);
  // A refusal before the spawn is not tried again: several backoff periods later there is still one try.
  await pause(10 * timings.backoffBaseMs);
  assert.equal((await readAppsGatewayEvents(gateway.id, 10)).length, 1);
  assert.equal((await supervisor.snapshot()).nextStartAt, undefined);
});

for (const ignoresSigterm of [false, true]) {
  test(`a start() called while stop() runs begins once the stop has finished and ends running${ignoresSigterm ? ", with a gateway that ignores SIGTERM" : ""}`, { skip }, async (t) => {
    const { configFile, gateway } = await ownedGateway(t);
    if (ignoresSigterm) setMode(gateway, "fake-ignores-sigterm");
    const supervisor = supervise(t, gateway, { stopLimitMs: 300 });
    await supervisor.start();
    const { pid } = await supervisor.snapshot();

    const stopping = supervisor.stop();
    await pause(5);
    await Promise.all([stopping, supervisor.start()]);

    const snapshot = await supervisor.snapshot();
    assert.equal(snapshot.state, "running");
    assert.notEqual(snapshot.pid, pid);
    assert.deepEqual(gatewayPids(configFile), [snapshot.pid]);
    const owner = await readAppsGatewayOwner(gateway.id);
    assert.equal(owner.ownerPid, process.pid);
    assert.equal(owner.gatewayPid, snapshot.pid);
  });
}

test("a start() called in the same tick as stop() runs after it and ends running", { skip }, async (t) => {
  const { configFile, gateway } = await ownedGateway(t);
  const supervisor = supervise(t, gateway);
  await supervisor.start();
  const { pid } = await supervisor.snapshot();

  await Promise.all([supervisor.stop(), supervisor.start()]);

  const snapshot = await supervisor.snapshot();
  assert.equal(snapshot.state, "running");
  assert.notEqual(snapshot.pid, pid);
  assert.deepEqual(gatewayPids(configFile), [snapshot.pid]);
  assert.equal((await readAppsGatewayOwner(gateway.id)).gatewayPid, snapshot.pid);
});

test("an unexpected error in a restart is recorded and tried again after the backoff, and the gateway runs again once it clears", { skip }, async (t) => {
  const { configFile, gateway } = await ownedGateway(t);
  const supervisor = supervise(t, gateway);
  await supervisor.start();
  const { pid } = await supervisor.snapshot();
  const database = createBetterSqliteDatabase(APP_CONFIG_DB_FILE);
  t.after(() => database.close());
  const setHash = database.prepare("UPDATE apps_gateway_versions SET sha256 = ? WHERE gateway_id = ?");
  const { sha256 } = database.prepare("SELECT sha256 FROM apps_gateway_versions WHERE gateway_id = ?").get(gateway.id);
  setHash.run("0".repeat(64), gateway.id);

  process.kill(pid, "SIGKILL");
  await waitFor(async () => (await readAppsGatewayEvents(gateway.id, 10)).filter(({ action }) => action === "restart").length >= 2, "two failed restarts");

  const snapshot = await supervisor.snapshot();
  assert.equal(snapshot.state, "crashed");
  assert.ok(snapshot.nextStartAt > snapshot.since);
  assert.deepEqual(gatewayPids(configFile), []);
  const [failed] = await readAppsGatewayEvents(gateway.id, 1);
  assert.deepEqual(failed.actor, { kind: "supervisor" });
  assert.match(failed.outcome, /does not match its hash/);

  setHash.run(sha256, gateway.id);
  const again = await runningAgain(supervisor, pid);
  assert.deepEqual(gatewayPids(configFile), [again.pid]);
  assert.match((await readAppsGatewayEvents(gateway.id, 1))[0].outcome, new RegExp(`Running, pid ${again.pid}`));
});

test("a caller's start that fails with a fault rejects and records the fault as its event", { skip }, async (t) => {
  const { configFile, gateway } = await ownedGateway(t);
  const supervisor = supervise(t, gateway);
  const database = createBetterSqliteDatabase(APP_CONFIG_DB_FILE);
  t.after(() => database.close());
  database.prepare("UPDATE apps_gateway_versions SET sha256 = ? WHERE gateway_id = ?").run("0".repeat(64), gateway.id);

  await assert.rejects(supervisor.start({ kind: "operator" }), /does not match its hash/);

  assert.equal((await supervisor.snapshot()).state, "crashed");
  assert.deepEqual(gatewayPids(configFile), []);
  const [failed] = await readAppsGatewayEvents(gateway.id, 1);
  assert.deepEqual({ action: failed.action, actor: failed.actor }, { action: "start", actor: { kind: "operator" } });
  assert.match(failed.outcome, /does not match its hash/);
  assert.equal(failed.version, undefined, "the start read no version");
});

test("a refused supervisor's stop({ leaveRunning: true }) records nothing and stays owned-elsewhere", { skip }, async (t) => {
  const { gateway } = await ownedGateway(t);
  const { identity, sleep } = await liveSleep(t);
  await claimAppsGateway(gateway.id, { pid: sleep.pid, start: identity.start });
  const supervisor = supervise(t, gateway);
  await supervisor.start();
  const before = await readAppsGatewayEvents(gateway.id, 10);

  await supervisor.stop({ leaveRunning: true });

  assert.deepEqual(await readAppsGatewayEvents(gateway.id, 10), before);
  assert.deepEqual(await supervisor.snapshot(), { ownerPid: sleep.pid, state: "owned-elsewhere" });
  assert.equal((await readAppsGatewayOwner(gateway.id)).ownerPid, sleep.pid);
});

test("a held gateway that became another program, with the same pid and start time, gets no signal from stop()", { skip }, async (t) => {
  const { gateway, port } = await ownedGateway(t);
  const supervisor = supervise(t, gateway);
  await supervisor.start();
  const { pid } = await supervisor.snapshot();
  const { start } = readProcessIdentity(pid);
  t.after(() => {
    try {
      process.kill(pid, "SIGKILL");
    } catch {}
  });

  await fetch(`http://127.0.0.1:${port}/become-sleep`).then((response) => response.text());
  await waitFor(() => readProcessIdentity(pid)?.command.startsWith("sleep"), "the gateway to become a sleep");
  assert.equal(readProcessIdentity(pid).start, start);

  await supervisor.stop();

  await pause(100);
  assert.ok(isSameProcess(pid, start));
});

test("two start() calls spawn once", { skip }, async (t) => {
  const { configFile, gateway } = await ownedGateway(t);
  const supervisor = supervise(t, gateway);

  await Promise.all([supervisor.start(), supervisor.start()]);
  await supervisor.start();

  assert.equal(gatewayPids(configFile).length, 1);
  assert.equal((await readAppsGatewayEvents(gateway.id, 10)).length, 1);
});

test("a start with the forwarding key gone spawns nothing", { skip }, async (t) => {
  const { configFile, gateway } = await ownedGateway(t, { forwarderKeyId: randomUUID(), upstream: { kind: "llmr" } });
  const supervisor = supervise(t, gateway);

  await supervisor.start();

  assert.equal((await supervisor.snapshot()).state, "crashed");
  assert.deepEqual(gatewayPids(configFile), []);
  assert.equal(existsSync(path.join(gateway.stateDir, "gateway.log")), false);
  assert.equal((await readAppsGatewayEvents(gateway.id, 1))[0].outcome, "The API key this gateway forwards with was deleted.");
});

test("stop() by a supervisor that never started the gateway, over a row with no pid and a live gateway, ends that gateway", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  await startOrphan(t, owned);
  await claimAppsGateway(owned.gateway.id);
  assert.equal((await readAppsGatewayOwner(owned.gateway.id)).gatewayPid, undefined);

  await supervise(t, owned.gateway).stop();

  assert.deepEqual(gatewayPids(owned.configFile), []);
  assert.equal(await readAppsGatewayOwner(owned.gateway.id), undefined);
});

test("each start, stop and adoption leaves its event with the actor it was given", { skip }, async (t) => {
  const { configFile, gateway } = await ownedGateway(t);
  const person = { email: "a@example.com", kind: "person", sub: "s-1" };
  const first = supervise(t, gateway);
  await first.start({ kind: "operator" });
  await first.stop({ actor: person, leaveRunning: true });
  const second = supervise(t, gateway);
  await second.start();
  await second.stop({ actor: { kind: "operator" } });

  assert.deepEqual(gatewayPids(configFile), []);
  const events = await readAppsGatewayEvents(gateway.id, 10);
  assert.deepEqual(events.map(({ action, actor }) => ({ action, actor })), [
    { action: "stop", actor: { kind: "operator" } },
    { action: "adopt", actor: { kind: "supervisor" } },
    { action: "stop", actor: person },
    { action: "start", actor: { kind: "operator" } }
  ]);
  assert.equal(events.at(-1).version, 1);
  for (const event of events) assert.ok(event.outcome.length > 0);
});

test("a killed gateway is back, restarts is 1, the wait was at least the backoff, and the restart is the supervisor's event", { skip }, async (t) => {
  const { configFile, gateway } = await ownedGateway(t);
  const supervisor = supervise(t, gateway, { backoffBaseMs: 150 });
  await supervisor.start({ kind: "operator" });
  const { pid } = await supervisor.snapshot();

  const killedAt = Date.now();
  process.kill(pid, "SIGKILL");
  const again = await runningAgain(supervisor, pid);

  assert.equal(again.restarts, 1);
  assert.deepEqual(gatewayPids(configFile), [again.pid]);
  const [first, second] = launches(gateway.stateDir);
  assert.ok(first < killedAt);
  assert.ok(second - killedAt >= 150, `relaunched ${second - killedAt} ms after the kill`);
  const events = await readAppsGatewayEvents(gateway.id, 10);
  assert.deepEqual(events.map(({ action, actor }) => ({ action, actor })), [
    { action: "restart", actor: { kind: "supervisor" } },
    { action: "start", actor: { kind: "operator" } }
  ]);
  assert.match(events[0].outcome, new RegExp(`pid ${again.pid}`));
});

test("a gateway that exits at once goes crashed between tries, the waits grow, and a stop() during a wait leaves no process", { skip }, async (t) => {
  const { configFile, gateway } = await ownedGateway(t);
  setMode(gateway, "fake-exits-at-once");
  const supervisor = supervise(t, gateway, { backoffBaseMs: 200 });

  await supervisor.start();
  const waits = await announcedWaits(supervisor, 3);

  assert.deepEqual(waits, [200, 400, 800]);
  const times = launches(gateway.stateDir);
  for (let i = 1; i < times.length; i += 1) assert.ok(times[i] - times[i - 1] >= waits[i - 1], `launch ${i} came ${times[i] - times[i - 1]} ms after the one before`);
  const snapshot = await supervisor.snapshot();
  assert.equal(snapshot.state, "crashed");
  assert.ok(snapshot.restarts >= 2);
  assert.deepEqual(snapshot.lastExit, { code: 1, signal: null });

  await supervisor.stop();
  const launched = launches(gateway.stateDir).length;
  await pause(400);
  assert.equal(launches(gateway.stateDir).length, launched);
  assert.deepEqual(gatewayPids(configFile), []);
  assert.equal((await supervisor.snapshot()).state, "stopped");
  assert.equal(await readAppsGatewayOwner(gateway.id), undefined);
  for (const event of (await readAppsGatewayEvents(gateway.id, 10)).filter(({ action }) => action === "restart")) {
    assert.deepEqual(event.actor, { kind: "supervisor" });
  }
});

test("the wait goes back to the base once a gateway stayed up for the reset time", { skip }, async (t) => {
  const { gateway } = await ownedGateway(t);
  const supervisor = supervise(t, gateway, { backoffBaseMs: 200, backoffResetMs: 400 });
  await supervisor.start();
  const waits = [];
  let { pid } = await supervisor.snapshot();
  for (const upMs of [0, 0, 450]) {
    await pause(upMs);
    process.kill(pid, "SIGKILL");
    waits.push(...(await announcedWaits(supervisor, 1)));
    ({ pid } = await runningAgain(supervisor, pid));
  }

  assert.deepEqual(waits, [200, 400, 200]);
});

test("no announced wait is longer than the backoff cap", { skip }, async (t) => {
  const { gateway } = await ownedGateway(t);
  setMode(gateway, "fake-exits-at-once");
  const supervisor = supervise(t, gateway, { backoffBaseMs: 200, backoffMaxMs: 300 });

  await supervisor.start();

  assert.deepEqual(await announcedWaits(supervisor, 3), [200, 300, 300]);
});

test("a stop() sets the backoff back to the base", { skip }, async (t) => {
  const { gateway } = await ownedGateway(t);
  setMode(gateway, "fake-exits-at-once");
  const supervisor = supervise(t, gateway, { backoffBaseMs: 200 });
  await supervisor.start();
  assert.deepEqual(await announcedWaits(supervisor, 2), [200, 400]);

  await supervisor.stop();
  await supervisor.start();

  assert.deepEqual(await announcedWaits(supervisor, 1), [200]);
});

test("a start() during the wait before a restart takes the restart's place", { skip }, async (t) => {
  const { gateway } = await ownedGateway(t);
  const supervisor = supervise(t, gateway, { backoffBaseMs: 300 });
  await supervisor.start();
  const { pid } = await supervisor.snapshot();
  process.kill(pid, "SIGKILL");
  await waitFor(async () => (await supervisor.snapshot()).state === "crashed", "crashed");

  await supervisor.start();
  const running = await supervisor.snapshot();
  await pause(400);

  assert.equal(running.state, "running");
  assert.equal((await supervisor.snapshot()).pid, running.pid);
  // The count reaches a snapshot only with the next change of state.
  await supervisor.stop();
  assert.equal((await supervisor.snapshot()).restarts, 0);
});

test("a running or stopped snapshot carries no exit of an earlier process", { skip }, async (t) => {
  const { gateway } = await ownedGateway(t);
  const supervisor = supervise(t, gateway, { backoffBaseMs: 200 });
  await supervisor.start();
  const { pid } = await supervisor.snapshot();

  process.kill(pid, "SIGKILL");
  const crashed = await waitFor(async () => {
    const snapshot = await supervisor.snapshot();
    return snapshot.state === "crashed" ? snapshot : undefined;
  }, "crashed");
  assert.deepEqual(crashed.lastExit, { code: null, signal: "SIGKILL" });
  const again = await runningAgain(supervisor, pid);
  assert.equal(again.lastExit, undefined);

  process.kill(again.pid, "SIGKILL");
  await waitFor(async () => (await supervisor.snapshot()).lastExit !== undefined, "the second exit");
  await supervisor.stop();
  const stopped = await supervisor.snapshot();
  assert.equal(stopped.state, "stopped");
  assert.equal(stopped.lastExit, undefined);
});

test("start(), stop() and start() called in one tick end running", { skip }, async (t) => {
  const { configFile, gateway } = await ownedGateway(t);
  const supervisor = supervise(t, gateway);

  await Promise.all([supervisor.start(), supervisor.stop(), supervisor.start()]);

  const snapshot = await supervisor.snapshot();
  assert.equal(snapshot.state, "running");
  assert.deepEqual(gatewayPids(configFile), [snapshot.pid]);
});

test("a gateway that exits right after it answered the last readiness path is not left running", { skip }, async (t) => {
  const { configFile, gateway } = await ownedGateway(t);
  setMode(gateway, "fake-exits-after-ready");
  const supervisor = supervise(t, gateway, { backoffBaseMs: 60_000 });

  await supervisor.start();

  assert.equal((await supervisor.snapshot()).state, "crashed");
  assert.match((await readAppsGatewayEvents(gateway.id, 1))[0].outcome, /exited with code 3/);
  assert.deepEqual(gatewayPids(configFile), []);
});

test("two processes on one config file refuse a start that names both, and neither is signalled", { skip }, async (t) => {
  const { configFile, gateway } = await ownedGateway(t);
  const twins = [0, 1].map(() => {
    const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1e9)", "gateway", "--config", configFile], { stdio: "ignore" });
    t.after(() => child.kill("SIGKILL"));
    return child;
  });
  const found = await waitFor(() => {
    const live = findGatewayProcesses(configFile);
    return live.length === 2 ? live : undefined;
  }, "both processes");
  const supervisor = supervise(t, gateway);

  await supervisor.start();

  assert.equal((await supervisor.snapshot()).state, "crashed");
  const { outcome } = (await readAppsGatewayEvents(gateway.id, 1))[0];
  assert.match(outcome, /^2 gateway processes run this config file/);
  for (const { pid } of twins) assert.match(outcome, new RegExp(`\\b${pid}\\b`));
  for (const { pid, start } of found) assert.ok(isSameProcess(pid, start));
});

test("a gateway that listens and never answers ready ends crashed with no process left, and is tried again after the backoff", { skip }, async (t) => {
  const { configFile, gateway } = await ownedGateway(t);
  setMode(gateway, "fake-never-ready");
  // Long enough for the fake to listen on a loaded runner: at 300 ms an Intel Mac job timed out on /healthz, before /readyz was asked.
  const supervisor = supervise(t, gateway, { backoffBaseMs: 100, readinessLimitMs: 2000 });

  const startedAt = Date.now();
  await supervisor.start();

  const snapshot = await supervisor.snapshot();
  assert.equal(snapshot.state, "crashed");
  assert.ok(snapshot.since - startedAt >= 2000, `crashed ${snapshot.since - startedAt} ms after the start`);
  assert.equal(snapshot.nextStartAt - snapshot.since, 100);
  assert.deepEqual(gatewayPids(configFile), []);
  assert.match((await readAppsGatewayEvents(gateway.id, 1))[0].outcome, /\/readyz/);
  await waitFor(() => launches(gateway.stateDir).length >= 2, "a second try");
  const [, second] = launches(gateway.stateDir);
  assert.ok(second >= snapshot.nextStartAt, `relaunched ${snapshot.nextStartAt - second} ms before the wait was over`);
});

test("a stop() while a failing start is in flight leaves no process and no later try", { skip }, async (t) => {
  const { configFile, gateway } = await ownedGateway(t);
  setMode(gateway, "fake-never-ready");
  const supervisor = supervise(t, gateway, { backoffBaseMs: 20, readinessLimitMs: 300 });

  const starting = supervisor.start();
  await waitFor(() => launches(gateway.stateDir).length === 1, "the first launch");
  await supervisor.stop();
  await starting;
  await pause(200);

  assert.equal(launches(gateway.stateDir).length, 1);
  assert.deepEqual(gatewayPids(configFile), []);
  assert.equal((await supervisor.snapshot()).state, "stopped");
});

test("killing an adopted gateway is noticed, and it is restarted", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const orphan = await startOrphan(t, owned);
  await markProcess(owned.gateway.id, orphan, 1);
  const supervisor = supervise(t, owned.gateway);
  await supervisor.start();
  assert.equal((await supervisor.snapshot()).pid, orphan.pid);

  process.kill(orphan.pid, "SIGKILL");
  const again = await runningAgain(supervisor, orphan.pid);

  assert.equal(again.restarts, 1);
  assert.deepEqual(gatewayPids(owned.configFile), [again.pid]);
  assert.equal((await readAppsGatewayEvents(owned.gateway.id, 1))[0].action, "restart");
});

test("a restart after a kill never passes through owned-elsewhere", { skip }, async (t) => {
  const { gateway } = await ownedGateway(t);
  const supervisor = supervise(t, gateway, { backoffBaseMs: 100 });
  await supervisor.start();
  const { pid } = await supervisor.snapshot();
  const seen = new Set();
  const owners = new Set();
  let sampling = true;
  const sampler = (async () => {
    while (sampling) {
      seen.add((await supervisor.snapshot()).state);
      owners.add((await readAppsGatewayOwner(gateway.id))?.ownerPid);
      await pause(5);
    }
  })();

  process.kill(pid, "SIGKILL");
  await runningAgain(supervisor, pid);
  sampling = false;
  await sampler;

  assert.ok(seen.has("crashed"), `saw ${[...seen]}`);
  assert.ok(!seen.has("owned-elsewhere"), `saw ${[...seen]}`);
  assert.deepEqual([...owners], [process.pid]);
});

test("a refused supervisor holds nothing; once its owner died it reads running and unwatched, and its start() adopts", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const orphan = await startOrphan(t, owned);
  const { identity, sleep } = await liveSleep(t);
  const otherOwner = { pid: sleep.pid, start: identity.start };
  await markProcess(owned.gateway.id, orphan, 1, otherOwner);
  const supervisor = supervise(t, owned.gateway);

  await supervisor.start();
  assert.deepEqual(await supervisor.snapshot(), { ownerPid: sleep.pid, state: "owned-elsewhere" });
  assert.deepEqual(gatewayPids(owned.configFile), [orphan.pid]);

  sleep.kill("SIGKILL");
  const unwatched = await waitFor(async () => {
    const snapshot = await supervisor.snapshot();
    return snapshot.state === "owned-elsewhere" ? undefined : snapshot;
  }, "the refused supervisor to see its owner gone");
  assert.deepEqual({ ...unwatched, since: 0 }, { pid: orphan.pid, restarts: 0, since: 0, state: "running", unwatched: true });
  assert.deepEqual(gatewayPids(owned.configFile), [orphan.pid]);

  await supervisor.start();
  const snapshot = await supervisor.snapshot();
  assert.equal(snapshot.state, "running");
  assert.equal(snapshot.pid, orphan.pid);
  assert.equal((await readAppsGatewayOwner(owned.gateway.id)).ownerPid, process.pid);
  assert.equal((await readAppsGatewayEvents(owned.gateway.id, 1))[0].action, "adopt");
});

test("the log is cut back while the supervisor holds the gateway", { skip }, async (t) => {
  const { gateway } = await ownedGateway(t);
  const supervisor = supervise(t, gateway, { logTrimMs: 50 });
  await supervisor.start();
  const log = path.join(gateway.stateDir, "gateway.log");

  appendFileSync(log, `${"x".repeat(1023)}\n`.repeat(9 * 1024));

  await waitFor(() => statSync(log).size <= appsGatewayLogCapBytes, "the log to be cut back");
});

test("a refused start resolves owned-elsewhere with the owner's pid", { skip }, async (t) => {
  const { gateway } = await ownedGateway(t);
  const { identity, sleep } = await liveSleep(t);
  await claimAppsGateway(gateway.id, { pid: sleep.pid, start: identity.start });

  assert.deepEqual(await supervise(t, gateway).start(), { ownerPid: sleep.pid, state: "owned-elsewhere" });
});

test("a start refused before the spawn resolves crashed, and a stop resolves stopped", { skip }, async (t) => {
  const { gateway, port } = await ownedGateway(t);
  const server = createServer();
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  t.after(() => server.close());
  const supervisor = supervise(t, gateway);

  const started = await supervisor.start();
  assert.equal(started.state, "crashed");
  assert.equal(started.nextStartAt, undefined);
  assert.equal((await supervisor.stop()).state, "stopped");
});

test("a start that reaches running resolves running with its pid", { skip }, async (t) => {
  const { configFile, gateway } = await ownedGateway(t);

  const started = await supervise(t, gateway).start();

  assert.equal(started.state, "running");
  assert.deepEqual(gatewayPids(configFile), [started.pid]);
});

test("the secret values skip a missing secret for the tail, and the start still refuses", { skip }, async (t) => {
  const { configFile, document, gateway } = await ownedGateway(t);
  await deletePersistedSecret(document.session.jwtSecretRefs[0]);
  const { envNames } = renderAppsGatewayConfig(document, {});

  const secrets = await readAppsGatewaySecrets(gateway, envNames);
  assert.equal(secrets.missing, "The secret behind APPS_GATEWAY_JWT_SECRET_1 is missing.");
  assert.deepEqual(Object.keys(secrets.values).sort(), ["APPS_GATEWAY_OIDC_CLIENT_SECRET", "APPS_GATEWAY_POSTGRES_URL", "APPS_GATEWAY_UPSTREAM_API_KEY"]);
  assert.equal(secrets.values.APPS_GATEWAY_POSTGRES_URL, `value-of-${document.store.postgresUrlRef}`);

  assert.equal((await supervise(t, gateway).start()).state, "crashed");
  assert.deepEqual(gatewayPids(configFile), []);
  assert.equal((await readAppsGatewayEvents(gateway.id, 1))[0].outcome, secrets.missing);
});

test("an env: reference is read from the environment, and a missing one is named", { skip }, async (t) => {
  const { gateway } = await ownedGateway(t);
  const envNames = { GATEWAY_SECRET_JWT_A: "env:GATEWAY_SECRET_JWT_A", GATEWAY_SECRET_PG: "env:GATEWAY_SECRET_PG" };
  t.after(() => {
    delete process.env.GATEWAY_SECRET_JWT_A;
    delete process.env.GATEWAY_SECRET_PG;
  });
  Object.assign(process.env, { GATEWAY_SECRET_JWT_A: "jwt-from-env", GATEWAY_SECRET_PG: "pg-from-env" });

  assert.deepEqual(await readAppsGatewaySecrets(gateway, envNames), { values: { GATEWAY_SECRET_JWT_A: "jwt-from-env", GATEWAY_SECRET_PG: "pg-from-env" } });

  delete process.env.GATEWAY_SECRET_JWT_A;
  assert.deepEqual(await readAppsGatewaySecrets(gateway, envNames), {
    missing: "The environment has no GATEWAY_SECRET_JWT_A.",
    values: { GATEWAY_SECRET_PG: "pg-from-env" }
  });

  process.env.GATEWAY_SECRET_JWT_A = "";
  assert.deepEqual(await readAppsGatewaySecrets(gateway, envNames), {
    missing: "The environment has no GATEWAY_SECRET_JWT_A.",
    values: { GATEWAY_SECRET_PG: "pg-from-env" }
  });
});

test("a gateway whose document listens on 0.0.0.0 is found ready", { skip }, async (t) => {
  const { configFile, gateway } = await ownedGateway(t, { listen: { host: "0.0.0.0", publicUrl: "https://gw.example.test" } });

  const started = await supervise(t, gateway).start();

  assert.equal(started.state, "running");
  assert.deepEqual(gatewayPids(configFile), [started.pid]);
});

test("readiness is asked at 127.0.0.1 for a wildcard listen host, and at the listen host otherwise", async (t) => {
  const asked = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    asked.push(new URL(url).host);
    return new Response("ok");
  });
  for (const host of ["0.0.0.0", "::", "127.0.0.1", "::1", "gateway.internal"]) {
    await waitForAppsGatewayReady({ host, port: 8080 }, () => undefined, Date.now() + 1000, timings);
  }
  assert.deepEqual([...new Set(asked)], ["127.0.0.1:8080", "[::1]:8080", "gateway.internal:8080"]);
});

// The supervisor searches process.env for claude, and a developer's machine has one in ~/.local/bin, so PATH and HOME
// point at scratch folders for the start and are put back after it.
async function startWithPath(supervisor, pathDir) {
  const saved = { HOME: process.env.HOME, PATH: process.env.PATH };
  Object.assign(process.env, { HOME: mkdtempSync(path.join(testTempRoot, "apps-gateway-empty-home-")), PATH: pathDir });
  try {
    return await supervisor.start();
  } finally {
    Object.assign(process.env, saved);
  }
}

test("a start's event names the binary it started after the pid, and the marker holds the version and its drain", { skip }, async (t) => {
  const { gateway } = await ownedGateway(t);
  const supervisor = supervise(t, gateway);

  const { pid } = await supervisor.start();

  assert.equal((await readAppsGatewayEvents(gateway.id, 1))[0].outcome, `Running, pid ${pid}. Started ${fakeBinary}.`);
  const owner = await readAppsGatewayOwner(gateway.id);
  assert.deepEqual({ drainSeconds: owner.drainSeconds, gatewayPid: owner.gatewayPid, version: owner.version }, { drainSeconds: 25, gatewayPid: pid, version: 1 });
  await supervisor.stop();
  assert.equal(readFileSync(path.join(gateway.stateDir, "fake-signals"), "utf8"), "SIGTERM 25000\n");
});

test("a record whose binary is not an executable file starts on the claude of PATH, and the event names both paths", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const missing = path.join(testTempRoot, `apps-gateway-missing-${randomUUID()}`, "claude");
  const pathDir = mkdtempSync(path.join(testTempRoot, "apps-gateway-path-"));
  const onPath = writeFakeAppsGateway(pathDir);
  const supervisor = supervise(t, { ...owned.gateway, binaryPath: missing });

  const { pid, state } = await startWithPath(supervisor, pathDir);

  assert.equal(state, "running");
  assert.equal((await readAppsGatewayEvents(owned.gateway.id, 1))[0].outcome, `Running, pid ${pid}. Started ${onPath}, because ${missing} is not an executable file.`);
});

test("a record with no binary names the claude of PATH it started and no missing path", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const pathDir = mkdtempSync(path.join(testTempRoot, "apps-gateway-path-"));
  const onPath = writeFakeAppsGateway(pathDir);
  const { binaryPath: _, ...gateway } = owned.gateway;
  const supervisor = supervise(t, gateway);

  const { pid } = await startWithPath(supervisor, pathDir);

  assert.equal((await readAppsGatewayEvents(gateway.id, 1))[0].outcome, `Running, pid ${pid}. Started ${onPath}.`);
});

test("with no claude anywhere a start is refused with today's words and the missing path, and spawns nothing", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const missing = path.join(testTempRoot, `apps-gateway-missing-${randomUUID()}`, "claude");
  const supervisor = supervise(t, { ...owned.gateway, binaryPath: missing });

  const { state } = await startWithPath(supervisor, mkdtempSync(path.join(testTempRoot, "apps-gateway-path-")));

  assert.equal(state, "crashed");
  assert.deepEqual(gatewayPids(owned.configFile), []);
  const [refused] = await readAppsGatewayEvents(owned.gateway.id, 1);
  assert.equal(refused.outcome, `No claude command was found, on PATH or in ~/.local/bin. ${missing} is not an executable file.`);
  assert.equal(refused.version, 1);
});

const readyFake = { fake: { mode: "ready" } };

function swapTo(supervisor, candidate, active) {
  return supervisor.publish(({ swap }) => swap(candidate, active));
}

test("a swap in a queued act ends the old process and starts on the new file, with the row this process's and the marker on the new version with no pid at the spawn", { skip }, async (t) => {
  const { configFile, document, gateway } = await ownedGateway(t);
  const atSpawn = [];
  const supervisor = supervise(t, gateway, {
    beforeSpawn: async () => {
      atSpawn.push({ owner: await readAppsGatewayOwner(gateway.id), pids: gatewayPids(configFile), yaml: readFileSync(configFile, "utf8") });
    }
  });
  const { pid } = await supervisor.start();
  const candidate = { document: { ...document, extra: readyFake }, number: 2 };

  const answer = await swapTo(supervisor, candidate, { document, number: 1 });

  const now = await supervisor.snapshot();
  assert.equal(now.state, "running");
  assert.notEqual(now.pid, pid);
  assert.deepEqual(answer, { outcome: "ready", started: `Running, pid ${now.pid}. Started ${fakeBinary}.` });
  assert.deepEqual(gatewayPids(configFile), [now.pid]);
  const [, swapped] = atSpawn;
  assert.deepEqual(swapped.pids, [], "the old process ended before the spawn");
  assert.equal(swapped.yaml, renderAppsGatewayConfig(candidate.document, {}).yaml);
  assert.deepEqual(
    { drainSeconds: swapped.owner.drainSeconds, gatewayPid: swapped.owner.gatewayPid, ownerPid: swapped.owner.ownerPid, version: swapped.owner.version },
    { drainSeconds: 25, gatewayPid: undefined, ownerPid: process.pid, version: 2 }
  );
  const owner = await readAppsGatewayOwner(gateway.id);
  assert.deepEqual({ gatewayPid: owner.gatewayPid, ownerPid: owner.ownerPid, version: owner.version }, { gatewayPid: now.pid, ownerPid: process.pid, version: 2 });
  // No restart event, and none scheduled: several backoff periods later the same process runs.
  await pause(5 * timings.backoffBaseMs);
  assert.equal((await supervisor.snapshot()).pid, now.pid);
  assert.deepEqual((await readAppsGatewayEvents(gateway.id, 10)).map(({ action }) => action), ["start"]);
  assert.equal(signals(gateway.stateDir), "SIGTERM 25000\n");
});

test("a swap onto a candidate that never becomes ready writes a fresh render of the active version, is ready on it, and answers restored with the candidate's lines", { skip }, async (t) => {
  const { configFile, document, gateway } = await ownedGateway(t);
  const supervisor = supervise(t, gateway, { readinessLimitMs: 2000 });
  await supervisor.start();
  writeFileSync(configFile, "edited by hand\n");

  const answer = await swapTo(supervisor, { document: { ...document, extra: { fake: { mode: "never-ready" } } }, number: 2 }, { document, number: 1 });

  const now = await supervisor.snapshot();
  assert.equal(now.state, "running");
  assert.equal(answer.outcome, "restored");
  assert.equal(answer.started, `Running, pid ${now.pid}. Started ${fakeBinary}.`);
  assert.match(answer.lines.at(-1), /did not answer \/readyz within 2000 ms/);
  assert.equal(readFileSync(configFile, "utf8"), renderAppsGatewayConfig(document, {}).yaml);
  assert.deepEqual(gatewayPids(configFile), [now.pid]);
  assert.equal((await readAppsGatewayOwner(gateway.id)).version, 1);
  assert.ok(!signals(gateway.stateDir).includes("SIGHUP"));
});

test("a swap where neither the candidate nor the active version is ready answers not restored and leaves the restart backoff", { skip }, async (t) => {
  const { configFile, document, gateway } = await ownedGateway(t);
  const supervisor = supervise(t, gateway, { backoffBaseMs: 60_000, backoffMaxMs: 60_000 });
  await supervisor.start();
  const exits = { document: { ...document, extra: { fake: { mode: "exit" } } }, number: 2 };

  const answer = await swapTo(supervisor, exits, { ...exits, number: 1 });

  assert.equal(answer.outcome, "not-restored");
  for (const lines of [answer.lines, answer.restoreLines]) {
    assert.match(lines.at(-1), /exited with code 1/);
    assert.equal(lines.filter((line) => line.includes('"msg":"started"')).length, 1, "only the lines of the process that failed");
    assert.ok(!lines.join("\n").includes("value-of-"), "the secrets are hidden");
  }
  const snapshot = await supervisor.snapshot();
  assert.equal(snapshot.state, "crashed");
  assert.equal(snapshot.nextStartAt - snapshot.since, 60_000);
  assert.deepEqual(gatewayPids(configFile), []);
});

test("a stop called during a publish whose swap is not restored leaves the gateway stopped, with nothing due and no restart after the stop", { skip }, async (t) => {
  const { configFile, document, gateway } = await ownedGateway(t);
  const supervisor = supervise(t, gateway);
  await supervisor.start();
  const exits = { document: { ...document, extra: { fake: { mode: "exit" } } }, number: 2 };
  let stopped;

  const answer = await supervisor.publish(({ swap }) => {
    stopped = supervisor.stop();
    return swap(exits, { ...exits, number: 1 });
  });

  assert.equal(answer.outcome, "not-restored");
  assert.equal((await stopped).state, "stopped");
  await pause(8 * timings.backoffBaseMs);
  const snapshot = await supervisor.snapshot();
  assert.deepEqual([snapshot.state, snapshot.nextStartAt], ["stopped", undefined]);
  assert.deepEqual(gatewayPids(configFile), []);
  assert.equal((await readAppsGatewayEvents(gateway.id, 1))[0].action, "stop");
});

test("a start after a kill between the marker's write and the old process's end waits the old process's unknown drain, not the new version's", { skip }, async (t) => {
  const { configFile, gateway } = await ownedGateway(t, { fields: { drainSeconds: 3, extra: { fake: { exitAfterMs: 1200 } } } });
  const quick = { ...timings, drainMarginMs: 0, stopLimitMs: undefined };
  const killed = createAppsGatewaySupervisor(gateway, { timings: quick });
  const old = await killed.start();
  await killed.stop({ leaveRunning: true });
  // The publish of a version that drains in 1 s wrote the marker, and LLM Router was killed before the old process ended.
  await recordAppsGatewaySpawn(gateway.id, { drainSeconds: 1, version: 2 });

  const next = createAppsGatewaySupervisor(gateway, { timings: quick });
  const started = await next.start();
  await next.stop({ leaveRunning: true });

  assert.notEqual(started.pid, old.pid);
  assert.deepEqual(gatewayPids(configFile), [started.pid]);
  assert.ok(readFileSync(path.join(gateway.stateDir, "gateway.log"), "utf8").includes('"msg":"drained"'), "the old process drained, and was not SIGKILLed at 1 s");
});

test("a swap whose candidate is refused before the old process is touched leaves it running and watched, with its file and marker as they were", { skip }, async (t) => {
  const { configFile, document, gateway } = await ownedGateway(t);
  const supervisor = supervise(t, gateway, { backoffBaseMs: 60_000 });
  const started = await supervisor.start();
  const before = { owner: await readAppsGatewayOwner(gateway.id), yaml: readFileSync(configFile, "utf8") };
  const gone = appsGatewaySecretRef(gateway.id, "gone");
  const candidate = { document: { ...document, oidc: { ...document.oidc, clientSecretRef: gone } }, number: 2 };

  const answer = await swapTo(supervisor, candidate, { document, number: 1 });

  assert.deepEqual(answer, { lines: ["The secret behind APPS_GATEWAY_OIDC_CLIENT_SECRET is missing."], outcome: "restored" });
  assert.deepEqual(await supervisor.snapshot(), started);
  assert.deepEqual(gatewayPids(configFile), [started.pid]);
  assert.equal(signals(gateway.stateDir), "");
  assert.deepEqual({ owner: await readAppsGatewayOwner(gateway.id), yaml: readFileSync(configFile, "utf8") }, before);
  assert.deepEqual((await readAppsGatewayEvents(gateway.id, 10)).map(({ action }) => action), ["start"]);
  // Still watched: its end is noticed and a restart is due.
  process.kill(started.pid, "SIGKILL");
  await waitFor(async () => (await supervisor.snapshot()).nextStartAt !== undefined, "a restart pending");
});

test("a swap whose restore is refused before its spawn, after the candidate was spawned and ended, answers not restored and leaves the restart backoff", { skip }, async (t) => {
  const { configFile, document, gateway } = await ownedGateway(t);
  const supervisor = supervise(t, gateway, { backoffBaseMs: 60_000, backoffMaxMs: 60_000, readinessLimitMs: 1000 });
  await supervisor.start();
  const own = appsGatewaySecretRef(gateway.id, "candidate-client-secret");
  await replacePersistedSecret(own, "candidate-value");
  await deletePersistedSecret(document.oidc.clientSecretRef);
  const candidate = { document: { ...document, extra: { fake: { mode: "never-ready" } }, oidc: { ...document.oidc, clientSecretRef: own } }, number: 2 };

  const answer = await swapTo(supervisor, candidate, { document, number: 1 });

  assert.equal(answer.outcome, "not-restored");
  assert.match(answer.lines.at(-1), /did not answer \/readyz within 1000 ms/);
  assert.deepEqual(answer.restoreLines, ["The secret behind APPS_GATEWAY_OIDC_CLIENT_SECRET is missing."]);
  const snapshot = await supervisor.snapshot();
  assert.equal(snapshot.state, "crashed");
  assert.equal(snapshot.nextStartAt - snapshot.since, 60_000);
  assert.deepEqual(gatewayPids(configFile), []);
});

test("a swap on a crashed gateway with a restart pending cancels it, starts on the new file, and shows no exit of the old process", { skip }, async (t) => {
  const { configFile, document, gateway } = await ownedGateway(t);
  const supervisor = supervise(t, gateway, { backoffBaseMs: 60_000 });
  const { pid } = await supervisor.start();
  process.kill(pid, "SIGKILL");
  await waitFor(async () => (await supervisor.snapshot()).nextStartAt !== undefined, "a restart pending");
  const candidate = { document: { ...document, extra: readyFake }, number: 2 };

  const answer = await swapTo(supervisor, candidate, { document, number: 1 });

  assert.equal(answer.outcome, "ready");
  const now = await supervisor.snapshot();
  assert.equal(now.state, "running");
  assert.equal(now.lastExit, undefined);
  assert.equal(now.nextStartAt, undefined);
  assert.equal(readFileSync(configFile, "utf8"), renderAppsGatewayConfig(candidate.document, {}).yaml);
  assert.deepEqual(gatewayPids(configFile), [now.pid]);
});

// The margin is 0, so the limit is the drain alone: the old process's own 3 s, not the new version's 1 s.
for (const exitAfterMs of [2000, 9000]) {
  test(`a swap waits the old process its own drain: one that takes ${exitAfterMs / 1000} s to exit is ${exitAfterMs < 3000 ? "not " : ""}SIGKILLed`, { skip }, async (t) => {
    const { document, gateway } = await ownedGateway(t, { fields: { drainSeconds: 3, extra: { fake: { exitAfterMs } } } });
    const supervisor = supervise(t, gateway, { drainMarginMs: 0, stopLimitMs: undefined });
    await supervisor.start();
    const candidate = { document: { ...document, drainSeconds: 1, extra: readyFake }, number: 2 };

    const before = Date.now();
    assert.equal((await swapTo(supervisor, candidate, { document, number: 1 })).outcome, "ready");
    const waited = Date.now() - before;

    assert.equal(signals(gateway.stateDir), "SIGTERM 3000\n");
    const drained = readFileSync(path.join(gateway.stateDir, "gateway.log"), "utf8").includes('"msg":"drained"');
    if (exitAfterMs < 3000) {
      assert.ok(drained, "it exited on its own");
      assert.ok(waited >= exitAfterMs, `waited ${waited} ms`);
    } else {
      assert.ok(!drained, "it was SIGKILLed");
      assert.ok(waited >= 3000 && waited < exitAfterMs, `waited ${waited} ms`);
    }
  });
}

test("a stop waits a caller's stop limit, else the marker's drain and the margin, else 125 s for a drain that is unknown", { skip }, async (t) => {
  assert.equal("stopLimitMs" in defaultAppsGatewayTimings, false);
  assert.equal(appsGatewayStopWaitMs(defaultAppsGatewayTimings), 125_000);
  assert.equal(appsGatewayStopWaitMs(defaultAppsGatewayTimings, 25), 30_000);
  assert.equal(appsGatewayStopWaitMs({ ...defaultAppsGatewayTimings, stopLimitMs: 300 }, 25), 300);

  const { configFile, gateway } = await ownedGateway(t, { fields: { drainSeconds: 1 } });
  setMode(gateway, "fake-ignores-sigterm");
  const supervisor = supervise(t, gateway, { drainMarginMs: 0, stopLimitMs: undefined });
  await supervisor.start();

  const before = Date.now();
  await supervisor.stop();
  const waited = Date.now() - before;

  assert.ok(waited >= 1000 && waited < 5000, `waited ${waited} ms`);
  assert.deepEqual(gatewayPids(configFile), []);
  assert.ok(!signals(gateway.stateDir).includes("SIGHUP"));
});

test("a publish act whose row another owner took ends with the act's answer, and a warning in place of the release's error", { skip }, async (t) => {
  const { gateway } = await ownedGateway(t);
  const supervisor = supervise(t, gateway);
  const sleep = spawn("/bin/sleep", ["60"], { stdio: "ignore" });
  t.after(() => sleep.kill("SIGKILL"));
  const other = await waitFor(() => {
    const read = readProcessIdentity(sleep.pid);
    return read?.command.includes("sleep") ? { pid: read.pid, start: read.start } : undefined;
  }, "the sleep's command line");
  const warned = t.mock.method(console, "warn", () => {});

  const answer = await supervisor.publish(async ({ process }) => {
    assert.equal(process().state, "stopped");
    await releaseAppsGateway(gateway.id);
    await claimAppsGateway(gateway.id, other);
    return "the act's answer";
  });

  assert.equal(answer, "the act's answer");
  assert.equal(warned.mock.callCount(), 1);
  assert.match(warned.mock.calls[0].arguments[0], /could not let go of its row: Process \d+ is not the owner/);
});
