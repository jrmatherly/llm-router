import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import test from "node:test";
import { writeFakeAppsGateway } from "../../support/fake-apps-gateway.mjs";
import { reserveLoopbackPort } from "../../support/loopback-listener.mjs";
import { testTempRoot } from "../../support/test-temp-dir.mjs";

const skip = process.platform === "win32";
// The modules that read the home are imported once it is set, because a bundled file is given a home of its own at load.
const home = mkdtempSync(path.join(testTempRoot, "apps-gateway-registry-"));
Object.assign(process.env, {
  HOME: home,
  LLMR_INTERNAL_APP_DATA_DIR: path.join(home, "app-data"),
  LLMR_INTERNAL_HOME_DIR: home,
  LLMR_INTERNAL_USER_DATA_DIR: path.join(home, "user-data"),
  USERPROFILE: home
});
let core;

test.before(async () => {
  core = {
    ...(await import("@llmr/core/agents/claude-apps-gateway/admin-sessions.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/session-store.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/document.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/gateway-process.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/ownership.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/process-identity.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/registry.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/versions.ts")),
    ...(await import("@llmr/core/config/config.ts")),
    ...(await import("@llmr/core/config/config-repository.ts")),
    ...(await import("@llmr/core/config/constants.ts")),
    ...(await import("@llmr/core/storage/sqlite-native.ts"))
  };
  assert.ok(path.resolve(core.APP_CONFIG_DB_FILE).startsWith(home), "the config database lives in this file's home");
});
const fakeBinary = skip ? "" : writeFakeAppsGateway(path.join(testTempRoot, `apps-gateway-registry-${randomUUID()}`));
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

async function storeRecord(record) {
  await core.updatePersistedAppConfig((current) => ({ ...current, appsGateways: [...(current?.appsGateways ?? []), record] }));
}

async function replaceRecord(record) {
  await core.updatePersistedAppConfig((current) => ({ ...current, appsGateways: current.appsGateways.map((item) => item.id === record.id ? record : item) }));
}

// A listed owned gateway with its secrets and version 1. Every process on its config file is killed afterwards.
async function ownedGateway(t, fields = {}) {
  const id = randomUUID();
  const port = await reserveLoopbackPort();
  const gateway = {
    binaryPath: fakeBinary,
    id,
    mode: "owned",
    name: "Test",
    stateDir: core.appsGatewayStateDir(id),
    url: `http://127.0.0.1:${port}`,
    ...fields
  };
  const refs = ["oidc-client-secret", "jwt-secret", "postgres-url", "upstream-api-key"].map((name) => core.appsGatewaySecretRef(id, name));
  for (const ref of refs) await core.replacePersistedSecret(ref, `value-of-${ref}`);
  const document = {
    adminGroups: ["admins"],
    autoIncludeBuiltinModels: true,
    drainSeconds: 25,
    extra: {},
    listen: { host: "127.0.0.1", port },
    oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr", clientSecretRef: refs[0], issuer: "https://idp.example.com" },
    session: { jwtSecretRefs: [refs[1]], ttlHours: 8 },
    store: { postgresUrlRef: refs[2] },
    upstream: { keyRef: refs[3], kind: "anthropic" }
  };
  await core.writeAppsGatewayVersion(id, document);
  await storeRecord(gateway);
  const configFile = path.join(gateway.stateDir, "gateway.yaml");
  t.after(async () => {
    for (const { pid } of core.findGatewayProcesses(configFile)) {
      try {
        process.kill(pid, "SIGKILL");
      } catch {}
    }
    await core.removeAppsGateway(id);
  });
  return { configFile, document, gateway, port, refs };
}

// This file's supervisors are let go of, so the next test starts from an empty registry that starts gateways again.
function cleanRegistry(t) {
  t.after(async () => {
    await core.stopOwnedAppsGateways({ desktop: true });
    core.markAppsGatewayHostRunning();
  });
}

function gatewayPids(configFile) {
  return core.findGatewayProcesses(configFile).map(({ pid }) => pid);
}

function launches(stateDir) {
  const log = path.join(stateDir, "gateway.log");
  if (!existsSync(log)) return 0;
  return readFileSync(log, "utf8").split("\n").filter((line) => line.includes('"started"')).length;
}

async function liveSleep(t) {
  const sleep = spawn("/bin/sleep", ["60"], { stdio: "ignore" });
  t.after(() => sleep.kill("SIGKILL"));
  const identity = await waitFor(() => {
    const read = core.readProcessIdentity(sleep.pid);
    return read?.command.includes("sleep") ? read : undefined;
  }, "the sleep's command line");
  return { pid: sleep.pid, start: identity.start };
}

