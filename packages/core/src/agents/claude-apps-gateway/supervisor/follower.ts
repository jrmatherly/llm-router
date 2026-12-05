import { randomUUID } from "node:crypto";
import { gatewayRequest } from "@llmr/core/agents/claude-apps-gateway/session-store";
import { errorMessage } from "@llmr/core/agents/claude-apps-gateway/status";
import { appsGatewaySupervisorPollPath, maxBodyBytes } from "@llmr/core/agents/claude-apps-gateway/supervisor-api";
import { appsGatewayVersionSha256, isAppsGatewayEnvRef, renderAppsGatewayConfig } from "@llmr/core/agents/claude-apps-gateway/supervisor/document";
import { hideAppsGatewaySecrets, type OwnedAppsGateway, readAppsGatewaySignIns } from "@llmr/core/agents/claude-apps-gateway/supervisor/gateway-process";
import { type AppsGatewayPublisher, preflightAppsGatewayVersion, publishAppsGatewayVersion } from "@llmr/core/agents/claude-apps-gateway/supervisor/publish";
import {
  appsGatewayProcessSnapshot,
  markAppsGatewayHostRunning,
  stopOwnedAppsGateways,
  superviseAppsGateway
} from "@llmr/core/agents/claude-apps-gateway/supervisor/registry";
import { appsGatewayLocalUrl } from "@llmr/core/agents/claude-apps-gateway/supervisor/supervisor";
import { cutFailureLines, isHash, maxIdLength } from "@llmr/core/agents/claude-apps-gateway/supervisor/supervisors";
import {
  readActiveAppsGatewayVersion,
  readAppsGatewayEvents,
  readAppsGatewayVersion,
  replaceAppsGatewayDraft,
  writeAppsGatewayVersion
} from "@llmr/core/agents/claude-apps-gateway/supervisor/versions";
import { isRecord } from "@llmr/core/agents/local-providers/shared";
import { addOwnedAppsGateway, appsGatewayStateDir, loadAppConfig } from "@llmr/core/config/config";
import { loadPersistedRuntimeState, updatePersistedRuntimeState } from "@llmr/core/config/config-repository";
import {
  type AppsGatewayActor,
  type AppsGatewayPreflight,
  type AppsGatewayProcess,
  type AppsGatewayPublishResult,
  type AppsGatewaySupervisorAnswer,
  type AppsGatewaySupervisorReport,
  type AppsGatewaySupervisorState,
  type AppsGatewayVersion,
  type AppsGatewayWireVersion,
  appsGatewaySupervisorStates
} from "@llmr/core/contracts/app";

export type AppsGatewayFollowerOptions = {
  briskMs?: number;
  briskWindowMs?: number;
  // The gateway binary. Without it, the claude on PATH.
  claude?: string;
  llmrUrl: string;
  pollLimitMs?: number;
  pollMs?: number;
  signal?: AbortSignal;
  token: string;
};

type Failure = NonNullable<AppsGatewaySupervisorReport["failed"]>;
type FollowerTurn = NonNullable<AppsGatewaySupervisorAnswer["turn"]>;

// A 4xx is LLM Router's answer. A network failure, a timeout or a 5xx means it cannot be reached.
export type FollowerAnswer =
  | { answer: AppsGatewaySupervisorAnswer; kind: "answered" }
  | { kind: "refused"; message: string; status: number }
  | { kind: "unreachable"; message: string };

// `stored` says the store has an active version, and `active` is the hash LLM Router sent for it, when the store kept
// it. `state` is the gateway process's, `listed` the gateway the store lists, `logged` the messages logged, and
// `startError` why the last start or first write failed.
export type FollowerLocal = {
  active?: string;
  env: NodeJS.ProcessEnv;
  failed?: Failure;
  listed?: string;
  logged?: ReadonlySet<string>;
  started: boolean;
  startError?: string;
  state: AppsGatewaySupervisorState;
  stopping: boolean;
  stored: boolean;
  working: boolean;
};

export type FollowerStep =
  | { kind: "apply"; turn: FollowerTurn }
  | { kind: "exit"; message: string }
  | { failed: Failure; kind: "fail" }
  | { kind: "log"; message: string }
  | { kind: "start" }
  | { kind: "wait" }
  | { gatewayId: string; gatewayName: string; kind: "write"; version: AppsGatewayWireVersion };

