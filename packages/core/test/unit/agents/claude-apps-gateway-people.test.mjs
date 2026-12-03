import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { appsGatewayPeriodStart, joinAppsGatewayPeople, readAppsGatewayPeople } from "@llmr/core/agents/claude-apps-gateway/people.ts";

const effectivePath = "/v1/organizations/spend_limits/effective";
const readAt = Date.parse("2026-12-02T06:00:00Z");

test("a period starts at its UTC calendar boundary, and a week on Monday", () => {
  assert.equal(appsGatewayPeriodStart("daily", readAt).toISOString(), "2026-12-02T00:00:00.000Z");
  assert.equal(appsGatewayPeriodStart("weekly", readAt).toISOString(), "2026-11-30T00:00:00.000Z");
  assert.equal(appsGatewayPeriodStart("monthly", readAt).toISOString(), "2026-12-01T00:00:00.000Z");
  assert.equal(appsGatewayPeriodStart("weekly", Date.parse("2026-12-06T23:59:59Z")).toISOString(), "2026-11-30T00:00:00.000Z");
});

test("a usage row joins the spend row with the same id, and ids that differ only in case do not join", () => {
  const rows = joinAppsGatewayPeople([spendRow("sub-1"), spendRow("Sub-2")], [usageRow({ userId: "sub-1" }), usageRow({ userId: "sub-2" })]);
  assert.deepEqual(rows[0].usage, usageOf(usageRow({ userId: "sub-1" })));
  assert.equal(rows[0].usageBy, "id");
  assert.equal("usage" in rows[1], false);
  assert.equal("usageBy" in rows[1], false);
});

test("a usage row with no id joins the spend row whose e-mail matches in another case", () => {
  const [row] = joinAppsGatewayPeople([spendRow("sub-1", "a@x.test")], [usageRow({ email: "A@x.test", userId: "" })]);
  assert.deepEqual(row.usage, usageOf(usageRow({ email: "A@x.test", userId: "" })));
  assert.equal(row.usageBy, "email");
});

test("an id row and an e-mail-only row of one person are summed and named by id", () => {
  const byId = usageRow({ costUsd: 1.5, models: ["b", "c"], providers: ["p"], requests: 2, totalTokens: 100, unpricedRequests: 1, userId: "sub-1" });
  const byEmail = usageRow({ costUsd: 0.25, email: "a@x.test", models: ["a", "b"], providers: ["q"], requests: 1, totalTokens: 30, unpricedRequests: 2, userId: "" });
  for (const usage of [[byEmail, byId], [byId, byEmail]]) {
    const [row] = joinAppsGatewayPeople([spendRow("sub-1", "a@x.test")], usage);
    assert.deepEqual(row.usage, { costUsd: 1.75, models: ["a", "b", "c"], providers: ["p", "q"], requests: 3, totalTokens: 130, unpricedRequests: 3 });
    assert.equal(row.usageBy, "id");
  }
});

test("an e-mail-only usage row whose address is on two spend rows joins neither", () => {
  const rows = joinAppsGatewayPeople([spendRow("sub-1", "a@x.test"), spendRow("sub-2", "A@x.test")], [usageRow({ email: "a@x.test", userId: "" })]);
  assert.equal(rows.some((row) => "usage" in row), false);
});

test("a usage row that matches no spend row is left out, also when its id is unlisted and its e-mail is listed, and a spend row with no usage has no usage key", () => {
  const rows = joinAppsGatewayPeople([spendRow("sub-1", "a@x.test")], [usageRow({ email: "a@x.test", userId: "sub-9" }), usageRow({ email: "b@x.test", userId: "" })]);
  assert.deepEqual(rows, [spendRow("sub-1", "a@x.test")]);
});

test("the spend rows keep their order", () => {
  const spend = [spendRow("sub-3"), spendRow("sub-1"), spendRow("sub-2")];
  const rows = joinAppsGatewayPeople(spend, [usageRow({ userId: "sub-2" }), usageRow({ userId: "sub-3" })]);
  assert.deepEqual(rows.map((row) => row.userId), ["sub-3", "sub-1", "sub-2"]);
});

