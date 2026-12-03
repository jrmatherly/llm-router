# Claude Apps Gateway Management, Phase 4a Implementation Plan

> **Status, 2026-12-03 UTC: draft, not accepted and not built.** The owner gave the word to start phase 4a. The prototype the spec asks for ran the same day. The picks under "Picks for the owner" wait for his word, and nothing is built before it.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** LLM Router runs a Claude apps gateway itself. A person fills one form, LLM Router starts `claude gateway`, keeps it running, brings it back when it dies, and shows what the process is doing. A second LLM Router on the same home can see that gateway and cannot start, stop or replace it.

**Architecture:** Four PRs. PR 1 gives the record its `owned` branch and stores the gateway's config as version 1 of a typed document. PR 2 is the supervisor, a new module in core with no interface. PR 3 starts and stops it with LLM Router and adds the Process section. PR 4 is the first-run form, with LLM Router wired as the upstream in the same action.

**Tech Stack:** TypeScript, Electron 45, React, better-sqlite3, `node:test` with `node:assert/strict`.

**Spec:** [`../specs/2026-11-24-claude-apps-gateway-management.md`](../specs/2026-11-24-claude-apps-gateway-management.md). Gaps G-8 and G-17 and the "Build order" row for phase 4a come from it. Read "Owner's decisions" (D-1 to D-6), "The data shape", "One supervisor, in two places", "Identity from a gateway that forwards to LLMR", decision O-7 and "Constraints carried into every plan" before you start. A line here that contradicts one of the owner's decisions is wrong.

**Audit, 2026-12-03 UTC.** A reviewer on another model checked the draft against the code and ran throwaway scripts outside the repo. It found 6 wrong, 14 missing, 5 unclear and 5 minor points, and all are applied here. The three that changed the design were run again by the author and held: the transaction helper is synchronous, `ps` prints a start time in the reader's own time zone and language, and the command lookup finds nothing off Windows. It tried to overturn the eight picks and none fell. It added the ninth. Not run by the audit: Linux, Windows, the real gateway, any test suite. Its report is `plan-audit.md` beside the prototype.

**Evidence status.** The prototype ran on 2026-12-03 UTC on macOS against `claude gateway` 2.1.334, with Postgres and Dex in containers and a scratch home. Its scripts and logs are in `.superpowers/sdd/2026-12-03-apps-gateway-phase-4a/prototype/` (git-ignored). The code this plan names was located in `main` at `337d9f9a` by a read on another model, in `code-map.md` beside the prototype. Nothing was run on Linux. No production code was written.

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
| `resolveCommandFile` returns the bare name on Linux and macOS. It finds nothing there. | `platform/command-path.ts:78-82`. `commandSearchPath` in the same file gives the folders to search. |
| A new API key is accepted within a second, with no restart of LLM Router's own gateway. | The audit's read of `gateway/auth/api-key-authorizer.ts:13, 234-247`. |
| A file another process holds open for append can be cut back, and that process's next line lands at the new end. A cut at a byte count leaves one broken line. | The audit's run. |

Not measured, and each is a step of a task below: whether a loopback upstream needs `CLAUDE_GATEWAY_ALLOW_LOOPBACK` (Task 4.4), the identity read on Linux (Task 2.1), a stop with a stream in flight under this supervisor (the spec measured the gateway alone), and whether the desktop app's update install tolerates a quit that waits up to 30 s (Task 4.4).

## Picks for the owner

The spec leaves these open or says something the prototype argues against. The tasks are written for the recommended option. Each can be overruled before the build starts.

| # | Pick | Recommended | Why |
|---|---|---|---|
| P-1 | Where the ownership record lives. The spec says a marker in `stateDir`. | A row in `runtime_state` of `config.sqlite`, key `apps-gateway:<id>`, read and taken in one `BEGIN IMMEDIATE` transaction, with a synchronous liveness read inside it. | The file lost the race in 28 of 40 rounds and the row in none. Two LLM Routers on one home already share `config.sqlite`. |
| P-2 | Where the gateway's output goes. The spec says captured stderr with a size cap. | A file, `gateway.log` in `stateDir`, opened for append, cut back when it passes 1 MiB. | Output on a pipe is lost once the supervisor dies, and phase 4b reads sign-ins and requests from it. |
| P-3 | How much config phase 4a manages. | The form creates version 1 and nothing edits it. A change waits for phase 5. Until then, a wrong value means removing the gateway and creating it again. | An edit that writes the file and restarts is the plain edit-and-apply that D-2 rules out. |
| P-4 | The upstream choices in the form. | Two: this LLM Router, or an Anthropic API key. Bedrock, Vertex and the rest wait for phase 5's editors. | The first is the one-action wiring the spec asks for. The second is the smallest one that needs no LLM Router. |
| P-5 | The signing secret. G-17 lists it among what someone must supply. | LLM Router generates it, 32 random bytes, and the form does not ask. | Nothing else has to know it, and a person choosing one is a weaker secret. |
| P-6 | `CLAUDE_GATEWAY_ALLOW_LOOPBACK`. | Set only when the document's issuer or upstream is a loopback address. The Process section says when it is set. | It turns off a guard of the gateway. Wiring LLM Router on the same machine may need it (Task 4.4 measures that). |
| P-7 | What removing an owned gateway does. | It stops the process, then deletes the version, the secrets, the key it created for forwarding, the ownership row and `stateDir`. The interface says so before it acts. A gateway that another LLM Router runs cannot be removed. | Nothing of the gateway is left to go stale. `stateDir` is inside LLM Router's own data folder and holds only what LLM Router put there. |
| P-8 | A check before the first start. | Run `--check config` on the rendered file in the form's last step, when `claude gateway --help` lists the flag, and show its output. | It answers in 160 ms and touches nothing. Without it a bad value shows only as a gateway that never becomes ready. |
| P-9 | What "a setting of the gateway" means in decision O-7. | Unset, the gateway follows the LLM Router that is quitting: the desktop app stops it and a server leaves it running. The Process section can set it to always stop or always leave running. | A value fixed by the surface that created the gateway goes against O-7 as soon as the other surface adopts it. This reading of O-7 is the author's and the auditor's, not his words. |

