import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createServer as createTcpServer } from "node:net";
import path from "node:path";
import test from "node:test";
import { writeFakeAppsGateway } from "../../support/fake-apps-gateway.mjs";
import { reserveLoopbackPort } from "../../support/loopback-listener.mjs";
import { testTempRoot } from "../../support/test-temp-dir.mjs";
import { withEnv } from "../../support/with-env.mjs";

const skip = process.platform === "win32";
// The modules that read the home are imported once it is set, because a bundled file is given a home of its own at load.
const home = mkdtempSync(path.join(testTempRoot, "apps-gateway-follower-"));
const secrets = {
  GATEWAY_SECRET_T_CLIENT: "client-secret-value-1234",
  GATEWAY_SECRET_T_JWT: "jwt-secret-value-5678",
  GATEWAY_SECRET_T_KEY: "upstream-key-value-9012",
  GATEWAY_SECRET_T_POSTGRES: "postgres://gateway:pg-password-3456@db.invalid/gateway"
};
Object.assign(process.env, {
  ...secrets,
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
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/follower.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/process-identity.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/registry.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/versions.ts")),
    ...(await import("@llmr/core/config/config-repository.ts")),
    ...(await import("@llmr/core/config/config.ts")),
    ...(await import("@llmr/core/config/constants.ts"))
  };
  assert.ok(path.resolve(core.APP_CONFIG_DB_FILE).startsWith(home), "the config database lives in this file's home");
});
const fakeBinary = skip ? "" : writeFakeAppsGateway(path.join(testTempRoot, `apps-gateway-follower-${randomUUID()}`));
const token = "llmr-sup-follower-test-token";

function remoteDocument(port, { clientSecret = "GATEWAY_SECRET_T_CLIENT", extra = {} } = {}) {
  return {
    adminGroups: ["admins"],
    autoIncludeBuiltinModels: true,
    drainSeconds: 25,
    extra,
    listen: { host: "127.0.0.1", port, publicUrl: `http://127.0.0.1:${port}` },
    oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr", clientSecretRef: `env:${clientSecret}`, issuer: "https://idp.example.com" },
    session: { jwtSecretRefs: ["env:GATEWAY_SECRET_T_JWT"], ttlHours: 8 },
    store: { postgresUrlRef: "env:GATEWAY_SECRET_T_POSTGRES" },
    upstream: { keyRef: "env:GATEWAY_SECRET_T_KEY", kind: "anthropic" }
  };
}

function wire(document, number) {
  return { document, documentHash: core.appsGatewayDocumentHash(document), number, sha256: core.appsGatewayVersionSha256(document) };
}

const gatewayId = "0b9c6c39-5d0e-4c43-9a43-2b1f6c1d2e3f";

function answered({ active = null, turn } = {}) {
  return { answer: { active, gatewayId, gatewayName: "Remote", supervisor: "sup-1", ...(turn ? { turn } : {}) }, kind: "answered" };
}

function local(overrides = {}) {
  return { env: { ...secrets }, started: true, state: "running", stopping: false, stored: true, working: false, ...overrides };
}

test("no local version and an active answer: write version 1 and start", () => {
  const v1 = wire(remoteDocument(8080), 1);
  assert.deepEqual(core.nextFollowerStep(local({ started: false, state: "stopped", stored: false }), answered({ active: v1 })), {
    gatewayId,
    gatewayName: "Remote",
    kind: "write",
    version: v1
  });
});

test("a local active version at boot is started whatever LLM Router says of this gateway, and when it cannot be reached or refuses", () => {
  const boot = local({ active: "a".repeat(64), listed: gatewayId, started: false, state: "stopped" });
  const other = wire(remoteDocument(8081), 4);
  for (const answer of [
    undefined,
    answered({ active: other }),
    answered(),
    { kind: "unreachable", message: "refused" },
    ...[401, 409, 413, 400].map((status) => ({ kind: "refused", message: "no", status }))
  ]) {
    assert.deepEqual(core.nextFollowerStep(boot, answer), { kind: "start" });
  }
});

test("unreachable with none waits, and an answer with no active version is logged once and waits", () => {
  const none = local({ started: false, state: "stopped", stored: false });
  assert.equal(core.nextFollowerStep(none, undefined).kind, "wait");
  assert.equal(core.nextFollowerStep(none, { kind: "unreachable", message: "connect ECONNREFUSED" }).kind, "wait");
  const message = "LLM Router has no active version for Remote yet; waiting.";
  assert.deepEqual(core.nextFollowerStep(none, answered()), { kind: "log", message });
  assert.equal(core.nextFollowerStep({ ...none, logged: new Set([message]) }, answered()).kind, "wait");
});

test("a first active version this build renders differently, or whose variable the environment has not got, is logged once and never written", () => {
  const none = local({ started: false, state: "stopped", stored: false });
  const differs = { ...wire(remoteDocument(8080), 1), sha256: "c".repeat(64) };
  const message = "This supervisor renders version 1 differently from LLM Router. Their releases differ.";
  assert.deepEqual(core.nextFollowerStep(none, answered({ active: differs })), { kind: "log", message });
  assert.equal(core.nextFollowerStep({ ...none, logged: new Set([message]) }, answered({ active: differs })).kind, "wait");
  const missing = wire(remoteDocument(8080, { clientSecret: "GATEWAY_SECRET_T_NOPE" }), 1);
  assert.deepEqual(core.nextFollowerStep(none, answered({ active: missing })), { kind: "log", message: "The environment has no GATEWAY_SECRET_T_NOPE." });

  // A turn LLM Router holds is ended as an outage with the same words, then the refusal is logged.
  const turn = { ...wire(remoteDocument(8080, { extra: { tag: "two" } }), 2), kind: "canary", takenAt: "2026-12-04T10:00:00.000Z" };
  const outage = core.nextFollowerStep(none, answered({ active: differs, turn }));
  assert.deepEqual(outage, { failed: { documentHash: turn.documentHash, lines: [message], outcome: "outage", takenAt: turn.takenAt }, kind: "fail" });
  assert.deepEqual(core.nextFollowerStep({ ...none, failed: outage.failed }, answered({ active: differs, turn })), { kind: "log", message });
});

test("a turn whose hash the gateway runs: report only", () => {
  const v2 = wire(remoteDocument(8080, { extra: { tag: "two" } }), 2);
  const turn = { ...v2, kind: "canary", takenAt: "2026-12-04T10:00:00.000Z" };
  assert.equal(core.nextFollowerStep(local({ active: v2.documentHash }), answered({ active: v2, turn })).kind, "wait");
});

test("a turn whose hash is the local active version's on a gateway that is not running is an outage, so the turn always ends", () => {
  const v2 = wire(remoteDocument(8080), 2);
  const turn = { ...v2, kind: "follow", takenAt: "2026-12-04T10:00:00.000Z" };
  assert.deepEqual(core.nextFollowerStep(local({ active: v2.documentHash, state: "crashed" }), answered({ active: v2, turn })), {
    failed: { documentHash: v2.documentHash, lines: ["The gateway is not running."], outcome: "outage", takenAt: turn.takenAt },
    kind: "fail"
  });
});

test("a turn for the active hash while the gateway starts waits for it", () => {
  const v2 = wire(remoteDocument(8080), 2);
  const turn = { ...v2, kind: "follow", takenAt: "2026-12-04T10:00:00.000Z" };
  assert.equal(core.nextFollowerStep(local({ active: v2.documentHash, state: "starting" }), answered({ active: v2, turn })).kind, "wait");
});

test("an active version whose sent hash the store lost is started at boot, never written again, and a turn republishes it", () => {
  const v1 = wire(remoteDocument(8080), 1);
  const lost = local({ listed: gatewayId, started: false, state: "stopped" });
  assert.deepEqual(core.nextFollowerStep(lost, answered({ active: v1 })), { kind: "start" });
  const turn = { ...v1, kind: "follow", takenAt: "2026-12-04T10:00:00.000Z" };
  assert.deepEqual(core.nextFollowerStep({ ...lost, started: true }, answered({ active: v1, turn })), { kind: "apply", turn });
});

