import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer as createHttpServer } from "node:http";
import { createServer } from "node:net";
import path from "node:path";
import test from "node:test";
import { writeFakeAppsGateway } from "../../support/fake-apps-gateway.mjs";
import { reserveLoopbackPort } from "../../support/loopback-listener.mjs";
import { testTempRoot } from "../../support/test-temp-dir.mjs";

const skip = process.platform === "win32";
// The modules that read the home are imported once it is set, because a bundled file is given a home of its own at load.
const home = mkdtempSync(path.join(testTempRoot, "apps-gateway-publish-"));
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
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/document.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/gateway-process.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/ownership.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/process-identity.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/publish.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/registry.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/supervisors.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/versions.ts")),
    ...(await import("@llmr/core/config/config.ts")),
    ...(await import("@llmr/core/config/config-repository.ts")),
    ...(await import("@llmr/core/config/constants.ts")),
    ...(await import("@llmr/core/storage/sqlite-native.ts"))
  };
  assert.ok(path.resolve(core.APP_CONFIG_DB_FILE).startsWith(home), "the config database lives in this file's home");
});
const fakeBinary = skip ? "" : writeFakeAppsGateway(path.join(testTempRoot, `apps-gateway-publish-${randomUUID()}`));
// An owner pid with a start time no process has, so a claim over it takes the row.
const deadOwner = { pid: process.pid, start: "Thu Jan  1 00:00:00 1970" };
const operator = { actor: { kind: "operator" }, basis: "admin" };
const ready = { fake: { mode: "ready" } };
const exits = { fake: { mode: "exit" } };
const missingClientSecret = "The secret behind APPS_GATEWAY_OIDC_CLIENT_SECRET is missing.";
const signedOutChecks = [
  { detail: "/v1/models with no token answered 401.", name: "reachable", ok: true },
  { detail: "No one is signed in.", name: "models", ok: "skipped" },
  { detail: "No one is signed in.", name: "admin", ok: "skipped" }
];

async function waitFor(read, what) {
  for (let i = 0; i < 250; i += 1) {
    const value = await read();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`timed out waiting for ${what}`);
}

// A listed owned gateway with its secrets and version 1, and a registry left empty after the test. Every process on its
// two config files is killed afterwards.
async function ownedGateway(t) {
  const id = randomUUID();
  const port = await reserveLoopbackPort();
  const gateway = { binaryPath: fakeBinary, id, mode: "owned", name: "Test", stateDir: core.appsGatewayStateDir(id), url: `http://127.0.0.1:${port}` };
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
  await core.updatePersistedAppConfig((current) => ({ ...current, appsGateways: [...(current?.appsGateways ?? []), gateway] }));
  const configFile = path.join(gateway.stateDir, "gateway.yaml");
  const trialConfig = path.join(gateway.stateDir, "trial", "gateway.yaml");
  t.after(async () => {
    await core.stopOwnedAppsGateways({ desktop: true });
    core.markAppsGatewayHostRunning();
    for (const file of [configFile, trialConfig]) {
      for (const { pid } of core.findGatewayProcesses(file)) {
        try {
          process.kill(pid, "SIGKILL");
        } catch {}
      }
    }
    await core.removeAppsGateway(id);
  });
  return { configFile, document, gateway, id, port, refs, trialConfig };
}

function fieldsOf({ adminGroups, autoIncludeBuiltinModels, drainSeconds, extra, oidc, session }) {
  return { adminGroups, autoIncludeBuiltinModels, drainSeconds, extra, oidc: { allowedEmailDomains: oidc.allowedEmailDomains, allowedGroups: oidc.allowedGroups, clientId: oidc.clientId, issuer: oidc.issuer }, ttlHours: session.ttlHours };
}

// Saved as the editor would: over the draft when there is one, else the active version, with the time it loaded.
async function saveDraft(id, document, { fields = {}, secrets } = {}) {
  const versions = await core.listAppsGatewayVersions(id);
  const loaded = versions.find(({ state }) => state === "draft") ?? versions.find(({ state }) => state === "active");
  return core.saveAppsGatewayDraft({ fields: { ...fieldsOf(document), ...fields }, gatewayId: id, ...(secrets ? { secrets } : {}), updatedAt: loaded.updatedAt });
}

// An owned gateway's publish never asks the remote resolver.
const remoteResolverUnused = async () => {
  throw new Error("An owned gateway's publish asked the remote resolver.");
};

function publish(id, draft, resolvePublisher = async () => operator, request = {}) {
  return core.publishAppsGatewayVersion(id, { number: draft.number, updatedAt: draft.updatedAt, ...request }, resolvePublisher, remoteResolverUnused);
}

async function stateOf(id, number) {
  return (await core.readAppsGatewayVersion(id, number)).state;
}

async function publishEvents(id) {
  return (await core.readAppsGatewayEvents(id, 50)).filter(({ action }) => action === "publish" || action === "rollback");
}

function gatewayPids(configFile) {
  return core.findGatewayProcesses(configFile).map(({ pid }) => pid);
}

function snapshot({ gateway }) {
  return core.appsGatewayProcessSnapshot(gateway);
}

// The event's detail, from the stored text of the version as the publish read it.
function detail(document, result) {
  return JSON.stringify({ document: createHash("sha256").update(JSON.stringify(document)).digest("hex"), result });
}

// Longer than any test, so a restart a test reads as due never runs during it, however slow the machine.
function holdRestarts(t, timings = {}) {
  core.setAppsGatewaySupervisorTimings({ backoffBaseMs: 600_000, backoffMaxMs: 600_000, ...timings });
  t.after(() => core.setAppsGatewaySupervisorTimings());
}

async function crashedWithRestartDue(owned) {
  const { pid } = await core.superviseAppsGateway(owned.id);
  process.kill(pid, "SIGKILL");
  return waitFor(async () => {
    const now = await snapshot(owned);
    return now.state === "crashed" && now.nextStartAt !== undefined ? now : undefined;
  }, "a restart pending");
}

// A gateway left by an LLM Router that has quit, its row naming a dead owner and `version`.
async function startOrphan(t, { configFile, document, gateway, port }, version) {
  mkdirSync(gateway.stateDir, { recursive: true });
  writeFileSync(configFile, core.renderAppsGatewayConfig(document, {}).yaml);
  const files = core.appsGatewayFiles(gateway.stateDir);
  const child = core.spawnAppsGateway(fakeBinary, files, core.appsGatewayEnv(files, {}, process.env, { loopback: false }));
  child.unref();
  t.after(() => {
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {}
  });
  const identity = await waitFor(() => core.findGatewayProcesses(configFile)[0], "the orphan's command line");
  await waitFor(() => fetch(`http://127.0.0.1:${port}/readyz`).then((response) => response.ok, () => false), "the orphan to be ready");
  await core.claimAppsGateway(gateway.id, deadOwner);
  if (version !== undefined) await core.recordAppsGatewaySpawn(gateway.id, { drainSeconds: 25, version }, deadOwner);
  await core.recordAppsGatewayProcess(gateway.id, identity.pid, identity.start, deadOwner);
  return identity;
}

// A trial process a publish cut short left behind on the trial's config file.
async function leaveTrial({ document, trialConfig }) {
  const trialDir = path.dirname(trialConfig);
  mkdirSync(trialDir, { recursive: true });
  writeFileSync(trialConfig, core.renderAppsGatewayConfig(document, { port: await reserveLoopbackPort() }).yaml);
  const files = core.appsGatewayFiles(trialDir);
  core.spawnAppsGateway(fakeBinary, files, core.appsGatewayEnv(files, {}, process.env, { loopback: false })).unref();
  return waitFor(() => core.findGatewayProcesses(trialConfig)[0], "the left trial's command line");
}

let planted = 0;

// A fault planted in the store: the write that `when` names aborts.
function plantTrigger(t, when) {
  const database = core.createBetterSqliteDatabase(core.APP_CONFIG_DB_FILE);
  planted += 1;
  const name = `planted_${planted}`;
  database.exec(`CREATE TRIGGER ${name} ${when} BEGIN SELECT RAISE(ABORT, 'planted fault'); END`);
  t.after(() => {
    database.exec(`DROP TRIGGER IF EXISTS ${name}`);
    database.close();
  });
}

// The change of this gateway's version to `state` aborts.
function plantFault(t, id, state) {
  plantTrigger(t, `BEFORE UPDATE OF state ON apps_gateway_versions WHEN NEW.gateway_id = '${id}' AND NEW.state = '${state}'`);
}

function plantEventFault(t, id, action) {
  plantTrigger(t, `BEFORE INSERT ON apps_gateway_events WHEN NEW.gateway_id = '${id}' AND NEW.action = '${action}'`);
}

function plantBinaryVersionFault(t, id) {
  plantTrigger(t, `BEFORE UPDATE OF binary_version ON apps_gateway_versions WHEN NEW.gateway_id = '${id}'`);
}

