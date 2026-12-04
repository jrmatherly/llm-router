# Phase 4b: the proof on the real binary

This is the proof Task 3 of [the phase 4b plan](../../plans/completed/2026-12-03-apps-gateway-phase-4b.md) asks for. It ran on 2026-12-03 (2026-12-04 00:15 to 00:31 UTC) on macOS against the branch `feat/apps-gateway-activity` at `888a8d57` with the guide edit, built with `npm run build:assets`. The full report, the scripts, the logs and the screenshots are kept outside the repo.

## Setup

- `claude` 2.1.336, run only by LLM Router's own check and supervisor, through the form's "Path to claude". The log lines in the [research note](README.md) were measured on 2.1.335. Node 24.23.0. Dex `v2.46.1` and `postgres:18-alpine` from `docker/claude-apps-gateway/compose.yaml`, with a Dex config from `renderDexConfig`.
- LLM Router was the built CLI of the branch, `llmr serve`, under `env -i` with `HOME`, `CLAUDE_CONFIG_DIR`, `CODEX_HOME`, `XDG_CONFIG_HOME` and `TMPDIR` in a `mktemp -d` folder. Its own gateway's port was set away from the default before any gateway bound.
- A mock upstream on loopback answered `POST /v1/messages`, behind an LLM Router provider. The gateway was created from the form in a browser, with "This LLM Router" as its upstream. The device sign-in was approved by curl.

## Unit box: pass

| Suite | Tests | Pass | Fail | Skipped |
|---|---|---|---|---|
| `npm run test:core` | 3,344 | 3,249 | 0 | 95 |
| `npm run test:ui` | 535 | 535 | 0 | 0 |
| `npm run test:electron` | 48 | 48 | 0 | 0 |
| `npm run test:cli` | 21 | 21 | 0 | 0 |
| `npm run test:architecture` | 245 | 245 | 0 | 0 |

## Live box: pass

Right after Create, before any Check again, Activity showed "Started with the config at ...". The Process log showed the gateway's 21 ordinary lines and no audit line.

| Step | Result | What was seen |
|---|---|---|
| Sign in with the device flow | Pass | The Activity region held "kilgore@kilgore.trout Signed in from 127.0.0.1", below "The sign-in page was opened from 127.0.0.1" and "A sign-in was started from 127.0.0.1". |
| One request | Pass | "kilgore@kilgore.trout claude-sonnet-4-5-20250929 through anthropic, 200 in 41 ms". |
| One request with a bad bearer | Pass | "Refused /v1/messages from 127.0.0.1: invalid_token". Show: Refused listed that row alone, with no request and no sign-in. |
| 250 more requests, then Show: Sign-ins | Pass | All held 200 request rows and nothing else. Sign-ins listed the sign-in, found behind the 251 requests. |
| A planted line whose key holds `pw` | Pass | The RPC answer held `{"evt":"proof.plant","fields":{"pwd_note":"[hidden]"}}`, the key intact, and `[hidden]` appeared once in the whole answer. The row read "proof.plant, pwd_note [hidden]". |
| Quit with the gateway left running, read from `llmr serve --no-gateway` | Pass | The gateway was reparented to pid 1 and kept answering. The second server's RPC answers, for All and for Sign-ins, were identical to the reads made before the quit, and its page showed the same 200 rows and "The log reaches back to" the same time. |
| The real home | Pass | See below. |
| The section at 1366 and 390 wide | Pass | `innerWidth` read 1366 and then 390, and the document was as wide as the window both times. None of the 200 rows was wider than the list, and the list fitted the card: 1,016 px of content in a 1,018 px list at 1366, 304 in 306 at 390, where each request row wraps to two lines. The screenshots were taken in the dark theme. |

