import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  claudeAppsGatewayCandidateId,
  claudeAppsGatewayCandidates,
  importClaudeAppsGatewayProvider,
  signOutClaudeAppsGateway
} from "@llmr/core/agents/local-providers/claude-apps-gateway.ts";
import { claudeAppsGatewaySessionFile, persistClaudeAppsGatewaySession } from "@llmr/core/agents/claude-apps-gateway/session-store.ts";
import { appsGatewaySecretRef, writeAppsGatewayVersion } from "@llmr/core/agents/claude-apps-gateway/supervisor/versions.ts";
import { addAppsGateway, addOwnedAppsGateway, appsGatewayStateDir, removeAppsGateway } from "@llmr/core/config/config.ts";

test("no sessions means no candidates", (t) => {
  assert.deepEqual(claudeAppsGatewayCandidates(tempConfigDir(t)), []);
});

test("a stored session becomes an importable candidate and a bearer provider", async (t) => {
  const configDir = tempConfigDir(t);
  const gateway = await fakeGateway(t);
  persistClaudeAppsGatewaySession(session(configDir, gateway.url, { accessToken: "session-access-token-7f3a", models: ["claude-sonnet-4-6"] }));

  const [candidate] = claudeAppsGatewayCandidates(configDir);
  assert.equal(candidate.kind, "claude-apps-gateway");
  assert.equal(candidate.id, `claude-apps-gateway:127.0.0.1-${gateway.port}`);
  assert.equal(candidate.id, claudeAppsGatewayCandidateId(gateway.url));
  assert.equal(candidate.name, `Claude apps gateway (127.0.0.1:${gateway.port})`);
  assert.equal(candidate.protocol, "anthropic_messages");
  assert.equal(candidate.importable, true);
  assert.equal(candidate.status, "available");
  assert.deepEqual(candidate.models, ["claude-sonnet-4-6"]);

  const result = await importClaudeAppsGatewayProvider(candidate, [], configDir);
  assert.equal(result.provider.baseUrl, gateway.url);
  assert.equal(result.provider.apiKey, "llmr-local-agent-login");
  assert.equal(result.provider.name, candidate.name);
  assert.deepEqual(result.provider.models, ["claude-sonnet-4-6", "claude-opus-4-6"]);
  assert.deepEqual(result.provider.modelDisplayNames, { "claude-opus-4-6": "Claude Opus 4.6" });
  assert.equal(result.providerPlugins.length, 2);
  assert.equal(result.providerPlugins[0].key, "llmr-local-agent-__LLMR_PROVIDER_NAME_SLUG__-claude-apps-gateway-oauth");
  assert.equal(result.providerPlugins[1].key, "llmr-local-agent-__LLMR_PROVIDER_NAME_SLUG__-claude-apps-gateway-oauth-internal");
  assert.equal(result.providerPlugins[1].providerName, "__LLMR_PROVIDER_INTERNAL_NAME__");
  assert.deepEqual(result.providerPlugins[0].claudeAppsGateway, { url: gateway.url });
  assert.deepEqual(result.providerPlugins[1].claudeAppsGateway, { url: gateway.url });
  assert.equal(result.providerPlugins[0].auth.headers.authorization, "Bearer llmr-local-agent-login");
  assert.equal(JSON.stringify(result).includes("session-access-token-7f3a"), false, "the session token is not in the import result");
});

test("import falls back to the stored models when the live list fails", async (t) => {
  const configDir = tempConfigDir(t);
  const gateway = await fakeGateway(t, { modelsStatus: 500 });
  persistClaudeAppsGatewaySession(session(configDir, gateway.url, { models: ["claude-haiku-4-5"] }));

  const [candidate] = claudeAppsGatewayCandidates(configDir);
  const result = await importClaudeAppsGatewayProvider(candidate, [candidate.name], configDir);
  assert.deepEqual(result.provider.models, ["claude-haiku-4-5"]);
  assert.equal(result.provider.name, `${candidate.name} 2`);
});

test("an expired session without a refresh token is locked", (t) => {
  const configDir = tempConfigDir(t);
  persistClaudeAppsGatewaySession(session(configDir, "https://gw.example.com", { expiresAt: 1 }));

  const [candidate] = claudeAppsGatewayCandidates(configDir);
  assert.equal(candidate.importable, false);
  assert.equal(candidate.status, "locked");
  assert.match(candidate.detail, /sign in again/i);
});

test("an expired session with a refresh token stays importable", (t) => {
  const configDir = tempConfigDir(t);
  persistClaudeAppsGatewaySession(session(configDir, "https://gw.example.com", { expiresAt: 1, refreshToken: "ref" }));

  assert.equal(claudeAppsGatewayCandidates(configDir)[0].importable, true);
});

