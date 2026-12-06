# Claude Apps Gateway Management, Phase 7 Implementation Plan

> **Status, 2026-12-06 UTC: done. Accepted by the owner, and all three PRs are merged: PR 1 as PR 279 (`605bc849`), PR 2 as PR 280 (`10a18247`) and PR 3 as PR 281 (`16aa352d`), none released.** He accepted all five picks as recommended on 2026-12-06 UTC ("Accept all five"), so the Picks table's bold option of each is a decision, P-3's two-rule way out among them. Each PR was started, opened and landed on his word; what each built differently from this text is under "PR 1 as built", "PR 2 as built" and "PR 3 as built". The five picks were each researched again on 2026-12-05 UTC ([`picks-research.md`](../../research/2026-12-05-apps-gateway-phase-7/picks-research.md)). It was audited on another model on 2026-12-05 UTC against the code at `46db9e6c`. The lead checked the audit's first four findings in the code, the author checked each of the fifteen as he applied it, and all fifteen are applied. One of its sentences was not kept as written, and "The audit" says which.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `docker compose up` on a clean machine reaches a ready gateway, and a version published from LLM Router's web UI lands on it. The gateway container's first process is the supervisor, pulling from the LLM Router service. The operator builds the gateway image from LLM Router's image plus their own `claude`, from a pinned release checked against Anthropic's signed manifest. LLM Router distributes nothing of Anthropic's.

**Architecture:** Three PRs. The first is the gateway image's Dockerfile, which fetches and verifies the binary, and it replaces the Dockerfile in the guide, which does not meet O-2. The second is one stated way out of two address rules, for named hosts of a private container network. The third is the Compose file with a one-shot `init` service that hands the first supervisor token over, the guide, and the spec's proof.

**Tech Stack:** Dockerfile and Compose, a shell `RUN` with `gpg`, TypeScript for the address rule, plain `.mjs` for the init script, `node:test` with `node:assert/strict`.

**Spec:** [`../specs/2026-11-24-claude-apps-gateway-management.md`](../../specs/2026-11-24-claude-apps-gateway-management.md). Gap G-11 and the "Build order" row for phase 7 come from it. Read "Owner's decisions" (D-1 to D-6), "Deployment", O-2, O-11 and "Constraints carried into every plan" before you start. A line here that contradicts one of the owner's decisions is wrong.

**Evidence status.** Three notes in [`../research/2026-12-05-apps-gateway-phase-7/`](../../research/2026-12-05-apps-gateway-phase-7/). [`README.md`](../../research/2026-12-05-apps-gateway-phase-7/README.md) is the prototype, run on 2026-12-05 UTC on OrbStack in `linux/arm64` containers with `claude` 2.1.337 and LLM Router at `fb6e01d5`. [`code-facts.md`](../../research/2026-12-05-apps-gateway-phase-7/code-facts.md) is the code by file and line, with 15 traps. [`picks-research.md`](../../research/2026-12-05-apps-gateway-phase-7/picks-research.md) is two later runs on the five picks, read and measured the same day on Compose v5.5.0 and Engine 29.8.2, with what this plan kept against them. `main` is at `46db9e6c`, and `git diff --stat fb6e01d5 46db9e6c` shows only the first two notes, so every line number of the research holds. The author of this plan read, at `46db9e6c`: the root `Dockerfile`, `docker/entrypoint.sh`, `docker/pm2.config.cjs`, both Compose files, `.dockerignore`, the four architecture tests on Docker files, `docker-release.yml`, the `docker-smoke` job, the guide's "In containers" section, `entrypoints/apps-gateway-supervisor.ts`, `session-store.ts:41-53`, `supervisor/remote-config.ts:14-46`, `supervisor/document.ts:40-172, 211-220`, `net/loopback.ts`, `device-login-service.ts:50-82`, `status.ts:10-72`, `config/config.ts:462-477, 644-650, 726-738, 1018-1045`, `web/management-server.ts:198-235, 286-334, 442-443, 524-533`, and the prototype's `Dockerfile`, `compose.yaml`, `compose.oneshot.yaml` and `init.mjs`. He also read `agents/claude-apps-gateway/supervisor-api.ts:48-66`, `sup/supervisors.ts:224-263`, `renovate.json` and `release.yml:73-88, 371`. He ran nothing but `git` and `grep`. Where the research and the code differ it is said under "What the research got wrong or left out".

**The audit, 2026-12-05 UTC.** A reviewer on another model found two high, eight medium and five low points. The two that would have broken a deployment: `init` minted a new token over an old one after LLM Router's store was lost, which leaves a gateway container that exits 2 and is not started again; and an LLM Router started without the hosts variable cannot read any stored version whose upstream is at a listed name, so its polls answer 503. The author read each cited line (`sup/follower.ts:97-104, 136-143, 373-381`, `sup/versions.ts:96-106, 257`, `sup/supervisors.ts:210-212, 345-348`, `agents/local-providers/claude-apps-gateway.ts:95-105`, `build/test.mjs:101-113`, `scripts/claude-apps-gateway-dev.mjs:224`, `.github/workflows/docs.yml:3-8`) and each holds. One sentence of finding 1 does not: it says the follower boots its stored version and then exits 2. When LLM Router answers, the follower exits before it starts anything (`sup/follower.ts:98-103`); it boots first only while LLM Router is down. The fix is the same either way. Findings 8 and 10 are the audit's measurement and inference, not run by the author.

## Facts this plan rests on

Paths are under `packages/core/src/` unless they start with another top-level folder. `sup/` is `agents/claude-apps-gateway/supervisor/`.

| Fact | How it is known |
|---|---|
| The guide's Dockerfile pipes `https://claude.ai/install.sh` into `bash`. The script downloads the latest build first, checks a sha256 against a manifest fetched over `https`, and never fetches `manifest.json.sig`. Anthropic's setup page says the GPG-signed manifest, key `31DDDE24DDFAB679F42D7BD2BAA929FF1A7ECACE`, is what verifies the binary. So the guide does not meet O-2. | `docs/src/content/docs/en/guides/claude-apps-gateway.md:327-342`, read. The script and the page: research, read; the lead confirmed it. |
| A Dockerfile that does the setup page's steps without the installer builds and runs: `VALIDSIG` for that fingerprint, the manifest's `version` equal to the pin, the platform from `TARGETARCH`, `sha256sum -c`, then `--version`. A wrong fingerprint fails before any download. 2.1.88, which has no signature, fails on the `.sig`'s 404. A changed checksum digit gives `BADSIG`. Each failure prints only `exit code: 1`. | Research, measured. The `BADSIG` was measured with `gpg` on the Mac, not in the Dockerfile. |
| The published image `v9.4.0` has no supervisor entry. PR 276 (`8cda74d9`) is not an ancestor of `v9.4.0`. Phases 4a to 6 are not released. | `git merge-base --is-ancestor 8cda74d9 v9.4.0` fails, run by the author. |
| The supervisor API opens in LLM Router's container from `LLMR_SUPERVISOR_API_PORT` and `LLMR_SUPERVISOR_API_HOST` alone, with no `--allow-remote` check. pm2 passes the whole environment to the server. nginx does not front it. | `web/management-server.ts:207-208, 286-303`, `docker/pm2.config.cjs:22-25`, `docker/entrypoint.sh:154-216`, read. Research, measured. |
| The web token is generated when `LLMR_WEB_AUTH_TOKEN` is unset and printed only to the container log. It has no file form. | `docker/entrypoint.sh:15-22, 218-221`, read. F-GATEWAY-118. |
| The supervisor reads its token from `--token-file`, `LLMR_SUPERVISOR_TOKEN_FILE` or `LLMR_SUPERVISOR_TOKEN`. A file that cannot be read, or is empty, exits 2. A state folder that is the home exits 2. `--llmr-url` must be `https` or loopback `http` unless `--allow-http`. | `entrypoints/apps-gateway-supervisor.ts:45-53, 76-86, 102-112, 123-125, 130-137`, read. |
| A token exists only after LLM Router runs, a gateway record and its config exist, and a supervisor is added. Compose will not create a container whose `secrets:` file is missing. So no single `docker compose up` reaches a ready gateway today. | Research, measured (trap 6). |
| Adding a gateway needs only the web token. Creating the config of a gateway that does not answer needs no sign-in (`gateway-down`), and neither does a gateway's first supervisor (`first-supervisor`). | `config/config.ts:462-470`, `web/management-server.ts:443, 529, 531`, read. Research, measured: the three calls took 4 to 180 ms. |
| `saveApiKeys` takes each key's value from the caller, and a key has a `trustedForwarder` flag. `getConfig` leaves API keys readable. | `config/config.ts:1018-1045`, `contracts/app.ts:1701-1709`, `web/provider-secrets.ts:7-8`, read. Not run from a script. |
| Four address rules each say "`https`, or `http` on loopback", and none has a way out. P-3 lists them. | Read, by file and line, in P-3's table. |
| The render that refuses an `llmr-at` address runs on the supervisor's machine too. | `sup/follower.ts:140, 149`, `sup/supervisor.ts:376`, read. |
| `normalizeClaudeAppsGatewayUrl` has callers in eight other files, and the config loader skips a stored record whose address it refuses, with no line logged. | `grep`, and `config/config.ts:726-738`, read. |
| A supervisor polls every 30 s, and every 5 s for 2 minutes after a turn's verdict. A fresh boot writes its first version with no turn, so the first publish after it waits for the 30 s poll. | `sup/follower.ts:246-248, 269, 318`, read. Research, measured: 29.3 to 29.7 s on three fresh stacks, 4.6 s for the next publish. |
| A poll with a known token and a report whose `protocol` is not 1 answers 409 and writes nothing. An unknown or revoked token answers 401. A real poll writes the row's instance and can take the gateway's turn. | `agents/claude-apps-gateway/supervisor-api.ts:48-66`, `sup/supervisors.ts:229-230, 255-256, 260-263`, read. F-GATEWAY-118 for the turn. |
| A one-shot container that runs as root can write a file owned by uid 10002 with mode 0400 into a named volume, and a service running as uid 10002 reads it. A file-sourced Compose secret ignores `uid`, `gid` and `mode`. | `picks-research.md`, measured for a `pre_start` step, and Docker's Compose reference, read. For a service of its own it is inferred. |
| The gateway's own guard refuses a loopback issuer or upstream unless `CLAUDE_GATEWAY_ALLOW_LOOPBACK=1`, and allows private addresses. A Docker bridge's addresses are private ones. | `picks-research.md`: Anthropic's pages, read; the bridge, inferred. Phase 6 measured a service name accepted on 2.1.336. |
| Anthropic's release bucket still serves 2.1.89, binary and signature. The apt `latest` repository goes back to 2.1.117 and `stable` to 2.1.108. No attestation of another kind exists. The key is one RSA 4096 primary from 2026-03-30 with no expiry and no stated rotation. | `picks-research.md`, measured. |
| The harness's Compose file is pinned to exactly two published ports. Root `.dockerignore` names `.env` at the root only, and the root `Dockerfile` copies the whole context into its build stage. | `tests/architecture/claude-apps-gateway-harness.test.mjs:50-54`, `.dockerignore`, `Dockerfile:15`, read. |
| CI builds and pushes one image, from the root `Dockerfile`. Nothing builds a gateway image. | `.github/workflows/test.yml:148-169`, `docker-release.yml:85-120`, read. |

