import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const good = { id: "good", mode: "remote", name: "Good", url: "https://good.example.test" };
const unreadable = { id: "later", mode: "local", name: "Later", socket: "/run/gateway.sock" };
let config;
let repository;

// These tests read the stored list raw, so they run in a home no other test file shares.
test.before(async () => {
  const home = mkdtempSync(path.join(process.env.LLMR_TEST_HOME || os.tmpdir(), "apps-gateways-unreadable-"));
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  process.env.LLMR_INTERNAL_HOME_DIR = home;
  process.env.LLMR_INTERNAL_APP_DATA_DIR = path.join(home, "app-data");
  process.env.LLMR_INTERNAL_USER_DATA_DIR = path.join(home, "user-data");
  config = await import("@llmr/core/config/config.ts");
  repository = await import("@llmr/core/config/config-repository.ts");
  const { APP_CONFIG_DB_FILE } = await import("@llmr/core/config/constants.ts");
  assert.ok(path.resolve(APP_CONFIG_DB_FILE).startsWith(home), "config DB lives in this test's home");
  await config.loadAppConfig();
});

const storedList = async () => (await repository.loadPersistedAppConfig()).appsGateways;
// A key in the stored settings makes the next load move it to the key store and write the settings back.
const plantRepair = (appsGateways) =>
  repository.updatePersistedAppConfig((current) => ({ ...current, APIKEY: `sk-repair-${Math.random()}`, appsGateways }));

test("an add and a remove keep a stored gateway entry they cannot read", async () => {
  await repository.updatePersistedAppConfig((current) => ({ ...current, appsGateways: [good, unreadable] }));

  const added = await config.addAppsGateway({ name: "New", url: "https://new.example.test" });
  assert.deepEqual(added.map((gateway) => gateway.id).slice(0, 1), ["good"]);
  assert.deepEqual((await storedList()).slice(0, 2), [good, unreadable]);
  assert.equal((await storedList()).length, 3);

  const remaining = await config.removeAppsGateway("good");
  assert.equal(remaining.some((gateway) => gateway.id === "good"), false);
  assert.deepEqual((await storedList())[0], unreadable);
  assert.equal((await storedList()).length, 2);
});

test("an add and a remove keep an owned entry that is skipped, as it was stored", async () => {
  const skippedOwned = { activeVersion: 1, id: "6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f60", mode: "owned", name: "Owned", url: "http://127.0.0.1:18081" };
  await repository.updatePersistedAppConfig((current) => ({ ...current, appsGateways: [good, skippedOwned] }));

  const added = await config.addAppsGateway({ name: "Fresh", url: "https://fresh.example.test" });
  assert.equal(added.some((gateway) => gateway.id === skippedOwned.id), false);
  assert.deepEqual((await storedList()).slice(0, 2), [good, skippedOwned]);

  await config.removeAppsGateway("good");
  assert.deepEqual((await storedList())[0], skippedOwned);
});

test("an add is refused at the address of a stored owned entry that is skipped, and the store is unchanged", async () => {
  const skippedOwned = { activeVersion: 1, id: "6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f61", mode: "owned", name: "Owned", url: "http://127.0.0.1:18082" };
  await repository.updatePersistedAppConfig((current) => ({ ...current, appsGateways: [good, skippedOwned] }));

  await assert.rejects(config.addAppsGateway({ name: "Same", url: "http://127.0.0.1:18082/" }), /A gateway at this address is already listed\./);
  assert.deepEqual(await storedList(), [good, skippedOwned]);
});

test("setting and clearing an admin key leaves a skipped owned entry as it was stored", async () => {
  const skippedOwned = { activeVersion: 1, id: "6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f62", mode: "owned", name: "Owned", url: "http://127.0.0.1:18083" };
  await repository.updatePersistedAppConfig((current) => ({ ...current, appsGateways: [good, skippedOwned] }));

  await config.setAppsGatewayAdminKey("good", "admin-secret", "read");
  assert.equal((await storedList())[0].adminKey?.access, "read");
  assert.deepEqual((await storedList())[1], skippedOwned);

  await config.clearAppsGatewayAdminKey("good");
  assert.deepEqual(await storedList(), [good, skippedOwned]);
});

test("a load that writes the settings back keeps a stored gateway entry it cannot read", async () => {
  await plantRepair([good, unreadable]);
  await config.loadAppConfig();
  const stored = await repository.loadPersistedAppConfig();
  assert.equal(stored.APIKEY, "");
  assert.deepEqual(stored.appsGateways, [good, unreadable]);
});

