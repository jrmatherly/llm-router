# Pass-Through Follow-Ups Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Delivery, 2026-11-25.** [`2026-11-25-delivery-order.md`](2026-11-25-delivery-order.md) groups this plan's unbuilt tasks into batches with other plans' tasks and sets the order. It overrides this plan's lines on branches, on one PR per task, and on waiting for a VM check: the owner's VM pass comes once, at the end.

**Goal:** A person who turns on "Sign in with my Claude login" gets a form, a provider dialog, model pickers, a saved config and an upgrade note that all say what PR 146 does, before that change is released.

**Architecture:** Three PRs. PR 1 is one branch with six tasks and one commit each. Task 1 is core. The owner answered question 1 with (a) on 2026-11-24, so it is built. Tasks 2, 3 and 5 are UI. Task 4 is core. Task 6 is docs. PR 2 is Task 7 alone and changes how a Claude Code settings backup is written. PR 3 is one branch with Tasks 8, 9 and 10 and one commit each. It was added on 2026-11-24, after the release of 9.0.0 and a pass on a disposable VM, and it is UI and docs only. Core's probe result, the contract types and the request path are not touched.

**Tech Stack:** TypeScript, React, `node:test` with `node:assert/strict`, `renderToStaticMarkup`, Playwright for the `tests/e2e/` specs.

**Spec:** [`docs/superpowers/research/completed/2026-11-23-pass-through-follow-ups.md`](../../research/completed/2026-11-23-pass-through-follow-ups.md). Finding ids F-1 to F-18 and decision ids FU-1 to FU-13 come from it. Read its Decisions table and the finding a task names before you start the task. The design those findings sit on is [`docs/superpowers/specs/completed/2026-11-22-claude-code-login-pass-through.md`](../../specs/completed/2026-11-22-claude-code-login-pass-through.md).

**Evidence status.** Written from reading at `main` `e789f962`, then audited, reviewed twice at `61bf9eae` (a builder dry-run and a design review), revised, and audited a second time. The record's "How this was checked" defines the labels. The **ran** labels mark runs on today's code or against a stand-in for code that does not exist yet. Every result that a "watch it fail" step expects was seen in one of those runs, unless the step says it is inferred. Everything else is read or inferred and says so. No fix here was built. PR 3 was written later, at `013ebc2e`, and its own evidence paragraph says how.

## Decisions this plan rests on

- **PT-1 to PT-11.** From the pass-through spec. PT-1 to PT-8 are the owner's and settled. Nothing here contradicts one. PT-2 (the mode is chosen per profile, nothing switches it on, and Claude Code shows its own model list), PT-5 (no body rewrite) and PT-11 (a bare model id goes to the pass-through provider) are the ones these tasks lean on.
- **FU-1 to FU-13.** Recommended by the sessions, 2026-11-23. On 2026-11-24 the owner answered questions 1, 7 and 8 and gave the word to revise this plan and start PR 1. The session reads that as approval of the FU decisions PR 1 builds. FU-7 and question 9 concern PR 2 and the release and are still his to confirm. FU-1, FU-9 and FU-11 are Task 2. FU-10 is Tasks 3 and 4. FU-5 is Task 5. FU-2, FU-6 and FU-12 are Task 6. FU-3 is Task 1, and FU-3 and FU-4 together are question 1. FU-7 is Task 7. FU-8 is the split into two PRs. FU-13 is "Release order".
- **Plan author, changeable in review.** The wording of every line of UI copy and doc text below, the names of the new helpers, and the choice to leave the provider dialog's step marker and the pane label "Models detected from this provider" as they are. Five of the new texts call the provider `Claude Code API`, the name the import gives it. Core still finds the provider after a rename, through its id, so after a rename those texts name a provider that is not in the list.
- **Plan author for PR 3, changeable in review.** Four choices. Task 9 skips the automatic probe for edit drafts only and leaves the Add flow of a hand-typed placeholder as it is. Task 9 also changes two sentences of the dialog, which the question did not ask for, because they would be untrue with no probe result. Task 10 blocks Refresh and Check with a message and does not run them without the login. Task 8 gives an App-only profile the hint "The App entry uses the toggle below." and adds a link sentence to the System default hint for Claude Code only. The wording of every new text is the plan author's.

## Global Constraints

- There are no outside users. No compatibility path and no migration code. The owner answered question 1 with (a): Task 1 is built.
- Never weigh upstream parity.
- LLM Router never writes `~/.claude.json`.
- **The real app never runs on the owner's Mac.** No step here runs `npm run dev:electron`, `llmr` or `claude`. A check that needs a running UI goes through the end-to-end harness, which starts the web UI in a temporary home (`startCliWebServer`, `tests/e2e/cli-web-runtime.ts`). A check that needs the real apps is a Gate B row on the throwaway VM.
- Double quotes, semicolons, two-space indent. Object keys and type members alphabetized where the surrounding file does it. `type` aliases. No comments except a non-obvious why.
- Tests are `node:test` with `node:assert/strict`, named by behaviour. Core tests are `*.test.mjs`. UI tests are `*.test.ts` or `*.test.tsx`, rendered with `renderToStaticMarkup`.
- One test file: `node build/test.mjs <pkg> && node --test .test-dist/<pkg>/test/<unit|integration|component>/<path>.test.js`. Never pass `--scope`.
- One end-to-end spec: `npm run build:assets && npx playwright test tests/e2e/<file>`, after `npm run test:e2e:install` once per install. The build can rewrite generated files, so finish with `git checkout -- packages/core/models.json packages/ui/src/generated`.
- The wire tests skip unless `LLMR_TEST_GATEWAY_ENTRY="$PWD/node_modules/@the-next-ai/ai-gateway/bin/next-ai-gateway.js"` is set. Every `npm run test:core` in this plan starts with it.
- **Every commit leaves `npm run typecheck`, `npm run lint`, `npm run test:architecture` and the suites its task touches green.** `tsc` reports unused locals and parameters, so a task that removes the last use of an import removes the import.
- Read a file with Read before you change it, so its path-scoped rule under `.claude/rules/` loads. `ui.md` applies to Tasks 2, 3, 5, 8, 9 and 10.
- `node build/test.mjs <pkg>` bundles every test file of the package in one esbuild run. An import of a name that is not exported fails that build, and no test of the package runs (ran (audit), ran (review)). So a new export is added as a stub before the test that imports it is run, and each test step names what joins the test file's existing import line.
- No test, script or doc names a real provider host as a target or holds a real key or login. Test values are made-up strings such as `Bearer sk-ant-oat01-FAKE` and `llmr-rotated-key-0002`.
- Neither a key nor a login may appear in a log line, an error message or a test's failure output. A test that could print one on failure asserts a boolean or a count.
- UI text is English only and calls the product LLMR, as the surrounding UI does.
- Merging and any release need the owner's word.
- The repository is public. Describe a change by what the code does.

## Review Focus

Each line is a condition no single task's own test covers alone. The test that pins it is named at the end.

1. A plugin entry that is not one of the two Claude entries keeps its `auth` block through a load, a save and a reload. Task 1, Step 1.
2. A Claude-login profile with an allowed model list and no default model still cannot be saved. Task 2, Step 1, the first test's last assertion.
3. A bare model id, which goes to the subscription, gets no "goes to another provider" line. Task 2, Step 1, the notice test.
4. The UI and core name the same provider as the pass-through one, whatever key it holds. Task 2, Step 1, the parity test.
5. A Claude Code profile in Claude login mode still sees the pass-through provider's models, and a provider with the placeholder key and no Claude plugin entry is not hidden from anyone. Task 3, Step 1, the first test, and Task 4, Step 1, the third assertion.
6. A Codex local-login provider keeps its heading, its connection check and its model refresh. Task 5, Step 1, the control test.
7. A backup of a Claude-login settings file keeps the user's own custom header lines. Task 7, Step 2, the custom-headers test.
8. An add draft keeps its automatic probe, whether it came from an import or was typed by hand. No test pins it. Task 9's condition names `providerEditIndex`, and Task 9, Step 4 says to read it.
9. A saved provider with a key of its own is still probed when its edit dialog opens. Task 9, Step 1, the control.
10. A provider being added is never blocked on Refresh or Check. Task 10, Step 1, the seventh and eighth assertions.

## Findings this plan closes

| Finding | Task |
|---|---|
| F-2 | 1 |
| F-1, F-12 (kept), F-13, F-15, F-16 | 2, and 6 for the docs |
| F-17 | 2, Step 8 |
| F-14 | 3 for the form and the card, 4 for core. Task 3, Step 7 refuses the save for a profile with no provider it can use |
| F-3, F-11, F-9 for the pass-through provider | 5 |
| F-4, F-18 | 6 |
| F-5 | 6 for the sentence, 7 for the change |
| F-7 | Not closed. Probe P8 and Gate B check G3 observe it. A failure is a new finding with no task here |
| F-8, a linked `settings.json` | 8, as text in the form and the docs. Question 4 |
| F-9 for other local-login providers | 9 for the automatic probe in the edit dialog, 10 for the saved login on Refresh and Check. Question 5 |
| VP-1 of the VM pass of 2026-11-24, the scope hint on an App-only profile | 8 |
| F-6, F-10 | None. See "Not in this plan" and "Open with the owner" |

## Conflicts with other plans

`docs/superpowers/plans/completed/2026-11-22-backlog-restore.md` is a draft with unchecked audit Blockers. Nothing here relies on it, and this plan edits none of it.

- **Its Task 3** changes what `isManagedClaudeCodeSettingsContent` calls managed, which Task 7, Step 1 here depends on. Whichever merges second, its builder runs Task 7, Step 1 and Step 5 again on the merged code and reports any result that changed before adjusting a test.
- **Its Tasks 4 and 6** edit `backup-files.ts` and the type `RestoreManagedContentMatchers` beside the edits of Task 7 here. The edits do not overlap. The second builder keeps both and rebases.
- **Its Tasks 6 to 8** give OpenCode, Kilo, Pi and ZCode stripped backups. If the owner extends Task 7 here to those agents (question 3), one of the two is dropped.

## Not in this plan

- **F-6, the empty `env` after a restore.** The backlog restore plan's Task 3 owns it.
- **F-10, the account connector of a provider saved by an earlier version.** FU-4. The owner answered question 1 with (a), which leaves the connector as it is.
- **F-9 in the Add flow.** A provider added by hand with the placeholder typed as its key is still probed with it, and is still shown as an imported login. Tasks 9 and 10 cover the edit dialog. Question 5.
- **A neutral probe state in the contract types.** Weighed under F-3 and not chosen.
- **The Routing page.** It still offers the pass-through provider as a rule target and as a fallback (`routing.tsx:74-79`, `:690-695`, read (review)). A rule that sends another caller there gets the "no login" refusal. The spec defers a warning, and the README note of Task 6 says what happens. It is a known limit of this release.
- **A bare saved model on the profile card.** The card shows a bare id as `<first provider that lists it>/<id>` (`shared/profiles.ts:124-126`, read), and core sends a bare id from a Claude-login profile to the subscription. The picker saves `Provider/model`, so a bare id is rare.
- **Showing apply messages in the UI.** No screen shows an apply message that comes with `ok: true` (F-15). Task 2 puts the one message that matters here into the form and onto the card.
- **The version number.** Question 2.

---

## PR 1: findings F-1 to F-4 and F-13 to F-18

Branch `fix/pass-through-follow-ups` from `main`.

### Task 1: Drop the stored `auth` block when the config is loaded (F-2, FU-3)

**Answered, 2026-11-24: (a).** The task is built. It is core only and no other task needs code from it, so its place on the branch does not matter.


After an upgrade, the first save writes the config without the `auth` block that an earlier version stored in the two Claude plugin entries. A config that never held the block loads as before.

**Files:**
- Modify: `packages/core/src/providers/oauth-plugin.ts`
- Modify: `packages/core/src/gateway/core-runtime/config-compiler.ts` (`:22`, `:705-713`)
- Modify: `packages/core/src/config/config.ts` (`pickConfig`, `:833-834`)
- Test: `packages/core/test/unit/config/claude-login-stored-auth.test.mjs` (new)

**Interfaces:**
- Produces, in `oauth-plugin.ts`: `export function withoutClaudeCodeStoredLogin(providerPlugins: unknown[]): unknown[]`. It is the private function of the same name in `config-compiler.ts`, moved with its body and its comment unchanged.
- `config-compiler.ts` keeps both of its calls (`:67`, `:203`). Its import at `:22` changes with the move. `isLocalClaudeCodeOauthProviderPlugin` is used there only inside the moved function, so that import is replaced by one of `withoutClaudeCodeStoredLogin`.

- [ ] **Step 1: Write the failing test.** Isolate the data folders the way `packages/core/test/unit/config/profile-claude-app-takeover.test.mjs` does, with a root named `claude-login-stored-auth-${process.pid}`. Import `loadAppConfig` and `saveAppConfig` from `@llmr/core/config/config.ts`, `createDefaultAppConfig` from `@llmr/core/config/default-config.ts`, and `loadPersistedAppConfig` and `replacePersistedAppConfig` from `@llmr/core/config/config-repository.ts`.

```js
test("a config saved by an earlier version loses the stored auth block on load and on the next save", async () => {
  const auth = { headers: { authorization: "Bearer sk-ant-oat01-FAKE" }, strict: true };
  await replacePersistedAppConfig({
    ...createDefaultAppConfig(),
    providerPlugins: [
      { auth, key: "llmr-local-agent-claude-code-api-claude-code-oauth", providerName: "Claude Code API" },
      { auth, key: "llmr-local-agent-claude-code-api-claude-code-oauth-internal", providerName: "claude-code-api::anthropic_messages" },
      { auth: { headers: { "x-other": "kept" } }, key: "other-plugin", providerName: "Other" }
    ]
  });
  const loaded = await loadAppConfig();
  assert.deepEqual(loaded.providerPlugins.map((plugin) => "auth" in plugin), [false, false, true]);
  assert.equal(loaded.providerPlugins[2].auth.headers["x-other"], "kept");
  await saveAppConfig(loaded);
  assert.equal(JSON.stringify(await loadPersistedAppConfig()).includes("sk-ant-oat01-FAKE"), false);
  const reloaded = await loadAppConfig();
  assert.equal(reloaded.providerPlugins[2].auth.headers["x-other"], "kept");
});
```

- [ ] **Step 2: Run it and watch it fail.** `node build/test.mjs core && node --test .test-dist/core/test/unit/config/claude-login-stored-auth.test.js`. Expected: FAIL at the first assertion, with `[true, true, true]`. The save and reload assertions sit after it and were not reached on today's code.
- [ ] **Step 3: Move the function and call it in `pickConfig`.** At `config.ts:833-834`, assign `withoutClaudeCodeStoredLogin(...)` of the array to `config.providerPlugins`.
- [ ] **Step 4: Run it.** Expected: PASS. Removing the call in `pickConfig` fails the first assertion. Dropping `auth` from every entry at load fails the first and the second.
- [ ] **Step 5: Run the gates.** `npm run typecheck`, `npm run lint`, `npm run test:architecture`, `LLMR_TEST_GATEWAY_ENTRY="$PWD/node_modules/@the-next-ai/ai-gateway/bin/next-ai-gateway.js" npm run test:core`.
- [ ] **Step 6: Commit.** `fix(config): drop the auth block an earlier version stored in the Claude plugin entries`

### Task 2: The profile form and card say what Claude login mode does (F-1, F-13, F-15, F-16, FU-1, FU-9, FU-11)

It is the defect a person meets first.

With the toggle on, a Claude Code profile can be saved with no default model, and the field reads "Keep Claude Code default". Each of the five model fields shows one line when its model belongs to another provider. Under the toggle the form says when no pass-through provider is on and when the profile starts signed out. The profile card marks the mode. Switching the toggle on changes only the env row, as today, so a saved default stays. Onboarding gets all of it through the shared form.

**Evidence.** Core accepts an empty default model. A system-default profile then writes no `ANTHROPIC_MODEL` key, and a shared-home profile writes `"ANTHROPIC_MODEL": ""` (ran (review)). What Claude Code does with the empty value is probe P8. Today the card of a Claude-login profile reads `Model: Keep Claude Code default` and `Environment variables: 1`, with no mark of the mode (ran (review round)). No screen shows the apply message about a missing provider (F-15, read).

**Files:**
- Modify: `packages/ui/src/pages/home/shared/providers.ts`
- Modify: `packages/ui/src/pages/home/shared/profiles.ts` (`isProfileDraftSubmittable` `:672-674`, `profileSummaryItems` `:1277-1356`)
- Modify: `packages/ui/src/pages/home/components/profiles.tsx` (`AddProfileForm` `:722-742`, the toggle `:897-905`, the fields `:908-953`, `profileDraftValidation` `:1859-1861`, `AddProfileDialog` `:2247-2298`)
- Modify: `packages/ui/src/pages/home/App.tsx` (the `profileAdd` and `profileEdit` objects, `:3414-3450`)
- Modify: `packages/ui/src/pages/home/components/onboarding.tsx` (`:295-304`)
- Test: `packages/ui/test/component/profiles.test.tsx`
- Test: `tests/e2e/claude-login-profile.spec.ts` (new, Task 3 adds to it)

