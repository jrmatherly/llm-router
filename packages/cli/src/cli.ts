#!/usr/bin/env node
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { botGatewayProfileEnv } from "@llmr/core/agents/bot-gateway/env";
import { applyClaudeAppGatewayConfig, claudeAppTakesOverDirectLaunches } from "@llmr/core/agents/claude-app/gateway-service";
import { launchClaudeAppProfile, resolveClaudeAppProfileUserDataDir } from "@llmr/core/agents/claude-app/launch";
import { codexDesktopAppName, launchZcodeAppProfile } from "@llmr/core/agents/codex/app-launch";
import { loadAppConfig } from "@llmr/core/config/config";
import { APP_NAME, CONFIGDIR } from "@llmr/core/config/constants";
import { spawnCommandLaunch } from "@llmr/core/platform/command-path";
import { installSocketTypeOfServiceCompat } from "@llmr/core/platform/socket-compat";
import { mergeChildEnv, withoutLlmrSecretEnv } from "@llmr/core/mcp/child-env";
import { gatewayStopKillMs } from "@llmr/core/gateway/core-runtime/stop-grace";
import { applyProfileConfig, applyProfileRuntimeConfig, warnProfileApplyFailures } from "@llmr/core/profiles/service";
import { ensureProfileGateway, ProfileGatewayUnavailableError } from "@llmr/core/profiles/launch-service";
import { buildProfileLaunchPlan, defaultProfileOpenSurface, findProfileForOpen, profileLaunchSpawnCommand, resolveProfileOpenSurface, shouldAutoStartProfileGateway } from "@llmr/core/profiles/launch-core";
import { startAppsGatewaySupervisorApi } from "@llmr/core/agents/claude-apps-gateway/supervisor-api";
import { appsGatewaySupervisorApiHost, assertWebManagementStartAllowed, describeWebManagementUrl, openSystemExternal, startWebManagementServer, webManagementOpenUrl, writeAppsGatewaySupervisorApiStart } from "@llmr/core/web/management-server";
import { assertAvailableGatewayModels, type AppConfig, type GatewayStatus, type ProfileConfig, type ProfileOpenResult, type ProfileOpenSurface } from "@llmr/core/contracts/app";
import { readServiceState as readServiceStateFile, serviceAuthToken, type ServiceState, writeServiceState as writeServiceStateFile } from "@llmr/cli/service-state";
import { staleDesktopRuntimeWarning } from "@llmr/cli/stale-runtime";

installSocketTypeOfServiceCompat();

type AppsGatewaySupervisorCliOptions = {
  args: string[];
  command: "apps-gateway-supervisor";
};

type ProfileCliOptions = {
  agentArgs: string[];
  command: "profile";
  help: boolean;
  profileRef: string;
  surface?: ProfileOpenSurface;
};

type WebCliOptions = {
  allowRemote?: boolean;
  command: "start" | "ui" | "web";
  daemon: boolean;
  daemonChild: boolean;
  ensureGatewayRunning: boolean;
  help: boolean;
  host?: string;
  open: boolean;
  port?: number;
  profileManaged: boolean;
  startGateway: boolean;
  supervisorApiHost?: string;
  supervisorApiPort?: number;
};

type StopCliOptions = {
  command: "stop";
  help: boolean;
};

type VersionCliOptions = {
  command: "version";
};

type CliOptions = AppsGatewaySupervisorCliOptions | ProfileCliOptions | StopCliOptions | VersionCliOptions | WebCliOptions;

const serviceStateFileName = "service.json";
const serviceStartLockFileName = "service-start.lock";
const profileGatewayLeaseDirName = "profile-gateway-leases";
const serviceInstanceTokenEnv = "LLMR_SERVICE_INSTANCE_TOKEN";
const serviceRpcTimeoutMs = 2_000;
const serviceStartTimeoutMs = 30_000;
// The service stop waits up to gatewayStopKillMs for the gateway child, then up to 2 s for its port.
const serviceStopTimeoutMs = gatewayStopKillMs + 5_000;
const profileGatewayIdleGraceMs = 2_000;
const profileGatewayLeasePollMs = 500;
const webAuthHeader = "x-llmr-web-auth";
const defaultCliCommandName = "llmr";
const prepareProfileOnlyEnv = "LLMR_CLI_PREPARE_PROFILE_ONLY";