test("a turn it already failed, the same takenAt, is not tried again; a new turn for the same hash is", () => {
  const v2 = wire(remoteDocument(8080, { extra: { tag: "two" } }), 2);
  const turn = { ...v2, kind: "canary", takenAt: "2026-12-04T10:00:00.000Z" };
  const failed = { documentHash: v2.documentHash, lines: ["no"], outcome: "failed", takenAt: turn.takenAt };
  const state = local({ active: "b".repeat(64), failed });
  assert.equal(core.nextFollowerStep(state, answered({ turn })).kind, "wait");
  const again = { ...turn, takenAt: "2026-12-04T10:05:00.000Z" };
  assert.deepEqual(core.nextFollowerStep(state, answered({ turn: again })), { kind: "apply", turn: again });
});

test("a turn that names a variable the environment has not got, or has empty, is refused with its words", () => {
  const v2 = wire(remoteDocument(8080, { clientSecret: "GATEWAY_SECRET_T_NOPE" }), 2);
  const turn = { ...v2, kind: "canary", takenAt: "2026-12-04T10:00:00.000Z" };
  const expected = {
    failed: { documentHash: v2.documentHash, lines: ["The environment has no GATEWAY_SECRET_T_NOPE."], outcome: "refused", takenAt: turn.takenAt },
    kind: "fail"
  };
  assert.deepEqual(core.nextFollowerStep(local({ active: "b".repeat(64) }), answered({ turn })), expected);
  assert.deepEqual(core.nextFollowerStep(local({ active: "b".repeat(64), env: { ...secrets, GATEWAY_SECRET_T_NOPE: "" } }), answered({ turn })), expected);
});

test("a turn whose sha256 this build does not render to is refused", () => {
  const v2 = wire(remoteDocument(8080), 7);
  const turn = { ...v2, kind: "canary", sha256: "c".repeat(64), takenAt: "2026-12-04T10:00:00.000Z" };
  assert.deepEqual(core.nextFollowerStep(local({ active: "b".repeat(64) }), answered({ turn })), {
    failed: {
      documentHash: v2.documentHash,
      lines: ["This supervisor renders version 7 differently from LLM Router. Their releases differ."],
      outcome: "refused",
      takenAt: turn.takenAt
    },
    kind: "fail"
  });
  const llmr = { ...turn, document: { ...turn.document, upstream: { kind: "llmr" } } };
  assert.equal(core.nextFollowerStep(local({ active: "b".repeat(64) }), answered({ turn: llmr })).failed.outcome, "refused", "a document this build cannot render");
  const unrenderable = { ...turn, document: { ...turn.document, drainSeconds: 0 } };
  assert.deepEqual(core.nextFollowerStep(local({ active: "b".repeat(64) }), answered({ turn: unrenderable })).failed.lines, [
    "This supervisor renders version 7 differently from LLM Router. Their releases differ. the gateway's drain must be a whole number of seconds from 1 to 120"
  ]);
});

test("a turn whose llmr-at upstream is at a host this machine does not list in LLMR_APPS_GATEWAY_HTTP_HOSTS is refused in words that name both, before the hash is compared", (t) => {
  withEnv(t, { LLMR_APPS_GATEWAY_HTTP_HOSTS: "llmr" });
  const document = { ...remoteDocument(8080), upstream: { baseUrl: "http://llmr:8080", keyRef: "env:GATEWAY_SECRET_T_KEY", kind: "llmr-at" } };
  const turn = { ...wire(document, 3), kind: "canary", takenAt: "2026-12-04T10:00:00.000Z" };
  const refused = (env) => core.nextFollowerStep(local({ active: "b".repeat(64), env }), answered({ turn }));
  const expected = (line) => ({ failed: { documentHash: turn.documentHash, lines: [line], outcome: "refused", takenAt: turn.takenAt }, kind: "fail" });
  const unlisted = "This machine does not list llmr in LLMR_APPS_GATEWAY_HTTP_HOSTS, so its gateway may not reach http://llmr:8080 in plain http.";
  assert.deepEqual(refused({ ...secrets }), expected(unlisted));
  assert.deepEqual(refused({ ...secrets, LLMR_APPS_GATEWAY_HTTP_HOSTS: "gateway" }), expected(unlisted));
  assert.deepEqual(refused({ ...secrets, LLMR_APPS_GATEWAY_HTTP_HOSTS: "llmr" }), { kind: "apply", turn });
  const differs = { ...turn, sha256: "c".repeat(64) };
  assert.deepEqual(core.nextFollowerStep(local({ active: "b".repeat(64), env: { ...secrets, LLMR_APPS_GATEWAY_HTTP_HOSTS: "llmr" } }), answered({ turn: differs })), expected("This supervisor renders version 3 differently from LLM Router. Their releases differ."));
  assert.deepEqual(core.nextFollowerStep(local({ env: { ...secrets }, started: false, stored: false }), answered({ active: wire(document, 3) })), { kind: "log", message: unlisted });
});

test("a turn while another turn's work runs is left alone, and judged when the work ends", () => {
  const turn = { ...wire(remoteDocument(8080), 2), kind: "canary", takenAt: "2026-12-04T10:00:00.000Z" };
  assert.equal(core.nextFollowerStep(local({ active: "b".repeat(64), working: true }), answered({ turn })).kind, "wait");
  assert.deepEqual(core.nextFollowerStep(local({ active: "b".repeat(64) }), answered({ turn })), { kind: "apply", turn });
});

test("a turn given while the follower stops is an outage", () => {
  const turn = { ...wire(remoteDocument(8080), 2), kind: "canary", takenAt: "2026-12-04T10:00:00.000Z" };
  const step = core.nextFollowerStep(local({ active: "b".repeat(64), stopping: true }), answered({ turn }));
  assert.equal(step.kind, "fail");
  assert.equal(step.failed.outcome, "outage");
});

test("no turn and a different active hash: wait for one", () => {
  const v2 = wire(remoteDocument(8080), 2);
  assert.equal(core.nextFollowerStep(local({ active: "b".repeat(64) }), answered({ active: v2 })).kind, "wait");
});

test("a 401, a 409 and a 413 keep everything", () => {
  for (const status of [401, 409, 413]) {
    assert.equal(core.nextFollowerStep(local({ active: "b".repeat(64) }), { kind: "refused", message: "Another supervisor is using this token.", status }).kind, "wait");
  }
});

test("the first write takes the active version, never the turn's candidate", () => {
  const v1 = wire(remoteDocument(8080), 1);
  const turn = { ...wire(remoteDocument(8080, { extra: { tag: "two" } }), 2), kind: "canary", takenAt: "2026-12-04T10:00:00.000Z" };
  assert.deepEqual(core.nextFollowerStep(local({ started: false, state: "stopped", stored: false }), answered({ active: v1, turn })), {
    gatewayId,
    gatewayName: "Remote",
    kind: "write",
    version: v1
  });
});

test("a turn for a follower whose gateway could not start ends as an outage with the start's error, and the start is tried again after", () => {
  const v1 = wire(remoteDocument(8080), 1);
  const turn = { ...v1, kind: "follow", takenAt: "2026-12-04T10:00:00.000Z" };
  const startError = "The gateway did not start: The port 8080 is in use by another process.";
  const outage = { failed: { documentHash: v1.documentHash, lines: [startError], outcome: "outage", takenAt: turn.takenAt }, kind: "fail" };
  for (const stored of [false, true]) {
    const down = local({ active: stored ? v1.documentHash : undefined, started: false, startError, state: "crashed", stored });
    assert.deepEqual(core.nextFollowerStep(down, answered({ active: v1, turn })), outage);
    const reported = core.nextFollowerStep({ ...down, failed: outage.failed }, answered({ active: v1, turn }));
    assert.equal(reported.kind, stored ? "start" : "write");
  }
  assert.equal(core.nextFollowerStep(local({ started: false, state: "stopped", stored: false }), answered({ active: v1, turn })).kind, "write", "a first boot reports no outage");
});

