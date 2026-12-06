import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { addAppsGateway, addOwnedAppsGateway, appsGatewayStateDir, assertAppsGatewayStateDir, loadAppConfig, parseAppsGateways, removeAppsGateway, saveAppConfig, setAppsGatewayOnQuit } from "@llmr/core/config/config.ts";
import { loadPersistedAppConfig, updatePersistedAppConfig } from "@llmr/core/config/config-repository.ts";
import { APP_CONFIG_DB_FILE, DATADIR } from "@llmr/core/config/constants.ts";
import { createBetterSqliteDatabase } from "@llmr/core/storage/sqlite-native.ts";
import { withEnv } from "../../support/with-env.mjs";

test("adding a gateway leaves the config's revision as it was, and it is there after a reload with its address as an origin", async () => {
  const before = await loadAppConfig();
  const stored = await addAppsGateway({ name: "Team", url: "https://gw.example.test/some/path" });
  const after = await loadAppConfig();

  assert.equal(after.configRevision, before.configRevision);
  assert.deepEqual(after.appsGateways, stored);
  assert.equal(after.appsGateways.length, before.appsGateways.length + 1);
  const gateway = after.appsGateways.at(-1);
  assert.equal(gateway.url, "https://gw.example.test");
  assert.equal(gateway.mode, "remote");
  assert.equal(gateway.name, "Team");
  assert.equal(typeof gateway.id, "string");
  assert.ok(gateway.id.length > 0);
});

test("an add is refused for a gateway without a name, and for a plain-http address off loopback, in words that say why", async () => {
  const before = (await loadAppConfig()).appsGateways;
  await assert.rejects(addAppsGateway({ name: "  ", url: "https://named.example.test" }), /A gateway needs a name\./);
  await assert.rejects(addAppsGateway({ name: "Plain", url: "http://plain.example.test" }), /must use https:, or http: for a loopback host/);
  assert.deepEqual((await loadAppConfig()).appsGateways, before);
});

test("two gateways cannot share one address, however it is written", async () => {
  await addAppsGateway({ name: "Second", url: "https://gw2.example.test" });
  await assert.rejects(addAppsGateway({ name: "Again", url: "https://gw2.example.test/" }), /A gateway at this address is already listed\./);
  assert.equal((await loadAppConfig()).appsGateways.filter((gateway) => gateway.url === "https://gw2.example.test").length, 1);
});

test("two adds that started from the same list are both stored", async () => {
  const first = addAppsGateway({ name: "Left", url: "https://left.example.test" });
  const second = addAppsGateway({ name: "Right", url: "https://right.example.test" });
  await Promise.all([first, second]);

  const stored = (await loadAppConfig()).appsGateways;
  const left = stored.find((gateway) => gateway.url === "https://left.example.test");
  const right = stored.find((gateway) => gateway.url === "https://right.example.test");
  assert.ok(left);
  assert.ok(right);
  assert.notEqual(left.id, right.id);
});

test("a whole-config save from before a gateway was added keeps the gateway", async () => {
  const loaded = await loadAppConfig();
  await addAppsGateway({ name: "Late", url: "https://late.example.test" });

  const saved = await saveAppConfig(loaded);

  assert.ok(saved.appsGateways.some((gateway) => gateway.url === "https://late.example.test"));
  assert.ok((await loadAppConfig()).appsGateways.some((gateway) => gateway.url === "https://late.example.test"));
});

test("the loader drops an entry it cannot read and keeps the rest", () => {
  assert.deepEqual(
    parseAppsGateways([
      { id: "good", mode: "remote", name: "Good", url: "https://good.example.test/" },
      { id: "nameless", url: "https://nameless.example.test" },
      { id: "ftp", name: "Ftp", url: "ftp://x" }
    ]),
    [{ id: "good", mode: "remote", name: "Good", url: "https://good.example.test" }]
  );
});

test("removing a gateway takes it out, and removing one that is gone changes nothing", async () => {
  const stored = await addAppsGateway({ name: "Gone", url: "https://gone.example.test" });
  const target = stored.find((gateway) => gateway.url === "https://gone.example.test");
  assert.ok(target);

  const afterRemove = await removeAppsGateway(target.id);
  assert.equal(afterRemove.some((gateway) => gateway.id === target.id), false);

  assert.deepEqual(await removeAppsGateway(target.id), afterRemove);
  assert.deepEqual((await loadAppConfig()).appsGateways, afterRemove);
});

