# Claude Apps Gateway Management, Phase 4a Implementation Plan

> **Status, 2026-12-03 UTC: accepted. complete. PR 1 is built and merged as PR 261 (`9f400e98`), PR 2 as PR 266 (`1a3135b2`), PR 3 as PR 267 (`33e6a625`) and PR 4 as PR 268 (`8b8cfa43`), none released.** The owner gave the word to start phase 4a, the prototype the spec asks for ran the same day, and he accepted all nine picks as recommended ("Yes, I accept your recommendations"). Two reviews on another model are applied. Each PR starts on his word.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** LLM Router runs a Claude apps gateway itself. A person fills one form, LLM Router starts `claude gateway`, keeps it running, brings it back when it dies, and shows what the process is doing. A second LLM Router on the same home can see that gateway and cannot start, stop or replace it.

**Architecture:** Four PRs. PR 1 gives the record its `owned` branch and stores the gateway's config as version 1 of a typed document. PR 2 is the supervisor, a new module in core with no interface. PR 3 starts and stops it with LLM Router and adds the Process section. PR 4 is the first-run form, with LLM Router wired as the upstream in the same action.

**Tech Stack:** TypeScript, Electron 45, React, better-sqlite3, `node:test` with `node:assert/strict`.

**Spec:** [`../specs/2026-11-24-claude-apps-gateway-management.md`](../../specs/2026-11-24-claude-apps-gateway-management.md). Gaps G-8 and G-17 and the "Build order" row for phase 4a come from it. Read "Owner's decisions" (D-1 to D-6), "The data shape", "One supervisor, in two places", "Identity from a gateway that forwards to LLMR", decision O-7 and "Constraints carried into every plan" before you start. A line here that contradicts one of the owner's decisions is wrong.

**Audit, 2026-12-03 UTC.** A reviewer on another model checked the draft against the code and ran throwaway scripts outside the repo. It found 6 wrong, 14 missing, 5 unclear and 5 minor points, and all are applied here. The three that changed the design were run again by the author and held: the transaction helper is synchronous, `ps` prints a start time in the reader's own time zone and language, and the command lookup finds nothing off Windows. It tried to overturn the eight picks and none fell. It added the ninth. Not run by the audit: Linux, Windows, the real gateway, any test suite. Its report is [`plan-audit.md`](../../research/2026-12-03-apps-gateway-phase-4a/plan-audit.md).

**Second review, 2026-12-03 UTC.** After the first audit's findings were patched in, a fresh reviewer on another model read the plan as it then stood. It found 7 wrong, 6 missing, 5 unclear and 5 minor points. Four of the wrong ones were faults the patching itself had made. All are applied, three of them in a smaller form, listed under "Audit" at the end. Its report is [`plan-review-2.md`](../../research/2026-12-03-apps-gateway-phase-4a/plan-review-2.md).

**Evidence status.** The prototype ran on 2026-12-03 UTC on macOS against `claude gateway` 2.1.334, with Postgres and Dex in containers and a scratch home. What it ran and showed is in [`../research/2026-12-03-apps-gateway-phase-4a/README.md`](../../research/2026-12-03-apps-gateway-phase-4a/README.md). Its scripts and logs are in `.superpowers/sdd/2026-12-03-apps-gateway-phase-4a/prototype/` (git-ignored). The code this plan names was located in `main` at `337d9f9a` by a read on another model, in `code-map.md` beside the prototype. Nothing was run on Linux. No production code was written.

## Facts this plan rests on

| Fact | How it is known |
|---|---|
| A second `claude gateway` on a port the first one holds does not fail. Both listen and both answer `/readyz` with 200. | Prototype run: `lsof` listed both pids, 10 of 10 `/readyz` calls answered 200. So the port stops no double start, and the ownership record is the only guard. |
| An ownership marker kept as a plain file lets two supervisors win. | Prototype race, four contenders for a marker left by a dead owner, 40 rounds: two or more won in 28. |
| One SQLite row taken inside `BEGIN IMMEDIATE` lets exactly one win. | The same race: one winner in 40 of 40 rounds. |
| A gateway outlives its supervisor, whether its output goes to a pipe or a file. | Prototype run: the supervisor was killed with `SIGKILL`, the gateway kept answering, reparented to pid 1. |
| On a pipe, what the gateway writes after its supervisor died is lost. On a file opened for append it is kept. | Prototype run: the log stayed at 4,826 bytes on the pipe and grew to 6,395 on the file. |
| A process is told apart by pid, start time and command line. | Prototype run: a new supervisor adopted the orphan in 28 ms and started no second gateway. A marker naming an unrelated live process (`sleep`) was rejected, and that process got no signal. |
| `claude gateway` is one process with no children, and a child spawned `detached` leads its own process group. | Prototype run: `pgrep -P` empty, `pgid` equal to `pid`. |
| Ready in 215 to 451 ms from spawn. A `SIGTERM` with nothing in flight ends it in 57 ms with exit code 0. | Prototype run, six starts and four stops. |
| `claude gateway --config <file> --check config` checks a file without starting, in about 160 ms. Exit 0 and "no errors found" for a good file, exit 1 for an unknown key or an undefined `${VAR}`. It does not check the database, the identity provider, the upstreams or the listen address, and says so. | Run on 2.1.334. The flag is in `--help` and in Anthropic's changelog. Which release added it was not looked up. |
| `${VAR}` in the config file is replaced from the gateway's environment. | The same run: `jwt_secret: ${P4A_JWT}` and `client_secret: ${P4A_OIDC}`, written without quotes. |
| A loopback issuer is refused unless `CLAUDE_GATEWAY_ALLOW_LOOPBACK=1` is set. | Anthropic's config reference, the `issuer` row. |
| `ps` is not in `node:24-bookworm-slim`. | Run. On Linux the identity is read from `/proc/<pid>/stat` and `/proc/<pid>/cmdline`. |
| A stored entry with `mode: "owned"` is read today as a remote gateway. | `parseAppsGateways`, `config/config.ts:596-617`, sets `mode: "remote"` and never reads `item.mode`. |
| No code creates a trusted-forwarder key, and nothing compares a gateway's upstream with this LLM Router. | The code map, sections 8 and 10. |
| `runtime_state` in `config.sqlite` has read, replace and delete, and no method that reads and writes in one transaction. | `config/config-repository.ts:106-123`. |
| `runTransaction` is synchronous. A callback that awaits runs its write after the commit. | `config-repository.ts:870-883`, and the audit's run: begin, commit, read, write. The prototype won its race only because its liveness read was synchronous. |
| On macOS, `ps -o lstart=` prints the start time in the reader's time zone and language. | Run twice: `TZ=UTC` gave `Thu Dec  3 02:54:37 2026`, `TZ=America/Los_Angeles` gave `Wed Dec  2 18:54:37 2026`, and a French locale gave `mer.  2 déc.`. Two LLM Routers with different settings would each read the other as dead. |
| `resolveCommandFile` returns the bare name on Linux and macOS, and `commandSearchPath` splits `PATH` on `;` on every platform. Neither finds a command off Windows. | `platform/command-path.ts:65-82`, read twice. |
| Every bundled test file gets a temp home of its own when it loads, and `CONFIGDIR` and `DATADIR` are fixed at that moment. | `build/test-home.mjs:15-17`, `build/test-home-env.mjs:5-12`, `config/constants.ts:9, 13`. A test file started again as a child opens another `config.sqlite` unless it sets the home first. |
| A new API key is accepted within a second, with no restart of LLM Router's own gateway. | The audit's read of `gateway/auth/api-key-authorizer.ts:13, 234-247`. |
| A loopback upstream is refused without `CLAUDE_GATEWAY_ALLOW_LOOPBACK=1`. | Run on 2.1.335 with `--check config` on the file Task 1.2 renders: `base_url: "http://127.0.0.1:3456"` gave "base_url targets a metadata endpoint", and "no errors found" with the variable set. Requests were not sent. |
| The gateway fills `${NAME}` anywhere inside a quoted scalar, in the middle of a string and inside a list item too. | The same run: a client id of `"pre-${NOPE}-post"` and an admin group of `"${NOPE}"` each ended with "undefined env var in config: NOPE". So the render refuses `${` in every free string. |
| Several processes that open a brand-new `config.sqlite` at one instant can fail with `SQLITE_BUSY` at the switch to WAL mode. Setting `busy_timeout` first does not stop it. | Run, six processes, 15 rounds per order: 43 and 7 of 90 opens failed with today's order, 36 and 39 of 90 with the timeout first. A database that already exists showed no such failure in the PR 1 review's race. |
| A file another process holds open for append can be cut back, and that process's next line lands at the new end. A cut at a byte count leaves one broken line. | The audit's run. |

