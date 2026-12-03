# Claude Apps Gateway Management, Phase 4b Implementation Plan

> **Status, 2026-12-03 UTC: accepted, nothing built.** The owner gave the word to start phase 4b ("Yes, start 4b"). The measurement below ran the same day, and one audit on another model is applied. He accepted all five picks as recommended ("Accept all five"). The build starts on his word.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** For a gateway LLM Router runs, the Apps gateway page shows what the gateway itself recorded: who signed in, which requests it served, what it refused and which caps were changed, each with its time and the person.

**Architecture:** One PR. The gateway already writes one JSON line per audit event into `gateway.log`, which phase 4a keeps. A new read parses the newest events out of that file on demand, behind one new RPC method, and a new Activity section shows them. Nothing is stored and nothing runs in the background.

**Tech Stack:** TypeScript, React, `node:test` with `node:assert/strict`.

**Spec:** [`../specs/2026-11-24-claude-apps-gateway-management.md`](../specs/2026-11-24-claude-apps-gateway-management.md). Gap G-10 and the "Build order" row for phase 4b come from it. Read "Owner's decisions" (D-1 to D-6), the Activity row of "One page, sections by capability" and "Constraints carried into every plan" before you start. A line here that contradicts one of the owner's decisions is wrong.

**Evidence status.** The gateway's log lines were measured on 2026-12-03 UTC on macOS against `claude gateway` 2.1.335, with Postgres and Dex in containers, a mock upstream and a scratch home. What ran and what it showed is in [`../research/2026-12-03-apps-gateway-phase-4b/README.md`](../research/2026-12-03-apps-gateway-phase-4b/README.md). The logs and scripts are in `private/research/2026-12-03-apps-gateway-phase-4b/` (git-ignored). The code this plan names was read in `main` at `bc541e87`. Nothing was run on Linux. No production code was written.

**Audit, 2026-12-03 UTC.** A reviewer on another model checked the draft against the code and the saved logs, recounted the lines, reran the read timings and read the event emitters in the 2.1.335 binary as text. It found 4 wrong, 9 missing, 5 unclear and 4 minor points, and all are applied here. The author rechecked the four that changed a task against the code (the two functions with one name, the supervisor test that assumes 1 MiB, how `rpcHandlers` is checked, and that the log is cut only while a supervisor holds the gateway) and each held. It tried to overturn the four picks of the draft and none fell. The fifth pick came out of it. Not checked by the audit: the search for secrets in the logs, Linux, the page in a browser. Its findings and what was done with each are in [`plan-audit.md`](../research/2026-12-03-apps-gateway-phase-4b/plan-audit.md).

## Facts this plan rests on

