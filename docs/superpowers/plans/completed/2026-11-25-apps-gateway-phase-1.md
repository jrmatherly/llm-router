# Claude Apps Gateway Management, Phase 1 Implementation Plan

> **Status, 2026-11-25: written, audited once on another model with its three blockers and sixteen corrections applied, not built.** No task here is built and none is merged. Building needs the owner's word, as does the merge.

> **Reviewed and revised, 2026-11-30 UTC (the evening of 2026-11-29 EST), at `main` `ffe8c713`, not built.** On the owner's word the plan was reviewed by two models, its open points were researched (the gateway's current documentation, a run of the harness against Claude Code 2.1.332, and prototypes against the code), and the findings were written in. Every anchor still holds after about 60 merged PRs. Four corrections to the text and six design changes are applied, each marked *Revised* where it lands, and the evidence with the options for each is in [`../research/2026-11-29-apps-gateway-phase-1-review.md`](../../research/completed/2026-11-29-apps-gateway-phase-1-review.md). The six are listed under "Decisions this plan rests on". Five are the plan author's, which the owner can change in review. The sixth, the idle and absolute limits on a web sign-in, adds to O-11, and he accepted it with its numbers the same evening. The revised text was then audited on another model, which built Task 1's core and Task 2's request options and status in a scratch worktree from the text alone: 27 of 27 tests passed, typecheck passed, and removing the revision exclusion and the keep-the-stored-list line failed the two tests that guard them. Its five findings are applied: a load before the first write, with a test, two pointers, the clock's unit, and the line on O-11 in the self-review.

> **Built and merged, 2026-11-30 UTC: PR 221, squash commit `f4556832`, on the owner's word ("Merge PR once CI is green").** Eleven commits before the squash: the six tasks, a fix round after three reviews, one fix from the proof (the signed-in person's e-mail is read from the token's claims, since the gateway's token response carries none), and a second fix round after five reviews, which the owner asked for ("fix all identified, validated and confirmed findings and recommendations"). Task 6 Step 2 ran on the harness before the second fix round and every step passed; it was not run again after it. The outcomes and every departure from this text are in the PR. The task checkboxes below are not ticked. What is still open is in the register.

> **Delivery.** [`2026-11-25-delivery-order.md`](2026-11-25-delivery-order.md) orders the unbuilt work. No task of this plan is built (checked against `main` on 2026-11-28). It is not a batch: by decision 8 of that file it is built after the release. 9.1.0 was that release when this was written, and 9.2.0 has shipped since (2026-11-30 UTC), so nothing but the go-ahead is left. Its place is settled by decision 8 and the owner's word of 2026-11-28 that the findings of that day's research are fixed before a release or a VM pass: the second batch, then the release, then the VM pass and its fixes. Phase 1 comes after the release, and neither the VM pass nor its fixes wait for it or hold it. What is left is his go-ahead, GATE B-2 of [`2026-11-28-post-research-program.md`](2026-11-28-post-research-program.md). Batch 17, which it needed, merged as PR 160 on 2026-11-25. "Where this fits" says what it must not be open beside. Where that file and this one disagree on order or branch, that file is right.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A person adds a Claude apps gateway to LLM Router by name and address, and a page shows whether it is up, which version it runs, who is signed in, which groups they are in and whether the gateway treats them as an admin. They sign in and out from that page. In the web interface each browser signs in as its own person.

**Architecture:** One PR of six commits. The gateway record is a new section of the saved config, changed by an add and a remove of its own. A new core module derives a gateway's status and a person's identity from the gateway's own answers and stores neither. The web interface gets a sign-in that lives only in the server's memory, behind a handle the browser keeps. The page is a new view under Setup.

**Tech Stack:** TypeScript, Electron 45, React, `node:test` with `node:assert/strict`.

**Spec:** [`docs/superpowers/specs/2026-11-24-claude-apps-gateway-management.md`](../../specs/2026-11-24-claude-apps-gateway-management.md). Gap ids G-1 and G-2 come from it. Read "Owner's decisions" (D-1 to D-6), "The data shape", "One page, sections by capability", and decisions O-3, O-4, O-10 and O-11 before you start. This plan is the spec's phase 1.

**Built after** [`2026-11-25-apps-gateway-phase-0.md`](2026-11-25-apps-gateway-phase-0.md), Tasks 1 to 4 (batch 17, merged as PR 160). It uses that plan's test of the web bridge's method names, its single declaration of the view ids, and its harness.

**Evidence status.** A survey agent read every file and symbol named below at `main` `0be5ad63` on 2026-11-25, and its notes are kept by the plan author and not in the repo. The plan author re-read the theme writer, the config revision rule, the login's persist step and its wait loop, the gateway request helper, the API key save and the interface's key save. A second model then audited the plan against `main` `0ebbdd53` by reading, and ran no test. The gateway answers this plan relies on were run on 2026-11-25 against Claude Code 2.1.332 on the local harness, with a scratch home: the admin route for an admin, for a non-admin and with no `admin:` block, the version header, and the landing page. No test in this plan was run. *Since: the same answers were run again on 2026-11-30 UTC on 2.1.332, still the newest release, with the rows added to the table below.*

## Decisions this plan rests on

**From the spec, all accepted by the owner.**

- **D-1.** LLM Router manages a gateway it runs and one deployed elsewhere. This phase builds only the second kind, a gateway named by its address. Nothing here may get in the way of the first.
- **O-3.** The default admin credential is the signed-in person's own bearer.
- **O-4, O-10.** The page is its own entry under Setup, after Providers. Its label is "Apps gateway", with body text that says it manages Anthropic's Claude apps gateway. No Anthropic logo.
- **O-11.** In the web interface each browser signs in on its own for admin work. That session lives in the server's memory against a handle the browser keeps in `sessionStorage`, refresh token included, and is never written to disk. The desktop app has one user and uses the stored session.
- **From the data shape.** Status is derived on demand and nothing about it is stored. The gateway is the only judge of who is an admin.

**Measured for this plan, 2026-11-25, Claude Code 2.1.332.**

| Call | Answer |
|---|---|
| `GET /v1/organizations/spend_limits?limit=1`, an admin's bearer | 200 with a list |
| The same, the bearer of a person in no admin group | 401, `missing or invalid admin credentials` |
| The same, a gateway whose config has no `admin:` block, a valid bearer | 404, the text `not found` |
| The same, no credential | 401. The message differs with and without an `admin:` block, and that is the only difference |
| `GET /managed/settings`, a valid bearer, no `managed:` block | 404 with the header `x-cc-gateway-version: 2.1.332` |
| `GET /` | An HTML page whose text includes `Version` followed by the version |

**Measured again and added to, 2026-11-30 UTC, the same version.** Every row above gave the same answer.

| Call | Answer |
|---|---|
| The admin route, a bearer the gateway does not accept | 401 with the same body as a person who is not an admin. The route cannot tell the two apart |
| `GET /managed/settings`, a valid bearer, admin or not | 404 `not configured` |
| `GET /managed/settings`, a bearer the gateway does not accept, or none | 401 `invalid token` |
| The admin route with the gateway's database stopped, an admin's bearer | 500 |
| `/healthz`, `/readyz`, discovery and `/` | No redirect. Bodies of 2, 5, 418 and 811 bytes. With the database stopped, `/readyz` answers 503 `store unavailable` and the other three still answer 200 |
| `POST /oauth/token`, refresh | A new refresh token each time. The old one is then refused |
| A refresh token the gateway refuses | 503 `{"error":"temporarily_unavailable"}` on the harness, where its protocol reference says 401 `invalid_grant` |
| The discovery document | No `revocation_endpoint`. The gateway has no revocation and no identity route |
| A config with no `oidc:` block | The gateway does not start, unless it is a customer-routed-inference-only deployment |

