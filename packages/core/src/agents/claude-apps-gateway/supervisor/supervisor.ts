import type { ChildProcess } from "node:child_process";
import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { appsGatewayDocumentNeedsLoopback, renderAppsGatewayConfig, type AppsGatewayDocument } from "@llmr/core/agents/claude-apps-gateway/supervisor/document";
import {
  appsGatewayEnv,
  findAppsGatewayBinary,
  spawnAppsGateway,
  trimAppsGatewayLog,
  type OwnedAppsGateway
} from "@llmr/core/agents/claude-apps-gateway/supervisor/gateway-process";
import { claimAppsGateway, recordAppsGatewayProcess, releaseAppsGateway, type Marker } from "@llmr/core/agents/claude-apps-gateway/supervisor/ownership";
import { findGatewayProcesses, isGatewayProcess, isSameProcess, readProcessIdentity } from "@llmr/core/agents/claude-apps-gateway/supervisor/process-identity";
import { readActiveAppsGatewayVersion, recordAppsGatewayEvent } from "@llmr/core/agents/claude-apps-gateway/supervisor/versions";
import { loadAppConfig } from "@llmr/core/config/config";
import { loadPersistedApiKeys, loadPersistedSecret } from "@llmr/core/config/config-repository";
import type { AppsGatewayActor, AppsGatewayEvent, AppsGatewayProcess } from "@llmr/core/contracts/app";
import { publicGatewayEndpoint } from "@llmr/core/gateway/existing-gateway-probe";

export type AppsGatewaySupervisorTimings = { readinessLimitMs: number; readinessPollMs: number; stopLimitMs: number };

export type AppsGatewaySupervisor = {
  snapshot(): AppsGatewayProcess;
  start(actor?: AppsGatewayActor): Promise<void>;
  stop(options?: { actor?: AppsGatewayActor; leaveRunning?: boolean }): Promise<void>;
};

type Held = { pid: number; start: string };

// The stop limit is the gateway's own 25 s drain plus 5 s.
const defaultTimings: AppsGatewaySupervisorTimings = { readinessLimitMs: 30_000, readinessPollMs: 100, stopLimitMs: 30_000 };
const readinessPaths = ["/healthz", "/readyz", "/.well-known/oauth-authorization-server"];
const forwarderKeyGone = "The API key this gateway forwards with was deleted.";
const stopPollMs = 20;
const ownActor: AppsGatewayActor = { kind: "supervisor" };

// A start that cannot go on, with the reason its event records. Any other error is a fault and propagates.
class StartRefused extends Error {}

function baseUrl(listen: AppsGatewayDocument["listen"]): string {
  return `http://${listen.host.includes(":") ? `[${listen.host}]` : listen.host}:${listen.port}`;
}

function portAccepts(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ host, port, timeout: 1000 });
    const done = (accepts: boolean) => {
      socket.destroy();
      resolve(accepts);
    };
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
    socket.once("timeout", () => done(false));
  });
}

async function answers(url: string, timeoutMs: number): Promise<boolean> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    await response.arrayBuffer();
    return response.ok;
  } catch {
    return false;
  }
}

// The values the rendered file's ${VAR} names stand for. An llmr upstream's key is read from the API keys at each start.
async function readGatewaySecrets(gateway: OwnedAppsGateway, envNames: Record<string, string>): Promise<Record<string, string>> {
  const secrets: Record<string, string> = {};
  for (const [name, ref] of Object.entries(envNames)) {
    const value = ref === "forwarder-key"
      ? (await loadPersistedApiKeys()).find((key) => key.id === gateway.forwarderKeyId)?.key
      : await loadPersistedSecret(ref);
    if (value === undefined) throw new StartRefused(ref === "forwarder-key" ? forwarderKeyGone : `The secret behind ${name} is missing.`);
    secrets[name] = value;
  }
  return secrets;
}

