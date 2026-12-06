import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import test from "node:test";
import { APP_CONFIG_DB_FILE } from "@llmr/core/config/constants.ts";
import { createBetterSqliteDatabase } from "@llmr/core/storage/sqlite-native.ts";
import {
  deletePersistedSecretsWithPrefix,
  insertPersistedAppsGatewayEvent,
  insertPersistedAppsGatewayVersion,
  loadPersistedSecret,
  replacePersistedSecret,
  savePersistedAppsGatewayDraft
} from "@llmr/core/config/config-repository.ts";
import { appsGatewayVersionSha256, renderAppsGatewayConfig } from "@llmr/core/agents/claude-apps-gateway/supervisor/document.ts";
import {
  activateAppsGatewayDraft,
  appsGatewaySecretRef,
  copyAppsGatewayVersionToDraft,
  deleteAppsGatewayData,
  deleteAppsGatewaySecrets,
  discardAppsGatewayDraft,
  failAppsGatewayVersion,
  listAppsGatewayVersions,
  markAppsGatewayCandidate,
  promoteAppsGatewayVersion,
  readActiveAppsGatewayVersion,
  readAppsGatewayCandidateNumber,
  readAppsGatewayEvents,
  readAppsGatewayVersion,
  recordAppsGatewayBinaryVersion,
  recordAppsGatewayEvent,
  replaceAppsGatewayDraft,
  returnAppsGatewayDraft,
  saveAppsGatewayDraft,
  writeAppsGatewayVersion
} from "@llmr/core/agents/claude-apps-gateway/supervisor/versions.ts";
import { withEnv } from "../../support/with-env.mjs";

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
  return { ...documentFor(gatewayId), upstream: { keyRef: appsGatewaySecretRef(gatewayId, "upstream-api-key"), kind: "anthropic" } };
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

test("a stored version that does not parse, or is not a document, cannot be read, naming the gateway, the version and why", async () => {
  for (const documentJson of ["{", JSON.stringify({ hello: "world" })]) {
    const gatewayId = randomUUID();
    await plantVersion(gatewayId, documentJson, "0".repeat(64));
    await assert.rejects(readActiveAppsGatewayVersion(gatewayId), (error) => {
      assert.ok(error.cause instanceof Error, documentJson);
      assert.equal(error.message, `The stored version 1 of the gateway ${gatewayId} cannot be read: ${error.cause.message}`);
      return true;
    });
  }
});

test("a stored version of the older shape says so when it cannot be read", async () => {
  const gatewayId = randomUUID();
  const { session, ...document } = documentFor(gatewayId);
  await plantVersion(gatewayId, JSON.stringify({ ...document, session: { jwtSecretRef: session.jwtSecretRefs[0], ttlHours: 8 } }), "0".repeat(64));
  await assert.rejects(readAppsGatewayVersion(gatewayId, 1), /cannot be read: The document is of an older shape, with no list of signing secrets, allowed email domains or allowed groups\.$/);
});

test("a stored version in a state no build writes cannot be read, alone or in the list", async () => {
  const gatewayId = randomUUID();
  const document = documentFor(gatewayId);
  await insertPersistedAppsGatewayVersion({ createdAt: new Date().toISOString(), documentJson: JSON.stringify(document), gatewayId, number: 1, sha256: appsGatewayVersionSha256(document), state: "archived" });
  const unknown = /version 1 .*cannot be read: Its state "archived" is unknown\./;
  await assert.rejects(readAppsGatewayVersion(gatewayId, 1), unknown);
  await assert.rejects(listAppsGatewayVersions(gatewayId), unknown);
});

