# Remediation after 9.1.0 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Status, 2026-11-29: moved to `completed/` on the owner's word of that day.** His words, as the lead recorded them: "Unless there is additional coding work to be done, documentation updates, or VM pass/verification that has not been captured/tracked elsewhere, do not hold the files from moving to completed." **"Not built" in the line below is stale.** Done: Tasks 5 and 7 merged as PR 182 (`05ce1d74`), Task 3 as PR 183 (`4b6bccb6`), Task 4 as PR 184 (`0c9f6068`), Task 1 as PR 185 (`47f258ef`), Task 2 as PR 186 (`7eeace42`), Tasks 12 to 15 and Task 8 Step 1 as PR 195 (`89d4135c`), Task 16 as `348dda7c`, Tasks 24 to 27 as PR 197 (`928277ff`) and Tasks 18 to 23 as PR 198 (`e3ddc8c4`). Tasks 11, 17 and 28 are docs on `main`. Task 6 was removed by the audit. Task 9 is superseded: the owner chose Renovate, PR 187 (`07b165ef`). Task 8 Steps 2 and 3 are done: both platform jobs are required checks (GATE G-4, 2026-11-29). The boxes of Tasks 8, 10 Step 1 and 18 to 28 were ticked today on those merges and records, as Tasks 1 to 17 were. No step was checked one by one. **Left, and where each is tracked now:** everything merged after `v9.1.0` is unreleased, and the release of 9.2.0 is PR B1 of [`2026-11-28-post-research-program.md`](2026-11-28-post-research-program.md), behind GATE B-1, open. Task 10 Step 2, the fork's release as `llmr.5` and the pin bump, is Task D2.2 Steps 8 and 9 and PR D3 of that plan, behind GATEs D-4 and D-5. Task 23 Step 6, the read of issue 188 after Renovate's next run, is Task A1.1 Step 9 of that plan. The four boxes of "When the VM pass has run" are copied into PR B3 of that plan. Under "Not in this plan", the three ZCode findings are F-RESTORE-47 to F-RESTORE-49 of [`2026-11-27-open-findings.md`](2026-11-27-open-findings.md), the provider-name strip is F-PRICE-59, and Task 9's install-script gap is F-TEST-79, all rows since today. F-LOGS-1's fork change is PR D2 and F-LABEL-5 is a row.

> **Status, 2026-11-27: written, audited by building, not built.** An audit on another model built Tasks 1 to 7 from this text alone, without the prototypes: 1 Blocker, 19 Corrections, 3 design findings and 4 gaps, all applied below. With every task built, typecheck and lint pass, the architecture suite is 218 of 218, the core suite with the gateway entry is 2,537 passed and 16 skipped, and the UI suite 337 of 337 (its run). It ran 13 mutants: 9 killed and 4 survivors, three of which now have a test here. The audit removed one task: the fault Task 6 fixed was already gone. The text its corrections changed was not built again. Its build and tests are outside the repo in `private/audits/2026-11-27-audit-remediation-plan/`. What follows is the status as first written.

> **Reviewed against the code, 2026-11-27, by the lead.** Every file, symbol, test name, helper and line reference the tasks name was checked at `main` (`2636b447`), and the tests' expected values against the audit's patches. Nothing was built or run. Five changes: Task 4 Step 1 counted three `gw` assertions where the audit's patch changes four; Task 2 Step 4 now makes its check inside the function's `try`, on the text already read; Task 1 gains a docs step and a stale assertion message to reword; Task 2 names what its tests do not cover; and "Order" carries the three points of the build method it had left out. Task 2 Step 4's placement and Task 1 Step 7c were not built.

> **Tasks 1 to 4 merged, 2026-11-27.** Each was built in its own session and reviewed by the owner's `review-pr` run before its merge. Three took a fix round, and where the merged code differs from the text below, the code is right. Task 2's two refusal messages were reworded: they now say Codex cannot load the user's definition beside the table LLM Router writes, tell the user to remove that definition or change the profile's provider id, quote an id that needs it, and no longer say "on one line". Task 3's amber state could not happen as designed, because a failed check hands the UI no result: `App.tsx` now stores an empty result after a failed or thrown check (`providerConnectivityProbeAfterCheck` in `shared/providers.ts`), and the test builds its failed case with that helper. Task 1 gained three tests for mutants that survived and has its docs sentence inside the first step of the rule. What the reviews found beyond the tasks is in the register as F-PRICE-37, F-LABEL-15, F-CODEX-9 and 10, F-UI-6 and F-TEST-35 to 37.

> **As first written.** Every code task here comes from a prototype that a research run on another model built at `v9.1.0`, with a test it saw fail there and pass on the prototype (its run). The lead copied each test from that run's patch and has not built or run any of it. No task is approved: each waits on the owner's answer to the decision it names. The VM pass on 9.1.0 has not been run, so its failed lines are not here yet.

**Goal:** Build the changes two rounds of research recommend for the release after 9.1.0, and leave every other open finding listed with the reason it waits.

**Architecture:** Five small branches, each one PR. No two change the same source file. Task 4 and the branch of Tasks 5 and 7 both edit `raw-trace-sync.test.mjs`, in different tests, so whichever merges second rebases. Three more pieces are not code in this repository: the gateway fork release, two repository settings, and edits to three plans' text. What the VM pass finds joins as new tasks once it has run.

**Tech Stack:** TypeScript on Node, React, `node:test` with `node:assert/strict`, better-sqlite3, npm workspaces, GitHub Actions.

**Spec:** This plan argues from these, and an executor reads the first two.
- [`2026-11-27-finish-and-release.md`](2026-11-27-finish-and-release.md), section "Open with the owner" and its "Round two" table. Where the two rounds disagree, round two is right.
- [`2026-11-27-open-findings.md`](2026-11-27-open-findings.md), the register. Every `F-...` id below is a row of its tables, except F-PRICE-36, which is a bullet under "The owner's answers".
- The round two notes under `../research/2026-11-27-decisions-*-round-2.md`, one per area.
- [`2026-11-25-delivery-order.md`](2026-11-25-delivery-order.md), decisions 1 to 9, which bind this plan.

## Global Constraints

- npm only. `npm ci` in a fresh worktree before anything else.
- Never run `npm run test:e2e`, Playwright, Electron or the desktop app on the owner's Mac. CI runs them.
- Never run `npm run build:assets` or `npm run models:build` on a branch.
- One test file: `node build/test.mjs <pkg> && node --test .test-dist/<pkg>/test/<unit|integration|component>/<path>.test.js`. No `--scope`.
- The gate before a PR: `npm run typecheck`, `rtk bypass npm run lint`, `npm run test:architecture`, `LLMR_TEST_GATEWAY_ENTRY="$PWD/node_modules/@the-next-ai/ai-gateway/bin/next-ai-gateway.js" npm run test:core`, and `npm run test:ui` for a branch that changes the UI. Without that variable 82 core tests are skipped, and with it 16, which run only on other platforms.
- A task builds what its text says and nothing else (decision 9). Anything else found goes into the register with its evidence.
- One commit per task. Each commit holds its change and its test.
- Merging needs the owner's word, once per PR. A push or a tag on `jrmatherly/llmr-gateway` needs his word each time.
- Read every CI job by hand before calling a PR green, Windows and the Intel Mac included. Merge with `gh pr merge <n> --squash --match-head-commit <full 40-character sha>`.
- **A builder must not open `private/research/2026-11-27-decisions-round-2/`.** It holds a prototype of every code task here. A reviewer may diff a branch against it and should explain each difference.
- Style: double quotes, semicolons, two-space indent, no comments except a non-obvious why.

## What each task waits on

No task starts before the owner answers its row. A row he answers with "no" takes its task out of the plan.

| Task | Row | Round two's recommendation | His answer |
|---|---|---|---|
| 1 | F-PRICE-3, F-PRICE-36 | A zero that is the request's own provider's offer is a price of zero, and a zero offer leads to no maker's price | yes, 2026-11-27. **Merged, PR 185, `47f258ef`** |
| 2 | F-CODEX-1 | Refuse an apply over a provider written with no header of its own | yes, 2026-11-27. **Merged, PR 186, `7eeace42`** |
| 3 | F-UI-1 | A saved local login shows grey until checked, green on a pass, amber on a failure | yes, 2026-11-27. **Merged, PR 183, `4b6bccb6`** |
| 4 | F-LABEL-1 | A request is named by its key in both layouts | yes, 2026-11-27. **Merged, PR 184, `0c9f6068`** |
| 5, 7 | F-TEST-13, F-TEST-1 | Fix one test fault and prove route scripts run side by side | yes, 2026-11-27. **Merged, PR 182, `05ce1d74`** |
| 8 | F-TEST-3 | Make the Windows and Intel Mac jobs required checks | open. Task 5 is merged. Windows passed on the merge commit and failed on the next commit of `main` in another test (F-TEST-34), which put the count of three at zero. Since then the Windows and Intel Mac jobs passed on six runs of `main` in a row, each on its first attempt, from `46087588250` to `46092022296` (read, 2026-11-27), so the count is met. F-TEST-34 and F-TEST-35 still have no known cause. Checked 2026-11-28: nothing of this task is built. The ruleset lists three checks and the name-pinning test of Step 1 does not exist **Measured 2026-11-28, over 377 run attempts with only first attempts counted:** since 2026-11-26 03:00 UTC Windows failed 6 of 143, the Intel Mac 2 of 141 and the required Linux job 4 of 144. A count of three clean runs proves nothing at these rates: at 4.2% it happens by chance 88 times in 100. **His answer, 2026-11-28: the Intel Mac now, Windows later.** Done the same day: the ruleset `main: tests must pass` requires `🧪 Unit (Intel Mac)` as its fourth check, pinned to the GitHub Actions app, read back from `rules/branches/main` at 15:04 UTC. Step 1's test rides the branch of Tasks 12 to 15. Windows waits until Tasks 13 and 15 have merged and its rate is measured again. *Since: "Windows waits" is stale. His answer of 2026-11-29, GATE G-4 of the program plan: `🧪 Unit (Windows)` is a required check now, the fifth of the ruleset since 17:25 UTC that day, with a written exit rule (the register, F-TEST-3 under "Closed since found")* |
| 9 | F-TEST-5 | Dependabot version updates, and close Renovate's PR 168 | Renovate, 2026-11-27, set up as in his other repositories. **Merged, PR 187, `07b165ef`**, which adds `renovate.json` and empties `.github/dependabot.yml`. Three reviewers and one fix round first. Open after the merge: Renovate's onboarding PR 168 was still open, Dependabot security updates are off so no bot raises a security fix (Task 23 is the fix), and no Renovate run or validator has read the config. Task 9's steps below are written for Dependabot and no longer apply |
| 10 | F-GATEWAY-1 | Release the gateway fork as `llmr.5` | "not yet", 2026-11-27. Checked 2026-11-28: not done. `d35913c` is on no remote, and the fork's newest tag and release is `v1.0.22-llmr.4` **His answer, 2026-11-28: push the branch, no tag.** Done the same day: `fastify-log-controller` is on `jrmatherly/llmr-gateway` at `d35913c`, and no workflow ran. The `llmr.5` tag and release still wait on his word. **His answer on when, 2026-11-28 (GATE G-3 of the program plan): with PR D2, in the release after 9.2.0** |
| 11 | F-RESTORE-3, F-GATEWAY-2, F-PRICE-7 | Correct three plans' text | none needed, docs only. Steps 1 and 3 done on 2026-11-27, audited on another model first. Step 2 done the same day on his word that no other session owns that plan. Checked by the lead against the delivery index, not audited on another model |
| 18 | F-TEST-34 | Raise the one wait that bounds the runner's disk | "plan the batch", 2026-11-28. His word to build, 2026-11-28 (GATE A-1 of the program plan). **Merged, PR 198, `e3ddc8c4`** |
| 19 | F-TEST-41 | The login scan skips SQLite's `-shm` files | "plan the batch", 2026-11-28. His word to build, 2026-11-28 (GATE A-1 of the program plan). **Merged, PR 198, `e3ddc8c4`** |
| 20 | F-TEST-44 | Three toolhub tests give a backend eight seconds to start | "plan the batch", 2026-11-28. His word to build, 2026-11-28 (GATE A-1 of the program plan). **Merged, PR 198, `e3ddc8c4`** |
| 21 | F-TEST-27 | The publish step fails on a missing asset under bash 3.2 too | "plan the batch", 2026-11-28. His word to build, 2026-11-28 (GATE A-1 of the program plan). **Merged, PR 198, `e3ddc8c4`** |
| 22 | F-TEST-40 | A CI job runs the core suite on Node 26. Not a required check, but a new gate on `npm run release`: a red run stops a release until a rerun passes | "plan the batch", 2026-11-28. His word to build, 2026-11-28 (GATE A-1 of the program plan). **Merged, PR 198, `e3ddc8c4`** |
| 23 | F-TEST-5, the security fixes left open after PR 187 | Renovate raises security fixes, and `undici` gets its own PR | "plan the batch", 2026-11-28. His word to build, 2026-11-28 (GATE A-1 of the program plan). **Merged, PR 198, `e3ddc8c4`** |
| 24 | F-LABEL-11 | Mask a forwarded client certificate header in Logs | "plan the batch", 2026-11-28. His word to build, 2026-11-28 (GATE A-1 of the program plan). **Merged, PR 197, `928277ff`** |
| 25 | F-GATEWAY-21 | Delete `LLMR_UPSTREAM_TIMEOUT_MS` from the fetch preload | "plan the batch", 2026-11-28. His word to build, 2026-11-28 (GATE A-1 of the program plan). **Merged, PR 197, `928277ff`** |
| 26 | F-GATEWAY-22 | A failed config load keeps the proxy setting this process last loaded, and an outside request fails only in a process that never loaded one | "plan the batch", 2026-11-28. **His answer, 2026-11-28, to "which version goes in the batch": the narrower rule.** Remember the proxy settings of the last config that loaded cleanly in this process and use them when a load fails; fail an outside request only when this process never loaded one. His word to build, 2026-11-28 (GATE A-1 of the program plan). **Merged, PR 197, `928277ff`** The merged message names the `[config] Failed to load config` log line and leaves the load error out, on his word of the same day: the message can reach a gateway client in a 502 body. The task changes what 12 outside callers do in a process that has not loaded the config, and names the limits that come with it |
| 27 | F-GATEWAY-23 | The gateway child's Node probe skips a Node below 24 | "plan the batch", 2026-11-28. His word to build, 2026-11-28 (GATE A-1 of the program plan). **Merged, PR 197, `928277ff`** |
| 28 | the register and this plan | Fourteen rows leave, six join, the counts follow | none needed, docs only |

Already done on his word and not tasks here: the two ruleset changes of F-TEST-5, the rename of "Estimated cost" (PR 181) and three docs sentences.

## Review Focus

What the tasks' tests do not exercise and a reviewer should try, most likely first.