**Interfaces:**
- Produces, in `shared/providers.ts`: `export function isClaudeLoginProvider(provider: GatewayProviderConfig, providerPlugins: unknown[] | undefined): boolean`. It applies core's rule (`claudeLoginProviders`, `gateway/features/claude-login-pass-through.ts:82-89`) and reads no key. It is true when `isGatewayProviderEnabled(provider)` holds and some entry of `providerPlugins` passes `isLocalClaudeCodeOauthProviderPlugin` and names the provider. An entry names the provider when its `providerName`, in lower case and with a trailing `::<protocol>` removed by core's pattern `/::[a-z_]+$/`, equals `provider.name` in lower case or the provider's id. The id is `providerNameSlug(provider.id)`, with `provider-` put before it when it is `openai`, `anthropic`, `claude`, `gemini` or `google`, as core's `providerRuntimeId` does (`routing/model-registry.ts:194-202`). A provider with no `id` has no id to compare.
- Why the UI has its own copy of the rule. Core's module cannot go into the UI bundle, because its imports reach `node:module` and `node:crypto` (read). One difference is kept. For a provider with no `id`, core compares with an id that holds a hash, which the UI cannot compute. A provider saved through the dialog always gets an `id` (`App.tsx:1864`, read), so no saved entry names a hashed id. The parity test of Step 1 pins the rest.
- Produces, in `shared/profiles.ts`: `export type ClaudeLoginModelField = "fableModel" | "haikuModel" | "model" | "opusModel" | "sonnetModel"` and `export function claudeLoginModelNotice(draft: Pick<AddProfileDraft, "agent" | "envRows" | ClaudeLoginModelField>, field: ClaudeLoginModelField, providers: GatewayProviderConfig[], providerPlugins: unknown[] = [], virtualModelProfiles: VirtualModelProfileConfig[] = []): string | undefined`. It returns a string only when the agent is `claude-code`, `claudeLoginEnabled(draft.envRows)` is true, and `parseProfileModelValue(draft[field], providers, virtualModelProfiles).provider` is a non-empty name that is not the name of a provider for which `isClaudeLoginProvider` is true. For `model` the string is `New sessions start on this model, which goes to <provider>, not to your Claude subscription.` For the other four it is `Claude Code's <Fable|Opus|Sonnet|Haiku> choice goes to <provider>, not to your Claude subscription.` The first wording follows Claude Code's own doc, which says `ANTHROPIC_MODEL` wins over a saved `/model` pick on every launch (F-1).
- Changes: `isProfileDraftSubmittable` returns `claudeLoginEnabled(draft.envRows) || Boolean(draft.model.trim())` for `claude-code`. The allowed-list check above it (`:669-671`) is not moved (F-12).
- Changes: `profileDraftValidation` sets `defaultModel` only when the toggle is off.
- Changes: `AddProfileForm` and `AddProfileDialog` each gain the optional prop `providerPlugins?: unknown[]`. `App.tsx` passes `draftConfig.providerPlugins` in both objects and `onboarding.tsx` passes `config.providerPlugins`.
- Changes, in the form: with the toggle on, the Default model `Field` takes `requirement="optional"` with `optionalFieldLabel`, and its `ModelSelector` takes `placeholder="Keep Claude Code default"`. Under each of the five selectors the notice, when there is one, renders as `<p className="text-[12px] text-muted-foreground">`.
- Changes, under the toggle's help text, each as one more `<p>` of the same class, shown only while the toggle is on:
  - When no provider passes `isClaudeLoginProvider`: `No Claude Code API provider is on. Add it under Providers. Until then this profile uses your other providers.`
  - When `draft.scope !== "global"` and `draft.claudeCodeSharedHome` is false: `This profile has its own Claude home and starts signed out. Run /login once inside it, or turn on Use my ~/.claude in the terminal.` The spec's "Isolated profile homes" is the source (ran (probe) there).
- Changes: `profileSummaryItems` adds, after the `Model` item of a `claude-code` profile whose `env[CLAUDE_CODE_AUTH_MODE_ENV]` normalizes to `claude-login`, the item `{ label: "Sign-in", value: "Claude login" }`. When no provider of `config` passes `isClaudeLoginProvider(provider, config.providerPlugins)`, the value is `Claude login, no Claude Code API provider`. Both names the file needs are already imported (`shared/profiles.ts:37`).
- Not changed: the toggle's `onChange`, which passes `{ envRows }` and nothing else.
- Not changed: the toggle is hidden for the App surface (`profiles.tsx:897`). The new checks read only the env row, so an App-surface profile whose env row was set by hand under Advanced settings gets the optional default and the lines too.

- [ ] **Step 1: Write the failing tests** in `profiles.test.tsx`. Add `claudeLoginModelNotice` and the type `ClaudeLoginModelField` to the import from `@llmr/ui/pages/home/shared/profiles.ts` on line 7, and `type AppConfig` to the import from `@llmr/core/contracts/app.ts` on line 4. Add two import lines, `import { claudeLoginProviderNames } from "@llmr/core/gateway/features/claude-login-pass-through.ts";` and `import { isClaudeLoginProvider } from "@llmr/ui/pages/home/shared/providers.ts";`. The first builds in the UI test bundle (ran (second audit)). Shared values:

```ts
const loginDraft = () => {
  const draft = createProfileDraft("claude-code");
  return { ...draft, envRows: withClaudeLogin(draft.envRows, true) };
};
const loginProviders: GatewayProviderConfig[] = [
  { models: ["first-model"], name: "Fixture" },
  { api_key: "llmr-local-agent-login", models: ["claude-sonnet-5"], name: "Claude Code API" }
];
const loginPlugins = [{ key: "llmr-local-agent-claude-code-api-claude-code-oauth", providerName: "Claude Code API" }];
const loginForm = (draft: AddProfileDraft, providers = loginProviders, providerPlugins: unknown[] = loginPlugins) => renderToStaticMarkup(
  <AddProfileForm botConfigs={[]} draft={draft} error="" onChange={() => undefined} onCreateBot={() => undefined} providerPlugins={providerPlugins} providers={providers} />
);
```

  - `a Claude login profile can be saved without a default model`.

```ts
assert.equal(isProfileDraftSubmittable(createProfileDraft("claude-code")), false);
assert.equal(isProfileDraftSubmittable(loginDraft()), true);
assert.equal(isProfileDraftSubmittable({ ...loginDraft(), availableModels: ["Fixture/first-model"] }), false);
```

  - `AddProfileForm marks the default model optional while the Claude login toggle is on`. With `off = loginForm(createProfileDraft("claude-code"))`, `on = loginForm(loginDraft())` and `count = (html: string, text: RegExp) => (html.match(text) ?? []).length`:

```ts
assert.equal(count(on, />Required<\/span>/g), count(off, />Required<\/span>/g) - 1);
assert.equal(count(on, />Optional<\/span>/g), count(off, />Optional<\/span>/g) + 1);
assert.equal(count(on, /Keep Claude Code default/g), count(off, /Keep Claude Code default/g) + 1);
assert.doesNotMatch(on, /Default model is required\./);
assert.match(off, /Default model is required\./);
```

  - `a model from another provider gets one line per field while the Claude login toggle is on`.

```ts
const notice = (draft: AddProfileDraft, field: ClaudeLoginModelField = "model") => claudeLoginModelNotice(draft, field, loginProviders, loginPlugins);
const startLine = "New sessions start on this model, which goes to Fixture, not to your Claude subscription.";
const opusLine = "Claude Code's Opus choice goes to Fixture, not to your Claude subscription.";
assert.equal(notice({ ...loginDraft(), model: "Fixture/first-model" }), startLine);
assert.equal(notice({ ...loginDraft(), opusModel: "Fixture/first-model" }, "opusModel"), opusLine);
assert.equal(notice({ ...loginDraft(), haikuModel: "Fixture/first-model" }, "haikuModel"), "Claude Code's Haiku choice goes to Fixture, not to your Claude subscription.");
assert.equal(notice({ ...loginDraft(), model: "Claude Code API/claude-sonnet-5" }), undefined);
assert.equal(notice({ ...loginDraft(), model: "claude-opus-4-8" }), undefined);
assert.equal(notice(loginDraft(), "opusModel"), undefined);
assert.equal(notice({ ...createProfileDraft("claude-code"), model: "Fixture/first-model" }), undefined);
const html = loginForm({ ...loginDraft(), model: "Fixture/first-model", opusModel: "Fixture/first-model" });
assert.ok(html.includes(startLine) && html.includes("Claude Code&#x27;s Opus choice goes to Fixture"));
assert.doesNotMatch(loginForm({ ...loginDraft(), model: "Claude Code API/claude-sonnet-5" }), /not to your Claude subscription/);
```

    The last line pins that the form passes `providerPlugins` on, because without the list no provider counts as the pass-through one.
  - `the form says when Claude login mode has no provider and when the profile starts signed out`.

```ts
const missing = /No Claude Code API provider is on\./;
const signedOut = /starts signed out\. Run \/login once inside it/;
assert.match(loginForm(loginDraft(), [loginProviders[0]]), missing);
assert.match(loginForm(loginDraft(), loginProviders, []), missing);
assert.doesNotMatch(loginForm(loginDraft()), missing);
assert.doesNotMatch(loginForm(createProfileDraft("claude-code"), [loginProviders[0]]), missing);
assert.match(loginForm(loginDraft()), signedOut);
assert.doesNotMatch(loginForm({ ...loginDraft(), claudeCodeSharedHome: true }), signedOut);
assert.doesNotMatch(loginForm({ ...loginDraft(), scope: "global" }), signedOut);
assert.doesNotMatch(loginForm(createProfileDraft("claude-code")), signedOut);
```

  - `the profile card marks Claude login mode`.

```ts
const profile = { agent: "claude-code", enabled: true, env: { LLMR_CLAUDE_CODE_AUTH_MODE: "claude-login" }, id: "p", model: "", name: "p", scope: "llmr" } as ProfileConfig;
const signIn = (config: AppConfig, item = profile) => profileSummaryItems(item, config).find((entry) => entry.label === "Sign-in")?.value;
const config = { ...appConfigFixture(), Providers: loginProviders, providerPlugins: loginPlugins };
assert.equal(signIn(config), "Claude login");
assert.equal(signIn({ ...config, providerPlugins: [] }), "Claude login, no Claude Code API provider");
assert.equal(signIn(config, { ...profile, env: {} }), undefined);
```

  - `the UI and core name the same provider as the pass-through one`.

```ts
const internal = { key: "llmr-local-agent-claude-code-api-claude-code-oauth-internal", providerName: "claude-code-api::anthropic_messages" };
const claude = (extra: Partial<GatewayProviderConfig> = {}): GatewayProviderConfig => ({ ...loginProviders[1], ...extra });
const cases: Array<[GatewayProviderConfig, unknown[], boolean]> = [
  [claude({ id: "claude-code-api", type: "anthropic_messages" }), [...loginPlugins, internal], true],
  [claude({ api_key: "sk-own-key-0001" }), loginPlugins, true],
  [claude({ id: "claude-code-api", name: "My Claude", type: "anthropic_messages" }), [...loginPlugins, internal], true],
  [claude({ type: "anthropic_messages" }), [internal], false],
  [claude({ id: "claude", name: "My Claude" }), [{ ...internal, providerName: "claude::anthropic_messages" }], false],
  [claude({ enabled: false }), loginPlugins, false],
  [claude(), [], false],
  [claude(), [{ key: "llmr-local-agent-codex-codex-oauth", providerName: "Claude Code API" }], false]
];
for (const [provider, providerPlugins, expected] of cases) {
  assert.equal(isClaudeLoginProvider(provider, providerPlugins), expected);
  assert.equal(claudeLoginProviderNames({ Providers: [provider], providerPlugins }).includes(provider.name), expected);
}
```

    In order, the cases are an imported provider, one whose key is not the placeholder, a renamed one, one with no `id` and only the internal entry, one whose id is a protocol word, a disabled one, one with no entry and one with a Codex entry. Core gives the expected value in all eight, and so does a prototype of the rule in Interfaces (ran (second fix round)).

- [ ] **Step 2: Add the stubs.** In `shared/profiles.ts`, add the type and `claudeLoginModelNotice` with the signature Interfaces gives and the body `return undefined;`. In `shared/providers.ts`, add `isClaudeLoginProvider` with the body `return false;`. Prefix the parameters of both with an underscore for this step, so `tsc` does not report them.
- [ ] **Step 3: Run them and watch them fail.** `node build/test.mjs ui && node --test --test-name-pattern="Claude login profile can be saved|default model optional|one line per field|has no provider and when|card marks Claude login|name the same provider" .test-dist/ui/test/component/profiles.test.js`. Expected: the build succeeds and each test fails on an assertion. The first fails at its second assertion, because all three results are `false` today. The second fails at its first, because both renders hold 5 "Required" and 4 "Optional" labels and 4 "Keep Claude Code default" texts today. The third fails at its first, because the stub returns `undefined`. The fourth fails at its first, because the form has neither line today. The fifth fails at its first, because the card has no `Sign-in` item today. The sixth fails at its first case, because the stub returns `false` (inferred from the stub).
- [ ] **Step 4: Implement** as the Interfaces block says, and give both stubs their bodies and their parameter names.
- [ ] **Step 5: Run the tests, then `npm run test:ui`.** Expected: PASS, with `AddProfileForm marks required and optional fields` and `Claude Code profiles require a default model before submission` unchanged and green. Smallest mutations caught. Returning `Boolean(draft.model.trim())` again fails the first test, and moving the Claude-login return above the allowed-list check fails its last assertion. Using one wording for all five fields fails the notice test's second assertion. Treating every provider as the pass-through one fails its first. Showing the signed-out line for a global profile fails the fourth test's seventh assertion. A card that ignores `providerPlugins` fails the fifth test's second. Requiring the placeholder key fails the parity test's second case, and leaving out the `provider-` prefix fails its fifth (ran (second fix round), against the prototype).
- [ ] **Step 6: Add the end-to-end test of the save.** No component test reaches the save, and no step here runs the app. Create `tests/e2e/claude-login-profile.spec.ts` with the runtime setup of `tests/e2e/onboarding-chosen-agent.spec.ts` (its imports, `beforeAll`, `afterAll`, `waitForBridge` and `test.use`), its own token string, and this test.

```ts
const provider = { api_base_url: "https://api.anthropic.com", api_key: "llmr-local-agent-login", models: ["claude-sonnet-5"], name: "Claude Code API", type: "anthropic_messages" };
const other = { api_base_url: "http://127.0.0.1:9/v1", api_key: "sk-onboarding", models: ["onboarding-model"], name: "onboarding-provider", type: "openai_chat_completions" };
const plugins = [
  { key: "llmr-local-agent-claude-code-api-claude-code-oauth", providerName: "Claude Code API" },
  { key: "llmr-local-agent-claude-code-api-claude-code-oauth-internal", providerName: "claude-code-api::anthropic_messages" }
];

test("onboarding connects a Claude login profile with no default model", async ({ page }) => {
  if (!runtime) {
    throw new Error("CLI web runtime was not started.");
  }
  const url = `${runtime.baseUrl}/#llmr_web_token=${encodeURIComponent(runtime.token)}`;
  await page.goto(url);
  await waitForBridge(page);
  await page.evaluate(async (next) => {
    const config = await window.llmr!.getConfig();
    config.Providers = next.providers;
    config.providerPlugins = next.providerPlugins;
    await window.llmr!.saveConfig(config);
  }, { providerPlugins: plugins, providers: [provider, other] });
  await page.goto(url);
  await page.reload();
  await waitForBridge(page);
  await expect(page.getByRole("heading", { name: "Connect agent" })).toBeVisible();
  await page.getByLabel("Sign in with my Claude login").click();
  await page.getByRole("button", { name: "Next step" }).click();
  await expect(page.getByRole("heading", { name: "Let's start" })).toBeVisible();
  const saved = (await page.evaluate(() => window.llmr!.getConfig())).profile.profiles.find((profile) => profile.id === "default-claude-code");
  expect(saved?.model).toBe("");
  expect(saved?.env?.LLMR_CLAUDE_CODE_AUTH_MODE).toBe("claude-login");
  const settingsFile = path.join(runtime.testHome, ".claude", "settings.json");
  await expect.poll(() => existsSync(settingsFile) ? readFileSync(settingsFile, "utf8") : "").toMatch(/ANTHROPIC_CUSTOM_HEADERS/);
  const settings = JSON.parse(readFileSync(settingsFile, "utf8")) as { apiKeyHelper?: string; env: Record<string, string> };
  expect("ANTHROPIC_MODEL" in settings.env).toBe(false);
  expect("apiKeyHelper" in settings).toBe(false);
});
```

    The settings file is in the harness's temporary home. Run `npm run build:assets && npx playwright test tests/e2e/claude-login-profile.spec.ts`, then `git checkout -- packages/core/models.json packages/ui/src/generated`. Expected: PASS. On today's code the heading, the toggle label and the button match, the web bridge keeps both plugin entries through the save and the reload, the toggle switches on, and the Next step button stays disabled, so the click times out (ran (second audit)). A variant that picked a model got through the save, and the settings file held `ANTHROPIC_CUSTOM_HEADERS` and no `apiKeyHelper` (ran (second audit)). The test catches a form that shows the field as optional and a submit check that still refuses.
- [ ] **Step 7: Run the gates.** `npm run typecheck`, `npm run lint`, `npm run test:architecture`.
- [ ] **Step 8: The allowed model list.** The owner answered question 8 with (c) on 2026-11-24, with the line widened. It is part of this task's one commit. The form shows one more `<p>` under the toggle's help text, beside the two lines Interfaces puts there, while the toggle is on and `draft.availableModels.length > 0`. Its text is `This profile has an allowed model list. In Claude login mode it applies to every model Claude Code uses, including a pick from its own /model list and its background model. A request for a model that is not in the list is refused. The list is under Advanced settings.`

    The line is wider than the first draft, which named only `/model` picks. With the list `["Claude Code API/claude-sonnet-5"]`, `profileDeniedModel` refuses `claude-haiku-5-5` and `claude-opus-5-5` as well as `claude-opus-4-8`, and passes `claude-sonnet-5` (ran, 2026-11-24, a throwaway test against `profiles/model-allowlist.ts` and `gateway/request/pipeline.ts`). A profile with a list always has a default model, because the form requires one (`shared/profiles.ts:669-671`), and `profileAllowedModels` always allows it. So the session's own start is not refused. What is refused is any other model Claude Code asks for. That a normal session sends Haiku requests in the background is inferred. The `-p` probe runs sent none, and Gate B check G10 looks for them.

    The line sits under the toggle and not beside the list. The list is inside Advanced settings, and the form opens that section only in edit mode (`profiles.tsx:743`, `:1018`). An add-mode render holds no "Allowed model list" text and an edit-mode render does, and the toggle's help text is in both (ran (second audit), ran (second fix round)). A user can also close the section in either mode. Under the toggle the line shows in both modes, next to the switch that makes the list matter, and the test below can render the form in add mode.

    Test `the form warns that an allowed model list applies to every model Claude Code uses`, with `listLine = /it applies to every model Claude Code uses/`.

```ts
assert.match(loginForm({ ...loginDraft(), availableModels: ["Claude Code API/claude-sonnet-5"], model: "Claude Code API/claude-sonnet-5" }), listLine);
assert.doesNotMatch(loginForm(loginDraft()), listLine);
assert.doesNotMatch(loginForm({ ...createProfileDraft("claude-code"), availableModels: ["Fixture/first-model"], model: "Fixture/first-model" }), listLine);
```

    The first assertion fails on today's code, where the line does not exist, and the other two hold. A line shown without a list fails the second assertion, and one shown with the toggle off fails the third. Making the list not apply to subscription requests, and writing the list into Claude Code's own `availableModels` setting so its `/model` list agrees, are follow-ups this plan does not specify. Their starting points are under question 8.
- [ ] **Step 9: Commit.** `fix(ui): make the default model optional in Claude login mode and say where each model goes`

### Task 3: The profile form offers the pass-through provider only where it can work (F-14, FU-10, the UI half)

It uses `isClaudeLoginProvider` from Task 2.

Only a Claude Code profile in Claude login mode carries a login, so every other profile that names a `Claude Code API` model gets the "no login" refusal on each request. Today the profile pickers offer that model to every agent, and the card of a profile with an empty model shows it as the fallback. After this task the pickers offer it only to a Claude Code profile with the toggle on, the card's fallback skips it, and the form says why the list is empty when it is the only provider. Task 4 does the same in core.

**Evidence.** `profileModelProviderOptions` returns `Claude Code API` for any draft (ran (review round)). The card of a Codex profile with an empty model reads `Claude Code API/claude-sonnet-5`, with that provider alone (ran (review round)) and with it first of two (ran (second audit)). A stand-in for `profileModelProviders` passed the four assertions of Step 1's first test, and a Codex form still displays a saved `Claude Code API/claude-sonnet-5` when that provider is filtered out (ran (second audit)).

**Files:**
- Modify: `packages/ui/src/pages/home/shared/profiles.ts` (`defaultProfileClientModel` `:41-48`, the new helper)
- Modify: `packages/ui/src/pages/home/components/profiles.tsx` (every use of `providers` inside `AddProfileForm`, and the `models` issue of `profileDraftValidation` `:1856-1858`)
- Test: `packages/ui/test/component/profiles.test.tsx`, `tests/e2e/claude-login-profile.spec.ts`

**Interfaces:**
- Produces, in `shared/profiles.ts`: `export function profileModelProviders(draft: Pick<AddProfileDraft, "agent" | "envRows">, providers: GatewayProviderConfig[], providerPlugins: unknown[] = []): GatewayProviderConfig[]`. It returns `providers` itself when the agent is `claude-code` and `claudeLoginEnabled(draft.envRows)` is true. Otherwise it returns the providers for which `isClaudeLoginProvider` is false.
- Changes, in `AddProfileForm`: the form computes `profileModelProviders(draft, providers, providerPlugins)` once and uses that list wherever it used `providers`. That covers `profileModelProviderOptions`, every `ModelSelector`, the allowed-list selector and the profile's own route rules. A saved value that names a hidden provider still displays, because `parseProfileModelValue` reads any `name/model` value.
- Changes, in the form's `models` issue. When the filtered list has no model and the unfiltered one has, the text is, for `claude-code`, `Your only provider is Claude Code API. Turn on Sign in with my Claude login to use it, or add another provider.` For every other agent it is `Your only provider is Claude Code API. It works only in a Claude Code profile with Sign in with my Claude login on. Add another provider for this agent.` With no provider at all the text stays "Configure at least one enabled provider model before saving an agent profile."
- Changes, in the form: one `<p className="text-[12px] text-muted-foreground">` above the model fields when the profile cannot use the pass-through provider and one of `model`, `fableModel`, `opusModel`, `sonnetModel`, `haikuModel` or an entry of `availableModels` names it. Text: `This profile names a Claude Code API model. Those work only in a Claude Code profile with Sign in with my Claude login on.` This is what an upgrader sees, whose helper-mode profile kept the default an earlier version used.
- Changes: `defaultProfileClientModel(config)` skips providers for which `isClaudeLoginProvider(provider, config.providerPlugins)` is true.
- Changed by Step 7: submit. `isProfileDraftSubmittable` takes no providers (`shared/profiles.ts:652-685`), and `canSubmitProfile` reads `hasAvailableGatewayModels(draftConfig)`, which counts the pass-through provider for every agent (`App.tsx:765-767`, read). Steps 1 to 6 leave that as it is, so until Step 7 the new `models` issue is text only. Step 7 makes the save count only the providers the draft can use.

- [ ] **Step 1: Write the failing tests** in `profiles.test.tsx`. Add `profileModelProviders` to the import on line 7.
  - `the pass-through provider is offered only to a Claude Code profile in Claude login mode`.

```ts
const names = (draft: AddProfileDraft, plugins: unknown[] = loginPlugins) => profileModelProviders(draft, loginProviders, plugins).map((provider) => provider.name);
assert.deepEqual(names(loginDraft()), ["Fixture", "Claude Code API"]);
assert.deepEqual(names(createProfileDraft("claude-code")), ["Fixture"]);
assert.deepEqual(names(createProfileDraft("codex")), ["Fixture"]);
assert.deepEqual(names(createProfileDraft("codex"), []), ["Fixture", "Claude Code API"]);
```

  - `the form says so when the only provider is the pass-through one`. With `only = [loginProviders[1]]`:

```ts
const claudeOnly = /Your only provider is Claude Code API\. Turn on Sign in with my Claude login to use it, or add another provider\./;
const otherOnly = /It works only in a Claude Code profile with Sign in with my Claude login on\. Add another provider for this agent\./;
assert.match(loginForm(createProfileDraft("claude-code"), only), claudeOnly);
assert.match(loginForm(createProfileDraft("codex"), only), otherOnly);
assert.doesNotMatch(loginForm(loginDraft(), only), /Your only provider is Claude Code API/);
assert.match(loginForm(createProfileDraft("codex"), []), /Configure at least one enabled provider model/);
assert.match(loginForm({ ...createProfileDraft("claude-code"), model: "Claude Code API/claude-sonnet-5" }), /This profile names a Claude Code API model\./);
assert.doesNotMatch(loginForm({ ...loginDraft(), model: "Claude Code API/claude-sonnet-5" }), /This profile names a Claude Code API model\./);
```

  - `an empty model on another agent's card does not fall back to the pass-through provider`.

