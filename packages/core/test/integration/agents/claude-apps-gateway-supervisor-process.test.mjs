import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { writeFakeAppsGateway } from "../../support/fake-apps-gateway.mjs";
import { reserveLoopbackPort } from "../../support/loopback-listener.mjs";
import { testTempRoot } from "../../support/test-temp-dir.mjs";

// The supervisor as it ships: the built entry, a child with a home and a state folder of its own, polling the real
// supervisor API of this process's store. It runs on Linux and macOS only: on Windows a gateway is unsupported, and a
// signal ends a process at once.
const skip = process.platform === "win32";
const entry = path.join(process.cwd(), ".test-dist", "core", "runtime", "apps-gateway-supervisor.js");
const secrets = {
  GATEWAY_SECRET_P_CLIENT: "client-secret-value-1234",
  GATEWAY_SECRET_P_JWT: "jwt-secret-value-5678",
  GATEWAY_SECRET_P_KEY: "upstream-key-value-9012",
  GATEWAY_SECRET_P_POSTGRES: "postgres://gateway:pg-password-3456@db.invalid/gateway"
};
const fakeBinary = skip ? "" : writeFakeAppsGateway(path.join(testTempRoot, `apps-gateway-supervisor-process-${randomUUID()}`));
const asOperator = async () => ({ actor: { kind: "operator" }, basis: "admin" });
const ownedUnused = async () => {
  throw new Error("The owned resolver was asked for a remote gateway.");
};
let core;

test.before(async () => {
  core = {
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor-api.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/document.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/process-identity.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/publish.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/supervisors.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/versions.ts")),
    ...(await import("@llmr/core/config/config.ts"))
  };
});

function remoteDocument(port, fake = { mode: "ready" }) {
  return {
    adminGroups: ["admins"],
    autoIncludeBuiltinModels: true,
    drainSeconds: 25,
    extra: { fake },
    listen: { host: "127.0.0.1", port, publicUrl: `http://127.0.0.1:${port}` },
    oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr", clientSecretRef: "env:GATEWAY_SECRET_P_CLIENT", issuer: "https://idp.example.com" },
    session: { jwtSecretRefs: ["env:GATEWAY_SECRET_P_JWT"], ttlHours: 8 },
    store: { postgresUrlRef: "env:GATEWAY_SECRET_P_POSTGRES" },
    upstream: { keyRef: "env:GATEWAY_SECRET_P_KEY", kind: "anthropic" }
  };
}