async function main(): Promise<void> {
  const staleWarning = staleDesktopRuntimeWarning({
    cliVersion: process.env.LLMR_VERSION,
    electronVersion: process.versions.electron,
    execPath: process.execPath,
    platform: process.platform,
    readFile: (file) => readFileSync(file, "utf8")
  });
  if (staleWarning) process.stderr.write(staleWarning);
  const options = parseArgs(process.argv.slice(2));
  if (options.command === "version") {
    process.stdout.write(`llmr ${process.env.LLMR_VERSION ?? "dev"}\n`);
    return;
  }
  if (options.command === "apps-gateway-supervisor") {
    process.exitCode = await runAppsGatewaySupervisor(options.args);
    return;
  }
  if (options.command === "start") {
    if (options.help) {
      printStartHelp(0);
      return;
    }
    await startService(options);
    return;
  }
  if (options.command === "ui") {
    if (options.help) {
      printUiHelp(0);
      return;
    }
    await openManagementUi(options);
    return;
  }
  if (options.command === "stop") {
    if (options.help) {
      printStopHelp(0);
      return;
    }
    await stopService();
    return;
  }
  if (options.command === "web") {
    if (options.help) {
      printWebHelp(0);
      return;
    }
    if (options.daemon) {
      await startService({
        ...options,
        command: "start"
      });
      return;
    }
    await runWebServer(options);
    return;
  }

  const profileOptions = options as ProfileCliOptions;
  if (profileOptions.help || !profileOptions.profileRef) {
    printHelp(profileOptions.help ? 0 : 2);
    return;
  }

  const configDir = CONFIGDIR;
  const config = await loadAppConfig();
  assertAvailableGatewayModels(config);
  const profile = findProfileForOpen(config, profileOptions.profileRef);
  const surface = profileOptions.surface ?? defaultProfileOpenSurface(profile);
  const resolvedSurface = resolveProfileOpenSurface(profile, surface);
  if (profile.agent === "zcode" && profileOptions.agentArgs.length > 0) {
    throw new Error("ZCode profiles can only open the app; agent arguments are not supported.");
  }
  if (profile.agent === "claude-code" && resolvedSurface === "app" && profileOptions.agentArgs.length > 0) {
    throw new Error("Claude App profiles do not support agent arguments.");
  }
  if (profile.agent === "codex" && resolvedSurface === "app" && profileOptions.agentArgs.length === 0) {
    const state = await startService({
      command: "start",
      daemon: false,
      daemonChild: false,
      ensureGatewayRunning: true,
      help: false,
      open: false,
      profileManaged: false,
      startGateway: true
    });
    const opened = await callServiceRpc<ProfileOpenResult>(state, "openProfile", [{ profileId: profile.id, surface: "app" }], 30_000);
    process.stdout.write(`${opened.message}\n`);
    return;
  }
  warnProfileApplyFailures(await applyProfileConfig(config));

  const autoStartProfileGateway = shouldAutoStartProfileGateway(profile, resolvedSurface);
  let profileGatewayLease = autoStartProfileGateway ? acquireManagedProfileGatewayLease() : undefined;
  try {
    let launchConfig: AppConfig;
    try {
      launchConfig = await ensureProfileGateway(config, profile, resolvedSurface === "app" ? profileAppName(profile) : profile.name || profile.id || "profile", {
        reuseExisting: true,
        startIfMissing: false
      });
    } catch (error) {
      if (!autoStartProfileGateway || !(error instanceof ProfileGatewayUnavailableError)) {
        throw error;
      }
      profileGatewayLease ??= createProfileGatewayLease();
      await startService({
        command: "start",
        daemon: false,
        daemonChild: false,
        ensureGatewayRunning: true,
        help: false,
        open: false,
        profileManaged: true,
        startGateway: true
      });
      launchConfig = await ensureProfileGateway(config, profile, profile.name || profile.id || "profile", {
        reuseExisting: true,
        startIfMissing: false
      });
    }

    if (resolvedSurface === "cli") {
      const runtimeResult = applyProfileRuntimeConfig(launchConfig, profile, launchConfig.APIKEY);
      if (!runtimeResult.ok) {
        throw new Error(runtimeResult.message);
      }
    }
    if (resolvedSurface === "cli" && process.env[prepareProfileOnlyEnv] === "1") {
    return;
  }
  if (profile.agent === "claude-code" && resolvedSurface === "app") {
      if (claudeAppTakesOverDirectLaunches(profile)) {
        applyClaudeAppGatewayConfig(launchConfig);
      }
      applyClaudeAppGatewayConfig(launchConfig, {
        backup: false,
        dataDir: resolveClaudeAppProfileUserDataDir(configDir, profile),
        refreshModelDiscoveryCache: true
      });
      const launch = await launchClaudeAppProfile(configDir, profile, launchConfig);
      const spawnError = await waitForImmediateSpawnError(launch.child, 500);
      if (spawnError) {
        throw new Error(`Failed to open Claude App: ${spawnError}`);
      }
      process.stdout.write(`Opened Claude App with ${profile.name || profile.id}.\n`);
      return;
    }
    if (profile.agent === "zcode" && resolvedSurface === "app" && profileOptions.agentArgs.length === 0) {
      const launch = await launchZcodeAppProfile(configDir, profile, launchConfig);
      const spawnError = await waitForImmediateSpawnError(launch.child, 500);
      if (spawnError) {
        throw new Error(`Failed to open ZCode App: ${spawnError}`);
      }
      process.stdout.write(`Opened ZCode App with ${profile.name || profile.id}.\n`);
      return;
    }

    const plan = buildProfileLaunchPlan(configDir, profile, resolvedSurface, profileOptions.agentArgs);

    if (path.isAbsolute(plan.command) && !existsSync(plan.command)) {
      throw new Error(`Profile launcher was not found: ${plan.command}. Open LLMR once or re-save the profile.`);
    }

    const childEnv = mergeChildEnv(
      withoutLlmrSecretEnv(),
      plan.env,
      botGatewayProfileEnv(launchConfig, profile, resolvedSurface)
    );
    delete childEnv.ELECTRON_RUN_AS_NODE;

    const child = spawnCommandLaunch(profileLaunchSpawnCommand(plan), {
      env: childEnv,
      stdio: "inherit"
    });
    const code = await waitForChild(child);
    process.exitCode = code;
  } finally {
    profileGatewayLease?.release();
  }
}

