import type {
  AppsGatewayAdminRequest, AppsGatewayCopyRequest, AppsGatewayDraftRequest, AppsGatewayDraftSecret, AppsGatewayExport, AppsGatewayPreflight, AppsGatewayProcess, AppsGatewayProcessRequest,
  AppsGatewayPublishCheck, AppsGatewayPublishResult, AppsGatewayPublishVersionRequest, AppsGatewayRemoteConfigRequest, AppsGatewayRollbackRequest, AppsGatewayVersion, AppsGatewayVersions, AppsGatewayVersionState
} from "@llmr/core/contracts/app";

type AppsGatewaySecretEdit = { state: "kept" } | { state: "new"; value: string };
export type AppsGatewayValueSecret = Exclude<AppsGatewayDraftSecret, "signingSecret">;
export type AppsGatewayConfigList = "adminGroups" | "allowedEmailDomains" | "allowedGroups";
export type AppsGatewayConfigText = "clientId" | "drainSeconds" | "extra" | "groupsClaim" | "issuer" | "note" | "ttlHours";

export type AppsGatewayRemoteName = "clientSecret" | "postgresUrl" | "upstreamApiKey";
// A remote gateway's secrets are variables on its own machine, so the form holds their names and never a value. `create`
// exists only before its first version, the one time listen can be set; `baseUrl` only for an `llmr-at` upstream.
type AppsGatewayRemoteForm = {
  baseUrl?: string;
  create?: { host: string; port: string; publicUrl: string };
  names: Record<AppsGatewayRemoteName, string>;
  signingNames: string[];
};

// Numbers and the raw block are kept as typed. A secret is never a saved value: "kept" leaves the saved one in place.
// `upstreamApiKey` exists only for an Anthropic upstream. `signing.secrets` lines up with the loaded list of signing secrets.
// `signing.add` is a remote gateway's new first signing secret, by its variable's name.
type AppsGatewayConfigForm = Record<AppsGatewayConfigList, string[]> & Record<AppsGatewayConfigText, string> & {
  autoIncludeBuiltinModels: boolean;
  number: number;
  remote?: AppsGatewayRemoteForm;
  secrets: { clientSecret: AppsGatewaySecretEdit; postgresUrl: AppsGatewaySecretEdit; upstreamApiKey?: AppsGatewaySecretEdit };
  signing: { add?: string; rotate: boolean; secrets: Array<"dropped" | "kept"> };
  updatedAt: string;
};
export type AppsGatewayConfigState = { current: AppsGatewayConfigForm; loaded: AppsGatewayConfigForm };
export type AppsGatewayConfigAct = "copy" | "discard" | "publish" | "rollback";
export type AppsGatewayConfirm = { act: AppsGatewayConfigAct; lines: string[]; number: number; seen?: string };
export type AppsGatewayConfigAction =
  | { type: "load"; version: AppsGatewayVersion }
  | { field: AppsGatewayConfigText; type: "field"; value: string }
  | { type: "auto-include"; value: boolean }
  | { list: AppsGatewayConfigList; type: "list-add"; value: string }
  | { index: number; list: AppsGatewayConfigList; type: "list-remove" }
  | { name: AppsGatewayValueSecret; type: "secret-set"; value: string }
  | { name: AppsGatewayValueSecret; type: "secret-clear" }
  | { rotate: boolean; type: "rotate" }
  | { dropped: boolean; position: number; type: "signing-drop" }
  | { field: keyof NonNullable<AppsGatewayRemoteForm["create"]>; type: "remote-listen"; value: string }
  | { kind: "anthropic" | "llmr-at"; type: "remote-upstream" }
  | { type: "remote-base-url"; value: string }
  | { name: AppsGatewayRemoteName; type: "remote-name"; value: string }
  | { type: "signing-add"; value: string };

const envRefPrefix = "env:";
const nameOf = (ref: string) => (ref.startsWith(envRefPrefix) ? ref.slice(envRefPrefix.length) : ref);