## Global Constraints

- The supervisor is a new module under `packages/core/src/agents/claude-apps-gateway/supervisor/`. Nothing goes into `gateway/service.ts` or `GatewayService`.
- No test imports the gateway binary or needs Docker. Tests run a fake gateway: a Node script the test writes to a temp folder, which reads its port from the config file it is given and answers `/healthz`, `/readyz` and the discovery document on `127.0.0.1`. The supervisor is given that script as its binary. A test file that lists a gateway and opens a server on port 0 also calls `removeAppsGateway` in `t.after`.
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

Branch `feat/apps-gateway-owned-record`.

### Task 1.1: the record gains its `owned` branch

**Files:** Modify `packages/core/src/contracts/app.ts` (`ManagedAppsGateway`, near line 1907), `packages/core/src/config/config.ts` (`parseAppsGateways`, 596-617). Tests `packages/core/test/unit/config/apps-gateways-config.test.mjs`, `apps-gateways-unreadable-config.test.mjs`.

**Interfaces:**
- Produces: `ManagedAppsGateway = { adminKey?; id; name; url } & ({ mode: "remote" } | { mode: "owned"; activeVersion: number; binaryPath?: string; forwarderKeyId?: string; onQuit?: "stop" | "leave"; stateDir: string })`. `activeVersion` is required here, where the spec has it optional, because an owned record is written only with its version 1. `forwarderKeyId` is the id of the API key the form created. `onQuit` unset follows the LLM Router that quits (P-9).
- Produces: `appsGatewayStateDir(id: string): string`, which is `<DATADIR>/apps-gateways/<id>`, and `assertAppsGatewayStateDir(stateDir)`, which throws unless the resolved path sits directly under `<DATADIR>/apps-gateways/`. Every delete of a `stateDir` calls it first.

- [ ] Failing tests: a stored entry with `mode: "owned"` and its fields loads as owned. One whose id is not a UUID is skipped, and so is one with the id `../../x` and the matching joined path. One whose `stateDir` is not `appsGatewayStateDir(id)` is skipped. One with `mode: "owned"` and no `stateDir` is skipped and not read as remote. An entry with no `mode` or an unknown one is skipped. A skipped entry is still written back as it was.
- [ ] Guard, which passes today and must keep passing: a remote entry loads as it does now.
- [ ] Implement. `parseAppsGateways` reads `item.mode`. Every site that builds or narrows a `ManagedAppsGateway` compiles against the union.
- [ ] Run both files and `npm run typecheck`. Commit.

### Task 1.2: the document, its rendering and its environment

**Files:** Create `packages/core/src/agents/claude-apps-gateway/supervisor/document.ts`. Test `packages/core/test/unit/agents/claude-apps-gateway-document.test.mjs`.

**Interfaces:**
- Produces: `AppsGatewayDocument = { adminGroups: string[]; listen: { host: string; port: number }; oidc: { clientId: string; clientSecretRef: string; issuer: string }; session: { jwtSecretRef: string }; store: { postgresUrlRef: string }; upstream: { apiKeyRef: string; kind: "anthropic" } | { kind: "llmr" } }`. Phase 5 widens this type. It does not replace it. An `llmr` upstream holds neither an address nor a key: both are read at each start, the address from the current config (`publicGatewayEndpoint`, `gateway/existing-gateway-probe.ts:91-94`) and the key's value from `api_keys` by the record's `forwarderKeyId`. So a change of LLM Router's port, or a rotated key, takes effect at the gateway's next start.
- Produces: `renderAppsGatewayConfig(document, options: { llmrBaseUrl?: string }): { envNames: Record<string, string>; yaml: string }`, a pure function. `envNames` maps each `${VAR}` name in the file to the secret reference it stands for, and the forwarding key's name to `"forwarder-key"`. A version's `sha256` is taken over the file rendered with no `llmrBaseUrl`.
- Produces: `appsGatewayDocumentNeedsLoopback(document, options): boolean`.

