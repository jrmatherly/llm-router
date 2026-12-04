# Claude Apps Gateway Management, Phase 5 Implementation Plan

> **Status, 2026-12-04 UTC: all four PRs are merged and none is released. Phase 5 is built.** The owner gave the word to start phase 5 ("Start phase 5"). The prototype below ran the same day, and an audit and a second review on another model are applied. He accepted all seven picks as recommended ("Accept all seven"). PR 1 was built on his word ("Start PR 1") and merged as PR 270 (`c5cbc951`), not released. What it built differently from this text, and what PR 2 must build first, is under "PR 1 as built". PR 2 was built on his word ("Start PR 2") and merged as PR 271 (`cd844048`), not released, and what it built differently is under "PR 2 as built". PR 3 was built on his word ("Yes, start PR 3") and merged as PR 272 (`37d7148d`), not released, and what it built differently is under "PR 3 as built". PR 4 was built on his word ("Start PR 4") and merged as PR 273 (`4ef2b4c4`), not released, and what it built differently is under "PR 4 as built".

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** For a gateway LLM Router runs, the Apps gateway page lets an operator change the gateway's config and be sure of what happens: each change is a numbered version, a publish is tried beside the live gateway before it touches it, a version that fails is taken back by itself, an earlier version can be published again, and LLM Router records who published what.

**Architecture:** Four PRs. The first makes the store able to hold more than version 1. The second gives the supervisor one new act, a publish, made of a trial boot and a swap that keeps the claim. The third puts the rule for who may publish and the RPC methods in front of it. The fourth is the Config section, the guide and the proof on the real binary.

**Tech Stack:** TypeScript, React, `node:test` with `node:assert/strict`, SQLite through the existing config repository.

**Spec:** [`../specs/2026-11-24-claude-apps-gateway-management.md`](../../specs/2026-11-24-claude-apps-gateway-management.md). Gaps G-9, G-18 and G-19 and the "Build order" row for phase 5 come from it. Read "Owner's decisions" (D-1 to D-6), "The config control plane", "Who may change a gateway" and "Constraints carried into every plan" before you start. A line here that contradicts one of the owner's decisions is wrong.

**Evidence status.** Four notes in [`../research/2026-12-04-apps-gateway-phase-5/`](../../research/2026-12-04-apps-gateway-phase-5/). [`README.md`](../../research/2026-12-04-apps-gateway-phase-5/README.md) is the prototype, run on 2026-12-04 UTC on macOS against `claude gateway` 2.1.336 with Postgres and Dex in containers and a scratch home. [`code-facts.md`](../../research/2026-12-04-apps-gateway-phase-5/code-facts.md) is the code at `b54a1c75` by file and line, read and not run. [`gateway-docs-facts.md`](../../research/2026-12-04-apps-gateway-phase-5/gateway-docs-facts.md) is what Anthropic's pages say about each config key and about operating the gateway, read on 2026-12-03. The author read the three and ran four files through `--check config`. Nothing was run on Linux. No production code was written.

**Audit, 2026-12-04 UTC.** A reviewer on another model read the draft against the code, the spec and the prototype's saved outputs, and walked the publish through its crash points. It found 4 wrong, 17 missing, 6 unclear, 7 design and 3 scope points, and all are applied here. The largest: a third case of P-3 that could never happen for an owned gateway, a way round the admin rule through a stop, a publish that nothing held in order against a stop, a start or a remove, and a kill that left the gateway on a file the table did not call active. Two picks changed with it, P-3 and P-7. Not checked by the audit: the database counters behind "a trial writes nothing", Linux, and no test was run. Its findings and what was done with each are in [`plan-audit.md`](../../research/2026-12-04-apps-gateway-phase-5/plan-audit.md).

**Second review, 2026-12-04 UTC.** After the rewrite a fresh reviewer on another model read the plan as it then stood against the code. It found 6 wrong, 8 missing, 3 unclear and 11 minor points, and all are applied here but two, which are named under "What stays unproven". Three would have broken a live gateway or blocked the repair: a crashed gateway left down when a publish was refused, a failed version published again while a draft existed, and a sign-in rule that read only the newest 200 events of a busy log. Not checked by it: how many requests one boot makes to the issuer, and no test was run. Its findings are the second half of [`plan-audit.md`](../../research/2026-12-04-apps-gateway-phase-5/plan-audit.md).

**Third review, 2026-12-04 UTC.** The owner asked for one more review after the acceptance, before any code. A third reviewer on another model read the plan as it stood after the second review's edits, and the author re-read "The data shape" and "The publish". The reviewer found 6 wrong, 4 missing, 3 unclear and 13 minor points, and the author four more. All are applied here. The ones that would have broken a build: a kill between a swap's spawn and the marker's write left the gateway on a draft's file; an error after the old process was ended left no process and no restart; the drain wait was never used because a default always overrode it; a draft that changed only a secret's value was promoted with no restart; and the task counted a failed refresh where the accepted pick counts a failed sign-in. The author checked the three code claims the largest findings rest on (`supervisor.ts:43-52, 279-280, 320-328`) and each held. No pick changed. Its findings are the third part of [`plan-audit.md`](../../research/2026-12-04-apps-gateway-phase-5/plan-audit.md).

**Fourth review, 2026-12-04 UTC.** After the owner decided the five questions of rows F-GATEWAY-108 to 112, a reviewer on another model read the lines those decisions added, and the unbuilt tasks against the code as PR 270 left it. It found 2 wrong, 4 missing, 4 unclear and 3 minor points. The author checked each against the code and applied all of them: the unwatched read now needs the active version's number, as the decision says; the event's `detail` has one definition; the two existing tests that the unwatched read reverses are named; the binary is named in a publish's event too; two Files lists are complete; and three line references are current. One fills a gap by the plan's own rules and is the author's reading, not a decision: a publish over a process the marker does not vouch for is refused as a stopped gateway is (step 2 of "The publish"). Not checked by it: Tasks 3.1 to 3.3, 4.2 and 4.3 line by line, and no test was run.

## Facts this plan rests on

| Fact | How it is known |
|---|---|
| A second gateway on a spare port, with the candidate's file and the live gateway's database, is ready in a median of 141 ms, and the live gateway serves throughout. | Measured, 15 trials. README, "The trial boot". |
| A trial writes nothing to the database. | The prototype's report: the counters of the 8 tables were equal before and after 15 trials. The saved outputs hold no counter, so the audit could not recheck it. |
| A token's issuer is the gateway's `listen.public_url`. A trial that keeps `public_url` and changes only `listen.port` accepts the live gateway's tokens. | Measured, 5 of 5 each way. Not in Anthropic's pages. |
| `--check config` catches an unknown key, a wrong type and an undefined `${VAR}`. It passes a wrong Postgres password, a dead issuer and a held port, which the trial catches. | Measured, 16 faults. README, the second table. |
| Four faults boot and are ready: a wrong OIDC client secret, a dead upstream, an `allow_cidrs` that admits no one, and an `admin_groups` or `allowed_groups` no one is in. | Measured. |
| A failed sign-in writes `session.mint` with a `result` that is not `success` into the gateway's log, for a wrong client secret and for an `allowed_groups` the person is not in. A refresh goes to the identity provider's token endpoint. | The prototype's logs, read by the audit. |
| A person outside `admin_groups` gets 401 on the admin route. `readAdmin` reads that as "not an admin" after `/managed/settings` answers. | Measured. `status.ts:107-117`. |
| Postgres down and an issuer down end a trial exactly as a bad file does: exit 1. | Measured. |
| With Postgres down the live gateway keeps answering requests and refreshes while `/readyz` is 503, and no new gateway process can boot. | Measured. Anthropic's deploy page describes it. |
| The gap of a swap with nothing in flight is 152 ms (146 to 321). A token from before, and a device sign-in in progress, survive it. | Measured, 5 swaps, and one run of each. |
| Putting the previous file back after a failed start is ready in 130 ms (128 to 169). | Measured, 5 times. |
| Replacing `session.jwt_secret` refuses every access token at once. A list of the new and the old keeps the old tokens valid. | Measured. The list is documented as the rotation. |
| There is no reload. SIGHUP ends the gateway at once with no drain. | Measured. The config page says the file is read once at startup. |
| The drain time is 25 s by default and is set by `CLAUDE_GATEWAY_DRAIN_TIMEOUT_MS`, which a process reads at its own start. | Anthropic's deploy page. `appsGatewayEnv` can pass it and nothing does (`code-facts.md`, section 3). |
| A top-level block written as JSON with quoted keys passes `--check config`. A flow list of two `${VAR}` is a YAML parse error. A `${VAR}` inside a `managed` policy is filled in. | Run by the author on 2.1.336, four files. |
| The document is a closed type in core with one signing-secret reference. Versions are number 1 and state `active` only. The record carries a second `activeVersion` that nothing updates. | `code-facts.md`, sections 1, 2 and 8. |
| The config LLM Router renders has `admin.admin_groups` and no admin key. | `supervisor/document.ts:88-89`. |
| The supervisor boots the active row, adopts a live gateway on its config path without asking which file it runs, and its `stop()` releases the ownership row. Ending a held process fires the watch that schedules a restart. Every start appends to `gateway.log` and uses the same folders. A start writes the gateway's pid into the ownership marker only after the process is identified. A start refused before its spawn leaves the gateway `crashed` with no restart pending. The default timings set a stop limit of 30 s. | `supervisor.ts:43-52, 184-223, 251-262, 279-280, 314-328, 353-370`. |
| A secret's value is overwritten under its reference, in a call of its own. | `config-repository.ts:389-403`. |
| Start, stop and remove need no gateway admin, and `admin: "yes"` is computed in `readAdmin` and only shown. | `registry.ts:259-267`. `code-facts.md`, section 5. |
| The record's `url` holds the port, is unique across records, and stored sign-ins are keyed by it. | `code-facts.md`, section 8, items 18 and 19. |
| The fake gateway of the tests serves `/healthz`, `/readyz`, discovery and `/become-sleep`, and takes its modes, exit-at-once and never-ready among them, from files beside its config file and beside itself. | `packages/core/test/support/fake-apps-gateway.mjs:4-8, 56-90`. |
| Phase 4a is not released, so no released build has written a version or a document. | `git tag`: the latest is `v9.4.0`, and PR 261 is after it. |

Not measured, and each is a step of PR 4's proof: the publish end to end through LLM Router's own supervisor, the restore on the real binary, the page in a browser, and Linux.

## Picks, accepted by the owner

