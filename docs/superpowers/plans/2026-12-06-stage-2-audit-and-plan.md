# Stage 2: the audit of 2026-12-06 and the plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Say what is really left of Stage 2 before the release that carries Apps gateway phases 3 to 7, give the owner the researched facts for each open decision, build the few fixes that should ship in that release, and order the fourteen batches for after the VM pass.

**Architecture:** Eleven read-only audits on Opus (the owner's pick for this round) checked every row of B1 to B14 and FK, and every `unknown` or `partly` row outside them, at `main` `e35f2349`. Their results were folded into the register's audit inputs and the register was rebuilt. Part A is the decision sheet. Part B is one pre-release PR. Part C is the batch index. B1's full plan is private, because it names unfixed faults.

**Tech Stack:** TypeScript, Node 24, `node:test`, npm workspaces, Docker Compose.

**Spec:** [`2026-12-01-remaining-work-program.md`](2026-12-01-remaining-work-program.md) and its register [`2026-12-01-remaining-work-register.md`](2026-12-01-remaining-work-register.md).

## What the audit found

| Slice | Rows | Open | Partly | Unknown | Moot | Fixed |
|---|---|---|---|---|---|---|
| B1 and FK | 11 | 11 | 0 | 0 | 0 | 0 |
| B2, B3 price | 16 | 13 | 3 | 0 | 0 | 0 |
| B4, B5 restore | 24 | 23 | 0 | 0 | 1 | 0 |
| B6, B11 Codex, UI, data export | 17 | 17 | 0 | 0 | 0 | 0 |
| B7 Apps gateway admin | 44 | 31 | 11 | 0 | 1 | 0 |
| B8, B9 gateway process, routing | 24 | 21 | 3 | 0 | 0 | 0 |
| B10 logs and label | 15 | 12 | 3 | 0 | 0 | 0 |
| B12 test hangs | 18 | 18 | 0 | 0 | 0 | 0 |
| B13, B14 coverage, CI | 32 | 30 | 2 | 0 | 0 | 0 |
| Unknown and partly outside the batches | 20 | 1 | 5 | 13 | 1 | 0 |

- No row is fixed. Phases 3 to 7 touched only Apps gateway files, so the code behind almost every other row is unchanged since the audit of 2026-12-01.
- Closed as moot: F-GATEWAY-94 (PR 270 clears the old key), F-RESTORE-22 (the app never builds the config it needs). F-RESTORE-48 is ZCode and goes with the removal.
- Inside B1's three rows, 5 of 46 private items are fixed and 3 moot. The rows stay open. The private companion holds the list.
- Two new rows: F-GATEWAY-123 (the gateway's undici copy, below) and F-TEST-129 (three pull request runs that failed in ways no row named).
- Every verdict is a read unless it says `run`. The audit files are in git-ignored `private/research/2026-12-06-stage2-audit/`.

## Part A: the owner's decisions

**Decided by the owner on 2026-12-06 UTC: every recommendation below is accepted as written** ("update the plan with your recommendations as the decisions"), and Part B is accepted, F-GATEWAY-118 included ("yes to all"). Before that day none of these had a recorded decision; that was checked against his messages in every past session of this repository and against the project memory. The register's Left cell of each row now reads "Decided 2026-12-06 UTC".

| Row | Question | Decision | Why |
|---|---|---|---|
| F-GATEWAY-118 | Should a remote supervisor's report name its gateway? | Yes, an optional `gatewayId`, refused before the poll writes anything. Build before the release (Task 4) | No supervisor is deployed, so the wire changes for free now. It also ends the case where a wrong token in live use keeps a gateway running that follows nothing |
| F-PRICE-15 | Should a usage row for model `unknown` wait instead of reading `unpriced`? | Close as built | Nothing ever names the model later, so waiting would read "Not priced yet" until the 90-day prune (read, `usage/store.ts`) |
| F-RESTORE-28 | Should a failed `.claude.json` cache restore read not-ok? | Accept as a limit | The path never writes the home `.claude.json` (PR 146's guard). A not-ok would block the profile key's revoke, and what is left holds no key |
| F-CODEX-9 | Should a refused first apply skip the takeover record and key? | Close after one pin test | A restore over a file with no original, marker or record changes nothing (read). The 2026-11-28 run predates PR 219, so one test pins it |
| F-CODEX-18 | A hand-set `model` equal to LLM Router's | Close | No rule can tell the two apart |
| F-CODEX-19 | LLM Router's `model` line stays after its comment is deleted | Fix, S | Count the line as LLM Router's when it equals the model it wrote |
| F-CODEX-21 | A deleted profile file with an original comes back | Close | It follows the guide's rule at `profiles.md:228` |
| F-UI-19 | The web export writes its file on the server host | A browser download from an authenticated export endpoint, M. Decide before F-DOCS-10 | It is the only option that puts the file on the person's machine in Docker and remote installs |
| F-GATEWAY-99 | A web admin session nobody holds | Drop a never-used session after 5 minutes, S | One rule closes all three paths the row names |
| F-GATEWAY-10 | The marker removal has no owner check | Add the check with the dead field's removal, S | The rare case ends in a clear start error, so a limit is also safe |
| F-GATEWAY-20 | HTTP/2 residue on Node 26's bundled undici | A stated limit, and one line on the Electron 46 checklist | The preload pins every child's fetch. undici issue 6143 is open, PR 6147 closed unmerged on 2026-12-03, PR 6335 opened 2026-12-05. Node 26.14.0 still bundles undici 8.12.4 (run) |
| F-GATEWAY-34 | A virtual model on the Claude login provider answers 400 | Drop it at compile with a `claude-login-target` diagnostic, built with F-GATEWAY-35 and 39 | The rule already in force for routing rules and fallback chains |
| F-GATEWAY-37 | Wording of the older routing messages | Add the outcome (", so this rule is off"), with F-GATEWAY-38 | |
| F-GATEWAY-43 | A header-only rule | A note, the rule left on, with F-GATEWAY-44 | The wire runs show the header alone does nothing |
| F-LOGS-12 | More fsyncs out of trace intake? | Drop the second manifest write (about 15% measured on a copy of the chain), the rest a limit | 17 bundles a second on this Mac, far above one person's request rate (run) |
| F-LABEL-7, F-LOGS-29 | Accept as limits? | Yes | F-LOGS-29 needs a rollback-journal file LLM Router never makes (`request-log-store.ts:5085`) |
| F-TEST-63 | Caches in the release jobs | No GitHub cache in the Docker release job, S. Keep `cache: npm` | The job restores the image layers and QEMU's binfmt image from the Actions cache with no check, and the image ships as `latest`. `npm ci` checks every tarball |
| F-TEST-78 | The empty `copilot` environment | Delete it (his repository setting) | No rules, secrets, variables or deployments, and nothing uses it (`gh api`) |

Further points the audit raised, decided the same day:

- **Six restore rows are documented as limits in the user guide** (F-RESTORE-19, 23, 24, 25, 29 and the first half of 20, `profiles.md:221-232`), but no decision of his made them limits. Decided: 23 and 24 are accepted as limits, which cuts B4 to small rows; the rest stay builds.
- **F-TEST-68, a DOM library for UI tests**, blocks F-TEST-22 and the DOM halves of 56 and 57. Decided: add `happy-dom` to `packages/ui` dev dependencies in one PR, with `react-dom/client`'s `act`, then the DOM tests of F-TEST-22, 88 and the DOM halves of 56 and 57. Before that PR, F-TEST-15 can be pinned with one static regex, and F-TEST-88 only as an end-to-end spec.
- **F-TEST-58, F-TEST-81, F-TEST-54**: decided. 58 and 81 are limits, 54 is closed as not reproduced in the last 200 Tests runs. F-TEST-81's premise is wrong: `node --test` exits with code 1 on SIGTERM, not with a signal (run, Node 24).
- **F-GATEWAY-84**: decided, turn on Dependabot alerts for `jrmatherly/llmr-gateway`. That is a repository setting, done by the owner or on his word. Done on his word 2026-12-06 UTC: 33 alerts opened, closed by the fork's next lockfile update.
- **Code scanning alert 53**: he decided to dismiss it as "used in tests" (2026-12-05 per the project memory, confirmed 2026-12-06). Dismissed on his word 2026-12-06 UTC, and the `copilot` environment (F-TEST-78) deleted the same day.

## Part B: before the release

The release waits on these five tasks, built as **one PR with one commit per task**, by the owner's preference of 2026-12-06 UTC for fewer PRs. Everything else waits for the VM pass, as the decision in force says. Each item either shipped wrong in a release already (Tasks 1 and 2), is cheapest before the code it touches is released (Tasks 3 and 4), or makes the release itself cleaner (Task 5).

## Global Constraints

- npm only. Code goes through a branch and a squash-merged PR: one PR for Part B, one commit per task. A merge needs the owner's word.
- Tests are `node:test` with `node:assert/strict`. Run one file: `node build/test.mjs core && node --test .test-dist/core/test/unit/<path>.test.js`. Architecture: `node build/test.mjs architecture && node --test .test-dist/architecture/test/<name>.test.js`.
- Double quotes, semicolons, two-space indent. No comments except a non-obvious why.
- The supervisor protocol stays `protocol: 1`. An added report field is optional, and today's server ignores fields it does not know (`parseReport`, `supervisors.ts:183-204`).
- LLM Router writes nothing to the real home in a test. Tests that need a home make a temp one.

## Review Focus

1. **A cost report day of zero, or with an empty `amount`.** Expect `$0.00` for zero. An empty or non-numeric amount stays a malformed answer, as today. Pinned in Task 1.
2. **A supervisor with a fresh state folder (nothing listed).** It must still follow whatever gateway its token names. Pinned in Task 4.
3. **A supervisor of the current build polling a server of an older build.** It must work as today. No test pins it: the older server's `parseReport` drops fields it does not know (`supervisors.ts:183-204`), and the follower already exits on an answered poll that names another gateway (`follower.ts:100-105`).
4. **A lockfile bump that moves more than undici.** The diff of `package-lock.json` holds only undici entries. Checked in Task 2.
5. **`docker compose down` during a publish.** The `llmr` container gets enough time for the gateway child to stop cleanly. Pinned in Task 3.

---

### Task 1: the cost report's amount is cents (F-GATEWAY-104)

**Files:**
- Modify: `packages/core/src/agents/claude-apps-gateway/admin-api.ts:292-296` (`readCostDay`)
- Test: `packages/core/test/unit/agents/claude-apps-gateway-admin-api.test.mjs:94-106` (fixture `costReport`). The four asserts at `:472`, `:486`, `:501`, `:688` already expect `costUsd: 1.25` and stay as they are.

**Interfaces:**
- Produces: `readCostDay(value: unknown): { costUsd: number; day: string }`, unchanged signature, value now in dollars.

Anthropic's Admin API reference says `cost.amount` is a decimal string "in fractional cents (minor units)", with `"41280.000000"` = $412.80. LLM Router reads it as dollars, so each day has read 100 times high since 9.3.0 (PR 227).

- [ ] **Step 1: Change the fixture to the documented unit.** Fixture: `cost: { amount: "125.000000", currency: "USD", list_amount: "125.000000", requests: null }`, which is $1.25. Add a test `"a cost report day of no spend reads $0"` with `amount: "0.000000"`, expecting `costUsd: 0`.
- [ ] **Step 2: Run it.** `node build/test.mjs core && node --test .test-dist/core/test/unit/agents/claude-apps-gateway-admin-api.test.js`. Expect FAIL: `125` where `1.25` is expected.
- [ ] **Step 3: Divide by 100 in `readCostDay`.** Keep the malformed check on a non-finite value.
- [ ] **Step 4: Run it.** Expect PASS.
- [ ] **Step 5: Commit.** `fix(apps-gateway): read the cost report's amount as cents`. The PR body says it has been wrong since 9.3.0, and the release note says so too.

### Task 2: undici 6.29.2, 7.30.5 and 8.14.1 (F-GATEWAY-123)

**Files:**
- Modify: `package-lock.json` (npm writes it: 6.29.2 under the gateway package and `node-gyp`, 7.30.5 at the root, 8.14.1 in the workspaces), `packages/core/package.json`, `packages/cli/package.json` (`"undici": "^8.14.1"`)

undici published security releases on 2026-12-04: 6.29.2, 7.30.5 and 8.14.1. The gateway package holds its own 6.x copy (`node_modules/@the-next-ai/ai-gateway/node_modules/undici`, range `^6.28.0`), and `packages/core` and `packages/cli` hold 8.14.0. Which fixes reach LLM Router is in `private/findings/2026-12-06-undici-security-releases.md`. The fork's range already allows 6.29.2, so no fork release is needed.

- [ ] **Step 1: Bump.** `npm install undici@^8.14.1 -w packages/core -w packages/cli`, then `npm update undici`.
- [ ] **Step 2: Check the versions.** Run `python3 -c "import json;[print(k,v['version']) for k,v in json.load(open('package-lock.json'))['packages'].items() if k.endswith('node_modules/undici')]"`. Expect 6.29.2 under `@the-next-ai/ai-gateway` and `node-gyp`, 8.14.1 under `packages/core` and `packages/cli`, and 7.30.5 at the root.
- [ ] **Step 3: Check the scope.** `git diff --stat package-lock.json` changes only undici entries. If anything else moved, `git checkout -- package-lock.json` and stop: the nested 6.x copies cannot be set without an `overrides` entry, and that choice goes back to the lead.
- [ ] **Step 4: Run the suites that send requests.** `npm run test:core` and `npm run test:cli`. Expect PASS.
- [ ] **Step 5: Commit.** `fix(deps): undici 6.29.2, 7.30.5 and 8.14.1`.

### Task 3: stop grace in the Docker image and both Compose files (F-GATEWAY-78)

**Files:**
- Modify: `docker/pm2.config.cjs:17` (the `llmr-server` app), `docker-compose.yml:2` and `docker/claude-apps-gateway/deploy/compose.yaml:4` (each `llmr` service), `docs/src/content/docs/en/guides/docker.md`
- Test: `tests/architecture/claude-apps-gateway-deploy.test.mjs`, `tests/architecture/dockerfile.test.mjs`

**Interfaces:**
- Consumes: `gatewayStopKillMs` from `packages/core/src/gateway/core-runtime/stop-grace.ts:2` (10500).

pm2's default kill timeout is 1.6 s and Docker's stop grace is 10 s, against a gateway child that needs 10.5 s to stop. The CLI already waits `gatewayStopKillMs + 5000` for the same stop (`packages/cli/src/cli.ts:74`). The root Compose file, which the Docker guide teaches, has the gap, and PR 281 added a second Compose file with it.

- [ ] **Step 1: Write the failing tests.** In `dockerfile.test.mjs`: `"pm2 gives llmr-server longer than the gateway's stop"`. It loads `docker/pm2.config.cjs`, finds the app named `llmr-server` and asserts `kill_timeout >= gatewayStopKillMs + 5000`, with the constant imported from `stop-grace.ts` (it is `gatewayStopGraceMs + 500`, so a regex cannot read it). In `claude-apps-gateway-deploy.test.mjs`: `"each llmr service waits longer than pm2"`. It parses `docker-compose.yml` and `deploy/compose.yaml` with js-yaml, as that file already does, and asserts each `llmr` service's `stop_grace_period` in seconds is greater than `kill_timeout` in seconds.
- [ ] **Step 2: Run them.** Expect FAIL: `kill_timeout` is undefined, and `stop_grace_period` is undefined.
- [ ] **Step 3: Implement.** Set `kill_timeout: 16000` on `llmr-server` and `stop_grace_period: 20s` on both `llmr` services. Add one line to the Docker guide: a plain `docker run` container is stopped with `docker stop -t 20`.
- [ ] **Step 4: Run them.** Expect PASS. Then `npm run test:architecture`.
- [ ] **Step 5: Commit.** `fix(docker): give the gateway child time to stop`.

### Task 4: the supervisor's report names its gateway (F-GATEWAY-118)

**Files:**
- Modify: `packages/core/src/contracts/app.ts:2069` (`AppsGatewaySupervisorReport`), `packages/core/src/agents/claude-apps-gateway/supervisor/supervisors.ts:140,183-204,224-239`, `packages/core/src/agents/claude-apps-gateway/supervisor-api.ts:62-68`, `packages/core/src/agents/claude-apps-gateway/supervisor/follower.ts:56-58,98-105,356-362`, the supervisor section of `docs/src/content/docs/en/guides/claude-apps-gateway.md`
- Test: `packages/core/test/unit/agents/claude-apps-gateway-supervisors.test.mjs`, `claude-apps-gateway-supervisor-api.test.mjs`, `claude-apps-gateway-follower.test.mjs`

**Interfaces:**
- Produces: `AppsGatewaySupervisorReport.gatewayId?: string`. `Refusal` gains `{ gatewayId: string; outcome: "other-gateway" }`. The API answers it with `409 { error: "This token is for another gateway.", gatewayId }`. `FollowerAnswer`'s `refused` variant gains `gatewayId?: string`.

- [ ] **Step 1: Write the failing tests.**
  - `supervisors`, `"a report that names another gateway is refused and writes nothing"`: a supervisor of gateway A polls with `gatewayId: "B"`. Expect `{ gatewayId: "A", outcome: "other-gateway" }`. The supervisor row, the events and the turn are byte-equal before and after.
  - `"a report naming another gateway is refused even while its token is in use"`: the same, with a live instance on the row. Expect `other-gateway`, not `in-use`.
  - `"a report with no gatewayId follows the token's gateway"`: expect `answered`.
  - API: the refusal answers 409 with `gatewayId: "A"`.
  - Follower: `nextFollowerStep({ listed: "B", ... }, { kind: "refused", status: 409, gatewayId: "A", message })` returns `kind: "exit"` with the existing state-folder message.
- [ ] **Step 2: Run them.** Expect FAIL.
- [ ] **Step 3: Implement.**
  - `pollAppsGatewaySupervisor` reads the raw `body.gatewayId` and, when it is a string that differs from `found.gatewayId`, answers `other-gateway` after the gateway lookup and before `runPersistedAppsGatewaySupervision`, so a mismatch takes no write lock. `parseReport` is not changed, since nothing reads a stored `gatewayId`.
  - The follower's `report()` sends `gatewayId: listed` when the state folder lists a gateway, and `request()` copies `payload.gatewayId` into a 409 refusal.
  - `nextFollowerStep` treats a refusal whose `gatewayId` differs from `listed` as the existing exit. The check goes with the existing one at `follower.ts:100`, before the start branch at `:108`, or a refused first poll would still start the stored version.
  - Reword the guide's sentence at `claude-apps-gateway.md:438` ("A token LLM Router refuses is no exit"): a token for another gateway now ends the supervisor with exit 2 before anything is written.
- [ ] **Step 4: Run them.** Then `npm run test:core`. Expect PASS.
- [ ] **Step 5: Commit.** `feat(apps-gateway): a supervisor's report names its gateway`.

### Task 5: no GitHub cache in the Docker release job (F-TEST-63)

**Files:**
- Modify: `.github/workflows/docker-release.yml:79-80` (QEMU), `:93` and `:119-120` (the two builds)
- Test: `tests/architecture/workflow-permissions.test.mjs`

The Docker release job restores image layers (`cache-from: type=gha`, twice) and QEMU's binfmt image (`docker/setup-qemu-action`'s `cache-image` input, default `true` at the pinned commit) from the Actions cache, and writes layers back (`cache-to`). The image it builds ships as `latest`. The npm cache of `release.yml` stays: `npm ci` checks every package against the lockfile.

- [ ] **Step 1: Write the failing test.** `"the Docker release builds from no shared cache"`: reading `docker-release.yml`, assert no line matches `/cache-(from|to):/`, and the QEMU step has `cache-image: false`.
- [ ] **Step 2: Run it.** Expect FAIL on `cache-from`.
- [ ] **Step 3: Implement.** Delete the three cache lines. Add `with:` and `cache-image: false` to the QEMU step.
- [ ] **Step 4: Run it, then `npm run test:architecture`.** Expect PASS.
- [ ] **Step 5: Commit.** `ci(docker): build the release image from no shared cache`. The PR body says the build is slower by an amount not yet measured, against a 90-minute limit.

**Part B as built.** Merged as PR 282 (`b04302ed`) on 2026-12-06 UTC by squash at head `bf9e4e24`, after every check passed, not released. The five tasks went in as planned, with one change of plan: the undici bump ran with `--min-release-age=0` on the owner's word ("Bump it now"), since his npm setting held releases under two days old. The review round (`pr-review-toolkit`: code, tests, silent failures, comments) added: a cost amount that is not a decimal number leaves the cost unavailable; the follower's run test also answers with the new 409; a revoked token naming another gateway stays 401 with no id; every `docker run` the repository gives (script, README, guide) is checked against pm2's `kill_timeout`, and the README's run got the flag; undici keeps a caret range. Core suite 3663 pass, 0 fail, 95 skipped on the final head. Not measured: the Docker release's time with no cache, which the first release run will show.

After Part B: run the release per `AGENTS.md` (`gh workflow run test.yml --ref main` first, since HEAD will be docs-only), then the docs commit with the released tag and digest, then the VM checklist retargeted to the new release, then the pass.

## Part C: the batches after the pass

The order is the program's, by what a user loses. The owner asked on 2026-12-06 UTC for work combined into fewer PRs where it can be, so each batch is one PR where its rows share files or a test file, and at most three where they do not. That takes Stage 2 from about 55 PRs to 23. A PR holds one commit per group, so a review can still take one group at a time. Sizes are reads, not prototypes. Each batch gets its own full plan from the code of its day, as the program says, except B1, which is drafted now.

| Batch | PRs, in order (groups inside each, as commits) | Rows | Size |
|---|---|---|---|
| B1 | 1: the private plan's PR 1 and PR 3 together; 2: its PR 2 | F-GATEWAY-81, 83 (LLM Router half), 85 | M, M |
| B2 | 1: provider-name strip, tier and cache matrix, tier parsing, late price | F-PRICE-59, 13, 27, 29, 30, 45, 46, 58 | L |
| B3 | 1: sweep refusals, small price faults | F-PRICE-43, 56, 57, 25, 32, 55 (with the unclosed store handle), 60 | M |
| B4, B5 | 1: Claude Code rows, Pi, profile key ids, Codex message; 2: OpenCode JSON, backup names, catches | F-RESTORE-25, 29, 30, 11, 12, 14, 35, 46; 16 to 21, 36, 45, 32, 38, 43, 44 | M, M |
| B6 | 1: strip ownership, profile-file release, F-CODEX-9's pin test, docs | F-CODEX-2, 5, 9, 17, 19, 20, F-DOCS-2, 4 | M |
| B7 | 1: admin reads, admin key and session, web admin sessions, config load and write; 2: supervisor small fixes; 3: page words and state, tests | F-GATEWAY-89, 90, 91, 103, 15, 87, 95, 96, 99, 100, 93, 97, 98, 101, 105, 106, 107; 108, 112, 113, 116, 117, 120, 121, 122; 102, 109, 110, 111, 114, 115, 119, F-UI-21, 22, 23, 24, F-TEST-119 to 123 | M, M, L |
| B8 | 1: multiprocess, stop grace rest, profile apply; 2: launch advice, provider form, Node floor | F-GATEWAY-10, 29, 4 (docs), 77, 79, 80 (limit), 46; 13, 27, 25, 26 | M, M |
| B9 | 1: routing diagnostics | F-GATEWAY-34 to 44 | M |
| B10 | 1: retention sends, trace intake, open row; 2: forwarded identity, client label, refusal text | F-LOGS-4, 19, 10, 12, 18, 21, 20, 26; F-LABEL-3, 9, F-LOGS-7, F-LABEL-6, F-LOGS-22 | M, M |
| B11 | 1: data export; 2: UI and Windows files | F-UI-19, F-DOCS-10, 11; F-UI-7, 16, F-WIN-1, 2 | M, S |
| B12 | 1: every group | F-TEST-8, 69, 116, 118, 124, 74, 75, 76, 80, 55, 59, 89, 104, 114, 97, 127 | M |
| B13 | 1: `happy-dom` and the DOM tests; 2: mutation and single gaps | F-TEST-68, 15, 22, 88; 48, 57, 71, 106, 108, 12, 20, 32, 47, 67, 73, 90 to 92, 115 | M, M |
| B14 | 1: every group | F-TEST-24, 26, 52, 31, 60, 78, 79, 110, 10, 56, 70, 117 | M |
| FK | one fork release `llmr.7` and one LLM Router pin bump | F-LOGS-24, 25, 30, F-GATEWAY-30, 33, 74, 83 (fork half), 84, F-TEST-111 | M |

- Left out of the table: the rows Part A closed or made limits (F-PRICE-15, F-RESTORE-23, 24, 28, F-CODEX-18, 21, F-GATEWAY-20, F-LABEL-7, F-LOGS-29, F-TEST-54, 58, 81), the rows Part B builds (F-GATEWAY-78, 104, 118, 123, F-TEST-63), F-TEST-129, which is a watch, and the repository acts (F-TEST-78, F-GATEWAY-84's setting, alert 53). The B9 PR builds F-GATEWAY-34 to 44 as decided for 34, 37 and 43.
- **Settle on this Mac before the pass**, which shrinks it: F-UI-2, 3, 4, 5 (layout), 10 and the first half of F-CODEX-8 in a browser on `llmr serve` in a temp home; F-LOGS-13 and F-GATEWAY-45 headless against a loopback stub; F-LOGS-11 (VoiceOver), F-GATEWAY-18 and F-GATEWAY-28 with a window. F-LOGS-13 and F-TEST-109's fallback half may be one small PR (`usage-backfill`) once that run confirms the cause.
- **Stay for the VM:** F-GATEWAY-19's sign-in items, F-TEST-109's packaged half, F-TEST-18 (OFF-12).

B1's full plan is private and drafted separately: `private/plans/2026-12-06-b1-login-redirect-leftovers.md`.

## Self-review

- Every row of B1 to B14, FK and every `unknown` or `partly` row outside them has a verdict in the rebuilt register. The 19 rows that wait on the owner read "Decide (owner)".
- Part B's tasks name every file, the test and its values. Task 4's names (`other-gateway`, `gatewayId`) are the same in its Interfaces and its steps.
- Not verified: no test or app was run for any verdict except where a line says `run`. Task 2's exact `npm` commands were not dry-run to completion. A dry run printed a plan that looked far larger than the change, which is why Step 3 checks the scope.
- The program requires a new plan's text to be audited on another model. The owner chose Opus for this round, so the audit ran on Opus with a fresh context, on 2026-12-06 UTC. It found 19 faults, all fixed in this text: a Compose file Task 3 missed, three batches whose PR names did not match their rows, F-TEST-68 built before its decision, fault wording in B1 and Task 2, a constant a regex could not read, Task 4's check placed after parsing, and line and file names. That exception is recorded here.
