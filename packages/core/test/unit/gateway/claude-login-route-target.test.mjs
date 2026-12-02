import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { gatewayService } from "@llmr/core/gateway/application/gateway-service.ts";
import { LLMRouterPlugin } from "@llmr/core/gateway/llm-router-plugin.ts";
import { RouteScriptRuntime } from "@llmr/core/routing/route-script-runtime.ts";
import { boundLogin } from "../../support/local-logins.mjs";

const loginTarget = "Claude Code API/claude-sonnet-5";
const chain = (...models) => ({ mode: "model-chain", models, retryCount: 0 });

function loginConfig(edit) {
  const login = boundLogin({ api_key: "llmr-local-agent-login", id: "claude-code-api", models: ["claude-sonnet-5"], name: "Claude Code API", type: "anthropic_messages" }, [{ key: "llmr-local-agent-claude-code-api-claude-code-oauth", providerName: "Claude Code API" }], "claude-code");
  const config = {
    CUSTOM_ROUTER_PATH: "",
    Providers: [
      { id: "provider", models: ["native", "spare"], name: "Provider", type: "anthropic_messages" },
      login.provider
    ],
    Router: {
      builtInRules: { "claude-code": { enabled: false }, codex: { enabled: false } },
      fallback: { mode: "off", models: [], retryCount: 0 },
      rules: []
    },
    profile: { enabled: false, profiles: [] },
    providerPlugins: login.plugins,
    virtualModelProfiles: []
  };
  edit?.(config);
  return config;
}

function rule(value, overrides = {}) {
  return {
    condition: { left: "request.url", operator: "contains", right: "/v1" },
    enabled: true,
    id: "to-target",
    name: "To target",
    rewrites: [{ key: "request.body.model", operation: "set", value }],
    type: "condition",
    ...overrides
  };
}

async function route(config, options, trace) {
  const { decision } = await new LLMRouterPlugin(config, options).routeRequest({
    body: { messages: [], model: "Provider/native" },
    headers: {},
    method: "POST",
    trace,
    url: "/v1/messages"
  });
  return decision;
}

const loginDiagnostics = (decision) => decision.diagnostics.filter((diagnostic) => diagnostic.code === "claude-login-target");

test("a rule that sends requests to the Claude login provider is off, however the provider is written", async () => {
  for (const value of [loginTarget, "claude-code-api/claude-sonnet-5", "claude-sonnet-5", "Claude Code API,claude-sonnet-5"]) {
    const decision = await route(loginConfig((config) => { config.Router.rules = [rule(value)]; }));
    assert.equal(decision.model, "Provider/native", value);
    assert.equal(decision.reason, "default", value);
    assert.deepEqual(loginDiagnostics(decision).map(({ model, ruleId, source }) => ({ model, ruleId, source })), [{ model: value.replace(",", "/"), ruleId: "to-target", source: "rule" }], value);
    assert.match(loginDiagnostics(decision)[0].message, /^Router rule "To target" names ".+", which is on a Claude login provider\. .+ so this rule is off\.$/, value);
    assert.ok(loginDiagnostics(decision)[0].message.startsWith(`Router rule "To target" names "${value.replace(",", "/")}"`), value);
  }
  const header = await route(loginConfig((config) => {
    config.Providers[1].models.push("native");
    const headerRule = rule("native");
    headerRule.rewrites.unshift({ key: "request.header.x-target-provider", operation: "set", value: "Claude Code API" });
    config.Router.rules = [headerRule];
  }));
  assert.equal(header.reason, "default");
  assert.deepEqual(loginDiagnostics(header).map(({ model }) => model), ["native"]);
});