test("a failure is sent with this machine's values and the token hidden, cut to LLM Router's limits and within its body limit", () => {
  const failure = { documentHash: "a".repeat(64), outcome: "failed", takenAt: "2026-12-04T10:00:00.000Z" };
  const env = { GATEWAY_SECRET_T_OTHER: "a-value-no-document-names", OTHER: "not-a-gateway-secret" };
  const sent = core.failureToSend({ ...failure, lines: ["token llmr-sup-xyz and a-value-no-document-names and not-a-gateway-secret"] }, "llmr-sup-xyz", env);
  assert.deepEqual(sent, { ...failure, lines: ["token [hidden] and [hidden] and not-a-gateway-secret"] });

  const many = core.failureToSend({ ...failure, lines: Array.from({ length: 150 }, (_, index) => `line ${index} ${"x".repeat(5000)}`) }, "t", {});
  assert.equal(many.lines.length, 100);
  assert.ok(many.lines[0].startsWith("line 50 "));
  assert.ok(many.lines.every((line) => line.length === 2000));
  // A secret cut in half by the cut would be sent in part, so the values are hidden first.
  const edge = core.failureToSend({ ...failure, lines: [`${"x".repeat(1995)}a-value-no-document-names`] }, "t", env);
  assert.equal(edge.lines[0], `${"x".repeat(1995)}[hidd`);

  for (const char of ["€", "\u0001"]) {
    const wide = core.failureToSend({ ...failure, lines: Array.from({ length: 100 }, (_, index) => `${index} ${char.repeat(1998)}`) }, "t", {});
    const report = { failed: wide, instance: "i".repeat(128), protocol: 1, running: "b".repeat(64), state: "running" };
    assert.ok(Buffer.byteLength(JSON.stringify(report)) < 256 * 1024, char);
    assert.ok(wide.lines.at(-1).startsWith("99 "), "the last lines are kept");
  }
});

test("F-GATEWAY-118 a refusal that names another gateway exits 2 before the stored version is started", () => {
  const other = "5f0c8a52-9a2e-4b8e-8d6d-3c4f5e6a7b8c";
  const refused = { gatewayId, kind: "refused", message: "This token is for another gateway.", status: 409 };
  assert.deepEqual(core.nextFollowerStep(local({ active: "a".repeat(64), listed: other, started: false, state: "stopped" }), refused), {
    kind: "exit",
    message: `This state folder holds the gateway ${other}, and this token is for the gateway ${gatewayId}. Give each supervisor a state folder of its own.`
  });
  assert.deepEqual(core.nextFollowerStep(local({ active: "a".repeat(64), listed: gatewayId, started: false, state: "stopped" }), refused), { kind: "start" });
});

test("a store that lists a gateway of another id exits 2 and names both, before its stored version is started", () => {
  const v1 = wire(remoteDocument(8080), 1);
  const other = "5f0c8a52-9a2e-4b8e-8d6d-3c4f5e6a7b8c";
  const exit = {
    kind: "exit",
    message: `This state folder holds the gateway ${other}, and this token is for the gateway ${gatewayId}. Give each supervisor a state folder of its own.`
  };
  for (const stored of [false, true]) {
    assert.deepEqual(core.nextFollowerStep(local({ active: stored ? "a".repeat(64) : undefined, listed: other, started: false, state: "stopped", stored }), answered({ active: v1 })), exit);
  }
});

test("each outcome of a turn's work maps to its report", () => {
  assert.equal(core.turnFailure({ publish: { checks: [], outcome: "published", restarted: true, version: 3 } }), undefined);
  assert.equal(core.turnFailure({ preflight: { binaryPath: "/x/claude", binaryVersion: "2.1.334" } }), undefined);
  assert.deepEqual(core.turnFailure({ publish: { lines: ["bad"], outcome: "failed", version: 3 } }), { lines: ["bad"], outcome: "failed" });
  assert.deepEqual(core.turnFailure({ preflight: { problems: ["config is not valid"], rejected: true } }), { lines: ["config is not valid"], outcome: "refused" });
  assert.deepEqual(core.turnFailure({ publish: { lines: ["db down"], outcome: "outage", version: 3 } }), { lines: ["db down"], outcome: "outage" });
  assert.deepEqual(core.turnFailure({ preflight: { problems: ["No claude command was found, on PATH or in ~/.local/bin."] } }), {
    lines: ["No claude command was found, on PATH or in ~/.local/bin."],
    outcome: "outage"
  });
  for (const problem of ["LLM Router is stopping.", "Start the gateway to publish."]) {
    assert.deepEqual(core.turnFailure({ publish: { outcome: "refused", problems: [problem] } }), { lines: [problem], outcome: "outage" });
  }
  assert.deepEqual(core.turnFailure({ error: new Error("disk full") }), { lines: ["disk full"], outcome: "outage" });
  assert.deepEqual(core.turnFailure({ publish: { outcome: "waiting", version: 3 } }), { lines: ["The publish answered waiting."], outcome: "outage" });
});

// The loop, with the fake gateway and a fake LLM Router on loopback.

