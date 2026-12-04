import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import test from "node:test";
import { writeFakeAppsGateway } from "../../support/fake-apps-gateway.mjs";
import { reserveLoopbackPort } from "../../support/loopback-listener.mjs";
import { testTempRoot } from "../../support/test-temp-dir.mjs";

// This file started again as a child is a second LLM Router on the same home: its own tests are skipped.
const child = process.env.LLMR_TEST_CREATE_CHILD;
const skip = process.platform === "win32" || child !== undefined;
// The modules that read the home are imported once it is set, because a bundled file is given a home of its own at load.
const home = process.env.LLMR_TEST_CREATE_HOME ?? mkdtempSync(path.join(testTempRoot, "apps-gateway-create-"));
Object.assign(process.env, {
  HOME: home,
  LLMR_INTERNAL_APP_DATA_DIR: path.join(home, "app-data"),
  LLMR_INTERNAL_HOME_DIR: home,
  LLMR_INTERNAL_USER_DATA_DIR: path.join(home, "user-data"),
  USERPROFILE: home
});
let core;
let database;

test.before(async () => {
  core = {
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/create.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/process-identity.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/registry.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/versions.ts")),
    ...(await import("@llmr/core/config/config.ts")),
    ...(await import("@llmr/core/config/config-repository.ts")),
    ...(await import("@llmr/core/config/constants.ts")),
    ...(await import("@llmr/core/storage/sqlite-native.ts"))
  };
  assert.ok(path.resolve(core.APP_CONFIG_DB_FILE).startsWith(home), "the config database lives in this file's home");
  await core.loadAppConfig();
  database = core.createBetterSqliteDatabase(core.APP_CONFIG_DB_FILE);
});
test.after(() => database?.close());

const fakeBinary = process.env.LLMR_TEST_CREATE_FAKE ?? (skip ? "" : writeFakeAppsGateway(path.join(testTempRoot, `apps-gateway-create-${randomUUID()}`)));

async function draft(fields = {}) {
  return {
    adminGroups: ["admins"],
    binaryPath: fakeBinary,
    clientId: "llmr",
    clientSecret: `client-secret-${randomUUID()}`,
    issuer: "https://idp.example.com",
    name: "Team gateway",
    port: await reserveLoopbackPort(),
    postgresUrl: `postgres://gateway:pg-password-${randomUUID()}@127.0.0.1:5432/gateway`,
    upstream: { kind: "llmr" },
    ...fields
  };
}

// Every row a create may write, so a test can show that a failed one left the store as it was.
function storeRows() {
  return {
    apiKeys: database.prepare("SELECT id FROM api_keys ORDER BY id").all(),
    config: database.prepare("SELECT value_json FROM app_config WHERE key = 'default'").get()?.value_json,
    events: database.prepare("SELECT id FROM apps_gateway_events ORDER BY id").all(),
    secrets: database.prepare("SELECT ref FROM secrets ORDER BY ref").all(),
    versions: database.prepare("SELECT gateway_id FROM apps_gateway_versions ORDER BY gateway_id").all()
  };
}

function listedIds() {
  return (JSON.parse(storeRows().config ?? "{}").appsGateways ?? []).map(({ id }) => id);
}

// As a child: "crash:<step>" creates and ends the process right after that write, so no undo runs. "start-and-remove:<id>"
// and "remove:<id>" are a fresh LLM Router: its boot start, a start asked for and the Process section's read, then its Remove.
async function runChild([act, arg]) {
  const imported = {
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/create.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/process-identity.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/registry.ts")),
    ...(await import("@llmr/core/config/config.ts"))
  };
  if (act === "crash") {
    await imported.createOwnedAppsGateway(await draft({ port: Number(process.env.LLMR_TEST_CREATE_PORT) }), {
      fail: (step) => {
        if (step === arg) process.exit(0);
      }
    });
    process.exit(3);
  }
  const gateway = (await imported.loadAppConfig()).appsGateways.find((item) => item.id === arg);
  const report = { listed: gateway !== undefined };
  if (act === "start-and-remove") {
    await imported.startOwnedAppsGateways([gateway]);
    report.started = await imported.superviseAppsGateway(gateway.id);
    report.view = await imported.readAppsGatewayProcess({ gatewayId: gateway.id });
    report.processes = imported.findGatewayProcesses(path.join(gateway.stateDir, "gateway.yaml")).length;
  }
  await imported.deleteOwnedAppsGateway(gateway.id);
  console.log(`child report ${JSON.stringify(report)}`);
  process.exit(0);
}
if (child) {
  runChild(child.split(":")).catch((error) => {
    console.error(error);
    process.exit(4);
  });
}

