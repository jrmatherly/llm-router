import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { GatewayProviderConfig, RouterRuleRewriteOperation, RouteScriptTestResult } from "@llmr/core/contracts/app.ts";
import { AddRoutingRuleDialog, RouteScriptMessage, routeScriptTestMessage, RouterFallbackControl, RoutingView } from "@llmr/ui/pages/home/components/routing.tsx";
import { ToolHubSettingsPage } from "@llmr/ui/pages/home/components/settings.tsx";
import { VirtualModelDialog } from "@llmr/ui/pages/home/components/virtual-models.tsx";
import { appCopy } from "@llmr/ui/pages/home/shared/i18n.tsx";
import { createRouteModelOptions, createRoutingRuleDraft, withoutClaudeLoginProviders } from "@llmr/ui/pages/home/shared/providers.ts";
import { createVirtualModelDraft, createVirtualModelDraftFromProfile } from "@llmr/ui/pages/home/shared/virtual-models.ts";
import { appConfigFixture, boundLogin } from "../fixtures/index.ts";

const claudeLogin = boundLogin({ api_key: "llmr-local-agent-login", models: ["claude-sonnet-5"], name: "Claude Code API" }, [{ key: "llmr-local-agent-claude-code-api-claude-code-oauth", providerName: "Claude Code API" }], "claude-code");
const providers: GatewayProviderConfig[] = [
  claudeLogin.provider,
  { models: ["first-model"], name: "Fixture" }
];
const providerPlugins = claudeLogin.plugins;
const warning = /This rule sends requests to a Claude Code API model, so LLMR keeps it off\./;

test("the Claude login provider is not offered as a routing or virtual-model target", () => {
  assert.deepEqual(createRouteModelOptions(providers, providerPlugins).map((option) => option.value), ["Fixture/first-model"]);
  assert.deepEqual(createRouteModelOptions(providers, []).map((option) => option.value), ["Claude Code API/claude-sonnet-5", "Fixture/first-model"]);
  const config = { ...appConfigFixture(), Providers: providers, providerPlugins };
  assert.equal(createVirtualModelDraft(config).fixedModel, "Fixture/first-model");
  assert.equal(createVirtualModelDraftFromProfile({ key: "fusion", name: "Fusion" } as never, config).visionModel, "Fixture/first-model");
});

test("the Fusion dialog's model pickers leave the Claude login provider out", () => {
  const config = { ...appConfigFixture(), Providers: providers, providerPlugins };
  const html = renderToStaticMarkup(
    <VirtualModelDialog canSubmit draft={createVirtualModelDraft(config)} error="" mcpServers={[]} mode="add" onChange={() => undefined} onClose={() => undefined} onSubmit={() => undefined} providerPlugins={providerPlugins} providers={providers} />
  );
  assert.match(html, /Fixture\/first-model/);
  assert.doesNotMatch(html, /Claude Code API\/claude-sonnet-5/);
});

test("the fallback picker leaves the Claude login provider out", () => {
  const picker = (plugins: unknown[]) => renderToStaticMarkup(
    <RouterFallbackControl fallback={{ mode: "model-chain", models: [], retryCount: 0 }} label="Default on failure" onChange={() => undefined} providerPlugins={plugins} providers={providers} />
  );
  assert.match(picker(providerPlugins), /Fixture\/first-model/);
  assert.doesNotMatch(picker(providerPlugins), /Claude Code API/);
  const fallback = { mode: "model-chain" as const, models: [], retryCount: 0 };
  const base = appConfigFixture();
  const view = renderToStaticMarkup(
    <RoutingView addRule={() => undefined} config={{ ...base, Providers: providers, Router: { ...base.Router, fallback }, providerPlugins }} diagnostics={[]} editRule={() => undefined} moveRule={() => undefined} providers={providers} removeRule={() => undefined} updateFallback={() => undefined} updateRule={() => undefined} />
  );
  assert.match(view, /Fixture\/first-model/);
  assert.doesNotMatch(view, /Claude Code API\/claude-sonnet-5/);
  const draft = createRoutingRuleDraft();
  const ruleDialog = renderToStaticMarkup(
    <AddRoutingRuleDialog canSubmit draft={{ ...draft, fallback }} mode="add" onChange={() => undefined} onClose={() => undefined} onSubmit={() => undefined} providerPlugins={providerPlugins} providers={providers} />
  );
  assert.match(ruleDialog, /Fixture\/first-model/);
  assert.doesNotMatch(ruleDialog, /Claude Code API\/claude-sonnet-5/);
});

