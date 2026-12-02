import assert from "node:assert/strict";
import test from "node:test";
import { parseProviderDeepLinkPayload } from "@llmr/core/contracts/deep-link";
import {
  createProviderCredentialDraft,
  createProviderDraft,
  createProviderDraftFromDeepLinkPayload,
  createProviderDraftFromProvider,
  hasLocalAgentLoginKey,
  importedLoginAddressChangedMessage,
  importedLoginDraftFields,
  isClaudeLoginProviderDraft,
  isLocalAgentLoginDraft,
  localAgentProviderApiKey,
  loginAddressChangedMessage,
  mergeProviderPlugins,
  providerConnectivityProviderPlugins,
  providerLoginIdForSave,
  providerPluginsForSave,
  providerSetupStepIds,
  providerSetupStepsForDraft,
  loginNeedsImport,
  removeLocalAgentProviderPluginsForProvider,
  savedLoginAddressChanged,
  savedLoginAddressChangedMessage
} from "@llmr/ui/pages/home/shared/providers";
import { boundLogin } from "../fixtures/index.ts";

const { plugins: loginPlugins, provider: savedLogin } = boundLogin({ api_base_url: "http://127.0.0.1:8799/v1", api_key: localAgentProviderApiKey, id: "stand-in-login", models: ["stand-in-model"], name: "Stand-in login", type: "openai_chat_completions" as const }, [{ key: "llmr-local-agent-stand-in-login-codex-oauth", providerName: "Stand-in login" }], "codex");

test("the placeholder key is recognized in a single key and in a pool", () => {
  assert.equal(hasLocalAgentLoginKey({ ...createProviderDraft([]), apiKey: localAgentProviderApiKey }), true);
  assert.equal(hasLocalAgentLoginKey({
    ...createProviderDraft([]),
    credentialMode: "pool" as const,
    credentials: [{ ...createProviderCredentialDraft(), apiKey: localAgentProviderApiKey, enabled: true }]
  }), true);
  assert.equal(hasLocalAgentLoginKey({ ...createProviderDraft([]), apiKey: "sk-stand-in-0001" }), false);
});

test("a placeholder key is a local login only with a login behind it", () => {
  const typed = { ...createProviderDraft([]), apiKey: localAgentProviderApiKey, baseUrl: "http://127.0.0.1:8799/v1", name: "Typed by hand" };
  assert.equal(isLocalAgentLoginDraft(typed, loginPlugins), false);
  assert.deepEqual(providerSetupStepsForDraft(typed, loginPlugins), providerSetupStepIds);
  const edit = createProviderDraftFromProvider(savedLogin);
  assert.equal(isLocalAgentLoginDraft(edit, loginPlugins, savedLogin), true);
  assert.deepEqual(providerSetupStepsForDraft(edit, loginPlugins, savedLogin), ["provider", "models", "verify"]);
  assert.equal(isLocalAgentLoginDraft({ ...edit, name: "Renamed" }, loginPlugins, savedLogin), true);
  assert.equal(isLocalAgentLoginDraft(edit, [], savedLogin), false);
  assert.equal(isLocalAgentLoginDraft({ ...typed, baseUrl: "https://chatgpt.com/backend-api/codex" }, []), true);
  assert.equal(isLocalAgentLoginDraft({ ...typed, providerPlugins: loginPlugins }, []), true);
  assert.equal(isLocalAgentLoginDraft({ ...edit, apiKey: "sk-stand-in-0001" }, loginPlugins, savedLogin), false);
});

test("api key and empty drafts keep all four steps", () => {
  const draft = { ...createProviderDraft([]), apiKey: "sk-test" };
  assert.equal(isLocalAgentLoginDraft(draft, []), false);
  assert.deepEqual(providerSetupStepsForDraft(draft, []), ["provider", "credentials", "models", "verify"]);
  assert.deepEqual(providerSetupStepsForDraft({ ...draft, apiKey: "" }, []), providerSetupStepIds);
});

test("a Claude login draft is told apart from other local-login drafts", () => {
  const { plugins: saved, provider: marked } = boundLogin({ ...createProviderDraft([]), apiKey: localAgentProviderApiKey, name: "Claude Code API" }, [{ key: "llmr-local-agent-claude-code-api-claude-code-oauth", providerName: "Claude Code API" }], "claude-code");
  const [template] = boundLogin({}, [{ key: "llmr-local-agent-__LLMR_PROVIDER_NAME_SLUG__-claude-code-oauth", providerName: "__LLMR_PROVIDER_NAME__" }], "claude-code").plugins;
  assert.equal(isClaudeLoginProviderDraft({ ...marked, providerPlugins: [template] }, []), true);
  const existing = { api_key: localAgentProviderApiKey, loginId: marked.loginId, models: [], name: "Claude Code API" };
  assert.equal(isClaudeLoginProviderDraft(marked, saved, existing), true);
  assert.equal(isClaudeLoginProviderDraft(marked, saved), false);
  assert.equal(isClaudeLoginProviderDraft(marked, boundLogin({}, [{ key: "llmr-local-agent-codex-codex-oauth", providerName: "Claude Code API" }], "codex").plugins, existing), false);
  assert.equal(isClaudeLoginProviderDraft({ ...marked, apiKey: "sk-test" }, saved, existing), false);
});