function startChild(mode, env = {}) {
  return new Promise((resolve) => {
    const started = spawn(process.execPath, [process.argv[1]], {
      env: { ...process.env, LLMR_TEST_CREATE_CHILD: mode, LLMR_TEST_CREATE_FAKE: fakeBinary, LLMR_TEST_CREATE_HOME: home, ...env },
      stdio: ["ignore", "pipe", "inherit"]
    });
    let stdout = "";
    started.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    started.on("exit", (code) => resolve({ code, stdout }));
  });
}

// The gateways created here are stopped, their processes killed and their records removed.
function cleanUp(t) {
  t.after(async () => {
    await core.stopOwnedAppsGateways({ desktop: true });
    core.markAppsGatewayHostRunning();
    for (const gateway of (await core.loadAppConfig()).appsGateways) {
      if (gateway.mode === "owned") {
        for (const { pid } of core.findGatewayProcesses(path.join(gateway.stateDir, "gateway.yaml"))) {
          try {
            process.kill(-pid, "SIGKILL");
          } catch {}
        }
      }
      await core.removeAppsGateway(gateway.id);
    }
  });
}

test("a good draft with this LLM Router as the upstream leaves one record, one version, its secrets and one trusted-forwarder key, and starts the gateway", { skip }, async (t) => {
  cleanUp(t);
  const input = await draft();
  const keysBefore = await core.loadPersistedApiKeys();

  const answer = await core.createOwnedAppsGateway(input);

  const owned = answer.gateways.filter((gateway) => gateway.mode === "owned");
  assert.equal(owned.length, 1);
  const [gateway] = owned;
  assert.equal(gateway.url, `http://127.0.0.1:${input.port}`);
  assert.equal(gateway.name, "Team gateway");
  assert.equal(gateway.binaryPath, fakeBinary);
  assert.equal("activeVersion" in gateway, false);
  const added = answer.apiKeys.filter((key) => !keysBefore.some((before) => before.id === key.id));
  assert.equal(added.length, 1);
  assert.equal(added[0].trustedForwarder, true);
  assert.equal(added[0].name, "Apps gateway Team gateway");
  assert.equal(gateway.forwarderKeyId, added[0].id);
  assert.deepEqual((await core.loadPersistedApiKeys()).find((key) => key.id === added[0].id)?.id, added[0].id);

  const version = await core.readActiveAppsGatewayVersion(gateway.id);
  assert.equal(version.number, 1);
  assert.deepEqual(version.document.listen, { host: "127.0.0.1", port: input.port });
  assert.deepEqual(version.document.upstream, { kind: "llmr" });
  assert.equal(await core.loadPersistedSecret(version.document.oidc.clientSecretRef), input.clientSecret);
  assert.equal(await core.loadPersistedSecret(version.document.store.postgresUrlRef), input.postgresUrl);
  assert.match(await core.loadPersistedSecret(version.document.session.jwtSecretRefs[0]), /^.{32,}$/);
  const { adminGroups, autoIncludeBuiltinModels, drainSeconds, extra, oidc, session } = version.document;
  assert.deepEqual({ adminGroups, autoIncludeBuiltinModels, drainSeconds, extra }, { adminGroups: input.adminGroups, autoIncludeBuiltinModels: true, drainSeconds: 25, extra: {} });
  assert.deepEqual([oidc.allowedEmailDomains, oidc.allowedGroups, oidc.groupsClaim, session.jwtSecretRefs.length, session.ttlHours], [[], [], undefined, 1, 8]);
  for (const [name, ref] of [["oidc-client-secret", oidc.clientSecretRef], ["jwt-secret", session.jwtSecretRefs[0]], ["postgres-url", version.document.store.postgresUrlRef]]) {
    assert.match(ref, new RegExp(`^apps-gateway-secret:${gateway.id}:${name}-[0-9a-f]{16}$`));
  }
  const secretValues = database.prepare("SELECT value FROM secrets").all().map(({ value }) => value);
  assert.ok(!secretValues.includes(added[0].key), "the forwarding key's value is stored in no secret");

  assert.equal((await core.appsGatewayProcessSnapshot(gateway)).state, "running");
  const actions = (await core.readAppsGatewayEvents(gateway.id, 10)).map((event) => event.action);
  assert.deepEqual(actions, ["start", "create"]);
});

