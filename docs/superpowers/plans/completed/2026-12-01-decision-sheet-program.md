# Decision Sheet Program Implementation Plan

> **Archived on 2026-12-02 UTC. Complete:** all nine PRs are merged, gates G-5 and G-6 are done, and 9.4.0 ships the work. What is left of its review findings is in [`../2026-12-01-remaining-work-program.md`](../2026-12-01-remaining-work-program.md).

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Status, 2026-12-01 UTC.** Written from the fourth research round. Audited on 2026-12-01 UTC by three reviewers on other models, two of which built PRs 1, 4, 6.9, 9.3 and 9.6 from this text. Their corrections are applied. Approved by the owner on 2026-12-01 UTC. PR 1 is merged as PR 239 (`5b147082`), with one change from this text: the test compares the job's whole condition to one exact string, after a review showed that clause-by-clause matches let a regrouped condition pass. PR 2 is merged as PR 241 (`2035507a`). PR 3 is on `main` (`06853838`, `3cac1c38` and the register commit after them). PR 4 is merged as PR 242 (`0b67117a`). PR 5 is merged as PR 243 (`5b8725b3`). PR 6 is merged as PR 244 (`7f847790`), with the redirect rule the owner chose on 2026-12-01 UTC in place of the rule in Task 6.9's first text, and with one addition he asked for, the background start for the Electron spec. PR 7 is complete: two fork PRs merged into `llmr` (`9cc4fd7`) and released as `v1.0.22-llmr.6` (`f130cde`, gates G-1 to G-4). PR 8 is merged as PR 246 (`1dd6a13d`). PR 9 is merged as PR 249 (`7cc50a60`), with the changes its "Landed" note lists. Every PR is done. Gate G-5 is done (2026-12-02 UTC, the note under it says what the run showed), and gate G-6 is done: 9.4.0 was released on 2026-12-02 UTC. The plan is complete.
>
> Every path, function, line and test name was read at `main` `f7df6372`, and at the fork's `llmr` `bcee27a` (`v1.0.22-llmr.5`) for PR 7. The research prototypes were made at `b1804e82`. The only commits since change the register, so each patch still applies.
>
> Reference patches, all under `private/research/completed/2026-12-01-round4/`. A builder compares against them and does not apply them. PR 1: `audit/a/pr1-task1.1.patch`. PR 2: the four patches under `tests/`. PR 3: `export/item10-pricing-docs.patch`. PR 4: `audit/a/pr4-built-from-plan.patch`. PR 5: `audit/a/pr5-research-patch-plus-plan-tests.patch`. PR 6: `hardening/hardening-all.patch` and `alerts/alert-40-34.patch`, and for Task 6.9 and the tool hub line of Task 6.4 `audit/b/pr6-built.patch`. PR 7: `fork/fork-llmr6.patch`. PR 8: `fork/llmr-move.patch`. PR 9: `binding/stable-login-binding.patch`, and for Tasks 9.3 and 9.6 `audit/b/pr9-built.patch` on top of it.
>
> Labels on a measurement: run, read or inferred, with who did it (research, auditor, lead, fix round).

**Goal:** Build the owner's decision sheet of 2026-12-01 as nine pull requests, each small enough to review alone, so that six code scanning alerts close by code, three flaky tests and one product loss stop, the data export is consistent at any size, and a local login is bound to its provider by an id.

**Architecture:** Nine PRs in the landing order the lead fixed. The first three are CI, tests and docs. PRs 4 and 5 are product fixes with public detail. PRs 6 to 9 are security work. The gateway fork is released between them, and LLM Router moves to that release in one PR that is never split. Each PR was prototyped by the research, and the prototype is a reference to compare against, not a file to apply.

**Tech Stack:** TypeScript on Node 24, React 19, `node:test` with `node:assert/strict`, better-sqlite3 13 (SQLite 3.54), undici 8 in LLM Router and undici 6 in the gateway package, esbuild, GitHub Actions. The fork `jrmatherly/llmr-gateway` uses vitest.

