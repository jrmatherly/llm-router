# Claude apps gateway: what Anthropic's docs say about the config file and operations

Goal: give the phase 5 plan (typed editors and a versioned publish for `claude gateway --config <yaml>`) a list of every documented key and behaviour, so the editors cover the documented keys and build on nothing undocumented.

Read on 2026-12-03 (local date). Read-only. No gateway was run.

## Sources

| Tag | Page | Where |
|---|---|---|
| CFG | Claude apps gateway configuration | https://code.claude.com/docs/en/claude-apps-gateway-config, local `~/.claude-code-docs/cache/claude-code__claude-apps-gateway-config.md` |
| DEP | Claude apps gateway deployment and operations | https://code.claude.com/docs/en/claude-apps-gateway-deploy, local `claude-code__claude-apps-gateway-deploy.md` |
| OVR | Claude apps gateway for Amazon Bedrock, Claude Platform on AWS, Google Cloud, and Microsoft Foundry | https://code.claude.com/docs/en/claude-apps-gateway, local `claude-code__claude-apps-gateway.md` |
| SPD | Claude apps gateway spend limits | https://code.claude.com/docs/en/claude-apps-gateway-spend-limits, local `claude-code__claude-apps-gateway-spend-limits.md` |
| CL | Claude Code changelog (latest entry 2.1.336, December 3, 2026) | https://code.claude.com/docs/en/changelog, local `claude-code__changelog.md` |
| LEG | Legal and compliance | https://code.claude.com/docs/en/legal-and-compliance, local `claude-code__legal-and-compliance.md` |
| SR | Settings reference (one gateway mention) | https://code.claude.com/docs/en/settings-reference |
| SPEC | Repo spec, "What was established, and how" | `docs/superpowers/specs/2026-11-24-claude-apps-gateway-management.md` |
| HAR | Repo harness | `scripts/claude-apps-gateway-dev.mjs` |

The four gateway pages were also fetched live from `code.claude.com/docs/en/<page>.md` on 2026-12-03. Each was byte-identical to the local cache. Every fact below is from 2026-12-03.

Marks in the key tables:

- **R**: in a field table or defined key list on CFG.
- **G**: only in a CFG/DEP/OVR example, a setup table or prose.
- **C**: only in the changelog (CL) or another non-gateway page.
- **H**: only in the repo's harness or spec.

"vX" means "requires Claude Code vX or later on the gateway server", as the docs word it. A key with a version note fails boot on an older gateway (CFG, repeated per key).

## 1. The config file, key by key

The config is one YAML file read once at startup and validated against a schema at boot (CFG "Claude apps gateway configuration"). Five blocks are required: `listen`, `oidc`, `session`, `store` and `upstreams`. Every other block is optional and takes its defaults when omitted (CFG "File structure").

### `listen` (required block)

| Key | Type | Default | Required | Secret | Mark | Notes |
|---|---|---|---|---|---|---|
| `host` | string | `0.0.0.0` | no | no | R | |
| `port` | int | `8080` | no | no | R | DEP shows `port: ${PORT}` for Cloud Run |
| `public_url` | `https://` origin | none | yes unless `host` is loopback | no | R | Builds the IdP `redirect_uri`, the discovery metadata and the OTLP endpoint pushed to clients. Telemetry needs it. The gateway never derives it from `X-Forwarded-*` |
| `tls.cert`, `tls.key` | PEM file paths | none | no | key file is sensitive | R | |
| `trusted_proxies` | list of CIDR or IP | none | no | no | R | Trusts `X-Forwarded-For` only from these peers. List only a frontend that appends the address itself |

### `oidc` (required block)