**Plan author, changeable in review without reopening the plan:**

- **The secrets store moves to phase 2.** The spec's build order puts it in phase 1. Nothing in this phase holds a secret: the only credential is a session, which already has a store. The first secret is the static admin key of phase 2. Building a store with nothing to put in it is work a reviewer cannot judge. The spec's phase 1 row is changed to match in the commit that adds this plan.
- **Whether a gateway has an admin API is part of a person's identity, not of the gateway's status.** The spec's status type carried `adminApi: boolean`. The table above shows it can only be told with a valid bearer. The spec's type is changed to match in the same commit.
- **The record is changed by an add and a remove of its own.** *Revised 2026-11-30.* Saving the whole config runs profile work and other side effects, and it changes the config's revision, which would refuse a settings draft open in another window. So the list is changed apart and joins the theme in the revision's exceptions. A list cannot be saved the way the theme is, by replacing it: two windows that each add a gateway would lose one. So core gets `addAppsGateway` and `removeAppsGateway`, each one read and write inside the config's write queue, and core makes the id. Two windows that each add a gateway both succeed. The first draft saved the whole list with the list the caller started from and refused a stale one. That needed a conflict state the interface cannot detect, because the web bridge passes on only an error's message, and it shared only a signature with `saveApiKeysConfig(next, base)`, which merges and never refuses. A rename or an admin key in phase 2 adds an update method beside these two.
- **The page shows a list and, below it, the selected gateway's detail.** This phase's detail has one section, Status. Phases 2 to 5 add sections to the detail and do not change the list.
- **No `sub` or `groups` field is stored.** They are read from the access token each time they are shown, so a refresh can never leave them stale and the session file's format does not change.
- **A session that is past its end and cannot be refreshed reads as signed out.** The store keeps such a session on disk. The gateway answers it with 401, which would otherwise read as "signed in, not an admin".
- **Status calls give up after 5 seconds each, and the last three run together.** *Revised 2026-11-30.* The shared request helper waits 30 seconds. The health call runs first, since nothing else is worth asking a host that does not answer it, and the readiness, discovery and landing calls then run at once. A prototype of four 200 ms calls took 807 ms in a row and 403 ms this way. The page reads every listed gateway at once too.
- **A web sign-in ends one hour after it was last used and eight hours after it began.** *New 2026-11-30.* O-11 says the session ends when the tab closes. The server cannot see a tab close: `sendBeacon` cannot carry the web token, and `pagehide` also fires on a reload, which keeps the handle. So the limit is enforced on the server, as OWASP's session guidance asks. One hour is the gateway's default bearer lifetime: past it the server would be refreshing a token for a tab nobody is using. Eight hours is OWASP's example of an absolute limit. The map also drops the session used longest ago, not the one kept first. The limits add to the ways O-11 says a session ends, so they needed the owner's word. **His answer, 2026-11-30 UTC: "Accept 1 h and 8 h".** One hour idle and eight hours absolute are decided.
- **A bearer the gateway rejects reads as signed out.** *New 2026-11-30.* The admin route answers a person who is not an admin and a rejected bearer with the same 401. When it answers 401, one more call to `GET /managed/settings` settles it: that route answers 401 only for a bearer the gateway does not accept.
- **The status and identity calls follow no redirect and read at most 64 KiB.** *New 2026-11-30.* The address is one a person typed, and the shared helper follows redirects and reads a whole body (a 50 MB body was read whole in a prototype). A real gateway never redirects on these routes and its largest answer is 811 bytes. The readiness text is shown only once discovery proves the address is a gateway. Private addresses stay allowed: a gateway on a private network is the common case.
- **A handle the server no longer knows is cleared.** *New 2026-11-30.* After a restart, a limit or a refused refresh the server answers signed out for a handle the browser still holds. The page then removes it and says the sign-in ended.
- **The version shown is the landing page's.** The header is exact but needs a bearer. The landing page answers anyone.

## Global Constraints

- The fork has no consumers. No compatibility path and no migration.
- Never weigh upstream parity.
- LLM Router never writes `~/.claude.json`. No test starts `claude`.
- Double quotes, semicolons, two-space indent. Object keys and type members alphabetized where the surrounding file does it. `type` aliases. No comments except a non-obvious why.
- Tests are `node:test` with `node:assert/strict`, named by behaviour. Core tests are `*.test.mjs`. UI tests are `*.test.ts` or `*.test.tsx`.
- One test file: `node build/test.mjs <pkg> && node --test .test-dist/<pkg>/test/<unit|integration|component>/<path>.test.js`. Never pass `--scope`. Check the build's exit code before you read a test result.
- Read a file with Read before you change it, so its path-scoped rule under `.claude/rules/` loads.
- No test needs Docker, the `claude` binary or the network. A fake gateway listens on `127.0.0.1:0`. Each test file that needs one has its own, as the existing files do.
- No new test, script or doc names a real host or holds a real key or token.
- English only. The page says "Claude apps gateway" in body text and "Apps gateway" as its name.
- The three near names are other things. `gateway` and `GatewayStatus` are LLM Router's internal gateway. `ClaudeAppGateway*` is the Claude Desktop feature. Every new name here starts with `AppsGateway` or `appsGateway`.
- No new module goes under `packages/core/src/gateway/`. That folder is the internal gateway, and its `service.ts` is held to 20 lines by a test.
- Every new method lands in all of: `contracts/app.ts`, `contracts/ipc-channels.ts`, the handler in `electron/src/main/ipc.ts`, `electron/src/main/preload.ts`, `ui/src/types/electron.d.ts`, `ui/src/web-client-bridge.ts`, and `rpcHandlers` in `web/management-server.ts`. Phase 0's test fails if the last is missing.
- Merging needs the owner's word.
- The repository is public. Describe a change by what the code does.

## Review Focus

Each line is a condition no task's first test covers. The test that pins it is in the step named at the end.

1. Adding a gateway must not restart the internal gateway and must not change the config's revision. Task 1, Step 1: test 1 of `apps-gateways-config.test.mjs`, and the test added to `gateway-runtime-change.test.mjs`.
2. Two records with the same address, written differently (`https://gw.example.test` and `https://gw.example.test/`). The second is refused. Task 1, Step 1.
3. A server that answers `/healthz` and is not a Claude apps gateway. It must read as not ready, with a reason, and never as ready. Task 2, Step 1.
4. A gateway with no admin API. The person must read as signed in with no admin API, and not as "not an admin". Task 2, Step 1.
5. In the web interface, a session stored on disk for provider traffic must never answer an identity or admin question. Task 3, Step 1, the test of the stored session.
6. A handle from one gateway used against another gateway's address. It must find no session. Task 3, Step 1.
7. A sign-in started from the page in the web interface must write no file and fetch no model list. Task 3, Step 1.
8. The page before it knows whether it runs in the desktop app. It must not ask for or show an identity until it knows. Task 4, Step 1.
9. Two windows each add a gateway. Both must be stored, whichever lands second. Task 1, Step 1.
10. Adding a gateway from the page must not start a whole-config save. Task 5, Step 3, and its check in Task 6.
11. Two identity loads at once for a session that needs a refresh, against a gateway that rotates refresh tokens. One refresh must run, not two. Task 3, Step 1.
12. A session past its end with no refresh token. It must read as signed out. Task 2, Step 1.
13. A bearer the gateway rejects. The person must read as signed out, and not as "not an admin". Task 2, Step 1.
14. An address that redirects, and one that answers with a body that does not end. Neither may be followed or read past the cap. Task 2, Step 1.
15. A web sign-in nobody has used for an hour. It must be gone from the server, and the browser's handle with it. Task 3, Step 1, and Task 4, Step 1.

## Where this fits