// A gateway left by an LLM Router that has quit: started from the gateway's config file, its row naming a dead owner.
async function startOrphan(t, { configFile, document, gateway, port }) {
  mkdirSync(gateway.stateDir, { recursive: true });
  writeFileSync(configFile, core.renderAppsGatewayConfig(document, {}).yaml);
  const child = core.spawnAppsGateway(fakeBinary, core.appsGatewayFiles(gateway.stateDir), core.appsGatewayEnv(core.appsGatewayFiles(gateway.stateDir), {}, process.env, { loopback: false }));
  child.unref();
  t.after(() => {
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {}
  });
  const identity = await waitFor(() => core.findGatewayProcesses(configFile)[0], "the orphan's command line");
  await waitFor(() => fetch(`http://127.0.0.1:${port}/readyz`).then((response) => response.ok, () => false), "the orphan to be ready");
  await core.claimAppsGateway(gateway.id, deadOwner);
  await core.recordAppsGatewayProcess(gateway.id, identity.pid, identity.start, deadOwner);
  return identity;
}

test("a desktop quit stops the gateways set to stop or to follow, a server quit only the one set to stop, and each left gateway keeps its row", { skip }, async (t) => {
  cleanRegistry(t);
  const stops = await ownedGateway(t, { onQuit: "stop" });
  const leaves = await ownedGateway(t, { onQuit: "leave" });
  const follows = await ownedGateway(t);
  const all = [stops, leaves, follows];

  await core.startOwnedAppsGateways(all.map(({ gateway }) => gateway));
  for (const { configFile } of all) assert.equal(gatewayPids(configFile).length, 1);
  const [leftPid] = gatewayPids(leaves.configFile);

  await core.stopOwnedAppsGateways({ desktop: true });
  assert.deepEqual(gatewayPids(stops.configFile), []);
  assert.deepEqual(gatewayPids(follows.configFile), []);
  assert.deepEqual(gatewayPids(leaves.configFile), [leftPid]);
  assert.equal((await core.readAppsGatewayOwner(leaves.gateway.id)).gatewayPid, leftPid);

  core.markAppsGatewayHostRunning();
  await core.startOwnedAppsGateways(all.map(({ gateway }) => gateway));
  assert.deepEqual(gatewayPids(leaves.configFile), [leftPid]);
  const [followPid] = gatewayPids(follows.configFile);

  await core.stopOwnedAppsGateways({ desktop: false });
  assert.deepEqual(gatewayPids(stops.configFile), []);
  assert.deepEqual(gatewayPids(leaves.configFile), [leftPid]);
  assert.deepEqual(gatewayPids(follows.configFile), [followPid]);
  assert.equal((await core.readAppsGatewayOwner(leaves.gateway.id)).gatewayPid, leftPid);
  assert.equal((await core.readAppsGatewayOwner(follows.gateway.id)).gatewayPid, followPid);
});

test("the quit rule is read when the quit runs, so a setting changed since the start counts", { skip }, async (t) => {
  cleanRegistry(t);
  const owned = await ownedGateway(t, { onQuit: "leave" });
  await core.startOwnedAppsGateways([owned.gateway]);

  await replaceRecord({ ...owned.gateway, onQuit: "stop" });
  await core.stopOwnedAppsGateways({ desktop: false });

  assert.deepEqual(gatewayPids(owned.configFile), []);
});

test("startOwnedAppsGateways called twice spawns once per gateway", { skip }, async (t) => {
  cleanRegistry(t);
  const first = await ownedGateway(t);
  const second = await ownedGateway(t);
  const gateways = [first.gateway, second.gateway];

  await Promise.all([core.startOwnedAppsGateways(gateways), core.startOwnedAppsGateways(gateways)]);
  await core.startOwnedAppsGateways(gateways);

  for (const { configFile, gateway } of [first, second]) {
    assert.equal(gatewayPids(configFile).length, 1);
    assert.equal(launches(gateway.stateDir), 1);
  }
});

test("a start of one gateway that fails stops no other, and does not throw out of startOwnedAppsGateways", { skip }, async (t) => {
  cleanRegistry(t);
  const broken = await ownedGateway(t);
  const healthy = await ownedGateway(t);
  const database = core.createBetterSqliteDatabase(core.APP_CONFIG_DB_FILE);
  t.after(() => database.close());
  database.prepare("UPDATE apps_gateway_versions SET sha256 = ? WHERE gateway_id = ?").run("0".repeat(64), broken.gateway.id);

  await core.startOwnedAppsGateways([broken.gateway, healthy.gateway]);

  assert.deepEqual(gatewayPids(broken.configFile), []);
  assert.equal((await core.appsGatewayProcessSnapshot(healthy.gateway)).state, "running");
  assert.equal(gatewayPids(healthy.configFile).length, 1);
});

