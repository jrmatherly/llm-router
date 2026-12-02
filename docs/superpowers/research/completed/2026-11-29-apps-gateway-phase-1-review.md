# Apps gateway phase 1: the plan's review and the research behind its changes

The plan is [`2026-11-25-apps-gateway-phase-1.md`](../../plans/completed/2026-11-25-apps-gateway-phase-1.md). It was reviewed on 2026-11-30 UTC (the evening of 2026-11-29 EST) at `main` `ffe8c713`, after 9.2.0 was released. This note holds what the review found, what was measured to settle each open point, and the recommendation the plan now carries. Nothing here is built.

**How it was done.** Two reviewers on different models read the plan, one against the current code and one against the spec. Three research passes followed: Anthropic's current documentation and the security references, a run of the repo's own harness (`scripts/claude-apps-gateway-dev.mjs`) against a real gateway, and a read of the code with small prototypes. Each fact below is marked **run**, **read** or **docs**.

**Verdict.** The plan can be built at current `main`. Every file, function and line it names still exists and behaves as it says, after about 60 merged PRs, and no merged work collides with it (read). It needed four corrections to its text and six changes to its design. All are now in the plan. Each design change is the plan author's and can be changed in review without reopening the plan. Five touch no decision of the owner's. The first, the limits on a web sign-in, adds to the ways O-11 says such a session ends, so it was put to him as a recommendation. **His answer, 2026-11-30 UTC: "Accept 1 h and 8 h".**

## Measured on the gateway, Claude Code 2.1.332

2.1.332 is still the newest release (docs, the changelog), so the plan's table of 2026-11-25 was measured again on the same version. The harness ran in load-test mode with its own isolated home. Its mock user is in the group `authors`, which the harness names as the admin group.

**The plan's table holds.** Every row of "Measured for this plan" gave the same answer (run).

**Telling a rejected bearer from a person who is not an admin.**

| Route | Valid bearer, admin | Valid bearer, not an admin | Invalid bearer | No credential |
|---|---|---|---|---|
| `GET /v1/organizations/spend_limits?limit=1` | 200 | 401 `missing or invalid admin credentials` | 401, the same body | 401, the same body |
| The same, no `admin:` block in the gateway's config | 404 `not found` | 404 `not found` | 401 `invalid token` | 401 `invalid token` |
| `GET /managed/settings`, no `managed:` block | 404 `not configured`, header `x-cc-gateway-version: 2.1.332` | the same | 401 `invalid token` | 401 `invalid token` |
| `GET /v1/models` | 200 | 200 | 401 `invalid token` | 401 `invalid token` |
| `GET /api/oauth/usage` | 200 | not run | 401 `invalid token` | 401 `invalid token` |
| `GET /api/oauth/profile`, `/oauth/userinfo`, `/userinfo` | 404 `not found` | not run | 401 | 401 |

So the admin route cannot tell the two apart: a person who is not an admin and a bearer the gateway rejects get the same 401 with the same body. Any other bearer route can. `/managed/settings` is the cheapest: it answers 401 only for a bearer the gateway does not accept, and its documentation says that route "never answers 403" and that a 401 there means the gateway has ended the sign-in (docs). The gateway has no identity route of its own (run, docs).

**Tokens.**

- The access token is a JWT with `sub`, `email`, `name`, `groups`, `aud`, `iat`, `exp` and `iss` (run). Its lifetime is the gateway's `session.ttl_hours`, which defaults to 1 (docs). The harness sets 8, and `expires_in` was 28800 (run).
- A refresh returns a new refresh token and a new access token. The old refresh token is then refused, and the new one still works after that refusal (run). So two refreshes at once would lose one, as the plan assumed.
- A refused refresh token answered `503 {"error":"temporarily_unavailable"}` on the harness, for an old token and for a made-up one (run). The gateway's protocol reference says a refusal is `401 {"error":"invalid_grant"}`. LLM Router reads only 401, 403 and a 400 `invalid_grant` as a refusal (`session-store.ts:113-125`, read), so on this gateway a refused refresh surfaces as an error and not as "signed out". That is true of the provider path today as well, and it is outside this plan.
- The old access token still worked after a refresh (run).
- The gateway has no revocation: the discovery document names no `revocation_endpoint`, `POST /oauth/revoke` and three like it are not routes, and the documentation says the only way to end sessions is to rotate the signing secret, which ends all of them (run, docs).