test("a good draft with an Anthropic API key stores the key as a secret and creates no API key", { skip }, async (t) => {
  cleanUp(t);
  const apiKey = `sk-ant-${randomUUID()}`;
  const keysBefore = await core.loadPersistedApiKeys();

  const answer = await core.createOwnedAppsGateway(await draft({ upstream: { apiKey, kind: "anthropic" } }));

  const gateway = answer.gateways.find((item) => item.mode === "owned");
  assert.equal(gateway.forwarderKeyId, undefined);
  assert.deepEqual(answer.apiKeys.map(({ id }) => id).sort(), keysBefore.map(({ id }) => id).sort());
  const version = await core.readActiveAppsGatewayVersion(gateway.id);
  assert.equal(await core.loadPersistedSecret(version.document.upstream.apiKeyRef), apiKey);
});

for (const step of ["secrets", "key", "version", "record"]) {
  test(`a failure after the ${step} write leaves no secret, key, version, event or record`, { skip }, async (t) => {
    cleanUp(t);
    const before = storeRows();
    let failedAt;

    await assert.rejects(core.createOwnedAppsGateway(await draft(), {
      fail: (reached) => {
        if (reached === step) {
          failedAt = reached;
          throw new Error(`planted failure after ${reached}`);
        }
      }
    }), new RegExp(`planted failure after ${step}`));

    assert.equal(failedAt, step);
    assert.deepEqual(storeRows(), before);
  });
}

for (const step of ["record", "secrets", "key", "version"]) {
  test(`a crash right after the ${step} write leaves a listed gateway that a fresh LLM Router's Remove deletes whole`, { skip }, async (t) => {
    cleanUp(t);
    const { events: _eventsBefore, ...before } = storeRows();
    const listedBefore = listedIds();

    const crashed = await startChild(`crash:${step}`, { LLMR_TEST_CREATE_PORT: String(await reserveLoopbackPort()) });

    assert.equal(crashed.code, 0, crashed.stdout);
    const [id] = listedIds().filter((item) => !listedBefore.includes(item));
    assert.ok(id, "the half-made gateway is listed");
    // Until its version is written the gateway is half made. After it, only the create event is missing.
    const halfMade = step !== "version";
    const removed = await startChild(`${halfMade ? "start-and-remove" : "remove"}:${id}`);
    assert.equal(removed.code, 0, removed.stdout);
    const report = JSON.parse(/child report (.*)/.exec(removed.stdout)?.[1] ?? "{}");
    assert.equal(report.listed, true);
    if (halfMade) {
      assert.equal(report.processes, 0, "no gateway process was started");
      assert.equal(report.started.state, "crashed");
      assert.equal(report.view.process.state, "crashed");
      assert.deepEqual(report.view.events.slice(0, 2).map(({ action, outcome }) => [action, outcome]), [
        ["start", "This gateway has no active version."],
        ["start", "This gateway has no active version."]
      ]);
    }
    const { events: _eventsAfter, ...after } = storeRows();
    assert.deepEqual(after, before);
    assert.equal(existsSync(core.appsGatewayStateDir(id)), false, "the gateway's folder is gone");
  });
}

