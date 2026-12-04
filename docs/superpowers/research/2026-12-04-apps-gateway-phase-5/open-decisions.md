# The open decisions of F-GATEWAY-108 to 112

Researched on 2026-12-04 UTC at `main` `61cf8342`, on the owner's word. Each of the five rows holds work that waits for a later phase, and four of them also hold a question for the owner. This note takes the questions only.

**Decided, 2026-12-04 UTC.** The owner accepted all five recommendations as written ("Accept all five"). Each "Recommended" below is therefore the decision. Q-1, Q-2 and Q-4 are written into Tasks 2.1, 2.2, 2.3 and 4.1 of the phase 5 plan. Q-3 waits for the Apps gateway UI batch. Q-5 is a stated limit. The rest of this note is as it was when he decided.

**Was any of them decided before?** No. The five sessions that mention these rows (2026-12-03 06:35 UTC to 2026-12-04 05:55 UTC) hold 34 messages from the owner, and none answers one of these questions. "Fold it in" (2026-12-03 17:38 UTC) answered a different question of PR 268, the order of the create's writes. The register's rows read open, and "Decisions in force" in the program names none of them.

**How each fact is known.** "Read" is the code at `61cf8342`. "Seen" is the proof of phase 4a on `claude` 2.1.335 ([`proof.md`](../2026-12-03-apps-gateway-phase-4a/proof.md)). "Inferred" is marked. No test was run and no gateway was started for this note.

**Audit, 2026-12-04 UTC.** A reviewer on another model read this note against the code and tried to prove it wrong. It confirmed the facts of all five questions and found one wrong fact, two missed cases, one hole in a recommendation and two smaller options. The author rechecked each against the code and applied all of them. They changed the recommendations of Q-3, Q-4 and Q-5, and widened Q-1 and Q-2. Each is marked "from the audit" below.

| # | Row | The question | Recommended | Where it would be built |
|---|---|---|---|---|
| Q-1 | F-GATEWAY-108 | A stored `binaryPath` that is gone: start another `claude`, or refuse? | Keep the fall back, and say so: every start's event names the `claude` it started, and the one that was not found when there is one. | Phase 5 PR 2, Task 2.1, which changes this code already. |
| Q-2 | F-GATEWAY-109 | What the page shows when no supervisor in this process runs the gateway. | "Running, and no LLM Router is watching it", read from the ownership marker by one function that both places call. | The read in phase 5 PR 2, Task 2.2. The words in PR 4. |
| Q-3 | F-GATEWAY-110 | Does the API Keys page warn before a gateway's key is deleted? | Go further than a warning: the row names the gateway, has no Remove, and its Edit cannot clear "Trusted forwarder" or set an expiry. | The Apps gateway UI batch (B7), not phase 5. |
| Q-4 | F-GATEWAY-112 | A discarded draft's number is used again. | Leave the numbering. Write a hash of the stored document into every publish and rollback event. | Phase 5 PR 2, Task 2.3, which writes that event. |
| Q-5 | F-GATEWAY-112 | Should an admin key's reference name its gateway? | No. State it as a limit. If the owner wants one rule for both kinds of secret, it is cheapest before the next release. | The register. |

F-GATEWAY-111 holds no question. Its items wait for the UI batch and for phase 6.

## Q-1: a `binaryPath` that is gone

**What happens today (read).** `findAppsGatewayBinary` (`supervisor/gateway-process.ts:60-67`) answers the record's `binaryPath` when it is an executable file. When it is not, it answers the first `claude` on `PATH` and then in `~/.local/bin`, and says nothing. The create refuses a named path that is not executable (`plans/completed/2026-12-03-apps-gateway-phase-4a.md`, "PR 4", fourth bullet), so the two acts disagree.

**What makes this matter.**