// With no draft, `version` is the active one, and a save sends its `updatedAt`. Its note describes that version, a
// rollback's say, so a new draft starts with none.
export function loadAppsGatewayConfig(version: AppsGatewayVersion): AppsGatewayConfigState {
  const { document } = version;
  const form: AppsGatewayConfigForm = {
    adminGroups: [...document.adminGroups],
    allowedEmailDomains: [...document.oidc.allowedEmailDomains],
    allowedGroups: [...document.oidc.allowedGroups],
    autoIncludeBuiltinModels: document.autoIncludeBuiltinModels,
    clientId: document.oidc.clientId,
    drainSeconds: String(document.drainSeconds),
    extra: Object.keys(document.extra).length === 0 ? "" : JSON.stringify(document.extra, null, 2),
    groupsClaim: document.oidc.groupsClaim ?? "",
    issuer: document.oidc.issuer,
    note: version.state === "draft" ? (version.note ?? "") : "",
    number: version.number,
    // Only a remote gateway's document has a public address.
    ...(document.listen.publicUrl === undefined ? {} : { remote: loadRemote(document) }),
    secrets: { clientSecret: { state: "kept" }, postgresUrl: { state: "kept" }, ...(document.upstream.kind === "anthropic" ? { upstreamApiKey: { state: "kept" } } : {}) },
    signing: { rotate: false, secrets: document.session.jwtSecretRefs.map(() => "kept") },
    ttlHours: String(document.session.ttlHours),
    updatedAt: version.updatedAt
  };
  return { current: form, loaded: form };
}

function loadRemote({ oidc, session, store, upstream }: AppsGatewayVersion["document"]): AppsGatewayRemoteForm {
  return {
    ...(upstream.kind === "llmr-at" ? { baseUrl: upstream.baseUrl } : {}),
    names: { clientSecret: nameOf(oidc.clientSecretRef), postgresUrl: nameOf(store.postgresUrlRef), upstreamApiKey: upstream.kind === "llmr" ? "" : nameOf(upstream.keyRef) },
    signingNames: session.jwtSecretRefs.map(nameOf)
  };
}

// A remote gateway with no version yet. Its first signing secret is `signing.add`, as "Add a signing secret" sets it.
export function newAppsGatewayRemoteConfig(publicUrl: string): AppsGatewayConfigState {
  const form: AppsGatewayConfigForm = {
    adminGroups: [],
    allowedEmailDomains: [],
    allowedGroups: [],
    autoIncludeBuiltinModels: true,
    clientId: "",
    drainSeconds: "25",
    extra: "",
    groupsClaim: "",
    issuer: "",
    note: "",
    number: 0,
    remote: { create: { host: "0.0.0.0", port: "", publicUrl }, names: { clientSecret: "", postgresUrl: "", upstreamApiKey: "" }, signingNames: [] },
    secrets: { clientSecret: { state: "kept" }, postgresUrl: { state: "kept" } },
    signing: { rotate: false, secrets: [] },
    ttlHours: "8",
    updatedAt: ""
  };
  return { current: form, loaded: form };
}

const secretNameRule = /^GATEWAY_SECRET_[A-Z0-9_]{1,48}$/;

// The supervisor reads a secret only from a variable with this prefix, which is the operator's consent to hand it on.
export function appsGatewaySecretNameProblem(name: string): string | undefined {
  return secretNameRule.test(name) ? undefined : "A secret is read only from a variable named GATEWAY_SECRET_ and 1 to 48 of A to Z, 0 to 9 and _.";
}

// The signing secrets as the saved draft will list them: the added one first, then those kept.
export function appsGatewaySigningNames({ current }: AppsGatewayConfigState): string[] {
  const kept = (current.remote?.signingNames ?? []).filter((_, index) => current.signing.secrets[index] !== "dropped");
  return current.signing.add === undefined ? kept : [current.signing.add, ...kept];
}

// A re-read never overwrites what the person typed: a stale save then answers the server's sentence instead.
export function appsGatewayConfigFormAfterRead(form: AppsGatewayConfigState | undefined, versions: AppsGatewayVersion[]): AppsGatewayConfigState | undefined {
  if (form && appsGatewayConfigChanged(form)) return form;
  const shown = versions.find((version) => version.state === "draft");
  const opened = (version: AppsGatewayVersion | undefined) => version && form?.loaded.number === version.number && form.loaded.updatedAt === version.updatedAt;
  if (shown) return opened(shown) ? form : loadAppsGatewayConfig(shown);
  return opened(versions.find((version) => version.state === "active")) ? form : undefined;
}

// The copy replaces the draft, which always holds the highest number, so it takes the number after every other version.
export function appsGatewayRollbackCandidate(target: AppsGatewayVersion, versions: AppsGatewayVersion[]): AppsGatewayVersion {
  const number = Math.max(0, ...versions.filter((version) => version.state !== "draft").map((version) => version.number)) + 1;
  return { ...target, number, state: "draft" };
}

