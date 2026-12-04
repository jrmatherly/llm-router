import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, Server } from "node:net";
import path from "node:path";
import test from "node:test";
import { writeFakeAppsGateway } from "../../support/fake-apps-gateway.mjs";
import { reserveLoopbackPort } from "../../support/loopback-listener.mjs";
import { testTempRoot } from "../../support/test-temp-dir.mjs";

const skip = process.platform === "win32";
// The modules that read the home are imported once it is set, because a bundled file is given a home of its own at load.
const home = mkdtempSync(path.join(testTempRoot, "apps-gateway-trial-"));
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
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/process-identity.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/supervisor.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/trial.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/versions.ts")),
    ...(await import("@llmr/core/config/config.ts")),
    ...(await import("@llmr/core/config/config-repository.ts")),
    ...(await import("@llmr/core/config/constants.ts"))
  };
  assert.ok(path.resolve(core.APP_CONFIG_DB_FILE).startsWith(home), "the config database lives in this file's home");
});

const timings = { adoptedPollMs: 50, backoffBaseMs: 50, pollMs: 20, readinessLimitMs: 10_000, stopLimitMs: 5_000 };
const fakeBinary = skip ? "" : writeFakeAppsGateway(path.join(testTempRoot, `apps-gateway-trial-${randomUUID()}`));

async function waitFor(read, what) {
  for (let i = 0; i < 250; i += 1) {
    const value = await read();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`timed out waiting for ${what}`);
}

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
    upstream: { apiKeyRef: refs[3], kind: "anthropic" }
  };
  await core.writeAppsGatewayVersion(id, document);
  const trialConfig = path.join(gateway.stateDir, "trial", "gateway.yaml");
  t.after(() => {
    for (const file of [trialConfig, path.join(gateway.stateDir, "gateway.yaml")]) {
      for (const { pid } of core.findGatewayProcesses(file)) {
        try {
          process.kill(pid, "SIGKILL");
        } catch {}
      }
    }
  });
  return { document, gateway, port, trialConfig };
}

async function secretsOf(gateway, document) {
  const { envNames } = core.renderAppsGatewayConfig(document, {});
  return (await core.readAppsGatewaySecrets(gateway, envNames)).values;
}

function trial(gateway, document, secrets, overrides = {}) {
  return core.trialAppsGateway(gateway, { document }, secrets, { timings: { ...timings, ...overrides } });
}

const withFake = (document, fake) => ({ ...document, extra: { fake } });

test("a trial starts the version on another port in a folder of its own, is ready, and leaves no process", { skip }, async (t) => {
  const { document, gateway, port, trialConfig } = await ownedGateway(t);
  const secrets = await secretsOf(gateway, document);

  assert.deepEqual(await trial(gateway, withFake(document, { mode: "ready" }), secrets), { ok: true });

  const yaml = readFileSync(trialConfig, "utf8");
  const trialPort = Number(/^ {2}port: (\d+)$/m.exec(yaml)[1]);
  assert.notEqual(trialPort, port);
  assert.match(yaml, new RegExp(`public_url: .*:${port}`));
  const lines = readFileSync(path.join(gateway.stateDir, "trial", "gateway.log"), "utf8");
  assert.match(lines, new RegExp(`"msg":"listening","port":${trialPort}`));
  assert.deepEqual(core.findGatewayProcesses(trialConfig), []);
  assert.equal(readFileSync(path.join(gateway.stateDir, "trial", "fake-signals"), "utf8"), "SIGTERM 25000\n");
  for (const dir of ["home", "claude"]) assert.ok(existsSync(path.join(gateway.stateDir, "trial", dir)));
  assert.equal(existsSync(path.join(gateway.stateDir, "gateway.log")), false);
});

test("a trial that exits answers its lines with the secrets hidden, beside a live gateway whose log and snapshot it leaves alone", { skip }, async (t) => {
  const { document, gateway, trialConfig } = await ownedGateway(t);
  const supervisor = core.createAppsGatewaySupervisor(gateway, { timings });
  t.after(() => supervisor.stop());
  await supervisor.start();
  const before = await supervisor.snapshot();
  const liveLog = path.join(gateway.stateDir, "gateway.log");
  const liveLines = readFileSync(liveLog, "utf8");
  const secrets = await secretsOf(gateway, document);

  const result = await trial(gateway, withFake(document, { mode: "exit" }), secrets);

  assert.equal(result.ok, false);
  assert.equal(result.lines.at(-1), "The gateway exited with code 1.");
  assert.ok(result.lines.some((line) => line.includes("cannot start with APPS_GATEWAY_JWT_SECRET_1=[hidden]")), result.lines.join("\n"));
  assert.ok(result.lines.every((line) => !line.includes("value-of-")));
  assert.deepEqual(core.findGatewayProcesses(trialConfig), []);
  assert.ok(!readFileSync(liveLog, "utf8").slice(liveLines.length).includes("cannot start"));
  assert.deepEqual(await supervisor.snapshot(), before);
});