function parseArgs(args: string[]): CliOptions {
  if (args[0] === "--version" || args[0] === "-v") {
    return { command: "version" };
  }
  if (args[0] === "start") {
    return parseWebArgs(args.slice(1), "start");
  }
  if (args[0] === "ui") {
    return parseWebArgs(args.slice(1), "ui", true);
  }
  if (args[0] === "stop") {
    return parseStopArgs(args.slice(1));
  }
  if (args[0] === "serve" || args[0] === "web") {
    return parseWebArgs(args.slice(1), "web");
  }
  if (args[0] === "apps-gateway-supervisor") {
    return { args: args.slice(1), command: "apps-gateway-supervisor" };
  }

  const options: ProfileCliOptions = {
    agentArgs: [],
    command: "profile",
    help: false,
    profileRef: ""
  };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") {
      options.agentArgs.push(...args.slice(index + 1));
      break;
    }
    if (arg === "--help" || arg === "-h") {
      options.help = true;
      continue;
    }
    if (arg === "--app") {
      options.surface = "app";
      continue;
    }
    if (arg === "--cli") {
      options.surface = "cli";
      continue;
    }
    if (options.profileRef && !options.surface && (arg === "cli" || arg === "app")) {
      options.surface = arg;
      continue;
    }
    if (!options.profileRef) {
      options.profileRef = arg;
      continue;
    }
    options.agentArgs.push(arg);
  }
  return options;
}

function profileAppName(profile: Pick<ProfileConfig, "agent">): string {
  if (profile.agent === "claude-code") {
    return "Claude App";
  }
  if (profile.agent === "zcode") {
    return "ZCode App";
  }
  return codexDesktopAppName;
}

function parseStopArgs(args: string[]): StopCliOptions {
  const options: StopCliOptions = {
    command: "stop",
    help: false
  };
  for (const arg of args) {
    if (arg === "--help" || arg === "-h") {
      options.help = true;
      continue;
    }
    throw new Error(`Unknown stop option: ${arg}`);
  }
  return options;
}

function parseWebArgs(args: string[], command: WebCliOptions["command"], defaultOpen = false): WebCliOptions {
  const options: WebCliOptions = {
    command,
    daemon: false,
    daemonChild: false,
    ensureGatewayRunning: false,
    help: false,
    open: defaultOpen,
    profileManaged: false,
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
    if (arg === "--daemon" || arg === "--daemon-child") {
      if (arg === "--daemon") {
        options.daemon = true;
      } else {
        options.daemonChild = true;
      }
      continue;
    }
    if (arg === "--profile-managed") {
      options.profileManaged = true;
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
      const value = arg.includes("=") ? arg.slice(arg.indexOf("=") + 1) : args[++index];
      options.supervisorApiHost = requiredArg(value, "--supervisor-api-host");
      continue;
    }
    if (arg === "--supervisor-api-port" || arg.startsWith("--supervisor-api-port=")) {
      const value = requiredArg(arg.includes("=") ? arg.slice(arg.indexOf("=") + 1) : args[++index], "--supervisor-api-port");
      options.supervisorApiPort = parseFlagPort(value, "--supervisor-api-port");
      continue;
    }
    throw new Error(`Unknown web option: ${arg}`);
  }
  return options;
}

