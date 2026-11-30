import assert from "node:assert/strict";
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
import { loadPersistedSecret } from "@llmr/core/config/config-repository.ts";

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

test("saving a key does not change the config's revision", async () => {
  const gateway = await newGateway("https://gw-5.example.test");
  const before = (await loadAppConfig()).configRevision;
  await setAppsGatewayAdminKey(gateway.id, "key-value-5", "read");
  assert.equal((await loadAppConfig()).configRevision, before);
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
