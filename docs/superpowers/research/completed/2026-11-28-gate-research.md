> Research for the open gates of [`../../plans/completed/2026-11-28-post-research-program.md`](../../plans/completed/2026-11-28-post-research-program.md), done on 2026-11-28 at `main` `487592a3` by five researchers, and the owner's answers of the same day. Each claim keeps the label its researcher gave it. Nobody repeated a researcher's run unless a line says so. Where this note and the plan's gate text differ, this note is the later one.

# The open gates: research and the owner's answers (2026-11-28)

Goal: the owner answers each open gate once, from evidence, and no later session asks him again or builds from the plan's stale text.

He was shown the list under "His answer" in each table below and said "Accept all" (2026-11-28).

Labels: **run** = the researcher executed it, **read** = read in the code at `487592a3` or in the fork at `d35913c`, **fetched** = a vendor page or catalog fetched that day, **inferred** = reasoning without a run. "The recorder" is the writer of this note.

## Pricing: C-1 to C-4 and F-PRICE-42

| Gate | Question | Verified | What the plan had wrong | Options | His answer |
|---|---|---|---|---|---|
| C-1, F-PRICE-7 | Build PR C3, which marks a fast, priority or flex cost with a tilde? | The vendor facts hold (fetched, see below). models.dev has no service-tier price: every `tiers` entry is `type: "context"` (run, 9,645 priced offers). LiteLLM has per-tier fields on 1,101 entries for priority, 924 for flex and 14 for ultrafast, and none for Anthropic fast mode (run, 7,194 entries). Priority is not one multiplier: 2.0x, 1.75x, 1.7x and 1.67x on OpenAI entries, 1.75x on Bedrock, 1.8x on Gemini (run). | C3's line numbers are stale (list below). Placed before `costBasisFor`'s return line as written, the tier line gives a `listed-free` row that ran fast `~$0.00`, against PR 204's rule that a zero has no tilde (read, `packages/core/src/contracts/app.ts:2321-2329`). | 1. C3 as written. 2. C3 plus a real tier price from LiteLLM's fields, with Anthropic fast at 2x. 3. Only the docs row. | Yes, build C3, in progress. A $0 row that ran fast keeps no tilde. Option 2 is not decided: register row F-PRICE-44. |
| C-2, F-PRICE-30, F-PRICE-39 | Are a tier below its base and a base cache price of 0 real prices? | models.dev: 4 of 1,072 tiers have a field below base, the same `grok-4-20-beta-0309` offer under two resellers, where input rises and output falls. Cache write of 0 on 128 of 9,111 priced offers and cache read of 0 on 5. LiteLLM: 83 and 20 of 4,593 (run, live catalogs). `addCatalogEntry` drops a tier's zero fields and keeps a base zero (read, `packages/core/src/models/pricing-service.ts:605-636`). | The plan counted LiteLLM's zeros of 4,878. The numerators match. | As listed, or a filter. | As listed, no code. |
| C-3, F-PRICE-12, F-PRICE-33 | Which store owns a request's tokens? | `updateFromRawTrace` re-prices the Logs row from the trace's counts with the row's stored price and does not touch the usage row (read, `packages/core/src/observability/request-log-store.ts:961-1000`). | The plan's count query can overcount: `request_logs.request_id` has a plain index, not a unique one, and rows carry `gateway_final_attempt` (read, `request-log-store.ts:4693`). It needs both costs non-NULL and gives no denominator. | Leave it and state the limit. Logs owns the tokens. The usage row owns them. | Run a count first, with the stricter query below, on a machine with real traffic. The VM has too few requests. |
| C-4, F-PRICE-31 | A price with only input or only output? | `resolveRequestPrice` uses a user price only when both halves are set (read, `pricing-service.ts:164-167`). The config parser and the deep-link parser accept any subset of the six fields (read, `packages/core/src/config/config.ts:1710-1732`). | "Ignored silently" is wrong for the form: `ModelPricingFields` shows "Output price required, or this price is ignored." and a standing line that both are required, since PR 144 (read, `packages/ui/src/pages/home/components/providers.tsx:5244-5249`; run, `git log -S`). | 1. Leave it and say it in the docs. 2. Refuse in the form, which covers neither a hand-edited config nor a deep link. 3. Merge the half with the catalog's. | Leave as built and add one docs line. Not "refuse in the form". The line is in `configuration/providers.md`. |
| F-PRICE-42 | Is a row marked `unpriced` for a $0 listing ever tried again? | The sweep marks a `priced` outcome with no amount and skips marked rows (read, `packages/core/src/usage/store.ts:384`, `:351`). An offer at 0 for both sides never gets there: it is `listed-free` (read, `pricing-service.ts:618-621`, `:357-361`). The case needs one side at 0 and tokens only on that side, or a request that states only a total. On live models.dev 1 offer has input 0 and output above 0, and 74 have output 0, which are embedding-style models (run). | The row's "a model a catalog lists at $0" is close to empty. The row does not name the wider case: a model no catalog lists at request time gets the same mark at write time and is never retried either, since before PR 203 (read, `pricing-service.ts:184`, `store.ts:247`). models.dev added 952 priced offers since the bundled catalog of 2026-11-17 (run). | 1. One mark. 2. Retry every marked row after each catalog reload. 3. Two marks, where only a not-in-catalog row is retried. | Keep one mark for the $0 case. The wider case is retried after a catalog reload, as its own task, drafted separately. |

