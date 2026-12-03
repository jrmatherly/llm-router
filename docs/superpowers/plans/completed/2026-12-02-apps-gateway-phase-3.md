# Claude Apps Gateway Management, Phase 3 and Batch B7 Implementation Plan

> **Status, 2026-12-03 UTC: complete. All five PRs are merged (PR 256, `4465c20b`, PR 257, `2bd31e8e`, PR 258, `1f348222`, PR 259, `9b80851f`, and PR 260, `3cd2c161`), not released.** The owner accepted the four picks under "Picks, accepted by the owner" and the grouping by file, and gave the word to build, PR 1 first. GitHub had an outage that day, so PRs 1 and 2 were built locally and pushed when it cleared.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On the Apps gateway page, an admin sees each person once, with what the gateway says about them (groups, cap, spend) beside what LLM Router recorded for them (requests, tokens, models, providers, cost). The 24 open rows of batch B7 are fixed first, because they sit in the files the new section edits.

**Architecture:** Five PRs. PRs 1 to 4 are batch B7, grouped by the file each fix lives in. PR 5 is phase 3: a new read of `usage_events` grouped by the forwarded user, a pure join with the gateway's effective spend rows, one new RPC method and a People section on the page. The join is keyed on the user id, and on the e-mail only for a usage row that has no id.

**Tech Stack:** TypeScript, Electron 45, React, better-sqlite3, `node:test` with `node:assert/strict`.

**Spec:** [`../specs/2026-11-24-claude-apps-gateway-management.md`](../../specs/2026-11-24-claude-apps-gateway-management.md). Gap G-7 and the "Build order" row for phase 3 come from it. Read "Owner's decisions" (D-1 to D-6), "The data shape", "One page, sections by capability", "Identity from a gateway that forwards to LLMR" and "Constraints carried into every plan" before you start. A line here that contradicts one of the owner's decisions is wrong.

**Batch:** B7 in [`2026-12-01-remaining-work-program.md`](../2026-12-01-remaining-work-program.md). The rows are in [`2026-12-01-remaining-work-register.md`](../2026-12-01-remaining-work-register.md). The register and the index are generated: a row is closed by editing the audit slice and running `private/research/2026-12-01-consolidation/build.py`, never by editing either file.

**Evidence status.** Every B7 row was located in `main` at `92420da4` on 2026-12-02. Twenty rows were located by reading. Four (F-UI-15, F-UI-18, F-GATEWAY-48, F-GATEWAY-66) were reproduced by a run, and both options of each were tried. The gateway facts under "Facts this plan rests on" are from Anthropic's spend limits page, read the same day, and from a harness run of 2026-11-27. No People code was prototyped.

**Audit, 2026-12-02.** A reviewer on another model checked the draft against the code and ran throwaway tests for Tasks 1.1, 1.2, 1.3, 2.1, 2.2, 3.1 and 3.3. It found 7 wrong, 12 unclear and 12 minor points, and all are applied here. The failing tests of those seven tasks fail today for the reason each task states, except where a step says "guard". It tried to overturn the four picks and none fell. Not run by the audit: a browser, the UI tests, typecheck, a full suite.

**Grouping.** The index groups B7 by subject and asks for one PR per group. This plan groups by file instead, so that no two PRs edit the same function: F-GATEWAY-69 sits with the admin API reads, and F-GATEWAY-67 is spread over PRs 2 and 4. The owner accepted that deviation on 2026-12-02.

## Facts this plan rests on

| Fact | How it is known |
|---|---|
| In an effective spend row, `scope.user_id` is the OIDC `sub` of the person. | Anthropic's spend limits page, read 2026-12-02: "`user_id` is the OIDC `sub`." |
| With `forward_user_identity: true`, `x-claude-gateway-user-id` carries that same `sub`. | Run of 2026-11-27 on 2.1.332: the header value equalled the `sub` in the gateway's `session.mint` event. |
| The two ids were never compared in one run. | PR 5's proof does that. If they differ, stop and report: the join has no key. |
| Caps reset on UTC calendar boundaries: daily at 00:00 UTC, weekly on Monday, monthly on the first. | The same page. |
| The effective route takes `limit` from 1 to 1000 and `user_ids[]`, `period[]`, `sort`, `q`, `page`. | The same page. `limit=200` with `sort=spend_desc` ran on 2026-11-30. |
| A person appears in the effective list only after their first request. `actor.name` and `actor.email_address` are null until then. | Run of 2026-11-30, and the same page. |
| `usage_events` has `forwarded_user_id` and `forwarded_user_email`, written only for a request made with a key marked as a trusted forwarder. | `usage/store.ts`, `gateway/http/io.ts` (`forwardedIdentity`), read 2026-12-02. |
| A usage row does not record which gateway forwarded it. | `usage/store.ts`, the insert, read 2026-12-02. |

## Picks, accepted by the owner

The index asks for research first and then one question. Each row was reproduced by a run and both options were tried. The owner accepted all four recommended options on 2026-12-02, and the tasks below are written for them.