| Fact | How it is known |
|---|---|
| Every line the gateway writes is one JSON object, on stderr. An audit line has `ts` and `evt`. Every other line has exactly `severity`, `time` and `message`. | Measured: 124 of 124 lines in three logs, recounted by the author and by the audit. |
| One request that succeeds writes one `inference` line: `request_id`, `sub`, `email`, `path`, `model`, `upstream`, `upstream_request_id`, `upstream_cloud_request_id`, `status`, `ms`. It is 335 or 336 bytes, and 361 with a `billing_group`. | Measured, four lines. |
| A sign-in that succeeds writes `device.authorize`, `device.verify` and `session.mint`. `session.mint` carries the `sub`, the e-mail and the client address. | Measured. |
| `spend.metered`, the line with tokens and cents per request, is written only when the config sets `admin.billing_group_tag`. The config LLM Router renders does not set it. | Measured both ways: two requests without the tag wrote none, two with it wrote one each. The audit found the guard in the binary. |
| No secret appears in the log. | Measured by the delegate: thirteen values searched for in every log, none found. Not repeated by the author or the audit, because the values were not kept. |
| The events carry e-mail addresses and client addresses, and no name and no group list. | Measured, and the audit's read of the emitters in the binary. |
| `gateway.log` holds stdout and stderr of the gateway and is opened for append with mode 0600. It is cut to its newer half when it passes 1 MiB, at each spawn and once a minute while a supervisor in this process holds the gateway. With no supervisor holding it (a server started with `--no-gateway`, or a gateway left running after its LLM Router quit), nothing cuts it. | `spawnAppsGateway` and `trimAppsGatewayLog` in `supervisor/gateway-process.ts:63-103`. The timer is set in `watch()`, `supervisor.ts:182`, and the cut at spawn is `supervisor.ts:263`. `logTrimMs: 60_000`. |
| At 336 bytes a request, a log between half its cap and its cap holds the newest 1,560 to 3,120 requests at 1 MiB, and 12,483 to 24,966 at 8 MiB. | Arithmetic. |
| Reading a log of `inference` lines, splitting it and parsing the newest 200 events takes a median of 0.6 ms at 1 MiB and 4.2 ms at 8 MiB. A walk of the whole file with the secrets hidden in the whole text took 2.6 ms and 19.2 ms. | The first pair run by the author, 7 times each. The second by the audit. |
| The Process section reads the whole file, takes its last 40 lines and hides each secret's value in them. When the active version or a secret cannot be read, it shows no line and says so. | `readAppsGatewayLogTail` and `hideAppsGatewaySecrets` in `gateway-process.ts:105-146`, `readAppsGatewayProcess` in `supervisor/registry.ts:213-234`. |
| For a secret that is a URL, the hide also replaces the URL's password on its own, wherever it appears. The harness's Postgres password is `pw`. | `hiddenStrings`, `gateway-process.ts:111-123`. `docker/claude-apps-gateway/compose.yaml:6`. |
| The Process read needs no supervisor in the process and no running gateway. It reads the record, the version and the file. | `readAppsGatewayProcess`. |
| An RPC method exists in seven places. `rpcHandlers` is a `Record<string, RpcHandler>`, so the type check does not catch a missing handler. `tests/architecture/web-rpc-contract.test.mjs` does. | `getAppsGatewayProcess` at `contracts/ipc-channels.ts:21`, `web/management-server.ts:369, 445`, `electron/src/main/ipc.ts:305`, `preload.ts:176`, `ui/src/types/electron.d.ts:154`, `ui/src/web-client-bridge.ts:195`, with its types in `contracts/app.ts:1940-1941`. |
| The page mounts the Process panel for an owned gateway only, and re-reads it when the `reads` counter changes. Check again raises the counter. A Start or a Stop does not. | `ui/src/pages/home/components/apps-gateway.tsx:98, 338-350`, `apps-gateway-process.tsx:128-135`. |
| The page already has words for money and for a cap's scope: `formatCents` and `appsGatewayScopeLabel`. | `ui/src/pages/home/shared/apps-gateway-admin.ts:21, 86`. |

Not measured, and each is a step of Task 3: the lines a gateway writes when LLM Router's supervisor starts it, and the section in a browser.

## Picks, accepted by the owner

No run could settle these. The owner accepted every recommended option on 2026-12-03 UTC, and the tasks are written for them. Where a step says "with P-2 accepted" or "with P-3 accepted", it is.

