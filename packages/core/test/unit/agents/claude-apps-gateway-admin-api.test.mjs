import assert from "node:assert/strict";
import { createServer } from "node:http";
import path from "node:path";
import test from "node:test";
import {
  createAppsGatewayCap,
  deleteAppsGatewayCap,
  readAppsGatewayAudit,
  readAppsGatewayCaps,
  readAppsGatewaySpend
} from "@llmr/core/agents/claude-apps-gateway/admin-api.ts";
import { credentialEchoed, credentialInError } from "@llmr/core/agents/claude-apps-gateway/answer-shape.ts";
import { addAppsGateway, clearAppsGatewayAdminKey, removeAppsGateway, setAppsGatewayAdminKey } from "@llmr/core/config/config.ts";
import { APP_CONFIG_DB_FILE } from "@llmr/core/config/constants.ts";
import { createBetterSqliteDatabase } from "@llmr/core/storage/sqlite-native.ts";

const bearer = "access-1";
const storedKey = "stored-key-1";
const capsPath = "/v1/organizations/spend_limits";
const effectivePath = "/v1/organizations/spend_limits/effective";
const auditPath = "/v1/organizations/spend_limits/audit";
const costPath = "/v1/organizations/analytics/cost";
const notAdmin = "missing or invalid admin credentials";
const groupDraft = { amountCents: 50000, period: "monthly", pooledBudgetCents: 900000, scope: { groupId: "authors", type: "group" } };

const userCap = {
  amount: "12345",
  created_at: "2026-11-30T06:20:00.000Z",
  currency: "USD",
  id: "spl_a",
  period: "daily",
  scope: { type: "user", user_id: "sub-1" },
  type: "spend_limit",
  updated_at: "2026-11-30T06:20:00.000Z"
};
const groupCap = {
  amount: "50000",
  created_at: "2026-11-30T06:24:54.258Z",
  currency: "USD",
  id: "spl_b",
  period: "monthly",
  pooled_budget: { amount: "900000", currency: "USD", paused: false, period_to_date_spend: "0" },
  scope: { rbac_group_id: "authors", type: "rbac_group" },
  type: "spend_limit",
  updated_at: "2026-11-30T06:24:54.258Z"
};
const organizationCap = {
  amount: null,
  created_at: "2026-11-30T06:25:00.000Z",
  currency: "USD",
  id: "spl_c",
  period: "weekly",
  scope: { type: "organization" },
  type: "spend_limit",
  updated_at: "2026-11-30T06:25:00.000Z"
};
const capList = { data: [userCap, groupCap, organizationCap], first_id: "spl_a", has_more: false, last_id: "spl_c" };
const effectiveRows = {
  data: [
    {
      actor: { deleted: false, email_address: "kilgore@kilgore.trout", name: "Kilgore Trout", type: "user_actor", user_id: "sub-1" },
      amount: "50000",
      currency: "USD",
      groups: ["authors"],
      period: "monthly",
      period_to_date_spend: "0",
      scope: { type: "user", user_id: "sub-1" },
      source: { rbac_group_id: "authors", type: "rbac_group" },
      spend_limit_id: "spl_b"
    },
    {
      actor: { deleted: false, email_address: "eliot@rosewater.test", name: "Eliot Rosewater", type: "user_actor", user_id: "sub-2" },
      amount: null,
      currency: "USD",
      groups: [],
      period: "monthly",
      period_to_date_spend: "0",
      scope: { type: "user", user_id: "sub-2" },
      source: null,
      spend_limit_id: null
    }
  ],
  next_page: null
};
const { type: _userCapType, ...auditedUserCap } = userCap;
const { type: _groupCapType, ...auditedGroupCap } = groupCap;
const auditEvents = {
  data: [
    { action: "spend_limit.delete", actor: "oidc:sub-1", after: null, before: auditedUserCap, created_at: "2026-11-30T06:25:27.440Z", id: "5", reason: null, target_id: "spl_a", type: "audit_event" },
    { action: "spend_limit.upsert", actor: "admin-key:dev", after: auditedGroupCap, before: null, created_at: "2026-11-30T06:24:54.258Z", id: "4", reason: null, target_id: "spl_b", type: "audit_event" }
  ],
  has_more: true
};
const costReport = {
  data: [
    {
      cost: { amount: "125.000000", currency: "USD", list_amount: "125.000000", requests: null },
      ending_at: "2026-12-01T00:00:00Z",
      group: {},
      starting_at: "2026-11-30T00:00:00Z"
    }
  ],
  data_refreshed_at: "2026-11-30T06:00:00Z",
  has_more: false,
  next_page: null
};

test("a signed-in admin's bearer carries the call, and the answer says so", async (t) => {
  const { gateway, requests, session } = await setup(t, routes({ [`GET ${capsPath}`]: ok(capList) }), { key: storedKey });
  const result = await readAppsGatewayCaps(asTarget({ gateway, session }));
  assert.equal(result.state, "ok");
  assert.equal(result.via, "bearer");
  assert.equal(requests.length, 1);
  assert.equal(requests[0].authorization, `Bearer ${bearer}`);
  assert.equal(requests[0].apiKey, undefined);
});

test("with nobody signed in, the stored key carries the call", async (t) => {
  const { gateway, requests } = await setup(t, routes({ [`GET ${capsPath}`]: ok(capList) }), { key: storedKey });
  const result = await readAppsGatewayCaps(asTarget({ gateway, session: undefined }));
  assert.equal(result.state, "ok");
  assert.equal(result.via, "key");
  assert.equal(requests.length, 1);
  assert.equal(requests[0].apiKey, storedKey);
  assert.equal(requests[0].authorization, undefined);
});

test("a bearer the gateway answers with 401 falls back to the stored key", async (t) => {
  const { gateway, requests, session } = await setup(t, adminOnlyByKey(routes({ [`GET ${capsPath}`]: ok(capList) })), { key: storedKey });
  const result = await readAppsGatewayCaps(asTarget({ gateway, session }));
  assert.equal(result.state, "ok");
  assert.equal(result.via, "key");
  assert.equal(requests.length, 2);
  assert.equal(requests[0].authorization, `Bearer ${bearer}`);
  assert.equal(requests[1].authorization, undefined);
  assert.equal(requests[1].apiKey, storedKey);
});