test("removing a gateway by its id removes a stored entry whose id has spaces round it", async () => {
  await updatePersistedAppConfig((current) => ({ ...current, appsGateways: [...(current.appsGateways ?? []), { id: " g1 ", name: "Spaced", url: "https://spaced.example.test" }] }));
  assert.ok((await loadAppConfig()).appsGateways.some((gateway) => gateway.id === "g1"));

  const remaining = await removeAppsGateway("g1");

  assert.equal(remaining.some((gateway) => gateway.id === "g1"), false);
  assert.equal((await loadPersistedAppConfig()).appsGateways.some((gateway) => gateway.id.trim() === "g1"), false);
});

const ownedId = "6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f60";
const ownedEntry = (overrides = {}) => ({
  id: ownedId,
  mode: "owned",
  name: "Owned",
  stateDir: path.join(DATADIR, "apps-gateways", ownedId),
  url: "http://127.0.0.1:18080",
  ...overrides
});

test("a stored owned entry loads as owned, with its state folder inside the data folder", () => {
  const entry = ownedEntry({ binaryPath: "/opt/claude/bin/claude", forwarderKeyId: "key-1", onQuit: "leave" });
  assert.equal(appsGatewayStateDir(ownedId), path.join(DATADIR, "apps-gateways", ownedId));
  assert.deepEqual(parseAppsGateways([entry]), [entry]);
  assert.deepEqual(parseAppsGateways([ownedEntry()]), [ownedEntry()]);
});

test("an owned entry is skipped when its id is not a UUID, or names a path outside its folder", () => {
  assert.deepEqual(parseAppsGateways([ownedEntry({ id: "team", stateDir: path.join(DATADIR, "apps-gateways", "team") })]), []);
  assert.deepEqual(parseAppsGateways([ownedEntry({ id: "../../x", stateDir: path.join(DATADIR, "apps-gateways", "../../x") })]), []);
});

test("an owned entry is skipped when its id is an upper-case UUID, even with the folder that id names", () => {
  const upper = ownedId.toUpperCase();
  assert.deepEqual(parseAppsGateways([ownedEntry({ id: upper, stateDir: path.join(DATADIR, "apps-gateways", upper) })]), []);
});

test("an owned entry that still holds activeVersion loads, and the field is gone from what is saved", async () => {
  const id = "6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f6a";
  const entry = ownedEntry({ id, stateDir: appsGatewayStateDir(id), url: "http://127.0.0.1:18091" });
  for (const activeVersion of [1, 0, "1"]) assert.deepEqual(parseAppsGateways([{ ...entry, activeVersion }]), [entry], String(activeVersion));
  await updatePersistedAppConfig((current) => ({ ...current, appsGateways: [...(current?.appsGateways ?? []), { ...entry, activeVersion: 1 }] }));
  assert.deepEqual((await loadAppConfig()).appsGateways.find((gateway) => gateway.id === id), entry);

  await setAppsGatewayOnQuit(id, "leave");

  assert.deepEqual((await loadPersistedAppConfig()).appsGateways.find((gateway) => gateway.id === id), { ...entry, onQuit: "leave" });
  await removeAppsGateway(id);
});

test("an owned entry is skipped when its binary path, forwarder key or quit rule is present and malformed", () => {
  for (const overrides of [{ binaryPath: "" }, { binaryPath: 5 }, { forwarderKeyId: "" }, { forwarderKeyId: 7 }, { onQuit: "never" }, { onQuit: null }]) {
    assert.deepEqual(parseAppsGateways([ownedEntry(overrides)]), [], JSON.stringify(overrides));
  }
});

test("an owned entry is skipped when its state folder is not the one its id names", () => {
  assert.deepEqual(parseAppsGateways([ownedEntry({ stateDir: path.join(DATADIR, "apps-gateways", "6f1c2a4e-8b3d-4c5e-9f7a-000000000000") })]), []);
  assert.deepEqual(parseAppsGateways([ownedEntry({ stateDir: path.join(os.tmpdir(), ownedId) })]), []);
});

test("an owned entry without a state folder is skipped, not read as remote", () => {
  const { stateDir: _stateDir, ...noStateDir } = ownedEntry();
  assert.deepEqual(parseAppsGateways([noStateDir]), []);
});

