# Audit of the phase 4a plan draft

Goal: LLM Router runs and supervises `claude gateway` itself, and the plan a builder follows must be right first. This audit tries to prove `docs/superpowers/plans/completed/2026-12-03-apps-gateway-phase-4a.md` wrong against `main` at `337d9f9a` and the spec `docs/superpowers/specs/2026-11-24-claude-apps-gateway-management.md`.

Labels: **read** (opened the code or text), **run** (ran a throwaway script outside the repo, since deleted), **inferred** (follows from what was read, not run).

Counts: Wrong 6, Missing 14, Unclear 5, Minor 5.

## Wrong

**W-1. Task 3.1 and 4.1: `stopWithLlmr` contradicts O-7 once a gateway crosses modes.** (read, inferred)
O-7 (spec:288) says the gateway stops with the desktop app, keeps running under a server, and is a setting of the gateway. The plan fixes the flag at creation by the creating surface (plan:203) and then applies it in whichever mode quits. A gateway created in the desktop app and later adopted by `llmr serve` is stopped when the server quits. A gateway created over `llmr serve` and adopted by the desktop app keeps running after the app quits. Both cases go against the decision. No task lets anyone change the flag, so it is not a setting a person can use.
Correction: the default follows the mode that is quitting (desktop stops, server leaves running). The stored field is an override that the Process section can change. If that reading is wrong, the owner has to say so before the build.

**W-2. Task 2.2: the liveness read cannot run inside the transaction as written.** (read, run)
`runTransaction(database, operation: () => void)` is synchronous: BEGIN IMMEDIATE, `operation()`, COMMIT (`config/config-repository.ts:870-883`). Task 2.1's `readProcessIdentity` returns a Promise and on macOS runs `ps`. Run with `node:sqlite` and an async `ps` read inside the callback, the order was `begin -> commit -> liveness read done -> write`, and the write landed outside any transaction. The prototype only won 40 of 40 rounds because `lib.mjs` used `execFileSync` inside the transaction.
Correction: either the identity read is synchronous (`readFileSync` of `/proc`, `execFileSync("/bin/ps")`) and `updateRuntimeState`'s callback stays synchronous, or the claim is a compare-and-swap. In the second form, read the row, check liveness outside, then write in one transaction only if the row still equals what was read, and retry otherwise. Say which, and make the signature `update: (current) => unknown` with no Promise.

**W-3. Task 2.3: `findAppsGatewayBinary` never answers `undefined` on Linux or macOS.** (read)
`resolveCommandFile` returns `command` unchanged on every platform except win32 (`platform/command-path.ts:78-82`). The plan's "a start with no binary found ends in `crashed` with the reason" (plan:179) therefore never fires. The spawn fails with ENOENT instead, inside the child's PATH. That PATH comes from the allow list, and a desktop app launched from Finder has a minimal PATH, which does not hold `~/.local/bin` where `claude` installs (prototype `sup.mjs` hardcoded `~/.local/bin/claude`) (inferred).
Correction: search the directories of `commandSearchPath(env)` for an executable file named `claude` (add `~/.local/bin` for the desktop app) and store the absolute path. Treat a spawn `error` event as `crashed` with that reason.

**W-4. Task 2.1: on macOS, `ps -o lstart` depends on the reader's time zone and locale.** (run)
The same pid read three ways: `TZ=UTC` gave `Thu Dec  3 02:51:17 2026`, `TZ=America/Los_Angeles` gave `Wed Dec  2 18:51:17 2026`, and `LC_ALL=fr_FR.UTF-8` gave `jeu.  3 déc. 02:51:17 2026`. Suppose the desktop app and `llmr serve` run with different `TZ` or `LANG`. Each reads the other's `ownerStart` as a different process, takes the row and starts a second gateway on the same port, which fact 1 says does not fail. The same skew makes adoption reject the real gateway.
Correction: run `ps` with `env: { LC_ALL: "C", TZ: "UTC", PATH: "/bin:/usr/bin" }`. Add a test that reads one pid under two `TZ` values and gets the same `start`.

