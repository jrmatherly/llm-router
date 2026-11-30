import type { ManagedAppsGateway } from "@llmr/core/contracts/app";
import { credentialEchoed, credentialInError, hideCredentials } from "@llmr/core/agents/claude-apps-gateway/answer-shape";
import { gatewayRequest } from "@llmr/core/agents/claude-apps-gateway/session-store";
import { loadAppConfig, setAppsGatewayAdminKey } from "@llmr/core/config/config";

export async function saveAppsGatewayAdminKey(request: unknown): Promise<ManagedAppsGateway[]> {
  const record = request && typeof request === "object" ? request as Record<string, unknown> : {};
  const { access, gatewayId, key } = record;
  if (typeof key !== "string" || !key) {
    throw new Error("An admin key needs a value.");
  }
  if (access !== "read" && access !== "write") {
    throw new Error("An admin key is read or write.");
  }
  const gateway = (await loadAppConfig()).appsGateways.find((item) => item.id === gatewayId);
  if (!gateway) {
    throw new Error("This gateway is not listed.");
  }
  let reply: Awaited<ReturnType<typeof gatewayRequest>>;
  try {
    reply = await gatewayRequest(`${gateway.url}/v1/organizations/spend_limits?limit=1`, {
      headers: { accept: "application/json", "x-api-key": key },
      method: "GET"
    }, "admin key check", { maxBytes: 65536, redirect: "manual", timeoutMs: 5000 });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not reach ${gateway.url} to check the key: ${hideCredentials(message, [key], credentialInError)}`);
  }
  const status = reply.response.status;
  if (status === 200) {
    return setAppsGatewayAdminKey(gateway.id, key, access);
  }
  if (status === 401 || status === 403) {
    const error = reply.payload?.error;
    const message = error && typeof error === "object" ? (error as Record<string, unknown>).message : undefined;
    throw new Error(typeof message === "string" && message ? hideCredentials(message, [key], credentialEchoed) : "The gateway does not accept this key.");
  }
  if (status === 404) {
    throw new Error("This gateway has no admin API.");
  }
  throw new Error(`The gateway answered ${status} to the key check.`);
}