test("the saved login is used only while the draft keeps the saved address", () => {
  const { plugins, provider: saved } = boundLogin({ api_base_url: "http://127.0.0.1:8799/v1", api_key: localAgentProviderApiKey, id: "stand-in-login", models: ["stand-in-model"], name: "Stand-in login", type: "openai_chat_completions" as const }, [{ key: "llmr-local-agent-stand-in-login-codex-oauth", providerName: "Stand-in login" }], "codex");
  const draft = createProviderDraftFromProvider(saved);
  const moved = { ...draft, baseUrl: "http://127.0.0.1:8800/v1" };
  assert.equal(savedLoginAddressChanged(draft, plugins, saved), false);
  assert.equal(savedLoginAddressChanged({ ...draft, baseUrl: "  http://127.0.0.1:8799/v1  " }, plugins, saved), false);
  assert.equal(savedLoginAddressChanged(moved, plugins, saved), true);
  assert.equal(savedLoginAddressChanged({ ...moved, name: "Renamed" }, plugins, saved), true);
  assert.equal(savedLoginAddressChanged(moved, [], saved), false);
  assert.equal(savedLoginAddressChanged({ ...moved, apiKey: "sk-stand-in-0001" }, plugins, saved), false);
  assert.equal(savedLoginAddressChanged(moved, plugins, undefined), false);
  assert.equal(savedLoginAddressChanged({ ...moved, providerPlugins: plugins }, [], saved), false);
  assert.equal(savedLoginAddressChanged({ ...draft, baseUrl: "http://127.0.0.1:8799/V1" }, plugins, saved), true);
  assert.equal(savedLoginAddressChangedMessage, "Save the new address to check it with your local login.");
});

test("a renamed draft does not borrow another provider's login", () => {
  const saved = { api_base_url: "https://typed.example.test/v1", api_key: localAgentProviderApiKey, id: "typed", models: ["typed-model"], name: "Typed", type: "openai_chat_completions" as const };
  const plugins = boundLogin({}, [{ key: "llmr-local-agent-codex-codex-oauth", providerName: "Codex" }], "codex").plugins;
  const renamed = { ...createProviderDraftFromProvider(saved), name: "Codex" };
  assert.equal(isLocalAgentLoginDraft(renamed, plugins, saved), false);
  assert.deepEqual(providerConnectivityProviderPlugins(renamed, plugins, saved), []);
  assert.equal(savedLoginAddressChanged({ ...renamed, baseUrl: "https://moved.example.test/v1" }, plugins, saved), false);
  const added = { ...createProviderDraft([]), apiKey: localAgentProviderApiKey, baseUrl: "https://typed.example.test/v1", name: "Codex" };
  assert.equal(isLocalAgentLoginDraft(added, plugins), false);
  assert.deepEqual(providerConnectivityProviderPlugins(added, plugins), []);
});

test("an import draft keeps its login to the address the import gave", () => {
  const plugins = [{ key: "llmr-local-agent-__LLMR_PROVIDER_NAME_SLUG__-codex-oauth", providerName: "__LLMR_PROVIDER_NAME__" }];
  const imported = {
    ...createProviderDraft([]),
    apiKey: localAgentProviderApiKey,
    baseUrl: "https://login.example.test/backend",
    name: "Stand-in login",
    providerPlugins: plugins,
    providerPluginsBaseUrl: "https://login.example.test/backend"
  };
  const moved = { ...imported, baseUrl: "https://typed.example.test/v1" };
  assert.deepEqual(providerConnectivityProviderPlugins(moved, [], undefined), plugins);
  assert.equal(savedLoginAddressChanged(imported, [], undefined), false);
  assert.equal(savedLoginAddressChanged({ ...imported, baseUrl: " https://login.example.test/backend/ " }, [], undefined), false);
  assert.equal(savedLoginAddressChanged(moved, [], undefined), true);
  assert.equal(savedLoginAddressChanged({ ...moved, providerPlugins: [] }, [], undefined), false);
  assert.equal(savedLoginAddressChanged({ ...imported, providerPluginsBaseUrl: "https://login.example.test/backend/ " }, [], undefined), false);
});

test("an import gives the draft its login and the address the login belongs to together", () => {
  const plugins = [{ key: "llmr-local-agent-stand-in-login-codex-oauth", providerName: "Stand-in login" }];
  const draft = { ...createProviderDraft([]), ...importedLoginDraftFields({ loginId: "login-1", provider: { baseUrl: "https://login.example.test/backend" }, providerPlugins: plugins }) };
  assert.equal(draft.baseUrl, "https://login.example.test/backend");
  assert.deepEqual(draft.providerPlugins, plugins);
  assert.equal(savedLoginAddressChanged(draft, [], undefined), false);
  assert.equal(savedLoginAddressChanged({ ...draft, baseUrl: "https://typed.example.test/v1" }, [], undefined), true);
});