**W-5. Task 2.5: the precedent it names does not do what the task needs.** (read)
`config-concurrency.test.mjs:31-44` runs its second process with `spawnSync` and raw `better-sqlite3`. It imports no core module and it blocks. Test files are bundled one per file (`build/test.mjs:101`), so a child cannot import `@llmr/core/.../supervisor` from source, and `spawnSync` cannot race two contenders.
Correction: re-run the bundled test file itself (`process.argv[1]`) with an env flag that makes it a contender, using async `spawn` and a shared start instant, as the prototype's `race.mjs` does.

**W-6. Task 3.2's typecheck step fails until Task 3.3 lands.** (read, inferred)
Widening `AppsGatewayStatus` breaks `status.state === "not-ready" ? status.reason : status.error` at `ui/.../components/apps-gateway.tsx:292`, because the new states have no `error`. Task 3.2 runs `npm run typecheck` and commits before Task 3.3 touches the UI.
Correction: move the narrowing at `apps-gateway.tsx:292` (and `badgeVariant` at :27, see M-10) into Task 3.2, or merge 3.2's type change into 3.3.

## Missing

**M-1. Starts and stops are not recorded.** (read) The spec's Build order row 5 says "Start and stop are recorded from phase 4a" (spec:270), and "Who may change a gateway" asks for the time, actor, version and outcome of every start and stop (spec:251). No task writes that record. Add a table, or rows in the versions store, and write one row per start, stop, restart and adoption from the registry and the two RPC methods.

**M-2. A crash or stop between spawn and `recordAppsGatewayProcess` leaves an orphan the marker does not name.** (inferred) The next claim sees a dead owner and a marker with no `gatewayPid`, so it spawns a second gateway, and both answer on the port (fact 1). A `stop()` during that window finds no pid, releases the row and leaves the gateway running. Two fixes are needed. Before any spawn, look for a live process whose command line holds `gateway --config <stateDir>/gateway.yaml` (the path is unique per gateway) and adopt it or refuse. `stop()` must await an in-flight `start()` (one promise per supervisor). Add both to Task 2.4's tests.

**M-3. The port is checked once, in the form.** (inferred from fact 1) Another server that sets `SO_REUSEPORT` can take the port between creation and a later start or restart, and the gateway would share it silently. Before each spawn (not before an adoption), probe the port and end in `crashed` with "port in use" if it accepts a connection.

**M-4. Remove has no rule for a gateway another LLM Router owns, and its stop sits in the config write queue.** (read) `removeAppsGateway` runs inside `enqueueAppConfigWrite` (`config/config.ts:482-497`). If Task 3.1 stops the process there, every config write waits up to the stop limit (30 s). The spec says a non-owner "can neither start, stop nor publish" (spec:210), yet nothing stops it deleting the record of a gateway that is running elsewhere. Orchestrate removal outside the queue: claim or refuse, stop, then call `removeAppsGateway`, then clean up versions, secrets, key, row and `stateDir`. Refuse when the gateway is owned elsewhere.

**M-5. The forwarding key's id is stored nowhere.** (read) `AppsGatewayDocument.upstream` for `llmr` is `{ apiKeyRef, baseUrl, kind }` (plan:102). P-7's "deletes the key it created" has no id to delete by. The key value would also live twice, in `api_keys` and as a secret, and a rotation in the API keys page would leave the secret stale. Store `forwarderKeyId` on the owned record, and read the key's value from `api_keys` by that id at each start, instead of keeping a second copy.

**M-6. Quit order and length.** (read, inferred) `stopServicesForQuit` stops LLM Router's own gateway first (`electron/src/main/main-app.ts:188`). An apps gateway that forwards to LLM Router and is still draining then loses its in-flight requests, and `stopConfiguredServices` (`web/management-server.ts:672-678`) has the same order. Stop the owned gateways before `gatewayService.stop`, or alongside it. Say that quit and `prepareForUpdateInstall` (main-app.ts:165-171) can now wait up to 30 s. Whether the updater tolerates that was not checked.