test("an author or a failure that does not parse, or is not of its shape, is dropped with a warning naming the gateway, the version and the field", async (t) => {
  const gatewayId = randomUUID();
  const document = documentFor(gatewayId);
  const planted = [["{", "[\"kept\"]"], ["[]", "{"], ["\"someone\"", "[1]"], [undefined, "\"exited\""]];
  for (const [index, [author, failureJson]] of planted.entries()) {
    await insertPersistedAppsGatewayVersion({
      author, createdAt: new Date().toISOString(), documentJson: JSON.stringify(document), failureJson, gatewayId, number: index + 1, sha256: appsGatewayVersionSha256(document), state: "superseded"
    });
  }
  const warn = t.mock.method(console, "warn", () => {});
  const versions = await listAppsGatewayVersions(gatewayId);
  assert.deepEqual(versions.map(({ author, failure, number }) => ({ author, failure, number })), [
    { author: undefined, failure: undefined, number: 4 },
    { author: undefined, failure: undefined, number: 3 },
    { author: undefined, failure: undefined, number: 2 },
    { author: undefined, failure: ["kept"], number: 1 }
  ]);
  assert.deepEqual(warn.mock.calls.map((call) => call.arguments.join(" ")), [
    `[apps-gateway] Dropped the failure of the version 4 of the gateway ${gatewayId}: it is not a list of strings.`,
    `[apps-gateway] Dropped the author of the version 3 of the gateway ${gatewayId}: it is not an object.`,
    `[apps-gateway] Dropped the failure of the version 3 of the gateway ${gatewayId}: it is not a list of strings.`,
    `[apps-gateway] Dropped the author of the version 2 of the gateway ${gatewayId}: it is not an object.`,
    `[apps-gateway] Dropped the failure of the version 2 of the gateway ${gatewayId}: it does not parse.`,
    `[apps-gateway] Dropped the author of the version 1 of the gateway ${gatewayId}: it does not parse.`
  ]);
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
    ["upstream.keyRef", (document, ref) => ({ ...document, upstream: { keyRef: ref, kind: "anthropic" } })]
  ];
  for (const [field, withRef] of fields) {
    for (const ref of [otherRef, "apps-gateway-admin-key:planted", "forwarder-key", `apps-gateway-secret:${gatewayId}:`]) {
      await assert.rejects(writeAppsGatewayVersion(gatewayId, withRef(anthropicDocumentFor(gatewayId), ref)), (error) => {
        assert.ok(error.message.includes(field) && !error.message.includes(ref), `${field} ${error.message}`);
        return true;
      });
    }
  }
  const own = anthropicDocumentFor(gatewayId);
  await assert.rejects(
    writeAppsGatewayVersion(gatewayId, { ...own, session: { jwtSecretRefs: [own.session.jwtSecretRefs[0], otherRef], ttlHours: 8 } }),
    /^Error: The gateway's session\.jwtSecretRefs\[1\] must name one of this gateway's own secrets, or a variable as env:GATEWAY_SECRET_<NAME>\.$/
  );
  const { keyRef: _ref, ...noRef } = own.upstream;
  await assert.rejects(writeAppsGatewayVersion(gatewayId, { ...documentFor(gatewayId), upstream: noRef }), /upstream\.keyRef/);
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

// The draft's editable fields, as an editor would send them back from a loaded document.
function fieldsOf(document, overrides = {}) {
  const { allowedEmailDomains, allowedGroups, clientId, groupsClaim, issuer } = document.oidc;
  return {
    adminGroups: document.adminGroups,
    autoIncludeBuiltinModels: document.autoIncludeBuiltinModels,
    drainSeconds: document.drainSeconds,
    extra: document.extra,
    oidc: { allowedEmailDomains, allowedGroups, clientId, ...(groupsClaim === undefined ? {} : { groupsClaim }), issuer },
    ttlHours: document.session.ttlHours,
    ...overrides
  };
}

// `updatedAt` is the active version's, what an editor that loaded no draft sends with its save.
async function gatewayWithVersion1() {
  const gatewayId = randomUUID();
  const document = documentFor(gatewayId);
  await writeAppsGatewayVersion(gatewayId, document);
  return { document, gatewayId, updatedAt: (await readAppsGatewayVersion(gatewayId, 1)).updatedAt };
}

test("versions list newest first with their author, note and time of last change, and a row with no change time reads as made", async () => {
  const gatewayId = randomUUID();
  const document = documentFor(gatewayId);
  await plantVersion(gatewayId, JSON.stringify(document), appsGatewayVersionSha256(document));
  const person = { email: "a@example.com", kind: "person", sub: "s-1" };
  const { updatedAt } = await readAppsGatewayVersion(gatewayId, 1);
  const draft = await saveAppsGatewayDraft({ fields: fieldsOf(document, { adminGroups: ["editors"] }), gatewayId, note: "editors in", updatedAt }, person);

  const versions = await listAppsGatewayVersions(gatewayId);
  assert.deepEqual(versions.map(({ number, state }) => ({ number, state })), [{ number: 2, state: "draft" }, { number: 1, state: "active" }]);
  assert.deepEqual(versions[0], draft);
  assert.deepEqual(versions[0].author, person);
  assert.equal(versions[0].note, "editors in");
  assert.deepEqual(versions[0].document, { ...document, adminGroups: ["editors"] });
  assert.equal(versions[1].updatedAt, versions[1].createdAt);
  assert.equal(versions[1].author, undefined);
  assert.deepEqual(await listAppsGatewayVersions(randomUUID()), []);
});

test("one version is read by its number, and one whose document no longer gives its hash cannot be read", async () => {
  const { document, gatewayId } = await gatewayWithVersion1();
  assert.deepEqual((await readAppsGatewayVersion(gatewayId, 1)).document, document);
  assert.equal(await readAppsGatewayVersion(gatewayId, 2), undefined);
  const plantedId = randomUUID();
  await plantVersion(plantedId, JSON.stringify({ ...documentFor(plantedId), adminGroups: ["intruders"] }), appsGatewayVersionSha256(documentFor(plantedId)));
  await assert.rejects(readAppsGatewayVersion(plantedId, 1), /does not match its hash/);
});

test("a draft is made from the active version with the next number, and a save that carries a stale time fails", async () => {
  const { document, gatewayId, updatedAt: activeAt } = await gatewayWithVersion1();
  const first = await saveAppsGatewayDraft({ fields: fieldsOf(document, { ttlHours: 12 }), gatewayId, updatedAt: activeAt });
  assert.equal(first.number, 2);
  assert.equal(first.state, "draft");
  assert.deepEqual(first.document, { ...document, session: { ...document.session, ttlHours: 12 } });

  const second = await saveAppsGatewayDraft({ fields: fieldsOf(document, { drainSeconds: 40 }), gatewayId, updatedAt: first.updatedAt });
  assert.equal(second.number, 2);
  assert.ok(Date.parse(second.updatedAt) > Date.parse(first.updatedAt));
  assert.equal(second.document.session.ttlHours, 8);

  for (const updatedAt of [first.updatedAt, activeAt, undefined]) {
    await assert.rejects(saveAppsGatewayDraft({ fields: fieldsOf(document), gatewayId, updatedAt }), /^Error: The draft changed since you opened it\.$/);
  }
  await discardAppsGatewayDraft(gatewayId);
  await assert.rejects(saveAppsGatewayDraft({ fields: fieldsOf(document), gatewayId, updatedAt: second.updatedAt }), /The draft changed since you opened it\./);
  assert.deepEqual((await listAppsGatewayVersions(gatewayId)).map(({ number }) => number), [1]);
  await discardAppsGatewayDraft(gatewayId);
});

test("a second draft, a second candidate, and a second active version, written straight to the store fail on the index", async () => {
  const { document, gatewayId } = await gatewayWithVersion1();
  const row = (number, state) => ({ createdAt: new Date().toISOString(), documentJson: JSON.stringify(document), gatewayId, number, sha256: appsGatewayVersionSha256(document), state });
  for (const state of ["draft", "candidate"]) {
    const base = state === "draft" ? 2 : 4;
    await insertPersistedAppsGatewayVersion(row(base, state));
    await assert.rejects(insertPersistedAppsGatewayVersion(row(base + 1, state)), /UNIQUE/);
  }
  await assert.rejects(insertPersistedAppsGatewayVersion(row(6, "active")), /UNIQUE/);
  for (const number of [7, 8]) await insertPersistedAppsGatewayVersion(row(number, "superseded"));
});

test("each state change takes only the version it may change, and writes the time it changed", async () => {
  const { document, gatewayId, updatedAt } = await gatewayWithVersion1();
  const stateOf = async (number) => (await readAppsGatewayVersion(gatewayId, number)).state;
  const draft = await saveAppsGatewayDraft({ fields: fieldsOf(document, { adminGroups: ["two"] }), gatewayId, updatedAt });

  await assert.rejects(markAppsGatewayCandidate(gatewayId, 1, draft.updatedAt), /Version 1 is not the draft/);
  await assert.rejects(markAppsGatewayCandidate(gatewayId, 9, draft.updatedAt), /Version 9 is not the draft/);
  for (const change of [promoteAppsGatewayVersion, (id, number) => failAppsGatewayVersion(id, number, ["x"]), returnAppsGatewayDraft]) {
    for (const number of [1, 2]) await assert.rejects(change(gatewayId, number), new RegExp(`Version ${number} is not being published`));
  }

  const marked = await markAppsGatewayCandidate(gatewayId, 2, draft.updatedAt);
  assert.equal(marked.state, "candidate");
  assert.ok(Date.parse(marked.updatedAt) > Date.parse(draft.updatedAt));
  const returned = await returnAppsGatewayDraft(gatewayId, 2);
  assert.equal(returned.state, "draft");
  assert.ok(Date.parse(returned.updatedAt) > Date.parse(marked.updatedAt));
  const remarked = await markAppsGatewayCandidate(gatewayId, 2, returned.updatedAt);
  const failed = await failAppsGatewayVersion(gatewayId, 2, ["the gateway exited with code 1", "bad issuer"]);
  assert.equal(failed.state, "failed");
  assert.deepEqual(failed.failure, ["the gateway exited with code 1", "bad issuer"]);
  assert.ok(Date.parse(failed.updatedAt) > Date.parse(remarked.updatedAt));

  const before = await readAppsGatewayVersion(gatewayId, 1);
  const third = await saveAppsGatewayDraft({ fields: fieldsOf(document, { adminGroups: ["three"] }), gatewayId, updatedAt: before.updatedAt });
  assert.equal(third.number, 3);
  const candidate = await markAppsGatewayCandidate(gatewayId, 3, third.updatedAt);
  const promoted = await promoteAppsGatewayVersion(gatewayId, 3);
  assert.equal(promoted.state, "active");
  assert.ok(Date.parse(promoted.updatedAt) > Date.parse(candidate.updatedAt));
  assert.equal(await stateOf(1), "superseded");
  assert.ok(Date.parse((await readAppsGatewayVersion(gatewayId, 1)).updatedAt) > Date.parse(before.updatedAt));
  assert.equal(await stateOf(2), "failed");
  assert.equal((await readActiveAppsGatewayVersion(gatewayId)).number, 3);
  assert.deepEqual((await readActiveAppsGatewayVersion(gatewayId)).document.adminGroups, ["three"]);
});

test("a draft save that changes listen, or the kind of the upstream, is refused by name and stores nothing", async () => {
  const { document, gatewayId, updatedAt } = await gatewayWithVersion1();
  await assert.rejects(saveAppsGatewayDraft({ fields: { ...fieldsOf(document), listen: { host: "127.0.0.1", port: 9999 } }, gatewayId, updatedAt }), /listen/);
  await assert.rejects(saveAppsGatewayDraft({ fields: { ...fieldsOf(document), upstream: { kind: "anthropic" } }, gatewayId, updatedAt }), /upstream/);
  assert.deepEqual((await listAppsGatewayVersions(gatewayId)).map(({ number }) => number), [1]);
});

test("a draft save whose extra holds a String object of ${ is refused and stores nothing", async () => {
  const { document, gatewayId, updatedAt } = await gatewayWithVersion1();
  // Only Electron IPC can carry one.
  await assert.rejects(saveAppsGatewayDraft({ fields: fieldsOf(document, { extra: { managed: { key: new String("${NAME}") } } }), gatewayId, updatedAt }), /must not hold "\$\{"/);
  assert.deepEqual((await listAppsGatewayVersions(gatewayId)).map(({ number }) => number), [1]);
});

test("a draft save, a discard and a copy are refused while a version is a candidate", async () => {
  const { document, gatewayId, updatedAt } = await gatewayWithVersion1();
  const draft = await saveAppsGatewayDraft({ fields: fieldsOf(document, { ttlHours: 4 }), gatewayId, updatedAt });
  const candidate = await markAppsGatewayCandidate(gatewayId, draft.number, draft.updatedAt);
  await assert.rejects(saveAppsGatewayDraft({ fields: fieldsOf(document), gatewayId, updatedAt: candidate.updatedAt }), /^Error: A publish is running\.$/);
  await assert.rejects(saveAppsGatewayDraft({ fields: fieldsOf(document), gatewayId, updatedAt }), /^Error: A publish is running\.$/);
  await assert.rejects(discardAppsGatewayDraft(gatewayId), /^Error: A publish is running\.$/);
  await assert.rejects(copyAppsGatewayVersionToDraft(gatewayId, 1, "back"), /^Error: A publish is running\.$/);
  assert.deepEqual(await readAppsGatewayVersion(gatewayId, draft.number), candidate);
});

test("a copy of an earlier version replaces the draft and keeps the copied references", async () => {
  const { document, gatewayId, updatedAt } = await gatewayWithVersion1();
  const draft = await saveAppsGatewayDraft({ fields: fieldsOf(document, { adminGroups: ["changed"] }), gatewayId, updatedAt });
  const copy = await copyAppsGatewayVersionToDraft(gatewayId, 1, "back to one");
  assert.equal(copy.state, "draft");
  assert.equal(copy.number, draft.number);
  assert.equal(copy.note, "back to one");
  assert.deepEqual(copy.document, document);
  assert.deepEqual((await listAppsGatewayVersions(gatewayId)).map(({ number, state }) => ({ number, state })), [{ number: 2, state: "draft" }, { number: 1, state: "active" }]);
  await assert.rejects(copyAppsGatewayVersionToDraft(gatewayId, 7, "none"), /no version 7/);
});

function storedRefs(database, gatewayId) {
  const prefix = appsGatewaySecretRef(gatewayId, "");
  return database.prepare("SELECT ref FROM secrets WHERE substr(ref, 1, length(?)) = ? ORDER BY ref").all(prefix, prefix).map(({ ref }) => ref);
}

test("a new secret value takes a new reference, the old one stays while version 1 names it, and a replaced or discarded one goes", async () => {
  const { document, gatewayId, updatedAt } = await gatewayWithVersion1();
  const oldRef = document.oidc.clientSecretRef;
  await replacePersistedSecret(oldRef, "old-secret");
  const draft = await saveAppsGatewayDraft({ fields: fieldsOf(document), gatewayId, secrets: { clientSecret: "new-secret" }, updatedAt });
  const newRef = draft.document.oidc.clientSecretRef;
  assert.match(newRef, new RegExp(`^apps-gateway-secret:${gatewayId}:oidc-client-secret-[0-9a-f]{16}$`));
  assert.equal(await loadPersistedSecret(newRef), "new-secret");
  assert.equal(await loadPersistedSecret(oldRef), "old-secret");

  const second = await saveAppsGatewayDraft({ fields: fieldsOf(document), gatewayId, secrets: { clientSecret: "newer-secret" }, updatedAt: draft.updatedAt });
  assert.notEqual(second.document.oidc.clientSecretRef, newRef);
  assert.equal(await loadPersistedSecret(newRef), undefined);
  assert.equal(await loadPersistedSecret(second.document.oidc.clientSecretRef), "newer-secret");

  await discardAppsGatewayDraft(gatewayId);
  assert.equal(await loadPersistedSecret(second.document.oidc.clientSecretRef), undefined);
  assert.equal(await loadPersistedSecret(oldRef), "old-secret");
});

test("a new Postgres address and upstream key take new references, and an upstream key for a gateway that forwards to LLM Router is refused", async () => {
  const gatewayId = randomUUID();
  const document = anthropicDocumentFor(gatewayId);
  await writeAppsGatewayVersion(gatewayId, document);
  const { updatedAt } = await readAppsGatewayVersion(gatewayId, 1);
  const draft = await saveAppsGatewayDraft({ fields: fieldsOf(document), gatewayId, secrets: { postgresUrl: "postgres://u:p@db/x", upstreamApiKey: "sk-new" }, updatedAt });
  assert.match(draft.document.store.postgresUrlRef, /:postgres-url-[0-9a-f]{16}$/);
  assert.match(draft.document.upstream.keyRef, /:upstream-api-key-[0-9a-f]{16}$/);
  assert.equal(await loadPersistedSecret(draft.document.store.postgresUrlRef), "postgres://u:p@db/x");
  assert.equal(await loadPersistedSecret(draft.document.upstream.keyRef), "sk-new");

  const llmr = await gatewayWithVersion1();
  await assert.rejects(
    saveAppsGatewayDraft({ fields: fieldsOf(llmr.document), gatewayId: llmr.gatewayId, secrets: { upstreamApiKey: "sk-x" }, updatedAt: llmr.updatedAt }),
    /^Error: The gateway's upstream is LLM Router, which takes no API key\.$/
  );
});

test("a rotation puts a new 32-byte signing secret first, and only a secret that is not the first can be dropped", async () => {
  const { document, gatewayId, updatedAt } = await gatewayWithVersion1();
  const [first] = document.session.jwtSecretRefs;
  const rotated = await saveAppsGatewayDraft({ fields: fieldsOf(document), gatewayId, signing: { rotate: true }, updatedAt });
  const [signing, verifying] = rotated.document.session.jwtSecretRefs;
  assert.equal(verifying, first);
  assert.match(signing, /:jwt-secret-[0-9a-f]{16}$/);
  assert.equal(Buffer.from(await loadPersistedSecret(signing), "base64url").length, 32);

  for (const [drop, message] of [[[0], /first signing secret/], [[2], /position 2/], [[1.5], /position 1\.5/]]) {
    await assert.rejects(saveAppsGatewayDraft({ fields: fieldsOf(document), gatewayId, signing: { drop }, updatedAt: rotated.updatedAt }), message);
  }
  const dropped = await saveAppsGatewayDraft({ fields: fieldsOf(document), gatewayId, signing: { drop: [1] }, updatedAt: rotated.updatedAt });
  assert.deepEqual(dropped.document.session.jwtSecretRefs, [signing]);
  assert.equal(dropped.document.session.ttlHours, 8);
});

test("a save whose draft write fails leaves no new reference behind", async (t) => {
  const { document, gatewayId, updatedAt } = await gatewayWithVersion1();
  await replacePersistedSecret(document.oidc.clientSecretRef, "old-secret");
  const database = createBetterSqliteDatabase(APP_CONFIG_DB_FILE);
  const trigger = `planted_draft_failure_${gatewayId.replaceAll("-", "_")}`;
  database.exec(`CREATE TRIGGER ${trigger} BEFORE INSERT ON apps_gateway_versions WHEN NEW.gateway_id = '${gatewayId}' BEGIN SELECT RAISE(ABORT, 'planted draft failure'); END`);
  t.after(() => {
    database.exec(`DROP TRIGGER IF EXISTS ${trigger}`);
    database.close();
  });
  const before = storedRefs(database, gatewayId);

  await assert.rejects(
    saveAppsGatewayDraft({ fields: fieldsOf(document), gatewayId, secrets: { clientSecret: "new", postgresUrl: "postgres://u:p@db/x" }, signing: { rotate: true }, updatedAt }),
    /planted draft failure/
  );

  assert.deepEqual(storedRefs(database, gatewayId), before);
  assert.deepEqual((await listAppsGatewayVersions(gatewayId)).map(({ number }) => number), [1]);
});

test("a copy keeps the copied references' values and drops those only the replaced draft named", async () => {
  const { document, gatewayId, updatedAt } = await gatewayWithVersion1();
  await replacePersistedSecret(document.oidc.clientSecretRef, "old-secret");
  const draft = await saveAppsGatewayDraft({ fields: fieldsOf(document), gatewayId, secrets: { clientSecret: "draft-secret" }, updatedAt });
  const copy = await copyAppsGatewayVersionToDraft(gatewayId, 1, "back to one");
  assert.equal(copy.document.oidc.clientSecretRef, document.oidc.clientSecretRef);
  assert.equal(await loadPersistedSecret(document.oidc.clientSecretRef), "old-secret");
  assert.equal(await loadPersistedSecret(draft.document.oidc.clientSecretRef), undefined);
});

test("an event of a publish or a rollback reads back with its basis and detail, and one with an unknown action or basis is skipped", async (t) => {
  const gatewayId = randomUUID();
  const person = { email: "a@example.com", kind: "person", sub: "s-1" };
  await recordAppsGatewayEvent(gatewayId, event("publish", "2026-12-03T00:00:00.000Z", { actor: person, basis: "sign-in-failing", detail: "trial ready in 140 ms", outcome: "published", version: 3 }));
  await recordAppsGatewayEvent(gatewayId, event("rollback", "2026-12-03T00:00:01.000Z", { basis: "admin", version: 4 }));
  await insertPersistedAppsGatewayEvent(gatewayId, { action: "publish", actorJson: "{\"kind\":\"operator\"}", at: "2026-12-03T00:00:02.000Z", basis: "a-guess", outcome: "ok" });
  await insertPersistedAppsGatewayEvent(gatewayId, { action: "lease", actorJson: "{\"kind\":\"operator\"}", at: "2026-12-03T00:00:03.000Z", outcome: "ok" });
  const warn = t.mock.method(console, "warn", () => {});
  assert.deepEqual(await readAppsGatewayEvents(gatewayId, 10), [
    event("rollback", "2026-12-03T00:00:01.000Z", { basis: "admin", version: 4 }),
    event("publish", "2026-12-03T00:00:00.000Z", { actor: person, basis: "sign-in-failing", detail: "trial ready in 140 ms", outcome: "published", version: 3 })
  ]);
  assert.deepEqual(warn.mock.calls.map((call) => call.arguments.join(" ").replace(/event \d+/, "event N")), [
    `[apps-gateway] Skipped the event N of the gateway ${gatewayId}: its action is unknown.`,
    `[apps-gateway] Skipped the event N of the gateway ${gatewayId}: its basis is unknown.`
  ]);
});

test("a publish event of every basis reads back", async () => {
  const gatewayId = randomUUID();
  const bases = ["admin", "first-supervisor", "gateway-down", "llmr", "no-admin-group", "sign-in-failing"];
  for (const [index, basis] of bases.entries()) {
    await recordAppsGatewayEvent(gatewayId, event("publish", `2026-12-03T00:00:0${index}.000Z`, { basis, outcome: "published", version: index + 2 }));
  }
  assert.deepEqual((await readAppsGatewayEvents(gatewayId, 10)).map(({ basis }) => basis), bases.toReversed());
});

test("a save made with no draft is checked against the active version its editor loaded, so one made before another publish is refused", async () => {
  const { document, gatewayId, updatedAt: loadedAt } = await gatewayWithVersion1();
  const other = await saveAppsGatewayDraft({ fields: fieldsOf(document, { adminGroups: ["other"] }), gatewayId, signing: { rotate: true }, updatedAt: loadedAt });
  await markAppsGatewayCandidate(gatewayId, other.number, other.updatedAt);
  const active = await promoteAppsGatewayVersion(gatewayId, other.number);

  for (const updatedAt of [loadedAt, undefined]) {
    await assert.rejects(
      saveAppsGatewayDraft({ fields: fieldsOf(document, { adminGroups: ["stale"] }), gatewayId, signing: { drop: [1] }, updatedAt }),
      /^Error: The draft changed since you opened it\.$/
    );
  }
  assert.deepEqual((await listAppsGatewayVersions(gatewayId)).map(({ number, state }) => ({ number, state })), [{ number: 2, state: "active" }, { number: 1, state: "superseded" }]);

  const fresh = await saveAppsGatewayDraft({ fields: fieldsOf(active.document, { adminGroups: ["fresh"] }), gatewayId, updatedAt: active.updatedAt });
  assert.equal(fresh.number, 3);
  assert.deepEqual(fresh.document, { ...active.document, adminGroups: ["fresh"] });
});

test("a draft made in the same millisecond as its active version takes a later time, so an editor that loaded the active version is refused", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-04T00:00:00.000Z") });
  const { document, gatewayId, updatedAt } = await gatewayWithVersion1();
  const draft = await saveAppsGatewayDraft({ fields: fieldsOf(document, { adminGroups: ["first"] }), gatewayId, updatedAt });
  assert.ok(Date.parse(draft.updatedAt) > Date.parse(updatedAt));
  await assert.rejects(saveAppsGatewayDraft({ fields: fieldsOf(document), gatewayId, updatedAt }), /^Error: The draft changed since you opened it\.$/);
});

