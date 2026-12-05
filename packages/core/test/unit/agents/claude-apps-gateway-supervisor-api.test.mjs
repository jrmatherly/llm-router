import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";
import test, { after, before } from "node:test";
import { removeTestDir, testTempRoot } from "../../support/test-temp-dir.mjs";

// The store of this file is its own, so one test can break it without reaching another file's.
const previousEnv = Object.fromEntries(["LLMR_INTERNAL_APP_DATA_DIR", "LLMR_INTERNAL_HOME_DIR", "LLMR_INTERNAL_USER_DATA_DIR", "LLMR_MODEL_CATALOG_PATH"].map((key) => [key, process.env[key]]));
const runtimeRoot = mkdtempSync(path.join(testTempRoot, "llmr-supervisor-api-test-"));
process.env.LLMR_INTERNAL_APP_DATA_DIR = path.join(runtimeRoot, "app-data");
process.env.LLMR_INTERNAL_HOME_DIR = path.join(runtimeRoot, "home");
process.env.LLMR_INTERNAL_USER_DATA_DIR = path.join(runtimeRoot, "user-data");
process.env.LLMR_MODEL_CATALOG_PATH = path.resolve("packages", "core", "models.json");
after(() => {
  for (const [key, value] of Object.entries(previousEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  removeTestDir(runtimeRoot, ["config.sqlite", "request-logs.sqlite", "usage.sqlite"]);
});

// Imported once the store's folders are set above.
let addAppsGateway, removeAppsGateway, APP_CONFIG_DB_FILE, createBetterSqliteDatabase, addAppsGatewaySupervisor, revokeAppsGatewaySupervisor;
let writeAppsGatewayVersion, startAppsGatewaySupervisorApi, appsGatewaySupervisorApiAddress, startWebManagementServer, activeHash;
before(async () => {
  ({ addAppsGateway, removeAppsGateway } = await import("@llmr/core/config/config.ts"));
  ({ APP_CONFIG_DB_FILE } = await import("@llmr/core/config/constants.ts"));
  ({ createBetterSqliteDatabase } = await import("@llmr/core/storage/sqlite-native.ts"));
  ({ addAppsGatewaySupervisor, revokeAppsGatewaySupervisor } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/supervisors.ts"));
  ({ writeAppsGatewayVersion } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/versions.ts"));
  ({ startAppsGatewaySupervisorApi } = await import("@llmr/core/agents/claude-apps-gateway/supervisor-api.ts"));
  ({ appsGatewaySupervisorApiAddress, startWebManagementServer } = await import("@llmr/core/web/management-server.ts"));
  const { appsGatewayDocumentHash } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/document.ts");
  activeHash = appsGatewayDocumentHash(remoteDocument());
});

const asOperator = async () => ({ actor: { kind: "operator" }, basis: "admin" });
const pollPath = "/apps-gateway/supervisor/v1/poll";
const webToken = "test-web-auth-token-0123456789abcdef";

function remoteDocument() {
  return {
    adminGroups: ["admins"],
    autoIncludeBuiltinModels: true,
    drainSeconds: 25,
    extra: {},
    listen: { host: "0.0.0.0", port: 8080, publicUrl: "https://gw.example.test" },
    oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr", clientSecretRef: "env:GATEWAY_SECRET_OIDC", issuer: "https://id.example.com" },
    session: { jwtSecretRefs: ["env:GATEWAY_SECRET_JWT"], ttlHours: 8 },
    store: { postgresUrlRef: "env:GATEWAY_SECRET_POSTGRES" },
    upstream: { keyRef: "env:GATEWAY_SECRET_KEY", kind: "anthropic" }
  };
}

async function gatewayWithSupervisor(t) {
  const gateway = (await addAppsGateway({ name: `Remote ${randomUUID()}`, url: `https://gw-${randomUUID()}.example.test` })).at(-1);
  t.after(() => removeAppsGateway(gateway.id));
  await writeAppsGatewayVersion(gateway.id, remoteDocument());
  const { token } = await addAppsGatewaySupervisor(gateway.id, "edge-1", asOperator);
  return { gateway, token };
}

async function served(t) {
  const { gateway, token } = await gatewayWithSupervisor(t);
  const api = await startAppsGatewaySupervisorApi({ host: "127.0.0.1", port: 0 });
  t.after(() => api.close());
  const base = `http://127.0.0.1:${api.address.port}`;
  const report = { instance: "instance-1", protocol: 1, running: activeHash, state: "running" };
  const poll = (body = report, { headers = { authorization: `Bearer ${token}` }, method = "POST", pathname = pollPath } = {}) =>
    fetch(`${base}${pathname}`, { body: method === "GET" ? undefined : typeof body === "string" ? body : JSON.stringify(body), headers: { "content-type": "application/json", ...headers }, method });
  return { api, base, gateway, poll, report, token };
}

function heldPort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

test("a poll with a good token answers 200 with the poll's answer", async (t) => {
  const { gateway, poll } = await served(t);
  const response = await poll();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /^application\/json/);
  const answer = await response.json();
  assert.deepEqual({ ...answer, active: { documentHash: answer.active.documentHash, number: answer.active.number } }, {
    active: { documentHash: activeHash, number: 1 },
    gatewayId: gateway.id,
    gatewayName: gateway.name,
    supervisor: "edge-1"
  });
});

test("it listens on exactly the port given, and a held port is an error that names it", async (t) => {
  const holder = await heldPort();
  t.after(() => holder.close());
  const { port } = holder.address();
  await assert.rejects(startAppsGatewaySupervisorApi({ host: "127.0.0.1", port }), (error) => error.message.includes(String(port)));
  holder.close();
  await new Promise((resolve) => holder.once("close", resolve));
  const api = await startAppsGatewaySupervisorApi({ host: "127.0.0.1", port });
  t.after(() => api.close());
  assert.deepEqual(api.address, { host: "127.0.0.1", port });
});

test("another path answers 404 and another method 405", async (t) => {
  const { poll } = await served(t);
  assert.equal((await poll(undefined, { pathname: "/apps-gateway/supervisor/v1/other" })).status, 404);
  assert.equal((await poll(undefined, { pathname: "/api/llmr/rpc" })).status, 404);
  assert.equal((await poll(undefined, { pathname: "/" })).status, 404);
  assert.equal((await poll(undefined, { method: "GET" })).status, 405);
  assert.equal((await poll(undefined, { method: "PUT" })).status, 405);
});

test("no token, a malformed one, an unknown one, a revoked one and the web token are each 401", async (t) => {
  const { gateway, poll, token } = await served(t);
  for (const headers of [{}, { authorization: token }, { authorization: "Bearer" }, { authorization: `Basic ${token}` }, { authorization: `Bearer ${token}x` }, { authorization: `Bearer ${webToken}` }, { "x-llmr-web-auth": webToken }]) {
    const response = await poll(undefined, { headers });
    assert.equal(response.status, 401, JSON.stringify(headers));
    assert.ok(!(await response.text()).includes(token));
  }
  await revokeAppsGatewaySupervisor(gateway.id, "edge-1", asOperator);
  assert.equal((await poll()).status, 401);
});

test("a wrong protocol and a second instance are 409, a body over 256 KiB 413, and a body that is not a report 400", async (t) => {
  const { poll, report } = await served(t);
  const protocol = await poll({ ...report, protocol: 2 });
  assert.equal(protocol.status, 409);
  assert.equal((await protocol.json()).protocol, 1);
  assert.equal((await poll()).status, 200);
  const inUse = await poll({ ...report, instance: "instance-2" });
  assert.equal(inUse.status, 409);
  assert.match((await inUse.json()).error, /Another supervisor is using this token\./);
  assert.equal((await poll({ ...report, padding: "x".repeat(256 * 1024) })).status, 413);
  for (const body of ["not json", "null", "[]", JSON.stringify({ ...report, state: "unsupported" }), JSON.stringify({ ...report, running: undefined })]) {
    assert.equal((await poll(body)).status, 400, body);
  }
  assert.equal((await poll()).status, 200);
});

test("no answer carries a token, and nothing the listener logs holds one", async (t) => {
  const lines = [];
  for (const method of ["log", "info", "warn", "error"]) t.mock.method(console, method, (...args) => lines.push(args.join(" ")));
  const { poll, report, token } = await served(t);
  const answers = [];
  for (const [body, options] of [[report, {}], [{ ...report, protocol: 2 }, {}], ["x", {}], [report, { headers: { authorization: `Bearer ${token}x` } }], [report, { pathname: "/x" }]]) {
    answers.push(await (await poll(body, options)).text());
  }
  const secret = token.slice("llmr-sup-".length);
  assert.ok(answers.every((text) => !text.includes(secret)));
  assert.ok(lines.every((line) => !line.includes(secret)));
});

test("a store that cannot be read is 503", async (t) => {
  const { poll } = await served(t);
  const database = createBetterSqliteDatabase(APP_CONFIG_DB_FILE);
  t.after(() => database.close());
  database.exec("ALTER TABLE apps_gateway_supervisors RENAME TO apps_gateway_supervisors_moved");
  try {
    assert.equal((await poll()).status, 503);
  } finally {
    database.exec("ALTER TABLE apps_gateway_supervisors_moved RENAME TO apps_gateway_supervisors");
  }
  assert.equal((await poll()).status, 200);
});

test("close() ends the listener", async () => {
  const api = await startAppsGatewaySupervisorApi({ host: "127.0.0.1", port: 0 });
  await api.close();
  await assert.rejects(fetch(`http://127.0.0.1:${api.address.port}${pollPath}`, { body: "{}", method: "POST" }));
});

test("the web server starts no supervisor API unless asked, starts it on the port asked, and closes it when it closes", async (t) => {
  const { token } = await gatewayWithSupervisor(t);
  const plain = await startWebManagementServer({ authToken: webToken, host: "127.0.0.1", port: 0, startGateway: false });
  try {
    assert.equal(appsGatewaySupervisorApiAddress(), null);
    assert.equal(plain.supervisorApi, null);
  } finally {
    await plain.close();
  }

  const runtime = await startWebManagementServer({ authToken: webToken, host: "127.0.0.1", port: 0, startGateway: false, supervisorApiHost: "127.0.0.1", supervisorApiPort: 0 });
  let closed = false;
  t.after(() => closed || runtime.close());
  const address = appsGatewaySupervisorApiAddress();
  assert.deepEqual(runtime.supervisorApi, address);
  assert.equal(address.host, "127.0.0.1");
  const pollUrl = `http://127.0.0.1:${address.port}${pollPath}`;
  const report = JSON.stringify({ instance: "instance-1", protocol: 1, running: activeHash, state: "running" });
  assert.equal((await fetch(pollUrl, { body: report, headers: { authorization: `Bearer ${token}` }, method: "POST" })).status, 200);

  const rpc = await fetch(new URL("/api/llmr/rpc", runtime.url), {
    body: JSON.stringify({ args: [], method: "getConfig" }),
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json", "x-llmr-web-auth": token },
    method: "POST"
  });
  assert.equal(rpc.status, 401, "a supervisor token is not the web token");

  await runtime.close();
  closed = true;
  assert.equal(appsGatewaySupervisorApiAddress(), null);
  await assert.rejects(fetch(pollUrl, { body: report, headers: { authorization: `Bearer ${token}` }, method: "POST" }));
});

test("LLMR_SUPERVISOR_API_PORT and LLMR_SUPERVISOR_API_HOST start it, and a port that is not one is refused by name", async (t) => {
  const previous = { host: process.env.LLMR_SUPERVISOR_API_HOST, port: process.env.LLMR_SUPERVISOR_API_PORT };
  t.after(() => {
    for (const [key, value] of [["LLMR_SUPERVISOR_API_HOST", previous.host], ["LLMR_SUPERVISOR_API_PORT", previous.port]]) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const holder = await heldPort();
  const { port } = holder.address();
  await new Promise((resolve) => holder.close(resolve));
  process.env.LLMR_SUPERVISOR_API_HOST = "127.0.0.1";
  process.env.LLMR_SUPERVISOR_API_PORT = String(port);
  const runtime = await startWebManagementServer({ authToken: webToken, host: "127.0.0.1", port: 0, startGateway: false });
  try {
    assert.deepEqual(runtime.supervisorApi, { host: "127.0.0.1", port });
  } finally {
    await runtime.close();
  }
  for (const value of ["0", "x", "65536"]) {
    process.env.LLMR_SUPERVISOR_API_PORT = value;
    await assert.rejects(startWebManagementServer({ authToken: webToken, host: "127.0.0.1", port: 0, startGateway: false }), /LLMR_SUPERVISOR_API_PORT/, value);
  }
});
