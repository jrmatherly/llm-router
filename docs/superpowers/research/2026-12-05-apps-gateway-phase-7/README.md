# Phase 7 prototype: LLM Router, Postgres and a gateway in one Compose file

Run on 2026-12-05 UTC on macOS with OrbStack (Docker 29.8.2), `linux/arm64` containers, `claude` 2.1.337, LLM Router at `main` `fb6e01d5`. It is throwaway. The scripts, the Dockerfile and the Compose files are in the session's scratch folder (`phase7/compose/`), which is not kept; the shapes that matter are written out below. No product code was written. LLM Router ran only inside its container, and nothing touched the real home (see "The real home"). The facts by file and line are in [`code-facts.md`](code-facts.md).

## The decision it exists for

Phase 7 is gap G-11: a supported Compose shape in which LLM Router, Postgres and a gateway container run together, the gateway's first process is the supervisor pulling from the LLM Router service, and the gateway image is built by the operator from LLM Router's image plus their own `claude`, pinned and checked against Anthropic's signed manifest (O-2). Done is "`docker compose up` on a clean machine reaches a ready gateway, and a version published from LLM Router's web UI lands on it". Three things had not been run: a verified pinned binary in a Dockerfile, LLM Router itself in a container with the supervisor API on, and the first supervisor token on a machine where nothing exists yet.

## What ran

- **LLM Router's image,** built from a `git archive` of `fb6e01d5` with the root `Dockerfile`, unchanged.
- **The gateway image,** a two-stage Dockerfile. The first stage, on the same pinned `node:24-bookworm-slim` as LLM Router's, installs `curl` and `gnupg` and does what Anthropic's setup page prescribes, without the installer: fetch the key, check its fingerprint `31DDDE24DDFAB679F42D7BD2BAA929FF1A7ECACE`, fetch `manifest.json` and `manifest.json.sig` for the pinned version, require gpg's `VALIDSIG` for that fingerprint, require the manifest's `version` to be the pin, take the checksum of `linux-x64` or `linux-arm64` from `TARGETARCH`, fetch `<platform>/claude`, `sha256sum -c`, and run `--version`. The second stage is `FROM` LLM Router's image, adds a user `supervisor` (uid 10002, home `/home/supervisor`), copies the binary to `/usr/local/bin/claude`, `HEALTHCHECK NONE`, and the supervisor entry as `ENTRYPOINT`, as the guide's does.
- **Compose,** project `p7`, every published port on `127.0.0.1`:
  - `llmr`: LLM Router's image, `LLMR_SUPERVISOR_API_PORT=3460`, `LLMR_SUPERVISOR_API_HOST=0.0.0.0`, `LLMR_WEB_AUTH_TOKEN` from an `env_file`, port 8080 (nginx) published as `127.0.0.1:13458`, a named data volume. Port 3460 is not published.
  - `pg`: `postgres:18-alpine`, internal only.
  - `dex`: `ghcr.io/dexidp/dex:v2.46.1` with its mock connector, issuer `http://127.0.0.1:15556`, published there.
  - `gateway`: the gateway image, `LLMR_SUPERVISOR_URL=http://llmr:3460`, `LLMR_SUPERVISOR_ALLOW_HTTP=1`, `LLMR_SUPERVISOR_STATE_DIR=/state`, the token file, an `env_file` of four `GATEWAY_SECRET_` variables, a named `/state` volume, `stop_grace_period: 8m`, listening on `0.0.0.0:18080` and published as `127.0.0.1:18080`.
  - **Plumbing that is the prototype's, not the product's.** Every address in a gateway's document and record must be `https`, or `http` on loopback (code-facts, trap 7). So the record and `publicUrl` are `http://127.0.0.1:18080` and the issuer is `http://127.0.0.1:15556`, and two five-line Node forwarders share network namespaces: one in `llmr`'s, carrying its `127.0.0.1:18080` to the gateway and `127.0.0.1:15556` to Dex, and one in the gateway's, carrying `127.0.0.1:15556` to Dex. Phase 6's proof used the same trick.
- **Two ways to start.** The two-step way: `up` LLM Router, Postgres and Dex, run the operator's steps by RPC from the Mac (add the gateway, create its config, add a supervisor, write the token file), then `up` the gateway. The one-step way: an overlay adds an `init` service on LLM Router's image that `depends_on` LLM Router's health, runs the same three RPC calls against `http://llmr:8080`, writes the token into a named volume and exits 0. The gateway `depends_on` its successful exit and reads the token from that volume. A second `up` finds the token file and does nothing.
- **The publish** was driven by script through the same RPC the page uses, through nginx: the page's admin sign-in (device flow, approved by `curl` through Dex), then a draft and a publish, followed until the version read active and the supervisor's row ran its hash.