- [ ] Failing tests: the rendered file holds no secret value and one `${VAR}`, written without quotes, per reference. An `llmr` upstream renders `provider: anthropic`, the `base_url` it was given and `forward_user_identity: true`, and rendering it with no address throws. The same document renders the same bytes twice. `public_url` is `http://<host>:<port>`. A host other than a loopback address is refused in this phase. A loopback issuer or upstream makes `appsGatewayDocumentNeedsLoopback` true.
- [ ] Implement, with `renderGatewayConfig` in `scripts/claude-apps-gateway-dev.mjs` as the model for the keys. Do not import the script.
- [ ] Run the file. Commit.

### Task 1.3: versions and a gateway's secrets

**Files:** Modify `packages/core/src/config/config-repository.ts` (schema near 306-404, new methods beside the secrets methods at 125-149). Create `packages/core/src/agents/claude-apps-gateway/supervisor/versions.ts`. Test `packages/core/test/unit/agents/claude-apps-gateway-versions.test.mjs`.

**Interfaces:**
- Produces: table `apps_gateway_versions (gateway_id TEXT, number INTEGER, document_json TEXT, sha256 TEXT, author TEXT, note TEXT, created_at TEXT, state TEXT, PRIMARY KEY (gateway_id, number))`. Phase 4a writes one row per gateway, `number` 1 and `state` `"active"`. The other states are phase 5's.
- Produces: `readActiveAppsGatewayVersion(gatewayId): Promise<{ document: AppsGatewayDocument; number: number; sha256: string } | undefined>`.
- Produces: secret references named `apps-gateway-secret:<gatewayId>:<name>`, and `deleteAppsGatewaySecrets(gatewayId)`, which deletes only references with that gateway's prefix.
- Produces: table `apps_gateway_events (id INTEGER PRIMARY KEY, gateway_id TEXT, at TEXT, actor_json TEXT, action TEXT, version INTEGER, outcome TEXT)`, with `recordAppsGatewayEvent(event)` and `readAppsGatewayEvents(gatewayId, limit)`. The spec's build order has starts and stops recorded from this phase. `action` is one of `create`, `start`, `stop`, `restart`, `adopt`, `remove`. `actor` is `{ kind: "person"; sub?; email? }` when a gateway session is held for that address, `{ kind: "operator" }` for an act from the interface with no session, and `{ kind: "supervisor" }` for a restart or an adoption nobody asked for.

- [ ] Failing tests: a version written and read back equals the document, and its `sha256` is that of the rendered file. A second write of number 1 for the same gateway fails. `deleteAppsGatewaySecrets` leaves another gateway's secrets and an admin key's secret alone. Events read back newest first and only for their gateway. `deleteAppsGatewayData(gatewayId)` removes the versions, the secrets and the events of one gateway and nothing of another.
- [ ] Implement.
- [ ] Run the file, then `npm run test:core`. Commit.

## PR 2: the supervisor

Branch `feat/apps-gateway-supervisor`. Core only, no RPC and no interface.

### Task 2.1: what a process is

**Files:** Create `supervisor/process-identity.ts`. Test `packages/core/test/unit/agents/claude-apps-gateway-process-identity.test.mjs`.

**Interfaces:**
- Produces: `readProcessIdentity(pid: number): { command: string; pid: number; start: string } | undefined`. It is synchronous, because the ownership claim calls it inside a transaction. On Linux it reads `/proc/<pid>/stat` (field 22) and `/proc/<pid>/cmdline` with `readFileSync`, and joins the arguments, which `/proc` separates with NUL bytes, with spaces. On macOS it runs `execFileSync("/bin/ps", ["-p", pid, "-o", "lstart=,command="])` with the environment `{ LC_ALL: "C", PATH: "/bin:/usr/bin", TZ: "UTC" }`. On Windows it answers `undefined`.
- Produces: `isSameProcess(pid, start)` and `isGatewayProcess(pid, start, configFile)`, the second also requiring `gateway --config <configFile>` in the command line.
- Produces: `findGatewayProcesses(configFile): Array<{ pid: number; start: string }>`, every live process whose command line holds `gateway --config <configFile>`. The path is unique per gateway. On Linux it walks `/proc`, on macOS it runs `ps -axo pid=,lstart=,command=` with the same environment.

- [ ] Failing tests: this process's own identity is read and its `start` is the same on a second read, and the same again with `process.env.TZ` set to another zone and `LANG` to another language. `findGatewayProcesses` finds a child started with that command line and not one started with another file. A child that has exited answers `undefined`. A live child with another start string is not the same process. A live `sleep` is not a gateway process. A parser test for a `/proc/<pid>/stat` line whose command name holds spaces and a closing bracket.
- [ ] Implement. The Linux parser is tested by its text on every platform. The Linux read itself runs in CI on the Linux jobs.
- [ ] Run the file. Commit.

### Task 2.2: who owns a gateway

