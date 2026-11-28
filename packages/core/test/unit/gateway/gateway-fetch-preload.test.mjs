import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import http2 from "node:http2";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import vm from "node:vm";
import forge from "node-forge";
import { gatewayFetchPreloadScriptForTest, resolveUndiciProxyAgentModule, writeGatewayFetchPreloadFile } from "@llmr/core/gateway/core-runtime/supervisor.ts";

test("gateway fetch preload file is stored with private permissions", { skip: process.platform === "win32" }, () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-gateway-preload-permissions-"));
  const configDir = path.join(root, ".llm-router");
  const preloadFile = path.join(configDir, "gateway-proxy-preload.cjs");

  try {
    mkdirSync(configDir, { mode: 0o755 });
    writeFileSync(preloadFile, "stale preload\n", { encoding: "utf8", mode: 0o644 });
    chmodSync(configDir, 0o755);
    chmodSync(preloadFile, 0o644);

    const file = writeGatewayFetchPreloadFile(configDir);

    assert.equal(file, preloadFile);
    assert.equal(statSync(configDir).mode & 0o777, 0o700);
    assert.equal(statSync(preloadFile).mode & 0o777, 0o600);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

test("gateway fetch preload applies API_TIMEOUT_MS to direct upstream fetches", async () => {
  const harness = executePreload({
    LLMR_UNDICI_MODULE: "mock-undici",
    LLMR_UPSTREAM_TIMEOUT_MS: "600000"
  });

  assert.equal(harness.agentOptions.length, 1);
  assert.equal(harness.agentOptions[0].headersTimeout, 600000);
  assert.equal(harness.agentOptions[0].bodyTimeout, 600000);
  assert.equal(harness.agentOptions[0].allowH2, false);
  assert.equal(harness.proxyAgentOptions.length, 0);

  await harness.context.fetch("https://api.example.test/v1/chat/completions", { method: "POST" });

  assert.equal(harness.fetchCalls.length, 0);
  assert.equal(harness.bundledFetchCalls.length, 1);
  assert.equal(harness.bundledFetchCalls[0].init.dispatcher.kind, "direct");
});

test("gateway fetch preload combines proxy routing with timeout dispatcher options", async () => {
  const harness = executePreload({
    LLMR_UNDICI_MODULE: "mock-undici",
    CCR_UPSTREAM_PROXY_URL: "http://127.0.0.1:8888",
    LLMR_UPSTREAM_TIMEOUT_MS: "600000",
    NO_PROXY: "api.internal.test,.bypass.test"
  });

  assert.equal(harness.agentOptions.length, 1);
  assert.equal(harness.proxyAgentOptions.length, 1);
  assert.equal(harness.proxyAgentOptions[0].uri, "http://127.0.0.1:8888");
  assert.equal(harness.proxyAgentOptions[0].headersTimeout, 600000);
  assert.equal(harness.proxyAgentOptions[0].bodyTimeout, 600000);
  assert.equal(harness.proxyAgentOptions[0].allowH2, false);

  await harness.context.fetch("https://api.external.test/v1/messages", {});
  await harness.context.fetch("https://api.internal.test/v1/messages", {});
  await harness.context.fetch("http://127.0.0.1:3456/health", {});
  await harness.context.fetch("https://service.bypass.test/v1/messages", {});

  assert.equal(harness.fetchCalls.length, 0);
  assert.equal(harness.bundledFetchCalls.length, 4);
  assert.equal(harness.bundledFetchCalls[0].init.dispatcher.kind, "proxy");
  assert.equal(harness.bundledFetchCalls[1].init.dispatcher.kind, "direct");
  assert.equal(harness.bundledFetchCalls[2].init.dispatcher.kind, "direct");
  assert.equal(harness.bundledFetchCalls[3].init.dispatcher.kind, "direct");
});

test("gateway fetch preload keeps a proxy without a timeout on HTTP/1.1", () => {
  const harness = executePreload({
    LLMR_UNDICI_MODULE: "mock-undici",
    CCR_UPSTREAM_PROXY_URL: "http://127.0.0.1:8888"
  });

  assert.equal(harness.agentOptions.length, 1);
  assert.equal(harness.agentOptions[0].allowH2, false);
  assert.equal(harness.proxyAgentOptions[0].allowH2, false);
});

test("gateway fetch preload preserves explicit fetch dispatchers", async () => {
  const harness = executePreload({
    LLMR_UNDICI_MODULE: "mock-undici",
    LLMR_UPSTREAM_TIMEOUT_MS: "600000"
  });
  const dispatcher = { kind: "caller" };

  await harness.context.fetch("https://api.example.test/v1/messages", { dispatcher });

  assert.equal(harness.fetchCalls.length, 1);
  assert.equal(harness.fetchCalls[0].init.dispatcher, dispatcher);
  assert.equal(harness.bundledFetchCalls.length, 0);
});

test("gateway fetch preload keeps a direct fetch on HTTP/1.1 with no proxy and no timeout", async (t) => {
  const wire = await startPreloadWire(t);
  const undiciModules = [
    resolveUndiciProxyAgentModule(),
    createRequire(path.join(process.cwd(), "packages", "core", "package.json")).resolve("undici")
  ];

  for (const undiciModule of undiciModules) {
    const { stdout } = await wire.fetchInChild({ LLMR_UNDICI_MODULE: undiciModule });
    assert.deepEqual(JSON.parse(stdout), { userAgent: "undici", version: "1.1" }, undiciModule);
  }
});

test("gateway fetch preload leaves fetch alone and says so when its module does not load", async (t) => {
  const wire = await startPreloadWire(t);
  const missing = path.join(wire.dir, "no-such-undici.js");
  const moduleWithoutFetch = path.join(wire.dir, "no-fetch.cjs");
  writeFileSync(moduleWithoutFetch, "module.exports = { Agent: class {}, ProxyAgent: class {} };");

  for (const undiciModule of [missing, moduleWithoutFetch]) {
    const { stderr, stdout } = await wire.fetchInChild({ LLMR_UNDICI_MODULE: undiciModule });
    assert.equal(JSON.parse(stdout).userAgent, "node", undiciModule);
    assert.match(stderr, /llmr fetch preload: .*; using the built-in fetch/, undiciModule);
  }
});

test("gateway fetch preload stops the child when its module does not load and a proxy is set", async (t) => {
  const wire = await startPreloadWire(t);
  await assert.rejects(
    wire.fetchInChild({ CCR_UPSTREAM_PROXY_URL: "http://127.0.0.1:9", LLMR_UNDICI_MODULE: path.join(wire.dir, "no-such-undici.js") }),
    (error) => error.code === 1 && /Cannot find module/.test(error.stderr)
  );
});

async function startPreloadWire(t) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "llmr-gateway-preload-wire-"));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  const preload = writeGatewayFetchPreloadFile(dir);
  const server = http2.createSecureServer({ allowHTTP1: true, ...selfSignedCertificate() }, (req, res) => {
    res.end(JSON.stringify({ userAgent: req.headers["user-agent"], version: req.httpVersion }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const url = `https://127.0.0.1:${server.address().port}/`;
  const env = { ...process.env, NODE_TLS_REJECT_UNAUTHORIZED: "0" };
  for (const name of ["CCR_UPSTREAM_PROXY_URL", "LLMR_UPSTREAM_TIMEOUT_MS", "HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "http_proxy", "https_proxy", "all_proxy"]) delete env[name];
  return {
    dir,
    fetchInChild: (extraEnv) => promisify(execFile)(process.execPath, [
      "--require", preload,
      "-e", "fetch(process.argv[1]).then((r) => r.text()).then((body) => process.stdout.write(body));",
      url
    ], { env: { ...env, ...extraEnv }, timeout: 30_000 })
  };
}

function selfSignedCertificate() {
  const keys = forge.pki.rsa.generateKeyPair(2048);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = "01";
  cert.validity.notBefore = new Date(Date.now() - 60_000);
  cert.validity.notAfter = new Date(Date.now() + 3_600_000);
  cert.setSubject([{ name: "commonName", value: "127.0.0.1" }]);
  cert.setIssuer([{ name: "commonName", value: "127.0.0.1" }]);
  cert.setExtensions([{ altNames: [{ ip: "127.0.0.1", type: 7 }], name: "subjectAltName" }]);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  return { cert: forge.pki.certificateToPem(cert), key: forge.pki.privateKeyToPem(keys.privateKey) };
}

function executePreload(env) {
  const agentOptions = [];
  const proxyAgentOptions = [];
  const fetchCalls = [];
  const bundledFetchCalls = [];

  class Agent {
    constructor(options) {
      this.kind = "direct";
      this.options = options;
      agentOptions.push(options);
    }
  }

  class ProxyAgent {
    constructor(options) {
      this.kind = "proxy";
      this.options = options;
      proxyAgentOptions.push(options);
    }
  }

  const context = {
    URL,
    fetch: async (input, init) => {
      fetchCalls.push({ init, input });
      return { ok: true };
    },
    process: { env },
    require: (moduleName) => {
      assert.equal(moduleName, "mock-undici");
      return {
        Agent,
        ProxyAgent,
        fetch: async (input, init) => {
          bundledFetchCalls.push({ init, input });
          return { ok: true };
        }
      };
    }
  };
  vm.createContext(context);
  vm.runInContext(gatewayFetchPreloadScriptForTest(), context);

  return {
    agentOptions,
    bundledFetchCalls,
    context,
    fetchCalls,
    proxyAgentOptions
  };
}
