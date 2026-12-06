import assert from "node:assert/strict";
import test from "node:test";
import * as yaml from "js-yaml";
import { isListedHttpHost, parseAppsGatewayHttpHosts } from "@llmr/core/agents/claude-apps-gateway/http-hosts.ts";
import { normalizeClaudeAppsGatewayUrl } from "@llmr/core/agents/claude-apps-gateway/session-store.ts";
import { appsGatewayDocumentHash, appsGatewayVersionSha256, renderAppsGatewayConfig } from "@llmr/core/agents/claude-apps-gateway/supervisor/document.ts";
import { withEnv } from "../../support/with-env.mjs";

const variable = "LLMR_APPS_GATEWAY_HTTP_HOSTS";
const ruleA = "Claude apps gateway URL must use https:, or http: for a loopback host.";
const ruleD = "the gateway's upstream.baseUrl must be an https address, or http on a loopback address";
const hostile = ["http://gateway@evil.example", "http://evil.example/#gateway", "http://gateway.evil.example", "http://gateway.", "http://evil.example/?gateway"];

function remoteDocument(upstream, overrides = {}) {
  return {
    adminGroups: ["admins"],
    autoIncludeBuiltinModels: true,
    drainSeconds: 25,
    extra: {},
    listen: { host: "0.0.0.0", port: 8080, publicUrl: "https://gw.example.test" },
    oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr", clientSecretRef: "env:GATEWAY_SECRET_OIDC", issuer: "https://idp.example.com" },
    session: { jwtSecretRefs: ["env:GATEWAY_SECRET_JWT"], ttlHours: 8 },
    store: { postgresUrlRef: "env:GATEWAY_SECRET_POSTGRES" },
    upstream,
    ...overrides
  };
}

const llmrAt = (baseUrl) => remoteDocument({ keyRef: "env:GATEWAY_SECRET_LLMR_KEY", baseUrl, kind: "llmr-at" });

test("the list is trimmed, lower-cased and split on commas, an empty entry is dropped, and only one DNS label is accepted", () => {
  const label63 = "a".repeat(63);
  const refused = ["gw.example.com", "10.0.0.5", "[::1]", "gateway:8080", "*", "gate way", "a".repeat(64), "http://gateway", "gate/way", "123"];
  const parsed = parseAppsGatewayHttpHosts([" Gateway ", "", "LLMR", label63, " ", ...refused].join(","));
  assert.deepEqual(parsed.accepted, ["gateway", "llmr", label63]);
  assert.deepEqual(parsed.ignored.map(({ entry }) => entry), refused);
  for (const { reason } of parsed.ignored) assert.ok(reason.length > 0);
  assert.deepEqual(parseAppsGatewayHttpHosts(undefined), { accepted: [], ignored: [] });
  assert.deepEqual(parseAppsGatewayHttpHosts(" , ,"), { accepted: [], ignored: [] });
});

test("a listed host is compared with a URL's parsed host name, in lower case", () => {
  const env = { [variable]: "gateway,llmr" };
  assert.equal(isListedHttpHost("gateway", env), true);
  assert.equal(isListedHttpHost(new URL("http://GATEWAY:8080").hostname, env), true);
  assert.equal(isListedHttpHost("other", env), false);
  assert.equal(isListedHttpHost("gateway", {}), false);
  assert.equal(isListedHttpHost("gw.example.com", { [variable]: "gw.example.com" }), false);
});

test("with the variable unset, a gateway's address and an llmr-at upstream keep today's rule", (t) => {
  withEnv(t, { [variable]: "" });
  delete process.env[variable];
  assert.throws(() => normalizeClaudeAppsGatewayUrl("http://gateway:8080"), { message: ruleA });
  assert.equal(normalizeClaudeAppsGatewayUrl("http://127.0.0.1:8080/x"), "http://127.0.0.1:8080");
  assert.throws(() => renderAppsGatewayConfig(llmrAt("http://llmr:8080"), {}), (error) => error.message.startsWith(ruleD) && !error.message.includes("http://llmr:8080"));
});

test("an unlisted host an operator could list is named with the variable in the upstream's refusal, and one that cannot be listed is not", (t) => {
  withEnv(t, { [variable]: "gateway" });
  assert.throws(() => renderAppsGatewayConfig(llmrAt("http://llmr:8080"), {}), (error) => error.message.startsWith(ruleD) && error.message.includes(variable) && /\bllmr\b/.test(error.message.slice(ruleD.length)));
  assert.throws(() => renderAppsGatewayConfig(llmrAt("http://llmr.example.test"), {}), { message: ruleD });
});