async function waitFor(read, what, limitMs = 20_000) {
  const deadline = Date.now() + limitMs;
  while (Date.now() < deadline) {
    const value = await read();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error(`timed out waiting for ${what}`);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// `respond(report)` returns an answer, `{ status, body, headers }`, or "hang" for no answer at all.
async function fakeLlmr(t, respond) {
  const reports = [];
  let open = 0;
  let maxOpen = 0;
  const server = createServer((request, response) => {
    open += 1;
    maxOpen = Math.max(maxOpen, open);
    response.once("close", () => {
      open -= 1;
    });
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.once("end", async () => {
      const report = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      reports.push({ at: Date.now(), authorization: request.headers.authorization, report });
      const answer = await respond(report);
      if (answer === "hang") return;
      const { body, headers = {}, status } = answer.status === undefined ? { body: answer, status: 200 } : answer;
      response.writeHead(status, { "content-type": "application/json", ...headers });
      response.end(JSON.stringify(body));
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const close = () => new Promise((resolve) => {
    server.close(() => resolve());
    server.closeAllConnections();
  });
  t.after(close);
  return { close, maxOpen: () => maxOpen, reports: () => reports.map(({ report }) => report), timed: () => reports, url: `http://127.0.0.1:${server.address().port}` };
}

// Followers still running when a test ends, stopped before its gateway is removed.
const followers = new Set();

// A gateway LLM Router lists as remote, as this follower's store will hold it, and everything it leaves removed after.
async function remoteGateway(t) {
  const id = randomUUID();
  const port = await reserveLoopbackPort();
  const stateDir = core.appsGatewayStateDir(id);
  const configFile = path.join(stateDir, "gateway.yaml");
  t.after(async () => {
    for (const run of followers) {
      run.controller.abort();
      await run.done;
    }
    followers.clear();
    for (const file of [configFile, path.join(stateDir, "trial", "gateway.yaml")]) {
      for (const { pid } of core.findGatewayProcesses(file)) {
        try {
          process.kill(pid, "SIGKILL");
        } catch {}
      }
    }
    await core.removeAppsGateway(id);
    await core.deleteAppsGatewayData(id);
    core.markAppsGatewayHostRunning();
    core.setAppsGatewaySupervisorTimings();
  });
  const at = (number, options) => wire(remoteDocument(port, options), number);
  return { at, configFile, id, port, stateDir };
}

function answer(gateway, active, turn) {
  return { active, gatewayId: gateway.id, gatewayName: "Remote", supervisor: "sup-1", ...(turn ? { turn } : {}) };
}

// Answers the active version until the gateway runs it, then the turn, every poll, with no end: the same turn given twice.
function withTurn(gateway, active, version, takenAt = new Date().toISOString()) {
  let booted = false;
  return {
    respond: (report) => {
      booted ||= report.running === active.documentHash;
      return answer(gateway, active, booted ? { ...version, kind: "canary", takenAt } : undefined);
    },
    takenAt
  };
}

function follow(llmr, options = {}) {
  const controller = new AbortController();
  const run = { controller, done: core.runAppsGatewayFollower({ claude: fakeBinary, llmrUrl: llmr.url, pollMs: 100, signal: controller.signal, token, ...options }) };
  followers.add(run);
  return run;
}

const ranReport = (llmr, hash) => () => llmr.reports().find((report) => report.state === "running" && report.running === hash);
const failedReport = (llmr, takenAt) => () => llmr.reports().find((report) => report.failed?.takenAt === takenAt);
const pids = (gateway) => core.findGatewayProcesses(gateway.configFile).map(({ pid }) => pid);
const signals = (gateway) => existsSync(path.join(gateway.stateDir, "fake-signals")) ? readFileSync(path.join(gateway.stateDir, "fake-signals"), "utf8").split("\n").filter(Boolean) : [];

test("it boots a gateway from the first answer and reports its document hash as running", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = gateway.at(1);
  const llmr = await fakeLlmr(t, () => answer(gateway, v1));
  follow(llmr);

  await waitFor(ranReport(llmr, v1.documentHash), "a report of v1 running");
  assert.equal(pids(gateway).length, 1);
  const record = (await core.loadAppConfig()).appsGateways.find(({ id }) => id === gateway.id);
  assert.deepEqual(record, { binaryPath: fakeBinary, id: gateway.id, mode: "owned", name: "Remote", onQuit: "stop", stateDir: gateway.stateDir, url: `http://127.0.0.1:${gateway.port}` });
  assert.equal(llmr.timed()[0].authorization, `Bearer ${token}`);
  assert.equal(llmr.reports()[0].protocol, 1);
});

test("a canary turn for a good document ends with its hash running after one restart, with applying in between, and a turn given again restarts nothing", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = gateway.at(1);
  const v2 = gateway.at(2, { extra: { fake: { mode: "ready", tag: "two" } } });
  const llmr = await fakeLlmr(t, withTurn(gateway, v1, v2).respond);
  follow(llmr);

  await waitFor(ranReport(llmr, v2.documentHash), "a report of v2 running");
  assert.ok(llmr.reports().some((report) => report.applying === v2.documentHash), "applying was reported while the turn ran");
  const seen = llmr.reports().length;
  await waitFor(() => llmr.reports().length >= seen + 5, "five more polls with the same turn");
  assert.equal(signals(gateway).length, 1, "the old process was ended once");
  assert.equal(pids(gateway).length, 1, "one gateway process");
  const record = (await core.loadAppConfig()).appsGateways.find(({ id }) => id === gateway.id);
  const process = await core.appsGatewayProcessSnapshot(record);
  assert.equal(process.state, "running");
  assert.equal(process.nextStartAt, undefined, "no restart pending");
  assert.match(llmr.reports().at(-1).binary, /^2\.1\.334/);
});

test("a turn the fake refuses at its trial reports failed with the secrets hidden and keeps the same process; a new follower forgets it", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = gateway.at(1);
  const v2 = gateway.at(2, { extra: { fake: { mode: "exit" } } });
  const script = withTurn(gateway, v1, v2);
  const llmr = await fakeLlmr(t, script.respond);
  const first = follow(llmr);
  await waitFor(ranReport(llmr, v1.documentHash), "v1 running");
  const [pid] = pids(gateway);

  const { failed } = await waitFor(failedReport(llmr, script.takenAt), "a failed report");
  assert.equal(failed.outcome, "failed");
  assert.equal(failed.documentHash, v2.documentHash);
  assert.ok(failed.lines.some((line) => line.includes("[hidden]")), "the fake's values are hidden");
  for (const value of Object.values(secrets)) assert.ok(!failed.lines.join("\n").includes(value), "no secret's value is sent");
  assert.deepEqual(pids(gateway), [pid]);
  assert.equal(llmr.reports().at(-1).running, v1.documentHash);

  first.controller.abort();
  assert.equal(await first.done, 0);
  const seen = llmr.reports().length;
  follow(llmr);
  const next = await waitFor(() => llmr.reports().slice(seen).find((report) => report.state === "running"), "the new follower's running report");
  assert.equal(next.failed, undefined);
});

test("a turn that passes its trial and fails on the live process reports failed with the previous version running", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = gateway.at(1);
  const v2 = gateway.at(2, { extra: { fake: { mode: "ready", tag: "live-fails" } } });
  const script = withTurn(gateway, v1, v2);
  const llmr = await fakeLlmr(t, script.respond);
  follow(llmr);
  await waitFor(ranReport(llmr, v1.documentHash), "v1 running");
  writeFileSync(path.join(gateway.stateDir, "fake-exits-when"), '"tag":"live-fails"');

  const { failed } = await waitFor(failedReport(llmr, script.takenAt), "a failed report");
  assert.equal(failed.outcome, "failed");
  const last = await waitFor(() => llmr.reports().at(-1).state === "running" && llmr.reports().at(-1), "a running report after the restore");
  assert.equal(last.running, v1.documentHash);
  assert.equal(pids(gateway).length, 1);
});

test("a turn while the database is down, both trials failing, reports an outage and is tried again at the next turn", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  process.env.GATEWAY_SECRET_T_DOWN = "the active version's own";
  t.after(() => {
    delete process.env.GATEWAY_SECRET_T_DOWN;
  });
  const v1 = gateway.at(1, { clientSecret: "GATEWAY_SECRET_T_DOWN" });
  const v2 = gateway.at(2, { extra: { fake: { mode: "exit" } } });
  const [first, next] = ["2026-12-04T10:00:00.000Z", "2026-12-04T10:05:00.000Z"];
  let takenAt;
  let down = false;
  const llmr = await fakeLlmr(t, (report) => {
    if (down && report.running === v1.documentHash) takenAt ??= first;
    if (report.failed?.takenAt === first) takenAt = next;
    return answer(gateway, v1, takenAt ? { ...v2, kind: "canary", takenAt } : undefined);
  });
  follow(llmr);
  await waitFor(ranReport(llmr, v1.documentHash), "v1 running");
  delete process.env.GATEWAY_SECRET_T_DOWN;
  down = true;

  const { failed } = await waitFor(failedReport(llmr, first), "an outage");
  assert.equal(failed.outcome, "outage");
  const again = await waitFor(failedReport(llmr, next), "the next turn's outage");
  assert.equal(again.failed.outcome, "outage");
});

test("a turn naming a variable the environment has not got, or one --check rejects, is refused with the same process", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = gateway.at(1);
  const missing = gateway.at(2, { clientSecret: "GATEWAY_SECRET_T_NOPE" });
  const rejected = gateway.at(3, { extra: { fake: { check: "fail" } } });
  let turn = { ...missing, kind: "canary", takenAt: "2026-12-04T10:00:00.000Z" };
  let booted = false;
  const llmr = await fakeLlmr(t, (report) => {
    booted ||= report.running === v1.documentHash;
    if (report.failed?.takenAt === "2026-12-04T10:00:00.000Z") turn = { ...rejected, kind: "canary", takenAt: "2026-12-04T10:01:00.000Z" };
    return answer(gateway, v1, booted ? turn : undefined);
  });
  follow(llmr);
  await waitFor(ranReport(llmr, v1.documentHash), "v1 running");
  const [pid] = pids(gateway);

  const first = await waitFor(failedReport(llmr, "2026-12-04T10:00:00.000Z"), "the missing variable's refusal");
  assert.deepEqual(first.failed, { documentHash: missing.documentHash, lines: ["The environment has no GATEWAY_SECRET_T_NOPE."], outcome: "refused", takenAt: "2026-12-04T10:00:00.000Z" });
  const second = await waitFor(failedReport(llmr, "2026-12-04T10:01:00.000Z"), "the check's refusal");
  assert.equal(second.failed.outcome, "refused");
  assert.ok(second.failed.lines.includes("config is not valid"));
  for (const value of Object.values(secrets)) assert.ok(!second.failed.lines.join("\n").includes(value), "no secret's value is sent");
  assert.deepEqual(pids(gateway), [pid]);
  assert.equal(signals(gateway).length, 0, "nothing was stopped");
});