**The four status routes.**

| Route | Answer | Size |
|---|---|---|
| `/healthz` | 200 `ok` | 2 bytes |
| `/readyz` | 200 `ready`, or 503 `store unavailable` with the database stopped | 5 or 17 bytes |
| `/.well-known/oauth-authorization-server` | 200, JSON with `gateway_protocol_version: 1` | 418 bytes |
| `/` | 200, HTML whose text has `Version 2.1.332` | 811 bytes |

None redirects, and each with a trailing slash answers 401 (run). With the database stopped the health route, discovery and the landing page still answer 200, the admin route answers 500, and `/managed/settings` and `/v1/models` answer as before (run).

**A gateway without sign-in.** A config with no `oidc:` block does not start: `oidc is required — it may be omitted only for a customer-routed-inference-only deployment (cri.enabled: true)` (run). So the plan's `signIn: false` can only be such a deployment, which was not run.

## What the documentation and the references say

- **Session limits.** OWASP's Session Management Cheat Sheet gives an idle limit of 2 to 5 minutes for high-value applications and 15 to 30 minutes for low-risk ones, gives 4 to 8 hours as its example of an absolute limit, and says limits "must be enforced server-side". RFC 9700 says a refresh token should expire when its client has been inactive for some time (§4.14.2).
- **Fetching an address a person typed.** OWASP's SSRF sheet says to turn off redirect following and to prefer an allow-list. It says nothing about response size. The gateway's own guard blocks link-local, metadata and loopback addresses and allows the private ranges (docs).
- **Not documented:** the refresh token's lifetime, the admin API's status codes other than 400, `gateway_protocol_version`, and whether the landing page is public. Each was measured above instead.

## What the code does today

- `gatewayRequest` follows a redirect and reads the whole body: a 302 came back as the final 200, and a 50 MB body was read whole with memory growing by 192 MB (run, prototype on loopback). A body that never ends is cut by the timeout. `redirect: "manual"` through `fetchWithSystemProxy` returns the 302 itself. Reading the stream and stopping at a cap worked at 64 KiB.
- The web bridge throws only an error's message. It drops the status and the error's name, so the interface cannot tell a save conflict from any other failure (`web-client-bridge.ts:38-45`, read).
- `saveApiKeysConfig(next, base)` merges against its base and never refuses (`config.ts:716-741`, read). The plan's first save shape refused a stale base, so it shared only the signature.
- A pending login is pruned only when another starts or when its own wait asks (`device-login-service.ts:75-78`, `:106-109`, read). The web token never expires within a process (`management-server.ts:162-166`, read).
- The browser cannot reliably tell the server a tab closed. `sendBeacon` cannot carry the web token's header, and `pagehide` also fires on a reload, which keeps `sessionStorage`, so dropping the session there would sign a person out on every reload (read, inferred).
- Four status calls in series at 200 ms each took 807 ms. Health first and the other three together took 403 ms (run, prototype).
- `config.ts` calling `normalizeClaudeAppsGatewayUrl` closes an import cycle through `proxy/system-proxy-fetch.ts`. The program plan's Task B4.2 prototyped it and it loads, as long as no call across the cycle runs at module level (read).

## The six design changes, each with its options

