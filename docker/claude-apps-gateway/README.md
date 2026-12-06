# Local Claude apps gateway harness

Runs Anthropic's Claude apps gateway on this machine with LLM Router as its single upstream, so the topology the gateway docs describe can be exercised end to end without a cloud account.

The harness runs `claude gateway` natively on the host for development. To deploy a gateway that takes its versions from LLM Router, use the supported Compose shape in [`deploy/`](deploy/) instead: LLM Router, Postgres, a one-shot `init` service and a gateway image built on your machine. `cp deploy/.env.example deploy/.env`, fill it in, and run `docker compose up -d --wait` in `deploy/`. The guide's "In containers" section (`docs/src/content/docs/en/guides/claude-apps-gateway.md`) explains each service, the addresses and what to do when `init` stops.

## What runs where

| Piece | Where | Notes |
| --- | --- | --- |
| `claude gateway` | Native process on the host, `http://127.0.0.1:18080` | The `gateway` subcommand of the installed Claude Code binary. Started by the script with `CLAUDE_GATEWAY_ALLOW_LOOPBACK=1`. It runs with its own home and config directory under docker/claude-apps-gateway/.state, so it does not read or write your Claude files. |
| PostgreSQL | Docker, `127.0.0.1:15432` | `postgres:18-alpine`, database `gateway`, user `gw`, password `pw`, named volume `pgdata` mounted at `/var/lib/postgresql`. The 18 image keeps its data in `18/docker` under it. |
| Dex | Docker, `http://127.0.0.1:15556` | Mock OIDC issuer. The `mockCallback` connector signs every login in as `kilgore@kilgore.trout` with groups `[authors]`. |
| LLM Router | Wherever you run it, default `http://127.0.0.1:3456` | The gateway forwards `/v1/messages` here with `forward_user_identity: true`, so LLMR's request log attributes each call to the developer's e-mail when the client key is marked as a trusted forwarder. |

The script renders `dex.rendered.yaml` and `gateway.rendered.yaml` into this directory from one options object, so the gateway's `public_url`, Dex's `issuer` and the registered redirect URI always agree. Both rendered files and `.env` are gitignored. The JWT secret, the admin write key and the admin read key are generated per run and never committed; each admin key is printed once, the JWT secret lives only in `gateway.rendered.yaml`.

## Run it

With LLMR serving on port 3456 and a client key created under API Keys with Trusted forwarder switched on:

```bash
node scripts/claude-apps-gateway-dev.mjs --api-key <llmr-client-key>
```

Without LLMR, to check the sign-in surface alone:

```bash
node scripts/claude-apps-gateway-dev.mjs --load-test
```

Flags: `--upstream <url>` (default `http://127.0.0.1:3456`), `--port <n>` (gateway, default 18080), `--dex-port <n>` (default 15556), `--keep` (leave the containers, volume and rendered files when the gateway exits).

Check the gateway is up:

```bash
curl -s http://127.0.0.1:18080/.well-known/oauth-authorization-server | jq .device_authorization_endpoint
```

## Sign a Claude Code session in

1. Back up `~/.claude/settings.json`, then add `"forceLoginMethod": "gateway"` and `"forceLoginGatewayUrl": "http://127.0.0.1:18080"`. LLMR's Claude Code profile apply refuses to touch a settings file whose `forceLoginMethod` is `gateway`, so the pin survives a running LLMR.
2. Run `claude`, then `/login`. Accept the fingerprint prompt and approve the mock user in the browser.
3. Pick with `/model` a model id that LLMR routes. The gateway forwards the id unchanged to its `anthropic` upstream, so an LLMR provider or virtual model must answer to that exact id.
4. Send a prompt. With Request logs enabled under Settings, LLMR's Logs page shows a row whose detail panel reads Gateway user `kilgore@kilgore.trout` when the client key is marked as a trusted forwarder. The gateway resolves a model alias such as `claude-sonnet-4-5` to its dated id (`claude-sonnet-4-5-20250929`) before forwarding, so the LLMR provider must list the dated id.
5. Restore `~/.claude/settings.json`.

## Tear down

The script stops the containers, removes the volume and deletes the rendered files when the gateway exits. Pass --keep to leave them, and then run:

```bash
docker compose -f docker/claude-apps-gateway/compose.yaml down -v
```

## Notes

- LLMR's gateway-pinned guard reads `managed-settings.json` and `managed-settings.d/*.json` plus the profile's own settings file. Managed settings delivered through a macOS plist or the Windows registry (HKLM) are not read.
- `--load-test` needs an empty database. The script removes the volume on exit, so this matters only after a run with --keep.

## Verified

