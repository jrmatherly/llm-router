import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { ownedAppsGatewayStatus, readAppsGatewayIdentity, readAppsGatewayStatus } from "@llmr/core/agents/claude-apps-gateway/status.ts";

const deviceCodeGrant = "urn:ietf:params:oauth:grant-type:device_code";

test("an owned gateway that does not answer reads as its process when that is starting, stopped or crashed", () => {
  const unreachable = { error: "fetch failed: ECONNREFUSED", state: "unreachable" };
  assert.deepEqual(ownedAppsGatewayStatus({ restarts: 0, since: 1, state: "starting" }, unreachable), { state: "starting" });
  assert.deepEqual(ownedAppsGatewayStatus({ restarts: 0, since: 1, state: "stopped" }, unreachable), { state: "stopped" });
  assert.deepEqual(ownedAppsGatewayStatus({ restarts: 0, since: 1, state: "crashed" }, unreachable), { state: "crashed" });
  assert.deepEqual(
    ownedAppsGatewayStatus({ lastExit: { code: 1, signal: null }, restarts: 2, since: 1, state: "crashed" }, unreachable),
    { detail: "The gateway exited with code 1.", state: "crashed" }
  );
  assert.deepEqual(
    ownedAppsGatewayStatus({ lastExit: { code: null, signal: "SIGKILL" }, nextStartAt: 5, restarts: 1, since: 1, state: "starting" }, unreachable),
    { detail: "The gateway was ended by SIGKILL.", state: "starting" }
  );
});

test("an owned gateway reads as its HTTP answer in every other case", () => {
  const unreachable = { error: "fetch failed: ECONNREFUSED", state: "unreachable" };
  const notReady = { reason: "store unavailable", state: "not-ready" };
  const ready = { protocolVersion: 1, signIn: true, state: "ready" };
  assert.deepEqual(ownedAppsGatewayStatus({ pid: 7, restarts: 0, since: 1, state: "running" }, unreachable), unreachable);
  assert.deepEqual(ownedAppsGatewayStatus({ ownerPid: 7, state: "owned-elsewhere" }, unreachable), unreachable);
  assert.deepEqual(ownedAppsGatewayStatus({ state: "unsupported" }, unreachable), unreachable);
  assert.deepEqual(ownedAppsGatewayStatus({ restarts: 0, since: 1, state: "starting" }, notReady), notReady);
  assert.deepEqual(ownedAppsGatewayStatus({ restarts: 0, since: 1, state: "stopped" }, ready), ready);
});

test("a gateway that answers all four calls is ready, with its version and protocol version", async (t) => {
  const gateway = await fakeGateway(t, gatewayRoutes());
  assert.deepEqual(await readAppsGatewayStatus(gateway.url), { protocolVersion: 1, signIn: true, state: "ready", version: "2.1.332" });
});

test("an address nothing listens on is unreachable", async () => {
  const status = await readAppsGatewayStatus(await closedPortUrl());
  assert.equal(status.state, "unreachable");
  assert.match(status.error, /ECONNREFUSED/);
});

test("a hostname nothing listens on names the connection error, not an empty cause", async () => {
  const status = await readAppsGatewayStatus((await closedPortUrl()).replace("127.0.0.1", "localhost"));
  assert.equal(status.state, "unreachable");
  assert.match(status.error, /ECONNREFUSED/);
});

test("a gateway that never answers its health check is unreachable after five seconds", async (t) => {
  const sockets = new Set();
  t.after(() => {
    for (const socket of sockets) socket.destroy();
  });
  const gateway = await fakeGateway(t, { ...gatewayRoutes(), "/healthz": (request) => sockets.add(request.socket) });
  const status = await readAppsGatewayStatus(gateway.url);
  assert.equal(status.state, "unreachable");
  assert.match(status.error, /timed out after 5000ms/);
});