async function waitFor(read, what, limitMs = 30_000) {
  const deadline = Date.now() + limitMs;
  while (Date.now() < deadline) {
    const value = await read();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error(`timed out waiting for ${what}`);
}

// A remote gateway in this process's store with version 1 active, a supervisor per name, and the supervisor API.
async function served(t, names = ["edge-1"], v1Fake = undefined) {
  const port = await reserveLoopbackPort();
  const { id } = (await core.addAppsGateway({ name: `Remote ${randomUUID()}`, url: `http://127.0.0.1:${port}` })).at(-1);
  t.after(() => core.removeAppsGateway(id));
  await core.writeAppsGatewayVersion(id, remoteDocument(port, v1Fake));
  const tokens = {};
  for (const name of names) tokens[name] = (await core.addAppsGatewaySupervisor(id, name, asOperator)).token;
  const api = await core.startAppsGatewaySupervisorApi({ host: "127.0.0.1", port: 0 });
  t.after(() => api.close());
  const supervisor = async (name) => (await core.listAppsGatewaySupervisors(id)).find((row) => row.name === name);
  const version = async (number) => (await core.listAppsGatewayVersions(id)).find((row) => row.number === number);
  const publish = async (fake) => {
    const draft = await core.replaceAppsGatewayDraft(id, remoteDocument(port, fake));
    assert.deepEqual(await core.publishAppsGatewayVersion(id, { number: draft.number, updatedAt: draft.updatedAt }, ownedUnused, asOperator), { outcome: "waiting", version: draft.number });
    return draft;
  };
  const v1 = core.appsGatewayDocumentHash((await version(1)).document);
  return { id, port, publish, supervisor, tokens, url: `http://127.0.0.1:${api.address.port}`, v1, version };
}

// A home that holds an LLM Router of its own, whose two files the supervisor must not touch.
function plantedHome() {
  const home = mkdtempSync(path.join(testTempRoot, "supervisor-home-"));
  mkdirSync(path.join(home, ".llm-router"));
  const files = {
    [path.join(home, ".llm-router", "config.json")]: `${JSON.stringify({ Providers: [], planted: randomUUID() })}\n`,
    [path.join(home, ".llm-router", "config.sqlite")]: `not a database ${randomUUID()}\n`
  };
  for (const [file, text] of Object.entries(files)) writeFileSync(file, text);
  return { files, home };
}

function childEnv(home, extra = {}) {
  const env = {
    ...process.env,
    ...secrets,
    HOME: home,
    LLMR_MODEL_CATALOG_PATH: path.resolve("packages", "core", "models.json"),
    LLMR_TEST_SUPERVISOR_POLL_MS: "100",
    USERPROFILE: home,
    ...extra
  };
  for (const name of ["LLMR_INTERNAL_APP_DATA_DIR", "LLMR_INTERNAL_HOME_DIR", "LLMR_INTERNAL_USER_DATA_DIR", "NODE_TEST_CONTEXT"]) delete env[name];
  return env;
}

// One supervisor child, killed with what it started when the test ends.
// `args` replaces the flags, which are read from the environment then.
function supervise(t, gateway, token, { args, claude = fakeBinary, cwd, env = {}, stateDir = mkdtempSync(path.join(testTempRoot, "supervisor-state-")) } = {}) {
  const { files, home } = plantedHome();
  const configFile = path.join(stateDir, "apps-gateways", gateway.id, "gateway.yaml");
  const child = spawn(process.execPath, [entry, ...(args ?? ["--llmr-url", gateway.url, "--state-dir", stateDir, "--claude", claude])], {
    cwd,
    env: childEnv(home, { LLMR_SUPERVISOR_TOKEN: token, ...env }),
    stdio: ["ignore", "pipe", "pipe"]
  });
  let output = "";
  child.stdout.on("data", (chunk) => {
    output += chunk;
  });
  child.stderr.on("data", (chunk) => {
    output += chunk;
  });
  const exited = new Promise((resolve) => child.once("exit", (code, signal) => resolve({ code, signal })));
  const pids = () => [configFile, path.join(path.dirname(configFile), "trial", "gateway.yaml")].flatMap((file) => core.findGatewayProcesses(file).map(({ pid }) => pid));
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill("SIGKILL");
      await exited;
    }
    for (const pid of pids()) {
      try {
        process.kill(pid, "SIGKILL");
      } catch {}
    }
  });
  return { child, configFile, exited, files, output: () => output, pids, stateDir };
}

function run(args, env = {}, home = plantedHome().home) {
  return spawnSync(process.execPath, [entry, ...args], { encoding: "utf8", env: childEnv(home, env), timeout: 20_000 });
}

test("with no token, no address or no state folder it exits 2 and names what is missing; a token on the command line is refused", () => {
  const stateDir = mkdtempSync(path.join(testTempRoot, "supervisor-state-"));
  const token = { LLMR_SUPERVISOR_TOKEN: "llmr-sup-x" };
  for (const [args, env, named] of [
    [["--llmr-url", "http://127.0.0.1:9", "--state-dir", stateDir], {}, /LLMR_SUPERVISOR_TOKEN/],
    [["--state-dir", stateDir], token, /--llmr-url/],
    [["--llmr-url", "http://127.0.0.1:9"], token, /--state-dir/]
  ]) {
    const result = run(args, env);
    assert.equal(result.status, 2, `${args.join(" ")}: ${result.stderr}`);
    assert.match(result.stderr, named);
  }
  for (const flag of [["--token", "llmr-sup-x"], ["--token=llmr-sup-x"]]) {
    const result = run(["--llmr-url", "http://127.0.0.1:9", "--state-dir", stateDir, ...flag], token);
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, /never from the command line/);
  }
  for (const [args, said] of [
    [["--state-dir", "--allow-http", "--llmr-url", "http://127.0.0.1:9"], /Missing value for --state-dir/],
    [["--llmr-url", "http://10.0.0.5:3460", "--state-dir", stateDir, "--allow-http=0"], /--allow-http takes no value/],
    [["--llmr-url", "http://127.0.0.1:9", "--state-dir", stateDir, "--claude", `no-such-claude-${randomUUID()}`], /is not an executable file on PATH/]
  ]) {
    const result = run(args, token);
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, said);
  }
});