const wait: FollowerStep = { kind: "wait" };

const failTurn = (turn: FollowerTurn, outcome: Failure["outcome"], line: string): FollowerStep => ({
  failed: { documentHash: turn.documentHash, lines: [line], outcome, takenAt: turn.takenAt },
  kind: "fail"
});

const failedAlready = (failed: Failure | undefined, turn: FollowerTurn): boolean => failed?.takenAt === turn.takenAt && failed.documentHash === turn.documentHash;

// What a poll's answer means, or with no answer, what the follower does at boot.
export function nextFollowerStep(local: FollowerLocal, answer?: FollowerAnswer): FollowerStep {
  // Before anything starts: a token for another gateway must not boot this one's version.
  if (answer?.kind === "answered" && local.listed !== undefined && local.listed !== answer.answer.gatewayId) {
    return {
      kind: "exit",
      message: `This state folder holds the gateway ${local.listed}, and this token is for the gateway ${answer.answer.gatewayId}. Give each supervisor a state folder of its own.`
    };
  }
  const turn = answer?.kind === "answered" ? answer.answer.turn : undefined;
  // A gateway that could not start runs no turn's document, and LLM Router holds the turn until a report ends it. The
  // start is tried again once the outage is reported.
  if (!local.started && local.startError !== undefined && turn && !failedAlready(local.failed, turn)) return failTurn(turn, "outage", local.startError);
  // The version this machine ran last starts first, whatever LLM Router says of this gateway and when it cannot be reached.
  if (!local.started && local.stored) return { kind: "start" };
  if (answer === undefined) return wait;
  if (answer.kind !== "answered") {
    const message = answer.kind === "refused" ? `LLM Router answered ${answer.status}: ${answer.message}` : `LLM Router cannot be reached: ${answer.message}`;
    return local.logged?.has(message) ? wait : { kind: "log", message };
  }
  const { active, gatewayId, gatewayName } = answer.answer;
  if (!local.started) return active ? { gatewayId, gatewayName, kind: "write", version: active } : wait;
  if (!turn || local.working || failedAlready(local.failed, turn)) return wait;
  // A gateway that is down cannot run the turn's document, and LLM Router holds the turn until a report ends it. One
  // that is starting soon runs it or crashes.
  if (turn.documentHash === local.active) return local.state === "running" || local.state === "starting" ? wait : failTurn(turn, "outage", "The gateway is not running.");
  if (local.stopping) return failTurn(turn, "outage", "The supervisor is stopping.");
  const missing = missingVariable(turn, local.env);
  if (missing) return failTurn(turn, "refused", `The environment has no ${missing}.`);
  if (!rendersAsSent(turn)) return failTurn(turn, "refused", `This supervisor renders version ${turn.number} differently from LLM Router. Their releases differ.`);
  return { kind: "apply", turn };
}

// A document this build cannot render names no variable here; the hash check refuses it.
function missingVariable({ document }: AppsGatewayWireVersion, env: NodeJS.ProcessEnv): string | undefined {
  try {
    const { envNames } = renderAppsGatewayConfig(document, {});
    return Object.entries(envNames).find(([name, ref]) => isAppsGatewayEnvRef(ref) && !env[name])?.[0];
  } catch {
    return undefined;
  }
}

function rendersAsSent({ document, sha256 }: AppsGatewayWireVersion): boolean {
  try {
    return appsGatewayVersionSha256(document) === sha256;
  } catch {
    return false;
  }
}

type TurnResult =
  | { error: unknown }
  | { preflight: Exclude<AppsGatewayPreflight, { rendered: true }> }
  | { publish: AppsGatewayPublishResult };

