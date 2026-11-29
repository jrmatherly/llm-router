# The routing compile keeps requests off the Claude login provider (F-GATEWAY-31)

> **Status, 2026-11-29, built, reviewed and merged.** PR F31 is PR 217, merged as `6808d018` by squash at head `760858c1`, at 18:55 UTC, on the owner's word ("Merge PR once CI is green", given with his request for a full review) (run, `gh pr view 217`). It was built as five commits, one per task: `7a2ac82b` (F31.1), `a773e060` (F31.2), `670fef13` (F31.3), `18ba478b` (F31.4) and `26f5377f` (F31.5), and the tree at `26f5377f` was byte-identical to the audited patch (the lead's word, not run for this note). Five reviews ran on `26f5377f`, all on Opus: code, failure paths, mutation (55 mutants of its own: 29 killed, 10 equal in effect, 16 gaps), type design, and comments and docs (the lead's word for the reviews and their figures). One fix round followed, six commits: `baca9440` (the web UI's notes call answered 500 once any provider had a credential, since the draft carries redacted references and the method was not among the web config methods; fixed with a test that also checks the answer holds no credential), `e6cf0a11` (a matched script result with a skipped fallback target is traced ok, not error), `7c1a0b09` (an equal notes answer keeps the shown list), `6414b956` (the Test box message has one three-value tone), `b2bbc2dc` (a docs sentence, a comment and four test names) and `760858c1` (the mutation review's tests). Suites on `760858c1` (the fix agent's runs, as the PR body gives them): core 2724 tests, 2708 pass, 0 fail, 16 skipped; UI 360 of 360; electron 47 of 47; architecture 226 of 226; typecheck and lint clean. So the Unit box's counts below are the first build's. CI on `760858c1`: Tests run `46297146317` passed its six jobs on the first attempt (Unit and architecture, Unit (Intel Mac), Docker smoke, Unit (Windows), Core (Node 26), End to end) and the docs Build passed (run, `gh run view`). **The boxes:** a ticked box was carried out in the build. The red steps stay open, since the PR body says they were not rerun: Step 2 of Tasks F31.1 to F31.4 and Steps 2, 7 and 9 of Task F31.5. The boxes that describe the PR and the Perf box, which nobody measured again, are left as they were. **The Live box is open and both looks are owed, the owner's:** the dialog's sentence and the Routing page's line, in the app. The fix round adds two looks nobody did: the web UI's Routing notes with a provider that has a key, and the Logs route dialog showing a matched script with a skipped target as ok. All four join the VM pass list. One sentence under Limits is corrected by a dated note. Register rows F-GATEWAY-31 and F-LOGS-27 are closed by the merge, and what the reviews found and nobody built is open there: F-GATEWAY-41 to F-GATEWAY-44 and F-UI-7, with F-TEST-65 to F-TEST-67 extended.

