# A Codex switch-off leaves the user's profile settings in the profile file (F-RESTORE-39, F-CODEX-11)

> **Status, 2026-11-30 UTC (the evening of 2026-11-29 EST): built, reviewed and merged, with one rule this plan does not have.** PR 219, "fix(profiles): keep the user's Codex profile settings in the profile file at every switch-off", merged as `5f0f18fb` by squash at head `e6953cff`, at 01:59 UTC (run, `gh pr view 219`). It has eleven commits, and the merge changed the three files this plan lists, 325 lines added and 61 removed (run, `git show --stat 5f0f18fb`). All six jobs of Tests run `46337350763` were green on that head on the first attempt (run, `gh run view`). `profile-service.test.js` is 474 of 474 at `5f0f18fb` (run for this status, under a temp home), where this plan has 465. **The merge did not wait for the owner's look at the message, which the Live box below asks for.** He ran his review command on the PR with "Merge PR once CI is green", and the lead read that as his word that the merge need not wait. The look is still owed and is VM-67 and VM-68 of [`2026-11-27-vm-pass-9.1.0-checklist.md`](../../research/2026-11-27-vm-pass-9.1.0-checklist.md). **The later-cycle rule.** A reviewer found the case of "After the first switch-off" below. Asked how to handle it, the owner answered "Conduct further research and investigation on this ...", twice, and after the research he chose "B in PR 219 (Recommended)" (his words as the lead recorded them; no transcript was read). "What the PR built beyond this plan" below says what B is. It replaces the docs sentences of Task SF.2, which he accepted under item 4. He was shown the new passage as text in chat and has not looked at it in a browser. F-RESTORE-39, F-CODEX-11 and F-CODEX-14 are closed in [`2026-11-27-open-findings.md`](../2026-11-27-open-findings.md), and what the PR leaves unbuilt is F-CODEX-18 to F-CODEX-21 there. **One incident.** During the research an agent ran the installed Codex three times without `CODEX_HOME` (`--version` and two `--help` calls), which left Codex's own scratch folder under `~/.codex/tmp/arg0-macos/`; the hashes of `~/.codex/config.toml`, `~/.codex/llm-router.config.toml` and `~/.claude/settings.json` were the same before and after (the researcher's run). **Two notes are added in place below, each marked with its date:** on "each the same as on `main`" under "What F does not do", and on the M18 row of the Mutants table. The rest of this text is as it was before the build.
>
> **Status, 2026-11-29, before the build.** Answered by the owner, audited, not built. He answered the four items of "The owner's answers, 2026-11-29" below at about 21:26 UTC and took the recommendation on each, so this plan builds option F for both rows, in place of his answer of option E for F-RESTORE-39 earlier the same day. It was written and prototyped by its author and audited the same day, before his answer, by a second model, which built both tasks from this text alone on its own scratch copy of `ad31677a` under temp homes. The audit's tree is byte for byte the prototype's (`cmp` on the three files), the red and green counts, the restore surface, typecheck, lint, the architecture suite and the core suite match what is stated below, and five of the plan's mutants gave the stated results. It ran 14 attack scenarios on both trees and their end states through the installed codex-cli 0.172.0, and corrected this text where a run disagreed: the "Result you see" box, the docs sentence, the base core count, route 1, the Limits and the register list (run, the audit's). Not built in the repository and nothing is committed. It builds "option F" of register rows F-RESTORE-39 and F-CODEX-11. **Nothing in it waits for an answer of his. One thing of his is owed before the merge: his look at the message in the app, the Live box of PR SF.** One model prototyped it on a scratch copy of `ad31677a` (`git archive`, `npm ci`, a temp home for every run) and ran every count below there. The patch, the scripts and the logs are in `private/research/2026-11-29-f-restore-39/plan/` (git-ignored, on the owner's Mac): `prototype.patch` (the whole change), `src.patch`, `tests.patch`, `docs.patch`, `variants/`, `tools/` and `logs/`. `tools/check-plan.py` there checks every code block below against the tree the patch builds (13 blocks, 0 mismatches, run). Every claim below is labelled **run** (a command of that model, on that copy, unless another runner is named) or **read** (the file at `ad31677a`, or the page at the URL given).

## What the PR built beyond this plan

Commits `bd8515a6` and `e152612a` are Tasks SF.1 and SF.2. The nine after them are not in this text (run, `gh pr view 219 --json commits`).

- **The later-cycle rule, option B of the second-cycle research (`db70aef6`).** Where the profile file has an original, a release no longer writes the original back over a file the user changed while the profile was on. Only LLM Router's lines leave, the user's current lines stay, the original and the marker go, and a setting only the original had is saved as a copy the message names. A file the user did not change still gets its original back byte for byte. The PR body lists the releases as a switch-off, a quit, a gateway stop and a takeover sync. It replaces the last sentence of decision 2 and the limits "A profile file that had an original" and "After the first cycle" below.
- **A profile file that holds none of LLM Router's lines is left as it is (`bc41f2cb`),** with no "were removed" sentence. That is a file the user rewrote whole while the profile was on.
- **A failed side-file step says "LLMR could not finish with its own files beside it" (`bb1a6bbe`),** and the message names a copy saved before the failure, also when the write after the copy is what fails (`532693fb`).
- **Two regressions of B that its audit found, fixed with tests.** An untouched file was judged changed after the profile's model changed while it was on (`19eb2bf3`). A root setting only the original had got no copy when the same text sat under another table (`7bf3417b`).
- **The docs passage is rewritten for all of it (`caf2afe3`),** in place of Task SF.2's sentences. The text is the **Codex** bullet under "Restore original settings" in `docs/src/content/docs/en/configuration/profiles.md` at `main`.
- **Tests.** Against `8dfccae3` the merge adds twelve tests and renames seven: the six of this plan and "a restore of the user's own Codex profile file keeps what they added to it since and writes nothing older over it" (run, `git diff 8dfccae3 5f0f18fb`). `7cad394c` pins the byte-for-byte cases and the copy on a failed restore.
- **Reviews** (the reviewers' runs, as the PR body gives them, not run again): a mutation review of the new lines, 28 mutants, 25 killed and the 3 gaps then pinned; an audit by probes on three trees; a recheck of the fix commits that found nothing blocking.

The research is `private/research/2026-11-29-f-restore-39/second-cycle/findings.md` (git-ignored, on the owner's Mac). Its grid is 405 scenarios per tree: `codex -p llm-router` on codex-cli 0.172.0 started with older values than the user last wrote in 75 under this plan's F and in 0 under B (the researcher's runs, not run again; the lead reran only the profile test file on the B prototype, 468 of 468).

**Goal:** when LLM Router lets go of Codex it no longer writes the user's settings from `llm-router.config.toml` into `config.toml` as a `[profiles.llm-router]` table. The user's lines stay in `llm-router.config.toml`, LLM Router's lines leave it, and a `config.toml` the user deleted is not written again by that step.

**What is decided, and what is not.**

- Decided, GATE E-3, 2026-11-28 ([`2026-11-27-open-findings.md`](../2026-11-27-open-findings.md)): "fix it, so a config file the user deleted stays deleted. It also affects Codex."
- Decided, V-7 ([`completed/2026-11-21-v8-clean-vm-fixes.md`](2026-11-21-v8-clean-vm-fixes.md)): a restore "removes only what LLMR wrote", and "A file is removed only when no original existed and nothing but LLMR's content is left".
- Decided, V-16: "The message is shown where a person asked for the restore. A quit and a gateway stop show none."
- Decided for F-RESTORE-39 and F-CODEX-11, 2026-11-29, at about 21:26 UTC: option F, this plan, with the three other items of the next section as recommended. His words and what he accepted with them are there.
- History, replaced by that answer: for F-RESTORE-39 he had answered the same afternoon "option E, the sweep settles the side files itself, as a low-priority row. It is not built now and has no plan." F-CODEX-11 had no answer then: the register says he "was given no recommendation on it, so it stays undecided." Option F was found by research after that answer, and this plan was written on the lead's recommendation of it before he gave his word.
- "No consumers yet" (2026-11-16): a breaking change needs no migration code. The Global Constraints of [`2026-11-28-post-research-program.md`](../2026-11-28-post-research-program.md) bind this plan word for word.

## The owner's answers, 2026-11-29

The four items below were put to him with their options, the runs and the recommendations, after the audit, as this list: "1. Option F in place of the E you accepted, or leave both rows as known limits. 2. Whether the leftover llm-router.config.toml stays. Recommended yes, which fits your V-7 rule. 3. Whether Workbuddy takes the same path. Recommended yes, though its reader is unknown. 4. The new status message and docs sentence, for your look." He replied at about 21:26 UTC, quoting the four: "update with your researched, identified, validated and confirmed findings and recommendations". That is his word for the recommendation on each (his words and the list are the lead's record of the exchange; no transcript was read for this section).

1. **Item 1, option F or E or known limits: F, for both rows.** It replaces his answer of option E for F-RESTORE-39, given the same afternoon, and is the first answer F-CODEX-11 has. E is not built.
2. **Item 2, the file left behind: it stays** when it holds lines of the user's own. A profile file with nothing of the user's in it is removed, as on `main`.
3. **Item 3, Workbuddy: the same path.**
4. **Item 4, the message and the docs sentence: as this text gives them** after the audit, under "The messages" and in Task SF.2. No safety copy is saved at this step: that is the third part of item 4's recommendation, which the list put to him did not name, so it is built as recommended and he did not rule on it by name. His answer accepts the wording. His look at the message in the app's window is still owed and is not replaced by it: the Live box of PR SF stands as the audit left it, and the PR waits for that look before its merge.

**Two limits he was told of beforehand and accepted with these answers.**

- **A Codex before 0.134.0.** There `-p llm-router` reads the `[profiles.llm-router]` table in `config.toml` and not the profile file, so F leaves such a user's setting in a file their Codex ignores, where `main` writes the table back where it is read. This is read from Codex's release notes and docs and was not run ("Codex versions").
- **Workbuddy.** Nothing documents what Workbuddy reads, and it is not installed on this Mac, so nothing was run against it (item 3 below; `command -v workbuddy` finds nothing and there is no `~/.workbuddy`, run again for this record).

**What F does not do, so that "the user's lines stay" is not read as more than it is** (run, the audit's; "What the runs show" and Limits). The user's lines stay in the profile file for what is in it at the first switch-off. Three cases end otherwise, each the same as on `main`: *(Noted 2026-11-30: "the same as on `main`" was false for a table the user adds on a later cycle to a `config.toml` LLM Router created. `main` ended with the user's newest lines and this plan's F with older ones, the second-cycle research's run. The later-cycle rule of PR 219 ends that case with the newest.)*

- A `[profiles.llm-router]` table in the user's own original `config.toml` comes back with the original, and Codex 0.134.0 and later then refuses `-p llm-router`.
- A table the user adds to a `config.toml` of their own while the profile is on comes back in `config.toml` at the switch-off, the profile file is removed, and `-p` is refused.
- After the first switch-off the kept file is the user's. A line added to it while the profile is on again ends only in a safety copy at the next switch-off, whose path the message gives, and is not in the live file.

The register rows for these, and for what else this plan found, are listed under "For the register, not built here".

What follows in this section is the evidence he chose from, kept as it was put to him, with the audit's corrections as they stand. Each "Recommended" line is the recommendation he took.

**Item 1. Option F in place of option E, for both rows.** When this was put to him his recorded answer for F-RESTORE-39 was option E, and F-CODEX-11 had no answer. Leaving both rows as known limits, with no code, was a real alternative and is the first row below.

| Option | What the user ends with | Size in `profiles/service.ts` | Tests |
|---|---|---|---|
| **Leave both rows as known limits** | As today. A switch-off writes a setting from the profile file into `config.toml` as `[profiles.llm-router]`. Codex 0.134.0 and later ignores that table without `-p`, and with `-p llm-router` it refuses to start (run, codex-cli 0.172.0, `logs/codex-0.172.0.txt`). On the three routes under "What the runs show" a `config.toml` the user deleted exists again, holding only that table (run, `logs/probe-base.txt`) | 0 lines | none. Six tests pin the write-back |
| **E, his answer of that afternoon, since replaced** | The sweep settles the side files when it gives `config.toml` back. It closes route 1 only. On route 2 the result is `main`'s, and on route 1 a line that was only in the profile file is in no file and no copy once the user deletes the given-back file (the researcher's runs, `option-e-research/logs/summary.txt`, read). F-CODEX-11 is untouched: the normal switch-off still writes the table | 12 added, 0 removed (the researcher's patch, read) | 633 of 633 restore tests pass with it (the researcher's run) |
| **E with a safety copy of the profile file** | E, and the line is in a copy in LLM Router's folder. F-CODEX-11 is untouched | 17 added, 0 removed (counted for the register row, read) | not run here |
| **F, this plan** | The side-file step no longer writes the table. The user's lines stay in `llm-router.config.toml`, LLM Router's lines leave it, and the file goes only when nothing of the user's is left. The deleted `config.toml` stays deleted on all three routes. `codex -p llm-router` on 0.134.0 and later starts with the setting applied (run, 0.172.0). Two cases end with the table in `config.toml` as on `main`, and `-p` refused: a table in the user's own original `config.toml`, and a table the user adds while the profile is on to a `config.toml` they had before it (run, the audit's; "The cases F does not fix") | 21 added, 26 removed (run, `git diff --numstat`, `logs/numstat.txt`) | six tests rewritten and three added. The restore surface is 636 of 636 (run) |
| **G, remove the file and keep a copy** (item 2 below) | No path writes the table and the profile file is removed. The file as it was, LLM Router's lines included and its token blanked, is a copy in `~/.llm-router/agent-config-state/<key>/`. `codex -p llm-router` exits 0 with nothing applied (run, 0.172.0, the "no side file" state) | 4 added, 19 removed (run, `variants/G-remove-and-copy.patch`) | the same six tests fail and are not rewritten for it (run, `logs/G-surface.log`) |

Recommended: **F.** It is the only option that settles both rows, it removes the write that F-CODEX-11 is about instead of working around it, and it fits V-7's sentence on when a file is removed.

The strongest argument against it: F changes what every normal Codex switch-off does, where E touches only the sweep, and it reverses an answer he gave the same day. It leaves a file in `~/.codex` that LLM Router created and the user never made. On a Codex before 0.134.0 that file is not what `-p llm-router` reads (the next section), so for such a user F moves a working setting to a place their Codex ignores, where `main` puts the table back where that Codex reads it. And the states F fixes beyond E are rare: two LLM Router processes on one home, or a switch-off that fails part way.

**Item 2. The file left behind.** Under F a file named `llm-router.config.toml` that holds only the user's lines stays in `~/.codex` after LLM Router lets go.

| Option | `codex` (no flag) | `codex -p llm-router` | Size against `main` | Which recorded answer it fits |
|---|---|---|---|---|
| **Leave it (F)** | starts, the setting not applied (run, 0.172.0) | starts, the setting applied (run, 0.172.0) | 21 added, 26 removed | V-7: "A file is removed only when no original existed and nothing but LLMR's content is left". The file had no original and something of the user's is left |
| **Remove it and keep a copy (G)** | starts, not applied | exits 0, not applied: Codex 0.172.0 accepts `-p` for a profile file that does not exist (run) | 4 added, 19 removed | V-17's shape: "saves the newest backup that holds something of the user's as a safety copy ... The file stays absent." Against V-7's sentence above. The copy is the whole file, so it holds LLM Router's lines too, which is what option B of the first decision research was faulted for |
| **Leave it only when it holds user lines** | the same as F | the same as F | the same as F | This is what F already does. A profile file with nothing of the user's in it is removed as on `main`: the guard `if (!kept || ...)` is unchanged, and mutant M16 (the guard without `!kept`) fails 10 tests (run) |

Recommended: **leave it.** The user's setting stays in the one place a current Codex reads it, and nothing of the user's moves into LLM Router's own folder.

The strongest argument against it: a restore is meant to leave `~/.codex` as LLM Router found it, and under F a new file is there that carries LLM Router's name. A user who never looks in that folder has a setting in force under `-p llm-router` that they may have forgotten.

**Item 3. Workbuddy takes the same path.** Workbuddy's `config.toml` goes through the same functions (`isCodexFamily`, `service.ts` line 1178), and one of the six tests is Workbuddy's.

| Option | What happens to Workbuddy | Size | Tests |
|---|---|---|---|
| **The same path (as prototyped)** | The user's lines stay in `~/.workbuddy/llm-router.config.toml` and the deleted `config.toml` is not written again. F-RESTORE-39 is closed for Workbuddy too | 21 added, 26 removed | the Workbuddy test is rewritten |
| **Codex only** | Workbuddy keeps `main`'s write-back, with `main`'s two messages. F-RESTORE-39 stays open for Workbuddy | 13 added, 6 removed, and both paths and both sets of messages stay in the code (run, `variants/F-codex-only.patch`, typecheck passes) | 5 of the 6 tests fail and the Workbuddy one passes (run, `logs/F-codex-only-surface.log`) |

What is known about Workbuddy's reader: nothing that settles it. Workbuddy's own settings page names `~/.codebuddy/settings.json` and no `config.toml`, no `--profile` and no profile file (read, <https://www.workbuddy.ai/docs/cli/settings>), and the results of a web search name only `~/.workbuddy/models.json`, for its model list (third-party pages, not read one by one). LLM Router's own docs page for Workbuddy does not say what Workbuddy reads (read, `docs/src/content/docs/en/configuration/agents/workbuddy.md`). LLM Router already treats Workbuddy as it treats Codex: it writes the same profile file and its wrapper passes `--profile llm-router` (read, `agents/codex/cli-middleware-runtime-source.runtime.cjs` line 593, and `normalizeCodexConfigFormat`, `service.ts` line 4732, which returns `separate_profile_files` for every profile). Workbuddy is not installed on this Mac, so nothing was run against it.

Recommended: **the same path.** One code path, one message, and the row closes for both agents. Nothing shows that Workbuddy reads a `[profiles.llm-router]` table in `config.toml`, so the write-back has no known reader there either.

The strongest argument against it: it changes Workbuddy behaviour on no evidence about Workbuddy. If Workbuddy does read that table and not the file, F moves a working setting out of its reach.

**Item 4. The message, the docs sentence, and no safety copy.** Three things a user can see or lose.

- **The message.** Two sentences go and one comes. The texts are under "The messages" below. They are user-facing and nobody has seen them in a window.
- **The docs sentences** are Task SF.2's, as the audit rewrote them. They are the first time the docs name `llm-router.config.toml`, and the first docs line that names a Codex version (register item 3 below asks whether the docs should state one).
- **No safety copy when LLM Router's lines leave the profile file.** V-7 says "Before a strip changes a file that someone other than LLMR edited, LLMR saves that file as it was". The prototype saves none at this step, as `main` saves none when it writes the table back. What the strip can take that is the user's is one line: a `show_all_sessions = true` of their own at the top of the file counts as LLM Router's (read, the comment at `service.ts` line 3601; the same on `main`). A copy would be one changed line and one more sentence in the message (inferred, not built).

Recommended: the neutral message below, the docs sentence as written, and no copy. Against: the message does not tell a Codex user that `--profile llm-router` is how the kept settings are used, and without a copy V-7's clause is not followed to the letter for this file.

## Codex versions

- **Profile files, and when `--profile` began to read them** (read). OpenAI's configuration page: "When you pass `--profile profile-name`, Codex loads `~/.codex/config.toml`, then overlays `~/.codex/profile-name.config.toml`", and "In Codex 0.134.0 and later, `--profile` no longer reads `[profiles.profile-name]` from `config.toml`, and the top-level `profile = "profile-name"` selector is no longer supported. Move legacy profile settings into `~/.codex/profile-name.config.toml`, then remove the matching `[profiles.profile-name]` table" (<https://learn.chatgpt.com/docs/config-file/config-advanced>, where <https://developers.openai.com/codex/config-advanced> now redirects). The release notes of `rust-v0.134.0` list "cli: rename profile v2 flag to --profile" (#23883), "config: remove legacy profile v1 resolution" (#24051), "config: remove legacy profile write paths" (#24055) and "fix: reject legacy profile selectors" (#24059) (<https://github.com/openai/codex/releases/tag/rust-v0.134.0>). PR #23883 says it rebinds `--profile` and `-p` "to the v2 profile name argument that selects `$CODEX_HOME/<name>.config.toml`" and drops "the transitional `--profile-v2` spelling" (<https://github.com/openai/codex/pull/23883>, merged 2026-05-21). `@openai/codex@0.134.0` was published on 2026-05-26 (run, `npm view @openai/codex time`).
- **So, before 0.134.0** (read, from the three sources above): `-p name` reads `[profiles.name]` from `config.toml` and not the profile file. The profile file exists there only behind `--profile-v2`. **Not established:** the release that first had `--profile-v2`. The 0.133.0 release notes do not name it, and the PR that added it was not found.
- **Runs.** Every row for 0.134.0 and later is a run on the installed codex-cli 0.172.0 under a temp `CODEX_HOME` and a temp home (`tools/codex-probe.sh`, `logs/codex-0.172.0.txt`). **No run on a Codex before 0.134.0 stands behind this plan.** Older versions were to be fetched with `npx`. macOS blocked the downloaded `@openai/codex@0.125.0` binary as malware on the owner's screen, and the lead then ruled out every downloaded Codex binary. Two downloads had finished their probe before that, 0.133.0 and 0.134.0, and their logs are kept (`logs/codex-0.133.0.txt`, `logs/codex-0.134.0.txt`). They agree with what is read above: on 0.133.0, `-p llm-router` applied the table and answered "config profile `llm-router` not found" for the profile file alone, and `--profile-v2 llm-router` applied the file. Treat them as one run of a binary the lead has since ruled out, not as this plan's evidence. The temp home and its npm cache are deleted.

| State of `~/.codex` | `codex` | `codex -p llm-router` on 0.172.0 (run) | `-p llm-router` before 0.134.0 (read, not run) |
|---|---|---|---|
| `config.toml` with `[profiles.llm-router]` (what `main` writes back) | exit 0, not applied | exit 1: "--profile `llm-router` cannot be used while …/config.toml contains legacy `profile = "llm-router"` or `[profiles.llm-router]` config; move those settings into …/llm-router.config.toml and remove the legacy profile selector/table." | reads the table |
| `config.toml` without the table, and `llm-router.config.toml` (F) | exit 0, not applied | exit 0, applied | does not read the file |
| `llm-router.config.toml` alone (F after the user deleted `config.toml`) | exit 0, not applied | exit 0, applied | does not read the file |
| `config.toml` alone, no profile file (G) | exit 0, not applied | exit 0, not applied | "not found" |
| the table and the file together | exit 0, not applied | exit 1, the same refusal | reads the table |

"Applied" means `sandbox_mode = "danger-full-access"` from the profile shows in the output of `codex debug prompt-input`.

- **What F does to a user on a Codex before 0.134.0** (inferred from the above, not run): after a switch-off their setting is in `llm-router.config.toml`, which their `-p llm-router` does not read, where `main` puts the table back where it does.
- **LLM Router states no minimum Codex version and checks none** (run, `grep -rnE "0\.13[0-9]|minimum.*[Cc]odex|codex --version" docs/src README.md packages/*/src` prints nothing). It already depends on 0.134.0 in effect: every apply takes `[profiles.llm-router]` out of `config.toml` (`service.ts` line 1566) and writes the profile file (line 1809), whatever the profile's `configFormat` says (line 4732), and the CLI wrapper starts Codex with `--profile llm-router` (the runtime script, line 593). On a Codex before 0.134.0 that flag would look for a table LLM Router has just removed (inferred, not run). So F does not introduce the dependency. It extends it from the takeover to the state left after it.
- **Does Codex write these files itself?** It writes `config.toml`: `codex mcp add probe-a -- echo hi` appended `[mcp_servers.probe-a]` to it, and so did the same command under `-p llm-router`, which left `llm-router.config.toml` byte for byte as it was (run, 0.172.0, `logs/codex-writes-0.172.0.txt`). `codex features enable` is described by its own help as "Enable a feature in config.toml" and refuses `--profile` (run). PR #24055 removed the code that wrote under `[profiles.<name>]` and says later edits use "unscoped" paths (read, <https://github.com/openai/codex/pull/24055>). The configuration page says nothing on what Codex writes (read). Not run: an interactive session, so a model pick or a trust prompt was not observed. No command observed wrote the profile file. F makes one write to the profile file at the switch-off and removes `main`'s write to `config.toml` at that step, so it takes away one write to the file Codex writes and adds none to it.

## What is there today

Read at `ad31677a`.

- `restoreDisabledCodexProfile` (`packages/core/src/profiles/service.ts` line 3506) settles `config.toml` first and then, for a System default Codex or Workbuddy profile whose folder no other enabled profile uses, calls `restoreCodexSideFiles` (line 3545).
- `restoreCodexSideFiles` calls `returnCodexProfileTable` (line 3569) and then `restoreSideFile` (line 3609) on the profile file and on the model catalog.
- `returnCodexProfileTable` takes what is the user's in the profile file (`codexProfileFileUsersContent`, line 3602). If the file had an original, the original is about to come back and a copy is saved when they differ (line 3579). If nothing is the user's, or LLM Router did not create the file, it does nothing (line 3581). Otherwise it **writes `config.toml`**, appending `[profiles.llm-router]` and the user's top-level lines (line 3597), unless `config.toml` already has that header (line 3594). It reads `config.toml` as empty when the file does not exist (line 3586), so a deleted `config.toml` is created by this write.
- `restoreSideFile` then removes the profile file, since LLM Router created it (`.llmr-original-missing` beside it).
- Two messages report the write-back (lines 3532 and 3533): "… Your own profile settings, which LLMR had moved to llm-router.config.toml, are in it again." when `config.toml` existed, and "Codex config now holds only your own profile settings, which LLMR had moved to llm-router.config.toml." when it did not.
- The sweep, `restoreInactiveGlobalProfileConfigs` (line 3678), gives `config.toml` back and does not call `restoreCodexSideFiles`. This plan leaves it so.
- Six tests pin the write-back, in `packages/core/test/integration/profiles/profile-service.test.mjs` at lines 7503, 7538, 8177, 8213, 8250 and 8658.
- The docs describe the Codex restore in one bullet (`docs/src/content/docs/en/configuration/profiles.md` line 222) and do not name the profile file.

## What the runs show

One scenario each, under a temp home, on `ad31677a` and on the prototype (run, `tests/probe.test.mjs` appended to the test file by `tools/probe.sh`; `logs/probe-base.txt` and `logs/probe-final.txt`). "The line" is a setting of the user's in the profile file.

| Scenario | On `main` | With this plan |
|---|---|---|
| The user adds `[profiles.llm-router]` to a `config.toml` LLM Router created, then **Restore original settings** | `config.toml` exists, holding only the table. The profile file is gone | `config.toml` is removed. The profile file holds the two lines and nothing else, and is the only file in the folder |
| The same, then a second save | nothing changes | nothing changes, no message |
| The same, then the profile on and off again | the table is now "the original" and comes back with `config.toml.llmr-original` beside it | the profile file is taken as the user's original and comes back whole. `config.toml` is removed again |
| Route 3: `config.toml` deleted while the profile is on, then a switch-off | `config.toml` exists again, holding only the table | absent. The line is in the profile file |
| Route 1, as the register's probe makes it: a sweep gives `config.toml` back, the user deletes it, **Restore original settings** | `config.toml` exists again, holding only the table | absent, and the folder holds only the profile file with the line |
| Route 2: a switch-off whose side-file step throws (a profile file that cannot be read), the user deletes `config.toml`, the next save | the researcher's run: `config.toml` exists again with only the table | absent. The profile file holds the line, its comment line and its inline comment |
| Workbuddy, the first scenario | `config.toml` holds only the table | `config.toml` is removed and the profile file holds the line |
| The user's own original `config.toml` already had `[profiles.llm-router]` | the original comes back with its table, and the profile file is removed | the same, byte for byte |

**The case F does not fix** is the last row. While the profile is on, the table is in the profile file and `config.toml` has none. At the switch-off the user gets their own file back exactly, table included, and a current Codex then refuses `-p llm-router` as it did before LLM Router ever touched the file (run, 0.172.0, the first row of the table above). Nothing in scope changes for it: the file is the user's own, and a restore that edited the user's original would break "restored to what it was before LLMR". It is a stated limit and a row for the register.

**A second case F does not fix** (run, the audit's, on both trees). The user has a `config.toml` of their own, switches the profile on, and adds a `[profiles.llm-router]` table to `config.toml`. The apply moves the table into the profile file. At the switch-off the restore gives `config.toml` back from a backup taken before that apply, so the table is in it again, the side-file step sees the header and removes the profile file, and the message is "LLMR's settings were removed from Codex config and your own settings were kept." `codex -p llm-router` then exits 1 with "cannot be used while" (run, 0.172.0). The same on `main`. The new tests cover this only for a `config.toml` LLM Router created.

**After the first switch-off** the kept file has no marker, so the next takeover saves it as `.llmr-original` and the switch-off after that writes it back as it was. A line the user adds to the profile file while the profile is on goes to a safety copy at that switch-off, which the message names, and is not in the live file (run, the audit's: `sandbox_mode` stayed in the file and `approval_policy` was only in the copy). On `main` the same line also ends only in a copy. So "the user's lines stay" holds for what is in the file at the first switch-off, and for later lines only through the copy.

Route 1's other form, two LLM Router processes on one home, was run by the audit on this prototype with the researcher's preload: the second process's sweep gave `config.toml` back with the side files in place, the user deleted it, and the switch-off left it absent with the line in the profile file (run). On `main` the same run leaves `config.toml` holding only the table.

## The messages

They are shown where a person asked for the restore: the button, and a System default profile switched off on the Profiles page. A sweep, a quit and a gateway stop show none, as before (V-16).

| | Text |
|---|---|
| Goes | `<what happened to config.toml>` Your own profile settings, which LLMR had moved to llm-router.config.toml, are in it again. |
| Goes | Codex config now holds only your own profile settings, which LLMR had moved to llm-router.config.toml. |
| Comes, in both cases | `<what happened to config.toml>` LLMR's settings were removed from llm-router.config.toml and your own settings in it were kept. |

The four full texts seen in the runs:

- "Codex config was restored to what it was before LLMR. LLMR's settings were removed from llm-router.config.toml and your own settings in it were kept. Profile is disabled. Switch it on to undo this. Codex may ask you to log in."
- "Codex config was removed because it did not exist before LLMR. LLMR's settings were removed from llm-router.config.toml and your own settings in it were kept. Profile is disabled. Switch it on to undo this. Codex may ask you to log in." Workbuddy's is the same with its name.
- "Codex config is already absent, as before LLMR. LLMR's settings were removed from llm-router.config.toml and your own settings in it were kept. Profile is disabled. Switch it on to undo this. Codex may ask you to log in."
- "Codex config was deleted after LLMR gave it back, so LLMR left it deleted. LLMR's copies of it are in `<folder>`. Profile is disabled. LLMR's settings were removed from llm-router.config.toml and your own settings in it were kept." Here the new sentence comes after "Profile is disabled.", because that message does not end with the full closing sentence the code looks for. The first F patch had the same order.

The sentence follows the one OpenCode already has, "LLMR's settings were removed from OpenCode config and your own settings were kept." It names no reader. A second sentence for Codex, "Codex reads that file when you start it with --profile llm-router.", was considered and not built: it is untrue on a Codex before 0.134.0 and unverified for Workbuddy, and the docs sentence says it instead.

## Decisions made here, with their evidence

1. **The user's lines are what `codexProfileFileUsersContent` returns,** the same function `main` uses to build the table. Comments and tables of the user's stay (run, route 2 and the round-trip test). On `main` a table in the profile file could not go into `config.toml` and went to a safety copy. Now it stays in the file and no copy is needed.
2. **The `.llmr-original-missing` marker and the file's backups go** (`forgetMissingOriginal`), so the file is the user's from then on. A later pass finds no marker and leaves the file alone, also after the user edits it (run, the second half of the test at line 7538, and mutant M18). A later takeover saves it as `.llmr-original` and the switch-off after that writes it back whole (run, the round-trip test).
3. **The file keeps its mode.** `writeFileAtomic` with no mode keeps the mode the file has (`backup-files.ts` line 126, read), which is 600 from the apply. The first F patch passed `privateFileMode`. It is dropped as one option no test could tell apart.
4. **The branch for a `config.toml` that has the table again is kept as it was.** The file goes and what the table lacks is saved as a copy (run, the new test for it, and mutants M12 to M15).
5. **A profile file with nothing of the user's is removed, as on `main`.** The guard is unchanged (mutant M16).
6. **The function and its flag are renamed,** `returnCodexProfileTable` to `keepUsersCodexProfileLines` and `returned` to `stayed`, and two comments are rewritten, because nothing is returned to `config.toml` any more.
7. **One message for both cases,** and `hadConfig` goes with the second.
8. **Workbuddy takes the same path** (item 3).
9. **The sweep is not touched.** Option E is not built on top of F. F closes route 1 at the restore that follows the sweep, so E's extra step has nothing left to fix (run, the route 1 row).
10. **No Codex version check is added.** LLM Router has none today and the row does not ask for one. It is a row for the register.
11. **One docs sentence,** since what a user finds in `~/.codex` changes.

## PR SF: A Codex switch-off leaves the user's profile settings in the profile file

- [ ] **Depends on:** nothing. The owner's word on item 1 was given on 2026-11-29: F. Branch `fix/codex-profile-settings-stay` from `main`. Line numbers are the file's at `ad31677a`, before any edit.
- [ ] **Files (3):** `packages/core/src/profiles/service.ts`, `packages/core/test/integration/profiles/profile-service.test.mjs`, `docs/src/content/docs/en/configuration/profiles.md`. Nothing else.
- [ ] **The one change:** the side-file step of a Codex or Workbuddy switch-off keeps the user's lines in `llm-router.config.toml` and removes LLM Router's from it. It never writes `config.toml`.
- [ ] **Result you see:** with a System default Codex profile on and a setting of your own in `~/.codex/llm-router.config.toml`, or a `[profiles.llm-router]` table you added to a `config.toml` LLM Router created, switching the profile off leaves `config.toml` without that table and leaves `llm-router.config.toml` holding your lines only. A table you added to a `config.toml` of your own comes back in it, as on `main` ("A second case F does not fix"). `codex -p llm-router` on a current Codex starts with the setting in force, where today it refuses to start. A `config.toml` you deleted is not there again afterwards.
- [ ] **Unit:** the gateway entry is set for every core run: `LLMR_TEST_GATEWAY_ENTRY=<checkout>/node_modules/@the-next-ai/ai-gateway/bin/next-ai-gateway.js`. All counts are run, on the prototype, under a temp home.
  - `node build/test.mjs core && node --test .test-dist/core/test/integration/profiles/profile-service.test.js`: 465 tests, 465 pass, where `ad31677a` gives 462.
  - The restore surface, `.test-dist/core/test/integration/profiles/*.test.js` with `unit/profiles/backup-files.test.js`, `unit/profiles/codex-config-strip.test.js`, `unit/profiles/json-config-strip.test.js` and `unit/web/web-management-server.test.js`: 636 of 636, where `ad31677a` gives 633 of 633.
  - `npm run test:core`: 2727 tests, 2711 pass, 0 fail, 16 skipped, where `ad31677a` gives 2724, 2708, 0 and 16 (the base run by the audit).
  - `npm run test:architecture`: 226 of 226. `npm run typecheck` and `npm run lint` pass.
- [ ] **Live (review-gated: the PR changes a message a user sees, and the program's Global Constraints, which bind this plan, have such a PR wait for the owner's look before its merge, unless he says otherwise):** the owner's look, on the VM, with Codex 0.134.0 or later installed. Nobody has looked at anything in a window.
  1. Switch the Codex System default profile on. Add the line `sandbox_mode = "read-only"` at the end of `~/.codex/llm-router.config.toml`. Press **Restore original settings**. Pass: the message ends "LLMR's settings were removed from llm-router.config.toml and your own settings in it were kept. Profile is disabled. Switch it on to undo this. Codex may ask you to log in.", `~/.codex/config.toml` has no `[profiles.llm-router]` table, and `~/.codex/llm-router.config.toml` holds that one line.
  2. In a terminal, `codex -p llm-router`. Pass: Codex starts and does not print "cannot be used while".
  3. Read the message once more for its wording, and the docs sentence on the Profiles page of the docs site.
- [ ] **Perf:** none measured. The step reads the same two files as before and makes one write, to the profile file where it was to `config.toml`.

#### Task SF.1: The switch-off keeps the user's lines in the profile file

**Files:**
- Modify: `packages/core/src/profiles/service.ts`, `packages/core/test/integration/profiles/profile-service.test.mjs`

- [ ] **Step 1: The failing tests.** Six tests change and three are new. All are in `profile-service.test.mjs`.

The whole test at line 7503, "a profile table the user added to a Workbuddy config LLM Router created comes back, and the message names Workbuddy", becomes

```js
test("a profile table the user added to a Workbuddy config LLM Router created stays in the profile file, and the message names Workbuddy", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedWorkbuddyProfile(async ({ config, restore, workbuddyConfigFile, workbuddyHome }) => {
    writeFileSync(workbuddyConfigFile, `${readFileSync(workbuddyConfigFile, "utf8")}\n[profiles.llm-router]\napproval_policy = "never"\n`);
    await applyProfileConfig(config);
    const result = await restore();
    assert.equal(existsSync(workbuddyConfigFile), false);
    assert.equal(readFileSync(path.join(workbuddyHome, "llm-router.config.toml"), "utf8"), "approval_policy = \"never\"\n");
    assert.equal(
      result.clients.find((status) => status.client === "workbuddy")?.message,
      "Workbuddy config was removed because it did not exist before LLMR. LLMR's settings were removed from llm-router.config.toml and your own settings in it were kept. Profile is disabled. Switch it on to undo this. Workbuddy may ask you to log in."
    );
  });
});
```

The whole test at line 7538, "a profile table the user added to a Codex config LLMR created comes back once at the restore", becomes

```js
test("a profile table the user added to a Codex config LLMR created stays in the profile file at the restore, and the config is not written again", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    const { codexConfigFile, codexDir, config } = fixture;
    const profileFile = path.join(codexDir, "llm-router.config.toml");
    for (const policy of ["never", "on-request"]) {
      writeFileSync(codexConfigFile, `${readFileSync(codexConfigFile, "utf8")}\n[profiles.llm-router]\napproval_policy = "${policy}"\nsandbox_mode = "read-only"\n`);
      config.profile.profiles.find((profile) => profile.id === "default-codex").showAllSessions = policy === "never";
      await applyProfileConfig(config);
      assert.doesNotMatch(readFileSync(codexConfigFile, "utf8"), /approval_policy/, policy);
      assert.deepEqual(readFileSync(profileFile, "utf8").match(/^(?:approval_policy|sandbox_mode) = .*$/gm).sort(), [`approval_policy = "${policy}"`, "sandbox_mode = \"read-only\""], policy);
    }
    await replacePersistedAppConfig(config);
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    assert.equal(result.status.changed, true);
    assert.equal(result.status.message, `Codex config was removed because it did not exist before LLMR. LLMR's settings were removed from llm-router.config.toml and your own settings in it were kept.${disabledCodexSentence}`);
    assert.equal(readFileSync(profileFile, "utf8"), "approval_policy = \"on-request\"\nsandbox_mode = \"read-only\"\n");
    assert.deepEqual(readdirSync(codexDir), ["llm-router.config.toml"]);
    writeFileSync(profileFile, "# mine\n\napproval_policy = \"on-request\"\n");
    const again = (await applyProfileConfig(await loadAppConfig())).clients.find((status) => status.client === "codex");
    assert.equal(again.message, `Codex config is absent, so LLMR had nothing to restore.${disabledCodexSentence}`);
    assert.equal(again.changed, false);
    assert.equal(readFileSync(profileFile, "utf8"), "# mine\n\napproval_policy = \"on-request\"\n");
    assert.deepEqual(readdirSync(codexDir), ["llm-router.config.toml"]);
  });
});
```

The test at line 8177 gets a new first line

```js
test("a profile table the user adds to a Codex config replaces their settings in LLMR's profile file whole, the earlier ones are kept as a copy, and it stays there at the restore", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
```

and its last seven statements, lines 8202 to 8208, from `const result = await recoverGlobalAgentProfile("default-codex");` to `assert.equal(existsSync(profileFile), false, name);`, become

```js
      const result = await recoverGlobalAgentProfile("default-codex");
      assert.equal(result.status.ok, true, result.status.message);
      const restored = readFileSync(codexConfigFile, "utf8");
      assert.doesNotMatch(restored, /^\[profiles\.llm-router\]/m, `${name}: ${restored}`);
      assert.equal(restored.includes(moved), false, name);
      assert.match(restored, /\[mcp_servers\.after\]\ncommand = "after"/, name);
      assert.doesNotMatch(restored, /model_providers|LLMR|llmr-/, name);
      assert.equal(readFileSync(profileFile, "utf8"), moved, name);
```

The test at line 8213 gets a new first line

```js
test("a profile table the user adds to a Codex config LLMR created moves to the profile file whole and stays there whole", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
```

and its three statements at lines 8228 to 8230, from `await recoverGlobalAgentProfile("default-codex");` to the second `assert.deepEqual(safetyCopies(profileFile), [], name);`, become

```js
        await recoverGlobalAgentProfile("default-codex");
        assert.equal(existsSync(codexConfigFile), false, name);
        assert.equal(readFileSync(profileFile, "utf8"), moved, name);
        assert.deepEqual(safetyCopies(profileFile), [], name);
```

The whole test at line 8250, "a restore that writes the original Codex config back says so, and that the user's profile settings are in it again", becomes

```js
test("a restore that writes the original Codex config back says so, and that the user's settings in the profile file were kept", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir }) => {
    const profileFile = path.join(codexDir, "llm-router.config.toml");
    writeFileSync(profileFile, `${readFileSync(profileFile, "utf8")}approval_policy = "never"\n`);
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.message, `Codex config was restored to what it was before LLMR. LLMR's settings were removed from llm-router.config.toml and your own settings in it were kept.${disabledCodexSentence}`);
    assert.equal(readFileSync(codexConfigFile, "utf8"), "model = \"gpt-mine\"\n");
    assert.equal(readFileSync(profileFile, "utf8"), "approval_policy = \"never\"\n");
  }, plantCodexOriginal("model = \"gpt-mine\"\n"));
});
```

The whole test at line 8658, "a save that puts the user's profile table back into a Codex config they deleted says it changed the file", becomes

```js
test("a save after the user deleted a Codex config LLMR created leaves it deleted, keeps their profile settings in the profile file and says it changed that file", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, config }) => {
    writeFileSync(codexConfigFile, `${readFileSync(codexConfigFile, "utf8")}\n[profiles.llm-router]\napproval_policy = "never"\n`);
    await applyProfileConfig(config);
    rmSync(codexConfigFile);
    await switchOff(config, "default-codex");
    const [status] = await reconcileProfileApiKeys(config);
    assert.equal(existsSync(codexConfigFile), false);
    assert.equal(readFileSync(path.join(codexDir, "llm-router.config.toml"), "utf8"), "approval_policy = \"never\"\n");
    assert.equal(status.changed, true, status.message);
    assert.equal(status.message, `Codex config is already absent, as before LLMR. LLMR's settings were removed from llm-router.config.toml and your own settings in it were kept.${disabledCodexSentence}`);
  });
});
```

Directly after it, each after one blank line, the three new tests:

```js
test("a Codex config the user deletes after a sweep gave it back is not written again by the restore, and their settings stay in the profile file", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, config }) => {
    const profileFile = path.join(codexDir, "llm-router.config.toml");
    writeFileSync(profileFile, `${readFileSync(profileFile, "utf8")}sandbox_mode = "read-only"\n`);
    const profile = config.profile.profiles.find((item) => item.id === "default-codex");
    restoreInactiveGlobalProfileConfigs([{ ...profile, enabled: false }]);
    assert.equal(readFileSync(codexConfigFile, "utf8"), "model = \"gpt-mine\"\n");
    assert.equal(existsSync(profileFile), true);
    rmSync(codexConfigFile);
    await switchOff(config, "default-codex");
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    assert.equal(existsSync(codexConfigFile), false);
    assert.equal(readFileSync(profileFile, "utf8"), "sandbox_mode = \"read-only\"\n");
    assert.deepEqual(readdirSync(codexDir), ["llm-router.config.toml"]);
    assert.match(result.status.message, /^Codex config was deleted after LLMR gave it back, so LLMR left it deleted\. LLMR's copies of it are in .+\. Profile is disabled\. LLMR's settings were removed from llm-router\.config\.toml and your own settings in it were kept\.$/);
  }, plantCodexOriginal("model = \"gpt-mine\"\n"));
});

