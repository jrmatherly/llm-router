import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";
import { writeFakeAppsGateway } from "../../support/fake-apps-gateway.mjs";
import { reserveLoopbackPort } from "../../support/loopback-listener.mjs";
import { removeTestDir, testTempRoot } from "../../support/test-temp-dir.mjs";

const previousRuntimeEnv = {
  appData: process.env.LLMR_INTERNAL_APP_DATA_DIR,
  home: process.env.LLMR_INTERNAL_HOME_DIR,
  modelCatalog: process.env.LLMR_MODEL_CATALOG_PATH,
  userData: process.env.LLMR_INTERNAL_USER_DATA_DIR
};
const runtimeRoot = mkdtempSync(path.join(testTempRoot, "llmr-web-management-test-"));
process.env.LLMR_INTERNAL_APP_DATA_DIR = path.join(runtimeRoot, "app-data");
process.env.LLMR_INTERNAL_HOME_DIR = path.join(runtimeRoot, "home");
process.env.LLMR_INTERNAL_USER_DATA_DIR = path.join(runtimeRoot, "user-data");
// The management server downloads the model catalog at start. A local file keeps it offline.
process.env.LLMR_MODEL_CATALOG_PATH = path.resolve("packages", "core", "models.json");

after(() => {
  setOptionalEnv("LLMR_INTERNAL_APP_DATA_DIR", previousRuntimeEnv.appData);
  setOptionalEnv("LLMR_INTERNAL_HOME_DIR", previousRuntimeEnv.home);
  setOptionalEnv("LLMR_MODEL_CATALOG_PATH", previousRuntimeEnv.modelCatalog);
  setOptionalEnv("LLMR_INTERNAL_USER_DATA_DIR", previousRuntimeEnv.userData);
  removeTestDir(runtimeRoot, ["config.sqlite", "request-logs.sqlite", "usage.sqlite"]);
});

test("normalizeExternalHttpTarget accepts absolute http, https, and LLMR plugin URLs only", async () => {
  const { normalizeExternalHttpTarget } = await import("@llmr/core/web/management-server.ts");
  assert.equal(normalizeExternalHttpTarget(""), undefined);
  assert.equal(normalizeExternalHttpTarget(undefined), undefined);
  assert.equal(normalizeExternalHttpTarget("about:blank"), undefined);
  assert.equal(normalizeExternalHttpTarget(" https://example.com/path?q=1 "), "https://example.com/path?q=1");
  assert.equal(normalizeExternalHttpTarget("http://localhost:3458/"), "http://localhost:3458/");
  assert.throws(() => normalizeExternalHttpTarget("file:///etc/passwd"), /Only http, https, and LLMR plugin URLs/);
  assert.throws(() => normalizeExternalHttpTarget("javascript:alert(1)"), /Only http, https, and LLMR plugin URLs/);
  assert.throws(() => normalizeExternalHttpTarget("example.com"), /valid absolute URL/);
});

test("a server started with startGateway: false starts no supervisor for an owned gateway at boot", { skip: process.platform === "win32" }, async (t) => {
  const { randomUUID } = await import("node:crypto");
  const { findGatewayProcesses } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/process-identity.ts");
  const { readAppsGatewayOwner } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/ownership.ts");
  const { appsGatewaySecretRef, writeAppsGatewayVersion } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/versions.ts");
  const { appsGatewayStateDir, removeAppsGateway } = await import("@llmr/core/config/config.ts");
  const { replacePersistedSecret, updatePersistedAppConfig } = await import("@llmr/core/config/config-repository.ts");
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const id = randomUUID();
  const port = await reserveLoopbackPort();
  const stateDir = appsGatewayStateDir(id);
  const configFile = path.join(stateDir, "gateway.yaml");
  const refs = ["oidc-client-secret", "jwt-secret", "postgres-url", "upstream-api-key"].map((name) => appsGatewaySecretRef(id, name));
  for (const ref of refs) await replacePersistedSecret(ref, `value-of-${ref}`);
  await writeAppsGatewayVersion(id, {
    adminGroups: ["admins"],
    autoIncludeBuiltinModels: true,
    drainSeconds: 25,
    extra: {},
    listen: { host: "127.0.0.1", port },
    oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr", clientSecretRef: refs[0], issuer: "https://idp.example.com" },
    session: { jwtSecretRefs: [refs[1]], ttlHours: 8 },
    store: { postgresUrlRef: refs[2] },
    upstream: { keyRef: refs[3], kind: "anthropic" }
  });
  const binaryPath = writeFakeAppsGateway(path.join(runtimeRoot, `fake-claude-${id}`));
  const record = { binaryPath, id, mode: "owned", name: "Owned", stateDir, url: `http://127.0.0.1:${port}` };
  await updatePersistedAppConfig((current) => ({ ...current, appsGateways: [...(current?.appsGateways ?? []), record] }));
  t.after(async () => {
    for (const { pid } of findGatewayProcesses(configFile)) {
      try {
        process.kill(pid, "SIGKILL");
      } catch {}
    }
    await removeAppsGateway(id);
  });

  const runtime = await startWebManagementServer({ authToken: "test-web-auth-token-0123456789abcdef", host: "127.0.0.1", port: 0, startGateway: false });
  try {
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.equal(await readAppsGatewayOwner(id), undefined);
    assert.deepEqual(findGatewayProcesses(configFile), []);
  } finally {
    await runtime.close();
  }
});

test("the runtime keeps the token out of its URL", async () => {
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const authToken = "test-web-auth-token-0123456789abcdef";
  const runtime = await startWebManagementServer({ authToken, host: "127.0.0.1", port: 0, startGateway: false });
  try {
    assert.equal(new URL(runtime.url).search, "");
    assert.equal(new URL(runtime.url).hash, "");
    assert.equal(runtime.authToken, authToken);
    assert.equal(runtime.tokenGenerated, false);
    assert.equal(runtime.openUrl, runtime.url, "a supplied token is not put in any URL");
  } finally {
    await runtime.close();
  }
});

test("a generated token is offered once, in the fragment, and survives escaping", async (t) => {
  const previous = process.env.LLMR_WEB_AUTH_TOKEN;
  t.after(() => setOptionalEnv("LLMR_WEB_AUTH_TOKEN", previous));
  delete process.env.LLMR_WEB_AUTH_TOKEN;
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const runtime = await startWebManagementServer({ host: "127.0.0.1", port: 0, startGateway: false });
  try {
    assert.equal(runtime.tokenGenerated, true);
    assert.equal(new URL(runtime.openUrl).search, "");
    assert.equal(decodeURIComponent(new URL(runtime.openUrl).hash.slice("#llmr_web_token=".length)), runtime.authToken);
  } finally {
    await runtime.close();
  }
});

test("a supplied token is never part of what LLMR prints, a generated one is", async () => {
  const { describeWebManagementUrl } = await import("@llmr/core/web/management-server.ts");
  const url = "http://127.0.0.1:3458/";
  const openUrl = `${url}#llmr_web_token=secret-value`;
  assert.equal(describeWebManagementUrl({ openUrl: url, tokenGenerated: false, url }), `${url} (sign in with your LLMR_WEB_AUTH_TOKEN)`);
  assert.equal(describeWebManagementUrl({ openUrl, tokenGenerated: true, url }), openUrl);
});

test("the supervisor API's start line names its address, and warns off loopback", async () => {
  const { describeAppsGatewaySupervisorApi } = await import("@llmr/core/web/management-server.ts");
  assert.deepEqual(describeAppsGatewaySupervisorApi(null), { lines: [], warnings: [] });
  assert.deepEqual(describeAppsGatewaySupervisorApi({ host: "127.0.0.1", port: 3459 }), {
    lines: ["The supervisor API is running at http://127.0.0.1:3459/"],
    warnings: []
  });
  assert.deepEqual(describeAppsGatewaySupervisorApi({ host: "::1", port: 3459 }).warnings, []);
  assert.deepEqual(describeAppsGatewaySupervisorApi({ host: "localhost", port: 3459 }), {
    lines: ["The supervisor API is running at http://localhost:3459/"],
    warnings: []
  });
  assert.deepEqual(describeAppsGatewaySupervisorApi({ host: "0.0.0.0", port: 3459 }), {
    lines: ["The supervisor API is running at http://0.0.0.0:3459/"],
    warnings: ["Warning: the supervisor API listens on 0.0.0.0, which is not loopback. Supervisors poll it in plain http, which carries their token in the clear, and it checks nothing but a supervisor's token. Keep it on a network you trust."]
  });
  assert.equal(describeAppsGatewaySupervisorApi({ host: "::", port: 3459 }).lines[0], "The supervisor API is running at http://[::]:3459/");
});

test("the start names the hosts LLMR_APPS_GATEWAY_HTTP_HOSTS accepts in plain http and what crosses, and each entry it ignores and why, in one warning", async () => {
  const { describeAppsGatewayHttpHosts } = await import("@llmr/core/web/management-server.ts");
  assert.deepEqual(describeAppsGatewayHttpHosts({}), []);
  assert.deepEqual(describeAppsGatewayHttpHosts({ LLMR_APPS_GATEWAY_HTTP_HOSTS: " , " }), []);
  assert.deepEqual(describeAppsGatewayHttpHosts({ LLMR_APPS_GATEWAY_HTTP_HOSTS: "gateway,llmr,gw.example.com" }), [
    "Warning: LLMR_APPS_GATEWAY_HTTP_HOSTS accepts gateway, llmr in plain http as a gateway's address and as a gateway's LLM Router upstream, so a gateway admin's sign-in tokens and admin key, the forwarder key, and every prompt and reply cross that network in the clear. A name is not a network: list only names of a private network you trust. LLMR_APPS_GATEWAY_HTTP_HOSTS does not accept \"gw.example.com\": only one name of a private network is accepted: 1 to 63 of a to z, 0 to 9 and -, with no dot, port or address."
  ]);
});

test("an exported database opened alone holds every committed row, with no -wal or -shm entry", async (t) => {
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const { USAGE_DB_FILE } = await import("@llmr/core/config/constants.ts");
  const Database = createRequire(path.join(process.cwd(), "package.json"))("better-sqlite3");
  mkdirSync(path.dirname(USAGE_DB_FILE), { recursive: true });
  const writer = new Database(USAGE_DB_FILE);
  t.after(() => writer.close());
  writer.pragma("journal_mode = WAL");
  writer.pragma("wal_autocheckpoint = 0");
  writer.exec("CREATE TABLE IF NOT EXISTS export_probe (id INTEGER PRIMARY KEY, body TEXT)");
  const insert = writer.prepare("INSERT INTO export_probe (body) VALUES (?)");
  // About 5 MB, so the export writes the database in more than one piece.
  for (let index = 0; index < 500; index += 1) insert.run(`row ${index}`.padEnd(10_000, "x"));
  const written = writer.prepare("SELECT count(*) AS n FROM export_probe").get().n;

  const authToken = "test-web-auth-token-0123456789abcdef";
  const runtime = await startWebManagementServer({ authToken, host: "127.0.0.1", port: 0, startGateway: false });
  t.after(() => runtime.close());
  const exported = (await rpc(runtime.url, authToken, "exportData")).value;
  t.after(() => rmSync(exported.file, { force: true }));

  const payload = JSON.parse(readFileSync(exported.file, "utf8"));
  const entry = payload.files.find((file) => file.name === path.basename(USAGE_DB_FILE));
  const aloneDir = mkdtempSync(path.join(testTempRoot, "llmr-export-alone-"));
  let reader;
  t.after(() => {
    reader?.close();
    rmSync(aloneDir, { force: true, recursive: true });
  });
  const alone = path.join(aloneDir, "usage.sqlite");
  writeFileSync(alone, Buffer.from(entry.base64, "base64"));
  reader = new Database(alone, { readonly: true });
  assert.equal(reader.pragma("integrity_check", { simple: true }), "ok");
  assert.equal(reader.prepare("SELECT count(*) AS n FROM export_probe").get().n, written);
  assert.deepEqual(payload.files.map((file) => file.name).filter((name) => /-(wal|shm)$/.test(name)), []);
});

test("a token set in the environment must be at least 32 characters", async (t) => {
  const previous = process.env.LLMR_WEB_AUTH_TOKEN;
  t.after(() => setOptionalEnv("LLMR_WEB_AUTH_TOKEN", previous));
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  process.env.LLMR_WEB_AUTH_TOKEN = "short-token";
  await assert.rejects(startWebManagementServer({ host: "127.0.0.1", port: 0, startGateway: false }), /LLMR_WEB_AUTH_TOKEN must be at least 32 characters.*openssl rand -base64 32/);
});

test("the token is gone from the environment once the server has read it", async (t) => {
  const previous = process.env.LLMR_WEB_AUTH_TOKEN;
  t.after(() => setOptionalEnv("LLMR_WEB_AUTH_TOKEN", previous));
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  process.env.LLMR_WEB_AUTH_TOKEN = "test-web-auth-token-0123456789abcdef";
  const runtime = await startWebManagementServer({ host: "127.0.0.1", port: 0, startGateway: false });
  try {
    assert.equal(process.env.LLMR_WEB_AUTH_TOKEN, undefined);
    assert.equal(runtime.authToken, "test-web-auth-token-0123456789abcdef");
    assert.equal(runtime.tokenGenerated, false);
  } finally {
    await runtime.close();
  }
});

test("a non-loopback bind needs an explicit opt-in", async (t) => {
  const previous = process.env.LLMR_WEB_ALLOW_REMOTE;
  t.after(() => setOptionalEnv("LLMR_WEB_ALLOW_REMOTE", previous));
  delete process.env.LLMR_WEB_ALLOW_REMOTE;
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const authToken = "test-web-auth-token-0123456789abcdef";
  for (const host of ["0.0.0.0", "192.0.2.1", "127.0.0.2"]) {
    await assert.rejects(startWebManagementServer({ authToken, host, port: 0, startGateway: false }), /--allow-remote/, host);
  }
  for (const host of ["127.0.0.1", "localhost", "LOCALHOST", "::1", "[::1]"]) {
    const runtime = await startWebManagementServer({ authToken, host, port: 0, startGateway: false });
    await runtime.close();
  }
  const remote = await startWebManagementServer({ allowRemote: true, authToken, host: "0.0.0.0", port: 0, startGateway: false });
  await remote.close();
  process.env.LLMR_WEB_ALLOW_REMOTE = "true";
  await assert.rejects(startWebManagementServer({ authToken, host: "0.0.0.0", port: 0, startGateway: false }), /--allow-remote/, "only 1 opts in");
  process.env.LLMR_WEB_ALLOW_REMOTE = "1";
  const optedIn = await startWebManagementServer({ authToken, host: "0.0.0.0", port: 0, startGateway: false });
  await optedIn.close();
});

test("every response forbids framing and sends no referrer", async () => {
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const authToken = "test-web-auth-token-0123456789abcdef";
  const runtime = await startWebManagementServer({ authToken, host: "127.0.0.1", port: 0, startGateway: false });
  try {
    const endpoint = new URL("/api/llmr/rpc", runtime.url);
    const body = JSON.stringify({ args: [], method: "getAppInfo" });
    const responses = {
      "GET /": await fetch(runtime.url),
      "RPC 200": await fetch(endpoint, { body, headers: { "content-type": "application/json", "x-llmr-web-auth": authToken }, method: "POST" }),
      "RPC 401": await fetch(endpoint, { body, headers: { "content-type": "application/json" }, method: "POST" }),
      "OPTIONS 204": await fetch(endpoint, { headers: { origin: "http://127.0.0.1:8000" }, method: "OPTIONS" })
    };
    assert.deepEqual(Object.values(responses).map((response) => response.status).slice(1), [200, 401, 204]);
    for (const [name, response] of Object.entries(responses)) {
      assert.match(response.headers.get("content-security-policy") ?? "", /frame-ancestors 'none'/, name);
      assert.equal(response.headers.get("referrer-policy"), "same-origin", name);
      assert.equal(response.headers.get("x-frame-options"), "DENY", name);
      assert.equal(response.headers.get("x-content-type-options"), "nosniff", name);
    }
  } finally {
    await runtime.close();
  }
});

