import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { appendFileSync, chmodSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { appsGatewayStateDir } from "@llmr/core/config/config.ts";
import { appsGatewayActivityKind } from "@llmr/core/contracts/app.ts";
import { renderAppsGatewayConfig } from "@llmr/core/agents/claude-apps-gateway/supervisor/document.ts";
import {
  appsGatewayEnv,
  appsGatewayFiles,
  appsGatewayLogCapBytes,
  findAppsGatewayBinary,
  readAppsGatewayLogEvents,
  readAppsGatewayLogTail,
  spawnAppsGateway,
  trimAppsGatewayLog
} from "@llmr/core/agents/claude-apps-gateway/supervisor/gateway-process.ts";
import { writeFakeAppsGateway } from "../../support/fake-apps-gateway.mjs";
import { reserveLoopbackPort } from "../../support/loopback-listener.mjs";
import { testTempRoot } from "../../support/test-temp-dir.mjs";

const skip = process.platform === "win32";

function ownedGateway(overrides = {}) {
  const id = randomUUID();
  return { id, mode: "owned", name: "Test", stateDir: appsGatewayStateDir(id), url: "http://127.0.0.1:1", ...overrides };
}

function tempDir() {
  return path.join(testTempRoot, `apps-gateway-process-${randomUUID()}`);
}

function killGroupAfter(t, child) {
  t.after(() => {
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {}
  });
}

async function waitForReady(port) {
  for (let i = 0; i < 250; i += 1) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/readyz`)).status === 200) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`the fake gateway on ${port} never became ready`);
}

async function startFake(t) {
  const gateway = ownedGateway();
  const port = await reserveLoopbackPort();
  const { yaml } = renderAppsGatewayConfig({
    adminGroups: ["admins"],
    autoIncludeBuiltinModels: true,
    drainSeconds: 25,
    extra: {},
    listen: { host: "127.0.0.1", port },
    oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr", clientSecretRef: "ref-oidc", issuer: "https://idp.example.com" },
    session: { jwtSecretRefs: ["ref-jwt"], ttlHours: 8 },
    store: { postgresUrlRef: "ref-pg" },
    upstream: { apiKeyRef: "ref-key", kind: "anthropic" }
  }, {});
  const configFile = path.join(gateway.stateDir, "gateway.yaml");
  mkdirSync(gateway.stateDir, { recursive: true });
  writeFileSync(configFile, yaml);
  const binary = writeFakeAppsGateway(tempDir());
  const files = appsGatewayFiles(gateway.stateDir);
  const child = spawnAppsGateway(binary, files, appsGatewayEnv(files, {}, process.env, { loopback: false }));
  killGroupAfter(t, child);
  await waitForReady(port);
  return { child, gateway, port };
}

function logLines(stateDir) {
  return readFileSync(path.join(stateDir, "gateway.log"), "utf8").split("\n").filter(Boolean);
}

test("the environment holds only the allow list, and HOME and CLAUDE_CONFIG_DIR are inside stateDir", () => {
  const gateway = ownedGateway();
  const base = {
    ANTHROPIC_API_KEY: "sk-real",
    CLAUDE_CONFIG_DIR: "/Users/someone/.claude",
    HOME: "/Users/someone",
    HTTPS_PROXY: "http://proxy:3128",
    LLMR_WEB_AUTH_TOKEN: "token",
    NO_PROXY: "localhost",
    PATH: "/usr/bin:/bin",
    SOMETHING_UNKNOWN: "x"
  };
  const secrets = { APPS_GATEWAY_JWT_SECRET: "jwt-value" };

  assert.deepEqual(appsGatewayEnv(appsGatewayFiles(gateway.stateDir), secrets, base, { loopback: false }), {
    APPS_GATEWAY_JWT_SECRET: "jwt-value",
    CLAUDE_CONFIG_DIR: path.join(gateway.stateDir, "claude"),
    CLAUDE_GATEWAY_LOG_FORMAT: "json",
    HOME: path.join(gateway.stateDir, "home"),
    HTTPS_PROXY: "http://proxy:3128",
    NO_PROXY: "localhost",
    PATH: "/usr/bin:/bin"
  });

  const env = appsGatewayEnv(appsGatewayFiles(gateway.stateDir), { HOME: "/Users/someone" }, {}, { drainMs: 1000, loopback: true });
  assert.equal(env.HOME, path.join(gateway.stateDir, "home"));
  assert.equal(env.CLAUDE_GATEWAY_ALLOW_LOOPBACK, "1");
  assert.equal(env.CLAUDE_GATEWAY_DRAIN_TIMEOUT_MS, "1000");
  assert.equal("PATH" in env, false);
});

test("the binary is binaryPath when executable, else a claude on PATH, else one in ~/.local/bin", { skip }, () => {
  const onPath = tempDir();
  const home = tempDir();
  const pathClaude = writeFakeAppsGateway(onPath);
  const notExecutable = path.join(tempDir(), "claude");
  mkdirSync(path.dirname(notExecutable), { recursive: true });
  writeFileSync(notExecutable, "");
  chmodSync(notExecutable, 0o644);
  const gateway = ownedGateway();

  assert.equal(findAppsGatewayBinary(gateway, { HOME: home, PATH: [path.dirname(notExecutable), onPath].join(path.delimiter) }), pathClaude);
  assert.equal(findAppsGatewayBinary(gateway, { HOME: home, PATH: path.dirname(notExecutable) }), undefined);

  const localClaude = writeFakeAppsGateway(path.join(home, ".local", "bin"));
  assert.equal(findAppsGatewayBinary(gateway, { HOME: home, PATH: "" }), localClaude);

  const pinned = writeFakeAppsGateway(tempDir(), "claude-pinned");
  assert.equal(findAppsGatewayBinary(ownedGateway({ binaryPath: pinned }), { HOME: home, PATH: onPath }), pinned);
  assert.equal(findAppsGatewayBinary(ownedGateway({ binaryPath: notExecutable }), { HOME: home, PATH: onPath }), pathClaude);
});

test("the fake gateway started by spawnAppsGateway leads its own group and writes to gateway.log", { skip }, async (t) => {
  const { child, gateway } = await startFake(t);

  assert.doesNotThrow(() => process.kill(-child.pid, 0));
  assert.ok(logLines(gateway.stateDir).some((line) => JSON.parse(line).msg === "listening"));
  assert.equal(statSync(path.join(gateway.stateDir, "gateway.log")).mode & 0o777, 0o600);
  for (const dir of [gateway.stateDir, path.join(gateway.stateDir, "home"), path.join(gateway.stateDir, "claude")]) {
    assert.equal(statSync(dir).mode & 0o777, 0o700, dir);
  }
});

test("a log over the cap is cut to about its last half at a line start, and the gateway's next line lands after it", { skip }, async (t) => {
  const { gateway, port } = await startFake(t);
  const log = path.join(gateway.stateDir, "gateway.log");
  for (let i = 0; i < 200; i += 1) {
    appendFileSync(log, `${JSON.stringify({ filler: i, msg: "x".repeat(i % 37) })}\n`);
  }
  const cap = 4096;
  assert.ok(statSync(log).size > cap);

  trimAppsGatewayLog(gateway.stateDir, cap);
  const size = statSync(log).size;
  assert.ok(size <= cap / 2 && size > cap / 2 - 200, `size ${size}`);
  const kept = logLines(gateway.stateDir);
  for (const line of kept) JSON.parse(line);

  await fetch(`http://127.0.0.1:${port}/healthz`);
  const text = readFileSync(log, "utf8");
  assert.ok(!text.includes("\0"));
  assert.equal(text.slice(0, size), `${kept.join("\n")}\n`);
  assert.deepEqual(JSON.parse(text.slice(size).trim()), { msg: "request", path: "/healthz" });

  trimAppsGatewayLog(gateway.stateDir, cap);
  assert.equal(readFileSync(log, "utf8"), text);
});