Not measured, and each is a step of a task below: whether requests reach a loopback upstream once the config check passes (Task 4.4), the identity read on Linux (Task 2.1), a stop with a stream in flight under this supervisor (the spec measured the gateway alone), and whether the desktop app's update install tolerates a quit that waits up to 30 s (Task 4.4).

## Picks, accepted by the owner

The spec left these open or said something the prototype argues against. The owner accepted every recommended option on 2026-12-03 UTC, and the tasks are written for them. The spec's text is corrected to match in the same commit.

| # | Pick | Accepted | Why |
|---|---|---|---|
| P-1 | Where the ownership record lives. The spec says a marker in `stateDir`. | A row in `runtime_state` of `config.sqlite`, key `apps-gateway:<id>`, read and taken in one `BEGIN IMMEDIATE` transaction, with a synchronous liveness read inside it. | The file lost the race in 28 of 40 rounds and the row in none. Two LLM Routers on one home already share `config.sqlite`. |
| P-2 | Where the gateway's output goes. The spec says captured stderr with a size cap. | A file, `gateway.log` in `stateDir`, opened for append, cut back when it passes 1 MiB. | Output on a pipe is lost once the supervisor dies, and phase 4b reads sign-ins and requests from it. |
| P-3 | How much config phase 4a manages. | The form creates version 1 and nothing edits it. A change waits for phase 5. Until then, a wrong value means removing the gateway and creating it again. | An edit that writes the file and restarts is the plain edit-and-apply that D-2 rules out. |
| P-4 | The upstream choices in the form. | Two: this LLM Router, or an Anthropic API key. Bedrock, Vertex and the rest wait for phase 5's editors. | The first is the one-action wiring the spec asks for. The second is the smallest one that needs no LLM Router. |
| P-5 | The signing secret. G-17 lists it among what someone must supply. | LLM Router generates it, 32 random bytes, and the form does not ask. | Nothing else has to know it, and a person choosing one is a weaker secret. |
| P-6 | `CLAUDE_GATEWAY_ALLOW_LOOPBACK`. | Set only when the document's issuer or upstream is a loopback address. The Process section says when it is set. | It turns off a guard of the gateway. Wiring LLM Router on the same machine may need it (Task 4.4 measures that). |
| P-7 | What removing an owned gateway does. | It stops the process, then deletes the version, the secrets, the key it created for forwarding, the ownership row and `stateDir`. The interface says so before it acts. A gateway that another LLM Router runs cannot be removed. | Nothing of the gateway is left to go stale. `stateDir` is inside LLM Router's own data folder and holds only what LLM Router put there. |
| P-8 | A check before the first start. | Run `--check config` on the rendered file in the form's last step, when `claude gateway --help` lists the flag, and show its output. | It answers in 160 ms and touches nothing. Without it a bad value shows only as a gateway that never becomes ready. |
| P-9 | What "a setting of the gateway" means in decision O-7. | Unset, the gateway follows the LLM Router that is quitting: the desktop app stops it and a server leaves it running. The Process section can set it to always stop or always leave running. | A value fixed by the surface that created the gateway goes against O-7 as soon as the other surface adopts it. The reading of O-7 was the author's and the auditor's. He accepted it with the rest. |

## Global Constraints

- The supervisor is a new module under `packages/core/src/agents/claude-apps-gateway/supervisor/`. Nothing goes into `gateway/service.ts` or `GatewayService`.
- No test imports the gateway binary or needs Docker. Tests run a fake gateway: a Node script the test writes to a temp folder, which reads its port from the config file it is given and answers `/healthz`, `/readyz` and the discovery document on `127.0.0.1`. The supervisor is given that script as its binary, through the record's `binaryPath`. The same script answers `--version`, `gateway --help` and `gateway --config <file> --check config` for the tests of Task 4.1. No test finds a `claude` on the developer's own `PATH`: a test that exercises the search passes its own `env`. A test file that lists a gateway and opens a server on port 0 also calls `removeAppsGateway` in `t.after`.
- Every timing the supervisor waits on (backoff base, poll interval, readiness limit, stop limit) is an option with the real value as its default, so a test passes milliseconds. No test sleeps for a real backoff.
- An owned gateway is offered on Linux and macOS. On Windows the form offers a remote gateway only and says why, a stored owned record reads as "not offered on Windows", and every supervisor test is skipped there with `{ skip: process.platform === "win32" }`.
- A live check proves first that it cannot touch the real home: `env -i`, a scratch `HOME` and `CLAUDE_CONFIG_DIR`, and the real files compared before and after.
- The gateway's environment is built from an allow list, never from `process.env` minus some names. `withoutLlmrSecretEnv()` is not used for it.
- No secret is written into a version, a config file, a command line or an RPC answer. The file holds `${VAR}` names and the values travel in the gateway's environment.
- No signal is sent to a pid whose start time and command line were not read and matched in the same step.
- Every new RPC method lands in all of: `contracts/app.ts`, `contracts/ipc-channels.ts`, `electron/src/main/ipc.ts`, `preload.ts`, `ui/src/types/electron.d.ts`, `ui/src/web-client-bridge.ts` and `rpcHandlers` in `web/management-server.ts`. `tests/architecture/web-rpc-contract.test.mjs` pins two links: each `rpc("x"` of the bridge has an `rpcHandlers` key, and each `invoke` of the preload has a `handle` in the Electron main code.
- UI tests are `renderToStaticMarkup` only. Click behaviour goes into functions under `packages/ui/src/pages/home/shared/` and is tested there. English only.
- There are no users to migrate. Build only what a task says. A fault found on the way becomes a register row, not a fix.
- Each PR: branch from `main`, the single-file test recipe of `AGENTS.md` per task, `npm run typecheck`, `npm run lint`, `npm run test:architecture` and the package suites before the PR opens. Each task starts with the failing test.

## Review Focus

1. A double start. Two LLM Routers on one home, both told to start the same gateway at once: one gateway process exists afterwards. Test in Task 2.5, with two real processes.
2. A kill of the wrong process. The ownership row names a pid that now belongs to something else: no signal is sent and a new gateway is started. Test in Task 2.2.
3. A crash loop. A gateway that exits at once is restarted with a growing wait and never faster than the backoff allows, and a stop during the wait cancels the restart. Test in Task 2.4.
4. The real home. The gateway's `HOME` and `CLAUDE_CONFIG_DIR` are inside `stateDir`, and a record whose `stateDir` is outside LLM Router's data folder is refused. Tests in Tasks 1.1 and 2.3.
5. A half-made gateway. The form fails at each step in turn (secret write, key write, version write, record write): nothing of the gateway is left behind. Test in Task 4.1.
6. Secrets on the way out. The log tail an RPC returns has the values of the gateway's secrets replaced. Test in Task 3.2.

---

## PR 1: the owned record and version 1

Branch `feat/apps-gateway-owned-record`. **Built and merged as PR 261 on 2026-12-03 UTC.** What the build settled beyond the task text, for the PRs that follow:

