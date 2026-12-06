import { createHash } from "node:crypto";
import { appsGatewayHttpHostsVariable, isListedHttpHost, unlistedHttpHost } from "@llmr/core/agents/claude-apps-gateway/http-hosts";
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
    listen: { host: listen.host, port: listen.port, ...(listen.publicUrl === undefined ? {} : { publicUrl: listen.publicUrl }) },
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
    upstream: upstream.kind === "anthropic"
      ? { keyRef: upstream.keyRef, kind: "anthropic" }
      : upstream.kind === "llmr-at" ? { keyRef: upstream.keyRef, baseUrl: upstream.baseUrl, kind: "llmr-at" } : { kind: "llmr" }
  };
}

// Over the stored text, so unlike the version's sha256 it covers the drain time and the store's secret refs, which the file
// names only by a fixed variable. A supervisor compares versions by it.
export function appsGatewayDocumentHash(document: AppsGatewayDocument): string {
  return createHash("sha256").update(JSON.stringify(pickAppsGatewayDocument(document))).digest("hex");
}

// A secret on the supervisor's machine, named by its variable. The GATEWAY_SECRET_ name prefix is the operator's consent:
// without it a document could hand any variable of that machine, a cloud credential say, to an upstream of the
// publisher's choosing.
const envRefPrefix = "env:";
const envRefName = /^GATEWAY_SECRET_[A-Z0-9_]{1,48}$/;

export function isAppsGatewayEnvRef(ref: string): boolean {
  return typeof ref === "string" && ref.startsWith(envRefPrefix);
}

export function isValidAppsGatewayEnvRef(ref: string): boolean {
  return isAppsGatewayEnvRef(ref) && envRefName.test(ref.slice(envRefPrefix.length));
}

