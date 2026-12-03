# Phase 4a: the proof on the real binary

This is the proof Task 4.4 of [the phase 4a plan](../../plans/completed/2026-12-03-apps-gateway-phase-4a.md) asks for. It ran on 2026-12-03 UTC on macOS against the branch of PR 268, first at `fd7b1bb9` and then, for the create and the remove, on a build of the final code. An agent on another model drove it and the lead ran the second pass. The full report, the scripts, the logs and 14 screenshots are kept outside the repo.

## Setup

- `claude` 2.1.335, run only by LLM Router's own check and supervisor, through the form's "Path to claude". Node 24.23.0. Dex `v2.46.1` and `postgres:18-alpine` from `docker/claude-apps-gateway/compose.yaml`, with a Dex config from `renderDexConfig`.
- LLM Router was the built CLI of the checkout, `llmr serve`, under `env -i` with `HOME`, `CLAUDE_CONFIG_DIR`, `CODEX_HOME`, `XDG_CONFIG_HOME` and the three `LLMR_INTERNAL_*` folders in a scratch folder. Its ports were set away from the defaults before any gateway bound.
- A mock upstream on loopback answered `POST /v1/messages`. The page was driven in a browser, and the device sign-in was approved by curl.

## The plan's steps

| Step | Result | What was seen |
|---|---|---|
| 1. The loopback guard | In part | The gateway's environment held `CLAUDE_GATEWAY_ALLOW_LOOPBACK=1`, its own `HOME` and `CLAUDE_CONFIG_DIR` inside its folder, and its four secrets. A request through it to LLM Router on `127.0.0.1` answered 200. "Refused without the variable" was not run: LLM Router sets it whenever the issuer is a loopback address, and Dex is one here. |
| 2. Create, Ready, sign-in, one request, People | Pass | Check answered in 558 ms with the binary's version and the gateway's own "no errors found". After Create the gateway was Ready and the Process section read "Running as process 9120". The page signed in as the mock user with "Admin: yes". One request answered 200, and People showed one row for that user with LLM Router's tokens. |
| 3. Kill the gateway | Pass | After `SIGKILL` a new process answered `/readyz` 1,598 ms later. The section read "Restarts: 1". The old token still worked. |
| 4. A second LLM Router on the same home | Pass | Its page said another LLM Router, by pid, runs the gateway, with no Start or Stop and Remove disabled. Its RPC refused a start, a stop and a remove, wrote no event, and the process kept running. |
| 5. Stop the first, then start it again | Pass | The gateway was reparented to pid 1 and kept answering `/readyz`. A request through it got 502 while LLM Router's own gateway was down. The next start adopted the same pid. |
| 6. Remove | Pass | No process, no folder, no secret, no version, no ownership row, no key. Four removes, and the leftover folder of F-GATEWAY-109 was not seen at 0, 2, 4, 6 or 8 s after any of them. |
| 7. The desktop app | Not run | Launched from the repo, the app's default data folder is `~/Library/Application Support/llm-router-monorepo`, which it reads before it switches paths, so the run could not be kept off the real home. A server quit set to "Always stop", with a 12 s stream in flight, took 10.3 s, and the stream finished whole. |

The form and the Process section at 1366 and 390 wide, light and dark: the page was as wide as the window and no element ran past its edge.

## What the run found

- A Postgres password with a raw `#` passed the gateway's own `--check config`, and the gateway then exited with code 1 at every start. Percent-encoded as `%23` it worked. Fixed in PR 268: the draft check refuses an address that does not parse.
- A client secret that begins with `#`, holds ` #`, or begins with `*` or `&` passed the check, and one with a leading `#` and a space worked end to end. The gateway fills `${NAME}` after it reads the YAML.
- Deleting the forwarding key on the API Keys page asked nothing. The next request through the gateway got 401 "Invalid API key.", and the next start ended "Crashed. The API key this gateway forwards with was deleted."
- With no supervisor in its process, the `--no-gateway` server read "Stopped", with Start, Stop and Remove enabled, over a gateway that answered (F-GATEWAY-109).
- The first Create on a fresh database took 6.3 s: the binary's first start and eight migrations. A later start took about 0.35 s.
- The redirect address is `http://127.0.0.1:<port>/oauth/callback`.
- The rest is in register row F-GATEWAY-110.

## The second pass, on the final code

After the review changed the order of the create's writes and added the Postgres check, the lead ran a short pass on a build of that code, over the web RPC: a draft with `p#w` in the address answered the new problem line, a good draft passed the check, a create reached `/readyz` 200 with events "start" and "create", and a remove left no process, folder, secret, version, ownership row or key.

## The real home

Before the first process and after the last, size, modification time and sha256 were taken of `~/.claude/settings.json`, `~/.codex/config.toml` and the 98 files under `~/.llm-router`. All were unchanged, and so were the `claude` link and its versions folder. `~/.claude.json` changed in a Claude Code client's cache keys only, with no `projects` entry changed. Inferred: the Claude Code session that drove the run wrote them.

## Not checked

The desktop app's quit with a gateway running and the update install path. Linux and Windows on a real machine. The Anthropic API key upstream. "Always keep running". A request that shows the gateway refuses a loopback upstream without its guard off. The 1 MiB cut of the log.
