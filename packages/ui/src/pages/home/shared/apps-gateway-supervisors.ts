import type {
  AppsGatewayDocument, AppsGatewayPreflight, AppsGatewaySupervisor, AppsGatewaySupervisorAdded, AppsGatewaySupervisors, AppsGatewaySupervisorState, AppsGatewayVersion, AppsGatewayVersions
} from "@llmr/core/contracts/app";
import type { AppsGatewayLoad } from "./apps-gateway-admin";
import { type AppsGatewayConfigState, type AppsGatewayConfirm, appsGatewayConfirmation, appsGatewayPublishUnasked, appsGatewayVersionWarning } from "./apps-gateway-config";
import { appsGatewayRemoveLines } from "./apps-gateway-process";

// The same as the server's: a supervisor not seen for 2 minutes is not live, and a turn's holder keeps it for 8.
const liveMs = 2 * 60_000;
const turnHoldMs = 8 * 60_000;

const list = new Intl.ListFormat("en", { type: "conjunction" });
const when = (at: string | number) => new Date(at).toLocaleString();

const notRunningWords: Record<Exclude<AppsGatewaySupervisorState, "running">, string> = {
  crashed: "Its gateway crashed.",
  starting: "Its gateway is starting.",
  stopped: "Its gateway is stopped."
};

// A report names a version by its document hash, so the page passes the map from each listed version's hash to its number.
export type AppsGatewaySupervisorContext = { activeNumber?: number; numbers: ReadonlyMap<string, number> };

export function appsGatewaySupervisorLines(supervisor: AppsGatewaySupervisor, { activeNumber, numbers }: AppsGatewaySupervisorContext): string[] {
  if (supervisor.revokedAt) return [`Revoked at ${when(supervisor.revokedAt)}. Its token is refused, and its gateway keeps running as it is.`];
  const refused = [
    ...(supervisor.refusedReport ? [appsGatewaySupervisorRefusedReportLine(supervisor.refusedReport)] : []),
    ...(supervisor.refusedInstanceAt
      ? [`Another instance was refused on this token at ${when(supervisor.refusedInstanceAt)}. One token runs one machine: add a supervisor for each replica.`]
      : [])
  ];
  // One whose every report was refused has asked all the same.
  if (!supervisor.seenAt) return supervisor.refusedReport ? refused : ["Has not asked for versions yet.", ...refused];
  if (supervisor.stale) return [`Not seen since ${when(supervisor.seenAt)}.`, ...refused];
  const { report } = supervisor;
  // The server leaves out a stored report it cannot read.
  if (!report) return ["Asks for versions. Its last report could not be read.", ...refused];
  const version = (hash: string) => {
    const number = numbers.get(hash);
    return number === undefined ? "a version this page does not list" : `version ${number}`;
  };
  const state = (() => {
    if (report.applying !== undefined) return `Applying ${version(report.applying)}.`;
    if (report.state !== "running") return notRunningWords[report.state];
    const number = numbers.get(report.running);
    if (number === undefined) return "Runs a version this page does not list.";
    return number === activeNumber ? `Runs version ${number}, the active version.` : `Runs version ${number}. Waiting for its turn.`;
  })();
  if (!report.failed) return [state, ...refused];
  const { documentHash, lines, outcome, takenAt } = report.failed;
  const failedNumber = numbers.get(documentHash);
  const named = failedNumber === undefined ? "A version this page does not list" : `Version ${failedNumber}`;
  const turn = `the turn taken at ${when(takenAt)}`;
  const failed = outcome === "failed"
    ? `${named} failed on its machine, in ${turn}. Its gateway kept the version it ran.`
    : outcome === "refused"
      ? `${named} cannot run on its machine, found in ${turn}. Its gateway was not restarted.`
      : `${named} could not be tried in ${turn}: an outage on its machine, not a fault of the config.`;
  return [state, failed, ...lines, ...refused];
}

