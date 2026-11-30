# The Intel Mac job's three first-attempt faults (F-TEST-46, F-TEST-49, F-TEST-64)

> **Status, 2026-11-30 UTC (the evening of 2026-11-29 EST): built, reviewed and merged.** PR 220, "test(runner): stop a suite that runs past 15 minutes, and fix two Intel Mac test faults", merged as `68a7b50d` by squash at head `5b5c43f9`, at 01:07 UTC (run, `gh pr view 220`). Four commits: `96c4693c` (Task 1), `90826a56` (Task 2), `642f322e` (Task 3) and the review's fix `5b5c43f9`, which corrects one comment in `build/run-tests.mjs`: it said the jobs stop at 30 minutes, and only the Windows and Intel Mac job does. The merge changed the six files this plan lists, 123 lines added and 31 removed (run, `git show --stat 68a7b50d`). All six jobs of Tests run `46332056164` were green on that head on the first attempt (run, `gh run view`). It was the first run of the new runner flags on Windows and on the Intel Mac, and each suite's `ℹ tests` line is the same in the three unit jobs: cli 21, core 2730, electron 47, ui 360 (read, the three job logs; the Node 26 job's core line is 2730 too, and the Ubuntu job's architecture line is 227). Core is 2730 where this plan has 2725: the run began after PR 218 merged, which adds five core tests (inferred from the two counts and the two times, not traced). Four reviewers read the PR and found the one false comment (the lead's word for the count and the finding; the PR holds no review record). What the review found and did not build is F-TEST-80 to F-TEST-82 in [`2026-11-27-open-findings.md`](../2026-11-27-open-findings.md), each proposed by an agent and not reviewed by the owner. One row of the Mutants table is corrected below, L1. The boxes below were not ticked. The two Status paragraphs under this one are the record of the writing and the audit.
>
> **Status, 2026-11-29, evening.** Written after a second research round, for the owner's decision. Not built in the repository, nothing committed. The prototype is one patch on a scratch copy of `ad31677a`, `private/research/2026-11-29-intel-mac/plan/intel-mac-prototype.patch` (git-ignored, on the owner's Mac), with one patch per task beside it and every log named below under `plan/logs/`. Every code block in this plan was checked against that patch by script (`plan/check-plan-blocks.py`, run), and the check passed two blocks that stopped mid-statement (the new test and the reporter), since a cut block is still a substring of the patch.
>
> **Audited, 2026-11-29, late evening,** by a second model that built all three tasks from this text alone on a scratch copy of `4b390c3a` (Apple-silicon Mac, Node 24.22.3, empty home), then compared its tree with the prototype patch. The two cut blocks had to be guessed: the first guess of the reporter (`test:start`) failed, since Node replays a file's `test:start` only when the test ends; the second (`test:dequeue`) matched the patch. Both blocks are now given in full from the patch. With them, the built tree differs from the patch only in the planted file names and the test's comment (run, `diff`). Run in the audit: every red and green step, typecheck, lint and the five suites (227, 2725/2709/0/16, 360, 47, 21; base 226, 2724/2708/0/16, 360, 47, 21), the core suite three times with and without the change (58.9 s and 59.3 s mean), the F-TEST-46 tests 200 times clean and 50 with the block, their mutants R1, R2, R2a and R3, a random test order over 30 seeds with probes for a leaked mock, the F-TEST-64 test 200 times clean and 20 at each delay, L1 and L2, W1 to W6, eight more runner mutants and a set of planted hangs (under Mutants and Limits). Corrected here: the two blocks, Task 3's stall preload and the delay of its Step 3 block, the wording of the exit rule, the argument against item 4's recommendation, the inference about the hung jobs, and three Limits. The four items under "Needs the owner's word" were not answered by the audit; he answered them afterwards (below). One run differed from the plan's figures: `main` at background priority with no delay failed 1 of 60, where the plan has 0 of 20.

**Goal:** the three known causes of a first-attempt failure of the required job `🧪 Unit (Intel Mac)` each get what the evidence supports. Two are faults of a test and are fixed. The third, a run that never ends, has no known cause, so a suite that runs too long is stopped while the runner still keeps the log, and says which files and tests had not finished.

**Evidence labels.** **Run** with no name is this plan's writer's run of 2026-11-29 on the scratch copy (Apple-silicon Mac, Node 24.22.3, an empty home from `mktemp -d`), with its log under `private/research/2026-11-29-intel-mac/plan/logs/`. **The researcher's run** is the first round's, summarised in `private/research/2026-11-29-intel-mac/runs/summary.txt`. **Read** means read in a file, a job log or a vendor page, not run. **Inferred** is a conclusion nobody has shown.

## What is decided, and what is not