test("a bearer the gateway answers with 401 and no stored key reads as not an admin, in the gateway's words", async (t) => {
  const { gateway, session } = await setup(t, adminOnlyByKey(routes({ [`GET ${capsPath}`]: ok(capList) })));
  assert.deepEqual(await readAppsGatewayCaps(asTarget({ gateway, session })), { message: notAdmin, reason: "not-admin", state: "unavailable" });
});

test("a key the gateway refuses reads as a refused key, in the gateway's words", async (t) => {
  const { gateway } = await setup(t, () => refusal(401, notAdmin), { key: storedKey });
  assert.deepEqual(await readAppsGatewayCaps(asTarget({ gateway, session: undefined })), { message: notAdmin, reason: "key-refused", state: "unavailable" });
});

test("a write the gateway refuses the stored key with 403 reads as a read-only key in the gateway's words, after a refused bearer too", async (t) => {
  const message = "requires write:spend_limits";
  const { gateway, requests, session } = await setup(t, () => refusal(403, message, "permission_error"), { key: storedKey });
  assert.deepEqual(await createAppsGatewayCap(asTarget({ gateway, session: undefined }), groupDraft), { message, reason: "read-only-key", state: "unavailable" });
  assert.deepEqual(await deleteAppsGatewayCap(asTarget({ gateway, session }), "spl_a"), { message, reason: "read-only-key", state: "unavailable" });
  assert.deepEqual(requests.map((request) => request.apiKey ?? request.authorization), [storedKey, `Bearer ${bearer}`, storedKey]);
});

test("a write the gateway answers the stored key with 401, and a read it refuses with 403, read as a refused key", async (t) => {
  const write = await setup(t, () => refusal(401, notAdmin), { key: storedKey });
  assert.deepEqual(await createAppsGatewayCap(asTarget({ gateway: write.gateway, session: undefined }), groupDraft), { message: notAdmin, reason: "key-refused", state: "unavailable" });
  const read = await setup(t, () => refusal(403, "forbidden", "permission_error"), { key: storedKey });
  assert.deepEqual(await readAppsGatewayCaps(asTarget({ gateway: read.gateway, session: undefined })), { message: "forbidden", reason: "key-refused", state: "unavailable" });
});

test("a bearer answered 500 or 429 is not retried with the stored key", async (t) => {
  for (const status of [500, 429]) {
    const { gateway, requests, session } = await setup(t, (request) => (request.apiKey ? ok(capList) : { status, text: "busy" }), { key: storedKey });
    await assert.rejects(readAppsGatewayCaps(asTarget({ gateway, session })), new RegExp(`The gateway answered ${status} to the caps list call\\.`));
    assert.equal(requests.length, 1, String(status));
    assert.equal(requests[0].apiKey, undefined);
  }
});

test("a change named for the bearer, with no usable session, sends nothing with the stored write key", async (t) => {
  const { gateway, requests, session } = await setup(t, routes({ [`POST ${capsPath}`]: ok(groupCap), [`DELETE ${capsPath}/spl_a`]: ok({ id: "spl_a", type: "spend_limit_deleted" }) }), {
    key: storedKey
  });
  const ended = { ...session, expiresAt: Math.floor(Date.now() / 1000) - 10 };
  assert.deepEqual(await createAppsGatewayCap(asTarget({ gateway, session: undefined }), groupDraft, "bearer"), { reason: "signed-out", state: "unavailable" });
  assert.deepEqual(await deleteAppsGatewayCap(asTarget({ gateway, session: ended }), "spl_a", "bearer"), { reason: "signed-out", state: "unavailable" });
  assert.equal(requests.length, 0);
});

test("a change named for the bearer after a refresh that failed rejects with that failure, and the stored key is not used", async (t) => {
  const { gateway, requests } = await setup(t, routes({ [`POST ${capsPath}`]: ok(groupCap) }), { key: storedKey });
  const sessionError = new Error("The token route answered HTTP 503.");
  await assert.rejects(createAppsGatewayCap(asTarget({ gateway, session: undefined, sessionError }), groupDraft, "bearer"), sessionError);
  assert.equal(requests.length, 0);
});

test("a change named for the key, with no key stored and a refresh that failed, reads as signed out and sends nothing", async (t) => {
  const { gateway, requests } = await setup(t, routes({ [`POST ${capsPath}`]: ok(groupCap) }));
  const sessionError = new Error("The token route answered HTTP 503.");
  assert.deepEqual(await createAppsGatewayCap(asTarget({ gateway, session: undefined, sessionError }), groupDraft, "key"), { reason: "signed-out", state: "unavailable" });
  assert.equal(requests.length, 0);
});

test("a stored key whose secret is gone reads as a missing key ahead of a refused bearer or a failed refresh", async (t) => {
  const lost =(gateway) => ({ ...gateway, adminKey: { access: "write", keyRef: "apps-gateway-admin-key:lost" } });
  for (const status of [401, 403]) {
    const byStatus = await setup(t, () => refusal(status, notAdmin));
    assert.deepEqual(await readAppsGatewayCaps(asTarget({ gateway: lost(byStatus.gateway), session: byStatus.session })), { reason: "key-missing", state: "unavailable" }, String(status));
  }
  const failedRefresh = await setup(t, routes({ [`GET ${capsPath}`]: ok(capList) }));
  const sessionError = new Error("The token route answered HTTP 503.");
  assert.deepEqual(await readAppsGatewayCaps(asTarget({ gateway: lost(failedRefresh.gateway), session: undefined, sessionError })), { reason: "key-missing", state: "unavailable" });
  assert.equal(failedRefresh.requests.length, 0);
});

test("a request that fails keeps no cause, and keeps its class and message when they hold no credential", async (t) => {
  const { gateway, session } = await setup(t, routes({ [`GET ${capsPath}`]: ok(capList) }));
  const closed = "http://127.0.0.1:1";
  const error = await readAppsGatewayCaps(asTarget({ gateway: { ...gateway, url: closed }, session })).then(
    () => assert.fail("the call should fail"),
    (caught) => caught
  );
  const direct = await fetch(`${closed}${capsPath}`).then(
    () => assert.fail("the fetch should fail"),
    (caught) => caught
  );
  assert.equal(error.cause, undefined);
  assert.equal(error.constructor, TypeError);
  assert.equal(error.message, direct.message);
});