test("with no supervisor in this process the snapshot reads the row and claims nothing", { skip }, async (t) => {
  const { gateway } = await ownedGateway(t);
  assert.equal((await core.appsGatewayProcessSnapshot(gateway)).state, "stopped");
  assert.equal(await core.readAppsGatewayOwner(gateway.id), undefined);

  const other = await liveSleep(t);
  await core.claimAppsGateway(gateway.id, other);

  assert.deepEqual(await core.appsGatewayProcessSnapshot(gateway), { ownerPid: other.pid, state: "owned-elsewhere" });
  assert.equal((await core.readAppsGatewayOwner(gateway.id)).ownerPid, other.pid);
});

test("superviseAppsGateway and haltAppsGateway resolve with the state they left, and a gateway owned elsewhere is not started", { skip }, async (t) => {
  cleanRegistry(t);
  const owned = await ownedGateway(t);
  const started = await core.superviseAppsGateway(owned.gateway.id, { kind: "operator" });
  assert.equal(started.state, "running");
  assert.deepEqual(gatewayPids(owned.configFile), [started.pid]);
  assert.equal((await core.haltAppsGateway(owned.gateway.id, { kind: "operator" })).state, "stopped");
  assert.deepEqual(gatewayPids(owned.configFile), []);

  const elsewhere = await ownedGateway(t);
  const other = await liveSleep(t);
  await core.claimAppsGateway(elsewhere.gateway.id, other);
  assert.deepEqual(await core.superviseAppsGateway(elsewhere.gateway.id), { ownerPid: other.pid, state: "owned-elsewhere" });
  assert.deepEqual(gatewayPids(elsewhere.configFile), []);
});

test("a changed record gets a new supervisor, which adopts the running gateway instead of starting a second", { skip }, async (t) => {
  cleanRegistry(t);
  const owned = await ownedGateway(t);
  const { pid } = await core.superviseAppsGateway(owned.gateway.id);
  const otherBinary = writeFakeAppsGateway(path.join(testTempRoot, `apps-gateway-registry-${randomUUID()}`));
  await replaceRecord({ ...owned.gateway, binaryPath: otherBinary });

  const again = await core.superviseAppsGateway(owned.gateway.id);

  assert.equal(again.pid, pid);
  assert.deepEqual(gatewayPids(owned.configFile), [pid]);
  assert.equal((await core.readAppsGatewayEvents(owned.gateway.id, 1))[0].action, "adopt");
});

// A supervisor whose gateway exits restarts it 1 s later. The registry gives its supervisors no timings, so a test
// that shows no supervisor is left watching waits past that.
function pastFirstRestart() {
  return new Promise((resolve) => setTimeout(resolve, 1500));
}

test("with no supervisor here, a row whose owner is dead reads as stopped", { skip }, async (t) => {
  const { gateway } = await ownedGateway(t);
  await core.claimAppsGateway(gateway.id, deadOwner);

  assert.equal((await core.appsGatewayProcessSnapshot(gateway)).state, "stopped");
});

test("with no supervisor here, a gateway the marker names with the active version reads running and unwatched, any other reads stopped, and the read writes nothing", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const orphan = await startOrphan(t, owned);
  const sleep = await liveSleep(t);
  const { id } = owned.gateway;
  async function mark(version, process) {
    await core.releaseAppsGateway(id, deadOwner);
    await core.claimAppsGateway(id, deadOwner);
    if (version !== undefined) await core.recordAppsGatewaySpawn(id, { drainSeconds: 25, version }, deadOwner);
    await core.recordAppsGatewayProcess(id, process.pid, process.start, deadOwner);
    return core.readAppsGatewayOwner(id);
  }

  const marker = await mark(1, orphan);
  const before = Date.now();
  const running = await core.appsGatewayProcessSnapshot(owned.gateway);
  assert.ok(running.since >= before);
  assert.deepEqual({ ...running, since: 0 }, { pid: orphan.pid, restarts: 0, since: 0, state: "running", unwatched: true });
  assert.deepEqual(await core.readAppsGatewayOwner(id), marker);

  for (const [version, process] of [[2, orphan], [undefined, orphan], [1, sleep], [1, { pid: orphan.pid, start: deadOwner.start }]]) {
    await mark(version, process);
    assert.equal((await core.appsGatewayProcessSnapshot(owned.gateway)).state, "stopped", `version ${version}, pid ${process.pid}`);
  }
  assert.deepEqual(gatewayPids(owned.configFile), [orphan.pid]);
});

test("haltAppsGateway stops through the supervisor that started the gateway, so none restarts it", { skip }, async (t) => {
  cleanRegistry(t);
  const owned = await ownedGateway(t);
  await core.superviseAppsGateway(owned.gateway.id);

  await core.haltAppsGateway(owned.gateway.id);
  await pastFirstRestart();

  assert.deepEqual(gatewayPids(owned.configFile), []);
  assert.equal(launches(owned.gateway.stateDir), 1);
});