test("resolveRendererRoot falls back to the app resources when the CLI runs from a copy outside the app", async () => {
  const { resolveRendererRoot } = await import("@llmr/core/web/management-server.ts");
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-renderer-root-test-"));
  try {
    const copiedCliDir = path.join(root, "home", ".llm-router", "bin");
    const resourcesPath = path.join(root, "LLM Router.app", "Contents", "Resources");
    const bundledRenderer = path.join(resourcesPath, "app.asar", "dist", "renderer");
    mkdirSync(path.join(bundledRenderer, "pages", "home"), { recursive: true });
    writeFileSync(path.join(bundledRenderer, "pages", "home", "index.html"), "<html></html>");

    assert.equal(resolveRendererRoot(copiedCliDir, resourcesPath), bundledRenderer);
    assert.equal(resolveRendererRoot(copiedCliDir, undefined), path.resolve(copiedCliDir, "..", "renderer"));

    const besideCli = path.join(root, "dist", "renderer");
    mkdirSync(path.join(besideCli, "pages", "home"), { recursive: true });
    writeFileSync(path.join(besideCli, "pages", "home", "index.html"), "<html></html>");
    assert.equal(resolveRendererRoot(path.join(root, "dist", "main"), resourcesPath), besideCli, "a renderer beside the CLI wins");
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

test("#1835 web RPC rejects hostile browser sources even with a valid token", async () => {
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const runtime = await startWebManagementServer({ authToken: "source-test", host: "127.0.0.1", port: 0, startGateway: false });
  try {
    for (const [headers, rejected] of [
      [{ origin: "https://evil.example" }, "https://evil.example"],
      [{ referer: "https://evil.example/page" }, "https://evil.example/page"],
      [{ origin: "null" }, "null"],
      [{ origin: "file://localhost" }, "file://localhost"],
      [{ origin: "http://127.0.0.1:8000", referer: "https://evil.example/page" }, "https://evil.example/page"],
      [{ referer: "not a url" }, "not a url"]
    ]) {
      const response = await fetch(new URL("/api/llmr/rpc", runtime.url), {
        body: JSON.stringify({ args: [], method: "getAppInfo" }),
        headers: { "content-type": "application/json", "x-llmr-web-auth": "source-test", ...headers },
        method: "POST"
      });
      assert.equal(response.status, 403, JSON.stringify(headers));
      const payload = await response.json();
      assert.equal(payload.ok, false);
      assert.ok(payload.error.message.includes(rejected), payload.error.message);
      assert.match(payload.error.message, /LLMR_PUBLIC_BASE_URL/);
    }
    const trustedReferer = await fetch(new URL("/api/llmr/rpc", runtime.url), {
      body: JSON.stringify({ args: [], method: "getAppInfo" }),
      headers: { "content-type": "application/json", "x-llmr-web-auth": "source-test", referer: "http://127.0.0.1:8000/page" },
      method: "POST"
    });
    assert.equal(trustedReferer.status, 200);
  } finally {
    await runtime.close();
  }
});

test("#1835 browser origins support explicit public URLs and allowlists", async (t) => {
  const previousPublic = process.env.LLMR_PUBLIC_BASE_URL;
  const previousAllowed = process.env.LLMR_WEB_ALLOWED_ORIGINS;
  process.env.LLMR_PUBLIC_BASE_URL = "https://llmr.example.com/";
  process.env.LLMR_WEB_ALLOWED_ORIGINS = "https://tools.example.com, http://192.168.1.20:3458";
  t.after(() => {
    setOptionalEnv("LLMR_PUBLIC_BASE_URL", previousPublic);
    setOptionalEnv("LLMR_WEB_ALLOWED_ORIGINS", previousAllowed);
  });
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const runtime = await startWebManagementServer({ authToken: "remote-test", host: "127.0.0.1", port: 0, startGateway: false });
  try {
    for (const origin of ["https://llmr.example.com", "https://tools.example.com", "http://192.168.1.20:3458"]) {
      const response = await fetch(new URL("/api/llmr/rpc", runtime.url), {
        body: JSON.stringify({ args: [], method: "getAppInfo" }),
        headers: { "content-type": "application/json", "x-llmr-web-auth": "remote-test", origin, referer: `${origin}/page` },
        method: "POST"
      });
      assert.equal(response.status, 200, origin);
      assert.equal(response.headers.get("access-control-allow-origin"), origin);
    }
    for (const origin of ["https://tools.example.com", "http://127.0.0.1:8000"]) {
      const preflight = await fetch(new URL("/api/llmr/rpc", runtime.url), { headers: { origin }, method: "OPTIONS" });
      assert.equal(preflight.status, 204, origin);
      assert.equal(preflight.headers.get("access-control-allow-origin"), origin);
    }
    const denied = await fetch(new URL("/api/llmr/rpc", runtime.url), { headers: { origin: "https://evil.example" }, method: "OPTIONS" });
    assert.equal(denied.status, 403);
    assert.equal(denied.headers.get("access-control-allow-origin"), null);
  } finally {
    await runtime.close();
  }
});

test("#1835 a wildcard bind trusts a browser on the server's own address and port only", async () => {
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const runtime = await startWebManagementServer({ allowRemote: true, authToken: "lan-test", host: "0.0.0.0", port: 0, startGateway: false });
  try {
    const port = runtime.server.address().port;
    const statusFor = async (origin) => (await fetch(`http://127.0.0.1:${port}/api/llmr/rpc`, {
      body: JSON.stringify({ args: [], method: "getAppInfo" }),
      headers: { "content-type": "application/json", "x-llmr-web-auth": "lan-test", origin },
      method: "POST"
    })).status;
    assert.equal(await statusFor(`http://192.0.2.1:${port}`), 200);
    assert.equal(await statusFor(`https://192.0.2.1:${port}`), 403);
    assert.equal(await statusFor(`http://192.0.2.1:${port + 1}`), 403);
    assert.equal(await statusFor(`http://lan.example:${port}`), 403);
  } finally {
    await runtime.close();
  }
});

test("web RPC accepts loopback tools with a valid auth token", async () => {
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const authToken = "test-web-auth-token";
  const runtime = await startWebManagementServer({
    authToken,
    host: "127.0.0.1",
    port: 0,
    startGateway: false
  });
  try {
    const endpoint = new URL("/api/llmr/rpc", runtime.url);
    const response = await fetch(endpoint, {
      body: JSON.stringify({ args: [], method: "getAppInfo" }),
      headers: {
        "content-type": "application/json",
        "origin": "http://127.0.0.1:8000",
        "referer": "http://127.0.0.1:8000/",
        "x-llmr-web-auth": authToken
      },
      method: "POST"
    });
    const payload = await response.json();

    assert.equal(response.status, 200);
    assert.equal(payload.ok, true);
    assert.equal(payload.value.name, "LLM Router");
  } finally {
    await runtime.close();
  }
});

test("#1835 getConfig and saveConfig redact provider credentials without overwriting them", async (t) => {
  const { loadAppConfig, saveAppConfig } = await import("@llmr/core/config/config.ts");
  const { gatewayService } = await import("@llmr/core/gateway/service.ts");
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const secrets = /first-secret|second-secret|header-secret|credential-secret/;
  const config = await loadAppConfig();
  config.Providers = [
    {
      api_base_url: "http://127.0.0.1:9/v1",
      api_key: "first-secret",
      credentials: [{ api_key: "credential-secret", id: "credential" }],
      extraHeaders: { Authorization: "Bearer header-secret", "x-visible": "visible" },
      id: "first",
      models: ["alpha"],
      name: "First",
      type: "openai_chat_completions"
    },
    { api_base_url: "http://127.0.0.1:9/v1", api_key: "second-secret", id: "second", models: ["beta"], name: "Second", type: "openai_chat_completions" }
  ];
  await saveAppConfig(config);
  const status = gatewayService.getStatus();
  t.mock.method(gatewayService, "start", async () => status);
  t.mock.method(gatewayService, "updateConfig", async () => status);
  const token = "redaction-test";
  const runtime = await startWebManagementServer({ authToken: token, host: "127.0.0.1", port: 0, startGateway: false });
  const stored = async (id) => (await loadAppConfig()).Providers.find((provider) => provider.id === id);
  try {
    let current = (await rpc(runtime.url, token, "getConfig")).value;
    assert.doesNotMatch(JSON.stringify(current), secrets);
    assert.equal(current.Providers[0].extraHeaders["x-visible"], "visible");

    const misplaced = await fetch(new URL("/api/llmr/rpc", runtime.url), {
      body: JSON.stringify({ args: [{ apiKey: current.Providers[0].api_key, baseUrl: "http://127.0.0.1:9/v1" }], method: "getProviderCatalogModels" }),
      headers: { "content-type": "application/json", "x-llmr-web-auth": token },
      method: "POST"
    });
    assert.equal(misplaced.status, 500, "only a config or a probe may carry a reference");

    current.toolHub = { ...current.toolHub, llm: { ...current.toolHub?.llm, apiKey: current.Providers[0].api_key } };
    current.Providers.reverse();
    current.Providers[1].name = "Renamed";
    const saved = await rpc(runtime.url, token, "saveConfig", [current, { applyProfile: false }]);
    assert.equal(saved.ok, true);
    assert.doesNotMatch(JSON.stringify(saved.value.config), secrets);
    assert.equal((await stored("first")).api_key, "first-secret");
    assert.equal((await stored("first")).name, "Renamed");
    assert.equal((await stored("first")).extraHeaders.Authorization, "Bearer header-secret");
    assert.equal((await stored("first")).credentials[0].api_key, "credential-secret");
    assert.equal((await stored("second")).api_key, "second-secret");
    assert.equal((await loadAppConfig()).toolHub.llm.apiKey, "first-secret", "a key the UI copied into Tool Hub is restored");
    assert.equal(saved.value.config.toolHub.llm.apiKey, saved.value.config.Providers.find((provider) => provider.id === "first").api_key);

    const stale = await fetch(new URL("/api/llmr/rpc", runtime.url), {
      body: JSON.stringify({ args: [current, { applyProfile: false }], method: "saveConfig" }),
      headers: { "content-type": "application/json", "x-llmr-web-auth": token },
      method: "POST"
    });
    assert.equal(stale.status, 409, "restoring masks must keep config conflict detection");

    current = saved.value.config;
    current.Providers[1].api_key = "replacement-secret";
    current = (await rpc(runtime.url, token, "saveConfig", [current, { applyProfile: false }])).value.config;
    assert.doesNotMatch(JSON.stringify(current), /replacement-secret/);
    assert.equal((await stored("first")).api_key, "replacement-secret");

    current.Providers[1].api_key = "";
    await rpc(runtime.url, token, "saveConfig", [current, { applyProfile: false }]);
    assert.equal((await stored("first")).api_key ?? "", "");
  } finally {
    await runtime.close();
  }
});

test("#1835 a probe from the web UI reaches the provider with the saved key", async (t) => {
  const { loadAppConfig, saveAppConfig } = await import("@llmr/core/config/config.ts");
  const { gatewayService } = await import("@llmr/core/gateway/service.ts");
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const seen = [];
  const provider = createServer((request, response) => {
    seen.push(`${request.headers.authorization ?? ""} ${request.headers["x-api-key"] ?? ""}`);
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ data: [{ id: "alpha", object: "model" }], object: "list" }));
  });
  await listen(provider, 0);
  const baseUrl = `http://127.0.0.1:${provider.address().port}/v1`;
  const config = await loadAppConfig();
  config.Providers = [{ api_base_url: baseUrl, api_key: "probe-secret", id: "probe", models: ["alpha"], name: "Probe", type: "openai_chat_completions" }];
  await saveAppConfig(config);
  const status = gatewayService.getStatus();
  t.mock.method(gatewayService, "start", async () => status);
  t.mock.method(gatewayService, "updateConfig", async () => status);
  const token = "probe-test";
  const runtime = await startWebManagementServer({ authToken: token, host: "127.0.0.1", port: 0, startGateway: false });
  try {
    const reference = (await rpc(runtime.url, token, "getConfig")).value.Providers[0].api_key;
    assert.doesNotMatch(reference, /probe-secret/);
    await rpc(runtime.url, token, "probeProvider", [{ apiKey: reference, baseUrl, mode: "models" }]);
    assert.ok(seen.length > 0, "the probe reached the provider");
    assert.ok(seen.some((headers) => headers.includes("probe-secret")), seen.join(" | "));
    assert.ok(!seen.some((headers) => headers.includes("REDACTED")), "the reference text is never sent upstream");
  } finally {
    await runtime.close();
    await new Promise((resolve) => provider.close(resolve));
  }
});

test("web RPC routes the Claude apps gateway login triplet", async () => {
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const authToken = "test-web-auth-token";
  const runtime = await startWebManagementServer({ authToken, host: "127.0.0.1", port: 0, startGateway: false });
  try {
    const payload = await rpc(runtime.url, authToken, "cancelClaudeAppsGatewayLogin", [{ sessionId: "nope" }]);
    assert.equal(payload.ok, true);
    assert.deepEqual(payload.value, { canceled: false });
    const wait = await rpc(runtime.url, authToken, "waitClaudeAppsGatewayLogin", [{ sessionId: "nope", timeoutMs: 10 }]);
    assert.equal(wait.value.status, "canceled");
    const signOut = await rpc(runtime.url, authToken, "signOutClaudeAppsGateway", [{ candidateId: "claude-apps-gateway:nope" }]);
    assert.deepEqual(signOut.value, { signedOut: false });
  } finally {
    await runtime.close();
  }
});

test("web RPC adds and removes a managed apps gateway", async () => {
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const authToken = "test-web-auth-token";
  const runtime = await startWebManagementServer({ authToken, host: "127.0.0.1", port: 0, startGateway: false });
  try {
    const added = await rpc(runtime.url, authToken, "addAppsGateway", [{ name: "Team", url: "http://127.0.0.1:18080" }]);
    assert.equal(added.ok, true);
    assert.equal(added.value.length, 1);
    assert.equal(added.value[0].name, "Team");
    assert.equal(added.value[0].url, "http://127.0.0.1:18080");
    const removed = await rpc(runtime.url, authToken, "removeAppsGateway", [added.value[0].id]);
    assert.equal(removed.ok, true);
    assert.deepEqual(removed.value, []);
  } finally {
    await runtime.close();
  }
});

test("web RPC's check of an owned gateway draft on the server's own web port answers that the port is LLM Router's own", { skip: process.platform === "win32" }, async () => {
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const authToken = "test-web-auth-token";
  const runtime = await startWebManagementServer({ authToken, host: "127.0.0.1", port: 0, startGateway: false });
  try {
    const port = Number(new URL(runtime.url).port);
    const draft = {
      adminGroups: ["admins"],
      // A path that names nothing, so no claude is run.
      binaryPath: path.join(os.tmpdir(), `no-claude-${randomUUID()}`),
      clientId: "llmr",
      clientSecret: "client-secret",
      issuer: "https://idp.example.com",
      name: "Team",
      port,
      postgresUrl: "postgres://gw:pw@127.0.0.1:5432/gateway",
      upstream: { kind: "llmr" }
    };
    const checked = await rpc(runtime.url, authToken, "checkOwnedAppsGatewayDraft", [draft]);
    assert.equal(checked.ok, true);
    assert.ok(checked.value.problems.includes(`Port ${port} is LLM Router's own: its web page uses it.`), checked.value.problems.join("\n"));
  } finally {
    await runtime.close();
  }
});

test("web RPC reads a gateway's status", async (t) => {
  const gateway = await startFakeAppsGateway(t);
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const authToken = "test-web-auth-token";
  const runtime = await startWebManagementServer({ authToken, host: "127.0.0.1", port: 0, startGateway: false });
  try {
    const status = await rpc(runtime.url, authToken, "getAppsGatewayStatus", [{ url: gateway.url }]);
    assert.equal(status.ok, true);
    assert.deepEqual(status.value, { protocolVersion: 1, signIn: true, state: "ready", version: "2.1.332" });
  } finally {
    await runtime.close();
  }
});

test("web RPC reads an owned gateway that is stopped as stopped", { skip: process.platform === "win32" }, async (t) => {
  const { randomUUID } = await import("node:crypto");
  const { appsGatewayStateDir, removeAppsGateway } = await import("@llmr/core/config/config.ts");
  const { updatePersistedAppConfig } = await import("@llmr/core/config/config-repository.ts");
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const id = randomUUID();
  const url = `http://127.0.0.1:${await reserveLoopbackPort()}`;
  const record = { id, mode: "owned", name: "Owned", stateDir: appsGatewayStateDir(id), url };
  await updatePersistedAppConfig((current) => ({ ...current, appsGateways: [...(current?.appsGateways ?? []), record] }));
  t.after(() => removeAppsGateway(id));
  const authToken = "test-web-auth-token";
  const runtime = await startWebManagementServer({ authToken, host: "127.0.0.1", port: 0, startGateway: false });
  try {
    const status = await rpc(runtime.url, authToken, "getAppsGatewayStatus", [{ url }]);
    assert.equal(status.ok, true);
    assert.deepEqual(status.value, { state: "stopped" });
  } finally {
    await runtime.close();
  }
});

test("the web interface never answers an identity question from a stored session", async (t) => {
  const gateway = await startFakeAppsGateway(t);
  const { claudeAppsGatewaySessionFile, persistClaudeAppsGatewaySession, removeClaudeAppsGatewaySession } = await import("@llmr/core/agents/claude-apps-gateway/session-store.ts");
  persistClaudeAppsGatewaySession(storedAppsGatewaySession(gateway.url, claudeAppsGatewaySessionFile(gateway.url)));
  t.after(() => removeClaudeAppsGatewaySession(gateway.url));
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const authToken = "test-web-auth-token";
  const runtime = await startWebManagementServer({ authToken, host: "127.0.0.1", port: 0, startGateway: false });
  try {
    const identity = await rpc(runtime.url, authToken, "getAppsGatewayIdentity", [{ url: gateway.url }]);
    assert.deepEqual(identity.value, { state: "signed-out" });
    assert.equal(gateway.requests.length, 0);
  } finally {
    await runtime.close();
  }
});

test("web sign-out with an unknown handle signs nothing out, and leaves a stored session in place", async (t) => {
  const gateway = await startFakeAppsGateway(t);
  const { claudeAppsGatewaySessionFile, persistClaudeAppsGatewaySession, removeClaudeAppsGatewaySession } = await import("@llmr/core/agents/claude-apps-gateway/session-store.ts");
  const sessionFile = claudeAppsGatewaySessionFile(gateway.url);
  persistClaudeAppsGatewaySession(storedAppsGatewaySession(gateway.url, sessionFile));
  t.after(() => removeClaudeAppsGatewaySession(gateway.url));
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const authToken = "test-web-auth-token";
  const runtime = await startWebManagementServer({ authToken, host: "127.0.0.1", port: 0, startGateway: false });
  try {
    const signOut = await rpc(runtime.url, authToken, "signOutAppsGateway", [{ adminHandle: "made-up", url: gateway.url }]);
    assert.deepEqual(signOut.value, { signedOut: false });
    assert.equal(existsSync(sessionFile), true);
  } finally {
    await runtime.close();
  }
});

test("a second browser is signed out while the first is signed in", async (t) => {
  const gateway = await startFakeAppsGateway(t);
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const authToken = "test-web-auth-token";
  const runtime = await startWebManagementServer({ authToken, host: "127.0.0.1", port: 0, startGateway: false });
  try {
    const adminHandle = await webSignIn(runtime.url, authToken, gateway.url);
    const signedIn = await rpc(runtime.url, authToken, "getAppsGatewayIdentity", [{ adminHandle, url: gateway.url }]);
    assert.equal(signedIn.value.state, "signed-in");
    assert.equal(signedIn.value.admin, "yes");
    assert.deepEqual((await rpc(runtime.url, authToken, "getAppsGatewayIdentity", [{ url: gateway.url }])).value, { state: "signed-out" });
    assert.deepEqual((await rpc(runtime.url, authToken, "getAppsGatewayIdentity", [{ adminHandle: "made-up", url: gateway.url }])).value, { state: "signed-out" });
    assert.equal(gateway.requests.filter((request) => request.path === "/v1/models").length, 0);
    assert.deepEqual((await rpc(runtime.url, authToken, "signOutAppsGateway", [{ adminHandle, url: gateway.url }])).value, { signedOut: true });
    assert.deepEqual((await rpc(runtime.url, authToken, "getAppsGatewayIdentity", [{ adminHandle, url: gateway.url }])).value, { state: "signed-out" });
  } finally {
    await runtime.close();
  }
});

