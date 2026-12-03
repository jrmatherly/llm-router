import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

// Stands in for `claude`: --version, `gateway --help`, `gateway --config <file> --check config`, and a gateway that
// listens on 127.0.0.1 at the port its config file names. It writes a "started" line with the time, then one line per
// request. A file beside the config file sets a mode: fake-ignores-sigterm ignores SIGTERM, fake-exits-at-once exits
// with code 1 before it listens, and fake-never-ready answers /readyz with 503. A request to /become-sleep makes it exec
// /bin/sleep: the same pid and start time with another command line.
const fakeSource = String.raw`
const { existsSync, readFileSync } = require("node:fs");
const { createServer } = require("node:http");
const { dirname, join } = require("node:path");

const args = process.argv.slice(2);
if (args[0] === "--version") {
  console.log("2.1.334 (Claude Code)");
  process.exit(0);
}
if (args[0] !== "gateway") {
  console.error("fake claude: unknown command " + args.join(" "));
  process.exit(2);
}
if (args[1] === "--help") {
  console.log("Usage: claude gateway --config <file> [--check config]");
  process.exit(0);
}
const configFile = args[1] === "--config" ? args[2] : undefined;
if (!configFile) {
  console.error("fake claude: gateway needs --config <file>");
  process.exit(2);
}
const yaml = readFileSync(configFile, "utf8");
if (args[3] === "--check" && args[4] === "config") {
  const missing = [...yaml.matchAll(/\$\{(\w+)\}/g)].map((match) => match[1]).find((name) => process.env[name] === undefined);
  if (missing) {
    console.log("undefined env var in config: " + missing);
    process.exit(1);
  }
  console.log("no errors found");
  process.exit(0);
}
// A test cannot reach the fake through its environment (an allow list), so a file beside the config file sets a mode.
const mode = (name) => existsSync(join(dirname(configFile), name));
console.log(JSON.stringify({ at: Date.now(), msg: "started" }));
if (mode("fake-exits-at-once")) process.exit(1);
const neverReady = mode("fake-never-ready");
const port = Number(/^  port: (\d+)$/m.exec(yaml)?.[1]);
const issuer = "http://127.0.0.1:" + port;
const discovery = JSON.stringify({
  gateway_protocol_version: 1,
  grant_types_supported: ["urn:ietf:params:oauth:grant-type:device_code"],
  issuer
});
const server = createServer((request, response) => {
  console.log(JSON.stringify({ msg: "request", path: request.url }));
  if (request.url === "/readyz" && neverReady) {
    response.statusCode = 503;
    response.end();
  } else if (request.url === "/healthz" || request.url === "/readyz") {
    response.end("ok");
  } else if (request.url === "/.well-known/oauth-authorization-server") {
    response.setHeader("content-type", "application/json");
    response.end(discovery);
  } else if (request.url === "/become-sleep") {
    response.end("ok", () => process.execve("/bin/sleep", ["sleep", "60"]));
  } else {
    response.statusCode = 404;
    response.end();
  }
});
server.listen(port, "127.0.0.1", () => console.log(JSON.stringify({ msg: "listening", port })));
const ignoresSigterm = mode("fake-ignores-sigterm");
process.on("SIGTERM", () => {
  if (ignoresSigterm) console.log(JSON.stringify({ msg: "ignored SIGTERM" }));
  else server.close(() => process.exit(0));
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