```ts
const config = { ...appConfigFixture(), Providers: [loginProviders[1], loginProviders[0]], providerPlugins: loginPlugins };
const codex = { agent: "codex", enabled: true, id: "c", model: "", name: "c", scope: "llmr" } as ProfileConfig;
assert.equal(profileSummaryItems(codex, config).find((item) => item.label === "Model")?.value, "Fixture/first-model");
```

- [ ] **Step 2: Add the stub.** `profileModelProviders` with the body `return providers;` and the other two parameters prefixed with an underscore.
- [ ] **Step 3: Run them and watch them fail.** `node build/test.mjs ui && node --test --test-name-pattern="offered only to a Claude Code profile|only provider is the pass-through|does not fall back to the pass-through" .test-dist/ui/test/component/profiles.test.js`. Expected: the first fails at its second assertion, because the stub returns both providers (inferred from the stub). The second fails at its first, because the form shows no such text today. The third fails with `Claude Code API/claude-sonnet-5`.
- [ ] **Step 4: Implement** as the Interfaces block says.
- [ ] **Step 5: Run the tests, then `npm run test:ui`.** Expected: PASS. Smallest mutations caught. Filtering for a Claude-login profile too fails the first test's first assertion. Filtering by the placeholder key alone fails its fourth. A form that still passes the unfiltered list fails the second test. Leaving `defaultProfileClientModel` as it is fails the third.
- [ ] **Step 6: Add the end-to-end test of onboarding with only the Claude import.** In `tests/e2e/claude-login-profile.spec.ts`, as a second test with its own runtime or placed first in the file, so the first test's saved profile does not hide onboarding. Save `config.Providers = [provider]` and the two plugin entries as the first test does, reload, and assert:

```ts
await expect(page.getByRole("heading", { name: "Connect agent" })).toBeVisible();
await expect(page.getByText("Your only provider is Claude Code API. Turn on Sign in with my Claude login to use it, or add another provider.")).toBeVisible();
await expect(page.getByRole("button", { name: "Next step" })).toBeDisabled();
await page.getByLabel("Sign in with my Claude login").click();
await expect(page.getByText("Your only provider is Claude Code API.", { exact: false })).toHaveCount(0);
await expect(page.getByRole("button", { name: "Next step" })).toBeEnabled();
```

    Run it as Task 2, Step 6 says, and restore the generated files. Expected: PASS. On today's code the heading matches, Next step is disabled before and after the toggle, and the test stops at the "Your only provider" text, which does not exist yet (ran (second audit)). The last assertion needs Task 2's submit change, which the order gives it.
- [ ] **Step 7: A profile with no provider it can use is not saved.** The owner answered question 7 on 2026-11-24: (a) for a new Claude Code profile, which Steps 1 to 6 build, and (b) for a profile of another agent, which is this step. The form already refuses a save when there is no provider at all. This step applies the same rule to the providers the draft can use.

    - Produces, in `shared/profiles.ts`: `export function profileHasUsableModels(draft: Pick<AddProfileDraft, "agent" | "envRows">, config: Pick<AppConfig, "Providers" | "providerPlugins" | "virtualModelProfiles">): boolean`. It returns `hasAvailableGatewayModels({ ...config, Providers: profileModelProviders(draft, config.Providers, config.providerPlugins ?? []) })`.
    - Changes, in `App.tsx`: `profileRouteTargetReady` is replaced by two values, `profileHasUsableModels(profileDraft, draftConfig)` for `canSubmitProfile` and the guard in `submitProfileDraft` (`:2999`), and `profileHasUsableModels(profileEditDraft, draftConfig)` for `canSubmitProfileEdit` and the guard in the edit submit (`:3057`). The guards keep their message. The form's `models` issue of Interfaces already says which provider is missing. `App.tsx` then has no use left for `hasAvailableGatewayModels`, so its import (`:43`) goes, or `tsc` fails on an unused name. `shared/profiles.ts` gains the function on its existing import from `@llmr/core/contracts/app` (`:38`).
    - Add the stub first, with the body `return true;`, then the test `a profile is saved only when it has a provider it can use` in `profiles.test.tsx`, with `profileHasUsableModels` joining the import line. `loginProviders`, `loginPlugins` and `loginDraft` are the fixtures of Step 1, and `Fixture` stands for the test file's ordinary provider.

```ts
const only = { Providers: loginProviders.filter((provider) => provider.name === "Claude Code API"), providerPlugins: loginPlugins, virtualModelProfiles: [] };
const both = { ...only, Providers: loginProviders };
assert.equal(profileHasUsableModels(createProfileDraft("codex"), only), false);
assert.equal(profileHasUsableModels(createProfileDraft("claude-code"), only), false);
assert.equal(profileHasUsableModels(loginDraft(), only), true);
assert.equal(profileHasUsableModels(createProfileDraft("codex"), both), true);
assert.equal(profileHasUsableModels(createProfileDraft("codex"), { ...only, Providers: [] }), false);
```

    With the stub the first, second and last assertions fail. The builder reads the fixtures of Step 1 before writing this and adjusts the two config objects to their real shape, keeping the five cases. An existing profile of another agent can then not be saved from the edit dialog while the pass-through provider is the only one, which is what the no-provider case already does. Switching a profile on or off does not go through this check (`updateProfileItem`, `App.tsx:3098`, read (third audit)). The changed `App.tsx` lines have no component test. Gate B check G6 covers them with the real app.
- [ ] **Step 8: Run the gates and commit.** `npm run typecheck`, `npm run lint`, `npm run test:architecture`. Subject: `fix(ui): offer the Claude login provider only to a profile that can use it`

### Task 4: Core keeps the pass-through provider out of other agents' defaults and model lists (F-14, FU-10, the core half)

It needs nothing from Tasks 2 and 3. `withoutClaudeLoginProviders` already exists.

Today an empty model on a Codex, Pi, ZCode, Grok, Kimi, Kilo, OpenCode or Workbuddy profile falls back to the pass-through provider's model when that provider is first or preferred, and the model lists LLM Router writes into those agents' config files offer it. After this task the fallbacks skip the provider and the written lists leave it out. A profile whose own saved model names a `Claude Code API` model keeps that name, and the form line of Task 3 says what it means.

**Evidence.** With the pass-through provider preferred, `defaultClientModel` returns `Claude Code API/claude-sonnet-5`, and `Other/model` for the same config through `withoutClaudeLoginProviders` (ran (review round)). A Codex apply with that provider preferred, an empty model and both plugin entries writes four files that hold `Claude Code API/` (ran (second audit)). They are `codex/config.toml`, `codex/llm-router.config.toml`, `codex/llmr-model-catalog.json` and `codex/.llm-router/codex-app-user-data/<id>/llmr-codex-model-catalog.json`, all under `CONFIGDIR/profiles/<profile id>/`. The two `.toml` files take the name from the fallback and the two `.json` files from the catalog (inferred). Every function in the tables below serves an agent other than Claude Code (read). `GET /v1/models` and Claude Desktop's list already leave the provider out.

**Files:**
- Modify: `packages/core/src/profiles/apply-support.ts`, `packages/core/src/profiles/service.ts`, `packages/core/src/gateway/llm-router-plugin.ts`, `packages/core/src/agents/codex/app-launch.ts`, and the `profile-config.ts` of `agents/kilo`, `agents/zcode`, `agents/opencode`, `agents/pi` and `agents/kimi`
- Test: `packages/core/test/unit/profiles/claude-login-provider-fallback.test.mjs` (new), `packages/core/test/integration/profiles/profile-service.test.mjs`

**Interfaces:**

The change is the same in every place. The code reads `withoutClaudeLoginProviders(config)` where it read `config`. `service.ts` and `llm-router-plugin.ts` already import from `gateway/features/claude-login-pass-through`, and the other files gain the import.

The fallbacks for an empty model:

| Function | Where | Serves | With no usable provider it returns |
|---|---|---|---|
| `defaultClientModel` | `profiles/apply-support.ts:101-108` | Codex (`service.ts:730`), Pi (`:843`), ZCode (`:949`), Grok (`agents/grok/profile-config.ts:16`), Kimi (`agents/kimi/profile-config.ts:143`) | `gpt-5-codex` |
| a private `defaultClientModel` | `agents/zcode/profile-config.ts:277` | ZCode's config file | `gpt-5-codex` |
| a private `defaultClientModel` | `agents/kilo/profile-config.ts:182`, `agents/opencode/profile-config.ts:269` | Kilo, OpenCode | `default` |
| `resolveGrokProfileRouteTarget` | `gateway/llm-router-plugin.ts:700-710` | the built-in Grok route | `undefined`. Its caller then finds no target and the built-in rule does not apply (`:683-690`, read), as with no provider today |
| `workbuddySelectedModel` | `agents/codex/app-launch.ts:351-359` | Workbuddy | the first item of its catalog, or `gpt-5-codex` |

`gpt-5-codex` and `default` fail as an unknown model and not as a missing login.

The model lists written for other agents. Each call gets the filtered config:

| Call | Where | What it feeds |
|---|---|---|
| `codexModelCatalogJson(config, …)` | `profiles/service.ts:737` | the Codex profile's own `llmr-model-catalog.json` |
| `codexCompatibleAppModelCatalogJson(config, …)` | `agents/codex/app-launch.ts:298`, inside `writeCodexCompatibleAppModelCatalog` (`:284`) | the app catalog under `codex-app-user-data` |
| `workbuddySelectedModel` and `workbuddyModelsConfig` | `app-launch.ts:324-325`, inside `writeWorkbuddyModelsConfig` (`:318`) | Workbuddy's `models.json` |
| `buildCodexModelCatalogIds(config, …)` | `agents/kilo/profile-config.ts:95`, `agents/pi/profile-config.ts:190` | Kilo's and Pi's model lists |
| `buildZcodeModelCatalog(config, …)` | `agents/zcode/profile-config.ts:56` | ZCode's model list |
| `buildCodexModelCatalog(config, …)` | `agents/opencode/profile-config.ts:124` | OpenCode's model list |
| `availableGatewayModelIds(config)` | `agents/kimi/profile-config.ts:142` | Kimi's model list |

- In `app-launch.ts` both writers take `config?: AppConfig`. Filter once at the top of each, as `config && withoutClaudeLoginProviders(config)`. In `writeWorkbuddyModelsConfig` that one line covers the fallback and the list.
- `codexModelCatalogBase64` (`agents/codex/model-catalog.ts:143-149`) has the shape of `codexModelCatalogJson` and no caller under `packages/*/src` (by search). It needs no change.
- Not changed: `buildCodexModelCatalogIds` itself. It puts the profile's selected model first whatever provider it names (`model-catalog.ts:84`, read), so a profile that itself names a `Claude Code API` model still lists it.
- Not changed: the callers that route or authorize a request, which are `contracts/app.ts:1111` and `:1151`, `routing/model-registry.ts:21` and `agents/claude-app/gateway-routes.ts:43` and `:150`.
- Not changed: `config.ts:323-324`. `preferredProvider` may still name the pass-through provider. Each fallback looks it up in the filtered list, finds nothing and takes the first other provider.
- The two tables hold every hit of this search that writes a file, at `61bf9eae` (read (second fix round)): `grep -rn "buildCodexModelCatalog\|buildZcodeModelCatalog\|codexModelCatalogJson\|codexModelCatalogBase64\|codexCompatibleAppModelCatalog\|availableGatewayModelIds(" packages/core/src`. Run it again before Step 3. If it shows a writer the tables do not, change it too and say so in the PR.

- [ ] **Step 1: Write the failing unit test.** New file `packages/core/test/unit/profiles/claude-login-provider-fallback.test.mjs`, importing `defaultClientModel` from `@llmr/core/profiles/apply-support.ts`.

```js
const config = {
  Providers: [
    { api_base_url: "https://example.test", api_key: "llmr-local-agent-login", models: ["claude-sonnet-5"], name: "Claude Code API", type: "anthropic_messages" },
    { api_base_url: "https://example.test/other", api_key: "sk-other-key-0001", models: ["model"], name: "Other", type: "anthropic_messages" }
  ],
  preferredProvider: "Claude Code API",
  providerPlugins: [
    { key: "llmr-local-agent-claude-code-api-claude-code-oauth", providerName: "Claude Code API" },
    { key: "llmr-local-agent-claude-code-api-claude-code-oauth-internal", providerName: "claude-code-api::anthropic_messages" }
  ]
};

test("an empty model does not fall back to the pass-through provider", () => {
  assert.equal(defaultClientModel(config), "Other/model");
  assert.equal(defaultClientModel({ ...config, Providers: [config.Providers[0]] }), "gpt-5-codex");
  assert.equal(defaultClientModel({ ...config, providerPlugins: [] }), "Claude Code API/claude-sonnet-5");
});
```

    `node build/test.mjs core && node --test .test-dist/core/test/unit/profiles/claude-login-provider-fallback.test.js`. Expected today: FAIL at the first assertion with `Claude Code API/claude-sonnet-5`. The third assertion pins that a provider with the placeholder key and no Claude plugin entry is left alone.
- [ ] **Step 2: Write the failing integration test** in `profile-service.test.mjs`. The file has no Codex fixture to reuse, so the profile is given here. `applyProfileFixture` (`:3647`), `filesHolding` (`:3875`) and `CONFIGDIR` are the file's own.

