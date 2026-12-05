import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { isolateTestHome } from "../../../../build/test-home-env.mjs";

const cliRuntime = path.join(process.cwd(), ".test-dist", "cli", "runtime", "cli.js");
const rootPackageVersion = JSON.parse(readFileSync(path.join(process.cwd(), "package.json"), "utf8")).version;

test("built CLI exposes package-owned help", () => {
  const result = runCli(["--help"]);

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Usage:/);
  assert.match(result.stdout, /llmr serve/);
  assert.match(result.stdout, /llmr <profile-name-or-id>/);
});

test("built CLI rejects invalid ports before starting services", () => {
  const result = runCli(["serve", "--port", "invalid", "--no-open", "--no-gateway"]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /Invalid port: invalid/);
});

test("every service command exposes its package-owned command help", () => {
  for (const [command, usage] of [
    ["start", /llmr start/],
    ["ui", /llmr ui/],
    ["serve", /llmr serve/],
    ["stop", /llmr stop/]
  ]) {
    const result = runCli([command, "--help"]);
    assert.equal(result.status, 0, `${command}: ${result.stderr}`);
    assert.match(result.stdout, usage, command);
    if (command !== "stop") {
      assert.match(result.stdout, /--allow-remote/, command);
    }
  }
});

test("serve's help names the supervisor API's flags and their environment variables", () => {
  const result = runCli(["serve", "--help"]);
  assert.equal(result.status, 0, result.stderr);
  for (const name of ["--supervisor-api-port <port>", "--supervisor-api-host <host>", "LLMR_SUPERVISOR_API_PORT", "LLMR_SUPERVISOR_API_HOST"]) {
    assert.ok(result.stdout.includes(name), name);
  }
});

test("built CLI accepts --daemon on service commands", () => {
  for (const args of [
    ["start", "--daemon", "--help"],
    ["ui", "--daemon", "--help"],
    ["serve", "--daemon", "--help"]
  ]) {
    const result = runCli(args);
    assert.equal(result.status, 0, `${args.join(" ")}: ${result.stderr}`);
    assert.match(result.stdout, /--daemon/, args.join(" "));
  }
});

test("built CLI rejects missing, out-of-range, and unknown service options", () => {
  const cases = [
    [["serve", "--host"], /--host requires a value/],
    [["serve", "--host="], /--host requires a value/],
    [["serve", "--port", "0"], /Invalid port: 0/],
    [["serve", "--port=65536"], /Invalid port: 65536/],
    [["serve", "--supervisor-api-port", "0"], /--supervisor-api-port/],
    [["serve", "--supervisor-api-port", "port"], /--supervisor-api-port/],
    [["serve", "--supervisor-api-port=65536"], /--supervisor-api-port/],
    [["serve", "--supervisor-api-port"], /--supervisor-api-port requires a value/],
    [["serve", "--supervisor-api-host"], /--supervisor-api-host requires a value/],
    [["ui", "--unknown"], /Unknown web option: --unknown/],
    [["stop", "--force"], /Unknown stop option: --force/]
  ];

  for (const [args, error] of cases) {
    const result = runCli(args);
    assert.equal(result.status, 1, `${args.join(" ")}: ${result.stderr}`);
    assert.match(result.stderr, error, args.join(" "));
  }
});

test("built CLI requires a profile reference when no command is supplied", () => {
  const result = runCli([]);

  assert.equal(result.status, 2, result.stderr);
  assert.match(`${result.stdout}${result.stderr}`, /llmr <profile-name-or-id>/);
});

test("--version prints the release version and touches no config", () => {
  const home = mkdtempSync(path.join(os.tmpdir(), "llmr-cli-version-"));
  try {
    for (const flag of ["--version", "-v"]) {
      const result = runCli([flag], { env: isolateTestHome(home, {}) });
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stdout.trim(), `llmr ${rootPackageVersion}`);
    }
    assert.deepEqual(readdirSync(home), []);
  } finally {
    rmSync(home, { force: true, recursive: true });
  }
});

