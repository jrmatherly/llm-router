import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { appendFileSync, chmodSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { appsGatewayStateDir } from "@llmr/core/config/config.ts";
import { renderAppsGatewayConfig } from "@llmr/core/agents/claude-apps-gateway/supervisor/document.ts";
import {
  appsGatewayEnv,
  findAppsGatewayBinary,
  readAppsGatewayLogTail,
  spawnAppsGateway,
  trimAppsGatewayLog
} from "@llmr/core/agents/claude-apps-gateway/supervisor/gateway-process.ts";
import { writeFakeAppsGateway } from "../../support/fake-apps-gateway.mjs";
import { reserveLoopbackPort } from "../../support/loopback-listener.mjs";
import { testTempRoot } from "../../support/test-temp-dir.mjs";

const skip = process.platform === "win32";

function ownedGateway(overrides = {}) {
  const id = randomUUID();
  return { activeVersion: 1, id, mode: "owned", name: "Test", stateDir: appsGatewayStateDir(id), url: "http://127.0.0.1:1", ...overrides };
}

function tempDir() {
  return path.join(testTempRoot, `apps-gateway-process-${randomUUID()}`);
}

function killGroupAfter(t, child) {
  t.after(() => {
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {}
  });
}

async function waitForReady(port) {
  for (let i = 0; i < 250; i += 1) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/readyz`)).status === 200) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`the fake gateway on ${port} never became ready`);
}

async function startFake(t) {
  const gateway = ownedGateway();
  const port = await reserveLoopbackPort();
  const { yaml } = renderAppsGatewayConfig({
    adminGroups: ["admins"],
    listen: { host: "127.0.0.1", port },
    oidc: { clientId: "llmr", clientSecretRef: "ref-oidc", issuer: "https://idp.example.com" },
    session: { jwtSecretRef: "ref-jwt" },
    store: { postgresUrlRef: "ref-pg" },
    upstream: { apiKeyRef: "ref-key", kind: "anthropic" }
  }, {});
  const configFile = path.join(gateway.stateDir, "gateway.yaml");
  mkdirSync(gateway.stateDir, { recursive: true });
  writeFileSync(configFile, yaml);
  const binary = writeFakeAppsGateway(tempDir());
  const child = spawnAppsGateway(binary, gateway, appsGatewayEnv(gateway, {}, process.env, { loopback: false }), configFile);
  killGroupAfter(t, child);
  await waitForReady(port);
  return { child, gateway, port };
}

function logLines(stateDir) {
  return readFileSync(path.join(stateDir, "gateway.log"), "utf8").split("\n").filter(Boolean);
}

test("the environment holds only the allow list, and HOME and CLAUDE_CONFIG_DIR are inside stateDir", () => {
  const gateway = ownedGateway();
  const base = {
    ANTHROPIC_API_KEY: "sk-real",
    CLAUDE_CONFIG_DIR: "/Users/someone/.claude",
    HOME: "/Users/someone",
    HTTPS_PROXY: "http://proxy:3128",
    LLMR_WEB_AUTH_TOKEN: "token",
    NO_PROXY: "localhost",
    PATH: "/usr/bin:/bin",
    SOMETHING_UNKNOWN: "x"
  };
  const secrets = { APPS_GATEWAY_JWT_SECRET: "jwt-value" };

  assert.deepEqual(appsGatewayEnv(gateway, secrets, base, { loopback: false }), {
    APPS_GATEWAY_JWT_SECRET: "jwt-value",
    CLAUDE_CONFIG_DIR: path.join(gateway.stateDir, "claude"),
    CLAUDE_GATEWAY_LOG_FORMAT: "json",
    HOME: path.join(gateway.stateDir, "home"),
    HTTPS_PROXY: "http://proxy:3128",
    NO_PROXY: "localhost",
    PATH: "/usr/bin:/bin"
  });

  const env = appsGatewayEnv(gateway, { HOME: "/Users/someone" }, {}, { drainMs: 1000, loopback: true });
  assert.equal(env.HOME, path.join(gateway.stateDir, "home"));
  assert.equal(env.CLAUDE_GATEWAY_ALLOW_LOOPBACK, "1");
  assert.equal(env.CLAUDE_GATEWAY_DRAIN_TIMEOUT_MS, "1000");
  assert.equal("PATH" in env, false);
});

test("the binary is binaryPath when executable, else a claude on PATH, else one in ~/.local/bin", { skip }, () => {
  const onPath = tempDir();
  const home = tempDir();
  const pathClaude = writeFakeAppsGateway(onPath);
  const notExecutable = path.join(tempDir(), "claude");
  mkdirSync(path.dirname(notExecutable), { recursive: true });
  writeFileSync(notExecutable, "");
  chmodSync(notExecutable, 0o644);
  const gateway = ownedGateway();

  assert.equal(findAppsGatewayBinary(gateway, { HOME: home, PATH: [path.dirname(notExecutable), onPath].join(path.delimiter) }), pathClaude);
  assert.equal(findAppsGatewayBinary(gateway, { HOME: home, PATH: path.dirname(notExecutable) }), undefined);

  const localClaude = writeFakeAppsGateway(path.join(home, ".local", "bin"));
  assert.equal(findAppsGatewayBinary(gateway, { HOME: home, PATH: "" }), localClaude);

  const pinned = writeFakeAppsGateway(tempDir(), "claude-pinned");
  assert.equal(findAppsGatewayBinary(ownedGateway({ binaryPath: pinned }), { HOME: home, PATH: onPath }), pinned);
  assert.equal(findAppsGatewayBinary(ownedGateway({ binaryPath: notExecutable }), { HOME: home, PATH: onPath }), pathClaude);
});

test("the fake gateway started by spawnAppsGateway leads its own group and writes to gateway.log", { skip }, async (t) => {
  const { child, gateway } = await startFake(t);

  assert.doesNotThrow(() => process.kill(-child.pid, 0));
  assert.ok(logLines(gateway.stateDir).some((line) => JSON.parse(line).msg === "listening"));
  assert.equal(statSync(path.join(gateway.stateDir, "gateway.log")).mode & 0o777, 0o600);
  for (const dir of [gateway.stateDir, path.join(gateway.stateDir, "home"), path.join(gateway.stateDir, "claude")]) {
    assert.equal(statSync(dir).mode & 0o777, 0o700, dir);
  }
});

test("a log over the cap is cut to about its last half at a line start, and the gateway's next line lands after it", { skip }, async (t) => {
  const { gateway, port } = await startFake(t);
  const log = path.join(gateway.stateDir, "gateway.log");
  for (let i = 0; i < 200; i += 1) {
    appendFileSync(log, `${JSON.stringify({ filler: i, msg: "x".repeat(i % 37) })}\n`);
  }
  const cap = 4096;
  assert.ok(statSync(log).size > cap);

  trimAppsGatewayLog(gateway.stateDir, cap);
  const size = statSync(log).size;
  assert.ok(size <= cap / 2 && size > cap / 2 - 200, `size ${size}`);
  const kept = logLines(gateway.stateDir);
  for (const line of kept) JSON.parse(line);

  await fetch(`http://127.0.0.1:${port}/healthz`);
  const text = readFileSync(log, "utf8");
  assert.ok(!text.includes("\0"));
  assert.equal(text.slice(0, size), `${kept.join("\n")}\n`);
  assert.deepEqual(JSON.parse(text.slice(size).trim()), { msg: "request", path: "/healthz" });

  trimAppsGatewayLog(gateway.stateDir, cap);
  assert.equal(readFileSync(log, "utf8"), text);
});