**M-7. The registry start must be idempotent.** (read) The Electron `startConfiguredServices` also runs from `ensureConfiguredProxyModeActive` (main-app.ts:299), not only at boot. `startOwnedAppsGateways` must leave a running supervisor alone and only start records it has no supervisor for. Add a test that calls it twice.

**M-8. A process with no supervisor still has to answer.** (inferred) Over `--no-gateway` no supervisor starts (Task 3.1), yet the proof's step 4 runs the second server with `--no-gateway` (plan:289) and expects "run by the other process". `getAppsGatewayProcess` has to read the ownership row without claiming it and answer `owned-elsewhere` or `stopped`. Specify a read-only snapshot in the registry.

**M-9. Path safety of `stateDir`.** (read) Task 1.1 accepts a record when `stateDir === appsGatewayStateDir(id)`. A stored id of `../../x` passes that check after `path.join`, and P-7 then removes that directory recursively. Planted records are a threat this repo already tests for (`test/unit/config/apps-gateways-planted-config.test.mjs`). Accept an owned record only when its id matches the UUID form, and before any `rm`, check that the resolved `stateDir` sits under `<DATADIR>/apps-gateways/`.

**M-10. UI places the plan does not name.** (read)
- `badgeVariant` (`apps-gateway.tsx:27`) shows "danger" for `starting`.
- No task writes the remove confirmation that P-7 promises.
- `withSavedAppsGateways` (`shared/config-persistence.ts:90`, used at `App.tsx:1160`) replaces only `appsGateways`, so the key created or deleted by create or remove does not show in the API keys page until a reload. `saveApiKeysConfig` keeps unseen rows (`config.ts:901`), so nothing is lost, but the UI is stale. Return the config, or re-read the keys after these two actions.

**M-11. Log trimming has no caller and loses lines.** (run, read) Task 2.3 defines `trimAppsGatewayLog`, and Task 2.4 never says who calls it or when. A trial cut the file to its last half while a detached child appended to it. O_APPEND worked (no holes, later lines landed at the new end), but the first kept line was cut mid-line (1 malformed line), and lines written between the read and the rewrite are lost (inferred). Cut at a line boundary, and call the trim at spawn and on a timer while supervising. Note that a gateway left running with no supervisor grows the file without limit.

**M-12. `baseUrl` is frozen into an immutable version.** (inferred) If LLM Router's `gateway.host` or `gateway.port` changes, the gateway forwards to a dead address, and P-3 leaves remove-and-recreate as the only fix. Render `base_url` from the current config at each start (`publicGatewayEndpoint`, `gateway/existing-gateway-probe.ts:91-94`) and keep only `kind: "llmr"` in the document.

**M-13. How the owned record's `url` is formed.** (read) It has to be `http://127.0.0.1:<port>` (or the listen host) so that it passes `normalizeClaudeAppsGatewayUrl` (`session-store.ts:39-51`), and it has to stay unique against remote records (`addAppsGateway` rule, config.ts:471). Task 4.1 does not say how it builds the `url`, or that a remote record on the same origin is a problem line. Also, `localhost` and `127.0.0.1` count as different origins.

**M-14. Test hygiene for detached children.** (inferred) A detached fake gateway survives a failed test and a killed runner, because it leads its own group and writes to a file. Each such test needs `t.after(() => process.kill(-pid, "SIGKILL"))`. Task 4.1's tests spawn the fake binary for `--version` and `--check` and need `{ skip: process.platform === "win32" }` too.

## Unclear

**U-1. The apps-gateway cleanup rule does not reach these tests.** (read) `tests/architecture/apps-gateway-test-cleanup.test.mjs:7` fires only on `addAppsGateway(` together with `.listen(0`. Owned gateways are made by `createOwnedAppsGateway`, and the fake reads its port from the config. The real hazard is picking that port, because a free port found by `listen(0)`, close and reuse can be handed out again on Linux. State how the test picks the port, or let the fake listen on 0 and write its port to a file that the test reads.