test("two creates at once on one port: one gateway is made, and the other create leaves nothing", { skip }, async (t) => {
  cleanUp(t);
  const port = await reserveLoopbackPort();
  const drafts = [await draft({ name: "A", port }), await draft({ name: "B", port })];
  const before = storeRows();

  const results = await Promise.allSettled(drafts.map((input) => core.createOwnedAppsGateway(input)));

  assert.deepEqual(results.map(({ status }) => status).sort(), ["fulfilled", "rejected"]);
  assert.match(results.find(({ status }) => status === "rejected").reason.message, /already listed/);
  const owned = (await core.loadAppConfig()).appsGateways.filter((gateway) => gateway.mode === "owned");
  assert.equal(owned.length, 1);
  const [winner] = owned;
  const after = storeRows();
  const added = (key, field) => after[key].map((row) => row[field]).filter((value) => !before[key].some((row) => row[field] === value));
  assert.deepEqual(added("apiKeys", "id"), [winner.forwarderKeyId]);
  assert.deepEqual(added("versions", "gateway_id"), [winner.id]);
  assert.ok(added("secrets", "ref").every((ref) => ref.startsWith(`apps-gateway-secret:${winner.id}:`)), "every new secret is the winner's");
});

test("a create whose gateway fails to start resolves, keeps what it wrote and lists the gateway as crashed with the reason", { skip }, async (t) => {
  cleanUp(t);

  const answer = await core.createOwnedAppsGateway(await draft({ binaryPath: "/usr/bin/false" }));

  const gateway = answer.gateways.find((item) => item.mode === "owned");
  assert.ok(gateway, "the gateway is listed");
  assert.ok(answer.apiKeys.some((key) => key.id === gateway.forwarderKeyId), "the forwarding key is kept");
  const version = await core.readActiveAppsGatewayVersion(gateway.id);
  assert.equal(version.number, 1);
  assert.ok(await core.loadPersistedSecret(version.document.oidc.clientSecretRef), "the secrets are kept");
  assert.equal((await core.appsGatewayProcessSnapshot(gateway)).state, "crashed");
  const [start] = (await core.readAppsGatewayEvents(gateway.id, 10)).filter((event) => event.action === "start");
  assert.match(start?.outcome ?? "", /exited with code 1/);
});

test("a create whose start is refused because LLM Router is stopping resolves and leaves the gateway listed", { skip }, async (t) => {
  cleanUp(t);
  await core.stopOwnedAppsGateways({ desktop: true });

  const answer = await core.createOwnedAppsGateway(await draft());

  const gateway = answer.gateways.find((item) => item.mode === "owned");
  assert.ok(gateway, "the gateway is listed");
  assert.ok((await core.loadAppConfig()).appsGateways.some((item) => item.id === gateway.id));
  assert.equal((await core.readActiveAppsGatewayVersion(gateway.id)).number, 1);
  const [start] = (await core.readAppsGatewayEvents(gateway.id, 10)).filter((event) => event.action === "start");
  assert.equal(start?.outcome, "LLM Router is stopping.");
});

test("a draft on LLM Router's own port is a problem line and nothing is written", { skip }, async (t) => {
  cleanUp(t);
  const config = await core.loadAppConfig();
  const input = await draft({ port: config.gateway.port });
  const before = storeRows();

  const checked = await core.checkOwnedAppsGatewayDraft(input);

  assert.ok(checked.problems.some((line) => line.includes(String(config.gateway.port)) && /LLM Router/.test(line)), checked.problems.join("\n"));
  await assert.rejects(core.createOwnedAppsGateway(input), /LLM Router/);
  assert.deepEqual(storeRows(), before);
});

test("an issuer that is neither https nor loopback is a problem line, and a loopback one is not", { skip }, async () => {
  const remote = await core.checkOwnedAppsGatewayDraft(await draft({ issuer: "http://idp.example.com" }));
  assert.ok(remote.problems.some((line) => /issuer/i.test(line)), remote.problems.join("\n"));

  const loopback = await core.checkOwnedAppsGatewayDraft(await draft({ issuer: "http://127.0.0.1:5556/dex" }));
  assert.deepEqual(loopback.problems, []);
});

