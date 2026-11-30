# Research on the open items, 2026-11-30

The owner asked on 2026-11-30 for the items left after PR 233 to be researched and checked against the code, so each has a confirmed statement and one recommendation. This note is the evidence. The register ([`../plans/2026-11-27-open-findings.md`](../plans/2026-11-27-open-findings.md)) and the program plan ([`../plans/2026-11-28-post-research-program.md`](../plans/2026-11-28-post-research-program.md)) carry the outcome.

Read at `main` `6d90e59f`. Five research agents ran, one per section below, and none changed a file. Each label says how a statement was reached: **run**, **read** or **inferred**, and "lead" marks what the lead checked after the agent. A recommendation here is a proposal until the owner accepts it.

Nothing about an unfixed security fault is written in this file. Those findings are named by alert number only and their details are in `private/findings/2026-11-30-code-scanning-findings.md`, which git ignores.

## 1. F-GATEWAY-58: which cap counts

Run by the lead on the harness, load-test mode, Claude Code 2.1.332, PostgreSQL 18.7, a fresh volume, device-flow sign-in as the mock user (group `authors`). The same `POST /v1/messages` after each change. Caps are monthly.

| Caps in place | Answer | The gateway's `spend.blocked` source |
|---|---|---|
| everyone $0 | 429 | `organization` |
| everyone $0, user $500 | 200 | |
| everyone $0, group $0, user $500 | 200 | |
| everyone $0, group $0 | 429 | `rbac_group` |
| everyone $500, group $0 | 429 | `rbac_group` |
| everyone $500, group $0, user $0 | 429 | `user` |
| everyone $500, group $500, user $0 | 429 | `user` |
| none | 200 | |

So the most specific cap that applies to a person is the one the gateway uses, in both directions: a user's cap over their group's, and a group's over the cap for everyone. A wider cap of $0 does not stop a person who has a narrower cap above zero, and a narrower $0 stops a person under a wider cap above zero.

Not run: a person in two groups with different caps, and a real upstream.

**Recommendation, which the owner deferred to: yes, say it.** The form's line and the guide's sentence say "A cap of $0.00 blocks every request." An admin who sets $0 for everyone to stop all spend is wrong for anyone with a cap of their own or of their group. One sentence in the guide and a changed line in the form: a cap of $0.00 blocks every request from the people it applies to, and a narrower cap, a group's over everyone's and a user's over their group's, is the one that counts. `packages/ui/src/pages/home/components/apps-gateway-admin.tsx:193` and `docs/src/content/docs/en/guides/claude-apps-gateway.md:61`.

## 2. F-GATEWAY-72: a silent runtime reads as stopped

- **True (read, agent and lead):** `readCoreGatewayHealth` gives up after 500 ms and returns nothing for a timeout, a refusal, a status other than 200 and a bad body alike (`supervisor.ts:998-1023`). `waitForCoreGatewayStop` returns true on the first such probe (`supervisor.ts:904-910`).
- **The row is wrong in one place (read):** the health check before the spawn (`gateway-service.ts:322`) uses the same probe, so it is no guard against a silent runtime. What stops a second runtime is the new child's failed bind.
- **Where it can happen (read):** not in `stopGateway`, which follows `stopGatewayChild`'s exit await. It can happen in `stopPreviousManagedCoreGateway` (`supervisor.ts:838-857`), which stops a runtime another process left. If that runtime answers, takes the SIGTERM and then holds its port without answering, the SIGKILL is skipped and the marker is removed. The new child then fails to bind, the gateway shows an error, and no later start kills the old process, because its marker is gone (inferred).
- **Not verified:** that the real runtime ever holds its port silently after a SIGTERM. No test names `stopPreviousManagedCoreGateway`.

**Recommendation: fix it, small.** In `stopPreviousManagedCoreGateway`, wait on `isProcessAlive(pid)` and not on health, about six lines. Proof: a child that ignores SIGTERM and holds a silent port is killed. The agent's recommendation was to leave it as a stated limit, since the path is not shown to occur. The lead recommends the fix because the failure, when it occurs, leaves a process that nothing cleans up.

## 3. F-DOCS-8: the data export copies live SQLite files

