import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  appsGatewayAdminSessionIdleMs,
  appsGatewayAdminSessionMaxMs,
  dropAppsGatewayAdminSession,
  keepAppsGatewayAdminSession,
  resolveAppsGatewayAdminSession
} from "@llmr/core/agents/claude-apps-gateway/admin-sessions.ts";
import { claudeAppsGatewaySessionFile } from "@llmr/core/agents/claude-apps-gateway/session-store.ts";

const day = 24 * 60 * 60 * 1000;
let clock = Date.now();

// Each test starts a day after the last, so the sessions an earlier test kept have gone idle by then.
function nextClock() {
  clock += day;
  return clock;
}

test("a kept session is found by its handle and its gateway's address", async () => {
  const now = nextClock();
  const kept = session("https://a.example.test", now);
  const handle = keepAppsGatewayAdminSession(kept, now);
  assert.equal(await resolveAppsGatewayAdminSession(handle, "https://a.example.test/", now), kept);
});

test("a handle from one gateway finds nothing at another address", async () => {
  const now = nextClock();
  const handle = keepAppsGatewayAdminSession(session("https://a.example.test", now), now);
  assert.equal(await resolveAppsGatewayAdminSession(handle, "https://b.example.test", now), undefined);
});

test("an unknown handle and a missing handle find nothing", async () => {
  const now = nextClock();
  keepAppsGatewayAdminSession(session("https://a.example.test", now), now);
  assert.equal(await resolveAppsGatewayAdminSession("made-up", "https://a.example.test", now), undefined);
  assert.equal(await resolveAppsGatewayAdminSession(undefined, "https://a.example.test", now), undefined);
});

test("an expired session is refreshed in memory, and nothing is written to the config directory", async (t) => {
  const now = nextClock();
  const configDir = tempConfigDir(t);
  const gateway = await fakeGateway(t, (_request, response) => json(response, 200, { access_token: "fresh", expires_in: 3600, refresh_token: "r2" }));
  const handle = keepAppsGatewayAdminSession(session(gateway.url, now, { configDir, expiresAt: Math.floor(now / 1000) - 10, refreshToken: "r1" }), now);

  const refreshed = await resolveAppsGatewayAdminSession(handle, gateway.url, now);

  assert.equal(refreshed?.accessToken, "fresh");
  assert.equal(refreshed?.refreshToken, "r2");
  assert.deepEqual(readdirSync(configDir), []);
  assert.equal(gateway.requests.length, 1);
});

test("a refresh the gateway refuses drops the handle", async (t) => {
  const now = nextClock();
  const gateway = await fakeGateway(t, (_request, response) => json(response, 401, { error: "invalid_grant" }));
  const handle = keepAppsGatewayAdminSession(session(gateway.url, now, { expiresAt: Math.floor(now / 1000) - 10, refreshToken: "r1" }), now);

  assert.equal(await resolveAppsGatewayAdminSession(handle, gateway.url, now), undefined);
  assert.equal(dropAppsGatewayAdminSession(handle, gateway.url), false);
});

test("a refresh that keeps failing does not keep the session alive", async (t) => {
  const now = nextClock();
  const gateway = await fakeGateway(t, (_request, response) => json(response, 500, { error: "server_error" }));
  const handle = keepAppsGatewayAdminSession(session(gateway.url, now, { expiresAt: Math.floor(now / 1000) - 10, refreshToken: "r1" }), now);

  await assert.rejects(resolveAppsGatewayAdminSession(handle, gateway.url, now + 50 * 60 * 1000));
  const requestsBefore = gateway.requests.length;
  assert.equal(await resolveAppsGatewayAdminSession(handle, gateway.url, now + 61 * 60 * 1000), undefined);
  assert.equal(gateway.requests.length, requestsBefore);
});

test("a refresh the gateway cannot answer for now is thrown and keeps the handle", async (t) => {
  const now = nextClock();
  const gateway = await fakeGateway(t, (_request, response) => json(response, 503, { error: "temporarily_unavailable" }));
  const handle = keepAppsGatewayAdminSession(session(gateway.url, now, { expiresAt: Math.floor(now / 1000) - 10, refreshToken: "r1" }), now);

  await assert.rejects(resolveAppsGatewayAdminSession(handle, gateway.url, now), /HTTP 503/);
  assert.equal(dropAppsGatewayAdminSession(handle, gateway.url), true);
});

test("two resolves at once of a session that needs a refresh make one call to the gateway", async (t) => {
  const now = nextClock();
  const gateway = await fakeGateway(t, (_request, response) => {
    setTimeout(() => json(response, 200, { access_token: "fresh", expires_in: 3600, refresh_token: "r2" }), 50);
  });
  const handle = keepAppsGatewayAdminSession(session(gateway.url, now, { expiresAt: Math.floor(now / 1000) - 10, refreshToken: "r1" }), now);

  const [first, second] = await Promise.all([
    resolveAppsGatewayAdminSession(handle, gateway.url, now),
    resolveAppsGatewayAdminSession(handle, gateway.url, now)
  ]);

  assert.equal(first?.accessToken, "fresh");
  assert.equal(second?.accessToken, "fresh");
  assert.equal(gateway.requests.length, 1);
});