```js
test("a Codex profile with an empty model names the pass-through provider in no file", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const profileId = "claude-login-codex-catalog";
  const config = createDefaultAppConfig();
  config.Providers = [
    { api_base_url: "https://example.test", api_key: "llmr-local-agent-login", models: ["claude-sonnet-5"], name: "Claude Code API", type: "anthropic_messages" },
    { api_base_url: "https://example.test/other", api_key: "sk-other-key-0001", models: ["model"], name: "Other", type: "anthropic_messages" }
  ];
  config.preferredProvider = "Claude Code API";
  config.providerPlugins = [
    { key: "llmr-local-agent-claude-code-api-claude-code-oauth", providerName: "Claude Code API" },
    { key: "llmr-local-agent-claude-code-api-claude-code-oauth-internal", providerName: "claude-code-api::anthropic_messages" }
  ];
  config.profile.enabled = true;
  config.profile.profiles = [{ agent: "codex", configFormat: "separate_profile_files", enabled: true, env: {}, id: profileId, model: "", name: "Codex Catalog", scope: "llmr", surface: "cli" }];
  const applied = await applyProfileFixture(config);
  assert.equal(applied.clients[0].ok, true);
  assert.equal(filesHolding(path.join(CONFIGDIR, "profiles", profileId), "Claude Code API/").length, 0);
});
```

    `node build/test.mjs core && node --test --test-name-pattern="names the pass-through provider in no file" .test-dist/core/test/integration/profiles/profile-service.test.js`. Expected today: FAIL at the last assertion with 4, the four files under Evidence. An apply of this profile was run and gave that count (ran (second audit)). The test text above was not run. Clean up after it as the file's other Codex apply tests do, for example the one at `:1848`.
- [ ] **Step 3: Implement** as the Interfaces block says.
- [ ] **Step 4: Run the tests, then `LLMR_TEST_GATEWAY_ENTRY="$PWD/node_modules/@the-next-ai/ai-gateway/bin/next-ai-gateway.js" npm run test:core`.** Expected: PASS. Smallest mutations caught. Leaving `defaultClientModel` as it is fails the unit test and leaves the two `.toml` files in the integration count. Leaving `service.ts:737` or the `app-launch.ts` writer as it is leaves one `.json` file in the count. Filtering by the placeholder key alone fails the unit test's third assertion. No test here reaches the three private copies, the Grok route target, Workbuddy's fallback, or the lists of Kilo, Pi, ZCode, OpenCode and Kimi. If an existing apply test of one of those agents can take the two providers of Step 1 and an empty model, add the assertion there. Otherwise say in the PR that those lines are covered by reading.
- [ ] **Step 5: Run the gates and commit.** `npm run typecheck`, `npm run lint`, `npm run test:architecture`. This task makes `profiles/apply-support.ts` and the agent files import a gateway module. The four lightweight MCP entries import only Node built-ins (read (second fix round)), so their bundles should not change, and the `npm run build:assets` of Task 5, Step 6 checks it. Subject: `fix(profiles): keep the Claude login provider out of other agents' default model and model lists`

### Task 5: The provider dialog says what is true for the pass-through provider (F-3, F-9, F-11, FU-5)

It touches the same shared file as Task 2, so it follows it on the branch.

After Import, the dialog shows no alert and sends no probe. Its credentials box, both status rows, the Verify heading and the model step's left pane each say something true for a provider that holds no login and is never asked for anything. It offers no Check Connection and no refresh. Other providers, local-login ones included, behave as before.

**Evidence.** A static render of the edit form for this provider shows today "Signed in with your local agent", "Choose a provider endpoint so LLMR can detect compatible protocols.", "This provider did not return a model list.", `Check Connection`, the "is connected" text and `Refresh provider models` (ran (audit), ran (review), ran (review round)). In the running dialog the first row reads "Compatible API protocols were found automatically" today, because the probe result names a protocol, and it would read "Choose a provider endpoint" once the probe is cleared (read, `providers.tsx:1758-1770`). The path from the probe result to the alert was read and not seen in a running page.

**Files:**
- Modify: `packages/ui/src/pages/home/shared/providers.ts`
- Modify: `packages/ui/src/pages/home/components/providers.tsx` (`ProviderConnectionStatusPanel` `:1739-1823`, `:2015`, the credentials box `:2314-2320`, the picker call `:2372-2392`, the Verify step `:2397-2409`, `ProviderModelPicker` `:3949-3977` and `:4111-4114`)
- Modify: `packages/ui/src/pages/home/App.tsx` (the automatic probe effect that starts at `:1427`, its branch at `:1491`)
- Test: `packages/ui/test/unit/provider-setup-steps.test.ts`, `packages/ui/test/component/provider-dialog-local-agent.test.tsx`
- Modify: `tests/e2e/local-agent-login-import.spec.ts`

**Interfaces:**
- Produces, in `shared/providers.ts`: `export function isClaudeLoginProviderDraft(draft: AddProviderDraft, providerPlugins: unknown[] | undefined, existingProvider?: GatewayProviderConfig): boolean`. It is the expression at `providers.tsx:2015` moved, with `existingProvider` passed on to `providerConnectivityProviderPlugins`. `providers.tsx:2015` becomes a call to it.
- Changes, in the credentials box: when `claudeLoginProvider` is true the heading is `Uses the login Claude Code sends`, and the body is `This provider forwards the login Claude Code sends. Nothing is stored. Turn on Sign in with my Claude login in a Claude Code profile to use it.` Every other local-login draft keeps "Signed in with your local agent" and its body.
- Changes: `ProviderConnectionStatusPanel` gains `claudeLoginProvider: boolean`. When it is true and nothing is loading, the first row keeps the title `Local login provider` and takes the description `LLMR does not probe this provider. It uses the Anthropic Messages protocol.` The second row has the title `Not checked`, the description `This provider forwards the login Claude Code sends and has none of its own to test with.` and no action. Both rows take the state `"pending"`.
- Changes: the Verify step's `ProviderFormStepHeader` takes the description `LLMR does not test this provider.` when `claudeLoginProvider` is true.
- Changes: `ProviderModelPicker` gains the optional prop `emptyCatalogText?: string`, which replaces the sentence at `:4113` when it is set. The picker builds that sentence itself and takes nothing else about the provider, so one optional string is the smallest change. The form passes `LLMR does not ask this provider for a model list. Add model IDs with Custom model.` and `onRefresh={undefined}` when `claudeLoginProvider` is true. The title "No provider models" stays.
- Changes, in `App.tsx`: a value computed during render, above the effect at `:1427`, as `isClaudeLoginProviderDraft(providerDraft, draftConfig.providerPlugins, providerEditIndex === undefined ? undefined : draftConfig.Providers[providerEditIndex])`. All three inputs are declared before the effect (read (review)). The branch at `:1491` is also taken when that value is true, and the value joins the effect's dependency list.
- Not changed: `probeGatewayProvider`, `localClaudeProbeResult`, every contract type, `checkProviderDraft` and `refreshProviderModels`.

- [ ] **Step 1: Write the failing tests.**
  - Unit, `provider-setup-steps.test.ts`. Add `isClaudeLoginProviderDraft` to the file's import from `@llmr/ui/pages/home/shared/providers`. Test `a Claude login draft is told apart from other local-login drafts`.

```ts
const marked = { ...createProviderDraft([]), apiKey: localAgentProviderApiKey, name: "Claude Code API" };
const template = { key: "llmr-local-agent-__LLMR_PROVIDER_NAME_SLUG__-claude-code-oauth", providerName: "__LLMR_PROVIDER_NAME__" };
const saved = [{ key: "llmr-local-agent-claude-code-api-claude-code-oauth", providerName: "Claude Code API" }];
assert.equal(isClaudeLoginProviderDraft({ ...marked, providerPlugins: [template] }, []), true);
assert.equal(isClaudeLoginProviderDraft(marked, saved), true);
assert.equal(isClaudeLoginProviderDraft(marked, [{ key: "llmr-local-agent-codex-codex-oauth", providerName: "Claude Code API" }]), false);
assert.equal(isClaudeLoginProviderDraft({ ...marked, apiKey: "sk-test" }, saved), false);
```

  - Component, `provider-dialog-local-agent.test.tsx`: `the Claude Code login provider shows true text in every step and no check or refresh`. Use the draft and the plugin of the file's existing Claude test, and add `onCheck: async () => undefined` and `onRefreshModels: async () => undefined` to the props.

```ts
assert.match(html, /Uses the login Claude Code sends/);
assert.match(html, /LLMR does not probe this provider\./);
assert.match(html, /Not checked/);
assert.match(html, /LLMR does not ask this provider for a model list\./);
assert.match(html, /LLMR does not test this provider\./);
assert.doesNotMatch(html, /Signed in with your local agent/);
assert.doesNotMatch(html, /Choose a provider endpoint/);
assert.doesNotMatch(html, /did not return a model list/);
assert.doesNotMatch(html, /Check Connection/);
assert.doesNotMatch(html, /is connected when this provider is saved/);
assert.doesNotMatch(html, /Refresh provider models/);
```

  - Component, the control: `a Codex login provider keeps its heading, its connection check and its model refresh`. The file's Codex draft and plugin with the same two props. `assert.match` for `/Signed in with your local agent/`, `/Check Connection/`, `/Available after saving/`, `/Refresh provider models/`, `/Run a real model request/` and `/did not return a model list/`. It passes today (ran (audit), ran (review) for four of the six, read for the other two) and is there to fail under a change that hides too much.
- [ ] **Step 2: Add the stub.** In `shared/providers.ts`, the export with the body `return false;` and its three parameters prefixed with an underscore.
- [ ] **Step 3: Run them and watch them fail.** `node build/test.mjs ui && node --test .test-dist/ui/test/unit/provider-setup-steps.test.js .test-dist/ui/test/component/provider-dialog-local-agent.test.js`. Expected: the unit test fails at its first assertion. The first component test fails at `/Uses the login Claude Code sends/`, and each of its six `doesNotMatch` texts is present today The control passes.
- [ ] **Step 4: Implement** as the Interfaces block says.
- [ ] **Step 5: Run the tests, then `npm run test:ui`.** Expected: PASS, with the file's existing test `edit dialog for the Claude Code login provider says it forwards the login and stores nothing` unchanged and green. Smallest mutations caught. Passing `claudeLoginProvider={false}` to the panel fails the second and third assertions. Leaving the picker's default sentence fails the fourth. Changing the heading or hiding the check for every local-login draft fails the control.
- [ ] **Step 6: Change the end-to-end spec** `tests/e2e/local-agent-login-import.spec.ts`. Two tests.
  - Rename `onboarding discovers the imported login's models through its plugins` to `onboarding sends no probe for the imported Claude login`. Keep the Import and Next step clicks and the wait for `Choose the models that should be available through this provider.`. Then:

```ts
await expect(page.getByText("claude-sonnet-5", { exact: true }).first()).toBeVisible();
await expect(page.getByText("LLMR does not ask this provider for a model list.", { exact: false })).toBeVisible();
await expect(page.getByRole("button", { name: "Refresh provider models" })).toHaveCount(0);
await page.waitForTimeout(1000);
expect(probeRequests.length).toBe(0);
```

    Remove the loop over `discoveredModels`, the `No provider models` assertion and the old refresh assertion. Leave the constant `discoveredModels`, because the mocked `probeResult` still uses it. The wait is one second because the probe is sent 350 ms after the draft changes. The length is compared, so a failure prints a number.
  - Add `the add provider dialog shows the imported Claude login as not checked`. Open the dialog as the test `the add provider dialog goes from the import to Pick models and back` does, with `probeRequests` passed to `mockLocalAgentRpc`. After the Import and Next clicks:

```ts
await expect(dialog.getByText("Pick models")).toBeVisible();
await dialog.getByRole("button", { name: "Next", exact: true }).click();
await expect(dialog.getByText("Not checked", { exact: true })).toBeVisible();
await expect(dialog.getByText("LLMR does not probe this provider.", { exact: false })).toBeVisible();
await expect(dialog.getByRole("button", { name: "Check Connection" })).toHaveCount(0);
await page.waitForTimeout(1000);
expect(probeRequests.length).toBe(0);
```

    Run `npm run build:assets && npx playwright test tests/e2e/local-agent-login-import.spec.ts`, then `git checkout -- packages/core/models.json packages/ui/src/generated`. Expected: PASS. Both tests ran on today's code as far as their first new text, and every selector before it matched (ran (second audit)). The first stopped at "LLMR does not ask this provider for a model list.", with one probe request made and Refresh provider models offered. The second stopped at "Not checked", with one probe request made. The probe count is the assertion that pins the `App.tsx` branch, which no component test reaches. The second test asserts nothing about the alert box. The spec's mock answers every probe as supported (`:38-47`, `:162-165`), so no alert shows with or without the branch (ran (second audit)), and an assertion on it could not fail. If the page differs from the static render after the change, stop and report what it shows.
- [ ] **Step 7: Run the gates.** `npm run typecheck`, `npm run lint`, `npm run test:architecture`.
- [ ] **Step 8: Commit.** `fix(ui): give the Claude login provider true dialog text and stop probing it`

### Task 6: The upgrade note and the user docs (F-4, F-18, FU-2, FU-6, FU-12)

Last in PR 1, because its text describes what Tasks 2 to 5 built.

**Probe P8 passed on 2026-11-24**, so the sentences marked **P8** below are written. For a system-default profile LLM Router writes no model key, so Claude Code's own rule applies. For a shared-home profile LLM Router writes `"ANTHROPIC_MODEL": ""` (ran (review)), and Claude Code treats that as unset (ran, P8). Gate B check G3 repeats it behind LLM Router.

**Question 1 was answered (a)**, so the README gets no remove-and-add sentence.

**Files:**
- Modify: `README.md` (`:175-177`)
- Modify: `docs/src/content/docs/en/configuration/profiles.md` (`:53`, the section "Claude login mode" `:57-71`, the table row `:77`)
- Modify: `docs/src/content/docs/en/configuration/providers.md` (the "Claude Code" section, `:12-24`)
- Modify: `docs/superpowers/plans/completed/2026-11-22-claude-code-login-pass-through.md` (its Status paragraph, the bullet "Open for the owner")

- [ ] **Step 1: README.** The heading becomes `### Upgrading from 8.x`. After the sentence that ends "should use your Claude subscription." add: `A default model from another provider still starts every new session on that provider, whatever you pick with /model.` Then, **P8**: `Clear **Default model** in the profile to start on Claude Code's own default.` Then: `Route rules, fallbacks and other agents' profiles that name a Claude Code API model now fail with a message that says to sign in. Point them at another provider.` The rest of the paragraph stays.
- [ ] **Step 2: `profiles.md`, the section "Claude login mode".**
  - After the paragraph that starts "Claude Code then shows its own model list", add: `With the toggle on, **Default model** is optional. A model from another provider in **Default model** starts every new session on that provider, and one in the Fable, Opus, Sonnet or Haiku field sends that choice there. The form says so under the field.` Then, **P8**: `Leave **Default model** empty and Claude Code starts on its own default model, on your subscription.`
  - After that paragraph add: `A profile opened only from LLMR has its own Claude home and starts signed out. Run /login once inside it, or turn on **Use my ~/.claude in the terminal**. A **System default** profile uses your normal login.` Put `/login` in code font.
  - After the sentence "The gateway key sits in that file in plain text." add: `A settings.json.llmr-backup-<time> copy beside the file can hold the same line. Switching the profile off ends that key. Quitting LLMR puts a system-default profile's settings back and keeps the profile and its key, so a copy made then holds the key the profile still uses.` Put the file name in code font. If the owner answers question 6 with (b), write only the first of the three sentences.
  - The bullet at `:70` stays as it is. It says the request fails with a message that tells the user to sign in, which is what the gateway does (read).
- [ ] **Step 3: `profiles.md`, the two lines about discovery.** At `:53`, add after the paragraph's last sentence: `In Claude login mode Claude Code shows its own list instead.` In the table row at `:77`, the second cell becomes `LLMR gateway model discovery, except in Claude login mode`.
- [ ] **Step 4: `providers.md`.** After the numbered list of the "Claude Code" section add: `LLMR does not probe or test this provider, because it has no login of its own to test with. The dialog shows **Not checked** and offers no **Check Connection**. Other agents' profiles are not offered its models.`
- [ ] **Step 5: The pass-through plan.** Replace its Status bullet "Open for the owner" (`:21`) with the text below and change nothing else in that file.

```markdown
- **Open for the owner.** The gateway key line in `.llmr-backup-*` copies of a settings file and the README's upgrade heading are handled in [`2026-11-23-pass-through-follow-ups.md`](2026-11-23-pass-through-follow-ups.md), which also sets the release order now that Gate B is the gate for the release. A model id with `[1m]` reaches Anthropic unchanged, and whether Anthropic accepts it is for Gate B.
```

- [ ] **Step 6: Check.** `git grep -n "Upgrading to 9" -- README.md docs/src docs/superpowers/plans/completed/2026-11-22-claude-code-login-pass-through.md` prints nothing. Today it prints the two lines that Steps 1 and 5 replace (ran (second audit)). Read each changed paragraph once in the diff. `npm run lint` is not a check of these files, because Biome does not read Markdown.
- [ ] **Step 7: Commit.** `docs: correct the upgrade note and the Claude login mode pages`

Then open PR 1. Before it: `npm run typecheck`, `npm run lint`, `npm run test:architecture`, `LLMR_TEST_GATEWAY_ENTRY="$PWD/node_modules/@the-next-ai/ai-gateway/bin/next-ai-gateway.js" npm run test:core`, `npm run test:ui`, `npm run test:electron`, and the two end-to-end specs this PR touches.

---

## PR 2: finding F-5

Branch `fix/claude-settings-backup-key` from `main`, after PR 1 has merged.

### Task 7: Write a Claude Code settings backup without the gateway key line (F-5, FU-7)

Alone in its PR, because it can change which backup a restore picks.

A `settings.json.llmr-backup-*` copy no longer holds the `x-llmr-api-key` line, whether an apply or a restore made it. The user's own custom header lines stay in the copy. A file with no such line is still copied byte for byte.

**How far the restore changes.** The line sits in `ANTHROPIC_CUSTOM_HEADERS`, which is not one of LLM Router's managed keys. So today every Claude-login backup counts as the user's. Without the line, a backup of a file that held nothing else of the user's has only managed keys and counts as LLM Router's own. A backup of a file that held anything of the user's, such as a theme or a custom header, counts as the user's before and after. So this task changes which snapshot a restore picks, and which backup pruning spares, only for a settings file that held nothing of the user's. Say that in the PR.

**Evidence.** The backups hold the line today (ran (research), ran (audit), ran (review)). With the key line removed from every Claude settings backup in a compiled bundle, the same test passes and the restore writes `{}` (ran (audit), simulated).

**The third writer.** `cleanupClaudeCodeToolHubSettingsFile` (`:428-442`) also writes a profile's settings file through `writeFileWithBackup`. The task passes the option there too. Two runs with ToolHub on did not reach that write with a key line in the file (ran (fix round)), so no test here fails when only the option at `:439` is dropped. The PR says so.