test("a change named for the bearer that the gateway refuses is not sent with the stored key", async (t) => {
  const { gateway, requests, session } = await setup(t, adminOnlyByKey(routes({ [`POST ${capsPath}`]: ok(groupCap) })), { key: storedKey });
  assert.deepEqual(await createAppsGatewayCap(asTarget({ gateway, session }), groupDraft, "bearer"), { message: notAdmin, reason: "not-admin", state: "unavailable" });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].apiKey, undefined);
});

test("a change named for the key is sent with the key while someone is signed in", async (t) => {
  const { gateway, requests, session } = await setup(t, routes({ [`POST ${capsPath}`]: ok(groupCap) }), { key: storedKey });
  assert.equal((await createAppsGatewayCap(asTarget({ gateway, session }), groupDraft, "key")).via, "key");
  assert.equal(requests.length, 1);
  assert.equal(requests[0].apiKey, storedKey);
  assert.equal(requests[0].authorization, undefined);
});

test("a change that names a credential neither bearer nor key is refused before any call", async (t) => {
  const { gateway, requests, session } = await setup(t, routes({ [`POST ${capsPath}`]: ok(groupCap) }), { key: storedKey });
  await assert.rejects(createAppsGatewayCap(asTarget({ gateway, session }), groupDraft, "cookie"));
  await assert.rejects(deleteAppsGatewayCap(asTarget({ gateway, session }), "spl_a", "cookie"));
  assert.equal(requests.length, 0);
});

test("nobody signed in and no key reads as signed out, and nothing is sent", async (t) => {
  const { gateway, requests } = await setup(t, routes({ [`GET ${capsPath}`]: ok(capList) }));
  assert.deepEqual(await readAppsGatewayCaps(asTarget({ gateway, session: undefined })), { reason: "signed-out", state: "unavailable" });
  assert.equal(requests.length, 0);
});

test("a session past its end with no refresh token is not used", async (t) => {
  const { gateway, requests, session } = await setup(t, routes({ [`GET ${capsPath}`]: ok(capList) }));
  const ended = { ...session, expiresAt: Math.floor(Date.now() / 1000) - 10 };
  assert.deepEqual(await readAppsGatewayCaps(asTarget({ gateway, session: ended })), { reason: "signed-out", state: "unavailable" });
  assert.equal(requests.length, 0);
});

test("a 404 with no error envelope reads as no admin API", async (t) => {
  for (const options of [{}, { key: storedKey }]) {
    const { gateway, session } = await setup(t, () => undefined, options);
    assert.deepEqual(await readAppsGatewayCaps(asTarget({ gateway, session: options.key ? undefined : session })), { reason: "no-admin-api", state: "unavailable" });
  }
});

test("a write with only a read key is refused before any call", async (t) => {
  const { gateway: readKeyGateway, requests } = await setup(t, routes({ [`POST ${capsPath}`]: ok(groupCap) }), { access: "read", key: storedKey });
  assert.equal((await createAppsGatewayCap(asTarget({ gateway: readKeyGateway, session: undefined }), groupDraft)).reason, "read-only-key");
  assert.equal((await deleteAppsGatewayCap(asTarget({ gateway: readKeyGateway, session: undefined }), "spl_a")).reason, "read-only-key");
  assert.equal(requests.length, 0);
});

test("a read with only a read key is sent with the key", async (t) => {
  const { gateway, requests } = await setup(t, routes({ [`GET ${capsPath}`]: ok(capList) }), { access: "read", key: storedKey });
  assert.equal((await readAppsGatewayCaps(asTarget({ gateway, session: undefined }))).via, "key");
  assert.equal(requests[0].apiKey, storedKey);
});

test("a write by a person who is not an admin, with a read key stored, sends the bearer once and never the key", async (t) => {
  const { gateway, requests, session } = await setup(t, () => refusal(403, "not an admin"), { access: "read", key: storedKey });
  assert.deepEqual(await createAppsGatewayCap(asTarget({ gateway, session }), groupDraft), { reason: "read-only-key", state: "unavailable" });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].authorization, `Bearer ${bearer}`);
  assert.equal(requests[0].apiKey, undefined);
});

test("a cap list is read into cents, scopes and pools", async (t) => {
  const { gateway, requests, session } = await setup(t, routes({ [`GET ${capsPath}`]: ok(capList) }));
  const result = await readAppsGatewayCaps(asTarget({ gateway, session }));
  assert.equal(result.value.more, false);
  assert.deepEqual(result.value.caps[0], { amountCents: 12345, id: "spl_a", period: "daily", scope: { type: "user", userId: "sub-1" } });
  assert.deepEqual(result.value.caps[1], {
    amountCents: 50000,
    id: "spl_b",
    period: "monthly",
    pooledBudget: { amountCents: 900000, paused: false, spentCents: 0 },
    scope: { groupId: "authors", type: "group" }
  });
  assert.deepEqual(result.value.caps[2], { amountCents: null, id: "spl_c", period: "weekly", scope: { type: "organization" } });
  assert.equal(requests[0].method, "GET");
  assert.equal(requests[0].path, capsPath);
  assert.equal(requests[0].query, "limit=1000");
});

test("a cap list the gateway says goes on says it was cut", async (t) => {
  const { gateway, session } = await setup(t, routes({ [`GET ${capsPath}`]: ok({ ...capList, has_more: true }) }));
  assert.equal((await readAppsGatewayCaps(asTarget({ gateway, session }))).value.more, true);
});

test("a create sends the gateway's body and reads the cap back", async (t) => {
  const { gateway, requests, session } = await setup(t, routes({ [`POST ${capsPath}`]: ok(groupCap) }));
  const result = await createAppsGatewayCap(asTarget({ gateway, session }), groupDraft);
  assert.equal(requests[0].method, "POST");
  assert.equal(requests[0].path, capsPath);
  assert.deepEqual(JSON.parse(requests[0].body), { amount: "50000", period: "monthly", pooled_budget: { amount: "900000" }, scope: { rbac_group_id: "authors", type: "rbac_group" } });
  assert.equal(result.via, "bearer");
  assert.equal(result.value.id, "spl_b");
  assert.deepEqual(result.value.pooledBudget, { amountCents: 900000, paused: false, spentCents: 0 });
});

test("a create for a user and for the organisation sends each scope in the gateway's words", async (t) => {
  const { gateway, requests, session } = await setup(t, routes({ [`POST ${capsPath}`]: ok(userCap) }));
  await createAppsGatewayCap(asTarget({ gateway, session }), { amountCents: 12345, period: "daily", scope: { type: "user", userId: "sub-1" } });
  await createAppsGatewayCap(asTarget({ gateway, session }), { amountCents: 0, period: "weekly", scope: { type: "organization" } });
  assert.deepEqual(JSON.parse(requests[0].body), { amount: "12345", period: "daily", scope: { type: "user", user_id: "sub-1" } });
  assert.deepEqual(JSON.parse(requests[1].body), { amount: "0", period: "weekly", scope: { type: "organization" } });
});

