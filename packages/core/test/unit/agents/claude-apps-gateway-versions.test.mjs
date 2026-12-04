import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import test from "node:test";
import {
  deletePersistedSecretsWithPrefix,
  insertPersistedAppsGatewayEvent,
  insertPersistedAppsGatewayVersion,
  loadPersistedSecret,
  replacePersistedSecret
} from "@llmr/core/config/config-repository.ts";
import { appsGatewayVersionSha256, renderAppsGatewayConfig } from "@llmr/core/agents/claude-apps-gateway/supervisor/document.ts";
import {
  appsGatewaySecretRef,
  deleteAppsGatewayData,
  deleteAppsGatewaySecrets,
  readActiveAppsGatewayVersion,
  readAppsGatewayEvents,
  recordAppsGatewayEvent,
  writeAppsGatewayVersion
} from "@llmr/core/agents/claude-apps-gateway/supervisor/versions.ts";

function documentFor(gatewayId) {
  return {
    adminGroups: ["authors"],
    autoIncludeBuiltinModels: true,
    drainSeconds: 25,
    extra: {},
    listen: { host: "127.0.0.1", port: 8787 },
    oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr-client", clientSecretRef: appsGatewaySecretRef(gatewayId, "oidc-client-secret"), issuer: "https://id.example.com" },
    session: { jwtSecretRefs: [appsGatewaySecretRef(gatewayId, "jwt-secret")], ttlHours: 8 },
    store: { postgresUrlRef: appsGatewaySecretRef(gatewayId, "postgres-url") },
    upstream: { kind: "llmr" }
  };
}

function event(action, at, extra = {}) {
  return { action, actor: { kind: "operator" }, at, outcome: "ok", ...extra };
}

function renderedSha256(document) {
  return createHash("sha256").update(renderAppsGatewayConfig(document, { llmrBaseUrl: "http://llmr.invalid" }).yaml).digest("hex");
}

test("a version written and read back equals the document, and its sha256 is that of the file rendered at the fixed hash address", async () => {
  const gatewayId = randomUUID();
  const document = documentFor(gatewayId);
  const sha256 = renderedSha256(document);
  const written = await writeAppsGatewayVersion(gatewayId, document);
  assert.deepEqual(written, { number: 1, sha256 });
  assert.deepEqual(await readActiveAppsGatewayVersion(gatewayId), { document, number: 1, sha256 });
  assert.equal(await readActiveAppsGatewayVersion(randomUUID()), undefined);
});

test("a version stores the document's typed fields only", async () => {
  const gatewayId = randomUUID();
  const document = documentFor(gatewayId);
  await writeAppsGatewayVersion(gatewayId, { ...document, clientSecret: "draft-secret", oidc: { ...document.oidc, clientSecret: "nested-secret" } });
  assert.deepEqual((await readActiveAppsGatewayVersion(gatewayId)).document, document);
});

test("a gateway id holding a colon has no secret prefix", async () => {
  const id = `${randomUUID()}:x`;
  assert.throws(() => appsGatewaySecretRef(id, "jwt-secret"), /colon|:/);
  await assert.rejects(deleteAppsGatewaySecrets(id), /colon|:/);
  await assert.rejects(deleteAppsGatewayData(id), /colon|:/);
});

test("a second write of version 1 for the same gateway fails", async () => {
  const gatewayId = randomUUID();
  await writeAppsGatewayVersion(gatewayId, documentFor(gatewayId));
  await assert.rejects(writeAppsGatewayVersion(gatewayId, documentFor(gatewayId)), /already has version 1/);
  const otherId = randomUUID();
  await writeAppsGatewayVersion(otherId, documentFor(otherId));
});

test("deleting a gateway's secrets leaves another gateway's secrets and an admin key's secret alone", async () => {
  const gatewayId = randomUUID();
  const otherId = randomUUID();
  const longerId = `${gatewayId}ab`;
  const adminRef = `apps-gateway-admin-key:${randomUUID()}`;
  await replacePersistedSecret(appsGatewaySecretRef(gatewayId, "jwt-secret"), "mine-1");
  await replacePersistedSecret(appsGatewaySecretRef(gatewayId, "postgres-url"), "mine-2");
  await replacePersistedSecret(appsGatewaySecretRef(otherId, "jwt-secret"), "other");
  await replacePersistedSecret(appsGatewaySecretRef(longerId, "jwt-secret"), "longer");
  await replacePersistedSecret(adminRef, "admin");
  await deleteAppsGatewaySecrets(gatewayId);
  assert.equal(await loadPersistedSecret(appsGatewaySecretRef(gatewayId, "jwt-secret")), undefined);
  assert.equal(await loadPersistedSecret(appsGatewaySecretRef(gatewayId, "postgres-url")), undefined);
  assert.equal(await loadPersistedSecret(appsGatewaySecretRef(otherId, "jwt-secret")), "other");
  assert.equal(await loadPersistedSecret(appsGatewaySecretRef(longerId, "jwt-secret")), "longer");
  assert.equal(await loadPersistedSecret(adminRef), "admin");
});

