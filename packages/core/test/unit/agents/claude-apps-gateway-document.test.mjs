import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import * as yaml from "js-yaml";
import {
  appsGatewayDocumentHash,
  appsGatewayDocumentNeedsLoopback,
  appsGatewayVersionSha256,
  pickAppsGatewayDocument,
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
    autoIncludeBuiltinModels: true,
    drainSeconds: 25,
    extra: {},
    listen: { host: "127.0.0.1", port: 8787 },
    oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr-client", clientSecretRef: refs.clientSecret, issuer: "https://id.example.com" },
    session: { jwtSecretRefs: [refs.jwt], ttlHours: 8 },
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
    assert.equal(text.split(` \${${name}}\n`).length, 2, `${name} appears once, unquoted`);
    assert.ok(!text.includes(ref));
  }
  const parsed = yaml.load(text);
  assert.deepEqual(parsed.session.jwt_secret, [`\${${keyOf(envNames, refs.jwt)}}`]);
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
    oidc: { ...anthropic.oidc, clientId: "x\nadmin: {}", issuer: "https://id.example.com/#: y" }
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

// The render from before signing secrets became a list, but for jwt_secret as a block list of one.
const beforeSecretListHead = [
  "listen:",
  "  host: \"127.0.0.1\"",
  "  port: 8787",
  "  public_url: \"http://127.0.0.1:8787\"",
  "oidc:",
  "  issuer: \"https://id.example.com\"",
  "  client_id: \"llmr-client\"",
  "  client_secret: ${APPS_GATEWAY_OIDC_CLIENT_SECRET}",
  "  userinfo_fallback: true",
  "  scopes: [openid, profile, email, offline_access, groups]",
  "session:",
  "  jwt_secret:",
  "    - ${APPS_GATEWAY_JWT_SECRET_1}",
  "  ttl_hours: 8",
  "store:",
  "  postgres_url: ${APPS_GATEWAY_POSTGRES_URL}",
  "upstreams:",
  "  - provider: anthropic"
];
const beforeSecretListTail = ["auto_include_builtin_models: true", "admin:", "  admin_groups: [\"authors\"]", ""];

test("the YAML from before signing secrets became a list is byte for byte what it was, but for jwt_secret as a block list of one", () => {
  assert.equal(renderAppsGatewayConfig(anthropic, {}).yaml, [
    ...beforeSecretListHead,
    "    auth:",
    "      api_key: ${APPS_GATEWAY_UPSTREAM_API_KEY}",
    ...beforeSecretListTail
  ].join("\n"));
  assert.equal(renderAppsGatewayConfig(llmr, { llmrBaseUrl }).yaml, [
    ...beforeSecretListHead,
    "    base_url: \"http://127.0.0.1:3456\"",
    "    auth:",
    "      api_key: ${APPS_GATEWAY_FORWARDER_KEY}",
    "    forward_user_identity: true",
    ...beforeSecretListTail
  ].join("\n"));
});

test("two signing secrets render as two list items, each its own variable mapped to its reference", () => {
  const second = "apps-gateway-secret:g1:jwt-secret-0a1b2c3d4e5f6a7b";
  const { envNames, yaml: text } = renderAppsGatewayConfig(documentWith(anthropic.upstream, { session: { jwtSecretRefs: [second, refs.jwt], ttlHours: 8 } }), {});
  assert.ok(text.includes("  jwt_secret:\n    - ${APPS_GATEWAY_JWT_SECRET_1}\n    - ${APPS_GATEWAY_JWT_SECRET_2}\n"), text);
  assert.equal(envNames.APPS_GATEWAY_JWT_SECRET_1, second);
  assert.equal(envNames.APPS_GATEWAY_JWT_SECRET_2, refs.jwt);
  assert.deepEqual(yaml.load(text).session.jwt_secret, ["${APPS_GATEWAY_JWT_SECRET_1}", "${APPS_GATEWAY_JWT_SECRET_2}"]);
});

test("a document with no signing secret does not render", () => {
  assert.throws(() => renderAppsGatewayConfig(documentWith(anthropic.upstream, { session: { jwtSecretRefs: [], ttlHours: 8 } }), {}), /signing secret/);
});