## What the research got wrong or left out

- **Its pick 3 names the way out "for the upstream and LLM Router's reads only", as if both were checks in LLM Router.** The upstream's rule is in the shared render (`sup/document.ts:162-166`), which the supervisor's machine runs on every version it is given (`sup/follower.ts:140, 149`). A way out that only LLM Router knows would have the gateway's own supervisor refuse the document. P-3 below gives the way out to both processes.
- **It does not say how wide the record's rule reaches.** `normalizeClaudeAppsGatewayUrl` is one function behind the record, the status reads, the admin calls, the device sign-in, the provider import and the config loader. P-3 states what a way out there lets cross.
- **It does not say that a record at a named host disappears when the way out is taken away.** The loader skips it (`config/config.ts:731-736`).
- **The upstream's key.** The prototype's upstream was Anthropic's API. With LLM Router as the upstream, the gateway needs a key that LLM Router only has after it runs. The research does not say how. `saveApiKeys` takes a value from the caller, so `init` can register a key the operator generated. Read, not run.
- **Two line numbers are a little off** and change nothing: the record's rule ends at `session-store.ts:53`, not `:51`, and the token file's two refusals are at `apps-gateway-supervisor.ts:81` and `:84`, not `:79`.
- **Not confirmed by the author:** every measured number, the installer's contents and Anthropic's pages.
- **Not run by anyone:** whether the gateway accepts an admin's token on a request whose `Host` is a service name and not its public address, and whether it calls an `http` upstream at a service name at run time. LLM Router's reads at `http://gateway:<port>` and the upstream at `http://llmr:8080` depend on them. PR 2's first step runs both, before any code.
- **Where the picks' research and this plan differ** is in `picks-research.md`, under "What the plan kept against this": the token check, the digest in the release notes, Postgres's password from a file, the Renovate rules, and how the image is built before a release.

## Picks, accepted by the owner

No run could settle these. The owner accepted the bold option of each on 2026-12-06 UTC. The other options are kept for the record.

| # | Pick | Recommended | The other options | Evidence and why |
|---|---|---|---|---|
| P-1 | How the binary is fetched and checked. | **(a)** A Dockerfile that does the setup page's steps itself: import the key and require its fingerprint, fetch `manifest.json` and `manifest.json.sig` of the pinned version, require `VALIDSIG` for that fingerprint, require the manifest's `version` to be the pin, take the checksum of the build's platform, fetch the binary, `sha256sum -c`, run `--version`. Each refusal prints its own message. The check is a stage of its own, the key is fetched at build and not committed, and the last stage copies the binary and nothing else. | **(b)** The signed apt repository, `claude-code=<version>-1`, which apt checks. Debian bases only. It keeps fewer old versions than the bucket: `latest` goes back to 2.1.117 and `stable` to 2.1.108, where the bucket still serves 2.1.89. The install was not run. `ADD --checksum` checks a hash and no signature, so it replaces none of this. **(c)** The installer, as the guide has it today. It checks no signature and runs the latest binary to install the pinned one, so it does not meet O-2 and is not an option. | (a) was built and run on 2.1.337, and its two refusals were seen. It is the deploy guide's own wording: a pinned release, verified against the signed manifest. The fingerprint in the Dockerfile is the anchor: the key is fetched from the same host as the binary, so a key that does not match it is refused. The live deploy page still says only that: it gives no Dockerfile. No Sigstore, SLSA or in-toto attestation exists to check instead. Against: the Dockerfile is 20 lines of shell that LLM Router now keeps correct. Anthropic states no rotation of the key, so a new key shows up as a fingerprint that does not match, and the operator reads the setup page again and changes the build argument. That is the point of a pin. |
| P-2 | How the first supervisor token reaches the gateway. | **(b)** A one-shot `init` service. It waits for LLM Router's health, makes the gateway record, its config and its first supervisor through the RPC the page uses, and writes the token to a volume that only it and the gateway mount. The gateway waits for it to exit 0. A second `up` does nothing. | **(a)** Two documented steps: start LLM Router, do the steps on the page, write the token file, start the gateway. Three services, as the spec's "Deployment" says, and no script. **(c)** LLM Router creates the three from a declared file at start, with a shared enrolment secret. New product surface. k3s does this with a token the operator declares up front. **(d)** The supervisor waits for its token file where it exits 2 today. Still two steps by hand. **(e)** Compose's `pre_start` hook on the gateway service in place of a service. It ran once at the first `up` and not at a second `up` or a restart (measured), but Compose v5.5.0 refused the hook's own `volumes:`, which its reference documents, and no minimum Compose version is stated. The later option, once that is settled. Compose `jobs` are experimental and run by `compose run`, so they are not an option. | (b) reached ready from one `up` in 4.4 to 6.6 s over three runs, uses no new wire, and rests on two cases the owner already accepted: `gateway-down` for the config and `first-supervisor` for the add (P-8 of phase 6). Only (b) and (c) meet the spec's done line as written, one `docker compose up`. Costs: `init` is a fourth service where the spec says three. `init` holds the web token, which is full access to LLM Router's machine (`web/management-server.ts:312`), so the token is a required line of `.env`. A supervisor token sits in a volume. And trap 15: remove LLM Router's data volume alone and the token in the other volume is one the new store never issued. Task 3.1 makes `init` ask LLM Router whether the token still works, where the prototype only looked for the file, and stop with the volumes to remove when it does not. It never mints over a token that exists. A service with `service_completed_successfully` works on any Compose v2. A named volume is the handoff because a file-sourced secret ignores `uid`, `gid` and `mode`. |
| P-3 | Plain `http` to a Compose service name. Four rules refuse it. This changes rules that phases 5 and 6 set, and it is the security pick of this plan. Its table and its terms are below. | **(c)** One way out, for two of the four rules, on P-2 of phase 6's argument. A variable, `LLMR_APPS_GATEWAY_HTTP_HOSTS`, lists host names. `http` to a listed name passes the record's rule and the `llmr-at` upstream's rule, and nothing else changes. The issuer and the public address keep their rule: a browser and a developer's client cannot reach a service name, and Claude Code's `/login` takes `http` only on loopback. | **(a)** Keep all four. The shape then needs `https` for LLM Router's reads of the gateway, the upstream is Anthropic's API and not LLM Router, and a local trial carries forwarders that are not the product's. **(b)** A TLS proxy with a CA of its own in the Compose file. LLM Router's Node and the gateway's `claude` would each have to trust that CA, and neither was run. | What crosses is listed below. The Compose network already carries Postgres's password and, by P-2 of phase 6, the supervisor's token. Without (c) the spec's own shape cannot be written: LLM Router in a container cannot read a gateway recorded at a loopback address (measured: a publish was refused with `ECONNREFUSED 127.0.0.1:18080`), and the create refuses `http://llmr:8080` as the upstream (measured). Against: a rule with a way out is weaker than a rule. Someone who sets the variable on a real network sends an admin's token, an admin key and a forwarder key in the clear. The code research of 2026-12-05 came to the same two rules. |
| P-4 | Where the shape lives. | A folder of its own beside the harness: `docker/claude-apps-gateway/deploy/`, with `compose.yaml`, `Dockerfile`, `init.mjs` and `.env.example`. | The same files beside the harness's, as `compose.deploy.yaml` and so on. Or a new top-level folder. | The spec says "a supported shape next to the harness". A test pins the harness's `compose.yaml` to two ports (`claude-apps-gateway-harness.test.mjs:50-54`), so the shape cannot go into that file. In a folder of its own the spec's command, `docker compose up`, works with no `-f`, the build context holds nothing of the repo, and the harness stays as it is for the native-binary loop. |
| P-5 | Which LLM Router image the gateway builds from. | One pin for both. The `llmr` service and the gateway's base are the same `LLMR_IMAGE`, with no default, and a test keeps them one variable. Once a release carries phases 5 and 6, the guide says to set its tag with its digest. Tags have no `v`: `9.4.0`, `9.4` and `latest` are one index for `amd64` and `arm64` (measured). Until a release holds PR 276 and this phase, the proof builds LLM Router's image from the branch (`docker build -t llm-router:local .`). No PR of this plan waits for a release. | A default of `ghcr.io/jrmatherly/llm-router:latest`, which today has no supervisor. Or a `build:` of the repo's root on the `llmr` service with the gateway built `FROM` that service's context. Compose refused `additional_contexts: service:llmr` for a service that only names an image (measured), and the form with a `build:` was not run. It ties the shape to a checkout and sends the whole repo as its context. | `v9.4.0` has no supervisor entry, so any default written today is wrong. A release needs the owner's word, and his order is one VM pass after the whole plan and then a release. The supervisor refuses an LLM Router of another protocol or another render, so the gateway image and the LLM Router service should be one image, which one variable gives. After the release a docs commit puts the tag and digest into `.env.example` and the guide. |

