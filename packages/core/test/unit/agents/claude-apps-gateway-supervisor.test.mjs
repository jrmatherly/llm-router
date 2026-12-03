import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";
import test from "node:test";
import { renderAppsGatewayConfig } from "@llmr/core/agents/claude-apps-gateway/supervisor/document.ts";
import { appsGatewayEnv, spawnAppsGateway } from "@llmr/core/agents/claude-apps-gateway/supervisor/gateway-process.ts";
import { claimAppsGateway, readAppsGatewayOwner, recordAppsGatewayProcess } from "@llmr/core/agents/claude-apps-gateway/supervisor/ownership.ts";
import { findGatewayProcesses, isSameProcess, readProcessIdentity } from "@llmr/core/agents/claude-apps-gateway/supervisor/process-identity.ts";
import { createAppsGatewaySupervisor } from "@llmr/core/agents/claude-apps-gateway/supervisor/supervisor.ts";
import { appsGatewaySecretRef, readAppsGatewayEvents, writeAppsGatewayVersion } from "@llmr/core/agents/claude-apps-gateway/supervisor/versions.ts";
import { appsGatewayStateDir } from "@llmr/core/config/config.ts";
import { replacePersistedSecret } from "@llmr/core/config/config-repository.ts";
import { writeFakeAppsGateway } from "../../support/fake-apps-gateway.mjs";
import { reserveLoopbackPort } from "../../support/loopback-listener.mjs";
import { testTempRoot } from "../../support/test-temp-dir.mjs";

const skip = process.platform === "win32";
const timings = { readinessLimitMs: 10_000, readinessPollMs: 20, stopLimitMs: 5_000 };
const fakeBinary = skip ? "" : writeFakeAppsGateway(path.join(testTempRoot, `apps-gateway-supervisor-${randomUUID()}`));
// An owner pid with a start time no process has, so a claim over it takes the row.
const deadOwner = { pid: process.pid, start: "Thu Jan  1 00:00:00 1970" };

async function waitFor(read, what) {
  for (let i = 0; i < 250; i += 1) {
    const value = read();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`timed out waiting for ${what}`);
}

async function ownedGateway(t, { forwarderKeyId, upstream } = {}) {
  const id = randomUUID();
  const port = await reserveLoopbackPort();
  const gateway = {
    activeVersion: 1,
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
    listen: { host: "127.0.0.1", port },
    oidc: { clientId: "llmr", clientSecretRef: refs[0], issuer: "https://idp.example.com" },
    session: { jwtSecretRef: refs[1] },
    store: { postgresUrlRef: refs[2] },
    upstream: upstream ?? { apiKeyRef: refs[3], kind: "anthropic" }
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
  const child = spawnAppsGateway(fakeBinary, gateway, appsGatewayEnv(gateway, {}, process.env, { loopback: false }), configFile);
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

function gatewayPids(configFile) {
  return findGatewayProcesses(configFile).map(({ pid }) => pid);
}

function supervise(gateway, overrides = {}) {
  return createAppsGatewaySupervisor(gateway, { timings: { ...timings, ...overrides } });
}

test("a start reaches running, records the pid, and writes the last good file", { skip }, async (t) => {
  const { configFile, gateway, port } = await ownedGateway(t);
  const supervisor = supervise(gateway);

  await supervisor.start();

  const snapshot = supervisor.snapshot();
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
  assert.equal(supervisor.snapshot().state, "stopped");
});

test("a supervisor started over a live orphan its row names adopts it: one process, the same pid", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const orphan = await startOrphan(t, owned);
  await claimAppsGateway(owned.gateway.id, deadOwner);
  await recordAppsGatewayProcess(owned.gateway.id, orphan.pid, orphan.start, deadOwner);
  const supervisor = supervise(owned.gateway);

  await supervisor.start();

  assert.equal(supervisor.snapshot().state, "running");
  assert.equal(supervisor.snapshot().pid, orphan.pid);
  assert.deepEqual(gatewayPids(owned.configFile), [orphan.pid]);
  assert.equal((await readAppsGatewayOwner(owned.gateway.id)).ownerPid, process.pid);
});

test("a gateway running with no row naming it is adopted, not doubled", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const orphan = await startOrphan(t, owned);
  const supervisor = supervise(owned.gateway);

  await supervisor.start();

  assert.equal(supervisor.snapshot().pid, orphan.pid);
  assert.deepEqual(gatewayPids(owned.configFile), [orphan.pid]);
  assert.equal((await readAppsGatewayOwner(owned.gateway.id)).gatewayPid, orphan.pid);
});

