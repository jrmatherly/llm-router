# The Codex token command prototype

Restore Task 9 of [`2026-11-22-backlog-restore.md`](../../plans/completed/2026-11-22-backlog-restore.md), tracked as Task G2.4 of [`2026-11-28-post-research-program.md`](../../plans/completed/2026-11-28-post-research-program.md). Run on 2026-11-30 UTC (the evening of 2026-11-29 EST) at `main` `e6196214`. It is an investigation and changes no product code.

**The question.** Today LLM Router writes a profile's key into Codex's config as `experimental_bearer_token` (`packages/core/src/profiles/service.ts:1602`). Codex can run a command that prints the token instead, through a provider's `auth` table. Does that work for LLM Router's cases?

**Verdict: partly.** Three of the four "go" lines hold on Codex 0.172.0. Line 3 fails: when the command exits 1 or times out, Codex prints a readable error and then sends the request anyway, with no `Authorization` header, and exits 0.

## Result

Every row is one `codex exec --skip-git-repo-check "say ok"` on the installed `codex-cli 0.172.0` (`/opt/homebrew/bin/codex`, a native arm64 binary), in a fresh temp home, against a stub provider on `127.0.0.1`. All rows are measured unless they say otherwise.

| Measurement | Config | Observed |
|---|---|---|
| Accepted | `[model_providers.proto.auth]` with `command = "$T/token.sh"`, no `experimental_bearer_token` | Exit 0. The stub got three `GET /v1/models` and one `POST /v1/responses`, each with `Authorization: Bearer llmr-profile-PROTOTYPE`. The command ran once. |
| Gateway token | `[model_providers.proto.gateway_oauth.credential_export]` in place of the `auth` table | Exit 0. One `POST /v1/responses` with the header, and no `GET /v1/models`. The command ran once. |
| Versions | | Installed version only, 0.172.0. The oldest version with the `auth` table: not measured. |
| PATH from a shell | as "Accepted" | The command's `PATH` is the launching shell's, with two Codex folders put in front (`$T/tmp/arg0-macos/codex-arg0…` and `<cask>/codex-path`). Its `PWD` is the directory `codex exec` ran in. |
| PATH from the desktop app | as "Accepted", launched with `PATH=/usr/bin:/bin:/usr/sbin:/sbin` | Exit 0, same four requests with the header. The command's `PATH` is those four folders behind the same two Codex folders. The Codex desktop app itself: not measured. It would need a launch of the app in an isolated home, which this task does not do. |
| Failure | `token.sh` is `exit 1` | **Exit 0.** Codex logged `Failed to resolve external auth: provider auth command ... exited with status exit status: 1` nine times and ran the command nine times. The stub got two `GET /v1/models` and one `POST /v1/responses`, **all without an `Authorization` header**, and Codex printed the stub's answer as a normal reply. The same with the desktop `PATH`. |
| Slow, default timeout | `token.sh` sleeps 10 s | **Exit 0**, after about 45 s. Codex logged `... timed out after 5000 ms` nine times, so the default `timeout_ms` is 5000. The stub got one `POST /v1/responses` **without the header**. |
| Slow, `timeout_ms = 15000` | the same script | Exit 0. The four requests carry the header. The command ran once. |
| Refresh | `refresh_interval_ms = 1` | The command ran three times in one session, against once with no setting. Still four requests, each with the header. The default interval's value: not measured. One `codex exec` is too short to reach it. |
| Token on disk | after "Accepted" | `grep -rl "llmr-profile-PROTOTYPE" "$T"` lists `token.sh` and `requests.log`. The second is the stub's own log, which this script keeps in `$T`. No file Codex wrote holds the token: not the session rollout, not the sqlite files. |
| Both keys | `experimental_bearer_token` beside the `auth` table | Exit 1 before any request: `Error loading config.toml: model_providers.proto: provider auth cannot be combined with experimental_bearer_token`. |
| Workbuddy | | Not measured. `command -v workbuddy codebuddy` found nothing. |

## The four "go" lines

1. **Holds.** The stub received `Authorization: Bearer llmr-profile-PROTOTYPE` on a model request with no `experimental_bearer_token` in the config.
2. **Holds.** The command ran by absolute path with `/bin/sh` and `date`, from a shell launch and from a launch with the `PATH` launchd gives an app.
3. **Fails.** The errors are readable, but the stub received requests without the header in both failure rows. The stub answers anything, so Codex reported success. Against LLM Router the gateway would refuse such a request for its missing key, so the user would see the gateway's refusal after Codex's own error line. That last sentence is inferred, not run.
4. **Holds**, apart from the stub's own log.