test("a typed model rewrite that names the Claude login provider is warned about", () => {
  const dialog = (value: string, { key = "request.body.model", list = providers, operation = "set", plugins = providerPlugins }: { key?: string; list?: GatewayProviderConfig[]; operation?: RouterRuleRewriteOperation; plugins?: unknown[] } = {}) => {
    const draft = createRoutingRuleDraft();
    return renderToStaticMarkup(
      <AddRoutingRuleDialog canSubmit draft={{ ...draft, rewrites: [{ ...draft.rewrites[0], key, operation, value }] }} mode="add" onChange={() => undefined} onClose={() => undefined} onSubmit={() => undefined} providerPlugins={plugins} providers={list} />
    );
  };
  assert.match(dialog("Claude Code API/claude-sonnet-5"), warning);
  assert.match(dialog("claude code api,claude-sonnet-5"), warning);
  assert.match(dialog("Claude Code API /claude-sonnet-5"), warning);
  const renamed = [{ ...providers[0], name: "Work Login" }, providers[1]];
  assert.match(
    dialog("work login/claude-sonnet-5", { list: renamed, plugins: [{ ...providerPlugins[0], providerName: "Work Login" }] }),
    /This rule sends requests to a Work Login model, so LLMR keeps it off\./
  );
  assert.doesNotMatch(dialog("Claude Code API/claude-sonnet-5", { operation: "array-remove" }), warning);
  assert.doesNotMatch(dialog("Claude Code API/claude-sonnet-5", { operation: "array-append" }), warning);
  assert.doesNotMatch(dialog("Fixture/first-model"), warning);
  assert.doesNotMatch(dialog("Fixture/claude code api/x"), warning);
  assert.doesNotMatch(dialog("Claude Code API/claude-sonnet-5", { key: "request.body.metadata" }), warning);
  assert.doesNotMatch(dialog("Claude Code API/claude-sonnet-5", { operation: "delete" }), warning);
  assert.doesNotMatch(dialog("Claude Code API/claude-sonnet-5", { plugins: [] }), warning);
});

test("the ToolHub resolver model picker is fed no Claude login provider, and a saved model of one stays on show", () => {
  assert.deepEqual(withoutClaudeLoginProviders(providers, providerPlugins).map((provider) => provider.name), ["Fixture"]);
  assert.deepEqual(withoutClaudeLoginProviders(providers, []).map((provider) => provider.name), ["Claude Code API", "Fixture"]);
  const toolHub = { browserAutomation: false, enabled: true, llm: { apiKey: "llmr-local-agent-login", baseUrl: "", model: "claude-sonnet-5" }, maxTools: 10, mcpServers: [], requestTimeoutMs: 60000 };
  const page = renderToStaticMarkup(
    <ToolHubSettingsPage copy={appCopy} onChange={() => undefined} providerPlugins={providerPlugins} providers={providers} toolHub={toolHub} />
  );
  assert.match(page, /Claude Code API\/claude-sonnet-5/);
});

test("the ToolHub page hands its model picker the filtered list, so a saved login model shows its raw id, not its display name", () => {
  const toolHub = { browserAutomation: false, enabled: true, llm: { apiKey: "llmr-local-agent-login", baseUrl: "", model: "claude-sonnet-5" }, maxTools: 10, mcpServers: [], requestTimeoutMs: 60000 };
  // The closed selector shows a model's display name only when its provider is in the list it was handed.
  const named = [{ ...providers[0], modelDisplayNames: { "claude-sonnet-5": "Login Sonnet" } }, providers[1]];
  const page = renderToStaticMarkup(
    <ToolHubSettingsPage copy={appCopy} onChange={() => undefined} providerPlugins={providerPlugins} providers={named} toolHub={toolHub} />
  );
  assert.match(page, /Claude Code API\/claude-sonnet-5/);
  assert.doesNotMatch(page, /Login Sonnet/);
});