| # | Pick | Accepted | The other option | Why |
|---|---|---|---|---|
| P-1 | Where Activity reads from. | The log file, on each read. No table, no background reader. The section says how far back the log reaches. | A reader that copies events into LLM Router's database, for history beyond the log, search and counts. | The file is already kept, survives LLM Router and reads in a few milliseconds. A store needs a tail position that survives the log being cut, a retention rule, and a second place that holds e-mail and client addresses. Nothing asked for more history yet, and O-6 (the telemetry relay) is the recorded route to a longer one. |
| P-2 | How much the log keeps. Today 1 MiB, which is the newest 1,560 to 3,120 requests. | 8 MiB: the newest 12,483 to 24,966 requests. | Stay at 1 MiB. | At one request a second, 1 MiB reaches back 26 to 52 minutes, and a sign-in or a refusal scrolls out with the requests. That rate is an example, not a measurement of any team. The cost is 8 MiB of disk per gateway, a read of up to 19 ms, and a 4 MiB buffer for an instant when the log is cut. |
| P-3 | What the Process section's log shows once Activity exists. | The gateway's ordinary lines only (boot, warnings, errors). The audit lines move to Activity. | Leave it as the last 40 lines of everything. | With requests flowing, the last 40 lines are 40 `inference` lines, and the warning that explains a failure is not among them. |
| P-4 | Cost per request. The gateway writes it only when `admin.billing_group_tag` is set. | Not in this phase. Activity shows `spend.metered` lines when a gateway writes them, and LLM Router's config stays as it is. | Have LLM Router set the tag in the config it renders. | The tag does more than write the line. The audit's read of the binary found it also puts a claim in each person's session token, which makes Claude Code send a tag with each request. Anthropic's pages do not describe that, and the spec's last constraint keeps such behaviour out. A change to the rendered config also belongs to phase 5, which owns versions. Spend per person is already in Spend and People. |
| P-5 | Who may see Activity. It shows each person's e-mail and the address they connected from. | Whoever can open the page, with no gateway sign-in. | Only an admin of the gateway, as People is. | The spec's table gives Activity no credential requirement, where Spend, Caps, Audit and People need one. The Process log already shows these same lines, raw, to whoever can open the page. And with a gateway that can sign no one in, the refusals in Activity are what explains why, so a gate would hide them when they are needed. Against it: People shows the same e-mails only to an admin. |

## Decided already, and not open here

- **Remote gateways get no Activity section.** The only source is the log of a gateway LLM Router runs (G-10, O-6).
- **Secrets.** Every secret's value is hidden before an event leaves the server, and with a secret that cannot be read, nothing is shown, as in the Process log.

## The data shape

```ts
// contracts/app.ts
export type AppsGatewayActivityKind = "sign-in" | "request" | "refused" | "caps";
export type AppsGatewayActivityValue = string | number | boolean | null;
export type AppsGatewayActivityEvent = { at: string; evt: string; fields: Record<string, AppsGatewayActivityValue> };
export type AppsGatewayActivityRequest = { gatewayId: string; kind?: AppsGatewayActivityKind };
export type AppsGatewayActivity = { events: AppsGatewayActivityEvent[]; oldestAt?: string; withheld?: true };
export function appsGatewayActivityKind(event: Pick<AppsGatewayActivityEvent, "evt" | "fields">): AppsGatewayActivityKind | undefined;
```

Rules that follow from the shape:

- An event is a line that parses as a JSON object with a string `ts` and a string `evt`. `at` is `ts`, and `fields` is every other key. A value that is an object or a list is kept as its JSON text. Any other line is skipped, which covers the ordinary lines and a line broken by a cut.
- The line is parsed first, and the secrets are hidden afterwards, in each string value. Hiding them in the raw text first could rewrite a key, an event name or a time: a Postgres password of `pw` would replace those two letters wherever they stand. The Process log keeps its hide over the raw line, because it shows text.
- The read takes at most the last `cap` bytes of the file, where `cap` is the log's cap, and drops a first line that is not whole. A log nothing is cutting therefore costs no more to read than a full one. Both reads of the file use this.
- The gateway adds events often, so an event LLM Router has no words for is still shown, by its name and its fields. Nothing is dropped for being unknown.
- `events` is newest first, 200 at most. With a `kind`, the read walks back through all it read until it has 200 of that kind, so a sign-in is found behind thousands of requests.
- `oldestAt` is the `ts` of the oldest event in what was read, of any kind, found from the start. The page says "The log reaches back to" that time. It is absent when there is no event.
- `appsGatewayActivityKind` is one function in `contracts/app.ts` that the read and the page share. In order:
  1. `refused`: `auth.denied`, `access.denied`, `admin.denied`, `spend.blocked`, `desktop_bootstrap.denied`, `policy.blocked`, and any event whose `result` is a string other than `success` or `redirect`. That covers a denied or rate-limited device sign-in, a failed callback and a failed refresh.
  2. `sign-in`: the other names that start with `device.` or `session.`
  3. `request`: `inference`, `spend.metered`. An `inference` with an error status stays a request: the gateway served it and the upstream failed.
  4. `caps`: names that start with `admin.limit.`
  5. Every other name (`config.load`, `managed.serve`, `desktop_bootstrap.serve`, `access.public_client`, and any new one) has no kind and appears only when no kind is asked for.

