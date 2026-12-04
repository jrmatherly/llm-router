import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import test from "node:test";
import { writeFakeAppsGateway } from "../../support/fake-apps-gateway.mjs";
import { reserveLoopbackPort } from "../../support/loopback-listener.mjs";

// Every module that reads the home is imported dynamically: a bundled file is given a home of its own when it loads,
// and a contender must set the shared one first.
const contender = process.env.LLMR_TEST_APPS_GATEWAY_CONTENDER;
const homeNames = ["HOME", "USERPROFILE", "LLMR_INTERNAL_HOME_DIR", "LLMR_INTERNAL_APP_DATA_DIR", "LLMR_INTERNAL_USER_DATA_DIR"];
const timings = { adoptedPollMs: 50, backoffBaseMs: 50, pollMs: 20, readinessLimitMs: 10_000, stopLimitMs: 5_000 };

// A contender reads one command per line on stdin and answers each with one JSON line on stdout.
async function contend({ gateway, home }) {
  Object.assign(process.env, home);
  const { APP_CONFIG_DB_FILE } = await import("@llmr/core/config/constants.ts");
  const { createAppsGatewaySupervisor } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/supervisor.ts");
  const supervisor = createAppsGatewaySupervisor(gateway, { timings });
  const answer = async (value) => console.log(JSON.stringify({ ...value, snapshot: await supervisor.snapshot() }));
  await answer({ db: APP_CONFIG_DB_FILE });
  for await (const line of createInterface({ input: process.stdin })) {
    const [command, at] = line.split(" ");
    if (command === "start") {
      while (Date.now() < Number(at)) {
        // Spin, so both contenders start in the same millisecond.
      }
      await supervisor.start();
    } else if (command === "stop") {
      await supervisor.stop();
    }
    await answer({ command });
  }
}

if (contender) {
  contend(JSON.parse(contender)).then(
    () => process.exit(0),
    (error) => {
      console.error(error);
      process.exit(1);
    }
  );
} else {
  test("two LLM Routers started at one instant on one home run one gateway, and once the winner dies the loser reads it running and unwatched and adopts it", { skip: process.platform === "win32" }, async (t) => {
    const { appsGatewayStateDir, loadAppConfig } = await import("@llmr/core/config/config.ts");
    const { APP_CONFIG_DB_FILE } = await import("@llmr/core/config/constants.ts");
    const { replacePersistedSecret } = await import("@llmr/core/config/config-repository.ts");
    const { appsGatewaySecretRef, readAppsGatewayEvents, writeAppsGatewayVersion } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/versions.ts");
    const { readAppsGatewayOwner } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/ownership.ts");
    const { findGatewayProcesses } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/process-identity.ts");

    // The config database exists before the race, so the contenders race over the ownership row, not its first open.
    await loadAppConfig();
    const id = randomUUID();
    const port = await reserveLoopbackPort();
    const gateway = {
      binaryPath: writeFakeAppsGateway(path.join(process.env.HOME, `fake-claude-${id}`)),
      id,
      mode: "owned",
      name: "Test",
      stateDir: appsGatewayStateDir(id),
      url: `http://127.0.0.1:${port}`
    };
    const refs = ["oidc-client-secret", "jwt-secret", "postgres-url", "upstream-api-key"].map((name) => appsGatewaySecretRef(id, name));
    for (const ref of refs) await replacePersistedSecret(ref, `value-of-${ref}`);
    await writeAppsGatewayVersion(id, {
      adminGroups: ["admins"],
      autoIncludeBuiltinModels: true,
      drainSeconds: 25,
      extra: {},
      listen: { host: "127.0.0.1", port },
      oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr", clientSecretRef: refs[0], issuer: "https://idp.example.com" },
      session: { jwtSecretRefs: [refs[1]], ttlHours: 8 },
      store: { postgresUrlRef: refs[2] },
      upstream: { apiKeyRef: refs[3], kind: "anthropic" }
    });
    const configFile = path.join(gateway.stateDir, "gateway.yaml");
    const home = Object.fromEntries(homeNames.map((name) => [name, process.env[name]]));
    const env = { ...process.env, LLMR_TEST_APPS_GATEWAY_CONTENDER: JSON.stringify({ gateway, home }) };
    delete env.NODE_TEST_CONTEXT;

    const contenders = [0, 1].map(() => {
      const child = spawn(process.execPath, [process.argv[1]], { env, stdio: ["pipe", "pipe", "inherit"] });
      const exited = new Promise((resolve) => child.once("exit", resolve));
      const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
      const next = async () => {
        const { done, value } = await lines.next();
        if (done) throw new Error(`contender ${child.pid} exited before it answered`);
        return JSON.parse(value);
      };
      const send = (line) => {
        child.stdin.write(`${line}\n`);
        return next();
      };
      return { child, exited, next, send };
    });
    t.after(() => {
      for (const { child } of contenders) if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
      for (const { pid } of findGatewayProcesses(configFile)) {
        try {
          process.kill(-pid, "SIGKILL");
        } catch {}
      }
    });

    const loaded = await Promise.all(contenders.map(({ next }) => next()));
    assert.deepEqual(loaded.map(({ db }) => db), [APP_CONFIG_DB_FILE, APP_CONFIG_DB_FILE]);

    const startAt = Date.now() + 300;
    const started = await Promise.all(contenders.map(({ send }) => send(`start ${startAt}`)));
    const states = started.map(({ snapshot }) => snapshot.state);
    assert.deepEqual([...states].sort(), ["owned-elsewhere", "running"], `states ${states}`);
    const winner = contenders[states.indexOf("running")];
    const loser = contenders[states.indexOf("owned-elsewhere")];
    const gatewayPid = started[states.indexOf("running")].snapshot.pid;
    assert.equal(started[states.indexOf("owned-elsewhere")].snapshot.ownerPid, winner.child.pid);
    assert.deepEqual(findGatewayProcesses(configFile).map(({ pid }) => pid), [gatewayPid]);
    const launches = () => readFileSync(path.join(gateway.stateDir, "gateway.log"), "utf8").split("\n").filter((line) => line.includes('"msg":"started"'));
    assert.equal(launches().length, 1);

    assert.equal((await loser.send("stop")).snapshot.state, "owned-elsewhere");
    assert.deepEqual(findGatewayProcesses(configFile).map(({ pid }) => pid), [gatewayPid]);
    assert.equal((await readAppsGatewayOwner(id)).ownerPid, winner.child.pid);

    winner.child.kill("SIGKILL");
    await winner.exited;
    const unwatched = (await loser.send("snapshot")).snapshot;
    assert.deepEqual({ ...unwatched, since: 0 }, { pid: gatewayPid, restarts: 0, since: 0, state: "running", unwatched: true });
    assert.deepEqual(findGatewayProcesses(configFile).map(({ pid }) => pid), [gatewayPid]);

    const adopted = (await loser.send("start 0")).snapshot;
    assert.equal(adopted.state, "running");
    assert.equal(adopted.pid, gatewayPid);
    assert.equal(launches().length, 1);
    assert.equal((await readAppsGatewayOwner(id)).ownerPid, loser.child.pid);
    assert.equal((await readAppsGatewayEvents(id, 1))[0].action, "adopt");

    assert.equal((await loser.send("stop")).snapshot.state, "stopped");
    assert.deepEqual(findGatewayProcesses(configFile), []);
    loser.child.stdin.end();
    assert.equal(await loser.exited, 0);
  });
}
