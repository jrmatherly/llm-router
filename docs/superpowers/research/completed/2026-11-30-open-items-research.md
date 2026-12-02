# Research on the open items, 2026-11-30

The owner asked on 2026-11-30 for the items left after PR 233 to be researched and checked against the code, so each has a confirmed statement and one recommendation. This note is the evidence. The register ([`../../plans/completed/2026-11-27-open-findings.md`](../../plans/completed/2026-11-27-open-findings.md)) and the program plan ([`../../plans/completed/2026-11-28-post-research-program.md`](../../plans/completed/2026-11-28-post-research-program.md)) carry the outcome.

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
| Not a false positive, see section 8.4 | 1 | The first verdict, and the lead's read behind it, were wrong. Keep it open |
| Code that is wrong and reachable only by the operator | 2, 17, 43 | Details in the private file |
| Held in the private file | 3, 4, 5 | The three marked critical |

The private file also holds three things the scanner did not flag, found while reading the callers.

**Recommendations, in order.**

1. Settle alerts 3, 4 and 5 first. See the private file.
2. Keep default setup and the default suite. Advanced setup's only gain today is hiding the test alerts by path, which a dismissal does with no workflow to maintain, and its wider suite would add alerts before these are settled.
3. Dismiss the 41 alerts above that are tests or false positives (alert 1 is out, section 8.4), each with the reason in the table. It is reversible and it needs his word. The alternative that costs nothing is to leave them and read the list with "Only alerts in application code".
4. A code scanning rule in the ruleset at "High or higher", after the dismissals, so a new high alert stops a merge. His decision. Not known: whether such a rule counts alerts already on `main`. A test pull request with the rule on would show it.
5. No change to secret scanning, Dependabot or private reporting.

**Not verified:** how many alerts the wider suite would add, whether non-provider secret patterns are free here, and Windows behaviour for alerts 16 and 43. The API gives no step-by-step data-flow path, so each trace is the agent's own reading.

## 8. The second round, 2026-12-01 UTC

The owner asked for the four items still open to be researched further. Four agents on Opus replaced reading with runs, and the lead reran the top claim of each. Nothing was built. Corrections to the sections above are marked.

### 8.1 GATE C-3: the count

- **The two stores can disagree (run, with product code).** One request priced at $1 per million tokens with 1M input tokens, then a raw trace that reports 3M: the usage row stays at 1M and $1, and the Logs row becomes 3M and $3. `updateFromRawTrace` re-prices the Logs row and never touches the usage row. The price is resolved once and each store applies it to its own counts.
- **Where it shows (read):** the Logs page and Agent Analysis read `request_logs`. The home totals, the tray and the provider account totals read `usage_events`. A data export ships both. The People join of spec phase 3 would show one store's number beside the other's.
- **Which layout (read):** mainly compat, where both rows are written first and the trace changes only Logs. In single both come from the trace and should agree. Not run: a fallback in the single layout.
- **Correction to section 5 and to the gate research note: the stricter query is wrong.** On eleven planted cases whose truth is 9 pairs, 4 token differences, 4 cost differences, 1 priced on one side and $2.75, it printed 3 token differences and $2.55: it misses a request that used a fallback, since `gateway_final_attempt` is the number of the final attempt and not a flag, and it counts a missing cost as $0. The plan's first query printed $2.95. The query below prints the truth in `sqlite3` 3.54.0 and in better-sqlite3 (run, agent and lead).

