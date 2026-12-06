# Phase 7 PR 3: the proof of the Compose deployment

Run on 2026-12-06 UTC on the Mac with OrbStack (Compose v5.5.0, Engine 29.8.2, `linux/arm64`), against the branch `feat/apps-gateway-compose` at `10ef7c09` plus the two fixes this proof found (below). LLM Router's image was built from a `git archive` of the branch as `llm-router:p3`, and the gateway image installed `claude` 2.1.337. Every `docker` command ran under `env -i` with a scratch home whose `.docker/cli-plugins` links to OrbStack's buildx and Compose, and the socket named by `DOCKER_HOST`. The shipped `compose.yaml` ran as shipped, from the archive's copy of the folder, with the proof's overlay beside it: Dex with its mock connector on `127.0.0.1:15556` as the issuer, and a forwarder in the gateway's network namespace that carries the gateway's `127.0.0.1:15556` to Dex. The public address was `http://127.0.0.1:18081`. The overlay, its Dex config and the scripts are in the git-ignored `private/research/2026-12-05-apps-gateway-phase-7/proof/`.

"Clean" here: no container, volume or network of the project, and LLM Router's image newly built. The base images (Node, Postgres 18, Dex) were already pulled, and the gateway image's build cache was warm from PR 1's live box, so the first `up` built the gateway image from cache.

## The boxes

