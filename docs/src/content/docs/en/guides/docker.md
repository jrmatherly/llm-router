---
title: Docker deployment
pageTitle: Docker deployment
eyebrow: Quick start
lead: "For persistent server deployments: run LLMR Core and the browser management UI in Docker behind a single Nginx entrypoint, and configure ports, authentication, persistence, remote access, backup, and upgrades."
---

## Scope and limitations

The Docker image is intended for a persistent model gateway and browser administration. It contains LLMR Core, the built management UI, PM2, and Nginx. It does not include:

- The Electron desktop app, system tray, or desktop notifications;
- The `llmr` command;
- Launching host-side desktop apps such as Claude App, ChatGPT, or ZCode from inside the container;
- Desktop automatic updates and desktop-only built-in browser integrations.

If the main need is local Agent multi-instance, tray, or desktop app launching, use the desktop distribution; if you need terminal commands without containers, use the [CLI](../cli/).

## Process and port topology

```text
host 3458 -> container Nginx 8080
                         |-> static management UI
                         |-> management RPC: 127.0.0.1:3459
                         `-> model gateway:  127.0.0.1:3456
```

Only the Nginx container port `8080` should be published. `3459` and `3456` are container-internal implementation ports; do not map them to the host individually.

Nginx exposes:

| Path | Purpose |
| --- | --- |
| `/`, `/pages/home/index.html` | Management UI. The root path redirects to the page. Nginx never adds the token and no URL query carries it. |
| `/api/llmr/rpc` | Management RPC, protected by the management token. |
| `/health` | Model gateway health; container or UI status is not reflected here. |
| `/v1/*`, `/v1beta/*`, `/messages`, `/chat/completions`, `/responses`, `/interactions`, `/mcp/*` | Model and MCP gateway endpoints. |

## Quick start with Compose

From the repository root:

```sh
npm run docker:compose:up
docker compose logs -f llmr
```

Open the management URL that the entrypoint prints in the container log, `http://127.0.0.1:3458/#llmr_web_token=<token>`. It is only printed when the token was generated; if you set `LLMR_WEB_AUTH_TOKEN` yourself, open `http://127.0.0.1:3458/` and type the token when the page asks. The token is kept per browser tab, so a new tab asks again. On a fresh volume the management UI is available immediately; the model gateway only starts working after a provider and a model have been added.

When `LLMR_DOCKER_GATEWAY_SOURCE_DIR` points at a local ai-gateway checkout, the npm Compose script packs it before building so the image uses that plugin-capable ai-gateway runtime. Without one, the image uses the package-lock dependency. If you run `docker compose up -d --build` directly, run `npm run docker:prepare-gateway` first. `npm run docker:build` performs the same preparation automatically.

Complete the first-time configuration in this order:

1. Add a provider and at least one model.
2. Create an LLMR client key on the **API Keys** page.
3. Start the gateway on the **Server** page.
4. Request `/health` and confirm it returns `200` with status `ok`.
5. Point the client Base URL at `http://127.0.0.1:3458` and use the LLMR client key you just created.

Stopping or removing the container does not delete the named volume:

```sh
docker compose stop
docker compose down
```

Do not add `--volumes` to `docker compose down` unless you explicitly want to delete all LLMR data.

## Local-only access

The repository default mapping `127.0.0.1:3458:8080` permits access from the current machine only. The left side of the port mapping is the host address and port; the right side is the Nginx container port. Do not change the right side to the internal gateway's `3456`.

## Using `docker run`

Without Compose:

```sh
npm run docker:build
docker run -d \
  --name llm-router \
  --restart unless-stopped \
  --stop-timeout 20 \
  -p 127.0.0.1:3458:8080 \
  -e LLMR_PUBLIC_BASE_URL=http://127.0.0.1:3458 \
  -v llmr-data:/data \
  llm-router:local
```

`--stop-timeout 20` gives the gateway inside the container time to stop on `docker stop`. Docker's default of 10 seconds is shorter than the gateway's own stop, and the Compose file sets the same 20 seconds.

The repository also provides `npm run docker:run`. It uses `3458` and `llmr-data`, but the container runs with `--rm` and has no fixed name or restart policy, so it is better suited to temporary verification.

## Published image

Each release publishes a public `linux/amd64` and `linux/arm64` image to GHCR, tagged with the version, the major.minor, and `latest`. To run it without building, replace `llm-router:local` in the `docker run` command above with `ghcr.io/jrmatherly/llm-router:latest`, or with a version tag such as `:7.1.1` to pin a release.

## Do not mix up the three credentials

| Credential | Purpose | Where configured |
| --- | --- | --- |
| `LLMR_WEB_AUTH_TOKEN` | Management UI / RPC authentication | Container environment variable |
| LLMR client API key | Model gateway request authentication | **API Keys** page in the UI |
| Upstream provider credential | LLMR calling model providers | **Providers** page in the UI |

The web management API hides upstream provider credentials from the browser. In the configuration it returns, the secret fields of providers, provider plugins and Tool Hub are replaced by references that begin `[LLMR REDACTED]`: API keys, pool keys, authentication and cookie headers, private keys, access keys and session tokens, fields named like `*_TOKEN`, `*_SECRET`, `*_PASSWORD` or `*_API_KEY`, upper-case names ending `_KEY` or `_PAT`, and a `key` inside a URL `query` object. A credential read while importing a local agent or a provider manifest is hidden the same way. Leave a reference in place to keep the saved credential, type a new value to replace it, or clear the field to remove it. References stop working when the container restarts, so reload the page afterwards. This guards against a credential being read off the screen or out of a captured response. It does not limit a holder of the management token, who can change where a saved key is sent and can run commands on the host through a saved MCP server, so treat that token as full access. Not covered: LLMR client keys, the upstream proxy password, MCP servers under Agent Profiles, and bot credentials are returned as saved.

Without `LLMR_WEB_AUTH_TOKEN`, the entrypoint generates a new random token on every container start and prints the management URL once to the container log. Nginx never sends the token to a client: opening the root address without a token loads the page, which asks for the token before it shows anything. The page keeps it for the browser tab session. Persistent and remote deployments should pin a sufficiently long, strong token.

Do not write the token directly into shell history. Create an environment file that stays out of version control:

```dotenv
LLMR_WEB_AUTH_TOKEN=replace-with-a-long-random-value
LLMR_PUBLIC_BASE_URL=http://127.0.0.1:3458
```

Use it via `docker run --env-file`, or map the same variables into the Compose service `environment`. A management URL that carries `#llmr_web_token=` should also be protected like a password. The fragment is not sent to Nginx or a reverse proxy, so it stays out of their logs, but it may remain in browser history, screenshots, and tickets.

## Change the external port or address

The host-facing address and the container-internal port are two layers of configuration. When changing the host port, also set `LLMR_PUBLIC_BASE_URL` to the full address clients actually use:

```yaml
services:
  llmr:
    ports:
      - "127.0.0.1:8088:8080"
    environment:
      LLMR_PUBLIC_BASE_URL: http://127.0.0.1:8088
      LLMR_WEB_AUTH_TOKEN: ${LLMR_WEB_AUTH_TOKEN:?set LLMR_WEB_AUTH_TOKEN}
```

`LLMR_PUBLIC_BASE_URL` is synchronized into LLMR's public router endpoint. Its origin is also the browser origin that management RPC accepts. It does not publish a Docker port by itself, nor does it change the Nginx listen address.

## Domain, HTTPS, and reverse proxy

When a reverse proxy or ingress terminates TLS:

```yaml
services:
  llmr:
    ports:
      - "127.0.0.1:3458:8080"
    environment:
      LLMR_PUBLIC_BASE_URL: https://llmr.example.com
      LLMR_WEB_AUTH_TOKEN: ${LLMR_WEB_AUTH_TOKEN:?set LLMR_WEB_AUTH_TOKEN}
```

The reverse proxy should forward all paths to the LLMR Nginx and must:

- Support long-running model requests;
- Not buffer SSE and streaming model responses;
- Allow an adequate request body size;
- Pass the browser's `Origin` and `Referer` headers through unchanged;
- Expose only the reverse proxy entrypoint publicly, while host port `3458` stays bound to localhost;
- Be combined with a firewall, VPN / private network, or additional access control so the management UI is not directly exposed to untrusted networks.

## Persistent data directory

The entrypoint sets `HOME=/data`; the actual data lives at:

```text
/data/.llm-router/
├── config.sqlite
├── app-data/
│   ├── request-logs.sqlite
│   ├── usage.sqlite
│   └── certs/
├── profiles/
└── bin/
```

Prefer a named volume. A bind-mount directory must be writable by the container, and two running LLMR containers must not share the same data.

On a brand-new data directory with neither `config.json` nor `config.sqlite`, the entrypoint writes a minimal legacy-format `config.json` as the first boot. Once the UI saves configuration, SQLite becomes authoritative. On every start, the gateway listener fields and `routerEndpoint` in the JSON / SQLite are also synchronized to the current Docker public address by default.

## Backup and restore

**Settings → Export data** writes a JSON copy of your configuration and data. LLMR cannot restore from it. For a backup you can restore, stop writes first:

```sh
docker compose stop llmr
docker compose cp llmr:/data/. ./llmr-data-backup/
docker compose start llmr
```

The backup contains provider credentials and LLMR client keys, and may contain request / response data; store it as sensitive data.

For a full restore, copy the backup into a new empty volume or an empty `/data` directory with the container stopped. Do not overlay an old backup onto an active directory that still has newer data, otherwise old SQLite WAL / SHM files may mix with new runtime files. Take another backup before replacing existing data.

## Upgrade and rollback

Back up `/data` first, then update the source, refresh the base images, and rebuild:

```sh
git pull
docker compose build --pull
docker compose up -d
docker compose ps
docker compose logs --tail=200 llmr
```

Upgrades run the migrations the current version needs against the persisted data. When rolling back, use both the old image / old source and the pre-upgrade backup together; do not assume an older version can always read a newer database.

## Environment variable reference

A typical deployment only needs `LLMR_WEB_AUTH_TOKEN`, `LLMR_PUBLIC_BASE_URL`, and the Docker port mapping. The internal listener variables normally do not need changing.

| Variable | Default | Description |
| --- | --- | --- |
| `LLMR_WEB_AUTH_TOKEN` | Randomly generated per start | Management UI / RPC token. Persistent or remote deployments should set a fixed strong value of at least 32 characters (`openssl rand -base64 32`); a shorter one stops the container. |
| `LLMR_PUBLIC_BASE_URL` | `http://127.0.0.1:3458` | Full public address written into LLMR configuration. Its origin is the one a non-loopback browser may call management RPC from. Takes precedence over Public Host / Port once set. |
| `LLMR_WEB_ALLOWED_ORIGINS` | Empty | Comma-separated extra browser origins that may call management RPC, such as `https://tools.example.com`. |
| `LLMR_PUBLIC_HOST` | `127.0.0.1` | Only used to compose the public address when no full public URL is set; does not change the Docker port binding. |
| `LLMR_PUBLIC_PORT` | `3458` | Only used to compose the public address when no full public URL is set. |
| `LLMR_DATA_DIR` | `/data` | Data root, also used as the process `HOME`. |
| `LLMR_NGINX_PORT` | `8080` | Nginx listen port inside the container; should match the right side of the port mapping. |
| `LLMR_WEB_HOST` | `127.0.0.1` | Management service listen address inside the container. It must stay loopback: any other address makes the container refuse to start unless `LLMR_WEB_ALLOW_REMOTE=1` is set. In Docker, what you publish with `-p` is what is exposed: no LLMR flag checks it. |
| `LLMR_WEB_PORT` | `3459` | Management service port inside the container. |
| `LLMR_GATEWAY_HOST` | `127.0.0.1` | Model gateway listen address inside the container. |
| `LLMR_GATEWAY_PORT` | `3456` | Model gateway port inside the container that Nginx proxies to. |
| `LLMR_NO_GATEWAY` | `0` | When set to `1`, `true`, or `yes`, only the management UI runs during startup. |
| `LLMR_DOCKER_INIT_CONFIG` | `1` | Set to `0` to disable the first-boot minimal `config.json` bootstrap. |
| `LLMR_DOCKER_SYNC_PUBLIC_ENDPOINT` | `1` | Set to `0` to stop synchronizing existing JSON / SQLite listener and public address fields at startup. |

Changing internal ports requires keeping the PM2 and Nginx variables consistent, with no benefit for normal deployments. Only `LLMR_NGINX_PORT` should ever be published externally.

## Build and smoke test

By default the image builds and runs on `node:24-bookworm-slim`, pinned by digest. To swap the base images:

```sh
docker build \
  --build-arg NODE_IMAGE=node:24-bookworm \
  --build-arg RUNTIME_NODE_IMAGE=node:24-bookworm-slim \
  -t llm-router:local .
```

Run the Docker smoke test:

```sh
npm run test:docker
```

The test creates a temporary container and volume, verifies the single Nginx port, UI / RPC authentication, public address migration, gateway startup, and `/health`, then cleans up automatically. Use `LLMR_DOCKER_TEST_SKIP_BUILD=1` to reuse an existing image, or `LLMR_DOCKER_TEST_IMAGE` to select a local tag.

## Daily operations commands

```sh
docker compose ps
docker compose logs -f llmr
docker compose restart llmr
docker compose config
```

`docker compose ps` shows container health; `/health` shows model gateway health. The two are not interchangeable. `/health` answers without the management token or a client key. It returns the gateway state, its internal core endpoint and a timestamp, and grants no management access.

## Troubleshooting

### The root address returns `302`

This is expected behavior. Nginx redirects the root address to the management page. It does not add a token, and the browser carries a `#llmr_web_token=` fragment across the redirect by itself.

### `/health` returns `502`

It checks the model gateway, not Nginx or the UI. A fresh volume without a configured provider / model returns `502`. Open the UI, finish the configuration, and start the gateway first.

### The UI returns `401` after a token change

Type the current token when the page asks for it (for a generated token, open the `/#llmr_web_token=<token>` URL from `docker compose logs llmr`); close tabs and bookmarks that still use an old token.

### The UI returns `403` from another machine or a domain

Management RPC rejects a browser request whose `Origin` or `Referer` is not trusted. Loopback addresses are always trusted. For any other address, set `LLMR_PUBLIC_BASE_URL` to the exact address in the browser's address bar, and list further origins in `LLMR_WEB_ALLOWED_ORIGINS`, then recreate the container. A client that sends neither header, such as `curl`, needs only the token.

### Clients still use the old port or domain

Update `LLMR_PUBLIC_BASE_URL` and recreate the container. Keep `LLMR_DOCKER_SYNC_PUBLIC_ENDPOINT=1` so existing SQLite configuration is synchronized at startup.

### Configuration disappears after a rebuild

Confirm that `/data` is still mounted to the same named volume or bind mount. `docker compose down` keeps volumes; `docker compose down --volumes` deletes them.

### Bind mount permission errors

Confirm the host directory exists, is writable by the container, and is not mounted read-only. Named volumes usually avoid host UID, ownership, and security label issues.

### The container is healthy, but model requests fail

Container health only means Nginx / UI are reachable. Continue checking **Server** status, provider connectivity, the LLMR client key, routing, and request logs, and inspect:

```sh
docker compose logs --tail=200 llmr
```

## Related pages

- [Install and start LLMR](../install/)
- [CLI installation and command reference](../cli/)
- [Server](../../configuration/server/)
- [API Keys](../../configuration/api-keys/)