export function appsGatewaySupervisorRefusedReportLine({ at, reason }: NonNullable<AppsGatewaySupervisor["refusedReport"]>): string {
  return `LLM Router refused its report at ${when(at)}: ${reason}`;
}

// A report carries `binary` only once a preflight has run on that machine.
export function appsGatewaySupervisorVersionWarning(supervisor: AppsGatewaySupervisor, editorsVersion: string): string | undefined {
  if (supervisor.revokedAt) return undefined;
  const binary = supervisor.report?.binary;
  if (binary === undefined) return `${supervisor.name} has not said which claude it runs yet. It says so once it has checked a version.`;
  return appsGatewayVersionWarning(binary, editorsVersion, `${supervisor.name}'s gateway`);
}

const loopbackHosts = new Set(["127.0.0.1", "::1", "localhost"]);
const wildcardHosts = new Set(["0.0.0.0", "::"]);

function envNames({ oidc, session, store, upstream }: AppsGatewayDocument): string[] {
  const refs = [oidc.clientSecretRef, ...session.jwtSecretRefs, store.postgresUrlRef, ...(upstream.kind === "llmr" ? [] : [upstream.keyRef])];
  return [...new Set(refs.filter((ref) => ref.startsWith("env:")).map((ref) => ref.slice("env:".length)))];
}

// Shown once, with the token. `document` is the active version's, whose variables the supervisor's environment needs.
// `block` is what Copy copies, so it holds only lines a shell runs.
export function appsGatewaySupervisorTokenLines({ added, api, desktop, document }: {
  added: AppsGatewaySupervisorAdded;
  api: AppsGatewaySupervisors["api"];
  desktop: boolean;
  document?: AppsGatewayDocument;
}): { block: string[]; notes: string[]; title: string } {
  const host = api && (wildcardHosts.has(api.host) ? "<this machine's address>" : api.host.includes(":") ? `[${api.host}]` : api.host);
  // The supervisor refuses http to a host that is not loopback unless told it may.
  const plainHttp = api !== null && !loopbackHosts.has(api.host);
  const names = document ? envNames(document) : [];
  return {
    block: [
      `export LLMR_SUPERVISOR_TOKEN=${added.token}`,
      `llmr apps-gateway-supervisor --llmr-url ${api ? `http://${host}:${api.port}` : "<address>"} --state-dir <folder>${plainHttp ? " --allow-http" : ""}`
    ],
    notes: [
      ...(api ? [] : [desktop ? "A supervisor needs an LLM Router it can reach. Run llmr serve or the Docker image." : "The supervisor API is off. Start LLM Router with --supervisor-api-port."]),
      ...(names.length > 0 ? [`The supervisor's shell needs ${list.format(names)}, set to the gateway's secrets.`] : []),
      ...(plainHttp ? ["The supervisor API speaks plain http, which carries the token in the clear: --allow-http accepts that. Keep it on a network you trust."] : []),
      "On the gateway's machine, run these in a shell, with a folder of the supervisor's own as --state-dir:"
    ],
    title: `The token of ${added.supervisor.name}. It is shown this once: copy it now.`
  };
}

function live(supervisor: AppsGatewaySupervisor, now: number): boolean {
  return !supervisor.revokedAt && supervisor.seenAt !== undefined && now - Date.parse(supervisor.seenAt) < liveMs;
}

// The ones a publish counts: a confirmation says whether the replicas restart one at a time.
export function appsGatewayLiveSupervisorCount(supervisors: AppsGatewaySupervisor[], now: number): number {
  return supervisors.filter((supervisor) => live(supervisor, now)).length;
}

// Whether the page polls fast for a candidate's report. A failed read says nothing of the candidate, so the poll goes on
// as the last read that answered left it, and the next tick reads again.
export function appsGatewayPublishingAfterRead(publishing: boolean, load: AppsGatewayLoad<{ versions?: AppsGatewayVersions }>): boolean {
  if (load.state !== "loaded") return publishing;
  return load.result.versions?.versions.some((version) => version.state === "candidate") ?? false;
}