test("a session the gateway rejects loses its handle", async (t) => {
  const gateway = await startFakeAppsGateway(t, { adminStatus: 401, settingsStatus: 401 });
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const authToken = "test-web-auth-token";
  const runtime = await startWebManagementServer({ authToken, host: "127.0.0.1", port: 0, startGateway: false });
  try {
    const adminHandle = await webSignIn(runtime.url, authToken, gateway.url);
    const rejected = await rpc(runtime.url, authToken, "getAppsGatewayIdentity", [{ adminHandle, url: gateway.url }]);
    assert.deepEqual(rejected.value, { rejected: true, state: "signed-out" });
    const asked = gateway.requests.length;
    const again = await rpc(runtime.url, authToken, "getAppsGatewayIdentity", [{ adminHandle, url: gateway.url }]);
    assert.deepEqual(again.value, { state: "signed-out" });
    assert.equal(gateway.requests.length, asked);
  } finally {
    await runtime.close();
  }
});

test("an admin call over the web with no handle and no key answers signed out, though a session is stored on disk", async (t) => {
  const gateway = await startFakeAppsGateway(t);
  const { claudeAppsGatewaySessionFile, persistClaudeAppsGatewaySession, removeClaudeAppsGatewaySession } = await import("@llmr/core/agents/claude-apps-gateway/session-store.ts");
  persistClaudeAppsGatewaySession(storedAppsGatewaySession(gateway.url, claudeAppsGatewaySessionFile(gateway.url)));
  t.after(() => removeClaudeAppsGatewaySession(gateway.url));
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const gatewayId = await listAppsGateway(t, runtime.url, authToken, gateway.url);
  const caps = await rpc(runtime.url, authToken, "getAppsGatewayCaps", [{ gatewayId }]);
  assert.deepEqual(caps.value, { reason: "signed-out", state: "unavailable" });
  assert.equal(gateway.requests.length, 0);
});

test("an admin call over the web carries the browser's own sign-in", async (t) => {
  const gateway = await startFakeAppsGateway(t);
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const gatewayId = await listAppsGateway(t, runtime.url, authToken, gateway.url);
  const adminHandle = await webSignIn(runtime.url, authToken, gateway.url);
  const caps = await rpc(runtime.url, authToken, "getAppsGatewayCaps", [{ adminHandle, gatewayId }]);
  assert.deepEqual(caps.value, { state: "ok", value: { caps: [], more: false }, via: "bearer" });
  const adminRequests = gateway.requests.filter((request) => request.path === "/v1/organizations/spend_limits");
  assert.deepEqual(adminRequests, [{ apiKey: undefined, authorization: "Bearer web-token", path: "/v1/organizations/spend_limits" }]);
});

test("a handle kept for one gateway carries no call to another", async (t) => {
  const first = await startFakeAppsGateway(t);
  const second = await startFakeAppsGateway(t);
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const secondId = await listAppsGateway(t, runtime.url, authToken, second.url);
  const adminHandle = await webSignIn(runtime.url, authToken, first.url);
  const caps = await rpc(runtime.url, authToken, "getAppsGatewayCaps", [{ adminHandle, gatewayId: secondId }]);
  assert.deepEqual(caps.value, { reason: "signed-out", state: "unavailable" });
  assert.equal(second.requests.length, 0);
});

test("saving a key over the web returns the records and never the key", async (t) => {
  const gateway = await startFakeAppsGateway(t);
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const gatewayId = await listAppsGateway(t, runtime.url, authToken, gateway.url);
  const saved = await rpc(runtime.url, authToken, "setAppsGatewayAdminKey", [{ access: "read", gatewayId, key: "key-value-1" }]);
  assert.equal(saved.value.find((item) => item.id === gatewayId).adminKey.access, "read");
  assert.equal(JSON.stringify(saved).includes("key-value-1"), false);
  assert.equal(JSON.stringify(await rpc(runtime.url, authToken, "getConfig")).includes("key-value-1"), false);
  assert.deepEqual(gateway.requests.map((request) => request.apiKey), ["key-value-1"]);
});

test("the record's key reference comes back from the web RPC as it is stored", async (t) => {
  const gateway = await startFakeAppsGateway(t);
  const { loadAppConfig } = await import("@llmr/core/config/config.ts");
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const gatewayId = await listAppsGateway(t, runtime.url, authToken, gateway.url);
  const saved = await rpc(runtime.url, authToken, "setAppsGatewayAdminKey", [{ access: "write", gatewayId, key: "key-value-2" }]);
  const stored = (await loadAppConfig()).appsGateways.find((item) => item.id === gatewayId).adminKey;
  assert.match(stored.keyRef, /^apps-gateway-admin-key:[0-9a-f-]{36}$/);
  assert.deepEqual(saved.value.find((item) => item.id === gatewayId).adminKey, stored);
  const cleared = await rpc(runtime.url, authToken, "clearAppsGatewayAdminKey", [gatewayId]);
  assert.equal(cleared.value.find((item) => item.id === gatewayId).adminKey, undefined);
});

test("served to me over the web uses the handle and not the stored session", async (t) => {
  const gateway = await startFakeAppsGateway(t);
  const { claudeAppsGatewaySessionFile, persistClaudeAppsGatewaySession, removeClaudeAppsGatewaySession } = await import("@llmr/core/agents/claude-apps-gateway/session-store.ts");
  persistClaudeAppsGatewaySession(storedAppsGatewaySession(gateway.url, claudeAppsGatewaySessionFile(gateway.url)));
  t.after(() => removeClaudeAppsGatewaySession(gateway.url));
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const gatewayId = await listAppsGateway(t, runtime.url, authToken, gateway.url);
  assert.deepEqual((await rpc(runtime.url, authToken, "getAppsGatewayServed", [{ gatewayId }])).value, { state: "signed-out" });
  assert.equal(gateway.requests.length, 0);
  const adminHandle = await webSignIn(runtime.url, authToken, gateway.url);
  const served = await rpc(runtime.url, authToken, "getAppsGatewayServed", [{ adminHandle, gatewayId }]);
  assert.equal(served.value.state, "signed-in");
  const servedRequests = gateway.requests.filter((request) => ["/api/oauth/usage", "/managed/settings", "/v1/models"].includes(request.path));
  assert.equal(servedRequests.length, 3);
  assert.ok(servedRequests.every((request) => request.authorization === "Bearer web-token"));
});

test("an admin call for a gateway that is not listed is refused", async (t) => {
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const response = await rpcResponse(runtime.url, authToken, "getAppsGatewayCaps", [{ gatewayId: "not-listed" }]);
  assert.equal(response.status, 500);
  assert.equal(response.body.error.message, "This gateway is not listed.");
});

test("a spend read over the web with a bad period is refused for the period before its gateway is looked up", async (t) => {
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const response = await rpcResponse(runtime.url, authToken, "getAppsGatewaySpend", [{ gatewayId: "not-listed", period: "yearly" }]);
  assert.equal(response.status, 500);
  assert.equal(response.body.error.message, "A spend period is daily, weekly or monthly.");
});

test("the people read over the web answers for a listed gateway with a stored read key and refuses one that is not listed", async (t) => {
  const { preloadUsagePriceCatalog } = await import("@llmr/core/models/pricing-service.ts");
  const loopbackFetch = globalThis.fetch;
  // The usage read warms the remote price catalog, so it is loaded first from empty answers.
  t.mock.method(globalThis, "fetch", (input, init) => new URL(input instanceof Request ? input.url : String(input)).hostname === "127.0.0.1" ? loopbackFetch(input, init) : Promise.resolve(Response.json({})));
  await preloadUsagePriceCatalog({ forceRefresh: true });
  const gateway = await startFakeAppsGateway(t);
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const gatewayId = await listAppsGateway(t, runtime.url, authToken, gateway.url);
  await rpc(runtime.url, authToken, "setAppsGatewayAdminKey", [{ access: "read", gatewayId, key: "key-value-4" }]);
  const people = await rpc(runtime.url, authToken, "getAppsGatewayPeople", [{ gatewayId, period: "monthly" }]);
  assert.equal(people.value.state, "ok");
  assert.equal(people.value.via, "key");
  assert.deepEqual(people.value.value.rows, []);
  assert.equal(people.value.value.period, "monthly");
  const weekly = await rpc(runtime.url, authToken, "getAppsGatewayPeople", [{ gatewayId, period: "weekly" }]);
  assert.equal(weekly.value.value.period, "weekly");
  const unlisted = await rpcResponse(runtime.url, authToken, "getAppsGatewayPeople", [{ gatewayId: "not-listed", period: "monthly" }]);
  assert.equal(unlisted.status, 500);
  assert.equal(unlisted.body.error.message, "This gateway is not listed.");
});

test("an admin call over the web with no request is refused for its arguments or its gateway", async (t) => {
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const spend = await rpcResponse(runtime.url, authToken, "getAppsGatewaySpend", []);
  assert.equal(spend.body.error.message, "A spend period is daily, weekly or monthly.");
  const audit = await rpcResponse(runtime.url, authToken, "getAppsGatewayAudit", []);
  assert.equal(audit.body.error.message, "This gateway is not listed.");
  const create = await rpcResponse(runtime.url, authToken, "createAppsGatewayCap", []);
  assert.equal(create.body.error.message, "A cap's amount is a whole number of cents from 0 up, or no limit.");
  const remove = await rpcResponse(runtime.url, authToken, "deleteAppsGatewayCap", []);
  assert.equal(remove.body.error.message, "This is not a gateway cap id.");
});

test("a key the gateway cannot be asked about is refused without the key in the error", async (t) => {
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const gatewayId = await listAppsGateway(t, runtime.url, authToken, `http://127.0.0.1:${await reserveLoopbackPort()}`);
  const response = await rpcResponse(runtime.url, authToken, "setAppsGatewayAdminKey", [{ access: "read", gatewayId, key: "key-value-3" }]);
  assert.equal(response.status, 500);
  assert.match(response.body.error.message, /Could not reach/);
  assert.equal(JSON.stringify(response.body).includes("key-value-3"), false);
});

test("an admin call that answers not an admin leaves the browser's sign-in in place", async (t) => {
  const gateway = await startFakeAppsGateway(t, { adminStatus: 401 });
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const gatewayId = await listAppsGateway(t, runtime.url, authToken, gateway.url);
  const adminHandle = await webSignIn(runtime.url, authToken, gateway.url);
  assert.deepEqual((await rpc(runtime.url, authToken, "getAppsGatewayCaps", [{ adminHandle, gatewayId }])).value, { reason: "not-admin", state: "unavailable" });
  const identity = await rpc(runtime.url, authToken, "getAppsGatewayIdentity", [{ adminHandle, url: gateway.url }]);
  assert.equal(identity.value.state, "signed-in");
});

test("spend, cap changes and the audit trail over the web carry the browser's sign-in", async (t) => {
  const gateway = await startFakeAppsGateway(t, { adminStatus: 404 });
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const gatewayId = await listAppsGateway(t, runtime.url, authToken, gateway.url);
  const adminHandle = await webSignIn(runtime.url, authToken, gateway.url);
  const calls = [
    ["getAppsGatewaySpend", { adminHandle, gatewayId, period: "monthly" }, "/v1/organizations/spend_limits/effective"],
    ["createAppsGatewayCap", { adminHandle, draft: { amountCents: 500, period: "daily", scope: { type: "organization" } }, gatewayId }, "/v1/organizations/spend_limits"],
    ["deleteAppsGatewayCap", { adminHandle, capId: "spl_1", gatewayId }, "/v1/organizations/spend_limits/spl_1"],
    ["getAppsGatewayAudit", { adminHandle, afterId: "evt_1", gatewayId }, "/v1/organizations/spend_limits/audit"]
  ];
  for (const [method, request, path] of calls) {
    gateway.requests.length = 0;
    // A 404 with no error object reads as a gateway with no admin API, which is enough to show the call reached it.
    assert.deepEqual((await rpc(runtime.url, authToken, method, [request])).value, { reason: "no-admin-api", state: "unavailable" }, method);
    assert.deepEqual(gateway.requests.filter((item) => item.path === path).map((item) => item.authorization), ["Bearer web-token"], method);
  }
});

test("a cap change over the web is made only with the credential the page named", async (t) => {
  const gateway = await startFakeAppsGateway(t, { adminStatus: 404 });
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const gatewayId = await listAppsGateway(t, runtime.url, authToken, gateway.url);
  const adminHandle = await webSignIn(runtime.url, authToken, gateway.url);
  gateway.requests.length = 0;
  const draft = { amountCents: 500, period: "daily", scope: { type: "organization" } };
  for (const [method, request] of [["createAppsGatewayCap", { adminHandle, draft, gatewayId, via: "key" }], ["deleteAppsGatewayCap", { adminHandle, capId: "spl_1", gatewayId, via: "key" }]]) {
    assert.deepEqual((await rpc(runtime.url, authToken, method, [request])).value, { reason: "signed-out", state: "unavailable" }, method);
  }
  assert.equal(gateway.requests.filter((item) => item.path.startsWith("/v1/organizations/spend_limits")).length, 0);
});

// An access token inside the 60-second expiry skew makes every call refresh first.
const failingRefresh = { refresh: { body: { error: "temporarily_unavailable" }, status: 503 }, tokenExpiresIn: 30 };
const refusedRefresh = { refresh: { body: { error: "invalid_grant" }, status: 400 }, tokenExpiresIn: 30 };

test("an admin read over the web whose refresh fails, not refused, reports the failure and not a sign-out", async (t) => {
  const gateway = await startFakeAppsGateway(t, failingRefresh);
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const gatewayId = await listAppsGateway(t, runtime.url, authToken, gateway.url);
  const adminHandle = await webSignInKept(t, runtime.url, authToken, gateway.url);
  for (const [method, request] of [["getAppsGatewayCaps", { adminHandle, gatewayId }], ["getAppsGatewaySpend", { adminHandle, gatewayId, period: "monthly" }]]) {
    const response = await rpcResponse(runtime.url, authToken, method, [request]);
    assert.equal(response.status, 500, method);
    assert.match(response.body.error.message, /token refresh returned HTTP 503/, method);
  }
});

test("the served read over the web whose refresh fails, not refused, reports the failure and not a sign-out", async (t) => {
  const gateway = await startFakeAppsGateway(t, failingRefresh);
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const gatewayId = await listAppsGateway(t, runtime.url, authToken, gateway.url);
  const adminHandle = await webSignInKept(t, runtime.url, authToken, gateway.url);
  const response = await rpcResponse(runtime.url, authToken, "getAppsGatewayServed", [{ adminHandle, gatewayId }]);
  assert.equal(response.status, 500);
  assert.match(response.body.error.message, /token refresh returned HTTP 503/);
});

test("an admin read and the served read over the web whose refresh the gateway refuses answer signed out", async (t) => {
  const gateway = await startFakeAppsGateway(t, refusedRefresh);
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const gatewayId = await listAppsGateway(t, runtime.url, authToken, gateway.url);
  const adminHandle = await webSignInKept(t, runtime.url, authToken, gateway.url);
  assert.deepEqual((await rpc(runtime.url, authToken, "getAppsGatewayCaps", [{ adminHandle, gatewayId }])).value, { reason: "signed-out", state: "unavailable" });
  assert.equal(gateway.requests.filter((request) => request.path === "/oauth/token").length, 2);
  // The refusal dropped that handle, so the served read signs in again to meet a refusal of its own.
  const servedHandle = await webSignInKept(t, runtime.url, authToken, gateway.url);
  assert.deepEqual((await rpc(runtime.url, authToken, "getAppsGatewayServed", [{ adminHandle: servedHandle, gatewayId }])).value, { state: "signed-out" });
  assert.equal(gateway.requests.filter((request) => request.path === "/oauth/token").length, 4);
});

const processMethods = ["getAppsGatewayActivity", "getAppsGatewayProcess", "startAppsGateway", "stopAppsGateway", "setAppsGatewayOnQuit", "removeOwnedAppsGateway"];

test("every process method refuses a gateway LLM Router does not run", async (t) => {
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const gatewayId = await listAppsGateway(t, runtime.url, authToken, `http://127.0.0.1:${await reserveLoopbackPort()}`);
  for (const method of processMethods) {
    const response = await rpcResponse(runtime.url, authToken, method, [{ gatewayId }]);
    assert.equal(response.status, 500, method);
    assert.equal(response.body.error.message, "This gateway is not run by LLM Router.", method);
  }
});

test("a start over the web of a gateway another LLM Router runs is refused and names its pid", { skip: process.platform === "win32" }, async (t) => {
  const { claimAppsGateway } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/ownership.ts");
  const { configFile, gateway } = await ownedAppsGatewayFixture(t);
  const other = await liveSleep(t);
  await claimAppsGateway(gateway.id, other);
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  for (const method of ["startAppsGateway", "stopAppsGateway"]) {
    const response = await rpcResponse(runtime.url, authToken, method, [{ gatewayId: gateway.id }]);
    assert.equal(response.status, 500, method);
    assert.match(response.body.error.message, new RegExp(`Another LLM Router, pid ${other.pid}, runs this gateway`), method);
  }
  const { findGatewayProcesses } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/process-identity.ts");
  assert.deepEqual(findGatewayProcesses(configFile), []);
});

test("the process read hides every secret's value in the log tail, the forwarding key's included", { skip: process.platform === "win32" }, async (t) => {
  const { forwarderKey, gateway, refs } = await ownedAppsGatewayFixture(t, { llmr: true });
  const secrets = [...refs.map((ref) => `value-of-${ref}`), forwarderKey];
  mkdirSync(gateway.stateDir, { recursive: true });
  const lines = Array.from({ length: 45 }, (_, index) => `{"line":${index},"seen":"${secrets[index % secrets.length]}"}`);
  writeFileSync(path.join(gateway.stateDir, "gateway.log"), `${lines.join("\n")}\n`);
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const read = await rpcResponse(runtime.url, authToken, "getAppsGatewayProcess", [{ gatewayId: gateway.id }]);
  assert.equal(read.status, 200);
  const view = read.body.value;
  assert.equal(view.tail.length, 40);
  assert.equal(view.tail[0], '{"line":5,"seen":"[hidden]"}');
  for (const secret of secrets) assert.equal(JSON.stringify(read.body).includes(secret), false, secret);
  assert.equal(view.loopbackAllowed, true);
  assert.equal(view.process.state, "stopped");
  assert.deepEqual(view.events, []);
});

