# Phase 5: the proof on the real binary

This is the proof Task 4.3 of [the phase 5 plan](../../plans/completed/2026-12-04-apps-gateway-phase-5.md) asks for. The live box and the timing box ran on 2026-12-04 (17:00 to 17:47 UTC) on macOS against the branch `feat/apps-gateway-config-section` at `78e5c59b`, built with `npm run build:assets`. A review's fixes landed on the branch after that run, and "After the proof" says what they changed and what was not run again. The scripts, the logs and the screenshots are kept outside the repo.

## Setup

- `claude` 2.1.336, run only by LLM Router's own check, trial and supervisor, through the form's "Path to claude". Node 24.23.0. Dex `v2.46.1` and Postgres 18.7 (`postgres:18-alpine`) from `docker/claude-apps-gateway/compose.yaml`.
- LLM Router was the built CLI of the branch, `llmr serve`, under `env -i` with `HOME`, `CLAUDE_CONFIG_DIR`, `CODEX_HOME`, `XDG_CONFIG_HOME` and `TMPDIR` in a `mktemp -d` folder. Its own gateway's port was set away from the default before any gateway bound.
- The gateway was created from the form in a browser, with "This LLM Router" as its upstream and the mock user's group as its admin group. A mock upstream on loopback answered `POST /v1/messages` behind an LLM Router provider. Device sign-ins were approved by curl. One token, minted before the first publish, served every "a token from before" check.

## Unit box

Run at `ebdca3f3`, the last commit that changes code, after the second round of fixes. Typecheck and lint passed.

| Suite | Tests | Pass | Fail | Skipped |
|---|---|---|---|---|
| `npm run test:core` | 3,525 | 3,430 | 0 | 95 |
| `npm run test:ui` | 618 | 618 | 0 | 0 |
| `npm run test:electron` | 48 | 48 | 0 | 0 |
| `npm run test:cli` | 21 | 21 | 0 | 0 |
| `npm run test:architecture` | 245 | 245 | 0 | 0 |

## Live box: pass

| Step | Result | What was seen |
|---|---|---|
| Publish a draft that sets `ttl_hours` to 9 | Pass | `published`, `restarted: true`, version 2, in 2,151 ms, with the three checks passed. The gateway ran under a new pid and answered `/readyz` with 200. The token from before got 200 on `/v1/models`. The store held version 2 active and version 1 superseded, and the event named the mock user with the basis `admin`. |
| Publish a draft whose raw block holds an unknown key | Pass, through the RPC | In the page, Publish runs the check first. It showed the gateway's `unrecognized_keys` lines naming the key and asked nothing, so the page sent no publish. The publish RPC, sent with the page's admin handle, answered `refused` with the same lines in 1,008 ms. The pid did not change, and a request loop got 200 for 1,358 of 1,358 requests. |
| Publish a draft with a wrong Postgres password | Pass | `failed` in 2,775 ms with "password authentication failed". The pid did not change and the version read Failed. |
| Stop Postgres and publish a good draft | Pass | `/readyz` answered 503 before. `outage` in 9,955 ms with both trials' Postgres lines. The version was the draft again, no version was marked failed, the pid did not change, and the event's basis was `gateway-down`. |
| Count the requests one boot makes to the issuer | 1 | One `GET /.well-known/openid-configuration` per boot, for the trial and for the swap. No key fetch at boot. The page's Check made no request to the issuer. |
| The restore | Pass | The mock issuer answered the trial's request and then 404. `failed` in 3,723 ms with "expected 200 OK, got: 404 Not Found". The gateway was ready again on the active version under a new pid, the version read Failed with the gateway's lines, and `gateway.yaml` had the hash of the active version's export. |
| The kill, first run | Pass | `llmr` was killed once the old pid was gone and the marker named the new pid. The candidate's process was alive at the next `llmr serve`. After it the gateway ran the active version under a new pid, `gateway.yaml` equalled the active version's render, no version was a candidate, and the draft held the candidate's document. |
| The kill, second run, before the marker's pid is written | Pass on the condition. The kill did not land in the window | Three tries. A kill 6 ms after the new pid was first seen found the marker already naming it. A kill when the marker named the version with no pid landed before the spawn, so there was no candidate process and the gateway was down until the next `llmr serve`. A kill on `pgrep` of the child missed again. All three recovered to the active version, with `gateway.yaml` equal to its render and the candidate left as the draft. The time from the spawn to the pid's write is shorter than one `ps`. |
| The repair | Pass | A draft with a wrong client secret answered `published` in 985 ms, and the page said what no check can find. After a sign-out, the next sign-in failed with `invalid_client`. A rollback with no one signed in published, with the two signed-in checks skipped and the basis `sign-in-failing`. A sign-in then worked and read as an admin. |
| The check with no token, in Activity | It writes a line | The gateway's log held one `auth.denied` for `/v1/models` with `missing_token` per publish that restarted, and Activity showed it as "Refused /v1/models from 127.0.0.1: missing_token". See "After the proof". |
| Rotate the signing secret and publish | Pass | The confirmation carried no signing warning. The rendered `jwt_secret` became a list of two. The token from before still got 200 on `/v1/models` and `/v1/messages`. |
| Stop the gateway and publish | Pass | Refused with "Start the gateway to publish.", from the page and from the RPC. |
| Export the active version | Pass, with a limit | The file held five `${VAR}` names, the same as the answer's list, and no secret's value. `--check config` was not run on the exported file itself. A draft that differed only in its note rendered to the same bytes, and LLM Router's Check passed on it. |
| The section at 1366 and 390 wide | Pass | `innerWidth` read 1366 and then 390, and the document was as wide as the window both times. No element of the section crossed its edges, none of the 11 version rows was wider than the list, and the failure regions scrolled inside their own width. Dark theme. |
| The real home | Pass | See below. |