function edit(state: AppsGatewayConfigState, change: Partial<AppsGatewayConfigForm>): AppsGatewayConfigState {
  return { ...state, current: { ...state.current, ...change } };
}

export function appsGatewayConfigReducer(state: AppsGatewayConfigState, action: AppsGatewayConfigAction): AppsGatewayConfigState {
  const { current } = state;
  const { remote } = current;
  switch (action.type) {
    case "load":
      return loadAppsGatewayConfig(action.version);
    case "field":
      return edit(state, { [action.field]: action.value });
    case "auto-include":
      return edit(state, { autoIncludeBuiltinModels: action.value });
    case "list-add": {
      const value = action.value.trim();
      return !value || current[action.list].includes(value) ? state : edit(state, { [action.list]: [...current[action.list], value] });
    }
    case "list-remove":
      return edit(state, { [action.list]: current[action.list].filter((_, index) => index !== action.index) });
    case "secret-set":
    case "secret-clear": {
      if (remote || !current.secrets[action.name]) return state;
      const value = action.type === "secret-set" ? action.value : "";
      return edit(state, { secrets: { ...current.secrets, [action.name]: value ? { state: "new", value } : { state: "kept" } } });
    }
    case "rotate":
      return remote ? state : edit(state, { signing: { ...current.signing, rotate: action.rotate } });
    case "remote-listen":
      return remote?.create ? edit(state, { remote: { ...remote, create: { ...remote.create, [action.field]: action.value } } }) : state;
    case "remote-upstream": {
      if (!remote?.create) return state;
      const { baseUrl, ...rest } = remote;
      return edit(state, { remote: action.kind === "llmr-at" ? { ...rest, baseUrl: baseUrl ?? "" } : rest });
    }
    case "remote-base-url":
      return remote?.baseUrl === undefined ? state : edit(state, { remote: { ...remote, baseUrl: action.value } });
    case "remote-name":
      return remote ? edit(state, { remote: { ...remote, names: { ...remote.names, [action.name]: action.value.trim() } } }) : state;
    case "signing-add": {
      if (!remote) return state;
      const { add: _, ...signing } = current.signing;
      const value = action.value.trim();
      return edit(state, { signing: value ? { ...signing, add: value } : signing });
    }
    case "signing-drop":
      // The first signs the gateway's tokens, and the server refuses to drop it.
      if (action.position < 1 || action.position >= current.signing.secrets.length) return state;
      return edit(state, { signing: { ...current.signing, secrets: current.signing.secrets.map((kept, index) => (index === action.position ? (action.dropped ? "dropped" : "kept") : kept)) } });
  }
}

function comparable(form: AppsGatewayConfigForm): string {
  const extra = parseAppsGatewayExtra(form.extra);
  return JSON.stringify({ ...form, extra: "extra" in extra ? extra.extra : form.extra });
}

export function appsGatewayConfigChanged(state: AppsGatewayConfigState): boolean {
  return comparable(state.current) !== comparable(state.loaded);
}

const extraNotObject = "The raw block must be a JSON object.";
// LLM Router's render writes these blocks itself. The twin is in
// packages/core/src/agents/claude-apps-gateway/supervisor/document.ts, which the renderer cannot import.
const typedTopLevelKeys: ReadonlySet<string> = new Set(["listen", "oidc", "session", "store", "upstreams", "admin", "auto_include_builtin_models"]);

function holdsExpansion(value: unknown): boolean {
  if (typeof value === "string") return value.includes("${");
  if (Array.isArray(value)) return value.some(holdsExpansion);
  if (typeof value === "object" && value !== null) return Object.entries(value).some(([key, item]) => holdsExpansion(key) || holdsExpansion(item));
  return false;
}

// The server's checks in its order, with its words for `${` and a reserved key, so the form shows them before a save.
export function parseAppsGatewayExtra(text: string): { extra: Record<string, unknown> } | { problem: string } {
  if (!text.trim()) return { extra: {} };
  let extra: unknown;
  try {
    extra = JSON.parse(text);
  } catch {
    return { problem: extraNotObject };
  }
  if (typeof extra !== "object" || extra === null || Array.isArray(extra)) return { problem: extraNotObject };
  if (holdsExpansion(extra)) return { problem: "the gateway's extra must not hold \"${\"" };
  const reserved = Object.keys(extra).find((key) => typedTopLevelKeys.has(key));
  if (reserved) return { problem: `the gateway's extra must not hold ${reserved}: LLM Router writes that block itself` };
  return { extra: extra as Record<string, unknown> };
}