**Files:**
- Modify: `packages/core/src/profiles/backup-files.ts` (`BackupOptions` `:80`, `backupCurrentFile` `:82-88`)
- Modify: `packages/core/src/profiles/service.ts` (`cleanupClaudeCodeToolHubSettingsFile` `:439`, `claudeCodeManagedContent` `:1121`, `orphanedClaudeCodeManagedContent` `:1179`, `syncClaudeCodeManagedGatewaySettingsFile` `:2288`, `writeClaudeCodeSettingsIfManagedChanged` `:2804`, `writeFileWithBackup` `:2957`, `RestoreManagedContentMatchers` `:3122`, the inline matcher in `restoreInactiveGlobalProfileConfigs` `:3347-3351`, `backupCurrentConfigFile` `:4002`)
- Test: `packages/core/test/unit/profiles/backup-files.test.mjs`, `packages/core/test/integration/profiles/profile-service.test.mjs`
- Modify: `docs/src/content/docs/en/configuration/profiles.md` (the sentences Task 6, Step 2 added)

**Interfaces:**
- Changes, in `backup-files.ts`: `export type BackupOptions = { contentForBackup?: (content: string) => string; isManagedContent?: (content: string) => boolean; mode?: number }`. `backupCurrentFile(file, options)` reads the file when `contentForBackup` is set. When the function returns a different string, the backup is written through `backupContent(file, thatString, options)`. Otherwise it is the `copyFileSync` of today.
- Produces, in `service.ts`: `function claudeCodeSettingsBackupContent(content: string): string`, private. It parses the content with `parseJsonContent`. When the content does not parse, has no `env` record, or `withoutClaudeCodeGatewayKeyHeader` changes nothing in that `env`, it returns `content` itself. That function edits the record it is given and returns nothing (`:2912-2923`), so call it on a copy of `env` and compare the copy's `ANTHROPIC_CUSTOM_HEADERS` with the original's. Otherwise it returns `${JSON.stringify(next, null, 2)}\n`, where `next` is the settings with that one line removed.
- Changes: `writeFileWithBackup` takes `options: BackupOptions`. `writeClaudeCodeSettingsIfManagedChanged`, `syncClaudeCodeManagedGatewaySettingsFile` and `cleanupClaudeCodeToolHubSettingsFile` (in its `backup: true` branch) pass `contentForBackup: claudeCodeSettingsBackupContent`.
- Changes: `RestoreManagedContentMatchers` gains `contentForBackup?: (content: string) => string`, and `backupCurrentConfigFile` passes it to `backupCurrentFile`. The three Claude Code matcher sets named under Files set it.
- Not changed: `ensureOriginalSnapshot`, `pruneBackups`, `originalSnapshotCandidate`, `isManagedClaudeCodeSettingsEnvKey`, the Codex path and every other agent's backup.

- [ ] **Step 1: Run the snapshot check on today's code.** Add this test beside `switching from Claude login back to the helper removes the gateway key line` and run it before any source change.

```js
test("a helper-mode restore after Claude login mode gives back the file the user had", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withClaudeLoginProfile("claude-login-snapshot", async ({ apply, profile, readSettings, switchOff }) => {
    await apply();
    profile.env = {};
    await apply();
    await switchOff();
    assert.ok(isDeepStrictEqual(readSettings(), {}), "the file is what the user wrote");
  }, { beforeApply: writeUserClaudeSettings({}) });
});
```

  `node build/test.mjs core && node --test --test-name-pattern="helper-mode restore after Claude login" .test-dist/core/test/integration/profiles/profile-service.test.js`. Expected today: FAIL, because the restore takes the Claude-login backup with LLM Router's keys removed and writes `{"env":{}}`. If the test passes on your checkout, the code has moved. Keep the test, say so in the PR, and go on.
- [ ] **Step 2: Write the failing tests.**
  - Unit, `backup-files.test.mjs`. Add `backupCurrentFile` to the file's import from `@llmr/core/profiles/backup-files.ts`, after `backupContent`.

```js
test("backupCurrentFile writes the text contentForBackup returns, and a plain copy when the text is unchanged", posixOnly, (t) => {
  const { file } = setup(t);
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-21T00:00:00.000Z") });
  const stripped = backupCurrentFile(file, { contentForBackup: () => "kept", mode: 0o600 });
  assert.equal(readFileSync(stripped, "utf8"), "kept");
  assert.equal(statSync(stripped).mode & 0o777, 0o600);
  t.mock.timers.tick(1000);
  assert.equal(readFileSync(backupCurrentFile(file, { contentForBackup: (content) => content }), "utf8"), "old");
  assert.equal(readFileSync(file, "utf8"), "old");
});
```

  - Integration: `no backup of a Claude login settings file holds the gateway key line`. With `backups = (file) => readdirSync(path.dirname(file)).filter((name) => name.startsWith("settings.json.llmr-backup-"))` and `holding = (file, text) => filesHolding(path.dirname(file), text).length`. The search text is the whole header line, so a path that happens to contain the made-up key cannot match.

```js
await withClaudeLoginProfile("claude-login-backups", async ({ apply, config, key, settingsFile, switchOff }) => {
  await apply();
  const first = key();
  config.APIKEYS[0].key = "llmr-rotated-key-0002";
  await apply();
  assert.equal(holding(settingsFile, `x-llmr-api-key: ${first}`), 0, "the backup an apply made holds no key");
  await switchOff();
  assert.equal(holding(settingsFile, "x-llmr-api-key: llmr-rotated-key-0002"), 0, "the backup a restore made holds no key");
  assert.equal(holding(settingsFile, "x-llmr-api-key"), 0);
  assert.ok(backups(settingsFile).length >= 2, "the backups were still made");
}, { beforeApply: writeUserClaudeSettings({ theme: "dark" }) });
```

  - Integration: `a backup of a Claude login settings file keeps the user's own custom headers`. `beforeApply: writeUserClaudeSettings({ env: { ANTHROPIC_CUSTOM_HEADERS: userCustomHeaders } })`. Apply, set the key to `llmr-rotated-key-0002`, apply. Read the newest name of `backups(settingsFile)` after a sort, parse it, and assert as below. The comparison is made before `assert` sees the value, so a failure prints only the message.

```js
assert.ok(parsed.env.ANTHROPIC_CUSTOM_HEADERS === userCustomHeaders, "the backup holds the user's lines and no key line");
```

  - Integration: `a quit leaves no backup that holds the gateway key line`. `beforeApply: writeUserClaudeSettings({ theme: "dark" })`. Apply, read `key()`, call `restoreGlobalProfileConfigsOnExit(config.profile.profiles)`, and assert ``assert.equal(holding(settingsFile, `x-llmr-api-key: ${thatKey}`), 0)``.
  - Integration: `an apply with no gateway model leaves no backup that holds the gateway key line`. Set `config.toolHub = { ...config.toolHub, enabled: true, llm: { ...config.toolHub.llm, apiKey: "resolver-key", baseUrl: "https://example.test/v1", model: "model" }, mcpServers: [{ command: "node", name: "backend", transport: "stdio" }] }`, as the file's Codex ToolHub restore test does. `beforeApply: writeUserClaudeSettings({ theme: "dark" })`. Apply, and assert `"LLMR_CLAUDE_CODE_MCP_CONFIG" in readSettings().env`. Read `key()`, set `config.Providers = []`, call `applyProfileFixture(config)` directly, because the helper's `apply` asserts a result this apply does not give, and assert ``assert.equal(holding(settingsFile, `x-llmr-api-key: ${thatKey}`), 0)`` and `assert.ok(backups(settingsFile).length >= 2)`.
- [ ] **Step 3: Run them and watch them fail.**

```sh
node build/test.mjs core && node --test --test-name-pattern="backupCurrentFile writes|holds the gateway key line|keeps the user's own custom headers|helper-mode restore after|no gateway model leaves" .test-dist/core/test/unit/profiles/backup-files.test.js .test-dist/core/test/integration/profiles/profile-service.test.js
```

  Expected on today's code. The unit test reads `old` where it wants `kept`. The key-line test fails at its first assertion with 1, and the quit test at its only assertion with 1. The custom-headers test fails, because the newest backup holds the user's lines and the key line after them. The no-gateway-model test fails at its first count with 1.
- [ ] **Step 4: Implement** as the Interfaces block says.
- [ ] **Step 5: Run the tests, then the whole suite.** `LLMR_TEST_GATEWAY_ENTRY="$PWD/node_modules/@the-next-ai/ai-gateway/bin/next-ai-gateway.js" npm run test:core`. Expected: PASS, Step 1's test included. Then run the existing restore tests by name, `node --test --test-name-pattern="Claude login|custom header|#1951|restore|Claude" .test-dist/core/test/integration/profiles/profile-service.test.js`. Every one passes unchanged. With the key line removed from every Claude settings backup, 98 of 98 tests under that pattern passed (ran (audit), simulated). If one fails, the change reached a restore result, and that is the review point of this PR. Report it and do not adjust the test.
- [ ] **Step 6: Break it four times.** Ignore `contentForBackup` in `backupCurrentFile` and confirm the unit test fails. Drop the option from `writeClaudeCodeSettingsIfManagedChanged` and confirm the key-line test fails at its first assertion. Make `claudeCodeSettingsBackupContent` delete the whole `ANTHROPIC_CUSTOM_HEADERS` key and confirm the custom-headers test fails. Drop the option from `cleanupClaudeCodeToolHubSettingsFile` and write down whether any test fails. None is expected to. Put all four back.
- [ ] **Step 7: Update the doc sentences.** In `profiles.md`, replace the sentences Task 6, Step 2 added about the backup with: `LLMR writes its settings.json.llmr-backup-<time> copies without that line.` Keep the file name in code font.
- [ ] **Step 8: Run the gates, state the limits in the PR, and commit.** `npm run typecheck`, `npm run lint`, `npm run test:architecture`. Limits. A backup written before this change keeps its line until five newer ones push it out. The other agents' backups are unchanged. The key still sits in the live `settings.json` while the profile is on, and under `CONFIGDIR/bin/`. Subject: `fix(profiles): write a Claude Code settings backup without the gateway key line`

---

## PR 3: what the VM pass of 2026-11-24 settled

Branch `fix/vm-pass-follow-ups` from `main`. Three tasks, one commit each. All three are UI and docs. Core is not touched.

**Evidence status of this section.** Written at `main` `013ebc2e` from reading and from the VM pass of 2026-11-24, which ran the released 9.0.0 app on a disposable VM. Nothing here was built or run by the session that wrote it, so every "watch it fail" result below is read from today's code or marked inferred. The VM had no real local login, so every credential it saw was the placeholder key.

**What the code showed that the questions did not expect.** Each is followed below.

- With no probe result, the dialog of a local-login provider does not read as it does today. Today the placeholder probe marks protocols supported on a 401, so the first status row reads "Compatible API protocols were found automatically" (VM pass, 2026-11-24). With no result that row reads "Choose a provider endpoint so LLMR can detect compatible protocols." and the model pane reads "This provider did not return a model list." (read, `components/providers.tsx:1769-1775`, `:4131`). Neither is true for a provider that was not asked. Task 9 changes both sentences.
- The effect runs again when a Refresh result changes the draft's protocol or address. If the new condition sat in the branch that clears the probe state, it would wipe the result Refresh had just shown (read, `App.tsx:1499-1505`, `:1650-1658`, `:1577`). Task 9 adds its own branch, which keeps the result, as the manual-detection branch does (`:1443-1448`).
- An edit draft never carries plugins. `createProviderDraftFromProvider` starts it with an empty list (`shared/providers.ts:798`), and the import panel renders nothing outside add mode (`components/providers.tsx:1410`). Both read. So Task 9's condition needs no clause about plugins.
- The provider the VM pass used was typed by hand and has no plugin entry. Task 10 guards the saved login, which is a plugin entry. So Refresh and Check on such a provider still send the placeholder key to the address in the draft after Task 10. The placeholder is a fixed string in the source and is no login.
- A profile's settings file is chosen by its scope alone (`resolveClaudeCodeSettingsFile`, `profiles/service.ts:1042-1047`, read). The entry mode is not read there. So an App-only profile with **System default** still rewrites `~/.claude/settings.json` (inferred, not run). No task changes that.

### Task 8: The profile form and the docs say where the gateway key goes for a linked settings file, and the scope hint fits an App-only profile (question 4 answers (d) and (f), VM finding VP-1)

**Merged, 2026-11-25: PR 157, `3aef9d00`, batch 2.** Built as written.

Text only. No behaviour changes.

A person whose `settings.json` is a link reads, in the form and in the docs, that the key goes into the file the link points to. An App-only Claude Code profile no longer reads about a CLI entry it does not have.

**Evidence.** VM pass, 2026-11-24. With `~/.claude/settings.json` a link, starting LLM Router wrote its key-mode settings into the link's target and kept the link. Turning Claude login mode on wrote the profile's key into the link's target and kept the link. Turning it off removed the line. No backup beside the link held the key. With Agent Claude Code and Entry mode `App only`, the line under Effect scope read "Applies to the CLI entry. The App entry uses the toggle below."

