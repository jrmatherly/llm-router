import type {
  AppsGatewayActor, AppsGatewayAdminRequest, AppsGatewayEvent, AppsGatewayProcess, AppsGatewayProcessView, AppsGatewayPublishBasis, AppsGatewayPublishDetail, GatewayProviderConfig,
  ManagedAppsGateway
} from "@llmr/core/contracts/app";
import { type AppsGatewayLoad, loadAppsGatewaySection } from "./apps-gateway-admin";
import { providerBaseUrl } from "./common";
import { formatAppError } from "./i18n";

export type AppsGatewayProcessApi = Pick<
  NonNullable<Window["llmr"]>,
  "getAppInfo" | "getAppsGatewayProcess" | "removeOwnedAppsGateway" | "setAppsGatewayOnQuit" | "startAppsGateway" | "stopAppsGateway"
>;
export type AppsGatewayProcessLoaded = { platform: string; view: AppsGatewayProcessView };
export type AppsGatewayOnQuitChoice = "follow" | "leave" | "stop";

const list = new Intl.ListFormat("en", { type: "conjunction" });

export function appsGatewayProcessLines(process: AppsGatewayProcess, events: AppsGatewayEvent[]): string[] {
  if (process.state === "unsupported") return ["LLM Router does not run a gateway on Windows."];
  if (process.state === "owned-elsewhere") return [`Another LLM Router, pid ${process.ownerPid}, runs this gateway. Start and stop it there.`];
  const asProcess = process.pid === undefined ? "" : ` as process ${process.pid}`;
  if (process.state === "running" && process.unwatched) {
    return [`Running${asProcess}. No LLM Router is watching it, so it is not restarted if it exits. Start takes it over.`];
  }
  if (process.state === "running") return [`Running${asProcess} since ${new Date(process.since).toLocaleString()}.`];
  if (process.state === "starting") return [`Starting${asProcess}.`];
  if (process.state === "stopped") return ["Stopped."];
  const { lastExit, nextStartAt } = process;
  if (!lastExit && nextStartAt === undefined) {
    // A refusal before the spawn leaves no exit and no retry, so the newest start or restart holds the reason. One older
    // than the crash is another act's outcome.
    const reason = events.find((event) => (event.action === "start" || event.action === "restart") && Date.parse(event.at) >= process.since)?.outcome;
    return reason ? ["Crashed.", reason] : ["Crashed."];
  }
  return [
    "Crashed.",
    ...(lastExit ? [lastExit.code === null ? `It was ended by ${lastExit.signal}.` : `It exited with code ${lastExit.code}.`] : []),
    ...(nextStartAt === undefined ? [] : [`LLM Router tries again at ${new Date(nextStartAt).toLocaleString()}.`])
  ];
}

export function appsGatewayRestartsLine(process: AppsGatewayProcess): string | undefined {
  return "restarts" in process ? `Automatic restarts since LLM Router started: ${process.restarts}` : undefined;
}

export function appsGatewayActorLabel(actor: AppsGatewayActor): string {
  if (actor.kind === "person") return actor.email ?? actor.sub ?? "A signed-in person";
  if (actor.kind === "remote-supervisor") return actor.name;
  return actor.kind === "operator" ? "Operator" : "LLM Router";
}

const appsGatewayPublishBasisWords: Record<AppsGatewayPublishBasis, string> = {
  admin: "as a gateway admin",
  "first-supervisor": "without an admin, because the gateway had never had a supervisor",
  "gateway-down": "without an admin, because the gateway was down",
  // The publish a remote supervisor makes on its own machine, of a version LLM Router sent it.
  llmr: "because LLM Router sent it",
  "no-admin-group": "without an admin, because the gateway names no admin group",
  "sign-in-failing": "without an admin, because sign-in was failing"
};

const publishResultWords: Record<AppsGatewayPublishDetail["result"], string | undefined> = {
  failed: "it failed",
  fault: "it failed with an error",
  outage: "it ended in an outage",
  published: undefined,
  waiting: "it waits for a supervisor to try it"
};

type PublishDetail = Partial<Pick<AppsGatewayPublishDetail, "document" | "result" | "supervisor" | "turn">>;

function publishDetail(detail: string | undefined): PublishDetail {
  let parsed: unknown;
  try {
    parsed = JSON.parse(detail ?? "");
  } catch {
    return {};
  }
  if (typeof parsed !== "object" || parsed === null) return {};
  const { document, result, supervisor, turn } = parsed as Record<string, unknown>;
  return {
    ...(typeof document === "string" && /^[0-9a-f]{64}$/.test(document) ? { document } : {}),
    ...(typeof result === "string" && Object.hasOwn(publishResultWords, result) ? { result: result as AppsGatewayPublishDetail["result"] } : {}),
    ...(typeof supervisor === "string" ? { supervisor } : {}),
    ...(turn === "canary" || turn === "follow" ? { turn } : {})
  };
}

// The actor's label comes before these words, and for a claim or a verdict it is the supervisor's name.
function turnWords(action: "claim" | "verdict", version: number | undefined, { result, turn }: PublishDetail): string {
  const number = version === undefined ? "" : ` version ${version}`;
  if (action === "claim") return turn === "canary" ? `took the canary's turn for${number}` : turn === "follow" ? `took a turn to follow${number}` : `took a turn for${number}`;
  if (!turn || !result) return `ended a turn for${number}`;
  const ended = publishResultWords[result];
  if (!ended) return turn === "canary" ? `ran${number} as the canary` : `followed to${number}`;
  return turn === "canary" ? `tried${number} as the canary, and ${ended}` : `tried to follow${number}, and ${ended}`;
}

