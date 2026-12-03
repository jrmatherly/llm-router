import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { writeFakeAppsGateway } from "../../support/fake-apps-gateway.mjs";
import { reserveLoopbackPort } from "../../support/loopback-listener.mjs";
import { testTempRoot } from "../../support/test-temp-dir.mjs";

const skip = process.platform === "win32";
// The modules that read the home are imported once it is set, because a bundled file is given a home of its own at load.
const home = mkdtempSync(path.join(testTempRoot, "apps-gateway-create-"));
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

const fakeBinary = skip ? "" : writeFakeAppsGateway(path.join(testTempRoot, `apps-gateway-create-${randomUUID()}`));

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
  assert.equal(gateway.activeVersion, 1);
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
  assert.match(await core.loadPersistedSecret(version.document.session.jwtSecretRef), /^.{32,}$/);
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