| Key | Type | Default | Required | Secret | Mark | Notes |
|---|---|---|---|---|---|---|
| `issuer` | URL | none | yes | no | R | Must serve `/.well-known/openid-configuration`. `http://` is accepted. A loopback issuer needs `CLAUDE_GATEWAY_ALLOW_LOOPBACK=1` |
| `client_id` | string | none | yes | no | R | |
| `client_secret` | string | none | yes unless `token_endpoint_auth_method: private_key_jwt` | yes | R | Boot refuses it together with `private_key_jwt` |
| `allowed_email_domains` | list | none | no | no | R | Case-insensitive. `email_verified: false` is always rejected |
| `allowed_groups` | list | none | no | no | R | Exact, case-sensitive match. No nested-group expansion |
| `groups_claim` | string or RFC 6901 pointer | `groups` | no | no | R | |
| `google_groups` | object: `service_account_json_path`, `admin_email` | none | no | key file | R | Sub-keys are named in prose only |
| `email_claim` | string, pointer or list of fallbacks | `email` | no | no | R | |
| `scopes` | list | `[openid, profile, email, offline_access]` | no | no | R | Full override. Must include `openid`. Dropping `offline_access` disables refresh |
| `scope_on_refresh` | bool | `false` | no | no | R | v2.1.260 |
| `extra_auth_params` | map | none | no | no | R | Cannot override `state`, `nonce`, `redirect_uri`, PKCE, `scope`, `response_type`, `response_mode` or `client_id` |
| `userinfo_fallback` | bool | `false` | no | no | R | |
| `use_pkce` | bool | `true` | no | no | R | |
| `clock_skew_seconds` | int | `0` | no | no | R | |
| `token_endpoint_auth_method` | `client_secret_basic`, `client_secret_post` or `private_key_jwt` | chosen from IdP metadata | no | no | R | |
| `client_assertion.private_key_pem`, `.certificate_pem` | PEM contents, not paths | none | with `private_key_jwt` | private key yes | R | v2.1.284. Unencrypted RSA key of at least 2048 bits. A single certificate that matches the key |
| `id_token_signed_response_alg` | string | `RS256` | no | no | R | |
| `additional_authorized_parties` | list | none | no | no | R | |
| `discovery_url` | URL containing `/.well-known/` | derived from issuer | no | no | R | |
| `use_proxy` | bool | unset, which keeps requests direct | no | no | R | v2.1.227 |
| `form_action_origins` | list of origins | none | no | no | R | |
| `ca_cert_pem` | PEM contents, not a path | none | no | no | R | Replaces every other CA for IdP requests |
| `groups_jsonpath` | JSONPath subset | none | no | no | C | CL 2.1.331 |
| `user_id_claim` | claim name | not documented | no | no | C | CL 2.1.312: identify people by a claim other than `sub`, for example Entra `oid` |

### `session` (required block)

| Key | Type | Default | Required | Secret | Mark | Notes |
|---|---|---|---|---|---|---|
| `jwt_secret` | string, or list for rotation | none | yes | yes | R | At least 32 bytes of entropy. HS256. Index 0 signs. Every entry verifies |
| `ttl_hours` | number | `1` | no | no | R | The bearer's lifetime. It bounds deprovisioning. Raise it to 8 or 12 without refresh tokens. HAR uses 8 |

### `store` (required block)

| Key | Type | Default | Required | Secret | Mark | Notes |
|---|---|---|---|---|---|---|
| `postgres_url` | `postgres://` or `postgresql://`, one host | none | yes | can carry credentials | R | The role needs DDL rights, because migrations run at boot |
| `username` | string | from URL | no | no | R | |
| `password` | string | from URL | no | yes | R | Wins over URL credentials. Use it rather than putting the password in the URL |
| `max_connections` | int | `5` | no | no | R | Per replica |
| `connect_timeout_seconds` | int 1 to 60 | `5` | no | no | R | v2.1.274 |
| `readiness_grace_seconds` | int 0 to 3600 | `0` | no | no | R | v2.1.282 |

### `upstreams` (required, ordered list)

Keys common to the entries:

| Key | Type | Default | Mark | Notes |
|---|---|---|---|---|
| `provider` | `anthropic`, `bedrock`, `mantle`, `anthropicAws`, `anthropicGoogleCloud`, `vertex` or `foundry` | none, required | G | No single table lists the enum. It is assembled from the per-provider sections |
| `name` | string | provider name | G | Must be distinct when a provider repeats. `models[].upstream_model` keys and `pricing.overrides[].upstream` refer to it |
| `base_url` | URL | provider endpoint | G | A non-Anthropic `base_url` that names a metadata or link-local address is refused at load (DEP threat model) |
| `auth` | object, shape per provider | none | G | |
| `headers` | map of string to string | none | G | v2.1.277. Printable ASCII. Reserved names refuse boot: `authorization`, `x-api-key`, `host`, `content-type`, `user-agent`, and `anthropic-*`, `x-goog-*`, `x-amz-*`, `x-amzn-*`. A `${VAR}` that resolves empty refuses boot |
| `groups` | list of IdP groups | none | G | v2.1.314. An empty list or an empty entry refuses boot |
| `models` | list of model ids | none | G for `mantle`, C for the others | Required on `mantle`. CL 2.1.295 adds it to every upstream with one `*` wildcard. CFG's routing table mentions "an upstream with a `models` list" without defining it for other providers |

Per provider (all marked G: each is an example plus prose or a setup table, except `mantle`, `anthropicAws` and `assume_role`, which have field tables, marked R):

- **`anthropic`**: `auth.api_key` (secret, sends `x-api-key`), or `auth.oauth_token` (secret, read once at startup), or Workload Identity Federation `auth.federation_rule_id`, `auth.organization_id`, `auth.identity_token_file` (a path, re-read on each exchange), `auth.workspace_id` and `auth.service_account_id`. The WIF keys appear in an example only. `base_url` defaults to `https://api.anthropic.com`. `forward_user_identity` is a bool, default `false`, v2.1.233. Boot refuses it when `base_url` is the Anthropic API, and on a Bedrock upstream it fails with an unrecognized-key error.
- **`bedrock`**: `region`. `auth: {}` uses the AWS default chain. Otherwise `aws_access_key_id` and `aws_secret_access_key` (both or neither) plus an optional `aws_session_token`, or `aws_bearer_token`, all secrets. `base_url` is optional.
  - `guardrail` (v2.1.281): `id` and `version`, where the version is a quoted string or `DRAFT`. Set it on every `bedrock` upstream or none.
  - `guardrail.input_tagging` (v2.1.316): `last_message`, `user_messages`, `all_messages` or `all_messages_and_system`. Every Bedrock upstream must use the same value.
  - `guardrail_trace`: bool, `false`, v2.1.314.
  - `assume_role` (R, v2.1.281): `role_arn`, optional `external_id` (quote it if all digits) and optional `session_name` (`email` or `sub`). Refused beside `aws_bearer_token`.