test("who may sign in renders under oidc only when set", () => {
  assert.deepEqual(Object.keys(yaml.load(renderAppsGatewayConfig(anthropic, {}).yaml).oidc).filter((key) => key.startsWith("allowed") || key === "groups_claim"), []);
  const open = documentWith(anthropic.upstream, {
    oidc: { ...anthropic.oidc, allowedEmailDomains: ["example.com", "b.example"], allowedGroups: ["eng"], groupsClaim: "/realm/groups" }
  });
  const { oidc } = yaml.load(renderAppsGatewayConfig(open, {}).yaml);
  assert.deepEqual(oidc.allowed_email_domains, ["example.com", "b.example"]);
  assert.deepEqual(oidc.allowed_groups, ["eng"]);
  assert.equal(oidc.groups_claim, "/realm/groups");
});

test("the session's length and the built-in models render their values", () => {
  const parsed = yaml.load(renderAppsGatewayConfig(documentWith(anthropic.upstream, { autoIncludeBuiltinModels: false, session: { jwtSecretRefs: [refs.jwt], ttlHours: 24 } }), {}).yaml);
  assert.equal(parsed.session.ttl_hours, 24);
  assert.equal(parsed.auto_include_builtin_models, false);
});

test("the raw block renders each key as one line of JSON after the typed blocks", () => {
  const text = renderAppsGatewayConfig(documentWith(anthropic.upstream, { extra: { managed: { policies: [] }, login_notice: "x" } }), {}).yaml;
  assert.ok(text.endsWith("  admin_groups: [\"authors\"]\n\"managed\": {\"policies\":[]}\n\"login_notice\": \"x\"\n"), text);
  const parsed = yaml.load(text);
  assert.deepEqual(parsed.managed, { policies: [] });
  assert.equal(parsed.login_notice, "x");
});

test("the raw block may not hold a key the typed model renders, named in the refusal", () => {
  for (const key of ["listen", "oidc", "session", "store", "upstreams", "admin", "auto_include_builtin_models"]) {
    assert.throws(() => renderAppsGatewayConfig(documentWith(anthropic.upstream, { extra: { [key]: {} } }), {}), (error) => error.message.includes(key), key);
  }
});

test("the raw block may not hold ${ in a key or a value at any depth", () => {
  const secret = "${APPS_GATEWAY_JWT_SECRET_1}";
  const cases = [
    { [secret]: 1 },
    { login_notice: secret },
    { managed: { policies: [{ env: { TOKEN: `a${secret}` } }] } },
    { managed: { [`k${secret}`]: true } },
    { models: [[secret]] }
  ];
  for (const extra of cases) {
    assert.throws(
      () => renderAppsGatewayConfig(documentWith(anthropic.upstream, { extra }), {}),
      (error) => error.message.includes("extra") && !error.message.includes("APPS_GATEWAY_JWT_SECRET"),
      JSON.stringify(extra)
    );
  }
});

test("built-in models given as anything but true or false are refused", () => {
  for (const autoIncludeBuiltinModels of ["false", undefined]) {
    assert.throws(() => renderAppsGatewayConfig(documentWith(anthropic.upstream, { autoIncludeBuiltinModels }), {}), /autoIncludeBuiltinModels must be true or false/, String(autoIncludeBuiltinModels));
  }
});

test("a drain outside 1 to 120 whole seconds, or a session of no length, is refused", () => {
  for (const drainSeconds of [0, 121, 1.5]) {
    assert.throws(() => renderAppsGatewayConfig(documentWith(anthropic.upstream, { drainSeconds }), {}), /drain/, String(drainSeconds));
  }
  for (const drainSeconds of [1, 120]) renderAppsGatewayConfig(documentWith(anthropic.upstream, { drainSeconds }), {});
  assert.throws(() => renderAppsGatewayConfig(documentWith(anthropic.upstream, { session: { jwtSecretRefs: [refs.jwt], ttlHours: 0 } }), {}), /ttl|session/);
});

test("a port override renders listen.port as the override and public_url with the document's own port", () => {
  assert.deepEqual(yaml.load(renderAppsGatewayConfig(anthropic, { port: 41234 }).yaml).listen, {
    host: "127.0.0.1",
    port: 41234,
    public_url: "http://127.0.0.1:8787"
  });
  assert.throws(() => renderAppsGatewayConfig(anthropic, { port: 0 }), /port/);
});