// None when the turn's document runs, or when the preflight found nothing. Only the document's own faults are `failed` or
// `refused`. Phase 5's refusals here (LLM Router stopping, a stopped gateway) are this machine's state: an outage.
export function turnFailure(result: TurnResult): Pick<Failure, "lines" | "outcome"> | undefined {
  if ("error" in result) return { lines: [errorMessage(result.error)], outcome: "outage" };
  if ("preflight" in result) {
    const { preflight } = result;
    return preflight.problems ? { lines: preflight.problems, outcome: preflight.rejected ? "refused" : "outage" } : undefined;
  }
  const { publish } = result;
  if (publish.outcome === "published") return undefined;
  if (publish.outcome === "failed") return { lines: publish.lines, outcome: "failed" };
  return { lines: "lines" in publish ? publish.lines : "problems" in publish ? publish.problems : [], outcome: "outage" };
}

// What is sent of a failure: the token and the values this machine holds hidden, then cut as LLM Router cuts it, with the
// oldest lines dropped until they fit the body LLM Router accepts with 16 KiB to spare for the report's other fields,
// which take under 2 KiB. Hidden first, so a cut never leaves part of a value.
export function failureToSend(failure: Failure, token: string, env: NodeJS.ProcessEnv): Failure {
  const hide = hideAppsGatewaySecrets([token, ...Object.entries(env).flatMap(([key, value]) => key.startsWith("GATEWAY_SECRET_") && value ? [value] : [])]);
  const lines = cutFailureLines(failure.lines.map(hide));
  let bytes = Buffer.byteLength(JSON.stringify(lines));
  while (bytes > maxBodyBytes - 16 * 1024) bytes -= Buffer.byteLength(JSON.stringify(lines.shift())) + 1;
  return { ...failure, lines };
}

// One row: this machine's instance id, and the hash LLM Router sent beside each version number of this store, whose
// numbers are its own.
const rowKey = "apps-gateway-follower";
type FollowerRow = { hashes: Record<string, string>; instance?: string };

function readRow(value: unknown): FollowerRow {
  const row = isRecord(value) ? value : {};
  return { hashes: isRecord(row.hashes) ? row.hashes as Record<string, string> : {}, ...(typeof row.instance === "string" ? { instance: row.instance } : {}) };
}

async function updateRow(hashes: (current: Record<string, string>) => Record<string, string>): Promise<Required<FollowerRow>> {
  return await updatePersistedRuntimeState(rowKey, (current) => {
    const row = readRow(current);
    return { hashes: hashes(row.hashes), instance: row.instance ?? randomUUID() };
  }) as Required<FollowerRow>;
}

// What the store says: the gateway it lists, its active version and that version's sent hash, and its process.
type Observed = { active?: AppsGatewayVersion; hash?: string; listed?: string; owned?: OwnedAppsGateway; process?: AppsGatewayProcess };

async function observe(): Promise<Observed> {
  const [listed] = (await loadAppConfig()).appsGateways;
  if (listed?.mode !== "owned") return { listed: listed?.id };
  const number = (await readActiveAppsGatewayVersion(listed.id))?.number;
  const active = number === undefined ? undefined : await readAppsGatewayVersion(listed.id, number);
  const { hashes } = readRow(await loadPersistedRuntimeState(rowKey));
  return { active, hash: active && hashes[active.number], listed: listed.id, owned: listed, process: await appsGatewayProcessSnapshot(listed) };
}

// `owned-elsewhere` and `unsupported` have no word in the protocol: to LLM Router a gateway this follower cannot run is stopped.
function stateOf(gateway: AppsGatewayProcess | undefined): AppsGatewaySupervisorState {
  return appsGatewaySupervisorStates.find((known) => known === gateway?.state) ?? "stopped";
}

function isWireVersion(value: unknown): value is AppsGatewayWireVersion {
  return isRecord(value) && isRecord(value.document) && isHash(value.documentHash) && Number.isInteger(value.number) && typeof value.sha256 === "string";
}

// A turn's hash and time come back in a report, which LLM Router refuses unless they are a hash and a time.
function isAnswer(value: unknown): value is AppsGatewaySupervisorAnswer {
  if (!isRecord(value) || typeof value.gatewayId !== "string" || typeof value.gatewayName !== "string" || typeof value.supervisor !== "string") return false;
  const { active, turn } = value;
  return (active === null || isWireVersion(active)) &&
    (turn === undefined || (isRecord(turn) && (turn.kind === "canary" || turn.kind === "follow") && typeof turn.takenAt === "string" && Number.isFinite(Date.parse(turn.takenAt)) && isWireVersion(turn)));
}