| Branch | Tasks | Meets these delivery batches | Build it |
|---|---|---|---|
| `feat/apps-gateway-page` | 1 to 6, one commit each | Batch 17 is phase 0's Tasks 1 to 4. Batch 8 rewrites the `saveConfig` handler in `ipc.ts` and `management-server.ts`. Batches 8, 14 and 16 edit `contracts/app.ts`. Batches 2, 8 and 12 edit `App.tsx`. Batch 16 edits the gateway guide, which Task 6 edits too | Batches 8, 16 and 17 are merged (PRs 167, 174 and 160), so nothing named here is open and this branch rebases on none of them. If reviewers cannot hold six commits, split after Task 3: Tasks 1 to 3 are core with tests and no interface, Tasks 4 to 6 are the page |

## Not in this plan

- **A gateway LLM Router runs.** Phase 4a. The record's `mode` has one value here, `"remote"`.
- **A static admin key and the store for it.** Phase 2.
- **Spend, caps, audit and "served to me".** Phase 2.
- **A link from an imported provider to its gateway's record.** The spec asks for it. It needs the page to exist first and is one line in phase 2.
- **Migrating the five private JWT readers in core to one.** This plan adds a sixth, in the session store, where its only caller is.

---

### Task 1: A managed gateway is a saved record (G-1)

Today LLM Router knows a Claude apps gateway only as a session file and, once imported, as a provider. After this task the config holds a list of managed gateways, each with an id, a name and an address, changed by an add and a remove of its own.

**Files:**
- Modify: `packages/core/src/contracts/app.ts` (new types beside the Claude apps gateway login types, and `AppConfig`)
- Modify: `packages/core/src/config/default-config.ts`, `packages/core/src/config/config.ts` (`pickConfig`, a new `parseAppsGateways`, a new `addAppsGateway`, a new `removeAppsGateway`, the line in `writeSanitizedConfig` that keeps the stored theme), `packages/core/src/config/config-repository.ts` (`appConfigRevision`)
- Modify: `packages/ui/src/pages/home/shared/config.ts` (`normalizeConfig`)
- Modify: the seven wiring files for two methods, `addAppsGateway` and `removeAppsGateway`
- Test: `packages/core/test/unit/config/apps-gateways-config.test.mjs` (new), `packages/core/test/unit/config/apps-gateways-legacy-config.test.mjs` (new), `packages/core/test/unit/gateway/gateway-runtime-change.test.mjs`, `packages/core/test/unit/web/web-management-server.test.mjs`

**Interfaces:**
- Produces in `contracts/app.ts`:

  ```ts
  export type ManagedAppsGateway = {
    id: string;
    mode: "remote";
    name: string;
    url: string;
  };
  ```

  and `appsGateways: ManagedAppsGateway[]` on `AppConfig`.