test("pick copies the new fields, drops what the model does not hold, and refuses a document of the old shape", () => {
  const full = documentWith(anthropic.upstream, {
    extra: { login_notice: "x" },
    oidc: { ...anthropic.oidc, clientSecret: "typed", groupsClaim: "groups" },
    stray: "y"
  });
  const picked = pickAppsGatewayDocument(full);
  assert.deepEqual(picked, documentWith(anthropic.upstream, { extra: { login_notice: "x" }, oidc: { ...anthropic.oidc, groupsClaim: "groups" } }));
  assert.equal(appsGatewayVersionSha256(picked), appsGatewayVersionSha256(full));
  const old = { ...anthropic, session: { jwtSecretRef: refs.jwt } };
  assert.throws(() => pickAppsGatewayDocument(old), /shape|signing/);
});

test("pick refuses a list of the people who may sign in or administer that is not a list of strings, naming the field", () => {
  const cases = [
    ["adminGroups", (bad) => documentWith(anthropic.upstream, { adminGroups: bad })],
    ["oidc.allowedEmailDomains", (bad) => documentWith(anthropic.upstream, { oidc: { ...anthropic.oidc, allowedEmailDomains: bad } })],
    ["oidc.allowedGroups", (bad) => documentWith(anthropic.upstream, { oidc: { ...anthropic.oidc, allowedGroups: bad } })]
  ];
  for (const [field, withBad] of cases) {
    for (const bad of field === "adminGroups" ? ["admins", undefined, ["a", 1]] : [["a", 1], [null]]) {
      assert.throws(() => pickAppsGatewayDocument(withBad(bad)), (error) => {
        assert.equal(error.message, `The gateway's ${field} must be a list of strings.`, JSON.stringify(bad));
        return true;
      });
    }
  }
});