test("deleteOwnedAppsGateway stops through the supervisor that started the gateway, so none restarts it", { skip }, async (t) => {
  cleanRegistry(t);
  const removable = await removableGateway(t);

  await core.deleteOwnedAppsGateway(removable.gateway.id, { kind: "operator" });
  await pastFirstRestart();

  await assertNothingLeft(removable);
});

test("a changed record's old supervisor lets go before the new one starts, so a stop leaves nothing to restart", { skip }, async (t) => {
  cleanRegistry(t);
  const owned = await ownedGateway(t);
  await core.superviseAppsGateway(owned.gateway.id);
  const otherBinary = writeFakeAppsGateway(path.join(testTempRoot, `apps-gateway-registry-${randomUUID()}`));
  await replaceRecord({ ...owned.gateway, binaryPath: otherBinary });
  await core.superviseAppsGateway(owned.gateway.id);

  await core.haltAppsGateway(owned.gateway.id);
  await pastFirstRestart();

  assert.deepEqual(gatewayPids(owned.configFile), []);
  assert.equal(launches(owned.gateway.stateDir), 1);
});

// A running gateway with a forwarding key, a stored sign-in and a web admin session.
async function removableGateway(t) {
  const forwarderKeyId = randomUUID();
  await core.updatePersistedApiKeys((current) => [...current, { createdAt: new Date().toISOString(), id: forwarderKeyId, key: `sk-llmr-${randomUUID()}`, name: "Forwarder" }]);
  const owned = await ownedGateway(t, { forwarderKeyId });
  const { gateway } = owned;
  await core.superviseAppsGateway(gateway.id);
  core.persistClaudeAppsGatewaySession({
    accessToken: "stored-token",
    expiresAt: Math.floor(Date.now() / 1000) + 3600,
    gatewayUrl: gateway.url,
    models: [],
    sourceFile: core.claudeAppsGatewaySessionFile(gateway.url)
  });
  const handle = core.keepAppsGatewayAdminSession({ accessToken: "web-token", expiresAt: Math.floor(Date.now() / 1000) + 3600, gatewayUrl: gateway.url, models: [] });
  return { ...owned, forwarderKeyId, handle };
}

async function assertNothingLeft({ configFile, forwarderKeyId, gateway, handle, refs }) {
  assert.deepEqual(gatewayPids(configFile), []);
  assert.equal((await core.loadAppConfig()).appsGateways.some(({ id }) => id === gateway.id), false);
  assert.equal((await core.loadPersistedApiKeys()).some(({ id }) => id === forwarderKeyId), false);
  assert.equal(await core.readActiveAppsGatewayVersion(gateway.id), undefined);
  for (const ref of refs) assert.equal(await core.loadPersistedSecret(ref), undefined);
  assert.equal(await core.readAppsGatewayOwner(gateway.id), undefined);
  assert.equal(existsSync(gateway.stateDir), false);
  assert.equal(core.readClaudeAppsGatewaySession(gateway.url), undefined);
  assert.equal(await core.resolveAppsGatewayAdminSession(handle, gateway.url), undefined);
  assert.deepEqual((await core.readAppsGatewayEvents(gateway.id, 10)).map(({ action, actor }) => ({ action, actor })), [{ action: "remove", actor: { kind: "operator" } }]);
}

test("deleteOwnedAppsGateway leaves no process, record, key, version, secret, row, sign-in or folder", { skip }, async (t) => {
  cleanRegistry(t);
  const removable = await removableGateway(t);

  await core.deleteOwnedAppsGateway(removable.gateway.id, { kind: "operator" });

  await assertNothingLeft(removable);
});

test("a remove that failed after the sign-in was removed is finished by a second remove", { skip }, async (t) => {
  cleanRegistry(t);
  const removable = await removableGateway(t);
  const database = core.createBetterSqliteDatabase(core.APP_CONFIG_DB_FILE);
  database.exec("CREATE TRIGGER planted_fault BEFORE DELETE ON apps_gateway_versions BEGIN SELECT RAISE(ABORT, 'planted fault'); END");
  t.after(() => {
    database.exec("DROP TRIGGER IF EXISTS planted_fault");
    database.close();
  });

  await assert.rejects(core.deleteOwnedAppsGateway(removable.gateway.id, { kind: "operator" }), /planted fault/);
  assert.equal(core.readClaudeAppsGatewaySession(removable.gateway.url), undefined);
  database.exec("DROP TRIGGER planted_fault");
  await core.deleteOwnedAppsGateway(removable.gateway.id, { kind: "operator" });

  await assertNothingLeft(removable);
});