- An owned entry loads only with a lower-case UUID id, and a malformed `binaryPath`, `forwarderKeyId` or `onQuit` skips the entry. A skipped owned entry is reported once per load with its id and the check it failed.
- `assertAppsGatewayStateDir` also requires the folder's own name to be a gateway id.
- `addAppsGateway` refuses an address that any stored entry holds, a skipped one included.
- The render refuses a port that is not a whole number from 1 to 65535 and any free string that holds `${`. The names in the file are `APPS_GATEWAY_JWT_SECRET`, `APPS_GATEWAY_OIDC_CLIENT_SECRET`, `APPS_GATEWAY_POSTGRES_URL`, `APPS_GATEWAY_UPSTREAM_API_KEY` and `APPS_GATEWAY_FORWARDER_KEY`.
- `writeAppsGatewayVersion` refuses a document whose secret references are not `appsGatewaySecretRef(gatewayId, name)` of its own gateway, stores the typed fields only, and `readActiveAppsGatewayVersion` throws for a row that cannot be read or no longer matches its hash. A gateway id cannot hold a colon.
- `readAppsGatewayEvents(gatewayId, limit)` needs a whole number from 1, and skips a row it cannot read with a warning.
- `isLoopbackHostname` takes a `127.` name only when it is an IPv4 address.
- Left open as register rows: F-GATEWAY-105, 106 and 107, and F-TEST-124.

### Task 1.1: the record gains its `owned` branch

**Files:** Modify `packages/core/src/contracts/app.ts` (`ManagedAppsGateway`, near line 1907), `packages/core/src/config/config.ts` (`parseAppsGateways`, 596-617). Tests `packages/core/test/unit/config/apps-gateways-config.test.mjs`, `apps-gateways-unreadable-config.test.mjs`.

**Interfaces:**
- Produces: `ManagedAppsGateway = { adminKey?; id; name; url } & ({ mode: "remote" } | { mode: "owned"; activeVersion: number; binaryPath?: string; forwarderKeyId?: string; onQuit?: "stop" | "leave"; stateDir: string })`. `activeVersion` is required here, where the spec has it optional, because an owned record is written only with its version 1. `forwarderKeyId` is the id of the API key the form created. `onQuit` unset follows the LLM Router that quits (P-9).
- Produces: `appsGatewayStateDir(id: string): string`, which is `<DATADIR>/apps-gateways/<id>`, and `assertAppsGatewayStateDir(stateDir)`, which throws unless the resolved path sits directly under `<DATADIR>/apps-gateways/`. Every delete of a `stateDir` calls it first.

- [x] Failing tests: a stored entry with `mode: "owned"` and its fields loads as owned. One whose id is not a UUID is skipped, and so is one with the id `../../x` and the matching joined path. One whose `stateDir` is not `appsGatewayStateDir(id)` is skipped. One with `mode: "owned"` and no `stateDir` is skipped and not read as remote. An entry with an unknown `mode` is skipped. An entry with no `mode` stays a remote gateway, as two kept tests plant one (`apps-gateways-config.test.mjs:82`, `apps-gateways-admin-key.test.mjs:61`). A skipped entry is still written back as it was.
- [x] Guard, which passes today and must keep passing: a remote entry loads as it does now.
- [x] Implement. `parseAppsGateways` reads `item.mode`. Every site that builds or narrows a `ManagedAppsGateway` compiles against the union.
- [x] Run both files and `npm run typecheck`. Commit.

### Task 1.2: the document, its rendering and its environment

**Files:** Create `packages/core/src/agents/claude-apps-gateway/supervisor/document.ts`. Test `packages/core/test/unit/agents/claude-apps-gateway-document.test.mjs`.

**Interfaces:**
- Produces: `AppsGatewayDocument = { adminGroups: string[]; listen: { host: string; port: number }; oidc: { clientId: string; clientSecretRef: string; issuer: string }; session: { jwtSecretRef: string }; store: { postgresUrlRef: string }; upstream: { apiKeyRef: string; kind: "anthropic" } | { kind: "llmr" } }`. Phase 5 widens this type. It does not replace it. An `llmr` upstream holds neither an address nor a key: both are read at each start, the address from the current config (`publicGatewayEndpoint`, `gateway/existing-gateway-probe.ts:91-94`) and the key's value from `api_keys` by the record's `forwarderKeyId`. So a change of LLM Router's port, or a rotated key, takes effect at the gateway's next start.
- Produces: `renderAppsGatewayConfig(document, options: { llmrBaseUrl?: string }): { envNames: Record<string, string>; yaml: string }`, a pure function. `envNames` maps each `${VAR}` name in the file to the secret reference it stands for, and the forwarding key's name to `"forwarder-key"`. A version's `sha256` is taken over the file rendered with the fixed address `http://llmr.invalid` for an `llmr` upstream, through `appsGatewayVersionSha256(document)`, so the hash does not move when LLM Router's port does.
- Produces: `appsGatewayDocumentNeedsLoopback(document, options): boolean`.

- [x] Failing tests: the rendered file holds no secret value and one `${VAR}`, written without quotes, per reference. An `llmr` upstream renders `provider: anthropic`, the `base_url` it was given and `forward_user_identity: true`, and rendering it with no address throws. `appsGatewayVersionSha256` of an `llmr` document does not throw and is the same for two addresses. The same document renders the same bytes twice. `public_url` is `http://<host>:<port>`. A host other than a loopback address is refused in this phase. A loopback issuer or upstream makes `appsGatewayDocumentNeedsLoopback` true.
- [x] Implement, with `renderGatewayConfig` in `scripts/claude-apps-gateway-dev.mjs` as the model for the keys. Do not import the script.
- [x] Run the file. Commit.

### Task 1.3: versions and a gateway's secrets

**Files:** Modify `packages/core/src/config/config-repository.ts` (schema near 306-404, new methods beside the secrets methods at 125-149). Create `packages/core/src/agents/claude-apps-gateway/supervisor/versions.ts`. Test `packages/core/test/unit/agents/claude-apps-gateway-versions.test.mjs`.

**Interfaces:**
- Produces: table `apps_gateway_versions (gateway_id TEXT, number INTEGER, document_json TEXT, sha256 TEXT, author TEXT, note TEXT, created_at TEXT, state TEXT, PRIMARY KEY (gateway_id, number))`. Phase 4a writes one row per gateway, `number` 1 and `state` `"active"`. The other states are phase 5's.
- Produces: `writeAppsGatewayVersion(gatewayId, document): Promise<{ number: number; sha256: string }>`, which in this phase writes number 1 and refuses a second, and `deleteAppsGatewayData(gatewayId)`, which removes the versions, the secrets and the events of one gateway except its `remove` event.
- Produces, in `contracts/app.ts`, because the interface may import only from there: `AppsGatewayEvent = { action: "create" | "start" | "stop" | "restart" | "adopt" | "remove"; actor: AppsGatewayActor; at: string; outcome: string; version?: number }` and `AppsGatewayActor = { email?: string; kind: "person"; sub?: string } | { kind: "operator" } | { kind: "supervisor" }`.
- Produces: `readActiveAppsGatewayVersion(gatewayId): Promise<{ document: AppsGatewayDocument; number: number; sha256: string } | undefined>`.
- Produces: secret references named `apps-gateway-secret:<gatewayId>:<name>`, and `deleteAppsGatewaySecrets(gatewayId)`, which deletes only references with that gateway's prefix.
- Produces: table `apps_gateway_events (id INTEGER PRIMARY KEY, gateway_id TEXT, at TEXT, actor_json TEXT, action TEXT, version INTEGER, outcome TEXT)`, with `recordAppsGatewayEvent(gatewayId, event)` and `readAppsGatewayEvents(gatewayId, limit)`. The spec's build order has starts and stops recorded from this phase. The actor is a person when the handler that received the act holds a gateway session for that address (Task 3.2b says how), the operator for an act from the interface with no session, and the supervisor for a restart or an adoption nobody asked for.