- **True (read):** both exports read each database, then its `-wal`, then its `-shm`, with separate `readFileSync` calls (`management-server.ts:1037-1070`, `packages/electron/src/main/ipc.ts:1032-1068`). The two functions are near copies. The databases are in WAL mode on better-sqlite3 13.2.0.
- **True (run, agent):** in a scratch WAL database with 50 rows, the main file opened by itself answered "no such table". So an export is whole only if three reads that are not atomic happen to agree. `db.backup()` from a second read-only connection gave all 50 rows, and so did `VACUUM INTO`.
- **Stale in the row:** since PR 232 the CLI guide warns against copying live files and gives stop-and-copy as the backup. The product still does what that line warns against.
- **SQLite's own pages (read, fetched):** a plain copy is safe only with no transaction in progress, and the backup API gives a consistent snapshot.
- **Not produced:** a torn export under load.

**Recommendation: `db.backup()` to a temp file per database, in one core helper both exports call.** About 30 lines, and it removes one copy of the function. The export then holds one file per database and no `-wal` or `-shm`. Proof: write rows with no checkpoint, export, open the decoded file by itself, count the rows. `VACUUM INTO` is the same size and blocks the event loop on a large Logs database. A checkpoint first is five lines and still races other writers. A sentence in the export text is two lines and fixes nothing.

## 4. Two pricing sentences

The rule in code (read, agent; the lead read `resolveRequestPrice`), `packages/core/src/models/pricing-service.ts`:

1. The user's price with both figures: `custom`.
2. OpenRouter's catalog, for an OpenRouter provider only.
3. The models.dev entry of the provider the base URL maps to. A zero is `listed-free`.
4. The maker's entry.
5. The only models.dev listing, when no listing names a maker: `models.dev-sole-offer`, or `models.dev` when that listing is the mapped provider's own.
6. LiteLLM, by model and then by bare name.
7. The lower median of the priced models.dev listings: `models.dev-median`.

The sentences (read, lead): `docs/src/content/docs/en/configuration/overview.md:127` and `docs/src/content/docs/en/configuration/providers.md:296` both say "When neither the provider's own entry nor the maker's price is known, it uses the median". That names steps 3 and 4 as the only conditions and leaves out 5 and 6, which the sentence before it lists. Neither page names step 2. A reader can expect a median where a sole listing or a LiteLLM price is used. The cost shown is not wrong, and Logs names the source on each row.

**Recommendation: two docs edits, no code.** Replace the opening with "When none of these has a price," in both, and add before "then the model maker's own entry": "For an OpenRouter provider, OpenRouter's own catalog is read first." Not run: the rule against the live catalogs.

## 5. Task G2.1 and GATE C-3

