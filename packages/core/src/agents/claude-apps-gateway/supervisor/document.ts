import { createHash } from "node:crypto";
import { isLoopbackAddress, isLoopbackHostname } from "@llmr/core/net/loopback";

export type AppsGatewayDocument = {
  adminGroups: string[];
  listen: { host: string; port: number };
  oidc: { clientId: string; clientSecretRef: string; issuer: string };
  session: { jwtSecretRef: string };
  store: { postgresUrlRef: string };
  upstream: { apiKeyRef: string; kind: "anthropic" } | { kind: "llmr" };
};

// Copies only the typed fields, so a draft's extra field (a client secret, say) never reaches the store.
export function pickAppsGatewayDocument(document: AppsGatewayDocument): AppsGatewayDocument {
  const { adminGroups, listen, oidc, session, store, upstream } = document;
  return {
    adminGroups: [...adminGroups],
    listen: { host: listen.host, port: listen.port },
    oidc: { clientId: oidc.clientId, clientSecretRef: oidc.clientSecretRef, issuer: oidc.issuer },
    session: { jwtSecretRef: session.jwtSecretRef },
    store: { postgresUrlRef: store.postgresUrlRef },
    upstream: upstream.kind === "anthropic" ? { apiKeyRef: upstream.apiKeyRef, kind: "anthropic" } : { kind: "llmr" }
  };
}

export type AppsGatewayRenderOptions = { llmrBaseUrl?: string };

// The hash must not move when LLM Router's address does, so it is taken over a render at a fixed address, not over the file on disk.
const hashedLlmrBaseUrl = "http://llmr.invalid";

export function renderAppsGatewayConfig(
  document: AppsGatewayDocument,
  options: AppsGatewayRenderOptions
): { envNames: Record<string, string>; yaml: string } {
  const { host, port } = document.listen;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("the gateway's listen port must be an integer from 1 to 65535");
  }
  // The ${ check runs first: the loopback error below quotes the host.
  const hostScalar = scalar("listen.host", host);
  if (!isLoopbackAddress(host)) {
    throw new Error(`the gateway's listen host must be a loopback address, got ${JSON.stringify(host)}`);
  }
  const envNames: Record<string, string> = {
    APPS_GATEWAY_JWT_SECRET: document.session.jwtSecretRef,
    APPS_GATEWAY_OIDC_CLIENT_SECRET: document.oidc.clientSecretRef,
    APPS_GATEWAY_POSTGRES_URL: document.store.postgresUrlRef
  };
  const upstream = document.upstream.kind === "llmr"
    ? [
      "  - provider: anthropic",
      `    base_url: ${scalar("llmrBaseUrl", requireLlmrBaseUrl(options))}`,
      "    auth:",
      "      api_key: ${APPS_GATEWAY_FORWARDER_KEY}",
      "    forward_user_identity: true"
    ]
    : [
      "  - provider: anthropic",
      "    auth:",
      "      api_key: ${APPS_GATEWAY_UPSTREAM_API_KEY}"
    ];
  if (document.upstream.kind === "llmr") {
    // A marker, not a stored secret's ref: the key's value is read from the API keys table at each start.
    envNames.APPS_GATEWAY_FORWARDER_KEY = "forwarder-key";
  } else {
    envNames.APPS_GATEWAY_UPSTREAM_API_KEY = document.upstream.apiKeyRef;
  }
  const urlHost = host.includes(":") ? `[${host}]` : host;
  const yaml = [
    "listen:",
    `  host: ${hostScalar}`,
    `  port: ${port}`,
    `  public_url: ${scalar("listen.host", `http://${urlHost}:${port}`)}`,
    "oidc:",
    `  issuer: ${scalar("oidc.issuer", document.oidc.issuer)}`,
    `  client_id: ${scalar("oidc.clientId", document.oidc.clientId)}`,
    "  client_secret: ${APPS_GATEWAY_OIDC_CLIENT_SECRET}",
    "  userinfo_fallback: true",
    "  scopes: [openid, profile, email, offline_access, groups]",
    "session:",
    "  jwt_secret: ${APPS_GATEWAY_JWT_SECRET}",
    "  ttl_hours: 8",
    "store:",
    "  postgres_url: ${APPS_GATEWAY_POSTGRES_URL}",
    "upstreams:",
    ...upstream,
    "auto_include_builtin_models: true",
    "admin:",
    `  admin_groups: [${document.adminGroups.map((group) => scalar("adminGroups", group)).join(", ")}]`,
    ""
  ].join("\n");
  return { envNames, yaml };
}

export function appsGatewayVersionSha256(document: AppsGatewayDocument): string {
  const { yaml } = renderAppsGatewayConfig(document, { llmrBaseUrl: hashedLlmrBaseUrl });
  return createHash("sha256").update(yaml).digest("hex");
}

export function appsGatewayDocumentNeedsLoopback(document: AppsGatewayDocument, options: AppsGatewayRenderOptions): boolean {
  return isLoopbackUrl(document.oidc.issuer) ||
    (document.upstream.kind === "llmr" && isLoopbackUrl(requireLlmrBaseUrl(options)));
}

// Every free string is written through here. The gateway fills ${NAME} anywhere in a quoted scalar, so one holding it could read a secret.
function scalar(field: string, value: string): string {
  if (value.includes("${")) {
    throw new Error(`the gateway's ${field} must not hold "\${"`);
  }
  return JSON.stringify(value);
}

function requireLlmrBaseUrl(options: AppsGatewayRenderOptions): string {
  if (!options.llmrBaseUrl) {
    throw new Error("an llmr upstream needs LLM Router's address to render");
  }
  return options.llmrBaseUrl;
}

function isLoopbackUrl(value: string): boolean {
  return URL.canParse(value) && isLoopbackHostname(new URL(value).hostname);
}