test("the tail hides each secret value and the password of a secret that is a URL", () => {
  const stateDir = tempDir();
  mkdirSync(stateDir, { recursive: true });
  writeFileSync(path.join(stateDir, "gateway.log"), [
    "first line",
    "jwt is jwt-secret-value",
    "db postgres://gw:p%40ss@db.local/gw and p@ss",
    "password=p%40ss",
    "a line with nothing",
    ""
  ].join("\n"));
  const secrets = ["jwt-secret-value", "postgres://gw:p%40ss@db.local/gw", ""];

  assert.deepEqual(readAppsGatewayLogTail(stateDir, 4, secrets), [
    "jwt is [hidden]",
    "db [hidden] and [hidden]",
    "password=[hidden]",
    "a line with nothing"
  ]);
  assert.deepEqual(readAppsGatewayLogTail(tempDir(), 3, secrets), []);
});

test("the tail hides a secret the gateway wrote JSON-escaped, and a secret that holds another is hidden whole", () => {
  const stateDir = tempDir();
  mkdirSync(stateDir, { recursive: true });
  const escaped = 'pa"ss\\word';
  writeFileSync(path.join(stateDir, "gateway.log"), [
    JSON.stringify({ msg: `password ${escaped}` }),
    "x outer-inner-outer",
    ""
  ].join("\n"));

  assert.deepEqual(readAppsGatewayLogTail(stateDir, 2, [escaped, "inner", "outer-inner-outer"]), [
    '{"msg":"password [hidden]"}',
    "x [hidden]"
  ]);
});

