import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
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
    activeVersion: 1,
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
    listen: { host: "127.0.0.1", port },
    oidc: { clientId: "llmr", clientSecretRef: refs[0], issuer: "https://idp.example.com" },
    session: { jwtSecretRef: refs[1] },
    store: { postgresUrlRef: refs[2] },
    upstream: { apiKeyRef: refs[3], kind: "anthropic" }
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

// This file's supervisors are let go of, so the next test starts from an empty registry.
function cleanRegistry(t) {
  t.after(() => core.stopOwnedAppsGateways({ desktop: true }));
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
  const child = core.spawnAppsGateway(fakeBinary, gateway, core.appsGatewayEnv(gateway, {}, process.env, { loopback: false }), configFile);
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

test("deleteOwnedAppsGateway leaves no process, record, key, version, secret, row, sign-in or folder", { skip }, async (t) => {
  cleanRegistry(t);
  const forwarderKeyId = randomUUID();
  await core.updatePersistedApiKeys((current) => [...current, { createdAt: new Date().toISOString(), id: forwarderKeyId, key: `sk-llmr-${randomUUID()}`, name: "Forwarder" }]);
  const owned = await ownedGateway(t, { forwarderKeyId });
  const { gateway, refs } = owned;
  await core.superviseAppsGateway(gateway.id);
  core.persistClaudeAppsGatewaySession({
    accessToken: "stored-token",
    expiresAt: Math.floor(Date.now() / 1000) + 3600,
    gatewayUrl: gateway.url,
    models: [],
    sourceFile: core.claudeAppsGatewaySessionFile(gateway.url)
  });
  const handle = core.keepAppsGatewayAdminSession({ accessToken: "web-token", expiresAt: Math.floor(Date.now() / 1000) + 3600, gatewayUrl: gateway.url, models: [] });

  await core.deleteOwnedAppsGateway(gateway.id, { kind: "operator" });

  assert.deepEqual(gatewayPids(owned.configFile), []);
  assert.equal((await core.loadAppConfig()).appsGateways.some(({ id }) => id === gateway.id), false);
  assert.equal((await core.loadPersistedApiKeys()).some(({ id }) => id === forwarderKeyId), false);
  assert.equal(await core.readActiveAppsGatewayVersion(gateway.id), undefined);
  for (const ref of refs) assert.equal(await core.loadPersistedSecret(ref), undefined);
  assert.equal(await core.readAppsGatewayOwner(gateway.id), undefined);
  assert.equal(existsSync(gateway.stateDir), false);
  assert.equal(core.readClaudeAppsGatewaySession(gateway.url), undefined);
  assert.equal(await core.resolveAppsGatewayAdminSession(handle, gateway.url), undefined);
  assert.deepEqual((await core.readAppsGatewayEvents(gateway.id, 10)).map(({ action, actor }) => ({ action, actor })), [{ action: "remove", actor: { kind: "operator" } }]);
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