async function startService(options: WebCliOptions): Promise<ServiceState> {
  const releaseStartLock = await acquireServiceStartLock();
  try {
    const current = readServiceState();
    const currentVerification = current ? await verifyServiceState(current) : undefined;
    if (current && currentVerification?.ok) {
      return reuseRunningService(current, options);
    }
    if (current) {
      clearServiceState(current.pid);
    }

    // The detached child cannot report a refusal, so refuse here first. Its port is tried here too, as the child would.
    assertWebManagementStartAllowed(options);
    const supervisorApi = requestedSupervisorApi(options);
    if (supervisorApi) await (await startAppsGatewaySupervisorApi(supervisorApi)).close();
    const serviceToken = generateServiceToken();
    const childArgs = [
      currentCliScript(),
      "serve",
      "--daemon-child",
      ...(options.profileManaged ? ["--profile-managed"] : []),
      ...(options.allowRemote ? ["--allow-remote"] : []),
      ...(options.host ? ["--host", options.host] : []),
      ...(options.port ? ["--port", String(options.port)] : []),
      ...(options.supervisorApiHost ? ["--supervisor-api-host", options.supervisorApiHost] : []),
      ...(options.supervisorApiPort ? ["--supervisor-api-port", String(options.supervisorApiPort)] : []),
      "--no-open",
      ...(options.startGateway ? [] : ["--no-gateway"])
    ];
    const child = spawn(process.execPath, childArgs, {
      detached: true,
      env: serviceChildEnv(serviceToken),
      stdio: "ignore",
      windowsHide: true
    });
    const spawnError = await waitForImmediateSpawnError(child, 1000);
    if (spawnError) {
      throw new Error(`Failed to start LLMR service: ${spawnError}`);
    }
    child.unref();

    const state = await waitForServiceState(child.pid, serviceStartTimeoutMs);
    if (!state) {
      throw new Error(`LLMR service did not report ready within ${serviceStartTimeoutMs}ms.`);
    }
    process.stdout.write(`LLMR service started at ${describeServiceUrl(state)} (pid ${state.pid}).\n`);
    // The child's output goes nowhere, so its start line and warning are written here.
    writeAppsGatewaySupervisorApiStart(state.supervisorApi ?? null);
    if (options.open) {
      await openManagementUrl(state);
    }
    return state;
  } finally {
    releaseStartLock();
  }
}

async function reuseRunningService(current: ServiceState, options: WebCliOptions): Promise<ServiceState> {
  const supervisorApi = requestedSupervisorApi(options);
  if (supervisorApi && (current.supervisorApi?.host !== supervisorApi.host || current.supervisorApi.port !== supervisorApi.port)) {
    throw new Error("The running service was started without this supervisor API. Stop it and start again.");
  }
  let state = current;
  if (options.startGateway && (!state.startGateway || options.ensureGatewayRunning)) {
    const gatewayStatus = await callServiceRpc<GatewayStatus>(state, "startGateway");
    if (gatewayStatus.state !== "running") {
      throw new Error(gatewayStatus.lastError || "LLMR service did not start the gateway.");
    }
    state = { ...state, startGateway: true };
  }
  if (!options.profileManaged && state.profileManaged) {
    state = { ...state, profileManaged: false };
  }
  if (state !== current) {
    writeServiceState(state);
  }
  process.stdout.write(`LLMR service is already running at ${describeServiceUrl(state)} (pid ${state.pid}).\n`);
  if (options.open) {
    await openManagementUrl(state);
  }
  return state;
}

// What the server would start from these options and its environment, or undefined when it would start none.
function requestedSupervisorApi(options: WebCliOptions): ServiceState["supervisorApi"] {
  const envPort = process.env.LLMR_SUPERVISOR_API_PORT?.trim();
  const port = options.supervisorApiPort ?? (envPort ? parseFlagPort(envPort, "LLMR_SUPERVISOR_API_PORT") : undefined);
  if (port === undefined) return undefined;
  return { host: appsGatewaySupervisorApiHost(options.supervisorApiHost), port };
}

// This bundle has read the store's paths by the time it parses a word, and the supervisor sets them to its state folder
// first, so it runs as an entry of its own. In a process group of its own, so a terminal's Ctrl-C reaches it once, through
// the forward below: a second signal stops it without its gateway's drain. When this process ends, a closed terminal's
// SIGHUP or a kill, the supervisor sees its channel close and stops.
function runAppsGatewaySupervisor(args: string[]): Promise<number> {
  const child = spawn(process.execPath, [path.join(path.dirname(currentCliScript()), "apps-gateway-supervisor.js"), ...args], {
    detached: true,
    stdio: ["ignore", "inherit", "inherit", "ipc"]
  });
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => child.kill(signal));
  // Node undoes the SIGHUP that nohup ignores, so it is ignored here while no output goes to a terminal, as under nohup.
  if (!process.stdout.isTTY && !process.stderr.isTTY) process.on("SIGHUP", () => {});
  return waitForChild(child);
}

async function openManagementUi(options: WebCliOptions): Promise<void> {
  await startService({
    ...options,
    command: "start"
  });
}

function serviceOpenUrl(state: ServiceState): string {
  return state.tokenGenerated ? webManagementOpenUrl(state.url, state.authToken) : state.url;
}

function describeServiceUrl(state: ServiceState): string {
  return describeWebManagementUrl({ openUrl: serviceOpenUrl(state), tokenGenerated: state.tokenGenerated, url: state.url });
}

async function openManagementUrl(state: ServiceState): Promise<void> {
  try {
    await openSystemExternal(serviceOpenUrl(state));
    process.stdout.write(`Opened LLMR management UI at ${describeServiceUrl(state)}\n`);
  } catch (error) {
    process.stderr.write(`Failed to open browser: ${formatError(error)}\n`);
    process.stdout.write(`LLMR management UI is available at ${describeServiceUrl(state)}\n`);
  }
}