- **`mantle`** (R, v2.1.283): `region` and `models`, both required. `auth` as on Bedrock. `assume_role` from v2.1.318. `base_url` must keep `/anthropic`. Boot refuses a `mantle` upstream when any `bedrock` upstream sets `guardrail`.
- **`anthropicAws`** (R, v2.1.198): `region` and `workspace_id`, both required. `auth.api_key`, or SigV4 keys, or `{}`. `base_url`.
- **`anthropicGoogleCloud`** (v2.1.307): `project_id` and `workspace_id`, both required. `auth: {}` (ADC) or `{ service_account_json: <path> }`.
- **`vertex`**: `region` (`global` allowed), `project_id`, `auth: {}` or `service_account_json` (a path, so no `${file:}` is involved), `base_url`.
- **`foundry`**: `resource`, then `auth: { use_azure_ad: true }` or `auth.api_key` (secret), and `base_url`.

### `login_notice` (optional scalar)

A string of up to 500 characters. v2.1.319. Line breaks become spaces. It is readable by anyone who can reach the gateway. Mark R.

### `admin` (optional block)

Turns on `/v1/organizations/spend_limits` and spend enforcement.

| Key | Type | Default | Secret | Mark | Notes |
|---|---|---|---|---|---|
| `write_keys` | list of `{id, key}` | none | `key` yes | R | Key at least 32 characters. `id` unique across both lists. Audited as `admin-key:<id>` |
| `read_keys` | list of `{id, key}` | none | `key` yes | R | GET only |
| `admin_groups` | list | none | no | R | Full admin through the gateway JWT. An empty entry refuses boot |
| `blocked_message` | string | none | no | R | Appended to the 429 |
| `audit_retention_days` | int | `365` | no | R | |
| `spend_retention_months` | int | `13` | no | R | |
| `identity_retention_days` | int | `90` | no | R | |
| `group_limit_mode` | `min` or `max` | `min` | no | R | |
| `pooled_conflict_rule` | `default_order` or `priority_list` | `default_order` | no | R | v2.1.319 |
| `pooled_priority_order` | list, at most 50, unique | none | no | R | Needed with `priority_list`. Without it, the list is ignored with a warning. v2.1.319 |
| `billing_group_tag` | not documented | not documented | no | C | Named by CL 2.1.327 and SR (`attributionProject`) only |

### `enforcement` (optional block)

`fail_closed_on_error`: bool, default `false`. Boot refuses `true` without `admin`. Mark R.

### `pricing` (optional block, v2.1.227)

Boot refuses it without `admin` or, from v2.1.268, a `managed` block with at least one policy.

| Key | Type | Default | Mark | Notes |
|---|---|---|---|---|
| `multiplier` | number, greater than 0 and at most 10 | `1` | R | A value above 1 needs v2.1.271 |
| `overrides[]` | `{upstream, model, input, output, cache_read, cache_write}`, USD per million tokens | none | R | All four rates required, each greater than 0 and at most 10000. An unknown upstream, or a duplicate upstream and model pair, refuses boot |
| `overrides[].cache_write_5m`, `cache_write_1h`, `long_prompt` | rates | none | C | CL 2.1.334 says "old keys still work" |

### `models` and `auto_include_builtin_models` (optional, top level)

| Key | Type | Default | Mark | Notes |
|---|---|---|---|---|
| `auto_include_builtin_models` | bool | **not stated**. Every example sets `true` | G | `false` exposes only `models` |
| `models[].id` | string | none | G | A custom id skips upstreams missing from its map. `<id>[1m]` entries are served unchecked |
| `models[].label` | string | none | G | |
| `models[].description` | string | none | G | Appears as a comment in an example only |
| `models[].upstream_model` | map from upstream `name` to provider id | none | G | A key naming no upstream refuses boot |

Served at `/v1/models`. Required for non-US Bedrock regions, provisioned-throughput ARNs and Foundry deployment names (CFG `models`).

### `managed` (optional block)

