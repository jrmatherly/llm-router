# Gate Follow-ups Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Status, 2026-11-29.** PR GF2 is merged, as PR 216 (`2db9ab9f`, head `4dbd0433`). PR GF3 is open as PR 215 (head `332965df`, CI green, not reviewed yet). PR GF1 is open as PR 214 (head `8de491f0`, the first draft's rule), reviewed, and is rebuilt on the marker design by Tasks GF1.2 to GF1.6, further commits on the same branch. PR 213 (C3) merged as `0e00c698`. The GF1 section was audited on 2026-11-29 by building it from its text (the last note below), and corrected in place.

> **Status, 2026-11-28: drafted, audited by building on another model (note below), not built.** One drafter wrote the three PRs from the code at `main` (`487592a3`) and built each one in a scratch worktree before writing its text. Every step says whether it was run or only read. In this repo a plan task is audited before it is built: nothing here is approved to build until that audit is done and the owner gives his word per PR.

> **Audit, 2026-11-28, applied in place.** One auditor built each PR from the prototype patch in scratch worktrees: GF1 and GF2 on `main` (`80f8a18d`), GF3 on PR 213's head (`e74fdd0c`). What changed in this text: GF3 now builds after PR 213 merges (213 is C3, built and open), with its anchors and counts moved to that base; the patch applies to it without a conflict. GF1 gains two tests, because no test failed when the `stripBeforeSnapshot` gate was removed, and the one that now does is Claude Code's. GF2.2's failing test now renders the dialog, so its red is a failed assertion and not a build error. GF2 names a fifth render site it leaves alone. GF3 says what a log that keeps refusing costs. What was run: `profile-service.test.mjs` with GF1 (431 of 431), on `main` (426 of 431, the 5 new ones fail) and with the gate removed (430 of 431); the GF2 file in each of its three states, `npm run typecheck` after GF2.1 and after GF2.2, `npm run test:ui` (351 of 351); on PR 213, the two GF3 files before (28 of 35, 13 of 14) and after (35 of 35, 14 of 14), the drafter's three mutants and one more, six neighbouring files, `npm run typecheck`, `npm run test:core` with the gateway entry set (2661 tests, 2645 pass, 0 fail, 16 skipped), and two probes of the retry. Not run: lint, the architecture tests, the docs build, and the full core suite for GF1.

> **Revision, 2026-11-28, second round, applied in place to PR GF2 and PR GF3. Prototyped by the reviser, not audited by a second model.** The owner accepted a second research round the same day (his words to the list: "Yes, as recommended"), in [`../research/2026-11-28-gate-research.md`](../research/2026-11-28-gate-research.md) under "Second round". PR GF1 is not touched: it is being built. What changed in PR GF2: a third task, GF2.3, filters the ToolHub resolver model picker with the same rule; the warning's text and Task GF2.2 Step 4's reasoning are corrected, because every request a rule sends to the Claude login provider is refused; the docs sentence names ToolHub. What changed in PR GF3: the store remembers the catalog version when a retry starts, so a retry that is refused or throws waits for the next catalog load and not for the next read; the refused-page test is rewritten for that and a test of a throwing retry is added; open question 1 is answered and the three questions are closed; the retry's cost with the real price rule is added. PR 213 merged as `0e00c698` during the revision, and the GF3 patch was then applied and its two files run on the merge (38 of 38 and 14 of 14). What was run by the reviser: GF2 on `main` (`4592c1b4`) on top of the audit's GF2 state, the file in each state (the red of GF2.3, 4 of 4 after it, three mutants), `npm run typecheck`, `rtk bypass npm run lint` and `npm run test:ui` (352 of 352); GF3 on PR 213's pushed head (`e74fdd0c`) on top of the audit's GF3 state, the audit's two probe tests before and after the change, the two files (36 of 36 and 14 of 14), five mutants, `npm run typecheck`, lint and `npm run test:core` with the gateway entry set. Not run: the architecture tests, the docs build, anything in a window. The two prototype patches are outside the repo and are not part of this plan.

> **Revision, 2026-11-29, applied in place to PR GF1 only. Built by the reviser, awaiting an audit by another model.** PR GF1 was built from the first draft as PR 214 (branch `fix/restore-deleted-stays-deleted`, one commit, `8de491f0`) and reviewed. The reviews found that its rule, "no record and no file means the user deleted it", leaves a file absent that went missing during a live takeover whenever the takeover has lost its record. Three prototypes were then built on `8de491f0` and measured against the same ten scenarios: that rule with truer messages, a positive "given back" mark, and removing the original at every finished restore. The owner chose the mark on 2026-11-29, with three changes from its prototype that follow his rules V-7, V-16 and V-17: a sweep reports nothing, the copies are V-7 safety copies with the original in a name group of its own, and the tests the mutation review asked for are kept. The PR GF1 section below is rewritten for that design as three further commits on the same branch. Its Task GF1.1 is the commit already there. The lines above this note that describe PR GF1 (the audit note's "GF1 gains two tests", the decision line on V-17, "PR GF1 and PR GF2 are built now") describe the first draft and are left as they were. What was run by the reviser, in a scratch worktree at `8de491f0`, built task by task: each task's failing run and passing run of `profile-service.test.mjs` (432 of 432, 442 of 442, 448 of 448), 23 mutants on the final state (17 killed, 6 survive and each is equal in effect or cannot be told apart by a test, named in the section), the marker prototype's probes S1 to S10 and both reviewers' probe files on the final state, `npm run typecheck`, `rtk bypass npm run lint`, `npm run test:architecture` (226 of 226) and `npm run test:core` with the gateway entry set (2673 tests, 2657 pass, 0 fail, 16 skipped). Not run: Windows, two processes at once, the docs build, anything in a window. The gate was run once, on the final state, not after each task. One finding the probes turned up is not built and needs the owner's word: a file deleted and then taken over before any other save still comes back at the next switch-off (the section's first finding). *Since this note: the section was audited, and that finding is built as Task GF1.5; the section is now five commits, Tasks GF1.2 to GF1.6, and its counts are the audit's (next note).*

> **Audit, 2026-11-29, applied in place to PR GF1, and the notes and boxes of the whole file. By another model than the reviser's.** What was built: a scratch worktree at `8de491f0`, `npm ci`, and Tasks GF1.2, GF1.3 and GF1.4 followed box by box from this text alone, each code block applied as written. Every stated red and green matched (432/431/1, 432/396/36, 432/432; 442/436/6, 442/440/2, 442/442; 448/441/7, 448/448), each failure on the stated assertion, and the result was byte for byte the reviser's final patch, so that patch was never needed to diagnose a step. Typecheck and lint pass at each of the three commits. Then the design was attacked and four changes were made, each built and run in the same worktree. (1) **Task GF1.4 saved every backup beside the file.** With three backups beside a config that a restore had stripped, the copies of the older backups pushed out of the last three the one safety copy that held what the restore gave back, so a setting the user added during the takeover was in no copy after the delete (run: 0 of 4 copies held it). V-17 saves "the newest backup that holds something of the user's", so `leaveDeleted` now saves only that one, the backup the restore would have written back, and the original in its own name group, and Task GF1.4 gains a test that fails on the old code (mutant M18). (2) **Task GF1.5 is new**: an apply that finds the mark and no file honours the deletion first. It was added on the owner's instruction of 2026-11-29 to make recommended fixes to the plan; he did not rule on it by name. Without it the PR's headline fails in one plain sequence (delete, switch on before any save, switch off: the original is back, the reviewer's probe E4). (3) **Task GF1.6 is new**: one docs paragraph, since what a user sees changes. (4) **One test is added to Task GF1.3**, for a mark that names another file, which kills the old survivor M16. What else changed in the text: the counts of every step after those additions, the mutant table (re-run on the final state), the Depends, Files, Unit and Live boxes, the mark table, the "When the rule fires" list, scenario E4, and the limits, where the three "not run" items (more than three backups, the original's own group, a folder that does not exist yet) are now measured and one new finding is listed (a Codex side file can write a new `config.toml` after the rule fired). What was run, on the final state: the file, 452 of 452; 29 mutants (the tables in Tasks GF1.4 and GF1.5); the marker prototype's probes S1 to S10, the code reviewer's probes A to H and Z, and the mutation reviewer's E1 to E5, whose output is the reviser's except E4, which is now absent; my own probes of the backup count, five delete rounds, a folder the apply creates under a linked home, the Codex side files, and six attacks on GF1.5; `npm run typecheck`, `rtk bypass npm run lint`, `npm run test:architecture` alone (226 of 226) and `npm run test:core` with the gateway entry set (2677 tests, 2661 pass, 0 fail, 16 skipped). The final diff against `8de491f0` is saved outside the repo as `private/research/2026-11-29-session-prototypes/gf1-marker-audited.patch`. Not checked: Windows, two processes at once, the docs build, anything in a window, Workbuddy's switch-on after a delete, and GF2's and GF3's task steps, which their PRs now record (each has a "Built" note).

**Goal:** Write the three fixes the owner approved on 2026-11-28 as work a builder can run box by box: a config file the user deleted stays deleted (GATE E-3), the Claude login provider is not offered as a routing or virtual-model target (GATE E-4), and a usage row that no catalog listed gets a price after a later catalog load (the wider case of F-PRICE-42).

**The owner's decisions this plan rests on.**

- 2026-11-28: yes to GATE E-3 (register row F-RESTORE-9), GATE E-4 (F-GATEWAY-16) and the wider case of F-PRICE-42. None of the three had a written task.
- V-17 ([`completed/2026-11-21-v8-clean-vm-fixes.md`](completed/2026-11-21-v8-clean-vm-fixes.md), line 44), which ends "The file stays absent." PR GF1 extends that sentence from a file LLM Router created to a file that had an original. Its copy rule, "the newest backup that holds something of the user's", by V-7's safety-copy rules (line 33: LLM Router's folder, token blanked, last three per file, never read by a restore), is the rule Task GF1.4 follows for the backups beside the file.
- F-PRICE-42's default in the register: a row whose price gives no amount is marked once and never read again. PR GF3 keeps that and changes only the row no catalog listed.
- "A request is priced by rule and once" (PR 144). PR GF3 says under its boxes how the retry keeps to it.
- ZCode work is deferred by the owner. PR GF1 adds no ZCode code. Its one rule covers ZCode because ZCode already uses the same writer and the same restore.
- No consumers yet (2026-11-16): a breaking change needs no migration code.
- 2026-11-28, second round, "Yes, as recommended":
  - PR GF3 keeps `unpriced` for "not listed" and retries those rows, and `no-amount` is the new final mark. One change before it is built: the store remembers the catalog version after a failed or refused retry too, so a sweep that keeps failing does not repeat the retry on every read.
  - PR GF2 gains the ToolHub model picker filter, and its warning and this plan's reasoning are corrected. It still warns and does not block. Matching by the provider's name only stays a stated limit.
  - A check in core's routing compile, which switches off a rule that targets the login provider and drops the provider from fallback chains, is its own task after PR GF2. It is register row F-GATEWAY-31 and is not in this plan.
  - PR GF1 and PR GF2 are built now. PR GF3 is built after PR 213 merges. All three were built: GF1 as PR 214, GF2 as PR 216 (merged), GF3 as PR 215 after PR 213 merged.
- 2026-11-29, on PR 214's review: PR GF1 is rebuilt on a positive "given back" mark, with three changes from its prototype (a sweep reports nothing, V-16; the copies are V-7 safety copies with the original in its own name group; the record is keyed by the folder's real path). The owner also asked for recommended fixes to the plan to be made. Task GF1.5, the same rule at switch-on, was added on that instruction; he has not ruled on it by name.
- 2026-11-29: PR GF2 merges on green CI after its review round, on the owner's word. It merged as `2db9ab9f`.

**Global Constraints.** The "Global Constraints" of [`2026-11-28-post-research-program.md`](2026-11-28-post-research-program.md) hold here word for word: npm only and `npm ci` first in a fresh worktree, never Electron, Playwright or `npm run test:e2e`, never `claude`, `codex` or `llmr`, nothing read or written under the real home, the single-file test command, the gate before a PR, one commit per task, a merge only on the owner's word, and decision 9 (a task builds what its text says and nothing else).