| Box | Result |
|---|---|
| From clean, one `docker compose up -d --wait` exits 0, and `/readyz` answers 200 at the published port. The token file is owned by uid 10002 with mode 0400. | Pass, after fix 1. Exit 0 in 11.4 s, `/readyz` 200, `/token/supervisor.token` is `10002 400` and alone in its volume. The first run failed: `init` exited 1 with "LLM Router refused getAppsGatewayVersions: This gateway has no config in LLM Router yet." |
| `--wait` with a one-shot `init`. | Pass. Compose waits for `init` to exit 0 and returns on the gateway's health. The open point from the code review is settled. |
| The gateway's health check leaves no refused request in its log. | Pass. No line with `refus`, `401`, `403` or `unauthor`. |
| Every published port is on `127.0.0.1`, and 3460 on none. | Pass. `llmr` `127.0.0.1:3458`, `gateway` `127.0.0.1:18081`, Dex (the overlay's) `127.0.0.1:15556`. `postgres` shows `5432/tcp` with no host port. A listener on the host's `127.0.0.1:5432` is a native Postgres of the Mac (pid 8185), not the project. |
| In a browser: the page opens with the web token, the gateway reads ready with its supervisor on version 1, and LLM Router's log holds both start warnings. | Pass. The page showed **Ready**, `gateway-1` "Runs version 1, the active version", and the events "Operator added a supervisor without an admin, because the gateway had never had a supervisor" and "Operator create". LLM Router logged the supervisor API's warning and the `LLMR_APPS_GATEWAY_HTTP_HOSTS` warning, and the supervisor its `--allow-http` line and its own hosts warning. |
| In a browser: an admin signs in through Dex, edits the draft and publishes. Publishing, then Active, the row on the new hash, `/readyz` 200, and the record names the person. | Pass. Signed in as `kilgore@kilgore.trout` in group `authors`. Version 2 (session 12 h) went Draft, Publishing at 0.2 s, Active at 30.2 s. Version 3 (10 h) went Active at 5.2 s. The row ran version 3, `/readyz` 200, and both publish events read `person kilgore@kilgore.trout`, basis `admin`. |
| A publish with no admin signed in is refused with the page's words. | Pass. "Sign in to this gateway as an admin to publish." |
| A second `docker compose up -d`: `init` prints "Nothing to do.", the gateway's process has not changed, and the row shows no other instance refused. | Pass. The gateway container kept its id and start time (the image rebuilt from cache to the same id), and the row has no refused instance and no refused report. |
| `down` and `up -d`: the gateway boots the version it stored, on the same token, and its row is fresh within a minute. | Pass. `init` said "Nothing to do.", and the row reported version 3 running at the first read. |
| LLM Router's data volume removed alone, then `up -d`: `init` exits 1 and names the two volumes, and the gateway is not started. With those two removed, `up -d` reaches ready again. | Pass. `init`'s line names `LLMR_APPS_GATEWAY_HTTP_HOSTS` first, since no gateway was listed, then the `gateway-token` and `gateway-state` volumes. The gateway stayed `Created`. With both removed, ready in 10.5 s with a new gateway. |
| A developer signs in by device flow with `curl`, one request goes through the gateway with that token, and LLM Router's log shows that e-mail. | Pass, with two steps the guide now names. A fresh store has no provider, so LLM Router's model gateway did not start ("No available models") and the gateway answered 502. And request logs are off by default (`observability.requestLogs`). With a stub provider and logs on, the request answered LLM Router's own 400 for an unconfigured model, and its row reads `forwardedUserEmail: kilgore@kilgore.trout`. |
| With the gateway's container removed, a lookup of `gateway` from `llmr` gets no answer and no query leaves the network, with `dns_search: .` and without it. | Partly. `llmr`'s `resolv.conf` has no `search` line (`Overrides: [search]`), and the lookup fails with `ENOTFOUND`. The same holds without the setting: `postgres`, which has none, also gets no `search` line on OrbStack, although the Mac has a search domain of its own. So on this engine the setting changes nothing, and whether a query leaves the network was not captured. Its effect on an engine that copies the host's search domains is inferred, not measured. |
| LLM Router restarted without the hosts variable: the page and the log say why, the supervisor's polls are refused with a reason that names the variable, and the gateway still answers. With it back, everything reads again. | Partly. LLM Router logged "The stored gateway "Compose" is skipped: its address is plain http to gateway, which LLMR_APPS_GATEWAY_HTTP_HOSTS does not list." The gateway kept answering `/readyz` 200. The supervisor's polls got 401 "This token is unknown or revoked.", which does not name the variable: a skipped record answers 401, as "PR 2 as built" in the plan says. With the variable back, the record listed again and the row was fresh within 1 s. |
| `docker compose down -v` leaves no container, volume or network of the project, and nothing listens on its ports. | Pass. |
| The real home's hashes are equal, or differ only in `~/.claude.json` with no path of the run. | Pass. 5,641 files hashed before the first build and after the last teardown. Only `~/.claude.json` differs, and it names no path of the run. |

## The perf box

| Line | Result | What limits it |
|---|---|---|
| `up -d` from `down -v`, images built, to `/readyz` 200, five runs: median under 10 s, none over 20 s. | Pass, after fix 2. 9.91, 8.33, 9.59, 6.87 and 7.53 s, median 8.33 s. Before the fix: 11.72, 11.17, 11.33, 10.12 and 10.22 s, median 11.17 s. | LLM Router started at :40.3 and its health check passed at :42.5. `init` started at :43.0 and the gateway at :43.9. The gateway's health check then ran every 5 s, so `--wait` saw it ready only at the next 5 s tick. With `start_interval: 1s` it is checked every second in its start period. |
| The first publish after a fresh `up`, from the click to Active: under 35 s. | Pass. 30.2 s. | The 30 s poll: brisk polls start only after a turn's work. |
| A publish within 2 minutes of the one before: under 10 s. | Pass. 5.2 s. | The 5 s brisk poll and the turn's work. |

## What the proof fixed

1. **`init` read a missing config wrong.** `getAppsGatewayVersions` refuses a remote gateway with no config ("This gateway has no config in LLM Router yet."), where the fake LLM Router of the tests answered an empty list. `init` now reads that refusal as no versions, as the page does (`appsGatewayHasNoConfig`), and the fake refuses the same way, so the fresh-store test goes through that path.
2. **The gateway's health check waited 5 s between tries at start.** `start_interval: 1s` brought the median start under the plan's line, and a test pins it.

## Not run here

- A machine that has never run Docker, `linux/amd64` past the fetch stage, and Linux Docker other than OrbStack. The owner's VM pass.
- A real identity provider on `https`, and a public `https` address. Dex ran on loopback through the overlay's forwarder.
- A request that a real provider answers. The stub provider answered nothing, and LLM Router's own 400 was the answer.
- The browser path in the desktop app's built-in browser pane: it opened the device page in the page's own tab and lost the tab's sign-in. The sign-in ran in Chrome through the DevTools protocol, which opens it as a page of its own, as a browser does.
