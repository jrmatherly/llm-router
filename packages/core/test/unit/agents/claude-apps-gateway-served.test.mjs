import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { readAppsGatewayServed } from "@llmr/core/agents/claude-apps-gateway/served.ts";

const bearer = "access-1";
const modelsPath = "/v1/models";
const settingsPath = "/managed/settings";
const usagePath = "/api/oauth/usage";
const versionHeader = { "x-cc-gateway-version": "2.1.332" };

const modelList = {
  data: [
    { display_name: "claude-haiku-5-5", id: "claude-haiku-5-5", type: "model" },
    { display_name: "claude-sonnet-5-5", id: "claude-sonnet-5-5", max_input_tokens: 1000000, type: "model" }
  ]
};
const cappedUsage = {
  extra_usage: { currency: "USD", is_enabled: true, monthly_limit: 50000, used_credits: 0, utilization: 0 },
  limits: [{ group: "monthly", is_active: true, kind: "spend", percent: 0, resets_at: "2026-12-01T00:00:00.000Z", severity: "normal" }]
};
const uncappedUsage = {
  extra_usage: { currency: "USD", is_enabled: true, monthly_limit: null, used_credits: 0, utilization: 0 },
  limits: []
};
const notConfigured = { headers: versionHeader, status: 404, text: "not configured" };
const measured = { [`GET ${modelsPath}`]: ok(modelList), [`GET ${settingsPath}`]: notConfigured, [`GET ${usagePath}`]: ok(cappedUsage) };

test("nobody signed in reads as signed out and nothing is sent", async (t) => {
  const { requests, session } = await setup(t, routes(measured));
  assert.deepEqual(await readAppsGatewayServed(undefined), { state: "signed-out" });
  const ended = { ...session, expiresAt: Math.floor(Date.now() / 1000) - 10 };
  assert.deepEqual(await readAppsGatewayServed(ended), { state: "signed-out" });
  assert.equal(requests.length, 0);
});

test("the three answers are read together", async (t) => {
  const { requests, session } = await setup(t, routes(measured));
  const served = await readAppsGatewayServed(session);
  assert.equal(served.state, "signed-in");
  assert.deepEqual(served.models[0], { displayName: "claude-haiku-5-5", id: "claude-haiku-5-5" });
  assert.deepEqual(served.models[1], { displayName: "claude-sonnet-5-5", id: "claude-sonnet-5-5", maxInputTokens: 1000000 });
  assert.deepEqual(served.managedSettings, { state: "not-configured" });
  assert.deepEqual(served.usage, { caps: [{ percent: 0, period: "monthly", resetsAt: "2026-12-01T00:00:00.000Z" }], monthlyLimitCents: 50000, usedCents: 0 });
  assert.equal(served.version, "2.1.332");
  assert.deepEqual(requests.map((request) => request.path).sort(), [settingsPath, modelsPath, usagePath].sort());
  for (const request of requests) {
    assert.equal(request.method, "GET");
    assert.equal(request.authorization, `Bearer ${bearer}`);
  }
});

test("a person with no cap has a null monthly limit and no caps", async (t) => {
  const { session } = await setup(t, routes({ ...measured, [`GET ${usagePath}`]: ok(uncappedUsage) }));
  const served = await readAppsGatewayServed(session);
  assert.deepEqual(served.usage, { caps: [], monthlyLimitCents: null, usedCents: 0 });
});

test("managed settings the gateway serves are shown as the text it sent", async (t) => {
  const text = '{"permissions":{}}';
  const { session } = await setup(t, routes({ ...measured, [`GET ${settingsPath}`]: { headers: versionHeader, status: 200, text } }));
  const served = await readAppsGatewayServed(session);
  assert.deepEqual(served.managedSettings, { state: "configured", text });
  assert.equal(served.version, "2.1.332");
});

test("managed settings that fail are unknown, with an error", async (t) => {
  const { session } = await setup(t, routes({ ...measured, [`GET ${settingsPath}`]: { status: 500, text: "broken" } }));
  const served = await readAppsGatewayServed(session);
  assert.equal(served.managedSettings.state, "unknown");
  assert.match(served.managedSettings.error, /500/);
  assert.equal(served.version, undefined);
});

test("one route that fails leaves the other two", async (t) => {
  const { session } = await setup(t, routes({ ...measured, [`GET ${usagePath}`]: { status: 500, text: "broken" } }));
  const served = await readAppsGatewayServed(session);
  assert.equal(served.state, "signed-in");
  assert.match(served.usage.error, /500/);
  assert.ok(Array.isArray(served.models));
  assert.equal(served.models.length, 2);
  assert.deepEqual(served.managedSettings, { state: "not-configured" });
});