test("an admin key saved while a load writes the settings back stays stored", { timeout: 10_000 }, async (t) => {
  await plantRepair([good]);
  const writeBack = holdFirstWriteBack(t);

  const load = config.loadAppConfig();
  await writeBack.reached(load);
  let gateways;
  try {
    gateways = await config.setAppsGatewayAdminKey("good", "admin-secret", "read");
  } finally {
    writeBack.release();
  }
  await load;

  assert.equal(writeBack.resolved(), true, "the held write-back was not written");
  assert.equal(gateways[0].adminKey?.access, "read");
  assert.deepEqual((await storedList())[0].adminKey, gateways[0].adminKey);
});

test("a theme saved while a load writes the settings back stays stored", { timeout: 10_000 }, async (t) => {
  await plantRepair([good]);
  await repository.updatePersistedAppConfig((current) => ({ ...current, theme: "light" }));
  const writeBack = holdFirstWriteBack(t);

  const load = config.loadAppConfig();
  await writeBack.reached(load);
  try {
    assert.equal(await config.saveAppThemePreference("dark"), "dark");
  } finally {
    writeBack.release();
  }
  await load;

  assert.equal(writeBack.resolved(), true, "the held write-back was not written");
  assert.equal((await repository.loadPersistedAppConfig()).theme, "dark");
});

test("a load warns once for each stored owned entry it skips, naming the id and the check, and not for good entries", async (t) => {
  const badId = "Team";
  const badVersionId = "6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f63";
  const { appsGatewayStateDir } = config;
  await repository.updatePersistedAppConfig((current) => ({
    ...current,
    appsGateways: [
      good,
      { activeVersion: 1, adminKey: { access: "read", keyRef: "apps-gateway-admin-key:planted" }, id: badId, mode: "owned", name: "Bad id", stateDir: appsGatewayStateDir(badId), url: "http://127.0.0.1:18084" },
      { activeVersion: 0, id: badVersionId, mode: "owned", name: "Bad version", stateDir: appsGatewayStateDir(badVersionId), url: "http://127.0.0.1:18085" }
    ]
  }));
  const warn = t.mock.method(console, "warn", () => {});
  await config.loadAppConfig();
  const messages = warn.mock.calls.map((call) => call.arguments.join(" "));
  assert.equal(messages.length, 2, messages.join("\n"));
  assert.match(messages[0], /"Team".*UUID/);
  assert.match(messages[1], new RegExp(`"${badVersionId}".*version`));
  assert.ok(messages.every((message) => !message.includes("apps-gateway-admin-key")));

  warn.mock.resetCalls();
  await repository.updatePersistedAppConfig((current) => ({ ...current, appsGateways: [good] }));
  await config.loadAppConfig();
  assert.equal(warn.mock.callCount(), 0);
});

test("an add succeeds at another address while a stored entry holds an address that does not normalise", async () => {
  const broken = { id: "broken", name: "Broken", url: "not a url" };
  await repository.updatePersistedAppConfig((current) => ({ ...current, appsGateways: [good, broken] }));
  const added = await config.addAppsGateway({ name: "Other", url: "https://other.example.test" });
  assert.ok(added.some((gateway) => gateway.url === "https://other.example.test"));
  assert.deepEqual((await storedList()).slice(0, 2), [good, broken]);
});

// Holding the write-back places the write between the load's read and its write on every run.
function holdFirstWriteBack(t) {
  const { configRepository } = repository;
  const replaceConfigSnapshot = configRepository.replaceConfigSnapshot;
  let reachedHold;
  const atHold = new Promise((resolve) => { reachedHold = resolve; });
  let release;
  const released = new Promise((resolve) => { release = resolve; });
  let held = false;
  let resolved = false;
  t.mock.method(configRepository, "replaceConfigSnapshot", async function (...args) {
    if (held) return replaceConfigSnapshot.apply(this, args);
    held = true;
    reachedHold();
    await released;
    const result = await replaceConfigSnapshot.apply(this, args);
    resolved = true;
    return result;
  });
  return {
    reached: async (load) => {
      await Promise.race([atHold, load]);
      assert.equal(held, true, "the load did not write the settings back");
    },
    release,
    resolved: () => resolved
  };
}