test("a turn given while the follower is stopping ends with an outage, reported before it exits", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = gateway.at(1);
  const v2 = gateway.at(2, { extra: { fake: { mode: "ready", tag: "two" } } });
  let run;
  let booted = false;
  // The stop comes before the answer that carries the turn.
  const llmr = await fakeLlmr(t, (report) => {
    if (!booted) {
      booted = report.running === v1.documentHash;
      return answer(gateway, v1);
    }
    run.controller.abort();
    return answer(gateway, v1, { ...v2, kind: "canary", takenAt: "2026-12-04T10:00:00.000Z" });
  });
  run = follow(llmr);

  assert.equal(await run.done, 0);
  const last = llmr.reports().at(-1);
  assert.equal(last.failed?.outcome, "outage");
  assert.equal(last.failed.takenAt, "2026-12-04T10:00:00.000Z");
  assert.equal(pids(gateway).length, 0, "the gateway was stopped");
});

test("the report carries signIns from the log since the running version went live, and the binary the preflight read", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = gateway.at(1);
  const v2 = gateway.at(2, { extra: { fake: { mode: "ready", tag: "two" } } });
  const llmr = await fakeLlmr(t, withTurn(gateway, v1, v2).respond);
  follow(llmr);
  await waitFor(ranReport(llmr, v2.documentHash), "v2 running");
  const log = path.join(gateway.stateDir, "gateway.log");

  // A failed sign-in from before the running version went live is not counted.
  appendFileSync(log, `${JSON.stringify({ evt: "session.mint", result: "error", ts: new Date(Date.now() - 3_600_000).toISOString() })}\n`);
  const seen = llmr.reports().length;
  await waitFor(() => llmr.reports().length >= seen + 2, "two more polls");
  assert.deepEqual(llmr.reports().at(-1).signIns, { failed: false, reachesBack: true, succeeded: false });
  appendFileSync(log, `${JSON.stringify({ evt: "session.mint", result: "error", ts: new Date(Date.now() + 1000).toISOString() })}\n`);
  const failing = await waitFor(() => llmr.reports().at(-1).signIns?.failed && llmr.reports().at(-1), "a failed sign-in reported");
  assert.deepEqual(failing.signIns, { failed: true, reachesBack: true, succeeded: false });
  assert.match(failing.binary, /^2\.1\.334/);
  appendFileSync(log, `${JSON.stringify({ evt: "session.refresh", result: "success", ts: new Date(Date.now() + 2000).toISOString() })}\n`);
  const succeeding = await waitFor(() => llmr.reports().at(-1).signIns?.succeeded && llmr.reports().at(-1), "a successful sign-in reported");
  assert.deepEqual(succeeding.signIns, { failed: true, reachesBack: true, succeeded: true });
});

test("a publish that lasts longer than three poll intervals is polled through with applying, one poll at a time", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = gateway.at(1, { extra: { fake: { exitAfterMs: 1000, mode: "ready" } } });
  const v2 = gateway.at(2, { extra: { fake: { mode: "ready", tag: "two" } } });
  const llmr = await fakeLlmr(t, withTurn(gateway, v1, v2).respond);
  follow(llmr);

  await waitFor(ranReport(llmr, v2.documentHash), "v2 running");
  assert.ok(llmr.reports().filter((report) => report.applying === v2.documentHash).length >= 3, "applying at three intervals or more");
  assert.equal(llmr.maxOpen(), 1, "never two polls in flight");
});

test("the result of a turn is reported when its work ends, not at the next interval", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = gateway.at(1);
  const v2 = gateway.at(2, { extra: { fake: { mode: "ready", tag: "two" } } });
  const llmr = await fakeLlmr(t, withTurn(gateway, v1, v2).respond);
  follow(llmr, { pollMs: 600_000 });

  await waitFor(ranReport(llmr, v2.documentHash), "v2 running, with an interval of ten minutes");
});

test("after a turn's verdict it polls at the brisk interval for the window, claims a candidate published inside it at the next brisk poll, then polls at pollMs again", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = gateway.at(1);
  const v2 = gateway.at(2, { extra: { fake: { mode: "ready", tag: "two" } } });
  const missing = gateway.at(3, { clientSecret: "GATEWAY_SECRET_T_NOPE" });
  const pollMs = 2000;
  const takenAt = "2026-12-04T10:00:00.000Z";
  let candidate;
  const script = withTurn(gateway, v1, v2);
  const llmr = await fakeLlmr(t, (report) => candidate ? answer(gateway, v1, { ...missing, kind: "canary", takenAt }) : script.respond(report));
  follow(llmr, { briskMs: 100, briskWindowMs: 3000, pollMs });

  await waitFor(() => llmr.reports().some((report) => report.running === v2.documentHash && report.applying === undefined), "the first turn's verdict", 30_000);
  await sleep(300);
  candidate = Date.now();
  const claimed = await waitFor(() => llmr.timed().find(({ at, report }) => at >= candidate && report.failed?.takenAt === takenAt), "the candidate's verdict");
  assert.ok(claimed.at - candidate < pollMs / 2, `claimed ${claimed.at - candidate} ms after it was published`);

  // Its verdict restarts the window, then the pace goes back to pollMs.
  await waitFor(() => llmr.timed().filter(({ at }) => at > claimed.at + 3000).length >= 2, "two polls after the window", 15_000);
  const times = llmr.timed().filter(({ at }) => at >= claimed.at).map(({ at }) => at);
  const gaps = times.slice(1).map((at, index) => at - times[index]);
  const inside = gaps.filter((_gap, index) => times[index + 1] <= claimed.at + 2900);
  assert.ok(inside.length >= 5 && inside.every((gap) => gap < pollMs / 2), `brisk gaps ${inside.join(", ")}`);
  assert.ok(gaps.at(-1) >= pollMs - 100, `the last gap ${gaps.at(-1)} is pollMs`);
});

test("a poll LLM Router never answers is given up after its limit, no second starts beside it, and the gateway keeps running", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = gateway.at(1);
  let hang = false;
  const llmr = await fakeLlmr(t, (report) => {
    hang ||= report.running === v1.documentHash;
    return hang ? "hang" : answer(gateway, v1);
  });
  const warned = [];
  t.mock.method(console, "warn", (message) => warned.push(message));
  follow(llmr, { pollLimitMs: 300, pollMs: 50 });
  await waitFor(ranReport(llmr, v1.documentHash), "v1 running");
  const [pid] = pids(gateway);
  const seen = llmr.reports().length;

  await waitFor(() => llmr.reports().length >= seen + 3, "three more polls");
  assert.equal(llmr.maxOpen(), 1);
  const timed = llmr.timed().slice(seen - 1);
  for (let index = 1; index < timed.length; index += 1) assert.ok(timed[index].at - timed[index - 1].at >= 250, "each poll waited out the last");
  assert.deepEqual(pids(gateway), [pid]);
  assert.deepEqual(warned, ["[apps-gateway-supervisor] LLM Router cannot be reached: LLM Router's poll timed out after 300ms."]);
});