**Files:** Modify `packages/core/src/config/config-repository.ts` (a method beside `readRuntimeState`, 106). Create `supervisor/ownership.ts`. Test `packages/core/test/unit/agents/claude-apps-gateway-ownership.test.mjs`.

**Interfaces:**
- Produces: `ConfigRepository.updateRuntimeState(key, update: (current: unknown) => unknown): Promise<unknown>`, which reads, calls `update` and writes inside `runTransaction`. `update` is synchronous and returns no Promise: `runTransaction` commits as soon as its callback returns. Answering `undefined` deletes the row.
- Produces: `claimAppsGateway(gatewayId, self?)`: `Promise<{ owned: true; previous?: Marker } | { by: Marker; owned: false }>`, `recordAppsGatewayProcess(gatewayId, pid, start, self?)`, `releaseAppsGateway(gatewayId, self?)` and `readAppsGatewayOwner(gatewayId)`, which claims nothing, with `Marker = { gatewayPid?: number; gatewayStart?: string; ownerPid: number; ownerStart: string }`. `self` is the caller's own pid and start, read from this process by default. A test passes another one to act as a second owner.

- [ ] Failing tests: a first claim owns. A claim while the owner lives is refused and names the owner. A claim over a marker whose owner pid is dead, or alive with another start time, owns and hands back the previous marker. `recordAppsGatewayProcess` and `releaseAppsGateway` by a process that is not the owner throw and change nothing.
- [ ] Implement. The liveness read happens inside the transaction's callback, so the check and the take are one step.
- [ ] Run the file. Commit.

### Task 2.3: the gateway's environment and its start

**Files:** Create `supervisor/gateway-process.ts`. Test `packages/core/test/unit/agents/claude-apps-gateway-process.test.mjs`.

**Interfaces:**
- Produces: `appsGatewayEnv(gateway, secrets: Record<string, string>, base: NodeJS.ProcessEnv, options: { drainMs?: number; loopback: boolean }): NodeJS.ProcessEnv`. It holds `PATH`, `HOME` (`<stateDir>/home`), `CLAUDE_CONFIG_DIR` (`<stateDir>/claude`), `CLAUDE_GATEWAY_LOG_FORMAT=json`, the proxy variables (`HTTPS_PROXY`, `HTTP_PROXY`, `NO_PROXY`) when `base` has them, `CLAUDE_GATEWAY_DRAIN_TIMEOUT_MS` when set, `CLAUDE_GATEWAY_ALLOW_LOOPBACK=1` when `loopback`, and the secrets. Nothing else.
- Produces: `findAppsGatewayBinary(gateway, env?): string | undefined`. It is `binaryPath` when that is an executable file. Otherwise it is the first executable file named `claude` in the folders of `commandSearchPath(env)` from `platform/command-path.ts`, then in `~/.local/bin`, because a desktop app started from the Finder has a short `PATH`. It answers an absolute path or `undefined`. `resolveCommandFile` is not used: it finds nothing off Windows.
- Produces: `spawnAppsGateway(binary, gateway, env, configFile): ChildProcess`, `detached`, stdin ignored, stdout and stderr on `<stateDir>/gateway.log` opened for append with mode 0600.
- Produces: `trimAppsGatewayLog(stateDir, capBytes = 1_048_576)`, which cuts at a line start, and `readAppsGatewayLogTail(stateDir, lines, secretValues): string[]`. The supervisor calls the trim before each spawn and every 60 s while it holds the gateway. A gateway left running with no supervisor grows its log until the next one trims it, and the guide says so.

- [ ] Failing tests: with `HOME`, `CLAUDE_CONFIG_DIR`, `ANTHROPIC_API_KEY`, `LLMR_WEB_AUTH_TOKEN` and an unknown name in `base`, none of the five reaches the result and `HOME` is inside `stateDir`. With a `PATH` that lacks it, a `claude` in a temp home's `.local/bin` is found, and with none anywhere the answer is `undefined`. The fake gateway started through `spawnAppsGateway` leads its own process group, and its output is in `gateway.log`. A log over the cap is cut to about its last half, its first line is whole, and the gateway's next line lands after it. The tail replaces with `[hidden]` each secret value and the password of each secret that is a URL.
- [ ] Every test that starts a detached process kills its group in `t.after` (`process.kill(-pid, "SIGKILL")`, ignoring a process already gone), because such a child outlives a failed test.
- [ ] Implement. `stateDir`, `home` and `claude` are made with mode 0700.
- [ ] Run the file. Commit.

### Task 2.4: the loop

**Files:** Create `supervisor/supervisor.ts`. Test `packages/core/test/unit/agents/claude-apps-gateway-supervisor.test.mjs`.