- [x] Failing tests: a version written and read back equals the document, and its `sha256` is that of the rendered file. A second write of number 1 for the same gateway fails. `deleteAppsGatewaySecrets` leaves another gateway's secrets and an admin key's secret alone. Events read back newest first and only for their gateway. `deleteAppsGatewayData(gatewayId)` removes the versions, the secrets and the events of one gateway and nothing of another.
- [x] Implement.
- [x] Run the file, then `npm run test:core`. Commit.

## PR 2: the supervisor

Branch `feat/apps-gateway-supervisor`. Core only, no RPC and no interface.

**Built and merged as PR 266 on 2026-12-03 UTC.** What the build settled beyond the task text, for the PRs that follow:

- `snapshot()` returns a Promise. A refused supervisor reads the ownership row again on each snapshot, and that read is async.
- Test ports come from the existing `reserveLoopbackPort()`, not from a helper that listens on port 0.
- A refusal before the spawn (no binary, the port in use, the forwarding key gone, no active version, more than one gateway on the config file) ends `crashed` and is not tried again, because each needs a person. A failure after the spawn is tried again with the backoff, and so is an unexpected error inside a restart.
- A start that spawned a gateway and then failed ends that process, so the next start cannot adopt a gateway that never became ready.
- Starts and stops run in call order. Two `start()` calls with no stop between them share one promise.
- The stop polls every 100 ms, not every 20 ms: each read forks `ps` on macOS.
- `ps` runs with `LANG=C`, `LC_CTYPE=UTF-8`, `TZ=UTC` and no `LC_ALL`, so a data folder with a non-ASCII character in its path still matches.
- A process read that fails for any reason other than the pid being gone throws, on Linux and on macOS, so a live owner is never read as dead. A list on Linux skips a process it may not read.
- A `crashed` state carries no reason. The reason is the outcome of the last start or restart event. `lastExit` is the exit of the process that just went away, and a running or stopped state carries none.
- On Windows the state is `unsupported` from the start.
- A `stop({ leaveRunning: true })` by a supervisor that holds no gateway records nothing.
- The fake gateway for tests is `packages/core/test/support/fake-apps-gateway.mjs` (`writeFakeAppsGateway(dir, name)`), with a mode set by a marker file beside the config file.
- Left open as a register row: F-GATEWAY-108.

### Task 2.1: what a process is

**Files:** Create `supervisor/process-identity.ts`. Test `packages/core/test/unit/agents/claude-apps-gateway-process-identity.test.mjs`.

**Interfaces:**
- Produces: `readProcessIdentity(pid: number): { command: string; pid: number; start: string } | undefined`. It is synchronous, because the ownership claim calls it inside a transaction. On Linux it reads `/proc/<pid>/stat` (field 22) and `/proc/<pid>/cmdline` with `readFileSync`, and joins the arguments, which `/proc` separates with NUL bytes, with spaces. On macOS it runs `execFileSync("/bin/ps", ["-p", pid, "-o", "lstart=,command="])` with the environment `{ LC_ALL: "C", PATH: "/bin:/usr/bin", TZ: "UTC" }`. On Windows it answers `undefined`.
- Produces: `isSameProcess(pid, start)` and `isGatewayProcess(pid, start, configFile)`, the second also requiring `gateway --config <configFile>` in the command line.
- Produces: `findGatewayProcesses(configFile): Array<{ pid: number; start: string }>`, every live process whose command line holds `gateway --config <configFile>`. The path is unique per gateway. On Linux it walks `/proc`, on macOS it runs `ps -axo pid=,lstart=,command=` with the same environment.

- [x] Failing tests: this process's own identity is read and its `start` is the same on a second read, and the same again with `process.env.TZ` set to another zone and `LANG` to another language. `findGatewayProcesses` finds a child started with that command line and not one started with another file. A child that has exited answers `undefined`. A live child with another start string is not the same process. A live `sleep` is not a gateway process. A parser test for a `/proc/<pid>/stat` line whose command name holds spaces and a closing bracket.
- [x] Implement. The Linux parser is tested by its text on every platform. The Linux read itself runs in CI on the Linux jobs.
- [x] Run the file. Commit.

### Task 2.2: who owns a gateway

**Files:** Modify `packages/core/src/config/config-repository.ts` (a method beside `readRuntimeState`, 106). Create `supervisor/ownership.ts`. Test `packages/core/test/unit/agents/claude-apps-gateway-ownership.test.mjs`.

**Interfaces:**
- Produces: `ConfigRepository.updateRuntimeState(key, update: (current: unknown) => unknown): Promise<unknown>`, which reads, calls `update` and writes inside `runTransaction`. `update` is synchronous and returns no Promise: `runTransaction` commits as soon as its callback returns. Answering `undefined` deletes the row.
- Produces: `claimAppsGateway(gatewayId, self?)`: `Promise<{ owned: true; previous?: Marker } | { by: Marker; owned: false }>`, `recordAppsGatewayProcess(gatewayId, pid, start, self?)`, `releaseAppsGateway(gatewayId, self?)` and `readAppsGatewayOwner(gatewayId)`, which claims nothing, with `Marker = { gatewayPid?: number; gatewayStart?: string; ownerPid: number; ownerStart: string }`. `self` is the caller's own pid and start, read from this process by default. A test passes another one to act as a second owner.

- [x] Failing tests: a first claim owns. A claim while another owner lives is refused and names the owner. A claim by the owner itself (the same pid and start) owns again and keeps the gateway's pid and start, because every restart begins with a claim. A claim over a marker whose owner pid is dead, or alive with another start time, owns and hands back the previous marker. `recordAppsGatewayProcess` and `releaseAppsGateway` by a process that is not the owner throw and change nothing.
- [x] Implement. The liveness read happens inside the transaction's callback, so the check and the take are one step.
- [x] Run the file. Commit.

### Task 2.3: the gateway's environment and its start

**Files:** Create `supervisor/gateway-process.ts`. Test `packages/core/test/unit/agents/claude-apps-gateway-process.test.mjs`.