## PR 1: the Activity section

Branch `feat/apps-gateway-activity`, from `main`. It depends on nothing unmerged. The tasks touch disjoint files except `contracts/app.ts`, which Task 1 owns, so Task 2 starts when Task 1 is committed.

### Task 1: the read and the RPC method

**Files:**
- Modify: `packages/core/src/contracts/app.ts` (the types and the function above, beside `AppsGatewayProcessView`. The file has no imports and already exports constants, so the renderer may import the function.)
- Modify: `packages/core/src/agents/claude-apps-gateway/supervisor/gateway-process.ts`
- Modify: `packages/core/src/agents/claude-apps-gateway/supervisor/registry.ts`
- Modify: `packages/core/src/contracts/ipc-channels.ts`, `packages/core/src/web/management-server.ts`, `packages/electron/src/main/ipc.ts`, `packages/electron/src/main/preload.ts`, `packages/ui/src/types/electron.d.ts`, `packages/ui/src/web-client-bridge.ts`
- Test: `packages/core/test/unit/agents/claude-apps-gateway-process.test.mjs`, `claude-apps-gateway-registry.test.mjs` and `claude-apps-gateway-supervisor.test.mjs` in the same folder, `packages/core/test/unit/web/web-management-server.test.mjs`

- [ ] **Step 1: failing tests for the parse.** In `claude-apps-gateway-process.test.mjs`, against a log written from the measured lines in the research note (the fixture uses the Dex mock user and a made-up `sub`):
  - a log of ordinary lines, audit lines and one broken first line yields only the audit lines, newest first, with `at`, `evt` and `fields`;
  - a limit of 2 yields the newest two;
  - `kind: "sign-in"` with one `session.mint` followed by 300 `inference` lines and a limit of 200 yields that one event;
  - `kind: "refused"` yields a `session.refresh` whose `result` is `fail` and a `device.deny`, and `kind: "sign-in"` yields neither;
  - an event with an unknown name is returned when no kind is asked for, and under no kind;
  - `oldestAt` is the first event's `ts`, and is absent for a file with no event and for no file;
  - a secret's value inside a field is returned as `[hidden]`;
  - with the secret `postgres://gw:pw@127.0.0.1/db` and an event that has a field named `pwd` and a value `pwned`, the event is returned with its key `pwd` intact and the value as `[hidden]ned`;
  - a file of three times the cap yields only events from its last `cap` bytes, and the first, cut line is not among them;
  - with P-3 accepted: `readAppsGatewayLogTail` over 30 ordinary lines followed by 100 audit lines returns the 30 ordinary lines.
- [ ] **Step 2: run them and see them fail.** `node build/test.mjs core && node --test .test-dist/core/test/unit/agents/claude-apps-gateway-process.test.js`
- [ ] **Step 3: write the read.** In `gateway-process.ts`:
  - One function reads the last `cap` bytes of the log as lines (open, `fstat`, read from `size - cap`, drop the first line when the read did not start at 0). No file is no lines. The cap is one exported constant that `trimAppsGatewayLog` uses as its default.
  - One function parses a line into an event or nothing.
  - `readAppsGatewayLogEvents(stateDir, options: { kind?: AppsGatewayActivityKind; limit: number }, secretValues: string[]): { events: AppsGatewayActivityEvent[]; oldestAt?: string }`. It walks the lines from the end for `events` and from the start for `oldestAt`, and hides the secrets in each string value of an event it returns.
  - `readAppsGatewayLogTail` reads through the first function. With P-3 accepted it drops the lines the second function parses, and then takes the last `lines` of what is left.
