# Post-Research Program Implementation Plan

> **Archived on 2026-12-02 UTC.** Every code PR of this plan is merged. Its open parts are carried in [`../2026-12-01-remaining-work-program.md`](../2026-12-01-remaining-work-program.md): PR B2 and PR B3 as Stage 0's retarget and Stage 1, and the Electron 46 and Renovate lists under "Watch". An unchecked box below is not open work.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Status, 2026-12-01 UTC: what waits on the owner, and whether it is a question.** The table "Where each item that waits on the owner stands" at the top of [`2026-11-27-open-findings.md`](2026-11-27-open-findings.md) is the record, and it overrules any "open" or "needs his word" below. In short: PR D3 is merged as PR 237 (`b30254b3`, 2026-12-01 UTC), so LLM Router installs gateway `llmr.5`; GATE C-3 is parked on his word that there is no usage to count; and phase 3 of the Apps gateway spec waits on a go-ahead to write its plan. Of this plan, what is left is the VM checklist's retarget (PR B2) and the VM pass (PR B3).
>
> **Status, 2026-11-29, what is left.** Read that day at `main` `1b4d62e6`. "Not built" in the line below is stale: the notes under it record each merge. Merged or done: Phase A, PRs C1, C2, C3, D1, D4, D5, D6, E1, E2 and F1 to F7, the docs tasks, and PR D2's branch `refusal-reason`, on the fork's remote at `6a35311`. Left, each with its gate: the release of 9.2.0 (PR B1, GATE B-1, open); the VM checklist's retarget to 9.2.0 (PR B2); the VM pass and what follows it (PR B3); gateway phase 1 (PR B4, GATE B-2, open); the fork's merge, release commit and tag (Task D2.2 Steps 8 and 9, GATEs D-4 and D-5, open); the move to `llmr.5` (PR D3); the count GATE C-3's answer asks for, which nobody has run; the owner's own edit of Task G2.1; and Task G2.4, the Codex token command prototype, added today. Five plans this file names moved to `./` today on the owner's word: the harness, restore, finish and remediation plans and the delivery index. Their leftovers are the items above, and the links below follow them. *Since, 2026-11-30 UTC (the evening of 2026-11-29 EST): the Intel Mac plan task of GATE G-4's answer is built and merged, PR 220 (`68a7b50d`), and its plan is [`2026-11-29-intel-mac-test-faults.md`](2026-11-29-intel-mac-test-faults.md). PR 218 (`a01fb26f`), "fix(gateway): anchor two text patterns and trim a response end with trimEnd", merged the same evening. Neither is a PR of this plan, and nothing in the list of what is left changes.* *PR 219 (`5f0f18fb`), "fix(profiles): keep the user's Codex profile settings in the profile file at every switch-off", merged the same evening at 01:59 UTC. It builds [`2026-11-29-codex-side-file-settings.md`](2026-11-29-codex-side-file-settings.md) with a later-cycle rule the owner chose that evening, and closes F-RESTORE-39, F-CODEX-11 and F-CODEX-14. It is not a PR of this plan either. It adds one thing to what is left: his look at its message and its docs passage, VM-67 and VM-68 of the VM checklist, which the retarget of PR B2 keeps.* *Later that evening, at 02:25 UTC, GATEs D-4 and D-5 were done on his word: the fork's `llmr` is at `bcee27a` and `v1.0.22-llmr.5` is released (Task D2.2 Steps 8 and 9). That takes the fork's merge, release commit and tag off the list of what is left. The move to `llmr.5` (PR D3) stays on it.* *9.2.0 is released, 2026-11-30 at 03:14 UTC, on his word that evening (GATE B-1): commit `028bb7bd`, tag `v9.2.0`, Release run 46344804638 with 14 assets, Docker run 46345774827 with `9.2.0`, `9.2` and `latest` on one digest (run). It ships PRs 182 to 187 and 189 to 220. The release carries GitHub's generated notes: the hand-written sections are drafted and wait for his read before they go on (Task B1.2 Step 8). Put on at 03:20 UTC on his word, "Put notes on": the two sections sit above the generated list. The first cut attempt failed in the architecture tests when the lint probe's planted file was gone before it was read, changed nothing, and passed on the rerun; the cause is not known. Left now: the VM checklist's retarget (PR B2), the VM pass (PR B3), phase 1 (PR B4, GATE B-2), PR D3, the C-3 count, and his read of Task G2.1's entries.* *Since, 2026-11-30 UTC: phase 1 is built and merged, PR 221 (`f4556832`), which takes PR B4 off that list. Apps gateway phase 2 has a plan, [`2026-11-30-apps-gateway-phase-2.md`](2026-11-30-apps-gateway-phase-2.md), written and audited the same day on his word ("then use writing-plans for the phase 2 plan"). It is not a PR of this plan, and it is not built: building it needs his word.* *Since, 2026-11-30: phase 2 is built as PR 227, on his word that day to build it with subagents ("Build phase 2", "Subagents"). It is fourteen commits on `feat/apps-gateway-spend`, head `98c07558`, with the plan's proof run on the harness, and it was merged that day as `d68006e8` on his word, after a review of the PR and one fix round took it to nineteen commits. It is not released. The plan's "Build" section has the rulings, the departures and the proof, and the register has the twenty-four rows it left, four of them questions for him. It is not a PR of this plan, and nothing in the list of what is left changes.* *Since, 2026-11-30, later: PR 233 (`6d90e59f`) moved the Apps gateway harness to Postgres 18, not a PR of this plan. The owner then asked for the open items to be researched, and the evidence is [`../../research/completed/2026-11-30-open-items-research.md`](../../research/completed/2026-11-30-open-items-research.md). From it: F-GATEWAY-58 is answered yes and waits for a small PR; Task G2.1's check is done; GATE C-3's count waits for his word to open his databases; the 60 TEST rows are read against today's code and grouped into twelve proposed PRs, none approved; F-TEST-99, F-TEST-94 and F-TEST-96 have a cause; and code scanning's 48 alerts are each judged. Left now: PR D3, the VM checklist's retarget (PR B2), the VM pass (PR B3), the C-3 count, and his answers on what that research proposes.* *Since, 2026-11-30 at 23:43 UTC: 9.3.0 is released on his word, commit `6dbfc709`, with PRs 221 to 234. PR 234 is not a PR of this plan. PR D3 was not in it: 9.3.0 still pins gateway `llmr.4`. The VM checklist's retarget (PR B2) now aims at 9.3.0.* *Since, 2026-12-01 at 02:54 UTC: 9.3.1 is released on his word, commit `5ba3433a`, with PR 235 alone, which is not a PR of this plan. It still pins gateway `llmr.4`. The VM checklist's retarget (PR B2) now aims at 9.3.1, and the checklist needs lines for what 9.3.1 refuses: a local login at another address, and a provider link that names a local login.*
>
> **Status, 2026-11-28: written, reconciled and audited by building, not built.** Five drafters on another model each wrote one group of phases from the code at `main` (`7bdb261c`), with the research as leads, and said task by task what they ran and what they only read. The lead wrote the header from their summaries. An audit then read the whole file against the code, rewrote the landing order, the graph and the table of shared files from the PRs' own file lists, asked each repeated question once in Phase G, and built from this text the tasks no drafter had built and one task of each PR a drafter had built: 3 Blockers, 17 Corrections, 5 design findings and 9 gaps, all applied below. Every branch it built passed the gate, apart from one test that its own copy of remediation Task 23's files carried in. Its note is under "Audit" below. Nothing here is approved to build: each PR waits on the owner's word at its GATE, and every GATE is in the table at the top of Phase G.

> **The owner's answers, 2026-11-28.** GATE A-1: yes, build A1 and A2. GATE G-0: yes for both, so PRs E1 and D1 land before 9.2.0, B1 waits on them, and VM-60 joins the pass. GATEs G-1, G-2 and G-3: as recommended, recorded in the register and the remediation plan the same day. Every other gate is open. A merge still needs his word, once per PR.
>
> **Merged, 2026-11-28, each on his word after a review round:** A3 (Task 28, on `main`), E1 as PR 196 (`067e8092`), A1 as PR 198 (`e3ddc8c4`), A2 as PR 197 (`928277ff`). Task 26's message was changed on his word: it points at the log line and carries no load error, so Task A1.2's third line and VM-57 expect the new text. D1 as PR 199 (`16eda64b`), after a review round that also fixed a stop held by an open WebSocket. Every PR the release waits on is merged: what is left before 9.2.0 is GATE B-1.
>
> **Merged after that, 2026-11-28, on his word of that evening to build what remains before the release:** F2 as PR 200 (`b9c9c68b`), D5 as PR 201 (`ef137610`) without Task D5.1, which is GATE D-1, and D4 as PR 202 (`64017642`). Each had a review round, recorded in a comment on its PR and under "Closed since found" in the register. C2 as PR 203 (`0095f17e`), after a review round that has a read retry a refused page of prices. Its no-config test inserts its row by SQL since that round, so Task C2.1 Step 2's stated failure, an empty status list, holds again. C1 as PR 204 (`bc7e6e26`), on his word to merge it, with nothing looked at in a window. F1 as PR 205 (`459a63e8`), where Task F1.5 Step 2's "are unchanged" was wrong: the two tests that set `APPDATA` no longer save it, since `stubWindows` now owns it. F3 as PR 206 (`eef9785b`), which also counts a job cancelled at its timeout as a failed first attempt. F7 as PR 207 (`89b8fb0a`). D6 as PR 208 (`787d7277`), whose test holds each flush until all are open, since the plan's one-tick stub was flaky against the plan's own change. F5 as PR 209 (`1354f0c0`). E2 as PR 210 (`f1fc9877`), with one decision of his against Task E2.2's text: a Claude Code profile opened as the Claude desktop app still opens after a failed apply, and Codex, Workbuddy and ZCode keep the refusal. Not built: C3 (GATE C-1), D2 and D3 (GATEs D-2 to D-5).
>
> **Built 2026-11-28, late evening.** F4 was built as PR 211. Task F4.1's log assertion could not fail as written, since `pm2-runtime` keeps the server's stderr out of `docker logs`: the PR reads pm2's log files too, and the save does not fail when the child dies, so the mutant is caught by the `startGateway` state (register row F-TEST-60). F6 was built as PR 212, looked at in a browser. Both merged that night on his word after a review round, PR 211 as `69ba96bf` and PR 212 as `f5f3abf0`. PR 211's round changed two assertion messages and has the environment checks read one process. The docs tasks are on `main`: G1.4, F8, G2.2 and E3, whose sentence ends "or delete that file", since no code was found that removes a profile's folder with the profile. Task G2.1 is his own edit and is still owed.
>
> **The owner's answers to the gates still open, 2026-11-28, after a research round.** The evidence, what this plan's text had wrong and each option are in [`../../research/completed/2026-11-28-gate-research.md`](../../research/completed/2026-11-28-gate-research.md), and the register has the same answers. His word to the list was "Accept all". C-1: yes, build C3, and a $0 row that ran fast keeps no tilde, so in Task C3 the zero is checked before the tier. C3's line numbers are stale: the note lists the current ones. C-2: as listed, no code. C-3: run a count first, on a machine with real traffic, with the note's stricter query, since this plan's query can overcount. C-4: leave as built and add one docs line, not "refuse in the form", since the form already warns. F-PRICE-42: one mark for the $0 case, and a row unpriced because no catalog listed its model is retried after a catalog reload, as its own task. D-1: keep. D-2: yes, start `refusal-reason`, local only. D-3 to D-5 still need his word each. G-3 was already answered, in the first note above. E-1: one docs sentence, now in `profiles.md`. E-2 is not a question: he deferred it on 2026-11-27. E-3: fix it, so a config file the user deleted stays deleted, Codex included. E-4: filter inside `createRouteModelOptions` and warn on a typed rule target, not one filter in `routing.tsx`. The tasks for F-PRICE-42's wider case, E-3 and E-4 are drafted separately and are not in this file yet. F-1: keep both. G-5: both on, and both applied that day and read back, with the manual Docs run `46222717740` passed and the next Tests run not yet read. Still open: B-1, B-2, D-3 to D-5 and G-4. Not decided, and in the register as rows for his later review: F-LOGS-22 as a third commit of `llmr.5`, F-LOGS-24, F-PRICE-44, F-GATEWAY-30, F-TEST-61 to F-TEST-63 and F-DOCS-4. *Since: "D-3 to D-5 still need his word each" and the open G-4 are stale. GATE D-3 is answered and done and GATE G-4 is answered and carried out, both on 2026-11-29 (the two notes below). D-4 and D-5 are still open.*
>
> **D2 built, 2026-11-28, night, local only.** The fork branch `refusal-reason` holds two commits on `d35913c` (`ffdcc53`, `5a98b6b`): 1022 tests pass, up from 1018, and typecheck is clean (run again by the lead). Nothing is pushed: GATE D-3 is open. Task D2.2's text tested the wrong hook: LLM Router's `profile_model_not_allowed` refusal comes from its `beforeRouting` request transform, not from `beforeAuth`, so the builder added a second test for that sender, which fails with the fix removed. Found and not built: on the WebSocket path the same refusal ends in a close frame, which has no place for a code, and `ws` rejects a close reason over 123 bytes, which most model names would exceed (read in `ws`'s source, not run); and the plugin route failure at `routes.ts` about 387 carries no code. Both are in register row F-LOGS-24. The two commits carry an Opus co-author line.
>
> **C3 merged, 2026-11-28, night.** PR 213 (`0e00c698`), on his word after a review round, which is in the register under "Closed since found". The three fixes he approved that had no task are in [`2026-11-28-gate-followups.md`](2026-11-28-gate-followups.md): GF1 is open as PR 214 and its rule is being reconsidered after its review, GF2 and GF3 are not built.
>
> **The follow-ups, 2026-11-29.** GF2 merged as PR 216 (`2db9ab9f`) on his word after a review round. GF3 is open as PR 215, green, with no review round yet. GF1 is open as PR 214: its review showed the first rule leaves a file absent that `main` restores, three prototypes were measured, and he chose the positive "given back" mark, which the follow-ups plan's GF1 section now describes and which is not built.
>
> **GATE D-3 and GATE G-4 answered, 2026-11-29, afternoon.** His word to a list of six recommendations was "Accept all", and the register has all six. D-3: push `refusal-reason`, after F-GATEWAY-32's one-line fix and F-LOGS-22's context-limit translation are on the branch, the translation after a second-model review before it is committed. At 17:26 UTC the branch was at `2169ffa`, with the fix and without the translation, and not on origin (run). D-4 and D-5 still need his word each. G-4: `🧪 Unit (Windows)` is a required check now, with the exit rule in Task G1.5, and the three Intel Mac causes get a plan task, not written yet. The ruleset lists the fifth check since 17:25 UTC (run, `gh api`).
>
> **GATE D-3 done, 2026-11-29 at 17:38 UTC.** `refusal-reason` is on origin at `6a35311`, four commits on `d35913c`: `ffdcc53`, `5a98b6b`, `2169ffa` (F-GATEWAY-32's fix) and `6a35311` (F-LOGS-22's translation), read at 17:48 UTC with `git log` and `git ls-remote origin`. The push started no workflow (run, `gh run list` on the fork: the newest run is of 2026-11-23). On the pushed head the fork's suite is 1036 passed and 7 skipped and typecheck is clean (the lead's run, not run again for this note). D-4 and D-5 are not done and still need his word each. G-4's ruleset change is done and read back through `rules/branches/main`, and the second half of Task G1.5 Step 3 is not checked: no PR is open.

**Goal:** Capture every finding and recommendation of the research of 2026-11-28 as work an owner can run box by box: what lands before the release, the release and the VM pass, and what follows them.

**Architecture:** Seven phases, each a set of pull requests with its own evidence. Phase A lands the second batch that is already planned and audited in the remediation plan. Phase B is the release and the VM checklist. Phases C to F are code, grouped by what a user sees: cost, Logs, agent configs, and the tests and dependencies under them. Phase G holds every decision that is the owner's, each asked once. No phase repeats another plan's text: it names the task and the file.

**Tech Stack:** TypeScript on Node 24, React 19, `node:test` with `node:assert/strict`, better-sqlite3, undici 8, Electron 45, npm workspaces, GitHub Actions, Renovate. The gateway fork is `jrmatherly/llmr-gateway`.

**Spec:** This plan argues from these, and an executor reads the first three.
- The seven research reports and the two audits under `private/research/2026-11-28-register-review/` (git-ignored, on the owner's Mac): `triage-price-logs-label-ui.md`, `restore.md`, `codex-gateway-win-docs.md`, `test.md`, `test-failures.md`, `gateway-and-renovate.md`, `decide-rows.md`, `audit-batch-2.md`, and this plan's own audit, `audit-program.md`. They are leads. Where a report and this plan disagree, the plan was checked against the code later and is right.
- [`2026-11-27-open-findings.md`](2026-11-27-open-findings.md), the register. Every `F-...` id is a row of it, or becomes one in remediation Task 28.
- [`2026-11-27-remediation.md`](2026-11-27-remediation.md), Tasks 18 to 28, which are Phase A. Its "Global Constraints" bind this plan.
- [`2026-11-25-delivery-order.md`](2026-11-25-delivery-order.md), decisions 1 to 9, which bind this plan.
- [`2026-11-25-apps-gateway-phase-1.md`](2026-11-25-apps-gateway-phase-1.md), which Phase B makes ready and does not rewrite.

## Global Constraints

The remediation plan's Global Constraints hold here word for word. The ones a builder trips over most, and four this plan adds:

- npm only. `npm ci` in a fresh worktree before anything else.
- Never run `npm run test:e2e`, Playwright, Electron or the desktop app on the owner's Mac. CI runs them. Never run `npm run build:assets` or `npm run models:build` on a branch.
- Never start `claude`, `codex`, `llmr` or any agent CLI. A test that reaches a launcher removes the launcher first. One drafter's early test started LLM Router's Codex launcher in a temp home on 2026-11-28: the tasks here are written so a build from the text cannot.
- Nothing is read or written under the real home. Anything that loads the app config runs with `HOME` and `LLMR_INTERNAL_HOME_DIR` both set to a temp directory. A check that needs a real app, a real login or an agent CLI is a check for the owner's VM pass, never a step on his Mac.
- One test file: `node build/test.mjs <pkg> && node --test .test-dist/<pkg>/test/<unit|integration|component>/<path>.test.js`. No `--scope`. Gateway tests need `LLMR_TEST_GATEWAY_ENTRY="$PWD/node_modules/@the-next-ai/ai-gateway/bin/next-ai-gateway.js"`.
- The gate before a PR: `npm run typecheck`, `rtk bypass npm run lint`, `npm run test:architecture`, the core suite with the gateway entry set, and `npm run test:ui` for a branch that changes the UI.
- A task builds what its text says and nothing else (decision 9). Anything else found goes into the register with its evidence.
- One commit per task. One branch and one squash-merged PR for tasks that share files or build on each other (decision 3).
- Merging needs the owner's word, once per PR. A push or a tag on `jrmatherly/llmr-gateway` needs his word each time (decisions 4 and 5).
- Read every CI job by hand before calling a PR green, the Intel Mac job included, which is a required check since 2026-11-28. Merge with `gh pr merge <n> --squash --match-head-commit <full 40-character sha>`.
- A PR whose text was not built by a drafter or the audit says so in its section. Its builder treats the first failing-test step as the check of the text, and stops and reports if it does not fail for the stated reason.
- A PR that changes what a user sees or clicks waits for the owner's look before its merge. Those are marked **review-gated**.
- Style: double quotes, semicolons, two-space indent, no comments except a non-obvious why.

## Review Focus

Five conditions the tasks' own tests do not exercise and a user is most likely to meet. Each has a check in the task or the VM step that owns it.

1. **A stop on Windows.** PR D1's drain was run on macOS only. A user who quits the app on Windows expects the last request's Logs row and cost to survive, as on a Mac. Owner: PR D1's Windows CI job, read by hand, and OFF-10 of the VM pass, VM-58's Windows twin.
2. **The packaged app.** Every prototype ran from a source checkout. In the packaged app the bootstrap and the fetch preload resolve inside `app.asar`. A user of the installed app expects the same behaviour. Owner: VM-5 for remediation Task 12's preload, and VM-60 for D1 when GATE G-0 puts D1 in 9.2.0.
3. **A fresh process with a config that cannot load.** Remediation Task 26 fails that process's first outside request. A user who starts the CLI while the config store is locked expects an error that names the config, and a retry that works. Owner: Task 26's first test, and VM-57.
4. **A login typed toward a host the user did not save.** PR E1 stops an import draft's login leaving for a typed address. A user who edits an address expects no credential to move until they save. Owner: PR E1's test, which pins the rule that both the buttons and the automatic probe ask, and E1's live box, the only check of the automatic probe's wiring, since no UI test runs `App.tsx`'s effects (the audit removed that guard and no test failed).
5. **A proxy in a container.** PR F4's smoke step was written and not run, since no drafter could run Docker. A user behind a corporate proxy in Docker expects the gateway to start. Owner: PR F4's first CI run, read by hand.

## Landing order

The order is by harm to a user for the size of the change. A PR marked "trunk" branches from `main` and waits on nothing in this plan. Rewritten by the audit from each PR's own "Depends on" box and file list. Review-gated PRs, which wait for the owner's look before their merge: C1, C3, E1, E2.

**Before the release.** The owner's word of 2026-11-28 is that confirmed findings are fixed before a release. GATE G-0 asks whether E1 and D1 join it. The recommendation is yes for both.

| Order | PR | What | Waits on |
|---|---|---|---|
| 1 | A1 | Remediation Tasks 18 to 23: four test bounds, the publish check, the Node 26 job, Renovate | trunk, GATE A-1 |
| 1 | A2 | Remediation Tasks 24 to 27: certificate header mask, the unused timeout variable, the config-failure proxy rule, the Node 24 floor | trunk, GATE A-1 |
| 1 | A3 | Remediation Task 28: the register goes from 185 rows to 177 | trunk: Task 28 is written to land before Tasks 18 to 27 |
| 2 | E1 | An import draft keeps its login to the address the import gave. The core sends the live login to any address (the drafter's and the audit's run) | trunk, GATE G-0. Review-gated |
| 2 | D1 | A stop lets the gateway child finish its trace writes. 19 of 30 rows kept on `main`, 30 of 30 built from this text (the audit's run) | A2 (`supervisor.ts`), A1 (Task 18's test in `october-issues-wire.test.mjs`), GATE G-0 |
| 3 | B2 | The VM checklist retargeted to 9.2.0. Its Step 5 waits on B1 | A1, A2, G-0's answer |
| 4 | B1 | The release of 9.2.0 | A1, A2, and E1 and D1 if G-0 is yes. GATE B-1 |

**After the release.**

| Order | PR | What | Waits on |
|---|---|---|---|
| 5 | F2 | A test for the CDP client and a tripwire on the gateway bundle. Merge before 2026-12-07, when undici 8.14.0 arrives | trunk |
| 6 | C1 | A Logs row and a zero cost show what the totals show, and the "Gateway user" line has a test | trunk. Review-gated |
| 6 | C2 | Reading the totals prices what is waiting, and a refused price is offered again (Task C2.7, drafted as D4.3) | trunk |
| 6 | E2 | Codex refusals, restores that leave other files alone, and the window's apply failures: the drafter's E2, E3 and E4 as one PR (decision 3) | E1 (`App.tsx`). Rebases over whichever of D1 and C2 merged before it (`gateway-service.ts`). Review-gated |
| 7 | D4 | The request log says what it lost, and reads through a lock | trunk |
| 7 | D5 | A `User-Agent` names Codex only by the whole word | trunk |
| 8 | C3 | A fast, priority or flex request is marked as an estimate | GATE C-1, C1, C2 and D4 (`request-log-store.ts`). Rebases over E2 if it merged first (`contracts/app.ts`). Review-gated |
| 8 | D6 | The trace intake flushes a bundle's part files side by side | D1. Rebases over F1 if it merged first (`raw-trace-sync.test.mjs`) |
| 9 | D2, D3 | The fork says why every provider failed, released as `llmr.5`, then LLM Router's bump | GATEs D-2 to D-5 and G-3. D3 also after A1, D1 (`october-issues-wire.test.mjs`) and B1 (the manifests) |
| any | F1 | Six test files say more, and one stops depending on its order | trunk. Rebases over D1 and D6 where they merged first (`raw-trace-sync.test.mjs`) |
| any | F3, F4, F6, F7 | The first-attempt script, the Docker proxy step, `@lucide/astro`, the lazy Electron import | trunk |
| any | F5 | A compose image's major waits on the dashboard | A1 (Tasks 22 and 23 edit `renovate.json` and the Renovate test) |
| any | G1 | The decisions, no code | nothing |
| any | E3, F8, G2 | Docs sentences, register rows, the records | A3 for the register |
| after the pass | B3 | The VM pass's fixes, as a remediation plan of their own (decision 2) | the owner's VM pass |
| last | B4 | Gateway phase 1, made ready to build | B1, GATE B-2 |

## Dependency graph

```text
A1 ──┬──────────────> B1 (release 9.2.0) ──> the owner's VM pass ──> B3
A2 ──┤                 ^   └──> B2 Step 5, B4 (GATE B-2)
     ├──> D1 ──(G-0)───┤
E1 ──┼──────(G-0)──────┘
     │        A1, A2, G-0 ──> B2
A1 ──┼──> F5            (renovate.json, workflow-permissions.test.mjs)
     └──> D3            (october-issues-wire.test.mjs; also after D1 and B1)
A3 ──> E3, F8, G2       (the register)
C1 ──┬──> C3 <── GATE C-1
C2 ──┤
D4 ──┘                  (request-log-store.ts)
E1 ──> E2               (App.tsx)
D1 ──> D6
D2 (GATEs D-2 to D-5, G-3) ──> D3
D1, D6, F1              raw-trace-sync.test.mjs: whichever merges second rebases
C2, D1, E2              gateway-service.ts, different functions: whichever merges second rebases
C1, C3, E2              contracts/app.ts: C1 before C3 (same function), E2 either side
F2, F3, F4, F6, F7, D5, G1: trunk, no edges
```

Files more than one PR edits, from every PR's "Files" boxes and task file lists (the audit's count; a file a step only reads or runs is not counted):

| File | PRs | Order |
|---|---|---|
| `packages/core/src/gateway/core-runtime/supervisor.ts` | A2 (Tasks 25, 27), D1 (`stopGatewayChild`) | A2 first |
| `packages/core/src/gateway/application/gateway-service.ts` | D1 (`stopGateway`), C2 (the constructor's `resolvePrice`), E2 (`getStatus`, Task E2.9) | D1 first, then whichever of C2 and E2 merges second rebases |
| `packages/core/src/observability/raw-trace-sync.ts` | D1 (`buildRawTraceConfig`), D6 (`syncRawTracePartFiles`). A1's Task 18 edits it for a proof and removes the edit | D1 first |
| `packages/core/src/usage/store.ts` | C2 (Task C2.7 is D4.3 moved here), C3 | C2 first |
| `packages/core/src/observability/request-log-store.ts` | D4 (`pruneOldRequestLogs`), C3 | D4 first |
| `packages/core/src/contracts/app.ts` | C1 (`costBasisFor`), C3 (`costBasisFor`, `RequestLogEntry`), E2 (`GatewayStatus`) | C1 before C3; E2 either side |
| `packages/ui/src/pages/home/App.tsx` | E1, E2 | E1 first |
| `packages/ui/src/pages/home/shared/usage.ts`, `components/network-logs.tsx`, `packages/ui/test/component/cost-basis-extra.test.tsx` | C1, C3 | C1 first |
| `packages/core/test/integration/gateway/october-issues-wire.test.mjs` | A1 (Task 18), D1, D3 | A1, then D1, then D3 |
| `packages/core/test/unit/observability/raw-trace-sync.test.mjs` | D1, D6, F1 | whichever merges second rebases |
| `packages/core/test/integration/usage/usage-store.test.mjs`, `usage-sweep.test.mjs`, `cost-basis-extra.test.mjs` | C2, C3 (and C1 for `cost-basis-extra.test.mjs`) | C1 and C2, then C3 |
| `renovate.json`, `tests/architecture/workflow-permissions.test.mjs` | A1 (Tasks 22, 23), F5 | A1 first |
| `package.json`, `packages/core/package.json`, `packages/cli/package.json`, `package-lock.json` | B1 (the version), D3 (the gateway pin) | B1 first |
| `docs/superpowers/plans/completed/2026-11-27-open-findings.md` | A3, F8, G1, G2 | A3 first |
| `docs/superpowers/plans/completed/2026-11-27-remediation.md` | A3 (Task 28 Step 6), B2 (Step 3), G1 (records) | A3 first |

`packages/core/src/profiles/service.ts` and `profile-service.test.mjs` were E2's, E3's and E4's: they are now one PR.

## Audit

> **Audited by building, 2026-11-28.** The audit read the whole file against the code at `7bdb261c`, recomputed the landing order, the graph and the shared files from every PR's own file lists, and built from this text alone, failing test first, in scratch worktrees of `origin/main`: C1 (all four tasks), C2.1 and C2.6 with the copied-row and NULL tests in their split form, C3 (all four tasks), D1 (all three tasks, then its measurement and six attacks), D4.2, D4.3 (now C2.7), D5.2, E1 (Steps 1 to 7), E2.1, E2.2, E2.4, E2.9 and E2.10 (the drafter's E2.1, E2.2, E3.1, E4.1 and E4.2), F1.1, F2.2 with its count mutant, F3.1, F5 on remediation Task 23's `renovate.json`, and F7 with `npm run test:electron`. Every test that touched a profile, a launcher or a gateway child ran under `env -i` with a temp `HOME` and `LLMR_INTERNAL_HOME_DIR` and a `PATH` with no agent binary on it.
>
> **3 Blockers, 17 Corrections, 5 design findings and 9 gaps, all applied below.** Blockers: Task C1.2 as written dropped the tilde from a $0 total beside an unpriced request (`usage-format.test.ts:123` failed), now a rule in `costBasisFor`; Task D4.3 as written broke the pinned order "rows committed, then offered" (`usage-sweep.test.mjs`), now Task C2.7 with a put-back on refusal; Task D1.1 failed `gateway-billing-sync.test.mjs`, now in D1's files. Corrections: the header's order, graph and table (nine overlaps were missing, and A3, B2, D1, D3, C3 and F1 had wrong edges); decision 3 applied, so the drafter's E2, E3 and E4 are one PR E2 and D4.3 is Task C2.7; Phase F's two "shared" test files that no other PR edits; E1's test counts; C1.1's missing import, which only typecheck catches; C3.2's missing `UsageSnapshot` field; where C3.3's tier line goes; Task 28's row ids for PR 180's findings and F-LOGS-17; D1's claim that a config save lost nothing (one save of ten lost two rows on `main`); Biome's `noVoidTypeReturn` in D1.3; G-3's "not designed" fork change, which is PR D2; G-4's unsound bar; every gate renamed to a unique id and each repeated question asked once in Phase G; the "not run" lines the audit ran; B4.1 Step 2, which decided nothing; homes for nine rows no phase claimed; and E2.9's getter, renamed beside E2.2's near-namesake. Design findings: D1 costs the compatibility layout about 200 ms a stop and 350 ms a save for no row (PR D1's perf box); a stop during a start leaves the gateway running on `main` and on D1, and two stops at once return before the child exits (a row by docs task F8, not built); no UI test can see E1's automatic-probe guard (Review Focus 4); `main` leaves a hung child alive after a stop, which D1 fixes. Gaps: GATE G-0, GATE C-4, GATE E-4, Task C1.4 (F-TEST-16), E2.10's component test, VM-60 and a VM-58 that depends on G-0, four new rows in docs task F8, D1's attack table and save metric, and the `## Coverage` table.
>
> **The gate, per branch** (typecheck and lint passed on every one): D1, architecture 220 of 220, core 2,577 tests, 2,561 passed, 16 skipped, none failed. C1 with C2 and C3 on top, architecture 220, core 2,584 with 2,568 passed and 16 skipped, UI 341 of 341. D4.2, C2.7 and D5.2, architecture 220, core 2,574 with 2,558 passed and 16 skipped. E1, architecture 220, core 2,571 with 2,555 passed and 16 skipped, UI 339 of 339. E2's five built tasks, architecture 220, core 2,576 with 2,560 passed and 16 skipped, UI 339 of 339. The F tasks, core 2,571 with 2,555 passed and 16 skipped, Electron 46 of 46, and architecture 224 of 225: the one failure is remediation Task 22's own test, carried in by the audit's copy of Task 23's files without Task 22's workflow, and it passed with that workflow in place. `main` is 2,571 core tests with 16 skipped.
>
> **PR D1, rerun.** Rows and usage events kept of 3 requests, 10 runs each: single stop `main` 19 of 30, D1 30 of 30; single save `main` 28 of 30, D1 30 of 30; compat stop and save 30 of 30 on both. Stop time: single 3 to 6 ms on `main`, 19 to 23 ms on D1; compat 5 to 9 ms and 204 to 377 ms. The attacks are in PR D1's table. **PR E1, confirmed.** On `main` the core sends the live Codex login to a typed address (`http://127.0.0.1:49123/v1/responses`, `fetch` stubbed), and E1's test fails on `main` on the rule both senders ask. With the fix the imported address still checks.
>
> **Where it is.** Findings: `private/research/2026-11-28-register-review/audit-program.md`. Builds, probes and the isolation wrapper: `audit-program.patch` beside it, one section per branch. A builder does not open either. A reviewer may diff a branch against the patch and explains each difference.
>
> **Unproven.** Nothing ran on Windows, the Intel Mac or Linux, in the packaged app or in a window. Docker could not run here, so PR F4 is unrun. PR F6 was not built: its install needs new packages from the registry and its check is a browser look. PRs D2 and D3 touch the fork, which the audit read and did not change. The drafters' own builds of E2.3, E2.5 to E2.8, F1.2 to F1.7, F2.1 and F4 were not repeated. Every live box is the owner's VM pass. `renovate-config-validator` and PR F3's live `gh` count were not run. The text the audit corrected was built once in its corrected form, and not built again after the final wording.

---

## Phase A: Land the second batch (remediation Tasks 18 to 28)

This phase writes no new task. Remediation Tasks 18 to 28 are written and audited by building in [`2026-11-27-remediation.md`](2026-11-27-remediation.md), section "Tasks added on 2026-11-28, second batch, before the release". This phase is how they land: two code PRs and one docs task. A builder works from that text and this phase adds nothing to it.

For a user the batch changes four things. A forwarded client certificate header is masked in Logs (F-LABEL-11). A config that fails to load no longer sends outside requests around the user's proxy (F-GATEWAY-22). An unused timeout variable stops acting on the gateway child (F-GATEWAY-21). A source run skips a Node below 24 for the gateway child (F-GATEWAY-23). The rest is tests, CI and Renovate: F-TEST-34, 41, 44, 27, 40 and the security half of F-TEST-5. Task 28 takes fourteen rows out of the register and adds six.

Order. A3 (Task 28) at any time. A1 and A2 in either order or together: they share no file (the remediation plan's text, and read by me from the two patches' file lists). Nothing here is built before the owner's word.

### PR A1: `test/platform-bounds`, remediation Tasks 18 to 23

- [ ] **Depends on:** GATE A-1. Nothing else. Branches from trunk. May be open beside A2.
- [ ] **Files it may touch:** `packages/core/test/integration/gateway/october-issues-wire.test.mjs`, `packages/core/test/integration/gateway/claude-login-pass-through-wire.test.mjs`, `packages/core/test/integration/mcp/toolhub-mcp-runtime.test.mjs`, `.github/workflows/release.yml`, `.github/workflows/test.yml`, `tests/architecture/workflow-permissions.test.mjs`, `renovate.json`. Task 18 Step 1 edits `raw-trace-sync.ts` for a proof and removes the edit before the commit.
- [ ] **The one change:** five test and CI bounds are set by what they guard and not by a fast runner, the core suite also runs on Node 26, and Renovate raises security fixes. Six commits, one per task, in task order.
- [ ] **The result you see:** a new job `🧪 Core (Node 26)` on every Tests run. No product behaviour changes.
- [ ] **Unit:** the gate of the remediation plan's Global Constraints. Expected from the audit's build of this branch at `70fefd51`: typecheck and lint pass, the architecture suite is 221 of 221, and the core suite with the gateway entry is 2,571 tests, 2,555 passed, 16 skipped, none failed (the audit's run, not repeated by me). A different count is explained in the PR.
- [ ] **Live:** on the PR, the Node 26 job's last step prints a line starting `v26.` and then the core suite's totals with none failed and 16 skipped (Task 22 Step 5). Pass: that, and the five existing jobs green on their first attempt, each read by hand.
- [ ] **Perf:** none: no hot path. The branch changes tests, two workflows and `renovate.json`. The Node 26 job adds about 2.5 runner minutes and no wall time (the research's estimate, not measured).

#### Task A1.1: Build, review and merge the branch

**Files:** as the PR's list. **Interfaces:** none.

- [ ] **Step 1: GATE A-1. The owner's word to build.** His recorded answer for Tasks 18 to 27 is "plan the batch", 2026-11-28, and each row says "Building waits on his word" (remediation plan, "What each task waits on", read). Before he answers, give him the three things of Task A1.2 in full: two of them come from this branch. Tell him the expected duration when the build starts.
- [ ] **Step 2: Build.** One fresh session, a builder on Opus, in a worktree from `origin/main`, `npm ci` first. The builder reads the remediation plan's Global Constraints and Tasks 18 to 23 and builds them in order, one commit each. The builder does not open `private/research/2026-11-28-register-review/audit-batch-2.patch` or `task-26-narrow.patch`. It may read the notes beside them.
- [ ] **Step 3: The gate.** `npm run typecheck`, `rtk bypass npm run lint`, `npm run test:architecture`, then `LLMR_TEST_GATEWAY_ENTRY="$PWD/node_modules/@the-next-ai/ai-gateway/bin/next-ai-gateway.js" npm run test:core`. Expected: the Unit box above. No `npm run test:e2e` locally.
- [ ] **Step 4: Open the PR**, ready for review, title `test(ci): bound five tests by what they guard, run core on Node 26, and let Renovate raise security fixes`.
- [ ] **Step 5: Review.** The owner's `review-pr` run. The reviewer diffs the branch against `audit-batch-2.patch`, the parts for the seven files above, and explains each difference. `git diff origin/main...HEAD --stat` must name only those seven files.
- [ ] **Step 6: One fix round.** A mutant the review leaves alive gets a test in the same round. A finding beyond the tasks goes to the register with its evidence and is not built (decision 9).
- [ ] **Step 7: Read every CI job by hand.** `gh pr checks <n>`, then `gh run view <run id> --json jobs --jq '.jobs[]|[.name,.conclusion]|@tsv'`. Expected: six lines, each `success`: `🧪 Unit and architecture`, `🧪 Unit (Windows)`, `🧪 Unit (Intel Mac)`, `🎭 End to end`, `🐳 Docker smoke`, `🧪 Core (Node 26)`. The first five are today's job names (run, mine, on run `46178591228`).
- [ ] **Step 8: GATE. The owner's word to merge**, once for this PR. Then `gh pr merge <n> --squash --match-head-commit <full 40-character sha>`.
- [ ] **Step 9: After the merge.** Task 23 Step 6: read issue 188 after Renovate's next run. Expected: no config error, `undici` under its own group. Report what Renovate did with alert 144. Move the merged tasks' rows to "Closed since found" as Task 28's opening paragraph says, and recount.

#### Task A1.2: Tell the owner three things, before his word and again when they land

Not code. Each line is from the remediation plan's own text (read).

- [ ] **The `node26` job is a new gate on `npm run release`.** It is not a required check, so a red run does not block a merge. `scripts/release.mjs` refuses any Tests run for `HEAD` whose conclusion is not `success` (`testsRunFailure`, read by me), and one failed job fails the run. A red or flaky Node 26 run stops a release until a rerun of that job passes. Check after the merge: `gh run list --repo jrmatherly/llm-router --workflow test.yml --commit "$(git rev-parse origin/main)" --limit 1 --json conclusion` prints `success` with the job in it.
- [ ] **A Renovate security PR goes around four rules.** It is its own PR outside every group. It does not wait on the dashboard, even for a major. It ignores the concurrent-PR limit, the Monday schedule and the 7-day wait. A rule with `enabled: false`, which is how the config holds the gateway package and the `overrides` pins, does not hold it. `allowedVersions` still holds (the audit's read of Renovate 45.1.0, not run). Alert 144, minimatch, is open on purpose, and Renovate may open a PR or a dashboard line for it on its first run. He closes that PR. Not confirmed: a lockfile-only dependency, a fork, and that the app may read the alerts.
- [ ] **Task 26's limit for a fresh process.** A process that has never loaded the config, and whose first outside request meets a failed load, now fails that request with `LLMR did not send this request because its config failed to load, so its proxy setting is unknown: <error>`. That includes a user on the default system mode, where today's route was right. No caller retries. The desktop app and the background service keep the settings of their last clean load. This one lands with A2.

### PR A2: `fix/pre-release-small`, remediation Tasks 24 to 27

- [ ] **Depends on:** GATE A-1. Nothing else. Branches from trunk. May be open beside A1.
- [ ] **Files it may touch:** `packages/core/src/observability/sensitive-headers.ts`, `packages/core/test/unit/observability/route-trace.test.mjs`, `packages/core/src/gateway/core-runtime/supervisor.ts`, `packages/core/test/unit/gateway/gateway-fetch-preload.test.mjs`, `packages/core/src/proxy/system-proxy-fetch.ts`, and two new files, `packages/core/test/integration/proxy/system-proxy-fetch-config-failure.test.mjs` and `packages/core/test/unit/gateway/gateway-node-probe.test.mjs`.
- [ ] **The one change:** four small product fixes, one commit each in task order. Task 25 is committed before Task 27, since both change `supervisor.ts`.
- [ ] **The result you see:** a `cert` header reads `[redacted]` in a new Logs row. The rest shows only in a failure: the message of Task A1.2's third line.
- [ ] **Unit:** the gate. Expected with Task 26 alone at `70fefd51`: architecture 220 of 220, core 2,573 tests, 2,557 passed, 16 skipped, none failed, the new message in the log 0 times (the second audit run's). With all four tasks the count is higher by the tests of Tasks 24 and 27. The builder states the total and the reviewer explains it. Task 26 Step 5's five mutants each fail where its table says.
- [ ] **Live:** the `🎭 End to end` job on the PR starts the real gateway child under Electron, through the probe of Task 27 and the preload of Task 25. Pass: that job green on its first attempt, read by hand. The window checks are VM-56 to VM-58 of Phase B and do not gate the merge (decision 1).
- [ ] **Perf:** none: no hot path gains I/O. Task 26 adds one assignment per outside request to a load that already ran per request (read, the remediation plan's "Nothing caches the result"). Task 24 adds one alternative to a pattern run once per stored header.

#### Task A2.1: Build, review and merge the branch

As Task A1.1, Steps 1 to 8, with these differences.

- [ ] **Build.** Tasks 24, 25, 26, 27 in that order.
- [ ] **PR title.** `fix(core): mask a forwarded certificate, keep the proxy through a failed config load, and tidy the gateway child's start`.
- [ ] **Review.** The reviewer diffs Tasks 24, 25 and 27 against `audit-batch-2.patch`, and Task 26 against `task-26-narrow.patch`. The first patch also holds Task 26 as first written, in `system-proxy-fetch.ts` and `system-proxy-fetch.test.mjs`: that part is superseded and is not the reference (read, mine, from the two patches' file lists).
- [ ] **CI.** Six jobs once A1 is merged, five before.
- [ ] **After the merge.** Rows F-LABEL-11, F-GATEWAY-21, 22 and 23 move to "Closed since found", and the counts drop by four.

### PR A3: Task 28, docs, straight to `main`

- [ ] **Depends on:** nothing. Task 28 says it is written to be done before Tasks 18 to 27 are built.
- [ ] **Files it may touch:** `docs/superpowers/plans/completed/2026-11-27-open-findings.md`, `docs/superpowers/plans/completed/2026-11-27-remediation.md`.
- [ ] **The one change:** fourteen rows leave the register, six join, the counts follow.
- [ ] **The result you see:** the register's counts table reads 177.
- [ ] **Unit:** Task 28 Step 5's recount command. Expected: `decide 17`, `limit 33`, `remediation 92`, `test 35`, `total 177`. Run by me on a scratch copy with the fourteen rows deleted and six placeholder rows added under their areas: it printed exactly those totals and the per-area figures of Task 28's table. On `main` today it prints 185 (run, mine).
- [ ] **Live:** none: a docs file. **Perf:** none: no code.

#### Task A3.1: Run Task 28 as written

- [ ] **Step 1:** Task 28 Steps 1 to 7, each file its own docs commit. The text is audited already (the remediation plan's status note), so the owner's audit rule is met.
- [ ] **Step 2:** Run the recount command. Expected: the Unit box. If it differs, the command is right: find the row.

### Not in this phase

- The tasks themselves. They are in the remediation plan and are not repeated.
- Rows the batch leaves open by its own text: F-LOGS-12 (fewer fsyncs), `x-client-name` as a masked header, a CLI start error for a Node below 24, the Node 26 job as a required check, F-TEST-39. Each stays a register row.

### Open with the owner

Each gate here is a row of the table at the top of Phase G.

- **GATE A-1.** His word to build A1 and A2. Default with no answer: nothing is built.
- **GATE, per PR.** His word to merge, once each (decision 4).

## Phase B: The release of 9.2.0, the VM pass and what follows

A user gets 9.2.0: PRs 182 to 195 and the second batch. The owner gets a VM checklist that fits that build, and the gateway phase 1 plan ready to build on his word. No row closes here except by what the pass finds.

The order his recorded words set (read): the second batch, then the release, then the VM pass, then its fixes. "The owner's word, 2026-11-28: the findings and recommendations of that day's research are fixed before a release or a VM pass" (remediation plan, the section before Task 12). "The VM pass comes once, at the end" and "What the VM pass finds is fixed afterwards, in a remediation plan with a release of its own" (delivery index, decisions 1 and 2).

### PR B1: Release 9.2.0. Not a PR: one release commit, cut by the script

- [ ] **Depends on:** PRs A1 and A2 merged, and PRs E1 and D1 when GATE G-0 is answered yes for them. GATE B-1.
- [ ] **Files it edits:** the six the script bumps: `package.json`, `package-lock.json` and the four `packages/*/package.json` (`versionedFiles` in `scripts/release.mjs`, read). The notes draft is `private/release-notes/9.2.0-draft.md`, outside the repo's tracked files (`private/` is ignored, run).
- [ ] **The one change:** version 9.1.0 becomes 9.2.0, a minor.
- [ ] **The result you see:** a public release `v9.2.0` with 14 assets and the two notes sections above the generated list, and Docker tags `9.2.0`, `9.2` and `latest`.
- [ ] **Unit:** the script runs `npm run typecheck` and `npm run test:architecture` itself and restores the six files if either fails (read).
- [ ] **Live:** `gh release view v9.2.0 --json isDraft,assets --jq '[.isDraft, (.assets|length)]'`. Pass: `[false,14]`.
- [ ] **Perf:** none: no code.

#### Task B1.1: Draft the notes

**Files:** Create `private/release-notes/9.2.0-draft.md`.

- [ ] **Step 1: List what ships.** `git log --oneline v9.1.0..origin/main`. Today that is 13 code PRs, 182 to 195 less 188, which is the Renovate dashboard issue (run, mine). Add the PRs of A1 and A2.
- [ ] **Step 2: Write the draft** in the form of `9.1.0-draft.md` (read): a `## Upgrading to 9.2` list for what a user must know, then `## What's new` with `###` groups, each line a bold sentence. Neutral wording, as his choice has been: say what the app now does and leave a fault's detail out. The lines, each to check against its PR:
  - Upgrading. A model its own provider lists at zero now shows `$0.00` and "Listed at no charge", where 9.1 showed "No price found". A request 9.1 stored as unpriced stays so (PR 185).
  - Upgrading. A Codex or Workbuddy profile is refused when `config.toml` defines the profile's provider with no `[model_providers.<id>]` header of its own (PR 186).
  - Upgrading. Logs name a request by its key in the default layout too, where they showed the caller's `User-Agent`. Rows already stored keep their label (PR 184).
  - Upgrading. A header that carries a client certificate is stored as `[redacted]` in Logs, and so are status headers such as `x-client-cert-verified`. Stored rows keep their value until the retention removes them (Task 24).
  - Upgrading. When LLM Router's config cannot be read, a process that has not read it before does not send requests to outside hosts, and says why (Task 26).
  - Only if GATE G-0 brings them in. What's new, Providers: an imported local login is checked only at the address the import gave, until the provider is saved (PR E1). What's new, Logs: a request answered just before LLM Router stops or restarts keeps its Logs row and its cost (PR D1).
  - What's new, Providers. A saved local login reads "Not checked" until you check it, then "Connection verified" or "Last check failed" (PR 183).
  - What's new, Costs. A free offer on one host no longer shows the maker's paid price (PR 185).
  - Under the hood. React 19, undici 8, js-yaml 5, TypeScript 7, motion 14 and `@astrojs/react` 7 (PRs 189, 191 to 194). The gateway process and the fusion tool servers keep their own requests on HTTP/1.1 (PRs 192, 195). A source run skips a Node below 24 for the gateway process (Task 27). The core suite runs on Node 26, the Intel Mac job is a required check, and Renovate raises version and security updates (PRs 187, 190, Tasks 22, 23).
- [ ] **Step 3: Check each sentence against its PR's full message.** `gh pr view <n> --json title,body`. The 9.1.0 notes skipped this and say so (finish plan, Task 10, read).
- [ ] **Step 4: The owner reads the draft** before the cut. The Release run publishes by itself, so the notes go onto a release that is already public.

#### Task B1.2: Cut it

- [ ] **Step 1: Preconditions.** In the main checkout:

```sh
git status --porcelain
git fetch --quiet origin main --tags && git rev-parse HEAD origin/main
gh run list --repo jrmatherly/llm-router --workflow test.yml --commit "$(git rev-parse HEAD)" --limit 1 --json status,conclusion,databaseId
```

  Expected: nothing, two equal hashes on branch `main`, and `"conclusion":"success","status":"completed"`. After a push to `main`, wait for that run. Then read its jobs with the command of Task A1.1 Step 7. Expected: six `success` lines, `🧪 Core (Node 26)` among them. Before Task 22 it is five (run, mine, today).
- [ ] **Step 2: The dry run.** `npm run release -- minor --dry-run`. Expected, run by me today on `main`: `9.1.0 -> 9.2.0 (dry run)`, then one line that starts `would bump package.json, package-lock.json,` and ends `commit "chore: release v9.2.0", tag v9.2.0, push main and the tag`. It runs the same preflight as the real run and changes nothing. A failure prints `release preflight failed:` with each reason.
- [x] **Step 3: GATE B-1. The owner's word to release.**
- [x] **Step 4: Cut.** `npm run release -- minor`. Expected: a commit `chore: release v9.2.0`, the tag `v9.2.0`, and a push that reports the required checks bypassed, which is normal (finish plan, Task 10 Step 2, read).
- [ ] **Step 5: Read the Release run.** `gh run list --workflow=release.yml --limit 1`, then `gh run watch <id>`. Its jobs in order (read from `release.yml`): `🧪 Test`, `🗂️ Prepare model catalog`, `📝 Create draft release`, two `🍎 macOS` builds, `📤 Upload macOS`, `🪟 Windows`, `🐧 Linux`, `🚀 Publish release`. Known wrinkles, each from the repo's own records:
  - `gh run watch --exit-status` can return 1 while the Windows and Linux jobs still run. Watch again before calling it failed.
  - `📝 Create draft release` can fail because the release list does not show the new draft yet. `gh run rerun <id> --failed` (release safety plan, the 7.2.2 record).
  - This is the first real run of the publish step after Task 21 changed its last check to `[ "$missing" -eq 0 ]`. If `🚀 Publish release` fails with every asset present, the draft holds them: `gh release edit v9.2.0 --draft=false --latest`, then `gh workflow run docker-release.yml -f ref=v9.2.0 -f latest=true` (release safety plan, read). Both need his word.
- [x] **Step 6: The 14 assets.** `gh release view v9.2.0 --json assets --jq '.assets[].name'`. Expected, by the names 9.1.0 has (run, mine): `latest-mac.yml`, `latest.yml`, `latest-linux.yml`, the Apple Silicon and Intel `.dmg` and `.zip` each with its `.blockmap` (eight files), `LLM-Router_9.2.0.exe` with its `.blockmap`, and `LLM-Router_9.2.0.AppImage`.
- [x] **Step 7: The Docker release.** It starts by itself from a successful Release run (`workflow_run` in `docker-release.yml`, read). `gh run list --workflow=docker-release.yml --limit 1`. Expected: success, and image tags `9.2.0`, `9.2` and `latest`, as 9.1.0 got (finish plan, read).
- [x] **Step 8: Put the notes on.** `gh release view v9.2.0 --json body -q .body > "$TMPDIR/generated.md"`, put the draft's two sections above it, then `gh release edit v9.2.0 --notes-file <file>`. The workflow creates the release with `--generate-notes`, which lists PR titles only.
- [ ] **Step 9: Record it.** One docs commit: the delivery index's "State" section and this plan's status line get the commit, the three run ids and what shipped.

### PR B2: Retarget the VM checklist to 9.2.0. Docs, straight to `main`

- [ ] **Depends on:** PRs A1 and A2 merged, so the strings are final, and GATE G-0's answer, since VM-58's expected result and VM-60 depend on whether D1 ships in 9.2.0, and the E1 check on whether E1 does. Step 5 of Task B2.2 waits on B1. The audit and the commit do not.
- [ ] **Files it edits:** `docs/superpowers/research/2026-11-27-vm-pass-9.1.0-checklist.md`, moved with `git mv` to `2026-11-27-vm-pass-9.2.0-checklist.md`, and the two plans that link it: `2026-11-27-remediation.md` and `2026-11-27-finish-and-release.md` (run, mine: `grep -rln` finds only those two tracked files). *Since 2026-11-29: both plans are in `./`, and more files link the checklist now. Run the `grep` of the Unit line below for the list.*
- [ ] **Since 2026-11-29:** the checklist also holds VM-61 to VM-66, the owed looks of PRs 214, 215 and 217, added on the owner's word. They need the 9.2.0 build and stay in the rewrite.
- [ ] **The one change:** the checklist names the 9.2.0 build, each check's expected result fits it, and nine checks join, with VM-60 and E1's check when GATE G-0 brings D1 and E1 in.
- [ ] **The result you see:** a checklist the owner can run on the released 9.2.0.
- [ ] **Unit:** `grep -rn "vm-pass-9.1.0-checklist" docs AGENTS.md scripts` prints nothing. `grep -c "9\.1\.0" <the new file>` counts only the lines that mean 9.1.0: the VM-3 start build and the "Dropped" table.
- [ ] **Live:** the audit of Task B2.2 Step 2. The pass itself is the owner's.
- [ ] **Perf:** none: a docs file.

**Whose pass, and its scope (his decisions of 2026-11-27, recorded).** New installs only (commit `33098b12`, and the checklist's "Scope" line). Claude Code first, with ZCode deferred (commit `7bfb5a6f`, the checklist's "Claude Code first" line, and the finish plan's "deferred by the owner on 2026-11-27"). On his throwaway UTM VM, on the released build (finish plan, Task 11). The remediation plan repeats both: "The owner runs it on new installs, Claude Code first." This task keeps all of it.

#### Task B2.1: The edits, check by check

Read by me against `main` at `7bdb261c`, the five PRs with `gh pr view`, and the remediation plan's text for the second batch. Nothing here was run in an app. A quoted string is from the source file named.

**Header and setup.**

- [ ] The title, "Build", "What the pass is for" and "Labels" lines name 9.2.0. "PRs 149 to 181 are new since 9.0.0" gains "and PRs 182 to 195 with the two of the second batch since 9.1.0". The tag's commit, the publish time and the asset count are filled from the release in Task B2.2 Step 5.
- [ ] Host step 1 downloads `v9.2.0` into `$S/v920`. Every `install-check.sh` line, VM-1's version, OFF-1's checkout, OFF-4's extension folder and the OFF-5 to OFF-7 file names follow.
- [ ] "Have at hand" gains an OpenRouter key with a model whose id ends `:free`, for VM-54.

**Checks whose expected result changes.**

| Check | Change | From |
|---|---|---|
| VM-1 | Version `9.2.0`. Its checksum line now also shows the update metadata that js-yaml 5 wrote: `build/merge-macos-update-metadata.mjs` imports `js-yaml` (read) | PR 191 |
| VM-5 | Add after step 2: `pgrep -fl gateway-proxy-preload.cjs` prints at least one line, and it holds `--require`. `ls ~/.llm-router/gateway-proxy-preload.cjs` finds the file. Pass adds both. The `pong` of step 2 already shows the gateway child starts under Electron with the preload, which no local run has shown (PR 195, "Not checked") | PR 195. File name read in `writeGatewayFetchPreloadFile`. That the config folder is `~/.llm-router` is inferred from the checklist's own facts |
| VM-26 | The table gains a row: "Listed at no charge" with `$0.00` and no tilde. The Fail line keeps `$0.00` beside "No price found" | PR 185. Label read in `ui/.../shared/usage.ts` |
| VM-26 | Add a look for F-UI-5: with the window about 1440 px wide, count the lines "Price source" takes in an expanded row. Write the number down. Three is the finding | F-UI-5, layout half |
| VM-28 | New title: "A price you set is used, and a zero you set gives `$0.00`". "Only it can make a cost of zero" is no longer true. The steps and the Pass line stay | PR 185 changed V-21's last sentence |
| VM-29 | Add a look for F-UI-5: when the notice appears after a load, watch whether the Overview grid slides over it for about a second. Write down what was seen | F-UI-5, layout half |
| VM-32 | Add a step for F-LOGS-11: turn VoiceOver on with Cmd-F5, keep Logs open, send one more refused request. Pass: VoiceOver speaks the new count. Write down what it said | F-LOGS-11 |
| VM-34 | Pass adds: "Client" reads `fwd` on the first row and KEY's name on the second, where 9.1.0 showed curl's `User-Agent` on a new install. Step 3's request gains `-H 'x-forwarded-client-cert: Hash=abc'`, and Pass adds that it shows as `[redacted]` in the Request headers. Add a look for F-TEST-16: when a row carries a forwarded developer, its expanded detail shows "Gateway user" with the e-mail. Write down what it shows (label read in `network-logs.tsx:1039`; that this check's first row carries one is inferred) | PR 184, Task 24 |
| VM-36 | Add to step 1 for F-UI-4: at about 700 px, read the navigation strip from "Fusion" to "Extensions". Write down whether those entries can be reached. Step 4 already is F-UI-3's look | F-UI-4, F-UI-3 |
| VM-39 | Add to step 4 for F-UI-2: without scrolling the dialog, is "Save the new address to check it with your local login." on screen? Write down yes or no | F-UI-2 |
| OFF-2 | "Client is the key's name or a user-agent name" becomes "Client is the key's name" | PR 184 |

**New checks.** Numbers go on from VM-53.

- [ ] **VM-54. A model its own provider lists at zero.** Send one request through the OpenRouter provider to a model whose id ends `:free`. Pass: the row's Cost is `$0.00` with no tilde and Price source reads "Listed at no charge". Overview's total gains no tilde from it. Fail: `-`, "No price found", or a paid figure. From PR 185. Needs the OpenRouter key. If the provider was renamed from its preset name, the lookup can miss (remediation plan, Review Focus 1): keep the preset name.
- [ ] **VM-55. A Codex provider written with no header is refused in the window.** With the Codex card off: `printf 'model_providers.llm-router.name = "Mine"\n' > ~/.codex/config.toml && cp ~/.codex/config.toml ~/headerless.toml`. Switch the card on. Run `cmp ~/.codex/config.toml ~/headerless.toml`. Pass: a red block on Agent Profiles that reads `<path> defines the provider "llm-router" without its own [model_providers.llm-router] header, and Codex cannot load that beside the table LLMR writes for this profile. Remove that definition, or set this profile's providerId in LLM Router's config to another id. LLMR left <path> unchanged.`, and `cmp` is silent. Then the same with `printf 'model_providers = { llm-router = { name = "Mine" } }\n'`. Pass: the block reads `<path> assigns model_providers as one value at the top of the file, and Codex cannot load that beside the table LLMR writes for this profile. Write each provider under its own [model_providers.<name>] header. LLMR left <path> unchanged.` Both strings are read in `profiles/service.ts`. How `tomlKey` writes this id inside the brackets is inferred. From PR 186 and F-CODEX-8. A Codex check, so it can wait with VM-7 to VM-11.
- [ ] **VM-56. A saved local login shows grey until checked.** In group F, after VM-39 step 1, open the saved Codex login provider's edit dialog. Pass: the second status row reads "Not checked" in grey. Click "Check Connection", then "Start check". Pass: "Connection verified" in green. Turn the VM's network off and check again. Pass: "Last check failed" in amber. Close and reopen the dialog: "Not checked" again, which is the stated limit and not a failure. In group G, open the "Claude Code API" provider. Pass: "Not checked" with "This provider forwards the login Claude Code sends and has none of its own to test with." All four strings are read in `components/providers.tsx`. From PR 183, which says nobody has looked at this panel in a window. Needs a ChatGPT login for the first half.
- [ ] **VM-57. A custom proxy carries an outside request, and a failed config load keeps it.** Steps 3 and 4 are inferred and the audit of Task B2.2 settles them. Of the proxy form only the field label "Proxy server" was read, in `components/settings.tsx`. 1. Run `node -e 'require("http").createServer().on("connect",(q,s)=>{console.log("CONNECT",q.url);s.end()}).listen(8799,"127.0.0.1")'` in its own window. 2. In Settings set "Proxy server" to `127.0.0.1` and port 8799, save, and click "Refresh provider models" on the second provider. Pass: the listener prints a `CONNECT` line. That is also the first look at undici 8's proxy path in the packaged app (PR 192). 3. Break the stored config: `cp ~/.llm-router/config.sqlite ~/config.sqlite.bak && sqlite3 ~/.llm-router/config.sqlite "UPDATE app_config SET value_json='{' WHERE key='default'"`. 4. Click "Refresh provider models" again without restarting. Pass: another `CONNECT` line, so the request did not leave directly. 5. Quit, copy the backup over the file, reopen, and clear the proxy. From Task 26. The audit must name a control that still sends an outside request with the config broken. If there is none, steps 3 to 5 leave the check and the checklist says so.
- [ ] **VM-58. Rows sent just before a stop (F-LOGS-17). A record, not a gate.** Quit the desktop app. Run `llmr start`. Turn request logs on in `llmr ui`. Run the test request three times in one line, followed at once by `llmr stop`: `for N in 1 2 3; do <the test request>; done; llmr stop`. Run `llmr start`, wait 70 s, open Logs. Write down how many of the three rows are listed. The 70 s cover the 60 s grace after which the research saw an incomplete bundle set aside. The research got 1 of 3 on a Mac, 4 runs of 4. Then once more with `sleep 3` before `llmr stop`. Expected then: 3 of 3. If GATE G-0 put D1 in 9.2.0 this is a gate, not a record: Pass is 3 of 3 without the `sleep` too. An OFF check, OFF-10, runs the same on Windows, where it was never run.
- [ ] **VM-59. Twelve requests back to back (F-LOGS-13).** Note `sqlite3 -readonly ~/.llm-router/app-data/usage.sqlite "select count(*) from usage_events"`. Run the test request twelve times in a loop with no pause. Wait 15 s. Read the count again and count the new Logs rows. Pass: both rose by 12. Fail: fewer usage events than Logs rows, which is the finding (7 or 8 of 12). Then the same with `sleep 0.7` between requests, where the source got 12.
- [ ] **VM-60. Only if GATE G-0 put D1 in 9.2.0: a quit within a second of an answer.** In the desktop app, with request logs on, send one Claude Code request and quit with Cmd-Q within a second of the answer. Open the app again and wait 70 s. Pass: that request is in Logs with its cost. This is the packaged app's own check of D1: the bootstrap's capture resolves `fastify` beside the gateway inside `app.asar`, which no source run shows (PR D1's stated limits). If E1 is also in 9.2.0, PR E1's live box joins group F beside VM-39.
- [ ] **VM-12 gains a look for F-RESTORE-8**, deferred with ZCode. Before the profile is switched on, `cp ~/.zcode/v2/bots-model-cache.v2.json ~/cache-before.json` if the file exists. After "Start App" and the switch-off, `cmp` the two. Write down whether they differ and whether a safety copy appeared beside the file.

**Checks that fall away.**

- [ ] **VM-3 as written, 9.0.0 to 9.1.0.** Its text becomes 9.1.0 to 9.2.0: step 1 installs the 9.1.0 dmg from `$S/v910`, and Pass reads Latest version 9.2.0. A 9.1.0 install shows the update by itself: the app checks 12 s after launch and never downloads without a click (`startupCheckDelayMs = 12_000` and `autoUpdater.autoDownload = false` in `packages/electron/src/main/update-service.ts`, read). It stays "not run" in Results. His decision of 2026-11-27 is new installs only, and this plan does not ask again. The section's opening says the check can now be run from the release before, and what goes unseen without it: no test covers the packaged updater.
- [ ] **VM-4 from a 9.1.0 start.** Nothing between `v9.1.0` and `main` adds a column: `git diff v9.1.0..origin/main -- packages/core/src | grep -c "ADD COLUMN"` prints 0 (run, mine). Its own step 2 would print 1 and mark it not run. Its text stays for a 9.0.0 start and says so.
- [ ] No other check falls away. PR 182 and the dependency PRs change no screen a check reads (read from their file lists).

**Rows that get no check here.** The restore rows whose fix needs an agent CLI get their check with the fix: the Pi and ZCode CLIs for F-RESTORE-7 and 10 to 12, OpenCode and Kilo for 15 to 19, Claude Code for 22 to 31 (`restore.md`, "Not checked"). F-LABEL-7 needs a run of its two cases and no window, and stays a limit.

#### Task B2.2: Audit, commit, fill the build line

- [ ] **Step 1: Make the edits** of Task B2.1 in a worktree. Add the Results rows, VM-54 to VM-59, VM-60 and E1's check when G-0 brought them in, and OFF-10, and the looks to their checks' rows.
- [ ] **Step 2: Audit against the code on another model, before any commit** (the owner's rule for plan text). The auditor reads every quoted string, command and path in the changed and new checks at the head that will be released, and answers three questions by reading: which control sends an outside request with the stored config broken (VM-57), whether `llmr stop` right after a request reaches the stop the research ran (VM-58), and whether a renamed OpenRouter provider breaks VM-54. It runs no app.
- [ ] **Step 3: Apply the audit**, `git mv` the file, repoint the two plans, and reword the fourth box of the remediation plan's "When the VM pass has run" from "the upgrade from 9.0.0" to "the upgrade from the release before".
- [ ] **Step 4: Check and commit.** The Unit box's two greps. One docs commit to `main`.
- [ ] **Step 5: After B1.** `gh release view v9.2.0 --json tagName,publishedAt,assets --jq '[.tagName,.publishedAt,(.assets|length)]'` and `git rev-parse v9.2.0^{commit}`. Fill the Build line. One docs commit.
- [ ] **Step 6: The owner runs the pass.** Not a step of this plan's builders.

### PR B3: After the pass

No task is written here. The remediation plan's section "When the VM pass has run" is the procedure: fill the Results table, treat a step he could not follow as a fault of the checklist, turn each failed line into a task with its failing test first and an audit on another model, and list the checks not run with the reason. Those tasks join the remediation plan and ship in a release of their own (decision 2).

*Since 2026-11-29: the remediation plan is in `./`, moved on the owner's word of that day, and takes no new task. Its four boxes are copied here from that section and are tracked here. A task the pass adds needs a plan that stays in this folder: a new remediation plan, as decision 2 words it. Nobody has written it.*

- [ ] Fill the checklist's Results table from what he reports, and commit it.
- [ ] A step he could not follow as written is a fault of the checklist. Fix the step and say so. It is not a product finding.
- [ ] Each line marked failed becomes a task, written the way remediation Tasks 1 to 4 are: the failing test first, checked against the code on another model before the task is committed.
- [ ] Checks not run are listed with the reason: the upgrade from 9.0.0 (VM-3, VM-4), ZCode (VM-12), and any check that needs an agent other than Claude Code that he leaves for later.

- [ ] **Depends on:** the owner's pass. **Files:** the checklist's Results table, then the remediation plan. **Unit, live, perf:** set by each task the pass adds.

### PR B4: Gateway phase 1, made ready to build

The plan is [`2026-11-25-apps-gateway-phase-1.md`](2026-11-25-apps-gateway-phase-1.md): six tasks, one PR of six commits, branch `feat/apps-gateway-page` (read). An audit against `main` on 2026-11-28 found it needs no text change (the lead's statement of that audit, whose report I did not find and did not re-run). Decision 8 puts the build after the release. Two things to settle first, both small. *Since 2026-11-30 UTC: 9.2.0 is released, and on the owner's word the plan was reviewed, researched and revised that evening. It now carries four corrections and six design changes, with the evidence in [`../../research/completed/2026-11-29-apps-gateway-phase-1-review.md`](../../research/completed/2026-11-29-apps-gateway-phase-1-review.md), and the revised text was audited by building. Task B4.2 Step 2's check is in the plan as Task 1 Step 3b. One of the six, the idle and absolute limits on a web sign-in, adds to O-11: he accepted it that evening, one hour and eight hours ("Accept 1 h and 8 h"). GATE B-2 is the go-ahead alone.* *Since, the same night: built and merged as PR 221 (`f4556832`). GATE B-2 is done and PR B4 is off the list of what is left. Left now: the VM checklist's retarget (PR B2), the VM pass (PR B3), PR D3, the C-3 count, and his read of Task G2.1's entries.*

- [ ] **Depends on:** B1 for the build. Tasks B4.1 and B4.2 depend on nothing.
- [ ] **Files it edits:** none expected. At most `docs/superpowers/specs/2026-11-24-claude-apps-gateway-management.md`.
- [ ] **Unit, live, perf:** the phase 1 plan's own.

#### Task B4.1: The spec and the plan's two choices agree

The plan says two of its author's choices are written into the spec "in the commit that adds this plan": the secrets store moves to phase 2, and whether a gateway has an admin API belongs to a person's identity. The lead's brief says the audit found the spec not edited. The repo says it was: commit `26616b96` changes 20 lines of the spec, and both choices are in the spec today (read, mine, `git show 26616b96` and the spec's "The data shape" and "Build order"). This step proves which.

- [ ] **Step 1:** `grep -n "adminApi" docs/superpowers/specs/2026-11-24-claude-apps-gateway-management.md`. Expected: no output. `grep -n "no-admin-api" <the spec>`. Expected: two lines, the identity type and the rule under it. `grep -n "secrets store" <the spec>`. Expected: two lines, the "There is no secrets store" finding and the phase 2 row of "Build order". All three run by me today with that result.
- [ ] **Step 2:** Tick this task with Step 1's output. The audit of 2026-11-28 is recorded in the remediation plan, Task 11 Step 2: it found one stale line of the phase 1 plan, its Delivery note, corrected the same day, and named no line of the spec (read by this plan's audit).

#### Task B4.2: The import cycle through `config.ts` loads

Phase 1 Task 1 has `config.ts` call `normalizeClaudeAppsGatewayUrl`, which lives in `agents/claude-apps-gateway/session-store.ts`. That file imports `proxy/system-proxy-fetch`, which imports `config/config` (read). So the task adds a cycle. `config.ts` already sits in one of the same shape through `agents/local-providers/codex`, which imports the same fetch module (read).

- [ ] **Step 1: Settled by prototype, 2026-11-28 (run, mine).** The build of phase 1 comes after remediation Task 26, which changes `system-proxy-fetch.ts`'s import from `config/config`. The audit read `task-26-narrow.patch`: it adds one named import, a type and one module `let`, and no call at module level, so the cycle below loads the same way after it (read, not run again). In a scratch worktree at `7bdb261c`, `config.ts` imported that function and exported a caller of it. Three probe tests each imported a different module of the cycle first (`config/config.ts`, `proxy/system-proxy-fetch.ts`, `session-store.ts`), called the function, and ran `loadAppConfig()` under a temporary home. Result: 3 of 3 pass, `npm run typecheck` passes, and the architecture suite is 220 of 220 with the import in place. The cycle loads from every entry, because each side uses the other only inside a function body.
- [ ] **Step 2: The builder's check**, in phase 1 Task 1, after its Step 3: `node build/test.mjs core && node --test .test-dist/core/test/unit/config/<the task's test>.test.js`. Expected: PASS, with no `Cannot access` or `before initialization` in the output. If the builder adds a top-level call across the cycle, that error appears: move the call into a function.
- [x] **Step 3: GATE B-2. The owner's go-ahead to build phase 1**, after B1. The build follows the phase 1 plan and the method of Task A1.1.

### Not in this phase

- The VM pass itself. It is the owner's.
- The `llmr.5` fork release. It is GATE G-3 and does not hold 9.2.0.
- Windows and Linux installs of 9.2.0. They are OFF-5 to OFF-8 of the checklist, his machines.
- A line in the notes about a downgrade mis-pricing a tiered row (F-PRICE-40). Task 28 files it as a limit whose note is owed only if downgrades are supported, which nobody has said.

### Open with the owner

Each gate here is a row of the table at the top of Phase G.

- **GATE B-1.** The release of 9.2.0. Default: no release.
- **The notes draft.** He reads it before the cut (Task B1.1 Step 4).
- **GATE B-2.** The go-ahead for gateway phase 1, after the release. Default: not built.
- **Not a gate, for his information.** VM-3 can now be run from 9.1.0 to 9.2.0. It stays out under his decision of 2026-11-27 unless he says otherwise.


---

## Phase C: the cost a user sees

After this phase a cost in LLM Router is either right, marked as approximate, or absent with a true reason. Three things change for a user. A Logs row that is open when its price lands shows the price. Costs that waited for a price catalog are priced the next time anyone looks at the Overview, where today they wait for the next request or the next launch, and the "prices could not be loaded" notice follows the network within five minutes. A fast, priority or flex request shows its cost with a tilde and says it was priced at the standard rate, where today it shows about half the real charge as exact.

Rows closed by code: F-PRICE-24, F-PRICE-21, F-PRICE-26 and F-TEST-16 (PR C1). F-PRICE-18, F-PRICE-20, F-PRICE-19, F-PRICE-10, F-PRICE-14, F-PRICE-23, F-PRICE-22, F-PRICE-17, F-PRICE-38 and F-PRICE-41 (PR C2; the last two are PR 180's findings, the ids remediation Task 28 gives them). F-PRICE-7, with the docs line F-PRICE-35 asks for (PR C3). Rows answered without code are under "Not in this phase". Four questions are the owner's, under "Open with the owner".

Everything here was checked at `main` `7bdb261c`. "Run, mine" means I ran it on 2026-11-28 in a scratch worktree of that commit, under the test runner's temporary home. "Read, mine" means I read the code at that commit. The triage (`triage-price-logs-label-ui.md`) read the code and ran nothing.

**Landing order: C1, then C2, then C3.** C1 is the smallest change with the widest reach (every user who opens a Logs row before its price lands). C2 removes the one root behind four rows. C3 is the largest and adds a column to both tables.

| PR | Branches from | May touch |
|---|---|---|
| C1 | `main`, independent | `packages/ui/src/pages/home/shared/logs.ts`, `components/network-logs.tsx`, `components/dashboard.tsx`, `packages/core/src/contracts/app.ts` (`costBasisFor`), `packages/ui/test/unit/usage-format.test.ts`, `packages/ui/test/component/cost-basis-extra.test.tsx`, `packages/core/test/integration/usage/cost-basis-extra.test.mjs` |
| C2 | `main`, independent of C1, though both edit `core/test/integration/usage/cost-basis-extra.test.mjs` (different tests, whichever merges second rebases) | `packages/core/src/usage/store.ts`, `packages/core/src/gateway/application/gateway-service.ts`, `packages/core/test/integration/usage/usage-sweep.test.mjs`, `usage-store.test.mjs`, `cost-basis-extra.test.mjs`, one new file `packages/core/test/unit/gateway/usage-pricing-no-config.test.mjs` |
| C3 | `main` after C1, C2 and D4 have merged (it edits `shared/usage.ts`, `network-logs.tsx`, `contracts/app.ts`'s `costBasisFor`, `usage/store.ts` and `request-log-store.ts`). `contracts/app.ts` is also E2's (`GatewayStatus`): whichever merges second rebases | `packages/core/src/usage/response-usage.ts`, `usage/store.ts`, `observability/request-log-store.ts`, `contracts/app.ts`, `packages/ui/src/pages/home/shared/usage.ts`, `components/network-logs.tsx`, `docs/src/content/docs/en/configuration/overview.md`, and their tests |

The single-file commands below assume the repo root. Core files that start the gateway child need `LLMR_TEST_GATEWAY_ENTRY="$PWD/node_modules/@the-next-ai/ai-gateway/bin/next-ai-gateway.js"`. None of the files named in this phase does.

---

### PR C1: A Logs row and a zero cost show what the totals show. **Review-gated**

- [ ] **Depends on:** nothing. Branch `fix/cost-display` from `main`.
- [ ] **Files:** the C1 row of the table above.
- [ ] **The one change:** the UI reads a cost from the freshest copy it has, and a cost of zero has the same basis in a row as in the total.
- [ ] **Result you see:** open a Logs row whose cost reads `-`, wait for its price, and the open row shows the cost and its price source without being closed. A $0 gateway charge reads `$0.00` on the row and in the total.
- [ ] **Unit:** `node build/test.mjs ui && node --test .test-dist/ui/test/unit/usage-format.test.js .test-dist/ui/test/component/cost-basis-extra.test.js`, and `node build/test.mjs core && node --test .test-dist/core/test/integration/usage/cost-basis-extra.test.js`, all pass. Then the gate with `npm run test:ui`. The audit built C1.1 to C1.4 from this text (C1.2 as corrected below) and ran the gate on C1 with C2 and C3 on top: typecheck and lint pass, architecture 220 of 220, core 2,584 tests with 2,568 passed and 16 skipped, UI 341 of 341.
- [ ] **Live (joins the VM pass list, decision 1; the PR does not wait for it):** in the desktop app with the network blocked for `models.dev`, `openrouter.ai` and `raw.githubusercontent.com`, send one request, open its Logs row (Cost `-`, Price source "Not priced yet"), unblock the network, and leave the row open. Pass: within one list refresh after the price lands the open row's Cost is a dollar figure and Price source names a catalog. Fail: it still reads `-` until the row is closed and reopened.
- [ ] **Perf:** none: no hot path. One object spread for the one expanded row per render.

#### Task C1.1: An expanded Logs row takes its cost and tokens from the list (F-PRICE-24)

The fault (read, mine; the triage's read agrees). `loadLogDetail` returns early when `detailById[id]` exists (`network-logs.tsx:405`), and the expanded row renders `detailById[item.id] ?? item` (`:683`, `:697`). The list refreshes and the cached detail does not, so a price that lands after the row was opened never reaches it.

The fix is a render-time merge and no refetch. The detail adds the bodies and headers. The list item is the newer copy of everything else. Only the cost and the token counts are taken from it, so a body the detail loaded is never replaced by the list's empty one. Not fixed, and stated: a raw trace that replaces a row's bodies after it was opened still shows the old bodies until the row is reopened.

**Files:**
- Modify: `packages/ui/src/pages/home/shared/logs.ts` (new export, after `formatLogTokenSummary`)
- Modify: `packages/ui/src/pages/home/components/network-logs.tsx:683`, `:697`, and the import list at `:5-17`
- Test: `packages/ui/test/unit/usage-format.test.ts`

**Interfaces:**
- Produces: `expandedLogEntry(item: RequestLogEntry, detail: RequestLogEntry | undefined): RequestLogEntry`

- [ ] **Step 1: Write the failing test** in `usage-format.test.ts`, importing `expandedLogEntry` from `@llmr/ui/pages/home/shared/logs.ts`.

```ts
test("an open Logs row takes its cost and tokens from the list and its bodies from the loaded detail", () => {
  const body = { bytes: 2, encoding: "utf8", text: "{}", truncated: false };
  const item = { costBasis: "listed", costSource: "models.dev", costUsd: 0.5, id: 7, inputTokens: 10, outputTokens: 2, totalTokens: 12 } as unknown as RequestLogEntry;
  const detail = { costBasis: "unknown", costSource: "", id: 7, inputTokens: 0, outputTokens: 0, requestBody: body, totalTokens: 0 } as unknown as RequestLogEntry;
  assert.equal(expandedLogEntry(item, undefined), item);
  const shown = expandedLogEntry(item, detail);
  assert.deepEqual([shown.costBasis, shown.costSource, shown.costUsd, shown.totalTokens], ["listed", "models.dev", 0.5, 12]);
  assert.equal(shown.requestBody, body);
});
```

- [ ] **Step 2: Run it.** `node build/test.mjs ui && node --test .test-dist/ui/test/unit/usage-format.test.js`. Expected: the build fails, `No matching export in "packages/ui/src/pages/home/shared/logs.ts" for import "expandedLogEntry"` (the audit's run).
- [ ] **Step 3: Implement `expandedLogEntry`.** With no detail it returns `item` itself. With one it returns the detail with these fields from `item`: `cacheReadTokens`, `cacheWriteTokens`, `costBasis`, `costSource`, `costUsd`, `inputTokens`, `outputTokens`, `reasoningTokens`, `totalTokens`.
- [ ] **Step 4: Use it** at both call sites: `item={expandedId === item.id ? expandedLogEntry(item, detailById[item.id]) : item}`, and add `expandedLogEntry` to the file's import from `../shared/index`, which re-exports `logs.ts`. esbuild builds the tests without the import and the page then throws when a row opens; only `npm run typecheck` reports it (the audit's run).
- [ ] **Step 5: Run the test again.** Expected: pass.
- [ ] **Step 6: Prove it.** Mutant: return `detail ?? item`. The test fails on `"unknown" !== "listed"`.
- [ ] **Step 7: Commit.** `git add packages/ui/src/pages/home/shared/logs.ts packages/ui/src/pages/home/components/network-logs.tsx packages/ui/test/unit/usage-format.test.ts && git commit -m "fix(logs): an open row shows the cost its list row has"`

#### Task C1.2: A cost of zero carries no tilde (F-PRICE-21)

The fault (read, mine). A $0 `gateway_billing` row has the basis `estimate` (`costBasisFor`, `contracts/app.ts:2320-2328`), so `formatCost` prints `~$0.00`. The total's basis is `estimate` only when `estimatedCostUsd > 0` or a request has no price (`totalCostBasis`, `:2427-2432`), so the total prints `$0.00`.

**Corrected by the audit.** The first draft put the rule in `formatCost` (no tilde when the cost is 0). Built from that text, it fails `a total shows a tilde when part of it is approximate or missing, and a dash when nothing is priced` (`usage-format.test.ts:123`): a $0 total beside a request with no price is approximate and must keep `~$0.00`. An agent run's cost on the Agent Analysis page has the same shape (its basis is `totalCostBasis`, `request-log-store.ts:3824`, drawn by `formatCost` at `dashboard.tsx:5479`). So the rule goes where a row's basis is decided: a cost of exactly 0 that is not the user's own is `listed`. It adds 0 to the estimate sum either way, so the SQL totals and the matrix test agree with no change (the audit's run: the matrix and every cost suite pass). The register's "count estimates by rows" is not needed.

**Files:**
- Modify: `packages/core/src/contracts/app.ts:2320-2328` (`costBasisFor`)
- Test: `packages/core/test/integration/usage/cost-basis-extra.test.mjs`

**Interfaces:**
- Produces: `costBasisFor` returns `"listed"` for `costUsd === 0` with any source but `custom`. PR C3's tier line goes between the `custom` line and this one.

- [ ] **Step 1: Write the failing test** in `cost-basis-extra.test.mjs`:

```js
test("a cost of exactly zero that is not the user's own is listed, not an estimate", () => {
  assert.equal(costBasisFor({ billableTokens: 10, costSource: "gateway_billing", costUsd: 0 }), "listed");
  assert.equal(costBasisFor({ billableTokens: 10, costSource: "gateway_billing", costUsd: 0.5 }), "estimate");
  assert.equal(costBasisFor({ billableTokens: 10, costSource: "custom", costUsd: 0 }), "user");
  assert.equal(costBasisFor({ billableTokens: 0, costSource: "gateway_billing", costUsd: 0 }), undefined);
});
```

- [ ] **Step 2: Run it.** `node build/test.mjs core && node --test .test-dist/core/test/integration/usage/cost-basis-extra.test.js`. Expected: 8 tests, 1 fails, `'estimate' !== 'listed'` (the audit's run).
- [ ] **Step 3: In `costBasisFor`,** after the `custom` line, return `"listed"` when `row.costUsd === 0` or the source is listed.
- [ ] **Step 4: Run it again,** then `usage-store.test.js`, `usage-sweep.test.js` and `request-log-store.test.js` in core, and `cost-basis-extra.test.js` and `usage-format.test.js` in the UI. Expected: all pass. The UI's pinned `formatCost(0, "estimate")` stays `"~$0.00"`: a total can be an estimate at $0 (the audit's run).
- [ ] **Step 5: Prove it.** Remove `row.costUsd === 0 ||`. The new test fails on its first assertion. Put it back.
- [ ] **Step 6: Commit.** `git commit -m "fix(usage): a cost of zero is listed, not an estimate"`

#### Task C1.3: The Overview renders a snapshot with no price sources (F-PRICE-26)

`usageStats.priceSources.filter` throws on `undefined` (`dashboard.tsx:417`, read, mine). No product path sends such a snapshot. It is one guard, kept because the failure is a blank Overview.

**Files:**
- Modify: `packages/ui/src/pages/home/components/dashboard.tsx:417`
- Test: `packages/ui/test/component/cost-basis-extra.test.tsx`

- [ ] **Step 1: Write the failing test.**

```tsx
test("the Overview renders a snapshot that has no price sources", () => {
  const { priceSources: _omitted, ...older } = usageStats("7d", {});
  assert.doesNotThrow(() => renderToStaticMarkup(
    <OverviewView overviewWidgets={[]} providerAccounts={[]} setUsageRange={() => undefined} usageRange="7d" usageStats={older as ReturnType<typeof usageStats>} onWidgetsChange={() => undefined} />
  ));
});
```

- [ ] **Step 2: Run it.** Expected: fail with `TypeError: Cannot read properties of undefined (reading 'filter')` (the audit's run).
- [ ] **Step 3: Read `(usageStats.priceSources ?? [])`** at `:417`.
- [ ] **Step 4: Run it again.** Expected: pass.
- [ ] **Step 5: Commit.** `git commit -m "fix(overview): render a usage snapshot that has no price sources"`

#### Task C1.4: The "Gateway user" line has a test (F-TEST-16). Tests only

`network-logs.tsx:1039` draws "Gateway user" from `forwardedUserEmail`, then `forwardedUserId`, and no UI test names it (the research's read, and the audit's grep). The test passes on `main` and is here for the mutant it kills. It goes in C1 because it renders `LogExpandedDetails` in the file C1 already changes.

**Files:**
- Test: `packages/ui/test/component/cost-basis-extra.test.tsx`, with that file's own `logEntry` and `metric`

- [ ] **Step 1: The test.**

```tsx
test("an expanded Logs row names the gateway user by e-mail, then by id, and has no such line without one", () => {
  const html = (patch: Partial<RequestLogEntry>) => renderToStaticMarkup(<LogExpandedDetails entry={{ ...logEntry, ...patch }} />);
  assert.equal(metric(html({ forwardedUserEmail: "dev@example.com", forwardedUserId: "user-1" }), "Gateway user"), "dev@example.com");
  assert.equal(metric(html({ forwardedUserId: "user-1" }), "Gateway user"), "user-1");
  assert.doesNotMatch(html({}), /Gateway user/);
});
```

- [ ] **Step 2: Run it.** Expected: PASS (the audit's run).
- [ ] **Step 3: Prove it.** Swap the two fields in that line of `network-logs.tsx`. Expected: FAIL, `'user-1' !== 'dev@example.com'` (the audit's run). Revert.
- [ ] **Step 4: Commit.** `git commit -m "test(logs): pin the Gateway user line of an expanded row"`

The live look the research asks for, one rendered "Gateway user" line, is in the window checks of the Apps gateway, VM-34.

---

### PR C2: Reading the totals prices what is waiting

- [ ] **Depends on:** nothing. Branch `fix/usage-pricing-on-read` from `main`. It shares no file with C1.
- [ ] **Files:** the C2 row of the table above.
- [ ] **The one change:** a read of the usage totals loads a due price catalog and prices the waiting rows. Today only a request does.
- [ ] **Result you see:** after a price-source outage, open the Overview with no new request. Within five minutes of the network's return the notice goes and the missing costs appear.
- [ ] **Unit:** `node build/test.mjs core && node --test .test-dist/core/test/integration/usage/usage-sweep.test.js .test-dist/core/test/integration/usage/usage-store.test.js .test-dist/core/test/integration/usage/cost-basis-extra.test.js .test-dist/core/test/unit/gateway/usage-pricing-no-config.test.js`, all pass. Then the gate of the remediation plan's Global Constraints. The audit built Tasks C2.1, C2.6 and C2.7 from this text, the copied-row and NULL tests in the split form written here: each failed on `main` as stated and passed after.
- [ ] **Live (joins the VM pass list; the PR does not wait for it):** on the VM, block the three catalog hosts, start the app, send two requests, and confirm the Overview shows the notice and the rows show `-`. Unblock the hosts and send nothing. Pass: within six minutes, with the Overview open, the notice is gone and both rows show a cost in the Overview and in Logs. Fail: either still waits after six minutes with no new request. Second scenario: `llmr serve --no-gateway` beside a running desktop app, hosts blocked. Pass: the web Overview of the `serve` process shows the notice. It never did before.
- [ ] **Perf:** metric, the sweep's page query with nothing waiting, on 500,000 `usage_events` rows spread over 90 days, in memory, median of 9. Probe: the script in the PR's evidence comment (the two `SELECT`s, trunk's and the new one). Trunk baseline measured first: 12.0 ms. The prototype: 14.3 ms (run, mine, this Mac). Fails at 50 ms. The query runs once per catalog load, which is once a day, or every five minutes while a source fails.

**The root, and the design.** F-PRICE-18, 20, 19 and 10 are one fault told four times: the catalog loads and the sweep runs only from `record()` (`usage/store.ts:300-303`) and from the request pipeline (`pipeline.ts:294-296`). A process with no request never does either (read, mine).

The reader is the clock. `getStats` and `getTotalsSince` already run on every Overview poll, every 5 seconds while the window is visible (`App.tsx:489`), and on every tray read. Both call one new private method after the copy from Logs. It starts the existing guarded load-then-sweep when the catalog is due, or when the copy just inserted rows. No timer is added: a timer would price for nobody when no window is open, and a row nobody reads cannot be wrong.

- F-PRICE-18. A waiting row is priced by the next read after the catalog is due. A failed source is due again after 5 minutes (`failedSourceRetryMs`, `pricing-service.ts:105`).
- F-PRICE-20. The status is reloaded by the same call. It is fresh to within 5 minutes while a source fails. An outage that begins after a good load stays silent until that load is 24 hours old: the prices in memory are still the ones in use, so nothing shown is wrong. That half stays, stated.
- F-PRICE-10. The copy from Logs reports how many rows it inserted, and a copy that inserted any starts a sweep even with a fresh catalog.
- F-PRICE-19. A process that serves no gateway now loads the catalog when its Overview is read, so its notice shows. No status is carried between processes.

One guard comes with it. Such a process has no config (`gateway-service.ts:524` is the only assignment, in `startGateway`), so its sweep would price by the catalog alone and miss a user's own price. `resolvePrice` in the connection (`gateway-service.ts:179`) therefore answers `no-catalog` while `this.config` is unset. Its rows wait for the process that serves.

Every claim above was prototyped (run, mine): the eight tests of Tasks C2.1 to C2.6 failed on `main` and passed on the prototype, the related suites passed 175 of 176 with the one planned flip (Task C2.2), and `npm run typecheck` passed. The prototype patch is not kept in the repo. The audit's rebuild of Task C2.1: on `main` the copied row stays `{ cost_source: 'request_log', cost_usd: null }`, after Step 3 it is priced, and with Mutant B it stays unpriced (its run).

#### Task C2.1: A read of the totals loads a due catalog and prices the waiting rows (F-PRICE-18, F-PRICE-20, F-PRICE-19, F-PRICE-10)

**Files:**
- Modify: `packages/core/src/usage/store.ts` (`getStats` `:476`, `getTotalsSince` `:494`, `backfillFromRequestLogs` `:577-605`, `backfillFromAttachedRequestLog` `:617-692`)
- Modify: `packages/core/src/gateway/application/gateway-service.ts:179`
- Test: `packages/core/test/integration/usage/usage-sweep.test.mjs`
- Create: `packages/core/test/unit/gateway/usage-pricing-no-config.test.mjs`

**Interfaces:**
- Produces: `private priceAfterRead(database: SqlDatabase, copiedRows: number): void` on `UsageStore`. `backfillFromRequestLogs` and `backfillFromAttachedRequestLog` return the number of rows inserted (`number`, 0 on every early return and on failure).

- [ ] **Step 1: Write the failing tests** in `usage-sweep.test.mjs`, with that file's own `open`, `row`, `until`, `settle`, `price` and `event`.

```js
test("a waiting row is priced by a stats read when the catalog is due, with no later request", async () => {
  let due = false;
  let loads = 0;
  const { dir, row, store } = open("llmr-usage-sweep-read-", { loadPriceCatalog: async () => { loads += 1; }, priceCatalogNeedsRefresh: () => due });
  try {
    let outcome = { state: "no-catalog" };
    const sent = [];
    store.connectPricing({ enqueueRequestLogPrices: (updates) => sent.push(...updates), resolvePrice: () => outcome });
    await store.record({ ...event, requestId: "waiting" });
    await store.getStats("24h");
    await settle();
    assert.equal(loads, 0);
    assert.deepEqual(row("waiting"), { cost_source: "", cost_usd: null });
    due = true;
    outcome = price;
    await store.getStats("24h");
    await until(() => row("waiting").cost_usd !== null);
    assert.equal(loads, 1);
    assert.deepEqual(row("waiting"), { cost_source: "litellm", cost_usd: 1 });
    assert.deepEqual(sent.map((update) => update.requestId), ["waiting"]);
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a read of the totals since a date loads a due catalog too", async () => {
  let loads = 0;
  const { dir, store } = open("llmr-usage-sweep-totals-read-", { loadPriceCatalog: async () => { loads += 1; } });
  try {
    store.connectPricing({ enqueueRequestLogPrices: () => undefined, resolvePrice: () => ({ state: "no-catalog" }) });
    await store.getTotalsSince(new Date(0));
    await settle();
    assert.equal(loads, 1);
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});
```

A third test, "a row copied from Logs is priced by the read that copied it, with the catalog not due": build the log database as the test at `usage-sweep.test.mjs:272` does, with `resolved_model TEXT NOT NULL DEFAULT ''` and `cost_source TEXT NOT NULL DEFAULT ''` added to the `CREATE TABLE`, one row `copied` with 10 input and 1 output tokens, a store with `priceCatalogNeedsRefresh: () => false` and `resolvePrice: () => price`, one `getStats("24h", { includeProxy: true })`, then `until` the usage row has a cost. Assert `{ cost_source: "litellm", cost_usd: 1 }`.

And the new file `usage-pricing-no-config.test.mjs`. It imports the real `gatewayService` module, which is never started, so the connection it made in its constructor has no config.

```js
import assert from "node:assert/strict";
import test from "node:test";
import "@llmr/core/gateway/application/gateway-service.ts";
import { usagePriceCatalogStatus } from "@llmr/core/models/pricing-service.ts";
import { usageStore } from "@llmr/core/usage/store.ts";

test("a process that serves no gateway loads the catalog on a stats read and prices no row", async () => {
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.includes("litellm")) return Response.json({ "known-model": { input_cost_per_token: 0.000001, output_cost_per_token: 0.000001 } });
    if (url.includes("models.dev")) return Response.json({ lab: { models: { "known-model": { cost: { input: 1, output: 1 } } } } });
    return Response.json({ data: [{ id: "lab/known-model", pricing: { completion: "0.000001", prompt: "0.000001" } }] });
  };
  await usageStore.record({ durationMs: 1, method: "POST", model: "known-model", path: "/v1/messages", price: { state: "no-catalog" }, provider: "lab", requestId: "waiting", statusCode: 200, usage: { inputTokens: 10, outputTokens: 1 } });
  const deadline = performance.now() + 2_000;
  while (usagePriceCatalogStatus().length === 0 && performance.now() < deadline) {
    await usageStore.getStats("24h");
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.deepEqual(usagePriceCatalogStatus().map((status) => [status.source, status.failing ?? false]), [["litellm", false], ["models.dev", false], ["openrouter", false]]);
  await new Promise((resolve) => setTimeout(resolve, 100));
  const row = (await usageStore.getDatabase()).prepare("SELECT cost_source, cost_usd FROM usage_events WHERE request_id = 'waiting'").get();
  assert.deepEqual({ ...row }, { cost_source: "", cost_usd: null });
});
```

The file leaves `fetch` stubbed on purpose. Restoring it and reloading the catalog in a `finally` reaches the real hosts, and the network guard fails the file (run, mine: "3 connections to an outside host were refused").

- [ ] **Step 2: Run them.** `node build/test.mjs core && node --test .test-dist/core/test/integration/usage/usage-sweep.test.js .test-dist/core/test/unit/gateway/usage-pricing-no-config.test.js`. Expected on `main` (run, mine, with a local copy of the helpers): the first two fail on `0 !== 1`, the copied row keeps `cost_usd: null`, and the no-config test fails on an empty status list.
- [ ] **Step 3: Implement.** `backfillFromAttachedRequestLog` returns `Number(...run(...).changes)`. `backfillFromRequestLogs` returns that count, and 0 on its early return and when both attempts throw. `priceAfterRead` calls `this.priceUnpricedEventsAfterCatalogLoads(database)` when `copiedRows > 0 || this.priceCatalogNeedsRefresh()`. `getStats` and `getTotalsSince` call `this.priceAfterRead(database, this.backfillFromRequestLogs(database, since))`. `priceUnpricedEventsAfterCatalogLoads` keeps its `if (!pricing) return;`, so the existing test "a store that was never connected to the rule records a waiting row and never loads a catalog" stays true.
- [ ] **Step 4: Guard the connection** in `gateway-service.ts:179`: `resolvePrice: (provider, model) => this.config ? resolveRequestPrice(this.config, provider, model) : { state: "no-catalog" }`, with a one-line comment giving the why (no config means no user prices, so the rows wait for the process that serves).
- [ ] **Step 5: Run the tests again.** Expected: all pass (run, mine).
- [ ] **Step 6: Prove it.** Mutant A: drop the `this.config ?` guard. The no-config test fails, the row is priced (run, mine). Mutant B: call `priceAfterRead` with a literal 0. The copied-row test fails.
- [ ] **Step 7: Commit.** `git commit -m "fix(usage): a read of the totals loads a due price catalog and prices the waiting rows"`

#### Task C2.2: A row whose price gives no amount is marked once (F-PRICE-14)

A `priced` outcome whose `estimateCost` returns nothing is not pushed (`store.ts:383`), so every sweep resolves the row again (read, mine). After this task it is marked `unpriced` in both tables, the same end as a model no catalog prices. This also removes the last reason for the 7-day window, which Task C2.3 deletes.

**Files:**
- Modify: `packages/core/src/usage/store.ts:383`
- Test: `packages/core/test/integration/usage/usage-sweep.test.mjs:225-238`

- [ ] **Step 1: Rewrite the pinned test** at `:225`. New name: "a row whose resolved price gives no amount for its tokens is marked unpriced once, in both tables". Keep its setup, count the calls to `resolvePrice` for `input-only` in a variable `resolved`, and replace its assertions with:

```js
    await until(() => row("zero").cost_source !== "");
    assert.deepEqual(row("zero"), { cost_source: "unpriced", cost_usd: null });
    assert.deepEqual(sent.filter((update) => update.requestId === "zero"), [{ price: { state: "unpriced" }, requestId: "zero" }]);
    const before = resolved;
    await store.record({ ...event, requestId: "again" });
    await until(() => row("again").cost_usd !== null);
    assert.equal(resolved, before);
```

- [ ] **Step 2: Run it.** Expected: fail, the row stays `{ cost_source: "", cost_usd: null }` (run, mine, in an equivalent form).
- [ ] **Step 3: Replace `:383`** with `outcomes.push(cost ? { ...base, cost, price: outcome } : { ...base, price: { state: "unpriced" } });`.
- [ ] **Step 4: Run it again.** Expected: pass.
- [ ] **Step 5: Commit.** `git commit -m "fix(usage): a row whose price gives no amount is marked unpriced once"`

#### Task C2.3: The sweep has no age limit (F-PRICE-23)

"Not priced yet" is false for a waiting row older than 7 days, because the sweep never reads it (`unpricedUsageSweepWindowMs`, `store.ts:163`, `:338`, `:350`). The register suggests a wording change. Deleting the window makes the words true instead. Its comment gives its reason, "rows for models no catalog prices are not rescanned forever". Since PR 176 such a row is marked `unpriced` and skipped, and Task C2.2 marks the one shape that was left. Rows are deleted after 90 days (`usageEventRetentionMs`, `:166`), which bounds the scan. See the PR's perf box.

What a user sees once, on the first sweep after the upgrade: any request of the last 90 days that still has no cost and no source is priced at today's catalog price, and the 30-day total rises by that much. The 7-day window did the same for younger rows.

**Files:**
- Modify: `packages/core/src/usage/store.ts:162-163`, `:338`, `:350`, `:357`
- Test: `packages/core/test/integration/usage/usage-sweep.test.mjs`

- [ ] **Step 1: Write the failing test.**

```js
test("a waiting row older than seven days is priced when the catalog arrives", async () => {
  const { dir, row, store } = open("llmr-usage-sweep-old-row-");
  try {
    let outcome = { state: "no-catalog" };
    store.connectPricing({ enqueueRequestLogPrices: () => undefined, resolvePrice: () => outcome });
    await store.record({ ...event, createdAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString(), requestId: "old" });
    await settle();
    outcome = price;
    await store.getStats("30d");
    await until(() => row("old").cost_usd !== null);
    assert.deepEqual(row("old"), { cost_source: "litellm", cost_usd: 1 });
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});
```

- [ ] **Step 2: Run it.** Expected: fail, `cost_usd` stays `null` (run, mine).
- [ ] **Step 3: Delete** the constant with its comment, the `since` line, the `AND created_at >= ?` line and the `since` parameter.
- [ ] **Step 4: Run the whole file.** Expected: pass.
- [ ] **Step 5: Measure the perf box** and put both numbers in the PR's evidence comment.
- [ ] **Step 6: Commit.** `git commit -m "fix(usage): the sweep prices a waiting row of any age"`

#### Task C2.4: A row whose routed model has no price is priced by its own model (F-PRICE-38)

Since PR 180 a row copied from Logs is priced by `price_model`, which holds the Logs row's `resolved_model`. For a virtual model profile that is the profile's name, which no catalog lists, so the row ends `unpriced` where `main` before PR 180 priced it (the register's "owner's answers", run there). The register's recommendation is built as written: the sweep tries `model` when `price_model` gives no price.

**Files:**
- Modify: `packages/core/src/usage/store.ts:363`
- Test: `packages/core/test/integration/usage/usage-sweep.test.mjs`

- [ ] **Step 1: Write the failing test.**

```js
test("a row whose routed model has no price is priced by its own model", async () => {
  const { dir, row, store } = open("llmr-usage-sweep-virtual-model-");
  try {
    const sent = [];
    store.connectPricing({ enqueueRequestLogPrices: (updates) => sent.push(...updates), resolvePrice: (_provider, model) => model === "known-model" ? price : { state: "unpriced" } });
    await store.record({ ...event, priceModel: "my-profile", requestId: "virtual" });
    await until(() => row("virtual").cost_source !== "");
    assert.deepEqual(row("virtual"), { cost_source: "litellm", cost_usd: 1 });
    assert.deepEqual(sent, [{ price, requestId: "virtual" }]);
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});
```

- [ ] **Step 2: Run it.** Expected: fail, `cost_source: "unpriced"` (run, mine).
- [ ] **Step 3: At `:363`,** resolve by `price_model || model` first. When that outcome is `unpriced`, `price_model` is set and it differs from `model`, resolve by `model` and use that outcome. A `no-catalog` first outcome is kept, so the row waits.
- [ ] **Step 4: Run it again.** Expected: pass. The test at `:240` ("priced by the routed model the log row holds") still passes: the routed model wins when it has a price.
- [ ] **Step 5: Commit.** `git commit -m "fix(usage): price a row by its own model when its routed model has no price"`

#### Task C2.5: A row that states only a total token count is counted (F-PRICE-22)

`priced_request_count`, `unpriced_request_count` and the estimate sum all test `billableTokensSql`, the sum of the four split counts (`store.ts:1006-1015`). A row with `total_tokens` alone is in none of them, the sweep's `WHERE` skips it (`:353`), and its basis is undefined (`toStoredUsageEvent`, `:983`), so the total shows no "requests without a price" (read, mine). No price can be put on a total with no split. After this task the row counts as a request without a price and the sweep marks it `unpriced`, through Task C2.2's line.

**Files:**
- Modify: `packages/core/src/usage/store.ts:353`, `:983`, `:1006`
- Test: `packages/core/test/integration/usage/usage-sweep.test.mjs`, `packages/core/test/integration/usage/cost-basis-extra.test.mjs:48`

- [ ] **Step 1: Write the failing test** in `usage-sweep.test.mjs`.

```js
test("a row that states only a total token count is counted as a request without a price", async () => {
  const { dir, row, store } = open("llmr-usage-sweep-total-only-");
  try {
    store.connectPricing({ enqueueRequestLogPrices: () => undefined, resolvePrice: () => price });
    await store.record({ ...event, requestId: "total-only", usage: { totalTokens: 50 } });
    await until(() => row("total-only").cost_source !== "");
    assert.deepEqual(row("total-only"), { cost_source: "unpriced", cost_usd: null });
    const stats = await store.getStats("24h");
    assert.equal(stats.totals.unpricedRequestCount, 1);
    assert.equal(stats.totals.pricedRequestCount, 0);
    assert.equal(stats.recentRequests[0].unpricedRequestCount, 1);
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});
```

- [ ] **Step 2: Change the matrix test's expectation** at `cost-basis-extra.test.mjs:48`. `billableTokens` becomes `Math.max(<the four-part sum>, tokens.total ?? 0)`. Its `{ total: 12 }` token shape then expects the new counts for every source and cost.
- [ ] **Step 3: Run both.** Expected: the new test fails with the row left `{ cost_source: "", cost_usd: null }`, and the matrix fails at `{"costSource":"","tokens":{"total":12}}` (run, mine).
- [ ] **Step 4: Implement.** `billableTokensSql` becomes `"MAX(input_tokens + output_tokens + cache_read_tokens + cache_write_tokens, total_tokens)"` (SQLite's two-argument `MAX`). The sweep's `WHERE` uses `${billableTokensSql} > 0` in place of its own sum. `toStoredUsageEvent` passes `Math.max(<the sum>, normalizeCount(row.total_tokens))` as `billableTokens`.
- [ ] **Step 5: Run both again.** Expected: pass (run, mine).
- [ ] **Step 6: Commit.** `git commit -m "fix(usage): count a request that states only a total as one without a price"`

Not changed, and stated: the Logs row of such a request still shows `-` with no "Price source" line, because `toRequestLogEntry` (`request-log-store.ts:5323`) keeps the four-part sum. That file is not C2's.

#### Task C2.6: The copy from Logs survives a NULL `resolved_model` (F-PRICE-41)

A NULL `logs.resolved_model` fails the whole copy with `NOT NULL constraint failed: usage_events.price_model` (run, mine, and by PR 180's review). Only a hand-built log database holds one. The failure is loud, though: the fallback then duplicates the whole log database and fails again on every read after each 60-second backoff. One `COALESCE`.

**Files:**
- Modify: `packages/core/src/usage/store.ts:657`
- Test: `packages/core/test/integration/usage/usage-sweep.test.mjs`

- [ ] **Step 1: Write the failing test,** "a log row with a NULL resolved_model is still copied into the totals". Copy the test at `:272`, add `resolved_model TEXT` to the `CREATE TABLE` and insert the row with `resolved_model` NULL. Assert the usage row is `{ model: "known-model", price_model: "" }`.
- [ ] **Step 2: Run it.** Expected: fail, the usage row is missing (`{}` against `{ model: 'known-model', price_model: '' }` once spread), with `[usage] Failed to backfill usage from request logs: NOT NULL constraint failed: usage_events.price_model` on stderr (the audit's run).
- [ ] **Step 3: Select `COALESCE(logs.resolved_model, '')`** at `:657`.
- [ ] **Step 4: Run it again.** Expected: pass (run, mine, in a combined form with Task C2.1's copied-row test).
- [ ] **Step 5: Commit.** `git commit -m "fix(usage): copy a log row whose resolved model is NULL"`

#### Task C2.7: A price update the request log refuses is sent again (F-PRICE-17)

Drafted as Task D4.3. It edits the sweep, the function Tasks C2.2 to C2.5 change, so by decision 3 it is C2's last task.

The sweep prices the usage rows in a transaction and then calls `pricing.enqueueRequestLogPrices(sent)`, dropping the result (read, `usage/store.ts:386-393`). `enqueue` answers `closed` or `queue_full` (read, `request-log-runtime.ts:441-451`). A refused update leaves the usage row priced, so no later sweep picks it up and its Logs row keeps no cost.

**Corrected by the audit.** The first draft moved the offer inside the transaction and rolled the page back on a refusal. Built from that text it fails the pinned test `the sweep sends one list of at most 500 updates for each page, after the page's rows are written` (`usage-sweep.test.mjs`): the order "rows committed, then offered" is wanted, so Logs never gets a price the usage row lacks. The corrected rule keeps that order and puts the page back when the offer is refused (the audit's run: both tests pass).

**Files:**
- Modify: `packages/core/src/usage/store.ts`: `priceUnpricedEvents` (its row `SELECT`, the transaction at line 386) and the `enqueueRequestLogPrices` member of `UsagePricingConnection`, line 120
- Test: `packages/core/test/integration/usage/usage-store.test.mjs`, after `the usage sweep prices a waiting row by the connected rule and the priced model, ...`

**Interfaces:**
- Produces: `enqueueRequestLogPrices: (updates: RequestLogPriceUpdate[]) => { accepted: boolean } | undefined`. `undefined` means request logs are off. The one product caller, `gateway-service.ts:178`, already returns `enqueueGatewayRequestLogPrices(updates)`, a `RequestLogEnqueueResult`, or `undefined` (typecheck passes with it, the audit's run).

- [ ] **Step 1: The failing test.** It reuses the `until` of the file.

```js
test("a price update the request log refuses leaves its usage row waiting, and the next sweep sends it again", async () => {
  const dir = mkdtempSync(path.join(testTempRoot, "llmr-usage-refused-price-test-"));
  const file = path.join(dir, "usage.sqlite");
  const costOf = (requestId) => {
    const database = createBetterSqliteDatabase(file);
    try {
      return database.prepare("SELECT cost_usd FROM usage_events WHERE request_id = ?").get(requestId).cost_usd;
    } finally {
      database.close();
    }
  };
  try {
    const store = new UsageStore(file, { loadPriceCatalog: async () => {}, priceCatalogNeedsRefresh: () => true });
    const event = { durationMs: 1, method: "POST", path: "/v1/messages", provider: "alpha", statusCode: 200, usage: { inputTokens: 10, outputTokens: 1 } };
    const price = { price: { pricing: { inputUsdPerMillionTokens: 100_000, outputUsdPerMillionTokens: 0 }, source: "litellm" }, state: "priced" };
    const offered = [];
    let refuse = true;
    store.connectPricing({
      enqueueRequestLogPrices: (updates) => {
        offered.push(updates.map((update) => update.requestId));
        return refuse ? { accepted: false, degraded: false, reason: "queue_full" } : { accepted: true, degraded: false };
      },
      resolvePrice: () => price
    });
    await store.record({ ...event, model: "known-model", price: { state: "no-catalog" }, requestId: "refused-once" });
    await until(() => offered.length === 1);
    assert.equal(costOf("refused-once"), null);
    refuse = false;
    await store.record({ ...event, model: "known-model", price: { state: "no-catalog" }, requestId: "second" });
    await until(() => costOf("refused-once") !== null && costOf("second") !== null);
    assert.equal(costOf("refused-once"), 1);
    assert.equal(offered.flat().filter((requestId) => requestId === "refused-once").length, 2);
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});
```

- [ ] **Step 2: Run it.** `node build/test.mjs core && node --test --test-name-pattern="the request log refuses" .test-dist/core/test/integration/usage/usage-store.test.js`. Expected: FAIL, `1 !== null` (the audit's run).
- [ ] **Step 3: Put a refused page back.** The row `SELECT` also reads `cost_source`, and each outcome keeps it. The transaction stays as it is and collects the ids it wrote. After it, when `enqueueRequestLogPrices(sent)` returns an object whose `accepted` is `false`, a second transaction sets `cost_usd = NULL` and the earlier `cost_source` back on those ids (a copied row's is `request_log`), and the sweep returns without `usageEvents.emit`. The rows wait and the next sweep offers them again.
- [ ] **Step 4: Run the file, then `usage-sweep.test.js`.** Expected: PASS, the pinned order test included (the audit's run).
- [ ] **Step 5: Prove it.** Remove the second transaction. Expected: Step 2's failure. Put it back.
- [ ] **Step 6: Commit.** `git commit -m "fix(usage): a price the request log refused is offered again by the next sweep"`

The limits that stay: a refusal of `closed` is at quit, and those rows are swept by the next process's first sweep, which after Task C2.3 has no age limit. A process that dies between the commit and the put-back leaves the rows priced with no Logs update, as today.

---

### PR C3: A fast, priority or flex request is marked as an estimate (F-PRICE-7, with F-PRICE-35's docs line). **Review-gated**

This is pricing Task 8 of `docs/superpowers/plans/completed/2026-11-22-backlog-pricing.md`, as its option C, for OpenAI and Anthropic. Google is left out, as `decide-rows.md` recommends. It waits on the owner's yes to F-PRICE-7 (GATE C-1).

- [ ] **Depends on:** GATE C-1, and C1, C2 and D4 merged (D4 shares `request-log-store.ts`). Branch `feat/service-tier-estimate` from `main` after them.
- [ ] **Files:** the C3 row of the table above.
- [ ] **The one change:** both stores keep the tier a response says served it, when that tier is billed at another rate, and a listed cost on such a row has the basis `estimate`.
- [ ] **Result you see:** a Claude Code request in fast mode shows `~$0.42`, not `$0.42`, in Logs, the Overview and the totals, and its Price source line reads "models.dev list price, at the standard rate. This request ran as fast."
- [ ] **Unit:** `node build/test.mjs core && node --test .test-dist/core/test/unit/usage/response-usage.test.js .test-dist/core/test/integration/usage/usage-store.test.js .test-dist/core/test/integration/usage/cost-basis-extra.test.js .test-dist/core/test/integration/usage/usage-sweep.test.js`, then `node build/test.mjs ui && node --test .test-dist/ui/test/component/cost-basis-extra.test.js`, then the full gate.
- [ ] **Live (joins the VM pass list; the PR does not wait for it):** on the VM, Claude Code through LLM Router with fast mode on, one request to an Anthropic provider on the `anthropic_messages` protocol. Pass: the Logs row's Cost starts with `~` and the Price source line names fast. Then the same request with fast mode off. Pass: no tilde. A wire test in the PR covers the same-protocol path with a mock upstream. The real agent is the VM's part.
- [ ] **Perf:** none: no hot path. One more column in two inserts and no new query.
- [ ] **Audited by building, 2026-11-28.** The audit built Tasks C3.1 to C3.4 from this text on top of its C1 and C2 builds. Each new test failed before its step and passed after, and the branch's gate passed (see PR C1's Unit box). One correction, applied in Task C3.2 Step 4: `request-log-store.ts`'s own `UsageSnapshot` type needs the field too, or typecheck fails.

**What the code does today (read, mine).** `extractUsageSnapshot` (`usage/response-usage.ts:87-176`) reads no tier and no speed. Neither table has a column for one. `costBasisFor` (`contracts/app.ts:2320`) derives the basis from the cost source alone. So such a request is priced at the standard rate with the basis `listed` and no tilde. Pricing Task 8's text is stale in two places: it names `pricingForRequest` and LiteLLM `_priority` fields, which belong to its option B, and it reads `usage.service_tier`, which the research showed would mark every Anthropic request (`standard` is the ordinary value there).

**What each provider's response carries** (the research's run on gateway 1.0.22-llmr.4 and its read of the vendors' API references, `docs/superpowers/research/completed/2026-11-27-decisions-pricing-round-2.md`; not run again by me).
- OpenAI, Chat Completions and Responses: a top-level `service_tier` that names the tier that served the request. `priority`, `fast`, `flex` and `ultrafast` are billed at another rate. `default`, `auto`, `scale` and an absent field are the standard rate. In a Responses stream it is at `response.service_tier` of the `response.completed` event, beside `response.usage`. In a Chat Completions stream it is on the chunk that carries `usage`.
- Anthropic: `usage.speed` is `fast` or `standard`. `usage.service_tier` (`standard`, `priority`, `batch`) marks nothing: Priority Tier is a prepaid commitment with no per-token premium.
- The request's own `service_tier` or `speed` is not read. A request that asks for priority and is downgraded is billed at the standard rate and reports `default`, so only the response is evidence.

**The data shape.** One string, the tier name, empty for the standard rate. It is set only for a tier billed at another rate, so "non-empty" is the whole test everywhere downstream.
- `ResponseUsage.serviceTier?: string` in `response-usage.ts`.
- `usage_events.service_tier TEXT NOT NULL DEFAULT ''` and `request_logs.service_tier TEXT NOT NULL DEFAULT ''`.
- `RequestLogEntry.serviceTier?: string` in `contracts/app.ts`.
- `costBasisFor(row: { billableTokens: number; costSource: string; costUsd: number | undefined; serviceTier?: string })`. A listed source with a non-empty tier gives `estimate`. A user's price stays `user`: it is theirs. No price changes.

**The limits, stated and not fixed.** A translated reply that is not streamed loses both fields in every store, so its cost stays unmarked. A translated stream keeps them in the single layout only. In the compatibility layout the usage row of a translated stream loses them while the Logs row gets them from the trace, so the two tables can show one request with and without the tilde (the research's run). A tier name a vendor adds later is unmarked until it joins the list. Flex is cheaper than standard, so its marked cost is too high, not too low.

#### Task C3.1: The usage reader names a separately priced tier

**Files:**
- Modify: `packages/core/src/usage/response-usage.ts:1-12`, `:145-175`
- Test: `packages/core/test/unit/usage/response-usage.test.mjs`

**Interfaces:**
- Produces: `ResponseUsage.serviceTier?: string`, one of `"priority" | "fast" | "flex" | "ultrafast"` or undefined. `mergeUsageSnapshots` already carries any defined field.

- [ ] **Step 1: Write the failing tests.**

```js
const openAi = (tier) => JSON.stringify({ model: "m", ...(tier === undefined ? {} : { service_tier: tier }), usage: { completion_tokens: 5, prompt_tokens: 10 } });

test("an OpenAI response names the tier that served it when that tier has its own price", () => {
  for (const tier of ["priority", "fast", "flex", "ultrafast"]) assert.equal(extractUsageFromBody(openAi(tier)).serviceTier, tier);
  for (const tier of ["default", "auto", "scale", "on_demand", undefined]) assert.equal(extractUsageFromBody(openAi(tier)).serviceTier, undefined);
  const responses = JSON.stringify({ response: { model: "m", service_tier: "priority", usage: { input_tokens: 10, output_tokens: 5 } }, type: "response.completed" });
  assert.equal(extractUsageFromBody(`data: ${responses}\n\ndata: [DONE]`).serviceTier, "priority");
});

test("an Anthropic response is marked by usage.speed and never by usage.service_tier", () => {
  const message = (usage) => JSON.stringify({ model: "m", type: "message", usage: { input_tokens: 10, output_tokens: 5, ...usage } });
  assert.equal(extractUsageFromBody(message({ service_tier: "priority", speed: "fast" })).serviceTier, "fast");
  assert.equal(extractUsageFromBody(message({ service_tier: "priority", speed: "standard" })).serviceTier, undefined);
  assert.equal(extractUsageFromBody(message({ service_tier: "standard" })).serviceTier, undefined);
  const stream = [
    `data: ${JSON.stringify({ message: { model: "m", usage: { input_tokens: 7, service_tier: "standard", speed: "fast" } }, type: "message_start" })}`,
    `data: ${JSON.stringify({ type: "message_delta", usage: { output_tokens: 9 } })}`
  ].join("\n");
  assert.equal(extractUsageFromBody(stream).serviceTier, "fast");
  assert.equal(extractUsageFromBody(stream, false).serviceTier, "fast");
});
```

- [ ] **Step 2: Run them.** `node build/test.mjs core && node --test .test-dist/core/test/unit/usage/response-usage.test.js`. Expected: both fail, `undefined !== 'priority'` and `undefined !== 'fast'`.
- [ ] **Step 3: Implement.** Add the field to `ResponseUsage`. In the object `extractUsageSnapshot` returns for a `usage` body: `"fast"` when `usage.speed === "fast"`, otherwise the member of the module constant `["priority", "fast", "flex", "ultrafast"]` that equals `response.service_tier ?? payload.service_tier`, otherwise undefined. The Gemini `usageMetadata` branch is unchanged.
- [ ] **Step 4: Run them again.** Expected: 6 of 6 pass, and `npm run typecheck` passes (run, mine, on a prototype of this step).
- [ ] **Step 5: Commit.** `git commit -m "feat(usage): read the separately priced tier a response reports"`

#### Task C3.2: Both tables keep the tier

**Files:**
- Modify: `packages/core/src/usage/store.ts`: `UsageNumbers` (`:50`), `record` (`:250-298`), the `CREATE TABLE` (`:532-555`), `usageSchemaColumns` and `ensureUsageSchema` (`:709-742`), `backfillFromAttachedRequestLog` (`:617`), `readRecentRequestRows` (`:1174`)
- Modify: `packages/core/src/observability/request-log-store.ts`: `record` (`:566`), `updateFromRawTrace` (`:961-1004`), the three row `SELECT`s that name `cost_source` (`:1143`, `:1310`, `:5292`), the schema (`:1475`, and `addColumn` beside `:4656`), `toRequestLogEntry` (`:5319`)
- Modify: `packages/core/src/contracts/app.ts`: `RequestLogEntry` (`:2330`)
- Test: `packages/core/test/integration/usage/usage-store.test.mjs`, `usage-sweep.test.mjs`

**Interfaces:**
- Consumes: `ResponseUsage.serviceTier` from C3.1.
- Produces: column `service_tier` in both tables, `UsageNumbers.serviceTier?: string`, `RequestLogEntry.serviceTier?: string` (absent when empty).

- [ ] **Step 1: Write the failing tests.** (a) In `usage-store.test.mjs`: `recordCapture` with the body `openAi("priority")` of C3.1 stores `service_tier = 'priority'`, and with `openAi("default")` stores `''`. (b) A usage database made before the column gains it: copy the shape of the test at `usage-sweep.test.mjs:125`. (c) A Logs `record` with an Anthropic body whose `usage.speed` is `fast` gives an entry with `serviceTier: "fast"`, and one with `standard` gives an entry with no `serviceTier` key. (d) `updateFromRawTrace` with a body that names `priority` sets the column on a row recorded without it, and a trace body with no tier leaves a stored tier in place. (e) A row copied from Logs into the totals carries its tier: extend the test at `usage-sweep.test.mjs:240` with `"service_tier":"priority"` in its response body and assert the usage row's `service_tier`. Use exact values as above.
- [ ] **Step 2: Run them.** Expected: each fails on a missing column or an undefined field.
- [ ] **Step 3: Implement the usage store.** The column joins the `CREATE TABLE`, `ensureUsageSchema` and `usageSchemaColumns` (the comment at `:708` says why all three). `record` writes `normalizeLabel(usage.serviceTier, "")`. The copy from Logs selects `logs.service_tier` when the source has the column and `''` otherwise, as it does for `resolved_model` (`:623`). `readRecentRequestRows` selects it.
- [ ] **Step 4: Implement the log store.** The file's `UsageSnapshot` type (`:104`) gains `serviceTier?: string`. `addColumn("service_tier", "TEXT NOT NULL DEFAULT ''")`, and the column in the `CREATE TABLE` (`:1475`). `record` writes it, a 52nd value in its `INSERT`. `updateFromRawTrace` calls `pushValue("service_tier", usage.serviceTier)` inside the `hasUsageNumbers` block. `toRequestLogEntry` sets `serviceTier` when the column is non-empty.
- [ ] **Step 5: Run them again.** Expected: pass. Then the whole of `usage-store.test.js`, `usage-sweep.test.js` and `.test-dist/core/test/unit/observability/raw-trace-sync.test.js`.
- [ ] **Step 6: Commit.** `git commit -m "feat(usage): both tables keep the tier a response reports"`

#### Task C3.3: A listed cost on a tiered request is an estimate

**Files:**
- Modify: `packages/core/src/contracts/app.ts:2320-2328`
- Modify: `packages/core/src/usage/store.ts`: `toStoredUsageEvent` (`:982`), `usageTotalsSelect` (`:1009-1013`)
- Modify: `packages/core/src/observability/request-log-store.ts:5323`
- Test: `packages/core/test/integration/usage/cost-basis-extra.test.mjs`

**Interfaces:**
- Produces: `costBasisFor(row: { billableTokens: number; costSource: string; costUsd: number | undefined; serviceTier?: string }): CostBasis | undefined`

- [ ] **Step 1: Write the failing tests.** A unit test of the rule, with these exact rows:

```js
test("a listed cost on a request that ran on a separately priced tier is an estimate, and a user's price is not", () => {
  const row = { billableTokens: 10, costUsd: 0.5 };
  assert.equal(costBasisFor({ ...row, costSource: "models.dev", serviceTier: "fast" }), "estimate");
  assert.equal(costBasisFor({ ...row, costSource: "models.dev", serviceTier: "" }), "listed");
  assert.equal(costBasisFor({ ...row, costSource: "models.dev" }), "listed");
  assert.equal(costBasisFor({ ...row, costSource: "custom", serviceTier: "fast" }), "user");
  assert.equal(costBasisFor({ billableTokens: 10, costSource: "", costUsd: undefined, serviceTier: "fast" }), "unknown");
});
```

And the matrix test at `cost-basis-extra.test.mjs:37` gains a fourth loop, `for (const serviceTier of ["", "priority"])`. Its helper `usageStoreWithRows` writes the column, and the expected basis is computed with the tier.
- [ ] **Step 2: Run them.** Expected: the unit test fails on `'listed' !== 'estimate'`, and the matrix fails at the first listed source with a tier.
- [ ] **Step 3: Implement `costBasisFor`.** After the `custom` line and before Task C1.2's zero line, return `"estimate"` when `row.serviceTier` is non-empty.
- [ ] **Step 4: Pass the tier** from both row builders (`store.ts:982`, `request-log-store.ts:5323`).
- [ ] **Step 5: Make the SQL agree.** In `usageTotalsSelect` the estimate sum's source test becomes `(cost_source NOT IN (<the list>) OR (service_tier <> '' AND cost_source <> 'custom'))`.
- [ ] **Step 6: Run them again.** Expected: pass. The matrix is the proof that the SQL and the row rule agree for every source, cost, token shape and tier.
- [ ] **Step 7: Commit.** `git commit -m "feat(usage): a listed cost on a separately priced tier is an estimate"`

#### Task C3.4: Logs says why, and the docs say what is not priced (F-PRICE-35)

**Files:**
- Modify: `packages/ui/src/pages/home/shared/usage.ts:203-208`
- Modify: `packages/ui/src/pages/home/components/network-logs.tsx:1053`
- Modify: `docs/src/content/docs/en/configuration/overview.md` (the troubleshooting table, after the "Cost shows `-`" row at `:127`)
- Test: `packages/ui/test/component/cost-basis-extra.test.tsx`

**Interfaces:**
- Produces: `priceSourceLabel(costSource: string | undefined, basis: CostBasis | undefined, serviceTier?: string): string`

- [ ] **Step 1: Write the failing test.**

```tsx
test("a request that ran on a separately priced tier says its cost is at the standard rate", () => {
  assert.equal(priceSourceLabel("models.dev", "estimate", "fast"), "models.dev list price, at the standard rate. This request ran as fast.");
  assert.equal(priceSourceLabel("models.dev", "listed", undefined), "models.dev list price");
  assert.equal(priceSourceLabel("custom", "user", "fast"), "Your price");
  const html = renderToStaticMarkup(<LogExpandedDetails entry={{ ...logEntry, costBasis: "estimate", costSource: "litellm", costUsd: 0.5, serviceTier: "priority" }} />);
  assert.match(html, /~\$0\.50/);
  assert.match(html, /LiteLLM list price, at the standard rate\. This request ran as priority\./);
});
```

- [ ] **Step 2: Run it.** `node build/test.mjs ui && node --test .test-dist/ui/test/component/cost-basis-extra.test.js`. Expected: fail on the first assertion.
- [ ] **Step 3: Implement.** `priceSourceLabel` appends `, at the standard rate. This request ran as ${serviceTier}.` when `serviceTier` is set and `basis === "estimate"`. `network-logs.tsx:1053` passes `entry.serviceTier`.
- [ ] **Step 4: Run it again.** Expected: pass.
- [ ] **Step 5: Add the docs row.** Exact text:

```md
| Cost has a `~` on a fast, priority or flex request, or is lower than the provider's bill | LLMR prices every request at the model's standard rate. | When a response says it ran in OpenAI's priority, fast, flex or ultrafast tier, or in Anthropic's fast mode, the cost is marked with `~` and Logs says so under "Price source". A reply that LLMR translated between API formats without streaming does not carry that mark. Batch prices, regional price uplifts and Google's priority and flex tiers are not priced or marked at all. |
```

- [ ] **Step 6: Commit.** `git commit -m "feat(logs): say when a cost is the standard rate for a request that ran on another tier"`

If GATE C-1 is answered "no", Step 5's row still lands, straight to `main` as a docs change, with its first sentence only and "Fast, priority and flex requests, batch prices and regional uplifts are priced at the standard rate" as the third cell.

---

### Not in this phase

- **F-PRICE-15** (a row whose model is `unknown` is marked `unpriced`). Left as built. Nothing ever names a usage row's model later: the only updates to `usage_events` set a cost, a provider or `logical_model` (read, mine, a search for `UPDATE usage_events`). "No price found" is its true end, and leaving it waiting would bring back the false "Not priced yet" that Task C2.3 removes.
- **F-PRICE-25** (`loadedAt` is shown nowhere, a forced refresh clears the catalog). Not worth a change. Nobody sees either. The triage's "no product caller passes it" holds, but eight test call sites use `forceRefresh` to reset the module (run, mine, a search of `packages/core/test`), so it cannot be deleted.
- **F-PRICE-27** (a tier with only `cache_write` is hidden by the base's 5-minute or 1-hour field). No change. Measured on the live catalogs of 2026-11-28 (run, mine): models.dev publishes no `cache_write_5m` or `cache_write_1h` key at all, on a base entry or on any of its 1,068 tiers, so the shape cannot occur there. In LiteLLM all 30 tiered entries with a base 1-hour price have the tier's own 1-hour field.
- **F-PRICE-29** (a tier starts one token late, and a 1-hour write on a long prompt takes the tier's one cache price). No change. LiteLLM's field name says "above", which is `>`. models.dev gives one size and no word for the boundary, and the cost is one token's price difference on a prompt of exactly that size. The 1-hour half has no data behind it, by the counts under F-PRICE-27.
- **F-PRICE-30**, the string size and the `tier.type` halves. No change. All 1,068 live models.dev tiers have a numeric `size` and `type: "context"` (run, mine). The cheaper-tier half is GATE C-2.
- **F-PRICE-12 and F-PRICE-33** (the two stores price one request on their own counts). PR 144's rule covers the price: it is resolved once in the pipeline and handed to both writers (`pipeline.ts:278-298`, read, mine), and a late price reaches Logs as the usage sweep's update. What is left is the tokens. Each store applies that one price to the counts it read itself, so when a raw trace brings other counts, Logs re-prices from its stored price (`request-log-store.ts:974-991`) and the usage row keeps its own. No code here: GATE C-3 asks for a count first.
- **F-PRICE-6 and F-PRICE-9.** Not closed by C3, and not needed by it. Both close on the owner's acceptance of their defaults (drop pricing Task 6), which is the decide-rows group's question. C3 shares their limit: a translated reply that is not streamed loses the fields.
- **F-PRICE-7, Google.** `x-gemini-service-tier` is a response header. Whether the gateway passes it on was never run. First step when it is wanted: one mock Interactions upstream in the research harness of `2026-11-27-decisions-pricing-round-2.md`.
- **F-PRICE-35** stays a limit. Its docs line is Task C3.4 Step 5.
- **A base entry's cache price of 0** (F-PRICE-39). GATE C-2, with a recommendation of no change.
- **The downgrade mis-pricing** (F-PRICE-40, a limit). No code. One line for the next release's notes, in the draft the release lead keeps: "Downgrading to 9.0.0 or older after this release prices a long prompt's Logs row at its base price when a trace re-prices it."
- **F-PRICE-17** is Task C2.7. It gains reach from Task C2.3: the first sweep after an upgrade can send more price updates at once. The sweep already sends them in pages of 500.
- **F-PRICE-13** (a 1 h cache write priced at the 5 min rate on a row the sweep prices). Not built here: it needs a column in both tables and both write paths (the triage's size, medium), the shape of PR C3's `service_tier`. Plan it after C3 lands, on C3's column pattern. The register row stays.
- **F-PRICE-16** (a price update with no row is parked until the trace TTL). Not worth fixing: nothing a user sees is wrong (the triage's read).
- **F-PRICE-31** (a half user price is ignored for the catalog's). GATE C-4: whether to merge a half price or refuse it in the form.
- **F-PRICE-32.** Phase D, not worth fixing.
- **F-PRICE-37.** A stated limit with a re-count trigger. Stays.
- **F-TEST-22** (no test of the cost label on the trajectory node, the chart tooltip and the tray header). Left: Task C1.2 changes the basis in core, so those four call sites draw nothing new, and the gap stays a register row until one of them changes.
- **F-TEST-24** (seven stray `[usage] Could not load prices` lines and a second copy of one union). Left: log noise in a test run, and three of the seven lines are not traced yet (Task F1.7's note). The register row stays.
- **F-TEST-26** (`promptTokenCount` imported under another name beside a local of that name). Not worth fixing: a naming clash with no behaviour.
- **F-UI-2 to 4, F-LOGS-11, F-LOGS-13 and the layout half of F-UI-5.** Looks in the VM pass: VM-39, VM-36, VM-32, VM-59, VM-26 and VM-29 of PR B2.

### Open with the owner

- [ ] **GATE C-1: build PR C3 (F-PRICE-7)?** Options. Yes: about 150 source lines across four files and a column in both tables (a guess, as `decide-rows.md` says, and only Task C3.1 is prototyped). No: nothing is built, and fast, priority and flex requests keep showing the standard price as exact, which for fast mode is about half the charge. The docs row of Task C3.4 lands either way. Recommendation: yes. The audit has built Tasks C3.1 to C3.4 from this text and the gate passed.
- [ ] **GATE C-2: are these two catalog shapes real prices (F-PRICE-30's cheaper tier, F-PRICE-39)?** Neither needs code if the answer is "as listed".
  - A tier cheaper than its base. Measured 2026-11-28 (run, mine): 4 of 1,068 live models.dev tiers and 0 of 391 LiteLLM tiers. The bundled `packages/core/models.json` of 2026-11-17 holds the same 4, of 972. All four are one model at one reseller, `grok-4-20-beta-0309` (reasoning and non-reasoning) under `llmgateway` and `llmgateway-providers/xai`: base $2 in and $6 out, over 200,000 tokens $2.50 in and $5 out. So no tier is cheaper outright. Input rises and output falls. Options: apply a tier as listed (today), or drop a tier field that is below its base (a filter in `addCatalogEntry`, about five lines and a test). Recommendation: as listed. A filter would overrule four offers nobody has checked against the reseller's own page, and it would be wrong for any maker that does discount long prompts.
  - A base entry with a cache price of 0. Measured the same day: a cache write of 0 on 128 of 9,085 priced models.dev offers, 83 of 4,878 LiteLLM entries and 1 of 454 OpenRouter models, and a cache read of 0 on 5, 20 and 0. The entries are makers that do not charge for a cache write (`deepseek/deepseek-chat`, the OpenAI models under `vercel_ai_gateway`, `zai`, `zhipuai`). Options: keep 0 as a price (today), or read it as absent, which would bill those writes at the input price. Recommendation: keep it.
- [ ] **GATE C-3: which store owns a request's tokens (F-PRICE-12, F-PRICE-33)?** It needs the compatibility layout and a raw trace whose counts differ from the body the host read. Nobody has counted how often that happens, and I may not open a real database. The check that settles it, for the VM pass or the owner's own machine: `sqlite3 <data folder>/usage.sqlite "ATTACH '<data folder>/request-logs.sqlite' AS l; SELECT count(*), sum(abs(u.cost_usd - r.cost_usd)) FROM usage_events u JOIN l.request_logs r ON r.request_id = u.request_id WHERE u.request_id <> '' AND u.cost_usd IS NOT NULL AND r.cost_usd IS NOT NULL AND abs(u.cost_usd - r.cost_usd) > 1e-9;"` (the two file names are `USAGE_DB_FILE` and `REQUEST_LOGS_DB_FILE` in `packages/core/src/config/constants.ts`). Options. Leave it and state the limit: nothing to build. Logs owns the tokens: when a trace changes a Logs row's counts, the usage row takes the same counts and cost, a new store method and one call in the trace path, medium. The usage row owns them: a trace no longer re-prices a Logs row, which undoes part of PR 180. Recommendation: run the count first. Zero rows means leave it. Otherwise the second option, as its own plan with an audit. *Since: answered on 2026-11-28, a count first, with the stricter query of the gate research note. Read 2026-11-29: no file under `docs/superpowers` records a run of the count, so it is still owed, on a machine with real traffic.* *Read again 2026-11-30: still not run. The stricter query's columns exist in both stores (read). Running it opens the owner's real `usage.sqlite` and `request-logs.sqlite` read-only, so it waits for his word.* *Corrected 2026-12-01 UTC: both queries above are wrong on planted rows. The one to run, with a breakdown and the procedure that only ever reads the originals (quit LLM Router, copy, query the copies), is in section 8.1 of [`../../research/completed/2026-11-30-open-items-research.md`](../../research/completed/2026-11-30-open-items-research.md). A disagreement was produced with product code, so the gate is real.*
- [ ] **GATE C-4: a price set for only input or only output (F-PRICE-31)?** Today `resolveRequestPrice` uses a user price only when both halves are set (`pricing-service.ts:164-167`, the triage's read), so a half price is ignored for the catalog's, silently. Options. Merge: the user's half wins and the catalog fills the other, one change in `resolveRequestPrice` and a test, and a cost that mixes two sources. Refuse in the form: the provider dialog will not save a half price and says why, a UI change and a test, and nothing mixes. Leave it, and say it in the docs. Recommendation: refuse in the form. It is the only option where what the user typed is what is used. Default with no answer: as today. No task is written until he answers.

---

## Phase D: Logs rows and what they hold

A request answered just before LLM Router stops keeps its Logs row and its cost. A request that fails at every provider says why in Claude Code and in the OpenAI SDK, in both layouts. Records lost at quit leave a log line, and a locked log database no longer turns the Logs page into an error. A wrapper whose `User-Agent` only contains the word `codex` is no longer named Codex.

Rows closed: F-LOGS-17, rows lost at stop (the id remediation Task 28 gives it), F-LOGS-1 as re-posed, F-LOGS-3, F-LOGS-14, the `User-Agent` half of F-LABEL-8, F-LABEL-10's docs line, and part of F-LOGS-12. Rows answered without code: F-LOGS-4, F-PRICE-32, F-LABEL-3, F-LABEL-9, F-LABEL-12, F-LABEL-14, F-LOGS-6. F-PRICE-17, which the drafter wrote here as Task D4.3, is Task C2.7: it edits the sweep, the function C2 changes, so by decision 3 it lands in C2.

Everything below was read at `main` `7bdb261c`. "Run" means run by this plan's author on 2026-11-28 in a scratch worktree of that commit, on an Apple Silicon Mac, Node 24.22.3, each run under a fresh `mktemp -d` home. The scratch logs, the prototype diff (`prototype.patch`) and the probe script are in `/var/folders/39/jf542rzs2_g83lz35xf4pxcw0000gn/T/tmp.PFrePgGmdO/`, outside the repo. A builder does not open that folder. A reviewer may diff a branch against the patch and should explain each difference.

Landing order, by user harm for size: D1, then D2 and D3 as a pair behind the owner's gates, then D4, D5, D6. D1, D4, D5 and D6 branch from trunk and share no source file with each other, except that D1 and D6 both edit `raw-trace-sync.ts` in functions 380 lines apart, so D6 rebases on D1. D3 waits for D2's fork release. D1 and D3 also edit `october-issues-wire.test.mjs`, which remediation Task 18 (PR A1) edits first.

### PR D1: A stop lets the gateway child finish its trace writes

- [ ] **Depends on:** PR A2 merged, since Tasks 25 and 27 change `supervisor.ts`, and PR A1 merged, since Task 18 changes the test in `october-issues-wire.test.mjs` that D1's new test follows. GATE G-0 asks whether D1 lands before 9.2.0. Branch `fix/trace-writes-at-stop` from trunk after both.
- [ ] **Files it may touch:** `packages/core/src/gateway/core-runtime/gateway-bootstrap.ts`, `packages/core/src/gateway/core-runtime/supervisor.ts`, `packages/core/src/gateway/application/gateway-service.ts` (`stopGateway` only), `packages/core/src/observability/raw-trace-sync.ts` (`buildRawTraceConfig` only), `packages/core/test/integration/gateway/october-issues-wire.test.mjs`, `packages/core/test/unit/observability/raw-trace-sync.test.mjs`, `packages/core/test/unit/gateway/gateway-billing-sync.test.mjs` (one `deepEqual`, Task D1.1), one new test file `packages/core/test/unit/gateway/stop-gateway-child.test.mjs`.
- [ ] **The one change:** a stop asks the gateway child to stop, the child finishes the trace bundles it has open and exits, and LLM Router waits for that exit.
- [ ] **The result you see:** three requests answered and a stop at once, then a start: three Logs rows and three usage events, where `main` gives one or two.
- [ ] **Unit:** `stop-gateway-child.test.js` and the new assertion in `raw-trace-sync.test.js` pass.
- [ ] **Live:** `requests answered just before a stop keep their Logs rows and usage events (single)` and `(compat)` in `october-issues-wire.test.js`, against the real gateway child. Pass predicate: 3 rows and 3 usage events within 15 s of the second start, ten runs in a row. Read the Windows job by hand: nothing here was run on Windows.
- [ ] **Perf:** metric, the time `service.stop()` takes right after three answers. Probe, `Date.now()` around the call in a scratch copy of the wire test, logged, never asserted. Trunk baseline, measured first: 3 to 5 ms single, 5 to 7 ms compat (run, 10 each). The prototype: 14 to 15 ms single, 195 to 256 ms compat (run, 10 each). It fails at a median over 100 ms single or over 500 ms compat on this Mac. The fsync count per bundle must not change: 21 before and after (run, 65 for three bundles, 149 for seven, 170 for eight). The audit's rebuild from this text, 10 runs each with other work on the machine: `main` 3 to 6 ms single and 5 to 9 ms compat, the build 19 to 23 ms single and 204 to 377 ms compat (median 220). Second metric, added by the audit: the config save that restarts the child, `service.updateConfig` with one model added. `main` 271 to 285 ms single and 296 to 313 ms compat, the build 296 to 320 ms single and 484 to 745 ms compat (median 659). So in the compatibility layout every stop pays about 200 ms and every save about 350 ms, for no row: `main` kept 30 of 30 there. It fails at a compat save median over 1,000 ms. Whether the compat layout's rows lose the trace's bodies on `main` was never measured. If they do not, a later change can skip the drain in that layout (a design finding, not built: decision 9).

#### The data, named first

A trace bundle is the only source of a Logs row and a usage event in the single layout (read, `raw-trace-sync.ts` and the wire test at line 236). Its states, each with one owner:

| State | Where | Owner | A kill here leaves |
|---|---|---|---|
| S0 | the child's memory, `RawTraceManager.inflight` in the fork's `src/raw-trace.ts`, at most six | child | nothing on disk. Row and event lost |
| S1 | `raw-trace-spool/<request id>/` with some part files and no `manifest.json` | child | a folder the host calls `missing_or_invalid_manifest`, moved to `.llmr-dead-letter` after 60 s of quiet and removed after 7 days. Row and event lost |
| S2 | the same folder with `manifest.json`, written last, not fsynced | child until adopted | a whole bundle. The host adopts it at the next scan: the child's notice, the 5 s timer, or the next start |
| S3 | `.llmr-staging/<hash>-<uuid>/` | host | finished at the next start by `reconcileStagingBundles` |
| S4 | `.llmr-inbox/<hash>/` with manifest, delivery state and ready marker, all fsynced | host | replayed until the writer commits |
| S5 | usage event written, row queued to the request log writer | host | the bundle is still in S4 until the commit, so it replays |
| S6 | row committed, folder removed | host | nothing to lose |

Only S0 and S1 lose data, and both are the child's. `stopGateway` calls `child.kill()` before anything else (read, `gateway-service.ts:467`), and neither `gateway-bootstrap.ts` nor the fork registers a handler (read, both). The fork does have the drain: its `onClose` hook awaits `closeRawTraceManager()` (read, fork `src/index.ts:189`). Nothing ever closes the server, so the hook never runs.

**Reproduced (run).** Three `/v1/messages` requests answered 200, `service.stop()` at once, a second service started, up to 8 s for the rows:

| Case | Rows after the restart, per run | Runs with all rows |
|---|---|---|
| single, stop, `main` | 2 2 2 2 1 2 2 1 2 3 | 1 of 10 |
| single, stop, eight requests, `main` | 4 5 4 5 5 5 5 7 8 | 1 of 9 |
| compat, stop, `main` | 3 in every run | 10 of 10 |
| single, config save that restarts the child, `main` | 3 in every run | 10 of 10 (the drafter's run). The audit's run: 3 3 3 3 3 3 3 3 1 3, 9 of 10, one bundle left with six part files and no manifest |
| compat, config save, `main` | 3 in every run | 10 of 10 |

The research's 1 of 3 came from requests refused before the provider call, which answer faster. With a provider call the usual result is 2 of 3. Each lost run left one bundle in S1 with two to five part files, never all six, so no usage could be rebuilt from it. The usage event count equalled the row count in every run.

The compat layout loses no row or event, because the host writes both itself. Whether the trace's bodies reach those rows was not measured.

A config save runs the same `stopGateway` (read: `updateConfig` calls `start`, which calls `stopGateway`). It lost nothing in the drafter's 10 runs because `startGateway` awaits `rememberStoredApiKeys()` before the kill, which gave the child time. That is luck, not a guard: in the audit's 10 runs one save lost 2 of 3 rows. On the build, 30 of 30 kept after a save (the audit's run).

**Three designs, compared by running.** All on the single layout, three requests, 10 runs each.

| Design | Rows kept | Stop time | Idle stop |
|---|---|---|---|
| `main` | 19 of 30 | 3 to 5 ms | 22 ms |
| (a) the host waits until the spool has no folder without a manifest and is quiet for 150 ms, then kills | 30 of 30 | 160 to 171 ms | 177 to 211 ms |
| (b) the child closes its server on SIGTERM, from `gateway-bootstrap.ts` with no fork change | 30 of 30 | 614 to 1,247 ms | 25 to 95 ms |
| (b) the same handler patched into the fork's bundle | 30 of 30 | 612 to 629 ms | not measured |
| (b) from the bootstrap, plus one notice attempt | 30 of 30 | 14 to 35 ms | 25 to 95 ms |
| (b) as built below: asked over IPC, one notice attempt, connections closed at stop | 30 of 30 | 14 to 15 ms | 13 to 21 ms |
| (c) import a half-written bundle at the next start | not built | | |

(c) was ruled out by the baseline's own spool: the nine leftover bundles had no manifest and no response body, and the third request often left no folder at all. It cannot give back a cost.

(a) works here and is the smallest. It is a guess from outside: a capture not yet on disk looks like quiet, every stop pays the quiet period, and a child stopped by pid or by a signal from elsewhere is not covered. (b) asks the process that owns S0 and S1, so it is exact, and it costs nothing when idle. **(b) is the choice.**

Where (b) lives. The fork's bundle takes Fastify from `require("fastify")` (read, `dist/index.js`), so the bootstrap can wrap that export before it loads the gateway and keep the instance. That is LLM Router's own code, it needs no fork release and no gate, and it measured the same as the fork handler. It leans on the fork keeping Fastify outside its bundle. If that changes, the capture finds no server, the child says so once on stderr, a stop behaves as today, and the wire test fails. **The bootstrap is the choice.** A fork export is the cleaner seam and can replace the wrap in a later fork release. It is not planned here.

Three things the runs showed that the design needs:

1. **The fork retries the notice three times, 200 then 400 ms apart** (read, fork `parseExternalEventSinkRetryConfig`), and a closing server refuses it, so each stop with a capture open took about 620 ms. The bundle is whole after the first attempt. With one attempt the stop took 14 ms. The outer retry, five attempts a second apart (read, fork `config.ts:3302`), rewrites every part file while the host may be adopting the folder. A bundle whose notice fails stays in S2 for the 5 s scan.
2. **Fastify closes its listener first and runs `onClose` hooks after** (read, `fastify.js:385`: the internal hook is added at `preReady`, after the gateway's own, and hooks run last-added first). So a request still in flight held the drain until the 5 s cap (run: 5,007 to 5,019 ms). With `forceCloseConnections: true` Fastify destroys open connections at close, as the kill does today, and the stop took 16 to 32 ms with a request in flight (run).
3. **`child.kill()` on Windows ends the process with no handler** (Node's documented behaviour, not run). So the host asks over the IPC channel, and SIGTERM stays as the second way in, for `stopPreviousManagedCoreGateway`, which signals by pid. Both measured 30 of 30.

**What a stop still loses, stated limits.** A SIGKILL, a crash or a power loss of the child loses S0 and S1 as today. LLM Router's own hard death gives the child a `disconnect`, on which it exits at once as today. A request still in flight when the stop begins is cut as today: the client gets a socket error in the single layout and a 502 in the compat layout (run), and the single layout keeps no row for it. Rows the child finished at the stop are imported at the next start, not during the stop: 0 to 2 of 3 were listed right after `stop()`, all 3 after the start (run). A power loss can also lose a bundle in S2, which nothing has fsynced. Not run: Windows, the packaged app (the capture resolves `fastify` beside the gateway inside `app.asar`), and a disk slow enough to pass the 2 s grace.

**F-LOGS-12 and this design.** Leave the fsync chain alone here. It guards S3 and S4 against a crash of the host, a different fault from a child killed in S0 or S1. The count is 21 per bundle before and after (run). PR D6 takes the part of it that is safe to take.

#### Task D1.1: The gateway child tries a bundle and its notice once

**Files:**
- Modify: `packages/core/src/observability/raw-trace-sync.ts`: `buildRawTraceConfig`
- Test: `packages/core/test/unit/observability/raw-trace-sync.test.mjs`, beside `raw trace source keeps raw body parts unbounded for sidecar storage`

**Interfaces:**
- Produces: `buildRawTraceConfig(...)` returns `maxAttempts: 1` and `sync.maxAttempts: 1`. Task D1.3's stop time depends on both.

- [ ] **Step 1: The failing test.**

```js
test("the gateway child tries a trace bundle and its notice once", () => {
  const rawTrace = buildRawTraceConfig(createConfig(), "sync-token");
  assert.equal(rawTrace.maxAttempts, 1);
  assert.equal(rawTrace.sync.maxAttempts, 1);
});
```

- [ ] **Step 2: Run it.** `node build/test.mjs core && node --test .test-dist/core/test/unit/observability/raw-trace-sync.test.js`. Expected: FAIL, `undefined !== 1`.
- [ ] **Step 3: Add both keys** to the object `buildRawTraceConfig` returns, `maxAttempts: 1` beside `maxPartBytes` and `maxAttempts: 1` inside `sync`, each in its alphabetical place.
- [ ] **Step 4: Run the file.** Expected: PASS, 49 tests. Then `gateway-billing-sync.test.js`: its test `core gateway disables the full-trace billing webhook without disabling raw-trace observability` deep-equals the sync config and fails on the new key (the audit's run of the gate). Add `maxAttempts: 1,` between `headers` and `timeoutMs` in that `deepEqual`. Expected: 4 of 4.
- [ ] **Step 5: Commit.** `fix(logs): the gateway child writes a trace bundle once and leaves a failed notice to the scan`

What changes outside a stop: in the compat layout a notice the host answers with 503 while its spool starts is no longer retried, so that row waits for the 5 s scan (read, not run).

#### Task D1.2: `stopGatewayChild` asks, waits for the exit, then kills

**Files:**
- Modify: `packages/core/src/gateway/core-runtime/supervisor.ts`
- Create: `packages/core/test/unit/gateway/stop-gateway-child.test.mjs`

**Interfaces:**
- Produces: `export async function stopGatewayChild(child: ChildProcess, graceMs = 2500): Promise<void>`. It resolves once the child has exited. The message it sends is `{ protocolVersion: 1, type: "gateway:stop" }`, the literal Task D1.3's bootstrap reads.

- [ ] **Step 1: The failing tests.**

```js
import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { stopGatewayChild } from "@llmr/core/gateway/core-runtime/supervisor.ts";

async function childRunning(t, source) {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-stop-child-"));
  const file = path.join(dir, "child.cjs");
  writeFileSync(file, source);
  const child = fork(file, [], { stdio: "ignore" });
  t.after(() => { child.kill("SIGKILL"); rmSync(dir, { force: true, recursive: true }); });
  await new Promise((resolve) => child.once("message", resolve));
  return child;
}

test("stopGatewayChild asks over IPC and resolves when the child has exited", async (t) => {
  const child = await childRunning(t, `
    process.on("message", (message) => { if (message.type === "gateway:stop" && message.protocolVersion === 1) process.exit(0); });
    process.send("ready");
  `);
  await stopGatewayChild(child, 10000);
  assert.equal(child.exitCode, 0);
});

test("stopGatewayChild kills a child that does not exit within the grace", async (t) => {
  const child = await childRunning(t, `
    process.on("message", () => undefined);
    process.on("SIGTERM", () => undefined);
    setInterval(() => undefined, 1000);
    process.send("ready");
  `);
  await stopGatewayChild(child, 100);
  assert.notEqual(child.exitCode, 0);
  assert.equal(child.connected, false);
});

test("stopGatewayChild resolves at once for a child that has already exited", async (t) => {
  const child = await childRunning(t, `process.send("ready", () => process.exit(3));`);
  await new Promise((resolve) => child.once("exit", resolve));
  await stopGatewayChild(child, 10000);
  assert.equal(child.exitCode, 3);
});
```

- [ ] **Step 2: Run it.** `node build/test.mjs core && node --test .test-dist/core/test/unit/gateway/stop-gateway-child.test.js`. Expected: FAIL, `stopGatewayChild` is not exported.
- [ ] **Step 3: Write `stopGatewayChild`** beside `waitForCoreGatewayStop`. A child with `exitCode` or `signalCode` set returns at once. Otherwise send the message when `child.connected`, with a callback so a closed channel does not throw, and call `child.kill()` when it is not connected or the send throws. Wait for `exit`. After `graceMs` call `child.kill("SIGKILL")` and keep waiting for `exit`.
- [ ] **Step 4: Run the file.** Expected: PASS, 3 tests (the audit's run, built from this text).
- [ ] **Step 5: Commit.** `feat(gateway): a way to ask the gateway child to stop and wait for its exit`

#### Task D1.3: The child finishes its open trace bundles before it exits

**Files:**
- Modify: `packages/core/src/gateway/core-runtime/gateway-bootstrap.ts`
- Modify: `packages/core/src/gateway/application/gateway-service.ts`: `stopGateway`
- Test: `packages/core/test/integration/gateway/october-issues-wire.test.mjs`, after `Logs rows sent before the gateway stops are listed after it`

**Interfaces:**
- Consumes: `stopGatewayChild(child, graceMs)` from Task D1.2, and the one-attempt config from Task D1.1.
- Produces: in the bootstrap, `captureGatewayServer(gatewayEntry: string): void` and `stopGatewayProcess(): void`, with `const gatewayStopGraceMs = 2000`.

- [ ] **Step 1: The failing test.** The compat case passes on `main` and is there to guard the stop itself.

```js
for (const layout of ["single", "compat"]) {
  test(`requests answered just before a stop keep their Logs rows and usage events (${layout})`, { skip, timeout: 60000 }, async (t) => {
    const { port, service } = await startWireService(t, layout);
    const sentAfter = new Date().toISOString();
    for (let index = 0; index < 3; index += 1) {
      const response = await fetch(`http://127.0.0.1:${port}/v1/messages`, {
        body: JSON.stringify({ max_tokens: 8, messages: [{ content: "hi", role: "user" }], model: "Provider/native" }),
        headers: { "anthropic-version": "2023-06-01", authorization: "Bearer sk-wire-key-0001", "content-type": "application/json" },
        method: "POST"
      });
      assert.equal(response.status, 200, await response.text());
    }
    await service.stop();
    await startWireService(t, layout);
    const database = await usageStore.getDatabase();
    const events = () => database.prepare("SELECT COUNT(*) AS count FROM usage_events WHERE created_at >= ? AND path = '/v1/messages' AND total_tokens > 0").get(sentAfter).count;
    const rows = async () => (await requestLogRuntime.list({ pageSize: 100 })).items.filter(item => item.path === "/v1/messages" && item.statusCode === 200 && item.createdAt >= sentAfter).length;
    await until(async () => await rows() === 3 && events() === 3, 15000, async () => `Listed ${await rows()} of 3 rows and ${events()} of 3 usage events.`);
  });
}
```

- [ ] **Step 2: Run it.** `node build/test.mjs core && LLMR_TEST_GATEWAY_ENTRY="$PWD/node_modules/@the-next-ai/ai-gateway/bin/next-ai-gateway.js" node --test --test-name-pattern="requests answered just before a stop" .test-dist/core/test/integration/gateway/october-issues-wire.test.js`. Expected: the single case FAILS after about 16 s with `Timed out waiting for gateway/logs. Listed 1 of 3 rows and 1 of 3 usage events.`, or 2 of 3, and the compat case passes (run, 4 of 4 on `main`). About one run in ten passes on `main` by timing, so run it again if it does.
- [ ] **Step 3: Capture the server in the bootstrap.** Call `captureGatewayServer(start.gatewayEntry)` on the line before `requireFromHere(start.gatewayEntry)`. The signature and the tests leave the wrap open, so here it is as prototyped:

```ts
type ClosableGateway = { close: () => Promise<unknown> };
let gatewayServer: ClosableGateway | undefined;

function captureGatewayServer(gatewayEntry: string): void {
  const gatewayRequire = createRequire(gatewayEntry);
  const fastifyPath = gatewayRequire.resolve("fastify");
  const createServer = gatewayRequire(fastifyPath) as (options?: Record<string, unknown>) => ClosableGateway;
  const cached = gatewayRequire.cache[fastifyPath];
  if (!cached) return;
  // Fastify closes its listener before it runs the gateway's onClose hooks, so an open connection would hold the trace drain.
  const wrapped = Object.assign((options?: Record<string, unknown>) => {
    gatewayServer = createServer({ ...options, forceCloseConnections: true });
    return gatewayServer;
  }, createServer, {});
  Object.assign(wrapped, { default: wrapped, fastify: wrapped });
  cached.exports = wrapped;
}
```

  After the `requireFromHere(start.gatewayEntry)` line, when `gatewayServer` is still undefined, write one line with `console.error`: `[gateway-bootstrap] The gateway made no server this process could capture, so a stop will not wait for open trace writes.` A failure inside `captureGatewayServer` is caught and reported the same way. It must never stop the gateway from starting.
- [ ] **Step 4: Stop on request.** `stopGatewayProcess()` runs once. With no captured server it calls `process.exit(0)` and returns (as two statements: Biome's `noVoidTypeReturn` refuses `return exit()` in a `void` function, the audit's lint run). With one it calls `gatewayServer.close()` and exits 0 when that settles either way, and an unref'd timer of `gatewayStopGraceMs` exits 0 if it has not. Call it from two places: the `message` handler, for a message with `type: "gateway:stop"` and `protocolVersion: 1`, tested before the `started` check, and `process.on("SIGTERM", ...)`. The `disconnect` handler does not change.
- [ ] **Step 5: Use it in `stopGateway`.** Replace `if (child && !child.killed) { child.kill(); }` with `if (child) { await stopGatewayChild(child); }`. The `waitForCoreGatewayStop` and marker lines after it stay. Import `stopGatewayChild` from the supervisor module the file already imports.
- [ ] **Step 6: Run Step 2's command ten times.** Expected: PASS both cases every time, each case in under 3 s (run on the prototype: 10 of 10 for each of single stop, compat stop and single config save, and 3 of 3 for this test's own text). The audit's rebuild from this text: single stop 30 of 30 kept, single save 30 of 30, compat stop 30 of 30, compat save 30 of 30, each case of the test 1.4 to 1.7 s, and on `main` the single case failed after 16.0 s as Step 2 says.
- [ ] **Step 7: Prove it.** Change `stopGatewayProcess` to call `process.exit(0)` first. Expected: the single case fails as in Step 2. Restore it. Then set `forceCloseConnections` back to its default by removing the key, and in a scratch copy of the test send a fourth request the upstream holds for 8 s and stop while it is open. Expected: `service.stop()` takes the whole 2 s grace (run on the prototype with a 5 s cap: 5,007 to 5,019 ms). Restore it.
- [ ] **Step 8: Run the whole file,** then `stop-gateway-child.test.js`, then the gate of the Global Constraints. Expected: PASS. The file's other tests call `service.stop()` in `t.after`, so a stop that hangs shows as a slow file: it took the same time before and after on the prototype. The audit's gate on its build: typecheck and lint pass, architecture 220 of 220, core 2,577 tests, 2,561 passed, 16 skipped, none failed.
- [ ] **Step 9: Commit.** `fix(logs): a stop lets the gateway child finish its open trace bundles, so a request answered just before it keeps its row and cost`

**What the audit's attacks showed** (run on its rebuild and on `main`, single layout unless named, a temp home each):

| Attack | `main` | D1 |
|---|---|---|
| A request still in flight at the stop, the upstream holding it 8 s | client `UND_ERR_SOCKET`, stop 31 to 40 ms. Compat: 502, stop 810 to 833 ms | client `UND_ERR_SOCKET`, stop 24 to 42 ms. Compat: 502, stop 23 to 42 ms. The three answered rows kept in both |
| A hung child (`SIGSTOP` before the stop) | stop 509 ms, the child is left alive and stopped, holding its port | stop 2,520 ms: the 2.5 s grace, then `SIGKILL`, the child gone. Its open rows are lost, as a kill loses them |
| Two `stop()` calls at once | both resolve, the second at 0 ms while the first still waits; 1 of 3 rows | the same, the first at 24 ms; 3 of 3 rows |
| A stop 0, 30 or 150 ms into a `start()` | no child yet: the stop returns at once and the start then ends `running`, so the gateway runs after the stop | the same. Not D1's: the stop never cancels a start in progress. A register row (Task G2.2) |
| A stop 400 ms into a `start()`, the child spawned and not yet accepted | the child dies by `SIGTERM`, the start ends `error` | the child exits 0 on the message, the start ends `error`, stop 5 ms |
| The desktop app's quit (read) | `stopServicesForQuit` in `electron/src/main/main-app.ts` awaits `gatewayService.stop()` before `app.quit()` or `app.exit()`, with no timeout of its own, and `llmr stop` waits 10 s (`serviceStopTimeoutMs`) | the same wait, now at most the 2.5 s grace longer for a hung child |

A child that ignores the message (a bootstrap from before this PR) is the unit test `stopGatewayChild kills a child that does not exit within the grace`. A `stopPreviousManagedCoreGateway` signal by pid reaches the new `SIGTERM` handler. The child's own 2 s deadline is under the host's 2.5 s grace, so the host kills only a child that is hung.

Not in this PR: a scan at the end of `stop()` so the rows are listed before the next start. It would add about 21 fsyncs per bundle to every quit. Draining on `disconnect`. A fork export to replace the wrap. A check for the owner's VM pass instead of a code task: quit the desktop app within a second of a Claude Code answer, open it again, and find that request in Logs with its cost.

### PR D2: The fork says why every provider failed, and puts a refusal's code where the OpenAI SDK reads it

This is on `jrmatherly/llmr-gateway`, checked out at `~/dev/llmr-gateway`. It rides the fork release that carries `d35913c` (remediation Task 10, F-GATEWAY-1) as `v1.0.22-llmr.5`. The coupling between the two repos is recorded in `/Users/jason/dev/AI-OS/references/cross-repo.md`, which has no entry for this fork at all (run, a search of that file on 2026-11-28): neither the release pin nor the provider protocol and undici coupling F-GATEWAY-20 found. The owner edits that file. Nothing from it is copied here.

- [ ] **Depends on:** the owner's word, four times (GATEs D-2 to D-5), and GATE G-3 for when. The fork branch `fastify-log-controller` at `d35913c`, which is on the remote.
- [ ] **Files it may touch, in the fork:** `src/gateway/attempt-summary.ts` (new), `src/gateway/attempt-summary.test.ts` (new), `src/gateway/handler.ts`, `src/gateway/openai-json.ts`, `src/gateway/routes.ts`, and the seven assertions named in Task D2.1.
- [ ] **The one change:** the refusal body carries its reason in `error.message` and a hook's code in `error.code`.
- [ ] **The result you see:** `{"error":{"message":"All target providers failed. [provider|model_resolution|400] Model \"x\" is not configured for target provider anthropic. Allowed models: native.", ...}}`, where today the message ends at the first full stop (run on `llmr.4`, the body is quoted in PR D3).
- [ ] **Unit:** the fork's suite, `npx vitest run`, 1018 passed and 7 skipped at `d35913c` (the finish plan's run), plus the new tests.
- [ ] **Live:** PR D3's wire test, against the released tarball.
- [ ] **Perf:** none: no hot path. The summary is built once per request that failed at every provider.

The register asks whether to keep the prefix `Gateway plugin "..." beforeAuth failed:`. Keep it. The fault beside it is the one a user meets: in the single layout the reason sits only in `error.attempts`, and Claude Code and the OpenAI SDK print `error.message` (the decide research, round two's run, and this plan's run of the body). The compat layout already adds the reason, in `appendAggregateErrorAttemptSummary` (`packages/core/src/gateway/http/error-detail.ts`).

Two shapes were weighed. Running the fork's response hooks over the failure body would let LLM Router's one function serve both layouts, but those hooks need a provider context the failure path does not have, and LLM Router's existing hooks would then see error bodies they were not written for (read, fork `handler.ts:2085` and `:2123`). The other shape is the choice: the fork builds the same summary itself, with LLM Router's formatter ported as it stands, and LLM Router stops adding a summary the message already ends with (PR D3).

#### Task D2.1: The failure body's message ends with the attempts' summary

**Files:**
- Create: `src/gateway/attempt-summary.ts`, `src/gateway/attempt-summary.test.ts`
- Modify: `src/gateway/handler.ts`: `buildFallbackErrorPayload` near line 7130. `src/gateway/openai-json.ts`: `buildFallbackErrorPayload` near line 3559
- Modify: `src/gateway/routes.test.ts` lines 1455, 6824, 9630, 12519 and 14097, and `src/gateway/embeddings.test.ts` lines 264 and 700

**Interfaces:**
- Produces: `export function summarizeProviderAttempts(attempts: unknown[]): string | undefined`, which returns the same text as `formatAttemptSummaries` in LLM Router's `error-detail.ts` for the same input. PR D3 depends on that equality.

- [ ] **Step 1: GATE D-2.** The owner's word to start work in the fork checkout on a branch from `fastify-log-controller`. Nothing is pushed in this step.
- [ ] **Step 2: Take the baseline.** `git switch -c refusal-reason fastify-log-controller && npm ci && npm run typecheck && npm run typecheck:all && npx vitest run`. Expected: all pass. Note the count.
- [ ] **Step 3: The failing tests.** In `attempt-summary.test.ts`, the vector both repos share:

```ts
import { describe, expect, it } from 'vitest';
import { summarizeProviderAttempts } from './attempt-summary';

describe('summarizeProviderAttempts', () => {
  it('labels each attempt by provider name, stage and status', () => {
    expect(summarizeProviderAttempts([
      { provider: 'anthropic', provider_name: 'Provider', stage: 'upstream', status: 429, message: 'Too many requests' },
      { provider: 'openai', stage: 'model_resolution', status: 400, message: 'Model "x" is not configured.' }
    ])).toBe('[Provider|upstream|429] Too many requests | [openai|model_resolution|400] Model "x" is not configured.');
  });

  it('returns nothing for no attempts', () => {
    expect(summarizeProviderAttempts([])).toBeUndefined();
  });
});
```

  And in `routes.test.ts`, in `rejects requests when model is not configured for the target provider`, replace the `toBe('All target providers failed.')` line with:

```ts
      expect(body.error.message).toBe(
        `All target providers failed. [openai-main|model_resolution|400] ${body.error.attempts[0].message}`
      );
```

  Nothing in the fork was run or changed by the author. The label `[openai-main|model_resolution|400]` is read from that test's provider name and status, and the same shape was seen from the released bundle (`[provider|model_resolution|400]`, run through LLM Router's compat layout).
- [ ] **Step 4: Run them.** `npx vitest run src/gateway/attempt-summary.test.ts src/gateway/routes.test.ts`. Expected: FAIL, the module is missing and the message is the bare sentence.
- [ ] **Step 5: Port the formatter.** Copy `formatAttemptSummaries`, `formatAttemptSummary`, `attemptSummaryMessage` and the helpers they call from `packages/core/src/gateway/http/error-detail.ts` (line 213 on) into `attempt-summary.ts`, with the same three constants: 200 characters a message, 8 attempts, ` | ` between them. Export the first as `summarizeProviderAttempts`. Change nothing in the logic. The context-limit translation in that file is not ported.
- [ ] **Step 6: Use it** in both `buildFallbackErrorPayload` functions. Build the `attempts` array first, then set `message` to `All target providers failed.` followed by a space and the summary when there is one.
- [ ] **Step 7: Relax the six other assertions** from `toBe('All target providers failed.')` to `toMatch(/^All target providers failed\./)`.
- [ ] **Step 8: Run** Step 2's four commands. Expected: all pass, the count up by the new tests.
- [ ] **Step 9: Commit** on `refusal-reason`. `fix(gateway): say in the message why every target provider failed`

#### Task D2.2: A hook's refusal carries its code at `error.code`

**Files:**
- Modify: `src/gateway/handler.ts`: `sendGatewayPluginHookFailure` near line 8621. `src/gateway/routes.ts`: `gatewayPluginPreAuthHandler` near line 624
- Test: `src/gateway/routes.test.ts`, beside an existing test of a `beforeAuth` failure

- [ ] **Step 1: The failing test.** Register a request hook whose `beforeAuth` returns `{ ok: false, status: 403, error: 'Model "x" is not allowed for this profile.', details: { code: 'profile_model_not_allowed' } }`, send one request, and assert:

```ts
      expect(response.statusCode).toBe(403);
      expect(body.error.code).toBe('profile_model_not_allowed');
      expect(body.error.details).toEqual({ code: 'profile_model_not_allowed' });
      expect(body.error.message).toMatch(/beforeAuth failed: Model "x" is not allowed for this profile\.$/);
```

- [ ] **Step 2: Run it.** Expected: FAIL, `body.error.code` is undefined.
- [ ] **Step 3: Add the key** in both senders: when `details` is an object whose `code` is a string, the `error` object gets `code` with that value, before `details`. `details` stays as it is.
- [ ] **Step 4: Run** the four commands. Expected: all pass.
- [ ] **Step 5: Check the fetch preload's limits (F-GATEWAY-24).** `git diff llmr...refusal-reason -- src | grep -nE "new Request\(|new FormData\(|fetch\("`. Expected: no added line passes a global `Request` or a `FormData` body to `fetch`. At `d35913c` no source file outside the tests does (run, 2026-11-28). The preload's `fetch` is undici's: it cannot parse a global `Request`, sends a global `FormData` as `[object FormData]`, and its requests carry `user-agent: undici`.
- [ ] **Step 6: Commit.** `fix(gateway): put a hook refusal's code at error.code`
- [x] **Step 7: GATE D-3.** The owner's word for `git push -u origin refusal-reason`. A branch push starts no workflow (remediation Task 10's note). *Done 2026-11-29 at 17:38 UTC, on his answer of that afternoon: origin's `refusal-reason` is at `6a35311`, and the push started no workflow (run, `git ls-remote origin` and `gh run list`). The branch holds two commits this task does not describe, both by that answer: `2169ffa`, the `beforeRouting` request-hook refusal's `error.code` (F-GATEWAY-32), and `6a35311`, the context-limit translation (F-LOGS-22). Steps 1 to 6 are left unticked: they were built on 2026-11-28 (the note at the top) and not checked box by box here.*
- [x] **Step 8: GATE D-4, after GATE G-3's answer.** The owner's word for the release. Then remediation Task 10 Step 2 runs as written, with `refusal-reason` in place of `fastify-log-controller`: merge into `llmr`, `npm version 1.0.22-llmr.5 --no-git-tag-version`, commit `chore: release 1.0.22-llmr.5`, push. *Since 2026-11-29: the three plans this chain runs through are in `./`. Remediation Task 10 Step 2 points at the finish plan's Task 1, which points at Task 5 Steps 6 and 7 of [`2026-11-22-backlog-harness.md`](2026-11-22-backlog-harness.md), where the recipe is written out. This step and Step 9 are where that work is tracked now.* *Done 2026-11-30 at 02:25 UTC (the evening of 2026-11-29 EST), on his word that evening, "Proceed with D-4, D-5": `llmr` was fast-forwarded from `4d902e6` to `refusal-reason` at `6a35311`, the release commit is `bcee27a`, and the fork's CI passed at that head (run 46340604576). Before the merge the branch gave 1036 tests passed and 7 skipped, both typechecks clean and a build (run).*
- [x] **Step 9: GATE D-5.** The owner's word for the tag. `git tag -m v1.0.22-llmr.5 v1.0.22-llmr.5 && git push origin v1.0.22-llmr.5`. Expected: the fork's release workflow passes and the release holds `the-next-ai-ai-gateway-1.0.22-llmr.5.tgz`. The recipe's notes are in `docs/superpowers/plans/completed/2026-11-18-gateway-fork.md`, Task 1 Step 7 and Task 3 Step 6. *Done 2026-11-30 at 02:25 UTC (the evening of 2026-11-29 EST), on his word that evening, "Proceed with D-4, D-5": the tag is on `bcee27a`, the release workflow passed (run 46340718559), and the release holds `the-next-ai-ai-gateway-1.0.22-llmr.5.tgz`, which matches its `SHA256SUMS` line and whose `package.json` says `1.0.22-llmr.5` (run, on a download). LLM Router still pins `llmr.4`: the move is PR D3.*

### PR D3: LLM Router moves to gateway `llmr.5` and proves the reason reaches a client in both layouts

- [ ] **Depends on:** PR D2's release, and PRs A1 and D1 merged first, since all three edit `october-issues-wire.test.mjs`. It bumps `packages/core/package.json`, `packages/cli/package.json` and `package-lock.json`, which the release commit of PR B1 also changes: it branches after B1. Branch `fix/gateway-refusal-reason` from trunk. This PR is also remediation Task 10's bump: it replaces the branch `fix/gateway-log-control` that task names. *Since 2026-11-29: it is also harness Task 5 Step 7 and the finish plan's Task 1 Steps 3 and 4, and this PR is where they are tracked now.*
- [ ] **Files it may touch:** `packages/core/package.json:19`, `packages/cli/package.json:39`, `package-lock.json` (through npm), `packages/core/src/gateway/http/error-detail.ts`, `packages/core/test/unit/gateway/error-detail.test.mjs`, `packages/core/test/integration/gateway/october-issues-wire.test.mjs`.
- [ ] **The one change:** the pin moves, and the compat layout does not repeat a summary the gateway already wrote.
- [ ] **The result you see:** both layouts answer a model no provider has with one sentence that names the provider, the stage, the status and the reason, once.
- [ ] **Unit:** `error-detail.test.js`.
- [ ] **Live:** the wire test below, in both layouts, on the released tarball. Pass predicate: the regular expression matches and the bracketed label appears once.
- [ ] **Perf:** none: no hot path.

Today's bodies for `model: "no-provider-has-this-model-body"`, both status 400 (run on `llmr.4`):

- single: `"message":"All target providers failed."`
- compat: `"message":"All target providers failed. [provider|model_resolution|400] Model \"no-provider-has-this-model-body\" is not configured for target provider anthropic. Allowed models: native. Requested model: no-provider-has-this-model-body."`

#### Task D3.1: A summary the gateway already wrote is not added twice

**Files:**
- Modify: `packages/core/src/gateway/http/error-detail.ts`: `appendAggregateErrorAttemptSummary`
- Test: `packages/core/test/unit/gateway/error-detail.test.mjs`

- [ ] **Step 1: The failing test.**

```js
test("a summary the gateway already put in the message is not added twice", () => {
  const attempts = [{ provider_name: "Provider", stage: "upstream", status: 429, message: "Too many requests" }];
  const input = JSON.stringify({ error: { message: "All target providers failed. [Provider|upstream|429] Too many requests", attempts } });
  const output = JSON.parse(appendAggregateErrorAttemptSummary(input, [], { requestedModel: "Provider/native" }));
  assert.equal(output.error.message, "All target providers failed. [Provider|upstream|429] Too many requests Requested model: Provider/native.");
});
```

- [ ] **Step 2: Run it.** `node build/test.mjs core && node --test .test-dist/core/test/unit/gateway/error-detail.test.js`. Expected: FAIL. The message today is `All target providers failed. [Provider|upstream|429] Too many requests [Provider|upstream|429] Too many requests Requested model: Provider/native.` (run).
- [ ] **Step 3: Strip it first.** Right after `parsedError.attempts` is known to be a non-empty array, compute `formatAttemptSummaries(parsedError.attempts)` over the attempts as received. When the message ends with a space and that text, cut both off and go on with the shorter message. Everything after that line stays.
- [ ] **Step 4: Run the file.** Expected: PASS.
- [ ] **Step 5: Commit.** `fix(gateway): do not repeat the reason when the gateway's refusal already carries it`

This commit is safe on `llmr.4` too, where no message ends with a summary.

#### Task D3.2: The pin moves to `v1.0.22-llmr.5`, and the wire test reads the reason in both layouts

**Files:**
- Modify: the two manifests and the lockfile
- Test: `packages/core/test/integration/gateway/october-issues-wire.test.mjs`: `a request for a model no provider has gets one Logs row and one usage event (${layout})`

- [ ] **Step 1: The failing test.** In that test, read the body once into `text` and replace `assert.equal(response.status, 400, await response.text());` with:

```js
    const text = await response.text();
    assert.equal(response.status, 400, text);
    const { message } = JSON.parse(text).error;
    assert.match(message, new RegExp(`^All target providers failed\\. \\[provider\\|model_resolution\\|400\\] Model "${model}" is not configured for target provider anthropic\\. Allowed models: native\\.`));
    assert.equal(message.split("[provider|model_resolution|400]").length, 2, message);
```

- [ ] **Step 2: Run it on `llmr.4`.** `node build/test.mjs core && LLMR_TEST_GATEWAY_ENTRY="$PWD/node_modules/@the-next-ai/ai-gateway/bin/next-ai-gateway.js" node --test --test-name-pattern="a request for a model no provider has" .test-dist/core/test/integration/gateway/october-issues-wire.test.js`. Expected: the single case FAILS on the `assert.match`, the compat case passes.
- [ ] **Step 3: Move the pin.** Harness Task 5 Step 7 as written (`docs/superpowers/plans/completed/2026-11-22-backlog-harness.md`): change `v1.0.22-llmr.4` and `1.0.22-llmr.4` to `.5` in the gateway URL in both manifests, then `npm install`. Expected: `git diff --stat` shows the two manifests and `package-lock.json`, and the lock resolves one `node_modules/fastify` at 5.10.0 or later.
- [ ] **Step 4: Run Step 2's command.** Expected: PASS both cases.
- [ ] **Step 5: Run the gate.** `npm run test:architecture` includes `gateway-dependency.test.mjs`, which checks the URL, the version and the `sha512`. The line near 330 of the wire test, which pins the `beforeAuth failed:` prefix, must still pass unchanged.
- [ ] **Step 6: Commit.** `fix(gateway): move to gateway 1.0.22-llmr.5, which says why every provider failed and starts without the Fastify deprecation warning`

Not in this pair: the context-limit translation Claude Code's retry reads, which the compat layout has and the single layout does not (read). It is a new finding and needs a row. *Stale since `llmr.5`, read 2026-11-30: the release contains the fork commit `6a35311`, which answers an upstream context-limit refusal in Anthropic's wording, so the single layout gets the translation from the fork when the pin moves. Not run through LLM Router. The audit before this PR is built checks it, and the wire test may assert it.* A wire test of `error.code` through a profile refusal: the fork test of Task D2.2 is the proof, and the compat layout already sends the code at the top (read, `pipeline.ts:484`).

### PR D4: The request log says what it lost, and reads through a lock

- [ ] **Depends on:** nothing. Branch `fix/request-log-edges` from trunk. One commit per task.
- [ ] **Files it may touch:** `packages/core/src/observability/request-log-runtime.ts` (`close`), `packages/core/src/observability/request-log-store.ts` (`pruneOldRequestLogs`), and the two test files named below. `request-log-store.ts` is also C3's, in other functions: C3 comes after D4 in the order and rebases.
- [ ] **The one change:** two failures at the request log's edges stop being silent or fatal.
- [ ] **The result you see:** a warning in the log when a quit drops records, and a Logs page instead of `database is locked`.
- [ ] **Unit:** the two tests below. The audit built Task D4.2 from this text: red on `database is locked`, then 8 of 8.
- [ ] **Live:** none beyond the tests: each needs a second process holding a lock or a writer that never answers, and the tests build exactly those against the real worker and a real SQLite file.
- [ ] **Perf:** none: no hot path. A read that meets a lock now returns after SQLite's 5 s busy timeout where it threw after the same 5 s.

#### Task D4.1: A close that drops records says so (F-LOGS-14)

`close()` awaits `this.flush(options).catch(() => undefined)` and never reads the result (read, `request-log-runtime.ts:417`). With a writer that never answers, `flush` returned `{ pending: 2, timedOut: true }` and `close` logged nothing (run).

**Files:**
- Modify: `packages/core/src/observability/request-log-runtime.ts`: `close`
- Test: `packages/core/test/integration/observability/request-log-runtime.test.mjs`

- [ ] **Step 1: The failing test.**

```js
test("RequestLogRuntime says how many records a close left unwritten", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-request-log-runtime-close-test-"));
  const fixture = path.join(dir, "worker.cjs");
  writeFileSync(fixture, `
    const { parentPort } = require('node:worker_threads');
    parentPort.postMessage({ type: 'ready' });
    parentPort.on('message', () => undefined);
  `);
  const runtime = createRequestLogRuntime({ dbFile: path.join(dir, "request-logs.sqlite"), workerFile: fixture });
  const warned = [];
  const warn = console.warn;
  console.warn = (...args) => warned.push(args.join(" "));
  try {
    runtime.enqueueRecord(createRecord("lost-at-close-1"));
    runtime.enqueueRecord(createRecord("lost-at-close-2"));
    await runtime.close({ timeoutMs: 200 });
    assert.deepEqual(warned.filter((line) => line.startsWith("[request-log] Closed with")), ["[request-log] Closed with 2 records not written."]);
  } finally {
    console.warn = warn;
    rmSync(dir, { force: true, recursive: true });
  }
});
```

- [ ] **Step 2: Run it.** `node build/test.mjs core && node --test --test-name-pattern="a close left unwritten" .test-dist/core/test/integration/observability/request-log-runtime.test.js`. Expected: FAIL, the list is empty.
- [ ] **Step 3: Read the result.** In `close`, keep the flush's result. When `pending` is above 0, `console.warn` the line the test pins, with the count. When the flush throws, warn `[request-log] The last flush before closing failed: ` and `formatRuntimeError(error)`. A clean close logs nothing.
- [ ] **Step 4: Run the file.** Expected: PASS.
- [ ] **Step 5: Commit.** `fix(logs): say how many request log records a close left unwritten`

#### Task D4.2: A read does not fail because its prune met a lock (F-LOGS-3)

`list()` calls `pruneOldRequestLogs` (read, `request-log-store.ts:1099`), which deletes with no `try` once the day or the stored retention has changed (lines 1593 and 1620). With another connection holding `BEGIN IMMEDIATE` and the stored retention changed, `list()` threw `SQLITE_BUSY: database is locked`, and the same call pruned and returned once the lock was gone (run).

**Files:**
- Modify: `packages/core/src/observability/request-log-store.ts`: `pruneOldRequestLogs`
- Test: `packages/core/test/integration/observability/request-log-retention.test.mjs`, which gains `import { createBetterSqliteDatabase } from "@llmr/core/storage/sqlite-native.ts";`

- [ ] **Step 1: The failing test.**

```js
test("a page is listed while another connection holds the write lock, and pruned once it lets go", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-request-log-retention-busy-"));
  const dbFile = path.join(dir, "request-logs.sqlite");
  const store = new RequestLogStore(dbFile);
  let other;
  try {
    await setDays(store, 30);
    await store.record(rowStartedDaysAgo(5));
    assert.equal((await store.list({})).total, 1);
    (await store.getDatabase()).pragma("busy_timeout = 50");
    other = createBetterSqliteDatabase(dbFile);
    other.prepare("UPDATE request_log_settings SET value = '1' WHERE key = 'retention_days'").run();
    other.exec("BEGIN IMMEDIATE");
    assert.equal((await store.list({})).total, 1);
    other.exec("ROLLBACK");
    assert.equal((await store.list({})).total, 0);
  } finally {
    other?.close();
    await store.close();
    rmSync(dir, { force: true, recursive: true });
  }
});
```

- [ ] **Step 2: Run it.** `node build/test.mjs core && node --test .test-dist/core/test/integration/observability/request-log-retention.test.js`. Expected: FAIL on the second `list` with `database is locked`.
- [ ] **Step 3: Catch the lock.** Wrap the body of `pruneOldRequestLogs` from the `pruneRawTraceEvents` call to the end of the delete loop in a `try`. An error whose `code` is `SQLITE_BUSY` or `SQLITE_LOCKED` returns without setting `lastRetentionCleanupKey`, so the next call tries again. Any other error is thrown as before. No log line: a read retries on every page.
- [ ] **Step 4: Run the file.** Expected: PASS, 8 tests.
- [ ] **Step 5: Prove it.** Set `lastRetentionCleanupKey` inside the new `catch`. Expected: the last assertion fails with `1 !== 0`. Restore it.
- [ ] **Step 6: Commit.** `fix(logs): list the Logs page when the retention prune meets a locked database`

The limit that stays: a write that calls the same prune goes on to its own write, which fails on the same lock as before.

Task D4.3 of the first draft, a price update the request log refuses is sent again (F-PRICE-17), is Task C2.7, corrected.

### PR D5: A `User-Agent` names Codex only by the whole word, and the docs say where identity headers rest

- [ ] **Depends on:** nothing. Branch `fix/client-label-word` from trunk. It shares no file with remediation Task 24, which changes only `sensitive-headers.ts` and `route-trace.test.mjs` (read), so the two need no order.
- [ ] **Files it may touch:** `packages/core/src/gateway/http/io.ts` (`inferClientFromUserAgent`), its test file, `docs/src/content/docs/en/guides/claude-apps-gateway.md`.
- [ ] **The one change:** `mycodexwrapper/1.0` is labelled `mycodexwrapper`, not `Codex`.
- [ ] **The result you see:** a refused caller or a gateway-mode request from such a wrapper shows its own name in Logs and reads `unknown` in Agent Analysis.
- [ ] **Unit:** the test below.
- [ ] **Live:** none: the label is a pure function of one header, and the wire file's label tests cover its callers.
- [ ] **Perf:** none: no hot path.

F-LABEL-8 has three parts (read). `inferAgentKind` ends with `inferAgentFromText(entry.client)` (`request-log-store.ts:2180`), and that function already matches `codex` only as a whole word (line 2288). So `mycodexwrapper` becomes Codex one step earlier, in `inferClientFromUserAgent`, by `normalized.includes("codex")` (`io.ts:66`). That is the part built here. A key named `codex` naming its rows is the owner's call, Task D5.1. Older rows gaining an agent follows from the agent being worked out when the row is read, and stays.

F-LABEL-12 and F-LABEL-14 state one rule from two callers: a request with no stored key is named from its `User-Agent`. Both stay limits. This PR narrows one word of that rule and nothing else.

#### Task D5.1: GATE D-1. May a key's name name the agent?

- [ ] **Step 1: GATE D-1.** A question for the owner, which no run settles.
  - **Keep (recommended).** A key named `codex`, or a profile key such as `profile:codex`, names its rows Codex when nothing in the headers or the body says otherwise. Cost: nothing to build. LLM Router's own profile keys depend on it in the single layout, where the stored headers are the upstream's and the client's `User-Agent` is not in the row (read, `raw-trace-sync.ts:1755`). A user who names a key after an agent they do not use it with gets that agent's name.
  - **Only LLM Router's profile keys.** A label names the agent only when the key's id starts with `profile:`. Cost: the row would have to carry the key's id, which it does not today. Medium.
  - **Never.** Remove the last line of `inferAgentKind`. Cost: one line, and single-layout rows whose body does not give the agent away read `unknown`.
  
  With "keep" this task ends here and F-LABEL-8's key half closes as decided.

#### Task D5.2: `inferClientFromUserAgent` matches `codex` as a word

**Files:**
- Modify: `packages/core/src/gateway/http/io.ts`: line 66
- Test: `packages/core/test/unit/gateway/http-boundary.test.mjs`, which already imports `inferGatewayClient`

- [ ] **Step 1: The failing test.**

```js
test("a User-Agent names Codex only by the whole word", () => {
  const refused = { kind: "refused" };
  for (const userAgent of ["codex_cli_rs/0.172.0 (Mac OS 26.0; arm64)", "codex-tui/0.172.0", "openai-codex/1.0", "Codex Desktop/1.2"]) {
    assert.equal(inferGatewayClient(refused, { "user-agent": userAgent }), "Codex", userAgent);
  }
  assert.equal(inferGatewayClient(refused, { "user-agent": "mycodexwrapper/1.0" }), "mycodexwrapper");
  assert.equal(inferGatewayClient(refused, { "user-agent": "codexical/2.0 node" }), "Node.js");
});
```

- [ ] **Step 2: Run it.** `node build/test.mjs core && node --test .test-dist/core/test/unit/gateway/http-boundary.test.js`. Expected: FAIL, `'Codex' !== 'mycodexwrapper'` (the audit's run, built from this text; after Step 3 the file and the core suite pass).
- [ ] **Step 3: Change the test at line 66** from `normalized.includes("codex")` to `/(^|[^a-z0-9])codex([^a-z0-9]|$)/.test(normalized)`. The other names in that function do not change.
- [ ] **Step 4: Run the file,** then `october-issues-wire.test.js` with the gateway entry, whose label tests send `claude-cli` and `curl` agents. Expected: PASS.
- [ ] **Step 5: Commit.** `fix(logs): name a client Codex only when its User-Agent has the whole word`

#### Task D5.3: The docs say a request's headers rest on disk until its trace is imported (F-LABEL-10)

**Files:**
- Modify: `docs/src/content/docs/en/guides/claude-apps-gateway.md`, the paragraph under "What LLMR records"

- [ ] **Step 1: Add two sentences** at the end of that paragraph, after "The Logs page stores the identity headers' values as `[redacted]`.":

  > Before that, each request's headers rest for about a second in a file under `raw-trace-spool` in LLMR's data folder, the identity headers of any key among them, until the request is written to Logs and the file is removed. A request that cannot be written is kept under `.llmr-dead-letter` there for seven days.

  Both figures are read from `raw-trace-sync.ts`: the import removes the bundle, and `defaultRawTraceDeadLetterRetentionMs` is seven days. The fork masks credential headers in that file and not the identity headers, which LLM Router reads from it (read, fork `handler.ts:9474`).
- [ ] **Step 2: Commit.** `docs(gateway): say where a request's identity headers rest before it reaches Logs`

### PR D6: The trace intake flushes a bundle's part files side by side (part of F-LOGS-12)

- [ ] **Depends on:** PR D1 merged, since both edit `raw-trace-sync.ts`. `raw-trace-sync.test.mjs` is also F1's: whichever merges second rebases. Branch `perf/trace-part-sync` from trunk after D1.
- [ ] **Files it may touch:** `packages/core/src/observability/raw-trace-sync.ts` (`syncRawTracePartFiles`), `packages/core/test/unit/observability/raw-trace-sync.test.mjs`.
- [ ] **The one change:** the six or seven part files of one bundle are fsynced together, not one after another.
- [ ] **The result you see:** on a disk that takes 100 ms a fsync, two wire tests that import four bundles finish in 7.6 s, where they took 10.3 s.
- [ ] **Unit:** the test below.
- [ ] **Live:** `Logs rows sent before the gateway stops are listed after it` and `a single-layout Logs row is imported on the gateway's notice, not by the periodic scan`, with the delay of the perf box. Pass predicate: both pass at 200 ms a fsync, where the first fails on trunk before remediation Task 18.
- [ ] **Perf:** metric, the wall time of those two tests with a `setTimeout` after each `handle.sync()` in `syncFile` and `syncDirectory`, added for the measurement and removed. Trunk baseline, measured first: 10.3 s at 100 ms, and 16.1 s with one failure at 200 ms. The prototype: 7.6 s at 100 ms and 14.2 s with both passing at 200 ms (run, once each). It fails if the 100 ms figure is not at least 2 s under the baseline taken the same day. The number of fsync calls stays 21 a bundle. Only how many wait in line changes.

The host flushes each bundle 21 times (run). The part files are flushed in a `for` loop, then their folder once (read, `syncRawTracePartFiles`). The loop's order guards nothing: the barrier that matters is that every part and the folder are flushed before the ready marker is written, and `Promise.all` keeps that. The rest of the chain is not touched. Which of the other fsyncs can go needs each one set against the crash it guards, S3 and S4 in PR D1's table, and that review is not in this plan.

#### Task D6.1: Part files are flushed together

**Files:**
- Modify: `packages/core/src/observability/raw-trace-sync.ts`: `syncRawTracePartFiles`
- Test: `packages/core/test/unit/observability/raw-trace-sync.test.mjs`

- [ ] **Step 1: The failing test.** The synchronizer takes a `syncPartFile` dependency (read, line 57). Build a bundle of three part files and a manifest as `raw trace bundle preserves manifest lifecycle metadata` does, pass a `syncPartFile` that counts how many calls are open and resolves each after a `setImmediate`, send the manifest with that file's `sendRawTrace` helper, and assert:

```js
    assert.equal(result.statusCode, 202);
    assert.equal(calls, 3);
    assert.equal(mostOpenAtOnce, 3);
```

- [ ] **Step 2: Run it.** `node build/test.mjs core && node --test .test-dist/core/test/unit/observability/raw-trace-sync.test.js`. Expected: FAIL, `1 !== 3`.
- [ ] **Step 3: Replace the loop** with `await Promise.all(rawTraceManifestParts(manifest).map(...))`, each part's checks and flush unchanged inside the callback, and the `syncDirectory(directory)` call after it as now.
- [ ] **Step 4: Run the file.** Expected: PASS. Then measure the perf box, baseline first.
- [ ] **Step 5: Commit.** `perf(logs): flush a trace bundle's part files together`

### Not in this phase

- **F-LOGS-4.** The first retention save after a start sends its value twice (run: the writer received `7`, `7`). Both sends write the same value and nothing a user sees differs. The existing test `RequestLogRuntime sends an unchanged retention to the writer once` already warms the writer up to step round it and says why in a comment. Not worth a change.
- **F-PRICE-32.** A price update counts as 128 bytes in the queue's budget whatever its tiers hold (read). The budget is 128 MB and the queue also stops at 2,000 items, so the undercount cannot bind first. Not worth a change.
- **F-LABEL-3 and F-LABEL-9.** One rule, told twice: the trace import reads forwarded identity in either layout, and a trace update writes none to a row the host wrote. The misuse needs LLM Router's per-start core token, which only a process that can already read LLM Router's memory holds. The fix the register proposes, taking forwarded fields from a trace only in the single layout, would drop the identity of a real marked-key request whenever the trace is imported before the host's own usage write, the race F-LOGS-7 describes, and the test `raw trace usage capture keeps the client label the request log gets` pins today's behaviour. Stays a limit until F-LOGS-7 is fixed. Then it is three lines in `attemptStoredBundle`.
- **F-LABEL-12 and F-LABEL-14.** Stated limits. A caller chooses its own `User-Agent`, and the key is the anchor.
- **F-LABEL-11.** Remediation Task 24.
- **F-LOGS-6.** A stated limit, already in the docs (`configuration/observability.md:35`, the triage's read).
- **F-LOGS-2 and F-LABEL-2.** Decide rows whose default the research recommends. Another phase.
- **The rest of F-LOGS-12.** Fewer fsyncs, and adopting more than one bundle at a time. See PR D6.
- **F-LOGS-13, met on the way.** Twelve requests sent back to back in the single layout, then a 4 s pause: 7 to 9 of 12 rows were listed, in 11 of 11 runs, and nothing was left in the spool's source folders (run). In two of three runs with 6 s more after a restart all twelve arrived, and in the third only eight. So most of the missing rows are late, not lost, and some may be lost. It is not the stop, which was 4 s away. Setting `RAW_TRACE_UPLOADER_CONCURRENCY` to 8 or to 1 changed nothing, so the fork's cap of six waiting captures is not shown to be the cause. Whether that variable reaches the child was not checked. The cause is still open. This also explains the one run in ten where designs (a) and (b) kept 7 of 8 rows.
- **A final scan at stop, a drain on `disconnect`, and the context-limit translation in the single layout.** Named under PR D1 and PR D3. Each needs a row before it is built: docs task F8 writes the context-limit one, with the two the audit found.

### Open with the owner

Every gate here is a row of the table at the top of Phase G: D-1 (Task D5.1), D-2 to D-5 (PR D2), and G-0 for whether D1 lands before 9.2.0.

1. **GATE D-2, PR D2 Task D2.1 Step 1.** His word to start the fork branch `refusal-reason` in `~/dev/llmr-gateway`. Nothing is pushed.
2. **GATE D-3, PR D2 Task D2.2 Step 7.** His word to push that branch.
3. **GATE D-4, PR D2 Task D2.2 Step 8.** His word for the merge into `llmr` and the release commit's push, after G-3. This is also remediation Task 10's gate.
4. **GATE D-5, PR D2 Task D2.2 Step 9.** His word for the tag `v1.0.22-llmr.5`.
5. **GATE D-1, PR D5 Task D5.1.** May a key's name name the agent? Recommended: keep. Nothing is built for it either way unless he chooses "only profile keys" or "never".
6. **Each PR's merge,** once per PR, as the Global Constraints say.
7. **Not a gate, for him to do:** an entry in `/Users/jason/dev/AI-OS/references/cross-repo.md` for the gateway fork, covering the release pin and the provider protocol and undici coupling. It has none today.

---

## Phase E: agent configs, restore and provider logins

This phase closes the faults that can send a login to a wrong host, write a config an agent cannot load, write through a link to the Claude Code account file, or leave an agent pointing at files LLM Router deleted. It then gives the window a place for an apply that failed outside a save. Two PRs, one docs task, three questions for the owner and five checks for the VM pass.

Rows closed by a PR: F-GATEWAY-17, F-CODEX-3, F-CODEX-6, F-TEST-29, F-TEST-37, F-TEST-28, F-RESTORE-27, F-RESTORE-31 (its helper-file half), F-RESTORE-13, F-RESTORE-7, F-RESTORE-10 (Pi), F-GATEWAY-3, F-UI-6, F-RESTORE-33. Row closed by the docs task: F-RESTORE-37. Every other row of the group is placed under "Not in this phase".

**Order, by harm for size.** E1 first: a local agent's login token sent to a typed address. GATE G-0 asks whether it lands before 9.2.0. E2 second, in task order: a Codex config that does not parse and a wrong error on open (Tasks E2.1 to E2.3), the account file, the deleted helper files and a save that throws (Tasks E2.4 to E2.8), then the status plumbing (Tasks E2.9 and E2.10).

**What waits on what.** E1 branches from trunk. The drafter wrote Tasks E2.1 to E2.10 as three PRs in a row. They all change `packages/core/src/profiles/service.ts` and `packages/core/test/integration/profiles/profile-service.test.mjs`, so by decision 3 (tasks that touch the same files land as one branch and one PR) they are one PR, E2, one commit per task, in task order. E2 also changes `packages/ui/src/pages/home/App.tsx`, as E1 does, in other functions, so E2 branches after E1 has merged.

**How this text was checked.** Every fix and every test below was built in a scratch worktree at `7bdb261c` and then removed. With all fixes in, `profile-service.test.js` ran 426 tests, 426 passed (the file's 403 plus 12 probes and 11 tests of this text), `codex-config-strip.test.js`, `claude-environment.test.js` and `provider-setup-steps.test.js` passed, `npm run typecheck` exited 0, `rtk bypass npm run lint` exited 0 and `npm run test:architecture` ran 220 of 220 (my runs). With the sources put back to trunk and the tests kept, exactly the tests this text calls failing failed: seven in `profile-service.test.js`, one in `claude-environment.test.js`, one in `provider-setup-steps.test.js`. No window, no agent CLI and no gateway child was part of any run, with one accident that Task E2.2 describes.

**Rule for every test here.** A test never touches the real home. Each one below works in the test's own temp home (`process.env.LLMR_INTERNAL_HOME_DIR`) or in a folder it makes with `mkdtempSync`. No test sets `LLMR_EXTENSIONS_DIR`, since none needs it.

### PR E1: An import draft keeps its login to the address the import gave (F-GATEWAY-17). **Review-gated**

Branch `fix/import-draft-login-address`, from trunk.

- [ ] **Depends on:** nothing. GATE G-0 asks whether it lands before 9.2.0.
- [ ] **Files it may touch:** `packages/ui/src/pages/home/shared/types.ts`, `packages/ui/src/pages/home/shared/providers.ts`, `packages/ui/src/pages/home/components/providers.tsx`, `packages/ui/src/pages/home/App.tsx`, `packages/ui/test/unit/provider-setup-steps.test.ts`.
- [ ] **The one change:** a provider draft made by "Import local agent provider" remembers the address the import returned. While the address in the form differs from it, the automatic probe, Refresh and Check Connection send nothing and the form says "Add the provider to check the new address with your local login." (The wording for an import draft changed in PR 196's review round, 2026-11-28: the add form has no Save button.)
- [ ] **Result you see:** import a local login, change the API endpoint field, and no request leaves the machine until the provider is saved.

**What is real (read and run, mine).** The fault is real and wider than the row says.

- The core sends a login to whatever address the candidate names. `providerProbeLiveCodexOauth` (`packages/core/src/providers/probe.ts:1018`) reads the live Codex login whenever a plugin whose key holds `codex-oauth` is in the request, with no check of the URL, and `providerProbeAuthRequest` (`:912`) puts it on the request. A Claude apps gateway plugin does the same with the session token (`:959-982`), and a plugin's static `auth` headers the same (`:935`). Run: a copy of the test `connectivity probe prefers live Codex auth over saved OAuth plugin tokens` with the candidate changed to `http://127.0.0.1:49123/v1` and `fetch` stubbed recorded one request, to `http://127.0.0.1:49123/v1/responses`, carrying `Bearer <the live token from the temp home's auth.json>`.
- The only guard is in the window, and it skips an unsaved import. `savedLoginAddressChanged` (`shared/providers.ts:844`) returns false when `existingProvider` is undefined or `draft.providerPlugins` is not empty. An import sets `providerPlugins: result.providerPlugins` on the draft (`components/providers.tsx:1443`) and the preset to custom, so the API endpoint field shows and is editable (`:2079`, `:2371`). Editing it does not clear the plugins. Only a preset change does (`updatePreset`, `:2223`).
- Three callers send those plugins to the address in the form. Refresh (`App.tsx:1646-1652`) and Check (`:1697`, `:1735-1742`) pass `providerConnectivityProviderPlugins`, which returns the draft's own plugins first. The third the row does not name: the automatic probe (`App.tsx:1508-1533`) runs 350 ms after any change of the address when the draft holds the placeholder key, and sends `providerDraft.providerPlugins` with it. So typing a new address is enough. No click is needed.
- `onboarding.tsx:276` and `components/providers.tsx:3765` call the same function before Check, so they need no change of their own.
- Not run: a real window. No test renders `App.tsx` effects: the UI tests have no DOM, so `renderToStaticMarkup` runs no effect. The audit built Steps 4 and 5 and removed the guard of Step 5 again: no test failed (its run). The automatic probe's wiring is proved only by the live box below. What the tests do prove, for both senders, is the rule the guard calls: `savedLoginAddressChanged(moved, undefined)` is the exact call of Step 5.
- Confirmed by the audit (run, 2026-11-28). The core half: a copy of `connectivity probe prefers live Codex auth over saved OAuth plugin tokens` with the candidate at `http://127.0.0.1:49123/v1` and `fetch` stubbed recorded one request, `http://127.0.0.1:49123/v1/responses`, with `Bearer <the live token>`. The window half: Step 1's test fails on `main` on its fourth assertion, which is the guard both the buttons and, after Step 5, the automatic probe ask. With Steps 3 to 5 built it passes, and the imported address itself, with or without a trailing slash and spaces, still checks (its second and third assertions).

**Why a field on the draft and not a check in the core.** A plugin carries a key and a provider name and no address (`agents/local-providers/codex.ts:931`, `opencode.ts:317`), so the core cannot tell a right address from a wrong one without a new plugin field and a migration of saved plugins. The draft is where the import's address is known. Saving the edited address is still allowed, and the gateway then uses the login there. That is the user's own saved choice, and it is the rule the edit dialog already follows (follow-ups plan, Task 10, option (i)).

**Not covered, on purpose.** A draft typed by hand with the placeholder key and the name of a saved login borrows that login's plugins (`provider-setup-steps.test.ts:86-88` pins it). It needs the user to type the placeholder, so it stays out.

- [ ] **Unit:** Task E1.1's test, red then green. `npm run test:ui` passes.
- [ ] **Live (VM pass, the owner's VM, never his Mac):** start a stub that logs requests, `python3 -m http.server 49123` in a terminal. In LLM Router open Providers, Add, Import local agent provider, and import the Codex login. Change the API endpoint to `http://127.0.0.1:49123/v1` and wait five seconds. Press Refresh, then Check Connection. Pass: the stub's log shows no request, and the form shows "Add the provider to check the new address with your local login." Then set the endpoint back to the imported one and press Refresh. Pass: the model list loads as before. (The wording for an import draft changed in PR 196's review round, 2026-11-28: the add form has no Save button.)
- [ ] **Perf:** none: no hot path. The change is one string comparison per probe.

#### Task E1.1: The draft remembers the import's address, and the three senders ask it

**Files:**
- Modify: `packages/ui/src/pages/home/shared/types.ts` (`AddProviderDraft`, line 95)
- Modify: `packages/ui/src/pages/home/shared/providers.ts` (`savedLoginAddressChanged`, lines 844-849)
- Modify: `packages/ui/src/pages/home/components/providers.tsx` (`importCandidate`, line 1443)
- Modify: `packages/ui/src/pages/home/App.tsx` (the probe effect, before line 1508)
- Test: `packages/ui/test/unit/provider-setup-steps.test.ts`

**Interfaces:**

```ts
// shared/types.ts, in AddProviderDraft, after providerPlugins
providerPluginsBaseUrl?: string;

// shared/providers.ts, same name and parameters as today
export function savedLoginAddressChanged(draft: AddProviderDraft, providerPlugins: unknown[] | undefined, existingProvider?: GatewayProviderConfig): boolean
```

- [ ] **Step 1: Write the failing test.** Append to `packages/ui/test/unit/provider-setup-steps.test.ts`:

```ts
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
});
```

- [ ] **Step 2: Run it and see it fail.**

Run: `node build/test.mjs ui && node --test .test-dist/ui/test/unit/provider-setup-steps.test.js`
Expected: 7 tests, 1 fails, on `savedLoginAddressChanged(moved, [], undefined)` being `false`, the fourth assertion (`false !== true`; the audit's run).

- [ ] **Step 3: Add the field and the rule.** In `shared/types.ts` add `providerPluginsBaseUrl?: string;` under `providerPlugins: unknown[];`. Replace the body of `savedLoginAddressChanged` with:

```ts
  const loginAddress = draft.providerPlugins.length > 0
    ? draft.providerPluginsBaseUrl
    : existingProvider !== undefined && providerConnectivityProviderPlugins(draft, providerPlugins, existingProvider).length > 0
      ? providerBaseUrl(existingProvider)
      : undefined;
  return loginAddress !== undefined && normalizeProviderBaseUrl(draft.baseUrl) !== normalizeProviderBaseUrl(loginAddress);
```

The second branch is today's rule word for word, so the nine assertions of `the saved login is used only while the draft keeps the saved address` keep passing (run, mine).

- [ ] **Step 4: Set the field at the import.** In `importCandidate` (`components/providers.tsx`), add `providerPluginsBaseUrl: result.provider.baseUrl,` under `providerPlugins: result.providerPlugins,`. Nothing clears it. A preset change empties `providerPlugins`, and the rule reads the field only while the draft holds plugins.

- [ ] **Step 5: Guard the automatic probe.** In the probe effect of `App.tsx`, directly above the block that starts `if ((providerDraft.providerPlugins.length > 0 && !hasLocalAgentLoginKey(providerDraft)) || claudeLoginProviderDraft) {`, add:

```ts
    if (savedLoginAddressChanged(providerDraft, undefined)) {
      providerProbeRequestId.current += 1;
      setProviderProbe(undefined);
      setProviderProbeError(savedLoginAddressChangedMessage);
      setProviderProbeLoading(false);
      return;
    }
```

`refreshProviderModels` and `checkProviderDraft` already call the function and need no edit.

- [ ] **Step 6: Run the test and the gate.**

Run: `node build/test.mjs ui && node --test .test-dist/ui/test/unit/provider-setup-steps.test.js`, then `npm run typecheck`, `rtk bypass npm run lint`, `npm run test:ui`.
Expected: 7 of 7 pass. Typecheck and lint exit 0, and the UI suite is 339 of 339 (the audit built Steps 3 to 5 from this text: its run).

- [ ] **Step 7: Prove it.** Put the old body of `savedLoginAddressChanged` back. The new test fails on its fourth assertion. Restore the new body.

- [ ] **Step 8: Commit.** `fix(ui): keep an imported login to the address the import gave (F-GATEWAY-17)`

### PR E2: Codex refusals, restores and the window's apply failures (F-CODEX-3, F-CODEX-6, F-RESTORE-27, 31, 13, 7, 10, F-GATEWAY-3, F-UI-6, F-RESTORE-33, F-TEST-28, 29, 37). **Review-gated**

Branch `fix/profiles-apply-and-restore`, from trunk after E1 has merged. One commit per task, Tasks E2.1 to E2.10 in order. The three parts below each keep the boxes the drafter wrote for them. The PR's own boxes are the union.

- [ ] **Depends on:** E1 merged (`App.tsx`). It shares `gateway/application/gateway-service.ts` with D1 (`stopGateway`) and C2 (the constructor's `resolvePrice`), in other functions, and `contracts/app.ts` with C1 and C3, in other types: whichever merges second rebases.
- [ ] **Files it may touch:** the three parts' lists below, together.
- [ ] **The one change:** a profile apply that cannot work is refused before it writes, a restore does no harm to a file that is not LLM Router's, and a failed apply reaches the window, the Open button included.

#### Tasks E2.1 to E2.3: a Codex apply refuses an array of tables, and an open reports a refused apply (F-CODEX-3, F-CODEX-6, F-TEST-29, F-TEST-37)

- [ ] **Files these tasks may touch:** `packages/core/src/profiles/codex-config-strip.ts`, `packages/core/src/profiles/service.ts` (`applyCodexProfile`, and one new export beside `warnProfileApplyFailures`), `packages/core/src/profiles/launch-service.ts` (`openProfileFromLlmr`), `packages/core/test/integration/profiles/profile-service.test.mjs`, `packages/core/test/unit/profiles/codex-config-strip.test.mjs`.
- [ ] **What they change:** a Codex config LLM Router cannot write beside is refused before it is written, and opening a profile whose apply failed says why.
- [ ] **Result you see:** with `[[model_providers.llm-router]]` in `config.toml`, a save leaves the file as it was and names the line. With a refused profile, Open shows the refusal and not "Profile launcher was not found".
- [ ] **Unit:** the tests of Tasks E2.1 to E2.3. `LLMR_TEST_GATEWAY_ENTRY="$PWD/node_modules/@the-next-ai/ai-gateway/bin/next-ai-gateway.js" npm run test:core` passes.
- [ ] **Live (VM pass):** on the VM put `[[model_providers.llm-router]]` and a `name = "Mine"` line in `~/.codex/config.toml`, enable a System default Codex profile and save. Pass: the Profiles page shows the "as an array of tables" message and `config.toml` is byte for byte what it was (`shasum` before and after). Then press Open on that profile. Pass: the error is the same refusal, with no "Re-save".
- [ ] **Perf:** none: no hot path. One more comparison in a scan the apply already makes.

#### Task E2.1: Refuse `[[model_providers.<id>]]` under the profile's id (F-CODEX-3)

**What is real (run, mine).** With `[[model_providers.llm-router]]\nname = "Mine"\nbase_url = "http://127.0.0.1:9/v1"\n` as the user's file, an apply reports ok and writes a file that `smol-toml` rejects with "trying to redefine an already defined table or value". The scanner names an array header `[[model_providers.llm-router]]` (`codex-config-strip.ts:463`), so neither `removeCodexProviderTable` nor `headerlessCodexProviderTable` matches it. Three neighbours parse after the apply and stay allowed: `[[model_providers]]`, `[[model_providers.mine]]` and `[[model_providers.llm-router.extra]]` (run, mine). Inferred, not run: that Codex itself rejects an array of tables as a provider, so a user who has this line already has a broken provider. No Codex CLI was run.

**Files:**
- Modify: `packages/core/src/profiles/codex-config-strip.ts:42-57` (`headerlessCodexProviderTable`)
- Modify: `packages/core/src/profiles/service.ts` (`applyCodexProfile`, after the `own-id` refusal at line 751)
- Test: `packages/core/test/integration/profiles/profile-service.test.mjs`

**Interfaces:**

```ts
export function headerlessCodexProviderTable(source: string, providerId: string): "array-of-tables" | "own-id" | "root-inline" | undefined
```

- [ ] **Step 1: Write the failing test and its control.** Add both after `a Codex apply is refused over a headerless provider whose id needs quotes`:

```js
test("a Codex apply is refused over a provider of LLMR's id written as an array of tables", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = `[[model_providers.llm-router]]\nname = "Mine"\nbase_url = "http://127.0.0.1:9/v1"\n`;
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, config }) => {
    const codex = (await applyProfileConfig(config)).clients.find((client) => client.client === "codex");
    assert.equal(codex?.ok, false);
    assert.match(codex.message, /defines the provider "llm-router" as an array of tables, \[\[model_providers\.llm-router\]\]/);
    assert.match(codex.message, /LLMR left .* unchanged\./);
    assert.equal(readFileSync(codexConfigFile, "utf8"), original);
    assert.deepEqual(readdirSync(codexDir), ["config.toml"]);
  }, plantCodexOriginal(original), { applied: false });
});

test("a Codex apply goes ahead over an array of tables of another id", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = `[[model_providers.mine]]\nname = "Mine"\nbase_url = "http://127.0.0.1:9/v1"\n`;
  await withAppliedDefaultProfiles(["default-codex"], async ({ config }) => {
    const codex = (await applyProfileConfig(config)).clients.find((client) => client.client === "codex");
    assert.equal(codex?.ok, true, codex?.message);
  }, plantCodexOriginal(original));
});
```

The control's harness parses every `.toml` in the folder after the apply, so it also proves the written file loads.

- [ ] **Step 2: Run and see the first fail.**

Run: `node build/test.mjs core && node --test --test-name-pattern="array of tables" .test-dist/core/test/integration/profiles/profile-service.test.js`
Expected: the first fails on `codex?.ok` being `true`. The control passes (run, mine).

- [ ] **Step 3: Name the case in the scan.** In `headerlessCodexProviderTable` change the return type as above, read `kind` in the loop, and add the check before the `key === undefined` line:

```ts
  for (const { key, kind, table } of scanTomlStatements(source)) {
    if (kind === "header" && table === `[[model_providers.${id}]]`) {
      return "array-of-tables";
    }
    if (key === undefined) {
```

- [ ] **Step 4: Refuse it.** In `applyCodexProfile`, between the `own-id` refusal and the `root-inline` one:

```ts
    if (headerless === "array-of-tables") {
      return refusedProfileStatus(profile, configFile, `${configFile} defines the provider "${providerId}" as an array of tables, [[model_providers.${tomlKey(providerId)}]], and Codex cannot load that beside the table LLMR writes for this profile. Remove that definition, or set this profile's providerId in LLM Router's config to another id. LLMR left ${configFile} unchanged.`);
    }
```

- [ ] **Step 5: Run both tests, then the two files.**

Run: the command of Step 2, then `node --test .test-dist/core/test/integration/profiles/profile-service.test.js .test-dist/core/test/unit/profiles/codex-config-strip.test.js`
Expected: both pass, and no other test of the two files changes (run, mine).

- [ ] **Step 6: Prove it.** Remove the three lines of Step 3. The first test fails again on `codex?.ok`. Put them back.

- [ ] **Step 7: Commit.** `fix(profiles): refuse a Codex apply over the profile's provider written as an array of tables (F-CODEX-3)`

#### Task E2.2: An open reports the profile's failed apply (F-CODEX-6)

**What is real (run and read, mine).** A System default Codex profile with `providerId` `openai` and `cliMiddleware: true` is refused at its first apply, and the launcher its plan names, `<config dir>/bin/llmr-codex-cli-stdio-default-codex`, is an absolute path that does not exist (run). `openProfileFromLlmr` (`launch-service.ts:161-180`) only logs the refusal and then throws "Profile launcher was not found: ... Re-save the profile and try again." (run: that text, in the red run of Step 2). PR 186's two refusals and Task E2.1's reach the same line. The CLI is already right: `cli.ts:191-194` throws the message of a failed `applyProfileRuntimeConfig`. So this task brings the window's Open to what the CLI does. `getProfileOpenCommand` only builds a command the CLI then runs, so it needs no change.

**A warning from my own run.** The first form of this test did not remove the launcher. An earlier test of the same file had written one, so today's code found it and started it once, detached. That launcher runs `codex` from `PATH` with `CODEX_HOME` and `HOME` set to the test's temp home (read, in the launcher's text). `codex` is installed on this Mac. No `codex` process was left (`pgrep`, run), and the real `~/.codex` was not in its environment (inferred from that text, not checked by reading the real home, which the rules forbid). The test below removes the launcher first, and on today's code it then stops at the launcher check and starts nothing (run: the rejection text is "Profile launcher was not found"). Do not drop that line. The audit read the path again: `openProfileFromLlmr` reaches `spawnCommandLaunch` only after the `existsSync(plan.command)` check, and after Step 4 only after the failure check, and the apply and restore code of this PR spawns nothing (`grep` of `profiles/service.ts`, `codex-config-strip.ts` and `claude-code/environment.ts`). It ran every test of this PR red and green under `env -i` with a temp `HOME` and `LLMR_INTERNAL_HOME_DIR` and a `PATH` of node, npm and `/usr/bin:/bin` only, where no `codex`, `claude` or other agent binary is reachable: no agent process started.

**Files:**
- Modify: `packages/core/src/profiles/service.ts` (new export above `warnProfileApplyFailures`, line 1076)
- Modify: `packages/core/src/profiles/launch-service.ts:27` (import) and `:165` (`openProfileFromLlmr`)
- Test: `packages/core/test/integration/profiles/profile-service.test.mjs`

**Interfaces:**

```ts
// The status of this profile's own apply when it failed, by the agent and the file the apply names.
export function profileApplyFailure(result: Pick<ProfileApplyResult, "clients">, profile: ProfileConfig): ProfileClientApplyStatus | undefined
```

- [ ] **Step 1: Write the failing test.** Add `import { openProfileFromLlmr } from "@llmr/core/profiles/launch-service.ts";` to the imports, and after the tests of Task E2.1:

```js
test("opening a Codex profile whose apply was refused reports the refusal", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ config }) => {
    // An earlier test's launcher would be started by today's code. With none on disk it stops at its own check.
    rmSync(path.join(CONFIGDIR, "bin", "llmr-codex-cli-stdio-default-codex"), { force: true });
    await assert.rejects(
      openProfileFromLlmr(config, { profileId: "default-codex", surface: "cli" }),
      /^Error: Codex does not start with a config that defines its built-in provider "openai"\./
    );
  }, plantCodexOriginal(), {
    applied: false,
    configure: (config) => {
      const profile = config.profile.profiles.find((item) => item.id === "default-codex");
      profile.providerId = "openai";
      // The launcher path is then absolute, so today's code stops at its own check and starts nothing.
      profile.cliMiddleware = true;
    }
  });
});
```

- [ ] **Step 2: Run and see it fail.**

Run: `node build/test.mjs core && node --test --test-name-pattern="whose apply was refused" .test-dist/core/test/integration/profiles/profile-service.test.js`
Expected: fails, the rejection being `Error: Profile launcher was not found: <temp home>/.llm-router/bin/llmr-codex-cli-stdio-default-codex. Re-save the profile and try again.` (run, mine, in the whole file).

- [ ] **Step 3: Add the lookup.** In `service.ts`:

```ts
export function profileApplyFailure(result: Pick<ProfileApplyResult, "clients">, profile: ProfileConfig): ProfileClientApplyStatus | undefined {
  const file = profilePath(profile);
  return result.clients.find((status) => !status.ok && status.enabled && status.client === profile.agent && sameFile(status.path, file));
}
```

`status.enabled` keeps a failed restore of a switched-off profile on the same file from blocking the open.

- [ ] **Step 4: Throw it on open.** In `openProfileFromLlmr` replace `warnProfileApplyFailures(await applyProfileConfig(config));` with:

```ts
  const applied = await applyProfileConfig(config);
  warnProfileApplyFailures(applied);
  const failure = profileApplyFailure(applied, profile);
  if (failure) {
    throw new Error(failure.message);
  }
```

and add `profileApplyFailure` to the import from `@llmr/core/profiles/service`. The throw is above every surface branch, so the app surface of Codex, Workbuddy, ZCode and Claude Code gets it too.

- [ ] **Step 5: Run the test and the file.** Expected: the test passes, and `profile-service.test.js` and `profile-open-lookup.test.js` have no new failure (run, mine).

- [ ] **Step 6: Prove it.** Remove the `if (failure)` block. The test fails with the launcher text again. Put it back.

- [ ] **Step 7: Commit.** `fix(profiles): report a profile's failed apply when it is opened (F-CODEX-6)`

**This changes an interaction, so PR E2 waits for the owner's review before merge.** Before it, a profile whose apply failed for any reason still opened when its launcher was on disk from an earlier apply. After it, Open stops with the reason.

#### Task E2.3: Three tests the Codex code lacks (F-TEST-29 first half, F-TEST-37). Tests only

Each of these passes on trunk. Each is here for the mutant it kills.

**Files:**
- Test: `packages/core/test/unit/profiles/codex-config-strip.test.mjs`
- Test: `packages/core/test/integration/profiles/profile-service.test.mjs`

- [ ] **Step 1: The marker skip.** Append to `codex-config-strip.test.mjs`:

```js
test("a marker after a blank line inside LLMR's table does not keep the blank lines below it", () => {
  const content = [
    "approval_policy = \"never\"", "",
    managedProviderStart, "[model_providers.llm-router]", "name = \"LLM Router\"", "experimental_bearer_token = \"llmr-profile-TEST\"", "",
    managedProviderEnd, "", "[projects.\"/tmp/own\"]", "trust_level = \"trusted\"", ""
  ].join("\n");
  assert.equal(strip(content), "approval_policy = \"never\"\n\n[projects.\"/tmp/own\"]\ntrust_level = \"trusted\"\n");
});
```

Mutant it kills: `isMarker` dropped from the call of `removedTableStatements` at `codex-config-strip.ts:280`. The research ran that mutant and both files stayed green, 81 of 81 and 403 of 403. With the mutant this test gets two blank lines above `[projects."/tmp/own"]` in place of one (run, mine).

- [ ] **Step 2: An unreadable config.** Add to `profile-service.test.mjs`:

```js
test("a Codex apply over a config that cannot be read reports it and does not throw", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ config }) => {
    const codex = (await applyProfileConfig(config)).clients.find((client) => client.client === "codex");
    assert.equal(codex?.ok, false);
    assert.match(codex.message, /EISDIR/);
  }, ({ codexDir }) => mkdirSync(path.join(codexDir, "config.toml"), { recursive: true }), { applied: false, parseAfter: false });
});
```

A folder named `config.toml` makes the read fail on every platform, where a mode change would not on Windows. Mutant it kills: the read of `source` and the `headerlessCodexProviderTable` check of `applyCodexProfile` moved above the `try`. With it the apply rejects and this test fails (run, mine).

- [ ] **Step 3: The user's own line.** In `a config 9.1.0 already doubled is refused on the next apply, and the switch-off removes LLMR's table`, add after `assert.doesNotMatch(restored, /llmr-profile-/);`:

```js
    assert.equal(countOf(restored, 'model_providers.llm-router.name = "Mine"\n'), 1);
```

It passes on trunk (run, mine: the restored file starts with that line). It fails if a later change of the strip takes the user's dotted line with LLM Router's table.

- [ ] **Step 4: Run both files.**

Run: `node build/test.mjs core && node --test .test-dist/core/test/unit/profiles/codex-config-strip.test.js .test-dist/core/test/integration/profiles/profile-service.test.js`
Expected: all pass.

- [ ] **Step 5: Prove the first two.** Apply each mutant named above in turn, see its test fail, and revert it.

- [ ] **Step 6: Commit.** `test(profiles): pin the marker skip, an unreadable Codex config and the user's own provider line (F-TEST-29, F-TEST-37)`

#### Tasks E2.4 to E2.8: restores leave the account file, the helper files and a shared Pi config alone (F-RESTORE-27, 31, 13, 7, 10, F-TEST-28, F-TEST-29)

Part of PR E2, after Task E2.3, on the same branch.

- [ ] **Depends on:** Tasks E2.1 to E2.3 (same two files).
- [ ] **Files these tasks may touch:** `packages/core/src/agents/claude-code/environment.ts`, `packages/core/src/profiles/service.ts` (`recoverGlobalAgentProfile`, `applyPiProfile`, `disabledPiStatus`, `disabledProfileStatus`, `restoreInactiveGlobalProfileConfigs`), `packages/core/test/unit/agents/claude-environment.test.mjs`, `packages/core/test/integration/profiles/profile-service.test.mjs`.
- [ ] **What they change:** four restore paths stop doing harm to a file that is not LLM Router's to change, or stop a save from throwing.
- [ ] **Result you see:** a linked `.claude.json` is never written. A failed Restore original settings leaves Claude Code's helper on disk. A save no longer throws on an unreadable Workbuddy or Pi config. An enabled Pi profile keeps its provider when another Pi profile on the same file is off.
- [ ] **Unit:** the tests of Tasks E2.4 to E2.8. `LLMR_TEST_GATEWAY_ENTRY="$PWD/node_modules/@the-next-ai/ai-gateway/bin/next-ai-gateway.js" npm run test:core` passes.
- [ ] **Live (VM pass):** VM check 2 under "Checks for the VM pass". It needs a real Claude Code.
- [ ] **Perf:** none: no hot path. One `lstat` per apply of a Claude Code profile with a custom folder.

#### Task E2.4: A `.claude.json` that is a link is never LLM Router's to write (F-RESTORE-27)

**What is real (run, mine).** `isClaudeCodeAccountFile` (`agents/claude-code/environment.ts:55`) resolves the folder and not the file. For a custom folder whose `.claude.json` is a link to the home folder's `.claude.json` it answered `false` (run), so `claudeCodeGlobalConfigFile` (`service.ts:2660`) hands the file to `writeClaudeCodeAutoCompactWindowsCache`, which writes through the link (read: `writeFileWithBackup`, and the research's run of `writeFileAtomic`). The owner's standing rule is that LLM Router never writes `~/.claude.json`.

**The rule built.** Any link named `.claude.json` counts as the account file, whatever it points at. That needs no path logic, covers a dangling link and a chain, and costs one thing: a user who links a custom folder's `.claude.json` somewhere else gets no `autoCompactWindowsCache` written there. The settings file is not affected.

**Files:**
- Modify: `packages/core/src/agents/claude-code/environment.ts:1` and `:55-63`
- Test: `packages/core/test/unit/agents/claude-environment.test.mjs`

- [ ] **Step 1: Write the failing test.** Change the `node:fs` import of the test file to `import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";`, add `isClaudeCodeAccountFile` to the import from `environment.ts`, and append:

```js
test("a .claude.json that is a link is never LLMR's to write", { skip: process.platform === "win32" }, () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-claude-json-link-"));
  try {
    const custom = path.join(root, "custom");
    mkdirSync(custom);
    const file = path.join(custom, ".claude.json");
    assert.equal(isClaudeCodeAccountFile(file), false);
    writeFileSync(path.join(root, "account.json"), "{}\n");
    symlinkSync(path.join(root, "account.json"), file);
    assert.equal(isClaudeCodeAccountFile(file), true);
    rmSync(file);
    symlinkSync(path.join(root, "gone.json"), file);
    assert.equal(isClaudeCodeAccountFile(file), true);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});
```

The link points inside the test's own folder, so nothing under any home is read or written.

- [ ] **Step 2: Run and see it fail.**

Run: `node build/test.mjs core && node --test .test-dist/core/test/unit/agents/claude-environment.test.js`
Expected: the new test fails on the second assertion (run, mine).

- [ ] **Step 3: Add the check.** Import `lstatSync` beside `realpathSync`. In `isClaudeCodeAccountFile`, after the basename check:

```ts
  if (isLink(file)) {
    return true;
  }
```

and above `resolvedDir`:

```ts
// A write through a link lands wherever it points, and that can be the account file.
function isLink(file: string): boolean {
  try {
    return lstatSync(file).isSymbolicLink();
  } catch {
    return false;
  }
}
```

- [ ] **Step 4: Run the test and `profile-service.test.js`.** Expected: all pass (run, mine).

- [ ] **Step 5: Prove it.** Remove the `if (isLink(file))` block. The test fails. Put it back.

- [ ] **Step 6: Commit.** `fix(profiles): never write a .claude.json that is a link (F-RESTORE-27)`

#### Task E2.5: A failed Restore original settings keeps the helper files (F-RESTORE-31)

**What is real (run, mine).** `recoverGlobalAgentProfile` (`service.ts:208`) calls `cleanupClaudeCodeGeneratedFiles` before the restore. With the Claude Code folder made read-only the restore fails, the profile's key is kept on purpose, and `settings.json` still names `apiKeyHelper: <config dir>/bin/llmr-claude-code-api-key-default-claude-code`, but the three files `llmr-claude-code-api-key-default-claude-code`, `llmr-claude-code-wif-token-default-claude-code` and `llmr-claude-code-wrapper-default-claude-code` are gone (run). Claude Code is then pointed at a helper that does not exist. The raw-list half of the row, shared with F-RESTORE-22, is not built here: see "Not in this phase".

**Files:**
- Modify: `packages/core/src/profiles/service.ts:222-229`
- Test: `packages/core/test/integration/profiles/profile-service.test.mjs`

- [ ] **Step 1: Write the failing test.**

```js
test("a failed Restore original settings keeps the helper files the settings still name", { skip: !process.env.LLMR_INTERNAL_HOME_DIR || process.platform === "win32" }, async () => {
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir }) => {
    const helper = JSON.parse(readFileSync(path.join(claudeDir, "settings.json"), "utf8")).apiKeyHelper;
    assert.equal(existsSync(helper), true);
    chmodSync(claudeDir, 0o555);
    let result;
    try {
      result = await recoverGlobalAgentProfile("default-claude-code");
    } finally {
      chmodSync(claudeDir, 0o755);
    }
    assert.equal(result.status.ok, false);
    assert.equal(JSON.parse(readFileSync(path.join(claudeDir, "settings.json"), "utf8")).apiKeyHelper, helper);
    assert.equal(existsSync(helper), true);
  });
});
```

It is skipped on Windows, where a folder's mode does not stop a write. A test run as root would not fail the restore either. CI does not run as root (inferred, not checked).

- [ ] **Step 2: Run and see it fail.** Expected: the last assertion fails, the helper is gone (run, mine).

- [ ] **Step 3: Move the cleanup below the restore.** In `recoverGlobalAgentProfile` delete the line `cleanupClaudeCodeGeneratedFiles(profile);` inside the `if (profile.agent === "claude-code")` block, and after the line that sets `restored` add:

```ts
      // After the restore: settings that still name the key helper need it on disk.
      if (profile.agent === "claude-code" && restored.ok) {
        cleanupClaudeCodeGeneratedFiles(profile);
      }
```

- [ ] **Step 4: Run the test and the file.** Expected: all pass (run, mine).

- [ ] **Step 5: Prove it.** Drop `&& restored.ok`. The test fails. Put it back.

- [ ] **Step 6: Commit.** `fix(profiles): keep Claude Code's helper files when Restore original settings fails (F-RESTORE-31)`

#### Task E2.6: The sweep reports an unreadable Workbuddy or Pi config and goes on (F-RESTORE-13)

**What is real (run, mine).** `restoreInactiveGlobalProfileConfigs` wraps the Claude Code, Codex, OpenCode and Kilo loops in `try` and not the Workbuddy, Pi and ZCode loops (`service.ts:3676-3759`). With a switched-off System default Workbuddy profile whose `config.toml` cannot be read, the function threw `EISDIR` (run). `applyProfileConfigNow` calls it last, so the save throws after the config was saved. The ZCode loop is left as it is: the owner deferred ZCode on 2026-11-27, and a `try` there loses no file.

**Files:**
- Modify: `packages/core/src/profiles/service.ts` (the Workbuddy loop at `:3686-3694`, the Pi loop at `:3737-3740`)
- Test: `packages/core/test/integration/profiles/profile-service.test.mjs`

- [ ] **Step 1: Write the failing test.**

```js
test("the sweep reports a Workbuddy config it cannot read and goes on", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-sweep-unreadable-"));
  try {
    const configFile = path.join(root, "config.toml");
    mkdirSync(configFile);
    const statuses = restoreInactiveGlobalProfileConfigs([
      { agent: "workbuddy", configFile, enabled: false, env: {}, id: "wb-unreadable", model: "", name: "Workbuddy", providerId: "llm-router", scope: "global", surface: "app" }
    ]);
    assert.deepEqual(statuses.map((status) => [status.client, status.ok]), [["workbuddy", false]]);
    assert.match(statuses[0].message, /EISDIR/);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});
```

- [ ] **Step 2: Run and see it fail.** Expected: the test fails with a thrown `EISDIR: illegal operation on a directory, read` (run, mine).

- [ ] **Step 3: Wrap the two loop bodies.** Put everything in the Workbuddy loop below its `sharedWithEnabledProfile` check into `try { ... } catch (error) { statuses.push(failedRestoreStatus("workbuddy", file, error)); }`. Put the two statements of the Pi loop below its `hasTakeoverSnapshot` check into `try { ... } catch (error) { statuses.push(failedRestoreStatus("pi", file, error)); }`. This is the form the Codex loop above them already has.

- [ ] **Step 4: Run the test and the file.** Expected: all pass. The status reads `LLMR could not restore <file>: EISDIR: illegal operation on a directory, read` (run, mine).

- [ ] **Step 5: Prove it.** Remove the Workbuddy `try`. The test throws again. Put it back.

- [ ] **Step 6: Commit.** `fix(profiles): report an unreadable Workbuddy or Pi config in the sweep (F-RESTORE-13)`

#### Task E2.7: A switched-off Pi profile leaves a file an enabled one uses, and says how to undo a restore (F-RESTORE-7, F-RESTORE-10 for Pi)

**What is real (run, mine).** Two System default Pi profiles on one `models.json`, the first on and the second off. After each of two saves the file held only the user's `my-ollama` provider, and the save's Pi status was ok, "Pi is configured to use LLMR". `disabledPiStatus` (`service.ts:2387`) restores with no `enabledOwnerOfFile` check, which Codex, OpenCode, Kilo and Claude Code have. The same function passes `staysDisabled` as `false`, so a Pi switch-off lacks the undo sentence the other agents show (read). The ZCode half of F-RESTORE-10 is not built: ZCode is deferred.

**Files:**
- Modify: `packages/core/src/profiles/service.ts` (`applyPiProfile` `:863`, `disabledPiStatus` `:2387-2397`, `disabledProfileStatus` `:3581`)
- Test: `packages/core/test/integration/profiles/profile-service.test.mjs`

**Interfaces:**

```ts
function disabledPiStatus(profile: ProfileConfig, others: ProfileConfig[] = [], staysDisabled = true): ProfileClientApplyStatus
```

- [ ] **Step 1: Write the two failing tests.**

```js
test("a switched-off Pi profile leaves the models.json an enabled Pi profile still uses", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonRoot(async (root) => {
    const agentDir = path.join(root, "pi-agent");
    mkdirSync(agentDir, { recursive: true });
    const piModels = path.join(agentDir, "models.json");
    writeFileSync(piModels, `${JSON.stringify({ providers: { "my-ollama": { baseUrl: "http://localhost:11434" } } })}\n`);
    const config = providerJsonConfig([globalPiProfile(agentDir), { ...globalPiProfile(agentDir), enabled: false, id: "pi-second", name: "Pi second" }]);
    for (const save of [1, 2]) {
      const result = await applyProfileFixture(config);
      assert.deepEqual(Object.keys(JSON.parse(readFileSync(piModels, "utf8")).providers), ["my-ollama", "llm-router"], `save ${save}`);
      assert.deepEqual(result.clients.filter((client) => client.client === "pi").map((client) => client.ok), [true], `save ${save}`);
    }
  });
});

test("a Pi switch-off says how to undo it", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonRoot(async (root) => {
    const agentDir = path.join(root, "pi-agent");
    mkdirSync(agentDir, { recursive: true });
    writeFileSync(path.join(agentDir, "models.json"), `${JSON.stringify({ providers: { "my-ollama": { baseUrl: "http://localhost:11434" } } })}\n`);
    const config = providerJsonConfig([globalPiProfile(agentDir)]);
    await applyProfileFixture(config);
    config.profile.profiles = [{ ...globalPiProfile(agentDir), enabled: false }];
    const result = await applyProfileFixture(config);
    assert.ok(result.clients.some((client) => client.client === "pi" && client.message === "Pi config was restored to what it was before LLMR. Profile is disabled. Switch it on to undo this. Pi may ask you to log in."));
  });
});
```

Both use the file's own `withProviderJsonRoot`, `providerJsonConfig`, `globalPiProfile` and `applyProfileFixture`.

- [ ] **Step 2: Run and see both fail.** Expected: the first fails on the provider list being `["my-ollama"]`, the second on the message (both run, mine). Today's message ends at "before LLMR." (read).

- [ ] **Step 3: Change `disabledPiStatus`.** Give it the signature above. After `const file = piModelsFile(profile);` add:

```ts
  const owner = enabledOwnerOfFile(profile, others);
  if (owner) {
    return stillManagedStatus(profile, owner, file);
  }
```

and pass `staysDisabled` where the call of `disabledRestoreStatus` passes `false`.

- [ ] **Step 4: Pass the list at both callers.** In `applyPiProfile`, `return disabledPiStatus(profile, config.profile.profiles);`. In `disabledProfileStatus`, `return disabledPiStatus(profile, others, staysDisabled);`.

- [ ] **Step 5: Run the tests and the file.** Expected: all pass (run, mine).

- [ ] **Step 6: Prove it.** Remove the `if (owner)` block. The first test fails again. Put it back.

- [ ] **Step 7: Commit.** `fix(profiles): leave a Pi config an enabled profile uses, and say how to undo a Pi restore (F-RESTORE-7, F-RESTORE-10)`

#### Task E2.8: Two tests the restore code lacks (F-TEST-28, F-TEST-29 second half). Tests only

Both pass on trunk. `profiles/service.ts` changed 28 times since 2026-11-01 (the research's count), and each test is here for the mutant it kills.

**Files:**
- Test: `packages/core/test/integration/profiles/profile-service.test.mjs`

- [ ] **Step 1: The ZCode cache owner.** Add after `ZCode files nobody edited come back byte for byte`:

```js
test("a switched-off ZCode profile that never applied leaves the user's own provider of LLMR's id and its cache entry", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const originals = {
    cache: `${JSON.stringify({ providers: [{ id: "llm-router", models: [{ id: "mine" }] }, { id: "other" }], revision: 4, updatedAt: 1, version: 2 }, null, 2)}\n`,
    cli: zcodeCliOriginal,
    v2: `${JSON.stringify({ provider: { "llm-router": { name: "Mine", options: { apiKey: "sk-user-own-0001", baseURL: "https://mine.example.test/v1" } } }, theme: "light" }, null, 2)}\n`
  };
  await withZcodeProfile(async ({ files, restore }) => {
    const status = restore();
    assert.equal(status.ok, true, status.message);
    for (const [name, file] of Object.entries(files)) {
      assert.equal(readFileSync(file, "utf8"), originals[name], name);
    }
  }, originals);
});
```

Mutant it kills: `zcodeOwnedProviderIds` (`service.ts:4071`) returning `providerIds` whatever `v2/config.json` holds. With it the restore reports "No original ZCode config backup was found" and the test fails on `status.ok` (run, mine). This is a test on ZCode code and changes no ZCode behaviour, so the owner's deferral of the ZCode findings is not touched. The scenario with the profile applied first is not used: there today's code refuses the switch-off, which is finding 5 of the finish plan, deferred.

- [ ] **Step 2: The record's settings file.** Add near the other `recoverGlobalAgentProfile` tests of Claude Code:

```js
test("a restore gives a Claude Code record with no settings file the file it released", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir }) => {
    const stateFile = path.join(CONFIGDIR, "profiles", "default-claude-code", "claude", "settings-state.json");
    const { settingsFile: _dropped, ...legacy } = JSON.parse(readFileSync(stateFile, "utf8"));
    writeFileSync(stateFile, `${JSON.stringify(legacy, null, 2)}\n`);
    const result = await recoverGlobalAgentProfile("default-claude-code");
    assert.equal(result.status.ok, true, result.status.message);
    const state = JSON.parse(readFileSync(stateFile, "utf8"));
    assert.equal(state.restored, true);
    assert.equal(state.settingsFile, path.join(claudeDir, "settings.json"));
  });
});
```

Mutant it kills: `?? settingsFile` dropped at `service.ts:1342`. With it the record keeps no `settingsFile` and the last assertion fails (run, mine). Without that value `claudeCodeSettingsStateFilesOf` no longer finds the record, so the sweep would strip the restored file again (read).

- [ ] **Step 3: Run the file.** Expected: all pass.

- [ ] **Step 4: Prove both.** Apply each mutant in turn, see its test fail, revert.

- [ ] **Step 5: Commit.** `test(profiles): pin the ZCode cache owner and the restored record's settings file (F-TEST-28, F-TEST-29)`

#### Tasks E2.9 and E2.10: the window shows an apply that failed outside a save (F-GATEWAY-3, F-UI-6, F-RESTORE-33)

Part of PR E2, after Task E2.8, on the same branch.

**The data, first.**

- **What status.** The not-ok statuses of the latest apply this process ran, whoever asked for it. Its shape is the one a save already returns: `ProfileClientApplyStatus[]`. An apply with no failure makes it empty.
- **Who owns it.** The profile service. `applyProfileConfig` is the one door every apply goes through: a save, the desktop start (`main-app.ts:234`), a provider model refresh (`:265`), the apply after a gateway takeover (`service.ts:3863`), the CLI service's start (`management-server.ts:596`) and an Open. So the record is written once, there, and no caller changes. It lives in a module of its own with no imports, so the gateway service can read it without importing the profile service.
- **How the window reads it.** On `GatewayStatus`, which the window already polls (`App.tsx:363`) and which already carries one such fact, `refusedForKey`. `GatewayService.getStatus()` adds `profileApplyFailures` the way it adds `refusedForKey`. The web bridge of the CLI service returns the same `getStatus()` (`management-server.ts:395`), so the browser gets it with no further change.
- **Where it shows.** On the Profiles page, in the notice a save's failure uses (`applyError`, `App.tsx:3346`). An error an action just set is shown first.

**What PR 183 already provides.** Nothing for this. PR 183 (F-UI-1) changed the provider dialog so that a check that ran and found nothing is kept as a fact (three UI files and one test, read with `git show --stat 4b6bccb6`). It carries no status from the main process. What this PR builds on is older: `profileStatusNotices` and `setProfileActionError` from PR 167, and the `refusedForKey` field.

**What it does not do.** It does not retry a failed apply. The next save, model refresh or start applies again, and a clean apply clears the notice. An apply that throws (a config that failed to load) leaves the earlier record. The record is per process: the desktop app does not see what a CLI service on the same machine recorded.

- [ ] **Depends on:** E1 merged (`App.tsx`) and Tasks E2.4 to E2.8 (`service.ts`, `profile-service.test.mjs`).
- [ ] **Files these tasks may touch:** create `packages/core/src/profiles/apply-failures.ts`. Modify `packages/core/src/profiles/service.ts` (`applyProfileConfig`), `packages/core/src/contracts/app.ts` (`GatewayStatus`), `packages/core/src/gateway/application/gateway-service.ts` (`getStatus`), `packages/ui/src/pages/home/shared/profile-status-notices.ts`, `packages/ui/src/pages/home/App.tsx`, `packages/core/test/integration/profiles/profile-service.test.mjs`, new `packages/ui/test/component/profile-apply-failures.test.tsx`.
- [ ] **What they change:** the failures of the latest apply are kept where the window can read them.
- [ ] **Result you see:** start LLM Router with a Codex config it refuses, open the Profiles page, and the refusal is shown without a save.
- [ ] **Unit:** the tests of Tasks E2.9 and E2.10. `npm run test:core` with the gateway entry and `npm run test:ui` pass. The audit built Tasks E2.1, E2.2, E2.4, E2.9 and E2.10 from this text on one branch: typecheck and lint pass, architecture 220 of 220, core 2,576 tests with 2,560 passed and 16 skipped, UI 339 of 339 (its run).
- [ ] **Live (VM pass):** quit LLM Router. Put `model_providers.llm-router.name = "Mine"` at the top of `~/.codex/config.toml` with a System default Codex profile enabled. Start LLM Router and open the Profiles page without saving anything. Pass: within ten seconds the page shows "defines the provider "llm-router" without its own [model_providers.llm-router] header". Remove the line and save any profile. Pass: the notice is gone within ten seconds.
- [ ] **Perf:** metric: the size of the gateway status the window polls. Probe: `JSON.stringify(gatewayService.getStatus()).length` in the test of Task E2.9 after a clean apply. Baseline, measured first on trunk in the same test. The number that fails: any growth after a clean apply, since the field is left out when the list is empty.

#### Task E2.9: Keep the latest apply's failures and put them on the gateway status (F-GATEWAY-3, F-UI-6)

**Files:**
- Create: `packages/core/src/profiles/apply-failures.ts`
- Modify: `packages/core/src/profiles/service.ts:197-205`
- Modify: `packages/core/src/contracts/app.ts:1965-1976`
- Modify: `packages/core/src/gateway/application/gateway-service.ts:504-515`
- Test: `packages/core/test/integration/profiles/profile-service.test.mjs`

**Interfaces:**

```ts
// packages/core/src/profiles/apply-failures.ts
export function rememberProfileApplyFailures(statuses: ProfileClientApplyStatus[]): void
export function latestProfileApplyFailures(): ProfileClientApplyStatus[]

// contracts/app.ts, in GatewayStatus, between pid and refusedForKey
profileApplyFailures?: ProfileClientApplyStatus[];
```

- [ ] **Step 1: Write the failing test.** Add `import { latestProfileApplyFailures } from "@llmr/core/profiles/apply-failures.ts";` to the imports, and:

```js
test("the latest apply's failures are kept for the window and cleared by a clean apply", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ config }) => {
    await applyProfileConfig(config);
    assert.deepEqual(latestProfileApplyFailures().map((status) => [status.client, status.ok]), [["codex", false]]);
    assert.match(latestProfileApplyFailures()[0].message, /built-in provider "openai"/);
    withCodexProviderId("llm-router")(config);
    await applyProfileConfig(config);
    assert.deepEqual(latestProfileApplyFailures(), []);
  }, plantCodexOriginal(), { applied: false, configure: withCodexProviderId("openai") });
});
```

- [ ] **Step 2: Create the module with no caller, run, and see the test fail.** The module holds one `let` list. `rememberProfileApplyFailures` keeps the statuses that are not ok, and `latestProfileApplyFailures` returns the list. It imports only the contract's type, so the gateway service can read it without importing the profile service. The getter's name differs from Task E2.2's `profileApplyFailure`, which finds one profile's failure in a result: the first draft named both `profileApplyFailure(s)` in the same PR.

Run: `node build/test.mjs core && node --test --test-name-pattern="kept for the window" .test-dist/core/test/integration/profiles/profile-service.test.js`
Expected: fails on the first `deepEqual`, the list being empty (run, mine).

- [ ] **Step 3: Record in `applyProfileConfig`.** Replace its two inner lines with:

```ts
    const result = await applyProfileConfigNow(config, options);
    const clients = mergeProfileStatuses(result.clients);
    rememberProfileApplyFailures(clients);
    return { ...result, clients };
```

and import `rememberProfileApplyFailures` from `@llmr/core/profiles/apply-failures`.

- [ ] **Step 4: Carry it on the status.** Add the field to `GatewayStatus`. In `getStatus()`:

```ts
    const { profileApplyFailures: _staleFailures, refusedForKey: _stale, ...status } = this.status;
    const applyFailures = latestProfileApplyFailures();
    return {
      ...status,
      ...(applyFailures.length > 0 ? { profileApplyFailures: applyFailures } : {}),
```

with the rest of the returned object as it is, and the import from `@llmr/core/profiles/apply-failures`. `this.status` can hold an earlier `getStatus()` copy, which is why the stale field is dropped first, as `refusedForKey` is.

- [ ] **Step 5: Run the test and the gate.** Expected: the test passes, `npm run typecheck` exits 0 and `npm run test:architecture` passes (run, mine: 220 of 220 with these four edits in).

- [ ] **Step 6: Prove it.** Remove the `rememberProfileApplyFailures(clients);` line. The test fails. Put it back.

- [ ] **Step 7: Commit.** `feat(profiles): keep the latest apply's failures on the gateway status (F-GATEWAY-3, F-UI-6)`

#### Task E2.10: The Profiles page shows them, and the on/off switch clears an old error (F-UI-6, F-RESTORE-33)

Built by the audit from this text, with the test below in place of the drafter's helper test: it renders the Profiles page with `renderToStaticMarkup`, as `profiles.test.tsx` does (its run: red on the missing export, then 1 of 1, and the UI suite 339 of 339).

**Files:**
- Modify: `packages/ui/src/pages/home/shared/profile-status-notices.ts`
- Modify: `packages/ui/src/pages/home/App.tsx` (`updateProfileItem` `:3120`, `applyError` `:3346`)
- Create: `packages/ui/test/component/profile-apply-failures.test.tsx`

**Interfaces:**

```ts
export function profileErrorText(actionError: string, applyFailures: ProfileClientApplyStatus[] = []): string
```

- [ ] **Step 1: Write the failing test,** a new file:

```tsx
import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { ProfileClientApplyStatus } from "@llmr/core/contracts/app.ts";
import { ProfileView } from "@llmr/ui/pages/home/components/profiles.tsx";
import { profileErrorText } from "@llmr/ui/pages/home/shared/profile-status-notices.ts";
import { appConfigFixture } from "../fixtures/index.ts";

const failed: ProfileClientApplyStatus = { client: "codex", enabled: true, message: "LLMR left config.toml unchanged.", ok: false, path: "/x/config.toml" };

const profilesPage = (applyError: string) => renderToStaticMarkup(<ProfileView addProfile={() => undefined} applyError={applyError} config={appConfigFixture()}
  copyProfileCliCommand={() => undefined} editProfile={() => undefined} openProfileApp={() => undefined}
  profileRuntimeStatus={{ profiles: [] }} recoverGlobalProfile={() => undefined} removeProfile={() => undefined}
  stopProfileApp={() => undefined} updateProfileItem={() => undefined} />);

test("the Profiles page shows the latest apply's failures, and an action's own error in their place", () => {
  assert.match(profilesPage(profileErrorText("", [failed])), /text-destructive">LLMR left config\.toml unchanged\.</);
  const action = profilesPage(profileErrorText("Failed to open.", [failed]));
  assert.match(action, /text-destructive">Failed to open\.</);
  assert.doesNotMatch(action, /LLMR left config\.toml unchanged\./);
  assert.doesNotMatch(profilesPage(profileErrorText("", undefined)), /text-destructive/);
});
```

- [ ] **Step 2: Run and see it fail.**

Run: `node build/test.mjs ui && node --test .test-dist/ui/test/component/profile-apply-failures.test.js`
Expected: the build fails, `No matching export ... for import "profileErrorText"` (the audit's run).

- [ ] **Step 3: Add the helper** of the Interfaces block to `profile-status-notices.ts`: the action's error when there is one, otherwise the failures' messages joined by a space.

- [ ] **Step 4: Use it on the Profiles page.** In `App.tsx` change `applyError: profileActionError,` to `applyError: profileErrorText(profileActionError, gatewayStatus.profileApplyFailures),` and import the helper beside `profileStatusNotices`. The add and edit dialogs and the onboarding step keep `profileActionError` alone: they show the error of their own form.

- [ ] **Step 5: Clear the old error at the switch.** Make `setProfileActionError("");` the first statement of `updateProfileItem`, as the other profile actions do at their start (`App.tsx:2737`, `:2753`, `:2799`). That is F-RESTORE-33: `showProfileStatuses` sets the error only when a save has one and nothing cleared it when the switch was used (read).

- [ ] **Step 6: Run the test and the gate.** `npm run typecheck`, `rtk bypass npm run lint`, `npm run test:ui`. Expected: all pass.

- [ ] **Step 7: Commit.** `fix(ui): show the latest apply's failures on the Profiles page, and clear an old error at the switch (F-UI-6, F-RESTORE-33)`

**This changes what the Profiles page shows, so PR E2 waits for the owner's review before merge.**

### Docs task E3: one sentence for a shared-home profile's key line (F-RESTORE-37). Docs only, straight to `main`

- [ ] **Check first (read, mine).** `docs/src/content/docs/en/configuration/profiles.md` already states four of the limits the research lists. Line 221 says a value set while LLM Router held the file is removed if LLM Router writes that key (F-RESTORE-23), that the user's own `apiKeyHelper` comes back only with the saved copy (F-RESTORE-25), and that "a file no record names ... can still lose values a later save takes for LLMR's" (F-RESTORE-26). Line 226 has F-RESTORE-15, line 228 the mode half of F-RESTORE-37, line 230 the link to a folder (F-RESTORE-29). So F-RESTORE-26 needs no new sentence. The research says no sentence covers it. The file does.
- [ ] **Add one sentence** to the paragraph at line 61, after "Switching the profile off revokes that key once LLMR has put the profile's settings back.":

> A profile that shares your Claude Code home keeps its own settings file in LLMR's folder, and that file keeps the line of the revoked key until you enable the profile again or delete it.

  Evidence: the follow-ups plan's run of 2026-11-24 (theirs). Not re-run by me. If the builder cannot reproduce it in a temp home, the sentence is not added and the row stays a limit with no docs line.
- [ ] **Read** the paragraph once more as a whole. Commit `docs(profiles): say that a shared-home profile's file keeps a revoked key line (F-RESTORE-37)`.

### Checks for the VM pass

These are lines of the end pass (decision 1). None gates a PR. All run on the owner's throwaway VM, never on his Mac.

1. **F-CODEX-8, with the refusals of PR 186 and Task E2.1.** Enable a System default Codex profile. (a) Set its `providerId` to `openai` in LLM Router's config and save. (b) Put `model_providers.llm-router.name = "Mine"` at the top of `~/.codex/config.toml` and save. (c) Put `[[model_providers.llm-router]]` there and save. Pass for each: the Profiles page shows that refusal's message, and `shasum ~/.codex/config.toml` is the same before and after. Then remove the line, save, and run `codex --version` and one prompt. Pass: Codex starts and answers through LLM Router.
2. **F-RESTORE-27, after E2.** Make a custom Claude Code folder, link its `.claude.json` to `~/.claude.json` (`ln -s ~/.claude.json <folder>/.claude.json`), point a System default Claude Code profile's settings file at `<folder>/settings.json`, note `shasum ~/.claude.json`, save, open Claude Code once, switch the profile off. Pass: the sum is unchanged at every step and no `.claude.json.llmr-*` file sits beside either path.
3. **F-GATEWAY-18.** With an agent app open and behind another window, press Open on its profile. Pass: the app comes to the front. Note the macOS version, since the option used is deprecated since macOS 14.
4. **F-GATEWAY-19, the window steps.** Phase 0 Task 4 Step 6, items 3 to 5: sign in to the Claude apps gateway in the browser, import it, press Check Connection, then Sign out. Pass: each step ends with the result that plan names.
5. **F-RESTORE-8 and F-RESTORE-34, only when ZCode work resumes.** With a System default ZCode profile on, open ZCode from the app button, quit it, switch the profile off. Pass: `~/.zcode/v2/bots-model-cache.v2.json` is byte for byte what it was before the takeover and no safety copy was made.

### Not in this phase

**Codex**

- **F-CODEX-2, the stale table of an old provider id.** Not built: it needs a design. Both small fixes were prototyped and both break a pinned behaviour. Taking any `model_providers` table that carries a profile token fails `a restore says so when the user's own settings still hold the profile's key`, which keeps a user's own table that holds the token and tells them (run, mine). Taking any table with LLM Router's marker above it at the apply would remove the table of a second Codex-family profile that shares the file (read). The fix that would hold is for the written record to name the provider id LLM Router last wrote and for the apply to remove that id's table when the id changed, leaving out the ids of other enabled profiles on the file. The harm today is a table with a token that the restore revokes, and the Restore button already says the file still holds it (`service.ts:256`, read).
- **F-CODEX-5, the early return before displaced tables.** Not built: the return is pinned on purpose. Moving it fails `a displaced profile table alone is no reason to rewrite a file with nothing of LLMR's in it` (`codex-config-strip.test.mjs:489`, run, mine). The research calls it a one-line reorder. The test says the behaviour is wanted.
- **F-CODEX-4.** Not worth fixing: no product path strips twice.
- **F-CODEX-7.** A stated limit. The leftover original holds no token.
- **F-CODEX-8.** VM check 1.
- **F-CODEX-9.** Not worth fixing, and its open run is done. After a refused first apply, Restore original settings left `config.toml` byte for byte, reported "LLMR found nothing to restore", and removed the profile key (run, mine). The record and the key a refusal leaves do no harm.
- **F-CODEX-10.** GATE E-1.

**Gateway**

- **F-GATEWAY-16.** GATE E-4.
- **F-GATEWAY-18, F-GATEWAY-19.** VM checks 3 and 4. Of the three rows the brief ties to the fork's `checkProviderHealth`, only the second half of F-GATEWAY-19 rests on it. The function is still there at fork commit `d35913c` (`src/gateway/provider-health-check.ts:26`, called from `provider-health-scheduler.ts:114` and `manager/routes.ts:502`, read with `git grep`), and no file under `packages/core/src` names it (grep, mine). The register's answer of 2026-11-27 stands, so nothing is built and no fork change is asked for.

**Restore, by the research's groups**

- **`restoreInactiveGlobalProfileConfigs`: F-RESTORE-6.** GATE E-2. F-RESTORE-13 is Task E2.6.
- **Pi and ZCode switch-off paths.** F-RESTORE-7 and the Pi half of 10 are Task E2.7. F-RESTORE-12 (a Pi or ZCode file whose JSON the user broke keeps the key) is not built: the Pi fix is one matcher, but it was not prototyped here and the ZCode half is deferred. It goes to the next restore batch with F-RESTORE-19. F-RESTORE-11 is a limit: only a `models.json` an older build replaced whole.
- **ZCode cache writes: F-RESTORE-8, F-RESTORE-34.** Deferred with ZCode. VM check 5.
- **OpenCode and Kilo strip: F-RESTORE-16, 17, 18, 19.** 16 and 17 are not worth fixing: they need a user's own provider that carries LLM Router's `x-llmr-client` header. 18 is not worth fixing: a `provider` that is not an object is not a config OpenCode loads (inferred, no OpenCode run). 19 is real and not built here: the restore must go by the file the record names, which is a change across the apply and the restore. Next restore batch.
- **The raw profile list: F-RESTORE-22 and the list half of F-RESTORE-31.** Not built. It needs two enabled System default profiles of one agent in the saved config, and the window's `normalizeProfileItems` already enforces one (`shared/profiles.ts:1522`, read), so only a hand-edited config reaches it. The helper-file half of 31, which any failed restore reaches, is Task E2.5.
- **Claude Code strip and displaced values: F-RESTORE-23, 24, 25.** Stated limits, and the docs already say them (`profiles.md:221`, read). No decision is open.
- **Links and paths.** F-RESTORE-27 is Task E2.4. F-RESTORE-30 (a path that differs only by letter case on macOS) is not built: a fix has to ask the file system whether it folds case, and the harm needs two profiles that spell one path two ways.
- **UI and logging.** F-RESTORE-33 is in Task E2.10. F-RESTORE-32 and 21 are not worth fixing: log noise and one status that wins over another.
- **Backups.** F-RESTORE-20 is not built: in the generated-scope case the copy sits in LLM Router's own folder beside the live file that holds the same key (read, inferred to add no exposure). F-RESTORE-36 is not worth fixing: two saves in the same millisecond.
- **Reachable only through a hand-edited config.** F-RESTORE-14 and F-RESTORE-35. Not worth fixing. The window cannot make either state.
- **Limits.** F-RESTORE-15, 26, 29: in the docs already. F-RESTORE-28: the code keeps the status ok on purpose and says why (`service.ts:2726-2729`). F-RESTORE-37: docs task E3.
- **F-RESTORE-9.** GATE E-3.
- **F-RESTORE-1, 4, 5.** Another group's.

**Tests**

- F-TEST-28, 29 and 37 are Tasks E2.3 and E2.8. No other TEST row belongs to this group.

### Open with the owner

- **GATE E-1, F-CODEX-10.** A user's own `[model_providers.llm-router]` table, written with a header, is taken out while the profile is on and put back at the switch-off, and nothing says so. Options. (a) One sentence in `profiles.md`: costs a docs commit and changes no behaviour. (b) Refuse the apply as the headerless case does: one more branch in `headerlessCodexProviderTable`, and it breaks a setup that round-trips correctly today. (c) Leave it. Recommendation: (a). The table comes back whole, so the harm is surprise, and a sentence answers surprise.
- **GATE E-2, the ZCode sweep (F-RESTORE-6) and where a ZCode profile's files live.** The side finding is real (read and run, mine). `resolveZcodeConfigFile` has no scope branch (`agents/zcode/profile-config.ts:38`), and the window's own new ZCode profile has scope "Only opened from LLMR" with `configFile` `~/.zcode/cli/config.json` (`shared/profiles.ts:559-579`, `:1502`, `:1845`). So that default profile writes the user's `~/.zcode`. Run in a temp home with exactly that profile: each save wrote the three files and the sweep of the same save took LLM Router's provider out again, so the profile never holds. The user's `cli/config.json` kept its own content, gained a `$schema` key, and got one more `config.json.llmr-backup-<time>` beside it per save (two after two saves). No user content was lost in the run. The register's fix as written, "filter the loop to global profiles", would make it worse: the profile would then hold, and nothing would give `~/.zcode` back at a switch-off, because `restoreDisabledZcodeProfile` returns early for a profile that is not System default (read). Options. (a) Keep the deferral of 2026-11-27 and build nothing: costs nothing now, and a ZCode profile made in the window stays broken. (b) The sweep skips a file an enabled ZCode profile of any scope resolves to: about three lines in `restoreInactiveGlobalProfileConfigs` and the removal of the `agent === "zcode" ||` skip at `profile-service.test.mjs:8106`. Prototyped: the profile then holds across two saves and the whole file passes with the skip removed (run, mine). The cache then gets a backup at every save, and the profile key sits in the user's `~/.zcode` under a scope that says it would not. (c) Treat every ZCode profile as System default, since its files are the user's: the right model, a wider change (records, one enabled per agent, the window's scope control), and it needs a ZCode app on the VM. Recommendation: (a) now, and (c) when ZCode work resumes. The finish plan's finding 2 says the current ZCode app may ignore every file LLM Router writes, so (b) could fix a path ZCode no longer reads.
- **GATE E-4, F-GATEWAY-16.** A routing rule can target the Claude login provider, and its requests are then refused with "no login": `routing.tsx` has no `isClaudeLoginProvider` filter, where `shared/profiles.ts` has one (the research's read). Options. (a) Hide it as a routing target: one filter in `routing.tsx` and a component test, small. (b) Keep it and say it in `routing.md`: a docs line. (c) Leave it. Recommendation: (a): it is a trap a user sets for themselves with no message until a request fails, and the fix is the rule the profile form already follows. Default with no answer: (c). No task is written until he answers.
- **GATE E-3, F-RESTORE-9.** After a restore, or while a profile is off, a config file the user deleted is written back from the saved original (Pi, ZCode, OpenCode, Kilo). Options. (a) Leave it: a file deleted during a takeover is meant to come back, and a test pins that for ZCode (`a ZCode config the user deleted during the takeover comes back from its original`). (b) Treat a missing file with no takeover in progress as the user's choice: a change in `restoreGlobalConfigFileContent` that every agent's restore goes through, with its own test matrix. Recommendation: (a), with no code.

---

## Phase F: tests, CI and dependencies

Nothing in this phase changes what a user of LLM Router sees. It changes what a red or green check means. After it, the tests that guard the files that change most say more, a broken proxy start in the Docker image fails the smoke job, the next undici update meets a test of the one caller that had none, a deprecated docs package is replaced, and the question "is the Windows job good enough to be required" is answered by one committed script and a stated bar.

Rows closed by code or tests: F-TEST-7, F-TEST-14, F-TEST-33, F-TEST-36, F-TEST-11, F-TEST-19, F-TEST-25 (PR F1). F-TEST-39 (PR F4). F-TEST-9 (PR F7). F-GATEWAY-24 gets a check that runs on every pin bump (PR F2), and stays a `limit` row. Rows closed by a record: F-TEST-30, F-TEST-20's count, F-TEST-21 (docs task F8). F-TEST-3 and F-TEST-5 end in the owner's settings, GATEs G-4 and G-5 of Phase G. Remediation Tasks 18 to 23 are not repeated: F-TEST-34, 41, 44, 27, 40 and the security half of F-TEST-5 are theirs.

Everything here was checked at `main` `7bdb261c`. "Run, mine" means I ran it on 2026-11-28 in a scratch worktree of that commit, with `HOME` and `LLMR_INTERNAL_HOME_DIR` set to a temp folder, on Node 24.22.3 unless the line says 26.13.1. "Read, mine" means I read the code at that commit. `gh` calls were read-only. I did not run Docker, Electron, Playwright or any agent CLI.

**Landing order: F1, F2, F3, F4, F5, F6, F7, then F8.** F1 is tests only and guards the files that change most (`gateway-service.ts` 11 changes since 2026-11-01, `raw-trace-sync.ts` 9, `request-log-store.ts` 16, the research's count). F2 has a date: it must be on `main` before Renovate's undici PR of 2026-12-07. F3 is the tool the Windows decision needs. The rest are in order of what a miss would cost.

| PR | Branch | Branches from | May touch |
|---|---|---|---|
| F1 | `test/order-and-mutants` | `main`, independent | `packages/core/test/unit/gateway/stored-api-keys-watch.test.mjs`, `packages/core/test/unit/gateway/core-restart.test.mjs`, `packages/core/test/unit/observability/raw-trace-sync.test.mjs`, `packages/core/test/unit/agents/app-info-paths.test.mjs`, `packages/core/test/integration/observability/request-log-store.test.mjs`, `packages/core/test/unit/models/pricing-service.test.mjs` |
| F2 | `test/undici-callers` | `main`, independent | new `packages/core/test/unit/agents/cdp-client.test.mjs`, new `tests/architecture/gateway-bundle-fetch.test.mjs` |
| F3 | `ci/first-attempt-rates` | `main`, independent | new `scripts/ci-first-attempts.mjs`, new `tests/architecture/ci-first-attempts.test.mjs` |
| F4 | `test/docker-proxy-start` | `main`, independent | `tests/system/docker-smoke.mjs` |
| F5 | `chore/renovate-compose-majors` | `main` after remediation Task 23 has merged (both edit `renovate.json` and one test) | `renovate.json`, `tests/architecture/workflow-permissions.test.mjs` |
| F6 | `chore/docs-lucide-astro` | `main`, independent | `docs/package.json`, `docs/package-lock.json`, `docs/src/components/DocPage.astro`, `docs/src/layouts/DocsLayout.astro` |
| F7 | `build/lazy-electron-import` | `main`, independent | `build/run-tests.mjs`, `tests/architecture/test-network-guard.test.mjs` |
| F8 | docs, straight to `main` | any time | the register |

One file is shared with another phase, in different tests: `raw-trace-sync.test.mjs` is also D1's and D6's. Whichever branch merges second rebases. No other PR of this plan edits `request-log-store.test.mjs` or `pricing-service.test.mjs` (the audit's count over every PR's file lists; the first draft said both were shared). F5 shares `renovate.json` and `workflow-permissions.test.mjs` with remediation Tasks 22 and 23 and waits for them.

The single-file command is `node build/test.mjs <pkg> && node --test .test-dist/<pkg>/test/<unit|integration|component>/<path>.test.js`, and for `tests/architecture/` it is `node build/test.mjs architecture && node --test .test-dist/architecture/test/<name>.test.js`. No file named in this phase needs `LLMR_TEST_GATEWAY_ENTRY`. The gate before each PR is the one in the remediation plan's Global Constraints.

---

### PR F1: Six test files say more, and one stops depending on its order

- [ ] **Depends on:** nothing. Branch `test/order-and-mutants` from `main`. Tests only, one commit per task.
- [ ] **Files:** the F1 row of the table above. No file under `src`.
- [ ] **The one change:** seven assertions and one clean-up that each fail on a named mutant or a named order, where today the suite passes.
- [ ] **Result you see:** `stored-api-keys-watch.test` passes in any order. Five mutants that pass the suite today fail it.
- [ ] **Unit:** each task's single-file command, then the gate. The core suite's totals move from 2,571 tests to 2,574 (two new tests in Task F1.2, one in F1.6), none failed, 16 skipped.
- [ ] **Live:** the same suite on the PR's Windows and Intel Mac jobs, each read by hand. Pass: `stored-api-keys-watch`, `raw-trace-sync`, `core-restart`, `app-info-paths`, `request-log-store` and `pricing-service` show no `✖`. This is the only place Task F1.4's change runs on a real Windows.
- [ ] **Perf:** the core suite's wall time. Probe: the "Run unit and architecture tests" step of the `🧪 Unit and architecture` job. Baseline: the whole job took 136 to 185 s on the last six runs of `main` (run, mine, from the jobs API). Fails above 240 s. The new tests add under one second (run, mine: the two raw trace tests took 0.26 and 0.15 s).

#### Task F1.1: The stored-key watch tests pass in any order (F-TEST-7)

`a key reload whose config load failed leaves the gateway alone, is logged once and is tried again a minute later` writes `'{'` over the stored config row and never puts it back (`stored-api-keys-watch.test.mjs`, the `UPDATE app_config SET value_json = '{'` line, read, mine). Every test in the file shares one temp home. So any test that runs after it and calls `loadAppConfig()` gets a load error. Three do and fail: `a key reload onto a stored config that would not run the gateway is refused`, `a key reload that succeeds is not repeated` and `a key restart that fails gets the restart a crash gets`. In the file's own order the corrupting test runs second to last and the one test after it passes either way, since both a load error and a config with no provider end in the same `catch` of `reloadPersistedRuntimeConfig` (read, mine).

The research's cause is wrong. `test.md` says "the shared `gatewayService` key baseline leaks between tests". Each test builds its own service. The shared thing is the row on disk: the failure text is `Failed to reload after a stored API key change: Expected property name or '}' in JSON at position 1` (run, mine, seed 4). Its count is right: seeds 1 to 8 fail in 5 of 8, with 2, 2, 3, 2 and 1 failures (run, mine, the same five seeds: 1, 2, 4, 6, 8).

**Files:**
- Modify: `packages/core/test/unit/gateway/stored-api-keys-watch.test.mjs`: that one test

- [ ] **Step 1: See it fail.** `node build/test.mjs core && for s in 1 2 4 6 8; do node --test --test-randomize --test-random-seed=$s .test-dist/core/test/unit/gateway/stored-api-keys-watch.test.js | grep -c '^✖ a key'; done`. Expected on Node 24.22.3: `4 4 6 4 2`, one per line, since the runner prints each failed test twice, once in the run and once in its summary. That is 2, 2, 3, 2 and 1 failed tests. On another Node the seeds may order the tests differently. If no seed fails, move the corrupting test to the top of the file for this step only, run the file with no flag, and expect the same three names among the failures (not run by me).
- [ ] **Step 2: Put the row back.** In that test, read the row before the `UPDATE` and restore it when the test ends:

```js
  const database = new Database(APP_CONFIG_DB_FILE);
  const stored = database.prepare("SELECT value_json FROM app_config WHERE key = 'default'").get().value_json;
  assert.equal(database.prepare("UPDATE app_config SET value_json = '{' WHERE key = 'default'").run().changes, 1);
  database.close();
  t.after(() => {
    const restore = new Database(APP_CONFIG_DB_FILE);
    restore.prepare("UPDATE app_config SET value_json = ? WHERE key = 'default'").run(stored);
    restore.close();
  });
```

- [ ] **Step 3: Run it.** `node build/test.mjs core && for s in $(seq 1 40); do node --test --test-randomize --test-random-seed=$s .test-dist/core/test/unit/gateway/stored-api-keys-watch.test.js > /dev/null || echo "seed $s failed"; done`. Expected: no output. Then the file with no flag: 15 pass. Both are my run on this exact change: 0 of 40 seeds failed, and 15 of 15.
- [ ] **Step 4: Commit.** `test(core): put the stored config back after the test that breaks it`

#### Task F1.2: Three mutants of the trace scan fail a test (F-TEST-14)

Three changes to PR 172's code pass the suite today (the PR's run, and read again by the research): the scan flag never cleared (`raw-trace-sync.ts` line 337), a scan asked for after `stop()` (line 200), and any `protocolVersion` taken on a trace-ready message (`gateway-service.ts` line 732).

**Files:**
- Modify: `packages/core/test/unit/observability/raw-trace-sync.test.mjs`: two new tests, after `a scan asked for during a replay still runs`
- Modify: `packages/core/test/unit/gateway/core-restart.test.mjs`: the test `a trace-ready message from the current child asks for a scan, and one from a replaced child does not`

**Interfaces:**
- Consumes: `writeSourceBundle(spoolDirectory, name)`, `createConfig()` and `waitFor(predicate)` of the test file, and `RawTraceSynchronizer`'s `start()`, `stop()`, `scanSourcesSoon()`. The first new test also calls `replay()`, which TypeScript marks private. The file is `.mjs`, and no public call runs one replay pass on demand.

- [ ] **Step 1: The two tests.**

```js
test("a scan asked for is spent by the replay that runs it", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-scan-spent-"));
  const spoolDirectory = path.join(dir, "spool");
  const seen = [];
  writeSourceBundle(spoolDirectory, "a");
  const synchronizer = new RawTraceSynchronizer({
    enqueueUpdate: async (input) => { seen.push(input.requestId); return true; },
    getConfig: createConfig,
    replayIntervalMs: 60000,
    sourceScanIntervalMs: 60000,
    spoolDirectory
  });
  try {
    await synchronizer.start();
    await waitFor(() => seen.includes("a"));
    writeSourceBundle(spoolDirectory, "b");
    synchronizer.scanSourcesSoon();
    await waitFor(() => seen.includes("b"));
    await synchronizer.replay();
    writeSourceBundle(spoolDirectory, "c");
    await synchronizer.replay();
    assert.equal(seen.includes("c"), false);
    assert.equal(existsSync(path.join(spoolDirectory, "c")), true);
  } finally {
    await synchronizer.stop();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a scan asked for after stop adopts nothing", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-scan-stopped-"));
  const spoolDirectory = path.join(dir, "spool");
  const seen = [];
  writeSourceBundle(spoolDirectory, "a");
  const synchronizer = new RawTraceSynchronizer({
    enqueueUpdate: async (input) => { seen.push(input.requestId); return true; },
    getConfig: createConfig,
    replayIntervalMs: 60000,
    sourceScanIntervalMs: 60000,
    spoolDirectory
  });
  try {
    await synchronizer.start();
    await waitFor(() => seen.includes("a"));
    await synchronizer.stop();
    writeSourceBundle(spoolDirectory, "b");
    synchronizer.scanSourcesSoon();
    await synchronizer.stop();
    assert.equal(seen.includes("b"), false);
    assert.equal(existsSync(path.join(spoolDirectory, "b")), true);
  } finally {
    await synchronizer.stop();
    rmSync(dir, { recursive: true, force: true });
  }
});
```

  The first `replay()` of the first test waits out the pass that adopted `b`, so the second is a pass of its own. The second `stop()` of the second test waits for any replay the scan started.
- [ ] **Step 2: The version.** In the `core-restart` test, after the first `assert.equal(scans, 1);` and before `service.adoptCoreGatewayChild({});`, add:

```js
  service.handleCoreGatewayMessage(child, { protocolVersion: 2, type: llmrRawTraceReadyMessageType });
  assert.equal(scans, 1);
```

- [ ] **Step 3: Run both files.** Expected: `raw-trace-sync.test.js` 50 pass, `core-restart.test.js` 35 pass (run, mine).
- [ ] **Step 4: Prove each.** One at a time, each reverted before the next. Delete `this.sourceScanWanted = false;` in `replayStoredBundles`: `a scan asked for is spent by the replay that runs it` fails. Delete `if (!this.started) return;` in `scanSourcesSoon`: `a scan asked for after stop adopts nothing` fails. Drop `&& record.protocolVersion === 1` from the trace-ready branch of `handleCoreGatewayMessage`: the `core-restart` test fails. All three are my runs: one failure each, in the test named, and every other test of the file passed. Then `git diff --stat packages/core/src` prints nothing.
- [ ] **Step 5: Commit.** `test(core): pin the trace scan flag, a scan after stop and the ready message's version`

#### Task F1.3: A startup wait in the raw trace tests is ten seconds, like the others (F-TEST-33)

`raw trace ACK measures only the newly admitted bundle after startup indexing` retries a `503 initializing` answer inside its own loop with `const deadline = Date.now() + 2_000` (`raw-trace-sync.test.mjs` line 916, read, mine). PR 182 raised the file's `waitFor` to 10 s for slow disks and did not reach this loop. It has not failed in CI: none of the 13 first-attempt failures since 2026-11-26 names it (run, mine, Task F3's script and the job logs).

**Files:**
- Modify: `packages/core/test/unit/observability/raw-trace-sync.test.mjs`: line 916

- [ ] **Step 1: See it fail.** In `raw-trace-sync.ts`, in `scheduleStartupReplay`, add `await new Promise((resolve) => setTimeout(resolve, 2500));` as the line before `this.storageReady = true;`. Temporary. Run `node build/test.mjs core && node --test --test-name-pattern="ACK measures only" .test-dist/core/test/unit/observability/raw-trace-sync.test.js`. Expected: FAIL, `503 !== 202` (run, mine).
- [ ] **Step 2:** `2_000` becomes `10_000`.
- [ ] **Step 3: Run it again with the delay.** Expected: PASS in about 2.7 s (run, mine). Remove the delay, and check `git diff --stat` names only the test file.
- [ ] **Step 4: Commit.** `test(core): give the raw trace ACK test ten seconds for a slow startup index`

#### Task F1.4: A key's name, and a key id that names no stored key, are pinned in the unit test (F-TEST-36)

In `a trace records the developer only when its key is a trusted forwarder`, no key has a name, and the assertion for a key id with no stored key (`clientFor(headers, [])`) gives `Claude` whether the caller is a key or a refused request (read, mine: `inferGatewayClient` returns the user-agent label for both when no display-name header is sent). So the rule "a key's name is the label, before its id" (`gatewayClientCallerForKey`, `gateway/http/io.ts` line 27) rests on the 52 second wire test.

**Files:**
- Modify: `packages/core/test/unit/observability/raw-trace-sync.test.mjs`: that test

- [ ] **Step 1:** After `assert.deepEqual(await clientFor(headers, []), ["Claude", undefined]);` add:

```js
    assert.deepEqual(await clientFor({ ...headers, "x-llmr-client": "Named" }, []), ["Named", undefined]);
    assert.deepEqual(await clientFor(headers, [{ ...key("gw", true), name: "Gateway box" }]), ["Gateway box", "dev@example.com"]);
```

  The first holds only for a caller of kind `key`: a refused request ignores the display-name header. The second holds only when the name wins over the id.
- [ ] **Step 2: Run the file.** Expected: PASS (run, mine).
- [ ] **Step 3: Prove each.** In `readRawTraceRequestLogBundle`, replace `apiKeyId ? { kind: "key", trustedForwarder: false } : { kind: "refused" }` with `{ kind: "refused" }`: this test fails, and so does `raw trace bundle preserves manifest lifecycle metadata`, the older test the row names. Revert. In `gatewayClientCallerForKey`, swap the two sides of `apiKey.name?.trim() || apiKey.id?.trim()`: only this test fails. Revert. Both are my runs.
- [ ] **Step 4: Commit.** `test(core): pin a key's name and an unknown key id in the trace's client label`

#### Task F1.5: Two discovery tests stop reading the machine's install folders (F-TEST-11)

The two tests are `an executable on the path is found without where.exe` and `a launch waits for the package list only when the first look finds nothing` (`app-info-paths.test.mjs`). Both call `stubWindows(t)` and mock no `fs` call, so `windowsInstallRoots()` reads whatever `LOCALAPPDATA`, `APPDATA`, `ProgramFiles`, `ProgramFiles(x86)` and `ProgramW6432` name (`windows-app-discovery.ts` lines 158 to 173, read, mine). The test home sets `HOME` and `USERPROFILE` and none of those five (`build/test-home-env.mjs`, `isolateTestHome`, read, mine). The research did not say which two. Proven here without Windows: with `LOCALAPPDATA` pointed at a folder that holds `Programs/OpenCode/OpenCode.exe`, `Programs/Claude/Claude.exe` and `Programs/Claude/resources/app.asar`, both tests fail on this Mac, and with the change below both pass (run, mine). Each of the other four variables fails the OpenCode test the same way before the change and passes after it (run, mine).

On the CI Windows runner neither app is installed, so the tests pass there either way. The fault is a developer's Windows machine.

**Files:**
- Modify: `packages/core/test/unit/agents/app-info-paths.test.mjs`: the `appPathNames` list that `stubWindows` clears and restores

- [ ] **Step 1: See it fail.** `mkdir -p "$TMPDIR/fakewin/Programs/OpenCode" "$TMPDIR/fakewin/Programs/Claude/resources" && : > "$TMPDIR/fakewin/Programs/OpenCode/OpenCode.exe" && : > "$TMPDIR/fakewin/Programs/Claude/Claude.exe" && : > "$TMPDIR/fakewin/Programs/Claude/resources/app.asar"`, then `node build/test.mjs core && LOCALAPPDATA="$TMPDIR/fakewin" node --test .test-dist/core/test/unit/agents/app-info-paths.test.js`. Expected: 2 fail, the two tests named above, and 9 pass.
- [ ] **Step 2:** Add eight names to `appPathNames`, so `stubWindows` deletes them and puts them back: `"APPDATA", "LOCALAPPDATA", "ProgramFiles", "PROGRAMFILES", "ProgramFiles(x86)", "PROGRAMFILES(X86)", "ProgramW6432", "PROGRAMW6432"`. The two tests that set `APPDATA` themselves do so after `stubWindows` and restore it themselves, so they are unchanged. With the names gone, discovery falls back to `USERPROFILE`, which is the test home.
- [ ] **Step 3: Run it both ways**, with `LOCALAPPDATA` set as in Step 1 and with no variable. Expected: 11 pass and 2 skipped each time on macOS and Linux (run, mine). Remove the `fakewin` folder.
- [ ] **Step 4: Commit.** `test(core): keep two Windows discovery tests off the machine's install folders`

Not proven: the two tests on a real Windows machine with OpenCode or Claude installed. That is a check for the owner's VM pass, not a gate (decision 1).

#### Task F1.6: The Logs row's rule for a reasoning-only chunk has a store test (F-TEST-19)

The two stores read such a chunk by two rules, on purpose (F-PRICE-5: the usage store passes `false` to `extractUsageFromBody`, `usage/store.ts` line 403, and the Logs store takes the default, `request-log-store.ts` lines 576 and 946, read, mine). `usage-store.test.mjs` pins the usage row. No test pins the Logs row. Measured with the test below: the Logs row's `model` is `reasoning-only-model` and its `reasoningTokens` is 2, and with `false` passed at line 576 they are `counted-model` and 0 (run, mine). The test pins today's rule. If the owner answers F-PRICE-5 with one rule for both stores, that change edits this test.

**Files:**
- Modify: `packages/core/test/integration/observability/request-log-store.test.mjs`: one new test, after `RequestLogStore persists stream experience metrics and derives authoritative TPS`

- [ ] **Step 1: The test.**

```js
test("a chunk that states only a reasoning count is read into the Logs row", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-request-log-reasoning-test-"));
  let store;
  try {
    store = new RequestLogStore(path.join(dir, "request-logs.sqlite"));
    await store.record({
      completedAt: new Date().toISOString(),
      durationMs: 1,
      method: "POST",
      path: "/v1/chat/completions",
      requestBody: Buffer.from(JSON.stringify({ messages: [], model: "asked-model", stream: true })),
      requestHeaders: { "content-type": "application/json" },
      requestId: "reasoning-only-chunk",
      responseBodyText: [
        `data: ${JSON.stringify({ model: "counted-model", usage: { completion_tokens: 5, prompt_tokens: 10 } })}`,
        `data: ${JSON.stringify({ model: "reasoning-only-model", usage: { completion_tokens_details: { reasoning_tokens: 2 } } })}`
      ].join("\n"),
      responseHeaders: { "content-type": "text/event-stream" },
      startedAt: new Date().toISOString(),
      statusCode: 200,
      url: "http://127.0.0.1:3456/v1/chat/completions"
    });
    const entry = (await store.list({ pageSize: 25 })).items[0];
    assert.equal(entry.model, "reasoning-only-model");
    assert.equal(entry.reasoningTokens, 2);
    assert.equal(entry.inputTokens, 10);
    assert.equal(entry.outputTokens, 5);
  } finally {
    await store?.close();
    rmSync(dir, { force: true, recursive: true });
  }
});
```

- [ ] **Step 2: Run it.** `node build/test.mjs core && node --test --test-name-pattern="reasoning count" .test-dist/core/test/integration/observability/request-log-store.test.js`. Expected: PASS (run, mine).
- [ ] **Step 3: Prove it.** In `request-log-store.ts`, `extractUsageFromBody(responseBodyText)` at line 576 becomes `extractUsageFromBody(responseBodyText, false)`. Expected: FAIL on `entry.model`, which is then `counted-model` (the value is my run, the failing assertion is not). Revert.
- [ ] **Step 4: Commit.** `test(core): pin the Logs row a reasoning-only chunk gives`

#### Task F1.7: A LiteLLM field that only starts like a tier is not a tier (F-TEST-25)

The pattern `^input_cost_per_token_above_(\d+)k_tokens$` in `pricing-service.ts` (line 491) keeps its `$`, and no fixture has a field that needs it (the research's read, and mine).

**Files:**
- Modify: `packages/core/test/unit/models/pricing-service.test.mjs`: the fixture of `LiteLLM's above-N fields become tiers, ascending`

- [ ] **Step 1:** In that test's `tiered-model`, after `input_cost_per_token_above_272k_tokens: 0.000003,` add `input_cost_per_token_above_200k_tokens_priority: 0.000009,`. No assertion changes: the tiers stay `[[200000, 2, 6], [272000, 3, 4]]`.
- [ ] **Step 2: Run the file.** Expected: 46 pass (run, mine).
- [ ] **Step 3: Prove it.** Remove the `$` from the pattern. Expected: that test fails (run, mine). Revert.
- [ ] **Step 4: Commit.** `test(core): give the LiteLLM tier test a field that only starts like a tier`

Not in this PR: F-TEST-24. Running the file prints seven `[usage] Could not load prices` lines (run, mine, the research's count). Five come around `a price source that failed is fetched again well before the 24h catalog TTL` and two from `each price source reports its last successful load and whether its latest load failed`: neither mocks `console.warn`. A `t.mock.method(console, "warn", () => undefined)` in each removes four of the seven (run, mine). The other three are printed by a load that runs after the first test's mock is restored, and I did not trace which. So the row needs that trace first, and its second half, the two copies of one union (`pricing-service.ts` line 6 and `contracts/app.ts` line 2454), is source. Both halves go to the pricing phase, which owns those files.

---

### PR F2: The CDP client gets a test, and the gateway bundle a tripwire, before undici 8.14.0

- [ ] **Depends on:** nothing. Branch `test/undici-callers` from `main`. Tests only. **It merges before 2026-12-07**, the Monday Renovate's `undici` PR arrives.
- [ ] **Files:** new `packages/core/test/unit/agents/cdp-client.test.mjs`, new `tests/architecture/gateway-bundle-fetch.test.mjs`.
- [ ] **The one change:** the two places an undici or gateway pin bump can break with no test fail a test.
- [ ] **Result you see:** Renovate's `undici` PR, and any PR that moves the gateway pin, runs both.
- [ ] **Unit:** the two single-file commands below, then the gate.
- [ ] **Live:** on Renovate's `undici` PR of 2026-12-07, `cdp-client.test` shows 4 passes on the Linux, Windows and Intel Mac jobs, read by hand. Already run here: with undici 8.14.0 copied into `packages/core/node_modules/undici`, `cdp-client.test` is 4 of 4, `gateway-fetch-preload.test` 8 of 8 and `system-proxy-fetch.test` 4 of 4 (run, mine, then restored to 8.13.1). The one thing no test here covers is a real Codex app's DevTools socket: one CDP connection by hand is on the Renovate checklist below.
- [ ] **Perf:** none: no hot path. The four tests take 0.37 s (run, mine).

#### Task F2.1: A test for `CdpClient`

`packages/core/src/agents/cdp-client.ts` imports `WebSocket` from undici and has no test (read, mine: its one caller is `agents/codex/media-preview-bridge.ts`, whose test does not connect). undici 8.14.0 changes `WebSocket` internals (nodejs/undici #5795 and #5798, the research's read). The Codex app is started without `--remote-allow-origins`, so its DevTools socket refuses a client that sends an `Origin` header (`codex-media-preview-bridge.test.mjs` line 55, read, mine). The test pins that too.

No WebSocket server is a direct dependency (`ws` is only under the gateway package, run, `npm ls ws`). The test serves its own: an `http` server's `upgrade` event and text frames under 126 bytes are all a CDP exchange needs.

**Files:**
- Create: `packages/core/test/unit/agents/cdp-client.test.mjs`

- [ ] **Step 1: The file.**

```js
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import { CdpClient } from "@llmr/core/agents/cdp-client.ts";

// A text-only WebSocket server: enough of RFC 6455 for one short JSON message each way.
async function cdpServer(t, onMessage) {
  const upgrades = [];
  const sockets = new Set();
  const server = createServer();
  server.on("upgrade", (request, socket) => {
    upgrades.push(request.headers);
    sockets.add(socket);
    const accept = createHash("sha1").update(`${request.headers["sec-websocket-key"]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64");
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    const send = (value) => {
      const payload = Buffer.from(JSON.stringify(value));
      assert.ok(payload.length < 126);
      socket.write(Buffer.concat([Buffer.from([0x81, payload.length]), payload]));
    };
    socket.on("error", () => {});
    socket.on("data", (frame) => {
      if ((frame[0] & 0x0f) !== 1) return;
      const length = frame[1] & 0x7f;
      assert.ok(length < 126);
      const mask = frame.subarray(2, 6);
      const text = Buffer.from(frame.subarray(6, 6 + length).map((byte, index) => byte ^ mask[index % 4])).toString("utf8");
      onMessage(JSON.parse(text), { destroy: () => socket.destroy(), send });
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    for (const socket of sockets) socket.destroy();
    server.close();
  });
  return { upgrades, url: `ws://127.0.0.1:${server.address().port}/devtools/page/1` };
}

test("a CDP command gets its result, a failed command its message, and an event reaches its handler", { timeout: 10_000 }, async (t) => {
  const { upgrades, url } = await cdpServer(t, (message, peer) => {
    if (message.method === "Runtime.enable") {
      peer.send({ method: "Runtime.bindingCalled", params: { name: "llmr" } });
      peer.send({ id: message.id, result: { ok: true } });
    } else {
      peer.send({ error: { code: -32601, message: "no such method" }, id: message.id });
    }
  });
  const client = await CdpClient.connect(url, { label: "Test" });
  t.after(() => client.close());
  const events = [];
  client.on("Runtime.bindingCalled", (params) => events.push(params));
  assert.deepEqual(await client.send("Runtime.enable", { a: 1 }), { ok: true });
  assert.deepEqual(events, [{ name: "llmr" }]);
  await assert.rejects(client.send("Nope.nope"), /no such method/);
  assert.equal(upgrades.length, 1);
  assert.equal(upgrades[0].origin, undefined, "Chromium refuses a DevTools client that sends an Origin");
});

test("a CDP socket the app drops rejects the pending command and settles waitForClose", { timeout: 10_000 }, async (t) => {
  const { url } = await cdpServer(t, (_message, peer) => peer.destroy());
  const client = await CdpClient.connect(url, { label: "Test" });
  await assert.rejects(client.send("Page.enable"), /Test CDP WebSocket (closed|failed)\./);
  await client.waitForClose();
  await assert.rejects(client.send("Page.enable"), /Test CDP WebSocket is not open\./);
});

test("a CDP connect to a port nothing listens on fails with the app's label", async () => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  await assert.rejects(CdpClient.connect(`ws://127.0.0.1:${port}/`, { label: "Test" }), /Failed to connect to Test CDP WebSocket\./);
});

test("a CDP connect the app never answers times out", async (t) => {
  const sockets = new Set();
  const server = createServer();
  server.on("upgrade", (_request, socket) => { sockets.add(socket); socket.on("error", () => {}); });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => { for (const socket of sockets) socket.destroy(); server.close(); });
  await assert.rejects(CdpClient.connect(`ws://127.0.0.1:${server.address().port}/`, { connectTimeoutMs: 50, label: "Test" }), /Timed out connecting to Test CDP WebSocket\./);
});
```

- [ ] **Step 2: Run it.** `node build/test.mjs core && node --test .test-dist/core/test/unit/agents/cdp-client.test.js`. Expected: 4 pass (run, mine).
- [ ] **Step 3: Prove it.** One at a time, in `cdp-client.ts`, each reverted. Delete the `error` listener inside `connect`: the nothing-listens test fails after 5 s, on the connect timeout's text. Replace `if (!message.method) return;` with `return;`: the first test fails on `events`. Make `webSocketDataToString` return `""` for a string: the first test is cancelled at its 10 s timeout, since its command never settles. All three are my runs. One mutant survives and is left: with the `close` listener of the constructor deleted, the `error` listener still settles the dropped socket.
- [ ] **Step 4: Commit.** `test(core): cover the CDP client's connect, command, event and close paths`

#### Task F2.2: A gateway pin bump that adds a `Request` or `FormData` fails a test (F-GATEWAY-24)

Since PR 195 the gateway child's own `fetch` is the bundled undici's. A global `Request` passed to it throws, and a global `FormData` body is sent as the text `[object FormData]` (the audit's run, remediation Task 12). The bundle at `v1.0.22-llmr.4` has 8 `fetch(` sites, 0 `new Request(` and 0 `FormData` (run, mine, over `node_modules/@the-next-ai/ai-gateway/dist/index.js`). The register's remedy is "check each gateway fork release". This makes the check a test, so the pin bump's own PR runs it.

**Files:**
- Create: `tests/architecture/gateway-bundle-fetch.test.mjs`

- [ ] **Step 1: The file.**

```js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("the pinned gateway bundle hands the patched fetch no Request and no FormData", () => {
  const bundle = readFileSync("node_modules/@the-next-ai/ai-gateway/dist/index.js", "utf8");
  assert.equal(bundle.includes("new Request("), false, "the fetch preload's fetch cannot parse a global Request");
  assert.equal(bundle.includes("FormData"), false, "the fetch preload's fetch sends a global FormData as text");
  assert.equal(bundle.match(/(?<![\w.$])fetch\(/g)?.length, 8, "the count of fetch call sites changed: read each new one for a Request or FormData argument, then update this number");
});
```

- [ ] **Step 2: Run it.** `node build/test.mjs architecture && node --test .test-dist/architecture/test/gateway-bundle-fetch.test.js`. Expected: PASS (run, mine).
- [ ] **Step 3: Prove it.** Change `8` to `7`. Expected: FAIL with the message above and `8 !== 7` (the audit's run). Revert.
- [ ] **Step 4: Commit.** `test(architecture): fail a gateway pin bump that changes what the bundle passes to fetch`

The limit stays a limit: the test reads text. It does not see a `Request` built under another name. It catches the plain case and makes the person who moves the pin look.

---

### PR F3: One script counts first-attempt results per job

- [ ] **Depends on:** nothing. Branch `ci/first-attempt-rates` from `main`.
- [ ] **Files:** new `scripts/ci-first-attempts.mjs`, new `tests/architecture/ci-first-attempts.test.mjs`.
- [ ] **The one change:** the count this plan's Windows gate rests on comes from a committed script with a test. It has been made by hand three times (the remediation plan's 377 attempts, `decide-rows.md`'s 60 runs, `test-failures.md`'s five).
- [ ] **Result you see:** one command prints, per job of the Tests workflow, how many first attempts failed of how many finished, the clean runs since the last failure, and the ids of the failed runs. With a candidate and a baseline it prints PASS or FAIL and exits 0 or 1.
- [ ] **Unit:** `node build/test.mjs architecture && node --test .test-dist/architecture/test/ci-first-attempts.test.js`, 2 pass (run, mine). `npx biome lint scripts/ci-first-attempts.mjs tests/architecture/ci-first-attempts.test.mjs` reports nothing (run, mine).
- [ ] **Live:** `node scripts/ci-first-attempts.mjs --repo=jrmatherly/llm-router --since=2026-11-26T03:00:00Z`. Pass: it prints 155 Tests runs or more, each job's counts are at least those below, and the three lists of failed runs start with the 13 ids below. The lines are my run of the prototype on the afternoon of 2026-11-28. They agree with the remediation plan's hand count of the same window on failures (Windows 6, Linux 4), and show one Intel Mac failure more, PR 194's first head.

```text
🎭 End to end: failed 0 of 151, clean streak 151
🐳 Docker smoke: failed 0 of 155, clean streak 155
🧪 Unit (Intel Mac): failed 3 of 152, clean streak 8, failed runs 45905282451 46088543904 46160010450
🧪 Unit (Windows): failed 6 of 154, clean streak 19, failed runs 45914541345 45931512907 46027310859 46053777300 46083424211 46122978245
🧪 Unit and architecture: failed 4 of 155, clean streak 85, failed runs 45954465260 45956307224 46019496821 46035358785
```

- [ ] **Perf:** the script's wall time. Probe: `time` on the Live command. Baseline: 2 min 24 s for 155 runs, one `gh api` call per run (run, mine). Fails above 10 minutes for 155 runs. It is a hand tool, so no parallel fetch is built.

Every one of those 13 failures has a name now (run, mine, each failed job's log through `gh run view --log-failed --attempt 1`). Windows: F-TEST-41, the two raw trace waits of F-TEST-13 and F-TEST-38 (`45931512907`), F-TEST-42, F-TEST-43, F-TEST-34 and F-TEST-38. Linux: the 1,500 ms bound four times, which PR 179 removed. Intel Mac: F-TEST-44, and F-TEST-35 twice. So the only causes still on `main` are the three remediation Tasks 18, 19 and 20 fix.

#### Task F3.1: `scripts/ci-first-attempts.mjs`

**The data shape.** A run is `{ createdAt: string, id: number, jobs: { conclusion: string | null, name: string }[] }`, the jobs being those of attempt 1. A job's rate is `{ cleanStreak: number, failed: number, failedRuns: number[], finished: number }`. Only `success` and `failure` are finished: a cancelled or skipped job counts for nothing.

**Files:**
- Create: `scripts/ci-first-attempts.mjs`
- Create: `tests/architecture/ci-first-attempts.test.mjs`

**Interfaces:**
- Produces: `firstAttemptRates(runs): Map<string, Rate>`, runs taken in `createdAt` order whatever order they arrive in. `gateVerdict(rates, { baseline, candidate, minRuns }): { pass: boolean, reason: string }`. The gate passes when the candidate has at least `minRuns` finished first attempts and `candidate.failed * baseline.finished <= baseline.failed * candidate.finished`, which is "a rate at or under the baseline's" with no division.
- CLI: `node scripts/ci-first-attempts.mjs --repo=<owner/name> --since=<ISO time> [--event=pull_request|push] [--candidate=<job name> --baseline=<job name> --min-runs=<n>]`.

- [ ] **Step 1: The failing test.**

```js
import assert from "node:assert/strict";
import test from "node:test";
import { firstAttemptRates, gateVerdict } from "../../scripts/ci-first-attempts.mjs";

const run = (id, createdAt, jobs) => ({ createdAt, id, jobs: Object.entries(jobs).map(([name, conclusion]) => ({ conclusion, name })) });
const runs = [
  run(3, "2026-12-03T00:00:00Z", { linux: "success", windows: "success" }),
  run(1, "2026-12-01T00:00:00Z", { linux: "success", windows: "failure" }),
  run(2, "2026-12-02T00:00:00Z", { linux: "failure", windows: "cancelled" }),
  run(4, "2026-12-04T00:00:00Z", { linux: "success", windows: "success" })
];

test("first-attempt rates count finished jobs only, name the failed runs and count the clean runs since the last failure", () => {
  const rates = firstAttemptRates(runs);
  assert.deepEqual(rates.get("windows"), { cleanStreak: 2, failed: 1, failedRuns: [1], finished: 3 });
  assert.deepEqual(rates.get("linux"), { cleanStreak: 2, failed: 1, failedRuns: [2], finished: 4 });
});

test("the gate passes only with enough finished runs and a rate at or under the baseline's", () => {
  const rates = firstAttemptRates(runs);
  const gate = (minRuns) => gateVerdict(rates, { baseline: "linux", candidate: "windows", minRuns });
  assert.equal(gate(4).pass, false, "3 finished runs are fewer than 4");
  assert.equal(gate(3).pass, false, "1 of 3 is a higher rate than 1 of 4");
  assert.equal(gateVerdict(rates, { baseline: "windows", candidate: "linux", minRuns: 4 }).pass, true, "1 of 4 is under 1 of 3");
  assert.equal(gateVerdict(rates, { baseline: "linux", candidate: "missing", minRuns: 1 }).pass, false);
  const clean = firstAttemptRates([run(1, "2026-12-01T00:00:00Z", { linux: "success", windows: "success" })]);
  assert.equal(gateVerdict(clean, { baseline: "linux", candidate: "windows", minRuns: 1 }).pass, true, "none failed on either side");
});
```

- [ ] **Step 2: Run it.** Expected: FAIL, the script does not exist.
- [ ] **Step 3: The two functions**, as the Interfaces block gives them, exported from the script.
- [ ] **Step 4: The CLI**, in the same file, run only when the file is the entry (`path.basename(process.argv[1]) === "ci-first-attempts.mjs"`, as `scripts/claude-apps-gateway-dev.mjs` does). Two reads, both through `execFileSync("gh", ["api", ...])` with `maxBuffer` 64 MiB: the runs from `--paginate --slurp repos/<repo>/actions/workflows/test.yml/runs?per_page=100&created=<url-encoded ">=" + since>` plus `&event=<event>` when given, flattened over each page's `workflow_runs`; and for each run its jobs from `repos/<repo>/actions/runs/<id>/attempts/1/jobs?per_page=100`. Print one line with the count of runs, then one line per job sorted by name in the form the Live box shows, then `PASS: <reason>` or `FAIL: <reason>` and `process.exitCode` 0 or 1 when `--candidate` is given. A missing `--repo` or `--since` throws a usage line. It makes no write call.
- [ ] **Step 5: Run the test**, then the Live command. Expected: 2 pass, and output that meets the Live box.
- [ ] **Step 6: Commit.** `ci: count first-attempt results of the Tests workflow per job`

---

### PR F4: The Docker smoke test starts the gateway behind a proxy (F-TEST-39)

- [ ] **Depends on:** nothing. Branch `test/docker-proxy-start` from `main`.
- [ ] **Files:** `tests/system/docker-smoke.mjs`.
- [ ] **The one change:** after its OpenRouter step, the smoke test saves a custom upstream proxy and asserts the gateway child runs with it.
- [ ] **Result you see:** an image whose fetch preload module does not load fails the `🐳 Docker smoke` job, and the Docker Release workflow, which runs the same script before any push.
- [ ] **Unit:** none runs locally without Docker. `npx biome lint tests/system/docker-smoke.mjs` reports nothing.
- [ ] **Live:** `npm run test:system` on a machine with Docker, or the PR's `🐳 Docker smoke` job. Pass: `Docker smoke test passed for llm-router:local on http://127.0.0.1:<port>`. Then the two mutant runs of Step 3, which must fail. **I could not run Docker, so nothing in this PR has been run in a container.**
- [ ] **Perf:** the "Smoke-test the image" step. Probe: its duration in the jobs API. Baseline: 6 to 7 s on the last six runs of `main`, in a job of 41 to 46 s (run, mine). Fails above 20 s. The step adds one save, which restarts the child, one start call and a one second wait.

**What the research proposed, checked against PR 195.** `test-failures.md` proposes: save a custom proxy at `127.0.0.1:9`, call `startGateway`, assert the gateway is still running after 1 s and `/health` answers 200, and assert the container log has no `llmr fetch preload:` line. The code agrees with the mechanism and changes three details.

- With a proxy set, a preload whose module fails to load throws, and the child exits before its entry runs (`gatewayFetchPreloadScript`, the `if (up) throw error;` line, read, mine). So a running child behind a proxy proves the module loaded. Run, mine, outside Docker: a wire-test prototype that starts the real gateway child with `proxy.upstream` set to a custom proxy at `127.0.0.1:9` reaches `running` and answers `/health` with 200 a second later, with nothing listening on port 9. With a module that throws planted at the path the supervisor resolves first, the same start fails with `Core gateway exited with 1 before accepting runtime config`, and a start with no proxy still runs and prints `[gateway] llmr fetch preload: mutant: module does not load; using the built-in fetch`. (That prototype's child ran on Node 26.13.1.)
- **The save already restarts the gateway.** `proxy` is part of `runtimeGatewayConfigSignature`, so `saveConfig` calls `gatewayService.start` itself (`web/management-server.ts`, `saveConfig`, read, mine). A child that dies makes the save fail. The `startGateway` call after it finds a running gateway and only updates its config (`ensureStarted`, read, mine). So the save's own answer is the first assertion, and nothing else proves the child was started with the proxy: the step reads the child's environment.
- **The log line cannot appear in the proxy step.** With a proxy the preload throws and does not print. The line is printed only with no proxy, where the child goes on with Node's own `fetch`: the two starts earlier in the script. The child's stderr does reach the container log, as `[gateway] ...` through `console.warn` (`gateway-service.ts` line 339, read, mine, and seen in the prototype). So the log assertion is kept, for those earlier starts, and it is the one that catches a module that fails to load when no proxy is set, which silently turns the HTTP/1.1 pin off.
- **The research's example mutant does not work.** Removing `undici-proxy-agent.js` from the image fails the script's existing line 138 before the new step, and the supervisor would fall back to `node_modules/undici` anyway (`resolveUndiciProxyAgentModule`, read, mine). The mutant that matters is a module that is present and does not load.

#### Task F4.1: The proxy step

**Files:**
- Modify: `tests/system/docker-smoke.mjs`: a block between the `runtimeId` assertions (line 197) and `const configStorage`

- [ ] **Step 1: The block.**

```js
  const beforeProxy = await (await rpc(baseUrl, "getConfig", token)).json();
  const savedProxy = await (await rpc(baseUrl, "saveConfig", token, [{
    ...beforeProxy.value,
    proxy: { ...beforeProxy.value.proxy, upstream: { custom: { password: "", port: 9, server: "127.0.0.1", username: "" }, mode: "custom" } }
  }, { applyProfile: false }])).json();
  assert.equal(savedProxy.ok, true, `the gateway must restart behind a proxy: ${JSON.stringify(savedProxy)}`);
  const proxiedGateway = await (await rpc(baseUrl, "startGateway", token)).json();
  assert.equal(proxiedGateway.value?.state, "running", JSON.stringify(proxiedGateway));
  await new Promise((resolve) => setTimeout(resolve, 1000));
  const proxiedStatus = await (await rpc(baseUrl, "getGatewayStatus", token)).json();
  assert.equal(proxiedStatus.value?.state, "running", JSON.stringify(proxiedStatus));
  assert.equal((await fetch(`${baseUrl}/health`)).status, 200);
  const processEnv = dockerExec(containerId, ["sh", "-c", "cat /proc/[0-9]*/environ 2>/dev/null | tr '\\0' '\\n'"]).split("\n");
  assert.ok(processEnv.includes("CCR_UPSTREAM_PROXY_URL=http://127.0.0.1:9"), "the running gateway child must hold the proxy");
  assert.ok(processEnv.some((line) => /^LLMR_UNDICI_MODULE=\/app\/packages\/core\/dist\/.*undici-proxy-agent\.js$/.test(line)), "the child's fetch preload must load the image's own module");
  assert.doesNotMatch(run("docker", ["logs", containerId]), /llmr fetch preload:|The fetch preload is off/, "a child must not have fallen back to Node's own fetch");
```

  The config is read again because the script's last save was a masked round trip, and a save from the masked config keeps the stored provider key (the script's own lines 163 to 169 prove it). `CCR_UPSTREAM_PROXY_URL` is the value of `gatewayUpstreamProxyUrlEnv` (`gateway/internal/shared.ts` line 320), and `http://127.0.0.1:9` is what `upstreamProxyUrl` builds for that server with no user (`proxy/system-proxy.ts` line 303, read, mine). Every process in the container runs as uid 10001, the user `docker exec` uses, so `/proc/<pid>/environ` should be readable. That is inferred and not run.
- [ ] **Step 2: Run it.** `npm run test:system`, on a machine with Docker. Expected: the last line is `Docker smoke test passed for llm-router:local on http://127.0.0.1:<port>`. If the two `processEnv` assertions fail on a passing gateway, print `processEnv.length`: zero means the container refuses the read, and then those two assertions are replaced by one that needs no `/proc`, which this plan does not design. Report it and stop.
- [ ] **Step 3: Prove it, twice.** Build a mutant image whose module is present and throws:

```sh
printf 'FROM llm-router:local\nUSER root\nRUN for f in $(find /app/packages/core/dist -name undici-proxy-agent.js); do echo "throw new Error(\\"mutant\\")" > "$f"; done\nUSER llmr\n' | docker build -t llm-router:mutant -
LLMR_DOCKER_TEST_SKIP_BUILD=1 LLMR_DOCKER_TEST_IMAGE=llm-router:mutant npm run test:system
```

  Expected: FAIL on `the gateway must restart behind a proxy`, with the child's stderr in the message. Then comment out every line of the block above its last one, and run the same command. Expected: FAIL on `a child must not have fallen back to Node's own fetch`. On `main` the mutant image passes the whole script, which is F-TEST-39. Run that too, with `git stash`, to see it pass. Then `docker rmi llm-router:mutant`.
- [ ] **Step 4: Commit.** `test(docker): start the gateway behind a proxy in the smoke test`

Not in this task: a request through the proxy. The research's stronger form, a CONNECT logger in the container and one chat request, needs a client key and a provider call, and F-TEST-39 does not need it: the row is about the module resolving in the image.

---

### PR F5: A compose image's major waits on the dashboard

- [ ] **Depends on:** remediation Task 23 merged, since both edit `renovate.json` and the Renovate test. Branch `chore/renovate-compose-majors` from `main` after it.
- [ ] **Files:** `renovate.json`, `tests/architecture/workflow-permissions.test.mjs`.
- [ ] **The one change:** a major update of a compose harness image needs its box ticked on issue 188, as an npm major does.
- [ ] **Result you see:** after Renovate's next run, a Dex v3, when one exists, is listed under "Pending Approval" on issue 188 and opens no PR.
- [ ] **Unit:** `node build/test.mjs architecture && node --test .test-dist/architecture/test/workflow-permissions.test.js`, then `npm run test:architecture`.
- [ ] **Live:** issue 188 after the next Renovate run shows no config error. No Dex major exists today, so the rule's effect cannot be seen yet: say so in the PR.
- [ ] **Perf:** none: a config file.

**What a Docker image major does today** (read, mine, `renovate.json`). The Dockerfile's base image: nothing, ever. The rule for the `dockerfile` manager turns off `major`, `minor` and `patch`, so only a rebuilt digest of `node:24-bookworm-slim` moves. Postgres in the compose harness: nothing above 16, by `allowedVersions: "<17"`. Dex in the compose harness: a v3 would arrive as an ordinary PR in the "compose harness images" group, with no approval step and no 7-day wait (the Dex rule sets `minimumReleaseAge` to `null`), and every check on it would be green, because no CI job starts the harness. That is the gap. It is narrow: one image, used by a script a person runs by hand. One rule closes it.

Workflow actions are the other manager with no approval rule: an action's major arrives inside the "GitHub Actions" group PR. Every job that uses the action runs on that PR, so it is tested where a compose image is not. No rule is planned for it.

#### Task F5.1: The rule

- [ ] **Step 1: The failing assertion**, at the end of `Renovate covers the lockfiles, the workflows and the images, and Dependabot opens no version update`:

```js
  assert.ok(renovate.packageRules.some((rule) => rule.matchManagers?.includes("docker-compose") && rule.matchUpdateTypes?.includes("major") && rule.dependencyDashboardApproval === true), "no CI job starts the compose harness, so a major of one of its images waits on the dashboard");
```

- [ ] **Step 2: Run it.** Expected: FAIL on that message.
- [ ] **Step 3: The rule**, as the last entry of `packageRules`, after the Dex rule:

```json
    {
      "description": "No CI job starts the harness, so a major of one of its images would arrive green. It waits on the dashboard, issue 188, until its box is ticked, and is merged after a harness run.",
      "matchManagers": ["docker-compose"],
      "matchUpdateTypes": ["major"],
      "dependencyDashboardApproval": true
    }
```

- [ ] **Step 4: Run** `npm run test:architecture` and `node -e 'JSON.parse(require("fs").readFileSync("renovate.json","utf8"))'`. Expected: PASS, and no output. `renovate-config-validator --strict` is not run by any script here: the audit of Task 23 ran it by hand through `npx`, and the builder does the same from a temp folder on the edited file.
- [ ] **Step 5: Commit.** `chore(renovate): hold a compose image's major on the dashboard`

Built by the audit on Task 23's `renovate.json`, taken from `audit-batch-2.patch`: Task 23 adds its `undici` rule in the middle of `packageRules`, so the Dex rule is still the last and this rule goes after it. The new assertion failed before the rule and passed after, `workflow-permissions.test.js` 22 of 22 with Task 22's workflow in place, and `renovate.json` parses (its run). `renovate-config-validator` was not run: it is not installed here and `npx` would download it.

---

### PR F6: The docs site moves from `lucide-astro` to `@lucide/astro`

- [ ] **Depends on:** nothing. Branch `chore/docs-lucide-astro` from `main`. It is a dependency change, so it goes through a PR, not straight to `main`.
- [ ] **Files:** `docs/package.json`, `docs/package-lock.json`, `docs/src/components/DocPage.astro`, `docs/src/layouts/DocsLayout.astro`.
- [ ] **The one change:** the docs site's icons come from the package that is maintained, and the GitHub mark, which that package no longer has, is an inline SVG with the same paths.
- [ ] **Result you see:** every docs page looks as it does today. Renovate's docs group now moves the icon package.
- [ ] **Unit:** `cd docs && npm ci && npm run build`. Expected: `71 page(s) built` and `Complete!`. Then the icon count of Step 4.
- [ ] **Live (the repo's rule: a docs change gets a browser look):** `cd docs && npm run preview`, then with the chrome-devtools MCP open `/llm-router/en/` and one guide page at 1366 by 768 and at 390 by 844 (`emulate`, not `resize_page`). Pass: the header shows the GitHub mark beside the star count, the search icon, and the sun or moon; the theme toggle swaps sun and moon; on a guide page the copy button, the "On this page" list icon, the edit pencil, the download icon and the previous and next arrows are drawn; the console has no error. Close each page at the end. Also read the PR's `📚 Build` job.
- [ ] **Perf:** none: no hot path. The docs build took 25 s before and after (run, mine).

`lucide-astro` is deprecated on npm: `npm view lucide-astro deprecated` prints ``Deprecated: Use `@lucide/astro` `` (run, mine). Renovate has no replacement rule for it, so no PR will come (the research's read). Checked on `@lucide/astro` 1.77.0, published 2026-11-20 and so past the 7-day wait: eleven of the twelve names the two files import are exported from its root, and `Github` is not (run, mine, `src/icons/index.ts` of the packed tarball). Its peer range is `astro ^4 || ^5 || ^6 || ^7`, and the docs pin astro 7.4.7. Prototyped in the scratch worktree with the change below: the build passes with 71 pages, and all twelve icons, the inline one among them, come out with the same paths and the same counts per page set as before (run, mine, by comparing every `<svg class="lucide ...">` in the two `dist` folders). The one difference in markup is a second class on the pencil, `lucide-pen-line lucide-edit-3`. That build resolved 1.81.0, which this machine's npm settings chose. The builder pins 1.77.0 as below.

#### Task F6.1: The move

- [ ] **Step 1: The package.** `cd docs && npm uninstall lucide-astro && npm install --save-dev --save-prefix='^' @lucide/astro@1.77.0`. Expected: `docs/package.json` has `"@lucide/astro": "^1.77.0"` under `devDependencies` and no `lucide-astro`, and `docs/package-lock.json` names `node_modules/@lucide/astro` at 1.77.0. If npm writes another version, set the range by hand and run `npm install` again.
- [ ] **Step 2: The imports.** In `DocPage.astro` and `DocsLayout.astro`, `from "lucide-astro"` becomes `from "@lucide/astro"`. In `DocsLayout.astro`, remove `Github,` from the import list.
- [ ] **Step 3: The mark.** In `DocsLayout.astro`, `<Github size={18} aria-hidden="true" />` becomes the SVG the old component rendered (read, mine, from `lucide-astro` 0.556.0's `Github.astro` and its layout):

```astro
<svg class="lucide lucide-github" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
  <path d="M9 18c-4.51 2-5-2-7-2" />
</svg>
```

  `global.css` styles it through `.icon-button svg` (line 643), which names no component.
- [ ] **Step 4: Build and count.** Build `main` first and keep its `dist` aside, then build the branch. `grep -rho 'class="lucide[^"]*"' dist | sort | uniq -c` on each. Expected, both times, apart from the pencil's second class: `list` 141, `search` 94, `copy` 94, `chevron-down` 94, `sun` 47, `pen-line` 47, `moon` 47, `github` 47, `download` 47, `check` 47, `arrow-right` 37, `arrow-left` 37 (run, mine).
- [ ] **Step 5: The browser look** of the Live box, and `rtk bypass npm run lint` from the repo root.
- [ ] **Step 6: Commit.** `chore(docs): move the icons to @lucide/astro and inline the GitHub mark`

---

### PR F7: A suite that runs under Node starts without the Electron package (F-TEST-9)

- [ ] **Depends on:** nothing. Branch `build/lazy-electron-import` from `main`.
- [ ] **Files:** `build/run-tests.mjs`, `tests/architecture/test-network-guard.test.mjs`.
- [ ] **The one change:** `run-tests.mjs` loads `electron` only for the suite that runs under it.
- [ ] **Result you see:** on an install with no Electron binary, `npm run test:core` runs. Today line 1, `import electron from "electron"`, runs the package's downloader for every suite (read, mine: `node_modules/electron/index.js` calls `install.js` when its binary is missing), and the run ends in a `fetch failed` that names the wrong cause (PR 158's run).
- [ ] **Unit:** the new test, then `npm run test:architecture`, none failed. With this change and its test built, the suite was 221 tests and 221 passed (run, mine).
- [ ] **Live:** the PR's `🧪 Unit and architecture` job, read by hand. Pass: the line `Running electron tests with electron...` is followed by that suite's totals with none failed. The audit ran `npm run test:electron` with this change: the runner starts the Electron binary with `ELECTRON_RUN_AS_NODE=1`, which runs it as Node and opens no window, and its tests stub `BrowserWindow` (read). Result: `Running electron tests with electron...`, 46 of 46 (its run). The audit also met F-TEST-9 itself: in a scratch `npm ci` with no Electron binary every suite stopped at line 1 with `Electron failed to install correctly`.
- [ ] **Perf:** none: one dynamic import, once per run of the Electron suite.

#### Task F7.1: The import

- [ ] **Step 1: The failing test**, in `tests/architecture/test-network-guard.test.mjs` after `the runner prints each suite's refusals with the file that made them, and fails`. It copies the runner into a folder with no `node_modules` at all:

```js
test("a suite that runs under Node starts on an install with no electron package", () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-runner-no-electron-"));
  try {
    mkdirSync(path.join(root, "build"));
    for (const name of ["run-tests.mjs", "test-home-env.mjs", "test-network-guard.mjs"]) {
      copyFileSync(path.join(projectRoot, "build", name), path.join(root, "build", name));
    }
    mkdirSync(path.join(root, ".test-dist", "cli", "test"), { recursive: true });
    writeFileSync(path.join(root, ".test-dist", "cli", "test", "pass.test.js"), 'require("node:test")("pass", () => {});\n');
    const env = { ...process.env };
    for (const name of ["LLMR_TEST_HOME", "LLMR_TEST_NETWORK_LOG", "LLMR_TEST_FILE", "NODE_OPTIONS", "NODE_TEST_CONTEXT"]) {
      delete env[name];
    }
    const result = spawnSync(process.execPath, [path.join(root, "build", "run-tests.mjs"), "cli"], { cwd: root, encoding: "utf8", env });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Running cli tests with node/);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});
```

- [ ] **Step 2: Run it.** `node build/test.mjs architecture && node --test --test-name-pattern="no electron package" .test-dist/architecture/test/test-network-guard.test.js`. Expected: FAIL on `result.status` (run, mine).
- [ ] **Step 3: The change.** In `build/run-tests.mjs`, delete line 1, and in `runProject` the line `const executable = runtime === "electron" ? electron : process.execPath;` becomes `const executable = runtime === "electron" ? (await import("electron")).default : process.execPath;`.
- [ ] **Step 4: Run** the file, then `npm run test:architecture`. Expected: PASS (run, mine: the file 12 passed and 1 skipped, the suite 221 of 221).
- [ ] **Step 5: Commit.** `build(test): load electron only for the suite that runs under it`

---

### The owner's settings

The Windows bar (F-TEST-3), SHA pinning and squash-only merges (F-TEST-5) are asked once, as GATEs G-4 and G-5 in Phase G, with the measurement, the script of PR F3 and the commands that were here. Renovate's schedule is asked here, and is GATE F-1 in Phase G's table.

#### GATE F-1: Renovate's schedule

`schedule` is `before 7am on monday` and `minimumReleaseAge` is `7 days` (read, mine). A version published just after a Monday's cutoff is too young that Monday and is offered the next one, so an ordinary update waits between 7 and 14 days. On 2026-11-30 that holds undici 8.14.0, Biome 2.6.9, the Docker digest and `@types/node` until 2026-12-07 (the research's dates).

| Option | Wait for an ordinary update | What it costs |
|---|---|---|
| Keep both (recommended) | 7 to 14 days | Nothing. One PR day a week, with the checklist below |
| Run every weekday, keep 7 days | 7 to 8 days | PRs arrive through the week, each needing its jobs read by hand and some a browser look. The grouped PRs still group |
| Keep Monday, wait 3 days | 3 to 10 days | Less time for a bad release to be pulled before it is offered |

After remediation Task 23, a security fix waits for neither: Renovate ignores the schedule and the age for one (that task's read of Renovate's reference). So the 14 days only ever delay updates nothing is waiting for. An update that is wanted sooner can be asked for from issue 188, where Renovate lists what it is holding. I did not check that a ticked box there overrides the release age: Renovate's reference settles it.

---

### A Renovate PR day

A procedure, not a PR. It is run each Monday Renovate opens PRs, starting 2026-11-30. The versions and dates are the research's (`gateway-and-renovate.md`, from `npm view ... time`, GitHub releases and Docker Hub). The "where it is used" facts are mine, read or run at `7bdb261c`.

**For every PR.**
- [ ] Read issue 188 first: no config error, nothing under "Pending Approval" that was not expected.
- [ ] Read every job by hand, Windows and the Intel Mac included, before calling it green (Global Constraints). A red first attempt is read before it is rerun, and it counts in GATE G-4's window.
- [ ] If the PR moves `esbuild`, run `npm install-scripts approve esbuild` on its branch (the rule's own description in `renovate.json`). No check fails without it.
- [ ] Merge with `gh pr merge <n> --squash --match-head-commit <full sha>`, on the owner's word for that PR.
- [ ] A browser look of the app's UI needs a built renderer. `npm run build:assets` is not run on a branch, so build the PR's head as a Docker image in a worktree (`docker build -t llm-router:pr .`, which builds inside the image) and open its web UI.

**2026-11-30.**

| Update | The check that proves it |
|---|---|
| Electron 45.3.3 to 45.4.1, its own PR | The `🎭 End to end` job, read by hand: it starts the real gateway child under Electron with the fetch preload. Same Node 24.22.3 and the same V8 (the research's read of Electron's release data), and the gateway IPC is JSON, so no serialization change (`supervisor.ts`, the `stdio` comment, read, mine). The Release workflow's builds are not run by a PR |
| `@playwright/test` 1.64.1 to 1.65.1 | `npm run typecheck`, which checks `tests/e2e`: `electron-cdp.spec.ts` line 35 calls `test.skip(` with a condition and a description (read, mine). Then the `🎭 End to end` job |
| tailwindcss and `@tailwindcss/cli` 4.3.3 to 4.3.5, tailwind-merge 3.7.0 to 3.7.1 | The `🎭 End to end` job, which builds the assets. A look at the Overview and one settings page in the Docker build of the PR's head: no unstyled block |
| recharts 3.10.1 to 3.11.0 | **A browser look, since no test renders a chart.** recharts is imported in one file, `packages/ui/src/pages/home/shared/external.tsx`, and drawn by `components/dashboard.tsx` (run, mine, `grep`). In the Docker build of the PR's head, with at least a day of usage, open the Overview. Pass: the usage chart draws its bars and line, a hover shows a tooltip with that day's values, the pie draws, and the console has no error |
| lucide-react 1.61.0 to 1.77.0 or 1.78.0 | `npm run typecheck`: a renamed icon is a missing export, which fails there. The research found all 61 imported names still exported |
| The docs group: astro 7.4.7 to 7.4.13, `@astrojs/sitemap`, `@tailwindcss/vite`, tailwindcss, tailwind-merge | The `📚 Build` job, and the browser look of PR F6's Live box on `npm run preview` of the PR's head. If PR F6 has merged, `@lucide/astro` moves in this group from then on |
| `ghcr.io/dexidp/dex` v2.44.0 to v2.46.1 | **The hand run, since no CI job starts the harness.** 2.46.0 refuses unknown config fields (the research's read). The config the script renders has `issuer`, `storage`, `web`, `oauth2`, `connectors` and `staticClients` only (run, mine, the first command below). Dex alone, with no `claude` and no LLM Router: |

```sh
node -e 'import("./scripts/claude-apps-gateway-dev.mjs").then((m) => process.stdout.write(m.renderDexConfig({ dexPort: 15556, gatewayPort: 18080 })))' > "$TMPDIR/dex.yaml"
docker run -d --rm --name dex-check -p 127.0.0.1:15556:5556 -v "$TMPDIR/dex.yaml:/etc/dex/config.yaml:ro" ghcr.io/dexidp/dex:v2.46.1 dex serve /etc/dex/config.yaml
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:15556/.well-known/openid-configuration
docker logs dex-check; docker rm -f dex-check
```

  Pass: `200`, and no line in the log that names an unknown field. The compose file gives Dex no healthcheck, so `docker compose up --wait` does not show a Dex that exits on its config (read, mine). The full harness, `node scripts/claude-apps-gateway-dev.mjs --load-test`, needs Claude Code and is the owner's run. The Docker commands are not run by me.

**2026-12-07.**

| Update | The check that proves it |
|---|---|
| undici 8.13.1 to 8.14.0, its own PR after remediation Task 23 | PR F2 is merged first. On the PR: `cdp-client.test` 4 pass, `gateway-fetch-preload.test` 8 pass and `system-proxy-fetch.test` 4 pass on all three platforms, as they do with 8.14.0 copied in here (run, mine). The Node 26 job of Task 22, if merged, runs the HTTP/1.1 wire test on Node 26. The `🎭 End to end` job. Then one CDP connection by hand, the owner's: start the Codex app from a Codex profile with inline media on and see one generated image appear in the app. undici issues 6143, 6106, 6149 and 6181 were open on 2026-11-28 (the research's read): 8.14.0 does not lift the HTTP/1.1 pin |
| Biome 2.6.8 to 2.6.9, package and `biome.json` in one PR | `npm run lint` and `tests/architecture/package-scripts.test.mjs`, which fails when the two pins differ. The research ran 2.6.9 over the repo: 0 diagnostics |
| The Docker base digest | The `🐳 Docker smoke` job, with PR F4's proxy step if it has merged |
| `@types/node` 24.19.2 to 24.19.4 | `npm run typecheck`. The `<25` cap in `renovate.json` holds the major |

---

### Before Electron 46

Electron 46 moves the desktop app's Node to 26, tentatively on 2027-01-05 (the research's read). It is an npm major, so Renovate lists it under "Pending Approval" on issue 188 and opens nothing until its box is ticked (`renovate.json`, the npm major rule, read, mine). Ticking that box is the gate. Each line below is true before it is ticked.

- [ ] **A CI job runs the core suite on Node 26, and has a record.** Remediation Task 22 adds it. The record is this phase's script: `node scripts/ci-first-attempts.mjs --repo=jrmatherly/llm-router --since=<Task 22's merge time>` shows `🧪 Core (Node 26)` with no failed first attempt over at least 70 runs, the same count and for the same reason as GATE G-4.
- [ ] **The gateway child's own `fetch` is pinned to HTTP/1.1 in the released app.** PR 195 is on `main` (`89d4135c`) and in no release yet: the release that carries it ships first. Its tests are `gateway fetch preload keeps a direct fetch on HTTP/1.1 with no proxy and no timeout` and its two neighbours in `gateway-fetch-preload.test.mjs` (read, mine).
- [ ] **The fusion servers load the same preload.** PR 195 also. Pinned by the assertions on `server.args` in `gateway-virtual-models.test.mjs` (lines 357 and 386, read, mine).
- [ ] **A module that fails to load cannot turn the pin off unseen in the image.** PR F4's log assertion.
- [ ] **The gateway bundle passes the patched `fetch` nothing it cannot take.** PR F2's tripwire, on the pin in use the day the box is ticked. A fork release between now and then is checked by the same test in its pin bump PR (F-GATEWAY-24).
- [ ] **A system Node below 24 cannot be picked for the child.** Remediation Task 27.
- [ ] **nodejs/undici issue 6143 is read again.** If it is closed and released, the pin can be reviewed. If not, the pin stays, and nothing else changes.
- [ ] **The Electron 46 PR itself:** the `🎭 End to end` job read by hand (the repo's rule for every Electron bump), better-sqlite3 loading under Electron 46 in that job, and one release build on Windows and the Intel Mac before a release, since a PR does not run the Release workflow.
- [ ] **A decision this plan does not make:** the repo's own Node major. `.node-version`, `engines`, the workflows, the Dockerfile tag and the `@types/node` cap all say 24 and are raised by hand in one change (`renovate.json`'s own description). With Electron 46 the desktop app runs Node 26 while CI and Docker run 24. Whether they move together is the owner's call, and Task 22's job is deleted in the change that raises the major.

---

### Docs task F8: three register rows, corrected. Docs only, straight to `main`

- [ ] **F-TEST-30 leaves the test table**, with a bullet under "Closed since found". No CI run holds any of its three failures. PR 167 (batch 8) ran the Tests workflow three times and each passed on its first attempt, the end-to-end job included. PR 170's one failed first attempt, run `45914541345`, was `no file under the data folder holds the login (compat)` on Windows, which is F-TEST-41, and the OpenCode free-tier user-agent tests passed in that same job. The third was in a builder's worktree by its own description. Over the 155 Tests runs since 2026-11-26 03:00 UTC, the end-to-end job failed no first attempt, and every one of the 13 first-attempt failures has a row of its own (run, mine). So nothing is left to investigate, and a repeat would get a row with its run id.
- [ ] **F-TEST-20's count.** Both counts are real and measure two things: 22 test files import the gateway service module by name, and so build the one service the module exports, and 5 of them also build more with `new gatewayService.constructor()` (run, mine: `core-restart`, `stored-api-keys-watch`, `claude-login-pass-through-wire`, `october-issues-wire`, `gateway-child-env-wire`). Remediation Task 28 Step 4 writes the first. Add the second to the same sentence.
- [ ] **F-TEST-7's cause**, if PR F1 has not merged yet: the row on disk, not a key baseline, as Task F1.1 says.
- [ ] **One new row**, with the next free id, `test`, `old`, evidence "run": with `--test-randomize`, six more core test files fail when each is run alone, on seeds 1 and 2, of 215 files. `request-pipeline-cost-parity`, `usage-pricing-connection` (it does not end: the request log writer restarts without limit on a worker file one test sets), `october-issues-wire`, `profile-legacy-sync` (all four on both seeds), `profile-service` and `config-credential-writes` (seed 1). Each has its own cause, a first test that sets a path or the environment for the ones after it. In the file's own order all pass. Recommendation: none, unless a randomized run is ever wanted.
- [ ] **Four more new rows**, each with the next free id, from this plan's drafting and audit (each "run" below is the run its PR names):
  - `remediation`, `new`, run (PR D3's drafter): the single layout's refusal carries none of the context-limit translation the compatibility layout adds in `gateway/http/error-detail.ts`, which Claude Code's retry reads. Recommendation: a fork change beside PR D2's, designed first.
  - `remediation`, `old`, run (the audit, PR D1's attacks): a `stop()` that runs while a `start()` has not yet spawned the child returns at once, and the start then ends `running`, so the gateway runs after a stop. Seen on `main` and on D1 at 0, 30 and 150 ms into the start. Recommendation: a stop cancels a start in progress.
  - `limit`, `new`, run (PR D1): rows the child finishes at a stop are imported at the next start, not during the stop: 0 to 2 of 3 were listed right after `stop()`. A final scan at stop would cost about 21 fsyncs a bundle on every quit.
  - `test`, `old`, run (Task F1.5): `isolateTestHome` sets `HOME` and `USERPROFILE` and none of `APPDATA`, `LOCALAPPDATA`, `ProgramFiles`, `ProgramFiles(x86)` and `ProgramW6432`, so any test that stubs Windows reads the machine's install folders unless it clears them itself, as Task F1.5 does for two.
- [ ] **F-LOGS-13 gains its first run** (PR D1's drafter, Phase D "Not in this phase"): twelve requests back to back in the single layout, then 4 s: 7 to 9 of 12 rows listed, 11 runs of 11, and after a restart all twelve in two runs of three. Its check is VM-59.
- [ ] Recount with the command of remediation Task 28 Step 5, and commit.

---

### Not in this phase

Every TEST row the triage says still holds, placed. "Leave" means no task, with the reason.

- **Planned by remediation Tasks 18 to 23, not repeated:** F-TEST-34, F-TEST-41, F-TEST-44, F-TEST-27, F-TEST-40, and F-TEST-45, the security fixes of F-TEST-5.
- **Goes to the agent configs phase,** which has them as its Tasks E2.3 and E2.8: F-TEST-28, F-TEST-29, F-TEST-37. They guard `profiles/service.ts`, the file that changed most (28 changes since 2026-11-01).
- **Placed with the pricing phase:** F-TEST-22, F-TEST-24 and F-TEST-26, each under Phase C's "Not in this phase" with its reason.
- **F-TEST-16** is Task C1.4, and its look is in VM-34.
- **F-TEST-15. Leave.** Its first half would pin the class names of the Logs-off layout at 720 px, which tests markup and not behaviour (the research's own caveat). Its second half, the desktop save that does not wait for the retention write (`electron/src/main/ipc.ts:339`), needs an Electron main-process test with a seam `ipc.ts` does not have. It is the first test to write when that handler next changes.
- **F-TEST-17. Leave, and close as an equivalent mutant** if the owner agrees: the client label plan's own audit found no input that tells the two callers apart, since the headers the fallback reads hold no identity.
- **F-TEST-21. Leave.** The sequence field is redundant for a price update and the park is what orders it. The fix is one sentence in the plan that claimed otherwise, not a test.
- **F-TEST-8. Leave.** Three request log tests wait on fixed timers. None has failed in CI: none of the 13 first-attempt failures since 2026-11-26 names one (run, mine). GATE G-4's Step 1 catches the first that does.
- **F-TEST-10. A stated limit.** DNS, UDP and a loopback proxy are outside the network guard, as AGENTS.md says. A child that loses `LLMR_TEST_NETWORK_LOG` refuses the connection and does not log it, so the run does not fail: that half is not stated anywhere and stays in the row.
- **F-TEST-12. Leave.** The CLI's start of a service after a launch's wait has no test, and testing it needs a seam `cli.ts` does not have around `startService`. It is the first test to write when that launch code is next changed.
- **F-TEST-18. Leave.** Cosmetic, one script, one change since 2026-11-01, and its cause is inferred: proving it needs `claude gateway`. The fix when the script is next touched is one flag: remember that this process got the signal, and exit 0 after a full clean-up when it did, whatever code the child returned.
- **F-TEST-23. Leave.** End to end only. A temp folder is left when a start fails, and Playwright is outside the network guard by AGENTS.md.
- **F-TEST-31. Leave.** A supported way for two test processes to share one home is a medium change to `build/test-home.mjs` with no failing case behind it.
- **F-TEST-32. Leave.** `route-script-runtime.ts` has not changed since 2026-11-01.
- **F-TEST-6. Deferred by the owner,** and finding the call that takes focus needs the Electron window this plan keeps off his Mac.
- **F-TEST-2. A decide row whose default holds.** The decisions phase asks it with the other defaults.
- **F-TEST-35, F-TEST-38, F-TEST-42, F-TEST-43.** Closed already, by PR 195, PR 179 and PR 180. Remediation Task 28 moves them.
- **A randomized CI run. Not worth adding.** Six more files fail under a random order and one never ends (docs task F8), so the job would be red until each is fixed, and `profile-service.test` alone has 403 tests. After that it would cost a second core suite on every run, about two minutes of runner time, and a new job whose red run blocks `npm run release` as the Node 26 job's does. What it buys is small: the default order is fixed, so an order dependence shows only when someone adds or moves a test, and then it fails for that person on that PR, every time. Seeds are also not stable across Node versions by any promise I found.
- **`lucide-react` and the app's icons.** Untouched: only the docs site used the deprecated package.
- **An approval rule for a workflow action's major.** Every job that uses the action runs on its PR.

### Open with the owner

Each gate is a row of the table at the top of Phase G.

- **GATE G-4.** The bar for Windows as a required check, asked in Phase G.
- **GATE G-5.** SHA pinning and squash-only merges, asked in Phase G.
- **GATE F-1.** Renovate's Monday schedule with a 7-day age. Recommended: keep both.
- **Each merge** of F1 to F7 needs his word, once per PR (decision 4).
- **Not a gate, but his run:** `npm run test:system` and the two mutant runs of PR F4 need Docker, the Dex check and the CDP connection of the Renovate checklist are by hand, and the two discovery tests of Task F1.5 on a Windows machine with OpenCode or Claude installed join the VM pass list.

---

## Phase G: The owner's open decisions, and the records

Nothing here changes the product. It closes up to ten register rows by one or two answers, records four decisions where the plans look for them, and leaves the register saying which phase owns each row.

### Every gate of this plan

Each question is asked once, here or in the phase named. A merge of each PR also needs his word, once per PR (decision 4), and a push or tag on the fork each time (decision 5): those are not numbered.

| Id | Question | Default if he says nothing | Recommendation | Blocks |
|---|---|---|---|---|
| G-0 | Do PR E1 and PR D1 land before 9.2.0? (Task G1.0) | Both land after the release | Yes for both. **Answered 2026-11-28:** yes for both | B1's scope, B2's VM-58 and VM-60 |
| A-1 | Build A1 and A2? (Phase A) | Nothing is built | Yes, as planned in the remediation plan. **Answered 2026-11-28:** yes | A1, A2, and so B1 |
| B-1 | Release 9.2.0? (Task B1.2 Step 3) | No release | Yes, after A1 and A2, and E1 and D1 if G-0 is yes | B1, B2 Step 5, the VM pass |
| B-2 | Build gateway phase 1 after the release? (Task B4.2 Step 3) | Not built | Yes, after B1, as decision 8 orders | B4's build |
| C-1 | Build PR C3, the tier estimate (F-PRICE-7)? | Nothing is built; the docs row of Task C3.4 lands | Yes. **Answered 2026-11-28:** yes, and a $0 row that ran fast keeps no tilde | C3 |
| C-2 | Are a tier cheaper than its base and a base cache price of 0 real prices (F-PRICE-30, F-PRICE-39)? | Applied as listed | As listed, no code. **Answered 2026-11-28:** as listed, no code | nothing |
| C-3 | Which store owns a request's tokens (F-PRICE-12, F-PRICE-33)? | Left, a stated limit | Run the count first. **Answered 2026-11-28:** a count first, on a machine with real traffic, with the stricter query of the gate research note. *Since 2026-12-01 UTC: that query was wrong on planted rows, and the corrected one is in section 8.1 of the research note of 2026-11-30. Not a question any more: what is left is his word to read his databases* | a later plan |
| C-4 | A price set for only input or only output (F-PRICE-31)? | Ignored for the catalog's, as today | Refuse it in the form. **Answered 2026-11-28:** leave as built and add one docs line, since the form already warns | a docs line |
| D-1 | May a key's name name the agent (F-LABEL-8)? (Task D5.1) | Keep | Keep. **Answered 2026-11-28:** keep | nothing |
| D-2 | Start the fork branch `refusal-reason`? (Task D2.1 Step 1) | Not started | Yes. **Answered 2026-11-28:** yes, local only | D2 |
| D-3 | Push that branch? (Task D2.2 Step 7) | Not pushed | Yes, after its tests pass. **Answered 2026-11-29:** push, after F-GATEWAY-32's fix and F-LOGS-22's translation are on the branch. Pushed 2026-11-29 at 17:38 UTC, at `6a35311` | D2's release |
| D-4 | Merge into `llmr` and push the release commit? (Task D2.2 Step 8) | Not released | **Done 2026-11-30 UTC, on his word:** `bcee27a` | D3 |
| D-5 | Tag `v1.0.22-llmr.5`? (Task D2.2 Step 9) | No tag | **Done 2026-11-30 UTC, on his word:** released | D3 |
| E-1 | Say in the docs that a user's own `[model_providers.llm-router]` is set aside while the profile is on (F-CODEX-10)? | Nothing | One sentence in `profiles.md`. **Answered 2026-11-28:** one sentence | a docs line |
| E-2 | The ZCode sweep and where a ZCode profile's files live (F-RESTORE-6)? | The deferral of 2026-11-27 holds | Keep the deferral now; treat every ZCode profile as System default when ZCode work resumes. **Not a question:** he deferred it on 2026-11-27 | nothing |
| E-3 | Should a config file the user deleted stay deleted (F-RESTORE-9)? | Written back from the original | Leave it. **Answered 2026-11-28:** fix it, so the file stays deleted, Codex included | a task drafted separately |
| E-4 | Hide the Claude login provider as a routing target (F-GATEWAY-16)? | Left as it is | Hide it. **Answered 2026-11-28:** filter inside `createRouteModelOptions` and warn on a typed rule target | a task drafted separately |
| F-1 | Renovate's Monday schedule with a 7-day age? | Kept | Keep both. **Answered 2026-11-28:** keep both | nothing |
| G-1 | Accept the defaults of seven decide rows? (Task G1.1) | Built, rows open | Accept all seven. **Answered 2026-11-28:** accepted | the register records |
| G-2 | Close F-PRICE-6 with F-PRICE-9, and F-RESTORE-5? (Task G1.2) | Open | Close them. **Answered 2026-11-28:** closed | the register records |
| G-3 | When is `llmr.5` tagged (F-GATEWAY-1)? (Task G1.3) | No tag | With PR D2, after 9.2.0. **Answered 2026-11-28:** as recommended | D-4, D-5, D3 |
| G-4 | What makes Windows a required check (F-TEST-3)? (Task G1.5) | Not required | 70 first attempts after A1 merges, PR and `main` runs, at or under the Linux job's rate. **Answered 2026-11-29:** required now, with the exit rule in Task G1.5 | the ruleset change, remediation Task 8 Step 2 |
| G-5 | SHA pinning for actions, and squash-only merges (F-TEST-5)? (Task G1.6) | Both off | Both on now. **Answered 2026-11-28:** both on, and both applied that day | the two settings |

Before a row is listed as open, the plans were searched for his answer: `grep -rnE "<id>([^0-9]|$)" docs/superpowers`, then the hits filtered for "his answer", "accepted by the owner", "the owner's word", "his word", "deferred by the owner", "he said", "he chose" and "not yet" (run, mine, 2026-11-28). Each gate says what that found. Session transcripts were not searched.

### PR G1: The decisions. No code

- [ ] **Depends on:** nothing. **Files:** the register and the remediation plan, for the records. **Unit:** the recount command after each record. **Live, perf:** none: no code.

#### Task G1.0: GATE G-0. Do PR E1 and PR D1 land before 9.2.0?

- **Searched and found:** his word of 2026-11-28 that the findings and recommendations of that day's research are fixed before a release or a VM pass (remediation plan, the section before Task 12). The batch he asked to have planned on that word is Tasks 18 to 28, which holds neither. D1 fixes F-LOGS-17, a finding of that research. E1 fixes F-GATEWAY-17, a row of the register the research confirmed. So the word points to yes and does not settle it.
- **Question:** do E1 and D1 join the release, each as its own PR before B1?
- **Default with no answer:** both land after the release, at their places in the landing order, and VM-58 stays a record.
- **What each needs first.** E1: the owner's look at the form, since it is review-gated, his merge word, and its window check, which joins the VM pass beside VM-39 because no UI test runs `App.tsx`'s effects. Its text was built by the audit, Steps 4 and 5 included, and its gate passed. D1: PRs A2 and A1 merged first (`supervisor.ts` and the stop test), its Windows CI job read by hand, since every run of D1 so far, the drafter's and the audit's, was on macOS only, his merge word, and VM-60 in the pass, since no run has used the packaged app. Its text was built by the audit and its gate passed.
- **Cost.** E1 is five UI files, one rule. D1 changes how every gateway child is stopped: in the compatibility layout a stop takes about 200 ms more and a config save about 350 ms more (the audit's run). A fault in it would show at every quit.
- **Recommendation:** yes for both. E1 closes a login sent to a typed address. D1 closes rows and costs lost at a stop or a save, which a user meets at every quit. Both were built from this text and passed the gate.
- **Recorded in:** this plan's landing order and the delivery index, and B1's notes take the two lines Task B1.1 lists.

#### Task G1.1: GATE G-1. Accept the defaults of seven rows with one answer

F-PRICE-4, F-PRICE-5, F-PRICE-8, F-LOGS-2, F-LABEL-2, F-RESTORE-4, F-TEST-2.

- **Searched and found:** 13, 10, 9, 10, 8, 7 and 8 lines, none with an answer of his. What exists is two research rounds that both keep the default (finish plan, group C and "Confirmed as they were, now by a run"; remediation plan, "Stays as it is, by both rounds"). A research recommendation is not his answer.
- **Question:** accept the register's default for all seven and close the rows?
- **Default with no answer:** each default stays built, and the seven rows stay open in the Decide table.
- **Options and cost.** Accept: no code, seven rows close. Change one: F-PRICE-4 an empty cell in place of the dash, one branch in `formatCost` and four call sites. F-PRICE-5 one usage rule for both stores, for a stream no provider is known to send. F-PRICE-8 a list-price label for gateway billing. F-LOGS-2 a wider provider rule, which wants a count from a real database first: `SELECT count(*) FROM usage_events WHERE provider='unknown' AND total_tokens>0`. F-LABEL-2 identity headers in clear for a marked key. F-RESTORE-4 a stripper for a file that holds a placeholder. F-TEST-2 a short sibling temp folder for test runs (sizes from `decide-rows.md`, read there, none built).
- **Recommendation:** accept all seven. No user harm was found in any, twice (the research's, with three test files re-run on 2026-11-28).
- **Recorded in:** the register. A dated bullet under "The owner's answers", the seven rows moved to "Closed since found", and the counts: `decide` 17 to 10 and the total 177 to 170 (computed from Task 28's table).

#### Task G1.2: GATE G-2. The moot and the deferred rows

- **F-PRICE-6 and F-PRICE-9.** Searched: 12 and 9 lines, no answer of his. Both hang on pricing Task 6, which the default drops. **Question:** close both as "P-5 dropped"? **Default:** they stay open and nothing is built. **Options:** close, or build Task 6, which needs a fork change of about ten sites and a fork release, or a stream-only read that makes Logs and the totals disagree in the compatibility layout (the research's run). **Recommendation:** close both. What reopens them: a wish to show a provider's charged figure, and then the stream path first.
- **F-RESTORE-5.** Searched: 9 lines, no answer of his. Half the row is stale: "a profile's record is kept while a saved original exists" is not in the code (delivery index, "Corrected 2026-11-27"; `releaseClaudeCodeSettingsFile`, the research's read). **Question:** keep the notice rule and close? **Default:** as built. **Recommendation:** close, with the row's first half reworded as corrected.
- **F-RESTORE-1. Not a question.** Searched: 12 lines, one with his word. It is deferred with ZCode by his decision of 2026-11-27 (finish plan: "The three ZCode findings (1, 2 and 5) are deferred by the owner on 2026-11-27"; remediation plan, "Not in this plan", which groups F-RESTORE-1 with them). It stays in the Decide table. What closes it: the ZCode follow-up, which starts with VM-12.
- **Recorded in:** the register, as G-1. With G-1 and all three closed, `decide` is 7 and the total 167 (before docs task F8's new rows): F-PRICE-7, F-LOGS-1, F-RESTORE-1, F-GATEWAY-1, F-GATEWAY-2, F-TEST-3 and F-TEST-5 remain.

#### Task G1.3: GATE G-3. The `llmr.5` tag and release (F-GATEWAY-1)

- **Searched and found:** 15 lines, four with his word. "not yet", 2026-11-27. "His answer, 2026-11-28: push the branch, no tag", done the same day (remediation plan, Task 10's row). Today the branch `fastify-log-controller` is at `d35913c` on the fork, the newest tag is `v1.0.22-llmr.4`, and `packages/core/package.json` pins `llmr.4` (run, mine).
- **Question:** when is `llmr.5` tagged?
- **Default with no answer:** no tag. The register's default is to hold it until another fork change needs a release.
- **Options and cost.** Each is a fork merge, a version commit, a tag, a pin bump PR in LLM Router and an LLM Router release, and each push and tag needs his word (decision 5). (a) Now, as it is: all of that for one deprecation line a terminal user sees per start. (b) With the fork change for the single-layout refusal's reason (F-LOGS-1), when that change is built: one release carries both. (c) Only when some other fork change needs it.
- **Recommendation:** (b), in the release after 9.2.0. The fork change is PR D2, designed and written in this plan but not run in the fork, and 9.2.0 should not wait for it. Nothing forces Fastify 6 meanwhile (the research's run). `decide-rows.md` recommends the tag before the next LLM Router release: that was written before the release became 9.2.0 with the second batch, and holding 9.2.0 for a fork release would hold the batch the owner asked for.
- **A check any fork release owes:** the patched `fetch` breaks a global `Request` or `FormData` argument and sends `user-agent: undici`, so the new bundle's `fetch` sites are read for both before the pin moves (F-GATEWAY-24).
- **Recorded in:** the remediation plan, Task 10's row, and the register row. It also gets a cross-repo entry (Task G2.1).

#### Task G1.4: F-GATEWAY-2 is settled. Record it, do not ask it

- **Searched and found:** 12 lines, one with his word, plus two decisions that do not carry the id. The recorded lines: "**Gateway phase 1 is built after the release** (2026-11-25). The new Apps gateway page is not one of the batches, and the release and the VM pass at the end do not wait for it." (delivery index, decision 8). "The owner's word, 2026-11-28: the findings and recommendations of that day's research are fixed before a release or a VM pass." (remediation plan).
- **What they settle:** the second batch, then the release, then the VM pass and its fixes. Phase 1 comes after the release, and neither the VM pass nor its fixes wait for it or hold it. What is left is his go-ahead, GATE B-2.
- [ ] **Step 1:** In the register, mark F-GATEWAY-2 answered with those two lines and move it to "Closed since found". In the phase 1 plan's "Delivery" note, replace "Where it sits beside the remediation plan is the owner's call and is not recorded" with the order above. Docs, straight to `main`. `decide` and the total drop by one.

#### Task G1.5: GATE G-4. The bar for Windows as a required check (F-TEST-3)

Asked once, here. Phase F's "The owner's settings" points here.

- **Searched and found:** 10 lines, one with his word: "His answer, 2026-11-28: the Intel Mac now, Windows later." The ruleset `main: tests must pass` requires four checks today, `🧪 Unit and architecture`, `🎭 End to end`, `🐳 Docker smoke` and `🧪 Unit (Intel Mac)`, each pinned to app 15368 (run, the drafter's, `gh api repos/jrmatherly/llm-router/rules/branches/main`). "Later" has no bar: the remediation plan says "after Tasks 13 and 15 have merged and its rate is measured again", and they have merged. The name-pinning test of remediation Task 8 Step 1 is on `main` since PR 195.
- **Question:** what makes Windows required?
- **Default with no answer:** Windows stays out of the required list. A red Windows job still stops `npm run release`.
- **The bar is a measurement, not a count of clean runs.** The window opens when PR A1 merges, since remediation Tasks 18 and 19 remove the two Windows-only causes still on `main` (F-TEST-34 and F-TEST-41), and runs before that measure the old rate. Note the merge commit's time in UTC. With PR F3 merged:

```sh
node scripts/ci-first-attempts.mjs --repo=jrmatherly/llm-router --since=<that time> --candidate="🧪 Unit (Windows)" --baseline="🧪 Unit and architecture" --min-runs=70
```

  It counts first attempts only, through `actions/runs/<id>/attempts/1/jobs`, over pull request and `main` runs together. PASS means at least 70 finished Windows first attempts in the window, and Windows' failure rate at or under the required Linux job's over the same runs. With no Linux failure in the window that is 70 clean Windows first attempts in a row, the count at which a job that still failed 4.2% of the time, the rate the remediation plan measured for it since 2026-11-26, would have shown a failure 95 times in 100 (`0.958^70 = 0.05`, the research's arithmetic). At the measured pace, 155 runs in the 2.9 days to 2026-11-28, 70 runs take about a day and a half. Before PR F3 merges, the same count by hand:

```sh
gh run list --repo jrmatherly/llm-router --workflow test.yml --created ">=<A1's merge time, UTC>" --limit 200 --json databaseId --jq '.[].databaseId' |
while read id; do gh api "repos/jrmatherly/llm-router/actions/runs/$id/attempts/1/jobs" --jq '.jobs[]|select(.name=="🧪 Unit (Windows)")|.conclusion'; done | sort | uniq -c
```

- **Options and cost.**

| Bar | What it shows | Cost |
|---|---|---|
| 70 runs, PR and `main` together, rate at or under Linux's (recommended) | With Linux clean, a job at the old 4.2% passes by chance 5 times in 100 | About a day and a half of runs |
| 50 pull request runs, rate at or under Linux's (`decide-rows.md`) | With Linux clean, a job at the old rate passes 12 times in 100 (`0.958^50`) | About three days: 50 of the window's 155 runs were pull requests |
| At most 1 failure in 50 pull request runs (this gate's first draft) | A job at the old rate passes 37 times in 100 (`0.958^50 + 50 × 0.042 × 0.958^49`) | The same three days |
| Require it when A1 merges, with no count | Nothing: Tasks 18 and 19 remove one confirmed and one likely cause | None |

  `main` runs count because they run the same jobs on the same runners, and there are about two of them for each pull request run. The script takes any of the first three: `--event=pull_request` and `--min-runs=50` give the second.
- **Recommendation:** the first. The Intel Mac job, required since 2026-11-28, failed 3 of 152 first attempts in the window PR F3's script read (one more than the remediation plan's hand count), and every one of those has a row: the bar is no stricter than what the required jobs already meet.
- **Correction, 2026-11-29, from the window's own figures.** Nothing is decided by this note, and the figures are in F-TEST-3's row of the register. Two statements above do not hold in the window since PR A1 merged. "The bar is no stricter than what the required jobs already meet" is false for the Intel Mac there: it failed 3 of 73 first attempts while the Linux job failed 0 of 75, so held to this bar it would print FAIL, and none of the three causes (F-TEST-46, F-TEST-49, F-TEST-64) is fixed or has a plan task. The "3 of 152" above is right for its own window, 2026-11-26T03:00Z to the afternoon of 2026-11-28, which is before A1 and before the job was required, and it is left as written. "About a day and a half" for 70 runs was 18.4 hours: that is when the 70th Windows first attempt finished after the window opened, and all 74 took 19.3 hours, about 3.9 runs an hour against the 2.2 an hour the estimate used.
- **His answer, 2026-11-29, afternoon.** `🧪 Unit (Windows)` becomes a required check now. The exit rule: two first-attempt failures in any 50 runs without a register row and a fix task takes it back out of the required list. The three Intel Mac causes (F-TEST-46, F-TEST-49, F-TEST-64) get a plan task, which is not written yet. *Since: written that evening as [`2026-11-29-intel-mac-test-faults.md`](2026-11-29-intel-mac-test-faults.md), and built and merged as PR 220 (`68a7b50d`) on 2026-11-30 at 01:07 UTC. F-TEST-46 and F-TEST-64 are closed, and F-TEST-49 has its stop and no known cause.* The ruleset lists five checks since 2026-11-29 at 17:25 UTC, each pinned to app 15368, with "Require branches to be up to date" off (run, `gh api repos/jrmatherly/llm-router/rulesets/25837404`). Step 3's check on an open PR was not run. The notes on Steps 2 and 3 say what is done since.
- [ ] **Step 1: On FAIL**, the script names the failed runs. Read each failed job's first attempt, find the cause, fix it or give it a register row, and open a new window with a later `--since`. A failure is not waited out.
- [x] **Step 2: GATE G-4. The owner's word**, on a PASS. Then add `🧪 Unit (Windows)` to the ruleset, pinned to the GitHub Actions app as the other four are. "Require branches to be up to date" stays off. *Done 2026-11-29 at 17:25:56 UTC, the ruleset's `updated_at`.*
- [x] **Step 3: Check it.** `gh api repos/jrmatherly/llm-router/rules/branches/main` lists five checks. An open PR whose five checks passed reads clean to merge. *First half done, 2026-11-29 at 17:48 UTC: the command lists five checks, `🧪 Unit (Windows)` the fifth, each with `integration_id` 15368, and `strict_required_status_checks_policy` is `false` (run). The second half is not checked: `gh pr list --state open` is empty. The box stays open until a PR shows it.* *Second half done, 2026-11-29: PR 217 merged at 18:55 UTC as `6808d018`, with the five required checks green on its head `760858c1`, each on the first attempt of Tests run `46297146317` (run, `gh pr view 217` and `gh run view 46297146317`). It read "clean" to merge before the merge (the lead's read; `gh` reports no merge state for a merged PR).*
- **Recorded in:** the remediation plan, Task 8's row. When the bar is met, Task 8 Step 2 is his click.

#### Task G1.6: GATE G-5. What is left of F-TEST-5

- **Searched and found:** 21 lines, three with his word. The rulesets: "Applied on the owner's word, 2026-11-27". The updater: "Renovate, 2026-11-27, set up as in his other repositories", merged as PR 187. Security fixes: Task 23 is in the batch he asked to have planned. So only two settings are open, and one preference.
- **Who raises security fixes. Settled: Renovate does.** `renovate.json` has `vulnerabilityAlerts` on since Task 23 merged in PR 198, and `automated-security-fixes` is `false` (the gate research's read and run, 2026-11-28). When this task was written nobody did, since Task 23 was not yet built. The other choice is Dependabot security updates, one click and no third party, with two bots then opening PRs. If he prefers it, Task 23 keeps only its `undici` group, and its first assertion is dropped. Default: Task 23 as written, on his word for A1.
- **SHA pinning for actions.** **Question:** turn it on? **Default:** off, as today (`gh api repos/jrmatherly/llm-router/actions/permissions` answers `{"enabled":true,"allowed_actions":"all","sha_pinning_required":false}`, run). **Cost:** one setting. All 42 `uses:` lines under `.github` are pinned to a 40-character commit (run, mine), so nothing breaks, and a later unpinned action fails its workflow, which is the point. GitHub may apply the setting to the actions an action calls: of the ten actions the workflows use, nine are JavaScript actions (`using: node24`) and call none, and `withastro/action` is composite, with all eight of its `uses:` lines pinned at its pinned commit and its one composite, `actions/upload-pages-artifact`, pinned too (read, Phase F's drafter, each `action.yml` through `gh api`). Settings, Actions, General, "Require actions to be pinned to a full-length commit SHA", or `gh api -X PUT repos/jrmatherly/llm-router/actions/permissions -F enabled=true -f allowed_actions=all -F sha_pinning_required=true`, then read back `true` (release safety plan, RS-5 Step 3). After it, run the Docs workflow once by hand (`gh workflow run docs.yml`), the only one with a composite action, and read the next Tests run. Renovate's "GitHub Actions" PR keeps commits pinned (`helpers:pinGitHubActionDigests`).
- **Squash-only merges.** **Question:** turn it on? **Default:** merge, rebase and squash all allowed, as today (`allow_merge_commit`, `allow_rebase_merge` and `allow_squash_merge` all `true`, run). **Cost:** one setting, the house rule already: every PR is merged with `gh pr merge --squash`. The release script and docs commits push to `main` and never use the merge button. `gh api -X PATCH repos/jrmatherly/llm-router -F allow_merge_commit=false -F allow_rebase_merge=false`, then the read-back prints `false`, `false`, `true` (release safety plan).
- **Recommendation:** both on now. Each is one reversible setting and nothing depends on today's state. They are his clicks or his word for the two commands.
- **Recorded in:** the remediation plan's "Not in this plan", whose "Open, a decision" line names both, and the register's F-TEST-5 row, which closes when both are set.

### PR G2: The records. Docs

- [ ] **Depends on:** PR A3 for Task G2.2. The plan's other phases shipped for Task G2.3. **Files:** `docs/superpowers/plans/completed/2026-11-27-open-findings.md`, this plan, and files outside this repo that only the owner edits. **Live, perf:** none: no code.

#### Task G2.1: The cross-repo record. The owner's edit

`/Users/jason/dev/AI-OS/references/cross-repo.md` has no entry for the coupling between LLM Router's provider path and the gateway fork's undici. Checked by a count, with nothing copied: no line of it matches `undici`, `preload` or `llmr-gateway` (run, mine). The file is private and is the owner's to edit. Nothing from it goes into this repo: this plan points at it by path.

- [x] **Step 1: Tell the owner the coupling to record there.** The gateway fork sends provider calls on its own undici 6, and LLM Router's fetch preload replaces the global `fetch` in the gateway child with undici 8's on HTTP/1.1. A fork release that changes a `fetch` call, or an LLM Router change to the preload, must be checked against the other. Where it is recorded here: the remediation plan, Task 12, and register row F-GATEWAY-24. *Done 2026-11-30 UTC (the evening of 2026-11-29 EST): he asked for the entry to be made for him, and it is in that file, committed there later that evening. It points at the pin, the preload, the register row and `tests/architecture/gateway-bundle-fetch.test.mjs`, each read that evening. Step 2 followed.*
- [x] **Step 2: Tell him which decisions of this plan bind more than one repo** and so need an entry in `/Users/jason/dev/AI-OS/decisions/log.md`: the `llmr.5` release and its coupling to the fetch preload (GATE G-3), once he answers it, and the fork change for F-LOGS-1 if he approves it in the phase that owns it, since it lands in the fork and is pinned from here. The Renovate choice of Task 23 is one repo's and needs none. He writes the entries. *Done the same evening: on his word, "Write and commit", both entries were written for him and committed in that repo with the cross-repo entry, not pushed. His read of them is the check below.*
- [x] **Check:** he confirms both. Nobody else reads those files to verify. *Done 2026-11-30: he asked for the entries to be checked for him. Both files have them, committed and pushed in that repository, and each claim was checked against this repo and the fork with nothing copied: the pin, the two undici majors, the preload and what it leaves alone, and the fork's release commit and tag. All hold. Section 5 of [`../../research/completed/2026-11-30-open-items-research.md`](../../research/completed/2026-11-30-open-items-research.md).*

#### Task G2.2: Fold the rest of the research into the register

After Task 28 has run. Task 28 already does the fourteen removals, the six new rows, the duplicate notes of its Step 4, F-LABEL-8's wider reach, and the first note on F-RESTORE-14 and 35. This task adds what it leaves. Docs, straight to `main`, audited against the research notes on another model first.

**Files:** Modify `docs/superpowers/plans/completed/2026-11-27-open-findings.md`.

- [ ] **Step 1: A "Plan" column.** In each area table it goes before "Disposition", and in the Decide table it goes last. The recount command reads a row's last cell as its disposition, so a column added at the end of an area table would break it. Each cell holds the phase and PR of this plan that owns the row, such as `C2`, or a Phase B check id such as `VM-58`, or `none`. This plan's `## Coverage` table is the source: it names the PR, task, check or gate of every row, and a row it marks "register only" is `none`.
- [ ] **Step 2: Duplicates.** Check each pair of Task 28 Step 4 is noted in both rows, and add the ones the research names that it does not: F-PRICE-13 with F-PRICE-27 and 29 (one test matrix, different code), and F-GATEWAY-3 with F-UI-6 if only one side carries the note. Merge none.
- [ ] **Step 3: Rows narrowed to a hand-edited config.** F-RESTORE-14: the UI cannot set a `profile:` key's value, so only a hand-edited config or a direct `saveApiKeys` call reaches it. F-RESTORE-35: the UI's `uniqueProfileId` sanitizes ids, so `a b` cannot be made there. F-RESTORE-34: narrowed another way, to a cosmetic rewrite of the cache on each apply, with one backup across applies for a global profile and one per apply for a non-global one (all three the research's read, `restore.md`).
- [ ] **Step 4: F-LABEL-8.** Confirm Task 28's note is there: since PR 184 a key's name names rows in both layouts. Add the open question the research names: whether a key's name may name the agent.
- [ ] **Step 5: F-GATEWAY-4's docs half.** `docs/src/content/docs/en/guides/cli.md` line 104 already says the other process starts its own gateway about 10 seconds after. What is unstated is that it applies the agent configs again. Note that in the row, and that the sentence is one docs line with no task unless a phase of this plan takes it.
- [ ] **Step 6: The six rows that could not be checked without a window or a run.** F-UI-2, F-UI-3 and F-UI-4: the Evidence cell gains "not re-checked on 2026-11-28, needs a window", and Plan names the look in VM-39, VM-36 and VM-36. F-LOGS-11: VM-32. F-LOGS-13: VM-59. F-LABEL-7: "needs a run of its two cases", Plan `none`. F-UI-5 is not one of the six: its text half was read and its layout half is the looks in VM-26 and VM-29.
- [ ] **Step 7: Recount.** The command of remediation Task 28 Step 5. Expected with this task alone on top of Task 28: `decide 17`, `limit 33`, `remediation 92`, `test 35`, `total 177`, the same as before it, since no row joins or leaves. Run by me on a scratch copy with Task 28's row changes applied and the column inserted as Step 1 says: the command printed those totals and the same per-area figures as Task 28's table. Each row a gate of PR G1 or a merge of Phase A closes lowers its cell and the total by one.
- [ ] **Step 8:** One docs commit.

#### Task G2.3: Close this plan

- [ ] **Step 1: When every phase has shipped or is recorded as dropped**, `git mv docs/superpowers/plans/completed/2026-11-28-post-research-program.md docs/superpowers/plans/completed/`, and repoint every reference: `grep -rn "2026-11-28-post-research-program" docs AGENTS.md .claude` must show only paths under `./`. The remediation plan moves the same way when its last task is merged. *Since 2026-11-29: the remediation plan moved that day on the owner's word, with its Task 10 still behind GATEs D-4 and D-5. Task D2.2 Steps 8 and 9 and PR D3 track that work.*
- [ ] **Step 2: The handoff line**, for the session that stops before then: "The next step belongs to `docs/superpowers/plans/completed/2026-11-28-post-research-program.md`. Read its goal, its gates under each phase's 'Open with the owner' and the delivery index's decisions 1 to 9 in full before any phase brief. A gate he has answered is recorded in the register's 'The owner's answers' or the remediation plan's 'What each task waits on': check there before asking."

#### Task G2.4: The Codex token command prototype (restore Task 9). Added 2026-11-29

Added when the restore plan and the finish plan moved to `./`, so that the one task of theirs that nobody ran has a place in a plan that stays. The text is restore Task 9 in [`2026-11-22-backlog-restore.md`](2026-11-22-backlog-restore.md), unchanged, and the finish plan's Task 9 pointed at it. It is an investigation and changes no product code. Its deliverable is `docs/superpowers/research/completed/2026-11-22-codex-token-command.md`, which does not exist (run, `ls docs/superpowers/research`, 2026-11-29). Its "Home safety" paragraph is binding. It runs on the installed Codex only (that plan's question 3, closed 2026-11-27). When it runs is not decided: the finish plan's default was after the release, and no gate of this plan names it.

- [x] **Step 1:** Run restore Task 9 Steps 1 to 4 as written. *Done 2026-11-30 UTC (the evening of 2026-11-29 EST), on his word "Start G2.4": the result is [`../../research/completed/2026-11-22-codex-token-command.md`](../../research/completed/2026-11-22-codex-token-command.md). Verdict partly: on Codex 0.172.0 the command supplies the token, but a command that fails or times out leaves Codex sending the request with no `Authorization` header.*
- [x] **Step 2: Put its question to the owner.** It is restore Task 9 Step 5, and nobody has put it: with the result, should a plan be written to move the Codex provider token to the command, to leave it as it is, or to move it only for the launches LLM Router makes itself. *Put to him with the result on 2026-11-30 UTC. His answer: "Leave it as is". No plan is written, and the task is closed.*
- [x] **Step 3:** Commit the result file to `main`.

### Not in this phase

- F-PRICE-7 and F-LOGS-1, the two decide rows the research recommends a change for. Each is a build with its own phase. G-3 names F-LOGS-1 only as what the fork release should carry.
- F-RESTORE-1. Deferred by his decision, not raised.
- The other rows of the Decide table that Task 28 removes: F-PRICE-34, F-RESTORE-2, F-RESTORE-3, F-TEST-4, F-DOCS-1.
- Any edit to the two AI-OS files. They are his.

### Open with the owner

- **GATE G-0.** E1 and D1 before 9.2.0. Default: after it. Recommended: yes for both.
- **GATE G-1.** Accept seven defaults. Default: they stay built and the rows stay open.
- **GATE G-2.** Close F-PRICE-6 with F-PRICE-9, and F-RESTORE-5. Default: the same.
- **GATE G-3.** When `llmr.5` is tagged. Default: no tag. Recommended: with the F-LOGS-1 fork change, after 9.2.0.
- **GATE G-4.** The bar for Windows. Default: not required. Recommended: 70 first attempts after A1 merges, PR and `main` runs together, at or under the Linux job's rate, counted by PR F3's script.
- **GATE G-5.** SHA pinning and squash-only. Default: both off. Recommended: both on now. And his preference, if any, for Dependabot security updates over Task 23.
- **For his own files.** The cross-repo entry and the decision-log entries of Task G2.1.

*Since, read 2026-11-29: the six gates above are all answered, as the table at the top of this phase records. G-0 to G-3 and G-5 were answered on 2026-11-28 and G-4 on 2026-11-29. The list is as first written. What is still his in this phase is Task G2.1.*

---

## Coverage

Every row id the seven research reports name, every finding of `test-failures.md` and `gateway-and-renovate.md`, the 22 rows of `decide-rows.md`, and what the drafters and the audit found on the way, with where each lives in this plan. Built by the audit from a scan of every id in the reports against every section of this file, then each one read. "Register only" means no work is planned and the row stays in the register with the reason given. A Decide row is marked (decide).

**PRICE**

| Finding or row | Where it lives |
|---|---|
| F-PRICE-1, F-PRICE-2 | Register only: closed before this research ("Closed since found") |
| F-PRICE-4, 5, 8 (decide) | GATE G-1, accept the defaults. F-PRICE-5's Logs-side rule is pinned by Task F1.6 |
| F-PRICE-6, 9 (decide) | GATE G-2, close as moot |
| F-PRICE-7 (decide) | PR C3, behind GATE C-1. Google's half: Phase C, "Not in this phase" |
| F-PRICE-10, 18, 19, 20 | Task C2.1 (one root) |
| F-PRICE-11, 28 | PR A3 (Task 28): fixed by PR 180, the rows leave |
| F-PRICE-12, 33 | GATE C-3, a count first |
| F-PRICE-13 | Phase C, "Not in this phase": a column in both tables, planned after C3 on its pattern |
| F-PRICE-14 | Task C2.2 |
| F-PRICE-15 | Phase C, "Not in this phase": left as built, with the reason |
| F-PRICE-16 | Phase C, "Not in this phase": not worth fixing, nothing shown is wrong |
| F-PRICE-17 | Task C2.7 (drafted as D4.3, corrected) |
| F-PRICE-21 | Task C1.2 (corrected) |
| F-PRICE-22 | Task C2.5 |
| F-PRICE-23 | Task C2.3 |
| F-PRICE-24 | Task C1.1 |
| F-PRICE-25 | Phase C, "Not in this phase": not worth a change |
| F-PRICE-26 | Task C1.3 |
| F-PRICE-27, 29 | Phase C, "Not in this phase": the shape does not occur in the live catalogs (measured) |
| F-PRICE-30 | Its string and type halves: Phase C, "Not in this phase". The cheaper-tier half: GATE C-2 |
| F-PRICE-31 | GATE C-4 |
| F-PRICE-32 | Phase D, "Not in this phase": the undercount cannot bind first |
| F-PRICE-34 (decide) | PR A3 (Task 28): answered, merged as PR 181 |
| F-PRICE-35 | A stated limit. Its docs line: Task C3.4 Step 5, which lands even if GATE C-1 is no |
| F-PRICE-37 | Register only: a stated limit with a re-count trigger |
| F-PRICE-38, the virtual model's copied row (PR 180's finding) | Task C2.4 |
| F-PRICE-39, a base cache price of 0 (PR 180's finding) | GATE C-2 |
| F-PRICE-40, the downgrade mis-pricing (PR 180's finding) | Phase C, "Not in this phase": a limit, one line for the notes if downgrades are supported |
| F-PRICE-41, a NULL `resolved_model` (PR 180's finding) | Task C2.6 |
| PR 180's fifth finding, an identity value that starts with a comma | Register only: no row. It was a fault of the dropped Task 8 rule (Task 28 Step 2 says so) |

**LOGS**

| Finding or row | Where it lives |
|---|---|
| F-LOGS-1 (decide, re-posed: the lost reason and code) | PRs D2 and D3, behind GATEs D-2 to D-5 and G-3. The prefix half: keep, Task D2.1's opening |
| F-LOGS-2 (decide) | GATE G-1 |
| F-LOGS-3 | Task D4.2 |
| F-LOGS-4 | Phase D, "Not in this phase": not worth a change |
| F-LOGS-5 | PR A3 (Task 28): fixed by PR 180 |
| F-LOGS-6 | Phase D, "Not in this phase": a stated limit, in the docs |
| F-LOGS-7 | Phase D, "Not in this phase" (the reason F-LABEL-3 waits) |
| F-LOGS-8, 9, 15, 16 | Register only: stated limits, nothing is lost (the triage's section 5) |
| F-LOGS-10 | Register only: no harm known, and it needs a measurement of the spool walk under load first |
| F-LOGS-11 | VM-32 |
| F-LOGS-12 | Its safe part: PR D6. The rest: Phase D, "Not in this phase", a review of each fsync against its crash case |
| F-LOGS-13, reproduced by D1's drafter (7 to 9 of 12) | VM-59, and its run added to the row by docs task F8 |
| F-LOGS-14 | Task D4.1 |
| F-LOGS-17, rows lost at a stop (`test-failures.md`'s new finding; row from Task 28) | PR D1, behind GATE G-0. VM-58, VM-60, OFF-10 |
| Rows drained at a stop are imported only at the next start | PR D1's stated limits, and a `limit` row by docs task F8 |
| A stop during a start leaves the gateway running (the audit's run) | A row by docs task F8. Not built (decision 9) |
| The single layout lacks the context-limit translation | Phase D, "Not in this phase", and a row by docs task F8 |
| D1's cost in the compatibility layout: about 200 ms a stop and 350 ms a save (the audit's run) | PR D1's perf box, with the measurement that would justify skipping the drain there |

**LABEL**

| Finding or row | Where it lives |
|---|---|
| F-LABEL-2 (decide) | GATE G-1 |
| F-LABEL-3, 9 | Phase D, "Not in this phase": a limit until F-LOGS-7 is fixed |
| F-LABEL-4 | PR A3 (Task 28): fixed by PR 180 |
| F-LABEL-5 | Register only: the owner's word holds (keep `main`), and the gateway sends one copy (run 2026-11-27) |
| F-LABEL-6 | Register only: it needs keys edited in two windows or an older build on the same home. Next keys batch |
| F-LABEL-7 | Register only: a limit that needs a run of its two cases (Task G2.2 Step 6) |
| F-LABEL-8 | Its `User-Agent` half: Task D5.2. Its key-name half: GATE D-1 |
| F-LABEL-10 | Task D5.3, a docs line |
| F-LABEL-11 | PR A2 (Task 24) |
| F-LABEL-12, 14 | Phase D, "Not in this phase": stated limits |
| F-LABEL-13, 15 | Register only: stated limits (a hand-built key id; no consumers yet) |

**RESTORE**

| Finding or row | Where it lives |
|---|---|
| F-RESTORE-1 (decide) | Deferred with ZCode by the owner (Task G1.2). Its VM look: VM-12 |
| F-RESTORE-2, 3 (decide) | PR A3 (Task 28): answered or overtaken |
| F-RESTORE-4, 5 (decide) | GATEs G-1 and G-2 |
| F-RESTORE-6 | GATE E-2 |
| F-RESTORE-7, and F-RESTORE-10 for Pi | Task E2.7. ZCode's half of 10: deferred with ZCode |
| F-RESTORE-8, 34 | Deferred with ZCode. VM check 5 of Phase E and VM-12 |
| F-RESTORE-9 | GATE E-3 |
| F-RESTORE-11, 12 | Phase E, "Not in this phase": a limit, and the next restore batch |
| F-RESTORE-13 | Task E2.6 |
| F-RESTORE-14, 35 | Phase E, "Not in this phase": only a hand-edited config reaches them |
| F-RESTORE-15, 23, 25, 26, 29 | Stated limits already in `profiles.md` (docs task E3's check) |
| F-RESTORE-16, 17, 18, 19 | Phase E, "Not in this phase": 16 to 18 not worth fixing, 19 the next restore batch |
| F-RESTORE-20, 21, 32, 36 | Phase E, "Not in this phase", each with its reason |
| F-RESTORE-22, and the raw-list half of 31 | Phase E, "Not in this phase": only a hand-edited config reaches it |
| F-RESTORE-24 | Phase E, "Not in this phase": a stated limit with F-RESTORE-23 |
| F-RESTORE-27 | Task E2.4, and VM check 2 of Phase E |
| F-RESTORE-28, 30 | Phase E, "Not in this phase" |
| F-RESTORE-31, the helper-file half | Task E2.5 |
| F-RESTORE-33 | Task E2.10 |
| F-RESTORE-37 | Docs task E3 |
| The ZCode default profile writes `~/.zcode` (`restore.md`'s side observation) | GATE E-2 |

**CODEX, GATEWAY, UI, WIN, DOCS**

| Finding or row | Where it lives |
|---|---|
| F-CODEX-2, 4, 5, 7, 9 | Phase E, "Not in this phase", each with its reason |
| F-CODEX-3 | Task E2.1 |
| F-CODEX-6 | Task E2.2 |
| F-CODEX-8 | VM-55, and VM check 1 of Phase E |
| F-CODEX-10 | GATE E-1 |
| F-GATEWAY-1 (decide) | GATE G-3, with PR D2 |
| F-GATEWAY-2 (decide) | Task G1.4: settled by decision 8 and his word of 2026-11-28, recorded |
| F-GATEWAY-3, F-UI-6 | Tasks E2.9 and E2.10 |
| F-GATEWAY-4 | A stated limit; its unstated half is a row note in Task G2.2 Step 5 |
| F-GATEWAY-5, 6, 7, 8, 9, 11, 12, 14, 15 | Register only: stated limits that need two LLM Router processes on one machine, a port clash or a legacy state (`codex-gateway-win-docs.md`, section c) |
| F-GATEWAY-10 | Register only: not worth fixing, a dead field and a doubled log line nobody sees |
| F-GATEWAY-13 | Register only: a wrong advice line for a profile key over its request limit, a named setup. The next launch batch |
| F-GATEWAY-16 | GATE E-4 |
| F-GATEWAY-17 | PR E1, behind GATE G-0 |
| F-GATEWAY-18, 19 | VM checks 3 and 4 of Phase E |
| F-GATEWAY-20 | Register only: a limit. The cross-repo note of Task G2.1 carries its coupling |
| F-GATEWAY-21, 22, 23 | PR A2 (Tasks 25, 26, 27) |
| F-GATEWAY-24 | Task F2.2, and Task D2.2 Step 5 for the fork's own release |
| F-UI-2, 3, 4 | VM-39, VM-36 |
| F-UI-5 | Its text half: read, holds. Its layout half: VM-26 and VM-29 |
| F-WIN-1 | Register only: Windows ACLs need a design and a Windows machine, and the research asks whether to keep it as a limit. The next Windows batch |
| F-WIN-2 | Register only: not worth fixing, a folder that cannot be removed until LLM Router exits |
| F-DOCS-1 (decide) | PR A3 (Task 28): overtaken by the checklist |
| F-DOCS-2 | Register only: the case is a hand-written config (inferred), and a docs line needs the behaviour checked first |
| F-DOCS-3 | PR A3 (Task 28): closed by PR 174 |

**TEST**

| Finding or row | Where it lives |
|---|---|
| F-TEST-2 (decide) | GATE G-1 |
| F-TEST-3 (decide) | GATE G-4 |
| F-TEST-4 (decide) | PR A3 (Task 28): overtaken, VM-24 |
| F-TEST-5 (decide) | Its security half: PR A1 (Task 23, row F-TEST-45). SHA pinning and squash-only: GATE G-5 |
| F-TEST-6, 8, 10, 12, 17, 18, 21, 23, 31, 32 | Phase F, "Not in this phase", each with its reason |
| F-TEST-7 | Task F1.1 (its cause corrected) |
| F-TEST-9 | PR F7 |
| F-TEST-11 | Task F1.5 |
| F-TEST-14 | Task F1.2 |
| F-TEST-15 | Phase F, "Not in this phase": a markup test, and an Electron seam first |
| F-TEST-16 | Task C1.4, and the look in VM-34 |
| F-TEST-19 | Task F1.6 |
| F-TEST-20 | Docs task F8 (its two counts) |
| F-TEST-22, 24, 26 | Phase C, "Not in this phase", each with its reason |
| F-TEST-25 | Task F1.7 |
| F-TEST-27, 34, 40, 41, 44, 45 | PR A1 (Tasks 21, 18, 22, 19, 20, 23) |
| F-TEST-28 | Task E2.8 |
| F-TEST-29 | Tasks E2.3 (the marker half) and E2.8 (the `settingsFile` half) |
| F-TEST-30 | Docs task F8: no CI run holds its failures, the row leaves |
| F-TEST-33 | Task F1.3 |
| F-TEST-35, 38, 42, 43 | PR A3 (Task 28): closed by PRs 195, 179 and 180 |
| F-TEST-36 | Task F1.4 |
| F-TEST-37 | Task E2.3 |
| F-TEST-39 | PR F4 |
| Six more core test files fail under `--test-randomize`, one never ends | Docs task F8, a new row. A randomized CI run: Phase F, "Not in this phase", not worth adding |
| The Intel Mac failed 3 of 152 first attempts | PR F3's live box, and GATE G-4's recommendation |
| The test home does not set the Windows install-root variables | Task F1.5 for the two tests it reaches, and a row by docs task F8 for the harness |
| `test-failures.md`'s side note: refused outside connections in two old logs | Register only: no action, a later commit stopped those calls (the research's read) |

**`gateway-and-renovate.md`**

| Finding | Where it lives |
|---|---|
| F-GATEWAY-21, 22, 23 | PR A2 |
| Monday's Renovate PRs, 2026-11-30 and 2026-12-07 | Phase F, "A Renovate PR day" |
| undici 8.14.0's `WebSocket` changes, with no CDP test | Task F2.1 |
| `lucide-astro` deprecated, `Github` gone from `@lucide/astro` | PR F6 |
| Renovate issue 1: no bot raises a security fix | PR A1 (Task 23) |
| Renovate issue 2: Monday plus 7 days waits up to 14 | GATE F-1 |
| Renovate issue 3: undici grouped with UI libraries | PR A1 (Task 23's `undici` group) |
| Renovate issue 4: no approval rule for a compose image's major | PR F5 |
| Renovate issue 5: remediation Task 9 still reads as Dependabot steps | Register only: its row in "What each task waits on" already says so (stale text, no reader misled) |
| The fork's `fetch` sites and the preload's limits | Task F2.2, Task D2.2 Step 5, and the cross-repo note of Task G2.1 |
| Electron 46 and Node 26 in the desktop app | Phase F, "Before Electron 46" |