test("pick refuses a raw block that is not a JSON object with its own message", () => {
  for (const extra of [[], null, "x", undefined]) {
    assert.throws(() => pickAppsGatewayDocument(documentWith(anthropic.upstream, { extra })), /^Error: The gateway's extra must be a JSON object\.$/, String(extra));
  }
});

const rich = documentWith(anthropic.upstream, {
  autoIncludeBuiltinModels: false,
  drainSeconds: 7,
  extra: { login_notice: "x", managed: { policies: [] } },
  listen: { host: "::1", port: 9000 },
  oidc: { ...anthropic.oidc, allowedEmailDomains: ["example.com"], allowedGroups: ["eng"], groupsClaim: "/realm/groups" },
  session: { jwtSecretRefs: ["apps-gateway-secret:g1:jwt-secret-0a1b2c3d4e5f6a7b", refs.jwt], ttlHours: 24 }
});

// Taken before a remote gateway's document existed: the stored version hashes and the publish's same-bytes rule read them.
test("the render and the document hash of a document an owned gateway holds are what they were", () => {
  const sha = (text) => createHash("sha256").update(text).digest("hex");
  const pinned = [
    [anthropic, {}, "a51f8f9dd15ab91298c8fe1f3a869463c1e9a29b0292c63540f34a97140d2acf", "ec47cc8d7787d7bb80efdd0ef32cd3c89baaeebfacafb24452e74233ce46debf"],
    [llmr, { llmrBaseUrl }, "2389c691838303ad702a24200a2674be685fa995e2289df0dce7ba4052fd1ef0", "70644d1230d4904a1620e13a5b38c45989ab580b78cc0f195d46a8f813b24713"],
    [rich, { port: 41234 }, "ad9a5a1cdb5c77aa51eceb763f14bdc51bdd640f9c79b0fc73fbb512d4764337", "79d1c68b9d231e33dd79dfb5e083d4d5d668be86eed97c509396e70a916284fa"]
  ];
  for (const [document, options, yamlSha, documentSha] of pinned) {
    assert.equal(sha(renderAppsGatewayConfig(document, options).yaml), yamlSha);
    assert.equal(appsGatewayDocumentHash(document), documentSha);
    assert.equal(appsGatewayDocumentHash(document), sha(JSON.stringify(pickAppsGatewayDocument(document))));
  }
});

const remoteListen = { host: "0.0.0.0", port: 8080, publicUrl: "https://gw.example.test" };

test("a document with a public address listens on any host and writes that address as public_url, and a port override changes the port only", () => {
  const remote = documentWith(anthropic.upstream, { listen: remoteListen });
  assert.deepEqual(yaml.load(renderAppsGatewayConfig(remote, {}).yaml).listen, { host: "0.0.0.0", port: 8080, public_url: "https://gw.example.test" });
  assert.deepEqual(yaml.load(renderAppsGatewayConfig(remote, { port: 41234 }).yaml).listen, { host: "0.0.0.0", port: 41234, public_url: "https://gw.example.test" });
  const local = documentWith(anthropic.upstream, { listen: { host: "gateway.internal", port: 8080, publicUrl: "http://127.0.0.1:8080" } });
  assert.equal(yaml.load(renderAppsGatewayConfig(local, {}).yaml).listen.public_url, "http://127.0.0.1:8080");
});

test("a public address that is not https, or http on loopback, is refused", () => {
  for (const publicUrl of ["http://gw.example.test", "ftp://gw.example.test", "not a url", ""]) {
    const remote = documentWith(anthropic.upstream, { listen: { ...remoteListen, publicUrl } });
    assert.throws(() => renderAppsGatewayConfig(remote, {}), /listen\.publicUrl/, publicUrl);
  }
});

test("a listen host that is not loopback with no public address is still refused", () => {
  assert.throws(() => renderAppsGatewayConfig(documentWith(anthropic.upstream, { listen: { host: "0.0.0.0", port: 8080 } }), {}), /loopback/);
});

const envRefs = {
  apiKey: "env:GATEWAY_SECRET_UPSTREAM",
  clientSecret: "env:GATEWAY_SECRET_OIDC",
  jwtA: "env:GATEWAY_SECRET_JWT_A",
  jwtB: "env:GATEWAY_SECRET_JWT_B",
  postgres: "env:GATEWAY_SECRET_PG"
};

function remoteWith(upstream, overrides = {}) {
  return documentWith(upstream, {
    listen: remoteListen,
    oidc: { ...anthropic.oidc, clientSecretRef: envRefs.clientSecret },
    session: { jwtSecretRefs: [envRefs.jwtA, envRefs.jwtB], ttlHours: 8 },
    store: { postgresUrlRef: envRefs.postgres },
    ...overrides
  });
}

test("an env: reference renders as its own variable, a list of two as two items in order, and envNames maps each name to its reference", () => {
  const { envNames, yaml: text } = renderAppsGatewayConfig(remoteWith({ apiKeyRef: envRefs.apiKey, kind: "anthropic" }), {});
  assert.ok(text.includes("  jwt_secret:\n    - ${GATEWAY_SECRET_JWT_A}\n    - ${GATEWAY_SECRET_JWT_B}\n"), text);
  assert.ok(text.includes("  client_secret: ${GATEWAY_SECRET_OIDC}\n"), text);
  assert.ok(text.includes("  postgres_url: ${GATEWAY_SECRET_PG}\n"), text);
  assert.ok(text.includes("      api_key: ${GATEWAY_SECRET_UPSTREAM}\n"), text);
  assert.deepEqual(envNames, Object.fromEntries(Object.values(envRefs).map((ref) => [ref.slice("env:".length), ref])));
});

test("an env: reference whose name is not GATEWAY_SECRET_ and 1 to 48 of A-Z, 0-9 and _ is refused, naming it", () => {
  const names = ["PATH", "AWS_SECRET_ACCESS_KEY", "CLAUDE_X", "gateway_secret_x", "GATEWAY_SECRET_x", "GATEWAY_SECRET_", `GATEWAY_SECRET_${"A".repeat(49)}`, "GATEWAY_SECRET_A-B"];
  for (const name of names) {
    const ref = `env:${name}`;
    const cases = [
      remoteWith({ apiKeyRef: envRefs.apiKey, kind: "anthropic" }, { session: { jwtSecretRefs: [envRefs.jwtA, ref], ttlHours: 8 } }),
      remoteWith({ apiKeyRef: envRefs.apiKey, kind: "anthropic" }, { oidc: { ...anthropic.oidc, clientSecretRef: ref } }),
      remoteWith({ apiKeyRef: envRefs.apiKey, kind: "anthropic" }, { store: { postgresUrlRef: ref } }),
      remoteWith({ apiKeyRef: ref, kind: "anthropic" }),
      remoteWith({ apiKeyRef: ref, baseUrl: "https://llmr.example.test", kind: "llmr-at" })
    ];
    for (const document of cases) {
      assert.throws(() => renderAppsGatewayConfig(document, {}), (error) => error.message.includes(JSON.stringify(name)), name);
    }
  }
  const longest = `env:GATEWAY_SECRET_${"A".repeat(48)}`;
  assert.equal(renderAppsGatewayConfig(remoteWith({ apiKeyRef: longest, kind: "anthropic" }), {}).envNames[longest.slice("env:".length)], longest);
});

test("an llmr-at upstream forwards identity to its own address with its key, and one whose address is not a URL is refused", () => {
  const llmrAt = { apiKeyRef: "env:GATEWAY_SECRET_LLMR_KEY", baseUrl: "https://llmr.example.test:3456", kind: "llmr-at" };
  const { envNames, yaml: text } = renderAppsGatewayConfig(remoteWith(llmrAt), {});
  assert.deepEqual(yaml.load(text).upstreams, [{
    auth: { api_key: "${GATEWAY_SECRET_LLMR_KEY}" },
    base_url: "https://llmr.example.test:3456",
    forward_user_identity: true,
    provider: "anthropic"
  }]);
  assert.equal(envNames.GATEWAY_SECRET_LLMR_KEY, llmrAt.apiKeyRef);
  for (const baseUrl of ["llmr.example.test", "", 42]) {
    assert.throws(() => renderAppsGatewayConfig(remoteWith({ ...llmrAt, baseUrl }), {}), /baseUrl/, String(baseUrl));
  }
  assert.throws(
    () => renderAppsGatewayConfig(remoteWith({ ...llmrAt, baseUrl: "https://llmr.example.test/${GATEWAY_SECRET_PG}" }), {}),
    (error) => error.message.includes("baseUrl") && !error.message.includes("GATEWAY_SECRET_PG")
  );
});

test("an llmr-at upstream, which is sent the key and each person's identity, takes https, or http on a loopback address, and the refusal does not quote the address", () => {
  const at = (baseUrl) => remoteWith({ apiKeyRef: "env:GATEWAY_SECRET_LLMR_KEY", baseUrl, kind: "llmr-at" });
  for (const baseUrl of ["https://llmr.example.test", "http://127.0.0.1:3456", "http://localhost:3456", "http://[::1]:3456"]) {
    assert.equal(yaml.load(renderAppsGatewayConfig(at(baseUrl), {}).yaml).upstreams[0].base_url, baseUrl);
  }
  for (const baseUrl of ["http://llmr.example.test", "http://10.0.0.5:3456", "http://127.0.0.1.example.test", "ftp://llmr.example.test", "file:///etc/passwd", "javascript:alert(1)", "x:y"]) {
    assert.throws(() => renderAppsGatewayConfig(at(baseUrl), {}), (error) => error.message.includes("upstream.baseUrl") && !error.message.includes(baseUrl), baseUrl);
  }
});

test("pick keeps a public address and an llmr-at upstream's fields, and drops what the model does not hold", () => {
  const llmrAt = { apiKeyRef: "env:GATEWAY_SECRET_LLMR_KEY", baseUrl: "https://llmr.example.test", kind: "llmr-at" };
  const picked = pickAppsGatewayDocument(remoteWith({ ...llmrAt, stray: "y" }, { listen: { ...remoteListen, stray: "y" } }));
  assert.deepEqual(picked.listen, remoteListen);
  assert.deepEqual(picked.upstream, llmrAt);
  assert.equal("publicUrl" in pickAppsGatewayDocument(anthropic).listen, false);
});

test("an llmr-at upstream at a loopback address needs the gateway's loopback guard turned off", () => {
  const at = (baseUrl) => remoteWith({ apiKeyRef: "env:GATEWAY_SECRET_LLMR_KEY", baseUrl, kind: "llmr-at" });
  assert.equal(appsGatewayDocumentNeedsLoopback(at("http://127.0.0.1:3456"), {}), true);
  assert.equal(appsGatewayDocumentNeedsLoopback(at("https://llmr.example.test"), {}), false);
});

function keyOf(record, value) {
  return Object.entries(record).find(([, entry]) => entry === value)?.[0];
}