export function createAppsGatewaySupervisor(
  gateway: OwnedAppsGateway,
  options: { timings?: Partial<AppsGatewaySupervisorTimings> } = {}
): AppsGatewaySupervisor {
  const timings = { ...defaultTimings, ...options.timings };
  const configFile = path.join(gateway.stateDir, "gateway.yaml");
  let state: AppsGatewayProcess = { restarts: 0, since: Date.now(), state: "stopped" };
  let held: Held | undefined;
  let inFlight: Promise<void> | undefined;
  let lastExit: { code: number | null; signal: string | null } | undefined;

  function setState(next: "starting" | "running" | "stopped" | "crashed", pid?: number) {
    const restarts = "restarts" in state ? state.restarts : 0;
    state = { restarts, since: Date.now(), state: next, ...(lastExit ? { lastExit } : {}), ...(pid === undefined ? {} : { pid }) };
  }

  function record(action: AppsGatewayEvent["action"], actor: AppsGatewayActor, outcome: string, version?: number): Promise<void> {
    return recordAppsGatewayEvent(gateway.id, { action, actor, at: new Date().toISOString(), outcome, ...(version === undefined ? {} : { version }) });
  }

  // A marker names a gateway only when its pid, start time and command line still match. Otherwise look for one,
  // because an owner that died between its spawn and its record left a gateway the row does not name.
  function liveGateways(marker: Marker | undefined): Held[] {
    if (marker?.gatewayPid !== undefined && marker.gatewayStart !== undefined && isGatewayProcess(marker.gatewayPid, marker.gatewayStart, configFile)) {
      return [{ pid: marker.gatewayPid, start: marker.gatewayStart }];
    }
    return findGatewayProcesses(configFile);
  }

  async function adopt(found: Held, actor: AppsGatewayActor): Promise<void> {
    await recordAppsGatewayProcess(gateway.id, found.pid, found.start);
    held = found;
    setState("running", found.pid);
    await record("adopt", actor, `Adopted the running gateway, pid ${found.pid}.`);
  }

  async function waitForIdentity(child: ChildProcess, failed: () => string | undefined, deadline: number): Promise<Held> {
    // Until exec runs, the child shows its parent's command line, so only a gateway command line is recorded.
    while (!failed() && Date.now() < deadline) {
      const identity = child.pid === undefined ? undefined : readProcessIdentity(child.pid);
      if (identity && isGatewayProcess(identity.pid, identity.start, configFile)) return { pid: identity.pid, start: identity.start };
      await delay(timings.readinessPollMs);
    }
    throw new StartRefused(failed() ?? "The gateway process could not be identified.");
  }

  async function waitForReady(listen: AppsGatewayDocument["listen"], failed: () => string | undefined, deadline: number): Promise<void> {
    const base = baseUrl(listen);
    for (const readinessPath of readinessPaths) {
      while (!(await answers(`${base}${readinessPath}`, Math.max(1, deadline - Date.now())))) {
        if (failed()) throw new StartRefused(failed());
        if (Date.now() >= deadline) throw new StartRefused(`The gateway did not answer ${readinessPath} within ${timings.readinessLimitMs} ms.`);
        await delay(timings.readinessPollMs);
      }
    }
  }

  async function spawnGateway(actor: AppsGatewayActor): Promise<void> {
    const binary = findAppsGatewayBinary(gateway);
    if (!binary) throw new StartRefused("No claude command was found, on PATH or in ~/.local/bin.");
    const version = await readActiveAppsGatewayVersion(gateway.id);
    if (!version) throw new StartRefused("This gateway has no active version.");
    const { listen, upstream } = version.document;
    if (await portAccepts(listen.host, listen.port)) throw new StartRefused(`The port ${listen.port} is in use by another process.`);
    const llmrBaseUrl = upstream.kind === "llmr" ? publicGatewayEndpoint(await loadAppConfig()) : undefined;
    const { envNames, yaml } = renderAppsGatewayConfig(version.document, { llmrBaseUrl });
    const secrets = await readGatewaySecrets(gateway, envNames);
    const env = appsGatewayEnv(gateway, secrets, process.env, { loopback: appsGatewayDocumentNeedsLoopback(version.document, { llmrBaseUrl }) });
    mkdirSync(gateway.stateDir, { mode: 0o700, recursive: true });
    writeFileSync(configFile, yaml, { mode: 0o600 });
    chmodSync(configFile, 0o600);
    trimAppsGatewayLog(gateway.stateDir);

    setState("starting");
    const child = spawnAppsGateway(binary, gateway, env, configFile);
    child.unref();
    let failure: string | undefined;
    child.once("error", (error) => {
      failure ??= `The gateway could not be started: ${error.message}`;
    });
    child.once("exit", (code, signal) => {
      failure ??= `The gateway exited with ${signal ?? `code ${code}`}.`;
      lastExit = { code, signal };
    });
    const failed = () => failure;
    const deadline = Date.now() + timings.readinessLimitMs;
    held = await waitForIdentity(child, failed, deadline);
    await recordAppsGatewayProcess(gateway.id, held.pid, held.start);
    setState("starting", held.pid);
    await waitForReady(listen, failed, deadline);
    // Written only once the gateway is ready on this file. Phase 4a never starts from it.
    writeFileSync(path.join(gateway.stateDir, "gateway.last-good.yaml"), yaml, { mode: 0o600 });
    setState("running", held.pid);
    await record("start", actor, `Running, pid ${held.pid}.`, version.number);
  }

  async function runStart(actor: AppsGatewayActor): Promise<void> {
    if (process.platform === "win32") {
      state = { state: "unsupported" };
      return;
    }
    if (state.state === "running" && held && isGatewayProcess(held.pid, held.start, configFile)) return;
    const claim = await claimAppsGateway(gateway.id);
    if (!claim.owned) {
      state = { ownerPid: claim.by.ownerPid, state: "owned-elsewhere" };
      return;
    }
    try {
      const found = liveGateways(claim.previous);
      if (found.length > 1) {
        throw new StartRefused(`${found.length} gateway processes run this config file (pids ${found.map(({ pid }) => pid).join(", ")}). None was signalled.`);
      }
      if (found.length === 1) return await adopt(found[0], actor);
      await spawnGateway(actor);
    } catch (error) {
      setState("crashed");
      if (!(error instanceof StartRefused)) throw error;
      await record("start", actor, error.message, gateway.activeVersion);
    }
  }

  // Each signal follows a read of the pid's start time and command line in the same step.
  async function end(target: Held): Promise<void> {
    for (const signal of ["SIGTERM", "SIGKILL"] as const) {
      if (!isGatewayProcess(target.pid, target.start, configFile)) return;
      process.kill(target.pid, signal);
      const deadline = Date.now() + timings.stopLimitMs;
      while (isSameProcess(target.pid, target.start) && Date.now() < deadline) await delay(stopPollMs);
    }
    if (isSameProcess(target.pid, target.start)) throw new Error(`The gateway, pid ${target.pid}, did not end after SIGKILL.`);
  }

  async function runStop(actor: AppsGatewayActor, leaveRunning: boolean): Promise<void> {
    if (process.platform === "win32") return;
    if (leaveRunning) {
      const pid = held?.pid;
      held = undefined;
      setState("stopped");
      await record("stop", actor, pid === undefined ? "Left as it was." : `Left running, pid ${pid}.`);
      return;
    }
    const claim = await claimAppsGateway(gateway.id);
    if (!claim.owned) {
      state = { ownerPid: claim.by.ownerPid, state: "owned-elsewhere" };
      return;
    }
    const targets = held ? [held, ...liveGateways(claim.previous).filter(({ pid }) => pid !== held?.pid)] : liveGateways(claim.previous);
    held = undefined;
    for (const target of targets) await end(target);
    await releaseAppsGateway(gateway.id);
    setState("stopped");
    await record("stop", actor, targets.length === 0 ? "No gateway was running." : `Stopped pid ${targets.map(({ pid }) => pid).join(", ")}.`);
  }

  return {
    snapshot: () => ({ ...state }),
    start(actor = ownActor) {
      inFlight ??= runStart(actor).finally(() => {
        inFlight = undefined;
      });
      return inFlight;
    },
    async stop({ actor = ownActor, leaveRunning = false } = {}) {
      await inFlight?.catch(() => {});
      await runStop(actor, leaveRunning);
    }
  };
}
