import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { reserveLoopbackPort } from "../../support/loopback-listener.mjs";
import { testTempRoot } from "../../support/test-temp-dir.mjs";

// The modules that read the home are imported once it is set, because a bundled file is given a home of its own at load.
const home = mkdtempSync(path.join(testTempRoot, "apps-gateway-remote-config-"));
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
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/remote-config.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/registry.ts")),
    ...(await import("@llmr/core/agents/claude-apps-gateway/supervisor/versions.ts")),
    ...(await import("@llmr/core/config/config.ts")),
    ...(await import("@llmr/core/config/config-repository.ts")),
    ...(await import("@llmr/core/config/constants.ts"))
  };
  assert.ok(path.resolve(core.APP_CONFIG_DB_FILE).startsWith(home), "the config database lives in this file's home");
});

const publisher = { actor: { email: "p@example.com", kind: "person", sub: "s-1" }, basis: "gateway-down" };
const resolve = async (act) => {
  assert.equal(act, "publish");
  return publisher;
};

function remoteDocument(overrides = {}) {
  return {
    adminGroups: ["admins"],
    autoIncludeBuiltinModels: true,
    drainSeconds: 25,
    extra: {},
    listen: { host: "0.0.0.0", port: 8080, publicUrl: "https://gw.example.test" },
    oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr", clientSecretRef: "env:GATEWAY_SECRET_OIDC", issuer: "https://idp.example.com" },
    session: { jwtSecretRefs: ["env:GATEWAY_SECRET_JWT"], ttlHours: 8 },
    store: { postgresUrlRef: "env:GATEWAY_SECRET_POSTGRES" },
    upstream: { keyRef: "env:GATEWAY_SECRET_KEY", kind: "anthropic" },
    ...overrides
  };
}

async function remoteGateway(t) {
  const { id } = (await core.addAppsGateway({ name: `Remote ${randomUUID()}`, url: `https://gw-${randomUUID()}.example.test` })).at(-1);
  t.after(() => core.removeAppsGateway(id));
  return id;
}

test("a remote gateway's first config is version 1, active, with a create event by the publisher", async (t) => {
  const id = await remoteGateway(t);
  const version = await core.createAppsGatewayRemoteConfig(id, remoteDocument(), resolve);
  assert.equal(version.number, 1);
  assert.equal(version.state, "active");
  assert.deepEqual(version.document, remoteDocument());
  const events = await core.readAppsGatewayEvents(id, 10);
  assert.deepEqual(events, [{ action: "create", actor: publisher.actor, at: events[0].at, basis: "gateway-down", outcome: "Created version 1.", version: 1 }]);
});

test("a remote gateway that has a version gets no second first config", async (t) => {
  const id = await remoteGateway(t);
  await core.createAppsGatewayRemoteConfig(id, remoteDocument(), resolve);
  await assert.rejects(core.createAppsGatewayRemoteConfig(id, remoteDocument(), resolve), { message: "This gateway has a config already." });
});

test("an owned gateway, an unlisted one, and a record whose id is not a lower-case UUID get no remote config", async (t) => {
  const id = randomUUID();
  await core.addOwnedAppsGateway({ id, mode: "owned", name: "Owned", stateDir: core.appsGatewayStateDir(id), url: `http://127.0.0.1:${40000 + Math.floor(Math.random() * 1000)}` });
  t.after(() => core.removeAppsGateway(id));
  await assert.rejects(core.createAppsGatewayRemoteConfig(id, remoteDocument(), resolve), { message: "LLM Router runs this gateway, so its config is made when it is created." });
  await assert.rejects(core.createAppsGatewayRemoteConfig(randomUUID(), remoteDocument(), resolve), { message: "This gateway is not listed." });
  const odd = "Remote-ONE";
  await core.updatePersistedAppConfig((current) => ({ ...current, appsGateways: [...(current?.appsGateways ?? []), { id: odd, mode: "remote", name: "Odd", url: `https://odd-${randomUUID()}.example.test` }] }));
  t.after(() => core.removeAppsGateway(odd));
  await assert.rejects(core.createAppsGatewayRemoteConfig(odd, remoteDocument(), resolve), { message: "Remove this gateway and add it again." });
  assert.deepEqual(await core.listAppsGatewayVersions(odd), []);
});

