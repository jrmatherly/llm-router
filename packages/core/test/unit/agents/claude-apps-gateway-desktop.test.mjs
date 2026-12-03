import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { readAppsGatewayCaps } from "@llmr/core/agents/claude-apps-gateway/admin-api.ts";
import {
  desktopAppsGatewayAdminTarget,
  desktopAppsGatewayLoginStartRequest,
  readDesktopAppsGatewayIdentity,
  signOutDesktopAppsGateway
} from "@llmr/core/agents/claude-apps-gateway/desktop.ts";
import { startClaudeAppsGatewayLogin, waitClaudeAppsGatewayLoginSession } from "@llmr/core/agents/claude-apps-gateway/device-login-service.ts";
import { claudeAppsGatewaySessionFile, persistClaudeAppsGatewaySession } from "@llmr/core/agents/claude-apps-gateway/session-store.ts";
import { addAppsGateway, removeAppsGateway, setAppsGatewayAdminKey } from "@llmr/core/config/config.ts";

const deviceGrant = "urn:ietf:params:oauth:grant-type:device_code";
const addressRule = "Claude apps gateway URL must use https:, or http: for a loopback host.";

test("a desktop sign-in start drops inMemory, so the sign-in is stored", async (t) => {
  const configDir = tempConfigDir(t);
  const gateway = await fakeGateway(t, () => [200, { access_token: "tok", expires_in: 3600, refresh_token: "ref" }]);
  const request = desktopAppsGatewayLoginStartRequest({ gatewayUrl: gateway.url, inMemory: true });
  assert.deepEqual(request, { gatewayUrl: gateway.url });

  const start = await startClaudeAppsGatewayLogin(request, { configDir });
  const { result, session } = await waitClaudeAppsGatewayLoginSession({ sessionId: start.sessionId, timeoutMs: 5000 });

  assert.equal(result.status, "confirmed");
  assert.equal(session, undefined);
  assert.ok(existsSync(claudeAppsGatewaySessionFile(gateway.url, configDir)));
});

test("a stored session whose refresh the gateway refuses reads as a sign-in that ended, and any other refresh failure is thrown", async (t) => {
  let tokenStatus = 401;
  const gateway = await fakeGateway(t, () => [tokenStatus, { error: tokenStatus === 401 ? "invalid_grant" : "server_error" }]);

  const refused = tempConfigDir(t);
  storeExpiredSession(gateway.url, refused);
  assert.deepEqual(await readDesktopAppsGatewayIdentity(gateway.url, { configDir: refused }), { rejected: true, state: "signed-out" });

  tokenStatus = 500;
  const failing = tempConfigDir(t);
  storeExpiredSession(gateway.url, failing);
  await assert.rejects(readDesktopAppsGatewayIdentity(gateway.url, { configDir: failing }), /HTTP 500/);
});

test("desktop sign-out removes the stored session and says whether there was one", async (t) => {
  const configDir = tempConfigDir(t);
  const url = "https://gw.example.test";
  persistClaudeAppsGatewaySession({
    accessToken: "tok",
    expiresAt: Math.floor(Date.now() / 1000) + 3600,
    gatewayUrl: url,
    models: [],
    sourceFile: claudeAppsGatewaySessionFile(url, configDir)
  });

  assert.deepEqual(await signOutDesktopAppsGateway(url, { configDir }), { signedOut: true });
  assert.equal(existsSync(claudeAppsGatewaySessionFile(url, configDir)), false);
  assert.deepEqual(await signOutDesktopAppsGateway(url, { configDir }), { signedOut: false });
});

test("a desktop sign-out by an address the gateway rule tidies removes the stored session", async (t) => {
  const configDir = tempConfigDir(t);
  const url = "https://gw.example.test";
  persistClaudeAppsGatewaySession({
    accessToken: "tok",
    expiresAt: Math.floor(Date.now() / 1000) + 3600,
    gatewayUrl: url,
    models: [],
    sourceFile: claudeAppsGatewaySessionFile(url, configDir)
  });

  assert.deepEqual(await signOutDesktopAppsGateway(" HTTPS://GW.Example.Test/path?x=1 ", { configDir }), { signedOut: true });
  assert.equal(existsSync(claudeAppsGatewaySessionFile(url, configDir)), false);
});

test("a desktop identity read refuses an address the gateway rule refuses", async (t) => {
  const configDir = tempConfigDir(t);
  const url = "https://gw.example.test";
  persistClaudeAppsGatewaySession({
    accessToken: "old",
    expiresAt: Math.floor(Date.now() / 1000) - 10,
    gatewayUrl: url,
    models: [],
    sourceFile: claudeAppsGatewaySessionFile(url, configDir)
  });

  for (const refused of ["http://gw.example.test", "not an address", ""]) {
    await assert.rejects(readDesktopAppsGatewayIdentity(refused, { configDir }), { message: addressRule }, JSON.stringify(refused));
  }
});

