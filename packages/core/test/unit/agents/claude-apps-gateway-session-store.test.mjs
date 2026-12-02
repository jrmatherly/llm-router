import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  ClaudeAppsGatewayAuthError,
  claudeAppsGatewaySessionFile,
  claudeAppsGatewaySlug,
  claudeAppsGatewayTokenClaims,
  fetchClaudeAppsGatewayModels,
  gatewayRequest,
  listClaudeAppsGatewaySessions,
  normalizeClaudeAppsGatewayUrl,
  persistClaudeAppsGatewaySession,
  readClaudeAppsGatewaySession,
  refreshClaudeAppsGatewaySession,
  removeClaudeAppsGatewaySession,
  resolveClaudeAppsGatewaySession
} from "@llmr/core/agents/claude-apps-gateway/session-store.ts";

test("gateway URLs normalize to an origin and refuse plain http off loopback", () => {
  assert.equal(normalizeClaudeAppsGatewayUrl("https://gw.example.com/some/path?x=1"), "https://gw.example.com");
  assert.equal(normalizeClaudeAppsGatewayUrl("http://127.0.0.1:18080/"), "http://127.0.0.1:18080");
  assert.equal(normalizeClaudeAppsGatewayUrl("http://[::1]:18080"), "http://[::1]:18080");
  assert.throws(() => normalizeClaudeAppsGatewayUrl("http://gw.example.com"), /https/);
  assert.throws(() => normalizeClaudeAppsGatewayUrl("ftp://gw.example.com"), /http/);
  assert.throws(() => normalizeClaudeAppsGatewayUrl("not a url"), /https/);
  assert.equal(claudeAppsGatewaySlug("https://GW.Example.com:8443"), "gw.example.com-8443");
});

test("sessions persist with mode 0600 and list per host", async (t) => {
  const configDir = tempConfigDir(t);
  const second = session(configDir, "https://b.example.com", { accessToken: "b" });
  const first = session(configDir, "https://a.example.com:8443", { accessToken: "a", email: "dev@example.com", modelDisplayNames: { "claude-sonnet-4-6": "Claude Sonnet 4.6" } });
  persistClaudeAppsGatewaySession(second);
  persistClaudeAppsGatewaySession(first);

  // Windows has no permission bits; Node reports 0o666 for every writable file there.
  if (process.platform !== "win32") {
    assert.equal(statSync(first.sourceFile).mode & 0o777, 0o600);
  }
  assert.equal(path.basename(first.sourceFile), "a.example.com-8443.json");
  assert.deepEqual(listClaudeAppsGatewaySessions(configDir).map((item) => item.gatewayUrl), ["https://a.example.com:8443", "https://b.example.com"]);
  assert.deepEqual(readClaudeAppsGatewaySession("https://a.example.com:8443", configDir), first);
  assert.equal(JSON.parse(readFileSync(first.sourceFile, "utf8")).access_token, "a");

  writeFileSync(path.join(configDir, "claude-apps-gateway", "broken.json"), "{");
  assert.equal(listClaudeAppsGatewaySessions(configDir).length, 2);

  await removeClaudeAppsGatewaySession("https://a.example.com:8443", configDir);
  assert.equal(existsSync(first.sourceFile), false);
  assert.equal(readClaudeAppsGatewaySession("https://a.example.com:8443", configDir), undefined);
  assert.equal(await resolveClaudeAppsGatewaySession("https://a.example.com:8443", configDir), undefined);
});

test("expired sessions refresh and persist the new tokens", async (t) => {
  const configDir = tempConfigDir(t);
  const gateway = await fakeGateway(t, async (request, response, body) => {
    assert.equal(request.url, "/oauth/token");
    assert.equal(request.headers["content-type"], "application/x-www-form-urlencoded");
    assert.equal(body, "grant_type=refresh_token&refresh_token=old");
    json(response, 200, { access_token: "new", expires_in: 3600, token_type: "Bearer" });
  });
  persistClaudeAppsGatewaySession(session(configDir, gateway.url, { accessToken: "stale", expiresAt: 1, refreshToken: "old" }));

  const resolved = await resolveClaudeAppsGatewaySession(gateway.url, configDir);
  assert.equal(resolved?.accessToken, "new");
  assert.equal(resolved?.refreshToken, "old");
  assert.ok((resolved?.expiresAt ?? 0) > Date.now() / 1000 + 3000);
  assert.equal(readClaudeAppsGatewaySession(gateway.url, configDir)?.accessToken, "new");
});