for (const [name, args, error] of [
  ["an unknown profile", ["no-such-profile"], /not found/i],
  ["agent arguments for a Claude App profile", ["Claude Code", "app", "--", "--model", "x"], /Claude App profiles do not support agent arguments/]
]) {
  test(`${name} fails before any agent config is written`, () => {
    const home = mkdtempSync(path.join(os.tmpdir(), "llmr-cli-bad-args-"));
    try {
      mkdirSync(path.join(home, ".llm-router"), { recursive: true });
      writeFileSync(path.join(home, ".llm-router", "config.json"), `${JSON.stringify({
        Providers: [{
          api_base_url: "https://example.test/v1",
          api_key: "provider-key",
          models: ["model"],
          name: "Provider"
        }],
        profile: {
          profiles: [{
            agent: "claude-code",
            enabled: true,
            id: "default-claude-code",
            model: "Provider/model",
            name: "Claude Code",
            scope: "global",
            smallFastModel: "",
            surface: "auto"
          }]
        }
      }, null, 2)}\n`);

      const result = runCli(args, { env: isolateTestHome(home, {}) });

      assert.equal(result.status, 1, result.stderr);
      assert.match(result.stderr, error);
      for (const dir of [".claude", ".codex"]) {
        assert.equal(existsSync(path.join(home, dir)), false, dir);
      }
    } finally {
      rmSync(home, { force: true, recursive: true });
    }
  });
}

function runCli(args, { env = {}, timeout } = {}) {
  return spawnSync(process.execPath, [cliRuntime, ...args], {
    encoding: "utf8",
    env: {
      ...process.env,
      LLMR_CLI_COMMAND_NAME: "",
      // A local catalog keeps the CLI from downloading one at start.
      LLMR_MODEL_CATALOG_PATH: path.join(process.cwd(), "packages", "core", "models.json"),
      ...env
    },
    timeout
  });
}

test("a non-loopback host without --allow-remote exits at once and names the flag", () => {
  for (const command of ["serve", "start"]) {
    const result = runCli([command, "--host", "0.0.0.0", "--no-open", "--no-gateway"], { timeout: 20_000 });
    assert.equal(result.status, 1, command);
    assert.match(result.stderr, /--allow-remote/, command);
  }
});

test("apps-gateway-supervisor is a command, not a profile: its help names its options, and the main help names it", () => {
  const result = runCli(["apps-gateway-supervisor", "--help"]);
  assert.equal(result.status, 0, result.stderr);
  for (const name of ["llmr apps-gateway-supervisor", "--llmr-url <url>", "--state-dir <dir>", "--claude <path>", "--allow-http", "--token-file <path>", "LLMR_SUPERVISOR_TOKEN", "LLMR_SUPERVISOR_TOKEN_FILE", "LLMR_SUPERVISOR_URL", "LLMR_SUPERVISOR_STATE_DIR", "LLMR_SUPERVISOR_CLAUDE", "LLMR_SUPERVISOR_ALLOW_HTTP"]) {
    assert.ok(result.stdout.includes(name), name);
  }
  assert.doesNotMatch(`${result.stdout}${result.stderr}`, /not found/i);
  assert.match(runCli(["--help"]).stdout, /llmr apps-gateway-supervisor .*\[--token-file <path>\]/);
});

test("apps-gateway-supervisor passes on its supervisor's exit code", () => {
  const home = mkdtempSync(path.join(os.tmpdir(), "llmr-cli-supervisor-"));
  try {
    const missing = runCli(["apps-gateway-supervisor", "--llmr-url", "http://127.0.0.1:9", "--state-dir", path.join(home, "state")], { env: isolateTestHome(home, {}) });
    assert.equal(missing.status, 2, missing.stderr);
    assert.match(missing.stderr, /LLMR_SUPERVISOR_TOKEN/);
  } finally {
    rmSync(home, { force: true, recursive: true });
  }
});

