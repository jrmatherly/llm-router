# Gate Follow-ups Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Status, 2026-11-28: drafted, audited by building on another model (note below), not built.** One drafter wrote the three PRs from the code at `main` (`487592a3`) and built each one in a scratch worktree before writing its text. Every step says whether it was run or only read. In this repo a plan task is audited before it is built: nothing here is approved to build until that audit is done and the owner gives his word per PR.

> **Audit, 2026-11-28, applied in place.** One auditor built each PR from the prototype patch in scratch worktrees: GF1 and GF2 on `main` (`80f8a18d`), GF3 on PR 213's head (`e74fdd0c`). What changed in this text: GF3 now builds after PR 213 merges (213 is C3, built and open), with its anchors and counts moved to that base; the patch applies to it without a conflict. GF1 gains two tests, because no test failed when the `stripBeforeSnapshot` gate was removed, and the one that now does is Claude Code's. GF2.2's failing test now renders the dialog, so its red is a failed assertion and not a build error. GF2 names a fifth render site it leaves alone. GF3 says what a log that keeps refusing costs. What was run: `profile-service.test.mjs` with GF1 (431 of 431), on `main` (426 of 431, the 5 new ones fail) and with the gate removed (430 of 431); the GF2 file in each of its three states, `npm run typecheck` after GF2.1 and after GF2.2, `npm run test:ui` (351 of 351); on PR 213, the two GF3 files before (28 of 35, 13 of 14) and after (35 of 35, 14 of 14), the drafter's three mutants and one more, six neighbouring files, `npm run typecheck`, `npm run test:core` with the gateway entry set (2661 tests, 2645 pass, 0 fail, 16 skipped), and two probes of the retry. Not run: lint, the architecture tests, the docs build, and the full core suite for GF1.

> **Revision, 2026-11-28, second round, applied in place to PR GF2 and PR GF3. Prototyped by the reviser, not audited by a second model.** The owner accepted a second research round the same day (his words to the list: "Yes, as recommended"), in [`../research/2026-11-28-gate-research.md`](../research/2026-11-28-gate-research.md) under "Second round". PR GF1 is not touched: it is being built. What changed in PR GF2: a third task, GF2.3, filters the ToolHub resolver model picker with the same rule; the warning's text and Task GF2.2 Step 4's reasoning are corrected, because every request a rule sends to the Claude login provider is refused; the docs sentence names ToolHub. What changed in PR GF3: the store remembers the catalog version when a retry starts, so a retry that is refused or throws waits for the next catalog load and not for the next read; the refused-page test is rewritten for that and a test of a throwing retry is added; open question 1 is answered and the three questions are closed; the retry's cost with the real price rule is added. PR 213 merged as `0e00c698` during the revision, and the GF3 patch was then applied and its two files run on the merge (38 of 38 and 14 of 14). What was run by the reviser: GF2 on `main` (`4592c1b4`) on top of the audit's GF2 state, the file in each state (the red of GF2.3, 4 of 4 after it, three mutants), `npm run typecheck`, `rtk bypass npm run lint` and `npm run test:ui` (352 of 352); GF3 on PR 213's pushed head (`e74fdd0c`) on top of the audit's GF3 state, the audit's two probe tests before and after the change, the two files (36 of 36 and 14 of 14), five mutants, `npm run typecheck`, lint and `npm run test:core` with the gateway entry set. Not run: the architecture tests, the docs build, anything in a window. The two prototype patches are outside the repo and are not part of this plan.

**Goal:** Write the three fixes the owner approved on 2026-11-28 as work a builder can run box by box: a config file the user deleted stays deleted (GATE E-3), the Claude login provider is not offered as a routing or virtual-model target (GATE E-4), and a usage row that no catalog listed gets a price after a later catalog load (the wider case of F-PRICE-42).

**The owner's decisions this plan rests on.**