## Other hosts

Recorded: yes, one. Every start that got as far as a session ran `git ls-remote https://github.com/openai/plugins.git HEAD` and began a clone into `$T/.tmp/plugins-clone-*` (seen in the process list sampled during each run; `lsof -i` on the same processes returned no rows, so the sockets themselves are not measured). The two slow rows ran long enough for the clone to finish and left about 5,560 files in the temp home, against 84 in a short run. This is Codex's own plugin sync and has nothing to do with the token command.

## Home safety

- Every Codex call, `--version` and `--help` included, ran under `env -i PATH=... HOME="$T" CODEX_HOME="$T"` with a fresh `T=$(mktemp -d)`.
- `shasum ~/.codex/config.toml` gave `62bc8bb7fa084ba682fed23e51125dfc8735a246` before the first run and after the last.
- After the last run `grep -rl "llmr-profile-PROTOTYPE" ~/.codex` found nothing, and `find ~/.codex -newermt` from the start time, outside `sessions/`, found nothing.
- LLM Router was never started. The stub listens on `127.0.0.1` only.

Files under each `$T`, by top-level entry. A short run leaves 84: `config.toml`, `token.sh`, `command.log`, `requests.log` and `port` (this script's); `installation_id`, `.sandbox_migration`, eight sqlite databases each with `-shm` and `-wal` (`goals_1`, `logs_2`, `memories_1`, `queue_1`, `state_5`, `thread_history_1`), one rollout file under `sessions/`, `thread-writer-locks/.coordination.lock`, four lock and staging files under `.tmp/`, and 53 files under `skills/.system/` (Codex's). The "Both keys" row leaves four: the script's three and a lock under `tmp/arg0-macos/`. The full lists are not copied here.

## What was not measured

- Any Codex version other than 0.172.0, and the oldest version that reads the `auth` table.
- The Codex desktop app's own launch.
- Workbuddy.
- The default `refresh_interval_ms`, and a session long enough to cross it.
- What a user sees when the gateway, not a stub, receives the request without a key.
- An interactive session. Every row is `codex exec`.

## Facts for the owner

Each read in the code at `e6196214`.

- The key is written in two more places the token command does not cover. The context archive MCP server gets it as an `Authorization: Bearer` header in `http_headers` (`service.ts`, `codexContextArchiveMcpConfig` and `buildCodexContextArchiveMcpBlock`). The ToolHub MCP server gets an API key in its `env` table, as `TOOLHUB_OPENAI_API_KEY` (`packages/core/src/mcp/toolhub-config.ts:112`, written by `buildCodexToolHubMcpBlock`).
- LLM Router would have to ship the command as a file of its own that holds or fetches the key. So the key still sits in a file on disk, one LLM Router owns outright, where today it sits in a config file the user also edits.
- Codex refuses a config that has both keys, so a move is all or nothing per provider table.

## The question for the owner

With this result, should a plan be written to move the Codex provider token to the command, to leave it as it is, or to move it only for the launches LLM Router makes itself?

**His answer, 2026-11-30 UTC (the evening of 2026-11-29 EST): "Leave it as is".** The recommendation put with the question was the same: the move would not take the key off disk, would leave the two other copies in the same config, and would turn a broken command into a request with no key. No plan is written.

## The script

Two files in a scratch directory outside the repo. `run.sh <row> <auth|gateway|both> <ok|fail|slow> <shell|desktop> [extra line]` runs one row.

