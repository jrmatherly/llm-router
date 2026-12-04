# Apps gateway phase 5: code facts

Read at `main` `b54a1c75` on 2026-12-04 UTC. Read-only: nothing was run. Paths are under `packages/core/src/` unless they start with `packages/`, `docs/` or `tests/`. `sup/` is `agents/claude-apps-gateway/supervisor/`. "Spec" is `docs/superpowers/specs/2026-11-24-claude-apps-gateway-management.md`.

Not read: `served.ts` past its signature, `people.ts`, `device-login-service.ts`, `session-store.ts` past `claudeAppsGatewayTokenClaims`, `admin-key.ts`, the `shared/*.ts` UI helpers past the lines cited, the UI tests past their imports, `electron/src/main/main-app.ts` past its three registry calls.

## 1. The document today

- Type, `sup/document.ts:4-11`:
  ```ts
  export type AppsGatewayDocument = {
    adminGroups: string[];
    listen: { host: string; port: number };
    oidc: { clientId: string; clientSecretRef: string; issuer: string };
    session: { jwtSecretRef: string };
    store: { postgresUrlRef: string };
    upstream: { apiKeyRef: string; kind: "anthropic" } | { kind: "llmr" };
  };
  ```
  It is in core, not `contracts/app.ts`. The renderer can import only `contracts/*` and a few other modules (`.claude/rules/ui.md`), so an editor needs the type moved or mirrored into `contracts/app.ts`.
- `pickAppsGatewayDocument` (`sup/document.ts:14-24`) copies the typed fields only. Every write and read goes through it (`sup/versions.ts:45,61`), so an unknown field is dropped on write and on read.
- `renderAppsGatewayConfig(document, { llmrBaseUrl? })` returns `{ envNames, yaml }` (`sup/document.ts:31-93`). It renders exactly this:
  ```yaml
  listen:
    host: "<host>"                 # must be loopback (:41-43)
    port: <port>                   # integer 1..65535 (:36-38)
    public_url: "http://<host>:<port>"
  oidc:
    issuer: "<issuer>"
    client_id: "<clientId>"
    client_secret: ${APPS_GATEWAY_OIDC_CLIENT_SECRET}
    userinfo_fallback: true        # fixed
    scopes: [openid, profile, email, offline_access, groups]   # fixed
  session:
    jwt_secret: ${APPS_GATEWAY_JWT_SECRET}
    ttl_hours: 8                   # fixed
  store:
    postgres_url: ${APPS_GATEWAY_POSTGRES_URL}
  upstreams:
    - provider: anthropic
      base_url: "<llmrBaseUrl>"    # llmr only
      auth:
        api_key: ${APPS_GATEWAY_FORWARDER_KEY}       # llmr; ${APPS_GATEWAY_UPSTREAM_API_KEY} for anthropic
      forward_user_identity: true  # llmr only
  auto_include_builtin_models: true   # fixed
  admin:
    admin_groups: ["<g1>", ...]
  ```