- 2026-11-28: yes to GATE E-3 (register row F-RESTORE-9), GATE E-4 (F-GATEWAY-16) and the wider case of F-PRICE-42. None of the three had a written task.
- V-17 ([`completed/2026-11-21-v8-clean-vm-fixes.md`](completed/2026-11-21-v8-clean-vm-fixes.md), line 44), which ends "The file stays absent." PR GF1 extends that sentence from a file LLM Router created to a file that had an original.
- F-PRICE-42's default in the register: a row whose price gives no amount is marked once and never read again. PR GF3 keeps that and changes only the row no catalog listed.
- "A request is priced by rule and once" (PR 144). PR GF3 says under its boxes how the retry keeps to it.
- ZCode work is deferred by the owner. PR GF1 adds no ZCode code. Its one rule covers ZCode because ZCode already uses the same writer and the same restore.
- No consumers yet (2026-11-16): a breaking change needs no migration code.
- 2026-11-28, second round, "Yes, as recommended":
  - PR GF3 keeps `unpriced` for "not listed" and retries those rows, and `no-amount` is the new final mark. One change before it is built: the store remembers the catalog version after a failed or refused retry too, so a sweep that keeps failing does not repeat the retry on every read.
  - PR GF2 gains the ToolHub model picker filter, and its warning and this plan's reasoning are corrected. It still warns and does not block. Matching by the provider's name only stays a stated limit.
  - A check in core's routing compile, which switches off a rule that targets the login provider and drops the provider from fallback chains, is its own task after PR GF2. It is register row F-GATEWAY-31 and is not in this plan.
  - PR GF1 and PR GF2 are built now. PR GF3 is built after PR 213 merges.

**Global Constraints.** The "Global Constraints" of [`2026-11-28-post-research-program.md`](2026-11-28-post-research-program.md) hold here word for word: npm only and `npm ci` first in a fresh worktree, never Electron, Playwright or `npm run test:e2e`, never `claude`, `codex` or `llmr`, nothing read or written under the real home, the single-file test command, the gate before a PR, one commit per task, a merge only on the owner's word, and decision 9 (a task builds what its text says and nothing else).