```sh
# ---- stub.js ----
// Stub Responses provider on 127.0.0.1. Logs method, path and authorization per request.
const http = require("node:http");
const fs = require("node:fs");
const log = process.argv[2];
const server = http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    fs.appendFileSync(log, `${req.method} ${req.url} authorization=${req.headers.authorization ?? "<none>"}\n`);
    if (req.method !== "POST" || !req.url.endsWith("/responses")) {
      res.writeHead(404, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: { message: "stub: not found" } }));
      return;
    }
    const item = { id: "msg_stub", type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: "ok", annotations: [] }] };
    const payload = { id: "resp_stub", object: "response", model: "proto-model", status: "completed", output: [item], usage: { input_tokens: 2, output_tokens: 1, total_tokens: 3 } };
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.write(`event: response.created\ndata: ${JSON.stringify({ type: "response.created", response: { id: "resp_stub" } })}\n\n`);
    res.write(`event: response.output_item.done\ndata: ${JSON.stringify({ type: "response.output_item.done", output_index: 0, item })}\n\n`);
    res.end(`event: response.completed\ndata: ${JSON.stringify({ type: "response.completed", response: payload })}\n\n`);
  });
});
server.listen(0, "127.0.0.1", () => console.log(server.address().port));

# ---- run.sh ----
#!/bin/bash
# usage: run.sh <row> <table: auth|gateway|both> <token: ok|fail|slow> <path: shell|desktop> [extra auth lines]
set -u
ROW=$1; TABLE=$2; TOKEN=$3; PATHKIND=$4; EXTRA=${5:-}
CODEX=/opt/homebrew/bin/codex
NODE=$(mise which node)
HERE=$(cd "$(dirname "$0")" && pwd); OUT=$HERE/out/$ROW; rm -rf "$OUT"; mkdir -p "$OUT"
T=$(mktemp -d); mkdir "$T/work"
"$NODE" "$HERE/stub.js" "$T/requests.log" > "$T/port" & STUB=$!
for i in $(seq 50); do [ -s "$T/port" ] && break; perl -e 'select(undef,undef,undef,0.1)'; done
PORT=$(cat "$T/port")
{ echo '#!/bin/sh'; echo "{ date; echo \"PATH=\$PATH\"; echo \"PWD=\$PWD\"; } >> \"$T/command.log\""
  case $TOKEN in fail) echo 'exit 1';; slow) echo 'sleep 10'; echo 'echo llmr-profile-PROTOTYPE';; *) echo 'echo llmr-profile-PROTOTYPE';; esac; } > "$T/token.sh"
chmod 0700 "$T/token.sh"
{ echo 'model = "proto-model"'; echo 'model_provider = "proto"'; echo
  echo '[model_providers.proto]'; echo 'name = "proto"'; echo "base_url = \"http://127.0.0.1:$PORT/v1\""; echo 'wire_api = "responses"'
  [ "$TABLE" = both ] && echo 'experimental_bearer_token = "llmr-profile-OTHER"'
  echo
  case $TABLE in gateway) echo '[model_providers.proto.gateway_oauth.credential_export]';; *) echo '[model_providers.proto.auth]';; esac
  echo "command = \"$T/token.sh\""; [ -n "$EXTRA" ] && printf '%b\n' "$EXTRA"; } > "$T/config.toml"
case $PATHKIND in desktop) P=/usr/bin:/bin:/usr/sbin:/sbin;; *) P=$PATH;; esac
cd "$T/work"
env -i PATH="$P" HOME="$T" CODEX_HOME="$T" "$CODEX" exec --skip-git-repo-check "say ok" > "$OUT/stdout" 2> "$OUT/stderr" < /dev/null & PID=$!
( for i in $(seq 240); do kill -0 $PID 2>/dev/null || break; PIDS=$PID; for c in $(pgrep -P $PID) ; do PIDS="$PIDS,$c"; for g in $(pgrep -P $c); do PIDS="$PIDS,$g"; done; done; lsof -nP -i -a -p "$PIDS" 2>/dev/null | tail -n +2 >> "$OUT/lsof.raw"; ps -o pid=,command= -p "$PIDS" 2>/dev/null | cut -c1-160 >> "$OUT/ps.raw"; perl -e 'select(undef,undef,undef,0.25)'; done; kill $PID 2>/dev/null ) &
WATCH=$!
wait $PID; echo "exit=$?" > "$OUT/exit"
kill $WATCH 2>/dev/null; kill $STUB 2>/dev/null
for f in requests.log command.log config.toml token.sh; do [ -f "$T/$f" ] && cp "$T/$f" "$OUT/$f"; done
( cd "$T" && find . -type f | sort ) > "$OUT/files"; cat "$T"/.tmp/plugins-clone-*/.git/config > "$OUT/plugins-git-config" 2>/dev/null
grep -rl "llmr-profile-PROTOTYPE" "$T" > "$OUT/token-grep" 2>/dev/null
[ -f "$OUT/lsof.raw" ] && awk '{print $1, $9}' "$OUT/lsof.raw" | sed 's/ .*->/ /' | sort | uniq -c > "$OUT/hosts"
echo "T=$T PORT=$PORT" > "$OUT/meta"
```