- Produces in `config.ts`: `parseAppsGateways(value: unknown): ManagedAppsGateway[]`. It keeps an entry only when `id` and `name` are non-empty strings after trimming and `url` passes `normalizeClaudeAppsGatewayUrl`, whose result it stores. It sets `mode` to `"remote"`. It drops an entry whose id or whose normalized address an earlier entry already has. `pickConfig` is an allow-list, so without a call to this function the section is dropped on every load.
- Produces in `config.ts`, *revised 2026-11-30*:

  ```ts
  export async function addAppsGateway(draft: unknown): Promise<ManagedAppsGateway[]>;
  export async function removeAppsGateway(id: unknown): Promise<ManagedAppsGateway[]>;
  ```

  Both return the stored list after the change. Each first awaits `loadAppConfig()`, as `saveAppThemePreference` does, then does its read and its write inside `enqueueAppConfigWrite` with `updatePersistedAppConfig`, and sets only `appsGateways`. Without that first load, an add on a machine whose config is still a legacy JSON file writes the store's first row with the list alone, and the loader never reads the legacy file again (run by the audit of 2026-11-30: the host of a legacy config came back as the default). `updatePersistedAppConfig` returns nothing, so the list to return is captured inside the updater.

  `addAppsGateway` takes `{ name, url }`. It throws `new Error("A gateway needs a name.")` when the trimmed name is empty, rethrows the error of `normalizeClaudeAppsGatewayUrl` when the address fails, and throws `new Error("A gateway at this address is already listed.")` when the stored list already holds the normalized address. Otherwise it appends `{ id: randomUUID(), mode: "remote", name, url }` with the trimmed name and the normalized address. Core makes the id, so no caller can send a duplicate.

  `removeAppsGateway` removes the entry with that id. An id that is not a string, or that no entry has, changes nothing and returns the stored list: a second window that removes a gateway the first already removed is not an error.

  No call across the import cycle may run at module level. `config.ts` calling `normalizeClaudeAppsGatewayUrl` closes a cycle, since `session-store.ts` imports `proxy/system-proxy-fetch.ts`, which imports `config/config`. It loads as long as the call sits inside a function (prototyped for the program plan's Task B4.2).
- Changes, `appConfigRevision` leaves `appsGateways` out of the hash, as it does `theme`. `writeSanitizedConfig`, which every whole-config save goes through, keeps the stored `appsGateways` over the one in the config being saved, on the line where it keeps the stored theme: `appsGateways: isObject(current) && Array.isArray(current.appsGateways) ? current.appsGateways : config.appsGateways`. So a whole-config save from a stale window cannot undo an added gateway. Both changes are needed whatever the save's shape: without the first an add refuses another window's draft, and without the second a stale window writes its old list back.
- Produces the methods `addAppsGateway(draft: { name: string; url: string }): Promise<ManagedAppsGateway[]>` and `removeAppsGateway(id: string): Promise<ManagedAppsGateway[]>`, with the channels `appAddAppsGateway: "llmr:app:add-apps-gateway"` and `appRemoveAppsGateway: "llmr:app:remove-apps-gateway"`. Neither handler does anything but call the core function.
- A limit, stated and not fixed here: on a key or plugin repair `loadAppConfig` rewrites the whole stored config (`config.ts:358-369`), and its expected revision does not cover this list. A gateway added between that read and that write is lost. The theme has the same exposure today.

- [ ] **Step 1: Write the failing tests.**

In the new `apps-gateways-config.test.mjs`. The test build gives each test file one temporary home (`build/test-home.mjs`), so the tests of this file share one config database and run in this order.

1. `adding a gateway leaves the config's revision as it was, and it is there after a reload with its address as an origin`. Read `configRevision`, add one gateway with the address `https://gw.example.test/some/path`, load the config, and assert the revision is unchanged and the list holds the gateway with `url` `https://gw.example.test`, `mode` `"remote"` and a non-empty `id`.
2. `an add is refused for a gateway without a name, and for a plain-http address off loopback, in words that say why`. Assert each rejects, and that the stored list is unchanged.
3. `two gateways cannot share one address, however it is written`. With `https://gw2.example.test` stored, an add of `https://gw2.example.test/` rejects with the message above.
4. `two adds that started from the same list are both stored`. Start two adds of different addresses without awaiting the first, await both, and assert the stored list holds both and each has its own id.
5. `a whole-config save from before a gateway was added keeps the gateway`. Load the config, add a gateway, then call `saveAppConfig` with the config loaded first. Assert it does not throw a conflict and the gateway is still there.
6. `the loader drops an entry it cannot read and keeps the rest`. Call `parseAppsGateways` on a list with one good entry, one with no name and one with the address `ftp://x`, and assert it returns the good one.
7. `removing a gateway takes it out, and removing one that is gone changes nothing`. Remove a stored id and assert the list lacks it. Remove the same id again and assert the same list comes back with no error.

In a second new file, `apps-gateways-legacy-config.test.mjs`, which gets a temporary home of its own: `adding a gateway on a machine with a legacy config keeps that config`. Write `LEGACY_CONFIG_FILE` with `HOST: "legacy.example.test"`, add a gateway, load the config, and assert the host is the legacy one and the gateway is there. It needs its own file because the store must have no row when the add runs.

In `gateway-runtime-change.test.mjs` add `a change to the managed apps gateways does not restart the gateway`, following that file's existing test of an unrelated section. This one is a guard and passes before any change, because what restarts the gateway is an allow-list the new section is not on.

In `web-management-server.test.mjs` add `web RPC adds and removes a managed apps gateway`, with `rpc(runtime.url, authToken, "addAppsGateway", [{ name: "Team", url: "http://127.0.0.1:18080" }])`, asserting the value is a list of one gateway, then `removeAppsGateway` with that gateway's id, asserting an empty list.

- [ ] **Step 2: Run and see them fail.**

Run: `node build/test.mjs core && node --test .test-dist/core/test/unit/config/apps-gateways-config.test.js .test-dist/core/test/unit/config/apps-gateways-legacy-config.test.js .test-dist/core/test/unit/gateway/gateway-runtime-change.test.js .test-dist/core/test/unit/web/web-management-server.test.js`
Expected: the build fails on the missing export `addAppsGateway`. Not run.

- [ ] **Step 3: Implement core** as Interfaces says. Add `appsGateways: []` to the default config. In `pickConfig` add the call beside the one for the bot configs.

- [ ] **Step 3b: The import cycle loads.** *Added 2026-11-30, from the program plan's Task B4.2 Step 2.* Run `node build/test.mjs core && node --test .test-dist/core/test/unit/config/apps-gateways-config.test.js`. Expected: PASS, with no `Cannot access` and no `before initialization` in the output. If either appears, a call across the cycle runs at module level: move it into a function.

- [ ] **Step 4: Wire the two methods** in the seven files. In the UI's `normalizeConfig`, keep `appsGateways` when it is an array and use `[]` otherwise.

- [ ] **Step 5: Verify.**

Run: the command of Step 2. Expected: PASS.
Run: `npm run typecheck && npm run lint && npm run test:architecture && npm run test:core && npm run test:ui && npm run test:electron`
Expected: all pass.

- [ ] **Step 6: Commit.** Subject: `feat(apps-gateway): add and remove a managed gateway as a record of its own`

---

### Task 2: A gateway's status and a person's identity are read from the gateway (G-2)

After this task core can answer two questions about an address: what state the gateway there is in, and what a given session is to it. Both are computed on each call from the gateway's own answers.

**Files:**
- Create: `packages/core/src/agents/claude-apps-gateway/status.ts`
- Modify: `packages/core/src/agents/claude-apps-gateway/session-store.ts` (one new exported function, and `gatewayRequest`)
- Modify: `packages/core/src/contracts/app.ts`
- Test: `packages/core/test/unit/agents/claude-apps-gateway-status.test.mjs` (new), `packages/core/test/unit/agents/claude-apps-gateway-session-store.test.mjs`

**Interfaces:**
- Produces in `contracts/app.ts`:

  ```ts
  export type AppsGatewayStatus =
    | { error: string; state: "unreachable" }
    | { reason: string; state: "not-ready" }
    | { protocolVersion: number; signIn: boolean; state: "ready"; version?: string };

  export type AppsGatewayAdmin = "no" | "no-admin-api" | "unknown" | "yes";

  export type AppsGatewayIdentity =
    | { rejected?: true; state: "signed-out" }
    | {
        admin: AppsGatewayAdmin;
        canRefresh: boolean;
        email?: string;
        expiresAt: number;
        groups: string[];
        state: "signed-in";
        sub?: string;
      };
  ```

- Produces in `session-store.ts`: `claudeAppsGatewayTokenClaims(accessToken: string): { groups: string[]; sub?: string }`. It decodes the token's second segment as base64url JSON and returns `sub` when it is a non-empty string and `groups` as the strings of an array, or `[]`. Anything it cannot read gives `{ groups: [] }`. It never throws and checks no signature. One comment gives the why: the gateway verifies the token, and this is for display.
- Produces in `status.ts`:

  ```ts
  export async function readAppsGatewayStatus(gatewayUrl: string): Promise<AppsGatewayStatus>;
  export async function readAppsGatewayIdentity(session: ClaudeAppsGatewaySession | undefined): Promise<AppsGatewayIdentity>;
  ```

  Both use `gatewayRequest` from the session store, which never throws on an HTTP status and throws on a network error or a timeout. *Revised 2026-11-30:* it gains an optional fourth parameter, `options: { maxBytes?: number; redirect?: RequestRedirect; timeoutMs?: number } = {}`. `timeoutMs` defaults to `gatewayRequestTimeoutMs` and is used for the signal and for the timeout message. `redirect` is passed to the fetch. With `maxBytes` set the body is read from its stream and the read is cancelled once that many bytes have arrived, and the text is what was read: checking `content-length` alone would miss a chunked body. Every call in `status.ts` passes one shared constant, `{ maxBytes: 65536, redirect: "manual", timeoutMs: 5000 }`, declared `as const` or with the parameter's type, since a plain `const` widens `"manual"` to `string`. Its five other callers pass nothing and do not change: discovery, device authorization, the token poll, the refresh and the model list keep following redirects as they do today.

  `readAppsGatewayStatus` normalizes the address, then in order:
  1. `GET /healthz`. A thrown error gives `unreachable` with the error's message. A status other than 200 gives `not-ready` with `health check answered <status>`. A 3xx is such a status: no redirect is followed.
  2. Then three calls at once, with `Promise.allSettled`: `GET /readyz`, `GET /.well-known/oauth-authorization-server` and `GET /`. *Revised 2026-11-30:* they ran in a row.
  3. Discovery is judged first. When it threw, the result is `unreachable` with its error's message. It is a gateway only when the status is 200 and the payload's `gateway_protocol_version` is a number. Otherwise `not-ready` with `This address does not answer as a Claude apps gateway.`, whatever the readiness call said, so that a server which is not a gateway is named as that and none of its own text is shown.
  4. Readiness is judged next. When it threw, the result is `unreachable` with its error's message. A 503 gives `not-ready` with the response text, trimmed and cut to 200 characters, or `readiness check answered 503` when the text is empty. A gateway with its database stopped still answers discovery, so this text is only ever a gateway's own.
  5. The landing page gives the version. Tags are removed from the response text with `/<[^>]+>/g`, and `version` is the first match of `/Version\s+(\d[\w.-]*)/` in what is left. It is left out when there is none, when the status is not 200 or when the call threw.

  The result is `ready` with `protocolVersion` from discovery and `signIn` true when the payload's `grant_types_supported` includes `urn:ietf:params:oauth:grant-type:device_code`.

  `readAppsGatewayIdentity` returns `signed-out` for no session, and for a session for which `claudeAppsGatewaySessionExpired` is true: its callers have already tried a refresh, so such a session cannot be used. Otherwise it calls `GET /v1/organizations/spend_limits?limit=1` with the session's bearer and maps the answer by the tables under "Measured for this plan": 200 is `"yes"`, 403 is `"no"`, 404 is `"no-admin-api"`, and a thrown error or any other status is `"unknown"` (the gateway answers 500 there when its database is down). *Revised 2026-11-30:* a 401 is not yet an answer, because the gateway gives a person who is not an admin and a bearer it rejects the same 401. On a 401 it calls `GET /managed/settings` with the same bearer. A 401 there returns `{ rejected: true, state: "signed-out" }`: the gateway does not accept the session. Any other status there gives `"no"`, and a thrown error gives `"unknown"`. `sub` and `groups` come from `claudeAppsGatewayTokenClaims`, `email` and `expiresAt` from the session, and `canRefresh` is whether it has a refresh token.

- [ ] **Step 1: Write the failing tests.** The new test file has its own fake gateway on `127.0.0.1:0`, a `node:http` server whose answer for each path is set by the test.

For status: `a gateway that answers all four calls is ready, with its version and protocol version`; `an address nothing listens on is unreachable`; `a gateway whose store is down is not ready, in the gateway's own words` (readiness answers 503 `store unavailable`); `a server that is up but is not a gateway is not ready and says so` (health 200, readiness 404, discovery 404); `a gateway without a version on its landing page is ready with no version`; `a gateway that offers no device sign-in says so`; `a gateway whose readiness or discovery call fails is unreachable, and the call does not reject`, with a fake that destroys the socket on `/readyz` and then one that does so on discovery; `an address that redirects is not followed`, with a fake whose `/healthz` answers 302 to a second fake that counts its requests, asserting `not-ready` and a count of zero; `a gateway that is down in its store but is a gateway shows the store's words, and a server that is not a gateway shows none of its own` (readiness 503 `secret text`, discovery 404, asserting the reason is the not-a-gateway sentence); `the three later calls run at once`, with a fake that holds each of them for 150 ms and an assertion that the whole read took under 400 ms.

The address nothing listens on is a closed port on `127.0.0.1`: bind a server to port 0, read its port and close it. Any other host trips the test network guard.

For identity: `no session is signed out`; `a session past its end is signed out, and the gateway is not asked`, with a count of the fake gateway's requests; `the gateway's answer decides admin: 200 yes, 403 no, 404 no admin API, 500 unknown`, one fake gateway reset between the four; `a 401 from the admin route is a person who is not an admin when the settings route accepts the bearer` (settings answers 404); `a bearer the gateway rejects is signed out and says it was rejected` (both routes answer 401); `an unreachable gateway leaves admin unknown and keeps the person signed in`; `the id and groups come from the token`. Build the token in the test as three base64url segments, the second holding `{"sub":"u-1","groups":["authors"]}`.

In `claude-apps-gateway-session-store.test.mjs` add `token claims read an id and groups, and read nothing from a token that is not a JWT`, `a gateway request gives up after the time it was given`, against a fake gateway that never answers and a `timeoutMs` of 50, and `a gateway request stops reading at the cap it was given`, against a fake that writes 1 MiB and a `maxBytes` of 1024, asserting the text is no longer than a few kilobytes. Both fakes destroy their open sockets in the test's cleanup, or the file never ends.

- [ ] **Step 2: Run and see them fail.**

Run: `node build/test.mjs core && node --test .test-dist/core/test/unit/agents/claude-apps-gateway-status.test.js .test-dist/core/test/unit/agents/claude-apps-gateway-session-store.test.js`
Expected: the build fails on the missing module. Not run.

- [ ] **Step 3: Implement** as Interfaces says.

- [ ] **Step 4: Verify.**

Run: the command of Step 2. Expected: PASS.
Run: `npm run typecheck && npm run lint && npm run test:core`
Expected: all pass.

- [ ] **Step 5: Commit.** Subject: `feat(apps-gateway): read a gateway's status and a person's standing from the gateway`

---

### Task 3: The methods, and a sign-in for the web interface that is never written to disk (O-11)

After this task the interface can ask for a gateway's status and for the caller's identity, and can sign out by address. In the desktop app those use the stored session. In the web interface a sign-in started from the page returns a handle and the session stays in the server's memory.

**Files:**
- Create: `packages/core/src/agents/claude-apps-gateway/admin-sessions.ts`
- Modify: `packages/core/src/agents/claude-apps-gateway/device-login-service.ts` (`startClaudeAppsGatewayLogin`, the poll that persists, a new `waitClaudeAppsGatewayLoginSession`)
- Modify: `packages/core/src/contracts/app.ts`, and the seven wiring files for three methods
- Test: `packages/core/test/unit/agents/claude-apps-gateway-admin-sessions.test.mjs` (new), `packages/core/test/unit/agents/claude-apps-gateway-device-login.test.mjs`, `packages/core/test/unit/web/web-management-server.test.mjs`

**Interfaces:**
- Changes in `contracts/app.ts`: `ClaudeAppsGatewayLoginStartRequest` gains `inMemory?: boolean`, and `ClaudeAppsGatewayLoginWaitResult` gains `adminHandle?: string`.
- Produces in `contracts/app.ts`:

  ```ts
  export type AppsGatewayStatusRequest = { url: string };
  export type AppsGatewayIdentityRequest = { adminHandle?: string; url: string };
  export type AppsGatewaySignOutRequest = { adminHandle?: string; url: string };
  ```

- Changes in `device-login-service.ts`: a pending login remembers `inMemory`. When it is set, a confirmed poll does not call `fetchClaudeAppsGatewayModels` and does not call `persistClaudeAppsGatewaySession`. A new export `waitClaudeAppsGatewayLoginSession(request): Promise<{ result: ClaudeAppsGatewayLoginWaitResult; session?: ClaudeAppsGatewaySession }>` returns the confirmed session beside the result, and sets `session` only when the pending login had `inMemory`. It must be returned from the same call: a confirmed poll deletes the pending login before the function returns, so nothing can be asked about it afterwards, and a second wait for the same id answers `canceled`. `waitClaudeAppsGatewayLogin` becomes a call to it that returns `result`, so its callers do not change.
- Produces in `admin-sessions.ts`, a module-level map as the pending logins use:

  ```ts
  export function keepAppsGatewayAdminSession(session: ClaudeAppsGatewaySession, nowMs?: number): string;
  export async function resolveAppsGatewayAdminSession(handle: string | undefined, gatewayUrl: string, nowMs?: number): Promise<ClaudeAppsGatewaySession | undefined>;
  export function dropAppsGatewayAdminSession(handle: string | undefined): boolean;
  ```

  `keep` returns a `randomUUID()` handle. `resolve` returns nothing for an unknown handle, and nothing when the session's `gatewayUrl` is not the normalized `gatewayUrl` it was asked for.

  *Revised 2026-11-30, the lifetime.* Each entry holds its session, the time it was kept and the time it was last used. `nowMs` is milliseconds and defaults to `Date.now()`, so a test passes a time and waits for nothing. `claudeAppsGatewaySessionExpired` takes seconds: the expiry check here is `claudeAppsGatewaySessionExpired(session, Math.floor(nowMs / 1000))`, and the tests build a session's `expiresAt` from the same clock. Two exported constants set the limits: `appsGatewayAdminSessionIdleMs`, one hour, and `appsGatewayAdminSessionMaxMs`, eight hours. `keep` and `resolve` first drop every entry last used more than the idle limit ago or kept more than the absolute limit ago. A resolve that finds its entry sets its last-used time and moves it to the end of the map. The map holds at most 64 sessions and, when a 65th is kept, drops the one used longest ago, which is the first in the map. The first draft had the cap alone and dropped the one kept first, so a session lived until the server restarted and a tab in use could be pushed out by newer ones.

  A session that is expired and has a refresh token is refreshed with `refreshClaudeAppsGatewaySession`, which writes nothing, and the refreshed one replaces it in the map. One refresh runs per handle at a time: a second map holds the promise in flight, as `refreshInFlight` does in the session store, because a gateway that rotates refresh tokens refuses the second of two. A `ClaudeAppsGatewayAuthError` from that refresh drops the handle and returns nothing. Any other error is thrown.
- `signOutAppsGateway` returns phase 0's `ClaudeAppsGatewaySignOutResult`. Phase 0's `signOutClaudeAppsGateway` names a gateway by the provider panel's candidate id and stays as it is. This one names it by address, which is what the page has.
- Produces the methods, each with a channel named after it under `llmr:app:`:

  | Method | Desktop handler | Web handler |
  |---|---|---|
  | `getAppsGatewayStatus(request)` | `readAppsGatewayStatus(request.url)` | the same |
  | `getAppsGatewayIdentity(request)` | `readAppsGatewayIdentity` of `resolveClaudeAppsGatewaySession(request.url)`, with a `ClaudeAppsGatewayAuthError` read as signed out. Any other error from the resolve, a network failure during a refresh for one, is thrown, and the page shows it. `adminHandle` is ignored. A `rejected` answer leaves the stored session alone: provider traffic owns it | `readAppsGatewayIdentity` of `resolveAppsGatewayAdminSession(request.adminHandle, request.url)`. It never reads a stored session. When the answer is `rejected` it drops the handle, since the gateway will not accept that session again |
  | `signOutAppsGateway(request)`. It forgets the session and revokes nothing: the gateway has no revocation | It reads the stored session with `readClaudeAppsGatewaySession`, awaits `removeClaudeAppsGatewaySession(request.url)`, which phase 0 made a promise of nothing, and returns `{ signedOut: Boolean(read) }` | `dropAppsGatewayAdminSession(request.adminHandle)`. It never removes a stored session |

- Changes, the two existing login methods. The desktop handler for start drops `inMemory` from the request, so a desktop sign-in is always stored. The web handler for wait calls `waitClaudeAppsGatewayLoginSession`, and whenever a session comes back it keeps it and returns the result with `adminHandle`.

- [ ] **Step 1: Write the failing tests.**

In the new `claude-apps-gateway-admin-sessions.test.mjs`: `a kept session is found by its handle and its gateway's address`; `a handle from one gateway finds nothing at another address`; `an unknown handle and a missing handle find nothing`; `an expired session is refreshed in memory, and nothing is written to the config directory`, with a fake gateway answering `/oauth/token` and an assertion that the temporary config directory holds no file; `a refresh the gateway refuses drops the handle` (the fake answers `/oauth/token` with 401 `invalid_grant`; the harness's gateway answered a refused refresh with 503, which is not a refusal to this code and is thrown, and the page shows it: a limit of the session store, not changed here); `two resolves at once of a session that needs a refresh make one call to the gateway`; `a session nobody has used for an hour is gone`, kept at time 0 and resolved at the idle limit plus one; `a session in use is gone eight hours after it began`, resolved every half hour until the absolute limit; `the sixty-fifth session pushes out the one used longest ago, not the one kept first`, with the first-kept session resolved just before the 65th is kept and still found afterwards; `a dropped handle finds nothing, and dropping it twice says so`.

