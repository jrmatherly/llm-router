import type { ProfileClientApplyStatus } from "@llmr/core/contracts/app";

export function profileStatusNotices(statuses: ProfileClientApplyStatus[]): { errors: string[]; notices: string[] } {
  return {
    errors: statuses.filter((status) => !status.ok).map((status) => status.message),
    notices: statuses.filter((status) => status.ok && (status.copy || (!status.enabled && status.changed))).map((status) => status.message)
  };
}

export function profileErrorText(actionError: string, applyFailures: ProfileClientApplyStatus[] = []): string {
  if (actionError) {
    return actionError;
  }
  return applyFailures.length === 1 ? applyFailures[0].message : applyFailures.map((status) => asSentence(status.message)).join(" ");
}

// A message can end in an error's own text, which carries no final period.
function asSentence(message: string): string {
  const text = message.trimEnd();
  return /[.!?]$/.test(text) ? text : `${text}.`;
}