test("the activity read over the web answers the log's audit events, newest first, with each secret hidden", { skip: process.platform === "win32" }, async (t) => {
  const { gateway, refs } = await ownedAppsGatewayFixture(t);
  mkdirSync(gateway.stateDir, { recursive: true });
  writeFileSync(path.join(gateway.stateDir, "gateway.log"), [
    '{"severity":"INFO","time":"2026-12-03T20:03:43.119Z","message":"migration 1 applied"}',
    '{"ts":"2026-12-03T20:07:49.793Z","evt":"session.mint","result":"success","sub":"sub-test-1","email":"kilgore@kilgore.trout","client_ip":"127.0.0.1"}',
    `{"ts":"2026-12-03T20:07:50.580Z","evt":"inference","email":"kilgore@kilgore.trout","model":"claude-sonnet-4-5-20250929","status":200,"seen":"value-of-${refs[0]}"}`,
    ""
  ].join("\n"));
  const { authToken, runtime } = await startAppsGatewayWebServer(t);

  const read = await rpcResponse(runtime.url, authToken, "getAppsGatewayActivity", [{ gatewayId: gateway.id }]);
  assert.equal(read.status, 200);
  assert.deepEqual(read.body.value, {
    events: [
      { at: "2026-12-03T20:07:50.580Z", evt: "inference", fields: { email: "kilgore@kilgore.trout", model: "claude-sonnet-4-5-20250929", seen: "[hidden]", status: 200 } },
      { at: "2026-12-03T20:07:49.793Z", evt: "session.mint", fields: { client_ip: "127.0.0.1", email: "kilgore@kilgore.trout", result: "success", sub: "sub-test-1" } }
    ],
    oldestAt: "2026-12-03T20:07:49.793Z"
  });
  const signIns = await rpc(runtime.url, authToken, "getAppsGatewayActivity", [{ gatewayId: gateway.id, kind: "sign-in" }]);
  assert.deepEqual(signIns.value.events.map(({ evt }) => evt), ["session.mint"]);
});

test("a start over the web with a handle that holds a session records that person, and one with no handle the operator", { skip: process.platform === "win32" }, async (t) => {
  const { keepAppsGatewayAdminSession, dropAppsGatewayAdminSession } = await import("@llmr/core/agents/claude-apps-gateway/admin-sessions.ts");
  const { gateway } = await ownedAppsGatewayFixture(t);
  const claims = Buffer.from(JSON.stringify({ email: "ada@example.com", sub: "user-ada" })).toString("base64url");
  const adminHandle = keepAppsGatewayAdminSession({ accessToken: `header.${claims}.signature`, expiresAt: Math.floor(Date.now() / 1000) + 3600, gatewayUrl: gateway.url, models: [] });
  t.after(() => dropAppsGatewayAdminSession(adminHandle, gateway.url));
  const { authToken, runtime } = await startAppsGatewayWebServer(t);

  const started = await rpc(runtime.url, authToken, "startAppsGateway", [{ adminHandle, gatewayId: gateway.id }]);
  assert.equal(started.value.state, "running");
  assert.equal((await rpc(runtime.url, authToken, "stopAppsGateway", [{ gatewayId: gateway.id }])).value.state, "stopped");
  assert.equal((await rpc(runtime.url, authToken, "startAppsGateway", [{ gatewayId: gateway.id }])).value.state, "running");

  const view = (await rpc(runtime.url, authToken, "getAppsGatewayProcess", [{ gatewayId: gateway.id }])).value;
  assert.equal(view.process.state, "running");
  assert.deepEqual(view.events.map(({ action, actor }) => ({ action, actor })), [
    { action: "start", actor: { kind: "operator" } },
    { action: "stop", actor: { kind: "operator" } },
    { action: "start", actor: { email: "ada@example.com", kind: "person", sub: "user-ada" } }
  ]);
});

test("removeAppsGateway over the web refuses a gateway LLM Router runs and changes nothing", { skip: process.platform === "win32" }, async (t) => {
  const { loadAppConfig } = await import("@llmr/core/config/config.ts");
  const { gateway } = await ownedAppsGatewayFixture(t);
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const response = await rpcResponse(runtime.url, authToken, "removeAppsGateway", [gateway.id]);
  assert.equal(response.status, 500);
  assert.equal(response.body.error.message, "LLM Router runs this gateway. Remove it from its Process section.");
  assert.deepEqual((await loadAppConfig()).appsGateways.find(({ id }) => id === gateway.id), gateway);
});

test("removeAppsGateway over the web removes a stored owned entry the loader skips, so its address is free again", async (t) => {
  const { randomUUID } = await import("node:crypto");
  const { appsGatewayStateDir } = await import("@llmr/core/config/config.ts");
  const { loadPersistedAppConfig, updatePersistedAppConfig } = await import("@llmr/core/config/config-repository.ts");
  const id = randomUUID();
  const skipped = { id, mode: "owned", name: "Skipped", onQuit: "never", stateDir: appsGatewayStateDir(id), url: `http://127.0.0.1:${await reserveLoopbackPort()}` };
  await updatePersistedAppConfig((current) => ({ ...current, appsGateways: [...(current?.appsGateways ?? []), skipped] }));
  const { authToken, runtime } = await startAppsGatewayWebServer(t);

  await rpc(runtime.url, authToken, "removeAppsGateway", [id]);

  assert.equal((await loadPersistedAppConfig()).appsGateways.some((item) => item.id === id), false);
});

test("setAppsGatewayOnQuit answers the gateway list, and removeOwnedAppsGateway answers the keys and the gateways without either", { skip: process.platform === "win32" }, async (t) => {
  const { forwarderKey, forwarderKeyId, gateway } = await ownedAppsGatewayFixture(t, { llmr: true });
  const { authToken, runtime } = await startAppsGatewayWebServer(t);

  const set = await rpc(runtime.url, authToken, "setAppsGatewayOnQuit", [{ gatewayId: gateway.id, onQuit: "leave" }]);
  assert.equal(set.value.find(({ id }) => id === gateway.id).onQuit, "leave");
  const unset = await rpc(runtime.url, authToken, "setAppsGatewayOnQuit", [{ gatewayId: gateway.id }]);
  assert.equal(unset.value.find(({ id }) => id === gateway.id).onQuit, undefined);
  const bad = await rpcResponse(runtime.url, authToken, "setAppsGatewayOnQuit", [{ gatewayId: gateway.id, onQuit: "sometimes" }]);
  assert.equal(bad.status, 500);

  const removed = await rpcResponse(runtime.url, authToken, "removeOwnedAppsGateway", [{ gatewayId: gateway.id }]);
  assert.equal(removed.status, 200);
  assert.equal(removed.body.value.gateways.some(({ id }) => id === gateway.id), false);
  assert.equal(removed.body.value.apiKeys.some(({ id }) => id === forwarderKeyId), false);
  assert.ok(Array.isArray(removed.body.value.apiKeys));
  assert.equal(JSON.stringify(removed.body).includes(forwarderKey), false);
});

const configMethods = [
  ["getAppsGatewayVersions", {}],
  ["saveAppsGatewayDraft", { fields: {}, updatedAt: "2026-12-04T00:00:00.000Z" }],
  ["discardAppsGatewayDraft", {}],
  ["checkAppsGatewayDraft", {}],
  ["publishAppsGatewayVersion", { number: 2, updatedAt: "2026-12-04T00:00:00.000Z" }],
  ["copyAppsGatewayVersionToDraft", { number: 1 }],
  ["rollbackAppsGateway", { number: 1 }],
  ["exportAppsGatewayVersion", { number: 1 }]
];

test("every config method refuses a remote gateway that has no version yet", async (t) => {
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const gatewayId = await listAppsGateway(t, runtime.url, authToken, `http://127.0.0.1:${await reserveLoopbackPort()}`);
  for (const [method, request] of configMethods) {
    const response = await rpcResponse(runtime.url, authToken, method, [{ ...request, gatewayId }]);
    assert.equal(response.status, 500, method);
    assert.equal(response.body.error.message, "This gateway has no config in LLM Router yet.", method);
  }
});

// A remote gateway's first config as the page sends it.
function remoteConfigRequest(gatewayId, { adminGroups = ["admins"], upstream = { kind: "anthropic" } } = {}) {
  return {
    fields: {
      adminGroups,
      autoIncludeBuiltinModels: true,
      drainSeconds: 25,
      extra: {},
      listen: { host: "0.0.0.0", port: 8080 },
      oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr", issuer: "https://idp.example.com" },
      publicUrl: "https://gw.example.test",
      ttlHours: 8
    },
    gatewayId,
    names: { clientSecret: "GATEWAY_SECRET_OIDC", jwtSecret: "GATEWAY_SECRET_JWT", postgresUrl: "GATEWAY_SECRET_POSTGRES", upstreamApiKey: "GATEWAY_SECRET_KEY" },
    upstream
  };
}

// A poll as the supervisor that holds `token` would send it, at `now`.
async function supervisorPoll(token, report, now = new Date()) {
  const { appsGatewaySupervisorTokenDigest, pollAppsGatewaySupervisor } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/supervisors.ts");
  return pollAppsGatewaySupervisor(appsGatewaySupervisorTokenDigest(token), { instance: "instance-1", protocol: 1, ...report }, { now, processStartedAt: new Date(0) });
}

const supervisorMethods = [
  ["getAppsGatewaySupervisors", {}],
  ["addAppsGatewaySupervisor", { name: "edge-1" }],
  ["revokeAppsGatewaySupervisor", { name: "edge-1" }],
  ["createAppsGatewayRemoteConfig", remoteConfigRequest(undefined)],
  ["cancelAppsGatewayPublish", {}],
  ["checkAppsGatewayFromOutside", {}]
];

test("each supervisor and remote config method is reached over the web and refuses a gateway that is not listed", async (t) => {
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  for (const [method, request] of supervisorMethods) {
    const response = await rpcResponse(runtime.url, authToken, method, [{ ...request, gatewayId: randomUUID() }]);
    assert.equal(response.status, 500, method);
    assert.equal(response.body.error.message, "This gateway is not listed.", method);
  }
});

test("the supervisor methods but the check from outside refuse a gateway LLM Router runs", { skip: process.platform === "win32" }, async (t) => {
  const { gateway } = await ownedAppsGatewayFixture(t);
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  for (const [method, request] of supervisorMethods.filter(([method]) => method !== "checkAppsGatewayFromOutside")) {
    const response = await rpcResponse(runtime.url, authToken, method, [{ ...request, gatewayId: gateway.id }]);
    assert.equal(response.status, 500, method);
    assert.match(response.body.error.message, /^LLM Router runs this gateway/, method);
  }
});

test("a remote gateway gets its config and a supervisor over the web: the token is answered once, the list holds no hash, and a cancel names the caller", async (t) => {
  const { appsGatewaySupervisorTokenDigest } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/supervisors.ts");
  const { appsGatewayDocumentHash } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/document.ts");
  const { dropAppsGatewayAdminSession, keepAppsGatewayAdminSession } = await import("@llmr/core/agents/claude-apps-gateway/admin-sessions.ts");
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const call = async (method, request) => (await rpc(runtime.url, authToken, method, [request])).value;
  const gatewayUrl = `http://127.0.0.1:${await reserveLoopbackPort()}`;
  const gatewayId = await listAppsGateway(t, runtime.url, authToken, gatewayUrl);
  assert.deepEqual(await call("getAppsGatewaySupervisors", { gatewayId }), { api: null, events: [], supervisors: [] });

  const refused = remoteConfigRequest(gatewayId, { adminGroups: [] });
  refused.fields.listen.host = "10.0.0.5";
  refused.fields.oidc.issuer = "http://idp.example.com";
  assert.deepEqual(await call("createAppsGatewayRemoteConfig", refused), {
    problems: [
      "the gateway's listen.host must be 0.0.0.0, ::, 127.0.0.1, ::1 or localhost: to limit who reaches it, use 0.0.0.0 with a firewall or access_control.allow_cidrs",
      "the gateway's oidc.issuer must be an https address, or http on a loopback address"
    ]
  });
  assert.deepEqual(await call("createAppsGatewayRemoteConfig", { ...remoteConfigRequest(gatewayId), upstream: { kind: "llmr" } }), {
    problems: ["A remote gateway's upstream is Anthropic's API, or LLM Router at an address the gateway's machine reaches."]
  });
  const { version } = await call("createAppsGatewayRemoteConfig", remoteConfigRequest(gatewayId, { adminGroups: [] }));
  assert.deepEqual({ number: version.number, state: version.state }, { number: 1, state: "active" });
  assert.deepEqual(version.document, {
    adminGroups: [],
    autoIncludeBuiltinModels: true,
    drainSeconds: 25,
    extra: {},
    listen: { host: "0.0.0.0", port: 8080, publicUrl: "https://gw.example.test" },
    oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr", clientSecretRef: "env:GATEWAY_SECRET_OIDC", issuer: "https://idp.example.com" },
    session: { jwtSecretRefs: ["env:GATEWAY_SECRET_JWT"], ttlHours: 8 },
    store: { postgresUrlRef: "env:GATEWAY_SECRET_POSTGRES" },
    upstream: { keyRef: "env:GATEWAY_SECRET_KEY", kind: "anthropic" }
  });

  const added = await call("addAppsGatewaySupervisor", { gatewayId, name: "edge-1" });
  assert.match(added.token, /^llmr-sup-[A-Za-z0-9_-]{43}$/);
  assert.deepEqual(added.supervisor, { createdAt: added.supervisor.createdAt, name: "edge-1", stale: false });
  const activeHash = appsGatewayDocumentHash(version.document);
  await supervisorPoll(added.token, { running: activeHash, state: "running" }, new Date(Date.now() - 11 * 60_000));
  const stale = await call("getAppsGatewaySupervisors", { gatewayId });
  assert.deepEqual(stale.supervisors.map(({ name, report, stale }) => ({ name, report, stale })), [
    { name: "edge-1", report: { instance: "instance-1", protocol: 1, running: activeHash, state: "running" }, stale: true }
  ]);
  assert.equal(typeof stale.supervisors[0].seenAt, "string");
  assert.equal(stale.supervisors[0].refusedReport, undefined);

  // A report LLM Router refuses leaves its time and reason on the row, and the next good one clears them.
  const refusedAt = new Date(Date.now() - 10 * 60_000);
  assert.deepEqual(await supervisorPoll(added.token, { running: "not a hash", state: "running" }, refusedAt), { field: "running", outcome: "invalid" });
  const refusedRow = (await call("getAppsGatewaySupervisors", { gatewayId })).supervisors[0];
  assert.deepEqual(refusedRow.refusedReport, { at: refusedAt.toISOString(), reason: "The body is not a supervisor's report: its running is not valid." });
  assert.equal(refusedRow.seenAt, stale.supervisors[0].seenAt);

  await supervisorPoll(added.token, { running: activeHash, state: "running" });
  assert.equal((await call("getAppsGatewaySupervisors", { gatewayId })).supervisors[0].refusedReport, undefined);
  const [active] = (await call("getAppsGatewayVersions", { gatewayId })).versions;
  // A report names a version by this hash, so the page reads it from the list.
  assert.equal(active.documentHash, activeHash);
  const draft = (await call("saveAppsGatewayDraft", { fields: draftFields(active.document, { ttlHours: 4 }), gatewayId, updatedAt: active.updatedAt })).draft;
  assert.deepEqual(await call("publishAppsGatewayVersion", { gatewayId, number: draft.number, updatedAt: draft.updatedAt }), { outcome: "waiting", version: 2 });
  assert.equal((await supervisorPoll(added.token, { running: activeHash, state: "running" })).answer.turn.kind, "canary");
  const waiting = await call("getAppsGatewaySupervisors", { gatewayId });
  assert.deepEqual(waiting.turn, { kind: "canary", number: 2, seenAt: waiting.turn.seenAt, supervisor: "edge-1" });
  assert.equal(waiting.supervisors[0].stale, false);

  const claims = Buffer.from(JSON.stringify({ email: "ada@example.com", sub: "user-ada" })).toString("base64url");
  const adminHandle = keepAppsGatewayAdminSession({ accessToken: `header.${claims}.signature`, expiresAt: Math.floor(Date.now() / 1000) + 3600, gatewayUrl, models: [] });
  t.after(() => dropAppsGatewayAdminSession(adminHandle, gatewayUrl));
  assert.equal(await call("cancelAppsGatewayPublish", { adminHandle, gatewayId }), undefined);
  const cancelled = await rpcResponse(runtime.url, authToken, "cancelAppsGatewayPublish", [{ gatewayId }]);
  assert.equal(cancelled.body.error.message, "No version is being published.");
  await call("revokeAppsGatewaySupervisor", { gatewayId, name: "edge-1" });

  const listed = await call("getAppsGatewaySupervisors", { gatewayId });
  assert.equal(typeof listed.supervisors[0].revokedAt, "string");
  assert.deepEqual(listed.events.map(({ action, actor, basis }) => ({ action, actor, basis })), [
    { action: "supervisor-revoke", actor: { kind: "operator" }, basis: "no-admin-group" },
    { action: "cancel", actor: { email: "ada@example.com", kind: "person", sub: "user-ada" }, basis: undefined },
    { action: "claim", actor: { kind: "remote-supervisor", name: "edge-1" }, basis: undefined },
    { action: "publish", actor: { kind: "operator" }, basis: "no-admin-group" },
    { action: "supervisor-add", actor: { kind: "operator" }, basis: "no-admin-group" },
    { action: "create", actor: { kind: "operator" }, basis: "gateway-down" }
  ]);
  for (const answer of [listed, await call("getAppsGatewayVersions", { gatewayId }), await call("checkAppsGatewayFromOutside", { gatewayId })]) {
    const text = JSON.stringify(answer);
    assert.equal(text.includes(added.token), false);
    assert.equal(text.includes(appsGatewaySupervisorTokenDigest(added.token)), false);
  }
});

test("the supervisors' list names the supervisor API's address when it listens", async (t) => {
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const authToken = "test-web-auth-token";
  const port = await reserveLoopbackPort();
  const runtime = await startWebManagementServer({ authToken, host: "127.0.0.1", port: 0, startGateway: false, supervisorApiPort: port });
  t.after(() => runtime.close());
  const gatewayId = await listAppsGateway(t, runtime.url, authToken, `http://127.0.0.1:${await reserveLoopbackPort()}`);
  assert.deepEqual((await rpc(runtime.url, authToken, "getAppsGatewaySupervisors", [{ gatewayId }])).value.api, { host: "127.0.0.1", port });
});