| Row | Accepted | Evidence | Task |
|---|---|---|---|
| F-GATEWAY-66 | The repair write keeps the stored gateway list. | A key record written within a few microtasks of a load that repairs was dropped, and its secret orphaned (run twice: delays 0 to 4 in one run, 0 to 7 in the other). The parsed list also drops a stored entry this version cannot read (run). Putting the list in the revision broke three tests, one of them "a whole-config save from before a gateway was added keeps the gateway". Keeping the stored list passed the probe at every delay, 90 of 90 config tests and 54 of 54 web server tests. | 2.1 |
| F-GATEWAY-48 | Normalise the address first. | A known handle with a bad address throws; an unknown handle answers undefined (run). The page never sends one. Catching it would show a bad request as a sign-in that ended. | 3.1 |
| F-UI-15 | Show only the stored key's line and its Remove outside the ready gate. | With the gateway stopped the Admin key section vanished (browser run). With it down, a save answers "Could not reach" and a clear succeeds (run), so a Save there would always fail. | 4.3 |
| F-UI-18 | Let the line wrap. | At 390 px wide with a 70-character actor, 41 of 111 characters showed and the action was hidden (browser run). Wrapping shows all of it in three lines. The actor on its own line is still cut. | 4.4 |

Not checked in that research: the F-GATEWAY-66 race across two processes, F-UI-15 in the not-ready state, F-UI-18 in the light theme and with a real `sub`.

## Global Constraints

- No test imports the gateway binary or needs Docker. Unit and integration tests use a fake gateway on `127.0.0.1:0`. A test file that lists a gateway and opens a server on port 0 also calls `removeAppsGateway` in `t.after`.
- A live check proves first that it cannot touch the real home: `env -i`, a scratch `HOME` and `CLAUDE_CONFIG_DIR`, and the real files compared before and after.
- English only. A new view does not go into `providers.tsx`.
- Every new RPC method lands in all of: `contracts/app.ts`, `contracts/ipc-channels.ts`, the Electron handler (`electron/src/main/ipc.ts`), `preload.ts`, `ui/src/types/electron.d.ts`, `ui/src/web-client-bridge.ts` and `rpcHandlers` in `web/management-server.ts`.
- No RPC returns a secret's value. The gateway is the only judge of who is an admin.
- UI tests are `renderToStaticMarkup` only. Click behaviour goes into functions under `packages/ui/src/pages/home/shared/` and is tested there.
- There are no users to migrate. A stored value whose shape changes gets no compatibility path.
- Build only what a task says. A fault found on the way becomes a register row, not a fix.
- Each PR: branch from `main`, the single-file test recipe of `AGENTS.md` per task, `npm run typecheck`, `npm run lint`, `npm run test:architecture` and the package suites before the PR opens. Each B7 task starts with the failing test, because every B7 verdict except the four picks is a read.

## Review Focus

1. One e-mail on two gateway people (two `sub`s, same address) and a usage row with no id: it must match neither person. Test in Task 5.2.
2. A person whose e-mail changed mid-period, with usage rows under both addresses and one id: one row, summed. Test in Task 5.1.
3. A weekly period that crosses a month boundary (Monday 2026-11-30, read on 2026-12-02): usage counts from the Monday. Test in Task 5.2.
4. More people than the gateway returns in one page: the section says the list is cut, and no total is shown that the cut rows would change. Test in Task 5.4.
5. No gateway forwards to this LLM Router: every person shows with no usage and the section says why, in one line, instead of a table of zeros. Test in Task 5.4. With two gateways of which one forwards, the other shows no such line, because a usage row names no gateway. That limit is in "Not in this plan" and in the guide.

---

## PR 1: admin API reads and the session's e-mail

Branch `fix/apps-gateway-admin-reads`. Closes F-GATEWAY-53, 62, 63, 64, 65, 68, 69.

### Task 1.1: a session takes its e-mail from the token (F-GATEWAY-53)

**Files:** Modify `packages/core/src/agents/claude-apps-gateway/session-store.ts` (`claudeAppsGatewayTokenResponse`, near line 211). Test `packages/core/test/unit/agents/claude-apps-gateway-session-store.test.mjs`.

- [ ] Failing test: a token answer with no `email` field whose access token's JWT claims carry `email: "a@example.test"` yields a session with that e-mail.
- [ ] Fall back to `claudeAppsGatewayTokenClaims(accessToken).email` when `payload.email` is absent. Correct the comment above the claims reader.
- [ ] Run the file. Commit.

### Task 1.2: answer shapes (F-GATEWAY-62, F-GATEWAY-63)

**Files:** Modify `packages/core/src/agents/claude-apps-gateway/admin-api.ts` (`cents`, the `more` of `readAppsGatewaySpend`), `served.ts` (the model `count`, `readUsage`). Tests `claude-apps-gateway-admin-api.test.mjs`, `claude-apps-gateway-served.test.mjs`.

- [ ] Failing tests: a cap amount of `-5` and one of `1.5` each fail as a wrong shape. A spend answer with no `next_page` key fails as a wrong shape. A model with `max_input_tokens: null` keeps the model list. A usage limit with `is_active: false` is not shown.
- [ ] `cents` accepts a number only when `wholeCents` does. `more` is malformed when `next_page` is missing. A null or non-number `max_input_tokens` is absent. `readUsage` drops a limit whose `is_active` is `false`.
- [ ] Run both files. Commit.

### Task 1.3: errors and order in an admin call (F-GATEWAY-64, 65, 68, 69)

**Files:** Modify `admin-api.ts` (`secrets`, `adminCall`, the four exported functions), `desktop.ts` (`desktopAppsGatewayAdminTarget`), `admin-sessions.ts` (the refresh rethrow), `packages/electron/src/main/ipc.ts` (the admin handlers), `packages/core/src/web/management-server.ts` (the admin handlers), `packages/core/src/contracts/app.ts` (`AppsGatewayAdminUnavailable`), `packages/ui/src/pages/home/shared/apps-gateway-admin.ts` (`appsGatewayUnavailableLine`). Tests `claude-apps-gateway-admin-api.test.mjs`, `claude-apps-gateway-desktop.test.mjs`, `claude-apps-gateway-admin-sessions.test.mjs`, `packages/ui/test/unit/apps-gateway-admin.test.ts`.