1. **A provider left at its preset name.** The price lookup strips the provider's name from the front of a model id, so a provider named `NVIDIA` or `OpenRouter` looks up the wrong name, and 23 of the 96 zero offers Task 1 aims at stay wrong (the research run). Task 1 does not fix that, against round two's advice, for the reason under "Not in this plan". A reviewer should confirm the count has not grown.
2. **A row stored before Task 1.** A free model's request priced by 9.1.0 is stored as unpriced, and the sweep never prices such a row again, so that history keeps reading "No price found" after Task 1 (read). A row stored after it reads as a list price: the basis, the label and the totals follow from `listedCostSources` (read), and Task 1 pins the basis and the label. No test renders the Overview caption or the tray with such a row.
3. **A Codex config the profile already doubled under 9.1.0.** After Task 2 the next apply is refused and the switch-off removes LLM Router's table and token (run by the audit). Pinned in Task 2. Not asserted: that the user's own line is kept.
4. **A saved local login reopened after a passed check.** The check's result is forgotten when the dialog closes, so after Task 3 the provider opens grey each time (read). That is the task's stated limit, not a failure.
5. **A Claude Code request through a Claude apps gateway.** After Task 4 it reads as the forwarder key's name in the single layout too, as it already does in the other, and the developer is in "Gateway user". One of the six tests Task 4 changes covers it: a `claude-cli` request through a trusted forwarder key is labelled by the key, with the developer's e-mail (the audit's run).

## Order

1. Task 11 at any time. It is docs only and goes straight to `main`.
2. Tasks 5 and 7, one branch. They are tests only, and Task 5 unblocks Task 8. Task 6 was removed by the audit and its number is kept.
3. Tasks 1, 2, 3 and 4, one branch each, in any order. No two share a source file, so two can be open together.
4. Task 8 after the branch of Tasks 5 and 7 is merged and has run green on Windows three times.
5. Tasks 9 and 10 on his word, at any time.
6. The VM pass results join as tasks when the pass has run. See "When the VM pass has run".
7. Tasks 18 to 28, the second batch of 2026-11-28, before the release. Tasks 12 to 17 are merged. Task 28 is docs and goes straight to `main` at any time. Tasks 18 to 23 are one branch, `test/platform-bounds`, and Tasks 24 to 27 are another, `fix/pre-release-small`. The two branches share no file and can be open together. Inside the second, Task 25 is committed before Task 27, since both change `supervisor.ts`. The text was audited by building on 2026-11-28, and Task 26 built again after his answer, as the section's status note says. Building waits on the owner's word.

The method for each branch is the one batch 10b set in the delivery index: a builder on Opus in a worktree from this text, one callers reviewer on Fable given the lead's guesses, one fix round, and a test for any mutant that survives. The text was audited by building on 2026-11-27, as the status line says. A task the VM pass adds later gets the same audit before it is built.

Three points of that entry this summary left out, which hold here too. The builder of Task 2 runs the profile restore harness before it hands back, since Task 2 is the only task that changes `profiles/service.ts`: it is in `private/research/2026-11-26-batch9-review/` and `2026-11-26-batch10a-review/`, which a builder may open. One branch is built per session, in a fresh session resumed from the handoff. And the owner is told the expected duration when a branch starts.

---

### Task 1: A zero the request's own provider lists is a price of zero (F-PRICE-3, F-PRICE-36)

Branch `fix/listed-free-price`. Today the rule treats every catalog price of 0 and 0 as "no price here", so a free model reads "No price found". And a zero offer still adds its canonical id, so the rule follows it to the maker's paid entry and shows a paid list price for a free model. After this task a zero that is the offer of the provider the request went to stores a cost of 0 under a source of its own, and a zero offer names no maker.

This changes the last sentence of decision V-21, "Only a price the user set can yield a cost of 0". That sentence was the plan author's and not the owner's, by V-21's own row.

**Files:**
- Modify: `packages/core/src/models/pricing-service.ts`: `CatalogPricingSource`, `pricingSources`, `PriceIndex`, the two own-provider steps (`openRouterEntry` and `mappedProviderEntry`), `fetchModelsDevPrices`, `addCatalogEntry`, and the amount check that refuses a cost of 0
- Modify: `packages/core/src/contracts/app.ts`: `listedCostSources`
- Modify: `packages/ui/src/pages/home/shared/usage.ts`: the price source labels
- Modify: `docs/src/content/docs/en/configuration/overview.md` and `docs/src/content/docs/en/configuration/providers.md`: one sentence each
- Test: `packages/core/test/unit/models/pricing-service.test.mjs`
- Create: `packages/ui/test/unit/listed-free-label.test.ts`

**Interfaces:**
- Produces: the cost source `"listed-free"`, a member of `CatalogPricingSource` and of `listedCostSources`, with the label "Listed at no charge".
- Produces: `PriceIndex.zeroKeys: Set<string>`, the keys of offers listed at 0 and 0.
- Produces, private to `pricing-service.ts`: `function ownEntry(index: PriceIndex | undefined, key: string): CatalogEntry | undefined`. It returns the priced entry for `key`, or exactly `{ model: key, pricing: { inputUsdPerMillionTokens: 0, outputUsdPerMillionTokens: 0 }, source: "listed-free" }` when `key` is in `zeroKeys`, with no cache fields, since the test compares the whole value. Only the two own-provider steps call it.

- [x] **Step 1: Write the failing test.** Append:

```js
test("a zero the request's own provider lists is a price of zero, and a zero offer leads nowhere else", async () => {
  const openRouter = [...otherCatalogs.openRouter, { id: "lab/model:free", pricing: { completion: "0", prompt: "0" } }];
  const modelsDev = {
    ...haikuModelsDev,
    "zai-coding-plan": { models: { "glm-9": { canonical_model_id: "zai/glm-9", cost: { input: 0, output: 0 } } } },
    zai: { models: { "glm-9": { cost: { input: 1, output: 3 } } } },
    "free-host": { models: { "claude-haiku-5-5-free": { canonical_model_id: "anthropic/claude-haiku-5-5", cost: { input: 0, output: 0 } } } }
  };
  const config = {
    Providers: [
      { baseUrl: "https://openrouter.ai/api/v1", models: ["lab/model:free"], name: "Router" },
      { baseUrl: "https://api.z.ai/api/coding/paas/v4", models: ["glm-9"], name: "Plan" },
      { ...customProvider, models: ["claude-haiku-5-5-free"] }
    ]
  };
  const free = priced({ pricing: { inputUsdPerMillionTokens: 0, outputUsdPerMillionTokens: 0 }, source: "listed-free" });
  await withPriceCatalogs({ modelsDev, openRouter }, () => {
    assert.deepEqual(resolveRequestPrice(config, "Router", "lab/model:free"), free);
    assert.equal(resolveRequestPrice(config, "Plan", "glm-9").price?.source, "listed-free");
    assert.deepEqual(resolveRequestPrice(config, "VM Custom", "claude-haiku-5-5-free"), { state: "unpriced" });
    const usage = { inputTokens: 10, model: "m", outputTokens: 1, pricing: free.price.pricing, pricingSource: "listed-free" };
    assert.equal(estimateUsageCost(usage)?.amountUsd, 0);
    assert.equal(costBasisFor({ billableTokens: 11, costSource: "listed-free", costUsd: 0 }), "listed");
  });
});
```

The third assertion is F-PRICE-36: a free host's offer on a custom provider must not borrow the maker's paid price.

- [x] **Step 2: Run it and see it fail.** `node build/test.mjs core && node --test .test-dist/core/test/unit/models/pricing-service.test.js`. Expected: FAIL on the first assertion, `{ state: "unpriced" }` where the free price is expected.
- [x] **Step 3: Keep the zero offers.** `addCatalogEntry` adds the key of an offer priced 0 and 0 to `index.zeroKeys` and still adds no priced entry for it. A new index starts with an empty set.
- [x] **Step 4: Let only the request's own provider use one.** Add `ownEntry` and call it in the two own-provider steps in place of the direct `byKey.get`. No later step of the rule reads `zeroKeys`.
- [x] **Step 5: A zero offer names no maker.** In `fetchModelsDevPrices`, add an offer's `canonical_model_id` to `offers.canonicalIds` only when its input and output are not both 0.
- [x] **Step 6: Let the source through.** Add `"listed-free"` to `CatalogPricingSource`, to `listedCostSources`, and as `"listed-free": true` to `pricingSources`, which is checked against the full set of sources, so typecheck fails without it and a stored row could not be read back. Let the amount check accept a cost of 0 for it as it does for `"custom"`. Add the label `["listed-free", "Listed at no charge"]`. Two comments become false and are rewritten: the one above the amount check that says only a user's price may come to zero, and the one above `addCatalogEntry` that calls a price of 0 and 0 "no price here".
- [x] **Step 7: Fix the one test that pins the old rule.** `a catalog entry priced 0 for input and output does not stop the rule`, in the same file, expects DeepSeek's zero to fall through to the LiteLLM price of 0.8 and 2. Change its first expectation to `{ inputUsdPerMillionTokens: 0, outputUsdPerMillionTokens: 0 }` under `"listed-free"`, and rename it to say that a zero from the request's own provider stops the rule. Its second assertion still passes, and its message, "only a user price may come to zero", is no longer true: reword it to say that a list price that comes to zero is no cost. Any other failure is a fault of the change.
- [x] **Step 7b: Pin the label.** The core test checks no label, and a change that drops the label survives it (the audit's mutant). Create `packages/ui/test/unit/listed-free-label.test.ts`:

```ts
import assert from "node:assert/strict";
import test from "node:test";
import { costBasisFor } from "@llmr/core/contracts/app.ts";
import { priceSourceLabel } from "@llmr/ui/pages/home/shared/usage.ts";

test("a cost the request's own provider lists at zero reads as that list price", () => {
  const basis = costBasisFor({ billableTokens: 11, costSource: "listed-free", costUsd: 0 });
  assert.equal(basis, "listed");
  assert.equal(priceSourceLabel("listed-free", basis), "Listed at no charge");
});
```

If the UI package keeps its unit tests under another folder, put it beside the nearest test of `shared/usage.ts`.
- [x] **Step 7c: Say it in the docs.** Two pages describe the price rule step by step and name the source `models.dev-median`: the "Cost shows `-`" row of `docs/src/content/docs/en/configuration/overview.md` and the local-services paragraph of `docs/src/content/docs/en/configuration/providers.md`. Add one sentence to each, after the step for the provider the base URL maps to: a model that provider lists at zero is recorded as free, with the source `listed-free`. Added by the review of 2026-11-27. The audit's build changed no docs.
- [x] **Step 8: Run the suites.** The test file, then `npm run test:core` with the gateway entry, then `npm run test:ui`. Expected: all pass. The research run saw 2,551 core tests with that one failure before Step 7, and 336 of 336 UI tests.
- [x] **Step 9: Commit.** `feat(usage): price a model its own provider lists at zero as free, and stop a free offer borrowing a paid price`

Stated limit: a request stored as unpriced before this task stays so, since the sweep never prices an unpriced row again. Only requests made after the upgrade read as free.

Measured by the research run on catalogs fetched 2026-11-27, each zero offer asked for on its own provider: 73 become `$0.00` (36 from unpriced, 23 from a median, 14 from a paid list price), 74 go from a paid list price to unpriced, and 551 do not change. Of those 551, 207 still carry a paid price, all on providers the rule cannot recognise.

---

### Task 2: Refuse an apply over a Codex provider written with no header of its own (F-CODEX-1)

Branch `fix/codex-headerless-refusal`. Codex 0.172.0 loads a provider written in seven ways. LLM Router's scanner knows the two that use a `[model_providers.<id>]` header. Over the others, 9.1.0 writes its own table beside the user's, reports ok, and Codex then refuses the file with "duplicate key" or "cannot extend value of type inline table". After this task such an apply is refused before any file in the Codex folder is written.

**Files:**
- Modify: `packages/core/src/profiles/codex-config-strip.ts`
- Modify: `packages/core/src/profiles/service.ts`: `applyCodexProfile`, inside its `try`, right after it reads the config file into `source`
- Test: `packages/core/test/integration/profiles/profile-service.test.mjs`

**Interfaces:**
- Consumes: `scanTomlStatements` in `codex-config-strip.ts`, `tomlKey` from `apply-support.ts`, already imported there, and `refusedProfileStatus` in `service.ts`, as they are. `scanTomlStatements` writes each key segment through `tomlKey`, so compare against `tomlKey(providerId)`.
- Produces: `export function headerlessCodexProviderTable(source: string, providerId: string): "own-id" | "root-inline" | undefined`. It returns `"own-id"` when an assignment defines the profile's provider with no header of its own: a key `<id>` or `<id>.<field>` under `[model_providers]`, or `model_providers.<id>` or `model_providers.<id>.<field>` at the root. It returns `"root-inline"` when the root assigns `model_providers` itself, whatever ids it holds. Otherwise `undefined`.

The research prototype returned a boolean and one message. Its message named `[model_providers.<id>]` even for a root inline table of another id, which is wrong, so this task asks for the two cases apart.

- [x] **Step 1: Write the failing test.** Insert after the test `a reserved Codex provider id is refused after it is sanitized`:

```js
test("a Codex apply is refused when the user's config defines a provider LLMR cannot write beside", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const B = 'base_url = "http://127.0.0.1:9/v1"';
  const ownId = /defines the provider "llm-router" without its own \[model_providers\.llm-router\] header/;
  const rootInline = /defines model_providers on one line/;
  const forms = {
    dottedRoot: [`model_providers.llm-router.name = "Mine"\nmodel_providers.llm-router.${B}\n`, ownId],
    dottedUnderSuper: [`[model_providers]\nllm-router.name = "Mine"\nllm-router.${B}\n`, ownId],
    inlineUnderSuper: [`[model_providers]\nllm-router = { name = "Mine", ${B} }\n`, ownId],
    quotedDottedRoot: [`model_providers."llm-router".name = "Mine"\nmodel_providers."llm-router".${B}\n`, ownId],
    inlineRoot: [`model_providers = { llm-router = { name = "Mine", ${B} } }\n`, rootInline],
    inlineRootOtherId: [`model_providers = { mine = { name = "Mine", ${B} } }\n`, rootInline]
  };
  for (const [name, [original, message]] of Object.entries(forms)) {
    await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, config }) => {
      const codex = (await applyProfileConfig(config)).clients.find((client) => client.client === "codex");
      assert.equal(codex?.ok, false, name);
      assert.match(codex.message, message, name);
      assert.match(codex.message, /LLMR left .* unchanged\./, name);
      assert.equal(readFileSync(codexConfigFile, "utf8"), original, name);
      assert.deepEqual(readdirSync(codexDir), ["config.toml"], name);
    }, plantCodexOriginal(original), { applied: false });
  }
});

test("a Codex apply goes ahead over a provider of another id written with no header", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const B = 'base_url = "http://127.0.0.1:9/v1"';
  const forms = {
    dottedRootOtherId: `model_providers.mine.name = "Mine"\nmodel_providers.mine.${B}\n`,
    inlineUnderSuperOtherId: `[model_providers]\nmine = { name = "Mine", ${B} }\n`
  };
  for (const [name, original] of Object.entries(forms)) {
    await withAppliedDefaultProfiles(["default-codex"], async ({ config }) => {
      const codex = (await applyProfileConfig(config)).clients.find((client) => client.client === "codex");
      assert.equal(codex?.ok, true, name);
    }, plantCodexOriginal(original), { applied: false });
  }
});
```

Append these two as well. The first passes before and after, and fails if the id is matched without its dot boundary (the audit's mutant). The second is the upgrade case:

```js
test("a provider id that only starts with the profile's id is not refused", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = `model_providers.llm-router-old.name = "Mine"\nmodel_providers.llm-router-old.base_url = "http://127.0.0.1:9/v1"\n`;
  await withAppliedDefaultProfiles(["default-codex"], async ({ config }) => {
    const codex = (await applyProfileConfig(config)).clients.find((client) => client.client === "codex");
    assert.equal(codex?.ok, true, codex?.message);
  }, plantCodexOriginal(original), { applied: false });
});

test("a config 9.1.0 already doubled is refused on the next apply, and the switch-off removes LLMR's table", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, config }) => {
    const doubled = `model_providers.llm-router.name = "Mine"\n${readFileSync(codexConfigFile, "utf8")}`;
    writeFileSync(codexConfigFile, doubled);
    const codex = (await applyProfileConfig(config)).clients.find((client) => client.client === "codex");
    assert.equal(codex?.ok, false);
    assert.match(codex.message, /without its own \[model_providers\.llm-router\] header/);
    assert.equal(readFileSync(codexConfigFile, "utf8"), doubled);
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    const restored = readFileSync(codexConfigFile, "utf8");
    assert.doesNotMatch(restored, /\[model_providers\.llm-router\]/);
    assert.doesNotMatch(restored, /llmr-profile-/);
  }, plantCodexOriginal(), { parseAfter: false });
});
```

All four tests were built and run by the audit. The safe-forms test passes on `main` before the change, so the premise holds.

- [x] **Step 2: Run it and see it fail.** `node build/test.mjs core && LLMR_TEST_GATEWAY_ENTRY="$PWD/node_modules/@the-next-ai/ai-gateway/bin/next-ai-gateway.js" node --test .test-dist/core/test/integration/profiles/profile-service.test.js`. Expected: the first test FAILS on its first form with `true !== false`. If the second test fails on `main`, the task's premise about the safe forms is wrong: stop and report.
- [x] **Step 3: Add `headerlessCodexProviderTable`** in `codex-config-strip.ts`, over the statements `scanTomlStatements` gives, comparing keys through `tomlKey` so a quoted id matches.
- [x] **Step 4: Refuse in `applyCodexProfile`.** For every agent that function serves, and not only when `profile.agent === "codex"` as the reserved-id refusal beside it does: the doubled table breaks the file whichever agent writes it. Call the function on the `source` that `applyCodexProfile` already reads at the top of its `try`, before the model catalog file is written, which is the first write. Do not read the file a second time before the `try`, as the audit's build did: nothing above `applyCodexProfile` catches, so a config file that cannot be read would throw out of the whole apply where today it gives this one client a failed status (read on 2026-11-27, not run). When the function returns a case, return `refusedProfileStatus` with one of these messages, where `<file>` is the config file and `<id>` the provider id:
  - `"own-id"`: `<file> defines the provider "<id>" without its own [model_providers.<id>] header, so Codex would not start once LLMR adds its table. Move that provider under its own header, or set this profile's providerId in LLM Router's config to another id. LLMR left <file> unchanged.`
  - `"root-inline"`: `<file> defines model_providers on one line, so Codex would not start once LLMR adds its table. Write each provider under its own [model_providers.<name>] header. LLMR left <file> unchanged.`
- [x] **Step 5: Run the file and the core suite.** Expected: PASS. The research run's prototype left 2,551 core tests at 0 failures.
- [x] **Step 6: Commit.** `fix(profiles): refuse a Codex apply over a provider written with no header of its own`

Not tested: the refusal for an agent other than Codex. Every test here applies `default-codex`, so a change that refuses only when `profile.agent === "codex"` survives them. A reviewer reads that condition.

Not in this task: teaching the scanner the headerless forms. A refusal turns a false ok into a true one for about 13 lines. The docs sentence that names these forms is already on `main`.

---

### Task 3: A saved local login shows what its check found (F-UI-1)

Branch `fix/provider-local-login-status`. Today both rows of the provider form's status panel are green whenever the provider is a saved local login. Neither reads a check's result, so never checked, passed and failed look the same.

**Files:**
- Modify: `packages/ui/src/pages/home/components/providers.tsx`: `ProviderConnectionStatusPanel`, the `connectionVerified` line of `AddProviderForm`, and the `verified` prop in `AddProviderDialog`
- Create: `packages/ui/test/component/provider-local-login-status.test.tsx`
- Modify: `packages/ui/test/component/provider-dialog-local-agent.test.tsx`, the test `a Codex login provider keeps its heading, its connection check and its model refresh`, which asserts the text "Available after saving"

**Interfaces:**
- Produces: for a local login, the second row reads "Not checked" and is grey before any check, reads "Connection verified" and is green after a check that found a supported protocol, and reads "Last check failed" and is amber after one that did not. The first row is green only when a probe or a passed check found a protocol. `connectionVerified` is true only when the check passed. The Verify step reads "Done" only then.

- [x] **Step 1: Write the failing test.** Create the file:

```tsx
import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { AddProviderForm } from "@llmr/ui/pages/home/components/providers.tsx";
import { createProviderDraft, localAgentProviderApiKey } from "@llmr/ui/pages/home/shared/index.tsx";

const draft = {
  ...createProviderDraft([]),
  apiKey: localAgentProviderApiKey,
  baseUrl: "https://codex.example.test/v1",
  modelsText: "gpt-5",
  name: "Codex"
};
const plugins = [{ key: "llmr-local-agent-codex-codex-oauth", providerName: "Codex" }];
const probe = (supported: boolean) => ({
  models: [],
  normalizedBaseUrl: draft.baseUrl,
  protocols: [{ endpoint: "/responses", message: supported ? "ok" : "401 Unauthorized", protocol: "openai_responses" as const, status: supported ? 200 : 401, supported }]
});
const render = (connectivityProbe?: ReturnType<typeof probe>, error = "") =>
  renderToStaticMarkup(
    <AddProviderForm
      connectivityProbe={connectivityProbe}
      draft={draft}
      error={error}
      mode="edit"
      onChange={() => undefined}
      onCheck={async () => undefined}
      probeLoading={false}
      providerPlugins={plugins}
      providers={[]}
    />
  );
const rows = (html: string) =>
  [...html.matchAll(/<div class="flex min-w-0 items-start gap-2 rounded-md border bg-background px-3 py-2 ([^"]+)">.*?<div class="truncate text-\[12px\] font-semibold text-foreground">([^<]+)<\/div>/g)]
    .map((match) => `${match[2]}=${match[1].includes("emerald") ? "green" : match[1].includes("amber") ? "amber" : "grey"}`);
const verifyStep = (html: string) => html.match(/Verify connection<\/div><div[^>]*>([^<]+)</)?.[1];

test("a saved local login shows grey before a check, green after a pass, amber after a failure", () => {
  const never = render();
  const passed = render(probe(true));
  const failed = render(probe(false), "401 Unauthorized");
  assert.deepEqual(rows(never).map((row) => row.split("=")[1]), ["grey", "grey"]);
  assert.deepEqual(rows(passed).map((row) => row.split("=")[1]), ["green", "green"]);
  assert.deepEqual(rows(failed).map((row) => row.split("=")[1]), ["grey", "amber"]);
  assert.match(never, /Not checked/);
  assert.match(failed, /Last check failed/);
  assert.notEqual(verifyStep(never), "Done");
  assert.equal(verifyStep(passed), "Done");
  assert.notEqual(verifyStep(failed), "Done");
});
```

Built and run by the audit. Two assertions guard against a half fix and do not fail at 9.1.0. Both rows green after a pass is true today through the shortcut this task removes, and fails only if the shortcut goes and a passed check is not counted. The first row grey after a failed check kills a fix that turns it green after any check (the audit's mutant).

- [x] **Step 2: Run it and see it fail.** `node build/test.mjs ui && node --test .test-dist/ui/test/component/provider-local-login-status.test.js`. Expected: FAIL on the first assertion, with both rows green before any check.
- [x] **Step 3: Read the check's result.** In `ProviderConnectionStatusPanel`, the second row's title, text and state follow `connectionVerified` first, then, for a local login, whether a check has run. Its description is "LLMR has not sent a request through this local login yet. Check Connection sends one." before a check and "The last real model request through this local login failed. Check Connection tries again." after a failed one. Delete `claudeLoginProvider` in `AddProviderDialog`, which nothing reads once `verified` follows the check alone, or typecheck fails. The first row's state counts a passed check as a detected protocol and no longer counts a local login by itself. In `AddProviderForm` and `AddProviderDialog`, verified means the check found a supported protocol and nothing else. The Claude Code login provider cannot be checked and keeps the "Not checked" text it has today.
- [x] **Step 4: Fix the one test that pins the old text.** In `provider-dialog-local-agent.test.tsx`, the test named above asserts "Available after saving". It now fails. Change that assertion to `/Not checked/`.
- [x] **Step 5: Run the UI suite and typecheck.** `npm run test:ui && npm run typecheck`. Expected: all pass.
- [x] **Step 6: Commit.** `fix(ui): show a saved local login as checked only after a check passed`

Not tested: the dialog's own Verify step. `AddProviderDialog` renders into a portal, so a static render gives nothing, the UI tests have no DOM, and a change that keeps the old shortcut in the dialog's `verified` prop survives every test (the audit's mutant). Its progress bar shows only when adding a provider. A reviewer reads that one line.

Stated limit: a check is forgotten when the dialog closes, so a saved local login opens grey each time. Keeping the result is not in this task. Nobody has looked at this panel in a window, and the VM pass has a check for it.

---

### Task 4: A request is named by its key in both layouts (F-LABEL-1)

Branch `fix/client-label-key-name`. Today a request with a valid key and no display-name header is named by its key in the compatibility layout and by its `User-Agent` in the single layout. On 9.1.0 the two layouts gave different names in 7 of 12 cases (the research run). After this task the trace import builds its caller the way the request path does.

**Files:**
- Modify: `packages/core/src/observability/raw-trace-sync.ts`: `readRawTraceRequestLogBundle`, where it builds `caller`
- Test: `packages/core/test/integration/gateway/october-issues-wire.test.mjs`, `packages/core/test/unit/observability/raw-trace-sync.test.mjs`

**Interfaces:**
- Consumes: `gatewayClientCallerForKey` from `gateway/http/io.ts`, as it is.
- Produces: in `readRawTraceRequestLogBundle`, a caller built with `gatewayClientCallerForKey(apiKey)` when the trace's key id names a stored key, `{ kind: "key", trustedForwarder: false }` when it names none, and `{ kind: "refused" }` when the trace has no key id.

- [x] **Step 1: Change what six tests expect.** These pin the old single-layout label. The four in `october-issues-wire.test.mjs` have names built from a template, so search for the words before "(single)". Their expectations are written as a choice by layout: five as `layout === "compat" ? X : "Node.js"`, nine as `single ? "Node.js" : X`, and one as `single ? "u".repeat(120) : "wire"`. Each becomes its compatibility value alone. The two `"Node.js"` assertions on `refusedForKey` stay. The two in `raw-trace-sync.test.mjs` have no compatibility case and their keys have no name, so the expected client becomes the key's id, `gw` in four assertions (two in each test) and `profile:codex` in one, and a trace with no stored key or no key id keeps `Claude`. The six:
  - in `october-issues-wire.test.mjs`: `the client label holds for every source and caller (single)`, `the client label follows the key's trusted forwarder mark (single)`, `the client label follows the key's trusted forwarder mark (single, logs off)`, and `a request from a marked key is recorded under the developer's id and e-mail, and one from another key naming the same developer is not (single)`
  - in `raw-trace-sync.test.mjs`: `raw trace usage capture keeps the client label the request log gets` and `a trace records the developer only when its key is a trusted forwarder`
- [x] **Step 2: Run both files and see the six fail.** With the gateway entry set. Expected: those six FAIL on the client label and nothing else does.
- [x] **Step 3: Build the caller from the key.** Replace the inline caller in `readRawTraceRequestLogBundle` as the Interfaces block says, and drop the import of `isTrustedForwarderKey` if nothing else in the file uses it.
- [x] **Step 4: Run the core suite.** Expected: PASS. Five Codex wire tests failed for two research runs under an environment with no variables and pass in CI. If they fail here too, run them on `main` in the same shell before blaming the change.
- [x] **Step 5: Commit.** `fix(gateway): name a request by its key in the single layout, as the other layout does`

What moves beside the label (the research run): in Agent Analysis a key named `codex` that sends `curl` becomes agent `codex` in the single layout, as it already is in the other. A request with `x-llmr-proxy-mode: gateway` keeps its `User-Agent` name in both layouts, before and after.

---

### Task 5: The raw trace tests wait long enough for a slow disk (F-TEST-13)

Branch `test/platform-flakes`, with Task 7. Two tests of `raw-trace-sync.test.mjs` timed out on Windows at PR 172's merge commit. The cause is found: each does 33 to 40 fsyncs inside a 2 second wait, and that runner's disk stalled. A preload that slows only `FileHandle.sync()` by 120 to 200 ms reproduces both failures (the research run).

**Files:**
- Modify: `packages/core/test/unit/observability/raw-trace-sync.test.mjs`: the `waitFor` helper near the end of the file

- [x] **Step 1: Raise the default.** `waitFor(predicate, timeoutMs = 2_000)` becomes `timeoutMs = 10_000`. A test that passes waits no longer than before.
- [x] **Step 2: Run the file.** `node build/test.mjs core && node --test .test-dist/core/test/unit/observability/raw-trace-sync.test.js`. Expected: PASS, in about the time it took before.
- [x] **Step 3: Commit.** `test(core): give the raw trace tests ten seconds for a disk that stalls`

---

### Task 6: Removed by the audit

Round two reported a new Windows flake in `a --no-gateway start and a save both write the retention, and a locked log database does not hold a save up` (`packages/core/test/unit/web/request-log-retention-save.test.mjs`) and called it 9.1.0 code. It was not. The failing run was at `94dadde2`, which is before PR 180, and PR 180 made `RequestLogRuntime.list` compare the requested retention with the page's own (checked by the lead with `git merge-base`: PR 180 is not in `94dadde2` and is in `v9.1.0`). At `main` the page's retention and that condition come from one read, so the test cannot see 3 beside a pending 3. The audit delayed the writer's acknowledgement by 1.5 seconds and the test passed 3 of 3. With the delay and PR 180's condition taken out, it failed exactly as CI had.

So there is nothing to fix, and no task. The number is kept so the others do not move.

---

### Task 7: Prove route scripts run side by side, with no clock (F-TEST-1)

Today `route script workers distribute concurrent executions across available slots` spins for 350 ms in each script and passes on one worker, so nothing tests that scripts run at the same time. After this task each script waits for a file the other writes, so both finish only when both run at once.

**Files:**
- Modify: `packages/core/test/unit/routing/route-script-runtime.test.mjs`: that one test

- [x] **Step 1: Replace the test's body.**

```js
test("route script workers distribute concurrent executions across available slots", async () => {
  // Each script waits for the file the other writes, so both finish only when they run at the same time.
  const directory = mkdtempSync(path.join(os.tmpdir(), "llmr-route-script-parallel-"));
  const runtime = new RouteScriptRuntime({ workerCount: 2, workerFile });
  const script = routeScript(`
    await api.fs.writeText(input.body.mine, "ready");
    while (!(await api.fs.exists(input.body.theirs))) {}
    return true;
  `, { timeoutMs: 10_000 });
  const flag = (name) => path.join(directory, `${name}.flag`);
  try {
    const results = await Promise.all([
      runtime.execute("parallel-a", script, scriptInput({ mine: flag("a"), theirs: flag("b") })),
      runtime.execute("parallel-b", script, scriptInput({ mine: flag("b"), theirs: flag("a") }))
    ]);

    assert.deepEqual(results.map((result) => result.status), ["ok", "ok"]);
  } finally {
    await runtime.close();
    rmSync(directory, { force: true, recursive: true });
  }
});
```

`mkdtempSync`, `rmSync` and `os` are already imported in that file (the audit's run).

- [x] **Step 2: Run it 20 times.** Expected: 20 of 20 pass, in about 20 ms each (the audit's run).
- [x] **Step 3: See it fail on one worker.** Change `workerCount: 2` to `1` and run once. Expected: FAIL with `[ 'timeout', 'ok' ]` after about 10 seconds. Put it back.
- [x] **Step 4: Run the gate and open the PR** for Tasks 5 and 7. Commit this task as `test(core): prove route scripts run side by side without a clock`.

---

### Task 8: Make the Windows and Intel Mac jobs required checks (F-TEST-3). The owner's setting

Not code, apart from one test. A red platform job already stops `npm run release`, so the merge gate is looser than the release gate. Since 2026-11-26 Windows failed 4 of 35 first attempts on PRs, the required Linux job 2 of 35, and the Intel Mac job none (the research run over 172 runs).

**Before.** The branch of Tasks 5 and 7 is merged and the Tests workflow has passed on Windows three times in a row since.

**Files:**
- Modify: `tests/architecture/workflow-permissions.test.mjs`, beside its test `the package suites also run on Windows and an Intel Mac`

- [x] **Step 1: Pin the names.** The job is named `🧪 Unit (${{ matrix.display_name }})`, with the display names `Windows` and `Intel Mac`, so a rename in `.github/workflows/test.yml` would leave every PR waiting for a check that never reports. Add this test and land it as its own small PR:

```js
test("the Tests workflow still reports the required platform check names", () => {
  const workflow = readFileSync(".github/workflows/test.yml", "utf8");
  const platforms = workflow.split(/^(?= {2}[\w-]+:$)/m).find((job) => job.startsWith("  platforms:\n"));
  assert.ok(platforms);
  const template = /^ {4}name: (.*)\$\{\{ matrix\.display_name \}\}(.*)$/m.exec(platforms);
  assert.ok(template, "the job name is built from matrix.display_name");
  const names = [...platforms.matchAll(/^ {10}- display_name: (.+)$/gm)].map((match) => `${template[1]}${match[1]}${template[2]}`);
  assert.deepEqual(names, ["🧪 Unit (Windows)", "🧪 Unit (Intel Mac)"]);
});
```

  It passes today, and renaming `Intel Mac` in the workflow makes it fail (the audit's run). Use the file's own way of reading the workflow if it has one.
- [x] **Step 2: GATE. The owner's word.** Then add both names to the ruleset `main: tests must pass`, pinned to the GitHub Actions app as its three checks already are. Keep "require branches to be up to date" off: with about three direct pushes to `main` for each PR merge, it would leave almost every PR behind.
- [x] **Step 3: Check it.** `gh api repos/jrmatherly/llm-router/rules/branches/main` lists five checks, where it lists three today. An open PR whose five checks passed reads clean to merge.

*Since: Step 1 merged in PR 195 (`89d4135c`). Step 2 was done in two parts on his word, the Intel Mac on 2026-11-28 and Windows on 2026-11-29 (GATE G-4). Step 3 was read on 2026-11-29: the rules list five checks, and PR 217 merged with all five green (the register, F-TEST-3 under "Closed since found"). The "Before" line above was replaced by GATE G-4's measurement.*

No merge queue. They are for repositories an organization owns, and this one is a user's.

---

### Task 9: Turn on Dependabot version updates, and close Renovate's PR (F-TEST-5). The owner's decision. Superseded: he chose Renovate, PR 187

Round two leans to Dependabot. Renovate also covers the Dockerfile `ARG` digests and `.node-version`, which Dependabot does not, and it holds third-party write access to a repository that signs releases. Neither tool updates the version-pinned `allowScripts` list in the root `package.json`.

**Files:**
- Modify: `.github/dependabot.yml`

- [ ] **Step 1: GATE. The owner chooses Dependabot, Renovate or neither.** Nothing below runs before that.
- [ ] **Step 2: Replace the config.** `.github/dependabot.yml` already exists with four entries: GitHub Actions, npm at the root as one group that leaves the gateway package out, npm under `docs`, and the compose images of the Claude apps gateway harness. Its check is `Dependabot covers both lockfiles, the workflows and the compose images` in `tests/architecture/workflow-permissions.test.mjs`. The repository is a fork, where version updates need the toggle of Step 3, and Dependabot has never opened a PR here. A draft that passes that check is in the private folder as `tests-ci-repo/dependabot.yml`. The lead copies it into the branch, since a builder does not open that folder. It groups the four packages that have install scripts, so a bump of one arrives as its own PR and the hand step, `npm install-scripts approve <pkg>`, is not missed.
- [ ] **Step 3: Switch it on.** "Dependabot version updates" in the repository's settings. A fork needs the toggle. It is the owner's click.
- [ ] **Step 4: Close PR 168** with one line saying why, and ask the owner whether to remove the Renovate app from the repository.
- [ ] **Step 5: State the two gaps** in the repository's contributor notes: the Dockerfile digests and `.node-version` stay manual.

A gap neither tool closes: `npm install-scripts ls` exits 0 with an unreviewed script, so a bump can merge green with its script skipped. A CI step that compares that command's output with the `allowScripts` list would catch it. It has no task.

*Since: the steps above were not run and no longer apply. The owner chose Renovate on 2026-11-27, PR 187 (`07b165ef`), and Task 23 has it raise security fixes (PR 198). The gap in the paragraph above is register row F-TEST-79 since 2026-11-29.*

---

### Task 10: Release the gateway fork as `llmr.5` (F-GATEWAY-1). Waits on the owner's word

This is Task 1 of [`2026-11-27-finish-and-release.md`](2026-11-27-finish-and-release.md), unchanged. Its fork commit `d35913c` is built and lives only on this Mac, on the local branch `fastify-log-controller` of `~/dev/llmr-gateway`.

Two facts round two added. Fastify 6.0.0-alpha.6 neither throws nor warns on the option that commit removes. It ignores it and turns access logging back on, so without the commit a move to Fastify 6 would switch request logging on silently. Nothing forces that move yet, since LLM Router's range cannot take version 6 and version 6 has no date. And pushing the commit as a branch with no tag starts no workflow, makes the branch public, and ends the one-disk risk.

- [x] **Step 1: GATE.** The owner's word for a push to the fork. He may give it for the branch alone, with no tag.
- [ ] **Step 2:** Run that plan's Task 1 as written. *Since: Step 1's word was given on 2026-11-28 for the branch alone, and the branch is on the fork's remote. This step is not done. It is Task D2.2 Steps 8 and 9 and PR D3 of the program plan, behind GATEs D-4 and D-5, with `refusal-reason` in place of this branch.*

Not in this task: the fork change for F-LOGS-1. In the single layout a refusal that reads "All target providers failed" keeps its real reason only in a nested field, so Claude Code and the OpenAI SDK show the bare message, and the error code sits one level too deep for the OpenAI SDK. The fix is in the fork and nobody has designed it. It should ride the same fork release if it is ready.

---

### Task 11: Correct three plans' text. Docs only, straight to `main`

- [x] **Step 1: Restore Task 9**, in `2026-11-22-backlog-restore.md`, near lines 562 to 600. It has no link to the Codex config reference today, so add one to its opening paragraph: https://learn.chatgpt.com/docs/config-file/config-reference, which answers and is where the old address now redirects (one request, 2026-11-27). Add a row for `model_providers.<id>.gateway_oauth.credential_export` beside the `auth` table, with the finding that with its default header it cannot be combined with `auth`, `env_key`, `experimental_bearer_token` or `requires_openai_auth` on Codex 0.172.0, so the `auth` table stays the base. Close its download question as "the installed version only".
- [x] **Step 2: The gateway phase 1 plan**, `2026-11-25-apps-gateway-phase-1.md`. Every name it uses exists at 9.1.0. Four lines are out of date: the "Where this fits" row near line 92, since batches 8, 16 and 17 are merged; two preconditions that phase 0 has met, near lines 5 and 17; and Task 5 Step 4 near line 426, which tells the builder to run `npm run test:e2e` locally. Replace that step with "left to CI". Done in `869ff22b`. An audit on 2026-11-28 found one more stale line, the Delivery note near line 5, corrected the same day.
- [x] **Step 3: Pricing Task 8**, in `completed/2026-11-22-backlog-pricing.md`. That task has two options lettered C. The one to restate is the first, near line 1013, which begins "Do not price the tier. Mark such a request's cost as an estimate". Restate it as the list of tiers that mark a cost: OpenAI `priority`, `fast`, `flex` or `ultrafast` in `service_tier`; Anthropic `usage.speed` of `fast`; Google `priority` or `flex` in the `x-gemini-service-tier` response header. Say that Anthropic's `service_tier` of `standard` is an ordinary request, and that a translated reply that is not streamed drops these fields, as it drops a provider's reported cost.
- [x] **Step 4:** Commit each as its own docs commit. `e5560d49`, `50e4ddc4`, `869ff22b`.

---

## Tasks added on 2026-11-28, before the release and the VM pass

The owner's word, 2026-11-28: the findings and recommendations of that day's research are fixed before a release or a VM pass. The research is four read-only runs on another model: TypeScript 7, Node 26 with the Monday updates, the history of the Windows and Intel Mac jobs, and the gateway phase 1 plan against `main`. The lead re-ran or re-read the claim each task rests on, and says where it did not.

> **Audited by building, 2026-11-28.** A run on another model built Tasks 12 to 16 from this text in a scratch worktree, on Node 24.22.3 and 26.13.1: 1 Blocker, 9 Corrections, 3 design findings and 3 gaps, all applied below. With Tasks 12 and 16 built, typecheck, lint and the architecture suite pass and the core suite is 2,549 passed and 16 skipped (its run). Its patch is in the session's scratch folder, which a builder does not open. A reviewer diffs the branch against it.

Two branches. Tasks 12 to 15 are one branch, `fix/pre-release-findings`, one commit each: no two change the same file. Task 8 Step 1 rides that branch as its own commit, `test(architecture): pin the platform check names the ruleset requires`. Task 16 is its own branch, `chore/typescript-7`. Task 17 is docs and goes straight to `main`. The Global Constraints hold. A builder may read anything under `private/` except the folder those constraints name.

> **Tasks 12 to 15 and Task 8 Step 1 merged, 2026-11-28, as PR 195 (`89d4135c`).** Built in one session from this text and reviewed by the owner's `review-pr` run: code, tests with mutations, and silent failures. Where the merged code differs from the text below, the code is right. The review's fix round changed Task 12: a preload whose module does not load writes one line to stderr and, with a proxy set, stops the child as it did before the branch; a module with no `fetch` falls back; one helper, `gatewayFetchPreloadModule`, makes a missing module fatal only with a proxy, for the compile and for the child's environment alike; and the preload file is written only when its text changes. Three mutants the first build left alive now have tests: the child's arguments, the preload's `try`, and the resolve that fails. Task 14's test fails by name after ten seconds, where the text below leaves it to the 60 second timeout. All five checks were green on the merged head, each job read by hand: the core suite 2,571 tests with none failed on Linux, Windows and the Intel Mac, and end to end 44 passed, the managed gateway under Electron among them. **Task 16 merged the same day as PR 194 (`348dda7c`)**, built as written. The owner's `review-pr` run found nothing to fix: the two functions behave as before at every call site, each config checks the same project files under 6.0.3 and 7.0.2, and the lockfile lists all six platforms the builds run on. Its first run failed the Intel Mac job on F-TEST-35, the race Task 14 removes; with `main` merged in after PR 195 all five checks were green, each job read by hand.

### Task 12: Every child LLM Router starts keeps its own `fetch` on HTTP/1.1 (F-GATEWAY-20)

The gateway child runs on the Node that runs the `llmr` CLI, and in a source run under Electron on the first system Node that loads better-sqlite3 (`supervisor.ts`, `resolveGatewayNodeRuntime`, read). A packaged app cannot use a system Node, since that Node cannot read `app.asar`: on the installed 7.2.0 app a system Node failed to load better-sqlite3 and Electron run as Node loaded it (the audit's run; inferred for 9.1.0, whose `electron-builder.json` still sets `asar: true`). So every shipped build runs the gateway child on Node 24 today, and the exposure is a source run on Node 26 until Electron moves to Node 26. Electron 46 does, tentatively on 2027-01-05 (the research's read). This task lands before that update can. Node 26 is the active LTS, and its built-in `fetch` negotiates HTTP/2 where Node 24's uses HTTP/1.1 (the research's run on 24.22.3 and 26.13.1). An aborted fetch on a warm HTTP/2 session exits the process (nodejs/undici#6143, open on 2026-11-28 with its fix PR 6147, read). The gateway package calls the global `fetch` with no dispatcher at eight sites, six of which abort on a timer (the research's read of the bundle). PR 192 pinned only `fetchWithSystemProxy`.

The fetch preload already holds the fix. `gatewayFetchPreloadScript()` in `supervisor.ts` replaces `globalThis.fetch` with the bundled undici's `fetch` on an agent built with `allowH2: false`, and leaves a call that carries its own dispatcher alone. Today it acts only when a proxy or a timeout is set and `LLMR_UNDICI_MODULE` is set, the module path is set only with a proxy, and only the fusion tool servers load it. This task makes it the one pin: it always acts, and both kinds of child always load it. It does not call `setGlobalDispatcher`, so the gateway package's own undici 6 and its provider calls are untouched. The audit ran the other design too: a `setGlobalDispatcher` call in `gateway-bootstrap.ts` also pins Node 26's `fetch`, but it moves every provider call onto undici 8 through a wrapper, so the preload is the narrower change.

Three limits of the patched `fetch`, all measured by the audit on both Nodes and both undici majors. A global `Request` object passed to it throws `Failed to parse URL`. A global `FormData` body is sent as the text `[object FormData]`. Its requests carry `user-agent: undici` where Node's own carry `node`. The gateway bundle at `v1.0.22-llmr.4` has eight `fetch(` sites and passes neither a `Request` nor a `FormData` (the audit's read). A fork release that adds one must be checked against this. Provider calls reach the global `fetch` only when `API_TIMEOUT_MS` is 0 and no proxy is set; the default is 600000.

**Files:**
- Modify: `packages/core/src/gateway/core-runtime/supervisor.ts`: `gatewayFetchPreloadScript`, `spawnGatewayProcess` (the function that calls `resolveGatewayNodeRuntime`), `createGatewayProcessEnv`
- Modify: `packages/core/src/gateway/core-runtime/config-compiler.ts`: the `proxyPreloadFile` and `proxyEnv` lines
- Modify: `packages/core/test/unit/gateway/gateway-fetch-preload.test.mjs`

- [x] **Step 1: The failing test, in `gateway-fetch-preload.test.mjs`.** Name: `gateway fetch preload keeps a direct fetch on HTTP/1.1 with no proxy and no timeout`. Write the preload to a temp dir with `writeGatewayFetchPreloadFile(dir)`. Start an `https` server on `127.0.0.1` from `node:http2` `createSecureServer({ allowHTTP1: true, ... })` with a self-signed certificate made in the test, answering with `req.httpVersion`. Spawn `process.execPath` with `--require <preload>` and a one-line script that fetches the server and prints the body, with `LLMR_UNDICI_MODULE` set to `resolveUndiciProxyAgentModule()`, `NODE_TLS_REJECT_UNAUTHORIZED=0`, and no proxy or timeout variable. Assert the output is `1.1`. On Node 24 this passes before the change too, since Node 24's own `fetch` does not offer HTTP/2, so add the assertion that fails today on every Node: the server also answers with the request's `user-agent`, and it is `undici`, where Node's own `fetch` sends `node`. The file's other tests run the script in `vm` with a mock, so nothing there shows how to spawn a child. Make the certificate with node-forge as `trustedTestCertificate` does in `test/integration/proxy/system-proxy-fetch.test.mjs`. In a test run `resolveUndiciProxyAgentModule()` gives the root `node_modules/undici`, which is 7; resolve `undici` from `packages/core/package.json` to test undici 8, as that file does near its line 108.
- [x] **Step 2: Run it.** `node build/test.mjs core && node --test .test-dist/core/test/unit/gateway/gateway-fetch-preload.test.js`. Expected: FAIL on the `user-agent` assertion on Node 24, and on `1.1` on Node 26.
- [x] **Step 3: The script.** In `gatewayFetchPreloadScript`: the outer condition becomes `if (um)`; `directAgent` is always `new Agent(dispatcherOptions)`; `dispatcherFor` is unchanged, so it now always returns an agent; the `if (!dispatcher) return realFetch(input, init);` line goes, with `realFetch` kept for the caller-dispatcher line. Wrap everything inside `if (um)` in `try { ... } catch {}`, so a module that fails to load leaves `fetch` alone: the preload now runs in every child, a preload that throws exits the child before its entry runs (the audit's run), and undici 8 needs Node 22.19 or later. Nothing else in the script changes.
- [x] **Step 4: The fusion servers.** In `config-compiler.ts`, `proxyPreloadFile` is always `writeGatewayProxyPreloadFile()`, and `proxyEnv` always carries `LLMR_UNDICI_MODULE: resolveUndiciProxyAgentModule()` and adds the proxy URL only when one is set. `config-compiler.ts` may not persist to the filesystem itself (`gateway-service-architecture.test.mjs`); it already calls this writer, which lives in `supervisor.ts`, so the rule holds. Read that test before the edit.
- [x] **Step 5: The gateway child.** In `spawnGatewayProcess`, `args` becomes `["--require", writeGatewayFetchPreloadFile(), gatewayBootstrapEntry]`. In `createGatewayProcessEnv`, set `env.LLMR_UNDICI_MODULE` to `resolveUndiciProxyAgentModule()` before the early return for no proxy, and only when the resolve succeeds: it throws when no module is found, and it now runs on every start. `withoutLlmrSecretEnv` keeps the variable (the audit's read). The gateway starts each MCP server with its own environment under the server's, so every MCP server now inherits the variable, a user's own included; without `--require` it does nothing there. `--require` works for a system Node and for Electron 45.3.3 run as Node (the audit's run).
- [x] **Step 6: The tests the change moves, and two it lacks.** One existing test moves: in `gateway fetch preload keeps a proxy without a timeout on HTTP/1.1`, `agentOptions.length` goes from 0 to 1, and it gains an `allowH2` assertion on that agent. Add two: the gateway child's environment carries `LLMR_UNDICI_MODULE` with no proxy set, through `gatewayProcessEnvForTest`; and a fusion server's compiled `args` start with `--require` and its `env` carries the variable with no proxy set, beside the existing fusion config tests.
- [x] **Step 7: Run** the preload file, then the gate. Expected: PASS. Read the Electron e2e job in CI by hand: it starts the real gateway child under Electron with the preload.
- [x] **Step 8: Commit.** `fix(gateway): keep the gateway child and the fusion servers on HTTP/1.1 for their own fetch calls`

Not in this task: F-GATEWAY-21, which stays open, since the script already acted on a timeout alone when the module path was set and nothing in `src` sets `LLMR_UPSTREAM_TIMEOUT_MS`; a Node 26 job in CI; a floor or ceiling on the system Node the gateway child may run on; F-GATEWAY-22 and F-TEST-39. Each stays a row in the register.

### Task 13: Two raw trace replay tests are bounded by their counts, not by a clock (F-TEST-38)

`raw trace replay rotates through a bounded number of bundles per pass` sets `replayTimeBudgetMs: 1_000` beside `replayIntervalMs: 60_000` (read). The pass loop in `raw-trace-sync.ts` stops once the budget has elapsed, so a pass slower than one second attempts fewer bundles than the test expects and the next pass is a minute away, past the test's ten second wait. In passing Windows runs the test's longest time is 1,164 ms (the research's read of 29 job logs). The failure took 10,027 ms. The cause is inferred: nobody saw which iteration ran late. The budget has its own test, which sets 5 ms. `raw trace replay isolates a failing bundle`, near line 1239, sets the same two values and has the same fault: a 1,100 ms delay on its bad bundle timed out after 12.5 s (the audit's run).

**Files:**
- Modify: `packages/core/test/unit/observability/raw-trace-sync.test.mjs`: those two tests only

- [x] **Step 1:** In both tests, `replayTimeBudgetMs: 1_000` becomes `60_000`. In the rotation test, the failure of its `waitFor` reports `attemptedBundleIds.length`, so a later failure says how far the pass got. If `waitFor` takes no message, wrap the call in a `try` that rethrows with the count.
- [x] **Step 2: Prove the cause.** The budget is checked after each bundle, so the delay must exceed it. With the old value and a temporary delay of 1,100 ms in the rotation test's `enqueueUpdate`, the test times out after about 10 s, as CI did. With `60_000` and the same delay it passes. Remove the delay. Say what you saw. If the old value does not fail under the delay, stop and report: the cause is then not this one.
- [x] **Step 3: Run the file.** Expected: PASS.
- [x] **Step 4: Commit.** `test(core): bound two raw trace replay tests by their bundle counts, not by one second`

### Task 14: The streamed-response test waits for the first event, not for 200 ms (F-TEST-35)

`a streamed response arrives event by event` in `claude-login-pass-through-wire.test.mjs` has the stub send its remaining events 200 ms after the first, and asserts the client read the first before then (read). On a runner that ran 1.9 times slow it failed once in about 140 runs (the research's read). The cause is inferred.

**Files:**
- Modify: `packages/core/test/integration/gateway/claude-login-pass-through-wire.test.mjs`: that test, in both layouts

- [x] **Step 1:** Replace the timer with a promise the test resolves in `onFirstChunk`. The stub writes the first event, awaits that promise, then ends the response with the rest. `firstReadBeforeSecond` and `secondSent` go, with their assertion: with the promise in place it could only be true. A gateway that buffers the stream now never delivers the first chunk, the stub never sends the rest, and the test ends on its own 60 second timeout. `onFirstChunk` fires on the client's first `data` chunk (the audit's run).
- [x] **Step 2: Prove it still catches buffering.** Temporarily make `onFirstChunk` never resolve the promise. Expected: each layout is reported as cancelled with 'test timed out after 60000ms', after about 60 s. Restore it.
- [x] **Step 3: Run the file** with `LLMR_TEST_GATEWAY_ENTRY` set as in the gate. Expected: PASS in both layouts.
- [x] **Step 4: Commit.** `test(core): release the stream's second event when the first is read, with no timer`

### Task 15: The Logs-after-stop test says what it was waiting on (F-TEST-34)

`Logs rows sent before the gateway stops are listed after it` in `october-issues-wire.test.mjs` timed out once on Windows. Its wait is about eight times the test's normal time, so something stalled, and the cause is not known (the research's read). This task finds nothing. It makes the next failure say enough.

**Files:**
- Modify: `packages/core/test/integration/gateway/october-issues-wire.test.mjs`: the `until` helper and that test

- [x] **Step 1:** `until(predicate, timeout, describe)` awaits an optional `describe` and adds its text to the timeout error. No other caller changes. The wait that timed out is the one near line 284, before `service.stop()`. There, pass a `describe` that reports the last `listed()` count, `(await requestLogRuntime.flush({ timeoutMs: 100 })).pending`, and the number of entries under `RAW_TRACE_SPOOL_DIR` and under its `.llmr-inbox`. All three are public and the file already imports the constant (the audit's read).
- [x] **Step 2: Run the file.** Expected: PASS, and a forced timeout (a predicate that returns false, run once and removed) prints the new text.
- [x] **Step 3: Commit.** `test(core): report the Logs rows and pending traces when the stop test times out`

### Task 16: TypeScript 7

7.0.2 is the only stable 7.x and is `latest` (read, npm). On it the main config has no error and `tsconfig.codex-runtime.json` has seven, all in the Codex runtime script (the lead's run). Six are one function, `resolveOpenCodeBotCwd`, which reads `arguments`: TypeScript 7 no longer treats such a function as taking any arguments. One is the bare `resolve()` in `waitForTerminationSignal`. No package in either lockfile depends on `typescript` and no source file imports it (the research's read).

**Files:**
- Modify: `packages/core/src/agents/codex/cli-middleware-runtime-source.runtime.cjs`: those two functions. This file ships as text and is edited only on purpose; this is the purpose.
- Modify: `package.json` and `package-lock.json`, through npm

- [x] **Step 1: See it fail.** `npm install --save-dev typescript@^7.0.2`, then check that `package.json` reads `"typescript": "^7.0.2"` and put the caret back by hand if this machine's npm wrote the exact version (the audit's run did), then `npm install` again so the lockfile agrees. Then `npm run typecheck`. Expected: 7 errors, at lines 1200, 1281, 1421, 1504, 1711, 1730 (TS2554) and 2577 (TS2810). The install adds 20 `@typescript/*` packages, optional and one per platform, none with an install script, and `npm ci` works with `allowScripts` unchanged (the audit's run). If yours adds one with a script, stop and report.
- [x] **Step 2: The two edits.** `function resolveOpenCodeBotCwd(...candidates)` with the body's `Array.from(arguments)` replaced by the parameter, the local renamed if it collides. In `waitForTerminationSignal`, a JSDoc `/** @type {Promise<void>} */` on the promise, which clears the error (the audit's run). The script's behaviour does not change: each call site still passes what it passed.
- [x] **Step 3: Run** `npm run typecheck`, then the gate, then the tests that load the runtime script: `grep -rln "cli-middleware-runtime" packages/core/test tests/architecture` and run each file: `codex-cli-middleware-runtime.test.mjs`, `profile-service.test.mjs` and three architecture tests. Expected: PASS. `tests/architecture/package-scripts.test.mjs` pins the type-check script and runs `tsc --showConfig`; it must pass unchanged.
- [x] **Step 4: Check the built image and the installers do not need it.** `typescript` is a dev dependency: confirm with `npm ls typescript --omit=dev` that nothing in production resolves it.
- [x] **Step 5: Commit.** `chore(deps): move TypeScript to 7 and give two Codex runtime functions the signatures it checks`

After the merge, Renovate's "Pending Approval" line for TypeScript 7 on issue 188 goes away by itself on its next run. Not in this task: the editor's checking of `.astro` files under `docs/`, which needs TypeScript 6 until the Astro plugin supports 7 (the release notes, read by the research). No build step uses it.

### Task 17: Bring the register and this plan in line with what the research found. Docs only, straight to `main`

- [x] **Step 1: The register**, `2026-11-27-open-findings.md`.
  - The "Before release" section still lists F-PRICE-1 and F-PRICE-2. PR 180 (`0500d2f3`) fixed both (finish-and-release Tasks 5 and 3), and `git tag --contains 0500d2f3` gives `v9.1.0`. The register's convention is that a closed row leaves its table and the counts track rows. Delete the two rows (lines 59 and 60) and rewrite line 55. Add a bullet under "Closed since found" naming the PR, the tasks and the tag. In the counts, the PRICE row becomes 0, 7, 3, 0, 23, 33 and the Total row 0, 22, 30, 33, 93, 178; recount both from the tables before writing them. Line 57 is stale too: F-PRICE-3 closed in PR 185.
  - F-GATEWAY-20: its recommendation names `engines` below 26. The supervisor never reads `engines`, so that option does nothing. Point the row at Task 12, and say who is exposed: a source run on Node 26 today, and every build once Electron ships Node 26.
  - F-TEST-34, 35, 38: add the likely cause and its label from Tasks 13 to 15.
  - New rows, each with its evidence label: in a source run under Electron, and for the CLI, the gateway child runs on a Node with no floor or ceiling beyond what loads better-sqlite3, taken in the order `LLMR_NODE_BIN`, `NODE_BINARY`, `NODE`, `PATH`, then fixed paths (read); the patched `fetch` of Task 12 breaks a global `Request` or `FormData` argument and sends `user-agent: undici`, so a gateway fork release is checked for both (the audit's run); no CI job runs on Node 26 (read); three Windows first-attempt failures since 2026-11-26 that have no row, by commit and test (`9156ca87` an `EBUSY` in `claude-login-pass-through-wire`, `d2c2cacf` a 1,500 ms assertion in `october-issues-wire` that took 2,482 ms, `94dadde2` the locked-database case of `request-log-retention-save`) and one on the Intel Mac (`ebd4639a`, a toolhub stdio timeout), all the research's read of the job logs.
- [x] **Step 2: Task 8's row** in "What each task waits on". Three clean runs prove nothing at the measured rates: Windows failed 6 of 143 first attempts and the Intel Mac 2 of 141 since 2026-11-26 03:00 UTC, against 4 of 144 for Linux (the research's count over 377 run attempts). Record the figures and the recommendation that goes to the owner: the Intel Mac job can be required now, and Windows after Tasks 13 and 15 have merged and its rate is measured again. The setting stays his.
- [x] **Step 3: Tasks 8 and 10, done on the owner's word of 2026-11-28.** Record in their rows: the ruleset `main: tests must pass` requires `🧪 Unit (Intel Mac)` as its fourth check since 2026-11-28 15:04 UTC, read back from `rules/branches/main`, and Task 8 Step 1's test that pins the job names is built as a fifth commit on the branch of Tasks 12 to 15, since a rename would now leave every PR waiting; the fork branch `fastify-log-controller` is on `jrmatherly/llmr-gateway` at `d35913c` with no tag, and no workflow ran.
- [x] **Step 4:** Commit each file as its own docs commit.

---

## Tasks added on 2026-11-28, second batch, before the release

The owner's word, 2026-11-28: "plan the batch" of small confirmed fixes that day's second research round found. That round is five read-only runs on another model that checked all 185 rows of the register against `main` at `70fefd51`. Its notes are under `private/research/2026-11-28-register-review/`, which a builder may read, apart from the two patches the status note below names. The lead read every file each task names at `70fefd51` and says where it ran something and where it did not.

> **Audited by building, 2026-11-28.** A run on another model built Tasks 18 to 28 from this text in a scratch worktree at `70fefd51`, on Node 24.22.3, with Task 22's suite and Task 25's file also on 26.13.1: 0 Blockers, 6 Corrections, 3 design findings and 4 gaps, all applied below. Both branches built in the text's order with no conflict. `test/platform-bounds`: typecheck and lint pass, the architecture suite is 221 of 221, and the core suite with the gateway entry is 2,571 tests, 2,555 passed, 16 skipped and none failed. `fix/pre-release-small`, with Task 26 as first written: typecheck and lint pass, architecture 220 of 220, core 2,576 tests, 2,560 passed, 16 skipped and none failed (its run). Its report is `private/research/2026-11-28-register-review/audit-batch-2.md` and its patch `audit-batch-2.patch` beside it. After the owner chose the narrower rule for Task 26, a second run rewrote that task and built it from the new text alone at `70fefd51`: its patch is `task-26-narrow.patch` in the same folder, and its gate is in the task. A builder does not open either patch. A reviewer diffs the branch against them and explains each difference.

Two branches and one docs task. Tasks 18 to 23 are one branch, `test/platform-bounds`, one commit each: no two change the same file, and Tasks 22 and 23 both add to `tests/architecture/workflow-permissions.test.mjs`, in different tests. Tasks 24 to 27 are one branch, `fix/pre-release-small`, one commit each. Tasks 25 and 27 both change `packages/core/src/gateway/core-runtime/supervisor.ts`, in functions 80 lines apart, so Task 25 is committed first and Task 27 on top of it. No other two tasks of that branch share a file. The two branches share no file. Task 28 is docs and goes straight to `main`. The Global Constraints hold.

Where the code and the research disagree, this text follows the code and says so in the task.

### Task 18: The Logs-after-stop test waits 45 seconds for a slow disk (F-TEST-34)

`Logs rows sent before the gateway stops are listed after it` in `october-issues-wire.test.mjs` sends three requests and waits 10 seconds for three Logs rows (read, line 286). In the single layout each row comes from a trace bundle, and the host fsyncs each bundle about 20 times in series (F-LOGS-12). With a 200 ms delay after each fsync the test fails after 11.2 s with the text CI gave (the research also saw five `Failed to read raw trace part` warnings, which the audit's run did not), and with the wait raised it passes in 12.5 s (the research's run, on a scratch copy of `70fefd51`). The audit's run agrees on the times: it failed after 11.5 s with `Listed 1 of 3, 0 pending in the request log, 3 entries in the raw trace spool and 1 in its inbox.`, passed in 12.5 s twice with the wait raised, and with no delay the test took 0.67 s. So the wait bounds the runner's disk, as the 1,500 ms bound did that PR 179 removed. Not known: the fsync times on that Windows runner, or whether a virus scanner held the files. The slowness itself stays F-LOGS-12.

**Files:**
- Modify: `packages/core/test/integration/gateway/october-issues-wire.test.mjs`: that one test

- [x] **Step 1: Prove the cause first.** In `packages/core/src/observability/raw-trace-sync.ts`, add `await new Promise((resolve) => setTimeout(resolve, 200));` as the line after `await handle.sync();` in `syncFile` and in `syncDirectory`. These are temporary. Run `node build/test.mjs core && LLMR_TEST_GATEWAY_ENTRY="$PWD/node_modules/@the-next-ai/ai-gateway/bin/next-ai-gateway.js" node --test --test-name-pattern="Logs rows sent before" .test-dist/core/test/integration/gateway/october-issues-wire.test.js`. Expected: FAIL after 11 to 12 s with `Timed out waiting for gateway/logs. Listed 1 of 3`, or another count below 3, followed by the pending and spool counts. The log need not hold any `Failed to read raw trace part` warning. If it passes, stop and report: the cause is then not this one. Keep the delay for Step 3.
- [x] **Step 2: Raise the wait and the test's own timeout.** In that test, the `10000` passed to `until` becomes `45000`, and the test's `timeout: 60000` becomes `timeout: 90000`. The second keeps the test's own report, with its counts, ahead of the runner's "test timed out" when the gateway's start is slow too: the research measured 22.9 s for the whole test at 400 ms a fsync, and at 2 s a fsync the audit's run ended on the test's own message, 102.6 s with teardown. Nothing else changes. A test that passes waits no longer than before.
- [x] **Step 3: Run it again with the delay.** Expected: PASS in about 12.5 s. Then remove both delay lines and check `git diff --stat` names only the test file.
- [x] **Step 4: Run the file** with no delay and no name pattern. Expected: PASS, the test in about a second.
- [x] **Step 5: Commit.** `test(core): give the Logs-after-stop test 45 seconds for a disk that stalls`

Not in this task: fewer fsyncs (F-LOGS-12), and the rows a stop loses when it does not wait, which the research found beside this and Task 28 gives a row.

### Task 19: The login scan skips SQLite's `-shm` files (F-TEST-41)

`no file under the data folder holds the login (compat)` in `claude-login-pass-through-wire.test.mjs` failed once on Windows with `EBUSY: resource busy or locked, read`, from the `readFileSync` in `filesHolding` (the research's read of the job log). The cause is likely and not reproduced. The failed call is a read, not an open, and on Windows a read fails that way when it crosses a byte range another handle has locked. SQLite in WAL mode takes its locks as byte ranges of the `-shm` file, and its locks on the database file sit at the 1 GiB offset, past the end of a small file (the research's read of SQLite's and libuv's source). Six databases under `src` set `journal_mode = WAL` (run, `grep`). `filesHolding` reads every file under the test home and retries only `ENOENT` (read). macOS locks do not block a read, so the failure cannot be made here.

Only `-shm` is skipped. That file is SQLite's wal-index: page numbers, frame numbers and checksums, and no row data, so it cannot hold a login. The `-wal` file and the database file hold rows and are still read, and neither holds a lock inside the bytes a read of a small file touches (inferred from SQLite's Windows design: the lock bytes are in `-shm` and at the 1 GiB offset of the database file, not re-read by the audit). Every database on the test home is in WAL mode, so no `-journal` file appears there (the audit's run).

**Files:**
- Modify: `packages/core/test/integration/gateway/claude-login-pass-through-wire.test.mjs`: `filesHolding`

- [x] **Step 1:** In `filesHolding`'s `scan`, a file whose name ends in `-shm` gives `[]` before the read. One comment line says why: SQLite's wal-index holds no row data, and on Windows a read of it fails with EBUSY while a connection holds a lock.
- [x] **Step 2: Check the scan still finds a login.** Temporarily, just before the two final `filesHolding(home, ...)` assertions of `no file under the data folder holds the login`, write the login into two files under the home: `writeFileSync(path.join(home, "planted.txt"), login)` and `writeFileSync(path.join(home, "planted.sqlite-wal"), login)`. The second proves the `-wal` file is still read, so a skip widened past `-shm` fails. Run the file as in Step 3. Expected: FAIL in both layouts, the first assertion listing both files. Remove the two lines. The audit planted only the first: both layouts failed, 32 passed and 2 failed (its run). The second is not run.
- [x] **Step 3: Run the file.** `node build/test.mjs core && LLMR_TEST_GATEWAY_ENTRY="$PWD/node_modules/@the-next-ai/ai-gateway/bin/next-ai-gateway.js" node --test .test-dist/core/test/integration/gateway/claude-login-pass-through-wire.test.js`. Expected: PASS.
- [x] **Step 4: Commit.** `test(core): leave SQLite's wal-index out of the scan for a stored login`

Not proven by this task: that the file was a `-shm` file. The job log does not name it. If the test fails with `EBUSY` again after this, the cause is another one.

### Task 20: Three toolhub tests give a backend eight seconds to start (F-TEST-44)

`built ToolHub MCP runtime survives a backend that closes its stdin after the handshake` failed once on the Intel Mac with `MCP stdio request timed out (stdio-test): initialize` (the research's read of the job log). The request that timed out is the handshake, not the write the test is about. The backend is a fresh `node backend.mjs`, and the handshake's clock includes that Node's start. With a 1,100 ms wait at the top of the backend script the test fails with the same text, and with 900 ms it passes (the research's run). That a Node start took over a second on that runner is inferred: its neighbours ran 1.5 to 2 times slow in the same job.

The research proposes a longer `requestTimeoutMs` off Windows. The code says otherwise. In `StdioMcpClient` the `initialize` request is bounded by `startupTimeoutMs` and `tools/list` and `tools/call` by `requestTimeoutMs` (`packages/core/src/mcp/toolhub-mcp.ts`, `ensureInitialized` and `listTools`, read). So the bound to raise is `startupTimeoutMs`, on every platform, and `requestTimeoutMs` stays at one second: on Windows the test ends at that timeout, since Windows reports no error to a writer whose child closed its stdin, and elsewhere it ends at once on `write EPIPE`. No platform test is needed.

Three tests need a backend that answers `initialize`, and take `shortTimeouts` today: the stdin one, `reports a backend that stalls after its handshake`, and `cuts a long backend error`. The third was not in the research's list. It is less exposed: the runtime retries an empty catalog once, and its backend answers the retry, so it fails only past about two seconds of start (the audit's run). The other users of `shortTimeouts` do not: one backend never answers, one exits, and one command does not exist.

**Files:**
- Modify: `packages/core/test/integration/mcp/toolhub-mcp-runtime.test.mjs`: one new constant beside `shortTimeouts`, and those three tests

- [x] **Step 1: See it fail.** Temporarily add `Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2100);` as a line of its own in `CLOSES_STDIN_STDBACKEND_SCRIPT`, `STALLS_AFTER_HANDSHAKE_STDBACKEND_SCRIPT` and `LONG_ERROR_STDBACKEND_SCRIPT`, before each script's first read of stdin. Run `node build/test.mjs core && node --test --test-name-pattern="closes its stdin|stalls after its handshake|cuts a long backend error" .test-dist/core/test/integration/mcp/toolhub-mcp-runtime.test.js`. Expected: all three FAIL, each message naming `timed out (stdio-test): initialize`. Keep the waits for Step 3. The build writes the runtime these tests start to `.test-dist/core/runtime/toolhub-mcp.js`, and a test that cannot find it skips, so a run that reports skips proves nothing.
- [x] **Step 2: The bound.** Add `const slowStartTimeouts = { requestTimeoutMs: 1000, startupTimeoutMs: 8000 };` under `shortTimeouts`, and use it in those three tests in place of `shortTimeouts`. Eight seconds is what the two framing tests above already give. The helper's own waits are longer: it gives the runtime 10 s through `TOOLHUB_REQUEST_TIMEOUT_MS` and waits 12 s for the answer.
- [x] **Step 3: Run again with the waits.** Expected: all three PASS. The stall test still reports `tools/list`, the stdin test still reports `write EPIPE` off Windows, and the long error is still cut. Remove the three waits.
- [x] **Step 4: Run the file.** Expected: PASS, no skip, and the three tests take what they took before.
- [x] **Step 5: Commit.** `test(core): give three toolhub backends eight seconds to start, apart from the request timeout`

The lead did not run Steps 1 and 3. The audit did: at 2,100 ms all three fail before the change and pass after it, and at 1,100 ms the long-error test passes 3 runs of 3, for the retry above (its run; `toolhub-mcp.ts` lines 378 to 381, read). What each test proves does not change: every assertion and each one second request bound stay.

### Task 21: The publish step fails on a missing asset under bash 3.2 too (F-TEST-27)

Three tests of `tests/architecture/release-publish-step.test.mjs` fail on a Mac whose `PATH` puts `/bin/bash` first. That bash is 3.2.57. The last check of the publish step in `.github/workflows/release.yml` is `(( missing == 0 ))` (line 370), and bash 3.2 under `-e` does not stop on a false `(( ... ))`, so the step goes on to publish. With `PATH=/usr/bin:/bin` the three `keeps the draft` tests fail and the other four pass (the lead's run, 2026-11-28). `/bin/bash -e -c 'missing=1; (( missing == 0 )); echo on'` prints `on` and exits 0, and with `[ "$missing" -eq 0 ]` in its place it exits 1 and prints nothing (the lead's run). CI's Ubuntu bash is 5, so no release was at risk.

**Files:**
- Modify: `.github/workflows/release.yml`: line 370, in the `publish` job

- [x] **Step 1: See it fail.** `node build/test.mjs architecture && env PATH="/usr/bin:/bin" "$(command -v node)" --test .test-dist/architecture/test/release-publish-step.test.js`. Expected on a Mac: 4 pass and 3 fail, each failure on `notEqual(result.status, 0)`. On a machine whose `/bin/bash` is 4 or later all seven pass, and the step is skipped with a note saying so.
- [x] **Step 2:** `(( missing == 0 ))` becomes `[ "$missing" -eq 0 ]`. Nothing else in the step changes.
- [x] **Step 3: Run it both ways**, with the reduced `PATH` as in Step 1 and with the full one. Expected: 7 pass each time. Then `npm run test:architecture`. Two architecture files read `release.yml`, and both must pass unchanged: `release-publish-step.test.mjs`, and `workflow-permissions.test.mjs`, through its loop over every workflow and five tests of its own. The audit's run: 220 of 220, and bash 5.3 exits 1 on `missing=1` and 0 on `missing=0` with the new line, as bash 3.2 now does.
- [x] **Step 4: Commit.** `ci(release): fail the publish step on a missing asset under bash 3.2 as well`

Not in this task: the other `(( ... ))` uses in the workflows. The three `create-draft` tests pass under bash 3.2 (the lead's run), and no other step has a test.

### Task 22: A CI job runs the core suite on Node 26 (F-TEST-40)

No CI job runs on Node 26, the active LTS, so Task 12's wire test proves the HTTP/1.1 pin only where a developer runs it on Node 26. With `npm ci` under Node 24.22.3 and the core suite under 26.13.1, 2,555 tests pass, none fails and 16 are skipped, the same 16 as on Node 24, in 55 s (the research's run). The job does the same: it installs under the Node `.node-version` names, then switches, so it tests the runtime and not Node 26's npm.

**How the Node 26 version is pinned.** `node-version: 26`, the major alone, as `.node-version` holds `24` alone. setup-node resolves it to the newest 26 on each run. Renovate will not touch it: the rule in `renovate.json` that turns off `actions/node-versions` for the `github-actions` manager covers every `node-version` in a workflow, and the Renovate test in `workflow-permissions.test.mjs` asserts that rule stays. So an exact version here would never be raised by any bot, and the major follows new releases with no hand step. The cost is that two runs of one commit can use two Node 26 releases. The job is deleted in the change that raises the Node major to 26.

**What it gates: a new gate on releases, for the owner.** The job is not added to the ruleset, so a red run does not block a merge. It does block a release. `scripts/release.mjs` reads the latest Tests run for `HEAD` and refuses any run whose conclusion is not `success` (lines 58 to 67 and 88, `testsRunFailure`, read by the lead and the audit), and one failed job fails the whole run. So after this task, a red or flaky Node 26 run stops `npm run release` until a rerun of that job passes. The Windows job stands the same way today. actionlint reports only `ubuntu-26.04` as an unknown label, which every existing job already uses (the audit's run). `continue-on-error` would remove that, and would also let the job fail unseen, so the job does not set it. This is the owner's to overrule.

**Files:**
- Modify: `.github/workflows/test.yml`: a new job between `platforms` and `e2e`
- Modify: `tests/architecture/workflow-permissions.test.mjs`: one new test

- [x] **Step 1: The failing test**, after `the Tests workflow still reports the required platform check names`:

```js
test("the core suite also runs on Node 26, installed under the pinned Node", () => {
  const job = jobBlocks(".github/workflows/test.yml").get("node26");
  assert.ok(job, "test.yml has no node26 job");
  assert.match(job, gatewayEntry);
  assert.match(job, /^ {4}timeout-minutes: \d+$/m);
  const install = job.indexOf("run: npm ci\n");
  const switched = job.indexOf("node-version: 26\n");
  assert.ok(install > 0 && switched > install, "npm ci runs under .node-version, before the switch to Node 26");
  assert.ok(job.indexOf("npm run test:core\n") > switched, "the suite runs after the switch");
  assert.doesNotMatch(job, /^ +(needs|if):/m);
  assert.doesNotMatch(job, /continue-on-error/);
});
```

- [x] **Step 2: Run it.** `node build/test.mjs architecture && node --test .test-dist/architecture/test/workflow-permissions.test.js`. Expected: FAIL on `test.yml has no node26 job`, and every other test passes.
- [x] **Step 3: The job.**

```yaml
  node26:
    name: 🧪 Core (Node 26)
    runs-on: ubuntu-26.04
    timeout-minutes: 20
    env:
      LLMR_TEST_GATEWAY_ENTRY: ${{ github.workspace }}/node_modules/@the-next-ai/ai-gateway/bin/next-ai-gateway.js
    steps:
      - name: 📥 Check out repository
        uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false

      - name: ⚙️ Set up Node.js
        uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0
        with:
          node-version-file: .node-version
          cache: npm

      - name: 📦 Install dependencies
        run: npm ci

      - name: ⚙️ Switch to Node 26
        uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0
        with:
          node-version: 26

      - name: 🧪 Run the core suite on Node 26
        run: node --version && npm run test:core
```

  Copy the two `uses:` lines from the `test` job as they stand on the branch, so a Renovate bump that lands first is not undone.
- [x] **Step 4: Run** `npm run test:architecture`. Expected: PASS. The assertions of the existing tests that reach the new job, all met by the text above: every `actions/checkout` has `persist-credentials: false`; `runs-on` names an image with its version; each `uses:` is a 40-character commit with a `# vX.Y.Z` comment. No existing assertion changes: no test lists the jobs of `test.yml`, `tests and releases run the locked gateway` reads only `test` and `e2e`, the platform tests read only `platforms`, and `package-scripts.test.mjs` reads only the `test` job's lint step.
- [x] **Step 5: Read the job in CI by hand** on the PR. Expected: the last step prints `v26.` and then the suite's totals, with the count of the `test` job's core suite, none failed and 16 skipped. The job cannot be run locally as CI runs it. Its local equivalent is `mise exec node@26 -- npm run test:core` with `LLMR_TEST_GATEWAY_ENTRY` set, after `npm ci` under Node 24.
- [x] **Step 6: Commit.** `ci(tests): run the core suite on Node 26, installed under the pinned Node`

Not in this task: the job as a required check, which waits for a record of runs. The UI, CLI, Electron and architecture suites on Node 26.

### Task 23: Renovate raises security fixes, and `undici` gets its own PR (F-TEST-5)

No bot raises a security fix today. `renovate.json` sets `vulnerabilityAlerts.enabled` to `false` and its description says security fixes are left to Dependabot security updates. `gh api repos/jrmatherly/llm-router/automated-security-fixes` answers `{"enabled":false,"paused":false}` (the lead's run, 2026-11-28). Alerts themselves are on (the research's run). Separately, the "npm dependencies" group puts `undici`, which carries LLM Router's own HTTP path and the fetch preload, in one PR with the UI libraries, so a fault in one holds the other.

**What a security PR looks like under these rules.** Confirmed in Renovate's configuration reference (read 2026-11-28 through a web fetch, the pages for Renovate 45.3.2): Renovate always ignores `schedule` and `prHourlyLimit` for a vulnerability alert, and that cannot be overridden, so the Monday schedule does not hold one. The wait before a security fix is `vulnerabilityAlerts.minimumReleaseAge`, which is `null` by default, so the 7 days do not hold one. Its PR is its own: `groupName` is `null` by default, and `{ "enabled": true }` keeps that default, since `vulnerabilityAlerts` is merged, not replaced. Its title ends in `[SECURITY]`, it takes the lowest fixed version, and it is raised from GitHub's alerts, which needs the dependency graph and Dependabot alerts on and the Renovate app allowed to read the alerts. Read in Renovate's source (45.1.0, `init/vulnerability.ts`, `config/utils.ts`, `util/package-rules/index.ts`): each alert becomes a package rule appended after this file's rules, carrying the `vulnerabilityAlerts` settings as `force`, which win over every rule. So a security fix is never pulled into "npm dependencies" or "undici", never waits on the dashboard even when it is a major, and ignores `prConcurrentLimit` as well. `allowedVersions` is not forced and still holds. A rule with `enabled: false` does not hold one: the alert rule comes last and turns the dependency back on, so a fix for the gateway package or an `overrides` entry, such as `glob` under the gateway, would get a PR. Not confirmed: whether a dependency that is only in the lockfile gets a PR, and anything about a fork. (The audit's read, not run. The docs add that security PRs also ignore `branchConcurrentLimit` and `commitHourlyLimit` and get their own concurrent budget, unlimited by default.) Not checked: that the installed app has the alerts permission. One alert is open on purpose, 144 for minimatch, which is only in the lockfile, and Renovate may raise a PR or a dashboard line for it on its first run after this merge. The owner closes that PR. A rule with `enabled: false` would not hold it, for the reason above.

**How `renovate.json` is validated.** One test reads it: `Renovate covers the lockfiles, the workflows and the images, and Dependabot opens no version update` in `tests/architecture/workflow-permissions.test.mjs`. No script runs Renovate's own validator. The audit ran it on the edited file: `renovate-config-validator --strict` passes, in repo-config mode, from a temp dir (npx, a cached Renovate 45.1.0; the registry's latest is 45.3.2). After the merge the check is the dashboard, issue 188: it shows a config error when Renovate cannot read the file.

**Files:**
- Modify: `renovate.json`
- Modify: `tests/architecture/workflow-permissions.test.mjs`: that Renovate test

- [x] **Step 1: The failing assertions**, at the end of that test:

```js
  assert.notEqual(renovate.vulnerabilityAlerts?.enabled, false, "Dependabot security updates are off, so with this off no bot raises a security fix");
  const npmGroup = renovate.packageRules.findIndex((rule) => rule.groupName === "npm dependencies");
  const undici = renovate.packageRules.findIndex((rule) => rule.matchPackageNames?.includes("undici") && rule.groupName === "undici");
  assert.ok(npmGroup >= 0 && undici > npmGroup, "undici has its own group, set after the rule that puts npm updates in one PR");
```

  The `npmGroup >= 0` is there because `findIndex` gives -1 when the "npm dependencies" rule is gone, and the order check alone would then pass (the audit's gap G4).

- [x] **Step 2: Run it.** `node build/test.mjs architecture && node --test .test-dist/architecture/test/workflow-permissions.test.js`. Expected: FAIL on the first new assertion.
- [x] **Step 3: The config.** `"vulnerabilityAlerts": { "enabled": true }`. In `description`, the last two sentences, "Renovate raises no security fixes. Those are left to Dependabot security updates, a repository setting.", become "Renovate also raises security fixes, from the repository's Dependabot alerts: each in its own PR, outside the Monday schedule and the 7-day wait. Dependabot security updates stay off." Add this rule directly after the "Electron" rule, since a later rule wins over the "npm dependencies" rule above it:

```json
    {
      "description": "undici carries LLM Router's own HTTP requests and the fetch preload of the gateway child. Its own PR, so the proxy and preload tests and the e2e job on it test only it.",
      "matchManagers": ["npm"],
      "matchPackageNames": ["undici"],
      "groupName": "undici",
      "automerge": false
    },
```

  A major version update of `undici` still waits on the dashboard. A security fix does not.
- [x] **Step 4: Run** `npm run test:architecture`, and `node -e 'JSON.parse(require("fs").readFileSync("renovate.json","utf8"))'`. Expected: PASS, and no output.
- [x] **Step 5: Commit.** `chore(renovate): raise security fixes, and give undici its own PR`
- [ ] **Step 6: After the merge**, read issue 188 after Renovate's next run. Expected: no config error, and `undici` listed under its own group. Report what Renovate did with alert 144. *Since: not recorded as done. It is Task A1.1 Step 9 of the program plan.*

Not in this task: SHA pinning and squash-only merges, the two repository settings left of F-TEST-5, which are the owner's clicks. `lucide-astro`, which is deprecated and for which Renovate will never open a PR (the research's read).

### Task 24: A forwarded client certificate header is masked in Logs (F-LABEL-11)

`isSensitiveRequestLogHeaderName` in `packages/core/src/observability/sensitive-headers.ts` masks a header by a list of names and by a pattern over name segments: `auth`, `bearer`, `cookie`, `credential`, `csrf`, `jwt`, `key`, `pass`, `secret`, `signature`, `token`. Neither has `cert` (read). So a proxy that terminates mutual TLS in front of LLM Router and forwards the client's certificate has it stored whole in a Logs row (the client label plan's run, finding 2).

One function decides for every store LLM Router writes. Its callers, all read: `sanitizeHeaders` in `request-log-store.ts`, which every Logs row passes through in both layouts, a row built from a trace included; `plainHeaderRecord` in `request-log-runtime.ts`, for a record in the queue; `cloneCapturedHeaders` in `proxy/service.ts`, for the proxy's captures; and `isSensitiveName` in `route-trace.ts`, which also applies it to the names in a recorded change's path, so a body field named `cert` is masked there too. Not covered: the trace bundle the gateway child writes to the spool. The fork masks it with its own copy of the pattern, which has no `cert` either (read in the bundle at `v1.0.22-llmr.4`), so the header sits whole on disk until the import removes the bundle. That is F-LABEL-10's limit and a fork change. Also not covered, on purpose: `x-client-name`, which the row names too. It is a label that Agent Analysis reads, and whether to mask it is the owner's decision.

**Files:**
- Modify: `packages/core/src/observability/sensitive-headers.ts`: `sensitiveRequestLogHeaderPattern`
- Modify: `packages/core/test/unit/observability/route-trace.test.mjs`: one new test beside `request log header redaction fails closed for custom authentication headers`

- [x] **Step 1: The failing test.**

```js
test("request log header redaction masks a forwarded client certificate", () => {
  for (const name of [
    "client-cert",
    "ssl-client-cert",
    "x-client-cert",
    "x-forwarded-client-cert",
    "x-ssl-client-certificate",
    "x-arr-clientcert",
    "x-amzn-mtls-clientcert-leaf"
  ]) {
    assert.equal(isSensitiveRequestLogHeaderName(name), true, name);
  }
  for (const name of ["x-client-name", "x-concert-id", "x-certified-by"]) {
    assert.equal(isSensitiveRequestLogHeaderName(name), false, name);
  }
});
```

- [x] **Step 2: Run it.** `node build/test.mjs core && node --test .test-dist/core/test/unit/observability/route-trace.test.js`. Expected: FAIL on `client-cert`.
- [x] **Step 3: The rule.** Add `(?:client)?cert(?:ificate)?` to the pattern's alternation, in its alphabetical place after `bearer`. It matches a whole segment, as the others do, so `cert`, `certificate`, `clientcert` and `clientcertificate` match and `concert` and `certified` do not. The name list does not change.

  Because the rule is per segment, it also masks status headers that carry no secret: `x-client-cert-verified`, `x-ssl-client-cert-present`, `x-client-certificate-verified`, `x-cert-expires` and `certificate-transparency` (the audit's run). Someone debugging mutual TLS would want to read those. It does not mask `x-ssl-client-verify`, or `x-ssl-client-s-dn`, the certificate's subject name. Over the 273 header names in the repository's tests and fixtures, exactly seven change, all certificate names: `ssl-client-cert`, `x-amzn-mtls-clientcert-leaf`, `x-arr-clientcert`, `x-certificate`, `x-client-cert`, `x-forwarded-client-cert` and `x-ssl-client-certificate` (the audit's run).
- [x] **Step 4: Run** the file, then `upstream-header-sanitizer.test.js` under `unit/gateway`, which uses the same function. Expected: PASS.
- [x] **Step 5: Commit.** `fix(logs): mask a forwarded client certificate header in Logs`

Not in this task: rows already stored, which keep the value until the retention removes them. `x-client-name`. Unmasking the status headers above, and masking `x-ssl-client-s-dn`. The two other patterns: `route-trace.ts` has its own `sensitiveNames` pattern at line 40, which is not changed (it is ORed with this one at line 355, so route traces mask `cert` through this rule), and the gateway fork has its own copy for the trace bundle, which does not gain `cert` (the audit's read). No other copy is under `packages/*/src`.

### Task 25: The fetch preload reads no timeout variable (F-GATEWAY-21)

`gatewayFetchPreloadScript` in `supervisor.ts` reads `LLMR_UPSTREAM_TIMEOUT_MS` and, for a value of 0 or more, sets it as `headersTimeout` and `bodyTimeout` on the agents it builds (read, lines 616 to 618 and 625). Nothing under `packages/*/src` sets the variable and no file outside `docs/superpowers/` names it (the lead's `grep`, 2026-11-28). Upstream removed its one writer on 2026-09-02 and left the reader (the research's read of the history). Since PR 195 the preload acts in every child with or without a proxy, and `withoutLlmrSecretEnv` does not remove the name, so a value in the user's environment now acts by itself on the gateway child's side requests and on every `fetch` of the fusion servers (read). Provider calls are bounded by `API_TIMEOUT_MS` on the gateway's own dispatcher and never reach it.

The research says to delete the test at line 35 of `gateway-fetch-preload.test.mjs`. This task keeps it and turns it into the failing test: it is the only test in the mock harness of a direct fetch with no proxy, and with the variable still set it now proves the variable is ignored. No test is deleted.

**Files:**
- Modify: `packages/core/src/gateway/core-runtime/supervisor.ts`: `gatewayFetchPreloadScript`
- Modify: `packages/core/test/unit/gateway/gateway-fetch-preload.test.mjs`

- [x] **Step 1: The failing test.** `gateway fetch preload applies API_TIMEOUT_MS to direct upstream fetches` is renamed `gateway fetch preload ignores an inherited LLMR_UPSTREAM_TIMEOUT_MS`. It keeps its environment, the variable included. Its two timeout assertions become `assert.deepEqual(Object.keys(harness.agentOptions[0]), ["allowH2"]);`, which reads the keys because the options object is made inside `vm` and has another realm's prototype. Every other line of it stays: one agent, `allowH2` false, no proxy agent, and the fetch sent through the bundled `fetch` on the direct agent.
- [x] **Step 2: Run it.** `node build/test.mjs core && node --test .test-dist/core/test/unit/gateway/gateway-fetch-preload.test.js`. Expected: FAIL on that assertion, with `headersTimeout` and `bodyTimeout` in the actual keys.
- [x] **Step 3: The script.** Delete the three lines that define `rawTimeout`, `parsedTimeout` and `hasTimeout`. The `dispatcherOptions` line becomes `"  const dispatcherOptions = { allowH2: false };",`. The `ProxyAgent` line is unchanged.
- [x] **Step 4: The other tests of the file.**
  - `gateway fetch preload combines proxy routing with timeout dispatcher options` loses its `LLMR_UPSTREAM_TIMEOUT_MS` line and its two timeout assertions and is renamed `gateway fetch preload routes by the proxy and NO_PROXY`. It still proves the proxy agent's address and `allowH2`, and which of four addresses go to the proxy.
  - `gateway fetch preload preserves explicit fetch dispatchers` loses its `LLMR_UPSTREAM_TIMEOUT_MS` line. It still proves a call with its own dispatcher goes to the real `fetch`.
  - `startPreloadWire` drops the name from the list of variables it deletes from the child's environment.
  - Unchanged: the permissions test, `keeps a proxy without a timeout on HTTP/1.1`, the wire test of a direct fetch on both undici majors, and the two tests of a module that does not load.
- [x] **Step 5: Run** the file, then `grep -rn LLMR_UPSTREAM_TIMEOUT_MS packages tests build scripts docs/src`. Expected: PASS, and hits only in the renamed test.
- [x] **Step 6: Commit.** `fix(gateway): stop the fetch preload reading a timeout variable nothing sets`

Not in this task: a timeout for the side requests and the fusion servers, which keep undici's own 300 s. Nobody has asked for one.

### Task 26: A failed config load keeps the proxy setting this process last loaded (F-GATEWAY-22)

The register's row describes a catch that almost never runs. `loadProxyConfig` in `packages/core/src/proxy/system-proxy-fetch.ts` catches a rejection of `loadAppConfig()`, but `loadAppConfig` (`packages/core/src/config/config.ts`, line 261) catches every error in its own body, logs `[config] Failed to load config`, and resolves to `DEFAULT_CONFIG` with the stored API keys, tagged with the error's text under the `configLoadError` symbol, which `appConfigLoadError` reads. Only `AppConfigConflictError` is not tagged: the load runs again (read). The default's proxy mode is `system`. `fetchWithSystemProxy` never calls `appConfigLoadError`, so with a config that did not load it takes the operating system's proxy, then `HTTPS_PROXY` or `HTTP_PROXY`, then goes direct (read). A user whose only proxy setting is LLM Router's custom one then sends every outside request direct. `applyProfileConfigNow` and `reloadPersistedRuntimeConfig` already refuse the tagged config (read).

**The owner's answer, 2026-11-28.** Asked which version goes in the batch, the one first written here, which failed every outside request while the config could not be loaded, or the narrower rule the audit proposed (its D1), he chose **the narrower rule**: remember the proxy settings of the last config that loaded cleanly in this process and use them when a load fails; fail an outside request only when this process never loaded one. This task builds that rule and nothing wider.

**When the tag is set: on every failure of that load, a transient one included.** The whole body is one `try`. It covers the open and the read of `config.sqlite`, a stored value that does not parse, the read of the stored keys, and a write: a load whose source is not the database, or that has keys or a provider to repair, saves the config before it returns. So a lock can set the tag only on a load that writes or opens the database. The connection is opened once per process and kept, and a WAL reader does not wait on a writer. The audit measured it: a process that had loaded once sent about 1,350 requests while a second process held a write lock, held an exclusive lock, checkpointed 13,866 times or saved 221,928 times, and none failed. A fresh process whose first load met a lock held for 6 s failed its first request after 5.5 s, and so did a load that had keys to save. A value that does not parse, or a file that cannot be opened, fails every request. Not run: Windows, a virus scanner. Nothing caches the result: the next request loads the config again. (Those runs were of the first version of this task, which failed every tagged load. They measure how often a load is tagged, which this version does not change. Under this rule the warm process with keys to save keeps its remembered settings and does not fail.)

**What the rule remembers.** After each load that `fetchWithSystemProxy` makes for an outside request, an untagged config replaces the remembered settings, and a tagged one is answered from them. The remembered value is the config's `proxy` section (the upstream mode, and the custom server with its user name and password) and its `gateway` section (the host and ports, which the system mode reads to tell LLM Router's own managed proxy from the system's). It is held in one module variable, in memory, and is never written anywhere. A newer clean load replaces it, so a setting the user saves is taken up by the next request that loads cleanly. Nothing else in the config is kept. A loopback address and a `NO_PROXY` host are decided by `shouldBypassProxy` before the config is loaded, so neither ever reaches the rule. So is a URL that is not `http` or `https`.

**What each user gets.** "Has loaded" means a load made by `fetchWithSystemProxy` itself in this process; any earlier outside request on a clean config is one.

| The user's upstream proxy | The config loads | It fails, and this process has loaded it | It fails, and this process never has |
|---|---|---|---|
| custom | through the custom proxy, as today | through the custom proxy, from the last clean load. Today: the system's route, so it can leave without the proxy | the request fails with an error that names the load failure. Today: the system's route |
| none | direct, as today | direct, from the last clean load. Today: the system's route | fails, as above. Today: the system's route |
| system, the default | the system's route, as today | the system's route, with the gateway address of the last clean load. Today: the system's route, with the default's gateway address | fails, as above. Today: the system's route, which was right |

The desktop app and the background service are long-running: once one outside request has loaded the config, they stay in the middle column through any later failure. A fresh process (a CLI command, a service just started, the app at launch) reaches the last column only when its first outside request meets a failed load. The audit measured how rare a transient one is: a fresh process failed only when its first load met a write lock held for more than 5 s, 1 of 5 fresh processes started during a 6 s lock, and 0 of 5 under checkpoint churn. A lasting failure, a value that does not parse or a file that cannot be opened, fails the first load of every fresh process.

> **The limits, for the owner** (the audit's D1 and D2).
> - The default-mode user in a fresh process with a config that cannot load now gets a failed request where today's route was right. With a lasting failure the fallback config has no providers anyway, so the app is already degraded.
> - None of the 12 outside callers retries on a thrown error (the audit's read, partly). `models/pricing-service.ts` `fetchJson` throws through. The three login refreshes (`codex.ts` 592, `grok.ts` 714, `kimi.ts` 408) throw from inside a `try` that also handles their own timeout. Whether a thrown refresh marks a login as failed in the UI was not traced, and it is the one a user would notice. No caller caches the error: the next request loads the config again.
> - A process that loaded the config elsewhere, but whose first outside request meets a failed load, fails that request: the rule remembers only loads `fetchWithSystemProxy` makes.

**Who could get the error.** `fetchWithSystemProxy` has 15 callers under `packages/core/src` (the lead's `grep`). Three only ever ask for a loopback address and are not changed: the gateway child's health check in `supervisor.ts`, `gateway/request/pipeline.ts`, which calls the gateway child, and `gateway/upstream/executor.ts`, whose URL is built from the core endpoint in `pipeline.ts` and `context-archive-continuation.ts` (the audit's read: `loadAppConfig` forces `coreHost` to `127.0.0.1`, `config.ts` lines 134 and 311). Twelve can ask for an outside host: `plugins/marketplace.ts`, `providers/probe.ts`, `providers/account-service.ts`, `providers/icons.ts`, `agents/claude-apps-gateway/session-store.ts`, the `kimi`, `grok` and `codex` local providers, `mcp/tool-discovery.ts`, `models/pricing-service.ts`, `gateway/features/hosted-web-search/discovery.ts` and `media/executors.ts`.

**Files:**
- Modify: `packages/core/src/proxy/system-proxy-fetch.ts`: the import from `config/config`, one type, one module variable, a new `proxySettingsForRequest`, the first line of `configuredProxyUrlForRequest`, and the parameter type of `readSystemProxy`, `readSystemProxyUncached`, `readManagedProxyEndpoint` and `managedProxyEndpointUrl`
- Create: `packages/core/test/integration/proxy/system-proxy-fetch-config-failure.test.mjs`

No other task on `fix/pre-release-small` touches either file.

- [x] **Step 1: The failing tests, in a new file.** The first case needs a process in which no request has loaded the config, and each test file is its own process, so the test is first in a file of its own and no export is added for it. `system-proxy-fetch.test.mjs` does not change. The file in full:

```js
import assert from "node:assert/strict";
import test from "node:test";
import Database from "better-sqlite3";
import { appConfigLoadError, loadAppConfig } from "@llmr/core/config/config.ts";
import { replacePersistedAppConfig } from "@llmr/core/config/config-repository.ts";
import { APP_CONFIG_DB_FILE } from "@llmr/core/config/constants.ts";
import { fetchWithSystemProxy } from "@llmr/core/proxy/system-proxy-fetch.ts";

// First in the file: each test file is its own process, and no request has loaded the config in it yet.
test("a process that has never loaded its config fails a request to an outside host, and a loopback request goes out", async (t) => {
  await loadAppConfig();
  const inits = stubFetch(t);
  await withStoredConfigBroken(async () => {
    const loadError = appConfigLoadError(await loadAppConfig());
    assert.ok(loadError, "the broken row did not fail the load");
    await assert.rejects(fetchWithSystemProxy("https://192.0.2.1/models"), (error) => error.message.includes("config failed to load") && error.message.includes(loadError));
    assert.equal(inits.length, 0);
    await fetchWithSystemProxy("http://127.0.0.1:9/health");
    assert.equal(inits.length, 1);
  });
  await fetchWithSystemProxy("https://192.0.2.1/models");
  assert.equal(inits.length, 2);
});

test("a failed config load keeps the proxy setting of the last config that loaded, and a newer one replaces it", async (t) => {
  const config = await loadAppConfig();
  t.after(() => replacePersistedAppConfig(config));
  const inits = stubFetch(t);
  const outside = "https://192.0.2.1/models";

  await replacePersistedAppConfig({
    ...config,
    proxy: { ...config.proxy, upstream: { custom: { password: "", port: 9, server: "127.0.0.1", username: "" }, mode: "custom" } }
  });
  await fetchWithSystemProxy(outside);
  await withStoredConfigBroken(() => fetchWithSystemProxy(outside));
  assert.equal(inits[1].dispatcher, inits[0].dispatcher, "the failed load did not keep the custom proxy");

  await replacePersistedAppConfig({ ...config, proxy: { ...config.proxy, upstream: { ...config.proxy.upstream, mode: "none" } } });
  await fetchWithSystemProxy(outside);
  assert.notEqual(inits[2].dispatcher, inits[0].dispatcher, "the newer config's direct route was not taken");
  await withStoredConfigBroken(() => fetchWithSystemProxy(outside));
  assert.equal(inits[3].dispatcher, inits[2].dispatcher, "the failed load used an older config's proxy");
});

async function withStoredConfigBroken(run) {
  const database = new Database(APP_CONFIG_DB_FILE);
  const { value_json: stored } = database.prepare("SELECT value_json FROM app_config WHERE key = 'default'").get();
  database.prepare("UPDATE app_config SET value_json = '{' WHERE key = 'default'").run();
  try {
    return await run();
  } finally {
    database.prepare("UPDATE app_config SET value_json = ? WHERE key = 'default'").run(stored);
    database.close();
  }
}

function stubFetch(t) {
  const inits = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (_input, init) => {
    inits.push(init);
    return new Response("stub");
  };
  t.after(() => { globalThis.fetch = realFetch; });
  return inits;
}
```

  The second test tells the routes apart by the dispatcher the stubbed `fetch` is handed: `proxyDispatcher` keeps one per proxy URL and the direct route has one of its own, so two requests that went the same way carry the same object. The broken row is the one `a config load that fails with no stored key stores the key it hands out` in `test/unit/config/config-credential-writes.test.mjs` makes. The first `loadAppConfig()` creates the database; it is not made through `fetchWithSystemProxy`, so it is not remembered.
- [x] **Step 2: Run it.** `node build/test.mjs core && node --test .test-dist/core/test/integration/proxy/system-proxy-fetch-config-failure.test.js`. Expected: both FAIL, the first with `Missing expected rejection` and the second with `the failed load did not keep the custom proxy`, since a tagged config takes the default's system mode. The run prints `[config] Failed to load config` lines, which is the fault being made. Before the change the system mode reads this machine's proxy setting; the second test fails whatever it finds, since that route is not the custom proxy at `127.0.0.1:9`.
- [x] **Step 3: The rule.** Import `appConfigLoadError` beside `loadAppConfig`. Add the type above `SystemProxyCache` and the variable after `systemProxyReadPromise`:

```ts
type ProxySettings = Pick<AppConfig, "gateway" | "proxy">;

let lastLoadedProxySettings: ProxySettings | undefined;
```

  Add this function directly after `configuredProxyUrlForRequest`, and change that function's first line to `const proxyConfig = await proxySettingsForRequest();`:

```ts
// A failed load returns the default config, whose proxy mode may not be the user's, so a request takes the last loaded settings or does not go out.
async function proxySettingsForRequest(): Promise<ProxySettings | undefined> {
  const config = await loadProxyConfig();
  if (!config) return undefined;
  const loadError = appConfigLoadError(config);
  if (!loadError) {
    lastLoadedProxySettings = { gateway: config.gateway, proxy: config.proxy };
    return lastLoadedProxySettings;
  }
  if (lastLoadedProxySettings) return lastLoadedProxySettings;
  throw new Error(`LLMR did not send this request because its config failed to load, so its proxy setting is unknown: ${loadError}`);
  // As merged in PR 197 the message ends "... is unknown. The cause is on the \"[config] Failed to load config\" line of LLMR's log." and carries no load error (the owner's word, 2026-11-28).
}
```

  In `readSystemProxy`, `readSystemProxyUncached` and `readManagedProxyEndpoint`, `config?: AppConfig` becomes `config?: ProxySettings`, and in `managedProxyEndpointUrl`, `config: AppConfig` becomes `config: ProxySettings`. They read only those two sections, and an `AppConfig` still fits each. Nothing else changes. `fetchWithSystemProxy` still decides loopback and `NO_PROXY` before it asks for a proxy. `getSystemProxyUrlForProtocol` still calls `loadProxyConfig` itself: its one caller passes the config it starts the gateway with. The `undefined` that `loadProxyConfig` returns after its own catch keeps today's behaviour: that catch needs `loadAppConfig` to reject, which only an error inside its fallback could cause.
- [x] **Step 4: Run** the new file and `system-proxy-fetch.test.js` beside it, then the gate. Expected: 2 of 2 and 4 of 4. The prototype's gate with this task alone at `70fefd51`, on Node 24.22.3: typecheck and lint pass, the architecture suite is 220 of 220, and the core suite with the gateway entry is 2,573 tests, 2,557 passed, 16 skipped and none failed, with the new message in its log 0 times (the second run's). A test elsewhere that fails with the new message was sending to an outside host from a process that had never loaded the config: report it, do not loosen the rule.
- [x] **Step 5: Prove the tests catch the rule's faults.** Make each change below in `system-proxy-fetch.ts` on its own, rebuild, run the new file, and put the line back. Each must fail where the table says (the second run's, each run once).

| The fault | The change | The test that fails, and on what |
|---|---|---|
| A clean load is not remembered | the clean branch returns `{ gateway: config.gateway, proxy: config.proxy }` without assigning it | the second test: its broken load throws the new error |
| The remembered settings win over a newer clean load | a second `if (lastLoadedProxySettings) return lastLoadedProxySettings;` added above the `appConfigLoadError` line | the second test: `the newer config's direct route was not taken` |
| Only the first clean load is remembered | `lastLoadedProxySettings ??= ...` and `return config;` in the clean branch | the second test: `the failed load did not keep the custom proxy` when the file runs whole, since the first test's last request is a clean load; `the failed load used an older config's proxy` when it runs alone with `--test-name-pattern="keeps the proxy setting"` |
| A loopback request is failed | in `fetchWithSystemProxy`, `configuredProxyUrlForRequest(url)` is awaited before `shouldBypassProxy(url)` is checked | the first test: its loopback request throws the new error |
| Nothing ever loaded, and the request goes out | `return config;` in place of the `throw` | the first test: `Missing expected rejection` |

- [x] **Step 6: Commit.** `fix(network): keep the last loaded proxy setting through a failed config load, and fail an outside request only when none was loaded`

Not in this task, each for the register: the message reaches the user only where the caller shows its error, and a background service started with no terminal still logs nowhere (the research's read). Whether the gateway child can be started on a tagged default config, and with which proxy, was not traced: `GatewayService` takes its proxy from the config it is handed. A check that tells a transient failure from a lasting one. Remembering a clean load made outside `fetchWithSystemProxy`, which would need `config.ts` to keep it.

### Task 27: The gateway child's Node probe skips a Node below 24 (F-GATEWAY-23)

`resolveGatewayNodeRuntime` in `supervisor.ts` takes the first candidate that passes `canLoadGatewayNativeProbe`: `LLMR_NODE_BIN`, then, only under Electron, `NODE_BINARY`, `NODE`, `node` on `PATH` and three fixed paths, then the process's own Node. The probe runs `require(process.argv[1])` on better-sqlite3 and checks nothing else (read). better-sqlite3 13 loads on Node 22.23.5 (the research's run), so a source run under Electron takes a system Node 22 where one is first on the list. `engines` says `>=24`, and the bundled undici 8 needs 22.19.

Two things do not change, and the brief for this task should not be read to say they do. When no candidate passes, the function still returns the first candidate, as today, so a CLI started from source on Node 22 still runs its child on Node 22. And a packaged app is unaffected: Electron run as Node reports Node 24.

No existing test reaches the probe. `resolveGatewayNodeRuntime` and `canLoadGatewayNativeProbe` are private, and only the tests that start a real gateway child run them, through `spawnGatewayProcess`, with the test's own Node as the one candidate. So this task exports the probe's script for a unit test, as `gatewayFetchPreloadScriptForTest` does for the preload.

**Before.** Task 25 is committed on the branch.

**Files:**
- Modify: `packages/core/src/gateway/core-runtime/supervisor.ts`: `canLoadGatewayNativeProbe`, one constant and one export
- Create: `packages/core/test/unit/gateway/gateway-node-probe.test.mjs`

- [x] **Step 1: The failing test.** It imports `gatewayNodeProbeScriptForTest` from `@llmr/core/gateway/core-runtime/supervisor.ts` and has three tests.
  - `the gateway Node probe refuses a Node below 24 before it loads the module`: run the script with `vm.runInNewContext` and a fake `process` whose `versions.node` is `"22.23.5"`, then `"23.11.0"`, whose `argv` is `["node", "module-path"]`, and whose `exit` records its code and throws; and a `require` that records its argument. Expected for each: `exit` was called with 1 and `require` was not called.
  - `the gateway Node probe loads the module on Node 24 and later`: the same with `"24.0.0"` and `"26.13.1"`. Expected: `require` was called with `"module-path"` and `exit` was not called.
  - `the gateway Node probe's floor is the engines floor, and the test's own Node passes it`: the root `package.json`'s `engines.node` is `>=24` and the script contains `< 24`; and `spawnSync(process.execPath, ["-e", script, modulePath])` exits 0, with `modulePath` resolved for `better-sqlite3` from `packages/core/package.json` through `createRequire`.
- [x] **Step 2: Run it.** `node build/test.mjs core`. Expected: the build fails with `No matching export in "packages/core/src/gateway/core-runtime/supervisor.ts" for import "gatewayNodeProbeScriptForTest"`, so no test file is rebuilt, and a `node --test` run now would run whatever `.test-dist` held before. That build error is this step's failure. Run the test only after Step 3 (the audit's run).
- [x] **Step 3: The probe.** Add beside the function:

```ts
const minimumGatewayNodeMajor = 24;
const gatewayNodeProbeScript = `if (Number(process.versions.node.split(".")[0]) < ${minimumGatewayNodeMajor}) process.exit(1); require(process.argv[1]);`;

export function gatewayNodeProbeScriptForTest(): string {
  return gatewayNodeProbeScript;
}
```

  In `canLoadGatewayNativeProbe`, the `"require(process.argv[1])"` argument becomes `gatewayNodeProbeScript`. Nothing else in the function changes: the 3 second timeout, the environment, and `status === 0` as the answer.
- [x] **Step 4: Run** the new file, then the gate with `LLMR_TEST_GATEWAY_ENTRY` set, since every wire test starts a gateway child through this probe. Expected: PASS. Read the Electron e2e job in CI by hand: it runs the probe with Electron as Node.
- [x] **Step 5: Commit.** `fix(gateway): skip a Node below 24 when choosing the gateway child's runtime`

Stated, not fixed: an `LLMR_NODE_BIN` that names a Node below 24 is now passed over with no message, as one that cannot load better-sqlite3 already is. Not in this task: a startup error in the CLI for a Node below 24, the research's second option. A ceiling: Task 12 covers Node 26.

### Task 28: Bring the register and this plan in line with the second round. Docs only, straight to `main`

Written to be done now, before Tasks 18 to 27 are built. When one of those merges, its row moves to "Closed since found" in the same way and its count drops by one. That is not part of the counts below.

- [x] **Step 1: Fourteen rows leave their tables in `2026-11-27-open-findings.md`.** Each gets a bullet under "Closed since found" with the evidence given here.
  - **F-PRICE-11, F-PRICE-28, F-LOGS-5, F-LABEL-4.** PR 180 (`0500d2f3`), Tasks 4, 2, 7 and 6 of the finish-and-release plan, in `v9.1.0` (`git tag --contains 0500d2f3`, the lead's run). The copy from Logs carries `resolved_model` into `price_model`, a tier's 0 is dropped, the pending line compares with the page's own retention, and both stores add columns under an immediate transaction (the research's read at `70fefd51`). "The owner's answers" already says so and the rows stayed. Reword that bullet's "The last five are listed below as `remediation`": four are closed, and F-LABEL-5 stays, since Task 8's commit was dropped.
  - **F-DOCS-3.** PR 174 (`1768107e`), in `v9.1.0`. The gateway guide now says usage events keep the id and e-mail 90 days whether or not request logs are on (the research's read of `guides/claude-apps-gateway.md`, line 32).
  - **F-TEST-35 and F-TEST-38.** PR 195 (`89d4135c`), Tasks 14 and 13 above. Each cause stays inferred.
  - **F-TEST-42.** PR 179 (`f54c83a4`). The row says the failure came after PR 179. It did not: `git merge-base --is-ancestor f54c83a4 d2c2cacf` exits 1 (the lead's run), so the failing commit predates the merge, and the bound it failed on is the one PR 179 removed.
  - **F-TEST-43.** PR 180. `94dadde2` does not contain `0500d2f3` (the lead's run), and the research reproduced the failure with the old condition and a 300 ms delay, and saw it pass with `main`'s condition. This is the fault of Task 6 above, found a second time.
  - **F-PRICE-34.** Answered by the owner on 2026-11-27 and merged as PR 181 (`26bd76c6`).
  - **F-RESTORE-2.** Answered by the owner on 2026-11-27, Group A. The docs sentence is on `main` as `fca8e250`.
  - **F-RESTORE-3.** Overtaken: Task 11 Step 1 wrote "the installed version only" into the restore plan. That records the default, not a word from him. Whether to run restore Task 9 is scheduling.
  - **F-TEST-4.** Overtaken: it is VM-24 of the 9.1.0 checklist.
  - **F-DOCS-1.** Overtaken, and not a decision: the checklist carries the open steps as VM-24, VM-37 and OFF-3 to OFF-7, and he answers in its Results table.
- [x] **Step 2: Six new rows**, with the next free ids.
  - **F-LOGS-17**, `remediation`, since 9.0.0 `unknown`, evidence "run, the research's, 4 of 4". In the single layout a stop within a moment of a request's answer loses that request's Logs row and usage event. Three requests, then `service.stop()` at once: 0 of 3 rows after the stop and 1 of 3 after a restart, with one bundle left incomplete and sent to the dead-letter folder at the 60 second grace. A stop tens of milliseconds later lost nothing in 6 of 6 runs. `stopGateway` kills the child with SIGTERM before it stops the synchronizer, and nothing in `packages/core/src/gateway` or the gateway bundle handles the signal (read). Not run: the compatibility layout, Windows, a slow disk, and whether a config save restarts the child. Recommendation: needs a design, the child finishing its open trace writes on SIGTERM or the stop waiting for the spool. Source: research of 2026-11-28, `test-failures.md`.
  - **F-TEST-45**, `test`, `old`, evidence "run, `gh api`". No bot raised a security fix: Dependabot security updates are off and `renovate.json` turned `vulnerabilityAlerts` off. Recommendation: Task 23.
  - **F-PRICE-38**, `remediation`, `new`, run by PR 180's build. A virtual model profile's row copied from Logs stays unpriced, because the copy prices by `resolved_model`, which holds the profile's name. Recommendation: the sweep tries `model` when `price_model` gives no price.
  - **F-PRICE-39**, `remediation`, `new`, run over `models.json`, not the live catalogs. A base entry's cache price of 0 replaces nothing a tier can restore: the ten tiers F-PRICE-28 named sit on base entries that also list 0. Recommendation: decide whether a base entry's 0 reads as absent.
  - **F-PRICE-40**, `limit`, `new`, run. A Logs row written with tiers and then traced by 9.0.0 code is priced at its base price. Recommendation: one line in the release notes if downgrades are supported.
  - **F-PRICE-41**, `remediation`, `new`, run. A NULL `resolved_model` fails the whole copy from Logs with a NOT NULL error. Only a hand-built database has one. Recommendation: `COALESCE(logs.resolved_model, '')`, at `usage/store.ts` line 657.
  - The fifth item the research lists from PR 180, an identity value that starts with a comma, gets no row. It was a fault of Task 8's first-value rule, and that commit was dropped: `gateway/http/io.ts` is unchanged since PR 174 and reads the joined header whole (the lead's read and `git log`). Say so in the bullet under "The owner's answers", and point each of the other four bullets there at its new id.
- [x] **Step 3: Rows that gain a cause or a wider reach.**
  - F-TEST-34: confirmed by reproduction with a 200 ms delay on each fsync. Task 18. F-TEST-41: likely, a Windows byte-range lock on a `-shm` file, not reproduced. Task 19. F-TEST-44: the text reproduced with a 1,100 ms start delay for the stdin test, and with 2,100 ms for all three tests (the audit's run), the slow start on the runner inferred. Task 20. F-TEST-27: run, bash 3.2 under `-e` goes on past a false `(( ... ))`. Task 21. F-TEST-40: Task 22, with the research's local run on 26.13.1.
  - F-CODEX-6 is wider since PR 186: its two new refusals, a headerless provider and one written inline at the root, are two more ways to a refused first apply (the research's read).
  - F-RESTORE-6: add the side finding, read and unverified. `resolveZcodeConfigFile` in `agents/zcode/profile-config.ts` takes only `codexHome` and `configFile` and has no branch on scope, so a generated-scope ZCode profile with no `configFile` resolves to `~/.zcode` itself. Whether the UI always sets `configFile` for that scope was not checked.
  - F-LABEL-8 is wider since PR 184: a key's name now names rows in both layouts. F-PRICE-10 is narrower since PR 180: the copied row is no longer marked `unpriced` for good, and the back-fill still starts no sweep. F-RESTORE-14 and F-RESTORE-35: the UI cannot produce either state, so each needs a hand-edited config (the research's read).
- [x] **Step 4: Corrections.**
  - F-GATEWAY-22's text: the catch it names almost never runs. The path is the tagged default config, as Task 26's first paragraph says. Point the row at Task 26 and its rule, the owner's choice of 2026-11-28: a failed load keeps the proxy settings this process last loaded, and an outside request, from any of the 12 callers that can send one, fails only in a process that never loaded the config. Add the two limits Task 26 states: a default-mode user in such a process now gets a failed request where today's route was right, and no caller retries.
  - F-GATEWAY-21's text: since PR 195 the variable acts by itself when inherited. Point it at Task 25. F-GATEWAY-23: point it at Task 27, and say what Task 27 leaves. F-LABEL-11: point it at Task 24, and say `x-client-name` is left as a decision.
  - F-TEST-20's count. The row says 10 test files and the research says 5. Neither was reproduced. `GatewayService` is not exported: one is built when the module is imported, at `gateway-service.ts` line 1073, and 22 test files import that module or the `gateway/service` facade by name (the lead's `grep -rlE "gateway/application/gateway-service|gateway/service(\.ts)?[\"']" packages/*/test | wc -l`). Write the row from that, and say that a file that reaches the module through another import is not counted.
  - F-TEST-5, the decide row: the security fixes it left open are F-TEST-45 and Task 23, and what is left for him is SHA pinning and squash-only merges.
  - Duplicates. Note each in both rows and merge none: F-PRICE-18, 20, 10 and 19 share one root, that the catalog load and the sweep run only from a request. F-PRICE-12 and F-PRICE-33. F-PRICE-14 and F-PRICE-23. F-LABEL-3 and F-LABEL-9. F-LABEL-12 and F-LABEL-14. F-LABEL-5 and the dropped Task 8 bullet. F-GATEWAY-3 and F-UI-6. F-CODEX-6 and F-CODEX-9. F-RESTORE-22 and the raw-list half of F-RESTORE-31. F-RESTORE-8 and F-RESTORE-34. F-RESTORE-16 and F-RESTORE-17. F-RESTORE-23 and F-RESTORE-24.
- [x] **Step 5: The counts table**, after Steps 1 and 2. Fourteen rows out and six in takes 185 to 177.

| Area | before release | decide | limit | test | remediation | Total |
|---|---|---|---|---|---|---|
| PRICE | 0 | 6 | 4 | 0 | 24 | 34 |
| LOGS | 0 | 2 | 5 | 0 | 9 | 16 |
| LABEL | 0 | 1 | 6 | 0 | 6 | 13 |
| RESTORE | 0 | 3 | 3 | 0 | 29 | 35 |
| CODEX | 0 | 0 | 1 | 0 | 8 | 9 |
| GATEWAY | 0 | 2 | 14 | 0 | 8 | 24 |
| UI | 0 | 0 | 0 | 0 | 5 | 5 |
| WIN | 0 | 0 | 0 | 0 | 2 | 2 |
| TEST | 0 | 3 | 0 | 35 | 0 | 38 |
| DOCS | 0 | 0 | 0 | 0 | 1 | 1 |
| Total | 0 | 17 | 33 | 35 | 92 | 177 |

  Recount before writing it, with this command, which gave the table's 185 at `70fefd51` (the lead's run). A row of the Decide table counts as `decide`, and any other row by its last cell:

```sh
awk -F'|' '/^## /{sec=$0} /^\| F-[A-Z]+-[0-9]+ /{id=$2; gsub(/ /,"",id); split(id,a,"-"); if (sec=="## Decide") d="decide"; else {d=$(NF-1); gsub(/ /,"",d)} c[a[2]" "d]++; t[d]++; n++} END{for(k in c) print k, c[k]; for(k in t) print k, t[k]; print "total", n}' docs/superpowers/plans/completed/2026-11-27-open-findings.md | sort
```

  If the command and this table disagree, the command is right: find the row that differs and say which.
- [x] **Step 6: This plan.** Under "Not in this plan", "The 91 `remediation` and 31 `test` rows of the register" becomes "The 92 `remediation` and 35 `test` rows", from Step 5's table. In "What each task waits on", Task 9's row says no bot raises a security fix: add that Task 23 is the fix.
- [x] **Step 7:** Commit each file as its own docs commit.

Not checked by the lead: the four PR 180 fixes and F-DOCS-3 in the code beyond `usage/store.ts` lines 623 and 657. They rest on the research's read.

---

## When the VM pass has run

The checklist is [`../research/2026-12-06-vm-pass-10.0.0-checklist.md`](../../research/2026-12-06-vm-pass-10.0.0-checklist.md). The owner runs it on new installs, Claude Code first.

*Since 2026-11-29: the pass has not been run. This plan moved to `completed/` that day and takes no new task. The four boxes below are copied into PR B3 of the program plan and are tracked there.*

- [ ] Fill its Results table from what he reports, and commit it.
- [ ] A step he could not follow as written is a fault of the checklist. Fix the step and say so. It is not a product finding.
- [ ] Each line marked failed becomes a task here, written the way Tasks 1 to 4 are: the failing test first, checked against the code on another model before the task is committed.
- [ ] Checks not run are listed under "Not in this plan" with the reason: the upgrade from 9.0.0 (VM-3, VM-4), ZCode (VM-12), and any check that needs an agent other than Claude Code that he leaves for later.

## Not in this plan

Each waits for the owner, for the VM pass, or for a design nobody has made.

- **Deferred by the owner on 2026-11-27, ZCode.** Two System default ZCode profiles leave the profile key on disk (the research run). The current ZCode app may ignore every file LLM Router writes (read in its public source). A user's ZCode cache that names LLM Router's id refuses the switch-off. And F-RESTORE-1: the rule round one proposed should not be built as specified, since it makes a failed switch-off stick in 186 of 4,000 generated scenarios. *Since 2026-11-29: the first three are register rows F-RESTORE-47, F-RESTORE-48 and F-RESTORE-49, deferred as here.*
- **Deferred against round two's advice.** Round two said to fix the provider-name strip in the price lookup in Task 1's PR, and sketched two ways: try the model id as sent before the stripped form, or strip only when the provider's own model list holds the stripped name. It is left out here because neither way was built, no unit test pins the fault, only a script over the live catalogs shows it, and it changes the lookup for paid models too. It needs a prototype and a failing test of its own first. Until then 23 of the 96 offers Task 1 aims at stay wrong for a provider left at its preset name. *Since 2026-11-29: it is register row F-PRICE-59.*
- **Open, no design.** The fork change for a single-layout refusal's reason (F-LOGS-1). The identity header rule (F-LABEL-5): the gateway replaces a client's copy, so a repeated header never arrives through it, and the rule waits for a case that needs it.
- **Open, a decision.** Pricing Task 8 itself, once its text is corrected. Squash-only merges and SHA pinning for actions, the two RS-5 settings left beside Task 9. *Since: Pricing Task 8 is merged as PR 213 (`0e00c698`), and both settings read as applied on 2026-11-29 (`sha_pinning_required` is `true`, squash only).* The 92 `remediation` and 35 `test` rows of the register, which nobody has sorted into tasks: the owner says which matter after the VM pass.
- **Stays as it is, by both rounds.** F-PRICE-4, 5, 6, 8 and 9. F-LOGS-2, F-LABEL-2. F-RESTORE-2, 4 and 5. F-TEST-2. F-GATEWAY-2, apart from the four text lines of Task 11.

## Self-review

- **Coverage.** Every row round two recommends a change for has a task or a line under "Not in this plan" with its reason: F-PRICE-3 and 36 (1), F-CODEX-1 (2), F-UI-1 (3), F-LABEL-1 (4), F-TEST-13 (5), F-TEST-1 (7), F-TEST-3 (8), F-TEST-5 (9, and the rulesets already applied), F-GATEWAY-1 (10), F-RESTORE-3, F-GATEWAY-2 and F-PRICE-7 (11).
- **Names.** `ownEntry`, `zeroKeys`, `"listed-free"` and `headerlessCodexProviderTable` are each defined in one task and used only there.
- **What rests on a run and what does not.** Tasks 1 to 5 and 7 were built twice by two runs on another model: once as prototypes, and once from this plan's text alone. Every test here was run by the second. Written after it and not built again: the wording its corrections changed, which is Step 6 and 7b of Task 1, Step 4's "every agent" of Task 2, the two descriptions of Task 3 and Step 1 of Task 4. Written by the later review and built by nobody: where Task 2 Step 4 makes its check, and Task 1 Step 7c.
- **Not checked.** A real Codex loading or refusing any form of Task 2: the audit checked only that each file parses as TOML. Any task in a window. Any Windows run. Either setting of Tasks 8 and 9 in effect. Review Focus 1's count of 23 on today's catalogs.
