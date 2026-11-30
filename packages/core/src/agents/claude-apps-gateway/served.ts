import type { AppsGatewayServed } from "@llmr/core/contracts/app";
import { claudeAppsGatewaySessionExpired, gatewayRequest, type ClaudeAppsGatewayAdminSession } from "@llmr/core/agents/claude-apps-gateway/session-store";
import { isRecord } from "@llmr/core/agents/local-providers/shared";

type SignedIn = Extract<AppsGatewayServed, { state: "signed-in" }>;
type Answer = { error: string } | { payload: Record<string, unknown> | undefined; response: Response; text: string };

const maxBytes = 65536;

export async function readAppsGatewayServed(session: ClaudeAppsGatewayAdminSession | undefined): Promise<AppsGatewayServed> {
  if (!session || claudeAppsGatewaySessionExpired(session)) return { state: "signed-out" };
  // A gateway that echoes the bearer must not get it into an error the page shows.
  const safe = (message: string) => (message.includes(session.accessToken) ? "The gateway's answer repeated a credential, so it is not shown." : message);
  const get = (path: string, label: string): Promise<Answer> =>
    gatewayRequest(`${session.gatewayUrl}${path}`, {
      headers: { accept: "application/json", authorization: `Bearer ${session.accessToken}` },
      method: "GET"
    }, label, { maxBytes, redirect: "manual", timeoutMs: 5000 }).catch((error: unknown) => ({ error: safe(error instanceof Error ? error.message : String(error)) }));
  const answers = await Promise.all([get("/v1/models", "model list"), get("/managed/settings", "managed settings"), get("/api/oauth/usage", "usage")]);
  if (answers.every((answer) => "response" in answer && (answer.response.status === 401 || answer.response.status === 403))) {
    return { state: "signed-out" };
  }
  const [models, settings, usage] = answers;
  const version = "response" in settings ? settings.response.headers.get("x-cc-gateway-version") : null;
  return {
    managedSettings: readSettings(settings),
    models: readJson(models, "model list", readModels),
    state: "signed-in",
    usage: readJson(usage, "usage", readUsage),
    ...(version ? { version } : {})
  };
}

function readSettings(answer: Answer): SignedIn["managedSettings"] {
  if ("error" in answer) return { error: answer.error, state: "unknown" };
  const { status } = answer.response;
  if (status === 404) return { state: "not-configured" };
  if (status < 200 || status >= 300) return { error: `The gateway answered ${status} to the managed settings call.`, state: "unknown" };
  if (Buffer.byteLength(answer.text) >= maxBytes) return { error: "The gateway's managed settings are larger than LLM Router reads.", state: "unknown" };
  return { state: "configured", text: answer.text };
}

function readJson<T>(answer: Answer, label: string, parse: (payload: Record<string, unknown>) => T): T | { error: string } {
  if ("error" in answer) return { error: answer.error };
  const { status } = answer.response;
  if (status < 200 || status >= 300) return { error: `The gateway answered ${status} to the ${label} call.` };
  try {
    return parse(answer.payload ?? malformed());
  } catch {
    return { error: `LLM Router could not read the gateway's ${label} answer.` };
  }
}

function readModels(payload: Record<string, unknown>): Exclude<SignedIn["models"], { error: string }> {
  return list(payload.data).map((value) => {
    const model = record(value);
    const maxInputTokens = model.max_input_tokens === undefined ? undefined : count(model.max_input_tokens);
    return { displayName: text(model.display_name), id: text(model.id), ...(maxInputTokens === undefined ? {} : { maxInputTokens }) };
  });
}

function readUsage(payload: Record<string, unknown>): Exclude<SignedIn["usage"], { error: string }> {
  const extra = record(payload.extra_usage);
  const caps = list(payload.limits)
    .map(record)
    .filter((limit) => limit.kind === "spend")
    .map((limit) => ({ percent: count(limit.percent), period: text(limit.group), resetsAt: text(limit.resets_at) }));
  return { caps, monthlyLimitCents: extra.monthly_limit === null ? null : count(extra.monthly_limit), usedCents: count(extra.used_credits) };
}

function count(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : malformed();
}

function record(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : malformed();
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : malformed();
}

function text(value: unknown): string {
  return typeof value === "string" && value ? value : malformed();
}

function malformed(): never {
  throw new Error("The answer does not have the route's shape.");
}