test("a Postgres address the gateway could not read is a problem line, and a percent-encoded password is not", { skip }, async () => {
  for (const postgresUrl of ["postgres://gw:p#w@127.0.0.1:5432/db", "postgres://gw:p/w@127.0.0.1:5432/db", "https://127.0.0.1:5432/db", "not an address"]) {
    const checked = await core.checkOwnedAppsGatewayDraft(await draft({ postgresUrl }));
    assert.ok(checked.problems.some((line) => /Postgres address/.test(line) && !line.includes("p#w")), `${postgresUrl}: ${checked.problems.join("\n")}`);
    assert.equal(checked.check, undefined, postgresUrl);
  }

  const encoded = await core.checkOwnedAppsGatewayDraft(await draft({ postgresUrl: "postgres://gw:p%23w@127.0.0.1:5432/db" }));
  assert.deepEqual(encoded.problems, []);
});

test("a second owned gateway on the first one's port is a problem line", { skip }, async (t) => {
  cleanUp(t);
  const first = await draft();
  await core.createOwnedAppsGateway(first);

  const checked = await core.checkOwnedAppsGatewayDraft(await draft({ name: "Second", port: first.port }));

  assert.ok(checked.problems.some((line) => /listed gateway/.test(line) && line.includes(String(first.port))), checked.problems.join("\n"));
});

test("a remote record on a port of this machine is a problem line, whatever loopback name it was listed under", { skip }, async (t) => {
  cleanUp(t);
  const port = await reserveLoopbackPort();
  await core.addAppsGateway({ name: "Listed by hand", url: `http://localhost:${port}` });

  const checked = await core.checkOwnedAppsGatewayDraft(await draft({ port }));

  assert.ok(checked.problems.some((line) => /listed gateway/.test(line) && line.includes(String(port))), checked.problems.join("\n"));
});

test("the check finds the binary named by its path, reads its version and answers its output with every secret value hidden", { skip }, async () => {
  const apiKey = `sk-ant-${randomUUID()}`;
  const input = await draft({ upstream: { apiKey, kind: "anthropic" } });

  const checked = await core.checkOwnedAppsGatewayDraft(input);

  assert.deepEqual(checked.problems, []);
  assert.deepEqual(checked.binary, { path: fakeBinary, version: "2.1.334 (Claude Code)" });
  assert.equal(checked.check?.ok, true);
  assert.match(checked.check.output, /no errors found/);
  assert.match(checked.check.output, /filled APPS_GATEWAY_OIDC_CLIENT_SECRET with \[hidden\]/);
  const answer = JSON.stringify(checked);
  for (const secret of [input.clientSecret, input.postgresUrl, apiKey, new URL(input.postgresUrl).password]) {
    assert.ok(!answer.includes(secret), `the answer holds ${secret}`);
  }
});

test("a draft whose binary path names no executable is a problem line and runs no check", { skip }, async () => {
  const checked = await core.checkOwnedAppsGatewayDraft(await draft({ binaryPath: path.join(home, "no-such-claude") }));

  assert.ok(checked.problems.some((line) => /claude/.test(line)), checked.problems.join("\n"));
  assert.equal(checked.check, undefined);
  assert.equal(checked.binary, undefined);
});

// A fake of its own, so a mode file beside it changes no other test's binary.
function fakeWithMode(mode) {
  const dir = path.join(testTempRoot, `apps-gateway-create-${randomUUID()}`);
  const binary = writeFakeAppsGateway(dir);
  if (mode) writeFileSync(path.join(dir, mode), "");
  return binary;
}

test("a gateway --help that fails is a problem line and runs no check", { skip }, async () => {
  const binary = fakeWithMode("fake-help-fails");

  const checked = await core.checkOwnedAppsGatewayDraft(await draft({ binaryPath: binary }));

  assert.deepEqual(checked.problems, [`${binary} gateway --help failed: fake claude: help is broken`]);
  assert.equal(checked.check, undefined);
});

test("a gateway --help that succeeds without --check answers no check and no problem", { skip }, async () => {
  const binary = fakeWithMode("fake-help-without-check");

  const checked = await core.checkOwnedAppsGatewayDraft(await draft({ binaryPath: binary }));

  assert.deepEqual(checked.problems, []);
  assert.deepEqual(checked.binary, { path: binary, version: "2.1.334 (Claude Code)" });
  assert.equal(checked.check, undefined);
});