function serviceChildEnv(serviceToken: string): NodeJS.ProcessEnv {
  const env = { ...process.env };
  env[serviceInstanceTokenEnv] = serviceToken;
  if (process.versions.electron) {
    env.ELECTRON_RUN_AS_NODE = "1";
  } else {
    delete env.ELECTRON_RUN_AS_NODE;
  }
  return env;
}

async function runWebServer(options: WebCliOptions): Promise<void> {
  const runtime = await startWebManagementServer({
    allowRemote: options.allowRemote,
    host: options.host,
    open: options.open,
    port: options.port,
    startGateway: options.startGateway,
    supervisorApiHost: options.supervisorApiHost,
    supervisorApiPort: options.supervisorApiPort
  });
  if (options.daemonChild) {
    const serviceToken = process.env[serviceInstanceTokenEnv]?.trim() || undefined;
    writeServiceState({
      authToken: runtime.authToken,
      ...(options.host ? { host: options.host } : {}),
      pid: process.pid,
      profileManaged: options.profileManaged,
      ...(serviceToken ? { serviceToken } : {}),
      startedAt: new Date().toISOString(),
      startGateway: options.startGateway,
      ...(runtime.supervisorApi ? { supervisorApi: runtime.supervisorApi } : {}),
      tokenGenerated: runtime.tokenGenerated,
      url: runtime.url
    });
  }
  process.stdout.write(`LLMR web management is running at ${describeWebManagementUrl(runtime)}\n`);
  writeAppsGatewaySupervisorApiStart(runtime.supervisorApi);

  let closing = false;
  let profileLeaseMonitor: NodeJS.Timeout | undefined;
  let profileGatewayIdleSince: number | undefined;
  const shutdown = (signal: NodeJS.Signals) => {
    if (closing) {
      return;
    }
    closing = true;
    if (profileLeaseMonitor) {
      clearInterval(profileLeaseMonitor);
    }
    void runtime.close().finally(() => {
      if (options.daemonChild) {
        clearServiceState(process.pid);
      }
      process.exit(signal === "SIGINT" ? 130 : 143);
    });
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
  if (options.daemonChild && options.profileManaged) {
    profileLeaseMonitor = setInterval(() => {
      const state = readServiceState();
      if (!state || state.pid !== process.pid || !state.profileManaged) {
        if (profileLeaseMonitor) {
          clearInterval(profileLeaseMonitor);
          profileLeaseMonitor = undefined;
        }
        return;
      }
      if (activeProfileGatewayLeaseCount() > 0) {
        profileGatewayIdleSince = undefined;
        return;
      }
      profileGatewayIdleSince ??= Date.now();
      if (Date.now() - profileGatewayIdleSince >= profileGatewayIdleGraceMs) {
        shutdown("SIGTERM");
      }
    }, profileGatewayLeasePollMs);
    profileLeaseMonitor.unref?.();
  }
  await new Promise(() => undefined);
}

async function stopService(): Promise<void> {
  const state = readServiceState();
  if (!state) {
    process.stdout.write("LLMR service is not running.\n");
    return;
  }
  const verification = await verifyServiceState(state);
  if (!verification.ok) {
    clearServiceState(state.pid);
    process.stdout.write("LLMR service is not running.\n");
    return;
  }

  await callServiceRpc(state, "quitApp");
  const stopped = verification.trustedPid
    ? await waitForProcessExit(state.pid, serviceStopTimeoutMs)
    : await waitForServiceUnavailable(state, serviceStopTimeoutMs);
  if (!stopped) {
    throw new Error(`LLMR service did not stop within ${serviceStopTimeoutMs}ms.`);
  }
  clearServiceState(state.pid);
  process.stdout.write("LLMR service stopped.\n");
}

function printHelp(exitCode: number): void {
  const command = cliCommandName();
  const output = [
    "Usage:",
    `  ${command} start [--daemon] [--host <host>] [--allow-remote] [--port <port>] [--open|--no-open] [--gateway|--no-gateway]`,
    `  ${command} ui [--daemon] [--host <host>] [--allow-remote] [--port <port>] [--open|--no-open] [--gateway|--no-gateway]`,
    `  ${command} serve [--daemon] [--host <host>] [--allow-remote] [--port <port>] [--open|--no-open] [--gateway|--no-gateway] [--supervisor-api-port <port>] [--supervisor-api-host <host>]`,
    `  ${command} stop`,
    `  ${command} apps-gateway-supervisor --llmr-url <url> --state-dir <dir> [--token-file <path>] [--claude <path>] [--allow-http]`,
    `  ${command} <profile-name-or-id> [cli|app] [-- <agent args>]`,
    `  ${command} --version`,
    "",
    "Notes:",
    `  ${command} web is an alias for ${command} serve.`,
    "  --cli and --app are alternatives to the positional profile surface.",
    "  Put agent-specific arguments after --.",
    "",
    "Examples:",
    `  ${command} start`,
    `  ${command} ui`,
    `  ${command} serve --no-open`,
    `  ${command} stop`,
    `  ${command} <profile>`,
    `  ${command} <profile> -- --model gpt-5-codex`,
    `  ${command} <profile> app`
  ].join("\n");
  const stream = exitCode === 0 ? process.stdout : process.stderr;
  stream.write(`${output}\n`);
  process.exitCode = exitCode;
}

function printStartHelp(exitCode: number): void {
  const command = cliCommandName();
  const output = [
    "Usage:",
    `  ${command} start [--daemon] [--host <host>] [--allow-remote] [--port <port>] [--open|--no-open] [--gateway|--no-gateway]`,
    "",
    "Options:",
    "  --daemon         Run the management server in the background (default for start).",
    "  --host <host>    Management server host. Defaults to LLMR_WEB_HOST or 127.0.0.1.",
    "  --allow-remote   Allow a --host that is not localhost, 127.0.0.1 or ::1.",
    "  --port <port>    Management server port. Defaults to LLMR_WEB_PORT or 3458.",
    "  --open           Open the management page in the default browser.",
    "  --no-open        Do not open the management page.",
    "  --gateway        Start the configured model gateway (default).",
    "  --no-gateway     Start only the web management server.",
    "",
    "Environment:",
    "  LLMR_WEB_HOST        Default management server host.",
    "  LLMR_WEB_PORT        Default management server port.",
    "  LLMR_WEB_AUTH_TOKEN  Use this token for management UI and RPC authentication. At least 32 characters."
  ].join("\n");
  const stream = exitCode === 0 ? process.stdout : process.stderr;
  stream.write(`${output}\n`);
  process.exitCode = exitCode;
}

function printUiHelp(exitCode: number): void {
  const command = cliCommandName();
  const output = [
    "Usage:",
    `  ${command} ui [--daemon] [--host <host>] [--allow-remote] [--port <port>] [--open|--no-open] [--gateway|--no-gateway]`,
    "",
    "Starts the background LLMR service if needed and opens the management UI in the default browser.",
    "",
    "Options:",
    "  --daemon         Run the management server in the background (default for ui).",
    "  --host <host>    Management server host. Defaults to LLMR_WEB_HOST or 127.0.0.1.",
    "  --allow-remote   Allow a --host that is not localhost, 127.0.0.1 or ::1.",
    "  --port <port>    Management server port. Defaults to LLMR_WEB_PORT or 3458.",
    "  --open           Open the management page (default).",
    "  --no-open        Start or find the service and print the management URL without opening a browser.",
    "  --gateway        Start the configured model gateway (default).",
    "  --no-gateway     Start only the web management server when the service is not already running.",
    "",
    "Environment:",
    "  LLMR_WEB_HOST        Default management server host.",
    "  LLMR_WEB_PORT        Default management server port.",
    "  LLMR_WEB_AUTH_TOKEN  Use this token for management UI and RPC authentication. At least 32 characters."
  ].join("\n");
  const stream = exitCode === 0 ? process.stdout : process.stderr;
  stream.write(`${output}\n`);
  process.exitCode = exitCode;
}

function printStopHelp(exitCode: number): void {
  const command = cliCommandName();
  const output = [
    "Usage:",
    `  ${command} stop`,
    "",
    `Stops the background LLMR service started by \`${command} start\`.`
  ].join("\n");
  const stream = exitCode === 0 ? process.stdout : process.stderr;
  stream.write(`${output}\n`);
  process.exitCode = exitCode;
}

function printWebHelp(exitCode: number): void {
  const command = cliCommandName();
  const output = [
    "Usage:",
    `  ${command} serve [--daemon] [--host <host>] [--allow-remote] [--port <port>] [--open|--no-open] [--gateway|--no-gateway] [--supervisor-api-port <port>] [--supervisor-api-host <host>]`,
    "",
    `Runs in the foreground by default. ${command} web is an alias.`,
    "",
    "Options:",
    "  --daemon         Start the management server in the background instead of the foreground.",
    "  --host <host>    Management server host. Defaults to LLMR_WEB_HOST or 127.0.0.1.",
    "  --allow-remote   Allow a --host that is not localhost, 127.0.0.1 or ::1.",
    "  --port <port>    Management server port. Defaults to LLMR_WEB_PORT or 3458.",
    "  --open           Open the management page in the default browser.",
    "  --no-open        Do not open the management page (default).",
    "  --gateway        Start the configured model gateway (default).",
    "  --no-gateway     Start only the web management server.",
    "  --supervisor-api-port <port>  Open the supervisor API, which supervisors of remote gateways poll, on this port.",
    "                                Off unless given. Defaults to LLMR_SUPERVISOR_API_PORT.",
    "  --supervisor-api-host <host>  The supervisor API's host. Defaults to LLMR_SUPERVISOR_API_HOST or 127.0.0.1.",
    "",
    "Environment:",
    "  LLMR_WEB_HOST        Default management server host.",
    "  LLMR_WEB_PORT        Default management server port.",
    "  LLMR_WEB_AUTH_TOKEN  Use this token for management UI and RPC authentication. At least 32 characters.",
    "  LLMR_SUPERVISOR_API_PORT  Default supervisor API port. Unset, the supervisor API is off.",
    "  LLMR_SUPERVISOR_API_HOST  Default supervisor API host."
  ].join("\n");
  const stream = exitCode === 0 ? process.stdout : process.stderr;
  stream.write(`${output}\n`);
  process.exitCode = exitCode;
}

function cliCommandName(): string {
  const configured = process.env.LLMR_CLI_COMMAND_NAME?.trim();
  return configured && /^[A-Za-z0-9._-]+$/.test(configured)
    ? configured
    : defaultCliCommandName;
}

function readServiceState(): ServiceState | undefined {
  return readServiceStateFile(serviceStateFile());
}

function writeServiceState(state: ServiceState): void {
  writeServiceStateFile(state, serviceStateFile());
}

function clearServiceState(pid?: number): void {
  const state = readServiceState();
  if (pid !== undefined && state && state.pid !== pid) {
    return;
  }
  try {
    unlinkSync(serviceStateFile());
  } catch {
    // Stale state cleanup is best effort.
  }
}

function serviceStateFile(): string {
  return path.join(CONFIGDIR, serviceStateFileName);
}

type ProfileGatewayLease = {
  release: () => void;
};

function acquireManagedProfileGatewayLease(): ProfileGatewayLease | undefined {
  const state = readServiceState();
  return state?.profileManaged && isProcessRunning(state.pid)
    ? createProfileGatewayLease()
    : undefined;
}

function createProfileGatewayLease(): ProfileGatewayLease {
  const dir = profileGatewayLeaseDir();
  mkdirSync(dir, { mode: 0o700, recursive: true });
  const file = path.join(dir, `${process.pid}-${randomBytes(12).toString("hex")}.json`);
  writeFileSync(file, `${JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() })}\n`, {
    encoding: "utf8",
    flag: "wx",
    mode: 0o600
  });
  let released = false;
  return {
    release: () => {
      if (released) {
        return;
      }
      released = true;
      try {
        unlinkSync(file);
      } catch {
        // The service also removes stale leases after an abnormal client exit.
      }
    }
  };
}

function activeProfileGatewayLeaseCount(): number {
  let entries: string[];
  try {
    entries = readdirSync(profileGatewayLeaseDir());
  } catch {
    return 0;
  }
  let active = 0;
  for (const entry of entries) {
    const file = path.join(profileGatewayLeaseDir(), entry);
    const lease = readJsonRecord(file);
    const pid = Number(lease?.pid);
    if (!Number.isInteger(pid) || pid <= 0 || !isProcessRunning(pid)) {
      try {
        unlinkSync(file);
      } catch {
        // Stale lease cleanup is best effort.
      }
      continue;
    }
    active += 1;
  }
  return active;
}

function profileGatewayLeaseDir(): string {
  return path.join(CONFIGDIR, profileGatewayLeaseDirName);
}

async function acquireServiceStartLock(): Promise<() => void> {
  const file = path.join(CONFIGDIR, serviceStartLockFileName);
  const token = randomBytes(16).toString("hex");
  const deadline = Date.now() + serviceStartTimeoutMs + 5_000;
  mkdirSync(path.dirname(file), { recursive: true });

  while (Date.now() < deadline) {
    try {
      writeFileSync(file, `${JSON.stringify({ pid: process.pid, token })}\n`, {
        encoding: "utf8",
        flag: "wx",
        mode: 0o600
      });
      return () => {
        const lock = readJsonRecord(file);
        if (lock?.token !== token) {
          return;
        }
        try {
          unlinkSync(file);
        } catch {
          // Lock release is best effort; stale owners are cleaned below.
        }
      };
    } catch (error) {
      const code = errorCode(error);
      if (code !== "EEXIST") {
        throw error;
      }
      const lock = readJsonRecord(file);
      const ownerPid = Number(lock?.pid);
      if (!Number.isInteger(ownerPid) || ownerPid <= 0 || !isProcessRunning(ownerPid)) {
        try {
          unlinkSync(file);
        } catch {
          // Another starter may have replaced the lock; retry normally.
        }
        continue;
      }
      await delay(100);
    }
  }
  throw new Error(`Timed out waiting for the LLMR service startup lock after ${serviceStartTimeoutMs + 5_000}ms.`);
}

function readJsonRecord(file: string): Record<string, unknown> | undefined {
  try {
    const value = JSON.parse(readFileSync(file, "utf8")) as unknown;
    return typeof value === "object" && value !== null && !Array.isArray(value)
      ? value as Record<string, unknown>
      : undefined;
  } catch {
    return undefined;
  }
}

function errorCode(error: unknown): string | undefined {
  return typeof error === "object" && error !== null && "code" in error && typeof error.code === "string"
    ? error.code
    : undefined;
}

function currentCliScript(): string {
  return __filename;
}

async function waitForServiceState(pid: number | undefined, timeoutMs: number): Promise<ServiceState | undefined> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    const state = readServiceState();
    if (state && (!pid || state.pid === pid) && (await verifyServiceState(state)).ok) {
      return state;
    }
    await delay(150);
  }
  return undefined;
}

