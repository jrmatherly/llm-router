import type { OwnedAppsGatewayDraft, OwnedAppsGatewayDraftCheck } from "@llmr/core/contracts/app";
import { formatAppError } from "./i18n";

export type AppsGatewayKind = "owned" | "remote";
export type OwnedAppsGatewayForm = {
  adminGroups: string;
  anthropicKey: string;
  binaryPath: string;
  clientId: string;
  clientSecret: string;
  issuer: string;
  name: string;
  port: string;
  postgresUrl: string;
  upstream: "anthropic" | "llmr";
};
export type OwnedAppsGatewayFormCheck =
  | { state: "checking" | "idle" }
  | { result: OwnedAppsGatewayDraftCheck; state: "checked" }
  | { error: string; state: "failed" };

export const emptyOwnedAppsGatewayForm: OwnedAppsGatewayForm = {
  adminGroups: "", anthropicKey: "", binaryPath: "", clientId: "", clientSecret: "", issuer: "", name: "", port: "", postgresUrl: "", upstream: "llmr"
};

export function ownedAppsGatewayDraft(form: OwnedAppsGatewayForm): OwnedAppsGatewayDraft {
  const binaryPath = form.binaryPath.trim();
  const port = form.port.trim();
  return {
    adminGroups: form.adminGroups.split(/[,\n]/).map((group) => group.trim()).filter(Boolean),
    ...(binaryPath ? { binaryPath } : {}),
    clientId: form.clientId.trim(),
    clientSecret: form.clientSecret,
    issuer: form.issuer.trim(),
    name: form.name.trim(),
    // Number() reads "1e3" and "0x1f90" as ports. NaN reaches the core, which answers its problem line.
    port: /^\d+$/.test(port) ? Number(port) : Number.NaN,
    postgresUrl: form.postgresUrl.trim(),
    upstream: form.upstream === "anthropic" ? { apiKey: form.anthropicKey.trim(), kind: "anthropic" } : { kind: "llmr" }
  };
}

export function ownedAppsGatewayCreateReady(check: OwnedAppsGatewayFormCheck): boolean {
  return check.state === "checked" && check.result.problems.length === 0 && check.result.check?.ok !== false;
}

// `request` counts edits, checks and creates: a check's answer counts only while nothing came after the check began.
export type OwnedAppsGatewayFormState = { busy: boolean; check: OwnedAppsGatewayFormCheck; error: string; form: OwnedAppsGatewayForm; request: number };
export type OwnedAppsGatewayFormAction =
  | { form: OwnedAppsGatewayForm; type: "edit" }
  | { type: "check-start" | "create-start" }
  | { check: OwnedAppsGatewayFormCheck; request: number; type: "check-done" }
  | { error?: string; form: OwnedAppsGatewayForm; type: "create-done" };

export const initialOwnedAppsGatewayFormState: OwnedAppsGatewayFormState = { busy: false, check: { state: "idle" }, error: "", form: emptyOwnedAppsGatewayForm, request: 0 };

export function ownedAppsGatewayFormReducer(state: OwnedAppsGatewayFormState, action: OwnedAppsGatewayFormAction): OwnedAppsGatewayFormState {
  switch (action.type) {
    case "edit":
      return { ...state, check: { state: "idle" }, form: action.form, request: state.request + 1 };
    case "check-start":
      return { ...state, check: { state: "checking" }, request: state.request + 1 };
    case "check-done":
      return action.request === state.request ? { ...state, check: action.check } : state;
    case "create-start":
      return { ...state, busy: true };
    case "create-done":
      return { ...state, busy: false, check: { state: "idle" }, error: action.error ?? "", form: action.form, request: state.request + 1 };
  }
}

export function ownedAppsGatewayCreateAllowed(state: OwnedAppsGatewayFormState): boolean {
  return !state.busy && ownedAppsGatewayCreateReady(state.check);
}

export async function checkOwnedAppsGatewayForm(
  api: Pick<NonNullable<Window["llmr"]>, "checkOwnedAppsGatewayDraft">,
  form: OwnedAppsGatewayForm
): Promise<OwnedAppsGatewayFormCheck> {
  try {
    return { result: await api.checkOwnedAppsGatewayDraft(ownedAppsGatewayDraft(form)), state: "checked" };
  } catch (error) {
    return { error: formatAppError(error), state: "failed" };
  }
}

export async function createOwnedAppsGatewayFromForm(
  create: (draft: OwnedAppsGatewayDraft) => Promise<string | undefined>,
  form: OwnedAppsGatewayForm
): Promise<{ error?: string; form: OwnedAppsGatewayForm }> {
  const error = await create(ownedAppsGatewayDraft(form));
  return { error, form: { ...form, anthropicKey: "", clientSecret: "", postgresUrl: "" } };
}

export function ownedAppsGatewayCheckLines(result: OwnedAppsGatewayDraftCheck): string[] {
  if (!result.binary) return [];
  const found = `Found claude ${result.binary.version} at ${result.binary.path}.`;
  if (!result.check) return [found, "This claude cannot check a config file, so LLM Router did not check it."];
  return result.check.ok ? [found, "The gateway accepted this config."] : [found];
}

export function appsGatewayKindOptions(platform: string | undefined): { note?: string; options: Array<{ label: string; value: AppsGatewayKind }> } {
  const remote = { label: "One that is already running", value: "remote" as const };
  if (platform === "win32") return { note: "LLM Router does not run a gateway on Windows, so only one that is already running can be added.", options: [remote] };
  return { options: [remote, { label: "One that LLM Router runs", value: "owned" }] };
}