In `claude-apps-gateway-device-login.test.mjs`, beside its test of a confirmed login: `a sign-in kept in memory writes no session file and asks for no model list`. The fake gateway counts requests to `/v1/models`. Assert the count is zero, the config directory has no session file, and `waitClaudeAppsGatewayLoginSession` returns a session. Add `a sign-in that is stored hands back no session`, which is the existing confirmed login read through the new function.

In `web-management-server.test.mjs`:

1. `web RPC reads a gateway's status`, against a fake gateway started in the test.
2. `the web interface never answers an identity question from a stored session`. Persist a session for the fake gateway in the test's config directory, call `getAppsGatewayIdentity` with that address and no handle, and assert `{ state: "signed-out" }`.
3. `web sign-out with an unknown handle signs nothing out, and leaves a stored session in place`.
4. `a second browser is signed out while the first is signed in`. Sign in through the RPC with `inMemory: true` against the fake gateway and keep the handle. Assert `getAppsGatewayIdentity` with the handle is `signed-in`, and the same call with no handle and with a made-up handle is `{ state: "signed-out" }`. This was a manual check in Task 6 only.
5. `a session the gateway rejects loses its handle`. With the fake gateway answering 401 on both the admin and the settings route, assert the identity is signed out with `rejected`, and that a second call with the same handle makes no request to the gateway.