test("F-GATEWAY-53 a token answer with no email takes the session's e-mail from the access token's claims", async (t) => {
  const configDir = tempConfigDir(t);
  const accessToken = `h.${Buffer.from(JSON.stringify({ email: "a@example.test", sub: "u-1" })).toString("base64url")}.s`;
  const gateway = await fakeGateway(t, async (_request, response) => {
    json(response, 200, { access_token: accessToken, expires_in: 3600, token_type: "Bearer" });
  });
  persistClaudeAppsGatewaySession(session(configDir, gateway.url, { accessToken: "stale", expiresAt: 1, refreshToken: "old" }));

  const resolved = await resolveClaudeAppsGatewaySession(gateway.url, configDir);
  assert.equal(resolved?.email, "a@example.test");
});

test("a token answer's email wins over the e-mail in the access token's claims", async (t) => {
  const configDir = tempConfigDir(t);
  const accessToken = `h.${Buffer.from(JSON.stringify({ email: "a@example.test", sub: "u-1" })).toString("base64url")}.s`;
  const gateway = await fakeGateway(t, async (_request, response) => {
    json(response, 200, { access_token: accessToken, email: "b@example.test", expires_in: 3600, token_type: "Bearer" });
  });
  persistClaudeAppsGatewaySession(session(configDir, gateway.url, { accessToken: "stale", expiresAt: 1, refreshToken: "old" }));

  const resolved = await resolveClaudeAppsGatewaySession(gateway.url, configDir);
  assert.equal(resolved?.email, "b@example.test");
});

test("a refresh that cannot be saved is kept in memory, so a rotated refresh token is not lost", async (t) => {
  const configDir = tempConfigDir(t);
  let tokenCalls = 0;
  const gateway = await fakeGateway(t, async (_request, response) => {
    tokenCalls += 1;
    json(response, 200, { access_token: "new", expires_in: 3600, refresh_token: "rotated", token_type: "Bearer" });
  });
  const stored = session(configDir, gateway.url, { accessToken: "stale", expiresAt: 1, refreshToken: "old" });
  persistClaudeAppsGatewaySession(stored);
  const directory = path.dirname(stored.sourceFile);
  t.mock.method(console, "warn", () => undefined);
  chmodSync(directory, 0o500);
  try {
    assert.equal((await resolveClaudeAppsGatewaySession(gateway.url, configDir))?.refreshToken, "rotated");
    const again = await resolveClaudeAppsGatewaySession(gateway.url, configDir);
    assert.equal(again?.accessToken, "new");
    assert.equal(again?.refreshToken, "rotated");
    assert.equal(tokenCalls, 1);
  } finally {
    chmodSync(directory, 0o700);
  }
});

test("sign-out waits for a refresh in flight, so the refresh cannot write the session back", async (t) => {
  const configDir = tempConfigDir(t);
  let release;
  const released = new Promise((resolve) => {
    release = resolve;
  });
  const gateway = await fakeGateway(t, async (_request, response) => {
    await released;
    json(response, 200, { access_token: "new", expires_in: 3600, refresh_token: "rotated", token_type: "Bearer" });
  });
  const stored = session(configDir, gateway.url, { accessToken: "stale", expiresAt: 1, refreshToken: "old" });
  persistClaudeAppsGatewaySession(stored);

  const resolving = resolveClaudeAppsGatewaySession(gateway.url, configDir);
  const removing = removeClaudeAppsGatewaySession(gateway.url, configDir);
  release();
  await Promise.all([resolving, removing]);
  assert.equal(existsSync(stored.sourceFile), false);
});

test("sign-out drops a refreshed session that could not be saved", { skip: (process.platform === "win32" || process.getuid?.() === 0) && "chmod cannot make a directory unwritable on Windows or for root" }, async (t) => {
  const configDir = tempConfigDir(t);
  const gateway = await fakeGateway(t, async (_request, response) => {
    json(response, 200, { access_token: "new", expires_in: 3600, refresh_token: "rotated", token_type: "Bearer" });
  });
  const stored = session(configDir, gateway.url, { accessToken: "stale", expiresAt: 1, refreshToken: "old" });
  persistClaudeAppsGatewaySession(stored);
  const directory = path.dirname(stored.sourceFile);
  t.mock.method(console, "warn", () => undefined);
  chmodSync(directory, 0o500);
  try {
    assert.equal((await resolveClaudeAppsGatewaySession(gateway.url, configDir))?.refreshToken, "rotated");
  } finally {
    chmodSync(directory, 0o700);
  }

  await removeClaudeAppsGatewaySession(gateway.url, configDir);
  assert.equal(await resolveClaudeAppsGatewaySession(gateway.url, configDir), undefined);
});