test("the user's settings a Codex restore left in the profile file are still there after the profile is switched on and off again", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, config }) => {
    const profileFile = path.join(codexDir, "llm-router.config.toml");
    writeFileSync(profileFile, `${readFileSync(profileFile, "utf8")}sandbox_mode = "read-only"\n\n[features]\nweb_search = true\n`);
    await recoverGlobalAgentProfile("default-codex");
    const kept = "sandbox_mode = \"read-only\"\n\n[features]\nweb_search = true\n";
    assert.equal(readFileSync(profileFile, "utf8"), kept);
    assert.deepEqual(safetyCopies(profileFile), []);
    config.profile.profiles.find((item) => item.id === "default-codex").enabled = true;
    await applyProfileConfig(config);
    assert.match(readFileSync(profileFile, "utf8"), /^model_provider = "llm-router"$/m);
    await replacePersistedAppConfig(config);
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.message, `Codex config was restored to what it was before LLMR.${disabledCodexSentence}`);
    assert.equal(readFileSync(profileFile, "utf8"), kept);
    assert.equal(readFileSync(codexConfigFile, "utf8"), "model = \"gpt-mine\"\n");
    assert.deepEqual(readdirSync(codexDir).sort(), ["config.toml", "config.toml.llmr-original", "llm-router.config.toml"]);
  }, plantCodexOriginal("model = \"gpt-mine\"\n"));
});