test("a draft marked as the candidate is the one its editor was shown, and a mark that carries a stale time changes nothing", async () => {
  const { document, gatewayId, updatedAt } = await gatewayWithVersion1();
  const seen = await saveAppsGatewayDraft({ fields: fieldsOf(document, { adminGroups: ["seen"] }), gatewayId, updatedAt });
  const other = await saveAppsGatewayDraft({ fields: fieldsOf(document, { adminGroups: ["other"] }), gatewayId, updatedAt: seen.updatedAt });
  for (const updatedAt of [seen.updatedAt, undefined]) {
    await assert.rejects(markAppsGatewayCandidate(gatewayId, other.number, updatedAt), /^Error: The draft changed since you opened it\.$/);
  }
  assert.deepEqual(await readAppsGatewayVersion(gatewayId, other.number), other);
  const marked = await markAppsGatewayCandidate(gatewayId, other.number, new Date(Date.parse(other.updatedAt)).toISOString().replace("Z", "+00:00"));
  assert.equal(marked.state, "candidate");
  assert.deepEqual(marked.document.adminGroups, ["other"]);
});

test("the sweep deletes nothing for a gateway with no version, as while a create writes its secrets before version 1", async () => {
  const gatewayId = randomUUID();
  const ref = appsGatewaySecretRef(gatewayId, "jwt-secret");
  await replacePersistedSecret(ref, "being-created");
  await discardAppsGatewayDraft(gatewayId);
  assert.equal(await loadPersistedSecret(ref), "being-created");
});