test("a gateway id holding _ or % deletes only its own secrets, as a plain prefix and not a pattern", async () => {
  const base = randomUUID();
  const underscoreId = `${base}_1`;
  const percentId = `${base}%`;
  const lookalikes = [appsGatewaySecretRef(`${base}x1`, "jwt-secret"), appsGatewaySecretRef(`${base}yy`, "jwt-secret")];
  for (const ref of lookalikes) await replacePersistedSecret(ref, "lookalike");
  await replacePersistedSecret(appsGatewaySecretRef(underscoreId, "jwt-secret"), "underscore");
  await replacePersistedSecret(appsGatewaySecretRef(percentId, "jwt-secret"), "percent");
  await deleteAppsGatewaySecrets(underscoreId);
  await deleteAppsGatewayData(percentId);
  assert.equal(await loadPersistedSecret(appsGatewaySecretRef(underscoreId, "jwt-secret")), undefined);
  assert.equal(await loadPersistedSecret(appsGatewaySecretRef(percentId, "jwt-secret")), undefined);
  for (const ref of lookalikes) assert.equal(await loadPersistedSecret(ref), "lookalike", ref);
});

test("events read back newest first and only for their gateway", async () => {
  const gatewayId = randomUUID();
  const otherId = randomUUID();
  await recordAppsGatewayEvent(gatewayId, event("create", "2026-12-03T00:00:00.000Z", { version: 1 }));
  await recordAppsGatewayEvent(otherId, event("start", "2026-12-03T00:00:01.000Z"));
  await recordAppsGatewayEvent(gatewayId, event("start", "2026-12-03T00:00:02.000Z", {
    actor: { email: "a@example.com", kind: "person", sub: "s-1" },
    version: 1
  }));
  await recordAppsGatewayEvent(gatewayId, event("restart", "2026-12-03T00:00:03.000Z", { actor: { kind: "supervisor" }, outcome: "exited 1" }));
  assert.deepEqual(await readAppsGatewayEvents(gatewayId, 10), [
    event("restart", "2026-12-03T00:00:03.000Z", { actor: { kind: "supervisor" }, outcome: "exited 1" }),
    event("start", "2026-12-03T00:00:02.000Z", { actor: { email: "a@example.com", kind: "person", sub: "s-1" }, version: 1 }),
    event("create", "2026-12-03T00:00:00.000Z", { version: 1 })
  ]);
  assert.deepEqual((await readAppsGatewayEvents(gatewayId, 2)).map((item) => item.action), ["restart", "start"]);
});

test("events that share one time read back newest written first", async () => {
  const gatewayId = randomUUID();
  const at = "2026-12-03T00:00:00.000Z";
  for (const action of ["create", "start", "stop", "restart"]) await recordAppsGatewayEvent(gatewayId, event(action, at));
  assert.deepEqual((await readAppsGatewayEvents(gatewayId, 10)).map((item) => item.action), ["restart", "stop", "start", "create"]);
});

test("deleting a gateway's data removes its versions, secrets and events except its remove event, and nothing of another", async () => {
  const gatewayId = randomUUID();
  const otherId = randomUUID();
  for (const id of [gatewayId, otherId]) {
    await writeAppsGatewayVersion(id, documentFor(id));
    await replacePersistedSecret(appsGatewaySecretRef(id, "jwt-secret"), `secret-${id}`);
    await recordAppsGatewayEvent(id, event("create", "2026-12-03T00:00:00.000Z", { version: 1 }));
  }
  await recordAppsGatewayEvent(gatewayId, event("remove", "2026-12-03T00:00:05.000Z"));
  await deleteAppsGatewayData(gatewayId);
  assert.equal(await readActiveAppsGatewayVersion(gatewayId), undefined);
  assert.equal(await loadPersistedSecret(appsGatewaySecretRef(gatewayId, "jwt-secret")), undefined);
  assert.deepEqual(await readAppsGatewayEvents(gatewayId, 10), [event("remove", "2026-12-03T00:00:05.000Z")]);
  assert.equal((await readActiveAppsGatewayVersion(otherId))?.number, 1);
  assert.equal(await loadPersistedSecret(appsGatewaySecretRef(otherId, "jwt-secret")), `secret-${otherId}`);
  assert.equal((await readAppsGatewayEvents(otherId, 10)).length, 1);
  await writeAppsGatewayVersion(gatewayId, documentFor(gatewayId));
});

function anthropicDocumentFor(gatewayId) {
  return { ...documentFor(gatewayId), upstream: { apiKeyRef: appsGatewaySecretRef(gatewayId, "upstream-api-key"), kind: "anthropic" } };
}

function plantVersion(gatewayId, documentJson, sha256) {
  return insertPersistedAppsGatewayVersion({ createdAt: new Date().toISOString(), documentJson, gatewayId, number: 1, sha256, state: "active" });
}

test("an anthropic upstream's extra value is not stored, and its key's ref is", async () => {
  const gatewayId = randomUUID();
  const document = anthropicDocumentFor(gatewayId);
  await writeAppsGatewayVersion(gatewayId, { ...document, upstream: { ...document.upstream, apiKey: "sk-draft-value" } });
  assert.deepEqual((await readActiveAppsGatewayVersion(gatewayId)).document, document);
});