test("the eight config methods work for a remote gateway with a version, and its draft names each secret by its variable", async (t) => {
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const call = async (method, request) => (await rpc(runtime.url, authToken, method, [request])).value;
  const gatewayId = await listAppsGateway(t, runtime.url, authToken, `http://127.0.0.1:${await reserveLoopbackPort()}`);
  await call("createAppsGatewayRemoteConfig", remoteConfigRequest(gatewayId, { upstream: { baseUrl: "https://llmr.example.test", kind: "llmr-at" } }));
  const { token } = await call("addAppsGatewaySupervisor", { gatewayId, name: "edge-1" });
  await supervisorPoll(token, { state: "stopped" });

  const listed = await call("getAppsGatewayVersions", { gatewayId });
  assert.deepEqual(listed.newSecrets, []);
  const [active] = listed.versions;
  const save = (change) => call("saveAppsGatewayDraft", { fields: draftFields(active.document), gatewayId, updatedAt: active.updatedAt, ...change });
  assert.deepEqual(await save({ secrets: { clientSecret: "a-value" } }), { problems: ["This gateway's secrets live on its own machine: name each by its variable, not its value."] });
  assert.deepEqual(await save({ signing: { rotate: true } }), { problems: ["This gateway's secrets live on its own machine: name each by its variable, not its value."] });
  assert.deepEqual(await save({ fields: { ...draftFields(active.document), upstream: { kind: "anthropic" } } }), { problems: ["A version cannot change the kind of its upstream."] });
  assert.deepEqual(await save({ names: { clientSecret: "PATH" } }), { problems: ["The gateway's oidc.clientSecretRef must name one of this gateway's own secrets, or a variable as env:GATEWAY_SECRET_<NAME>."] });
  assert.equal((await call("getAppsGatewayVersions", { gatewayId })).versions.length, 1);

  const { draft } = await save({
    names: { clientSecret: "GATEWAY_SECRET_OIDC_2", upstreamApiKey: "GATEWAY_SECRET_KEY_2" },
    signing: { add: "GATEWAY_SECRET_JWT_2" },
    upstreamBaseUrl: "https://llmr-2.example.test"
  });
  assert.equal(draft.document.oidc.clientSecretRef, "env:GATEWAY_SECRET_OIDC_2");
  assert.deepEqual(draft.document.session.jwtSecretRefs, ["env:GATEWAY_SECRET_JWT_2", "env:GATEWAY_SECRET_JWT"]);
  assert.deepEqual(draft.document.store, { postgresUrlRef: "env:GATEWAY_SECRET_POSTGRES" });
  assert.deepEqual(draft.document.upstream, { baseUrl: "https://llmr-2.example.test", keyRef: "env:GATEWAY_SECRET_KEY_2", kind: "llmr-at" });
  assert.deepEqual((await call("getAppsGatewayVersions", { gatewayId })).newSecrets, ["clientSecret", "signingSecret", "upstreamApiKey"]);

  assert.deepEqual(await call("checkAppsGatewayDraft", { gatewayId }), { rendered: true });
  const exported = await call("exportAppsGatewayVersion", { gatewayId, number: 2 });
  assert.ok(exported.yaml.includes("${GATEWAY_SECRET_OIDC_2}"), exported.yaml);
  assert.match(exported.yaml, /^ {4}base_url: "https:\/\/llmr-2\.example\.test"$/m);
  for (const name of ["GATEWAY_SECRET_OIDC_2", "GATEWAY_SECRET_JWT_2", "GATEWAY_SECRET_JWT", "GATEWAY_SECRET_POSTGRES", "GATEWAY_SECRET_KEY_2"]) assert.ok(exported.envNames.includes(name), name);

  assert.deepEqual(await call("publishAppsGatewayVersion", { gatewayId, number: 2, updatedAt: draft.updatedAt }), { outcome: "waiting", version: 2 });
  await call("cancelAppsGatewayPublish", { gatewayId });
  const copied = await call("copyAppsGatewayVersionToDraft", { gatewayId, number: 1 });
  assert.deepEqual({ number: copied.number, state: copied.state }, { number: 2, state: "draft" });
  assert.deepEqual(await call("rollbackAppsGateway", { draftUpdatedAt: copied.updatedAt, gatewayId, number: 1 }), { outcome: "refused", problems: ["Version 1 is active, and only a superseded version is rolled back to."] });
  await call("discardAppsGatewayDraft", { gatewayId });
  assert.deepEqual((await call("getAppsGatewayVersions", { gatewayId })).versions.map(({ number, state }) => ({ number, state })), [{ number: 1, state: "active" }]);

  const plain = await call("saveAppsGatewayDraft", { fields: draftFields(active.document, { oidc: { ...draftFields(active.document).oidc, issuer: "http://idp.example.com" } }), gatewayId, updatedAt: active.updatedAt });
  assert.equal(plain.draft.number, 2);
  const checked = await call("checkAppsGatewayDraft", { gatewayId });
  assert.deepEqual(checked, { problems: ["the gateway's oidc.issuer must be an https address, or http on a loopback address"] });
});

test("a draft of a gateway LLM Router runs refuses variable names, an added signing name and an upstream address", { skip: process.platform === "win32" }, async (t) => {
  const { gateway } = await ownedAppsGatewayFixture(t);
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const [active] = (await rpc(runtime.url, authToken, "getAppsGatewayVersions", [{ gatewayId: gateway.id }])).value.versions;
  for (const change of [{ names: { clientSecret: "GATEWAY_SECRET_X" } }, { signing: { add: "GATEWAY_SECRET_X" } }, { upstreamBaseUrl: "https://llmr.example.test" }]) {
    const saved = (await rpc(runtime.url, authToken, "saveAppsGatewayDraft", [{ fields: draftFields(active.document), gatewayId: gateway.id, updatedAt: active.updatedAt, ...change }])).value;
    assert.deepEqual(saved, { problems: ["LLM Router keeps this gateway's secrets: a draft gives a secret's value, and names no variable or upstream address."] }, JSON.stringify(change));
  }
  assert.equal((await rpc(runtime.url, authToken, "getAppsGatewayVersions", [{ gatewayId: gateway.id }])).value.versions.length, 1);
});

test("the checks from outside ask the gateway with the caller's session, and with none skip the two that need one", async (t) => {
  const fake = await startFakeAppsGateway(t);
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const gatewayId = await listAppsGateway(t, runtime.url, authToken, fake.url);
  const signedOut = (await rpc(runtime.url, authToken, "checkAppsGatewayFromOutside", [{ gatewayId }])).value;
  assert.deepEqual(signedOut, [
    { detail: "/v1/models with no token answered 404.", name: "reachable", ok: false },
    { detail: "No one is signed in.", name: "models", ok: "skipped" },
    { detail: "No one is signed in.", name: "admin", ok: "skipped" }
  ]);

  const adminHandle = await webSignInKept(t, runtime.url, authToken, fake.url);
  const signedIn = (await rpc(runtime.url, authToken, "checkAppsGatewayFromOutside", [{ adminHandle, gatewayId }])).value;
  assert.deepEqual(signedIn.map(({ name, ok }) => ({ name, ok })), [{ name: "reachable", ok: false }, { name: "models", ok: false }, { name: "admin", ok: true }]);
  assert.ok(fake.requests.some(({ authorization, path }) => path === "/v1/organizations/spend_limits" && authorization === "Bearer web-token"));
});

// The draft's fields as the editor sends them back, from a version's document.
function draftFields(document, change = {}) {
  const { adminGroups, autoIncludeBuiltinModels, drainSeconds, extra, oidc, session } = document;
  const { clientSecretRef: _ref, ...oidcFields } = oidc;
  return { adminGroups, autoIncludeBuiltinModels, drainSeconds, extra, oidc: oidcFields, ttlHours: session.ttlHours, ...change };
}

test("a draft's save, the list, the check and the export answer an owned gateway and hold no secret value", { skip: process.platform === "win32" }, async (t) => {
  const { gateway, refs } = await ownedAppsGatewayFixture(t);
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const known = "known-client-secret-4f1c";
  const secrets = [known, ...refs.map((ref) => `value-of-${ref}`)];
  const noSecret = (answer, what) => {
    for (const secret of secrets) assert.equal(JSON.stringify(answer).includes(secret), false, `${what}: ${secret}`);
  };

  const listed = (await rpc(runtime.url, authToken, "getAppsGatewayVersions", [{ gatewayId: gateway.id }])).value;
  assert.equal(listed.editorsVersion, "2.1.336");
  assert.deepEqual(listed.newSecrets, []);
  const [active] = listed.versions;
  const saved = await rpcResponse(runtime.url, authToken, "saveAppsGatewayDraft", [{
    fields: draftFields(active.document, { ttlHours: 4 }),
    gatewayId: gateway.id,
    note: "Shorter sessions",
    secrets: { clientSecret: known },
    signing: { rotate: true },
    updatedAt: active.updatedAt
  }]);
  assert.equal(saved.status, 200);
  noSecret(saved.body, "save");
  const { draft } = saved.body.value;
  assert.equal(draft.number, 2);
  assert.equal(draft.state, "draft");
  assert.equal(draft.note, "Shorter sessions");
  assert.equal(draft.document.session.ttlHours, 4);

  const list = await rpcResponse(runtime.url, authToken, "getAppsGatewayVersions", [{ gatewayId: gateway.id }]);
  noSecret(list.body, "list");
  assert.deepEqual(list.body.value.versions.map(({ number, state }) => ({ number, state })), [{ number: 2, state: "draft" }, { number: 1, state: "active" }]);
  assert.deepEqual(list.body.value.newSecrets, ["clientSecret", "signingSecret"]);

  const stale = (await rpc(runtime.url, authToken, "saveAppsGatewayDraft", [{ fields: draftFields(active.document), gatewayId: gateway.id, updatedAt: active.updatedAt }])).value;
  assert.deepEqual(stale, { problems: ["The draft changed since you opened it."] });
  // A list where the render writes a scalar would put its ${VAR} in the file unchecked.
  const notAString = (await rpc(runtime.url, authToken, "saveAppsGatewayDraft", [{
    fields: draftFields(active.document, { oidc: { ...draftFields(active.document).oidc, clientId: ["${APPS_GATEWAY_POSTGRES_URL}"] } }),
    gatewayId: gateway.id,
    updatedAt: draft.updatedAt
  }])).value;
  assert.equal(notAString.problems.length, 1);
  assert.match(notAString.problems[0], /oidc\.clientId must be a string/);

  const check = await rpcResponse(runtime.url, authToken, "checkAppsGatewayDraft", [{ gatewayId: gateway.id }]);
  noSecret(check.body, "check");
  assert.equal(check.body.value.binaryVersion, "2.1.334 (Claude Code)");
  assert.equal(check.body.value.binaryPath, gateway.binaryPath);

  for (const number of [1, 2]) {
    const exported = await rpcResponse(runtime.url, authToken, "exportAppsGatewayVersion", [{ gatewayId: gateway.id, number }]);
    assert.equal(exported.status, 200, `export ${number}`);
    noSecret(exported.body, `export ${number}`);
    const { envNames, filename, yaml } = exported.body.value;
    assert.equal(filename, `gateway-v${number}.yaml`);
    assert.match(yaml, /client_secret: \$\{APPS_GATEWAY_OIDC_CLIENT_SECRET\}/);
    assert.match(yaml, new RegExp(`public_url: "${gateway.url}"`));
    assert.equal(yaml.includes("apps-gateway-secret:"), false);
    assert.deepEqual(envNames, number === 1
      ? ["APPS_GATEWAY_OIDC_CLIENT_SECRET", "APPS_GATEWAY_POSTGRES_URL", "APPS_GATEWAY_JWT_SECRET_1", "APPS_GATEWAY_UPSTREAM_API_KEY"]
      : ["APPS_GATEWAY_OIDC_CLIENT_SECRET", "APPS_GATEWAY_POSTGRES_URL", "APPS_GATEWAY_JWT_SECRET_1", "APPS_GATEWAY_JWT_SECRET_2", "APPS_GATEWAY_UPSTREAM_API_KEY"]);
  }

  assert.equal((await rpcResponse(runtime.url, authToken, "discardAppsGatewayDraft", [{ gatewayId: gateway.id }])).status, 200);
  const afterDiscard = (await rpc(runtime.url, authToken, "getAppsGatewayVersions", [{ gatewayId: gateway.id }])).value;
  assert.deepEqual(afterDiscard.versions.map(({ number }) => number), [1]);
  assert.deepEqual((await rpc(runtime.url, authToken, "checkAppsGatewayDraft", [{ gatewayId: gateway.id }])).value, { problems: ["The gateway has no draft."] });

  const copied = (await rpc(runtime.url, authToken, "copyAppsGatewayVersionToDraft", [{ gatewayId: gateway.id, note: "Again", number: 1 }])).value;
  assert.deepEqual({ note: copied.note, number: copied.number, state: copied.state }, { note: "Again", number: 2, state: "draft" });
});

// A signed-in person for this browser, whom the fake answers `adminStatus` on the admin read.
async function webAdmin(t, gateway, adminStatus) {
  const { dropAppsGatewayAdminSession, keepAppsGatewayAdminSession } = await import("@llmr/core/agents/claude-apps-gateway/admin-sessions.ts");
  mkdirSync(gateway.stateDir, { recursive: true });
  writeFileSync(path.join(gateway.stateDir, "fake-answers"), JSON.stringify({ "/managed/settings": 200, "/v1/organizations/spend_limits": adminStatus }));
  const claims = Buffer.from(JSON.stringify({ email: "ada@example.com", sub: "user-ada" })).toString("base64url");
  const accessToken = `header.${claims}.signature`;
  const adminHandle = keepAppsGatewayAdminSession({ accessToken, expiresAt: Math.floor(Date.now() / 1000) + 3600, gatewayUrl: gateway.url, models: [] });
  t.after(() => dropAppsGatewayAdminSession(adminHandle, gateway.url));
  return { accessToken, adminHandle };
}

async function savedDraft(baseUrl, authToken, gateway, change) {
  const { versions } = (await rpc(baseUrl, authToken, "getAppsGatewayVersions", [{ gatewayId: gateway.id }])).value;
  const base = versions.find(({ state }) => state === "draft") ?? versions.find(({ state }) => state === "active");
  return (await rpc(baseUrl, authToken, "saveAppsGatewayDraft", [{ fields: draftFields(base.document, change), gatewayId: gateway.id, updatedAt: base.updatedAt }])).value.draft;
}

test("a publish needs the publisher: with no session on a ready gateway with an admin group it is refused, and as an admin it publishes", { skip: process.platform === "win32" }, async (t) => {
  const { gateway } = await ownedAppsGatewayFixture(t);
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const { accessToken, adminHandle } = await webAdmin(t, gateway, 200);
  assert.equal((await rpc(runtime.url, authToken, "startAppsGateway", [{ gatewayId: gateway.id }])).value.state, "running");
  const draft = await savedDraft(runtime.url, authToken, gateway, { ttlHours: 4 });

  const refused = (await rpc(runtime.url, authToken, "publishAppsGatewayVersion", [{ gatewayId: gateway.id, number: draft.number, updatedAt: draft.updatedAt }])).value;
  assert.deepEqual(refused, { outcome: "refused", problems: ["Sign in to this gateway as an admin to publish."] });

  const published = await rpcResponse(runtime.url, authToken, "publishAppsGatewayVersion", [{ adminHandle, gatewayId: gateway.id, number: draft.number, updatedAt: draft.updatedAt }]);
  assert.equal(published.body.value.outcome, "published");
  assert.equal(published.body.value.restarted, true);
  // The session reached the checks, and no answer carries it.
  assert.deepEqual(published.body.value.checks.map(({ name, ok }) => ({ name, ok })), [{ name: "reachable", ok: true }, { name: "models", ok: true }, { name: "admin", ok: true }]);
  assert.equal(JSON.stringify(published.body).includes(accessToken), false);
  const view = (await rpc(runtime.url, authToken, "getAppsGatewayProcess", [{ gatewayId: gateway.id }])).value;
  const event = view.events.find(({ action }) => action === "publish");
  assert.deepEqual({ actor: event.actor, basis: event.basis, version: event.version }, { actor: { email: "ada@example.com", kind: "person", sub: "user-ada" }, basis: "admin", version: 2 });
  assert.equal(JSON.stringify(view).includes(accessToken), false);
});

test("a rollback is one act: a caller who may not publish, or saw another draft, leaves the draft as it was, and an admin's writes a rollback event", { skip: process.platform === "win32" }, async (t) => {
  const { gateway } = await ownedAppsGatewayFixture(t);
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const { adminHandle } = await webAdmin(t, gateway, 200);
  await rpc(runtime.url, authToken, "startAppsGateway", [{ gatewayId: gateway.id }]);
  const first = await savedDraft(runtime.url, authToken, gateway, { ttlHours: 4 });
  assert.equal((await rpc(runtime.url, authToken, "publishAppsGatewayVersion", [{ adminHandle, gatewayId: gateway.id, number: first.number, updatedAt: first.updatedAt }])).value.outcome, "published");
  const draft = await savedDraft(runtime.url, authToken, gateway, { ttlHours: 2 });
  const versions = async () => (await rpc(runtime.url, authToken, "getAppsGatewayVersions", [{ gatewayId: gateway.id }])).value.versions;
  const before = await versions();

  const notAdmin = (await rpc(runtime.url, authToken, "rollbackAppsGateway", [{ draftUpdatedAt: draft.updatedAt, gatewayId: gateway.id, number: 1 }])).value;
  assert.deepEqual(notAdmin, { outcome: "refused", problems: ["Sign in to this gateway as an admin to publish."] });
  assert.deepEqual(await versions(), before);
  const stale = (await rpc(runtime.url, authToken, "rollbackAppsGateway", [{ adminHandle, gatewayId: gateway.id, number: 1 }])).value;
  assert.deepEqual(stale, { outcome: "refused", problems: ["The draft changed since you opened it."] });
  assert.deepEqual(await versions(), before);

  const rolled = (await rpc(runtime.url, authToken, "rollbackAppsGateway", [{ adminHandle, draftUpdatedAt: draft.updatedAt, gatewayId: gateway.id, number: 1 }])).value;
  assert.equal(rolled.outcome, "published");
  const after = await versions();
  assert.deepEqual(after.map(({ number, state }) => ({ number, state })), [{ number: 3, state: "active" }, { number: 2, state: "superseded" }, { number: 1, state: "superseded" }]);
  assert.equal(after[0].note, "Rollback to version 1");
  assert.equal(after[0].document.session.ttlHours, 8);
  const { events } = (await rpc(runtime.url, authToken, "getAppsGatewayProcess", [{ gatewayId: gateway.id }])).value;
  const rollback = events.find(({ action }) => action === "rollback");
  assert.deepEqual({ basis: rollback.basis, version: rollback.version }, { basis: "admin", version: 3 });
});