// The stored hash of the version no longer matches, so every read of it fails.
function corruptVersion(id, number) {
  const database = core.createBetterSqliteDatabase(core.APP_CONFIG_DB_FILE);
  try {
    database.prepare("UPDATE apps_gateway_versions SET sha256 = ? WHERE gateway_id = ? AND number = ?").run("0".repeat(64), id, number);
  } finally {
    database.close();
  }
}

function quietWarnings(t) {
  return t.mock.method(console, "warn", () => {});
}

// A live process that is not this one, to own a gateway's row as another LLM Router would.
async function otherOwner(t) {
  const sleep = spawn("/bin/sleep", ["60"], { stdio: "ignore" });
  t.after(() => sleep.kill("SIGKILL"));
  const identity = await waitFor(() => {
    const read = core.readProcessIdentity(sleep.pid);
    return read?.command.includes("sleep") ? read : undefined;
  }, "the sleep's command line");
  return { pid: sleep.pid, start: identity.start };
}

const notCalled = async () => {
  throw new Error("The resolver was called.");
};

test("a good draft on a running gateway is published: restarted, active, the old version superseded, one publish event with its basis, detail and the binary it started", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { configFile, id } = owned;
  const { pid } = await core.superviseAppsGateway(id);
  const draft = await saveDraft(id, owned.document, { fields: { extra: ready } });
  const person = { actor: { email: "ada@example.com", kind: "person" }, basis: "no-admin-group" };

  const answer = await publish(id, draft, async () => person);

  assert.deepEqual(answer, { checks: signedOutChecks, outcome: "published", restarted: true, version: 2 });
  const now = await snapshot(owned);
  assert.equal(now.state, "running");
  assert.notEqual(now.pid, pid);
  assert.deepEqual(gatewayPids(configFile), [now.pid]);
  assert.equal(readFileSync(configFile, "utf8"), core.renderAppsGatewayConfig(draft.document, {}).yaml);
  assert.equal(await stateOf(id, 2), "active");
  assert.equal(await stateOf(id, 1), "superseded");
  assert.equal((await core.readAppsGatewayVersion(id, 2)).binaryVersion, "2.1.334 (Claude Code)");
  assert.equal((await core.readAppsGatewayOwner(id)).version, 2);
  const events = await publishEvents(id);
  assert.deepEqual(events, [{
    action: "publish",
    actor: person.actor,
    at: events[0].at,
    basis: "no-admin-group",
    detail: detail(draft.document, "published"),
    outcome: `Published version 2. Running, pid ${now.pid}. Started ${fakeBinary}.`,
    version: 2
  }]);

  assert.deepEqual(await publish(id, draft), { outcome: "refused", problems: ["Version 2 is active, and only the draft is published. Copy it into the draft to publish it again."] });
  assert.equal((await publishEvents(id)).length, 1);
});

function signedIn({ gateway }) {
  return async () => ({ ...operator, session: { accessToken: "publisher-token", expiresAt: Date.now() + 3_600_000, gatewayUrl: gateway.url, models: [] } });
}

test("after a swap, with the publisher's session, the models and admin checks carry the gateway's status", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { id } = owned;
  await core.superviseAppsGateway(id);
  const draft = await saveDraft(id, owned.document, { fields: { extra: ready } });

  const answer = await publish(id, draft, signedIn(owned));

  assert.deepEqual(answer.checks, [
    { detail: "/v1/models with no token answered 401.", name: "reachable", ok: true },
    { detail: "/v1/models answered 200.", name: "models", ok: true },
    { detail: "The admin read answered 404.", name: "admin", ok: false }
  ]);
  assert.equal(await stateOf(id, 2), "active");
});

test("a 403 to the request with no token fails the reachable check, and a failed check leaves the version active", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { gateway, id } = owned;
  await core.superviseAppsGateway(id);
  writeFileSync(path.join(gateway.stateDir, "fake-answers"), JSON.stringify({ "/v1/models": 403, "/v1/organizations/spend_limits": 200 }));
  const draft = await saveDraft(id, owned.document, { fields: { extra: ready } });

  const answer = await publish(id, draft, signedIn(owned));

  assert.equal(answer.outcome, "published");
  assert.deepEqual(answer.checks, [
    { detail: "/v1/models with no token answered 403: an address rule blocks LLM Router.", name: "reachable", ok: false },
    { detail: "/v1/models answered 403.", name: "models", ok: false },
    { detail: "The admin read answered 200.", name: "admin", ok: true }
  ]);
  assert.equal(await stateOf(id, 2), "active");
  assert.equal(await stateOf(id, 1), "superseded");
  assert.equal((await snapshot(owned)).state, "running");
});

test("an answer other than 401 and 403 to the request with no token fails the reachable check", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { gateway, id } = owned;
  await core.superviseAppsGateway(id);
  writeFileSync(path.join(gateway.stateDir, "fake-answers"), JSON.stringify({ "/v1/models": 200 }));
  const draft = await saveDraft(id, owned.document, { fields: { extra: ready } });

  const answer = await publish(id, draft);

  assert.deepEqual(answer.checks[0], { detail: "/v1/models with no token answered 200.", name: "reachable", ok: false });
});

test("the models and admin checks carry the publisher's bearer", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { gateway, id } = owned;
  await core.superviseAppsGateway(id);
  writeFileSync(path.join(gateway.stateDir, "fake-answers"), JSON.stringify({
    "/v1/models": 401,
    "/v1/models Bearer publisher-token": 200,
    "/v1/organizations/spend_limits": 403,
    "/v1/organizations/spend_limits Bearer publisher-token": 200
  }));
  const draft = await saveDraft(id, owned.document, { fields: { extra: ready } });

  const answer = await publish(id, draft, signedIn(owned));

  assert.deepEqual(answer.checks, [
    { detail: "/v1/models with no token answered 401.", name: "reachable", ok: true },
    { detail: "/v1/models answered 200.", name: "models", ok: true },
    { detail: "The admin read answered 200.", name: "admin", ok: true }
  ]);
});

test("a check whose request fails gives that check its cause, and the publish stands with one published event and no fault", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { gateway, id } = owned;
  await core.superviseAppsGateway(id);
  writeFileSync(path.join(gateway.stateDir, "fake-answers"), JSON.stringify({ "/v1/models": "destroy" }));
  const draft = await saveDraft(id, owned.document, { fields: { extra: ready } });

  const answer = await publish(id, draft);

  assert.equal(answer.outcome, "published");
  assert.equal(answer.checks[0].ok, false);
  assert.match(answer.checks[0].detail, /^\/v1\/models with no token failed: fetch failed: \S/);
  assert.equal(await stateOf(id, 2), "active");
  assert.deepEqual((await publishEvents(id)).map((event) => JSON.parse(event.detail).result), ["published"]);
});

test("a preflight answers the binary's path and version, and the live gateway's version from its landing page when it can be read", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const binary = { binaryPath: fakeBinary, binaryVersion: "2.1.334 (Claude Code)" };

  assert.deepEqual(await core.preflightAppsGatewayVersion(owned.gateway, owned.document), binary);

  const landing = createHttpServer((request, response) => response.end(request.url === "/" ? "<footer>Version <b>2.1.333</b></footer>" : ""));
  await new Promise((resolve) => landing.listen(owned.port, "127.0.0.1", resolve));
  t.after(() => landing.close());
  assert.deepEqual(await core.preflightAppsGatewayVersion(owned.gateway, owned.document), { ...binary, liveVersion: "2.1.333" });
});

test("a draft with the active version's bytes is published with no restart, no checks and no trial, and the marker names the running process by the new number", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { id } = owned;
  const { pid } = await core.superviseAppsGateway(id);
  const draft = await saveDraft(id, owned.document);

  const answer = await publish(id, draft);

  assert.deepEqual(answer, { checks: [], outcome: "published", restarted: false, version: 2 });
  assert.equal((await snapshot(owned)).pid, pid);
  assert.equal(existsSync(path.dirname(owned.trialConfig)), false);
  assert.equal(await stateOf(id, 2), "active");
  const marker = await core.readAppsGatewayOwner(id);
  assert.deepEqual({ gatewayPid: marker.gatewayPid, version: marker.version }, { gatewayPid: pid, version: 2 });
  const [event] = await publishEvents(id);
  assert.equal(event.detail, detail(draft.document, "published"));
});

test("a draft that differs only in a secret's reference is trialled and swapped, not adopted", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { id } = owned;
  const { pid } = await core.superviseAppsGateway(id);
  const draft = await saveDraft(id, owned.document, { secrets: { clientSecret: "a new value" } });
  assert.equal(draft.sha256, (await core.readAppsGatewayVersion(id, 1)).sha256);

  const answer = await publish(id, draft);

  assert.equal(answer.restarted, true);
  assert.notEqual((await snapshot(owned)).pid, pid);
  assert.ok(existsSync(path.join(path.dirname(owned.trialConfig), "gateway.log")), "a trial ran");
});