test("a row naming a live sleep starts a new gateway, and the sleep is still alive after stop()", { skip }, async (t) => {
  const { configFile, gateway } = await ownedGateway(t);
  const sleep = spawn("/bin/sleep", ["60"], { stdio: "ignore" });
  t.after(() => sleep.kill("SIGKILL"));
  const identity = await waitFor(() => {
    const read = readProcessIdentity(sleep.pid);
    return read?.command.includes("sleep") ? read : undefined;
  }, "the sleep's command line");
  await claimAppsGateway(gateway.id, deadOwner);
  await recordAppsGatewayProcess(gateway.id, sleep.pid, identity.start, deadOwner);
  const supervisor = supervise(gateway);

  await supervisor.start();
  const { pid } = supervisor.snapshot();
  assert.notEqual(pid, sleep.pid);
  assert.deepEqual(gatewayPids(configFile), [pid]);

  await supervisor.stop();
  assert.deepEqual(gatewayPids(configFile), []);
  assert.ok(isSameProcess(sleep.pid, identity.start));
});

test("stop({ leaveRunning: true }) leaves the process and the row", { skip }, async (t) => {
  const { configFile, gateway } = await ownedGateway(t);
  const supervisor = supervise(gateway);
  await supervisor.start();
  const { pid } = supervisor.snapshot();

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
  const supervisor = supervise(gateway, { stopLimitMs: 300 });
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
  const supervisor = supervise(gateway);

  const starting = supervisor.start();
  await supervisor.stop();
  await starting;

  assert.deepEqual(gatewayPids(configFile), []);
  assert.equal(supervisor.snapshot().state, "stopped");
  assert.equal(await readAppsGatewayOwner(gateway.id), undefined);
});

test("a port another server holds ends in crashed, and nothing is spawned", { skip }, async (t) => {
  const { configFile, gateway, port } = await ownedGateway(t);
  const server = createServer();
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  t.after(() => server.close());
  const supervisor = supervise(gateway);

  await supervisor.start();

  assert.equal(supervisor.snapshot().state, "crashed");
  assert.deepEqual(gatewayPids(configFile), []);
  assert.equal(existsSync(path.join(gateway.stateDir, "gateway.log")), false);
  assert.match((await readAppsGatewayEvents(gateway.id, 1))[0].outcome, /port .*in use/i);
});

test("two start() calls spawn once", { skip }, async (t) => {
  const { configFile, gateway } = await ownedGateway(t);
  const supervisor = supervise(gateway);

  await Promise.all([supervisor.start(), supervisor.start()]);
  await supervisor.start();

  assert.equal(gatewayPids(configFile).length, 1);
  assert.equal((await readAppsGatewayEvents(gateway.id, 10)).length, 1);
});

test("a start with the forwarding key gone spawns nothing", { skip }, async (t) => {
  const { configFile, gateway } = await ownedGateway(t, { forwarderKeyId: randomUUID(), upstream: { kind: "llmr" } });
  const supervisor = supervise(gateway);

  await supervisor.start();

  assert.equal(supervisor.snapshot().state, "crashed");
  assert.deepEqual(gatewayPids(configFile), []);
  assert.equal(existsSync(path.join(gateway.stateDir, "gateway.log")), false);
  assert.equal((await readAppsGatewayEvents(gateway.id, 1))[0].outcome, "The API key this gateway forwards with was deleted.");
});

test("stop() by a supervisor that never started the gateway, over a row with no pid and a live gateway, ends that gateway", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  await startOrphan(t, owned);
  await claimAppsGateway(owned.gateway.id);
  assert.equal((await readAppsGatewayOwner(owned.gateway.id)).gatewayPid, undefined);

  await supervise(owned.gateway).stop();

  assert.deepEqual(gatewayPids(owned.configFile), []);
  assert.equal(await readAppsGatewayOwner(owned.gateway.id), undefined);
});

test("each start, stop and adoption leaves its event with the actor it was given", { skip }, async (t) => {
  const { configFile, gateway } = await ownedGateway(t);
  const person = { email: "a@example.com", kind: "person", sub: "s-1" };
  const first = supervise(gateway);
  await first.start({ kind: "operator" });
  await first.stop({ actor: person, leaveRunning: true });
  const second = supervise(gateway);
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