test("a create sends a group or user id without the spaces round it", async (t) => {
  const { gateway, requests, session } = await setup(t, routes({ [`POST ${capsPath}`]: ok(groupCap) }));
  await createAppsGatewayCap(asTarget({ gateway, session }), { ...groupDraft, scope: { groupId: " eng ", type: "group" } });
  await createAppsGatewayCap(asTarget({ gateway, session }), { amountCents: 100, period: "daily", scope: { type: "user", userId: " sub-1 " } });
  assert.equal(JSON.parse(requests[0].body).scope.rbac_group_id, "eng");
  assert.equal(JSON.parse(requests[1].body).scope.user_id, "sub-1");
});

test("a cap with no limit is sent as null, never as zero", async (t) => {
  const { gateway, requests, session } = await setup(t, routes({ [`POST ${capsPath}`]: ok(organizationCap) }));
  const result = await createAppsGatewayCap(asTarget({ gateway, session }), { amountCents: null, period: "weekly", scope: { type: "organization" } });
  assert.equal(JSON.parse(requests[0].body).amount, null);
  assert.equal(result.value.amountCents, null);
});

test("a draft with a fraction of a cent, a negative amount, an unknown period, an empty group or a pool on a user's cap is refused before any call", async (t) => {
  const { gateway, requests, session } = await setup(t, routes({ [`POST ${capsPath}`]: ok(groupCap) }));
  const target = asTarget({ gateway, session });
  const drafts = [
    { ...groupDraft, amountCents: 12.5 },
    { ...groupDraft, amountCents: -1 },
    { ...groupDraft, amountCents: "50000" },
    { period: "monthly", scope: { groupId: "authors", type: "group" } },
    { ...groupDraft, period: "yearly" },
    { ...groupDraft, scope: { groupId: "", type: "group" } },
    { amountCents: 100, period: "daily", scope: { type: "user", userId: "" } },
    { amountCents: 100, period: "monthly", pooledBudgetCents: 900000, scope: { type: "user", userId: "sub-1" } },
    { ...groupDraft, period: "weekly" },
    { ...groupDraft, pooledBudgetCents: 0 },
    { ...groupDraft, scope: { type: "team" } },
    undefined
  ];
  for (const draft of drafts) {
    await assert.rejects(createAppsGatewayCap(target, draft), Error, JSON.stringify(draft));
  }
  assert.equal(requests.length, 0);
});

test("the gateway's refusal of a create is thrown with its message", async (t) => {
  const message = "Pooled budget fields can only be set on a group-level limit";
  const { gateway, session } = await setup(t, () => refusal(400, message, "invalid_request_error"));
  await assert.rejects(createAppsGatewayCap(asTarget({ gateway, session }), groupDraft), /Pooled budget fields can only be set on a group-level limit/);
});

test("a delete answers deleted, and a cap already gone answers the same", async (t) => {
  let deletes = 0;
  const { gateway, requests, session } = await setup(t, (request) => {
    if (request.method !== "DELETE" || request.path !== `${capsPath}/spl_a`) return undefined;
    deletes += 1;
    return deletes === 1 ? ok({ id: "spl_a", type: "spend_limit_deleted" }) : refusal(404, "spend limit not found", "not_found_error");
  });
  assert.deepEqual(await deleteAppsGatewayCap(asTarget({ gateway, session }), "spl_a"), { state: "ok", value: { deleted: true }, via: "bearer" });
  assert.deepEqual(await deleteAppsGatewayCap(asTarget({ gateway, session }), "spl_a"), { state: "ok", value: { deleted: true }, via: "bearer" });
  assert.equal(requests.length, 2);
});

test("a cap id that is not the gateway's kind is refused before any call", async (t) => {
  const { gateway, requests, session } = await setup(t, () => ok({ id: "spl_a", type: "spend_limit_deleted" }));
  for (const capId of ["../x", "", "spl_", "spl_a/b", 7, undefined]) {
    await assert.rejects(deleteAppsGatewayCap(asTarget({ gateway, session }), capId), Error, String(capId));
  }
  assert.equal(requests.length, 0);
});

test("spend rows are read with the cap, its source and the spend, and a person with no cap has a null cap", async (t) => {
  const { gateway, requests, session } = await setup(t, routes({ [`GET ${effectivePath}`]: ok(effectiveRows), [`GET ${costPath}`]: ok(costReport) }));
  const result = await readAppsGatewaySpend(asTarget({ gateway, session }), "monthly", Date.parse("2026-11-30T06:00:00Z"));
  assert.equal(result.state, "ok");
  assert.equal(result.value.period, "monthly");
  assert.equal(result.value.more, false);
  assert.deepEqual(result.value.rows[0], {
    capCents: 50000,
    email: "kilgore@kilgore.trout",
    groups: ["authors"],
    name: "Kilgore Trout",
    source: { groupId: "authors", type: "group" },
    spentCents: 0,
    userId: "sub-1"
  });
  assert.equal(result.value.rows[1].capCents, null);
  assert.equal(result.value.rows[1].source, undefined);
  assert.equal(result.value.rows[1].userId, "sub-2");
  assert.equal(requests.find((r) => r.path.endsWith("/effective")).query, "period%5B%5D=monthly&sort=spend_desc&limit=200");
});

test("spend with fractions of a cent is read as it was sent, on a person's row and a pool", async (t) => {
  const row = { ...effectiveRows.data[0], period_to_date_spend: "12050.5" };
  const pooled = { ...groupCap, pooled_budget: { ...groupCap.pooled_budget, period_to_date_spend: "12050.5" } };
  const { gateway, session } = await setup(t, routes({ [`GET ${capsPath}`]: ok({ ...capList, data: [pooled] }), [`GET ${effectivePath}`]: ok({ ...effectiveRows, data: [row] }), [`GET ${costPath}`]: ok(costReport) }));
  assert.equal((await readAppsGatewaySpend(asTarget({ gateway, session }), "monthly")).value.rows[0].spentCents, 12050.5);
  assert.equal((await readAppsGatewayCaps(asTarget({ gateway, session }))).value.caps[0].pooledBudget.spentCents, 12050.5);
});

