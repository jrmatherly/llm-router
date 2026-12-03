import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { loadPersistedSecret, replacePersistedSecret } from "@llmr/core/config/config-repository.ts";
import { appsGatewayVersionSha256 } from "@llmr/core/agents/claude-apps-gateway/supervisor/document.ts";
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
    listen: { host: "127.0.0.1", port: 8787 },
    oidc: { clientId: "llmr-client", clientSecretRef: appsGatewaySecretRef(gatewayId, "oidc-client-secret"), issuer: "https://id.example.com" },
    session: { jwtSecretRef: appsGatewaySecretRef(gatewayId, "jwt-secret") },
    store: { postgresUrlRef: appsGatewaySecretRef(gatewayId, "postgres-url") },
    upstream: { kind: "llmr" }
  };
}

function event(action, at, extra = {}) {
  return { action, actor: { kind: "operator" }, at, outcome: "ok", ...extra };
}

test("a version written and read back equals the document, and its sha256 is that of the rendered file", async () => {
  const gatewayId = randomUUID();
  const document = documentFor(gatewayId);
  const written = await writeAppsGatewayVersion(gatewayId, document);
  assert.deepEqual(written, { number: 1, sha256: appsGatewayVersionSha256(document) });
  assert.deepEqual(await readActiveAppsGatewayVersion(gatewayId), { document, number: 1, sha256: appsGatewayVersionSha256(document) });
  assert.equal(await readActiveAppsGatewayVersion(randomUUID()), undefined);
});

test("a second write of version 1 for the same gateway fails", async () => {
  const gatewayId = randomUUID();
  await writeAppsGatewayVersion(gatewayId, documentFor(gatewayId));
  await assert.rejects(writeAppsGatewayVersion(gatewayId, documentFor(gatewayId)), /already has version 1/);
  await writeAppsGatewayVersion(randomUUID(), documentFor(gatewayId));
});

test("deleting a gateway's secrets leaves another gateway's secrets and an admin key's secret alone", async () => {
  const gatewayId = randomUUID();
  const otherId = randomUUID();
  const adminRef = `apps-gateway-admin-key:${randomUUID()}`;
  await replacePersistedSecret(appsGatewaySecretRef(gatewayId, "jwt-secret"), "mine-1");
  await replacePersistedSecret(appsGatewaySecretRef(gatewayId, "postgres-url"), "mine-2");
  await replacePersistedSecret(appsGatewaySecretRef(otherId, "jwt-secret"), "other");
  await replacePersistedSecret(adminRef, "admin");
  await deleteAppsGatewaySecrets(gatewayId);
  assert.equal(await loadPersistedSecret(appsGatewaySecretRef(gatewayId, "jwt-secret")), undefined);
  assert.equal(await loadPersistedSecret(appsGatewaySecretRef(gatewayId, "postgres-url")), undefined);
  assert.equal(await loadPersistedSecret(appsGatewaySecretRef(otherId, "jwt-secret")), "other");
  assert.equal(await loadPersistedSecret(adminRef), "admin");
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

test("deleting a gateway's data removes its versions, secrets and events but its remove event, and nothing of another", async () => {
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