test("a readiness check that answers anything but 200 or 503 is not ready, and none of its text is shown", async (t) => {
  for (const code of [500, 404]) {
    const gateway = await fakeGateway(t, { ...gatewayRoutes(), "/readyz": (_request, response) => text(response, code, "secret text") });
    assert.deepEqual(await readAppsGatewayStatus(gateway.url), { reason: `readiness check answered ${code}`, state: "not-ready" });
  }
});

test("a gateway whose store is down is not ready, in the gateway's own words", async (t) => {
  const gateway = await fakeGateway(t, { ...gatewayRoutes(), "/readyz": (_request, response) => text(response, 503, "store unavailable\n") });
  assert.deepEqual(await readAppsGatewayStatus(gateway.url), { reason: "store unavailable", state: "not-ready" });
});

test("a server that is up but is not a gateway is not ready and says so", async (t) => {
  const gateway = await fakeGateway(t, { "/healthz": (_request, response) => text(response, 200, "ok") });
  assert.deepEqual(await readAppsGatewayStatus(gateway.url), { reason: "This address does not answer as a Claude apps gateway.", state: "not-ready" });
});

test("an OAuth server that is not a Claude apps gateway is not ready and says so", async (t) => {
  const gateway = await fakeGateway(t, {
    ...gatewayRoutes(),
    "/.well-known/oauth-authorization-server": (_request, response) => json(response, 200, { issuer: "x" })
  });
  assert.deepEqual(await readAppsGatewayStatus(gateway.url), { reason: "This address does not answer as a Claude apps gateway.", state: "not-ready" });
});

test("a landing page that never ends is read up to the cap, and the version is still found", async (t) => {
  const sockets = new Set();
  t.after(() => {
    for (const socket of sockets) socket.destroy();
  });
  const gateway = await fakeGateway(t, {
    ...gatewayRoutes(),
    "/": (request, response) => {
      sockets.add(request.socket);
      response.writeHead(200, { "content-type": "text/html" });
      response.write("<p>Version 2.1.332</p>");
      response.write(" ".repeat(1024 * 1024));
    }
  });
  const status = await readAppsGatewayStatus(gateway.url);
  assert.equal(status.version, "2.1.332");
});

test("a gateway without a version on its landing page is ready with no version", async (t) => {
  const gateway = await fakeGateway(t, { ...gatewayRoutes(), "/": (_request, response) => text(response, 200, "<html><body>Welcome</body></html>") });
  assert.deepEqual(await readAppsGatewayStatus(gateway.url), { protocolVersion: 1, signIn: true, state: "ready" });
});

test("a gateway whose landing page call fails is ready with no version", async (t) => {
  const gateway = await fakeGateway(t, { ...gatewayRoutes(), "/": (request) => request.socket.destroy() });
  assert.deepEqual(await readAppsGatewayStatus(gateway.url), { protocolVersion: 1, signIn: true, state: "ready" });
});

test("a gateway that offers no device sign-in says so", async (t) => {
  const gateway = await fakeGateway(t, {
    ...gatewayRoutes(),
    "/.well-known/oauth-authorization-server": (_request, response) => json(response, 200, { gateway_protocol_version: 1, grant_types_supported: ["refresh_token"] })
  });
  const status = await readAppsGatewayStatus(gateway.url);
  assert.equal(status.state, "ready");
  assert.equal(status.signIn, false);
});

test("a gateway whose readiness or discovery call fails is unreachable, and the call does not reject", async (t) => {
  const brokenReadiness = await fakeGateway(t, { ...gatewayRoutes(), "/readyz": (request) => request.socket.destroy() });
  assert.equal((await readAppsGatewayStatus(brokenReadiness.url)).state, "unreachable");

  const brokenDiscovery = await fakeGateway(t, { ...gatewayRoutes(), "/.well-known/oauth-authorization-server": (request) => request.socket.destroy() });
  assert.equal((await readAppsGatewayStatus(brokenDiscovery.url)).state, "unreachable");
});