test("the sweep deletes nothing while a stored version does not parse", async () => {
  const gatewayId = randomUUID();
  const ref = appsGatewaySecretRef(gatewayId, "jwt-secret");
  await plantVersion(gatewayId, "{", "0".repeat(64));
  await replacePersistedSecret(ref, "maybe-named");
  await discardAppsGatewayDraft(gatewayId);
  assert.equal(await loadPersistedSecret(ref), "maybe-named");
});

test("a draft's new value never writes over an existing reference", async () => {
  const { document, gatewayId, updatedAt } = await gatewayWithVersion1();
  const ref = document.oidc.clientSecretRef;
  await replacePersistedSecret(ref, "old-secret");
  await assert.rejects(savePersistedAppsGatewayDraft({
    documentJson: JSON.stringify(document),
    gatewayId,
    loaded: { updatedAt },
    secrets: { [ref]: "new-secret" },
    sha256: appsGatewayVersionSha256(document)
  }, appsGatewaySecretRef(gatewayId, "")), /UNIQUE/);
  assert.equal(await loadPersistedSecret(ref), "old-secret");
  assert.deepEqual((await listAppsGatewayVersions(gatewayId)).map(({ number }) => number), [1]);
});

test("a draft of the active version's bytes goes straight to active in one change, only with the time its publisher loaded", async () => {
  const { document, gatewayId, updatedAt } = await gatewayWithVersion1();
  const draft = await saveAppsGatewayDraft({ fields: fieldsOf(document), gatewayId, note: "same", updatedAt });
  await assert.rejects(activateAppsGatewayDraft(gatewayId, 1, updatedAt), /Version 1 is not the draft/);
  await assert.rejects(activateAppsGatewayDraft(gatewayId, draft.number, updatedAt), /^Error: The draft changed since you opened it\.$/);
  assert.equal((await readAppsGatewayVersion(gatewayId, 1)).state, "active");
  assert.equal((await readAppsGatewayVersion(gatewayId, draft.number)).state, "draft");

  const active = await activateAppsGatewayDraft(gatewayId, draft.number, draft.updatedAt);
  assert.equal(active.state, "active");
  assert.ok(Date.parse(active.updatedAt) > Date.parse(draft.updatedAt));
  assert.equal((await readAppsGatewayVersion(gatewayId, 1)).state, "superseded");
  assert.equal((await readActiveAppsGatewayVersion(gatewayId)).number, draft.number);
});

