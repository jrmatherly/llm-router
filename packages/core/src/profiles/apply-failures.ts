import type { ProfileClientApplyStatus } from "@llmr/core/contracts/app";

let failures: ProfileClientApplyStatus[] = [];

export function rememberProfileApplyFailures(statuses: ProfileClientApplyStatus[]): void {
  failures = statuses.filter((status) => !status.ok);
}

export function forgetProfileApplyFailures(matches: (status: ProfileClientApplyStatus) => boolean): void {
  failures = failures.filter((status) => !matches(status));
}

export function latestProfileApplyFailures(): ProfileClientApplyStatus[] {
  return failures;
}
