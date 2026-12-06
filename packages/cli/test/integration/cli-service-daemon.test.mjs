import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { createServer } from "node:net";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { isolateTestHome } from "../../../../build/test-home-env.mjs";

const cliRuntime = path.join(process.cwd(), ".test-dist", "cli", "runtime", "cli.js");
const token = "daemon-test-token-0123456789-0123456789";

test("a background service is started, reused and stopped without printing a supplied token", async (t) => {
  const home = mkdtempSync(path.join(os.tmpdir(), "llmr-cli-daemon-"));
  const env = isolateTestHome(home, {
    ...process.env,
    LLMR_CLI_COMMAND_NAME: "",
    LLMR_MODEL_CATALOG_PATH: path.join(process.cwd(), "packages", "core", "models.json"),
    LLMR_WEB_AUTH_TOKEN: token
  });
  const run = (args) => spawnSync(process.execPath, [cliRuntime, ...args], { encoding: "utf8", env, timeout: 60_000 });
  const stateFile = serviceStateFile(home);
  t.after(() => {
    run(["stop"]);
    try {
      process.kill(JSON.parse(readFileSync(stateFile, "utf8")).pid);
    } catch {
      // Already stopped.
    }
    rmSync(home, { force: true, recursive: true });
  });
  const port = await freePort();

  const started = run(["start", "--port", String(port), "--no-open", "--no-gateway"]);
  assert.equal(started.status, 0, started.stderr);
  assert.ok(!`${started.stdout}${started.stderr}`.includes(token), "start must not print a supplied token");

  const state = JSON.parse(readFileSync(stateFile, "utf8"));
  assert.equal(state.authToken, token);
  assert.equal(state.tokenGenerated, false);
  assert.doesNotMatch(state.url, /[?#]/);
  if (process.platform !== "win32") {
    assert.equal(statSync(stateFile).mode & 0o777, 0o600);
  }

  const reused = run(["ui", "--no-open", "--no-gateway"]);
  assert.equal(reused.status, 0, reused.stderr);
  assert.match(reused.stdout, /already running/, "the saved token must authenticate against the running service");
  assert.ok(!reused.stdout.includes(token), "ui must not print a supplied token");

  const stopped = run(["stop"]);
  assert.equal(stopped.status, 0, stopped.stderr);
  await assert.rejects(fetch(`http://127.0.0.1:${port}/`), "the port is closed after stop");
});

test("--allow-remote reaches the background service", async (t) => {
  const home = mkdtempSync(path.join(os.tmpdir(), "llmr-cli-daemon-"));
  const env = isolateTestHome(home, {
    ...process.env,
    LLMR_CLI_COMMAND_NAME: "",
    LLMR_MODEL_CATALOG_PATH: path.join(process.cwd(), "packages", "core", "models.json"),
    LLMR_WEB_AUTH_TOKEN: token
  });
  delete env.LLMR_WEB_ALLOW_REMOTE;
  const run = (args) => spawnSync(process.execPath, [cliRuntime, ...args], { encoding: "utf8", env, timeout: 60_000 });
  const stateFile = serviceStateFile(home);
  t.after(() => {
    run(["stop"]);
    try {
      process.kill(JSON.parse(readFileSync(stateFile, "utf8")).pid);
    } catch {
      // Already stopped.
    }
    rmSync(home, { force: true, recursive: true });
  });

  const started = run(["start", "--host", "0.0.0.0", "--allow-remote", "--port", String(await freePort()), "--no-open", "--no-gateway"]);
  assert.equal(started.status, 0, started.stderr);
  assert.equal(new URL(JSON.parse(readFileSync(stateFile, "utf8")).url).hostname, "0.0.0.0");
  assert.equal(run(["stop"]).status, 0);
});

test("serve --daemon passes the supervisor API to its child, and a reused service without that API changes nothing", async (t) => {
  const home = mkdtempSync(path.join(os.tmpdir(), "llmr-cli-daemon-"));
  const env = isolateTestHome(home, {
    ...process.env,
    LLMR_APPS_GATEWAY_HTTP_HOSTS: "gateway",
    LLMR_CLI_COMMAND_NAME: "",
    LLMR_MODEL_CATALOG_PATH: path.join(process.cwd(), "packages", "core", "models.json"),
    LLMR_WEB_AUTH_TOKEN: token
  });
  delete env.LLMR_SUPERVISOR_API_HOST;
  delete env.LLMR_SUPERVISOR_API_PORT;
  const run = (args) => spawnSync(process.execPath, [cliRuntime, ...args], { encoding: "utf8", env, timeout: 60_000 });
  const stateFile = serviceStateFile(home);
  t.after(() => {
    run(["stop"]);
    try {
      process.kill(JSON.parse(readFileSync(stateFile, "utf8")).pid);
    } catch {
      // Already stopped.
    }
    rmSync(home, { force: true, recursive: true });
  });
  const refusal = /The running service was started without this supervisor API\. Stop it and start again\./;
  const [webPort, supervisorPort, otherPort] = [await freePort(), await freePort(), await freePort()];

  assert.equal(run(["serve", "--daemon", "--port", String(webPort), "--no-open", "--no-gateway"]).status, 0);
  const without = readFileSync(stateFile, "utf8");
  const refused = run(["serve", "--daemon", "--supervisor-api-port", String(supervisorPort), "--no-open", "--no-gateway"]);
  assert.equal(refused.status, 1, refused.stderr);
  assert.match(refused.stderr, refusal);
  assert.equal(readFileSync(stateFile, "utf8"), without);
  await assert.rejects(fetch(`http://127.0.0.1:${supervisorPort}/apps-gateway/supervisor/v1/poll`, { body: "{}", method: "POST" }));
  assert.equal(run(["stop"]).status, 0);

  const started = run(["serve", "--daemon", "--port", String(webPort), "--supervisor-api-port", String(supervisorPort), "--supervisor-api-host", "127.0.0.1", "--no-open", "--no-gateway"]);
  assert.equal(started.status, 0, started.stderr);
  assert.match(started.stdout, new RegExp(`LLMR service started at .*\\nThe supervisor API is running at http://127\\.0\\.0\\.1:${supervisorPort}/\\n`));
  assert.equal(started.stderr.split("\n").filter((line) => line.startsWith("Warning: LLMR_APPS_GATEWAY_HTTP_HOSTS accepts gateway in plain http")).length, 1, started.stderr);
  assert.deepEqual(JSON.parse(readFileSync(stateFile, "utf8")).supervisorApi, { host: "127.0.0.1", port: supervisorPort });
  const unauthorized = await fetch(`http://127.0.0.1:${supervisorPort}/apps-gateway/supervisor/v1/poll`, { body: "{}", method: "POST" });
  assert.equal(unauthorized.status, 401);
  const reused = run(["serve", "--daemon", "--supervisor-api-port", String(supervisorPort), "--no-open", "--no-gateway"]);
  assert.equal(reused.status, 0, reused.stderr);
  assert.match(reused.stdout, /already running/);
  const elsewhere = run(["serve", "--daemon", "--supervisor-api-port", String(otherPort), "--no-open", "--no-gateway"]);
  assert.equal(elsewhere.status, 1, elsewhere.stderr);
  assert.match(elsewhere.stderr, refusal);
  const otherHost = run(["serve", "--daemon", "--supervisor-api-port", String(supervisorPort), "--supervisor-api-host", "0.0.0.0", "--no-open", "--no-gateway"]);
  assert.equal(otherHost.status, 1, otherHost.stderr);
  assert.match(otherHost.stderr, refusal);
});

test("serve --daemon refuses a supervisor API that cannot listen, and a bad LLMR_SUPERVISOR_API_PORT, before it starts a child", async (t) => {
  const home = mkdtempSync(path.join(os.tmpdir(), "llmr-cli-daemon-"));
  const env = isolateTestHome(home, {
    ...process.env,
    LLMR_CLI_COMMAND_NAME: "",
    LLMR_MODEL_CATALOG_PATH: path.join(process.cwd(), "packages", "core", "models.json"),
    LLMR_WEB_AUTH_TOKEN: token
  });
  delete env.LLMR_SUPERVISOR_API_HOST;
  delete env.LLMR_SUPERVISOR_API_PORT;
  const run = (args, extra = {}) => spawnSync(process.execPath, [cliRuntime, ...args], { encoding: "utf8", env: { ...env, ...extra }, timeout: 60_000 });
  const stateFile = serviceStateFile(home);
  const holder = createServer();
  t.after(() => {
    holder.close();
    run(["stop"]);
    try {
      process.kill(JSON.parse(readFileSync(stateFile, "utf8")).pid);
    } catch {
      // Already stopped.
    }
    rmSync(home, { force: true, recursive: true });
  });
  await new Promise((resolve) => holder.listen(0, "127.0.0.1", resolve));
  const held = holder.address().port;

  const started = Date.now();
  const refused = run(["serve", "--daemon", "--port", String(await freePort()), "--supervisor-api-port", String(held), "--no-open", "--no-gateway"]);
  assert.equal(refused.status, 1, refused.stderr);
  assert.match(refused.stderr, new RegExp(`The supervisor API could not listen on 127\\.0\\.0\\.1 port ${held}`));
  assert.ok(Date.now() - started < 10_000, `refused after ${Date.now() - started} ms`);
  assert.throws(() => readFileSync(stateFile, "utf8"), { code: "ENOENT" });

  const badEnv = run(["serve", "--daemon", "--port", String(await freePort()), "--no-open", "--no-gateway"], { LLMR_SUPERVISOR_API_PORT: "x" });
  assert.equal(badEnv.status, 1, badEnv.stderr);
  assert.match(badEnv.stderr, /LLMR_SUPERVISOR_API_PORT must be a port from 1 to 65535, not x\./);
  assert.throws(() => readFileSync(stateFile, "utf8"), { code: "ENOENT" });
});

test("serve --daemon takes a supervisor API host in brackets, and a reuse spelled the same way is the same API", async (t) => {
  const home = mkdtempSync(path.join(os.tmpdir(), "llmr-cli-daemon-"));
  const env = isolateTestHome(home, {
    ...process.env,
    LLMR_CLI_COMMAND_NAME: "",
    LLMR_MODEL_CATALOG_PATH: path.join(process.cwd(), "packages", "core", "models.json"),
    LLMR_WEB_AUTH_TOKEN: token
  });
  delete env.LLMR_SUPERVISOR_API_HOST;
  delete env.LLMR_SUPERVISOR_API_PORT;
  const run = (args) => spawnSync(process.execPath, [cliRuntime, ...args], { encoding: "utf8", env, timeout: 60_000 });
  const stateFile = serviceStateFile(home);
  t.after(() => {
    run(["stop"]);
    try {
      process.kill(JSON.parse(readFileSync(stateFile, "utf8")).pid);
    } catch {
      // Already stopped.
    }
    rmSync(home, { force: true, recursive: true });
  });
  const supervisorPort = await freePort();
  const flags = ["--supervisor-api-port", String(supervisorPort), "--supervisor-api-host", "[::1]", "--no-open", "--no-gateway"];
  const started = run(["serve", "--daemon", "--port", String(await freePort()), ...flags]);
  assert.equal(started.status, 0, started.stderr);
  assert.deepEqual(JSON.parse(readFileSync(stateFile, "utf8")).supervisorApi, { host: "::1", port: supervisorPort });
  assert.equal((await fetch(`http://[::1]:${supervisorPort}/apps-gateway/supervisor/v1/poll`, { body: "{}", method: "POST" })).status, 401);
  const reused = run(["serve", "--daemon", ...flags]);
  assert.equal(reused.status, 0, reused.stderr);
  assert.match(reused.stdout, /already running/);
});

// On Windows the config folder is under the app data folder, not a dot folder in the home.
function serviceStateFile(home) {
  return process.platform === "win32"
    ? path.join(home, "app-data", "llm-router", "service.json")
    : path.join(home, ".llm-router", "service.json");
}

test("serve in the foreground prints the supervisor API's start line after its own", async (t) => {
  const home = mkdtempSync(path.join(os.tmpdir(), "llmr-cli-daemon-"));
  const env = isolateTestHome(home, {
    ...process.env,
    LLMR_CLI_COMMAND_NAME: "",
    LLMR_MODEL_CATALOG_PATH: path.join(process.cwd(), "packages", "core", "models.json"),
    LLMR_WEB_AUTH_TOKEN: token
  });
  delete env.LLMR_SUPERVISOR_API_HOST;
  delete env.LLMR_SUPERVISOR_API_PORT;
  const supervisorPort = await freePort();
  const child = spawn(process.execPath, [cliRuntime, "serve", "--port", String(await freePort()), "--supervisor-api-port", String(supervisorPort), "--no-open", "--no-gateway"], { env });
  const exited = new Promise((resolve) => child.once("exit", resolve));
  t.after(async () => {
    child.kill("SIGTERM");
    await exited;
    rmSync(home, { force: true, recursive: true });
  });
  let stdout = "";
  await new Promise((resolve, reject) => {
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
      if (stdout.includes("LLMR web management is running at ")) resolve();
    });
    void exited.then(() => reject(new Error(`serve exited before its start line: ${stdout}`)));
  });
  // The supervisor API's line is written right after, so a second is ample for it to arrive.
  await new Promise((resolve) => setTimeout(resolve, 1000));
  assert.match(stdout, new RegExp(`LLMR web management is running at .*\\nThe supervisor API is running at http://127\\.0\\.0\\.1:${supervisorPort}/\\n`));
});

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}