async function waitForProcessExit(pid: number, timeoutMs: number): Promise<boolean> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (!isProcessRunning(pid)) {
      return true;
    }
    await delay(150);
  }
  return !isProcessRunning(pid);
}

function isProcessRunning(pid: number | undefined): boolean {
  if (!pid || pid <= 0) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? (error as { code?: unknown }).code : undefined;
    return code === "EPERM";
  }
}

type ServiceStateVerification =
  | { ok: true; trustedPid: boolean }
  | { ok: false };

type ServiceIdentity = {
  pid?: unknown;
  serviceTokenConfigured?: unknown;
  serviceTokenMatches?: unknown;
};

async function verifyServiceState(state: ServiceState): Promise<ServiceStateVerification> {
  if (!isProcessRunning(state.pid)) {
    return { ok: false };
  }

  if (state.serviceToken) {
    const identity = await callServiceRpc<ServiceIdentity>(state, "getServiceIdentity", [state.serviceToken]).catch(() => undefined);
    if (identity?.serviceTokenMatches === true && Number(identity.pid) === state.pid) {
      return { ok: true, trustedPid: true };
    }
    return { ok: false };
  }

  const appInfo = await callServiceRpc<{ name?: unknown }>(state, "getAppInfo").catch(() => undefined);
  return appInfo?.name === APP_NAME
    ? { ok: true, trustedPid: false }
    : { ok: false };
}