export type AppsGatewayPublishAskApi = Pick<NonNullable<Window["llmr"]>, "checkAppsGatewayDraft" | "getAppsGatewaySupervisors">;

// The check, then the confirmation. A remote gateway's supervisors are read again for it: a draft can be edited for longer
// than a supervisor stays live, and the count of the page's last read would then be 0.
export async function askAppsGatewayPublish(api: AppsGatewayPublishAskApi, { form, gatewayId, number, remote, versions }: {
  form?: AppsGatewayConfigState;
  gatewayId: string;
  number: number;
  remote: boolean;
  versions: AppsGatewayVersions;
}, now: () => number = Date.now): Promise<{ answer: AppsGatewayPreflight; confirm?: AppsGatewayConfirm; problems: string[] }> {
  const [answer, rows] = await Promise.all([api.checkAppsGatewayDraft({ gatewayId }), remote ? api.getAppsGatewaySupervisors({ gatewayId }) : undefined]);
  const supervisors = rows ? { supervisors: appsGatewayLiveSupervisorCount(rows.supervisors, now()) } : {};
  const confirm = appsGatewayConfirmation({ act: "publish", form, number, preflight: answer, versions, ...supervisors });
  return { answer, confirm, problems: !answer.problems && !confirm ? [appsGatewayPublishUnasked(number, versions.versions)] : [] };
}

export function appsGatewayOutsideCheckFailedLine(number: number, message: string): string {
  return `Version ${number} is active, but the check from outside could not run: ${message}`;
}

export function appsGatewayTurnLine({ kind, number, supervisor }: NonNullable<AppsGatewaySupervisors["turn"]>): string {
  return kind === "canary" ? `${supervisor} is trying version ${number}.` : `${supervisor} is following to version ${number}.`;
}

// A remote gateway's publish is refused with no live supervisor, where an owned gateway's hint reads the process. One whose
// reports are refused asks, but settles no turn, so it is named and not counted, as the publish's own refusal does.
export function appsGatewayRemotePublishHint(supervisors: AppsGatewaySupervisor[], now: number): string | undefined {
  if (supervisors.some((supervisor) => live(supervisor, now))) return undefined;
  const refused = supervisors.find(({ refusedReport, revokedAt }) => !revokedAt && refusedReport && now - Date.parse(refusedReport.at) < liveMs);
  return refused?.refusedReport
    ? `The supervisor ${refused.name} asks for versions, but LLM Router refuses its reports: ${refused.refusedReport.reason}`
    : "No supervisor is asking for versions.";
}

// A candidate's `updatedAt` is when it became the candidate. A follow turn held beside a candidate is one whose holder is
// still at work, since the server frees any other. The server counts the 8 minutes from the later of the holder's last
// poll and its own start, so a takeover can come later than this says, never sooner.
export function appsGatewayCandidateLine({ candidate, now, turn }: { candidate: AppsGatewayVersion; now: number; turn?: AppsGatewaySupervisors["turn"] }): string {
  if (turn) {
    const seenAt = Date.parse(turn.seenAt);
    if (now - seenAt >= liveMs) return `${turn.supervisor} has not answered since ${when(seenAt)}. Another supervisor takes over at ${when(seenAt + turnHoldMs)}.`;
    return turn.kind === "canary" && turn.number === candidate.number ? `${turn.supervisor} is trying it.` : `Waiting for ${turn.supervisor} to finish.`;
  }
  return now - Date.parse(candidate.updatedAt) >= liveMs ? "No supervisor has taken it. Cancel, or check the supervisors." : "Waiting for a supervisor.";
}

export function appsGatewayRemoteRemoveLines(providerNames: string[]): string[] {
  return [
    "Removing this gateway deletes its versions, its record, its supervisors and its history of events.",
    "Each supervisor keeps its gateway running as it is, and LLM Router refuses it from then on. Stop each on its own machine.",
    ...appsGatewayRemoveLines(providerNames).slice(1)
  ];
}
