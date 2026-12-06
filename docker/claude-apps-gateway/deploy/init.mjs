import { chownSync, existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

export const supervisorUid = 10002;

const keyId = "apps-gateway-compose-upstream";
const supervisorName = "gateway-1";

export const defaults = { llmrUrl: "http://llmr:8080", supervisorApiUrl: "http://llmr:3460", tokenFile: "/token/supervisor.token" };
export const recordUrl = "http://gateway:8080";
export const required = ["GATEWAY_ADMIN_GROUP", "GATEWAY_PUBLIC_URL", "GATEWAY_UPSTREAM_KEY", "LLMR_WEB_AUTH_TOKEN", "OIDC_CLIENT_ID", "OIDC_ISSUER"];

class Stop extends Error {}

class Refused extends Stop {
  constructor(method, reason) {
    super(`LLM Router refused ${method}: ${reason}`);
    this.reason = reason;
  }
}

// What a refusal said, for the message: an answer that is not JSON, such as nginx's page for a 502, by its first 200 characters.
async function said(response) {
  const text = await response.text().catch(() => "");
  try {
    const body = JSON.parse(text);
    if (typeof body?.error === "string") return body.error;
    if (typeof body?.error?.message === "string") return body.error.message;
  } catch {}
  return `HTTP ${response.status}${text.trim() ? `: ${text.trim().slice(0, 200)}` : ""}`;
}

const headerSafe = (value) => /^[\x21-\x7e]+$/.test(value);

async function post(url, init, what) {
  try {
    return await fetch(url, { ...init, method: "POST", signal: AbortSignal.timeout(30_000) });
  } catch (error) {
    // Only the cause's code: fetch's own message for a bad header quotes the header, which holds a token.
    throw new Stop(`${what} at ${url} did not answer (${error?.cause?.code ?? error?.name ?? "error"}).`);
  }
}

// Resolves with the exit code. A token is minted only when the token file and the store's supervisor are both absent.
export async function main(env, { chown = chownSync, llmrUrl = defaults.llmrUrl, supervisorApiUrl = defaults.supervisorApiUrl, tokenFile = defaults.tokenFile } = {}) {
  try {
    const missing = required.filter((name) => !env[name]?.trim());
    if (missing.length > 0) throw new Stop(`Set ${missing.join(", ")} in .env.`);
    if (!headerSafe(env.LLMR_WEB_AUTH_TOKEN)) throw new Stop("LLMR_WEB_AUTH_TOKEN may hold only visible ASCII characters, with no space.");

    const rpc = async (method, ...args) => {
      const response = await post(`${llmrUrl}/api/llmr/rpc`, {
        body: JSON.stringify({ args, method }),
        headers: { "content-type": "application/json", "x-llmr-web-auth": env.LLMR_WEB_AUTH_TOKEN }
      }, "LLM Router");
      const body = await response.clone().json().catch(() => undefined);
      if (!body?.ok) throw new Refused(method, await said(response));
      return body.value;
    };

    const config = await rpc("getConfig");
    const keys = config.APIKEYS ?? [];
    const upstreamKey = env.GATEWAY_UPSTREAM_KEY.trim();
    const trusted = (list) => list?.some((key) => key.trustedForwarder && key.key === upstreamKey);
    if (!trusted(keys)) {
      const own = { createdAt: new Date().toISOString(), id: keyId, key: upstreamKey, name: "Apps gateway (Compose)", trustedForwarder: true };
      const saved = await rpc("saveApiKeys", [...keys.filter(({ id }) => id !== keyId), own], keys);
      // The store keeps the first row of a value, so a value another key already has is dropped without a refusal.
      if (!trusted(saved?.config?.APIKEYS)) {
        throw new Stop("LLM Router did not keep GATEWAY_UPSTREAM_KEY as a trusted forwarder. Another of its API keys may have the same value: generate a new one for GATEWAY_UPSTREAM_KEY.");
      }
    }

    const listed = (gateways) => gateways?.find((gateway) => gateway.mode !== "owned" && gateway.url === recordUrl);
    // A report with no protocol is refused before anything is written: 409 for a known token, 401 for one that is not.
    const check = async (file) => {
      const token = readFileSync(file, "utf8").trim();
      if (!headerSafe(token)) throw new Stop(`${file} does not hold a supervisor's token.`);
      return post(`${supervisorApiUrl}/apps-gateway/supervisor/v1/poll`, {
        body: "{}",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }
      }, "LLM Router's supervisor API");
    };
    const partial = `${tokenFile}.partial`;
    const place = () => {
      chown(partial, supervisorUid, supervisorUid);
      renameSync(partial, tokenFile);
    };
    if (existsSync(tokenFile)) {
      const response = await check(tokenFile);
      if (response.status === 401 && !listed(config.appsGateways)) {
        // A record the loader skips for its address answers 401 as well, and removing the volumes would not mend that.
        throw new Stop(`LLM Router does not know the supervisor token in the token volume, and lists no gateway at ${recordUrl}. If LLMR_APPS_GATEWAY_HTTP_HOSTS on the llmr service does not list gateway, set it and run docker compose up again. Otherwise the gateway was removed on the page, or LLM Router's data volume was replaced: run docker compose down, remove this project's gateway-token and gateway-state volumes, then run docker compose up again.`);
      }
      if (response.status === 401) {
        // With the gateway listed, the token's supervisor was revoked: the store keeps its row, so no new token is made here.
        throw new Stop("LLM Router refuses the supervisor token in the token volume: its supervisor was revoked on the Apps gateway page. Add a supervisor there and put its token in the token volume as supervisor.token, readable by uid 10002 only.");
      }
      if (response.status !== 409) throw new Stop(`LLM Router's supervisor API at ${supervisorApiUrl} answered a token check with ${await said(response)}`);
      chown(tokenFile, supervisorUid, supervisorUid);
      console.log("Nothing to do.");
      return 0;
    }

    const gateway = listed(config.appsGateways) ?? listed(await rpc("addAppsGateway", { name: "Compose", url: recordUrl }));
    if (!gateway) throw new Stop(`LLM Router did not list the gateway at ${recordUrl} after adding it.`);

    // A remote gateway with no config is refused with this sentence, which the page's appsGatewayHasNoConfig matches too.
    const versions = await rpc("getAppsGatewayVersions", { gatewayId: gateway.id }).then(({ versions }) => versions, (error) => {
      if (error instanceof Refused && error.reason.includes("has no config in LLM Router yet")) return [];
      throw error;
    });
    if (versions.length === 0) {
      const created = await rpc("createAppsGatewayRemoteConfig", {
        fields: {
          adminGroups: [env.GATEWAY_ADMIN_GROUP.trim()],
          autoIncludeBuiltinModels: true,
          drainSeconds: 25,
          extra: {},
          listen: { host: "0.0.0.0", port: 8080 },
          oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: env.OIDC_CLIENT_ID.trim(), issuer: env.OIDC_ISSUER.trim() },
          publicUrl: env.GATEWAY_PUBLIC_URL.trim(),
          ttlHours: 8
        },
        gatewayId: gateway.id,
        names: { clientSecret: "GATEWAY_SECRET_CLIENT_SECRET", jwtSecret: "GATEWAY_SECRET_JWT", postgresUrl: "GATEWAY_SECRET_PG", upstreamApiKey: "GATEWAY_SECRET_UPSTREAM" },
        upstream: { baseUrl: "http://llmr:8080", kind: "llmr-at" }
      });
      if (created.problems) {
        for (const problem of created.problems) console.error(problem);
        return 1;
      }
    }

    // A run killed after the mint left the token here: put it in place if LLM Router knows it.
    if (existsSync(partial) && (await check(partial)).status === 409) {
      place();
      console.log(`Gateway ${gateway.id}: the token of its supervisor was left by an earlier run and is now in the token volume.`);
      return 0;
    }
    const { supervisors } = await rpc("getAppsGatewaySupervisors", { gatewayId: gateway.id });
    if (supervisors.length > 0 && supervisors.every(({ revokedAt }) => revokedAt !== undefined)) {
      throw new Stop("This gateway's supervisors are all revoked. Add a supervisor on the Apps gateway page and put its token in the token volume, or remove the token volume, the gateway's state volume and the gateway on the page.");
    }
    if (supervisors.length > 0) {
      throw new Stop(`The token of supervisor ${supervisors.at(-1).name} was shown once and is gone. Remove the gateway on the Apps gateway page, remove this project's gateway-token and gateway-state volumes, and run docker compose up again. Or, if you can sign in to the gateway as an admin, add a supervisor on the page and put its token in the token volume.`);
    }
    // The volume is tried before a token is spent: a write it refuses after the mint would lose the token.
    rmSync(partial, { force: true });
    writeFileSync(partial, "", { flag: "wx", mode: 0o400 });
    chown(partial, supervisorUid, supervisorUid);
    rmSync(partial);
    const { token } = await rpc("addAppsGatewaySupervisor", { gatewayId: gateway.id, name: supervisorName });
    // Renamed into place whole, so a run killed mid-write leaves no token file that reads as another token.
    writeFileSync(partial, `${token}\n`, { flag: "wx", mode: 0o400 });
    place();
    console.log(`Gateway ${gateway.id}: its config is ready, and the token of its supervisor ${supervisorName} is in the token volume.`);
    return 0;
  } catch (error) {
    console.error(error instanceof Stop ? error.message : `init failed: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
}

if (process.argv[1] && path.basename(process.argv[1]) === "init.mjs") {
  main(process.env).then((code) => process.exit(code));
}