test("a command the run limit ends says it was stopped", { skip }, async () => {
  const binary = fakeWithMode("fake-version-hangs");

  const checked = await core.checkOwnedAppsGatewayDraft(await draft({ binaryPath: binary }), { runLimitMs: 300 });

  assert.deepEqual(checked.problems, [`${binary} --version failed: Stopped after 0.3 s.`]);
});

test("a draft missing every field is a problem line per field, and a create of it writes nothing", { skip }, async () => {
  const before = storeRows();

  const checked = await core.checkOwnedAppsGatewayDraft({});

  assert.deepEqual(checked.problems, [
    "A name is required.",
    "The issuer is required.",
    "The client id is required.",
    "The client secret is required.",
    "The Postgres address is required.",
    "The port must be a whole number from 1 to 65535.",
    "The admin groups must be a list of names.",
    "The upstream must be this LLM Router or an Anthropic API key."
  ]);
  await assert.rejects(core.createOwnedAppsGateway({}), /A name is required\./);
  assert.deepEqual(storeRows(), before);
});

test("a port that is not a whole number from 1 to 65535 is a problem line", { skip }, async () => {
  for (const port of [0, 65536, 80.5, "8080"]) {
    const checked = await core.checkOwnedAppsGatewayDraft(await draft({ port }));
    assert.deepEqual(checked.problems, ["The port must be a whole number from 1 to 65535."], String(port));
  }
});

test("admin groups that are not all names are a problem line, not a throw", { skip }, async () => {
  const checked = await core.checkOwnedAppsGatewayDraft(await draft({ adminGroups: ["ok", 1] }));

  assert.deepEqual(checked.problems, ["The admin groups must be a list of names."]);
});

test("a blank Anthropic API key is a problem line", { skip }, async () => {
  const checked = await core.checkOwnedAppsGatewayDraft(await draft({ upstream: { apiKey: "  ", kind: "anthropic" } }));

  assert.deepEqual(checked.problems, ["The upstream must be this LLM Router or an Anthropic API key."]);
});

test("a relative path to claude is refused by the check and by a create, which writes nothing", { skip }, async () => {
  const input = await draft({ binaryPath: "bin/claude" });
  const before = storeRows();

  const checked = await core.checkOwnedAppsGatewayDraft(input);

  assert.deepEqual(checked.problems, ["The path to claude must be an absolute path."]);
  await assert.rejects(core.createOwnedAppsGateway(input), /must be an absolute path/);
  assert.deepEqual(storeRows(), before);
});

test("a create stores the client secret as typed, and the Postgres address and Anthropic key as checked, trimmed", { skip }, async (t) => {
  cleanUp(t);
  const apiKey = `sk-ant-${randomUUID()}`;
  const input = await draft({ clientSecret: "  secret with spaces  " });
  const postgresUrl = input.postgresUrl;

  const answer = await core.createOwnedAppsGateway({ ...input, postgresUrl: `  ${postgresUrl} `, upstream: { apiKey: ` ${apiKey}  `, kind: "anthropic" } });

  const gateway = answer.gateways.find((item) => item.mode === "owned");
  const { document } = await core.readActiveAppsGatewayVersion(gateway.id);
  assert.equal(await core.loadPersistedSecret(document.oidc.clientSecretRef), "  secret with spaces  ");
  assert.equal(await core.loadPersistedSecret(document.store.postgresUrlRef), postgresUrl);
  assert.equal(await core.loadPersistedSecret(document.upstream.apiKeyRef), apiKey);
});

test("a Postgres address with no host is a problem line, and a postgresql:// one is not", { skip }, async () => {
  const hostless = await core.checkOwnedAppsGatewayDraft(await draft({ postgresUrl: "postgres:///gateway" }));
  assert.ok(hostless.problems.some((line) => /Postgres address/.test(line)), hostless.problems.join("\n"));

  const postgresql = await core.checkOwnedAppsGatewayDraft(await draft({ postgresUrl: "postgresql://gw:pw@127.0.0.1:5432/db" }));
  assert.deepEqual(postgresql.problems, []);
});