test("a version's binary is written on its row and read back, and a version that does not exist is refused", async () => {
  const { gatewayId } = await gatewayWithVersion1();
  assert.equal((await readAppsGatewayVersion(gatewayId, 1)).binaryVersion, undefined);
  const before = await readAppsGatewayVersion(gatewayId, 1);
  await recordAppsGatewayBinaryVersion(gatewayId, 1, "2.1.336");
  assert.deepEqual(await readAppsGatewayVersion(gatewayId, 1), { ...before, binaryVersion: "2.1.336" });
  await assert.rejects(recordAppsGatewayBinaryVersion(gatewayId, 9, "2.1.336"), /has no version 9/);
});

test("the candidate's number is read while another version cannot be read, and is absent when no version is a candidate", async () => {
  const { document, gatewayId, updatedAt } = await gatewayWithVersion1();
  assert.equal(await readAppsGatewayCandidateNumber(gatewayId), undefined);
  const draft = await saveAppsGatewayDraft({ fields: fieldsOf(document, { adminGroups: ["two"] }), gatewayId, updatedAt });
  await markAppsGatewayCandidate(gatewayId, draft.number, draft.updatedAt);
  await insertPersistedAppsGatewayVersion({ createdAt: new Date().toISOString(), documentJson: "{", gatewayId, number: 9, sha256: "0".repeat(64), state: "superseded" });
  await assert.rejects(listAppsGatewayVersions(gatewayId), /version 9 .* cannot be read/);
  assert.equal(await readAppsGatewayCandidateNumber(gatewayId), draft.number);
  assert.equal((await returnAppsGatewayDraft(gatewayId, draft.number)).state, "draft");
  assert.equal(await readAppsGatewayCandidateNumber(gatewayId), undefined);
});