test("an address that redirects is not followed", async (t) => {
  const target = await fakeGateway(t, gatewayRoutes());
  const redirecting = await fakeGateway(t, {
    "/healthz": (_request, response) => {
      response.writeHead(302, { location: `${target.url}/healthz` });
      response.end();
    }
  });
  assert.deepEqual(await readAppsGatewayStatus(redirecting.url), { reason: "health check answered 302", state: "not-ready" });
  assert.equal(target.requests.length, 0);
});

test("a gateway that is down in its store but is a gateway shows the store's words, and a server that is not a gateway shows none of its own", async (t) => {
  const gateway = await fakeGateway(t, {
    "/healthz": (_request, response) => text(response, 200, "ok"),
    "/readyz": (_request, response) => text(response, 503, "secret text")
  });
  assert.deepEqual(await readAppsGatewayStatus(gateway.url), { reason: "This address does not answer as a Claude apps gateway.", state: "not-ready" });
});

test("the three later calls run at once", async (t) => {
  const routes = gatewayRoutes();
  const events = [];
  const waiting = [];
  let fallback;
  t.after(() => clearTimeout(fallback));
  const answerAll = () => {
    clearTimeout(fallback);
    for (const answer of waiting.splice(0)) answer();
  };
  const held = (path) => (request, response) => {
    events.push(`arrived ${path}`);
    waiting.push(() => {
      events.push(`answered ${path}`);
      routes[path](request, response);
    });
    if (waiting.length === 3) answerAll();
    else fallback ??= setTimeout(answerAll, 2000);
  };
  const gateway = await fakeGateway(t, {
    ...routes,
    "/": held("/"),
    "/.well-known/oauth-authorization-server": held("/.well-known/oauth-authorization-server"),
    "/readyz": held("/readyz")
  });
  assert.equal((await readAppsGatewayStatus(gateway.url)).state, "ready");
  assert.deepEqual(events.slice(0, 3).map((event) => event.split(" ")[0]), ["arrived", "arrived", "arrived"]);
});

test("no session is signed out", async () => {
  assert.deepEqual(await readAppsGatewayIdentity(undefined), { state: "signed-out" });
});

test("a session past its end is signed out, and the gateway is not asked", async (t) => {
  const gateway = await fakeGateway(t, identityRoutes(200, 404));
  assert.deepEqual(await readAppsGatewayIdentity(session(gateway.url, { expiresAt: Math.floor(Date.now() / 1000) - 10 })), { state: "signed-out" });
  assert.equal(gateway.requests.length, 0);
});

test("the gateway's answer decides admin: 200 yes, 403 no, 404 no admin API, 500 unknown", async (t) => {
  const routes = {};
  const gateway = await fakeGateway(t, routes);
  for (const [status, admin] of [[200, "yes"], [403, "no"], [404, "no-admin-api"], [500, "unknown"]]) {
    Object.assign(routes, identityRoutes(status, 404));
    const identity = await readAppsGatewayIdentity(session(gateway.url));
    assert.equal(identity.state, "signed-in");
    assert.equal(identity.admin, admin, `admin route answered ${status}`);
  }
});

test("a 401 from the admin route is a person who is not an admin when the settings route accepts the bearer", async (t) => {
  const gateway = await fakeGateway(t, identityRoutes(401, 404));
  const identity = await readAppsGatewayIdentity(session(gateway.url));
  assert.equal(identity.state, "signed-in");
  assert.equal(identity.admin, "no");
});

test("after a 401 from the admin route, a settings route that answers 200 is not an admin, and one that answers 500 leaves admin unknown", async (t) => {
  for (const [settingsStatus, admin] of [[200, "no"], [500, "unknown"]]) {
    const gateway = await fakeGateway(t, identityRoutes(401, settingsStatus));
    const identity = await readAppsGatewayIdentity(session(gateway.url));
    assert.equal(identity.state, "signed-in");
    assert.equal(identity.admin, admin, `settings route answered ${settingsStatus}`);
    assert.equal(identity.adminError, undefined);
  }
});

