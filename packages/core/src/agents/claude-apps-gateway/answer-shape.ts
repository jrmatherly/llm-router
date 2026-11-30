import { isRecord } from "@llmr/core/agents/local-providers/shared";

export const credentialEchoed = "The gateway's answer repeated a credential, so it is not shown.";
export const credentialInError = "The request could not be sent, and its error held a credential, so it is not shown.";

export function hideCredentials(message: string, secrets: Array<string | undefined>, sentence: string): string {
  return secrets.some((secret) => secret && message.includes(secret)) ? sentence : message;
}

export function statusSentence(status: number, label: string): string {
  return `The gateway answered ${status} to the ${label} call.`;
}

export function parseAnswer<T>(label: string, payload: Record<string, unknown> | undefined, parse: (payload: Record<string, unknown>) => T): T {
  try {
    return parse(payload ?? malformed());
  } catch {
    throw new Error(`LLM Router could not read the gateway's ${label} answer.`);
  }
}

export function record(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : malformed();
}

export function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : malformed();
}

export function text(value: unknown): string {
  return typeof value === "string" && value ? value : malformed();
}

export function malformed(): never {
  throw new Error("The answer does not have the route's shape.");
}
