import assert from "node:assert/strict";
import test from "node:test";
import * as yaml from "js-yaml";
import {
  appsGatewayDocumentNeedsLoopback,
  appsGatewayVersionSha256,
  renderAppsGatewayConfig
} from "@llmr/core/agents/claude-apps-gateway/supervisor/document.ts";

const refs = {
  apiKey: "apps-gateway-secret:g1:upstream-api-key",
  clientSecret: "apps-gateway-secret:g1:oidc-client-secret",
  jwt: "apps-gateway-secret:g1:jwt-secret",
  postgres: "apps-gateway-secret:g1:postgres-url"
};

function documentWith(upstream, overrides = {}) {
  return {
    adminGroups: ["authors"],
    listen: { host: "127.0.0.1", port: 8787 },
    oidc: { clientId: "llmr-client", clientSecretRef: refs.clientSecret, issuer: "https://id.example.com" },
    session: { jwtSecretRef: refs.jwt },
    store: { postgresUrlRef: refs.postgres },
    upstream,
    ...overrides
  };
}

const anthropic = documentWith({ apiKeyRef: refs.apiKey, kind: "anthropic" });
const llmr = documentWith({ kind: "llmr" });
const llmrBaseUrl = "http://127.0.0.1:3456";

test("the file holds one unquoted ${VAR} per reference and no reference itself", () => {
  const { envNames, yaml: text } = renderAppsGatewayConfig(anthropic, {});
  assert.deepEqual(Object.values(envNames).sort(), Object.values(refs).sort());
  for (const [name, ref] of Object.entries(envNames)) {
    assert.match(name, /^[A-Z][A-Z0-9_]*$/);
    assert.equal(text.split(`: \${${name}}\n`).length, 2, `${name} appears once, unquoted`);
    assert.ok(!text.includes(ref));
  }
  const parsed = yaml.load(text);
  assert.equal(parsed.session.jwt_secret, `\${${keyOf(envNames, refs.jwt)}}`);
  assert.equal(parsed.oidc.client_secret, `\${${keyOf(envNames, refs.clientSecret)}}`);
  assert.equal(parsed.store.postgres_url, `\${${keyOf(envNames, refs.postgres)}}`);
  assert.equal(parsed.upstreams[0].auth.api_key, `\${${keyOf(envNames, refs.apiKey)}}`);
  assert.equal(parsed.upstreams[0].provider, "anthropic");
  assert.equal(parsed.upstreams[0].base_url, undefined);
  assert.equal(parsed.oidc.issuer, "https://id.example.com");
  assert.equal(parsed.oidc.client_id, "llmr-client");
  assert.deepEqual(parsed.admin.admin_groups, ["authors"]);
});

test("an llmr upstream forwards identity to the address it is given, with the forwarder key", () => {
  const { envNames, yaml: text } = renderAppsGatewayConfig(llmr, { llmrBaseUrl });
  const forwarder = keyOf(envNames, "forwarder-key");
  assert.ok(forwarder);
  const [upstream] = yaml.load(text).upstreams;
  assert.deepEqual(upstream, {
    auth: { api_key: `\${${forwarder}}` },
    base_url: llmrBaseUrl,
    forward_user_identity: true,
    provider: "anthropic"
  });
  assert.equal(Object.keys(envNames).length, 4);
});

test("the file turns on the userinfo fallback, asks for groups and offline access, keeps sessions 8 hours and includes the built-in models", () => {
  const parsed = yaml.load(renderAppsGatewayConfig(anthropic, {}).yaml);
  assert.equal(parsed.oidc.userinfo_fallback, true);
  assert.ok(parsed.oidc.scopes.includes("groups") && parsed.oidc.scopes.includes("offline_access"), String(parsed.oidc.scopes));
  assert.equal(parsed.session.ttl_hours, 8);
  assert.equal(parsed.auto_include_builtin_models, true);
});

test("an llmr upstream with no address does not render", () => {
  assert.throws(() => renderAppsGatewayConfig(llmr, {}), /address/);
});

test("the version hash of an llmr document does not move with LLM Router's address", () => {
  const sha = appsGatewayVersionSha256(llmr);
  assert.match(sha, /^[0-9a-f]{64}$/);
  assert.equal(appsGatewayVersionSha256(structuredClone(llmr)), sha);
  assert.notEqual(appsGatewayVersionSha256(anthropic), sha);
  assert.equal(
    renderAppsGatewayConfig(llmr, { llmrBaseUrl }).yaml === renderAppsGatewayConfig(llmr, { llmrBaseUrl: "http://127.0.0.1:9999" }).yaml,
    false
  );
});

