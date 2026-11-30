import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { saveAppsGatewayAdminKey } from "@llmr/core/agents/claude-apps-gateway/admin-key.ts";
import { addAppsGateway, loadAppConfig, removeAppsGateway } from "@llmr/core/config/config.ts";

const acceptedKey = "accepted-key-value";

test("a key the gateway accepts is saved", async (t) => {
  const gateway = await fakeGateway(t, spendLimitsByKey);
  const gatewayId = await listGateway(t, gateway.url);
  const saved = added(await saveAppsGatewayAdminKey({ access: "write", gatewayId, key: acceptedKey }), gatewayId);
  assert.equal(saved.adminKey.access, "write");
  assert.equal(added((await loadAppConfig()).appsGateways, gatewayId).adminKey.access, "write");
  assert.deepEqual(gateway.requests, [{ apiKey: acceptedKey, path: "/v1/organizations/spend_limits", search: "?limit=1" }]);
});

test("a key the gateway refuses is not saved, and the gateway's words are shown", async (t) => {
  const gateway = await fakeGateway(t, spendLimitsByKey);
  const gatewayId = await listGateway(t, gateway.url);
  await assert.rejects(saveAppsGatewayAdminKey({ access: "read", gatewayId, key: "wrong" }), /missing or invalid admin credentials/);
  assert.equal(added((await loadAppConfig()).appsGateways, gatewayId).adminKey, undefined);
});

test("a refusal with no message of its own says the key is not accepted", async (t) => {
  const gateway = await fakeGateway(t, (_request, response) => text(response, 403, "forbidden"));
  const gatewayId = await listGateway(t, gateway.url);
  await assert.rejects(saveAppsGatewayAdminKey({ access: "read", gatewayId, key: "wrong" }), /The gateway does not accept this key\./);
});

test("a gateway with no admin API refuses every key", async (t) => {
  const gateway = await fakeGateway(t, (_request, response) => text(response, 404, "not found"));
  const gatewayId = await listGateway(t, gateway.url);
  await assert.rejects(saveAppsGatewayAdminKey({ access: "read", gatewayId, key: acceptedKey }), /no admin API/);
  assert.equal(added((await loadAppConfig()).appsGateways, gatewayId).adminKey, undefined);
});

test("any other answer is named by its status", async (t) => {
  const gateway = await fakeGateway(t, (_request, response) => text(response, 500, "broken"));
  const gatewayId = await listGateway(t, gateway.url);
  await assert.rejects(saveAppsGatewayAdminKey({ access: "read", gatewayId, key: acceptedKey }), /The gateway answered 500 to the key check\./);
});

test("a request with no key, or an access that is neither read nor write, is refused before any call", async (t) => {
  const gateway = await fakeGateway(t, spendLimitsByKey);
  const gatewayId = await listGateway(t, gateway.url);
  await assert.rejects(saveAppsGatewayAdminKey({ access: "read", gatewayId, key: "" }), /An admin key needs a value\./);
  await assert.rejects(saveAppsGatewayAdminKey({ access: "read", gatewayId }), /An admin key needs a value\./);
  await assert.rejects(saveAppsGatewayAdminKey({ access: "owner", gatewayId, key: acceptedKey }), /An admin key is read or write\./);
  assert.equal(gateway.requests.length, 0);
});

test("a gateway that cannot be reached is named in the error, and the key is not", async (t) => {
  const url = await closedPortUrl();
  const gatewayId = await listGateway(t, url);
  const error = await saveAppsGatewayAdminKey({ access: "read", gatewayId, key: acceptedKey }).then(
    () => assert.fail("the save should fail"),
    (rejection) => rejection
  );
  assert.match(error.message, /Could not reach http:\/\/127\.0\.0\.1:\d+ to check the key/);
  assert.equal(error.message.includes(acceptedKey), false);
});

test("a key that cannot be sent as a header is refused without the key in the error", async (t) => {
  const gateway = await fakeGateway(t, spendLimitsByKey);
  const gatewayId = await listGateway(t, gateway.url);
  const key = "typed\nkey-value";
  const error = await saveAppsGatewayAdminKey({ access: "read", gatewayId, key }).then(
    () => assert.fail("the save should fail"),
    (rejection) => rejection
  );
  assert.equal(error.message.includes(key), false, error.message);
  assert.equal(error.message.includes("key-value"), false, error.message);
  assert.equal(added((await loadAppConfig()).appsGateways, gatewayId).adminKey, undefined);
});

test("a gateway that repeats the key in its refusal does not get the key into the error", async (t) => {
  const key = "refused-key-value";
  const gateway = await fakeGateway(t, (_request, response) => json(response, 401, { error: { message: `unknown key ${key}`, type: "authentication_error" }, type: "error" }));
  const gatewayId = await listGateway(t, gateway.url);
  const error = await saveAppsGatewayAdminKey({ access: "read", gatewayId, key }).then(
    () => assert.fail("the save should fail"),
    (rejection) => rejection
  );
  assert.equal(error.message.includes(key), false, error.message);
});

test("the key check does not follow a redirect, and no key is stored", async (t) => {
  const other = await fakeGateway(t, spendLimitsByKey);
  const gateway = await fakeGateway(t, (request, response) => {
    response.writeHead(302, { location: `${other.url}${request.url}` });
    response.end();
  });
  const gatewayId = await listGateway(t, gateway.url);
  await assert.rejects(saveAppsGatewayAdminKey({ access: "write", gatewayId, key: acceptedKey }), /The gateway answered 302 to the key check\./);
  assert.equal(other.requests.length, 0);
  assert.equal(added((await loadAppConfig()).appsGateways, gatewayId).adminKey, undefined);
});

function spendLimitsByKey(request, response) {
  if (request.headers["x-api-key"] === acceptedKey) {
    json(response, 200, { data: [] });
    return;
  }
  json(response, 401, { error: { message: "missing or invalid admin credentials", type: "authentication_error" }, type: "error" });
}

function added(list, id) {
  return list.find((gateway) => gateway.id === id);
}

async function listGateway(t, url) {
  const { id } = (await addAppsGateway({ name: "Team", url })).find((item) => item.url === url);
  // A later test can be handed this port again, and a listed address cannot be added twice.
  t.after(() => removeAppsGateway(id));
  return id;
}

async function fakeGateway(t, spendLimits) {
  const requests = [];
  const server = createServer((request, response) => {
    const { pathname, search } = new URL(request.url || "/", "http://127.0.0.1");
    requests.push({ apiKey: request.headers["x-api-key"], path: pathname, search });
    if (pathname === "/v1/organizations/spend_limits") {
      spendLimits(request, response);
      return;
    }
    text(response, 404, "not found");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => {
    server.closeAllConnections();
    server.close(resolve);
  }));
  return { requests, url: `http://127.0.0.1:${server.address().port}` };
}

async function closedPortUrl() {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return `http://127.0.0.1:${port}`;
}

function json(response, status, body) {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
}

function text(response, status, body) {
  response.writeHead(status, { "content-type": "text/plain" });
  response.end(body);
}
