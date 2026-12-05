import { isHttpsOrLoopbackHttp, isValidAppsGatewayEnvRef, renderAppsGatewayConfig } from "@llmr/core/agents/claude-apps-gateway/supervisor/document";
import type { AppsGatewayRemotePublisherResolver } from "@llmr/core/agents/claude-apps-gateway/supervisor/publish";
import { listAppsGatewayVersions, readAppsGatewayVersion, writeAppsGatewayVersion } from "@llmr/core/agents/claude-apps-gateway/supervisor/versions";
import { enqueueAppConfigWrite, listedAppsGateway } from "@llmr/core/config/config";
import type { AppsGatewayDocument, AppsGatewayVersion } from "@llmr/core/contracts/app";

// The supervisor's own store makes an owned record of this id, which must be a lower-case UUID there.
const lowerCaseUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// The gateway answers on its listen host alone, and its supervisor asks it on loopback whether it is ready.
const listenHosts = new Set(["0.0.0.0", "::", "127.0.0.1", "::1", "localhost"]);

// What keeps a document from running on another machine, found with no binary. Its secrets live on that machine, so each
// is named by a variable, and LLM Router's own address and key mean nothing there.
export function remoteAppsGatewayDocumentProblems(document: AppsGatewayDocument): string[] {
  const problems: string[] = [];
  const { oidc, session, store, upstream } = document;
  const refs: Array<[string, unknown]> = [
    ["oidc.clientSecretRef", oidc.clientSecretRef],
    ...session.jwtSecretRefs.map((ref, index): [string, unknown] => [`session.jwtSecretRefs[${index}]`, ref]),
    ["store.postgresUrlRef", store.postgresUrlRef]
  ];
  if (upstream.kind === "llmr") problems.push("the gateway's upstream cannot be LLM Router at its own address: name the address the gateway's machine reaches it at");
  else refs.push(["upstream.keyRef", upstream.keyRef]);
  for (const [field, ref] of refs) {
    if (typeof ref !== "string" || !isValidAppsGatewayEnvRef(ref)) {
      problems.push(`the gateway's ${field} must name a variable as env:GATEWAY_SECRET_<NAME>: a remote gateway's secrets live on its own machine`);
    }
  }
  if (!listenHosts.has(document.listen.host)) {
    problems.push("the gateway's listen.host must be 0.0.0.0, ::, 127.0.0.1, ::1 or localhost: to limit who reaches it, use 0.0.0.0 with a firewall or access_control.allow_cidrs");
  }
  if (upstream.kind === "llmr-at" && typeof upstream.baseUrl === "string" && URL.canParse(upstream.baseUrl)) {
    const { password, username } = new URL(upstream.baseUrl);
    if (username || password) problems.push("the gateway's upstream.baseUrl must not carry a user name or password: its key is named by a variable");
  }
  if (document.listen.publicUrl === undefined) problems.push("the gateway's listen.publicUrl is needed: other machines reach a remote gateway at it");
  if (typeof oidc.issuer !== "string" || !isHttpsOrLoopbackHttp(oidc.issuer)) problems.push("the gateway's oidc.issuer must be an https address, or http on a loopback address");
  if (problems.length > 0) return problems;
  try {
    renderAppsGatewayConfig(document, {});
  } catch (error) {
    problems.push(error instanceof Error ? error.message : String(error));
  }
  return problems;
}

// Version 1 of a remote gateway, active at once: no supervisor has run anything yet, so there is nothing to wait for. The
// write is queued with the config's writes, so it cannot land between the steps of the gateway's remove.
export async function createAppsGatewayRemoteConfig(
  gatewayId: string,
  document: AppsGatewayDocument,
  resolvePublisher: AppsGatewayRemotePublisherResolver
): Promise<AppsGatewayVersion> {
  const gateway = await listedAppsGateway(gatewayId);
  if (gateway.mode !== "remote") throw new Error("LLM Router runs this gateway, so its config is made when it is created.");
  if (!lowerCaseUuid.test(gateway.id)) throw new Error("Remove this gateway and add it again.");
  const problems = remoteAppsGatewayDocumentProblems(document);
  if (problems.length > 0) throw new Error(problems.join(" "));
  const publisher = await resolvePublisher("publish");
  return enqueueAppConfigWrite(async () => {
    await listedAppsGateway(gateway.id);
    if ((await listAppsGatewayVersions(gateway.id)).length > 0) throw new Error("This gateway has a config already.");
    await writeAppsGatewayVersion(gateway.id, document, { action: "create", actor: publisher.actor, at: new Date().toISOString(), basis: publisher.basis, outcome: "Created version 1.", version: 1 });
    const version = await readAppsGatewayVersion(gateway.id, 1);
    if (!version) throw new Error("The gateway's version 1 was not written.");
    return version;
  });
}