// As the first-run form reads a port: Number() would take "1e3". A value that is not a number goes as NaN, which is
// null over JSON, and the server answers its problem.
function wholeNumber(text: string): number {
  return /^\d+$/.test(text.trim()) ? Number(text.trim()) : Number.NaN;
}

function decimal(text: string): number {
  return /^\d+(\.\d+)?$/.test(text.trim()) ? Number(text.trim()) : Number.NaN;
}

function requestFields(current: AppsGatewayConfigForm, extra: Record<string, unknown>): AppsGatewayDraftRequest["fields"] {
  const groupsClaim = current.groupsClaim.trim();
  return {
    adminGroups: current.adminGroups,
    autoIncludeBuiltinModels: current.autoIncludeBuiltinModels,
    drainSeconds: wholeNumber(current.drainSeconds),
    extra,
    oidc: {
      allowedEmailDomains: current.allowedEmailDomains,
      allowedGroups: current.allowedGroups,
      clientId: current.clientId.trim(),
      ...(groupsClaim ? { groupsClaim } : {}),
      issuer: current.issuer.trim()
    },
    ttlHours: decimal(current.ttlHours)
  };
}

// One line for any number of bad names, since the rule is the same for each.
function nameProblems(names: Array<string | undefined>): string[] {
  const problem = names.map((name) => (name === undefined ? undefined : appsGatewaySecretNameProblem(name))).find(Boolean);
  return problem ? [problem] : [];
}

// The panel adds the admin handle. A save that sends no note clears it, so the loaded note goes back unless edited. A
// remote gateway's save sends only the names and the address that changed.
export function appsGatewayDraftRequest(state: AppsGatewayConfigState, gatewayId: string): { problems: string[] } | { request: AppsGatewayDraftRequest } {
  const { current, loaded } = state;
  const extra = parseAppsGatewayExtra(current.extra);
  if ("problem" in extra) return { problems: [extra.problem] };
  const secrets = Object.fromEntries(
    Object.entries(current.secrets).flatMap(([name, secret]) => (secret?.state === "new" ? [[name, secret.value]] : []))
  ) as NonNullable<AppsGatewayDraftRequest["secrets"]>;
  const names = Object.fromEntries(
    Object.entries(current.remote?.names ?? {}).filter(([name, value]) => loaded.remote?.names[name as AppsGatewayRemoteName] !== value)
  ) as NonNullable<AppsGatewayDraftRequest["names"]>;
  const problems = nameProblems([...Object.values(names), current.signing.add]);
  if (problems.length > 0) return { problems };
  const baseUrl = current.remote?.baseUrl?.trim();
  const drop = current.signing.secrets.flatMap((kept, index) => (kept === "dropped" ? [index] : []));
  const { add, rotate } = current.signing;
  const note = current.note.trim();
  return {
    request: {
      fields: requestFields(current, extra.extra),
      gatewayId,
      ...(Object.keys(names).length > 0 ? { names } : {}),
      ...(note ? { note } : {}),
      ...(Object.keys(secrets).length > 0 ? { secrets } : {}),
      ...(drop.length > 0 || rotate || add ? { signing: { ...(add ? { add } : {}), ...(drop.length > 0 ? { drop } : {}), ...(rotate ? { rotate: true as const } : {}) } } : {}),
      updatedAt: current.updatedAt,
      ...(baseUrl !== undefined && baseUrl !== loaded.remote?.baseUrl ? { upstreamBaseUrl: baseUrl } : {})
    }
  };
}

// A remote gateway's version 1, from the form `newAppsGatewayRemoteConfig` opened.
export function appsGatewayRemoteConfigRequest({ current }: AppsGatewayConfigState, gatewayId: string): { problems: string[] } | { request: AppsGatewayRemoteConfigRequest } {
  const { remote } = current;
  if (!remote?.create) return { problems: ["This gateway has a config already."] };
  const extra = parseAppsGatewayExtra(current.extra);
  if ("problem" in extra) return { problems: [extra.problem] };
  const jwtSecret = current.signing.add ?? "";
  const problems = nameProblems([...Object.values(remote.names), jwtSecret]);
  if (problems.length > 0) return { problems };
  const { host, port, publicUrl } = remote.create;
  return {
    request: {
      fields: { ...requestFields(current, extra.extra), listen: { host: host.trim(), port: wholeNumber(port) }, publicUrl: publicUrl.trim() },
      gatewayId,
      names: { ...remote.names, jwtSecret },
      upstream: remote.baseUrl === undefined ? { kind: "anthropic" } : { baseUrl: remote.baseUrl.trim(), kind: "llmr-at" }
    }
  };
}