P-2 adds a fourth service to the spec's "three". P-3 adds a way out the spec does not have. Each line of the spec they change is marked "2026-12-05, phase 7" after PR 3, as phase 6's were.

### P-3: the four rules, and what the way out allows and refuses

| | The rule | Where | What it guards | With the way out |
|---|---|---|---|---|
| A | A gateway record's address is `https`, or `http` on loopback. | `normalizeClaudeAppsGatewayUrl`, `agents/claude-apps-gateway/session-store.ts:41-53`. Called for the record (`config/config.ts:468, 474, 647, 733`), the status reads (`status.ts:16, 67`), the admin sessions (`admin-sessions.ts:41, 77, 83`), the device sign-in (`device-login-service.ts:54, 74, 75`), the publish's checks (`sup/publish.ts:342`, `sup/registry.ts:253`), the desktop link (`desktop.ts:27, 39`) and the provider import (`local-providers/claude-apps-gateway.ts:96`). | Everything LLM Router sends to a gateway: a person's access and refresh token, the static admin key, the cap and spend calls, and, when the gateway is imported as a provider, the requests themselves. | `http` to a listed name passes. |
| B | A remote gateway's `oidc.issuer` is `https`, or `http` on loopback. | `sup/remote-config.ts:38`. | What the gateway and a person's browser send to the identity provider: the client secret at the token exchange, and the sign-in itself. | Unchanged. |
| C | `listen.publicUrl` is `https`, or `http` on loopback. | `sup/document.ts:89-90`. | Where every developer's client sends its token. It is the issuer of the gateway's tokens and the address registered at the identity provider. | Unchanged. |
| D | An `llmr-at` upstream's `baseUrl` is `https`, or `http` on loopback. | `llmrAtBaseUrl`, `sup/document.ts:162-166`, inside the render, so it runs at the create (`sup/remote-config.ts:41`), at every version write and on the supervisor's machine (`sup/follower.ts:140, 149`). | The forwarder key, whose holder can name any person to LLM Router, and every prompt and reply. | `http` to a listed name passes, in each process that has the variable. |

The supervisor's own `--llmr-url` is a fifth rule with a way out already, `--allow-http` (`entrypoints/apps-gateway-supervisor.ts:130-137`). It is not touched.

The terms of the way out, as recommended:

- **A deployment fact, not a setting.** `LLMR_APPS_GATEWAY_HTTP_HOSTS` is read from the process's environment. Nothing stores it, no RPC sets it, no document carries it and no event records it, so neither a holder of the web token nor a publisher can widen it. A document's bytes and both of its hashes are what they were. This is the reasoning of P-6 of phase 6.
- **Each side consents for itself.** LLM Router's variable lets it record and read a gateway at a listed name, and accept a listed name as an upstream when a config is written. The supervisor's variable lets its machine render that upstream. A supervisor without it refuses the version in words of its own that name the variable and the host, and the gateway keeps what it ran. Today that refusal would read "renders version N differently from LLM Router. Their releases differ." (`sup/follower.ts:138-142`), which is wrong and sends the operator to the wrong place.
- **A listed name is one DNS label.** 1 to 63 of `a` to `z`, `0` to `9` and `-`, compared in lower case with the URL's parsed host name. An entry with a dot, a colon, a slash or a `*`, and an IP address, is not accepted and is named in the start warning. So a Compose service name can be listed and a public name such as `gw.example.com` cannot, whatever the variable says.
- **Allowed with `gateway,llmr`:** a record at `http://gateway:<port>` and every call of rule A to it, and an `llmr-at` upstream at `http://llmr:<port>`.
- **Still refused:** `http` to any name not listed, to any name with a dot and to any address that is not loopback, for rules A and D. Any `http` issuer or public address that is not loopback, rules B and C, whatever is listed. A sign-in address the gateway hands back for a person's browser (`device-login-service.ts:74-75`), which keeps the strict rule because a browser opens it. The supervisor's `--llmr-url` without `--allow-http`.
- **It warns at every start,** as `--allow-http` does: the server and the supervisor each print the names they accept and what crosses in the clear.
- **What then crosses the private network in plain `http`:** on LLM Router's reads, a signed-in admin's access and refresh token and the static admin key; from the gateway to LLM Router, the forwarder key and every prompt and reply. On one host's bridge the hop stays in the kernel, and root on that host, or a compromised container on that network that can open a raw socket, can read it. That is the trust the file already places in Postgres's password. Inferred, not measured.
- **A name is not a network.** A single label can resolve to a host on a LAN through a search domain, and there the same traffic is clear text on a wire. The rule cannot tell, which is why the warning names each host at every start.
- **Three costs to state in the guide.**
  - Every LLM Router process that has the variable accepts the names, the provider import included, so it is documented for `llmr serve`, the Docker image and the supervisor and nowhere else.
  - **Taking the variable away breaks more than the list.** A record at a listed name is skipped by the loader. And every read of a stored version re-renders it (`sup/versions.ts:96-106`), so a version or a draft whose upstream is at a listed name reads as "cannot be read", whether or not its record still lists, and each supervisor's poll answers 503 (`sup/supervisors.ts:210-212, 345-348`). The gateways keep serving what they run. Nothing is lost, and it all reads again when the variable is back. PR 2 makes the loader say so in a line the operator sees, where today it skips in silence, and makes the render's refusal name the variable, so the 503's reason does too.
  - **A gateway at a listed name can be imported as a provider, and in this shape that is a loop.** The gateway's upstream is this LLM Router. The check that catches the loop, `forwardsToThisRouter` (`agents/local-providers/claude-apps-gateway.ts:95-105`), looks only at local host names and owned gateways. The guide warns, as it already does for an `llmr-at` upstream, and its line that says plain `http` is accepted only for `localhost` (`:399`) is corrected. A check is under "Not in this plan".
- **A name that does not resolve may leave the machine.** Inferred, not measured: while the gateway's container is absent, Docker's resolver may pass `gateway` on with the host's search domains, and LLM Router's next read would carry an admin's token to whatever answers. So the shipped file sets `dns_search: .` on `llmr`, and the proof measures it.

## Decided already, and not open here