test("a stored version that does not parse, or is not a document, cannot be read, naming the gateway and the version", async () => {
  for (const documentJson of ["{", JSON.stringify({ hello: "world" })]) {
    const gatewayId = randomUUID();
    await plantVersion(gatewayId, documentJson, "0".repeat(64));
    await assert.rejects(readActiveAppsGatewayVersion(gatewayId), (error) => {
      assert.ok(error.message.includes(gatewayId) && /version 1\b/.test(error.message), error.message);
      assert.ok(error.cause instanceof Error, documentJson);
      return true;
    });
  }
});

test("a stored version whose document no longer gives its hash cannot be read", async () => {
  const gatewayId = randomUUID();
  const document = documentFor(gatewayId);
  await plantVersion(gatewayId, JSON.stringify({ ...document, adminGroups: ["intruders"] }), appsGatewayVersionSha256(document));
  await assert.rejects(readActiveAppsGatewayVersion(gatewayId), /does not match its hash/);
});

test("a version is refused when a secret ref is not one of this gateway's own, naming the field and not the ref", async () => {
  const gatewayId = randomUUID();
  const otherRef = appsGatewaySecretRef(randomUUID(), "x");
  const fields = [
    ["oidc.clientSecretRef", (document, ref) => ({ ...document, oidc: { ...document.oidc, clientSecretRef: ref } })],
    ["session.jwtSecretRefs[0]", (document, ref) => ({ ...document, session: { jwtSecretRefs: [ref], ttlHours: 8 } })],
    ["store.postgresUrlRef", (document, ref) => ({ ...document, store: { postgresUrlRef: ref } })],
    ["upstream.apiKeyRef", (document, ref) => ({ ...document, upstream: { apiKeyRef: ref, kind: "anthropic" } })]
  ];
  for (const [field, withRef] of fields) {
    for (const ref of [otherRef, "apps-gateway-admin-key:planted", "forwarder-key", `apps-gateway-secret:${gatewayId}:`]) {
      await assert.rejects(writeAppsGatewayVersion(gatewayId, withRef(anthropicDocumentFor(gatewayId), ref)), (error) => {
        assert.ok(error.message.includes(field) && !error.message.includes(ref), `${field} ${error.message}`);
        return true;
      });
    }
  }
  const { apiKeyRef: _ref, ...noRef } = anthropicDocumentFor(gatewayId).upstream;
  await assert.rejects(writeAppsGatewayVersion(gatewayId, { ...documentFor(gatewayId), upstream: noRef }), /upstream\.apiKeyRef/);
  assert.equal(await readActiveAppsGatewayVersion(gatewayId), undefined);
});

test("an event whose actor does not parse or whose action is unknown is skipped with a warning, and the rest read back", async (t) => {
  const gatewayId = randomUUID();
  await recordAppsGatewayEvent(gatewayId, event("create", "2026-12-03T00:00:00.000Z"));
  await insertPersistedAppsGatewayEvent(gatewayId, { action: "start", actorJson: "{", at: "2026-12-03T00:00:01.000Z", outcome: "ok" });
  await insertPersistedAppsGatewayEvent(gatewayId, { action: "explode", actorJson: "{\"kind\":\"operator\"}", at: "2026-12-03T00:00:02.000Z", outcome: "ok" });
  await recordAppsGatewayEvent(gatewayId, event("stop", "2026-12-03T00:00:03.000Z"));
  const warn = t.mock.method(console, "warn", () => {});
  assert.deepEqual(await readAppsGatewayEvents(gatewayId, 10), [event("stop", "2026-12-03T00:00:03.000Z"), event("create", "2026-12-03T00:00:00.000Z")]);
  assert.equal(warn.mock.callCount(), 2);
  for (const call of warn.mock.calls) {
    assert.match(call.arguments.join(" "), new RegExp(`event \\d+ .*${gatewayId}`));
  }
});

test("an event history's limit must be a whole number from 1", async () => {
  for (const limit of [0, -1, 1.5, Number.NaN]) {
    await assert.rejects(readAppsGatewayEvents(randomUUID(), limit), /limit must be a whole number from 1/, String(limit));
  }
});

test("secrets are deleted by a prefix that holds a character outside the basic plane", async () => {
  const prefix = `apps-gateway-secret:${randomUUID()}\u{1F600}:`;
  await replacePersistedSecret(`${prefix}jwt-secret`, "emoji");
  await deletePersistedSecretsWithPrefix(prefix);
  assert.equal(await loadPersistedSecret(`${prefix}jwt-secret`), undefined);
});

test("an empty prefix deletes no secret", async () => {
  const ref = appsGatewaySecretRef(randomUUID(), "jwt-secret");
  await replacePersistedSecret(ref, "kept");
  await assert.rejects(deletePersistedSecretsWithPrefix(""), /prefix/);
  assert.equal(await loadPersistedSecret(ref), "kept");
});