test("with gateway,llmr listed, a record at http://gateway:8080 normalizes to its origin, an llmr-at upstream at http://llmr:8080 renders, and other hosts are refused with today's words", (t) => {
  withEnv(t, { [variable]: "gateway,llmr" });
  assert.equal(normalizeClaudeAppsGatewayUrl("http://gateway:8080/some/path"), "http://gateway:8080");
  assert.equal(normalizeClaudeAppsGatewayUrl("HTTP://Gateway:8080"), "http://gateway:8080");
  assert.equal(yaml.load(renderAppsGatewayConfig(llmrAt("http://llmr:8080"), {}).yaml).upstreams[0].base_url, "http://llmr:8080");
  assert.throws(() => normalizeClaudeAppsGatewayUrl("http://other:8080"), { message: ruleA });
  assert.throws(() => renderAppsGatewayConfig(llmrAt("http://other:8080"), {}), (error) => error.message.startsWith(ruleD));
  assert.throws(() => normalizeClaudeAppsGatewayUrl("http://10.0.0.5:8080"), { message: ruleA });
  assert.throws(() => renderAppsGatewayConfig(llmrAt("http://10.0.0.5:8080"), {}), { message: ruleD });
});

test("a listed host is the URL's parsed host name, never a part of the text", (t) => {
  withEnv(t, { [variable]: "gateway,llmr" });
  for (const url of hostile) {
    assert.throws(() => normalizeClaudeAppsGatewayUrl(url), { message: ruleA }, url);
    assert.throws(() => renderAppsGatewayConfig(llmrAt(url), {}), (error) => error.message.startsWith(ruleD), url);
  }
  // The gateway reads the rendered text, not LLM Router's parse of it, so a listed upstream is written as its own origin.
  for (const url of ["http://llmr\\@evil.example:3456", "http://LLMR:8080", "http:\\\\llmr:8080", "http://ll\tmr:8080", "http://evil.example@llmr:8080"]) {
    assert.throws(() => renderAppsGatewayConfig(llmrAt(url), {}), (error) => error.message.startsWith(ruleD), url);
  }
  assert.equal(yaml.load(renderAppsGatewayConfig(llmrAt("http://llmr:8080/v1"), {}).yaml).upstreams[0].base_url, "http://llmr:8080/v1");
});

test("a listed host written in another spelling is refused with the plain-spelling rule, and the address is not quoted", (t) => {
  withEnv(t, { [variable]: "llmr" });
  const message = `${ruleD}, or http on a host ${variable} lists, written plainly: lower case, with no user name, backslash or default port`;
  for (const url of ["http://LLMR:8080", "http://llmr:80"]) {
    assert.throws(() => renderAppsGatewayConfig(llmrAt(url), {}), { message }, url);
  }
});

test("the strict rule refuses a listed host and keeps https and loopback http", (t) => {
  withEnv(t, { [variable]: "gateway" });
  assert.throws(() => normalizeClaudeAppsGatewayUrl("http://gateway:8080", { strict: true }), { message: ruleA });
  assert.equal(normalizeClaudeAppsGatewayUrl("https://gw.example.com/x", { strict: true }), "https://gw.example.com");
  assert.equal(normalizeClaudeAppsGatewayUrl("http://localhost:8080", { strict: true }), "http://localhost:8080");
});

test("a public address at a listed host is still refused", (t) => {
  withEnv(t, { [variable]: "gateway" });
  const document = remoteDocument({ keyRef: "env:GATEWAY_SECRET_KEY", kind: "anthropic" }, { listen: { host: "0.0.0.0", port: 8080, publicUrl: "http://gateway:8080" } });
  assert.throws(() => renderAppsGatewayConfig(document, {}), { message: "the gateway's listen.publicUrl must be an https address, or http on a loopback address" });
});

test("the variable changes no byte of a render and neither hash", (t) => {
  withEnv(t, { [variable]: "" });
  const https = llmrAt("https://llmr.example.test");
  delete process.env[variable];
  const unset = { hash: appsGatewayDocumentHash(https), sha256: appsGatewayVersionSha256(https), yaml: renderAppsGatewayConfig(https, {}).yaml };
  process.env[variable] = "gateway,llmr";
  assert.deepEqual({ hash: appsGatewayDocumentHash(https), sha256: appsGatewayVersionSha256(https), yaml: renderAppsGatewayConfig(https, {}).yaml }, unset);
  const listed = renderAppsGatewayConfig(llmrAt("http://llmr:8080"), {}).yaml;
  assert.equal(listed, renderAppsGatewayConfig(llmrAt("https://llmr:8080"), {}).yaml.replace("https://llmr:8080", "http://llmr:8080"));
  assert.ok(!listed.includes(variable));
});
