import type { AppsGatewayAdminResult, AppsGatewayCapPeriod, AppsGatewayPeople, AppsGatewayPerson, AppsGatewayPersonUsage, AppsGatewaySpendRow } from "@llmr/core/contracts/app";
import { isPeriod, readAppsGatewayEffective, type AppsGatewayAdminTarget } from "@llmr/core/agents/claude-apps-gateway/admin-api";
import { getUsageByForwardedUser, type ForwardedUserUsage } from "@llmr/core/usage/store";

const dayMs = 86_400_000;

export function appsGatewayPeriodStart(period: AppsGatewayCapPeriod, nowMs: number): Date {
  const now = new Date(nowMs);
  if (period === "monthly") return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const day = Math.floor(nowMs / dayMs) * dayMs;
  return new Date(period === "daily" ? day : day - ((now.getUTCDay() + 6) % 7) * dayMs);
}

export function joinAppsGatewayPeople(spend: AppsGatewaySpendRow[], usage: ForwardedUserUsage[]): AppsGatewayPerson[] {
  const byEmail = Map.groupBy(spend.filter((row) => row.email), (row) => asciiLower(row.email ?? ""));
  const found = new Map<AppsGatewaySpendRow, { usage: AppsGatewayPersonUsage; usageBy: "email" | "id" }>();
  for (const { email, userId, ...counts } of usage) {
    const byAddress = userId ? undefined : byEmail.get(asciiLower(email));
    const row = userId ? spend.find((item) => item.userId === userId) : byAddress?.length === 1 ? byAddress[0] : undefined;
    if (!row) continue;
    const seen = found.get(row);
    found.set(row, {
      usage: seen ? addUsage(seen.usage, counts) : counts,
      usageBy: userId || seen?.usageBy === "id" ? "id" : "email"
    });
  }
  return spend.map((row) => ({ ...row, ...found.get(row) }));
}

export async function readAppsGatewayPeople(
  target: () => Promise<AppsGatewayAdminTarget>,
  period: unknown,
  nowMs = Date.now(),
  usageSince = getUsageByForwardedUser
): Promise<AppsGatewayAdminResult<AppsGatewayPeople>> {
  if (!isPeriod(period)) {
    throw new Error("A spend period is daily, weekly or monthly.");
  }
  const since = appsGatewayPeriodStart(period, nowMs);
  const resolved = await target();
  const effective = await readAppsGatewayEffective(resolved, period, 1000, "people");
  if (effective.state !== "ok") return effective;
  const usage = await usageSince(since);
  const value = { identitySeen: usage.length > 0, more: effective.value.more, period, rows: joinAppsGatewayPeople(effective.value.rows, usage), since: since.toISOString() };
  return { state: "ok", value, via: effective.via };
}

function addUsage(a: AppsGatewayPersonUsage, b: AppsGatewayPersonUsage): AppsGatewayPersonUsage {
  return {
    costUsd: a.costUsd + b.costUsd,
    models: [...new Set([...a.models, ...b.models])].sort(),
    providers: [...new Set([...a.providers, ...b.providers])].sort(),
    requests: a.requests + b.requests,
    totalTokens: a.totalTokens + b.totalTokens,
    unpricedRequests: a.unpricedRequests + b.unpricedRequests
  };
}

// The usage read groups e-mails with SQLite lower(), which folds ASCII only, so the join folds the same letters.
function asciiLower(email: string): string {
  return email.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
}