test("a draft that changes only drainSeconds is trialled and swapped, not adopted", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { id } = owned;
  const { pid } = await core.superviseAppsGateway(id);
  const draft = await saveDraft(id, owned.document, { fields: { drainSeconds: 10 } });

  const answer = await publish(id, draft);

  assert.equal(answer.restarted, true);
  assert.notEqual((await snapshot(owned)).pid, pid);
  assert.ok(existsSync(path.join(path.dirname(owned.trialConfig), "gateway.log")), "a trial ran");
  assert.equal((await core.readAppsGatewayOwner(id)).drainSeconds, 10);
});

test("on a crashed gateway a draft with the active version's bytes is trialled and started, and the event names the binary", { skip }, async (t) => {
  holdRestarts(t);
  const owned = await ownedGateway(t);
  const { configFile, id } = owned;
  await crashedWithRestartDue(owned);
  const draft = await saveDraft(id, owned.document);

  const answer = await publish(id, draft);

  assert.deepEqual(answer, { checks: signedOutChecks, outcome: "published", restarted: true, version: 2 });
  assert.ok(existsSync(path.join(path.dirname(owned.trialConfig), "gateway.log")), "a trial ran");
  const now = await snapshot(owned);
  assert.equal(now.state, "running");
  assert.deepEqual(gatewayPids(configFile), [now.pid]);
  const [event] = await publishEvents(id);
  assert.equal(event.outcome, `Published version 2. Running, pid ${now.pid}. Started ${fakeBinary}.`);
});

for (const how of ["with a restart pending", "with none after a refused start"]) {
  test(`a crashed gateway ${how} is published to: started on the new file, nothing pending`, { skip }, async (t) => {
  holdRestarts(t);
    const owned = await ownedGateway(t);
    const { configFile, id, port } = owned;
    if (how === "with a restart pending") {
      await crashedWithRestartDue(owned);
    } else {
      const holder = createServer();
      await new Promise((resolve) => holder.listen(port, "127.0.0.1", resolve));
      const refused = await core.superviseAppsGateway(id);
      await new Promise((resolve) => holder.close(resolve));
      assert.deepEqual([refused.state, refused.nextStartAt], ["crashed", undefined]);
    }
    const draft = await saveDraft(id, owned.document, { fields: { extra: ready } });

    assert.equal((await publish(id, draft)).outcome, "published");

    const now = await snapshot(owned);
    assert.equal(now.state, "running");
    assert.equal(now.nextStartAt, undefined);
    assert.equal(readFileSync(configFile, "utf8"), core.renderAppsGatewayConfig(draft.document, {}).yaml);
    assert.deepEqual(gatewayPids(configFile), [now.pid]);
  });
}

test("a draft whose trial fails while the active version's passes is failed with its last 40 lines, and the running gateway is untouched", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { id } = owned;
  const { pid } = await core.superviseAppsGateway(id);
  const draft = await saveDraft(id, owned.document, { fields: { extra: { fake: { lines: 50, mode: "exit" } } } });

  const answer = await publish(id, draft);

  assert.equal(answer.outcome, "failed");
  assert.equal(answer.version, 2);
  assert.equal(answer.lines.length, 40);
  assert.deepEqual(answer.lines.slice(-2), ["line 49", "The gateway exited with code 1."]);
  assert.ok(answer.lines.every((line) => !line.includes("value-of-")), "the secrets are hidden");
  const failed = await core.readAppsGatewayVersion(id, 2);
  assert.deepEqual([failed.state, failed.failure], ["failed", answer.lines]);
  assert.equal((await snapshot(owned)).pid, pid);
  assert.equal(await stateOf(id, 1), "active");
  const [event] = await publishEvents(id);
  assert.equal(event.detail, detail(draft.document, "failed"));
});

test("when both trials fail it is an outage: the version is a draft again and the running gateway is untouched", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { id } = owned;
  const { pid } = await core.superviseAppsGateway(id);
  const draft = await saveDraft(id, owned.document, { fields: { extra: exits }, secrets: { clientSecret: "the draft's own" } });
  // The store of the active version's secret is gone, as a database that went down would be.
  await core.deletePersistedSecret(owned.refs[0]);

  const answer = await publish(id, draft);

  assert.equal(answer.outcome, "outage");
  assert.ok(answer.lines.includes("The gateway exited with code 1."));
  assert.equal(answer.lines.at(-1), missingClientSecret);
  assert.equal(await stateOf(id, 2), "draft");
  assert.equal((await snapshot(owned)).pid, pid);
});

test("a trial that passes and a swap that does not: failed after a restore, the active version running again", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { configFile, gateway, id } = owned;
  await core.superviseAppsGateway(id);
  writeFileSync(path.join(gateway.stateDir, "fake-exits-when"), '"tag":"candidate"');
  const draft = await saveDraft(id, owned.document, { fields: { extra: { fake: { tag: "candidate" } } } });

  const answer = await publish(id, draft);

  assert.equal(answer.outcome, "failed");
  assert.equal(answer.lines.at(-1), "The gateway exited with code 1.");
  assert.equal(await stateOf(id, 2), "failed");
  assert.equal(await stateOf(id, 1), "active");
  const now = await snapshot(owned);
  assert.equal(now.state, "running");
  assert.equal(readFileSync(configFile, "utf8"), core.renderAppsGatewayConfig(owned.document, {}).yaml);
  assert.equal((await core.readAppsGatewayOwner(id)).version, 1);
  assert.equal((await core.readAppsGatewayVersion(id, 1)).binaryVersion, "2.1.334 (Claude Code)");
  const [event] = await publishEvents(id);
  assert.equal(event.outcome, `Version 2 failed after its trial, and version 1 runs. Running, pid ${now.pid}. Started ${fakeBinary}.`);
});

test("a trial that passes and a swap whose restore fails too: an outage, the version a draft again, a restart due", { skip }, async (t) => {
  holdRestarts(t);
  const owned = await ownedGateway(t);
  const { configFile, gateway, id } = owned;
  await core.superviseAppsGateway(id);
  writeFileSync(path.join(gateway.stateDir, "fake-exits-at-once"), "");
  const draft = await saveDraft(id, owned.document, { fields: { extra: ready } });

  const answer = await publish(id, draft);

  assert.equal(answer.outcome, "outage");
  assert.equal(await stateOf(id, 2), "draft");
  const now = await snapshot(owned);
  assert.equal(now.state, "crashed");
  assert.ok(now.nextStartAt > now.since);
  assert.deepEqual(gatewayPids(configFile), []);
  const [event] = await publishEvents(id);
  assert.equal(event.detail, detail(draft.document, "outage"));
});

for (const how of ["never started", "stopped by the operator"]) {
  test(`a gateway ${how} is refused with "Start the gateway to publish.", the resolver not called, the version still a draft, no event, and no owner on the row`, { skip }, async (t) => {
    const owned = await ownedGateway(t);
    const { id } = owned;
    if (how === "stopped by the operator") {
      await core.superviseAppsGateway(id);
      await core.haltAppsGateway(id);
    }
    const draft = await saveDraft(id, owned.document, { fields: { extra: ready } });

    assert.deepEqual(await publish(id, draft, notCalled), { outcome: "refused", problems: ["Start the gateway to publish."] });

    assert.equal(await stateOf(id, 2), "draft");
    assert.deepEqual(await publishEvents(id), []);
    assert.equal(await core.readAppsGatewayOwner(id), undefined);
  });
}

test("a fault in the promote, after the old process was ended, starts the active version again, leaves the version a draft, and the publish rejects", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { configFile, id } = owned;
  await core.superviseAppsGateway(id);
  const draft = await saveDraft(id, owned.document, { fields: { extra: ready } });
  plantFault(t, id, "active");

  await assert.rejects(publish(id, draft), /planted fault/);

  assert.equal(await stateOf(id, 2), "draft");
  assert.equal(await stateOf(id, 1), "active");
  const now = await snapshot(owned);
  assert.equal(now.state, "running");
  assert.deepEqual(gatewayPids(configFile), [now.pid]);
  assert.equal(readFileSync(configFile, "utf8"), core.renderAppsGatewayConfig(owned.document, {}).yaml);
  assert.equal((await core.readAppsGatewayOwner(id)).version, 1);
  const events = await publishEvents(id);
  assert.deepEqual(events, [{
    action: "publish",
    actor: operator.actor,
    at: events[0].at,
    basis: "admin",
    detail: detail(draft.document, "fault"),
    outcome: "Publishing version 2 failed with an error during the swap. LLM Router starts version 1 again if the gateway is not running.",
    version: 2
  }]);
});

