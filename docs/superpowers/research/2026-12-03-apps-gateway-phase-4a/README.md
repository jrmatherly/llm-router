# Phase 4a: the prototype and the two plan reviews

This folder is the evidence behind [`../../plans/completed/2026-12-03-apps-gateway-phase-4a.md`](../../plans/completed/2026-12-03-apps-gateway-phase-4a.md). The spec asks for a throwaway prototype of phase 4a's riskiest step before its plan is written. That step is process ownership: which LLM Router may start, stop and replace a gateway process.

- `README.md`: what the prototype ran and what it showed.
- [`plan-audit.md`](plan-audit.md): the first review of the plan's draft, on another model.
- [`plan-review-2.md`](plan-review-2.md): the second review, of the plan after the first one's findings were applied.
- [`proof.md`](proof.md): the proof on the real binary that closes the phase, run with PR 268.

The prototype's scripts and logs are not in the repo. They are in `.superpowers/sdd/2026-12-03-apps-gateway-phase-4a/prototype/`, which is git-ignored. The code is throwaway and nothing of it is to be copied into the build.

## Setup

Run on 2026-12-03 UTC on macOS with Node 24.23.0 and `claude gateway` from Claude Code 2.1.334. Postgres (`postgres:18-alpine`) and Dex (`ghcr.io/dexidp/dex:v2.46.1`) ran in containers from a copy of `docker/claude-apps-gateway/compose.yaml`. The gateway's config came from `renderGatewayConfig` in `scripts/claude-apps-gateway-dev.mjs`, in load-test mode.

Every process ran under `env -i` with `HOME` in a scratch folder. The gateway's own `HOME` and `CLAUDE_CONFIG_DIR` were inside its state folder. The real home was hashed before and after: `~/.claude/settings.json`, `~/.codex/config.toml` and the files under `~/.llm-router` were unchanged. `~/.claude.json` changed in its client cache keys only, and no `projects` entry changed. Inferred: the Claude Code session that drove the run wrote those keys, as in the phase 3 proof.

## The ownership race

Four processes claimed one state folder at the same millisecond. The marker in it named an owner that was dead. Each claim read the marker, checked whether the owner was alive by pid and start time, and took the marker if it was not. 40 rounds per variant.

| Variant | Rounds with one winner | Rounds with two or more |
|---|---|---|
| A JSON file, removed and created again with `O_EXCL` | 12 | 28 (4 with two, 13 with three, 11 with four) |
| One SQLite row, read and written inside `BEGIN IMMEDIATE` | 40 | 0 |

The first review then showed why the row won: the liveness read inside the transaction was synchronous. With an awaited read, the write runs after the commit.

## The run against a real gateway

One driver ran these steps twice, once with the gateway's output on a pipe and once on a file opened for append.

| Step | Result |
|---|---|
| Start a supervisor and look at the process | One process, no children. Spawned `detached`, it leads its own process group. Ready 449 and 451 ms after the spawn. |
| A second supervisor over the same state folder | Refused in 3 to 5 ms, naming the owner. |
| A second gateway process on the same port, with no supervisor | It did not fail. `lsof` listed both pids as listeners, and 10 of 10 `/readyz` calls answered 200. After a `SIGTERM` it left with code 0 and the first kept answering. |
| `SIGKILL` the gateway | The supervisor started it again after its backoff. Ready 215 to 225 ms after the spawn. |
| `SIGKILL` the supervisor | The gateway kept answering, with pid 1 as its parent. On the pipe its log stayed at 4,826 bytes after more requests. On the file it grew to 6,395. |
| Start a new supervisor over the orphan | It adopted the gateway in 26 to 28 ms by pid, start time and command line, and started no second one. |
| `SIGKILL` the adopted gateway | Noticed by the poll and restarted. |
| `SIGTERM` the supervisor | It ended the gateway in 57 ms (exit code 0, nothing in flight) and released the marker. |
| A marker that names a live process that is not a gateway (`sleep`) | Rejected. A new gateway was started, and the `sleep` got no signal at the start or at the stop. |

## Three later runs

- `claude gateway --config <file> --check config` on 2.1.334: exit 0 and "no errors found" for a good file in 157 to 434 ms, exit 1 with `undefined env var in config: <NAME>` for a missing variable, exit 1 with `Unrecognized key(s)` for an unknown key. It ran with no Postgres or Dex up, and its own output says it checks neither.
- `${VAR}` in the file is filled from the gateway's environment: a file with `jwt_secret: ${P4A_JWT}` and `client_secret: ${P4A_OIDC}` passed the check with both set.
- `ps` is not in `node:24-bookworm-slim`. On macOS, `ps -p <pid> -o lstart=` printed three different strings for one process under `TZ=UTC`, `TZ=America/Los_Angeles` and a French locale.

## Not run

Linux and Windows. A stop with a stream in flight under this supervisor. Whether a loopback upstream needs `CLAUDE_GATEWAY_ALLOW_LOOPBACK`. The first-run flow.
