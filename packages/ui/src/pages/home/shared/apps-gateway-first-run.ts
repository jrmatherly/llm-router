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
  return {
    adminGroups: form.adminGroups.split(/[,\n]/).map((group) => group.trim()).filter(Boolean),
    ...(binaryPath ? { binaryPath } : {}),
    clientId: form.clientId.trim(),
    clientSecret: form.clientSecret,
    issuer: form.issuer.trim(),
    name: form.name.trim(),
    port: Number(form.port.trim()),
    postgresUrl: form.postgresUrl.trim(),
    upstream: form.upstream === "anthropic" ? { apiKey: form.anthropicKey.trim(), kind: "anthropic" } : { kind: "llmr" }
  };
}

export function ownedAppsGatewayCreateReady(check: OwnedAppsGatewayFormCheck): boolean {
  return check.state === "checked" && check.result.problems.length === 0 && check.result.check?.ok !== false;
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
  return result.check ? [found] : [found, "This claude cannot check a config file, so LLM Router did not check it."];
}

export function appsGatewayKindOptions(platform: string | undefined): { note?: string; options: Array<{ label: string; value: AppsGatewayKind }> } {
  const remote = { label: "One that is already running", value: "remote" as const };
  if (platform === "win32") return { note: "LLM Router does not run a gateway on Windows, so only one that is already running can be added.", options: [remote] };
  return { options: [remote, { label: "One that LLM Router runs", value: "owned" }] };
}