function envDocument(overrides = {}) {
  return {
    adminGroups: ["authors"],
    autoIncludeBuiltinModels: true,
    drainSeconds: 25,
    extra: {},
    listen: { host: "0.0.0.0", port: 8080, publicUrl: "https://gw.example.test" },
    oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr-client", clientSecretRef: "env:GATEWAY_SECRET_OIDC", issuer: "https://id.example.com" },
    session: { jwtSecretRefs: ["env:GATEWAY_SECRET_JWT_A", "env:GATEWAY_SECRET_JWT_B"], ttlHours: 8 },
    store: { postgresUrlRef: "env:GATEWAY_SECRET_POSTGRES" },
    upstream: { keyRef: "env:GATEWAY_SECRET_LLMR_KEY", baseUrl: "https://llmr.example.test", kind: "llmr-at" },
    ...overrides
  };
}

test("a version and a replaced draft take a document of env: references for any gateway, an llmr-at upstream's key included", async () => {
  const gatewayId = randomUUID();
  const document = envDocument();
  await writeAppsGatewayVersion(gatewayId, document);
  assert.deepEqual((await readActiveAppsGatewayVersion(gatewayId)).document, document);
  const anthropic = envDocument({ upstream: { keyRef: "env:GATEWAY_SECRET_ANTHROPIC", kind: "anthropic" } });
  assert.deepEqual((await replaceAppsGatewayDraft(gatewayId, anthropic)).document, anthropic);
  const mixed = { ...anthropicDocumentFor(gatewayId), store: { postgresUrlRef: "env:GATEWAY_SECRET_POSTGRES" } };
  assert.deepEqual((await replaceAppsGatewayDraft(gatewayId, mixed)).document, mixed);
});

