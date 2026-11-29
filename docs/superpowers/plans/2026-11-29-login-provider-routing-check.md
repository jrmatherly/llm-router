# The routing compile keeps requests off the Claude login provider (F-GATEWAY-31)

> **Status, 2026-11-29.** Drafted and prototyped by one model on `e937083a`, in a scratch copy outside the repo. Audited on 2026-11-29 by a second model that built all three tasks from the text alone: 9 of 9 files byte-identical to the prototype, every stated count observed, 14 of 14 wire scenarios on both trees. A fix round followed the audit (run, on the audit's copy): the audit's three surviving mutants, now M22 to M24, are killed by a header case added to Task F31.1's first test and a changed returned chain in Task F31.2's test, with every test count unchanged; decision 5's returned-chain choice moved to "Needs the owner's word" as item 2, its option B prototyped as `option-script-chain-drop.patch`; the prototype patch and `task-1-only.diff` regenerated, and this plan's code blocks checked against the patch by script, 0 mismatches. Not built, nothing committed. The prototype patch, the wire harness, the mutant script and the logs are in `private/research/2026-11-29-f-gateway-31/` (git-ignored, on the owner's Mac). Every claim below is labelled **run** (a command of mine, on that copy) or **read** (the file at `e937083a`). **Decision research, later on 2026-11-29:** both items of "Needs the owner's word" were researched again, with option C of item 1 prototyped, two new options for item 1, one new variant for item 2 and three wire cases for item 2. What it found is written into that section and marked "decision research"; its patches and logs are in `private/research/2026-11-29-f-gateway-31/decision-research/`, and a second agent checked each figure against the patch or the log before it was written here. Nothing is decided by it, and no task's code is changed.

**Goal:** a routing rule that sends requests to the Claude login provider is switched off, and that provider is dropped from fallback chains, in core's routing compile, however the target is written and wherever the config came from.

**The decided scope** (the owner's answer, second round, 2026-11-28, in [`2026-11-27-open-findings.md`](2026-11-27-open-findings.md)): "a check in core's routing compile is its own task after PR GF2: a rule that targets the login provider is switched off and the provider is dropped from fallback chains." PR GF2 merged as PR 216 (`2db9ab9f`). The Global Constraints of [`2026-11-28-post-research-program.md`](2026-11-28-post-research-program.md) bind this plan word for word.

## Needs the owner's word

Two items, neither answered. Everything else in this plan is decided and stated. Lines marked **decision research** are from the research of 2026-11-29 (the Status line): **run** there means the researcher's run, with the patch or log in `private/research/2026-11-29-f-gateway-31/decision-research/` read again by the agent that wrote the line.

**1. May a rule this check switches off stay silent in the window?** Today nothing in the window names a switched-off rule (see "What is there today"). The check writes a diagnostic of its own, and where that diagnostic can be seen is the question.

| Option | What the user sees | Size | Tests |
|---|---|---|---|
| **A. Silent in the window** | Nothing on the Routing page or in Logs. The rule does not apply and the request takes its normal route. The diagnostic is stored in each Logs row's route trace and counted in its `x-llmr-route-diagnostics` header. A script author sees the message in the rule dialog's **Test** result. **Decision research:** request logs are off by default (`packages/core/src/config/default-config.ts` line 125, `requestLogs: false`, read), so on a default install there is no Logs row to hold that trace and A leaves nothing in the window at all (the researcher's statement; the default is what was read again). With logs on, the researcher counts four steps to a diagnostics count of `1`, and the message itself is never shown | 0 lines beyond this plan | none beyond this plan |
| **B. A "Routing note" in a Logs row's route node** | Open a Logs row, open its route, pick the `router.route-output` node: one box per diagnostic with its message. It shows on every request's row while the rule is saved, because the compile's diagnostics ride on every decision | 8 lines in `components/network-logs.tsx`, and `LogRouteHopDetails` exported (run, prototyped: `option-b-logs-note.patch`) | 1 component test, 1 of 1 passes (run). The test as kept needs three more fields on its hop to type-check |
| **C. A line on the Routing page, from core** | Under the rule's row, and under the default chain's control, the diagnostic's message, for a target written by name, id or bare model and for a hand-edited config. As prototyped it shows every compile diagnostic with source `rule` or `default`, whatever its code, so a rule that is off for an unconfigured model gets its line too | **Decision research: prototyped**, `option-c-routing-page-notes.patch`, on top of this plan: 35 source lines in 9 files (`git apply --numstat`, run), where this row first estimated 45 to 60. A `gatewayService.routeDiagnostics(config)` method, the IPC and web-bridge wiring, a fetch effect in `App.tsx` and 14 lines in `components/routing.tsx`. It needs his look in the window | 27 test lines: 1 core test and 1 `RoutingView` component test. The `App.tsx` fetch effect has no test |
| **D. A note on the rule's row, UI only** (decision research) | Under a saved rule whose rewrite names the login provider: "This rule sends requests to a … model, so LLMR keeps it off." It matches by the provider's name only, as PR 216's dialog warning does, so a target written by id or as a bare model, a chain and a hand-edited script get no line | 2 lines in `components/routing.tsx` (`option-d-row-note.patch`, run) | 1 component test, 9 lines |
| **E. One console line per gateway start** (decision research) | Nothing in the window, ever. The gateway's console gets `[routing] <message>` for each compile diagnostic at start, from `getRouteDiagnostics()`, which would be that function's first caller (F-GATEWAY-36). Seen in a wire run: `logs/wire-optE-log.log` (run) | 1 line in `gateway/application/gateway-service.ts` (`option-e-log-line.patch`, run) | none |

**Recommended, as first written: A for this PR, and C as a register row for his later review.** The decided task is core's check. C is where a user would look, it is UI work of its own size, and core's diagnostics would be its input unchanged.

**Recommended by the decision research, which replaces the line above as the recommendation put to him: C in this PR, or A now and C as the next PR.** C measured at 35 lines and not 45 to 60, and A on a default install leaves no trace in the window. D covers only what PR 216 already covers and E never reaches the window.

**Against that recommendation.** A swaps a loud failure for a quiet one. On `main` such a rule answers 400 with a message that says "route this request to another provider". With the check it answers 200 from a provider the rule's author did not pick, possibly a dearer one, and the only trace is in a place the window does not show. The row's own complaint about scenario 5 is "the rule never applies and nothing says so", and A makes scenarios 1, 2, 3 and 7 behave like scenario 5. What limits the damage: PR 216 already keeps the provider out of the pickers and warns on a name typed in the rule dialog, so the silent cases are a hand-edited config, a target typed by id or as a bare model, and a target saved before PR 216. If that is not enough for him, B is the cheap addition and C the right one.

**Against the decision research's recommendation.** C is UI scope beyond the decided task, which is core's check: nine files, a new IPC channel and a fetch on every draft change with no test of its own, and it needs his look in the window before a merge.

**What he has said before on showing or blocking, from the register's record of his answers** ([`2026-11-27-open-findings.md`](2026-11-27-open-findings.md), read again for this section; none of it answers this item). GATE C-4: "leave as built and add one docs line, not 'refuse in the form': the form already warns, since PR 144." PR GF2: "It still warns and does not block." F-PRICE-49: "A row priced after its request shows as an estimate with a note that a later list's price was used". PR 214, V-16: "no status line from a sweep". Three of the four put a line where the user looks and one keeps a background step quiet.

**Outside practice** (the researcher's reads; the two linked pages fetched again for this section). Envoy's route table has `validate_clusters`: "If set to true and a route refers to a non-existent cluster, the route table will not load" (<https://www.envoyproxy.io/docs/envoy/latest/api-v3/config/route/v3/route.proto>). LiteLLM's fallback API answers 400 with "Invalid fallback models" and the list of available ones (<https://docs.litellm.ai/docs/proxy/fallback_management>). That nginx refuses to start on an upstream it cannot resolve is the researcher's read, with no page checked here. All three refuse a bad target loudly at configuration time, and none switches it off quietly.

**2. When a script's returned fallback chain names the login provider, is the whole result dropped or only that target?** His words are "dropped from fallback chains". The tasks build A, which goes past them; B is their literal reading.

| Option | What the user sees | Size | Tests |
|---|---|---|---|
| **A. The whole result is invalid (as built)** | The rule does not apply and the request takes the next rule or its normal route, though the script picked a working model. The result gets `script-invalid-result`, stored and counted as in item 1's A. The rule dialog's **Test** shows "Script fallback names "…", which is on a Claude login provider. … so this result is not applied." in place of "Matched" (run, `testRouteScript`). **Decision research, on the wire:** in S2 the request is answered 200 by the default chain, and in S3 the working `Provider/spare` the script returned is thrown away with the rest and the client gets 500 (the table below) | 0 lines beyond this plan | in Task F31.2's test |
| **B. Only that target is dropped** | The result applies with the login target taken out of its returned chain, as decision 4 does for a saved rule's chain. A `claude-login-target` diagnostic is stored in the Logs row's route trace and counted in its header, and nothing in the window shows it, as in item 1's A. **Test** returns `matched: true, ok: false`, so the dialog shows "Script fallback names "…" … so this fallback target is skipped." in the error style, and not "Matched" or the script's output (run). **Decision research, on the wire:** in S3 the request is answered 200 by `Provider/spare`, and in S2 the returned chain is empty, the default chain is not used and the client gets 500 where A answers 200 (the table below) | `route-script-result.ts` 12 lines added, 6 removed, in one file (run, prototyped: `option-script-chain-drop.patch`, on top of this plan) | The same 7 tests, 7 pass. The script test moves the `login-fallback` rule into a second route and adds a second **Test** call, 11 lines added and 4 removed. Three mutants of B's lines each fail 1 test. `npm run typecheck` and lint pass (all run) |
| **B with a warning tone in the Test box** (decision research) | B, and **Test** shows "Matched", the skipped-target note and the script's output together, in amber. The Test box has two styles today, ok and error, so the amber one is new | On top of B: `components/routing.tsx` 11 lines added, 7 removed (`option-b-test-warning.patch`, `git apply --numstat`, run) | 1 component test, 8 lines added and 1 removed. Its run is the researcher's, with no log of it in the folder |

**Decision research: three wire cases for a script's returned chain** (run, the researcher's; `logs/wire-base.log`, `logs/wire-fix.log` and `logs/wire-optB.log`, read again line by line). In each the script returns `Provider/native`, which answers 500, and `Provider/spare` answers 200. One request each, one machine.

| # | The returned chain, and the default chain | On `main` | A, as built | B |
|---|---|---|---|---|
| S1 | [login], default chain off | 400 in 1416 ms, two attempts | 500 in 473 ms, reason `default` | 500 in 439 ms, reason `script:s1` |
| S2 | [login], default chain [`Provider/spare`] | 400 in 1030 ms | 200 in 1034 ms from `Provider/spare`, by the default chain | 500 in 37 ms, one attempt: the returned chain is empty and the default chain is not used |
| S3 | [login, `Provider/spare`], default chain off | 200 in 3059 ms, after a 500 and a 400 at the login provider | 500 in 24 ms, one attempt: `Provider/spare` is thrown away with the result | 200 in 1034 ms from `Provider/spare` |

A is better in S2 and B in S3, and neither is better in S1.

**Recommended: B.** A throws away a working route because of one fallback entry, while decision 4 keeps a saved rule on and drops the same entry from its chain: two rules for one mistake, and the stricter one is the one his words do not ask for. B is 18 lines in one file and keeps the Test button telling the script's author.

**Recommended by the decision research: B, with the warning tone in the Test box.** B keeps the working target in S3, and the amber box shows the match and the output that plain B's Test result hides.

**Against that recommendation.** A matches what a returned chain with an unconfigured model does today, which is the whole result invalid (`route-script-result.ts` line 129 to 130), so B gives a returned chain two rules for a bad target: an unknown model stops the result, a login model is dropped from it. A fails loud at the one place a script's author looks, while B's Test box shows a matched result in the error style and hides its output, which reads as a failure. And B can leave a script's route with less behind it than its author wrote: a returned chain whose only target is the login provider becomes an empty chain, so a failing first provider answers at once with no fallback, where A sends the request on its normal route and that route's own chain (read, the same path as scenarios 4 and 10; not run for a script). **Decision research:** that is now run, and it is S2: B answers 500 where A answers 200. It is the argument against the research's recommendation too. The "two rules for a bad target" point above carries less than it reads: decision 4 already makes the same split for a saved rule's own chain, where an unconfigured model switches the rule off and a login model is dropped with the rule left on (run, `logs/consistency.log`: `rule chain [native, unconfigured]` gives reason `default`, `rule chain [native, login]` gives reason `rule:r` with the chain cut to `Provider/native`).

## What is there today

Read at `e937083a`, except where marked run.

- `compileRouterConfig` (`packages/core/src/routing/config-compiler.ts` line 46) checks a rule's model only for "is it configured" (line 149 to 157) and a fallback chain the same way (line 271 to 285). It never asks which provider the model is on.
- A rule with any diagnostic is not active (line 173), and `resolveRouterRule` skips a rule that is not active (`gateway/llm-router-plugin.ts` line 1271). So "switched off" already exists: it is `active: false`.
- The default chain is filtered at compile (line 55 and 63 to 65). A rule's own chain is not: `resolveRouterRule` reads `rule.fallback` as saved (line 1275), and an unconfigured model in it switches the whole rule off.
- `claudeLoginProviderNames(config)` (`gateway/features/claude-login-pass-through.ts` line 18) is core's list of the Claude login providers: the enabled providers bound to the local Claude Code OAuth plugin, by name or by runtime id. `gateway/core-runtime/config-compiler.ts` line 107 already uses it. `routing/` already imports from `gateway/` (`routing/rewrite.ts` line 6).
- `ModelRegistry.resolve` (`routing/model-registry.ts` line 25) turns a target written as `Name/model`, `id/model`, `Name,model`, the `provider` field, the runtime id or a bare model id into a `ProviderModelRef` that carries the provider's config. So one test on the resolved provider's name covers every way of writing it.
- **The two seams the row names. Both line numbers are right.**
  - `routing/route-script-result.ts` line 70 to 87 resolves the model a script returns, and line 78 is the diagnostic for an unconfigured one. Nothing asks which provider it is on. Its two callers are `resolveRouterRule` (`llm-router-plugin.ts` line 1320) and `gatewayService.testRouteScript` (`gateway/application/gateway-service.ts` line 617), which is the rule dialog's **Test** button.
  - `gateway/core-runtime/config-compiler.ts` line 427 reads a virtual model's `baseModel.fixedModel`. It is not part of the routing compile.
- **Where a compile diagnostic goes.** `LLMRouterPlugin.routeRequest` copies `compiled.diagnostics` into every decision (line 146 and 203). The pipeline writes their count as the `x-llmr-route-diagnostics` header (`gateway/request/pipeline.ts` line 444) and the list into the route trace's `router.route-output` node (line 467). `getRouteDiagnostics()` (`llm-router-plugin.ts` line 220) has no caller: `grep -rn getRouteDiagnostics packages tests` gives the definition and nothing else (run). The Logs window's route node shows the decision's source, rule name and reason and never the diagnostics (`packages/ui/src/pages/home/components/network-logs.tsx` line 1223 to 1255), and the only UI code that reads a diagnostic's message is the script dialog (`components/routing.tsx` line 455 and 478; `grep -rn diagnostic packages/ui/src`, run). So the row's sentence is right, and narrower than it reads: the diagnostics reach a Logs row's stored trace, and the window shows none of them.
- **The architecture test** that forbids filesystem persistence guards `gateway/core-runtime/config-compiler.ts` (`packages/core/test/architecture/gateway-service-architecture.test.mjs` line 44 to 48), not `routing/config-compiler.ts`. This plan adds no filesystem use to either, and `npm run test:architecture` is 226 of 226 with the prototype (run).
- **Two sentences that this change makes false:** the rule dialog's warning, "and each one is refused" (`components/routing.tsx` line 687, pinned by `packages/ui/test/component/routing-claude-login.test.tsx` lines 18 and 71), and the docs, "A request that a rule or a fallback sends there is refused." (`docs/src/content/docs/en/configuration/routing.md` line 486). Task F31.3 corrects both.

## What the runs show

A real gateway child under the test harness's isolated home, a stub upstream, one request per scenario: the second round's eight scenarios with the researcher's own harness, and six added here (run, mine, on `e937083a` and on the prototype; `logs/wire-base.log` and `logs/wire-proto.log`). Scenarios 1 to 8 on `main` match the research note's table line for line. All timings are one machine.

| # | Setup | On `main` | With this plan |
|---|---|---|---|
| 1 | A rule rewrites the model to `Claude Code API/claude-sonnet-5` | 400 | 200, route reason `default`, the row's diagnostics header is `1` |
| 2 | The same, the provider by its id | 400 | 200 |
| 3 | The same, a bare `claude-sonnet-5` only that provider lists | 400, provider "unknown" | 200 |
| 4 | The default chain names the login provider, the first provider answers 500 | 400 in 1046 ms, two attempts | 500 in 24 ms, the failing provider's own, one attempt |
| 5 | A rule to the login provider, a working provider in the default chain | 200 in 1046 ms | 200 in 27 ms |
| 6 | A Claude Code profile in login mode, a matching rule present | 200, reason `claude-login` | the same |
| 7 | A login-profile request pinned to another provider, a rule sends it to the login provider | 400 | 200 |
| 8 | A plain key asks for the login provider's model itself | 400 | 400, the same: no rule or chain is involved |
| 9 | A rule sets the `x-target-provider` header to the login provider and rewrites no model. Both providers list the bare model asked for | 200 from the other provider, the stub is called with the other provider's key | the same |
| 9b | The same request with no rule | 200 from the other provider | the same |
| 9c | The header rule, the request asks for `Provider/native` | 200 from `Provider` | the same |
| 10 | A rule to a working provider whose **own** chain names the login provider, the provider answers 500 | 400 in 1035 ms, two attempts | 500 in 23 ms, one attempt, reason `rule:to-login`: the rule still applies |
| 11 | A virtual model whose base model is on the login provider, a plain key asks for its alias | 400, provider "unknown" | 400, the same |
| 12 | A rule rewrites the model to that virtual model's alias | 200, reason `default`: the rule is already off | the same |

## Decisions made here, with their evidence

1. **How the login provider is identified:** the target is resolved by `ModelRegistry.resolve`, and it is a Claude login target when the result is a provider model whose provider's name is in `claudeLoginProviderNames(config)`. No matching on the text of the target. A name, an id, a comma form, a bare model, and a bare model under a rewrite that sets the target-provider header to the login provider are each asserted in Task F31.1's first test (run), and scenarios 1 to 3 are the wire proof (run). Limit: two providers with the same name are one name in the set, as everywhere else that list is used (read). The binding matches names ignoring case, so an enabled provider with no binding of its own whose name equals the bound one's, in any case, is a Claude login provider too, and a rule to it is switched off (run, the audit's attack on `claude code api` beside `Claude Code API`).
2. **No module state.** The set is built once in `compileRouterConfig` and passed to the two functions that need it as an argument. The script seam, which runs per request, reads it from the compiled config (`claudeLoginProviderNames` on `CompiledRouterConfig`). The first prototype's `let loginNames` is gone.
3. **One diagnostic code of its own, `claude-login-target`,** for a rule, a chain and a script result. The diagnostic's `source` and `ruleId` already say which it is. Mutant M20, the code swapped back to `rule-model-not-configured`, fails two tests (run).
4. **A rule's own chain drops the provider and the rule stays on.** The owner's words are "dropped from fallback chains", and scenario 10 shows a rule's own chain has the same 1 s delay and 400 as the default chain. Switching the rule off, which is what an unconfigured model in its chain does today, would undo a rule whose target works. Cost: `CompiledRouterRule` gains `fallback`, and `resolveRouterRule` reads it instead of `rule.fallback`. A chain in a mode other than `model-chain` is left as it is and gets no diagnostic, as the existing check does (test 4, mutant M7).
5. **The script seam is in.** A script rule is a rule, the seam is one function, and without it a script that returns the provider still routes there: with Task F31.1 alone the decision's model is the login provider's (run, Task F31.2's red), and from there it is scenario 1's 400 (read: the same decision path as a condition rule, `llm-router-plugin.ts` line 1349 to 1357; not run on the wire). Three ways a script can name the provider are covered: `model`, a `request.body.model` rewrite it returns, and a `fallback` it returns. The first two give a `claude-login-target` diagnostic and the rule does not match. What the third does is item 2 of "Needs the owner's word": the tasks build its option A, the whole result invalid (`script-invalid-result`), which is what an unconfigured model in a returned chain does today (line 129 to 130).
6. **The virtual model's base model is out.** It is not a rule and not a fallback chain, it is compiled in another file, and scenario 11 shows it is a real fault of its own: 400 on every request to the alias. What a fix does with such a profile (drop it, refuse the save, leave the alias unanswered) is not decided by the owner's sentence. PR 216 already keeps the provider out of the Fusion pickers. It goes to the register (below).
7. **A rule that only sets a target-provider header is out.** Scenarios 9 to 9c: the request is answered by the other provider, with the other provider's key. No request reached the login provider in the three runs.
8. **The two false sentences are corrected in this PR** (Task F31.3), since this PR is what makes them false. That is the only change to what the window shows, and it is one sentence.

## PR F31: A rule or a fallback chain never sends a request to the Claude login provider

- [ ] **Depends on:** PR 216, merged. Branch `fix/routing-claude-login-compile-check` from `main`.
- [ ] **Files:** `packages/core/src/routing/contracts.ts`, `packages/core/src/routing/config-compiler.ts`, `packages/core/src/routing/route-script-result.ts`, `packages/core/src/gateway/llm-router-plugin.ts`, `packages/core/src/gateway/application/gateway-service.ts`, `packages/core/test/unit/gateway/claude-login-route-target.test.mjs` (new), `packages/ui/src/pages/home/components/routing.tsx`, `packages/ui/test/component/routing-claude-login.test.tsx`, `docs/src/content/docs/en/configuration/routing.md`.
- [ ] **The one change:** the routing compile treats a target on a Claude login provider as unusable: a rule to it is not active, a chain loses it, and a script result that names it is not applied.
- [ ] **Result you see:** with a Claude Code API provider on and a rule saved that rewrites `request.body.model` to one of its models, a request the rule matches is answered by its normal route with 200, where `main` answers 400. With that provider as a fallback target and the first provider failing, the client gets the first provider's own error at once, where `main` waits 1 s and answers 400. In the rule dialog the warning under a typed login-provider target ends "so LLMR keeps it off."
- [ ] **Unit:** `node build/test.mjs core && node --test .test-dist/core/test/unit/gateway/claude-login-route-target.test.js`. Expected: 7 tests, 7 pass. The core suite with the gateway entry set: 2721 tests, 2705 pass, 0 fail, 16 skipped, where `e937083a` gives 2714, 2698, 0 and 16 (run, both, before the fix round; the fix round adds no test and did not rerun the suite). `npm run test:ui`: 356 of 356 (run). `npm run typecheck`, `rtk bypass npm run lint` and `npm run test:architecture` (226 of 226) pass (run).
- [ ] **Wire:** the table above. To run it again: copy `private/research/2026-11-29-f-gateway-31/wire-scenarios.test.mjs` to `packages/core/test/integration/gateway/f31-wire.test.mjs`, build with `node build/test.mjs core`, run that one file through `run-isolated.mjs` from the same folder with `LLMR_TEST_GATEWAY_ENTRY` set to the checkout's `node_modules/@the-next-ai/ai-gateway/bin/next-ai-gateway.js` (`node run-isolated.mjs <checkout> <an empty scratch folder> .test-dist/core/test/integration/gateway/f31-wire.test.js`, as `run.sh` there does), read the printed statuses against the table, and delete the copy. It asserts nothing: it prints. 14 tests, 14 pass, no refused connection (run, both trees).
- [ ] **Live:** the owner's look at one sentence, since Task F31.3 changes it. Routing, **Add**, type `Claude Code API/claude-sonnet-5` as the value of the `request.body.model` row. Pass: the line under the rewrite rows ends "so LLMR keeps it off." and the rest of it is unchanged. Not run by me: it needs the app, and I looked at nothing in a window.
- [ ] **Perf:** one `Set` per compile, and one `resolve` per fallback model per compile. Per request, one `Set.has` for a script rule that matched. Not measured.

#### Task F31.1: The compile check, for rules and chains

**Files:**
- Modify: `packages/core/src/routing/contracts.ts`, `packages/core/src/routing/config-compiler.ts`, `packages/core/src/gateway/llm-router-plugin.ts`
- Create: `packages/core/test/unit/gateway/claude-login-route-target.test.mjs`

- [ ] **Step 1: The failing tests**, as the new file. Each goes through `LLMRouterPlugin.routeRequest` and asserts the decision a request gets.

```js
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
```

- [ ] **Step 2: Run it.** `node build/test.mjs core && node --test .test-dist/core/test/unit/gateway/claude-login-route-target.test.js`. Expected (run, on `e937083a`): 6 tests, 2 pass, 4 fail. The two that pass are "a rule to another provider still applies" and "a fallback chain that is not in use is left as it is": they pin what must not change. The first failure is on `decision.model`, actual `'Claude Code API/claude-sonnet-5'`, expected `'Provider/native'`.
- [ ] **Step 3: The code**, in `routing/contracts.ts`: add `| "claude-login-target"` as the first member of `RouteDiagnosticCode`, above `"custom-model-not-configured"`.
- [ ] **Step 4: The check**, in `routing/config-compiler.ts`.
  - Import, after the `ROUTER_SCRIPT_MAX_SOURCE_BYTES` import line: `import { claudeLoginProviderNames } from "@llmr/core/gateway/features/claude-login-pass-through";`
  - `CompiledRouterRule` gains `fallback?: RouterFallbackConfig;` between `diagnostics` and `model`.
  - `compileRouterConfig`, from its first line to `return {`, becomes

```ts
  const modelRegistry = new ModelRegistry(config);
  const loginNames: ReadonlySet<string> = new Set(claudeLoginProviderNames(config));
  const rules = (config.Router.rules ?? []).map((rule) => compileRouterRule(rule, modelRegistry, options, {
    label: `Router rule "${rule.name}"`,
    source: "rule"
  }, loginNames));
  const profileRoutings = compileProfileRoutings(config, modelRegistry, options, loginNames);
  const fallbackDiagnostics = [
    ...fallbackModelDiagnostics(config.Router.fallback, modelRegistry, "default"),
    ...claudeLoginFallbackDiagnostics(config.Router.fallback, modelRegistry, loginNames, "Router fallback", "default")
  ];
  const profileDiagnostics = configuredProfileDiagnostics(config, modelRegistry);
  const validFallbackModels = config.Router.fallback.models.filter((model) => !fallbackDiagnostics.some((diagnostic) => diagnostic.model === model));
```

    The rest of the function is unchanged: it already returns the filtered chain when `fallbackDiagnostics` is not empty. The new filter drops the same models as the old `isConfigured` one, plus the login targets, because `fallbackModelDiagnostics` lists exactly the unconfigured models of a `model-chain` (read, line 268 to 272).
  - Three functions go between `compileRouterConfig` and `compileProfileRoutings`:

```ts
function isClaudeLoginTarget(loginNames: ReadonlySet<string>, model: RouteModelRef | undefined): boolean {
  return model?.kind === "provider" && loginNames.has(model.provider.name);
}

function claudeLoginTargetMessage(label: string, target: string, effect: string): string {
  return `${label} names "${target}", which is on a Claude login provider. Only a Claude Code profile in Claude login mode can use that provider, and its requests go there before any routing rule runs, so ${effect}.`;
}

function claudeLoginFallbackDiagnostics(
  fallback: RouterFallbackConfig | undefined,
  modelRegistry: ModelRegistry,
  loginNames: ReadonlySet<string>,
  label: string,
  source: "default" | "profile" | "rule",
  ruleId?: string
): RouteDiagnostic[] {
  if (fallback?.mode !== "model-chain") {
    return [];
  }
  return fallback.models
    .filter((model) => isClaudeLoginTarget(loginNames, modelRegistry.resolve(model)))
    .map((model) => ({
      code: "claude-login-target" as const,
      message: claudeLoginTargetMessage(label, model, "this fallback target is skipped"),
      model,
      ...(ruleId ? { ruleId } : {}),
      source
    }));
}
```

  - `compileProfileRoutings` and `compileRouterRule` each gain a last parameter `loginNames: ReadonlySet<string>`, and the `compileRouterRule` call inside `compileProfileRoutings` passes it on as its fifth argument.
  - In `compileRouterRule`, between the `if (!resolved) { ... }` block and its `else { model = resolved;`, a branch is added, so the chain reads `if (!resolved) {...} else if (...) {...} else { model = resolved; ...`:

```ts
    } else if (isClaudeLoginTarget(loginNames, resolved)) {
      diagnostics.push({
        code: "claude-login-target",
        message: claudeLoginTargetMessage(diagnostic.label, modelRewriteValue, "this rule is off"),
        model: modelRewriteValue,
        ruleId: rule.id,
        source: diagnostic.source
      });
```

  - The end of `compileRouterRule`, from the `fallbackModelDiagnostics` line to its `return { ... };`, becomes the block below; the function's closing brace stays

```ts
  diagnostics.push(...fallbackModelDiagnostics(rule.fallback, modelRegistry, diagnostic.source, rule));
  // A fallback target on a Claude login provider is skipped and reported, and the rule stays on.
  const skipped = claudeLoginFallbackDiagnostics(rule.fallback, modelRegistry, loginNames, `${diagnostic.label} fallback`, diagnostic.source, rule.id);
  return {
    active: (rule.type === "script" ? Boolean(rule.script) : rule.type === "condition" ? Boolean(rule.condition) : rewrites.length > 0) && diagnostics.length === 0,
    diagnostics: [...diagnostics, ...skipped],
    fallback: rule.fallback && skipped.length > 0
      ? { ...rule.fallback, models: rule.fallback.models.filter((model) => !skipped.some((diagnostic) => diagnostic.model === model)) }
      : rule.fallback,
    model,
    rewrites,
    rule,
    source: diagnostic.source
  };
```

    The early return for a rule that is not enabled (line 128 to 135) is left as it is: it has no `fallback`, and nothing reads one from a rule that is not active.
- [ ] **Step 5: The reader**, in `gateway/llm-router-plugin.ts`, `resolveRouterRule` (line 1275): `const fallback = compiledRule.fallback ?? options.defaultFallback;`
- [ ] **Step 6: Run it again.** Expected (run): 6 tests, 6 pass. `npm run typecheck` and `rtk bypass npm run lint` pass with this task alone in place (run; `task-1-only.diff` in the research folder is the full prototype cut back to this task).
- [ ] **Step 7: Commit.** `fix(routing): switch off a rule that targets the Claude login provider and drop it from fallback chains`

#### Task F31.2: A script rule's result

**Files:**
- Modify: `packages/core/src/routing/config-compiler.ts`, `packages/core/src/routing/route-script-result.ts`, `packages/core/src/gateway/llm-router-plugin.ts`, `packages/core/src/gateway/application/gateway-service.ts`, `packages/core/test/unit/gateway/claude-login-route-target.test.mjs`

- [ ] **Step 1: The failing test.** In the test file, the import block becomes

```js
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { gatewayService } from "@llmr/core/gateway/application/gateway-service.ts";
import { LLMRouterPlugin } from "@llmr/core/gateway/llm-router-plugin.ts";
import { RouteScriptRuntime } from "@llmr/core/routing/route-script-runtime.ts";
```

  and this test goes at the end. Its last rule, `fine`, carries a chain of its own with the login provider in it and returns no chain, which is how the script path's use of the compiled chain is pinned. The `login-fallback` rule returns a chain whose login target is second and written as a bare model, so the check must look at every model and resolve each.

```js
test("a script rule's result that names the Claude login provider is not applied", async (t) => {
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
    scriptRule("login-fallback", `return { model: "Provider/spare", fallback: { mode: "model-chain", models: ["Provider/native", "claude-sonnet-5"], retryCount: 0 } };`),
    { ...scriptRule("fine", 'return { model: "Provider/spare" };'), fallback: chain(loginTarget, "Provider/native") }
  ];
  const config = loginConfig((value) => { value.Router.rules = rules; });
  const scriptValidationErrors = await runtime.prepare(rules);
  assert.deepEqual([...scriptValidationErrors], []);
  const decision = await route(config, { scriptRuntime: runtime, scriptValidationErrors });
  assert.equal(decision.model, "Provider/spare");
  assert.equal(decision.reason, "script:fine");
  assert.deepEqual(decision.fallback, chain("Provider/native"));
  assert.deepEqual(decision.diagnostics.map(({ code, model, ruleId }) => ({ code, model, ruleId })), [
    { code: "claude-login-target", model: loginTarget, ruleId: "fine" },
    { code: "claude-login-target", model: loginTarget, ruleId: "login-model" },
    { code: "claude-login-target", model: "claude-sonnet-5", ruleId: "login-bare-model" },
    { code: "claude-login-target", model: loginTarget, ruleId: "login-rewrite" },
    { code: "script-invalid-result", model: undefined, ruleId: "login-fallback" }
  ]);
  assert.match(decision.diagnostics[1].message, /^Router script result names ".+ so this result is not applied\.$/);
  assert.match(decision.diagnostics[4].message, /^Script fallback names ".+ so this result is not applied\.$/);

  t.after(() => gatewayService.stop());
  const tested = await gatewayService.testRouteScript(config, { request: { body: { messages: [], model: "Provider/native" } }, script: rules[0].script });
  assert.equal(tested.ok, false);
  assert.equal(tested.matched, false);
  assert.deepEqual(tested.diagnostics.map((diagnostic) => diagnostic.code), ["claude-login-target"]);
});
```

- [ ] **Step 2: Run it.** Expected (run, on top of Task F31.1): 7 tests, 6 pass, 1 fail, the new one, on `decision.model`: actual `'Claude Code API/claude-sonnet-5'`, expected `'Provider/spare'`. The file builds, because the test build does not type-check.
- [ ] **Step 3: The compiled config carries the names**, in `routing/config-compiler.ts`: `CompiledRouterConfig` gains `claudeLoginProviderNames: ReadonlySet<string>;` as its first member, `compileRouterConfig` returns `claudeLoginProviderNames: loginNames,` as its first entry, and `isClaudeLoginTarget` and `claudeLoginTargetMessage` become `export function`.
- [ ] **Step 4: The seam**, in `routing/route-script-result.ts`.
  - The import of `CompiledRouterRule` becomes `import { claudeLoginTargetMessage, isClaudeLoginTarget, type CompiledRouterRule } from "@llmr/core/routing/config-compiler";`
  - `normalizeRouteScriptResult`'s input gains `claudeLoginProviderNames: ReadonlySet<string>;` as its first member, and the destructuring line becomes `const { claudeLoginProviderNames, compiledRule, defaultFallback, modelRegistry, value } = input;`
  - Directly after the `if (selectedModel && !model) { ... }` block (it ends at line 87), and above the `const targetProvider` line:

```ts
  if (selectedModel && isClaudeLoginTarget(claudeLoginProviderNames, model)) {
    return {
      diagnostics: [{
        code: "claude-login-target",
        message: claudeLoginTargetMessage("Router script result", selectedModel, "this result is not applied"),
        model: selectedModel,
        ruleId: rule.id,
        source
      }],
      matched: false,
      rewrites: []
    };
  }
```

  - The `normalizeScriptFallback` call becomes `normalizeScriptFallback(result.fallback, compiledRule.fallback ?? defaultFallback, modelRegistry, claudeLoginProviderNames);`
  - `normalizeScriptFallback` gains a fourth parameter `claudeLoginProviderNames: ReadonlySet<string>`, and directly after its `if (missing) return ...` line:

```ts
  const login = normalizedModels.find((model) => isClaudeLoginTarget(claudeLoginProviderNames, modelRegistry.resolve(model)));
  if (login) return { error: claudeLoginTargetMessage("Script fallback", login, "this result is not applied") };
```

  This is option A of item 2 in "Needs the owner's word". If he picks B, `option-script-chain-drop.patch` (research folder, applied on top of this task) replaces these two lines and `normalizeScriptFallback`'s `return { fallback: { ... } }`, its return type, and the `diagnostics: [],` of `normalizeRouteScriptResult`'s last return; in the test it replaces the `login-fallback` entry of `rules`, the `script-invalid-result` row and the `diagnostics[4]` match, and adds a second route and a second **Test** call.

- [ ] **Step 5: The two callers.** Each `normalizeRouteScriptResult({` call gains `claudeLoginProviderNames: compiled.claudeLoginProviderNames,` as its first entry: `gateway/llm-router-plugin.ts` line 1320 and `gateway/application/gateway-service.ts` line 617. Both have `compiled` in scope (read).
- [ ] **Step 6: Run it again.** Expected (run): 7 tests, 7 pass, and `npm run typecheck` and `rtk bypass npm run lint` pass.
- [ ] **Step 7: The gate, then commit.** `fix(routing): do not apply a script rule's result that names the Claude login provider`

#### Task F31.3: The two sentences this makes false

**Files:**
- Modify: `packages/ui/src/pages/home/components/routing.tsx`, `packages/ui/test/component/routing-claude-login.test.tsx`, `docs/src/content/docs/en/configuration/routing.md`

- [ ] **Step 1: The failing test.** In `routing-claude-login.test.tsx`, the two patterns that end `model, and each one is refused\./` (lines 18 and 71) end `model, so LLMR keeps it off\./` instead.
- [ ] **Step 2: Run it.** `node build/test.mjs ui && node --test .test-dist/ui/test/component/routing-claude-login.test.js`. Expected (run): 6 tests, 5 pass, 1 fail, "a typed model rewrite that names the Claude login provider is warned about".
- [ ] **Step 3: The sentence**, in `components/routing.tsx` line 687: `This rule sends requests to a {claudeLoginTarget} model, so LLMR keeps it off. Only a Claude Code profile with Sign in with my Claude login on can use that provider, and its requests go there before any routing rule runs.` Only the words between "model," and "Only" change.
- [ ] **Step 4: The docs sentence**, in `docs/src/content/docs/en/configuration/routing.md` line 486. Its last sentence, "A request that a rule or a fallback sends there is refused.", becomes "LLMR keeps a rule that sends requests there off, and skips it as a fallback target." Then `cd docs && npm ci && npm run build`, and a look at the built page. Not run by me: nobody ran the docs build for this sentence.
- [ ] **Step 5: Run it again.** Expected (run): 6 tests, 6 pass, and `npm run test:ui` gives 356 of 356.
- [ ] **Step 6: The gate, then commit.** `fix(ui): say that a rule to the Claude login provider is kept off`

The dialog's warning still matches the provider's name only, PR 216's stated limit. A target typed by id or as a bare model is now switched off by core and gets no line in the dialog: that is item 1 of "Needs the owner's word".

## Mutants

24 mutants of the new lines, each run against the new test file alone (run; `mutate.py` and `logs/mutants.txt`). 24 killed, 0 survived. One survived the drafter's first run and showed a missing case, which is now in the test: M21, and with it the script that returns a `request.body.model` rewrite (`logs/mutants-before-fix-round.txt`). The audit's own mutants found three more that survived, its N9, N22 and N11, now M22 to M24: the fix round added the header case to the first test and changed the `login-fallback` rule's returned chain, and each now fails 1 test, where before all 7 passed (run; `logs/fix-round/`).

| # | The change | Fails |
|---|---|---|
| M1 | `isClaudeLoginTarget` returns `false` | 5 tests |
| M2 | the set is built empty | 5 |
| M3 | the rule branch is never taken | 2 |
| M4 | profile routes are handed an empty set | 1, the profile test |
| M5 | the default chain gets no login diagnostics | 1 |
| M6 | the default chain is filtered by `isConfigured` only, so the target is reported and kept | 1 |
| M7 | the `model-chain` guard is removed | 1, "a fallback chain that is not in use" |
| M8 | a skipped fallback target switches the rule off | 2 |
| M9 | a rule's chain is reported and not filtered | 2 |
| M10 | a rule's chain loses every model | 2 |
| M11 | the chain diagnostic loses its rule id | 2 |
| M12 | the skipped diagnostics are not returned | 2 |
| M13 | `resolveRouterRule` reads `rule.fallback` again | 1 |
| M14 | the plugin hands the script seam an empty set | 1, the script test |
| M15 | the script model check is never taken | 1 |
| M16 | the script fallback check is never taken | 1 |
| M17 | the script path's default chain is `rule.fallback` again | 1 |
| M18 | `testRouteScript` hands the seam an empty set | 1 |
| M19 | the rule's message says "this fallback target is skipped" | 1 |
| M20 | the rule's diagnostic reuses `rule-model-not-configured` | 2 |
| M21 | the script check asks only about a returned `model`, not a returned rewrite | 1 |
| M22 | the script fallback check looks only at the returned chain's first model | 1, the script test |
| M23 | the script fallback check matches the text `Name/` instead of resolving | 1, the script test |
| M24 | the rule check resolves the model without the target-provider header | 1, the first test |

A builder reruns four, one per seam, and puts each back: M3, M9, M13 and M15.

## Not in this PR

- Anything in the window beyond Task F31.3's sentence: item 1 of "Needs the owner's word".
- A virtual model's base model, a rule that only sets a target-provider header, and blocking a save.
- A target that is neither a rule's nor a chain's: an agent profile's own `model`, and the model a custom router file returns. Both are resolved by the same registry with no such check (read, `llm-router-plugin.ts` line 128 and `config-compiler.ts` line 106 to 118). Not run.
- A request that asks for the login provider's model itself (scenario 8). It is refused there, as before.
- Compat or migration code: a saved config is not rewritten. The rule and the chain stay in the file as saved, and the compile reads them the new way.

## Limits

- The script seam's behaviour is proved by the unit test through `LLMRouterPlugin` and `testRouteScript`, not by a wire run.
- A chain whose only target was the login provider is left in `model-chain` mode with no models. Scenarios 4 and 10 show what that does: one attempt, the provider's own error, no delay.
- A provider is recognised as a Claude login provider only while it is enabled and bound to the plugin, as everywhere else. A rule to it comes back on by itself when the provider stops being one (test 2).
- Every request's decision carries the compile's diagnostics, so the `x-llmr-route-diagnostics` header is set on every row while such a rule or chain is saved (run, scenarios 1 to 5, 7, 10). That is how the existing codes behave too.
- The electron suite, `npm run test:e2e`, the docs build and anything in a window were not run. The wire runs are one request each, non-streaming, on `/v1/messages`.

## For the register, not built here

Found while prototyping. Each is a row for the owner's later review, with nothing decided.

- **A virtual model whose base model is on the Claude login provider answers 400 on every request to its alias** (run, scenario 11). PR 216 keeps the provider out of the Fusion dialog's pickers, so it needs a hand-edited config or a profile saved before PR 216. Nothing checks `baseModel.fixedModel`, or the vision model and its fallbacks compiled beside it (read, `gateway/core-runtime/config-compiler.ts` line 420 to 475; the vision fields not run).
- **The Logs window shows no routing diagnostic.** They are stored in the route trace of every row and the route node never renders them (read). Options B and C above are its two fixes.
- **An agent profile's `model` and a custom router's returned model can name the login provider with no check** (read, not run).
- **`getRouteDiagnostics()` has no caller** (run, grep). Option C would be its first, or it can go.
