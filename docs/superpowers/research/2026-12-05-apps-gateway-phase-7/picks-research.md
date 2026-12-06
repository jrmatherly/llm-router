# Phase 7 picks: what two more runs found

Two research runs on the five picks of [`the phase 7 plan`](../../plans/completed/2026-12-05-apps-gateway-phase-7.md), read and measured on 2026-12-05 UTC with Compose v5.5.0 and Engine 29.8.2. This note records what they reported, as the lead passed it on. Each item says whether it was read, run (measured) or inferred, and from where. The plan's author ran none of it. What he read in the code himself, at `main` `46db9e6c`, is marked "read by the plan's author". Paths are under `packages/core/src/` unless they start with another top-level folder. `sup/` is `agents/claude-apps-gateway/supervisor/`.

## P-1: how the binary is fetched and checked

- **The deploy page gives the rule and no Dockerfile.** `https://code.claude.com/docs/en/claude-apps-gateway-deploy`, "Container image", lines 83 to 97: download a pinned release, verify it against the GPG-signed `manifest.json`, copy it in. Read.
- **The setup page's four steps are unchanged,** and it says "Linux: binaries are not individually code-signed". Read.
- **The key.** One RSA 4096 primary key, created 2026-03-30, with no subkey and no expiry. No rotation policy is published. Measured (the key) and read (the pages). Inferred: a rotation shows up as a fingerprint that does not match at build, and the operator changes the build argument after reading the setup page again.
- **No other attestation exists.** Sigstore, SLSA and in-toto files answer 404. The npm package has signatures and no attestations. Measured.
- **Platforms.** The manifest lists `linux-x64`, `linux-arm64` and a `-musl` build of each, and all four answer 200. Measured. The bookworm base is glibc, so `TARGETARCH` maps to `linux-x64` and `linux-arm64`. Read.
- **Retention.** The release bucket still serves 2.1.89, binary and `.sig`, both 200. The apt `latest` repository's oldest version is `2.1.117-1`, of 185. The apt `stable` repository's oldest is `2.1.108-1`, of 73. Measured. This favours the direct fetch over apt for a pin that is kept a long time.
- **`ADD --checksum` checks a hash and no signature,** so it is not a substitute for the manifest check. Read.
- **What the Dockerfile must do.** Verify in a stage of its own. `GNUPGHOME` in a temporary folder. Build arguments for the version and the fingerprint. Require `VALIDSIG <fingerprint>`. Require the manifest's `version` to be the pin. Take the platform from `TARGETARCH`. `sha256sum -c`. `--version` must match. A message before each exit. The last stage copies only the binary, with no `gpg` and no `curl`. Fetch the key at build and do not commit it. This is the research's list, from the pages above and the prototype.

## P-2: how the first supervisor token reaches the gateway