2026-10-26, Claude Code 2.1.310 (`claude gateway`), Dex v2.44.0, postgres:16-alpine. Device-flow sign-in as `kilgore@kilgore.trout`, one `POST /v1/messages` through the gateway to an LLMR build on port 3457 (`--upstream http://127.0.0.1:3457`) with a local mock upstream on 3999 that logs received headers: HTTP 200 and the request log row shows Client `kilgore@kilgore.trout`. The mock upstream logged the headers it received: `x-claude-gateway-user-email`, `x-litellm-end-user-id` and `x-claude-gateway-user-id` were absent, while a request sent to LLMR directly with those headers was attributed the same way and reached the upstream without them.

Since the release that carries the trusted forwarder mark, a request sent to LLMR directly with those headers and an unmarked key is labelled by its key name or `User-Agent`. Not run again against this harness.

2026-11-24, Claude Code 2.1.332, load-test mode with a scratch home: boot, device-flow sign-in as the mock user, the spend-limit and cost-report admin routes with that user's bearer, and a restart that kept the session.

2026-11-30, Claude Code 2.1.332, Dex v2.46.1, postgres:16-alpine, load-test mode, scratch homes for the gateway and for LLM Router. The Apps gateway page of an LLM Router build was driven in a browser against this harness, for the spend, caps and audit sections.

- Signed in as `kilgore@kilgore.trout`, a monthly cap of $500.00 for the group `authors` was added and removed from the page, and the audit trail showed both events under `oidc:` and the mock user's id. Served to me listed the gateway's models and said no managed settings are configured.
- A person is in the gateway's effective spend rows only after their first request. Before it the route answers an empty list, with or without a group cap, and the page says "No spend in this period." After one `POST /v1/messages` the mock user's row showed `$0.00 of $500.00`.
- Signed out, every admin section asked for a sign-in or a stored key. With the read key stored as read-only, the three sections loaded with the key, and adding a cap was refused by LLM Router with no POST in the gateway's log.
- A write made with a read key is HTTP 403 `{"type":"error","error":{"type":"permission_error","message":"requires write:spend_limits"}}`. This was measured by storing the read key marked as read and write.
- With the write key, a cap was added and removed, and the audit trail showed both under `admin-key:dev`. After the key was cleared, LLM Router's record held no key and its scratch database's `secrets` table had no row.
- `/managed/settings` answers 401 to a bearer the gateway refuses.
- Not confirmed: that a cap of zero blocks every request. An organization cap of 0 did not block a load-test `POST /v1/messages` (HTTP 200, the canned reply). Load-test replies cost nothing, so this says nothing about a real upstream. Corrected by the run below: the 200 came from the group cap, which overrides the organization's.
- The real home's Claude settings file and LLM Router's config database hashed equal before and after the run.

2026-11-30, a second run, Claude Code 2.1.332, Dex v2.46.1, postgres:16-alpine, load-test mode, a fresh volume and a scratch home, device-flow sign-in by curl as `kilgore@kilgore.trout` (group `authors`). The same `POST /v1/messages` was sent at each step.

- No cap: HTTP 200, the canned reply.
- An organization cap of 0 for the month: HTTP 429 `{"type":"error","error":{"type":"billing_error","message":"spend limit reached"}}`, and the gateway logged `spend.blocked` with `cause` `over_limit`, `cap_cents` `0` and `source` `organization`. So a zero cap blocks in load-test mode too, with nothing spent.
- A monthly cap of 50000 cents for the group `authors` added beside it: HTTP 200. The effective limit's source became the group. A more specific cap overrides the organization's zero.
- The group cap deleted: HTTP 429 again.

The run was at the commit before PR 227's last three, which changed the line the page shows for a refused key. That line was not seen on the harness.

2026-11-30, a third run, Claude Code 2.1.332, Dex v2.46.1, postgres:18-alpine (PostgreSQL 18.7), load-test mode, a fresh volume mounted at `/var/lib/postgresql`.

- The gateway applied eight migrations and answered 200 on `/readyz`. Postgres reported its data directory as `/var/lib/postgresql/18/docker`, on the named volume, with data checksums on and `scram-sha-256` passwords.
- With the write key, an organization cap was created, listed and deleted, and the audit trail showed the create and the delete under `admin-key:dev`.
- Device-flow sign-in by curl as the mock user, then one `POST /v1/messages`: HTTP 200, the canned reply, and the `spend` table had rows after it.
- With the old mount, `pgdata:/var/lib/postgresql/data`, the 18 image refuses to start and names that mount as unused. It also refuses to start on a volume kept from a Postgres 16 run with --keep, at the new mount. Both were run in throwaway containers. Remove such a volume first with the Tear down command.
- Not run on Postgres 18: LLM Router as the upstream, and the Apps gateway page.