No run could settle these. The owner accepted every recommended option on 2026-12-04 UTC, and the tasks are written for them.

| # | Pick | Accepted | The other option | Why |
|---|---|---|---|---|
| P-1 | What the Config section can edit. Anthropic's reference has about fifteen blocks and seven kinds of upstream. | Typed fields for what the first-run form sets, plus who may sign in (`allowed_email_domains`, `allowed_groups`, `groups_claim`), the session's length, the signing-secret rotation, the drain time and `auto_include_builtin_models`. Every other top-level block (`managed`, `models`, `access_control`, `pricing`, `telemetry`, `limits`, `timeouts`, `rate_limits`, `enforcement`, `login_notice`) goes in one raw block, typed as JSON and checked by the gateway. Upstreams stay at the two kinds of phase 4a. The `admin` block stays as phase 4a renders it: admin groups, and no admin key and no `billing_group_tag`. | Typed editors for more blocks in this phase, first `managed` policies, the cloud upstreams and the rest of `admin`. | The raw block is the spec's rule for keys with no editor, and the gateway is the judge of it in under a second. Each typed editor is a form, its checks and its tests. A cloud upstream and an admin key need secrets, which the raw block may not hold, so those wait for an editor. Phase 4a's P-4 and its "Not in this plan" put the other upstreams and a listen address other than loopback in phase 5. This pick, with P-4 below, moves them out again. |
| P-2 | Which publishes need a gateway admin. The spec says one that changes `managed`, `oidc`, `admin` or `upstreams`. | Every publish. | The spec's four blocks, by comparing the candidate with the active version. | Anthropic's pages show nine more blocks that act on people other than the operator: `session`, `models`, `telemetry`, `pricing`, `enforcement`, `access_control`, `rate_limits`, `listen` and `load_test_mode`. The raw block can hold any of them. One rule is also one thing to test. This corrects the spec. |
| P-3 | When a publish is allowed without a signed-in admin. The spec allows it for a gateway that is down or can sign no one in, and says the record carries the reason. | Three cases, each written into the record. The gateway is crashed or not ready while LLM Router is trying to run it. The active version names no admin group, so the gateway has no admin to ask. Or sign-in is failing: the gateway's log holds a failed sign-in since the active version went live, and no successful sign-in or refresh since. | Only the first two. A wrong client secret is then repaired while the publisher's own session still lasts, or by removing the gateway and creating it again. | A wrong client secret boots ready and signs no one in (measured), so "not ready" alone cannot repair it, and the spec's proof asks for that repair. The gateway's own log is the evidence that sign-in is broken, and LLM Router already reads it. Against the third case: a person with an account at the identity provider that the gateway refuses can write a failed sign-in, so it holds from a publish until the first person signs in or refreshes, which with an 8-hour session can be hours on a quiet gateway. Anyone who shares the web token and has such an account can open it. |
| P-4 | A change of port. The record's address, its uniqueness and the stored sign-ins hang on the port. | Not in this phase. To move a gateway, remove it and create it again. | Let a version change the port, rewrite the record's address in the same act and sign everyone out. | The trial cannot test the `listen` block (it must rewrite the port), so a port change is the one edit that can pass the trial and fail on the live process. It also needs the record and the session store changed in one act with the swap. |
| P-5 | How long versions and their secrets are kept. | Every version is kept, and a secret value is kept while any version names it. They go when the gateway is removed. | Keep them all, and let the page delete one secret value, which marks every version that names it as not publishable. | Rollback to any version works, and nothing has to decide what "old" is. The cost: a replaced secret stays in `config.sqlite`, which is 0600 and already holds the current ones, and a signing secret rotated out because it leaked can be put back by a rollback to a version that names it. The other option closes that at the cost of one more act and its tests. |
| P-6 | The count of requests in flight in the publish confirmation. The spec asks for it when LLM Router is the upstream. | Not in this phase. The confirmation states the worst case: connections refused for up to the drain time, and a reply still streaming at the end is cut. | Count them from LLM Router's request log. | No reader of requests in flight for one key was found (`code-facts.md`, section 8, item 12, not read). The measured gap with nothing in flight is 152 ms. It becomes a register row. |
| P-7 | A publish to a gateway the operator has stopped. | Refuse it: "Start the gateway to publish." A gateway that crashed is still published to, because nobody chose to stop it. | Trial the candidate, make it active and leave the gateway stopped. | A stop needs no admin, so a publish that treats a stopped gateway as down would let anyone who can stop it publish without one. Refusing also removes a race between a promote and a start. The cost is one extra click for an operator who stopped the gateway on purpose. |

P-2 corrects the spec's rule. P-3's third case is a reading of the spec's "can sign no one in". P-4 and P-6 leave out something the spec describes. Each is marked in the spec with "2026-12-04", as phases 4a and 4b did.

**What the rule for who may publish is, and is not.** Over `llmr serve` the web token is the outer gate, and whoever holds it can already read `config.sqlite` and end processes on the machine (the spec, "Who may change a gateway"). The rule is a check and a record for the people who share that token. It is not a wall against one of them. A gateway can still be removed and created again with any config. The guide says so in these words.

## Decided already, and not open here

- **A document is LLM Router's typed model, not YAML text, and secrets never enter a version** (the spec, "The config control plane"). A version holds references. The raw block is stored and exported as it is typed, so the page and the guide say not to put a secret in it. LLM Router cannot tell a token typed into a policy's `env` from any other text.
- **A static admin key is not enough for a publish** (the spec, "Who may change a gateway"). No case of P-3 uses one.
- **Each browser signs in on its own for admin work over `llmr serve`, and the desktop app uses its stored session** (O-11). The publisher is whoever that session names.
- **The trial boot before the canary, and the restore, are the spec's design.** The prototype changed five details of it, listed under "The publish".
- **No test imports the gateway binary or needs Docker.** The fake gateway of the existing tests is extended.
- **Behaviour found in the binary that Anthropic's pages do not describe is not built on.** Two things here touch that rule. `--check config` is in the changelog only, so it is used as phase 4a uses it, only when the binary's help lists it, and a publish never depends on it. That a token's issuer is `public_url` is why the trial keeps `public_url`. If a later release changes it, the trial still boots and its answer is still the gateway's.
- **Remote gateways get no Config section in this phase.** The build order gives phase 5 to an owned gateway and phase 6 to the supervisor beside a remote one.

## The data shape

```ts
// contracts/app.ts, moved from supervisor/document.ts so the page can import it
export type AppsGatewayDocument = {
  adminGroups: string[];
  autoIncludeBuiltinModels: boolean;
  drainSeconds: number;
  extra: Record<string, unknown>;
  listen: { host: string; port: number };
  oidc: { allowedEmailDomains: string[]; allowedGroups: string[]; clientId: string; clientSecretRef: string; groupsClaim?: string; issuer: string };
  session: { jwtSecretRefs: string[]; ttlHours: number };
  store: { postgresUrlRef: string };
  upstream: { apiKeyRef: string; kind: "anthropic" } | { kind: "llmr" };
};
export type AppsGatewayVersionState = "draft" | "candidate" | "active" | "superseded" | "failed";
export type AppsGatewayVersion = {
  author?: AppsGatewayActor; binaryVersion?: string; createdAt: string; document: AppsGatewayDocument;
  failure?: string[]; note?: string; number: number; sha256: string; state: AppsGatewayVersionState; updatedAt: string;
};
export type AppsGatewayPublishBasis = "admin" | "gateway-down" | "no-admin-group" | "sign-in-failing";
export type AppsGatewayPublishResult =
  | { outcome: "refused"; problems: string[] }
  | { outcome: "published"; checks: AppsGatewayPublishCheck[]; restarted: boolean; version: number }
  | { outcome: "failed"; lines: string[]; version: number }
  | { outcome: "outage"; lines: string[]; version: number };
export type AppsGatewayPublishCheck = { detail: string; name: "reachable" | "models" | "admin"; ok: boolean | "skipped" };
export const appsGatewayEditorsVersion = "2.1.336";
```

Rules that follow from the shape:

- **The store.** `apps_gateway_versions` gains `updated_at`, `binary_version` and `failure_json`, and `apps_gateway_events` gains `basis` and `detail`. Each is a nullable column added by the `PRAGMA table_info` then `ALTER TABLE` pattern (`config-repository.ts:564-568`). A row with no `updated_at` reads as its `created_at`. `author` and `note` are written at last. Two partial unique indexes, on `gateway_id` where the state is `draft` and where it is `candidate`, make a second draft or a second candidate impossible on any code path.
- **One source of "active".** The table's row in state `active`. `activeVersion` leaves the record and its parser, and `sameStart` stops reading it. A stored config that still holds the field parses, and the field is gone from what is saved.
- **No migration.** Phase 4a is not released, so no released build wrote a document. A document of the old shape fails its read with the existing message, and a gateway made by an unreleased build is removed and created again. PR 1's body says so.
- **States.** `draft` to `candidate` to `active`, with the old `active` to `superseded`. Or `candidate` to `failed`. Or `candidate` back to `draft`. Only a `draft` is published. A `failed` or `superseded` version is published again by copying it into the draft, so a candidate always came from the draft and can always go back to it. Only a draft's row can be changed or deleted, and no draft can be saved, discarded or replaced while a version is a candidate. A state change writes `updated_at`, so the active version's `updatedAt` is when it went live, and version 1's is when it was created. Times are compared with `Date.parse`, not as text.
- **A draft** takes the number after the highest one. Its save, and its publish, carry the `updatedAt` the editor loaded and fail with "The draft changed since you opened it." when the stored one differs. A draft may not change `listen` (P-4) or the kind of its upstream, because the forwarding key of an `llmr` upstream is made only by the create. Its `author` is whoever saved it last. The publisher is in the event.
- **Secrets.** A reference names one value for good: `apps-gateway-secret:<gatewayId>:<name>-<16 hex>`. Giving a draft a new value inserts the new reference, never over an existing one, and writes the draft's row in the same transaction. The sweep, in the transaction of every draft save, draft discard and state change, deletes this gateway's references that no stored version names. No RPC returns a value.
- **The signing secrets** are a list. The first signs and all verify. "Rotate" puts a generated 32-byte secret first. A secret can be dropped only when it is not the first. The render writes the list as a block list, one `${VAR}` each.
- **`extra`** is a JSON object of top-level blocks. It may not hold a key the typed model renders (`listen`, `oidc`, `session`, `store`, `upstreams`, `admin`, `auto_include_builtin_models`), and no string in it, key or value at any depth, may hold `${`. The render writes each key as `"<key>": <JSON>` on one line.
- **`sha256`** stays what it is, the hash of the render at `http://llmr.invalid`, which is LLM Router's own hash of a version. A file on disk is always a fresh render with the real address. The export renders the same way. The render of a stored document must never change its bytes, or every stored version fails its hash: Task 1.2's first test pins them.
- **`drainSeconds`** is 1 to 120, 25 by default. A process is started with its version's value as `CLAUDE_GATEWAY_DRAIN_TIMEOUT_MS`.
- **The marker** says which version a process runs. Before every spawn the version's number and its drain are written into the ownership marker with the gateway's pid cleared, in the same step as the config file. The pid is written once the process is identified, as today. `parseMarker` keeps the two fields (`ownership.ts:19-29`), and a marker without them stays as it is, so the ownership tests' exact comparisons hold. A running process is trusted only when the marker names its pid and the active version's number. Any other process found on the config path, at a start or at an adoption, is ended and the active version is started. That covers a kill between a spawn and the pid's write, a start by a build before this one, and a process another LLM Router left.
- **The stop's wait.** `stopLimitMs` leaves the default timings. A stop, in a swap or in `runStop`, waits `stopLimitMs` when a caller set it, else the marker's drain plus 5 s, else 125 s for a process whose drain is unknown.
- **The same bytes** means the same `sha256`, the same `drainSeconds` and the same secret references. The file holds `${VAR}` names, so a draft that changes only a secret's value renders the same file, and it is a different version of what the gateway runs.
- **Events** gain the actions `publish` and `rollback`. `claim`, `verdict` and `cancel` belong to phase 6, where a candidate waits for a supervisor. In this phase a publish is one act in one process, so a candidate never waits.