test("the list names a new Postgres address and a new upstream key by name", { skip: process.platform === "win32" }, async (t) => {
  const { gateway } = await ownedAppsGatewayFixture(t);
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const [active] = (await rpc(runtime.url, authToken, "getAppsGatewayVersions", [{ gatewayId: gateway.id }])).value.versions;
  await rpc(runtime.url, authToken, "saveAppsGatewayDraft", [{
    fields: draftFields(active.document),
    gatewayId: gateway.id,
    secrets: { postgresUrl: "postgres://u:p@db/new", upstreamApiKey: "sk-new" },
    updatedAt: active.updatedAt
  }]);

  assert.deepEqual((await rpc(runtime.url, authToken, "getAppsGatewayVersions", [{ gatewayId: gateway.id }])).value.newSecrets, ["postgresUrl", "upstreamApiKey"]);
});

test("a number that is not whole, a note or updatedAt that is not text, and a publish with no updatedAt are refused", { skip: process.platform === "win32" }, async (t) => {
  const { gateway } = await ownedAppsGatewayFixture(t);
  const { authToken, runtime } = await startAppsGatewayWebServer(t);
  const refusal = async (method, request) => (await rpcResponse(runtime.url, authToken, method, [{ ...request, gatewayId: gateway.id }])).body.error?.message;

  assert.equal(await refusal("copyAppsGatewayVersionToDraft", { number: 1.5 }), "A version's number must be a whole number.");
  assert.equal(await refusal("exportAppsGatewayVersion", { number: "1" }), "A version's number must be a whole number.");
  assert.equal(await refusal("copyAppsGatewayVersionToDraft", { note: 5, number: 1 }), "The note must be text.");
  assert.equal(await refusal("rollbackAppsGateway", { draftUpdatedAt: 5, number: 1 }), "The draftUpdatedAt must be text.");
  assert.equal(await refusal("publishAppsGatewayVersion", { number: 2 }), "A publish needs the updatedAt of the draft it was given.");
  assert.deepEqual((await rpc(runtime.url, authToken, "getAppsGatewayVersions", [{ gatewayId: gateway.id }])).value.versions.map(({ number }) => number), [1]);
});

test("the export of a version whose upstream is LLM Router holds LLM Router's own address", { skip: process.platform === "win32" }, async (t) => {
  const { loadAppConfig } = await import("@llmr/core/config/config.ts");
  const { publicGatewayEndpoint } = await import("@llmr/core/gateway/existing-gateway-probe.ts");
  const { gateway } = await ownedAppsGatewayFixture(t, { llmr: true });
  const { authToken, runtime } = await startAppsGatewayWebServer(t);

  const { envNames, yaml } = (await rpc(runtime.url, authToken, "exportAppsGatewayVersion", [{ gatewayId: gateway.id, number: 1 }])).value;

  assert.ok(yaml.includes(`    base_url: ${JSON.stringify(publicGatewayEndpoint(await loadAppConfig()))}\n`), yaml);
  assert.ok(envNames.includes("APPS_GATEWAY_FORWARDER_KEY"));
});

// A listed owned gateway with its secrets and version 1. Every gateway on its config file and every supervisor here are stopped afterwards.
async function ownedAppsGatewayFixture(t, { llmr = false } = {}) {
  const { randomUUID } = await import("node:crypto");
  const { findGatewayProcesses } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/process-identity.ts");
  const { stopOwnedAppsGateways } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/registry.ts");
  const { appsGatewaySecretRef, writeAppsGatewayVersion } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/versions.ts");
  const { appsGatewayStateDir, removeApiKey, removeAppsGateway } = await import("@llmr/core/config/config.ts");
  const { replacePersistedSecret, updatePersistedApiKeys, updatePersistedAppConfig } = await import("@llmr/core/config/config-repository.ts");
  const id = randomUUID();
  const port = await reserveLoopbackPort();
  const stateDir = appsGatewayStateDir(id);
  const configFile = path.join(stateDir, "gateway.yaml");
  const names = ["oidc-client-secret", "jwt-secret", "postgres-url", ...(llmr ? [] : ["upstream-api-key"])];
  const refs = names.map((name) => appsGatewaySecretRef(id, name));
  for (const ref of refs) await replacePersistedSecret(ref, `value-of-${ref}`);
  const forwarderKeyId = randomUUID();
  const forwarderKey = `sk-llmr-${randomUUID()}`;
  if (llmr) {
    await updatePersistedApiKeys((current) => [...current, { createdAt: new Date().toISOString(), id: forwarderKeyId, key: forwarderKey, name: "Forwarder" }]);
  }
  await writeAppsGatewayVersion(id, {
    adminGroups: ["admins"],
    autoIncludeBuiltinModels: true,
    drainSeconds: 25,
    extra: {},
    listen: { host: "127.0.0.1", port },
    oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr", clientSecretRef: refs[0], issuer: "https://idp.example.com" },
    session: { jwtSecretRefs: [refs[1]], ttlHours: 8 },
    store: { postgresUrlRef: refs[2] },
    upstream: llmr ? { kind: "llmr" } : { keyRef: refs[3], kind: "anthropic" }
  });
  const binaryPath = writeFakeAppsGateway(path.join(runtimeRoot, `fake-claude-${id}`));
  const gateway = { binaryPath, ...(llmr ? { forwarderKeyId } : {}), id, mode: "owned", name: "Owned", stateDir, url: `http://127.0.0.1:${port}` };
  await updatePersistedAppConfig((current) => ({ ...current, appsGateways: [...(current?.appsGateways ?? []), gateway] }));
  t.after(async () => {
    await stopOwnedAppsGateways({ desktop: true });
    for (const { pid } of findGatewayProcesses(configFile)) {
      try {
        process.kill(pid, "SIGKILL");
      } catch {}
    }
    await removeAppsGateway(id);
    if (llmr) await removeApiKey(forwarderKeyId);
  });
  return { configFile, forwarderKey, forwarderKeyId, gateway, refs };
}

async function liveSleep(t) {
  const { spawn } = await import("node:child_process");
  const { readProcessIdentity } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/process-identity.ts");
  const sleep = spawn("/bin/sleep", ["60"], { stdio: "ignore" });
  t.after(() => sleep.kill("SIGKILL"));
  for (let i = 0; i < 250; i += 1) {
    const read = readProcessIdentity(sleep.pid);
    if (read?.command.includes("sleep")) return { pid: sleep.pid, start: read.start };
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("timed out waiting for the sleep's command line");
}

async function webSignInKept(t, baseUrl, authToken, gatewayUrl) {
  const { dropAppsGatewayAdminSession } = await import("@llmr/core/agents/claude-apps-gateway/admin-sessions.ts");
  const adminHandle = await webSignIn(baseUrl, authToken, gatewayUrl);
  t.after(() => dropAppsGatewayAdminSession(adminHandle, gatewayUrl));
  return adminHandle;
}

async function startAppsGatewayWebServer(t) {
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const authToken = "test-web-auth-token";
  const runtime = await startWebManagementServer({ authToken, host: "127.0.0.1", port: 0, startGateway: false });
  t.after(() => runtime.close());
  return { authToken, runtime };
}

async function listAppsGateway(t, baseUrl, authToken, gatewayUrl) {
  const { removeAppsGateway } = await import("@llmr/core/config/config.ts");
  const added = await rpc(baseUrl, authToken, "addAppsGateway", [{ name: "Team", url: gatewayUrl }]);
  const { id } = added.value.find((item) => item.url === gatewayUrl);
  t.after(() => removeAppsGateway(id));
  return id;
}

async function webSignIn(baseUrl, authToken, gatewayUrl) {
  const start = await rpc(baseUrl, authToken, "startClaudeAppsGatewayLogin", [{ gatewayUrl, inMemory: true }]);
  assert.equal(start.ok, true);
  const wait = await rpc(baseUrl, authToken, "waitClaudeAppsGatewayLogin", [{ sessionId: start.value.sessionId, timeoutMs: 5000 }]);
  assert.equal(wait.value.status, "confirmed");
  assert.equal(typeof wait.value.adminHandle, "string");
  return wait.value.adminHandle;
}

function storedAppsGatewaySession(gatewayUrl, sourceFile) {
  return {
    accessToken: "stored-token",
    expiresAt: Math.floor(Date.now() / 1000) + 3600,
    gatewayUrl,
    models: [],
    refreshToken: "stored-refresh",
    sourceFile
  };
}

async function startFakeAppsGateway(t, { adminStatus = 200, refresh, settingsStatus = 404, tokenExpiresIn = 3600 } = {}) {
  const requests = [];
  const deviceGrant = "urn:ietf:params:oauth:grant-type:device_code";
  const server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
    });
    request.on("end", () => {
      const url = `http://127.0.0.1:${server.address().port}`;
      const pathname = new URL(request.url || "/", url).pathname;
      requests.push({ apiKey: request.headers["x-api-key"], authorization: request.headers.authorization, path: pathname });
      if (pathname === "/healthz" || pathname === "/readyz") {
        response.end("ok");
      } else if (pathname === "/") {
        response.end("<html><body>Version 2.1.332</body></html>");
      } else if (pathname === "/.well-known/oauth-authorization-server") {
        sendJson(response, 200, { gateway_protocol_version: 1, grant_types_supported: [deviceGrant, "refresh_token"] });
      } else if (pathname === "/oauth/device_authorization") {
        sendJson(response, 200, { device_code: "dc-1", expires_in: 600, interval: 1, user_code: "ABCD-EFGH", verification_uri: `${url}/device` });
      } else if (pathname === "/oauth/token" && refresh && new URLSearchParams(body).get("grant_type") === "refresh_token") {
        sendJson(response, refresh.status, refresh.body);
      } else if (pathname === "/oauth/token") {
        sendJson(response, 200, { access_token: "web-token", expires_in: tokenExpiresIn, refresh_token: "web-refresh", token_type: "Bearer" });
      } else if (pathname === "/v1/organizations/spend_limits") {
        sendJson(response, adminStatus, adminStatus === 200 ? { data: [], has_more: false } : { error: "missing or invalid admin credentials" });
      } else if (pathname === "/v1/organizations/spend_limits/effective" && adminStatus === 200) {
        sendJson(response, 200, { data: [], next_page: null });
      } else if (pathname === "/managed/settings") {
        sendJson(response, settingsStatus, { error: settingsStatus === 401 ? "invalid token" : "not configured" });
      } else {
        sendJson(response, 404, { error: "not found" });
      }
    });
  });
  await listen(server, 0);
  t.after(() => closeServer(server));
  return { requests, url: `http://127.0.0.1:${server.address().port}` };
}

test("web RPC answers routeDiagnostics for the page's draft, whose credentials are redacted, without sending a credential back", async () => {
  const { loadAppConfig, saveAppConfig } = await import("@llmr/core/config/config.ts");
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const config = await loadAppConfig();
  config.Providers = [{ api_base_url: "http://127.0.0.1:9/v1", api_key: "route-diagnostics-secret", id: "provider", models: ["native"], name: "Provider", type: "anthropic_messages" }];
  await saveAppConfig(config);
  const authToken = "test-web-auth-token";
  const runtime = await startWebManagementServer({ authToken, host: "127.0.0.1", port: 0, startGateway: false });
  try {
    const draft = (await rpc(runtime.url, authToken, "getConfig")).value;
    assert.match(draft.Providers[0].api_key, /^\[LLMR REDACTED\]:/);
    draft.Router = {
      ...draft.Router,
      fallback: { mode: "off", models: [], retryCount: 0 },
      rules: [{ condition: { left: "request.url", operator: "contains", right: "/v1" }, enabled: true, id: "to-missing", name: "To missing", rewrites: [{ key: "request.body.model", operation: "set", value: "Provider/missing" }], type: "condition" }]
    };
    const response = await fetch(new URL("/api/llmr/rpc", runtime.url), {
      body: JSON.stringify({ args: [draft], method: "routeDiagnostics" }),
      headers: { "content-type": "application/json", "x-llmr-web-auth": authToken },
      method: "POST"
    });
    const body = await response.text();
    assert.equal(response.status, 200, body);
    assert.doesNotMatch(body, /route-diagnostics-secret/);
    assert.deepEqual(JSON.parse(body).value, [{ code: "rule-model-not-configured", message: 'Router rule "To missing" references unconfigured model "Provider/missing".', model: "Provider/missing", ruleId: "to-missing", source: "rule" }]);
  } finally {
    await runtime.close();
  }
});

test("startGateway reuses an already healthy LLMR gateway on the configured port", async () => {
  const { loadAppConfig, saveAppConfig } = await import("@llmr/core/config/config.ts");
  const { gatewayRuntimeConfigRevision } = await import("@llmr/core/gateway/runtime-config-control.ts");
  const { gatewayService } = await import("@llmr/core/gateway/service.ts");
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  await gatewayService.stop();
  const gatewayPort = await reserveLoopbackPort();
  const webAuthToken = "test-web-auth-token";
  const config = await loadAppConfig();
  config.gateway.port = gatewayPort;
  config.gateway.corePort = await reserveLoopbackPort();
  config.Providers = [{
    api_base_url: "http://127.0.0.1:9/v1",
    api_key: "test-provider-key",
    id: "test-provider",
    models: ["test-model"],
    name: "Test Provider",
    type: "openai_chat_completions"
  }];
  const savedConfig = await saveAppConfig(config);
  const externalGatewayState = {
    reloadRequests: [],
    revision: gatewayRuntimeConfigRevision(savedConfig)
  };
  const externalGateway = createHealthyLlmrGateway(savedConfig.APIKEY, externalGatewayState);
  await listen(externalGateway, gatewayPort);
  const runtime = await startWebManagementServer({
    authToken: webAuthToken,
    host: "127.0.0.1",
    port: 0,
    startGateway: false
  });
  const originalStart = gatewayService.start;
  let managedStarts = 0;
  gatewayService.start = async function (...args) {
    managedStarts += 1;
    return originalStart.apply(this, args);
  };

  try {
    const payload = await rpc(runtime.url, webAuthToken, "startGateway");

    assert.equal(payload.ok, true);
    assert.equal(payload.value.state, "running", payload.value.lastError);
    assert.equal(payload.value.endpoint, `http://127.0.0.1:${gatewayPort}`);
    assert.equal(payload.value.gatewayManagedExternally, true);
    assert.equal(gatewayService.getStatus().state, "running");
    assert.equal(gatewayService.getStatus().gatewayManagedExternally, true);
    assert.equal(managedStarts, 0, "existing gateways should be adopted without spawning a competing runtime");

    const secondStart = await rpc(runtime.url, webAuthToken, "startGateway");
    assert.equal(secondStart.ok, true);
    assert.equal(secondStart.value.endpoint, `http://127.0.0.1:${gatewayPort}`);
    assert.equal(secondStart.value.gatewayManagedExternally, true);
    assert.equal(managedStarts, 0);

    const nextConfig = structuredClone(savedConfig);
    nextConfig.Providers[0].name = "Updated Test Provider";
    const reloadCountBeforeSave = externalGatewayState.reloadRequests.length;
    const saveResult = await rpc(runtime.url, webAuthToken, "saveConfig", [nextConfig, { applyProfile: false }]);
    assert.equal(saveResult.ok, true);
    assert.equal(externalGatewayState.reloadRequests.length, reloadCountBeforeSave + 1);
    assert.equal(externalGatewayState.reloadRequests.at(-1).forceRestart, true);
    assert.equal(externalGatewayState.revision, gatewayRuntimeConfigRevision(await loadAppConfig()));
    assert.equal(gatewayService.getStatus().gatewayManagedExternally, true);
  } finally {
    gatewayService.start = originalStart;
    await runtime.close();
    await gatewayService.stop();
    await closeServer(externalGateway);
  }
});

test("startGateway does not adopt a running gateway from an older version", async () => {
  const { loadAppConfig, saveAppConfig } = await import("@llmr/core/config/config.ts");
  const { gatewayRuntimeConfigRevision } = await import("@llmr/core/gateway/runtime-config-control.ts");
  const { gatewayService } = await import("@llmr/core/gateway/service.ts");
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  await gatewayService.stop();
  const gatewayPort = await reserveLoopbackPort();
  const webAuthToken = "test-web-auth-token";
  const config = await loadAppConfig();
  config.gateway.port = gatewayPort;
  config.gateway.corePort = await reserveLoopbackPort();
  config.Providers = [{
    api_base_url: "http://127.0.0.1:9/v1",
    api_key: "test-provider-key",
    id: "test-provider",
    models: ["test-model"],
    name: "Test Provider",
    type: "openai_chat_completions"
  }];
  const savedConfig = await saveAppConfig(config);
  const externalGatewayState = {
    managerStatus: 200,
    reloadRequests: [],
    revision: gatewayRuntimeConfigRevision(savedConfig)
  };
  const externalGateway = createHealthyLlmrGateway(savedConfig.APIKEY, externalGatewayState);
  await listen(externalGateway, gatewayPort);
  const runtime = await startWebManagementServer({
    authToken: webAuthToken,
    host: "127.0.0.1",
    port: 0,
    startGateway: false
  });
  const originalStart = gatewayService.start;
  let managedStarts = 0;
  gatewayService.start = async function (...args) {
    managedStarts += 1;
    return originalStart.apply(this, args);
  };

  try {
    const payload = await rpc(runtime.url, webAuthToken, "startGateway");

    assert.equal(payload.ok, true);
    assert.equal(payload.value.state, "error");
    assert.equal(payload.value.lastError, `A running LLM Router gateway from an older version holds http://127.0.0.1:${gatewayPort}. Quit it, then start LLM Router again.`);
    assert.equal(payload.value.endpoint, `http://127.0.0.1:${gatewayPort}`);
    assert.equal(payload.value.gatewayManagedExternally, undefined);
    assert.equal(managedStarts, 0);
    assert.deepEqual(externalGatewayState.reloadRequests, []);

    externalGatewayState.managerStatus = undefined;
    const adopted = await rpc(runtime.url, webAuthToken, "startGateway");
    assert.equal(adopted.value.state, "running", adopted.value.lastError);
    assert.equal(adopted.value.gatewayManagedExternally, true);

    externalGatewayState.managerStatus = 200;
    const refusedAgain = await rpc(runtime.url, webAuthToken, "startGateway");
    assert.equal(refusedAgain.value.state, "error");
    assert.equal(refusedAgain.value.lastError, payload.value.lastError);
    assert.equal(refusedAgain.value.gatewayManagedExternally, undefined);
    assert.equal(managedStarts, 0);
  } finally {
    gatewayService.start = originalStart;
    await runtime.close();
    await gatewayService.stop();
    await closeServer(externalGateway);
  }
});