test("people are read from the gateway's first thousand effective rows by spend, beside the usage since the period start, resolving the target once", async (t) => {
  const fake = await fakeGateway(t, () => ({ json: { data: [effectiveRow("sub-1"), effectiveRow("sub-2")], next_page: "page_2" }, status: 200 }));
  const asked = [];
  let resolved = 0;
  const once = async () => {
    resolved += 1;
    return target(fake.url)();
  };
  const result = await readAppsGatewayPeople(once, "weekly", readAt, async (since) => {
    asked.push(since.toISOString());
    return [usageRow({ userId: "sub-9" })];
  });
  assert.equal(result.state, "ok");
  assert.equal(result.value.identitySeen, true);
  assert.equal(result.value.more, true);
  assert.equal(result.value.period, "weekly");
  assert.equal(result.value.since, "2026-11-30T00:00:00.000Z");
  assert.deepEqual(asked, ["2026-11-30T00:00:00.000Z"]);
  assert.deepEqual(result.value.rows.map((row) => row.userId), ["sub-1", "sub-2"]);
  assert.equal(result.value.rows.some((row) => "usage" in row), false);
  assert.equal(fake.requests.length, 1);
  assert.equal(resolved, 1);
  const query = new URLSearchParams(fake.requests[0].query);
  assert.equal(fake.requests[0].path, effectivePath);
  assert.equal(query.get("limit"), "1000");
  assert.equal(query.get("sort"), "spend_desc");
  assert.equal(query.get("period[]"), "weekly");
});

test("with no usage recorded, no gateway user was seen, and the gateway's last page says no more", async (t) => {
  const fake = await fakeGateway(t, () => ({ json: { data: [effectiveRow("sub-1")], next_page: null }, status: 200 }));
  const result = await readAppsGatewayPeople(target(fake.url), "monthly", readAt, async () => []);
  assert.equal(result.value.identitySeen, false);
  assert.equal(result.value.more, false);
});

test("a bad period rejects before the target is resolved or the gateway asked", async (t) => {
  const fake = await fakeGateway(t, () => undefined);
  let resolved = 0;
  const thunk = async () => {
    resolved += 1;
    return target(fake.url)();
  };
  await assert.rejects(readAppsGatewayPeople(thunk, "yearly", readAt, async () => []), /daily, weekly or monthly/);
  assert.equal(resolved, 0);
  assert.equal(fake.requests.length, 0);
});

test("an unavailable effective answer passes through unchanged, and the usage is not read for it", async (t) => {
  const fake = await fakeGateway(t, () => ({ json: { error: { message: "not an admin", type: "permission_error" }, type: "error" }, status: 403 }));
  let usageReads = 0;
  const result = await readAppsGatewayPeople(target(fake.url), "daily", readAt, async () => {
    usageReads += 1;
    return [usageRow({ userId: "sub-1" })];
  });
  assert.deepEqual(result, { message: "not an admin", reason: "not-admin", state: "unavailable" });
  assert.equal(usageReads, 0);
});

function spendRow(userId, email) {
  return { capCents: null, ...(email ? { email } : {}), groups: [], spentCents: 0, userId };
}

function usageRow(fields) {
  return { costUsd: 0.5, email: "", models: ["m"], providers: ["p"], requests: 1, totalTokens: 10, unpricedRequests: 0, userId: "", ...fields };
}

function usageOf({ email: _email, userId: _userId, ...usage }) {
  return usage;
}

function effectiveRow(userId) {
  return {
    actor: { deleted: false, email_address: `${userId}@x.test`, name: userId, type: "user_actor", user_id: userId },
    amount: null,
    currency: "USD",
    groups: [],
    period: "monthly",
    period_to_date_spend: "0",
    scope: { type: "user", user_id: userId },
    source: null,
    spend_limit_id: null
  };
}

// The gateway is not listed, so no key is stored and the bearer alone carries the call.
function target(url) {
  const session = { accessToken: "access-1", expiresAt: Math.floor(Date.now() / 1000) + 3600, gatewayUrl: url, models: [] };
  return async () => ({ gateway: { id: "g1", mode: "remote", name: "Team", url }, session });
}

async function fakeGateway(t, answer) {
  const requests = [];
  const server = createServer(async (request, response) => {
    for await (const _chunk of request);
    const { pathname, search } = new URL(request.url || "/", "http://127.0.0.1");
    const record = { method: request.method, path: pathname, query: search.slice(1) };
    requests.push(record);
    const reply = (await answer(record)) ?? { status: 404, text: "not found" };
    response.writeHead(reply.status, { "content-type": reply.json === undefined ? "text/plain" : "application/json" });
    response.end(reply.json === undefined ? reply.text : JSON.stringify(reply.json));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => {
    server.closeAllConnections();
    server.close(resolve);
  }));
  return { requests, url: `http://127.0.0.1:${server.address().port}` };
}