**Interfaces:**
- Produces: `AppsGatewayAdminUnavailable` gains `"key-missing"`.
- Produces: `AppsGatewayAdminTarget = { gateway: ManagedAppsGateway; session: ClaudeAppsGatewayAdminSession | undefined; sessionError?: Error }`. Both target builders catch a refresh error that is not a `ClaudeAppsGatewayAuthError` into `sessionError`. `admin-sessions.ts` keeps rethrowing, and the web target builder catches.
- Produces: each exported admin function takes `target: () => Promise<AppsGatewayAdminTarget>`, validates its own arguments, calls it once, and passes the resolved target to its private helpers. PR 5's `readAppsGatewayPeople` follows the same shape.
- Produces: `desktopAppsGatewayAdminTarget(request: unknown, options?: { configDir?: string }): Promise<AppsGatewayAdminTarget>`, which reads `(request ?? {}).gatewayId` as `webAppsGatewayAdminTarget` does. Each handler in `ipc.ts` passes `request` whole.

- [ ] Failing tests:
  - A call whose request throws while the key read also throws answers the request's error, and the error keeps its class (64). The seam: a target whose `gateway.adminKey.keyRef` is `{}`, which makes the key read throw a `RangeError`.
  - A spend read with a bad period never calls its target thunk (65).
  - A token route answering 503, with a stored key on the record, reads the caps `via: "key"`; with no key the call rejects with the refresh error, not "signed out" (68).
  - A record whose `adminKey` is set and whose secret is absent answers `{ state: "unavailable", reason: "key-missing" }` (69).
  - `appsGatewayUnavailableLine("key-missing")` is "The stored admin key is missing. Remove it and add it again."
- [ ] Guards, which pass today and must keep passing: in the web path the handle is still kept after the 503; `desktopAppsGatewayAdminTarget(undefined)` rejects with "This gateway is not listed." The fault of F-GATEWAY-65's desktop half is `request.gatewayId` in the `ipc.ts` handlers, which no core test reaches, so its pin is the handler change and typecheck.
- [ ] Implement. `secrets` is awaited on two paths, the catch and the echo check: on both, a failed key read falls back to the session's access token, and the original error is rethrown with credentials hidden. `adminCall` throws `sessionError` where it would answer `signed-out` and no key is stored. A write named for the bearer still never uses the key.
- [ ] Run the four files, then `npm run test:core` and `npm run test:ui`. Commit.

## PR 2: config and key storage

Branch `fix/apps-gateway-config-store`. Closes F-GATEWAY-55, 60, 61, 66, 70, 71. F-GATEWAY-67 starts here and closes with PR 4.

> **As built, 2026-12-02.** The branch is stacked on PR 1's branch, because Task 2.2 edits functions PR 1 rewrote. After PR 1 merges it is rebased onto `main`. F-GATEWAY-71 closes for its read: the delete of a key's secret is not limited to marked references, and that is F-GATEWAY-92. `deleteAppsGatewayCap` was not moved to `readAnswer` (Task 2.2): `readAnswer` throws on every answer outside 2xx, so it cannot answer the 404 of a cap already gone. The function stays on `adminCall`, and that item of F-GATEWAY-67 is dropped, not carried to PR 4. The PR body names two things: an admin key stored before this PR is entered again, and the secret delete after a failed record write has the helper and no test.

### Task 2.1: the load repair keeps the stored list (F-GATEWAY-66, the rest of F-GATEWAY-55)

**Files:** Modify `packages/core/src/config/config.ts` (the repair write in `loadAppConfig`, near line 373), `config-repository.ts` (`replaceConfigSnapshot`). Test `packages/core/test/unit/config/apps-gateways-unreadable-config.test.mjs`.

- [ ] Failing tests: with a repair trigger planted, a key record written in the same tick as `loadAppConfig()` starts is still stored when the load settles. A load that runs the repair keeps a stored gateway entry this version cannot read.
- [ ] `replaceConfigSnapshot` takes an updater over the stored row. The repair write keeps `appsGateways` and `theme` from that row, as `writeSanitizedConfig` does. Only a first load from the legacy JSON, which has no row, writes the parsed list.
- [ ] Run the config tests and `packages/core/test/unit/web/web-management-server.test.mjs`. Commit.

### Task 2.2: one id match, one listed check, one quiet delete (F-GATEWAY-55, 60, 61, 67, 70)

**Files:** Modify `config.ts` (`removeAppsGateway`, `setAppsGatewayAdminKey`, `clearAppsGatewayAdminKey`), `admin-api.ts` (`scopeBody`, `deleteAppsGatewayCap`), `desktop.ts`, `admin-key.ts`, `management-server.ts` (the four "not listed" blocks), `contracts/ipc-channels.ts` (the apps gateway keys sorted within their block, with `appSignOutAppsGateway` moved into it; the rest of the file is not sorted and stays). Tests `apps-gateways-config.test.mjs`, `apps-gateways-admin-key.test.mjs`, `claude-apps-gateway-admin-api.test.mjs`.

