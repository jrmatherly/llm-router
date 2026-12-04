# Apps gateway phase 4b: what the gateway writes to its log

Measured on 2026-12-03 UTC on macOS with `claude gateway` from Claude Code 2.1.335, for the plan [`2026-12-03-apps-gateway-phase-4b.md`](../../plans/completed/2026-12-03-apps-gateway-phase-4b.md). Postgres and Dex ran in containers, the upstream was a mock on loopback, and every process ran under `env -i` with a scratch home. The gateway's environment was the one `appsGatewayEnv` builds, and its config had the shape `renderAppsGatewayConfig` writes, plus an admin write key so the admin routes could be driven. Seven boots: the base config, one with `admin.billing_group_tag` and a managed policy, one with an address deny list, two bad configs, one with Postgres unreachable, one with a trusted proxy.

The logs and scripts are in `private/research/2026-12-03-apps-gateway-phase-4b/` (git-ignored). A delegate ran it, and the author recounted the lines, the key sets and the byte lengths from the saved logs.

## The lines

- Everything goes to stderr. stdout stayed at 0 bytes in every run where the two were captured apart.
- Every line is one JSON object, 124 of 124 across the three logs of gateways that booted. There is no banner, no stack trace and no line that spans lines. A config error is one line whose `message` holds escaped newlines.
- An audit line starts with `ts` and `evt`. `ts` is ISO 8601 in UTC with milliseconds, `2026-12-03T20:07:50.580Z`. `evt` is the event's name.
- Every other line has exactly `severity`, `time` and `message`. The two key sets never overlap.
- A first boot on an empty database wrote 22 lines and 2,827 bytes. One of them is an audit line, `config.load`.

## The events

Bytes include the newline. Every value is a string unless a type is given.

| `evt` | Bytes | Fields after `ts` and `evt` |
|---|---|---|
| `config.load` | 256 to 257 | `path`, `sha256` |
| `device.authorize` | 154 | `request_id`, `result`, `client_ip` |
| `device.verify` | 152 to 157 | `request_id`, `result` (`redirect`, `unknown_code`, `csrf_rejected`), `client_ip` |
| `device.callback` | 162 | `request_id`, `result` (`browser_mismatch`), `client_ip`. Written on failure only |
| `device.deny` | 219 | `request_id`, `result`, `client_ip`, `requested_from`, `requested_at` |
| `session.mint` | 233 | `request_id`, `result`, `sub`, `email`, `client_ip`, `ttl_hours` (number) |
| `session.refresh` | 236 or 295 | On success as `session.mint`. On failure `request_id`, `result`, `client_ip`, `err`, `step`, `answer` |
| `auth.denied` | 177 to 182 | `request_id`, `reason` (`missing_token`, `invalid_token`), `path`, `client_ip` |
| `access.denied` | 155 | `request_id`, `reason` (`ip_denylist`), `client_ip` |
| `access.public_client` | 141 | `request_id`, `client_ip` |
| `inference` | 328 to 361 | `request_id`, `sub`, `email`, `path`, `model`, `upstream` (string or null), `upstream_request_id` (null here), `upstream_cloud_request_id` (null here), `billing_group` (only with a tag), `status` (number), `ms` (number) |
| `spend.metered` | 233 to 259 | `request_id`, `sub`, `billing_group` (only with tags), `model`, `input_tokens` (number), `output_tokens` (number), `cents` (number) |
| `spend.blocked` | 225 | `request_id`, `sub`, `cause`, `cap_cents` (a string), `source`, `period` |
| `admin.denied` | 157 to 160 | `reason` (`no_credentials`, `invalid_key`), `method`, `path`, `client_ip`. No `request_id` |
| `admin.limit.upsert` | 211 to 257 | `actor` (`admin-key:<id>` or `oidc:<sub>`), `target`, `scope_type`, `scope_id`, `period`, `amount` (a string), `pooled_budget` (null, group only) |
| `admin.limit.delete` | 198 to 219 | As upsert, without `amount` |
| `managed.serve` | 279 | `request_id`, `sub`, `email`, `policy_index` (number), `checksum` |
| `desktop_bootstrap.serve` | 204 | `request_id`, `sub`, `email`, `policy_index` (number) |
| `desktop_bootstrap.denied` | 214 | `request_id`, `reason`, `sub`, `email` |

In the binary and not triggered: `policy.blocked`, `policy.skipped`, `guardrail.trace`. Not triggered either: the rate-limited results of the device routes, a failed `session.mint`, and the other reasons of `access.denied`.

## What one action writes

| Action | Lines | Bytes |
|---|---|---|
| A request that succeeds, with the config LLM Router writes | `inference` | 336 |
| The same with `admin.billing_group_tag` set | `inference`, `spend.metered` | 569 |
| A device sign-in | `device.authorize`, `device.verify`, `session.mint` | 539 |
| A refresh | `session.refresh` | 236 |
| A request with a bad bearer or none | `auth.denied` | 177 |
| A request over a cap | `spend.blocked`, and no `inference` | 225 |
| A request with the upstream down | two warnings, then `inference` with status 502 | 782 |
| A cap written through the admin API | `admin.limit.upsert` and one ordinary line | 365 |

## Findings that shape the plan

- **`spend.metered` is written only when `admin.billing_group_tag` is set.** Two requests that succeeded without the tag wrote none, and two with it wrote one each. The config LLM Router renders sets no tag, so a gateway LLM Router runs writes no cost per request today.
- **A successful sign-in is `session.mint`.** `device.callback` appears only when the callback fails, and polling the token route writes nothing.
- **No secret was found in any log.** Searched for: the bearer and its signature, the bearer after a refresh, both refresh tokens, the device code, both user codes, the client secret, the signing secret, the admin key, the Postgres password and the forwarding key. A failed refresh writes the identity provider's own error text in `err`.
- **Personal data.** `email` is in `session.mint`, `session.refresh`, `inference`, `managed.serve` and the desktop events. `sub` alone is in the spend events. `client_ip` is in the device, session, `auth.denied`, access and `admin.denied` events. No event carries a name or a list of groups.
- **How far back the log reaches.** `gateway.log` is cut to its newer half when it passes 1 MiB. At 336 bytes a request, it holds the last 1,560 to 3,120 requests. At 8 MiB it would hold 12,483 to 24,966.
- **Reading it is cheap.** Reading a log of `inference` lines, splitting it and parsing the newest 200 events took a median of 0.6 ms at 1 MiB and 4.2 ms at 8 MiB (7 runs each, the slowest 2.0 ms and 9.2 ms, on the development Mac with the file just written).

## Not run

Linux. A real provider. LLM Router itself: the lines came from a gateway started by a script with LLM Router's environment and config shape, not by the supervisor.
