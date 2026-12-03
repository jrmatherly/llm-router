# Second review of the phase 4a plan

Goal: LLM Router runs and supervises `claude gateway` itself, and the plan at `docs/superpowers/plans/completed/2026-12-03-apps-gateway-phase-4a.md` (main `a5c77093`) must be right before a builder follows it. The picks P-1 to P-9 are accepted and not argued here.

Labels: **read** (opened the code or text), **run** (throwaway script outside the repo, deleted), **inferred**.

Counts: Wrong 7, Missing 6, Unclear 5, Minor 5.

## Wrong

**R-1. Task 2.3: `commandSearchPath` does not split a POSIX `PATH`.** (read)
`listEntries` splits on `;` only ("The Windows rule on every platform", `platform/command-path.ts:65-76`), and its only callers are Windows code (`windows-app-discovery.ts:321`, `resolveCommandFile`). On macOS and Linux `PATH=/usr/bin:/bin` comes back as one folder named `/usr/bin:/bin`, so `findAppsGatewayBinary` never finds `claude` on `PATH`. The task's tests only cover the `~/.local/bin` fallback and "none anywhere", so they pass with the bug.
Correction: split `PATH` on `path.delimiter` in the new function (not through `commandSearchPath`), and add a test where `claude` sits in a `PATH` folder and nowhere else.

**R-2. Task 2.5: the re-run child gets a home of its own.** (read)
Every bundled test file imports `build/test-home.mjs` first (`build/test.mjs:172-183`). It runs `mkdtempSync` under `LLMR_TEST_HOME` and `isolateTestHome` overwrites `HOME`, `LLMR_INTERNAL_HOME_DIR` and `LLMR_INTERNAL_USER_DATA_DIR` (`build/test-home.mjs:15-17`, `build/test-home-env.mjs:5-12`). `CONFIGDIR` and `DATADIR` are fixed when the module loads (`config/constants.ts:9,13`). So two contenders started from `process.argv[1]` open two different `config.sqlite` files. Both claims succeed, and the test cannot prove the race. The child also runs the file's `test()` calls again unless the contender branch exits before they register.
Correction: in the contender branch, set the shared home's variables again and load the supervisor with `await import(...)` after that, as `apps-gateways-unreadable-config.test.mjs:13-24` does. Exit before any `test()` is registered. Assert that both sides opened the same `APP_CONFIG_DB_FILE`.

**R-3. Task 2.2 and 2.4: a process refuses its own claim.** (inferred from the text)
"A claim while the owner lives is refused". Task 2.4's restart after a crash or after the backoff is "a new start", and Start begins with the claim. While this process is alive, its own row names it, so every restart would end in `owned-elsewhere`. `deleteOwnedAppsGateway` (Task 3.1) also begins with "claim, and refuse when another LLM Router owns the gateway", so it refuses a gateway this process supervises.
Correction: a claim whose live owner equals `self` (same pid and start) succeeds and keeps the gateway fields. Add that case to Task 2.2's tests and a restart-after-kill assertion of `owned-elsewhere` never appearing to Task 2.4.

**R-4. Task 1.2: the version hash cannot be computed for an `llmr` upstream.** (read, plan:111 and plan:114)
"A version's `sha256` is taken over the file rendered with no `llmrBaseUrl`", and the test list says rendering an `llmr` upstream "with no address throws". Task 1.3 asserts the stored hash equals that render, and Task 4.1 writes version 1 for the default `llmr` upstream, so every default create fails.
Correction: hash a render with a fixed placeholder address (say `http://llmr.invalid`), or a render that leaves `base_url` out, and name that rule in both tasks.

**R-5. Task 1.1: "an entry with no `mode` is skipped" breaks two existing tests the plan does not name.** (read)
`apps-gateways-config.test.mjs:82` and `apps-gateways-admin-key.test.mjs:61` plant `{ id: " g1 ", name, url }` with no `mode` and assert that it loads. Today `parseAppsGateways` reads such an entry as remote (`config.ts:596-617`), and the plan's own guard says "a remote entry loads as it does now".
Correction: keep an entry with no `mode` as remote and skip only an unknown `mode`. Otherwise add both files to Task 1.1 and change their fixtures to `mode: "remote"`.

**R-6. Task 1.3 and 3.2: `AppsGatewayEvent` has no home the interface can import.** (read)
Task 3.2 returns `events: AppsGatewayEvent[]` and Task 3.3 renders them. No task produces that type. Task 1.3 puts the event code in `supervisor/versions.ts`, and the renderer may import only `@llmr/core/contracts/*` and a few listed pure modules (`.claude/rules/ui.md`). `deleteAppsGatewayData` is tested in Task 1.3 and used in Task 3.1, but it is missing from 1.3's Produces, and so is the writer of version 1 that Task 4.1 calls.
Correction: Task 1.3 produces `AppsGatewayEvent` in `contracts/app.ts`, plus `deleteAppsGatewayData(gatewayId)` and `writeAppsGatewayVersion(gatewayId, document)` by name.