test("a fault in the promote when the active version cannot start either leaves a restart due and no process", { skip }, async (t) => {
  holdRestarts(t);
  const owned = await ownedGateway(t);
  const { configFile, id } = owned;
  await core.superviseAppsGateway(id);
  const draft = await saveDraft(id, owned.document, { fields: { extra: ready }, secrets: { clientSecret: "the draft's own" } });
  await core.deletePersistedSecret(owned.refs[0]);
  plantFault(t, id, "active");

  await assert.rejects(publish(id, draft), /planted fault/);

  assert.equal(await stateOf(id, 2), "draft");
  const now = await snapshot(owned);
  assert.equal(now.state, "crashed");
  assert.ok(now.nextStartAt > now.since);
  assert.deepEqual(gatewayPids(configFile), []);
});

test("a fault in the promote on a crashed gateway records the same sentence as on a running one", { skip }, async (t) => {
  holdRestarts(t);
  const owned = await ownedGateway(t);
  const { id } = owned;
  await crashedWithRestartDue(owned);
  const draft = await saveDraft(id, owned.document, { fields: { extra: ready } });
  plantFault(t, id, "active");

  await assert.rejects(publish(id, draft), /planted fault/);

  const [event] = await publishEvents(id);
  assert.deepEqual([event.detail, event.outcome], [detail(draft.document, "fault"), "Publishing version 2 failed with an error during the swap. LLM Router starts version 1 again if the gateway is not running."]);
});

test("a fault after a swap answered restored keeps the restored gateway, which the marker vouches for, and the publish rejects", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { configFile, gateway, id } = owned;
  await core.superviseAppsGateway(id);
  writeFileSync(path.join(gateway.stateDir, "fake-exits-when"), '"tag":"candidate"');
  const draft = await saveDraft(id, owned.document, { fields: { extra: { fake: { tag: "candidate" } } } });
  plantFault(t, id, "failed");

  await assert.rejects(publish(id, draft), /planted fault/);

  assert.equal(await stateOf(id, 2), "draft");
  const now = await snapshot(owned);
  assert.equal(now.state, "running");
  assert.deepEqual(gatewayPids(configFile), [now.pid]);
  assert.equal(readFileSync(path.join(gateway.stateDir, "fake-signals"), "utf8"), "SIGTERM 25000\n", "only the first process was ended");
  const faults = (await publishEvents(id)).filter((event) => JSON.parse(event.detail).result === "fault");
  assert.deepEqual(faults.map(({ outcome }) => outcome), ["Publishing version 2 failed with an error during the swap. LLM Router starts version 1 again if the gateway is not running."]);
});

test("a preflight whose --check fails answers the check's lines with the secrets hidden", { skip }, async (t) => {
  const owned = await ownedGateway(t);

  const { problems } = await core.preflightAppsGatewayVersion(owned.gateway, { ...owned.document, extra: { fake: { check: "fail" } } });

  assert.ok(problems.includes("config is not valid"), problems.join("\n"));
  assert.ok(problems.some((line) => line.includes("with [hidden]")), problems.join("\n"));
  assert.ok(problems.every((line) => !line.includes("value-of-")), problems.join("\n"));
});

test("a fault inside the act before anything was stopped leaves the version a draft and the gateway running, and the publish rejects", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { id } = owned;
  const { pid } = await core.superviseAppsGateway(id);
  const draft = await saveDraft(id, owned.document, { fields: { extra: exits } });
  plantFault(t, id, "failed");

  await assert.rejects(publish(id, draft), /planted fault/);

  assert.equal(await stateOf(id, 2), "draft");
  assert.equal((await snapshot(owned)).pid, pid);
  const [event] = await publishEvents(id);
  assert.deepEqual([event.detail, event.outcome], [detail(draft.document, "fault"), "Publishing version 2 failed with an error. The gateway's process was not touched."]);
});

test("a missing secret is refused before any trial and after the resolver, the version still a draft", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { id } = owned;
  await core.superviseAppsGateway(id);
  const draft = await saveDraft(id, owned.document, { secrets: { clientSecret: "soon gone" } });
  await core.deletePersistedSecret(draft.document.oidc.clientSecretRef);

  assert.deepEqual(await publish(id, draft), { outcome: "refused", problems: [missingClientSecret] });
  assert.deepEqual(await publish(id, draft, async () => {
    throw new Error("X");
  }), { outcome: "refused", problems: ["X"] }, "the resolver runs before the preflight");

  assert.equal(await stateOf(id, 2), "draft");
  assert.equal(existsSync(path.dirname(owned.trialConfig)), false);
  assert.deepEqual(await publishEvents(id), []);
});

test("a stop called during the publish runs after it, and the gateway ends stopped on the new active version", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { configFile, id } = owned;
  await core.superviseAppsGateway(id);
  const draft = await saveDraft(id, owned.document, { fields: { extra: ready } });
  let stopped;

  const answer = await publish(id, draft, async () => {
    stopped = core.haltAppsGateway(id);
    return operator;
  });

  assert.equal(answer.outcome, "published");
  assert.equal((await stopped).state, "stopped");
  assert.equal(await stateOf(id, 2), "active");
  assert.deepEqual(gatewayPids(configFile), []);
  assert.deepEqual((await core.readAppsGatewayEvents(id, 2)).map(({ action }) => action), ["stop", "publish"]);
});

test("a remove called during the publish runs after it, and no process and no folder is left", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { configFile, gateway, id, trialConfig } = owned;
  await core.superviseAppsGateway(id);
  const draft = await saveDraft(id, owned.document, { fields: { extra: ready } });
  let removed;

  const answer = await publish(id, draft, async () => {
    removed = core.deleteOwnedAppsGateway(id);
    return operator;
  });

  assert.equal(answer.outcome, "published");
  await removed;
  assert.deepEqual([...gatewayPids(configFile), ...gatewayPids(trialConfig)], []);
  assert.equal(existsSync(gateway.stateDir), false);
});

test("a remove called during a publish that ends in an outage leaves no owner on the row and no event after the remove", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { gateway, id } = owned;
  await core.superviseAppsGateway(id);
  writeFileSync(path.join(gateway.stateDir, "fake-exits-at-once"), "");
  const draft = await saveDraft(id, owned.document, { fields: { extra: ready } });
  let removed;

  const answer = await publish(id, draft, async () => {
    removed = core.deleteOwnedAppsGateway(id);
    return operator;
  });

  assert.equal(answer.outcome, "outage");
  await removed;
  // Past the first restart, due 1 s after the outage.
  await new Promise((resolve) => setTimeout(resolve, 1200));
  assert.equal(await core.readAppsGatewayOwner(id), undefined);
  assert.deepEqual((await core.readAppsGatewayEvents(id, 10)).map(({ action }) => action), ["remove"]);
});

test("a publish during a quit, and during a remove, is refused", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { id } = owned;
  await core.superviseAppsGateway(id);
  const draft = await saveDraft(id, owned.document, { fields: { extra: ready } });

  const quitting = core.stopOwnedAppsGateways({ desktop: true });
  assert.deepEqual(await publish(id, draft), { outcome: "refused", problems: ["LLM Router is stopping."] });
  await quitting;
  core.markAppsGatewayHostRunning();
  await core.superviseAppsGateway(id);

  const removing = core.deleteOwnedAppsGateway(id);
  assert.deepEqual(await publish(id, draft), { outcome: "refused", problems: ["This gateway is being removed."] });
  await removing;
});

test("a gateway another LLM Router owns is refused with its owner, and the resolver is not called", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { id } = owned;
  const other = await otherOwner(t);
  await core.claimAppsGateway(id, other);
  const draft = await saveDraft(id, owned.document, { fields: { extra: ready } });

  assert.deepEqual(await publish(id, draft, notCalled), { outcome: "refused", problems: [`Another LLM Router, pid ${other.pid}, runs this gateway.`] });
  assert.equal(await stateOf(id, 2), "draft");
});

test("a failed version is refused, and publishes once it is copied into the draft", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { id } = owned;
  await core.superviseAppsGateway(id);
  const draft = await saveDraft(id, owned.document, { fields: { extra: exits } });
  assert.equal((await publish(id, draft)).outcome, "failed");
  const failed = await core.readAppsGatewayVersion(id, 2);

  assert.deepEqual(await publish(id, failed), { outcome: "refused", problems: ["Version 2 is failed, and only the draft is published. Copy it into the draft to publish it again."] });

  const copy = await core.copyAppsGatewayVersionToDraft(id, 2);
  const corrected = await saveDraft(id, copy.document, { fields: { extra: ready } });
  assert.deepEqual(await publish(id, corrected), { checks: signedOutChecks, outcome: "published", restarted: true, version: 3 });
});

