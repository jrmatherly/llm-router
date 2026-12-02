import type { AppsGatewayServed } from "@llmr/core/contracts/app";
import { credentialInError, list, malformed, parseAnswer, record, statusSentence, text } from "@llmr/core/agents/claude-apps-gateway/answer-shape";
import { claudeAppsGatewaySessionExpired, gatewayRequest, type ClaudeAppsGatewayAdminSession } from "@llmr/core/agents/claude-apps-gateway/session-store";

type SignedIn = Extract<AppsGatewayServed, { state: "signed-in" }>;
type Answer = { error: string } | { payload: Record<string, unknown> | undefined; response: Response; text: string };

const maxBytes = 65536;

export async function readAppsGatewayServed(session: ClaudeAppsGatewayAdminSession | undefined): Promise<AppsGatewayServed> {
  if (!session || claudeAppsGatewaySessionExpired(session)) return { state: "signed-out" };
  // A request that throws can name the bearer, as fetch does for a header value it refuses; that must not reach the page.
  const safe = (message: string) => (message.includes(session.accessToken) ? credentialInError : message);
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
  if (status < 200 || status >= 300) return { error: statusSentence(status, "managed settings"), state: "unknown" };
  if (Buffer.byteLength(answer.text) >= maxBytes) return { error: "The gateway's managed settings are larger than LLM Router reads.", state: "unknown" };
  return { state: "configured", text: answer.text };
}

function readJson<T>(answer: Answer, label: string, parse: (payload: Record<string, unknown>) => T): T | { error: string } {
  if ("error" in answer) return { error: answer.error };
  const { status } = answer.response;
  if (status < 200 || status >= 300) return { error: statusSentence(status, label) };
  try {
    return parseAnswer(label, answer.payload, parse);
  } catch (error) {
    return { error: (error as Error).message };
  }
}

function readModels(payload: Record<string, unknown>): Exclude<SignedIn["models"], { error: string }> {
  return list(payload.data).map((value) => {
    const model = record(value);
    const maxInputTokens = typeof model.max_input_tokens === "number" ? model.max_input_tokens : undefined;
    return { displayName: text(model.display_name), id: text(model.id), ...(maxInputTokens === undefined ? {} : { maxInputTokens }) };
  });
}

function readUsage(payload: Record<string, unknown>): Exclude<SignedIn["usage"], { error: string }> {
  const extra = record(payload.extra_usage);
  const caps = list(payload.limits)
    .map(record)
    .filter((limit) => limit.kind === "spend" && limit.is_active !== false)
    .map((limit) => ({ percent: count(limit.percent), period: text(limit.group), resetsAt: text(limit.resets_at) }));
  return { caps, monthlyLimitCents: extra.monthly_limit === null ? null : count(extra.monthly_limit), usedCents: count(extra.used_credits) };
}

function count(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : malformed();
}