test("apps-gateway-supervisor passes on a SIGTERM", { skip: process.platform === "win32" && "the supervisor runs on Linux and macOS, and a signal on Windows ends a process at once" }, async () => {
  const home = mkdtempSync(path.join(os.tmpdir(), "llmr-cli-supervisor-"));
  let child;
  try {
    child = spawn(process.execPath, [cliRuntime, "apps-gateway-supervisor", "--llmr-url", "http://127.0.0.1:9", "--state-dir", path.join(home, "state")], {
      env: { ...process.env, ...isolateTestHome(home, {}), LLMR_MODEL_CATALOG_PATH: path.join(process.cwd(), "packages", "core", "models.json"), LLMR_SUPERVISOR_TOKEN: "llmr-sup-cli-test" },
      stdio: ["ignore", "pipe", "pipe"]
    });
    const exited = new Promise((resolve) => child.once("exit", (code, signal) => resolve({ code, signal })));
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    const deadline = Date.now() + 20_000;
    while (!stderr.includes("cannot be reached") && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 25));
    assert.match(stderr, /cannot be reached/);
    child.kill("SIGTERM");
    assert.deepEqual(await exited, { code: 0, signal: null }, stderr);
  } finally {
    child?.kill("SIGKILL");
    rmSync(home, { force: true, recursive: true });
  }
});

// [pid, ppid, state] of each process, from /proc where there is one (a slim Linux image has no ps), else from ps.
function processes() {
  if (!existsSync("/proc/self/stat")) {
    return execFileSync("ps", ["-axo", "pid=,ppid=,stat="], { encoding: "utf8" }).trim().split("\n").map((line) => line.trim().split(/\s+/)).map(([pid, ppid, state]) => [Number(pid), Number(ppid), state]);
  }
  return readdirSync("/proc").filter((name) => /^\d+$/.test(name)).flatMap((pid) => {
    try {
      const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
      const [state, ppid] = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
      return [[Number(pid), Number(ppid), state]];
    } catch {
      return [];
    }
  });
}

// A zombie counts as gone.
const running = (pid) => processes().some(([each, , state]) => each === pid && !state.startsWith("Z"));

async function until(read, what, limitMs = 20_000) {
  const deadline = Date.now() + limitMs;
  while (Date.now() < deadline) {
    if (read()) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error(`timed out waiting for ${what}`);
}

// A closed terminal's SIGHUP ends the command, as a kill does, and the supervisor stops when its channel closes. Under
// nohup no output goes to a terminal, and the command ignores the SIGHUP, which Node does not leave ignored on its own.
test("apps-gateway-supervisor stops its supervisor when the command is killed, and ignores SIGHUP with no terminal, as under nohup", { skip: process.platform === "win32" }, async () => {
  const home = mkdtempSync(path.join(os.tmpdir(), "llmr-cli-supervisor-hup-"));
  const pids = [];
  try {
    for (const how of ["kill", "hup", "nohup"]) {
      const args = [cliRuntime, "apps-gateway-supervisor", "--llmr-url", "http://127.0.0.1:9", "--state-dir", path.join(home, `state-${how}`)];
      const cli = spawn(how === "nohup" ? "nohup" : process.execPath, how === "nohup" ? [process.execPath, ...args] : args, {
        env: { ...process.env, ...isolateTestHome(home, {}), LLMR_MODEL_CATALOG_PATH: path.join(process.cwd(), "packages", "core", "models.json"), LLMR_SUPERVISOR_TOKEN: "llmr-sup-cli-test" },
        stdio: ["ignore", "pipe", "pipe"]
      });
      pids.push(cli.pid);
      const exited = new Promise((resolve) => cli.once("exit", (code, signal) => resolve({ code, signal })));
      let stderr = "";
      cli.stderr.on("data", (chunk) => {
        stderr += chunk;
      });
      await until(() => stderr.includes("cannot be reached"), `a poll\n${stderr}`);
      const supervisor = processes().find(([, ppid]) => ppid === cli.pid)?.[0];
      assert.ok(supervisor, "the supervisor runs as the command's child");
      pids.push(supervisor);

      if (how === "kill") {
        cli.kill("SIGKILL");
        await until(() => !running(supervisor), `the supervisor's end\n${stderr}`);
        continue;
      }
      cli.kill("SIGHUP");
      await new Promise((resolve) => setTimeout(resolve, 1000));
      assert.ok(running(cli.pid) && running(supervisor), `${how}: both run\n${stderr}`);
      cli.kill("SIGTERM");
      assert.deepEqual(await exited, { code: 0, signal: null }, stderr);
      await until(() => !running(supervisor), "the supervisor's end");
    }
  } finally {
    for (const pid of pids) {
      try {
        process.kill(pid, "SIGKILL");
      } catch {}
    }
    rmSync(home, { force: true, recursive: true });
  }
});