test("a publish that carries a stale updatedAt is refused with the draft's message", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { id } = owned;
  await core.superviseAppsGateway(id);
  const draft = await saveDraft(id, owned.document, { fields: { extra: ready } });
  await saveDraft(id, owned.document, { fields: { extra: ready, ttlHours: 4 } });

  assert.deepEqual(await publish(id, draft), { outcome: "refused", problems: ["The draft changed since you opened it."] });
  assert.equal(await stateOf(id, 2), "draft");
});

test("on a crashed gateway a refused preflight, a failed trial and an outage at the trial each leave the pending restart in place", { skip }, async (t) => {
  holdRestarts(t);
  const owned = await ownedGateway(t);
  const { gateway, id } = owned;
  await core.superviseAppsGateway(id);
  // Every restart of the gateway fails, so a restart stays due.
  writeFileSync(path.join(gateway.stateDir, "fake-exits-at-once"), "");
  await crashedWithRestartDue(owned);
  const due = async () => {
    const now = await snapshot(owned);
    return now.state === "crashed" && now.nextStartAt !== undefined;
  };

  const missing = await saveDraft(id, owned.document, { secrets: { clientSecret: "soon gone" } });
  await core.deletePersistedSecret(missing.document.oidc.clientSecretRef);
  assert.equal((await publish(id, missing)).outcome, "refused");
  assert.ok(await due(), "after a refused preflight");

  const failing = await saveDraft(id, owned.document, { fields: { extra: exits }, secrets: { clientSecret: "the draft's own" } });
  assert.equal((await publish(id, failing)).outcome, "failed");
  assert.ok(await due(), "after a failed trial");

  const outage = await saveDraft(id, owned.document, { fields: { extra: exits }, secrets: { clientSecret: "the draft's own" } });
  await core.deletePersistedSecret(owned.refs[0]);
  assert.equal((await publish(id, outage)).outcome, "outage");
  assert.ok(await due(), "after an outage at the trial");
});

test("with no supervisor in this process, a live process the marker names with the active version is adopted and published to as running", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { configFile, id } = owned;
  const orphan = await startOrphan(t, owned, 1);
  const draft = await saveDraft(id, owned.document, { fields: { extra: ready } });

  assert.deepEqual(await publish(id, draft), { checks: signedOutChecks, outcome: "published", restarted: true, version: 2 });

  assert.equal(core.isSameProcess(orphan.pid, orphan.start), false);
  const now = await snapshot(owned);
  assert.deepEqual(gatewayPids(configFile), [now.pid]);
  assert.ok((await core.readAppsGatewayEvents(id, 10)).some(({ action }) => action === "adopt"));
});

test("with no supervisor in this process, a candidate a killed LLM Router left goes back to draft at a publish that adopts the gateway, and the draft publishes", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { id } = owned;
  await startOrphan(t, owned, 1);
  const draft = await saveDraft(id, owned.document, { fields: { extra: ready } });
  await core.markAppsGatewayCandidate(id, 2, draft.updatedAt);

  const first = await publish(id, draft);

  // The return to draft writes its time, so the time the editor loaded is stale unless both fell in one millisecond.
  if (first.outcome === "refused") {
    assert.deepEqual(first.problems, ["The draft changed since you opened it."]);
    assert.equal(await stateOf(id, 2), "draft");
  }
  const answer = first.outcome === "refused" ? await publish(id, await core.readAppsGatewayVersion(id, 2)) : first;
  assert.deepEqual(answer, { checks: signedOutChecks, outcome: "published", restarted: true, version: 2 });
  assert.equal(await stateOf(id, 2), "active");
});

test("a publish refused as stopped with no supervisor in this process leaves none, so the boot's start starts the gateway", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { gateway, id } = owned;
  const draft = await saveDraft(id, owned.document, { fields: { extra: ready } });
  assert.deepEqual(await publish(id, draft), { outcome: "refused", problems: ["Start the gateway to publish."] });

  await core.startOwnedAppsGateways([gateway]);

  assert.equal((await snapshot(owned)).state, "running");
});

for (const version of [2, undefined]) {
  test(`with no supervisor in this process, a process the marker names with ${version === undefined ? "no version" : "another version"} is refused as stopped and left running`, { skip }, async (t) => {
    const owned = await ownedGateway(t);
    const { configFile, id } = owned;
    const orphan = await startOrphan(t, owned, version);
    const draft = await saveDraft(id, owned.document, { fields: { extra: ready } });

    assert.deepEqual(await publish(id, draft), { outcome: "refused", problems: ["Start the gateway to publish."] });

    assert.deepEqual(gatewayPids(configFile), [orphan.pid]);
    assert.equal(await core.readAppsGatewayOwner(id), undefined);
  });
}

test("the resolver is called once, after the state is read, with the process's state, and a resolver that throws is refused with its message", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { id } = owned;
  const { pid } = await core.superviseAppsGateway(id);
  const draft = await saveDraft(id, owned.document);
  const seen = [];
  const refusal = "Sign in to this gateway as an admin to publish.";

  assert.deepEqual(await publish(id, draft, async (process) => {
    seen.push(process);
    throw new Error(refusal);
  }), { outcome: "refused", problems: [refusal] });

  assert.equal(seen.length, 1);
  assert.deepEqual([seen[0].state, seen[0].pid], ["running", pid]);
  assert.equal(await stateOf(id, 2), "draft");
  assert.deepEqual(await publishEvents(id), []);
});

for (const [marked, restarted] of [[2, true], [undefined, true], [1, false]]) {
  test(`a candidate found at a start, the marker naming ${marked === undefined ? "no version" : `version ${marked}`}: ${restarted ? "restarted on the active version" : "nothing restarted"}, and the candidate a draft`, { skip }, async (t) => {
    const owned = await ownedGateway(t);
    const { configFile, id } = owned;
    const orphan = await startOrphan(t, owned, marked);
    const draft = await saveDraft(id, owned.document, { fields: { extra: ready } });
    await core.markAppsGatewayCandidate(id, 2, draft.updatedAt);

    const started = await core.superviseAppsGateway(id);

    assert.equal(started.state, "running");
    assert.equal(started.pid !== orphan.pid, restarted);
    assert.deepEqual(gatewayPids(configFile), [started.pid]);
    assert.equal(await stateOf(id, 2), "draft");
    assert.equal(await stateOf(id, 1), "active");
  });
}

test("a trial process left behind is ended at the next start, at a stop, at a quit that leaves the gateway running, and at a remove", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { configFile, id } = owned;
  const ended = async (left, at) => assert.equal(core.isSameProcess(left.pid, left.start), false, `at ${at}`);

  let left = await leaveTrial(owned);
  await core.superviseAppsGateway(id);
  await ended(left, "a start");

  left = await leaveTrial(owned);
  await core.haltAppsGateway(id);
  await ended(left, "a stop");

  const { pid } = await core.superviseAppsGateway(id);
  left = await leaveTrial(owned);
  await core.stopOwnedAppsGateways({ desktop: false });
  core.markAppsGatewayHostRunning();
  await ended(left, "a quit");
  assert.deepEqual(gatewayPids(configFile), [pid], "the quit left the gateway running");

  left = await leaveTrial(owned);
  await core.deleteOwnedAppsGateway(id);
  await ended(left, "a remove");
});

test("every publish event carries the hash of the stored document, which moves with the drain and a secret's value and not with a second publish of the same draft", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { id } = owned;
  await core.superviseAppsGateway(id);
  // Every trial of the active version fails, so each publish is an outage that leaves the draft as it was.
  const first = await saveDraft(id, owned.document, { fields: { extra: exits }, secrets: { clientSecret: "first" } });
  await core.deletePersistedSecret(owned.refs[0]);
  const reread = async () => core.readAppsGatewayVersion(id, 2);

  assert.equal((await publish(id, first)).outcome, "outage");
  const again = await reread();
  assert.equal((await publish(id, again)).outcome, "outage");
  const drained = await saveDraft(id, owned.document, { fields: { drainSeconds: 10, extra: exits } });
  assert.equal((await publish(id, drained)).outcome, "outage");
  const revalued = await saveDraft(id, owned.document, { fields: { drainSeconds: 10, extra: exits }, secrets: { clientSecret: "second" } });
  assert.equal((await publish(id, revalued)).outcome, "outage");

  const details = (await publishEvents(id)).reverse().map((event) => event.detail);
  assert.deepEqual(details, [first, again, drained, revalued].map((version) => detail(version.document, "outage")));
  const hashes = details.map((text) => JSON.parse(text).document);
  assert.equal(hashes[0], hashes[1]);
  assert.equal(new Set(hashes).size, 3);
  assert.equal(new Set([first, drained, revalued].map(({ sha256 }) => sha256)).size, 1, "the version's sha256 did not move");

  await core.discardAppsGatewayDraft(id);
  assert.equal((await saveDraft(id, owned.document)).number, 2, "a discarded draft's number is used again");
});