**Interfaces:**
- Produces: `createAppsGatewaySupervisor(gateway, options?: { timings?: Partial<Timings> }): AppsGatewaySupervisor`, with `start(): Promise<void>`, `stop(options?: { leaveRunning?: boolean }): Promise<void>` and `snapshot(): AppsGatewayProcess`.
- Produces, in `contracts/app.ts`: `AppsGatewayProcess = { state: "unsupported" } | { ownerPid: number; state: "owned-elsewhere" } | { lastExit?: { code: number | null; signal: string | null }; nextStartAt?: number; pid?: number; restarts: number; since: number; state: "starting" | "running" | "stopped" | "crashed" }`.
- Timings and their defaults: backoff `min(30 s, 1 s * 2^n)`, reset after 60 s up. Readiness limit 30 s, polled every 100 ms: `/healthz`, then `/readyz`, then the discovery document. Adopted-process poll 2 s. Stop limit: the drain time (25 s unless the gateway sets it) plus 5 s.

Behaviour:
- **Start.** Claim the gateway. Refused: the state is `owned-elsewhere` and nothing else happens. Owned, and the previous marker names a live gateway process for this config file: adopt it. Owned, and the marker names none: look for one with `findGatewayProcesses`, because an owner that died between its spawn and its record left a gateway the row does not name. One found is adopted and recorded. More than one is `crashed` with their pids, and nothing is signalled. None: find the binary, probe the port and end in `crashed` with "port in use" when it accepts a connection, render the active version, write `gateway.yaml` (0600) in `stateDir`, read the secrets, spawn, record the pid and start time, wait for readiness. A spawn `error` event is `crashed` with its message.
- **One at a time.** A supervisor holds one promise for its start in flight. A second `start()` returns it, and `stop()` awaits it before it does anything.
- **The record.** Each start, stop, restart and adoption writes an event (Task 1.3) with its outcome.
- **Last good file.** `gateway.last-good.yaml` is written only after the gateway became ready on the current file. When the active version cannot be read, start from the last good file and say so in the snapshot.
- **A gateway that goes away.** For a child this supervisor spawned, the exit event. For an adopted one, the poll. Then the backoff and a new start. A generation counter cancels a restart that a stop or a newer start overtook.
- **Stop.** Read the marker, match pid, start time and command line, send `SIGTERM`, wait up to the stop limit. Still there: match again, send `SIGKILL`. Then release the ownership row. With `leaveRunning`, release nothing and signal nothing: the row keeps the gateway's pid, so the next LLM Router adopts it.
- A start with no binary found, or on Windows, ends in `crashed` with the reason, or `unsupported`.

- [ ] Failing tests, all with the fake gateway and millisecond timings: start reaches `running` and writes the last good file. A killed gateway is back, `restarts` is 1 and the wait was at least the backoff. A gateway that exits at once goes `crashed` between tries, the waits grow, and a `stop()` during a wait leaves no process. A supervisor started over a live orphan adopts it: one process, same pid. Killing an adopted gateway is noticed and it is restarted. A marker naming a live `sleep` starts a new gateway and the `sleep` is still alive after `stop()`. `stop({ leaveRunning: true })` leaves the process and the row. A gateway that ignores `SIGTERM` is gone after the stop limit. A gateway already running with no marker naming it is adopted, not doubled. A `stop()` called while `start()` is in flight leaves no process. A port another server holds ends in `crashed` and nothing is spawned. Two `start()` calls spawn once. Each of these left its event.
- [ ] How a test picks the port: a helper listens on port 0, closes and hands the number to the document. The fake gateway binds it at once. Where a start fails because the port was taken in between, the helper picks again. The helper is shared by every test in this plan that starts the fake.
- [ ] Implement.
- [ ] Run the file. Commit.

### Task 2.5: two LLM Routers, one gateway

**Files:** Test `packages/core/test/integration/claude-apps-gateway-two-supervisors.test.mjs`.

- [ ] Write the test with two real Node processes on one temp home. Test files are bundled one per file, so a child cannot import the supervisor from source: the test starts its own bundled file again (`process.argv[1]`) with an environment flag that makes it a contender, with `spawn` and not `spawnSync`, and gives both contenders one start instant, as the prototype's `race.mjs` does. Both call `start()` for the same gateway at that instant. Afterwards exactly one fake gateway process exists, one side reports `running` and the other `owned-elsewhere`, and the loser's `stop()` leaves the gateway running. Then the winner is killed with `SIGKILL` and the loser's next `start()` adopts.
- [ ] It passes with Tasks 2.2 to 2.4 as built. If it does not, the fault is in those tasks: fix it there.
- [ ] Run `npm run test:core` three times in a row. Commit.

## PR 3: start and stop with LLM Router, and the Process section

Branch `feat/apps-gateway-process`.

### Task 3.1: the supervisors start and stop with LLM Router

**Files:** Create `supervisor/registry.ts`. Modify `packages/electron/src/main/main-app.ts` (`startConfiguredServices` near 229, `stopServicesForQuit` 185-203), `packages/core/src/web/management-server.ts` (`startConfiguredServices` 638-670, `stopConfiguredServices` 672-678). Test `packages/core/test/unit/agents/claude-apps-gateway-registry.test.mjs`.

