#!/usr/bin/env node
import { readFileSync, realpathSync } from "node:fs";
import os from "node:os";
import path from "node:path";

// No module of LLM Router's core is imported statically. The store's paths are read once, when its modules load, and a
// fresh store loads a config.json from the home's legacy folder and removes it, so they load only after the three
// variables below point at the state folder. Else this supervisor would read an LLM Router's config on the same machine.

type SupervisorOptions = { allowHttp: boolean; claude?: string; help: boolean; llmrUrl?: string; stateDir?: string; tokenFile?: string };

class UsageError extends Error {}

const usage = "llmr apps-gateway-supervisor --llmr-url <url> --state-dir <dir> [--token-file <path>] [--claude <path>] [--allow-http]";

function printHelp(): void {
  process.stdout.write([
    "Usage:",
    `  ${usage}`,
    "",
    "Runs one gateway on this machine with the versions LLM Router publishes for it, and reports back. It polls LLM Router's",
    "supervisor API, tries each version it is given, and keeps running the last version that ran when LLM Router is down.",
    "",
    "Options:",
    "  --llmr-url <url>     LLM Router's supervisor API. https, or http on loopback. Defaults to LLMR_SUPERVISOR_URL.",
    "  --state-dir <dir>    This supervisor's own store and its gateway's files. Defaults to LLMR_SUPERVISOR_STATE_DIR.",
    "  --token-file <path>  A file that holds this supervisor's token, such as a container's secret. Defaults to",
    "                       LLMR_SUPERVISOR_TOKEN_FILE. It wins over LLMR_SUPERVISOR_TOKEN.",
    "  --claude <path>      The claude binary that runs the gateway. Defaults to LLMR_SUPERVISOR_CLAUDE, else claude on PATH.",
    "  --allow-http         Accept http to a host that is not loopback, which sends the token in the clear. Defaults to",
    "                       LLMR_SUPERVISOR_ALLOW_HTTP=1.",
    "",
    "Environment:",
    "  LLMR_SUPERVISOR_TOKEN       This supervisor's token, from the Apps gateway page, when no token file is given.",
    "                              Never on the command line.",
    "  LLMR_SUPERVISOR_TOKEN_FILE  Default --token-file.",
    "  LLMR_SUPERVISOR_URL         Default --llmr-url.",
    "  LLMR_SUPERVISOR_STATE_DIR   Default --state-dir.",
    "  LLMR_SUPERVISOR_CLAUDE      Default --claude.",
    "  LLMR_SUPERVISOR_ALLOW_HTTP  1 for --allow-http.",
    "  LLMR_APPS_GATEWAY_HTTP_HOSTS",
    "                              Names of a private network, comma-separated, that a version's LLM Router upstream",
    "                              may be at in plain http, such as a Compose service's. One name each, with no dot.",
    "  GATEWAY_SECRET_<NAME>       The gateway's secrets, as its versions name them."
  ].join("\n") + "\n");
}

function parseArgs(args: string[], env: NodeJS.ProcessEnv): SupervisorOptions {
  const options: SupervisorOptions = {
    allowHttp: env.LLMR_SUPERVISOR_ALLOW_HTTP === "1",
    claude: env.LLMR_SUPERVISOR_CLAUDE || undefined,
    help: false,
    llmrUrl: env.LLMR_SUPERVISOR_URL || undefined,
    stateDir: env.LLMR_SUPERVISOR_STATE_DIR || undefined,
    tokenFile: env.LLMR_SUPERVISOR_TOKEN_FILE || undefined
  };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    const [flag, inline] = arg.startsWith("--") && arg.includes("=") ? [arg.slice(0, arg.indexOf("=")), arg.slice(arg.indexOf("=") + 1)] : [arg, undefined];
    const value = () => {
      const given = inline ?? args[++index];
      if (!given || (inline === undefined && given.startsWith("--"))) throw new UsageError(`Missing value for ${flag}.`);
      return given;
    };
    if ((flag === "--help" || flag === "--allow-http") && inline !== undefined) throw new UsageError(`${flag} takes no value.`);
    if (flag === "--help" || flag === "-h") options.help = true;
    else if (flag === "--allow-http") options.allowHttp = true;
    else if (flag === "--llmr-url") options.llmrUrl = value();
    else if (flag === "--state-dir") options.stateDir = value();
    else if (flag === "--claude") options.claude = value();
    else if (flag === "--token-file") options.tokenFile = value();
    else if (flag === "--token") throw new UsageError("The token is read from --token-file, LLMR_SUPERVISOR_TOKEN_FILE or LLMR_SUPERVISOR_TOKEN, never from the command line.");
    else throw new UsageError(`Unknown option: ${arg}`);
  }
  return options;
}