test("a remove that failed at the folder delete is finished by a second remove", { skip: skip || process.getuid?.() === 0 }, async (t) => {
  cleanRegistry(t);
  const removable = await removableGateway(t);
  const gatewaysDir = path.dirname(removable.gateway.stateDir);
  chmodSync(gatewaysDir, 0o500);
  t.after(() => chmodSync(gatewaysDir, 0o700));

  await assert.rejects(core.deleteOwnedAppsGateway(removable.gateway.id, { kind: "operator" }), /EACCES|permission denied/i);
  chmodSync(gatewaysDir, 0o700);
  await core.deleteOwnedAppsGateway(removable.gateway.id, { kind: "operator" });

  await assertNothingLeft(removable);
});

// The remove sets its flag once its own read of the record resolves, which is before the start's read resolves.
test("a start or a second remove called in the same tick as a remove is refused, and no gateway is left running", { skip }, async (t) => {
  cleanRegistry(t);
  const removable = await removableGateway(t);
  const { id } = removable.gateway;

  const removed = core.deleteOwnedAppsGateway(id, { kind: "operator" });
  const acts = [core.superviseAppsGateway(id), core.deleteOwnedAppsGateway(id)];

  for (const act of acts) await assert.rejects(act, /This gateway is being removed\./);
  await removed;
  await assertNothingLeft(removable);
});

// The remove waits in its sign-in step for a token refresh of the gateway's session file, which this server holds.
async function holdSignInStep(t, gateway) {
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  let arrived;
  const requested = new Promise((resolve) => {
    arrived = resolve;
  });
  const server = createServer(async (_request, response) => {
    arrived();
    await held;
    response.statusCode = 400;
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify({ error: "invalid_grant" }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    release();
    server.close();
  });
  core.persistClaudeAppsGatewaySession({
    accessToken: "expired-token",
    expiresAt: 1,
    gatewayUrl: `http://127.0.0.1:${server.address().port}`,
    models: [],
    refreshToken: "refresh-token",
    sourceFile: core.claudeAppsGatewaySessionFile(gateway.url)
  });
  const refresh = core.resolveClaudeAppsGatewaySession(gateway.url).catch(() => undefined);
  await requested;
  return async () => {
    release();
    await refresh;
  };
}

test("a start or a stop called while a remove is past its stop is refused, and no gateway is left running", { skip }, async (t) => {
  cleanRegistry(t);
  const removable = await removableGateway(t);
  const { id } = removable.gateway;
  const release = await holdSignInStep(t, removable.gateway);

  const removed = core.deleteOwnedAppsGateway(id, { kind: "operator" });
  await waitFor(async () => (await core.readAppsGatewayEvents(id, 1))[0]?.action === "stop", "the remove's stop");
  await waitFor(async () => (await core.readAppsGatewayOwner(id))?.ownerPid === process.pid, "the remove's claim");
  const outcomes = await Promise.allSettled([core.superviseAppsGateway(id), core.haltAppsGateway(id)]);
  await release();
  await removed;

  for (const outcome of outcomes) assert.match(String(outcome.reason?.message), /This gateway is being removed\./);
  await assertNothingLeft(removable);
});

test("deleteOwnedAppsGateway is refused for a gateway another LLM Router owns, and deletes nothing", { skip }, async (t) => {
  const { document, gateway, refs } = await ownedGateway(t);
  mkdirSync(gateway.stateDir, { recursive: true });
  const other = await liveSleep(t);
  await core.claimAppsGateway(gateway.id, other);

  await assert.rejects(core.deleteOwnedAppsGateway(gateway.id), new RegExp(`Another LLM Router, pid ${other.pid}`));

  assert.equal((await core.loadAppConfig()).appsGateways.some(({ id }) => id === gateway.id), true);
  assert.deepEqual((await core.readActiveAppsGatewayVersion(gateway.id)).document, document);
  for (const ref of refs) assert.equal(await core.loadPersistedSecret(ref), `value-of-${ref}`);
  assert.equal((await core.readAppsGatewayOwner(gateway.id)).ownerPid, other.pid);
  assert.equal(existsSync(gateway.stateDir), true);
});

test("deleteOwnedAppsGateway over a gateway left running by an LLM Router that has quit ends that gateway before the folder goes", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  await startOrphan(t, owned);

  await core.deleteOwnedAppsGateway(owned.gateway.id);

  assert.deepEqual(gatewayPids(owned.configFile), []);
  assert.equal(existsSync(owned.gateway.stateDir), false);
  assert.equal(await core.readAppsGatewayOwner(owned.gateway.id), undefined);
});