// A start that met another process's gateway on this state folder. The follower exits and stops nothing.
class FollowerExit extends Error {}

function warn(message: string): void {
  console.warn(`[apps-gateway-supervisor] ${message}`);
}

// Polls LLM Router for the versions of one gateway and runs them on this machine with phase 5's publish, through the
// registry, which holds the only supervisor of the gateway. Resolves with the exit code: 0 once stopped, 2 when the store
// is another gateway's or another process runs its gateway.
export async function runAppsGatewayFollower(options: AppsGatewayFollowerOptions): Promise<number> {
  const pollMs = options.pollMs ?? 30_000;
  const pollLimitMs = options.pollLimitMs ?? 10_000;
  // After a turn's verdict, so a fix published next is claimed in seconds.
  const briskMs = Math.min(pollMs, options.briskMs ?? 5_000);
  const briskWindowMs = options.briskWindowMs ?? 120_000;
  let briskUntil = 0;
  const pollUrl = `${options.llmrUrl.replace(/\/+$/, "")}${appsGatewaySupervisorPollPath}`;
  markAppsGatewayHostRunning();
  const { instance } = await updateRow((hashes) => hashes);
  let started = false;
  let startError: string | undefined;
  let binary: string | undefined;
  let failed: Failure | undefined;
  // Each message is logged once, until a poll finds the gateway running and nothing fails.
  const logged = new Set<string>();
  let name: string | undefined;
  let work: { applying: string; done: Promise<void> } | undefined;
  let unreported = false;
  let stopped: Promise<void> | undefined;

  // Resolved by the interval or by anything that wants a poll now, which a poll in flight does not lose.
  let nudge = Promise.withResolvers<void>();
  const pollNow = () => nudge.resolve();
  const pause = async () => {
    const timer = setTimeout(nudge.resolve, Date.now() < briskUntil ? briskMs : pollMs);
    await nudge.promise;
    clearTimeout(timer);
    nudge = Promise.withResolvers();
  };
  // Called at once, so the registry refuses a publish not yet begun, and its stop waits behind one that runs.
  const stop = () => {
    stopped ??= stopOwnedAppsGateways({ desktop: false });
    pollNow();
  };
  // The handlers go with the first signal, so a second ends the process at once.
  const onSignal = () => {
    unlisten();
    stop();
  };
  const unlisten = () => {
    process.off("SIGTERM", onSignal);
    process.off("SIGINT", onSignal);
    options.signal?.removeEventListener("abort", stop);
  };
  process.once("SIGTERM", onSignal);
  process.once("SIGINT", onSignal);
  options.signal?.addEventListener("abort", stop, { once: true });
  if (options.signal?.aborted) stop();

  const logOnce = (message: string) => {
    if (logged.has(message)) return;
    // shortcut: a follower down for days with ever-new wordings forgets the old ones and may log one again.
    if (logged.size >= 100) logged.clear();
    logged.add(message);
    warn(message);
  };
  const actor = (): AppsGatewayActor | undefined => name === undefined ? undefined : { kind: "remote-supervisor", name };
  const fail = (failure: Failure) => {
    failed = failureToSend(failure, options.token, process.env);
  };
  const verdict = () => {
    briskUntil = Date.now() + briskWindowMs;
    unreported = true;
    pollNow();
  };

  const local = ({ active, hash, listed, process: gateway }: Observed): FollowerLocal => ({
    active: hash,
    env: process.env,
    failed,
    listed,
    logged,
    // The registry restarts a gateway that ran. A start it refused, or one that threw, is owed.
    started: started && !(work === undefined && gateway?.state === "crashed" && gateway.nextStartAt === undefined),
    startError,
    state: stateOf(gateway),
    stopping: stopped !== undefined,
    stored: active !== undefined,
    working: work !== undefined
  });

  function report({ active, hash, owned, process: gateway }: Observed): AppsGatewaySupervisorReport {
    const signIns = owned && active ? readAppsGatewaySignIns(owned.stateDir, Date.parse(active.updatedAt)) : undefined;
    const shownBinary = (binary ?? active?.binaryVersion)?.slice(0, maxIdLength);
    const base = {
      ...(work ? { applying: work.applying } : {}),
      ...(shownBinary ? { binary: shownBinary } : {}),
      ...(failed ? { failed } : {}),
      instance,
      protocol: 1 as const,
      ...(signIns ? { signIns: { failed: signIns.failedMint, reachesBack: signIns.reachesBack, succeeded: signIns.succeeded } } : {})
    };
    const state = stateOf(gateway);
    if (state !== "running") return { ...base, state };
    // A version's hash is written before it, so only a lost row leaves a running gateway with none. A turn republishes it.
    return hash ? { ...base, running: hash, state } : { ...base, state: "starting" };
  }

  // Cleared before the request, so a failure written while it is in flight is still owed, and owed again when no answer came.
  async function poll(sent: AppsGatewaySupervisorReport): Promise<FollowerAnswer> {
    const owed = unreported;
    unreported = false;
    const answer = await request(sent);
    if (answer.kind !== "answered") unreported ||= owed;
    return answer;
  }

  async function request(sent: AppsGatewaySupervisorReport): Promise<FollowerAnswer> {
    try {
      const { payload, response, text } = await gatewayRequest(pollUrl, {
        body: JSON.stringify(sent),
        headers: { accept: "application/json", authorization: `Bearer ${options.token}`, "content-type": "application/json" },
        method: "POST"
      }, "poll", { peer: "LLM Router's", redirect: "manual", timeoutMs: pollLimitMs });
      const said = typeof payload?.error === "string" ? payload.error : text.slice(0, 200);
      if (response.status >= 400 && response.status < 500) return { kind: "refused", message: said, status: response.status };
      if (response.status !== 200) return { kind: "unreachable", message: `it answered ${response.status}: ${said}` };
      return isAnswer(payload) ? { answer: payload, kind: "answered" } : { kind: "unreachable", message: "its answer is not a supervisor's answer." };
    } catch (error) {
      return { kind: "unreachable", message: errorMessage(error) };
    }
  }

  async function start(gatewayId: string): Promise<void> {
    const left = await superviseAppsGateway(gatewayId, actor());
    // Only a gateway the registry runs or restarts is its own. Any other start is owed again.
    started = left.state === "running" || left.state === "crashed";
    if (left.state === "owned-elsewhere") {
      throw new FollowerExit(`Another process, pid ${left.ownerPid}, runs the gateway of this state folder. Give each supervisor a state folder of its own.`);
    }
    if (left.state !== "running") {
      // A crashed start's event holds its reason.
      const [last] = left.state === "crashed" ? await readAppsGatewayEvents(gatewayId, 1) : [];
      throw new Error(`The gateway did not start: ${last?.outcome ?? `it is ${left.state}.`}`);
    }
    pollNow();
  }

  // The record first, then the hash, then the version, so a write cut short is finished by the next answer.
  async function write({ gatewayId, gatewayName, version }: Extract<FollowerStep, { kind: "write" }>, listed: string | undefined): Promise<void> {
    if (listed === undefined) {
      await addOwnedAppsGateway({
        ...(options.claude ? { binaryPath: options.claude } : {}),
        id: gatewayId,
        mode: "owned",
        name: gatewayName,
        onQuit: "stop",
        stateDir: appsGatewayStateDir(gatewayId),
        url: appsGatewayLocalUrl(version.document.listen)
      });
    }
    await updateRow((hashes) => ({ ...(listed === undefined ? {} : hashes), 1: version.documentHash }));
    await writeAppsGatewayVersion(gatewayId, version.document);
  }

  // The first write and every start. What failed is kept to end a turn with until the next one, which is tried at the
  // next poll.
  async function boot(step: Extract<FollowerStep, { kind: "start" | "write" }>, observed: Observed): Promise<void> {
    startError = undefined;
    try {
      const gatewayId = step.kind === "write" ? step.gatewayId : observed.listed;
      if (gatewayId === undefined) throw new Error("This store has an active version and no gateway.");
      if (step.kind === "write") await write(step, observed.listed);
      await start(gatewayId);
    } catch (error) {
      startError = errorMessage(error);
      throw error;
    }
  }

  async function tryTurn(gateway: OwnedAppsGateway, turn: FollowerTurn, publisher: AppsGatewayPublisher): Promise<Pick<Failure, "lines" | "outcome"> | undefined> {
    const preflight = await preflightAppsGatewayVersion(gateway, turn.document);
    if (!preflight.problems) binary = preflight.binaryVersion;
    const refusal = turnFailure({ preflight });
    if (refusal) return refusal;
    const draft = await replaceAppsGatewayDraft(gateway.id, turn.document, publisher.actor);
    await updateRow((hashes) => ({ ...hashes, [draft.number]: turn.documentHash }));
    const result = await publishAppsGatewayVersion(gateway.id, { number: draft.number, updatedAt: draft.updatedAt }, async () => publisher, () => Promise.reject(new Error("This supervisor's gateway is its own.")));
    return turnFailure({ publish: result });
  }

  function apply(gateway: OwnedAppsGateway, turn: FollowerTurn): void {
    const publisher: AppsGatewayPublisher = { actor: actor() ?? { kind: "supervisor" }, basis: "llmr" };
    const done = tryTurn(gateway, turn, publisher)
      .catch((error: unknown) => turnFailure({ error }))
      .then((outcome) => {
        if (outcome) fail({ ...outcome, documentHash: turn.documentHash, takenAt: turn.takenAt });
      })
      .finally(() => {
        work = undefined;
        verdict();
      });
    work = { applying: turn.documentHash, done };
  }

  async function act(step: FollowerStep, observed: Observed): Promise<void> {
    switch (step.kind) {
      case "apply":
        if (!observed.owned) throw new Error("A turn came before this store listed its gateway.");
        return apply(observed.owned, step.turn);
      case "fail":
        fail(step.failed);
        return verdict();
      case "log":
        return logOnce(step.message);
      case "start":
      case "write":
        return boot(step, observed);
      case "wait":
        return;
    }
  }

  try {
    const booted = await observe();
    if (options.claude !== undefined && booted.owned && booted.owned.binaryPath !== options.claude) {
      warn(`This state folder's gateway runs ${booted.owned.binaryPath ?? "the claude on PATH"}. --claude ${options.claude} is used only for a new state folder.`);
    }
    // One poll before the boot, so a token for another gateway starts, adopts and stops nothing. Its answer is the loop's
    // first, judged once the boot is done.
    let first: FollowerAnswer | undefined = await poll(report(booted));
    if (first.kind === "answered") name = first.answer.supervisor;
    const refusal = nextFollowerStep(local(booted), first);
    if (refusal.kind === "exit") throw new FollowerExit(refusal.message);
    // A stop during that poll leaves nothing to boot, and the registry refuses a start once it stops.
    if (!stopped) {
      await act(nextFollowerStep(local(booted)), booted).catch((error: unknown) => {
        if (error instanceof FollowerExit) throw error;
        if (!stopped) logOnce(`The boot failed: ${errorMessage(error)}`);
      });
    }
    while (!stopped) {
      try {
        const before = await observe();
        const busy = work !== undefined;
        const answer = first ?? await poll(report(before));
        first = undefined;
        if (answer.kind === "answered") name = answer.answer.supervisor;
        // Read again when a turn's work ran: it may have ended during the poll.
        const observed = busy ? await observe() : before;
        const step = nextFollowerStep(local(observed), answer);
        if (step.kind === "exit") {
          console.error(`[apps-gateway-supervisor] ${step.message}`);
          stop();
          await stopped;
          return 2;
        }
        await act(step, observed);
        // An answered poll with the gateway running, and no error, ends what was logged, so it is logged again when it comes back.
        if (answer.kind === "answered" && stateOf(observed.process) === "running") logged.clear();
      } catch (error) {
        if (error instanceof FollowerExit) throw error;
        logOnce(errorMessage(error));
      }
      await pause();
    }
    await work?.done;
    if (unreported) await poll(report(await observe()));
    await stopped;
    return 0;
  } catch (error) {
    if (!(error instanceof FollowerExit)) throw error;
    console.error(`[apps-gateway-supervisor] ${error.message}`);
    return 2;
  } finally {
    unlisten();
  }
}