- **No `claude` binary in any image LLM Router publishes** (O-2). The gateway image is built on the operator's machine. No workflow builds or pushes it.
- **The supervisor is the gateway container's first process and pulls from the LLM Router service** (the spec, "Deployment"). Pull, never push.
- **`--allow-http` is the supervisor's way out for its poll** (P-2 of phase 6), and the Compose shape uses it.
- **The supervisor API is turned on by two variables of the image, with no `--allow-remote`, and warns off loopback** (P-6 of phase 6, and the owner's word of 2026-12-05 on F-GATEWAY-117).
- **A gateway's first supervisor needs no signed-in admin, and a config for a gateway that does not answer needs none** (P-8 of phase 6). Every later publish needs a signed-in gateway admin (P-2 of phase 5), each browser signing in on its own (O-11).
- **Secrets never enter a version, and a remote gateway's values never pass through LLM Router.** They are `GATEWAY_SECRET_` variables of the gateway's container.
- **A supervisor stops its gateway when it stops** (P-7 of phase 6), so the container's grace period is 8 minutes.
- **File forms for the web token and the `GATEWAY_SECRET_` variables are work of their own** (the owner's word of 2026-12-05, F-GATEWAY-118).
- **LLM Router runs no Postgres and no identity provider of its own** (the spec). The Compose shape supplies Postgres as a service, as the spec says, and takes the operator's issuer.
- **No test imports the gateway binary or needs Docker.** The image and the Compose file are pinned by their text, and run in the proof.
- **A live check proves first that it cannot touch the real home.** `env -i`, a scratch home, and the real files hashed before and after.
- **npm only. Docs-only changes go straight to `main`, code through a branch and a squash-merged PR. A release, a tag and a fork push need the owner's word.**

## The shape

```
docker/claude-apps-gateway/deploy/
  compose.yaml      llmr, postgres, init, gateway
  Dockerfile        the gateway image: LLM Router's image plus a verified claude
  init.mjs          the first gateway record, config and supervisor, by RPC
  .env.example      every variable, with the command that generates each secret
  .dockerignore     `*`: the build sends nothing of the folder
```

- **`llmr`** is `${LLMR_IMAGE}` with `LLMR_WEB_AUTH_TOKEN`, `LLMR_SUPERVISOR_API_PORT=3460`, `LLMR_SUPERVISOR_API_HOST=0.0.0.0` and `LLMR_APPS_GATEWAY_HTTP_HOSTS=gateway,llmr`, its data volume, and port 8080 published on `127.0.0.1`. Port 3460 is not published.
- **`postgres`** is the harness's service with its password from `.env`, and no published port. Its one user owns the database, so the gateway can create and alter its tables at boot. The password stays a variable: the gateway needs it inside `GATEWAY_SECRET_PG`, which has no file form.
- **`init`** is `${LLMR_IMAGE}` with `init.mjs` bind-mounted read-only from the folder, `entrypoint: ["node", "/init.mjs"]` in place of the image's own, and `user: "0"`, since the image runs as `USER llmr` (`Dockerfile:78`) and a fresh named volume is root's. It runs once and exits. It gets the web token, the fields of the config that are not secret, and the upstream key, which it registers. It writes the token into a named volume as the supervisor's uid with mode 0400.
- **`gateway`** is built by the operator from `Dockerfile`. Its entrypoint is the supervisor's entry, with `LLMR_SUPERVISOR_URL=http://llmr:3460`, `LLMR_SUPERVISOR_ALLOW_HTTP=1`, `LLMR_SUPERVISOR_STATE_DIR=/state`, the token file in the token volume, which it mounts read-only, `LLMR_APPS_GATEWAY_HTTP_HOSTS=llmr`, the four `GATEWAY_SECRET_` variables and `stop_grace_period: 8m`. It listens on `0.0.0.0:8080` in its container, published on `127.0.0.1`. It starts after `init` exits 0 and Postgres is healthy. Its health check asks its own `/readyz`, so `docker compose up --wait` returns on a ready gateway.
- **Restarts.** `llmr` and `postgres` are `unless-stopped`. The gateway is `on-failure:5`. The supervisor exits 2 for a usage error, such as a token file that is missing or empty, and for a state folder that holds another gateway (`entrypoints/apps-gateway-supervisor.ts:81, 84`, `sup/follower.ts:98-103`), and neither mends by itself, so five tries and then it stays down with its message in the log. A token that LLM Router refuses is not an exit: the supervisor logs the answer and keeps polling (`sup/follower.ts:381`). The 8 minutes of grace are well over the research's floor of the drain plus 5 s, and are phase 6's figure: a stop waits behind a publish.
- **The addresses.** The record is `http://gateway:8080` (rule A, the way out). The upstream is `llmr-at` at `http://llmr:8080`, which is nginx in front of LLM Router's model API (`docker/entrypoint.sh:198-210`) (rule D, the way out). The public address and the issuer are the operator's own (rules B and C, unchanged). The public address may be `http` on loopback for a trial on one machine, since the gateway's port is published there. The issuer may not in practice: it must be one address that both the gateway's container and a person's browser reach, and a loopback address is the container's own. The proof gets round that with a forwarder that is not the product's.
- **The host's ports.** Both services listen on 8080 inside. `llmr` is published as `127.0.0.1:${LLMR_PORT:-3458}` and the gateway as `127.0.0.1:${GATEWAY_PORT:-18081}`, and the public address of a trial is the second.
- **`.env`** is the operator's, made from `.env.example`, git-ignored and docker-ignored. Every value the stack cannot run without is required by Compose's `${NAME:?}` form, so a missing one stops `up` with its name.

## PR 1: the gateway image fetches and verifies the binary

Branch `feat/apps-gateway-verified-image`, from `main`. It needs P-1, P-4 and P-5.

- [x] Depends on: nothing.

### Task 1.1: the Dockerfile, its pins, and the guide

**Files:**
- Create: `docker/claude-apps-gateway/deploy/Dockerfile`, `docker/claude-apps-gateway/deploy/.dockerignore`
- Create: `tests/architecture/claude-apps-gateway-deploy.test.mjs`
- Modify: `docs/src/content/docs/en/guides/claude-apps-gateway.md` (the Dockerfile block and the paragraph above it, `:325-344`, and the Compose block's `build:`, `:354`)

The Dockerfile is the prototype's, with four changes. `CLAUDE_VERSION` and `LLMR_IMAGE` have no default. Each check prints why it failed before it exits. `GNUPGHOME` and every fetched file stay in the `fetch` stage. The comment at its head names the setup page it follows.

- [x] **Step 1: failing tests,** on the files' text:
  - the `fetch` stage's base is the image the root `Dockerfile`'s `NODE_IMAGE` names, digest included, so the two move together;
  - the fingerprint is a build argument whose default is `31DDDE24DDFAB679F42D7BD2BAA929FF1A7ECACE`, and no key file is in the folder. The file fetches `manifest.json.sig`, requires `gpg --verify` to exit 0 and a status line that matches `^\[GNUPG:\] VALIDSIG <fingerprint>` from its start, refuses a `.sig` that is not a detached signature (`gpg` would verify the data inside it and never look at `manifest.json`), compares the manifest's `version` with `CLAUDE_VERSION`, and runs `sha256sum -c`;
  - `TARGETARCH` maps `amd64` to `linux-x64` and `arm64` to `linux-arm64`, and anything else fails with a message;
  - it names no `install.sh`, no `claude.ai/install` and no `latest`;
  - `ARG CLAUDE_VERSION` and `ARG LLMR_IMAGE` have no default, and an empty `CLAUDE_VERSION` fails with a message;
  - each of the seven refusals has its own message: the key's fingerprint, a signature that is not detached, the manifest's signature, the manifest's version, no build for the platform, the binary's checksum, the binary's `--version`;
  - `ARG TARGETARCH` is declared in the `fetch` stage, and `/state` is made in the image and owned by the supervisor, so a named volume mounted there starts as the supervisor's;
  - the guide's Compose block passes `LLMR_IMAGE` and `CLAUDE_VERSION` as build `args`. Without them the block stops building the moment the Dockerfile's two arguments lose their defaults, and the docs site is published on every push to `main` that touches `docs/` (`.github/workflows/docs.yml:3-8`), long before PR 3 replaces the block;
  - the last stage installs nothing and copies one file from the `fetch` stage, the binary;
  - the last stage is `FROM ${LLMR_IMAGE}`, ends as `USER supervisor`, has `HEALTHCHECK NONE`, and its `ENTRYPOINT` is `node /app/packages/core/dist/main/apps-gateway-supervisor.js`;
  - the supervisor's home is not `/state` (trap 5);
  - the guide's one `dockerfile` block is this file, byte for byte, and the guide names no `install.sh`;
  - no file under `.github/workflows/` names `claude-apps-gateway/deploy` or `downloads.claude.ai`.
- [x] **Step 2: run them and see them fail.** `node build/test.mjs architecture && node --test .test-dist/architecture/test/claude-apps-gateway-deploy.test.js`.
- [x] **Step 3: write it.** The guide's paragraph says what the build checks and why the installer is not used: it checks no signature, and it runs the latest build to install the pinned one. It also says how to get an LLM Router image before a release holds the supervisor: `docker build -t llm-router:local .` from a checkout, then `LLMR_IMAGE=llm-router:local`. And that a local tag as the base works only with buildx's default `docker` driver: a `docker-container` builder cannot see the local image store.
- [x] **Step 4: checks.** `npm run typecheck`, `npm run lint`, `npm run test:architecture`. No package's source changes, so the four package suites are run once before the PR opens and not per commit.
- [x] **Step 5: commit.** `feat(apps-gateway): a gateway image that verifies claude against the signed manifest`

### Review and landing of PR 1

- [x] Live box, on the Mac, every command under `env -i` with a scratch home and the Docker socket named by `DOCKER_HOST`, the real home hashed before and after. The scratch home gets a `.docker/cli-plugins` folder with links to the real `docker-buildx` and `docker-compose` plugins. Measured by the audit: without it `docker buildx` and `docker compose` are unknown commands, and the legacy builder leaves `TARGETARCH` empty, so the platform check refuses. LLM Router's image is built from the branch. Each line is a pass or a fail:
  - the build passes for the pinned version on `linux/arm64`, and `claude --version` in the image, as uid 10002, prints the pin;
  - the `fetch` stage passes for `--platform linux/amd64`. If the emulated binary cannot run its `--version`, the box says so and it stays unproven;
  - a wrong fingerprint is refused before the manifest is fetched, with its message;
  - `CLAUDE_VERSION=2.1.88` is refused with its message;
  - in a scratch copy of the Dockerfile with one line added that changes one digit of `manifest.json` after its download, the build is refused at the signature, with its message;
  - in another scratch copy, with the `.sig` replaced by a signed message that is not detached, the build is refused with its message;
  - `docker history` of the image shows no layer with the key, the manifest or `gnupg`.
- [x] Perf box: `docker build --no-cache` of the gateway image with the base images already pulled, three builds. The line: a median under 60 s. The baseline is the prototype's 29 s, of which the fetch stage was 9.7 s. What limits it is one download of 411 MB.
- [x] A reviewer on another model reads the branch in a `git archive` copy and tries to get a binary past the checks: a manifest of another signed release at the pinned path, a platform the manifest lacks, a key file with two keys.
- [x] The PR opens on the owner's word.

### PR 1 as built

Merged as PR 279 (`605bc849`) on 2026-12-06 UTC, not released. It was started, opened and landed on the owner's word. The live box ran on the Mac under `env -i` with a scratch home on OrbStack, LLM Router's image built from a `git archive` of the branch, and `claude` 2.1.337. Every line held: the build on `linux/arm64` with `claude --version` as uid 10002, the fetch stage on `linux/amd64` (its `--version` ran under emulation), a wrong fingerprint refused before the manifest was fetched, a changed manifest digit, a signature that is not detached, and `docker history` with only the binary from the fetch stage. The real home's hashes were equal but for `~/.claude.json`, which held no path of the run. The perf box: three `--no-cache` builds took 27.7, 25.0 and 23.5 s, a median of 25.0 s against the line of 60 s. The seven checks passed (typecheck, lint, architecture 261, core 3639, ui 674, electron 48, cli 30), and the Tests workflow, Docker smoke, End to end, the docs build and CodeQL were green on the head `a4e676bd`. What the PR left open is F-GATEWAY-120 in the register.

What differs from the text above:

- **2.1.88 has no manifest at all now,** so it is refused at the manifest's download ("there is no manifest for 2.1.88"), not at the signature's 404.
- **A build argument with no value is unset, not empty,** so under `set -u` the shell stopped with "parameter not set" before the message of `CLAUDE_VERSION`. The legacy builder leaves `TARGETARCH` unset the same way. Both are read as `${NAME:-}`, and both refusals were seen with their own messages.
- **An eighth refusal: a signature that has expired, or a key that is revoked.** A review agent found that `gpg --verify` exits 0 and still prints `VALIDSIG` for a revoked key. The lead ran it on bookworm's gpg 2.2.40 in a container, and the build now also requires `GOODSIG`. The live box refused a revoked throwaway key with its own message, and ran every earlier line again.
- **The test pins the whole Dockerfile by its sha256.** The attack review on another model found no way past the checks, but seven edits that weaken one still passed the fragment checks. The pin fails on any edit, and its message says to rerun this live box first. The folder must hold exactly `Dockerfile` and `.dockerignore`, and the Compose check reads the `gateway-a` service alone.
- **The guide** says a supervisor refuses a version it renders differently from LLM Router, which another release can do, where it said the supervisor refuses an LLM Router of another release, and that the fingerprint is 40 upper-case hex characters. Its example `llmr` service reads `${LLMR_IMAGE:?}`, so the two services share the one variable (P-5).

## PR 2: named hosts of a private network may be reached in plain `http`

Branch `feat/apps-gateway-private-http-hosts`, from `main`. It needs P-3 as recommended. With P-3 (a) this PR is not built, and PR 3's upstream is Anthropic's API.

- [x] Depends on: nothing. With the variable unset nothing changes.

### Task 2.1: the list, and the two rules that read it

**Files:**
- Create: `packages/core/src/agents/claude-apps-gateway/http-hosts.ts` (the parse of `LLMR_APPS_GATEWAY_HTTP_HOSTS`, and `isListedHttpHost(hostname, env)`). It imports nothing of the store, because `sup/document.ts` must not.
- Modify: `packages/core/src/agents/claude-apps-gateway/session-store.ts` (`normalizeClaudeAppsGatewayUrl` accepts a listed host, and takes an option that keeps the strict rule)
- Modify: `packages/core/src/agents/claude-apps-gateway/device-login-service.ts` (`:74-75` ask for the strict rule)
- Modify: `packages/core/src/agents/claude-apps-gateway/supervisor/document.ts` (`llmrAtBaseUrl` accepts a listed host; `isHttpsOrLoopbackHttp` is unchanged, since rules B and C and `--llmr-url` use it)
- Modify: `packages/core/src/config/config.ts` (the loader, `:731-736`, warns once for a record it skips for its address)
- Modify: `packages/core/src/agents/claude-apps-gateway/supervisor/follower.ts` (`:136-143`: a refusal of its own for an upstream this machine does not list, before the hash is compared)
- Test: `packages/core/test/unit/agents/claude-apps-gateway-http-hosts.test.mjs` (new), `claude-apps-gateway-session-store.test.mjs`, `claude-apps-gateway-document.test.mjs`, `claude-apps-gateway-remote-config.test.mjs`, `claude-apps-gateway-device-login.test.mjs`, `claude-apps-gateway-follower.test.mjs`, `claude-apps-gateway-versions.test.mjs`, `claude-apps-gateway-supervisors.test.mjs`, `packages/core/test/unit/config/apps-gateways-config.test.mjs`

- [x] **Step 0: two probes on the real gateway, before any code.** In the prototype's stack or a copy of it, with a public address of `http://127.0.0.1:<port>`. From another container, at `http://gateway:<port>`: `/readyz`, the discovery document, and an admin route with a signed-in admin's token. Then one request through a gateway whose upstream is `http` at a service name. If the gateway refuses a `Host` that is not its public address, the record cannot be at a service name. If it refuses the upstream, LLM Router cannot be its upstream in this shape. Either way stop: P-3 (c) does not carry that rule, and the plan goes back to the owner.
- [x] **Step 0b: look for copies of the rule.** `grep` `packages/ui/src` and `packages/cli/src` for a check of a gateway's address or an upstream's address that would refuse a listed name before the server sees it. The author found none in `packages/ui/src/pages/home/shared`. A copy that exists is listed in the PR and left strict, with the page's refusal reworded to name the server's.
- [x] **Step 1: failing tests.**
  - with the variable unset, every existing test of the two rules passes as it is, and the render of every document the tests build is byte for byte what it was;
  - with `gateway,llmr`: a record at `http://gateway:8080` normalizes to its origin, an `llmr-at` upstream at `http://llmr:8080` renders, and `http://other:8080` is refused by both with today's words;
  - the parse: entries are trimmed and lower-cased, an empty one is dropped, and `gw.example.com`, `10.0.0.5`, `[::1]`, `gateway:8080`, `*`, `gate way` and a label of 64 characters are each not accepted and are returned as ignored;
  - the host is the URL's parsed host name: `http://gateway@evil.example`, `http://evil.example/#gateway`, `http://gateway.evil.example` and `http://gateway.` are refused with `gateway` listed;
  - rule B: an issuer at `http://dex:5556` is refused with `dex` listed. Rule C: a public address at `http://gateway:8080` is refused with `gateway` listed;
  - the supervisor's entry still exits 2 for `--llmr-url http://llmr:3460` without `--allow-http`, with `llmr` listed;
  - a device sign-in whose gateway hands back a sign-in address at `http://gateway:8080` is refused with `gateway` listed;
  - the loader lists a stored record at `http://gateway:8080` with the variable, skips it without, and warns once per record with the gateway's name, the host and the variable's name. Its versions are still in the store;
  - with the variable set and unset, no event and no stored row differs, and a document's `sha256` and document hash are equal;
  - **reads with the variable unset,** of a gateway whose active version and draft name the upstream `http://llmr:8080`: reading the versions, reading the draft and saving it each fail with "cannot be read" and a reason that names the host and `LLMR_APPS_GATEWAY_HTTP_HOSTS`, a supervisor's poll throws so the API answers 503, and with the variable set again each reads as before and no row changed in between;
  - **the supervisor without the variable:** a turn whose document names the upstream `http://llmr:8080` is `refused` with exactly "This machine does not list llmr in LLMR_APPS_GATEWAY_HTTP_HOSTS, so its gateway may not reach http://llmr:8080 in plain http.", and not with "renders version N differently". With the variable it is tried. A render that truly differs still reads "Their releases differ.".
- [x] **Step 2: run them and see them fail.** `node build/test.mjs core && node --test .test-dist/core/test/unit/agents/claude-apps-gateway-http-hosts.test.js`.
- [x] **Step 3: write it.**
- [x] **Step 4: checks.** `npm run typecheck`, `npm run lint`, `npm run test:core`, `npm run test:ui`, `npm run test:electron`, `npm run test:cli`, `npm run test:architecture`.
- [x] **Step 5: commit.** `feat(apps-gateway): plain http to the named hosts of a private network, for a gateway's record and its LLM Router upstream`

### Task 2.2: the warning at every start, and the words

**Files:**
- Modify: `packages/core/src/web/management-server.ts` (beside `describeAppsGatewaySupervisorApi`, `:320-334`: the lines for the variable), `packages/core/src/entrypoints/server.ts` (`:35`), `packages/cli/src/cli.ts` (`:476, 597`)
- Modify: `packages/core/src/entrypoints/apps-gateway-supervisor.ts` (beside the `--allow-http` line, `:136`, and the help text)
- Modify: the guide ("What crosses the network", and the provider import's line at `:399`, which says plain `http` is accepted only for `localhost`), `docker/README.md` (the environment table, which today names no supervisor variable)
- Test: the tests of the start lines that PR 278 added, and `packages/core/test/unit/agents/claude-apps-gateway-follower.test.mjs` or the entry's own test for the supervisor's line

- [x] **Step 1: failing tests.** With the variable unset, no line. With `gateway,llmr,gw.example.com`, the server prints one warning that names `gateway` and `llmr` as accepted in plain `http`, says what crosses, and names `gw.example.com` as not accepted and why. The supervisor prints its own, once, at start. `llmr start` prints it as it prints the supervisor API's line.
- [x] **Step 2: run them and see them fail.**
- [x] **Step 3: write it.** The guide states the terms of P-3 in the operator's words: what the variable is, where it is set, what it lets cross, what it never opens, the three costs under P-3, and that a gateway whose upstream is this LLM Router must not be imported as its provider.
- [x] **Step 4: checks,** as Task 2.1 Step 4.
- [x] **Step 5: commit.** `feat(apps-gateway): LLM Router and the supervisor say at every start which hosts they reach in plain http`

### Review and landing of PR 2

- [x] Live box, on the Mac under `env -i` with a scratch home, the real home hashed before and after: `llmr serve --no-gateway` with and without the variable. With it, `addAppsGateway` takes `http://gateway:8080` and `createAppsGatewayRemoteConfig` takes the upstream `http://llmr:8080`. Without it, each is refused with today's words, and a record made with it does not list and the log says why. No gateway runs.
- [x] Perf box: none. The change is one split of a short string per call, and nothing on `main` measures these calls.
- [x] A reviewer on another model reads the branch in a `git archive` copy and attacks the parse and both rules: every way to make a host that is not listed read as one that is, and every caller of `normalizeClaudeAppsGatewayUrl` for one that should have stayed strict. Confirmed findings are fixed on the branch, each with a test that failed first.
- [x] This PR weakens a rule on purpose, so it waits for the owner's review before the merge.
- [x] The PR opens on the owner's word.

### PR 2 as built

Merged as PR 280 (`10a18247`) on 2026-12-06 UTC, not released. It was started, opened and landed on the owner's word. What it left open is F-GATEWAY-121 in the register.

- **Step 0** ran on `claude` 2.1.337 in containers, with the public address `http://127.0.0.1:18080`. From another container at `http://gateway:18080`, `/readyz`, `/.well-known/oauth-authorization-server`, and `GET /v1/organizations/spend_limits` with a signed-in admin's token and with the static key each answered 200, and the discovery document still named the public address. One `/v1/messages` through a gateway whose upstream was `http://upstream:8080` reached that upstream and came back 200. The gateway checks no `Host`. Step 0b found no copy of rules A or D in `packages/ui` or `packages/cli`: the page's one loopback set is the supervisor command's `--allow-http`, rule 5.
- **The live box** ran `llmr serve --no-gateway` under `env -i` with scratch homes, and each of its lines held: the record and the upstream taken with the variable, both refused without it, the record skipped after a restart without it with the log naming the host and the variable and listing again with it, and an `http` issuer and public address still refused. The real home's hashes were equal but for `~/.claude.json`, which held no path of the run.
- **The reviews.** An attack review on another model tried 58 URL forms and found no unlisted host that reads as listed. It found that rule D renders the text as written, so `http://llmr\@evil.example:3456` passed the check as host `llmr` and reached the gateway's config byte for byte. A listed upstream now renders only when its text is its own parsed origin or `href`, and one spelled otherwise is refused in words that say how to write it. Four review agents then found that the supervisor API's 503 hid the reason a version could not be read: a version that cannot be read now throws `AppsGatewayVersionUnreadableError`, whose message the 503 carries. The loader's warning prints once per process, where the plan's "once per record" read as once per load and the live box saw it four times in one short run.
- **What differs from the text above:** the refusal of rule D for a host the variable could list keeps today's sentence and adds a clause that names the variable and the host, so it is not word for word today's. An all-digit label is ignored, since a URL reads it as an address. The start-line writer is `writeAppsGatewayStartLines`, which writes the supervisor API's lines and this variable's. With the record skipped, a supervisor's poll answers 401, as for an unknown token, and not 503; the guide says so.
- **Checks:** typecheck, lint, architecture 261, core 3658, ui 674, electron 48 and cli 30 passed, and the Tests workflow, Docker smoke, End to end, the docs build and CodeQL were green on the head `e3bcb5e3`.

## PR 3: the Compose shape, the guide and the proof

Branch `feat/apps-gateway-compose`, from `main` after PR 1 and PR 2. It needs P-2, P-4 and P-5.

- [x] Depends on: PR 1 for the image, PR 2 for the two addresses.

### Task 3.1: `init`

**Files:**
- Create: `docker/claude-apps-gateway/deploy/init.mjs`
- Test: `tests/architecture/claude-apps-gateway-deploy.test.mjs`, against a fake RPC server on `127.0.0.1:0`, importing `init.mjs` as the harness's test imports its script

`init.mjs` calls LLM Router's RPC through nginx, `POST http://llmr:8080/api/llmr/rpc` with the `x-llmr-web-auth` header, since nginx sets the `Host` the server accepts (`docker/entrypoint.sh:178-187`). It reads its inputs from its environment and writes one file. It has no top-level `await`, and it runs its `main` only when `path.basename(process.argv[1])` is `init.mjs`, as `scripts/claude-apps-gateway-dev.mjs:224` does, because `build/test.mjs` bundles the tests as CommonJS (`:101-113`) and the test imports it. Its `chown` is a function the test replaces, so the test runs as an ordinary user on the Mac and in CI. To learn whether a token still works it sends the supervisor API a report with no protocol, `POST http://llmr:3460/apps-gateway/supervisor/v1/poll` with `{}`: 401 means the token is unknown or revoked, and 409 means it is known. Neither writes anything (`sup/supervisors.ts:255-256`). It never sends a real report, which would put its own instance on the supervisor's row and could take the gateway's turn.

- [x] **Step 1: failing tests.**
  - no token file and no record of the gateway's address: `init` calls `addAppsGateway`, `saveApiKeys` with the operator's upstream key marked `trustedForwarder` and the list it read as the base, `createAppsGatewayRemoteConfig` and `addAppsGatewaySupervisor`, in that order, writes the token with mode 0400, and calls the injected `chown` with the uid the Dockerfile gives the supervisor;
  - the config it sends: the listen host `0.0.0.0` and port 8080, the public address and the issuer from its environment, the four names `GATEWAY_SECRET_CLIENT_SECRET`, `GATEWAY_SECRET_JWT`, `GATEWAY_SECRET_PG` and `GATEWAY_SECRET_UPSTREAM`, and the upstream `{ kind: "llmr-at", baseUrl: "http://llmr:8080" }`;
  - **the upstream key is settled on every run, before anything about the token.** `init` reads `getConfig` and looks for a trusted-forwarder key with the value in its environment. When none has it, it saves one under a fixed name of its own, replacing that name's old value. So a run that died between `addAppsGateway` and `saveApiKeys` is finished by the next, and a key changed in `.env` reaches LLM Router at the next `up`;
  - a token file there, and the check answers 409: the key is settled, then "Nothing to do." and exit 0, with no write to the token and no call that makes anything;
  - **a token file there, and the check answers 401: exit 1, and nothing is made or written,** whatever the store holds. The message names the two volumes to remove, the token's and the gateway's state, and says to run `up` again. This is trap 15, and also a gateway removed on the page. A token minted here would be for a gateway of a new id, and the supervisor, whose state folder holds the old one, would exit 2 with "This state folder holds the gateway ..." (`sup/follower.ts:98-103`) until `on-failure` gives up;
  - no token file, and the record has a supervisor: exit 1 with "The token of supervisor NAME was shown once and is gone. Add a supervisor on the Apps gateway page and put its token in the token volume, or remove the token volume, the gateway's state volume and the gateway on the page.", and nothing is written. A second supervisor needs a signed-in admin (P-8 of phase 6), so `init` cannot make one;
  - the check gets no answer: exit 1 with the address it asked, and nothing is written;
  - no token file, and a record with no config, or a record with a config and no supervisor ever: it goes on from that step, so a run that died halfway finishes;
  - a create that answers problems prints each on its own line and exits 1;
  - a required variable that is missing exits 1 with its name, before any call;
  - the web token and the supervisor's token are in no line it prints.
- [x] **Step 2: run them and see them fail.**
- [x] **Step 3: write it.** `init` runs as root on LLM Router's image and gives the file to the supervisor's uid, as the research measured for a `pre_start` step. For a service of its own that is inferred, so the proof's first box is the place it is seen. A token is minted only when the token file and the store's record are both absent.
- [x] **Step 4: checks.** `npm run typecheck`, `npm run lint`, `npm run test:architecture`.
- [x] **Step 5: commit.** `feat(apps-gateway): a one-shot service that hands the first supervisor its token`

### Task 3.2: the Compose file

**Files:**
- Create: `docker/claude-apps-gateway/deploy/compose.yaml`, `docker/claude-apps-gateway/deploy/.env.example`
- Modify: `.dockerignore` (`docker/claude-apps-gateway/deploy/.env`), `docker/claude-apps-gateway/.gitignore` if `.env` there does not already cover the folder, `renovate.json` (the description of the rule "compose harness images", which will match this file's Postgres image too and names only the harness)
- Test: `tests/architecture/claude-apps-gateway-deploy.test.mjs`, `tests/architecture/dockerignore.test.mjs`

- [x] **Step 1: failing tests,** on the files' text:
  - every published port begins `127.0.0.1:`, and neither 3460 nor Postgres's port is published;
  - `llmr` has `dns_search: .`, `init` has `user: "0"`, an `entrypoint:` of `node /init.mjs` and `init.mjs` mounted read-only, and the gateway mounts the token volume read-only;
  - the `gateway` service has a `build:`, and its image name names no registry. No service's `image:` names `claude`;
  - the `llmr` service's image and the gateway build's `LLMR_IMAGE` argument are the one variable, and `init`'s image is it too;
  - `gateway` has a health check on `/readyz` and `restart: "on-failure:5"`, and `llmr` and `postgres` have `restart: unless-stopped`;
  - the uid `init` gives the token to is the uid of the Dockerfile's `supervisor` user;
  - `gateway` has `stop_grace_period: 8m`, waits for `init` with `service_completed_successfully` and for Postgres with `service_healthy`, and `init` waits for `llmr` with `service_healthy` and has `restart: "no"`;
  - the web token reaches `llmr` and `init` and no other service, and the `GATEWAY_SECRET_` variables reach `gateway` alone;
  - `LLMR_IMAGE`, `CLAUDE_VERSION`, the web token, Postgres's password, the issuer, the client id, the client secret, the signing secret, the upstream key, the public address and the admin group are each required with `${NAME:?}`;
  - `.env.example` names every variable the Compose file reads and holds no value that could be a secret;
  - `.dockerignore` names the folder's `.env`, and the harness's `compose.yaml` still publishes its two ports and nothing else.
- [x] **Step 2: run them and see them fail.**
- [x] **Step 3: write it.** The admin group is required because a config that names none lets every holder of the web token publish, and `.env.example` says so.
- [x] **Step 4: checks,** as Task 3.1 Step 4.
- [x] **Step 5: commit.** `feat(apps-gateway): a Compose file for LLM Router, Postgres and a gateway that takes its versions from it`

### Task 3.3: the guide

**Files:**
- Modify: the guide's "In containers" section, `docker/claude-apps-gateway/README.md` (a section for the supported shape beside the harness's), `docker/README.md` (one pointer)

- [x] **Step 1: write it.** What the folder is. `cp .env.example .env`, the command that generates each secret, and what to register at the identity provider. That `docker compose up` builds the gateway image on this machine and why (O-2). What `init` does, what it holds, and that the gateway's first supervisor is added with no sign-in. The addresses: which two are service names and why they need the variable, and that the issuer and the public address must be real. What crosses the Compose network in plain `http`. That losing LLM Router's data volume alone, or removing the gateway on the page, leaves a token no store issued and a state folder for a gateway that no longer exists: `init` then stops and names the token volume and the gateway's state volume, and with both removed the next `up` makes everything anew. That before a release holds the supervisor, LLM Router's image is `docker build -t llm-router:local .` from a checkout, with buildx's `docker` driver. Which host port is which. How to back up: LLM Router's data volume, the token volume, the gateway's state volume and Postgres together, because a restore of mixed ages leaves a token the store never issued. How to move the binary's pin: change `CLAUDE_VERSION`, then `docker compose up -d --build gateway`, and the gateway migrates its own schema at boot. That each gateway container carries one unused anonymous volume, from the base image's `VOLUME /data`, which `down -v` removes. That a new signing key from Anthropic shows as a refused fingerprint, and what to do then. That a second replica is a second service with a supervisor added on the page. That the token of a later supervisor is put into the volume by hand. The guide's own Compose block is replaced by the file's services, cut to what explains them.
- [x] **Step 2: checks.** `npm run lint`, `npm run test:architecture`, and the docs build.
- [x] **Step 3: commit.** `docs(apps-gateway): the Compose deployment`

### Task 3.4: the proof

**Files:**
- Create: `docs/superpowers/research/2026-12-05-apps-gateway-phase-7/proof.md`
- The proof's scripts and its overlay stay in the git-ignored `private/research/2026-12-05-apps-gateway-phase-7/proof/`

The proof is the spec's own. It runs on the Mac with OrbStack. Every command on the Mac, `docker` included, runs under `env -i` with a scratch home and the socket named by `DOCKER_HOST`. The scratch home has `.docker/cli-plugins` with links to the real buildx and Compose plugins, as in PR 1's live box. The real home's files are hashed before the first build and after the last teardown: `~/.claude.json`, `~/.claude/settings*.json`, and every file under `~/.codex`, `~/.llm-router` and `~/Library/Application Support/llm-router`. LLM Router runs only in its container. The browser is the one thing outside `env -i`, and it opens only the stack's loopback addresses.

"Clean" here means: no container, volume, network or built image of the project, and the builder's cache of the gateway image removed. Whether the base images, Postgres's and Dex's were already pulled is written beside each time. A machine that has never run Docker is the owner's VM pass.

The supported file is run as shipped. An overlay of the proof's own adds what no operator's file would hold: Dex with its mock connector, published on `127.0.0.1`, as the issuer, and one small forwarder in the gateway's network namespace that carries the gateway's `127.0.0.1:<dex port>` to Dex, because the issuer keeps rule B. The public address is `http://127.0.0.1:<gateway port>`. That plumbing is the proof's and not the product's.

- [x] **Step 1: the boxes.** Each is a pass or a fail:
  - from clean, one `docker compose up -d --wait` exits 0, and the gateway's `/readyz` answers 200 at its published port. The token file in the volume is owned by uid 10002 with mode 0400;
  - the gateway's health check leaves no refused request in the gateway's log;
  - `docker compose ps` and the host's listeners show every published port on `127.0.0.1`, and 3460 on none;
  - **in a browser:** the page opens with the web token, the Apps gateway page shows the gateway ready and its supervisor's row on version 1, and LLM Router's log holds both start warnings;
  - **in a browser:** an admin signs in to the gateway through Dex, edits the draft and publishes. The version reads Publishing and then Active, the supervisor's row is on the new hash, `/readyz` answers 200, and the record names the person and not a basis;
  - a publish with no admin signed in is refused with the page's words;
  - a second `docker compose up -d`: `init` prints "Nothing to do.", the gateway's process has not changed, and the supervisor's row shows no other instance refused;
  - `docker compose down` and `up -d`: the gateway boots the version it stored, on the same token, and its row is fresh within a minute;
  - LLM Router's data volume removed alone, then `up -d`: `init` exits 1 and names the two volumes, and the gateway is not started. With those two removed, `up -d` reaches ready again;
  - a developer signs in by device flow, driven with `curl` as the prototype did, and one request is sent through the gateway with `curl` and that token: LLM Router's Logs page shows it with that e-mail as the Gateway user. The answer may be LLM Router's own error for no provider, and the box passes on the log's row. No Claude Code client runs on the Mac for this: it keeps its credentials in the login Keychain, which a scratch home may not keep apart and the hash list does not cover;
  - with the gateway's container stopped and removed, a lookup of `gateway` from inside `llmr` gets no answer and no query for it leaves the Compose network, with `dns_search: .` and, for the record, without it;
  - LLM Router restarted without the hosts variable: the page and the log say why the gateway does not list, the supervisor's polls are refused with a reason that names the variable, and the gateway still answers `/readyz`. With the variable back, everything reads again;
  - `docker compose down -v` leaves no container, volume or network of the project, and nothing listens on its ports;
  - the real home's hashes are equal, or differ only in `~/.claude.json` with no path of the run in it.
- [x] **Step 2: the perf box.** Three lines, each with what limits it:
  - one `docker compose up -d` from `down -v`, with the images built, to `/readyz` 200, five runs: a median under 10 s and none over 20 s. The baseline is the prototype's 6.60, 4.38 and 4.43 s. What limits it is LLM Router's start and its health check's 2 s interval;
  - from the publish click to Active, the first publish after a fresh `up`: under 35 s. The baseline is the prototype's 29.3 to 29.7 s. What limits it is the 30 s poll, since brisk polls start only after a turn's work (trap 12);
  - the same for a publish within 2 minutes of the one before: under 10 s. The baseline is the prototype's 4.6 s. What limits it is the 5 s poll and the work's 1.1 to 1.5 s.
- [x] **Step 3: commit.** `docs(apps-gateway): the proof of the Compose deployment`

### Review and landing of PR 3

- [x] A reviewer on another model reads the whole branch in a `git archive` copy, side by side with the proof, and attacks `init`: killed between each two of its calls, run twice at once, and run against a store another `init` half filled.
- [x] This PR changes what the operator sees and does, so it waits for the owner's review before the merge.
- [x] The PR opens on the owner's word.
- [x] After the merge, as docs commits to `main`: "as built" under each PR here, the leftovers as a row of the register after F-GATEWAY-119, the spec's row 7 and the lines the picks change marked "2026-12-05, phase 7", and this plan moved to `completed/` with its references repointed.

### PR 3 as built

Merged as PR 281 (`16aa352d`) on 2026-12-06 UTC, not released. It was started, opened and landed on the owner's word. The proof is [`proof.md`](../../research/2026-12-05-apps-gateway-phase-7/proof.md): every box ran on OrbStack against the branch, and two were partial. On OrbStack `dns_search: .` changes nothing, and a supervisor whose record is skipped gets 401 without the variable's name. The perf box held after a fix: a median start of 8.3 s, a first publish of 30.2 s and a later one of 5.2 s. What the PR left open is F-GATEWAY-122 in the register.

What differs from the text above:

- **The order and the messages of `init`.** The key is settled before the record is added. A 401 with no record listed names `LLMR_APPS_GATEWAY_HTTP_HOSTS` first, then a gateway removed on the page or a replaced data volume, then the two volumes. A 401 with the record listed means the supervisor was revoked, and points to the page. A gateway whose supervisors are all revoked gets a message of its own. The "shown once" message puts removing the gateway first, since adding a supervisor needs an admin who can sign in.
- **What the proof found.** `getAppsGatewayVersions` refuses a gateway with no config ("This gateway has no config in LLM Router yet."), where the fake had answered an empty list. `init` reads that refusal as no versions, as the page's `appsGatewayHasNoConfig` does, and the fake now refuses the same way. The gateway's health check got `start_interval: 1s`, which brought the median start from 11.2 s to 8.3 s.
- **What the reviews added.** Four review agents and an attack review on another model. The gateway is rebuilt at every `up` (`pull_policy: build`). `init` recovers a token a killed run left in the partial file, tries the volume's write and chown before it mints, never prints fetch's message (which quotes a bad header and its token), refuses a web token or token file a header cannot carry, and keeps the server's reason for a refusal. `pg_isready` checks over TCP. The guide says that a reboot needs `up -d` for the gateway, because `on-failure` does not restart with the daemon, and that the OIDC fields and the admin group are read only when the config is created. Seven mutations of `init` that survived the first tests now each fail one, and the tests check exported defaults instead of the source text.
- **Checks:** typecheck, lint, architecture 298, and the docs build, with no package source changed. The Tests workflow, Docker smoke, End to end, the docs build and CodeQL were green on the head `181a3073`. One more live run from clean followed the review fixes.

## The order, and what each PR may touch

```
PR 1 (the image, the guide's Dockerfile) ──┐
                                           ├──> PR 3 (Compose, init, the guide, the proof)
PR 2 (named hosts in plain http) ──────────┘
```

PR 1 and PR 2 are independent and touch disjoint files: `docker/`, `tests/architecture/` and the guide's Dockerfile block against `packages/core`, `packages/cli`, the guide's network section and `docker/README.md`. The owner's flow is one PR at a time, and PR 1 goes first because it takes a Dockerfile that does not meet O-2 out of the guide. Each is closed out, with its register row and its "as built", before the next starts.

## Not in this plan

- A release, and the released tag and digest in `.env.example` and the guide. A docs commit after the owner's release.
- Renovate rules for the LLM Router tag and for `CLAUDE_VERSION`. No tracked file pins either until that docs commit: both are the operator's lines of `.env`. The rules the research wrote out are in `picks-research.md` for that commit: `renovate.json` turns tag updates off for every Dockerfile dependency, and GHCR gives no release date, so the 7-day wait would hold the tag for good.
- The image's digest in the release notes. The release is published before Docker Release starts (`release.yml:371`, `docker-release.yml:4-6`), and a published release here is not edited. `docker buildx imagetools inspect` gives the digest for the docs commit.
- A check that refuses the import, as a provider, of a gateway whose upstream is this LLM Router at a listed name. `forwardsToThisRouter` knows only owned gateways and local host names, and phase 6 left the same gap for every `llmr-at` upstream. The guide warns.
- Compose's `pre_start` hook in place of `init` (P-2, option e), until its `volumes:` works on the Compose versions operators run.
- Postgres's password from a generated file. The gateway needs it inside `GATEWAY_SECRET_PG`, and that variable has no file form (F-GATEWAY-118).
- File forms for the web token and the `GATEWAY_SECRET_` variables (F-GATEWAY-118, the owner's word).
- An identity provider, TLS, a reverse proxy or a public address in the Compose file. The operator brings each.
- A way out for the issuer or the public address (rules B and C).
- The supervisor API's port published by the image's own `docker-compose.yml`. Phase 6 left it to this phase. The spec's row does not need it, since the gateway is on the same Compose network, and a gateway on another machine already has the guide's section.
- A second replica in the shipped file, and a way for `init` to add a second supervisor. That add needs a signed-in admin (P-8 of phase 6).
- A CI job that builds the gateway image, and any push of it (O-2).
- The apt repository as the install path, and a musl base.
- A flag of `llmr serve` for the hosts variable, and the variable in the desktop app's settings.
- A supervisor that waits for its token, and an LLM Router that creates a gateway from a declared file (P-2, options d and c).
- The gateway's id in a supervisor's report (F-GATEWAY-118, his to decide), and the open rows F-GATEWAY-108 to 119.
- A change to the root `docker-compose.yml`, the root `Dockerfile`, the harness or its script.
- Kubernetes, or any orchestrator other than Compose.

## What stays unproven after this plan

- A machine that has never run Docker: the pulls, the first build and their time. The owner's VM pass.
- `linux/amd64` past the fetch stage, Linux Docker other than OrbStack, and who owns a token file in a volume there (F-GATEWAY-119).
- A real identity provider on `https`, and a gateway behind a public `https` address. The proof runs Dex on loopback through a forwarder.
- A published LLM Router image as the base. The proof builds its own.
- A request that a real provider answers through the gateway and LLM Router.
- Whether the gateway refuses an upstream at a private address in some later release. Its pages say its guard allows them, phase 6 measured that 2.1.336 accepts a service name, and PR 2's Step 0 runs one request.
- Two replicas, a stream in flight during a publish, and LLM Router restarted under a publish, in this shape. Phase 6 proved them with LLM Router on the Mac.
- The apt repository's install, and how long Anthropic keeps an old release at its path. The bucket served 2.1.89 on 2026-12-05, and no page promises it.
- A new signing key from Anthropic. The pinned fingerprint refuses it, and nothing tells the operator but the build's message.
- The hosts variable on a network that is not private. The guide says what it exposes. Nothing stops it.