test("a rollback is recorded as a rollback", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { id } = owned;
  await core.superviseAppsGateway(id);
  const draft = await saveDraft(id, owned.document);

  assert.equal((await publish(id, draft, undefined, { rollbackOf: 1 })).outcome, "published");

  assert.deepEqual((await publishEvents(id)).map(({ action }) => action), ["rollback"]);
});

function rollback(id, number, draftUpdatedAt, resolvePublisher = async () => operator) {
  return core.rollbackAppsGatewayVersion(id, { ...(draftUpdatedAt === undefined ? {} : { draftUpdatedAt }), number }, resolvePublisher, remoteResolverUnused);
}

test("a rollback to an active, a failed or a draft version is refused, and the draft is left as it was", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { id } = owned;
  await core.superviseAppsGateway(id);
  assert.equal((await publish(id, await saveDraft(id, owned.document, { fields: { extra: exits } }))).outcome, "failed");
  const draft = await saveDraft(id, owned.document, { fields: { ttlHours: 4 } });

  assert.deepEqual(await rollback(id, 1, draft.updatedAt, notCalled), { outcome: "refused", problems: ["Version 1 is active, and only a superseded version is rolled back to."] });
  assert.deepEqual(await rollback(id, 2, draft.updatedAt, notCalled), { outcome: "refused", problems: ["Version 2 is failed, and only a superseded version is rolled back to."] });
  assert.deepEqual(await rollback(id, 3, draft.updatedAt, notCalled), { outcome: "refused", problems: ["Version 3 is draft, and only a superseded version is rolled back to."] });

  assert.deepEqual(await core.readAppsGatewayVersion(id, 3), draft);
  assert.deepEqual((await publishEvents(id)).map(({ action }) => action), ["publish"]);
});

test("with no draft stored, a rollback that carries an updatedAt is refused and makes no draft", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { id } = owned;
  await core.superviseAppsGateway(id);
  assert.equal((await publish(id, await saveDraft(id, owned.document, { fields: { extra: ready } }))).outcome, "published");
  assert.equal(await stateOf(id, 1), "superseded");

  assert.deepEqual(await rollback(id, 1, new Date().toISOString(), notCalled), { outcome: "refused", problems: ["The draft changed since you opened it."] });

  assert.deepEqual((await core.listAppsGatewayVersions(id)).map(({ number, state }) => [number, state]), [[2, "active"], [1, "superseded"]]);
});

test("with no draft stored and none seen, a rollback publishes a copy of the version", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { id } = owned;
  await core.superviseAppsGateway(id);
  assert.equal((await publish(id, await saveDraft(id, owned.document, { fields: { extra: ready } }))).outcome, "published");
  assert.equal(await core.readAppsGatewayDraft(id), undefined);

  const answer = await rollback(id, 1);

  assert.equal(answer.outcome, "published");
  assert.equal(await stateOf(id, 3), "active");
  assert.deepEqual((await publishEvents(id)).filter(({ action }) => action === "rollback").length, 1);
});

test("a fault in the promote when the active version cannot start and its restart's event cannot be written either leaves a restart due and no process", { skip }, async (t) => {
  holdRestarts(t);
  const owned = await ownedGateway(t);
  const { configFile, id } = owned;
  await core.superviseAppsGateway(id);
  const draft = await saveDraft(id, owned.document, { fields: { extra: ready }, secrets: { clientSecret: "the draft's own" } });
  await core.deletePersistedSecret(owned.refs[0]);
  plantFault(t, id, "active");
  plantEventFault(t, id, "restart");
  const warned = quietWarnings(t);

  await assert.rejects(publish(id, draft), /planted fault/);

  const now = await snapshot(owned);
  assert.equal(now.state, "crashed");
  assert.ok(now.nextStartAt > now.since);
  assert.deepEqual(gatewayPids(configFile), []);
  assert.ok(warned.mock.calls.some(({ arguments: [text] }) => text.includes("could not start its active version again")));
});

test("a publish whose binary version and event cannot be written after the promote answers published, the version active and running", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { configFile, id } = owned;
  await core.superviseAppsGateway(id);
  const draft = await saveDraft(id, owned.document, { fields: { extra: ready } });
  plantBinaryVersionFault(t, id);
  plantEventFault(t, id, "publish");
  const warned = quietWarnings(t);

  assert.deepEqual(await publish(id, draft), { checks: signedOutChecks, outcome: "published", restarted: true, version: 2 });

  assert.equal(await stateOf(id, 2), "active");
  const now = await snapshot(owned);
  assert.equal(now.state, "running");
  assert.deepEqual(gatewayPids(configFile), [now.pid]);
  assert.equal(readFileSync(configFile, "utf8"), core.renderAppsGatewayConfig(draft.document, {}).yaml);
  assert.deepEqual(await publishEvents(id), []);
  assert.equal(warned.mock.callCount(), 2);
});

test("a publish of the active version's bytes whose event cannot be written answers published, the version active", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { id } = owned;
  const { pid } = await core.superviseAppsGateway(id);
  const draft = await saveDraft(id, owned.document);
  plantEventFault(t, id, "publish");
  quietWarnings(t);

  assert.deepEqual(await publish(id, draft), { checks: [], outcome: "published", restarted: false, version: 2 });

  assert.equal(await stateOf(id, 2), "active");
  assert.equal((await snapshot(owned)).pid, pid);
  assert.equal((await core.readAppsGatewayOwner(id)).version, 2);
});

for (const outcome of ["failed", "outage"]) {
  test(`a publish that ends ${outcome} whose event cannot be written still answers ${outcome} with its lines`, { skip }, async (t) => {
    const owned = await ownedGateway(t);
    const { id } = owned;
    const { pid } = await core.superviseAppsGateway(id);
    const draft = await saveDraft(id, owned.document, { fields: { extra: exits }, secrets: { clientSecret: "the draft's own" } });
    if (outcome === "outage") await core.deletePersistedSecret(owned.refs[0]);
    plantEventFault(t, id, "publish");
    quietWarnings(t);

    const answer = await publish(id, draft);

    assert.equal(answer.outcome, outcome);
    assert.ok(answer.lines.includes("The gateway exited with code 1."));
    assert.equal(await stateOf(id, 2), outcome === "failed" ? "failed" : "draft");
    assert.equal((await snapshot(owned)).pid, pid);
  });
}

test("a publish that rejects on a gateway with no supervisor in this process leaves none, so the boot's start starts the gateway", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { gateway, id } = owned;
  const draft = await saveDraft(id, owned.document, { fields: { extra: ready } });
  corruptVersion(id, 2);

  await assert.rejects(publish(id, draft), /does not match its hash/);
  await core.startOwnedAppsGateways([gateway]);

  assert.equal((await snapshot(owned)).state, "running");
});

test("with no supervisor in this process, a gateway whose active version cannot be read reads as stopped, with a warning that names it", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { id } = owned;
  await startOrphan(t, owned, 1);
  corruptVersion(id, 1);
  const warned = quietWarnings(t);

  assert.equal((await snapshot(owned)).state, "stopped");

  assert.equal(warned.mock.callCount(), 1);
  assert.match(warned.mock.calls[0].arguments[0], new RegExp(`Gateway ${id} reads as stopped.*does not match its hash`));
});

test("a preflight whose --check fails with a blank line answers one line that names the check", { skip }, async (t) => {
  const owned = await ownedGateway(t);

  const { problems } = await core.preflightAppsGatewayVersion(owned.gateway, { ...owned.document, extra: { fake: { check: "fail-blank" } } });

  assert.deepEqual(problems, [`${fakeBinary} gateway --check config failed and wrote nothing.`]);
});

test("a preflight on a binary whose help lists no --check skips the check, and one whose --version hangs is stopped at the limit", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const dir = path.join(testTempRoot, `apps-gateway-publish-${randomUUID()}`);
  const gateway = { ...owned.gateway, binaryPath: writeFakeAppsGateway(dir) };
  const failing = { ...owned.document, extra: { fake: { check: "fail" } } };
  writeFileSync(path.join(dir, "fake-help-without-check"), "");

  assert.deepEqual(await core.preflightAppsGatewayVersion(gateway, failing), { binaryPath: gateway.binaryPath, binaryVersion: "2.1.334 (Claude Code)" });

  writeFileSync(path.join(dir, "fake-version-hangs"), "");
  const { problems } = await core.preflightAppsGatewayVersion(gateway, failing, 300);
  assert.deepEqual(problems, [`${gateway.binaryPath} --version failed: Stopped after 0.3 s.`]);
});