const versionStateLabels: Record<AppsGatewayVersionState, string> = {
  active: "Active",
  candidate: "Publishing",
  draft: "Draft",
  failed: "Failed",
  superseded: "Superseded"
};

export function appsGatewayVersionStateLabel(state: AppsGatewayVersionState): string {
  return versionStateLabels[state];
}

// A running gateway that no LLM Router watches is published to, so it gets no hint.
export function appsGatewayPublishHint(process: AppsGatewayProcess): string | undefined {
  return process.state === "stopped" ? "Start the gateway to publish." : undefined;
}

const list = new Intl.ListFormat("en", { type: "conjunction" });
const secretWords: Record<AppsGatewayDraftSecret, string> = {
  clientSecret: "the client secret",
  postgresUrl: "the Postgres URL",
  signingSecret: "a signing secret",
  upstreamApiKey: "the Anthropic API key"
};

function draftLine(verb: "deletes" | "replaces", draft: AppsGatewayVersion, newSecrets: AppsGatewayDraftSecret[]): string {
  const named = `This ${verb} the draft, version ${draft.number}${draft.note ? ` ("${draft.note}")` : ""}`;
  return newSecrets.length === 0 ? `${named}.` : `${named}, and the new values it holds for ${list.format(newSecrets.map((name) => secretWords[name]))}.`;
}

// The drain is the live process's, which is the one that is ended. `supervisors`, the live ones, is given for a remote
// gateway, whose binaries are on other machines and are named by no check.
export function appsGatewayPublishConfirmLines({ active, candidate, preflight, supervisors }: {
  active: AppsGatewayVersion;
  candidate: AppsGatewayVersion;
  preflight?: Pick<Extract<AppsGatewayPreflight, { binaryVersion: string }>, "binaryVersion" | "liveVersion">;
  supervisors?: number;
}): string[] {
  const { drainSeconds } = active.document;
  const lines = supervisors === undefined
    ? [
        `Publish version ${candidate.number}? It is tried beside the live gateway first, and the gateway restarts on it only if the trial passes.`,
        `While it restarts, connections are refused for up to ${drainSeconds} seconds, and a reply still streaming then is cut.`
      ]
    : [
        `Publish version ${candidate.number}? A supervisor tries it beside its gateway first, and restarts that gateway on it only if the trial passes. The other supervisors then follow it.`,
        supervisors > 1
          ? `The replicas restart one at a time. Each refuses connections for up to ${drainSeconds} seconds, and a reply still streaming then is cut.`
          : `With one supervisor, its gateway is the whole gateway: connections are refused for up to ${drainSeconds} seconds, and a reply still streaming then is cut.`
      ];
  const signing = active.document.session.jwtSecretRefs[0];
  if (signing && !candidate.document.session.jwtSecretRefs.includes(signing)) {
    lines.push("This version no longer holds the secret that signs today's tokens, so every access token is refused at once. A person is back when their client refreshes or signs in again.");
  }
  if (candidate.document.adminGroups.length === 0) lines.push("After this, the gateway names no admin group, and a publish will need no admin.");
  if (supervisors !== undefined) return lines;
  const binary = preflight && releaseOf(preflight.binaryVersion);
  const live = preflight?.liveVersion && releaseOf(preflight.liveVersion);
  if (preflight?.liveVersion && binary && live && compareReleases(binary, live) !== 0) {
    lines.push(`The trial and the restart run claude ${preflight.binaryVersion}. The live gateway runs ${preflight.liveVersion}.`);
  }
  return lines;
}

function unsavedLine(form: AppsGatewayConfigState | undefined): string[] {
  if (!form || !appsGatewayConfigChanged(form)) return [];
  const typed = (Object.keys(form.current.secrets) as AppsGatewayValueSecret[]).filter((name) => form.current.secrets[name]?.state === "new");
  const named = typed.length === 0 ? "" : `, among them the new values for ${list.format(typed.map((name) => secretWords[name]))}`;
  return [`The unsaved changes in the form are discarded${named}.`];
}