- [ ] **Step 2: Run and see them fail.**

Run: `node build/test.mjs core && node --test .test-dist/core/test/unit/agents/claude-apps-gateway-admin-sessions.test.js .test-dist/core/test/unit/agents/claude-apps-gateway-device-login.test.js .test-dist/core/test/unit/web/web-management-server.test.js`
Expected: the build fails on the missing module. Not run.

- [ ] **Step 3: Implement core.** The login change, the new module, and the web handlers.

- [ ] **Step 4: Wire the desktop app and the bridge** for the three methods, and change the desktop start handler as Interfaces says.

- [ ] **Step 5: Verify.**

Run: the command of Step 2. Expected: PASS.
Run: `npm run typecheck && npm run lint && npm run test:architecture && npm run test:core && npm run test:ui && npm run test:electron`
Expected: all pass.

- [ ] **Step 6: Commit.** Subject: `feat(apps-gateway): status, identity and sign-out methods, with a web sign-in held in memory`

---

### Task 4: The page's logic, apart from the page

The interface's tests render to a string and run no effects. So what the page decides is written as plain functions that take the API as an argument, the way `shared/claude-apps-gateway-login.ts` is, and tested there.

**Files:**
- Create: `packages/ui/src/pages/home/shared/apps-gateway.ts`
- Test: `packages/ui/test/component/apps-gateway.test.tsx` (new)

**Interfaces:**
- Produces in `shared/apps-gateway.ts`:

  ```ts
  export type AppsGatewayApi = Pick<NonNullable<Window["llmr"]>,
    "addAppsGateway" | "getAppInfo" | "getAppsGatewayIdentity" | "getAppsGatewayStatus" | "removeAppsGateway" | "signOutAppsGateway">;

  export type AppsGatewayViewState =
    | { state: "loading" }
    | { identity?: AppsGatewayIdentity; signInEnded: boolean; state: "loaded"; status: AppsGatewayStatus; web: boolean };

  export function appsGatewayAdminHandleKey(url: string): string;
  export function readAppsGatewayAdminHandle(storage: Pick<Storage, "getItem"> | undefined, url: string): string | undefined;
  export function writeAppsGatewayAdminHandle(storage: Pick<Storage, "removeItem" | "setItem"> | undefined, url: string, handle: string | undefined): void;
  export async function loadAppsGatewayView(api: AppsGatewayApi, storage: Pick<Storage, "getItem" | "removeItem" | "setItem"> | undefined, url: string): Promise<AppsGatewayViewState>;
  export function appsGatewayDraftError(gateways: ManagedAppsGateway[], draft: { name: string; url: string }): string | undefined;
  export function appsGatewayBadge(status: AppsGatewayStatus | undefined): "Checking" | "Not ready" | "Ready" | "Unreachable";
  export function appsGatewayAdminLine(admin: AppsGatewayAdmin): string;
  ```

  The type is not named `AppsGatewayView`, because the component of Task 5 is. The key is `llmr.appsGatewayAdminHandle:` followed by the address. The two storage functions swallow a storage that throws, as the web bridge's token functions do. `loadAppsGatewayView` calls `getAppInfo` first, and `web` is `!appInfo.desktop`. It then reads the status. It asks for an identity only when the status is `ready`, with the stored handle when `web` is true and none otherwise.

  *Revised 2026-11-30.* `signInEnded` is true when `web` is true, a handle was sent and the identity came back `signed-out`, or when the identity carries `rejected` in either mode. In the first case `loadAppsGatewayView` also removes the handle with `writeAppsGatewayAdminHandle(storage, url, undefined)`: the server no longer knows it, after a restart, a limit or a refused session, and in the web interface the handle is the only source of an identity, so that answer cannot mean anything else. `appsGatewayDraftError` returns a sentence for an empty name or address, and for an address already in the list after trimming and removing one trailing slash, and nothing otherwise. It spares a round trip and decides nothing: core is the judge of the address rule and of duplicates, and makes the id, so this function checks no scheme. `appsGatewayBadge` gives `Checking` for no status yet and the state's label otherwise. `appsGatewayAdminLine` gives the four sentences of Task 5. The last two are functions so that every state the page can show is tested here, where a static render cannot reach a loaded state.

