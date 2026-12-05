import type { AppsGatewayAdminTarget } from "@llmr/core/agents/claude-apps-gateway/admin-api";
import { claudeAppsGatewaySessionExpired, claudeAppsGatewayTokenClaims } from "@llmr/core/agents/claude-apps-gateway/session-store";
import { readAdmin, readAppsGatewayStatus } from "@llmr/core/agents/claude-apps-gateway/status";
import { type OwnedAppsGateway, readAppsGatewaySignIns } from "@llmr/core/agents/claude-apps-gateway/supervisor/gateway-process";
import type { AppsGatewayPublisher, AppsGatewayRemoteAct } from "@llmr/core/agents/claude-apps-gateway/supervisor/publish";
import { listAppsGatewaySupervisors, liveAppsGatewaySupervisors } from "@llmr/core/agents/claude-apps-gateway/supervisor/supervisors";
import { readActiveAppsGatewayVersion, readAppsGatewayVersion } from "@llmr/core/agents/claude-apps-gateway/supervisor/versions";
import type { AppsGatewayActor, AppsGatewayProcess, ManagedAppsGateway } from "@llmr/core/contracts/app";

type SignedIn = {
  by: (basis: AppsGatewayPublisher["basis"], supervisor?: string) => AppsGatewayPublisher;
  refuse: (act: string) => never;
};

// The person a held, unexpired session names, and whether the gateway answers them as an admin. The refusal comes last,
// after every basis that needs no admin was tried.
async function signIn(target: () => Promise<AppsGatewayAdminTarget>): Promise<SignedIn & { admin: boolean }> {
  const { session: held, sessionError } = await target();
  const session = held && !claudeAppsGatewaySessionExpired(held) ? held : undefined;
  let actor: AppsGatewayActor = { kind: "operator" };
  let adminCheck: Awaited<ReturnType<typeof readAdmin>> | undefined;
  if (session) {
    const claims = claudeAppsGatewayTokenClaims(session.accessToken);
    const email = session.email ?? claims.email;
    actor = { ...(email ? { email } : {}), kind: "person", ...(claims.sub ? { sub: claims.sub } : {}) };
    adminCheck = await readAdmin(session);
  }
  return {
    admin: adminCheck?.admin === "yes",
    by: (basis, supervisor) => ({ actor, basis, ...(session ? { session } : {}), ...(supervisor === undefined ? {} : { supervisor }) }),
    refuse: (act) => {
      if (sessionError) throw sessionError;
      if (adminCheck?.admin === "unknown") {
        throw new Error(`LLM Router could not check whether you are an admin of this gateway${adminCheck.error ? `: ${adminCheck.error}` : ""}.`);
      }
      throw new Error(`Sign in to this gateway as an admin to ${act}.`);
    }
  };
}

// Called inside the publish act, so the admin answer, the gateway's state and its log are read as they are then.
export async function resolveAppsGatewayPublisher(
  target: () => Promise<AppsGatewayAdminTarget>,
  gateway: OwnedAppsGateway,
  process: AppsGatewayProcess
): Promise<AppsGatewayPublisher> {
  const { admin, by, refuse } = await signIn(target);
  if (admin) return by("admin");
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
  return refuse("publish");
}

// The rule of P-5 read from the supervisors that asked in the last 2 minutes, and for an add the rule of P-8: with no
// admin, only a gateway that never had a supervisor, revoked ones counted, or whose active version names no admin group.
// Whoever holds the web token could otherwise add a supervisor and have it promote a version no gateway tried.
export async function resolveAppsGatewayRemotePublisher(
  target: () => Promise<AppsGatewayAdminTarget>,
  gateway: Extract<ManagedAppsGateway, { mode: "remote" }>,
  act: AppsGatewayRemoteAct,
  now = new Date()
): Promise<AppsGatewayPublisher> {
  const { admin, by, refuse } = await signIn(target);
  if (admin) return by("admin");
  const active = await readActiveAppsGatewayVersion(gateway.id);
  const noAdminGroup = active !== undefined && active.document.adminGroups.length === 0;
  if (act === "add") {
    if (noAdminGroup) return by("no-admin-group");
    if ((await listAppsGatewaySupervisors(gateway.id, now)).length === 0) return by("first-supervisor");
    return refuse("add a supervisor");
  }
  const live = await liveAppsGatewaySupervisors(gateway.id, now);
  if (!live.some(({ report }) => report?.state === "running") && (await readAppsGatewayStatus(gateway.url)).state !== "ready") return by("gateway-down");
  if (noAdminGroup) return by("no-admin-group");
  const failing = live.find(({ report }) => report?.signIns?.reachesBack && report.signIns.failed);
  if (failing && !live.some(({ report }) => report?.signIns?.succeeded)) return by("sign-in-failing", failing.name);
  return refuse(act === "publish" ? "publish" : "revoke a supervisor");
}