async function waitForServiceUnavailable(state: ServiceState, timeoutMs: number): Promise<boolean> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    const appInfo = await callServiceRpc<{ name?: unknown }>(state, "getAppInfo").catch(() => undefined);
    if (appInfo?.name !== APP_NAME) {
      return true;
    }
    await delay(150);
  }
  const appInfo = await callServiceRpc<{ name?: unknown }>(state, "getAppInfo").catch(() => undefined);
  return appInfo?.name !== APP_NAME;
}

async function callServiceRpc<T>(state: ServiceState, method: string, args: unknown[] = [], timeoutMs = serviceRpcTimeoutMs): Promise<T> {
  const endpoint = serviceRpcEndpoint(state.url);
  const authToken = serviceAuthToken(state);
  if (!endpoint || !authToken) {
    throw new Error("LLMR service state does not include a usable management URL.");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(endpoint, {
      body: JSON.stringify({ args, method }),
      headers: {
        "content-type": "application/json",
        [webAuthHeader]: authToken
      },
      method: "POST",
      signal: controller.signal
    });
    const payload = await response.json().catch(() => undefined) as { ok?: boolean; value?: T } | undefined;
    if (!response.ok || !payload?.ok) {
      throw new Error(`LLMR service RPC ${method} failed with HTTP ${response.status}`);
    }
    return payload.value as T;
  } finally {
    clearTimeout(timer);
  }
}