- **Compose has a `pre_start` hook:** a short-lived container per step, run after `depends_on`. It is not run again at a later `up` or a restart, and is run again when the container is recreated. Read (Docker's Compose reference).
- **Measured on v5.5.0:** it ran at the first `up`, not at the second `up`, not at a restart, and again with `--force-recreate`. A step running as root wrote the token as uid 10002 with mode 0400, and the service running as uid 10002 read it. This settles whether one uid can hand a file to another through a named volume.
- **Its own `volumes:` was refused** on v5.5.0, "additional properties 'volumes' not allowed", though the reference documents it. No minimum Compose version is documented. Measured and read. So it is a portability risk today.
- **A service with `service_completed_successfully`** works on any Compose v2. Read.
- **A file-sourced secret ignores `uid`, `gid` and `mode`** (`docs.docker.com/reference/compose-file/container-spec`). Read. So a named volume is the handoff, not a Compose secret.
- **Compose `jobs` are experimental** and are run by `compose run` or cron. Read. Rejected.
- **k3s lets the operator declare `K3S_TOKEN` up front** (`docs.k3s.io/cli/token`). Read. This is the pattern of the "product step" option, in which LLM Router would take a declared enrolment secret.
- **The guard.** The research's recommendation: the one-shot step must check that the token works against the supervisor API and mint again on a 401, not only test that the file exists.

## P-3: plain `http` to a Compose service name

- **The code research came to the plan's two rules.** The record's address (`agents/claude-apps-gateway/session-store.ts:41-52`) and the `llmr-at` upstream's `baseUrl` (`sup/document.ts:162-166`) get the way out. The issuer (`sup/remote-config.ts:38`) and the public address (`sup/document.ts:89-90`) stay strict. Read.
- **Why the two stay strict.** A browser and a developer's client cannot reach a service name, and Claude Code's `/login` accepts `http` only for loopback. Read (Anthropic's pages).
- **The terms.** Single-label names only, refused at the parse when dotted or an IP address. The variable is read in each process, is not stored and is not in the event log. A document's hash does not change. A warning at every start names the hosts. The research's recommendation, the same as the plan's.
- **The device flow's `verification_uri`** (`device-login-service.ts:74-75`) goes to `openExternal`, so it must stay strict: the record's check needs a strict variant. Read.
- **The loader's skip** of a record whose address is refused (`config/config.ts:731-736`) needs a message the operator sees, not a silent skip. Read.
- **The gateway's side.** It accepts an `http` issuer. Its own guard blocks loopback unless `CLAUDE_GATEWAY_ALLOW_LOOPBACK=1` and allows the private ranges of RFC 1918. Read (saved copies of Anthropic's pages). A Docker bridge's addresses are in those ranges. Inferred.
- **Exposure.** On one host's bridge the hop stays in the kernel. Root on the host, or a compromised container on that network with `NET_RAW`, could read it, which is the trust the file already places in Postgres's password. On a LAN it would be clear text, and a single-label name can resolve to a LAN host through a search domain, hence the warning. Inferred.
- **Not run:** whether the gateway accepts an admin's JWT at a `Host` other than its `public_url`, and an `http` `base_url` at run time.

## P-4: where the shape lives

- **Both a `deploy/` folder and sibling files pass** `tests/architecture/claude-apps-gateway-harness.test.mjs:50-54`, which pins only the harness's `compose.yaml` ports. Read.
- **`.dockerignore`** (`tests/architecture/dockerignore.test.mjs:7`) and the guide (about line 386) already point at `docker/claude-apps-gateway/`. The folder's `.gitignore` ignores `.env` and `.state/`. Renovate's default file patterns match both layouts. Read.
- **A test to add:** the deploy Compose file publishes only on `127.0.0.1` and never publishes the supervisor API's port.

## P-5: which LLM Router image the gateway builds from

- **The published image.** `latest`, `9.4.0` and `9.4` are one OCI index, `amd64` and `arm64` plus BuildKit's SLSA provenance. Tags have no `v`. Measured (`docker buildx imagetools inspect`).
- **The digest is only printed.** `.github/workflows/docker-release.yml:122` prints it in the run log. The research's recommendation: put build-push-action's digest into the release notes.
- **Renovate.** The rule of `renovate.json` that turns off tag updates for every `dockerfile` dependency would freeze an LLM Router tag. The research's recommendation: a rule for `ghcr.io/jrmatherly/llm-router` that allows minor and patch with `minimumReleaseAge: null`, since the repo's Dex rule notes that GHCR gives no release date and a 7-day wait holds it for good; and a regex manager on `CLAUDE_VERSION` with the npm datasource `@anthropic-ai/claude-code`, which carries 2.1.337. Read (`renovate.json`) and measured (npm).
- **One pin** for the `llmr` service and the gateway's base, with a test that they are equal. The research's recommendation.
- **A service as a build context.** `additional_contexts: { llmr: "service:llmr" }` fails when `llmr` only names an image: "non-buildable service". Measured. With `build: { context: ../.. }` on `llmr` and the gateway built `FROM` that context it should work. Inferred, not run.
- **Recommendation:** a published tag pinned by digest once a release carries phases 5 and 6, and a build from source until then.

## Items for the Compose file

The research's list. Each is in the plan or under its "Not in this plan" with a reason.

- A health check on the gateway's `/readyz`, since its image has `HEALTHCHECK NONE`.
- `restart: unless-stopped` for LLM Router and Postgres, and `on-failure:N` for the gateway, so an exit 2 on a bad token does not loop.
- `stop_grace_period` of at least the drain plus 5 s.
- Postgres's password from a generated file through `POSTGRES_PASSWORD_FILE`, which also forms `GATEWAY_SECRET_PG`. The gateway's role needs the right to create and alter tables.
- No identity provider ships. The operator registers `/oauth/callback`. Dex is for a demo or a proof only.
- Back up LLM Router's data, the token and state volumes and Postgres together. A restore of mixed ages leaves a token the store never issued.
- The inherited `VOLUME /data` gives each gateway container an unused anonymous volume.
- The binary pin's upgrade path: change it, rebuild, `up -d --build gateway`. The gateway migrates its schema at boot.

## What the plan kept against this, and why

Each was checked in the code by the plan's author.

- **The token check is not a real poll.** A poll that the supervisor API accepts writes the caller's instance to the supervisor's row and can take the gateway's turn (`sup/supervisors.ts:260-263`; F-GATEWAY-118). The real supervisor, starting seconds later with another instance, would be refused for up to 2 minutes. The API checks the token first (`agents/claude-apps-gateway/supervisor-api.ts:48-50`), and a report whose `protocol` is not 1 is answered 409 before any write (`sup/supervisors.ts:255-256`). So `init` sends `{}`: 401 means refused, 409 means known. Read by the plan's author, not run.
- **`init` never mints over a token that exists.** The research said to mint again on a 401. A token minted then is for a gateway of a new id, and the supervisor, whose state folder holds the old one, exits 2 (`sup/follower.ts:98-103`). So on a 401 with a token file there, `init` stops and names the token volume and the gateway's state volume to remove, and it mints only when the token file and the store's record are both absent. With a record and no token file it stops too: the supervisor's name cannot be given twice, and a second supervisor needs a signed-in admin (P-8 of phase 6). Changed by the plan's audit of 2026-12-05 UTC.
- **The digest is not put into the release notes.** The Release workflow publishes the release as its last step (`.github/workflows/release.yml:371`), and Docker Release starts only after that run completes (`docker-release.yml:4-6`). A published release in this repo is not edited. That it cannot be is the lead's account and was not run here. The digest comes from `docker buildx imagetools inspect` when the docs commit after a release needs it.
- **Postgres's password stays a variable of `.env`.** `GATEWAY_SECRET_PG` holds the whole address and has no file form (F-GATEWAY-118, the owner's word that file forms are work of their own), so a password file could not form it without a wrapper script in the gateway's container.
- **The Renovate rules wait.** With `LLMR_IMAGE` and `CLAUDE_VERSION` as lines of the operator's `.env`, no tracked file pins either one, so there is nothing for a rule to move. They belong to the docs commit that puts a released tag into `.env.example`.
- **The image before a release is built by one command, not by a `build:` of the repo's root.** `docker build -t llm-router:local .` and `LLMR_IMAGE=llm-router:local` is how the prototype ran. The `service:llmr` context with a `build:` is inferred, makes the shape depend on a checkout two folders up, and sends the whole repo as a build context.
- **The grace period stays 8 minutes,** phase 6's figure, which is above the research's floor.
- **Two line numbers.** The record's rule ends at `session-store.ts:53`, where the research has `:52`. `sup/document.ts:162-166` is right, and the plan's `:165` was corrected.
- **The two probes moved to the start of PR 2,** before any code, because a refusal by the gateway takes away the reason for that PR.
