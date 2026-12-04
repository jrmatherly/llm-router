import { createHash } from "node:crypto";
import type { AppsGatewayDocument } from "@llmr/core/contracts/app";
import { isLoopbackAddress, isLoopbackHostname } from "@llmr/core/net/loopback";

// Copies only the typed fields, so a field the type does not name (a draft's client secret, say) never reaches the store.
export function pickAppsGatewayDocument(document: AppsGatewayDocument): AppsGatewayDocument {
  const { adminGroups, autoIncludeBuiltinModels, drainSeconds, extra, listen, oidc, session, store, upstream } = document;
  if (!Array.isArray(session?.jwtSecretRefs) || !Array.isArray(oidc?.allowedEmailDomains) || !Array.isArray(oidc?.allowedGroups)) {
    throw new Error("The document is of an older shape, with no list of signing secrets, allowed email domains or allowed groups.");
  }
  if (!isJsonObject(extra)) throw new Error("The gateway's extra must be a JSON object.");
  for (const [field, list] of [["adminGroups", adminGroups], ["oidc.allowedEmailDomains", oidc.allowedEmailDomains], ["oidc.allowedGroups", oidc.allowedGroups]] as const) {
    if (!Array.isArray(list) || !list.every((item) => typeof item === "string")) throw new Error(`The gateway's ${field} must be a list of strings.`);
  }
  return {
    adminGroups: [...adminGroups],
    autoIncludeBuiltinModels,
    drainSeconds,
    // Through JSON text, as it is stored, so the ${ check sees what a read will: a String object becomes a string.
    extra: JSON.parse(JSON.stringify(extra)),
    listen: { host: listen.host, port: listen.port },
    oidc: {
      allowedEmailDomains: [...oidc.allowedEmailDomains],
      allowedGroups: [...oidc.allowedGroups],
      clientId: oidc.clientId,
      clientSecretRef: oidc.clientSecretRef,
      ...(oidc.groupsClaim === undefined ? {} : { groupsClaim: oidc.groupsClaim }),
      issuer: oidc.issuer
    },
    session: { jwtSecretRefs: [...session.jwtSecretRefs], ttlHours: session.ttlHours },
    store: { postgresUrlRef: store.postgresUrlRef },
    upstream: upstream.kind === "anthropic" ? { apiKeyRef: upstream.apiKeyRef, kind: "anthropic" } : { kind: "llmr" }
  };
}

// `port` replaces the port the gateway listens on and nothing else, so `public_url`, the issuer of its tokens, stays the document's.
export type AppsGatewayRenderOptions = { llmrBaseUrl?: string; port?: number };

// The hash must not move when LLM Router's address does, so it is taken over a render at a fixed address, not over the file on disk.
const hashedLlmrBaseUrl = "http://llmr.invalid";

const typedTopLevelKeys: ReadonlySet<string> = new Set(["listen", "oidc", "session", "store", "upstreams", "admin", "auto_include_builtin_models"]);

