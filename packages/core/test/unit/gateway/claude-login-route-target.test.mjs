import assert from "node:assert/strict";
import test from "node:test";
import { LLMRouterPlugin } from "@llmr/core/gateway/llm-router-plugin.ts";

const loginTarget = "Claude Code API/claude-sonnet-5";
const chain = (...models) => ({ mode: "model-chain", models, retryCount: 0 });

function loginConfig(edit) {
  const config = {
    CUSTOM_ROUTER_PATH: "",
    Providers: [
      { id: "provider", models: ["native", "spare"], name: "Provider", type: "anthropic_messages" },
      { api_key: "llmr-local-agent-login", id: "claude-code-api", models: ["claude-sonnet-5"], name: "Claude Code API", type: "anthropic_messages" }
    ],
    Router: {
      builtInRules: { "claude-code": { enabled: false }, codex: { enabled: false } },
      fallback: { mode: "off", models: [], retryCount: 0 },
      rules: []
    },
    profile: { enabled: false, profiles: [] },
    providerPlugins: [{ key: "llmr-local-agent-claude-code-api-claude-code-oauth", providerName: "Claude Code API" }],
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

async function route(config, options) {
  const { decision } = await new LLMRouterPlugin(config, options).routeRequest({
    body: { messages: [], model: "Provider/native" },
    headers: {},
    method: "POST",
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

test("a rule to another provider still applies, and so does one to the same provider once it is no Claude login provider", async () => {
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

test("a profile's route to the Claude login provider is off", async () => {
  const decision = await route(loginConfig((config) => {
    config.profile = { enabled: true, profiles: [{ agent: "codex", enabled: true, id: "cx", model: "", name: "cx", routing: { enabled: true, rules: [rule(loginTarget)] }, scope: "global" }] };
  }));
  assert.deepEqual(loginDiagnostics(decision).map(({ ruleId, source }) => ({ ruleId, source })), [{ ruleId: "to-target", source: "profile" }]);
  assert.match(loginDiagnostics(decision)[0].message, /^Profile "cx" route "To target" names /);
});