test("an http address on a host that is not loopback is refused without --allow-http, naming both ways to allow it", () => {
  const stateDir = mkdtempSync(path.join(testTempRoot, "supervisor-state-"));
  const token = { LLMR_SUPERVISOR_TOKEN: "llmr-sup-x" };
  const refused = run(["--llmr-url", "http://llmr.example.test:3460", "--state-dir", stateDir], token);
  assert.equal(refused.status, 2, refused.stderr);
  assert.match(refused.stderr, /--allow-http/);
  assert.match(refused.stderr, /LLMR_SUPERVISOR_ALLOW_HTTP=1/);
  const notHttp = run(["--llmr-url", "ftp://127.0.0.1:3460", "--state-dir", stateDir], token);
  assert.equal(notHttp.status, 2, notHttp.stderr);
  const listed = run(["--llmr-url", "http://llmr:3460", "--state-dir", stateDir], { ...token, LLMR_APPS_GATEWAY_HTTP_HOSTS: "llmr" });
  assert.equal(listed.status, 2, `LLMR_APPS_GATEWAY_HTTP_HOSTS does not open --llmr-url: ${listed.stderr}`);
  assert.match(listed.stderr, /--allow-http/);
});

test("an http address on a host that is not loopback is accepted with --allow-http after a warning", { skip }, async (t) => {
  const stateDir = mkdtempSync(path.join(testTempRoot, "supervisor-state-"));
  const token = { LLMR_SUPERVISOR_TOKEN: "llmr-sup-x" };
  // 0.0.0.0 is not a loopback name, and it reaches this machine, so the accepted supervisor polls nothing outside it.
  const port = await reserveLoopbackPort();
  for (const [args, env] of [
    [["--llmr-url", `http://0.0.0.0:${port}`, "--state-dir", stateDir, "--allow-http"], token],
    [["--llmr-url", `http://0.0.0.0:${port}`, "--state-dir", stateDir], { ...token, LLMR_SUPERVISOR_ALLOW_HTTP: "1" }]
  ]) {
    const { home } = plantedHome();
    const child = spawn(process.execPath, [entry, ...args], { env: childEnv(home, env), stdio: ["ignore", "pipe", "pipe"] });
    const exited = new Promise((resolve) => child.once("exit", (code) => resolve(code)));
    t.after(() => child.kill("SIGKILL"));
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    await waitFor(() => stderr.includes("cannot be reached"), "a poll of the accepted address");
    assert.match(stderr, /in the clear/);
    child.kill("SIGTERM");
    assert.equal(await exited, 0, stderr);
  }
});

test("the supervisor names at start, once, the hosts LLMR_APPS_GATEWAY_HTTP_HOSTS lets its gateway reach in plain http, and says nothing of it when it is unset", { skip }, async (t) => {
  const port = await reserveLoopbackPort();
  for (const hosts of ["llmr,gw.example.com", undefined]) {
    const stateDir = mkdtempSync(path.join(testTempRoot, "supervisor-state-"));
    const { home } = plantedHome();
    const env = childEnv(home, { LLMR_SUPERVISOR_TOKEN: "llmr-sup-x", ...(hosts ? { LLMR_APPS_GATEWAY_HTTP_HOSTS: hosts } : {}) });
    if (!hosts) delete env.LLMR_APPS_GATEWAY_HTTP_HOSTS;
    const child = spawn(process.execPath, [entry, "--llmr-url", `http://127.0.0.1:${port}`, "--state-dir", stateDir], { env, stdio: ["ignore", "pipe", "pipe"] });
    const exited = new Promise((resolve) => child.once("exit", (code) => resolve(code)));
    t.after(() => child.kill("SIGKILL"));
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    await waitFor(() => stderr.includes("cannot be reached"), "a poll");
    const warnings = stderr.split("\n").filter((line) => line.includes("LLMR_APPS_GATEWAY_HTTP_HOSTS"));
    if (hosts) {
      assert.equal(warnings.length, 1, stderr);
      assert.match(warnings[0], /^\[apps-gateway-supervisor\] Warning: LLMR_APPS_GATEWAY_HTTP_HOSTS accepts llmr in plain http .*in the clear\..* does not accept "gw\.example\.com": /);
    } else {
      assert.deepEqual(warnings, [], stderr);
    }
    child.kill("SIGTERM");
    assert.equal(await exited, 0, stderr);
  }
});

