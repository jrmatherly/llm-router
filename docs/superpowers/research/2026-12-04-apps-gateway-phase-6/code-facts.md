# Phase 6 code facts

Read at `main` `f52d96e3` on 2026-12-04 UTC. Every item is "read" unless marked "run". Nothing was run but `grep`, `wc` and file reads: no test suite, no `llmr`, no `claude`, no build. Paths are under `packages/core/src/` unless they start with `packages/`, `docs/`, `build/`, `docker/`, `scripts/` or `tests/`. `sup/` is `agents/claude-apps-gateway/supervisor/`. "Spec" is `docs/superpowers/specs/2026-11-24-claude-apps-gateway-management.md`.

Not read: `sup/create.ts` past what is cited, `status.ts` past `ownedAppsGatewayStatus` and `readAppsGatewayVersion`, `admin-api.ts`, `admin-sessions.ts`, `session-store.ts` past `normalizeClaudeAppsGatewayUrl`, `packages/ui/src/pages/home/components/apps-gateway-config.tsx` and `apps-gateway-process.tsx` bodies (their shape is taken from the phase 5 plan's "PR 4 as built", not re-read), `AppsGatewayStatusSection`'s `remote` branch, the `quitApp` handler (`web/management-server.ts:548`), `build/docker-image.mjs`, `build/docker-compose.mjs`, the root `docker-compose.yml` beyond what `tests/architecture/dockerfile.test.mjs` pins, `runtime/app-paths.ts`.

## 1. The supervisor module, and what touches the store

### Exports per file

| File | Exports (read) |
|---|---|
| `sup/supervisor.ts` | types `AppsGatewaySupervisorTimings` (:38), `AppsGatewayPublishHandle` (:57), `AppsGatewayStartable` (:63), `AppsGatewaySwapResult` (:66), `AppsGatewaySupervisor` (:71); `defaultAppsGatewayTimings` (:86); `appsGatewayStopWaitMs` (:112), `readUnwatchedAppsGateway` (:128), `portAccepts` (:148), `readAppsGatewaySecrets` (:173), `waitForAppsGatewayIdentity` (:189), `waitForAppsGatewayReady` (:205), `endAppsGateway` (:225), `createAppsGatewaySupervisor(gateway: OwnedAppsGateway, { timings? })` (:253) |
| `sup/gateway-process.ts` | type `OwnedAppsGateway` (:27), `appsGatewayLogCapBytes = 8 MiB` (:34), type `AppsGatewayFiles` (:37), `appsGatewayFiles(dir)` (:39), `appsGatewayEnv` (:43), `findAppsGatewayBinary` (:72), `appsGatewayBinaryMissing` (:82), `spawnAppsGateway` (:86), `trimAppsGatewayLog` (:103), `hideAppsGatewaySecrets` (:135), `readAppsGatewayLogEvents` (:213), `readAppsGatewaySignIns` (:241), `readAppsGatewayLogTail` (:262), `appsGatewayFailureLines` (:270) |
| `sup/trial.ts` | type `AppsGatewayTrialResult` (:27), `freeLoopbackPort()` (:30), `endAppsGatewayTrials(stateDir, timings)` (:43), `trialAppsGateway(gateway, version, secrets, { timings? })` (:51) |
| `sup/publish.ts` | types `AppsGatewayPublisher` (:48), `AppsGatewayPublishRequest` (:49); `preflightAppsGatewayVersion(gateway, document, limitMs?)` (:70), `publishAppsGatewayVersion(gatewayId, request, resolvePublisher)` (:104), `rollbackAppsGatewayVersion(gatewayId, { draftUpdatedAt?, number }, resolvePublisher)` (:114). `runPublish` (:148), `checkFromOutside` (:249), `documentHash` (:64) are private. |
| `sup/publisher.ts` | `resolveAppsGatewayPublisher(target, gateway, process)` (:10) |
| `sup/registry.ts` | `setAppsGatewaySupervisorTimings` (:69), `markAppsGatewayHostRunning` (:122), `startOwnedAppsGateways` (:127), `stopOwnedAppsGateways({ desktop })` (:138), `superviseAppsGateway` (:158), `publishThroughAppsGatewaySupervisor` (:178), `haltAppsGateway` (:198), `appsGatewayProcessSnapshot` (:207), `readListedAppsGatewayStatus` (:215), `deleteOwnedAppsGateway` (:234), RPC entries `readAppsGatewayProcess` (:300), `readAppsGatewayActivity` (:313), `startAppsGatewayProcess` (:324), `stopAppsGatewayProcess` (:329), `readAppsGatewayVersionList` (:356), `saveAppsGatewayDraftRecord` (:365), `discardAppsGatewayDraftRecord` (:374), `checkAppsGatewayDraftRecord` (:379), `publishAppsGatewayDraftRecord` (:386), `copyAppsGatewayVersionRecord` (:393), `rollbackAppsGatewayRecord` (:398), `exportAppsGatewayVersionRecord` (:404), `removeOwnedAppsGatewayRecord` (:414) |
| `sup/ownership.ts` | types `Marker` (:5, `{ drainSeconds?, gatewayPid?, gatewayStart?, ownerPid, ownerStart, version? }`), `ClaimResult` (:6); `claimAppsGateway` (:41), `recordAppsGatewaySpawn` (:67), `recordAppsGatewayProcess` (:75), `recordAppsGatewayVersionNumber` (:81), `releaseAppsGateway` (:88), `readAppsGatewayOwner` (:96) |
| `sup/process-identity.ts` | type `ProcessIdentity` (:4), `parseProcStatStart` (:12), `readProcessIdentity` (:51), `isSameProcess` (:66), `isGatewayProcess` (:70), `findGatewayProcesses` (:85) |
| `sup/document.ts` | `pickAppsGatewayDocument` (:6), type `AppsGatewayRenderOptions = { llmrBaseUrl?; port? }` (:37), `renderAppsGatewayConfig` (:44), `appsGatewayVersionSha256` (:164), `appsGatewayDocumentNeedsLoopback` (:169) |
| `sup/versions.ts` | `appsGatewaySecretRef` (:35), `newAppsGatewaySecretRef` (:40), `writeAppsGatewayVersion` (:61), `readActiveAppsGatewayVersion` (:128), `readAppsGatewayDraft` (:135), `readAppsGatewayVersion` (:139), `listAppsGatewayVersions` (:145), `saveAppsGatewayDraft` (:174), `discardAppsGatewayDraft` (:229), `copyAppsGatewayVersionToDraft` (:234), `markAppsGatewayCandidate` (:241), `promoteAppsGatewayVersion` (:246), `activateAppsGatewayDraft` (:252), `failAppsGatewayVersion` (:257), `returnAppsGatewayDraft` (:262), `recordAppsGatewayBinaryVersion` (:267), `readAppsGatewayCandidateNumber` (:272), `deleteAppsGatewaySecrets` (:276), `deleteAppsGatewayData` (:280), `recordAppsGatewayEvent` (:284), `readAppsGatewayEvents` (:316) |
| `sup/create.ts` | `runAppsGatewayCommand` (:134), `checkOwnedAppsGatewayDraft` (:158), `createOwnedAppsGateway` (:211), type `OwnedAppsGatewayCreateStep` (:18) |

### Where each file touches LLM Router's store, secrets, ownership row, events or own address

| File:line | Touch | What |
|---|---|---|
| `sup/supervisor.ts:33-34` | imports | `loadAppConfig` (config), `loadPersistedApiKeys`, `loadPersistedSecret` (repository) |
| `sup/supervisor.ts:129,135` | ownership row, versions | `readUnwatchedAppsGateway`: `readAppsGatewayOwner`, `readActiveAppsGatewayVersion` |
| `sup/supervisor.ts:180-182` | secrets, api_keys | `readAppsGatewaySecrets`: `loadPersistedApiKeys()` for the marker `"forwarder-key"`, `loadPersistedSecret(ref)` for the rest |
| `sup/supervisor.ts:292-294` | events | `record()` → `recordAppsGatewayEvent` |
| `sup/supervisor.ts:350` | ownership | `adopt` → `recordAppsGatewayProcess` |
| `sup/supervisor.ts:371` | own address | `prepareSpawn`: `publicGatewayEndpoint(await loadAppConfig())` for an `llmr` upstream |
| `sup/supervisor.ts:373` | secrets | `prepareSpawn` → `readAppsGatewaySecrets` |
| `sup/supervisor.ts:393,421` | ownership | `spawnGateway` → `recordAppsGatewaySpawn`, `recordAppsGatewayProcess` |
| `sup/supervisor.ts:455,462,466-467,471,479` | ownership, versions, events | `runStart`: `claimAppsGateway`, `readActiveAppsGatewayVersion`, `readAppsGatewayCandidateNumber`, `returnAppsGatewayDraft`, `record` |
| `sup/supervisor.ts:494,504,510,515` | ownership, events | `runStop`: `readAppsGatewayOwner`, `claimAppsGateway`, `releaseAppsGateway`, `record` |
| `sup/supervisor.ts:532,571-572` | ownership, versions | `swap` reads the marker's drain; `recover` reads the marker and the active version |
| `sup/supervisor.ts:592,600-601,604` | ownership, versions | `takeForPublish`: claim, candidate number, return to draft, active version |
| `sup/supervisor.ts:641` | ownership | `publish()`'s finally → `releaseAppsGateway` |
| `sup/trial.ts:70` | own address | `publicGatewayEndpoint(await loadAppConfig())` |
| `sup/ownership.ts:2,43,58,89,97` | runtime_state | every function goes through `updatePersistedRuntimeState` / `loadPersistedRuntimeState` with key `apps-gateway:<id>` (:9-11) |
| `sup/publish.ts:77,79` | own address, secrets | preflight: `publicGatewayEndpoint`, `readAppsGatewaySecrets` |
| `sup/publish.ts:96` | the gateway's own address | `readLiveAppsGatewayVersion(gateway.url)` |
| `sup/publish.ts:120-128,154-246` | versions, events, ownership | every `versions.ts` state function, `recordAppsGatewayEvent` (:169), `recordAppsGatewayVersionNumber` (:186) |
| `sup/publish.ts:249-268` | the gateway's address | `checkFromOutside` asks `gateway.url` with the publisher's bearer |
| `sup/publisher.ts:27,30-35` | gateway status, versions, local log | `readAppsGatewayStatus(gateway.url)`, `readActiveAppsGatewayVersion`, `readAppsGatewayVersion`, `readAppsGatewaySignIns(gateway.stateDir, …)` |
| `sup/registry.ts:32,104-108` | app config | `ownedRecord` → `listedAppsGateway`; refuses with "This gateway is not run by LLM Router." for a remote record. Every version RPC entry goes through it. |
| `sup/registry.ts:141,219,292,409,417` | app config, own address | `loadAppConfig`, `publicGatewayEndpoint` |
| `sup/registry.ts:250-259` | session, api_keys, all gateway data, record | `deleteOwnedAppsGateway` |
| `sup/versions.ts:3-17` | repository | every function is a thin wrapper over a `config-repository.ts` export |
| `sup/create.ts:12-13,127,187,229-258` | config, secrets, api_keys, own address | the create |
| `sup/gateway-process.ts`, `sup/process-identity.ts`, `sup/document.ts` | none | no import of `config/*` (read: imports at `gateway-process.ts:1-25`, `process-identity.ts:1-2`, `document.ts:1-3`) |

### Which functions need the database and which are pure process control

| Needs the database (directly or through a call) | Pure process control or pure function |
|---|---|
| `supervisor.ts`: `readUnwatchedAppsGateway`, `readAppsGatewaySecrets`, and inside `createAppsGatewaySupervisor` the closures `record`, `adopt`, `prepareSpawn` (secrets, `loadAppConfig`), `spawnGateway` (marker), `runStart`, `runStop`, `swap`, `trial` (via `prepareSpawn`), `recover`, `takeForPublish`, `publish`'s release | `supervisor.ts`: `appsGatewayStopWaitMs`, `portAccepts`, `answers`, `waitForAppsGatewayIdentity`, `waitForAppsGatewayReady`, `endAppsGateway`, `every`; closures `setState`, `liveGateways`, `watch`, `unwatch`, `gone`, `scheduleRestart`, `enqueue`, `begin`, `cancelRestart`, `markedDrain`, `vouches` |
| `trial.ts`: `trialAppsGateway` only for `loadAppConfig` at :70 (the `llmr` base URL) | `trial.ts`: `freeLoopbackPort`, `endAppsGatewayTrials`; the rest of `trialAppsGateway` |
| `publish.ts`: all three exports | — |
| `publisher.ts`: `resolveAppsGatewayPublisher` | — |
| `registry.ts`: every export but `setAppsGatewaySupervisorTimings` and `markAppsGatewayHostRunning` | `registry.ts`: those two |
| `ownership.ts`: every export | `ownership.ts`: `parseMarker`, `isOwner` (private); `thisProcess` reads process identity only |
| — | `process-identity.ts`: all; `gateway-process.ts`: all; `document.ts`: all |

The closures of `createAppsGatewaySupervisor` share `held`, `state`, `generation`, `restartTimer` and the queue (`:260-273`), so the store calls cannot be lifted out without passing those in or injecting the store. There is no injection point today: the store functions are module imports.

### What a "version source" would have to offer for `supervisor.ts` and `publish.ts` to run unchanged

Calls `supervisor.ts` makes today, by name: `claimAppsGateway`, `readAppsGatewayOwner`, `recordAppsGatewayProcess`, `recordAppsGatewaySpawn`, `releaseAppsGateway` (ownership); `readActiveAppsGatewayVersion`, `readAppsGatewayCandidateNumber`, `returnAppsGatewayDraft`, `recordAppsGatewayEvent` (versions); `loadAppConfig` → `publicGatewayEndpoint` (LLMR's address); `loadPersistedApiKeys` (the forwarding key by `gateway.forwarderKeyId`), `loadPersistedSecret` (secret values by ref); plus `endAppsGatewayTrials`, `trialAppsGateway` (which itself calls `loadAppConfig`).

Calls `publish.ts` makes beyond those: `readAppsGatewayVersion`, `readAppsGatewayDraft`, `copyAppsGatewayVersionToDraft`, `markAppsGatewayCandidate`, `promoteAppsGatewayVersion`, `activateAppsGatewayDraft`, `failAppsGatewayVersion`, `recordAppsGatewayBinaryVersion`, `recordAppsGatewayVersionNumber`, `publishThroughAppsGatewaySupervisor` (registry), `readAppsGatewaySecrets`, `runAppsGatewayCommand` (runs a local `claude`), `readLiveAppsGatewayVersion`, `gatewayRequest` (the checks).

So a source has five groups: (a) the active version `{ document, number, sha256 }`, (b) the candidate number and its return to draft, (c) the state changes `mark/promote/activate/fail/return`, (d) secret values by `${VAR}` name and the forwarding key, (e) LLM Router's base URL for an `llmr` upstream. Ownership (the marker) and events are a sixth and seventh. `publish.ts` cannot run unchanged on another machine whatever the source offers: its act calls `handle.trial` and `handle.swap` synchronously and answers the outcome in the same RPC (`publish.ts:198-232`), while the spec's remote path has a candidate that waits for a supervisor's claim and a verdict reported later. See Traps.

## 2. The store

All in `config/config-repository.ts`, one `ConfigRepository` over `APP_CONFIG_DB_FILE` (`:455`, `config/constants.ts:14`: `<CONFIGDIR>/config.sqlite`). better-sqlite3 is imported statically (`storage/sqlite-native.ts:1`); the database opens lazily on the first call (`getDatabase` `:421-430`), which runs `createSchema` and the migrations (`:432-452`). Pragmas: WAL, `synchronous = NORMAL`, `busy_timeout = 5000` (`:1317-1321`).

### Tables

| Table | Schema (`createSchema` `:575-701`) | Indexes |
|---|---|---|
| `secrets` | `ref TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL` (`:595-599`) | PK |
| `apps_gateway_versions` | `gateway_id, number, document_json, sha256, author, note, created_at, state`, `PRIMARY KEY (gateway_id, number)` (`:601-611`), plus `updated_at`, `binary_version`, `failure_json` added as TEXT (`:698`) | `apps_gateway_versions_one_draft_idx`, `_one_candidate_idx`, `_one_active_idx`: partial UNIQUE on `gateway_id` where `state` is `draft`, `candidate`, `active` (`:623-625`) |
| `apps_gateway_events` | `id INTEGER PRIMARY KEY, gateway_id, at, actor_json, action, version INTEGER, outcome` (`:613-621`), plus `basis`, `detail` TEXT (`:699`) | `apps_gateway_events_gateway_idx (gateway_id, id)` (`:622`) |
| `runtime_state` (the ownership row) | `key TEXT PRIMARY KEY, value_json TEXT NOT NULL, updated_at TEXT NOT NULL` (`:633-637`) | PK |

No CHECK on `state` or `action`. No table for supervisors, tokens or leases.

### Functions over them

- Secrets: `readSecret`, `replaceSecret` (upsert, refuses empty ref or value), `deleteSecret`, `deleteSecretsWithPrefix` (`:178-209`); exported as `loadPersistedSecret`, `replacePersistedSecret`, `deletePersistedSecret`, `deletePersistedSecretsWithPrefix` (`:493-507`).
- Versions: `insertAppsGatewayVersion` (`:212`), `readAppsGatewayVersionInState` (`:223`, highest number in that state), `readAppsGatewayVersion` (`:235`), `listAppsGatewayVersions` (`:241`, newest first), `saveAppsGatewayDraft(draft, secretPrefix)` (`:249`: refuses while a candidate exists, checks the loaded `updatedAt`, inserts new secrets with plain `INSERT`, updates or replaces the draft row, sweeps), `discardAppsGatewayDraft` (`:281`), `changeAppsGatewayVersionState(gatewayId, number, change, secretPrefix)` (`:292`, transitions `draft→active|candidate` with `updatedAt`, `candidate→active|draft`, `candidate→failed` with `failureJson`; a move to active sets every old active to `superseded`; sweeps), `setAppsGatewayVersionBinary` (`:316`).
- Events: `insertAppsGatewayEvent` (`:323`), `listAppsGatewayEvents(gatewayId, limit)` (`:332`, newest first), `deleteAppsGatewayData(gatewayId, secretPrefix)` (`:354`: versions, prefixed secrets, events but `remove`).
- Runtime state: `readRuntimeState`, `replaceRuntimeState`, `updateRuntimeState(key, update)` (`:143-170`; the update runs inside `BEGIN IMMEDIATE`, must be synchronous, a returned Promise throws, `undefined` deletes the row), `deleteRuntimeState` (`:172`).
- The sweep `sweepAppsGatewaySecrets` (`:752-771`) deletes every `apps-gateway-secret:<id>:` ref that no stored version of that gateway names; it does nothing when there is no version or one does not parse.
- `runTransaction(database, operation)` (`:1298-1311`): `BEGIN IMMEDIATE`, the synchronous `operation()`, `COMMIT`, `ROLLBACK` on throw. Synchronous; no await is possible inside.
- Times: `sameTime` compares `Date.parse` (`:779`); `nextUpdatedAt` never repeats a millisecond (`:784`).

### Version states and who moves them

`draft`, `candidate`, `active`, `superseded`, `failed` (`contracts/app.ts:1930`, set at `sup/versions.ts:76`).

| Move | Function | Called from |
|---|---|---|
| (insert) `active`, number 1 | `writeAppsGatewayVersion` (`versions.ts:61-74`) | `create.ts:256` |
| (insert/update) `draft` | `saveAppsGatewayDraft` (`versions.ts:174`), `copyAppsGatewayVersionToDraft` (`:234`, `loaded: "replace"`) | `registry.ts:368,395`, `publish.ts:128` |
| `draft → candidate` | `markAppsGatewayCandidate` (`:241`) | `publish.ts:192` |
| `draft → active` (same bytes) | `activateAppsGatewayDraft` (`:252`) | `publish.ts:182` |
| `candidate → active` | `promoteAppsGatewayVersion` (`:246`) | `publish.ts:216` |
| `candidate → failed` | `failAppsGatewayVersion` (`:257`) | `publish.ts:208,225` |
| `candidate → draft` | `returnAppsGatewayDraft` (`:262`) | `publish.ts:204,230,237`; `supervisor.ts:467,601` (a candidate left by a kill) |
| `active → superseded` | inside `changeAppsGatewayVersionState` (`config-repository.ts:304-308`) | any move to active |

### Event actions and columns

- Actions: `create | start | stop | restart | adopt | remove | publish | rollback` (`contracts/app.ts:1992`, set at `sup/versions.ts:296`). A row with any other action is skipped on read with a console warning (`versions.ts:321-325`). No `claim`, `verdict`, `cancel` or `lease`.
- `actor_json`: `AppsGatewayActor = { email?; kind: "person"; sub? } | { kind: "operator" } | { kind: "supervisor" }` (`contracts/app.ts:1988`). A supervisor has no name.
- `basis`: `AppsGatewayPublishBasis = "admin" | "gateway-down" | "no-admin-group" | "sign-in-failing"` (`contracts/app.ts:1965`); an unknown basis skips the row (`versions.ts:297,321`).
- `detail`: free text; publish writes JSON `AppsGatewayPublishDetail = { document: <64 hex>; result: "published" | "failed" | "outage" | "fault" }` (`contracts/app.ts:1966`, `publish.ts:174`).
- `version`: nullable integer.

### Adding a nullable column or a table

- Table: `CREATE TABLE IF NOT EXISTS` (and its indexes) inside the one `database.exec` of `createSchema` (`:576-693`).
- Column: `addTextColumns(database, table, columns)` (`:703-708`) reads `PRAGMA table_info(<table>)` and runs `ALTER TABLE … ADD COLUMN <c> TEXT` for each missing one; it is called inside the `runTransaction` at `:694-700`, beside the older `trusted_forwarder` check (`:695-697`). A non-TEXT column needs its own `ALTER` as `trusted_forwarder` has.
- One-time data migrations are recorded by id in `config_schema_migrations` (`:627-631`; ids `:67-70`).

## 3. The gateway record

- Type, `contracts/app.ts:1908-1916`:
  ```ts
  export type ManagedAppsGateway = {
    adminKey?: { access: AppsGatewayAdminKeyAccess; keyRef: string };
    id: string; name: string; url: string;
  } & ({ mode: "remote" } | { binaryPath?: string; forwarderKeyId?: string; mode: "owned"; onQuit?: "stop" | "leave"; stateDir: string });
  ```
  `OwnedAppsGateway = Extract<ManagedAppsGateway, { mode: "owned" }>` (`sup/gateway-process.ts:27`). A remote record has `id`, `name`, `url`, optional `adminKey`, and nothing else.
- Parser `parseAppsGateways` (`config/config.ts:712-734`): needs string `id`, `name`, `url`; trims; `url` through `normalizeClaudeAppsGatewayUrl`, which accepts `https:`, or `http:` only on a loopback host, and keeps the origin (`session-store.ts:39-51`); drops a later entry whose id or url repeats. `withAppsGatewayMode` (`:675-681`): `mode` missing or `"remote"` → remote; `"owned"` → `parseOwnedAppsGateway` (`:684-698`): id must be a lower-case UUID, `stateDir` must equal `appsGatewayStateDir(id)` (`<DATADIR>/apps-gateways/<id>`, `:656-662`), `binaryPath`/`forwarderKeyId` non-empty strings, `onQuit` `stop|leave`. Any other `mode` drops the entry. A stored `activeVersion` is dropped on the next write (`:610-617`).
- Remote add: `addAppsGateway(draft)` (`:461-469`) writes `{ id: randomUUID(), mode: "remote", name, url }`. Owned add: `addOwnedAppsGateway` (`:472-476`). Both refuse an address already listed (`:485-487`).
- Remote remove: `removeAppsGateway(id, { refuseOwned: true })` over RPC (`web/management-server.ts:567`); it deletes the record and its admin-key secret only (`config.ts:499-517`). It deletes no versions, events or `apps-gateway-secret:` refs.
- Where "owned" is decided: the record's `mode` (`config.ts:676-680`); in the registry by `isOwned` (`sup/registry.ts:82-84`) and `ownedRecord` (`:104-108`); `startOwnedAppsGateways` filters on it (`:129`); `readListedAppsGatewayStatus` maps an unreachable owned gateway to its process state (`:215-221`, `status.ts:57-63`).
- On the page (`packages/ui/src/pages/home/components/apps-gateway.tsx`): Remove in the header only for remote (`:340-345`); `AppsGatewayStatusSection remote={…}` (`:347`); Process, Config and Activity panels only for owned (`:348-373`); Signed in, Admin key and the admin sections for both (`:374-404`).

## 4. The render, the environment and secret values

- `renderAppsGatewayConfig(document, { llmrBaseUrl?, port? })` → `{ envNames, yaml }` (`sup/document.ts:44-125`). It refuses a non-loopback `listen.host` (`:53-55`), writes `public_url` as `http://<listen.host>:<listen.port>` (`:99`) with `port` overriding only `listen.port` (`:98`), refuses `drainSeconds` outside 1..120 (`:57-59`), writes `extra` as `"<key>": <JSON>` lines and refuses typed keys and `${` (`:133-154`).
- `${VAR}` names (`:68-93`, `:103,112,115,80,86`): `APPS_GATEWAY_OIDC_CLIENT_SECRET`, `APPS_GATEWAY_POSTGRES_URL`, `APPS_GATEWAY_JWT_SECRET_<n>` from 1 (a block list), and `APPS_GATEWAY_FORWARDER_KEY` (llmr upstream, mapped to the marker `"forwarder-key"`) or `APPS_GATEWAY_UPSTREAM_API_KEY` (anthropic). `envNames` maps each name to its secret ref.
- LLM Router's address for an `llmr` upstream: `base_url` = `options.llmrBaseUrl` (`:78`), which every caller sets to `publicGatewayEndpoint(await loadAppConfig())` (`supervisor.ts:371`, `trial.ts:70`, `publish.ts:77`, `registry.ts:292,409`, `create.ts:127,187`). `publicGatewayEndpoint` (`gateway/existing-gateway-probe.ts:91-94`) is `config.gateway.host` with `0.0.0.0` → `127.0.0.1` and `::` → `::1` (`:275-283`), and `config.gateway.port`. It is an address of the LLMR machine, not one another machine can reach unless `gateway.host` is set to one.
- `sha256` = `appsGatewayVersionSha256(document)` = SHA-256 of the YAML rendered with `llmrBaseUrl: "http://llmr.invalid"` (`document.ts:40,164-167`). The publish's "same bytes" is a different hash, `documentHash` = SHA-256 of `JSON.stringify(pickAppsGatewayDocument(document))` (`publish.ts:64-66`).
- `appsGatewayEnv(files, secrets, base, { drainMs?, loopback })` (`gateway-process.ts:43-60`): starts from the secret values, copies `PATH`, `HTTPS_PROXY`, `HTTP_PROXY`, `NO_PROXY` from `base` (`:29,50-52`), sets `CLAUDE_GATEWAY_DRAIN_TIMEOUT_MS` when `drainMs` is given, `CLAUDE_GATEWAY_ALLOW_LOOPBACK=1` when `loopback`, then `CLAUDE_CONFIG_DIR`, `CLAUDE_GATEWAY_LOG_FORMAT=json`, `HOME` last. No cloud SDK variables pass (the spec's list names them, `spec:209`).
- `appsGatewayDocumentNeedsLoopback` is true when the issuer or the llmr base URL is loopback (`document.ts:169-172`).

Every place a secret value is read (all from LLM Router's own `config.sqlite`):

| File:line | Read |
|---|---|
| `sup/supervisor.ts:180-182` | `readAppsGatewaySecrets`: `loadPersistedApiKeys()` for the forwarding key, `loadPersistedSecret(ref)` for the rest |
| `sup/supervisor.ts:373` | `prepareSpawn`, every start, swap and trial |
| `sup/publish.ts:79` | preflight, for `--check config` |
| `sup/registry.ts:293` | `appsGatewaySecretsToHide`, to hide values in the Process tail and Activity |
| `config/config.ts:583-586` | `readAppsGatewayAdminKey` (admin key, not a document secret) |
| `sup/create.ts:195-196,240` | the create's check and write (values from the form) |
| `sup/versions.ts:169,182-205` + `config-repository.ts:260-263` | a draft save writes given values and a generated rotation secret into `secrets` |

The `values` from `prepareSpawn` also feed `appsGatewayFailureLines` to hide them (`supervisor.ts:430`, `trial.ts:66`).

## 5. The servers

- `startWebManagementServer(options)` (`web/management-server.ts:188-250`): `assertWebManagementStartAllowed` (`:192`, `:257-266`) refuses a host not in `loopbackWebCorsHosts` (`:880`: `localhost`, `127.0.0.1`, `::1`, `0:0:0:0:0:0:0:1`) unless `allowRemote` or `LLMR_WEB_ALLOW_REMOTE=1`, and refuses `LLMR_WEB_AUTH_TOKEN` under 32 characters. Host: `options.host` → `LLMR_WEB_HOST` → `127.0.0.1` (`:252-255`, `:169`). Port: `options.port` → `LLMR_WEB_PORT` → 3458 (`:196`, `:170`). Token: supplied or `LLMR_WEB_AUTH_TOKEN`, else 32 random bytes; the env var is deleted after (`:197-201`). `listenWithFallback` moves to the next port when one is taken, up to 20 tries (`:1026-1040`).
- Routing (`handleRequest` `:272-310`): Host header check `isAllowedWebRequestHost` (`:273,875-878`), CORS, `OPTIONS`, `/api/llmr/rpc` → `handleRpcRequest`, then static GETs. A route is added by another `if (url.pathname === …)` here.
- RPC (`handleRpcRequest` `:312-359`): POST only, JSON only, `hasValidWebAuthToken` (`:321`, `:979-982`: header `x-llmr-web-auth` compared by `timingSafeEqual`), `untrustedWebBrowserSource` (Origin/Referer), body ≤ 8 MiB, `rpcHandlers[method](...args)` (`:340-354`), answer redacted by `redactWebRpcValue`. The table `const rpcHandlers: Record<string, RpcHandler> = {` starts at `:378`; the eight version methods are at `:456-463`.
- Other HTTP listeners in core (read, `grep createServer(`): `proxy/service.ts:175` (the MITM proxy: `start(config)` returns at once when `config.proxy.enabled` is false, `:167-169`, then listens on `config.proxy.port`/`config.proxy.host`, `:187`; the closest existing "own port, off until turned on"), `plugins/backend-service.ts:62` (plugin backends, `127.0.0.1:0` by default), `gateway/application/gateway-service.ts:639`, `gateway/core-runtime/gateway-bootstrap.ts:77`, `sup/trial.ts:32` (a throwaway for a port). None takes its own token.
- `llmr serve` → `runWebServer` (`packages/cli/src/cli.ts:513-579`) → `startWebManagementServer`; SIGINT/SIGTERM → `runtime.close()` (`:540-556`). The Docker image runs `packages/core/dist/main/server.js` → `runCoreServer` (`entrypoints/server.ts:16-45`), same close.
- `close()` (`management-server.ts:239-244`): `closeServer(server)`, then `stopConfiguredServices()`, then `closeRequestLogRuntime()`. `stopConfiguredServices` (`:721-731`): `stopOwnedAppsGateways({ desktop: false })` first, then `gatewayService.stop`, then takeovers. Boot: `startConfiguredServices` starts owned gateways unawaited (`:703`). `markAppsGatewayHostRunning()` at `:194`.
- Electron: `markAppsGatewayHostRunning` (`packages/electron/src/main/main-app.ts:41`), `stopOwnedAppsGateways({ desktop: true })` (`:191`), `startOwnedAppsGateways` (`:240`).

## 6. The CLI

- One file, `packages/cli/src/cli.ts` (1073 lines), plus `service-state.ts`, `stale-runtime.ts`. Commands are a discriminated union of option types (`:26-57`: `ProfileCliOptions | StopCliOptions | VersionCliOptions | WebCliOptions`). `parseArgs` (`:252-304`) checks `args[0]` against `--version`, `start`, `ui`, `stop`, `serve`/`web`, and treats any other first word as a profile name (`:269-303`). `main` (`:73-125`) dispatches by `options.command` with `if` blocks.
- Smallest model: `stop`. Type `StopCliOptions = { command: "stop"; help: boolean }` (`:48-51`), parsed by `parseStopArgs` (`:316-329`, refuses unknown flags), dispatched at `:103-110` (`printStopHelp` or `stopService()`), help at `printStopHelp` (`:689`) and the usage block in `printHelp` (`:605-633`).
- Core is imported by alias, e.g. `import { startWebManagementServer } from "@llmr/core/web/management-server"` (`:19`); the build bundles it (`packageAliasPlugin`, `build/esbuild.config.mjs:345`).
- Ships: `packages/cli/package.json` `bin: { "llmr": "dist/main/cli.js" }`, `files: ["dist", "LICENSE", "README.md"]`, dependencies include `better-sqlite3`. `private: true`. `tests/architecture/cli-identity.test.mjs:5-11` pins `bin` keys to exactly `["llmr"]`.

## 7. The Docker image and the build

- `Dockerfile`: base `node:24-bookworm-slim@sha256:f369…` for build and runtime (`:1-2`). Runtime copies root `node_modules` from `npm ci --omit=dev --workspace=@llm-router/core` (`:28,63`), `packages/core/dist` (`:65`), the renderer into nginx (`:66`), `docker/entrypoint.sh`, `docker/pm2.config.cjs`. Installs `ca-certificates libstdc++6 nginx` only (`:44-46`). Runs as uid 10001 `llmr`, `HOME`/data `/data` (`:72-80`). `EXPOSE 8080` only. No CLI and no `claude` in the image.
- `docker/entrypoint.sh`: refuses a non-loopback `LLMR_WEB_HOST` without `LLMR_WEB_ALLOW_REMOTE=1` (`:25-33`), seeds/syncs config, writes nginx with locations `/`, `/pages/home/index.html`, `/api/llmr/rpc`, `/health`, the model API paths, and a catch-all (`:154-216`); `exec "$@"` when arguments are given (`:223-225`), else `pm2-runtime docker/pm2.config.cjs`.
- `docker/pm2.config.cjs`: two apps, `llmr-server` (`/app/packages/core/dist/main/server.js --host … --port … --no-open [--no-gateway]`) and `llmr-nginx` (`:14-35`).
- esbuild (`build/esbuild.config.mjs`): factories `createMainBuildOptions` (Electron, `:276`), `createCliBuildOptions` (`:314`, entries at `:322-336`, out `packages/cli/dist/main`), `createCoreServerBuildOptions` (`:351`, entries at `:356-370` starting with `entrypoints/server.ts`, out `packages/core/dist/main`, `entryNames: "[name]"`), renderer and workers after. A new core entry beside the server's is one more path in the `entryPoints` array of `createCoreServerBuildOptions`; it outputs `dist/main/<basename>.js`. `external` is `better-sqlite3` and the Node built-ins (`:85-90`), so the bundle `require`s better-sqlite3 at run time.
- Lightweight validation: `validateLightweightMcpBundles(mainBuildResult.metafile)` (`:512`, `:649-690`) checks only the four MCP bundles of the Electron build (`:73`); it forbids inputs under `packages/core/src/config/` and `storage/` and the externals `better-sqlite3`, `electron` (`:75-83`). No such check runs on the core-server or CLI builds.
- Does an entry that never opens the database still need better-sqlite3: `sup/supervisor.ts` imports `config/config` and `config/config-repository` (`:33-34`), which import `storage/sqlite-native.ts`, whose first line is a static `import … from "better-sqlite3"`. Inferred, not run: the bundled entry loads the native module at start even if it never calls the store; the database file itself is opened only on the first store call (`config-repository.ts:421-436`). The runtime image carries better-sqlite3 in root `node_modules`, so it loads there.
- `process-identity.ts` on Linux reads `/proc/<pid>/stat` and `/proc/<pid>/cmdline` and lists `/proc` (`:19-32`, `:75-81`); `/bin/ps` is used only off Linux (`:36-44`, `:55`). Whether the slim image has `ps` was not checked; it is not needed on Linux.
- Harness (`scripts/claude-apps-gateway-dev.mjs`, `docker/claude-apps-gateway/compose.yaml`): compose starts `postgres:18-alpine` on `127.0.0.1:15432` and `ghcr.io/dexidp/dex:v2.46.1` on `127.0.0.1:${DEX_PORT:-15556}` (`compose.yaml:1-25`). The script runs `claude` from the host's PATH (`execFileSync("claude", ["--version"])` `:153`, `spawn("claude", ["gateway", "--config", gatewayFile])` `:211`) as a native host process with `CLAUDE_GATEWAY_ALLOW_LOOPBACK=1`, `HOME` and `CLAUDE_CONFIG_DIR` under `.state` (`:129-136`). Dex's issuer and the redirect URI are `http://127.0.0.1:<port>` (`:75-96`). No container runs `claude`; nothing in the repo builds an image with it.

## 8. The page

- Sections for a selected gateway (`packages/ui/src/pages/home/components/apps-gateway.tsx:333-404`): header (Check again; Remove for remote), Status (both), then for owned only: `AppsGatewayProcessPanel`, `AppsGatewayConfigPanel` (keyed `config-${id}`, `gatewayVersion` from the ready status, `onPublished={readAll}`), `AppsGatewayActivityPanel`; then Signed in, Admin key while not ready, and `AppsGatewayAdminSections` when ready (both kinds). A remote gateway today shows no Process, Config or Activity.
- The eight Config RPC methods:

| Method | Request | Answer |
|---|---|---|
| `getAppsGatewayVersions` | `AppsGatewayProcessRequest` (`{ gatewayId }`) | `AppsGatewayVersions` (`{ editorsVersion, newSecrets, versions }`) |
| `saveAppsGatewayDraft` | `AppsGatewayDraftRequest` | `AppsGatewayDraftSaved` |
| `discardAppsGatewayDraft` | `AppsGatewayProcessRequest` | `void` |
| `checkAppsGatewayDraft` | `AppsGatewayProcessRequest` | `AppsGatewayPreflight` |
| `publishAppsGatewayVersion` | `AppsGatewayPublishVersionRequest` | `AppsGatewayPublishResult` |
| `copyAppsGatewayVersionToDraft` | `AppsGatewayCopyRequest` | `AppsGatewayVersion` |
| `rollbackAppsGateway` | `AppsGatewayRollbackRequest` | `AppsGatewayPublishResult` |
| `exportAppsGatewayVersion` | `AppsGatewayVersionRequest` | `AppsGatewayExport` |

  Types at `contracts/app.ts:1948-1986`. Signatures at `packages/electron/src/main/preload.ts:191-198` and `packages/ui/src/types/electron.d.ts:169-176`.
- The seven places a new RPC method touches, each confirmed with these eight:
  1. `packages/core/src/contracts/app.ts` (types)
  2. `packages/core/src/contracts/ipc-channels.ts` (e.g. `appGetAppsGatewayVersions: "llmr:app:get-apps-gateway-versions"` at `:30`)
  3. `packages/electron/src/main/ipc.ts` (`handle(IPC_CHANNELS.appGetAppsGatewayVersions, …)` `:320`, through `:341`)
  4. `packages/electron/src/main/preload.ts` (`:191-198`)
  5. `packages/ui/src/types/electron.d.ts` (`:169-176`)
  6. `packages/ui/src/web-client-bridge.ts` (`:197-204`)
  7. `rpcHandlers` in `packages/core/src/web/management-server.ts` (`:456-463`)

  Checks: `tests/architecture/web-rpc-contract.test.mjs` (every `rpc("…")` in the bridge has a handler; every `invoke(IPC_CHANNELS.…)` in preload has a `handle`), `packages/electron/test/unit/ipc-channels.test.ts` (no two channels share a name), `packages/core/test/unit/web/web-management-server.test.mjs:1000-1037` (lists the eight).

## 9. The tests

- Fake gateway, `packages/core/test/support/fake-apps-gateway.mjs` (`writeFakeAppsGateway(dir)`; header `:4-27`): answers `--version` (`2.1.334 (Claude Code)`), `gateway --help` (with or without `--check`), `gateway --config <f> --check config`, and a gateway on `127.0.0.1` at the config's port. Modes by a file beside the config: `fake-ignores-sigterm`, `fake-exits-at-once`, `fake-never-ready`, `fake-exits-after-ready`, `fake-exits-when` (exits when the config holds the file's text), `fake-answers` (JSON path, or path plus authorization header, to a status or `"destroy"`); by a file beside the binary: `fake-version-hangs`, `fake-help-fails`, `fake-help-without-check`; by a top-level `"fake"` key rendered through `extra`: `mode` `exit | exit-after-ready | never-ready | ready | sleep-after-ready`, `exitAfterMs`, `check` `fail | fail-blank`, `lines`. `/become-sleep` execs `/bin/sleep`. It appends each SIGTERM/SIGHUP to `fake-signals` with the drain it got. It listens on loopback only.
- Setup (`packages/core/test/unit/agents/claude-apps-gateway-supervisor.test.mjs:12-66`, `…-publish.test.mjs:13-40`): a temp home under `testTempRoot` (the supervisor's holds `café`), `HOME`, `LLMR_INTERNAL_HOME_DIR`, `LLMR_INTERNAL_APP_DATA_DIR`, `LLMR_INTERNAL_USER_DATA_DIR`, `USERPROFILE` set before the modules are imported dynamically, and an assert that `APP_CONFIG_DB_FILE` is inside it. Timings `{ adoptedPollMs: 50, backoffBaseMs: 50, pollMs: 20, readinessLimitMs: 10_000, stopLimitMs: 5_000 }`. Ports from `reserveLoopbackPort` (`support/loopback-listener.mjs`). Skipped on Windows. Two processes: `packages/core/test/integration/agents/claude-apps-gateway-two-supervisors.test.mjs` spawns contenders through `LLMR_TEST_APPS_GATEWAY_CONTENDER` that read commands on stdin (`:12-50`).
- Network guard (`build/test-network-guard.mjs:9-39`): a TCP connect passes for a socket path or a host `localhost`, `::1`, `0.0.0.0`, `::`, `127.*`, `::ffff:127.*`; any other is refused and fails the run. Two supervisors talking to one LLMR in a test must do so on loopback.
- Architecture tests that constrain phase 6:

| Test | Pins |
|---|---|
| `tests/architecture/dockerfile.test.mjs` | `USER llmr` and a HEALTHCHECK on `/api/llmr/rpc`; exactly two `ARG …NODE_IMAGE=` lines, each digest-pinned; root `docker-compose.yml` publishes `127.0.0.1:3458:8080`; exactly two `npm ci` RUN blocks, each seeding the cache first |
| `tests/architecture/docker-management-security.test.mjs` | the nginx template renders, forwards Origin/Referer, keeps the security headers; the token never in a query |
| `tests/architecture/dockerignore.test.mjs` | `.dockerignore` excludes local state and rendered secrets |
| `tests/architecture/claude-apps-gateway-harness.test.mjs` | the harness renders and its containers publish only on loopback (`:50`) |
| `tests/architecture/package-boundaries.test.mjs` | every import declared in its workspace's manifest (`:44`); `createCliBuildOptions` and `createCoreServerBuildOptions` carry `gatewayRuntimeInput` and `electronUndiciProxyAgentInput` (`:77-92`); every `create*BuildOptions` factory is built and the set that reaches `.runtime.cjs` is exactly the three named (`:98-120`) |
| `tests/architecture/cli-identity.test.mjs` | the CLI `bin` is exactly `llmr` |
| `tests/architecture/web-rpc-contract.test.mjs` | bridge ↔ `rpcHandlers`, preload ↔ `handle` |
| `tests/architecture/apps-gateway-test-cleanup.test.mjs` | a test with `addAppsGateway(` and `.listen(0` also calls `removeAppsGateway(` |
| `tests/architecture/test-network-guard.test.mjs` | the guard and the 15-minute suite limit |
| `packages/core/test/architecture/gateway-service-architecture.test.mjs` | `gateway/service.ts` facade; the spec says the supervisor stays out of it (`spec:206`) |

## 10. Register rows

From `docs/superpowers/plans/2026-12-01-remaining-work-register.md`, the "Left" cell quoted:

| Row | Line | Left |
|---|---|---|
| F-GATEWAY-108 | :201 | "PR 267 took the first three; the `binaryPath` fall back stays and every start names its binary (owner, 2026-12-04 UTC, Q-1 …), built in PR 271 (`cd844048`); the rest when a phase reaches them" |
| F-GATEWAY-109 | :202 | "The page reads running and unwatched for a gateway no LLM Router in the process runs (owner, … Q-2 …), the read built in PR 271 (`cd844048`) and the words left to Task 4.1 of phase 5; registry timings a test can set, built in PR 271; the rest when a phase reaches them" |
| F-GATEWAY-110 | :203 | "Run the desktop quit and the update install path in the VM pass; the API Keys row of a gateway's key names the gateway, has no Remove, and its Edit cannot clear Trusted forwarder or set an expiry (owner, … Q-3 …), built with the Apps gateway UI batch; the page rows with the Apps gateway UI batch; the rest when a phase reaches them" |
| F-GATEWAY-111 | :204 | "The rows of the page with the Apps gateway UI batch; the growing log and the two-process read when phase 6 runs a supervisor beside a gateway; the rest when a phase reaches them" |
| F-GATEWAY-112 | :205 | "The three functions of the publish, built in PR 271 (`cd844048`); the copy's check, the scalar checks and the note with the RPC methods of PR 3; a draft's number is used again and each publish event carries a hash of the stored document, built in PR 271, and an admin key's reference does not name its gateway, a stated limit (owner, … Q-4 and Q-5 …); the rest when a phase reaches them" |
| F-GATEWAY-113 | :206 | "The fault event was decided by the owner on 2026-12-04 UTC and built in PR 272 (`37d7148d`), with the result `fault`; the two writes of a same-bytes publish in one transaction; the process list's 1 MiB buffer; the triage of code scanning alert 53; the rest when a phase reaches them" |
| F-GATEWAY-114 | :207 | "Decide the two points on who may publish that the reviews raised, written up in `private/findings/2026-12-04-pr272-publish-rule.md`; the confirmations of PR 273 (`4ef2b4c4`) say what a copy, a discard and a rollback do to the draft, and lock the form while they are open; the rest when a phase reaches them" |
| F-GATEWAY-115 | :208 | "See the Config section's two review rounds in a browser and on the real binary, in the VM pass or before it; a test that drives the panel once the harness can run effects (with F-TEST-122); the rest when a phase reaches them" |

Only F-GATEWAY-111 names phase 6. Its full finding (`plans/completed/2026-11-27-open-findings.md:492`) says: "The log of a gateway no supervisor holds is not cut and keeps growing until an LLM Router runs the gateway again; the read stays bounded." and "With two LLM Routers on one data folder, a cut of the log by one during the other's read can return an empty list once." It also lists "Not run: Linux and the Docker image". "The process list's 1 MiB buffer" (113) is `runPs`'s `execFileSync` default buffer, used only off Linux (`process-identity.ts:36-44`). F-TEST-31 (`:348`): "No kept test runs two processes on one home." No row mentions a remote supervisor, a lease or a supervisor token.

## Traps

1. **There is no 30 s poll.** The supervisor learns of a new version only inside its own publish act (`supervisor.ts:633-647`). It restarts a dead gateway by the child's exit event or a 2 s poll of an adopted one (`:311-323`). The spec's loop (`spec:196`) is new code, not a reuse.
2. **The publish is one synchronous act in LLMR's process.** `runPublish` calls `handle.trial` then `handle.swap` and answers `published | failed | outage` in the same RPC (`publish.ts:198-232`). For a remote gateway the candidate must wait, a supervisor claims it and a verdict comes back later. `claim`, `verdict`, `cancel` exist in no action list (`contracts/app.ts:1992`, `versions.ts:296`), and an unknown action is dropped on read. The UI keys on the synchronous answer (`restarted`, `checks`).
3. **The preflight runs a local `claude`.** `preflightAppsGatewayVersion` finds a binary on LLMR's machine and runs `--version`, `gateway --help` and `--check config` there (`publish.ts:75-95`). The Docker image has no `claude` (O-2), so a publish from Docker refuses "No claude command was found" before reaching a remote supervisor. The Config panel's Publish runs the check first (phase 5 plan "PR 4 as built").
4. **Secret values pass through LLMR today, in four ways.** A draft save stores given values in `secrets` (`versions.ts:182-205`, `config-repository.ts:260-263`); "Rotate" generates a 32-byte value in LLMR (`versions.ts:169`); every start reads values from LLMR's table (`supervisor.ts:180-182`); the forwarding key of an `llmr` upstream is an LLMR API key value read by id (`:180-181`). For a remote gateway the spec forbids the first three. The fourth is LLMR's own credential, and the remote machine must hold it.
5. **Refs are tied to a value, not to a `${VAR}`.** A ref is `apps-gateway-secret:<id>:<name>-<16 hex>` and changes with each new value (`versions.ts:40-42`). `assertOwnSecretRefs` refuses any ref without the gateway's prefix (`:45-58`), and the sweep deletes prefixed refs no version names (`config-repository.ts:752-771`). A remote supervisor that takes values from its environment would map by `${VAR}` name (`APPS_GATEWAY_JWT_SECRET_<n>` is a position in the list), so a rotation renumbers what each name means.
6. **The render forces a loopback listen host and a loopback `public_url`.** `renderAppsGatewayConfig` throws for a non-loopback `listen.host` (`document.ts:53-55`) and writes `public_url: http://<host>:<port>` (`:99`). A gateway in a container that listens on `127.0.0.1` is unreachable from outside the container, and its tokens' issuer is a loopback URL. A draft cannot change `listen` (`versions.ts:157`; pick P-4). The spec's phase 6 proof needs this lifted or a host-network setup.
7. **LLMR's address in the render is a local address.** `publicGatewayEndpoint` uses `config.gateway.host`, mapping `0.0.0.0` to `127.0.0.1` (`existing-gateway-probe.ts:91-94,275-283`). In Docker, `LLMR_GATEWAY_HOST=127.0.0.1` (`Dockerfile:37`). A remote `llmr` upstream would get `http://127.0.0.1:3456`.
8. **Address rules refuse plain http to a named host.** A record URL must be `https:` or loopback `http:` (`session-store.ts:47`), and the spec wants the same rule for LLMR's address as a supervisor sees it (`spec:201`). Compose service names (`http://llmr:…`, `http://gateway-a:…`) fail both, so the two-container proof needs TLS or host networking. Dex's issuer is `http://127.0.0.1:<port>` (`scripts/claude-apps-gateway-dev.mjs:77`), which a gateway in a container cannot reach as written.
9. **Every Config RPC refuses a remote record.** `ownedRecord` throws "This gateway is not run by LLM Router." (`registry.ts:104-108`), and all eight version entries call it (`:356-412`). The page mounts Config only for owned (`apps-gateway.tsx:348`).
10. **Removing a remote gateway leaves its data.** `removeAppsGateway` deletes the record and admin key only (`config.ts:499-517`). Versions, events and `apps-gateway-secret:` refs of a remote gateway would stay; only `deleteOwnedAppsGateway` calls `deleteAppsGatewayData` (`registry.ts:253`).
11. **Ownership is a row in LLMR's database keyed to process identity.** `claimAppsGateway` takes `runtime_state` key `apps-gateway:<id>` with this process's pid and start time (`ownership.ts:9-17,41-54`). A supervisor in another container has no access to that row, and pids from two containers are not comparable. Every start, stop, swap and publish act claims it (`supervisor.ts:455,504,592`). The remote loop needs another single-owner rule, and the spec's lease (`spec:212`) is the only one named.
12. **`OwnedAppsGateway` assumes LLMR's data folder.** `stateDir` must equal `<DATADIR>/apps-gateways/<uuid>` for the record to parse (`config.ts:684-687`), and the registry's remove asserts it (`registry.ts:224-229`). `createAppsGatewaySupervisor` takes an `OwnedAppsGateway` and reads `id`, `stateDir`, `binaryPath`, `forwarderKeyId`, `url`. A remote supervisor would build one by hand; the type check passes, nothing validates `stateDir` on that path.
13. **`publisher.ts` reads the gateway's local log.** The basis `sign-in-failing` comes from `readAppsGatewaySignIns(gateway.stateDir, …)` (`publisher.ts:34`), and `gateway-down` from the local process state (`:27`). Neither exists in LLMR for a remote gateway. The basis rule (P-3) would need the supervisor's report.
14. **The actor has no name.** `{ kind: "supervisor" }` (`contracts/app.ts:1988`). The spec records a supervisor by its name (`spec:200,251`): a new actor field or kind, and `readAppsGatewayEvents` does not check actor shape (it only parses JSON, `versions.ts:307-313`).
15. **The listener pattern to copy is not the web server's.** `listenWithFallback` moves to the next port when one is taken (`management-server.ts:1026-1040`); a supervisor port a network rule names must not move. The web server's Host check (`:875-878`) would refuse a request whose Host is LLMR's network name. The proxy service's `enabled` flag (`proxy/service.ts:167-169`) is the existing "off until turned on". `close()` closes only the web server before stopping gateways (`:239-244`), so a second listener needs its own close there and in `entrypoints/server.ts`.
16. **Docker publishes one port through nginx.** `EXPOSE 8080` only (`Dockerfile:81`), and nginx proxies only the paths it lists (`entrypoint.sh:170-214`). A supervisor port is either a new nginx `location` (and `docker-management-security.test.mjs` renders that template) or a second published port. `dockerfile.test.mjs` fails on a third `NODE_IMAGE` ARG or a third `npm ci` block, so a gateway image stage in the same Dockerfile trips it.
17. **A new build factory is built by a test.** `package-boundaries.test.mjs:98-120` builds every `create*BuildOptions` export and asserts the exact set of factories that reach the Codex `.runtime.cjs`. Adding the supervisor entry to `createCoreServerBuildOptions`'s array avoids that; a new factory must be added to the list if it bundles anything that reaches `agents/codex`.
18. **The CLI treats an unknown first word as a profile name.** `llmr apps-gateway-supervisor` today parses as a profile ref (`cli.ts:269-303`), so the new command must be matched before that fall-through.
19. **Two hashes.** The version's `sha256` (render at `http://llmr.invalid`, `document.ts:164-167`) leaves out the drain and the secret refs; the publish's "same bytes" is `documentHash` over the stored JSON (`publish.ts:64-66`). The spec says a supervisor reports "by LLMR's own hash" (`spec:223`); if that means `sha256`, two versions that differ only in drain or a secret's value read as the same.
20. **`registry.ts` and `publish.ts` import each other** (`registry.ts:10`, `publish.ts:18`), and `publish.ts` imports `create.ts`, which imports `registry.ts` (`create.ts:9`). Bundling `publish.ts` into a slim entry pulls the registry, admin sessions and session store.
21. **The harness runs `claude` on the host, not in a container** (`scripts/claude-apps-gateway-dev.mjs:153,211`). No script, Dockerfile or test in the repo puts a Linux `claude` in a container, and the spec's constraint says no test needs Docker (`spec:313`). The phase's proof (two supervisors in containers) has no precedent here.
22. **The log of a gateway outside LLMR is never cut.** Trimming runs only at a spawn and once a minute while a supervisor holds the gateway (`supervisor.ts:315,402`); F-GATEWAY-111 records the growth. A remote supervisor gets this only if it runs the same watch.