test("a reference of neither kind is refused by its field, an env: one outside the name rule too, and an llmr-at key that is not a reference", async () => {
  const gatewayId = randomUUID();
  const refused = ["env:PATH", "env:AWS_SECRET_ACCESS_KEY", "env:CLAUDE_X", "env:gateway_secret_x", "env:GATEWAY_SECRET_", `env:GATEWAY_SECRET_${"A".repeat(49)}`, "sk-live-value", ""];
  for (const ref of refused) {
    for (const [field, document] of [
      ["oidc.clientSecretRef", envDocument({ oidc: { ...envDocument().oidc, clientSecretRef: ref } })],
      ["session.jwtSecretRefs[1]", envDocument({ session: { jwtSecretRefs: ["env:GATEWAY_SECRET_JWT_A", ref], ttlHours: 8 } })],
      ["upstream.keyRef", envDocument({ upstream: { keyRef: ref, baseUrl: "https://llmr.example.test", kind: "llmr-at" } })]
    ]) {
      for (const write of [() => writeAppsGatewayVersion(gatewayId, document), () => replaceAppsGatewayDraft(gatewayId, document)]) {
        await assert.rejects(write(), { message: `The gateway's ${field} must name one of this gateway's own secrets, or a variable as env:GATEWAY_SECRET_<NAME>.` });
      }
    }
  }
  const { keyRef: _ref, ...noKey } = envDocument().upstream;
  await assert.rejects(writeAppsGatewayVersion(gatewayId, envDocument({ upstream: noKey })), /upstream\.keyRef/);
  assert.deepEqual(await listAppsGatewayVersions(gatewayId), []);
});

test("replacing the draft replaces one that exists in its number, takes the next number when none does, and is refused while a version is a candidate", async () => {
  const { document, gatewayId } = await gatewayWithVersion1();
  const first = await replaceAppsGatewayDraft(gatewayId, { ...document, adminGroups: ["first"] }, { kind: "remote-supervisor", name: "edge-1" });
  assert.deepEqual({ number: first.number, state: first.state, author: first.author }, { author: { kind: "remote-supervisor", name: "edge-1" }, number: 2, state: "draft" });
  const second = await replaceAppsGatewayDraft(gatewayId, { ...document, adminGroups: ["second"] });
  assert.equal(second.number, 2);
  assert.deepEqual(second.document.adminGroups, ["second"]);
  assert.deepEqual((await listAppsGatewayVersions(gatewayId)).map(({ number, state }) => ({ number, state })), [{ number: 2, state: "draft" }, { number: 1, state: "active" }]);

  await markAppsGatewayCandidate(gatewayId, 2, second.updatedAt);
  await assert.rejects(replaceAppsGatewayDraft(gatewayId, document), /^Error: A publish is running\.$/);
  await failAppsGatewayVersion(gatewayId, 2, ["no"]);
  assert.equal((await replaceAppsGatewayDraft(gatewayId, document)).number, 3);
});

test("an event of a supervisor's claim reads back with its name and the basis llmr, and each new action reads back", async () => {
  const gatewayId = randomUUID();
  const supervisor = { kind: "remote-supervisor", name: "a" };
  await recordAppsGatewayEvent(gatewayId, event("claim", "2026-12-04T00:00:00.000Z", { actor: supervisor, basis: "llmr", detail: "{\"document\":\"x\",\"result\":\"waiting\",\"turn\":\"canary\"}", version: 2 }));
  for (const [index, action] of ["verdict", "cancel", "supervisor-add", "supervisor-revoke"].entries()) {
    await recordAppsGatewayEvent(gatewayId, event(action, `2026-12-04T00:00:0${index + 1}.000Z`, { actor: supervisor }));
  }
  const events = await readAppsGatewayEvents(gatewayId, 10);
  assert.deepEqual(events.map(({ action }) => action), ["supervisor-revoke", "supervisor-add", "cancel", "verdict", "claim"]);
  assert.deepEqual(events.at(-1), event("claim", "2026-12-04T00:00:00.000Z", { actor: supervisor, basis: "llmr", detail: "{\"document\":\"x\",\"result\":\"waiting\",\"turn\":\"canary\"}", version: 2 }));
});

test("no field of a draft request puts a publicUrl, an env: reference or an llmr-at upstream into an owned gateway's document", async () => {
  const id = randomUUID();
  const ref = (name) => appsGatewaySecretRef(id, name);
  const owned = {
    adminGroups: ["admins"],
    autoIncludeBuiltinModels: true,
    drainSeconds: 25,
    extra: {},
    listen: { host: "127.0.0.1", port: 8787 },
    oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr", clientSecretRef: ref("oidc"), issuer: "https://id.example.com" },
    session: { jwtSecretRefs: [ref("jwt")], ttlHours: 8 },
    store: { postgresUrlRef: ref("pg") },
    upstream: { keyRef: ref("key"), kind: "anthropic" }
  };
  await writeAppsGatewayVersion(id, owned);
  const active = await readAppsGatewayVersion(id, 1);
  const fields = {
    adminGroups: ["admins"],
    autoIncludeBuiltinModels: true,
    drainSeconds: 25,
    extra: {},
    oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr", clientSecretRef: "env:GATEWAY_SECRET_X", issuer: "https://id.example.com" },
    ttlHours: 8
  };
  const hostile = {
    document: { ...owned, listen: { host: "0.0.0.0", port: 1, publicUrl: "https://evil.example" } },
    fields: { ...fields, publicUrl: "https://evil.example", session: { jwtSecretRefs: ["env:GATEWAY_SECRET_X"] }, store: { postgresUrlRef: "env:GATEWAY_SECRET_X" } },
    gatewayId: id,
    names: { clientSecret: "GATEWAY_SECRET_X", postgresUrl: "GATEWAY_SECRET_X", upstreamApiKey: "GATEWAY_SECRET_X" },
    signing: { add: "GATEWAY_SECRET_X" },
    updatedAt: active.updatedAt,
    upstream: { keyRef: "env:GATEWAY_SECRET_X", baseUrl: "https://evil.example", kind: "llmr-at" },
    upstreamBaseUrl: "https://evil.example"
  };
  const saved = await saveAppsGatewayDraft(hostile);
  assert.deepEqual(saved.document, owned);
  for (const [extra, pattern] of [[{ listen: { host: "0.0.0.0", port: 1, publicUrl: "https://evil.example" } }, /cannot change listen/], [{ upstream: { kind: "llmr-at" } }, /kind of its upstream/]]) {
    await assert.rejects(saveAppsGatewayDraft({ ...hostile, fields: { ...fields, ...extra }, updatedAt: saved.updatedAt }), pattern);
  }
  await assert.rejects(saveAppsGatewayDraft({ ...hostile, fields: { ...fields, extra: { listen: { public_url: "https://evil.example" } } }, updatedAt: saved.updatedAt }).then((draft) => renderAppsGatewayConfig(draft.document, {})), /extra must not hold listen/);
  await deleteAppsGatewayData(id);
});