export function renderAppsGatewayConfig(
  document: AppsGatewayDocument,
  options: AppsGatewayRenderOptions
): { envNames: Record<string, string>; yaml: string } {
  const { host, port } = document.listen;
  assertPort("listen port", port);
  if (options.port !== undefined) assertPort("port override", options.port);
  // The ${ check runs first: the loopback error below quotes the host.
  const hostScalar = scalar("listen.host", host);
  if (!isLoopbackAddress(host)) {
    throw new Error(`the gateway's listen host must be a loopback address, got ${JSON.stringify(host)}`);
  }
  const { drainSeconds, oidc, session } = document;
  if (!Number.isInteger(drainSeconds) || drainSeconds < 1 || drainSeconds > 120) {
    throw new Error("the gateway's drain must be a whole number of seconds from 1 to 120");
  }
  if (typeof session.ttlHours !== "number" || !Number.isFinite(session.ttlHours) || session.ttlHours <= 0) {
    throw new Error("the gateway's session.ttlHours must be a number above 0");
  }
  if (typeof document.autoIncludeBuiltinModels !== "boolean") {
    throw new Error("the gateway's autoIncludeBuiltinModels must be true or false");
  }
  if (!session.jwtSecretRefs.length) throw new Error("the gateway needs at least one signing secret");
  const extra = extraLines(document.extra);
  const envNames: Record<string, string> = {
    APPS_GATEWAY_OIDC_CLIENT_SECRET: oidc.clientSecretRef,
    APPS_GATEWAY_POSTGRES_URL: document.store.postgresUrlRef
  };
  session.jwtSecretRefs.forEach((ref, index) => {
    envNames[`APPS_GATEWAY_JWT_SECRET_${index + 1}`] = ref;
  });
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
    `  port: ${options.port ?? port}`,
    `  public_url: ${scalar("listen.host", `http://${urlHost}:${port}`)}`,
    "oidc:",
    `  issuer: ${scalar("oidc.issuer", oidc.issuer)}`,
    `  client_id: ${scalar("oidc.clientId", oidc.clientId)}`,
    "  client_secret: ${APPS_GATEWAY_OIDC_CLIENT_SECRET}",
    "  userinfo_fallback: true",
    "  scopes: [openid, profile, email, offline_access, groups]",
    ...(oidc.allowedEmailDomains.length ? [`  allowed_email_domains: ${flowList("oidc.allowedEmailDomains", oidc.allowedEmailDomains)}`] : []),
    ...(oidc.allowedGroups.length ? [`  allowed_groups: ${flowList("oidc.allowedGroups", oidc.allowedGroups)}`] : []),
    ...(oidc.groupsClaim ? [`  groups_claim: ${scalar("oidc.groupsClaim", oidc.groupsClaim)}`] : []),
    "session:",
    // A block list: the gateway reads a flow list of ${VAR} as a YAML error.
    "  jwt_secret:",
    ...session.jwtSecretRefs.map((_, index) => `    - \${APPS_GATEWAY_JWT_SECRET_${index + 1}}`),
    `  ttl_hours: ${session.ttlHours}`,
    "store:",
    "  postgres_url: ${APPS_GATEWAY_POSTGRES_URL}",
    "upstreams:",
    ...upstream,
    `auto_include_builtin_models: ${document.autoIncludeBuiltinModels}`,
    "admin:",
    `  admin_groups: ${flowList("adminGroups", document.adminGroups)}`,
    ...extra,
    ""
  ].join("\n");
  return { envNames, yaml };
}

function assertPort(field: string, port: number): void {
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`the gateway's ${field} must be an integer from 1 to 65535`);
  }
}

function extraLines(extra: Record<string, unknown>): string[] {
  assertNoExpansion(extra);
  return Object.entries(extra).map(([key, value]) => {
    if (typedTopLevelKeys.has(key)) throw new Error(`the gateway's extra must not hold ${key}: LLM Router writes that block itself`);
    const json = JSON.stringify(value);
    if (json === undefined) throw new Error(`the gateway's extra.${key} is not a JSON value`);
    return `${JSON.stringify(key)}: ${json}`;
  });
}

function assertNoExpansion(value: unknown): void {
  if (typeof value === "string") {
    if (value.includes("${")) throw new Error(`the gateway's extra must not hold "\${"`);
  } else if (Array.isArray(value)) {
    for (const item of value) assertNoExpansion(item);
  } else if (typeof value === "object" && value !== null) {
    for (const [key, item] of Object.entries(value)) {
      assertNoExpansion(key);
      assertNoExpansion(item);
    }
  }
}

function flowList(field: string, values: string[]): string {
  return `[${values.map((value) => scalar(field, value)).join(", ")}]`;
}

function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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
  // A draft arrives over RPC untyped, and an array's includes("${") matches only an element equal to "${".
  if (typeof value !== "string") throw new Error(`the gateway's ${field} must be a string`);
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