**R-7. Task 3.2: the web path of the event's actor.** (read, inferred)
Task 1.3 records `{ kind: "person" }` "when a gateway session is held". Over `llmr serve` a person's session is per browser and keyed by `adminHandle` (O-11; `webAppsGatewayAdminTarget`, `management-server.ts:630-636`). The five new requests carry only `{ gatewayId }`, and `start()`, `stop()`, `superviseAppsGateway` and `haltAppsGateway` take no actor, so no path carries a person to the record.
Correction: add `adminHandle?` to the start, stop and remove requests. Resolve the actor in the handler and pass `actor` down through the registry into `start`, `stop` and the event writer. The supervisor's own restarts keep `{ kind: "supervisor" }`.

## Missing

**N-1. The existing `removeAppsGateway` RPC still removes an owned gateway.** (read) It is wired in `ipc.ts:289-291`, `management-server.ts:527` and `App.tsx:3298`. After PR 4, a call by an old page, a script or a second LLM Router deletes the record. That leaves the process running, the row, the version, the secrets, the key and `stateDir`, and it skips the "owned elsewhere" refusal. Make the two RPC handlers refuse `mode: "owned"` and point to `removeOwnedAppsGateway`. `deleteOwnedAppsGateway` keeps calling the config function. Task 3.3 must say that Remove on an owned gateway calls `removeOwnedAppsGateway` and is disabled for `owned-elsewhere`.

**N-2. `App.tsx` is in no task's Files.** (read) `persistAppsGateways` takes `() => Promise<ManagedAppsGateway[]>` and only replaces `appsGateways` (`App.tsx:1160-1170`). `removeOwnedAppsGateway` (3.2) and `createOwnedAppsGateway` (4.1) answer `{ apiKeys, gateways }`, and `setAppsGatewayOnQuit`'s answer is not given. Without new wiring the page drops the keys, and the reason those methods return them (M-10) is lost. Name `App.tsx` and the API keys state update in Tasks 3.3 and 4.2. Give `setAppsGatewayOnQuit` an answer shape.

**N-3. A refused supervisor never tries again.** (inferred) Both the desktop app and `llmr serve` on one home call `startOwnedAppsGateways` at boot. The loser holds `owned-elsewhere` until someone clicks Start. When the owner then quits or crashes, the gateway is left stopped (desktop quit, P-9) or unsupervised (a crash). Nobody restarts it, and the page keeps saying "run by another process". The spec wants adoption after an LLM Router crash (O-7). An `owned-elsewhere` supervisor should retry the claim on the adopted-process poll and adopt when the owner is dead. Test it in Task 2.5 by killing the winner and waiting, with no second `start()` call.

**N-4. The forwarding key changed by hand.** (inferred) The key "Apps gateway <name>" is an ordinary row on the API keys page. Deleted there, it takes effect within a second (`api-key-authorizer.ts:234-247`): the running gateway gets 401s from LLM Router, and the next start cannot read a key by `forwarderKeyId`. Task 2.4 has no rule for that. A regenerated value also breaks the running gateway until its next start. Say what the start does when the key is gone (`crashed`: "the key this gateway forwards with was deleted"). Either refuse the delete on the API keys page or warn there that the key belongs to a gateway.

**N-5. LLM Router's own gateway stopped while an owned gateway forwards to it.** (read) `stopGateway` (`management-server.ts:605-609`) and the desktop toggle stop it, and `--no-gateway` never starts it. The owned gateway then reports `running` while every request fails upstream. Under `--no-gateway`, `createOwnedAppsGateway` "then the supervisor's start" contradicts Task 3.1's "starts no supervisor". Decide whether the Process section shows "LLM Router's gateway is stopped" for an `llmr` upstream, and whether create under `--no-gateway` starts a supervisor.

**N-6. What removal leaves.** (read) `removeAppsGateway` deletes the admin key's secret (`config.ts:482-497`). The device sign-in session file under `CONFIGDIR/claude-apps-gateway/` and the in-memory web admin sessions stay, and so does a provider imported from an `anthropic`-upstream owned gateway. P-7 says nothing of the gateway is left. Add the session file and the in-memory sessions to `deleteOwnedAppsGateway`'s order. Either refuse removal while a provider uses the gateway, or name the provider in the confirmation.

## Unclear