| Key | Type | Default | Mark | Notes |
|---|---|---|---|---|
| `policy_mode` | `first_match` or `layered` | `first_match` | R (prose) | v2.1.316 |
| `policies[]` | ordered list | none | R | |
| `policies[].match` | `{}`, `{groups}`, `{email_domain}` or both | none | R | An empty `groups`, an empty entry, an empty `email_domain`, or one containing `@`, whitespace or a comma refuses boot |
| `policies[].cli` | a whole `managed-settings.json` document as YAML | none | R | The legacy key |
| `policies[].code` | same contents as `cli` | none | R | v2.1.296. Boot refuses `code` together with `cli` or `settings` |
| `policies[].settings` | alias of `cli` | none | R (prose) | |
| `policies[].desktop` | map of Claude Desktop managed-config keys | none | R | v2.1.203. An empty `{}` opts the policy in |
| `policies[].serve_to_desktop` | bool | none | R (prose) | Legacy. Delete it when switching to `code` |

`cli` and `code` are validated at boot against the CLI settings schema bundled with the gateway's own version. An unknown top-level key refuses boot. The open parts (`env`, `pluginConfigs`, nested `permissions`) accept anything. `managedMcpServers` entries are checked at boot, and `mcpServers` is refused.

### `telemetry` (optional block)

| Key | Type | Default | Secret | Mark | Notes |
|---|---|---|---|---|---|
| `forward_to[].url` | `https://` URL | none | no | G | `http://localhost:<port>` passes validation but is blocked at export without `CLAUDE_GATEWAY_ALLOW_LOOPBACK=1`. `http://127.0.0.1` and `http://[::1]` refuse boot without it |
| `forward_to[].headers` | map | none | values often are | G | |
| `forward_to[].metrics`, `.logs`, `.traces` | bool | `true`, `false`, `false` | no | G | |
| `resource_attributes` | map of label to text | none | no | R (rules list) | v2.1.281. Reserved names, character rules, at most 255 encoded characters |
| `forward_to[].auth: { google: {} }` | object | none | no | C | CL 2.1.284 |

### HTTP tuning (optional blocks, CFG "HTTP tuning", all R)

| Block.key | Default |
|---|---|
| `access_control.allow_cidrs`, `access_control.deny_cidrs` | empty. Deny is checked first. A non-empty allow list makes the gateway default-deny. `/healthz` and `/readyz` are exempt |
| `limits.max_request_bytes` | 32 MiB |
| `limits.max_request_header_bytes` | unset. It can only lower the 256 KiB limit |
| `limits.max_url_length` | unset |
| `timeouts.upstream_ttfb_ms` | 120000 for `anthropic`. Other providers wait up to 1 h unless it is set (v2.1.295) |
| `rate_limits.device_authorization.max`, `.window_seconds` | 30, 600 |
| `rate_limits.device_verify.max`, `.window_seconds` | 10, 600 |

### `load_test_mode` (optional block, v2.1.282)

`enabled` (required in the block), `reply_tokens` (750, from 1 to 100000) and `reply_seconds` (9.5, from 0 to 600). Boot refuses a database where anyone has spent anything. Mark R.

### Seen only in the repo

- A top-level `$schema` key is accepted (SPEC row 40, from the binary). Mark H.
- HAR renders `listen`, `oidc` (literal `client_secret`), `session` (literal `jwt_secret`, `ttl_hours: 8`), `store`, `upstreams` (`anthropic` with `forward_user_identity: true`, or a dummy `api_key` with `load_test_mode`), `auto_include_builtin_models: true`, and `admin` with literal keys. Every key it uses is documented. CFG advises against literal secrets but does not say the gateway refuses them.

### Environment variables (not config keys, but part of a gateway's run)

- `CLAUDE_GATEWAY_LOG_LEVEL`: `debug`, `info`, `warn` or `error`, default `info`.
- `CLAUDE_GATEWAY_LOG_FORMAT=json`: v2.1.319.
- `CLAUDE_GATEWAY_DRAIN_TIMEOUT_MS`: a positive whole number of milliseconds, default 25000.
- `CLAUDE_GATEWAY_ALLOW_LOOPBACK=1`.
- `CLAUDE_GATEWAY_PROXY_IS_EGRESS_BOUNDARY=1`: v2.1.277. It is an environment variable on purpose, so that nothing in the file can relax the address check.
- `BUN_CONFIG_MAX_HTTP_REQUESTS`: 1 to 65535, default 256.
- `HTTPS_PROXY`, `HTTP_PROXY`, `NO_PROXY`, `no_proxy`.
- `AWS_USE_FIPS_ENDPOINT`.
- `CLAUDE_CONFIG_DIR`: a writable state directory.
- `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC`: relevant before v2.1.227 only.

Sources: CFG, DEP. `CLAUDE_GATEWAY_IDP_CONNECT_BY_HOSTNAME=1` is in CL 2.1.331 only.

## 2. Value forms