```sql
-- C-3 count. One row per request_id on each side: the newest row (max id).
WITH u AS (
  SELECT request_id, count(*) AS n, max(id) AS id FROM main.usage_events WHERE request_id <> '' GROUP BY request_id
), r AS (
  SELECT request_id, count(*) AS n, max(id) AS id FROM l.request_logs WHERE request_id <> '' GROUP BY request_id
), p AS (
  SELECT ue.created_at, ue.provider,
    (ue.input_tokens <> rl.input_tokens OR ue.output_tokens <> rl.output_tokens
      OR ue.cache_read_tokens <> rl.cache_read_tokens OR ue.cache_write_tokens <> rl.cache_write_tokens) AS tok,
    (ue.cost_usd IS NOT NULL AND rl.cost_usd IS NOT NULL AND abs(ue.cost_usd - rl.cost_usd) > 1e-9) AS cost,
    ((ue.cost_usd IS NULL) <> (rl.cost_usd IS NULL)) AS one_priced,
    CASE WHEN ue.cost_usd IS NOT NULL AND rl.cost_usd IS NOT NULL THEN abs(ue.cost_usd - rl.cost_usd) ELSE 0 END AS usd
  FROM u JOIN r USING (request_id)
  JOIN main.usage_events ue ON ue.id = u.id
  JOIN l.request_logs rl ON rl.id = r.id
)
SELECT
  (SELECT count(*) FROM u) AS usage_requests,
  (SELECT count(*) FROM r) AS logs_requests,
  (SELECT count(*) FROM u WHERE n > 1) AS usage_dup_ids,
  (SELECT count(*) FROM r WHERE n > 1) AS logs_dup_ids,
  count(*) AS pairs,
  sum(tok) AS token_diff,
  sum(cost) AS cost_diff,
  sum(one_priced) AS priced_one_side,
  sum(tok OR cost) AS any_diff,
  round(sum(usd), 6) AS usd_diff,
  round(max(usd), 6) AS max_usd
FROM p;
```

The breakdown, by month, provider and kind of difference. Neither query prints a prompt, a key or an e-mail.

```sql
-- C-3 breakdown: month (usage row's created_at), provider, kind of difference. Only rows that differ.
WITH u AS (
  SELECT request_id, max(id) AS id FROM main.usage_events WHERE request_id <> '' GROUP BY request_id
), r AS (
  SELECT request_id, max(id) AS id FROM l.request_logs WHERE request_id <> '' GROUP BY request_id
), p AS (
  SELECT substr(ue.created_at, 1, 7) AS month, ue.provider,
    (ue.input_tokens <> rl.input_tokens OR ue.output_tokens <> rl.output_tokens
      OR ue.cache_read_tokens <> rl.cache_read_tokens OR ue.cache_write_tokens <> rl.cache_write_tokens) AS tok,
    (ue.cost_usd IS NOT NULL AND rl.cost_usd IS NOT NULL AND abs(ue.cost_usd - rl.cost_usd) > 1e-9) AS cost,
    ((ue.cost_usd IS NULL) <> (rl.cost_usd IS NULL)) AS one_priced,
    CASE WHEN ue.cost_usd IS NOT NULL AND rl.cost_usd IS NOT NULL THEN abs(ue.cost_usd - rl.cost_usd) ELSE 0 END AS usd
  FROM u JOIN r USING (request_id)
  JOIN main.usage_events ue ON ue.id = u.id
  JOIN l.request_logs rl ON rl.id = r.id
)
SELECT month, provider,
  CASE WHEN tok AND cost THEN 'both' WHEN tok THEN 'tokens' WHEN cost THEN 'cost'
       ELSE 'priced_one_side' END AS kind,
  count(*) AS requests, round(sum(usd), 6) AS usd_diff, round(max(usd), 6) AS max_usd
FROM p WHERE tok OR cost OR one_priced
GROUP BY month, provider, kind ORDER BY month, provider, kind;
```

- **The safest way to run it (run on a synthetic WAL database held open by a writer).** Quit LLM Router, copy the two databases with their `-wal` and `-shm` to a temp folder, query the copies, delete the copies. The originals are only ever read by `cp`. `sqlite3 -readonly` on a live file changes only `-shm`, and fails outright after a clean quit. `immutable=1` cannot see the open app's WAL and SQLite's own page warns against it. The Logs database holds request bodies, so the copies must be deleted.

```sh
DATA="$HOME/.llm-router/app-data"   # or LLMR_INTERNAL_USER_DATA_DIR
T=$(mktemp -d) && chmod 700 "$T"
for f in usage.sqlite request-logs.sqlite; do for s in "" -wal -shm; do [ -e "$DATA/$f$s" ] && cp -p "$DATA/$f$s" "$T/"; done; done
(echo "ATTACH '$T/request-logs.sqlite' AS l;"; cat count.sql)     | sqlite3 -header -column "$T/usage.sqlite"
(echo "ATTACH '$T/request-logs.sqlite' AS l;"; cat breakdown.sql) | sqlite3 -header -column "$T/usage.sqlite"
rm -rf "$T"
```

The data folder's path is read from the code (`app-paths.ts:55-63`), and the folder was not opened.