test("closing the web service releases the Claude Code takeover when no gateway still serves", async (t) => {
  const { runtime, settingsFile } = await startWithStubbedGateway(t, await reserveLoopbackPort());
  const claudeAppBackup = await seedClaudeAppTakeover();
  await runtime.close();
  assertReleased(settingsFile);
  assert.equal(existsSync(claudeAppBackup), false, "the Claude App takeover is restored");
});

test("closing the web service keeps the takeover while another LLMR gateway serves", async (t) => {
  const { restoreClaudeAppGatewayConfig } = await import("@llmr/core/agents/claude-app/gateway-service.ts");
  const { restoreGlobalProfileConfigsOnExit } = await import("@llmr/core/profiles/service.ts");
  const otherGateway = createHealthyLlmrGateway(undefined, { reloadRequests: [], revision: "" });
  await listen(otherGateway, 0);
  const gatewayPort = otherGateway.address().port;
  try {
    const { runtime, settingsFile } = await startWithStubbedGateway(t, gatewayPort);
    const claudeAppBackup = await seedClaudeAppTakeover();
    await runtime.close();
    assertTakenOver(settingsFile);
    assert.equal(existsSync(claudeAppBackup), true, "the Claude App takeover stays");
  } finally {
    await closeServer(otherGateway);
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    restoreClaudeAppGatewayConfig();
  }
});

test("stopping the gateway over RPC releases the takeover when no gateway still serves", async (t) => {
  const { runtime, settingsFile } = await startWithStubbedGateway(t, await reserveLoopbackPort());
  try {
    const payload = await rpc(runtime.url, "test-web-auth-token", "stopGateway");
    assert.equal(payload.ok, true);
    assertReleased(settingsFile);
  } finally {
    await runtime.close();
  }
});

test("closing the web service releases the recorded takeovers when the config fails to load", async (t) => {
  const { APP_CONFIG_DB_FILE } = await import("@llmr/core/config/constants.ts");
  const { runtime, settingsFile } = await startWithStubbedGateway(t, await reserveLoopbackPort());
  const Database = createRequire(path.join(process.cwd(), "package.json"))("better-sqlite3");
  const database = new Database(APP_CONFIG_DB_FILE);
  const { value_json: savedConfig } = database.prepare("SELECT value_json FROM app_config WHERE key = 'default'").get();
  try {
    database.prepare("UPDATE app_config SET value_json = '{' WHERE key = 'default'").run();
    await runtime.close();
  } finally {
    database.prepare("UPDATE app_config SET value_json = ? WHERE key = 'default'").run(savedConfig);
    database.close();
  }
  assertReleased(settingsFile);
});