- **`${VAR}`** resolves from the gateway's environment at boot, and boot fails if the variable is undefined (CFG "Secret expansion"). The docs imply it expands inside a longer string, by contrast with `${file:}`. The complete example writes `Authorization: Bearer ${OTEL_TOKEN}`. A `${VAR}` that resolves to an empty value refuses boot. That is stated for `headers:` only (CFG "Static headers").
- **`${file:/abs/path}`** resolves to the file's contents, trimmed. It must be the field's entire value and does not expand inside a longer string, so a database password goes in `store.password` and not in the URL (CFG "Secret expansion").
- **Where expansion is allowed.** The docs state no list of fields. Examples use it in `client_secret`, `jwt_secret`, `postgres_url`, `api_key`, the AWS keys, `oauth_token`, `federation_rule_id`, `organization_id`, admin `key`, `external_id`, upstream `headers`, telemetry `headers`, `ca_cert_pem`, `client_assertion.*_pem` and `listen.port` (DEP Cloud Run: `${PORT}`). Inside `managed` policies, expansion happens at boot, so every matching client receives the literal value and can read it (CFG "MCP servers in a policy").
- **Path versus contents.** These fields take a file path: `tls.cert`, `tls.key`, `google_groups.service_account_json_path`, `service_account_json` and `identity_token_file`. These take the contents, so load them with `${file:}`: `ca_cert_pem`, `private_key_pem` and `certificate_pem` (CFG).
- **Lists of secrets.** `session.jwt_secret` accepts an array, and `admin.write_keys` and `read_keys` are arrays. The docs say nothing on whether one `${VAR}` can stand for a list. SPEC row 48 says it cannot, measured.
- **Rotation, as documented.**
  - `jwt_secret`: prepend the new secret, roll, wait `ttl_hours` plus a margin, then drop the old one and roll again. Replacing it outright invalidates every session at once. There is no per-session revocation (DEP "JWT secret rotation").
  - Admin keys: add the new key, roll the clients, remove the old one (CFG `admin` example comments).
  - The IdP client certificate: upload the new certificate, swap the files, restart, then remove the old certificate (CFG "Rotate the client certificate").
  - `oauth_token` and static API keys are read at startup, so rotating them needs a restart. Cloud SDK credentials refresh without one. The WIF token file is re-read on every exchange (CFG `upstreams`).
- **YAML notes in the docs.**
  - Quote `guardrail.version`, because a bare `1` fails boot.
  - Quote an all-digit `external_id`.
  - Quote numbers, `true` and `false` used as `headers` or `resource_attributes` values.
  - Quote `${…}` inside a `{ }` flow mapping (CFG Foundry row).
  - Line breaks in `login_notice` become spaces.
  - Unknown keys fail with `Unrecognized key(s) in object: '<key>'` (CFG, several places). For `desktop`, unknown keys warn from v2.1.295, and unknown sub-keys from v2.1.321.
  - Nothing is documented about anchors, aliases, merge keys, tags or multiple documents.

## 3. Validation and lifecycle

- **Validation.** The config is schema-validated at boot and fails with a field-level error (CFG intro). Boot is fail-closed for the config, Postgres, OIDC discovery and building the upstream clients (OVR "Run it"). A successful boot does not prove inference, because Bedrock and Vertex instance credentials resolve on the first request (OVR).
- **Check command.**
  - CL 2.1.334 adds `claude gateway --config <file> --check config`, which checks a file without starting. It also says a start now reports a bad managed policy before it connects to Postgres.
  - The gateway pages do not mention the flag. CFG "Test a policy before deployment" still says the gateway checks `cli`, `code` and `desktop` only after it connects to Postgres and migrates. That contradicts CL 2.1.334, so the page looks out of date.
  - The spec contradicts itself as well. Row 45 (2.1.332): "There is no check-only or validate flag." Row 48 (corrected 2026-12-03): "Run on 2.1.335 with `--check config`." Row 45 predates the flag.
- **Reload.** The file is read once, at startup (CFG intro). Nothing documents a reload. OVR's "Admin UI" row says the rest of the configuration lives in the YAML file and changing it takes a redeploy. DEP tells the operator to restart the gateway so that it reads the edited file. Only spend caps change live, through the admin API (SPD).
- **Restart and signed-in users.**
  - Replicas are stateless, and a rolling restart loses no gateway state (DEP "Upgrades").
  - Bearer tokens validate locally against the JWT secret, and refreshes do not touch the store (DEP "Outage behavior"). A restart with the same `jwt_secret` therefore keeps people signed in. That is inferred from the docs. SPEC row 56 measured it.
  - Device grants live in Postgres `kv` with a 10-minute TTL (DEP "Postgres").
  - The gateway server advertises no `revocation_endpoint`, so `/logout` is local only (OVR).
- **Drain.**
  - `SIGTERM` or `SIGINT` stops new connections and lets open requests and streams finish, for up to 25 s. Then it closes what is left. A second signal exits at once. Draining needs v2.1.274.
  - `CLAUDE_GATEWAY_DRAIN_TIMEOUT_MS` sets the window. A value such as `120s` is ignored and the default kept.
  - The orchestrator grace period must be at least 5 s longer than the drain window. Cloud Run allows 10 s at most, and ECS Fargate allows 120 s.
  - At the limit, the log reads `drain window over after` (DEP "Upgrades").
  - The docs do not say what a cut stream looks like to the client. SPEC row 57 measured a 200 with a truncated body.
