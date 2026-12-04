import type { AppsGatewayAdminTarget } from "@llmr/core/agents/claude-apps-gateway/admin-api";
import { claudeAppsGatewaySessionExpired, claudeAppsGatewayTokenClaims } from "@llmr/core/agents/claude-apps-gateway/session-store";
import { readAdmin, readAppsGatewayStatus } from "@llmr/core/agents/claude-apps-gateway/status";
import { type OwnedAppsGateway, readAppsGatewaySignIns } from "@llmr/core/agents/claude-apps-gateway/supervisor/gateway-process";
import type { AppsGatewayPublisher } from "@llmr/core/agents/claude-apps-gateway/supervisor/publish";
import { readActiveAppsGatewayVersion, readAppsGatewayVersion } from "@llmr/core/agents/claude-apps-gateway/supervisor/versions";
import type { AppsGatewayActor, AppsGatewayProcess } from "@llmr/core/contracts/app";

// Called inside the publish act, so the admin answer, the gateway's state and its log are read as they are then.
export async function resolveAppsGatewayPublisher(
  target: () => Promise<AppsGatewayAdminTarget>,
  gateway: OwnedAppsGateway,
  process: AppsGatewayProcess
): Promise<AppsGatewayPublisher> {
  const { session: held, sessionError } = await target();
  const session = held && !claudeAppsGatewaySessionExpired(held) ? held : undefined;
  let actor: AppsGatewayActor = { kind: "operator" };
  const by = (basis: AppsGatewayPublisher["basis"]): AppsGatewayPublisher => ({ actor, basis, ...(session ? { session } : {}) });
  let adminCheck: Awaited<ReturnType<typeof readAdmin>> | undefined;
  if (session) {
    const claims = claudeAppsGatewayTokenClaims(session.accessToken);
    const email = session.email ?? claims.email;
    actor = { ...(email ? { email } : {}), kind: "person", ...(claims.sub ? { sub: claims.sub } : {}) };
    adminCheck = await readAdmin(session);
    if (adminCheck.admin === "yes") return by("admin");
  }
  if (process.state === "crashed" || (process.state === "running" && (await readAppsGatewayStatus(gateway.url)).state !== "ready")) {
    return by("gateway-down");
  }
  const active = await readActiveAppsGatewayVersion(gateway.id);
  if (active && active.document.adminGroups.length === 0) return by("no-admin-group");
  const liveSince = active && (await readAppsGatewayVersion(gateway.id, active.number))?.updatedAt;
  if (liveSince) {
    const signIns = readAppsGatewaySignIns(gateway.stateDir, Date.parse(liveSince));
    if (signIns.failedMint && !signIns.succeeded && signIns.reachesBack) return by("sign-in-failing");
  }
  if (sessionError) throw sessionError;
  if (adminCheck?.admin === "unknown") {
    throw new Error(`LLM Router could not check whether you are an admin of this gateway${adminCheck.error ? `: ${adminCheck.error}` : ""}.`);
  }
  throw new Error("Sign in to this gateway as an admin to publish.");
}