**Interfaces:**
- Produces, in `config.ts`: `listedAppsGateway(id: unknown): Promise<ManagedAppsGateway>`, which rejects with "This gateway is not listed."; a private `storedIdIs(entry, id)` that compares trimmed ids; a private `forgetSecret(ref)` that deletes and logs a failure instead of throwing, used at the four delete sites (`config.ts:491`, `:507`, `:510`, `:519`).

- [ ] Failing tests: removing `g1` removes a stored `" g1 "`. A key set for `g1` lands on a stored `" g1 "`. A cap created with `groupId " eng "` sends `"eng"`. With the secret delete made to throw, a key save resolves with the new record, a clear resolves, and a remove resolves with the new list. Clearing the key of an unknown id rejects with "This gateway is not listed."
- [ ] The seam for a throwing delete, measured by the audit: in a file with an isolated home, as `apps-gateways-unreadable-config.test.mjs` has, the test opens its own connection (`createBetterSqliteDatabase(APP_CONFIG_DB_FILE)`) after the first key is stored and runs `CREATE TRIGGER zz BEFORE DELETE ON secrets BEGIN SELECT RAISE(ABORT, 'planted delete failure'); END;`. Inserts still work, so the save writes its new secret and record and then meets the failing delete. Drop the trigger at the end. Dropping the table instead does not work: the save fails at its own insert.
- [ ] The site at `:507` (a delete after a failed record write) gets the helper and no test of its own. Say so in the PR.
- [ ] Implement. The four blocks call `listedAppsGateway`. `deleteAppsGatewayCap` uses `readAnswer`. Keep the spend row's `groups`, which PR 5 shows, and its `source`, which names the cap's tier and stays unused.
- [ ] Run the three files and `npm run test:core`. Commit.

### Task 2.3: a key reference names its kind (F-GATEWAY-71)

**Files:** Modify `config.ts` (`setAppsGatewayAdminKey`, `readAppsGatewayAdminKey`). Test `apps-gateways-admin-key.test.mjs`.

- [ ] Failing test: a record whose `keyRef` lacks the prefix `apps-gateway-admin-key:` reads no key, and a newly saved key's reference starts with it.
- [ ] Write the reference as `apps-gateway-admin-key:<uuid>`. The read refuses any other. No migration: a key stored before this is entered again.
- [ ] Run the file. Commit. Name the re-entry in the PR body, for the release note.

## PR 3: admin sessions

Branch `fix/apps-gateway-admin-sessions`. Closes F-GATEWAY-48, 56 and F-TEST-86, and the token half of F-GATEWAY-15. That row stays open for its race half.

> **As built, 2026-12-02.** Merged as PR 258 (`1f348222`). On the owner's word the branch also closes F-GATEWAY-86, as a fourth task: the web admin target checks the error's class itself, with three RPC tests that guard the catch and the served rethrow. No path reaches that check today, so no test fails without it (F-TEST-121). Task 3.3 renamed the helper to `withoutStoredLoginTokens`, and since the gateway config compiler calls the same helper, the strip runs there too. A load writes nothing for the strip, so the old token leaves the stored row at the next save (F-GATEWAY-101). F-GATEWAY-88 was confirmed by a read and not built: it waits on the owner's word. The reviews added F-GATEWAY-99 to 101 and F-TEST-121.

### Task 3.1: an address is checked before a handle (F-GATEWAY-48, F-GATEWAY-56)

**Files:** Modify `packages/core/src/agents/claude-apps-gateway/admin-sessions.ts` (`resolveAppsGatewayAdminSession`, `dropAppsGatewayAdminSession`), `management-server.ts` (sign-out at line 583 and the identity path at line 419, which both now pass the address), `packages/ui/src/pages/home/shared/claude-apps-gateway-login.ts` (the dropped answer after a cancel, and `ClaudeAppsGatewayLoginApi` gains `"signOutAppsGateway"`). Tests `claude-apps-gateway-admin-sessions.test.mjs`, `packages/ui/test/component/claude-apps-gateway-login.test.tsx` (its fakes gain the method).

**Interfaces:**
- Produces: `dropAppsGatewayAdminSession(handle: string | undefined, url: string): boolean`, which drops only when the entry's address equals the normalised `url`, and answers false for a missing handle or another address. Web sign-out returns it as `signedOut`.

- [ ] Failing tests: `resolveAppsGatewayAdminSession(undefined, "http://a.example.test", now)` rejects with `/must use https/`, as it does for a known handle. A drop that names another gateway's address keeps the session. In `runClaudeAppsGatewayLogin`, a cancel during a wait that then answers confirmed with a handle calls `signOutAppsGateway({ adminHandle, url })`.
- [ ] Implement: normalise the address as the first statement of both functions.
- [ ] Run both files. Commit.

### Task 3.2: the tests share no clock (F-TEST-86)

**Files:** Modify `packages/core/test/unit/agents/claude-apps-gateway-admin-sessions.test.mjs` only.

- [ ] Each test drops the handles it keeps in `t.after`. The shared clock that moves a day per test goes. The refresh token gets an ordinary expiry.
- [ ] Proof: every test passes alone (`--test-name-pattern` for three of them) and under `--test-randomize` with `--test-random-seed=1`, `2` and `3`. The file already passes in random order today (seed 1, 13 of 13), so this shows the change kept that. It does not show the fault. Commit.

### Task 3.3: a loaded config holds no gateway token (F-GATEWAY-15)

**Files:** Modify `packages/core/src/config/config.ts` (the load-time strip, near line 1023), `providers/oauth-plugin.ts` if the helper lives there. Test `packages/core/test/unit/config/claude-login-stored-auth.test.mjs`.