A draft equal to the active version published with `restarted: false` and no checks, in 321 ms.

## Timing box: pass

Five publishes, each changing `ttl_hours`. Each answered `published` with `restarted: true` and a new pid. A loop of `GET /v1/models` ran against the gateway throughout.

| | The five runs, ms | Median | Baseline |
|---|---|---|---|
| "Yes, publish" to `published` | 955, 964, 957, 961, 952 | 957 ms | none |
| "Publish" to `published`, with the page's check | 1,211, 1,221, 1,214, 1,167, 1,211 | 1,211 ms | none |
| The gap in which the loop was refused | 248, 252, 266, 260, 250 | 252 ms | 152 ms |

The fail line is a refused gap over 2 s, and the widest gap was 266 ms. The loop made 6,028 requests and 106 were refused, all inside the five gaps.

The gap is about 100 ms wider than the prototype's. The gateway's log puts 1 to 2 ms between SIGTERM and its shutdown line, 200 to 219 ms between that and the new process's first line, and 19 to 33 ms more until it listens. That the middle stretch is the binary's own start is inferred, because the spawn's time is not logged. The machine's one-minute load average was 10.25 before and 4.80 after, on 12 cores, and the prototype ran on another day at another load, so the two gaps were not measured side by side.

## The real home

Before the first process and after the last, size, modification time and sha256 were taken of `~/.claude/settings*.json`, `~/.claude.json` and every file under `~/.codex` and `~/.llm-router`: 5,641 files, hashed by the lead before the run started and again after it, apart from the run's own scripts. All were unchanged except `~/.claude.json`. That file was written after every process of the run had stopped and holds no path into the scratch folder. Inferred: the Claude Code sessions on this machine wrote it, as in the phase 4a and 4b proofs.

## Cleanup

The browser page was closed. The server, the gateway and the mocks were stopped by pid, and no process of the run is left. `docker compose -f docker/claude-apps-gateway/compose.yaml down -v` removed the containers, the volume and the network. The rendered Dex file was deleted.

## What did not run

- A kill between the spawn and the write of the marker's pid.
- `--check config` on the exported file itself.
- The stale-draft sentence, "The draft changed since you opened it.", in the live page.
- The light theme, Linux, the desktop app.

## After the proof

A reviewer on another model read the whole branch at `78e5c59b` in its own copy while the live box ran. It found no way to get a secret's value out of the form, wrote six attack tests and ran 76 mutations, of which 22 got past the suite. The fixes are six commits, `cb326561` to `3fd15bfe`. They were not run on the real binary again. What they change in the page that the live box saw:

- A confirmation's Yes sends the draft's time as the confirmation showed it. Before, a rollback sent the draft's time as the list had it at the click and a publish sent the form's, so a draft another browser saved in between could be published or replaced without a word.
- A copy or a rollback asked over unsaved changes says the changes are discarded.
- The words for a failed publish, an outage and a rollback's confirmation say what holds in every case. The "failed" line no longer claims the gateway runs, which was false for a gateway that had crashed.
- Start and Stop in Process re-read the Config section. The live box found this stale: after Stop, Publish stayed enabled until Check again.
- The check's answer, a confirmation and a result sit after the form and before the version list, and a confirmation takes the focus. In the screenshots they sit below the list.
- The result says that LLM Router made the check with no token and that Activity shows it as a refused request. The live box found that line in Activity with nothing saying where it came from, which the plan left open.
- A form opened from the active version starts with an empty note.
- A check that passes says it found no problem, since a binary without `--check` answers the same. The live box saw the older sentence.
- The result's "Roll back to version N" waits until the list shows the published version as active.

The focus move and the new order of the section were not seen in a browser. The panel's own wiring has no test, because the UI tests render static markup: the requests and the confirmations are pure functions with tests, and the calls between them are not.

After the PR opened, six more reviewers read it, and their confirmed findings were fixed in `20849216` to `ebdca3f3`, with the guide and this note after them. The form locks while a confirmation is open, an error shows beside the form, and the "failed" line says the gateway may have been started again on the active version. These were not run on the real binary either.