- **Health.**
  - `GET /healthz` is the liveness probe. `GET /readyz` is the readiness probe and checks that the store is reachable, with `store.readiness_grace_seconds` as a grace period. Both are exempt from `allow_cidrs` (DEP "Health").
  - `/.well-known/oauth-authorization-server` returns 200 only after config load, OIDC discovery, upstream client construction and migration all succeed, so it serves as a boot check (DEP "Health").
  - With Postgres down, `/readyz` fails on every replica while `/healthz` passes (DEP "Outage behavior").
  - The response bodies are not documented.
- **Logs.**
  - Two streams go to stderr. Audit events are one JSON line each, with `ts` and `evt`. Operational lines look like `[gateway] <timestamp> <level> <message>` (OVR, DEP "Logs").
  - Audit event names in DEP: `config.load`, `session.mint`, `session.refresh`, `device.authorize`, `device.verify`, `device.callback`, `auth.denied`, `access.denied`, `access.public_client`, `inference`, `managed.serve`, `desktop_bootstrap.serve`, `desktop_bootstrap.denied`, `spend.blocked`, `admin.denied`, `admin.limit.upsert` and `admin.limit.delete`. `guardrail.trace` is described separately.
  - `CLAUDE_GATEWAY_LOG_LEVEL` sets the operational level. Audit events are always emitted. `CLAUDE_GATEWAY_LOG_FORMAT=json` (v2.1.319) gives `{severity, time, message}`, with `warn` written as `WARNING`. A WARNING about the public internet is logged on every start.
  - `config.load` carries `path` and `sha256` (OVR boot sample). The docs do not say what the hash covers.
- **Upgrade.**
  - The operator pins the version in their own image. Security fixes arrive only when the pin is raised (DEP "Container image", "Upgrades").
  - Migrations run at boot, serialized across replicas by a Postgres advisory lock. The boot log names key 6775156 (OVR sample). Migrations are append-only, so rolling back to an older binary is safe for the database.
  - A rollback re-validates the YAML under the older schema, so remove keys the older release does not know first (DEP "Upgrades").
  - Removing only `groups` from an upstream opens it to everyone. Remove the upstream and every reference to it instead (CFG "Send each team to its own upstream").
- **Two or more processes against one database.**
  - Supported as stateless replicas coordinating through Postgres (DEP "Deployment", "Upgrades").
  - Size the pool so that replicas × `store.max_connections`, counting rolling-update surge, fits what the database has left (DEP "Size the connection pool").
  - The docs do not say outright that replicas must share `jwt_secret`. It follows from local validation. SPEC row 54 measured two processes sharing one secret and one database.
  - Each replica sends at most 256 requests upstream at once (DEP "Concurrent upstream requests").
  - A second OIDC issuer needs a separate deployment (OVR limitations).

## 4. What a config change can do to people other than the operator

The DEP threat model rates control of the gateway's config as comparable to control of MDM, because the gateway holds the upstream credential and pushes managed settings to every connected developer.