test("the tail hides a secret the gateway wrote URL-encoded, with %20 or + for a space", () => {
  const stateDir = tempDir();
  mkdirSync(stateDir, { recursive: true });
  const secret = "a b/c&d";
  writeFileSync(path.join(stateDir, "gateway.log"), [
    "query key=a%20b%2Fc%26d",
    "form key=a+b%2Fc%26d",
    ""
  ].join("\n"));

  assert.deepEqual(readAppsGatewayLogTail(stateDir, 2, [secret]), [
    "query key=[hidden]",
    "form key=[hidden]"
  ]);
});

test("a log whose kept half holds no line start keeps that half rather than emptying the file", () => {
  const stateDir = tempDir();
  mkdirSync(stateDir, { recursive: true });
  const log = path.join(stateDir, "gateway.log");
  const cap = 4096;
  writeFileSync(log, `a\n${"x".repeat(cap + 100)}\n`);

  trimAppsGatewayLog(stateDir, cap);

  const size = statSync(log).size;
  assert.ok(size > 0 && size <= cap, `size ${size}`);
});

test("a trim whose cut marker cannot be written cuts nothing and does not throw, and one with the marker present cuts", { skip }, () => {
  const stateDir = tempDir();
  mkdirSync(stateDir, { recursive: true });
  const log = path.join(stateDir, "gateway.log");
  const cap = 4096;
  const text = "a line of the log\n".repeat(1000);
  writeFileSync(log, text);

  chmodSync(stateDir, 0o500);
  try {
    trimAppsGatewayLog(stateDir, cap);
  } finally {
    chmodSync(stateDir, 0o700);
  }
  assert.equal(readFileSync(log, "utf8"), text);

  writeFileSync(path.join(stateDir, "gateway.log.cut"), "");
  trimAppsGatewayLog(stateDir, cap);
  assert.ok(statSync(log).size <= cap);
});

const email = "kilgore@kilgore.trout";
const sub = "sub-test-1";

function auditLine(fields) {
  return JSON.stringify(fields);
}

function ordinaryLine(index) {
  return JSON.stringify({ message: `migration ${index} applied`, severity: "INFO", time: "2026-12-03T20:03:43.119Z" });
}

function sessionMint(ts) {
  return auditLine({ client_ip: "127.0.0.1", email, evt: "session.mint", request_id: randomUUID(), result: "success", sub, ts, ttl_hours: 8 });
}

function inference(ts) {
  return auditLine({ email, evt: "inference", ms: 21, model: "claude-sonnet-4-5-20250929", path: "/v1/messages", request_id: randomUUID(), status: 200, sub, ts, upstream: "anthropic", upstream_cloud_request_id: null, upstream_request_id: null });
}