- [ ] Failing test: a stored `claude-apps-gateway-oauth` plugin with `authorization: "Bearer real-token"` loads with the marker bearer the import writes today and without `real-token`.
- [ ] In the helper that strips a Claude Code login, add the `claude-apps-gateway` kind: replace `auth.headers.authorization` with `Bearer ${localAgentLoginApiKey}` and keep the rest of `auth` (`removeHeaders`, `strict`). The Claude Code case drops `auth` whole; this one must not.
- [ ] Run the file. Commit.
- [ ] Not built here: the row's other half, a sign-out racing a refresh made by the gateway child process (`gateway/core-runtime/local-agent-auth-provider-hook.ts:193`). The wait in `session-store.ts:104-105` covers one process only, and a test inside the test's own process would pass without touching the race. Settling it needs a run with the real child. The row stays open for that half.

## PR 4: page state and labels

Branch `fix/apps-gateway-page-state`. Closes F-UI-12, 13, 14, 15, 17, 18.

> **As built, 2026-12-03 UTC.** Merged as PR 259 (`9b80851f`). It also closes F-GATEWAY-67, without the `deleteAppsGatewayCap` item dropped under PR 2. Three things differ from the tasks below. The page holds one load gate per section, not one for all, since one section's load must not drop another's answer, and Show older checks the audit gate without advancing it. A `reads` counter reloads the sections on every re-read of the view, and a `reading` flag drives Check again. And the review of the PR found that those reloads could start a sign-in-ended re-read again without end while the identity read kept failing, so a view whose identity read failed counts as settled (`appsGatewayRereadSettled`); the page path was confirmed by reading, and the server answer that would start it was not reproduced. The Remove key busy state and error are kept per gateway, a reload clears the audit error and not a cap write's, and `updatedAt` left the caps RPC. A browser check at `96c4a9ef` against a fake gateway passed for every task; the two commits after it were not in that build. The build, reviews and browser check added F-UI-21 to 23 and F-TEST-122.

### Task 4.1: a late answer is not shown (F-UI-12, F-UI-13)

**Files:** Modify `packages/ui/src/pages/home/shared/apps-gateway-admin.ts`, `components/apps-gateway-admin.tsx` (`showSections`, `showOlder`, `keep`), `components/apps-gateway.tsx` (`readView`, the re-read after a sign-in ended). Test `packages/ui/test/unit/apps-gateway-admin.test.ts`.

**Interfaces:**
- Produces, in `shared/apps-gateway-admin.ts`: `appsGatewayLoadGate(): { current(): number; next(): number }`, and `appsGatewayShowable<T>(gate, started: number, value: T): T | undefined`, which answers undefined for an answer started before the newest load. The component holds the gate in `useRef(appsGatewayLoadGate())`. PR 5's People load goes through the same gate.
- Produces: `appsGatewayReloadEnded(adminHandle: string | undefined, sections: AppsGatewayAdminReloaded): boolean`, the sign-in-ended check `keep` makes today, and `appsGatewayRereadFailed(rereadHandles: Set<string>, adminHandle: string): void`, which forgets the handle so that it can be re-read.

- [ ] Failing tests: an answer started before a newer load is not showable. A reload whose caps answer `signed-out` reports that the sign-in ended, as a first load does. A re-read that failed lets the same handle be re-read again.
- [ ] Implement. `showSections` and `showOlder` pass through the gate and through the same sign-in-ended check as `keep`. A handle is marked as re-read only after `readView` loaded.
- [ ] Run the file. Commit.

### Task 4.2: a re-read keeps the drafts (F-UI-14)

**Files:** Modify `shared/apps-gateway.ts` (the loaded state gains `url: string`, set by `loadAppsGatewayView`), `components/apps-gateway.tsx` (`readView`). Test `packages/ui/test/component/apps-gateway.test.tsx`, which already tests `shared/apps-gateway.ts`; its loaded fixtures gain `url`.

- [ ] Failing test for `appsGatewayViewWhileReading(current: AppsGatewayViewState, url: string): AppsGatewayViewState`: for a view loaded with that address it answers the view, and otherwise `{ state: "loading" }`.
- [ ] `readView` sets the view through it, so the sections stay mounted across a re-read.
- [ ] Browser check on an isolated `llmr serve` with a fake gateway: type into the cap form, press Check again, and the text is still there. Commit.

### Task 4.3: a stored key can be removed while the gateway is down (F-UI-15)