- [ ] **Step 1: Write the failing tests** in `apps-gateway.test.tsx`, with a fake API as `claude-apps-gateway-login.test.tsx` builds one.

1. `the view asks who is signed in only once the gateway is ready`. A fake whose status is `not-ready` records its calls. Assert `getAppsGatewayIdentity` was not called.
2. `in the desktop app the view sends no handle, and in the web interface it sends the one this browser kept`.
3. `the view knows the mode before it asks for an identity`. Assert `getAppInfo` is the first call recorded.
4. `a kept handle is read back for its own gateway and not for another`.
5. `a storage that throws is treated as empty`.
6. `a draft with no name, with no address, or at an address already listed is refused before it is sent, and a good one is not`.
7. `a handle the server no longer knows is removed, and the view says the sign-in ended`. A fake whose identity is `signed-out`, in web mode, with a handle in a fake storage. Assert the storage no longer holds it and `signInEnded` is true. Then the same with no handle stored: `signInEnded` is false.
8. `in the desktop app a session the gateway rejects says the sign-in ended, and no storage is touched`.
9. `each status has its badge, and no status yet reads Checking`, over the three states and `undefined`.
10. `each admin answer has its own sentence`, over the four values.

- [ ] **Step 2: Run and see them fail.**

Run: `node build/test.mjs ui && node --test .test-dist/ui/test/component/apps-gateway.test.js`
Expected: the build fails on the missing module. Not run.

- [ ] **Step 3: Implement** as Interfaces says.

- [ ] **Step 4: Verify.**

Run: the command of Step 2. Expected: PASS.
Run: `npm run typecheck && npm run lint && npm run test:ui`
Expected: all pass.

- [ ] **Step 5: Commit.** Subject: `feat(apps-gateway): the page's decisions as functions over the API`

---

### Task 5: The Apps gateway page

After this task Setup has an entry "Apps gateway" after Providers.