**Interfaces:**
- Produces: `appsGatewayEnv(gateway, secrets: Record<string, string>, base: NodeJS.ProcessEnv, options: { drainMs?: number; loopback: boolean }): NodeJS.ProcessEnv`. It holds `PATH`, `HOME` (`<stateDir>/home`), `CLAUDE_CONFIG_DIR` (`<stateDir>/claude`), `CLAUDE_GATEWAY_LOG_FORMAT=json`, the proxy variables (`HTTPS_PROXY`, `HTTP_PROXY`, `NO_PROXY`) when `base` has them, `CLAUDE_GATEWAY_DRAIN_TIMEOUT_MS` when `drainMs` is given (phase 4a never gives it, so the gateway's own 25 s holds and the stop limit is 30 s), `CLAUDE_GATEWAY_ALLOW_LOOPBACK=1` when `loopback`, and the secrets. Nothing else.
- Produces: `findAppsGatewayBinary(gateway, env?): string | undefined`. It is `binaryPath` when that is an executable file. Otherwise it is the first executable file named `claude` in the folders of `env.PATH` split on `path.delimiter`, then in `~/.local/bin`, because a desktop app started from the Finder has a short `PATH`. It answers an absolute path or `undefined`. Neither `resolveCommandFile` nor `commandSearchPath` is used: both follow the Windows rule on every platform.
- Produces: `spawnAppsGateway(binary, gateway, env, configFile): ChildProcess`, `detached`, stdin ignored, stdout and stderr on `<stateDir>/gateway.log` opened for append with mode 0600.
- Produces: `trimAppsGatewayLog(stateDir, capBytes = 1_048_576)`, which cuts at a line start, and `readAppsGatewayLogTail(stateDir, lines, secretValues): string[]`. The supervisor calls the trim before each spawn and every 60 s while it holds the gateway. A gateway left running with no supervisor grows its log until the next one trims it, and the guide says so.

- [x] Failing tests: with `HOME`, `CLAUDE_CONFIG_DIR`, `ANTHROPIC_API_KEY`, `LLMR_WEB_AUTH_TOKEN` and an unknown name in `base`, none of the five reaches the result and `HOME` is inside `stateDir`. A `claude` in a folder of `PATH` and nowhere else is found. With a `PATH` that lacks it, one in a temp home's `.local/bin` is found, and with none anywhere the answer is `undefined`. The fake gateway started through `spawnAppsGateway` leads its own process group, and its output is in `gateway.log`. A log over the cap is cut to about its last half, its first line is whole, and the gateway's next line lands after it. The tail replaces with `[hidden]` each secret value and the password of each secret that is a URL.
- [x] Every test that starts a detached process kills its group in `t.after` (`process.kill(-pid, "SIGKILL")`, ignoring a process already gone), because such a child outlives a failed test.
- [x] Implement. `stateDir`, `home` and `claude` are made with mode 0700.
- [x] Run the file. Commit.

### Task 2.4: the loop

Two builder sessions and two commits. **2.4a:** start, adoption, stop, the one-promise rule and the port probe. **2.4b:** a gateway that goes away, the backoff, the generation counter, the adopted-process poll, the last good file and a supervisor that was refused.

**Files:** Create `supervisor/supervisor.ts`. Test `packages/core/test/unit/agents/claude-apps-gateway-supervisor.test.mjs`.

**Interfaces:**
- Produces: `createAppsGatewaySupervisor(gateway, options?: { timings?: Partial<Timings> }): AppsGatewaySupervisor`, with `start(actor?: AppsGatewayActor): Promise<void>`, `stop(options?: { actor?: AppsGatewayActor; leaveRunning?: boolean }): Promise<void>` and `snapshot(): AppsGatewayProcess`. An act with no actor is the supervisor's own.
- Produces, in `contracts/app.ts`: `AppsGatewayProcess = { state: "unsupported" } | { ownerPid: number; state: "owned-elsewhere" } | { lastExit?: { code: number | null; signal: string | null }; nextStartAt?: number; pid?: number; restarts: number; since: number; state: "starting" | "running" | "stopped" | "crashed" }`.
- Timings and their defaults: backoff `min(30 s, 1 s * 2^n)`, reset after 60 s up. Readiness limit 30 s, polled every 100 ms: `/healthz`, then `/readyz`, then the discovery document. Adopted-process poll 2 s. Stop limit: the drain time (25 s unless the gateway sets it) plus 5 s.

Behaviour:
- **Start.** Claim the gateway. Refused: the state is `owned-elsewhere` and nothing else happens. Owned, and the previous marker names a live gateway process for this config file: adopt it. Owned, and the marker names none: look for one with `findGatewayProcesses`, because an owner that died between its spawn and its record left a gateway the row does not name. One found is adopted and recorded. More than one is `crashed` with their pids, and nothing is signalled. None: find the binary, probe the port and end in `crashed` with "port in use" when it accepts a connection, render the active version, write `gateway.yaml` (0600) in `stateDir`, read the secrets, spawn, record the pid and start time, wait for readiness. A spawn `error` event is `crashed` with its message.
- **One at a time.** A supervisor holds one promise for its start in flight. A second `start()` returns it, and `stop()` awaits it before it does anything.
- **The record.** Each start, stop, restart and adoption writes an event (Task 1.3) with its outcome.
- **Last good file.** `gateway.last-good.yaml` is written only after the gateway became ready on the current file. Phase 4a writes it and never starts from it: the version and the secrets are in the one local database, so a version that cannot be read comes with secrets that cannot be read either. Phases 5 and 6 start from it.
- **A forwarding key that is gone.** For an `llmr` upstream the start reads the key by `forwarderKeyId`. No such key: `crashed`, "The API key this gateway forwards with was deleted.", and nothing is spawned.
- **A supervisor that was refused.** It holds nothing and retries nothing. Its `snapshot()` reads the ownership row again each time: a live owner is `owned-elsewhere`, a dead one is `stopped`, and a `start()` then claims and adopts. The spec asks for adoption at LLM Router's next start, not for a second LLM Router that waits to take over.
- **A gateway that goes away.** For a child this supervisor spawned, the exit event. For an adopted one, the poll. Then the backoff and a new start. A generation counter cancels a restart that a stop or a newer start overtook.
- **Stop.** With no pid in the row, look for the gateway with `findGatewayProcesses` first, as a start does. Read the marker, match pid, start time and command line, send `SIGTERM`, wait up to the stop limit. Still there: match again, send `SIGKILL`. Then release the ownership row. With `leaveRunning`, release nothing and signal nothing: the row keeps the gateway's pid, so the next LLM Router adopts it.
- A start with no binary found, or on Windows, ends in `crashed` with the reason, or `unsupported`.

- [x] Failing tests, all with the fake gateway and millisecond timings: start reaches `running` and writes the last good file. A killed gateway is back, `restarts` is 1 and the wait was at least the backoff. A gateway that exits at once goes `crashed` between tries, the waits grow, and a `stop()` during a wait leaves no process. A supervisor started over a live orphan adopts it: one process, same pid. Killing an adopted gateway is noticed and it is restarted. A marker naming a live `sleep` starts a new gateway and the `sleep` is still alive after `stop()`. `stop({ leaveRunning: true })` leaves the process and the row. A gateway that ignores `SIGTERM` is gone after the stop limit. A gateway already running with no marker naming it is adopted, not doubled. A `stop()` called while `start()` is in flight leaves no process. A port another server holds ends in `crashed` and nothing is spawned. Two `start()` calls spawn once. A restart after a kill never passes through `owned-elsewhere`. A refused supervisor whose owner then died reads `stopped`, and its `start()` adopts. A start with the forwarding key gone spawns nothing. `stop()` by a supervisor that never started the gateway, over a row with no pid and a live gateway, ends that gateway. Each start, stop, restart and adoption left its event with the actor it was given.
- [x] How a test picks the port: a helper listens on port 0, closes and hands the number to the document. The fake gateway binds it at once. Where a start fails because the port was taken in between, the helper picks again. The helper is shared by every test in this plan that starts the fake.
- [x] Implement.
- [x] Run the file. Commit.

### Task 2.5: two LLM Routers, one gateway

**Files:** Test `packages/core/test/integration/agents/claude-apps-gateway-two-supervisors.test.mjs`.

- [x] Write the test with two real Node processes on one temp home. Test files are bundled one per file, so a child cannot import the supervisor from source: the test starts its own bundled file again (`process.argv[1]`) with an environment flag that makes it a contender, with `spawn` and not `spawnSync`, and gives both contenders one start instant, as the prototype's `race.mjs` does. The contender branch runs before any `test()` is registered and exits when it is done. It first sets `HOME` and the three `LLMR_INTERNAL_*` variables to the shared home the parent passed, and only then loads the supervisor with `await import(...)`, as `apps-gateways-unreadable-config.test.mjs:13-24` does, because a bundled file is given a home of its own at load. Each contender prints its `APP_CONFIG_DB_FILE`, and the test asserts both are the same file. Both call `start()` for the same gateway at that instant. Afterwards exactly one fake gateway process exists, one side reports `running` and the other `owned-elsewhere`, and the loser's `stop()` leaves the gateway running. Then the winner is killed with `SIGKILL`: the loser's snapshot reads `stopped`, and its next `start()` adopts.
- [x] The parent opens the config database once on the shared home before it starts the contenders, so the race is over the ownership row and not over the first open of a new file (see the Facts table). The first-open fault is a register row and is not fixed here.
- [x] It passes with Tasks 2.2 to 2.4 as built. If it does not, the fault is in those tasks: fix it there.
- [x] Run `npm run test:core` three times in a row. Commit.

## PR 3: start and stop with LLM Router, and the Process section

Branch `feat/apps-gateway-process`.

**Built and merged as PR 267 on 2026-12-03 UTC.** What the build settled beyond the task text, for PR 4:

- The supervisor's `start()` and `stop()` resolve with the state the act left. A handler reads a refusal from that value. A refused start resolves `crashed` and does not throw; a fault throws, after its event is recorded.
- `readAppsGatewaySecrets(gateway, envNames)` is exported and answers `{ missing?, values }`.
- `deleteOwnedAppsGateway` removes the record last, where Task 3.1's text removes it second: stop, claim, sign-in and web admin sessions, forwarding key, `deleteAppsGatewayData`, the folder, the record, the row, the `remove` event. A remove that failed before the record went is finished by the next one.
- A gateway being removed refuses a start, a stop and a second remove ("This gateway is being removed.").
- Once `stopOwnedAppsGateways` has begun, the registry adds and starts no supervisor ("LLM Router is stopping.") until `markAppsGatewayHostRunning()` runs, which each host calls where it begins serving. The form's start in Task 4.1 goes through `superviseAppsGateway` and meets both refusals.
- The registry functions the handlers call are `readAppsGatewayProcess`, `startAppsGatewayProcess`, `stopAppsGatewayProcess` and `removeOwnedAppsGatewayRecord`, each taking the request and, for an act, the admin target. `readListedAppsGatewayStatus(url)` is the status read of both hosts.
- `AppsGatewayRemoval` is `{ apiKeys, gateways }`, and `persistAppsGateways` in `App.tsx` takes it. Task 4.1's create answers the same shape and can reuse both.
- `AppsGatewayProcessView` carries `tailWithheld` when the version cannot be read or a secret is missing, and then holds no log line.
- `removeAppsGateway(id, { refuseOwned: true })` is the guard of the plain remove. It refuses an entry that loads as owned and removes a stored owned entry the loader skips.
- The restart count reads "Automatic restarts since LLM Router started".
- A crashed state's reason on the page is the newest start or restart event at or after the state's `since`. Task 4.1's "listed as crashed with the reason" rests on that event.
- With no supervisor in this process the Process section reads Stopped for a gateway that runs, as Task 3.1 specifies. Task 4.4's second server under `--no-gateway` will show it.
- A scratch harness planted owned gateways on a test home for the browser check and was deleted. Task 4.4's proof replaces it.
- Left open as a register row: F-GATEWAY-109.

What PR 2 leaves for this PR, from its build and reviews (F-GATEWAY-108):

- The registry holds one supervisor per gateway per process. Two supervisor objects for one gateway in one process both spawn.
- `start()` and `stop()` resolve with nothing whether they ran, were refused or failed. Decide here whether they return the resulting state. A handler must not read a refusal from a later `snapshot()` alone: the owner may have died in between, and the delete of Task 3.1 would then go on over a gateway that was never stopped.
- The log tail needs every secret's value, the forwarding key's included, and the only code that reads them (`readGatewaySecrets` in `supervisor.ts`) is private and throws on the first one missing. Export one function for both uses.
- `restarts` counts for the life of the process. Label it so in the Process section, or reset it at a stop.
- The registry's answer for a gateway with no supervisor is `unsupported` on Windows, as the supervisor's own first state is.
- A supervisor keeps the record it was made with, so the registry makes a new one when the record changes.
- A `--check config` process of PR 4 would match `gateway --config <file>` as a gateway does.

### Task 3.1: the supervisors start and stop with LLM Router

**Files:** Create `supervisor/registry.ts`. Modify `packages/electron/src/main/main-app.ts` (`startConfiguredServices` near 229, `stopServicesForQuit` 185-203), `packages/core/src/web/management-server.ts` (`startConfiguredServices` 638-670, `stopConfiguredServices` 672-678). Test `packages/core/test/unit/agents/claude-apps-gateway-registry.test.mjs`.

**Interfaces:**
- Produces: `startOwnedAppsGateways(gateways)`, `stopOwnedAppsGateways(options: { desktop: boolean })`, `superviseAppsGateway(gatewayId, actor?)`, `haltAppsGateway(gatewayId, actor?)`, `appsGatewayProcessSnapshot(gateway)` and `deleteOwnedAppsGateway(gatewayId, actor?)`. One supervisor per owned record, kept in a map. The names differ from the RPC methods of Task 3.2 on purpose.
- `startOwnedAppsGateways` is safe to call again: the desktop app's `startConfiguredServices` also runs from `ensureConfiguredProxyModeActive` (`main-app.ts:299`). It leaves a record that has a supervisor alone.
- `stopOwnedAppsGateways` reads the records from the config again when it runs, so a setting changed since boot counts. It stops a gateway whose `onQuit` is `"stop"`, leaves one whose `onQuit` is `"leave"`, and for one with no `onQuit` stops it when `desktop` is true and leaves it otherwise (decision O-7, pick P-9).
- `appsGatewayProcessSnapshot` answers from the supervisor when this process has one. With none, as under `--no-gateway`, it reads the ownership row without claiming: a live owner is `owned-elsewhere`, anything else is `stopped`.
- `deleteOwnedAppsGateway` runs outside the config write queue, because `removeAppsGateway` runs inside `enqueueAppConfigWrite` and a stop can take 30 s. Its order: claim, and refuse when another LLM Router owns the gateway; adopt a gateway that is running, from the previous marker or with `findGatewayProcesses`, so that the stop has a process to end; stop; `removeAppsGateway`, which also deletes the admin key's secret as today; remove the stored sign-in session of that address and the web admin sessions held for it, as `signOutAppsGateway` does; delete the forwarding key by `forwarderKeyId`; `deleteAppsGatewayData`; release the row; `assertAppsGatewayStateDir`, then delete `stateDir`, and refuse the delete when `<DATADIR>/apps-gateways` is itself a symbolic link (`lstatSync`), because the assert compares paths as text; write the `remove` event. A provider that was imported from the gateway is left, as it is when a remote gateway is removed, and the confirmation says so.
- `--no-gateway` skips `startOwnedAppsGateways` at boot and nothing else. A start asked for through the RPC, or by the form, still makes a supervisor in that process.

- [x] Failing tests: with three owned records (`onQuit` stop, leave and unset), `stopOwnedAppsGateways({ desktop: true })` ends two processes and `{ desktop: false }` ends one, and each left gateway keeps its row. `startOwnedAppsGateways` called twice spawns once per gateway. A failing start of one gateway does not stop the other from starting, and does not throw out of `startOwnedAppsGateways`. `deleteOwnedAppsGateway` leaves no process, record, key, version, secret, row or folder, and is refused for a gateway owned elsewhere with nothing deleted. With no supervisor in this process the snapshot reads the row. `deleteOwnedAppsGateway` over a gateway left running by an LLM Router that has quit ends that gateway before the folder goes. With the gateways folder replaced by a symbolic link, the delete is refused and nothing under the link's target is removed. In `web-management-server.test.mjs`: a server started with `startGateway: false` starts no supervisor at boot.
- [x] Implement. In both hosts the owned gateways are stopped before `gatewayService.stop`, because one that forwards to LLM Router still has requests to finish there. In the desktop app the stop is awaited in `stopServicesForQuit`, so a quit, and `prepareForUpdateInstall` (`main-app.ts:165-171`), can take up to the stop limit.
- [x] Run the file, then `npm run test:core` and `npm run test:electron`. Commit.

### Task 3.2: five methods, and the status of an owned gateway

Two builder sessions and two commits. **3.2a:** the status merge with the two places in `apps-gateway.tsx`. **3.2b:** the five methods and the guard on the old remove.

**Files:** the seven RPC places named under Global Constraints; `packages/core/src/agents/claude-apps-gateway/status.ts`; the two status handlers (`electron/src/main/ipc.ts:277-279`, `web/management-server.ts:431`); `packages/ui/src/pages/home/components/apps-gateway.tsx` (`badgeVariant` at 27 and the status line at 292, which reads `.error` on every state that is not `not-ready` and stops compiling when the type widens). `packages/ui/src/App.tsx` (`persistAppsGateways`, 1160-1170, and the three handlers at 3294-3299). Tests `claude-apps-gateway-status.test.mjs`, `packages/core/test/unit/web/web-management-server.test.mjs`.

**Interfaces:**
- Produces: `getAppsGatewayProcess({ gatewayId }): Promise<{ events: AppsGatewayEvent[]; loopbackAllowed: boolean; process: AppsGatewayProcess; tail: string[] }>`, `startAppsGateway({ gatewayId })`, `stopAppsGateway({ gatewayId })`, `setAppsGatewayOnQuit({ gatewayId, onQuit?: "stop" | "leave" })` and `removeOwnedAppsGateway({ gatewayId })`. `tail` is the last 40 lines of `gateway.log` with secret values replaced. `events` is the last 10. `setAppsGatewayOnQuit` answers the gateway list. `removeOwnedAppsGateway` answers `{ apiKeys, gateways }`, and `App.tsx` puts both into its state, so the page shows a key that was removed as gone without a reload. `persistAppsGateways` replaces only the gateway list today.
- The actor. `startAppsGateway`, `stopAppsGateway` and `removeOwnedAppsGateway` also take `adminHandle?: string`. Over the web the handler resolves it to that browser's gateway session, as `webAppsGatewayAdminTarget` does (`management-server.ts:630-636`). In the desktop app the handler reads the stored session. A session found makes the actor a person with its `sub` and e-mail. None makes it the operator. The handler passes the actor to the registry.
- The old `removeAppsGateway` handlers (`ipc.ts:289-291`, `management-server.ts:527`) refuse an owned record with "LLM Router runs this gateway. Remove it from its Process section." Without that, a call from an old page or another LLM Router would delete the record and leave the process, the key and the folder.
- Produces: `AppsGatewayStatus` gains `{ detail?: string; state: "starting" | "stopped" | "crashed" }`, and `ownedAppsGatewayStatus(process, httpStatus): AppsGatewayStatus`: when the HTTP read says `unreachable` and the process is starting, stopped or crashed, the answer is the process state. Every other case is the HTTP answer.

- [x] Failing tests: the merge, case by case. Over the web RPC, `getAppsGatewayProcess` for a remote gateway is refused with "This gateway is not run by LLM Router." `startAppsGateway` on a gateway that is `owned-elsewhere` is refused and names the other process's pid. A secret's value in the log is not in the answer. `removeAppsGateway` on an owned record is refused and changes nothing. A start over the web with a handle that has a session records a person, and one with no handle records the operator.
- [x] Implement. Both status handlers look the record up by its address and merge when it is owned. In `apps-gateway.tsx`, only make the two places compile and read sensibly for the new states (`starting` is not a danger badge). The section itself is Task 3.3.
- [x] Run the files, `npm run test:architecture`, `npm run typecheck`. Commit.

### Task 3.3: the Process section

**Files:** Create `packages/ui/src/pages/home/components/apps-gateway-process.tsx`, `packages/ui/src/pages/home/shared/apps-gateway-process.ts`. Modify `components/apps-gateway.tsx` (the sections of the selected gateway, 281-327; the badge), `shared/apps-gateway.ts` (`appsGatewayBadge`, 72-76). Tests `packages/ui/test/component/apps-gateway-process.test.tsx`, `packages/ui/test/unit/apps-gateway-process.test.ts`.

- [x] Failing tests: the section shows for an owned gateway only. Its lines for each state, as text: running with the pid and since when, starting, stopped, crashed with the exit and when the next try is, owned by another LLM Router with that pid and no Start or Stop, not offered on Windows. The count of restarts. The log tail in a scrollable, focusable region. The line "The gateway's loopback guard is off, because its sign-in provider or its upstream is on this machine." when `loopbackAllowed`. On macOS the line that Anthropic supports the gateway there for development only. The badge reads "Starting", "Stopped" or "Crashed" for those states. Start and Stop are disabled while one is in flight, and a failure shows in the section. A select "When LLM Router quits" with three choices: follow LLM Router (stop with the desktop app, keep running under a server), always stop, always keep running. The last 10 events, each with its time, who and outcome. Remove, for an owned gateway, calls `removeOwnedAppsGateway`, is disabled when another LLM Router runs the gateway, and first shows what it deletes (the process, its config, its secrets, its sign-in, the key made for it and its folder), names a provider that uses the gateway as left in place, and asks to confirm.
- [x] Implement. The section reads on mount, on "Check again" and after its own Start or Stop. No polling, as on the rest of the page.
- [x] Run both files, then `npm run test:ui`. Commit.

## PR 4: the first-run form and the wiring

**Built and merged as PR 268 (`8b8cfa43`) on 2026-12-03 UTC, not released.** Where the build departs from the task text below:

- The create writes the record first, then the secrets, the key and version 1, where Task 4.1's order writes the record last. With the old order an LLM Router that died between the writes left a trusted-forwarder key and three secrets no record named. The owner approved the change ("Fold it in"). The key's id is made up front and is on the record from the first write. A crash leaves a listed gateway that a start refuses with "This gateway has no active version." and Remove deletes whole. An undo step that fails stops the undo, so the record still names what is left.
- The check refuses a Postgres address that does not parse as a `postgres://` address with a host. The gateway's own `--check config` passes one with a raw `#` in the password, and the gateway then exits at every start (seen in the proof on 2.1.335).
- A `gateway --help` that fails is a problem line. Only a help that succeeds without `--check` answers with no check.
- The create also refuses a named `binaryPath` that is not executable. The supervisor's own fall back to `PATH` for a stored record is unchanged (F-GATEWAY-108).
- The import refusal of Task 4.3 matches an owned gateway on this machine by port, not by the address as text.
- The form's state is a reducer in `shared/apps-gateway-first-run.ts`. "Add gateway" and the kind select are disabled while a create is in flight.
- Task 4.4's step 1 was run in part: forwarding with the loopback guard off works, and "refused without it" was not run, because LLM Router sets the variable whenever the issuer is a loopback address. Step 7, the desktop app, was not run: launched from the repo the app reads `~/Library/Application Support/llm-router-monorepo` before it switches paths. A server quit set to stop, with a 12 s stream in flight, took 10.3 s and cut nothing. The report is [`proof.md`](../../research/2026-12-03-apps-gateway-phase-4a/proof.md).
- Left open as a register row: F-GATEWAY-110.


Branch `feat/apps-gateway-first-run`.

### Task 4.1: creating an owned gateway in one action

**Files:** Create `supervisor/create.ts`. Modify `packages/core/src/config/config.ts` (beside `addAppsGateway`, 459-480), the seven RPC places. Test `packages/core/test/unit/agents/claude-apps-gateway-create.test.mjs`.

**Interfaces:**
- Produces: `checkOwnedAppsGatewayDraft(draft): Promise<{ binary?: { path: string; version: string }; check?: { ok: boolean; output: string }; problems: string[] }>`. It finds the binary, reads its version with the gateway's own environment, refuses a port that LLM Router uses (`gateway.port`, `gateway.corePort`, `proxy.port`, and this process's own web port when it serves one), that another owned gateway uses or that accepts a connection, refuses an address a listed gateway already has, renders the draft and, when `claude gateway --help` lists `--check`, runs `--check config`. The check fails on an undefined `${VAR}`, so its environment holds the draft's secrets and a throwaway signing secret, and its output has those values replaced before it is answered. It writes nothing outside a temp folder. When the flag is absent, `check` is absent and the form says the file was not checked.
- Produces: `createOwnedAppsGateway(draft): Promise<{ apiKeys: ApiKeyConfig[]; gateways: ManagedAppsGateway[] }>`, with `draft = { adminGroups: string[]; binaryPath?: string; clientId; clientSecret; issuer; name; port; postgresUrl; upstream: { kind: "llmr" } | { apiKey: string; kind: "anthropic" } }`. The record's `url` is `http://127.0.0.1:<port>`, which `normalizeClaudeAppsGatewayUrl` accepts. `localhost` and `127.0.0.1` are two addresses to that rule, so the form's problem line for a taken address compares the port of every listed loopback gateway.