test("a valid session resolves without a refresh", async (t) => {
  const configDir = tempConfigDir(t);
  const gateway = await fakeGateway(t, async (_request, response) => json(response, 500, {}));
  persistClaudeAppsGatewaySession(session(configDir, gateway.url, { accessToken: "valid", refreshToken: "old" }));

  assert.equal((await resolveClaudeAppsGatewaySession(gateway.url, configDir))?.accessToken, "valid");
  assert.equal(gateway.requests.length, 0);
});

test("a 401 on refresh is an auth error and leaves the file in place", async (t) => {
  const configDir = tempConfigDir(t);
  const gateway = await fakeGateway(t, async (_request, response) => json(response, 401, { error: "invalid_grant" }));
  const stored = session(configDir, gateway.url, { accessToken: "stale", expiresAt: 1, refreshToken: "old" });
  persistClaudeAppsGatewaySession(stored);

  await assert.rejects(refreshClaudeAppsGatewaySession(stored), ClaudeAppsGatewayAuthError);
  await assert.rejects(resolveClaudeAppsGatewaySession(gateway.url, configDir), ClaudeAppsGatewayAuthError);
  assert.ok(existsSync(stored.sourceFile));
});

test("a 5xx on refresh is a plain error", async (t) => {
  const configDir = tempConfigDir(t);
  const gateway = await fakeGateway(t, async (_request, response) => json(response, 503, { error: "unavailable" }));
  const stored = session(configDir, gateway.url, { accessToken: "stale", expiresAt: 1, refreshToken: "old" });

  await assert.rejects(refreshClaudeAppsGatewaySession(stored), (error) => !(error instanceof ClaudeAppsGatewayAuthError) && /503/.test(error.message));
});

test("concurrent resolves share one refresh", async (t) => {
  const configDir = tempConfigDir(t);
  const gateway = await fakeGateway(t, async (_request, response) => {
    await new Promise((resolve) => setTimeout(resolve, 50));
    json(response, 200, { access_token: `fresh-${gateway.requests.length}`, expires_in: 3600, refresh_token: "rotated" });
  });
  persistClaudeAppsGatewaySession(session(configDir, gateway.url, { accessToken: "stale", expiresAt: 1, refreshToken: "old" }));

  const results = await Promise.all(Array.from({ length: 5 }, () => resolveClaudeAppsGatewaySession(gateway.url, configDir)));
  assert.equal(gateway.requests.length, 1);
  assert.deepEqual(results.map((item) => item?.accessToken), Array(5).fill("fresh-1"));
});

test("a 401 adopts a newer refresh token another process already wrote", async (t) => {
  const configDir = tempConfigDir(t);
  let stored;
  const gateway = await fakeGateway(t, async (_request, response) => {
    persistClaudeAppsGatewaySession({ ...stored, accessToken: "peer-access", expiresAt: Math.floor(Date.now() / 1000) + 3600, refreshToken: "peer" });
    json(response, 401, { error: "invalid_grant" });
  });
  stored = session(configDir, gateway.url, { accessToken: "stale", expiresAt: 1, refreshToken: "old" });
  persistClaudeAppsGatewaySession(stored);

  const resolved = await resolveClaudeAppsGatewaySession(gateway.url, configDir);
  assert.equal(resolved?.accessToken, "peer-access");
  assert.equal(resolved?.refreshToken, "peer");
});

test("models come from /v1/models with display names", async (t) => {
  const configDir = tempConfigDir(t);
  const gateway = await fakeGateway(t, async (request, response) => {
    assert.equal(request.method, "GET");
    assert.equal(request.url, "/v1/models");
    assert.equal(request.headers.authorization, "Bearer tok");
    json(response, 200, { data: [{ display_name: "Claude Sonnet 4.6", id: "claude-sonnet-4-6" }, { id: "claude-haiku-4-5" }] });
  });

  const result = await fetchClaudeAppsGatewayModels(session(configDir, gateway.url, { accessToken: "tok" }));
  assert.deepEqual(result, {
    modelDisplayNames: { "claude-sonnet-4-6": "Claude Sonnet 4.6" },
    models: ["claude-sonnet-4-6", "claude-haiku-4-5"]
  });
});