**Spec:** An executor reads both.
- Section 10 of [`../../research/completed/2026-11-30-open-items-research.md`](../../research/completed/2026-11-30-open-items-research.md), the public record of the fourth round.
- `private/research/completed/2026-12-01-round4/DECISIONS.md` (git-ignored, on the owner's Mac), the lead's decisions. They bind this plan, also where a research note beside them recommends something else. `audit/RULINGS.md` beside it holds the lead's rulings on the audit, and wins over an audit item it changes.
- For PRs 1, 6, 7, 8 and 9 the private companion, `private/plans/completed/2026-12-01-decision-sheet-private-detail.md`, keyed by the task numbers used here. This repository is public, so the description of each fault, the inputs that show it and the assertions that would reveal it are only there. A builder of those PRs reads the companion task before the task here.

## Global Constraints

- npm only. `npm ci` in a fresh worktree before anything else.
- Every task is test-first, apart from the three that say why they cannot be. The first failing-test step checks this text. If the test does not fail for the stated reason, stop and report.
- No `npm run test:e2e`, no Playwright, no Electron window, no desktop app, no Docker unless a step names it. Never start `claude`, `codex` or `llmr`. No real database is opened.
- Nothing is read or written under the real home. The package suites (`npm run test:core`, `test:ui`, `test:electron`, `test:cli`, `test:architecture`) isolate the home themselves. A single core test file does not, so it is run only through this wrapper, called `ONE` below:

  ```bash
  node build/test.mjs core && node --input-type=module -e '
  import { mkdtempSync } from "node:fs"; import { tmpdir } from "node:os"; import path from "node:path"; import { spawnSync } from "node:child_process";
  import { isolateTestHome } from "./build/test-home-env.mjs";
  const env = isolateTestHome(mkdtempSync(path.join(tmpdir(), "llmr-one-")), { ...process.env, LLMR_TEST_GATEWAY_ENTRY: path.resolve("node_modules/@the-next-ai/ai-gateway/bin/next-ai-gateway.js") });
  process.exit(spawnSync(process.execPath, ["--test", ...process.argv.slice(1)], { env, stdio: "inherit" }).status ?? 1);
  ' -- .test-dist/core/test/<unit|integration>/<path>.test.js
  ```

  `ONE <arguments>` below means this command with `<arguments>` after the `--`. Extra `node --test` flags such as `--test-name-pattern=...` go after `--`, before the file. Without the `--`, Node takes a flag as its own option and the child runs every test of the file (run, auditor and lead). Do not pass `--scope` to `build/test.mjs`. A test that imports a module that does not exist yet fails in `node build/test.mjs core`, with esbuild's "Could not resolve", and not in the test run.
- Wire tests need `LLMR_TEST_GATEWAY_ENTRY="$PWD/node_modules/@the-next-ai/ai-gateway/bin/next-ai-gateway.js"`. The wrapper sets it. For the whole suite: `LLMR_TEST_GATEWAY_ENTRY="$PWD/node_modules/@the-next-ai/ai-gateway/bin/next-ai-gateway.js" npm run test:core`.
- Loopback only. A test serves its own fixture on `127.0.0.1` or stubs `fetch`. The suite fails on any other host.
- Generated files are never hand-edited: `package-lock.json` (npm writes it), `packages/core/models.json`, `packages/ui/src/generated/`, every `dist/` and `.test-dist/`. Never run `npm run build:assets` or `npm run models:build` on a branch.
- The gate before a PR: `npm run typecheck`, `rtk bypass npm run lint`, `npm run test:architecture`, the core suite with the gateway entry set, and `npm run test:ui` or `npm run test:electron` when the branch changes that package. The commit gate runs the first three on every `git commit`.
- Code goes through a branch and a squash-merged PR. Docs-only changes go straight to `main`. One commit per task.
- A merge needs the owner's word, once per PR. A push or a tag on `jrmatherly/llmr-gateway` needs his word each time.
- A task builds what its text says and nothing else. Anything else found goes into the register with its evidence.
- Security fault details stay out of this repository. That covers commit messages, PR titles and bodies, review comments, branch names and the register, until the fix is released. A test or file name that describes a trigger is in the companion and enters the repository only in the commit that fixes the fault. Register rows for PRs 1, 6, 7, 8 and 9 are written in the neutral words of row F-GATEWAY-73.
- `pr-review-toolkit` reviewers run with `model: "opus"`.
- Style: double quotes, semicolons, two-space indent, `node:` imports first, `type` aliases, no comment except a non-obvious why.

## The owner's gates

A merge of each PR needs his word once, and is not repeated in this table.

| Gate | What he is asked | What it unlocks |
|---|---|---|
| G-1 | Push the fork branch `fix/gateway-upstream-and-reason` and open its PR on `jrmatherly/llmr-gateway` | The fork's CI run on the two commits (Task 7.3 Step 2) |
| G-2 | Merge that PR into `llmr` | The release commit (Task 7.3 Step 4) |
| G-3 | Push `llmr` with the release commit | The tag (Task 7.3 Step 6) |
| G-4 | Push the tag `v1.0.22-llmr.6` | The fork's Release run and its tarball, which PR 8 installs |
| G-5 | Add the ruleset rule "Require code scanning results" for CodeQL at "High or higher", after PR 6 and PR 1 are merged and the open count is zero | The throwaway PR that proves the rule (the section after PR 9) |
| G-6 | The next release of LLM Router | `npm run release`, with the release-note lines this plan lists |

## Review Focus

Five conditions the specification implies, a user is most likely to meet, and no prototype test exercised. Each has a test in the task that owns the code.

1. **A gateway that drains for longer than the old 2.5 seconds while the next start is already waiting.** A user who restarts during a slow stop expects no lost Logs rows and no killed runtime. Pinned in Task 4.1 (`stopGatewayChild leaves a child that drains for three seconds to exit on its own`) and Task 4.2 (`F-GATEWAY-72 a previous runtime that drains for three seconds, inside its grace, exits on its own`).
2. **An export while one database cannot be read.** A user expects an error that names the cause and no half-written file in Downloads. Pinned in Task 5.2 (`an export stops with the database's error and leaves no file when a database cannot be read`).
3. **A provider or MCP server whose own host answers with a redirect to a neighbouring path.** A user with a trailing-slash mismatch expects LLM Router's own checks to keep working, and an error that names the address when they do not. Pinned in Task 6.9 (two of its tests, named in the companion, one built and run by an auditor against a real loopback server).
4. **The first start after the upgrade with a login whose files cannot be read.** A user who is logged out of an agent that day expects nothing sent, a line that says what to do, and the login back on a later start with no action. Pinned in Task 9.3 (its second test) and Task 9.6 (`a saved provider that holds the login key and has no bound login says to import it again`).
5. **A config saved by the new version and opened by 9.3.1.** A user who goes back a version expects each login to work as before. Pinned in Task 9.1 (the migration changes no stored field an older version reads).

## File map

| File | PR | Responsibility after the change |
|---|---|---|
| `.github/workflows/docker-release.yml`, `tests/architecture/workflow-permissions.test.mjs` | 1 | The Docker release job's condition, and its pin |
| `.claude/hooks/gate-commit.mjs`, `tests/architecture/claude-hooks.test.mjs` | 2 | The commit gate's root and its output |
| Three test files under `packages/core/test` | 2 | F-TEST-94, F-TEST-96, F-TEST-103 |
| `packages/core/src/gateway/core-runtime/stop-grace.ts` (new) | 4 | The one stop-grace constant and the kill budget derived from it |
| `gateway-bootstrap.ts`, `supervisor.ts`, `raw-trace-sync.ts` | 4 | The child's grace, both host stop paths, and two log lines |
| `packages/core/src/storage/sqlite-snapshot.ts` (new), `packages/core/src/config/data-export.ts` (new) | 5 | One snapshot helper, one export writer |
| `management-server.ts`, `packages/electron/src/main/ipc.ts`, `usage/store.ts` | 5 | Three callers of the helper |
| Fifteen files under `packages/core/src` and one new module under `proxy/`, named in the companion | 6 | The hardening items |
| Fork: `src/upstream/client.ts`, `src/gateway/provider-health-check.ts`, `src/gateway/attempt-summary.ts` | 7 | One kind of upstream response, and the attempt reason |
| Both gateway manifests, the lockfile, `error-detail.ts`, `supervisor.ts` | 8 | The move to `llmr.6` |
| `packages/core/src/providers/login-binding.ts` (new) and about twenty files that tie a login to a provider | 9 | The binding by id |

---

## PR 1: `ci/docker-release-guard`

**Why.** One condition is added to the Docker release job's `if:`, and a test pins it.

**Closes.** Code scanning alert 1. Part of register row F-GATEWAY-73.

**What an honest user could now be refused.** Nothing. The last four Release runs are `push` events of this repository and pass the condition (run, lead, third round). No release-note line.

**The lead overrules the research note.** The hardening note recommends a `workflow_call` redesign. DECISIONS point 1 takes the one-line condition. The redesign is recorded in the register as an option not taken (Task 3.3).

**Prototype.** `audit/a/pr1-task1.1.patch`, which an auditor built from this task and the companion. `hardening/docker-workflow-call.patch` is the redesign and is not the reference.

**How it was checked.** (run, auditor) The architecture suite passes 235 of 235 with the condition and its pin.

**Not verified.** No CodeQL run. The PR's own code scanning check is the proof that alert 1 closes. No real run has used the condition.

### Task 1.1: The condition and its pin

**Files:**
- Modify: `.github/workflows/docker-release.yml:35`
- Test: `tests/architecture/workflow-permissions.test.mjs` (new test after "the Docker image is smoke-tested before any push", line 87)

**Interfaces:** none.

- [x] **Step 1: Write the failing test.** Its name and its assertion are in the private companion, Task 1.1. It reads `docker-release.yml` as text, as the test at line 87 does.
- [x] **Step 2: Run** `npm run test:architecture`. Expected: the new test fails on its last assertion, and the other 234 pass.
- [x] **Step 3: Add the condition** to the `if:` at line 35. The existing conditions stay as they are. The exact line is in the companion.
- [x] **Step 4: Run** `npm run test:architecture`. Expected: 235 of 235 (run, auditor).
- [x] **Step 5: Commit.** `ci(docker): tighten the release job's condition`

### Landing PR 1

- [x] `/verify`. Expected: PASS for each suite.
- [x] Open the PR, ready for review, title as the commit. The body follows the house headings and names alert 1 by number only.
- [x] Review on another model: `pr-review-toolkit:code-reviewer` with `model: "opus"`. One fix round.
- [x] Read every CI job by hand. The CodeQL check must report alert 1 as fixed, or say why not in the PR.
- [x] The owner's word to merge. Then `gh pr merge <n> --squash --match-head-commit <full 40-character sha>`.
- [x] Register, in the merge's docs commit: the standing table's row "The release workflow's guard (alert 1)" moves to "Decided" with the PR number, and row F-GATEWAY-73 gains a neutral "Since" sentence.

---

## PR 2: `test/three-flakes-and-gate`

**Why.** Three tests fail on a slow runner for reasons that are the tests' own, and the commit gate checks the wrong folder and hides the failing test's name.

**Closes.** F-TEST-94, F-TEST-96, F-TEST-103, F-TEST-51, F-TEST-66 and the gate half of F-TEST-65. No alert.

**What an honest user could now be refused.** Nothing. No product code changes. No release-note line.

**Prototype.** `tests/f-test-94.patch`, `tests/f-test-96.patch`, `tests/f-test-103.patch`, `tests/gate-root-and-output.patch` under `private/research/completed/2026-12-01-round4/`.

**How it was checked.** (run, research) Each fault was reproduced with a planted delay, and each fixed test passed. (run, auditor) With the four patches applied the architecture suite passes 236 of 236 and the three core tests pass.

**Not verified.** None of the three on the Intel Mac runner, which is where each failed. The auditor did not rerun the planted-fault steps of Tasks 2.1 to 2.3. The gate's fallback was not tested. A `cd` inside a subshell or to a variable path still uses the session's folder. Several failing tests with long diffs can still push the first name past 60 lines.

### Task 2.1: F-TEST-94, the heap test runs one test in its child

**Files:**
- Modify: `packages/core/test/integration/observability/request-log-store.test.mjs:2147`

**Interfaces:** none.

- [x] **Step 1: Show the fault.** Add a sibling test `test("planted slow sibling", async () => { await new Promise((r) => setTimeout(r, 50000)); });` above line 2135. Run `ONE --test-name-pattern="bounded heap regression" .test-dist/core/test/integration/observability/request-log-store.test.js`. Expected: FAIL at 45 seconds. Remove the planted test.
- [x] **Step 2: Change the child's arguments** at line 2147 to `["--max-old-space-size=64", "--test", "--test-name-pattern=^RequestLogStore streams more body text than the bounded worker heap$", __filename]`.
- [x] **Step 3: Run** the same command. Expected: PASS in under 10 seconds (run, research: the worst of 20 was 5.0 s).
- [x] **Step 4: Prove it still guards.** In `packages/core/src/observability/request-log-store.ts:1344` change the loop to `for (const row of [...rows])`. Expected: FAIL, the child dies of heap exhaustion. Revert.
- [x] **Step 5: Commit.** `test(core): run only the heap test in the bounded-heap child`

### Task 2.2: F-TEST-96, the rate snapshot test waits for the snapshot

**Files:**
- Modify: `packages/core/test/unit/gateway/router-plugin.test.mjs:162-236`

**Interfaces:** none.

- [x] **Step 1: Show the fault.** Before the call to `transformResponse` in the test, add `const until = Date.now() + 100; while (Date.now() < until) {}`. Run `ONE --test-name-pattern="live token rate snapshots" .test-dist/core/test/unit/gateway/router-plugin.test.js`. Expected: FAIL on the last assertion. Keep the busy-wait for Step 3.
- [x] **Step 2: Rewrite the stream's end.** The test gets `{ timeout: 10000 }`. A predicate `isRateSnapshot(message)` is true for `type === llmrLiveTokenRateSnapshotMessageType`, `activeRequests === 1` and `tokensPerSecond > 0`. The `process.send` stub calls `closeUpstream?.()` when it sees one. The `ReadableStream`'s `start` enqueues the first chunk only and sets `closeUpstream` to a function that clears itself and calls `controller.close()`. The second chunk and both timers are deleted. The last assertion is `assert.ok(messages.some(isRateSnapshot))`.
- [x] **Step 3: Run.** Expected: PASS with the busy-wait in place. Remove the busy-wait and run again. Expected: PASS.
- [x] **Step 4: Prove it still guards.** In `publishNow` of `packages/core/src/gateway/core-runtime/router-plugin.ts`, which starts at line 605, add `tokensPerSecond: 0,` after the `...snapshot,` at line 616. Expected: FAIL at the 10 second limit. Revert.
- [x] **Step 5: Commit.** `test(core): end the rate snapshot test's stream when the snapshot arrives`

### Task 2.3: F-TEST-103, the exit-before-handshake test gets the slow-start limits

**Files:**
- Modify: `packages/core/test/integration/mcp/toolhub-mcp-runtime.test.mjs:575`

**Interfaces:** none.

- [x] **Step 1: Show the fault.** Change the backend script at line 575 to `"setTimeout(() => process.exit(3), 2500);"`. Run `ONE --test-name-pattern="exits before its handshake" .test-dist/core/test/integration/mcp/toolhub-mcp-runtime.test.js`. Expected: FAIL with `MCP stdio request timed out (stdio-test): initialize`.
- [x] **Step 2: Replace** `...shortTimeouts` with `...slowStartTimeouts` on that line. Line 557 keeps `shortTimeouts`, since it is the timeout test.
- [x] **Step 3: Run.** Expected: PASS with the 2,500 ms script. Restore `"process.exit(3);"` and run again. Expected: PASS.
- [x] **Step 4: Commit.** `test(core): give the exit-before-handshake test the slow-start limits`

### Task 2.4: The commit gate runs where the commit is made and keeps the test's name

**Files:**
- Modify: `.claude/hooks/gate-commit.mjs:22` and `:31-36`
- Test: `tests/architecture/claude-hooks.test.mjs` (two tests after "gate runs in the hook input cwd, not CLAUDE_PROJECT_DIR")

**Interfaces:**
- Produces: `commitDir(cwd: string, command: string): string` in the hook. It takes the last `cd <dir>` before the commit and the git's `-C <dir>`, quoted or bare, with a leading `~` expanded, resolved from `cwd`. When the result does not exist it returns `cwd`.

- [x] **Step 1: Write the failing tests.** Add `rmSync` to the file's `node:fs` import, which lacks it today.

  ```js
  test("gate runs in the checkout a cd or git -C in the command names, not the session's folder", () => {
    const session = tempRepo();
    const target = tempRepo();
    const record = JSON.stringify([[process.execPath, ["-e", "require('fs').writeFileSync('ran-here', process.cwd())"]]]);
    for (const [command, ranIn] of [
      [`cd ${target} && git commit -m x`, target],
      [`git -C ${target} commit -m x`, target],
      [`cd '${path.dirname(target)}' && git -C "${path.basename(target)}" commit -m x`, target],
      ["cd $NOT_SET_HERE && git commit -m x", session]
    ]) {
      const r = run("gate-commit.mjs", { cwd: session, tool_name: "Bash", tool_input: { command } }, { LLMR_GATE_COMMANDS: record });
      assert.equal(r.status, 0, `${command}: ${r.stderr}`);
      assert.equal(readFileSync(path.join(ranIn, "ran-here"), "utf8"), ranIn, command);
      rmSync(path.join(ranIn, "ran-here"));
    }
  });
  ```

  The second test is named `gate keeps a failing check's last stdout lines after its stderr, where a test runner names the failing test`. Its check prints `not ok 1 - the failing test` to stdout, built at run time with `['the', 'failing', 'test'].join(' ')` because the block message quotes the check's command line, then 40 stdout lines, then 25 stderr lines, and exits 1. It asserts `r.status === 2` and `assert.match(r.stderr, /the failing test/)`.
- [x] **Step 2: Run** `npm run test:architecture`. Expected: both new tests fail, the rest pass.
- [x] **Step 3: Implement.** Line 22 becomes `resolveRoot(commitDir(input.cwd, String(input.tool_input?.command ?? "")))`. The failure message is built as error, then stderr, then stdout, keeps the last 60 lines, and its first line ends ` in ${root}`.
- [x] **Step 4: Run** `npm run test:architecture`, then `rtk bypass npm run lint`. Expected: 236 of 236 (run, auditor, with the patch), and a clean lint.
- [x] **Step 5: Commit.** `fix(hooks): run the commit gate in the commit's checkout and keep the failing test's name`

### Landing PR 2

- [x] `/verify`. Then open the PR: `test: fix three runner-speed flakes and the commit gate's root and output`.
- [x] Review on another model (`pr-review-toolkit:pr-test-analyzer` and `code-reviewer`, `model: "opus"`), one fix round.
- [x] Read every CI job by hand, the Intel Mac job first.
- [x] The owner's word to merge, then the squash merge.
- [x] Register at the merge: F-TEST-94, 96, 103, 51 and 66 move to "Closed since found" with the PR number. F-TEST-65 keeps its docs-output half and loses its gate half. Recount.

Landed 2026-12-01 UTC: merged as PR 241 (`2035507a`) after two review rounds. The architecture suite is 239 of 239, not the 236 the steps above expect, because the fix rounds added tests. The register gained F-TEST-105 and F-TEST-106, so Task 3.3's recount expects 244 where it says 242.

---

## PR 3: docs, straight to `main`

**Why.** Two pricing sentences give the wrong condition, one observability sentence promises more than an export holds, and the register must match the decisions.

**Closes.** F-DOCS-9. Six TEST rows close and two fold (Task 3.3).

**What an honest user could now be refused.** Nothing. No release-note line.

**Prototype.** `export/item10-pricing-docs.patch`.

**Not test-first.** The three tasks change prose and the register. Each has a check with a command in place of a failing test.

**Not verified.** The pricing text against the live catalogs. (run, research) The run used payloads rebuilt from `packages/core/models.json`, which drops `canonical_model_id`. (read, research) So the maker step by canonical id is read from code and covered by `pricing-service.test.mjs`.

### Task 3.1: F-DOCS-9, the two pricing sentences

**Files:**
- Modify: `docs/src/content/docs/en/configuration/overview.md:127`
- Modify: `docs/src/content/docs/en/configuration/providers.md:296`

**Interfaces:** none.

- [x] **Step 1: In both files make the same three replacements** and no other.
  - `LLMR uses the catalog entry of the provider the base URL maps to (a model that provider lists at zero is recorded as free, with the source \`listed-free\`)` becomes `LLMR uses OpenRouter's own catalog for an OpenRouter provider, then the catalog entry of the provider the base URL maps to (a model the provider lists at zero in either is recorded as free, with the source \`listed-free\`)`.
  - `the only catalog provider that lists the model, recorded` becomes `the only catalog provider that lists the model when no listing names a maker, recorded`.
  - `When neither the provider's own entry nor the maker's price is known,` becomes `When none of these has a price,`.
- [x] **Step 2: Check.** `git diff --stat` names the two files, one line each. `git apply --check -R private/research/completed/2026-12-01-round4/export/item10-pricing-docs.patch` exits 0.
- [x] **Step 3: Commit.** `docs: say when the median price is used and that OpenRouter's catalog is read first`

### Task 3.2: The observability sentence about what an export keeps

**Files:**
- Modify: `docs/src/content/docs/en/guides/observability.md:27`

**Interfaces:** none.

- [x] **Step 1: Replace** `export them (**Settings → Export data** includes the request-log database) or archive them separately.` with `export them (**Settings → Export data** includes the request-log database, but not request and response bodies over 160 KB, which are stored in files beside it) or archive them separately.` The figure is `requestLogInlineBodyBytes` in `packages/core/src/observability/request-log-store.ts:387`.
- [x] **Step 2: Check.** `git diff --stat` names one file, one line. `grep -c "160 KB" docs/src/content/docs/en/guides/observability.md` prints `1`.
- [x] **Step 3: Commit.** `docs: say that an export leaves out request bodies over 160 KB`

### Task 3.3: Register housekeeping

**Files:**
- Modify: `docs/superpowers/plans/completed/2026-11-27-open-findings.md`

**Interfaces:** none.

- [x] **Step 1: Close six rows**, each to "Closed since found" with its reason from section 10.6 of the research note: F-TEST-17, F-TEST-21, F-TEST-53, F-TEST-77, F-TEST-82, F-TEST-93.
- [x] **Step 2: Fold two rows.** F-TEST-23's sentence about the e2e server's outside fetches joins F-TEST-10, and its row is deleted. F-TEST-72's joins F-TEST-69 with a pointer to F-TEST-102. F-TEST-54 stays.
- [x] **Step 3: Rewrite F-TEST-102** with the cause from section 10.5: a bundle with no manifest at the child's 2,000 ms limit is moved to the dead letters after 60 seconds, and its Logs row and usage event are lost. Its disposition becomes `remediation` and its Plan cell names PR 4. It stays open.
- [x] **Step 4: Add six rows**, each with the next free id of its area, Evidence as section 10 labels it, and Plan `none` apart from row 5:
  1. The export leaves out `request-log-bodies/` (DOCS).
  2. The web export writes its file on the server host, and the Settings page's "only available in the Electron app" guard never fires (UI).
  3. A fork change that writes a bundle's manifest first, so a stop needs no clock (GATEWAY).
  4. Design C of the login binding: no stored copy of a login's key or token (GATEWAY).
  5. "A free-tier OpenCode provider with an unusual name can be read as another kind of OpenCode login, and its check is then refused. Found in the fourth research round and not fixed. PR 9 removes the parsing it rests on." Disposition `remediation`, Plan `PR 9` (GATEWAY).
  6. The `workflow_call` redesign of the Docker release, an option not taken, with the three reasons of DECISIONS point 1 (TEST).
- [x] **Step 5: Update the standing table** "Where each item that waits on the owner stands". Four of the five "Not decided" rows move to "Decided" with his words of 2026-12-01 from DECISIONS and this plan as what is left. The fifth, F-DOCS-9, leaves the table.
- [x] **Step 6: Recount** with this command. It is the `awk` of Task 28 in [`2026-11-27-remediation.md`](2026-11-27-remediation.md), line 1109, with one condition added that skips the standing table. Without that condition the command also counts three standing-table rows and prints `total 253` (run, auditor).

  ```sh
  awk -F'|' '/^## /{sec=$0} sec!="## Where each item that waits on the owner stands" && /^\| F-[A-Z]+-[0-9]+ /{id=$2; gsub(/ /,"",id); split(id,a,"-"); if (sec=="## Decide") d="decide"; else {d=$(NF-1); gsub(/ /,"",d)} c[a[2]" "d]++; t[d]++; n++} END{for(k in c) print k, c[k]; for(k in t) print k, t[k]; print "total", n}' docs/superpowers/plans/completed/2026-11-27-open-findings.md | sort
  ```

  On `main` at `f7df6372` it prints `total 250` (run, fix round). This task takes nine rows out (six closed, two folded, F-DOCS-9) and puts six in, so the total drops by three. Expected: `total 247` when PR 2's rows are still open, `total 242` when PR 2 has merged and closed its five. TEST loses eight and gains one, with F-TEST-102 counted as `remediation`. DOCS stays at 4. If the command prints another figure, the command is right. Find the row.
- [x] **Step 7: Commit.** `docs(superpowers): the register follows the decision sheet`

PR 3 has no branch and no review round. The lead reads the three commits before the push.

Landed 2026-12-01 UTC on `main`: `06853838`, `3cac1c38` and the register commit after them. The recount prints `total 245`: the 242 above, plus F-TEST-104, which this plan's base of 250 missed, and plus F-TEST-105 and F-TEST-106 from PR 2's reviews. Step 5 found no "Not decided" rows, since the standing table was rewritten after this text.

---

## PR 4: `fix/stop-keeps-slow-trace-writes`

**Why.** A request answered just before a stop is written to disk after the stop arrives. The gateway child gives that 2,000 ms and exits. A bundle without its manifest is then moved to the dead letters after 60 seconds, and its Logs row and usage event are gone for good (run, research) 100 of 100 probe runs wrote after the stop. (run, research) 5 of 5 lost a row with each write delayed 250 ms. (read, lead) CI run 46335128675 printed the child's "ran out" line. Separately, a start that finds a previous gateway holding its port silently reads it as stopped and then fails to bind (F-GATEWAY-72).

**Closes.** F-TEST-102 and F-GATEWAY-72. No alert.

**The lead reconciles two notes.** The F-TEST-102 prototype raises the child's grace to 10,000 ms. The F-GATEWAY-72 prototype waits 2,500 ms for a previous runtime and then kills it, which would kill a runtime still draining inside its grace. DECISIONS point 2: one module holds the constant, and both host paths use one budget derived from it.

**Does the bootstrap import work as decided? Yes (read, first writer; run, auditor).** `gateway-bootstrap.ts` is an esbuild entry with `bundle: true` in all three build configurations (`build/esbuild.config.mjs:279-285`, `:317-325`, `:354-359`) and in the test build (`build/test.mjs:35`, `bundle: true` at `:101`). A value import of a module that holds two constants is inlined. The bootstrap has no value import of a project module today, so Task 4.1 Step 5 checks the built file. The auditor's built file holds `var gatewayStopGraceMs = 1e4;` and no `require` of a project module.

**What a user sees.** A quit or restart with slow disk writes may take up to 10 seconds where it took 2. A stop with nothing open still ends in milliseconds (run, research, median 7 ms). A start that finds a silent previous gateway waits up to 10.5 seconds and then binds, where it failed before. A previous gateway that does not answer at all is named by process id in the error.

**What an honest user could now be refused.** A start is refused, with the process named, when a previous LLMR gateway holds the port and does not answer. Before, that start failed with `EADDRINUSE` and no name. Release-note line: "A stop now waits up to 10 seconds for request logs still being written, and a start names a previous gateway that holds the port without answering."

**Prototype.** The reference is `audit/a/pr4-built-from-plan.patch`. An auditor built it from this text. It joins the two research prototypes (`tests/f-test-102-stop-grace.patch`, `export/item7-stop-previous-gateway.patch` with `export/item7-troubleshooting-docs.patch`) through the shared module, and holds the corrected drain test of Task 4.2. It lacks the unit test of Task 4.1 Step 6, which the audit added afterwards.

**How it was checked.** (run, auditor) Built from this text. The wire file passes 32 of 32 in about 65 seconds, and the new wire test takes 5.1 seconds. `stop-gateway-child` passes 6 of 6, the new test in 3.0 seconds. `stop-previous-gateway` passes 3 of 3, in 10.7, 3.1 and 0.5 seconds. `raw-trace-sync` passes 53 of 53. Typecheck and lint are clean, and the architecture suite passes 234.

**Not verified.** The 10 second value on the Intel Mac runner. The real gateway child in the F-GATEWAY-72 runs (stand-ins only). Windows. The full core suite on the built branch. Whether the `EADDRINUSE` message names the port, which the docs entry of Task 4.2 relies on. The child's "ran out" line has no test of its own and is seen only in the planted run of Task 4.1 Step 9.

### Task 4.1: One constant, the longer grace, and two log lines

**Files:**
- Create: `packages/core/src/gateway/core-runtime/stop-grace.ts`
- Modify: `packages/core/src/gateway/core-runtime/gateway-bootstrap.ts:24`, `:44-50`, `:93-96`
- Modify: `packages/core/src/gateway/core-runtime/supervisor.ts:928`
- Modify: `packages/core/src/observability/raw-trace-sync.ts` (after the dead-letter move at `:797-801`)
- Test: `packages/core/test/integration/gateway/october-issues-wire.test.mjs` (new test before line 380, and line 389)
- Test: `packages/core/test/unit/gateway/stop-gateway-child.test.mjs`
- Test: `packages/core/test/unit/observability/raw-trace-sync.test.mjs` (one test after "a source already quiet for a full grace when first seen is moved on the first scan", line 958)

**Interfaces:**
- Produces: `export const gatewayStopGraceMs = 10000;` and `export const gatewayStopKillMs = gatewayStopGraceMs + 500;` in `stop-grace.ts`. Task 4.2 consumes the second.
- Produces: `stopGatewayChild(child: ChildProcess, graceMs = gatewayStopKillMs): Promise<void>`.

- [x] **Step 1: Write the failing wire test**, before the WebSocket test:

  ```js
  test("a stop waits for trace writes that take more than two seconds, so no row is lost (single)", { skip, timeout: 90000 }, async (t) => {
    // writes a --require preload into a temp dir that, only in the process whose argv[1] ends gateway-bootstrap.js,
    // wraps node:fs/promises writeFile to wait 300 ms when the path includes "raw-trace-spool"
    // appends it to whatever NODE_OPTIONS already holds (the suite keeps the network guard there),
    // for the first start only, and restores NODE_OPTIONS in t.after
    const { port, service } = await startWireService(t, "single");
    const sentAfter = await answerThreeMessages(port);
    await service.stop();
    // NODE_OPTIONS restored here, before the second start
    await startWireService(t, "single");
    await untilThreeRowsAndEvents(sentAfter);
  });
  ```

- [x] **Step 2: Run** `ONE --test-name-pattern="more than two seconds" .test-dist/core/test/integration/gateway/october-issues-wire.test.js`. Expected: FAIL in `untilThreeRowsAndEvents`, "Listed 0 of 3" or "2 of 3", with the log line `The stop ran out of its 2000 ms`.
- [x] **Step 3: Write the unit test** in `stop-gateway-child.test.mjs`: `stopGatewayChild leaves a child that drains for three seconds to exit on its own`, with `{ timeout: 20000 }`. The child answers `gateway:stop` with `setTimeout(() => process.exit(0), 3000)`. Call `stopGatewayChild(child)` with no second argument, with `console.warn` mocked. Assert `child.exitCode === 0` and `warn.mock.calls.length === 0`. Expected now: FAIL, the child is killed at 2,500 ms.
- [x] **Step 4: Implement.** Create `stop-grace.ts`. The bootstrap imports `gatewayStopGraceMs` from `@llmr/core/gateway/core-runtime/stop-grace` and its own constant at line 24 is deleted. `stopGatewayChild`'s default becomes `gatewayStopKillMs`. The WebSocket test at line 389 imports `gatewayStopGraceMs` from `@llmr/core/gateway/core-runtime/stop-grace.ts` in place of the regex over the bootstrap's source. With the grace at 10,000 ms that test's `stopMs < gatewayStopGraceMs` is five times looser. That is accepted. A close that waits on the WebSocket still ends only when the grace runs out, so the test still fails on the fault, after about 10 seconds.
- [x] **Step 5: Check the bundle.** Run `node build/test.mjs core`, then `grep -c 'require("@llmr' .test-dist/core/runtime/gateway-bootstrap.js` and `grep -c "var gatewayStopGraceMs = 1e4;" .test-dist/core/runtime/gateway-bootstrap.js`. Expected: `0` and `1` (run, auditor, at line 30 of the built file). The wire tests start this file, so Step 8 is the second proof.
- [x] **Step 6: Write the failing test for the sync's log line**, in `raw-trace-sync.test.mjs`, named `a bundle moved to the dead letters with no manifest is reported with its name`. It is the test at line 958 with `console.warn` mocked: a source bundle with no manifest, and `now: () => Date.now() + 2 * graceMs`. After the bundle is in `.llmr-dead-letter`, assert one warning matches `/Moved the unfinished raw trace \S+ to the dead letters \(incomplete_source\), so its Logs row and usage event are not recorded/`. Run `ONE .test-dist/core/test/unit/observability/raw-trace-sync.test.js`. Expected: the new test fails, 53 pass. No one has built this test.
- [x] **Step 7: The two log lines.** The child's "ran out" line ends with ` Bundles with no manifest: <names joined by ", ", or "none">.` The names come from `start.config.rawTrace.spoolDir`, kept at start. They are the directories there whose name does not start with `.` and that have no `manifest.json`. A read error gives an empty list. In `raw-trace-sync.ts`, after the move, `console.warn` this line: `[gateway] Moved the unfinished raw trace <id> to the dead letters (<reason>), so its Logs row and usage event are not recorded: <lastError>`, with `<id>` the bundle directory's base name and `<reason>` `source_capacity` or `incomplete_source`.
- [x] **Step 8: Run** the whole wire file through `ONE`, then `stop-gateway-child.test.js` and `raw-trace-sync.test.js`. Expected: 32 of 32 in the wire file in about 65 seconds, 6 of 6 in `stop-gateway-child` (run, auditor), and 54 of 54 in `raw-trace-sync`.
- [x] **Step 9: Prove the host's budget matters.** Set `stopGatewayChild`'s default to `2500`. Expected: the new wire test fails with "did not exit within 2500 ms" in the log. Revert. Then set `gatewayStopGraceMs` to `2000` for one run. Expected: the new wire test fails, and the child's "ran out" line in the log ends with the bundle names. Revert.
- [x] **Step 10: Commit.** `fix(gateway): give a stop ten seconds for trace writes, from one shared constant`

### Task 4.2: A previous gateway is waited for, killed when silent, and named when stuck

**Files:**
- Modify: `packages/core/src/gateway/core-runtime/supervisor.ts:834-873`
- Create: `packages/core/test/unit/gateway/stop-previous-gateway.test.mjs`
- Modify: `docs/src/content/docs/en/troubleshooting.md` (new entry before line 28, "### Connection and authentication errors")

**Interfaces:**
- Consumes: `gatewayStopKillMs` from Task 4.1.
- Produces, private to `supervisor.ts`: `waitForProcessOrPortGone(pid: number, coreEndpoint: string, budgetMs: number): Promise<boolean>`, polling every 100 ms, true when the pid is gone or the port refuses. `coreGatewayPortRefuses(coreEndpoint: string): Promise<boolean>`, true only when `net.connect` gets `ECONNREFUSED`. Its socket has a 500 ms timeout, and a timeout resolves false.

- [x] **Step 1: Write the failing tests.** A helper `previousRuntime(t, onTerm)` forks a script that serves `/health` with its runtime id on a loopback port, runs `onTerm` on SIGTERM, and is marked with `writeManagedCoreGatewayMarker(child, runtimeId)`. `t.after` kills it and calls `removeManagedCoreGatewayMarker()`. `binds(port)` is true when a server can listen there.

  ```js
  test("F-GATEWAY-72 a previous runtime that keeps its port and stops answering after SIGTERM is killed", { timeout: 30000 }, async (t) => {
    const runtime = await previousRuntime(t, "silent = true;");
    const started = Date.now();
    await stopPreviousManagedCoreGateway(runtime.endpoint);
    assert.ok(Date.now() - started >= gatewayStopKillMs);
    assert.equal((await runtime.exited()).signal, "SIGKILL");
    assert.equal(await binds(runtime.port), true);
  });

  test("F-GATEWAY-72 a previous runtime that drains for three seconds, inside its grace, exits on its own", { timeout: 30000 }, async (t) => {
    const runtime = await previousRuntime(t, "silent = true; setTimeout(() => process.exit(0), 3000);");
    await stopPreviousManagedCoreGateway(runtime.endpoint);
    assert.equal(await binds(runtime.port), true);
    assert.deepEqual(await runtime.exited(), { code: 0, signal: null });
  });

  test("F-GATEWAY-72 a previous runtime already stuck before the start is named, and its marker is kept", { skip: process.platform === "win32" && "Windows has no SIGSTOP" }, async (t) => {
    const runtime = await previousRuntime(t, "");
    process.kill(runtime.pid, "SIGSTOP");
    t.after(() => process.kill(runtime.pid, "SIGCONT"));
    await assert.rejects(stopPreviousManagedCoreGateway(runtime.endpoint), new RegExp(`process ${runtime.pid}\\b.*${runtime.endpoint.replace(/[.]/g, "\\.")}`));
    assert.equal((await loadPersistedRuntimeState("gateway"))?.pid, runtime.pid);
  });
  ```

  `runtime.exited()` races the exit against 15 seconds. In the second test the runtime keeps its port and stops answering while it drains. A runtime that closes its listener first would pass with any budget, because the port refuses at once and the budget is never read (run, auditor).
- [x] **Step 2: Run** `ONE .test-dist/core/test/unit/gateway/stop-previous-gateway.test.js`. Expected: all three fail today. The first fails on its elapsed-time assertion (`actual: false`) after about 570 ms (run, auditor). The second fails on its bind check, since today's code reads a silent runtime as stopped (inferred). The third fails with "Missing expected rejection".
- [x] **Step 3: Implement** in `stopPreviousManagedCoreGateway`. After the health read at line 848: when there is no answer and the port does not refuse, throw `new Error(\`A previous LLMR gateway (process ${pid}) still holds ${coreEndpoint} and does not answer. End process ${pid}, then start LLMR again.\`)` and keep the marker. The process is never killed when its runtime id could not be read. After SIGTERM, `waitForProcessOrPortGone(pid, coreEndpoint, gatewayStopKillMs)` replaces `waitForCoreGatewayStop` at line 861. After SIGKILL, `waitForProcessOrPortGone(pid, coreEndpoint, 1000)` replaces line 871. `waitForCoreGatewayStop` stays exported for its other callers.
- [x] **Step 4: Run** the file. Expected: 3 of 3, in about 10.7, 3.1 and 0.5 seconds (run, auditor).
- [x] **Step 5: Prove the budget matters.** Pass `2500` in place of `gatewayStopKillMs`. Expected: the second test fails with `{ code: null, signal: 'SIGKILL' }` (run, auditor). Revert.
- [x] **Step 6: The docs entry**, with this text:

  > #### Q: The gateway does not start, and the error says the address is in use (`EADDRINUSE`) or that a previous LLMR gateway still holds it.
  >
  > A: A gateway from an earlier LLMR run is still running and holds the core gateway's port, but it no longer answers. LLMR stops a previous gateway only while it answers, because a process that does not answer cannot be told apart from another program. End that process yourself, then start LLMR again. The error names its process ID when LLMR knows it. Otherwise find it by the port in the error: `lsof -nP -iTCP:<port> -sTCP:LISTEN` on macOS and Linux, or `netstat -ano | findstr :<port>` on Windows.

- [x] **Step 7: Commit.** `fix(gateway): wait for a previous gateway's port, kill a silent holder and name a stuck one`

### Landing PR 4

- [x] `/verify`, then the core suite with the gateway entry. Expected: no failure, and no test that still reads 2,000 or 2,500 ms.
- [x] Open the PR: `fix(gateway): keep slow trace writes through a stop, and stop a previous gateway that holds the port`.
- [x] Review on another model (`code-reviewer`, `silent-failure-hunter`, `pr-test-analyzer`, `model: "opus"`), one fix round.
- [x] Read every CI job by hand. Search the Intel Mac job's log for `ran out of its`. Report any hit with the bundle names the new line gives.
- [x] The owner's word to merge, then the squash merge.
- [x] Register at the merge: F-TEST-102 and F-GATEWAY-72 move to "Closed since found", the standing table's F-GATEWAY-72 row leaves, recount.

Landed 2026-12-01 UTC: merged as PR 242 (`0b67117a`) after four reviews and two fix rounds. Changed from this text: the port probe answers accepted, refused or unknown, and a start is refused only on "accepted" with no health answer; the error names the recorded process and asks the user to check it first; a process that survives the kill is named and keeps its marker; `llmr stop` waits 15.5 seconds; the Step 6 log test dropped `inboxMaxBytes: 1`, which forced the reason `source_capacity`; the three stand-in tests that need a SIGTERM handler are skipped on Windows. The register gained F-GATEWAY-77 to F-GATEWAY-80 and F-TEST-108.

---

## PR 5: `fix/export-snapshot-and-stream`

**Why.** The export reads each live SQLite file and its `-wal` and `-shm` in three separate reads, so a copy taken during a write may not be whole. It also holds each file in one base64 string. Past about 384 MiB a database is dropped with only a console warning (run, research).

**Closes.** F-DOCS-8. No alert.

**What a user sees.** The same single JSON file with the same keys. Each database entry is a snapshot that opens alone, with no `-wal` or `-shm` entry. The limit is the disk. A 1,000 MB database exported in 6.1 seconds at about 200 MB of memory, with the event loop paused 34 ms at most (run, research).

**What an honest user could now be refused.** An export now fails, with the database's own message, when a database is corrupt, locked for more than 5 seconds or the temp disk is full. Before, that database was left out silently. Release-note line: "The data export takes a consistent snapshot of each database, has no size limit, and fails with the reason when a database cannot be read."

**Prototype.** The reference is `audit/a/pr5-research-patch-plus-plan-tests.patch`. It is the research's `export/item8-9-snapshot-and-stream.patch` with the five tests this plan names, which no research patch had. `export/item8-snapshot.patch` is the same without the stream and is not the reference.

**How it was checked.** (run, auditor) With the reference applied, the web management file passes 54 of 54 and `npm run test:electron` passes 47 of 47.

**Not verified.** The worker inside a packaged Electron app. (read, research) The request-log worker already loads better-sqlite3 in a worker there. The usage store's fallback path has no test that forces its `ATTACH` to fail. A Node reader that calls `JSON.parse(readFileSync(...))` cannot read an export past about 512 MB. No such reader is in the repository. The full core suite on the built branch.

### Task 5.1: The snapshot helper

**Files:**
- Create: `packages/core/src/storage/sqlite-snapshot.ts`
- Modify: `packages/core/src/usage/store.ts:1051-1061`
- Test: `packages/core/test/unit/storage/sqlite-snapshot.test.mjs` (new)

**Interfaces:**
- Produces: `snapshotSqliteDatabaseSync(source: string, target: string): void` and `snapshotSqliteDatabase(source: string, target: string): Promise<void>`. Both open the source with `{ fileMustExist: true, readonly: true, timeout: 5000 }`, run `VACUUM INTO ?` with the target, close, and remove a partial target on error before rethrowing. The async one runs in a `Worker` with `eval: true` that requires better-sqlite3 by the path `createRequire(__filename).resolve("better-sqlite3")` gives, as `supervisor.ts` resolves modules. No new esbuild entry.

- [x] **Step 1: Write the failing test.** The test loads the driver with `const Database = createRequire(path.join(process.cwd(), "package.json"))("better-sqlite3");`, as Task 5.2's tests do.

  ```js
  test("a snapshot taken while a writer holds rows in the WAL opens alone with every committed row", async (t) => {
    // source: journal_mode = WAL, wal_autocheckpoint = 0, 200 rows inserted on a connection kept open
    await snapshotSqliteDatabase(source, target);
    const reader = new Database(target, { readonly: true });
    assert.equal(reader.pragma("integrity_check", { simple: true }), "ok");
    assert.equal(reader.prepare("SELECT count(*) AS n FROM t").get().n, 200);
    assert.equal(reader.pragma("journal_mode", { simple: true }), "delete");
    assert.equal(existsSync(`${target}-wal`), false);
  });

  test("a snapshot of a file that is not a database rejects and leaves no target", async () => {
    // source: 64 KB of 0x07
    await assert.rejects(snapshotSqliteDatabase(source, target), /file is not a database/);
    assert.equal(existsSync(target), false);
    assert.throws(() => snapshotSqliteDatabaseSync(source, target), /file is not a database/);
  });
  ```

- [x] **Step 2: Run** `node build/test.mjs core`. Expected: the build stops with esbuild's "Could not resolve", since the module does not exist.
- [x] **Step 3: Implement** the two functions. `copySqliteDatabaseToTemp` in `usage/store.ts` keeps its target name and calls `snapshotSqliteDatabaseSync(file, target)` in place of the three `copyFileSync` calls. It stays synchronous: it runs inside a synchronous backfill.
- [x] **Step 4: Run** `ONE .test-dist/core/test/unit/storage/sqlite-snapshot.test.js` and `npm run typecheck`. Expected: 2 of 2, clean.
- [x] **Step 5: Commit.** `fix(storage): snapshot a live SQLite database with VACUUM INTO`

### Task 5.2: One export writer, streamed

**Files:**
- Create: `packages/core/src/config/data-export.ts`
- Modify: `packages/core/src/web/management-server.ts:1002-1030` (caller), `:1037-1082` and `:1744` (deleted)
- Modify: `packages/electron/src/main/ipc.ts:520-554` (caller), `:1032-1080` and `:1086` (deleted)
- Test: `packages/core/test/unit/web/web-management-server.test.mjs` (new test after line 74's)
- Test: `packages/core/test/unit/config/data-export.test.mjs` (new)

**Interfaces:**
- Consumes: `snapshotSqliteDatabase` from Task 5.1.
- Produces: `type DataExportApp = { name: string; platform: string; version: string }` and `writeAppDataExport(file: string, exportedAt: string, app: DataExportApp): Promise<void>`.

- [x] **Step 1: Write the failing RPC test**, `an exported database opened alone holds every committed row, with no -wal or -shm entry`. A writer kept open on `USAGE_DB_FILE` with `journal_mode = WAL` and `wal_autocheckpoint = 0` inserts 500 rows of 10,000 characters into `export_probe`, so the export writes more than one 3 MB piece. The test calls the `exportData` RPC, parses the file, decodes the `usage.sqlite` entry to a temp file and opens it alone. Assertions: `integrity_check` is `"ok"`, the row count equals the writer's, and `payload.files` has no name ending `-wal` or `-shm`.
- [x] **Step 2: Run** `ONE --test-name-pattern="exported database" .test-dist/core/test/unit/web/web-management-server.test.js`. Expected: FAIL with `SqliteError: no such table: export_probe`.
- [x] **Step 3: Write the failing writer tests** in `data-export.test.mjs`. `Database` is loaded with `createRequire(path.join(process.cwd(), "package.json"))("better-sqlite3")` in both test files. Until Step 4 creates the module, `node build/test.mjs core` stops with "Could not resolve".

  ```js
  test("an export keeps today's keys and its file mode", async () => {
    await writeAppDataExport(file, "2026-12-01T00:00:00.000Z", { name: "LLM Router", platform: "test", version: "0.0.0" });
    const payload = JSON.parse(readFileSync(file, "utf8"));
    assert.deepEqual(Object.keys(payload).sort(), ["app", "appState", "config", "exportedAt", "files", "kind", "version"]);
    assert.equal(payload.kind, "llm-router-data-export");
    assert.equal(payload.version, 1);
    for (const entry of payload.files) assert.deepEqual(Object.keys(entry).sort(), ["base64", "name", "path", "sizeBytes"]);
    if (process.platform !== "win32") assert.equal(statSync(file).mode & 0o777, 0o600);
  });

  test("an export stops with the database's error and leaves no file when a database cannot be read", async () => {
    // USAGE_DB_FILE holds 64 KB of 0x07
    await assert.rejects(writeAppDataExport(file, exportedAt, app), /file is not a database/);
    assert.equal(existsSync(file), false);
  });

  test("an export refuses to overwrite one of its own databases", async () => {
    await assert.rejects(writeAppDataExport(USAGE_DB_FILE, exportedAt, app), /Choose a different export path/);
  });
  ```

- [x] **Step 4: Implement `writeAppDataExport(file: string, exportedAt: string, app: DataExportApp): Promise<void>`.** The tests pin the keys, the file mode `0o600`, the refusal to overwrite an internal file with today's message, and that any error other than a missing database removes the target and rethrows. Three choices the tests do not pin:
  - The file is written as a stream. The head is `JSON.stringify(head, null, 2)` without its closing brace, then `"files": [`, then one entry per database.
  - Each database is snapshotted with `snapshotSqliteDatabase` into a fresh `mkdtemp` directory, which is removed in `finally`. Its base64 is written in pieces of `3 * 1024 * 1024` bytes, a multiple of 3, so no piece is padded.
  - The databases are `APP_CONFIG_DB_FILE`, the legacy config and API-key databases, `REQUEST_LOGS_DB_FILE` and `USAGE_DB_FILE`, de-duplicated. Only one that does not exist is skipped.
- [x] **Step 5: Replace both callers.** Each `exportAppData` keeps its own dialog or directory choice and calls `writeAppDataExport(file, exportedAt, { name: APP_NAME, platform: process.platform, version })`, with `packageJson.version` on the web side and `app.getVersion()` on the desktop. Delete `readDataExportFiles`, `dataExportCandidateFiles`, `sqliteDataFiles`, `assertExportTargetIsNotInternalDataFile` and `uniqueStrings` from both files, with the imports only they used.
- [x] **Step 6: Run** both test files through `ONE`, then `npm run typecheck`, `npm run test:electron`. Expected: PASS (run, auditor: 54 of 54 in the web file and 47 of 47 in the Electron suite, with the reference).
- [x] **Step 7: Commit.** `fix(export): write each database as a snapshot and stream the JSON`

### Landing PR 5

- [x] `/verify`, then the core suite with the gateway entry.
- [x] Open the PR: `fix(export): export a consistent snapshot of each database, with no size limit`.
- [x] Review on another model (`code-reviewer`, `silent-failure-hunter`, `model: "opus"`), one fix round. The reviewer is asked to look for any path that leaves a partial export file or a temp snapshot.
- [x] Read every CI job by hand, the Windows job first. A temp snapshot must be closed before it is deleted there.
- [x] The owner's word to merge, then the squash merge.
- [x] Register at the merge: F-DOCS-8 moves to "Closed since found", its standing-table row leaves, recount.

Landed 2026-12-01 UTC: merged as PR 243 (`5b8725b3`) after three reviews and one fix round. Changed from this text: a build with a missing module stops with esbuild's "Cannot read file", not "Could not resolve"; the writer uses a file handle with awaited writes, not a stream object; the export is written to a `.partial` file beside its target and renamed when whole; a snapshot error names its database; snapshots are named by their place in the list. The register gained F-DOCS-11, F-LOGS-29 and F-TEST-109.

---

## PR 6: `fix/core-hardening`

**Why.** These are hardening items in LLM Router's own code, found by the code scanning triage and the three rounds after it. Each is low. The descriptions are in the private companion, as F-GATEWAY-73 says.

**Closes.** Code scanning alerts 2, 17, 34, 40 and 43. The remaining open parts of F-GATEWAY-73 apart from PRs 7 to 9.

**What an honest user could now be refused.** Each item makes one path stay on the host the user configured, or refuse unusual input. Nothing changes for an ordinary config. A provider icon may fall back to the default. A provider with an unusual name may have Check refused. A legacy SSE MCP server with unusual endpoint settings may be refused. A profile with unusual characters in its name is copied by its id on Windows. A provider, model refresh, web search or MCP address that answers with a redirect reports an error that names the address. Set that address. The details are in the companion.

Release-note line: "Several of LLM Router's own requests and plugin paths now stay on the host you configured. If something stops working after the upgrade, check the address you set for it."

**Task 6.2's lines are interim.** Task 9.2 deletes them (DECISIONS point 3).

**Prototype.** `hardening/hardening-all.patch` (and one patch per item beside it) and `alerts/alert-40-34.patch` for Tasks 6.1 to 6.3 and 6.5 to 6.8. For Task 6.9 and the second file of Task 6.4 the reference is `audit/b/pr6-built.patch`, which an auditor built from this text.

**How it was checked.**
- (run, research) Each of the seven prototype items against the real function, each with a test that fails first.
- (run, auditor) Task 6.9 built from this text. Six tests of the new module pass. Each caller test fails with its fix undone. A redirect a user would expect to keep working still works (Review Focus 3).
- (run, auditor) The second file of Task 6.4. Its test fails without the change, after 12 seconds, and passes with it.
- (run, auditor) With the prototypes and those two built: typecheck and lint clean, architecture 234 of 234, core with the gateway entry 2,951 tests, 2,935 passed, 0 failed, 16 skipped.

**Not verified.** No CodeQL run. The PR's code scanning check shows whether 2, 17, 34, 40 and 43 close. That 34 and 40 close is inferred from the query sources (lead). The two callers the fix round added to Task 6.9 after the audit were read and not built. Whether one of them keeps its bundle under the size cap in `build/esbuild.config.mjs` is not run, and only `npm run build:assets` checks it, so the PR's CI build is the check. Windows for Task 6.6 (run, research, with `process.platform` stubbed).

Each task below has its fault, inputs, test names, assertions and exact change in the companion under the same number. A builder reads the companion task first. The names of the new test files and of the one new module describe what they guard, so they are in the companion and not here. Every command is run from the repository root.

### Task 6.1: The provider icon fetch

**Files:**
- Modify: `packages/core/src/providers/icons.ts:30`, `:77`, `:116`, `:167`, `:199`
- Modify: `packages/core/src/media/executors.ts:202`
- Test: one new file under `packages/core/test/unit/providers/`, 2 tests

**Interfaces:**
- Produces: `export async function fetchMediaArtifact(value: string, providerBaseUrl: string, signal: AbortSignal, headers?: Record<string, string>): Promise<Response>`

- [x] **Step 1: Write the two tests** named in the companion, Task 6.1.
- [x] **Step 2: Run** `ONE .test-dist/core/test/unit/providers/<file>.test.js`. Expected: 1 of 2 fails, the one the companion marks. The other is the ordinary case and passes today (inferred).
- [x] **Step 3: Make the change** the companion gives.
- [x] **Step 4: Run** the same command. Expected: 2 of 2.
- [x] **Step 5: Commit.** `fix(providers): tighten the provider icon fetch`

### Task 6.2: How a login's kind is read

**Files:**
- Modify: `packages/core/src/agents/local-providers/login-origins.ts:43-45`
- Test: `packages/core/test/unit/agents/local-agent-provider-opencode-freetier.test.mjs:181` (one existing test changed)

**Interfaces:** none.

- [x] **Step 1: Change the existing test** as the companion says, Task 6.2.
- [x] **Step 2: Run** `ONE .test-dist/core/test/unit/agents/local-agent-provider-opencode-freetier.test.js`. Expected: that test fails, the rest pass.
- [x] **Step 3: Make the three-line change** the companion gives.
- [x] **Step 4: Run** the same command. Expected: all pass.
- [x] **Step 5: Commit.** `fix(providers): tighten how a login's kind is read`

### Task 6.3: Plugin body transforms, and alert 34's line

**Files:**
- Modify: `packages/core/src/providers/probe.ts:1221`, `:1225`, `:1762`
- Test: one new file under `packages/core/test/unit/providers/`, 2 tests

**Interfaces:** none.

- [x] **Step 1: Write the two tests** named in the companion, Task 6.3.
- [x] **Step 2: Run** `ONE .test-dist/core/test/unit/providers/<file>.test.js`. Expected: 1 of 2 fails, the one the companion marks.
- [x] **Step 3: Make the change** the companion gives. In the same commit, at `probe.ts:1762` in `protocolHints`, delete the first of the two `includes` tests. Any text that holds the first literal holds the second, so no behaviour changes and no test is added for it.
- [x] **Step 4: Run** the same command. Expected: 2 of 2.
- [x] **Step 5: Commit.** `fix(providers): tighten plugin body transforms`

### Task 6.4: The SSE endpoint, in discovery and in the tool hub

**Files:**
- Modify: `packages/core/src/mcp/tool-discovery.ts:241`
- Modify: `packages/core/src/mcp/toolhub-mcp.ts:1045`
- Test: one new file under `packages/core/test/unit/mcp/`, 2 tests
- Test: `packages/core/test/integration/mcp/toolhub-mcp-runtime.test.mjs`, 1 test added beside the SSE tests at line 807

**Interfaces:** none.

- [x] **Step 1: Write the three tests** named in the companion, Task 6.4.
- [x] **Step 2: Run** `ONE .test-dist/core/test/unit/mcp/<file>.test.js`, then `ONE --test-name-pattern="<the new test's name>" .test-dist/core/test/integration/mcp/toolhub-mcp-runtime.test.js`. Expected: 1 of 2 fails in the unit file. The tool hub test fails after about 12 seconds (run, auditor).
- [x] **Step 3: Make both changes** the companion gives. The tool hub change has three lines after its refusal that the audit added. They are in the companion.
- [x] **Step 4: Run** both commands. Expected: all pass.
- [x] **Step 5: Commit.** `fix(mcp): tighten the SSE endpoint handling`

### Task 6.5: Error body redaction

**Files:**
- Modify: `packages/core/src/gateway/http/io.ts:283-292`
- Test: `packages/core/test/unit/gateway/send-gateway-error.test.mjs`, 2 tests added

**Interfaces:** none.

- [x] **Step 1: Write the two tests** named in the companion, Task 6.5.
- [x] **Step 2: Run** `ONE .test-dist/core/test/unit/gateway/send-gateway-error.test.js`. Expected: 1 of the 2 new tests fails, the one the companion marks.
- [x] **Step 3: Make the three pattern edits** the companion gives.
- [x] **Step 4: Run** the same command. Expected: all pass.
- [x] **Step 5: Commit.** `fix(gateway): tighten error body redaction`

### Task 6.6: The copied launch command on Windows (alert 43)

**Files:**
- Modify: `packages/core/src/profiles/launch-core.ts:86-95`, `:402-407`
- Test: `packages/core/test/unit/profiles/profile-launch-core.test.mjs`, 1 test added

**Interfaces:** none.

- [x] **Step 1: Write the test** named in the companion, Task 6.6. It stubs `process.platform`.
- [x] **Step 2: Run** `ONE .test-dist/core/test/unit/profiles/profile-launch-core.test.js`. Expected: the new test fails.
- [x] **Step 3: Make the change** the companion gives.
- [x] **Step 4: Run** the same command. Expected: all pass.
- [x] **Step 5: Commit.** `fix(profiles): give some profiles by id in the copied Windows command`

### Task 6.7: A pattern in the plugin SQL check (alert 2)

**Files:**
- Modify: `packages/core/src/plugins/backend-service.ts:281`
- Test: one new file under `packages/core/test/unit/plugins/`, 2 tests

**Interfaces:**
- Produces: `export function sqlCanReturnRows(sql: string): boolean`. The function exists and is not exported today.

- [x] **Step 1: Write the two tests** named in the companion, Task 6.7, and add `export` to the function. Without the export `node build/test.mjs core` stops with esbuild's "No matching export" (inferred).
- [x] **Step 2: Run** `ONE .test-dist/core/test/unit/plugins/<file>.test.js`. Expected: 1 of 2 fails. The companion says what the failing run looks like.
- [x] **Step 3: Change the one pattern arm** the companion gives.
- [x] **Step 4: Run** the same command. Expected: 2 of 2.
- [x] **Step 5: Commit.** `fix(plugins): simplify a pattern in the plugin SQL check`

### Task 6.8: Free-tier ids are drawn with `randomInt` (alert 40)

**Files:**
- Modify: `packages/core/src/agents/local-providers/opencode-freetier.ts:2`, `:218-225`
- Test: the four existing shape assertions in `packages/core/test/unit/agents/local-agent-provider-opencode-freetier.test.mjs:29`, `:39`, `:135`, `:136`

**Interfaces:** none.

No failing test is possible here. The change removes a bias that the shape assertions (`/^ses_[0-9a-f]{12}[0-9A-Za-z]{14}$/`) cannot see.

- [x] **Step 1: Run** `ONE .test-dist/core/test/unit/agents/local-agent-provider-opencode-freetier.test.js`. Expected: all pass.
- [x] **Step 2: Replace** the byte and the modulo with `randomInt(OPENCODE_ID_BASE62.length)` from `node:crypto`. `randomBytes` leaves the import.
- [x] **Step 3: Run** the same command and `npm run typecheck`. Expected: all pass, clean. (run, research) The bias fell from a ratio of 1.248 to 0.999 over 200,000 ids.
- [x] **Step 4: Commit.** `fix(providers): draw free-tier ids with randomInt`

### Task 6.9: Redirects in LLM Router's own requests

This task is this plan's design. The research did not prototype it. An auditor built it from this text, apart from the two callers added afterwards (`discovery.ts` and `fusion-vision-mcp.ts` below). Redirect handling follows the rule in the companion, Task 6.9. A refused redirect gives an error that names the address and says to set it as the URL.

**Files:**
- Create: one module under `packages/core/src/proxy/`, named in the companion
- Modify: `packages/core/src/providers/probe.ts:1342`. The line moves by 7 after Task 6.3.
- Modify: `packages/core/src/mcp/tool-discovery.ts:217`, `:323`
- Modify: `packages/core/src/mcp/toolhub-mcp.ts:1001`, `:1100`, `:1222`
- Modify: `packages/core/src/agents/local-providers/codex.ts:592`, `grok.ts:715`, `kimi.ts:417`
- Modify: `packages/core/src/gateway/features/hosted-web-search/discovery.ts:692`
- Modify: `packages/core/src/mcp/fusion-vision-mcp.ts:404`, `:1144`
- The companion's table names the function that holds each line, since line numbers move as earlier tasks land.
- Test: one new file under `packages/core/test/unit/proxy/`, 6 tests
- Test: 1 test added to `packages/core/test/unit/providers/provider-probe.test.mjs`, 2 to the new unit file of Task 6.4, 1 to `packages/core/test/unit/agents/local-agent-provider-codex.test.mjs`, 1 to `packages/core/test/integration/gateway/gateway-virtual-models.test.mjs`, 2 to `packages/core/test/integration/mcp/fusion-vision-mcp.test.mjs`

**Interfaces:**
- Produces: one exported helper. Its name, signature and body are in the companion. The body is given whole there, because the algorithm is the decision.

- [x] **Step 1: Write the six tests of the new module** named in the companion, Task 6.9.
- [x] **Step 2: Run** `node build/test.mjs core`. Expected: the build stops with esbuild's "Could not resolve", since the module does not exist. A missing module fails in the build and not in the test run.
- [x] **Step 3: Create the module.** Run `ONE .test-dist/core/test/unit/proxy/<file>.test.js`. Expected: 6 of 6 (run, auditor).
- [x] **Step 4: Write the seven caller tests** named in the companion.
- [x] **Step 5: Run** each file through `ONE`. Expected: 6 of the 7 fail. The seventh is the ordinary case of Review Focus 3 and passes before and after. (run, auditor, for the first four) Each fails with its fix undone. (inferred) The three in the last two files, which no one has built.
- [x] **Step 6: Change the callers** as the companion's table says.
- [x] **Step 7: Run** each file again, then `npm run typecheck`. Expected: all pass, clean.
- [x] **Step 8: Commit.** `fix(core): tighten redirect handling in LLM Router's own requests`

**Not checked for this task.** The tool hub's three fetches inside the built runtime bundle. A proxy between LLM Router and the host (run, auditor: no proxy-origin problem returned in the suite). The two callers added after the audit, in any run.

### Landing PR 6

- [x] `/verify`, then the core suite with the gateway entry. Expected: 0 failed, and the pass count rises by the tests this PR adds. The builder states the totals.
- [x] Open the PR: `fix(core): harden several provider, plugin and MCP paths`. The body lists the alert numbers and the refusals above, and nothing from the companion.
- [x] Review on another model: `code-reviewer`, `silent-failure-hunter`, `pr-test-analyzer` with `model: "opus"`. The reviewers get the companion's path. Each is told to try one input per item that the tests do not hold. One fix round. A finding beyond the tasks goes to the private findings file, with a neutral register row.
- [x] Read every CI job by hand. The CodeQL check must report 2, 17, 34, 40 and 43 as fixed. Report an alert that stays open with the query's reason. Do not dismiss it without the owner's word.
- [x] The owner's word to merge. Security fixes also need his word before the push (the standing rule).
- [x] Register at the merge: F-GATEWAY-73 gains a neutral "Since" sentence, and the standing table's hardening row leaves. With PR 1 merged, read the open alert count with `gh api "repos/jrmatherly/llm-router/code-scanning/alerts?state=open" --jq length`. Expected: `0`.

Landed 2026-12-01 UTC: merged as PR 244 (`7f847790`) after four reviews and two fix rounds. The code scanning check on the PR's merge ref found no open alert. Changed from this text:

- **The redirect rule (Task 6.9).** The owner chose it on 2026-12-01 UTC, after research he asked for. A redirect is followed only to the same scheme, host and port. A GET or HEAD follows any redirect status. Any other method follows 307 and 308 only. Three hops at most, and a `Location` with a username or password is refused. The first text followed 307 and 308 only for every method, and its reason, that 301, 302 and 303 turn a POST into a GET, does not apply to a GET. The MCP SDKs use this rule since their fix for CVE-2026-111769. Not taken: `http://` to `https://` on the same host.
- **Token refreshes and the Fusion usage event** go through `fetchWithoutRedirect` in the same module, where the text said `redirect: "error"`, so the error names the address and says it answered with a redirect. The usage event is not retried after one.
- **Task 6.10, added on the owner's word.** `LLMR_INTERNAL_BACKGROUND_TEST=1` starts an unpackaged desktop build with its Dock icon hidden and no window shown or focused. Only `tests/e2e/electron-cdp.spec.ts` sets it. Run once on a Mac: the spec passed 6 of 6 and the frontmost app, sampled 24 times, did not change. F-TEST-110 has what it does not hold back.
- **Task 6.2's lines** answer "unknown" when the rest of the key holds any other login's suffix anywhere, where the text's three lines read it only at an anchored position. They are still interim, and Task 9.2 still deletes them.
- **Task 6.5** has four changes where Step 3 says three, and the bare-secret pattern is two replaces, so that the `sk`, `rk` and `pk` arm stays case-insensitive. The cookie replace stops where a JSON string ends.
- **Task 6.6** also covers the three typographic double quotes that PowerShell reads as quotes.
- **A model refresh** whose guessed address is refused reports it only when no protocol works. With a working protocol it writes one warning and returns as before.
- **A build with a missing module** stops with esbuild's "Cannot read file", not "Could not resolve" (Task 6.9 Step 2).
- **One fault outside the tasks is fixed**: `listLegacySseMcpServerTools` left a promise unawaited when its GET failed first, which was an unhandled rejection on `main` too.

Counts at the head that merged: core 2,988 tests, 2,972 passed, 0 failed, 16 skipped; on the Windows job 2,878 passed and 110 skipped. Electron 48 of 48. End to end 44 passed. The register rows from its reviews are F-GATEWAY-81, F-GATEWAY-82 and F-TEST-110.

---

## PR 7: fork branch `fix/gateway-upstream-and-reason`, then release `v1.0.22-llmr.6`

Repository: `/Users/jason/dev/llmr-gateway`, branch `llmr`, at `bcee27a` (`v1.0.22-llmr.5`). Its tests are vitest: `npx vitest run <file>`. Its gate is `npm run typecheck && npm run typecheck:all && npx vitest run`.

**Why.** Two changes. One hardens how the gateway handles one kind of upstream response (detail in the companion). The other makes the attempt summary give the real reason for an error body in Anthropic's shape, which today reads `error` (F-LOGS-28, public).

**Closes.** F-LOGS-28's fork half. Part of F-GATEWAY-73. No alert in this repository.

**What an honest user could now be refused.** A provider whose address answers a model request with a redirect now gets a 502 that names the address. (read, research) No provider document read says an API endpoint redirects in normal use. The likely honest case is a self-hosted server with a trailing-slash mismatch, or an `http://` base URL for an `https://` host. Release-note line, for LLM Router's notes when PR 8 ships: "The gateway now reports a provider's redirect as an error that names the address. Set that address as the base URL."

**Prototype.** `fork/fork-llmr6.patch` (5 files, +157 −5). `fork/fork-redirect.patch` is an earlier version that the research rejected, and is not the reference.

**How it was checked.**
- (run, lead) The prototype's two new test files pass, 32 of 32.
- (run, auditor) The patch applied to a clone at `bcee27a`. Before the change the new test file gave 8 failed and 1 passed, and the thirteen-row table of Task 7.2 gave 2 failed. After both changes: both typechecks clean, `Test Files 73 passed | 1 skipped`, `Tests 1058 passed | 7 skipped`.

**Not verified.** No live call to any provider. That no preset host redirects is read from documentation and not run. Azure OpenAI, Vertex, GitHub Copilot and LM Studio pages were not read for redirects. The three rows the fix round added to Task 7.2's table were run by the research against the built gateway and not as vitest rows.

### Task 7.1: One kind of upstream response

**Files:**
- Modify: `src/upstream/client.ts:199-208`, and a new function beside `normalizeUpstreamAcceptEncoding`
- Modify: `src/gateway/provider-health-check.ts:53`
- Create: one test file under `src/upstream/`, 9 tests. Its name is in the companion.

**Interfaces:**
- Produces, private to `client.ts`: one function that builds the gateway's own 502 answer, with content type `application/json`. Its name and signature are in the companion.

- [x] **Step 1: Write the nine tests** named in the companion, Task 7.1.
- [x] **Step 2: Run** `npx vitest run src/upstream/<the new test file>`. Expected: `Tests 8 failed | 1 passed` (run, auditor).
- [x] **Step 3: Make the change** the companion gives, with its exact message.
- [x] **Step 4: Run** the same command. Expected: 9 passed.
- [x] **Step 5: Commit**, local only. `fix(gateway): report an upstream redirect as an error`

### Task 7.2: F-LOGS-28, the nested error is the reason

**Files:**
- Modify: `src/gateway/attempt-summary.ts:63-87`
- Test: `src/gateway/attempt-summary.test.ts` (one `describe` added at the end)

**Interfaces:**
- Produces: `describeDetailError(record: Record<string, unknown>, readNested = true): string | undefined`. A record with no message of its own reads its nested `error` object first, one level only. Task 8.2 makes the same change in LLM Router, and the two must write the same text.

- [x] **Step 1: Write the failing table** as `describe('summarizeProviderAttempts with upstream error bodies')` with one `it.each`. Each row is `[name, details, reason]`, and the assertion is

  ```ts
  expect(summarizeProviderAttempts([{ provider_name: 'P', stage: 'upstream_response', status: 400, message: 'Upstream request failed.', details }]))
    .toBe(`[P|upstream_response|400] ${reason}`);
  ```

  The sixteen rows are the sixteen bodies the research measured, as each provider documents its body:

  | Name | `details` | Reason |
  |---|---|---|
  | Anthropic | `{ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' }, request_id: 'req_1' }` | `overloaded_error: Overloaded` |
  | Anthropic with details | `{ type: 'error', error: { type: 'rate_limit_error', message: 'You have reached your API usage limits', details: { error_code: 'enforced_spend_limit_reached' } }, request_id: 'req_1' }` | `rate_limit_error: You have reached your API usage limits` |
  | OpenAI | `{ error: { message: 'Invalid model', type: 'invalid_request_error', param: 'model', code: 'model_not_found' } }` | `model_not_found: Invalid model` |
  | OpenAI without a code | `{ error: { message: 'Rate limit reached', type: 'requests', param: null, code: null } }` | `requests: Rate limit reached` |
  | OpenAI Responses | `{ error: { message: 'Unsupported parameter', type: 'invalid_request_error', param: 'temperature', code: 'unsupported_parameter' } }` | `unsupported_parameter: Unsupported parameter` |
  | Azure OpenAI | `{ error: { message: 'Filtered', param: 'prompt', code: 'content_filter', status: 400, innererror: { code: 'ResponsibleAIPolicyViolation' } } }` | `content_filter: Filtered` |
  | Gemini and Vertex | `{ error: { code: 400, message: 'API key not valid.', status: 'INVALID_ARGUMENT', details: [] } }` | `400: API key not valid.` |
  | Gemini Interactions | `{ error: { code: 'invalid_request', message: 'The value is not supported' } }` | `invalid_request: The value is not supported` |
  | Bedrock | `{ message: 'Model access denied.' }` | `Model access denied.` |
  | OpenRouter | `{ error: { code: 402, message: 'Insufficient credits', metadata: {} } }` | `402: Insufficient credits` |
  | Mistral | `{ object: 'error', message: 'Invalid model: x', type: 'invalid_request_error', param: 'model', code: 'unknown_model' }` | `unknown_model: Invalid model: x` |
  | Mistral 422 | `{ detail: 'Validation failed' }` | `Validation failed` |
  | Groq | `{ error: { message: 'Model decommissioned', type: 'invalid_request_error' } }` | `invalid_request_error: Model decommissioned` |
  | Ollama | `{ error: 'model "x" not found' }` | `model "x" not found` |
  | an Anthropic SSE error frame | `{ raw: 'event: error\ndata: {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}\n\n' }` | `overloaded_error: Overloaded` |
  | an OpenAI Responses SSE error frame | `{ raw: 'event: error\ndata: {"type":"error","code":"ERR_X","message":"Went wrong","param":null,"sequence_number":1}\n\n' }` | `ERR_X: Went wrong` |

- [x] **Step 2: Run** `npx vitest run src/gateway/attempt-summary.test.ts`. Expected: 3 fail, the three Anthropic rows, each reading `error`. (run, auditor) The thirteen-row table failed on its two Anthropic rows. (run, research) The body with `error.details` read `error` through the built gateway, so the third is inferred for this table.
- [x] **Step 3: Implement.** In `describeDetailError`, when the record has no message and `readNested` is true and `record.error` is a plain object, return the nested call's result (called with `readNested` false) when it has one. The recursion is one level on purpose, since upstream JSON could be nested deep enough to overflow the stack. The nested block in `extractAttemptDetailMessage` (lines 72 to 75) is now unreachable and is deleted.
- [x] **Step 4: Run** the file, then the gate. Expected: all pass, both typechecks clean, `Test Files 73 passed | 1 skipped`, and three more passed tests than the 1,058 the auditor ran with thirteen rows.
- [x] **Step 5: Commit**, local only. `fix(gateway): read Anthropic's nested error as an attempt's reason`

> **Landed, 2026-12-01 UTC.** Tasks 7.1 and 7.2 are merged into the fork's `llmr` as `jrmatherly/llmr-gateway` PR 1 (merge commit `f6a40ea`, four commits), and a second PR followed on the owner's word, PR 2 (merge commit `9cc4fd7`, six commits). Gates G-1 and G-2 are passed for both. Beyond this text, from the reviews and the owner's reading of them: the provider health check gives a redirect the same message and recorded state as a model request, writes its address and its error text as the log does, and fails one check for a base URL it cannot read; a redirect that is not followed is logged as a warning; a target with no readable host reads "another address"; the redirect tests run on undici's own fetch with and without a timeout; and Task 7.2's rule for the reason is replaced by the one Task 8.2 now describes. The fork's gate on `llmr` at `9cc4fd7` (run, lead): both typechecks clean, `Test Files 73 passed | 1 skipped`, `Tests 1097 passed | 7 skipped`. Step 4 below expects these totals, not Task 7.2's. Findings left for the owner's review are in `private/findings/2026-12-01-pr7-review-findings.md`. The release followed on the owner's words the same day: release commit `f130cde`, pushed (G-3), tagged `v1.0.22-llmr.6` (G-4). The fork's Release run passed, and the release holds `the-next-ai-ai-gateway-1.0.22-llmr.6.tgz` and `SHA256SUMS` (run, lead: checksum verified, the package reads version `1.0.22-llmr.6` and its bundle holds the change). PR 7 is complete.

### Task 7.3: The release, four gates

There is no changelog in the fork. A release commit touches only `package.json` and `package-lock.json` (read, research, `bcee27a`). DECISIONS counts the push of the release commit and the push of the tag as one gate. The audit split them, so each push has its own word.

**Files:**
- Modify: `package.json`, `package-lock.json` (by `npm version`)

**Interfaces:**
- Produces: the release asset `the-next-ai-ai-gateway-1.0.22-llmr.6.tgz`, which Task 8.1 installs.

- [x] **Step 1: GATE G-1. The owner's word to push** the branch and open its PR on `jrmatherly/llmr-gateway`. Before he answers he is told there are two commits, the gate's totals, and the refusal above.
- [x] **Step 2: Read the fork's CI run by hand.** Then a review on another model of the two commits, with the companion's path, and one fix round.
- [x] **Step 3: GATE G-2. His word to merge** into `llmr`.
- [x] **Step 4: The release commit.** On `llmr` run `npm version 1.0.22-llmr.6 --no-git-tag-version`, then commit `chore: release 1.0.22-llmr.6` with those two files only. Run the gate again. Expected: the totals of Task 7.2 Step 4.
- [x] **Step 5: GATE G-3. His word to push** `llmr` with the release commit.
- [x] **Step 6: GATE G-4. His word to tag** `v1.0.22-llmr.6` and push the tag. The tag starts the fork's Release workflow, which checks that the tag equals `v` plus the package version.
- [x] **Step 7: Check the release.** Run `gh release view v1.0.22-llmr.6 --repo jrmatherly/llmr-gateway --json assets --jq '.assets[].name'`. Expected: `the-next-ai-ai-gateway-1.0.22-llmr.6.tgz` and `SHA256SUMS`.

---

## PR 8: `fix/gateway-llmr6`

**Why.** LLM Router installs gateway `llmr.6`. The formatter change of Task 7.2 is made in LLM Router's copy in the same PR, because LLM Router drops the gateway's summary only when the two write the same text. Code in the gateway child's preload that the fork change replaces is deleted with its test (reason in the companion).

**One PR, never split (run, research, both orders).** With the `llmr.6` gateway and the old LLM Router formatter, an Anthropic-shaped error reads `... overloaded_error: Overloaded [stub|upstream_response|529] error`, the reason twice and the second wrong. With the `llmr.5` gateway and the new formatter it reads `... error [stub|...] overloaded_error: Overloaded`. The wire table of Task 8.2 fails in both.

**Closes.** F-LOGS-28. The fork-side items of F-GATEWAY-73.

**What an honest user could now be refused.** What PR 7 says. Nothing more in this PR.

**Prototype.** `fork/llmr-move.patch` (5 files, +38 −78), which is this PR without the pin bump. `fork/llmr-error-detail.patch` is the formatter change alone.

**How it was checked.**
- (run, research) The suite ran against a clone of the fork through `LLMR_TEST_GATEWAY_ENTRY`. 2,913 of 2,929 tests passed, none failed, 16 were skipped. Architecture passed 234 of 234.
- (run, auditor) The patch against a build of the fork with PR 7's patch: `error-detail` 24 of 24, `october-issues-wire` 31 of 31, `local-login-origin-wire` 5 of 5, `gateway-fetch-preload` 8 of 8. Against the installed `llmr.5` the wire table fails in both layouts, as the paragraph above says.

**Not verified.** The pin bump itself, since `llmr.6` does not exist yet.

> **Landed, 2026-12-01 UTC.** PR 8 is merged as PR 246 (`1dd6a13d`), by squash at head `7f97a7fa`, on the owner's word, with every CI job green on that head and read by hand (the Docker smoke job, which installs the new tarball, included). Changes from this text: Task 8.2 ports the rule the fork has at `9cc4fd7`, not Task 7.2's, and deletes lines 278 to 283 of `extractAttemptDetailMessage`; its unit table carries the fork's rows; its wire table has twenty rows, twelve of which assert only that the reason appears once per attempt, which compares LLM Router with the built gateway. In the single layout the wire rows passed before the formatter changed, since that layout shows the gateway's own text and never runs LLM Router's formatter (traced, reviewer); only the compatibility layout failed first. Task 8.3's deletion was run on another model down every path LLM Router's config reaches before the push: no key reached another host with the hook or without it. One mock line the deletion left dead in the preload test's helper went with it. Core suite at the merged head: 3,068 tests, 0 failed (run, builder locally and CI on Node 26). What the reviews left is F-GATEWAY-83, F-LOGS-30 and F-TEST-111.

### Task 8.1: The pin

**Files:**
- Modify: `packages/core/package.json:19`, `packages/cli/package.json:39`
- Generated: `package-lock.json`, by `npm install`

**Interfaces:**
- Consumes: the release asset of Task 7.3.

- [x] **Step 1: Set** `@the-next-ai/ai-gateway` in both manifests to `https://github.com/jrmatherly/llmr-gateway/releases/download/v1.0.22-llmr.6/the-next-ai-ai-gateway-1.0.22-llmr.6.tgz`.
- [x] **Step 2: Run** `npm run test:architecture`. Expected: FAIL in `tests/architecture/gateway-dependency.test.mjs`, "every manifest that depends on the gateway names one release tarball, and the lockfile pins its bytes".
- [x] **Step 3: Run** `npm install`. Expected: the lockfile's gateway entry gets the new `resolved`, `version` and `integrity`, and nothing else in it moves. `git diff --stat` names three files.
- [x] **Step 4: Check the bytes.** `npm` compares the lockfile's `integrity` with the tarball on install. Run `npm ci` once. Expected: a clean install with no integrity error.
- [x] **Step 5: Run** `npm run test:architecture`. Expected: all pass. Do not commit yet. Task 8.2 lands in the same commit, since the suite is red between them.

### Task 8.2: The formatter, the unit test and the wire table

**Files:**
- Modify: `packages/core/src/gateway/http/error-detail.ts:269-293`
- Test: `packages/core/test/unit/gateway/error-detail.test.mjs` (one test at the end)
- Test: `packages/core/test/integration/gateway/october-issues-wire.test.mjs:344-366`

**Interfaces:**
- Consumes: the rule the fork has at `llmr` `9cc4fd7`, which replaced Task 7.2's on the owner's word of 2026-12-01 UTC (a reason must not lose an informative part, his example `insufficient_quota` read as `server_error`). `describeDetailError(record)` in the fork's `src/gateway/attempt-summary.ts` is the text to port, with `detailLabel`, `trimmedString` and `attemptLabelLimit`, and the two string fallbacks for `error` and `detail` in `extractAttemptDetailMessage` are deleted as there. The reason is the body's own code or type, then the nested error's code or type, then one message (own, nested, an `error` string, or `detail`); a top-level type of plain `error` gives way to the nested error; equal labels show once; a label is cut at 60 characters and the reason at 200.

> **Changed after this task was written, 2026-12-01 UTC, not yet audited against `error-detail.ts`.** Steps 1 to 5 below still hold for their rows, since each of the six wire rows and the unit test reads the same under the new rule (run in the fork, where the same bodies are rows of `src/gateway/attempt-summary.test.ts`). Before building, read that table at `9cc4fd7` (thirty-odd rows) and add to Step 1 the rows the new rule changed: a code beside a nested type, a code beside a nested code, a status beside a nested type, xAI's code beside an error string, a code beside a detail, a bare `error` type beside a nested message, two long labels before a message, and a type equal to its error string. LLM Router strips the fork's summary only on an exact match, so a row that differs shows the reason twice (run, reviewer, against `llmr` at the time).

- [x] **Step 1: Write the failing unit test.**

  ```js
  test("an Anthropic error body gives its nested type and message as the reason, not its top-level type", () => {
    const details = { type: "error", error: { type: "overloaded_error", message: "Overloaded" }, request_id: "req_1" };
    const input = JSON.stringify({ error: { message: "All target providers failed.", attempts: [{ provider_name: "P", stage: "upstream_response", status: 529, message: "Upstream request failed.", details }] } });
    assert.equal(JSON.parse(appendAggregateErrorAttemptSummary(input)).error.message, "All target providers failed. [P|upstream_response|529] overloaded_error: Overloaded");
  });
  ```

- [x] **Step 2: Replace the wire test** at line 345 with a table, in both layouts. Its name becomes `an upstream refusal reaches the client with its reason once per attempt, for each provider's error body (${layout})`. The stub answers 400 with the current row's content type and body. Rows, as `[content type, body, reason]`:
  1. `application/json`, `{ type: "error", error: { type: "overloaded_error", message: "Overloaded" }, request_id: "req_1" }`, `overloaded_error: Overloaded`
  2. `text/event-stream`, `'event: error\ndata: {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}\n\n'`, `overloaded_error: Overloaded`
  3. `application/json`, `{ error: { message: "upstream refused this request", type: "invalid_request_error" } }`, `invalid_request_error: upstream refused this request`
  4. `application/json`, `{ error: { code: 400, message: "API key not valid.", status: "INVALID_ARGUMENT" } }`, `400: API key not valid.`
  5. `application/json`, `{ message: "Model access denied." }`, `Model access denied.`
  6. `application/json`, `{ error: "model \"x\" not found" }`, `model "x" not found`

  For each row, with `n = Math.min(attempts.length, 8)`: `assert.equal(message.split(\`] ${reason}\`).length - 1, n, text)` and `assert.equal(message.split("|400] ").length - 1, n, text)`.
- [x] **Step 3: Run** `ONE .test-dist/core/test/unit/gateway/error-detail.test.js`, then `ONE --test-name-pattern="an upstream refusal reaches the client" .test-dist/core/test/integration/gateway/october-issues-wire.test.js`. Expected: the unit test fails with `... [P|upstream_response|529] error`, and the wire table fails in both layouts on rows 1 and 2.
- [x] **Step 4: Implement** the formatter change.
- [x] **Step 5: Run** both commands. Expected: PASS in both layouts.
- [x] **Step 6: Commit** Tasks 8.1 and 8.2 together. `fix(gateway): move to gateway 1.0.22-llmr.6 and give an Anthropic error's real reason`

### Task 8.3: A preload hook the fork now covers is deleted

**Files:**
- Modify: `packages/core/src/gateway/core-runtime/supervisor.ts:627-642` (16 lines deleted)
- Modify: `packages/core/test/unit/gateway/gateway-fetch-preload.test.mjs:140-183` (one test deleted) and `:4` (the `node:http` import, then unused)
- Kept: `packages/core/test/integration/gateway/local-login-origin-wire.test.mjs:68`

**Interfaces:** none.

This task deletes code, so its test-first step is the kept wire test, which must pass before and after.

- [x] **Step 1: Run the guard**, which is the kept wire test: `ONE .test-dist/core/test/integration/gateway/local-login-origin-wire.test.js`. Expected: PASS against the installed `llmr.6`.
- [x] **Step 2: Delete** the comment and the hook from `gatewayFetchPreloadScript`, and the test named in the companion with its import.
- [x] **Step 3: Run the guard again.** Expected: PASS. What a failure would mean is in the companion.
- [x] **Step 4: Run** `ONE .test-dist/core/test/unit/gateway/gateway-fetch-preload.test.js`. Expected: 8 of 8.
- [x] **Step 5: Commit.** `refactor(gateway): drop a preload hook the gateway now covers`

### Landing PR 8

- [x] `/verify`, then the core suite with the gateway entry set to the installed package. Expected: 0 failed, 16 skipped. The pass count equals the count before this PR, since one test is deleted and one is added.
- [x] Nothing else moves (read, research): `docker/seed-npm-cache.mjs` takes every GitHub release asset from the lockfile, the Docker release's guard accepts any `llmr-gateway/releases/download/*`, and no workflow names a version.
- [x] Open the PR: `fix(gateway): move to gateway 1.0.22-llmr.6`. Review on another model (`code-reviewer`, `pr-test-analyzer`, `model: "opus"`), one fix round.
- [x] Read every CI job by hand, the Docker smoke job included. It installs the new tarball.
- [x] The owner's word to merge.
- [x] Register at the merge: F-LOGS-28 moves to "Closed since found", F-GATEWAY-73 gains a neutral "Since" sentence, the standing table's fork row leaves, recount.

---

## PR 9: `feat/login-binding-id`

**Why.** Several places tie a local login to its provider. The owner chose design A on 2026-12-01. Import writes one opaque id on the provider (`loginId`) and on each of the login's plugins (`login: { id, kind }`). The kind is a stored field too. On the two points he deferred, the lead chose the stricter migration and the "import again" line.

**Closes.** The register's standing item "The match between a login and its provider", and the last open part of F-GATEWAY-73. It replaces Task 6.2's lines.

**What a user sees.** Nothing on an honest config. Each login is bound at the first load after the upgrade and the ids are saved with the next save. A rename, a remove and an import again need no care. A config saved by this version still works on 9.3.1, which ignores the two new fields.

**What an honest user could now be refused.** After the upgrade, a login stays unbound, and sends nothing, when it cannot be matched with certainty to one provider, or when its provider's address is one it does not own. The last case includes a user who is logged out of the agent, or whose agent config cannot be read, at the first start. It also includes a user who typed another address into a login's provider by hand. The provider's dialog then shows the line of Task 9.6, and the next load tries again.

Release-note line: "A local login is now tied to its provider by an id. After the upgrade, a provider that shows 'import this login again' was not matched automatically: import it again from Providers, Add, Import local agent provider."

**Prototype.** `binding/stable-login-binding.patch` (20 source files, +127 −261, one new 114-line module, one new test file of 11 tests). It is design A without the stricter migration, without the "import again" line, without Task 9.7 and without the fixture work of Task 9.8. For Tasks 9.3 and 9.6 the reference is `audit/b/pr9-built.patch`, which an auditor built from this text on top of the prototype. The prototype does not apply after PR 6: it conflicts in `login-origins.ts` and `opencode-freetier.ts`. The builder writes from this plan after PR 6 has merged, and reads the patches to compare.

**How it was checked.**
- (run, research) Design A at compile level with a ZCode login and a fake key. 11 new tests, 6 of which fail on today's code.
- (run, auditor) Tasks 9.3 and 9.6 built from this text on top of the prototype. The binding test file passes 17 of 17. The first-load, save and reload test passes. `config.ts` importing `login-origins.ts` adds no import cycle. Architecture 234 of 234, lint clean. The "import again" line renders.
- (run, auditor) Task 9.1 as first drafted broke the typecheck in seven importers. The split between Tasks 9.1 and 9.2 below is the correction, and was not rerun.
- (read, fix round) Each importer under `packages/core/src/agents/local-providers/` writes, for a new provider, an address its own login owns. The list is in the companion, Task 9.3.

**Not verified.** Any real login. Only ZCode with a fake key, and only up to the compiled config. No request was sent. The renderer in a window. The manifest path by a run. The migration on the owner's real database. Windows. The Electron and CLI suites. Tasks 9.2, 9.4, 9.5 and 9.7 beyond the prototype. Whether all 24 failures in `claude-login-pass-through-wire` are fixtures only (Task 9.8 shows it). No version of the Codex importer in this repository's history wrote another address than Codex's own (read, fix round, `git log -S`), so a stored Codex provider at another address is a hand edit. It stays unbound and shows the line. The audit's ruling accepts that, and the auditor ran it at the load step only.

Each task below has its inputs, test names and assertions in the companion under the same number. The public steps name a test only where the name tells nothing about the fault.

### Task 9.1: The binding module

**Files:**
- Create: `packages/core/src/providers/login-binding.ts` (pure, no `node:` import, safe for the renderer bundle)
- Modify: `packages/core/src/contracts/app.ts` (`GatewayProviderConfig` only)
- Test: `packages/core/test/unit/agents/login-binding.test.mjs` (new, 8 tests in this task)

**Interfaces. Every later task uses these names.**

```ts
export type LoginStamp = { id: string; kind: string };
export const localAgentPluginKeyPrefix = "llmr-local-agent-";
export const localAgentLoginApiKey = "llmr-local-agent-login";
export function isLocalLoginPlugin(plugin: unknown): boolean;
export function loginStamp(plugin: unknown): LoginStamp | undefined;
export function loginKindForSuffix(suffix: string): string | undefined;
export function loginPluginsForProvider(providerPlugins: unknown[] | undefined, provider: Pick<GatewayProviderConfig, "loginId"> | undefined): Record<string, unknown>[];
export function loginProviderForPlugin<T extends Pick<GatewayProviderConfig, "loginId">>(plugin: unknown, providers: T[]): T | undefined;
export function withUniqueLoginIds<T extends Pick<GatewayProviderConfig, "loginId">>(providers: T[]): T[];
export function migrateLoginBindings<T extends LegacyProvider>(
  providers: T[],
  providerPlugins: unknown[],
  newId: () => string,
  ownsAddress: (plugin: Record<string, unknown>, kind: string, provider: T) => boolean
): { providerPlugins: unknown[]; providers: T[] };
```

In `contracts/app.ts` this task adds `GatewayProviderConfig.loginId?: string` and nothing else. The import result's field is Task 9.2's, because adding it here breaks the typecheck in the seven importers and blocks this task's commit (run, auditor, 8 errors).

The table of kinds that `loginKindForSuffix` returns is in the companion, Task 9.1.

- [x] **Step 1: Write the eight tests** named in the companion, Task 9.1. Five pass `() => true` as `ownsAddress`. Three pin the address rule and the upgrade: with `ownsAddress` false the result equals the input, a login left unbound at one run is bound at the next once `ownsAddress` is true, and the migration changes no stored `key` and no stored `providerName` (Review Focus 5).
- [x] **Step 2: Run** `node build/test.mjs core`. Expected: the build stops with esbuild's "Could not resolve", since the module does not exist.
- [x] **Step 3: Implement the module.** `withUniqueLoginIds` clears a `loginId` that two providers carry. `migrateLoginBindings` leaves a stamped plugin alone. It binds an unstamped login plugin only when exactly one provider qualifies and `ownsAddress` is true for it. It never changes a stored `key` or `providerName` and removes nothing. The rule for which providers qualify is in the companion.
- [x] **Step 4: Run** `ONE .test-dist/core/test/unit/agents/login-binding.test.js`, then `npm run typecheck`. Expected: 8 of 8, clean.
- [x] **Step 5: Commit.** `feat(providers): a login binding module, by id`

### Task 9.2: Import stamps the id and the kind, and the kind is read from the stamp

**Files:**
- Modify: `packages/core/src/contracts/app.ts` (`LocalAgentProviderImportResult`, one new type)
- Modify: `packages/core/src/agents/local-providers/service.ts` (`importLocalAgentProvider`)
- Modify: the seven importers' return types to `LocalAgentProviderImportTemplates`: `claude-apps-gateway.ts`, `claude-code.ts`, `codex.ts`, `grok.ts` (two functions), `kimi.ts`, `opencode.ts`, `zcode.ts`
- Modify: `packages/core/src/agents/local-providers/login-origins.ts:37-47`, `shared.ts:33-39`, `opencode-freetier.ts:54-60`
- Modify: `packages/ui/test/unit/provider-setup-steps.test.ts:115` (the fixture gains `loginId`)
- Test: `packages/core/test/unit/agents/login-binding.test.mjs` (4 tests added)

**Interfaces:**
- Produces, in `contracts/app.ts`: `LocalAgentProviderImportResult.loginId: string` and `export type LocalAgentProviderImportTemplates = Omit<LocalAgentProviderImportResult, "loginId">`.
- Produces: `importLocalAgentProvider(request): Promise<LocalAgentProviderImportResult>` returns `loginId` (a `randomUUID()`), and every plugin it returns carries `login: { id: loginId, kind }`. The kind is read with `loginKindForSuffix` from the template key while it still holds the name placeholder. A template with no known kind throws `Local agent login template has no known kind.`
- Produces: `localLoginKind(plugin)` returns the stamped kind when it is a known `LocalLoginKind`, `undefined` for a plugin that is not a local login or whose kind is `opencode-public`, and `"unknown"` otherwise. `isOpenCodePublicFreeTierPlugin(value)` is `loginStamp(value)?.kind === "opencode-public"`.
- **Deleted:** the key-suffix kind lookup, which is `kindsBySuffix` in `login-origins.ts` and `localAgentPluginKeyPattern` and `localAgentPluginKeySuffix` in `shared.ts`, and with it the three lines Task 6.2 added.

- [x] **Step 1: Write the four tests** named in the companion, Task 9.2. One is `import stamps one id and the template's kind on every plugin`. It also asserts that the address import writes is one the login owns, which is the premise of Task 9.3's rule.
- [x] **Step 2: Run** `ONE .test-dist/core/test/unit/agents/login-binding.test.js`. Expected: 3 of the 4 new tests fail. The fourth is a guard that is true today.
- [x] **Step 3: Implement.**
- [x] **Step 4: Run** the same command, then `npm run typecheck`. Expected: the binding file passes, and the typecheck is clean with the fixture at line 115 updated.
- [x] **Step 5: Commit.** `feat(providers): import stamps a login's id and kind`

### Task 9.3: The config parses the id and migrates an old config, with the stricter rule

**Files:**
- Modify: `packages/core/src/config/config.ts:1019` (`pickConfig`), `:1694-1721` (`parseProviders`)
- Test: `packages/core/test/unit/agents/login-binding.test.mjs` (5 tests added)

**Interfaces:**
- Consumes: `migrateLoginBindings`, `withUniqueLoginIds` from Task 9.1. `localLoginRefusal(plugin, url, kind)` and the type `LocalLoginKind` from `login-origins.ts`.
- Produces: `parseProviders` keeps `loginId` and returns `withUniqueLoginIds(withProviderIds(providers))`. `pickConfig` runs the migration after `withoutClaudeCodeStoredLogin`, with `randomUUID` and this predicate:

  ```ts
  (plugin, kind, provider) =>
    kind === "opencode-public" || localLoginRefusal(plugin, provider.api_base_url ?? "", kind as LocalLoginKind) === undefined
  ```

  `api_base_url` is optional. A provider without one passes `""`, which is refused.

**The rule, after the audit.** A login is bound only to a provider whose address the login owns. The audit's ruling 5 asked for a second clause, the address the kind's import template writes, read from the template. The fix round read every importer. Each writes an address its login owns, so the clause would add nothing and no literal is added to the predicate. Task 9.2's import test pins that premise. The tests below pin both sides of the rule for Codex and for one other kind.

- [x] **Step 1: Write the five tests** named in the companion, Task 9.3. Each goes through `loadAppConfig` in the isolated home:
  - a stored 9.3.1-shaped ZCode config is bound after one load, and equal after a save and a second load;
  - a login that cannot be read at the first load stays unbound, and binds at a later load once it can (Review Focus 4);
  - a stored Codex provider at Codex's own address, taken from `codexDefaultBaseUrl`, binds at the first load;
  - the same Codex provider at `https://elsewhere.test/v1` stays unbound;
  - the ZCode provider of the first test, moved to `https://elsewhere.test/v1`, stays unbound.
- [x] **Step 2: Run** `ONE .test-dist/core/test/unit/agents/login-binding.test.js`. Expected: the first three fail, since `parseProviders` drops `loginId` and nothing migrates. The last two pass today and guard the rule.
- [x] **Step 3: Implement.**
- [x] **Step 4: Run** the same command, then `npm run test:architecture`. Expected: all pass (run, auditor, 17 of 17 with the first two of these five built, and architecture 234 of 234).
- [x] **Step 5: Commit.** `feat(config): bind an old config's logins by id at load`

### Task 9.4: The compiler goes by id

**Files:**
- Modify: `packages/core/src/gateway/core-runtime/config-compiler.ts:70-112`, `:267-306`, `:314-344`, `:652-705`, `:717-732`, `:798-808`
- Test: `packages/core/test/unit/agents/login-binding.test.mjs` (3 tests added)

**Interfaces:**
- Consumes: `isLocalLoginPlugin`, `loginPluginsForProvider`, `loginProviderForPlugin`.
- Produces: `normalizeCoreProviderPluginNames` compiles a login plugin to each runtime name of the provider that carries its id, the first under its own key and the others under `<key>-runtime-<runtime name>`, and leaves it out when no provider carries the id. `withProviderCapabilityPluginAliases` skips login plugins. `withMissingCodexOauthProviderPlugins` returns `{ providerPlugins, providers }` and gives a recovered Codex plugin `login: { id: provider.loginId ?? \`recovered:${runtimeName}\`, kind: "codex" }`. `withCodexOauthProviderBaseUrl(provider, providerPlugins)` goes by id.
- **Deleted:** `codexOauthLocalProviderNames`, `addProviderNameVariants`.

- [x] **Step 1: Write the three compile tests** named in the companion, Task 9.4, with their exact expected lists. One is `a login's plugins with no provider carrying their id are left out`.
- [x] **Step 2: Run** `ONE .test-dist/core/test/unit/agents/login-binding.test.js`. Expected: the three fail.
- [x] **Step 3: Implement.**
- [x] **Step 4: Run** the same command. Expected: all pass.
- [x] **Step 5: Commit.** `feat(gateway): compile a login's plugins to the provider that carries its id`

### Task 9.5: Account, model refresh and the Claude login pass-through go by id

**Files:**
- Modify: `packages/core/src/providers/account-service.ts:1561-1622` (`localAgentProviderPluginMatches` deleted)
- Modify: `packages/core/src/providers/model-auto-refresh.ts:449-482` (`localAgentProviderPluginMatches`, `providerPluginAliases` deleted)
- Modify: `packages/core/src/gateway/features/claude-login-pass-through.ts:83-90`
- Test: one test added to each of `provider-account-service.test.mjs`, `provider-model-auto-refresh.test.mjs` and `claude-login-pass-through.test.mjs`

**Interfaces:**
- Consumes: `loginPluginsForProvider(config.providerPlugins, provider)` from Task 9.1, in the three places.

- [x] **Step 1: Write the three tests** the companion gives, Task 9.5.
- [x] **Step 2: Run** each file through `ONE`. Expected: each new test fails.
- [x] **Step 3: Implement.**
- [x] **Step 4: Run** each file again. Expected: the new tests pass. Other tests in these files fail on their fixtures until Task 9.8.
- [x] **Step 5: Commit.** `feat(providers): go by a login's id in the account, refresh and pass-through paths`

### Task 9.6: The interface carries the id, and says "import again" for an unbound login

**Files:**
- Modify: `packages/ui/src/pages/home/shared/types.ts:92` (`AddProviderDraft.loginId?: string`)
- Modify: `packages/ui/src/pages/home/shared/providers.ts:846-1000`
- Modify: `packages/ui/src/pages/home/App.tsx:1919-1960`, `:2019`
- Modify: `packages/ui/src/pages/home/components/providers.tsx` (`AddProviderForm`)
- Test: `packages/ui/test/component/provider-local-login-status.test.tsx`, `packages/ui/test/unit/provider-setup-steps.test.ts`

**Interfaces:**
- Produces: `importedLoginDraftFields(result)` also returns `loginId`. `providerLoginIdForSave(draft: AddProviderDraft, existingProvider: GatewayProviderConfig | undefined): string | undefined` is the draft's id when the draft holds imported plugins, else the existing provider's. `providerConnectivityProviderPlugins`, `removeLocalAgentProviderPluginsForProvider` and `isClaudeLoginProvider` use `loginPluginsForProvider`. About 90 lines are deleted.
- Produces: `loginNeedsImport(draft: Pick<AddProviderDraft, "apiKey" | "baseUrl" | "loginId" | "providerPlugins">, providerPlugins: unknown[] | undefined): boolean`. True when the draft holds the login key, holds no freshly imported plugins, no stored plugin carries its `loginId`, and its address is not the Codex address (a Codex login at its own address is recovered at compile time).
- Copy, fixed: `This provider's local login is not linked to it, so nothing is sent with it. Import it again from Providers, Add, Import local agent provider.`

- [x] **Step 1: Write the failing tests.**
  - `a saved provider that holds the login key and has no bound login says to import it again`. Render `AddProviderForm` in edit mode with the test file's draft and `providerPlugins={[]}`, and assert the markup includes the copy. The draft's address is `https://elsewhere.test/v1`. With a plugin stamped with the draft's `loginId`, assert it does not. With no plugin and the draft's address set to the Codex address, assert it does not, since the compiler recovers that login.
  - `saving a provider that takes a newly imported login removes the old login's plugins`, a unit test of the merge in Step 3.
  - One more, named in the companion, Task 9.6.
- [x] **Step 2: Run** `npm run test:ui`. Expected: the three new tests fail.
- [x] **Step 3: Implement.** Save writes `loginId: providerLoginIdForSave(providerDraft, existingProvider)`. When that differs from the existing provider's, the existing provider's login plugins are removed before the imported ones are merged. The draft built from a saved provider copies its `loginId`. The line renders in `AddProviderForm` where the login's status rows are.
- [x] **Step 4: Run** `npm run test:ui` and `npm run typecheck`. Expected: the three new tests pass (run, auditor, for the first), and the typecheck is clean. 28 other UI tests fail on their fixtures until Task 9.8 (run, auditor).
- [x] **Step 5: Commit.** `feat(ui): carry a login's id through the provider dialog and say when a login is unbound`

### Task 9.7: A login's kind is read from its stamp everywhere

**Files:**
- Modify: `packages/core/src/gateway/core-runtime/config-compiler.ts`, `packages/core/src/providers/probe.ts`, `packages/core/src/providers/oauth-plugin.ts:6`. The five places are listed in the companion, Task 9.7.
- Modify: `packages/ui/src/pages/home/App.tsx:120` (`mergeProviderPlugins`)
- Test: `packages/core/test/unit/agents/login-binding.test.mjs` (1 test added), one UI unit test

**Interfaces:**
- Consumes: `localLoginKind(plugin)` from Task 9.2 and `loginStamp(plugin)` from Task 9.1. `oauth-plugin.ts` is in the renderer bundle and cannot import `login-origins.ts`, so it reads `loginStamp(plugin)?.kind`.

- [x] **Step 1: Write the two failing tests.** A plugin's kind is read from its stamp, never from its key. Two logins keep their own plugins after `mergeProviderPlugins`. The bodies are in the companion, Task 9.7.
- [x] **Step 2: Run** `ONE .test-dist/core/test/unit/agents/login-binding.test.js` and `npm run test:ui`. Expected: both new tests fail.
- [x] **Step 3: Implement.** Each place that reads a kind from the key reads the stamp instead. `mergeProviderPlugins` replaces a stored login plugin when `login.id` and `key` both match, and any other plugin by `key` as today.
- [x] **Step 4: Run** both commands. Expected: both new tests pass.
- [x] **Step 5: Commit.** `refactor(providers): read a login's kind from its stamp everywhere`

Not converted, by choice: the "already imported" badge (`components/providers.tsx:1640-1656`) and the extensions page (`shared/extensions.ts:385-399`) read names for display only.

### Task 9.8: The fixtures

**Files:**
- Modify: `packages/core/test/support/local-logins.mjs` (one export added), and the same four-line helper in a UI test support file where that import does not resolve
- Modify: 17 core test files under `packages/core/test`:
  - `unit/gateway/`: `local-agent-auth-provider-hook`, `claude-login-pass-through`, `claude-login-route-target`, `router-builtins`, `router-plugin`, `gateway-billing-sync`
  - `unit/providers/`: `provider-probe`, `provider-account-service`, `provider-model-auto-refresh`
  - `unit/agents/`: `local-agent-provider-opencode-freetier`, `local-login-origins`, `provider-plugin-runtime-identity`, `claude-app-gateway-sync`
  - `unit/profiles/claude-login-provider-fallback`, `integration/profiles/profile-service`
  - `integration/gateway/`: `claude-login-pass-through-wire`, `local-login-origin-wire`
- Modify: 7 UI test files under `packages/ui/test`: `component/profiles`, `component/provider-dialog-local-agent`, `component/routing-claude-login`, `component/provider-local-login-status`, `component/onboarding`, `unit/provider-setup-steps`, `integration/providers`

**Interfaces:**
- Produces: `boundLogin(provider, plugins, kind, id = "login-1")`, returning `{ provider: { ...provider, loginId: id }, plugins: plugins.map((plugin) => ({ ...plugin, login: { id, kind } })) }`.

- [x] **Step 1: Run** the core suite with the gateway entry set, and `npm run test:ui`. Expected before this task: about 123 core failures in the 17 files and 28 UI failures in the 7 (run, auditor: 121 on the prototype, 123 with Task 9.3 built). The two wire files skip without the gateway entry, so a count taken without it is 29 short.
- [x] **Step 2: Stamp each fixture** with the helper. No assertion is changed, with two exceptions the companion lists: four tests in `local-login-origin-wire.test.mjs`, and the block Task 6.2 added. Any other test whose assertion would have to change is not a fixture. Stop and report it, with the test's name.
- [x] **Step 3: Run** both suites, `npm run test:electron`, `npm run test:cli`, `npm run test:architecture`, `npm run typecheck`. Expected: none failed. No one has run the Electron and CLI suites on this work.
- [x] **Step 4: Commit.** `test: stamp the login fixtures with their id and kind`

### Landing PR 9

- [x] `/verify`, then the core suite with the gateway entry. Expected: 0 failed.
- [x] Open the PR: `feat(providers): bind a local login to its provider by an id`. The body says what a user sees and the refusal above, and nothing from the companion.
- [x] Review on another model: `code-reviewer`, `type-design-analyzer`, `silent-failure-hunter`, `pr-test-analyzer`, `model: "opus"`, with the companion's path. Each reviewer is asked to attack the companion's section for PR 9. One fix round.
- [ ] **Review-gated.** The PR changes what a user sees in the provider dialog. The owner looks at the "import again" line before the merge.
- [ ] Before the first run on the owner's machine, copy `~/.llm-router/config.sqlite` to a temp home and load it there with the branch's build. That copy is his step or is done on his word. It is not a step a builder runs alone.
- [x] Read every CI job by hand. The owner's word before the push and again to merge.
- [x] Register at the merge: the standing table's row for the match leaves, F-GATEWAY-73 gains its last neutral "Since" sentence, recount.

Landed 2026-12-02 UTC: merged as PR 249 (`7cc50a60`) after four reviews on another model and one fix round. What differs from the text above:

- Task 9.1's migration no longer leaves every stamped plugin alone. A stamped plugin whose id no provider carries is matched again by the same rule and keeps its id, since a save by 9.3.1 drops `loginId` from providers and keeps the stamps. It binds only to a provider that has no login yet.
- Task 9.3's predicate reads a provider's address from any of its three fields, and a binding made at load is saved at that load. "The ids are saved with the next save" above is no longer true.
- Task 9.4's compiler gives a login plugin its `-runtime-<name>` key also when its own key is already taken by another login.
- Task 9.6 moved `mergeProviderPlugins` out of `App.tsx` and added `providerPluginsForSave`. Removing a provider whose login was never bound also removes the unstamped plugins its name reaches.
- Task 9.7 keeps a key match for the stored-token scrub of an entry that has no stamp, since the scrub runs before the migration stamps anything.
- Task 9.2's fixture at `provider-setup-steps.test.ts:115` gained `loginId` in Task 9.6.
- Task 9.8 stamped 18 core files, not 17, and the end-to-end spec `tests/e2e/local-agent-login-import.spec.ts`, which the list missed. Assertions changed in four tests beyond the two listed exceptions (F-TEST-115).
- The two unticked steps were not done before the merge, which the owner asked for with CI green.

---

## After PR 9, each on the owner's word

Neither is a task a builder runs alone.

### GATE G-5: the ruleset rule

- [x] With PRs 1 and 6 merged and the open count at zero, the owner adds "Require code scanning results" to the `main` ruleset, tool CodeQL, security alerts "High or higher". It is a repository setting.
- [x] One throwaway PR adds a line the scanner flags at high severity. Expected: the merge is blocked. That run settles two things the documentation does not state: whether the rule is accepted on a user-owned repository, and whether it counts alerts already on `main`. The PR is closed without a merge and its branch deleted.
- [x] The result goes into the register. The ruleset's bypass for the admin role stays (read, research: mode `always`), so the rule is a stop he can override.

Done 2026-12-02 UTC. The rule was added through the API on the owner's word, not in Settings. PR 250 was the throwaway: two high alerts, a failed `CodeQL` check, and a merge state of `BLOCKED` with every required check green (run). The rule is accepted on a user-owned repository. The run did not settle whether the rule counts alerts already on `main`, since `main` had none open. The register's entry of the same date has the detail.

### GATE G-6: the release

- [x] `npm run release -- <version>` on his word, from a green `main`. The notes carry the release-note lines of PRs 4, 5, 6, 7 and 9, in neutral words for 6, 7 and 9.

Done 2026-12-02 UTC: `v9.4.0` from `da90f47d`, Release run 46792392634, Docker run 46793645251. The register's entry of the same date has the detail.

## Not in this plan

Each is a register row from Task 3.3, for the owner's later review: `request-log-bodies/` in the export; the web export's server-side file and the stale guard in Settings; a fork change that drains trace writes without a clock; design C of the login binding; the free-tier provider name case the research found and left; the `workflow_call` redesign.

## Self-review

Run on 2026-12-01 against DECISIONS.md, RULINGS.md and the notes under `round4/`, after the audit's corrections were applied.

- **Coverage.** Each of the nine rows of the landing order has a section. The four overrules are in PRs 1, 4 and 6 and in Task 3.3. The housekeeping list is Task 3.3. The two things after the PRs are GATEs G-5 and G-6. Every correction of audits A, B and C is applied, apart from the ones the report to the lead lists with a reason. Every "not verified" of a note or an auditor is in its PR's "Not verified" paragraph or is a named check in a task.
- **Steps.** Every task has its own heading, a Files block, an Interfaces block and checkbox steps with a command and an expected result. Three tasks are not test-first and say why: Task 6.8 (no test can see the bias), Task 8.3 (a deletion, guarded by a kept test) and PR 3 (docs).
- **Names.** `gatewayStopGraceMs` and `gatewayStopKillMs` are used in Tasks 4.1 and 4.2 only. `writeAppDataExport(file, exportedAt, app)` and `snapshotSqliteDatabase(source, target)` are the same in Tasks 5.1 and 5.2. `loginId` on the provider and `login: { id, kind }` on the plugin are the same in Tasks 9.1 to 9.8, and `LocalAgentProviderImportResult.loginId` first appears in Task 9.2. `describeDetailError(record, readNested = true)` is the same in Tasks 7.2 and 8.2. Names the companion holds for PRs 6 and 7 are used nowhere here.
- **Review Focus.** Line 1 is pinned in Tasks 4.1 and 4.2, line 2 in Task 5.2, line 3 in Task 6.9, line 4 in Tasks 9.3 and 9.6, line 5 in Task 9.1. Each named task holds the test.
- **Proportion.** The prototypes and the auditors' builds total about 6,000 patch lines. The public tasks give signatures, names and assertions. A full test body appears only where its assertions are the decision.
- **Gaps left open on purpose.** The two callers added to Task 6.9 after the audit, the three added rows of Task 7.2 as vitest rows, the split between Tasks 9.1 and 9.2, and Tasks 9.2, 9.4, 9.5 and 9.7 beyond the prototype have not been built. Each says so, and each first failing run is the check of its text.