- [ ] **Step 4: with P-2 accepted, the cap.** The constant becomes `8 * 1_048_576`. In `claude-apps-gateway-supervisor.test.mjs:762-771`, the test "the log is cut back while the supervisor holds the gateway" writes 2 MiB and waits for 1 MiB under the default cap: it writes 9 MiB and waits for the constant.
- [ ] **Step 5: the registry read.** In `registry.ts`, take the part of `readAppsGatewayProcess` that yields the secret values to hide, or says they cannot be known, into one function, and use it in both reads. `readAppsGatewayActivity(request: unknown): Promise<AppsGatewayActivity>` checks the record as `readAppsGatewayProcess` does, refuses a `kind` that is not one of the four with an error naming them, and answers `{ events: [], withheld: true }` when the secrets cannot be known. It takes no admin target (P-5). Tests in `claude-apps-gateway-registry.test.mjs`: a remote gateway's id is refused, an unknown kind is refused, a missing secret gives `withheld`, and the Process read's existing tests still pass.
- [ ] **Step 6: the RPC method `getAppsGatewayActivity`** in the six wiring files, each beside `getAppsGatewayProcess`, with the type imports in `preload.ts` and `electron.d.ts` and the function imports in `ipc.ts` and `management-server.ts`. Add it to `processMethods` in `web-management-server.test.mjs`, and add one test that reads events over the web RPC from a log the test writes.
- [ ] **Step 7: checks.** `npm run typecheck`, `npm run lint`, `npm run test:core`, `npm run test:electron`, `npm run test:architecture`. All pass.
- [ ] **Step 8: commit.** `feat(apps-gateway): read the gateway's audit events from its log`

### Task 2: the section