test("token claims read an id and groups, and read nothing from a token that is not a JWT", () => {
  const payload = Buffer.from(JSON.stringify({ groups: ["authors", 7, "admins"], sub: "u-1" })).toString("base64url");
  assert.deepEqual(claudeAppsGatewayTokenClaims(`h.${payload}.s`), { groups: ["authors", "admins"], sub: "u-1" });
  const withEmail = Buffer.from(JSON.stringify({ email: "dev@example.test", sub: "u-1" })).toString("base64url");
  assert.deepEqual(claudeAppsGatewayTokenClaims(`h.${withEmail}.s`), { email: "dev@example.test", groups: [], sub: "u-1" });
  const noClaims = Buffer.from(JSON.stringify({ groups: "authors", sub: "" })).toString("base64url");
  assert.deepEqual(claudeAppsGatewayTokenClaims(`h.${noClaims}.s`), { groups: [] });
  assert.deepEqual(claudeAppsGatewayTokenClaims("opaque-token"), { groups: [] });
  assert.deepEqual(claudeAppsGatewayTokenClaims("h.%%%.s"), { groups: [] });
  assert.deepEqual(claudeAppsGatewayTokenClaims(`h.${Buffer.from("[1]").toString("base64url")}.s`), { groups: [] });
});

test("a gateway request gives up after the time it was given", async (t) => {
  const gateway = await openSocketGateway(t, () => undefined);
  await assert.rejects(
    gatewayRequest(`${gateway.url}/healthz`, { method: "GET" }, "health check", { timeoutMs: 50 }),
    /health check timed out after 50ms/
  );
});

test("a gateway request stops reading at the cap it was given", async (t) => {
  const gateway = await openSocketGateway(t, (_request, response) => {
    response.writeHead(200, { "content-type": "text/plain" });
    response.write("x".repeat(1024 * 1024));
  });
  const { text } = await gatewayRequest(`${gateway.url}/`, { method: "GET" }, "landing page", { maxBytes: 1024 });
  assert.ok(text.length >= 1024 && text.length <= 4096, `read ${text.length} characters`);
});

test("a token refresh and a model list do not follow a redirect to another address", async (t) => {
  const elsewhere = await canary(t);
  const gateway = await fakeGateway(t, async (request, response) => {
    response.writeHead(307, { location: `${elsewhere.url}${request.url}` });
    response.end();
  });
  const stored = session(tempConfigDir(t), gateway.url, { accessToken: "tok", expiresAt: 1, refreshToken: "old" });

  const refreshError = await refreshClaudeAppsGatewaySession(stored).catch((error) => error);
  const modelsError = await fetchClaudeAppsGatewayModels(stored).catch((error) => error);

  assert.deepEqual(elsewhere.received, []);
  assert.match(refreshError.message, new RegExp(`HTTP 307 redirect to ${elsewhere.url} not followed`));
  assert.match(modelsError.message, new RegExp(`HTTP 307 redirect to ${elsewhere.url} not followed`));
});

test("a model list follows a redirect to another path of the same gateway", async (t) => {
  const gateway = await fakeGateway(t, async (request, response) => {
    if (request.url === "/v1/models") {
      response.writeHead(307, { location: "/v1/models/" });
      return response.end();
    }
    assert.equal(request.headers.authorization, "Bearer tok");
    json(response, 200, { data: [{ id: "claude-sonnet-4-6" }] });
  });

  const result = await fetchClaudeAppsGatewayModels(session(tempConfigDir(t), gateway.url));
  assert.deepEqual(result.models, ["claude-sonnet-4-6"]);
  assert.deepEqual(gateway.requests.map((request) => request.url), ["/v1/models", "/v1/models/"]);
});

async function canary(t) {
  const received = [];
  const server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
    });
    request.on("end", () => {
      received.push({ body, headers: request.headers, method: request.method, url: request.url });
      json(response, 200, {});
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return { received, url: `http://127.0.0.1:${server.address().port}` };
}

async function openSocketGateway(t, handler) {
  const sockets = new Set();
  const server = createServer(handler);
  server.on("connection", (socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => {
    for (const socket of sockets) socket.destroy();
    server.close(resolve);
  }));
  return { url: `http://127.0.0.1:${server.address().port}` };
}

function tempConfigDir(t) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "llmr-cag-store-"));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  return dir;
}

function session(configDir, gatewayUrl, fields = {}) {
  return {
    accessToken: "tok",
    expiresAt: Math.floor(Date.now() / 1000) + 3600,
    gatewayUrl,
    models: ["claude-sonnet-4-6"],
    sourceFile: claudeAppsGatewaySessionFile(gatewayUrl, configDir),
    ...fields
  };
}

async function fakeGateway(t, handler) {
  const requests = [];
  const server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
    });
    request.on("end", () => {
      requests.push({ body, url: request.url });
      Promise.resolve(handler(request, response, body)).catch((error) => {
        response.writeHead(599);
        response.end(String(error));
      });
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return { requests, url: `http://127.0.0.1:${server.address().port}` };
}

function json(response, status, body) {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
}