test("a rule to another provider still applies, and so does one to the same provider once the provider is no longer bound to the Claude login plugin", async () => {
  const other = await route(loginConfig((config) => { config.Router.rules = [rule("Provider/spare")]; }));
  assert.equal(other.model, "Provider/spare");
  assert.deepEqual(other.diagnostics, []);
  const unbound = await route(loginConfig((config) => { config.Router.rules = [rule(loginTarget)]; config.providerPlugins = []; }));
  assert.equal(unbound.model, loginTarget);
  assert.equal(unbound.reason, "rule:to-target");
  assert.deepEqual(unbound.diagnostics, []);
});

test("the default fallback chain loses its Claude login targets and keeps the rest", async () => {
  const decision = await route(loginConfig((config) => { config.Router.fallback = chain("Provider/spare", loginTarget, "claude-sonnet-5", "Provider/missing"); }));
  assert.deepEqual(decision.fallback, chain("Provider/spare"));
  assert.deepEqual(decision.diagnostics.map(({ code, model, source }) => ({ code, model, source })), [
    { code: "fallback-model-not-configured", model: "Provider/missing", source: "default" },
    { code: "claude-login-target", model: loginTarget, source: "default" },
    { code: "claude-login-target", model: "claude-sonnet-5", source: "default" }
  ]);
  assert.match(loginDiagnostics(decision)[0].message, /^Router fallback names ".+ so this fallback target is skipped\.$/);
  const only = await route(loginConfig((config) => { config.Router.fallback = chain("Claude Code API,claude-sonnet-5"); }));
  assert.deepEqual(only.fallback, chain());
  assert.deepEqual(loginDiagnostics(only).map(({ model }) => model), ["Claude Code API,claude-sonnet-5"]);
});

test("a fallback chain that is not in use is left as it is", async () => {
  const fallback = { mode: "retry", models: [loginTarget], retryCount: 1 };
  const decision = await route(loginConfig((config) => { config.Router.fallback = fallback; }));
  assert.deepEqual(decision.fallback, fallback);
  assert.deepEqual(decision.diagnostics, []);
});

test("a rule's own fallback chain loses its Claude login targets and the rule still applies", async () => {
  const decision = await route(loginConfig((config) => { config.Router.rules = [rule("Provider/spare", { fallback: chain(loginTarget, "Provider/native") })]; }));
  assert.equal(decision.model, "Provider/spare");
  assert.equal(decision.reason, "rule:to-target");
  assert.deepEqual(decision.fallback, chain("Provider/native"));
  assert.deepEqual(loginDiagnostics(decision).map(({ model, ruleId, source }) => ({ model, ruleId, source })), [{ model: loginTarget, ruleId: "to-target", source: "rule" }]);
  assert.match(loginDiagnostics(decision)[0].message, /^Router rule "To target" fallback names /);
});

test("a rule's own chain keeps its retry count, is left empty when every target is skipped, and lists the skip after the chain's other notes", async () => {
  const kept = await route(loginConfig((config) => { config.Router.rules = [rule("Provider/spare", { fallback: { ...chain(loginTarget, "Provider/native"), retryCount: 2 } })]; }));
  assert.deepEqual(kept.fallback, { ...chain("Provider/native"), retryCount: 2 });
  const emptied = await route(loginConfig((config) => {
    config.Router.fallback = chain("Provider/native");
    config.Router.rules = [rule("Provider/spare", { fallback: chain(loginTarget) })];
  }));
  assert.equal(emptied.reason, "rule:to-target");
  assert.deepEqual(emptied.fallback, chain());
  const both = await route(loginConfig((config) => { config.Router.rules = [rule("Provider/spare", { fallback: chain(loginTarget, "Provider/missing") })]; }));
  assert.deepEqual(both.diagnostics.map(({ code }) => code), ["fallback-model-not-configured", "claude-login-target"]);
});

test("a profile's route to the Claude login provider is off", async () => {
  const profileConfig = (target) => loginConfig((config) => {
    config.profile = { enabled: true, profiles: [{ agent: "codex", enabled: true, id: "cx", model: "", name: "cx", routing: { enabled: true, rules: [rule(target)] }, scope: "global" }] };
  });
  const routeAsProfile = async (config) => (await new LLMRouterPlugin(config).routeRequest({
    body: { messages: [], model: "Provider/native" },
    headers: { "x-auth-api-key-id": "profile:cx" },
    method: "POST",
    url: "/v1/messages"
  })).decision;
  assert.equal((await routeAsProfile(profileConfig("Provider/spare"))).model, "Provider/spare", "the request matches the profile's route");
  const decision = await routeAsProfile(profileConfig(loginTarget));
  assert.equal(decision.model, "Provider/native");
  assert.equal(decision.reason, "default");
  assert.deepEqual(loginDiagnostics(decision).map(({ ruleId, source }) => ({ ruleId, source })), [{ ruleId: "to-target", source: "profile" }]);
  assert.match(loginDiagnostics(decision)[0].message, /^Profile "cx" route "To target" names /);
});

test("a script rule's result that names the Claude login provider is not applied, and a chain it returns only loses that target", async (t) => {
  const workerFile = [path.resolve(__dirname, "../../runtime/route-script-worker.js"), path.resolve(__dirname, "../../../runtime/route-script-worker.js")].find(existsSync);
  assert.ok(workerFile, "compiled route script worker is required");
  const dir = mkdtempSync(path.join(os.tmpdir(), "llmr-login-target-script-"));
  const runtime = new RouteScriptRuntime({ workerFile });
  t.after(async () => {
    await runtime.close();
    rmSync(dir, { force: true, recursive: true });
  });
  const scriptRule = (id, source) => {
    const file = path.join(dir, `${id}.js`);
    writeFileSync(file, source, "utf8");
    return { enabled: true, id, name: id, script: { apiVersion: 1, file, language: "javascript", timeoutMs: 500 }, type: "script" };
  };
  const rules = [
    scriptRule("login-model", `return { model: ${JSON.stringify(loginTarget)} };`),
    scriptRule("login-bare-model", 'return { model: "claude-sonnet-5" };'),
    scriptRule("login-rewrite", `return { rewrites: [{ key: "request.body.model", operation: "set", value: ${JSON.stringify(loginTarget)} }] };`),
    { ...scriptRule("fine", 'return { model: "Provider/spare" };'), fallback: chain(loginTarget, "Provider/native") }
  ];
  const config = loginConfig((value) => { value.Router.rules = rules; });
  const scriptValidationErrors = await runtime.prepare(rules);
  assert.deepEqual([...scriptValidationErrors], []);
  const hops = [];
  const scriptHop = (id) => hops.find((hop) => hop.name === `customer.script:${id}`);
  const decision = await route(config, { scriptRuntime: runtime, scriptValidationErrors }, { capture: (hop) => hops.push(hop) });
  assert.equal(scriptHop("login-model").status, "error", "a refused result is an error in the route trace");
  assert.equal(decision.model, "Provider/spare");
  assert.equal(decision.reason, "script:fine");
  assert.deepEqual(decision.fallback, chain("Provider/native"));
  assert.deepEqual(decision.diagnostics.map(({ code, model, ruleId }) => ({ code, model, ruleId })), [
    { code: "claude-login-target", model: loginTarget, ruleId: "fine" },
    { code: "claude-login-target", model: loginTarget, ruleId: "login-model" },
    { code: "claude-login-target", model: "claude-sonnet-5", ruleId: "login-bare-model" },
    { code: "claude-login-target", model: loginTarget, ruleId: "login-rewrite" }
  ]);
  assert.match(decision.diagnostics[1].message, /^Router script result names ".+ so this result is not applied\.$/);
  const dropRules = [scriptRule("login-fallback", `return { model: "Provider/spare", fallback: { mode: "model-chain", models: ["Provider/native", "claude-sonnet-5"], retryCount: 0 } };`)];
  const dropErrors = await runtime.prepare(dropRules);
  const dropped = await route(loginConfig((value) => { value.Router.rules = dropRules; }), { scriptRuntime: runtime, scriptValidationErrors: dropErrors }, { capture: (hop) => hops.push(hop) });
  assert.equal(scriptHop("login-fallback").status, "ok", "a matched result is ok in the route trace, though a fallback target was skipped");
  assert.match(scriptHop("login-fallback").outcome.error, /^Script fallback names /, "the skipped target is still in the trace");
  assert.equal(dropped.reason, "script:login-fallback");
  assert.deepEqual(dropped.fallback, chain("Provider/native"));
  assert.deepEqual(loginDiagnostics(dropped).map(({ model, ruleId }) => ({ model, ruleId })), [{ model: "claude-sonnet-5", ruleId: "login-fallback" }]);
  assert.match(loginDiagnostics(dropped)[0].message, /^Script fallback names ".+ so this fallback target is skipped\.$/);
  const routeOne = async (id, source, edit) => {
    const one = [scriptRule(id, source)];
    return route(loginConfig((value) => { value.Router.rules = one; edit?.(value); }), { scriptRuntime: runtime, scriptValidationErrors: await runtime.prepare(one) });
  };
  const emptied = await routeOne("login-only-fallback", 'return { model: "Provider/spare", fallback: { mode: "model-chain", models: ["claude-sonnet-5"], retryCount: 0 } };', (value) => { value.Router.fallback = chain("Provider/native"); });
  assert.equal(emptied.reason, "script:login-only-fallback");
  assert.deepEqual(emptied.fallback, chain());
  const retry = await routeOne("login-retry", 'return { model: "Provider/spare", fallback: { mode: "retry", models: ["claude-sonnet-5"], retryCount: 1 } };');
  assert.deepEqual(retry.fallback, { mode: "retry", models: [], retryCount: 1 });
  assert.deepEqual(loginDiagnostics(retry).map(({ model }) => model), ["claude-sonnet-5"]);
  const header = await routeOne("login-header", 'return { model: "native", rewrites: [{ key: "request.header.x-target-provider", operation: "set", value: "Claude Code API" }] };', (value) => { value.Providers[1].models.push("native"); });
  assert.equal(header.reason, "default");
  assert.deepEqual(header.diagnostics.map(({ code, model }) => ({ code, model })), [{ code: "claude-login-target", model: "native" }]);

  t.after(() => gatewayService.stop());
  const tested = await gatewayService.testRouteScript(config, { request: { body: { messages: [], model: "Provider/native" } }, script: rules[0].script });
  assert.equal(tested.ok, false);
  assert.equal(tested.matched, false);
  assert.deepEqual(tested.diagnostics.map((diagnostic) => diagnostic.code), ["claude-login-target"]);
  const testedDrop = await gatewayService.testRouteScript(config, { request: { body: { messages: [], model: "Provider/native" } }, script: dropRules[0].script });
  assert.deepEqual({ matched: testedDrop.matched, ok: testedDrop.ok }, { matched: true, ok: false });
  assert.deepEqual(testedDrop.diagnostics.map((diagnostic) => diagnostic.code), ["claude-login-target"]);
});

test("routeDiagnostics returns the compile's diagnostics, whatever their code", () => {
  const diagnostics = gatewayService.routeDiagnostics(loginConfig((config) => {
    config.Router.rules = [rule("claude-code-api/claude-sonnet-5"), rule("Provider/missing", { id: "to-missing", name: "To missing" })];
    config.Router.fallback = chain(loginTarget);
  }));
  assert.deepEqual(diagnostics.map(({ code, ruleId, source }) => ({ code, ruleId, source })), [
    { code: "claude-login-target", ruleId: "to-target", source: "rule" },
    { code: "rule-model-not-configured", ruleId: "to-missing", source: "rule" },
    { code: "claude-login-target", ruleId: undefined, source: "default" }
  ]);
});