**Interfaces:**
- Produces: `startOwnedAppsGateways(gateways)`, `stopOwnedAppsGateways(options: { desktop: boolean })`, `superviseAppsGateway(gatewayId)`, `haltAppsGateway(gatewayId)`, `appsGatewayProcessSnapshot(gateway)` and `deleteOwnedAppsGateway(gatewayId)`. One supervisor per owned record, kept in a map. The names differ from the RPC methods of Task 3.2 on purpose.
- `startOwnedAppsGateways` is safe to call again: the desktop app's `startConfiguredServices` also runs from `ensureConfiguredProxyModeActive` (`main-app.ts:299`). It leaves a record that has a supervisor alone.
- `stopOwnedAppsGateways` stops a gateway whose `onQuit` is `"stop"`, leaves one whose `onQuit` is `"leave"`, and for one with no `onQuit` stops it when `desktop` is true and leaves it otherwise (decision O-7, pick P-9).
- `appsGatewayProcessSnapshot` answers from the supervisor when this process has one. With none, as under `--no-gateway`, it reads the ownership row without claiming: a live owner is `owned-elsewhere`, anything else is `stopped`.
- `deleteOwnedAppsGateway` runs outside the config write queue, because `removeAppsGateway` runs inside `enqueueAppConfigWrite` and a stop can take 30 s. Its order: claim, and refuse when another LLM Router owns the gateway; stop; `removeAppsGateway`; delete the forwarding key by `forwarderKeyId`; `deleteAppsGatewayData`; release the row; `assertAppsGatewayStateDir`, then delete `stateDir`; write the `remove` event last, which `deleteAppsGatewayData` does not then delete.

- [ ] Failing tests: with three owned records (`onQuit` stop, leave and unset), `stopOwnedAppsGateways({ desktop: true })` ends two processes and `{ desktop: false }` ends one, and each left gateway keeps its row. `startOwnedAppsGateways` called twice spawns once per gateway. A failing start of one gateway does not stop the other from starting, and does not throw out of `startOwnedAppsGateways`. `deleteOwnedAppsGateway` leaves no process, record, key, version, secret, row or folder, and is refused for a gateway owned elsewhere with nothing deleted. `--no-gateway` (`startGateway: false`) starts no supervisor, and the snapshot there reads the row.
- [ ] Implement. In both hosts the owned gateways are stopped before `gatewayService.stop`, because one that forwards to LLM Router still has requests to finish there. In the desktop app the stop is awaited in `stopServicesForQuit`, so a quit, and `prepareForUpdateInstall` (`main-app.ts:165-171`), can take up to the stop limit.
- [ ] Run the file, then `npm run test:core` and `npm run test:electron`. Commit.

### Task 3.2: five methods, and the status of an owned gateway

**Files:** the seven RPC places named under Global Constraints; `packages/core/src/agents/claude-apps-gateway/status.ts`; the two status handlers (`electron/src/main/ipc.ts:277-279`, `web/management-server.ts:431`); `packages/ui/src/pages/home/components/apps-gateway.tsx` (`badgeVariant` at 27 and the status line at 292, which reads `.error` on every state that is not `not-ready` and stops compiling when the type widens). Tests `claude-apps-gateway-status.test.mjs`, `packages/core/test/integration/web-management-server.test.mjs`.

**Interfaces:**
- Produces: `getAppsGatewayProcess({ gatewayId }): Promise<{ events: AppsGatewayEvent[]; loopbackAllowed: boolean; process: AppsGatewayProcess; tail: string[] }>`, `startAppsGateway({ gatewayId })`, `stopAppsGateway({ gatewayId })`, `setAppsGatewayOnQuit({ gatewayId, onQuit?: "stop" | "leave" })` and `removeOwnedAppsGateway({ gatewayId })`. `tail` is the last 40 lines of `gateway.log` with secret values replaced. `events` is the last 10. The two that change the list answer the gateway list and the API keys, so the page shows a key that was removed as gone without a reload.
- Produces: `AppsGatewayStatus` gains `{ detail?: string; state: "starting" | "stopped" | "crashed" }`, and `ownedAppsGatewayStatus(process, httpStatus): AppsGatewayStatus`: when the HTTP read says `unreachable` and the process is starting, stopped or crashed, the answer is the process state. Every other case is the HTTP answer.

- [ ] Failing tests: the merge, case by case. Over the web RPC, `getAppsGatewayProcess` for a remote gateway is refused with "This gateway is not run by LLM Router." `startAppsGateway` on a gateway that is `owned-elsewhere` is refused and names the other process's pid. A secret's value in the log is not in the answer.
- [ ] Implement. Both status handlers look the record up by its address and merge when it is owned. In `apps-gateway.tsx`, only make the two places compile and read sensibly for the new states (`starting` is not a danger badge). The section itself is Task 3.3.
- [ ] Run the files, `npm run test:architecture`, `npm run typecheck`. Commit.

### Task 3.3: the Process section