## The publish

`publishAppsGatewayVersion(gatewayId, { number, updatedAt, rollbackOf? }, resolvePublisher)` in a new `supervisor/publish.ts`. It is **one queued act of the gateway's supervisor**: a new method `publish(run)` beside `start` and `stop`, because the queue and its helpers are private to the supervisor. The supervisor calls `run` with a small handle, `{ process(), trial(version), swap(version), release() }`, so `publish.ts` holds the steps and the supervisor holds the process. `resolvePublisher` is a function the act calls with the process's state, `(process: AppsGatewayProcess) => Promise<{ actor; basis }>`. PR 2's tests pass a stub, and PR 3 builds the real one. A start, a stop, a remove or a quit called meanwhile waits behind it. The act claims the ownership row first, as `runStart` does, and holds it for its whole length. A gateway with no supervisor in this process gets one as a start gives it one. Quit and remove refuse a new publish as they refuse a start (`registry.ts:32-44`). The publisher and the basis are resolved inside the act, after step 2 and before step 3, so a gateway that came back while the act waited is judged as it is.

Every refusal before the trial, the publisher's included, answers `{ outcome: "refused", problems }` with its message, changes no state and writes no event. An error thrown inside the act returns a candidate to `draft` before the act rejects. When the error comes after the old process was ended, the act first ends any new process and starts the active version, and schedules the restart backoff when that fails, so a gateway is never left down with nothing due. An error after the promote leaves the version active.

1. **Refuse** unless the version is the `draft`, its `updatedAt` is the one the caller loaded, and no version is `candidate`.
2. **By the gateway's state,** read inside the act:
   - `stopped`, which after the claim means no gateway process runs on the config path and the supervisor did not try to run one: refused with "Start the gateway to publish." (P-7). An ownership row the act took for it is released before the refusal, so another LLM Router can still start the gateway.
   - A process on the config path that the marker does not name with the active version's number (the fourth review): it is not adopted, so the state is `stopped` and the publish is refused with the same words. The process is left alone. A start ends it and starts the active version, by the marker's rule.
   - `owned-elsewhere` or `unsupported`: refused, with the owner where there is one.
   - `starting`: the act is behind the start in the queue, so it sees the state the start left.
   - `running`: the steps below.
   - `crashed`, with or without a restart pending: the steps below run with a start in place of the swap, and step 4 does not apply. A start refused before its spawn, for a missing secret or a held port, leaves this state with nothing pending, and it is the state a publish most often repairs. A pending restart is cancelled only at step 8, when the act is about to start a process, so an act that ends earlier leaves it as it was.
3. **Preflight, which stops nothing.** The binary is found and its `--version` is read. Every secret the candidate names can be read. When the binary's help lists `--check`, the candidate's file passes `--check config`, run in a scratch folder of its own as the create runs it (`create.ts:166-197`). A failure answers `refused` with the gateway's lines as `problems`, and the version stays as it was.
4. **The same bytes,** on a running gateway. A draft that is the same bytes as the active version, by the rule above, is marked candidate and promoted in one transaction, with no trial and no restart. The answer has `restarted: false` and no checks. This is the spec's "adopt the number without a restart".
5. **Candidate.** The version becomes `candidate`.
6. **Trial.** `<stateDir>/trial` is emptied. The candidate is rendered with `listen.port` set to a free loopback port and nothing else changed, written to `<stateDir>/trial/gateway.yaml`, and started with its own log, its own `CLAUDE_CONFIG_DIR` and its own `HOME` under that folder. The port is checked free with `portAccepts` right before the spawn. The trial is waited to readiness with the supervisor's three probes, must still be the process that was started when the wait ends, and is then ended.
7. **A trial that fails** has its lines read, and is followed by a trial of the active version, the same way. If that fails too, it is an outage: the candidate goes back to `draft` and the answer is `outage` with the lines of both. If the active version passes, the candidate is `failed` with the last 40 of the trial's own lines, secrets hidden, and the answer is `failed`. Nothing was stopped in either case.
8. **Swap.** The supervisor cancels a pending restart and clears its watch on the old process, as `runStop` does, so its end schedules no restart and leaves no exit to show as the last one. It writes the candidate's file to `<stateDir>/gateway.yaml`, ends the old process with SIGTERM and that process's own drain wait, starts, and waits for readiness. For a crashed gateway there is no old process and this step is a start.
   - Ready: the last-good file is written, the candidate becomes `active` and the old active `superseded` in one transaction, and the supervisor watches the new process.
   - Not ready: end it, write a fresh render of the active version, start, wait. Ready again means the candidate is `failed`. Not ready means an outage: the candidate goes back to `draft`, and the supervisor schedules its restart backoff on the active version.
9. **The record.** One event for every publish that reached step 4, `rollback` when it has a `rollbackOf` and `publish` otherwise, with the publisher in `actor`, the basis in `basis`, the version in `version` and a sentence in `outcome`. `detail` is JSON text, `{ "document": "<64 hex>", "result": "published" | "failed" | "outage" }`: `document` is the SHA-256 of `JSON.stringify(pickAppsGatewayDocument(document))` for the version as the publish read it, which is the text the store holds (`versions.ts:212-215`), and `result` is the answer's outcome (Q-4). When the act started a process, the `outcome` sentence names the binary it started, and the path that was not found when the record names one (Q-1).
10. **Checks from outside,** after a promotion: `GET /v1/models` with no token, which a healthy gateway answers with 401 and an address rule that blocks LLM Router with 403; `GET /v1/models` with the publisher's session; and the admin read with the publisher's bearer. The last two are `skipped` with "No one is signed in." when there is no session. A failed check changes no state. The page puts "Roll back to version N" beside it.

**A trial left behind.** A trial is a detached process. After the claim at every start, and in stop, in remove and at quit, a process on the trial's config path is ended. The supervisor matches the live gateway by its own config path (`process-identity.ts:62-64`), so it never adopts or signals a trial.

**A publish cut short by a kill.** In `runStart`, after the claim, the marker's rule above decides what runs: a process the marker does not name with the active version's number is ended and the active version is started. A `candidate` found for the gateway then goes back to `draft`. The marker is used, and not a comparison of the file, because the file also differs when LLM Router's own address changed.

**While a publish runs** it can take minutes at its worst: two trials of up to 30 s, a drain of up to 125 s, 30 s of readiness, the end of a candidate that never became ready, and 30 s of restore. A quit waits behind it. The RPC answers the outcome. The page also shows a version in `candidate` as "Publishing", and after a reload reads the outcome from the version's state, its failure lines and the event.

What the prototype and the audit changed in the spec's design. Each is marked in the spec with "2026-12-04":

- The spec's preflight asks Postgres and the issuer whether they answer. The trial asks the gateway itself, before anything is stopped, so those two checks are not built.
- A failed trial is tested against the active version before the candidate is called failed, because an outage fails a trial as a bad file does.
- The trial changes the port only, and the port cannot be changed by a version (P-4).
- "That a device sign-in can start" is not checked after a promotion. It writes a sign-in event into Activity on every publish, counts against the gateway's limit of 30 in 10 minutes, and catches only what the request with no token catches.
- "A version that removes the signing secret in use signs everyone out" becomes: every access token is refused at once, and a person is back when their client refreshes or signs in again. The confirmation says so before a publish whose list no longer holds the active version's first signing secret. A rotation keeps it, and says nothing.

## PR 1: the store holds versions

Branch `feat/apps-gateway-versions`, from `main`. Nothing calls the new functions but the create, so the page does not change.

### Task 1.1: the reference check on admin-key deletes (F-GATEWAY-92)

**Files:**
- Modify: `packages/core/src/config/config.ts` (the three deletes at `:513`, `:571`, `:580` and `forgetSecret` at `:621-627`)
- Test: the config tests that cover `setAppsGatewayAdminKey`, `clearAppsGatewayAdminKey` and `removeAppsGateway`

- [x] **Step 1: failing test.** A stored record whose `adminKey.keyRef` is `apps-gateway-secret:<other>:jwt-secret-0a1b2c3d` is removed, has its key replaced, and has its key cleared, and the secret under that reference is still there after each.
- [x] **Step 2: the fix.** The three deletes delete only a reference with the admin-key prefix, as the read already checks (`config.ts:585-588`). Read the row's text in `plans/completed/2026-11-27-open-findings.md:473` first. It also asks for a one-time clear of older references: that goes in as a recorded migration if any older form exists in code, and is recorded in the PR body as not needed if none does.
- [x] **Step 3: checks,** as Task 1.2 Step 4.
- [x] **Step 4: commit.** `fix(apps-gateway): an admin-key delete never deletes another kind of secret`

### Task 1.2: the document and its render

