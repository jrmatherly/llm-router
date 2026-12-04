import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

// Stands in for `claude`: --version, `gateway --help`, `gateway --config <file> --check config`, and a gateway that
// listens on 127.0.0.1 at the port its config file names. It writes a "started" line with the time, then one line per
// request. A file beside the config file sets a mode: fake-ignores-sigterm ignores SIGTERM, fake-exits-at-once exits
// with code 1 before it listens, fake-never-ready answers /readyz with 503, and fake-exits-after-ready exits with code
// 3 on the last readiness path, whose answer a helper holding the socket writes 300 ms later. A request to
// /become-sleep makes it exec /bin/sleep: the same pid and start time with another command line. A file beside the fake
// itself sets how it answers before any config exists: fake-version-hangs, fake-help-fails, fake-help-without-check.
// A trial's folder is emptied before it starts, so a mode also comes from the config file itself, as a top-level
// `"fake": {"mode": "exit" | "exit-after-ready" | "never-ready" | "ready" | "sleep-after-ready", "exitAfterMs": N,
// "check": "fail" | "fail-blank", "lines": N}` that a test renders through `extra`. "exit" first writes the value of
// each ${VAR} it was given, so a test sees that its lines are hidden, then N more lines. "sleep-after-ready" writes its
// pid to fake-pid and execs /bin/sleep on the last readiness path, whose answer the helper writes, so the process that
// answered no longer runs the gateway and runs /bin/sleep 60 instead. "check": "fail" makes --check fail once it has
// echoed the values it filled, and "fail-blank" fail with a blank line. exitAfterMs is how long it takes to exit on
// SIGTERM, with a "drained" line as it does. Each SIGTERM and SIGHUP it gets is appended to fake-signals beside the
// config file, with the CLAUDE_GATEWAY_DRAIN_TIMEOUT_MS it was started with. It writes its lines to stderr, as the real
// one does. With a fake-exits-when file beside the config file, the fake exits at once when the config file holds its
// text, so a version can pass its trial, whose folder holds no such file, and fail on the live path. A fake-answers file
// beside the config file, JSON of a path with no query to a status, sets the answer of any path but the ones the fake
// answers first (readiness, health, discovery, /become-sleep), read at each request: the admin route and
// /managed/settings are answered only through it. A key of the path, a space and the authorization header
// ("/v1/models Bearer x") answers a request that carries that header, before the path's own key. The answer "destroy"
// closes the socket with no answer. Without an answer, /v1/models answers 401 with no authorization header and 200
// with one.
const fakeSource = String.raw`
const { spawn } = require("node:child_process");
const { appendFileSync, existsSync, readFileSync } = require("node:fs");
const { createServer } = require("node:http");
const { dirname, join } = require("node:path");

const args = process.argv.slice(2);
const binaryMode = (name) => existsSync(join(__dirname, name));
if (args[0] === "--version") {
  // Blocks without an event loop, so only a signal ends it.
  if (binaryMode("fake-version-hangs")) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60_000);
  console.log("2.1.334 (Claude Code)");
  process.exit(0);
}
if (args[0] !== "gateway") {
  console.error("fake claude: unknown command " + args.join(" "));
  process.exit(2);
}
if (args[1] === "--help") {
  if (binaryMode("fake-help-fails")) {
    console.error("fake claude: help is broken");
    process.exit(1);
  }
  console.log(binaryMode("fake-help-without-check") ? "Usage: claude gateway --config <file>" : "Usage: claude gateway --config <file> [--check config]");
  process.exit(0);
}
const configFile = args[1] === "--config" ? args[2] : undefined;
if (!configFile) {
  console.error("fake claude: gateway needs --config <file>");
  process.exit(2);
}
const yaml = readFileSync(configFile, "utf8");
if (args[3] === "--check" && args[4] === "config") {
  if (/^"fake": .*"check":"fail-blank"/m.test(yaml)) {
    console.log("");
    process.exit(1);
  }
  const names = [...new Set([...yaml.matchAll(/\$\{(\w+)\}/g)].map((match) => match[1]))];
  const missing = names.find((name) => process.env[name] === undefined);
  if (missing) {
    console.log("undefined env var in config: " + missing);
    process.exit(1);
  }
  // Echoes each value it filled, so a test sees that the answer of a check hides them.
  for (const name of names) console.error("filled " + name + " with " + process.env[name]);
  if (/^"fake": .*"check":"fail"/m.test(yaml)) {
    console.log("config is not valid");
    process.exit(1);
  }
  console.log("no errors found");
  process.exit(0);
}
// A test cannot reach the fake through its environment (an allow list), so a file beside the config file sets a mode.
const configured = JSON.parse(/^"fake": (.*)$/m.exec(yaml)?.[1] ?? "{}");
const modeNames = { exit: "fake-exits-at-once", "exit-after-ready": "fake-exits-after-ready", "never-ready": "fake-never-ready" };
const exitsWhen = join(dirname(configFile), "fake-exits-when");
const mode = (name) => modeNames[configured.mode] === name || existsSync(join(dirname(configFile), name)) ||
  (name === "fake-exits-at-once" && existsSync(exitsWhen) && yaml.includes(readFileSync(exitsWhen, "utf8")));
const line = (value) => console.error(JSON.stringify(value));
const answersFile = join(dirname(configFile), "fake-answers");
const answers = () => existsSync(answersFile) ? JSON.parse(readFileSync(answersFile, "utf8")) : {};
const answerOf = (request) => {
  const path = request.url.split("?")[0];
  const all = answers();
  return all[path + " " + request.headers.authorization] ?? all[path];
};
line({ at: Date.now(), msg: "started" });
if (mode("fake-exits-at-once")) {
  for (const [, name] of yaml.matchAll(/\$\{(\w+)\}/g)) line({ msg: "cannot start with " + name + "=" + process.env[name] });
  for (let index = 0; index < (configured.lines ?? 0); index += 1) process.stderr.write("line " + index + "\n");
  process.exit(1);
}
const neverReady = mode("fake-never-ready");
const exitsAfterReady = mode("fake-exits-after-ready");
const helper = "setTimeout(() => new (require('node:net').Socket)({ fd: 3 }).end(process.argv[1], () => process.exit(0)), 300)";
const port = Number(/^  port: (\d+)$/m.exec(yaml)?.[1]);
const issuer = "http://127.0.0.1:" + port;
const discovery = JSON.stringify({
  gateway_protocol_version: 1,
  grant_types_supported: ["urn:ietf:params:oauth:grant-type:device_code"],
  issuer
});
const server = createServer((request, response) => {
  line({ msg: "request", path: request.url });
  if (request.url === "/readyz" && neverReady) {
    response.statusCode = 503;
    response.end();
  } else if (request.url === "/healthz" || request.url === "/readyz") {
    response.end("ok");
  } else if (request.url === "/.well-known/oauth-authorization-server" && (exitsAfterReady || configured.mode === "sleep-after-ready")) {
    // The supervisor sees this process exit, or stop being the gateway, before the answer it is waiting for arrives.
    const reply = "HTTP/1.1 200 OK\r\ncontent-type: application/json\r\ncontent-length: " + Buffer.byteLength(discovery) + "\r\nconnection: close\r\n\r\n" + discovery;
    spawn(process.execPath, ["-e", helper, reply], { detached: true, stdio: ["ignore", "ignore", "ignore", request.socket] }).unref();
    if (exitsAfterReady) process.exit(3);
    appendFileSync(join(dirname(configFile), "fake-pid"), String(process.pid));
    process.execve("/bin/sleep", ["sleep", "60"]);
  } else if (request.url === "/.well-known/oauth-authorization-server") {
    response.setHeader("content-type", "application/json");
    response.end(discovery);
  } else if (request.url === "/become-sleep") {
    response.end("ok", () => process.execve("/bin/sleep", ["sleep", "60"]));
  } else if (answerOf(request) === "destroy") {
    request.socket.destroy();
  } else if (answerOf(request) !== undefined) {
    response.statusCode = answerOf(request);
    response.end();
  } else if (request.url === "/v1/models") {
    response.statusCode = request.headers.authorization ? 200 : 401;
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify({ data: [] }));
  } else {
    response.statusCode = 404;
    response.end();
  }
});
server.listen(port, "127.0.0.1", () => line({ msg: "listening", port }));
const ignoresSigterm = mode("fake-ignores-sigterm");
const signalled = (signal) => appendFileSync(join(dirname(configFile), "fake-signals"), signal + " " + (process.env.CLAUDE_GATEWAY_DRAIN_TIMEOUT_MS ?? "") + "\n");
process.on("SIGTERM", () => {
  signalled("SIGTERM");
  if (ignoresSigterm) line({ msg: "ignored SIGTERM" });
  else if (configured.exitAfterMs !== undefined) setTimeout(() => {
    line({ msg: "drained" });
    process.exit(0);
  }, configured.exitAfterMs);
  else server.close(() => process.exit(0));
});
process.on("SIGHUP", () => {
  signalled("SIGHUP");
  process.exit(129);
});
`;

// The shebang names this Node, so the fake runs under an environment whose PATH finds no node (the gateway's
// environment is an allow list, and node may come from a version manager).
export function writeFakeAppsGateway(dir, name = "claude") {
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, name);
  writeFileSync(file, `#!${process.execPath}\n${fakeSource}`);
  chmodSync(file, 0o755);
  return file;
}