- **Decided** (the owner's answer of 2026-11-29, afternoon, in [`2026-11-27-open-findings.md`](../2026-11-27-open-findings.md)): F-TEST-46, F-TEST-49 and F-TEST-64 get a plan task. This is that plan.
- **Decided** (the same answer, GATE G-4), for `🧪 Unit (Windows)` only: it "becomes a required check now, with a written exit rule: two first-attempt failures in any 50 runs without a register row and a fix task takes it back out of the required list" (the register's record of his answer). This plan reads it as the rule for the Intel Mac job too. That reading is not his, and item 4 below asks him.
- **Decided** (his answer of 2026-11-29, 23:30 UTC, "Accept all four"): the four items of the next section, each as recommended. The Intel Mac job stays a required check, and the tasks below are the fix each row gets.
- **His standing rule** (decision 9 of the delivery index, 2026-11-26): build only what the task says. The nine other wall-clock bounds of F-TEST-69 and the fixed waits are not in this PR.

## Needs the owner's word

**The owner's answer, 2026-11-29, 23:30 UTC: "Accept all four".** Each item's recommendation is his decision: item 1, option B with a limit of 15 minutes per suite and no `--test-timeout`; item 2, option A, the Windows path merges as read; item 3, the device-login bound is not in this PR and stays with F-TEST-69; item 4, option A, the Intel Mac job stays required with Task 1 as F-TEST-49's fix task, and one more 35-minute job with no log after the merge takes the job out of the required list without a new question. So the exit rule is now his for the Intel Mac job too. The tasks below are the build. The options and arguments are kept as the record.

Four items. Each has its measured options, a recommendation and the strongest argument against it.

**Item 1. What stops a suite that runs too long, and after how long?**

| Option | What a hung run prints | Ends which hangs (run, three planted files: a test that never settles, a file that leaves a timer open, a test blocked in `spawnSync`) | Size |
|---|---|---|---|
| **A. SIGTERM only**, the first round's patch (`patches/f49-watchdog.patch`) | macOS and Linux: Node's own "Interrupted while running:" list. That list is every file from the first unfinished one onward in file order, so it named a file that had passed 3.6 s earlier (run, `sigterm-macos.log`, `sigterm-linux.log`). Windows: nothing (read, item 2) | all three, on macOS and Linux | 7 lines in `build/run-tests.mjs` |
| **B. A progress reporter, then the stop.** Prototyped here | "`core tests ran past 900 seconds and are stopped. Not finished:`" and one line per file whose process had not ended and per test that had started and not ended. It named exactly the three planted files and the one unsettled test, and not the two passing files (run, `watchdog-probe.log`). The same lines on every platform, since the runner writes them itself before it stops anything | all three (run, macOS). Linux and Windows not run | 41 lines in `build/run-tests.mjs`, a new 9-line `build/test-progress-reporter.mjs`, 29 lines of test, 1 line in `AGENTS.md` |
| **C. `--test-timeout` per test, no stop** | Node fails the test by name | **None of the three** as a run: with `--test-timeout=2000` each run was still going after 8 s (run, `test-timeout-probe.log`; the researcher's run found the same at 12 s). A test blocked in `spawnSync` cannot be timed out at all, since the timer cannot fire | 1 flag |
| **D. `--test-timeout` with `--test-force-exit`** | the unsettled test by name; a file that leaves a handle open now passes in silence | two of three. The `spawnSync` case still ran on (run, same log) | 2 flags. It also changes every file's exit, so a leak a test has today stops being visible |

- **Recommendation: B, with a limit of 15 minutes per suite, and no `--test-timeout`.**
- **The limit, from the CI record.** A suite is one of cli, core, electron, ui, run in that order (read, seven Intel Mac job logs). The core suite on the Intel Mac took 160, 172, 185, 203, 207, 235, 245, 286, 354 and 621 s in the ten logs kept (read; `logs/` and `plan/logs/ci-job-*.log`; the first draft counted seven and left out the three older failed jobs, found when the register rows were checked), and 376 s on Windows and 108 s on Ubuntu in one log each. 621 s, 10.4 minutes, is run `46220455634`, the F-TEST-64 failure. The other three suites together stay under a minute. Over the 75 Tests runs since `2026-11-28T21:36Z` the whole Intel Mac job took 3.8 to 15.1 minutes when it was not cancelled, median 5.5, and Windows at most 7.8 (computed for this plan from `private/research/2026-11-29-g4-windows/runs-attempt1.json`). So 15 minutes is 1.45 times the slowest core suite on record and 4.1 times the median of those ten (221 s). A core suite stopped at 15 minutes ends its job near minute 20, inside the workflow's 30 (`.github/workflows/test.yml` line 51): npm goes on to the electron and ui suites after a failed one (read, job `141213718245`). **12 minutes** leaves 1.16 times the slowest and would be the next false stop. **20 minutes** leaves 1.9 times and ends a hung job near minute 25, which still fits, but a second slow suite in the same job would not.
- **Why no `--test-timeout`.** It ends none of the three planted hangs (C), and the slowest single test on record took 206 s (`the SQL totals and the per-request rows give every stored source, cost and token shape the same basis`, Windows job `141453584653`; the same test took 14.5 s on the Intel Mac in the same run, read). A per-test limit that clears 206 s with a margin adds nothing the suite limit does not, and a tighter one fails that test on a slow day.
- **The strongest argument against B.** The evidence on the three hung jobs (under "What the runs show") says the stop may never fire for this fault: each job ran 5 minutes past its limit and kept no log, which a hung test alone does not explain. If the runner itself stalls, a timer inside the job stalls with it. Then B is 80 lines carried for a different fault than the one we have. What it does buy either way: the answer to that question, the first time the job hangs after the merge.

**Item 2. The stop on Windows is written from the documentation and has not been run.**

- **Read:** "On Windows, where POSIX signals do not exist, signals are handled as follows. `'SIGKILL'`, `'SIGTERM'`, `'SIGINT'` and `'SIGQUIT'` terminate the process forcefully and abruptly (similar to `'SIGKILL'`)" (Node 24, `subprocess.kill`, <https://nodejs.org/docs/latest-v24.x/api/child_process.html#subprocesskillsignal>, read 2026-11-29). And "Sending `SIGINT`, `SIGTERM`, and `SIGKILL` will cause the unconditional termination of the target process, and afterwards, subprocess will report that the process was terminated by signal" (<https://nodejs.org/docs/latest-v24.x/api/process.html#signal-events>). So on Windows the test runner cannot print its list, and a kill ends the runner process only: the page says of a parent's kill that "child processes of child processes will not be terminated", written there for Linux, and Windows has no signal to pass on (inferred for Windows).
- **What the prototype does about it.** The runner prints its own list first, from the progress file, so the names do not depend on a signal. Then on Windows it runs `taskkill /pid <pid> /T /F`, which ends the test runner and its test files together, and on every platform it sends a kill 10 s later if the suite is still there. If `taskkill` fails, that later kill is what the documentation above describes.

| Option | What is known before the merge | Cost |
|---|---|---|
| **A. Merge it as read.** | The names are printed before any platform code runs. The Windows branch is 5 lines that run only when a suite passes 15 minutes, which no Windows suite on record has come near (376 s) | none. The first real stop on Windows is its first run |
| **B. One planted run first.** A throwaway branch with a file that never ends and the limit at 5 s, run once by `workflow_dispatch` | the Windows and Intel Mac lines, read from two real job logs | one deliberate failure of each job. `scripts/ci-first-attempts.mjs` counts every Tests run whatever its event unless `--event` is given (read, line 83 to 84), so the run counts against both jobs' first-attempt figures unless it is recorded as planted |
| **C. Pin it where Windows runs it.** Move the test of Task 1 from `tests/architecture/` to `packages/cli/test/` | every run on all three platforms proves the stop | 5 s on every package run. `npm run test:packages` is what the Windows and Intel Mac jobs run, and `tests/architecture/` runs only on Ubuntu (read, `test.yml` line 45 to 46 and 77 to 78). The repository pins its runner in `tests/architecture/`, so this is the one runner test that would live elsewhere. Not prototyped |

- **Recommendation: A.**
- **The strongest argument against.** The first time that branch runs is the time it is needed, and a fault in it then costs the one hang we waited for. C removes that risk for 5 s a run.

**Item 3. Is the device-login bound part of this PR?**

`packages/core/test/unit/agents/claude-apps-gateway-device-login.test.mjs` line 106 asserts that a wait with `timeoutMs: 300` returns in under 900 ms. It is the tightest of F-TEST-69's nine.

| Event loop blocked once, 30 ms into the test, for | Failed (run, 50 each, `device-login-stall*.log`) |
|---|---|
| 0 ms | 0 of 50 |
| 500 ms | 0 of 50 |
| 700 ms | 0 of 50 |
| 1,200 ms | 50 of 50 |
| 1,500 ms | 50 of 50 |

The block that failed F-TEST-46 in CI was about 1.2 s (1,281 ms against a test that takes 105 to 135 ms, read in its row). The same block fails this test every time it lands in the test's first 300 ms.

- **Recommendation: not in this PR.** It has not failed in CI, his rule is to build only what the task says, and F-TEST-69 holds it. Its fix is not a copy of Task 3: the bound tells a 300 ms wait from the fake gateway's 1 s polling interval over a real loopback server, and no version of it without a wall clock was designed or run here.
- **The strongest argument against.** It is the next test this runner fails for the same reason, the measurement is as strong as F-TEST-46's, and one more first-attempt failure counts toward the exit rule whichever test it is.

**Item 4. Under the exit rule, is a hang that is stopped and named, but not explained, enough to keep the job required?**

- **The count.** Since `2026-11-26T03:00Z` the job failed 8 of 244 first attempts (the lead's run of `scripts/ci-first-attempts.mjs` at 20:14 UTC, `first-attempts-since-1126.txt`, read). Three are the hang, one is F-TEST-46, one is F-TEST-64. The other three (runs `45905282451`, `46088543904`, `46160010450`) are a ToolHub test once and `a streamed response arrives event by event (single)` twice (read, the three job logs, fetched for this plan); all three predate PR 198, and whether PR 198 fixed them was not checked here. Since PR 198 merged, `2026-11-28T21:36Z`: 3 of 73, one of each row.
- **After this PR** two of the three causes are gone. The hang is 3 of 244, about one run in 80, and each one holds a merge for 35 minutes and then needs a rerun by hand. Two in any 50 runs is possible at that rate without anything getting worse: about one window in eight (computed, a Poisson rate of 50/81).

| Option | What it means |
|---|---|
| **A. Keep it required. Task 1 is F-TEST-49's fix task until a hang names itself.** | A hang the runner stops and names gets a row for the named test and a fix task, as the rule asks. A job that still runs to 35 minutes with no log after this PR shows the fault is not in the suite's reach; that is then the evidence for B |
| **B. Take it out of the required list now, until a hang is named.** | No merge waits on it. The job still runs and still shows red. It returns to the list by the same bar Windows met |
| **C. Keep it required and count a hang apart from a failure.** | The rule is applied to failures with a test's name. Hangs are counted and reported, and do not remove the job |

- **Recommendation: A**, with the second sentence of its row written into the rule: one more unlogged 35-minute job after the merge moves the job out of the list without a new question.
- **The strongest argument against.** The job had three first-attempt failures in the last 73 runs. Each has a register row, so by the rule's words what decides it is whether each has a fix task: F-TEST-46 and F-TEST-64 get one here, and for F-TEST-49 this PR is a way to see the fault, not a fix. A required check that fails one run in 80 for a reason nobody can name is what the rule was written to remove, and the Intel Mac dmg is still built and tested by the release workflow on the same image whether or not this job is required (`release.yml` line 113 to 118, read in the register).

## What is there today

Read at `ad31677a`, except where marked run.

- `build/run-tests.mjs` starts one `node --test` per suite with every compiled test file (line 52) and waits for it to exit (line 59). It passes no timeout and has no timer. Each test file runs as its own child process of that runner.
- The Intel Mac and Windows jobs run `npm run test:packages` under a 30-minute job limit (`.github/workflows/test.yml` line 51 and 77 to 78). `tests/architecture/` runs only in the Ubuntu job (line 45 to 46).
- `tests/architecture/test-network-guard.test.mjs` pins the runner by copying `build/run-tests.mjs`, `test-home-env.mjs` and `test-network-guard.mjs` to a temp folder with a planted test file and running it (line 176 to 219, two tests, the list of files at line 180 and line 204).
- **F-TEST-46.** `packages/core/test/unit/gateway/upstream-executor.test.mjs` line 77 to 103. The test asks for 9,999 retries under `API_TIMEOUT_MS: 100` with `retry-after: 0.02`, and asserts the status, `fetchCount > 1 && fetchCount < 20` and `Date.now() - startedAt < 1_000` (line 99). The product: one deadline for retry mode (`packages/core/src/gateway/upstream/executor.ts` line 382 to 384), no next attempt once it has passed (line 466), and each wait cut to what is left of it (line 559 after a status, line 625 after a network error). The wait is `delay` (`gateway/internal/clock.ts`), a plain `setTimeout`, and the executor takes no clock or sleep as an argument. Two tests in the suite already mock time with `t.mock.timers` (`unit/proxy/proxy-peer.test.mjs` line 313, `unit/agents/app-info-paths.test.mjs` line 186), and the first of them steps the clock in a loop with `setImmediate` between steps.
- **F-TEST-64.** `packages/core/test/integration/observability/request-log-runtime.test.mjs` line 2240 to 2269. It queues one record (line 2261) and at once closes with a 200 ms limit. Its fixture worker acknowledges the batch only when the shutdown arrives. `waitForCondition` is in the same file (line 2087), and `metrics().inFlightItems` counts the records the writer holds (`request-log-runtime.ts` line 373).
- **The warning the late writer causes is already pinned.** The next test in the file, `RequestLogRuntime says how many records a close left unwritten` (line 2271), asserts the exact line `[request-log] Closed with 1 record not written.` (line 2286; the product's line is `request-log-runtime.ts` line 431). Its worker is ready at once and never answers. No test closes a runtime whose writer is not ready yet.

## What the runs show

**The three hung jobs** (run, `gh api repos/jrmatherly/llm-router/actions/runs/<id>/attempts/1/jobs`, the job's check-run annotations and the run itself, GET only).

| Run | Commit under test | Job | Step `🧪 Run package tests` started | Job ended | Second attempt |
|---|---|---|---|---|---|
| `46021138133` | `fcc89370`, push to `main`, "feat(usage): mark estimated and unknown costs…" | `140580761695` | 65 s after the job | 35 min 0 s after it started | none |
| `46047637337` | `b45e25c5`, push to `main`, docs only | `140670781360` | 39 s | 35 min 0 s | none |
| `46201298889` | `5e5cc911`, PR 200 | `141153862447` | 41 s | 35 min 1 s | none |

- In all three the step has a start time and no end time, the two post steps never ran, and the one annotation is "The job has exceeded the maximum execution time of 30m0s".
- **None was run again**, so there is no passing attempt of the same run to compare with. The nearest passing Intel Mac jobs are the comparison: `140575656788` (ten minutes before the first hang) and `140581212996` (one minute after it started, on the next commit), and `141152508566` and `141154009246` (five minutes before and half a minute after the third). In each the step runs cli for 7 to 8 s, then core for 160 to 207 s, then electron for 1 to 2 s, then ui for 6 to 13 s (read, `plan/logs/ci-job-*.log`). With the builds between the suites the step takes about 200 to 250 s, so core is about four fifths of it, and a hang at a random moment is in core with about that chance. Nothing narrows it further.
- **The second hang ran a docs-only commit**, so the code under test was byte for byte what the run before it passed.
- **Each job ended 35 minutes after it started, not 30.** GitHub's cancellation, as documented: the runner sends the step's process an interrupt, then a terminate signal 7,500 ms later, waits 2,500 ms, and "after the 5 minute cancellation timeout period, the server will forcibly terminate all jobs and steps marked for cancellation that are still running" (<https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-cancellation>, read 2026-11-29; that page describes a cancelled run, and that a timeout takes the same path is inferred). A runner that was working would have ended the step about 10 s after minute 30. These three took the whole 5 minutes and were ended by the server.
- **The logs are not gone by age.** The repository keeps logs 90 days (run, `actions/permissions/artifact-and-log-retention`). The logs of the two passing jobs of 2026-11-27 named above are still served, 480 kB each (run), while all three hung jobs answer `BlobNotFound`. So the runner never handed the log in.
- **Inferred from the last two points, not shown:** in these three jobs the runner's own worker stopped doing its work, for at least the last 5 minutes. A test that hangs inside a healthy runner would have been killed at minute 30 and its log uploaded. What stalled the worker is not known: the machine itself, or the suite starving it. **Another reading fits the same facts** (inferred, not shown): a healthy worker that killed the process tree at about 30:10 and then waited on a process that did not end, one in an uninterruptible kernel wait, or one outside the tree holding the step's output open. Then the timer of Task 1 fires, but its lines reach no stored log either, since the step never ends. The annotation does not tell the readings apart: it is the server's message for the 30-minute limit, and that the runner's listener was still answering is not shown by it.
- **The same runner is slow in bursts.** Its core suite took 160 to 621 s across ten jobs (read). Over the same 75 runs its whole job took 3.8 to 15.1 minutes, where the Windows job took 3.9 to 7.8 and the Ubuntu job 2.1 to 3.0 (computed from `runs-attempt1.json`). F-TEST-46's 1.2 s pause and F-TEST-64's late worker are on this runner and no other. The F-TEST-64 failure is in the slowest core suite on record.

**A search of the test suites for a hang** (a read-only agent's report, 2026-11-29, each line it cites read by it and none run; the two marked were read again for this plan).

1. `packages/core/test/integration/agents/codex-cli-middleware-runtime.test.mjs`: 24 of its 27 `spawnSync` and `execFileSync` calls have no `timeout`. A child that does not exit blocks the test file's whole process, and no per-test limit can fire (run for the mechanism, the planted `spawnSync` file above; not run for this file).
2. `packages/core/test/unit/observability/raw-trace-sync.test.mjs` line 1075: `while (!admission)` has no deadline and loops while the synchronizer answers `initializing` (read again here). **Tried:** the event loop blocked once for 1.5 s and for 5 s as the synchronizer starts, 20 runs each under `--test-timeout=60000`. 0 of 20 hung or failed at either (run, `hang-attempt-raw-trace-*.log`).
3. The gateway health probes of three wire tests call `fetch` with no abort signal (`october-issues-wire.test.mjs` line 855, `recent-issues-wire.test.mjs` line 207, `credential-and-model-routing.test.mjs` line 125), so a child that accepts and never answers holds each probe for undici's own header timeout.
4. `packages/core/test/unit/proxy/proxy-peer.test.mjs` line 119 and 206, and `integration/mcp/toolhub-mcp-runtime.test.mjs` line 760: `await once(…)` on a socket or stream event with no timeout.

- Found clean by the same read: every polling helper has a deadline, port claims never wait on a lock, the timers and workers the product starts are unreferenced, and the wire tests kill their gateway child with a second, harder kill after 2 s.
- **No candidate was made to hang here.** One was tried (2). The agent did not read `route-script-runtime.test.mjs`, most of `core-restart.test.mjs`, `gateway-status.test.mjs` and `web-management-server.test.mjs`, or the architecture suite.

**F-TEST-46** (run, 50 or 200 runs of the one test, `f46-*.log` and `plan/logs/summary.txt`).

| Test | No block | Event loop blocked once for 1.5 s inside the test |
|---|---|---|
| As on `main` | 0 of 50 failed | 50 of 50 failed |
| Task 3's two tests | 0 of 200 failed, twice | 0 of 50 failed, each test 1.5 s long, so the block landed inside both |

**F-TEST-64** (run, `f64-*.log`). The fixture worker's `ready` is posted late by the number of milliseconds in the column.

| Test | 0 | 300 | 2,500 | Background priority (`taskpolicy -b`), 0 / 300 / 2,500 |
|---|---|---|---|---|
| As on `main` | 0 of 20 | 20 of 20 | 20 of 20 | 0 of 20 at 0 |
| With Task 2's line | 0 of 20, and 0 of 200 with no change to the fixture | 0 of 20 | 0 of 20 | 0 of 20 / 0 of 20 / 0 of 20 |

No CPU load was added in any run here. The first round's 6 of 10 at background priority was under 24 busy cores (the researcher's run); without them `main` passed 20 of 20 at that priority here, and 59 of 60 in the audit's run, so the race is rare there and not absent.

**The stop** (run, macOS; `watchdog-probe.log`). A copy of the runner with five planted files and a 3 s limit ended in 3.04 s with exit 1 and printed the three stuck files and the unsettled test. A child that `spawnSync` had started outlived the stop: the runner ends its own test files, not what they started. **The audit's runs** (macOS, 3 s limit, exit 1 in 3.0 to 3.1 s in each): two hung files are both named with their tests; a file spinning in a worker thread is named and no process is left; a file blocked in `spawnSync` is named without its test, since a blocked process cannot send its events; a file that prints 20 MB and then hangs is named; a file with a `SIGTERM` listener is named and **outlives the stop**, since `node --test` exits on the signal and leaves it running, and the 10 s kill is aimed at `node --test`, which has already exited. A suite that ends 0.3 s inside its limit passes with no stop line. Ctrl-C from a terminal ends everything at once, as on `main`, and leaves the suite's temp home behind, as on `main`. A green run prints nothing it did not print before, and the core suite took 59.3 s against 58.9 s on `main` (three runs each).

## Decisions made here, with their evidence

1. **F-TEST-46: no wall clock at all.** `t.mock.timers` with `Date` and `setTimeout` mocked, the way `proxy-peer.test.mjs` already does it. The executor reads the mocked `Date.now` and waits on the mocked `setTimeout`, so the test steps time 1 ms at a time and asserts the exact number of fetches and the exact elapsed time. `retry-after: 0.03` makes the fifth wait the one that is cut: fetches at 0, 30, 60 and 90 ms, then 10 ms instead of 30, and the answer at exactly 100. An injected clock was not added to the executor: nothing in it takes one today, and the mock needs no product change.
2. **A second test for the wait after a network error.** The cut exists twice (line 559 and line 625), and the first test reaches only the first. The file already pairs a status case with a network-error case through one helper (`assertRetryBackoffStopsAfterAbort`, line 21), and this follows it. Without the second test the mutant "cut removed at line 625" survives: with it removed the first test still passes (run, R3 under Mutants).
3. **The loop stops at 20 fetches.** With the deadline check removed the product never answers, so the helper gives up there and the assertion fails at once instead of the test never ending.
4. **F-TEST-64: wait for the state, not for time.** The one line waits until the writer holds the batch. Its 10 s limit is a deadline that fails the test with a message, and it is 4 times the longest delay tried. A longer close limit only moves the race (the researcher's run: 20 of 20 failed at 2,500 ms with a 2 s limit).
5. **The stop names what was running from a file the runner writes itself.** A second `--test-reporter` whose output goes to a file in the suite's temp home. Node passes it a file's and a test's start and end as they happen, also for files queued behind a stuck one (run: the events of a later file arrived while an earlier one hung). The first reporter is `spec` to stdout, stated because naming any reporter turns the default off.
6. **Seconds in the message**, so the test's 5 s limit and the real 900 s read the same way.
7. **The test's planted file ends by itself after a minute.** A runner with no limit then fails the test with `0 !== 1` after 60 s and leaves no process behind (run, mutant W2).

## PR: The Intel Mac job's two test faults are fixed and a hung suite names itself

- [ ] **Depends on:** nothing open. Branch `test/intel-mac-faults` from `main`. Line numbers in the tasks are the file's at `ad31677a`, before any task's edit.
- [ ] **Files (6):** `build/run-tests.mjs`, `build/test-progress-reporter.mjs` (new), `tests/architecture/test-network-guard.test.mjs`, `AGENTS.md`, `packages/core/test/integration/observability/request-log-runtime.test.mjs`, `packages/core/test/unit/gateway/upstream-executor.test.mjs`. 123 lines added and 31 removed (run, `git diff --numstat` on the prototype). No file under `packages/*/src`.
- [ ] **Three commits, one per task, in this order.** Task 1 first, so the two test fixes run under the limit from their first CI run.
- [ ] **Result you see:**
  - A suite that is still running after 15 minutes is stopped. The job's log then has the line `core tests ran past 900 seconds and are stopped. Not finished:` and under it one line per test file whose process had not ended and one per test that had started and not ended, and the job fails near minute 20 with its log kept.
  - The two tests that failed on the Intel Mac no longer depend on how fast the runner is.
  - Nothing changes in the app.
- [ ] **Unit:** all counts are run, on the prototype, under an empty home, with `LLMR_TEST_GATEWAY_ENTRY=<checkout>/node_modules/@the-next-ai/ai-gateway/bin/next-ai-gateway.js` (`suite-*.log`).
  - `npm run test:architecture`: 227 tests, 227 pass, where `main` has 226.
  - `npm run test:core`: 2725 tests, 2709 pass, 0 fail, 16 skipped, where `main` has 2724, 2708, 0 and 16 (the base figures are PR 217's, from the register, not run again here).
  - `npm run test:ui`: 360 of 360. `npm run test:electron`: 47 of 47; it opens no window, since the runner starts the Electron binary as Node. `npm run test:cli`: 21 of 21. None gains a test; they prove the runner's new flags under both runtimes.
  - `npm run typecheck` and `rtk bypass npm run lint` pass.
- [ ] **CI:** the PR's own Tests run is the first run of the new runner flags on Windows and on the Intel Mac. Pass: all six jobs green, and each suite's `ℹ tests` line in the two platform jobs as in the Ubuntu job.
- [ ] **Live:** nothing to look at in a window.

#### Task 1: A suite that runs past its limit is stopped and says what had not finished (F-TEST-49)

**Files:**
- Create: `build/test-progress-reporter.mjs`
- Modify: `build/run-tests.mjs`, `tests/architecture/test-network-guard.test.mjs`, `AGENTS.md`

- [ ] **Step 1: The failing test.** In `tests/architecture/test-network-guard.test.mjs`, add the list of runner files above `runGuarded` (line 14):

```js
const runnerFiles = ["run-tests.mjs", "test-home-env.mjs", "test-network-guard.mjs", "test-progress-reporter.mjs"];
```

  In the two tests that copy the runner (line 180 and line 204), replace `for (const name of ["run-tests.mjs", "test-home-env.mjs", "test-network-guard.mjs"]) {` with:

```js
    for (const name of runnerFiles) {
```

  And add this test above `function runDirect` (line 221):

```js
test("a suite that runs past its limit is stopped, and the runner names what had not finished", () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-runner-limit-"));
  try {
    mkdirSync(path.join(root, "build"));
    for (const name of runnerFiles) {
      copyFileSync(path.join(projectRoot, "build", name), path.join(root, "build", name));
    }
    mkdirSync(path.join(root, ".test-dist", "cli", "test"), { recursive: true });
    // It ends by itself after a minute, so a runner with no limit fails this test and leaves nothing running.
    writeFileSync(path.join(root, ".test-dist", "cli", "test", "stuck.test.js"), 'require("node:test")("waits a minute", () => new Promise((resolve) => setTimeout(resolve, 60_000)));\n');
    writeFileSync(path.join(root, ".test-dist", "cli", "test", "passes.test.js"), 'require("node:test")("passes", () => {});\n');
    const env = { ...process.env, LLMR_TEST_SUITE_LIMIT_MS: "5000" };
    for (const name of ["LLMR_TEST_HOME", "LLMR_TEST_NETWORK_LOG", "LLMR_TEST_FILE", "NODE_OPTIONS", "NODE_TEST_CONTEXT"]) {
      delete env[name];
    }
    const result = spawnSync(process.execPath, [path.join(root, "build", "run-tests.mjs"), "cli"], { cwd: root, encoding: "utf8", env, timeout: 120_000 });
    assert.equal(result.status, 1, result.stderr);
    const stuck = path.join(".test-dist", "cli", "test", "stuck.test.js");
    assert.ok(result.stdout.includes(`cli tests ran past 5 seconds and are stopped. Not finished:\n${stuck}\n${stuck}: waits a minute\n`), result.stdout);
    assert.ok(!result.stdout.includes("passes.test.js\n"), result.stdout);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});
```

- [ ] **Step 2: Red.** `node build/test.mjs architecture && node --test --test-name-pattern="runs past its limit" .test-dist/architecture/test/test-network-guard.test.js`. Expected: 1 test, 0 pass, 1 fail, with `ENOENT` for `build/test-progress-reporter.mjs`, since the file does not exist yet. With an empty file of that name in place the failure is the real one: `0 !== 1` after 60 s, because the runner has no limit (run as mutant W2, 60.2 s).

- [ ] **Step 3: The reporter**, as the new file `build/test-progress-reporter.mjs`:

```js
// A second reporter for build/run-tests.mjs: one line when a file or a test starts and one when it ends,
// so a run that is stopped for running too long can say what had not finished.
export default async function* progress(source) {
  for await (const { data, type } of source) {
    if (type === "test:dequeue" || type === "test:complete") {
      yield `${type === "test:dequeue" ? "start" : "end"}\t${data.file}\t${data.name}\n`;
    }
  }
}
```

  `test:dequeue` and not `test:start`: in the runner's process a test file's `test:start` arrives only after that test has ended, so a reporter on `test:start` lists a test that passed and not the stuck one (run in the audit). A file's own `test:dequeue` carries the file's path as its `name`.

- [ ] **Step 4: The runner.** In `build/run-tests.mjs`, the first two imports and the `node:url` import become:

```js
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
```

```js
import { fileURLToPath, pathToFileURL } from "node:url";
```

  Under the `testProjects` table (after line 17):

```js
// The slowest whole suite in CI took 10.4 minutes and the jobs stop at 30, where a hung run leaves no log.
const suiteLimitMs = Number(process.env.LLMR_TEST_SUITE_LIMIT_MS) || 15 * 60_000;
```

  Under `const networkLog = …` (line 41):

```js
  const progressLog = path.join(testHome, "test-progress.log");
```

  The `spawn` call (line 52 to 56) and the line after it become the block below, and `clearTimeout(watchdog);` becomes the first line of the `exit` handler:

```js
      const child = spawn(executable, [
        "--test",
        "--test-reporter=spec",
        "--test-reporter-destination=stdout",
        `--test-reporter=${pathToFileURL(path.join(__dirname, "test-progress-reporter.mjs"))}`,
        `--test-reporter-destination=${progressLog}`,
        ...testFiles
      ], {
        cwd: projectRoot,
        env,
        stdio: "inherit"
      });
      const watchdog = setTimeout(() => {
        console.log([`${project} tests ran past ${suiteLimitMs / 1000} seconds and are stopped. Not finished:`, ...unfinishedTests(progressLog)].join("\n"));
        // On Windows a kill ends only the runner and reports nothing, so its test files are ended with it.
        if (process.platform === "win32") {
          spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"]);
        } else {
          child.kill("SIGTERM");
        }
        setTimeout(() => child.kill("SIGKILL"), 10_000).unref();
      }, suiteLimitMs);

      child.on("error", reject);
      child.on("exit", (code, signal) => {
        clearTimeout(watchdog);
```

  And above `function findCompiledTests`:

```js
function unfinishedTests(progressLog) {
  const running = [];
  for (const line of existsSync(progressLog) ? readFileSync(progressLog, "utf8").split("\n") : []) {
    const [event, file = "", name = ""] = line.split("\t");
    const relative = path.relative(projectRoot, file);
    // A file's own line carries its path as the name.
    const entry = path.basename(name) === path.basename(file) ? relative : `${relative}: ${name}`;
    if (event === "start") {
      running.push(entry);
    } else if (running.includes(entry)) {
      running.splice(running.indexOf(entry), 1);
    }
  }
  return running;
}
```

- [ ] **Step 5: Green.** The command of Step 2: 1 test, 1 pass, in 5.1 s (run). Then `npm run test:architecture`: 227 of 227 (run).

- [ ] **Step 6: The rule's sentence.** In `AGENTS.md`, under "Where the standards are enforced", above the bullet that starts "Path-scoped rules under", add:

```md
- The suite limit in `build/run-tests.mjs`: a suite still running after 15 minutes is stopped, and the run prints the files and tests that had not finished and fails. `build/test-progress-reporter.mjs` records them as the suite runs. `tests/architecture/test-network-guard.test.mjs` pins it with a planted slow file. `LLMR_TEST_SUITE_LIMIT_MS` exists for that test only; never set it in a session. A single-file `node --test` run has no limit.
```

- [ ] **Step 7:** `npm run typecheck`, `rtk bypass npm run lint`, then `npm run test:cli` (21 of 21) and `npm run test:electron` (47 of 47), which start under the new flags on both runtimes. Commit: `test(runner): stop a suite that runs past 15 minutes and name what had not finished`.

#### Task 2: The close test waits until the writer holds the batch (F-TEST-64)

**Files:**
- Modify: `packages/core/test/integration/observability/request-log-runtime.test.mjs`

- [ ] **Step 1: Red, by a planted delay.** The test passes on a fast machine, so the failing state is planted. Build with `node build/test.mjs core`. In `.test-dist/core/test/integration/observability/request-log-runtime.test.js`, inside the fixture of `RequestLogRuntime counts a batch the writer finishes during the close as written`, replace `parentPort.postMessage({ type: 'ready' });` with `setTimeout(() => parentPort.postMessage({ type: 'ready' }), 300);`, and run `node --test --test-name-pattern="counts a batch the writer finishes during the close" .test-dist/core/test/integration/observability/request-log-runtime.test.js`. Expected: fails with `0 !== 1` (run, 20 of 20; `plan/f64-run.sh` does the edit by script).

- [ ] **Step 2: The line.** After `runtime.enqueueRecord(createRecord("written-during-close"));` (line 2261):

```js
    await waitForCondition(() => runtime.metrics().inFlightItems === 1, 10_000);
```

- [ ] **Step 3: Green.** Build again, plant the same delay in the new output, run the same command: passes (run, 20 of 20 at 300 ms and at 2,500 ms). Then the whole file with nothing planted: `node --test .test-dist/core/test/integration/observability/request-log-runtime.test.js`, 65 tests, 65 pass.

- [ ] **Step 4:** Commit: `test(request-log): wait for the writer to hold the batch before the close`.

#### Task 3: The retry budget tests run on a mocked clock (F-TEST-46)

**Files:**
- Modify: `packages/core/test/unit/gateway/upstream-executor.test.mjs`

- [ ] **Step 1: Red, by a planted block.** As in Task 2 the test passes on a fast machine. In the compiled `.test-dist/core/test/unit/gateway/upstream-executor.test.js`, put `globalThis.__stall?.();` on the line before the test's `const startedAt = Date.now();`, and run it with the block preload: `STALL_MS=1500 STALL_AFTER_MS=30 NODE_OPTIONS="--import=<path>/stall.mjs" node --test --test-name-pattern="retries stop at" <that file>`. Expected: fails at the line of the `1_000` bound (run, 50 of 50; the audit's run, 50 of 50, and 0 of 50 with no block). The preload is git-ignored on the owner's Mac (`private/research/2026-11-29-intel-mac/plan/stall.mjs`); outside it, write it to a scratch folder, not the repository:

```js
const realSetTimeout = globalThis.setTimeout;
globalThis.__stall = () => {
  const ms = Number(process.env.STALL_MS || 0);
  if (ms > 0) {
    realSetTimeout(() => {
      const end = performance.now() + ms;
      while (performance.now() < end);
    }, Number(process.env.STALL_AFTER_MS || 1));
  }
};
```

- [ ] **Step 2: The tests.** Replace the whole test `retries stop at the API_TIMEOUT_MS budget even with a huge retryCount` (line 77 to 103) with:

```js
// The clock is mocked, so these are exact: a wall-clock bound here failed on a slow runner with the product unchanged.
async function runRetryBudget(t, fetchImpl) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const fetchMock = t.mock.method(globalThis, "fetch", fetchImpl);
  const startedAt = Date.now();
  let outcome;
  void fetchUpstreamWithFallback({
    body: Buffer.from('{"model":"test-model"}'),
    config: { ...retryConfig, API_TIMEOUT_MS: 100 },
    coreAuthToken: "core-token",
    fallback: { mode: "retry", models: [], retryCount: 9999 },
    headers: {},
    method: "POST",
    path: "/v1/messages",
    routedModel: "test-model",
    upstreamUrl: "http://127.0.0.1:3456/v1/messages"
  }).then(
    (result) => {
      outcome = { status: result.response.status };
    },
    (error) => {
      outcome = { error: error.message };
    }
  );
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  for (await settle(); !outcome && fetchMock.mock.callCount() < 20; await settle()) {
    t.mock.timers.tick(1);
  }
  return { elapsedMs: Date.now() - startedAt, fetchCount: fetchMock.mock.callCount(), outcome };
}

test("retries stop at the API_TIMEOUT_MS budget even with a huge retryCount", async (t) => {
  const run = await runRetryBudget(t, async () => new Response(null, { headers: { "retry-after": "0.03" }, status: 503 }));
  // Fetches at 0, 30, 60 and 90 ms, then the 30 ms wait is cut to the 10 ms left and the fifth answer is final.
  assert.deepEqual(run, { elapsedMs: 100, fetchCount: 5, outcome: { status: 503 } });
});

test("a retry wait after a network error is cut to the API_TIMEOUT_MS budget", async (t) => {
  const run = await runRetryBudget(t, async () => {
    throw new Error("upstream unavailable");
  });
  // The first backoff is 1 s; it is cut to the 100 ms budget and the second failure is final.
  assert.deepEqual(run, { elapsedMs: 100, fetchCount: 2, outcome: { error: "upstream unavailable" } });
});
```

- [ ] **Step 3: Green.** `node build/test.mjs core && node --test .test-dist/core/test/unit/gateway/upstream-executor.test.js`: 13 tests, 13 pass, where `main` has 12 (run). With the block of Step 1 planted on the first line of `runRetryBudget` and `STALL_AFTER_MS=1`: both tests pass, each 1.5 s long (run, 50 of 50; the audit's run the same). With Step 1's `STALL_AFTER_MS=30` the block lands after the test, which ends in about 15 ms of real time on the mocked clock, so the pass proves nothing (the audit's run: 0 of 50 failed, and the last run's tests took 13 and 5 ms).

- [ ] **Step 4:** `npm run typecheck`, `rtk bypass npm run lint`, `npm run test:core` (2725, 2709, 0, 16). Commit: `test(gateway): put the retry budget tests on a mocked clock`.

## Mutants

Each is one edit to the prototype, the named test run, the edit undone (run; `f46-mutant-*.log`, `f64-mutant-*.log`, `watchdog-mutant-*.log`).

| # | Edit | Result |
|---|---|---|
| R1 | `executor.ts` line 466: the deadline check removed from `hasNextAttempt` | **Killed** by both of Task 3's tests: no answer after 20 fetches |
| R2 | line 559 and line 625: the wait no longer cut to the deadline | **Killed** by both. The first test reads 120 ms elapsed where it expects 100 |
| R2a | line 559 alone, the wait after a status | **Killed** by the first test; the second passes |
| R3 | line 625 alone, the wait after a network error | **Killed** by the second test; the first passes. Without the second test this one survives |
| L1 | `request-log-runtime.ts` line 430: a close counts what was pending as written | **Killed**, by Task 2's test and by `says how many records a close left unwritten`. *Corrected after PR 220's review, 2026-11-30 UTC: a reviewer's form of this mutant, `unwritten = 0`, was killed only by `says how many records a close left unwritten`, and Task 2's test passed with it (the reviewer's run, not run again for this note). Their form was not word for word this row's edit, so the row's own run is not shown wrong by it.* |
| L2 | line 430: acknowledgements that arrive during the close are not counted | **Killed** by Task 2's test alone |
| W1 | the `SIGTERM` removed | **Survives**: the kill 10 s later ends the suite, and the test passes in 15.1 s where it takes 5.1 s. The two are one behaviour to the test |
| W2 | the limit made 24 days | **Killed**: `0 !== 1` after 60.2 s |
| W3 | `unfinishedTests` returns nothing | **Killed** |
| W4 | an end line no longer removes its start line | **Killed**: the passing file is listed |
| W5 | the reporter's output sent to another file | **Killed** |
| W6 | a test's name dropped from its line | **Killed** |

**Not covered by any test:** the Windows branch (item 2), and a suite the runner stops while the progress file does not exist yet, which prints the heading with no names. **The audit's runner mutants** (each run against the whole of `test-network-guard.test.mjs`): killed are a file's line written as a test's, the reporter on `test:start`, the limit printed in ms, and the environment's limit ignored (after 60 s). Not cleared on exit, the watchdog keeps the runner alive to the limit, so the file's other two runner tests hang for 15 minutes; that is caught, slowly. **Surviving:** the `spec` reporter dropped, which leaves every suite's stdout with no test lines; the progress file written in the checkout instead of the temp home; the 10 s kill removed; and the Windows branch taken on macOS (`taskkill` is not found and the 10 s kill ends the suite, about 15 s). W1 survives too, as the plan says.

## Not in this PR

- The nine other wall-clock bounds of F-TEST-69, the device-login bound among them (item 3), and the fixed 25 ms wait at `request-log-runtime.test.mjs` line 1037.
- A timeout on the `spawnSync` calls and the other waits the search found. Each is a candidate, none is shown to hang.
- `--test-timeout` and `--test-force-exit` (item 1).
- Any change to `.github/workflows/test.yml`: the job limit stays 30 minutes and the required list is not touched.
- A fix for the hang. Its cause is not known.
- A test for a close that arrives before the writer is ready (the register list below).

## Limits

- **The stop may not fire for the fault we have.** If the runner's worker or the machine stalls, the suite's timer stalls with it, and the job ends at 35 minutes with no log as before. That outcome after the merge is itself the finding (item 4).
- The stop ends the test runner and its test files, except a test file that listens for `SIGTERM`, which outlives it on macOS (the audit's run). Product code does that on import (`gateway/core-runtime/gateway-bootstrap.ts` line 34), and so does `stop-gateway-child.test.mjs`. A process a test started outlives it on macOS and Linux (run), and can go on holding the step.
- A file blocked in `spawnSync` is named, and its test is not (the audit's run).
- On macOS and Linux Node prints its own, longer "Interrupted while running:" list after the runner's list. The runner's is the exact one.
- The limit is per suite, not per job. Two suites stopped in one job pass the job's 30 minutes.
- A healthy suite slower than 15 minutes is stopped as if it hung. The list then shows many files, where a hang shows one or two.
- Task 1's test has two wall-clock margins, since the limit is what it tests: the passing planted file must end inside 5 s (it takes about 50 ms), and the stuck one runs 60 s against a 5 s limit. A block of the Ubuntu runner longer than about 4.9 s fails it.
- Windows: nothing in Task 1 ran there. Linux: only Node's own SIGTERM list was run, in a container (`sigterm-linux.log`).
- Task 3 steps the mocked clock 1 ms per `setImmediate`. It depends on the executor reaching its wait within one turn of the loop after a fetch settles; an executor that awaited something slower between the fetch and the wait would shift the exact figures, and the test would say so.
- Every run here is one Apple-silicon Mac. Nothing ran on an Intel Mac, and no CPU load was added, on the owner's instruction for this round.
- `npm run test:e2e`, `npm run test:system` and the docs build were not run. No Electron window was opened.

## For the register, not built here

Each is a row for the owner's later review, with nothing decided. The row ids were added on 2026-11-29 when the items were recorded in [`2026-11-27-open-findings.md`](../2026-11-27-open-findings.md), each checked again there.

- **The three hung jobs each ran 35 minutes, not 30, and handed in no log, while passing jobs of the same days still have theirs** (run, the table under "What the runs show"). It extends F-TEST-49: the fault looks like the runner's worker stalling, not like one test waiting. Inferred, not shown. **F-TEST-49, extended.**
- **The Intel Mac runner's core suite takes 160 to 621 s for the same tests** (read, seven job logs). Every wall-clock bound in the suite is exposed to that spread there and nowhere else. **F-TEST-72.** The folder holds ten such logs, not seven: the three failed jobs named below add 203, 235 and 354 s, inside the same range.
- **No test closes a request log runtime whose writer is not ready yet.** The warning and its count are pinned for a writer that never answers (line 2271 to 2291), and the late-writer path to the same line was seen only in a job log and in Task 2's red step. **F-TEST-73.**
- **24 of the 27 `spawnSync` and `execFileSync` calls in `codex-cli-middleware-runtime.test.mjs` have no timeout** (the search agent's read, not checked line by line here). A child that does not exit blocks the file where no per-test limit can reach it. **F-TEST-74.** Counted there: 27 calls, three with a timeout.
- **`raw-trace-sync.test.mjs` line 1075 loops with no deadline** (read). Not made to hang in 40 runs. **F-TEST-75.**
- **Three wire tests probe the gateway's `/health` with no abort signal** (the search agent's read). **F-TEST-76.**
- **The three older Intel Mac failures since 2026-11-26 have no row by their run ids:** `45905282451` (`built ToolHub MCP runtime survives a backend that closes its stdin after the handshake`) and `46088543904` and `46160010450` (`a streamed response arrives event by event (single)`, twice) (read, the job logs). Whether PR 198 fixed them was not checked. **No new row: the closed F-TEST-44 and F-TEST-35 are these tests, and now carry the run ids.** PR 198 raised the ToolHub test's startup limit, and PR 195, which merged after both streamed failures, removed the assertion that failed (read, the two diffs).
- **`gh api …/jobs/<id>/logs` refuses a real log** with "the response contains terminal escape sequences" unless `--allow-escape-sequences` is passed (run). An empty file from that command is not a missing log. **F-TEST-77.**