test("a remote config names its secrets by variable, never by a reference of LLM Router's store", async (t) => {
  const id = await remoteGateway(t);
  const stored = core.appsGatewaySecretRef(id, "oidc-client-secret-0123456789abcdef");
  await assert.rejects(core.createAppsGatewayRemoteConfig(id, remoteDocument({ oidc: { ...remoteDocument().oidc, clientSecretRef: stored } }), resolve), {
    message: "the gateway's oidc.clientSecretRef must name a variable as env:GATEWAY_SECRET_<NAME>: a remote gateway's secrets live on its own machine"
  });
  assert.deepEqual(await core.listAppsGatewayVersions(id), []);
});

test("a remote config's upstream is not LLM Router at its own address", async (t) => {
  const id = await remoteGateway(t);
  await assert.rejects(core.createAppsGatewayRemoteConfig(id, remoteDocument({ upstream: { kind: "llmr" } }), resolve), {
    message: "the gateway's upstream cannot be LLM Router at its own address: name the address the gateway's machine reaches it at"
  });
});

test("a remote config's issuer and public address are https, or http on loopback, and the public address is given", async (t) => {
  const id = await remoteGateway(t);
  await assert.rejects(core.createAppsGatewayRemoteConfig(id, remoteDocument({ oidc: { ...remoteDocument().oidc, issuer: "http://idp.example.com" } }), resolve), {
    message: "the gateway's oidc.issuer must be an https address, or http on a loopback address"
  });
  await assert.rejects(core.createAppsGatewayRemoteConfig(id, remoteDocument({ listen: { host: "0.0.0.0", port: 8080, publicUrl: "http://gw.example.com" } }), resolve), {
    message: "the gateway's listen.publicUrl must be an https address, or http on a loopback address"
  });
  await assert.rejects(core.createAppsGatewayRemoteConfig(id, remoteDocument({ listen: { host: "127.0.0.1", port: 8080 } }), resolve), {
    message: "the gateway's listen.publicUrl is needed: other machines reach a remote gateway at it"
  });
  const loopback = await core.createAppsGatewayRemoteConfig(id, remoteDocument({ oidc: { ...remoteDocument().oidc, issuer: "http://127.0.0.1:9000" } }), resolve);
  assert.equal(loopback.number, 1);
});

test("a remote config needs the publisher a publish needs, and a refusal writes nothing", async (t) => {
  const id = await remoteGateway(t);
  const refuse = async () => {
    throw new Error("Sign in to this gateway as an admin to publish.");
  };
  await assert.rejects(core.createAppsGatewayRemoteConfig(id, remoteDocument(), refuse), { message: "Sign in to this gateway as an admin to publish." });
  assert.deepEqual(await core.listAppsGatewayVersions(id), []);
  assert.deepEqual(await core.readAppsGatewayEvents(id, 10), []);
});

test("a create whose event cannot be written leaves no version", async (t) => {
  const id = await remoteGateway(t);
  // An actor that stringifies to nothing breaks the event's NOT NULL actor column.
  await assert.rejects(core.createAppsGatewayRemoteConfig(id, remoteDocument(), async () => ({ ...publisher, actor: undefined })));
  assert.deepEqual(await core.listAppsGatewayVersions(id), []);
  assert.deepEqual(await core.readAppsGatewayEvents(id, 10), []);
});

test("a create and its gateway's remove go one after the other, so no version outlives the record", async () => {
  for (let round = 0; round < 20; round += 1) {
    const { id } = (await core.addAppsGateway({ name: `Remote ${randomUUID()}`, url: `https://gw-${randomUUID()}.example.test` })).at(-1);
    let removal;
    const created = core.createAppsGatewayRemoteConfig(id, remoteDocument(), async () => {
      removal = core.removeAppsGateway(id);
      return publisher;
    });
    await assert.rejects(created, { message: "This gateway is not listed." });
    await removal;
    assert.deepEqual(await core.listAppsGatewayVersions(id), [], `round ${round}`);
  }
});

test("two creates at once write one version and refuse the other", async (t) => {
  const id = await remoteGateway(t);
  const results = await Promise.allSettled([core.createAppsGatewayRemoteConfig(id, remoteDocument(), resolve), core.createAppsGatewayRemoteConfig(id, remoteDocument(), resolve)]);
  assert.deepEqual(results.map(({ reason, status }) => status === "fulfilled" ? "created" : reason.message).sort(), ["This gateway has a config already.", "created"]);
  assert.deepEqual((await core.listAppsGatewayVersions(id)).map(({ number, state }) => ({ number, state })), [{ number: 1, state: "active" }]);
});

