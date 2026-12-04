# Phase 5 prototype: a publish on the real gateway

Research for [the phase 5 plan](../../plans/completed/2026-12-04-apps-gateway-phase-5.md). The spec says phase 5 starts with a throwaway prototype of its riskiest step. That step is the publish: a trial boot of a candidate beside the live gateway, a canary on the live port, and the restore when it fails.

Ran on 2026-12-04 UTC (02:01 to 02:57) on macOS against `claude` 2.1.336, with Postgres and Dex from `docker/claude-apps-gateway/compose.yaml`, a mock upstream, and every `claude` under `env -i` with a scratch `HOME` and `CLAUDE_CONFIG_DIR`. The config was the YAML LLM Router renders for an owned gateway, every secret a `${VAR}`. The live gateway is G1 on port P1, the trial is G2 on port P2. Timings are the median of 5 runs with the range. Scripts, 155 gateway logs and every candidate file are kept outside the repo. No production code was written.

Two other notes sit beside this one: [`code-facts.md`](code-facts.md) (the code as it is at `b54a1c75`, by file and line) and [`gateway-docs-facts.md`](gateway-docs-facts.md) (what Anthropic's pages say about each config key and about operating the gateway).

## What was measured

### The trial boot

| Question | Result |
|---|---|
| Does G2 become ready beside G1? | Yes. 141 ms (135 to 216) with its own state folder. 151 ms (141 to 155) sharing G1's. |
| Does G1 keep serving? | Yes. A loop of `/v1/models` with a token and `/readyz` every 25 ms saw no failure, and G1 was ready after every stop of G2. |
| Does G2 write to the database? | No. The insert, update and delete counters of the 8 tables were equal before and after 15 trials. Each trial waits on the migration lock and applies nothing. |
| What does G2 write on disk? | A fresh `CLAUDE_CONFIG_DIR` gets `.claude.json` and `backups/`. Sharing G1's folder changed no file in 5 trials. |
| Do sessions cross between G1 and G2? | Only when `listen.public_url` is the same. A token's issuer is the gateway's `public_url`. G1's token on a G2 with its own `public_url` was refused 5 of 5 times, and accepted 5 of 5 with G1's. Anthropic's pages do not say this. |
| How long does G2 take to stop? | 5 ms (4 to 55), exit 0. |
| Where does G2's output go? | All of it to stderr. Its lines have the shape of G1's. |

So the trial file is the candidate with `listen.port` changed and nothing else.

### What `--check config` catches, and what the trial catches

`claude gateway --config f --check config` prints "no errors found. This does not check the database, identity provider, upstreams, credentials, certificates, or listen address." It is in the changelog for 2.1.334 and not on the gateway's own pages.

| Fault in the candidate | `--check` | Trial on P2 |
|---|---|---|
| An unknown key, a wrong type, an undefined `${VAR}` | exit 1 in about 130 ms, naming the key and its path | exit 1 in 112 to 211 ms, the same message |
| Postgres with a wrong password | passes | exit 1 in 133 ms |
| Postgres that refuses | passes | exit 1 in 4,133 ms, after three attempts |
| An issuer that refuses, or answers 404 for discovery | passes | exit 1 in about 160 ms |
| An issuer that hangs | passes | exit 1 in 3,635 ms |
| A port already held by a plain listener | passes | exit 1 in 138 ms |
| `access_control.deny_cidrs` that names loopback | passes | never ready: `/healthz` and `/readyz` answer 403 |
| A wrong OIDC client secret | passes | ready |
| An upstream that refuses | passes | ready |
| `access_control.allow_cidrs` that admits no one | passes | ready |
| `admin_groups` or `oidc.allowed_groups` that no one is in | passes | ready |

The last four boot and are wrong. A wrong client secret and an `allowed_groups` no one is in are found only when a person signs in.

Run by the author on 2026-12-04 UTC, with `--check` only: an empty `admin_groups` list passes. A top-level block written as JSON with quoted keys (`"managed": {...}`, `"access_control": {...}`) passes, and the check prints the gateway's warnings about it. A flow list of two `${VAR}` (`[${A}, ${B}]`) is a YAML parse error, so a list of secrets is rendered as a block list. A `${VAR}` inside a `managed` policy is filled in. The check wrote a `backups` folder into its `CLAUDE_CONFIG_DIR`.

### The canary on the live port

| Question | Result |
|---|---|
| The gap with nothing in flight | 152 ms (146 to 321) from SIGTERM to the new process ready. 7 ms to exit, 148 ms to ready. |
| A token from before | Works after. |
| A refresh with a token from before | Works after. |
| A device sign-in begun before and finished after | Works. |
| A candidate that replaces `session.jwt_secret` | Every access token is refused at once. A refresh goes to the identity provider's token endpoint. In one of the two logged runs it returned a token valid under the new secret. In the other it failed with `invalid_grant`, most likely a refresh token the run before had spent (inferred): Dex's mock connector has one user, and each new sign-in revokes the earlier refresh token. |
| `jwt_secret` as a list of the new and the old | Tokens signed by the old one stay valid. |

### Restore

A candidate that moves `listen.port` to a port another process holds passes `--check` and passes the trial, because the trial rewrites the port. Its canary exits 1 in 119 to 157 ms. Putting the previous file back was ready 130 ms (128 to 169) after the failed start, and 265 ms (254 to 338) after the SIGTERM.

With the port unchanged, no candidate was found that passes on P2 and fails on P1. What is left is a change outside the file between the two: Postgres or the issuer going down, or P1 being taken.

### Postgres stopped

- The running G1 stays partly up: `/readyz` 503 `store unavailable`, `/healthz` 200, requests and refreshes answer 200, the admin API and a new device sign-in answer 500.
- A fresh start, and a trial, exit 1 after 4,146 ms.
- When Postgres came back, G1 was ready again 994 ms later with no restart.
- LLM Router has no Postgres client. A TCP connect tells a stopped server from a listening one. The 8-byte SSLRequest gets one byte back from a Postgres server in 10 to 16 ms, with no sign-in and nothing touched. Neither sees a wrong password.

### A broken sign-in and its repair

- An issuer that does not answer: the gateway does not boot.
- A wrong client secret, or an `allowed_groups` no one is in: the gateway boots and is ready. A device sign-in starts with 200 and ends at the callback with "Sign-in could not be completed", and the log holds `session.mint` with `result: fail`. A static admin key still works, in the prototype's file, which had `admin.write_keys`. The config LLM Router renders has none.
- The good file, restarted with no one signed in, was ready in 174 ms and a new sign-in worked.

### Checks from outside after a promotion

| Check | Healthy | What it catches |
|---|---|---|
| `GET /v1/models` with a token | 200 | an address rule that blocks LLM Router (403) |
| `POST /oauth/device_authorization` | 200 | the same |
| `GET /v1/models` with no token | 401 | the same address rule (403) |
| The admin API with the person's bearer | 200 | an `admin_groups` the person is not in (401) |
| `POST /v1/messages` with a token | 200 | a dead upstream (502), at the cost of a real request |

None catches a wrong client secret or `allowed_groups`.

### The rest

- The `config.load` hash is the same for two files that differ in comments, whitespace, key order or list style, and it changes when a secret's value changes. It is a hash of the loaded content, not of the file.
- There is no reload. An edited file changed nothing. SIGHUP ended the process with exit 129 in 12 ms, with no drain.
- The version is on the landing page only ("Version 2.1.336"). `--help` and `--check` print none. `claude --version` does.

## What this changes in the design

1. **A failed trial is not always a bad version.** Postgres down and an issuer down exit exactly as a bad file does. The plan trials the active version's file when a candidate's trial fails. If that fails too, it is an outage and the candidate goes back to draft.
2. **A restart during an outage makes it worse.** The live process keeps serving while not ready, and no new process can boot. The trial therefore comes before any stop, and a failed trial stops nothing.
3. **The trial changes `listen.port` and nothing else.** It cannot test the `listen` block. This plan does not let a version change the port.
4. **The gateway is the only check that counts, and it still misses four faults.** The page says after a publish what was checked and what cannot be.
5. **Replacing the signing secret refuses every access token at once.** A refresh recovers it with this identity provider. The plan rotates by a list.
6. **A supervisor never sends SIGHUP.**

## Not measured

- Whether Claude Code refreshes after a 401.
- A trial on a newer binary that migrates the shared database under an older live process.
- Two processes writing one `CLAUDE_CONFIG_DIR` at the same moment.
- A port held by another gateway (phase 4a found that a second gateway on a held port does not fail).
- Linux.
- Whether the saved logs hold a throwaway secret of the harness. The check failed to run before the scratch folder was deleted. The logs are outside the repo.

## The real home

5,641 files were hashed before the first process and after the last. All matched but `~/.claude.json`, which changed one second after G1's shutdown line and again a minute later with no process of this run alive. Every gateway had its own scratch `CLAUDE_CONFIG_DIR`. Inferred: the other Claude Code sessions on the machine wrote it, as in phases 4a and 4b. The containers, the volume and every process of the run were removed.