**U-2. How `--check config` is gated and what it is given.** (read) The spec's fact row says `--help` on 2.1.332 listed only `--config` (spec:45), and the plan saw the flag on 2.1.334. Gating on `claude gateway --help` containing `--check` avoids the changelog lookup in Task 4.1. The check exits 1 on an undefined `${VAR}` (plan:29), so it needs the draft's secrets and a placeholder signing secret in its environment. Say so, and redact the check output with those values before the answer leaves.

**U-3. Tail redaction catches exact values only.** (read) A Postgres password logged inside a different URL, or a fragment of a secret, is not replaced. The spec asks that secret-shaped values be removed (spec:214). Also redact each secret's URL password component.

**U-4. Task 2.2's "not the owner" tests.** (inferred) Inside one test process every call has the same `process.pid`, so `claimAppsGateway` and friends need an injectable owner identity to test a second owner.

**U-5. Linux command line.** (inferred) `/proc/<pid>/cmdline` separates arguments with NUL bytes, so join them with spaces before matching `gateway --config <file>`. A config path that contains spaces still matches after the join.

## Minor

- The spec has `activeVersion?: number` (spec:130). The plan makes it required (plan:89). That is harmless with one version, but say it on purpose. (read)
- Task 4.3's test file is `packages/core/test/unit/agents/local-agent-provider-claude-apps-gateway.test.mjs`. (read)
- The registry's `startAppsGateway(gatewayId)` and the RPC `startAppsGateway({ gatewayId })` share a name with different shapes. Rename one. (read)
- `web-rpc-contract.test.mjs` pins two links: bridge to `rpcHandlers`, and preload `invoke` to an Electron `handle`. The plan's "pins the last two pairs" is loose. (read)
- A new key is accepted within 1 s with no restart of LLM Router's gateway (`gateway/auth/api-key-authorizer.ts:13,234-247`), so writing the key "as the Claude App flow does" is enough, and removal takes effect within 1 s. Worth one line in Task 4.1. (read)

## Line references checked and correct

`config.ts:459-480, 482-497, 596-617` · `config-repository.ts:106-123, 125-149, 306-404, 870-883` · `contracts/app.ts:1881, 1907` · `electron/src/main/ipc.ts:277-279` · `web/management-server.ts:431, 638-670, 672-678` · `main-app.ts:185-203, 229` · `apps-gateway.tsx:226-242, 281-327` · `shared/apps-gateway.ts:72-76` · `local-providers/claude-apps-gateway.ts:34-74` · `scripts/claude-apps-gateway-dev.mjs:16` (`renderGatewayConfig`).

## Picks

- **P-1 stands**, on condition that W-2 is fixed. The row in `runtime_state` is right, and the measured win depended on a synchronous check.
- **P-2 stands**, with M-11. A file survives the supervisor and a pipe does not.
- **P-3 stands.** D-2 rules out a plain edit-and-apply. M-12 removes the one value that would go stale under it.
- **P-4 stands.**
- **P-5 stands.** Nothing outside needs the signing secret.
- **P-6 stands, pending Task 4.4 step 1.**
- **P-7 stands**, with M-4, M-5 and M-9: remove is refused for a gateway owned elsewhere, the key is found by its stored id, and only a validated `stateDir` is deleted.
- **P-8 stands**, gated on `--help` (U-2) rather than a version number.

## Not checked

- The Linux `/proc` read and anything else on Linux or Windows.
- The real `claude` binary, Docker, Postgres and Dex. Nothing here was run against a gateway.
- Whether Electron's update installer tolerates a 30 s `prepareForUpdateInstall`.
- Whether `claude gateway` logs secret values at all (U-3 is precautionary).
- The test suites, including `web-rpc-contract.test.mjs`. Only the throwaway scripts ran.
- UI files beyond the lines named above. `layout.tsx`, `App.tsx` beyond 1160, and the `admin` and `people` components were not searched for status narrowing. `git grep` found no other narrowing of `AppsGatewayStatus` outside `apps-gateway.tsx` and `shared/apps-gateway.ts`.
- `docs/superpowers/plans/2026-12-01-remaining-work-register.md` rows. Taken from the code map, not opened.