test("the built entry runs the gateway from its own store, a publish ends active, the home's LLM Router is untouched, and SIGTERM drains the gateway and exits 0", { skip }, async (t) => {
  const gateway = await served(t);
  const sup = supervise(t, gateway, gateway.tokens["edge-1"]);

  await waitFor(async () => (await gateway.supervisor("edge-1"))?.report?.running === gateway.v1, `edge-1 running v1\n${sup.output()}`);
  assert.equal((await fetch(`http://127.0.0.1:${gateway.port}/readyz`)).status, 200);
  assert.equal(sup.pids().length, 1);

  const draft = await gateway.publish({ mode: "ready", tag: "two" });
  await waitFor(async () => (await gateway.version(draft.number))?.state === "active", `version ${draft.number} active\n${sup.output()}`);
  const v2 = core.appsGatewayDocumentHash(draft.document);
  await waitFor(async () => (await gateway.supervisor("edge-1"))?.report?.running === v2, "edge-1 reporting v2 running");
  assert.equal(sup.pids().length, 1);

  for (const [file, text] of Object.entries(sup.files)) assert.equal(readFileSync(file, "utf8"), text, file);
  assert.ok(existsSync(path.join(sup.stateDir, ".llm-router", "config.sqlite")), "the supervisor's store is in its state folder");
  // Linux shows a process's environment in /proc, and macOS shows it to the same user through `ps eww`.
  const environ = existsSync("/proc")
    ? readFileSync(`/proc/${sup.pids()[0]}/environ`, "utf8")
    : execFileSync("/bin/ps", ["eww", "-o", "command=", "-p", String(sup.pids()[0])], { encoding: "utf8" });
  assert.ok(environ.includes("CLAUDE_GATEWAY_LOG_FORMAT"), "the gateway's environment was read");
  assert.ok(!environ.includes("LLMR_SUPERVISOR_TOKEN"));
  assert.ok(!environ.includes(gateway.tokens["edge-1"]));
  assert.ok(!sup.output().includes(gateway.tokens["edge-1"]), "the token is not logged");

  const [pid] = sup.pids();
  sup.child.kill("SIGTERM");
  assert.deepEqual(await sup.exited, { code: 0, signal: null }, sup.output());
  assert.deepEqual(sup.pids(), []);
  assert.throws(() => process.kill(pid, 0));
  const signals = readFileSync(path.join(path.dirname(sup.configFile), "fake-signals"), "utf8").split("\n").filter(Boolean);
  assert.ok(signals.at(-1).startsWith("SIGTERM"), signals.join("\n"));
});