test("a Codex restore that gives back a config with the user's own profile table removes the profile file and keeps what the table lacks as a copy", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  for (const [added, copies] of [["", 0], ["sandbox_mode = \"danger-full-access\"\n", 0], ["approval_policy = \"never\"\n", 1], ["\n[features]\nweb_search = true\n", 1]]) {
    await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir }) => {
      const profileFile = path.join(codexDir, "llm-router.config.toml");
      writeFileSync(profileFile, `${readFileSync(profileFile, "utf8")}${added}`);
      const result = await recoverGlobalAgentProfile("default-codex");
      assert.equal(readFileSync(codexConfigFile, "utf8"), "model = \"gpt-mine\"\n\n[profiles.llm-router]\nsandbox_mode = \"danger-full-access\"\n", added);
      assert.equal(existsSync(profileFile), false, added);
      assert.equal(safetyCopies(profileFile).length, copies, added);
      assert.equal(result.status.message.includes("were kept"), false, result.status.message);
      assert.equal(result.status.message.includes("LLMR kept a copy of what else you had in llm-router.config.toml at"), copies === 1, result.status.message);
    }, plantCodexOriginal("model = \"gpt-mine\"\n\n[profiles.llm-router]\nsandbox_mode = \"danger-full-access\"\n"));
  }
});
```

- [ ] **Step 2: Run it.** `node build/test.mjs core && node --test .test-dist/core/test/integration/profiles/profile-service.test.js`. Expected (run, on `ad31677a`, `logs/red.log`): 465 tests, 457 pass, 8 fail. The eight are the six changed tests and the first two new ones. The third new test, "a Codex restore that gives back a config with the user's own profile table removes the profile file and keeps what the table lacks as a copy", passes before and after: it pins the branch this task must not change.
- [ ] **Step 3: The caller**, in `restoreDisabledCodexProfile`. The line `const hadConfig = existsSync(configFile);` (line 3524) goes. The lines from `const name = codexCompatibleClientName(profile.agent);` to `const changed = status.changed || returned;` (lines 3525 to 3535) become

```ts
  const name = codexCompatibleClientName(profile.agent);
  const suffix = staysDisabled ? ` Profile is disabled. Switch it on to undo this. ${name} may ask you to log in.` : "";
  try {
    const { copy, stayed } = restoreCodexSideFiles(profile, configFile, providerId);
    const base = suffix && status.message.endsWith(suffix) ? status.message.slice(0, -suffix.length) : status.message;
    const message = stayed
      ? `${base} LLMR's settings were removed from ${providerId}.config.toml and your own settings in it were kept.${base === status.message ? "" : suffix}`
      : status.message;
    const changed = status.changed || stayed;
```

- [ ] **Step 4: The step itself.** The comment and signature of `restoreCodexSideFiles` and its first three lines (lines 3544 to 3548) become

```ts
// Runs after config.toml is settled, so the profile file is compared with a profile table the snapshot gave back.
function restoreCodexSideFiles(profile: ProfileConfig, configFile: string, providerId: string): { copy?: string; stayed: boolean } {
  const dir = path.dirname(configFile);
  const profileFile = path.join(dir, `${providerId}.config.toml`);
  const result = keepUsersCodexProfileLines(configFile, profileFile, providerId);
```

and the whole of `returnCodexProfileTable` with the two comment lines above it (lines 3567 to 3599) becomes

```ts
// What the user has in the profile file is theirs: an apply moved their `[profiles.<provider>]` table into it, or they wrote there since.
// It stays in that file, where Codex 0.134.0 and later reads a profile, and only LLMR's lines leave. It is never written into config.toml: Codex refuses `--profile` beside a `[profiles.<provider>]` table there.
function keepUsersCodexProfileLines(configFile: string, profileFile: string, providerId: string): { copy?: string; stayed: boolean } {
  if (!existsSync(profileFile)) {
    return { stayed: false };
  }
  const current = readFileSync(profileFile, "utf8");
  const usersContent = (content: string) => codexProfileFileUsersContent(content, providerId);
  const kept = usersContent(current);
  const originalFile = originalBackupFilePath(profileFile);
  if (existsSync(originalFile)) {
    // The original is about to be written back over whatever was added to the file since.
    return { copy: kept !== usersContent(readFileSync(originalFile, "utf8")) ? saveConfigSafetyCopy(profileFile, current) : undefined, stayed: false };
  }
  if (!kept || !existsSync(originalMissingFilePath(profileFile))) {
    return { stayed: false };
  }
  const config = existsSync(configFile) ? readFileSync(configFile, "utf8") : "";
  const profileHeader = `profiles.${tomlKey(providerId)}`;
  if (!scanTomlStatements(config).some(({ kind, table }) => kind === "header" && (table === profileHeader || table === `[[${profileHeader}]]`))) {
    writeFileAtomic(profileFile, `${kept}\n`);
    forgetMissingOriginal(profileFile);
    return { stayed: true };
  }
  // The config.toml LLMR gave back holds the user's own profile table again, so the file goes, and what the table lacks is saved as a copy first.
  const tableStart = firstCodexTableIndex(kept);
  const body = (tableStart === -1 ? kept : kept.slice(0, tableStart)).trim();
  const settings = (text: string) => scanTomlStatements(text).filter(({ kind }) => kind === "assignment").map(({ lines }) => lines.join("").trim());
  const inConfig = new Set(settings(codexProfileTableBody(config, providerId)));
  return { copy: tableStart !== -1 || settings(body).some((setting) => !inConfig.has(setting)) ? saveConfigSafetyCopy(profileFile, current) : undefined, stayed: false };
}
```

- [ ] **Step 5: Run it again.** Expected (run, `logs/green.log`): 465 tests, 465 pass. `npm run typecheck` and `npm run lint` pass (run).
- [ ] **Step 6: Commit.** `fix(profiles): keep the user's Codex profile settings in the profile file at a switch-off`

#### Task SF.2: The docs sentence, and the gate

**Files:**
- Modify: `docs/src/content/docs/en/configuration/profiles.md`

- [ ] **Step 1: The sentences.** The audit rewrote the drafter's text below, which said the user's settings stay in the file at every switch-off. That is untrue after the first cycle and for a table added to a `config.toml` the user already had (run, "A second case F does not fix" and "After the first switch-off"). The prototype's `docs.patch` holds the old text. In the **Codex** bullet under "Restore original settings" (line 222), after its last sentence, which ends "so do not write it back while the profile is on.", add in the same bullet:

```md
 While the profile is on, LLMR keeps its profile settings in `llm-router.config.toml` beside `config.toml`, and moves a `[profiles.llm-router]` table you add to `config.toml` into that file. When you switch the profile off, LLMR removes its own lines from that file and leaves your settings in it, and deletes the file only when nothing of yours is left. It does not write them into `config.toml`. From then on the file is yours. The next time you switch the profile on and off, LLMR puts it back as it was and keeps anything you added to it meanwhile in a copy, whose path the message gives. A `[profiles.llm-router]` table you add to a `config.toml` you already had comes back in `config.toml`. Codex 0.134.0 and later reads that file when you start it with `--profile llm-router`, and refuses `--profile` while `config.toml` has a `[profiles.llm-router]` table.
```

- [ ] **Step 2: The gate.** `npm run typecheck`, `npm run lint`, `npm run test:architecture` (226 of 226) and `npm run test:core` with the gateway entry set (2727 tests, 2711 pass, 0 fail, 16 skipped) (all run, `logs/final-gate.log` and `logs/final-core.log`). The docs build was not run.
- [ ] **Step 3: Commit.** `docs(profiles): say where a Codex switch-off leaves your own profile settings`

## The six tests

| Line | Name today | Pins today | Name and pin with this plan |
|---|---|---|---|
| 7503 | a profile table the user added to a Workbuddy config LLM Router created comes back, and the message names Workbuddy | `config.toml` is exactly the table, and the "now holds only your own profile settings" message with Workbuddy's name | "… stays in the profile file, and the message names Workbuddy": `config.toml` is absent, the profile file is exactly the line, and the new message with Workbuddy's name |
| 7538 | a profile table the user added to a Codex config LLMR created comes back once at the restore | after two applies, `config.toml` is exactly the newest table, it is the only file in the folder, and the message | "… stays in the profile file at the restore, and the config is not written again": the profile file is exactly the two lines and is the only file, `changed` is true, the new message, and a later save over a file the user has edited since reports nothing and leaves it byte for byte |
| 8177 | a profile table the user adds to a Codex config replaces their settings in LLMR's profile file whole, and the earlier ones are kept as a copy | for seven awkward tables, the restored `config.toml` holds the table once and the profile file is gone | "…, the earlier ones are kept as a copy, and it stays there at the restore": the restored `config.toml` has no such table and none of its lines, and the profile file is exactly the moved lines. The first half of the test is unchanged |
| 8213 | a profile table the user adds to a Codex config LLMR created moves to the profile file whole and comes back whole | for the same seven, with and without a profile file, `config.toml` is exactly the table | "… and stays there whole": `config.toml` is absent and the profile file is exactly the moved lines |
| 8250 | a restore that writes the original Codex config back says so, and that the user's profile settings are in it again | `config.toml` is the original plus the table, and the "are in it again" message | "… says so, and that the user's settings in the profile file were kept": `config.toml` is exactly the original, the profile file is exactly the line, and the new message |
| 8658 | a save that puts the user's profile table back into a Codex config they deleted says it changed the file | `config.toml` exists again with the line, and `changed` is true | "a save after the user deleted a Codex config LLMR created leaves it deleted, keeps their profile settings in the profile file and says it changed that file": `config.toml` is absent, the profile file is exactly the line, `changed` is true, and the new message |

The three new tests: F-RESTORE-39's own scenario (a sweep, a delete, the button), the round trip through a second takeover, and the unchanged branch for a `config.toml` that has the table again, in four cases.

## Mutants

Twenty, each one edit to the prototype's `service.ts`, each run against `profile-service.test.js` (run, `tools/mutate.py`, `logs/mutants.log`). 19 fail at least one test. 1 survives.

| # | The edit | Result |
|---|---|---|
| M1 | the new sentence is never added | fails 12 |
| M2 | the new sentence drops the closing "Profile is disabled. …" | fails 4 |
| M3 | a kept file is not reported as a change | fails 1, the test at 8658 |
| M4 | the header check is inverted | fails 17 |
| M5 | a plain `[profiles.llm-router]` header in `config.toml` is not seen | fails 9 |
| M6 | a `[[profiles.llm-router]]` header in `config.toml` is not seen | **survives.** The condition is `main`'s, unchanged, and no test on `main` has such a header either |
| M7 | LLM Router's lines are not taken out of the kept file | fails 8 |
| M8 | the kept file is written whole | fails 8 |
| M9 | the marker is not removed | fails 8 |
| M10 | a kept file reports `stayed: false` | fails 5 |
| M11 | the lines are written to `config.toml` | fails 8 |
| M12 | a table in the profile file needs no copy | fails 1, the third new test |
| M13 | a setting the table lacks needs no copy | fails 6 |
| M14 | the "lacks" test is inverted | fails 6 |
| M15 | no copy when `config.toml` has the table | fails 6 |
| M16 | a profile file with nothing of the user's is kept | fails 10 |
| M17 | the kept file ends without a newline | fails 8 |
| M18 | a profile file LLM Router did not create is rewritten | fails 1, the second half of the test at 7538. It survived until that half was added. *(Noted 2026-11-30: the test at 7538 is the one this plan renames "a profile table the user added to a Codex config LLMR created stays in the profile file at the restore, and the config is not written again". A reviewer of PR 219, with its own form of the mutant, names that test as the one that kills it.)* |
| M19 | the new sentence goes after the closing sentence | fails 4 |
| M20 | the copy sentence is dropped | fails 3 |

The audit reran M3, M6, M9, M16 and M18 with its own runner and got the results above, and ran ten of its own on the changed lines (run, the audit's). Killed: only the marker removed and the backups kept (1), the branch for a file with an original removed (1), that branch reporting `stayed` (1), the closing sentence always appended (1), `changed` only when `stayed` (4), `config.toml` read as empty (9), the side file restored before the keep step (15), a missing profile file reporting `stayed` (4). **Survived two:** the kept file written with `privateFileMode` (decision 3's dropped option; it differs only for a file whose mode is not 600, such as a read-only one, which the audit's run showed keeps 400), and the header built without `tomlKey` (the same for `llm-router`, and the same line on `main`).

## How this was checked

- The final tree is `prototype.patch` on `ad31677a` (run, `git diff` against the saved patch, equal).
- `tools/check-plan.py` reads this file and the scratch tree: every fenced block must be found whole in the tree the patch builds, and every line the patch adds must be in a block. Result (run, `logs/check-plan.txt`): 13 blocks, 0 mismatches, and of the 105 lines the patch adds, 104 are in this text word for word. The one that is not is the docs bullet, a single long line of which Task SF.2 gives the added sentences. The test blocks were filled into this text from the scratch tree by `tools/make-plan.py`, not typed. Since the audit rewrote the docs block, that block no longer matches `docs.patch`. The other twelve blocks are unchanged, and the audit's build from them equals the prototype's `service.ts` and test file byte for byte (run).
- The real home: every run had `HOME`, `LLMR_INTERNAL_HOME_DIR` and its three sister variables on a `mktemp` folder, and every `codex` command had `CODEX_HOME` on one too. `~/.codex/config.toml` was last modified on 2026-11-13 and `~/.claude/settings.json` at 11:04 on 2026-11-29, both before the first run (run, `stat`).

## Limits

- **A Codex before 0.134.0** does not read the kept file with `-p` (read, not run). See "Codex versions".
- **A `[profiles.llm-router]` table in the user's own original `config.toml`** comes back with the original, and a current Codex refuses `-p llm-router` there, as before the takeover.
- **Workbuddy:** nothing shows which of the two places Workbuddy reads. Not run against Workbuddy.
- **A `show_all_sessions = true` of the user's own** at the top of the profile file is taken for LLM Router's and leaves with its lines, as on `main`, and no copy holds it (item 4).
- **In the "left it deleted" message the new sentence follows "Profile is disabled."** and the closing "Switch it on to undo this." is not there, as before.
- **A profile file that had an original** (the user had their own `llm-router.config.toml` before the takeover) is handled as on `main`: the original is written back, and what was added since goes to a safety copy.
- **A table added while on to a `config.toml` the user already had** comes back in `config.toml` and `-p` is refused, as on `main` (run, the audit's).
- **After the first cycle** a line added to the kept file while the profile is on ends only in a safety copy, as on `main` (run, the audit's).
- **Run by the audit, not by a test in the plan:** a profile file that is a link (the link stays, its target holds the user's line), a read-only profile file (rewritten, mode 400 kept), two processes on one home, the quit path through `restoreGlobalProfileConfigsOnExit` (the user's line stays, and a relaunch and a switch-off give the file back with it once), a scope change to LLMR-only while on, and a file holding only LLM Router's lines (removed, with its marker). A `[[profiles.x]]` array header the user writes into the profile file stays there under F and makes `codex -p llm-router` exit 1 on 0.172.0 ("invalid type: map, expected a string in `profiles.x`"), where `main` moves it to a copy. It is the user's own invalid line.
- **Not run:** Windows, the docs build, an interactive Codex session, anything in a window.

## For the register, not built here

1. **F-RESTORE-39 and F-CODEX-11** close when this PR merges: item 1 is answered F. Both rows carry his answer and name this plan.
2. **F-CODEX-12, limit:** a `[profiles.llm-router]` table in the user's own original `config.toml` comes back at the switch-off, and Codex 0.134.0 and later then refuses `-p llm-router`. The same on `main`. Run, `logs/probe-final.txt` and `logs/codex-0.172.0.txt`. A sentence in the restore message or the docs is the smallest fix. Not decided.
3. **F-CODEX-15, decide:** LLM Router states no minimum Codex version and checks none, and it always writes the profile-file format and starts Codex with `--profile`, which before 0.134.0 reads a table LLM Router removes. Read and inferred, not run. A docs line "Codex 0.134.0 or later" is the smallest fix.
4. **F-CODEX-16, limit, which he accepted with item 3 (this list first said decide):** nothing shows that Workbuddy reads `llm-router.config.toml` or a `[profiles.llm-router]` table. LLM Router writes the first and starts Workbuddy's CLI with `--profile`. Read, its own settings page and a web search. Needs a run against an installed Workbuddy.
5. **F-TEST-71, test:** no test has a `[[profiles.llm-router]]` array-of-tables header in a given-back `config.toml` (mutant M6, on `main` too).
6. **F-CODEX-17, remediation:** a `show_all_sessions = true` of the user's own in the profile file is removed with LLM Router's lines at a switch-off and saved nowhere. Read, `service.ts` line 3601. The same on `main`, where it was left out of the table written back.
7. **F-RESTORE-46, remediation:** in the "deleted after LLMR gave it back" message, a sentence added by the side-file step lands after "Profile is disabled." because that message ends differently from the others.
8. **F-CODEX-13, limit:** a `[profiles.llm-router]` table the user adds while the profile is on to a `config.toml` they had before it comes back in `config.toml` at the switch-off, and Codex 0.134.0 and later then refuses `-p llm-router`. The same on `main` and under F. Run, the audit's.
9. **F-CODEX-14, limit:** after the first switch-off the kept file is the user's, and a line added to it while the profile is on again ends only in a safety copy at the next switch-off, not in the live file. The same on `main` for a profile file that had an original. Run, the audit's ("After the first switch-off").

The ids were given on 2026-11-29 in [`2026-11-27-open-findings.md`](../2026-11-27-open-findings.md), with his answers. None of items 2 to 9 is built by this plan, and none is decided beyond what "The owner's answers" above records.