export function appsGatewayEventWords(event: AppsGatewayEvent): string {
  const detail = publishDetail(event.detail);
  const basis = event.basis && `${appsGatewayPublishBasisWords[event.basis]}${event.basis === "sign-in-failing" && detail.supervisor ? ` on ${detail.supervisor}` : ""}`;
  if (event.action === "claim" || event.action === "verdict") return turnWords(event.action, event.version, detail);
  if (event.action === "cancel") return event.version === undefined ? "cancelled a publish" : `cancelled the publish of version ${event.version}`;
  if (event.action === "supervisor-add" || event.action === "supervisor-revoke") {
    return [event.action === "supervisor-add" ? "added a supervisor" : "revoked a supervisor", ...(basis ? [basis] : [])].join(" ");
  }
  if (event.action !== "publish" && event.action !== "rollback") return event.action;
  const { document, result } = detail;
  const ended = result && publishResultWords[result];
  // A rollback publishes a new version that holds the old document, so it is "rolled back with" that new version. One
  // that waits has not been tried yet.
  const verb = result === "waiting" ? "asked to" : "tried to";
  const words = [event.action === "publish" ? (ended ? `${verb} publish` : "published") : (ended ? `${verb} roll back` : "rolled back")];
  if (event.version !== undefined) words.push(event.action === "publish" ? `version ${event.version}` : `with version ${event.version}`);
  if (basis) words.push(basis);
  return [words.join(" "), ...(document ? [`document ${document.slice(0, 8)}`] : []), ...(ended ? [`and ${ended}`] : [])].join(", ");
}

export function appsGatewayOnQuitChoice(gateway: ManagedAppsGateway): AppsGatewayOnQuitChoice {
  return gateway.mode === "owned" && gateway.onQuit ? gateway.onQuit : "follow";
}

export function appsGatewayProviderNames(providers: GatewayProviderConfig[], url: string): string[] {
  const base = url.replace(/\/+$/, "");
  return providers.filter((provider) => {
    const providerUrl = providerBaseUrl(provider).replace(/\/+$/, "");
    return providerUrl === base || providerUrl.startsWith(`${base}/`);
  }).map((provider) => provider.name);
}

export function appsGatewayRemoveLines(providerNames: string[]): string[] {
  const deletes = "Removing this gateway stops its process and deletes its config, its secrets, its sign-in, the API key made for it, its folder and its history of events.";
  if (providerNames.length === 0) return [deletes];
  const names = list.format(providerNames);
  return [deletes, providerNames.length === 1 ? `The provider ${names} uses this gateway and is left in place.` : `The providers ${names} use this gateway and are left in place.`];
}

export async function loadAppsGatewayProcess(api: AppsGatewayProcessApi, gatewayId: string): Promise<AppsGatewayLoad<AppsGatewayProcessLoaded>> {
  return loadAppsGatewaySection(async () => {
    const [info, view] = await Promise.all([api.getAppInfo(), api.getAppsGatewayProcess({ gatewayId })]);
    return { platform: info.platform, view };
  });
}

type AppsGatewayProcessAnswer = { error?: string; load: AppsGatewayLoad<AppsGatewayProcessLoaded> };

// Only the newest read sets the section. An act's error is shown even from an older answer, so a Check again sent
// while the act ran does not drop it, and a plain read leaves the error as it is.
export function appsGatewayProcessUpdate(answer: AppsGatewayProcessAnswer, { act, latest }: { act: boolean; latest: boolean }): Partial<AppsGatewayProcessAnswer> {
  return { ...(act ? { error: answer.error ?? "" } : {}), ...(latest ? { load: answer.load } : {}) };
}

export async function runAppsGatewayProcessAct(
  api: AppsGatewayProcessApi,
  act: "start" | "stop",
  request: AppsGatewayAdminRequest
): Promise<AppsGatewayProcessAnswer> {
  let error: string | undefined;
  try {
    await (act === "start" ? api.startAppsGateway(request) : api.stopAppsGateway(request));
  } catch (caught) {
    error = formatAppError(caught);
  }
  return { error, load: await loadAppsGatewayProcess(api, request.gatewayId) };
}

export function setAppsGatewayOnQuit(
  persist: (write: () => Promise<ManagedAppsGateway[]>) => Promise<string | undefined>,
  api: AppsGatewayProcessApi,
  gatewayId: string,
  choice: AppsGatewayOnQuitChoice
): Promise<string | undefined> {
  return persist(() => api.setAppsGatewayOnQuit({ gatewayId, onQuit: choice === "follow" ? undefined : choice }));
}

export function removeOwnedAppsGateway(
  persist: (write: () => ReturnType<AppsGatewayProcessApi["removeOwnedAppsGateway"]>) => Promise<string | undefined>,
  api: AppsGatewayProcessApi,
  request: AppsGatewayAdminRequest
): Promise<string | undefined> {
  return persist(() => api.removeOwnedAppsGateway(request));
}