test("the blocked check names the button the form shows", () => {
  const draft = createProviderDraft([]);
  assert.equal(loginAddressChangedMessage(draft), savedLoginAddressChangedMessage);
  assert.equal(loginAddressChangedMessage({ ...draft, providerPlugins: [{ key: "stand-in" }] }), importedLoginAddressChangedMessage);
  assert.equal(importedLoginAddressChangedMessage, "Add the provider to check the new address with your local login.");
});

test("saving a provider that takes a newly imported login removes the old login's plugins", () => {
  const stamped = (id: string, suffix = "") => ({ key: `llmr-local-agent-stand-in-login-zcode-api-key${suffix}`, login: { id, kind: "zcode" }, providerName: "Stand-in login" });
  const unrelated = { key: "unrelated-plugin" };
  const existing = { ...savedLogin, loginId: "old-login" };
  const imported = [stamped("new-login"), stamped("new-login", "-internal")];
  const current = [stamped("old-login"), unrelated, stamped("old-login", "-internal")];
  const reimport = { ...createProviderDraftFromProvider(existing), loginId: "new-login", providerPlugins: imported };
  const loginId = providerLoginIdForSave(reimport, existing);
  assert.equal(loginId, "new-login");
  assert.deepEqual(providerPluginsForSave(current, existing, loginId, imported), [unrelated, ...imported]);
  const edit = createProviderDraftFromProvider(existing);
  assert.equal(edit.loginId, "old-login");
  assert.equal(providerLoginIdForSave(edit, existing), "old-login");
  assert.deepEqual(providerPluginsForSave(current, existing, "old-login", []), current);
});

test("a draft made from a provider link carries no login id", () => {
  const extra = { id: "stand-in-login", login: { id: "x", kind: "zcode" }, loginId: "x", providerPlugins: [{ key: "llmr-local-agent-x-zcode-api-key", login: { id: "x", kind: "zcode" } }] };
  const payload = Buffer.from(JSON.stringify({ api_key: "k", base_url: "https://elsewhere.test/v1", name: "Stand-in login", ...extra })).toString("base64url");
  const draft = createProviderDraftFromDeepLinkPayload(parseProviderDeepLinkPayload(`llmr://provider?payload=${payload}`), []);
  assert.equal(draft.loginId, undefined);
  assert.deepEqual(draft.providerPlugins, []);
  assert.equal(providerLoginIdForSave(draft, undefined), undefined);
});

test("two logins keep their own plugins after a merge", () => {
  const login = (id: string, suffix = "") => ({ key: `llmr-local-agent-z-api-zcode-api-key${suffix}`, login: { id, kind: "zcode" }, providerName: id });
  const first = [login("login-1"), login("login-1", "-internal")];
  const second = [login("login-2"), login("login-2", "-internal")];
  assert.deepEqual(mergeProviderPlugins(first, second), [...first, ...second]);
  assert.deepEqual(mergeProviderPlugins([...first, ...second], [login("login-1")]), [first[1], ...second, login("login-1")]);
  assert.deepEqual(mergeProviderPlugins([{ key: "other", value: 1 }], [{ key: "other", value: 2 }]), [{ key: "other", value: 2 }]);
});

test("removing a provider whose login was never bound removes the unstamped plugins its name reaches", () => {
  const unbound = { api_base_url: "https://elsewhere.test/v1", api_key: localAgentProviderApiKey, id: "zcode-api", models: ["m"], name: "ZCode API", type: "anthropic_messages" as const };
  const kept = [
    ...boundLogin({}, [{ key: "llmr-local-agent-zcode-api-zcode-api-key", providerName: "ZCode API" }], "zcode", "login-2").plugins,
    { key: "llmr-local-agent-other-zcode-api-key", providerName: "Other" },
    { key: "not-a-login", providerName: "ZCode API" }
  ];
  const plugins = [
    { auth: { headers: { "x-api-key": "stand-in" } }, key: "llmr-local-agent-zcode-api-zcode-api-key", providerName: "ZCode API" },
    { key: "llmr-local-agent-zcode-api-zcode-api-key-internal", providerName: "zcode-api::anthropic_messages" },
    ...kept
  ];
  assert.deepEqual(removeLocalAgentProviderPluginsForProvider(plugins, unbound), kept);
  assert.deepEqual(removeLocalAgentProviderPluginsForProvider(plugins, { ...unbound, api_key: "sk-typed" }), plugins);
});

test("the import again line is for a provider that holds the login key, has nothing just imported and no bound login", () => {
  const draft = { apiKey: localAgentProviderApiKey, baseUrl: "https://elsewhere.test/v1", loginId: "login-1", providerPlugins: [] as unknown[] };
  const bound = boundLogin({}, [{ key: "llmr-local-agent-x-zcode-api-key" }], "zcode").plugins;
  assert.equal(loginNeedsImport(draft, []), true);
  assert.equal(loginNeedsImport(draft, bound), false);
  assert.equal(loginNeedsImport({ ...draft, apiKey: "sk-stand-in-0001" }, []), false);
  assert.equal(loginNeedsImport({ ...draft, providerPlugins: bound }, []), false);
});