test("a script test box is amber for a match with a fallback target skipped, red for a refused result, and green for a clean match", () => {
  const note = "Script fallback names \"claude-sonnet-5\", so this fallback target is skipped.";
  const box = (result: RouteScriptTestResult) => renderToStaticMarkup(<RouteScriptMessage message={routeScriptTestMessage(result)} />);
  const skipped: RouteScriptTestResult = { diagnostics: [{ code: "claude-login-target", message: note }], durationMs: 3, matched: true, ok: false, output: { model: "Provider/spare" } };
  assert.equal(routeScriptTestMessage(skipped).tone, "warning");
  assert.equal(routeScriptTestMessage(skipped).text, `Matched · 3ms\n${note}\n{\n  "model": "Provider/spare"\n}`);
  assert.match(box(skipped), /amber/);
  assert.match(box(skipped), /whitespace-pre-wrap/, "each line of the box stays on its own line");
  assert.doesNotMatch(box(skipped), /destructive|emerald/);
  assert.equal(routeScriptTestMessage({ diagnostics: [{ code: "a", message: "First." }, { code: "b", message: "Second." }], durationMs: 3, matched: false, ok: false }).text, "First.\nSecond.");
  assert.deepEqual(routeScriptTestMessage({ diagnostics: [], durationMs: 3, matched: false, ok: true, output: null }), { text: "Not matched · 3ms\nnull", tone: "ok" });

  const refusedResult: RouteScriptTestResult = { diagnostics: [{ code: "claude-login-target", message: "This result is not applied." }], durationMs: 3, matched: false, ok: false, output: { model: "x" } };
  assert.equal(routeScriptTestMessage(refusedResult).tone, "error");
  const refused = box(refusedResult);
  assert.match(refused, />This result is not applied\.<\/pre>$/);
  assert.match(refused, /destructive/);
  assert.doesNotMatch(refused, /amber|emerald/);

  const fineResult: RouteScriptTestResult = { diagnostics: [], durationMs: 3, matched: true, ok: true, output: { model: "Provider/spare" } };
  assert.equal(routeScriptTestMessage(fineResult).tone, "ok");
  const fine = box(fineResult);
  assert.match(fine, />Matched · 3ms\n\{\n {2}&quot;model&quot;: &quot;Provider\/spare&quot;\n\}<\/pre>$/);
  assert.match(fine, /emerald/);
  assert.doesNotMatch(fine, /amber|destructive/);
});

test("the Routing page shows each diagnostic under its rule or under the default chain, whatever its code", () => {
  const base = appConfigFixture();
  const rules = ["a", "b"].map((id) => ({ condition: { left: "request.url", operator: "contains" as const, right: "/v1" }, enabled: true, id, name: id, rewrites: [], type: "condition" as const }));
  const view = renderToStaticMarkup(
    <RoutingView addRule={() => undefined} config={{ ...base, Router: { ...base.Router, rules } }} diagnostics={[
      { code: "claude-login-target", message: "Rule a is off.", ruleId: "a", source: "rule" },
      { code: "rule-model-not-configured", message: "Rule a has no such model.", ruleId: "a", source: "rule" },
      { code: "claude-login-target", message: "A default target is skipped.", source: "default" },
      { code: "claude-login-target", message: "A profile route is off.", ruleId: "a", source: "profile" },
      { code: "profile-model-not-configured", message: "An agent profile has no such model.", model: "x", source: "builtin" }
    ]} editRule={() => undefined} moveRule={() => undefined} providers={[]} removeRule={() => undefined} updateFallback={() => undefined} updateRule={() => undefined} />
  );
  const at = (text: string) => view.indexOf(text);
  assert.equal(view.match(/Rule a is off\./g)?.length, 1);
  assert.ok(at("Default on failure") < at("A default target is skipped.") && at("A default target is skipped.") < at("Router: a"), "the default chain's note sits under its control, above the rules");
  assert.ok(at("Router: a") < at("Rule a is off.") && at("Rule a is off.") < at("Rule a has no such model.") && at("Rule a has no such model.") < at("Router: b"), "both of rule a's notes sit in its row, above rule b");
  assert.doesNotMatch(view, /A profile route is off|An agent profile has no such model/);
});
