import type { ChildProcess } from "node:child_process";
import { chmodSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { appsGatewayDocumentNeedsLoopback, isAppsGatewayEnvRef, renderAppsGatewayConfig } from "@llmr/core/agents/claude-apps-gateway/supervisor/document";
import {
  appsGatewayBinaryMissing,
  appsGatewayEnv,
  appsGatewayFailureLines,
  appsGatewayFiles,
  findAppsGatewayBinary,
  spawnAppsGateway,
  trimAppsGatewayLog,
  type OwnedAppsGateway
} from "@llmr/core/agents/claude-apps-gateway/supervisor/gateway-process";
import {
  claimAppsGateway,
  type Marker,
  readAppsGatewayOwner,
  recordAppsGatewayProcess,
  recordAppsGatewaySpawn,
  releaseAppsGateway
} from "@llmr/core/agents/claude-apps-gateway/supervisor/ownership";
import { findGatewayProcesses, isGatewayProcess, isSameProcess, readProcessIdentity } from "@llmr/core/agents/claude-apps-gateway/supervisor/process-identity";
import { type AppsGatewayTrialResult, endAppsGatewayTrials, trialAppsGateway } from "@llmr/core/agents/claude-apps-gateway/supervisor/trial";
import {
  readActiveAppsGatewayVersion,
  readAppsGatewayCandidateNumber,
  recordAppsGatewayEvent,
  returnAppsGatewayDraft
} from "@llmr/core/agents/claude-apps-gateway/supervisor/versions";
import { loadAppConfig } from "@llmr/core/config/config";
import { loadPersistedApiKeys, loadPersistedSecret } from "@llmr/core/config/config-repository";
import type { AppsGatewayActor, AppsGatewayDocument, AppsGatewayEvent, AppsGatewayProcess } from "@llmr/core/contracts/app";
import { publicGatewayEndpoint } from "@llmr/core/gateway/existing-gateway-probe";

export type AppsGatewaySupervisorTimings = {
  adoptedPollMs: number;
  backoffBaseMs: number;
  backoffMaxMs: number;
  backoffResetMs: number;
  // Called right before each spawn of the live gateway (not a trial's), once its config file and the marker are written. For tests.
  beforeSpawn?: () => Promise<void> | void;
  drainMarginMs: number;
  logTrimMs: number;
  pollMs: number;
  readinessLimitMs: number;
  // Set, it replaces the wait for a process to drain.
  stopLimitMs?: number;
};

// A publish's handle, inside its queued act. `process()` reads the supervisor's state; called first, it is what the act's
// claim left. The swap keeps the claim, and restores the active version when the candidate is not ready. `recover` ends a
// held process unless the marker vouches for it as the active version, then starts the active version, with the restart
// backoff when it cannot.
export type AppsGatewayPublishHandle = {
  process(): AppsGatewayProcess;
  recover(): Promise<void>;
  swap(candidate: AppsGatewayStartable, active: AppsGatewayStartable): Promise<AppsGatewaySwapResult>;
  trial(version: Pick<AppsGatewayStartable, "document">): Promise<AppsGatewayTrialResult>;
};
export type AppsGatewayStartable = { document: AppsGatewayDocument; number: number };
// `started` is the start's sentence, naming the binary, and a restore has none when the old process was never touched.
// `lines` are the candidate's, `restoreLines` the active version's.
export type AppsGatewaySwapResult =
  | { outcome: "ready"; started: string }
  | { lines: string[]; outcome: "restored"; started?: string }
  | { lines: string[]; outcome: "not-restored"; restoreLines: string[] };

export type AppsGatewaySupervisor = {
  // Runs `run` as one act of the queue, so no start or stop runs during it. The act claims the row first, adopts a
  // process the marker vouches for when it holds none, and lets the row go when it ends with the gateway stopped.
  publish<T>(run: (handle: AppsGatewayPublishHandle) => Promise<T>): Promise<T>;
  snapshot(): Promise<AppsGatewayProcess>;
  // Each resolves with the state its act left, so a caller never reads a refusal from a later snapshot.
  start(actor?: AppsGatewayActor): Promise<AppsGatewayProcess>;
  stop(options?: { actor?: AppsGatewayActor; leaveRunning?: boolean }): Promise<AppsGatewayProcess>;
};

type Held = { pid: number; start: string };
// What prepareSpawn found: the refusals before any file, marker or signal are behind it. `values` are keyed by the ${VAR}
// name each fills.
type Prepared = { binary: string; env: NodeJS.ProcessEnv; missing?: string; values: Record<string, string>; yaml: string };

export const defaultAppsGatewayTimings: AppsGatewaySupervisorTimings = {
  adoptedPollMs: 2_000,
  backoffBaseMs: 1_000,
  backoffMaxMs: 30_000,
  backoffResetMs: 60_000,
  drainMarginMs: 5_000,
  logTrimMs: 60_000,
  pollMs: 100,
  readinessLimitMs: 30_000
};
// The longest drain a version can set, for a process whose own drain is unknown.
const maxDrainMs = 120_000;
const readinessPaths = ["/healthz", "/readyz", "/.well-known/oauth-authorization-server"];
const forwarderKeyGone = "The API key this gateway forwards with was deleted.";
const ownActor: AppsGatewayActor = { kind: "supervisor" };

// A start that cannot go on, with the reason its event records, and not tried again. Any other error is a fault.
class StartRefused extends Error {}
// A gateway that was spawned and failed. Unlike a refusal before the spawn, it is tried again after the backoff.
class GatewayFailed extends StartRefused {
  constructor(message: string, readonly lines: string[]) {
    super(message);
  }
}

// How long a process is given to exit after SIGTERM: its own drain and a margin, or the longest drain when it is unknown.
export function appsGatewayStopWaitMs(timings: Pick<AppsGatewaySupervisorTimings, "drainMarginMs" | "stopLimitMs">, drainSeconds?: number): number {
  return timings.stopLimitMs ?? (drainSeconds === undefined ? maxDrainMs : drainSeconds * 1000) + timings.drainMarginMs;
}

// The drain the marker gives a process it names. A marker that names no pid was written for a spawn, so the process found
// may be the one it replaces, whose drain is unknown.
function markedDrain(marker: Marker | undefined, target: Held): number | undefined {
  return marker?.gatewayPid === target.pid ? marker.drainSeconds : undefined;
}

// The marker vouches for a process only when it names its pid and the active version.
function vouches(marker: Marker | undefined, target: Held, activeVersion: number | undefined): boolean {
  return marker?.gatewayPid === target.pid && marker.gatewayStart === target.start && marker.version !== undefined && marker.version === activeVersion;
}

// What a gateway is with no supervisor in this process holding it. Claims nothing and writes nothing.
export async function readUnwatchedAppsGateway(gatewayId: string, configFile: string): Promise<AppsGatewayProcess> {
  const owner = await readAppsGatewayOwner(gatewayId);
  if (owner && isSameProcess(owner.ownerPid, owner.ownerStart)) return { ownerPid: owner.ownerPid, state: "owned-elsewhere" };
  // The marker's start is no time on Linux, so the read's time is the since.
  const since = Date.now();
  const pid = owner?.gatewayPid;
  if (pid !== undefined && owner?.gatewayStart !== undefined && owner.version !== undefined && isGatewayProcess(pid, owner.gatewayStart, configFile)) {
    const active = await readActiveAppsGatewayVersion(gatewayId).catch((error) => {
      console.warn(`[apps-gateway] Gateway ${gatewayId} reads as stopped, because its active version cannot be read: ${error instanceof Error ? error.message : String(error)}`);
      return undefined;
    });
    if (vouches(owner, { pid, start: owner.gatewayStart }, active?.number)) return { pid, restarts: 0, since, state: "running", unwatched: true };
  }
  return { restarts: 0, since, state: "stopped" };
}

// A gateway listening on every address is asked on loopback.
export function appsGatewayLocalUrl(listen: AppsGatewayDocument["listen"]): string {
  const host = listen.host === "0.0.0.0" || listen.host === "::" ? "127.0.0.1" : listen.host;
  return `http://${host.includes(":") ? `[${host}]` : host}:${listen.port}`;
}

export function portAccepts(host: string, port: number): Promise<boolean> {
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

// The values the rendered file's ${VAR} names stand for. An llmr upstream's key is read from the API keys at each start,
// and an env: reference from this process's environment.
// A missing one is skipped, and `missing` is the reason for the first: the log tail hides what it finds, a start refuses.
export async function readAppsGatewaySecrets(
  gateway: OwnedAppsGateway,
  envNames: Record<string, string>
): Promise<{ missing?: string; values: Record<string, string> }> {
  const values: Record<string, string> = {};
  let missing: string | undefined;
  for (const [name, ref] of Object.entries(envNames)) {
    const value = ref === "forwarder-key"
      ? (await loadPersistedApiKeys()).find((key) => key.id === gateway.forwarderKeyId)?.key
      // An empty variable is what a Compose file's `NAME: ${UNSET}` sets, so it is missing too.
      : isAppsGatewayEnvRef(ref) ? process.env[name] || undefined : await loadPersistedSecret(ref);
    if (value !== undefined) values[name] = value;
    else missing ??= ref === "forwarder-key" ? forwarderKeyGone : isAppsGatewayEnvRef(ref) ? `The environment has no ${name}.` : `The secret behind ${name} is missing.`;
  }
  return missing === undefined ? { values } : { missing, values };
}

export async function waitForAppsGatewayIdentity(
  child: ChildProcess,
  configFile: string,
  failed: () => string | undefined,
  deadline: number,
  pollMs: number
): Promise<Held> {
  // Until exec runs, the child shows its parent's command line, so only a gateway command line is recorded.
  while (!failed() && Date.now() < deadline) {
    const identity = child.pid === undefined ? undefined : readProcessIdentity(child.pid);
    if (identity && isGatewayProcess(identity.pid, identity.start, configFile)) return { pid: identity.pid, start: identity.start };
    await delay(pollMs);
  }
  throw new StartRefused(failed() ?? "The gateway process could not be identified.");
}

export async function waitForAppsGatewayReady(
  listen: AppsGatewayDocument["listen"],
  failed: () => string | undefined,
  deadline: number,
  timings: Pick<AppsGatewaySupervisorTimings, "pollMs" | "readinessLimitMs">
): Promise<void> {
  const base = appsGatewayLocalUrl(listen);
  for (const readinessPath of readinessPaths) {
    while (!(await answers(`${base}${readinessPath}`, Math.max(1, deadline - Date.now())))) {
      if (failed()) throw new StartRefused(failed());
      if (Date.now() >= deadline) throw new StartRefused(`The gateway did not answer ${readinessPath} within ${timings.readinessLimitMs} ms.`);
      await delay(timings.pollMs);
    }
  }
  const late = failed();
  if (late) throw new StartRefused(late);
}

// Each signal follows a read of the pid's start time and command line in the same step, so a pid the system gave
// to another process since is never signalled.
export async function endAppsGateway(target: Held, configFile: string, waitMs: number, pollMs: number): Promise<void> {
  for (const signal of ["SIGTERM", "SIGKILL"] as const) {
    if (!isGatewayProcess(target.pid, target.start, configFile)) return;
    try {
      process.kill(target.pid, signal);
    } catch (error) {
      // It exited between the read and the signal.
      if ((error as NodeJS.ErrnoException).code === "ESRCH") return;
      throw error;
    }
    const deadline = Date.now() + waitMs;
    while (isSameProcess(target.pid, target.start) && Date.now() < deadline) await delay(pollMs);
  }
  if (isSameProcess(target.pid, target.start)) throw new Error(`The gateway, pid ${target.pid}, did not end after SIGKILL.`);
}

function every(ms: number, task: () => void): NodeJS.Timeout {
  const timer = setInterval(() => {
    try {
      task();
    } catch (error) {
      console.warn(`[apps-gateway] ${error instanceof Error ? error.message : String(error)}`);
    }
  }, ms);
  timer.unref();
  return timer;
}

export function createAppsGatewaySupervisor(
  gateway: OwnedAppsGateway,
  options: { timings?: Partial<AppsGatewaySupervisorTimings> } = {}
): AppsGatewaySupervisor {
  const timings = { ...defaultAppsGatewayTimings, ...options.timings };
  const files = appsGatewayFiles(gateway.stateDir);
  const { configFile } = files;
  let state: AppsGatewayProcess = process.platform === "win32" ? { state: "unsupported" } : { restarts: 0, since: Date.now(), state: "stopped" };
  let held: Held | undefined;
  let queue: Promise<unknown> = Promise.resolve();
  let pendingStart: Promise<AppsGatewayProcess> | undefined;
  let lastExit: { code: number | null; signal: string | null } | undefined;
  let restarts = 0;
  // Restarts since the gateway last stayed up backoffResetMs or was stopped, the n of the backoff.
  let failures = 0;
  // A stop, or a start while a restart is pending, moves it on, so a restart scheduled, or a gateway taken, before then
  // does nothing.
  let generation = 0;
  let upSince = 0;
  let restartTimer: NodeJS.Timeout | undefined;
  let watchers: NodeJS.Timeout[] = [];

  function setState(next: "starting" | "running" | "stopped" | "crashed", { pid, waitMs }: { pid?: number; waitMs?: number } = {}) {
    const since = Date.now();
    state = {
      restarts,
      since,
      state: next,
      ...(lastExit ? { lastExit } : {}),
      ...(waitMs === undefined ? {} : { nextStartAt: since + waitMs }),
      ...(pid === undefined ? {} : { pid })
    };
  }

  function refuse(by: Marker): AppsGatewayProcess {
    state = { ownerPid: by.ownerPid, state: "owned-elsewhere" };
    return { ...state };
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

  function unwatch() {
    for (const timer of watchers) clearInterval(timer);
    watchers = [];
  }

  // A spawned child is watched by its exit event. An adopted gateway is not this process's child, so it is polled.
  function watch(taken: Held, gen: number, child?: ChildProcess) {
    held = taken;
    upSince = Date.now();
    unwatch();
    watchers = [every(timings.logTrimMs, () => trimAppsGatewayLog(gateway.stateDir))];
    if (child) {
      child.once("exit", () => gone(taken, gen));
    } else {
      watchers.push(every(timings.adoptedPollMs, () => {
        if (!isGatewayProcess(taken.pid, taken.start, configFile)) gone(taken, gen);
      }));
    }
  }

  function gone(from: Held, gen: number) {
    if (held !== from || gen !== generation) return;
    held = undefined;
    unwatch();
    if (Date.now() - upSince >= timings.backoffResetMs) failures = 0;
    scheduleRestart(gen);
  }

  function scheduleRestart(gen: number) {
    if (gen !== generation) return;
    const waitMs = Math.min(timings.backoffMaxMs, timings.backoffBaseMs * 2 ** failures);
    failures += 1;
    setState("crashed", { waitMs });
    restartTimer = setTimeout(() => {
      restartTimer = undefined;
      if (gen !== generation) return;
      restarts += 1;
      begin(ownActor, "restart").catch((error) => {
        console.warn(`[apps-gateway] The restart of gateway ${gateway.id} failed: ${error instanceof Error ? error.message : String(error)}`);
      });
    }, waitMs);
    restartTimer.unref();
  }

  async function adopt(found: Held, actor: AppsGatewayActor, gen: number): Promise<AppsGatewayProcess> {
    await recordAppsGatewayProcess(gateway.id, found.pid, found.start);
    watch(found, gen);
    setState("running", { pid: found.pid });
    const result = { ...state };
    await record("adopt", actor, `Adopted the running gateway, pid ${found.pid}.`);
    return result;
  }

  function stopWait(drainSeconds?: number): number {
    return appsGatewayStopWaitMs(timings, drainSeconds);
  }

  // Every refusal a start can meet before it writes a file or the marker, or signals a process. `portFree` checks the
  // version's port, which a process being replaced still holds.
  async function prepareSpawn(version: Pick<AppsGatewayStartable, "document">, portFree: boolean): Promise<Prepared> {
    const binary = findAppsGatewayBinary(gateway);
    // The record's path falls back to the claude on PATH, so the event says which one was started.
    const missing = gateway.binaryPath !== undefined && binary !== gateway.binaryPath ? gateway.binaryPath : undefined;
    if (!binary) throw new StartRefused(appsGatewayBinaryMissing(gateway));
    const { drainSeconds, listen, upstream } = version.document;
    if (portFree && await portAccepts(listen.host, listen.port)) throw new StartRefused(`The port ${listen.port} is in use by another process.`);
    const llmrBaseUrl = upstream.kind === "llmr" ? publicGatewayEndpoint(await loadAppConfig()) : undefined;
    const { envNames, yaml } = renderAppsGatewayConfig(version.document, { llmrBaseUrl });
    const secrets = await readAppsGatewaySecrets(gateway, envNames);
    if (secrets.missing) throw new StartRefused(secrets.missing);
    const env = appsGatewayEnv(files, secrets.values, process.env, {
      drainMs: drainSeconds * 1000,
      loopback: appsGatewayDocumentNeedsLoopback(version.document, { llmrBaseUrl })
    });
    return { binary, env, ...(missing === undefined ? {} : { missing }), values: secrets.values, yaml };
  }

  // `replacing` is ended once the new file and the marker are written, and before the port is checked, which it holds.
  // Resolves with the sentence its event records, which names the binary.
  async function spawnGateway(
    gen: number,
    version: AppsGatewayStartable,
    replacing?: { drainSeconds?: number; target: Held },
    prepared?: Prepared
  ): Promise<{ outcome: string; result: AppsGatewayProcess }> {
    const { binary, env, missing, values, yaml } = prepared ?? await prepareSpawn(version, !replacing);
    const { drainSeconds, listen } = version.document;
    mkdirSync(gateway.stateDir, { mode: 0o700, recursive: true });
    await recordAppsGatewaySpawn(gateway.id, { drainSeconds, version: version.number });
    writeFileSync(configFile, yaml, { mode: 0o600 });
    chmodSync(configFile, 0o600);
    if (replacing) {
      await endAppsGateway(replacing.target, configFile, stopWait(replacing.drainSeconds), timings.pollMs);
      // Its exit is not the last exit of the gateway that replaces it.
      lastExit = undefined;
      if (await portAccepts(listen.host, listen.port)) throw new StartRefused(`The port ${listen.port} is in use by another process.`);
    }
    trimAppsGatewayLog(gateway.stateDir);
    const logFrom = statSync(files.logFile, { throwIfNoEntry: false })?.size ?? 0;
    await timings.beforeSpawn?.();

    setState("starting");
    const child = spawnAppsGateway(binary, files, env);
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
    try {
      held = await waitForAppsGatewayIdentity(child, configFile, failed, deadline, timings.pollMs);
      await recordAppsGatewayProcess(gateway.id, held.pid, held.start);
      setState("starting", { pid: held.pid });
      await waitForAppsGatewayReady(listen, failed, deadline, timings);
    } catch (error) {
      // A gateway that never became ready is not left running, or the next start would adopt it as running.
      const spawned = held ?? (child.pid === undefined ? undefined : readProcessIdentity(child.pid));
      held = undefined;
      if (spawned) await endAppsGateway(spawned, configFile, stopWait(drainSeconds), timings.pollMs);
      if (!(error instanceof StartRefused)) throw error;
      throw new GatewayFailed(error.message, appsGatewayFailureLines(gateway.stateDir, Object.values(values), error.message, logFrom));
    }
    // Written only once the gateway is ready on this file.
    writeFileSync(path.join(gateway.stateDir, "gateway.last-good.yaml"), yaml, { mode: 0o600 });
    watch(held, gen, child);
    setState("running", { pid: held.pid });
    const started = missing === undefined ? `Started ${binary}.` : `Started ${binary}, because ${missing} is not an executable file.`;
    return { outcome: `Running, pid ${held.pid}. ${started}`, result: { ...state } };
  }

  async function runStart(actor: AppsGatewayActor, action: "start" | "restart"): Promise<AppsGatewayProcess> {
    if (process.platform === "win32") {
      state = { state: "unsupported" };
      return { ...state };
    }
    if (state.state === "running" && held && isGatewayProcess(held.pid, held.start, configFile)) return { ...state };
    // A poll of a gateway held before would otherwise call it gone during this start and schedule a second restart.
    unwatch();
    held = undefined;
    lastExit = undefined;
    const gen = generation;
    // Set once the active version is read, so a start that fails after it records which version it was.
    const read: { version?: number } = {};
    try {
      // A restart claims too: a claim by the owner itself owns again, so it never reads its own row as another owner's.
      const claim = await claimAppsGateway(gateway.id);
      if (!claim.owned) return refuse(claim.by);
      await endAppsGatewayTrials(gateway.stateDir, timings);
      const found = liveGateways(claim.previous);
      if (found.length > 1) {
        throw new StartRefused(`${found.length} gateway processes run this config file (pids ${found.map(({ pid }) => pid).join(", ")}). None was signalled.`);
      }
      const version = await readActiveAppsGatewayVersion(gateway.id);
      if (!version) throw new StartRefused("This gateway has no active version.");
      read.version = version.number;
      // A publish cut short by a kill. Inside a publish's own act the candidate went back already.
      const candidate = await readAppsGatewayCandidateNumber(gateway.id);
      if (candidate !== undefined) await returnAppsGatewayDraft(gateway.id, candidate);
      // Any other process may run a file the active version did not write: a publish cut short, or another build's.
      if (found.length === 1 && vouches(claim.previous, found[0], version.number)) return await adopt(found[0], actor, gen);
      const { outcome, result } = await spawnGateway(gen, version, found.length === 1 ? { drainSeconds: markedDrain(claim.previous, found[0]), target: found[0] } : undefined);
      await record(action, actor, outcome, version.number);
      return result;
    } catch (error) {
      setState("crashed");
      const refused = error instanceof StartRefused;
      // A caller's start rejects with a fault. A restart has no caller, so it is tried again. Both record the fault.
      if ((!refused && action === "restart") || error instanceof GatewayFailed) scheduleRestart(gen);
      const result = { ...state };
      await record(action, actor, error instanceof Error ? error.message : String(error), read.version);
      if (!refused && action !== "restart") throw error;
      return result;
    }
  }

  async function runStop(actor: AppsGatewayActor, leaveRunning: boolean): Promise<AppsGatewayProcess> {
    if (process.platform === "win32") return { ...state };
    // A publish queued before this stop may have scheduled a restart after the stop() call cancelled one.
    cancelRestart();
    // A start that was in flight when the stop began may have taken a gateway since.
    unwatch();
    failures = 0;
    if (leaveRunning) {
      // Only this process's trial: another LLM Router's may be running its own publish.
      if ((await readAppsGatewayOwner(gateway.id))?.ownerPid === process.pid) await endAppsGatewayTrials(gateway.stateDir, timings);
      const pid = held?.pid;
      held = undefined;
      lastExit = undefined;
      if (state.state !== "owned-elsewhere") setState("stopped");
      const result = { ...state };
      // A supervisor that holds no gateway leaves nothing running, and the gateway may be another LLM Router's.
      if (pid !== undefined) await record("stop", actor, `Left running, pid ${pid}.`);
      return result;
    }
    const claim = await claimAppsGateway(gateway.id);
    if (!claim.owned) return refuse(claim.by);
    await endAppsGatewayTrials(gateway.stateDir, timings);
    const targets = held ? [held, ...liveGateways(claim.previous).filter(({ pid }) => pid !== held?.pid)] : liveGateways(claim.previous);
    held = undefined;
    for (const target of targets) await endAppsGateway(target, configFile, stopWait(markedDrain(claim.previous, target)), timings.pollMs);
    await releaseAppsGateway(gateway.id);
    // Ending the held child fired its exit, which is not an exit to show once stopped.
    lastExit = undefined;
    setState("stopped");
    const result = { ...state };
    await record("stop", actor, targets.length === 0 ? "No gateway was running." : `Stopped pid ${targets.map(({ pid }) => pid).join(", ")}.`);
    return result;
  }

  // Only inside a queued act. The old process's end schedules no restart, and the claim is never released.
  async function swap(candidate: AppsGatewayStartable, active: AppsGatewayStartable): Promise<AppsGatewaySwapResult> {
    const old = held;
    let lines: string[] = [];
    let prepared: Prepared | undefined;
    try {
      prepared = await prepareSpawn(candidate, old === undefined);
    } catch (error) {
      if (!(error instanceof StartRefused)) throw error;
      // Nothing was touched, so a running gateway goes on as it was, held and watched.
      if (old) return { lines: [error.message], outcome: "restored" };
      lines = [error.message];
    }
    const drainSeconds = old && markedDrain(await readAppsGatewayOwner(gateway.id), old);
    cancelRestart();
    unwatch();
    held = undefined;
    lastExit = undefined;
    const gen = generation;
    if (prepared) {
      try {
        return { outcome: "ready", started: (await spawnGateway(gen, candidate, old && { drainSeconds, target: old }, prepared)).outcome };
      } catch (error) {
        if (!(error instanceof StartRefused)) throw error;
        lines = error instanceof GatewayFailed ? error.lines : [error.message];
      }
    }
    try {
      // The old process was ended before any refusal of a prepared candidate, so its end here returns at once.
      return { lines, outcome: "restored", started: (await spawnGateway(gen, active, old && { drainSeconds, target: old })).outcome };
    } catch (error) {
      if (!(error instanceof StartRefused)) throw error;
      scheduleRestart(gen);
      return { lines, outcome: "not-restored", restoreLines: error instanceof GatewayFailed ? error.lines : [error.message] };
    }
  }

  // A version that cannot be started fails its trial with the refusal, as one that exits does.
  async function trial(version: Pick<AppsGatewayStartable, "document">): Promise<AppsGatewayTrialResult> {
    try {
      const { values } = await prepareSpawn(version, false);
      return await trialAppsGateway(gateway, version, values, { timings });
    } catch (error) {
      if (!(error instanceof StartRefused)) throw error;
      return { lines: [error.message], ok: false };
    }
  }

  // Only inside a publish's act, after a fault. A held process the marker vouches for is the active version and is kept.
  async function recover(): Promise<void> {
    try {
      const left = held;
      const marker = await readAppsGatewayOwner(gateway.id);
      if (left && !vouches(marker, left, (await readActiveAppsGatewayVersion(gateway.id))?.number)) {
        unwatch();
        held = undefined;
        await endAppsGateway(left, configFile, stopWait(markedDrain(marker, left)), timings.pollMs);
        lastExit = undefined;
      }
      await runStart(ownActor, "restart");
    } finally {
      // Whatever failed above, and a refused start schedules nothing, a gateway is never left down with nothing due.
      if (!held && !restartTimer && state.state !== "owned-elsewhere") scheduleRestart(generation);
    }
  }

  // Claimed for the whole act. With nothing held and the gateway not crashed, a process the marker vouches for on the
  // config path is adopted; with none, the gateway reads as stopped and any process found is left for a start.
  async function takeForPublish(): Promise<void> {
    if (process.platform === "win32") {
      state = { state: "unsupported" };
      return;
    }
    const claim = await claimAppsGateway(gateway.id);
    if (!claim.owned) {
      refuse(claim.by);
      return;
    }
    await endAppsGatewayTrials(gateway.stateDir, timings);
    // A candidate left by a publish cut short by a kill. A start clears it too, but a publish that adopts the gateway runs
    // no start.
    const leftover = await readAppsGatewayCandidateNumber(gateway.id);
    if (leftover !== undefined) await returnAppsGatewayDraft(gateway.id, leftover);
    if (held || state.state === "crashed") return;
    const found = liveGateways(claim.previous);
    const active = await readActiveAppsGatewayVersion(gateway.id);
    if (found.length === 1 && vouches(claim.previous, found[0], active?.number)) await adopt(found[0], ownActor, generation);
    else setState("stopped");
  }

  // Every start and stop runs once the act called before it has finished, so a start never meets a stop half done.
  function enqueue<T>(act: () => Promise<T>): Promise<T> {
    const run = queue.then(act);
    queue = run.catch(() => {});
    return run;
  }

  // A start queued or running that no stop follows is the one promise a second start() returns.
  function begin(actor: AppsGatewayActor, action: "start" | "restart"): Promise<AppsGatewayProcess> {
    if (pendingStart) return pendingStart;
    const started: Promise<AppsGatewayProcess> = enqueue(() => runStart(actor, action)).finally(() => {
      if (pendingStart === started) pendingStart = undefined;
    });
    pendingStart = started;
    return started;
  }

  function cancelRestart() {
    clearTimeout(restartTimer);
    restartTimer = undefined;
    generation += 1;
  }

  return {
    publish(run) {
      return enqueue(async () => {
        try {
          await takeForPublish();
          return await run({ process: () => ({ ...state }), recover, swap, trial });
        } finally {
          // A stopped gateway holds no row, so another LLM Router can still start it.
          if (state.state === "stopped") {
            await releaseAppsGateway(gateway.id).catch((error) => {
              console.warn(`[apps-gateway] After a publish, gateway ${gateway.id} could not let go of its row: ${error instanceof Error ? error.message : String(error)}`);
            });
          }
        }
      });
    },
    // A refused supervisor holds nothing, so it reads the row each time: the owner may have died since.
    async snapshot() {
      if (state.state !== "owned-elsewhere") return { ...state };
      return readUnwatchedAppsGateway(gateway.id, configFile);
    },
    start(actor = ownActor) {
      if (restartTimer) cancelRestart();
      return begin(actor, "start");
    },
    stop({ actor = ownActor, leaveRunning = false } = {}) {
      cancelRestart();
      pendingStart = undefined;
      return enqueue(() => runStop(actor, leaveRunning));
    }
  };
}