test("a preflight says rejected only when --check config rejected the file", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const failing = { ...owned.document, extra: { fake: { check: "fail" } } };

  assert.equal((await core.preflightAppsGatewayVersion(owned.gateway, failing)).rejected, true);
  assert.equal((await core.preflightAppsGatewayVersion(owned.gateway, { ...owned.document, extra: { fake: { check: "fail-blank" } } })).rejected, true);

  const dir = path.join(testTempRoot, `apps-gateway-publish-${randomUUID()}`);
  const hangs = { ...owned.gateway, binaryPath: writeFakeAppsGateway(dir) };
  writeFileSync(path.join(dir, "fake-version-hangs"), "");
  const notRejected = [await core.preflightAppsGatewayVersion(hangs, failing, 300)];
  const saved = { HOME: process.env.HOME, PATH: process.env.PATH };
  Object.assign(process.env, { HOME: mkdtempSync(path.join(testTempRoot, "apps-gateway-empty-home-")), PATH: mkdtempSync(path.join(testTempRoot, "apps-gateway-empty-path-")) });
  try {
    notRejected.push(await core.preflightAppsGatewayVersion({ ...owned.gateway, binaryPath: path.join(dir, "absent") }, failing));
  } finally {
    Object.assign(process.env, saved);
  }
  await core.deletePersistedSecret(owned.document.oidc.clientSecretRef);
  notRejected.push(await core.preflightAppsGatewayVersion(owned.gateway, failing));

  for (const answer of notRejected) {
    assert.ok(answer.problems?.length, JSON.stringify(answer));
    assert.equal("rejected" in answer, false, JSON.stringify(answer));
  }
});

test("a publish called while a start is still running publishes after it: one process on the config file, the version active", { skip }, async (t) => {
  let publishing;
  let seen;
  const owned = await ownedGateway(t);
  const { configFile, id } = owned;
  const draft = await saveDraft(id, owned.document, { fields: { extra: ready } });
  core.setAppsGatewaySupervisorTimings({
    beforeSpawn: () => {
      publishing ??= publish(id, draft, async (process) => {
        seen = process.state;
        return operator;
      });
    }
  });
  t.after(() => core.setAppsGatewaySupervisorTimings());

  await core.superviseAppsGateway(id);

  assert.deepEqual(await publishing, { checks: signedOutChecks, outcome: "published", restarted: true, version: 2 });
  assert.equal(seen, "running");
  assert.equal(await stateOf(id, 2), "active");
  const now = await snapshot(owned);
  assert.deepEqual(gatewayPids(configFile), [now.pid]);
});

test("during a publish's trial on a crashed gateway another LLM Router's claim is refused", { skip }, async (t) => {
  holdRestarts(t, { readinessLimitMs: 800 });
  const owned = await ownedGateway(t);
  const { id, trialConfig } = owned;
  await crashedWithRestartDue(owned);
  const other = await otherOwner(t);
  const draft = await saveDraft(id, owned.document, { fields: { extra: { fake: { mode: "never-ready" } } } });

  const publishing = publish(id, draft);
  await waitFor(() => core.findGatewayProcesses(trialConfig)[0], "the trial");
  const claim = await core.claimAppsGateway(id, other);

  assert.deepEqual([claim.owned, claim.by?.ownerPid], [false, process.pid]);
  assert.equal((await publishing).outcome, "failed");
});

test("a swap refused before the old process was touched is recorded as failed with the running gateway not touched", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { id } = owned;
  const { pid } = await core.superviseAppsGateway(id);
  // The trial takes 0.8 s to end, so its secret can go while it runs: read by the trial, missing at the swap.
  const draft = await saveDraft(id, owned.document, { fields: { extra: { fake: { exitAfterMs: 800, mode: "ready" } } }, secrets: { clientSecret: "the draft's own" } });

  const publishing = publish(id, draft);
  await waitFor(() => core.findGatewayProcesses(owned.trialConfig)[0], "the trial");
  await core.deletePersistedSecret(draft.document.oidc.clientSecretRef);
  const answer = await publishing;

  assert.deepEqual(answer, { lines: [missingClientSecret], outcome: "failed", version: 2 });
  assert.equal((await snapshot(owned)).pid, pid);
  const [event] = await publishEvents(id);
  assert.equal(event.outcome, "Version 2 failed after its trial, and version 1 runs. The running gateway was not touched.");
});

test("a fault after a swap refused before the old process was touched records that the gateway's process was not touched, and leaves it running", { skip }, async (t) => {
  const owned = await ownedGateway(t);
  const { id } = owned;
  const { pid } = await core.superviseAppsGateway(id);
  const draft = await saveDraft(id, owned.document, { fields: { extra: { fake: { exitAfterMs: 800, mode: "ready" } } }, secrets: { clientSecret: "the draft's own" } });
  plantFault(t, id, "failed");

  const publishing = publish(id, draft);
  await waitFor(() => core.findGatewayProcesses(owned.trialConfig)[0], "the trial");
  await core.deletePersistedSecret(draft.document.oidc.clientSecretRef);
  await assert.rejects(publishing, /planted fault/);

  assert.equal(await stateOf(id, 2), "draft");
  assert.equal((await snapshot(owned)).pid, pid);
  const [event] = await publishEvents(id);
  assert.deepEqual([event.detail, event.outcome], [detail(draft.document, "fault"), "Publishing version 2 failed with an error. The gateway's process was not touched."]);
});

test("a fault before the swap on a crashed gateway claims nothing about a running gateway", { skip }, async (t) => {
  holdRestarts(t);
  const owned = await ownedGateway(t);
  const { id } = owned;
  await crashedWithRestartDue(owned);
  const draft = await saveDraft(id, owned.document, { fields: { extra: exits } });
  plantFault(t, id, "failed");

  await assert.rejects(publish(id, draft, async () => ({ ...operator, basis: "gateway-down" })), /planted fault/);

  const [event] = await publishEvents(id);
  assert.deepEqual([event.basis, event.outcome], ["gateway-down", "Publishing version 2 failed with an error. The gateway's process was not touched."]);
});

// A gateway on another machine: the publish makes a candidate and waits for a supervisor's report.
const noSupervisor = "No supervisor is asking for versions. Start one, or check its address and token.";
const asPublisher = { actor: { email: "p@example.com", kind: "person", sub: "s-1" }, basis: "admin" };
const remotePublisher = async () => asPublisher;
const ownedResolverUnused = async () => {
  throw new Error("The owned resolver was asked for a remote gateway.");
};

function remoteDocument(adminGroups = ["admins"]) {
  return {
    adminGroups,
    autoIncludeBuiltinModels: true,
    drainSeconds: 25,
    extra: {},
    listen: { host: "0.0.0.0", port: 8080, publicUrl: "https://gw.example.test" },
    oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr", clientSecretRef: "env:GATEWAY_SECRET_OIDC", issuer: "https://idp.example.com" },
    session: { jwtSecretRefs: ["env:GATEWAY_SECRET_JWT"], ttlHours: 8 },
    store: { postgresUrlRef: "env:GATEWAY_SECRET_POSTGRES" },
    upstream: { keyRef: "env:GATEWAY_SECRET_KEY", kind: "anthropic" }
  };
}

// A listed remote gateway with version 1 and, unless `supervisor` is false, a supervisor that last asked `seen` minutes ago.
async function remoteGateway(t, { seen = 0, supervisor = true } = {}) {
  const { id } = (await core.addAppsGateway({ name: `Remote ${randomUUID()}`, url: `https://gw-${randomUUID()}.example.test` })).at(-1);
  t.after(() => core.removeAppsGateway(id));
  await core.writeAppsGatewayVersion(id, remoteDocument());
  if (supervisor) {
    const { token } = await core.addAppsGatewaySupervisor(id, "edge-1", async () => ({ actor: { kind: "operator" }, basis: "admin" }));
    const now = new Date(Date.now() - seen * 60_000);
    const polled = await core.pollAppsGatewaySupervisor(core.appsGatewaySupervisorTokenDigest(token), { instance: "i-1", protocol: 1, state: "stopped" }, { now, processStartedAt: now });
    assert.equal(polled.outcome, "answered");
  }
  return id;
}

async function remoteDraft(id, adminGroups = ["first"]) {
  return core.replaceAppsGatewayDraft(id, remoteDocument(adminGroups));
}

const publishRemote = (id, draft, resolve = remotePublisher) => core.publishAppsGatewayVersion(id, { number: draft.number, updatedAt: draft.updatedAt }, ownedResolverUnused, resolve);

test("a remote publish with no supervisor seen in 2 minutes is refused and changes nothing", async (t) => {
  for (const options of [{ supervisor: false }, { seen: 3 }]) {
    const id = await remoteGateway(t, options);
    const draft = await remoteDraft(id);
    assert.deepEqual(await publishRemote(id, draft), { outcome: "refused", problems: [noSupervisor] });
    assert.equal((await core.readAppsGatewayVersion(id, draft.number)).state, "draft");
    assert.deepEqual(await publishEvents(id), []);
  }
});