test("a spend that is not a decimal of at most three places, and a cap amount that is not whole cents, are faults", async (t) => {
  for (const spent of ["12050.5555", "-1", "1e3", "", "12050."]) {
    const row = { ...effectiveRows.data[0], period_to_date_spend: spent };
    const { gateway, session } = await setup(t, routes({ [`GET ${effectivePath}`]: ok({ ...effectiveRows, data: [row] }) }));
    await assert.rejects(readAppsGatewaySpend(asTarget({ gateway, session }), "monthly"), /could not read/, spent);
  }
  const fractionalAmount = { ...effectiveRows.data[0], amount: "12.5", period_to_date_spend: "12050.5" };
  const byRow = await setup(t, routes({ [`GET ${effectivePath}`]: ok({ ...effectiveRows, data: [fractionalAmount] }) }));
  await assert.rejects(readAppsGatewaySpend(asTarget({ gateway: byRow.gateway, session: byRow.session }), "monthly"), /could not read/);
  const fractionalPool = { ...groupCap, pooled_budget: { ...groupCap.pooled_budget, amount: "12.5" } };
  const byPool = await setup(t, routes({ [`GET ${capsPath}`]: ok({ ...capList, data: [fractionalPool] }) }));
  await assert.rejects(readAppsGatewayCaps(asTarget({ gateway: byPool.gateway, session: byPool.session })), /could not read/);
});

test("a cap amount sent as a negative number or a fraction is a fault", async (t) => {
  for (const amount of [-5, 1.5]) {
    const { gateway, session } = await setup(t, routes({ [`GET ${capsPath}`]: ok({ ...capList, data: [{ ...userCap, amount }] }) }));
    await assert.rejects(readAppsGatewayCaps(asTarget({ gateway, session })), /could not read/, String(amount));
  }
});

test("a cap amount sent as a whole number is read as cents", async (t) => {
  const { gateway, session } = await setup(t, routes({ [`GET ${capsPath}`]: ok({ ...capList, data: [{ ...userCap, amount: 12345 }] }) }));
  assert.equal((await readAppsGatewayCaps(asTarget({ gateway, session }))).value.caps[0].amountCents, 12345);
});

test("a spend answer with no next_page is a fault", async (t) => {
  const { next_page: _nextPage, ...withoutNextPage } = effectiveRows;
  const { gateway, session } = await setup(t, routes({ [`GET ${effectivePath}`]: ok(withoutNextPage), [`GET ${costPath}`]: ok(costReport) }));
  await assert.rejects(readAppsGatewaySpend(asTarget({ gateway, session }), "monthly"), /could not read/);
});

test("a spend period that is not one of the three is refused before any call", async (t) => {
  const { gateway, requests, session } = await setup(t, routes({ [`GET ${effectivePath}`]: ok(effectiveRows) }));
  await assert.rejects(readAppsGatewaySpend(asTarget({ gateway, session }), "yearly"));
  assert.equal(requests.length, 0);
});

test("a longer list of spenders says it was cut", async (t) => {
  const { gateway, session } = await setup(t, routes({ [`GET ${effectivePath}`]: ok({ ...effectiveRows, next_page: "abc" }), [`GET ${costPath}`]: ok(costReport) }));
  assert.equal((await readAppsGatewaySpend(asTarget({ gateway, session }), "monthly")).value.more, true);
});

test("the cost report covers the 31 days that end tomorrow, by day", async (t) => {
  const { gateway, requests, session } = await setup(t, routes({ [`GET ${effectivePath}`]: ok(effectiveRows), [`GET ${costPath}`]: ok(costReport) }));
  const result = await readAppsGatewaySpend(asTarget({ gateway, session }), "daily", Date.parse("2026-11-30T06:00:00Z"));
  const cost = requests.find((r) => r.path.endsWith("/analytics/cost"));
  assert.equal(cost.query, "starting_at=2026-10-31T00%3A00%3A00Z&ending_at=2026-12-01T00%3A00%3A00Z&time_bucket_width=1d");
  assert.equal(cost.authorization, `Bearer ${bearer}`);
  assert.deepEqual(result.value.costByDay, [{ costUsd: 1.25, day: "2026-11-30" }]);
  assert.equal(result.value.costUnavailable, undefined);
});

test("a cost report day of no spend reads $0", async (t) => {
  const free = { ...costReport, data: [{ ...costReport.data[0], cost: { ...costReport.data[0].cost, amount: "0.000000", list_amount: "0.000000" } }] };
  const { gateway, session } = await setup(t, routes({ [`GET ${effectivePath}`]: ok(effectiveRows), [`GET ${costPath}`]: ok(free) }));
  assert.deepEqual((await readAppsGatewaySpend(asTarget({ gateway, session }), "daily")).value.costByDay, [{ costUsd: 0, day: "2026-11-30" }]);
});

test("a cost report amount that is not a decimal number leaves the cost unavailable", async (t) => {
  for (const amount of ["0x10", " ", "1e3"]) {
    const odd = { ...costReport, data: [{ ...costReport.data[0], cost: { ...costReport.data[0].cost, amount } }] };
    const { gateway, session } = await setup(t, routes({ [`GET ${effectivePath}`]: ok(effectiveRows), [`GET ${costPath}`]: ok(odd) }));
    const spend = (await readAppsGatewaySpend(asTarget({ gateway, session }), "daily")).value;
    assert.equal(spend.costByDay, undefined, amount);
    assert.match(spend.costUnavailable, /could not read/, amount);
  }
});

test("the cost report is asked with the credential that answered the rows", async (t) => {
  const { gateway, requests, session } = await setup(t, adminOnlyByKey(routes({ [`GET ${effectivePath}`]: ok(effectiveRows), [`GET ${costPath}`]: ok(costReport) })), {
    key: storedKey
  });
  const result = await readAppsGatewaySpend(asTarget({ gateway, session }), "monthly", Date.parse("2026-11-30T06:00:00Z"));
  assert.equal(result.via, "key");
  const cost = requests.filter((r) => r.path === costPath);
  assert.equal(cost.length, 1);
  assert.equal(cost[0].apiKey, storedKey);
  assert.equal(cost[0].authorization, undefined);
  assert.deepEqual(result.value.costByDay, [{ costUsd: 1.25, day: "2026-11-30" }]);
});