The gateway's lines on 2.1.336 had the same keys and lengths as the research note's 2.1.335 table: `session.mint` 233 bytes, `inference` 335 and 336, `auth.denied` 177, the device lines 152 and 154. `config.load` was longer only because of the longer path. These are also the first lines measured from a gateway that LLM Router's supervisor started, and they have the same shape as the lines from the gateway the measurement's script started.

## Perf box: pass

The probe bundled `gateway-process.ts` with esbuild into a scratch folder, wrote 24,967 measured `inference` lines (8,388,912 bytes, just past the 8 MiB cap) and timed 7 reads of `readAppsGatewayLogEvents` per mode, with four secrets to hide. It ran 7 times on a machine with a load average near 19.

| | Median of medians | Range of the 7 medians | Baseline |
|---|---|---|---|
| No kind | 3.8 ms | 3.6 to 4.7 ms | 4.2 ms |
| `kind: "sign-in"`, no sign-in in the file | 36.6 ms | 34.6 to 49.8 ms | 12.2 ms |

In this first run's numbers both are under the 50 ms fail line, but the sign-in walk is three times its baseline, and one run came within 0.2 ms of the line. Over the same lines in memory, `JSON.parse` alone took 12.6 ms, matching the baseline, and parsing plus rebuilding each event's `fields` took 35.3 ms. At `888a8d57` the read built every line's `fields` before the kind filter dropped the line. That rebuild accounted for about two thirds of the walk.

2026-12-03, measured after the review's fix round, which decides an event's kind before it builds the event's `fields`: the same probe, 7 runs, on a machine with a load average near 69. Median of medians 3.9 ms (3.7 to 4.5 ms) with no kind, and 15.0 ms (14.7 to 17.2 ms) for `kind: "sign-in"`. The read before the fix, bundled from `0525650a` and run interleaved with it in the same session, gave 3.9 ms and 37.3 ms (36.1 to 41.0 ms). A first set of 7 runs during heavier load (near 75) gave 18.7 ms for the sign-in walk, against 54.5 ms before the fix, with one run at 77.6 ms; it was set aside for the noise and is not counted against the 50 ms line.

## The real home

Before the first process and after the last, size, modification time and sha256 were taken of `~/.claude/settings*.json`, `~/.claude.json`, and every file under `~/.codex` and `~/.llm-router`. All were unchanged, and so were the `claude` link and its versions folder, except `~/.claude.json`. That file was written after every process of the run had stopped, and it kept changing afterwards. Inferred: the Claude Code sessions on this machine wrote it, as in the phase 4a proof.

## Cleanup

The browser page was closed. The two servers, the gateway and the mock were stopped by pid, and no process of the run is left. `docker compose -f docker/claude-apps-gateway/compose.yaml down -v` removed the containers, the volume and the network. The rendered Dex file was deleted.

## After the proof

2026-12-04 UTC. The live box above ran at `888a8d57`, before either review round.

- The first review round (`c74e3098`) was followed by a browser check on planted gateways under a temporary home, at 1366 and 390 wide with no overflow. Seen: the Show label, each Show option, the choice going back to All on another gateway, a time that is not a date shown as its raw text, an event named `constructor` shown as a row, and a secret that is a number hidden. The perf box was run again after this round, as its second paragraph says.
- The PR review round (`f7413248`) and the tests-only commit (`0e6b84c3`) were not followed by another live run or browser check. The perf probe was not rerun after `f7413248`. The sentence "Only the newest 200 are shown." was not looked at in a browser.
- The suites on the final head: core 3,261 pass, UI 543 and architecture 245, with no failure. Electron (48) and CLI (21) ran on the commit before the tests-only one.
- The PR was merged as PR 269 (`f70d58ed`). What it leaves open is register row F-GATEWAY-111.

## Not checked

Linux and the Docker image. The desktop app. The light theme. The supervisor cutting the log at 8 MiB, because the log reached 88 KB. The cap, refresh and device-deny events, which this run did not trigger. The second server's Process section read "Stopped." over a running gateway, as F-GATEWAY-109 records.