test("with the gateways folder replaced by a symbolic link the delete is refused, and nothing under the link's target is removed", { skip }, async (t) => {
  const { gateway } = await ownedGateway(t);
  const gatewaysDir = path.dirname(gateway.stateDir);
  const target = mkdtempSync(path.join(testTempRoot, "apps-gateway-registry-link-"));
  const kept = path.join(target, gateway.id, "keep.txt");
  mkdirSync(path.dirname(kept), { recursive: true });
  writeFileSync(kept, "keep");
  const moved = `${gatewaysDir}.moved`;
  if (existsSync(gatewaysDir)) renameSync(gatewaysDir, moved);
  symlinkSync(target, gatewaysDir);
  t.after(() => {
    rmSync(gatewaysDir);
    if (existsSync(moved)) renameSync(moved, gatewaysDir);
  });

  await assert.rejects(core.deleteOwnedAppsGateway(gateway.id), /symbolic link/);

  assert.equal(readFileSync(kept, "utf8"), "keep");
  assert.equal((await core.loadAppConfig()).appsGateways.some(({ id }) => id === gateway.id), true);
});

for (const order of ["the start first", "the stop first"]) {
  test(`a start and a stop called together for a gateway with no supervisor, ${order}, share one supervisor`, { skip }, async (t) => {
    cleanRegistry(t);
    const owned = await ownedGateway(t);
    const { id } = owned.gateway;
    const acts = order === "the start first" ? [core.superviseAppsGateway(id), core.haltAppsGateway(id)] : [core.haltAppsGateway(id), core.superviseAppsGateway(id)];

    const outcomes = await Promise.allSettled(acts);

    for (const outcome of outcomes) assert.equal(outcome.status, "fulfilled", String(outcome.reason?.message));
    await core.haltAppsGateway(id);
    await pastFirstRestart();
    assert.deepEqual(gatewayPids(owned.configFile), []);
  });
}

test("once a quit began, no start adds or starts a supervisor until the host is marked running again", { skip }, async (t) => {
  cleanRegistry(t);
  const owned = await ownedGateway(t);
  const { id } = owned.gateway;

  const inFlight = core.superviseAppsGateway(id).catch((error) => error);
  await core.stopOwnedAppsGateways({ desktop: true });
  await inFlight;
  await core.startOwnedAppsGateways([owned.gateway]);
  await assert.rejects(core.superviseAppsGateway(id), /LLM Router is stopping\./);
  await pastFirstRestart();
  assert.deepEqual(gatewayPids(owned.configFile), []);

  core.markAppsGatewayHostRunning();
  await core.startOwnedAppsGateways([owned.gateway]);
  assert.equal(gatewayPids(owned.configFile).length, 1);
});

test("a quit with an unreadable config still stops each gateway by its supervisor's own record", { skip }, async (t) => {
  cleanRegistry(t);
  const owned = await ownedGateway(t);
  await core.startOwnedAppsGateways([owned.gateway]);
  assert.equal(gatewayPids(owned.configFile).length, 1);
  const database = core.createBetterSqliteDatabase(core.APP_CONFIG_DB_FILE);
  const { value_json: stored } = database.prepare("SELECT value_json FROM app_config WHERE key = 'default'").get();
  database.prepare("UPDATE app_config SET value_json = ? WHERE key = 'default'").run("{not json");
  try {
    await core.stopOwnedAppsGateways({ desktop: true });
  } finally {
    database.prepare("UPDATE app_config SET value_json = ? WHERE key = 'default'").run(stored);
    database.close();
  }

  assert.deepEqual(gatewayPids(owned.configFile), []);
});

test("the process read shows no log tail, and says why, when a secret to hide is missing or the version cannot be read", { skip }, async (t) => {
  const { gateway, refs } = await ownedGateway(t);
  mkdirSync(gateway.stateDir, { recursive: true });
  writeFileSync(path.join(gateway.stateDir, "gateway.log"), `{"seen":"value-of-${refs[1]}"}\n`);
  const shown = await core.readAppsGatewayProcess({ gatewayId: gateway.id });
  assert.deepEqual(shown.tail, ['{"seen":"[hidden]"}']);
  assert.equal(shown.tailWithheld, undefined);

  await core.deletePersistedSecret(refs[1]);
  const missing = await core.readAppsGatewayProcess({ gatewayId: gateway.id });
  assert.deepEqual({ tail: missing.tail, tailWithheld: missing.tailWithheld }, { tail: [], tailWithheld: true });

  const database = core.createBetterSqliteDatabase(core.APP_CONFIG_DB_FILE);
  t.after(() => database.close());
  database.prepare("UPDATE apps_gateway_versions SET sha256 = ? WHERE gateway_id = ?").run("0".repeat(64), gateway.id);
  await core.recordAppsGatewayEvent(gateway.id, { action: "stop", actor: { kind: "operator" }, at: new Date().toISOString(), outcome: "No gateway was running." });
  const unreadable = await core.readAppsGatewayProcess({ gatewayId: gateway.id });
  assert.deepEqual({ tail: unreadable.tail, tailWithheld: unreadable.tailWithheld }, { tail: [], tailWithheld: true });
  assert.equal(unreadable.process.state, "stopped");
  assert.equal(unreadable.events.length, 1);
});