**Task G2.1 (the lead, on the owner's word to check it).** The cross-repo entry and the two decision-log entries are in the owner's private repository, committed and pushed (run, `git log` and `git status` there). Their claims were checked against this repo and the fork, with nothing copied: the pin in both manifests is `llmr.4` and the fork's latest release is `llmr.5` (run); the fork depends on undici 6 and this repo on undici 8 (read); the preload is `gatewayFetchPreloadScript` in `supervisor.ts`, it holds HTTP/1.1, and a call that passes its own dispatcher keeps Node's `fetch` (read, `supervisor.ts:624-680`); the fork's `llmr` is at `bcee27a`, tagged `v1.0.22-llmr.5` (run). All hold.

One thing follows for PR D3. `v1.0.22-llmr.5` contains the fork commit `6a35311`, "answer an upstream context-limit refusal in Anthropic's wording" (run, `git log v1.0.22-llmr.4..v1.0.22-llmr.5` in the fork). The plan's PR D3 says the single layout does not have that translation and that it needs a row first. With `llmr.5` it has it, from the fork. Not run: the translation through LLM Router on `llmr.5`.

**GATE C-3.** The stricter count of the gate research note names columns that exist in both stores (read: `request_id`, the four token counts and `cost_usd` in `usage/store.ts` and `request-log-store.ts`, and `gateway_final_attempt` in the latter). It has not been run on any database. Running it means opening the owner's real `usage.sqlite` and `request-logs.sqlite` read-only, which earlier sessions were told not to do, so it waits for his word. Not done: a run on a synthetic database.

## 6. The 60 TEST rows

Two agents read every row against today's code and ran what was cheap. Evidence is the agent's unless marked lead.

**Outcome:** 55 stand. 1 is fixed (F-TEST-71, PR 164). 1 is a duplicate (F-TEST-87 of F-TEST-65). 3 cannot be settled (F-TEST-49's cause, F-TEST-54, F-TEST-72). 3 need their text corrected (F-TEST-20, F-TEST-58, F-TEST-60). The three rows with no cause now have one.

**The three causes.**

- **F-TEST-99 (run, and the lead read the poll).** The 302 from `github.com/.../releases/download/...` carries a token that lives 300 seconds, and GitHub serves that 302 from a cache. In a poll every 20 seconds, one answer was a redirect 597 seconds old, so its token had expired. Both CI failures end at 72 seconds, which fits npm's retries against the same signed address (inferred). No Docker layer cache is involved. The `se=` stamp in the address is the storage signature and explains nothing. It failed a second time on `main`, run 46523373885 at `51a397d0`. Smallest fix: retry the whole `npm ci` in both `RUN` lines of the `Dockerfile`, three tries with a pause, so each try asks `github.com` again. This reaches every install of the gateway from the release asset, not only CI. Not done: following a stale redirect to see the 618 itself.
- **F-TEST-94 (run and inferred).** The test starts a child that runs 44 of the file's 47 tests under a 64 MB heap inside a 45 second limit. It takes 2.1 seconds locally and 10.2 on a passing Intel Mac job, and the failed job ran sibling tests 4.5 to 7.5 times slower. Fix: `--test-name-pattern "streams more body text"` on the child, which ran as 1 test in 1.4 seconds.
- **F-TEST-96 (run).** The test passes only when the publisher's 250 ms timer fires before the stream's 325 ms close. A planted stall of 60 ms passes and 100 ms fails with the same assertion. Fix: close the stream after the snapshot is seen.

**Proposed groups, in order.** None is approved.

| # | Title | Rows | Size |
|---|---|---|---|
| 1 | The gateway install retries a stale download address | F-TEST-99 | small |
| 2 | Three timing tests wait on the event, not a timer | F-TEST-94, 96, 97, and the two tightest lines of 69 | small |
| 3 | The lint probe no longer breaks other walkers of `packages/core/src` | F-TEST-50, 65, 87 | small |
| 4 | The commit gate checks the checkout the commit is made in | F-TEST-51, 66 | small |
| 5 | An unlogged network refusal fails the run, and Windows stubs clear the machine's folders | F-TEST-10, 55, 59 | small |
| 6 | The smoke test's older log assertions read pm2's files | F-TEST-60 | small |
| 7 | Hang guards: timeouts on fetches and loops in tests, and on three CI jobs | F-TEST-74, 75, 76, 80, 81 | small |
| 8 | Tests for the gateway child's SIGTERM stop, the failed-load proxy and the route script worker | F-TEST-47, 48, 32 | medium |
| 9 | Apps gateway and request log test gaps | F-TEST-73, 86, 89, 90, 91, 92 | medium |
| 10 | A CI step compares install scripts with `allowScripts` | F-TEST-79 | small |
| 11 | Tidy | F-TEST-8, 24, 52, 57, and 18 and 26 if wanted | small |
| 12 | UI effects and preload types | F-TEST-67, 68, 88 | large, and needs his choice of a DOM library or e2e |

Groups 3 and 4 overlap: F-TEST-51 and F-TEST-66 describe the same gate rule from two sources, and F-TEST-50 and F-TEST-87 the same planted file.

**Proposed to close with no fix:** F-TEST-17 (an equivalent mutant), 21, 23, 26, 53, 54, 72, 77, 82, 93, and 20 and 58 once corrected. F-TEST-70 unless retention is shown lost. F-TEST-78 is a branch that is his to delete. F-TEST-63 is his decision.

**Left open with no work planned:** F-TEST-6, 12, 15, 22, 31, 56, and 49 as a watch row.

**Corrections to rows.** F-TEST-20: 25 files, 6 of them building more, and the second line is 1082. F-TEST-58: with seeds 1 and 2, `request-pipeline-cost-parity`, `usage-pricing-connection` and `profile-legacy-sync` fail on both and `config-credential-writes` on seed 1; `profile-service` passes both. F-TEST-60: lines 78, 123 and 225 of `tests/system/docker-smoke.mjs` read `docker logs` only, and line 215 reads both. F-TEST-65: the `docs/dist` link did not reproduce; the output-order half stands.

**Not checked:** no mutant was run, so every mutant row rests on unchanged tests. No timing flake was looped. `october-issues-wire` skipped its 27 tests in the agents' runs, since it needs `LLMR_TEST_GATEWAY_ENTRY`. F-TEST-65 and 87's race is a candidate, not produced.

## 7. Code scanning

**The setup (run and docs, agent).**

- Default setup scans `actions` and `javascript-typescript` with the default suite on pushes, pull requests and weekly, with CodeQL 2.27.6. The JavaScript job takes about four minutes.
- It blocks no merge. The ruleset requires the five Tests checks and has no code scanning rule (run). PR 233's check passed with 48 open on `main`, because it counts only alerts a pull request adds (run).
- Scanned: Electron main and preload, the Codex runtime script, `extension/chrome`, and the docs' scripts. Not scanned: the 37 `.astro` files (run, from the analysis log).
- On already: secret scanning with push protection, private vulnerability reporting, Dependabot alerts, and Copilot Autofix for code scanning. The repository is public, so all of it is free (docs).
- Path exclusion in default setup needs an organization's repository property, and this repository is owned by a user account (inferred from a 404).

**The alerts.** 48 are open, numbered 1 to 48 (run, lead). The agents read each one. Alert 6 is in a benchmark file that GitHub labels as test.

| Verdict | Alerts | What they are |
|---|---|---|
| A test's or benchmark's own stub server or assertion | 6, 11, 12, 13, 28, 29, 30, 37, 38, 46 | Dismiss as "used in tests" |
| False positive: a hash used as a fingerprint or cache key | 18, 19, 20, 22, 23, 24, 25, 26, 27 | SHA-256 over settings, a path, a provider id or a script source. No password is stored |
| False positive: a random 256-bit token hashed and compared in constant time | 21 | A fast hash is right for it |
| False positive: the message is sent, never the stack, after redaction | 7, 8, 9, 10 | `gateway/http/io.ts`, `web/management-server.ts` |
| False positive: no shell, the command comes from the operator's own PATH | 14, 15, 16 | 16's Windows escaping was read, not run |
| False positive: a substring check that guesses a protocol or picks an icon, not a trust decision | 31, 32, 33, 34, 35, 36, 39 | |
| False positive: the text is rendered as text | 41, 47, 42, 48, 45 | The update notes, a build script, a version token |
| False positive: parser input whose failure is caught | 44 | |
| False positive: an identifier, not a secret | 40 | |
| False positive: the release workflow runs only on a tag push by a writer | 1 | The lead read `release.yml`'s trigger and the checkout line |
| Code that is wrong and reachable only by the operator | 2, 17, 43 | Details in the private file |
| Held in the private file | 3, 4, 5 | The three marked critical |

The private file also holds three things the scanner did not flag, found while reading the callers.

**Recommendations, in order.**

1. Settle alerts 3, 4 and 5 first. See the private file.
2. Keep default setup and the default suite. Advanced setup's only gain today is hiding the test alerts by path, which a dismissal does with no workflow to maintain, and its wider suite would add alerts before these are settled.
3. Dismiss the 42 alerts above that are tests or false positives, each with the reason in the table. It is reversible and it needs his word. The alternative that costs nothing is to leave them and read the list with "Only alerts in application code".
4. A code scanning rule in the ruleset at "High or higher", after the dismissals, so a new high alert stops a merge. His decision. Not known: whether such a rule counts alerts already on `main`. A test pull request with the rule on would show it.
5. No change to secret scanning, Dependabot or private reporting.

**Not verified:** how many alerts the wider suite would add, whether non-provider secret patterns are free here, and Windows behaviour for alerts 16 and 43. The API gives no step-by-step data-flow path, so each trace is the agent's own reading.