function serviceRpcEndpoint(url: string): string | undefined {
  try {
    const parsed = new URL(url);
    return `${parsed.origin}/api/llmr/rpc`;
  } catch {
    return undefined;
  }
}

function generateServiceToken(): string {
  return randomBytes(32).toString("base64url");
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function requiredArg(value: string | undefined, option: string): string {
  if (!value?.trim()) {
    throw new Error(`${option} requires a value.`);
  }
  return value.trim();
}

function parsePort(value: string): number {
  const port = Number(value);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`Invalid port: ${value}`);
  }
  return port;
}

function parseFlagPort(value: string, flag: string): number {
  const port = Number(value);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`${flag} must be a port from 1 to 65535, not ${value}.`);
  }
  return port;
}

function waitForChild(child: ReturnType<typeof spawn>): Promise<number> {
  return new Promise((resolve) => {
    child.on("exit", (code, signal) => resolve(code ?? (signal === "SIGINT" ? 130 : 1)));
    child.on("error", (error) => {
      process.stderr.write(`${formatError(error)}\n`);
      resolve(1);
    });
  });
}

function waitForImmediateSpawnError(child: ReturnType<typeof spawn>, timeoutMs: number): Promise<string | undefined> {
  return new Promise((resolve) => {
    let settled = false;
    let timer: NodeJS.Timeout | undefined;
    const finish = (message: string | undefined) => {
      if (settled) {
        return;
      }
      settled = true;
      if (timer) {
        clearTimeout(timer);
      }
      child.off("error", onError);
      child.off("spawn", onSpawn);
      resolve(message);
    };
    const onError = (error: Error) => finish(formatError(error));
    const onSpawn = () => finish(undefined);
    child.once("error", onError);
    child.once("spawn", onSpawn);
    timer = setTimeout(() => finish(undefined), timeoutMs);
    timer.unref?.();
  });
}

function formatError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

main().catch((error) => {
  process.stderr.write(`${formatError(error)}\n`);
  process.exitCode = 1;
});
