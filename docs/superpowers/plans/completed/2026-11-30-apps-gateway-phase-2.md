# Claude Apps Gateway Management, Phase 2 Implementation Plan

> **Status, 2026-11-30: built and merged as PR 227 (`d68006e8`), not released.** The owner's go-ahead that day was to build it with subagents. The branch is `feat/apps-gateway-spend`, fourteen commits on `main` `71f8273e`, head `98c07558`. A review of the PR by five reviewers and one fix round followed the fourteen, which took the branch to nineteen commits at head `7a8ec400`. The owner had it merged that day once CI was green. What the build ruled, where it departs from this text and what the harness proof showed are under "Build" at the end. The text above that section is the plan as it was written and audited, with two exceptions added to "Global Constraints". The audit's note is under "Audit".

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On the Apps gateway page, an admin of a Claude apps gateway sees what each person has spent against their cap, sets and removes caps, and reads the gateway's audit trail. Anyone signed in sees what the gateway serves them. A gateway can also be given a static admin key, for a view that needs no sign-in.

**Architecture:** One PR of seven commits. A new table in `config.sqlite` holds secret values, and a gateway's record holds only a reference to one. A new core module calls the gateway's admin API with the signed-in person's bearer, or with the stored key when no person can answer, and turns each answer into LLM Router's own types at that boundary. Every admin call answers with one of two shapes: the value and which credential got it, or the reason the section cannot be served. The page gets five sections below Status, in a file of their own.

**Tech Stack:** TypeScript, Electron 45, React, better-sqlite3, `node:test` with `node:assert/strict`.

**Spec:** [`docs/superpowers/specs/2026-11-24-claude-apps-gateway-management.md`](../../specs/2026-11-24-claude-apps-gateway-management.md). Gap id G-4 comes from it. Read "Owner's decisions" (D-1 to D-6), "The data shape", "One page, sections by capability", "Decisions on the researched questions" (O-1, O-3, O-9, O-10) and "Decided after the first acceptance" (O-11) before you start. This plan is the spec's phase 2.

**Built after** [`completed/2026-11-25-apps-gateway-phase-1.md`](2026-11-25-apps-gateway-phase-1.md), merged as PR 221 (`f4556832`). It uses that plan's record, its status and identity module, its web sign-in held in memory, and its page.

**Evidence status.** The plan author read the files named below at `main` `78c0b770` on 2026-11-30. Every gateway answer in "Measured for this plan" was run that day against Claude Code 2.1.332 on the local harness in `--load-test` mode, with a scratch home, and the real home's `settings.json` hashed equal before and after. Anthropic's spend limits page was read the same day. No test in this plan was run by its author. The audit built Tasks 1 and 2 from this text and ran them.

## Decisions this plan rests on

**From the spec, all accepted by the owner.**

- **O-3.** The default admin credential is the signed-in person's bearer. A read key is offered for an unattended, read-only view. A write key is offered and marked as naming no person.
- **O-1.** The cost report is built into Spend behind a version check (2.1.317 or later), with the `effective` route as the fallback for an older gateway.
- **O-9.** A spend console in LLM Router is wanted, though Claude Desktop shows spend limits to gateway admins.
- **O-11.** In the web interface each browser's own sign-in carries its admin work. The session stored on disk for provider traffic is never used for an admin call there. The desktop app has one user and uses the stored session.
- **From the data shape.** A record holds a reference to a secret, never the value. No RPC returns a secret's value. The gateway is the only judge of who is an admin.

**Measured for this plan, 2026-11-30, Claude Code 2.1.332.** Amounts in the spend limit routes are whole-number strings of USD cents. Amounts in the cost report are decimal strings of dollars.

| Call | Answer |
|---|---|
| `GET /v1/organizations/spend_limits` | 200 `{"data":[cap…],"has_more":false,"first_id":"spl_…","last_id":"spl_…"}`. `limit` above 1000 is a 400 |
| A cap | `{"type":"spend_limit","id":"spl_…","created_at":…,"updated_at":…,"scope":{"type":"user","user_id":…} \| {"type":"rbac_group","rbac_group_id":…} \| {"type":"organization"},"amount":"12345" \| null,"currency":"USD","period":"daily" \| "weekly" \| "monthly"}`. A group's cap also has `"pooled_budget": null \| {"amount":"900000","paused":false,"currency":"USD","period_to_date_spend":"0"}` |
| `POST /v1/organizations/spend_limits` with `{"scope":…,"amount":…,"period":…}` | 200 with the cap. A second post for the same scope and period replaces the first and keeps its id |
| The same with `"pooled_budget":{"amount":"900000"}` on a group's monthly cap | 200 with the pool. On a user's cap it is a 400, `Pooled budget fields can only be set on a group-level limit` |
| The same with `"amount":"12.5"`, with `"period":"yearly"`, with an empty group id | 400 each, an error envelope `{"type":"error","error":{"type":"invalid_request_error","message":…},"request_id":…}` whose message names the field |
| `DELETE /v1/organizations/spend_limits/{id}` | 200 `{"type":"spend_limit_deleted","id":…}`. A second delete is a 404 with the envelope and `error.type` `not_found_error` |
| `GET /v1/organizations/spend_limits/effective?period[]=monthly&sort=spend_desc&limit=1` | 200 `{"data":[row…],"next_page":null}`. A row is `{"scope":{"type":"user","user_id":…},"groups":["authors"],"actor":{"type":"user_actor","user_id":…,"name":…,"email_address":…,"deleted":false},"amount":"50000" \| null,"currency":"USD","period":"monthly","source":{"type":"rbac_group","rbac_group_id":"authors"} \| null,"spend_limit_id":"spl_…" \| null,"period_to_date_spend":"0"}`. With no cap on the period, `amount`, `source` and `spend_limit_id` are null |
| `GET /v1/organizations/spend_limits/audit?limit=2` | 200 `{"data":[event…],"has_more":true}`, newest first. An event is `{"type":"audit_event","id":"5","created_at":…,"actor":"oidc:<sub>" \| "admin-key:dev","action":"spend_limit.upsert" \| "spend_limit.delete","target_id":"spl_…","before":cap \| null,"after":cap \| null,"reason":null}`. The caps inside carry no `type` |
| `GET /v1/organizations/analytics/cost?starting_at=2026-10-31T00:00:00Z&ending_at=2026-12-01T00:00:00Z&time_bucket_width=1d` | 200 `{"data":[{"starting_at":"2026-11-30T00:00:00Z","ending_at":"2026-12-01T00:00:00Z","group":{},"cost":{"currency":"USD","amount":"0.000000","list_amount":"0.000000","requests":null}}],"has_more":false,"next_page":null,"data_refreshed_at":…}`. Only a day with a request has a row. A range over 31 days, a timestamp with no zone and a `time_bucket_width` other than `1d` are each a 400 |
| Any admin route with `x-api-key` set to the harness's write key | The same answers. A delete made with it is audited as `admin-key:dev` |
| The same with a key the gateway does not know | 401 with the envelope, `missing or invalid admin credentials` |
| `GET /v1/models`, `GET /api/oauth/usage` with `x-api-key` | 401 `invalid token`. An admin key serves the admin routes only |
| `GET /v1/models`, a bearer | 200 `{"data":[{"type":"model","id":…,"display_name":…,"max_input_tokens"?:…}…]}` |
| `GET /api/oauth/usage`, a bearer, with a monthly cap of 50000 | 200 `{"extra_usage":{"is_enabled":true,"monthly_limit":50000,"used_credits":0,"utilization":0,"currency":"USD"},"limits":[{"kind":"spend","group":"monthly","percent":0,"resets_at":"2026-12-01T00:00:00.000Z","severity":"normal","is_active":true}]}`. With no cap, `monthly_limit` is null and `limits` is empty |
| `GET /managed/settings`, a bearer, no `managed:` block | 404 `not configured`, with the header `x-cc-gateway-version: 2.1.332` |

**Not measured, and said so where it matters.** A read key, since the harness has none: Anthropic's page says it is GET-only and does not give the status of a refused write. Task 7 adds one to the harness and runs it. A gateway with a `managed:` block: the body of a 200 from `/managed/settings` was not seen. A spend figure other than zero: load-test replies cost nothing.

**Plan author, changeable in review without reopening the plan.**

- **The secrets store is one table, `secrets`, in `config.sqlite`, with the value stored as it is.** `api_keys` already stores key values the same way, in a file the repository keeps at mode 0600. Encrypting one table and not the other would protect nothing.
- **A stored admin key is checked against the gateway before it is saved.** One `GET /v1/organizations/spend_limits?limit=1` with the key: 200 saves it, 401 or 403 refuses it in the gateway's own words, 404 says the gateway has no admin API. The call cannot tell a read key from a write key, so the person says which it is.
- **Saving or clearing a key is two writes, ordered so a crash leaves at worst a secret no record points to.** Save writes the new secret, then the record, then deletes the old secret. Clear and Remove write the record first, then delete the secret.
- **The bearer goes first, and the key answers only when no person can.** An admin call uses the signed-in person's bearer when there is a session. When there is none, or the gateway answers that bearer with 401 or 403, the stored key is used if there is one. Every answer says which credential got it, and the page shows that beside the section. A change made with a key names no person, and the page says so before the change, as O-3 asks.
- **A read-only key never sends a write.** With no admin bearer and a key marked read, a create or delete is refused in LLM Router with a line that says to sign in as an admin.
- **Every admin call answers `ok` or `unavailable`, and throws only for a fault.** `unavailable` carries one of four reasons (`signed-out`, `not-admin`, `no-admin-api`, `read-only-key`) and the gateway's own message where it gave one. A section shows that reason. A network error, a 5xx or an answer LLM Router cannot read is thrown and shown as an error.
- **Deleting a cap that is already gone succeeds.** The gateway's 404 `not_found_error` on a delete reads as done, so two windows that delete the same cap both end in the same state.
- **Admin requests name a gateway by its record's id.** The key hangs off the record, so core looks the record up. Phase 1's status and identity calls keep naming an address.
- **Amounts cross the RPC as numbers.** Cents for caps and spend, dollars for the cost report, parsed where the gateway's answer is read. The page formats them.
- **Spend shows one period at a time, the 200 highest spenders, and the organisation's cost per day for the last 31 days.** A longer list says it was cut. Per-person cost by day is left to phase 3, which joins it with LLM Router's own usage.
- **The cost report is asked for only when the landing page's version is 2.1.317 or later, or unknown.** A 404 from it, on a gateway whose version could not be read, reads as "no cost report". The effective rows are always shown.
- **Audit shows 100 events and loads older ones on request.** The gateway's `after_id` does that.
- **Served to me uses the person's bearer only.** An admin key is refused by those three routes (measured). The managed settings are shown as the text the gateway sent, capped at 64 KiB.
- **The provider form's link is a line of text.** A gateway candidate in the provider form whose host is also on the Apps gateway page says so and opens that page. The spec asks for the link and phase 1 left it for this phase. A candidate carries no address, only the id `claude-apps-gateway:<host slug>`, so the match is on that slug.
- **An admin call never drops a web sign-in.** The session resolver already forgets a handle whose refresh is refused, and the identity read already drops a bearer the gateway rejects. When a section answers `signed-out` while the page holds a handle, the page re-reads the view, and that read clears the handle and says the sign-in ended.
- **Removing a cap asks in the row.** The page has no confirm control and nothing in the interface calls `window.confirm`. The row shows "Remove this cap?" with Yes and No, which a static render can show.
- **An entry whose key this version cannot read loses the key at the next repair write.** `loadAppConfig`'s repair writes the parsed list, as it does for phase 1's entries, and the secret is then left with no record. The fork has no consumers, so nothing guards it.

