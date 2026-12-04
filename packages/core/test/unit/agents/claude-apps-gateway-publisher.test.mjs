import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { appendFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { writeFakeAppsGateway } from "../../support/fake-apps-gateway.mjs";
import { reserveLoopbackPort } from "../../support/loopback-listener.mjs";
import { testTempRoot } from "../../support/test-temp-dir.mjs";

const skip = process.platform === "win32";
// The modules that read the home are imported once it is set, because a bundled file is given a home of its own at load.
const home = mkdtempSync(path.join(testTempRoot, "apps-gateway-publisher-"));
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
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/gateway-process.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/publisher.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/versions.ts")),
    ...(await import("@llmr/core/config/config-repository.ts")),
    ...(await import("@llmr/core/config/constants.ts"))
  };
  assert.ok(path.resolve(core.APP_CONFIG_DB_FILE).startsWith(home), "the config database lives in this file's home");
});
const fakeBinary = skip ? "" : writeFakeAppsGateway(path.join(testTempRoot, `apps-gateway-publisher-${randomUUID()}`));
const refusal = "Sign in to this gateway as an admin to publish.";
const adminRoute = "/v1/organizations/spend_limits";
const person = { email: "ada@example.com", kind: "person", sub: "sub-ada" };
const operator = { kind: "operator" };
const running = { pid: 1, restarts: 0, since: 1, state: "running" };

// A gateway with version 1 in the store and its own state folder. `serve` starts the fake on its address: "ready", or
// "never-ready"; with none, nothing answers there.
async function gatewayWith(t, { adminGroups = ["admins"], answers, serve } = {}) {
  const id = randomUUID();
  const port = await reserveLoopbackPort();
  const stateDir = path.join(home, "gateways", id);
  mkdirSync(stateDir, { recursive: true });
  const refs = ["oidc-client-secret", "jwt-secret", "postgres-url", "upstream-api-key"].map((name) => core.appsGatewaySecretRef(id, name));
  await core.writeAppsGatewayVersion(id, {
    adminGroups,
    autoIncludeBuiltinModels: true,
    drainSeconds: 25,
    extra: {},
    listen: { host: "127.0.0.1", port },
    oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr", clientSecretRef: refs[0], issuer: "https://idp.example.com" },
    session: { jwtSecretRefs: [refs[1]], ttlHours: 8 },
    store: { postgresUrlRef: refs[2] },
    upstream: { apiKeyRef: refs[3], kind: "anthropic" }
  });
  const gateway = { binaryPath: fakeBinary, id, mode: "owned", name: "Test", stateDir, url: `http://127.0.0.1:${port}` };
  if (answers) writeFileSync(path.join(stateDir, "fake-answers"), JSON.stringify(answers));
  if (serve === "never-ready") writeFileSync(path.join(stateDir, "fake-never-ready"), "");
  if (serve) {
    const configFile = path.join(stateDir, "gateway.yaml");
    writeFileSync(configFile, `listen:\n  port: ${port}\n`);
    const child = spawn(fakeBinary, ["gateway", "--config", configFile], { stdio: "ignore" });
    t.after(() => child.kill("SIGKILL"));
    await waitForAnswer(gateway.url);
  }
  const active = await core.readActiveAppsGatewayVersion(id);
  const liveSince = Date.parse((await core.readAppsGatewayVersion(id, active.number)).updatedAt);
  return { gateway, liveSince };
}