test("an entry with a mode this version does not know is skipped, and one with no mode is remote", () => {
  assert.deepEqual(parseAppsGateways([{ id: "later", mode: "local", name: "Later", url: "https://later.example.test" }]), []);
  assert.deepEqual(parseAppsGateways([{ id: "plain", name: "Plain", url: "https://plain.example.test" }]), [
    { id: "plain", mode: "remote", name: "Plain", url: "https://plain.example.test" }
  ]);
});

test("a state folder is accepted for a delete only directly under the gateways folder", () => {
  assert.doesNotThrow(() => assertAppsGatewayStateDir(appsGatewayStateDir(ownedId)));
  for (const outside of [
    path.join(DATADIR, "apps-gateways"),
    path.join(DATADIR, "apps-gateways", ".."),
    path.join(DATADIR, "apps-gateways", "../../x"),
    path.join(DATADIR, "apps-gateways", ownedId, "nested"),
    path.join(DATADIR, "apps-gateways", "config.sqlite"),
    path.join(DATADIR, "apps-gateways", ownedId.toUpperCase()),
    path.join(os.tmpdir(), ownedId),
    os.homedir()
  ]) {
    assert.throws(() => assertAppsGatewayStateDir(outside), /apps-gateways/, outside);
  }
});

test("an owned record without a state folder is refused and nothing is stored", async () => {
  const before = await loadPersistedAppConfig();
  const { stateDir: _stateDir, ...withoutStateDir } = ownedEntry({ url: "http://127.0.0.1:18089" });

  await assert.rejects(addOwnedAppsGateway(withoutStateDir), /was not accepted/);

  assert.deepEqual((await loadPersistedAppConfig()).appsGateways, before.appsGateways);
});

test("removing a remote gateway deletes its versions, events, supervisors and turn, and nothing of another", async () => {
  const { appsGatewayTurnKey, loadPersistedRuntimeState, replacePersistedRuntimeState } = await import("@llmr/core/config/config-repository.ts");
  const { readActiveAppsGatewayVersion, readAppsGatewayEvents, recordAppsGatewayEvent, writeAppsGatewayVersion } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/versions.ts");
  const { addAppsGatewaySupervisor, listAppsGatewaySupervisors } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/supervisors.ts");
  const asOperator = async () => ({ actor: { kind: "operator" }, basis: "admin" });
  const document = {
    adminGroups: [],
    autoIncludeBuiltinModels: true,
    drainSeconds: 25,
    extra: {},
    listen: { host: "0.0.0.0", port: 8080, publicUrl: "https://gw.example.test" },
    oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr", clientSecretRef: "env:GATEWAY_SECRET_OIDC", issuer: "https://id.example.com" },
    session: { jwtSecretRefs: ["env:GATEWAY_SECRET_JWT"], ttlHours: 8 },
    store: { postgresUrlRef: "env:GATEWAY_SECRET_POSTGRES" },
    upstream: { keyRef: "env:GATEWAY_SECRET_KEY", kind: "anthropic" }
  };
  const ids = [];
  for (const name of ["Gone", "Kept"]) {
    const id = (await addAppsGateway({ name, url: `https://${name.toLowerCase()}-${Date.now()}.example.test` })).at(-1).id;
    ids.push(id);
    await writeAppsGatewayVersion(id, document);
    await recordAppsGatewayEvent(id, { action: "claim", actor: { kind: "remote-supervisor", name: "edge" }, at: new Date().toISOString(), outcome: "took a turn", version: 1 });
    await addAppsGatewaySupervisor(id, "edge", asOperator);
    await replacePersistedRuntimeState(appsGatewayTurnKey(id), { supervisor: "edge" });
  }
  const [removed, other] = ids;
  await removeAppsGateway(removed, { refuseOwned: true });

  assert.equal((await loadAppConfig()).appsGateways.some(({ id }) => id === removed), false);
  assert.equal(await readActiveAppsGatewayVersion(removed), undefined);
  assert.deepEqual(await readAppsGatewayEvents(removed, 10), []);
  assert.deepEqual(await listAppsGatewaySupervisors(removed), []);
  assert.equal(await loadPersistedRuntimeState(appsGatewayTurnKey(removed)), undefined);

  assert.equal((await readActiveAppsGatewayVersion(other)).number, 1);
  assert.deepEqual((await readAppsGatewayEvents(other, 10)).map(({ action }) => action), ["supervisor-add", "claim"]);
  assert.equal((await listAppsGatewaySupervisors(other)).length, 1);
  assert.deepEqual(await loadPersistedRuntimeState(appsGatewayTurnKey(other)), { supervisor: "edge" });
  await removeAppsGateway(other);
});