test("an answer that is not the route's shape is an error, not an empty list", async (t) => {
  const { session } = await setup(t, routes({ ...measured, [`GET ${modelsPath}`]: ok({ data: "x" }), [`GET ${usagePath}`]: ok({ extra_usage: { monthly_limit: "50000", used_credits: 0 }, limits: [] }) }));
  const served = await readAppsGatewayServed(session);
  assert.equal(typeof served.models.error, "string");
  assert.equal(typeof served.usage.error, "string");
});

test("a model with a null max_input_tokens keeps the model list, without a limit", async (t) => {
  const models = { data: [{ ...modelList.data[1], max_input_tokens: null }] };
  const { session } = await setup(t, routes({ ...measured, [`GET ${modelsPath}`]: ok(models) }));
  const served = await readAppsGatewayServed(session);
  assert.deepEqual(served.models, [{ displayName: "claude-sonnet-5-5", id: "claude-sonnet-5-5" }]);
});

test("a model with a max_input_tokens that is a string keeps the model list, without a limit", async (t) => {
  const models = { data: [{ ...modelList.data[1], max_input_tokens: "1000000" }] };
  const { session } = await setup(t, routes({ ...measured, [`GET ${modelsPath}`]: ok(models) }));
  const served = await readAppsGatewayServed(session);
  assert.deepEqual(served.models, [{ displayName: "claude-sonnet-5-5", id: "claude-sonnet-5-5" }]);
});

test("a usage limit that is not active is not shown", async (t) => {
  const usage = { ...cappedUsage, limits: [{ ...cappedUsage.limits[0], is_active: false }] };
  const { session } = await setup(t, routes({ ...measured, [`GET ${usagePath}`]: ok(usage) }));
  const served = await readAppsGatewayServed(session);
  assert.deepEqual(served.usage, { caps: [], monthlyLimitCents: 50000, usedCents: 0 });
});

test("a usage limit with no is_active is shown", async (t) => {
  const { is_active: _isActive, ...limit } = cappedUsage.limits[0];
  const { session } = await setup(t, routes({ ...measured, [`GET ${usagePath}`]: ok({ ...cappedUsage, limits: [limit] }) }));
  const served = await readAppsGatewayServed(session);
  assert.deepEqual(served.usage.caps, [{ percent: 0, period: "monthly", resetsAt: "2026-12-01T00:00:00.000Z" }]);
});

test("a bearer every route refuses reads as signed out", async (t) => {
  const { session } = await setup(t, () => ({ json: { error: { message: "invalid token", type: "authentication_error" }, type: "error" }, status: 401 }));
  assert.deepEqual(await readAppsGatewayServed(session), { state: "signed-out" });
});

test("no error carries the bearer, even when the gateway echoes it", async (t) => {
  const echo = (request) => ({ status: 500, text: `rejected ${request.authorization}` });
  const echoed = await setup(t, (request) => (request.path === settingsPath ? { status: 418, text: request.authorization } : echo(request)));
  const served = await readAppsGatewayServed(echoed.session);
  const unreachable = await readAppsGatewayServed({ ...echoed.session, gatewayUrl: `http://[${bearer}` });
  const errors = [served.models.error, served.managedSettings.error, served.usage.error, unreachable.models.error, unreachable.managedSettings.error, unreachable.usage.error];
  for (const error of errors) {
    assert.equal(typeof error, "string");
    assert.equal(error.includes(bearer), false, error);
  }
  for (const error of errors.slice(3)) {
    assert.equal(error, "The request could not be sent, and its error held a credential, so it is not shown.");
  }
});

function ok(body) {
  return { json: body, status: 200 };
}

function routes(table) {
  return (request) => table[`${request.method} ${request.path}`];
}

async function setup(t, answer) {
  const fake = await fakeGateway(t, answer);
  const session = { accessToken: bearer, expiresAt: Math.floor(Date.now() / 1000) + 3600, gatewayUrl: fake.url, models: [] };
  return { requests: fake.requests, session };
}

async function fakeGateway(t, answer) {
  const requests = [];
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url || "/", "http://127.0.0.1");
    const record = { authorization: request.headers.authorization, method: request.method, path: pathname };
    requests.push(record);
    const reply = answer(record) ?? { status: 404, text: "not found" };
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