// The error names the path and never the contents.
function readTokenFile(file: string): string {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    throw new UsageError(`The token file ${file} cannot be read: ${(error as NodeJS.ErrnoException).code ?? "unknown error"}.`);
  }
  const token = text.trim();
  if (!token) throw new UsageError(`The token file ${file} is empty.`);
  return token;
}

// A bare name is looked up on PATH, as a shell does, so the record holds an absolute path.
function resolveClaude(name: string, isExecutableFile: (file: string) => boolean): string {
  if (path.basename(name) !== name) return path.resolve(name);
  const found = (process.env.PATH ?? "").split(path.delimiter).filter((dir) => path.isAbsolute(dir)).map((dir) => path.join(dir, name)).find(isExecutableFile);
  if (!found) throw new UsageError(`--claude ${name} is not an executable file on PATH.`);
  return found;
}

async function main(): Promise<number> {
  const options = parseArgs(process.argv.slice(2), process.env);
  if (options.help) {
    printHelp();
    return 0;
  }
  const variable = process.env.LLMR_SUPERVISOR_TOKEN;
  // Processes started from here on must not inherit the token, or where to read it.
  delete process.env.LLMR_SUPERVISOR_TOKEN;
  delete process.env.LLMR_SUPERVISOR_TOKEN_FILE;
  const token = options.tokenFile === undefined ? variable?.trim() : readTokenFile(options.tokenFile);
  const missing = [
    ...(token ? [] : ["the token, --token-file, LLMR_SUPERVISOR_TOKEN_FILE or LLMR_SUPERVISOR_TOKEN"]),
    ...(options.llmrUrl ? [] : ["LLM Router's address, --llmr-url or LLMR_SUPERVISOR_URL"]),
    ...(options.stateDir ? [] : ["a state folder, --state-dir or LLMR_SUPERVISOR_STATE_DIR"])
  ];
  if (!token || !options.llmrUrl || !options.stateDir) throw new UsageError(`Missing ${missing.join(", ")}.`);

  const stateDir = path.resolve(options.stateDir);
  const real = (dir: string) => {
    try {
      return realpathSync(dir);
    } catch {
      return path.resolve(dir);
    }
  };
  // The store would take the config of the home's own LLM Router as its first config, and remove it.
  if (real(stateDir) === real(os.homedir())) {
    throw new UsageError(`--state-dir is the home folder, which holds LLM Router's own config. Give a folder of its own, such as ${path.join(stateDir, "apps-gateway-supervisor")}.`);
  }
  process.env.LLMR_INTERNAL_HOME_DIR = stateDir;
  process.env.LLMR_INTERNAL_APP_DATA_DIR = stateDir;
  process.env.LLMR_INTERNAL_USER_DATA_DIR = stateDir;

  const { isHttpsOrLoopbackHttp } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/document.ts");
  if (!isHttpsOrLoopbackHttp(options.llmrUrl)) {
    const url = URL.parse(options.llmrUrl);
    if (url?.protocol !== "http:" || !options.allowHttp) {
      throw new UsageError("--llmr-url must be https, or http on loopback. --allow-http or LLMR_SUPERVISOR_ALLOW_HTTP=1 accepts http to another host, on a private network.");
    }
    process.stderr.write(`[apps-gateway-supervisor] --allow-http: the token goes to ${url.host} in the clear.\n`);
  }
  const { appsGatewayHttpHostsWarning } = await import("@llmr/core/agents/claude-apps-gateway/http-hosts.ts");
  const hosts = appsGatewayHttpHostsWarning("as its gateway's LLM Router upstream, so the forwarder key and every prompt and reply cross that network in the clear.");
  if (hosts) process.stderr.write(`[apps-gateway-supervisor] ${hosts}\n`);

  const { isExecutableFile } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/gateway-process.ts");
  const claude = options.claude === undefined ? undefined : resolveClaude(options.claude, isExecutableFile);

  const { runAppsGatewayFollower } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/follower.ts");
  // For tests only.
  const testPollMs = Number(process.env.LLMR_TEST_SUPERVISOR_POLL_MS || Number.NaN);
  const pollMs = Number.isFinite(testPollMs) ? Math.max(50, testPollMs) : undefined;
  // Started by `llmr apps-gateway-supervisor`: that command's end, a closed terminal's SIGHUP or a kill, stops this one
  // as a SIGTERM does. The command itself ignores SIGHUP under nohup, so this one runs on.
  if (process.channel) {
    process.channel.unref();
    process.once("disconnect", () => process.kill(process.pid, "SIGTERM"));
  }
  return runAppsGatewayFollower({ claude, llmrUrl: options.llmrUrl, pollMs, token });
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    if (error instanceof UsageError) {
      process.stderr.write(`${error.message}\nUsage: ${usage}\n`);
      process.exitCode = 2;
    } else {
      process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
      process.exitCode = 1;
    }
  }
);