**Files:** Create `packages/ui/src/pages/home/components/apps-gateway-process.tsx`, `packages/ui/src/pages/home/shared/apps-gateway-process.ts`. Modify `components/apps-gateway.tsx` (the sections of the selected gateway, 281-327; the badge), `shared/apps-gateway.ts` (`appsGatewayBadge`, 72-76). Tests `packages/ui/test/component/apps-gateway-process.test.tsx`, `packages/ui/test/unit/apps-gateway-process.test.ts`.

- [ ] Failing tests: the section shows for an owned gateway only. Its lines for each state, as text: running with the pid and since when, starting, stopped, crashed with the exit and when the next try is, owned by another LLM Router with that pid and no Start or Stop, not offered on Windows. The count of restarts. The log tail in a scrollable, focusable region. The line "The gateway's loopback guard is off, because its sign-in provider or its upstream is on this machine." when `loopbackAllowed`. On macOS the line that Anthropic supports the gateway there for development only. The badge reads "Starting", "Stopped" or "Crashed" for those states. Start and Stop are disabled while one is in flight, and a failure shows in the section. A select "When LLM Router quits" with three choices: follow LLM Router (stop with the desktop app, keep running under a server), always stop, always keep running. The last 10 events, each with its time, who and outcome. Remove, for an owned gateway, first shows what it deletes (the process, its config, its secrets, the key made for it and its folder) and asks to confirm.
- [ ] Implement. The section reads on mount, on "Check again" and after its own Start or Stop. No polling, as on the rest of the page.
- [ ] Run both files, then `npm run test:ui`. Commit.

## PR 4: the first-run form and the wiring

Branch `feat/apps-gateway-first-run`.

### Task 4.1: creating an owned gateway in one action

**Files:** Create `supervisor/create.ts`. Modify `packages/core/src/config/config.ts` (beside `addAppsGateway`, 459-480), the seven RPC places. Test `packages/core/test/unit/agents/claude-apps-gateway-create.test.mjs`.

**Interfaces:**
- Produces: `checkOwnedAppsGatewayDraft(draft): Promise<{ binary?: { path: string; version: string }; check?: { ok: boolean; output: string }; problems: string[] }>`. It finds the binary, reads its version with the gateway's own environment, refuses a port that LLM Router uses (`gateway.port`, `gateway.corePort`, the web port, `proxy.port`), that another owned gateway uses or that accepts a connection, refuses an address a listed gateway already has, renders the draft and, when `claude gateway --help` lists `--check`, runs `--check config`. The check fails on an undefined `${VAR}`, so its environment holds the draft's secrets and a throwaway signing secret, and its output has those values replaced before it is answered. It writes nothing outside a temp folder. When the flag is absent, `check` is absent and the form says the file was not checked.
- Produces: `createOwnedAppsGateway(draft): Promise<{ apiKeys: ApiKeyConfig[]; gateways: ManagedAppsGateway[] }>`, with `draft = { adminGroups: string[]; clientId; clientSecret; issuer; name; port; postgresUrl; upstream: { kind: "llmr" } | { apiKey: string; kind: "anthropic" } }`. The record's `url` is `http://127.0.0.1:<port>`, which `normalizeClaudeAppsGatewayUrl` accepts. `localhost` and `127.0.0.1` are two addresses to that rule, so the form's problem line for a taken address compares the port of every listed loopback gateway.

Order, and each step is undone when a later one fails: the secrets (client secret, Postgres address, a generated signing secret, and for `anthropic` the upstream key); for the `llmr` upstream a new API key with `trustedForwarder: true`, named "Apps gateway <name>", written with `updatePersistedApiKeys` as the Claude App flow writes its key (`agents/claude-app/gateway-service.ts:320-325, 134`), its id kept as the record's `forwarderKeyId` and its value stored nowhere else; version 1; the record; the `create` event; then the supervisor's start. LLM Router accepts the new key within a second with no restart. A start that fails leaves the gateway listed as crashed with the reason. It is not undone, because the record is whole.

- [ ] Failing tests: a good draft leaves one record, one version, the secrets and, for `llmr`, one trusted-forwarder key whose id is on the record and whose value is in no secret. A failure injected at each of the four writes leaves no secret, key, version or record. A draft whose port is LLM Router's own is a problem line and nothing is written. An issuer that is not `https` and not loopback is a problem line. A second owned gateway on the first one's port is a problem line, and so is a remote record on that port of this machine. The check's answer holds no secret value. The tests that run the fake binary for `--version`, `--help` and `--check` are skipped on Windows.
- [ ] Implement.
- [ ] Run the file. Commit.

### Task 4.2: the form

**Files:** Modify `packages/ui/src/pages/home/components/apps-gateway.tsx` (the add form, 226-242). Create `components/apps-gateway-first-run.tsx`, `shared/apps-gateway-first-run.ts`. Tests `packages/ui/test/component/apps-gateway-first-run.test.tsx`, `packages/ui/test/unit/apps-gateway-first-run.test.ts`.