- `${VAR}` values: the four names above, unquoted (`sup/document.ts:54,60,77,81,84`). `envNames` maps each name to its secret ref; `APPS_GATEWAY_FORWARDER_KEY` maps to the marker `"forwarder-key"`, whose value is read from `api_keys` by the record's `forwarderKeyId` at each start (`sup/document.ts:62-67`, `sup/supervisor.ts:98-100`).
- Every free string goes through `scalar()`, which refuses `${` and writes JSON-quoted (`sup/document.ts:105-111`).
- `appsGatewayDocumentNeedsLoopback` is true when the issuer, or the llmr base URL, is loopback (`sup/document.ts:100-103`). It sets `CLAUDE_GATEWAY_ALLOW_LOOPBACK=1` (`sup/gateway-process.ts:42`).
- First-run form (`sup/create.ts:32-62`, `contracts/app.ts:1966-1976`). It sets: name, port, issuer (https, or http on loopback, `:71-75`), clientId, clientSecret, postgresUrl (postgres:// with a host, `:77-81`), adminGroups (trimmed, empties dropped), upstream `llmr` or `anthropic` + apiKey, optional absolute binaryPath. It cannot set: the listen host (always `127.0.0.1`, `sup/create.ts:86`), other upstream kinds, ttl, scopes, `managed`, `access_control`, models, `billing_group_tag`, the drain time, a signing secret (generated, 32 bytes, `:98`).
- An empty admin-groups list renders `admin_groups: []`. Whether the gateway accepts it is not known (F-GATEWAY-110).
- Raw passthrough: none. The document has no such field, and `pickAppsGatewayDocument` drops extras.

## 2. Versions today

- Table, `config/config-repository.ts:474-484`: `apps_gateway_versions(gateway_id TEXT NOT NULL, number INTEGER NOT NULL, document_json TEXT NOT NULL, sha256 TEXT NOT NULL, author TEXT, note TEXT, created_at TEXT NOT NULL, state TEXT NOT NULL, PRIMARY KEY (gateway_id, number))`. `state` has no CHECK.
- `author` and `note` exist and are never written: the insert names six columns (`config-repository.ts:195`), and the row type has no such fields (`:31-38`).
- States in code: only `"active"` is written (`sup/versions.ts:48`). No other state string appears.
- `writeAppsGatewayVersion(gatewayId, document)` (`sup/versions.ts:40-51`): checks the refs are this gateway's own (`:24-37`), always writes `number: 1`, `state: "active"`; a second write fails on the primary key with "already has version 1" (`config-repository.ts:199-201`).
- `readActiveAppsGatewayVersion(gatewayId)` (`sup/versions.ts:53-70`): the row with `state = 'active'` and the highest number (`config-repository.ts:207-220`), re-picked and re-hashed; throws when it does not parse or the hash differs.
- `deleteAppsGatewayData(gatewayId)` deletes every version, every secret with the gateway's prefix and every event but `remove`, in one transaction (`sup/versions.ts:76-78`, `config-repository.ts:251-260`). `deleteAppsGatewaySecrets` deletes by prefix only (`sup/versions.ts:72-74`).
- No function updates a version's state, lists versions, or writes number > 1.
- `sha256` is `appsGatewayVersionSha256(document)`: sha256 of the YAML rendered with `llmrBaseUrl: "http://llmr.invalid"` (`sup/document.ts:28-29,95-98`). For an `llmr` upstream it is not the hash of the file on disk, which carries the real address (`sup/supervisor.ts:255-261`). For `anthropic` the two agree.
- Record: the owned record also carries `activeVersion: number` (`contracts/app.ts:1915`, parsed at `config/config.ts:681`). Written once as 1 by the create (`sup/create.ts:226`). No setter exists. It is read by `sameStart` (`sup/registry.ts:62-67`) and as the version of a failed start's event (`sup/supervisor.ts:326`). The supervisor boots from the table's active row, not from it (`sup/supervisor.ts:251`).
- Events table, `config-repository.ts:486-495`: `apps_gateway_events(id INTEGER PRIMARY KEY, gateway_id, at, actor_json, action, version INTEGER NULL, outcome)`, indexed on `(gateway_id, id)`.
- `recordAppsGatewayEvent(gatewayId, { action, actor, at, outcome, version? })` (`sup/versions.ts:80-88`). `readAppsGatewayEvents(gatewayId, limit)` newest first; skips with a console warning a row whose action is not in the set or whose actor is not JSON (`sup/versions.ts:90-117`). Actor shape is not checked (F-GATEWAY-107).
- Actions, `contracts/app.ts:1921` and the set at `sup/versions.ts:90`: `create | start | stop | restart | adopt | remove`. No `publish`, `cancel`, `claim`, `verdict`, `rollback`. A new action must be added to both, or the read drops it.
- Actor, `contracts/app.ts:1918`: `{ kind: "person"; email?; sub? } | { kind: "operator" } | { kind: "supervisor" }`. A supervisor has no name field.
- Who writes which: create → `create`, actor always `operator` (`sup/create.ts:220,255`); a create's failed first start → `start` (`:267-279`); supervisor start/restart success with `version.number` (`sup/supervisor.ts:295`), failure with `gateway.activeVersion` (`:326`); adopt (`:221`); stop (`:362,375`); remove, kept after deletion (`sup/registry.ts:194`). Restarts and adoptions nobody asked for use `{ kind: "supervisor" }` (`sup/supervisor.ts:55`).
- Migrations: `createSchema` (`config-repository.ts:448-569`). New tables are `CREATE TABLE IF NOT EXISTS` in the one `exec`. A new column follows the `trusted_forwarder` pattern: a `PRAGMA table_info` check then `ALTER TABLE ... ADD COLUMN` inside `runTransaction` (`:564-568`). One-time data migrations are recorded by id in `config_schema_migrations` (`:52-54, 497-501, 533-534, 561-562`). `runTransaction` is `BEGIN IMMEDIATE`, synchronous (`:1048-1061`).

## 3. The supervisor today

- API, `sup/supervisor.ts:33-38,119-122`: `createAppsGatewaySupervisor(gateway: OwnedAppsGateway, { timings? })` → `{ snapshot(): Promise<AppsGatewayProcess>; start(actor?): Promise<AppsGatewayProcess>; stop({ actor?, leaveRunning? }?): Promise<AppsGatewayProcess> }`. Start and stop resolve with the state the act left; a refused start resolves `crashed` or `owned-elsewhere`; a fault rejects after its event (`:320-329`).
- Timings, `sup/supervisor.ts:43-52`: adoptedPoll 2 s, backoff `min(30 s, 1 s * 2^n)`, reset after 60 s up, log trim 60 s, poll 100 ms, readiness limit 30 s, stop limit 30 s.
- File it boots: always the active version from the table, rendered fresh, written to `<stateDir>/gateway.yaml` 0600 (`:124, 251-262`). Command: `<binary> gateway --config <stateDir>/gateway.yaml` (`sup/gateway-process.ts:78`).
- Last good file: `<stateDir>/gateway.last-good.yaml`, written only after readiness on the current file (`sup/supervisor.ts:290-291`). Nothing reads it. It holds `${VAR}` names, not values, and the llmr base URL of that start. The names it needs are not stored beside it (the 4a second review offered this; declined, `plans/completed/2026-12-03-apps-gateway-phase-4a.md:406`).
- Start order (`runStart` `:299-330`, `spawnGateway` `:248-297`): already running and matching → return; claim the ownership row; adopt a live gateway on this config file (marker, else `findGatewayProcesses`); more than one → refuse; else find the binary, read the active version, refuse if `portAccepts(host, port)`, render, read secrets (refuse on a missing one), build env, write file, trim log, spawn, wait for identity, record pid, wait for readiness, write last-good, watch.
- Refusals before spawn are `StartRefused` and not retried; failures after spawn are `GatewayFailed` and retried with backoff (`:57-60, 324`). A spawned gateway that never became ready is ended (`:283-289`).
- Readiness: HTTP GET `/healthz`, then `/readyz`, then `/.well-known/oauth-authorization-server`, each until `ok`, polled every 100 ms, one shared 30 s deadline; an exit or spawn error ends the wait (`:53, 79-87, 235-246`).
- Restart after a death: exit event (child) or 2 s poll (adopted) → `gone` → `scheduleRestart` with backoff → `begin(ownActor, "restart")` (`:177-214`). A generation counter cancels stale restarts (`:133-135, 396-400`).
- Stop (`runStop` `:350-377`): `leaveRunning` releases nothing and signals nothing. Otherwise claim, collect held + live gateways, `end()` each, `releaseAppsGateway`, record. `end()` re-reads pid+start+command before each signal; SIGTERM, wait up to the stop limit, then SIGKILL, wait again (`:334-348`). `drainMs` is never passed, so `CLAUDE_GATEWAY_DRAIN_TIMEOUT_MS` is never set and the gateway's 25 s holds (`sup/gateway-process.ts:41`).
- Ordering: every start and stop is queued in call order; two starts share one promise (`:379-394`).
- Ownership (`sup/ownership.ts`): row `runtime_state` key `apps-gateway:<id>` (`:8-10`), `Marker = { gatewayPid?, gatewayStart?, ownerPid, ownerStart }` (`:4`). `claimAppsGateway` takes it inside one transaction with a synchronous liveness read (`:36-49`). `recordAppsGatewayProcess` and `releaseAppsGateway` throw for a non-owner (`:51-65`). Identity is pid + start + command (`sup/process-identity.ts:51-73`). A gateway is matched by the text `gateway --config <configFile> ` (`:62-64`), so a process on another config path is never adopted or signalled by this supervisor.
- Registry (`sup/registry.ts`): one supervisor per gateway per process (`:31`); `startOwnedAppsGateways` (`:92-100`), `stopOwnedAppsGateways({ desktop })` (`:103-121`), `superviseAppsGateway` (`:123-129`), `haltAppsGateway` (`:131-137`), `appsGatewayProcessSnapshot` (`:140-147`), `readListedAppsGatewayStatus` (`:150-156`), `deleteOwnedAppsGateway` (`:169-198`), RPC entry points `readAppsGatewayProcess`, `readAppsGatewayActivity`, `startAppsGatewayProcess`, `stopAppsGatewayProcess`, `removeOwnedAppsGatewayRecord` (`:235-274`). A record whose `activeVersion`, `binaryPath`, `forwarderKeyId` or `stateDir` changed gets a new supervisor after the old one lets go with `leaveRunning` (`:61-84`). Removing and quitting refuse new acts (`:32-44`).
- Hosts: web starts owned gateways unawaited at boot (`web/management-server.ts:687`) and stops them first at shutdown with `desktop: false` (`:705-715`); Electron at `packages/electron/src/main/main-app.ts:41,191,240`.

What a publish needs that is not there:
- Boot from a named version: `spawnGateway` reads only `readActiveAppsGatewayVersion` (`:251`). Needs a read of a version by number (repository has only `readAppsGatewayVersionInState`, `config-repository.ts:207`) and a start that takes a version or a file.
- Trial boot on a spare port: no port-picking function in `src`. `reserveLoopbackPort` is test-only (`packages/core/test/support/loopback-listener.mjs`). `portAccepts` exists (`sup/supervisor.ts:66-77`). `renderAppsGatewayConfig` has no port override; the port is in `listen.port` and `public_url` (`sup/document.ts:72-73`). `spawnAppsGateway` always appends to `<stateDir>/gateway.log` and uses `<stateDir>/claude` and `<stateDir>/home` (`sup/gateway-process.ts:69-81`, `:44-46`), so a trial would write into the log Activity reads, and share `CLAUDE_CONFIG_DIR` with the live process (effect not known). The readiness wait and `end()` are closures inside `createAppsGatewaySupervisor`, not exported.
- Canary restart with restore: there is no restart-onto-a-new-file act. `stop()` releases the ownership row (`:370`), so stop-then-start opens a window where another LLM Router can claim. A canary needs one queued act that holds the claim, ends the old process, starts on the candidate, and on failure writes the previous file back and starts again, without passing through `runStop`'s release.
- Restore source: the last-good file exists on disk but its secret values come from the secrets table by name; a candidate that changed a secret value in place (see section 4) leaves no old value to restore.
- Functions a publish would call: `claimAppsGateway`, `findGatewayProcesses`/`isGatewayProcess`, `renderAppsGatewayConfig`, `readAppsGatewaySecrets` (`sup/supervisor.ts:91-105`), `appsGatewayEnv`, `spawnAppsGateway`, `trimAppsGatewayLog`, `readAppsGatewayLogTail` (last N non-audit lines, secrets hidden, `sup/gateway-process.ts:215-218`), `recordAppsGatewayEvent`. To add: version list/read-by-number/state change, a spare port, a trial spawn with its own log and folders, an exported readiness wait and end, a hold-the-claim swap, a reader of the last-good file, a setter for the record's `activeVersion` (or dropping that field).

## 4. Secrets

- Store: table `secrets(ref TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at)` (`config-repository.ts:468-472`). API: `readSecret`, `replaceSecret` (upsert; refuses empty ref or value), `deleteSecret`, `deleteSecretsWithPrefix` (`:158-189`), exported as `loadPersistedSecret`, `replacePersistedSecret`, `deletePersistedSecret`, `deletePersistedSecretsWithPrefix` (`:389-403`). Values are plain text in `config.sqlite`; the file is chmod 0600 after writes.
- Document refs: `apps-gateway-secret:<gatewayId>:<name>` (`sup/versions.ts:13-21`; a colon in the id is refused). The create writes four fixed names: `oidc-client-secret`, `jwt-secret`, `postgres-url`, `upstream-api-key` (`sup/create.ts:87-90`). The forwarding key is not in this table; it is an `api_keys` row (`sup/create.ts:239-251`).
- Resolution: `renderAppsGatewayConfig` gives `envNames` (env name → ref); `readAppsGatewaySecrets` loads each, the marker from `api_keys` (`sup/supervisor.ts:91-105`); `appsGatewayEnv` puts them in the child's env from an allow list (`sup/gateway-process.ts:31-48`).
- Admin-key refs: `apps-gateway-admin-key:<uuid>` (`config/config.ts:557,562`). The read checks the prefix (`:585-588`). The deletes do not: `removeAppsGateway`, `setAppsGatewayAdminKey`, `clearAppsGatewayAdminKey` delete whatever `adminKey.keyRef` the stored record holds (`:509,513,571,580,598`, `storedAdminKeyRef` `:638-640`, `forgetSecret` `:621-627`). A record whose `keyRef` named `apps-gateway-secret:<other>:jwt-secret` would delete that gateway's signing secret.
- F-GATEWAY-71 (closed for the read by PR 257, not released; text in `plans/completed/2026-11-27-open-findings.md:452`): "A secret's reference carries no owner. ... Phase 5 of the spec puts the config document's secrets in the same table, and a gateway record could then name one of them." Asked: "Before phase 5, namespace the references, or have a secret record what may read it, so a gateway record can only ever read an admin key." The delete side moved to F-GATEWAY-92.
- F-GATEWAY-92 (open, B7, `open-findings.md:473`, register `2026-12-01-remaining-work-register.md:186`): "Only the read of an admin key checks what kind of secret a reference names. ... Removing a gateway, replacing a key and clearing a key still delete the secret of whatever reference the stored record holds (`storedAdminKeyRef`, `config.ts`). ... The mark also names a kind and not an owner: a record can name another gateway's key." Asked: "Before another kind of secret is stored in the table, limit the delete to references written as admin keys and clear the older ones once. Decide then whether a reference should also name its gateway." Note: phase 4a already stores another kind (`apps-gateway-secret:`), so the "before" point has passed with 92 open.
- F-GATEWAY-95 (open): a failed secret delete is reported only on the console (`config.ts:625`).
- Adding or dropping a secret in a new version: nothing exists. Writes go through `replacePersistedSecret` per ref, which overwrites in place (`sup/create.ts:237`). Values are not versioned: changing a secret's value under the same ref changes it for the active version and for any rollback target. `assertOwnSecretRefs` (`sup/versions.ts:24-37`) only checks the prefix. The only delete is the whole prefix (`sup/versions.ts:72-78`); a single-ref delete would use `deletePersistedSecret`. A dropped secret can be deleted only when no version that can still run (active, candidate, last-good, rollback target) names it.
- The spec's list-of-secrets rule (`spec:243`, a rotating `jwt_secret` list) has no shape here: `session.jwtSecretRef` is one string.

## 5. Who is acting

- `actorFrom(target)` (`sup/registry.ts:202-209`): a session in the admin target makes a `person` with `email` (session's, else the token's) and `sub` from `claudeAppsGatewayTokenClaims` (base64url decode of the JWT payload, unverified, `agents/claude-apps-gateway/session-store.ts:218-225`); no session makes `operator`. It does not check admin status or expiry (F-GATEWAY-109: an expired session with no refresh token is recorded as a person).
- `AppsGatewayAdminTarget = { gateway; session; sessionError? }` (`agents/claude-apps-gateway/admin-api.ts:20`).
  - Web: `webAppsGatewayAdminTarget(request)` resolves `adminHandle` to the in-memory per-browser session, never the stored one (`web/management-server.ts:657-667`; store `admin-sessions.ts:10-12,21,36-74`, idle 1 h, max 8 h, 64 handles, refresh once per handle).
  - Desktop: `desktopAppsGatewayAdminTarget(request)` resolves the stored session file for the gateway's URL (`agents/claude-apps-gateway/desktop.ts:15-24`).
- "Is an admin right now" is decided only in `readAdmin` (`agents/claude-apps-gateway/status.ts:97-118`), called by `readAppsGatewayIdentity` (`:74-95`): GET `spend_limits?limit=1` with the bearer; 200 `yes`, 403 `no`, 404 `no-admin-api`, 401 then `/managed/settings` tells `rejected` from `no`, anything else or a network error `unknown`. Admin calls themselves fall back bearer → stored key and report `unavailable` reasons (`admin-api.ts:92-136`).
- Nothing requires admin for an act. `admin === "yes"` is read nowhere in core; the only use is a UI line (`packages/ui/src/pages/home/components/apps-gateway.tsx:430`). The gateway's own 401/403 is the only gate on admin API calls.
- Start, stop and remove need nothing beyond the host's own gate (the web token over `llmr serve`); they take the admin target only to name the actor (`web/management-server.ts:552,624,635`; `packages/electron/src/main/ipc.ts:312-322`). Create takes no target and records `operator` (`sup/create.ts:220`; `web/management-server.ts:427`; `ipc.ts:300-301`).

## 6. The page

- Owned gateway, in order (`packages/ui/src/pages/home/components/apps-gateway.tsx:325-389`): header row with Check again (remote also gets Remove, `:333-338`); Status (`:340`); Process panel (`:343-354`); Activity panel (`:355`); Signed in (`:358-364`); Admin key, only while not ready (`:366-372`); when ready, `AppsGatewayAdminSections`: Spend, People, Caps, Audit, Served to me, Admin key (`apps-gateway-admin.tsx:319`, render near `:466-482`).
- Re-reads: `processReads` and `activityReads` counters (`apps-gateway.tsx:99-100`), raised by Check again (`:207-213`); a Process act raises only `activityReads` (`:346-350`). No polling.
- Process panel: `ProcessSection` is pure markup with props (`apps-gateway-process.tsx:18-102`); `AppsGatewayProcessPanel` holds the load, an `acting` ref against double clicks, and `write()` for config writes through `onWrite` (`:104-176`). Parts a Config section could reuse: `SectionTitle`, `ErrorBox`, `AppsGatewayMuted`, `AppsGatewayLoadBody` (`apps-gateway-parts.tsx`), `rowListClass`/`rowClass` (`apps-gateway-process.tsx:15-16`), the event list markup (`:59-70`), the scrollable focusable `<pre role="region">` log (`:57`), the confirm-then-act block of Remove (`:84-98`), `appsGatewayActorLabel` (`shared/apps-gateway-process.ts:42-45`).
- First-run form: `OwnedAppsGatewayFields` (markup, `apps-gateway-first-run.tsx:43-90`) and `OwnedAppsGatewayFormPanel` with a reducer in `shared/apps-gateway-first-run.ts` (`:93-130`): text fields, password fields for secrets (`:61-62,68`), upstream select, Check then Create, the check output `<pre>` (`:84-86`), problems as `ErrorBox`es. It produces an `OwnedAppsGatewayDraft` with secret values, not a document with refs.
- App state: `persistAppsGateways` (`packages/ui/src/pages/home/App.tsx:1161`) takes a write answering `ManagedAppsGateway[] | AppsGatewayRemoval`; wired at `:3300-3303`.
- UI test limit: component tests use `renderToStaticMarkup` only (e.g. `packages/ui/test/component/apps-gateway-process.test.tsx:3,22`); click behaviour goes into `shared/` functions (4a plan, Global Constraints, `plans/completed/2026-12-03-apps-gateway-phase-4a.md:79`). Panel click wiring is untested (F-GATEWAY-109, F-TEST-122).
- "Cannot be edited yet": the page says it nowhere (grep of `pages/home` for config/edit wording). The guide says it once: `docs/src/content/docs/en/guides/claude-apps-gateway.md:99`, "The config cannot be changed yet. Until a later release adds editing, a wrong value means removing the gateway and creating it again." The Remove text names "its config" among what is deleted (`shared/apps-gateway-process.ts:60`).

## 7. Register rows and decisions that bind phase 5

Open rows (register `docs/superpowers/plans/2026-12-01-remaining-work-register.md`, full text in `plans/completed/2026-11-27-open-findings.md`):

| Id | One line | What it asks |
|---|---|---|
| F-GATEWAY-92 | Only the admin-key read checks a ref's kind; three deletes do not (reg. `:186`) | Before phase 5, limit the delete to marked refs and sweep the old ones once; decide whether a ref names its gateway |
| F-GATEWAY-95 | A failed secret delete is reported only on the console (`:189`) | Report it to the page, or sweep unnamed secrets on a later write |
| F-GATEWAY-87 | An admin call whose stored key cannot be read rejects with the store's error (`:182`) | Its own answer |
| F-GATEWAY-105 | Two stored entries sharing an id are both changed (`:199`) | First match only, or refuse duplicates |
| F-GATEWAY-106 | Several processes opening a new `config.sqlite` at once can hit `SQLITE_BUSY` at WAL (`:200`) | Bounded retry |
| F-GATEWAY-107 | PR 261 leftovers: actor shape unchecked; a document missing a section fails with a `TypeError`; skipped owned entry warnings; prefix delete; path check as text (`:201`) | Take each with the PR that first reads the value |
| F-GATEWAY-108 | PR 266 leftovers: missing `binaryPath` falls back to PATH, gone-gateway records no event, readiness failure names no cause, event write failure after up ends crashed, overlapping secrets not merged before hiding, start during restart recorded as restart, etc. (`:202`) | Decide the `binaryPath` fallback; the rest when a phase reaches them |
| F-GATEWAY-109 | PR 267 leftovers: Stopped shown with no supervisor in process; stop failing part way leaves old state and no event; quit has no time limit; expired session recorded as person; click wiring untested; registry tests wait on a real 1 s restart (`:203`) | Decide the no-supervisor reading; registry timings a test can set |
| F-GATEWAY-110 | PR 268 leftovers: create waits on the first start; forwarding key deletable with no warning; empty admin-groups and bare `%` unknown; create's answer carries API key values over web RPC; desktop quit not run (`:204`) | Desktop quit in the VM pass; decide the API Keys warning |
| F-GATEWAY-111 | PR 269 leftovers: log of an unsupervised gateway not cut; a stored version that cannot be read is reported as a secret that cannot be read; two-process cut race (`:205`) | Page rows with the UI batch; log growth in phase 6 |
| F-TEST-122 | Wiring of the admin sections' load gates untested (`:209`) | Playwright or a hook test |

Closed but relevant: F-GATEWAY-71 (fixed for the read, PR 257, not released, `:491`).

Decisions in force (`plans/2026-12-01-remaining-work-program.md`):
- `:19` Apps gateway phases 3 to 7 come before the VM pass.
- `:20` A batch builds what its rows say; anything else becomes a register row.
- `:21` A merge needs the owner's word, once per PR.
- `:22` Security fault detail stays in `private/` until released; public rows neutral.
- `:24` A new plan is audited against the code on another model before it is filed.
- `:25` npm only; code through a branch and squash-merged PR; docs straight to `main`.
- `:46` "Apps gateway phases 3 to 7 | Go, 2026-12-02 UTC".
- `:55` No Auto-fix on a PR.
- `:76` "phase 5 starts with a prototype".

Carried from earlier phases and binding: 4a P-3, nothing edits version 1 until phase 5 (4a plan `:60`); P-4, other upstreams wait for phase 5's editors (`:61`); P-6, loopback guard only when needed (`:63`); P-8, `--check config` before the first start (`:65`); "Not in this plan" puts non-loopback listen, other upstreams and the raw passthrough in phase 5 (`:381,385`). 4b P-4: setting `admin.billing_group_tag` belongs to phase 5, which owns versions, and is not built on (4b plan `:52`). Spec corrections of 2026-12-03: `${` refused in every free string (`spec:48`), ownership is a DB row (`spec:210`), output to a file (`spec:214`). Spec D-2 (versioned, not edit-and-apply, `spec:20`), O-11 (per-browser web sign-in, `spec:300`), and the last constraint: binary-only behaviour is not built on (`spec:317`).

## 8. What the spec assumes that the code lacks, or contradicts

1. Raw passthrough block (`spec:222,244`): absent; `pickAppsGatewayDocument` actively drops unknown fields (`sup/document.ts:14-24`).
2. Version row with author and note (`spec:223`): columns exist, never written (`config-repository.ts:195`). Number is always 1 (`sup/versions.ts:39-42`).
3. Five states and one candidate per gateway (`spec:224`): only `active` exists; no state transitions, no uniqueness of candidate.
4. Two sources of "active": record `activeVersion` and the table's `active` row. Nothing keeps them in step; no setter for the record field.
5. "sha256 of its rendered file" (`spec:223`): for an `llmr` upstream the stored hash is over a render at `http://llmr.invalid`, not the file on disk (`sup/document.ts:28-29`). Supervisors reporting "by LLMR's own hash" must use `appsGatewayVersionSha256`, not hash `gateway.yaml`.
6. Boot from last good when LLMR is unreachable (`spec:195`): last good is written, never read (`sup/supervisor.ts:291`). For an owned gateway the version and secrets are in the same database (4a plan `:224`), so this matters for phase 6 more than 5.
7. Trial boot on a spare loopback port (`spec:228`): no src port helper, no port override in the render, log and state folders not parameterised (section 3).
8. Canary with restore (`spec:229-231`): no swap act; stop releases ownership; no "outage, back to draft" path.
9. Preflight (`spec:226`): binary check exists (`findAppsGatewayBinary`, `sup/gateway-process.ts:60-67`) and `--check config` exists in the create path (`sup/create.ts:177-197`). No Postgres reachability check and no issuer discovery check exist.
10. Post-promotion checks (`spec:233`): `readAppsGatewayServed(session)` exists (`agents/claude-apps-gateway/served.ts:10`) and device-login start exists; not read here, and nothing calls them after a start.
11. Drain as a gateway setting and stop limit from it (`spec:237`): `drainMs` plumbing exists in `appsGatewayEnv` and is never passed; stop limit fixed at 30 s.
12. In-flight count when LLMR is the upstream (`spec:238`): not read here.
13. Admin gate for publishing `managed`, `oidc`, `admin`, `upstreams` (`spec:250`): no server-side check that the actor is an admin; `actorFrom` reads unverified claims only; `admin: yes` is computed only for display.
14. Repair without a sign-in (`spec:234`): today every act already proceeds as `operator` with no session, so the "reason" the record must carry has no field (`AppsGatewayEvent` has `outcome` only).
15. Record of publish, cancel, claim, verdict, rollback with a supervisor's name (`spec:251`): actions and actor shape lack them (section 2).
16. Secrets never enter a version, and rollback copies a document (`spec:241,243`): refs are versioned, values are not; an in-place value change breaks rollback and restore.
17. List of secret refs for rotation (`spec:243`): single `jwtSecretRef`.
18. `listen.host` other than loopback with a warning (`spec:218`): refused by the render (`sup/document.ts:41-43`) and fixed to `127.0.0.1` by the create; the record's `url` is `http://127.0.0.1:<port>` (`sup/create.ts:233`), so a host change also changes the record's unique `url` (`config/config.ts:484`).
19. Port change: the record's `url` embeds the port, and `addAppsGateway`/`parseAppsGateways` key uniqueness on it (`config/config.ts:484,721`). A version that changes `listen.port` needs the record's `url` rewritten, and the stored sign-in session is keyed by origin (`spec:148`).
20. "Draft save fails when the draft changed underneath" (`spec:300`, O-11): no draft storage exists; config saves use `appConfigRevision` and `AppConfigConflictError` (`config-repository.ts:64-77, 291`), which do not cover the versions table.
21. Editors' gateway version (`spec:245`): nothing records it (section 9).
22. F-GATEWAY-92 was to be closed "before phase 5"; it is open while `apps-gateway-secret:` refs already sit in the same table (section 4).

## 9. Version awareness (G-18)

- Status reads the version from the landing page text, regex `Version\s+(\d[\w.-]*)` after stripping tags (`agents/claude-apps-gateway/status.ts:65-72`), in parallel with readiness (`:26-29`); shown as "Version x" (`apps-gateway.tsx:48`). Optional (`contracts/app.ts:1885`).
- The admin API uses the same read to gate the cost report: `costReportVersion = [2, 1, 317]` and `costReportSupported` (`admin-api.ts:34,66,181-205`). This is the one existing version gate.
- `findAppsGatewayBinary` finds a path only; it reads no version (`sup/gateway-process.ts:60-67`).
- The create's check runs `<binary> --version` and `<binary> gateway --help` under the gateway's env (`sup/create.ts:169-182`), returns `binary: { path, version }` to the form only (`contracts/app.ts:1977`, shown at `shared/apps-gateway-first-run.ts:97`), and stores nothing. `--check` is used only when `--help` lists it (`sup/create.ts:182`).
- The supervisor records no binary version in its events, and the record holds none.
- Where "the gateway version the editors were written against" could hang: a constant beside `AppsGatewayDocument` in `sup/document.ts` (or in `contracts/app.ts` if the type moves), compared with the landing-page version (`readAppsGatewayVersion`) or the `--version` output already run in `checkOwnedAppsGatewayDraft`. The comparison helper to copy is `costReportSupported` (`admin-api.ts:200-205`). A version row could also store the binary version its trial boot ran on, once the trial exists.