test("two supervisors of one gateway: one takes the canary, the other follows only after it", { skip }, async (t) => {
  // The first gateway takes 15 s to end, so the canary's swap lasts while the second supervisor starts and asks.
  const gateway = await served(t, ["edge-1", "edge-2"], { exitAfterMs: 15_000, mode: "ready" });
  const first = supervise(t, gateway, gateway.tokens["edge-1"]);
  await waitFor(async () => (await gateway.supervisor("edge-1"))?.report?.running === gateway.v1, `edge-1 running v1\n${first.output()}`);

  let both = false;
  let sampling = true;
  const sampler = (async () => {
    while (sampling) {
      const rows = await core.listAppsGatewaySupervisors(gateway.id);
      if (rows.filter((row) => row.report?.applying).length > 1) both = true;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  })();
  t.after(() => {
    sampling = false;
    return sampler;
  });

  const draft = await gateway.publish({ mode: "ready", tag: "two" });
  const v2 = core.appsGatewayDocumentHash(draft.document);
  await waitFor(async () => (await gateway.supervisor("edge-1"))?.report?.applying === v2, "edge-1 applying v2");
  // On one machine the second must not run its gateway on the first one's port. With no binary its starts are refused, and
  // tried again at each poll, without ever taking the port while the first one swaps. It still asks and takes its turn.
  const second = supervise(t, gateway, gateway.tokens["edge-2"], {
    claude: path.join(testTempRoot, "no-such-claude"),
    env: { PATH: `${path.dirname(process.execPath)}:/usr/bin:/bin` }
  });
  await waitFor(async () => (await gateway.supervisor("edge-2"))?.seenAt, `edge-2 asking\n${second.output()}`);
  const held = await core.readAppsGatewayTurn(gateway.id);
  assert.equal(held?.supervisor, "edge-1", "edge-2 asked while edge-1 held the canary");
  assert.equal(held?.kind, "canary");

  await waitFor(async () => (await gateway.version(draft.number))?.state === "active", `version ${draft.number} active\n${first.output()}`);
  const settled = async () => {
    const events = (await core.readAppsGatewayEvents(gateway.id, 50)).reverse();
    const since = events.findIndex((event) => event.action === "publish" && event.version === draft.number);
    const turns = events.slice(since).filter((event) => event.action === "claim" || event.action === "verdict");
    return turns.length >= 4 && turns;
  };
  const turns = await waitFor(settled, `edge-2's follow turn settled\n${second.output()}`);
  assert.deepEqual(turns.slice(0, 4).map(({ action, actor, detail }) => [action, actor.name, JSON.parse(detail ?? "{}").turn]), [
    ["claim", "edge-1", "canary"],
    ["verdict", "edge-1", "canary"],
    ["claim", "edge-2", "follow"],
    ["verdict", "edge-2", "follow"]
  ]);
  sampling = false;
  await sampler;
  // edge-2 never starts a gateway here, so this cannot fail. The rule that two never apply at once is pinned on the server
  // side, in claude-apps-gateway-supervisors.test.mjs.
  assert.equal(both, false, "edge-2, which starts no gateway, never reported applying beside edge-1");
});

test("a supervisor with another one's token and a state folder of its own is refused, logs the 409 once, starts no gateway and goes on polling", { skip }, async (t) => {
  const gateway = await served(t);
  const first = supervise(t, gateway, gateway.tokens["edge-1"]);
  await waitFor(async () => (await gateway.supervisor("edge-1"))?.report?.running === gateway.v1, `edge-1 running v1\n${first.output()}`);

  const second = supervise(t, gateway, gateway.tokens["edge-1"]);
  const refusedAt = await waitFor(async () => (await gateway.supervisor("edge-1"))?.refusedInstanceAt, `a refused instance\n${second.output()}`);
  await waitFor(async () => {
    const now = (await gateway.supervisor("edge-1"))?.refusedInstanceAt;
    return now !== undefined && now !== refusedAt;
  }, "a later refused poll");
  const said = second.output().split("\n").filter((line) => line.includes("Another supervisor is using this token."));
  assert.equal(said.length, 1, second.output());
  assert.match(said[0], /409/);
  assert.equal(existsSync(second.configFile), false);
  assert.deepEqual(second.pids(), []);
  assert.equal(second.child.exitCode, null);
});

const within = (promise, ms, what) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error(`timed out waiting for ${what}`)), ms))]);

test("a second supervisor on the same state folder exits 2 and names why, and the first one's gateway is left as it is", { skip }, async (t) => {
  const gateway = await served(t);
  const first = supervise(t, gateway, gateway.tokens["edge-1"]);
  await waitFor(async () => (await gateway.supervisor("edge-1"))?.report?.running === gateway.v1, `edge-1 running v1\n${first.output()}`);
  const [pid] = first.pids();

  const twin = supervise(t, gateway, gateway.tokens["edge-1"], { stateDir: first.stateDir });
  assert.deepEqual(await within(twin.exited, 20_000, `the twin's exit\n${twin.output()}`), { code: 2, signal: null }, twin.output());
  assert.match(twin.output(), /state folder/);
  assert.deepEqual(first.pids(), [pid]);
  assert.equal(first.child.exitCode, null);
  assert.equal(existsSync(path.join(path.dirname(first.configFile), "fake-signals")), false, "nothing was stopped");
});

