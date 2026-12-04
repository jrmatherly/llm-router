import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  addAppsGateway,
  clearAppsGatewayAdminKey,
  loadAppConfig,
  parseAppsGateways,
  readAppsGatewayAdminKey,
  removeAppsGateway,
  setAppsGatewayAdminKey
} from "@llmr/core/config/config.ts";
import { ConfigRepository, loadPersistedAppConfig, loadPersistedSecret, replacePersistedSecret, updatePersistedAppConfig } from "@llmr/core/config/config-repository.ts";
import { APP_CONFIG_DB_FILE } from "@llmr/core/config/constants.ts";
import { createBetterSqliteDatabase } from "@llmr/core/storage/sqlite-native.ts";

test("a saved key is on the record as a reference, and its value is in no config", async () => {
  const gateway = await newGateway("https://gw-1.example.test");
  const saved = added(await setAppsGatewayAdminKey(gateway.id, "key-value-1", "read"), gateway.id);
  assert.equal(saved.adminKey.access, "read");
  assert.notEqual(saved.adminKey.keyRef, "key-value-1");
  assert.equal(JSON.stringify(await loadAppConfig()).includes("key-value-1"), false);
  assert.equal(await readAppsGatewayAdminKey(saved), "key-value-1");
});

test("saving a second key replaces the first and deletes its secret", async () => {
  const gateway = await newGateway("https://gw-2.example.test");
  const first = added(await setAppsGatewayAdminKey(gateway.id, "key-value-1", "read"), gateway.id).adminKey.keyRef;
  const second = added(await setAppsGatewayAdminKey(gateway.id, "key-value-2", "write"), gateway.id).adminKey;
  assert.equal(second.access, "write");
  assert.equal(await loadPersistedSecret(first), undefined);
  assert.equal(await loadPersistedSecret(second.keyRef), "key-value-2");
});

test("clearing a key takes it off the record and deletes its secret", async () => {
  const gateway = await newGateway("https://gw-3.example.test");
  const ref = added(await setAppsGatewayAdminKey(gateway.id, "key-value-3", "read"), gateway.id).adminKey.keyRef;
  const cleared = added(await clearAppsGatewayAdminKey(gateway.id), gateway.id);
  assert.equal(cleared.adminKey, undefined);
  assert.equal(added((await loadAppConfig()).appsGateways, gateway.id).adminKey, undefined);
  assert.equal(await loadPersistedSecret(ref), undefined);
});

test("removing a gateway deletes its key's secret", async () => {
  const gateway = await newGateway("https://gw-4.example.test");
  const ref = added(await setAppsGatewayAdminKey(gateway.id, "key-value-4", "write"), gateway.id).adminKey.keyRef;
  const remaining = await removeAppsGateway(gateway.id);
  assert.equal(added(remaining, gateway.id), undefined);
  assert.equal(await loadPersistedSecret(ref), undefined);
});

test("a key for a gateway that is not listed is refused", async () => {
  await assert.rejects(setAppsGatewayAdminKey("missing", "key-value-1", "read"), /not listed/);
});

test("clearing the key of a gateway that is not listed is refused", async () => {
  await assert.rejects(clearAppsGatewayAdminKey("missing"), { message: "This gateway is not listed." });
});

test("a key set by a gateway's id lands on a stored entry whose id has spaces round it", async () => {
  await updatePersistedAppConfig((current) => ({ ...current, appsGateways: [...(current.appsGateways ?? []), { id: " g1 ", name: "Spaced", url: "https://spaced.example.test" }] }));

  const saved = added(await setAppsGatewayAdminKey("g1", "key-value-6", "read"), "g1");

  assert.equal(saved.adminKey?.access, "read");
  const stored = (await loadPersistedAppConfig()).appsGateways.find((gateway) => gateway.id === " g1 ");
  assert.deepEqual(stored.adminKey, saved.adminKey);
  assert.equal(await readAppsGatewayAdminKey(saved), "key-value-6");
});

test("a key save whose delete of the old secret fails answers the new record and logs the failure", async (t) => {
  const gateway = await newGateway("https://gw-6.example.test");
  const first = added(await setAppsGatewayAdminKey(gateway.id, "key-value-7", "read"), gateway.id).adminKey.keyRef;
  const warnings = failSecretDeletes(t);

  const saved = added(await setAppsGatewayAdminKey(gateway.id, "key-value-8", "write"), gateway.id).adminKey;

  assert.equal(saved.access, "write");
  assert.notEqual(saved.keyRef, first);
  assert.deepEqual(added((await loadAppConfig()).appsGateways, gateway.id).adminKey, saved);
  assert.equal(await loadPersistedSecret(saved.keyRef), "key-value-8");
  assertLoggedOnce(warnings, first);
});