- A path can vanish without the operator doing anything. On this machine `~/.local/bin/claude` is a link to `~/.local/share/claude/versions/2.1.336`, and that folder holds two versions. An operator who names a file under `versions/` loses it when the updater removes it. Inferred: that the updater removes old versions was not checked against Anthropic's pages.
- Nothing can repair the record. No RPC and no page changes `binaryPath`. Read, and from the audit, by its writers: the create is the only one (`create.ts:229-237`), the quit setting copies the field as it is (`config.ts:530`), and the general save writes back the stored list (`config.ts:1098`). A refusal would leave the gateway down until the file is put back, or until the gateway is removed and created again, which loses its versions and events.
- Nothing reports the fall back today (from the audit). A start's event says "Running, pid N." (`supervisor.ts:297`), and the path shows only in `ps`.
- When the named path is gone and no `claude` is on `PATH` either, the start says "No claude command was found, on PATH or in ~/.local/bin." (`supervisor.ts:251`). It never names the path that went missing (from the audit).
- Phase 5 records the binary's version on a version (`binary_version`, not yet written) and its preflight reads `--version`. A fall back nobody sees makes that record wrong about which binary was asked for.

**Options.**

| | Option | For | Against |
|---|---|---|---|
| A | Refuse the start: "The claude at `<path>` was not found." | The operator named a binary and gets that one or nothing. Matches the create. | The gateway stays down after an update of `claude`, and no act repairs the record. |
| B | Keep the fall back and say so. | The gateway comes back. The event and the page say which binary runs and which was missing. | A gateway can run on a `claude` the operator did not pick. |
| C | Leave it as it is. | No work. | The swap is silent. |

**Recommended: B.** A gateway that stays down for a team is the worse failure, and A has no repair until a page can change the path. If a later phase adds that edit, A can be chosen then.

**If accepted.** Every start and restart event names the binary it started, which needs no flag for a fall back (from the audit). When the record names a path that was not used, the event and the refusal at `supervisor.ts:251` name that path too. Tests: a record whose `binaryPath` is missing starts on the `PATH` binary and the event names both paths; with no `claude` anywhere the refusal names the missing path.

## Q-2: no supervisor in this process

**What happens today (read and seen).** `appsGatewayProcessSnapshot` (`supervisor/registry.ts:139-146`) has three answers with no supervisor here: `unsupported` on Windows, `owned-elsewhere` when the ownership row's owner is alive, and otherwise `stopped`, with `since` set to the time of the read. It never looks at the gateway's own pid, which the same row holds (`ownership.ts:4`, `gatewayPid` and `gatewayStart`). The proof saw the result: a server started with `--no-gateway`, and an LLM Router opened after another had quit and left its gateway running, both read "Stopped." with Start, Stop and Remove enabled over a gateway that answered.

**What makes this matter.**

- It is wrong on the default path of a server. A server leaves its gateways running at quit (O-7, P-9 of phase 4a). Each start adopts them, so the window is short there, but `--no-gateway` shows it for as long as the server runs.
- Phase 5 leans on this reading. The publish refuses a stopped gateway with "Start the gateway to publish." (P-7). The act reads the state after its own claim, so the rule holds. The page does not: the Config section of PR 4 would tell an operator to start a gateway that is running.
- The buttons do the right thing already (read, and traced by the audit: `supervisor.ts:315-321, 368-372`, `registry.ts:177`). Start adopts the gateway. Stop and Remove claim it and end it. Only the words and `since` are wrong.
- The marker outlives the owner. A stop that leaves the gateway running, and the quit, never release the row (`supervisor.ts:358-366`, `registry.ts:116`), so the gateway's pid and start time are there to read.
- There is a second path to the same false "Stopped" (from the audit, rechecked). A supervisor in this process whose start was refused as owned elsewhere reads the row at each snapshot and answers `stopped` once that owner is gone (`supervisor.ts:406-412`), whether or not the owner left its gateway running. A fix in the registry alone leaves this one wrong.

**Options.**

