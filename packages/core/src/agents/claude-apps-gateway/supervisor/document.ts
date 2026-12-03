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

// A stored document holds the typed fields only, so a draft's extra field (a client secret, say) is never written.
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

// The hash must not move when LLM Router's port does, so an llmr upstream is hashed at a fixed address.
const hashedLlmrBaseUrl = "http://llmr.invalid";

export function renderAppsGatewayConfig(
  document: AppsGatewayDocument,
  options: AppsGatewayRenderOptions
): { envNames: Record<string, string>; yaml: string } {
  const { host, port } = document.listen;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("the gateway's listen port must be an integer from 1 to 65535");
  }
  const llmrBaseUrl = document.upstream.kind === "llmr" ? requireLlmrBaseUrl(options) : undefined;
  // The gateway fills ${NAME} anywhere in a quoted scalar, so a free string holding one could read a secret.
  const freeStrings: [string, string | undefined][] = [
    ["listen.host", host],
    ["oidc.issuer", document.oidc.issuer],
    ["oidc.clientId", document.oidc.clientId],
    ...document.adminGroups.map((group): [string, string] => ["adminGroups", group]),
    ["llmrBaseUrl", llmrBaseUrl]
  ];
  for (const [field, value] of freeStrings) {
    if (value?.includes("${")) throw new Error(`the gateway's ${field} must not hold "\${"`);
  }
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
      `    base_url: ${JSON.stringify(llmrBaseUrl)}`,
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
    envNames.APPS_GATEWAY_FORWARDER_KEY = "forwarder-key";
  } else {
    envNames.APPS_GATEWAY_UPSTREAM_API_KEY = document.upstream.apiKeyRef;
  }
  const urlHost = host.includes(":") ? `[${host}]` : host;
  const yaml = [
    "listen:",
    `  host: ${JSON.stringify(host)}`,
    `  port: ${port}`,
    `  public_url: ${JSON.stringify(`http://${urlHost}:${port}`)}`,
    "oidc:",
    `  issuer: ${JSON.stringify(document.oidc.issuer)}`,
    `  client_id: ${JSON.stringify(document.oidc.clientId)}`,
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
    `  admin_groups: [${document.adminGroups.map((group) => JSON.stringify(group)).join(", ")}]`,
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

function requireLlmrBaseUrl(options: AppsGatewayRenderOptions): string {
  if (!options.llmrBaseUrl) {
    throw new Error("an llmr upstream needs LLM Router's address to render");
  }
  return options.llmrBaseUrl;
}

function isLoopbackUrl(value: string): boolean {
  return URL.canParse(value) && isLoopbackHostname(new URL(value).hostname);
}