test("a gateway older than 2.1.317 is not asked for the cost report", async (t) => {
  const { gateway, requests, session } = await setup(t, routes({ "GET /": landing("2.1.316"), [`GET ${effectivePath}`]: ok(effectiveRows), [`GET ${costPath}`]: ok(costReport) }));
  const result = await readAppsGatewaySpend(asTarget({ gateway, session }), "monthly");
  assert.equal(requests.some((r) => r.path === costPath), false);
  assert.match(result.value.costUnavailable, /2\.1\.317/);
  assert.equal(result.value.costByDay, undefined);
  assert.equal(result.value.rows.length, 2);
});

test("a gateway at 2.1.317 or later is asked for the cost report", async (t) => {
  for (const version of ["2.1.317", "2.2.0", "3.0.1"]) {
    const { gateway, session } = await setup(t, routes({ "GET /": landing(version), [`GET ${effectivePath}`]: ok(effectiveRows), [`GET ${costPath}`]: ok(costReport) }));
    assert.deepEqual((await readAppsGatewaySpend(asTarget({ gateway, session }), "monthly")).value.costByDay, [{ costUsd: 1.25, day: "2026-11-30" }], version);
  }
});

test("a gateway whose version cannot be read is asked, and a 404 reads as no cost report", async (t) => {
  for (const costAnswer of [undefined, refusal(404, "not found", "not_found_error")]) {
    const { gateway, requests, session } = await setup(t, routes({ [`GET ${effectivePath}`]: ok(effectiveRows), [`GET ${costPath}`]: costAnswer }));
    const result = await readAppsGatewaySpend(asTarget({ gateway, session }), "monthly");
    assert.equal(requests.some((r) => r.path === costPath), true);
    assert.equal(result.state, "ok");
    assert.equal(typeof result.value.costUnavailable, "string");
    assert.equal(result.value.costByDay, undefined);
    assert.equal(result.value.rows.length, 2);
  }
});

test("a cost report the gateway refuses says so in its words, and the rows still show", async (t) => {
  const byBearer = await setup(t, (request) => (request.path === costPath ? refusal(403, "no cost access", "permission_error") : routes({ [`GET ${effectivePath}`]: ok(effectiveRows) })(request)));
  const refusedBearer = await readAppsGatewaySpend(asTarget({ gateway: byBearer.gateway, session: byBearer.session }), "monthly");
  assert.equal(refusedBearer.value.costUnavailable, "The gateway refused the cost report. no cost access");
  assert.equal(refusedBearer.value.rows.length, 2);
  const byKey = await setup(t, (request) => (request.path === costPath ? refusal(401, notAdmin) : routes({ [`GET ${effectivePath}`]: ok(effectiveRows) })(request)), { key: storedKey });
  const refusedKey = await readAppsGatewaySpend(asTarget({ gateway: byKey.gateway, session: undefined }), "monthly");
  assert.equal(refusedKey.value.costUnavailable, `The gateway refused the cost report. ${notAdmin}`);
  assert.equal(refusedKey.value.rows.length, 2);
});

test("a cost report with no admin API, or after the sign-in ended, says which, and the rows still show", async (t) => {
  const noApi = await setup(t, routes({ [`GET ${effectivePath}`]: ok(effectiveRows) }));
  const missing = await readAppsGatewaySpend(asTarget({ gateway: noApi.gateway, session: noApi.session }), "monthly");
  assert.equal(missing.value.costUnavailable, "The gateway gave no cost report.");
  assert.equal(missing.value.rows.length, 2);
  let ending;
  const ended = await setup(t, (request) => {
    if (request.path === effectivePath) ending.expiresAt = Math.floor(Date.now() / 1000) - 10;
    return routes({ [`GET ${effectivePath}`]: ok(effectiveRows), [`GET ${costPath}`]: ok(costReport) })(request);
  });
  ending = { ...ended.session };
  const signedOut = await readAppsGatewaySpend(asTarget({ gateway: ended.gateway, session: ending }), "monthly");
  assert.equal(signedOut.value.costUnavailable, "The sign-in ended before the cost report was read.");
  assert.equal(signedOut.value.rows.length, 2);
  assert.equal(ended.requests.some((request) => request.path === costPath), false);
});

test("a cost report whose stored key went missing after the rows says the key is missing, and the rows still show", async (t) => {
  let gatewayId;
  const { gateway, requests } = await setup(t, async (request) => {
    if (request.path === effectivePath) await clearAppsGatewayAdminKey(gatewayId);
    return routes({ [`GET ${effectivePath}`]: ok(effectiveRows), [`GET ${costPath}`]: ok(costReport) })(request);
  }, { key: storedKey });
  gatewayId = gateway.id;
  const result = await readAppsGatewaySpend(asTarget({ gateway, session: undefined }), "monthly");
  assert.equal(result.via, "key");
  assert.equal(result.value.costUnavailable, "The stored admin key is missing, so the cost report was not read.");
  assert.equal(result.value.rows.length, 2);
  assert.equal(requests.some((request) => request.path === costPath), false);
});

test("a cost report that fails does not hide the rows", async (t) => {
  for (const costAnswer of [{ status: 500, text: "broken" }, ok({ data: "x" })]) {
    const { gateway, session } = await setup(t, routes({ [`GET ${effectivePath}`]: ok(effectiveRows), [`GET ${costPath}`]: costAnswer }));
    const result = await readAppsGatewaySpend(asTarget({ gateway, session }), "monthly");
    assert.equal(result.state, "ok");
    assert.equal(typeof result.value.costUnavailable, "string");
    assert.equal(result.value.rows.length, 2);
  }
});

test("audit events are read newest first with their before and after", async (t) => {
  const { gateway, requests, session } = await setup(t, routes({ [`GET ${auditPath}`]: ok(auditEvents) }));
  const result = await readAppsGatewayAudit(asTarget({ gateway, session }));
  assert.deepEqual(result.value.events[0], {
    action: "spend_limit.delete",
    actor: "oidc:sub-1",
    at: "2026-11-30T06:25:27.440Z",
    before: { amountCents: 12345, id: "spl_a", period: "daily", scope: { type: "user", userId: "sub-1" } },
    id: "5",
    targetId: "spl_a"
  });
  assert.deepEqual(result.value.events[1].after, {
    amountCents: 50000,
    id: "spl_b",
    period: "monthly",
    pooledBudget: { amountCents: 900000, paused: false, spentCents: 0 },
    scope: { groupId: "authors", type: "group" }
  });
  assert.equal(result.value.events[1].before, undefined);
  assert.equal(result.value.more, true);
  assert.equal(requests[0].query, "limit=100");
});