| | Option | For | Against |
|---|---|---|---|
| A | Read the marker, in one function that the registry and a refused supervisor both call. When it names a process that `isGatewayProcess` accepts (the pid, its start time and this gateway's config file on its command line, `process-identity.ts:70-73`), answer `running` with its pid and a flag that no LLM Router is watching it. A recycled pid then never reads as running. The page says: "Running as process N. No LLM Router is watching it, so it is not restarted if it exits. Start takes it over." | True, cheap, no claim taken, and the same trust rule PR 2 writes for a start (the marker names the pid, and after PR 2 the active version). | One optional field on the process type and one sentence. Each such read runs `ps` once on macOS, on a page that polls. |
| B | Answer plain `running`. | Smaller. | Hides that nothing restarts it. |
| C | Leave it, and say so in the guide. | No work. | The page states something false, and PR 4 builds on it. |

**Recommended: A.** A process on the config path that the marker does not name still reads as stopped. That case is a kill between a spawn and the pid's write, and the next start ends that process by PR 2's rule.

**If accepted.** The read goes into PR 2's Task 2.2, beside the marker's new fields. The sentence goes into PR 4's words. Tests: a marker that names a live gateway and a dead owner reads running and unwatched, from the registry and from a refused supervisor; a marker that names a dead process, or a live process that is not this gateway, reads stopped.

## Q-3: deleting the key a gateway forwards with

**What happens today (read and seen).** The API Keys page removes any key on one click and asks nothing (`components/api-keys.tsx:121`, `App.tsx:1248-1256`). The key the create makes for a gateway whose upstream is LLM Router is listed there as "Apps gateway `<name>`" with the line "Trusted forwarder". The proof deleted it: the next request through the gateway got 401, and the next start ended "Crashed. The API key this gateway forwards with was deleted."

**What makes this matter.**

- Nothing makes the key again (read: `forwarderKeyId` is written only by the create, and the key's value is stored nowhere else). The repair is to remove the gateway and create it again, which loses its versions and its events. After phase 5 that is a larger loss than it was when the row was written.
- The Edit dialog can harm the gateway without a delete (from the audit, read and not run). An expiry refuses the key once the date passes (`api-key-authorizer.ts:260-262`). Clearing "Trusted forwarder" does not stop requests: LLM Router then drops the person's e-mail and id from them (`gateway/http/io.ts:30-33`), so the gateway's traffic loses who sent it. A limit set there throttles everyone behind the gateway, which an operator may want.
- A profile's key has the same one click, but a profile is repaired by saving it again.

**Options.**

| | Option | For | Against |
|---|---|---|---|
| A | The row says which gateway uses the key, and Remove asks: "The gateway `<name>` forwards with this key. Without it the gateway's requests are refused, and the gateway must be removed and created again." | The page has both lists already. Covers the click that does the harm. | The web RPC and a hand edit can still remove the key. Edit is not covered. |
| A2 | The row says which gateway uses the key and has no Remove: "Remove the gateway to remove this key." Its Edit keeps the name and the limits, and cannot clear "Trusted forwarder" or set an expiry. From the audit, which asked for the whole row read-only. | About the cost of A, no dialog to build, and it covers Edit. | Same as A: the web RPC and a hand edit can still change the key. |
| B | A or A2, and the core refuses to save a key list that drops a key a gateway names. | Covers every caller. | A change to the API-key save path, which every key edit uses. |
| C | A way to make a new forwarding key for a gateway. | Repairs it, whatever removed the key. | A new act, its RPC and its tests. |
| D | Leave it, and keep the guide's sentence. | No work. | One click, no warning, and no way back. |

**Recommended: A2, in the Apps gateway UI batch.** A key with one owner should be removed with its owner, and a missing button needs no confirmation dialog. The limits stay editable because throttling a gateway is a fair thing to want. C is the real repair and belongs in the register as its own row if the owner wants it. None of this is needed for phase 5.

## Q-4: a discarded draft's number is used again

**What happens today (read).** A new draft takes `MAX(number) + 1` over the gateway's stored versions (`config-repository.ts:272`). Discarding a draft deletes its row (`:281-289`), and copying a version into the draft deletes the old draft first (`:271`). The next draft takes the same number. The reviewer of PR 270 saw the consequence for PR 2: an event could name version N for two documents, and proposed numbering above the highest event as well.

**What the proposal misses.** A draft is edited in place, so its number never named one document. By the plan's own steps, an outage at the trial or at the swap writes an event for version N and returns the candidate to a draft ("The publish", steps 7 to 9). The operator then edits that draft and publishes it: a second event for version N, with other bytes, and no discard anywhere. Numbering above the highest event does not change that.

**Options.**

| | Option | For | Against |
|---|---|---|---|
| A | Leave the numbering. Write a hash of the stored document (`document_json`) into the `detail` of every publish and rollback event. | The event says exactly what was tried, for the discard and for the edit. One field, in the code PR 2 writes anyway. Numbers stay without gaps. | A reader must compare hashes to tell two tries of one number apart. |
| A0 | As A, with the version's own `sha256`. | No new hash. | From the audit: `sha256` is the hash of the rendered file (`document.ts:165`), which holds `${VAR}` names and no drain time. Two tries that differ only in `drainSeconds` or in a secret's value carry the same `sha256` ("The data shape", "The same bytes"). |
| A1 | As A, with the draft's `updatedAt` as the publisher loaded it. From the audit. | Already in hand at step 1. | It tells two tries apart and cannot say that two tries were the same document, because the return to a draft writes a new time. |
| B | Never reuse a number (number above the highest event, or a counter). | Fixes the discard. | Does not fix the edit in place. Leaves gaps the page must explain. |
| C | A new number for every save of a draft. | A number names one document. | Numbers run away with every keystroke-save, and "version 7" stops meaning anything to an operator. |

**Recommended: A.** Once a version leaves `draft` for good (`active`, `superseded`, `failed`), its document is never changed and its row is never deleted, so its number does name one document from then on. Only a draft's number is provisional, and the hash covers that. The audit looked for another place where a number is an identity and found none that a reused number breaks: PR 2's marker is compared with the active number only, and failure lines live on the failed row.

**If accepted.** Task 2.3's event carries the hash of the stored document in `detail`. Tests: two publishes of one number that differ only in `drainSeconds` write two different hashes, and two publishes of an unchanged draft write the same one. The page of PR 4 can show the first 8 characters beside a failed or outage event.

## Q-5: should an admin key's reference name its gateway?

**What happens today (read).** A config secret names its gateway: `apps-gateway-secret:<gatewayId>:<name>-<16 hex>`, and a version is refused unless every reference carries its own gateway's prefix (`supervisor/versions.ts:27-57`). An admin key does not: `apps-gateway-admin-key:<uuid>` (`config.ts:560`). The read takes any reference with that prefix (`config.ts:583-586`), and a remove or a clear deletes it (`config.ts:510, 596, 643-647`). So a record that named another gateway's reference would send that gateway's key to its own address, and removing it would delete the other gateway's key.

**How a record could come to name another's reference (read).** Only by an edit of `config.sqlite` by hand. No RPC takes a reference from its caller: the general config save writes back the stored list (`config.ts:378, 1098`), and the four writers of the list (add, remove, the quit setting, the admin key) build the reference themselves. Someone who can edit the file can read every secret in it. This is a guard against a damaged or hand-edited file, not against a caller.

**The cost of changing it, and when.** The prefixed form was first written by PR 257 (`2bd31e8e`, 2026-12-02), not by PR 270 as this note first said (from the audit, run: `git show 2bd31e8e`). No tag contains it. Builds 9.3.0 to 9.4.0 wrote a bare UUID, and PR 270 clears those once. Changing the form before the next release costs no second migration. After the release it costs one.

**Options.**

| | Option | For | Against |
|---|---|---|---|
| A | Write `apps-gateway-admin-key:<gatewayId>:<uuid>`, and read or delete a reference only when it carries the record's own id. | One rule for both kinds of secret. No migration if done before the release. | A small change in `config.ts` and its tests, for a case only a hand edit reaches. |
| B | Leave it, as a stated limit. | No work. | The two kinds of reference follow different rules, and the change costs a migration later. |

**Recommended: B.** This note first recommended A. The audit confirmed that no RPC and no config save takes a reference from its caller, on the Electron and the web side (`admin-key.ts:6-15`, `create.ts:229-237`), and recommended B. The author agrees: the case needs a hand edit of a file whose reader already holds every secret, so A buys a tidier rule and no safety. If the owner wants the one rule anyway, A before the next release is the cheap moment.

## What this note did not check

- Whether Anthropic's updater removes old versions of `claude`, and after how long (Q-1).
- What clearing "Trusted forwarder" or setting an expiry on a gateway's key does was read in the code and not run (Q-3).
- The bodies of the Electron and web handlers of the admin key were not read line by line. The audit relied on the signature of the one function they call (Q-5).
- Nothing was run. The proof's observations are from 2026-12-03 UTC on `claude` 2.1.335.