test("a desktop sign-out refuses an address the gateway rule refuses and removes nothing", async (t) => {
  const configDir = tempConfigDir(t);
  const url = "https://gw.example.test";
  persistClaudeAppsGatewaySession({
    accessToken: "tok",
    expiresAt: Math.floor(Date.now() / 1000) + 3600,
    gatewayUrl: url,
    models: [],
    sourceFile: claudeAppsGatewaySessionFile(url, configDir)
  });

  for (const refused of ["http://gw.example.test", "not an address"]) {
    await assert.rejects(signOutDesktopAppsGateway(refused, { configDir }), { message: addressRule }, JSON.stringify(refused));
  }
  assert.ok(existsSync(claudeAppsGatewaySessionFile(url, configDir)));
});

test("the desktop app's admin call carries the stored session", async (t) => {
  const configDir = tempConfigDir(t);
  const gateway = await fakeGateway(t, () => [500, { error: "server_error" }]);
  const gatewayId = await listGateway(t, gateway.url);
  persistClaudeAppsGatewaySession({
    accessToken: "stored-desktop-token",
    expiresAt: Math.floor(Date.now() / 1000) + 3600,
    gatewayUrl: gateway.url,
    models: [],
    sourceFile: claudeAppsGatewaySessionFile(gateway.url, configDir)
  });

  const target = await desktopAppsGatewayAdminTarget({ gatewayId }, { configDir });

  assert.equal(target.gateway.id, gatewayId);
  assert.equal(target.session.accessToken, "stored-desktop-token");
});

test("a stored session the gateway will not refresh reads as no session", async (t) => {
  const configDir = tempConfigDir(t);
  const gateway = await fakeGateway(t, () => [401, { error: "invalid_grant" }]);
  const gatewayId = await listGateway(t, gateway.url);
  storeExpiredSession(gateway.url, configDir);

  const target = await desktopAppsGatewayAdminTarget({ gatewayId }, { configDir });

  assert.equal(target.gateway.id, gatewayId);
  assert.equal(target.session, undefined);
});

test("a desktop admin call for a gateway that is not listed is refused", async () => {
  await assert.rejects(desktopAppsGatewayAdminTarget({ gatewayId: "not-listed" }), { message: "This gateway is not listed." });
});

test("a desktop admin call with no request is refused as not listed", async () => {
  await assert.rejects(desktopAppsGatewayAdminTarget(undefined), { message: "This gateway is not listed." });
});

test("a refresh the gateway cannot answer for now leaves a stored key to read the caps, and with no key the refresh error is thrown", async (t) => {
  const configDir = tempConfigDir(t);
  const gateway = await fakeGateway(t, () => [503, { error: "temporarily_unavailable" }]);
  const gatewayId = await listGateway(t, gateway.url);
  storeExpiredSession(gateway.url, configDir);

  await assert.rejects(readAppsGatewayCaps(() => desktopAppsGatewayAdminTarget({ gatewayId }, { configDir })), /HTTP 503/);

  await setAppsGatewayAdminKey(gatewayId, "stored-key-1", "read");
  const result = await readAppsGatewayCaps(() => desktopAppsGatewayAdminTarget({ gatewayId }, { configDir }));
  assert.equal(result.state, "ok");
  assert.equal(result.via, "key");
  assert.deepEqual(gateway.capsKeys, ["stored-key-1"]);
});

async function listGateway(t, url) {
  const { id } = (await addAppsGateway({ name: "Team", url })).find((gateway) => gateway.url === url);
  t.after(() => removeAppsGateway(id));
  return id;
}

function storeExpiredSession(gatewayUrl, configDir) {
  persistClaudeAppsGatewaySession({
    accessToken: "old",
    expiresAt: Math.floor(Date.now() / 1000) - 10,
    gatewayUrl,
    models: [],
    refreshToken: "r1",
    sourceFile: claudeAppsGatewaySessionFile(gatewayUrl, configDir)
  });
}

function tempConfigDir(t) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "llmr-cag-desktop-"));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  return dir;
}

async function fakeGateway(t, token) {
  const capsKeys = [];
  const server = createServer((request, response) => {
    request.resume();
    request.on("end", () => {
      const url = `http://127.0.0.1:${server.address().port}`;
      if (request.url?.startsWith("/v1/organizations/spend_limits?") && request.headers["x-api-key"]) {
        capsKeys.push(request.headers["x-api-key"]);
        return json(response, 200, { data: [], has_more: false });
      }
      if (request.url === "/.well-known/oauth-authorization-server") {
        return json(response, 200, { grant_types_supported: [deviceGrant, "refresh_token"], issuer: url });
      }
      if (request.url === "/oauth/device_authorization" && request.method === "POST") {
        return json(response, 200, { device_code: "dc", expires_in: 600, interval: 0, user_code: "WDJB-MJHT", verification_uri: `${url}/device` });
      }
      if (request.url === "/oauth/token" && request.method === "POST") {
        const [status, payload] = token();
        return json(response, status, payload);
      }
      json(response, 404, { error: "not_found" });
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return { capsKeys, url: `http://127.0.0.1:${server.address().port}` };
}

function json(response, status, body) {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
}