// A supervisor whose reports are refused asks, but is not live: it would never settle a turn.
test("a remote publish whose only asking supervisor has its reports refused is refused with that supervisor's reason", async (t) => {
  const id = await remoteGateway(t, { seen: 3 });
  const draft = await remoteDraft(id);
  const { token } = await core.addAppsGatewaySupervisor(id, "edge-2", async () => ({ actor: { kind: "operator" }, basis: "admin" }));
  const refuse = (now) => core.pollAppsGatewaySupervisor(core.appsGatewaySupervisorTokenDigest(token), { instance: "i-2", protocol: 1, state: "bogus" }, { now, processStartedAt: now });
  assert.equal((await refuse(new Date())).outcome, "invalid");
  assert.deepEqual(await publishRemote(id, draft), {
    outcome: "refused",
    problems: ["The supervisor edge-2 asks for versions, but LLM Router refuses its reports: The body is not a supervisor's report: its state is not valid."]
  });
  assert.equal((await core.readAppsGatewayVersion(id, draft.number)).state, "draft");
  assert.deepEqual(await publishEvents(id), []);

  // A refusal 3 minutes old is no longer asking.
  await refuse(new Date(Date.now() - 3 * 60_000));
  assert.deepEqual(await publishRemote(id, draft), { outcome: "refused", problems: [noSupervisor] });
});

test("a supervisor whose reports were refused and that was then revoked is not named by the publish's refusal", async (t) => {
  const id = await remoteGateway(t, { seen: 3 });
  const draft = await remoteDraft(id);
  const anyone = async () => ({ actor: { kind: "operator" }, basis: "admin" });
  const { token } = await core.addAppsGatewaySupervisor(id, "edge-2", anyone);
  const now = new Date();
  assert.equal((await core.pollAppsGatewaySupervisor(core.appsGatewaySupervisorTokenDigest(token), { instance: "i-2", protocol: 1, state: "bogus" }, { now, processStartedAt: now })).outcome, "invalid");
  await core.revokeAppsGatewaySupervisor(id, "edge-2", anyone);
  assert.deepEqual(await publishRemote(id, draft), { outcome: "refused", problems: [noSupervisor] });
});

test("a remote publish with a live supervisor waits: the version is the candidate, with one publish event", async (t) => {
  const id = await remoteGateway(t);
  const draft = await remoteDraft(id);
  assert.deepEqual(await publishRemote(id, draft), { outcome: "waiting", version: draft.number });
  assert.equal((await core.readAppsGatewayVersion(id, draft.number)).state, "candidate");
  assert.equal((await core.readAppsGatewayVersion(id, 1)).state, "active");
  const [event] = await publishEvents(id);
  assert.deepEqual(event, {
    action: "publish",
    actor: asPublisher.actor,
    at: event.at,
    basis: "admin",
    detail: JSON.stringify({ document: core.appsGatewayDocumentHash(draft.document), result: "waiting" }),
    outcome: `Version ${draft.number} is waiting for a supervisor to try it.`,
    version: draft.number
  });
  assert.equal((await publishEvents(id)).length, 1);
});

test("two remote publishes of one draft at once: one waits, the other is refused, and one publish event is written", async (t) => {
  const id = await remoteGateway(t);
  const draft = await remoteDraft(id);
  const answers = await Promise.all([publishRemote(id, draft), publishRemote(id, draft)]);
  assert.deepEqual(answers.map(({ outcome }) => outcome).sort(), ["refused", "waiting"]);
  assert.equal((await core.readAppsGatewayVersion(id, draft.number)).state, "candidate");
  assert.deepEqual((await publishEvents(id)).map(({ action }) => action), ["publish"]);
});

test("a remote publish whose basis rested on a supervisor's report names it in the event", async (t) => {
  const id = await remoteGateway(t);
  const draft = await remoteDraft(id);
  await publishRemote(id, draft, async () => ({ actor: { kind: "operator" }, basis: "sign-in-failing", supervisor: "edge-1" }));
  const [event] = await publishEvents(id);
  assert.equal(event.basis, "sign-in-failing");
  assert.deepEqual(JSON.parse(event.detail), { document: core.appsGatewayDocumentHash(draft.document), result: "waiting", supervisor: "edge-1" });
});

test("a remote publish runs no binary: with no claude on PATH it still waits", async (t) => {
  const id = await remoteGateway(t);
  const draft = await remoteDraft(id);
  const empty = mkdtempSync(path.join(home, "no-claude-"));
  const previous = process.env.PATH;
  process.env.PATH = empty;
  t.after(() => {
    process.env.PATH = previous;
  });
  assert.deepEqual(await publishRemote(id, draft), { outcome: "waiting", version: draft.number });
});

test("a remote draft with the active document's hash is published with no restart and is never a candidate", async (t) => {
  const id = await remoteGateway(t);
  const draft = await core.replaceAppsGatewayDraft(id, remoteDocument());
  assert.deepEqual(await publishRemote(id, draft), { checks: [], outcome: "published", restarted: false, version: draft.number });
  assert.equal((await core.readAppsGatewayVersion(id, draft.number)).state, "active");
  assert.equal((await core.readAppsGatewayVersion(id, 1)).state, "superseded");
  assert.equal(JSON.parse((await publishEvents(id))[0].detail).result, "published");
});

test("a remote rollback copies the version, then waits the same way, with a rollback event", async (t) => {
  const id = await remoteGateway(t);
  const draft = await remoteDraft(id);
  await publishRemote(id, draft);
  await core.promoteAppsGatewayVersion(id, draft.number);
  const answer = await core.rollbackAppsGatewayVersion(id, { number: 1 }, ownedResolverUnused, remotePublisher);
  const copy = draft.number + 1;
  assert.deepEqual(answer, { outcome: "waiting", version: copy });
  assert.equal((await core.readAppsGatewayVersion(id, copy)).state, "candidate");
  const [event] = await publishEvents(id);
  assert.equal(event.action, "rollback");
  assert.equal(event.version, copy);
  assert.equal(JSON.parse(event.detail).result, "waiting");
});

test("a remote rollback that may not be published, or has no supervisor to wait for, leaves the draft as it was", async (t) => {
  const id = await remoteGateway(t);
  const draft = await remoteDraft(id);
  await publishRemote(id, draft);
  await core.promoteAppsGatewayVersion(id, draft.number);
  const refuse = async () => {
    throw new Error("Sign in to this gateway as an admin to publish.");
  };
  assert.deepEqual(await core.rollbackAppsGatewayVersion(id, { number: 1 }, ownedResolverUnused, refuse), { outcome: "refused", problems: ["Sign in to this gateway as an admin to publish."] });
  assert.equal(await core.readAppsGatewayDraft(id), undefined);
  const [row] = await core.loadPersistedAppsGatewaySupervisors(id);
  await core.runPersistedAppsGatewaySupervision((store) => store.writeSupervisor({ ...row, seenAt: new Date(Date.now() - 3 * 60_000).toISOString() }));
  assert.deepEqual(await core.rollbackAppsGatewayVersion(id, { number: 1 }, ownedResolverUnused, remotePublisher), { outcome: "refused", problems: [noSupervisor] });
  assert.equal(await core.readAppsGatewayDraft(id), undefined);
});

test("a remote publish keeps phase 5's refusals: not the draft, a stale draft, a candidate already waiting, a publisher refused", async (t) => {
  const id = await remoteGateway(t);
  const active = await core.readAppsGatewayVersion(id, 1);
  assert.deepEqual(await publishRemote(id, active), { outcome: "refused", problems: ["Version 1 is active, and only the draft is published. Copy it into the draft to publish it again."] });
  const draft = await remoteDraft(id);
  assert.deepEqual(await publishRemote(id, { ...draft, updatedAt: active.updatedAt }), { outcome: "refused", problems: ["The draft changed since you opened it."] });
  const refuse = async () => {
    throw new Error("Sign in to this gateway as an admin to publish.");
  };
  assert.deepEqual(await publishRemote(id, draft, refuse), { outcome: "refused", problems: ["Sign in to this gateway as an admin to publish."] });
  assert.equal((await core.readAppsGatewayVersion(id, draft.number)).state, "draft");
  assert.deepEqual(await publishEvents(id), []);
  await publishRemote(id, draft);
  assert.deepEqual(await publishRemote(id, draft), { outcome: "refused", problems: [`Version ${draft.number} is candidate, and only the draft is published. Copy it into the draft to publish it again.`] });
});

test("a remote publish refuses a document a remote gateway cannot run, before anything changes", async (t) => {
  const id = await remoteGateway(t);
  const draft = await core.replaceAppsGatewayDraft(id, { ...remoteDocument(["first"]), oidc: { ...remoteDocument().oidc, issuer: "http://idp.example.com" } });
  assert.deepEqual(await publishRemote(id, draft), { outcome: "refused", problems: ["the gateway's oidc.issuer must be an https address, or http on a loopback address"] });
  assert.equal((await core.readAppsGatewayVersion(id, draft.number)).state, "draft");
});