**Files:**
- Modify: `packages/core/src/contracts/app.ts` (the types above, beside `ManagedAppsGateway`)
- Modify: `packages/core/src/agents/claude-apps-gateway/supervisor/document.ts`
- Modify: `packages/core/src/agents/claude-apps-gateway/supervisor/versions.ts` (`assertOwnSecretRefs` reads the list of signing references)
- Modify: `packages/core/src/agents/claude-apps-gateway/supervisor/create.ts` (version 1 in the new shape: one signing secret in the list, `ttlHours: 8`, `drainSeconds: 25`, `autoIncludeBuiltinModels: true`, empty lists, empty `extra`, references in the new form)
- Test: `packages/core/test/unit/agents/claude-apps-gateway-document.test.mjs`, the create's tests, and every test that builds a document of the old shape: `packages/core/test/integration/agents/claude-apps-gateway-two-supervisors.test.mjs:61,75`, `local-agent-provider-claude-apps-gateway.test.mjs:214,218`, and the process, registry, supervisor, ownership and web-management-server tests

- [x] **Step 1: failing tests for the render.** From a document of the new shape:
  - the YAML of a phase 4a gateway is byte for byte what it was, but for `jwt_secret` as a block list of one;
  - two signing secrets render as two list items, each its own `${APPS_GATEWAY_JWT_SECRET_<n>}`, and `envNames` maps each to its reference;
  - `allowedEmailDomains`, `allowedGroups` and `groupsClaim` render under `oidc` only when set;
  - `ttlHours` and `autoIncludeBuiltinModels` render their values;
  - `extra: { managed: { policies: [] }, login_notice: "x" }` renders `"managed": {"policies":[]}` and `"login_notice": "x"` after the typed blocks;
  - `extra` with a key the typed model renders is refused by name, and so is any string holding `${`, in a key or a value at any depth;
  - `drainSeconds` of 0, 121 and 1.5 is refused; `ttlHours` of 0 is refused;
  - a port override renders `listen.port` as the override and `public_url` with the document's own port.
- [x] **Step 2: run them and see them fail.** `node build/test.mjs core && node --test .test-dist/core/test/unit/agents/claude-apps-gateway-document.test.js`.
- [x] **Step 3: write it.** `pickAppsGatewayDocument` copies the new fields and refuses a document of the old shape. `renderAppsGatewayConfig(document, { llmrBaseUrl?, port? })`. The fixed values of today (`userinfo_fallback`, `scopes`) stay fixed.
- [x] **Step 4: checks.** `npm run typecheck`, `npm run lint`, `npm run test:core`, `npm run test:ui`, `npm run test:electron`, `npm run test:cli`, `npm run test:architecture`.
- [x] **Step 5: commit.** `feat(apps-gateway): a gateway's document holds who may sign in, the session, a rotation and a raw block`

### Task 1.3: versions, drafts, secrets and events