| Block | Documented effect on others | Source |
|---|---|---|
| `managed` | Policies are served per user at `GET /managed/settings` with ETag and 304. Clients pick up changes on their hourly poll, and some changes only at the next launch. A change in a person's groups applies at their next silent refresh (within `ttl_hours`) and then the next poll. Hooks, some `env` values (proxy, base URL, `OTEL_EXPORTER_OTLP_ENDPOINT`), `apiKeyHelper`, `statusLine` and some sandbox keys trigger a security approval dialog. A developer who declines has the session end. Non-interactive runs apply the settings without recording an approval. `availableModels`, `deniedModels` and `availableModelsMatch` are enforced at `/v1/messages` with a 400, and an empty list denies every model. Leaving out the default model gives 400s unless `enforceAvailableModels` or `model` is set. `layered` mode can add up to looser rules than any one policy. Gateway policies apply to every invocation, `claude -p` and Agent SDK included. If the gateway is unreachable at startup, signed-in sessions exit after about 10 s. Claude Desktop applies most changes at its next start, checks every 10 minutes while open, and forces a restart after 24 h (`relaunchEnforcementHours`). | CFG `managed`, OVR "What's enforced on developers" |
| `oidc` | `allowed_email_domains` and `allowed_groups` decide who can sign in. With `allowed_groups` set, a refresh that comes back without groups ends the session. Dropping `offline_access` stops silent renewal. A broken `oidc` block stops new sign-ins, while existing sessions run until `ttl_hours`. | CFG `oidc`, DEP "Outage behavior" |
| `session` | Replacing `jwt_secret` without keeping the old one signs everyone out. `ttl_hours` sets deprovisioning latency. | DEP "JWT secret rotation" |
| `upstreams` | Order, failover and `groups` decide who reaches which provider. A developer in no listed group gets a 400. Failover between providers changes which agreement and geography govern a request. `forward_user_identity` sends developers' emails and subjects to the proxy. | CFG `upstreams` |
| `models`, `auto_include_builtin_models` | Decide `/v1/models` and the operator allowlist. A missing id gives a 400 naming the operator's model allowlist. | CFG `models`, DEP troubleshooting |
| `admin` | `admin_groups` grants full admin to anyone with that group. `blocked_message` is shown to blocked developers. Shortening a retention setting deletes audit, spend or identity rows at the next sweep. `group_limit_mode` and the pooled settings change who is blocked. | CFG `admin`, DEP "Postgres" |
| `enforcement` | `true` blocks everyone's inference during a store outage. | CFG, DEP |
| `pricing` | From v2.1.268, the rates are pushed to matched clients as `modelPricing` and change `/usage`, the status line and OTel. A multiplier above 1 brings caps closer. | CFG `pricing` |
| `telemetry` | Setting `forward_to` with `public_url` pushes six `OTEL_*` and `CLAUDE_CODE_ENABLE_TELEMETRY` variables, which triggers the approval dialog on every interactive client. Logs and traces can carry Bash commands, tool inputs and file paths. `resource_attributes` reaches every session. | CFG `telemetry` |
| `access_control` | A wrong list refuses everyone with a 403. A 403 on the managed-settings load shows "Claude Code may not be enabled". Probes stay exempt, so `/readyz` can stay ready while every user is locked out. Empty lists serve any address. | CFG "HTTP tuning", DEP troubleshooting |
| `rate_limits` | Raising `device_verify` weakens protection against code guessing. Limits set too low lock out sign-ins in a large rollout. | CFG, DEP "Large rollouts" |
| `listen` | `public_url` is the IdP redirect and the pushed OTLP endpoint. Changing it breaks sign-in until the IdP has the new redirect URI. `trusted_proxies` decides client IPs for rate limits and audit. | CFG `listen`, DEP troubleshooting |
| `login_notice` | Readable by anyone who can reach the gateway. | CFG |
| `load_test_mode` | Every request gets a canned reply. Never turn it on for a gateway in use. | CFG |

Compared with SPEC's rule ("a publish that changes `managed`, `oidc`, `admin` or `upstreams` needs a signed-in admin"), the docs also show `session`, `models` and `auto_include_builtin_models`, `telemetry`, `pricing`, `enforcement`, `access_control`, `rate_limits`, `listen` and `load_test_mode` acting on people other than the operator. Which of these the rule covers is the plan's decision.

## 5. Versioning

- **Keys tied to versions.** Version requirements appear inline next to each key, always as "requires Claude Code vX or later on the gateway server", and usually with "upgrade every replica before you add the key, and remove the key before you roll back" (CFG throughout). The changelog (CL) is the only other record. The pages have no "added in" table and no per-key deprecation dates.
- **Minimum.** v2.1.195 for `claude gateway` and the sign-in flow (OVR "Prerequisites").
- **Documented minimum versions, for an editor's version check.**

| Version | Keys or behaviour |
|---|---|
| 2.1.198 | `anthropicAws`, failover on 404 |
| 2.1.203 | `desktop` |
| 2.1.207 | partial Bedrock `auth` refused |
| 2.1.227 | `pricing`, `oidc.use_proxy` |
| 2.1.232 | matcher values refused at boot; `desktop` keys `disabledBuiltinTools`, `coworkEgressAllowedHosts`, `managedMcpServers` |
| 2.1.233 | `forward_user_identity` |
| 2.1.242 | `promptCacheTtl`, `subagentPromptCacheTtl` in policies |
| 2.1.259 | `managedMcpServers` in `cli` |
| 2.1.260 | `scope_on_refresh` |
| 2.1.268 | `pricing` with `managed` only |
| 2.1.271 | `multiplier` above 1 |
| 2.1.274 | `connect_timeout_seconds`, drain |
| 2.1.277 | `headers`, proxy-only egress |
| 2.1.281 | `guardrail`, `assume_role`, `resource_attributes` |
| 2.1.282 | `readiness_grace_seconds`, `load_test_mode` |
| 2.1.283 | `mantle` |
| 2.1.284 | `private_key_jwt`, `client_assertion` |
| 2.1.295 | `upstream_ttfb_ms` on cloud upstreams; unknown `desktop` keys warn |
| 2.1.296 | `code` |
| 2.1.299 | gateway-side `deniedModels` check |
| 2.1.300 | `selfHosted*` desktop keys refused |
| 2.1.307 | `anthropicGoogleCloud` |
| 2.1.314 | upstream `groups`, `guardrail_trace` |
| 2.1.316 | `policy_mode`, `input_tagging` |
| 2.1.318 | `mantle.assume_role` |
| 2.1.319 | `login_notice`, `pooled_conflict_rule`, `pooled_priority_order`, `CLAUDE_GATEWAY_LOG_FORMAT` |
| 2.1.321 | unknown `desktop` sub-keys warn |

  Changelog only: `oidc.user_id_claim` (2.1.312), `admin.billing_group_tag` (2.1.327), `oidc.groups_jsonpath` (2.1.331), the new `pricing.overrides` keys and `--check config` (2.1.334), `telemetry.forward_to[].auth.google` (2.1.284), and `models` on every upstream (2.1.295).