test("a supervisor given another gateway's token on a state folder whose gateway still serves exits 2 at its first poll and leaves that gateway serving", { skip }, async (t) => {
  const gateway = await served(t);
  const first = supervise(t, gateway, gateway.tokens["edge-1"]);
  await waitFor(async () => (await gateway.supervisor("edge-1"))?.report?.running === gateway.v1, `edge-1 running v1\n${first.output()}`);
  const [pid] = first.pids();
  // A supervisor killed outright leaves its gateway serving with no supervisor.
  first.child.kill("SIGKILL");
  await first.exited;
  assert.deepEqual(first.pids(), [pid]);

  const other = await served(t);
  const wrong = supervise(t, other, other.tokens["edge-1"], { stateDir: first.stateDir });
  assert.deepEqual(await within(wrong.exited, 20_000, `the wrong supervisor's exit\n${wrong.output()}`), { code: 2, signal: null }, wrong.output());
  assert.ok(wrong.output().includes(`This state folder holds the gateway ${gateway.id}, and this token is for the gateway ${other.id}.`), wrong.output());
  assert.deepEqual(first.pids(), [pid]);
  assert.equal(existsSync(path.join(path.dirname(first.configFile), "fake-signals")), false, "the serving gateway got no signal");
  assert.equal((await fetch(`http://127.0.0.1:${gateway.port}/readyz`)).status, 200);
});

test("SIGINT stops a supervisor with its gateway's drain, and a second signal ends it at once", { skip }, async (t) => {
  const gateway = await served(t, ["edge-1"], { exitAfterMs: 5000, mode: "ready" });
  const sup = supervise(t, gateway, gateway.tokens["edge-1"]);
  await waitFor(async () => (await gateway.supervisor("edge-1"))?.report?.running === gateway.v1, `edge-1 running v1\n${sup.output()}`);

  sup.child.kill("SIGINT");
  await waitFor(() => existsSync(path.join(path.dirname(sup.configFile), "fake-signals")), "the gateway's drain");
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.equal(sup.child.exitCode, null, "the drain runs");
  assert.equal(sup.child.signalCode, null, "the drain runs");
  sup.child.kill("SIGTERM");
  assert.deepEqual(await within(sup.exited, 2000, "an exit at once"), { code: null, signal: "SIGTERM" });
});

// The built entry's environment as it exits, once `polled` sees it poll and it is told to stop.
async function dumpedEnv(t, llmrUrl, polled, { args = [], env = {} } = {}) {
  const { home } = plantedHome();
  const stateDir = mkdtempSync(path.join(testTempRoot, "supervisor-state-"));
  const dump = path.join(stateDir, "..", `env-${randomUUID()}.json`);
  const hook = path.join(testTempRoot, `dump-env-${randomUUID()}.mjs`);
  writeFileSync(hook, `import { writeFileSync } from "node:fs";\nprocess.on("exit", () => writeFileSync(${JSON.stringify(dump)}, JSON.stringify(process.env)));\n`);
  const child = spawn(process.execPath, ["--import", pathToFileURL(hook).href, entry, "--llmr-url", llmrUrl, "--state-dir", stateDir, ...args], {
    env: childEnv(home, env),
    stdio: ["ignore", "pipe", "pipe"]
  });
  t.after(() => child.kill("SIGKILL"));
  const exited = new Promise((resolve) => child.once("exit", (code) => resolve(code)));
  let output = "";
  child.stdout.on("data", (chunk) => {
    output += chunk;
  });
  child.stderr.on("data", (chunk) => {
    output += chunk;
  });
  await waitFor(() => polled(output), `a poll\n${output}`);
  child.kill("SIGTERM");
  assert.equal(await exited, 0, output);
  return { env: JSON.parse(readFileSync(dump, "utf8")), output, stateDir };
}

test("the entry deletes the token from its environment and points the store's three folders at the state folder", { skip }, async (t) => {
  const port = await reserveLoopbackPort();
  const { env, stateDir } = await dumpedEnv(t, `http://127.0.0.1:${port}`, (output) => output.includes("cannot be reached"), { env: { LLMR_SUPERVISOR_TOKEN: "llmr-sup-env-test" } });
  assert.equal(env.LLMR_SUPERVISOR_TOKEN, undefined);
  for (const name of ["LLMR_INTERNAL_APP_DATA_DIR", "LLMR_INTERNAL_HOME_DIR", "LLMR_INTERNAL_USER_DATA_DIR"]) assert.equal(env[name], stateDir, name);
});