**Landing order.** The three PRs share no file and need no order among themselves. PR GF3 shares `usage/store.ts`, `request-log-store.ts` and `usage-sweep.test.mjs` with PR C3 of the program plan, which is built and open as PR 213 (`feat/service-tier-estimate`, head `e74fdd0c`). GF3 is written for the order "after PR 213 merges": its anchors and counts below are PR 213's. The audit applied GF3's part of the prototype patch on `e74fdd0c` with `git apply --3way`: every hunk applied, nothing conflicted, because PR 213 changes the insert, the schema, the reads and the totals, and GF3 changes the sweep, `priceAfterRead` and `applyPriceUpdate` (run, audit). If GF3 is built first after all, its `store.ts` anchors on `main` are two or three lines earlier (247 where this text says 248, 340 where it says 343) and the sweep file has 34 tests where this text says 36. PR 213's review round was adding commits while this text was revised: the local branch held one more commit, `b5731e0d`, not pushed when read, which changes `usage/store.ts` and adds one test to the sweep file. The revised GF3 patch applies on it with `git apply --3way` and no conflict (run, the reviser's; applied only, not built there). On that commit the anchors below sit about 20 lines later and the sweep file has 37 tests where this text says 36. **PR 213 then merged, as `0e00c698`, before the revision was finished.** The revised GF3 patch applies on it with no conflict, and there the two files give 38 of 38 and 14 of 14 and `npm run typecheck` passes (run, the reviser's; the full core suite, lint and the mutants were not run on the merge). So on `main` the sweep file has 38 tests with GF3 where this text says 36, and by the same count 30 pass and 8 fail before the change where Step 2 says 28 and 8 (inferred, not run). The `store.ts` anchors sit about 20 lines later than this text's, and the two edited tests are near lines 312 and 469. The builder takes each anchor from `main` by the name this text gives.

**How this was built.** One scratch worktree at `487592a3`, outside the repo, with `npm ci`, removed afterwards. All three changes together passed `npm run typecheck`, `rtk bypass npm run lint`, `npm run test:architecture`, `npm run test:ui` (351 of 351) and `npm run test:core` with the gateway entry set (2659 tests, 2643 pass, 0 fail, 16 skipped) (run, mine). Each PR was not built alone on its own branch: the three touch disjoint files, so I take the combined run as covering each, and the builder's own gate per branch is the check.

---

### PR GF1: A config file the user deleted after a restore stays deleted (F-RESTORE-9, GATE E-3)

- [ ] **Depends on:** nothing. Branch `fix/restore-deleted-stays-deleted` from `main`.
- [ ] **Files:** `packages/core/src/profiles/service.ts` (`restoreGlobalConfigFileContent`), `packages/core/test/integration/profiles/profile-service.test.mjs`.
- [ ] **The one change:** a restore that finds no live file and no written record leaves the file absent, where today it writes the saved original back.
- [ ] **Result you see:** with a switched-off System default profile for Codex, OpenCode, Kilo, Pi or ZCode still in the list, a config file the user deletes after the restore is not there again after the next save.
- [ ] **Unit:** `node build/test.mjs core && node --test .test-dist/core/test/integration/profiles/profile-service.test.js`. Expected: 431 tests, 431 pass (424 on `main`, plus the 7 of Step 1). Then the full gate.
- [ ] **Live (joins the VM pass list; the PR does not wait for it):** on the VM, with an OpenCode config that has content of the user's own, switch the OpenCode System default profile on, then off, delete the config file, and change any setting so LLM Router saves. Pass: the file is still absent and the Profiles page shows no failure. Not run by me: it needs the app.
- [ ] **Perf:** none: one more file read on a path that already reads the same record.

**What happens today** (run, mine). After a finished restore of a file that had an original, `<file>.llmr-original` stays beside it for good: no restore removes it (`ensureOriginalSnapshot`, `backup-files.ts` lines 51 to 64, read). Every apply ends with `restoreInactiveGlobalProfileConfigs` (`service.ts` lines 320, 346 and 375, read). For a switched-off global profile it calls `restoreGlobalConfigFile`, which finds no live file, finds the original as a snapshot, and writes it (`restoreGlobalConfigFileContent`, lines 4245 and 4263 to 4266). The five tests of Step 1 show it on `main` for OpenCode, Kilo, Pi, ZCode and Codex.

**The signal: the written record.** Every global apply of these agents writes a record of the file it wrote, under `agent-config-state/<key>/written.json` in LLM Router's own folder, and a finished restore clears it (`restoreGlobalConfigFile`, line 4195, read). So:

| The live file is missing and | means | the restore |
| --- | --- | --- |
| a record exists | the user deleted it during the takeover | writes the original back, as today |
| no record exists | a restore already gave the file back, or no apply ever took it | leaves it absent |

The brief for this plan said Pi and ZCode keep no record. That is out of date (read, then run): Pi's global writer and ZCode's are both `globalManagedJsonWriter`, which calls `writeConfigRecord` (`service.ts` lines 2393, 1033 to 1040 and 1648). The existing tests for "deleted during the takeover" pass for ZCode, Pi and OpenCode with the rule in place, which they could not if those agents had no record.

**Who is in and who is out.**

- **In:** Codex, Workbuddy's `config.toml`, OpenCode, Kilo, Pi and ZCode's three files. Each sets `stripBeforeSnapshot` in its matchers (`codexManagedContent`, `providerJsonManagedContent`, `piManagedContent`, `zcodeManagedContent`, lines 4534 to 4594), and each is written through a writer that keeps a record. The rule is gated on that flag. Workbuddy is in by the same code path as Codex (`isCodexFamily`, line 1174). I ran no Workbuddy test.
- **ZCode is in for free.** No ZCode line is added. Its new test passes with the one rule.
- **Out: Claude Code.** It sets no `stripBeforeSnapshot`, and the sweep skips a settings file whose state says `restored` (`isRestoredClaudeCodeSettingsFile`, lines 1387 and 3665). Run, mine, on `main`: a `settings.json` with an original, restored through `recoverGlobalAgentProfile`, then deleted, is not written back by the sweep, with `settings.json.llmr-original` still beside it. So Claude Code does not have the bug on that path.
- **Out: Workbuddy's `models.json`.** Its matchers set no `stripBeforeSnapshot` and it has no record. Not tested. If it has the bug it is a new register row, not this PR.

**Limits the rule leaves** (read, not run):

- A record that cannot be removed at the end of a restore is ignored by `clearCodexWrittenRecord`. With that record left behind, a file deleted later comes back once, as today.
- A takeover whose record is lost, for example by deleting LLM Router's `agent-config-state` folder, followed by a deleted live file, now leaves the file absent. The user's content is still in `<file>.llmr-original`.
- `<file>.llmr-original` stays beside the deleted file. Removing it is not in this task.
- The JSON agents write the record after the file (`globalManagedJsonWriter` and the comment above `writeConfigRecord`, `service.ts` lines 1647, 1648 and 1653, read). A crash between a first apply's file write and its record, then a delete before the next apply writes the record, leaves the file absent where today the original comes back. Codex writes its record before the file (lines 810 to 824), so Codex has no such window. A record that cannot be read whole counts as none (`readCodexWrittenRecord`, lines 1722 to 1733), with the same result.
- The rule holds only because the flag keeps every agent without a written record out: Claude Code has none, so without the flag a `settings.json` deleted during a live takeover would stay absent (run, audit: the mutant of Step 5 fails the Claude Code test of Step 1 with `the original comes back`).
- Searched for a pass that clears the record while the takeover stays live, and found none: the record is cleared only by `restoreGlobalConfigFile` (line 4196), which skips a `keepLiveFile` pass and a result that misses a backup, and every caller that restores a file another enabled profile shares checks for that owner first (`enabledOwnerOfFile` at lines 232, 750, 1124 and 3624; `sharedWithEnabledProfile` in the sweep). The one caller without the check, the save with no gateway models (line 332), also releases the enabled profile's takeover in that save (run, audit: a shared Codex and Workbuddy `config.toml`, deleted after that save, stays absent with the rule, which is the intended case).

#### Task GF1.1: No record and no file means the user deleted it

**Files:**
- Modify: `packages/core/src/profiles/service.ts`: `restoreGlobalConfigFileContent`, at the `const snapshot = findSnapshot();` line (4245)
- Test: `packages/core/test/integration/profiles/profile-service.test.mjs`: at the end of the file

- [ ] **Step 1: The failing tests**, appended to the end of the file. Every helper they use exists in the file (`withProviderJsonProfile`, `withAppliedPiProfile`, `withZcodeProfile`, `zcodeCliOriginal`, `withAppliedDefaultProfiles`).

```js
for (const agent of ["opencode", "kilo"]) {
  test(`a ${agent} config the user deletes after a finished restore is not written back from its original`, { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
    const original = `${JSON.stringify({ theme: "dark" }, null, 2)}\n`;
    await withProviderJsonProfile(async ({ apply, file, restore }) => {
      apply();
      restore();
      assert.equal(readFileSync(file, "utf8"), original);
      assert.equal(existsSync(`${file}.llmr-original`), true);
      rmSync(file);
      const status = restore();
      assert.equal(status.ok, true, status.message);
      assert.equal(existsSync(file), false, "the file the user deleted stays deleted");
      assert.equal(readFileSync(`${file}.llmr-original`, "utf8"), original);
    }, { agent, original });
  });
}

test("a Pi models.json the user deletes after a finished restore is not written back by the next sweep", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedPiProfile(async ({ apply, piModels, profile }) => {
    assert.equal(apply().ok, true);
    restoreInactiveGlobalProfileConfigs([{ ...profile, enabled: false }]);
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(piModels, "utf8")).providers), ["my-ollama"]);
    rmSync(piModels);
    assert.deepEqual(restoreInactiveGlobalProfileConfigs([{ ...profile, enabled: false }]), []);
    assert.equal(existsSync(piModels), false, "the file the user deleted stays deleted");
  });
});

test("a ZCode config the user deletes after a finished restore is not written back from its original", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withZcodeProfile(async ({ apply, files, restore }) => {
    assert.equal(apply().ok, true);
    assert.equal(restore().ok, true);
    assert.equal(readFileSync(files.cli, "utf8"), zcodeCliOriginal);
    rmSync(files.cli);
    assert.equal(restore().ok, true);
    assert.equal(existsSync(files.cli), false, "the file the user deleted stays deleted");
  }, { cli: zcodeCliOriginal });
});

test("a config.toml with an original that the user deletes after a restore is not written back by the next sweep", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = "model = \"gpt-5\"\n";
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    await recoverGlobalAgentProfile("default-codex");
    assert.equal(readFileSync(fixture.codexConfigFile, "utf8"), original);
    assert.equal(existsSync(`${fixture.codexConfigFile}.llmr-original`), true);
    rmSync(fixture.codexConfigFile);
    const profile = fixture.config.profile.profiles.find((item) => item.id === "default-codex");
    assert.deepEqual(restoreInactiveGlobalProfileConfigs([{ ...profile, enabled: false }]), []);
    assert.equal(existsSync(fixture.codexConfigFile), false, "the file the user deleted stays deleted");
  }, ({ codexDir }) => {
    mkdirSync(codexDir, { recursive: true });
    writeFileSync(path.join(codexDir, "config.toml"), original);
  });
});

test("a Claude Code settings.json the user deleted during the takeover comes back from its original", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = "{\"permissions\":{\"allow\":[\"Bash(ls)\"]}}\n";
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir }) => {
    const file = path.join(claudeDir, "settings.json");
    assert.notEqual(readFileSync(file, "utf8"), original);
    rmSync(file);
    await recoverGlobalAgentProfile("default-claude-code");
    assert.equal(existsSync(file), true, "the original comes back");
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), JSON.parse(original));
  }, ({ claudeDir }) => {
    mkdirSync(claudeDir, { recursive: true });
    writeFileSync(path.join(claudeDir, "settings.json"), original);
  });
});

test("a Codex config.toml the user deleted during the takeover comes back from its original", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = "model = \"gpt-5\"\n";
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    rmSync(fixture.codexConfigFile);
    await recoverGlobalAgentProfile("default-codex");
    assert.equal(existsSync(fixture.codexConfigFile), true, "the original comes back");
    assert.equal(readFileSync(fixture.codexConfigFile, "utf8"), original);
  }, ({ codexDir }) => {
    mkdirSync(codexDir, { recursive: true });
    writeFileSync(path.join(codexDir, "config.toml"), original);
  });
});
```

  The last two pass on `main` and guard the case the rule must not touch: a file deleted while the takeover is live. The Claude Code one is the only test in the file that fails when the `stripBeforeSnapshot` gate is removed (Step 5). No Codex test of a delete during the takeover existed before.

  The existing Codex test at line 6381, `a config.toml the user deletes after a restore is not written back by the next sweep`, passes on `main` because its fixture has no original: LLM Router created that file. The Codex test above plants one.
- [ ] **Step 2: Run it.** `node build/test.mjs core && node --test .test-dist/core/test/integration/profiles/profile-service.test.js`. Expected (run, mine, on `487592a3`, and run again by the audit on `80f8a18d` with all seven tests): 431 tests, 426 pass, 5 fail, and the 5 are the first five new ones. The OpenCode, Kilo and ZCode tests fail on `the file the user deleted stays deleted` with `true !== false`. The Pi and Codex tests fail one line earlier, on the `deepEqual` with `[]`: the sweep returns a status whose message is `... config was restored to what it was before LLMR.` If any other test fails, or one of the five passes, stop and report. The two tests of a delete during the takeover pass here.
- [ ] **Step 3: The change.** In `restoreGlobalConfigFileContent`, between `const snapshot = findSnapshot();` and `if (snapshot) {`:

```ts
  // An apply writes the record and a finished restore clears it. With none, the user deleted a file a restore had already given back.
  if (snapshot && current === undefined && options.stripBeforeSnapshot && !options.keepLiveFile && readCodexWrittenRecord(file) === undefined) {
    return { absent: true, changed: false, file, missingBackup: false, restored: false };
  }
```

  `restored: false` with `absent: true` gives the status line `<agent> config is absent, so LLMR had nothing to restore.` where one is shown (`restoredConfigMessage`, line 4173, read). The sweep shows none, since it reports only a result that changed or misses a backup. `keepLiveFile` is set only for Claude Code today, so that condition changes nothing now: it keeps the rule out of a pass that is told not to touch the live file.
- [ ] **Step 4: Run it again.** Same command. Expected (run, audit): 431 tests, 431 pass. The three older "deleted during the takeover" tests (lines 1564, 4122 and 6088), the two of Step 1, and the two "LLM Router created and the user deleted" tests (6339 and 6381) are among them.
- [ ] **Step 5: Prove the gate on the flag.** Delete `options.stripBeforeSnapshot && ` from the new condition and run the file. Expected (run, audit): 431 tests, 430 pass, 1 fail, `a Claude Code settings.json the user deleted during the takeover comes back from its original`, on `the original comes back` with `false !== true`. Without that test, every test in the file passed under this mutant (run, audit). Put the flag back. Deleting `!options.keepLiveFile && ` as well fails no further test (run, audit): that condition changes nothing today, as Step 3 says.
- [ ] **Step 6: The gate, then commit.** `fix(profiles): leave a config file absent when the user deleted it after a restore`

Not in this task: removing `<file>.llmr-original` or the backups beside a deleted file. Workbuddy's `models.json`. Any change to Claude Code's own guard. A message on the Profiles page that the file was left absent: the sweep reports nothing for it, as it reports nothing for an unchanged file today.

---

### PR GF2: The Claude login provider is not offered as a routing, virtual-model or ToolHub model target (F-GATEWAY-16, GATE E-4). **Review-gated**

- [ ] **Depends on:** nothing. Branch `fix/routing-claude-login-target` from `main`.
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

- [ ] **Depends on:** PR 213 (C3, `feat/service-tier-estimate`), which merged as `0e00c698` on 2026-11-28. It shares `usage/store.ts`, `request-log-store.ts` and `usage-sweep.test.mjs` with it, and every anchor and count below is taken on its head, `e74fdd0c` (run, audit: the prototype's GF3 hunks apply there with no conflict). Branch `fix/price-unlisted-after-load` from `main`. See "Landing order" at the top for how the merge differs from `e74fdd0c`.
- [ ] **Files:** `packages/core/src/models/pricing-service.ts`, `packages/core/src/usage/store.ts`, `packages/core/src/observability/request-log-store.ts`, `packages/core/test/integration/usage/usage-sweep.test.mjs`, `packages/core/test/integration/observability/request-log-price-update.test.mjs`.
- [ ] **The one change:** the usage store keeps two marks, one for a row no catalog listed and one for a row whose price gives no amount, and the first sweep after each catalog load reads the first kind again.
- [ ] **Result you see:** a request to a model no price list had on the day shows "No price found" in Logs. After the lists are fetched again and one of them has the model, the next read of the Overview or of Logs' totals gives that request its cost, in both places.
- [ ] **Unit:** `node build/test.mjs core && node --test .test-dist/core/test/integration/usage/usage-sweep.test.js .test-dist/core/test/integration/observability/request-log-price-update.test.js`. Expected: 36 of 36 and 14 of 14 (run, the reviser's, on `e74fdd0c`). Then the full gate.
- [ ] **Live (joins the VM pass list; the PR does not wait for it):** none that can be staged in a day, since it needs a model that is unlisted and then listed. The tests drive both stores with an injected catalog version. Not run against the real catalogs.
- [ ] **Perf:** the retry sweep. Probe: a temporary test with 20,000 marked rows and a resolver that answers at once, timing a stats read until every row was read. Result (run, mine, one machine, three loads in a row): 102, 90 and 77 ms for the 20,000 rows, in pages of 500 with a yield between pages. It measures the store's own work, not the real rule. Fails above 2 s for 20,000 rows.
- [ ] **Perf, with the real price rule** (run, the research of the second round, one machine, warm, one run per row, on the first draft's prototype; the real LiteLLM and models.dev catalogs from a saved copy, OpenRouter a one-entry stand-in). `resolveRequestPrice` alone: 5 to 7 µs a call over 3,000 distinct names, listed or not, and 14 µs for the 50 bare names with the most offers. The whole retry: 20,000 marked rows in a table of 200,000, all still unlisted, finished in 447 ms with a longest event-loop stall of 33 ms; the same rows now listed, 19,810 priced and sent, 537 ms and 37 ms; 100,000 marked rows in a table of 500,000, still unlisted, 1.8 s and 59 ms. The stall includes the stats read itself, about 20 to 50 ms at these sizes. That is about 20 µs a marked row, inside the 2 s bar. Not repeated by the reviser.
- [ ] **Perf, a retry that fails** (run, the audit's two probe tests, then the reviser's run of the same two after the change; the probes are not kept). The first draft stored the version only when a sweep ended without a refusal and without a throw. The audit measured what that cost: with a log that kept refusing, 50 unlisted rows and one priceable row gave 50 resolves on each of four reads, and with a resolver that throws, four reads gave four sweeps and four `[usage] Failed to price usage events` warnings. In Electron the tray reads today's totals after every recorded request and every 15 s (`tray-controller.ts` lines 79 to 90), in the process that also connects pricing, so that re-read would have run once per request. The owner's decision of 2026-11-28 removes it: the version is stored when the retry starts. The same probes then gave 50, 0, 0 and 0 resolves over the four reads, and one sweep with one warning. What stays is today's rule: while the log refuses, every read sweeps again (`priceAfterRead`), now without the unlisted rows.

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