- **Managed-settings schema.** The gateway validates `cli` and `code` against the settings schema bundled with its own version, so a newer top-level settings key needs a gateway upgrade first (CFG "What goes in `cli`").
- **Learning the running version.** It is shown on the landing page `/` and in the `x-cc-gateway-version` response header on `/managed/settings` (DEP "Troubleshooting"). On the binary, `claude --version` (CL page header). SPEC also reads `gateway_protocol_version: 1` from the discovery document, which the docs do not mention. A running gateway serves its client protocol reference at `GET /protocol` (OVR).
- **Compatibility promise.** The only stated promise covers the client protocol, and the docs say indefinite compatibility is not guaranteed: "Breaking changes to the protocol are announced in advance" (OVR "Other gateway implementations"). Nothing is promised about the config schema. The gateway pages carry no beta or preview mark. The spend-limits admin API mirrors Anthropic's public Admin API wire shapes (SPD). The cost-report route mirrors a public API that SPEC records as beta (SPEC O-1, not re-checked here).
- **Pace.** The latest CL entry is 2.1.336, dated December 3, 2026. Some keys reach CL before CFG (see section 7).

## 6. Terms

LEG lets customers preinstall or run Claude Code in their products on four conditions: they agree to the Commercial Terms, run the binary as published, leave every built-in sign-in method working, and do not pay for, resell or intermediate their end users' Claude usage. It states the first condition flatly: "The Claude Code binary must not be modified." It allows a plain-text statement that a product runs Claude Code. It bars the Claude Code or Anthropic names or logos in a product, feature or company name, or any use implying Anthropic built or endorses the product. DEP tells each operator to build their own image from a pinned release verified against the GPG-signed manifest. Neither page grants a right to redistribute the binary. Neither page addresses third-party tooling that manages or wraps the gateway or writes its config. This is a reading, not legal advice.

## 7. Gaps

Things the repo's notes rely on, or the plan may want, that the docs do not document:

1. `claude gateway --config <file> --check config`. It is in CL 2.1.334 only, the gateway pages do not mention it, and CFG's "Test a policy before deployment" describes the older order. Its exit codes and output format are not documented.
2. The top-level `$schema` key and any published schema file (SPEC row 40, binary only).
3. The default of `auto_include_builtin_models`.
4. `${VAR}` and lists: whether a reference can stand for a list, filling inside quoted scalars, and a bare `$NAME` not being filled (SPEC row 48, measured). The docs do not list which fields accept expansion. Empty-value refusal is stated for `headers` only.
5. Keys in the changelog but not in CFG: `oidc.groups_jsonpath`, `oidc.user_id_claim`, `admin.billing_group_tag`, `telemetry.forward_to[].auth: { google: {} }`, `pricing.overrides[].cache_write_5m`, `cache_write_1h` and `long_prompt`, and `models` with `*` on non-`mantle` upstreams. Also the environment variable `CLAUDE_GATEWAY_IDP_CONNECT_BY_HOSTNAME`.
6. What `config.load`'s `sha256` hashes (SPEC row 47: `JSON.stringify` of the loaded object, from the binary).
7. The response bodies of `/healthz` and `/readyz` (SPEC row 42: `ok`, `ready`, `503 store unavailable`), and `gateway_protocol_version` in discovery.
8. The routes `/api/oauth/usage` and `GET /v1/organizations/analytics/cost`, which are in CL 2.1.317 but absent from the gateway pages and SPD. Also `/managed/settings` answering `404 not configured` with no `managed` block.
9. The audit event `spend.metered` and the `model` and `ms` fields on `inference` (SPEC row 46). DEP's event list has neither.
10. What the gateway writes under `CLAUDE_CONFIG_DIR` (`.claude.json`, `backups/`, SPEC row 50). DEP only says the directory must be writable.
11. Drain details: refusing new connections includes `/healthz`, and a cut stream arrives as a 200 with a truncated body (SPEC row 57). DEP says only that new connections stop and open ones get the window.
12. The exit code of a refused config, the JSON shape of the error list, and the timing before Postgres (SPEC row 53). The docs say only "field-level error". Postgres retries are documented as three attempts two seconds apart (DEP troubleshooting).
13. That every replica must share `jwt_secret`. This is inferred from local token validation, not stated.
14. A config reload of any kind, or a route to read the running config. The docs describe none, and SPEC row 44 found none in the binary. The plan's write-restart-wait design therefore rests on documented behaviour plus the measured restart facts in SPEC rows 56 and 57.
15. Small doc defect: DEP links `claude-apps-gateway-config#roll-back-a-gateway-that-uses-groups`, an anchor CFG does not have. The guidance sits in the warning under "Send each team to its own upstream".