test("the process read answers no loopback for a document that needs none, and the newest 10 events", { skip }, async (t) => {
  const { gateway } = await ownedGateway(t);
  for (let index = 0; index < 12; index += 1) {
    await core.recordAppsGatewayEvent(gateway.id, { action: "stop", actor: { kind: "operator" }, at: new Date(Date.UTC(2026, 0, 1, 0, 0, index)).toISOString(), outcome: `event ${index}` });
  }

  const view = await core.readAppsGatewayProcess({ gatewayId: gateway.id });

  assert.equal(view.loopbackAllowed, false);
  assert.equal(view.events.length, 10);
});

test("the activity read refuses a remote gateway whatever the kind, and an unknown kind of an owned one", { skip }, async (t) => {
  const remote = { id: randomUUID(), mode: "remote", name: "Remote", url: `http://127.0.0.1:${await reserveLoopbackPort()}` };
  await storeRecord(remote);
  t.after(() => core.removeAppsGateway(remote.id));
  await assert.rejects(core.readAppsGatewayActivity({ gatewayId: remote.id, kind: "nonsense" }), { message: "This gateway is not run by LLM Router." });

  const { gateway } = await ownedGateway(t);
  await assert.rejects(core.readAppsGatewayActivity({ gatewayId: gateway.id, kind: "nonsense" }), { message: "The kind must be one of sign-in, request, refused, caps." });
});

test("the activity read hides each secret, and withholds every event when a secret to hide is missing", { skip }, async (t) => {
  const { gateway, refs } = await ownedGateway(t);
  mkdirSync(gateway.stateDir, { recursive: true });
  writeFileSync(path.join(gateway.stateDir, "gateway.log"), [
    '{"severity":"INFO","time":"2026-12-03T20:03:43.119Z","message":"migration 1 applied"}',
    `{"ts":"2026-12-03T20:07:51.567Z","evt":"session.refresh","result":"fail","err":"seen value-of-${refs[1]}"}`,
    ""
  ].join("\n"));

  assert.deepEqual(await core.readAppsGatewayActivity({ gatewayId: gateway.id, kind: "refused" }), {
    events: [{ at: "2026-12-03T20:07:51.567Z", evt: "session.refresh", fields: { err: "seen [hidden]", result: "fail" } }],
    oldestAt: "2026-12-03T20:07:51.567Z"
  });
  assert.deepEqual((await core.readAppsGatewayActivity({ gatewayId: gateway.id, kind: "sign-in" })).events, []);

  await core.deletePersistedSecret(refs[1]);
  assert.deepEqual(await core.readAppsGatewayActivity({ gatewayId: gateway.id }), { events: [], withheld: true });
});

test("the activity read returns at most 200 events, the newest, and says there are more", { skip }, async (t) => {
  const { gateway } = await ownedGateway(t);
  mkdirSync(gateway.stateDir, { recursive: true });
  const lines = Array.from({ length: 201 }, (_, index) => JSON.stringify({ evt: "inference", status: 200, ts: new Date(Date.UTC(2026, 11, 3, 21, 0, index)).toISOString() }));
  writeFileSync(path.join(gateway.stateDir, "gateway.log"), `${lines.join("\n")}\n`);

  const { events, more } = await core.readAppsGatewayActivity({ gatewayId: gateway.id });
  assert.equal(more, true);
  assert.equal(events.length, 200);
  assert.equal(events[0].at, JSON.parse(lines[200]).ts);
  assert.equal(events[199].at, JSON.parse(lines[1]).ts);
});

test("an owned gateway asked for with a trailing slash on its address still reads as its process", { skip }, async (t) => {
  const { gateway } = await ownedGateway(t);
  assert.deepEqual(await core.readListedAppsGatewayStatus(`${gateway.url}/`), { state: "stopped" });
});

test("a start by a held session is the person's, named by the session's own e-mail before the token's", { skip }, async (t) => {
  cleanRegistry(t);
  const { gateway } = await ownedGateway(t);
  const claims = Buffer.from(JSON.stringify({ email: "token@example.com", sub: "user-1" })).toString("base64url");
  const session = { accessToken: `header.${claims}.signature`, email: "own@example.com", expiresAt: Math.floor(Date.now() / 1000) + 3600, gatewayUrl: gateway.url, models: [] };

  await core.startAppsGatewayProcess({ gatewayId: gateway.id }, async () => ({ gateway, session }));

  const [started] = await core.readAppsGatewayEvents(gateway.id, 1);
  assert.deepEqual(started.actor, { email: "own@example.com", kind: "person", sub: "user-1" });
});