- [ ] Failing tests: the add form asks first which kind, "One that is already running" or "One that LLM Router runs". On Windows the second is absent, with one line saying why. The fields of the second: name, port, issuer, client id, client secret, Postgres address, admin groups, upstream. The upstream default is "This LLM Router", with the line "LLM Router creates a key for this gateway and trusts the user it names on each request. Use that key for nothing else." A draft's problems show beside the form and Create is disabled until a check passed. The check's output shows as the gateway wrote it. Secret fields are password inputs and are cleared after Create.
- [ ] Implement. The existing two-field form is the first kind, unchanged.
- [ ] Run both files, then `npm run test:ui`. Commit.

### Task 4.3: an owned gateway that forwards here is not a provider here

**Files:** Modify `packages/core/src/agents/local-providers/claude-apps-gateway.ts` (`importClaudeAppsGatewayProvider`, 34-74). Test `packages/core/test/unit/agents/local-agent-provider-claude-apps-gateway.test.mjs`.

- [ ] Failing test: importing as a provider an owned gateway whose active version has an `llmr` upstream is refused with "This gateway sends its requests to this LLM Router, so it cannot also be one of its providers." A remote gateway and an owned one with an `anthropic` upstream import as today.
- [ ] Implement. Run the file. Commit.

### Task 4.4: the guide and the proof

**Files:** Modify `docs/src/content/docs/en/guides/claude-apps-gateway.md` (a section "Run a gateway from LLM Router").

- [ ] The guide: what LLM Router needs (a `claude` binary, a Postgres address, an OIDC client), what the form does, what "This LLM Router" as the upstream creates, where the files are, what happens when LLM Router quits in each mode, that macOS is for development, that Windows is not offered, and that a change to the config waits for a later release.
- [ ] Proof on the harness's Postgres and Dex with a scratch home, real files hashed before and after. Steps:
  1. Measure first: an owned gateway with an `llmr` upstream on `127.0.0.1`, started without `CLAUDE_GATEWAY_ALLOW_LOOPBACK`. If requests reach LLM Router, P-6 sets the variable for a loopback issuer only, and the code and this plan are corrected before the PR opens.
  2. Create a gateway from the form in a browser over `llmr serve`. It reaches Ready. Sign in by the device flow, send one request, and see it under the mock user in People.
  3. Kill the gateway process. The Process section shows the restart, and the gateway is Ready again.
  4. Start a second `llmr serve` on the same home and another port. Its page shows the gateway as run by the other process, with no Start or Stop, and the RPC refuses a start.
  5. Stop the first `llmr serve`. The gateway keeps answering. Start it again: the same pid is adopted.
  6. Remove the gateway. No process, no `stateDir`, no secret, no key.
  7. The same form in the desktop app, once: quitting the app stops the gateway. Time the quit with a stream in flight, and read how the update install path behaves when the quit waits. What cannot be run is written down as not checked.
- [ ] A browser check of the form and the Process section at 1366 and 390 wide, light and dark.
- [ ] Write the proof report beside the prototype. Commit the guide.

---

## Not in this plan

- Editing an owned gateway's config, versions beyond 1, the canary, the trial boot and rollback: phase 5.
- The Activity section: phase 4b. This plan only makes sure the log it will read survives.
- A supervisor beside a gateway on another machine, and the row per supervisor: phase 6.
- An owned gateway in the Docker image. The image has no `claude` binary (decision O-2): phase 7.
- A listen address other than loopback, upstreams other than the two in P-4, and the raw passthrough block: phase 5.
- Running Postgres or the identity provider.
- F-GATEWAY-5 (a second process that calls `start` stops the first one's own gateway once) is about LLM Router's internal gateway and stays in its batch. The proof's step 4 will meet it: run the second `llmr serve` with `--no-gateway` if it gets in the way, and say so in the report.

## Self-review

- Every line of the spec's build-order row for 4a has a task: the supervisor module (2.1 to 2.5), boot, restart and the last good file (2.4), the Process section (3.3), the first-run flow (4.1, 4.2), the one-action wiring (4.1, 4.3), and its three proofs (4.4, steps 3, 4 and the hashes).
- Where this plan departs from the spec's text, the departure is a pick: P-1 (the marker), P-2 (the log), P-5 (the signing secret). P-9 is a reading of decision O-7 and needs his word as such. The spec is corrected in the commit that records his word on them.
- The spec's "who may change a gateway" asks that a start or stop that can hurt other people be recorded. This plan records each one. It does not yet require a signed-in admin for them: the spec sets that bar for a publish, which is phase 5.
- Open in the spec's own words and not settled here: whether a remote supervisor reuses the ownership row. It runs on a machine with no `config.sqlite` of LLM Router's, so phase 6 will need a file there after all, or a small database of its own.

## Audit

Run on 2026-12-03 UTC, see the paragraph at the top. Not applied, with the reason: none. Two findings were applied in a smaller form than the audit proposed. The log tail hides each secret's value and the password inside a secret that is a URL, and nothing broader, because whether the gateway ever logs a secret was not seen. The port for a test is picked by listening on 0 and closing, with a second pick on a clash, and the fake does not report a port of its own.