test("a refresh token the gateway rejects locks the candidate and import asks for a new sign-in", async (t) => {
  const configDir = tempConfigDir(t);
  const gateway = await fakeGateway(t, { tokenStatus: 400 });
  persistClaudeAppsGatewaySession(session(configDir, gateway.url, { expiresAt: 1, refreshToken: "revoked" }));
  const [candidate] = claudeAppsGatewayCandidates(configDir);
  assert.equal(candidate.importable, true);

  await assert.rejects(importClaudeAppsGatewayProvider(candidate, [], configDir), /Sign in again/);
  const [after] = claudeAppsGatewayCandidates(configDir);
  assert.equal(after.status, "locked");
  assert.equal(after.importable, false);
});

test("import fails with the model-list error when no models are known", async (t) => {
  const configDir = tempConfigDir(t);
  const gateway = await fakeGateway(t, { modelsStatus: 403 });
  persistClaudeAppsGatewaySession(session(configDir, gateway.url, { models: [] }));
  const [candidate] = claudeAppsGatewayCandidates(configDir);
  await assert.rejects(importClaudeAppsGatewayProvider(candidate, [], configDir), /HTTP 403/);
});

test("two gateways give two candidates", (t) => {
  const configDir = tempConfigDir(t);
  persistClaudeAppsGatewaySession(session(configDir, "https://a.example.com"));
  persistClaudeAppsGatewaySession(session(configDir, "https://b.example.com:8443"));

  assert.deepEqual(claudeAppsGatewayCandidates(configDir).map((candidate) => candidate.id), [
    "claude-apps-gateway:a.example.com",
    "claude-apps-gateway:b.example.com-8443"
  ]);
});

test("sign-out by candidate id removes that gateway's session and leaves another gateway's", async (t) => {
  const configDir = tempConfigDir(t);
  persistClaudeAppsGatewaySession(session(configDir, "https://a.example.com"));
  persistClaudeAppsGatewaySession(session(configDir, "https://b.example.com:8443"));

  assert.deepEqual(await signOutClaudeAppsGateway({ candidateId: "claude-apps-gateway:a.example.com" }, configDir), { signedOut: true });
  assert.deepEqual(claudeAppsGatewayCandidates(configDir).map((candidate) => candidate.id), ["claude-apps-gateway:b.example.com-8443"]);
  assert.deepEqual(await signOutClaudeAppsGateway({ candidateId: "claude-apps-gateway:a.example.com" }, configDir), { signedOut: false });
});

test("an owned gateway that forwards to this LLM Router is not imported as its provider", async (t) => {
  const configDir = tempConfigDir(t);
  const gateway = await fakeGateway(t);
  await listOwnedGateway(t, gateway.url, { kind: "llmr" });
  persistClaudeAppsGatewaySession(session(configDir, gateway.url, { accessToken: "session-access-token-7f3a" }));

  const [candidate] = claudeAppsGatewayCandidates(configDir);
  await assert.rejects(importClaudeAppsGatewayProvider(candidate, [], configDir), {
    message: "This gateway sends its requests to this LLM Router, so it cannot also be one of its providers."
  });
});

for (const host of ["localhost", "[::1]"]) {
  test(`a session stored under ${host} on an owned gateway's port is not imported as its provider`, async (t) => {
    const configDir = tempConfigDir(t);
    const gateway = await fakeGateway(t);
    await listOwnedGateway(t, gateway.url, { kind: "llmr" });
    persistClaudeAppsGatewaySession(session(configDir, `http://${host}:${gateway.port}`, { accessToken: "session-access-token-7f3a" }));

    const [candidate] = claudeAppsGatewayCandidates(configDir);
    await assert.rejects(importClaudeAppsGatewayProvider(candidate, [], configDir), {
      message: "This gateway sends its requests to this LLM Router, so it cannot also be one of its providers."
    });
  });
}

test("a session on another port of this machine than an owned gateway's imports as a provider", async (t) => {
  const configDir = tempConfigDir(t);
  const gateway = await fakeGateway(t);
  const other = await fakeGateway(t);
  await listOwnedGateway(t, other.url, { kind: "llmr" });
  persistClaudeAppsGatewaySession(session(configDir, gateway.url, { accessToken: "session-access-token-7f3a" }));

  const [candidate] = claudeAppsGatewayCandidates(configDir);
  const result = await importClaudeAppsGatewayProvider(candidate, [], configDir);
  assert.equal(result.provider.baseUrl, gateway.url);
});