function writeLog(lines) {
  const stateDir = tempDir();
  mkdirSync(stateDir, { recursive: true });
  writeFileSync(path.join(stateDir, "gateway.log"), `${lines.join("\n")}\n`);
  return stateDir;
}

test("the events are the audit lines of the log, newest first, with every other line skipped, and oldestAt is the oldest event's time", () => {
  const stateDir = writeLog([
    '0.000Z","evt":"inference","status":200}',
    ordinaryLine(1),
    sessionMint("2026-12-03T20:07:49.793Z"),
    ordinaryLine(2),
    inference("2026-12-03T20:07:50.580Z"),
    "not json",
    '{"ts":1,"evt":"inference"}',
    "[1,2]",
    auditLine({ evt: "config.load", nested: { a: [1] }, path: "/tmp/gateway.yaml", ts: "2026-12-03T20:07:51.000Z" })
  ]);

  const read = readAppsGatewayLogEvents(stateDir, { limit: 200 }, []);
  assert.deepEqual(read.events.map(({ at, evt }) => ({ at, evt })), [
    { at: "2026-12-03T20:07:51.000Z", evt: "config.load" },
    { at: "2026-12-03T20:07:50.580Z", evt: "inference" },
    { at: "2026-12-03T20:07:49.793Z", evt: "session.mint" }
  ]);
  assert.deepEqual(read.events[0].fields, { nested: '{"a":[1]}', path: "/tmp/gateway.yaml" });
  assert.equal(read.events[1].fields.upstream_request_id, null);
  assert.equal(read.events[1].fields.status, 200);
  assert.equal("ts" in read.events[2].fields || "evt" in read.events[2].fields, false);
  assert.deepEqual(read.events[2].fields, { client_ip: "127.0.0.1", email, request_id: read.events[2].fields.request_id, result: "success", sub, ttl_hours: 8 });
  assert.equal(read.oldestAt, "2026-12-03T20:07:49.793Z");
});

test("the events stop at the limit, keeping the newest", () => {
  const stateDir = writeLog([sessionMint("2026-12-03T20:07:49.793Z"), inference("2026-12-03T20:07:50.580Z"), auditLine({ evt: "config.load", path: "/tmp/gateway.yaml", ts: "2026-12-03T20:07:51.000Z" })]);
  assert.deepEqual(readAppsGatewayLogEvents(stateDir, { limit: 2 }, []).events.map(({ evt }) => evt), ["config.load", "inference"]);
});

test("more is set when an event of the kind is left past the limit, and not when the limit holds them all", () => {
  const lines = (count) => Array.from({ length: count }, (_, index) => inference(new Date(Date.UTC(2026, 11, 3, 21, 0, index)).toISOString()));
  const over = readAppsGatewayLogEvents(writeLog([sessionMint("2026-12-03T20:00:00.000Z"), ...lines(201)]), { kind: "request", limit: 200 }, []);
  assert.equal(over.events.length, 200);
  assert.equal(over.more, true);
  const exact = readAppsGatewayLogEvents(writeLog([sessionMint("2026-12-03T20:00:00.000Z"), ...lines(200)]), { kind: "request", limit: 200 }, []);
  assert.equal(exact.events.length, 200);
  assert.equal("more" in exact, false);
  assert.equal(readAppsGatewayLogEvents(writeLog(lines(201)), { limit: 200 }, []).more, true);
  assert.equal("more" in readAppsGatewayLogEvents(writeLog(lines(200)), { limit: 200 }, []), false);
});

test("the kind is decided on the result the event carries, so an object result is refused like its text", () => {
  const stateDir = writeLog([auditLine({ evt: "session.mint", result: { a: 1 }, ts: "2026-12-03T20:07:53.000Z" })]);

  const [event] = readAppsGatewayLogEvents(stateDir, { kind: "refused", limit: 200 }, []).events;
  assert.equal(event?.fields.result, '{"a":1}');
  assert.equal(appsGatewayActivityKind(event), "refused");
});