// A server that refuses every poll, and keeps each poll's time and Authorization header.
async function refusingLlmr(t) {
  const seen = [];
  const server = createServer((request, response) => {
    seen.push({ at: Date.now(), authorization: request.headers.authorization });
    request.resume();
    response.writeHead(401, { "content-type": "application/json" });
    response.end(JSON.stringify({ error: "no" }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return { seen, url: `http://127.0.0.1:${server.address().port}` };
}

test("a token file wins over LLMR_SUPERVISOR_TOKEN, its contents trimmed, and neither variable nor token reaches the environment or the output", { skip }, async (t) => {
  const llmr = await refusingLlmr(t);
  const tokenFile = path.join(mkdtempSync(path.join(testTempRoot, "supervisor-token-")), "token");
  writeFileSync(tokenFile, "  llmr-sup-from-file\n");
  for (const [flag, env] of [
    [["--token-file", tokenFile], {}],
    [[`--token-file=${tokenFile}`], {}],
    [[], { LLMR_SUPERVISOR_TOKEN_FILE: tokenFile }]
  ]) {
    const before = llmr.seen.length;
    const { env: dumped, output } = await dumpedEnv(t, llmr.url, () => llmr.seen.length > before, { args: flag, env: { LLMR_SUPERVISOR_TOKEN: "llmr-sup-from-variable", ...env } });
    assert.equal(llmr.seen[before].authorization, "Bearer llmr-sup-from-file", JSON.stringify(flag));
    assert.equal(dumped.LLMR_SUPERVISOR_TOKEN, undefined);
    assert.equal(dumped.LLMR_SUPERVISOR_TOKEN_FILE, undefined);
    assert.ok(!output.includes("llmr-sup-from"), output);
  }
});

test("a token file that cannot be read or is empty exits 2 and names its path, never its contents", () => {
  const folder = mkdtempSync(path.join(testTempRoot, "supervisor-token-"));
  const stateDir = mkdtempSync(path.join(testTempRoot, "supervisor-state-"));
  const empty = path.join(folder, "empty");
  writeFileSync(empty, " \n\t\n");
  for (const [file, said] of [[path.join(folder, "missing"), /cannot be read/], [folder, /cannot be read/], [empty, /is empty/]]) {
    for (const [flag, env] of [[["--token-file", file], {}], [[], { LLMR_SUPERVISOR_TOKEN_FILE: file }]]) {
      const result = run(["--llmr-url", "http://127.0.0.1:9", "--state-dir", stateDir, ...flag], { ...env, LLMR_SUPERVISOR_TOKEN: "llmr-sup-from-variable" });
      assert.equal(result.status, 2, `${file}: ${result.stderr}`);
      assert.ok(result.stderr.includes(file), result.stderr);
      assert.match(result.stderr, said);
      assert.ok(!`${result.stdout}${result.stderr}`.includes("llmr-sup-from-variable"), result.stderr);
    }
  }
  const noValue = run(["--llmr-url", "http://127.0.0.1:9", "--state-dir", stateDir, "--token-file"], {});
  assert.equal(noValue.status, 2, noValue.stderr);
  assert.match(noValue.stderr, /Missing value for --token-file/);
});

test("a relative --claude is kept as an absolute path, and a later --claude that differs from the record is named in a warning", { skip }, async (t) => {
  const gateway = await served(t);
  const first = supervise(t, gateway, gateway.tokens["edge-1"], { claude: `./${path.basename(fakeBinary)}`, cwd: path.dirname(fakeBinary) });
  await waitFor(async () => (await gateway.supervisor("edge-1"))?.report?.running === gateway.v1, `edge-1 running v1\n${first.output()}`);
  first.child.kill("SIGTERM");
  assert.deepEqual(await first.exited, { code: 0, signal: null }, first.output());

  // From another folder, with no claude on PATH: only the record's absolute path starts the gateway.
  const other = path.join(testTempRoot, "no-such-claude");
  const again = supervise(t, gateway, gateway.tokens["edge-1"], { claude: other, env: { PATH: `${path.dirname(process.execPath)}:/usr/bin:/bin` }, stateDir: first.stateDir });
  await waitFor(() => fetch(`http://127.0.0.1:${gateway.port}/readyz`).then((response) => response.ok, () => false), `the gateway ready\n${again.output()}`);
  const warning = again.output().split("\n").find((line) => line.includes(other));
  assert.ok(warning?.includes(fakeBinary), again.output());
});

test("a bare --claude name is looked up on PATH, not taken as a file in the working folder", { skip }, async (t) => {
  const gateway = await served(t);
  const cwd = mkdtempSync(path.join(testTempRoot, "supervisor-cwd-"));
  // An executable claude in the working folder that is not the gateway.
  writeFileSync(path.join(cwd, "claude"), "#!/bin/sh\nexit 1\n");
  chmodSync(path.join(cwd, "claude"), 0o755);
  const sup = supervise(t, gateway, gateway.tokens["edge-1"], {
    claude: "claude",
    cwd,
    env: { PATH: `${path.dirname(fakeBinary)}:${path.dirname(process.execPath)}:/usr/bin:/bin` }
  });
  await waitFor(async () => (await gateway.supervisor("edge-1"))?.report?.running === gateway.v1, `edge-1 running v1\n${sup.output()}`);
  const database = new DatabaseSync(path.join(sup.stateDir, ".llm-router", "config.sqlite"), { readOnly: true });
  t.after(() => database.close());
  const { value_json: config } = database.prepare("SELECT value_json FROM app_config WHERE key = 'default'").get();
  const [record] = JSON.parse(config).appsGateways;
  assert.equal(record.binaryPath, fakeBinary, "the absolute path found on PATH");
});

test("with no flags the entry reads its address, state folder and binary from the environment", { skip }, async (t) => {
  const gateway = await served(t);
  const stateDir = mkdtempSync(path.join(testTempRoot, "supervisor-state-"));
  const sup = supervise(t, gateway, gateway.tokens["edge-1"], {
    args: [],
    env: { LLMR_SUPERVISOR_CLAUDE: fakeBinary, LLMR_SUPERVISOR_STATE_DIR: stateDir, LLMR_SUPERVISOR_URL: gateway.url },
    stateDir
  });
  await waitFor(async () => (await gateway.supervisor("edge-1"))?.report?.running === gateway.v1, `edge-1 running v1\n${sup.output()}`);
  assert.ok(existsSync(path.join(stateDir, ".llm-router", "config.sqlite")), "the store is in that state folder");
  assert.equal(sup.pids().length, 1);
});

test("the test poll interval has a floor of 50 ms and a value that is not a number is ignored", { skip }, async (t) => {
  for (const [value, most] of [["1", 25], ["-5", 25], ["abc", 1]]) {
    const { seen, url } = await refusingLlmr(t);
    const sup = supervise(t, { id: randomUUID(), url }, "llmr-sup-floor", { env: { LLMR_TEST_SUPERVISOR_POLL_MS: value } });
    await waitFor(() => seen.length > 0, "a first poll");
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const polls = seen.filter(({ at }) => at - seen[0].at <= 1000).length;
    sup.child.kill("SIGTERM");
    assert.deepEqual(await sup.exited, { code: 0, signal: null }, sup.output());
    assert.ok(polls <= most, `${value}: ${polls} polls in a second`);
  }
});

test("a state folder that is the home is refused with exit 2, and the home's LLM Router is untouched", () => {
  const { files, home } = plantedHome();
  for (const stateDir of [home, `${home}/.`, `${home}/`]) {
    const result = run(["--llmr-url", "http://127.0.0.1:9", "--state-dir", stateDir], { LLMR_SUPERVISOR_TOKEN: "llmr-sup-x" }, home);
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, /home/);
    assert.ok(result.stderr.includes(path.join(home, "apps-gateway-supervisor")), result.stderr);
  }
  for (const [file, text] of Object.entries(files)) assert.equal(readFileSync(file, "utf8"), text, file);
});

test("a state folder that is a link to the home is refused with exit 2, and the home's LLM Router is untouched", { skip }, () => {
  const { files, home } = plantedHome();
  const link = path.join(mkdtempSync(path.join(testTempRoot, "supervisor-link-")), "state");
  symlinkSync(home, link);
  const result = run(["--llmr-url", "http://127.0.0.1:9", "--state-dir", link], { LLMR_SUPERVISOR_TOKEN: "llmr-sup-x" }, home);
  assert.equal(result.status, 2, result.stderr);
  assert.match(result.stderr, /home/);
  for (const [file, text] of Object.entries(files)) assert.equal(readFileSync(file, "utf8"), text, file);
});