test("a settings check that fails leaves admin unknown and says why", async (t) => {
  const gateway = await fakeGateway(t, { ...identityRoutes(401, 404), "/managed/settings": (request) => request.socket.destroy() });
  const identity = await readAppsGatewayIdentity(session(gateway.url));
  assert.equal(identity.admin, "unknown");
  assert.equal(typeof identity.adminError, "string");
  assert.ok(identity.adminError.length > 0);
});

test("a bearer the gateway rejects is signed out and says it was rejected", async (t) => {
  const gateway = await fakeGateway(t, identityRoutes(401, 401));
  assert.deepEqual(await readAppsGatewayIdentity(session(gateway.url)), { rejected: true, state: "signed-out" });
});

test("an unreachable gateway leaves admin unknown and keeps the person signed in", async () => {
  const identity = await readAppsGatewayIdentity(session(await closedPortUrl()));
  assert.equal(identity.state, "signed-in");
  assert.equal(identity.admin, "unknown");
  assert.match(identity.adminError, /ECONNREFUSED/);
});

test("the e-mail comes from the token when the session has none", async (t) => {
  const gateway = await fakeGateway(t, identityRoutes(200, 404));
  const accessToken = token({ email: "dev@example.test", groups: [], sub: "u-1" });
  const identity = await readAppsGatewayIdentity(session(gateway.url, { accessToken, expiresAt: Math.floor(Date.now() / 1000) + 3600 }));
  assert.equal(identity.email, "dev@example.test");
});

test("the id and groups come from the token", async (t) => {
  const gateway = await fakeGateway(t, identityRoutes(200, 404));
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  const accessToken = token({ email: "token@example.test", groups: ["authors"], sub: "u-1" });
  const identity = await readAppsGatewayIdentity(session(gateway.url, { accessToken, email: "dev@example.test", expiresAt, refreshToken: "r" }));
  assert.deepEqual(identity, {
    admin: "yes",
    canRefresh: true,
    email: "dev@example.test",
    expiresAt,
    groups: ["authors"],
    state: "signed-in",
    sub: "u-1"
  });
  assert.equal(gateway.requests[0].authorization, `Bearer ${accessToken}`);
});

function gatewayRoutes() {
  return {
    "/": (_request, response) => text(response, 200, "<html><body><p>Claude apps gateway</p><dl><dt>Version</dt> <dd>2.1.332</dd></dl></body></html>"),
    "/.well-known/oauth-authorization-server": (_request, response) => json(response, 200, { gateway_protocol_version: 1, grant_types_supported: [deviceCodeGrant, "refresh_token"] }),
    "/healthz": (_request, response) => text(response, 200, "ok"),
    "/readyz": (_request, response) => text(response, 200, "ready")
  };
}

function identityRoutes(adminStatus, settingsStatus) {
  return {
    "/managed/settings": (_request, response) => text(response, settingsStatus, settingsStatus === 401 ? "invalid token" : "not configured"),
    "/v1/organizations/spend_limits": (_request, response) => json(response, adminStatus, adminStatus === 200 ? { data: [] } : { error: "no" })
  };
}

function session(gatewayUrl, fields = {}) {
  return {
    accessToken: token({ groups: [], sub: "u-0" }),
    expiresAt: Math.floor(Date.now() / 1000) + 3600,
    gatewayUrl,
    models: [],
    sourceFile: "/nonexistent/session.json",
    ...fields
  };
}

function token(claims) {
  const segment = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${segment({ alg: "none" })}.${segment(claims)}.sig`;
}

async function fakeGateway(t, routes) {
  const requests = [];
  const server = createServer((request, response) => {
    const pathname = new URL(request.url || "/", "http://127.0.0.1").pathname;
    requests.push({ authorization: request.headers.authorization, path: pathname });
    const handler = routes[pathname];
    if (handler) {
      handler(request, response);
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