test("a key clear whose secret delete fails answers the cleared record and logs the failure", async (t) => {
  const gateway = await newGateway("https://gw-7.example.test");
  const ref = added(await setAppsGatewayAdminKey(gateway.id, "key-value-9", "read"), gateway.id).adminKey.keyRef;
  const warnings = failSecretDeletes(t);

  assert.equal(added(await clearAppsGatewayAdminKey(gateway.id), gateway.id).adminKey, undefined);
  assert.equal(added((await loadAppConfig()).appsGateways, gateway.id).adminKey, undefined);
  assertLoggedOnce(warnings, ref);
});

test("a remove whose secret delete fails answers the list without the gateway and logs the failure", async (t) => {
  const gateway = await newGateway("https://gw-8.example.test");
  const ref = added(await setAppsGatewayAdminKey(gateway.id, "key-value-10", "write"), gateway.id).adminKey.keyRef;
  const warnings = failSecretDeletes(t);

  assert.equal(added(await removeAppsGateway(gateway.id), gateway.id), undefined);
  assert.equal(added((await loadAppConfig()).appsGateways, gateway.id), undefined);
  assertLoggedOnce(warnings, ref);
});

test("a key save or clear while the config cannot be read is refused with the load error", async (t) => {
  const gateway = await newGateway("https://gw-11.example.test");
  breakStoredConfig(t);
  const unreadable = (error) => error.message.startsWith("The configuration could not be read:");
  await assert.rejects(setAppsGatewayAdminKey(gateway.id, "key-value-12", "read"), unreadable);
  await assert.rejects(clearAppsGatewayAdminKey(gateway.id), unreadable);
});

// A row that is not JSON fails every load, as a damaged config would.
function breakStoredConfig(t) {
  assert.ok(path.resolve(APP_CONFIG_DB_FILE).startsWith(path.resolve(process.env.LLMR_TEST_HOME)), "config DB lives in this test's home");
  const database = createBetterSqliteDatabase(APP_CONFIG_DB_FILE);
  const { value_json: stored } = database.prepare("SELECT value_json FROM app_config WHERE key = 'default'").get();
  assert.equal(database.prepare("UPDATE app_config SET value_json = '{' WHERE key = 'default'").run().changes, 1);
  t.after(() => {
    database.prepare("UPDATE app_config SET value_json = ? WHERE key = 'default'").run(stored);
    database.close();
  });
}

// A trigger in the test's own database makes every secret delete throw, while inserts still work.
function failSecretDeletes(t) {
  assert.ok(path.resolve(APP_CONFIG_DB_FILE).startsWith(path.resolve(process.env.LLMR_TEST_HOME)), "config DB lives in this test's home");
  const database = createBetterSqliteDatabase(APP_CONFIG_DB_FILE);
  database.exec("CREATE TRIGGER zz BEFORE DELETE ON secrets BEGIN SELECT RAISE(ABORT, 'planted delete failure'); END;");
  t.after(() => {
    database.exec("DROP TRIGGER IF EXISTS zz");
    database.close();
  });
  const warnings = [];
  t.mock.method(console, "warn", (...args) => { warnings.push(args.join(" ")); });
  return warnings;
}

function assertLoggedOnce(warnings, expectedRef) {
  assert.equal(warnings.length, 1, warnings.join("\n"));
  assert.match(warnings[0], /planted delete failure/);
  assert.ok(warnings[0].includes(expectedRef), warnings[0]);
  assert.equal(/key-value-\d/.test(warnings[0]), false, warnings[0]);
}

test("saving a key does not change the config's revision", async () => {
  const gateway = await newGateway("https://gw-5.example.test");
  const before = (await loadAppConfig()).configRevision;
  await setAppsGatewayAdminKey(gateway.id, "key-value-5", "read");
  assert.equal((await loadAppConfig()).configRevision, before);
});

test("a saved key's reference names it as a gateway admin key", async () => {
  const gateway = await newGateway("https://gw-9.example.test");
  const saved = added(await setAppsGatewayAdminKey(gateway.id, "key-value-11", "read"), gateway.id);
  assert.match(saved.adminKey.keyRef, /^apps-gateway-admin-key:[0-9a-f-]{36}$/);
});