// Built when the person asks. `seen` is the draft's `updatedAt` as the list showed it then, absent with no draft.
// `supervisors` is given for a remote gateway, whose check passes when the draft renders.
export function appsGatewayConfirmation({ act, form, number, preflight, supervisors, versions }: {
  act: AppsGatewayConfigAct;
  form?: AppsGatewayConfigState;
  number: number;
  preflight?: AppsGatewayPreflight;
  supervisors?: number;
  versions: AppsGatewayVersions;
}): AppsGatewayConfirm | undefined {
  const draft = versions.versions.find((version) => version.state === "draft");
  const active = versions.versions.find((version) => version.state === "active");
  const asked = (lines: string[]): AppsGatewayConfirm => ({ act, lines, number, ...(draft ? { seen: draft.updatedAt } : {}) });
  // A rollback's confirmation names the binary of the last check that passed, since the binary is the gateway's.
  const binary = preflight && "binaryVersion" in preflight ? preflight : undefined;
  const passed = supervisors === undefined ? binary : preflight && "rendered" in preflight ? preflight : undefined;
  switch (act) {
    case "discard":
      return draft ? asked([`Discard the draft, version ${draft.number}?`, draftLine("deletes", draft, versions.newSecrets)]) : undefined;
    case "copy":
      return asked([...(draft ? [`Copy version ${number} into the draft?`, draftLine("replaces", draft, versions.newSecrets)] : [`Copy version ${number} into a new draft?`]), ...unsavedLine(form)]);
    case "publish":
      // The check's problems stop the publish, so the confirmation waits for a check that passed and can name its binary.
      return draft?.number === number && active && passed ? asked(appsGatewayPublishConfirmLines({ active, candidate: draft, preflight: binary, supervisors })) : undefined;
    case "rollback": {
      const target = versions.versions.find((version) => version.number === number);
      if (!target) return undefined;
      const publish = active ? appsGatewayPublishConfirmLines({ active, candidate: appsGatewayRollbackCandidate(target, versions.versions), preflight: binary, supervisors }) : [];
      // A rollback copies before it publishes, and a refusal after the copy leaves the copy as the draft.
      return asked([
        `Roll back to version ${number}? It is copied into a new draft, which is then published.`,
        ...(draft ? [draftLine("replaces", draft, versions.newSecrets)] : []),
        ...unsavedLine(form),
        "A refusal before the copy is made changes nothing. After the copy, a refusal, an outage or an error leaves the copy as the draft, and a failed trial or restart marks it Failed and leaves no draft.",
        ...publish
      ]);
    }
  }
}

// A check that passed with no confirmation to show: the refusal the server would give, in its words and its order.
export function appsGatewayPublishUnasked(number: number, versions: AppsGatewayVersion[]): string {
  const version = versions.find((version) => version.number === number);
  if (!version) return `The gateway has no version ${number}.`;
  if (version.state !== "draft") return `Version ${number} is ${version.state}, and only the draft is published. Copy it into the draft to publish it again.`;
  return "This gateway has no active version.";
}

type AppsGatewayConfirmRequest =
  | { act: "copy"; request: AppsGatewayCopyRequest }
  | { act: "discard"; request: AppsGatewayProcessRequest }
  | { act: "publish"; request: AppsGatewayPublishVersionRequest }
  | { act: "rollback"; request: AppsGatewayRollbackRequest };

// From the confirmation alone, never the list or the form as they are at the click.
export function appsGatewayConfirmRequest({ act, number, seen }: AppsGatewayConfirm, { adminHandle, gatewayId }: AppsGatewayAdminRequest): AppsGatewayConfirmRequest {
  const request = { ...(adminHandle ? { adminHandle } : {}), gatewayId, number };
  switch (act) {
    case "discard":
      return { act, request: { gatewayId } };
    case "copy":
      return { act, request };
    case "publish":
      return { act, request: { ...request, updatedAt: seen ?? "" } };
    case "rollback":
      return { act, request: { ...request, ...(seen ? { draftUpdatedAt: seen } : {}) } };
  }
}

const noConfig = "This gateway has no config in LLM Router yet.";

// The versions read refuses a remote gateway with no version by this sentence alone, and the page then offers the create.
export function appsGatewayHasNoConfig(message: string): boolean {
  return message === noConfig;
}