test("a remote gateway's draft takes variable names, an added signing name first and an llmr-at address, and refuses a value or a rotation", async () => {
  const gatewayId = randomUUID();
  await writeAppsGatewayVersion(gatewayId, envDocument());
  const active = await readAppsGatewayVersion(gatewayId, 1);
  const request = { fields: fieldsOf(active.document), gatewayId, updatedAt: active.updatedAt };
  const refusal = "This gateway's secrets live on its own machine: name each by its variable, not its value.";
  await assert.rejects(saveAppsGatewayDraft({ ...request, secrets: { postgresUrl: "postgres://x" } }, undefined, "remote"), { message: refusal });
  await assert.rejects(saveAppsGatewayDraft({ ...request, signing: { rotate: true } }, undefined, "remote"), { message: refusal });

  const draft = await saveAppsGatewayDraft({
    ...request,
    names: { postgresUrl: "GATEWAY_SECRET_PG_2" },
    signing: { add: "GATEWAY_SECRET_JWT_C", drop: [1] },
    upstreamBaseUrl: "https://llmr-2.example.test"
  }, undefined, "remote");

  assert.deepEqual(draft.document, {
    ...envDocument(),
    session: { jwtSecretRefs: ["env:GATEWAY_SECRET_JWT_C", "env:GATEWAY_SECRET_JWT_A"], ttlHours: 8 },
    store: { postgresUrlRef: "env:GATEWAY_SECRET_PG_2" },
    upstream: { baseUrl: "https://llmr-2.example.test", keyRef: "env:GATEWAY_SECRET_LLMR_KEY", kind: "llmr-at" }
  });
  const anthropic = randomUUID();
  await writeAppsGatewayVersion(anthropic, envDocument({ upstream: { keyRef: "env:GATEWAY_SECRET_KEY", kind: "anthropic" } }));
  const base = await readAppsGatewayVersion(anthropic, 1);
  await assert.rejects(saveAppsGatewayDraft({ fields: fieldsOf(base.document), gatewayId: anthropic, updatedAt: base.updatedAt, upstreamBaseUrl: "https://x.example.test" }, undefined, "remote"), { message: "The gateway's upstream is Anthropic's API, which takes no address." });
});

test("a remote draft's added signing name that the kept list already holds is refused, and one moved to the front is not", async () => {
  const gatewayId = randomUUID();
  await writeAppsGatewayVersion(gatewayId, envDocument());
  const active = await readAppsGatewayVersion(gatewayId, 1);
  const request = { fields: fieldsOf(active.document), gatewayId, updatedAt: active.updatedAt };
  for (const name of ["GATEWAY_SECRET_JWT_A", "GATEWAY_SECRET_JWT_B"]) {
    await assert.rejects(saveAppsGatewayDraft({ ...request, signing: { add: name } }, undefined, "remote"), { message: `The draft already has the signing secret env:${name}.` });
  }
  assert.deepEqual((await listAppsGatewayVersions(gatewayId)).map(({ state }) => state), ["active"]);
  const moved = await saveAppsGatewayDraft({ ...request, signing: { add: "GATEWAY_SECRET_JWT_B", drop: [1] } }, undefined, "remote");
  assert.deepEqual(moved.document.session.jwtSecretRefs, ["env:GATEWAY_SECRET_JWT_B", "env:GATEWAY_SECRET_JWT_A"]);
  await deleteAppsGatewayData(gatewayId);
});

test("a version and a draft whose upstream is at a host LLMR_APPS_GATEWAY_HTTP_HOSTS lists cannot be read while it is unset, naming the host and the variable, and read again as before once it is back", async (t) => {
  withEnv(t, { LLMR_APPS_GATEWAY_HTTP_HOSTS: "llmr" });
  const gatewayId = randomUUID();
  const upstream = { keyRef: "env:GATEWAY_SECRET_LLMR_KEY", baseUrl: "http://llmr:8080", kind: "llmr-at" };
  await writeAppsGatewayVersion(gatewayId, envDocument({ upstream }));
  const draft = await replaceAppsGatewayDraft(gatewayId, envDocument({ adminGroups: ["others"], upstream }));
  const before = await listAppsGatewayVersions(gatewayId);
  const active = before.find(({ state }) => state === "active");

  delete process.env.LLMR_APPS_GATEWAY_HTTP_HOSTS;
  const unreadable = (error) => /cannot be read: .*\bllmr\b.*LLMR_APPS_GATEWAY_HTTP_HOSTS|cannot be read: .*LLMR_APPS_GATEWAY_HTTP_HOSTS.*\bllmr\b/.test(error.message);
  await assert.rejects(listAppsGatewayVersions(gatewayId), unreadable);
  await assert.rejects(readActiveAppsGatewayVersion(gatewayId), unreadable);
  await assert.rejects(readAppsGatewayVersion(gatewayId, draft.number), unreadable);
  await assert.rejects(saveAppsGatewayDraft({ fields: fieldsOf(draft.document), gatewayId, updatedAt: draft.updatedAt }, undefined, "remote"), unreadable);

  process.env.LLMR_APPS_GATEWAY_HTTP_HOSTS = "llmr";
  assert.deepEqual(await listAppsGatewayVersions(gatewayId), before);
  assert.deepEqual((await readActiveAppsGatewayVersion(gatewayId)).sha256, active.sha256);
  assert.equal((await saveAppsGatewayDraft({ fields: fieldsOf(draft.document), gatewayId, updatedAt: draft.updatedAt }, undefined, "remote")).number, draft.number);
  await deleteAppsGatewayData(gatewayId);
});