Vendor facts for C-1 (fetched, 2026-11-28):

- OpenAI lists Standard, Batch, Flex, Fast and Ultrafast. Fast is 2x on the three flagships checked, Flex is 0.5x, and regional endpoints add 10% (https://developers.openai.com/api/docs/pricing). The response's `service_tier` names the tier used, and a downgraded request returns `default` (https://developers.openai.com/api/docs/guides/priority-processing).
- Anthropic's `usage.speed` is `fast` or `standard`, and every listed fast price is exactly 2x (https://platform.claude.com/docs/en/build-with-claude/fast-mode, https://platform.claude.com/docs/en/about-claude/pricing). Service tiers are marked legacy and are a capacity commitment, not a per-token premium (https://platform.claude.com/docs/en/api/service-tiers).
- Google's serving tier comes back only in the `x-gemini-service-tier` response header (https://aistudio.google.com/docs/priority-inference). Leaving Google out of C3 holds: nobody has shown the gateway passes that header on.

Stale anchors in C3's text (read):

- `costBasisFor` is at `contracts/app.ts:2321-2329`.
- `usage/store.ts`, after PR 203: `UsageNumbers` :51, `record` :209-304, `CREATE TABLE` :550, `backfillFromAttachedRequestLog` :644, `usageSchemaColumns` :736, `ensureUsageSchema` :738, `toStoredUsageEvent` :999, `usageTotalsSelect` :1034-1038, `readRecentRequestRows` :1201.
- `request-log-store.ts`, after PR 202: `updateFromRawTrace` :830, `CREATE TABLE` :1435, the `addColumn` list :4625-4682, `toRequestLogEntry` :5326.
- Still exact: `response-usage.ts:87-176`, `shared/usage.ts:203`, `network-logs.tsx:1053`, the docs row at `overview.md:127`.

The stricter count for C-3. It was not run and not tested on a synthetic database: *Tested 2026-12-01 UTC on planted rows and wrong: it misses a request that used a fallback and counts a missing cost as $0. Use the query in section 8.1 of [`2026-11-30-open-items-research.md`](2026-11-30-open-items-research.md).*

```sh
sqlite3 -readonly <data folder>/usage.sqlite "ATTACH '<data folder>/request-logs.sqlite' AS l; SELECT count(*) AS pairs, sum(u.input_tokens<>r.input_tokens OR u.output_tokens<>r.output_tokens OR u.cache_read_tokens<>r.cache_read_tokens OR u.cache_write_tokens<>r.cache_write_tokens) AS token_diff, sum(abs(coalesce(u.cost_usd,0)-coalesce(r.cost_usd,0))>1e-9) AS cost_diff, sum(abs(coalesce(u.cost_usd,0)-coalesce(r.cost_usd,0))) AS usd FROM usage_events u JOIN l.request_logs r ON r.request_id=u.request_id WHERE u.request_id<>'' AND r.gateway_final_attempt=1;"
```

Zero or a trivial `usd` means leave it. Otherwise Logs owns the tokens, as the plan says. Whether `usage_events.request_id` is unique was not checked.

Not verified for pricing: that the gateway keeps `service_tier` and `usage.speed` end to end, whether GPT-6.x responses say `fast` or `priority`, the reseller's own page for the four grok offers, and whether Logs accepts a later price for a row it holds as `unpriced`.

## The fork and the label: D-1 to D-5 and G-3

| Gate | Question | Verified | What the plan had wrong | Options | His answer |
|---|---|---|---|---|---|
| D-1, F-LABEL-8 | May a key's name name the agent? | `inferAgentKind` tries headers, the body and Claude Code session markers before the client label (read, `request-log-store.ts:2151`, `:2187`). Profile keys are named `Profile: <profile name>` (read, `api-key.ts:97`). The key's name is already the row's client in Logs, so nothing new is exposed. | A little wider than the plan says: `inferAgentFromText` matches `zcode`, `opencode`, `workbuddy` and `claude code` as substrings and `grok`, `kimi`, `kilo` and `codex` as whole words, so a key named `grok-test` used by a script counts as Grok in Agent Analysis (read). | Keep. Only `profile:` keys. Never. | Keep. |
| D-2, F-LOGS-1 | Start the fork branch `refusal-reason`? | Every file, function and line PR D2 names matches the fork at `d35913c`, and `npx vitest run` there gave 1018 passed and 7 skipped (run). Upstream's latest npm release is 1.0.21 of 2026-09-08 and nothing there overlaps (fetched). A bundle of the fork head passes the three checks of `tests/architecture/gateway-bundle-fetch.test.mjs`, with 8 `fetch(` sites (run). | D3 Step 5 says the wire test pins the `beforeAuth failed:` prefix "near 330". It is at line 391. D2.2 covers the two HTTP senders only (see the findings below). | Start it or not. | Yes, local only, in progress. |
| D-3 to D-5 | Push the branch, merge into `llmr`, tag `v1.0.22-llmr.5`? | `ci.yml` runs on a push to `llmr` and on pull requests, so a push of `refusal-reason` starts nothing. `release.yml` runs on a `v*` tag (read). | Nothing. | | Not answered. Each still needs his word. |
| G-3, F-GATEWAY-1 | When is `llmr.5` tagged? | His answer of 2026-11-28 is in the plan's header note and in the register row: with PR D2, in the release after 9.2.0. | The Phase G table listed it as open. | | Already answered. Not asked again. |

What clients read from a failure body (fetched, each SDK's `error.ts` or `_exceptions.py` on GitHub):

- The OpenAI Node and Python SDKs unwrap `body.error` and read `message`, `code`, `param` and `type`. D2's `error.message` and `error.code` match them.
- The Anthropic TypeScript SDK reads `error.type` and `error.details.error_code`. The fork's failure bodies set neither, and D2 puts its code at `error.details.code`. The Anthropic Python SDK was not fetched.

## Profiles and routing: E-1 to E-4

The researcher ran nine experiments in a temp home, from a scratch copy of `profile-service.test.mjs` bundled outside the repo. One failed on its own fixture, not on product code.

| Gate | Question | Verified | What the plan had wrong | Options | His answer |
|---|---|---|---|---|---|
| E-1, F-CODEX-10 | Say in the docs that a user's own `[model_providers.<id>]` table is set aside? | The apply removes every table of the profile's id and its child tables, whoever wrote it, and the restore appends the snapshot's tables when the file has none of that name (read, `packages/core/src/profiles/service.ts:1558`, `codex-config-strip.ts:36-39`, `:216-234`, `:326-332`). Untouched, the round trip is byte for byte. With a user edit during the takeover, the restore keeps the edit and appends the user's tables at the end of the file (run). If the user writes the table back while the profile is on, the file has two headers of one name, which Codex cannot load, the next apply removes both, and the restore brings back a mix of the newer table and the old child table (run). Only a System default profile touches the user's file (read, `service.ts:1516-1517`). | Nothing. | (a) A docs sentence. (b) Refuse, as the headerless case does. (c) Nothing. (d) Say it in the apply status. | One docs sentence. It is in `configuration/profiles.md`, and it says not to write the table back while the profile is on. |
| E-2, F-RESTORE-6 | The ZCode sweep. | A scope `llmr` ZCode profile over a user `cli/config.json`: each save reports "managed by LLMR", then the sweep removes LLMR's provider. The file keeps the user's content plus a `$schema` key and gains one backup per save (run). | The plan's `profile-service.test.mjs:8106` is `:8313`. | | Not a question. He deferred it on 2026-11-27: "our testing will focus on claude code for now - defer this for future testing/followup". |
| E-3, F-RESTORE-9 | Should a config file the user deleted stay deleted? | With no live file and a snapshot, `restoreGlobalConfigFileContent` writes the snapshot, and nothing removes `<file>.llmr-original` after a finished restore (read, `service.ts:4245-4266`). Original exists, apply, restore, the user deletes the file, sweep: the file came back for OpenCode, Kilo, Pi, ZCode and Codex (run). For OpenCode, a file changed after the restore and then deleted came back as the pre-takeover original, not the later content (run). | The row and the plan leave Codex out. The test at `profile-service.test.mjs:6381` covers only a config LLMR created. The plan recommended leaving it, while his older decisions lean the other way: V-17 of 2026-11-21 ends "The file stays absent." (`plans/completed/2026-11-21-v8-clean-vm-fixes.md:44`). | (a) Leave the code. (b) A missing file with no takeover in progress is the user's choice. (c) Remove the original once a restore finishes. Neither (b) nor (c) was prototyped. | Fix it, so a config file the user deleted stays deleted. A task is drafted separately. |
| E-4, F-GATEWAY-16 | Hide the Claude login provider as a routing target? | A request that lands on the login provider through a rule, a fallback or a virtual model is refused, so hiding it removes no working setup (inferred from two branches read at `gateway/features/claude-login-pass-through.ts:51-70` and `core-runtime/local-agent-auth-provider-hook.ts:186-190`). | "One filter in `routing.tsx`" covers only the two fallback pickers. A rule's target is a typed text field with no picker (read, `packages/ui/src/pages/home/components/routing.tsx:637-666`). The fallback pickers and every virtual model picker take their list from `createRouteModelOptions` (read, `shared/providers.ts:199-211`, `components/virtual-models.tsx:294`). The ToolHub model picker is unfiltered too (read, `components/settings.tsx:738-741`). | (a) The plan's filter. (a2) Filter inside `createRouteModelOptions`, plus a warning on a typed rule target. (b) A line in `routing.md`. (c) Leave it. | (a2): the filter inside `createRouteModelOptions` plus a warning on a typed rule target. A task is drafted separately. |

Not verified for profiles: Kilo's and ZCode's behaviour with no config file, Claude Code and Workbuddy in E-3, and any UI render.

## Repository settings: F-1 and G-5

| Gate | Question | Verified | What the plan had wrong | Options | His answer |
|---|---|---|---|---|---|
| F-1 | Keep Renovate's Monday schedule with a 7-day age? | Security updates ignore the schedule and the age (fetched, https://docs.renovatebot.com/configuration-options/ and https://docs.renovatebot.com/key-concepts/minimum-release-age/). A tick on the dashboard, issue 188, overrides the age (read, Renovate's own text in the issue). The Renovate configs of his other repositories, which he asked to follow on 2026-11-28, use the same two settings (the researcher's check). | The worst case is about 13.7 days, not 14. "Every weekday" would be 7 to about 9.7 days, not 7 to 8. | Keep both. Monday and Thursday. Weekdays. Monday with 3 days. | Keep both. |
| G-5, SHA pinning | Require actions pinned to a full commit? | 42 `uses:` lines across five workflows, all pinned to 40 hex characters, and each of the 10 pins equals the commit its version comment resolves to upstream (run). The one composite action, `withastro/action`, and the composite it calls are pinned all the way down (run, each `action.yml` through `gh api`). An unpinned action inside a pinned composite is blocked (fetched, one third-party test, https://dev.classmethod.jp/en/articles/github-actions-require-sha-pinning/). | 42 lines, not 39. The setting does reach nested actions, where the plan says "may". It checks the form of a pin, not which repository the commit came from. | On. On with a workflow lockfile, which Renovate is not documented to update. Off. | On, and applied on 2026-11-28. |
| G-5, squash-only | Allow only squash merges? | Every PR since PR 14 is a single-parent commit. The release script pushes to `main` and merges no PR (run and read, `scripts/release.mjs:128`). A ruleset-level rule would be worse: it sits inside "require a pull request", which every docs push and the release push would have to bypass (fetched, GitHub's ruleset docs). | Nothing. | | On, and applied on 2026-11-28. |
| G-5, security fixes | Who raises them? | `renovate.json` has `vulnerabilityAlerts.enabled: true` (read, lines 9 to 11). | Task G1.6 said it was off and that nobody raises them. | | Settled. Renovate raises them. |

Read back by the recorder on 2026-11-28 (run, `gh api`): `repos/jrmatherly/llm-router/actions/permissions` answers `"sha_pinning_required":true`, and the repository answers `allow_merge_commit` `false`, `allow_rebase_merge` `false` and `allow_squash_merge` `true`. The manual Docs run started as the proof, run `46222717740` at `487592a3`, ended with `📚 Build` and `🚀 Deploy` both `success`, so the pinned composite action passed under the setting. The next Tests run under the setting has not been read.

## Not decided: findings for his later review

Each has a row in the register, [`../../plans/completed/2026-11-27-open-findings.md`](../../plans/completed/2026-11-27-open-findings.md).

| Row | Finding | Evidence |
|---|---|---|
| F-LOGS-22 | The context-limit translation could ride `llmr.5` as a third commit on `refusal-reason`: a port of `finalAttemptContextLimitMessage` and its helpers, about 80 lines of pure functions with their tests. Shipped later it costs a second fork release. | read, `gateway/http/error-detail.ts:135-211`. The row says "designed first". |
| F-LOGS-24 | D2 covers the two HTTP senders only. The fork's `websocket.ts` builds the same hook-failure messages at lines 148, 268, 315, 382, 1129 and 1166, and `routes.ts:387` has a plugin HTTP route failure. None gets `error.code`. | read, in the fork at `d35913c`. Whether a profile refusal reaches a client over the WebSocket path was not traced. |
| F-PRICE-44 | A fast, priority or flex request could be priced, not only marked: OpenAI and Google from LiteLLM's per-tier fields, Anthropic fast at 2x. It touches `addCatalogEntry`, the stored price and both re-pricing paths, and the 2x would be a hard-coded vendor fact. | run for the catalog counts, fetched for the 2x, inferred for the size |
| F-GATEWAY-30 | The fork's failure bodies carry no `error.type`, and D2's code is at `error.details.code`, not the `error.details.error_code` the Anthropic SDK reads. | fetched for the SDK, read for the fork |
| F-TEST-61 | Immutable releases are off, and the desktop artifacts carry no build attestation. The Release workflow already drafts, uploads and then publishes, the order the setting needs. | run, `gh api repos/jrmatherly/llm-router/immutable-releases`; fetched for what the setting does |
| F-TEST-62 | Code scanning is not configured. Default setup offers the `actions` language. | run, `gh api .../code-scanning/default-setup` |
| F-TEST-63 | Release builds restore caches a `main` run wrote: `release.yml` uses `cache: npm` five times and `docker-release.yml` uses `cache-from: type=gha`. | read. The weakness is inferred and no exploit was shown. |
| F-DOCS-4 | Two docs lines look stale. `configuration/agents/codex.md:98` says LLMR writes a table Codex cannot combine with a headerless provider, and the apply now refuses and leaves the file. `configuration/profiles.md`, the Codex bullet under "Restore original settings", says edits made after the takeover are only in the backup, and the E-1 run kept them in the restored file. | read for the first, at `service.ts:767-776`; run for the second |

Also seen and given no row: fork PR approval is `first_time_contributors`, of low value while the repository holds no secrets outside the `release` environment (run). Upstream `main` has one commit the fork lacks, `a5556dc`, which is a matter for the upstream review (fetched). The claim that Claude Code prints only `error.message` for a single-layout refusal rests on an earlier run that this research could not repeat.

## Method and limits

- The pricing, fork and settings research changed nothing: reads, `gh api` GETs, public fetches, the fork's own test suite and one bundle written outside both repos. The profiles research ran its experiments in a temp home with `HOME` pointed at a scratch folder.
- His earlier answers were searched in his own typed messages and question answers of this project. Transcripts of other projects were not searched.
- No app was started, no window was looked at, and no real app data was read.

## Second round: PR GF2, PR GF3 and three reviews (2026-11-28)

Done later the same day, at `main` `80f8a18d`, after [`../../plans/completed/2026-11-28-gate-followups.md`](../../plans/completed/2026-11-28-gate-followups.md) was drafted and audited. One researcher took the two questions the plan left open, one reviewer read the fork branch `refusal-reason`, and two reviewers took PR 213 at `e74fdd0c`. Each claim keeps its label, and the recorder repeated no run unless a line says so. He was shown the recommendations for PR GF3 and PR GF2 and said "Yes, as recommended". The push of the fork branch and the third refusal sender were not put to him.

### PR GF3: which rows carry the mark

The question: the plan keeps `unpriced` for "not listed" and retries those rows, and gives the new name `no-amount` to "no amount". Should it be the other way round, so that rows marked before the PR are never read again?

| # | Fact | Label |
|---|---|---|
| 1 | The mark is written at request time since v8.1.0 (PR 144, 2026-11-22). Before that a row with no price held an empty `cost_source`. | read, `git show` of `packages/core/src/usage/store.ts` at `v8.0.1`, `v8.1.0` and `v9.0.0` |
| 2 | The sweep writes the mark for "not listed" since v9.1.0 (PR 176). | read |
| 3 | In v9.1.0 a row whose price gives no amount is never marked. It keeps the empty source. The no-amount mark exists only on unreleased `main`, since PR 203. | run, a store built at the `v9.1.0` tag |
| 4 | So a 9.1.0 user's `unpriced` rows are all "not listed", and the oldest dates from 2026-11-22. | inferred from 1 to 3 |
| 5 | `main` never retries those rows. The plan's prototype prices them after one catalog version change, a 60-day-old one included, and does not read them again on a third version. | run, a database written by 9.1.0 and opened by both |
| 6 | `main` already prices a waiting row with an empty source at any age, at today's catalog: a 30-day-old row that 9.1.0's 7-day window had given up was priced on the first read. PR 203 did that on purpose. | run and read |
| 7 | Nothing marks a late price. No column records when a row was priced, and Logs shows the same "LiteLLM list price" label either way. | read, `contracts/app.ts:2321`, `packages/ui/src/pages/home/shared/usage.ts:192` |
| 8 | Usage rows live 90 days, pruned once a day, with no row cap. Logs rows live 7 days by default, 1 to 90. | read, `usage/store.ts:165` and `:634`, `request-log-limits.ts` |

The plan's fourth test, "an old mark on a row whose price gives no amount", covers a state only a database written by unreleased `main` can hold.

The retry's cost with the real price rule (run, one machine, warm, one run per row; the real LiteLLM and models.dev catalogs from a saved copy, OpenRouter a one-entry stand-in, which is one map lookup). `resolveRequestPrice` alone: 5 to 7 µs a call over 3,000 distinct names, listed or not, over five rounds; 14 µs for the 50 bare names with the most offers, up to 134; 4.8 µs repeated over 20 models.

| Marked rows | Rows in the table | Outcome | Retry finished after | Longest event-loop stall |
|---|---|---|---|---|
| 20,000 | 200,000 | still unlisted, nothing written | 447 ms | 33 ms |
| 20,000 | 200,000 | now listed, 19,810 priced and sent | 537 ms | 37 ms |
| 100,000 | 500,000 | still unlisted | 1.8 s | 59 ms |

The stall includes the stats read itself, about 20 to 50 ms at these sizes. The drafter's 77 to 102 ms came from a resolver that answers at once and a table of marked rows only.

A late price can be wrong in one way: it is today's list price applied to an older request, with no mark. `main` already does that for a waiting row of any age (facts 6 and 7), so the retry adds no new kind of error. It widens it from rows that waited for a catalog to rows no catalog listed.

| Option | A 9.1.0 user's `unpriced` rows | The research's verdict |
|---|---|---|
| A. The plan as drafted | each retried once per catalog version | Recommended: it matches what the mark has meant in every release |
| B. A new name for "not listed", the old mark final | never priced | It leaves unfixed exactly the rows he approved fixing, for no saving |
| C. A cut-off by age, 7 or 30 days | only the recent ones retried | Against PR 203's "any age", and 90 days is already the bound |
| D. Retry only rows newer than the previous load | one chance each | Wrong for the real case: a model is often listed days later |
| E. A third state for old rows | as B | No consumers yet, nothing to protect |

**His answer:** A. One change before it is built: the store remembers the catalog version after a failed or refused retry too. The plan's revision has it, prototyped by the reviser on `e74fdd0c` and not audited by a second model: the audit's two probes, which had measured 50 resolves on each of four reads and four sweeps with four warnings, gave 50, 0, 0 and 0 and one sweep with one warning (run, the reviser's).

Two things that hold under A. Every app start retries the marked rows once, because the store's first version is empty. And a late-priced row older than the Logs retention has no Logs row, so its price waits in `request_log_pending_prices` until that table's own expiry (read, `request-log-store.ts:1721`, `:6147`), as `main` does for waiting rows.

### PR GF2: what a target on the Claude login provider does

**No rule and no fallback reaches the login provider with a request that works** (run). A request that carries the login is routed straight to the provider before any rule runs. A request that reaches the rules carries no login and is refused. So the plan's reason for not blocking the save, "a rule that matches only that profile's requests is a valid rule", was false.

The eight wire runs: a real gateway child under the test harness's isolated home, with a stub upstream (run, the researcher's, at `80f8a18d`). The last column is the same scenario with the 19-line prototype of a check in core's routing compile (run, the researcher's; both logs read by the recorder).

| # | Setup | Result on `main` | With the prototype |
|---|---|---|---|
| 1 | A rule rewrites the model to `Claude Code API/claude-sonnet-5` | 400. The Logs row names provider "Claude Code API" and route reason `rule:<rule id>` | 200, the rule is off and the request takes its normal route |
| 2 | The same rule, the provider written by its id, `claude-code-api/...` | 400, the same | 200 |
| 3 | The same rule, a bare `claude-sonnet-5` that only the login provider lists | 400, and the Logs row shows provider "unknown" | 200 |
| 4 | A fallback target on the login provider, the first provider answers 500 | 400 after a 1 s retry delay, both attempts listed | 500, the failing provider's own, with no delay |
| 5 | A rule to the login provider, with a working provider in the fallback chain | 200 after a 1 s delay on every request. The rule never applies and nothing says so | 200, no delay |
| 6 | A request from a Claude Code profile in login mode, a matching rule present | 200, the rule is bypassed and the upstream gets the login | 200, the same |
| 7 | A login-profile request pinned to another provider, which a rule sends to the login provider | 400 | 200 |
| 8 | A plain key asks for the login provider's model directly | 400 | 400, the same: no rule or fallback is involved |

The client's top-level message cuts the refusal in the middle of a sentence: `...this request carried none. S Requested model: Provider/native.` The remedy survives only in `error.attempts[]`. The cap is in `gateway/http/error-detail.ts`. It is register row F-LOGS-25.

| Item | Confirmed | Fix size | The research's recommendation | His answer |
|---|---|---|---|---|
| The ToolHub model picker | Yes (read, `components/settings.tsx:738`, fed `providers` unfiltered). A pick stores the provider's address, the placeholder key and the model, not a route, so ToolHub's model call cannot work, and ToolHub then falls back to local matching silently or fails when that finds nothing (read, `toolhub-mcp.ts:485`; not run) | Small | Fold into GF2 | Yes. It is Task GF2.3 |
| A saved fallback target and a script rule's returned model get no warning | Yes (read) | Small each in the UI, and covered whole by the core check | Its own task, with the core check | The core check, F-GATEWAY-31 |
| The warning matches the provider's name only | Yes, and wider than the plan said: core resolves a target by name, id, the `provider` field, the runtime id and a bare model id (read, `routing/model-registry.ts:25`, `:242`; run for the id and the bare model) | Not fixable well in the UI: core's resolver cannot go into the browser bundle | Leave it in GF2 as a stated limit | A stated limit |
| Warn, not block | Yes | Small | Do not block, as the profile form warns and does not block (`components/profiles.tsx:935`), and correct the plan's text and the warning | Warn, with the corrected text |
| A check in core's routing compile | Prototyped (run, 19 lines in `routing/config-compiler.ts`, kept outside the repo) | Small to medium: a diagnostic code of its own and tests. A script rule's result has the same seam (`route-script-result.ts:78`, read, not prototyped), and a virtual model's base model is compiled elsewhere (`core-runtime/config-compiler.ts:427`) | Its own task after GF2 | Yes, as a register row, not as plan text |
| Name the rule in the refusal | The Logs row carries `rule:<id>` and the client message does not | Small, in `error-detail.ts` | Leave it as a finding | In F-LOGS-25 |

A rule the core check switches off is silent: the compiler's diagnostics reach only a Logs row's route trace, and `getRouteDiagnostics()` has no caller. `ModelSelector`'s other callers are the nine pickers of the profile form, which list the login provider on purpose.

Not verified by this research: the ToolHub path was read and not run; a virtual model whose base model is the login provider was not run; the existing routing unit tests were not run against the prototype, which keeps its list in module state; whether a profile's route rules are edited through the same dialog as the global ones (the plan's audit read that they are, with the profile's own provider list); whether a deep link can write a rule; all timings are one machine.

### The fork branch `refusal-reason` (`ffdcc53`, `5a98b6b` on `d35913c`), reviewed before a push

| Action | The reviewer's verdict | Why | Label |
|---|---|---|---|
| Push the branch as it is | Push | A branch push starts no workflow. Typecheck and the four touched test files pass, 270 tests. The commits hold no secrets, private paths or personal data | run for the tests and the commit scan, read for the workflows |
| Open a PR into `llmr`, or merge | Push after a change | One refusal sender still lacks `error.code`, small enough to fold in now. Register row F-GATEWAY-32 | read |
| Tag a release and move LLM Router to it | Hold until LLM Router changes | Through LLM Router's pipeline the summary is printed twice in nearly every aggregate error. Task D3.1 of the program plan is the fix and lands with the bump | run, both functions under Node 24 |

None of the three is answered. Each push, merge and tag is still his word (GATEs D-3 to D-5).

What else the review found:

- **The summary is a line-for-line port** of `gateway/http/error-detail.ts:213-328`, with the same limits: 200 characters a message, 8 attempts, 100 characters a provider or model label (read and run). Neither copy redacts anything: an API key a provider echoes in its error text goes through word for word (run). The longest summary is 2,549 characters (run). The body already carried the same text in `attempts[].message` and `details`, so what is new is only that a client or log that prints `error.message` alone now shows it (read). Register row F-GATEWAY-33. The fork has 2 tests of it, and LLM Router's tests of the caps, of non-primitive fields, of the SSE `raw` field and of the generic fallback were not ported.
- **`gatewayPluginFailureCode`** gives `{}` for a non-object, `null`, an array and a non-string code. A very long or empty string code passes through (read).
- **No source in either repo matches the old bare sentence** (read). LLM Router's test fixtures still use it and model the old gateway, so they pass.
- **What a push starts** (read, GET requests only). The fork is public, default branch `llmr`, with no rulesets and no protection on `llmr`. A branch push runs no workflow and fires the repository's one webhook. Opening a PR runs `ci.yml`. A merge into `llmr` runs it again. A `v*` tag runs `release.yml`, which creates a release. The installed apps could not be listed (403).
- **The WebSocket close hang** (run, a scratch worktree, `ws` 8.21.0). A refusal whose reason is 118 bytes closes with 1008. One whose reason would be 167 bytes leaves the client with `open` and nothing after it for the 4 s the test watched. It predates the branch. The mechanism and what can reach it are in register row F-LOGS-24.
- **F-LOGS-22 as a third commit, sized and not built:** about 85 lines of source, both `buildFallbackErrorPayload` call sites, and 4 tests to port, about 120 lines.

Not checked by the review: the installed apps, whether the gateway has an option that hides `attempts` in a public deployment, Codex's default for `supports_websockets`, the fork's full test suite (the 4 touched files and `typecheck:all` were run), and whether the half-closed socket ever times out.

### PR 213 at `e74fdd0c`: two reviews

- **A review of its failure paths** (read, with one probe test run from an export of the head). Its one important finding: in the single layout the Logs row gets the tier late from a raw trace and the usage row never does, so Logs and the totals disagree on one request, and the gateway drops the tier from every translated reply, streamed or not (run for the probe, read for the gateway bundle by string search). It went to the PR's fix round, and the PR merged the same day as `0e00c698`. Whether the merge closes it was not checked by the recorder. Its minor findings are register rows F-PRICE-45 and F-PRICE-46. Sound by its read: the compatibility layout, the migration, old rows in the totals. One copy note: the "at the standard rate" suffix is added to every source with an estimate basis, a gateway-billed one included.
- **A review by mutation** (run): 33 mutants, each run alone. The report's headline is 30 of 33 killed by the PR's tests and the existing suite, and its table marks five as survived, so the two do not add up. Three of the five are Logs-side reads in `request-log-store.ts` that it calls important: `analyze()`, `readRequestLogById`, and the tier passed to `costBasisFor` in `toRequestLogEntry`. A smallest killing test for each was run. They went to the fix round, whose merge holds a test that reads the tier from `getDetail` (read, the recorder's; the other two were not looked for), and the split they show in `expandedLogEntry` is register row F-LOGS-26. The other two swap or drop the fallback between `response.service_tier` and `payload.service_tier`, and it calls them probably equivalent. One more mutant, the Logs migration line, is killed only by older upgrade tests and not by the PR's own files.