test("a page of 100 audit events larger than 64 KiB is read whole", async (t) => {
  const events = Array.from({ length: 100 }, (_, index) => ({ ...auditEvents.data[1], before: auditedGroupCap, id: String(100 - index) }));
  const page = { data: events, has_more: true };
  assert.ok(JSON.stringify(page).length > 65536);
  const { gateway, session } = await setup(t, routes({ [`GET ${auditPath}`]: ok(page) }));
  const result = await readAppsGatewayAudit(asTarget({ gateway, session }));
  assert.equal(result.state, "ok");
  assert.equal(result.value.events.length, 100);
});

test("older audit events are asked for after an id", async (t) => {
  const { gateway, requests, session } = await setup(t, routes({ [`GET ${auditPath}`]: ok({ data: [], has_more: false }) }));
  const result = await readAppsGatewayAudit(asTarget({ gateway, session }), "5");
  assert.deepEqual(result.value, { events: [], more: false });
  assert.equal(requests[0].query, "limit=100&after_id=5");
});

test("an answer that is not the route's JSON is thrown, not read as an empty list", async (t) => {
  for (const answer of [{ status: 200, text: "<html>" }, ok({ data: "x" }), ok({ data: [{ ...userCap, amount: "12.5" }], has_more: false })]) {
    const { gateway, session } = await setup(t, routes({ [`GET ${capsPath}`]: answer }));
    await assert.rejects(readAppsGatewayCaps(asTarget({ gateway, session })), /could not read/);
  }
});

test("a cap list larger than its read cap is thrown as a fault, not read as an empty list", async (t) => {
  const data = Array.from({ length: 12000 }, (_, index) => ({ ...userCap, id: `spl_${index}` }));
  const page = { ...capList, data };
  assert.ok(JSON.stringify(page).length > 2 * 1024 * 1024);
  const { gateway, session } = await setup(t, routes({ [`GET ${capsPath}`]: ok(page) }));
  await assert.rejects(readAppsGatewayCaps(asTarget({ gateway, session })), /could not read/);
});

test("a request that throws with the stored key or the bearer in its message does not pass either on", async (t) => {
  const badKey = "stored\nkey-2";
  const byKey = await setup(t, routes({ [`GET ${capsPath}`]: ok(capList) }), { key: badKey });
  const keyMessage = await rejectionMessage(readAppsGatewayCaps(asTarget({ gateway: byKey.gateway, session: undefined })));
  assert.equal(keyMessage.includes(badKey), false, keyMessage);
  const byBearer = await setup(t, routes({ [`GET ${capsPath}`]: ok(capList) }));
  const badBearer = "access\n2";
  const bearerMessage = await rejectionMessage(readAppsGatewayCaps(asTarget({ gateway: byBearer.gateway, session: { ...byBearer.session, accessToken: badBearer } })));
  assert.equal(bearerMessage.includes(badBearer), false, bearerMessage);
  assert.equal(byKey.requests.length + byBearer.requests.length, 0);
});

test("a request that throws while the stored key cannot be read answers the request's own error, and so does an echo check", async (t) => {
  const thrown = await setup(t, routes({ [`GET ${capsPath}`]: ok(capList) }));
  const unreadable = { access: "write", keyRef: "apps-gateway-admin-key:unreadable" };
  holdSecretsTable(t);
  const error = await readAppsGatewayCaps(asTarget({ gateway: { ...thrown.gateway, adminKey: unreadable }, session: { ...thrown.session, accessToken: "access\n3" } })).then(
    () => assert.fail("the call should fail"),
    (caught) => caught
  );
  assert.equal(error.constructor, TypeError);
  assert.equal(error.message, credentialInError);
  assert.equal(error.stack.includes("access\n3"), false);
  const echoed = await setup(t, (request) => refusal(400, `rejected ${request.authorization}`, "invalid_request_error"));
  await assert.rejects(createAppsGatewayCap(asTarget({ gateway: { ...echoed.gateway, adminKey: unreadable }, session: echoed.session }), groupDraft), { message: credentialEchoed });
});

test("a stored key whose secret is gone reads as a missing key, and nothing is sent", async (t) => {
  const { gateway, requests } = await setup(t, routes({ [`GET ${capsPath}`]: ok(capList) }));
  const lost = { ...gateway, adminKey: { access: "write", keyRef: "apps-gateway-admin-key:lost" } };
  assert.deepEqual(await readAppsGatewayCaps(asTarget({ gateway: lost, session: undefined })), { reason: "key-missing", state: "unavailable" });
  assert.equal(requests.length, 0);
});

test("a spend read with a period that is not one of the three never resolves its target", async () => {
  let resolved = 0;
  const target = async () => {
    resolved += 1;
    throw new Error("resolved");
  };
  await assert.rejects(readAppsGatewaySpend(target, "yearly"), { message: "A spend period is daily, weekly or monthly." });
  assert.equal(resolved, 0);
});

test("a create, a delete or an audit read with bad arguments never resolves its target", async () => {
  let resolved = 0;
  const target = async () => {
    resolved += 1;
    throw new Error("resolved");
  };
  await assert.rejects(createAppsGatewayCap(target, { ...groupDraft, period: "yearly" }), { message: "A cap's period is daily, weekly or monthly." });
  await assert.rejects(createAppsGatewayCap(target, groupDraft, "cookie"), { message: "A change is made with the sign-in or the stored key." });
  await assert.rejects(deleteAppsGatewayCap(target, "../x"), { message: "This is not a gateway cap id." });
  await assert.rejects(readAppsGatewayAudit(target, ""), { message: "Older audit events are asked for after an event id." });
  assert.equal(resolved, 0);
});

test("a spend read resolves its target once", async (t) => {
  const { gateway, session } = await setup(t, routes({ [`GET ${effectivePath}`]: ok(effectiveRows), [`GET ${costPath}`]: ok(costReport) }));
  let resolved = 0;
  const result = await readAppsGatewaySpend(async () => {
    resolved += 1;
    return { gateway, session };
  }, "monthly");
  assert.deepEqual(result.value.costByDay, [{ costUsd: 1.25, day: "2026-11-30" }]);
  assert.equal(resolved, 1);
});