test("the same document renders the same bytes twice", () => {
  assert.equal(renderAppsGatewayConfig(anthropic, {}).yaml, renderAppsGatewayConfig(structuredClone(anthropic), {}).yaml);
  assert.equal(renderAppsGatewayConfig(llmr, { llmrBaseUrl }).yaml, renderAppsGatewayConfig(llmr, { llmrBaseUrl }).yaml);
});

test("public_url is the listen host and port", () => {
  assert.deepEqual(yaml.load(renderAppsGatewayConfig(anthropic, {}).yaml).listen, {
    host: "127.0.0.1",
    port: 8787,
    public_url: "http://127.0.0.1:8787"
  });
  const v6 = documentWith(anthropic.upstream, { listen: { host: "::1", port: 9000 } });
  assert.equal(yaml.load(renderAppsGatewayConfig(v6, {}).yaml).listen.public_url, "http://[::1]:9000");
});

test("a listen host that is not a loopback address is refused", () => {
  for (const host of ["0.0.0.0", "192.168.1.5", "gateway.example.com", ""]) {
    assert.throws(() => renderAppsGatewayConfig(documentWith(anthropic.upstream, { listen: { host, port: 8787 } }), {}), /loopback/, host);
  }
});

test("a value cannot break out of its YAML scalar", () => {
  const hostile = documentWith(anthropic.upstream, {
    adminGroups: ["a\"b", "c]\nd: e"],
    oidc: { clientId: "x\nadmin: {}", clientSecretRef: refs.clientSecret, issuer: "https://id.example.com/#: y" }
  });
  const parsed = yaml.load(renderAppsGatewayConfig(hostile, {}).yaml);
  assert.equal(parsed.oidc.client_id, "x\nadmin: {}");
  assert.equal(parsed.oidc.issuer, "https://id.example.com/#: y");
  assert.deepEqual(parsed.admin.admin_groups, ["a\"b", "c]\nd: e"]);
});

test("a listen port that is not an integer from 1 to 65535 is refused before anything renders", () => {
  for (const port of ["8787\nadmin: {}", Number.NaN, 0, 70000, 1.5]) {
    assert.throws(() => renderAppsGatewayConfig(documentWith(anthropic.upstream, { listen: { host: "127.0.0.1", port } }), {}), /listen port/, String(port));
  }
});

test("a free string holding ${ is refused, naming its field and not its value", () => {
  const secret = "${APPS_GATEWAY_JWT_SECRET}";
  const cases = [
    ["listen.host", () => renderAppsGatewayConfig(documentWith(anthropic.upstream, { listen: { host: secret, port: 8787 } }), {})],
    ["oidc.issuer", () => renderAppsGatewayConfig(documentWith(anthropic.upstream, { oidc: { ...anthropic.oidc, issuer: `https://id.example.com/${secret}` } }), {})],
    ["oidc.clientId", () => renderAppsGatewayConfig(documentWith(anthropic.upstream, { oidc: { ...anthropic.oidc, clientId: `x${secret}` } }), {})],
    ["adminGroups", () => renderAppsGatewayConfig(documentWith(anthropic.upstream, { adminGroups: ["authors", `a${secret}`] }), {})],
    ["llmrBaseUrl", () => renderAppsGatewayConfig(llmr, { llmrBaseUrl: `${llmrBaseUrl}/${secret}` })]
  ];
  for (const [field, render] of cases) {
    assert.throws(render, (error) => error.message.includes(field) && !error.message.includes("APPS_GATEWAY_JWT_SECRET"), field);
  }
});

test("a loopback issuer or upstream needs the gateway's loopback guard turned off, and nothing else does", () => {
  assert.equal(appsGatewayDocumentNeedsLoopback(anthropic, {}), false);
  assert.equal(appsGatewayDocumentNeedsLoopback(llmr, { llmrBaseUrl: "https://llmr.example.com" }), false);
  assert.equal(appsGatewayDocumentNeedsLoopback(llmr, { llmrBaseUrl }), true);
  assert.equal(appsGatewayDocumentNeedsLoopback(llmr, { llmrBaseUrl: "http://localhost:3456" }), true);
  for (const issuer of ["http://127.0.0.1:5556", "http://localhost:5556", "http://[::1]:5556"]) {
    const local = documentWith(anthropic.upstream, { oidc: { ...anthropic.oidc, issuer } });
    assert.equal(appsGatewayDocumentNeedsLoopback(local, {}), true, issuer);
  }
  const named = documentWith(anthropic.upstream, { oidc: { ...anthropic.oidc, issuer: "https://127.evil.example.com" } });
  assert.equal(appsGatewayDocumentNeedsLoopback(named, {}), false);
  assert.equal(appsGatewayDocumentNeedsLoopback(llmr, { llmrBaseUrl: "https://127.evil.example.com" }), false);
});

function keyOf(record, value) {
  return Object.entries(record).find(([, entry]) => entry === value)?.[0];
}