**Files:**
- Create: `packages/ui/src/pages/home/shared/apps-gateway-activity.ts`
- Create: `packages/ui/src/pages/home/components/apps-gateway-activity.tsx`
- Modify: `packages/ui/src/pages/home/components/apps-gateway.tsx` (mount it after the Process panel, for an owned gateway, and raise `processReads` in the Process panel's `onActed`)
- Modify: `packages/ui/src/pages/home/components/apps-gateway-process.tsx` (export `rowListClass` and `rowClass`. With P-3 accepted, the empty line reads "The gateway has written no messages of its own yet.")
- Test: `packages/ui/test/unit/apps-gateway-activity.test.ts`, `packages/ui/test/component/apps-gateway-activity.test.tsx`, and with P-3 the changed line in `packages/ui/test/component/apps-gateway-process.test.tsx`

- [ ] **Step 1: failing tests for the words.** `appsGatewayActivityLine(event): { what: string; who?: string }` is a pure function. One test per row, from the measured lines. Square brackets mark a part that is left out when its field is missing.

| Event | `what` | `who` |
|---|---|---|
| `session.mint`, result `success` | Signed in from `<client_ip>` | the e-mail |
| `session.refresh`, result `success` | Renewed the sign-in | the e-mail |
| `session.refresh`, any other result | A sign-in could not be renewed: `<err>` | none |
| `device.authorize`, result `success` | A sign-in was started from `<client_ip>` | none |
| `device.deny` | A sign-in was denied | none |
| `inference` | `<model>`[ through `<upstream>`], `<status>` in `<ms>` ms | the e-mail |
| `spend.metered` | `<model>`: `<input_tokens>` tokens in, `<output_tokens>` out, `<cents>` cents | the `sub` |
| `auth.denied` | Refused `<path>` from `<client_ip>`: `<reason>` | none |
| `access.denied` | Refused `<client_ip>`: `<reason>` | none |
| `spend.blocked` | Blocked by the `<period>` cap for `<source>`, `formatCents(cap_cents)`: `<cause>` | the `sub` |
| `admin.denied` | Refused `<method>` `<path>` from `<client_ip>`: `<reason>` | none |
| `admin.limit.upsert` | Set the `<period>` cap for `<scope>` to `formatCents(amount)` | the `actor` |
| `admin.limit.delete` | Removed the `<period>` cap for `<scope>` | the `actor` |
| `config.load` | Started with the config at `<path>` | none |
| any other name or result | the name, then each field that has a value as `key value`, joined by commas | `email`, else `sub`, else `actor`, when present |

  Rules the tests pin:
  - A field counts as missing when it is absent, `null` or `""`. A row whose unbracketed field is missing falls back to the last row, so a changed event is shown whole and never as "undefined" or "null". The measured `inference` with a null `model` and the `spend.blocked` with cause `store_error` (which has no cap fields, by the audit's read of the binary) both take that path.
  - `amount` and `cap_cents` are strings of cents. They go through `formatCents(Number(value))`, and a null `amount` reads "No limit", as on the Caps section.
  - `<scope>` is `appsGatewayScopeLabel` of the event's scope, with the event's `scope_type` names (`organization`, `rbac_group`, `user`) mapped to the type it takes. An unknown `scope_type` falls back to the last row.
- [ ] **Step 2: run them and see them fail.** `node build/test.mjs ui && node --test .test-dist/ui/test/unit/apps-gateway-activity.test.js`
- [ ] **Step 3: write `apps-gateway-activity.ts`**: the function above, `type AppsGatewayActivityApi = Pick<NonNullable<Window["llmr"]>, "getAppsGatewayActivity">` as `apps-gateway-process.ts:9-11` does, and `loadAppsGatewayActivity(api, gatewayId, kind)`, built on `loadAppsGatewaySection` as `loadAppsGatewayProcess` is.
- [ ] **Step 4: failing component test**, static markup as the other sections' tests are: the title "Activity", one row per event with its time, `who` and `what`, the line "The log reaches back to" with the time, "The gateway has recorded nothing yet." for no events, "Nothing of this kind in the log." for none under a kind, and the withheld line "Activity is not shown, because a secret to hide in it could not be read."
- [ ] **Step 5: write `apps-gateway-activity.tsx`.** `ActivitySection` is the markup, and `AppsGatewayActivityPanel({ gateway, reads })` holds the load, as the Process panel does: it reads when the gateway, `reads` or the kind changes, and only the newest read sets the section. A `Select` labelled "Show" offers All, Sign-ins, Requests, Refused and Cap changes. The rows use the Process section's row classes. The region is labelled and can take focus, as the Process log is. No timer: Check again re-reads it.
- [ ] **Step 6: mount it** in `apps-gateway.tsx` after `AppsGatewayProcessPanel`, with `reads={processReads}`, and raise `processReads` in that panel's `onActed`, so a Start shows its `config.load` without Check again.
- [ ] **Step 7: checks.** `npm run typecheck`, `npm run lint`, `npm run test:ui`, `npm run build:assets`, then `git checkout -- packages/core/models.json packages/ui/src/generated`. All pass.
- [ ] **Step 8: commit.** `feat(apps-gateway): the Activity section for a gateway LLM Router runs`

### Task 3: the guide and the proof

**Files:**
- Modify: `docs/src/content/docs/en/guides/claude-apps-gateway.md`
- Create: `docs/superpowers/research/2026-12-03-apps-gateway-phase-4b/proof.md`

- [ ] **Step 1: the guide.** A new `### The Activity section` after `### The Process section`: what it lists, that it comes from the gateway's own log and so reaches back only as far as that log, that it shows each person's e-mail and the address they connected from and to whom (P-5), and that cost per request is not in it. With P-2 accepted, correct "cut back when it passes 1 MiB" to 8 MiB, and say the log is cut only while LLM Router is running the gateway. With P-3 accepted, the Process paragraph says its log shows the gateway's own messages.
- [ ] **Step 2: unit box.** The four suites pass on the branch: `npm run test:core`, `npm run test:ui`, `npm run test:electron`, `npm run test:cli`.
- [ ] **Step 3: live box, on the real binary.** The recipe is the one in [`../research/2026-12-03-apps-gateway-phase-4a/proof.md`](../research/2026-12-03-apps-gateway-phase-4a/proof.md): `llmr serve` built from the branch under `env -i` with a scratch home, Dex and Postgres from `docker/claude-apps-gateway/compose.yaml`, a mock upstream, and the real home hashed before and after. Create a gateway with the form, then:
  - sign in with the device flow. **Pass:** Activity shows "Signed in" with the mock user's e-mail.
  - send one request. **Pass:** Activity shows the model, the upstream and 200, with the same e-mail.
  - send one request with a bad bearer. **Pass:** Activity shows the refusal with `invalid_token`, and Show: Refused lists it and no request and no successful sign-in.
  - send 250 more requests, then choose Show: Sign-ins. **Pass:** the sign-in is listed.
  - append one line to `gateway.log`, an event with a field that holds the Postgres password, and read again. **Pass:** the event is shown and the RPC answer holds `[hidden]` and not the password. The harness's password is `pw`: the other events' keys and names are unchanged.
  - quit the server with the gateway left running (the server default), start `llmr serve --no-gateway` on the same home, and read again. **Pass:** the same events are shown.
  - compare the real home's hashes. **Pass:** no file of the gateway's or LLM Router's changed.
  - take one screenshot of the section in the browser at 1366 wide and one at 390 wide. **Pass:** no row overflows the card.
- [ ] **Step 4: perf box.** Metric: the time `readAppsGatewayLogEvents` takes on a log at its cap. Probe: a script outside the repo that imports the function from `.test-dist/core` after `node build/test.mjs core`, writes a log of measured `inference` lines at the cap, and times 7 reads with no kind and 7 with `kind: "sign-in"`, the worst case, a walk of every line. Baseline, from before the code existed: 4.2 ms for the plain read of 8 MiB, and 19.2 ms for a full walk with the secrets hidden in the whole text. **Fails at** a median over 50 ms.
- [ ] **Step 5: write `proof.md`** with what ran, each pass or fail, the numbers and what did not run. The full report and the screenshots go to `private/research/2026-12-03-apps-gateway-phase-4b/`.
- [ ] **Step 6: commit.** `docs(apps-gateway): the Activity section in the guide, and the phase 4b proof`

### Review and landing

- [ ] A reviewer on another model reads the whole branch in a `git archive` copy. Confirmed findings are fixed on the branch, each with a test that failed first.
- [ ] The PR opens on the owner's word. It changes what the page shows, so it waits for his review before the merge.
- [ ] After the merge: the spec's status line and build-order row, this plan moved to `plans/completed/` with its references repointed, the register rows for what the build leaves open, and the release-note line in `private/release-notes/next-draft.md`.

## Not in this plan

- A store of events, search, counts or charts over them (P-1).
- Activity for a remote gateway. It needs the telemetry relay of O-6 or the phase 6 supervisor.
- Setting `admin.billing_group_tag` (P-4).
- Live updates. The section re-reads on Check again and after a Start or a Stop.
- Cutting the log of a gateway no supervisor holds. The read is bounded, so the page does not slow down, and the file keeps growing until an LLM Router runs the gateway again. It goes to the register as a row when this phase closes.
- A person's e-mail beside a `sub` on the spend events, joined from other events.
- The open rows F-GATEWAY-108, 109 and 110. None is in this section's path.

## What stays unproven after this plan

- Linux and the Docker image: the read is plain file I/O, and no step runs it there.
- The events not triggered in the measurement (`policy.*`, `guardrail.trace`, the rate-limited results, a failed `session.mint`). They are shown by the last row of the table, by name and fields.
- A later gateway release that changes a field. The fallback shows the event whole, and no test can pin Anthropic's format.
- A read that lands while the log is being cut can show an event twice or miss one. The cut is the existing shortcut at `gateway-process.ts:79`, and the next read is right.