**U-1. Task 3.1: where `onQuit` is read at quit.** `stopOwnedAppsGateways({ desktop })` takes no records, so it reads the `gateway` each supervisor was created with. A change made with `setAppsGatewayOnQuit` then has no effect until LLM Router restarts. Say that it reloads the record from config at quit (inferred).

**U-2. Task 3.1: `deleteOwnedAppsGateway` with no supervisor here.** When the owner is dead and the gateway was left running (serve quit, `leave`), the claim returns `previous`, and the new row has no `gatewayPid`. Task 2.4's stop signals only a pid in the row. So the order as written stops nothing, and then deletes `stateDir` under a live gateway. Say that removal adopts first, from `previous` or with `findGatewayProcesses`, then stops (inferred).

**U-3. Task 4.1 tests and the real binary.** `createOwnedAppsGateway(draft)` and `checkOwnedAppsGatewayDraft(draft)` take no binary path, and the test process's `PATH` holds the developer's `claude` (only `HOME` is isolated, `test-home-env.mjs:5-12`). As written, the tests run the real `claude gateway --help`, `--check` and a real start. State the seam: an injected binary, or `PATH` set to a temp folder holding a fake `claude` script that answers `--version`, `gateway --help`, `--check config` and `gateway --config`. Add the `t.after` group kill, because create starts a supervisor (read, inferred).

**U-4. Task 2.4: "start from the last good file" needs the env names.** `gateway.last-good.yaml` holds `${VAR}` names whose values come from the `envNames` of a render. When the active version cannot be read, no render gives them. Store the env-name map beside the last good file, or drop the fallback in 4a, because a version row in local SQLite is only unreadable when the secrets are too (inferred).

**U-5. Task 4.1: "the web port".** No config field holds it (`contracts/app.ts:816` has `corePort`, and the serve port is a CLI option). The desktop app has none, and another `llmr serve` on the same home is invisible to this process. Name the source (this process's own listen port only) or drop the item. The "accepts a connection" probe already covers a live one (read).

## Minor

- Task 3.2's test path `packages/core/test/integration/web-management-server.test.mjs` does not exist. The file is `packages/core/test/unit/web/web-management-server.test.mjs` (read).
- Task 2.5's file belongs under `packages/core/test/integration/agents/`, like the folder's other tests (read).
- Task 3.1's "`--no-gateway` starts no supervisor" is a management-server option (`management-server.ts:198`), so its test belongs in the web server test, not the registry unit test (read).
- The status line at plan:3 and the Self-review at plan:310 still say the picks wait for his word. They were accepted (read).
- Task 2.3 takes `drainMs` and Task 2.4's stop limit depends on it, but neither the document nor the record holds it. Say that 4a always uses the 25 s default (read).

## Order and size

- PR boundaries hold for typecheck: no consumer narrows `ManagedAppsGateway.mode` today (git grep), Task 3.2 carries the two UI fixes, and PR 2 uses only PR 1's events table and `forwarderKeyId`. Between PR 1 and PR 3 nothing creates an owned record, so the old remove path is only a hazard from PR 4 on (N-1).
- Task 2.4 is too big for one session: it has twelve behaviours plus events. Split it into 2.4a (start, adopt, stop, the one-promise rule, port probe) and 2.4b (restart, backoff, generation counter, the adopted poll, the last good file).
- Task 3.2 touches seven places for five methods, the status merge and the UI badge. Split the status merge with its UI fix (3.2a) from the five methods (3.2b).
- Task 4.1 is large but coherent. Its rollback tests need a fault seam per write, which the task does not name.

## First audit, not fully resolved

- W-3: half. It now uses `commandSearchPath`, which is wrong on POSIX (R-1).
- W-5: resolved wrongly (R-2).
- M-1: half. The table exists, the actor does not travel (R-7), and the type is misplaced (R-6).
- M-4: half. The RPC path is unguarded (N-1), and the claim refuses itself (R-3).
- M-5: the id is stored, but a key deleted by hand is not handled (N-4).
- M-10: half (N-2).
- M-12: introduced R-4.
- M-14: Task 4.1's create tests start a supervisor with no group kill (U-3).
All other W, M, U and minor items read as resolved in the current text.

## Not checked

The Linux `/proc` read, Windows, the real `claude` binary, Postgres and Dex. No test suite or typecheck was run. One throwaway run confirmed that macOS `ps -o lstart=,command=` and `ps -axo` do not truncate a 300-character command line when the output is not a terminal. Lines 226-327 of `apps-gateway.tsx`, `local-providers/claude-apps-gateway.ts:34-74` and the API keys page's edit and regenerate flows were not re-read. Whether the API keys page lets a person regenerate a key in place was not looked up.