test("LLM Router's core port, its proxy port and a port of its own passed in are each a problem line", { skip }, async () => {
  const config = await core.loadAppConfig();
  const own = await reserveLoopbackPort();
  for (const [port, user] of [[config.gateway.corePort, "its core"], [config.proxy.port, "its proxy"], [own, "its web page"]]) {
    const checked = await core.checkOwnedAppsGatewayDraft(await draft({ port }), { ownPorts: [own] });
    assert.ok(checked.problems.includes(`Port ${port} is LLM Router's own: ${user} uses it.`), `${user}: ${checked.problems.join("\n")}`);
  }
});

test("with one owned gateway listed, a draft on a fresh port has no problem", { skip }, async (t) => {
  cleanUp(t);
  await core.createOwnedAppsGateway(await draft());

  const checked = await core.checkOwnedAppsGatewayDraft(await draft({ name: "Second" }));

  assert.deepEqual(checked.problems, []);
});

test("a remote gateway on another host with the same port number is not a problem", { skip }, async (t) => {
  cleanUp(t);
  const port = await reserveLoopbackPort();
  await core.addAppsGateway({ name: "Elsewhere", url: `https://gateway.example.test:${port}` });

  const checked = await core.checkOwnedAppsGatewayDraft(await draft({ port }));

  assert.deepEqual(checked.problems, []);
});

test("a port something already answers on is a problem line and a create writes nothing", { skip }, async (t) => {
  const server = createServer((_request, response) => response.end("ok"));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const { port } = server.address();
  const input = await draft({ port });
  const before = storeRows();

  const checked = await core.checkOwnedAppsGatewayDraft(input);

  assert.deepEqual(checked.problems, [`Something on this machine already answers on port ${port}.`]);
  await assert.rejects(core.createOwnedAppsGateway(input), /already answers/);
  assert.deepEqual(storeRows(), before);
});

test("a named path to claude that is missing never runs a claude that is first on PATH, and a create writes nothing", { skip }, async (t) => {
  const onPath = fakeWithMode();
  const pathBefore = process.env.PATH;
  process.env.PATH = `${path.dirname(onPath)}${path.delimiter}${pathBefore}`;
  t.after(() => {
    process.env.PATH = pathBefore;
  });
  const missing = path.join(testTempRoot, `apps-gateway-create-${randomUUID()}`, "claude");
  const input = await draft({ binaryPath: missing });
  const before = storeRows();

  const checked = await core.checkOwnedAppsGatewayDraft(input);

  assert.deepEqual(checked.problems, [`No executable file is at ${missing}.`]);
  assert.equal(checked.binary, undefined);
  await assert.rejects(core.createOwnedAppsGateway(input), new RegExp(`No executable file is at ${missing}\\.`));
  assert.deepEqual(storeRows(), before);
});

test("a create whose path to claude names a file that is not executable is refused with the check's line and writes nothing", { skip }, async () => {
  const dir = path.join(testTempRoot, `apps-gateway-create-${randomUUID()}`);
  mkdirSync(dir, { recursive: true });
  const plain = path.join(dir, "claude");
  writeFileSync(plain, "not a program", { mode: 0o644 });
  const before = storeRows();

  await assert.rejects(core.createOwnedAppsGateway(await draft({ binaryPath: plain })), { message: `No executable file is at ${plain}.` });

  assert.deepEqual(storeRows(), before);
});

test("an undo step that fails stops the undo, keeps the record and says the gateway is still listed", { skip }, async (t) => {
  cleanUp(t);
  const listedBefore = listedIds();

  await assert.rejects(core.createOwnedAppsGateway(await draft(), {
    fail: (step) => {
      if (step === "version") throw new Error("planted failure after version");
      if (step === "undo key") throw new Error("planted failure of the key's undo");
    }
  }), /planted failure after version.*planted failure of the key's undo.*still listed.*Process section/s);

  const [id] = listedIds().filter((item) => !listedBefore.includes(item));
  assert.ok(id, "the gateway is still listed");
  assert.equal(storeRows().versions.some(({ gateway_id }) => gateway_id === id), false, "the undo before the failed one ran");
  const { forwarderKeyId } = (await core.loadAppConfig()).appsGateways.find((gateway) => gateway.id === id);
  assert.ok(storeRows().apiKeys.some((key) => key.id === forwarderKeyId), "the record still names the key its undo left");
  await core.deleteOwnedAppsGateway(id);
});