test("#1951 authenticated recovery restores both agent configs while the gateway is down and survives reapply", async () => {
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const { createDefaultAppConfig } = await import("@llmr/core/config/default-config.ts");
  const { applyProfileConfig } = await import("@llmr/core/profiles/service.ts");
  const { loadAppConfig, saveAppConfig } = await import("@llmr/core/config/config.ts");
  const { replacePersistedAppConfig } = await import("@llmr/core/config/config-repository.ts");
  const root = mkdtempSync(path.join(runtimeRoot, "recovery-"));
  const claudeFile = path.join(root, "claude", "settings.json");
  const codexFile = path.join(root, "codex", "config.toml");
  // One base URL: all three set alike read as an LLMR takeover, which the release drops instead of restoring.
  const originals = new Map([
    [claudeFile, `${JSON.stringify({ env: { ANTHROPIC_BASE_URL: "https://original.invalid", USER_SETTING: "kept" }, permissions: { defaultMode: "default" } })}\n`],
    [codexFile, 'model = "original-model"\nmodel_provider = "original-provider"\n[model_providers.original-provider]\nbase_url = "https://original.invalid/v1"\n']
  ]);
  for (const [file, content] of originals) {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  const config = createDefaultAppConfig();
  config.Providers = [{ api_key: "private-provider-key", models: ["m"], name: "Broken", type: "openai_chat_completions" }];
  config.virtualModelProfiles = [];
  config.profile.enabled = true;
  config.profile.profiles = [
    { agent: "claude-code", enabled: true, id: "recovery-claude", model: "Broken/m", name: "Claude Main", scope: "global", settingsFile: claudeFile },
    { agent: "codex", configFile: codexFile, enabled: true, id: "recovery-codex", model: "Broken/m", name: "Codex Main", scope: "global" }
  ];
  await applyProfileConfig(config);
  for (const [file, content] of originals) assert.notEqual(readFileSync(file, "utf8"), content);
  const edited = JSON.parse(readFileSync(claudeFile, "utf8"));
  edited.env.USER_SETTING = "edited after takeover";
  edited.statusLine = { command: "my-status", type: "command" };
  writeFileSync(claudeFile, JSON.stringify(edited));
  const expectedClaude = JSON.parse(originals.get(claudeFile));
  expectedClaude.env.USER_SETTING = edited.env.USER_SETTING;
  expectedClaude.statusLine = edited.statusLine;
  // An unrelated profile that no save would accept must not block a narrow opt-out.
  config.profile.profiles.push({ agent: "claude-code", availableModels: ["Gone/model"], enabled: true, id: "invalid-unrelated", model: "Gone/model", name: "Unrelated", scope: "llmr" });
  await replacePersistedAppConfig(config);
  const stale = await loadAppConfig();
  const runtime = await startWebManagementServer({ authToken: "recovery-auth", host: "127.0.0.1", port: 0, startGateway: false });
  try {
    const denied = await fetch(new URL("/api/llmr/rpc", runtime.url), {
      body: JSON.stringify({ args: ["recovery-claude"], method: "recoverGlobalProfile" }),
      headers: { "content-type": "application/json" },
      method: "POST"
    });
    assert.equal(denied.status, 401);
    assert.equal((await loadAppConfig()).profile.profiles[0].enabled, true);
    for (const id of ["recovery-claude", "recovery-codex"]) {
      const result = await rpc(runtime.url, "recovery-auth", "recoverGlobalProfile", [id]);
      assert.equal(result.ok, true, JSON.stringify(result));
      assert.equal(result.value.status.ok, true, result.value.status.message);
      assert.equal(result.value.config.profile.profiles.find((profile) => profile.id === id).enabled, false);
      assert.ok(!JSON.stringify(result).includes("private-provider-key"), "web recovery redacts returned credentials");
    }
    stale.profile.enabled = true;
    stale.profile.profiles = stale.profile.profiles.filter((profile) => profile.id !== "invalid-unrelated");
    await assert.rejects(saveAppConfig(stale), (error) => error.name === "AppConfigConflictError", "a stale snapshot cannot re-enable the takeover");
    const saved = await loadAppConfig();
    assert.equal(saved.profile.profiles.find((profile) => profile.id === "invalid-unrelated").enabled, true);
    await applyProfileConfig(saved);
    assert.deepEqual(JSON.parse(readFileSync(claudeFile, "utf8")), expectedClaude, "restore keeps edits made after the takeover and a reapply does not take over again");
    assert.equal(readFileSync(codexFile, "utf8"), originals.get(codexFile));
    const rejected = await fetch(new URL("/api/llmr/rpc", runtime.url), {
      body: JSON.stringify({ args: ["invalid-unrelated"], method: "recoverGlobalProfile" }),
      headers: { "content-type": "application/json", "x-llmr-web-auth": "recovery-auth" },
      method: "POST"
    });
    assert.equal(rejected.status, 500);
    assert.match((await rejected.json()).error.message, /system-default Claude Code or Codex profile/);
  } finally {
    await runtime.close();
    rmSync(root, { force: true, recursive: true });
  }
});

test("#1951 a missing original backup reports failure and keeps the profile disabled", async () => {
  const { recoverGlobalAgentProfile } = await import("@llmr/core/profiles/service.ts");
  const { createDefaultAppConfig } = await import("@llmr/core/config/default-config.ts");
  const { loadAppConfig } = await import("@llmr/core/config/config.ts");
  const { replacePersistedAppConfig } = await import("@llmr/core/config/config-repository.ts");
  const root = mkdtempSync(path.join(runtimeRoot, "missing-backup-"));
  const file = path.join(root, "config.toml");
  const managed = '# BEGIN LLMR managed profile\nmodel = "broken"\n# END LLMR managed profile\n';
  writeFileSync(file, managed);
  const config = createDefaultAppConfig();
  config.profile.enabled = true;
  config.profile.profiles = [{ agent: "codex", configFile: file, enabled: true, id: "missing-backup", model: "broken", name: "Missing backup", scope: "global" }];
  await replacePersistedAppConfig(config);
  try {
    const result = await recoverGlobalAgentProfile("missing-backup");
    assert.equal(result.status.ok, false);
    assert.match(result.status.message, /No original.*backup/);
    assert.equal((await loadAppConfig()).profile.profiles[0].enabled, false);
    assert.equal(readFileSync(file, "utf8"), managed);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

test("#1951 recovery keeps user edits to a file LLMR created and reports malformed settings", async () => {
  const { recoverGlobalAgentProfile } = await import("@llmr/core/profiles/service.ts");
  const { createDefaultAppConfig } = await import("@llmr/core/config/default-config.ts");
  const { replacePersistedAppConfig } = await import("@llmr/core/config/config-repository.ts");
  const root = mkdtempSync(path.join(runtimeRoot, "claude-recovery-extra-"));
  try {
    for (const malformed of [false, true]) {
      const file = path.join(root, malformed ? "bad.json" : "new.json");
      const config = createDefaultAppConfig();
      config.profile.enabled = true;
      config.profile.profiles = [{ agent: "claude-code", enabled: true, id: "claude-recovery-extra", name: "Claude recovery", scope: "global", settingsFile: file }];
      await replacePersistedAppConfig(config);
      const content = malformed ? "{bad JSON" : JSON.stringify({ apiKeyHelper: "llmr-claude-code-api-key-extra",
        env: { ANTHROPIC_API_BASE_URL: "http://127.0.0.1:3456", ANTHROPIC_BASE_URL: "http://127.0.0.1:3456", CLAUDE_AGENT_API_BASE_URL: "http://127.0.0.1:3456", USER_EDIT: "keep" } });
      writeFileSync(file, content);
      writeFileSync(`${file}.llmr-original-missing`, "");
      const result = await recoverGlobalAgentProfile("claude-recovery-extra");
      assert.equal(result.config.profile.profiles[0].enabled, false);
      assert.equal(result.status.ok, !malformed, result.status.message);
      if (malformed) {
        assert.match(result.status.message, /disabled.*not valid JSON/);
        assert.equal(readFileSync(file, "utf8"), content);
      } else {
        assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), { env: { USER_EDIT: "keep" } });
      }
    }
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

test("restoring a disabled profile leaves the file an enabled profile of the same agent still manages", async () => {
  const { applyProfileConfig, recoverGlobalAgentProfile } = await import("@llmr/core/profiles/service.ts");
  const { createDefaultAppConfig } = await import("@llmr/core/config/default-config.ts");
  const { replacePersistedAppConfig } = await import("@llmr/core/config/config-repository.ts");
  const root = mkdtempSync(path.join(runtimeRoot, "shared-file-"));
  try {
    for (const agent of ["claude-code", "codex"]) {
      const file = path.join(root, agent, agent === "codex" ? "config.toml" : "settings.json");
      const original = agent === "codex" ? 'model = "original-model"\n' : `${JSON.stringify({ env: { USER_SETTING: "kept" } })}\n`;
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, original);
      const fileKey = agent === "codex" ? "configFile" : "settingsFile";
      const config = createDefaultAppConfig();
      config.Providers = [{ models: ["m"], name: "Live", type: "openai_chat_completions" }];
      config.virtualModelProfiles = [];
      config.profile.enabled = true;
      config.profile.profiles = [
        { agent, enabled: false, id: `${agent}-off`, model: "Live/m", name: "Spare", scope: "global", [fileKey]: file },
        { agent, enabled: true, id: `${agent}-on`, model: "Live/m", name: "Main", scope: "global", [fileKey]: file }
      ];
      await applyProfileConfig(config);
      const takenOver = readFileSync(file, "utf8");
      assert.notEqual(takenOver, original, `${agent}: the enabled profile took the file over`);
      await replacePersistedAppConfig(config);
      const result = await recoverGlobalAgentProfile(`${agent}-off`);
      assert.equal(result.status.ok, true, result.status.message);
      assert.match(result.status.message, /disabled.*"Main" still manages/);
      assert.equal(readFileSync(file, "utf8"), takenOver, `${agent}: the enabled profile keeps its takeover`);
      assert.equal(result.config.profile.profiles.find((profile) => profile.id === `${agent}-on`).enabled, true);
    }
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

test("recovery decides on the profile the loader reads, not the stored entry", async () => {
  const { recoverGlobalAgentProfile } = await import("@llmr/core/profiles/service.ts");
  const { loadAppConfig } = await import("@llmr/core/config/config.ts");
  const { replacePersistedAppConfig } = await import("@llmr/core/config/config-repository.ts");
  const root = mkdtempSync(path.join(runtimeRoot, "loader-shape-"));
  const settingsFile = path.join(root, "settings.json");
  await loadAppConfig();
  try {
    await replacePersistedAppConfig({ profile: { profiles: [{ agent: "unknown-agent" }, { agent: "Claude Code", applyScope: "system", settingsFile }] } });
    const derived = await recoverGlobalAgentProfile("profile-2");
    assert.equal(derived.status.ok, true, derived.status.message);
    assert.equal((await loadAppConfig()).profile.profiles.find((profile) => profile.id === "profile-2").enabled, false, "a derived id and an agent alias reach the stored entry");

    await replacePersistedAppConfig({ profile: { profiles: [{ agent: "claude-code", id: "managed-scope", scope: "managed", settingsFile }] } });
    await assert.rejects(recoverGlobalAgentProfile("managed-scope"), /system-default Claude Code or Codex profile/);
    assert.equal((await loadAppConfig()).profile.profiles[0].enabled, true, "an LLMR-only profile is left alone");

    await replacePersistedAppConfig({ profile: { claudeCode: { enabled: true, settingsFile } } });
    const legacy = await recoverGlobalAgentProfile("default-claude-code");
    assert.equal(legacy.status.ok, true, legacy.status.message);
    assert.deepEqual((await loadAppConfig()).profile.profiles.map((profile) => [profile.id, profile.enabled]), [["default-claude-code", false]]);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

test("a failed runtime refresh after recovery still returns the disabled profile and says to restart", async () => {
  const { recoverGlobalAgentProfile } = await import("@llmr/core/profiles/service.ts");
  const { createDefaultAppConfig } = await import("@llmr/core/config/default-config.ts");
  const { replacePersistedAppConfig } = await import("@llmr/core/config/config-repository.ts");
  const root = mkdtempSync(path.join(runtimeRoot, "refresh-fails-"));
  const config = createDefaultAppConfig();
  config.profile.enabled = true;
  config.profile.profiles = [{ agent: "claude-code", enabled: true, id: "refresh-fails", name: "Refresh", scope: "global", settingsFile: path.join(root, "settings.json") }];
  await replacePersistedAppConfig(config);
  try {
    const result = await recoverGlobalAgentProfile("refresh-fails", () => {
      throw new Error("gateway refresh exploded");
    });
    assert.equal(result.config.profile.profiles[0].enabled, false);
    assert.equal(result.status.ok, false);
    assert.match(result.status.message, /disabled.*gateway refresh exploded.*Restart LLMR/);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

// Seeded after start: the start-up sync restores any Claude App takeover no profile asks for.
async function seedClaudeAppTakeover() {
  const { CONFIGDIR } = await import("@llmr/core/config/constants.ts");
  const backupFile = path.join(CONFIGDIR, "claude-app-gateway-backup.json");
  const absent = { exists: false };
  writeFileSync(backupFile, `${JSON.stringify({ configLibraryFile: absent, createdAt: new Date().toISOString(), metaFile: absent, rootConfigFile: absent, version: 1 })}\n`);
  return backupFile;
}

function assertReleased(settingsFile) {
  const settings = JSON.parse(readFileSync(settingsFile, "utf8"));
  assert.equal(settings.env?.ANTHROPIC_BASE_URL, undefined);
  assert.equal(settings.apiKeyHelper, undefined);
  assert.equal(settings.theme, "dark");
}

function assertTakenOver(settingsFile) {
  const settings = JSON.parse(readFileSync(settingsFile, "utf8"));
  assert.match(settings.env?.ANTHROPIC_BASE_URL ?? "", /^http:\/\/127\.0\.0\.1:/);
}

async function startWithStubbedGateway(t, gatewayPort) {
  const { loadAppConfig, saveAppConfig } = await import("@llmr/core/config/config.ts");
  const { gatewayService } = await import("@llmr/core/gateway/service.ts");
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const settingsFile = path.join(process.env.LLMR_INTERNAL_HOME_DIR, ".claude", "settings.json");
  mkdirSync(path.dirname(settingsFile), { recursive: true });
  writeFileSync(settingsFile, `${JSON.stringify({ theme: "dark" }, null, 2)}\n`);
  const config = await loadAppConfig();
  config.gateway.port = gatewayPort;
  config.Providers = [{
    api_base_url: "http://127.0.0.1:9/v1",
    api_key: "test-provider-key",
    id: "test-provider",
    models: ["test-model"],
    name: "Test Provider",
    type: "openai_chat_completions"
  }];
  config.profile.enabled = true;
  config.profile.profiles = [{
    agent: "claude-code",
    enabled: true,
    env: {},
    id: "default-claude-code",
    model: "Test Provider/test-model",
    name: "Claude Code",
    scope: "global",
    settingsFile: "~/.claude/settings.json",
    smallFastModel: "",
    surface: "auto"
  }];
  await saveAppConfig(config);

  const running = { endpoint: `http://127.0.0.1:${gatewayPort}`, state: "running" };
  let status = running;
  t.mock.method(gatewayService, "ensureStarted", async () => running);
  t.mock.method(gatewayService, "getStatus", () => status);
  t.mock.method(gatewayService, "stop", async () => {
    status = { state: "stopped" };
    return status;
  });
  const runtime = await startWebManagementServer({ authToken: "test-web-auth-token", host: "127.0.0.1", port: 0 });
  try {
    assertTakenOver(settingsFile);
  } catch (error) {
    await runtime.close();
    throw error;
  }
  return { runtime, settingsFile };
}

async function rpc(baseUrl, authToken, method, args = []) {
  const response = await fetch(new URL("/api/llmr/rpc", baseUrl), {
    body: JSON.stringify({ args, method }),
    headers: {
      "content-type": "application/json",
      "x-llmr-web-auth": authToken
    },
    method: "POST"
  });
  assert.equal(response.status, 200);
  return response.json();
}

async function rpcResponse(baseUrl, authToken, method, args = []) {
  const response = await fetch(new URL("/api/llmr/rpc", baseUrl), {
    body: JSON.stringify({ args, method }),
    headers: {
      "content-type": "application/json",
      "x-llmr-web-auth": authToken
    },
    method: "POST"
  });
  return { body: await response.json(), status: response.status };
}

function createHealthyLlmrGateway(apiKey, state) {
  return createServer((request, response) => {
    const url = new URL(request.url || "/", "http://127.0.0.1");
    if (url.pathname === "/health") {
      sendJson(response, 200, {
        core: "http://127.0.0.1:3457",
        status: "running",
        timestamp: new Date().toISOString()
      });
      return;
    }
    if (url.pathname === "/") {
      sendJson(response, 200, {
        core: "next-ai-gateway",
        endpoints: ["GET /v1/models"],
        name: "llm-router",
        plugin: "llm-router"
      });
      return;
    }
    if (url.pathname === "/v1/models") {
      if (apiKey !== undefined && request.headers.authorization !== `Bearer ${apiKey}`) {
        sendJson(response, 401, { error: { message: "Invalid API key." } });
        return;
      }
      sendJson(response, 200, { data: [{ id: "test-model", object: "model" }], object: "list" });
      return;
    }
    if (url.pathname === "/manager/config" && state?.managerStatus) {
      sendJson(response, state.managerStatus, {});
      return;
    }
    if (url.pathname === "/__llmr/runtime/config") {
      if (request.headers.authorization !== `Bearer ${apiKey}`) {
        sendJson(response, 401, { error: { message: "Invalid API key." } });
        return;
      }
      if (request.method === "GET") {
        sendJson(response, 200, { revision: state.revision, state: "running" });
        return;
      }
      if (request.method === "POST") {
        void readJsonRequest(request).then((body) => {
          state.reloadRequests.push(body);
          state.revision = body.configRevision;
          sendJson(response, 202, {
            accepted: true,
            configRevision: body.configRevision,
            restarting: body.forceRestart === true
          });
        });
        return;
      }
    }
    sendJson(response, 404, { error: { message: "Not found." } });
  });
}

async function readJsonRequest(request) {
  const chunks = [];
  for await (const chunk of request) {
    chunks.push(Buffer.from(chunk));
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, { "content-type": "application/json" });
  response.end(JSON.stringify(payload));
}

function setOptionalEnv(key, value) {
  if (value === undefined) {
    delete process.env[key];
    return;
  }
  process.env[key] = value;
}

async function listen(server, port) {
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
}

async function closeServer(server) {
  if (!server.listening) {
    return;
  }
  await new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
  });
}

test("a profile save creates its key before the gateway starts, and a save with applyProfile false creates none", async (t) => {
  const { loadAppConfig, saveAppConfig } = await import("@llmr/core/config/config.ts");
  const { loadPersistedApiKeys, updatePersistedApiKeys } = await import("@llmr/core/config/config-repository.ts");
  const { createDefaultAppConfig } = await import("@llmr/core/config/default-config.ts");
  const { gatewayService } = await import("@llmr/core/gateway/service.ts");
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const profileKeyIds = async () => (await loadPersistedApiKeys()).map((key) => key.id).filter((id) => id.startsWith("profile:"));
  const config = await loadAppConfig();
  config.Providers = [{ api_base_url: "http://127.0.0.1:9/v1", api_key: "provider-key", id: "provider", models: ["model"], name: "Provider", type: "openai_chat_completions" }];
  config.profile.profiles = createDefaultAppConfig().profile.profiles;
  await saveAppConfig(config);
  await updatePersistedApiKeys(() => []);
  const status = gatewayService.getStatus();
  const startedWithKeys = [];
  t.mock.method(gatewayService, "start", async (next) => {
    startedWithKeys.push(next.APIKEYS.map((key) => key.id).filter((id) => id.startsWith("profile:")));
    return status;
  });
  const updateConfig = t.mock.method(gatewayService, "updateConfig", async () => undefined);
  const token = "profile-key-save-test";
  const runtime = await startWebManagementServer({ authToken: token, host: "127.0.0.1", port: 0, startGateway: false });
  try {
    const current = (await rpc(runtime.url, token, "getConfig")).value;
    current.profile.enabled = true;
    current.profile.profiles.find((profile) => profile.id === "default-claude-code").enabled = true;
    const saved = (await rpc(runtime.url, token, "saveConfig", [current, { applyProfile: false }])).value.config;
    assert.deepEqual(await profileKeyIds(), []);

    await rpc(runtime.url, token, "saveConfig", [saved]);
    assert.deepEqual(await profileKeyIds(), ["profile:default-claude-code"]);
    assert.deepEqual(startedWithKeys, [[], ["profile:default-claude-code"]]);
    assert.equal(updateConfig.mock.callCount(), 0);
  } finally {
    await runtime.close();
  }
});

test("the saveApiKeys RPC applies only the caller's changes", async (t) => {
  const { loadPersistedApiKeys, updatePersistedApiKeys } = await import("@llmr/core/config/config-repository.ts");
  const { gatewayService } = await import("@llmr/core/gateway/service.ts");
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const status = gatewayService.getStatus();
  t.mock.method(gatewayService, "start", async () => status);
  t.mock.method(gatewayService, "updateConfig", async () => undefined);
  const token = "api-key-save-merge-test";
  const runtime = await startWebManagementServer({ authToken: token, host: "127.0.0.1", port: 0, startGateway: false });
  try {
    const current = (await rpc(runtime.url, token, "getConfig")).value.APIKEYS;
    await updatePersistedApiKeys((keys) => [...keys, { createdAt: "2026-02-01T00:00:00.000Z", id: "elsewhere", key: "elsewhere-token" }]);
    const saved = (await rpc(runtime.url, token, "saveApiKeys", [[...current, { createdAt: "2026-02-02T00:00:00.000Z", id: "mine", key: "mine-token" }], current])).value.config;
    const savedIds = saved.APIKEYS.map((key) => key.id);
    assert.ok(savedIds.includes("elsewhere"));
    assert.ok(savedIds.includes("mine"));

    const refused = await fetch(new URL("/api/llmr/rpc", runtime.url), {
      body: JSON.stringify({ args: [[]], method: "saveApiKeys" }),
      headers: { "content-type": "application/json", "x-llmr-web-auth": token },
      method: "POST"
    });
    assert.equal(refused.status, 500);
    assert.match((await refused.json()).error.message, /Reload the page and save again/);
    const storedIds = (await loadPersistedApiKeys()).map((key) => key.id);
    assert.ok(storedIds.includes("elsewhere"));
    assert.ok(storedIds.includes("mine"));

    await rpc(runtime.url, token, "saveApiKeys", [saved.APIKEYS.filter((key) => key.id !== "elsewhere"), saved.APIKEYS]);
    const afterDelete = (await loadPersistedApiKeys()).map((key) => key.id);
    assert.ok(!afterDelete.includes("elsewhere"));
    assert.ok(afterDelete.includes("mine"));
  } finally {
    await runtime.close();
  }
});

test("the saveApiKeys RPC leaves the agents alone while the gateway is stopped", async (t) => {
  const { loadAppConfig, saveAppConfig } = await import("@llmr/core/config/config.ts");
  const { createDefaultAppConfig } = await import("@llmr/core/config/default-config.ts");
  const { gatewayService } = await import("@llmr/core/gateway/service.ts");
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const codexDir = path.join(process.env.LLMR_INTERNAL_HOME_DIR, ".codex");
  const config = await loadAppConfig();
  const before = structuredClone(config);
  config.Providers = [{ api_base_url: "http://127.0.0.1:9/v1", api_key: "provider-key", id: "provider", models: ["model"], name: "Provider", type: "openai_chat_completions" }];
  config.profile.enabled = true;
  config.profile.profiles = createDefaultAppConfig().profile.profiles;
  config.profile.profiles.find((profile) => profile.id === "default-codex").enabled = true;
  await saveAppConfig(config);
  const status = gatewayService.getStatus();
  assert.notEqual(status.state, "running");
  t.mock.method(gatewayService, "start", async () => status);
  t.mock.method(gatewayService, "updateConfig", async () => undefined);
  const token = "api-key-save-stopped-test";
  const runtime = await startWebManagementServer({ authToken: token, host: "127.0.0.1", port: 0, startGateway: false });
  try {
    const current = (await rpc(runtime.url, token, "getConfig")).value.APIKEYS;
    const saved = (await rpc(runtime.url, token, "saveApiKeys", [[...current, { createdAt: "2026-02-02T00:00:00.000Z", id: "stopped", key: "stopped-token" }], current])).value;
    assert.equal(existsSync(path.join(codexDir, "config.toml")), false);
    assert.equal(saved.statuses.some((item) => item.enabled), false);
  } finally {
    await runtime.close();
    rmSync(codexDir, { force: true, recursive: true });
    await saveAppConfig({ ...(await loadAppConfig()), Providers: before.Providers, profile: before.profile });
  }
});

test("the saveApiKeys RPC applies the agents and returns their statuses while the gateway runs", async (t) => {
  const { loadAppConfig, saveAppConfig } = await import("@llmr/core/config/config.ts");
  const { createDefaultAppConfig } = await import("@llmr/core/config/default-config.ts");
  const { gatewayService } = await import("@llmr/core/gateway/service.ts");
  const { restoreGlobalProfileConfigsOnExit } = await import("@llmr/core/profiles/service.ts");
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const codexDir = path.join(process.env.LLMR_INTERNAL_HOME_DIR, ".codex");
  const config = await loadAppConfig();
  const before = structuredClone(config);
  config.Providers = [{ api_base_url: "http://127.0.0.1:9/v1", api_key: "provider-key", id: "provider", models: ["model"], name: "Provider", type: "openai_chat_completions" }];
  config.profile.enabled = true;
  config.profile.profiles = createDefaultAppConfig().profile.profiles;
  config.profile.profiles.find((profile) => profile.id === "default-codex").enabled = true;
  await saveAppConfig(config);
  const status = gatewayService.getStatus();
  t.mock.method(gatewayService, "getStatus", () => ({ ...status, state: "running" }));
  t.mock.method(gatewayService, "start", async () => status);
  t.mock.method(gatewayService, "updateConfig", async () => undefined);
  const token = "api-key-save-running-test";
  const runtime = await startWebManagementServer({ authToken: token, host: "127.0.0.1", port: 0, startGateway: false });
  try {
    const current = (await rpc(runtime.url, token, "getConfig")).value.APIKEYS;
    const saved = (await rpc(runtime.url, token, "saveApiKeys", [[...current, { createdAt: "2026-02-02T00:00:00.000Z", id: "running", key: "running-token" }], current])).value;
    assert.equal(existsSync(path.join(codexDir, "config.toml")), true);
    assert.equal(saved.statuses.some((item) => item.client === "codex" && item.enabled), true);
  } finally {
    await runtime.close();
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(codexDir, { force: true, recursive: true });
    await saveAppConfig({ ...(await loadAppConfig()), Providers: before.Providers, profile: before.profile });
  }
});

test("the saveConfig RPC tells the person once what switching a profile off did to its file", async (t) => {
  const { loadAppConfig, saveAppConfig } = await import("@llmr/core/config/config.ts");
  const { createDefaultAppConfig } = await import("@llmr/core/config/default-config.ts");
  const { gatewayService } = await import("@llmr/core/gateway/service.ts");
  const { restoreGlobalProfileConfigsOnExit } = await import("@llmr/core/profiles/service.ts");
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const codexDir = path.join(process.env.LLMR_INTERNAL_HOME_DIR, ".codex");
  const config = await loadAppConfig();
  const before = structuredClone(config);
  config.Providers = [{ api_base_url: "http://127.0.0.1:9/v1", api_key: "provider-key", id: "provider", models: ["model"], name: "Provider", type: "openai_chat_completions" }];
  config.profile.enabled = true;
  config.profile.profiles = createDefaultAppConfig().profile.profiles;
  config.profile.profiles.find((profile) => profile.id === "default-codex").enabled = true;
  await saveAppConfig(config);
  const status = gatewayService.getStatus();
  t.mock.method(gatewayService, "getStatus", () => ({ ...status, state: "running" }));
  t.mock.method(gatewayService, "start", async () => ({ ...status, state: "running" }));
  t.mock.method(gatewayService, "updateConfig", async () => undefined);
  const token = "save-config-switch-off-test";
  const runtime = await startWebManagementServer({ authToken: token, host: "127.0.0.1", port: 0, startGateway: false });
  try {
    const on = (await rpc(runtime.url, token, "saveConfig", [(await rpc(runtime.url, token, "getConfig")).value])).value.config;
    assert.equal(existsSync(path.join(codexDir, "config.toml")), true);
    on.profile.profiles.find((profile) => profile.id === "default-codex").enabled = false;
    const saved = (await rpc(runtime.url, token, "saveConfig", [on])).value;
    const codex = saved.statuses.filter((item) => item.client === "codex");
    assert.equal(codex.length, 1, JSON.stringify(codex));
    assert.equal(codex[0].ok, true, codex[0].message);
    assert.equal(codex[0].changed, true, JSON.stringify(codex[0]));
    assert.match(codex[0].message, /Switch it on to undo this/);
  } finally {
    await runtime.close();
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(codexDir, { force: true, recursive: true });
    await saveAppConfig({ ...(await loadAppConfig()), Providers: before.Providers, profile: before.profile });
  }
});

test("the saveConfig RPC asked not to apply leaves the agents alone while the gateway runs", async (t) => {
  const { loadAppConfig, saveAppConfig } = await import("@llmr/core/config/config.ts");
  const { createDefaultAppConfig } = await import("@llmr/core/config/default-config.ts");
  const { gatewayService } = await import("@llmr/core/gateway/service.ts");
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const codexDir = path.join(process.env.LLMR_INTERNAL_HOME_DIR, ".codex");
  const before = structuredClone(await loadAppConfig());
  const status = gatewayService.getStatus();
  t.mock.method(gatewayService, "getStatus", () => ({ ...status, state: "running" }));
  t.mock.method(gatewayService, "start", async () => ({ ...status, state: "running" }));
  t.mock.method(gatewayService, "updateConfig", async () => undefined);
  const token = "save-config-no-apply-test";
  const runtime = await startWebManagementServer({ authToken: token, host: "127.0.0.1", port: 0, startGateway: false });
  try {
    const config = (await rpc(runtime.url, token, "getConfig")).value;
    config.Providers = [{ api_base_url: "http://127.0.0.1:9/v1", api_key: "provider-key", id: "provider", models: ["model"], name: "Provider", type: "openai_chat_completions" }];
    config.profile.enabled = true;
    config.profile.profiles = createDefaultAppConfig().profile.profiles;
    config.profile.profiles.find((profile) => profile.id === "default-codex").enabled = true;
    const saved = (await rpc(runtime.url, token, "saveConfig", [config, { applyProfile: false }])).value;
    assert.equal(existsSync(path.join(codexDir, "config.toml")), false);
    assert.deepEqual(saved.statuses, []);
  } finally {
    await runtime.close();
    rmSync(codexDir, { force: true, recursive: true });
    await saveAppConfig({ ...(await loadAppConfig()), Providers: before.Providers, profile: before.profile });
  }
});

test("the saveApiKeys RPC reports a file it still cannot restore once", { skip: process.platform === "win32" || process.getuid?.() === 0 }, async (t) => {
  const { chmodSync } = await import("node:fs");
  const { loadAppConfig, saveAppConfig } = await import("@llmr/core/config/config.ts");
  const { createDefaultAppConfig } = await import("@llmr/core/config/default-config.ts");
  const { gatewayService } = await import("@llmr/core/gateway/service.ts");
  const { applyProfileConfig, restoreGlobalProfileConfigsOnExit } = await import("@llmr/core/profiles/service.ts");
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const codexDir = path.join(process.env.LLMR_INTERNAL_HOME_DIR, ".codex");
  const config = await loadAppConfig();
  const before = structuredClone(config);
  config.Providers = [{ api_base_url: "http://127.0.0.1:9/v1", api_key: "provider-key", id: "provider", models: ["model"], name: "Provider", type: "openai_chat_completions" }];
  config.profile.enabled = true;
  config.profile.profiles = createDefaultAppConfig().profile.profiles;
  config.profile.profiles.find((profile) => profile.id === "default-codex").enabled = true;
  await applyProfileConfig(await saveAppConfig(config));
  const status = gatewayService.getStatus();
  t.mock.method(gatewayService, "getStatus", () => ({ ...status, state: "running" }));
  t.mock.method(gatewayService, "updateConfig", async () => undefined);
  const token = "api-key-save-blocked-test";
  const runtime = await startWebManagementServer({ authToken: token, host: "127.0.0.1", port: 0, startGateway: false });
  chmodSync(codexDir, 0o500);
  try {
    const off = await loadAppConfig();
    off.profile.profiles.find((profile) => profile.id === "default-codex").enabled = false;
    await saveAppConfig(off);
    const current = (await rpc(runtime.url, token, "getConfig")).value.APIKEYS;
    const saved = (await rpc(runtime.url, token, "saveApiKeys", [[...current, { createdAt: "2026-02-02T00:00:00.000Z", id: "blocked", key: "blocked-token" }], current])).value;
    assert.equal(saved.statuses.filter((item) => item.client === "codex" && !item.ok).length, 1, JSON.stringify(saved.statuses));
  } finally {
    chmodSync(codexDir, 0o700);
    await runtime.close();
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(codexDir, { force: true, recursive: true });
    await saveAppConfig({ ...(await loadAppConfig()), Providers: before.Providers, profile: before.profile });
  }
});
