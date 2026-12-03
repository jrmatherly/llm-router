# Phase 4b plan: the audit and what was done with it

A reviewer on another model audited the draft of [`2026-12-03-apps-gateway-phase-4b.md`](../../plans/2026-12-03-apps-gateway-phase-4b.md) on 2026-12-03 UTC, read-only. It read the code at `main` `bc541e87`, recounted the saved logs, reran the read timings and read the event emitters in the 2.1.335 binary as text. This is the author's record of its findings. "Rechecked" means the author read the code again and the finding held.

## Wrong

| # | Finding | Done |
|---|---|---|
| W-1 | The draft gave two exported functions one name, `readAppsGatewayActivity`, in `gateway-process.ts` and `registry.ts`. The registry imports the first, and the registry test spreads both modules into one object. | The file-level one is `readAppsGatewayLogEvents`. Rechecked. |
| W-2 | The draft said raising the log's cap needs no test change. `claude-apps-gateway-supervisor.test.mjs:762-771` writes 2 MiB and waits for 1 MiB under the default cap. | Task 1 Step 4 changes that test. Rechecked. |
| W-3 | The draft said the type check catches a handler missing from `rpcHandlers`. It is a `Record<string, RpcHandler>`, and `tests/architecture/web-rpc-contract.test.mjs` is what catches it. | The fact row is corrected. Rechecked. |
| W-4 | The draft put `config.load` in the kind the page calls "Cap changes". | `config.load` has no kind, and the kind is named `caps`. |

## Missing

| # | Finding | Done |
|---|---|---|
| M-1 | Both reads take the whole file, and the log is cut only while a supervisor in this process holds the gateway (`supervisor.ts:182`, inside `watch()`). | Both reads take at most the last `cap` bytes. The uncut log is listed under "Not in this plan". Rechecked. |
| M-2 | Hiding secrets in the raw text before parsing can rewrite a key, a name or a time, because a URL secret's password is also hidden on its own and the harness's is `pw`. | Parse first, then hide in each string value. A test and a proof step plant the case. |
| M-3 | UI wiring the draft did not name: the `Pick` type for the API, the type and function imports, and the row classes that are private to the Process file. | Named in Task 1 Step 6 and Task 2. |
| M-4 | The kind table put failed and denied sign-ins under Sign-ins, so Refused missed them. | The kind is a function of the name and of `result`. |
| M-5 | The words table printed `null` and `""`, covered two of the `inference` cases, showed cents where the page shows dollars and API names where it shows scope labels. | One `inference` row, missing means absent, null or empty, and `formatCents` and `appsGatewayScopeLabel` are reused. |
| M-6 | `oldestAt` needs a scan from the start. | Said in the read's step. |
| M-7 | With the Process log filtered, the filter must run before the 40-line slice, and the empty line's words are wrong. | Both in the plan. |
| M-8 | A Start or a Stop does not raise the counter that re-reads the sections. | `onActed` raises it. |
| M-9 | The perf probe did not say how it calls the read, and its baseline left out the hide. | It imports from `.test-dist/core`, and the baseline gives both numbers. |

## Unclear

| # | Finding | Done |
|---|---|---|
| U-1 | "Who may see Activity" was listed as decided. The spec's table only says "owned", and People shows the same e-mails behind an admin credential. | It is pick P-5. |
| U-2 | "Stop the supervisor side (`--no-gateway`)" is not an action. `--no-gateway` is a start flag. | The step quits the server and starts a second with the flag. |
| U-3 | Searching the RPC answer for secrets could not fail, since the log never holds one. | The step plants one. |
| U-4 | "Refused lists it alone" depends on the run's other traffic. | Reworded. |
| U-5 | "After the Process paragraph" in the guide. | A new heading after `### The Process section`. |

## Minor

The `inference` field list and byte range, 24,966 for 24,960, the timings with the hide pass, and a note that a read during a cut can repeat or miss an event. All applied.

## The picks

- P-1 stands, with the bounded read of M-1.
- P-2 stands, with W-2. The draft's "under an hour on a team's gateway" was a guess, and the plan now gives the arithmetic at a stated rate.
- P-3 stands. No existing test breaks: every tail test writes lines without `ts` and `evt`.
- P-4 stands. The binary sets a claim in the session token when the tag is set, and Claude Code then sends a tag with each request.

## Not checked by the audit

The search for the thirteen secret values, whose values were not kept. Anthropic's pages on `billing_group_tag`. Linux. The page in a browser.