> **Status, 2026-11-29.** Rewritten on 2026-11-29 for the owner's two answers of that day (the next section). Audited the same day by a blind build on another model: the five tasks were built box by box from this text alone on a fresh copy of `90c642ea`, and the tree came out identical to `f-gateway-31-prototype-v2.patch` (run, `diff -r`). Every red and green step, the typecheck and lint after each task, the Unit box's suite counts, the base counts, the 14 wire scenarios, S1 to S3, the 14 page messages and the six rerun mutants gave what this text states (run). The audit corrected the electron suite's sentence, three Live steps (the provider it needs, the condition, the **Save** button) and one count in the register, and found six mutants of its own that survive; they are in its report, not in a task. Not built in the repository, nothing committed. The text before this one built option A of item 2 and nothing in the window beyond one sentence; it was audited by a blind build and had a fix round, and its Task F31.1 is carried over unchanged. This text builds the owner's choices as five tasks. One model combined the earlier prototype with the three decision-research patches on a scratch copy of `e937083a` and ran every count below there (`main` at `90c642ea` differs from `e937083a` under `docs/superpowers/` only: run, `git diff --stat`). The combined patch, the per-task diffs, the mutant script, the wire harness, the runner scripts and the logs are in `private/research/2026-11-29-f-gateway-31/` (git-ignored, on the owner's Mac): `f-gateway-31-prototype-v2.patch`, `v2-tasks/`, `mutate-v2.py`, `v2-tools/`, `logs/v2/`. `check-plan-v2.py` there checks every code block below against the trees those diffs build: 30 blocks, 0 mismatches, and of the 368 lines the patch adds, 355 are in this text word for word and 13 are edits to part of a line that their step describes (run). Every claim below is labelled **run** (a command of that model, on that copy) or **read** (the file at `90c642ea`).

**Goal:** a routing rule that sends requests to the Claude login provider is switched off, and that provider is dropped from fallback chains, in core's routing compile, however the target is written and wherever the config came from. The Routing page says so under the rule and under the default chain, and the rule dialog's **Test** says so for a script.

**The decided scope** (the owner's answer, second round, 2026-11-28, in [`2026-11-27-open-findings.md`](../2026-11-27-open-findings.md)): "a check in core's routing compile is its own task after PR GF2: a rule that targets the login provider is switched off and the provider is dropped from fallback chains." PR GF2 merged as PR 216 (`2db9ab9f`). The Global Constraints of [`2026-11-28-post-research-program.md`](../2026-11-28-post-research-program.md) bind this plan word for word.

## The owner's answers, 2026-11-29

He was shown the two items below with their options, the runs and the recommendations, and answered "Accept all" to the recommendations as listed.

1. **Item 1, where a switched-off rule is shown: C.** A line on the Routing page, fed by core, in this same PR.
2. **Item 2, a script's returned fallback chain that names the login provider: B, with the warning note in the Test box.** The result applies and the chain loses only the login target. **Test** shows the match, the note and the script's output together, in amber.

What follows in this section is the evidence he chose from, kept as it was put to him. **Run** in a row marked **decision research** means the researcher's run of 2026-11-29, with its patch or log in `private/research/2026-11-29-f-gateway-31/decision-research/`. The sizes and test counts in the two tables are the prototypes', not this plan's: this plan's are in the tasks.

**Item 1. May a rule this check switches off stay silent in the window?**

| Option | What the user sees | Size | Tests |
|---|---|---|---|
| **A. Silent in the window** | Nothing on the Routing page or in Logs. The rule does not apply and the request takes its normal route. The diagnostic is stored in each Logs row's route trace and counted in its `x-llmr-route-diagnostics` header. A script author sees the message in the rule dialog's **Test** result. **Decision research:** request logs are off by default (`packages/core/src/config/default-config.ts` line 125, `requestLogs: false`, read), so on a default install there is no Logs row to hold that trace and A leaves nothing in the window at all (the researcher's statement; the default is what was read again). With logs on, the researcher counts four steps to a diagnostics count of `1`, and the message itself is never shown | 0 lines beyond this plan | none beyond this plan |
| **B. A "Routing note" in a Logs row's route node** | Open a Logs row, open its route, pick the `router.route-output` node: one box per diagnostic with its message. It shows on every request's row while the rule is saved, because the compile's diagnostics ride on every decision | 8 lines in `components/network-logs.tsx`, and `LogRouteHopDetails` exported (run, prototyped: `option-b-logs-note.patch`) | 1 component test, 1 of 1 passes (run). The test as kept needs three more fields on its hop to type-check |
| **C. A line on the Routing page, from core** | Under the rule's row, and under the default chain's control, the diagnostic's message, for a target written by name, id or bare model and for a hand-edited config. As prototyped it shows every compile diagnostic with source `rule` or `default`, whatever its code, so a rule that is off for an unconfigured model gets its line too | **Decision research: prototyped**, `option-c-routing-page-notes.patch`, on top of this plan: 35 source lines in 9 files (`git apply --numstat`, run), where this row first estimated 45 to 60. A `gatewayService.routeDiagnostics(config)` method, the IPC and web-bridge wiring, a fetch effect in `App.tsx` and 14 lines in `components/routing.tsx`. It needs his look in the window | 27 test lines: 1 core test and 1 `RoutingView` component test. The `App.tsx` fetch effect has no test |
| **D. A note on the rule's row, UI only** (decision research) | Under a saved rule whose rewrite names the login provider: "This rule sends requests to a … model, so LLMR keeps it off." It matches by the provider's name only, as PR 216's dialog warning does, so a target written by id or as a bare model, a chain and a hand-edited script get no line | 2 lines in `components/routing.tsx` (`option-d-row-note.patch`, run) | 1 component test, 9 lines |
| **E. One console line per gateway start** (decision research) | Nothing in the window, ever. The gateway's console gets `[routing] <message>` for each compile diagnostic at start, from `getRouteDiagnostics()`, which would be that function's first caller (F-GATEWAY-36). Seen in a wire run: `logs/wire-optE-log.log` (run) | 1 line in `gateway/application/gateway-service.ts` (`option-e-log-line.patch`, run) | none |

What he accepted with C, as it was put to him: it is UI scope beyond the decided task, with a new IPC channel and a fetch on every change of the draft config, and it needs his look in the window before a merge. What weighed for it: A swaps a loud failure for a quiet one (on `main` such a rule answers 400, with the check it answers 200 from a provider the rule's author did not pick), request logs are off by default so A leaves no trace in the window, D covers only what PR 216 already covers and E never reaches the window.

**Item 2. When a script's returned fallback chain names the login provider, is the whole result dropped or only that target?**

| Option | What the user sees | Size | Tests |
|---|---|---|---|
| **A. The whole result is invalid (as built)** | The rule does not apply and the request takes the next rule or its normal route, though the script picked a working model. The result gets `script-invalid-result`, stored and counted as in item 1's A. The rule dialog's **Test** shows "Script fallback names "…", which is on a Claude login provider. … so this result is not applied." in place of "Matched" (run, `testRouteScript`). **Decision research, on the wire:** in S2 the request is answered 200 by the default chain, and in S3 the working `Provider/spare` the script returned is thrown away with the rest and the client gets 500 (the table below) | 0 lines beyond this plan | in Task F31.2's test |
| **B. Only that target is dropped** | The result applies with the login target taken out of its returned chain, as decision 4 does for a saved rule's chain. A `claude-login-target` diagnostic is stored in the Logs row's route trace and counted in its header, and nothing in the window shows it, as in item 1's A. **Test** returns `matched: true, ok: false`, so the dialog shows "Script fallback names "…" … so this fallback target is skipped." in the error style, and not "Matched" or the script's output (run). **Decision research, on the wire:** in S3 the request is answered 200 by `Provider/spare`, and in S2 the returned chain is empty, the default chain is not used and the client gets 500 where A answers 200 (the table below) | `route-script-result.ts` 12 lines added, 6 removed, in one file (run, prototyped: `option-script-chain-drop.patch`, on top of this plan) | The same 7 tests, 7 pass. The script test moves the `login-fallback` rule into a second route and adds a second **Test** call, 11 lines added and 4 removed. Three mutants of B's lines each fail 1 test. `npm run typecheck` and lint pass (all run) |
| **B with a warning tone in the Test box** (decision research) | B, and **Test** shows "Matched", the skipped-target note and the script's output together, in amber. The Test box has two styles today, ok and error, so the amber one is new | On top of B: `components/routing.tsx` 11 lines added, 7 removed (`option-b-test-warning.patch`, `git apply --numstat`, run) | 1 component test, 8 lines added and 1 removed. Its run is the researcher's, with no log of it in the folder |

**Three wire cases for a script's returned chain** (run by the researcher, and run again on this plan's combined tree, where the B column was observed again: 500, 500 and 200, with route reasons `script:s1`, `script:s2` and `script:s3`; `logs/v2/wire-script-v2.log`). In each the script returns `Provider/native`, which answers 500, and `Provider/spare` answers 200. One request each, one machine.

| # | The returned chain, and the default chain | On `main` | A, as built | B |
|---|---|---|---|---|
| S1 | [login], default chain off | 400 in 1416 ms, two attempts | 500 in 473 ms, reason `default` | 500 in 439 ms, reason `script:s1` |
| S2 | [login], default chain [`Provider/spare`] | 400 in 1030 ms | 200 in 1034 ms from `Provider/spare`, by the default chain | 500 in 37 ms, one attempt: the returned chain is empty and the default chain is not used |
| S3 | [login, `Provider/spare`], default chain off | 200 in 3059 ms, after a 500 and a 400 at the login provider | 500 in 24 ms, one attempt: `Provider/spare` is thrown away with the result | 200 in 1034 ms from `Provider/spare` |

What he accepted with B, as it was put to him: in S2 a returned chain whose only target is the login provider becomes an empty chain, the default chain is not used and the client gets 500 where A answers 200. What weighed for it: his words are "dropped from fallback chains", A throws away a working route because of one fallback entry (S3), and decision 4 already treats a saved rule's own chain the same way.

## What is there today

Read at `90c642ea`, except where marked run. The code under `packages/` and `docs/src/` is the same as at `e937083a`.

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
- **The Test box.** `testScript` in `components/routing.tsx` builds its text at line 475 to 479: a result that is `ok` shows "Matched" or "Not matched", the time and the script's output, and one that is not shows only the diagnostics' messages. The box has two styles, ok and error (line 620 to 627). `testRouteScript` answers `ok: false` whenever the normalized result has a diagnostic (`gateway-service.ts` line 627).
- **The Routing page's rows** are the Router's own rules and nothing else (`buildRoutingRuleRows`, `shared/routing.ts` line 349). A profile's routes are edited on the Profiles page.
- **The wiring from the window to core is pinned by a test.** `tests/architecture/web-rpc-contract.test.mjs` fails when the web bridge calls a method the management server has no handler for, or the preload script invokes a channel the main process has no handler for.
- **UI tests have no DOM.** `grep -rn "jsdom\|happy-dom\|react-test-renderer\|@testing-library" packages/ui package.json` gives nothing (run). Component tests render to a string with `renderToStaticMarkup`, so an effect never runs in one. None of `App.tsx`'s effects has a test. The pattern the suite does have is a pure helper under `shared/` with a unit test of its own, as `shared/polling.ts` has `test/unit/polling.test.ts`.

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

The 14 scenarios were run again on this plan's combined tree: 14 tests, 14 pass, and the status, route reason and diagnostics count of every scenario equal the earlier run's, line for line (run, a diff of the two logs with the timings cut out; `logs/v2/wire-v2.log`).

## Decisions made here, with their evidence

1. **How the login provider is identified:** the target is resolved by `ModelRegistry.resolve`, and it is a Claude login target when the result is a provider model whose provider's name is in `claudeLoginProviderNames(config)`. No matching on the text of the target. A name, an id, a comma form, a bare model, and a bare model under a rewrite that sets the target-provider header to the login provider are each asserted in Task F31.1's first test (run), and scenarios 1 to 3 are the wire proof (run). Limit: two providers with the same name are one name in the set, as everywhere else that list is used (read). The binding matches names ignoring case, so an enabled provider with no binding of its own whose name equals the bound one's, in any case, is a Claude login provider too, and a rule to it is switched off (run, the audit's attack on `claude code api` beside `Claude Code API`).
2. **No module state.** The set is built once in `compileRouterConfig` and passed to the two functions that need it as an argument. The script seam, which runs per request, reads it from the compiled config (`claudeLoginProviderNames` on `CompiledRouterConfig`). The first prototype's `let loginNames` is gone.
3. **One diagnostic code of its own, `claude-login-target`,** for a rule, a chain and a script result. The diagnostic's `source` and `ruleId` already say which it is. Mutant M20, the code swapped back to `rule-model-not-configured`, fails two tests (run).
4. **A rule's own chain drops the provider and the rule stays on.** The owner's words are "dropped from fallback chains", and scenario 10 shows a rule's own chain has the same 1 s delay and 400 as the default chain. Switching the rule off, which is what an unconfigured model in its chain does today, would undo a rule whose target works. Cost: `CompiledRouterRule` gains `fallback`, and `resolveRouterRule` reads it instead of `rule.fallback`. A chain in a mode other than `model-chain` is left as it is and gets no diagnostic, as the existing check does (test 4, mutant M7).
5. **The script seam is in.** A script rule is a rule, the seam is one function, and without it a script that returns the provider still routes there: with Task F31.1 alone the decision's model is the login provider's (run, Task F31.2's red), and from there it is scenario 1's 400 (read: the same decision path as a condition rule, `llm-router-plugin.ts` line 1349 to 1357; not run on the wire). Three ways a script can name the provider are covered: `model`, a `request.body.model` rewrite it returns, and a `fallback` it returns. The first two give a `claude-login-target` diagnostic and the rule does not match. The third is the owner's B: the result applies, the returned chain loses the login target, and the result carries a `claude-login-target` diagnostic that says "so this fallback target is skipped". An unconfigured model in a returned chain still makes the whole result invalid, as today (line 129 to 130). The check on a returned chain does not look at the chain's mode, as the unconfigured-model check beside it does not.
6. **The virtual model's base model is out.** It is not a rule and not a fallback chain, it is compiled in another file, and scenario 11 shows it is a real fault of its own: 400 on every request to the alias. What a fix does with such a profile (drop it, refuse the save, leave the alias unanswered) is not decided by the owner's sentence. PR 216 already keeps the provider out of the Fusion pickers. It goes to the register (below).
7. **A rule that only sets a target-provider header is out.** Scenarios 9 to 9c: the request is answered by the other provider, with the other provider's key. No request reached the login provider in the three runs.
8. **The two false sentences are corrected in this PR** (Task F31.3), since this PR is what makes them false. The dialog's sentence was looked at again with the Routing page line in mind and is kept as "so LLMR keeps it off.": it is true, the dialog is opened from the Routing page, and the page's own line appears under the rule as soon as the dialog is closed with **Add**. Pointing at the page from the dialog ("and says so on the Routing page") was considered and not built: it is one more pinned sentence for a place the user is already looking at. The docs get the page's line as a second sentence in Task F31.5.
9. **The Test box: one function for the text, one small component for the box.** `routeScriptTestMessage` turns a test result into the text and the tone, and `RouteScriptMessage` draws the box. Both are exported so a test can render the box to a string and see its colour: the dialog's own box is behind a click, which a test without a DOM cannot make. A result that matched and carries a diagnostic is the only new case, and it is amber. The amber is `bg-amber-500/10`, the same strength as the box's green and red, where the research prototype had `/5`.
10. **The Routing page shows every compile diagnostic whose source is `rule` or `default`, whatever its code.** So a rule that is off for an unconfigured model, an unreadable prefilter or an invalid rewrite gets its line too, with the message core already writes. The 14 messages that can appear were printed from the combined tree and read on purpose (the table under Task F31.5). A diagnostic whose source is `profile` or `builtin` is not drawn: the page has no row for it.
11. **Core is asked with the draft config, not the running one.** `gatewayService.routeDiagnostics(config)` compiles the config it is handed and returns the diagnostics, so the line follows the page's own list of rules, saved or not, and goes when the rule is removed. It keeps nothing and touches no running state. It compiles without the script runtime's validation errors, so a script whose file fails validation at gateway start has no line (Limits).
12. **The fetch is a function with a test, and `App.tsx` keeps one line of it.** `watchRouteDiagnostics` in `shared/routing.ts` asks, drops an answer that arrives after a newer draft, and clears the list when the call fails. The research prototype had this inline in an effect with no test. `RoutingView`'s `diagnostics` prop is required, not optional as prototyped, so the type check fails if `App.tsx` stops passing it. The fetch is not limited to the time the Routing page is open: one compile is 0.05 to 0.08 ms for 50 rules (run, Perf), and a gate would be one more branch no test reaches.
13. **The new entries sit in alphabetical place**, after the `reset…` and `restart…` entries of each file, where the research prototype had them beside `testRouteScript`. The web handler has a test of its own in the management server's test file, which the prototype did not have.

## PR F31: A rule or a fallback chain never sends a request to the Claude login provider

- [x] **Depends on:** PR 216, merged. Branch `fix/routing-claude-login-compile-check` from `main`. Line numbers in the tasks are the file's at `90c642ea`, before any task's edit.
- [ ] **Files (19):** `packages/core/src/routing/contracts.ts`, `packages/core/src/routing/config-compiler.ts`, `packages/core/src/routing/route-script-result.ts`, `packages/core/src/gateway/llm-router-plugin.ts`, `packages/core/src/gateway/application/gateway-service.ts`, `packages/core/src/contracts/ipc-channels.ts`, `packages/core/src/web/management-server.ts`, `packages/core/test/unit/gateway/claude-login-route-target.test.mjs` (new), `packages/core/test/unit/web/web-management-server.test.mjs`, `packages/electron/src/main/ipc.ts`, `packages/electron/src/main/preload.ts`, `packages/ui/src/pages/home/App.tsx`, `packages/ui/src/pages/home/components/routing.tsx`, `packages/ui/src/pages/home/shared/routing.ts`, `packages/ui/src/types/electron.d.ts`, `packages/ui/src/web-client-bridge.ts`, `packages/ui/test/component/routing-claude-login.test.tsx`, `packages/ui/test/unit/routing.test.ts`, `docs/src/content/docs/en/configuration/routing.md`.
- [ ] **The one change:** the routing compile treats a target on a Claude login provider as unusable: a rule to it is not active, a chain loses it, a script result that names it as its model is not applied and one that names it in a returned chain loses it there. The window says so in the two places a rule's author looks.
- [ ] **Result you see:**
  - With a Claude Code API provider on and a rule saved that rewrites `request.body.model` to one of its models, a request the rule matches is answered by its normal route with 200, where `main` answers 400. With that provider as a fallback target and the first provider failing, the client gets the first provider's own error at once, where `main` waits 1 s and answers 400.
  - On the Routing page, under that rule's row, an amber line with core's message, which ends "so this rule is off." Under **Default on failure**, one amber line for each target the default chain loses, which ends "so this fallback target is skipped." The line is there for a target written by name, by id or as a bare model, for a hand-edited config, and as soon as the rule is in the page's list.
  - The page shows every note the routing compile has for a Router rule or for the default chain, not only this one. A rule that is off because its model is not configured shows `Router rule "…" references unconfigured model "…".`, and so on for the other codes (the table under Task F31.5). Before this PR the window showed none of them.
  - In the rule dialog, the warning under a typed login-provider target ends "so LLMR keeps it off."
  - In the rule dialog's **Test**, a script that matched and returned a fallback chain with a login-provider target shows an amber box: "Matched", the time, the note that the target is skipped, and the script's output. A script whose result names that provider as its model shows the red box with the message, as any refused result does.
- [x] **Unit:** the gateway entry is set for every core run: `LLMR_TEST_GATEWAY_ENTRY=<checkout>/node_modules/@the-next-ai/ai-gateway/bin/next-ai-gateway.js`. All counts are run, on the combined tree, under an empty home.
  - `node build/test.mjs core && node --test .test-dist/core/test/unit/gateway/claude-login-route-target.test.js .test-dist/core/test/unit/web/web-management-server.test.js`: 8 of 8 in the first file and 36 of 36 in the second.
  - `node build/test.mjs ui && node --test .test-dist/ui/test/component/routing-claude-login.test.js .test-dist/ui/test/unit/routing.test.js`: 17 tests, 17 pass (8 and 9).
  - `npm run test:core`: 2723 tests, 2707 pass, 0 fail, 16 skipped, where `e937083a` gives 2714, 2698, 0 and 16 (the base figure is the earlier draft's run).
  - `npm run test:ui`: 359 of 359, where the base gives 356. `npm run test:electron`: 46 of 46, with no test added; it opens no window, since `build/run-tests.mjs` runs the Electron binary as Node (`ELECTRON_RUN_AS_NODE=1`). `npm run test:architecture`: 226 of 226.
  - `npm run typecheck` and `rtk bypass npm run lint` pass.
- [x] **Wire:** the two tables above. Both harnesses print and assert nothing, so read the statuses against the tables. To run them again: copy `private/research/2026-11-29-f-gateway-31/wire-scenarios.test.mjs` to `packages/core/test/integration/gateway/f31-wire.test.mjs` and `decision-research/wire-script-chain.test.mjs` to `packages/core/test/integration/gateway/f31-script-wire.test.mjs`, build with `node build/test.mjs core`, run each file through `run-isolated.mjs` from the research folder with the gateway entry set (`node run-isolated.mjs <checkout> <an empty scratch folder> .test-dist/core/test/integration/gateway/f31-wire.test.js`; `v2-tools/t.sh` there is the wrapper that was used), and delete the two copies. Expected (run): 14 tests, 14 pass, and 3 tests, 3 pass, with no refused connection. S1 to S3 read 500, 500 and 200, the B column.
- [ ] **Live:** the owner's look at two things. Neither was looked at by anyone: both need the app, and the model that wrote this looked at nothing in a window. It needs a Claude Code API provider that is on, named `Claude Code API` (the name an import gives it) and listing `claude-sonnet-5` (the model an import gives it), on a config whose rules and default chain have no note of their own.
  1. **The dialog's sentence.** Routing, **Add**, and type `Claude Code API/claude-sonnet-5` as the value of the `request.body.model` row. Pass: the line under the rewrite rows reads "This rule sends requests to a Claude Code API model, so LLMR keeps it off. Only a Claude Code profile with Sign in with my Claude login on can use that provider, and its requests go there before any routing rule runs."
  2. **The Routing page's line.** In the same dialog give the rule the name `To login` and a condition (any header name and value), and press **Add**. Pass: under the `To login` row, across the row's full width, an amber line with a warning icon reads `Router rule "To login" names "Claude Code API/claude-sonnet-5", which is on a Claude login provider. Only a Claude Code profile in Claude login mode can use that provider, and its requests go there before any routing rule runs, so this rule is off.` No other row has a line. Then edit the rule, change the value to `Nope/none` and press **Save**. Pass: the line now reads `Router rule "To login" references unconfigured model "Nope/none".` Then remove the rule. Pass: the line goes with it. What to judge by eye, since no test can: the line's spacing under the row and under **Default on failure**, and that it does not push the row's columns out of line.
  - The amber Test box is not in his look. Its text and its colour are pinned by Task F31.4's test.
- [ ] **Perf:** per compile, one `Set` and one `resolve` per fallback model. Per request, one `Set.has` for a script rule that matched, and one `resolve` per model of a chain the script returned. In the window, one call to core and one compile each time the draft config changes, on any page. `routeDiagnostics` in process: 0.05 to 0.08 ms a call for a config with 50 rules and 3 providers (run, three rounds of 1000 calls, one machine; `logs/v2/page-messages.log`). Not measured: the IPC round trip, which copies the whole config each time, and a config with many providers.

#### Task F31.1: The compile check, for rules and chains

**Files:**
- Modify: `packages/core/src/routing/contracts.ts`, `packages/core/src/routing/config-compiler.ts`, `packages/core/src/gateway/llm-router-plugin.ts`
- Create: `packages/core/test/unit/gateway/claude-login-route-target.test.mjs`

- [x] **Step 1: The failing tests**, as the new file. Each goes through `LLMRouterPlugin.routeRequest` and asserts the decision a request gets.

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
- [x] **Step 3: The code**, in `routing/contracts.ts`: add `| "claude-login-target"` as the first member of `RouteDiagnosticCode`, above `"custom-model-not-configured"`.
- [x] **Step 4: The check**, in `routing/config-compiler.ts`.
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
- [x] **Step 5: The reader**, in `gateway/llm-router-plugin.ts`, `resolveRouterRule` (line 1275): `const fallback = compiledRule.fallback ?? options.defaultFallback;`
- [x] **Step 6: Run it again.** Expected (run): 6 tests, 6 pass. `npm run typecheck` and `rtk bypass npm run lint` passed with this task alone in place in the earlier draft's run; `v2-tasks/task-1.diff` in the research folder is this task alone.
- [x] **Step 7: Commit.** `fix(routing): switch off a rule that targets the Claude login provider and drop it from fallback chains`

#### Task F31.2: A script rule's result

**Files:**
- Modify: `packages/core/src/routing/config-compiler.ts`, `packages/core/src/routing/route-script-result.ts`, `packages/core/src/gateway/llm-router-plugin.ts`, `packages/core/src/gateway/application/gateway-service.ts`, `packages/core/test/unit/gateway/claude-login-route-target.test.mjs`

- [x] **Step 1: The failing test.** In the test file, the import block becomes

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
  const decision = await route(config, { scriptRuntime: runtime, scriptValidationErrors });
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
  const dropped = await route(loginConfig((value) => { value.Router.rules = dropRules; }), { scriptRuntime: runtime, scriptValidationErrors: dropErrors });
  assert.equal(dropped.reason, "script:login-fallback");
  assert.deepEqual(dropped.fallback, chain("Provider/native"));
  assert.deepEqual(loginDiagnostics(dropped).map(({ model, ruleId }) => ({ model, ruleId })), [{ model: "claude-sonnet-5", ruleId: "login-fallback" }]);
  assert.match(loginDiagnostics(dropped)[0].message, /^Script fallback names ".+ so this fallback target is skipped\.$/);

  t.after(() => gatewayService.stop());
  const tested = await gatewayService.testRouteScript(config, { request: { body: { messages: [], model: "Provider/native" } }, script: rules[0].script });
  assert.equal(tested.ok, false);
  assert.equal(tested.matched, false);
  assert.deepEqual(tested.diagnostics.map((diagnostic) => diagnostic.code), ["claude-login-target"]);
  const testedDrop = await gatewayService.testRouteScript(config, { request: { body: { messages: [], model: "Provider/native" } }, script: dropRules[0].script });
  assert.deepEqual({ matched: testedDrop.matched, ok: testedDrop.ok }, { matched: true, ok: false });
  assert.deepEqual(testedDrop.diagnostics.map((diagnostic) => diagnostic.code), ["claude-login-target"]);
});
```

  The `login-fallback` rule runs in a second route of its own, because with B it matches and would end the first route. It returns a chain whose login target is second and written as a bare model, so the check must look at every model and resolve each.

- [ ] **Step 2: Run it.** Expected (run, on top of Task F31.1): 7 tests, 6 pass, 1 fail, the new one, on `decision.model`: actual `'Claude Code API/claude-sonnet-5'`, expected `'Provider/spare'`. The file builds, because the test build does not type-check.
- [x] **Step 3: The compiled config carries the names**, in `routing/config-compiler.ts`: `CompiledRouterConfig` gains `claudeLoginProviderNames: ReadonlySet<string>;` as its first member, `compileRouterConfig` returns `claudeLoginProviderNames: loginNames,` as its first entry, and `isClaudeLoginTarget` and `claudeLoginTargetMessage` become `export function`.
- [x] **Step 4: The seam**, in `routing/route-script-result.ts`.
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
  - In the `return` that follows it, the last of `normalizeRouteScriptResult`, the line `diagnostics: [],` becomes

```ts
    diagnostics: (fallbackResult.skipped ?? []).map((skipped) => ({
      code: "claude-login-target",
      message: claudeLoginTargetMessage("Script fallback", skipped, "this fallback target is skipped"),
      model: skipped,
      ruleId: rule.id,
      source
    })),
```

  - `normalizeScriptFallback` gains a fourth parameter `claudeLoginProviderNames: ReadonlySet<string>`, its return type becomes `{ error?: string; fallback?: RouterFallbackConfig; skipped?: string[] }`, and everything after its `if (missing) return ...` line, down to the function's closing brace, becomes

```ts
  const skipped = normalizedModels.filter((model) => isClaudeLoginTarget(claudeLoginProviderNames, modelRegistry.resolve(model)));
  return {
    fallback: {
      mode,
      models: normalizedModels.filter((model) => !skipped.includes(model)),
      retryCount: retryCount as number
    },
    skipped
  };
```

- [x] **Step 5: The two callers.** Each `normalizeRouteScriptResult({` call gains `claudeLoginProviderNames: compiled.claudeLoginProviderNames,` as its first entry: `gateway/llm-router-plugin.ts` line 1320 and `gateway/application/gateway-service.ts` line 617. Both have `compiled` in scope (read).
- [x] **Step 6: Run it again.** Expected (run): 7 tests, 7 pass.
- [x] **Step 7: The gate, then commit.** `fix(routing): do not apply a script rule's result that names the Claude login provider, and drop it from a chain the script returns`

#### Task F31.3: The two sentences this makes false

**Files:**
- Modify: `packages/ui/src/pages/home/components/routing.tsx`, `packages/ui/test/component/routing-claude-login.test.tsx`, `docs/src/content/docs/en/configuration/routing.md`

- [x] **Step 1: The failing test.** In `routing-claude-login.test.tsx`, the two patterns that end `model, and each one is refused\./` (lines 18 and 71) end `model, so LLMR keeps it off\./` instead.
- [ ] **Step 2: Run it.** `node build/test.mjs ui && node --test .test-dist/ui/test/component/routing-claude-login.test.js`. Expected (run): 6 tests, 5 pass, 1 fail, "a typed model rewrite that names the Claude login provider is warned about".
- [x] **Step 3: The sentence**, in `components/routing.tsx` line 687: `This rule sends requests to a {claudeLoginTarget} model, so LLMR keeps it off. Only a Claude Code profile with Sign in with my Claude login on can use that provider, and its requests go there before any routing rule runs.` Only the words between "model," and "Only" change.
- [x] **Step 4: The docs sentence**, in `docs/src/content/docs/en/configuration/routing.md` line 486. Its last sentence, "A request that a rule or a fallback sends there is refused.", becomes "LLMR keeps a rule that sends requests there off, and skips it as a fallback target." Task F31.5 adds one more sentence after it.
- [x] **Step 5: Run it again.** Expected (run): 6 tests, 6 pass.
- [x] **Step 6: The gate, then commit.** `fix(ui): say that a rule to the Claude login provider is kept off`

The dialog's warning still matches the provider's name only, PR 216's stated limit. A target typed by id or as a bare model is switched off by core and gets no line in the dialog. It gets the Routing page's line once the dialog is closed with **Add** (Task F31.5).

#### Task F31.4: The Test box shows a match with a skipped target as a warning

**Files:**
- Modify: `packages/ui/src/pages/home/components/routing.tsx`, `packages/ui/test/component/routing-claude-login.test.tsx`

- [x] **Step 1: The failing test.** In `routing-claude-login.test.tsx`, the two import lines 4 and 5 become

```tsx
import type { GatewayProviderConfig, RouterRuleRewriteOperation, RouteScriptTestResult } from "@llmr/core/contracts/app.ts";
import { AddRoutingRuleDialog, RouteScriptMessage, routeScriptTestMessage, RouterFallbackControl, RoutingView } from "@llmr/ui/pages/home/components/routing.tsx";
```

  and this test goes at the end, after one blank line. Its three results are the three boxes: a match with a note, a refusal, and a plain match.

```tsx
test("a script test that matched with a fallback target skipped shows the match, the note and the output in amber", () => {
  const note = "Script fallback names \"claude-sonnet-5\", so this fallback target is skipped.";
  const box = (result: RouteScriptTestResult) => renderToStaticMarkup(<RouteScriptMessage message={routeScriptTestMessage(result)} />);
  const skipped: RouteScriptTestResult = { diagnostics: [{ code: "claude-login-target", message: note }], durationMs: 3, matched: true, ok: false, output: { model: "Provider/spare" } };
  assert.equal(routeScriptTestMessage(skipped).text, `Matched · 3ms\n${note}\n{\n  "model": "Provider/spare"\n}`);
  assert.match(box(skipped), /amber/);
  assert.doesNotMatch(box(skipped), /destructive|emerald/);

  const refused = box({ diagnostics: [{ code: "claude-login-target", message: "This result is not applied." }], durationMs: 3, matched: false, ok: false, output: { model: "x" } });
  assert.match(refused, />This result is not applied\.<\/pre>$/);
  assert.match(refused, /destructive/);
  assert.doesNotMatch(refused, /amber|emerald/);

  const fine = box({ diagnostics: [], durationMs: 3, matched: true, ok: true, output: { model: "Provider/spare" } });
  assert.match(fine, />Matched · 3ms\n\{\n {2}&quot;model&quot;: &quot;Provider\/spare&quot;\n\}<\/pre>$/);
  assert.match(fine, /emerald/);
  assert.doesNotMatch(fine, /amber|destructive/);
});
```

- [ ] **Step 2: Run it.** `node build/test.mjs ui`. Expected (run): the build stops with 2 errors, `No matching export in "packages/ui/src/pages/home/components/routing.tsx" for import "RouteScriptMessage"` and the same for `"routeScriptTestMessage"`. No test runs, so there is no count.
- [x] **Step 3: The text and the box**, in `components/routing.tsx`.
  - The import from `@llmr/core/contracts/app` (line 15 to 19) gains `  type RouteScriptTestResult,` as its third member, above `type RouterRuleScript`.
  - Between that import and `export function RoutingView({`, with one blank line above and one below:

```tsx
type RouteScriptMessageState = { ok: boolean; text: string; warning?: boolean };

export function routeScriptTestMessage(result: RouteScriptTestResult): RouteScriptMessageState {
  const notes = result.diagnostics.map((diagnostic) => diagnostic.message).join("\n");
  if (!result.ok && !result.matched) return { ok: false, text: notes };
  const output = result.output === undefined ? "" : `\n${JSON.stringify(result.output, null, 2)}`;
  return { ok: result.ok, text: `${result.matched ? "Matched" : "Not matched"} · ${Math.round(result.durationMs ?? 0)}ms${notes ? `\n${notes}` : ""}${output}`, warning: !result.ok };
}

export function RouteScriptMessage({ message }: { message: RouteScriptMessageState }) {
  return (
    <pre className={cn(
      "sm:col-span-2 max-h-48 overflow-auto whitespace-pre-wrap rounded-md border px-3 py-2 text-xs",
      message.ok ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200" : message.warning ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300" : "border-destructive/30 bg-destructive/10 text-destructive"
    )}>
      {message.text}
    </pre>
  );
}
```

  - In `AddRoutingRuleDialog`, the state at line 395 becomes `const [scriptMessage, setScriptMessage] = useState<RouteScriptMessageState>();`
  - In `testScript`, the five lines from `const result = await llmr.testRouteScript(` to `setScriptMessage({ ok: result.ok, text: details });` (line 475 to 479) become the one line `setScriptMessage(routeScriptTestMessage(await llmr.testRouteScript({ request, script: scriptFromDraft() })));`, at the same indent.
  - The eight lines from `{scriptMessage ? (` to its `) : null}` (line 620 to 627) become the one line `{scriptMessage ? <RouteScriptMessage message={scriptMessage} /> : null}`, at the same indent. `validateScript` and the two `catch` blocks keep setting `{ ok, text }` as they do.
- [x] **Step 4: Run it again.** `node build/test.mjs ui && node --test .test-dist/ui/test/component/routing-claude-login.test.js`. Expected (run): 7 tests, 7 pass.
- [x] **Step 5: The gate, then commit.** `fix(ui): show a script test that matched with a fallback target skipped as a warning`

#### Task F31.5: The Routing page shows the compile's notes

**Files:**
- Modify: `packages/core/src/gateway/application/gateway-service.ts`, `packages/core/src/contracts/ipc-channels.ts`, `packages/core/src/web/management-server.ts`, `packages/electron/src/main/ipc.ts`, `packages/electron/src/main/preload.ts`, `packages/ui/src/types/electron.d.ts`, `packages/ui/src/web-client-bridge.ts`, `packages/ui/src/pages/home/shared/routing.ts`, `packages/ui/src/pages/home/components/routing.tsx`, `packages/ui/src/pages/home/App.tsx`, `docs/src/content/docs/en/configuration/routing.md`
- Test: `packages/core/test/unit/gateway/claude-login-route-target.test.mjs`, `packages/core/test/unit/web/web-management-server.test.mjs`, `packages/ui/test/component/routing-claude-login.test.tsx`, `packages/ui/test/unit/routing.test.ts`

**The messages the page can show**, printed from the combined tree by `page-messages.test.mjs` in the research folder (run, `logs/v2/page-messages.log`) and read for how they sit under a rule's row. All 14 are true where they appear. Only the three new ones say what LLMR does about it: the others name the fault and leave "so the rule is off" unsaid. That wording is left as it is (For the register).

| Code | Under | The message |
|---|---|---|
| `rule-rewrite-invalid` | the rule | `Router rule "N" has an invalid rewrite: Route rewrite path "response.body.x" must start with request.` |
| `rule-condition-invalid` | the rule | `Router rule "N" has a condition LLMR cannot read. Fix its left, operator and right, or remove it.` |
| `script-source-invalid` | the rule | `Router rule "N" does not contain a script.` |
| `script-source-invalid` | the rule | `Router rule "N" requires a local JavaScript file.` |
| `script-source-invalid` | the rule | `Router rule "N" script file must use a .js, .mjs, or .cjs extension.` |
| `script-source-invalid` | the rule | `Router rule "N" script timeout must be between 10 and 30000 ms.` |
| `script-api-unsupported` | the rule | `Router rule "N" uses an unsupported script API or language.` |
| `rule-model-not-configured` | the rule | `Router rule "N" references unconfigured model "Provider/missing".` |
| `rule-provider-model-conflict` | the rule | `Router rule "N" targets provider "Other" but model "Provider/native" belongs to "Provider".` |
| `fallback-model-not-configured` | the rule | `Router rule "N" references unconfigured fallback model "Provider/missing".` |
| `claude-login-target` | the rule | `Router rule "N" names "Claude Code API/claude-sonnet-5", which is on a Claude login provider. … so this rule is off.` |
| `claude-login-target` | the rule | `Router rule "N" fallback names "Claude Code API/claude-sonnet-5", which is on a Claude login provider. … so this fallback target is skipped.` |
| `fallback-model-not-configured` | the default chain | `Router fallback references unconfigured model "Provider/missing".` |
| `claude-login-target` | the default chain | `Router fallback names "Claude Code API/claude-sonnet-5", which is on a Claude login provider. … so this fallback target is skipped.` |

- [x] **Step 1: The failing core tests.** At the end of `claude-login-route-target.test.mjs`, after one blank line:

```js
test("the Routing page is given the compile's diagnostics, whatever their code", () => {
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
```

  In `web-management-server.test.mjs`, directly above `test("startGateway reuses an already healthy LLMR gateway` (line 415), followed by one blank line. It uses the file's own `rpc` helper.

```js
test("web RPC answers routeDiagnostics with the routing compile's diagnostics for the config it is sent", async () => {
  const { startWebManagementServer } = await import("@llmr/core/web/management-server.ts");
  const authToken = "test-web-auth-token";
  const runtime = await startWebManagementServer({ authToken, host: "127.0.0.1", port: 0, startGateway: false });
  try {
    const config = {
      Providers: [{ id: "provider", models: ["native"], name: "Provider", type: "anthropic_messages" }],
      Router: {
        fallback: { mode: "off", models: [], retryCount: 0 },
        rules: [{ condition: { left: "request.url", operator: "contains", right: "/v1" }, enabled: true, id: "to-missing", name: "To missing", rewrites: [{ key: "request.body.model", operation: "set", value: "Provider/missing" }], type: "condition" }]
      }
    };
    const payload = await rpc(runtime.url, authToken, "routeDiagnostics", [config]);
    assert.equal(payload.ok, true);
    assert.deepEqual(payload.value, [{ code: "rule-model-not-configured", message: 'Router rule "To missing" references unconfigured model "Provider/missing".', model: "Provider/missing", ruleId: "to-missing", source: "rule" }]);
  } finally {
    await runtime.close();
  }
});
```

- [ ] **Step 2: Run them.** `node build/test.mjs core && node --test .test-dist/core/test/unit/gateway/claude-login-route-target.test.js .test-dist/core/test/unit/web/web-management-server.test.js`. Expected (run): in the first file 8 tests, 7 pass, 1 fail, on `TypeError: gatewayService.routeDiagnostics is not a function`. In the second 36 tests, 35 pass, 1 fail, the new one (that count was run with the handler line of Step 4 alone left out).
- [x] **Step 3: Core's answer**, in `gateway/application/gateway-service.ts`. After the `compileRouterConfig` import line: `import type { RouteDiagnostic } from "@llmr/core/routing/contracts";`. Directly above `validateRouteScript(request: RouteScriptValidationRequest)` (line 571), followed by one blank line:

```ts
  routeDiagnostics(config: AppConfig): RouteDiagnostic[] {
    return compileRouterConfig(config).diagnostics;
  }
```

- [x] **Step 4: The wiring.** One entry in each of six files, each directly after the line named.
  - `packages/core/src/contracts/ipc-channels.ts`, after `appResetOverviewStatistics` (line 68):

```ts
  appRouteDiagnostics: "llmr:app:route-diagnostics",
```

  - `packages/core/src/web/management-server.ts`, in `rpcHandlers`, after `resetOverviewStatistics` (line 495):

```ts
  routeDiagnostics: (config) => gatewayService.routeDiagnostics(config as AppConfig),
```

  - `packages/electron/src/main/ipc.ts`, after the `appResetOverviewStatistics` handler's closing `});` (line 308):

```ts
handle(IPC_CHANNELS.appRouteDiagnostics, (_event, config: AppConfig) => {
  return gatewayService.routeDiagnostics(config);
});
```

  - `packages/electron/src/main/preload.ts`: after the `ProviderPreset` import (line 100), `import type { RouteDiagnostic } from "@llmr/core/routing/contracts";`, and after `restartProxy` (line 182):

```ts
  routeDiagnostics: (config: AppConfig) => invoke(IPC_CHANNELS.appRouteDiagnostics, config) as Promise<RouteDiagnostic[]>,
```

  - `packages/ui/src/types/electron.d.ts`: after the `ProviderPreset` import (line 97), the same import line, and after `restartProxy` (line 159):

```ts
      routeDiagnostics: (config: AppConfig) => Promise<RouteDiagnostic[]>;
```

  - `packages/ui/src/web-client-bridge.ts`, after `resetOverviewStatistics` (line 229):

```ts
  routeDiagnostics: (config) => rpc("routeDiagnostics", [config]) as ReturnType<LlmrApi["routeDiagnostics"]>,
```

- [x] **Step 5: Run them again.** Expected (run): 8 tests, 8 pass, and 36 tests, 36 pass.
- [x] **Step 6: The failing page test.** At the end of `routing-claude-login.test.tsx`, after one blank line. Its four notes are two for rule `a` with different codes, one for the default chain and one from a profile's route that carries rule `a`'s id.

```tsx
test("the Routing page shows each diagnostic under its rule or under the default chain, whatever its code", () => {
  const base = appConfigFixture();
  const rules = ["a", "b"].map((id) => ({ condition: { left: "request.url", operator: "contains" as const, right: "/v1" }, enabled: true, id, name: id, rewrites: [], type: "condition" as const }));
  const view = renderToStaticMarkup(
    <RoutingView addRule={() => undefined} config={{ ...base, Router: { ...base.Router, rules } }} diagnostics={[
      { code: "claude-login-target", message: "Rule a is off.", ruleId: "a", source: "rule" },
      { code: "rule-model-not-configured", message: "Rule a has no such model.", ruleId: "a", source: "rule" },
      { code: "claude-login-target", message: "A default target is skipped.", source: "default" },
      { code: "claude-login-target", message: "A profile route is off.", ruleId: "a", source: "profile" }
    ]} editRule={() => undefined} moveRule={() => undefined} providers={[]} removeRule={() => undefined} updateFallback={() => undefined} updateRule={() => undefined} />
  );
  const at = (text: string) => view.indexOf(text);
  assert.equal(view.match(/Rule a is off\./g)?.length, 1);
  assert.ok(at("Default on failure") < at("A default target is skipped.") && at("A default target is skipped.") < at("Router: a"), "the default chain's note sits under its control, above the rules");
  assert.ok(at("Router: a") < at("Rule a is off.") && at("Rule a is off.") < at("Rule a has no such model.") && at("Rule a has no such model.") < at("Router: b"), "both of rule a's notes sit in its row, above rule b");
  assert.doesNotMatch(view, /A profile route is off/);
});
```

- [ ] **Step 7: Run it.** `node build/test.mjs ui && node --test .test-dist/ui/test/component/routing-claude-login.test.js`. Expected (run): 8 tests, 7 pass, 1 fail, the new one, on `undefined !== 1`.
- [x] **Step 8: The failing watcher test.** In `packages/ui/test/unit/routing.test.ts`: after the `node:test` import line, `import type { RouteDiagnostic } from "@llmr/core/routing/contracts.ts";`. The import from `shared/routing.ts` gains `watchRouteDiagnostics` as its last member, with a comma after `normalizeRouterRules`. This test goes at the end, after one blank line.

```ts
test("the Routing page's diagnostics follow the draft config: core's answer is shown, a failed call clears it, and an answer for an older draft is dropped", async () => {
  const config = appConfigFixture();
  const note: RouteDiagnostic = { code: "claude-login-target", message: "off", ruleId: "a", source: "rule" };
  const asked: unknown[] = [];
  const shown: RouteDiagnostic[][] = [];
  const settled = () => new Promise((resolve) => setImmediate(resolve));

  watchRouteDiagnostics({ routeDiagnostics: async (value) => { asked.push(value); return [note]; } }, config, (diagnostics) => shown.push(diagnostics));
  await settled();
  assert.deepEqual(asked, [config]);
  assert.deepEqual(shown, [[note]]);

  watchRouteDiagnostics({ routeDiagnostics: () => Promise.reject(new Error("gone")) }, config, (diagnostics) => shown.push(diagnostics));
  await settled();
  assert.deepEqual(shown, [[note], []]);

  const stop = watchRouteDiagnostics({ routeDiagnostics: async () => [note] }, config, (diagnostics) => shown.push(diagnostics));
  stop();
  await settled();
  assert.equal(shown.length, 2);

  watchRouteDiagnostics(undefined, config, (diagnostics) => shown.push(diagnostics))();
  await settled();
  assert.equal(shown.length, 2);
});
```

- [ ] **Step 9: Run it.** `node build/test.mjs ui`. Expected (run): the build stops with 1 error, `No matching export in "packages/ui/src/pages/home/shared/routing.ts" for import "watchRouteDiagnostics"`.
- [x] **Step 10: The watcher**, in `packages/ui/src/pages/home/shared/routing.ts`. After the type import from `@llmr/core/contracts/app` (it ends at line 20): `import type { RouteDiagnostic } from "@llmr/core/routing/contracts";`. Directly above `export function buildRoutingRuleRows(` (line 349), followed by one blank line:

```ts
export function watchRouteDiagnostics(
  llmr: { routeDiagnostics: (config: AppConfig) => Promise<RouteDiagnostic[]> } | undefined,
  config: AppConfig,
  apply: (diagnostics: RouteDiagnostic[]) => void
): () => void {
  let current = true;
  const show = (diagnostics: RouteDiagnostic[]) => {
    if (current) apply(diagnostics);
  };
  llmr?.routeDiagnostics(config).then(show, () => show([]));
  return () => {
    current = false;
  };
}
```

- [x] **Step 11: The page**, in `components/routing.tsx`.
  - After the import from `@llmr/core/contracts/app`: `import type { RouteDiagnostic } from "@llmr/core/routing/contracts";`
  - Between `RouteScriptMessage` and `export function RoutingView({`, with one blank line above and one below:

```tsx
function RouteDiagnosticNotes({ diagnostics }: { diagnostics: RouteDiagnostic[] }) {
  return diagnostics.map((diagnostic, index) => (
    <div className="col-span-full mt-1 flex items-start gap-2 text-[11px] leading-4 text-amber-700 dark:text-amber-300" key={`${diagnostic.code}-${index}`}>
      <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>{diagnostic.message}</span>
    </div>
  ));
}
```

  - `RoutingView` gains the prop `diagnostics`, between `config` and `editRule` in both lists: `diagnostics,` in the destructuring and `diagnostics: RouteDiagnostic[];` in the type.
  - Directly after the `/>` that closes `<RouterFallbackControl` in `RoutingView`, and above that block's `</div>`, at the indent of `<RouterFallbackControl`:

```tsx
            <RouteDiagnosticNotes diagnostics={diagnostics.filter((diagnostic) => diagnostic.source === "default")} />
```

  - Directly above the `</AnimatedListItem>` that closes a rule's row, at the indent of the `<div className="flex items-center justify-end gap-1">` block that ends above it:

```tsx
                      <RouteDiagnosticNotes diagnostics={diagnostics.filter((diagnostic) => diagnostic.source === "rule" && diagnostic.ruleId === row.ruleId)} />
```

  - In `routing-claude-login.test.tsx` line 46, the one `RoutingView` an earlier test renders gains `diagnostics={[]}` between its `config={{ … }}` and `editRule`, so it reads `… providerPlugins }} diagnostics={[]} editRule={() => undefined} …`.
- [x] **Step 12: `App.tsx`.**
  - After line 1: `import type { RouteDiagnostic } from "@llmr/core/routing/contracts";`
  - The import from `./shared/index` gains `, watchRouteDiagnostics` at the end of its last line, after `virtualModelProfilesUseMediaTools`.
  - Directly after the `draftConfig` state (line 184):

```tsx
  const [routeDiagnostics, setRouteDiagnostics] = useState<RouteDiagnostic[]>([]);
  useEffect(() => watchRouteDiagnostics(window.llmr, draftConfig, setRouteDiagnostics), [draftConfig]);
```

  - In the `routing: {` props (line 3375), after `config: draftConfig,`:

```tsx
                diagnostics: routeDiagnostics,
```

- [x] **Step 13: The docs sentence**, in `docs/src/content/docs/en/configuration/routing.md` line 486. After the sentence Task F31.3 wrote, in the same paragraph: " The Routing page says so under the rule and under **Default on failure**." Then `cd docs && npm ci && npm run build`, and a look at the built page. Not run: nobody ran the docs build for this paragraph.
- [x] **Step 14: Run it all.** `node build/test.mjs ui && node --test .test-dist/ui/test/component/routing-claude-login.test.js .test-dist/ui/test/unit/routing.test.js`. Expected (run): 17 tests, 17 pass. Then the suites of the Unit box.
- [x] **Step 15: The gate, then commit.** `feat(routing): show the routing compile's notes under each rule and the default chain`

## Mutants

52 mutants of the new lines, on the combined tree (run; `mutate-v2.py` and `logs/v2/mutants.txt`). M1 to M30 run the new core test file, M31 to M44 the two UI test files, and M45 to M52 the check named in their row. 48 killed, 4 survived. M1 to M24 are the earlier draft's, with M16, M22 and M23 rewritten for B, and their fail counts are new because the file has 8 tests now.

| # | The change | Fails |
|---|---|---|
| M1 | `isClaudeLoginTarget` returns `false` | 6 tests |
| M2 | the set is built empty | 6 |
| M3 | the rule branch is never taken | 3 |
| M4 | profile routes are handed an empty set | 1, the profile test |
| M5 | the default chain gets no login diagnostics | 2 |
| M6 | the default chain is filtered by `isConfigured` only, so the target is reported and kept | 1 |
| M7 | the `model-chain` guard is removed | 1, "a fallback chain that is not in use" |
| M8 | a skipped fallback target switches the rule off | 2 |
| M9 | a rule's chain is reported and not filtered | 2 |
| M10 | a rule's chain loses every model | 2 |
| M11 | the chain diagnostic loses its rule id | 2 |
| M12 | the skipped diagnostics are not returned | 2 |
| M13 | `resolveRouterRule` reads `rule.fallback` again | 1 |
| M14 | the plugin hands the script seam an empty set | 1, the script test |
| M15 | the script model check is never taken | 1, the script test |
| M16 | a returned chain: nothing is skipped | 1, the script test |
| M17 | the script path's default chain is `rule.fallback` again | 1, the script test |
| M18 | `testRouteScript` hands the seam an empty set | 1, the script test |
| M19 | the rule's message says "this fallback target is skipped" | 1 |
| M20 | the rule's diagnostic reuses `rule-model-not-configured` | 3 |
| M21 | the script check asks only about a returned `model`, not a returned rewrite | 1, the script test |
| M22 | a returned chain: only its first model is checked | 1, the script test |
| M23 | a returned chain: matched by the text `Name/` instead of resolving | 1, the script test |
| M24 | the rule check resolves the model without the target-provider header | 1, the first test |
| M25 | a returned chain: the target is reported and not dropped | 1, the script test |
| M26 | a returned chain: the target is dropped and not reported | 1, the script test |
| M27 | a returned chain: the whole result is invalid again, option A | 1, the script test |
| M28 | a returned chain: the message says "this result is not applied" | 1, the script test |
| M29 | `routeDiagnostics` answers with nothing | 1, the Routing page's core test |
| M30 | `routeDiagnostics` answers with the login code only | 1, the same |
| M31 | Test box: never a warning | 1, the Test-box test |
| M32 | Test box: a match with a note reads as a refusal | 1, the same |
| M33 | Test box: the note is left out of a match | 1, the same |
| M34 | Test box: the output is left out of a match with a note | 1, the same |
| M35 | Test box: the warning is drawn in the error colour | 1, the same |
| M36 | Test box: a refusal gets the match line and the output | 1, the same |
| M37 | page: a rule's row shows every rule's notes | 1, the page test |
| M38 | page: the default chain's notes are not drawn | 1, the same |
| M39 | page: a profile route's note is drawn under a rule with its id | 1, the same |
| M40 | page: only the login code is drawn | 1, the same |
| M41 | page: a rule's notes are not drawn | 1, the same |
| M42 | watcher: a failed call keeps the old notes | 1, the watcher test |
| M43 | watcher: an answer for an older draft is shown | 1, the same |
| M44 | watcher: core is never asked | 1, the same |
| M45 | the web server has no `routeDiagnostics` handler | 1, `npm run test:architecture` |
| M46 | the main process has no handler for the channel | 1, `npm run test:architecture` |
| M47 | the web bridge has no `routeDiagnostics` method | `npm run typecheck` |
| M48 | the web server's handler answers with nothing | 1, the web RPC test |
| M49 | the main process's handler answers with nothing | **survives** the type check and the architecture tests |
| M50 | the preload method answers without asking the main process | **survives** the same two |
| M51 | `App.tsx` hands the page an empty list | **survives** the type check, lint and the UI tests |
| M52 | `App.tsx`'s effect asks once and not again when the draft changes | **survives** the same three |

**The four survivors are one gap: no test drives the Electron main process, the preload script or the mounted `App`.** M49 and M50 are one-line pass-throughs whose presence the architecture test pins and whose bodies nothing calls in a test: the electron suite tests modules under `main/`, not `ipc.ts` or `preload.ts`, which need Electron's `ipcMain` and `contextBridge`. M51 and M52 are `App.tsx`'s two lines: UI tests have no DOM, so no effect runs in one. What those lines call is tested on both sides (M29, M30, M37 to M44, M48). The owner's Live look 2 is the check that covers all four, since it goes through the preload script, the main process and the effect.

A builder reruns six, one per seam, and puts each back: M3, M9, M13, M27, M35 and M37.

## Not in this PR

- A note in a Logs row's route node (option B of item 1), a console line (E), and blocking a save.
- A line for a profile's own route that is off. The compile reports it with source `profile`, and the Routing page has no row for it.
- New wording for the messages core already writes (the table under Task F31.5).
- A virtual model's base model, and a rule that only sets a target-provider header.
- A target that is neither a rule's nor a chain's: an agent profile's own `model`, and the model a custom router file returns. Both are resolved by the same registry with no such check (read, `llm-router-plugin.ts` line 128 and `config-compiler.ts` line 106 to 118). Not run.
- A request that asks for the login provider's model itself (scenario 8). It is refused there, as before.
- Compat or migration code: a saved config is not rewritten. The rule and the chain stay in the file as saved, and the compile reads them the new way.

## Limits

- A script's returned chain whose only target is the login provider becomes an empty chain, and the default chain is not used: S2 answers 500. That is B, as the owner chose it.
- A script's returned chain is checked whatever its mode, as the unconfigured-model check beside it is. A saved chain is checked only in `model-chain` mode (test 4).
- A chain whose only target was the login provider is left in `model-chain` mode with no models. Scenarios 4 and 10 show what that does: one attempt, the provider's own error, no delay.
- A provider is recognised as a Claude login provider only while it is enabled and bound to the plugin, as everywhere else. A rule to it comes back on by itself when the provider stops being one (test 2).
- Every request's decision carries the compile's diagnostics, so the `x-llmr-route-diagnostics` header is set on every row while such a rule or chain is saved (run, scenarios 1 to 5, 7, 10). That is how the existing codes behave too. *Correction, 2026-11-29, from PR 217's code review:* the count is not something a user sees on a row. The header is set on the request LLM Router sends on (`gateway/request/pipeline.ts` line 445, read at `6808d018`), and the reviewer did not see it on the client's response (the reviewer's read, not run).
- The Routing page shows what the compile knows. It has no line for a script whose file fails validation when the gateway starts, since that needs the script runtime, and none for what a script returns on a request: the skipped target of a returned chain is in the Test box and in a Logs row's stored trace, not on the page.
- Two Router rules with the same id each show the notes of both.
- If the call to core fails, the page shows no note and says nothing about the failure.
- Nobody has seen the page line, the amber box or the dialog sentence in a window. Their text is pinned by tests and their spacing by nothing.
- The script seam's behaviour under B is proved by the unit test and by the three wire cases S1 to S3. The Routing page's path through IPC is proved on neither.
- `npm run test:e2e`, the docs build and anything in a window were not run. The wire runs are one request each, non-streaming, on `/v1/messages`.

## For the register, not built here

Each is a row for the owner's later review, with nothing decided. The first four are from the earlier draft. The rest were found while combining the patches, and none is in a task above.

- **A virtual model whose base model is on the Claude login provider answers 400 on every request to its alias** (run, scenario 11). PR 216 keeps the provider out of the Fusion dialog's pickers, so it needs a hand-edited config or a profile saved before PR 216. Nothing checks `baseModel.fixedModel`, or the vision model and its fallbacks compiled beside it (read, `gateway/core-runtime/config-compiler.ts` line 420 to 475; the vision fields not run).
- **The Logs window shows no routing diagnostic.** They are stored in the route trace of every row and the route node never renders them (read). Option B of item 1 is its fix. With this PR it is where a script's skipped chain target would show outside the Test box.
- **An agent profile's `model` and a custom router's returned model can name the login provider with no check** (read, not run).
- **`getRouteDiagnostics()` still has no caller** (run, grep). The Routing page asks about the draft config, so it compiles one and does not read the running plugin's list.
- **Core's older routing messages do not say what LLMR does about the fault.** Eleven of the 14 messages the Routing page can show name the fault only ("references unconfigured model"), and the rule is off without the line saying so (run, the table under Task F31.5).
- **The messages say "Router fallback" where the page says "Default on failure"** (run, the same table).
- **A profile route that the compile switches off has no line anywhere in the window**, and nor has an agent profile whose own model is not configured (`profile-model-not-configured`, source `builtin`). Read; the compile reports both.
- **A script rule whose file fails validation at gateway start has no line on the Routing page** (read: `routeDiagnostics` compiles without the runtime's validation errors).
- **Nothing ties the preload script's methods to `Window["llmr"]`'s type**, so a preload method can drift from what the window expects with no check failing (run, mutant M50).
- **UI tests cannot run an effect**, so none of `App.tsx`'s effects has a test (run, the grep under "What is there today" and mutants M51 and M52).