// Over the RPC: a listed remote gateway whose address refuses connections, and nobody signed in.
async function remoteRecord(t) {
  const gateway = (await core.addAppsGateway({ name: `Remote ${randomUUID()}`, url: `http://127.0.0.1:${await reserveLoopbackPort()}` })).at(-1);
  t.after(() => core.removeAppsGateway(gateway.id));
  return { gateway, target: async () => ({ gateway, session: undefined }) };
}

function configRequest(gatewayId) {
  return {
    fields: {
      adminGroups: ["admins"],
      autoIncludeBuiltinModels: true,
      drainSeconds: 25,
      extra: {},
      listen: { host: "0.0.0.0", port: 8080 },
      oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr", groupsClaim: "roles", issuer: "https://idp.example.com" },
      publicUrl: "https://gw.example.test",
      ttlHours: 8
    },
    gatewayId,
    names: { clientSecret: "GATEWAY_SECRET_OIDC", jwtSecret: "GATEWAY_SECRET_JWT", postgresUrl: "GATEWAY_SECRET_POSTGRES", upstreamApiKey: "GATEWAY_SECRET_KEY" },
    upstream: { kind: "anthropic" }
  };
}

test("the RPC's create keeps the groups claim", async (t) => {
  const { gateway, target } = await remoteRecord(t);
  const version = await core.createAppsGatewayRemoteConfigRecord(configRequest(gateway.id), target);
  assert.equal(version.document.oidc.groupsClaim, "roles");
});

test("the RPC's create refuses a request of the wrong shape by its field, and writes nothing", async (t) => {
  const cases = [
    ["a name that is a number", (r) => { r.names.clientSecret = 5; }, /oidc\.clientSecretRef must name a variable/],
    ["a name that is a list of one name", (r) => { r.names.postgresUrl = ["GATEWAY_SECRET_POSTGRES"]; }, /store\.postgresUrlRef must name a variable/],
    ["a name that is an object", (r) => { r.names.jwtSecret = { toString: () => "GATEWAY_SECRET_JWT" }; }, /session\.jwtSecretRefs\[0\] must name a variable/],
    ["no admin groups", (r) => { delete r.fields.adminGroups; }, /The gateway's adminGroups must be a list of strings\.$/],
    ["admin groups that are a string", (r) => { r.fields.adminGroups = "admins"; }, /The gateway's adminGroups must be a list of strings\.$/],
    ["no allowed groups", (r) => { delete r.fields.oidc.allowedGroups; }, /The gateway's oidc\.allowedGroups must be a list of strings\.$/],
    ["extra that is null", (r) => { r.fields.extra = null; }, /The gateway's extra must be a JSON object\.$/],
    ["a listen host with a line break", (r) => { r.fields.listen.host = "0.0.0.0\nadmin: true"; }, /listen\.host must be a host name or an IP address/],
    ["a listen host with a space", (r) => { r.fields.listen.host = "gw internal"; }, /listen\.host must be a host name or an IP address/],
    ["an LLM Router address with credentials", (r) => { r.upstream = { baseUrl: "https://user:pass@llmr.example.com", kind: "llmr-at" }; }, /upstream\.baseUrl must not carry a user name or password/],
    ["LLM Router at its own address", (r) => { r.upstream = { kind: "llmr" }; }, /A remote gateway's upstream is Anthropic's API, or LLM Router at an address/]
  ];
  for (const [label, change, refusal] of cases) {
    const { gateway, target } = await remoteRecord(t);
    const request = configRequest(gateway.id);
    change(request);
    await assert.rejects(core.createAppsGatewayRemoteConfigRecord(request, target), refusal, label);
    assert.deepEqual(await core.listAppsGatewayVersions(gateway.id), [], label);
  }
  const { gateway, target } = await remoteRecord(t);
  const named = configRequest(gateway.id);
  named.fields.listen.host = "gateway.internal";
  named.upstream = { baseUrl: "https://llmr.example.com", kind: "llmr-at" };
  assert.equal((await core.createAppsGatewayRemoteConfigRecord(named, target)).number, 1);
});
