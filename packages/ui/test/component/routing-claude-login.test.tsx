import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { GatewayProviderConfig, RouterRuleRewriteOperation } from "@llmr/core/contracts/app.ts";
import { AddRoutingRuleDialog, RouterFallbackControl, RoutingView } from "@llmr/ui/pages/home/components/routing.tsx";
import { ToolHubSettingsPage } from "@llmr/ui/pages/home/components/settings.tsx";
import { VirtualModelDialog } from "@llmr/ui/pages/home/components/virtual-models.tsx";
import { appCopy } from "@llmr/ui/pages/home/shared/i18n.tsx";
import { createRouteModelOptions, createRoutingRuleDraft, withoutClaudeLoginProviders } from "@llmr/ui/pages/home/shared/providers.ts";
import { createVirtualModelDraft, createVirtualModelDraftFromProfile } from "@llmr/ui/pages/home/shared/virtual-models.ts";
import { appConfigFixture } from "../fixtures/index.ts";

const providers: GatewayProviderConfig[] = [
  { api_key: "llmr-local-agent-login", models: ["claude-sonnet-5"], name: "Claude Code API" },
  { models: ["first-model"], name: "Fixture" }
];
const providerPlugins = [{ key: "llmr-local-agent-claude-code-api-claude-code-oauth", providerName: "Claude Code API" }];
const warning = /This rule sends requests to a Claude Code API model, and each one is refused\./;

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
    <RoutingView addRule={() => undefined} config={{ ...base, Providers: providers, Router: { ...base.Router, fallback }, providerPlugins }} editRule={() => undefined} moveRule={() => undefined} providers={providers} removeRule={() => undefined} updateFallback={() => undefined} updateRule={() => undefined} />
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
    /This rule sends requests to a Work Login model, and each one is refused\./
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