**Landing order.** The three PRs share no file and need no order among themselves. On 2026-11-29 PR GF2 is merged and PR GF1 (214) and PR GF3 (215) are open; GF1's docs paragraph (Task GF1.6) is in `profiles.md`, GF2's was in `routing.md`, so they still share no file. PR GF3 shares `usage/store.ts`, `request-log-store.ts` and `usage-sweep.test.mjs` with PR C3 of the program plan, which is built and open as PR 213 (`feat/service-tier-estimate`, head `e74fdd0c`). GF3 is written for the order "after PR 213 merges": its anchors and counts below are PR 213's. The audit applied GF3's part of the prototype patch on `e74fdd0c` with `git apply --3way`: every hunk applied, nothing conflicted, because PR 213 changes the insert, the schema, the reads and the totals, and GF3 changes the sweep, `priceAfterRead` and `applyPriceUpdate` (run, audit). If GF3 is built first after all, its `store.ts` anchors on `main` are two or three lines earlier (247 where this text says 248, 340 where it says 343) and the sweep file has 34 tests where this text says 36. PR 213's review round was adding commits while this text was revised: the local branch held one more commit, `b5731e0d`, not pushed when read, which changes `usage/store.ts` and adds one test to the sweep file. The revised GF3 patch applies on it with `git apply --3way` and no conflict (run, the reviser's; applied only, not built there). On that commit the anchors below sit about 20 lines later and the sweep file has 37 tests where this text says 36. **PR 213 then merged, as `0e00c698`, before the revision was finished.** The revised GF3 patch applies on it with no conflict, and there the two files give 38 of 38 and 14 of 14 and `npm run typecheck` passes (run, the reviser's; the full core suite, lint and the mutants were not run on the merge). So on `main` the sweep file has 38 tests with GF3 where this text says 36, and by the same count 30 pass and 8 fail before the change where Step 2 says 28 and 8 (inferred, not run). The `store.ts` anchors sit about 20 lines later than this text's, and the two edited tests are near lines 312 and 469. The builder takes each anchor from `main` by the name this text gives.

**How this was built.** One scratch worktree at `487592a3`, outside the repo, with `npm ci`, removed afterwards. All three changes together passed `npm run typecheck`, `rtk bypass npm run lint`, `npm run test:architecture`, `npm run test:ui` (351 of 351) and `npm run test:core` with the gateway entry set (2659 tests, 2643 pass, 0 fail, 16 skipped) (run, mine). Each PR was not built alone on its own branch: the three touch disjoint files, so I take the combined run as covering each, and the builder's own gate per branch is the check.

---

### PR GF1: A config file the user deleted after a restore stays deleted (F-RESTORE-9, GATE E-3)

- [ ] **Depends on:** PR 214, branch `fix/restore-deleted-stays-deleted` at `8de491f0`, open and reviewed. That branch holds one commit, the first draft's rule (Task GF1.1 below) and its seven tests. This PR is five more commits on the same branch, Tasks GF1.2 to GF1.6. They replace that commit's rule. The branch is not rewritten and not rebased. `main` has not changed either code file since the branch was cut at `4592c1b4` (run, the reviser's: `git diff --stat 4592c1b4 origin/main` over `packages/core/src/profiles` and the test folder is empty). `main` has moved since, to `2db9ab9f`, with PR 216's UI files and `routing.md` only.
- [ ] **Files:** `packages/core/src/profiles/service.ts`, `packages/core/test/integration/profiles/profile-service.test.mjs`, and in Task GF1.6 `docs/src/content/docs/en/configuration/profiles.md`. Nothing else.
- [ ] **The one change:** a finished restore marks the file as given back, and only a file with that mark is left absent when it goes missing. With no mark and no record the original is written back, as on `main`.
- [ ] **Result you see:** with a switched-off System default profile for Codex, Workbuddy, OpenCode, Kilo, Pi or ZCode still in the list, a config file the user deletes after the restore is not there again after the next save, and not after the profile is switched on and off again, even when the switch-on comes before any other save (Task GF1.5). A file that goes missing while the profile is on comes back when it is switched off, with or without LLM Router's record of it. One exception is measured and not fixed: a Codex `config.toml` that a sweep gave back while the profile's side files stayed (see the limits).
- [ ] **Unit:** `node build/test.mjs core && node --test .test-dist/core/test/integration/profiles/profile-service.test.js`. Expected: 452 tests, 452 pass (431 at `8de491f0`, plus 1, 11, 7 and 2 from Tasks GF1.2 to GF1.5). Then the full gate.
- [ ] **Live (joins the VM pass list; the PR does not wait for it):** on the VM, with an OpenCode config that has content of the user's own, switch the OpenCode System default profile on, then off, delete the config file, and change any setting so LLM Router saves. Pass: the file is still absent, the Profiles page shows no failure and no new line, `opencode.jsonc.llmr-original` is gone from beside it, and `~/.llm-router/agent-config-state/<16 hex>/` holds one `opencode.jsonc.llmr-original.llmr-backup-<time>` with the user's content. Then switch the profile on and off: the file is absent again. Then switch it on, off, delete the file, and switch it on with no other save between: after the next switch-off the file is still absent. Then, with the profile on, delete the config file and switch the profile off: the user's original is back. Not run by me: it needs the app.
- [ ] **Perf:** none measured. A restore pass reads `written.json` once more, an apply of a JSON agent or of Codex reads it once more, and a pass over a file that already carries the mark writes nothing.

**What was decided, 2026-11-29.** The owner chose this design after three prototypes were built on `8de491f0` and measured against the same ten scenarios: the first draft's rule with truer messages, this mark, and removing the original at every finished restore. The reviews of PR 214 are why the first draft's rule goes: it reads "no record" as "the user deleted it", and a takeover can lose its record while it is live (the state folder deleted by hand, a record that does not parse, a second ZCode profile on the same file, a switch-off through another spelling of the path). In each of those the first draft left a file absent that `main` restores (run, the code reviewer's probes A, B, C, C2, H and Z, on the branch and on `main`).

**What the branch does at `8de491f0`** (read, mine). `restoreGlobalConfigFile` (`service.ts` line 4189) calls `restoreGlobalConfigFileContent` and then clears the written record. `restoreGlobalConfigFileContent` (line 4201) holds the first draft's rule at lines 4246 to 4249: a snapshot, no live file, a `stripBeforeSnapshot` agent, not a `keepLiveFile` pass and no record means "leave it absent". The record is `agent-config-state/<key>/written.json` under LLM Router's folder, where `<key>` is the first 16 hex digits of the SHA-256 of `normalizedFileKey(file)`, which is `path.resolve` with no link resolved (lines 454 and 1717). Codex and Workbuddy write the record before the file (`applyCodexProfile`, line 810). OpenCode, Kilo, Pi and ZCode write it after the file (`globalManagedJsonWriter`, line 1635, and `writeConfigRecord`, line 1654).

**The mark.** It is the record file itself with other fields: `{"file": <key>, "givenBack": true}`. `readCodexWrittenRecord` wants `edited` and `sha256`, so it reads the mark as no record and every existing reader is unchanged. One file means one atomic write turns "record" into "mark", and an apply's record write turns "mark" into "record", with no state in between.

| When | What happens to `written.json` |
| --- | --- |
| A restore of a `stripBeforeSnapshot` agent's file ends with the file there, `<file>.llmr-original` beside it, and a result of `restored` or `stripped` | the mark is written in place of the record |
| Any other restore result, with no mark there | the record is cleared, as today |
| A restore pass over a file that already has the mark | nothing is written. Every save sweeps each switched-off profile's file, and that pass has nothing to give back, so a mark that a pass could clear would not outlive one save |
| An apply of Codex or Workbuddy | the record replaces the mark, before the file is written. With the file missing, the rule below fires first (Task GF1.5) |
| An apply of OpenCode, Kilo, Pi or ZCode | the mark is cleared before the file is written, and the record is written after it. With the file missing, the rule below fires in place of the clear (Task GF1.5) |
| The rule below fires | the mark is cleared last, after the copies are saved and removed |

**The rule.**

| The live file is missing, a snapshot exists, and | means | the restore |
| --- | --- | --- |
| the mark is there | the user deleted a file that was theirs again | leaves it absent, and moves LLM Router's copies of it out of the way (below) |
| a record is there | it went missing during the takeover | writes the original back, as on `main` |
| neither is there | unknown | writes the original back, as on `main` |

**When the rule fires.** A later switch-on would find `<file>.llmr-original` still beside the missing file and keep it (`ensureOriginalSnapshot` returns early when the original exists, `backup-files.ts` lines 51 to 56), and the switch-off after it would write that original back (run, the mutation reviewer's, on `8de491f0`, for OpenCode and Codex). A `<file>.llmr-backup-*` is a restore candidate too, and is preferred over the original (`originalSnapshotCandidate`, line 4362). So every backup and the original leave the folder, and two of them are kept first:

- The snapshot the restore would have written back, when it is a backup, is saved through `saveRemovedConfigCopy` (`backup-files.ts` line 70) into the file's state folder, `~/.llm-router/agent-config-state/<key>/`. That is V-17's copy: "the newest backup that holds something of the user's" (`originalSnapshotCandidate` returns the newest backup that is not LLM Router's content). The helper is V-7's safety copy (read, mine): the folder is made `0700` and the copy `0600`, every `llmr-profile-...` token in the content becomes `<removed LLMR profile token>`, the copy is named `<base name>.llmr-backup-<time>`, and then every copy whose name starts with `<base name>.llmr-backup-` is pruned to the newest three. No restore reads that folder.
- Older backups are removed without a copy. The reviser's text saved every backup, oldest first. With three or more beside the file, those copies were newer by name than the safety copy a strip had saved of what it gave back, so the prune of that same pass removed it: after the delete, no copy held a setting the user added during the takeover (run, the audit's, with the test it added to Task GF1.4; 0 of 4 copies held it). V-7 keeps the last three per file and V-17 one backup, so the text now saves one.
- The backup is saved under the config file's base name, `opencode.jsonc.llmr-backup-<time>`, the same name group as every other safety copy of that file.
- The original is saved under its own base name, `opencode.jsonc.llmr-original.llmr-backup-<time>`. That name does not start with `opencode.jsonc.llmr-backup-`, so the prune of the file's safety copies never counts it, and the reverse. The first draft of the small-fix prototype stored the original where later copies pruned it (that prototype's report), and so does mutant M6 below (run, mine).
- Only after both copies are saved are the files beside the config removed. A save that throws leaves all of them, and the mark, for the next pass (run, mine: the test of Task GF1.4 with a directory in the way of the copy's name).
- The result is `absent`, not `changed`, and carries the state folder's path. A sweep reports only a result that changed or misses a backup, so a sweep says nothing (V-16: a message only where a person asked for the restore). The disable path says: `<Agent> config was deleted after LLMR gave it back, so LLMR left it deleted. LLMR's copies of it are in <folder>. Profile is disabled.` It does not say "Switch it on to undo this", because switching on does not undo it.

**The record key.** `recordFileKey` is the real path of the file's folder plus the file's base name, lower-cased on Windows as before. A linked folder then names one record whichever spelling the profile uses. The file's own link is not resolved, so a config that is a link into a dotfiles folder keeps its own record, and deleting the link is deleting that file. With the old key, a switch-off through a linked folder found no record: on `8de491f0` it gives back a stripped file instead of the original (run, mine, the red of Task GF1.2), and with the mark it would leave a mark that the next apply through the real path never ends (run, the prototype's S10c on its first variant; mutant M7b below, run, mine).

**Who is in and who is out.**

- **In:** Codex, Workbuddy's `config.toml`, OpenCode, Kilo, Pi and ZCode's three files. Each sets `stripBeforeSnapshot` in its matchers, and the mark is written only under that flag.
- **Out: Claude Code.** No `stripBeforeSnapshot`, so no mark is ever written for `settings.json`, and its own guard is untouched. Its apply does not go through either writer above, so a mark there would never be ended: the Claude Code test of Task GF1.4 fails when the flag is taken off the mark (mutant M11, run, mine).
- **Out: Workbuddy's `models.json`.** No `stripBeforeSnapshot` and no record. It keeps the bug (run, mine, a throwaway probe: a `models.json` with an original, restored, deleted, and swept is written back, with the status `Workbuddy config was restored to what it was before LLMR.`).
- **ZCode is in with no ZCode line added.** The owner has deferred ZCode work. Its files pass through the same writer and the same restore.

**Scenarios, on the final state of this PR** (run, the reviser's, 2026-11-29: the marker prototype's probe file and the two reviewers' probe files, appended to the test file, 487 of 487 with them; OpenCode unless named; "the copy" is `<base name>.llmr-original.llmr-backup-<time>` in the state folder). The audit ran the same probes on its final state, Tasks GF1.5 and GF1.6 included, and on the reviser's: every line of output is the same except E4's, below. The last three rows are the audit's own probes.

| Scenario | On disk afterwards | The user is told |
| --- | --- | --- |
| S1 restore, delete, switch off again (the disable path) | file absent, nothing of LLM Router's beside it, the copy saved, no mark | "OpenCode config was deleted after LLMR gave it back, so LLMR left it deleted. LLMR's copies of it are in `<folder>`. Profile is disabled." |
| S1 restore, delete, sweep: OpenCode, Codex, Pi, Workbuddy `config.toml` | the same | nothing |
| S2 deleted during the takeover, record intact: OpenCode, Codex | original written back, mark written | "... was restored to what it was before LLMR. Profile is disabled. Switch it on to undo this. ... may ask you to log in." |
| S3 state folder deleted during the takeover, then the file: OpenCode and Codex, disable and sweep | original written back, mark written | disable: as S2. Sweep: one status, "... was restored to what it was before LLMR." |
| S4 `written.json` cut short during the takeover, then the file deleted: OpenCode disable and sweep, Codex sweep | as S3 | as S3 |
| S5 two ZCode profiles on one config, the file deleted, the enabled one switched off | `cli/config.json` back to the original, mark written | the same three messages as on `8de491f0` and on `main`, all wrong, since the original was found: "No original ZCode config backup was found for ZA" and twice "no original backup was found" |
| S6 after S1, switch on, then off: OpenCode, Codex | on: the file, `.llmr-original-missing` and a record. Off: the file removed, nothing beside it | "... was removed because it did not exist before LLMR. Profile is disabled. Switch it on to undo this. ..." |
| S7 after S1, a second and a third sweep | nothing changes | nothing |
| S8 a restore made before this change (no mark, no record), delete, sweep, delete, sweep | first sweep: original written back, mark written. Second: absent, the copy saved | first: "... was restored to what it was before LLMR." Second: nothing |
| S9a killed after the file was written back and before the mark (the record is still there), then delete, sweep | original written back, mark written | "... was restored ..." |
| S9 killed between "record cleared" and "mark written" | cannot happen: one rename | |
| S9b killed after the copies were removed and before the mark was cleared | sweep: absent, the mark stays and does nothing. On, then off: the file is removed | sweep: nothing. Off: "... was removed because it did not exist before LLMR. ..." |
| S9c killed after the copies were saved and before they were removed | the next sweep saves them again: two copies of the original in the state folder. Absent | nothing |
| S9d a mark over a live takeover (planted by hand; it needs the clear before the write to fail), delete, switch off | absent, the copy saved | "... was deleted after LLMR gave it back ..." This is the worst case: it was a takeover |
| S10a apply by the real path, off by the link, delete, off by the link | absent, the copy saved | "... left it deleted ..." |
| S10b apply real, off real, delete, off by the link | the same | the same |
| S10c apply real, off by the link, apply real, delete during the takeover, off by the link | original written back, mark written | "... was restored ..." |
| S10d apply by the link, off real, delete, off real | absent, the copy saved | "... left it deleted ..." |
| S10e the config is itself a link (dotfiles): the link deleted, or its target deleted | absent, the copy saved. The target is untouched when the link is deleted, and the link stays when the target is deleted | "... left it deleted ..." |
| State folder deleted by hand after a finished restore, then the file deleted | original written back, mark written (what `main` does) | "... was restored ..." |
| State folder deleted by hand after the rule fired | absent. The copies went with the folder | nothing |
| Reviewer's probe F: a restore killed before it cleared the record, then delete | original written back | "... was restored ..." (as on `main`) |
| Reviewer's probe G: a first apply killed after the file and before the record, file still there, switch off | LLM Router's settings stripped, the user's kept | "LLMR's settings were removed from OpenCode config and your own settings were kept. ..." |
| Reviewer's probe E4: Codex, restore, delete, switch on with no save in between, switch off | absent (Task GF1.5). Without that task the original is written back | the probe prints no message |
| Workbuddy `models.json`, restore, delete, sweep | written back | "Workbuddy config was restored to what it was before LLMR." |
| S11 two OpenCode profiles on one file: A on, A off, delete, B on with no save between, B off | B on: the file and `.llmr-original-missing`. B off: absent, nothing beside it | B: "... was removed because it did not exist before LLMR. ..."; A: "... is absent, so LLMR had nothing to restore. ..." |
| S12 S9d at switch-on: a mark planted over a live takeover, delete, apply again, switch off | apply: the original goes to the state folder and the takeover goes on as if there was none. Off: absent | "... was removed because it did not exist before LLMR. ..." The worst case of Task GF1.5, reachable only as S9d is |
| S13 restore, delete, switch on while the copy cannot be saved (a directory in the way of its name), then switch off | on: the apply fails with the `EISDIR` message, the file stays absent and the original stays beside it. Off: absent, nothing beside it, one copy | on: the failure. Off: not printed by the probe |

#### Task GF1.1: The first draft's rule. Built, as `8de491f0`, and replaced by Task GF1.3

No record and no file meant the user deleted it. Its seven tests stay on the branch. Tasks GF1.3 and GF1.4 change one of them (in two places) and replace the rule's four lines.

#### Task GF1.2: The record is keyed by the folder's real path

**Files:**
- Modify: `packages/core/src/profiles/service.ts`: `applyCodexProfile` (the record's `file:` field, line 816), `writeConfigRecord` (its `file:` field, line 1661), `codexWrittenRecordFile` (line 1717), `readCodexWrittenRecord` (line 1723, its `file` comparison at line 1727)
- Test: `packages/core/test/integration/profiles/profile-service.test.mjs`: the `node:fs` import (line 4), `codexRecordedPath` (line 4487), and one test at the end of the file

- [ ] **Step 1: The failing test**, appended to the end of the file. `providerJsonProfile`, `providerJsonConfig`, `providerJsonKey` and `withProviderJsonRoot` exist in the file, and `symlinkSync` is already imported.

```js
test("a config deleted during a takeover comes back when the profile is switched off through a linked folder", { skip: process.platform === "win32" || !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = `${JSON.stringify({ theme: "dark" }, null, 2)}\n`;
  await withProviderJsonRoot(async (root) => {
    const real = path.join(root, "real");
    const link = path.join(root, "link");
    mkdirSync(real);
    symlinkSync(real, link);
    const file = path.join(real, "opencode.jsonc");
    const linked = path.join(link, "opencode.jsonc");
    writeFileSync(file, original);
    const run = (configFile, enabled) => {
      const profile = { ...providerJsonProfile("opencode", configFile), enabled };
      return applyProfileRuntimeConfig(providerJsonConfig([profile]), profile, providerJsonKey);
    };
    run(file, true);
    assert.equal(run(linked, false).ok, true);
    assert.equal(readFileSync(file, "utf8"), original);
    run(file, true);
    rmSync(file);
    assert.equal(run(linked, false).ok, true);
    assert.equal(existsSync(file), true, "the original comes back");
    assert.equal(readFileSync(file, "utf8"), original);
  });
});
```

- [ ] **Step 2: Run it.** `node build/test.mjs core && node --test .test-dist/core/test/integration/profiles/profile-service.test.js`. Expected (run, mine, on `8de491f0`): 432 tests, 431 pass, 1 fail, the new one, on its first `readFileSync` comparison: the switch-off through the link gave back `{"theme": "dark", "$schema": "https://opencode.ai/config.json"}` where the original is `{"theme": "dark"}`. It found no record under the link's spelling, so it stripped the file instead of writing the original back. If any other test fails, stop and report.
- [ ] **Step 3: The key.** Add `recordFileKey` above `codexWrittenRecordFile`, and use it in place of `normalizedFileKey` in the four places that name the record: the `file:` field in `applyCodexProfile`, the `file:` field in `writeConfigRecord`, the hash in `codexWrittenRecordFile`, and the comparison in `readCodexWrittenRecord`. `normalizedFileKey` has other callers (lines 385 to 405 and `canonicalFileKey`) and they stay as they are. `realpathSync` is already imported.

```ts
// By the folder's real path, so a linked folder names one record. A linked file keeps its own path: deleting the link is deleting that file.
function recordFileKey(file: string): string {
  const resolved = path.resolve(file);
  try {
    return normalizedFileKey(path.join(realpathSync(path.dirname(resolved)), path.basename(resolved)));
  } catch {
    return normalizedFileKey(resolved);
  }
}
```

  It differs from `canonicalFileKey` (line 1160) in one way: the file's own link is not resolved. Run without the next step, the file gives 432 tests, 396 pass, 36 fail (run, mine): on macOS the temp folder is itself reached through a link, and the test helper still spells the old key.
- [ ] **Step 4: The test helper.** In the test file, add `realpathSync` to the `node:fs` import and replace `codexRecordedPath` and its comment:

```js
// The record is keyed by the folder's real path, and in lower case on Windows, where two spellings name one file.
function codexRecordedPath(codexConfigFile) {
  const resolved = path.join(realpathSync(path.dirname(path.resolve(codexConfigFile))), path.basename(codexConfigFile));
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}
```

- [ ] **Step 5: Run it again.** Expected (run, mine): 432 tests, 432 pass.
- [ ] **Step 6: Commit.** `fix(profiles): key the written record by the folder's real path`

Not in this task: any other caller of `normalizedFileKey`. A key for a folder that does not exist yet (see the limits).

#### Task GF1.3: A finished restore marks the file, and only a marked file is left absent

**Files:**
- Modify: `packages/core/src/profiles/service.ts`: `restoreGlobalConfigFile` (line 4189 at `8de491f0`), two new functions below it, and the rule in `restoreGlobalConfigFileContent` (lines 4246 to 4247)
- Test: `packages/core/test/integration/profiles/profile-service.test.mjs`: eleven tests at the end, one line in the OpenCode and Kilo test of Task GF1.1, one new helper, and two older Codex tests

- [ ] **Step 1: The failing tests.** In the test of Task GF1.1 that starts ``for (const agent of ["opencode", "kilo"])``, add one line after the `existsSync` check of `.llmr-original` and before `rmSync(file)`. It is the pass that every save makes. With it this test fails when a pass clears the mark (mutant M2), so the disable path is covered as well as the sweep:

```js
      assert.equal(restore().ok, true, "a pass with nothing to give back");
```

  Then append to the end of the file. Every helper exists (`withProviderJsonProfile`, `withAppliedPiProfile`, `withZcodeProfile`, `zcodeCliOriginal`, `withAppliedDefaultProfiles`, `codexWrittenRecordFile`).

```js
const themeOriginal = `${JSON.stringify({ theme: "dark" }, null, 2)}\n`;
const deletedDuringTakeover = {
  kilo: (run) => withProviderJsonProfile(run, { agent: "kilo", original: themeOriginal }),
  opencode: (run) => withProviderJsonProfile(run, { original: themeOriginal }),
  pi: (run) => withAppliedPiProfile(({ apply, piModels, profile }) => run({ apply, file: piModels, restore: () => restoreInactiveGlobalProfileConfigs([{ ...profile, enabled: false }]) })),
  zcode: (run) => withZcodeProfile(({ apply, files, restore }) => run({ apply, file: files.cli, restore }), { cli: zcodeCliOriginal })
};

for (const [agent, withProfile] of Object.entries(deletedDuringTakeover)) {
  test(`a ${agent} config the user deleted during the takeover comes back from its original`, { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
    await withProfile(async ({ apply, file, restore }) => {
      const original = readFileSync(file, "utf8");
      apply();
      rmSync(file);
      restore();
      assert.equal(existsSync(file), true, "the original comes back");
      assert.equal(readFileSync(file, "utf8"), original);
    });
  });

  test(`a ${agent} config deleted during a takeover whose record is lost or damaged comes back from its original`, { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
    for (const damage of [(record) => rmSync(path.dirname(record), { recursive: true }), (record) => writeFileSync(record, "{\"edited\":fal")]) {
      await withProfile(async ({ apply, file, restore }) => {
        const original = readFileSync(file, "utf8");
        apply();
        damage(codexWrittenRecordFile(file));
        rmSync(file);
        restore();
        assert.equal(existsSync(file), true, "the original comes back");
        assert.equal(readFileSync(file, "utf8"), original);
      });
    }
  });
}

test("a Codex config.toml deleted during a takeover whose record is lost or damaged comes back from its original", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = "model = \"gpt-5\"\n";
  for (const damage of [(record) => rmSync(path.dirname(record), { recursive: true }), (record) => writeFileSync(record, "{\"edited\":fal")]) {
    await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
      damage(codexWrittenRecordFile(fixture.codexConfigFile));
      rmSync(fixture.codexConfigFile);
      const profile = fixture.config.profile.profiles.find((item) => item.id === "default-codex");
      const statuses = restoreInactiveGlobalProfileConfigs([{ ...profile, enabled: false }]);
      assert.match(String(statuses[0]?.message), /was restored to what it was before LLMR/);
      assert.equal(readFileSync(fixture.codexConfigFile, "utf8"), original);
    }, ({ codexDir }) => {
      mkdirSync(codexDir, { recursive: true });
      writeFileSync(path.join(codexDir, "config.toml"), original);
    });
  }
});

test("a config given back by a restore made before LLM Router marked it comes back once, and the next delete stays", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = `${JSON.stringify({ theme: "dark" }, null, 2)}\n`;
  await withProviderJsonProfile(async ({ apply, file, restore }) => {
    apply();
    restore();
    rmSync(path.dirname(codexWrittenRecordFile(file)), { force: true, recursive: true });
    rmSync(file);
    restore();
    assert.equal(existsSync(file), true, "with nothing to say who deleted it, the original comes back");
    assert.equal(readFileSync(file, "utf8"), original);
    rmSync(file);
    assert.equal(restore().ok, true);
    assert.equal(existsSync(file), false, "the file the user deleted stays deleted");
  }, { original });
});

test("a mark that names another file does not leave a config deleted during the takeover absent", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore }) => {
    apply();
    writeFileSync(codexWrittenRecordFile(file), `${JSON.stringify({ file: path.join(path.dirname(file), "another.jsonc"), givenBack: true })}\n`);
    rmSync(file);
    restore();
    assert.equal(existsSync(file), true, "the original comes back");
    assert.equal(readFileSync(file, "utf8"), themeOriginal);
  }, { original: themeOriginal });
});
```

- [ ] **Step 2: Run it.** Expected (run, the audit's, on the state after Task GF1.2; the reviser's run, without the last test, had 442, 436 and 6): 443 tests, 436 pass, 7 fail. Five are the "record is lost or damaged" tests. The OpenCode, Kilo, Pi and ZCode ones fail on `the original comes back` with `false !== true`. The Codex one fails on the `match`, with `'undefined'` as the input: the sweep returned no status and left the file absent. The sixth is the "restore made before LLM Router marked it" test, on `with nothing to say who deleted it, the original comes back`, `false !== true`. The seventh, added by the audit, is the "mark that names another file" test, on `the original comes back`, `false !== true`: here the first draft's rule reads the planted file as no record. After Step 4 it passes because `isGivenBack` compares the mark's `file` field, and it fails again if that comparison is dropped (mutant M16). The four "deleted during the takeover" tests pass here and after: they guard the case the rule must never touch, for the four agents the PR's own tests did not cover. If any other test fails, stop and report.
- [ ] **Step 3: The mark.** Replace the body of `restoreGlobalConfigFile` after the call, and add the two functions below it:

```ts
  if (!options.keepLiveFile && !result.missingBackup && !isGivenBack(file)) {
    // In place of the record, in one write. Only a file that is there and has an original gets the mark: with neither mark nor record a missing file is unexplained, and its original comes back.
    if (options.stripBeforeSnapshot && (result.restored || result.stripped) && existsSync(file) && existsSync(originalBackupFilePath(file))) {
      writeGivenBackMarker(file);
    } else {
      clearCodexWrittenRecord(file);
    }
  }
  return result;
}

function writeGivenBackMarker(file: string): void {
  try {
    const recordFile = codexWrittenRecordFile(file);
    mkdirSync(path.dirname(recordFile), { recursive: true });
    writeFileAtomic(recordFile, `${JSON.stringify({ file: recordFileKey(file), givenBack: true }, null, 2)}\n`, { mode: privateFileMode });
  } catch {
    // The restore has already happened. Without the mark a later deletion is unexplained, and the original comes back.
    clearCodexWrittenRecord(file);
  }
}

// Not a record: `readCodexWrittenRecord` wants `edited` and `sha256`, so every reader of the record sees none.
function isGivenBack(file: string): boolean {
  const marker = readJsonObject(codexWrittenRecordFile(file));
  return marker.givenBack === true && marker.file === recordFileKey(file);
}
```

  The comment above the `if` that starts "Last, so a failure before it leaves the record" stays. A failed mark write clears the record instead, which is what the code did before, so a restore that finished is never reported as failed.
- [ ] **Step 4: The rule.** In `restoreGlobalConfigFileContent`, replace the first draft's comment and condition. The body stays for now and Task GF1.4 replaces it:

```ts
  // A finished restore marks the file as given back and an apply ends the mark. With the mark, the user deleted a file that was theirs again.
  if (snapshot && current === undefined && options.stripBeforeSnapshot && !options.keepLiveFile && isGivenBack(file)) {
    return { absent: true, changed: false, file, missingBackup: false, restored: false };
  }
```

- [ ] **Step 5: Two older tests fail by design.** Run the file: 443 tests, 441 pass, 2 fail (run, the audit's; the reviser's run had 442 and 440). `an apply records which Codex lines LLMR wrote, and every restore outcome clears the record` fails in its third case, `the original is written back`, with `true !== false`, and `a Codex config edited while LLMR had it keeps the edit and gets back the user's own root lines and profile table` fails with `true !== false`. Both assert that `written.json` does not exist after a restore of a file that had an original. It now exists and holds the mark. Add this helper above `readCodexWrittenRecord` in the test file, and in those two tests replace `existsSync(codexWrittenRecordFile(fixture.codexConfigFile))` with `holdsCodexWrittenRecord(fixture.codexConfigFile)` (lines 4530 and 6703 at `8de491f0`):

```js
// A restore that gave the file back leaves its mark where the record was.
function holdsCodexWrittenRecord(codexConfigFile) {
  const file = codexWrittenRecordFile(codexConfigFile);
  return existsSync(file) && "sha256" in JSON.parse(readFileSync(file, "utf8"));
}
```

- [ ] **Step 6: Run it again.** Expected (run, the audit's): 443 tests, 443 pass.
- [ ] **Step 7: Commit.** `fix(profiles): mark a config file a restore gave back, and restore one that went missing without the mark`

Not in this task: what happens to `<file>.llmr-original` when the rule fires (Task GF1.4). After this task alone the file stays absent across sweeps and comes back at the next switch-on and switch-off, as on `8de491f0`.

#### Task GF1.4: When the rule fires, LLM Router's copies leave the file's folder

**Files:**
- Modify: `packages/core/src/profiles/service.ts`: `globalManagedJsonWriter` (line 1635 at `8de491f0`), the `RestoreFileResult` type (line 3425), `restoredConfigMessage` (line 4166), the rule's body, and one new function above `saveConfigSafetyCopy` (line 4308)
- Test: `packages/core/test/integration/profiles/profile-service.test.mjs`: the OpenCode and Kilo test of Task GF1.1, and seven tests at the end

- [ ] **Step 1: The failing tests.** In the OpenCode and Kilo test of Task GF1.1, take `root` from the helper as well (`async ({ apply, file, restore, root }) =>`), and replace its last assertion, `assert.equal(readFileSync(`${file}.llmr-original`, "utf8"), original);`, with:

```js
      assert.deepEqual(readdirSync(root), [], "nothing a later restore could write back is left beside it");
      const copies = safetyCopies(file);
      assert.deepEqual(copies.map((copy) => readFileSync(copy, "utf8")), [original]);
      assert.equal(status.message, `${agent === "kilo" ? "Kilo CLI" : "OpenCode"} config was deleted after LLMR gave it back, so LLMR left it deleted. LLMR's copies of it are in ${path.dirname(copies[0])}. Profile is disabled.`);
      assert.equal(apply().ok, true);
      assert.equal(restore().ok, true);
      assert.equal(existsSync(file), false, "a later switch-on and switch-off does not bring it back");
```

  Then append to the end of the file. `safetyCopies`, `addProviderJsonMcp`, `userOpenCodeOriginal`, `userOpenCodeEdited`, `withAppliedWorkbuddyProfile`, `plantWorkbuddyConfig` and `modeTestSkip` exist in the file, and `themeOriginal` is from Task GF1.3.

```js
test("a backup beside a config the user deleted after a restore goes with the original, and neither comes back", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore, root }) => {
    apply();
    addProviderJsonMcp(file);
    apply({ model: "other-model" });
    restore();
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), userOpenCodeEdited);
    const beside = readdirSync(root).filter((entry) => entry.includes(".llmr-")).sort();
    assert.deepEqual(beside.map((entry) => entry.replace(/-backup-.*/, "-backup")), ["opencode.jsonc.llmr-backup", "opencode.jsonc.llmr-original"], "the restore came from a backup, which stays beside the file");
    const held = beside.map((entry) => readFileSync(path.join(root, entry), "utf8"));
    const before = safetyCopies(file);
    rmSync(file);
    restore();
    assert.deepEqual(readdirSync(root), []);
    const copies = safetyCopies(file).filter((copy) => !before.includes(copy)).map((copy) => readFileSync(copy, "utf8"));
    assert.deepEqual(copies.sort(), held.sort(), "one copy of the backup and one of the original");
    assert.deepEqual(copies.filter((copy) => copy.includes(providerJsonKey)), []);
    apply();
    restore();
    assert.equal(existsSync(file), false, "a later switch-on and switch-off does not bring it back");
  }, { original: userOpenCodeOriginal });
});