test("a refreshed session is kept on its handle, so the next load does not refresh again", async (t) => {
  const now = nextClock();
  const gateway = await fakeGateway(t, (_request, response) => json(response, 200, {
    access_token: "fresh",
    // The fresh token's expiry counts from the real clock, which this file's clock runs days ahead of.
    expires_in: 365 * day / 1000,
    refresh_token: "r2"
  }));
  const handle = keepAppsGatewayAdminSession(session(gateway.url, now, { expiresAt: Math.floor(now / 1000) - 10, refreshToken: "r1" }), now);

  await resolveAppsGatewayAdminSession(handle, gateway.url, now);
  const again = await resolveAppsGatewayAdminSession(handle, gateway.url, now);

  assert.equal(again?.accessToken, "fresh");
  assert.equal(gateway.requests.length, 1);
});

test("the limits are one hour idle and eight hours in all", () => {
  assert.equal(appsGatewayAdminSessionIdleMs, 3_600_000);
  assert.equal(appsGatewayAdminSessionMaxMs, 28_800_000);
});

test("a session nobody has used for an hour is gone", async () => {
  const now = nextClock();
  const handle = keepAppsGatewayAdminSession(session("https://a.example.test", now), now);
  assert.equal(await resolveAppsGatewayAdminSession(handle, "https://a.example.test", now + appsGatewayAdminSessionIdleMs + 1), undefined);
  assert.equal(dropAppsGatewayAdminSession(handle, "https://a.example.test"), false);
});

test("a session in use is gone eight hours after it began", async () => {
  const now = nextClock();
  const handle = keepAppsGatewayAdminSession(session("https://a.example.test", now), now);
  const halfHour = 30 * 60 * 1000;
  for (let elapsed = halfHour; elapsed <= appsGatewayAdminSessionMaxMs; elapsed += halfHour) {
    assert.ok(await resolveAppsGatewayAdminSession(handle, "https://a.example.test", now + elapsed), `found ${elapsed / halfHour} half hours in`);
  }
  assert.equal(await resolveAppsGatewayAdminSession(handle, "https://a.example.test", now + appsGatewayAdminSessionMaxMs + 1), undefined);
});

test("the sixty-fifth session pushes out the one used longest ago, not the one kept first", async () => {
  const now = nextClock();
  const handles = [];
  for (let index = 0; index < 64; index += 1) {
    handles.push(keepAppsGatewayAdminSession(session("https://a.example.test", now), now + index));
  }
  assert.ok(await resolveAppsGatewayAdminSession(handles[0], "https://a.example.test", now + 64));
  keepAppsGatewayAdminSession(session("https://a.example.test", now), now + 65);

  assert.ok(await resolveAppsGatewayAdminSession(handles[0], "https://a.example.test", now + 66));
  assert.equal(await resolveAppsGatewayAdminSession(handles[1], "https://a.example.test", now + 66), undefined);
  assert.ok(await resolveAppsGatewayAdminSession(handles[2], "https://a.example.test", now + 66));
});

test("a dropped handle finds nothing, and dropping it twice says so", async () => {
  const now = nextClock();
  const handle = keepAppsGatewayAdminSession(session("https://a.example.test", now), now);
  assert.equal(dropAppsGatewayAdminSession(handle, "https://a.example.test"), true);
  assert.equal(dropAppsGatewayAdminSession(handle, "https://a.example.test"), false);
  assert.equal(dropAppsGatewayAdminSession(undefined, "https://a.example.test"), false);
  assert.equal(await resolveAppsGatewayAdminSession(handle, "https://a.example.test", now), undefined);
});

test("an address that is not allowed is refused with or without a handle", async () => {
  const now = nextClock();
  const handle = keepAppsGatewayAdminSession(session("https://a.example.test", now), now);
  await assert.rejects(resolveAppsGatewayAdminSession(handle, "http://a.example.test", now), /must use https/);
  await assert.rejects(resolveAppsGatewayAdminSession(undefined, "http://a.example.test", now), /must use https/);
  await assert.rejects(resolveAppsGatewayAdminSession("made-up", "http://a.example.test", now), /must use https/);
});

test("a sign-out that names another gateway's address keeps the session", async () => {
  const now = nextClock();
  const kept = session("https://a.example.test", now);
  const handle = keepAppsGatewayAdminSession(kept, now);
  assert.equal(dropAppsGatewayAdminSession(handle, "https://b.example.test"), false);
  assert.equal(await resolveAppsGatewayAdminSession(handle, "https://a.example.test", now), kept);
  assert.equal(dropAppsGatewayAdminSession(handle, "https://a.example.test/"), true);
});

function session(gatewayUrl, nowMs, { configDir = os.tmpdir(), ...fields } = {}) {
  return {
    accessToken: "tok",
    expiresAt: Math.floor(nowMs / 1000) + day / 1000,
    gatewayUrl,
    models: [],
    sourceFile: claudeAppsGatewaySessionFile(gatewayUrl, configDir),
    ...fields
  };
}

function tempConfigDir(t) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "llmr-cag-admin-"));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  return dir;
}

async function fakeGateway(t, tokenHandler) {
  const requests = [];
  const server = createServer((request, response) => {
    request.resume();
    request.on("end", () => {
      requests.push(request.url);
      if (request.url === "/oauth/token" && request.method === "POST") {
        tokenHandler(request, response);
        return;
      }
      json(response, 404, { error: "not_found" });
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