**Files:**
- Modify: `packages/ui/src/pages/home/components/profiles.tsx` (the scope hint `:863-865`, the System default hint `:866-870`, the toggle's help text `:920`)
- Modify: `docs/src/content/docs/en/configuration/profiles.md` (the second paragraph of "Claude login mode", `:61`)
- Test: `packages/ui/test/component/profiles.test.tsx` (the tests at `:77`, `:844` and `:904`)

**Interfaces:**
- Changes, the toggle's help text (`:920`). Its last sentence becomes `The gateway key is written to the settings file of this profile, or to the file it links to.` The two sentences before it stay.
- Changes, the scope hint (`:863-865`). `draft.surface` is `"auto"` (CLI & APP), `"cli"` or `"app"` (`shared/options.ts:142-146`, read). Today the hint shows for `"auto"` and `"app"`. It becomes two cases under `draft.agent === "claude-code"`. For `draft.surface === "auto"` the text stays `Applies to the CLI entry. The App entry uses the toggle below.` For `draft.surface === "app"` the text is `The App entry uses the toggle below.` The toggle it names is "Route Claude App launched outside LLMR through LLMR", which the form shows for both values (`:893-901`, read). For `"cli"` there is no hint, as today.
- Changes, the System default hint (`:866-870`). For `draft.agent === "claude-code"` the paragraph gains one sentence at its end, after "Restore original settings.": ` If that file is a link, LLMR writes to the file it links to and keeps the link.` The Codex text is not changed, because no run looked at a linked `config.toml`. The sentence is added at the end so that the existing assertions on the paragraph's start still match (`profiles.test.tsx:91`, `tests/e2e/onboarding-chosen-agent.spec.ts:53`, read).
- Changes, `profiles.md`. After the sentence "The gateway key sits in that file in plain text." add: `If your settings.json is a link, as in a dotfiles setup, a **System default** profile writes the key into the file the link points to and keeps the link. A profile with **Only opened from LLMR** has its own settings file and does not touch yours.` Put `settings.json` in code font.
- Not changed: `docs/src/content/docs/en/configuration/agents/claude-code.md:42`, which describes the option for a profile with both entries. No core file. What the write does to a link.

- [ ] **Step 1: Change the three tests** in `profiles.test.tsx`. No import changes.
  - In `AddProfileForm offers the Claude login toggle on a Claude Code profile that can open in the terminal` (`:904`), the constant `help` becomes:

```ts
const help = "Claude Code sends your claude.ai login and LLMR forwards it to Anthropic without storing it. The model list is Claude Code&#x27;s own. The gateway key is written to the settings file of this profile, or to the file it links to.";
```

  - In `Claude Code App profiles expose the direct-launch takeover toggle next to Entry mode` (`:844`), replace the line `assert.match(html, /Applies to the CLI entry/);` with:

```ts
assert.doesNotMatch(html, /Applies to the CLI entry/);
assert.match(html, />The App entry uses the toggle below\.</);
assert.match(renderAddProfileForm({ ...createProfileDraft("claude-code"), surface: "auto" }), />Applies to the CLI entry\. The App entry uses the toggle below\.</);
assert.doesNotMatch(renderAddProfileForm({ ...createProfileDraft("claude-code"), surface: "cli" }), /The App entry uses the toggle below/);
```

  - In `AddProfileForm names the file a system-default profile rewrites, and says nothing for an LLMR-only one` (`:77`), add after its three assertions:

```ts
const linkLine = /Restore original settings\. If that file is a link, LLMR writes to the file it links to and keeps the link\./;
assert.match(render({ ...createProfileDraft("claude-code"), scope: "global" }), linkLine);
assert.doesNotMatch(render({ ...createProfileDraft("codex"), scope: "global" }), /If that file is a link/);
```

- [ ] **Step 2: Run them and watch them fail.** `node build/test.mjs ui && node --test --test-name-pattern="offers the Claude login toggle|direct-launch takeover toggle|names the file a system-default profile rewrites" .test-dist/ui/test/component/profiles.test.js`. Expected, read from today's code and not run. The first fails at `assert.ok(html.includes(help), surface)` with the message `cli`. The second fails at the new `doesNotMatch`, because an App-only render holds the CLI sentence today. The third fails at its first new assertion. Its three old assertions pass.
- [ ] **Step 3: Change the three texts** in `profiles.tsx` as Interfaces says.
- [ ] **Step 4: Run the tests, then `npm run test:ui`.** Expected: PASS. Smallest mutations caught. Keeping one hint for both `"auto"` and `"app"` fails the second test's first new assertion. Showing the short hint for `"auto"` fails its third. Adding the link sentence for Codex fails the third test's last assertion.
- [ ] **Step 5: Change `profiles.md`** as Interfaces says. Read the paragraph once in the diff.
- [ ] **Step 6: Check the other places the old texts could be pinned.** `git grep -n "settings file of this profile\|Applies to the CLI entry" -- packages tests docs/src README.md`. Expected after the change: the two lines of `profiles.tsx`, the lines of `profiles.test.tsx` this task wrote, and `agents/claude-code.md:42`. Today no file under `tests/e2e/` holds either text (read).
- [ ] **Step 7: Run the gates.** `npm run typecheck`, `npm run lint`, `npm run test:architecture`.
- [ ] **Step 8: Commit.** `fix(ui): say where the gateway key goes for a linked settings file and fit the scope hint to an App-only profile`

### Task 9: The edit dialog sends no automatic probe for a saved local-login provider (question 5, answer (b))

**Merged, 2026-11-25: PR 157, `3aef9d00`, batch 2.** Built with the changes VM findings Task 4 lists. Its Playwright helper takes the config plugins with the provider.

**Task 4 of [`2026-11-24-vm-pass-findings.md`](2026-11-24-vm-pass-findings.md) was accepted on 2026-11-24. It is built before this task and changes three things here:** the condition of the new branch, one sentence of "Which drafts are skipped", and the fixture of the first end-to-end test. That task's last section lists them. The text below is as written before it.

Opening the edit dialog of a provider whose key is the placeholder sends no probe request, and neither does typing in its address field. The dialog says the provider was not asked. Refresh and Check Connection still work on a click. Saving keeps the provider's saved protocols.

**Evidence.** VM pass, 2026-11-24. Opening the edit dialog of a saved provider whose key is the placeholder sent 16 requests to the saved address with nothing clicked. 12 carried the placeholder, 5 model-list GETs and 7 protocol POSTs. 4 were icon fetches. Editing the address in the dialog, with nothing clicked and nothing saved, sent the same 16 to the new address. An earlier run against a stand-in showed the probe finds no model for such a provider, because an edit draft holds no plugin (question 5, first run).

**Which drafts are skipped.** Every edit draft (`providerEditIndex !== undefined`) for which `isLocalAgentLoginDraft` is true, in automatic detection mode. That is a saved provider whose key, or whose first enabled pool key, is the placeholder. Three kinds of draft are not skipped.

- A Codex draft at Codex's default address. The branch before this one (`App.tsx:1449-1496`) handles it through `probeLocalAgentProvider`, which takes no address from the draft. It is not changed.
- An add draft from an import. It carries its own plugins and keeps its probe, which is how its models are found. `providerEditIndex` is undefined for it.
- An add draft with the placeholder typed by hand as its key. It keeps its probe too. The VM pass saw 12 placeholder requests after the key was typed in the Add flow. This task leaves them. The reason: an edit draft has saved protocols and capabilities that a save keeps when there is no probe result (`App.tsx:1783-1809`, `providerCapabilitiesForSave`, read). A new draft has none, so with no probe it would be saved on the default protocol whatever its endpoint speaks. A hand-typed placeholder is also the open VM finding that such a draft is shown as an imported login, which has no decision yet and is not settled here.

**What the dialog shows with no probe result** (read, `components/providers.tsx`).

- The credentials box reads "Signed in with your local agent", as today (`:2324-2330`).
- The first status row keeps the title "Local login provider" and a green state. Its description would read "Choose a provider endpoint so LLMR can detect compatible protocols." (`:1769-1775`). This task changes that description.
- The second row reads "Available after saving" and offers Check Connection, as today (`:1780-1797`, `:1809`).
- The model pane's left side reads "No provider models" and "This provider did not return a model list. Add model IDs with Custom model." (`:4129-4131`). This task changes the second sentence. The saved models stay selected on the right, because they come from the draft and not from the probe (`:2040`).
- Save is enabled by the name, the address and the models (`App.tsx:761-763`).
- The icon fetches stay. They come from another effect (`components/providers.tsx:2129-2150`), run only for a custom endpoint with no saved icon, and send a user agent and an accept header and no credential (`packages/core/src/providers/icons.ts:204-207`, read).

**Files:**
- Modify: `packages/ui/src/pages/home/App.tsx` (the automatic probe effect `:1434-1577`)
- Modify: `packages/ui/src/pages/home/components/providers.tsx` (`ProviderConnectionStatusPanel` `:1769-1775`, the picker call `:2386`)
- Test: `packages/ui/test/component/provider-dialog-local-agent.test.tsx`
- Test: `tests/e2e/local-agent-login-import.spec.ts`

**Interfaces:**
- Changes, in the effect. One new branch, placed after the Codex branch closes at `:1496` and before the comment at `:1497`:

```ts
    // An edit draft carries no plugins, so an automatic probe would send only the placeholder key. A saved local login provider is asked on Refresh or Check.
    if (providerEditIndex !== undefined && isLocalAgentLoginDraft(providerDraft)) {
      providerProbeRequestId.current += 1;
      setProviderProbeError("");
      setProviderProbeLoading(false);
      return;
    }
```

  It does not call `setProviderProbe(undefined)`. Opening the dialog already clears the probe (`openEditProviderDialog`, `:1286`), and an edit of the address clears it through `updateProviderDraft` (`:1421-1425`). `providerEditIndex` joins the effect's dependency list at `:1577`. `isLocalAgentLoginDraft` is already imported there, because the next branch uses it.
- Changes, `ProviderConnectionStatusPanel`. `protocolDescription` gains one case after the `notProbed` case and before the `protocolDetected` case. When `localAgentImport && !probe` it is `LLMR has not asked this provider which protocols it supports.` The title and the state are not changed.
- Changes, the picker call at `:2386`. `emptyCatalogText` becomes the Claude sentence when `claudeLoginProvider` is true, else `LLMR has not asked this provider for a model list. Refresh the list to ask, or add model IDs with Custom model.` when `localAgentImport && !probe`, else `undefined`.
- Both new sentences depend on `probe` alone, so they also show for an add draft in the short time before its first probe starts. They show too after a probe that ran and failed, because the probe state is cleared on an error (`App.tsx:1476-1480`, `:1557-1561`) and for Codex with no `probeLocalAgentProvider` (`:1455-1458`), all read by the audit. There "has not asked" is not exact: LLMR asked and got no answer, and the error line above the pane says so. The plan author leaves the wording as it is, and it can change in review. After a Refresh that returns a result, the old sentences return and are true.
- Not changed: `refreshProviderModels`, `checkProviderDraft`, the branch at `:1499`, `probeGatewayProvider` and every core file.

- [ ] **Step 1: Write the failing tests.**
  - Component, `provider-dialog-local-agent.test.tsx`: `a local login provider that was not asked says so`. The draft and the props of the file's test `a Codex login provider keeps its heading, its connection check and its model refresh`.

```ts
assert.match(html, /LLMR has not asked this provider which protocols it supports\./);
assert.match(html, /LLMR has not asked this provider for a model list\. Refresh the list to ask/);
assert.doesNotMatch(html, /Choose a provider endpoint/);
assert.doesNotMatch(html, /did not return a model list/);
const asked = render(draft, {
  onCheck: async () => undefined,
  onRefreshModels: async () => undefined,
  probe: { models: [], normalizedBaseUrl: draft.baseUrl, protocols: [] },
  providerPlugins: [{ key: "llmr-local-agent-codex-codex-oauth", providerName: "Codex" }]
});
assert.match(asked, /did not return a model list/);
assert.doesNotMatch(asked, /has not asked this provider/);
```

  - In the same file, in `a Codex login provider keeps its heading, its connection check and its model refresh`, the last assertion becomes `assert.match(html, /LLMR has not asked this provider for a model list\./);`. Its render holds no probe, so it shows the new sentence.
  - End to end, `tests/e2e/local-agent-login-import.spec.ts`. Two tests and two helpers. The saved providers point at a loopback port nothing listens on and carry an icon, so the icon effect is quiet when the dialog opens. Editing the address clears the icon (`components/providers.tsx:2309`), and core's icon lookup has no rule that leaves a loopback address alone (`providers/icons.ts:45-61`, read), so the first test answers the icon RPC itself. Its route is registered after `mockLocalAgentRpc`, because Playwright asks the newest route first.

```ts
const standInIcon = "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%2F%3E";

async function openSavedProviderEditDialog(page: Page, current: CliWebRuntime, name: string, apiKey: string) {
  await page.goto(`${current.baseUrl}/#llmr_web_token=${encodeURIComponent(current.token)}`);
  await waitForBridge(page);
  await page.evaluate(async (provider) => {
    const config = await window.llmr!.getConfig();
    config.Providers = [provider];
    await window.llmr!.saveConfig(config);
    await window.llmr!.setOnboardingFinished?.();
  }, { api_base_url: "http://127.0.0.1:9/v1", api_key: apiKey, icon: standInIcon, models: ["stand-in-model"], name, type: "openai_chat_completions" });
  await page.reload();
  await waitForBridge(page);
  await page.getByRole("button", { name: "Providers", exact: true }).click();
  await page.locator(`button[aria-label="Edit ${name}"]:visible`).first().click();
  return page.getByRole("dialog");
}

async function answerIconRpc(page: Page): Promise<void> {
  await page.route("**/api/llmr/rpc", async (route) => {
    const payload = route.request().postDataJSON() as { method?: string } | undefined;
    if (payload?.method === "detectProviderIcon") {
      await route.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true, value: {} }) });
      return;
    }
    await route.fallback();
  });
}

test("the edit dialog sends no probe for a saved local login provider", async ({ page }) => {
  const probeRequests: Array<{ apiKey?: string; providerPlugins?: unknown[] }> = [];
  await mockLocalAgentRpc(page, probeRequests);
  await answerIconRpc(page);
  const dialog = await openSavedProviderEditDialog(page, requireRuntime(), "Stand-in login", localAgentProviderApiKey);
  await expect(dialog.getByText("Signed in with your local agent")).toBeVisible();
  await expect(dialog.getByText("LLMR has not asked this provider which protocols it supports.")).toBeVisible();
  await page.waitForTimeout(1000);
  expect(probeRequests.length).toBe(0);
  await dialog.getByLabel(/^API endpoint/).fill("http://127.0.0.1:10/v1");
  await page.waitForTimeout(1000);
  expect(probeRequests.length).toBe(0);
});

test("the edit dialog still probes a saved provider that has its own key", async ({ page }) => {
  const probeRequests: Array<{ apiKey?: string; providerPlugins?: unknown[] }> = [];
  await mockLocalAgentRpc(page, probeRequests);
  await openSavedProviderEditDialog(page, requireRuntime(), "Stand-in key", "sk-stand-in-0001");
  await expect.poll(() => probeRequests.length).toBeGreaterThan(0);
});
```

    The recorder counts calls of the `probeProviderCandidates` RPC, one per probe run. Each run is the 12 requests the VM pass saw. The lengths are compared, so a failure prints a number. The second test is the control. It passes today and fails under a condition that skips every edit draft.
- [ ] **Step 2: Run them and watch them fail.** `node build/test.mjs ui && node --test .test-dist/ui/test/component/provider-dialog-local-agent.test.js`. Expected, read from today's code and not run. The new component test fails at its first assertion, and the Codex test fails at its changed last assertion, because neither new sentence exists. Then `npm run build:assets && npx playwright test tests/e2e/local-agent-login-import.spec.ts`, and `git checkout -- packages/core/models.json packages/ui/src/generated`. Expected, inferred and not run. The first new test stops at "LLMR has not asked this provider which protocols it supports.", which today's page does not show. With that line removed it would stop at the first count with 1 or more, because the mocked result changes the protocol and the effect then runs again. The control passes. If the control fails on today's code, a selector or the fixture is wrong. Fix the test before any source change and say what differed.
- [ ] **Step 3: Implement** as Interfaces says.
- [ ] **Step 4: Run the tests, then `npm run test:ui` and the end-to-end spec.** Expected: PASS, with the spec's five existing tests unchanged and green. Smallest mutations caught. Dropping `providerEditIndex !== undefined` from the condition leaves the tests of this task green, so read the condition in review. It is the difference between this task and a change to the Add flow. Dropping `isLocalAgentLoginDraft` from the condition fails the control. Putting the condition into the branch at `:1499` passes every test here and wipes a Refresh result when that result changes the draft's protocol, which no test here reaches.
- [ ] **Step 5: Run the gates.** `npm run typecheck`, `npm run lint`, `npm run test:architecture`.
- [ ] **Step 6: Commit.** `fix(ui): send no automatic probe for a saved local login provider in the edit dialog`

### Task 10: Refresh and Check use the saved login only for the saved address (question 5, the condition on Refresh and Check)

**Merged, 2026-11-25: PR 157, `3aef9d00`, batch 2.** Three changes from its review. A saved provider finds its login by its saved names only, so a renamed draft cannot borrow another provider's login. Check on a changed address shows the message and opens no check dialog, in the provider dialog and in onboarding. The address comparison keeps path case, so `/V1` and `/v1` differ.

It follows Task 9 on the branch and uses the same shared file.

In the edit dialog of a provider that has a saved local login, Refresh and Check Connection send nothing while the address in the dialog differs from the saved one. The dialog says "Save the new address to check it with your local login." With the saved address in the dialog, both work as today. A provider that is being added is never blocked.

**Evidence.** Refresh and Check resolve the plugins of a local-login draft with `providerConnectivityProviderPlugins` (`App.tsx:1633`, `:1684`), which matches a plugin by name, id and protocol and never by address (`shared/providers.ts:806-823`, `:846-912`, read). A core run with `fetch` stubbed showed that a plugin's token goes to whatever address the candidate holds (question 5, third round). VM pass, 2026-11-24: with the address edited in the dialog and not saved, Refresh sent 12 requests and Check Connection sent 22 to the unsaved address.

**Why the action is blocked and not run without the login.** Two behaviours were weighed.

- (i) Block the action and show the text. Written here.
- (ii) Run it with no plugins. The probe then sends the placeholder key to the new address, 12 requests for Refresh and 22 for Check, and every one is answered as unauthorized. The probe marks a protocol supported on a 401, and Refresh applies its result to the draft (`App.tsx:1650-1658`), so an answer that proves nothing could change the draft's protocols. Check would report "HTTP 401" for an address that may be fine. The user would see a failure and no reason.

With (i) nothing leaves the machine and the dialog says what to do. It blocks one fair case, a provider moved to a new address and checked before the save. The save is one click away, and the check works after it.

**Where the text shows.** `setProviderProbeError` puts it in the form's alert (`components/providers.tsx:2644`), as the other early returns of both functions do ("No endpoint candidates available.", "Select or enter at least one model."). Check Connection first opens its confirmation dialog, and a blocked check returns the empty report, so that dialog shows 0 available and 0 unavailable while the alert is in the form behind it (read, `:3773-3780`, `:3874-3884`). That is how the two existing early returns of Check look today. Hiding the button while the address differs would read better and needs a new prop on the panel. It is not in this task.

**Files:**
- Modify: `packages/ui/src/pages/home/shared/providers.ts`
- Modify: `packages/ui/src/pages/home/App.tsx` (`refreshProviderModels` `:1579-1674`, `checkProviderDraft` `:1676-1700`)
- Test: `packages/ui/test/unit/provider-setup-steps.test.ts`
- Test: `tests/e2e/local-agent-login-import.spec.ts`

**Interfaces:**
- Produces, in `shared/providers.ts`, after `providerConnectivityProviderPlugins`: `export function savedLoginAddressChanged(draft: AddProviderDraft, providerPlugins: unknown[] | undefined, existingProvider?: GatewayProviderConfig): boolean`. It is true when all four hold.
  1. `existingProvider` is defined. A provider being added has no saved address, so it is never blocked.
  2. `draft.providerPlugins.length === 0`. A draft with plugins of its own is an import, and those are not the saved login.
  3. `providerConnectivityProviderPlugins(draft, providerPlugins, existingProvider).length > 0`. With no saved login there is nothing to guard.
  4. `normalizeProviderBaseUrl(draft.baseUrl).toLowerCase() !== normalizeProviderBaseUrl(providerBaseUrl(existingProvider)).toLowerCase()`. Both names are already imported in the file (`normalizeProviderBaseUrl` at `:49`, `providerBaseUrl` from `./common` at `:58`, used at `:568`). The private `providerModelSourceMatches` (`:2363-2367`) makes the same comparison and is not reused, because it calls two empty addresses different.
- Produces, in `shared/providers.ts`: `export const savedLoginAddressChangedMessage = "Save the new address to check it with your local login.";`
- Changes, `refreshProviderModels`. After the `window.llmr` check at `:1583-1586` and before the request ids change at `:1588`:

```ts
    if (savedLoginAddressChanged(providerDraft, draftConfig.providerPlugins, providerEditIndex === undefined ? undefined : draftConfig.Providers[providerEditIndex])) {
      setProviderProbeError(savedLoginAddressChangedMessage);
      return;
    }
```

  The `existingProvider` constant at `:1591` moves above this check and is passed in place of the inline expression.
- Changes, `checkProviderDraft`. After `existingProvider` is read at `:1683` and before `setProviderProbeError("")` at `:1692`:

```ts
    if (savedLoginAddressChanged(providerDraft, draftConfig.providerPlugins, existingProvider)) {
      setProviderProbeError(savedLoginAddressChangedMessage);
      return emptyReport;
    }