test("the copy of an original the user deleted outlives three later copies of the same file", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore }) => {
    apply();
    restore();
    rmSync(file);
    restore();
    for (let cycle = 0; cycle < 3; cycle += 1) {
      apply();
      writeFileSync(file, `${JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), cycle }, null, 2)}\n`);
      restore();
    }
    const copies = safetyCopies(file).map((copy) => readFileSync(copy, "utf8"));
    assert.equal(copies.length, 4, "three copies of the edited file, and the original");
    assert.equal(copies.includes(themeOriginal), true, "the original's copy is still there");
  }, { original: themeOriginal });
});

test("a Workbuddy config.toml the user deletes after a finished restore is not written back, and the sweep says nothing", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = "model = \"gpt-5\"\n";
  await withAppliedWorkbuddyProfile(async ({ profile, restore, workbuddyConfigFile }) => {
    await restore();
    assert.equal(readFileSync(workbuddyConfigFile, "utf8"), original);
    rmSync(workbuddyConfigFile);
    assert.deepEqual(restoreInactiveGlobalProfileConfigs([{ ...profile, enabled: false }]), []);
    assert.equal(existsSync(workbuddyConfigFile), false, "the file the user deleted stays deleted");
    assert.equal(existsSync(`${workbuddyConfigFile}.llmr-original`), false);
    assert.deepEqual(safetyCopies(workbuddyConfigFile).map((copy) => readFileSync(copy, "utf8")), [original]);
  }, plantWorkbuddyConfig(original));
});

test("a config deleted after an apply began over a given-back file comes back, even when that apply failed", { skip: modeTestSkip }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore, root }) => {
    apply();
    restore();
    chmodSync(root, 0o500);
    try {
      assert.equal(apply().ok, false);
    } finally {
      chmodSync(root, 0o700);
    }
    rmSync(file);
    restore();
    assert.equal(existsSync(file), true, "the original comes back");
    assert.equal(readFileSync(file, "utf8"), themeOriginal);
  }, { original: themeOriginal });
});

test("a config the user deleted keeps every copy beside it while LLM Router cannot save its own", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async (t) => {
  await withProviderJsonProfile(async ({ apply, file, restore, root }) => {
    apply();
    restore();
    rmSync(file);
    t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-29T00:00:00.000Z") });
    const copyInTheWay = path.join(path.dirname(codexWrittenRecordFile(file)), `${path.basename(file)}.llmr-original.llmr-backup-2026-11-29T00-00-00-000Z`);
    mkdirSync(copyInTheWay, { recursive: true });
    const failed = restore();
    assert.equal(failed.ok, false);
    assert.match(failed.message, /EISDIR/);
    assert.equal(readFileSync(`${file}.llmr-original`, "utf8"), themeOriginal);
    rmSync(copyInTheWay, { recursive: true });
    t.mock.timers.reset();
    assert.equal(restore().ok, true);
    assert.deepEqual(readdirSync(root), []);
    assert.deepEqual(safetyCopies(file).map((copy) => readFileSync(copy, "utf8")), [themeOriginal]);
  }, { original: themeOriginal });
});

