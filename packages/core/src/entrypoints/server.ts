#!/usr/bin/env node
import { installSocketTypeOfServiceCompat } from "@llmr/core/platform/socket-compat";
import { describeWebManagementUrl, startWebManagementServer, writeAppsGatewaySupervisorApiStart } from "@llmr/core/web/management-server";

installSocketTypeOfServiceCompat();

type CoreServerOptions = {
  allowRemote: boolean;
  help: boolean;
  host?: string;
  open: boolean;
  port?: number;
  startGateway: boolean;
  supervisorApiHost?: string;
  supervisorApiPort?: number;
};

export async function runCoreServer(args = process.argv.slice(2)): Promise<void> {
  const options = parseCoreServerArgs(args);
  if (options.help) {
    printHelp();
    return;
  }

  const runtime = await startWebManagementServer({
    allowRemote: options.allowRemote,
    host: options.host,
    open: options.open,
    port: options.port,
    startGateway: options.startGateway,
    supervisorApiHost: options.supervisorApiHost,
    supervisorApiPort: options.supervisorApiPort
  });
  process.stdout.write(`LLMR core server is running at ${describeWebManagementUrl(runtime)}\n`);
  writeAppsGatewaySupervisorApiStart(runtime.supervisorApi);

  let closing = false;
  const shutdown = (signal: NodeJS.Signals) => {
    if (closing) {
      return;
    }
    closing = true;
    void runtime.close().finally(() => {
      process.exit(signal === "SIGINT" ? 130 : 143);
    });
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
  await new Promise(() => undefined);
}

function parseCoreServerArgs(args: string[]): CoreServerOptions {
  const options: CoreServerOptions = {
    allowRemote: false,
    help: false,
    open: false,
    startGateway: true
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--help" || arg === "-h") {
      options.help = true;
      continue;
    }
    if (arg === "--open") {
      options.open = true;
      continue;
    }
    if (arg === "--no-open") {
      options.open = false;
      continue;
    }
    if (arg === "--gateway") {
      options.startGateway = true;
      continue;
    }
    if (arg === "--no-gateway") {
      options.startGateway = false;
      continue;
    }
    if (arg === "--allow-remote") {
      options.allowRemote = true;
      continue;
    }
    if (arg === "--host") {
      index += 1;
      options.host = requiredArg(args[index], "--host");
      continue;
    }
    if (arg.startsWith("--host=")) {
      options.host = requiredArg(arg.slice("--host=".length), "--host");
      continue;
    }
    if (arg === "--port") {
      index += 1;
      options.port = parsePort(requiredArg(args[index], "--port"));
      continue;
    }
    if (arg.startsWith("--port=")) {
      options.port = parsePort(requiredArg(arg.slice("--port=".length), "--port"));
      continue;
    }
    if (arg === "--supervisor-api-host" || arg.startsWith("--supervisor-api-host=")) {
      options.supervisorApiHost = requiredArg(arg.includes("=") ? arg.slice(arg.indexOf("=") + 1) : args[++index], "--supervisor-api-host");
      continue;
    }
    if (arg === "--supervisor-api-port" || arg.startsWith("--supervisor-api-port=")) {
      const value = requiredArg(arg.includes("=") ? arg.slice(arg.indexOf("=") + 1) : args[++index], "--supervisor-api-port");
      options.supervisorApiPort = parsePort(value, "--supervisor-api-port");
      continue;
    }
    throw new Error(`Unknown core server option: ${arg}`);
  }

  return options;
}

function printHelp(): void {
  process.stdout.write([
    "Usage:",
    "  llmr-core-server [--host <host>] [--allow-remote] [--port <port>] [--no-gateway] [--supervisor-api-port <port>] [--supervisor-api-host <host>]",
    "",
    "Options:",
    "  --host <host>    Management server host. Defaults to LLMR_WEB_HOST or 127.0.0.1.",
    "  --allow-remote   Allow a --host that is not localhost, 127.0.0.1 or ::1.",
    "  --port <port>    Management server port. Defaults to LLMR_WEB_PORT or 3458.",
    "  --no-gateway     Start only the web management server.",
    "  --supervisor-api-port <port>  Open the supervisor API, which supervisors of remote gateways poll, on this port.",
    "                                Off unless given. Defaults to LLMR_SUPERVISOR_API_PORT.",
    "  --supervisor-api-host <host>  The supervisor API's host. Defaults to LLMR_SUPERVISOR_API_HOST or 127.0.0.1.",
    "",
    "Environment:",
    "  LLMR_WEB_AUTH_TOKEN  Use this token for management UI and RPC authentication. At least 32 characters.",
    "  LLMR_SUPERVISOR_API_PORT  Default supervisor API port. Unset, the supervisor API is off.",
    "  LLMR_SUPERVISOR_API_HOST  Default supervisor API host."
  ].join("\n") + "\n");
}

function requiredArg(value: string | undefined, flag: string): string {
  if (!value) {
    throw new Error(`Missing value for ${flag}`);
  }
  return value;
}

function parsePort(value: string, flag = "--port"): number {
  const port = Number(value);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(flag === "--port" ? `Invalid port: ${value}` : `${flag} must be a port from 1 to 65535, not ${value}.`);
  }
  return port;
}

runCoreServer().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
});