test("the tail hides each secret value and the password of a secret that is a URL", () => {
  const stateDir = tempDir();
  mkdirSync(stateDir, { recursive: true });
  writeFileSync(path.join(stateDir, "gateway.log"), [
    "first line",
    "jwt is jwt-secret-value",
    "db postgres://gw:p%40ss@db.local/gw and p@ss",
    "password=p%40ss",
    "a line with nothing",
    ""
  ].join("\n"));
  const secrets = ["jwt-secret-value", "postgres://gw:p%40ss@db.local/gw", ""];

  assert.deepEqual(readAppsGatewayLogTail(stateDir, 4, secrets), [
    "jwt is [hidden]",
    "db [hidden] and [hidden]",
    "password=[hidden]",
    "a line with nothing"
  ]);
  assert.deepEqual(readAppsGatewayLogTail(tempDir(), 3, secrets), []);
});

test("the tail hides a secret the gateway wrote JSON-escaped, and a secret that holds another is hidden whole", () => {
  const stateDir = tempDir();
  mkdirSync(stateDir, { recursive: true });
  const escaped = 'pa"ss\\word';
  writeFileSync(path.join(stateDir, "gateway.log"), [
    JSON.stringify({ msg: `password ${escaped}` }),
    "x outer-inner-outer",
    ""
  ].join("\n"));

  assert.deepEqual(readAppsGatewayLogTail(stateDir, 2, [escaped, "inner", "outer-inner-outer"]), [
    '{"msg":"password [hidden]"}',
    "x [hidden]"
  ]);
});

test("the tail hides a secret the gateway wrote URL-encoded, with %20 or + for a space", () => {
  const stateDir = tempDir();
  mkdirSync(stateDir, { recursive: true });
  const secret = "a b/c&d";
  writeFileSync(path.join(stateDir, "gateway.log"), [
    "query key=a%20b%2Fc%26d",
    "form key=a+b%2Fc%26d",
    ""
  ].join("\n"));

  assert.deepEqual(readAppsGatewayLogTail(stateDir, 2, [secret]), [
    "query key=[hidden]",
    "form key=[hidden]"
  ]);
});

test("a log whose kept half holds no line start keeps that half rather than emptying the file", () => {
  const stateDir = tempDir();
  mkdirSync(stateDir, { recursive: true });
  const log = path.join(stateDir, "gateway.log");
  const cap = 4096;
  writeFileSync(log, `a\n${"x".repeat(cap + 100)}\n`);

  trimAppsGatewayLog(stateDir, cap);

  const size = statSync(log).size;
  assert.ok(size > 0 && size <= cap, `size ${size}`);
});