## Global Constraints

- The fork has no consumers. No compatibility path and no migration of old data.
- Never weigh upstream parity.
- LLM Router never writes `~/.claude.json`. No test starts `claude`.
- Double quotes, semicolons, two-space indent. Object keys and type members alphabetized where the surrounding file does it. `type` aliases. No comments except a non-obvious why.
- Tests are `node:test` with `node:assert/strict`, named by behaviour. Core tests are `*.test.mjs`. UI tests are `*.test.ts` or `*.test.tsx`.
- One test file: `node build/test.mjs <pkg> && node --test .test-dist/<pkg>/test/<unit|integration|component>/<path>.test.js`. Never pass `--scope`. Check the build's exit code before you read a test result.
- Read a file with Read before you change it, so its path-scoped rule under `.claude/rules/` loads.
- No test needs Docker, the `claude` binary or the network. A fake gateway listens on `127.0.0.1:0`. Each test file that needs one has its own, as `claude-apps-gateway-status.test.mjs` does.
- No new test, script or doc names a real host or holds a real key or token.
- English only. The page says "Claude apps gateway" in body text and "Apps gateway" as its name. No Anthropic logo.
- Every new name contains `AppsGateway` or `appsGateway`, except the plain money helpers of Task 6. `gateway` and `GatewayStatus` are LLM Router's internal gateway, and `ClaudeAppGateway*` is the Claude Desktop feature. *Ruled in the build, 2026-11-30: the rule binds exported names. A helper or constant private to its module is exempt. Two sets of exported names are exceptions beside the money helpers. The secrets store's names (`secrets`, `readSecret`, `replaceSecret`, `deleteSecret` and the three `*PersistedSecret` wrappers) stand as Task 1 gives them, since phase 5 uses the table for other secrets. The helpers `answer-shape.ts` exports stand too: two files of one folder share them and nothing else imports them.*
- No new module goes under `packages/core/src/gateway/`.
- Every new RPC method lands in all of: `contracts/app.ts`, `contracts/ipc-channels.ts`, the handler in `electron/src/main/ipc.ts`, `electron/src/main/preload.ts`, `ui/src/types/electron.d.ts`, `ui/src/web-client-bridge.ts`, and `rpcHandlers` in `web/management-server.ts`. `tests/architecture/web-rpc-contract.test.mjs` fails if a bridge method has no handler there, or a preload channel has none in the main process. It finds the handlers under the exact line `const rpcHandlers: Record<string, RpcHandler> = {`, with keys indented two spaces. Run `npm run test:architecture`.
- A gateway call made for this plan follows no redirect, reads at most 64 KiB and gives up after 5 seconds, except the caps list and the effective rows, which read at most 2 MiB. *Ruled in the build, 2026-11-30: the audit read is a third route that reads at most 2 MiB.*
- No RPC result, log line or error message carries a secret's value. The key a person types reaches core once, in the request that saves it.
- UI component tests render with `renderToStaticMarkup`, as `.claude/rules/tests.md` says. The repository has no DOM test library, so no test clicks or waits for an effect. Whatever a click does is a function in `shared/` that takes the `api` and is tested as a function.
- A new view does not go into `providers.tsx`. The renderer imports from core only `@llmr/core/contracts/*` and the other modules `.claude/rules/ui.md` lists.
- Merging needs the owner's word. The repository is public. Describe a change by what the code does.

## Review Focus

Each line is a condition no task's first test covers. The test that pins it is in the step named at the end.