| # | Question | Options | Recommendation, now in the plan |
|---|---|---|---|
| 1 | How long does a web sign-in live in the server's memory? | (a) Until the server restarts or 64 newer ones push it out, as first written. (b) Drop it when the tab closes. (c) Least-recently-used eviction with an idle limit and an absolute limit. | (c), with one hour idle and eight hours absolute. (b) cannot be done without signing a person out on a reload. One hour is the gateway's default bearer lifetime, so past it the server would be refreshing a token for a tab nobody is using. Eight hours is OWASP's example. Both numbers are the owner's to change. |
| 2 | What does a bearer the gateway rejects read as? | (a) "Admin: no", as first written. (b) One more call to `/managed/settings` when the admin route answers 401. | (b). A 401 there reads as signed out. One extra call, only on that path. |
| 3 | What happens to a handle the server no longer knows? | (a) Kept and sent forever. (b) Cleared when a handle was sent and the answer is signed out. | (b), and the page says the sign-in ended. |
| 4 | How does the status read an address a person typed? | (a) Through the shared helper as it is. (b) With redirects off and a cap on the bytes read, for the status and identity calls only. | (b), 64 KiB. A real gateway never redirects on these routes and its largest answer is 811 bytes. The readiness text is shown only after discovery proves the address is a gateway. Private addresses stay allowed: a gateway on a private network is the common case, and the web token's holder already runs the machine. |
| 5 | How is the list saved? | (a) The whole list with the list the caller started from, refused when stale. (b) `addAppsGateway` and `removeAppsGateway`, with the id made by core. | (b). Two windows that each add a gateway both succeed. It removes the conflict state, its message, its test and the id the page had to invent. Phase 2 adds an update method for a rename or an admin key. Both shapes still need the revision exclusion and the rule that a whole-config save keeps the stored list. |
| 6 | Are the status calls made in series? | (a) Four in a row. (b) Health first, then the other three together, and every listed gateway together. | (b). It halves the wait and changes no result. |

## The four corrections to the text

1. Task 5 told the page to show its own sentence on a save conflict, which the interface cannot detect. Change 5 removes the conflict.
2. Task 2 did not say what a network error or a timeout on the readiness or discovery call gives. It gives `unreachable`.
3. Task 1 lacked the builder's check for the import cycle that the program plan's Task B4.2 adds to it.
4. The self-review said no file is edited by two tasks. Three are.

## Limits the plan now states

- **Sign-out in the web interface forgets the sign-in on the server and revokes nothing.** The gateway offers no revocation. The page and the guide say so.
- **A refused refresh can surface as an error.** See "Tokens" above.
- **The loader's repair rewrite.** On a key or plugin repair `loadAppConfig` rewrites the whole stored config (`config.ts:358-369`, read). Its expected revision does not cover the list, so a gateway added between its read and its write is lost. The theme has the same exposure today.
- **The address is fetched from the server.** Redirects are off and the read is capped, and the address rule allows only `https` or a loopback `http`. A person with the web token can still make the server ask a private `https` host four fixed paths.

## The audit of the revised plan

A second model then read the revised plan against the code and built two parts of it in a scratch worktree from the text alone: Task 1's core, and Task 2's request options and status. 27 of 27 tests passed and typecheck passed. Removing the revision exclusion and the rule that keeps the stored list failed the two tests that guard them (run). It found five things, all applied:

1. An add must load the config before its first write, as the theme's save does. Without it, an add on a machine whose config is still a legacy JSON file wrote the store's first row with the list alone, and the legacy file was never read again (run). The plan now says so and has a test for it.
2. Review Focus 1 pointed at the wrong tests.
3. The session map's clock is in milliseconds and the expiry check's is in seconds.
4. The self-review said O-11 was untouched. The limits add to it.
5. The shared options constant needs `as const`.

It did not build Tasks 3 to 6.

## Not checked

- A valid bearer of a person who is not an admin on `/api/oauth/usage` and the three identity paths.
- An expired access token. The harness's lifetime is eight hours.
- A gateway with a `managed:` block, where `/managed/settings` answers 200.
- A customer-routed-inference-only gateway.
- `pagehide`, `keepalive` and a restored tab in a real browser.
- No test of the plan was run, and nothing of the plan was built.

## Home safety of the gateway run

The harness started the gateway with its own `HOME` and `CLAUDE_CONFIG_DIR` under `docker/claude-apps-gateway/.state`, and the variants ran with the same environment. `~/.codex/config.toml` and `~/.llm-router/config.sqlite` had the same hashes before and after, and no file under `~/.llm-router` or `~/.codex` changed during the run. The containers, the volume, the rendered configs and the state directory were removed afterwards. LLM Router was not started.