test("a Claude Code settings.json deleted during a second takeover comes back from its original", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = "{\"permissions\":{\"allow\":[\"Bash(ls)\"]}}\n";
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
    const file = path.join(claudeDir, "settings.json");
    await recoverGlobalAgentProfile("default-claude-code");
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), JSON.parse(original));
    await applyProfileConfig(config);
    await replacePersistedAppConfig(config);
    assert.notDeepEqual(JSON.parse(readFileSync(file, "utf8")), JSON.parse(original));
    rmSync(file);
    await recoverGlobalAgentProfile("default-claude-code");
    assert.equal(existsSync(file), true, "the original comes back");
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), JSON.parse(original));
  }, ({ claudeDir }) => {
    mkdirSync(claudeDir, { recursive: true });
    writeFileSync(path.join(claudeDir, "settings.json"), original);
  });
});

test("a config the user deletes after a restore that stripped it keeps the copy of what it gave back, with three backups beside it", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore, root }) => {
    apply();
    for (let edit = 0; edit < 3; edit += 1) {
      writeFileSync(file, `${JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), [`setting${edit}`]: edit }, null, 2)}\n`);
      apply({ model: `model-${edit}` });
    }
    writeFileSync(file, `${JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), onlyHere: true }, null, 2)}\n`);
    assert.match(restore().message, /your own settings were kept/);
    assert.equal(readdirSync(root).filter((entry) => entry.includes(".llmr-backup-")).length, 3);
    rmSync(file);
    restore();
    assert.deepEqual(readdirSync(root), []);
    assert.equal(safetyCopies(file).filter((copy) => readFileSync(copy, "utf8").includes("\"onlyHere\": true")).length, 1, "the only copy of what the restore gave back");
  }, { original: themeOriginal });
});
```

- [ ] **Step 2: Run it.** Expected (run, the audit's, on the state after Task GF1.3; the reviser's run, without the two tests the audit added, had 448, 441 and 7): 450 tests, 442 pass, 8 fail.
  - The OpenCode and Kilo test: `nothing a later restore could write back is left beside it`, with `['opencode.jsonc.llmr-original']` (or `kilo.jsonc...`) where `[]` is expected.
  - `a backup beside a config ...`: the `deepEqual` with `[]`, where the folder still holds one `opencode.jsonc.llmr-backup-<time>` and `opencode.jsonc.llmr-original`.
  - `the copy of an original ...`: `three copies of the edited file, and the original`, `3 !== 4`.
  - The Workbuddy test: `true !== false` on the `existsSync` of `.llmr-original`. Its first three assertions pass here: the file stays deleted and the sweep is silent after Task GF1.3 already.
  - `a config deleted after an apply began ...`: `the original comes back`, `false !== true`.
  - `a config the user deleted keeps every copy ...`: `true !== false` on `failed.ok`, since nothing is saved yet and so nothing fails.
  - `a config the user deletes after a restore that stripped it ...`: the `deepEqual` with `[]`, where the folder still holds the three backups and the original. Its last assertion is the one that fails on the reviser's version of Step 5, which saved every backup: there 0 copies hold `"onlyHere": true` where 1 is expected (mutant M18).
  - The Claude Code test passes here and after. It fails only if the mark is ever written for an agent whose apply does not end it (mutant M11).
- [ ] **Step 3: The apply ends the mark before it writes the file.** In `globalManagedJsonWriter`, between the `source` line and the call to `writeGlobalManagedConfig`:

```ts
    // Before the file: from here on a missing file is not the user's deletion, whatever becomes of this apply.
    if (isGivenBack(file)) {
      clearCodexWrittenRecord(file);
    }
```

  Not unconditionally: a real record must survive to the `isAsWritten` check two lines below and to `writeConfigRecord`. Codex and Workbuddy need no line, because their record write comes before the file and replaces the mark.
- [ ] **Step 4: The result and the message.** Add one field to `RestoreFileResult`, after `file`:

```ts
  // The folder that holds LLMR's copies of a file the user deleted after a restore.
  leftDeleted?: string;
```

  And in `restoredConfigMessage`, after the `const name` line:

```ts
  if (result.leftDeleted) {
    // Switching the profile on does not undo this, so the message does not say it does.
    return `${name} config was deleted after LLMR gave it back, so LLMR left it deleted. LLMR's copies of it are in ${result.leftDeleted}.${staysDisabled ? " Profile is disabled." : ""}`;
  }
```

- [ ] **Step 5: The copies.** Replace the rule's body in `restoreGlobalConfigFileContent` with `return leaveDeleted(file, snapshot);`, and add the function above `saveConfigSafetyCopy`. `saveRemovedConfigCopy` and `backupFiles` are already imported from `backup-files`.

```ts
// What a restore could write back leaves the file's folder, so the next apply finds no original and the restore after it leaves the file absent.
function leaveDeleted(file: string, snapshot: { file: string }): RestoreFileResult {
  const original = originalBackupFilePath(file);
  const stateDir = path.dirname(codexWrittenRecordFile(file));
  // V-17's copy: the newest backup that holds something of the user's, the one this restore would have written back. Older ones would only push earlier safety copies out of the last three.
  if (snapshot.file !== original) {
    saveRemovedConfigCopy(stateDir, file, readFileSync(snapshot.file, "utf8"));
  }
  if (existsSync(original)) {
    // Under its own name, so the limit of three counts it apart from the later copies of the file, which would otherwise push it out.
    saveRemovedConfigCopy(stateDir, original, readFileSync(original, "utf8"));
  }
  // Only after the copies are saved, so a failed save leaves the restore to run again.
  for (const copy of [...backupFiles(file), original]) {
    rmSync(copy, { force: true });
  }
  // Last, so a failure midway repeats this at the next pass.
  clearCodexWrittenRecord(file);
  return { absent: true, changed: false, file, leftDeleted: stateDir, missingBackup: false, restored: false };
}
```

  `snapshot` is the one `findSnapshot()` returned two lines above: the newest backup that is not LLM Router's content, else the original. `changed: false` is what keeps every sweep silent: each one pushes a status only for `changed || missingBackup` (lines 3688 to 3805 at `8de491f0`). The reviser's version of this step saved every backup beside the file, oldest first; the audit's probe with three backups is why it saves one (see "When the rule fires").
- [ ] **Step 6: Run it again.** Expected (run, the audit's): 450 tests, 450 pass.
- [ ] **Step 7: Prove it with the mutants.** Each was run on the final state of the PR, Task GF1.5 included (run, the audit's, 2026-11-29): one change to `service.ts`, a build, the whole file of 452 tests, then the change undone. The reviser ran the list on the reviser's final state with the same verdicts, except M16, which survived there; the counts below are the audit's. Run at least the first seven.

| Mutant | Result | Fails |
| --- | --- | --- |
| M1 the mark is never written (the wrapper clears instead) | killed, 13 of 452 | every "deletes after a finished restore" test (OpenCode, Kilo, Pi, ZCode, Codex, Workbuddy), the backup test, the three-copies test, the cannot-save test, the stripped-with-three-backups test, the "before LLM Router marked it" test, both tests of Task GF1.5 |
| M2 a pass with nothing to give back clears the mark (`&& !isGivenBack(file)` removed) | killed, 5 | the OpenCode and Kilo test, the Codex sweep test, the Workbuddy test, the first test of Task GF1.5 |
| M3 the rule fires without the mark (`&& isGivenBack(file)` removed) | killed, 18 | every "deleted during the takeover" test, old and new, every "record is lost or damaged" test, the linked-folder test, the failed-apply test, the "before LLM Router marked it" test, the "mark that names another file" test |
| M3b the rule fires on "no record", the first draft's rule | killed, 8 | the five "record is lost or damaged" tests, the failed-apply test, the "before LLM Router marked it" test, the "mark that names another file" test |
| M4 the apply does not end the mark (Step 3's clear removed) | killed, 1 | `a config deleted after an apply began over a given-back file comes back, even when that apply failed` |
| M5a the copies are not saved before the removal | killed, 8 | the OpenCode and Kilo test, the backup test, the three-copies test, the Workbuddy test, the cannot-save test, both tests of Task GF1.5 |
| M5b only the original is saved, the backup is dropped | killed, 2 | the backup test, the second test of Task GF1.5 |
| M5c a save that throws does not stop the removal | killed, 1 | `a config the user deleted keeps every copy beside it while LLM Router cannot save its own` |
| M6 the original is saved in the shared name group (`saveRemovedConfigCopy(stateDir, original, ...)` becomes `(stateDir, file, ...)`) | killed, 2 | `the copy of an original the user deleted outlives three later copies of the same file`, and the cannot-save test |
| M7a the old `path.resolve` key, in `service.ts` only | killed, 53 | the new tests, and the older ones that find the record or the safety copies through the test helper's key |
| M7b the old key in `service.ts` and in the test helper | killed, 1 (the reviser's run; not repeated) | `a config deleted during a takeover comes back when the profile is switched off through a linked folder` |
| M8 the backups stay beside the file | killed, 3 | the backup test, the stripped-with-three-backups test, the second test of Task GF1.5 |
| M8b the original stays beside the file | killed, 8 | the OpenCode and Kilo test, the backup test, the Workbuddy test, the cannot-save test, the stripped-with-three-backups test, both tests of Task GF1.5 |
| M10 the rule's result says `changed: true`, so a sweep speaks | killed, 3 | the Pi, Codex and Workbuddy sweep tests, on their `deepEqual` with `[]` |
| M11 `options.stripBeforeSnapshot` taken off both the mark and the rule | killed, 1 | `a Claude Code settings.json deleted during a second takeover comes back from its original` |
| M12 no message of its own | killed, 2 | the OpenCode and Kilo test, on the message |
| M15 the mark only after a write-back, not after a strip | killed, 3 | the backup test, the stripped-with-three-backups test, the second test of Task GF1.5 |
| M16 the mark read without comparing its `file` field | killed, 1 | `a mark that names another file does not leave a config deleted during the takeover absent` (the audit's; the reviser's list had it surviving) |
| M18 every backup is saved, oldest first (the reviser's Step 5) | killed, 1 | `a config the user deletes after a restore that stripped it keeps the copy of what it gave back, with three backups beside it` |
| M9 the mark is not cleared after the rule fires | survived | equal in effect: with no snapshot left the mark does nothing. The next pass writes nothing over it, and the next apply ends it, through Task GF1.5's branch (nothing left to save) or the record write (scenario S9b). Only the content of `written.json` differs, which no user sees |
| M11b the flag taken off the rule only | survived | equal in effect: the mark is written only under the flag, and no agent without the flag restores a file an agent with it marked |
| M13, M14 the mark written without `<file>.llmr-original`, or for a missing file | survived | equal in effect: a restore that ends with no original, or with no file, has removed every backup (`forgetMissingOriginal`) or left none, so no snapshot is left for the rule, and an apply that finds such a mark only clears it |
| M17 `!options.keepLiveFile` taken off the rule | survived | equal today: only Claude Code's sweep sets it, and Claude Code has no mark |
| M19 a mark write that fails does not clear the record (the `catch` in `writeGivenBackMarker` emptied) | survived | equal in every failure constructed: a state folder that cannot be written also refuses the removal, and a directory at `written.json` makes both fail, so the record stays either way. Inferred, not run with a planted failure |

- [ ] **Step 8: The gate, then commit.** `npm run typecheck`, `rtk bypass npm run lint`, `npm run test:architecture` (not while another suite builds `.test-dist`), and `LLMR_TEST_GATEWAY_ENTRY="$PWD/node_modules/@the-next-ai/ai-gateway/bin/next-ai-gateway.js" npm run test:core`. The full gate was run once, on the final state of Tasks GF1.2 to GF1.6 (see Task GF1.6); at this commit the commit gate's typecheck, lint and architecture run is the check. Typecheck and lint pass at this commit (run, the audit's, with the reviser's Step 5 and again with this one). `fix(profiles): move LLM Router's copies of a config file the user deleted out of its folder`

Not in this task: anything in the list below.

#### Task GF1.5: A switch-on over a config the user deleted after a restore leaves it deleted

Added by the audit of 2026-11-29, on the owner's instruction that day to make the recommended fixes to the plan. He has not ruled on this task by name. It is recommended because without it the PR's headline fails in one plain sequence: restore, delete, switch the profile on before anything else saves, switch it off, and the original is back (the mutation reviewer's probe E4 for Codex, and the first test below for OpenCode, both run on the state after Task GF1.4). The rule of Task GF1.3 fires only in a restore pass, and no pass sees the missing file before the apply keeps the stale original. The reviser built the same rule outside the plan (`gf1-marker-with-apply-extension.patch`, 449 of 449 on the reviser's state); this task is that rule on the audited Task GF1.4, plus a second test.

**Files:**
- Modify: `packages/core/src/profiles/service.ts`: `applyCodexProfile` (above the record write, line 810 at `8de491f0`), the lines Task GF1.4 Step 3 added to `globalManagedJsonWriter`, and `leaveDeleted`
- Test: `packages/core/test/integration/profiles/profile-service.test.mjs`: two tests at the end

- [ ] **Step 1: The failing tests**, appended to the end of the file.

```js
test("a config the user deleted after a restore stays deleted when the profile is switched on before any other save", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore, root }) => {
    apply();
    restore();
    rmSync(file);
    assert.equal(apply().ok, true);
    assert.equal(restore().ok, true);
    assert.equal(existsSync(file), false, "the switch-off does not bring it back");
    assert.deepEqual(readdirSync(root), []);
    assert.deepEqual(safetyCopies(file).map((copy) => readFileSync(copy, "utf8")), [themeOriginal]);
  }, { original: themeOriginal });
  const original = "model = \"gpt-5\"\n";
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    await recoverGlobalAgentProfile("default-codex");
    rmSync(fixture.codexConfigFile);
    await applyProfileConfig(fixture.config);
    await replacePersistedAppConfig(fixture.config);
    await recoverGlobalAgentProfile("default-codex");
    assert.equal(existsSync(fixture.codexConfigFile), false, "the switch-off does not bring it back");
  }, ({ codexDir }) => {
    mkdirSync(codexDir, { recursive: true });
    writeFileSync(path.join(codexDir, "config.toml"), original);
  });
});

test("a backup beside a config the user deleted after a restore is copied when the profile is switched on before any other save", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore, root }) => {
    apply();
    addProviderJsonMcp(file);
    apply({ model: "other-model" });
    restore();
    const held = readdirSync(root).filter((entry) => entry.includes(".llmr-")).map((entry) => readFileSync(path.join(root, entry), "utf8"));
    assert.equal(held.length, 2, "a backup and the original");
    const before = safetyCopies(file);
    rmSync(file);
    assert.equal(apply().ok, true);
    const copies = safetyCopies(file).filter((copy) => !before.includes(copy)).map((copy) => readFileSync(copy, "utf8"));
    assert.deepEqual(copies.sort(), held.sort(), "one copy of the backup and one of the original");
    assert.equal(restore().ok, true);
    assert.equal(existsSync(file), false, "the switch-off does not bring it back");
  }, { original: userOpenCodeOriginal });
});
```