test("a 500 is thrown with the route's name and the status", async (t) => {
  const { gateway, session } = await setup(t, () => ({ status: 500, text: "broken" }));
  await assert.rejects(readAppsGatewayAudit(asTarget({ gateway, session })), /The gateway answered 500 to the audit call\./);
});

test("a redirect is not followed", async (t) => {
  const other = await fakeGateway(t, () => ok(capList));
  const { gateway, session } = await setup(t, (request) => ({ headers: { location: `${other.url}${request.path}?${request.query}` }, status: 302, text: "" }));
  await assert.rejects(readAppsGatewayCaps(asTarget({ gateway, session })), /302/);
  assert.equal(other.requests.length, 0);
});

test("no error carries the bearer or the key", async (t) => {
  const echo = (request) => `rejected ${request.authorization ?? ""} ${request.apiKey ?? ""}`;
  const messages = [];
  const bearerOnly = await setup(t, (request) => refusal(400, echo(request), "invalid_request_error"));
  messages.push(await rejectionMessage(createAppsGatewayCap(asTarget({ gateway: bearerOnly.gateway, session: bearerOnly.session }), groupDraft)));
  const knowsTheKey = await setup(t, () => refusal(400, `the key ${storedKey} cannot do this`, "invalid_request_error"), { key: storedKey });
  messages.push(await rejectionMessage(createAppsGatewayCap(asTarget({ gateway: knowsTheKey.gateway, session: knowsTheKey.session }), groupDraft)));
  const keyOnly = await setup(t, (request) => refusal(400, echo(request), "invalid_request_error"), { key: storedKey });
  messages.push(await rejectionMessage(createAppsGatewayCap(asTarget({ gateway: keyOnly.gateway, session: undefined }), groupDraft)));
  const refused = await setup(t, (request) => refusal(401, echo(request)), { key: storedKey });
  messages.push((await readAppsGatewayCaps(asTarget({ gateway: refused.gateway, session: refused.session }))).message);
  const refusedBearer = await setup(t, (request) => refusal(401, echo(request)));
  messages.push((await readAppsGatewayCaps(asTarget({ gateway: refusedBearer.gateway, session: refusedBearer.session }))).message);
  const broken = await setup(t, () => ({ status: 500, text: `${bearer} ${storedKey}` }), { key: storedKey });
  messages.push(await rejectionMessage(readAppsGatewayAudit(asTarget({ gateway: broken.gateway, session: undefined }))));
  const costEchoes = (secret) => (request) => (request.path === costPath ? refusal(400, `known: ${secret}`, "invalid_request_error") : undefined);
  const rowsByBearer = await setup(t, (request) => costEchoes(storedKey)(request) ?? routes({ [`GET ${effectivePath}`]: ok(effectiveRows) })(request), {
    key: storedKey
  });
  const byBearer = await readAppsGatewaySpend(asTarget({ gateway: rowsByBearer.gateway, session: rowsByBearer.session }), "monthly");
  assert.equal(byBearer.via, "bearer");
  messages.push(byBearer.value.costUnavailable);
  const rowsByKey = await setup(t, (request) => costEchoes(bearer)(request) ?? adminOnlyByKey(routes({ [`GET ${effectivePath}`]: ok(effectiveRows) }))(request), { key: storedKey });
  const byKey = await readAppsGatewaySpend(asTarget({ gateway: rowsByKey.gateway, session: rowsByKey.session }), "monthly");
  assert.equal(byKey.via, "key");
  messages.push(byKey.value.costUnavailable);
  assert.equal(messages.length, 8);
  for (const message of messages) {
    assert.equal(typeof message, "string");
    assert.equal(message.includes(bearer), false, message);
    assert.equal(message.includes(storedKey), false, message);
  }
});

function asTarget(target) {
  return async () => target;
}

async function rejectionMessage(promise) {
  return promise.then(
    () => assert.fail("the call should fail"),
    (error) => error.message
  );
}

function ok(body) {
  return { json: body, status: 200 };
}

function refusal(status, message, type = "authentication_error") {
  return { json: { error: { message, type }, request_id: "req_1", type: "error" }, status };
}

function landing(version) {
  return { status: 200, text: `<html><body><p>Claude apps gateway</p><p>Version ${version}</p></body></html>` };
}

function routes(table) {
  return (request) => table[`${request.method} ${request.path}`];
}

function adminOnlyByKey(answer) {
  return (request) => (request.apiKey === storedKey ? answer(request) : refusal(401, notAdmin));
}

// The test's own database loses its secrets table until the test ends, so every key read throws.
function holdSecretsTable(t) {
  assert.ok(path.resolve(APP_CONFIG_DB_FILE).startsWith(path.resolve(process.env.LLMR_TEST_HOME)), "config DB lives in this test's home");
  const database = createBetterSqliteDatabase(APP_CONFIG_DB_FILE);
  database.exec("ALTER TABLE secrets RENAME TO secrets_held");
  t.after(() => {
    database.exec("ALTER TABLE secrets_held RENAME TO secrets");
    database.close();
  });
}

async function setup(t, answer, { access = "write", key } = {}) {
  const fake = await fakeGateway(t, answer);
  let gateway = (await addAppsGateway({ name: "Team", url: fake.url })).find((item) => item.url === fake.url);
  // A later test can be handed this port again, and a listed address cannot be added twice.
  t.after(() => removeAppsGateway(gateway.id));
  if (key) {
    gateway = (await setAppsGatewayAdminKey(gateway.id, key, access)).find((item) => item.id === gateway.id);
  }
  const session = { accessToken: bearer, expiresAt: Math.floor(Date.now() / 1000) + 3600, gatewayUrl: fake.url, models: [] };
  return { gateway, requests: fake.requests, session };
}

async function fakeGateway(t, answer) {
  const requests = [];
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    const { pathname, search } = new URL(request.url || "/", "http://127.0.0.1");
    const record = {
      apiKey: request.headers["x-api-key"],
      authorization: request.headers.authorization,
      body,
      method: request.method,
      path: pathname,
      query: search.slice(1)
    };
    requests.push(record);
    const reply = (await answer(record)) ?? { status: 404, text: "not found" };
    response.writeHead(reply.status, { "content-type": reply.json === undefined ? "text/plain" : "application/json", ...reply.headers });
    response.end(reply.json === undefined ? reply.text : JSON.stringify(reply.json));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => {
    server.closeAllConnections();
    server.close(resolve);
  }));
  return { requests, url: `http://127.0.0.1:${server.address().port}` };
}