1. A key the person typed must not come back in any RPC answer, the saved config and an error message included. Task 2, Step 1, and Task 5, Step 1.
2. In the web interface, a session stored on disk must never carry an admin call. With no handle and no key, every admin call answers `signed-out`. Task 5, Step 1.
3. A person who is signed in and is not an admin, on a gateway with a stored key. The key answers, and the answer says `via: "key"`. Task 3, Step 1.
4. A write with only a read key. Nothing is sent to the gateway. Task 3, Step 1.
5. A gateway with no admin API. Every admin section reads `no-admin-api`, and Served to me still works. Task 3, Step 1, and Task 4, Step 1.
6. A cap amount the gateway would refuse (a fraction of a cent, a negative, a pool on a user's cap). The form refuses it before a call, and a refusal from the gateway shows the gateway's message. Task 6, Step 1, and Task 3, Step 1.
7. A cap with no limit (`amount: null`) and a person with no cap at all. Neither may read as a cap of zero, which blocks every request. Task 3, Step 1, and Task 6, Step 1.
8. Removing a gateway that has a stored key. The secret is deleted with the record. Task 2, Step 1.
9. An answer larger than the cap, or one that is not the JSON the route gives. It is thrown as a fault and never read as an empty list. Task 3, Step 1.
10. A gateway older than 2.1.317. The cost report is not asked for, and the rows still show. Task 3, Step 1.
11. A web sign-in that ends while a section is open. The section reads `signed-out`, and the page is told once so it re-reads the view. Task 6, Step 1, the test of `appsGatewaySignInEnded`.
12. Two windows that delete the same cap. Both end with the cap gone and no error. Task 3, Step 1.

## Where this fits

| Branch | Tasks | Build it |
|---|---|---|
| `feat/apps-gateway-spend` | 1 to 7, one commit each | After the owner's word. Nothing else open edits these files: no PR is open on `main` but Renovate's. If reviewers cannot hold seven commits, split after Task 5: Tasks 1 to 5 are core with tests and no interface, Tasks 6 and 7 are the page and the proof |

## Not in this plan

- **People, the join with LLM Router's own usage.** Phase 3.
- **Anything about a gateway LLM Router runs.** Phases 4a to 7. `ManagedAppsGateway` stays `mode: "remote"` only.
- **Secrets of the config document.** Phase 5. The table built here is the one it will use.
- **Pausing a pooled budget.** The `paused` flag is shown. The call that sets it was not run.
- **Editing a cap in place.** A second create for the same scope and period replaces the first, so the form does that.
- **F-GATEWAY-54** (a 503 from the token route) and the other open rows of the register. Each waits on the owner.
- **The page's layout, dark mode and focus ring (F-UI-10).** Task 7 looks at the new sections in a browser. The whole page's look stays with the VM pass.

## File Structure

| File | What it is |
|---|---|
| `packages/core/src/config/config-repository.ts` (modify) | The `secrets` table and three methods on it |
| `packages/core/src/config/config.ts` (modify) | The record's `adminKey`, its save and clear, the secret removed with the record |
| `packages/core/src/contracts/app.ts` (modify) | Every type that crosses the RPC |
| `packages/core/src/agents/claude-apps-gateway/admin-api.ts` (create) | The credential rule, the admin calls, the parse of each answer |
| `packages/core/src/agents/claude-apps-gateway/served.ts` (create) | Models, managed settings and usage as the signed-in person |
| `packages/core/src/agents/claude-apps-gateway/admin-key.ts` (create) | The check of a key against the gateway before it is saved |
| `packages/core/src/agents/claude-apps-gateway/desktop.ts` (modify) | The desktop app's session for an admin call |
| `packages/core/src/web/management-server.ts`, `contracts/ipc-channels.ts`, `packages/electron/src/main/ipc.ts`, `preload.ts`, `packages/ui/src/types/electron.d.ts`, `packages/ui/src/web-client-bridge.ts` (modify) | The eight new methods |
| `packages/ui/src/pages/home/shared/apps-gateway-admin.ts` (create) | Money formats, the cap form's check, the load of each section |
| `packages/ui/src/pages/home/components/apps-gateway-admin.tsx` (create) | The five sections |
| `packages/ui/src/pages/home/components/apps-gateway.tsx` (modify) | Renders the sections below "Signed in" |
| `packages/ui/src/pages/home/components/providers.tsx` (modify) | The one line that links a provider to its gateway's record |
| `scripts/claude-apps-gateway-dev.mjs`, `docker/claude-apps-gateway/README.md`, `docs/src/content/docs/en/guides/claude-apps-gateway.md` (modify) | A read key in the harness, the proof's record, the guide |

---

### Task 1: The secrets store

**Files:**
- Modify: `packages/core/src/config/config-repository.ts` (`createSchema`, `ConfigRepository`, the exported wrappers)
- Test: `packages/core/test/unit/config/secrets-store.test.mjs` (create)

**Interfaces:**
- Produces, on `ConfigRepository`: `readSecret(ref: string): Promise<string | undefined>`, `replaceSecret(ref: string, value: string): Promise<void>`, `deleteSecret(ref: string): Promise<void>`.
- Produces, exported: `loadPersistedSecret(ref)`, `replacePersistedSecret(ref, value)`, `deletePersistedSecret(ref)`, each a call on `configRepository`, as `loadPersistedRuntimeState` and its neighbours are.

- [ ] **Step 1: Write the failing tests** in `secrets-store.test.mjs`, each on `new ConfigRepository(dbFile)`, where `dbFile` is `path.join(mkdtempSync(path.join(os.tmpdir(), "llmr-secrets-store-")), "config.sqlite")`, made in `beforeEach`. Import `ConfigRepository` from the repository module. The neighbouring tests use the module's one instance and are no model for this.

```js
test("a secret that was stored is read back", async () => {
  await repository.replaceSecret("ref-1", "value-1");
  assert.equal(await repository.readSecret("ref-1"), "value-1");
});
test("storing a secret under a reference in use replaces it", async () => {
  await repository.replaceSecret("ref-1", "value-1");
  await repository.replaceSecret("ref-1", "value-2");
  assert.equal(await repository.readSecret("ref-1"), "value-2");
});
test("a deleted secret and one never stored both read as undefined", async () => {
  await repository.replaceSecret("ref-1", "value-1");
  await repository.deleteSecret("ref-1");
  assert.equal(await repository.readSecret("ref-1"), undefined);
  assert.equal(await repository.readSecret("ref-2"), undefined);
});
test("a stored secret is in no setting and no key list", async () => {
  await repository.replaceAppConfig({ PORT: 3456 });
  await repository.replaceSecret("ref-1", "value-1");
  assert.equal(JSON.stringify(await repository.readAppConfig()).includes("value-1"), false);
  assert.deepEqual(await repository.listApiKeys(), []);
});
test("an empty reference or an empty value is refused", async () => {
  await assert.rejects(repository.replaceSecret("", "value-1"), /reference/);
  await assert.rejects(repository.replaceSecret("ref-1", ""), /value/);
});
test("the database file stays private after a secret is stored", { skip: process.platform === "win32" }, async () => {
  await repository.replaceSecret("ref-1", "value-1");
  assert.equal(statSync(dbFile).mode & 0o777, 0o600);
});
```

- [ ] **Step 2: Run them and see them fail**

Run: `node build/test.mjs core && node --test .test-dist/core/test/unit/config/secrets-store.test.js`
Expected: FAIL, `repository.replaceSecret is not a function`.

- [ ] **Step 3: Add the table and the three methods.** In `createSchema`, beside `api_keys`:

```sql
CREATE TABLE IF NOT EXISTS secrets (
  ref TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

`replaceSecret` trims neither argument, throws `A secret needs a reference.` or `A secret needs a value.` for an empty one, writes with `INSERT … ON CONFLICT(ref) DO UPDATE`, and ends with `secureDatabaseFilePermissions(this.dbFile)` as every other write here does. `readSecret` is `SELECT value FROM secrets WHERE ref = ? LIMIT 1` and `deleteSecret` is `DELETE FROM secrets WHERE ref = ?`. Add the three exported wrappers. Nothing pins the list of tables: no test reads `sqlite_master`, and the legacy migration copies only `app_config` and `api_keys` rows.

- [ ] **Step 4: Run the tests and see them pass.** Same command. Expected: PASS, 6 tests (5 on Windows).

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/config/config-repository.ts packages/core/test/unit/config/secrets-store.test.mjs
git commit -m "feat(config): a table that holds secret values by reference"
```

### Task 2: A static admin key on a gateway's record

**Files:**
- Modify: `packages/core/src/contracts/app.ts` (`ManagedAppsGateway`)
- Modify: `packages/core/src/config/config.ts` (`parseAppsGateways`, `removeAppsGateway`, two new functions)
- Create: `packages/core/src/agents/claude-apps-gateway/admin-key.ts`
- Test: `packages/core/test/unit/config/apps-gateways-admin-key.test.mjs` (create), `packages/core/test/unit/agents/claude-apps-gateway-admin-key.test.mjs` (create)

**Interfaces:**
- Consumes: Task 1's three wrappers.
- Produces, in `contracts/app.ts`:

```ts
export type AppsGatewayAdminKeyAccess = "read" | "write";
export type ManagedAppsGateway = {
  adminKey?: { access: AppsGatewayAdminKeyAccess; keyRef: string };
  id: string;
  mode: "remote";
  name: string;
  url: string;
};
export type AppsGatewayAdminKeyRequest = { access: AppsGatewayAdminKeyAccess; gatewayId: string; key: string };
```

- Produces, in `config.ts`: `setAppsGatewayAdminKey(gatewayId: string, key: string, access: AppsGatewayAdminKeyAccess): Promise<ManagedAppsGateway[]>`, `clearAppsGatewayAdminKey(gatewayId: unknown): Promise<ManagedAppsGateway[]>`, `readAppsGatewayAdminKey(gateway: ManagedAppsGateway): Promise<string | undefined>`.
- Produces, in `admin-key.ts`: `saveAppsGatewayAdminKey(request: unknown): Promise<ManagedAppsGateway[]>`.

- [ ] **Step 1: Write the failing tests.**

In `apps-gateways-admin-key.test.mjs`, against the real config module, as `apps-gateways-config.test.mjs` does. A test file gets one temporary home for all its tests, so gateways pile up: each test adds its own gateway at an address no other test uses (`https://gw-1.example.test`, `https://gw-2.example.test`, …) and finds its record in a returned list by id, never by index. `added(list, id)` below is `list.find((gateway) => gateway.id === id)`.

```js
test("a saved key is on the record as a reference, and its value is in no config", async () => {
  const gateway = (await addAppsGateway({ name: "Team", url: "https://gw-1.example.test" })).find((item) => item.url === "https://gw-1.example.test");
  const saved = added(await setAppsGatewayAdminKey(gateway.id, "key-value-1", "read"), gateway.id);
  assert.equal(saved.adminKey.access, "read");
  assert.notEqual(saved.adminKey.keyRef, "key-value-1");
  assert.equal(JSON.stringify(await loadAppConfig()).includes("key-value-1"), false);
  assert.equal(await readAppsGatewayAdminKey(saved), "key-value-1");
});
test("saving a second key replaces the first and deletes its secret", async () => {
  // gateway: this test's own, added at https://gw-2.example.test
  const first = added(await setAppsGatewayAdminKey(gateway.id, "key-value-1", "read"), gateway.id).adminKey.keyRef;
  const second = added(await setAppsGatewayAdminKey(gateway.id, "key-value-2", "write"), gateway.id).adminKey;
  assert.equal(second.access, "write");
  assert.equal(await loadPersistedSecret(first), undefined);
  assert.equal(await loadPersistedSecret(second.keyRef), "key-value-2");
});
test("clearing a key takes it off the record and deletes its secret", async () => { /* adminKey is undefined, loadPersistedSecret(ref) is undefined */ });
test("removing a gateway deletes its key's secret", async () => { /* removeAppsGateway(id), then loadPersistedSecret(ref) is undefined */ });
test("a key for a gateway that is not listed is refused", async () => {
  await assert.rejects(setAppsGatewayAdminKey("missing", "key-value-1", "read"), /not listed/);
});
test("saving a key does not change the config's revision", async () => { /* appConfigRevision before and after are equal */ });
test("a record whose key has an unknown access is read without the key", () => {
  assert.equal(parseAppsGateways([{ adminKey: { access: "owner", keyRef: "r" }, id: "a", name: "A", url: "https://gw.example.test" }])[0].adminKey, undefined);
});
```

In `claude-apps-gateway-admin-key.test.mjs`, with a fake gateway whose `GET /v1/organizations/spend_limits` answers by the `x-api-key` it is sent:

```js
test("a key the gateway accepts is saved", async () => { /* 200: the result's record has adminKey.access "write" */ });
test("a key the gateway refuses is not saved, and the gateway's words are shown", async () => {
  await assert.rejects(saveAppsGatewayAdminKey({ access: "read", gatewayId, key: "wrong" }), /missing or invalid admin credentials/);
  assert.equal(added((await loadAppConfig()).appsGateways, gatewayId).adminKey, undefined);
});
test("a gateway with no admin API refuses every key", async () => { /* 404 text "not found": rejects with /no admin API/ */ });
test("a request with no key, or an access that is neither read nor write, is refused before any call", async () => { /* the fake gateway saw no request */ });
test("a gateway that cannot be reached is named in the error, and the key is not", async () => { /* a closed port: the message matches /Could not reach http:\/\/127\.0\.0\.1:\d+ to check the key/ and does not include the key's value */ });
```

- [ ] **Step 2: Run them and see them fail.**

Run: `node build/test.mjs core && node --test .test-dist/core/test/unit/config/apps-gateways-admin-key.test.js .test-dist/core/test/unit/agents/claude-apps-gateway-admin-key.test.js`
Expected: the build fails and no test runs (`node build/test.mjs core` exits 1), since `admin-key.ts` and the new exports do not exist.

- [ ] **Step 3: Implement.**

`parseAppsGateways` keeps `adminKey` only when `access` is `read` or `write` and `keyRef` is a non-empty string. `setAppsGatewayAdminKey` runs inside `enqueueAppConfigWrite`. It throws `This gateway is not listed.` when the list `loadAppConfig()` returns has no record with the id, before it writes anything. Then, in this order: `replacePersistedSecret(randomUUID(), key)`, `updatePersistedAppConfig` writing the record's `adminKey` and reading the reference the stored entry held before, and `deletePersistedSecret` of that earlier reference. `clearAppsGatewayAdminKey` and `removeAppsGateway` write the record first and delete the secret after. All three change stored entries as objects, as `addAppsGateway` does, so an entry this version cannot read is written back as it was.

`saveAppsGatewayAdminKey` reads the record from `loadAppConfig()`, sends `GET {url}/v1/organizations/spend_limits?limit=1` with `x-api-key` through `gatewayRequest` with `{ maxBytes: 65536, redirect: "manual", timeoutMs: 5000 }`, and on 200 calls `setAppsGatewayAdminKey`. On 401 or 403 it throws the gateway's `error.message`, or `The gateway does not accept this key.` when the answer has none. On 404 it throws `This gateway has no admin API.`. On anything else it throws `The gateway answered <status> to the key check.`. A request that throws is rethrown as `Could not reach <url> to check the key: <message>`, because `gatewayRequest` passes on undici's bare `fetch failed`, which names nothing. A request with no key, or an access that is neither `read` nor `write`, throws `An admin key needs a value.` or `An admin key is read or write.` before any call.

- [ ] **Step 4: Run the tests and see them pass.** Same command. Also run `apps-gateways-config.test.js` and `apps-gateways-unreadable-config.test.js`: PASS, unchanged.

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/contracts/app.ts packages/core/src/config/config.ts packages/core/src/agents/claude-apps-gateway/admin-key.ts packages/core/test/unit/config/apps-gateways-admin-key.test.mjs packages/core/test/unit/agents/claude-apps-gateway-admin-key.test.mjs
git commit -m "feat(apps-gateway): a gateway's record can hold a static admin key, checked before it is saved"
```

### Task 3: The admin API client

**Files:**
- Modify: `packages/core/src/contracts/app.ts`
- Create: `packages/core/src/agents/claude-apps-gateway/admin-api.ts`
- Modify: `packages/core/src/agents/claude-apps-gateway/status.ts` (export the version read)
- Test: `packages/core/test/unit/agents/claude-apps-gateway-admin-api.test.mjs` (create)

**Interfaces:**
- Consumes: `gatewayRequest`, `ClaudeAppsGatewayAdminSession`, `claudeAppsGatewaySessionExpired` from `session-store.ts`. `readAppsGatewayAdminKey` from Task 2.
- Produces, in `contracts/app.ts`:

```ts
export type AppsGatewayCapPeriod = "daily" | "monthly" | "weekly";
export type AppsGatewayCapScope =
  | { type: "organization" }
  | { groupId: string; type: "group" }
  | { type: "user"; userId: string };
export type AppsGatewayCap = {
  amountCents: number | null;
  id: string;
  period: AppsGatewayCapPeriod;
  pooledBudget?: { amountCents: number; paused: boolean; spentCents: number };
  scope: AppsGatewayCapScope;
  updatedAt: string;
};
export type AppsGatewayCapDraft = {
  amountCents: number | null;
  period: AppsGatewayCapPeriod;
  pooledBudgetCents?: number;
  scope: AppsGatewayCapScope;
};
export type AppsGatewaySpendRow = {
  capCents: number | null;
  email?: string;
  groups: string[];
  name?: string;
  source?: AppsGatewayCapScope;
  spentCents: number;
  userId: string;
};
export type AppsGatewaySpend = {
  costByDay?: Array<{ costUsd: number; day: string }>;
  costUnavailable?: string;
  more: boolean;
  period: AppsGatewayCapPeriod;
  rows: AppsGatewaySpendRow[];
};
export type AppsGatewayAuditEvent = {
  action: string;
  actor: string;
  after?: Omit<AppsGatewayCap, "updatedAt">;
  at: string;
  before?: Omit<AppsGatewayCap, "updatedAt">;
  id: string;
  targetId: string;
};
export type AppsGatewayAudit = { events: AppsGatewayAuditEvent[]; more: boolean };
export type AppsGatewayAdminUnavailable = "no-admin-api" | "not-admin" | "read-only-key" | "signed-out";
export type AppsGatewayAdminResult<T> =
  | { state: "ok"; value: T; via: "bearer" | "key" }
  | { message?: string; reason: AppsGatewayAdminUnavailable; state: "unavailable" };
export type AppsGatewayAdminRequest = { adminHandle?: string; gatewayId: string };
export type AppsGatewaySpendRequest = AppsGatewayAdminRequest & { period: AppsGatewayCapPeriod };
export type AppsGatewayCapCreateRequest = AppsGatewayAdminRequest & { draft: AppsGatewayCapDraft };
export type AppsGatewayCapDeleteRequest = AppsGatewayAdminRequest & { capId: string };
export type AppsGatewayAuditRequest = AppsGatewayAdminRequest & { afterId?: string };
```

- Produces, in `admin-api.ts`. `target` is `{ gateway: ManagedAppsGateway; session: ClaudeAppsGatewayAdminSession | undefined }`, and each handler in Task 5 builds it:

```ts
export type AppsGatewayAdminTarget = { gateway: ManagedAppsGateway; session: ClaudeAppsGatewayAdminSession | undefined };
export function readAppsGatewayCaps(target: AppsGatewayAdminTarget): Promise<AppsGatewayAdminResult<{ caps: AppsGatewayCap[]; more: boolean }>>;
export function createAppsGatewayCap(target: AppsGatewayAdminTarget, draft: unknown): Promise<AppsGatewayAdminResult<AppsGatewayCap>>;
export function deleteAppsGatewayCap(target: AppsGatewayAdminTarget, capId: unknown): Promise<AppsGatewayAdminResult<{ deleted: true }>>;
export function readAppsGatewaySpend(target: AppsGatewayAdminTarget, period: unknown, nowMs?: number): Promise<AppsGatewayAdminResult<AppsGatewaySpend>>;
export function readAppsGatewayAudit(target: AppsGatewayAdminTarget, afterId?: unknown): Promise<AppsGatewayAdminResult<AppsGatewayAudit>>;
```

- Produces, in `status.ts`: `readAppsGatewayVersion(gatewayUrl: string): Promise<string | undefined>`, the landing page read that `readAppsGatewayStatus` already does, moved into a function both use. It answers undefined for any failure.

- [ ] **Step 1: Write the failing tests** in `claude-apps-gateway-admin-api.test.mjs`. The fake gateway records each request's method, path, query, `authorization`, `x-api-key` and body, and answers from a table the test sets. Its bodies are the ones in "Measured for this plan". A key is put on the record with `setAppsGatewayAdminKey`, so the test uses the temporary home.

The credential rule:

```js
test("a signed-in admin's bearer carries the call, and the answer says so", async () => {
  const result = await readAppsGatewayCaps({ gateway, session });
  assert.equal(result.state, "ok");
  assert.equal(result.via, "bearer");
  assert.equal(requests[0].authorization, "Bearer access-1");
  assert.equal(requests[0].apiKey, undefined);
});
test("with nobody signed in, the stored key carries the call", async () => { /* via "key", x-api-key sent, no authorization */ });
test("a bearer the gateway answers with 401 falls back to the stored key", async () => { /* two requests, via "key" */ });
test("a bearer the gateway answers with 401 and no stored key reads as not an admin, in the gateway's words", async () => {
  assert.deepEqual(await readAppsGatewayCaps({ gateway, session }), { message: "missing or invalid admin credentials", reason: "not-admin", state: "unavailable" });
});
test("nobody signed in and no key reads as signed out, and nothing is sent", async () => { /* reason "signed-out", requests.length 0 */ });
test("a session past its end with no refresh token is not used", async () => { /* reason "signed-out" */ });
test("a 404 with no error envelope reads as no admin API", async () => { /* body "not found": reason "no-admin-api" */ });
test("a write with only a read key is refused before any call", async () => {
  assert.equal((await createAppsGatewayCap({ gateway: readKeyGateway, session: undefined }, draft)).reason, "read-only-key");
  assert.equal(requests.length, 0);
});
test("a write by a person who is not an admin, with a read key stored, sends the bearer once and never the key", async () => { /* one request, reason "read-only-key" */ });
```

The parse of each answer:

```js
test("a cap list is read into cents, scopes and pools", async () => {
  // the three caps of the measured list: a user's daily 12345, a group's monthly 50000 with a pool of 900000, the organisation's weekly null
  assert.deepEqual(result.value.caps[1], { amountCents: 50000, id: "spl_b", period: "monthly", pooledBudget: { amountCents: 900000, paused: false, spentCents: 0 }, scope: { groupId: "authors", type: "group" }, updatedAt: "2026-11-30T06:24:54.258Z" });
  assert.equal(result.value.caps[2].amountCents, null);
  assert.equal(requests[0].query, "limit=1000");
});
test("a create sends the gateway's body and reads the cap back", async () => {
  await createAppsGatewayCap(target, { amountCents: 50000, period: "monthly", pooledBudgetCents: 900000, scope: { groupId: "authors", type: "group" } });
  assert.deepEqual(JSON.parse(requests[0].body), { amount: "50000", period: "monthly", pooled_budget: { amount: "900000" }, scope: { rbac_group_id: "authors", type: "rbac_group" } });
});
test("a cap with no limit is sent as null, never as zero", async () => { /* amountCents null: body.amount === null */ });
test("a draft with a fraction of a cent, a negative amount, an unknown period, an empty group or a pool on a user's cap is refused before any call", async () => { /* each rejects, requests.length 0 */ });
test("the gateway's refusal of a create is thrown with its message", async () => {
  await assert.rejects(createAppsGatewayCap(target, draft), /Pooled budget fields can only be set on a group-level limit/);
});
test("a delete answers deleted, and a cap already gone answers the same", async () => { /* 200 spend_limit_deleted, then 404 not_found_error: both { deleted: true } */ });
test("a cap id that is not the gateway's kind is refused before any call", async () => { /* "../x" and "": rejects, requests.length 0 */ });
test("spend rows are read with the cap, its source and the spend, and a person with no cap has a null cap", async () => {
  assert.deepEqual(result.value.rows[0], { capCents: 50000, email: "kilgore@kilgore.trout", groups: ["authors"], name: "Kilgore Trout", source: { groupId: "authors", type: "group" }, spentCents: 0, userId: "sub-1" });
  assert.equal(result.value.rows[1].capCents, null);
  assert.equal(result.value.rows[1].source, undefined);
  assert.equal(requests.find((r) => r.path.endsWith("/effective")).query, "period%5B%5D=monthly&sort=spend_desc&limit=200");
});
test("a longer list of spenders says it was cut", async () => { /* next_page "abc": more === true */ });
test("the cost report covers the 31 days that end tomorrow, by day", async () => {
  // nowMs is 2026-11-30T06:00:00Z
  const cost = requests.find((r) => r.path.endsWith("/analytics/cost"));
  assert.equal(cost.query, "starting_at=2026-10-31T00%3A00%3A00Z&ending_at=2026-12-01T00%3A00%3A00Z&time_bucket_width=1d");
  assert.deepEqual(result.value.costByDay, [{ costUsd: 1.25, day: "2026-11-30" }]);
});
test("a gateway older than 2.1.317 is not asked for the cost report", async () => { /* landing page "Version 2.1.316": no cost request, costUnavailable matches /2\.1\.317/, rows present */ });
test("a gateway whose version cannot be read is asked, and a 404 reads as no cost report", async () => { /* costUnavailable set, rows present */ });
test("a cost report that fails does not hide the rows", async () => { /* 500 on cost: costUnavailable set, state "ok" */ });
test("audit events are read newest first with their before and after", async () => {
  assert.deepEqual(result.value.events[0], { action: "spend_limit.delete", actor: "oidc:sub-1", at: "2026-11-30T06:25:27.440Z", before: { amountCents: 12345, id: "spl_a", period: "daily", scope: { type: "user", userId: "sub-1" } }, id: "5", targetId: "spl_a" });
  assert.equal(result.value.more, true);
  assert.equal(requests[0].query, "limit=100");
});
test("older audit events are asked for after an id", async () => { /* afterId "5": query "limit=100&after_id=5" */ });
```

The faults:

```js
test("an answer that is not the route's JSON is thrown, not read as an empty list", async () => {
  await assert.rejects(readAppsGatewayCaps(target), /could not read/); // 200 with "<html>", and 200 with {"data":"x"}
});
test("a 500 is thrown with the route's name and the status", async () => { await assert.rejects(readAppsGatewayAudit(target), /audit.*500/); });
test("a redirect is not followed", async () => { /* 302 to another fake: rejects, the other fake saw nothing */ });
test("no error carries the bearer or the key", async () => { /* each rejection's message includes neither value */ });
```

- [ ] **Step 2: Run them and see them fail.**

Run: `node build/test.mjs core && node --test .test-dist/core/test/unit/agents/claude-apps-gateway-admin-api.test.js`
Expected: FAIL, the module does not exist.

- [ ] **Step 3: Implement `admin-api.ts`.** One private function owns the credential rule and every public function goes through it:

```ts
type AdminCall = { body?: unknown; label: string; maxBytes?: number; method: "DELETE" | "GET" | "POST"; path: string; write: boolean };
async function adminCall(target: AppsGatewayAdminTarget, call: AdminCall): Promise<AppsGatewayAdminResult<{ payload: Record<string, unknown> | undefined; status: number; text: string }>>;
```

The rule, in order. The bearer is tried when `target.session` is set and `claudeAppsGatewaySessionExpired(session)` is false. A status other than 401 and 403 ends there: 404 without an error envelope is `no-admin-api`, anything else is `ok` with `via: "bearer"` and is read by the caller. After a 401 or 403, or with no bearer, the stored key is read with `readAppsGatewayAdminKey`. With no key the answer is `not-admin` with the gateway's message when a bearer was tried, else `signed-out`. With a key marked `read` and `call.write`, the answer is `read-only-key` and nothing more is sent. Otherwise the key is sent as `x-api-key`: 401 or 403 is `not-admin` with the gateway's message, 404 without an envelope is `no-admin-api`, anything else is `ok` with `via: "key"`.

Each public function then reads the `ok` value: a 2xx is parsed, and a field of the wrong type throws `LLM Router could not read the gateway's <label> answer.`. A 400 throws the envelope's `error.message`. A 404 `not_found_error` on the delete is `{ deleted: true }`. Any other status throws `The gateway answered <status> to the <label> call.`. Requests use `{ maxBytes: 65536, redirect: "manual", timeoutMs: 5000 }`, and the caps list and the effective rows use `maxBytes: 2 * 1024 * 1024`.

Cents are read with a parse that accepts a string of digits or a finite number and throws on anything else. A null amount stays null. The gateway's `rbac_group` scope becomes `{ groupId, type: "group" }` and back. A cap id sent in a path must match `/^spl_[A-Za-z0-9]+$/`. A draft is checked before any call: `amountCents` is null or a whole number from 0 up, `pooledBudgetCents` is a whole number above 0 and only on a group's monthly cap, the period is one of the three, a user id or group id is a non-empty string.

The caps list is asked with `limit=1000`, the gateway's most, and `more` is its `has_more`. The effective rows are asked with `period[]=<period>&sort=spend_desc&limit=200`, and `more` is a `next_page` that is not null. The audit is asked with `limit=100`, plus `after_id` when one is given. The cost report is sent no `limit`: that parameter was not run on this route with a value the gateway accepts, and 31 daily rows are under any default.

`readAppsGatewaySpend` reads the effective rows and `readAppsGatewayVersion(gateway.url)` together. The cost call is made with the credential that answered the rows, only when the version is undefined or at least 2.1.317 (compare the three numbers). Its window is 00:00 UTC thirty days before today to 00:00 UTC tomorrow. A row's `day` is the first ten characters of its `starting_at`, and `costUsd` is `Number(cost.amount)`. A cost call that is unavailable, 404 or throws sets `costUnavailable` to one sentence and leaves the rows.

- [ ] **Step 4: Run the tests and see them pass.** Same command. Then `claude-apps-gateway-status.test.js`: PASS, unchanged, since `readAppsGatewayStatus` gives the same answers through the moved function.

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/contracts/app.ts packages/core/src/agents/claude-apps-gateway/admin-api.ts packages/core/src/agents/claude-apps-gateway/status.ts packages/core/test/unit/agents/claude-apps-gateway-admin-api.test.mjs
git commit -m "feat(apps-gateway): read spend, caps and the audit trail from a gateway's admin API"
```

### Task 4: What the gateway serves the signed-in person

**Files:**
- Modify: `packages/core/src/contracts/app.ts`
- Create: `packages/core/src/agents/claude-apps-gateway/served.ts`
- Test: `packages/core/test/unit/agents/claude-apps-gateway-served.test.mjs` (create)

**Interfaces:**
- Produces, in `contracts/app.ts`:

```ts
export type AppsGatewayServed =
  | { state: "signed-out" }
  | {
      managedSettings: { state: "not-configured" } | { state: "configured"; text: string } | { error: string; state: "unknown" };
      models: Array<{ displayName: string; id: string; maxInputTokens?: number }> | { error: string };
      state: "signed-in";
      usage:
        | { caps: Array<{ percent: number; period: string; resetsAt: string }>; monthlyLimitCents: number | null; usedCents: number }
        | { error: string };
      version?: string;
    };
```

- Produces, in `served.ts`: `readAppsGatewayServed(session: ClaudeAppsGatewayAdminSession | undefined): Promise<AppsGatewayServed>`.

- [ ] **Step 1: Write the failing tests**, with a fake gateway answering the three routes with the measured bodies.

```js
test("nobody signed in reads as signed out and nothing is sent", async () => { /* undefined, and an expired session with no refresh token */ });
test("the three answers are read together", async () => {
  assert.deepEqual(served.models[1], { displayName: "claude-sonnet-5-5", id: "claude-sonnet-5-5", maxInputTokens: 1000000 });
  assert.deepEqual(served.managedSettings, { state: "not-configured" });
  assert.deepEqual(served.usage, { caps: [{ percent: 0, period: "monthly", resetsAt: "2026-12-01T00:00:00.000Z" }], monthlyLimitCents: 50000, usedCents: 0 });
  assert.equal(served.version, "2.1.332");
});
test("a person with no cap has a null monthly limit and no caps", async () => { /* monthly_limit null, limits [] */ });
test("managed settings the gateway serves are shown as the text it sent", async () => { /* 200 '{"permissions":{}}': state "configured", that text */ });
test("one route that fails leaves the other two", async () => { /* 500 on /api/oauth/usage: usage.error set, models an array */ });
test("a bearer every route refuses reads as signed out", async () => { /* 401 on all three: { state: "signed-out" } */ });
```

- [ ] **Step 2: Run them and see them fail.**

Run: `node build/test.mjs core && node --test .test-dist/core/test/unit/agents/claude-apps-gateway-served.test.js`
Expected: FAIL, the module does not exist.

- [ ] **Step 3: Implement `readAppsGatewayServed`.** Three GETs at once with the bearer and `{ maxBytes: 65536, redirect: "manual", timeoutMs: 5000 }`: `/v1/models`, `/managed/settings`, `/api/oauth/usage`. `version` is the `x-cc-gateway-version` header of the settings answer. A 404 from the settings route is `not-configured`. `usedCents` is `extra_usage.used_credits` and `monthlyLimitCents` is `extra_usage.monthly_limit`. A cap is a `limits` entry whose `kind` is `spend`, with `period` from its `group`.

- [ ] **Step 4: Run the tests and see them pass.** Same command.

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/contracts/app.ts packages/core/src/agents/claude-apps-gateway/served.ts packages/core/test/unit/agents/claude-apps-gateway-served.test.mjs
git commit -m "feat(apps-gateway): read the models, managed settings and usage a gateway serves the signed-in person"
```

### Task 5: The eight methods, in the desktop app and over the web

**Files:**
- Modify: `packages/core/src/agents/claude-apps-gateway/desktop.ts`
- Modify: `packages/core/src/contracts/app.ts`, `packages/core/src/contracts/ipc-channels.ts`, `packages/core/src/web/management-server.ts`
- Modify: `packages/electron/src/main/ipc.ts`, `packages/electron/src/main/preload.ts`
- Modify: `packages/ui/src/types/electron.d.ts`, `packages/ui/src/web-client-bridge.ts`
- Test: `packages/core/test/unit/web/web-management-server.test.mjs`, `packages/core/test/unit/agents/claude-apps-gateway-desktop.test.mjs` (modify both)

**Interfaces:**
- Consumes: every function of Tasks 2, 3 and 4.
- Produces, on `window.llmr` and as RPC methods of the same names:

```ts
clearAppsGatewayAdminKey: (gatewayId: string) => Promise<ManagedAppsGateway[]>;
createAppsGatewayCap: (request: AppsGatewayCapCreateRequest) => Promise<AppsGatewayAdminResult<AppsGatewayCap>>;
deleteAppsGatewayCap: (request: AppsGatewayCapDeleteRequest) => Promise<AppsGatewayAdminResult<{ deleted: true }>>;
getAppsGatewayAudit: (request: AppsGatewayAuditRequest) => Promise<AppsGatewayAdminResult<AppsGatewayAudit>>;
getAppsGatewayCaps: (request: AppsGatewayAdminRequest) => Promise<AppsGatewayAdminResult<{ caps: AppsGatewayCap[]; more: boolean }>>;
getAppsGatewayServed: (request: AppsGatewayAdminRequest) => Promise<AppsGatewayServed>;
getAppsGatewaySpend: (request: AppsGatewaySpendRequest) => Promise<AppsGatewayAdminResult<AppsGatewaySpend>>;
setAppsGatewayAdminKey: (request: AppsGatewayAdminKeyRequest) => Promise<ManagedAppsGateway[]>;
```

- Produces, in `desktop.ts`: `desktopAppsGatewayAdminTarget(gatewayId: unknown, options?: { configDir?: string }): Promise<AppsGatewayAdminTarget>`. It finds the record in `loadAppConfig().appsGateways`, throws `This gateway is not listed.` when it is not there, and resolves the stored session with `resolveClaudeAppsGatewaySession`, reading a `ClaudeAppsGatewayAuthError` as no session.
- Produces, private to `management-server.ts`: `webAppsGatewayAdminTarget(request: AppsGatewayAdminRequest): Promise<AppsGatewayAdminTarget>`, the same with `resolveAppsGatewayAdminSession(request.adminHandle, gateway.url)` as the session.

- [ ] **Step 1: Write the failing tests.**

In `web-management-server.test.mjs`, beside the tests PR 221 added. Each test starts a server with `startWebManagementServer({ authToken, host: "127.0.0.1", port: 0, startGateway: false })`. The file's `rpc(baseUrl, authToken, method, args)` asserts HTTP 200 and returns `{ ok, value }`, so a test compares `.value`. `webSignIn` gives a handle, and `persistClaudeAppsGatewaySession` with `storedAppsGatewaySession` gives a stored session. Two additions to the file's helpers: `startFakeAppsGateway` records each request's `authorization` and `x-api-key` beside its path and answers the admin routes, and a new `rpcResponse(baseUrl, authToken, method, args)` returns the status and the parsed body without asserting 200. `rpc` below is short for `(await rpc(runtime.url, authToken, …)).value`.

```js
test("an admin call over the web with no handle and no key answers signed out, though a session is stored on disk", async () => {
  // persistClaudeAppsGatewaySession for the gateway's address, then:
  assert.deepEqual(await rpc("getAppsGatewayCaps", [{ gatewayId }]), { reason: "signed-out", state: "unavailable" });
  assert.equal(gatewayRequests.length, 0);
});
test("an admin call over the web carries the browser's own sign-in", async () => { /* a handle from waitClaudeAppsGatewayLogin: authorization is that session's bearer */ });
test("a handle kept for one gateway carries no call to another", async () => { /* reason "signed-out" */ });
test("saving a key over the web returns the records and never the key", async () => {
  const text = JSON.stringify(await rpc("setAppsGatewayAdminKey", [{ access: "read", gatewayId, key: "key-value-1" }]));
  assert.equal(text.includes("key-value-1"), false);
  assert.equal(JSON.stringify(await rpc("getConfig")).includes("key-value-1"), false);
});
test("the record's key reference comes back from the web RPC as it is stored", async () => { /* adminKey.keyRef is the stored uuid, not a masked value */ });
test("served to me over the web uses the handle and not the stored session", async () => { /* no handle: { state: "signed-out" } */ });
test("an admin call for a gateway that is not listed is refused", async () => { /* rpcResponse: status 500, error.message "This gateway is not listed." */ });
test("a key the gateway cannot be asked about is refused without the key in the error", async () => { /* rpcResponse of setAppsGatewayAdminKey against a closed port: status 500, the body does not include the key */ });
test("an admin call that answers not an admin leaves the browser's sign-in in place", async () => { /* 401 on the admin route, then getAppsGatewayIdentity with the same handle is still signed-in */ });
```

In `claude-apps-gateway-desktop.test.mjs`:

```js
test("the desktop app's admin call carries the stored session", async () => { /* target.session.accessToken is the stored one */ });
test("a stored session the gateway will not refresh reads as no session", async () => { /* target.session === undefined */ });
```

- [ ] **Step 2: Run them and see them fail.**

Run: `node build/test.mjs core && node --test .test-dist/core/test/unit/web/web-management-server.test.js .test-dist/core/test/unit/agents/claude-apps-gateway-desktop.test.js`
Expected: the web tests fail with `Unknown LLMR web RPC method: getAppsGatewayCaps`, and the build fails first if the desktop test imports `desktopAppsGatewayAdminTarget` before it exists.

- [ ] **Step 3: Add the eight methods to the seven places.** The channel names follow `appGetAppsGatewayStatus`: `llmr:app:get-apps-gateway-caps` and so on. Each Electron handler builds its target with `desktopAppsGatewayAdminTarget(request.gatewayId)`, and each web handler with `webAppsGatewayAdminTarget(request)`. `getAppsGatewayServed` passes the target's session to `readAppsGatewayServed`. `setAppsGatewayAdminKey` is `saveAppsGatewayAdminKey` in both. No admin handler drops a handle: see "An admin call never drops a web sign-in" above.

- [ ] **Step 4: Run the tests and see them pass.** Same command. Then `npm run typecheck` and `npm run test:architecture`: PASS, with `web-rpc-contract.test.mjs` finding a handler for each of the eight bridge methods and each new channel.

- [ ] **Step 5: Commit**

```bash
git add packages/core/src packages/core/test/unit packages/electron/src/main/ipc.ts packages/electron/src/main/preload.ts packages/ui/src/types/electron.d.ts packages/ui/src/web-client-bridge.ts
git commit -m "feat(apps-gateway): admin calls reach core from the desktop app and from each browser's own sign-in"
```

### Task 6: The five sections on the page

**Files:**
- Create: `packages/ui/src/pages/home/shared/apps-gateway-admin.ts`, `packages/ui/src/pages/home/components/apps-gateway-admin.tsx`
- Modify: `packages/ui/src/pages/home/components/apps-gateway.tsx` (a new prop, the sections below "Signed in")
- Modify: `packages/ui/src/pages/home/App.tsx` (one callback for the page, two props for the provider form)
- Modify: `packages/ui/src/pages/home/components/providers.tsx` (`AddProviderForm`, `LocalAgentProviderImportPanel`)
- Test: `packages/ui/test/unit/apps-gateway-admin.test.ts` (create), `packages/ui/test/component/apps-gateway-admin.test.tsx` (create)

**Interfaces:**
- Consumes: Task 5's eight methods on `window.llmr`.
- Produces, in `shared/apps-gateway-admin.ts`. Everything a click does is here, as a function of the `api`, because a component test cannot click (Global Constraints):

```ts
export type AppsGatewayAdminApi = Pick<NonNullable<Window["llmr"]>,
  "clearAppsGatewayAdminKey" | "createAppsGatewayCap" | "deleteAppsGatewayCap" | "getAppsGatewayAudit" | "getAppsGatewayCaps" | "getAppsGatewayServed" | "getAppsGatewaySpend" | "setAppsGatewayAdminKey">;
export type AppsGatewayCapForm = { amount: string; groupId: string; noLimit: boolean; period: AppsGatewayCapPeriod; pool: string; scope: "group" | "organization" | "user"; userId: string };
export type AppsGatewaySection<T> = { state: "loading" } | { error: string; state: "failed" } | { result: AppsGatewayAdminResult<T>; state: "loaded" };

export function formatCents(cents: number | null): string;                 // 12345 -> "$123.45", null -> "No limit"
export function formatUsd(usd: number): string;                            // 1.25 -> "$1.25"
export function parseDollars(text: string): number | null | undefined;     // "123.45" -> 12345, "" -> null, "1.234" or "-1" or "abc" -> undefined
export function appsGatewayCapDraftError(form: AppsGatewayCapForm): string | undefined;
export function appsGatewayCapDraft(form: AppsGatewayCapForm): AppsGatewayCapDraft;
export function appsGatewayUnavailableLine(reason: AppsGatewayAdminUnavailable, message?: string): string;
export function appsGatewayViaLine(via: "bearer" | "key", who?: string): string;
export function appsGatewayScopeLabel(scope: AppsGatewayCapScope): string; // "Everyone", "Group authors", "User sub-1"
export function appsGatewaySignInEnded(adminHandle: string | undefined, result: { state: string; reason?: string }): boolean;
export function appsGatewayCandidateListed(candidateId: string, gateways: ManagedAppsGateway[]): boolean;

export function loadAppsGatewaySection<T>(read: () => Promise<AppsGatewayAdminResult<T>>): Promise<AppsGatewaySection<T>>;
export function addAppsGatewayCap(api: AppsGatewayAdminApi, request: AppsGatewayAdminRequest, form: AppsGatewayCapForm): Promise<{ error: string } | { caps: AppsGatewaySection<{ caps: AppsGatewayCap[]; more: boolean }> }>;
export function removeAppsGatewayCap(api: AppsGatewayAdminApi, request: AppsGatewayAdminRequest, capId: string): Promise<{ audit: AppsGatewaySection<AppsGatewayAudit>; caps: AppsGatewaySection<{ caps: AppsGatewayCap[]; more: boolean }> }>;
export function loadOlderAppsGatewayAudit(api: AppsGatewayAdminApi, request: AppsGatewayAdminRequest, shown: AppsGatewayAudit): Promise<AppsGatewayAudit>;
```

`appsGatewaySignInEnded` is true only when a handle is held and the result's state is `signed-out`, or `unavailable` with the reason `signed-out`. `appsGatewayCandidateListed` is true when `candidateId` equals `claude-apps-gateway:` plus a listed gateway's host, lower-cased with every character outside `a-z0-9.-` turned into `-`, which is what `claudeAppsGatewayPluginCandidateId` in `providers.tsx` already builds from a plugin. `addAppsGatewayCap` answers `{ error }` for a form the check refuses, for a rejection (the gateway's own message) and for an `unavailable` answer (its line), and otherwise reloads the caps. `loadOlderAppsGatewayAudit` asks with `afterId` set to the last shown event's id and returns the shown events followed by the new ones.

- Produces, in `components/apps-gateway-admin.tsx`: `AppsGatewayAdminSections({ adminHandle, gateway, identity, onChangeKey, onSignInEnded, web })`, which loads and holds the sections, and five exported pieces it renders, each a pure function of its props so a static render shows it: `SpendSection`, `CapsSection`, `AuditSection`, `ServedSection`, `AdminKeySection`.
- Produces, on `AppsGatewayView`: a new prop `onChangeKey: (write: () => Promise<ManagedAppsGateway[]>) => Promise<string | undefined>`. `App.tsx` passes `(write) => persistAppsGateways(write)` beside `onAddGateway`. `layout.tsx` takes `ComponentProps<typeof AppsGatewayView>` and needs no change.
- Produces, on `AddProviderForm` and `LocalAgentProviderImportPanel`: two new props, `appsGateways: ManagedAppsGateway[]` and `onOpenAppsGateway: () => void`. `App.tsx` passes the saved list and a function that closes the provider dialog and calls `setActiveView("apps-gateway")`.

The exact copy:

| Where | Text |
|---|---|
| `signed-out` | `Sign in to this gateway, or store an admin key, to see this.` |
| `not-admin` | `The gateway does not treat you as an admin.` followed by the gateway's message |
| `no-admin-api` | `This gateway has no admin API.` |
| `read-only-key` | `The stored key is read-only. Sign in as an admin to change caps.` |
| `via: "bearer"` | `As <email or sub>.` |
| `via: "key"` | `With the stored admin key. A change made with it names no person.` |
| The key form, web interface | `Everyone who can open this LLM Router uses this key.` |
| The key form | `LLM Router stores the key and never shows it again.` |
| A stored key | `An admin key is stored (read-only).` or `An admin key is stored (read and write).` |
| A cap of zero, before it is saved | `A cap of $0.00 blocks every request.` |
| A cap's Remove, pressed once | `Remove this cap?` with `Yes` and `No` |
| Spend, a cut list | `Showing the 200 highest spenders.` |
| Served to me, signed out | `Sign in to see what this gateway serves you.` |
| The provider form, a listed gateway | `This gateway is on the Apps gateway page.` with the button `Open` |

- [ ] **Step 1: Write the failing tests.**

In `apps-gateway-admin.test.ts`, with a fake `api` whose methods record their arguments:

```ts
test("cents are shown as dollars and no cap as no limit", () => {
  assert.equal(formatCents(12345), "$123.45");
  assert.equal(formatCents(0), "$0.00");
  assert.equal(formatCents(null), "No limit");
});
test("dollars typed into the form become whole cents, and anything else is refused", () => {
  assert.equal(parseDollars("123.45"), 12345);
  assert.equal(parseDollars("0.1"), 10);
  assert.equal(parseDollars(""), null);
  for (const bad of ["1.234", "-1", "abc", "1e3", " "]) assert.equal(parseDollars(bad), undefined);
});
test("a form with no amount and no-limit unticked, a group cap with no group, and a pool on anything but a group's monthly cap are each refused", () => { /* one message each */ });
test("a form with no-limit ticked makes a draft with a null amount", () => { assert.equal(appsGatewayCapDraft({ ...form, noLimit: true }).amountCents, null); });
test("adding a cap sends cents and reloads the list", async () => {
  const result = await addAppsGatewayCap(api, request, { ...form, amount: "500", groupId: "authors", period: "monthly", scope: "group" });
  assert.equal(calls.createAppsGatewayCap[0].draft.amountCents, 50000);
  assert.equal(calls.getAppsGatewayCaps.length, 1);
  assert.equal("caps" in result, true);
});
test("a form the check refuses sends nothing", async () => { /* { error }, calls.createAppsGatewayCap.length 0 */ });
test("the gateway's refusal of a cap is given back as it was said", async () => { /* createAppsGatewayCap rejects with the gateway's message: { error: that message } */ });
test("a create that is unavailable gives back its line", async () => { /* read-only-key: error is the read-only line */ });
test("removing a cap reloads the list and the audit", async () => { /* deleteAppsGatewayCap got capId, then one getAppsGatewayCaps and one getAppsGatewayAudit */ });
test("older audit events are asked for after the last one shown, and added below it", async () => {
  const next = await loadOlderAppsGatewayAudit(api, request, { events: [event("5"), event("4")], more: true });
  assert.equal(calls.getAppsGatewayAudit[0].afterId, "4");
  assert.deepEqual(next.events.map((item) => item.id), ["5", "4", "3"]);
});
test("a section whose read throws is failed with the message, and one that answers is loaded", async () => {});
test("a sign-in that ended is told apart from never having signed in", () => {
  assert.equal(appsGatewaySignInEnded("handle-1", { reason: "signed-out", state: "unavailable" }), true);
  assert.equal(appsGatewaySignInEnded("handle-1", { state: "signed-out" }), true);
  assert.equal(appsGatewaySignInEnded(undefined, { reason: "signed-out", state: "unavailable" }), false);
  assert.equal(appsGatewaySignInEnded("handle-1", { reason: "not-admin", state: "unavailable" }), false);
});
test("a gateway candidate is matched to a listed gateway by its host", () => {
  assert.equal(appsGatewayCandidateListed("claude-apps-gateway:gw.example.test", [{ id: "a", mode: "remote", name: "A", url: "https://GW.example.test" }]), true);
  assert.equal(appsGatewayCandidateListed("claude-apps-gateway:other.example.test", gateways), false);
  assert.equal(appsGatewayCandidateListed("claude-code:local", gateways), false);
});
```

In `apps-gateway-admin.test.tsx`, each a `renderToStaticMarkup` of one exported piece with given props, as `apps-gateway.test.tsx` renders `SignedIn`:

```tsx
test("a section that cannot be served says why", () => { /* CapsSection with { result: { reason: "no-admin-api", state: "unavailable" }, state: "loaded" }: "This gateway has no admin API." */ });
test("a section that failed shows the fault", () => { /* { error: "boom", state: "failed" }: "boom" */ });
test("spend shows each person's spend against their cap, and no cap as no limit", () => { /* "$0.00 of $500.00", and "No limit" for a null cap, never "$0.00 of $0.00" */ });
test("spend says when the list was cut and when there is no cost report", () => { /* "Showing the 200 highest spenders.", the costUnavailable sentence */ });
test("a section answered with the stored key says a change names no person", () => { /* via "key" */ });
test("a section answered as a person names them", () => { /* via "bearer": "As kilgore@kilgore.trout." */ });
test("a cap of zero in the form warns that it blocks every request", () => { /* CapsSection with form.amount "0" */ });
test("a cap whose Remove was pressed asks in its row", () => { /* confirmingId set: "Remove this cap?" in that row only */ });
test("audit shows who did what, and offers older events only when there are more", () => {});
test("the key section says a key is stored and whether it is read-only, and holds no value", () => { /* no <input> has a value attribute with content */ });
test("the key section in the web interface says everyone uses the key", () => {});
test("served to me lists the models and says when no managed settings are configured", () => {});
test("served to me asks for a sign-in when nobody is signed in", () => {});
```

- [ ] **Step 2: Run them and see them fail.**

Run: `node build/test.mjs ui && node --test .test-dist/ui/test/unit/apps-gateway-admin.test.js .test-dist/ui/test/component/apps-gateway-admin.test.js`
Expected: the build fails and no test runs, since the two modules do not exist.

- [ ] **Step 3: Build the sections.** `AppsGatewayAdminSections` holds one `AppsGatewaySection` per section, the cap form, the id of the cap whose Remove was pressed, and the key form. It renders, in this order, Spend, Caps, Audit, Served to me and Admin key, each under a `SectionTitle` as Status is. It loads each section with `loadAppsGatewaySection` when the gateway or the handle changes and on "Check again", and calls `onSignInEnded` once when `appsGatewaySignInEnded` is true for any answer. `apps-gateway.tsx` renders it below "Signed in" when the status is ready, passes the handle it already reads, and re-reads the view on `onSignInEnded`. Spend has a period choice of three, monthly first, made with the shared `select.tsx`. Caps is a list of rows (who, period, cap, pool, Remove) and a form. The interface has no table control, so rows are laid out as the gateway list on this page is. The key form's input is a password field that is emptied after a save, and saving goes through `onChangeKey(() => api.setAppsGatewayAdminKey(…))`. In `LocalAgentProviderImportPanel`, a candidate row for which `appsGatewayCandidateListed(candidate.id, appsGateways)` is true shows the line and the `Open` button.

- [ ] **Step 4: Run the tests and see them pass.** Same command. Then `apps-gateway.test.js` and `layout.test.js`: PASS. Then `npm run typecheck`, `RTK_DISABLED=1 npm run lint` and `npm run build:assets`, and restore `packages/core/models.json` and `packages/ui/src/generated` if the build rewrote them.

- [ ] **Step 5: Commit**

```bash
git add packages/ui/src packages/ui/test
git commit -m "feat(apps-gateway): spend, caps, audit, served to me and an admin key on the Apps gateway page"
```

### Task 7: The guide, a read key in the harness, and the proof

**Files:**
- Modify: `scripts/claude-apps-gateway-dev.mjs` (`renderGatewayConfig`, the `GatewayConfigOptions` typedef, the lines `main` prints)
- Test: `tests/architecture/claude-apps-gateway-harness.test.mjs` (modify)
- Modify: `docker/claude-apps-gateway/README.md`, `docs/src/content/docs/en/guides/claude-apps-gateway.md`
- Modify: `docs/superpowers/specs/2026-11-24-claude-apps-gateway-management.md` (phase 2's row), `docs/superpowers/plans/completed/2026-11-28-post-research-program.md`, `docs/superpowers/plans/completed/2026-11-27-open-findings.md`

- [ ] **Step 1: Give the harness a read key.** In `claude-apps-gateway-harness.test.mjs`, add `adminReadKey: "c".repeat(32)` to `base` and a test that the rendered config has `read_keys` with the id `dev-read` and that key, and that a read key under 32 characters is refused as the write key is. Run `npm run test:architecture` and see it fail. Then `renderGatewayConfig` takes `adminReadKey` and writes `admin.read_keys` with one entry, id `dev-read`, beside `write_keys`. `main` makes its value as it makes the write key's and prints `admin read key (shown once): …`. Run the suite again and see it pass.

- [ ] **Step 2: Write the guide.** In `guides/claude-apps-gateway.md`, after the section "See a gateway's status", a section "See spend and set caps": what Spend, Caps, Audit and Served to me show, who can see them, that a cap is in dollars and `$0.00` blocks every request, that a stored admin key is used only when no signed-in admin can answer, that a change made with it names no person, and that in the web interface everyone who can open LLM Router uses the stored key. Say that the key is stored in LLM Router's config database on this machine.

- [ ] **Step 3: Run the proof on the harness.** First prove the run cannot touch the real home: hash `~/.claude/settings.json` and LLM Router's real `config.sqlite`, and hash them again at the end. Pull the harness's two images first, since the stripped environment has no credential helper (seen 2026-11-30: `docker-credential-osxkeychain` not found). Start the harness with `env -i HOME=<scratch> PATH=<dir of "mise which node">:/opt/homebrew/bin:$HOME/.local/bin:/usr/bin:/bin DOCKER_CONFIG=$HOME/.docker DOCKER_HOST=unix://$HOME/.orbstack/run/docker.sock node scripts/claude-apps-gateway-dev.mjs --load-test --keep`. Write `$HOME`, not `~`: the shell does not expand a tilde inside an argument to `env`. Start `llmr serve --port 3459 --no-gateway` from `packages/cli/dist/main/cli.js` under `env -i` with a scratch `HOME` and `LLMR_INTERNAL_HOME_DIR`. Drive the page in the built-in browser. Each line is one check, and its outcome goes into the README's record with the date and versions:

  1. Add the gateway, sign in as the mock user. Spend lists the mock user with no limit. Caps is empty. Each section says `As kilgore@kilgore.trout.`
  2. Add a monthly cap of $500.00 for the group `authors`. It is in Caps, and Spend shows the mock user at `$0.00 of $500.00`.
  3. Remove that cap. **Audit shows both events, the create and the delete, under `oidc:` and the mock user's id.** This is the spec's proof for phase 2.
  4. Served to me lists the gateway's models and says no managed settings are configured.
  5. Sign out. Every admin section says to sign in or store a key.
  6. Store the harness's read key as read-only. Spend, Caps and Audit load and say `With the stored admin key.` Add cap answers that the stored key is read-only, and the gateway's log shows no POST.
  7. Store the read key marked as write. Add a cap: record what the gateway answers a write made with a read key, and that the page shows it. This is the one answer this plan did not measure.
  8. Store the write key as write. Add and remove a cap. Audit shows both under `admin-key:dev`.
  9. Clear the key. The record in `getConfig` has no `adminKey`, and the scratch `config.sqlite` holds no row in `secrets`.
  10. In the provider form's local agent import, the gateway's row says it is on the Apps gateway page, and `Open` goes there.
  11. Look at the five sections once in light and in dark, at 1366 and at 390 wide.

  Tear down with `docker compose -f docker/claude-apps-gateway/compose.yaml down -v`, stop `llmr serve` by its pid, and remove `.state` and the two rendered files.

- [ ] **Step 4: Record it.** The spec's phase 2 row says it is built and names this plan and the PR. The program's status and the register follow. A finding the proof or a review turns up that is not fixed in the PR gets a row.

- [ ] **Step 5: Commit**

```bash
git add scripts/claude-apps-gateway-dev.mjs docker/claude-apps-gateway/README.md docs
git commit -m "docs(apps-gateway): the guide covers spend, caps and the admin key, and the harness has a read key"
```

## Self-review

- **Spec coverage.** G-4's four parts are Tasks 3 and 6: effective spend per user, caps (list, create, delete, pooled budgets), the audit trail, cost by day. "The secrets store and the static admin key" are Tasks 1 and 2. "Served to me" is Task 4. The proof in the build order's row is Task 7, Step 3, line 3. O-1 is the version rule in Task 3. O-3 is the credential rule in Task 3 and the copy in Task 6. O-11 is Review Focus 2 and Task 5's first test. The provider form's link, left by phase 1, is in Task 6.
- **Left out on purpose.** A cap's pause, editing in place, per-person cost by day and everything about an owned gateway: "Not in this plan".
- **Types.** `AppsGatewayAdminTarget` is defined in Task 3, and Task 5 builds values of it for Tasks 3 and 4. `AppsGatewayAdminResult` is made in Task 3 and shown in Task 6. `ManagedAppsGateway.adminKey` is made in Task 2 and read in Task 3 through `readAppsGatewayAdminKey`.
- **Proportion.** The plan is about two and a half times the spec's length, for one of its nine phases. The length is the measured table, the types that cross the RPC and the tests' names with their assertions. No function body is written out, and the only code that is not a type or a test is one SQL statement.

## Audit

2026-11-30, by a second model, against `main` `78c0b770`. It read the plan, the spec and every file and symbol the plan names, and built Tasks 1 and 2 from the text alone in a scratch worktree, tests first. The plan author then checked its two blockers and the corrections to the test files against the code before applying them.

**What it ran.** Task 1: the six tests failed as Step 2 says and passed after Step 3. Task 2: eleven of twelve passed at first, and the twelfth failed on undici's bare `fetch failed`, which the added line of Step 3 now wraps. Then typecheck, lint, the architecture suite (227 of 227) and 200 of 200 tests of the config, apps gateway and management server files. Three probes on `main`: a whole-config save keeps a stored entry's `adminKey`, the web RPC returns `keyRef` unmasked and passes `{ access, gatewayId, key }` through unchanged, and a `redirect: "manual"` request gives a readable 302 and never reaches the target. Nothing logs RPC arguments.

**Blockers, both applied.**

1. Most of Task 6's component tests could not be written. UI tests render with `renderToStaticMarkup` and the repository has no DOM test library, so no test clicks or waits for an effect. Each action is now a function in `shared/apps-gateway-admin.ts` with its own test, and the component tests render one piece from a given state.
2. The provider link had no data path. The candidate rows are in `LocalAgentProviderImportPanel`, which got neither the gateway list nor a way to change views, and a candidate has no address. The task now threads two props from `App.tsx` and matches on the host slug in the candidate's id.

**Corrections, all applied.** The secrets test builds its own repository (the neighbouring test does not). Each Task 2 test adds its own gateway and finds it by id, since a test file has one temporary home. A failed key check names the address. A missing module fails the build, not a test. The method-name check is `tests/architecture/web-rpc-contract.test.mjs`, not the bridge's unit test. The web RPC's config read is `getConfig`. The management server test's helpers are described as they are, with the two additions the tests need. The cost report is sent no `limit`, which was not run. The limits of the other three routes are stated in the implementation text. The page has no confirm control, so Remove asks in the row. The harness test that pins `renderGatewayConfig` is named. The proof's command uses `$HOME`. The naming rule is "contains", since "starts with" ruled out the plan's own names.

**Design changes, applied.** An admin call never drops a web sign-in: the resolver and the identity read already do, and a second check cost two more requests for every answer of "not an admin". "Not listed" is checked before the secret is written, so no write is undone.

**Not checked by the audit.** Tasks 3 to 7 were read and not built. The gateway answers in "Measured for this plan" are the plan author's runs. Whether `/analytics/cost` takes a `limit`, and what a write made with a read key answers, are still not run. The second is Task 7, Step 3, line 7.

## Build

2026-11-30, as PR 227 on `feat/apps-gateway-spend`, head `98c07558` when this section was written, merged the same day as `d68006e8` from head `7a8ec400`. One builder and one reviewer per task, each a subagent on another model, then a review of the whole branch, a fix wave and a scoped review of that wave. The controller is the session that ran them.

**Commits by task.**

| Task | Commits |
|---|---|
| 1 | `00f8b4bd` |
| 2 | `a7d0291b` |
| 3 | `a3e53e2f`, then `9fe7d2ad` (the audit read's cap) and `1f110546` (its review's one Important finding: the cost report's error could carry the other credential) |
| 4 | `aa66291d`, then `01a22157` (the shared `answer-shape.ts`) |
| 5 | `b29e93fe` |
| 6 | `d8124d56`, then `0b93e017` (its review's one Important finding: the re-read after a sign-in ended could loop) |
| 7, Steps 1 and 2 | `814a284f` |
| The fix wave after the whole-branch review | `6d330269`, `86cbaab5`, `98c07558` |
| 7, Steps 3 and 4 | The proof below, and the docs commit that adds this section |

**Suites at `98c07558`** (the controller's run, not run again for this section, apart from the architecture suite in the commit gate): core 2808 passed, 85 skipped, none failed. ui 418 of 418. electron 47 of 47. cli 21 of 21. architecture 228 of 228. Typecheck and lint clean.

**Rulings, in the order made.** Each is the controller's, not the owner's.

| # | Ruling | Why | If it is wrong |
|---|---|---|---|
| 1 | Task 3's test "the gateway's refusal of a create is thrown with its message" has the fake gateway answer 400 to a valid draft. | The plan's test quotes the pool-on-a-user message, and the draft check refuses that draft before any call. The test is about passing the gateway's message on. | One test is rewritten. |
| 2 | Task 7's builder did Steps 1 and 2. The controller ran the proof and writes the record after the PR is open. | A subagent has no browser pane, and Step 4 needs the PR's number. | A second docs commit. |
| 3 | The secrets store's names stand without `AppsGateway`. | The plan gives them, and phase 5 uses the table for the config document's secrets. The naming rule exists to tell three gateways apart. | A rename of seven names. |
| 4 | The audit read takes the 2 MiB cap, and its page stays 100 events. | The builder's arithmetic put 100 events at about 90 KB, over 64 KiB. That figure was not measured. On the harness 8 events were 3188 bytes, which puts 100 of that kind near 40 KB. | A larger read cap than one route needs. |
| 5 | The naming rule binds exported names. A helper private to its module is exempt. | Phase 1's `status.ts` has private `get` and `errorMessage`. | A rename inside one file. |
| 6 | The parse helpers and two error sentences that Task 4 copied from `admin-api.ts` moved into one module both files import. | The copy would drift. The builder had been told not to touch `admin-api.ts` after its review. | A small edit to a reviewed file, covered by Task 4's second review. |
| 7 | The names `answer-shape.ts` exports are exempt from the naming rule. | Two files of one folder share them and nothing else imports them. The ruling named seven. The fix wave added `credentialInError` and `hideCredentials`. | A rename in three files. |
| 8 | The fix wave took findings 1 to 9 and 12 of the whole-branch review, two parked findings of Task 2, the fallback tests of Task 3, two guide lines of Task 7 and three of the proof's findings. | Each is a defect in what this branch built, or a wrong sentence it wrote. The rest are rows of the register. | A larger PR than seven commits. |
| 9 | "A cap of $0.00 blocks every request." stays on the page and in the guide. | Anthropic's spend limits page says a zero cap blocks every request. The harness did not confirm it (the proof below, and register row F-GATEWAY-58). | One sentence in two places. |

**Where the build departs from the text above.**

- **Task 3, one test.** Ruling 1.
- **The audit read's cap.** Ruling 4. "Global Constraints" carries it.
- **A fourth new core module, `answer-shape.ts`.** Ruling 6. It is not in "File Structure".
- **The sign-in-ended guard is held in the view.** Task 6 has the sections call `onSignInEnded` once. The identity read can still say signed in when the served read says signed out, so the handle survives the re-read and the sections would ask again. `apps-gateway.tsx` keeps the handles it has re-read for and re-reads once per handle (`appsGatewaySignInEndedRereads`).
- **A change names its credential.** `AppsGatewayCapCreateRequest` and `AppsGatewayCapDeleteRequest` have an optional `via`, and `createAppsGatewayCap` and `deleteAppsGatewayCap` take it as a third argument. The page sends the credential its Caps section showed. When that one cannot answer, nothing is sent with the other. In the plan's text a write fell to the stored key whenever the bearer was gone, so a cap could be audited under the key below a page that named a person.
- **A fifth reason, `key-refused`.** A 401 or 403 to a call sent with the stored key answers it, and the page says "The gateway refused the stored admin key." with the gateway's message. `not-admin` stays for a refused bearer with no key to fall to.
- **After a change the page reads Caps, Audit and Spend again.** The text reloads Caps after an add, and Caps and Audit after a remove.
- **A pool typed for a cap that cannot have one is ignored.** The form shows the field only for a group's monthly cap. The line "Only a group's monthly cap can have a pool." is gone from the form's check. Core still refuses such a draft.
- **An amount the form cannot read never becomes no limit.** `appsGatewayCapDraft` throws for it.
- **Served to me shows a model's id once** when its display name is the id.
- **An error that holds a credential is replaced by a fixed sentence,** in the key check and in every admin call.
- **The guide** says a cap is changed by adding it again, that a cap for everyone or a group is each member's own limit, and gives the not-admin and refused-key lines.

**The proof, Task 7 Step 3.** Run by the controller on 2026-11-30 with Claude Code 2.1.332, Dex v2.46.1 and postgres:16-alpine, the harness in load-test mode, scratch homes, the page driven in a browser against `llmr serve --no-gateway`. The real home's Claude settings file and LLM Router's config database hashed equal before and after. The proof ran at `814a284f`, before the fix wave, and was not run again after it.

| Check | Result |
|---|---|
| 1 | Passed, with the expectation wrong. Each section said `As kilgore@kilgore.trout.` and Caps was empty. Spend said "No spend in this period." and did not list the mock user. The gateway's effective route answers `{"data":[]}` for a person who has made no request, with or without a group cap (run with `curl`). After one `/v1/messages` the row is there. |
| 2 | Passed. A monthly cap of $500.00 for the group `authors` was in Caps, and Spend showed `$0.00 of $500.00` once the mock user had made a request. |
| 3 | Passed. Audit showed the upsert and the delete under `oidc:` and the mock user's id. This is the spec's proof for phase 2. |
| 4 | Passed. Served to me listed the models and said "No managed settings are configured." |
| 5 | Passed. Signed out, every admin section said "Sign in to this gateway, or store an admin key, to see this." |
| 6 | Passed. With the read key stored as read-only, Spend, Caps and Audit loaded with the stored-key line, Add cap answered the read-only line, and the gateway's log had no POST in that time. |
| 7 | Measured. A write made with a read key is HTTP 403 `{"type":"error","error":{"type":"permission_error","message":"requires write:spend_limits"}}`. The page showed the gateway's message under "The gateway does not treat you as an admin.", which names a person where none is involved. The fix wave's `key-refused` reason corrects that line. The corrected line has unit and component tests and was not seen on the harness. |
| 8 | Passed. With the write key, a cap was added and removed, and Audit showed both under `admin-key:dev`. |
| 9 | Passed. After the key was cleared the record had no `adminKey` and the scratch database's `secrets` table had no row. The key's value was in neither the page's HTML nor `getConfig`. |
| 10 | Passed. After a sign-in from Providers, the candidate's row said "This gateway is on the Apps gateway page." and `Open` closed the dialog and showed the page. |
| 11 | Looked at in light and in dark at 1366 wide, and in light at 390 wide. Dark at 390 was not looked at. |

Also seen in the run. With a provider session stored on disk and no handle, the web interface's admin sections said signed out, which is O-11. `/managed/settings` answers 401 to a refused bearer, so a revoked sign-in does not read as signed in. **Not confirmed:** an organization cap of 0 did not block a load-test `/v1/messages` (HTTP 200, the canned reply). Load-test replies cost nothing, so this does not show what a real upstream does.

The proof found five things. Three are fixed in the fix wave: Spend kept the old cap after the page's own change, check 7's line, and a model's id shown twice. Two are register rows: the audit row cut short at 390 wide (F-UI-18) and the zero cap (F-GATEWAY-58).

**What is left** is in the register, [`2026-11-27-open-findings.md`](2026-11-27-open-findings.md): rows F-GATEWAY-58 to F-GATEWAY-67, F-UI-11 to F-UI-18, F-TEST-89 to F-TEST-93 and F-DOCS-6. Four of them are questions for the owner.