- [ ] **Step 2: Run it.** Expected (run, the audit's, on the state after Task GF1.4): 452 tests, 450 pass, 2 fail. The first on `the switch-off does not bring it back`, `true !== false`, in its OpenCode half. The second on `one copy of the backup and one of the original`, with `[]` as the actual list: nothing is copied at the switch-on. The first test's Codex half is reached only once its OpenCode half passes; it fails when Step 3's Codex lines are left out (mutant G2). If any other test fails, stop and report.
- [ ] **Step 3: The rule at switch-on.** In `globalManagedJsonWriter`, the three lines of Task GF1.4 Step 3 become:

```ts
    // Before the file: from here on a missing file is not the user's deletion, whatever becomes of this apply.
    if (isGivenBack(file)) {
      if (source === undefined) {
        // Deleted after the restore and before any pass saw it. Otherwise this apply keeps the stale original, and the next switch-off writes it back.
        leaveDeleted(file, originalSnapshotCandidate(file, matchers));
      } else {
        clearCodexWrittenRecord(file);
      }
    }
```

  In `applyCodexProfile`, directly above `if (recordsWrittenLines) {` and the record write:

```ts
    // As in `globalManagedJsonWriter`: a file deleted after the restore stays deleted.
    if (recordsWrittenLines && !existsSync(configFile) && isGivenBack(configFile)) {
      leaveDeleted(configFile, originalSnapshotCandidate(configFile, codexManagedContent(profile.agent, [providerId], configFile)));
    }
```

  `codexManagedContent(profile.agent, [providerId], configFile)` is what `writeGlobalCodexConfig` passes for the same file. The record write below ends the mark for Codex and Workbuddy, as before. Last, `leaveDeleted` takes a missing snapshot: its parameter becomes `snapshot: { file: string } | undefined`, and its first `if` becomes `if (snapshot && snapshot.file !== original) {`. An apply ignores the result: a person who switches a profile on did not ask for a restore, so nothing is said (V-16), and the switch-off after it says the file "was removed because it did not exist before LLMR".
- [ ] **Step 4: Run it again.** Expected (run, the audit's): 452 tests, 452 pass, and `npm run typecheck` passes.
- [ ] **Step 5: Prove it.** Each was run on the final state (run, the audit's), as in Task GF1.4 Step 7.

| Mutant | Result | Fails |
| --- | --- | --- |
| G1 the JSON writer's branch removed (back to Task GF1.4 Step 3) | killed, 2 | both tests above |
| G2 the Codex lines removed | killed, 1 | the first test, in its Codex half |
| G3 the JSON writer leaves the file deleted even when it is there | killed, 3 | `the copy of an original the user deleted outlives three later copies of the same file`, `a config deleted after an apply began over a given-back file comes back, even when that apply failed`, and an older test, `profile service restores between-session user edits after many takeover rewrites prune old backups` |
| G4 the Codex lines without the missing-file check | killed, 1 | an older test, `seven launches and quits leave the user's Codex config as it was, with no token and no repeated backup beside it` |
| G5 no snapshot passed at switch-on, so the backup is not copied | killed, 1 | the second test above |

- [ ] **Step 6: What was attacked** (run, the audit's, throwaway probes on the final state; scenarios S11 to S13 above). A file deleted during a live takeover and then applied again, with or without an earlier finished restore, comes back at the switch-off: the record is there, not the mark, so this rule does not fire. A second OpenCode profile on the same file, switched on after the delete, starts a takeover with no original, and its switch-off leaves the file absent. A switch-on whose copy cannot be saved fails and writes nothing; the next pass leaves the file deleted and saves the copy. ZCode and Pi, deleted after a restore and switched on, stay absent at the switch-off. A crash inside this rule leaves either the state of scenario S9b or S9c, which the next pass or apply finishes, or, after the copies are removed and before the file is written, no mark, no record and no original, which is the user's deletion with nothing left to bring back (inferred from the order of the writes, not run). The worst case is S12: it needs a mark over a live takeover, which only S9d's double failure leaves. Not run: Workbuddy's switch-on, and a crash at each point.
- [ ] **Step 7: The gate, then commit.** As Task GF1.4 Step 8. `fix(profiles): a switch-on over a config the user deleted after a restore leaves it deleted`

**What removing this task would take.** Drop its commit: its two tests, the six lines that replace one in `globalManagedJsonWriter`, the four in `applyCodexProfile`, and the two changed lines of `leaveDeleted`. The file then has 450 tests. The headline's "also when the switch-on comes before any other save" goes, the first limit below comes back as an open finding, and Task GF1.6's sentence says "stays deleted after the next save" in place of "also when you switch the profile on and off again".

#### Task GF1.6: The docs paragraph, and the gate

Added by the audit of 2026-11-29: what a user sees changes (the file stays absent, the copies move to LLM Router's folder, a new message), and `profiles.md` says only that a switch-off "puts back the copy it saved before the takeover".

**Files:**
- Modify: `docs/src/content/docs/en/configuration/profiles.md`

- [ ] **Step 1: The paragraph**, as its own paragraph after the one that starts "Switching a System default OpenCode or Kilo CLI profile off gives its config file back too" and before the one that starts "When LLMR writes an agent's main config file":

```md
If you delete a Codex, Workbuddy `config.toml`, OpenCode, Kilo CLI, Pi or ZCode config file after LLMR gave it back, it stays deleted, also when you switch the profile on and off again. LLMR moves its copies of the file from beside it into its own folder, with the profile's key blanked: the `.llmr-original` and the newest `.llmr-backup-<time>`. It keeps the last three copies of each name there, and the message names the folder. A file that goes missing while the profile is on still comes back when you switch the profile off.
```

  Read against the code, not built: nobody ran the docs build. The Codex side-file case of the limits below is not in it, since it is a fault to fix, not a behaviour to document.
- [ ] **Step 2: The gate**, on the final state of the PR: `npm run typecheck`, `rtk bypass npm run lint`, `npm run test:architecture` alone, and `LLMR_TEST_GATEWAY_ENTRY="$PWD/node_modules/@the-next-ai/ai-gateway/bin/next-ai-gateway.js" npm run test:core`. Expected (run, the audit's, once, 2026-11-29): typecheck and lint exit 0, the architecture tests 226 of 226, core 2677 tests, 2661 pass, 0 fail, 16 skipped (the reviser's, without Tasks GF1.5 and GF1.6 and the audit's three tests: 2673 and 2657).
- [ ] **Step 3: Commit.** `docs(profiles): a config file deleted after LLMR gave it back stays deleted`

**Tests of the first draft that change, and why.**

- The OpenCode and Kilo test (two tests from one loop): one line added in Task GF1.3, and in Task GF1.4 its last assertion, that `.llmr-original` stays beside the file, becomes the opposite, with the copy's content, the exact message, and a switch-on and switch-off.
- The two older Codex tests of Task GF1.3 Step 5, and the helper `codexRecordedPath` in Task GF1.2.
- The first draft's Pi, ZCode, Codex, Claude Code and Codex-takeover tests are unchanged. The marker prototype changed the Pi and Codex sweep tests to expect one status. Here the sweep stays silent, so they still assert `[]`.

**Limits and findings. None of these is built, except the first, which is now Task GF1.5.**

- **Delete, then switch on before anything else saves: built as Task GF1.5.** The rule fires in a restore pass, so without that task an apply that comes first keeps the stale `.llmr-original`, its record replaces the mark, and the next switch-off writes the original back (run, the mutation reviewer's probe E4 for Codex and the reviser's test for OpenCode; run again by the audit on the state after Task GF1.4). The reviser built the fix outside the plan and left it for the owner's word. The audit added it as a task on his instruction of 2026-11-29 to make recommended fixes; he has not ruled on it by name, and the task says what removing it would take.
- **A Codex `config.toml` that a sweep gave back can come back as a new file after the delete** (run, the audit's probe). A sweep restores `config.toml` and writes the mark, but leaves the profile's side files (`llm-router.config.toml` and its `.llmr-original-missing`, the model catalog). When the user then deletes `config.toml` and the disable path runs (**Restore original settings**), the rule leaves it deleted and then `restoreDisabledCodexProfile`'s side-file step finds the user's `[profiles.llm-router]` table in the side file and writes a new `config.toml` holding only that table, with the message "Codex config now holds only your own profile settings, which LLMR had moved to llm-router.config.toml." After a disable path that gave the file back, the side files are already gone and the file stays absent (run). `main` writes the whole original back in the same sequence. A fix would pass the rule's result to the side-file step so it saves that table as a copy and writes no file; it touches `restoreDisabledCodexProfile` and is not built. It needs the owner's word.
- **Two ZCode profiles on one config** still get the three wrong messages of scenario S5. `restoreDisabledZcodeProfile` has no `enabledOwnerOfFile` check, and the second profile's restore clears the first one's record. The file is now restored correctly. ZCode work is deferred by the owner.
- **The worst case, scenario S9d:** a mark that outlives an apply. `clearCodexWrittenRecord` swallows its error, so if the clear of Task GF1.4 Step 3 fails and the record write after the file fails too, a takeover runs under a mark. A file deleted during that takeover stays absent and its original goes to the state folder; with Task GF1.5 the same happens at the next switch-on (scenario S12). Codex and Workbuddy cannot reach it: their record write throws before the file is touched (`when the record cannot be written the Codex config is left as it was`, an existing test).
- **An apply that fails after it ended the mark** leaves no mark and no record, so a file deleted after that comes back once (the failed-apply test pins this). It is the safe direction of the same trade. With Task GF1.5, a switch-on over a deleted file fails outright when LLM Router cannot save its copy (scenario S13), and the next pass finishes the rule.
- **More than three backups beside the file** (run, the audit's probe, five backups beside a config). The reviser's Step 5 saved all five and the prune of the same pass removed the two oldest copies, and the safety copy saved earlier in the file's group with them. In that run nothing unique was lost, but with three backups and a restore that stripped the file, the only copy of what the user had added during the takeover went (see "When the rule fires"). Now one backup is saved, as V-17 says, and the older backups are removed without a copy. They hold earlier states of the user's file that the newest backup, or the strip's safety copy, supersedes. The original is never among them.
- **The original's own group holds three** (run, the audit's probe, five rounds of takeover, restore and delete on one file). The originals kept after each round were 1, then 1 and 2, then 1 to 3, then 2 to 4, then 3 to 5: the fourth round pushes the first out. That is V-7's "last three per file" applied to the original's own name, which is what the owner chose on 2026-11-29. The repeated save of scenario S9c counts as a round.
- **The copies are not byte copies.** They are read and written as text with LLM Router's token blanked, as every V-7 copy is.
- **A folder that does not exist yet** has no real path, so `recordFileKey` falls back to `path.resolve`, which differs from the real path when the home path holds a link (macOS's temp folder does). No record or mark that matters is ever written under the fallback (read and run, the audit's): the mark needs the file to exist, OpenCode, Kilo, Pi and ZCode write the record after the file, and Codex and Workbuddy write the model catalog into the same folder before the record. A Codex profile applied under a linked home with no `.codex` folder wrote one record, under the real path, and its restore gave the same result as on `8de491f0` (run). If the user deletes the whole folder after a restore, the mark is not found under the fallback key; the snapshot went with the folder, so nothing is written back, and the next apply's record replaces the mark under the real key. Not changed.
- **Workbuddy's `models.json`** is unchanged and still comes back (run, the reviser's, above).
- **Not run:** Windows (the lower-cased key, permission bits), two processes at once, the real app, and the docs build of Task GF1.6.

---

### PR GF2: The Claude login provider is not offered as a routing, virtual-model or ToolHub model target (F-GATEWAY-16, GATE E-4). **Review-gated**

- [ ] **Depends on:** nothing. Branch `fix/routing-claude-login-target` from `main`. **Built and merged:** PR 216, head `4dbd0433`, merged as `2db9ab9f` on 2026-11-29.

**Built, 2026-11-29.** PR 216 is the record of what was built, and its review round changed it from this text. The steps below are left as they were written. What differs (read at `2db9ab9f`): the warning's helper is `routingRewriteClaudeLoginProviderName` and returns the matched provider's name, not a boolean; it reads a space before the slash as core does (the provider part is trimmed before the match); it fires only for a `set` rewrite, as core takes the routed model only from one, where this text's version skipped only `delete`; the docs paragraph says "as a Fusion base or vision model" where Step 6 says "as a Fusion model"; and the test file has 6 tests where this text has 4. The review's mutation run left five survivors, and each now has a check that fails under it (the Routing page, the rule dialog and the Fusion dialog not passing the provider plugins, the Fusion default from a profile, and a warning that matched the name anywhere in the value); a sixth test renders the ToolHub page and checks that the picker is handed the filtered list, the wiring Step 5 of Task GF2.3 says no test covered (PR 216's review comment; not re-run here). F-GATEWAY-16 closes with it.
- [ ] **Files:** `packages/ui/src/pages/home/shared/providers.ts`, `packages/ui/src/pages/home/shared/virtual-models.ts`, `packages/ui/src/pages/home/components/routing.tsx`, `packages/ui/src/pages/home/components/virtual-models.tsx`, `packages/ui/src/pages/home/components/settings.tsx`, `packages/ui/src/pages/home/App.tsx`, `packages/ui/test/component/routing-claude-login.test.tsx` (new), `docs/src/content/docs/en/configuration/routing.md`.
- [ ] **The one change:** `createRouteModelOptions` and the ToolHub resolver model picker leave the Claude login provider out, and the rule dialog says so when a typed model rewrite names it.
- [ ] **Result you see:** with a Claude Code API provider on, the two **Fallback target** pickers on the Routing page and the model pickers of the Fusion dialog list every other provider's models and none of its, and so does **Resolver model** under Settings, ToolHub. A rule whose `request.body.model` rewrite is typed as `Claude Code API/claude-sonnet-5` shows one line under its rewrite rows, which says every request the rule sends there is refused.
- [ ] **Unit:** `node build/test.mjs ui && node --test .test-dist/ui/test/component/routing-claude-login.test.js`. Expected: 4 tests, 4 pass. Then `npm run test:ui` (352 of 352 with this PR, run, the reviser's, on `4592c1b4`) and the full gate.
- [ ] **Live:** the owner's look, since this changes what he sees. In the app with a Claude Code API provider on: Routing, **Default on failure**, **Fallback targets**, open **Fallback target**. Pass: no `Claude Code API/...` entry. Then **Add**, type `Claude Code API/claude-sonnet-5` as the value of the `request.body.model` row. Pass: the warning line appears, and goes when the value is cleared. Then Settings, ToolHub, with ToolHub on, open **Resolver model**. Pass: no `Claude Code API` provider in the list. Not run by me: it needs the app, and I looked at nothing in a window.
- [ ] **Perf:** none: one more predicate per provider in a memo, in three places.

**What is there today** (read, mine, except where marked run). Every line number in this PR was read at `487592a3`; the audit read each again at `80f8a18d` and found them unchanged, since the commit between the two changes only docs.

- `createRouteModelOptions` (`shared/providers.ts` line 199) lists every enabled provider's models and has no filter. Its four callers: `RouterFallbackControl` (`components/routing.tsx` line 207, used by the page-level control at line 74 and by the rule dialog at line 689), `VirtualModelDialog` (`components/virtual-models.tsx` line 294), and two defaults in `shared/virtual-models.ts` (lines 53 and 110), which pick the first option as a new Fusion profile's model. So on `main` a new Fusion profile can default to a login provider's model when that provider is first in the list.
- `isClaudeLoginProvider` (same file, line 954) is the UI's copy of core's rule and needs `config.providerPlugins`. The profile form already uses it and already has the sentence this PR echoes (`components/profiles.tsx` lines 752 to 755 and 935).
- `routeTargetOptions` (line 213) puts a saved value that is not among the options at the top of the list. It is not changed, so a fallback target saved before this PR stays visible and selected. The same holds for a Fusion profile's saved model.
- `AddRoutingRuleDialog` has a second render site, the profile form's rule dialog (`components/profiles.tsx` line 1284). It gets no `providerPlugins` and is left as it is on purpose: its `providers` are already the profile's own list from `profileModelProviders` (lines 748 to 751), which holds the login provider only for a Claude Code profile with the login on, the one caller that may use it (read, audit). The new prop is optional, so that site still type-checks.
- The rule dialog's rewrite value is a plain `Input` (`components/routing.tsx` lines 661 to 666). Nothing checks what is typed.
- A `<select>` renders its options in `renderToStaticMarkup` (run, mine), so the picker's content can be asserted without a browser. The dialog renders in static markup too (run, mine).

**What a target on the login provider does today** (run, the research of the second round: a real gateway child under the test harness's isolated home, eight scenarios; the table is in the research note). No rule and no fallback reaches the login provider with a request that works. A virtual model whose base model is the login provider was not run. A request that carries the login is routed straight to the provider before any rule runs, and a request that reaches the rules carries no login and is refused.

- A rule that rewrites the model to the login provider, written by name, by id or as a bare model id that only that provider lists: 400.
- A fallback target on the login provider, when the first provider answers 500: 400 after a 1 s retry delay.
- A rule to the login provider with a working provider in the fallback chain: 200 after a 1 s delay on every request. The rule never applies and nothing says so.
- A request from a Claude Code profile in login mode, with a matching rule present: 200, the rule is bypassed.

So the first draft's reason for not blocking the save, "a rule that matches only that profile's requests is a valid rule", was false: that profile's requests do not reach the rule. The save is still not blocked, on the owner's word of 2026-11-28. The profile form warns and does not block either (`components/profiles.tsx` line 935).

**The ToolHub model picker, Task GF2.3.** `components/settings.tsx` line 738 is a `ModelSelector` fed `providers` directly. It does not go through `createRouteModelOptions`. A pick there stores the provider's address, the placeholder key `llmr-local-agent-login` and the model, not a route, so ToolHub's model call cannot work: through the gateway it is refused as above, and sent directly it carries the placeholder key. ToolHub then falls back to local matching with no message, or fails when that finds nothing (read, the research's, `toolhub-mcp.ts` line 485; not run). `ModelSelector`'s other callers are the nine pickers of the profile form, which list the login provider on purpose (read, the research's).

**Not covered, register row F-GATEWAY-31:** the rule list's **Request action** column and a script rule's returned model can still name the login provider with no warning, a fallback target saved earlier still shows with none, and a hand-edited config is checked by nothing. Core resolves a target by the provider's name, its id, the `provider` field, the runtime id and a bare model id (read, the research's, `routing/model-registry.ts` lines 25 and 242; run for the id and the bare model). The UI's warning matches the name only, and core's resolver cannot go into the browser bundle. The owner's answer of 2026-11-28: the check belongs in core's routing compile, as its own task after this PR, and name-only matching stays a stated limit here.

#### Task GF2.1: The filter

**Files:**
- Modify: `packages/ui/src/pages/home/shared/providers.ts`, `shared/virtual-models.ts`, `components/routing.tsx`, `components/virtual-models.tsx`, `App.tsx`
- Create: `packages/ui/test/component/routing-claude-login.test.tsx`

- [ ] **Step 1: The failing tests**, as the new file.

```tsx
import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { GatewayProviderConfig } from "@llmr/core/contracts/app.ts";
import { RouterFallbackControl } from "@llmr/ui/pages/home/components/routing.tsx";
import { createRouteModelOptions } from "@llmr/ui/pages/home/shared/providers.ts";
import { createVirtualModelDraft } from "@llmr/ui/pages/home/shared/virtual-models.ts";
import { appConfigFixture } from "../fixtures/index.ts";

const providers: GatewayProviderConfig[] = [
  { api_key: "llmr-local-agent-login", models: ["claude-sonnet-5"], name: "Claude Code API" },
  { models: ["first-model"], name: "Fixture" }
];
const providerPlugins = [{ key: "llmr-local-agent-claude-code-api-claude-code-oauth", providerName: "Claude Code API" }];

test("the Claude login provider is not offered as a routing or virtual-model target", () => {
  assert.deepEqual(createRouteModelOptions(providers, providerPlugins).map((option) => option.value), ["Fixture/first-model"]);
  assert.deepEqual(createRouteModelOptions(providers, []).map((option) => option.value), ["Claude Code API/claude-sonnet-5", "Fixture/first-model"]);
  const config = { ...appConfigFixture(), Providers: providers, providerPlugins };
  assert.equal(createVirtualModelDraft(config).fixedModel, "Fixture/first-model");
});

test("the fallback picker leaves the Claude login provider out", () => {
  const picker = (plugins: unknown[]) => renderToStaticMarkup(
    <RouterFallbackControl fallback={{ mode: "model-chain", models: [], retryCount: 0 }} label="Default on failure" onChange={() => undefined} providerPlugins={plugins} providers={providers} />
  );
  assert.match(picker(providerPlugins), /Fixture\/first-model/);
  assert.doesNotMatch(picker(providerPlugins), /Claude Code API/);
});
```

- [ ] **Step 2: Run it.** `node build/test.mjs ui && node --test .test-dist/ui/test/component/routing-claude-login.test.js`. Expected (run, mine, on `487592a3`): 2 tests, 2 fail. The first on its first `deepEqual`, where the actual list also holds `'Claude Code API/claude-sonnet-5'`. The second on `doesNotMatch`, with the whole markup in the message. The build passes on `main` although the function takes one argument, because the test build does not type-check: `npm run typecheck` would fail on this file until Step 3.
- [ ] **Step 3: The filter**, in `shared/providers.ts`. `isClaudeLoginProvider` is in the same file.

```ts
// A request reaches the Claude login provider only from a Claude Code profile in login mode, so it is never offered as a target.
export function createRouteModelOptions(providers: GatewayProviderConfig[], providerPlugins?: unknown[]): Array<{ label: string; value: string }> {
  return providers.flatMap((provider) => {
    if (!isGatewayProviderEnabled(provider) || !provider.name || !Array.isArray(provider.models) || isClaudeLoginProvider(provider, providerPlugins)) {
      return [];
    }
```

- [ ] **Step 4: The callers.**
  - `shared/virtual-models.ts` line 53: `createRouteModelOptions(config.Providers, config.providerPlugins)[0]`. Line 110: `createRouteModelOptions(config?.Providers ?? [], config?.providerPlugins)`.
  - `components/routing.tsx`, `RouterFallbackControl`: a prop `providerPlugins?: unknown[]` (destructured and typed, in alphabetical place before `providers`), and `useMemo(() => createRouteModelOptions(providers, providerPlugins), [providerPlugins, providers])`.
  - `RoutingView` passes `providerPlugins={config.providerPlugins}` to its `RouterFallbackControl` (line 74).
  - `AddRoutingRuleDialog`: the same new prop, passed on to its `RouterFallbackControl` (line 689).
  - `components/virtual-models.tsx`, `VirtualModelDialog`: the same new prop, and `useMemo(() => createRouteModelOptions(providers, providerPlugins), [providerPlugins, providers])`.
  - `App.tsx`: `providerPlugins: draftConfig.providerPlugins,` above `providers: draftConfig.Providers` in the `routingUpsert` props (line 3559) and in the `virtualModelUpsert` props (line 3623).
- [ ] **Step 5: Run it again.** Expected (run, mine): 2 tests, 2 pass. `npm run typecheck` passes (run, audit, with this task alone in place, so the commit gate is green between the two tasks).
- [ ] **Step 6: Commit.** `fix(ui): leave the Claude login provider out of routing and virtual-model targets`

#### Task GF2.2: The warning on a typed rewrite

**Files:**
- Modify: `packages/ui/src/pages/home/shared/providers.ts`, `components/routing.tsx`, `packages/ui/test/component/routing-claude-login.test.tsx`

- [ ] **Step 1: The failing test.** In the test file, the import lines become

```tsx
import { AddRoutingRuleDialog, RouterFallbackControl } from "@llmr/ui/pages/home/components/routing.tsx";
import { createRouteModelOptions, createRoutingRuleDraft } from "@llmr/ui/pages/home/shared/providers.ts";
```

  The test reaches the new function only through the dialog, so the file builds before Step 3 and the red is the missing line, not a missing export.

  a constant goes under `providerPlugins`

```tsx
const warning = /This rule sends requests to a Claude Code API model, and each one is refused\./;
```

  and this test goes at the end:

```tsx
test("a typed model rewrite that names the Claude login provider is warned about", () => {
  const dialog = (value: string, { key = "request.body.model", operation = "set", plugins = providerPlugins }: { key?: string; operation?: "delete" | "set"; plugins?: unknown[] } = {}) => {
    const draft = createRoutingRuleDraft();
    return renderToStaticMarkup(
      <AddRoutingRuleDialog canSubmit draft={{ ...draft, rewrites: [{ ...draft.rewrites[0], key, operation, value }] }} mode="add" onChange={() => undefined} onClose={() => undefined} onSubmit={() => undefined} providerPlugins={plugins} providers={providers} />
    );
  };
  assert.match(dialog("Claude Code API/claude-sonnet-5"), warning);
  assert.match(dialog("claude code api,claude-sonnet-5"), warning);
  assert.doesNotMatch(dialog("Fixture/first-model"), warning);
  assert.doesNotMatch(dialog("Claude Code API/claude-sonnet-5", { key: "request.body.metadata" }), warning);
  assert.doesNotMatch(dialog("Claude Code API/claude-sonnet-5", { operation: "delete" }), warning);
  assert.doesNotMatch(dialog("Claude Code API/claude-sonnet-5", { plugins: [] }), warning);
});
```

- [ ] **Step 2: Run it.** Expected (run, audit, on top of Task GF2.1): the file builds, 3 tests, 2 pass, 1 fail, the new one, on its first `assert.match`: `The input did not match the regular expression /This rule sends requests to a Claude Code API model, and each one is refused\./`, followed by the whole markup. The audit ran this red with the first draft's pattern, and the reviser ran it with this one, with the line of Step 4 taken out and the function left in. The drafter's first version of this test imported the function and failed the build instead (`No matching export ... for import "routingRewritesNameClaudeLogin"`), which proves nothing about the dialog.
- [ ] **Step 3: The function**, in `shared/providers.ts`, above `routeTargetOptions`. `RoutingRewriteDraftRow` and `normalizeProviderModelSelector` are already imported there.

```ts
export function routingRewritesNameClaudeLogin(
  rewrites: Array<Pick<RoutingRewriteDraftRow, "key" | "operation" | "value">>,
  providers: GatewayProviderConfig[],
  providerPlugins: unknown[] | undefined
): boolean {
  const names = providers.filter((provider) => isClaudeLoginProvider(provider, providerPlugins)).map((provider) => `${provider.name.toLowerCase()}/`);
  return rewrites.some((rewrite) =>
    rewrite.operation !== "delete" &&
    rewrite.key.trim() === "request.body.model" &&
    names.some((name) => normalizeProviderModelSelector(rewrite.value).toLowerCase().startsWith(name))
  );
}
```

  It matches the provider's name only. Core also matches a login provider by its id (`isClaudeLoginProvider`'s own comment says the UI matches less). A value typed with the provider's id and not its name gets no warning. That limit stays.
- [ ] **Step 4: The line**, in `AddRoutingRuleDialog`, directly above the `<Button onClick={addRewrite}` that ends the rewrite rows. Add `routingRewritesNameClaudeLogin` to the import list from `"../shared/index"`, in alphabetical place after `RouteTargetControl`.

```tsx
                {routingRewritesNameClaudeLogin(draft.rewrites, providers, providerPlugins) ? (
                  <p className="text-xs text-muted-foreground">This rule sends requests to a Claude Code API model, and each one is refused. Only a Claude Code profile with Sign in with my Claude login on can use that provider, and its requests go there before any routing rule runs.</p>
                ) : null}
```

  The wording says what the wire runs above show: no request such a rule sends can work. The first draft's line said such requests "work only from a Claude Code profile" with the login on, which reads as if a rule could send that profile's requests there. It cannot. The save is not blocked, on the owner's word of 2026-11-28, as the profile form's own line warns and does not block (`components/profiles.tsx` line 936). A rule whose target is typed with the provider's id, or as a bare model id, gets no warning and the same refusal: that is F-GATEWAY-31's.
- [ ] **Step 5: Run it again.** Expected (run, audit, with the first draft's wording; run again by the reviser with this wording and Task GF2.3 in place, 4 of 4): 3 tests, 3 pass, and `npm run typecheck` passes. One mutant was run: with `rewrite.operation !== "delete" &&` replaced by `true &&`, the test fails on the `delete` case. Put it back.
- [ ] **Step 6: The gate, then commit.** `fix(ui): warn when a routing rule's typed model names the Claude login provider`

#### Task GF2.3: The ToolHub resolver model picker, and the docs sentence

Added by the revision of 2026-11-28 and prototyped by the reviser on `4592c1b4`, on top of Tasks GF2.1 and GF2.2. Not audited by a second model.

**Files:**
- Modify: `packages/ui/src/pages/home/shared/providers.ts`, `packages/ui/src/pages/home/components/settings.tsx`, `packages/ui/test/component/routing-claude-login.test.tsx`, `docs/src/content/docs/en/configuration/routing.md`

`ModelSelector` renders its list only while it is open, and it starts closed (`components/model-selector.tsx`, read). The UI tests render static markup, so no test can open it. The filter is therefore a function of its own, and the test reaches the page only for what a closed picker shows: the saved value.

- [ ] **Step 1: The failing test.** In the test file, two imports are added and one changes, each in alphabetical place:

```tsx
import { ToolHubSettingsPage } from "@llmr/ui/pages/home/components/settings.tsx";
import { appCopy } from "@llmr/ui/pages/home/shared/i18n.tsx";
import { createRouteModelOptions, createRoutingRuleDraft, withoutClaudeLoginProviders } from "@llmr/ui/pages/home/shared/providers.ts";
```

  and this test goes at the end:

```tsx
test("the ToolHub resolver model picker is fed no Claude login provider, and a saved model of one stays on show", () => {
  assert.deepEqual(withoutClaudeLoginProviders(providers, providerPlugins).map((provider) => provider.name), ["Fixture"]);
  assert.deepEqual(withoutClaudeLoginProviders(providers, []).map((provider) => provider.name), ["Claude Code API", "Fixture"]);
  const toolHub = { browserAutomation: false, enabled: true, llm: { apiKey: "llmr-local-agent-login", baseUrl: "", model: "claude-sonnet-5" }, maxTools: 10, mcpServers: [], requestTimeoutMs: 60000 };
  const page = renderToStaticMarkup(
    <ToolHubSettingsPage copy={appCopy} onChange={() => undefined} providerPlugins={providerPlugins} providers={providers} toolHub={toolHub} />
  );
  assert.match(page, /Claude Code API\/claude-sonnet-5/);
});
```

- [ ] **Step 2: Run it.** `node build/test.mjs ui && node --test .test-dist/ui/test/component/routing-claude-login.test.js`. Expected (run, the reviser's): the build fails with two errors, `No matching export in "packages/ui/src/pages/home/components/settings.tsx" for import "ToolHubSettingsPage"` and `No matching export in "packages/ui/src/pages/home/shared/providers.ts" for import "withoutClaudeLoginProviders"`. This red is a missing export and not a failed assertion, which the audit faulted in Task GF2.2. Here there is no rendered line to assert on before the change: the page is not exported and a closed picker shows no list. Step 5's mutants are what show the assertions can fail.
- [ ] **Step 3: The function**, in `shared/providers.ts`, directly above `providerNameSlug`, which follows `isClaudeLoginProvider`:

```ts
export function withoutClaudeLoginProviders(providers: GatewayProviderConfig[], providerPlugins: unknown[] | undefined): GatewayProviderConfig[] {
  return providers.filter((provider) => !isClaudeLoginProvider(provider, providerPlugins));
}
```

- [ ] **Step 4: The page**, in `components/settings.tsx`. `App.tsx` needs no change: `AppSettingsDialog` already takes `config`.
  - Add `withoutClaudeLoginProviders` to the import list from `"../shared/index"`, in the last line, between `uniqueStrings` and `X`.
  - `AppSettingsDialog` passes `providerPlugins={config.providerPlugins}` to `ToolHubSettingsPage`, between `onChange` and `providers` (line 154).
  - `ToolHubSettingsPage` (line 591) becomes `export function`, takes a prop `providerPlugins?: unknown[]` (destructured and typed, before `providers`), and gains as its first line

```tsx
  const modelProviders = useMemo(() => withoutClaudeLoginProviders(providers, providerPlugins), [providerPlugins, providers]);
```

  - The `ModelSelector` (line 738) takes `providers={modelProviders}`.
  - Nothing else changes. `selectedToolHubProviderModelValue` and `selectProviderModel` keep reading `providers`, so a model of the login provider saved before this PR is still shown with its provider's name and can be cleared or replaced.
- [ ] **Step 5: Run it again.** Expected (run, the reviser's): 4 tests, 4 pass, `npm run typecheck` and `rtk bypass npm run lint` pass, and `npm run test:ui` gives 352 of 352. Three mutants were run. With the function's filter replaced by `providers.filter(() => true)`, the new test fails on its first `deepEqual`, where the actual list is `[ 'Claude Code API', 'Fixture' ]`. With `selectedToolHubProviderModelValue` fed `modelProviders`, it fails on `assert.match`: the saved model is shown without its provider. With the `ModelSelector` fed `providers` again, every test passes: **no test fails when the page does not use the function.** That is the limit of a test that cannot open the picker, and the owner's look in the Live box is its only check. Put each back.
- [ ] **Step 6: The docs sentence**, in `docs/src/content/docs/en/configuration/routing.md`, as its own paragraph after the paragraph that starts "Use **Retry** for transient timeout" (line 484). Read, not built: nobody ran the docs build.

```md
A Claude Code API provider, the one that forwards your Claude login, is not offered as a fallback target, as a Fusion model or as the ToolHub resolver model. Only a Claude Code profile with **Sign in with my Claude login** on can use it, and its requests go there before any routing rule runs. A request that a rule or a fallback sends there is refused.
```

  Then `cd docs && npm ci && npm run build`. Expected: the page count the build prints on `main`, and `Complete!`. The repo's rule asks for a browser look at a docs change: one paragraph of plain Markdown, looked at on the built page.
- [ ] **Step 7: The gate, then commit.** `fix(ui): leave the Claude login provider out of the ToolHub model picker`

Not in this PR: the check in core's routing compile, F-GATEWAY-31. A warning on a saved fallback target, in the rule list or on a saved ToolHub model. Blocking the save. A check of what a script rule returns. A warning for a target typed by the provider's id or as a bare model id. Any change in core: a request that reaches the login provider from a rule or a fallback is still refused there with "no login", which is the behaviour this PR stops the UI from inviting.

---

### PR GF3: A usage row no catalog listed gets a price after a later catalog load (F-PRICE-42, the wider case)

- [ ] **Depends on:** PR 213 (C3, `feat/service-tier-estimate`), which merged as `0e00c698` on 2026-11-28. **Built:** PR 215, branch `fix/price-unlisted-after-load`, head `332965df`, open, CI green, not reviewed yet. It shares `usage/store.ts`, `request-log-store.ts` and `usage-sweep.test.mjs` with it, and every anchor and count below is taken on its head, `e74fdd0c` (run, audit: the prototype's GF3 hunks apply there with no conflict). Branch `fix/price-unlisted-after-load` from `main`. See "Landing order" at the top for how the merge differs from `e74fdd0c`.
- [ ] **Files:** `packages/core/src/models/pricing-service.ts`, `packages/core/src/usage/store.ts`, `packages/core/src/observability/request-log-store.ts`, `packages/core/test/integration/usage/usage-sweep.test.mjs`, `packages/core/test/integration/observability/request-log-price-update.test.mjs`.
- [ ] **The one change:** the usage store keeps two marks, one for a row no catalog listed and one for a row whose price gives no amount, and the first sweep after each catalog load reads the first kind again.
- [ ] **Result you see:** a request to a model no price list had on the day shows "No price found" in Logs. After the lists are fetched again and one of them has the model, the next read of the Overview or of Logs' totals gives that request its cost, in both places.
- [ ] **Unit:** `node build/test.mjs core && node --test .test-dist/core/test/integration/usage/usage-sweep.test.js .test-dist/core/test/integration/observability/request-log-price-update.test.js`. Expected: 36 of 36 and 14 of 14 (run, the reviser's, on `e74fdd0c`). Then the full gate.
- [ ] **Live (joins the VM pass list; the PR does not wait for it):** none that can be staged in a day, since it needs a model that is unlisted and then listed. The tests drive both stores with an injected catalog version. Not run against the real catalogs.
- [ ] **Perf:** the retry sweep. Probe: a temporary test with 20,000 marked rows and a resolver that answers at once, timing a stats read until every row was read. Result (run, mine, one machine, three loads in a row): 102, 90 and 77 ms for the 20,000 rows, in pages of 500 with a yield between pages. It measures the store's own work, not the real rule. Fails above 2 s for 20,000 rows.
- [ ] **Perf, with the real price rule** (run, the research of the second round, one machine, warm, one run per row, on the first draft's prototype; the real LiteLLM and models.dev catalogs from a saved copy, OpenRouter a one-entry stand-in). `resolveRequestPrice` alone: 5 to 7 µs a call over 3,000 distinct names, listed or not, and 14 µs for the 50 bare names with the most offers. The whole retry: 20,000 marked rows in a table of 200,000, all still unlisted, finished in 447 ms with a longest event-loop stall of 33 ms; the same rows now listed, 19,810 priced and sent, 537 ms and 37 ms; 100,000 marked rows in a table of 500,000, still unlisted, 1.8 s and 59 ms. The stall includes the stats read itself, about 20 to 50 ms at these sizes. That is about 20 µs a marked row, inside the 2 s bar. Not repeated by the reviser.
- [ ] **Perf, a retry that fails** (run, the audit's two probe tests, then the reviser's run of the same two after the change; the probes are not kept). The first draft stored the version only when a sweep ended without a refusal and without a throw. The audit measured what that cost: with a log that kept refusing, 50 unlisted rows and one priceable row gave 50 resolves on each of four reads, and with a resolver that throws, four reads gave four sweeps and four `[usage] Failed to price usage events` warnings. In Electron the tray reads today's totals after every recorded request and every 15 s (`tray-controller.ts` lines 79 to 90), in the process that also connects pricing, so that re-read would have run once per request. The owner's decision of 2026-11-28 removes it: the version is stored when the retry starts. The same probes then gave 50, 0, 0 and 0 resolves over the four reads, and one sweep with one warning. What stays is today's rule: while the log refuses, every read sweeps again (`priceAfterRead`), now without the unlisted rows.

**Built, 2026-11-29.** PR 215 is the record of what was built: Tasks GF3.1 and GF3.2 as written, one commit each, plus a third commit that fixes one comment (`docs(logs): the price update's comment names the row it now also takes`). It has had no review round yet, so this text and the PR do not differ otherwise. The anchors and counts below are PR 213's head, as "Landing order" says.

**Reviewed, 2026-11-29, not merged.** A code review and a failure-path review found no crash or data-loss defect and three things to settle with the owner before a merge, each a register row: a retry that fails part way strands the rest of its rows until the next catalog load, and the warning names the wrong wait (F-PRICE-47); the retry is spent when the rule answers `no-catalog`, and a price the user adds starts none (F-PRICE-48); and a late price reaches back over 90 days at today's price through the bare-name rules with nothing marking it as late (F-PRICE-49). The first two follow from storing the version before the retry reads a row, which this plan's revision chose so that a failing sweep would not repeat on every read. Measured in that review: with 50,000 marked rows a read took 20 ms and the sweep 51 ms with a stub rule, and a record during the sweep took 0.2 ms.

**What happens today** (read, mine).

- The mark is `unpriced` in `usage_events.cost_source` (`unpricedCostSource`, `pricing-service.ts` line 58). Three places write it: `record`, for a request the rule answered "unpriced" at request time, which means every catalog source had loaded and none listed the model (`store.ts` line 248 and `resolveRequestPrice` line 184); the sweep, for the same answer (line 370); and the sweep, for a row that has a price which gives no amount for its tokens (line 387).
- The sweep's query skips every marked row (line 354). So a model that a list adds a day later never prices the earlier rows.
- Logs holds the same mark and its price update skips a row that has it: only a row with no cost and an empty source takes an update (`request-log-store.ts` line 1739).
- Line numbers in this PR are PR 213's (`e74fdd0c`), except `pricing-service.ts`, which PR 213 does not change.

**The design, built and run.**

- **Two marks.** `unpriced` keeps its name and now means only "no catalog listed it". A new mark, `no-amount`, is written by the sweep where line 384 used `unpriced`. The query skips `no-amount` always. It skips `unpriced` unless this is the first sweep since a catalog load.
- **When a load happened.** The store compares a catalog version, by default each source and the time it was last loaded, taken from `usagePriceCatalogStatus()`, which the store already imports. The store remembers the version of the last sweep that tried the marked rows, starting from the version the process starts with. A sweep whose version differs reads them, and stores the version before it reads the first row, so a retry that is refused or throws counts as tried. A read notices a new version as well (`priceAfterRead`), so a load no sweep follows today prices the rows at the next read. That load is the request pipeline's: a request whose price was resolved while the catalog is due calls `refreshUsagePriceCatalog` (`gateway/request/pipeline.ts` lines 291 to 296), which `gateway-service.ts` lines 125 to 127 point at `preloadUsagePriceCatalog`. It runs on the first such request after a start, not at the start itself (read, audit).
- **A failed load retries nothing.** A source that fails keeps its old load time (`loadPriceCatalog`, line 470), so the version does not move. While any source is failing, the rule answers "no-catalog" for a model it cannot find, and the sweep leaves such a row as it is.
- **The bound.** Once per catalog version, whatever the retry's end: at most once per catalog load, so about once a day (`catalogTtlMs` is 24 hours, `pricing-service.ts` line 104, read) and once per process start, since a start's first load is a new version. The rows are the table's, which the daily prune holds to 90 days (`usageEventRetentionMs`). Pages of 500 with a yield, as the sweep already works. A marked row that is still unlisted is read and not written, and nothing is sent for it.
- **Logs.** A Logs row held as `unpriced` now takes a later price. The usage store is the only sender of price updates, and it sends a price for a marked row only from the retry. An "unpriced" update for a row that already has the mark changes nothing. Logs never holds `no-amount`: for a row whose price gives no amount the sweep sends "unpriced", as today, and for a row that already carried the mark it sends nothing, since Logs has it. So the Logs page and its "No price found" label need no change, and no UI file is touched.
- **A refusal or a throw.** The sweep already puts back each row's own cost source when the log refuses a page (`putBack`, line 404). For a retried row that is the mark. The version is already stored, so no read retries those rows: they wait for the next catalog load, as do the older pages the refused sweep never reached. The same holds for a sweep that throws.
- **Next load, not a delay** (the reviser's choice, by running). The other way to bound a failed retry is a timer: try again some minutes after the failure. Run on the prototype: a log that refuses once and then accepts leaves the row unpriced through three further reads with no resolve, and the next version prices it; a resolver that throws twice and then recovers does the same, with one warning. So what "next load" costs is a wait of up to a day, or until the next start, for a row that has already waited from its request to a later catalog load. What a timer costs is a clock in the store, a constant to choose, and a retry that repeats for as long as the fault lasts, about 450 ms each time at 20,000 marked rows by the research's figure. The log's two refusals are `queue_full`, which passes, and `closed`, which lasts until the process ends (`request-log-runtime.ts` lines 454 and 460, read), and a new process retries on its first load. One retry of 20,000 rows is 40 queue items against a limit of 2,000 (line 198, read), so the retry does not fill the queue on its own. "Next load" is also his sentence as he gave it. The refused-page test and the throwing-retry test of Step 1 pin it.
- **A load that rejects** is not covered and cannot happen with the real loader: `loadPriceCatalog` catches each source's error and `preloadUsagePriceCatalog` awaits only that (`pricing-service.ts` lines 123 to 129 and 449 to 473, read). An injected loader that rejects would leave the version unstored and be called again on each read.
- **An API client sees the new mark.** The management server's `getUsageStats` returns `recentRequests` (`web/management-server.ts` line 419, read, audit), so a client of that API now gets `costSource: "no-amount"` with `costBasis: "unknown"` for a row whose price gives no amount. The UI never reads that field.

**How this keeps "priced by rule and once".** The retry asks the same rule, `resolveRequestPrice`, through the same connection, with the row's own provider and routed model. It writes only where `cost_usd IS NULL` (the `update` statement's own guard), so a row that has a price is never priced again. A row the rule can price but that yields no amount gets the final mark and is never read again. What changes is only how often the rule is asked about a row it had no answer for: once per catalog load, where it was once ever.

**Databases that hold the old mark** (run, mine, the fourth test of Step 1). In every release `unpriced` has only meant "not listed": the mark is written at request time since v8.1.0 (PR 144, read), by the sweep for "not listed" since v9.1.0 (PR 176, read), and in v9.1.0 a row whose price gives no amount is never marked and keeps an empty source (run, the research's, a store built at the tag). The no-amount use of `unpriced` exists only on unreleased `main`, since PR 203. So the fourth test covers a state only a database written by unreleased `main` can hold, and a 9.1.0 user's marked rows are all "not listed", the oldest from 2026-11-22. The research opened a database written by 9.1.0 with the first draft's prototype: its marked rows, one 60 days old, were priced after one catalog version change and not read on a third (run). No migration code. Every `unpriced` row from before this PR counts as "not listed": the first sweep after the next catalog load reads each one once. A row a list now has is priced. A row whose price gives no amount becomes `no-amount`, with nothing sent to Logs. A row still unlisted stays as it is.

**Existing tests that change, and why** (run, mine).

- `usage-sweep.test.mjs`, `a row whose resolved price gives no amount for its tokens is marked unpriced once, in both tables`, and `a row that states only a total token count is counted as a request without a price`: the usage row's mark is `no-amount`. The totals they assert do not change, since a row without a cost is counted by its NULL cost.
- `request-log-price-update.test.mjs`, `a price update never replaces a price or an unpriced mark the row already has, ...`: the half about the mark is the behaviour this PR changes.
- Nothing else in `packages/core/test` fails. On PR 213's head with GF3 (run, audit): `usage-store` 38 of 38, `cost-basis-extra` 10 of 10, `request-log-pricing-transaction` 10 of 10, `usage-pricing-no-config` 1 of 1, `usage-pricing-connection` 3 of 3, `pricing-service` 46 of 46, and `npm run test:core` with the gateway entry set, 2661 tests, 2645 pass, 0 fail, 16 skipped. PR 213's own two new sweep tests pass unchanged. With the revision's change and its one more test (run, the reviser's, on `e74fdd0c`): 2662 tests, 2646 pass, 0 fail, 16 skipped, and `npm run typecheck` and `rtk bypass npm run lint` pass.

**The three design questions, closed.** The first draft left three for the audit and the owner. None is open.

1. **The old mark: answered by the owner, 2026-11-28.** `unpriced` keeps its name for "not listed" and those rows are retried, and `no-amount` is the new final mark. The other way round would leave exactly the rows he approved fixing unfixed. The question was smaller than the first draft said: in every release `unpriced` has only meant "not listed" (see "Databases that hold the old mark"). No code reads `unpriced` from `usage_events` except the sweep (search of `packages/*/src`, audit), so the naming changes no other reader.
2. **Once per process start: stays as built.** A start's first load is a new version, so each start retries the marked rows once. At the measured cost, about 20 µs a marked row, the research called it harmless and a content hash not worth building, and he accepted that. How the version behaves (audit): it is `source:loadedAt` per source and leaves out `failed` (`usagePriceCatalogStatus`, `pricing-service.ts` lines 136 to 142), and a failed load keeps its old `loadedAt` (line 470), so a source that keeps failing moves nothing. The store is built at import, before any load, so its first version is empty. A retry consumed while `GatewayService` has no config yet answers `no-catalog` for every row (`gateway-service.ts` line 181) and still stores the version, so the unlisted rows then wait for the next load (read, not run).
3. **A source the UI has no label for: confirmed harmless in the UI** (audit). `priceSourceLabel` (`shared/usage.ts` line 203) is called only from `network-logs.tsx`, and `recentRequests` of the usage snapshot is never read by the UI. Logs never writes `no-amount`: `request-log-store.ts` writes only `unpricedCostSource` or a price source (lines 768 and 1741 on `e74fdd0c`, 1742 after Task GF3.2). The one reader outside the UI is the management API, in the design list above.

**Two more facts from the research, for the builder to know and not to fix.** A late price is today's list price applied to an older request, with nothing that marks it as late: no column records when a row was priced, and Logs shows the same label either way (read). `main` already does that for a waiting row of any age, since PR 203, so this PR adds no new kind of error and widens it from "the catalog was down" to "not listed". A retried row older than the Logs retention, 7 days by default, has no Logs row, so its price waits in `request_log_pending_prices` until that table's own expiry (read, the research's, `request-log-store.ts` lines 1721 and 6147 on `main` at `80f8a18d`). `main` does the same for waiting rows.

#### Task GF3.1: Two marks, and the retry after a load

**Files:**
- Modify: `packages/core/src/models/pricing-service.ts`, `packages/core/src/usage/store.ts`
- Test: `packages/core/test/integration/usage/usage-sweep.test.mjs`

- [ ] **Step 1: The tests.** First the two edits. In `a row whose resolved price gives no amount for its tokens is marked unpriced once, in both tables` (line 267): rename it to `a row whose resolved price gives no amount for its tokens is marked once, in both tables, and no catalog load reads it again`, open the store with a version, expect the new mark, and move the version before the last record:

```js
  let version = "first";
  const { dir, row, store } = open("llmr-usage-sweep-zero-amount-", { priceCatalogVersion: () => version });
```
```js
    assert.deepEqual(row("zero"), { cost_source: "no-amount", cost_usd: null });
```
```js
    const before = resolved;
    version = "second";
    await store.record({ ...event, requestId: "again" });
```

  In `a row that states only a total token count is counted as a request without a price` (line 422): `assert.deepEqual(row("total-only"), { cost_source: "no-amount", cost_usd: null });`.

  Then six tests at the end of the file. The last two are the revision's and pin the owner's decision that a failed retry waits for the next load:

```js
test("a row no catalog listed is priced by the first sweep after a catalog load, and read by no sweep before it", async () => {
  let version = "first";
  const { dir, row, store } = open("llmr-usage-sweep-unlisted-", { priceCatalogVersion: () => version });
  try {
    const sent = [];
    let listed = false;
    let resolved = 0;
    store.connectPricing({
      enqueueRequestLogPrices: (updates) => sent.push(...updates),
      resolvePrice: (_provider, model) => {
        if (model !== "new-model") return price;
        resolved += 1;
        return listed ? price : { state: "unpriced" };
      }
    });
    await store.record({ ...event, model: "new-model", price: { state: "unpriced" }, requestId: "at-write" });
    await store.record({ ...event, model: "new-model", requestId: "at-sweep" });
    await until(() => row("at-sweep").cost_source !== "");
    assert.deepEqual([row("at-write"), row("at-sweep")], [{ cost_source: "unpriced", cost_usd: null }, { cost_source: "unpriced", cost_usd: null }]);
    assert.deepEqual(sent, [{ price: { state: "unpriced" }, requestId: "at-sweep" }]);

    listed = true;
    const before = resolved;
    await store.record({ ...event, requestId: "same-catalog" });
    await until(() => row("same-catalog").cost_usd !== null);
    assert.equal(resolved, before, "a sweep with the same catalog does not read a marked row");
    assert.equal(row("at-write").cost_usd, null);

    version = "second";
    await store.record({ ...event, requestId: "after-load" });
    await until(() => row("at-write").cost_usd !== null && row("at-sweep").cost_usd !== null);
    assert.deepEqual([row("at-write"), row("at-sweep")], [{ cost_source: "litellm", cost_usd: 1 }, { cost_source: "litellm", cost_usd: 1 }]);
    assert.deepEqual(sent.filter((update) => update.price.state === "priced").map((update) => update.requestId).sort(), ["after-load", "at-sweep", "at-write", "same-catalog"]);
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a catalog load that still does not list a marked row's model reads it once, writes nothing and sends nothing", async () => {
  let version = "first";
  const { dir, row, store } = open("llmr-usage-sweep-still-unlisted-", { priceCatalogVersion: () => version });
  try {
    const sent = [];
    let resolved = 0;
    let recorded = 0;
    const stop = onUsageRecorded(() => { recorded += 1; });
    store.connectPricing({
      enqueueRequestLogPrices: (updates) => sent.push(...updates),
      resolvePrice: () => {
        resolved += 1;
        return { state: "unpriced" };
      }
    });
    await store.record({ ...event, price: { state: "unpriced" }, requestId: "unlisted" });
    const afterRecord = recorded;
    version = "second";
    await store.getStats("24h");
    await until(() => resolved > 0);
    await settle();
    await store.getStats("24h");
    await settle();
    stop();
    assert.equal(resolved, 1);
    assert.deepEqual(row("unlisted"), { cost_source: "unpriced", cost_usd: null });
    assert.deepEqual(sent, []);
    assert.equal(recorded, afterRecord);
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a stats read after a catalog load prices a row no catalog listed, with the catalog not due", async () => {
  let version = "first";
  const { dir, row, store } = open("llmr-usage-sweep-unlisted-read-", { priceCatalogNeedsRefresh: () => false, priceCatalogVersion: () => version });
  try {
    store.connectPricing({ enqueueRequestLogPrices: () => undefined, resolvePrice: () => price });
    await store.record({ ...event, price: { state: "unpriced" }, requestId: "unlisted" });
    await store.getStats("24h");
    await settle();
    assert.deepEqual(row("unlisted"), { cost_source: "unpriced", cost_usd: null });
    version = "second";
    await store.getStats("24h");
    await until(() => row("unlisted").cost_usd !== null);
    assert.deepEqual(row("unlisted"), { cost_source: "litellm", cost_usd: 1 });
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a database from before the second mark: an old mark on a row whose price gives no amount is read once more and becomes the mark that is never read", async () => {
  let version = "first";
  const { dir, file, row, store } = open("llmr-usage-sweep-old-mark-", { priceCatalogVersion: () => version });
  try {
    const sent = [];
    let resolved = 0;
    store.connectPricing({
      enqueueRequestLogPrices: (updates) => sent.push(...updates),
      resolvePrice: (_provider, model) => {
        if (model !== "old-model") return price;
        resolved += 1;
        return { price: { pricing: { inputUsdPerMillionTokens: 0, outputUsdPerMillionTokens: 5 }, source: "models.dev" }, state: "priced" };
      }
    });
    await store.record({ ...event, requestId: "seed" });
    await until(() => row("seed").cost_usd !== null);
    const database = createBetterSqliteDatabase(file);
    try {
      database.prepare("INSERT INTO usage_events (created_at, request_id, method, path, model, provider, input_tokens, total_tokens, cost_source) VALUES (?, 'old', 'POST', '/v1/messages', 'old-model', 'alpha', 10, 10, 'unpriced')").run(new Date().toISOString());
    } finally {
      database.close();
    }
    for (const next of ["second", "third"]) {
      version = next;
      await store.record({ ...event, requestId: `after-${next}` });
      await until(() => row(`after-${next}`).cost_usd !== null);
    }
    assert.deepEqual(row("old"), { cost_source: "no-amount", cost_usd: null });
    assert.equal(resolved, 1);
    assert.deepEqual(sent.filter((update) => update.requestId === "old"), []);
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a refused page of retried rows puts their mark back, and the rows wait for the next catalog load, not the next read", async () => {
  let version = "first";
  const { dir, row, store } = open("llmr-usage-sweep-unlisted-refused-", { priceCatalogNeedsRefresh: () => false, priceCatalogVersion: () => version });
  const warn = console.warn;
  console.warn = () => {};
  try {
    let accept = false;
    let resolved = 0;
    store.connectPricing({
      enqueueRequestLogPrices: () => ({ accepted: accept, reason: "queue_full" }),
      resolvePrice: () => {
        resolved += 1;
        return price;
      }
    });
    await store.record({ ...event, price: { state: "unpriced" }, requestId: "unlisted" });
    version = "second";
    await store.getStats("24h");
    await until(() => resolved > 0);
    await settle();
    assert.deepEqual(row("unlisted"), { cost_source: "unpriced", cost_usd: null });
    for (const next of [false, true, true]) {
      accept = next;
      await store.getStats("24h");
      await settle();
    }
    assert.equal(resolved, 1, "no read retries the rows of a refused attempt");
    assert.deepEqual(row("unlisted"), { cost_source: "unpriced", cost_usd: null });
    version = "third";
    await store.getStats("24h");
    await until(() => row("unlisted").cost_usd !== null);
    assert.deepEqual(row("unlisted"), { cost_source: "litellm", cost_usd: 1 });
    assert.equal(resolved, 2);
  } finally { console.warn = warn; removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a retry that throws is not repeated by the next read, and the next catalog load retries the rows once", async () => {
  let version = "first";
  const { dir, row, store } = open("llmr-usage-sweep-unlisted-throws-", { priceCatalogNeedsRefresh: () => false, priceCatalogVersion: () => version });
  const warn = console.warn;
  let warnings = 0;
  console.warn = () => { warnings += 1; };
  try {
    let fail = true;
    let resolved = 0;
    store.connectPricing({
      enqueueRequestLogPrices: () => undefined,
      resolvePrice: () => {
        resolved += 1;
        if (fail) throw new Error("resolver down");
        return price;
      }
    });
    await store.record({ ...event, price: { state: "unpriced" }, requestId: "unlisted" });
    version = "second";
    for (const next of [true, true, false, false]) {
      fail = next;
      await store.getStats("24h");
      await settle();
    }
    assert.deepEqual([resolved, warnings], [1, 1], "one attempt and one warning for the load");
    assert.deepEqual(row("unlisted"), { cost_source: "unpriced", cost_usd: null });
    version = "third";
    await store.getStats("24h");
    await until(() => row("unlisted").cost_usd !== null);
    assert.deepEqual(row("unlisted"), { cost_source: "litellm", cost_usd: 1 });
    assert.equal(resolved, 2);
  } finally { console.warn = warn; removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});
```

- [ ] **Step 2: Run it.** `node build/test.mjs core && node --test .test-dist/core/test/integration/usage/usage-sweep.test.js`. Expected (run, the reviser's, on `e74fdd0c`; the first draft's five new tests were run by the drafter on `487592a3` and by the audit on `e74fdd0c`): 36 tests, 28 pass, 8 fail. The 8 are the two edited tests, each on its `deepEqual` with `cost_source: 'unpriced'` where `'no-amount'` is expected, and the six new ones, four of which take about 2 s each because `until` runs to its deadline. An unknown option is ignored by the store, so the file builds and runs on `main`.
- [ ] **Step 3: The mark**, in `pricing-service.ts`. Replace the comment and constant at lines 57 and 58:

```ts
// Stored in cost_source for a row no catalog listed. The usage sweep reads it again once after each catalog load, and Logs takes a later price for it.
export const unpricedCostSource = "unpriced";
// Stored in a usage row's cost_source when its price gives no amount for its tokens. No sweep reads it again.
export const noAmountCostSource = "no-amount";
```

  Two comments in the same file say "never": in the comment above `RequestPriceOutcome` (line 26), "never resolves it again" becomes "resolves it again only after a catalog load", and in `resolveRequestPrice` (line 183), "never swept again" becomes "swept again only after a catalog load".
- [ ] **Step 4: The store**, in `usage/store.ts`. Eight edits, all built.
  1. Import `noAmountCostSource` from the pricing service, after `estimateUsageCost`.
  2. `UsageStoreOptions` gains `priceCatalogVersion?: () => string;`.
  3. The class gains two fields and two constructor lines:

```ts
  private readonly priceCatalogVersion: () => string;
```
```ts
  // The catalog version whose sweep last tried the rows no catalog listed, whether or not it finished. It starts at the version the process starts with, so only a load retries them.
  private unlistedRetriedAt: string;
```
```ts
    this.priceCatalogVersion = options.priceCatalogVersion ?? loadedPriceCatalogVersion;
    this.unlistedRetriedAt = this.priceCatalogVersion();
```

  4. Above `export const usageStore`:

```ts
// Changes whenever a catalog source is loaded again.
function loadedPriceCatalogVersion(): string {
  return usagePriceCatalogStatus().map((source) => `${source.source}:${source.loadedAt ?? ""}`).join("|");
}
```

  5. In `priceUnpricedEvents`, after the `markUnpriced` statement and after `putBack`:

```ts
    const markNoAmount = database.prepare(`UPDATE usage_events SET cost_source = '${noAmountCostSource}' WHERE id = ? AND cost_usd IS NULL`);
```
```ts
    // A row no catalog listed is read again by the first sweep after each catalog load, and by no other.
    const catalogVersion = this.priceCatalogVersion();
    const unlisted = catalogVersion === this.unlistedRetriedAt ? `AND cost_source <> '${unpricedCostSource}'` : "";
```

  and the query's line `AND cost_source <> '${unpricedCostSource}'` becomes

```ts
            AND cost_source <> '${noAmountCostSource}'
            ${unlisted}
```

  6. In the row loop, the `outcomes` element type gains `noAmount?: boolean`, and two pushes change:

```ts
        if (outcome.state === "unpriced") {
          if (base.costSource !== unpricedCostSource) outcomes.push({ ...base, price: outcome });
          continue;
        }
```
```ts
        outcomes.push(cost ? { ...base, cost, price: outcome } : { ...base, noAmount: true, price: { state: "unpriced" } });
```

  7. In the transaction:

```ts
        for (const { cost, costSource, id, noAmount, price, requestId } of outcomes) {
          const changes = Number((cost ? update.run(cost.amountUsd, cost.source, id) : (noAmount ? markNoAmount : markUnpriced).run(id)).changes);
          updated += changes;
          if (changes > 0) written.push({ costSource, id });
          // Logs already holds a row that carried the mark as one without a price.
          if (changes > 0 && requestId && (cost || costSource !== unpricedCostSource)) sent.push({ price, requestId });
        }
```

  8. Directly under the two lines of edit 5 that compute `catalogVersion` and `unlisted`, before the loop:

```ts
    // Stored before the rows are read: a retry that is refused or throws waits for the next load, not the next read.
    this.unlistedRetriedAt = catalogVersion;
```

  The first draft put this assignment at the end of the function, after `this.pricesRefused = false;`. It must not be there: at the end it is skipped by a refusal, which returns early, and by a throw. The field's comment in edit 3 says so. And in `priceAfterRead` the condition gains `|| this.priceCatalogVersion() !== this.unlistedRetriedAt`.

  With the audit's GF3 state in place, where the assignment is still at the end, the two revision tests fail and the other 34 pass (run, the reviser's): the refused-page test on `no read retries the rows of a refused attempt` with `3 !== 1`, and the throwing-retry test on `one attempt and one warning for the load` with `[ 3, 2 ]` where `[ 1, 1 ]` is expected.
- [ ] **Step 5: Run it again.** Expected (run, the reviser's, on `e74fdd0c`): 36 tests, 36 pass.
- [ ] **Step 6: Prove it, five times** (each run by the reviser on `e74fdd0c` with the revision in place; the first four were also run on the first draft's code by the audit, and three of them by the drafter, with fewer failures each, since the two revision tests did not exist). Each mutant fails exactly the tests named and no other, of 36.
  1. Remove `|| this.priceCatalogVersion() !== this.unlistedRetriedAt` from `priceAfterRead`: three fail, `a stats read after a catalog load prices a row no catalog listed, ...`, `a refused page of retried rows ...` and `a retry that throws ...`.
  2. Remove `this.unlistedRetriedAt = catalogVersion;`: three fail, `a catalog load that still does not list a marked row's model reads it once, ...`, `a refused page of retried rows ...` and `a retry that throws ...`.
  3. Change the `sent.push` condition back to `changes > 0 && requestId`: one fails, `a database from before the second mark: ...`.
  4. Remove the `base.costSource !== unpricedCostSource` condition: one fails, `a catalog load that still does not list ...`.
  5. Move `this.unlistedRetriedAt = catalogVersion;` back to the end of the function, after `this.pricesRefused = false;`: two fail, `a refused page of retried rows ...` and `a retry that throws ...`. This is the first draft's code.

  Put each back.
- [ ] **Step 7: Commit.** `fix(usage): price a row no catalog listed after a later catalog load`

  After this task alone, a retried row is priced in the usage store and its Logs row still says "No price found", because Logs skips a marked row. Task GF3.2 closes that. The two are one PR for that reason.

#### Task GF3.2: Logs takes a later price for a row it holds as unpriced

**Files:**
- Modify: `packages/core/src/observability/request-log-store.ts` (`applyPriceUpdate`)
- Test: `packages/core/test/integration/observability/request-log-price-update.test.mjs`

- [ ] **Step 1: The failing test.** In the test at line 91, the name becomes `a price update never replaces a price the row already has, and a row held as one without a price takes a later price`, and two of its assertions and its end change:

```js
    assert.deepEqual(readRow("unpriced-on-path"), { cost_source: "litellm", cost_usd: 6, input_tokens: 1000000, pricing_json: JSON.stringify(litellmPrice.price.pricing) });
```
```js
    assert.deepEqual(readRow("swept-unpriced"), { cost_source: "models.dev", cost_usd: 12, input_tokens: 1000000, pricing_json: JSON.stringify(otherPrice.price.pricing) });
    await store.writeBatch([priceUpdate("unpriced-again", { state: "unpriced" }, 13)]);
    await store.writeBatch([record("unpriced-again", 12, usageBody, { state: "unpriced" })]);
    await store.writeBatch([priceUpdate("unpriced-again", { state: "unpriced" }, 14)]);
    assert.deepEqual(readRow("unpriced-again"), { cost_source: "unpriced", cost_usd: null, input_tokens: 1000000, pricing_json: "" });
```

  The `priced-no-tokens` and `swept` assertions stay: a row with a price, or with a source that is a price source, still takes no update.
- [ ] **Step 2: Run it.** `node build/test.mjs core && node --test .test-dist/core/test/integration/observability/request-log-price-update.test.js`. Expected (run, mine, on `487592a3`): 14 tests, 13 pass, 1 fail, on the first changed `deepEqual`, with `cost_source: 'unpriced'` where `'litellm'` is expected.
- [ ] **Step 3: The change**, in `applyPriceUpdate`:

```ts
    // A row held as one without a price takes a later price: the usage sweep sends one only after a catalog load listed its model.
    for (const row of rows.filter((candidate) => candidate.cost_usd === null && (candidate.cost_source === "" || candidate.cost_source === unpricedCostSource))) {
      if (update.price.state === "unpriced") {
        if (row.cost_source === "") changed += Number(database.prepare("UPDATE request_logs SET cost_source = ? WHERE id = ?").run(unpricedCostSource, row.id).changes);
        continue;
      }
```

- [ ] **Step 4: Run it again.** Expected (run, mine): 14 tests, 14 pass.
- [ ] **Step 5: The gate, then commit.** `fix(logs): take a later price for a row held as one without a price`

Not in this PR: a retry for a row whose price gives no amount, which F-PRICE-42's default keeps final. A retry of a failed attempt after a delay, or on the next read: it waits for the next catalog load. A retry by content, so that a restart with unchanged lists retries nothing. A label for `no-amount` in the UI. A price for a Logs row whose usage row is gone. Any change to how the rule finds a price. A raw trace that changes a swept row's tokens (the `FINDING` test in the same file), which is untouched.