// The variable the file names for `ref`: an env: reference's own, so a rotation renumbers nothing, else `fallback`.
function secretVariable(field: string, ref: string, fallback: string): string {
  if (!isAppsGatewayEnvRef(ref)) return fallback;
  const name = ref.slice(envRefPrefix.length);
  if (!envRefName.test(name)) {
    throw new Error(`the gateway's ${field} names the variable ${JSON.stringify(name)}, and a secret is read only from a variable named GATEWAY_SECRET_ and 1 to 48 of A to Z, 0 to 9 and _`);
  }
  return name;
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
  const { host, port, publicUrl } = document.listen;
  assertPort("listen port", port);
  if (options.port !== undefined) assertPort("port override", options.port);
  // The ${ check runs first: the loopback error below quotes the host.
  const hostScalar = scalar("listen.host", host);
  if (publicUrl === undefined && !isLoopbackAddress(host)) {
    throw new Error(`the gateway's listen host must be a loopback address, got ${JSON.stringify(host)}`);
  }
  const publicUrlScalar = publicUrl === undefined ? undefined : scalar("listen.publicUrl", publicUrl);
  if (publicUrl !== undefined && !isHttpsOrLoopbackHttp(publicUrl)) {
    throw new Error("the gateway's listen.publicUrl must be an https address, or http on a loopback address");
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
  const envNames: Record<string, string> = {};
  const variable: SecretVariable = ({ fallback, field, ref }) => {
    const name = secretVariable(field, ref, fallback);
    envNames[name] = ref;
    return `\${${name}}`;
  };
  const clientSecret = variable({ fallback: "APPS_GATEWAY_OIDC_CLIENT_SECRET", field: "oidc.clientSecretRef", ref: oidc.clientSecretRef });
  const postgresUrl = variable({ fallback: "APPS_GATEWAY_POSTGRES_URL", field: "store.postgresUrlRef", ref: document.store.postgresUrlRef });
  const jwtSecrets = session.jwtSecretRefs.map((ref, index) => variable({ fallback: `APPS_GATEWAY_JWT_SECRET_${index + 1}`, field: "session.jwtSecretRefs", ref }));
  const upstream = upstreamLines(document.upstream, options, variable);
  const urlHost = host.includes(":") ? `[${host}]` : host;
  const yaml = [
    "listen:",
    `  host: ${hostScalar}`,
    `  port: ${options.port ?? port}`,
    `  public_url: ${publicUrlScalar ?? scalar("listen.host", `http://${urlHost}:${port}`)}`,
    "oidc:",
    `  issuer: ${scalar("oidc.issuer", oidc.issuer)}`,
    `  client_id: ${scalar("oidc.clientId", oidc.clientId)}`,
    `  client_secret: ${clientSecret}`,
    "  userinfo_fallback: true",
    "  scopes: [openid, profile, email, offline_access, groups]",
    ...(oidc.allowedEmailDomains.length ? [`  allowed_email_domains: ${flowList("oidc.allowedEmailDomains", oidc.allowedEmailDomains)}`] : []),
    ...(oidc.allowedGroups.length ? [`  allowed_groups: ${flowList("oidc.allowedGroups", oidc.allowedGroups)}`] : []),
    ...(oidc.groupsClaim ? [`  groups_claim: ${scalar("oidc.groupsClaim", oidc.groupsClaim)}`] : []),
    "session:",
    // A block list: the gateway reads a flow list of ${VAR} as a YAML error.
    "  jwt_secret:",
    ...jwtSecrets.map((secret) => `    - ${secret}`),
    `  ttl_hours: ${session.ttlHours}`,
    "store:",
    `  postgres_url: ${postgresUrl}`,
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

// One object, not three strings: code scanning reads a call that is given a string such as API_KEY as one that returns a
// password, and then reports the hash of the rendered file as a weak password hash.
type SecretVariable = (secret: { fallback: string; field: string; ref: string }) => string;

function upstreamLines(upstream: AppsGatewayDocument["upstream"], options: AppsGatewayRenderOptions, variable: SecretVariable): string[] {
  const stored = (ref: string) => variable({ fallback: "APPS_GATEWAY_UPSTREAM_API_KEY", field: "upstream.keyRef", ref });
  if (upstream.kind === "anthropic") return ["  - provider: anthropic", "    auth:", `      api_key: ${stored(upstream.keyRef)}`];
  // The `llmr` upstream's key is the marker `forwarder-key`, not a stored secret's ref: its value is read from the API keys
  // table at each start.
  const [baseUrl, credential] = upstream.kind === "llmr-at"
    ? [llmrAtBaseUrl(upstream.baseUrl), stored(upstream.keyRef)]
    : [scalar("llmrBaseUrl", requireLlmrBaseUrl(options)), variable({ fallback: "APPS_GATEWAY_FORWARDER_KEY", field: "upstream", ref: "forwarder-key" })];
  return ["  - provider: anthropic", `    base_url: ${baseUrl}`, "    auth:", `      api_key: ${credential}`, "    forward_user_identity: true"];
}

function llmrAtBaseUrl(value: string): string {
  const rendered = scalar("upstream.baseUrl", value);
  if (isHttpsOrLoopbackHttp(value)) return rendered;
  const url = URL.parse(value);
  // The gateway reads the rendered text, not this parse, so the text must be the parse's own spelling.
  if (url?.protocol === "http:" && isListedHttpHost(url.hostname)) {
    if ([url.origin, url.href].includes(value)) return rendered;
    throw new Error(`the gateway's upstream.baseUrl must be an https address, or http on a loopback address, or http on a host ${appsGatewayHttpHostsVariable} lists, written plainly: lower case, with no user name, backslash or default port`);
  }
  // The host and not the address: the refusal never quotes the address.
  const unlisted = url && unlistedHttpHost(url);
  throw new Error(`the gateway's upstream.baseUrl must be an https address, or http on a loopback address${unlisted ? `, or http on a host ${appsGatewayHttpHostsVariable} lists, and it does not list ${unlisted}` : ""}`);
}

export function isHttpsOrLoopbackHttp(value: string): boolean {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return url.protocol === "https:" || (url.protocol === "http:" && isLoopbackHostname(url.hostname));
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
    (document.upstream.kind === "llmr" && isLoopbackUrl(requireLlmrBaseUrl(options))) ||
    (document.upstream.kind === "llmr-at" && isLoopbackUrl(document.upstream.baseUrl));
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