test("a report never carries a hash the follower computed: it reports the hash it was sent", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = gateway.at(1);
  const document = { ...remoteDocument(gateway.port, { extra: { fake: { mode: "ready", tag: "two" } } }), fieldOfANewerRelease: true };
  const sent = { document, documentHash: createHash("sha256").update(JSON.stringify(document)).digest("hex"), number: 2, sha256: core.appsGatewayVersionSha256(document) };
  assert.notEqual(sent.documentHash, core.appsGatewayDocumentHash(document));
  const llmr = await fakeLlmr(t, withTurn(gateway, v1, sent).respond);
  follow(llmr);

  await waitFor(ranReport(llmr, sent.documentHash), "the sent hash running");
  assert.ok(!llmr.reports().some((report) => report.running === core.appsGatewayDocumentHash(document)));
});

test("with LLM Router gone the gateway keeps running and is restarted when killed, and a new follower starts it from its own store", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  core.setAppsGatewaySupervisorTimings({ backoffBaseMs: 50, backoffMaxMs: 50 });
  const v1 = gateway.at(1);
  const llmr = await fakeLlmr(t, () => answer(gateway, v1));
  const first = follow(llmr);
  await waitFor(ranReport(llmr, v1.documentHash), "v1 running");
  await llmr.close();
  await sleep(300);
  const [pid] = pids(gateway);
  assert.ok(pid);

  process.kill(pid, "SIGKILL");
  const [restarted] = await waitFor(() => pids(gateway).length === 1 && pids(gateway)[0] !== pid && pids(gateway), "a restart");
  first.controller.abort();
  assert.equal(await first.done, 0);
  assert.equal(pids(gateway).length, 0, "the follower's stop ended its gateway");

  follow(llmr);
  await waitFor(() => fetch(`http://127.0.0.1:${gateway.port}/readyz`).then((response) => response.ok, () => false), "the gateway started from the store and ready");
  const [again] = pids(gateway);
  assert.ok(again && again !== restarted);
});

test("SIGTERM ends the gateway with the drain it was started with, and the follower's promise resolves", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = gateway.at(1);
  const llmr = await fakeLlmr(t, () => answer(gateway, v1));
  const run = follow(llmr);
  await waitFor(ranReport(llmr, v1.documentHash), "v1 running");

  process.kill(process.pid, "SIGTERM");
  assert.equal(await run.done, 0);
  assert.deepEqual(signals(gateway), ["SIGTERM 25000"]);
  assert.equal(pids(gateway).length, 0);
});

test("a store that lists another gateway exits 2 and deletes nothing", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const other = await remoteGateway(t);
  await core.addOwnedAppsGateway({ id: other.id, mode: "owned", name: "Other", stateDir: other.stateDir, url: `http://127.0.0.1:${other.port}` });
  mkdirSync(other.stateDir, { recursive: true });
  writeFileSync(path.join(other.stateDir, "kept"), "kept");
  const v1 = gateway.at(1);
  const llmr = await fakeLlmr(t, () => answer(gateway, v1));
  const run = follow(llmr);

  assert.equal(await run.done, 2);
  assert.ok((await core.loadAppConfig()).appsGateways.some(({ id }) => id === other.id));
  assert.equal(readFileSync(path.join(other.stateDir, "kept"), "utf8"), "kept");
  assert.equal(pids(gateway).length, 0);
});

test("a follower whose store holds another gateway's stopped version polls before it boots, exits 2 and never starts it, on an older LLM Router's answer and on F-GATEWAY-118's 409", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = gateway.at(1);
  const own = await fakeLlmr(t, () => answer(gateway, v1));
  const first = follow(own);
  await waitFor(ranReport(own, v1.documentHash), "v1 running");
  first.controller.abort();
  assert.equal(await first.done, 0);
  const stoppedOnce = signals(gateway);
  const events = (await core.readAppsGatewayEvents(gateway.id, 100)).length;

  const other = await remoteGateway(t);
  const errors = [];
  t.mock.method(console, "error", (message) => errors.push(message));
  for (const respond of [
    () => answer(other, other.at(1)),
    () => ({ body: { error: "This token is for another gateway.", gatewayId: other.id }, status: 409 })
  ]) {
    errors.length = 0;
    const wrong = await fakeLlmr(t, respond);
    assert.equal(await follow(wrong).done, 2);
    assert.deepEqual(errors, [`[apps-gateway-supervisor] This state folder holds the gateway ${gateway.id}, and this token is for the gateway ${other.id}. Give each supervisor a state folder of its own.`]);
    assert.equal(wrong.reports().length, 1, "one poll, before the boot");
    assert.equal(wrong.reports()[0].gatewayId, gateway.id, "the report names the gateway its state folder holds");
    assert.equal(wrong.reports()[0].state, "stopped");
    assert.deepEqual(signals(gateway), stoppedOnce, "the stored version was not started, so nothing was stopped");
    assert.deepEqual(pids(gateway), []);
    assert.equal((await core.readAppsGatewayEvents(gateway.id, 100)).length, events, "no start was written");
  }
});

test("a follower with a stored version reports it stopped at the poll before it boots, boots it, and applies a turn that answer gave with no poll between", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = gateway.at(1);
  const v2 = gateway.at(2, { extra: { fake: { mode: "ready", tag: "two" } } });
  const own = await fakeLlmr(t, () => answer(gateway, v1));
  const first = follow(own);
  await waitFor(ranReport(own, v1.documentHash), "v1 running");
  first.controller.abort();
  assert.equal(await first.done, 0);

  // The turn is in the first answer only.
  let polls = 0;
  const llmr = await fakeLlmr(t, () => {
    polls += 1;
    return answer(gateway, v1, polls === 1 ? { ...v2, kind: "canary", takenAt: "2026-12-04T10:00:00.000Z" } : undefined);
  });
  follow(llmr);
  await waitFor(ranReport(llmr, v2.documentHash), "v2 running");
  const [before, after] = llmr.reports();
  assert.equal(before.state, "stopped");
  assert.equal(before.running, undefined);
  assert.equal(after.applying, v2.documentHash, "the turn was applied before the second poll");
});

test("a start refused because the port is taken is tried again until the port is free, its reason logged once, and a turn meanwhile ends as an outage", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = gateway.at(1);
  const holder = createTcpServer();
  await new Promise((resolve) => holder.listen(gateway.port, "127.0.0.1", resolve));
  t.after(() => holder.close());
  const warned = [];
  t.mock.method(console, "warn", (message) => warned.push(message));
  const takenAt = "2026-12-04T10:00:00.000Z";
  const llmr = await fakeLlmr(t, (report) => answer(gateway, v1, report.running === v1.documentHash ? undefined : { ...v1, kind: "follow", takenAt }));
  follow(llmr);

  const { failed } = await waitFor(failedReport(llmr, takenAt), "the turn's outage");
  assert.equal(failed.outcome, "outage");
  assert.deepEqual(failed.lines, [`The gateway did not start: The port ${gateway.port} is in use by another process.`]);
  const seen = llmr.reports().length;
  await waitFor(() => llmr.reports().length >= seen + 3, "three more polls");
  const inUse = warned.filter((line) => line.includes("in use"));
  assert.equal(inUse.length, 1, inUse.join("\n"));
  assert.ok(inUse[0].startsWith(`[apps-gateway-supervisor] The gateway did not start: The port ${gateway.port} is in use by another process.\n`), inUse[0]);
  await new Promise((resolve) => holder.close(resolve));
  await waitFor(ranReport(llmr, v1.documentHash), "v1 running once the port is free");
  assert.equal(pids(gateway).length, 1);
});