const remoteDocument = {
  adminGroups: [],
  autoIncludeBuiltinModels: true,
  drainSeconds: 25,
  extra: {},
  listen: { host: "0.0.0.0", port: 8080, publicUrl: "https://gw.example.test" },
  oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr", clientSecretRef: "env:GATEWAY_SECRET_OIDC", issuer: "https://id.example.com" },
  session: { jwtSecretRefs: ["env:GATEWAY_SECRET_JWT"], ttlHours: 8 },
  store: { postgresUrlRef: "env:GATEWAY_SECRET_POSTGRES" },
  upstream: { keyRef: "env:GATEWAY_SECRET_KEY", kind: "anthropic" }
};

test("removing a stored remote entry the loader skips deletes its versions, events, supervisors and turn with it", async () => {
  const { randomUUID } = await import("node:crypto");
  const { appsGatewayTurnKey, insertPersistedAppsGatewaySupervisor, loadPersistedAppsGatewaySupervisors, loadPersistedRuntimeState, replacePersistedRuntimeState } = await import("@llmr/core/config/config-repository.ts");
  const { readActiveAppsGatewayVersion, readAppsGatewayEvents, recordAppsGatewayEvent, writeAppsGatewayVersion } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/versions.ts");
  const id = randomUUID();
  await updatePersistedAppConfig((current) => ({ ...current, appsGateways: [...(current?.appsGateways ?? []), { id, url: "https://nameless-remote.example.test" }] }));
  assert.equal((await loadAppConfig()).appsGateways.some((gateway) => gateway.id === id), false);
  await writeAppsGatewayVersion(id, remoteDocument);
  await recordAppsGatewayEvent(id, { action: "claim", actor: { kind: "remote-supervisor", name: "edge" }, at: new Date().toISOString(), outcome: "took a turn", version: 1 });
  await insertPersistedAppsGatewaySupervisor({ createdAt: new Date().toISOString(), gatewayId: id, name: "edge", tokenSha256: "f".repeat(64) });
  await replacePersistedRuntimeState(appsGatewayTurnKey(id), { supervisor: "edge" });

  await removeAppsGateway(id, { refuseOwned: true });

  assert.equal((await loadPersistedAppConfig()).appsGateways.some((gateway) => gateway.id === id), false);
  assert.equal(await readActiveAppsGatewayVersion(id), undefined);
  assert.deepEqual(await readAppsGatewayEvents(id, 10), []);
  assert.deepEqual(await loadPersistedAppsGatewaySupervisors(id), []);
  assert.equal(await loadPersistedRuntimeState(appsGatewayTurnKey(id)), undefined);
});

test("a remote remove whose record write fails after its data went says so, and a second remove finishes it", async (t) => {
  const { readActiveAppsGatewayVersion, writeAppsGatewayVersion } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/versions.ts");
  const id = (await addAppsGateway({ name: "Half", url: `https://half-${Date.now()}.example.test` })).at(-1).id;
  await writeAppsGatewayVersion(id, remoteDocument);
  const database = createBetterSqliteDatabase(APP_CONFIG_DB_FILE);
  t.after(() => database.close());
  database.exec("CREATE TRIGGER zz_config BEFORE UPDATE ON app_config BEGIN SELECT RAISE(ABORT, 'planted config write failure'); END;");

  const error = await removeAppsGateway(id).then(() => undefined, (rejected) => rejected);
  database.exec("DROP TRIGGER zz_config");

  assert.equal(error?.message, "This gateway's data is removed, but its record could not be. Remove it again to finish.");
  assert.match(String(error.cause), /planted config write failure/);
  assert.equal(await readActiveAppsGatewayVersion(id), undefined);
  assert.ok((await loadAppConfig()).appsGateways.some((gateway) => gateway.id === id));
  await removeAppsGateway(id);
  assert.equal((await loadAppConfig()).appsGateways.some((gateway) => gateway.id === id), false);
});