**Files:**
- Modify: `packages/core/src/config/config-repository.ts` (the columns, the two indexes, and the reads and writes below)
- Modify: `packages/core/src/agents/claude-apps-gateway/supervisor/versions.ts`
- Modify: `packages/core/src/contracts/app.ts` (`AppsGatewayEvent` actions and fields, the record without `activeVersion`)
- Modify: `packages/core/src/config/config.ts`, `supervisor/registry.ts`, `supervisor/supervisor.ts`, `supervisor/create.ts` (every read of `activeVersion`)
- Modify: `packages/ui/src/pages/home/components/apps-gateway-process.tsx` and `shared/apps-gateway-process.ts` (the Process list's words for `publish` and `rollback`, with the basis)
- Test: `packages/core/test/unit/agents/claude-apps-gateway-versions.test.mjs`; the fixtures typed with `activeVersion` (`packages/ui/test/component/apps-gateway-activity.test.tsx:89`, `component/apps-gateway-process.test.tsx:13`, `unit/apps-gateway-process.test.ts:12`); `apps-gateways-unreadable-config.test.mjs:132` and `apps-gateways-config.test.mjs:96,122-125,139-144`, which expect an entry with a bad or missing `activeVersion` to be skipped; `claude-apps-gateway-create.test.mjs:157`, which asserts the field; `web-management-server.test.mjs:969`, which expects an entry with `activeVersion: 0` to be skipped

- [x] **Step 1: the save's request,** in `contracts/app.ts`, so PR 1 and PR 3 build one shape: `AppsGatewayDraftRequest = { gatewayId: string; updatedAt?: string; note?: string; fields: { adminGroups; autoIncludeBuiltinModels; drainSeconds; extra; oidc: { allowedEmailDomains; allowedGroups; clientId; groupsClaim?; issuer }; ttlHours }; secrets?: { clientSecret?: string; postgresUrl?: string; upstreamApiKey?: string }; signing?: { rotate?: true; drop?: number[] } }`. `drop` holds positions in the list, never 0. `updatedAt` is absent when the caller saw no draft. **Corrected by PR 270's review, 2026-12-04 UTC:** `updatedAt` is required and is the time of what the editor loaded, the draft's when there is one and the active version's when there is none. With it absent, an editor that loaded version 1 could save after version 2 went live and undo it.
- [x] **Step 2: failing tests.**
  - `listAppsGatewayVersions` returns every version newest first with `author`, `note` and `updatedAt`;
  - `readAppsGatewayVersion(gatewayId, number)` reads one, and throws for a hash that does not match;
  - `saveAppsGatewayDraft` creates the draft from the active document when there is none, takes the next number, and a second save with a stale `updatedAt` fails with the draft's message;
  - a save with a new secret value writes a new reference, the old one stays while version 1 names it, and a later discard of the draft deletes the new one;
  - a save whose draft write fails leaves no new reference behind;
  - a second draft, and a second candidate, written straight to the repository, fail on the index;
  - `markAppsGatewayCandidate` refuses anything but the draft; `promoteAppsGatewayVersion` (candidate to active and the old active to superseded, in one transaction), `failAppsGatewayVersion` (with lines) and `returnAppsGatewayDraft` each refuse a version that is not the candidate, and each writes `updated_at`;
  - a draft save that changes `listen`, or the kind of the upstream, is refused by name;
  - a draft save, a discard and a copy are each refused while a version is a candidate, with "A publish is running.";
  - `copyAppsGatewayVersionToDraft(gatewayId, number, note)` replaces an existing draft and keeps the copied references;
  - an event with action `publish`, a `basis` and a `detail` is read back, and an unknown action is still skipped;
  - a config that holds `activeVersion` on an owned record parses, and the field is gone from what is saved.
- [x] **Step 3: write it,** in two commits so each can be read alone. State changes are functions of the repository inside `runTransaction`. The sweep of unnamed references runs in the same transaction.
- [x] **Step 4: checks,** as Task 1.2 Step 4, before each commit.
- [x] **Step 5: commit.** `feat(apps-gateway): numbered versions with a draft and their states`, then `feat(apps-gateway): a secret value per reference, and the events of a publish`

### Review and landing of PR 1

- [x] A reviewer on another model reads the whole branch in a `git archive` copy and runs it. Confirmed findings are fixed on the branch, each with a test that failed first.
- [x] The PR opens on the owner's word.

### PR 1 as built

Merged as PR 270 (`c5cbc951`) on 2026-12-04 UTC, not released. Two review rounds ran: a whole-branch review with 24 mutations before the PR opened, then five review agents with 41 more before the merge. What they left open is F-GATEWAY-112 in the register. F-GATEWAY-92 is closed for the delete.

What differs from the text above:

- **A draft save's `updatedAt` is required** (Task 1.3, Step 1, corrected in place). The repository compares it inside the save's transaction with the draft's row, or with the active row when there is no draft. A new draft's time is forced later than the version it was checked against.
- **`markAppsGatewayCandidate(gatewayId, number, updatedAt)` takes the time the publisher loaded** and compares it in its own transaction, because a draft save does not wait in the supervisor's queue. Step 1 of the publish calls it with that time and needs no check of its own.
- **A third partial unique index** allows one `active` row per gateway.
- **The one-time clear of Task 1.1 was needed.** Builds 9.3.0 to 9.4.0 stored an admin key under a bare UUID. Each is cleared once at the first open, with one warning that names the gateway, and the key is entered again.
- **Signing-secret variables count from 1**, `${APPS_GATEWAY_JWT_SECRET_1}`. The hash pins it.
- **A version that cannot be read says why** in its message, and a failed start's event names the version the start read.
- **`saveAppsGatewayDraft(request, author?)` and `copyAppsGatewayVersionToDraft(gatewayId, number, note?, author?)`** take the author as a parameter, because the request holds none.

What PR 2 builds first, because the publish calls it and PR 1 did not build it:

- One transaction from `draft` to `active` for step 4 of the publish, "the same bytes". The repository's state change has `draft` to `candidate` and `candidate` to `active` only.
- A writer for `binary_version`. The column and the read exist, and nothing writes it.
- An exported reader for the candidate, for the recovery after a kill. The list of versions fails on one version that cannot be read, so the recovery must not go through it.

For PR 3: the copy into the draft replaces an existing draft with no check of what its caller loaded, a draft's scalar fields are not checked to be strings, and a save that sends no `note` clears it, so the editor sends the loaded note back.

## PR 2: the trial, the swap and the publish

Branch `feat/apps-gateway-publish`, from `main` after PR 1. Nothing calls `publishAppsGatewayVersion` but its tests.

### Task 2.1: a gateway process that is not the live one

**Files:**
- Modify: `packages/core/src/agents/claude-apps-gateway/supervisor/gateway-process.ts` (`spawnAppsGateway` and `appsGatewayEnv` take the config file, the log file and the two folders; `drainMs` is passed)
- Modify: `packages/core/src/agents/claude-apps-gateway/supervisor/supervisor.ts` (the readiness wait and `end()` become exported functions that take the config path, the listen address and the timings, with `waitForIdentity`; the supervisor calls them, and `spawnGateway` takes the version it starts)
- Modify: `packages/core/src/agents/claude-apps-gateway/supervisor/ownership.ts` (the marker and `parseMarker` hold the version number and the drain; a new write sets them and clears the pid before a spawn; `recordAppsGatewayProcess` keeps them)
- Create: `packages/core/src/agents/claude-apps-gateway/supervisor/trial.ts`
- Modify: `packages/core/test/support/fake-apps-gateway.mjs`
- Modify: `packages/core/src/agents/claude-apps-gateway/supervisor/create.ts` (`:173, :199`, the callers of `appsGatewayEnv`)
- Test: `packages/core/test/unit/agents/claude-apps-gateway-trial.test.mjs`; the process, registry and supervisor tests, which call the changed spawn and env functions; `claude-apps-gateway-ownership.test.mjs:73,84,105-106,139`, whose exact comparisons must still hold for a marker with no version

- [x] **Step 1: the fake gateway.** It keeps its file modes. It also reads a marker out of the config file it is given, because a candidate's trial and the active version's trial share one folder: a top-level `"fake": {"mode": "exit" | "never-ready" | "ready"}` that a test renders through `extra`. It appends each signal it gets and the value of `CLAUDE_GATEWAY_DRAIN_TIMEOUT_MS` to a file beside its config file, and a `"fake": {"exitAfterMs": N}` makes it take that long to exit on SIGTERM. It writes its lines to stderr as the real one does.
- [x] **Step 2: failing tests.** `trialAppsGateway(gateway, version, secrets)`:
  - starts the fake on a port that is not the document's, with a config file, log and folders under `<stateDir>/trial`, and answers `{ ok: true }` when it is ready, with no process left;
  - answers `{ ok: false, lines }` for a fake that exits, with the secrets hidden in the lines and no line of it in `<stateDir>/gateway.log`;
  - answers `{ ok: false }` at the readiness limit for one that never is, and ends it;
  - answers `{ ok: false }` when the process that answers at the end is not the one it started;
  - empties `<stateDir>/trial` and ends a process left on the trial's config path before it starts;
  - the live supervisor's `snapshot()` is unchanged by a trial beside it.
- [x] **Step 3: write it.** `freeLoopbackPort()` binds port 0 on `127.0.0.1`, reads the port and closes. A port taken in the instant between is not retried: the trial fails with the gateway's own line, and a failed version can be published again.
- [x] **Step 3b: the binary a start names (Q-1, decided 2026-12-04 UTC).** The fall back of `findAppsGatewayBinary` stays (`gateway-process.ts:60-67`), and it stops being silent. Failing tests first, in the supervisor's test file: the outcome of every `start` and `restart` event of a process that was spawned keeps "Running, pid N." first (`claude-apps-gateway-supervisor.test.mjs:375` matches it) and then names the binary that was started, and a refusal before the spawn keeps its words as they are (`:452` compares one exactly); a record whose `binaryPath` is not an executable file starts on the `claude` of the test's own `PATH`, and the event names both paths; with no `claude` anywhere the refusal names the missing path beside today's words (`supervisor.ts:251`), in a test that points `process.env.PATH` and `process.env.HOME` at scratch folders and restores them, because the supervisor searches `process.env` and a developer's machine has `~/.local/bin/claude`; a record with no `binaryPath` names one path and no missing one. The create's refusal of a named path that is not executable is unchanged.
- [x] **Step 4: checks and commit.** `feat(apps-gateway): a trial boot of a version beside the live gateway`

### Task 2.2: the swap, and the stop's wait

**Files:**
- Modify: `packages/core/src/agents/claude-apps-gateway/supervisor/supervisor.ts`
- Modify: `packages/core/src/agents/claude-apps-gateway/supervisor/registry.ts` and `packages/core/src/contracts/app.ts` (Q-2: the read with no supervisor here, and `unwatched?: true` on a running process)
- Test: `packages/core/test/unit/agents/claude-apps-gateway-supervisor.test.mjs`, and `claude-apps-gateway-registry.test.mjs` beside it for the read with no supervisor. Two existing tests assert what Q-2 and the marker's rule reverse, and are rewritten: `claude-apps-gateway-supervisor.test.mjs:743-757` ("once its owner died it reads stopped, and its start() adopts") must record the active version in the marker, read running and unwatched, and adopt; and `packages/core/test/integration/agents/claude-apps-gateway-two-supervisors.test.mjs:131` must read running and unwatched after the winner is killed

- [x] **Step 1: failing tests.** The supervisor's swap, called inside a queued act:
  - on a running gateway ends the old process, starts on the new file, and answers ready, with the ownership row held by this process at every point (read between the stop and the start through a hook on the timings);
  - records no `restart` event and schedules no restart after a good swap;
  - with a candidate that never becomes ready, writes a fresh render of the active version, is ready on it, and answers restored with the candidate's lines;
  - with neither ready, answers not restored and leaves the supervisor in its restart backoff;
  - on a crashed gateway with a restart pending, cancels the restart and starts on the new file, and the Process snapshot shows no exit of the old process as its last;
  - the old process is waited its own drain, on a supervisor made with no `stopLimitMs`: started with 3 s and swapped for a version of 1 s, a fake that takes 2 s to exit is not SIGKILLed, and one that takes 9 s is;
  - `runStop` waits the marker's drain plus the margin, 125 s for a marker with none (checked through the wait it computes, not by waiting), and a `stopLimitMs` set by the caller wins;
  - a claim that rewrites the marker keeps the drain and the version;
  - the marker holds the new version and no pid between the file's write and the process's identification (a hook on the timings);
  - a start that finds a process on the config path the marker does not name, or names with another version, or with none, ends it and starts the active version; one the marker names with the active version is adopted;
  - no SIGHUP is ever sent (the fake's signal file);
  - Q-2, decided 2026-12-04 UTC: a gateway that runs with no LLM Router watching it reads as running. One function reads the ownership marker, and both `appsGatewayProcessSnapshot` with no supervisor in the process (`registry.ts:139-146`) and the snapshot of a supervisor that was refused as owned elsewhere (`supervisor.ts:406-412`) call it. With the owner gone, the marker naming the active version's number, and its pid a process that `isGatewayProcess` accepts for this gateway's config file, the answer is `{ pid, restarts: 0, since, state: "running", unwatched: true }`, with `since` the time of the read, because the marker's start is not a time on Linux (`process-identity.ts:12-16`). This is the trust rule of "The marker" above. A marker that names a dead process, a live process that is not this gateway, another version, or no version reads `stopped`. A live owner still reads `owned-elsewhere`. The read claims nothing and writes nothing. A supervisor that holds the gateway never sets `unwatched`.
- [x] **Step 2: write it.** The swap does not go through `runStop`, which releases the row (`supervisor.ts:373`).
- [x] **Step 3: checks and commit.** `feat(apps-gateway): a swap onto a new file that keeps the claim and restores on failure`

### Task 2.3: the publish

**Files:**
- Create: `packages/core/src/agents/claude-apps-gateway/supervisor/publish.ts`
- Modify: `packages/core/src/agents/claude-apps-gateway/supervisor/supervisor.ts` (`publish(run)` as a queued act and its handle; a leftover trial ended after the claim and in stop; a candidate found at a start goes back to draft)
- Modify: `packages/core/src/agents/claude-apps-gateway/supervisor/registry.ts` (the publish reaches the gateway's supervisor; quit and remove refuse it; remove ends a leftover trial)
- Modify: `packages/core/src/agents/claude-apps-gateway/supervisor/versions.ts` and `packages/core/src/config/config-repository.ts` (the three functions "PR 1 as built" lists: draft to active in one transaction, the writer of `binary_version`, the reader of the candidate)
- Test: `packages/core/test/unit/agents/claude-apps-gateway-publish.test.mjs`

- [x] **Step 1: failing tests,** one per row of "The publish":
  - a good draft on a running gateway: `published`, `restarted: true`, the version active, the old one superseded, one `publish` event with the basis it was given;
  - a draft with the active version's bytes: `published`, `restarted: false`, no checks, the pid unchanged, no trial folder written;
  - a draft that differs only in a secret's reference is trialled and swapped, not adopted;
  - on a crashed gateway a draft with the active version's bytes is trialled and started;
  - a draft whose trial fails while the active version's trial passes: `failed`, with lines, the pid unchanged;
  - both trials fail: `outage`, the version a draft again, the pid unchanged;
  - the trial passes and the swap does not: `failed` after a restore, and `outage` when the restore fails too;
  - a stopped gateway: `refused` with "Start the gateway to publish.", the version still a draft, no event, and no owner left on the ownership row;
  - a crashed gateway with a restart pending, and one with none after a refused start: `published`, started on the new file, nothing pending;
  - an error thrown in the promote, after the old process was ended: the active version is running again, the version is a draft, and the act rejects; when the active version cannot start either, a restart is due;
  - a missing secret: `refused`, the version still a draft, no trial run;
  - a stop called during the trial runs after the publish, and the gateway is stopped at the end on the new active version;
  - a remove called during the trial runs after the publish, and no process and no folder is left;
  - a publish during quit, and during a remove, is refused;
  - a gateway owned by another process is refused with its owner;
  - a `failed` version is refused, and publishes after it is copied into the draft;
  - a publish that carries a stale `updatedAt` is refused with the draft's message;
  - a draft that changes only `drainSeconds` is trialled and swapped, not adopted;
  - on a crashed gateway, a refused preflight, a failed trial and an outage at the trial each leave the pending restart in place;
  - an error thrown inside the act leaves the version a draft and the act rejects;
  - a gateway with no supervisor in this process and a live process on its config path that the marker names with the active version is adopted and published to as running;
  - the resolver is called once, after the state is read, with the process's state, and a resolver that throws answers `refused` with its message;
  - a candidate found at a start with a gateway running whose marker names the candidate, or names no version: the gateway is restarted on the active version and the candidate is a draft; with the marker naming the active version, nothing is restarted;
  - a trial process left behind is ended at the next start, at a stop, at a remove and at a quit;
  - Q-4, decided 2026-12-04 UTC: every `publish` and `rollback` event carries the `detail` of step 9, for a publish of the same bytes too, which never has a candidate. The hash is not the version's `sha256`, which is the hash of the rendered file and leaves out the drain time and the secret references. Two publishes of one number that differ only in `drainSeconds`, or only in a secret's value, write two different hashes. Two publishes of an unchanged draft write the same one. A draft's number is still the one after the highest stored, and a discarded draft's number is used again;
  - a publish over a process the marker does not name with the active version is `refused` with "Start the gateway to publish.", and the process is still running;
  - Q-1: the `publish` event of a swap, and of a start on a crashed gateway, names the binary that was started.
- [x] **Step 2: write it.**
- [x] **Step 3: a Linux run.** The three test files of this PR in `node:24-bookworm-slim`, as phase 4a ran its supervisor tests. Record the counts in the PR body. Run at `c9259c73` with the four other apps gateway test files: 193 tests, 192 passed, one older registry test skipped as root. Not rerun at the merged head.
- [x] **Step 4: checks and commit.** `feat(apps-gateway): a publish that trials a version, swaps onto it and takes it back when it fails`

### Review and landing of PR 2

- [x] Tasks 2.1 and 2.2 may be opened as a PR of their own before Task 2.3, on the owner's word, if the branch is large to read as one. Not used: the three tasks opened as one PR.
- [x] A reviewer on another model in a `git archive` copy, told to break the publish: a kill of LLM Router between the stop and the start, a second LLM Router starting during it, a trial left running, a stop and a remove called during it. Confirmed findings are fixed with a test that failed first.
- [x] The PR opens on the owner's word.

### PR 2 as built

Merged as PR 271 (`cd844048`) on 2026-12-04 UTC, not released. Three review rounds ran: the parent's read of each task's diff, a whole-branch review in a `git archive` copy with seven attack tests and 52 mutations before the PR opened, then six review agents before the merge. What they left open is F-GATEWAY-113 in the register. The Intel Mac job failed once on the first head, because five publish tests read a restart as pending under the registry's 1 s backoff, and they now hold it through timings a test sets on the registry.

What differs from the text above:

- **The supervisor's handle is `{ process(), recover(), swap(candidate, active), trial(version) }`.** There is no `release()`: the act lets the row go itself when it ends stopped. `swap` takes both versions, because the restore needs the active one and the act holds it. `recover()` carries the rule for an error after the old process was ended, and it leaves a restart due whatever it meets.
- **"The same bytes" is one hash of the stored document,** the hash a publish event carries. It is stricter than the three comparisons above, so its error is a restart that was not needed.
- **A publish of the same bytes renumbers the ownership marker** (`recordAppsGatewayVersionNumber`), which step 4 did not say. Without it the next start would not vouch for the running process.
- **A swap whose candidate is refused before the old process is touched leaves that process running and watched.** Every refusal a start can make before a file, the marker or a signal is in `prepareSpawn`. The swap then answers `restored` with no `started`, and the event says the running gateway was not touched.
- **A candidate left by a kill goes back to draft at a publish's claim too,** not only at a start, because a publish that adopts the gateway runs no start. Step 1 has no "a version is candidate" refusal.
- **Once a promote or an activate has committed, the answer is `published`.** The binary's version, the marker's number and the event are written after it, and a failure of one is a warning. The event's write never throws, so a `failed` or an `outage` keeps its lines.
- **A stop cancels a restart that a publish scheduled.** A stop, a remove or a quit called during a publish that ends in an outage would otherwise be undone a second later.
- **The marker's drain is used only for the process it names.** A marker written for a spawn names no pid, so the process found is given the wait of an unknown drain.
- **The 5 s after the drain is a timing,** `drainMarginMs`, with `beforeSpawn` beside it as the tests' hook. The registry takes timings from a test through `setAppsGatewaySupervisorTimings`.
- **A publish refused on a gateway with no supervisor in the process leaves none,** so the boot's start still starts the gateway.
- **A start reads the active version before it looks for the binary,** so a refusal for a missing `claude` records the version.
- **`checks` is an empty list.** Step 10 is Task 3.2's.
- **The fake gateway has more modes than Step 1 lists:** `exit-after-ready`, `sleep-after-ready`, a `fake-exits-when` file, `"check": "fail"` and `"fail-blank"`, `"lines": N` and `"exitAfterMs"`.

For PR 3:

- `preflightAppsGatewayVersion(gateway, document, limitMs?)` is exported for `checkAppsGatewayDraft`. It answers the binary's version or the problems, and not the binary's path or the live gateway's version, which Task 3.2 asks for.
- The resolver is called once, after the refusals by the gateway's state and before the preflight, and an error it throws answers `refused` with its message. Two tests pin that order.
- A running process read with no supervisor carries `unwatched: true`. Task 4.1 writes its words.
- A publish whose active version cannot be read rejects, where the other refusals answer `refused`.
- What "PR 1 as built" lists for PR 3 is unchanged.

## PR 3: who may publish, and the RPC methods

Branch `feat/apps-gateway-publish-rpc`, from `main` after PR 2.

### Task 3.1: the publisher

**Files:**
- Create: `packages/core/src/agents/claude-apps-gateway/supervisor/publisher.ts`
- Modify: `packages/core/src/agents/claude-apps-gateway/supervisor/gateway-process.ts` (the scan of sign-ins) and `packages/core/src/agents/claude-apps-gateway/status.ts` (`readAdmin` is exported)
- Modify: `packages/core/test/support/fake-apps-gateway.mjs` (an admin route and `/managed/settings` whose answers a test sets, and `/v1/models`)
- Test: `packages/core/test/unit/agents/claude-apps-gateway-publisher.test.mjs`

- [x] **Step 1: failing tests.** `resolveAppsGatewayPublisher(target, gateway, process)` answers the actor and the basis, or throws "Sign in to this gateway as an admin to publish.". It tries the bases in the order `admin`, `gateway-down`, `no-admin-group`, `sign-in-failing`, and the first that holds is the one recorded:
  - a session the gateway answers 200 to on the admin read: the person, `admin`;
  - a session it answers 401 to with `/managed/settings` answering, and one it answers 403 to, on a ready gateway with an admin group: refused;
  - the process `crashed`, with or without a restart pending, or `running` while `readAppsGatewayStatus` answers not ready or unreachable: the person when there is a session, else the operator, `gateway-down`;
  - the process `stopped`: this basis does not apply (the publish itself refuses a stopped gateway);
  - a crashed gateway that came back before the act ran is judged as running: `gateway-down` does not hold;
  - the active version has no admin group: `no-admin-group`;
  - no admin session, and the gateway's log holds a `session.mint` whose result is not `success` after the active version's `updatedAt`, and no `session.mint` or `session.refresh` with `success` after it: `sign-in-failing`;
  - a failed `session.refresh` alone: refused. One person's refresh fails for reasons that are not the gateway's, an account disabled at the identity provider among them;
  - the same log with a successful refresh after that time, before or after the failure: refused;
  - the failure behind 300 later `auth.denied` lines and 300 `device.authorize` lines is still found, and a success behind them still refuses;
  - a log cut past that time with no failure in it: refused;
  - an expired session with no refresh is treated as no session.
- [x] **Step 2: write it,** on `readAdmin` (`status.ts:97-118`) and a scan of its own in `gateway-process.ts`, over every line the log read returns, for `session.mint` and `session.refresh` after a time. The Activity read is not used: it stops at the newest 200 of a kind, and its kinds mix these events with others. The scan returns no text, so it needs no secret to hide. The admin answer is read inside the publish act, never cached.
- [x] **Step 3: checks,** as Task 1.2 Step 4.
- [x] **Step 4: commit.** `feat(apps-gateway): a publish needs a gateway admin, or one of three recorded reasons`

### Task 3.2: the checks from outside and the binary's version

**Files:**
- Modify: `packages/core/src/agents/claude-apps-gateway/supervisor/publish.ts`
- Test: `claude-apps-gateway-publish.test.mjs`

- [x] **Step 1: failing tests.** After a promotion the answer's `checks` holds `reachable`, `models` and `admin`. `reachable` is ok for a 401 and not for a 403. `models` and `admin` are `skipped` with "No one is signed in." when there is no session, and carry the fake's status in their detail otherwise. A failed check leaves the version active. A publish that throws after its candidate was marked writes its event before it rethrows, with `"result": "fault"` in `detail` and an `outcome` sentence: before the swap, or when the swap refused before it touched the running gateway, that the publish failed with an error and the gateway's process was not touched, which holds on a crashed gateway too; from the swap on, which cannot tell whether a throw came before or after the old process ended, that the publish failed with an error during the swap and LLM Router starts the active version again if the gateway is not running (F-GATEWAY-113, decided by the owner on 2026-12-04 UTC; `result` has four values from here, and Q-4's three are unchanged). The version row holds the `binaryVersion` the preflight read. The preflight's answer holds it too, with the live gateway's version from its landing page when it can be read.
- [x] **Step 2: write it, run the checks as Task 1.2 Step 4, and commit.** `feat(apps-gateway): three checks from outside after a publish, and the binary a version was tried on`

### Task 3.3: the RPC methods

**Files:** the seven places of each method (`contracts/app.ts`, `contracts/ipc-channels.ts`, `web/management-server.ts`, `electron/src/main/ipc.ts`, `electron/src/main/preload.ts`, `ui/src/types/electron.d.ts`, `ui/src/web-client-bridge.ts`), `supervisor/registry.ts`, and `packages/core/test/unit/web/web-management-server.test.mjs`.

| Method | Does | Needs the publisher |
|---|---|---|
| `getAppsGatewayVersions` | The versions newest first, the draft's document, `appsGatewayEditorsVersion`, and which secrets the draft has a new value for (names, never values) | no |
| `saveAppsGatewayDraft` | Saves the draft: the typed fields, `extra`, new secret values, rotate, drop a secret, a note. Answers the draft or its problems | no |
| `discardAppsGatewayDraft` | Deletes the draft and sweeps its secrets | no |
| `checkAppsGatewayDraft` | The preflight of step 3 and nothing else | no |
| `publishAppsGatewayVersion` | The publish | yes |
| `copyAppsGatewayVersionToDraft` | Copies a version into the draft, replacing one that exists. How a failed version is corrected and published again | no |
| `rollbackAppsGateway` | Copies a superseded version into the draft, with the note "Rollback to version N", and publishes it. It carries `draftUpdatedAt`, the `updatedAt` of the draft the caller saw, or none, and is refused with the draft's message when the stored draft differs. The copy and the publish are one queued act, and a caller who may not publish is refused before anything is copied | yes |
| `exportAppsGatewayVersion` | `{ filename, yaml, envNames }`: the rendered file with the real address and `${VAR}` names, and the names it needs. No value | no |

- [x] **Step 1: failing tests** over the web RPC: each method answers for an owned gateway and is refused for a remote one; a save's answer, the list and the export hold no secret value (the test stores a known value and searches the JSON); a publish with no session on a ready gateway with an admin group is refused with the publisher's message; a publish as an admin answers `published`; a rollback writes an event with the action `rollback`; a rollback by a caller who may not publish, and one that carries a stale `updatedAt`, each leave the draft as it was.
- [x] **Step 2: write them,** each beside `getAppsGatewayProcess`. The web handler takes the admin handle as the Process acts do (`management-server.ts:552`), and the Electron handler the stored session as they do (`ipc.ts:312-322`).
- [x] **Step 3: checks,** all five suites and `npm run test:architecture`. `tests/architecture/web-rpc-contract.test.mjs` checks the server's handlers against the client's, and the type check covers the typed places. Read the other places against the list by hand.
- [x] **Step 4: commit.** `feat(apps-gateway): the RPC methods for versions, the draft, a publish, a rollback and an export`

### Review and landing of PR 3

- [x] A reviewer on another model in a `git archive` copy, told to get a publish through without an admin and to get a secret's value out of any answer. Confirmed findings are fixed with a test that failed first. A fault that is a security hole is written up in `private/` only.
- [x] The PR opens on the owner's word.

### PR 3 as built

Merged as PR 272 (`37d7148d`) on 2026-12-04 UTC, not released. Three review rounds ran: the parent's read of each task's diff, a whole-branch review in a `git archive` copy with attack tests and 34 mutations before the PR opened, then six review agents before the merge, one of which ran six more mutations. No round got a secret's value or the publisher's access token into an answer, an event, a log line or an error. What they left open is F-GATEWAY-114 in the register.

What differs from the text above:

- **`sign-in-failing` also needs the log read to reach back to when the active version went live.** The scan answers `{ failedMint, reachesBack, succeeded }`. It reaches back when the log was never cut, or when the oldest audit line read is not later than that time. The first trim that finds no `gateway.log.cut` in the state folder writes it before its cut, and nothing removes it. A trim that cannot write it cuts nothing and does not throw.
- **The final refusal has three sentences.** A stored session that could not be loaded refuses with that error's message, after the four bases were tried, so a down gateway is still published to. An admin read that failed or answered an error refuses with "LLM Router could not check whether you are an admin of this gateway", and the error when there is one. Every other case keeps "Sign in to this gateway as an admin to publish.".
- **The publisher carries the unexpired session it was resolved with,** as an optional `session`, and the three checks ask with it. It reaches no event, answer or log.
- **The checks run only after a swap or a start.** A publish of the same bytes answers an empty `checks`. A check request that fails is `ok: false` with the failure and its cause in `detail`, and the publish stays `published`.
- **The fault event (F-GATEWAY-113) has two sentences.** "Publishing version N failed with an error. The gateway's process was not touched." before the swap, and after a swap that refused before it touched the process. "Publishing version N failed with an error during the swap. LLM Router starts version M again if the gateway is not running." from the swap on. `AppsGatewayPublishDetail` in `contracts/app.ts` is the type of the event's `detail`, and `result` has four values.
- **The preflight answers `{ binaryPath, binaryVersion, liveVersion? }`,** and its type moved to `contracts/app.ts`.
- **The rollback's request carries `draftUpdatedAt`,** not `updatedAt`: the draft's as the caller saw it, absent when it saw none. It is refused for a version that is not superseded, and the order inside its act is the source's state, the draft's check, the publisher, the copy, the publish.
- **The list answers `{ editorsVersion, newSecrets, versions }`.** The draft is one of `versions`. `newSecrets` names the draft's secrets whose reference differs from the active version's.
- **A save answers `{ draft }` or `{ problems }`,** and every error of the save is a problem, a fault of the store among them. A discard answers nothing. The check takes the gateway and checks its draft. The export's file is `gateway-v<N>.yaml`, and `envNames` is the list of names.
- **A typed field that is not text is refused at the render, and the raw block is copied through JSON text before its `${` check.** "PR 1 as built" left the first for PR 3.
- **`registry.ts` and `publish.ts` import each other.** Every use is inside a function.
- **The fake gateway answers from a `fake-answers` file:** a path, or a path, a space and the authorization header, to a status or `"destroy"`. `/v1/models` answers 401 with no authorization header and 200 with one.

For PR 4:

- A `published` answer's `checks` is empty exactly when `restarted` is false. The page keys on `restarted`.
- A stale draft is told from other refusals only by its sentence, "The draft changed since you opened it.", in a save's `problems` and in a refused publish or rollback.
- An editor with no draft sends a save the active version's `updatedAt`, and sends a rollback no `draftUpdatedAt`.
- A copy replaces the draft with no check of what the caller loaded, and a discard deletes it the same way. A rollback refused after its copy by the preflight leaves the copy as the draft, and so do an outage and an error. A failed trial or restart marks the copy Failed and leaves no draft. The confirmations say so. (Corrected 2026-12-04 UTC by the review of PR 4: this line said a failed trial leaves the copy as the draft, and `runPublish` fails the version.)
- A save that sends no `note` clears the note.
- The event line shows the first 8 characters of `document` (Q-4) and must show the `fault` result.
- What "PR 2 as built" lists for PR 4 (`unwatched: true`) is unchanged.

## PR 4: the Config section, the guide and the proof

Branch `feat/apps-gateway-config-section`, from `main` after PR 3.

### Task 4.1: the words and the form's state

**Files:**
- Create: `packages/ui/src/pages/home/shared/apps-gateway-config.ts`
- Modify: `packages/ui/src/pages/home/shared/apps-gateway-process.ts` (Q-2 and Q-4)
- Test: `packages/ui/test/unit/apps-gateway-config.test.ts`, `packages/ui/test/unit/apps-gateway-process.test.ts`

- [x] **Step 1: failing tests** for pure functions, since the UI tests render static markup and cannot click:
  - the form's reducer: load a draft, change each field, add and remove a list entry, set and clear a secret's new value, rotate, drop, and "changed" is true only when something differs from what was loaded;
  - `extra` typed as text: valid JSON of an object is accepted, anything else gives "The raw block must be a JSON object.", a reserved key and a `${` give the server's words;
  - the state's label for each of the five states, with `candidate` as "Publishing";
  - the confirmation's text: it names the version; says connections are refused for up to the drain time and a reply still streaming then is cut; adds the signing-secret line when the list no longer holds the active version's first secret, and not for a rotation; adds "After this, the gateway names no admin group, and a publish will need no admin." when the candidate has none; and shows the binary's version beside the live gateway's when the two differ;
  - the rollback's confirmation names the draft it discards, and the secret values typed into it, when there is one;
  - the result's lines for each of the four outcomes, for each message a `refused` can carry, for `restarted: false`, and for each check ok, failed and skipped;
  - the version warning: none when the gateway's version equals `appsGatewayEditorsVersion`, "older" and "newer" wording otherwise, none when the version is unknown;
  - the basis's label for each of the four;
  - Q-2, decided 2026-12-04 UTC, in `shared/apps-gateway-process.ts` and its test: a running process with `unwatched` reads "Running as process N. No LLM Router is watching it, so it is not restarted if it exits. Start takes it over.", with no "since", and the Config section does not show "Start the gateway to publish." for it;
  - Q-4: the line of every `publish` and `rollback` event shows the first 8 characters of `document` from its `detail`, and an event whose `detail` does not parse shows none.
- [x] **Step 2: write it, run `npm run typecheck`, `npm run lint` and `npm run test:ui`, and commit.** `feat(apps-gateway): the Config section's words and form state`

### Task 4.2: the section

**Files:**
- Create: `packages/ui/src/pages/home/components/apps-gateway-config.tsx`
- Modify: `packages/ui/src/pages/home/components/apps-gateway.tsx` (mount it after the Process panel, for an owned gateway, keyed by the gateway, with a read counter of its own raised by Check again; a publish or a rollback that answers re-reads the statuses and raises the Process, Activity and Config counters)
- Modify: `packages/ui/src/pages/home/components/apps-gateway-first-run.tsx` (share the fields the two forms have in common, without changing what the first-run form shows)
- Test: `packages/ui/test/component/apps-gateway-config.test.tsx`

- [x] **Step 1: failing component tests,** static markup: the title "Config"; the version list with number, state, author, time and note; the active version marked; "Edit" when there is no draft and the draft's form when there is; password fields for secrets that show "A value is saved." and never a value; the raw block as a labelled text area with the line "This block is stored and exported as you type it. Do not put a secret in it."; the buttons Check, Save draft, Discard draft, Publish; "Roll back to this version" on each superseded version, "Copy to draft" on each failed one, and "Export" on each; the failure lines of a failed version in a focusable, scrollable region; the confirmation block before a publish, as Remove's is (`apps-gateway-process.tsx:84-98`); the result with its checks and what cannot be checked before a person signs in; the version warning; the error box for a failed load.
- [x] **Step 2: write it.** `ConfigSection` is markup and `AppsGatewayConfigPanel` holds the load and the acts, as the Process panel does. An act in flight disables the buttons. The export hands the text to the browser as a file the way the app's existing export does: find it before writing, and if there is none, write the text into a read-only text area with a Copy button and say so in the PR body.
- [x] **Step 3: checks.** `npm run typecheck`, `npm run lint`, `npm run test:ui`, `npm run build:assets`, then `git checkout -- packages/core/models.json packages/ui/src/generated`.
- [x] **Step 4: commit.** `feat(apps-gateway): the Config section for a gateway LLM Router runs`

### Task 4.3: the guide and the proof

**Files:**
- Modify: `docs/src/content/docs/en/guides/claude-apps-gateway.md`
- Create: `docs/superpowers/research/2026-12-04-apps-gateway-phase-5/proof.md`

- [x] **Step 1: the guide.** Replace "The config cannot be changed yet" (`:99`) with a section "Change a gateway's config": versions and the draft; what a publish does in order, and that it is tried beside the live gateway first; what is checked and the four faults nothing can check before a person signs in; who may publish, the three other cases, and what the rule is and is not; that the raw block is stored as typed; the rotation of the signing secret; rollback, and that it can put back a secret that was rotated out; export; what cannot be edited (the port, the host, other upstreams, admin keys) and why.
- [x] **Step 2: unit box.** The five suites pass on the branch.
- [x] **Step 3: live box, on the real binary,** with the recipe of [`../research/2026-12-03-apps-gateway-phase-4b/proof.md`](../../research/2026-12-03-apps-gateway-phase-4b/proof.md): `llmr serve` built from the branch under `env -i` with a scratch home, Dex and Postgres from the harness, a mock upstream, the real home hashed before and after. Create a gateway with the form, with the mock user's group as its admin group, and sign in. Then, each with its pass condition:
  - publish a draft that sets `ttl_hours` to 9. **Pass:** the gateway is ready, a token minted before answers, the version list shows it active and the old one superseded, and the event names the mock user with the basis `admin`.
  - publish a draft whose raw block holds an unknown key. **Pass:** `refused` with the gateway's line naming the key, the live process's pid unchanged, a request during it answered. Remove the key from the raw block before the next step.
  - publish a draft with a wrong Postgres password. **Pass:** `failed` after the trial, the pid unchanged.
  - stop Postgres and publish a good draft. **Pass:** `outage`, the version a draft, the pid unchanged, no version failed, and the event's basis is `gateway-down`, since a gateway with no database is not ready. Start Postgres again.
  - first, count the requests one boot of the real gateway makes to a mock issuer, discovery and keys included, and write the count down. The two steps below need a mock that answers one whole boot and fails the next, so they are written from that count.
  - the restore. Publish a draft whose issuer is a mock that answers the trial's boot and then answers 404. **Pass:** the trial passes, the swap's start fails, the gateway is ready again on the active version, the version reads `failed` with the gateway's lines, and `<stateDir>/gateway.yaml` equals the active version's render.
  - the kill. Publish a draft whose issuer is a mock that answers the trial's boot and then delays each answer by 2 s, under the 3.5 s after which a gateway gives up on an issuer. Kill `llmr` once the old pid is gone and the new pid exists. **Pass:** the candidate's process is still alive at the next `llmr serve`; after it, the gateway runs under a new pid, `<stateDir>/gateway.yaml` equals the active version's render, no version is a candidate, and the draft holds the candidate's document. Run it twice, the second time killing as soon as the new pid exists, to land before the marker's pid is written. Then discard the draft, and sign in again in the browser, since a restart of `llmr` drops its sessions.
  - the repair. Publish a draft with a wrong client secret. **Pass:** `published`, and the page says what could not be checked. Record whether Activity holds an `auth.denied` from the check with no token. Sign out, and try to sign in. **Pass:** the sign-in fails. Roll back with no one signed in. **Pass:** the rollback publishes with the basis `sign-in-failing`, and a sign-in works.
  - rotate the signing secret and publish. **Pass:** a token from before still answers.
  - stop the gateway and publish. **Pass:** refused with "Start the gateway to publish.".
  - export the active version. **Pass:** the file holds `${VAR}` names, no value, and passes `--check config` with the names set.
  - one screenshot of the section at 1366 wide and one at 390. **Pass:** nothing overflows the card.
  - compare the real home's hashes. **Pass:** no file of the gateway's or LLM Router's changed.
- [x] **Step 4: timing box.** Start the gateway first. The time of a publish from the click to `published`, 5 times, with nothing in flight, and the gap in which a request loop against the gateway is refused. Each of the 5 drafts changes `ttl_hours`, so each restarts: check `restarted: true`. Baseline from the prototype: trial 141 ms, swap gap 152 ms. **Fails at** a refused gap over 2 s.
- [x] **Step 5: write `proof.md`** with what ran, each pass or fail, the numbers and what did not run.
- [x] **Step 6: commit.** `docs(apps-gateway): changing a gateway's config in the guide, and the phase 5 proof`

### Review and landing of PR 4

- [x] A reviewer on another model reads the whole branch in a `git archive` copy.
- [x] The PR opens on the owner's word. It changes what the page can do to a running gateway, so it waits for his review before the merge.
- [x] After the merge: the spec's status line and its build-order row (its corrections are already marked "2026-12-04"); this plan moved to `plans/completed/` with its references repointed; the register rows for what the build leaves open; the release-note lines in `private/release-notes/next-draft.md`.

### PR 4 as built

Merged as PR 273 (`4ef2b4c4`) on 2026-12-04 UTC, not released. One builder built each of Tasks 4.1 and 4.2, a writer the guide, and the live and timing boxes ran on `claude` 2.1.336 at `78e5c59b`: [`proof.md`](../../research/2026-12-04-apps-gateway-phase-5/proof.md). Two review rounds followed, a whole-branch review in a `git archive` copy with six attack tests and 76 mutations before the PR opened, then six review agents before the merge, one of which ran 57 more. Neither round got a secret's value out of the form. Their fixes were not run on the real binary or seen in a browser. What the build leaves open is F-GATEWAY-115 in the register.

What differs from the text above:

- **A confirmation is one value, built when the person asks.** `appsGatewayConfirmation` answers `{ act, lines, number, seen }`, where `seen` is the draft's `updatedAt` as the list showed it then, and `appsGatewayConfirmRequest` builds the request from that value alone. The first build read the time at the click, so a draft another browser saved in between was published or replaced without a word.
- **The form is locked while a confirmation is open,** and a copy or a rollback asked over unsaved changes says they are discarded.
- **Publish runs the check before it asks,** because the confirmation names the binary. A draft the gateway refuses therefore never reaches the publish from the page, and the `refused` answer of the proof's second step was read from the RPC.
- **The check's answer, a confirmation, a result and an error render after the form and before the version list.** A confirmation takes the focus.
- **Export is a text area with a Copy button.** The app's one export to a file is the share cards', which is for images, and its browser download is a fallback that nothing shows saving a file in the desktop app.
- **The result words.** "Failed" says the active version stays active and that the gateway was started again if the version failed after the restart. "Outage" says the gateway may be down. A check that passes reads "The check found no problem with claude X", since a binary with no `--check` answers the same.
- **The check with no token writes `auth.denied` into the gateway's log** once per publish that restarts, and Activity shows it as a refused request. "What stays unproven" left this open with two ways out. The result and the guide say LLM Router made the request. The check stays, because it is the one test for an address rule that blocks LLM Router.
- **A failed check offers "Roll back to version N"** in the result, once the list shows the published version as active.
- **Start and Stop in Process re-read the Config section.**
- **A form opened from the active version starts with an empty note.**
- **An empty raw block is `{}`,** and the raw block's reserved keys are listed in the page as well as in `document.ts`, because the renderer cannot import that module.
- **The old first signing secret cannot be dropped in the save that rotates.** The server refuses position 0, so the drop is a second save.
- **`appsGatewayBasisLabel` was built and deleted:** nothing showed it. The basis reads in the Process history.

## The questions of rows F-GATEWAY-108 to 112, decided 2026-12-04 UTC

Researched on 2026-12-04 UTC on the owner's word, and audited on another model. The evidence, the options and what the audit changed are in [`open-decisions.md`](../../research/2026-12-04-apps-gateway-phase-5/open-decisions.md). None of the five had been decided in an earlier session. **The owner accepted all five as recommended on 2026-12-04 UTC ("Accept all five"), so the fourth column is the decision.** Q-1, Q-2 and Q-4 are written into the tasks named, each marked with its number. Q-3 is work of the Apps gateway UI batch and Q-5 is a stated limit, and neither is built by this plan. The lines added to the tasks were reviewed on another model the same day (the fourth review, above).

| # | Row | The question | Decided | Where it is built |
|---|---|---|---|---|
| Q-1 | F-GATEWAY-108 | A stored `binaryPath` that is gone: start another `claude`, or refuse? | Keep the fall back and say so. Every start's event names the `claude` it started, and the refusal with no `claude` anywhere names the missing path. A refusal has no repair, because nothing can change a stored path. | PR 2, Task 2.1 |
| Q-2 | F-GATEWAY-109 | What the page shows when no supervisor in this process runs the gateway. Today it reads "Stopped" over a gateway that answers, on two paths. | Read the ownership marker in one function that the registry and a refused supervisor both call, and answer "running, and no LLM Router is watching it" for a process `isGatewayProcess` accepts. The Config section's "Start the gateway to publish." hint rests on this reading. | The read in PR 2, Task 2.2. The words in PR 4, Task 4.1 |
| Q-3 | F-GATEWAY-110 | Does the API Keys page warn before a gateway's key is deleted? Nothing makes that key again. | The row names the gateway and has no Remove, and its Edit cannot clear "Trusted forwarder" or set an expiry. | The Apps gateway UI batch (B7). Not this plan |
| Q-4 | F-GATEWAY-112 | A discarded draft's number is used again. | Leave the numbering: a draft is edited in place, so its number never named one document. Write a hash of the stored document into every publish and rollback event. The version's `sha256` will not do, because it leaves out the drain time and the secrets. | PR 2, Task 2.3 |
| Q-5 | F-GATEWAY-112 | Should an admin key's reference name its gateway? | No, a stated limit: only a hand edit of `config.sqlite` reaches the case. If one rule for both kinds of secret is wanted, it costs no migration before the next release. | The register |

## Not in this plan

- Typed editors for `managed` policies, `models`, `access_control`, `pricing`, `telemetry` and the other blocks the raw block holds, the cloud upstreams, admin keys and `billing_group_tag` (P-1).
- A change of port or host (P-4). When it is lifted, the trial must also force a loopback host, and `listen.tls` cannot be tested by a trial that probes over `http`.
- A prune of old versions, and the delete of one kept secret value (P-5).
- The count of requests in flight (P-6).
- A publish to a stopped gateway (P-7).
- `claim`, `verdict`, `cancel`, the supervisor's name in the record, and a candidate that waits: phase 6.
- A Config section for a remote gateway, and authoring a version for one: phase 6.
- A check of the client secret before a publish. The prototype found one that works on Dex only.
- A real request to the upstream after a publish. It costs a request and tokens.
- A gate on start, stop and remove. The spec asks for a record of them, which phase 4a keeps.
- The open rows F-GATEWAY-95 and F-GATEWAY-105 to 111, but for what a task here names. The questions of rows 108 to 112 are decided in the section above.

## What stays unproven after this plan

- Linux beyond PR 2's container run of three test files, and the Docker image.
- The desktop app's quit during a publish. It belongs to the VM pass with the desktop quit of phase 4a.
- A `claude` that updated itself since the live gateway started. The trial then runs a newer binary, which can migrate the shared database under the older live process. The confirmation shows both versions, and nothing was run.
- Whether Claude Code refreshes after a 401, which decides how a dropped signing secret feels to a developer.
- A later gateway release that stops taking a token's issuer from `public_url`. The trial would still boot.
- Another gateway process taking the trial's port in the instant after it was found free. Phase 4a found that a second gateway on a held port does not fail, so the probes could be answered by the other one. The trial checks that its own process is the one alive at the end, and nothing checks which process answered.
- A gateway process whose drain is unknown waits 125 s at a stop before SIGKILL, where today it waits 30 s. A hung gateway started by an older build therefore takes longer to stop, once.
- A token typed into the raw block as plain text. It is stored, listed and exported as typed.
- Whether the check with no token writes `auth.denied` into the gateway's log. The proof looks, and if it does the check is dropped or the page says where the line came from.
- The size of PR 2 and of Task 1.3. The second review asked for PR 2 as two PRs and Task 1.3 as two tasks. The plan lets Tasks 2.1 and 2.2 open as their own PR and builds Task 1.3 in two commits, and does not renumber.