test("a follower whose record cannot be written answers a turn with an outage that names why, and logs it once", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const document = { ...remoteDocument(gateway.port), listen: { host: "192.0.2.10", port: gateway.port, publicUrl: "https://gateway.example.com" } };
  const v1 = wire(document, 1);
  const warned = [];
  t.mock.method(console, "warn", (message) => warned.push(message));
  const takenAt = "2026-12-04T10:00:00.000Z";
  const llmr = await fakeLlmr(t, () => answer(gateway, v1, { ...v1, kind: "follow", takenAt }));
  follow(llmr);

  const { failed } = await waitFor(failedReport(llmr, takenAt), "the turn's outage");
  assert.equal(failed.outcome, "outage");
  assert.match(failed.lines[0], /https/);
  const seen = llmr.reports().length;
  await waitFor(() => llmr.reports().length >= seen + 3, "three more polls");
  assert.equal(warned.length, 1, warned.join("\n"));
  assert.match(warned[0], /https/);
});

test("an answer whose turn is malformed is logged once and nothing is applied or reported", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = gateway.at(1);
  const v2 = gateway.at(2, { extra: { fake: { mode: "ready", tag: "two" } } });
  const warned = [];
  t.mock.method(console, "warn", (message) => warned.push(message));
  let booted = false;
  let polls = 0;
  const llmr = await fakeLlmr(t, (report) => {
    booted ||= report.running === v1.documentHash;
    if (!booted) return answer(gateway, v1);
    polls += 1;
    return answer(gateway, v1, polls % 2 ? { ...v2, document: null, kind: "canary", takenAt: "2026-12-04T10:00:00.000Z" } : { ...v2, kind: "canary", takenAt: "not a time" });
  });
  follow(llmr);
  await waitFor(ranReport(llmr, v1.documentHash), "v1 running");
  await waitFor(() => polls >= 6, "six malformed answers");

  assert.ok(llmr.reports().every((report) => report.failed === undefined && report.applying === undefined), "nothing was tried or failed");
  assert.equal(signals(gateway).length, 0);
  assert.deepEqual(warned, ["[apps-gateway-supervisor] LLM Router cannot be reached: its answer is not a supervisor's answer."]);
});

test("a start that throws at boot leaves the follower polling, and the start is tried again", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = gateway.at(1);
  const llmr = await fakeLlmr(t, () => answer(gateway, v1));
  const first = follow(llmr);
  await waitFor(ranReport(llmr, v1.documentHash), "v1 running");
  first.controller.abort();
  assert.equal(await first.done, 0);
  // A folder where the gateway's config file goes makes the next start throw.
  rmSync(gateway.configFile, { force: true });
  mkdirSync(gateway.configFile);

  const seen = llmr.reports().length;
  const second = follow(llmr);
  await waitFor(() => llmr.reports().length >= seen + 3, "three polls after the failed start");
  assert.equal(pids(gateway).length, 0);
  rmSync(gateway.configFile, { force: true, recursive: true });
  await waitFor(() => llmr.reports().slice(seen).find((report) => report.running === v1.documentHash), "v1 running once the start can make its folder");
  second.controller.abort();
  assert.equal(await second.done, 0);
});

test("a stop during a turn's work waits for it and sends the result in a last report", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = gateway.at(1, { extra: { fake: { exitAfterMs: 1500, mode: "ready" } } });
  const v2 = gateway.at(2, { extra: { fake: { mode: "ready", tag: "two" } } });
  const llmr = await fakeLlmr(t, withTurn(gateway, v1, v2).respond);
  const run = follow(llmr);
  await waitFor(() => llmr.reports().some((report) => report.applying === v2.documentHash), "applying v2");

  run.controller.abort();
  assert.equal(await run.done, 0);
  const last = llmr.reports().at(-1);
  assert.equal(last.applying, undefined, JSON.stringify(last));
});

test("a start that leaves the gateway stopped is tried again at the next poll, and a turn meanwhile ends as an outage with the start's reason", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = gateway.at(1);
  // On Windows the registry's start leaves the gateway unsupported, which LLM Router hears as stopped.
  const platform = Object.getOwnPropertyDescriptor(process, "platform");
  const restore = () => Object.defineProperty(process, "platform", platform);
  t.after(restore);
  // The database's native module is chosen by platform when it first opens.
  await core.loadAppConfig();
  Object.defineProperty(process, "platform", { ...platform, value: "win32" });
  const takenAt = "2026-12-04T10:00:00.000Z";
  const llmr = await fakeLlmr(t, (report) => answer(gateway, v1, report.running === v1.documentHash ? undefined : { ...v1, kind: "follow", takenAt }));
  t.mock.method(console, "warn", () => {});
  follow(llmr);

  const { failed } = await waitFor(failedReport(llmr, takenAt), "the turn's outage");
  assert.deepEqual(failed, { documentHash: v1.documentHash, lines: ["The gateway did not start: it is unsupported."], outcome: "outage", takenAt });
  restore();
  await waitFor(ranReport(llmr, v1.documentHash), "v1 running once a start can run it");
  assert.equal(pids(gateway).length, 1);
});

test("a failure whose first poll is not answered is still sent by the stop's last report", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = gateway.at(1);
  const missing = gateway.at(2, { clientSecret: "GATEWAY_SECRET_T_NOPE" });
  const takenAt = "2026-12-04T10:00:00.000Z";
  const turn = withTurn(gateway, v1, missing, takenAt);
  let run;
  let refused = false;
  const llmr = await fakeLlmr(t, (report) => {
    if (report.failed?.takenAt !== takenAt || refused) return turn.respond(report);
    refused = true;
    run.controller.abort();
    return { body: { error: "unavailable" }, status: 503 };
  });
  t.mock.method(console, "warn", () => {});
  run = follow(llmr);

  assert.equal(await run.done, 0);
  const sent = llmr.reports().filter((report) => report.failed?.takenAt === takenAt);
  assert.equal(sent.length, 2, "sent again after the poll that was not answered");
  assert.equal(sent[1], llmr.reports().at(-1));
});

test("a stop during the poll before the boot exits 0, starts nothing and logs no failed boot", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = gateway.at(1);
  const own = await fakeLlmr(t, () => answer(gateway, v1));
  const first = follow(own);
  await waitFor(ranReport(own, v1.documentHash), "v1 running");
  first.controller.abort();
  assert.equal(await first.done, 0);
  const events = (await core.readAppsGatewayEvents(gateway.id, 100)).length;

  // A signal is delivered on a later turn of the event loop, so the answer waits for it.
  const llmr = await fakeLlmr(t, async () => {
    const delivered = new Promise((resolve) => process.once("SIGTERM", resolve));
    process.kill(process.pid, "SIGTERM");
    await delivered;
    return answer(gateway, v1);
  });
  const warned = [];
  t.mock.method(console, "warn", (message) => warned.push(message));
  assert.equal(await follow(llmr).done, 0);
  assert.equal(llmr.reports().length, 1);
  assert.deepEqual(warned.filter((line) => line.includes("boot failed")), []);
  assert.deepEqual(pids(gateway), []);
  assert.equal((await core.readAppsGatewayEvents(gateway.id, 100)).length, events, "no start was written");
});

test("a first active version this build renders differently is not written, nothing starts, and it is logged once", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = { ...gateway.at(1), sha256: "c".repeat(64) };
  const warned = [];
  t.mock.method(console, "warn", (message) => warned.push(message));
  const llmr = await fakeLlmr(t, () => answer(gateway, v1));
  follow(llmr);

  await waitFor(() => llmr.reports().length >= 4, "four polls");
  assert.equal((await core.loadAppConfig()).appsGateways.some(({ id }) => id === gateway.id), false, "no record was written");
  assert.deepEqual(pids(gateway), []);
  assert.ok(llmr.reports().every((report) => report.state === "stopped"));
  assert.deepEqual(warned, ["[apps-gateway-supervisor] This supervisor renders version 1 differently from LLM Router. Their releases differ."]);
});