test("an owned gateway with an anthropic upstream imports as a provider", async (t) => {
  const configDir = tempConfigDir(t);
  const gateway = await fakeGateway(t);
  await listOwnedGateway(t, gateway.url, { kind: "anthropic" });
  persistClaudeAppsGatewaySession(session(configDir, gateway.url, { accessToken: "session-access-token-7f3a" }));

  const [candidate] = claudeAppsGatewayCandidates(configDir);
  const result = await importClaudeAppsGatewayProvider(candidate, [], configDir);
  assert.equal(result.provider.baseUrl, gateway.url);
  assert.deepEqual(result.provider.models, ["claude-sonnet-4-6", "claude-opus-4-6"]);
});

test("a listed remote gateway imports as a provider", async (t) => {
  const configDir = tempConfigDir(t);
  const gateway = await fakeGateway(t);
  const [listed] = (await addAppsGateway({ name: "Remote", url: gateway.url })).filter((item) => item.url === gateway.url);
  t.after(() => removeAppsGateway(listed.id));
  persistClaudeAppsGatewaySession(session(configDir, gateway.url, { accessToken: "session-access-token-7f3a" }));

  const [candidate] = claudeAppsGatewayCandidates(configDir);
  const result = await importClaudeAppsGatewayProvider(candidate, [], configDir);
  assert.equal(result.provider.baseUrl, gateway.url);
});

test("a session on another host whose port is an owned gateway's is not refused", async (t) => {
  const configDir = tempConfigDir(t);
  const gateway = await fakeGateway(t);
  await listOwnedGateway(t, gateway.url, { kind: "llmr" });
  // Expired with no refresh token, so the import stops at the sign-in and opens no connection to that host.
  persistClaudeAppsGatewaySession(session(configDir, `https://gw.example.test:${gateway.port}`, { expiresAt: 1 }));

  const [candidate] = claudeAppsGatewayCandidates(configDir);
  await assert.rejects(importClaudeAppsGatewayProvider(candidate, [], configDir), /Sign in again/);
});

test("an owned gateway with no active version on the session's port does not refuse the import", async (t) => {
  const configDir = tempConfigDir(t);
  const gateway = await fakeGateway(t);
  await listOwnedGateway(t, gateway.url, { kind: "llmr" }, { version: false });
  persistClaudeAppsGatewaySession(session(configDir, gateway.url, { accessToken: "session-access-token-7f3a" }));

  const [candidate] = claudeAppsGatewayCandidates(configDir);
  const result = await importClaudeAppsGatewayProvider(candidate, [], configDir);
  assert.equal(result.provider.baseUrl, gateway.url);
});

async function listOwnedGateway(t, url, upstream, { version = true } = {}) {
  const id = randomUUID();
  const ref = (name) => appsGatewaySecretRef(id, name);
  if (version) await writeAppsGatewayVersion(id, {
    adminGroups: ["admins"],
    autoIncludeBuiltinModels: true,
    drainSeconds: 25,
    extra: {},
    listen: { host: "127.0.0.1", port: Number(new URL(url).port) },
    oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr", clientSecretRef: ref("oidc-client-secret"), issuer: "https://idp.example.com" },
    session: { jwtSecretRefs: [ref("jwt-secret")], ttlHours: 8 },
    store: { postgresUrlRef: ref("postgres-url") },
    upstream: upstream.kind === "anthropic" ? { apiKeyRef: ref("upstream-api-key"), kind: "anthropic" } : upstream
  });
  await addOwnedAppsGateway({ activeVersion: 1, id, mode: "owned", name: "Owned", stateDir: appsGatewayStateDir(id), url });
  t.after(() => removeAppsGateway(id));
}

function tempConfigDir(t) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "llmr-cag-provider-"));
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

async function fakeGateway(t, options = {}) {
  const server = createServer((request, response) => {
    if (request.url === "/oauth/token" && options.tokenStatus) {
      response.writeHead(options.tokenStatus, { "content-type": "application/json" });
      response.end(JSON.stringify({ error: "invalid_grant" }));
      return;
    }
    if (request.url === "/v1/models" && request.headers.authorization === "Bearer session-access-token-7f3a" && !options.modelsStatus) {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ data: [{ id: "claude-sonnet-4-6" }, { display_name: "Claude Opus 4.6", id: "claude-opus-4-6" }] }));
      return;
    }
    response.writeHead(options.modelsStatus ?? 404);
    response.end("{}");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const port = server.address().port;
  return { port, url: `http://127.0.0.1:${port}` };
}