const staleDraft = "The draft changed since you opened it.";

// The server tells a stale draft from its other refusals only by this sentence.
export function appsGatewayDraftStale(problems: string[]): boolean {
  return problems.includes(staleDraft);
}

export function appsGatewayExportLine(number: number, { envNames, filename }: Pick<AppsGatewayExport, "envNames" | "filename">): string {
  const named = `Version ${number} as ${filename}.`;
  return envNames.length === 0 ? `${named} The file holds no secret.` : `${named} The file names its secrets and holds none of them: set ${list.format(envNames)} where the gateway reads it.`;
}

const checkLabels: Record<AppsGatewayPublishCheck["name"], string> = {
  admin: "Admin read with your sign-in",
  models: "Models with your sign-in",
  reachable: "Reachable with no token"
};

function checkLine({ detail, name, ok }: AppsGatewayPublishCheck): string {
  return `${checkLabels[name]}: ${ok === "skipped" ? "skipped" : ok ? "passed" : "failed"}. ${detail}`;
}

export function appsGatewayPublishResultLines(result: AppsGatewayPublishResult): string[] {
  switch (result.outcome) {
    case "refused":
      return ["Nothing was published.", ...result.problems, ...(appsGatewayDraftStale(result.problems) ? ["Load the draft again to see what changed."] : [])];
    case "published":
      // Checks run only after a restart, so `restarted` is what the page keys on.
      return result.restarted
        ? [
            `Version ${result.version} is live. The gateway restarted on it.`,
            ...result.checks.map(checkLine),
            "LLM Router made the check with no token, so Activity shows it as a refused request for /v1/models with a missing token.",
            "No check can find, before a person signs in, a wrong client secret, an upstream that does not answer, an address rule that admits no one, or admin or allowed groups that no one is in."
          ]
        : [`Version ${result.version} is live. The gateway already ran the same config, so it did not restart.`];
    case "failed":
      // A failed trial leaves a crashed gateway down, so this never says the gateway runs. A swap refused before it
      // touched anything cannot happen on a crashed gateway.
      return [
        `Version ${result.version} failed. The active version stays active. If it failed after the restart, the gateway was started again on the active version. Copy it into the draft to correct it.`,
        ...result.lines
      ];
    case "outage":
      return [
        `Version ${result.version} is the draft again. The active version failed as well, so the fault is likely outside the config, such as the database or the identity provider.`,
        // The result does not say whether both trials failed or the restore after the swap did, so this holds for both.
        "The gateway may be down. If it is, LLM Router keeps starting the active version. Process shows whether it runs.",
        ...result.lines
      ];
    case "waiting":
      return [`Version ${result.version} waits for a supervisor to try it.`];
  }
}

// A failed check changes no state, so the way back is the version that was live before this one. Until the re-read
// shows the published version as active, the list is the one from before the publish and would name the wrong version.
export function appsGatewayRollbackAfterChecks(result: AppsGatewayPublishResult | undefined, versions: AppsGatewayVersion[]): number | undefined {
  if (result?.outcome !== "published" || !result.checks.some((check) => check.ok === false)) return undefined;
  if (!versions.some((version) => version.number === result.version && version.state === "active")) return undefined;
  const before = versions.filter((version) => version.state === "superseded").map((version) => version.number);
  return before.length === 0 ? undefined : Math.max(...before);
}

// `claude --version` prints "2.1.336 (Claude Code)", and the landing page may give the bare release.
function releaseOf(version: string): number[] | undefined {
  return version.match(/\d+(?:\.\d+)+/)?.[0].split(".").map(Number);
}

function compareReleases(left: number[], right: number[]): number {
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

export function appsGatewayVersionWarning(gatewayVersion: string | undefined, editorsVersion: string, subject = "The gateway"): string | undefined {
  const running = gatewayVersion === undefined ? undefined : releaseOf(gatewayVersion);
  const editors = releaseOf(editorsVersion);
  if (!running || !editors) return undefined;
  const order = compareReleases(running, editors);
  if (order === 0) return undefined;
  const shown = running.join(".");
  return order < 0
    ? `${subject} runs claude ${shown}, older than ${editorsVersion}, the release these fields were written for. A field it does not know fails the check.`
    : `${subject} runs claude ${shown}, newer than ${editorsVersion}, the release these fields were written for. A key added since then goes in the raw block.`;
}