test("a record whose reference does not name a gateway admin key reads no key, though a secret is stored under it", async () => {
  await replacePersistedSecret("another-secret", "other-value");
  const gateway = { adminKey: { access: "write", keyRef: "another-secret" }, id: "g", name: "G", url: "https://gw-10.example.test" };
  assert.equal(await loadPersistedSecret("another-secret"), "other-value");
  assert.equal(await readAppsGatewayAdminKey(gateway), undefined);
});

test("F-GATEWAY-92 a key replace, a key clear and a remove keep a secret the record names that is not an admin key", async () => {
  const ref = "apps-gateway-secret:other:jwt-secret-0a1b2c3d";
  await replacePersistedSecret(ref, "other-value");
  const planted = (id, port) => ({ adminKey: { access: "write", keyRef: ref }, id, name: "Planted", url: `https://gw-${port}.example.test` });
  await updatePersistedAppConfig((current) => ({ ...current, appsGateways: [...(current.appsGateways ?? []), planted("p1", 12), planted("p2", 13), planted("p3", 14)] }));

  await setAppsGatewayAdminKey("p1", "key-value-13", "read");
  assert.equal(await loadPersistedSecret(ref), "other-value");
  await clearAppsGatewayAdminKey("p2");
  assert.equal(await loadPersistedSecret(ref), "other-value");
  await removeAppsGateway("p3");
  assert.equal(await loadPersistedSecret(ref), "other-value");
});

test("F-GATEWAY-92 an admin key an older build stored under a bare UUID is cleared once with one warning, and a reference of another kind stays", async (t) => {
  const file = path.join(mkdtempSync(path.join(process.env.LLMR_TEST_HOME, "older-store-")), "config.sqlite");
  const bare = randomUUID();
  const other = "apps-gateway-secret:other:jwt-secret-0a1b2c3d";
  const marked = `apps-gateway-admin-key:${randomUUID()}`;
  const gateway = (id, keyRef) => ({ adminKey: { access: "read", keyRef }, id, name: id, url: `https://${id}.example.test` });
  const seed = new ConfigRepository(file);
  await seed.updateAppConfig(() => ({ appsGateways: [gateway("old", bare), gateway("odd", other), gateway("new", marked)] }));
  for (const ref of [bare, other, marked]) await seed.replaceSecret(ref, "value");
  // The seed's open already recorded the clear, so its migration row is deleted, as a store an older build wrote has none.
  const database = createBetterSqliteDatabase(file);
  assert.equal(database.prepare("DELETE FROM config_schema_migrations WHERE id = 'apps-gateway-admin-key-refs-v1'").run().changes, 1);
  database.close();

  const warn = t.mock.method(console, "warn", () => {});
  const reopened = new ConfigRepository(file);
  const stored = (await reopened.readAppConfig()).appsGateways;
  assert.deepEqual(warn.mock.calls.map((call) => call.arguments.join(" ")), [
    "[apps-gateway] Cleared the stored admin key of the gateway old, which an older build stored in a form this one does not read. Enter the key again."
  ]);
  assert.deepEqual(stored.map((item) => item.adminKey?.keyRef), [undefined, other, marked]);
  assert.equal(await reopened.readSecret(bare), undefined);
  assert.equal(await reopened.readSecret(other), "value");
  assert.equal(await reopened.readSecret(marked), "value");

  const later = randomUUID();
  await reopened.updateAppConfig(() => ({ appsGateways: [gateway("later", later)] }));
  await reopened.replaceSecret(later, "value");
  const third = new ConfigRepository(file);
  assert.equal((await third.readAppConfig()).appsGateways[0].adminKey.keyRef, later);
  assert.equal(await third.readSecret(later), "value");
  assert.equal(warn.mock.callCount(), 1, "a later open clears nothing and says nothing");
});

test("a record whose key has an unknown access is read without the key", () => {
  assert.equal(parseAppsGateways([{ adminKey: { access: "owner", keyRef: "r" }, id: "a", name: "A", url: "https://gw.example.test" }])[0].adminKey, undefined);
});

function added(list, id) {
  return list.find((gateway) => gateway.id === id);
}

async function newGateway(url) {
  return (await addAppsGateway({ name: "Team", url })).find((item) => item.url === url);
}