## What was measured

| Question | Result |
|---|---|
| Does the verified build work? | Yes. The fetch stage passed on 2.1.337 for `linux/arm64`, the binary in the image prints `2.1.337 (Claude Code)` as uid 10002, and the supervisor entry is present. |
| Does it refuse what it should? | A wrong fingerprint failed before any download. 2.1.88, a release with no signature, failed on the `.sig`'s 404. On the Mac, `gpg --verify` of 2.1.337's manifest gave `VALIDSIG 31DDDE24…`, and of a copy with one checksum digit changed `BADSIG`. Each build failure says only `exit code: 1`. |
| Image sizes | LLM Router's image 563 MB, the gateway image 1.17 GB. The binary is 411,100,672 bytes. |
| Builds with `--no-cache` (base images and Postgres and Dex already pulled) | LLM Router's image 23 s (its `npm ci` 11.5 s), the gateway image 29 s (the fetch stage 9.7 s). Pulls on a clean machine were not measured. |
| LLM Router's supervisor API in a container | On at `0.0.0.0:3460` from the two variables alone. The start line and the warning off loopback were printed live (`docker compose logs llmr`). |
| The operator's three RPC calls | Add the gateway 27 to 180 ms, create its config 27 to 89 ms (basis `gateway-down`), add the supervisor 4 to 9 ms, over three runs (basis `first-supervisor`). No sign-in was needed. |
| Two-step cold start, from `down -v` to `/readyz` 200 | 5.80 s and 3.69 s in two runs. LLM Router's RPC answered at 1.10 and 1.32 s. A first run before them took 15.3 s to the RPC, the first start of the stack on this machine, not repeated. |
| One-step cold start, one `docker compose up -d` from `down -v` to `/readyz` 200 | 6.60, 4.38 and 4.43 s in three runs. `up -d` returns once `init` has exited, 0.3 to 1.0 s before ready. |
| A version published from the RPC lands | Yes, on each of the four stacks it was tried on. The publish answered `waiting` in 7 to 26 ms. The supervisor claimed the canary's turn and the version read active with its row on the new hash: claim at 29.3, 29.5 and 29.7 s after the first publish of three fresh stacks and 14.3 s on a fourth; 4.6 s for a publish right after a verdict. `/readyz` answered 200 after each. |
| A publish with no admin signed in | Refused, "Sign in to this gateway as an admin to publish.", since the config names the admin group `authors`. |
| A publish when LLM Router cannot reach the gateway's address (its forwarder stopped) | Refused, "LLM Router could not check whether you are an admin of this gateway: fetch failed: connect ECONNREFUSED 127.0.0.1:18080." |
| The record, or an `llmr-at` upstream, at a service name | `addAppsGateway` with `http://gateway:18080` refused: "Claude apps gateway URL must use https:, or http: for a loopback host." A remote config with the upstream `http://llmr:8080` refused: "the gateway's upstream.baseUrl must be an https address, or http on a loopback address". |
| `docker compose up` with the gateway's token file missing | Refused to create the gateway container: "bind source path does not exist". |
| The guide's user shape with the home at `/state` | The supervisor exited 2 at once: "--state-dir is the home folder". With the home at `/home/supervisor` it ran. |
| A second `up` of the one-step stack | `init` printed "token file exists, nothing to do" and exited 0; the gateway kept serving the published version. |
| `docker compose down -v` | 2.5 s. No container, volume or network of the project was left, and nothing listened on 13458, 18080 or 15556. |

**What limits the publish time** is the supervisor's poll. Its brisk 5 s polls start only after a turn's work (`sup/follower.ts:317-320, 447-471`), and a fresh boot writes its first version with no turn's work, so the first publish after a fresh boot waits for the 30 s poll. The turn's work itself, claim to verdict, took 1.1 to 1.5 s.

## The manual steps a clean machine needs today

Each is a step the plan should remove or turn into one documented command.