**Files:** Modify `components/apps-gateway.tsx` (the ready gate, near lines 282 to 293), `components/apps-gateway-admin.tsx` (split the stored key's line and its Remove into `AppsGatewayStoredKey`). Test `packages/ui/test/component/apps-gateway-admin.test.tsx`.

- [ ] Failing test: `AppsGatewayStoredKey` for a record with a write key renders the access line and a "Remove key" button, and renders nothing for a record with no key.
- [ ] Outside the ready gate the page renders `AppsGatewayStoredKey` for a loaded view that is not ready. The key form and every other section stay inside the gate.
- [ ] Browser check: stop the fake gateway, see Unreachable with the key line and Remove, remove it, and the record has no key. Repeat with the gateway answering 503 on `/readyz`. Commit.

### Task 4.4: labels and the audit line (F-UI-17, F-UI-18)

**Files:** Modify `components/apps-gateway-admin.tsx` (the two period selects, the cap row's Remove, Yes and No, the $0.00 warning, the audit line near line 225). Test `packages/ui/test/component/apps-gateway-admin.test.tsx`.

- [ ] Failing tests: the markup has `aria-label="Spend period"` and `aria-label="Cap period"`, `aria-label="Remove the cap for Group eng, monthly"`, a `role="status"` element that is present with no warning in it, and an audit line whose class has `break-words` and no `truncate`.
- [ ] Implement. The status element is always rendered and holds the warning when there is one.
- [ ] Browser check at 390 px wide, in both themes, with a 70-character actor: the whole line shows. Commit.

### Task 4.5: shared parts move out (the rest of F-GATEWAY-67)

**Files:** Create `components/apps-gateway-parts.tsx` with `ErrorBox` and `SectionTitle`. Modify `apps-gateway-admin.tsx`, which defines them today, and `apps-gateway.tsx`, which imports them. One slug helper in `shared/apps-gateway-admin.ts`, used by `providers.tsx` in place of its copy. Modify `packages/core/src/agents/claude-apps-gateway/status.ts`, `admin-api.ts` and `contracts/app.ts` for the two steps below.

- [ ] Remove the branch of `readAppsGatewayStatus` that handles a rejected landing read: `readAppsGatewayVersion` never rejects. Read the function first and keep the branch if that is no longer true.
- [ ] Drop `updatedAt` from `AppsGatewayCap` and from the reader (`readStampedCap`): nothing shows it. The audit event's `Omit<AppsGatewayCap, "updatedAt">` becomes `AppsGatewayCap`.
- [ ] `deleteAppsGatewayCap` stays on `adminCall`. PR 2 found that `readAnswer` cannot answer the 404 of a cap already gone, so that item of the row is not done and the row's closing entry says so.
- [ ] No behaviour changes. This closes F-GATEWAY-67. `npm run typecheck`, `npm run lint`, `npm run test:ui`. Commit.

## PR 5: People (phase 3, G-7)

Branch `feat/apps-gateway-people`. Built on PRs 1 to 4.

> **As built, 2026-12-03 UTC.** Merged as PR 260 (`3cd2c161`). The proof of Task 5.6 ran on the harness with Claude Code 2.1.334: the effective row's `scope.user_id` and `usage_events.forwarded_user_id` were the same value, equal to the token's `sub`, so the join has its key. After a $25 monthly cap set from the page, People showed the mock user with the cap, the gateway's spend, "1 request" and 17 tokens. Five things differ from the tasks below. The newest e-mail of a group is read with a window function in one pass, after the whole-branch review timed the first form at 18.4 s on 100,000 rows against 179 ms (scratch database, narrowed table). The usage is read only after the gateway answered ok, not beside it. `AppsGatewayPersonUsage` gained `unpricedRequests`, and a person's line says "N requests without a price" after the cost, because a request LLM Router could not price was shown as a plain $0.00. People has its own load gate, as PR 4 built one per section, and its table sits in a named region that takes focus. The e-mail match folds A to Z only on both sides, as SQLite's `lower()` does. The Spend section's shared parts moved to `apps-gateway-parts.tsx`. The build, the reviews and the proof added F-GATEWAY-102 to 104, F-UI-24 and F-TEST-123.

### Task 5.1: usage grouped by the forwarded user

**Files:** Modify `packages/core/src/usage/store.ts`, `packages/core/src/contracts/app.ts`. Test `packages/core/test/integration/usage/usage-store.test.mjs`.

**Interfaces:**
- Produces, in `contracts/app.ts`:

```ts
export type AppsGatewayPersonUsage = { costUsd: number; models: string[]; providers: string[]; requests: number; totalTokens: number };
```

- Produces, in `usage/store.ts`: `export type ForwardedUserUsage = AppsGatewayPersonUsage & { email: string; userId: string }`; the method `UsageStore.getUsageByForwardedUser(since: Date): Promise<ForwardedUserUsage[]>`, which the tests call on their own store instances; and a module function `getUsageByForwardedUser(since)` that calls the shared store and, like `getUsageTotalsSince`, logs and answers `[]` on an error.

- [ ] Failing tests, each recording events through the store's own `record`:
  - Two events for id `sub-1` under two e-mails give one row with `requests: 2`, the token and cost sums, and the newest e-mail.
  - Two events with no id and e-mails `A@x.test` and `a@x.test` give one row with `userId: ""`.
  - An event with neither field gives no row.
  - An event before `since` is not counted.
  - `models` and `providers` are distinct and sorted.
- [ ] Implement with one query, with each of these pinned:
  - Before the read: `this.priceAfterRead(database, this.backfillFromRequestLogs(database, since))`, as `getTotalsSince` does.
  - WHERE: `buildUsageWhereClause(since, {})`, so the rows are the ones the Overview counts (it leaves out the `proxy` provider), plus `(forwarded_user_id <> '' OR forwarded_user_email <> '')`. Every such row is one request, whatever its path or status.
  - GROUP BY: `CASE WHEN forwarded_user_id <> '' THEN 'id:' || forwarded_user_id ELSE 'email:' || lower(forwarded_user_email) END`, so an id can never collide with an e-mail.
  - `email`: the e-mail of the group's newest row, as stored. For an e-mail-only group that is the newest spelling.
  - `costUsd`: `SUM(COALESCE(cost_usd, 0))`. `totalTokens`: the `computed_total_tokens` expression `readUsageTotals` uses.
- [ ] Run the file. Commit.

### Task 5.2: the join

**Files:** Create `packages/core/src/agents/claude-apps-gateway/people.ts`. Modify `admin-api.ts` (export the effective read), `contracts/app.ts`. Test `packages/core/test/unit/agents/claude-apps-gateway-people.test.mjs`.

**Interfaces:**
- Consumes: `getUsageByForwardedUser` (5.1), the thunk target of 1.3, and the existing `AppsGatewayAdminResult`.
- Produces, in `contracts/app.ts`:

```ts
export type AppsGatewayPerson = AppsGatewaySpendRow & { usage?: AppsGatewayPersonUsage; usageBy?: "email" | "id" };
export type AppsGatewayPeople = { identitySeen: boolean; more: boolean; period: AppsGatewayCapPeriod; rows: AppsGatewayPerson[]; since: string };
```

- Produces, in `admin-api.ts`: `readAppsGatewayEffective(target: AppsGatewayAdminTarget, period: AppsGatewayCapPeriod, limit: number)`, exported for `people.ts`. It takes a resolved target and is the effective half of today's `readAppsGatewaySpend`, which now calls it with 200.
- Produces, in `people.ts`: `appsGatewayPeriodStart(period: AppsGatewayCapPeriod, nowMs: number): Date`; `joinAppsGatewayPeople(spend: AppsGatewaySpendRow[], usage: ForwardedUserUsage[]): AppsGatewayPerson[]`; `readAppsGatewayPeople(target: () => Promise<AppsGatewayAdminTarget>, period: unknown, nowMs = Date.now(), usageSince = getUsageByForwardedUser): Promise<AppsGatewayAdminResult<AppsGatewayPeople>>`, which validates the period, calls the thunk once and passes the resolved target on.

- [ ] Failing tests:
  - `appsGatewayPeriodStart` at `2026-12-02T06:00:00Z`: daily `2026-12-02T00:00:00.000Z`, weekly `2026-11-30T00:00:00.000Z`, monthly `2026-12-01T00:00:00.000Z`. At `2026-12-06T23:59:59Z`, a Sunday, weekly is still `2026-11-30`.
  - Join by id: a usage row `sub-1` lands on the spend row `sub-1` with `usageBy: "id"`. Ids differing only in case do not match.
  - Join by e-mail: a usage row with no id and `A@x.test` lands on the spend row whose e-mail is `a@x.test`, with `usageBy: "email"`.
  - A person with an id row and an e-mail-only row gets the sums of both, the union of models and providers, and `usageBy: "id"`.
  - An e-mail-only usage row whose address is on two spend rows lands on neither.
  - A usage row that matches no spend row is not in the answer. A spend row with no usage has no `usage` key.
  - The order of the spend rows is kept.
  - `readAppsGatewayPeople` against a fake gateway: a bad period rejects before any request; an unavailable effective answer passes through unchanged; `more` is the gateway's; `since` is the period start; `identitySeen` is true when the usage read returned any row, matched or not; the request asks for `limit=1000` and `sort=spend_desc`.
- [ ] Implement. `joinAppsGatewayPeople` is pure.
- [ ] Run the file and `claude-apps-gateway-admin-api.test.mjs`. Commit.

### Task 5.3: the RPC method

**Files:** Modify the seven places named in Global Constraints. Test `packages/core/test/unit/web/web-management-server.test.mjs`, whose apps gateway tests and helpers (`startAppsGatewayWebServer`, `listAppsGateway`, `startFakeAppsGateway`) start near line 435.

**Interfaces:**
- Produces: `getAppsGatewayPeople(request: AppsGatewaySpendRequest): Promise<AppsGatewayAdminResult<AppsGatewayPeople>>`, channel `appGetAppsGatewayPeople: "llmr:app:get-apps-gateway-people"`.

- [ ] Failing test: over the web RPC, `getAppsGatewayPeople` for a listed fake gateway with a stored read key answers `state: "ok"`; for an unlisted id it rejects with "This gateway is not listed."
- [ ] Wire it beside `getAppsGatewaySpend` in each place. In the web path the admin handle carries the call, as it does for spend.
- [ ] `npm run typecheck`, the test file. Commit.

### Task 5.4: the People section

**Files:** Create `packages/ui/src/pages/home/shared/apps-gateway-people.ts` and `components/apps-gateway-people.tsx`. Modify `shared/apps-gateway-admin.ts` (`reloadAppsGatewayAdminSections` and `AppsGatewayAdminApi` gain people), `components/apps-gateway-admin.tsx` (render the section after Spend, loaded with Spend's period through the gate of Task 4.1). Tests `packages/ui/test/unit/apps-gateway-people.test.ts`, `packages/ui/test/component/apps-gateway-people.test.tsx`.

**Interfaces:**
- Produces, in `shared/apps-gateway-people.ts`: `appsGatewayPeopleNote(people: AppsGatewayPeople): string | undefined` and `appsGatewayPersonUsageLine(person: AppsGatewayPerson): string`.

Exact copy:

| When | Text |
|---|---|
| Section title | People |
| Under the title | What the gateway reports for each person, beside what LLM Router recorded for them since {since, as a UTC date}. |
| `identitySeen` is false | LLM Router has recorded no gateway user in this period. It records one only for a request made with a key marked as a trusted forwarder, which is how a gateway that forwards to this LLM Router is set up. |
| `more` is true | Showing the 1,000 people with the highest spend. |
| A person with no `usage` | No requests through LLM Router |
| `usageBy` is `email` | matched by e-mail |
| No rows | No one has made a request through this gateway in this period. |

- [ ] Failing tests:
  - `appsGatewayPeopleNote` answers the `identitySeen` line when it is false, the `more` line when `more` is true, both joined by a space when both hold, and undefined otherwise.
  - `appsGatewayPersonUsageLine` for `{ requests: 3, totalTokens: 1234, costUsd: 0.5, models: ["a", "b"], providers: ["p"] }` is "3 requests, 1,234 tokens, $0.50, a and b, through p", and for a person with no usage is the "No requests" line.
  - The component renders one row per person with the name or, failing that, the e-mail or the id, the groups, the cap and spend formatted as the Spend section formats them, and the usage line. It renders no totals row. With `identitySeen` false it renders the note and no usage column. With an unavailable result it renders the same line the Spend section renders for that reason.
- [ ] Implement. A table inside the section scrolls sideways at 390 px instead of cutting a column.
- [ ] `npm run test:ui`. Commit.

### Task 5.5: the guide

**Files:** Modify `docs/src/content/docs/en/guides/claude-apps-gateway.md`.

- [ ] Add a People paragraph after Spend: what the two halves are, that the LLM Router half exists only when the gateway forwards to this LLM Router with a key marked as a trusted forwarder, that it starts from the day that key was marked, that a person is matched by the id the identity provider gives them and by e-mail only for a request recorded with no id, that the list holds the 1,000 highest spenders, and that a usage record names no gateway, so with two gateways the "no gateway user" line shows only when neither forwards. The page's opening line counts its sections ("five more sections", near line 54): make it six. Commit.

### Task 5.6: proof on the harness

Not a test in the suite. Follow the recipes in the phase 2 plan's "Build" section for the harness and the browser.

- [ ] Hash the real home's Claude files. Start `llmr serve` with its own gateway running (not `--no-gateway`, because the request must be served), under `env -i`, with `HOME` and the three `LLMR_INTERNAL_*` dirs in a scratch folder, one provider that points at a mock upstream on loopback, and one API key marked as a trusted forwarder.
- [ ] Start the harness with `--upstream` set to that LLM Router and `--api-key` set to that key. Sign in to the harness by the device flow with curl as the mock user (the recipe kept from phase 1; the page's own sign-in lives only in the server's memory and gives no token to send with). Send one `/v1/messages` request through the gateway with that token.
- [ ] Compare the two ids: the `user_id` of the mock user's effective row and `forwarded_user_id` of the usage row. They must be equal. If not, stop.
- [ ] Give the mock user a monthly cap from the page. Open People with the monthly period: one row, the mock user, with the cap, the gateway's spend, "1 request" and LLM Router's token count for that request.
- [ ] Stop the harness with Ctrl-C in its terminal. Its own cleanup stops the gateway, takes the containers and the volume, and deletes the rendered files that hold the signing secret and the admin keys. Hash the real home's files again: equal.

## After the PRs

- Close each row with a `CLOSE` entry in the map of `build.py` and rerun it. F-GATEWAY-67 closes after PR 4. F-GATEWAY-15 stays open for its race half, with its action cell saying so.
- Update the spec's Status line and its phase 3 row with the PR numbers.
- Move this plan to `completed/` and repoint the index's Stage 1 link.

## Not in this plan

- People who sent requests through LLM Router and are not in the gateway's list. A usage row names no gateway, so they cannot be placed under one.
- Telling apart which of two gateways forwarded a request. The "no gateway user" line shows only when no gateway forwards.
- A user id longer than 120 characters. LLM Router cuts a forwarded id at that length (`gateway/http/io.ts`), so such a person never joins by id.
- The race half of F-GATEWAY-15 (Task 3.3).
- A total across people. The list can be cut at 1,000.
- A per-person page, charts, or a filter. The spec's People section is the join.
- The seven rows the reviews of PR 1 added to B7 on 2026-12-02: F-GATEWAY-86 to F-GATEWAY-91 and F-TEST-119. B7 has 31 rows with them, and this plan fixes 24. Three are looked at when the PR that edits their file is built, and each is built there only on the owner's word: F-GATEWAY-87 with Task 2.3, and F-GATEWAY-86 and F-GATEWAY-88 with PR 3. F-GATEWAY-88 is the desktop identity path never applying the address rule, found while researching F-GATEWAY-48. Task 2.3 narrowed F-GATEWAY-87 to a store that itself fails.
- The eight rows the reviews of PR 2 added to B7 on 2026-12-02: F-GATEWAY-92 to F-GATEWAY-98 and F-TEST-120. B7 has 39 rows with them. None is built by this plan. F-GATEWAY-92 has to be done before phase 5 stores another kind of secret.
- The four rows the builds and reviews of PR 3 added to B7 on 2026-12-02: F-GATEWAY-99 to F-GATEWAY-101 and F-TEST-121. B7 has 43 rows with them. None is built by this plan. F-GATEWAY-86 was built with PR 3 on the owner's word, and F-GATEWAY-88 was not.
- The four rows the build, reviews and browser check of PR 4 added to B7 on 2026-12-03 UTC: F-UI-21 to F-UI-23 and F-TEST-122. PR 4 closed seven rows, so B7 has 23 open rows with them. None of the four is built by this plan.
- The five rows the build, reviews and proof of PR 5 added to B7 on 2026-12-03 UTC: F-GATEWAY-102 to F-GATEWAY-104, F-UI-24 and F-TEST-123. B7 has 28 open rows with them. None is built by this plan.