**Files:**
- Create: `packages/ui/src/pages/home/components/apps-gateway.tsx`
- Modify: `packages/ui/src/pages/home/shared/types.ts` (`ViewId`), `shared/options.ts` (`navigation`), `shared/i18n.tsx` (`appCopy.navigation`), `shared/providers.ts` (`viewUsesInternalScroll`), `shared/claude-apps-gateway-login.ts`, `components/layout.tsx` (the Setup group, `MainViewProps`, the view switch), `App.tsx` (the view's props and the save)
- Test: `packages/ui/test/component/apps-gateway.test.tsx`, `packages/ui/test/component/layout.test.tsx`, `packages/ui/test/component/claude-apps-gateway-login.test.tsx`

**Interfaces:**
- Before anything else: if `shared/options.ts` still declares its own `type ViewId`, stop. Phase 0 Task 1 is not built, and this task needs it.
- Changes, `ViewId` gains `"apps-gateway"`. `appCopy.navigation` is a record over the view ids, so `npm run typecheck` fails until it has the label `Apps gateway`. The Setup group becomes `["providers", "apps-gateway", "profile", "routing"]`. The `navigation` list gains an entry with an icon from `lucide-react` that the file does not use yet, `Waypoints`.
- Produces `AppsGatewayView` in `components/apps-gateway.tsx`, with the frame of `ApiKeysView` in `components/api-keys.tsx`: the same outer `motion.div`, one full-height `Card`, a `CardHeader` that is the toolbar, an error box and an empty state. Every primitive comes from `../shared/index`. Its props are `{ config: AppConfig; onAddGateway: (draft: { name: string; url: string }) => Promise<string | undefined>; onRemoveGateway: (id: string) => Promise<string | undefined> }`, where each promise gives an error to show, or nothing. *Revised 2026-11-30:* it was one `onGatewaysChange` that took the whole list.

  What it shows:

  | Part | Content |
  |---|---|
  | Header | The title `Apps gateway`, the line `Manage Anthropic's Claude apps gateway from here.`, and a button `Add gateway` |
  | Add form | Two inputs with visible labels, `Name` and `Address`, and `Add`. An error from `appsGatewayDraftError` or from `addAppsGateway` shows under it, in core's own words for the second, in an element with `role="alert"` so it is announced |
  | Empty state | `No gateway yet. Add one by its address to see its status and sign in.` |
  | List | One row per gateway: name, address, and a `Badge` whose text is `appsGatewayBadge`'s, so the state is read as words and not by colour alone. Choosing a row selects it. The first is selected to begin with |
  | Detail, section Status | For the selected gateway: the state and, when not ready or unreachable, the reason or error as given, followed by `Check the address, or ask whoever runs the gateway.` When ready: `Version`, `Protocol version`, and a `Check again` button |
  | Detail, section Signed in | Signed out: a `Sign in` button, which runs `runClaudeAppsGatewayLogin` for this address and shows its code prompt as the provider panel does. Signed in: the e-mail, or the id when there is no e-mail, the groups as badges, `Session ends` with the time, an admin line, and `Sign out` |
  | Remove | A `Remove` button on the selected gateway, which calls `onRemoveGateway` with its id. It does not sign out |

  The admin line is `appsGatewayAdminLine`'s: `Admin: yes`, `Admin: no`, `This gateway has no admin API.` or `Could not ask the gateway whether you are an admin.` for the four values.

  When the view's `signInEnded` is true the Signed in section says, above the `Sign in` button: `Your sign-in to this gateway ended. Sign in again.`

  When `web` is true the Signed in section also says: `This sign-in is yours and lasts for this browser tab. It ends after an hour without use, after eight hours, or when LLM Router restarts. LLM Router uses it for admin work only. Provider traffic uses the sign-in under Providers.` Beside `Sign out` it says: `Signing out here forgets this sign-in. The gateway keeps the token valid until it expires.` *Revised 2026-11-30:* the first sentence named the tab alone, and the second is new, because the gateway has no revocation. The page then passes `inMemory: true` to the login's start, keeps the `adminHandle` from the wait with `writeAppsGatewayAdminHandle`, and clears it after a sign-out. When a sign-in is not offered because `signIn` is false, the section says `This gateway offers no device sign-in.` in place of the button.

  The page reads the status of every listed gateway at once, with `Promise.all`, when it opens and after `Check again`, so each row's badge is true and one slow gateway does not hold the others. It reads an identity only for the selected gateway, when it is selected and after a sign-in and a sign-out. It does not poll. An error from reading an identity shows in the Signed in section as given.

  In the desktop app the Signed in section says, beside Sign out, phase 0's sentence: `Signing out stops every provider imported from this gateway until you sign in again.` There the session is the stored one, which provider traffic uses too.
- Changes, `runClaudeAppsGatewayLogin` in `shared/claude-apps-gateway-login.ts` gains an optional fourth argument `{ inMemory?: boolean }`, passed to the start. Its `onConfirmed` already receives the whole wait result, so the `adminHandle` arrives with no other change, and its other caller does not change.

- [ ] **Step 1: Write the failing tests.**

In `apps-gateway.test.tsx`, with `renderToStaticMarkup`: `with no gateway the page says how to add one`, rendered with `{ ...appConfigFixture(), appsGateways: [] }`, because the fixture is a partial config and has no such list; `a gateway's row shows its name and address`, rendered with a list of one; `the add form's inputs have labels`, asserting the markup holds a `label` for each. A static render runs no effect, so no test here sees a loaded status. That is Task 4's ground, and its tests 7 to 10 cover what the page shows for each state.

In `layout.test.tsx`, the test lists the sidebar's entries by id, in two expected arrays. In both, the Setup group becomes `["providers", "apps-gateway", "profile", "routing"]`.

In `claude-apps-gateway-login.test.tsx` add `a sign-in kept in memory asks for it at the start, and the handle the wait returns reaches the caller`.

- [ ] **Step 2: Run and see them fail.**

Run: `node build/test.mjs ui && node --test .test-dist/ui/test/component/apps-gateway.test.js .test-dist/ui/test/component/layout.test.js .test-dist/ui/test/component/claude-apps-gateway-login.test.js`
Expected: the build fails on the missing component. Not run.

- [ ] **Step 3: Implement the shell edits**, then the page. In `App.tsx`, write `onAddGateway` and `onRemoveGateway` the way `persistApiKeys` is written. The app autosaves the whole config whenever its draft and its saved copy differ, so changing one of the two would start a whole-config save with its profile work. Run `window.llmr.addAppsGateway(draft)` or `window.llmr.removeAppsGateway(id)` through `configSaveQueue.current.run`, and in its commit call `setConfigSnapshots({ ...currentSaved.current, appsGateways: saved }, { ...currentDraft.current, appsGateways: saved })` with the list the call returned, so both copies change together and stay equal. The returned list is the stored one, so a gateway another window added shows up here too. Return the error's message when the call rejects: it is core's sentence, and there is no conflict to word. *Revised 2026-11-30:* the first draft sent the whole list with a base and gave the page a sentence for a conflict, which the interface cannot tell from any other failure.

- [ ] **Step 4: Verify.**

Run: the command of Step 2. Expected: PASS.
Run: `npm run typecheck && npm run lint && npm run test:architecture && npm run test:ui`
Expected: all pass. `tests/e2e/` clicks sidebar entries by exact name, so no spec there changes. `npm run test:e2e` is left to CI. It opens the real Electron window on the owner's Mac.

- [ ] **Step 5: Commit.** Subject: `feat(apps-gateway): a page that shows a gateway's status and who is signed in`

---

### Task 6: The guide, and the proof on a real gateway

**Files:**
- Modify: `docs/src/content/docs/en/guides/claude-apps-gateway.md`

- [ ] **Step 1: Add a section to the guide**, after "What LLMR records", titled `## See a gateway's status`. It says: where the page is; that a gateway is added by name and address, `https` or a loopback `http`; what Ready, Not ready and Unreachable mean, and that the reason shown is the gateway's own; what the admin line means and that the gateway decides it; that in the web interface each browser signs in as its own person for the length of the tab, apart from the sign-in that provider traffic uses; that such a sign-in ends after an hour without use, after eight hours, or when LLM Router restarts; and that signing out there forgets the sign-in without revoking it, because the gateway has no revocation.

- [ ] **Step 2: Prove it on the harness.** This step starts real processes. It needs Docker and the `claude` binary, and phase 0's harness, which keeps the gateway out of the real home.

1. Record the modification time and size of `~/.claude/settings.json`.
2. Run `node scripts/claude-apps-gateway-dev.mjs --load-test --keep`.
3. Build with `npm run build:assets` and restore the two paths it rewrites. Run `llmr serve --port 3459` from the build with `HOME` and `LLMR_INTERNAL_HOME_DIR` set to a scratch directory and `LLMR_WEB_AUTH_TOKEN` set to a made-up 32-character value, using the absolute Node binary.
4. Open Apps gateway. Add `http://127.0.0.1:18080` as `Local`. Expected: Ready, Version `2.1.` and three more digits, Protocol version `1`. Expected in the server's output: no line about applying a profile, which a whole-config save would print. Add `ftp://x` as `Bad`. Expected: refused, with the address rule's own sentence.
5. Sign in and approve the mock user. Expected: `kilgore@kilgore.trout`, the group `authors`, `Admin: yes`. Expected in the scratch home: no file under `.llm-router/claude-apps-gateway/`.
6. Open the page in a second browser profile with the same token. Expected: signed out there. Reload the first browser's tab. Expected: still signed in.
6b. Restart `llmr serve` and reload the first tab. Expected: `Your sign-in to this gateway ended. Sign in again.`, and the browser's `sessionStorage` no longer holds the handle. Sign in again for the lines below.
7. Stop the Postgres container with `docker stop`. Choose `Check again`. Expected: Not ready, `store unavailable`. Start it again and check again. Expected: Ready.
8. Stop the gateway. Check again. Expected: Unreachable, with the connection error.
9. Start a second run of the harness with a config whose `admin_groups` names a group the mock user is not in. The harness has no flag for that: edit the rendered file by hand and start `claude gateway --config` on it with the harness's environment. Sign in. Expected: `Admin: no`. Then remove the `admin:` block and restart. Expected: `This gateway has no admin API.` Then change `session.jwt_secret` in the rendered file and restart, so the gateway rejects the session the page holds, and choose `Check again`. Expected: the sign-in ended sentence, and not `Admin: no`.
10. Tear down with the command the harness printed. Compare `~/.claude/settings.json` with step 1. Expected: unchanged.

Write the outcome of each numbered line into the PR. The desktop app's half, where the session is the stored one, is checked in the owner's single VM pass at the end of the program.

- [ ] **Step 3: Commit.** Subject: `docs(apps-gateway): how to see a gateway's status and sign in`

Then open the PR.

## Self-review

- G-1 is Task 1. G-2 is Tasks 2 to 5. O-11 is Tasks 3 to 5. O-4 and O-10 are Task 5.
- The record holds no secret, so nothing new needs masking in the web layer.
- Tasks 1, 2 and 3 all add types to `contracts/app.ts`, and Tasks 1 and 3 add lines to the seven wiring files. Tasks 1 and 3 both edit `web-management-server.test.mjs`. Task 4 creates `apps-gateway.test.tsx` and Task 5 adds to it. *Corrected 2026-11-30:* this line said no other file is edited by two tasks.
- The six design changes of 2026-11-30 touch Tasks 1 to 5. They touch no decision of the owner's except the lifetime of O-11's session. O-11 ends a web sign-in when the tab closes, when the server restarts, or when the gateway refuses a refresh, and keeps the refresh token so an admin does not sign in every hour. The idle limit and the absolute limit are two more ways it ends, and the eight-hour one ends a session O-11 would keep. They were put to him as a recommendation with the numbers, and he accepted both on 2026-11-30 UTC ("Accept 1 h and 8 h"), so O-11 now has five ways a session ends. D-1 to D-6, O-3, O-4 and O-10 read as they did.

## Not verified

- No test here was run, and no step's failing run was seen.
- The survey read the code. The plan author re-read three places and no more.
- The version pattern was seen on one version, 2.1.332, as plain text. The landing page's HTML around it was not read, which is why tags are removed first.
- Whether the build fails on a missing export the way each Step 2 expects.
- A gateway without `oidc` does not start, unless it is a customer-routed-inference-only deployment (run, 2026-11-30). Such a deployment was not run, so what its discovery document offers is not known. The `signIn` field is this plan's answer to whatever it offers.
- The revised steps of 2026-11-30 were not built either. The request cap, the redirect setting and the parallel calls were each prototyped against local servers, and the gateway's answers were run. The add and remove shape was settled by reading `config.ts` and `App.tsx`, with no prototype.
- Review Focus 10 still rests on Task 6's look at the server's output: no test asserts that an add starts no whole-config save.
- `pagehide`, `keepalive` and a restored tab were not tried in a browser. The plan does not depend on them.
- Line overlap with batches 8 and 16 in `App.tsx`, `contracts/app.ts`, `ipc.ts` and `management-server.ts`. *Since: read on 2026-11-30 at `ffe8c713`. PRs 167, 172 to 174, 177, 180, 185, 196, 201, 204, 210, 213, 215 and 217 touched those files beside what this plan touches, and none changed an anchor.*