test("removeOwnedAppsGatewayRecord answers the other keys and the other gateways", { skip }, async (t) => {
  cleanRegistry(t);
  const removed = await ownedGateway(t);
  const kept = await ownedGateway(t);
  const keptKeyId = randomUUID();
  await core.updatePersistedApiKeys((current) => [...current, { createdAt: new Date().toISOString(), id: keptKeyId, key: `sk-llmr-${randomUUID()}`, name: "Kept" }]);

  const answer = await core.removeOwnedAppsGatewayRecord({ gatewayId: removed.gateway.id }, async () => ({ gateway: removed.gateway, session: undefined }));

  assert.ok(answer.apiKeys.some(({ id }) => id === keptKeyId));
  assert.ok(answer.gateways.some(({ id }) => id === kept.gateway.id));
  assert.equal(answer.gateways.some(({ id }) => id === removed.gateway.id), false);
});

test("setAppsGatewayOnQuit writes stop as stop, and changes only the gateway it names", { skip }, async (t) => {
  const named = await ownedGateway(t);
  const other = await ownedGateway(t, { onQuit: "leave" });

  const answer = await core.setAppsGatewayOnQuit(named.gateway.id, "stop");

  assert.equal(answer.find(({ id }) => id === named.gateway.id).onQuit, "stop");
  assert.equal(answer.find(({ id }) => id === other.gateway.id).onQuit, "leave");
  const stored = (await core.loadPersistedAppConfig()).appsGateways;
  assert.equal(stored.find(({ id }) => id === named.gateway.id).onQuit, "stop");
  assert.equal(stored.find(({ id }) => id === other.gateway.id).onQuit, "leave");
});

test("the desktop app adds a supervisor to a remote gateway and lists it, with no supervisor API", async (t) => {
  const { desktopAppsGatewayAdminTarget } = await import("@llmr/core/agents/claude-apps-gateway/desktop.ts");
  const { id } = (await core.addAppsGateway({ name: `Remote ${randomUUID()}`, url: `http://127.0.0.1:${await reserveLoopbackPort()}` })).at(-1);
  t.after(() => core.removeAppsGateway(id));
  const request = { gatewayId: id, name: "edge-1" };

  const added = await core.addAppsGatewaySupervisorRecord(request, () => desktopAppsGatewayAdminTarget(request));

  assert.match(added.token, /^llmr-sup-/);
  const listed = await core.readAppsGatewaySupervisorList({ gatewayId: id }, null);
  assert.equal(listed.api, null);
  assert.deepEqual(listed.supervisors.map(({ name }) => name), ["edge-1"]);
  assert.deepEqual(listed.events.map(({ action, basis }) => ({ action, basis })), [{ action: "supervisor-add", basis: "first-supervisor" }]);
});

test("the check from outside skips both session checks for an expired session, and asks with a live one", async () => {
  const gateway = { url: `http://127.0.0.1:${await reserveLoopbackPort()}` };
  const session = (expiresAt) => ({ accessToken: "header.e30.signature", expiresAt, gatewayUrl: gateway.url, models: [] });
  const now = Math.floor(Date.now() / 1000);
  const expired = await core.checkAppsGatewayFromOutsideRecord(async () => ({ gateway, session: session(now - 10) }));
  assert.deepEqual(expired.slice(1).map(({ name, ok }) => ({ name, ok })), [{ name: "models", ok: "skipped" }, { name: "admin", ok: "skipped" }]);
  const live = await core.checkAppsGatewayFromOutsideRecord(async () => ({ gateway, session: session(now + 3600) }));
  assert.deepEqual(live.slice(1).map(({ name, ok }) => ({ name, ok })), [{ name: "models", ok: false }, { name: "admin", ok: false }]);
});

test("the supervisors' list holds the 20 newest events, newest first", async (t) => {
  const { id } = (await core.addAppsGateway({ name: `Remote ${randomUUID()}`, url: `https://gw-${randomUUID()}.example.test` })).at(-1);
  t.after(() => core.removeAppsGateway(id));
  for (let index = 0; index < 25; index += 1) {
    await core.recordAppsGatewayEvent(id, { action: "cancel", actor: { kind: "operator" }, at: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString(), outcome: `event ${index}` });
  }
  const { events } = await core.readAppsGatewaySupervisorList({ gatewayId: id }, null);
  assert.deepEqual(events.map(({ outcome }) => outcome), Array.from({ length: 20 }, (_, index) => `event ${24 - index}`));
});