```

- The text goes away when the address is edited again. `updateProviderDraft` clears it on any change of the draft (`App.tsx:1412`, read), and the effect of Task 9 clears it again.
- **What this task does not do.** It does not change the gateway's own requests, which use the saved address and the live login. It does not change the automatic probe, which Task 9 settled. It does not guard an add draft from an import whose address is edited before the first save. Such a draft carries its own plugins, and nothing in the draft records the address the import gave it. It does not stop Refresh or Check from sending the placeholder key to an unsaved address for a provider that has no plugin entry, which is the provider the VM pass used. So the VM's counts of 12 and 22 for that provider do not change.

- [ ] **Step 1: Write the failing unit test** in `provider-setup-steps.test.ts`. Add `createProviderDraftFromProvider`, `savedLoginAddressChanged` and `savedLoginAddressChangedMessage` to the file's import from `@llmr/ui/pages/home/shared/providers`. Test `the saved login is used only while the draft keeps the saved address`.

```ts
const saved = { api_base_url: "http://127.0.0.1:8799/v1", api_key: localAgentProviderApiKey, id: "stand-in-login", models: ["stand-in-model"], name: "Stand-in login", type: "openai_chat_completions" as const };
const plugins = [{ key: "llmr-local-agent-stand-in-login-codex-oauth", providerName: "Stand-in login" }];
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
assert.equal(savedLoginAddressChangedMessage, "Save the new address to check it with your local login.");
```

    In order, the cases are the saved address, the same address with spaces, a moved address, a moved address on a renamed draft, no saved login, a key of the provider's own, a provider being added, and a draft with plugins of its own.
- [ ] **Step 2: Add the stubs.** In `shared/providers.ts`, the function with the body `return false;` and its three parameters prefixed with an underscore, and the constant with its text.
- [ ] **Step 3: Run it and watch it fail.** `node build/test.mjs ui && node --test --test-name-pattern="saved login is used only while" .test-dist/ui/test/unit/provider-setup-steps.test.js`. Expected: the build succeeds and the test fails at its third assertion, because the stub returns `false` (inferred from the stub).
- [ ] **Step 4: Give the function its body and add the two checks** in `App.tsx` as Interfaces says.
- [ ] **Step 5: Run the test, then `npm run test:ui`.** Expected: PASS. Smallest mutations caught. Comparing the raw strings fails the second assertion. Leaving out condition 3 fails the fifth and the sixth. Leaving out condition 1 throws on the seventh. Leaving out condition 2 fails the eighth assertion, because the draft's own plugins satisfy condition 3 (`providerConnectivityProviderPlugins` returns `draft.providerPlugins` first, `shared/providers.ts:811-813`).
- [ ] **Step 6: Add the end-to-end test** to `tests/e2e/local-agent-login-import.spec.ts`. No component test reaches the two functions of `App.tsx`. It uses `standInIcon` from Task 9 and its own route, which records the two RPCs that send requests and answers the icon RPC, so nothing leaves the page.

```ts
test("Refresh and Check send nothing while a saved local login provider's address is unsaved", async ({ page }) => {
  const current = requireRuntime();
  const sent: string[] = [];
  await page.route("**/api/llmr/rpc", async (route) => {
    const method = (route.request().postDataJSON() as { method?: string } | undefined)?.method ?? "";
    if (method === "probeProviderCandidates" || method === "checkProviderConnectivity") {
      sent.push(method);
      await route.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true, value: method === "probeProviderCandidates" ? probeResult : { failed: [], passed: [], results: [] } }) });
      return;
    }
    if (method === "detectProviderIcon") {
      await route.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true, value: {} }) });
      return;
    }
    await route.continue();
  });
  await page.goto(`${current.baseUrl}/#llmr_web_token=${encodeURIComponent(current.token)}`);
  await waitForBridge(page);
  await page.evaluate(async ({ apiKey, icon }) => {
    const config = await window.llmr!.getConfig();
    config.Providers = [{ api_base_url: "http://127.0.0.1:9/v1", api_key: apiKey, icon, models: ["stand-in-model"], name: "Stand-in login", type: "openai_chat_completions" }];
    config.providerPlugins = [{ key: "llmr-local-agent-stand-in-login-codex-oauth", providerName: "Stand-in login" }];
    await window.llmr!.saveConfig(config);
    await window.llmr!.setOnboardingFinished?.();
  }, { apiKey: localAgentProviderApiKey, icon: standInIcon });
  await page.reload();
  await waitForBridge(page);
  await page.getByRole("button", { name: "Providers", exact: true }).click();
  await page.locator('button[aria-label="Edit Stand-in login"]:visible').first().click();
  const dialog = page.getByRole("dialog").first();
  const blocked = dialog.getByText("Save the new address to check it with your local login.");
  await dialog.getByLabel(/^API endpoint/).fill("http://127.0.0.1:10/v1");
  await dialog.getByRole("button", { name: "Refresh provider models" }).click();
  await expect(blocked).toBeVisible();
  await dialog.getByRole("button", { name: "Check Connection" }).click();
  await page.getByRole("button", { name: "Start check" }).click();
  await expect(page.getByText("Check results")).toBeVisible();
  expect(sent.length).toBe(0);
  await page.getByRole("button", { name: "Close", exact: true }).last().click();
  await dialog.getByLabel(/^API endpoint/).fill("http://127.0.0.1:9/v1");
  await expect(blocked).toHaveCount(0);
  await dialog.getByRole("button", { name: "Refresh provider models" }).click();
  await expect.poll(() => sent.length).toBe(1);
});
```

    Run `npm run build:assets && npx playwright test tests/e2e/local-agent-login-import.spec.ts`, then `git checkout -- packages/core/models.json packages/ui/src/generated`. Expected: PASS. Nothing in this test was run. Four things in it are inferred and are the first to check if it stops early: that the web bridge keeps the made-up plugin entry through the save and the reload, as it kept the two Claude entries in Task 2's test, that `getByLabel("API endpoint")` finds the address field, that the two dialogs are told apart as written, and that the saved icon keeps the icon effect quiet before the address is edited. On today's code the test would stop at the blocked text, with one probe sent. With the check in `refreshProviderModels` alone it would fail at `expect(sent.length).toBe(0)` with 1, which is what pins the check in `checkProviderDraft`. If the page differs from this, stop and report what it shows.
- [ ] **Step 7: Run the gates.** `npm run typecheck`, `npm run lint`, `npm run test:architecture`.
- [ ] **Step 8: Commit.** `fix(ui): use a saved local login only for the saved address on Refresh and Check`

Then open PR 3. Before it: `npm run typecheck`, `npm run lint`, `npm run test:architecture`, `npm run test:ui`, and `tests/e2e/local-agent-login-import.spec.ts`. Say in the PR what Task 10 does not guard, in the words of its "What this task does not do".

---

## Checks this plan adds to Gate B

Gate B is the pass on the throwaway VM in the pass-through plan, with its checks B1 to B11. These join it. They run on the build that will ship. G2 repeats an item the pass-through plan already lists as open. On the VM, `<config dir>` is LLM Router's own data folder, `~/.llm-router` by default. A profile's settings file is `~/.claude/settings.json` for a system-default profile and `<config dir>/profiles/<profile id>/claude/settings.json` for any other.

| # | Check | Pass |
|---|---|---|
| G1 | A Claude-login profile with the default model set to `Claude Code API/claude-sonnet-5`, the one model the imported provider lists. Start Claude Code and send a prompt | The prompt is answered and Logs show provider `Claude Code API`. Write down what `/model`, `/status` and the status line show as the model, and any warning at start |
| G2 | The same with a model whose window makes LLM Router append `[1m]`. First add that model to the provider with Custom model. Read the profile's settings file first to confirm the suffix is there | Anthropic answers. If it refuses the id, record the status and the message. That result decides whether the suffix is removed for the pass-through provider, which is a new finding and not a task here |
| G3 | A shared-home Claude-login profile with no default model. Read its settings file and confirm it holds `"ANTHROPIC_MODEL": ""`, then start Claude Code | Claude Code starts on its own default model and the first request succeeds, as probe P8 showed without LLM Router. If it fails or names an empty model, record it. That is F-7 becoming a defect |
| G4 | A system-default Claude-login profile with no default model | `~/.claude/settings.json` has no `ANTHROPIC_MODEL` key. Claude Code starts on its own default and Logs show provider `Claude Code API` |
| G5 | A Claude-login profile whose default is another provider's model, and whose Opus field is another provider's model | The form shows both lines of Task 2. A new session's requests appear in Logs under that provider. Picking Opus with `/model` sends requests to the Opus field's provider. Picking another model from Claude Code's own list sends them to `Claude Code API`. Quit and start Claude Code again and write down which model the new session starts on |
| G6 | A fresh install. In onboarding, import only the Claude Code provider and go to "Connect agent" | The form shows the "Your only provider is Claude Code API" line and Next step is off. Before touching the toggle, pick Codex as the agent and confirm Next step stays off with the "Add another provider for this agent." line, then pick Claude Code again. A saved profile keeps Next step on, so this comes first. With the toggle on, onboarding finishes, and `claude -p "say ok"` is answered with provider `Claude Code API` in Logs |
| G7 | A new Claude-login profile with the default scope, "Only opened from LLMR", and shared home off. Open Claude Code from it | The form shows the "starts signed out" line. Write down what Claude Code shows before a login. After `/login` inside it, a prompt is answered with provider `Claude Code API`. This also shows for real what probe P7 shows with a stub |
| G8 | With `Claude Code API` as the first provider and one other provider, a Codex profile with an empty model | The card shows the other provider's model. Codex starts on it and is answered. Its model list does not offer a `Claude Code API` model |
| G9 | Turn the toggle on in a Claude Code profile, then switch the `Claude Code API` provider off and send a prompt | The form shows "No Claude Code API provider is on." and the card reads `Claude login, no Claude Code API provider`. Logs show the prompt under another provider or refused with LLM Router's own message, and never under `Claude Code API`. Write down which of the two |
| G10 | A Claude-login profile with an allowed model list that holds `Claude Code API/claude-sonnet-5`. Pick another Claude model with `/model` and send a prompt | The request is refused with "is not allowed for this profile", as F-17 found, and the form shows the line of Task 2, Step 8 under the toggle. Also write down whether a normal session shows refused background requests in Logs for a model that is not in the list |

## Release order

PR 146 merged before the pass-through plan's Gate B ran. So Gate B no longer gates a merge. It gates the release, and nothing ships until it has passed on the build that will ship (FU-13).

1. **The owner's answers.** Questions 1, 7 and 8 were answered on 2026-11-24 and nothing in PR 1 waits on him now. Questions 2, 3, 4, 5 and 9 were open then and gated no task of PR 1. Questions 2, 3 and 9 have since been settled by steps 4 and 6 below. Questions 4 and 5 were answered on 2026-11-24 and are Tasks 8 to 10, and the table under "Open with the owner" has their state.
2. **The isolated probe runs, on this Mac.** P1 to P7 of the pass-through plan, as its section "Isolated probe runs on this Mac" describes, and one new run. They use only the Claude Code binary, under `env -i` with a temporary home, a stub API on loopback and a stand-in `security`. LLM Router is not run. P8 is recorded as one more row of that section's table:

   | # | Run | What it settles |
   |---|---|---|
   | P8 | The fake login, the base URL and the custom header of P1, so the default is the subscription's and not an API key's. First a settings file passed with `--settings` whose `env` holds `"ANTHROPIC_MODEL": ""`. Then the same empty value in the process environment | Whether Claude Code starts on its own default model, and the model id the first request carries in each case. The docs sentences marked P8 in Task 6 wait on it |

   **Ran, 2026-11-24, on Claude Code 2.1.330.** The results are in the pass-through plan under "Isolated probe runs on this Mac", "Results". P8 passed. An empty `ANTHROPIC_MODEL`, in a settings file or in the process environment, starts Claude Code on its own default model, the same id a run with no `ANTHROPIC_MODEL` carries. So the sentences marked P8 in Task 6 can be written, and G3 still checks the same behind LLM Router. P6 showed that Claude Code sends no `[1m]` suffix in `-p` mode, which G2 checks with the real apps.

3. **PR 1**, Tasks 1 to 6. **Merged, 2026-11-24:** PR 147, squash `ac4cbede`. Four reviews found one important defect, a renamed `Claude Code API` provider whose edit dialog showed the wrong text, and nine smaller points. All ten were fixed on the branch before the merge. As built, the Verify step is not marked done for this provider, **Default model** reads Required when the profile has an allowed model list, the two save errors read "This profile needs an enabled provider model it can use before it can be saved.", and the docs say the profile's key ends only after LLMR has restored the profile's settings.
4. **PR 2**, Task 7. Recommended before Gate B, because it changes a restore and B7 should run on the build that ships. This is question 9. **Merged, 2026-11-24:** PR 148, squash `de4554e5`, scoped to Claude Code only (question 3, answer (a)). Its review found that a backup written before the change, of a file that held only LLMR's content, counts as the user's, so pruning never removes it and a restore still picks it. No release wrote such a copy. Reading the key line as LLMR's own in the restore check is Task 3 of the backlog restore plan. **Corrected, 2026-11-24:** that task's text holds nothing on backups or the key line (read). The case cannot occur in a released build, because PR 146 and PR 148 both shipped first in 9.0.0, so no release wrote a backup with the key line. Nothing is owed for it.
5. **Gate B on the build that will ship.** B1 to B11 and G1 to G10. A G2 failure adds a task before the release. **Not run before the release.** On 2026-11-24 the owner had 9.0.0 released ahead of Gate B, which overrides FU-13. Gate B now runs on the released 9.0.0 build, and a failure is a fix in a later release.
6. **The version (question 2) and the release.** **Released, 2026-11-24:** v9.0.0, commit `4d91b833`, with PRs 146, 147 and 148. The owner chose 9.0.0 (question 2, answer (a)).
7. **The owner's local steps** of the pass-through plan. Step 3 before the release is installed on his Mac, then step 2. Step 1 at any time.
8. **PR 3**, Tasks 8 to 10. Written on 2026-11-24 after the VM pass on the released 9.0.0. It waits on no question. It ships in a release after 9.0.0, and the merge and that release need the owner's word.

| Waits | On |
|---|---|
| The docs sentences marked P8 in Task 6, Steps 1 and 2 | Probe P8 |
| A docs sentence on what a signed-out Claude Code shows | Probes P4 and P7, then G7. No task here writes one |
| Task 7's scope | Question 3 |
| Whether PR 2 merges before Gate B | Question 9 |
| The release | Gate B, question 2 |

## Open with the owner

**Researched again on 2026-11-24, and two recommendations changed.** VP-3: bring the app forward through `NSRunningApplication` by process id, which sends no Apple Event, in place of the usage string, the skipped activation and the docs line. VP-9: the placeholder key and a login behind it, which is a plugin of the draft's own, Codex's default address or a matching plugin of the config. VP-7 and VP-8 stand. The tasks are in [`2026-11-24-vm-pass-findings.md`](2026-11-24-vm-pass-findings.md) **Answered, 2026-11-24: the owner accepted all four as revised.** Building needs his word. Its Task 4 is VP-9, built in PR 3 between Tasks 8 and 9 here, and it changes Task 9's condition and one fixture. The paragraph below is the first recommendation, kept as written.

**New on 2026-11-24, not answered.** The VM pass left four findings in this plan's area with no task. The research and a recommendation for each are in [`2026-11-24-decisions-vm-pass.md`](../../research/completed/2026-11-24-decisions-vm-pass.md), under "Decisions for the owner". VP-3, the macOS prompt for System Events on an app-profile open: add a usage string, skip the activation right after a fresh Claude Desktop launch, and add a docs line. VP-9, a provider whose key is the placeholder typed by hand shown as a local login: decide by a matching plugin, and only inside PR 3, where it changes Task 9's condition. VP-7, the settings file's mode going from 644 to 600: leave it and add a docs line. VP-8, backups that pile up: fold into the restore plan's fix round. If the owner accepts VP-3 or VP-9, the tasks are written into PR 3 and audited before it is built.

Where the nine questions stand on 2026-11-24, after the release and three research rounds. **On 2026-11-24 the owner accepted the recommendations of rows 4, 5 and 8**, so no question is open. He then ran a pass on his disposable VM with the released app, so that the task text rests on what the real app does. Rows 4 and 5 are now Tasks 8, 9 and 10 under "PR 3". Row 8 builds nothing. The scripts for that pass are outside the repo. The detail and the evidence are under each question below.

| # | Question | State | Recommended now | How it was checked | What a yes builds |
|---|---|---|---|---|---|
| 1 | Drop the stored `auth` block on load | Answered (a) | | | Built in PR 147 |
| 2 | The version | Answered (a), 9.0.0 | | | Released |
| 3 | The other agents' backups | Answered (a) | | | Built in PR 148 |
| 4 | A linked `settings.json` | Answered, as recommended | (d) a docs sentence, with (f) five more words in the form's own sentence. The third round dropped (e), which no surface shows | What the write does to a link ran. The rest was read | Task 8. Two docs sentences, the form's own sentence, and one more sentence in the System default hint. The three things the run showed do no harm and have no task |
| 5 | The automatic probe and the placeholder key | Answered, as recommended | (b) for the automatic probe, and a base-URL condition on Refresh and Check. The third round changed this from (c) | Today's probe ran for Grok. A run with a stubbed `fetch` showed the plugin's token goes to whatever URL the draft holds. The rest was read | Task 9 for the automatic probe, with two sentences of the dialog changed so that they stay true. Task 10 for Refresh and Check, which blocks the action and says why |
| 6 | How much the record says about backups | Answered (a) | | | Nothing |
| 7 | The pass-through provider as the only provider | Answered (a), then (b) | | | Built in PR 147 |
| 8 | The allowed model list in Claude login mode | Answered (c), and neither later idea is built | Build neither (a) nor (d) | Claude Code 2.1.330 ran in a temporary home. Its docs and the gateway's checks were read | Nothing. One more sentence in the form and a hint for `availableModels` are optional and have no task |
| 9 | PR 2 in the same release | Settled by the release | | | PR 148 shipped in 9.0.0 |

1. **Is removing, on load, data that only one earlier version wrote migration code?** FU-3 removes the stored `auth` block on load and FU-4 leaves the dead account connector on load, so the two apply different standards to the same kind of change. The record's F-2 gives the precedent for and against, and the manual step that already clears the block. Options: (a) build Task 1. (b) Drop Task 1 and rely on the remove-and-add step. Five texts then stay untrue for an upgraded config until that step is done, and the README note gains a sentence that tells every upgrader to do it. Task 1 lists both. (c) Build Task 1 and also drop the dead connector on load, so both are treated the same way. That needs a short revision of this plan first. Recommended: (a), and the plan is written for it. The first audit and the design review leaned to (b), because the project has one install and a written step already covers it. The design review added that (c) is the consistent answer if the public 8.x releases count as having users. Those views are recorded for the owner and are not a second recommendation. **Answered, 2026-11-24: (a).** Before answering, the owner asked for more research. It read the pre-PR code and found that the import stored only the access token of the day of the import and no refresh token, and that neither option clears the database file's free pages.
2. **Which version carries PR 146?** Options: (a) 9.0.0, which the project's practice implies, because the change is a `feat!` that removes a feature and needs a user action, as 5.0 and 7.0 did. (b) 8.2.0, with 6.1 and 7.2 as precedents for a minor that carried a README upgrade note. Recommended: (a). No task waits. Task 6 writes "Upgrading from 8.x", which is true for either. The release waits. **Answered, 2026-11-24: (a).** The owner chose 9.0.0, as "Release order", step 6 records.
3. **Should the other agents' backups change too?** The backups of Pi, OpenCode, Kilo and ZCode hold the profile key the same way. Options: (a) Claude Code only, as Task 7 is written, and leave the others to Tasks 6 to 8 of the backlog restore plan. (b) Add the four to Task 7 through the same `contentForBackup` option, with one "which line is LLM Router's" rule each. (c) Leave all backups as they are and drop Task 7. (d) In `backupCurrentFile`, blank the pattern `backup-files.ts` already has (`profileTokenPattern`, `:61`), as `saveRemovedConfigCopy` does. That is a few lines, it covers every agent, and no restore picks a different snapshot. The record's F-5 options table gives its limits, which were read and not run. Task 7's fixtures would need keys of the generated form, and the `{"env":{}}` result of Task 7, Step 1 stays. Recommended: (a) now, and (d) in place of (b) if the owner wants the four covered before the restore plan is built. Task 7 waits on this only if the answer is (b), (c) or (d). **Answered, 2026-11-24: (a).** PR 148 was scoped to Claude Code only, as "Release order", step 4 records.
4. **Should LLM Router say anything when `settings.json` is a link into another folder (F-8)?** Options: (a) nothing in code, and tell the dotfiles and claude-multipass sessions, which the pass-through plan's local step 3 already does. (b) One sentence in the form when the settings file is a link. (c) Refuse Claude login mode for a linked file. Recommended: (a). No task waits.
   **Checked by a run, 2026-11-24** (a throwaway test in a temporary home, deleted afterwards). In Claude login mode the key line lands in the link's target and the link is kept. In key mode the target gets the helper's path and no key. A shared-home profile writes its own settings file under LLM Router's folder and touches neither the link nor its target. So one more option exists: (d) nothing in code, and the docs tell a person whose `settings.json` is a link to use a shared-home profile. Recommended now: (d). The run also showed three things this question did not ask about. The target's file mode goes from 644 to 600 and a restore does not put it back. The switch-off message says it found nothing to restore and left the file unchanged, after it rewrote the file. A shared-home profile's own settings file still held the key line after the switch-off, and the test removed it before a later cleanup could be seen. None has a task yet.
   **Second research round, 2026-11-24**, read at `1d3c1d46` and not run. Recommended now: (d), and one more option with it, (e) the apply says so. When the mode is Claude login and the settings file is a link, the status message `applyClaudeCodeProfile` returns gains one sentence that names the file the key line went into (after the write at `profiles/service.ts:604`). That is about five lines in core and one test, and no UI change. The form cannot do it without a new field from core, because the UI cannot tell a link from a file. The reason: a docs sentence does not reach a person who does not know the file is a link. Linked settings files are a real setup. Claude Code's changelog has several fixes for them, and one names nix home-manager and stow (`~/.claude-code-docs/cache/claude-code__changelog.md:6661`). The key is a full gateway key while the profile is on, not a pass-through-only one: a request that names another provider's model is routed as an ordinary request (`claude-login-pass-through.ts:28-39`, read by the session). It is removed from the store when the profile is switched off (`profiles/service.ts:274`, `profiles/api-key.ts:81-95`). The docs sentence belongs in `docs/src/content/docs/en/configuration/profiles.md`, near line 61. The three things the run showed, each confirmed by reading and none run again: the file mode is not recorded at takeover, so a restore cannot put it back (`profiles/service.ts:2804`, `:3163`, `backup-files.ts:58`). The message comes from the second of two passes over the same file, which finds it already clean (`profiles/service.ts:3590`, `:3798`, inferred). A profile with its own settings file returns before any write on switch-off (`profiles/service.ts:3158-3160`). Each is a small fix with a test, and none has a task yet.
   **Third research round, 2026-11-24**, read at `1443952b` and not run. Recommended now: (d), with (f) in place of (e). Option (e) reaches no one. The desktop and web save handlers log an apply result only when it failed (`electron/src/main/ipc.ts:460-466`, read by the session; `management-server.ts:638-641`), the CLI drops the result, a launch warns only on a failure (`launch-service.ts:160-164`), and no page reads the result's messages. The sentences that message holds today are unseen for the same reason. No type that reaches the UI carries the settings file's path. Option (f): the form's sentence under the toggle, "The gateway key is written to the settings file of this profile." (`components/profiles.tsx:920`, read by the session), gains "or to the file it links to". It is text only and is shown to everyone who turns the mode on. The three things the first run showed were looked at for harm, and none was found. The file mode is the only one that touches a file outside LLM Router's folder, and the owner can still read the file. The key line left in a shared-home profile's file holds a key that is no longer stored, and a new key is made when the profile is switched on again (`profiles/api-key.ts:62-66`, `:81-95`). The wrong message is an OK status, which no surface shows. Recommended: no task for any of the three now.
5. **Should the edit dialog stop probing the other local-login providers with the placeholder key (F-9)?** Options: (a) leave it until someone runs it and sees what each provider answers. (b) Skip the automatic probe for every local-login edit draft. Recommended: (a), because (b) also removes the model discovery those providers rely on. No task waits.
   **Checked by a run, 2026-11-24** (a throwaway core test against a loopback server standing in for the provider's host, deleted afterwards). With the edit draft's arguments for a saved Grok provider, the automatic probe sent 11 requests, each with the placeholder as the bearer token, found no model and marked all 7 protocols supported on a 401. With the plugins Refresh and Check resolve (`providerConnectivityProviderPlugins`, `App.tsx:1629`), the same call sent the saved login and found the model in 8 requests. So the reason given for (a) does not hold: an edit draft starts with an empty plugin list (`shared/providers.ts:798`), and the automatic probe finds no model for these providers today. One more option exists: (c) the automatic probe sends the resolved plugins, as Refresh and Check do. Recommended now: (c). Codex at its default address takes another path and is not affected (read). The models request in the Gemini form put the placeholder in its query string even with the plugins sent (run). Only Grok was run. Kimi, OpenCode and ZCode were read.
   **Second research round, 2026-11-24**, read at `1d3c1d46` and not run. Recommended now: (c) with one condition. The automatic probe sends the resolved plugins only while the draft's base URL, normalized, is the saved provider's. Otherwise it sends none, as today. The reason: the automatic probe runs again 350 ms after any change of the draft's base URL (`App.tsx:1523`, `:1577`), its candidates come from that URL, and `providerConnectivityProviderPlugins` matches a plugin by name, id and protocol and never by URL (`shared/providers.ts:818`, `:846-857`). So (c) as first written would send the saved login to the URL in the draft while it is being edited. For a Codex draft whose URL has left the default, the probe reads the Codex login for any URL once the plugin is in the list (`providers/probe.ts:1009-1011`). All read by the session. Refresh and Check resolve the plugins for the draft's URL today, on a click (`App.tsx:1633`, `:1684`, read by the researcher), and the same condition should cover them in the same change. The effect's dependency list gains `draftConfig.providerPlugins` and `providerEditIndex`. Tests in reach: `providers.test.ts` for the resolver, `tests/e2e/local-agent-login-import.spec.ts`, which records each probe's plugins, and `provider-probe.test.mjs` for core. No test covers the automatic probe after a URL edit. Two smaller points, each its own change. Marking a protocol supported on a 401 is intended and a test pins it (`provider-probe.test.mjs:74-79`), so it stays. `withGeminiKey` puts the placeholder into the query string (`providers/probe.ts:1439-1447`), and one line can skip it when the key is the placeholder. Not checked: whether a stored Grok or Kimi token has expired by the time of an edit, in which case the probe with plugins also finds no model. A run that would settle the main point: the loopback core test with a Grok plugin and candidates at a second loopback port, checking what that port receives.
   **Third research round, 2026-11-24.** Recommended now: (b) for the automatic probe, and the base-URL condition on Refresh and Check only. **That run was done** (a throwaway core test with `fetch` stubbed, no network, deleted afterwards): `probeGatewayProviderCandidates` in `models` mode, one candidate at a loopback URL the plugin was never saved for. With a plugin whose `auth` carries a made-up bearer token, all 7 requests carried that token. With no plugin they carried the placeholder. In both, the placeholder was also sent as `x-api-key` and as `?key=`. So option (c) without the condition does what the second round read. The rest was read at `1443952b`. Option (c) helps Grok and Kimi only while the token stored at import is still valid: the probe uses the plugin's stored `auth` (`providers/probe.ts:919-936`, read by the session), and the running gateway reads the live token for each request and does not store it (`gateway/core-runtime/local-agent-auth-provider-hook.ts:114-124`, read by the session). So the reason for (c), models on open, holds only some of the time, and (b) costs the user nothing the automatic probe gives today. With no probe result the dialog shows what it shows after today's empty result: Save depends on the name, the URL and the models (`App.tsx:761-763`), the protocol row reads "Local login provider", and the saved models stay in the list (read by the researcher). The change for (b) is one more condition in the branch that already clears the probe state (`App.tsx:1498`): a local-login draft with no plugins of its own. An add draft from an import carries its plugins and keeps its probe. One e2e test opens the edit dialog and expects no probe request. On Refresh and Check: the confirm step before Check only limits the check to the picked models (`components/providers.tsx:3773-3780`) and Refresh has none, so the condition is new there. It blocks one fair case, a provider moved to a new URL and checked before the save, and the text for it is "Save the new address to check it with your local login." If models on open are wanted later, the fix is for the probe to read the live Grok and Kimi tokens as it does for Codex, which is not (c). Not checked: whether a save after today's empty result can move a saved capability's URL (`shared/providers.ts:2002-2021`), which (b) would also remove.
6. **Should the record say less about which backup copies hold a key that is still in use?** Options: (a) keep its F-5 table and its "What limits it" paragraph, because Task 7 and its limits cannot be reviewed without them. (b) Shorten both to "a copy can hold the key line" and keep the detail in a private note. Recommended: (a). With (b), Task 6, Step 2 writes one sentence where it has three. No task waits. **Answered, 2026-11-23: (a).** The owner had the record pushed as written.
7. **What should happen when the only provider is the pass-through one?** Answered on 2026-11-24, as each part says below.
   - **A new Claude Code profile, in onboarding or from Add profile.** PT-2 says nothing switches the mode on, and a new profile starts with the toggle off, so a person whose only provider is the Claude import reaches a profile step that cannot be finished as it stands. Options: (a) keep the toggle off and show the line "Your only provider is Claude Code API. Turn on Sign in with my Claude login to use it, or add another provider." (b) Start a new Claude Code profile with the toggle on when every enabled provider is the pass-through one. That is one click fewer, and it is an exception to PT-2 that only the owner can make. (c) Do not let the provider step count the Claude import alone as enough. Recommended: (a).
   - **A profile of another agent.** Onboarding lets a person pick another agent. With the pass-through provider alone, a Codex, Pi, Grok, OpenCode, Kilo, ZCode or Workbuddy profile can still be saved with an empty model, because the new line is text only and the submit check counts the pass-through provider (`App.tsx:765-767`, read). Its requests then fail as an unknown model. Options: (a) leave the submit check as it is. The form says "Add another provider for this agent." and the profile saves. (b) Refuse the save until the profile has a provider it can use, which is what the form already does when there is no provider at all. Task 3, Step 7 specifies it. The plan first recommended (a). After the research of 2026-11-24 the session recommended (b), because Task 4 leaves such a profile with no model it can use and the form already refuses the no-provider case.
   - **Answered, 2026-11-24: (a) for the first part and (b) for the second.** Task 3, Step 7 builds (b).
8. **What should an allowed model list do in Claude login mode (F-17)?** With a list set, Claude Code's own `/model` picks that are not in the list are refused with "is not allowed for this profile" (ran (review round)). The list picker offers only models a provider lists, and the imported provider lists one. Options: (a) the list does not apply to a request the pass-through rule routes. That is a core change in at least four places, the two `profileDeniedModel` functions (`gateway/request/pipeline.ts:1402`, `gateway/core-runtime/router-plugin.ts:1136`) and the two `count_tokens` checks (`gateway/http/request-handler.ts:273`, `router-plugin.ts:368`), and it needs its own tests. `isModelAllowedForProfile` has more callers, which build route and model lists (`gateway/llm-router-plugin.ts:1030`, `gateway/features/model-discovery.ts:169`, `:256`, `:315`) and were not traced. (b) The list must name the models. Nothing changes, and the docs say that a model is added to the provider with Custom model and then to the list. (c) The form says what happens, as Task 2, Step 8 is written. (d) Write the profile's list into Claude Code's own `availableModels` setting, which Claude Code reads from any settings file and uses to hide and reject models (`~/.claude-code-docs/cache/claude-code__model-config.md:259-300`, read, 2026-11-24). Not designed and not run. Recommended: (c) for this release, because it is text only and true, and (a) or (d) later if the owner wants the picks to work. **Answered, 2026-11-24: (c), with the line widened** to every model Claude Code uses, after a run showed the list also refuses Claude Code's own default model. Task 2, Step 8 has the text.
   **Researched again, 2026-11-24.** Recommended now: build neither (a) nor (d), and keep (c). A request this mode routes is paid for by the caller's own Claude plan, and a caller with no login is refused, so the list guards no cost of the owner's (read). (a) is smaller than stated above: the two `profileDeniedModel` functions and the two `count_tokens` checks, and the callers that were not traced only build model lists (read, not re-traced). (d) needs no new code, because the profile's Claude settings editor already offers `availableModels` and `enforceAvailableModels`. Runs of Claude Code 2.1.330 in a temporary home against a stub showed how that setting meets the model LLM Router writes. With `availableModels: ["claude-sonnet-5"]` in the user settings file and `ANTHROPIC_MODEL` set to `Claude Code API/claude-sonnet-5`, Claude Code printed that the model is restricted and sent `claude-opus-5-5`. With `enforceAvailableModels` added it sent `claude-sonnet-5`. With `availableModels: ["sonnet"]` it sent the model as set. So a full model id in that setting replaces the profile's model today, and an alias does not. This first read "The docs do not say so yet", which was wrong: the docs say a blocked `ANTHROPIC_MODEL` is replaced at startup and that provider prefixes are not stripped (`claude-code__model-config.md:290`, `:1064`, read by the session, 2026-11-24). LLM Router writes the model with its provider's name in front (`agents/claude-code/environment.ts:88-90`), so a bare id in the list cannot match it. The changelog has no `availableModels` entry after 2.1.330. Lists from several settings files are combined (`claude-code__settings.md:226`, read), so a project file can widen a list LLM Router wrote, which is one more reason against (d).
   **Second research round, 2026-11-24**, read at `1d3c1d46` and not run. The recommendation holds. Three additions. The profile's list still guards a request that names another provider's model, which this mode routes as an ordinary request, so (c) keeps a real guard, and (a), if it is ever built, must exempt only the requests this mode routes. The replacement above is not limited to Claude login mode: every Claude Code profile gets a model with its provider's name in front, so a bare id in the settings editor's `availableModels` (`packages/ui/src/generated/claude-code-config-options.json:403`) replaces the model of any profile (inferred). A hint in the form or a docs line would cover it, and neither has a task. The form text of Task 2, Step 8 (`components/profiles.tsx:927-928`) is true and gives no way out. One more sentence would: clear the list, or add the models to the provider as custom models and then to the list. Not run: whether an `availableModels` entry in the full `Provider/model` form keeps the profile's model, which the note at `:1064` suggests. One isolated run of Claude Code would settle it.
9. **Does PR 2 ship in the same release?** FU-7 first had the release ship with the backups as they are. Options: (a) PR 2 merges before Gate B and ships with PR 1, so B7 runs once, on the build that ships. (b) The release goes out without PR 2, and PR 2 gets its own pass of B7 on the VM before the release after it. Recommended: (a). Step 4 of "Release order" waits. **Settled by the release, 2026-11-24.** PR 148 merged and shipped in 9.0.0 with PR 147. Gate B did not run first, so B7 runs on the released build.

The account connector of F-10 has no question of its own. It is option (c) of question 1.

## Self-review

- **Coverage.** F-1 to F-5 and F-13 to F-18 each have a task or a step. Questions 1, 7 and 8 are answered and no step waits on them. F-7 is observed by P8 and G3 and is not closed. FU-1 to FU-13 each name a task or a section, and the owner's word of 2026-11-24 covers the ones PR 1 builds. FU-7 and question 9 are still his to confirm.
- **Steps.** Every test step gives a name, its assertions with real values and what joins the import line. Tasks 2, 3 and 5 add a stub before their first run. The Codex control of Task 5 passes before the change and says so. The text of Task 4's integration test was not run, though an apply of its profile was.
- **No step runs the app.** The two visual checks of the first plan are now end-to-end tests in a temporary home, and what needs the real apps is a Gate B row.
- **Names across tasks.** `isClaudeLoginProvider` takes a saved provider and comes from Task 2. `profileModelProviders` takes a profile draft and comes from Task 3. `isClaudeLoginProviderDraft` takes a provider draft and comes from Task 5. Core's `withoutClaudeLoginProviders` and `claudeLoginProviderNames` already exist.
- **Order.** Each commit of PR 1 is green alone. Task 3 uses Task 2's helper. Task 4 needs neither. Task 5 follows Task 2 in the same shared file. Task 6's text is true only after Tasks 2 to 5. Task 7 edits sentences Task 6 wrote. Task 1 can land at any place before Task 6.
- **Failure output.** No assertion compares a value that holds a key or a login through `assert.equal`.
- **PR 3.** Questions 4 and 5 and VM finding VP-1 each have a task. Every test step gives a name and its assertions with made-up values on loopback addresses. Task 10 adds a stub before its first run. Tasks 8 and 9 import nothing new, so they need none. `savedLoginAddressChanged` takes a provider draft, the config's plugin list and the saved provider, in the order `providerConnectivityProviderPlugins` and `isClaudeLoginProviderDraft` take them. Task 10's end-to-end test relies on Task 9, because without it the edit of the address would start a probe. Each commit is green alone in the order 8, 9, 10. No new text names a provider host, and the only key in a test is the placeholder or a made-up string.

## Not verified

The spec's "Not verified" list applies in full. This list holds only what is the plan's own.

- The form, card and dialog changes themselves. The new unit tests ran against stand-ins for the planned helpers, not against changed components.
- The four end-to-end tests past the point where today's code stops them. Each ran on today's code up to a disabled button or its first new text (ran (second audit)).
- Task 4. The text of its integration test. The three private fallback copies, the Grok route target, Workbuddy's fallback, and the lists of Kilo, Pi, ZCode, OpenCode and Kimi, which were read and which no test here reaches. Whether the new import of a gateway module into `apply-support.ts`, `app-launch.ts` and the agent files makes an import cycle that matters at load, which `npm run test:core` would show.
- What the Grok route does with a request once the built-in rule does not apply.
- A Claude Desktop request that resolves to the default route target while the pass-through provider is first. `inferClaudeAppGatewayTargetModel` reads the unfiltered list (`agents/claude-app/gateway-routes.ts:43`), and no task here changes it.
- The discovery sentences of Task 6, Step 3. They rest on PT-2 and on the spec's reading of Claude Code's docs. LLM Router writes `CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY` into the settings file of a Claude-login profile (ran (second audit)), and probe P1, which shows what Claude Code does with it, has not run.
- The changes this plan leaves unspecified, which are answers (a) and (d) to question 8.
- Task 3, Step 7. Its helper, its test and the four changed lines of `App.tsx` were written after the audits of 2026-11-23 and have their own audit.
- Two backups made within the same millisecond get the same name (`backup-files.ts:9-12`), so a count of backups in Task 7's integration tests could come out one lower. The file's existing tests share that risk.
- Every Gate B check. The probes ran on 2026-11-24.
- PR 3 as a whole. No test of Tasks 8 to 10 was run, on today's code or on changed code. The expected failures of the component and unit tests are read from the code. Those of the three end-to-end tests are inferred.
- Task 9's control, `the edit dialog still probes a saved provider that has its own key`, on today's code. If it does not pass before the change, the fixture is wrong and the first new test proves nothing.
- Whether the web bridge keeps a plugin entry with a made-up `codex-oauth` key through a save and a reload, and whether a gateway started by the harness minds it. Task 10's end-to-end test needs it.
- What a real local login does. The VM had none, so the VM pass saw only the placeholder. That a plugin's token goes to the address in the draft rests on one core run with `fetch` stubbed.
- An add draft from an import whose address is edited before the first save. Refresh and Check send its own plugins to the edited address, and no task here guards it.
- An App-only Claude Code profile with **System default**. The code chooses the settings file by scope alone, so it should still rewrite `~/.claude/settings.json`. Not run. If it does, the hint of Task 8 is true and says nothing about it.
- A linked `~/.codex/config.toml`. Task 8 adds the link sentence for Claude Code only for that reason.
- Whether the automatic probe's result can move a saved capability's address on a save, which question 5's third round left open. Task 9 removes that probe for these drafts, so the question no longer applies to them.