test("a trial that is never ready fails at the readiness limit and is ended", { skip }, async (t) => {
  const { document, gateway, trialConfig } = await ownedGateway(t);

  const result = await trial(gateway, withFake(document, { mode: "never-ready" }), await secretsOf(gateway, document), { readinessLimitMs: 500 });

  assert.equal(result.ok, false);
  assert.equal(result.lines.at(-1), "The gateway did not answer /readyz within 500 ms.");
  assert.deepEqual(core.findGatewayProcesses(trialConfig), []);
  assert.equal(readFileSync(path.join(gateway.stateDir, "trial", "fake-signals"), "utf8"), "SIGTERM 25000\n");
});

test("a trial whose process is gone when the last answer arrives fails", { skip }, async (t) => {
  const { document, gateway, trialConfig } = await ownedGateway(t);

  const result = await trial(gateway, withFake(document, { mode: "exit-after-ready" }), await secretsOf(gateway, document));

  assert.equal(result.ok, false);
  assert.equal(result.lines.at(-1), "The gateway exited with code 3.");
  assert.deepEqual(core.findGatewayProcesses(trialConfig), []);
});

test("a trial whose process stops being the gateway once it answered fails, and that process is killed though the cleanup cannot find it", { skip }, async (t) => {
  const { document, gateway, trialConfig } = await ownedGateway(t);

  const result = await trial(gateway, withFake(document, { mode: "sleep-after-ready" }), await secretsOf(gateway, document));

  assert.deepEqual([result.ok, result.lines.at(-1)], [false, "The process that answered is not the one the trial started."]);
  const pid = Number(readFileSync(path.join(path.dirname(trialConfig), "fake-pid"), "utf8"));
  t.after(() => {
    try {
      process.kill(pid, "SIGKILL");
    } catch {}
  });
  await waitFor(() => core.readProcessIdentity(pid) === undefined, "the sleep it became to be gone");
});

test("a trial's failure reason has the secrets hidden", { skip }, async (t) => {
  const { document, gateway } = await ownedGateway(t);
  // A value the reason holds shows that the reason, and not only the log, passes through the hiding.
  const secrets = { ...(await secretsOf(gateway, document)), APPS_GATEWAY_UNUSED: "exited with code" };

  const result = await trial(gateway, withFake(document, { mode: "exit" }), secrets);

  assert.equal(result.lines.at(-1), "The gateway [hidden] 1.");
});

test("a trial whose port is taken when it is checked fails with that and starts nothing", { skip }, async (t) => {
  const { document, gateway, trialConfig } = await ownedGateway(t);
  const holder = createServer();
  await new Promise((resolve) => holder.listen(0, "127.0.0.1", resolve));
  t.after(() => holder.close());
  const taken = holder.address().port;
  // The port picked is handed to the held one, as when another process binds it between the pick and the check.
  const { address } = Server.prototype;
  Server.prototype.address = function () {
    Server.prototype.address = address;
    return { ...address.call(this), port: taken };
  };
  t.after(() => {
    Server.prototype.address = address;
  });

  const result = await trial(gateway, withFake(document, { mode: "ready" }), await secretsOf(gateway, document));

  assert.deepEqual(result, { lines: [`The port ${taken} is in use by another process.`], ok: false });
  assert.equal(existsSync(path.join(path.dirname(trialConfig), "gateway.log")), false);
});

test("a trial empties its folder and ends a process left on its config file before it starts", { skip }, async (t) => {
  const { document, gateway, trialConfig } = await ownedGateway(t);
  const trialDir = path.dirname(trialConfig);
  const files = core.appsGatewayFiles(trialDir);
  mkdirSync(trialDir, { recursive: true });
  writeFileSync(trialConfig, core.renderAppsGatewayConfig(document, { port: await reserveLoopbackPort() }).yaml);
  writeFileSync(path.join(trialDir, "left-behind"), "");
  const child = core.spawnAppsGateway(fakeBinary, files, core.appsGatewayEnv(files, {}, process.env, { loopback: false }));
  child.unref();
  const left = await waitFor(() => core.findGatewayProcesses(trialConfig)[0], "the left trial's command line");

  assert.deepEqual(await trial(gateway, document, await secretsOf(gateway, document)), { ok: true });

  assert.equal(core.isSameProcess(left.pid, left.start), false);
  assert.equal(existsSync(path.join(trialDir, "left-behind")), false);
  assert.deepEqual(core.findGatewayProcesses(trialConfig), []);
});

test("a free loopback port is one nothing listens on", { skip }, async () => {
  const port = await core.freeLoopbackPort();
  assert.ok(Number.isInteger(port) && port > 0);
  assert.equal(await core.portAccepts("127.0.0.1", port), false);
});