1. Build LLM Router's image from source. The published image (`v9.4.0`, `latest`) predates the supervisor entry (PR 276 is not in it).
2. Write the gateway Dockerfile with the pin, the fingerprint and the checks. The guide's pipes the installer into `bash`, which checks no signature.
3. Generate the gateway's secrets (client secret, signing secret, Postgres URL, upstream key) into an `env_file`, and register the client and its redirect URI at the identity provider.
4. Choose and set the web token, or read the generated one from `docker compose logs llmr`. It has no file form.
5. Start LLM Router, then, on the page or by RPC: add the gateway by its public address, create its config, add a supervisor, and copy its token into a file.
6. Start the gateway, which cannot start before step 5.
7. Sign in to the gateway as an admin on the page, to publish.
8. For a local-only stack, the forwarders above, because every address LLM Router writes or reads must be `https` or loopback. With a real identity provider on `https` and a gateway behind an `https` address that LLM Router's container can reach, they are not needed, but that was not run.

The one-step overlay removes 5 and 6 from the operator's hands. It needs a web token the init service can read, and it leaves the token in a volume that both containers mount.

## What the plan will need the owner to pick

Each comes with the author's recommendation, which is a recommendation and not a decision.

1. **How the binary is fetched and checked.** (a) The prototype's Dockerfile: the docs' four steps, no installer. (b) The signed apt repository, `claude-code=<version>-1`, which apt checks; Debian bases only, and how long old versions stay in it is unknown. (c) The installer, as the guide has it today, which checks no signature and runs the latest binary first, so it does not meet O-2. Recommended: (a), measured here and the deploy guide's own steps, with a message for each refusal.
2. **How the first supervisor token reaches the gateway.** (a) Two steps, documented: start LLM Router, do the page's steps, then start the gateway. (b) An `init` service that makes the gateway, its config and its supervisor through the existing RPC and hands the token over in a volume, as prototyped. (c) A product change: LLM Router creates them at start from a declared file and a shared enrolment secret. (d) The supervisor waits for its token file instead of exiting 2. Recommended: (b). It reached ready from one `up` in 4.4 to 6.6 s, uses no new wire, and is idempotent; its costs are a web token in an `env_file` and a token in a shared volume.
3. **Plain `http` inside the Compose network.** The record, the issuer, `publicUrl` and an `llmr-at` upstream must be `https` or loopback, and the spec's shape has LLM Router as the upstream at its service name. (a) Keep the rules; the shape needs `https` for LLM Router's own reads and an Anthropic upstream, and the local demo carries forwarders. (b) A TLS proxy with an internal CA in the Compose file. (c) A way out like P-2's for named hosts of a private network, for the upstream and LLM Router's reads only; the issuer and `publicUrl` stay real addresses. Recommended: (c), on P-2's own argument, since what crosses is a forwarder key and admin calls on a network the file already trusts with Postgres's password.
4. **Where the shape lives.** Beside the harness in `docker/claude-apps-gateway/`, as files of its own, since a test pins the harness's `compose.yaml`; or a new folder. Recommended: beside it, as the spec says, with the harness kept for the native-binary loop.
5. **Which LLM Router image the gateway builds from.** A published tag, which needs a release after PR 276, or a local build. Recommended: a published tag pinned by digest, after the release.

## What was not run

- A browser. The page itself was not opened; the publish went through the page's RPC by script.
- A clean machine. Base images, Postgres and Dex were already pulled, and npm's registry was warm. The time to pull them was not measured.
- `linux/amd64`. The Dockerfile maps it to `linux-x64`, but only `arm64` was built.
- The signed apt repository as the install path (`apt-get install claude-code=2.1.337-1`). Its index was read; nothing was installed.
- A request through the gateway, an `llmr-at` upstream that LLM Router answers, and a key marked as a trusted forwarder.
- Two gateway replicas in this shape, a stream in flight during a publish, and LLM Router restarted under a running gateway. Phase 6's proof ran those with LLM Router on the Mac.
- A token file owned by another uid on Linux Docker.
- The installer and `claude install <version>`. The script was read, not run.

## The real home

Size, modification time and sha256 of `~/.claude.json`, `~/.claude/settings*.json` and every file under `~/.codex`, `~/.llm-router` and `~/Library/Application Support/llm-router`, 5,641 files, were taken before the first build and after the last teardown. The lists hash to `a9ab9ca2…98ba3` before and `51c6189e…1c826` after. The one difference is `~/.claude.json`, written at 23:41:51 UTC with its size unchanged and no path of the run in it. Inferred, as in phases 4a to 6: this machine's Claude Code sessions wrote it. LLM Router never ran outside its container.