Order, and each step is undone when a later one fails: the secrets (client secret, Postgres address, a generated signing secret, and for `anthropic` the upstream key); for the `llmr` upstream a new API key with `trustedForwarder: true`, named "Apps gateway <name>", written with `updatePersistedApiKeys` as the Claude App flow writes its key (`agents/claude-app/gateway-service.ts:320-325, 134`), its id kept as the record's `forwarderKeyId` and its value stored nowhere else; version 1; the record; the `create` event; then the supervisor's start. LLM Router accepts the new key within a second with no restart. A start that fails leaves the gateway listed as crashed with the reason. It is not undone, because the record is whole. `createOwnedAppsGateway` takes an optional `fail?: (step: "secrets" | "key" | "version" | "record") => void` that the rollback tests use to throw after a step. `binaryPath` is the form's optional "Path to claude" and the way a test names the fake.

- [x] Failing tests: a good draft leaves one record, one version, the secrets and, for `llmr`, one trusted-forwarder key whose id is on the record and whose value is in no secret. A failure injected at each of the four writes leaves no secret, key, version or record. A draft whose port is LLM Router's own is a problem line and nothing is written. An issuer that is not `https` and not loopback is a problem line. A second owned gateway on the first one's port is a problem line, and so is a remote record on that port of this machine. The check's answer holds no secret value. Every test here names the fake through `binaryPath`. The tests that run it are skipped on Windows, and each one that creates a gateway kills the gateway's process group in `t.after`.
- [x] Implement.
- [x] Run the file. Commit.