async function waitForAnswer(url) {
  for (let i = 0; i < 250; i += 1) {
    try {
      await fetch(`${url}/healthz`);
      return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`timed out waiting for ${url}`);
}

function token(claims) {
  return ["e30", Buffer.from(JSON.stringify(claims)).toString("base64url"), "sig"].join(".");
}

function sessionFor(gateway, overrides = {}) {
  return { accessToken: token({ email: person.email, sub: person.sub }), expiresAt: Math.floor(Date.now() / 1000) + 3600, gatewayUrl: gateway.url, models: [], ...overrides };
}

// The actor and the basis. The session the checks ask with is the last test's.
async function resolve(gateway, process, session) {
  const { session: _held, ...publisher } = await core.resolveAppsGatewayPublisher(async () => ({ gateway, session }), gateway, process);
  return publisher;
}

// One audit line of the gateway's log, `offsetMs` after the active version went live.
function logLine(gateway, liveSince, offsetMs, evt, result) {
  appendFileSync(path.join(gateway.stateDir, "gateway.log"), `${JSON.stringify({ evt, ts: new Date(liveSince + offsetMs).toISOString(), ...(result ? { result } : {}) })}\n`);
}

function noise(gateway, liveSince, from) {
  for (let i = 0; i < 300; i += 1) logLine(gateway, liveSince, from + i, "auth.denied");
  for (let i = 0; i < 300; i += 1) logLine(gateway, liveSince, from + 300 + i, "device.authorize", "success");
}

test("a session the gateway answers 200 to on the admin read publishes as the person, an admin", { skip }, async (t) => {
  const { gateway } = await gatewayWith(t, { answers: { [adminRoute]: 200 }, serve: "ready" });
  assert.deepEqual(await resolve(gateway, running, sessionFor(gateway)), { actor: person, basis: "admin" });
});

test("a session that is not an admin's, on a ready gateway with an admin group, is refused", { skip }, async (t) => {
  const notAdmin = await gatewayWith(t, { answers: { [adminRoute]: 401, "/managed/settings": 200 }, serve: "ready" });
  await assert.rejects(resolve(notAdmin.gateway, running, sessionFor(notAdmin.gateway)), { message: refusal });
  const forbidden = await gatewayWith(t, { answers: { [adminRoute]: 403 }, serve: "ready" });
  await assert.rejects(resolve(forbidden.gateway, running, sessionFor(forbidden.gateway)), { message: refusal });
});

test("an admin check that fails, with no other basis, is refused as a failed check, with its error when there is one", { skip }, async (t) => {
  const erred = await gatewayWith(t, { answers: { [adminRoute]: 500 }, serve: "ready" });
  await assert.rejects(resolve(erred.gateway, running, sessionFor(erred.gateway)), { message: "LLM Router could not check whether you are an admin of this gateway." });
  const dropped = await gatewayWith(t, { answers: { [adminRoute]: "destroy" }, serve: "ready" });
  await assert.rejects(resolve(dropped.gateway, running, sessionFor(dropped.gateway)), { message: /^LLM Router could not check whether you are an admin of this gateway: fetch failed: .+\.$/ });
});

test("a stored sign-in that could not be loaded is the refusal when no basis holds, and does not stop a down gateway's publish", { skip }, async (t) => {
  const sessionError = new Error("The gateway refused the stored sign-in's refresh.");
  const { gateway } = await gatewayWith(t, { serve: "ready" });
  await assert.rejects(core.resolveAppsGatewayPublisher(async () => ({ gateway, session: undefined, sessionError }), gateway, running), { message: sessionError.message });
  const down = (await gatewayWith(t)).gateway;
  const crashed = { restarts: 1, since: 1, state: "crashed" };
  assert.deepEqual(await core.resolveAppsGatewayPublisher(async () => ({ gateway: down, session: undefined, sessionError }), down, crashed), { actor: operator, basis: "gateway-down" });
});

test("a crashed gateway, with or without a restart pending, is down: the person with a session, else the operator", { skip }, async (t) => {
  const { gateway } = await gatewayWith(t);
  const crashed = { lastExit: { code: 1, signal: null }, restarts: 1, since: 1, state: "crashed" };
  assert.deepEqual(await resolve(gateway, crashed), { actor: operator, basis: "gateway-down" });
  assert.deepEqual(await resolve(gateway, { ...crashed, nextStartAt: Date.now() + 60_000 }), { actor: operator, basis: "gateway-down" });
  assert.deepEqual(await resolve(gateway, crashed, sessionFor(gateway)), { actor: person, basis: "gateway-down" });
});

test("a running gateway that is not ready, or does not answer, is down", { skip }, async (t) => {
  const notReady = await gatewayWith(t, { serve: "never-ready" });
  assert.deepEqual(await resolve(notReady.gateway, running), { actor: operator, basis: "gateway-down" });
  const silent = await gatewayWith(t);
  assert.deepEqual(await resolve(silent.gateway, running, sessionFor(silent.gateway)), { actor: person, basis: "gateway-down" });
});

test("a stopped gateway is not down for the rule: the publish itself refuses it", { skip }, async (t) => {
  const { gateway } = await gatewayWith(t);
  await assert.rejects(resolve(gateway, { restarts: 0, since: 1, state: "stopped" }), { message: refusal });
});

test("a crashed gateway that came back before the act ran is judged as running", { skip }, async (t) => {
  const { gateway } = await gatewayWith(t, { serve: "ready" });
  await assert.rejects(resolve(gateway, running), { message: refusal });
});

test("an active version with no admin group publishes with no admin", { skip }, async (t) => {
  const { gateway } = await gatewayWith(t, { adminGroups: [], serve: "ready" });
  assert.deepEqual(await resolve(gateway, running), { actor: operator, basis: "no-admin-group" });
  assert.deepEqual(await resolve(gateway, running, sessionFor(gateway)), { actor: person, basis: "no-admin-group" });
});

test("the first basis that holds is the one recorded", { skip }, async (t) => {
  const admin = await gatewayWith(t, { adminGroups: [], answers: { [adminRoute]: 200 }, serve: "ready" });
  assert.deepEqual(await resolve(admin.gateway, running, sessionFor(admin.gateway)), { actor: person, basis: "admin" });
  const down = await gatewayWith(t, { adminGroups: [] });
  logLine(down.gateway, down.liveSince, 1000, "session.mint", "invalid_client");
  assert.deepEqual(await resolve(down.gateway, { restarts: 1, since: 1, state: "crashed" }), { actor: operator, basis: "gateway-down" });
  const noGroup = await gatewayWith(t, { adminGroups: [], serve: "ready" });
  logLine(noGroup.gateway, noGroup.liveSince, 1000, "session.mint", "invalid_client");
  assert.deepEqual(await resolve(noGroup.gateway, running), { actor: operator, basis: "no-admin-group" });
});

test("a failed sign-in since the active version went live, and no success since, is sign-in failing", { skip }, async (t) => {
  const { gateway, liveSince } = await gatewayWith(t, { serve: "ready" });
  logLine(gateway, liveSince, -60_000, "session.mint", "success");
  logLine(gateway, liveSince, 1000, "session.mint", "invalid_client");
  assert.deepEqual(await resolve(gateway, running), { actor: operator, basis: "sign-in-failing" });
});

test("a failed sign-in before the active version went live does not count", { skip }, async (t) => {
  const { gateway, liveSince } = await gatewayWith(t, { serve: "ready" });
  logLine(gateway, liveSince, -60_000, "session.mint", "invalid_client");
  await assert.rejects(resolve(gateway, running), { message: refusal });
});

test("a failed refresh alone is refused", { skip }, async (t) => {
  const { gateway, liveSince } = await gatewayWith(t, { serve: "ready" });
  logLine(gateway, liveSince, 1000, "session.refresh", "invalid_grant");
  await assert.rejects(resolve(gateway, running), { message: refusal });
});

test("a successful refresh since that time, before or after the failure, is refused", { skip }, async (t) => {
  const before = await gatewayWith(t, { serve: "ready" });
  logLine(before.gateway, before.liveSince, 1000, "session.refresh", "success");
  logLine(before.gateway, before.liveSince, 2000, "session.mint", "invalid_client");
  await assert.rejects(resolve(before.gateway, running), { message: refusal });
  const after = await gatewayWith(t, { serve: "ready" });
  logLine(after.gateway, after.liveSince, 1000, "session.mint", "invalid_client");
  logLine(after.gateway, after.liveSince, 2000, "session.refresh", "success");
  await assert.rejects(resolve(after.gateway, running), { message: refusal });
});

test("a failure behind 300 auth.denied and 300 device.authorize lines is still found, and so is a success", { skip }, async (t) => {
  const failing = await gatewayWith(t, { serve: "ready" });
  logLine(failing.gateway, failing.liveSince, 1000, "session.mint", "invalid_client");
  noise(failing.gateway, failing.liveSince, 2000);
  assert.deepEqual(await resolve(failing.gateway, running), { actor: operator, basis: "sign-in-failing" });
  const recovered = await gatewayWith(t, { serve: "ready" });
  logLine(recovered.gateway, recovered.liveSince, 1000, "session.mint", "invalid_client");
  logLine(recovered.gateway, recovered.liveSince, 1500, "session.mint", "success");
  noise(recovered.gateway, recovered.liveSince, 2000);
  await assert.rejects(resolve(recovered.gateway, running), { message: refusal });
});

test("a log cut past that time with no failure left in it is refused", { skip }, async (t) => {
  const { gateway, liveSince } = await gatewayWith(t, { serve: "ready" });
  logLine(gateway, liveSince, 1000, "session.mint", "invalid_client");
  noise(gateway, liveSince, 2000);
  core.trimAppsGatewayLog(gateway.stateDir, 4096);
  await assert.rejects(resolve(gateway, running), { message: refusal });
});

// More than the 8 MB the scan reads, in one write.
function bulkDenied(gateway, liveSince, from) {
  const lines = [];
  // Each line is over 50 bytes.
  for (let i = 0; i < Math.ceil(core.appsGatewayLogCapBytes / 50); i += 1) lines.push(JSON.stringify({ evt: "auth.denied", ts: new Date(liveSince + from + i).toISOString() }));
  appendFileSync(path.join(gateway.stateDir, "gateway.log"), `${lines.join("\n")}\n`);
}

test("a success since go-live pushed out of the 8 MB the scan reads, then a failed sign-in, is refused", { skip }, async (t) => {
  const { gateway, liveSince } = await gatewayWith(t, { serve: "ready" });
  logLine(gateway, liveSince, 1000, "session.mint", "success");
  bulkDenied(gateway, liveSince, 2000);
  logLine(gateway, liveSince, 200_000, "session.mint", "invalid_client");
  await assert.rejects(resolve(gateway, running), { message: refusal });
});

test("a success since go-live that the trim cut, then a failed sign-in, is refused", { skip }, async (t) => {
  const { gateway, liveSince } = await gatewayWith(t, { serve: "ready" });
  logLine(gateway, liveSince, 1000, "session.mint", "success");
  noise(gateway, liveSince, 2000);
  core.trimAppsGatewayLog(gateway.stateDir, 4096);
  logLine(gateway, liveSince, 5000, "session.mint", "invalid_client");
  await assert.rejects(resolve(gateway, running), { message: refusal });
});

test("a short log that starts after go-live, as a fresh quiet gateway's does, with a failed sign-in, is sign-in failing", { skip }, async (t) => {
  const { gateway, liveSince } = await gatewayWith(t, { serve: "ready" });
  appendFileSync(path.join(gateway.stateDir, "gateway.log"), "the gateway's own first message\n");
  logLine(gateway, liveSince, 1000, "session.mint", "invalid_client");
  assert.deepEqual(await resolve(gateway, running), { actor: operator, basis: "sign-in-failing" });
});

test("a log cut once whose oldest audit line is from before go-live, with a failed sign-in since, is sign-in failing", { skip }, async (t) => {
  const { gateway, liveSince } = await gatewayWith(t, { serve: "ready" });
  writeFileSync(path.join(gateway.stateDir, "gateway.log.cut"), "");
  logLine(gateway, liveSince, -60_000, "auth.denied");
  logLine(gateway, liveSince, 1000, "session.mint", "invalid_client");
  assert.deepEqual(await resolve(gateway, running), { actor: operator, basis: "sign-in-failing" });
});

test("an expired session with no refresh is treated as no session", { skip }, async (t) => {
  const { gateway } = await gatewayWith(t, { answers: { [adminRoute]: 200 }, serve: "ready" });
  const expired = sessionFor(gateway, { expiresAt: Math.floor(Date.now() / 1000) - 10 });
  await assert.rejects(resolve(gateway, running, expired), { message: refusal });
  assert.deepEqual(await resolve(gateway, { restarts: 1, since: 1, state: "crashed" }, expired), { actor: operator, basis: "gateway-down" });
});

test("the publisher carries the unexpired session it was resolved with, for the checks after a promotion, and no other", { skip }, async (t) => {
  const { gateway } = await gatewayWith(t, { answers: { [adminRoute]: 200 }, serve: "ready" });
  const session = sessionFor(gateway);
  const target = (held) => async () => ({ gateway, session: held });
  assert.deepEqual(await core.resolveAppsGatewayPublisher(target(session), gateway, running), { actor: person, basis: "admin", session });
  const down = (await gatewayWith(t)).gateway;
  const downTarget = (held) => async () => ({ gateway: down, session: held });
  const crashed = { restarts: 1, since: 1, state: "crashed" };
  const downSession = sessionFor(down);
  assert.deepEqual(await core.resolveAppsGatewayPublisher(downTarget(downSession), down, crashed), { actor: person, basis: "gateway-down", session: downSession });
  const expired = sessionFor(down, { expiresAt: Math.floor(Date.now() / 1000) - 10 });
  assert.equal("session" in await core.resolveAppsGatewayPublisher(downTarget(expired), down, crashed), false);
  assert.equal("session" in await core.resolveAppsGatewayPublisher(downTarget(undefined), down, crashed), false);
});