test("the kind is decided on the result after hiding, so a numeric result a secret rewrites is refused", () => {
  const stateDir = writeLog([auditLine({ evt: "session.mint", result: 54321, ts: "2026-12-03T20:07:53.000Z" })]);

  const [event] = readAppsGatewayLogEvents(stateDir, { kind: "refused", limit: 200 }, ["54321"]).events;
  assert.equal(event?.fields.result, "[hidden]");
  assert.equal(appsGatewayActivityKind(event), "refused");
  assert.deepEqual(readAppsGatewayLogEvents(stateDir, { kind: "sign-in", limit: 200 }, ["54321"]).events, []);
});

test("a kind walks back past any number of other events, to the limit of that kind", () => {
  const lines = [sessionMint("2026-12-03T20:00:00.000Z")];
  for (let index = 0; index < 300; index += 1) lines.push(inference(new Date(Date.UTC(2026, 11, 3, 21, 0, index)).toISOString()));
  const stateDir = writeLog(lines);

  const read = readAppsGatewayLogEvents(stateDir, { kind: "sign-in", limit: 200 }, []);
  assert.deepEqual(read.events.map(({ evt }) => evt), ["session.mint"]);
  assert.equal(read.oldestAt, "2026-12-03T20:00:00.000Z");
  const requests = readAppsGatewayLogEvents(stateDir, { kind: "request", limit: 200 }, []);
  assert.equal(requests.events.length, 200);
  assert.equal(requests.oldestAt, "2026-12-03T20:00:00.000Z");
});

test("a failed renewal and a denied sign-in are refused, not sign-ins, and an unknown event has no kind", () => {
  const stateDir = writeLog([
    auditLine({ answer: "invalid_grant", client_ip: "127.0.0.1", err: "invalid_grant", evt: "session.refresh", result: "fail", step: "token_endpoint", ts: "2026-12-03T20:07:51.567Z" }),
    auditLine({ client_ip: "127.0.0.1", evt: "device.deny", result: "denied", ts: "2026-12-03T20:07:52.589Z" }),
    auditLine({ evt: "gateway.new_thing", ts: "2026-12-03T20:07:53.000Z", what: "x" })
  ]);
  const evts = (kind) => readAppsGatewayLogEvents(stateDir, { kind, limit: 200 }, []).events.map(({ evt }) => evt);

  assert.deepEqual(evts("refused"), ["device.deny", "session.refresh"]);
  assert.deepEqual(evts("sign-in"), []);
  assert.deepEqual(evts(undefined), ["gateway.new_thing", "device.deny", "session.refresh"]);
  for (const kind of ["sign-in", "request", "refused", "caps"]) assert.equal(evts(kind).includes("gateway.new_thing"), false, kind);
});

test("oldestAt is absent for a log with no event and for no log", () => {
  assert.deepEqual(readAppsGatewayLogEvents(writeLog([ordinaryLine(1)]), { limit: 200 }, []), { events: [] });
  assert.deepEqual(readAppsGatewayLogEvents(tempDir(), { limit: 200 }, []), { events: [] });
});

test("the events hide a secret's value in each field, after the parse, so a key or a name holding its letters is kept", () => {
  const stateDir = writeLog([
    auditLine({ evt: "proof.plant", note: "jwt is jwt-secret-value", pwd: "pwned", ts: "2026-12-03T20:07:53.000Z" })
  ]);

  const [event] = readAppsGatewayLogEvents(stateDir, { limit: 200 }, ["jwt-secret-value", "postgres://gw:pw@127.0.0.1/db"]).events;
  assert.deepEqual(event, { at: "2026-12-03T20:07:53.000Z", evt: "proof.plant", fields: { note: "jwt is [hidden]", pwd: "[hidden]ned" } });
});

