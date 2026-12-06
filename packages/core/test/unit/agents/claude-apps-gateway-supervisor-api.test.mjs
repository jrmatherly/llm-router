import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { connect, createServer } from "node:net";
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
let addAppsGateway, removeAppsGateway, APP_CONFIG_DB_FILE, createBetterSqliteDatabase, addAppsGatewaySupervisor, listAppsGatewaySupervisors, revokeAppsGatewaySupervisor;
let writeAppsGatewayVersion, startAppsGatewaySupervisorApi, appsGatewaySupervisorApiAddress, startWebManagementServer, activeHash;
before(async () => {
  ({ addAppsGateway, removeAppsGateway } = await import("@llmr/core/config/config.ts"));
  ({ APP_CONFIG_DB_FILE } = await import("@llmr/core/config/constants.ts"));
  ({ createBetterSqliteDatabase } = await import("@llmr/core/storage/sqlite-native.ts"));
  ({ addAppsGatewaySupervisor, listAppsGatewaySupervisors, revokeAppsGatewaySupervisor } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/supervisors.ts"));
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

// Each start is closed when its test ends, so a failed assertion does not leave a listener that holds the file open. A
// runtime the test closed itself refuses a second close, which is no fault here.
function opened(t, starting) {
  t.after(() => starting.then((runtime) => runtime.close()).catch(() => {}));
  return starting;
}

const startedApi = (t, options) => opened(t, startAppsGatewaySupervisorApi(options));
const startedWeb = (t, options) => opened(t, startWebManagementServer({ authToken: webToken, host: "127.0.0.1", port: 0, startGateway: false, ...options }));

async function served(t) {
  const { gateway, token } = await gatewayWithSupervisor(t);
  const api = await startedApi(t, { host: "127.0.0.1", port: 0 });
  const base = `http://127.0.0.1:${api.address.port}`;
  const report = { instance: "instance-1", protocol: 1, running: activeHash, state: "running" };
  const poll = (body = report, { headers = { authorization: `Bearer ${token}` }, method = "POST", pathname = pollPath } = {}) =>
    fetch(`${base}${pathname}`, { body: method === "GET" ? undefined : typeof body === "string" ? body : JSON.stringify(body), headers: { "content-type": "application/json", ...headers }, method });
  return { api, base, gateway, poll, report, token };
}

// Sends `text` on a raw socket and gives what came back once the server answers, closes, or `waitMs` passes.
function raw(t, port, text, { waitMs = 1500 } = {}) {
  return new Promise((resolve) => {
    const socket = connect(port, "127.0.0.1");
    t.after(() => socket.destroy());
    let data = "";
    const done = () => {
      clearTimeout(timer);
      socket.destroy();
      resolve(data);
    };
    const timer = setTimeout(done, waitMs);
    socket.on("data", (chunk) => {
      data += chunk.toString("latin1");
      if (data.includes("\r\n\r\n")) done();
    });
    socket.on("close", done);
    socket.on("error", () => {});
    socket.on("connect", () => socket.write(text));
  });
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
  await assert.rejects(startedApi(t, { host: "127.0.0.1", port }), (error) => error.message.includes(String(port)));
  holder.close();
  await new Promise((resolve) => holder.once("close", resolve));
  const api = await startedApi(t, { host: "127.0.0.1", port });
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

test("F-GATEWAY-118 a report that names another gateway is 409 with the token's gateway", async (t) => {
  const { gateway, poll, report } = await served(t);
  const other = await poll({ ...report, gatewayId: randomUUID() });
  assert.equal(other.status, 409);
  assert.deepEqual(await other.json(), { error: "This token is for another gateway.", gatewayId: gateway.id });
  assert.equal((await poll({ ...report, gatewayId: gateway.id })).status, 200);
  await revokeAppsGatewaySupervisor(gateway.id, "edge-1", asOperator);
  const revoked = await poll({ ...report, gatewayId: randomUUID() });
  assert.equal(revoked.status, 401);
  assert.equal((await revoked.json()).gatewayId, undefined, "a revoked token learns no gateway id");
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
  for (const [body, error] of [
    ["not json", "The body is not a supervisor's report."],
    ["null", "The body is not a supervisor's report."],
    ["[]", "The body is not a supervisor's report."],
    [JSON.stringify({ ...report, state: "unsupported" }), "The body is not a supervisor's report: its state is not valid."],
    [JSON.stringify({ ...report, running: undefined }), "The body is not a supervisor's report: its running is not valid."]
  ]) {
    const response = await poll(body);
    assert.equal(response.status, 400, body);
    assert.deepEqual(await response.json(), { error }, body);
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

test("an active version whose upstream the variable no longer lists is 503 with a reason that names the host and the variable", async (t) => {
  t.mock.method(console, "error", () => {});
  const previous = process.env.LLMR_APPS_GATEWAY_HTTP_HOSTS;
  t.after(() => {
    if (previous === undefined) delete process.env.LLMR_APPS_GATEWAY_HTTP_HOSTS;
    else process.env.LLMR_APPS_GATEWAY_HTTP_HOSTS = previous;
  });
  const gateway = (await addAppsGateway({ name: `Remote ${randomUUID()}`, url: `https://gw-${randomUUID()}.example.test` })).at(-1);
  t.after(() => removeAppsGateway(gateway.id));
  process.env.LLMR_APPS_GATEWAY_HTTP_HOSTS = "llmr";
  await writeAppsGatewayVersion(gateway.id, { ...remoteDocument(), upstream: { baseUrl: "http://llmr:8080", keyRef: "env:GATEWAY_SECRET_KEY", kind: "llmr-at" } });
  const { token } = await addAppsGatewaySupervisor(gateway.id, "edge-1", asOperator);
  delete process.env.LLMR_APPS_GATEWAY_HTTP_HOSTS;
  const api = await startedApi(t, { host: "127.0.0.1", port: 0 });
  const response = await fetch(`http://127.0.0.1:${api.address.port}${pollPath}`, {
    body: JSON.stringify({ instance: "instance-1", protocol: 1, running: activeHash, state: "running" }),
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    method: "POST"
  });
  assert.equal(response.status, 503);
  const { error } = await response.json();
  assert.match(error, /\bllmr\b/);
  assert.match(error, /LLMR_APPS_GATEWAY_HTTP_HOSTS/);
  assert.ok(!error.includes("http://llmr:8080"));
});

test("close() ends the listener", async (t) => {
  const api = await startedApi(t, { host: "127.0.0.1", port: 0 });
  await api.close();
  await assert.rejects(fetch(`http://127.0.0.1:${api.address.port}${pollPath}`, { body: "{}", method: "POST" }));
});

test("the web server starts no supervisor API unless asked, starts it on the port asked, and closes it when it closes", async (t) => {
  const { token } = await gatewayWithSupervisor(t);
  const plain = await startedWeb(t, {});
  assert.equal(appsGatewaySupervisorApiAddress(), null);
  assert.equal(plain.supervisorApi, null);
  await plain.close();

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
  const runtime = await startedWeb(t, {});
  assert.deepEqual(runtime.supervisorApi, { host: "127.0.0.1", port });
  await runtime.close();
  for (const value of ["0", "x", "65536"]) {
    process.env.LLMR_SUPERVISOR_API_PORT = value;
    await assert.rejects(startedWeb(t, {}), /LLMR_SUPERVISOR_API_PORT/, value);
  }
});

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const head = (token, extra) => `POST ${pollPath} HTTP/1.1\r\nHost: x\r\nAuthorization: Bearer ${token}\r\nContent-Type: application/json\r\n${extra}\r\n`;

test("a request target that is not a path answers 404 with no token, and logs nothing", async (t) => {
  const lines = [];
  for (const method of ["warn", "error"]) t.mock.method(console, method, (...args) => lines.push(args.join(" ")));
  const { api } = await served(t);
  for (const target of ["//", "http://["]) {
    assert.match(await raw(t, api.address.port, `POST ${target} HTTP/1.1\r\nHost: x\r\nContent-Length: 0\r\n\r\n`), /^HTTP\/1\.1 404 /, target);
  }
  assert.deepEqual(lines, []);
});

test("a poll whose body its client cuts off logs no failure of the store", async (t) => {
  const lines = [];
  for (const method of ["warn", "error"]) t.mock.method(console, method, (...args) => lines.push(args.join(" ")));
  const { api, token } = await served(t);
  const socket = connect(api.address.port, "127.0.0.1");
  t.after(() => socket.destroy());
  socket.on("error", () => {});
  await new Promise((resolve) => socket.once("connect", resolve));
  socket.write(`${head(token, "Content-Length: 100\r\n")}{`);
  await delay(100);
  socket.destroy();
  await delay(200);
  assert.deepEqual(lines, []);
});

test("an unknown token is refused before its body is read, and waits on no lock of the store", async (t) => {
  const { api } = await served(t);
  assert.match(await raw(t, api.address.port, head("llmr-sup-nope", "Content-Length: 1000\r\n"), { waitMs: 1000 }), /^HTTP\/1\.1 401 /);
  const database = createBetterSqliteDatabase(APP_CONFIG_DB_FILE);
  t.after(() => database.close());
  database.exec("BEGIN IMMEDIATE");
  try {
    const started = performance.now();
    const response = await fetch(`http://127.0.0.1:${api.address.port}${pollPath}`, { body: "{}", headers: { authorization: "Bearer llmr-sup-nope" }, method: "POST" });
    assert.equal(response.status, 401);
    assert.ok(performance.now() - started < 1000, `answered after ${performance.now() - started} ms`);
  } finally {
    database.exec("COMMIT");
  }
});

test("a revoked token is refused before its body is read, and waits on no lock of the store", async (t) => {
  const { api, gateway, token } = await served(t);
  await revokeAppsGatewaySupervisor(gateway.id, "edge-1", asOperator);
  assert.match(await raw(t, api.address.port, head(token, "Content-Length: 1000\r\n"), { waitMs: 1000 }), /^HTTP\/1\.1 401 /);
  const database = createBetterSqliteDatabase(APP_CONFIG_DB_FILE);
  t.after(() => database.close());
  database.exec("BEGIN IMMEDIATE");
  try {
    const started = performance.now();
    const response = await fetch(`http://127.0.0.1:${api.address.port}${pollPath}`, { body: "{}", headers: { authorization: `Bearer ${token}` }, method: "POST" });
    assert.equal(response.status, 401);
    assert.ok(performance.now() - started < 1000, `answered after ${performance.now() - started} ms`);
  } finally {
    database.exec("COMMIT");
  }
});

test("a streamed body over 256 KiB is 413", async (t) => {
  const { api, token } = await served(t);
  const big = "x".repeat(300 * 1024);
  const answer = await raw(t, api.address.port, `${head(token, "Transfer-Encoding: chunked\r\n")}${big.length.toString(16)}\r\n${big}\r\n0\r\n\r\n`);
  assert.match(answer, /^HTTP\/1\.1 413 /);
});

test("close() ends a connection whose request is still arriving", async (t) => {
  const { api, token } = await served(t);
  const socket = connect(api.address.port, "127.0.0.1");
  t.after(() => socket.destroy());
  socket.on("error", () => {});
  await new Promise((resolve) => socket.once("connect", resolve));
  socket.write(`${head(token, "Content-Length: 100\r\n")}{`);
  await delay(100);
  const closed = await Promise.race([api.close().then(() => "closed"), delay(1000).then(() => "held")]);
  socket.destroy();
  assert.equal(closed, "closed");
});

test("a report's instance and binary are capped, and its failure keeps the last 100 lines, each cut to 2000 characters", async (t) => {
  const { gateway, poll, report } = await served(t);
  const instance = "i".repeat(128);
  const failed = (lines) => ({ documentHash: activeHash, lines, outcome: "failed", takenAt: new Date(0).toISOString() });
  assert.equal((await poll({ ...report, binary: "b".repeat(128), failed: failed(Array(100).fill("l".repeat(2000))), instance })).status, 200);
  for (const [label, body] of [
    ["instance", { ...report, instance: `${instance}i` }],
    ["binary", { ...report, binary: "b".repeat(129), instance }]
  ]) {
    const response = await poll(body);
    assert.equal(response.status, 400, label);
    assert.deepEqual(await response.json(), { error: `The body is not a supervisor's report: its ${label} is not valid.` }, label);
  }
  const lines = Array.from({ length: 150 }, (_, index) => `line ${index} `.padEnd(index === 149 ? 2500 : 10, "x"));
  assert.equal((await poll({ ...report, failed: failed(lines), instance })).status, 200);
  const [supervisor] = await listAppsGatewaySupervisors(gateway.id);
  const kept = supervisor.report.failed.lines;
  assert.equal(kept.length, 100);
  assert.equal(kept[0], lines[50]);
  assert.equal(kept.at(-1), lines[149].slice(0, 2000));
});

test("a supervisor API host in brackets listens on that address", async (t) => {
  const { token } = await gatewayWithSupervisor(t);
  const runtime = await startedWeb(t, { supervisorApiHost: "[::1]", supervisorApiPort: 0 });
  assert.equal(runtime.supervisorApi.host, "::1");
  const body = JSON.stringify({ instance: "instance-1", protocol: 1, running: activeHash, state: "running" });
  assert.equal((await fetch(`http://[::1]:${runtime.supervisorApi.port}${pollPath}`, { body, headers: { authorization: `Bearer ${token}` }, method: "POST" })).status, 200);
});

test("a supervisor API that cannot listen leaves no web server listening", async (t) => {
  const holder = await heldPort();
  t.after(() => holder.close());
  const free = await heldPort();
  const webPort = free.address().port;
  await new Promise((resolve) => free.close(resolve));
  await assert.rejects(startedWeb(t, { port: webPort, supervisorApiPort: holder.address().port }), new RegExp(String(holder.address().port)));
  await assert.rejects(fetch(`http://127.0.0.1:${webPort}/`));
});

test("the web server's close closes the supervisor API before anything else", async (t) => {
  const { token } = await gatewayWithSupervisor(t);
  const runtime = await startedWeb(t, { supervisorApiPort: 0 });
  const socket = connect(new URL(runtime.url).port, "127.0.0.1");
  t.after(() => socket.destroy());
  socket.on("error", () => {});
  await new Promise((resolve) => socket.once("connect", resolve));
  socket.write(`POST /api/llmr/rpc HTTP/1.1\r\nHost: ${new URL(runtime.url).host}\r\nContent-Length: 100\r\n\r\n{`);
  await delay(100);
  const closing = runtime.close();
  await delay(100);
  const body = JSON.stringify({ instance: "instance-1", protocol: 1, running: activeHash, state: "running" });
  const polled = await fetch(`http://127.0.0.1:${runtime.supervisorApi.port}${pollPath}`, { body, headers: { authorization: `Bearer ${token}` }, method: "POST" }).then((response) => response.status, () => "refused");
  socket.destroy();
  await closing;
  assert.equal(polled, "refused");
});
