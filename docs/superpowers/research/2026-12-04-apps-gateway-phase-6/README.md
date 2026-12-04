# Phase 6 prototype: a supervisor beside the gateway, in a container

Run on 2026-12-04 UTC on macOS with OrbStack, `linux/arm64` containers, `claude` 2.1.336. It is throwaway. The scripts and saved outputs are in the git-ignored `private/research/2026-12-04-apps-gateway-phase-6/prototype/`. No production code was written, and nothing ran outside containers, so the real home was never in reach.

## The decision it exists for

Phase 6 puts the supervisor on another machine. Phases 4a and 5 measured the loop on macOS with a native binary. Three things had never been run, and each could have changed the plan's shape:

1. the Linux binary on the base of LLM Router's image (the spec, O-5: "Not run");
2. a supervisor as the first process of a container: signals, the drain at a stop, orphaned processes;
3. two supervisors pulling from one LLM Router: one canary, one follower, a restore, and LLM Router gone.

## What ran

Five containers on one Compose network: Postgres 18, Dex, a mock of LLM Router's pull API (60 lines, state in a file), and two supervisors. A supervisor's image is `node:24-bookworm-slim` (the base of LLM Router's runtime stage) plus the binary fetched by Anthropic's installer, run as uid 10001. Its first process is a 140-line Node script: fetch the active version, write the file, start `claude gateway`, poll every 2 s, take a candidate when the mock offers it, trial it on a spare port, swap, put the previous file back when the swap fails, and report. Both gateways share one database, one signing secret and one `public_url`.

## What was measured

| Question | Result |
|---|---|
| Does the binary run on the image's base? | Yes. `claude --version` prints 2.1.336 as uid 10001. Its only dynamic libraries are glibc's (`ldd`). The binary is 409 MB. `gateway --help` lists `--check`. |
| Is `ps` in the image? | No. `/proc/<pid>/stat` and `/proc/<pid>/cmdline` are readable by the same uid, which is what `process-identity.ts` reads on Linux. |
| First boot of two gateways on an empty database | Both ready in 284 and 301 ms, the eight migrations included. They started within 10 ms of each other and neither failed. |
| One candidate, two supervisors polling | One claim each time, four publishes. The canary's trial took 345 ms and its swap refused connections for 125 ms. The follower swapped 2.6 s later with a gap of 188 ms. The two gaps never overlapped: a pinger at 25 ms saw each replica down while the other answered. |
| A candidate the gateway refuses (an unknown key) | The trial ended it. No process was restarted (same pids before and after). The verdict carried the gateway's own error. |
| A candidate that passes the trial and fails on the live process (a fault injected into the live file) | The canary's gateway was down for 225 ms in all: 116 ms on the bad file, 138 ms to be ready again on the previous one. The other replica saw no failed request in 363 pings. The version read failed. |
| LLM Router stopped | Both gateways kept answering. A gateway killed with SIGKILL was restarted by its supervisor in 288 ms. A container restarted with LLM Router still down booted from its last good file in 305 ms. |
| A verdict the mock dropped twice | Sent three times, accepted once, and the candidate was applied once (the swap counter moved by one). |
| A protocol version the mock refuses | Both supervisors logged the refusal and kept serving. |
| `docker stop` | The first process got SIGTERM, ended the gateway in 242 ms with nothing in flight, and the container exited 0 in 0.6 s. |
| Orphaned processes | None after 13 gateway starts and stops per container (`/proc` scanned for state `Z`). The gateway is a direct child and starts no children of its own that outlive it. |
| Memory | A supervisor's container with its gateway used 113 MiB. |
| Plain `http` to a named host | The gateway accepts an `http` issuer, an `http` upstream and an `http` `public_url` on a Compose service name with no flag. LLM Router's own address rules do not (`code-facts.md`, trap 8). |
| A container reaching the Mac's loopback | `http://host.docker.internal:<port>` reached a listener bound to `127.0.0.1` on the Mac. The proof can therefore run LLM Router on the Mac and the supervisors in containers. |

## What it changes in the plan

- The Linux binary and a supervisor as the first process are not a risk. No init shim is needed for this process tree.
- The loop's timings on Linux are those of macOS, so the confirmations and limits of phase 5 hold.
- Two replicas never restarted at once only because the follower's delay happened to exceed the canary's work. The plan makes that a rule instead of a delay (pick P-3).
- A Compose network needs plain `http` between a supervisor and LLM Router, which the spec's address rule refuses (pick P-2).

## Not measured

- The production module. The prototype's loop is its own script. The plan reuses phase 5's publish on the supervisor's machine, and that reuse is first run in PR 3's tests.
- A sign-in, a request through the gateway, or a stream in flight during a swap. Phases 4a and 5 measured those on macOS.
- `linux/amd64`, a musl image, and a container runtime other than OrbStack.
- More than two supervisors, and two supervisors on one token.
- A stop with a stream in flight inside a container, where the runtime's grace period must exceed the drain.