- **What the answer decides.** Zero or trivial: leave it and state the limit. Large: "Logs owns the tokens" is the smallest fix, where the trace also updates an existing usage row with the same guards and the stored price. The gate's text is not stale in substance: PRs 213 and 215 did not change the re-pricing.

### 8.2 F-TEST-99: the cause is refined and the proposed fix is replaced

A poll every 15 seconds for 26 minutes, 98 rounds of seven request variants (run, agent; the lead reran the analysis over the data).

| Measure | Value |
|---|---|
| Life of the token in the redirect | 300 s, on all 587 answers |
| How long GitHub serves one cached redirect | up to about 2 minutes, usually |
| Answers whose token had already expired | 7 of 587, 3 of 98 for a plain request, never two in a row |
| A request with a unique query string | 0 of 98 stale |
| `Cache-Control: no-cache`, another `User-Agent`, HTTP/1.1 | no difference |
| A stale redirect followed once | `Error 618 jwt:expired` |

**Correction to section 6:** the redirect is not often 597 seconds old. About 1 to 3 in 100 asks land on an expired one.

- **Why npm fails (read, npm 11.19.1's fetch library, and run against a local server):** it retries a 618 at the redirected address, with waits of 10 and 60 seconds, so every retry carries the same dead token. That is the 71 seconds of both CI failures. npm's own retry settings cannot fix it.
- **The fix proposed in section 6, a retry of the whole `npm ci`, works and is slow:** each failed try costs 71 seconds.
- **Recommended instead:** before `npm ci` in both `RUN` lines of the `Dockerfile`, add the tarball to npm's cache from the lockfile's address with a unique query string, up to three tries: `npm cache add --fetch-retries=0 "<resolved>?cb=<unique>"`. `npm ci` then finds the tarball by its integrity and makes no request, shown against a server that only ever answers stale. The sha512 of the bytes matches the lockfile's.
- **Rejected:** the releases API endpoint redirects to the same host with the same token. The tag's source has no build output. Publishing to npm under a scope or vendoring the 1 MB tarball removes the cause for good, changes `gateway-dependency.test.mjs`, the Docker release guard and the bump recipe, and is the owner's call.
- **Who is exposed:** any `npm ci` with a cold cache: the Docker builds, a fresh clone, a CI job after a lockfile change. Not a desktop user, since the app bundles the gateway.
- **Elsewhere (read):** GitHub's status feed shows no incident, and others report it as standing behaviour since August 2025.

### 8.3 The lint probe race is reproduced, and the diagnosis is half corrected

| Loop | Runs | Failed |
|---|---|---|
| The architecture suite by itself | 40 | 0 |
| With `npm run lint` and `npm run typecheck` looping beside it | 40 | 6, all in the package-boundaries test, `ENOENT` on `packages/core/src/zz-lint-probe-<pid>.ts` |
| Lint and typecheck beside it | 470 and 201 | 0 and 0 |
| The probe planted at `packages/core/zz-lint-probe-<pid>.ts`, same load | 40 | 0 |

The boundary test lists `packages/core/src` and then reads each file, and the probe is gone by then. Lint and typecheck are the load, never the victims. **Correction to group 3:** its fix is to plant the probe outside `src`, which gives up one thing: an ignore of `packages/*/src` alone would no longer be caught. That F-TEST-65's and F-TEST-87's uncaptured gate failures were this test is likely and not proven.

### 8.4 The 42 dismissals: a second opinion

A second reviewer tried to prove each verdict wrong.

- **It agrees on 41.** Ten are tests. For the rest it read each flagged line and its callers, and ran two checks: the update notes' HTML is parsed only into a `textarea` and rendered as text (0 scripts fired in Chromium), and the gateway's error redaction on the real function.
- **It disagrees on alert 1, and the lead agrees with it.** The verdict in section 7 was wrong. The details are in the private file. It is not exploitable today, the fix is one line, and the alert stays open until then.
- **Alerts 3, 4 and 5 are still open after PR 234** (run, lead: all 48 are open at `2b4a340e`). The scanner does not read the new guard as a barrier. Each lists three flows and one was traced.
- **What a dismissal does (GitHub's docs, read):** it applies on all branches, records who, when, a reason and a comment of up to 280 characters, and can be reopened. A fourth reason, `mitigated`, exists since August 2026. The docs do not say whether a dismissed alert reopens when its code moves. A ruleset's code scanning rule requires an alert's lines to be in the pull request's diff, so alerts already on `main` should not block (inferred). Inline suppression comments are not available with default setup.
- **The call, not run:** `gh api -X PATCH repos/<owner>/<repo>/code-scanning/alerts/<N> -f state=dismissed -f "dismissed_reason=false positive" -f "dismissed_comment=<reason>"`.

### 8.5 The private findings

Each was run. All are real. One is serious and is in the released 9.3.0, and the rest are low. See the private file, section 5.

### 8.6 Side effects of this round, for the record

- One agent ran `docker builder prune -f`, which deleted the machine's whole BuildKit cache, 11.66 GB. It is cache and rebuilds, and the next Docker builds will be cold.
- The same agent's first architecture run used the real home. The tests in that suite are static reads.

## 9. The third round, 2026-12-01 UTC

The owner asked whether the open items had been decided and, if not, for more research. Every message he typed in the sessions since 2026-11-28 was searched: none of the items below had an answer. Four agents on other models were each told to prove the earlier recommendation wrong, and the lead reran the top claim of each (marked "lead"). Nothing was built, no alert was dismissed and no setting changed. The agents' full notes and probes are outside this repository.

### 9.1 F-DOCS-8: the recommended fix does not work, and the export has a size limit

- **The fault stands (run, better-sqlite3 13.2.0, SQLite 3.54.1):** with a writer and no checkpoint, the main file opened alone held 5,000 rows where the three-file copy held 5,079, and 1 of 200 three-file copies under a heavy writer opened as malformed.
- **`db.backup()` from a second connection is wrong for this (run, lead):** on a 150 MB database with a writer at 10 rows a second on another connection it had not finished after 25 seconds, where `VACUUM INTO` finished in 222 ms. The agent's run on 400 MB did not finish in 120 seconds. better-sqlite3's `docs/api.md` at tag `v13.2.0` says a backup restarts when a different connection writes, and the request log's writer is a different connection, in a worker thread.
- **What works (run, agent):** `VACUUM INTO` gave a consistent copy under every load in about 1.1 seconds at 400 MB. On the main thread that time is a block. In a worker thread the main loop's longest pause was 12 ms.
- **Missed before:** the export puts each file in one base64 string. Past about 384 MiB a database is dropped from the export with only a console warning, and two files of 300 MB fail the whole export (run, agent). A third live copy exists: `copySqliteDatabaseToTemp` in `usage/store.ts`.
- **Recommended:** one core helper that runs `VACUUM INTO` a temp file in a worker thread, about 25 lines, for both exports and the usage copy. The size limit is a separate choice for the owner: database files beside the JSON, the request log left out, or a limit that is stated and loud.

### 9.2 F-GATEWAY-72: real, and the six-line fix does harm

- **The fault stands (run, agent, the real `stopPreviousManagedCoreGateway` in a temp home):** a child that holds its port silently after SIGTERM is read as stopped after 507 ms, its marker is removed and the port then gives `EADDRINUSE`.
- **The six-line fix (run, agent):** it killed a runtime that was draining for the bootstrap's 2,000 ms grace in 5 of 5 runs, which cuts its trace writes, and it stretched every start that finds a live previous runtime from 19 ms to 1.9 seconds. It does not reach a runtime that is already wedged when the start begins, which never gets a signal.
- **A real runtime closes its listener first, so today's code is right for it (run, agent, fastify 5.12.7).** On Windows SIGTERM ends the process outright, so the silent path cannot occur there (read, Node 24 docs).
- **Recommended:** a stated limit. If a fix is wanted, about 10 lines: wait until the pid is gone or the port refuses a connection, with a budget of 2,500 ms, then kill. That kept the fast path and ended a silent holder in 2.55 seconds (run, agent).

### 9.3 F-DOCS-9: the OpenRouter sentence was in the wrong place

The code's six catalog steps are in `pricing-service.ts` lines 309 to 430 (read, agent). "When none of these has a price," is right. The OpenRouter sentence is true and was placed after the mapped provider's entry, where the code reads OpenRouter's catalog first. Also missed: OpenRouter's zero listing reads as listed at no charge, and a sole listing counts only when no listing names a maker. Not run against the live catalogs.

### 9.4 F-TEST-100: the 48 alerts

- **Today (run, agent and lead):** 48 open, none fixed, none dismissed: 3 critical, 31 high, 14 medium. Ten are tests, the same ten GitHub labels as tests. 31 are false positives. Four are real and unfixed: alerts 1, 2, 17 and 43. Alerts 3, 4 and 5 are fixed by PR 234 and still open.
- **Alerts 3, 4 and 5 (run and read, agent; read, lead):** the analysis endpoint returns the code flows, which section 7 said it does not. Each alert has four flows, not three. All four pass `coreGatewayUrl` in `gateway/request/pipeline.ts`, which throws on another origin, and both places the pipeline builds a request address go through it (lead). Every flow starts in a test file.
- **GitHub today (read, agent, docs.github.com and the changelog, 2026-12-01):** the reasons are false positive, won't fix, used in tests and mitigated. There is no bulk endpoint, and the web interface can dismiss by filter. Default setup takes a config file only through an organization property, since 2026-08-04, and this repository is user-owned. Advanced setup has `paths-ignore` and a workflow to maintain. Model packs do not cover JavaScript. Alerts are matched by rule, path and line, so an edit to a flagged line may raise a new alert (inferred).
- **Recommended:** dismiss the ten as used in tests, the 31 as false positives, and 3, 4 and 5 as false positives that name PR 234. Fix 1, 2, 17 and 43 in code, so the scanner closes them. Do not move to advanced setup: it would clear only the ten, and it would close 3 to 5 with no record.
- **Corrections to section 8.4:** "dismiss 41 and leave alert 1 open" becomes "dismiss 44 and fix four".

### 9.5 The security items

Each is still true at `main` `12513312` (run or read, agent). The order of risk changed, two items are worse than recorded and one new path was found. The details are outside this repository, as F-GATEWAY-73 says. In neutral words:

- **The release workflow's guard (alert 1):** one line and a pin in `workflow-permissions.test.mjs`. The last four Release runs are `push` events of this repository, so the guard passes them (run, lead). First in order.
- **The fork fix:** two lines, a fork release, then LLM Router's matching code is deleted (run, agent and lead, three undici versions).
- **One hardening PR in LLM Router:** about 70 lines and six tests, alerts 2, 17 and 43 among them.
- **The match between a login and its provider:** over 100 lines and a migration, so it needs its own plan, audited first.

### 9.6 The test groups, ranked by red runs

- **The data (run, agent):** 572 Tests runs from 2026-11-21 to 2026-12-01, 67 red first-attempt jobs. Since both extra jobs became required on 2026-11-29: 8 red jobs from rows now closed, one each from F-TEST-94 and F-TEST-96, and four with no row. None since PR 236.
- **First-attempt pass rate since both were required (run, agent):** Windows 98.9% (94 of 95), Intel Mac 93.8% (91 of 97). Intel Mac is now the worst job.
- **Two failing tests had no row, and now do (run, lead read both logs):** F-TEST-102, where a stop lost one of three Logs rows and usage events once on Intel Mac, which may be a fault of the product; and F-TEST-103, a ToolHub test whose child gets 1,000 ms to start.
- **Seven of the ten unbuilt groups cost no red run in ten days.** Section 6 ranked by theme and row count.
- **Recommended, in order:** F-TEST-94 and F-TEST-96 with F-TEST-103's one line; an investigation of F-TEST-102; then group 4, the commit gate's root and output order. Leave groups 5 to 9 and 11, build 10 with the next native dependency, and group 12 waits on the owner's choice of a DOM library or e2e.
- **Proposed to close with no fix:** F-TEST-17, 21, 23, 53, 54, 72, 77, 82 and 93. None failed in the window (run) and none guards something a user meets (inferred). Not approved.

## 10. The fourth round, 2026-12-01 UTC

The owner had a decision sheet of eleven items and wanted each recommendation tested by a prototype. Six agents on other models each took a group of items at `main` `b1804e82`, were told to prove section 9 wrong or improve it, and proved each fix with a prototype saved as a patch. Every product run used a temporary home and loopback only. Nothing was pushed and no setting changed during the research. The lead then confirmed that each patch applies to `main` and reran the claims marked "lead". The owner answered the sheet the same day, and the lead's decisions on what he deferred are recorded per item. The plan built from this section is [`../../plans/completed/2026-12-01-decision-sheet-program.md`](../../plans/completed/2026-12-01-decision-sheet-program.md). The agents' notes, patches and probes are outside this repository.

The plan was then audited by three reviewers on other models, two of which built parts of it from its text. Where an auditor's run corrects or adds to a figure below, the line says "auditor".

### 10.1 F-TEST-100: the 48 alerts are 42 dismissals and six code changes

- **The owner asked whether environment variables or secrets would close them. No (run and read, agent).** None of the 48 is a secret written in the code: no hard-coded-credential rule is among the 15 rules. Secret scanning is on with push protection and has no alert in any state (run, agent and lead).
- **The ten "password hash" alerts (read, agent, each line and its callers).** Each hashes a config, a path, a provider's name or a key with SHA-256 to make a fingerprint, a cache key or a revision string. None stores a password to check a login against. Only a password-hashing algorithm clears the query, and an HMAC would not.
- **What changed from section 9.4.** Two alerts move from "dismiss" to "better code anyway": 34, where one of two string tests is dead, and 40. (run, agent) An id's characters were drawn with a modulo, which favours the first eight characters by 1.248 over 200,000 ids. `randomInt` gives 0.999. So six close by code (1, 2, 17, 34, 40, 43) and 42 are dismissed, where section 9.4 had four and 44. The lead read both code spots.
- **The owner's word:** "if this is what is recommended, then proceed accordingly". **Done (lead):** 42 dismissals, each answered `dismissed`, ten as used in tests and 32 as false positives with a reason each. Six are open and close by code in the plan.
- **The ruleset rule "Require code scanning results" (read, agent, docs.github.com, 2026-12-01).** It blocks a merge when a required tool finds an alert at or above a chosen severity. Whether a user-owned repository may have the rule, and whether it counts alerts already on `main`, is stated on no page read. It would have blocked none of the last twenty PRs (run, agent: PRs 232 to 238 each have 0 results on their own ref). Recommended and accepted as a gate for the owner: add it at "High or higher" once the count is zero, and prove it on one throwaway PR.
- **Not verified:** CodeQL was not run. That 34 and 40 close is inferred from the query sources. Windows for alerts 14 to 16.

### 10.2 The release workflow's guard (alert 1)

- **Two ways close it (read, agent, CodeQL's query source).** One condition in the job's `if:`, or a redesign in which the Release workflow calls the Docker workflow. The agent built the redesign and recommended it: the architecture suite went from 234 to 235 passing with two existing rules given exceptions (run, agent).
- **Decided (lead):** the one condition and a pin. The redesign turns a Docker failure into a red Release run after the release is published and cannot be changed, needs those two exceptions, and changes the documented release process. It is recorded as an option not taken.
- **Not verified:** CodeQL on either. The condition against a real run. (run, auditor) The architecture suite passes 235 of 235 with the condition and its pin.

### 10.3 The hardening items, the gateway fork and redirects

The details are outside this repository, as F-GATEWAY-73 says. In neutral words:

- **Each hardening item was run against the real function and each fix has a test that fails first (run, agent).** With all seven applied the core suite was 2,846 passed and none failed, the architecture suite 234 of 234, typecheck and lint clean. Two more places of the same kind were read and not fixed by the prototype, and the plan adds them. (run, auditor) With those two built from the plan and the gateway entry set, the core suite was 2,951 tests, 2,935 passed, none failed and 16 skipped, so 2,846 is not the count a builder should expect. The auditor found two more callers of the same kind, which the plan now holds and no one has built.
- **Three things the third round left unconfirmed are confirmed by a run (agent).** Two are fixed in the hardening PR and one by the fork release.
- **The fork (run, agent, a clone of `v1.0.22-llmr.5`).** The prototype handles the case itself and answers with an error that names the address. Nine new tests, eight of which fail without the change. The fork's suite with both changes: 1,058 passed, 7 skipped. The lead reran the two new test files: 32 of 32. (run, auditor) The same figures on a second clone.
- **None of eight vendors' error pages describes behaviour the change would break (read, agent, 2026-12-01).** Not read: Azure OpenAI, Vertex, GitHub Copilot, LM Studio. Not run: a live call to any preset host.
- **LLM Router's own requests need a matching change (run, agent).** That is a change in LLM Router and not in the fork. The plan adds it to the hardening PR. The research did not prototype it. (run, auditor) Built from the plan's text, its tests pass and each fails with its fix undone.
- **Decided (owner and lead):** the hardening PR, then the fork release `llmr.6` behind four gates, one for each push and one for the merge, then one PR that moves LLM Router to it.

### 10.4 F-LOGS-28: the reason for an Anthropic-shaped error

- **The table (run, agent, the real `llmr.5` gateway with LLM Router's formatter).** Sixteen error bodies as each provider documents them: 13 right, 3 wrong. The three are Anthropic's JSON body, the same with `error.details`, and Anthropic's SSE error frame, each of which read `error`.
- **The fix (run, agent).** A record with no message of its own reads its nested `error` object first, one level only, in the fork's formatter and in LLM Router's. Net six lines added and five removed in each. With both, 0 of 16 are wrong.
- **The two must land together (run, agent, both orders).** New gateway with the old LLM Router formatter writes the reason twice, the second wrong. Old gateway with the new formatter does the same the other way round. So the fork release comes first and one LLM Router PR moves the pin and its formatter.
- **A shared fixture file is not practical (run, agent):** the gateway package exports only two entries and its build is bundled, so LLM Router cannot import the fork's formatter. A six-body table through the real installed gateway, in both layouts, catches drift instead.
- **The owner's word:** it "should also be properly researched and investigated and added into our plan". Done.
- **Not verified:** the pin move itself, since `llmr.6` does not exist. (run, agent) The suite ran against the clone: 2,929 tests, 2,913 passed, 0 failed, 16 skipped. (run, auditor) The move holds against a build of the fork with its patch, and its wire table fails against `llmr.5` in both layouts, so the PR is not split.

### 10.5 F-TEST-102 is a fault of the product, and F-GATEWAY-72 must share its clock

- **The cause (run, agent).** A request answered just before a stop is written by the gateway child after the stop message arrives: 100 of 100 probe runs wrote trace files after it. The child gives its close 2,000 ms and exits. A bundle with no manifest is then moved to the dead letters after 60 seconds, silently, and in the single layout its Logs row and usage event are lost for good.
- **The CI evidence (read, agent and lead).** The failed job of run 46335128675 printed "The stop ran out of its 2000 ms" inside the failing test.
- **Reproduction (run, agent).** No loss in 100 runs unloaded or 100 under heavy load on this Mac, where the stop took 257 ms at worst. With each spool write delayed 250 ms, 5 of 5 runs listed 2 of 3 rows, as in CI. With the fix, 3 of 3 rows were listed.
- **The fix.** The child's grace becomes 10,000 ms and the host's kill 10,500. A stop with nothing open still ends in milliseconds (run, median 7 ms). Two log lines name the bundles that were cut.
- **F-GATEWAY-72 (run, agent, stand-in processes).** Section 9.2's result was reproduced. The 34-line patch waits until the pid is gone or the port refuses, then kills: a silent holder was killed at about 2.6 seconds and the port bound, a draining runtime was never killed in 5 of 5, and a runtime stuck before the start is named in an error. The fast path went from 22 ms to about 120 ms, one poll.
- **The two prototypes conflict (read, lead).** The second waits 2,500 ms, which is now inside the first's grace. **Decided (lead, on the owner's deferral):** the patch and not the stated limit, with one shared constant, and both host paths use one budget derived from it. The research did not run that combination. (run, auditor) Built from the plan's text, it passes: the wire file 32 of 32, a runtime that drains for three seconds is killed by neither path, and a silent holder is killed after 10.5 seconds and the port then binds. The auditor's first build showed that the plan's drain test passed with any budget, and the test was corrected.
- **Not verified:** the 10 second value on the Intel Mac runner. The real gateway child in the F-GATEWAY-72 runs. Windows. A fork change that writes the manifest first would remove the clock and is a new register row.

### 10.6 The other test rows

- **F-TEST-96 (run, agent).** The upstream stream's timers start when the stream is built and the publisher's only when the meter starts. With more than 75 ms between the two the close fires first: a planted wait of 0 or 60 ms passed 5 of 5, and 80, 100 or 150 ms failed 5 of 5. The fixed test closes the stream when it sees the snapshot: 100 of 100.
- **F-TEST-94 (run, agent).** The child runs every test of its file, so its time is the file's. A planted 50 second sibling failed the test at 45.0 seconds, and the fixed one passed in 1.6.
- **F-TEST-103 (run, agent).** The CI message was reproduced with a backend that takes 2.5 seconds to exit. With the slow-start limits it passes with a 5 second backend.
- **The commit gate (run, agent).** `cd <worktree> && git commit` and `git -C <worktree> commit` both ran the checks in the session's folder, and a failing test's name was not in the 20 lines kept. The gate fired on the agent's own Bash call, which answers F-TEST-66's question: the hook does run for a subagent.
- **Nine rows.** Close: F-TEST-17 (the fallback reads headers the sanitizer has already stripped, so the two cases cannot differ), F-TEST-21 (a price update that arrives first is parked and applied when its row lands), F-TEST-53 (a test needs a hook the code does not have), F-TEST-77 (`gh run view --log-failed` returned the full log), F-TEST-82 (in both orderings the result is the suite's own exit), F-TEST-93 (the keys come only from `randomBytes`). Fold F-TEST-23 into F-TEST-10 and F-TEST-72 into F-TEST-69. Keep F-TEST-54: 40 of 40 passed under load and its cause is a candidate only. All read, apart from F-TEST-54's run. **Decided (lead):** as listed.

### 10.7 F-DOCS-8: one helper and a streamed file

- **The helper (run, agent, better-sqlite3 13.2.0, SQLite 3.54.1).** `VACUUM INTO` from a read-only connection in a worker thread. A 1,000 MB database with a writer every 5 ms took 1.7 to 2.8 seconds with the main loop paused 79 ms at most, peak memory about 130 MB, and the snapshot opened alone with every row.
- **The size limit, measured across five options (run, agent).** Kept in memory, the export still stops near 384 MiB, now with an error. Written as a stream, the 1,000 MB database exported in 6.1 seconds at about 200 MB of memory with a 34 ms pause, and a Python reader loaded the 1.33 GB file and found every row. The format does not change.
- **Failures (run, agent).** A missing database is skipped. A corrupt one, one locked for more than five seconds and a full temp disk each fail the export with the database's message and leave no partial file.
- **Found beside it (read, agent).** Request and response bodies over 160 KB live in files beside the request-log database and are not exported, so the docs sentence that tells a user to keep logs by export was partly wrong. The web export writes its file on the server host, and the Settings page's guard for the web shell never fires.
- **Decided (lead, on the owner's deferral):** the helper with the stream, one PR. The docs sentence is corrected now, and the two other findings are new register rows.
- **Not verified:** the worker in a packaged app. The usage store's fallback path under a forced failure.

### 10.8 F-DOCS-9

The corrected text was run against the real `resolveRequestPrice` with catalog payloads rebuilt from `packages/core/models.json` and a stubbed fetch: nine cases, each priced by the step the text names (run, agent). The rebuilt payloads lack one field, so the maker step by canonical id is read from the code and covered by the existing tests. The text is section 9.3's, unchanged. **Decided (owner):** the corrected text.

### 10.9 The match between a login and its provider

The details are outside this repository. In neutral words:

- **Three designs were compared and one was built (run, agent).** A: an opaque id that import writes on the provider and on each of the login's plugins, with the login's kind stored beside it. B: the plugins live inside the provider's record. C: nothing stored, the plugins built at compile time from the login's files. A was prototyped: 20 source files, 127 lines added and 261 removed, one new module, 11 new tests of which 6 fail on today's code.
- **What it showed (run, agent, a ZCode login with a fake key, compile level).** Each open case of section 9.5 is closed. An honest import, rename, remove and import again work. A config from 9.3.1 is bound at load, and 9.3.1 still reads a config the new version saved.
- **Every input an outside party can set was traced to where it ends (run and read, agent).** The result is in the private companion.
- **The owner's word:** "A". On the stricter migration and the "import again" line: "I defer to you". **Decided (lead):** both yes. Neither is in the prototype.
- **Not verified:** any real login, and any request on the wire. The interface in a window. The migration on a real database. On the prototype 120 existing tests fail, in 23 files that build a login by hand (run, agent, without the gateway entry). (run, auditor) With the gateway entry set the count is 121 core and 28 UI failures in 24 files, and 123 core with the stricter migration built. Four of them change their assertion and are not fixtures. That each of the others is a fixture is inferred from spot checks, and the plan's last task shows it.
- **After the audit (run, auditor; read, fix round).** The stricter migration and the "import again" line were built from the plan's text and pass. The auditor asked whether the stricter rule leaves an honest login unbound. Each importer was read: every one writes, for a new provider, an address its login owns, so an imported login is bound at the first load at which its files can be read. A login whose provider address was changed by hand stays unbound and shows the "import again" line.