### Task 4.2: the form

**Files:** Modify `packages/ui/src/pages/home/components/apps-gateway.tsx` (the add form, 226-242), `packages/ui/src/App.tsx` (a handler that puts the answer's gateways and API keys into state). Create `components/apps-gateway-first-run.tsx`, `shared/apps-gateway-first-run.ts`. Tests `packages/ui/test/component/apps-gateway-first-run.test.tsx`, `packages/ui/test/unit/apps-gateway-first-run.test.ts`.

- [x] Failing tests: the add form asks first which kind, "One that is already running" or "One that LLM Router runs". On Windows the second is absent, with one line saying why. The fields of the second: name, port, issuer, client id, client secret, Postgres address, admin groups, upstream, and an optional path to `claude`. The upstream default is "This LLM Router", with the line "LLM Router creates a key for this gateway and trusts the user it names on each request. Use that key for nothing else." A draft's problems show beside the form and Create is disabled until a check passed. The check's output shows as the gateway wrote it. Secret fields are password inputs and are cleared after Create.
- [x] Implement. The existing two-field form is the first kind, unchanged.
- [x] Run both files, then `npm run test:ui`. Commit.

### Task 4.3: an owned gateway that forwards here is not a provider here

**Files:** Modify `packages/core/src/agents/local-providers/claude-apps-gateway.ts` (`importClaudeAppsGatewayProvider`, 34-74). Test `packages/core/test/unit/agents/local-agent-provider-claude-apps-gateway.test.mjs`.

- [x] Failing test: importing as a provider an owned gateway whose active version has an `llmr` upstream is refused with "This gateway sends its requests to this LLM Router, so it cannot also be one of its providers." A remote gateway and an owned one with an `anthropic` upstream import as today.
- [x] Implement. Run the file. Commit.

### Task 4.4: the guide and the proof

**Files:** Modify `docs/src/content/docs/en/guides/claude-apps-gateway.md` (a section "Run a gateway from LLM Router").

- [x] The guide: what LLM Router needs (a `claude` binary, a Postgres address, an OIDC client), what the form does, what "This LLM Router" as the upstream creates, where the files are, what happens when LLM Router quits in each mode, that macOS is for development, that Windows is not offered, and that a change to the config waits for a later release.
- [x] Proof on the harness's Postgres and Dex with a scratch home, real files hashed before and after. Steps:
  1. Confirm with requests what the config check already showed (Facts table): an owned gateway with an `llmr` upstream on `127.0.0.1` is refused without `CLAUDE_GATEWAY_ALLOW_LOOPBACK` and forwards with it. P-6 stands as accepted.
  2. Create a gateway from the form in a browser over `llmr serve`. It reaches Ready. Sign in by the device flow, send one request, and see it under the mock user in People.
  3. Kill the gateway process. The Process section shows the restart, and the gateway is Ready again.
  4. Start a second `llmr serve` on the same home and another port. Its page shows the gateway as run by the other process, with no Start or Stop, and the RPC refuses a start.
  5. Stop the first `llmr serve`. The gateway keeps answering. Start it again: the same pid is adopted.
  6. Remove the gateway. No process, no `stateDir`, no secret, no key.
  7. The same form in the desktop app, once: quitting the app stops the gateway. Time the quit with a stream in flight, and read how the update install path behaves when the quit waits. What cannot be run is written down as not checked.
- [x] A browser check of the form and the Process section at 1366 and 390 wide, light and dark.
- [x] Write the proof report beside the prototype. Commit the guide.

---

## Not in this plan

- Editing an owned gateway's config, versions beyond 1, the canary, the trial boot and rollback: phase 5.
- The Activity section: phase 4b. This plan only makes sure the log it will read survives.
- A supervisor beside a gateway on another machine, and the row per supervisor: phase 6.
- An owned gateway in the Docker image. The image has no `claude` binary (decision O-2): phase 7.
- A listen address other than loopback, upstreams other than the two in P-4, and the raw passthrough block: phase 5.
- Running Postgres or the identity provider.
- A line in the Process section when LLM Router's own gateway is stopped while an owned gateway forwards to it, and a warning on the API keys page that a key belongs to a gateway. The guide states both limits. Each is a candidate register row at the close-out.
- F-GATEWAY-5 (a second process that calls `start` stops the first one's own gateway once) is about LLM Router's internal gateway and stays in its batch. The proof's step 4 will meet it: run the second `llmr serve` with `--no-gateway` if it gets in the way, and say so in the report.

## Self-review

- Every line of the spec's build-order row for 4a has a task: the supervisor module (2.1 to 2.5), boot, restart and the last good file (2.4), the Process section (3.3), the first-run flow (4.1, 4.2), the one-action wiring (4.1, 4.3), and its three proofs (4.4, steps 3, 4 and the hashes).
- Where this plan departs from the spec's text, the departure is a pick: P-1 (the marker), P-2 (the log), P-5 (the signing secret). P-9 is a reading of decision O-7. He accepted all four, and the spec is corrected in the commit that records it.
- The spec's "who may change a gateway" asks that a start or stop that can hurt other people be recorded. This plan records each one. It does not yet require a signed-in admin for them: the spec sets that bar for a publish, which is phase 5.
- Open in the spec's own words and not settled here: whether a remote supervisor reuses the ownership row. It runs on a machine with no `config.sqlite` of LLM Router's, so phase 6 will need a file there after all, or a small database of its own.

## Audit

Run on 2026-12-03 UTC, see the paragraph at the top. Not applied, with the reason: none. Two findings were applied in a smaller form than the audit proposed. The log tail hides each secret's value and the password inside a secret that is a URL, and nothing broader, because whether the gateway ever logs a secret was not seen. The port for a test is picked by listening on 0 and closing, with a second pick on a clash, and the fake does not report a port of its own.

The second review, the same day. Applied in a smaller form than proposed:

- A supervisor that was refused does not poll to take the gateway over. Its snapshot reads the row again, and a start adopts. The spec asks for adoption at the next start.
- A forwarding key deleted by hand ends the next start with its reason. The API keys page gets no warning in this phase.
- LLM Router's own gateway stopped under a gateway that forwards to it is a stated limit, not a line in the section.
- The last good file is written and not started from, where the review offered to store the variable names beside it.