test("a start's error is dropped once the gateway runs, so a later outage sends its own reason", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  core.setAppsGatewaySupervisorTimings({ backoffBaseMs: 300, backoffMaxMs: 300 });
  const v1 = gateway.at(1);
  mkdirSync(gateway.stateDir, { recursive: true });
  const exitsAtOnce = path.join(gateway.stateDir, "fake-exits-at-once");
  writeFileSync(exitsAtOnce, "");
  const takenAt = "2026-12-04T10:00:00.000Z";
  let turn = false;
  const llmr = await fakeLlmr(t, () => answer(gateway, v1, turn ? { ...v1, kind: "follow", takenAt } : undefined));
  t.mock.method(console, "warn", () => {});
  follow(llmr, { pollMs: 3000 });
  const recorded = async (pattern) => (await core.readAppsGatewayEvents(gateway.id, 20)).some(({ outcome }) => pattern.test(outcome));
  await waitFor(() => recorded(/exited/), "a start that exited");
  rmSync(exitsAtOnce);
  await waitFor(ranReport(llmr, v1.documentHash), "v1 running after the registry's restart");

  // Killed right after a poll with its port held, so the registry's restart is refused before the next poll.
  const seen = llmr.reports().length;
  await waitFor(() => llmr.reports().length > seen, "a poll");
  process.kill(pids(gateway)[0], "SIGKILL");
  const holder = createTcpServer();
  t.after(() => holder.close());
  await waitFor(() => new Promise((resolve) => {
    holder.once("error", () => resolve(false));
    holder.listen(gateway.port, "127.0.0.1", () => resolve(true));
  }), "the port held");
  await waitFor(() => recorded(/in use/), "the restart refused");
  turn = true;

  const { failed } = await waitFor(failedReport(llmr, takenAt), "the turn's outage");
  assert.equal(failed.outcome, "outage");
  assert.match(failed.lines[0], /in use/);
});

test("a sign-ins log that cannot be read is logged once, and the polls go on without signIns", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = gateway.at(1);
  const warned = [];
  t.mock.method(console, "warn", (message) => warned.push(message));
  const llmr = await fakeLlmr(t, () => answer(gateway, v1));
  follow(llmr);
  await waitFor(ranReport(llmr, v1.documentHash), "v1 running");

  const log = path.join(gateway.stateDir, "gateway.log");
  rmSync(log);
  mkdirSync(log);
  const seen = llmr.reports().length;
  await waitFor(() => llmr.reports().length >= seen + 4, "four more polls");
  assert.ok(llmr.reports().slice(seen + 1).every((report) => report.signIns === undefined && report.running === v1.documentHash));
  assert.equal(warned.filter((line) => line.includes("sign-ins cannot be read")).length, 1, warned.join("\n"));
});

test("a refused poll is logged once while a stored version cannot start", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = gateway.at(1);
  const own = await fakeLlmr(t, () => answer(gateway, v1));
  const first = follow(own);
  await waitFor(ranReport(own, v1.documentHash), "v1 running");
  first.controller.abort();
  assert.equal(await first.done, 0);
  // A folder where the gateway's config file goes makes each start throw.
  rmSync(gateway.configFile, { force: true });
  mkdirSync(gateway.configFile);

  const warned = [];
  t.mock.method(console, "warn", (message) => warned.push(message));
  const llmr = await fakeLlmr(t, () => ({ body: { error: "no" }, status: 401 }));
  follow(llmr);
  await waitFor(() => llmr.reports().length >= 4, "four polls");
  assert.deepEqual(warned.filter((line) => line.includes("401")), ["[apps-gateway-supervisor] LLM Router answered 401: no"]);
  assert.deepEqual(pids(gateway), []);
});

test("an answer for another gateway once this one runs exits 2, names both, and stops the gateway", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const other = await remoteGateway(t);
  const v1 = gateway.at(1);
  let polls = 0;
  let ran = false;
  const llmr = await fakeLlmr(t, (report) => {
    polls += 1;
    if (polls === 1) return { body: { error: "unavailable" }, status: 503 };
    ran ||= report.running === v1.documentHash;
    return ran ? answer(other, other.at(1)) : answer(gateway, v1);
  });
  const errors = [];
  t.mock.method(console, "error", (message) => errors.push(message));
  t.mock.method(console, "warn", () => {});

  assert.equal(await follow(llmr).done, 2);
  assert.ok(ran, "v1 ran first");
  assert.deepEqual(errors, [`[apps-gateway-supervisor] This state folder holds the gateway ${gateway.id}, and this token is for the gateway ${other.id}. Give each supervisor a state folder of its own.`]);
  assert.deepEqual(pids(gateway), [], "the gateway was stopped");
  assert.equal(signals(gateway).length, 1);
});

test("a 307 is not followed: it is logged with its location and the gateway keeps running", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = gateway.at(1);
  const elsewhere = await fakeLlmr(t, () => answer(gateway, v1));
  const location = `${elsewhere.url}/apps-gateway/supervisor/v1/poll`;
  let ran = false;
  const llmr = await fakeLlmr(t, (report) => {
    ran ||= report.running === v1.documentHash;
    return ran ? { body: { error: "moved" }, headers: { location }, status: 307 } : answer(gateway, v1);
  });
  const warned = [];
  t.mock.method(console, "warn", (message) => warned.push(message));
  follow(llmr);
  await waitFor(ranReport(llmr, v1.documentHash), "v1 running");
  const [pid] = pids(gateway);
  const seen = llmr.reports().length;

  await waitFor(() => llmr.reports().length >= seen + 3, "three more polls");
  assert.equal(elsewhere.reports().length, 0, "the redirect was not followed");
  assert.deepEqual(warned.filter((line) => line.includes("307")), [`[apps-gateway-supervisor] LLM Router cannot be reached: it answered 307 to ${location}: moved`]);
  assert.deepEqual(pids(gateway), [pid]);
});

test("a record with no version, a first write cut short, is finished: v1 is written under it and runs, and the store holds one record", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = gateway.at(1);
  await core.addOwnedAppsGateway({ binaryPath: fakeBinary, id: gateway.id, mode: "owned", name: "Remote", onQuit: "stop", stateDir: gateway.stateDir, url: `http://127.0.0.1:${gateway.port}` });
  const llmr = await fakeLlmr(t, () => answer(gateway, v1));
  follow(llmr);

  await waitFor(ranReport(llmr, v1.documentHash), "v1 running");
  assert.deepEqual((await core.loadAppConfig()).appsGateways.map(({ id }) => id), [gateway.id]);
  assert.equal(pids(gateway).length, 1);
});

test("a running gateway whose sent hashes were lost reports starting with no running hash", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = gateway.at(1);
  const llmr = await fakeLlmr(t, () => answer(gateway, v1));
  follow(llmr);
  await waitFor(ranReport(llmr, v1.documentHash), "v1 running");

  await core.deletePersistedRuntimeState("apps-gateway-follower");
  const seen = llmr.reports().length;
  const next = await waitFor(() => llmr.reports().slice(seen + 1)[0], "a report after the row is gone");
  assert.equal(next.state, "starting", JSON.stringify(next));
  assert.equal(next.running, undefined);
});

test("a 401, an answer, then a 401 again: the refusal is logged twice, and the answer between says LLM Router is back", { skip }, async (t) => {
  const gateway = await remoteGateway(t);
  const v1 = gateway.at(1);
  let ran = false;
  let after = 0;
  const llmr = await fakeLlmr(t, (report) => {
    ran ||= report.running === v1.documentHash;
    if (!ran) return answer(gateway, v1);
    after += 1;
    return after === 1 || after === 3 ? { body: { error: "no" }, status: 401 } : answer(gateway, v1);
  });
  const warned = [];
  t.mock.method(console, "warn", (message) => warned.push(message));
  follow(llmr);

  await waitFor(() => after >= 5, "five polls after v1 ran");
  const refused = "[apps-gateway-supervisor] LLM Router answered 401: no";
  const back = "[apps-gateway-supervisor] LLM Router answers again.";
  assert.deepEqual(warned.filter((line) => line === refused || line === back), [refused, back, refused, back]);
});