test("the events come from the last capBytes of the log only, and the cut line there is dropped", () => {
  const lines = [];
  for (let index = 0; lines.join("\n").length < 3 * 4096; index += 1) lines.push(inference(new Date(Date.UTC(2026, 11, 3, 21, 0, 0, index)).toISOString()));
  const stateDir = writeLog(lines);
  const text = readFileSync(path.join(stateDir, "gateway.log"), "utf8");
  const tail = text.slice(text.length - 4096);
  const whole = tail.split("\n").slice(1).filter(Boolean);

  const read = readAppsGatewayLogEvents(stateDir, { capBytes: 4096, limit: 200 }, []);
  assert.equal(read.events.length, whole.length);
  assert.equal(read.oldestAt, JSON.parse(whole[0]).ts);
});

test("a window that starts exactly at a line start keeps that line", () => {
  const lines = [0, 1, 2].map((index) => inference(new Date(Date.UTC(2026, 11, 3, 21, 0, index)).toISOString()));
  const stateDir = writeLog(lines);
  const capBytes = Buffer.byteLength(`${lines[1]}\n${lines[2]}\n`);

  const read = readAppsGatewayLogEvents(stateDir, { capBytes, limit: 200 }, []);
  assert.deepEqual(read.events.map(({ at }) => at), [JSON.parse(lines[2]).ts, JSON.parse(lines[1]).ts]);
});

test("a secret that appears as a number is hidden, and other numbers, booleans and null stay as they are", () => {
  const stateDir = writeLog([auditLine({ evt: "proof.plant", ms: 21, ok: true, port: 54321, ts: "2026-12-03T20:07:53.000Z", upstream: null })]);

  const [event] = readAppsGatewayLogEvents(stateDir, { limit: 200 }, ["54321"]).events;
  assert.deepEqual(event.fields, { ms: 21, ok: true, port: "[hidden]", upstream: null });
});

test("the log's cap is 8 MiB", () => {
  assert.equal(appsGatewayLogCapBytes, 8 * 1_048_576);
});

test("the tail leaves out the audit lines and keeps the last ordinary ones", () => {
  const lines = [];
  for (let index = 0; index < 30; index += 1) lines.push(ordinaryLine(index));
  for (let index = 0; index < 100; index += 1) lines.push(inference(new Date(Date.UTC(2026, 11, 3, 21, 0, index)).toISOString()));

  assert.deepEqual(readAppsGatewayLogTail(writeLog(lines), 40, []), lines.slice(0, 30));
});

test("a secret inside an object field is hidden", () => {
  const stateDir = writeLog([auditLine({ evt: "proof.plant", nested: { k: "nested-secret-value" }, ts: "2026-12-03T20:07:53.000Z" })]);

  const [event] = readAppsGatewayLogEvents(stateDir, { limit: 200 }, ["nested-secret-value"]).events;
  assert.equal(event.fields.nested, '{"k":"[hidden]"}');
});

test("the tail of a log past the cap drops the line the window cut", () => {
  const head = ordinaryLine(0);
  const target = appsGatewayLogCapBytes - Math.floor(head.length / 2);
  const audit = [];
  let size = 0;
  for (let index = 0; size < target - 1000; index += 1) {
    const line = inference(new Date(Date.UTC(2026, 11, 3, 21, 0, 0, index)).toISOString());
    audit.push(line);
    size += line.length + 1;
  }
  const padded = (pad) => auditLine({ evt: "inference", pad, ts: "2026-12-03T20:59:59.000Z" });
  audit.unshift(padded("x".repeat(target - size - padded("").length - 1)));
  const stateDir = writeLog([head, ...audit]);
  const from = statSync(path.join(stateDir, "gateway.log")).size - appsGatewayLogCapBytes - 1;
  assert.ok(from > 0 && from < head.length, `from ${from}`);

  assert.deepEqual(readAppsGatewayLogTail(stateDir, 40, []), []);
});

test("a line with ts and no evt stays in the tail and is no event", () => {
  const stateDir = writeLog(['{"ts":"x","message":"m"}']);

  assert.deepEqual(readAppsGatewayLogTail(stateDir, 40, []), ['{"ts":"x","message":"m"}']);
  assert.deepEqual(readAppsGatewayLogEvents(stateDir, { limit: 200 }, []).events, []);
});