test("the plain remove of an owned gateway refuses before it deletes any of its versions or events", async () => {
  const { randomUUID } = await import("node:crypto");
  const { appsGatewaySecretRef, deleteAppsGatewayData, readAppsGatewayEvents, recordAppsGatewayEvent, readActiveAppsGatewayVersion, writeAppsGatewayVersion } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/versions.ts");
  const id = randomUUID();
  await addOwnedAppsGateway({ id, mode: "owned", name: "Owned", stateDir: appsGatewayStateDir(id), url: `http://127.0.0.1:${20000 + Math.floor(Math.random() * 20000)}` });
  const ref = (name) => appsGatewaySecretRef(id, name);
  await writeAppsGatewayVersion(id, {
    adminGroups: [],
    autoIncludeBuiltinModels: true,
    drainSeconds: 25,
    extra: {},
    listen: { host: "127.0.0.1", port: 8080 },
    oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr", clientSecretRef: ref("a"), issuer: "https://id.example.com" },
    session: { jwtSecretRefs: [ref("b")], ttlHours: 8 },
    store: { postgresUrlRef: ref("c") },
    upstream: { kind: "llmr" }
  });
  await recordAppsGatewayEvent(id, { action: "start", actor: { kind: "operator" }, at: new Date().toISOString(), outcome: "started", version: 1 });

  await assert.rejects(removeAppsGateway(id, { refuseOwned: true }), /Remove it from its Process section/);

  assert.equal((await readActiveAppsGatewayVersion(id)).number, 1);
  assert.equal((await readAppsGatewayEvents(id, 10)).length, 1);
  await deleteAppsGatewayData(id);
  await removeAppsGateway(id);
});

test("a record at a host LLMR_APPS_GATEWAY_HTTP_HOSTS lists is listed with it, skipped without it with one warning that names the gateway, the host and the variable, and nothing stored changes", async (t) => {
  const { readActiveAppsGatewayVersion, readAppsGatewayEvents, writeAppsGatewayVersion } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/versions.ts");
  withEnv(t, { LLMR_APPS_GATEWAY_HTTP_HOSTS: "gateway" });
  const { id } = (await addAppsGateway({ name: "Compose", url: "http://gateway:8080/" })).at(-1);
  t.after(async () => {
    process.env.LLMR_APPS_GATEWAY_HTTP_HOSTS = "gateway";
    await removeAppsGateway(id);
  });
  const document = {
    adminGroups: ["admins"],
    autoIncludeBuiltinModels: true,
    drainSeconds: 25,
    extra: {},
    listen: { host: "0.0.0.0", port: 8080, publicUrl: "https://gw.example.test" },
    oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr", clientSecretRef: "env:GATEWAY_SECRET_OIDC", issuer: "https://id.example.com" },
    session: { jwtSecretRefs: ["env:GATEWAY_SECRET_JWT"], ttlHours: 8 },
    store: { postgresUrlRef: "env:GATEWAY_SECRET_POSTGRES" },
    upstream: { keyRef: "env:GATEWAY_SECRET_KEY", kind: "anthropic" }
  };
  await writeAppsGatewayVersion(id, document);
  assert.equal((await loadAppConfig()).appsGateways.find((gateway) => gateway.id === id)?.url, "http://gateway:8080");
  const stored = { config: await loadPersistedAppConfig(), events: await readAppsGatewayEvents(id, 50) };

  delete process.env.LLMR_APPS_GATEWAY_HTTP_HOSTS;
  const warn = t.mock.method(console, "warn", () => {});
  assert.equal((await loadAppConfig()).appsGateways.some((gateway) => gateway.id === id), false);
  await loadAppConfig();
  const warned = warn.mock.calls.map(({ arguments: [message] }) => String(message)).filter((message) => message.includes("Compose"));
  assert.equal(warned.length, 1, warned.join("\n"));
  assert.equal(warned[0], '[config] The stored gateway "Compose" is skipped: its address is plain http to gateway, which LLMR_APPS_GATEWAY_HTTP_HOSTS does not list.');
  warn.mock.restore();
  assert.deepEqual((await readActiveAppsGatewayVersion(id)).document, document);
  assert.deepEqual({ config: await loadPersistedAppConfig(), events: await readAppsGatewayEvents(id, 50) }, stored);

  process.env.LLMR_APPS_GATEWAY_HTTP_HOSTS = "gateway";
  assert.equal((await loadAppConfig()).appsGateways.find((gateway) => gateway.id === id)?.url, "http://gateway:8080");
});
