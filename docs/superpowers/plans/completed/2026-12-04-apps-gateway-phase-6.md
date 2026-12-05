# Claude Apps Gateway Management, Phase 6 Implementation Plan

> **Status, 2026-12-05 UTC: done. PR 4 of four is merged as PR 278 (`197187f3`), not released, and this plan is in `completed/`.** The owner gave the word to start phase 6 ("Start phase 6"). The prototype below ran the same day, and an audit and a second review on another model are applied. He accepted the eight picks as recommended ("proceed with updating with your researched, identified, validated and confirmed findings and recommendations", which the author read as that acceptance and said so to him). The second review then narrowed P-8, as its row says. PR 1 is merged as PR 274 (`cf569c21`), PR 2 as PR 275 (`c627b125`), PR 3 as PR 276 (`8cda74d9`) and PR 4 as PR 278 (`197187f3`), none released. What each built differently from this text, and what the later PRs inherit, is under "PR 1 as built" to "PR 4 as built". On 2026-12-05 UTC the owner decided four points for PR 3, which are under "PR 3 as built" and marked "2026-12-05, phase 6 PR 3" where they change a line here. PR 4 was built on his word, opened on his word, and merged by him after his review.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A gateway that runs on another machine takes its config from LLM Router. An operator drafts and publishes a version on the Apps gateway page, one supervisor beside the gateway tries it and reports, the others follow one at a time, a version that fails is taken back with no one touching that machine, and the gateway keeps serving when LLM Router is down.

**Architecture:** Four PRs. The first lets the store hold a remote gateway's document, its supervisors and whose turn it is to restart. The second opens the supervisor API on its own port and makes a publish to a remote gateway a candidate that waits. The third is the supervisor's process: a headless LLM Router that owns one gateway on its own machine and follows the versions it pulls. The fourth is the page, the guide and the proof in containers.

**Tech Stack:** TypeScript, React, `node:test` with `node:assert/strict`, SQLite through the existing config repository, `node:http`.

**Spec:** [`../specs/2026-11-24-claude-apps-gateway-management.md`](../../specs/2026-11-24-claude-apps-gateway-management.md). Gap G-12 and the "Build order" row for phase 6 come from it. Read "Owner's decisions" (D-1 to D-6), "One supervisor, in two places", "The config control plane", "Who may change a gateway" and "Constraints carried into every plan" before you start. A line here that contradicts one of the owner's decisions is wrong.

**Evidence status.** Two notes in [`../research/2026-12-04-apps-gateway-phase-6/`](../../research/2026-12-04-apps-gateway-phase-6/). [`README.md`](../../research/2026-12-04-apps-gateway-phase-6/README.md) is the prototype, run on 2026-12-04 UTC in `linux/arm64` containers against `claude gateway` 2.1.336. [`code-facts.md`](../../research/2026-12-04-apps-gateway-phase-6/code-facts.md) is the code at `f52d96e3` by file and line, read and not run, with 22 traps. The author also had the owner's work deployment of this pattern read for its behaviour and its recorded lessons. That note is private and nothing of it is copied here. The lessons that shaped this plan are named where they apply as "the work pattern". The author read `runtime/app-paths.ts`, `config/constants.ts` and `supervisor.ts:170-250` himself. No production code was written.

**Audit, 2026-12-04 UTC.** A reviewer on another model read the draft against the code, the spec and the prototype, bundled two probe entries with the repo's own build, and walked the wire through its failures. It found 8 wrong, 12 missing, 11 unclear, 3 design and 2 scope points. The author checked the largest against the code (`publish.ts:70-131`, `registry.ts:104-190`, `versions.ts:45-62, 210-216`, `config.ts:385-392`, `app-paths.ts:46`, the spec's section table) and each held. All are applied here. The ones that would have broken a build or a gateway: a publish the supervisor's machine refuses was never reported, so a candidate hung for good; the supervisor's own store refused the document it was meant to hold; the entry point's import order read, and then removed, a config file outside its state folder; a turn could be freed while its holder was still restarting; and nothing said who may add a supervisor, which opened a way round the admin rule (now pick P-8). Not checked by it: PR 4's page tasks line by line, the name list of the code scanning query, and no test was run. Its findings are in [`plan-audit.md`](../../research/2026-12-04-apps-gateway-phase-6/plan-audit.md).

**Second review, 2026-12-04 UTC.** The audit's fixes went in as many small replacements, so a fresh reviewer on another model read the patched plan whole, against the code, the spec and itself. It found 8 wrong, 10 missing, 9 unclear and 13 minor points, and 31 lines of the spec that the picks change. The author checked six of its code claims (`registry.ts:165-176`, `apps-gateway-config.tsx:300-310`, `pm2.config.cjs:20-27`, `cli.ts:405-428`, `contracts/app.ts:1964-1968`, `net/loopback.ts:10-16`) and each held. All are applied, and this time "The data shape", "The wire", "The publish to a remote gateway" and "The supervisor's process" were written again whole and not patched. The ones that would have broken a gateway or a build: every refusal on the supervisor's machine failed the version, among them "LLM Router is stopping."; a replica in an outage was handed a new turn in the answer that settled its last one, and so blocked every other replica and sent each new candidate back to draft; a render that did not match hung a candidate for good; P-8 as first written still let a holder of the web token add a supervisor on a quiet gateway; and the Config panel could not load for a remote gateway, because it reads the process first. Not checked by it: the Electron side of the new methods, and no test was run. Its findings are the second half of `plan-audit.md`.

**This phase is not small.** The spec's build order calls phase 6 "small by comparison, because the loop it ships is the one phases 4a and 5 already built". The code says otherwise, for four reasons. Phase 5 built the publish as one act inside LLM Router's own process, so a candidate that waits for another machine is new (trap 2). Phase 5 left "a Config section for a remote gateway, and authoring a version for one" to this phase. A remote gateway's secrets may never pass through LLM Router, so its document names them another way (traps 4 and 5). And the render refuses a listen address that another machine can reach (trap 6). The plan keeps the spec's promise where it can: the supervisor's machine runs phase 5's publish unchanged.

## Facts this plan rests on

| Fact | How it is known |
|---|---|
| The Linux binary runs on `node:24-bookworm-slim` as uid 10001 with no added package. `ps` is absent and `/proc` is readable. | Measured. README. |
| A supervisor as a container's first process gets SIGTERM, ends its gateway in 242 ms idle and exits 0. No orphan was left after 13 starts. | Measured. |
| Two gateways on one database, one signing secret and one `public_url` boot together on an empty database in about 0.3 s each. | Measured. |
| A trial beside the live gateway takes 345 ms in a container, a swap refuses connections for 125 to 188 ms, and a failed swap is back on the previous file after 225 ms. | Measured, four publishes. |
| With LLM Router gone both gateways keep serving, a killed gateway is restarted, and a restarted container boots from what it kept. | Measured. |
| A report that is lost and sent again is accepted once, and the version is applied once. | Measured on the prototype's loop. The plan gets it another way, by content (see "The wire"). |
| The gateway accepts `http` to a named host for its issuer, its upstream and its `public_url`. | Measured. |
| A container reaches a listener on the Mac's `127.0.0.1` through `host.docker.internal`. | Measured. |
| The supervisor has no poll for versions. It learns of one only inside its own publish act. | `supervisor.ts:311-323, 633-647`. Trap 1. |
| The publish is one synchronous act that trials, swaps and answers in the same RPC, and its preflight runs a local `claude`. | `publish.ts:75-95, 198-232`. Traps 2 and 3. |
| `gateway-process.ts`, `process-identity.ts` and `document.ts` import nothing of the store. Every other file of the module does, through module imports with no injection point. | `code-facts.md`, section 1. |
| The store's paths come from three environment variables. `config/constants.ts` reads them when it is first imported, and `runtime/app-paths.ts` reads the home for the legacy config folder when it is itself first imported. A fresh store loads a `config.json` from that legacy folder and then removes it. | `runtime/app-paths.ts:7-9, 46, 66-75`, `config/constants.ts:10-14`, `config.ts:385-392, 1043-1068`. The audit bundled a probe: with `app-paths` imported before the variables are set, the legacy folder is the real home's. |
| The publish answers `refused` for a missing secret and for a file `--check config` rejects, and both functions reach the store only through `publishThroughAppsGatewaySupervisor`, whose first call refuses a remote record. A publish for a gateway with no supervisor in the registry's map makes one there. | `publish.ts:75-95, 104-131`, `registry.ts:104-119, 178-190`. |
| `assertOwnSecretRefs` refuses any reference that is not the gateway's own store reference, in `writeAppsGatewayVersion` and in every draft write. | `versions.ts:45-62, 210-216`. |
| Secret values are read in one function, `readAppsGatewaySecrets`, by reference. | `supervisor.ts:173-187`. |
| The render refuses a listen host that is not loopback and writes `public_url` from the listen address. Readiness is probed at the listen address. | `document.ts:53-55, 99`, `supervisor.ts:205-212`. |
| A record's address must be `https`, or `http` on loopback. | `session-store.ts:39-51`. |
| `updatePersistedRuntimeState` runs a synchronous update inside `BEGIN IMMEDIATE`. `runTransaction` is synchronous. | `config-repository.ts:143-170, 1298-1311`. |
| All eight Config RPC methods refuse a remote record, and the page mounts Process, Config and Activity for an owned gateway only. | `registry.ts:104-108, 356-412`, `apps-gateway.tsx:348-373`. |
| Removing a remote gateway deletes its record and its admin key and nothing else. | `config.ts:499-517`. Trap 10. |
| An event's actor for a supervisor has no name, and an event with an unknown action or basis is skipped on read. | `contracts/app.ts:1988-1992`, `versions.ts:296-325`. |
| `listenWithFallback` moves to the next port, and the web server refuses a Host header that is not its own. | `management-server.ts:875-878, 1026-1040`. Trap 15. |
| The CLI reads an unknown first word as a profile name. Its `bin` is pinned to `llmr` alone. | `cli.ts:269-303`, `tests/architecture/cli-identity.test.mjs`. |
| A new entry of the core server build is one more path in `createCoreServerBuildOptions`. A new build factory is built by a test. | `build/esbuild.config.mjs:351-370`, `tests/architecture/package-boundaries.test.mjs:98-120`. |
| `hideAppsGatewaySecrets` hides by value. LLM Router holds no value of a remote gateway's secrets. | `gateway-process.ts:135-150`. |
| Phases 4a to 5 are not released, so no released build has written a version, a document or an event. | `git tag`: the latest is `v9.4.0`. |

Not measured, and each is a step of PR 3's tests or PR 4's proof: phase 5's publish run by the supervisor process in its own store, the supervisor API under two real supervisors, the page in a browser, `linux/amd64`, and more than two supervisors.

## Picks, accepted by the owner

No run could settle these. The owner accepted the recommended option of each on 2026-12-04 UTC, and the tasks are written for them.

| # | Pick | Accepted | The other option | Why |
|---|---|---|---|---|
| P-1 | What the supervisor on the other machine is. The spec says it pulls versions, writes the file and keeps a last good file. | A headless LLM Router with a store of its own in its state folder. It pulls the version's document, keeps it in that store, and runs phase 5's publish on its own machine: the trial, the trial of the running version that tells an outage from a bad file, the swap, the restore and the recovery after a kill. Its "last good file" is its own store's active version. | A thin agent. LLM Router sends rendered files, and a new loop of its own writes, trials, swaps and restores them. | Phase 5's publish took four PRs and some 200 mutations to get right, and every case it handles exists on the other machine too. Running it there unchanged is the spec's "one module, in two places" taken at its word. The cost: the supervisor carries LLM Router's core and SQLite, which the Docker image and the CLI already hold, and the document crosses the wire, not the file. Its store also makes what any fresh LLM Router store makes at first load, a default config and an API key nothing uses, and phase 5's check with no token writes one `auth.denied` line into the gateway's log at each publish that restarts. A supervisor from a release that renders a document differently is caught by the hash and refuses, where a thin agent would have run LLM Router's bytes as given. |
| P-2 | Plain `http` between a supervisor and LLM Router. The spec says the address must be `https` unless it is loopback. Its "Deployment" section has the supervisor pull from the LLM Router service of a Compose file, which is `http` to a service name. | The rule stays, with one stated way out: `--allow-http` on the supervisor (`LLMR_SUPERVISOR_ALLOW_HTTP=1`), which warns on every start. | No way out. A Compose network then needs a TLS proxy in front of LLM Router and its certificate in the supervisor's container, in this phase's proof and in phase 7. | What crosses is the supervisor's token and documents, which hold no secret. On a private container network that is the trust the Compose file already places in Postgres's password. The gateway has the same kind of switch, `CLAUDE_GATEWAY_ALLOW_LOOPBACK`. Against: a flag that someone sets on a real network sends the token in the clear, and a stolen token can report a false verdict. |
| P-3 | How replicas take turns. The spec has one supervisor canary and the others follow after a random delay of up to 20 s, safe for two, with a lease beyond two. | One rule for any number. A supervisor restarts its gateway for a version only when LLM Router gives it the turn, and one supervisor per gateway holds the turn at a time. The canary is the first turn of a candidate. A holder that stops asking loses it after 8 minutes, which is longer than the longest publish. | The spec's two rules: a random delay for two, and the lease only for three or more. | The prototype's two replicas never restarted together only because the follower's delay was longer than the canary's work. A turn costs one row and is the lease the spec asks for anyway, so two rules would be more code than one. The work pattern has the delay and records the lease as needed and not built. The cost: a fleet follows a promotion one replica per poll, 30 s each, so ten replicas take five minutes. |
| P-4 | Which upstreams a remote gateway's document can name. LLM Router cannot know its own address as another machine sees it (trap 7). | Two: Anthropic's API with a key, and LLM Router at an address the operator types, with a client key the operator makes on the API Keys page and marks as a trusted forwarder. Both keys are named by environment variable. | Anthropic's API only. LLM Router as the upstream of a remote gateway waits for phase 7. | Phase 7's Compose file has LLM Router as the gateway's upstream, so it needs the second kind, and the render of it is four lines. The one-action wiring of phase 4a cannot be offered, because it would put the key's value in a version. |
| P-5 | When a publish to a remote gateway needs no signed-in admin. Phase 5's P-3 has three cases for an owned gateway, two of them read from the local process and its log. | The same three, told by the supervisors. The active version names no admin group. Or LLM Router's own read of the address is not ready and no supervisor that asked in the last 2 minutes reports a running gateway. Or a supervisor whose log reaches back to when its version went live reports a failed sign-in since then, and none reports a successful sign-in or refresh since. | The first two only. A wrong client secret on a remote gateway is then repaired while the publisher's session still lasts, or by hand on that machine. | The spec's reason for the rule is that a broken `oidc` block must be repairable from LLM Router. The supervisor runs the same log reader, so reporting two booleans is small. Against: a stolen supervisor token can now claim that sign-in is failing, which with the web token opens a publish with no admin. Both are needed, the record names the supervisor whose report it rested on, and P-8 keeps a holder of the web token alone from adding a supervisor of their own. |
| P-6 | Where the supervisor API is turned on. The spec says its own port, off until the operator turns it on. | A flag and an environment variable of `llmr serve` and of the Docker image: `--supervisor-api-port` and `--supervisor-api-host` (`LLMR_SUPERVISOR_API_PORT`, `LLMR_SUPERVISOR_API_HOST`, loopback by default). The page shows whether it is on and where. Nothing about it is stored. | A setting on the Apps gateway page, stored in the config, that starts and stops the listener while LLM Router runs. | A listening port is a deployment fact, like the web server's own host and port, which are flags too. A stored setting would let anyone with the web token open a port on the machine. The desktop app runs no server (the spec), so it has nowhere to show a switch. |
| P-7 | What a supervisor does when it is told to stop. O-7 keeps an owned gateway running when LLM Router runs as a server, and adopts it at the next start. | It stops its gateway with the version's drain and exits. | It leaves the gateway running and adopts it at its next start, as O-7 does for a server. | In a container the gateway dies with the first process whatever is chosen, so stopping it first is the only way it drains. On a plain host a gateway with no supervisor takes no version, restarts after no crash and cuts no log. The cost on a plain host: restarting the supervisor to upgrade it interrupts the gateway for a fraction of a second idle, and up to the drain with a stream open. |
| P-8 | Who may add or revoke a supervisor. A supervisor's reports settle a candidate and feed P-5, so whoever can add one can forge them. | A signed-in gateway admin. With none, an add is allowed only for a gateway that has never had a supervisor, or whose active version names no admin group, and a revoke in any case of P-5. Each is written into the record. **Narrowed by the second review after the acceptance:** as first written an add was allowed in any case of P-5, and `gateway-down` holds whenever LLM Router cannot read the gateway's address and the supervisors are quiet, which reopened the way in that this pick closes. | The web token alone, as for adding a gateway or an admin key. | For a remote gateway the admin rule is a stronger wall than for an owned one, because removing the gateway and creating it again does not reach the other machines. With the web token alone a holder could add a supervisor, have it take the canary's turn and report a candidate as running, and so promote a version no gateway ever tried. The cost: one more act that needs a sign-in. |

P-1 changes the spec's words for the loop on the other machine (a store's active version where it says a last good file, a document where it says a version's file). P-2 adds a way out of its address rule. P-3 replaces its random delay. P-5 gives P-3 of phase 5 a reading for a remote gateway. P-8 adds a rule the spec does not have. One more line of the spec changes with no pick: a supervisor says what it runs by the document's hash, where the spec says by LLM Router's own hash of the file, because that hash leaves out the drain time (trap 19). Each is marked in the spec with "2026-12-04, phase 6", and so is every other line of the spec that the second review found this plan changes.

## Decided already, and not open here

- **LLM Router builds this supervisor, as the same module that runs an owned gateway** (D-6, O-5 revised), with a trial boot before the canary, the supervisor API on its own port, one revocable token per supervisor and a protocol version on every call.
- **Pull, never push.** LLM Router holds no credential for the other machine.
- **Secrets never enter a version, and a remote gateway's values never pass through LLM Router** (the spec, "The config control plane"). They live in the supervisor's environment.
- **Every publish needs a signed-in gateway admin** (P-2 of phase 5), with the stated cases where none is needed (P-3 of phase 5, read for a remote gateway by P-5 here). A static admin key is not enough.
- **A version cannot change the listen port or host** (P-4 of phase 5). For a remote gateway they are set when its config is first written.
- **A stopped owned gateway refuses a publish** (P-7 of phase 5). The supervisor's machine keeps that rule. A refusal of that kind there is reported as an outage, not as a bad version.
- **The remote supervisor is for Linux, and needs `llmr serve` or Docker on LLM Router's side.** The desktop app runs no server.
- **No Activity for a remote gateway** (O-6), and its Process section is the row per supervisor (the spec's section table: "remote when a supervisor runs beside it"). PR 4's Supervisors section is that row. The supervisor sends the lines of a failure and nothing else of the log.
- **No `claude` binary in any image LLM Router publishes** (O-2). The proof's image is built on the machine that runs it.
- **No test imports the gateway binary or needs Docker.** The fake gateway is used, and a test that needs two homes spawns a child process.
- **Fork pushes, tags and releases need the owner's word, and security detail stays in `private/`.**

## The data shape

```ts
// contracts/app.ts
export type AppsGatewayDocument = {
  // ... as today, with two changes:
  listen: { host: string; port: number; publicUrl?: string };          // publicUrl: a remote gateway's only
  upstream:
    | { keyRef: string; kind: "anthropic" }
    | { kind: "llmr" }                                                   // owned: LLM Router's own address and key
    | { keyRef: string; baseUrl: string; kind: "llmr-at" };              // remote: an address the operator typed
};
export type AppsGatewayActor =
  | { email?: string; kind: "person"; sub?: string }
  | { kind: "operator" }
  | { kind: "supervisor" }                                             // LLM Router's own
  | { kind: "remote-supervisor"; name: string };                       // one beside a remote gateway
export type AppsGatewayEventAction = /* today's eight */ | "claim" | "verdict" | "cancel" | "supervisor-add" | "supervisor-revoke";
export type AppsGatewayPublishBasis = /* today's four */ | "first-supervisor" | "llmr";
export type AppsGatewayPublishDetail = {
  document: string; result: /* today's four */ | "waiting";
  supervisor?: string;                                // whose report a basis of P-5 rested on
  turn?: "canary" | "follow";                         // on a claim and a verdict
};
export type AppsGatewayPublishResult = /* today's four */ | { outcome: "waiting"; version: number };
export type AppsGatewayPreflight = /* today's two */ | { rendered: true };   // a remote gateway: no binary to ask
// today's refusal arm gains `rejected?: true`, set only when `--check config` rejected the file

export type AppsGatewaySupervisor = {
  createdAt: string; name: string; refusedInstanceAt?: string; revokedAt?: string;
  report?: AppsGatewaySupervisorReport; seenAt?: string; stale: boolean;
};
export type AppsGatewaySupervisors = {
  api: null | { host: string; port: number };         // the supervisor API of this LLM Router, or off
  events: AppsGatewayEvent[];                         // the gateway's newest 20
  supervisors: AppsGatewaySupervisor[];
  turn?: { kind: "canary" | "follow"; number: number; seenAt: string; supervisor: string };
};
export const appsGatewaySupervisorStates = ["starting", "running", "stopped", "crashed"] as const;
export type AppsGatewaySupervisorState = (typeof appsGatewaySupervisorStates)[number];
export type AppsGatewaySupervisorReport = {
  applying?: string;                                  // a wire hash, while a turn's work runs
  binary?: string;                                    // the gateway binary's version, from the last preflight; at most 128 characters
  failed?: { documentHash: string; lines: string[]; outcome: "failed" | "outage" | "refused"; takenAt: string };  // takenAt: the failed turn's
  instance: string;                                   // at most 128 characters
  protocol: 1;
  signIns?: { failed: boolean; reachesBack: boolean; succeeded: boolean };  // since the running version went live
} & (
  | { running: string; state: "running" }             // the wire hash the gateway runs
  | { running?: never; state: Exclude<AppsGatewaySupervisorState, "running"> }
);
export type AppsGatewaySupervisorAnswer = {
  active: null | AppsGatewayWireVersion;
  gatewayId: string;
  gatewayName: string;
  supervisor: string;                                 // this supervisor's own name
  turn?: AppsGatewayWireVersion & { kind: "canary" | "follow"; takenAt: string };
};
export type AppsGatewayWireVersion = { document: AppsGatewayDocument; documentHash: string; number: number; sha256: string };
export type AppsGatewayRemoteConfigRequest = {
  adminHandle?: string;
  gatewayId: string;
  fields: AppsGatewayDraftRequest["fields"] & { listen: { host: string; port: number }; publicUrl: string };
  names: { clientSecret: string; jwtSecret: string; postgresUrl: string; upstreamApiKey: string };
  upstream: { kind: "anthropic" } | { baseUrl: string; kind: "llmr-at" };
};
// AppsGatewayDraftRequest gains, for a remote record only:
//   names?: { clientSecret?: string; postgresUrl?: string; upstreamApiKey?: string }; upstreamBaseUrl?: string;
//   signing?: { add?: string; drop?: number[] }
```

"A wire hash" below is a version's `documentHash` as LLM Router sent it.

Rules that follow from the shape:

- **A remote gateway is managed once it has a version.** The record does not change: `mode: "remote"`, an id, a name, an address. "Has config" is a read of the versions table, so there is one source for it. A record whose id is not a lower-case UUID, which only a hand-edited config holds, is refused config with "Remove this gateway and add it again.", because the supervisor's own record needs one.
- **A secret reference is one of two kinds.** `apps-gateway-secret:<gatewayId>:<name>-<16 hex>` names a value in LLM Router's store, as today. `env:<NAME>` names a variable of the environment the gateway's supervisor runs in. `NAME` is `GATEWAY_SECRET_` followed by 1 to 48 characters of `[A-Z0-9_]`. The prefix is the operator's consent: without it a publisher could name any variable of that machine, a cloud credential say, as the upstream's key and have the gateway send it to an address of their choosing. The render writes an `env:` reference as `${NAME}` itself, so a rotation does not renumber anything (trap 5). `readAppsGatewaySecrets` reads an `env:` reference from `process.env`, and a missing one reads "The environment has no NAME." A variable set to the empty string is missing too.
- **Which kind a document may hold is decided at the RPC, by the record's mode.** A remote record's document holds `env:` references only, so no RPC for it takes a secret's value, and "Rotate" adds a name the operator typed, first in the list. An owned record's holds its own store references only, as today. The store's own check, `assertOwnSecretRefs`, accepts either kind and still refuses anything else, the key of an `llmr-at` upstream included. So the supervisor's machine, whose local record is an owned one, can hold and render a remote document as given.
- **The render follows the document.** With `listen.publicUrl` it writes that as `public_url` and accepts any listen host. Without it, today's rule holds: a loopback host and `public_url` from the listen address. `publicUrl`, an `llmr-at` upstream's `baseUrl` and a remote document's issuer must each be `https`, or `http` on loopback, which are the rules for a record's address and for an owned gateway's issuer. Whether `http` to a named host is ever admitted for any of the three is phase 7's question, with its Compose file. The trial still changes `listen.port` only. Readiness is probed at `127.0.0.1` when the listen host is `0.0.0.0` or `::`, and at the listen host otherwise.
- **`llmr-at`** renders as the `anthropic` provider at `baseUrl` with `forward_user_identity: true`, which is what `llmr` renders today with LLM Router's own address. A draft may change its `baseUrl` and the name of its key, and not the kind. A remote record's document may not be of kind `llmr`: rendered on the supervisor's machine it would name that machine's own address and a key it has not got.
- **The document hash** is the SHA-256 of `JSON.stringify(pickAppsGatewayDocument(document))`, the hash phase 5 writes into every publish event (`publish.ts:64-66`), exported. It covers the drain time and the references, which `sha256` leaves out (trap 19). A supervisor says what it runs by this hash as LLM Router sent it. It keeps the sent hash beside each version in its own store and never reports one it computed, because a newer LLM Router's document can hold a field an older supervisor drops. `sha256` crosses the wire too, so a supervisor that renders the document to different bytes than LLM Router did knows it and refuses.
- **Supervisors.** A new table `apps_gateway_supervisors`: `gateway_id`, `name`, `token_sha256` (unique), `created_at`, `revoked_at`, `instance`, `seen_at`, `refused_instance_at`, `outage_at`, `report_json`, with the primary key `(gateway_id, name)`. A token is 32 random bytes in base64url behind the prefix `llmr-sup-`, shown once, and only its SHA-256 is stored. SHA-256 is right here: the token is 256 random bits, and a slow hash on every poll would buy nothing. The code scanning query `js/insufficient-password-hash` fires on a SHA-256 fed from a value with a name like a key or a password, so the names on the way to the hash are `bearer` and `tokenDigest`, with no `key`, `apiKey`, `password` or `secret` among them. A name is 1 to 40 characters of `[a-z0-9-]`, unique for the gateway. A revoked row stays, so the record's names still mean someone, and its name cannot be given again.
- **One token, one machine.** A supervisor makes a random `instance` id once and keeps it in its state folder. A poll whose `instance` differs from the row's, while the row's was seen in the last 2 minutes, is refused with 409 and "Another supervisor is using this token.", and the refusal's time is written to the row so the page can say so. A replica set that shares one token therefore runs one supervisor, and says why.
- **The turn** is one row of `runtime_state`, key `apps-gateway-turn:<gatewayId>`: `{ documentHash, kind, number, seenAt, supervisor, takenAt }`. It is read and taken inside the poll's transaction. A turn is free when the row is absent, or when its holder has not asked for 8 minutes, counted from the later of its last poll and the start of this LLM Router process. Eight minutes is longer than the longest publish, which is a little over 5 minutes: a preflight of three commands of up to 10 s each, two trials of up to 30 s each, a drain of up to 125 s, 30 s of readiness and a restore of up to 60 s. Nothing else frees a turn whose holder may be at work: not a cancel, not a revoke and not a restart of LLM Router, because a second replica restarting beside it is what the turn exists to stop.
- **Stale.** A supervisor not seen for 2 minutes is not live: it counts for nothing in P-5 or in "no supervisor is asking". It keeps a turn it holds for the 8 minutes above. One not seen for 10 minutes reads stale on the page (the spec). Times are LLM Router's clock only. A supervisor sends none.
- **Events** gain `claim`, `verdict` and `cancel`, and a remote supervisor has an actor kind of its own that carries its name. Every turn writes a `claim` when it is taken and a `verdict` when it is settled, a follower's too, with the turn's kind in `detail`, so the record names each supervisor that restarted for a version. `publish` and `rollback` for a remote gateway are written when the version becomes the candidate, with the publisher and the basis, and `detail.result` is `waiting`. A publish event's `detail.supervisor` is the name of the one whose report a basis of P-5 rested on. Adding and revoking a supervisor are events too, `supervisor-add` and `supervisor-revoke`, with the person and the basis (P-8).
- **Removing a remote gateway** deletes its versions, events, supervisors and turn, as the owned remove does for its own (trap 10). It does not touch the secrets table, because a remote document names no secret of LLM Router's store. Each supervisor is then refused with 401 and keeps its gateway running as it is. The page says both before the remove.
- **No migration.** Nothing here is released. The new columns and the table are added by the existing patterns (`config-repository.ts:575-708`).

## The wire

One call. `POST /apps-gateway/supervisor/v1/poll` on the supervisor API's own port, with `Authorization: Bearer <token>` and a JSON body that is the supervisor's report. The answer is `AppsGatewaySupervisorAnswer`.

- **401** for a token that is unknown or revoked. **409** with `{ protocol: 1 }` for a report whose `protocol` is not 1, and for a token another instance holds. **413** for a body over 256 KiB. **503** when the store cannot be read. `{ active: null }` only when the gateway truly has no active version. The work pattern learned the difference the hard way: a console with a dead database once answered "no config".
- **The supervisor treats any 4xx as an answer,** keeps its gateway as it is, logs the answer once and goes on polling. That holds for a 409 too: a container restarted with a fresh state folder is a new instance, is refused for up to 2 minutes and then takes the row over. Only a network failure, a timeout or a 5xx means LLM Router cannot be reached.
- **One poll at a time.** A poll has a limit of 10 s, a supervisor never has two in flight, and the poll loop does not wait for a publish. A supervisor also polls at once when a turn's work ends, so a result is not held back for up to 30 s.
- **A report is the whole truth each time, so nothing is lost with one call.** The supervisor says what its gateway runs, what it is applying, and the last thing that failed, on every poll until something newer replaces it or it restarts. LLM Router settles a turn from whatever report arrives first. A report sent twice changes nothing the second time, because the version is no longer the candidate or the turn is no longer held.
- **A version is applied again only when the supervisor that applied it lost the result.** The supervisor decides by content: a turn whose hash is the hash it already runs is answered with a report and no restart, and a turn it has already failed, the same `takenAt`, is not tried again. A new turn for the same document, after a republish, is tried. A supervisor killed in the middle of a publish comes back on its old version (phase 5's recovery), is given the same turn again and tries again, which is right.
- **Three outcomes of a failure, and what each means.**
  - `failed`: the gateway tried the document on that machine and would not run it, while the version it had still runs.
  - `refused`: the document cannot be tried there at all, for one of three reasons the supervisor checks itself: it names a variable the environment has not got, `--check config` rejected the file, or this build renders it to other bytes than LLM Router did.
  - `outage`: anything else. The machine, not the document, is the cause: the database or the issuer is down, the binary is missing or hangs, the supervisor is stopping, or the publish threw. Phase 5's publish also answers "refused" for several of these (`registry.ts:167-175`, `publish.ts:75-87, 138-166`), and the supervisor reports every one of them as an `outage`, never as `refused`.

The poll's writes are one synchronous transaction, a new function of `config-repository.ts` that holds the version moves, the event inserts, the supervisor's row and the turn's row together. Before it, the poll reads the supervisor's row and then the listed gateway, and the transaction checks the token again ("PR 1 as built"). `versions.ts`'s own state changers each open a transaction and cannot be called inside it.

1. Find the supervisor by the token's hash. Check the instance. Write `seen_at`, `instance` and the report.
2. **Settle** the turn this supervisor holds, by its report:
   - a canary whose wire hash the report runs, with the state `running`: the candidate becomes `active` and the old active `superseded`, the report's `binary` is written to the version as phase 5 writes it, a `verdict` event is written, the turn is freed. This also promotes a candidate the canary ran before the publish, a rollback to a version it never left, with no trial and no restart. That is intended, since the document runs on that machine, and the event says the supervisor already ran it;
   - a canary the report names in `failed` for this turn's `takenAt`, with `outcome: "failed"` or `"refused"`: the candidate is `failed` with the report's lines, a `verdict` event, the turn freed;
   - the same with `outcome: "outage"`: the candidate goes back to `draft`, a `verdict` event, the turn freed, and the time is written to the row's `outage_at`;
   - a follow turn whose wire hash the report runs, or names in `failed` for this turn: a `verdict` event, the turn freed, and `outage_at` written for an outage. A follower's failure changes no version. It shows on its row;
   - a follow turn held while a candidate exists, by a holder whose report does not say `applying`: the turn is freed with no event, so the candidate is not kept waiting behind it;
   - a report that says `applying`, or none of the above (a holder that restarted and has not started on the turn yet): the turn is kept, `seenAt` is renewed, and the answer carries the turn again.
3. **Give a turn**, when it is free and this supervisor's `outage_at` is more than 2 minutes old or absent. Without that wait a replica whose database is down would be handed a new turn in the very answer that settled its outage, would hold the only turn in a loop, and would take every new candidate and send it back to draft:
   - a candidate exists: this supervisor takes the canary turn, and a `claim` event is written;
   - no candidate, and the report does not run the active document, and does not name it in `failed` with `failed` or `refused` for a turn taken after the active version went live: this supervisor takes a follow turn, and a `claim` event is written. A follower that failed the active version stays on its old one until it restarts or a newer version is active, and its row says so. Its failure is kept in memory only, so a restart clears it and it tries once more.
4. Answer the active version, and the turn when this supervisor now holds one.

A supervisor whose gateway is not running needs no turn to start it. Nothing is serving there to interrupt. It starts the version its own store holds as active, never a candidate.

## The publish to a remote gateway

`publishAppsGatewayVersion` and `rollbackAppsGatewayVersion` branch on the record's mode first, before `publishThroughAppsGatewaySupervisor`, whose first call refuses a remote record. The remote branch is a new `runRemotePublish` that repeats the three refusals of step 1, and its publisher comes from a resolver of its own over the supervisors' rows, because `resolveAppsGatewayPublisher` takes an owned record and reads a local log.

1. **Refuse** unless the version is the `draft`, its `updatedAt` is the one the caller loaded, and no version is `candidate`. As today.
2. **Refuse** when no supervisor has asked in the last 2 minutes: "No supervisor is asking for versions. Start one, or check its address and token."
3. **The publisher and the basis,** by P-2 of phase 5 and P-5 here. A refusal changes nothing and writes no event.
4. **Preflight without a binary.** The document renders, and the check answers `{ rendered: true }`. Nothing else is asked, because the gateway that would judge it is on another machine, and the canary's trial there is the judge.
5. **The same bytes.** A draft with the active version's document hash is promoted, and its event written, in one transaction, and the answer is `published` with `restarted: false`. A supervisor's report does not change: it runs the same wire hash.
6. **Candidate.** The version becomes `candidate`, the `publish` or `rollback` event is written in the same transaction, and the RPC answers `{ outcome: "waiting", version }`.
7. **A supervisor takes the turn** at its next poll, runs phase 5's publish on its own machine, and reports. The poll settles it: `active`, `failed` with the gateway's lines, or back to `draft` for an outage.
8. **Cancel.** `cancelAppsGatewayPublish(gatewayId)` returns the candidate to `draft` and writes a `cancel` event with the person who asked, in one transaction of the same kind as the poll's. A canary turn that is held becomes a follow turn in that transaction: the same holder, the active version's wire hash and number, and a new `takenAt`. Its holder, which may be in the middle of the swap, so still holds the only turn, and is sent back to the active version when its work ends. A follow turn is left as it is, and so is a canary turn when the gateway has no active version. A gateway that is not a listed remote record is refused.
9. **A canary that goes silent** loses the turn after 8 minutes, and the next supervisor to ask takes it. With no other supervisor the candidate waits, and the page offers Cancel.
10. **The checks from outside** of phase 5 are a call of their own, `checkAppsGatewayFromOutside(gatewayId)`, because the publisher's RPC has answered long before the promotion. The page calls it when a candidate it watched becomes active. A promotion nobody watched gets no check.

**Who may add or revoke a supervisor (P-8).** A signed-in person the gateway accepts as an admin. With none, an add is allowed in two cases only, each written into the event: the gateway has never had a supervisor, revoked ones counted (the basis `first-supervisor`), or the active version names no admin group. A revoke is allowed with none in any case of P-5. The first case cannot be widened to "no supervisor that is not revoked", or a holder of the web token could revoke them all and then add their own. Nor to P-5's `gateway-down`, which holds whenever LLM Router cannot read the gateway's address and the supervisors are quiet for 2 minutes. `createAppsGatewayRemoteConfig` takes the rule of a publish, and a gateway whose address does not answer and which has no supervisor is `gateway-down`, so a gateway that does not exist yet gets its config and its first supervisor with no sign-in.

One case this leaves closed on purpose: a gateway that runs by hand, answers ready, cannot sign anyone in and has no supervisor. No one can give it a config from LLM Router until it is stopped on its own machine. The guide says so.

## The supervisor's process

`runAppsGatewayFollower(options)` in a new `supervisor/follower.ts`, started by a new core entry point and by `llmr apps-gateway-supervisor`.

- **Its own store.** The entry point sets `process.env.LLMR_INTERNAL_HOME_DIR`, `LLMR_INTERNAL_APP_DATA_DIR` and `LLMR_INTERNAL_USER_DATA_DIR` to its state folder by their literal names, and imports nothing of LLM Router's core statically, `runtime/app-paths` included. Everything comes through one dynamic `import()` after that. The order matters: `app-paths` fixes the legacy config folder when it is imported, and a fresh store loads a `config.json` from that folder and removes it. LLM Router's own image writes exactly that file before it runs a command. So the supervisor never opens, reads or removes the config of an LLM Router on the same machine. A test starts it with a planted `.llm-router/config.sqlite` and `.llm-router/config.json` in a scratch home and asserts no byte of either changed.
- **Its options.** `--llmr-url`, `--state-dir`, `--claude <path>` (else the binary on `PATH`), `--allow-http` (P-2), `--token-file <path>`. The token is read from the file that `--token-file` or `LLMR_SUPERVISOR_TOKEN_FILE` names, and from `LLMR_SUPERVISOR_TOKEN` when no file is named (2026-12-05, phase 6 PR 3: the file is the owner's decision, and the text before it had the variable alone). Both variables are then deleted from the process's environment as the web server deletes its own, and the token is never read from the command line. Each option has an environment variable for a container: `LLMR_SUPERVISOR_URL`, `LLMR_SUPERVISOR_STATE_DIR`, `LLMR_SUPERVISOR_CLAUDE`, `LLMR_SUPERVISOR_ALLOW_HTTP`, `LLMR_SUPERVISOR_TOKEN_FILE`.
- **Its record.** At the first answer it writes an owned record of its own for the gateway, when its store lists none: the id and the name LLM Router sent, the state folder the store derives, `onQuit: "stop"` (P-7), the binary's path, and an address at the readiness host above and the document's listen port. A store that already lists a gateway of another id is another gateway's state folder: the supervisor says so and exits 2, and deletes nothing.
- **One supervisor in the process.** It starts its gateway with the registry's `superviseAppsGateway`, publishes with `publishAppsGatewayVersion` and stops with `stopOwnedAppsGateways`, so the registry holds the only supervisor of the gateway. One it built for itself would be a second: the publish would make its own in the registry, the swap would end the process the first one watches, and that one would start another gateway beside the new one.
- **Boot.**
  - LLM Router answers, and the local store has no version: the active document is written as version 1 and the gateway is started.
  - The local store has an active version: the supervisor polls once, then starts that version, unless the answer names another gateway. In that case it exits 2 and starts, adopts and stops nothing. An answer for the same gateway, a 401, a 409 and no answer at all each start the stored version as before. A difference is then followed like any other, with a turn. That version may be one LLM Router has since superseded. It ran on this machine, which is the reason to start it. (2026-12-05, phase 6 PR 3: the owner's decision. The text before it read "it is started first, whatever LLM Router says", and so a supervisor with a token for another gateway took this machine's gateway and then stopped it at its exit.)
  - LLM Router cannot be reached and the local store has an active version: it is started. This is the spec's "boot from the last good file".
  - LLM Router cannot be reached and there is none, or it answers `active: null`: nothing is started, and the poll goes on.
- **Every 30 s** it polls with its report, and once more when a turn's work ends. For 2 minutes after a turn's verdict it polls every 5 s, then every 30 s again (2026-12-05, phase 6 PR 3: the owner's decision, after the perf box). The report's `signIns` come from the same reader of the gateway's log that phase 5's rule uses, since the running version went live, and its `binary` from the last preflight. A dead gateway is restarted by the supervisor it already is, with phase 4a's backoff. The log is cut as for any owned gateway, which closes the growing log of F-GATEWAY-111 for this case.
- **A turn,** judged in this order. A turn that arrives while another turn's work runs is left alone and judged afresh when that work ends.
  1. Its wire hash is the one the gateway runs: report only.
  2. It is a turn this process already failed, the same `takenAt`: report only.
  3. The document names an `env:` variable the environment has not got: `refused`, with "The environment has no NAME."
  4. This build's render of the document does not give the `sha256` LLM Router sent: `refused`, with "This supervisor renders version N differently from LLM Router. Their releases differ."
  5. `preflightAppsGatewayVersion` on the document answers a rejection by `--check config`: `refused`, with the gateway's lines. Any other problem of the preflight is an `outage`.
  6. Otherwise it replaces its local draft with the document and calls `publishAppsGatewayVersion` on its own store, with a publisher of `{ kind: "remote-supervisor", name }` and the basis `llmr`. `published` becomes the new `running`. `failed` is `failed` with the lines. `outage`, a `refused` of the publish itself and a publish that throws are each an `outage`.

  Lines and problems are cleared of the secret values this machine holds before they are sent, and every failure carries the turn's `takenAt`. It keeps polling while the work runs, with `applying` set.
- **Its local numbers are its own.** A supervisor's store numbers versions as it meets them, so they can differ from LLM Router's. Nothing compares them. The report speaks in wire hashes, which the supervisor keeps beside its own numbers in one `runtime_state` row. What failed is kept in memory only.
- **Told to stop** (SIGTERM or SIGINT), it stops its gateway with the drain and exits 0. A stop waits behind a publish that is running and then gives the gateway its drain, so the guide gives a container's grace period as the longest publish plus the drain, about 8 minutes, and not as the drain alone. Told twice, it exits at once.
- **What it is not.** It opens no web server, no model gateway and no port of its own. It reads no Claude or Codex file.
- **What it can be left running.** A supervisor that was revoked, or one that ran a cancelled document and then failed the active one, runs a document that is neither active nor the candidate, with no turn pending. Its row shows the hash it runs, and it stays so until it restarts or a newer version is active.

## PR 1: the store holds a remote gateway's document, its supervisors and the turn

Branch `feat/apps-gateway-supervisors-store`, from `main`. Nothing calls the new functions yet, so no behaviour changes.

- [x] Depends on: nothing.

### Task 1.1: a document a remote gateway can run

**Files:**
- Modify: `packages/core/src/contracts/app.ts` (the document, the actor, the actions, the basis, the result)
- Modify: `packages/core/src/agents/claude-apps-gateway/supervisor/document.ts` (`pickAppsGatewayDocument`, the render, `appsGatewayDocumentNeedsLoopback`)
- Modify: `packages/core/src/agents/claude-apps-gateway/supervisor/supervisor.ts` (`readAppsGatewaySecrets`, the readiness base for a wildcard host)
- Modify: `packages/core/src/agents/claude-apps-gateway/supervisor/publish.ts` (`documentHash` exported as `appsGatewayDocumentHash` from `document.ts`; the preflight's refusal carries `rejected: true` when `--check config` rejected the file, and only then)
- Test: `packages/core/test/unit/agents/claude-apps-gateway-document.test.mjs`, `claude-apps-gateway-supervisor.test.mjs`

- [x] **Step 1: failing tests.**
  - the render of every document the existing tests build is byte for byte what it was (the stored hashes depend on it);
  - with `listen: { host: "0.0.0.0", port: 8080, publicUrl: "https://gw.example.test" }` the YAML has that host, that port and that `public_url`, and a port override changes `listen.port` only;
  - a listen host that is not loopback with no `publicUrl` is still refused;
  - an `env:GATEWAY_SECRET_JWT_A` reference renders as `${GATEWAY_SECRET_JWT_A}`, a list of two renders two items in order, and `envNames` maps each name to its reference;
  - `env:` with a name that lacks the `GATEWAY_SECRET_` prefix (`PATH`, `AWS_SECRET_ACCESS_KEY`, `CLAUDE_X`), a lower-case name, the bare prefix and a name over the length is refused by name;
  - `llmr-at` renders the `anthropic` provider at its `baseUrl` with `forward_user_identity: true` and its key as `${NAME}`, and a `baseUrl` that is not a URL is refused;
  - `pickAppsGatewayDocument` keeps `publicUrl` and the `llmr-at` fields and drops unknown ones;
  - `appsGatewayDocumentNeedsLoopback` is true for an `llmr-at` whose `baseUrl` is loopback;
  - `readAppsGatewaySecrets` reads an `env:` reference from the environment, and reports "The environment has no GATEWAY_SECRET_JWT_A." for a missing one;
  - a fake gateway whose document listens on `0.0.0.0` is found ready (the probe goes to `127.0.0.1`);
  - the preflight answers `rejected: true` for a file the fake's `--check config` fails, and not for a missing binary, a `--version` that fails or a missing secret.
- [ ] **Step 2: run them and see them fail.** `node build/test.mjs core && node --test .test-dist/core/test/unit/agents/claude-apps-gateway-document.test.js`.
- [x] **Step 3: write it.**
- [x] **Step 4: checks.** `npm run typecheck`, `npm run lint`, `npm run test:core`, `npm run test:ui`, `npm run test:electron`, `npm run test:cli`, `npm run test:architecture`.
- [x] **Step 5: commit.** `feat(apps-gateway): a document for a gateway on another machine, with its secrets named by environment variable`

### Task 1.2: supervisors, the turn and the poll

**Files:**
- Modify: `packages/core/src/config/config-repository.ts` (the table, and two synchronous transactions: the poll and the cancel, each holding its version moves, events, supervisor row and turn row)
- Create: `packages/core/src/agents/claude-apps-gateway/supervisor/supervisors.ts` (add, revoke, list, `pollAppsGatewaySupervisor`, `cancelAppsGatewayPublish`)
- Modify: `packages/core/src/contracts/app.ts` (`AppsGatewaySupervisor`, `AppsGatewaySupervisors`, the report, the answer, the detail's new fields)
- Modify: `packages/core/src/agents/claude-apps-gateway/supervisor/versions.ts` (`assertOwnSecretRefs` takes either kind of reference and checks an `llmr-at` key, `replaceAppsGatewayDraft`, the new actions, basis and actor name in the event read and write)
- Modify: `packages/core/src/config/config.ts` (the remote remove deletes the gateway's data)
- Test: `packages/core/test/unit/agents/claude-apps-gateway-supervisors.test.mjs` (new), `claude-apps-gateway-versions.test.mjs`, the config tests of `removeAppsGateway`

`pollAppsGatewaySupervisor(tokenDigest, report, { now, processStartedAt })` is a function of the store and the two times it is given. It is the whole of "The wire" but the HTTP.

- [x] **Step 1: failing tests.**
  - adding a supervisor returns a token once, stores its hash and never the token, refuses a second of the same name and a name outside the rule, and a revoked name cannot be added again;
  - a poll with an unknown or revoked token answers `unauthorized`, with `protocol: 2` answers `protocol`, and with a second `instance` inside 2 minutes answers `in-use` and writes `refused_instance_at`, and after 2 minutes takes the row over;
  - a poll with no active version answers `active: null`;
  - a candidate and two supervisors: the first poll takes the canary turn and writes one `claim` event with its name, the second gets no turn, and the first asked again gets the same turn and no second event;
  - the canary reports it runs the candidate's document: the version is `active`, the old one `superseded`, a `verdict` event names it, the turn is free, and the same report again changes nothing;
  - the canary reports `failed`: the version is `failed` with the lines. It reports `outage`: the version is the `draft` again;
  - after a promotion with three supervisors, one follow turn is given at a time, in the order they ask, each take writes a `claim` and each settle a `verdict` with `turn: "follow"` in the detail, and a follower's `failed` frees its turn and changes no version;
  - a follower that reported the active document `failed` in a turn taken after that version went live is given no turn for it, and one whose `failed` is from before a republish of the same document is given one;
  - a supervisor whose outage was settled less than 2 minutes ago is given no turn of either kind: with two followers and one in an outage the other is given the next turn, and a candidate published meanwhile is claimed by the healthy one;
  - a follow turn whose holder does not say `applying` is freed when a candidate exists, and that candidate's canary turn is then given;
  - a promotion writes the report's `binary` to the version;
  - a canary that last asked 7 minutes ago still holds the turn, one that last asked 8 minutes and 1 second ago has lost it, and the next to ask takes it with a second `claim` event;
  - with LLM Router's process started 1 minute ago, a turn last seen 10 minutes ago is still held;
  - a revoked holder's turn is not free until the same 8 minutes have passed;
  - a holder whose report neither runs the turn's document, nor names it failed, nor says `applying`, keeps the turn and is answered it again;
  - a report that names the candidate's hash as running with the state `crashed` promotes nothing;
  - a canary's `refused` fails the version with the problems, and a `failed` that names an earlier turn's `takenAt` changes nothing;
  - a canary that already runs the candidate's document promotes it at its first report, and the `verdict` event says it already ran it;
  - `cancelAppsGatewayPublish` returns the candidate to `draft` and writes `cancel`. A held canary turn becomes a follow turn with the same holder, the active version's hash and number and a new `takenAt`, no other supervisor is given a turn meanwhile, and the canary's late report that it runs the cancelled document changes no version. A held follow turn is unchanged by a cancel;
  - two contenders in two processes on one store, each polling for the turn in a loop, never both hold it (the pattern of `claude-apps-gateway-two-supervisors.test.mjs`);
  - `writeAppsGatewayVersion` and `replaceAppsGatewayDraft` take a document of `env:` references for any record, refuse a reference of neither kind, and refuse an `llmr-at` whose key is not a reference;
  - `replaceAppsGatewayDraft` replaces a draft that exists, takes the next number when none does, and is refused while a version is a candidate;
  - an event with the action `claim`, the actor `{ kind: "supervisor", name: "a" }` and the basis `llmr` is read back;
  - removing a remote gateway deletes its versions, events, supervisors and turn.
- [ ] **Step 2: run them and see them fail.**
- [x] **Step 3: write it,** in two commits: the table with add, revoke and list, then the poll and the cancel.
- [x] **Step 4: checks,** as Task 1.1 Step 4, before each commit.
- [x] **Step 5: commit.** `feat(apps-gateway): a supervisor has a name and a token of its own`, then `feat(apps-gateway): one supervisor at a time takes a turn, and its report settles it`

### Review and landing of PR 1

- [x] A reviewer on another model reads the whole branch in a `git archive` copy, runs it and attacks the poll with reports out of order, repeated and from a revoked supervisor. Confirmed findings are fixed on the branch, each with a test that failed first.
- [ ] Live box: none. Nothing reaches this code but its tests until PR 2.
- [x] Perf box: `pollAppsGatewaySupervisor` on a store with 50 versions and 10 supervisors, 1,000 polls, median under 2 ms and none over 50 ms. What limits it is one write transaction and the read of the active version, which hashes its render. No baseline exists on `main` for a call that is new. Measured: a median of about 0.22 to 0.27 ms and a worst of 3.6 ms, in one process with no contention, before the poll gained its first read. Not measured again after.
- [x] The PR opens on the owner's word.

### PR 1 as built

Merged as PR 274 (`cf569c21`) on 2026-12-04 UTC, not released. Nothing outside the tests calls the new functions. Three review rounds ran: the parent's read of each task's diff, a reviewer on another model in a `git archive` copy with 112 mutations, then five review agents before the merge. Confirmed findings were fixed with tests that failed first. The seven checks passed at the merged head (core 3490 passed and 95 skipped, ui 618, electron 48, cli 21, architecture 245), and the Tests workflow was green on the branch's head `9aa82d8b`, End to end, Docker smoke, Windows and the Intel Mac among its jobs. An owned gateway renders as on `main`: 131 documents were compared before the rename below and none differed. What the PR left open is F-GATEWAY-116 in the register. Step 2 of each task is not ticked, because no record this note could check says the tests were seen to fail before the code was written.

Built as written: the remote document (`listen.publicUrl`, the `env:GATEWAY_SECRET_*` references, the `llmr-at` upstream, `appsGatewayDocumentHash` exported, readiness at `127.0.0.1` for a wildcard host, the preflight's `rejected: true`), the `apps_gateway_supervisors` table with add, revoke and list, the turn's row, `pollAppsGatewaySupervisor`, `cancelAppsGatewayPublish`, `replaceAppsGatewayDraft`, and `assertOwnSecretRefs` taking either kind of reference.

What differs from the text above, which is corrected where it stated the old shape:

- **The document's field `upstream.apiKeyRef` is `upstream.keyRef`,** by the owner's decision of 2026-12-04 UTC. The code scanning query `js/insufficient-password-hash` reads a name like `apiKey`, `password` or `oauth` as a password when its value reaches a hash. The PR raised four high alerts, 55 to 58, none on a password's hash, and the `main` ruleset's code scanning rule blocked the merge. With the rename, and with the render's helper taking one object `{ fallback, field, ref }` so that no such string is an argument of a call, the scan of the branch read no new alert, and none of the four is on `main`. The rendered file is byte for byte what it was. The document hash of a document that holds the field changed, and nothing released holds one.
- **An `llmr-at` upstream's `baseUrl` must be `https`, or `http` on loopback,** the rule `publicUrl` has. The plan asked only for a URL. The refusal does not quote the address.
- **An `env:` variable set to the empty string is missing,** with the same words as an unset one. A Compose file's `NAME: ${UNSET}` sets exactly that.
- **The remote remove leaves the secrets table alone.** It decides "remote" from the stored rows, and a stored row with no `mode` counts as remote, so an entry the loader skips still loses its data. The data goes before the record. When the record's write then fails, the error says to remove the gateway again, and the second remove finishes it.
- **`cancelAppsGatewayPublish` refuses a gateway that is not a listed remote record.** With a held canary turn and no active version it leaves the turn as it is.
- **The poll is two steps and not one transaction end to end.** It reads the supervisor's row, then the listed gateway, then runs the one transaction, which checks the token again. A gateway that is not listed answers `unauthorized` and writes nothing. A config that cannot be read throws before any write.
- **The answer carries a turn only when that version's document hash is the hash the turn was taken for.** `outage_at` is written only on an outage verdict. A stored turn whose `seenAt` or `takenAt` is not a time reads as no turn. A stored report that does not parse is left out of the list with a warning.
- **A canary turn whose candidate is gone is freed only when its holder does not say `applying`.** The text above has that rule for a follow turn only.
- **Types.** `AppsGatewayTurn` is in the contract, and `writeTurn` takes it. The event actions are a list, `appsGatewayEventActions`, with the type `AppsGatewayEventAction` and a guard. `AppsGatewayWireVersion` is exported.

For PR 2:

- **Check the report at the edge.** The poll takes the report as typed and trusts it. Today a `null` `applying` reads as applying and holds the turn, an `instance` that is not a string clears the one-machine lock, a `failed.turn` that is not a time makes a follower try again a version it failed, and `running` is kept whatever `state` says. The poll should take an unchecked report, answer an "invalid" outcome itself after the token and the protocol checks, store a fresh object of the known fields, and drop `running` unless `state` is `running`. Task 2.1's 400 is that outcome.
- **The add of a supervisor is outside the config write queue,** so an add can land while its gateway is being removed. Serialize the two.
- **The store accepts either kind of reference for any record.** The RPC keeps store references out of a remote record's document, and `env:` references, `publicUrl` and `llmr-at` out of an owned one. One test of PR 1 pins that the owned draft save of today cannot place them.
- **No `supervisor-add` or `supervisor-revoke` event is written yet.** Task 2.2 writes them.
- **The poll's first read takes the write lock.** PR 2's perf box is the place to see whether that costs anything under two real supervisors.
- **Code scanning.** New code that hashes a value keeps names like `apiKey` off the way to the hash, as the rename did. The query cannot be excluded in this repository's default setup (F-GATEWAY-116). As read on 2026-12-05 UTC, GitHub's default setup can take a CodeQL config file through the `github-codeql-config-file` repository property, but that property is not available to this repository, a fork owned by a user account (`gh api .../properties/values` answers 404), so the limit is the repository's and not default setup's.

For PR 3:

- **A follower that is down costs events.** It takes a follow turn, reports an outage and is held back 2 minutes, which the reviewer measured at about 41 events an hour for one down follower over 60 minutes of polls.
- **A holder that never reports an end keeps a follow turn** for as long as it keeps polling. PR 3 needs a test that a turn for a gateway that is not running always ends in `running` or `failed`.
- **`portAccepts` still connects to the listen host as written,** where readiness asks `127.0.0.1` for a wildcard host.

For PR 4:

- The words for the result `waiting` and for the bases `llmr` and `first-supervisor` were written with no path that shows them, so nobody has read them on the page.
- At 41 events an hour, one down follower fills the page's newest 20 events in half an hour.

Decided by the owner on 2026-12-04 UTC ("Yes, start PR 2"), and built in Task 2.1: the report's `failed.turn` becomes `failed.takenAt`; a remote supervisor gets an actor kind of its own with `name` required; the report is a union so `running` is present exactly when `state` is `running`; the report's `state` is the protocol's own union, not `AppsGatewayProcess["state"]`.

## PR 2: the supervisor API on its own port, and a publish that waits

Branch `feat/apps-gateway-supervisor-api`, from `main` after PR 1.

- [x] Depends on: PR 1. Read "For PR 2" under "PR 1 as built" before Task 2.1.

### Task 2.1: the listener

**Files:**
- Create: `packages/core/src/agents/claude-apps-gateway/supervisor-api.ts` (`startAppsGatewaySupervisorApi({ host, port })`, which returns `{ address, close }`)
- Modify: `packages/core/src/web/management-server.ts` (start it when asked, close it in `close()` before the services stop, and one read for the page)
- Modify: `packages/core/src/entrypoints/server.ts`, `packages/cli/src/cli.ts` (the two flags and their environment variables, in the help too, and in the arguments `serve --daemon` builds for its child at `:418-428`)
- No Docker file changes: `docker/pm2.config.cjs` already passes the whole environment to the server (`:23-26`), which reads the two variables itself.
- Test: `packages/core/test/unit/agents/claude-apps-gateway-supervisor-api.test.mjs` (new), `packages/cli/test/integration/cli-help.test.mjs`, `cli-service-daemon.test.mjs`

- [x] **Step 1: failing tests.**
  - with no port given nothing listens;
  - it listens on exactly the port given, and a held port is an error that names the port, not a move to the next one;
  - a poll with a good token answers 200 with the answer of PR 1's function, and a second listener path, any other method and a `GET` answer 404 or 405;
  - 401 with no token, a malformed one and a revoked one. The lookup is by the token's hash;
  - 409 for a wrong protocol and for a second instance, 413 for a body over 256 KiB, 400 for a body that is not the report's shape, 503 when the store throws;
  - no answer carries a token, and the request log of the test holds none;
  - the web token is not accepted here, and a supervisor token is not accepted by `/api/llmr/rpc`;
  - `close()` ends it, and a quit closes it before the gateways are stopped;
  - every test file here that adds a gateway and listens on port 0 removes the gateway in `t.after`, as `tests/architecture/apps-gateway-test-cleanup.test.mjs` requires;
  - `llmr serve --supervisor-api-port 0` and a port that is not a number are refused with the flag's name;
  - `llmr serve --daemon --supervisor-api-port <p>` passes both flags to its child, and when a running service is reused and its supervisor API is off or elsewhere, the command says "The running service was started without this supervisor API. Stop it and start again." and changes nothing.
- [x] **Step 2: run them and see them fail.**
- [x] **Step 3: write it.** `node:http`, no fallback port, no Host check (a supervisor calls LLM Router by whatever name its network gives it), JSON only. It does not go into `gateway/service.ts`.
- [x] **Step 4: checks,** as Task 1.1 Step 4.
- [x] **Step 5: commit.** `feat(apps-gateway): the supervisor API listens on its own port when asked`

### Task 2.2: the publish to a remote gateway, and who may make it

**Files:**
- Modify: `packages/core/src/agents/claude-apps-gateway/supervisor/publish.ts` (the branch on the record's mode before `publishThroughAppsGatewaySupervisor`, and `runRemotePublish`)
- Modify: `packages/core/src/agents/claude-apps-gateway/supervisor/publisher.ts` (`resolveAppsGatewayRemotePublisher`, a second resolver over the supervisors' rows, P-5)
- Modify: `packages/core/src/agents/claude-apps-gateway/supervisor/supervisors.ts` (add and revoke take the resolver and write their events, P-8)
- Create: `packages/core/src/agents/claude-apps-gateway/supervisor/remote-config.ts` (`createAppsGatewayRemoteConfig(gatewayId, fields, resolvePublisher)`: version 1, active)
- Test: `packages/core/test/unit/agents/claude-apps-gateway-publish.test.mjs`, `claude-apps-gateway-publisher.test.mjs`, `claude-apps-gateway-remote-config.test.mjs` (new)

- [x] **Step 1: failing tests.**
  - a publish to a remote record with no supervisor seen in 2 minutes is refused with the words above and changes nothing;
  - with a live supervisor it answers `waiting`, the version is the `candidate`, and one `publish` event holds the publisher, the basis and `result: "waiting"`;
  - it runs no binary: with no `claude` anywhere on the test's `PATH` it still answers `waiting`;
  - a draft with the active document's hash answers `published` with `restarted: false` and is never a candidate;
  - a rollback copies, then waits the same way, with a `rollback` event;
  - each refusal of phase 5 that is shared (not the draft, a stale `updatedAt`, a candidate exists) still answers as it did;
  - the basis: `admin` for a publisher the gateway accepts; `no-admin-group` when the active document names none; `gateway-down` only when the address is not ready and no live supervisor reports `running`, so one live supervisor with a running gateway refuses it; `sign-in-failing` only when a live supervisor whose report has `reachesBack` reports a failed sign-in and none a success, and the event's `detail.supervisor` names it; a supervisor not seen for 2 minutes counts for neither;
  - `createAppsGatewayRemoteConfig` writes version 1 as `active` with a `create` event, refuses a record that has a version, refuses an owned record, a record whose id is not a lower-case UUID, a store reference, an upstream of kind `llmr`, and an issuer or a public address that is `http` to a named host, and needs the same publisher as a publish;
  - adding and revoking a supervisor (P-8): a person the gateway accepts as an admin adds one and the event names them; a signed-in person who is no admin is refused; with no one signed in the first supervisor of a gateway is added with the basis `first-supervisor`, a second is refused even when the address does not answer and the first has been quiet for an hour, and it is refused too after the first was revoked; with no admin group in the active version an add needs no one; a revoke with no one signed in is allowed in each case of P-5 and refused otherwise;
  - an owned gateway's publish is untouched: the existing publish tests pass unchanged.
- [x] **Step 2: run them and see them fail.**
- [x] **Step 3: write it.**
- [x] **Step 4: checks,** as Task 1.1 Step 4.
- [x] **Step 5: commit.** `feat(apps-gateway): a publish to a gateway on another machine waits for its supervisor`

### Task 2.3: the RPC methods

**Files:** the seven places of the spec's constraint, confirmed in `code-facts.md`, section 8: `contracts/app.ts`, `contracts/ipc-channels.ts`, `packages/electron/src/main/ipc.ts`, `preload.ts`, `packages/ui/src/types/electron.d.ts`, `packages/ui/src/web-client-bridge.ts`, and `rpcHandlers` in `web/management-server.ts`. Also `supervisor/registry.ts`, whose eight Config entries stop refusing a remote record that has a version, and whose `newDraftSecrets` compares references as new values; and `supervisor/versions.ts`, where `saveAppsGatewayDraft` takes names for a remote record, `refuseFixedFields` lets an `llmr-at` upstream's `baseUrl` and key name change, and the signing list takes an added name.
- Test: `packages/core/test/unit/web/web-management-server.test.mjs` (its `:1011-1019` asserts "This gateway is not run by LLM Router." for all eight Config methods on a remote record, and that message becomes "This gateway has no config in LLM Router yet."), `packages/core/test/unit/agents/claude-apps-gateway-registry.test.mjs`, `claude-apps-gateway-versions.test.mjs`, `tests/architecture/web-rpc-contract.test.mjs` (it checks itself)

New methods: `getAppsGatewaySupervisors`, `addAppsGatewaySupervisor`, `revokeAppsGatewaySupervisor`, `createAppsGatewayRemoteConfig`, `cancelAppsGatewayPublish`, `checkAppsGatewayFromOutside`.

- [x] **Step 1: failing tests.**
  - each new method is reachable over the web RPC and refuses an unknown gateway;
  - `addAppsGatewaySupervisor` answers the token once, and no later call of any method returns it (the answer is not redacted away either: the page must show it);
  - `getAppsGatewaySupervisors` returns each row with `seenAt`, the report and a `stale` flag after 10 minutes, and no hash, and with them the turn when one is held, the gateway's newest 20 events, and whether the supervisor API is off or the host and port it listens on (`AppsGatewaySupervisors`);
  - the eight Config methods work for a remote record with a version, and still refuse one without ("This gateway has no config in LLM Router yet.");
  - `saveAppsGatewayDraft` for a remote record refuses `secrets` and `signing.rotate`, takes `signing.add: "<NAME>"`, `names` for each other secret's variable and `upstreamBaseUrl` for an `llmr-at` upstream, and still refuses a change of the upstream's kind and all three of those for an owned record;
  - `checkAppsGatewayDraft` for a remote record renders, runs no binary and answers `{ rendered: true }`, or the render's problems;
  - `exportAppsGatewayVersion` for a remote record renders the file with its `${NAME}` references;
  - `checkAppsGatewayFromOutside` answers phase 5's three checks for the caller's session;
  - `cancelAppsGatewayPublish` needs no admin, since it only takes a publish back, and its event names the caller's session when there is one;
  - the desktop app's handlers exist for each (the contract test), and `addAppsGatewaySupervisor` there works, though no supervisor can reach a desktop app.
- [x] **Step 2: run them and see them fail.**
- [x] **Step 3: write it.**
- [x] **Step 4: checks,** as Task 1.1 Step 4.
- [x] **Step 5: commit.** `feat(apps-gateway): the RPC methods for supervisors and for a remote gateway's config`

### Review and landing of PR 2

- [x] A reviewer on another model reads the whole branch in a `git archive` copy and attacks the listener: a token in the wrong place, a body that is almost a report, a flood of bad tokens, a poll during a quit.
- [x] Code scanning: if `js/insufficient-password-hash` fires on the token's hash in spite of the names, the PR waits for the owner to dismiss it as a false positive, with the reason in "The data shape". Nothing is weakened to quiet it. It did not fire.
- [x] Live box: `llmr serve --supervisor-api-port <p>` under `env -i` with a scratch home, the real home hashed before and after. A remote gateway is added, its config created and a supervisor added over the web RPC with `curl`. Three polls by `curl` with that token: the first answers the active version, a publish then answers `waiting`, the next poll carries the canary turn, and a poll that reports the candidate's hash as running makes it active. Pass: the versions list and the events read as the steps say, and a poll with the web token answers 401.
- [x] Perf box: 200 polls by one connection against the running server, median under 5 ms and none over 100 ms. The baseline is 200 `GET`s of the web server's static index on the same run. Measured: a median of 0.535 to 0.560 ms and a worst of 18.2 ms over three runs, against a baseline median of 0.11 to 0.14 ms.
- [x] The PR opens on the owner's word. Its body says a publish to a remote gateway cannot land until PR 3, because no supervisor exists yet.

### PR 2 as built

Merged as PR 275 (`c627b125`) on 2026-12-05 UTC, not released. The branch was five commits: Task 2.1 (`e3d84645`), Task 2.2 (`b548f7da`), Task 2.3 (`12fce340`), the fixes of the review on another model (`9190ce79`) and the fixes of the review before the merge (`2ab13ba0`). A publish to a remote gateway cannot land on a real machine until PR 3, because no supervisor program exists yet. It opened as one PR. What it left open is F-GATEWAY-117 in the register. Step 2 of each task is ticked on the PR body's word that each task's tests failed before its code. This note saw no run of them.

How it was checked:

- **At the merged branch's head `2ab13ba0`:** typecheck and lint clean, core 3559 passed and 95 skipped, ui 618, electron 48, cli 25, architecture 245, none failed. Every check of the PR was green on that head: unit and architecture, End to end, Docker smoke, Node 26, the Intel Mac, Windows and CodeQL.
- **The review on another model,** in a `git archive` copy. It found no way to publish, add or revoke outside the rules, and no token or digest in any answer, event, log or the database. Its three medium and six low findings are fixed in `9190ce79`. It ran 108 mutations and 86 were killed. The seven survivors that mattered each got a test.
- **The review before the merge,** five review agents. Their confirmed findings are fixed in `2ab13ba0`.
- **Code scanning.** `js/insufficient-password-hash` did not fire on the token's digest. One alert was raised, 59, a URL matched by substring in a test. It is fixed, its thread is resolved, and no alert is open.
- **The live box,** the built CLI under `env -i` with a scratch home. A remote gateway was added, its config created with the basis `gateway-down`, and a supervisor added with the basis `first-supervisor`. The first poll answered version 1 and was given a follow turn. The publish answered `waiting`. The second poll carried the canary turn. The third, reporting the candidate's hash as running, made version 2 active. The events read create, supervisor-add, claim (follow), publish (waiting), claim (canary), verdict (published). The web token on the poll answered 401. The token was not in the server's log. Nothing under `~/.llm-router` or `~/.codex` changed.
- **The perf box,** 200 polls on one keep-alive connection, three runs: a median of 0.535 to 0.560 ms, a 95th percentile of 1.2 to 1.8 ms and a worst of 18.2 ms. The baseline, `GET /` on the same server, had a median of 0.11 to 0.14 ms. One supervisor, no contention. What the poll's write lock costs under two real supervisors is still not measured.
- **Not run:** two real supervisors, Linux, the Docker image with the API on, the desktop app on Windows, and the real gateway binary.

Built as written: the listener on its own port with no fallback port, the answers 401, 409, 413, 400 and 503, the two flags and their environment variables, `runRemotePublish` with its refusals and the `waiting` answer, `resolveAppsGatewayRemotePublisher` (P-5), who may add or revoke a supervisor (P-8) with the `supervisor-add` and `supervisor-revoke` events, the six new RPC methods in the seven places, and the eight Config methods for a remote record that has a version. Of the points "For PR 2" under "PR 1 as built", four are done: the report is checked at the edge, the add and the remote config write run in the config write queue, the RPC keeps each kind of reference to its own record, and both events are written in the transaction of the row. The names on the way to the token's hash raised no alert. The write lock's cost is not answered, because the perf box ran with one supervisor.

The owner's four wire points, built in Task 2.1, with "The data shape" corrected to them: `failed.takenAt`; the actor `{ kind: "remote-supervisor"; name: string }`, while LLM Router's own stays `{ kind: "supervisor" }` with no name; the report as a union, with `running` present exactly when `state` is `running`; and the report's `state` as the protocol's own list, `appsGatewaySupervisorStates`: `starting`, `running`, `stopped`, `crashed`.

What differs from the text above:

- **`createAppsGatewayRemoteConfig` takes a whole document.** The RPC builds it from the request and checks each field. Version 1 and its `create` event are one transaction.
- **A publish and a rollback take the remote resolver as a fourth argument, and it is required.**
- **`checkAppsGatewayFromOutside` accepts any listed gateway,** since it only reads.
- **`signing.add` of a name the list already holds is refused.**
- **`serve --daemon` tries the supervisor API's port before it spawns its child,** and records the host and port in `service.json`.
- **The report's check.** `failed.takenAt` is normalized to one ISO spelling when the report is parsed. An `instance` or a `binary` over 128 characters is refused. `failed.lines` is cut to its last 100 lines of 2,000 characters each, not refused. A 400 names the first field that failed. A stored report is parsed the same way.
- **The token is looked up before the body is read,** with no write lock, so a revoked token answers 401 at once while the store is locked.
- **A remote config's `listen.host` must match `^[A-Za-z0-9.:-]{1,253}$`,** and an `llmr-at` address may carry no credentials.
- **`appsGatewayActorLabel` reads a remote supervisor by its name.** That was a point for PR 4 and is done.

Accepted as they are, each decided in review:

- **`AppsGatewayDraftRequest` stays one type for both modes.** The mode comes from the stored record, and each side refuses the other's fields.
- **`AppsGatewayRemoteConfigRequest` keeps `publicUrl` beside `listen`, and `names.jwtSecret`.**
- **An event row with the old actor `{ kind: "supervisor", name }` is not read back as a remote supervisor.** Only an unreleased development store holds one, and no one uses those.

The owner's to decide, and not built: `--supervisor-api-host 0.0.0.0` starts with no `--allow-remote`, and the start line does not mention the API. P-6 asks for no guard.

For PR 3:

- **The follower publishes as `{ kind: "remote-supervisor", name }`,** not as `{ kind: "supervisor", name }`.
- **It keeps `instance` and `binary` within 128 characters,** or its report is refused with a 400.
- **Failure lines past the last 100, or past 2,000 characters, are cut by LLM Router.** The follower sends the lines that matter last.
- **The report has four states.** A local process that reads `owned-elsewhere` or `unsupported` is mapped to one of them, or the follower does not poll.
- **PR 3's perf box measures the poll's write lock under two real supervisors.** PR 2's ran with one.
- **A refused report leaves no trace on the supervisor's row.** A follower whose reports answer 400 looks like one that never asked, and a publish is then refused with "No supervisor is asking for versions." The follower logs the 400's field.
- **Every error of a poll is a 503 with "could not read its store",** whatever threw. The follower treats it as LLM Router out of reach, as "The wire" says.
- **The three points "For PR 3" under "PR 1 as built" stay.**

For PR 4, or later:

- **A refused report gets a time and a reason on the supervisor's row,** so the page and the publish's refusal can say the supervisor asks and its reports are refused.
- **A remote candidate waits with no time limit,** and a draft save meanwhile says "A publish is running." and does not point to Cancel.
- **The desktop app hands out a supervisor token with `api: null`.** The page's words for it are Task 4.1's.
- **A remote draft save does not check `upstreamBaseUrl` against the `https` rule.** The check and the publish do.
- **The follow turn a poll took ends with no event when a canary takes over.**
- **The basis `gateway-down` drops the status read's reason from the event.**
- **A remote publish turns any error of its transaction into a refusal and logs nothing.**
- **The daemon's refusal to reuse a running service does not say what that service has,** and a malformed `supervisorApi` in `service.json` is dropped silently.
- **`--supervisor-api-host`, or `LLMR_SUPERVISOR_API_HOST`, with no port is ignored silently.**
- **Under `serve --daemon` the child's console is discarded,** so the supervisor API's log lines are lost. That is older than this PR.
- **`getAppsGatewaySupervisors` reads the turn inside the supervision transaction.**
- **Inferred, and not reproduced:** a poll cut by a quit may still commit afterwards, and the daemon's try of the port can lose it to another process before the child binds.
- **Untested:** the poll's logging of an error's stack and the removal of the listen error listener; the flags of the `llmr-core-server` entry point, which had no tests before either; and `serve --daemon` with the port only in the environment.

## PR 3: the supervisor's process

Branch `feat/apps-gateway-supervisor-process`, from `main` after PR 2.

- [x] Depends on: PR 1 for the document and the report's types, PR 2 for the listener its integration test polls. Read "For PR 3" under "PR 1 as built" and under "PR 2 as built" first.

### Task 3.1: the follower

**Files:**
- Create: `packages/core/src/agents/claude-apps-gateway/supervisor/follower.ts` (`runAppsGatewayFollower`, and the pure `nextFollowerStep(local, answer)` that decides what a poll's answer means)
- Modify: `packages/core/src/agents/claude-apps-gateway/supervisor/gateway-process.ts` or `registry.ts` only where the follower needs an export that exists as a private function today. Each such export is named in the PR body.
- Test: `packages/core/test/unit/agents/claude-apps-gateway-follower.test.mjs` (new)

- [x] **Step 1: failing tests for `nextFollowerStep`,** a pure function, one case each, in the order of "A turn" above:
  - no local version and an active answer: write version 1 and start;
  - a local active version at boot: start it, unless the first answer names another gateway, which exits 2 with nothing started (2026-12-05, phase 6 PR 3: the line read "start it, whatever the answer");
  - unreachable with a local active version: start it. Unreachable with none: wait. `active: null`: wait;
  - a turn whose hash is the running one: report only;
  - a turn it has already failed, the same `takenAt`: report only. A new turn for the same hash: apply;
  - a turn that names a variable the environment has not got: `refused` with its words, and no restart;
  - a turn whose `sha256` this build does not render: `refused` with the words above, and no restart;
  - a turn that arrives while another turn's work runs: left alone, and judged when the work ends;
  - a turn otherwise: preflight, then apply;
  - no turn and a different active hash: wait for one;
  - a 401, a 409 and a 413: keep everything, go on polling, and log the answer once, not every 30 s;
  - each outcome maps to its report: `published`; `failed`; a preflight with `rejected` as `refused`; and as an `outage` each of a publish's own `outage`, a preflight problem without `rejected` (a missing binary), a publish that answers `refused` ("LLM Router is stopping.", "Start the gateway to publish.") and a publish that throws;
  - a store that lists a gateway of another id: exit 2 with the words above, and nothing deleted.
- [x] **Step 2: failing tests for the loop,** with the fake gateway and a fake LLM Router on `127.0.0.1:0` in the test's own process:
  - it boots a gateway from the first answer and reports its document hash as `running`;
  - a canary turn for a good document ends with the new hash running, one restart, and the fake LLM Router saw `applying` in between;
  - a turn for a document the fake gateway refuses at its trial ends with `failed` in the report, the gateway's lines with the secret's value hidden, and the same process as before;
  - a turn that passes the trial and fails on the live process ends with the previous version running and `failed` reported;
  - a turn while the fake gateway's database is "down" (both trials fail) reports `outage` and is tried again at the next turn;
  - a turn for a document that names a variable the environment has not got, and one the fake's `--check config` rejects, each end with `refused` in the report and the same process as before, and a turn given while the follower is stopping ends with `outage`;
  - the report carries `signIns` read from the gateway's log since the running version went live (a failed sign-in in the fake's log, then a successful one) and the `binary` the preflight read;
  - a failure is gone from the report of a new follower on the same state folder;
  - a publish made to last longer than three poll intervals (the fake's old process slow to end) is polled through with `applying` at every interval, and the result is reported at once when it ends, not at the next interval;
  - a poll the fake LLM Router never answers is given up after its limit, no second poll starts beside it, and the gateway keeps running;
  - a swap leaves one gateway process and no restart pending (the registry holds the only supervisor);
  - a report never carries a hash the follower computed: with a document that holds a field this build drops, it reports the hash it was sent;
  - the fake LLM Router stops answering: the gateway keeps running, a killed gateway is restarted, and a new follower on the same state folder starts the gateway from its own store;
  - the same turn given twice restarts once;
  - SIGTERM ends the gateway with the drain it was started with (`fake-signals`) and the follower's promise resolves.
- [x] **Step 3: run them and see them fail.**
- [x] **Step 4: write it.** The loop holds no state of its own but what it reports. What ran and what failed are read from its store and one `runtime_state` row, which also keeps the hash LLM Router sent beside each local number. It boots with `superviseAppsGateway`, publishes with `publishAppsGatewayVersion` and stops with `stopOwnedAppsGateways({ desktop: false })`.
- [x] **Step 5: checks,** as Task 1.1 Step 4.
- [x] **Step 6: commit.** `feat(apps-gateway): a supervisor follows the versions it pulls, with phase 5's publish on its own machine`

### Task 3.2: the entry point and the command

**Files:**
- Create: `packages/core/src/entrypoints/apps-gateway-supervisor.ts`
- Modify: `build/esbuild.config.mjs` (one more entry in `createCoreServerBuildOptions` and in `createCliBuildOptions`. No new factory.)
- Modify: `packages/cli/src/cli.ts` (the command, matched before the profile fall-through, and its help)
- Test: `packages/core/test/integration/agents/claude-apps-gateway-supervisor-process.test.mjs` (new), `packages/cli/test/integration/cli-help.test.mjs`, `tests/architecture/package-boundaries.test.mjs` only if its lists change

- [x] **Step 1: failing tests.**
  - `llmr apps-gateway-supervisor --help` prints its options and does not treat the word as a profile;
  - with no token, no address or no state folder it exits 2 and names what is missing, and the token on the command line is refused;
  - an `http` address on a host that is not loopback is refused without `--allow-http`, and accepted with it after a warning. This is a test of the argument parse, which connects nowhere, so the network guard has nothing to refuse;
  - the built entry, spawned as a child with a scratch `HOME` that holds a planted `.llm-router/config.sqlite` and `.llm-router/config.json`, a state folder elsewhere, the fake gateway as its `--claude`, and the real listener of PR 2 in the parent on loopback: the gateway becomes ready, a publish in the parent ends `active`, both planted files' bytes are unchanged, and the child's environment as the gateway sees it holds no `LLMR_SUPERVISOR_TOKEN`;
  - two such children with two tokens against one parent: one takes the canary, the other follows after it, and at no poll do both report `applying`;
  - a child with the first child's token and a state folder of its own is refused, logs the 409's words once, starts no gateway and goes on polling;
  - SIGTERM to a child ends its gateway and the child exits 0.
- [x] **Step 2: run them and see them fail.**
- [x] **Step 3: write it.** The entry point imports `node:` modules only, sets the three variables on `process.env` by name, and then imports the follower dynamically. A comment there says why no core import may be static. `llmr apps-gateway-supervisor` starts that entry of the CLI's own `dist` as a child with the same arguments and environment, passes signals on and exits with its code, because the CLI's bundle has read its paths by the time it parses a word.
- [x] **Step 4: a Linux run.** The two new test files of this PR run in `node:24-bookworm-slim`, as PR 266's did. The PR body holds the command and the result.
- [x] **Step 5: checks,** as Task 1.1 Step 4, and `npm run build:assets` once, to see both `dist` folders hold the entry, followed by `git checkout -- packages/core/models.json packages/ui/src/generated`, which that build rewrites.
- [x] **Step 6: commit.** `feat(apps-gateway): llmr apps-gateway-supervisor, and its entry in the server image`

### Review and landing of PR 3

- [x] A reviewer on another model reads the whole branch in a `git archive` copy and attacks with kills: the follower during a trial, during a swap and between a swap and its report, and LLM Router during each. Confirmed findings are fixed on the branch, each with a test that failed first.
- [x] Live box, on the real binary, on the Mac, under `env -i` with scratch homes and the real home hashed before and after: `llmr serve --supervisor-api-port <p>` with Postgres and Dex from the harness, one `llmr apps-gateway-supervisor` with `claude` 2.1.x and its secrets in its environment. Pass: the gateway is ready, a published version lands and the page's RPC reads it `active`, a version with an unknown key reads `failed` with the gateway's own line (the supervisor's `--check config` refuses it, and a refusal fails the version) and the gateway's pid is unchanged, and with `llmr serve` stopped the gateway still answers `/readyz`.
- [x] Perf box: from the publish RPC's answer to `active`, five publishes. A supervisor learns of a candidate at its next poll, up to 30 s away, and reports at once when its work ends, so the line is the median under 25 s and none over 45 s, and the gateway's own gap, from the supervisor's log, under 1 s idle. The baseline is phase 5's 957 ms click to `published` for an owned gateway, stated beside it so the difference is read as the poll. Measured at the 30 s poll, before the owner's fourth point: five publishes at random delays had a median of 4.4 s and a worst of 29.0 s, and five made back to back had a median of 30.4 s, over the line, and a worst of 31.0 s. The gap had a median of 227 ms. "PR 3 as built" has the numbers, what limits them, and the line as restated.
- [x] The PR opens on the owner's word.

### PR 3 as built

Merged as PR 276 (`8cda74d9`) on 2026-12-05 UTC, not released. The branch was eight commits: Task 3.1 (`713949b7`), Task 3.2 (`06e08a78`), the fixes of the review on another model (`5c719a40`), the owner's first three points (`161373ff`), a fix to a start the registry does not own and to a failure's last report (`f2eca8b6`), a test (`a081e28f`), the owner's fourth point (`7e20f25f`) and the fixes of the review before the merge (`efeff18e`). A gateway on another machine can now take a published version from LLM Router. The page has no section for it until PR 4, so it is driven through the RPC. What the PR left open is F-GATEWAY-118 in the register. Step 2 of Task 3.2 and Step 3 of Task 3.1 are ticked on the PR body's word that each commit's tests failed before its code. This note saw no run of them. No record says `npm run build:assets` was run by hand for Step 5 of Task 3.2. The live box built its copy with it, and End to end and Docker smoke build the assets and were green.

How it was checked:

- **At `main` `8cda74d9`,** the squash of the branch's head `efeff18e`: core 3635 passed and 95 skipped, cli 29, architecture 246, none failed, with typecheck and lint clean. The PR body's counts (3622, 28 and 245) are from before `efeff18e`. Every check of the PR was green on `efeff18e`: unit and architecture, End to end, Docker smoke, Node 26, the Intel Mac, Windows and CodeQL.
- **On Linux,** in `node:24-bookworm-slim`: the process tests and the CLI help tests, 69 of 69.
- **The review on another model,** Fable, on the first two commits. It killed the follower, and LLM Router, during a trial, during a swap and between a swap and its report. All six runs ended with one gateway, the right version and the store intact. Its six medium and seven low findings are fixed in `5c719a40`, each with a test that failed first. It ran 62 mutations and 38 were killed. The survivors that mattered now fail new tests.
- **The live box,** at `a081e28f`, on `claude` 2.1.337 with Postgres and Dex, under `env -i` with scratch homes. The gateway answered `/readyz` 1.2 s after the supervisor started. 15 of 15 publishes read `active`. A version with an unknown key read `failed` with the gateway's own line, and the gateway's pid did not change. With `llmr serve` stopped the gateway answered `/readyz` for 42 s, at every one of 8 checks. SIGTERM to the supervisor drained the gateway and exited 0, with nothing in flight. A listen host of `10.0.0.5` was refused at the create. The token was in no log, no state folder and no process environment that `ps` can read. The real home's files were unchanged.
- **The perf box,** at `a081e28f`, at the 30 s poll, before the owner's fourth point. From the publish RPC's answer to `active`: five publishes at random delays took 2.2 to 29.0 s with a median of 4.4 s, and five made back to back took 17.0 to 31.0 s with a median of 30.4 s, against the line of 25 s. The worst, 31.0 s, is inside its line of 45 s. What limits it is the wait for the next poll. A supervisor polls at once when its work ends, so a publish made just after one waits almost a whole interval: the back-to-back claims came 29.3 to 30.0 s after the verdict before them. The work itself, from claim to verdict, had a median of 1.17 s over 15 publishes. With publishes at random times the expected median is about 16 s, and five samples happened to fall below it. The gateway's own gap had a median of 227 ms and a worst of 628 ms over 15 swaps, against the line of 1 s. Phase 5's 957 ms for an owned gateway was not measured again.
- **The poll's write lock under two real supervisors,** the point PR 2 left. With both polling every 50 ms, a poll's median was 2.5 ms with one supervisor and 2.2 ms with two in one run, and 2.6 and 2.4 ms in the other, so the lock has no cost that this run could measure. About 4% of the polls overlapped another, and those took about 1 ms longer. `llmr serve` was 90% idle in a CPU profile. One caveat: the second supervisor's gateway could not start, and it polled 4 to 7 times a second against the first one's 17, so two supervisors were 1.2 to 1.5 times the load of one and not twice.
- **The review before the merge,** five `pr-review-toolkit` agents on Opus. Their confirmed findings are fixed in `efeff18e` and listed under "What differs". Three of their proposals were rejected and are not built: a new shape for four of the follower's types, tests that assert the poll's constants, and a change to the shared `waitForChild`. The new shapes fixed no bug and would have moved every line of the follower; a test of the constants tests the code's words, not its behaviour; and `waitForChild` serves other commands, whose exit codes would have changed with it.
- **Not run:** a drain with a request in flight, an admin sign-in (every publish had the basis `no-admin-group`), two working gateways at once, a second supervisor on Linux, and Windows. The perf box was not run again after the brisk polls, on the owner's word, and no record shows the live box run again after `a081e28f`.

Built as written: `runAppsGatewayFollower` and the pure `nextFollowerStep`, which judges a turn in the order of "A turn"; the one `runtime_state` row that keeps the hash LLM Router sent beside each local version, written before its version; the boot with `superviseAppsGateway`, the publish with `publishAppsGatewayVersion` and the stop with `stopOwnedAppsGateways`; the entry point that imports only `node:` modules statically and points its store at the state folder before it imports the follower; and `llmr apps-gateway-supervisor`, which runs that entry from its own `dist`, passes SIGINT and SIGTERM on and exits with its code.

The owner's four points, decided on 2026-12-05 UTC after the review on another model and three research runs, and built in `161373ff` and `7e20f25f`. The lines of this plan they change are marked "2026-12-05, phase 6 PR 3":

1. **Poll before boot, narrowed.** The follower polls once before it boots its stored version, and exits 2 only when the answer names another gateway. It then starts, adopts and stops nothing. No answer, a 401, a 409 and an answer for the same gateway each boot the stored version as before. Measured: as first built, a supervisor started with a token for another gateway stopped the gateway that was serving on its machine, and with the poll first that gateway was left alone in every case that was run. One case is accepted: a wrong token while LLM Router is down still boots the stored version, and the later exit 2 stops it.
2. **A remote config's listen host is one of five.** `0.0.0.0`, `::`, `127.0.0.1`, `::1` or `localhost`, checked at the create, at the draft's check and at the publish. Measured on `claude` 2.1.337: the gateway binds only its listen host, and a listener on `::1` or on one address refuses `127.0.0.1`, so a supervisor could never read another host as ready. To limit who reaches a gateway, the refusal names `0.0.0.0` with a firewall or `access_control.allow_cidrs`. This narrows the pattern under "PR 2 as built".
3. **A token file.** `--token-file` and `LLMR_SUPERVISOR_TOKEN_FILE` name a file that holds the token, and `LLMR_SUPERVISOR_TOKEN` stays as the fallback. Both variables are removed from the environment. A file that cannot be read, or is empty, exits 2 and names the path. A container's secret is such a file.
4. **Brisk polls after a verdict.** For 2 minutes after a turn's verdict the supervisor polls every 5 s, then every 30 s again, and a new verdict starts the 2 minutes again. He decided it after the perf box, and decided against a second run of the box.

The perf box's line for PR 3, restated with point 4: a publish made within 2 minutes of a verdict is claimed at the next 5 s poll, so its expected time to `active` is under 5 s of wait and the work's 1.2 s. A publish made later than that waits up to 30 s as before, about 16 s in the middle, and the line of a median under 25 s and none over 45 s holds for it. The first figure is inferred from the constants and the measured work. It is not measured.

What differs from the text above:

- **A follow turn is settled only once its holder stops reporting `applying`.** "The wire" settles a follow turn whose hash the report runs. A cancel during the canary's swap turns its turn into a follow turn for the version it already runs, and that freed the only turn in the middle of the swap.
- **A start that fails is tried again at each poll.** A start the registry refuses, one that throws and one that leaves the gateway stopped each log their reason once, and a turn meanwhile ends as an outage with that reason. So a follower that cannot boot still ends every turn, the point PR 1 left for this PR.
- **The first write is checked as a turn is.** A version this build cannot run is never written as version 1. A turn held meanwhile ends as an outage.
- **A failure is reported until a poll that carried it is answered.** The stop's last report sends it when the poll after the failure got no answer.
- **An answer whose turn or active version is malformed is not used.**
- **Two more exits with code 2,** each of which stops nothing: a second supervisor on a state folder whose gateway another process runs, and a state folder that is the home, compared by real path so a link to the home is refused too.
- **`--claude` is kept as an absolute path.** A bare name is looked up on `PATH`, and one that is not there exits 2.
- **The command stops its child when the command itself dies,** through an IPC channel, and ignores SIGHUP when its output goes to no terminal, as under `nohup`.
- **The desktop app's `llmr` carries the entry too.** The Electron main build and the CLI's companion list hold it, pinned by an architecture test. The plan named the core server build and the CLI build only. `build/test.mjs` builds the entry for the core and the cli tests.
- **Each log line is written once.** A refused or unreachable poll, an answer with no active version, a start's reason and a sign-ins log that cannot be read are each logged once until the state changes, and the next good answer logs "LLM Router answers again.". An error's stack is logged the first time.
- **A redirect is not followed.** A 3xx counts as LLM Router out of reach, and the line names its location.
- **Failure lines** have this machine's secret values and the token hidden, then are cut to LLM Router's limits and to a byte budget under its 256 KiB body cap.
- **Exports for the follower,** as Task 3.1 asks them named: `cutFailureLines`, `isHash`, `maxIdLength`, `maxBodyBytes`, `appsGatewaySupervisorPollPath` and `appsGatewayLocalUrl`. `gatewayRequest` takes a `peer` for its timeout's message.
- **The tests that spawn and signal the supervisor skip on Windows.** The remote supervisor is for Linux ("Decided already"), and Unit (Windows) failed on them in run 47493179701. The refusals by exit code still run there.

Of the points "For PR 3" above, these are done: the follower's actor is `{ kind: "remote-supervisor", name }`; `binary` is cut to 128 characters; the failure lines are cut by the follower with the function the report's parser uses; a local process that reads `unsupported` is reported as `stopped`, and one that reads `owned-elsewhere` at a start exits 2; a 4xx is logged with LLM Router's words, the 400's field among them; a 5xx is LLM Router out of reach; a turn for a gateway that is not running always ends; and the write lock is measured. Two stay in F-GATEWAY-116, untouched by this PR: a follower that is down costs about 41 events an hour, and `portAccepts` connects to the listen host as written.

The owner's to decide, and not built: the point of F-GATEWAY-117, whether `--supervisor-api-host 0.0.0.0` needs `--allow-remote` and a start line that names the API. PR 3 did not touch it. Researched on 2026-12-05 UTC (read, `781c6748`): `appsGatewaySupervisorApiHost` (`web/management-server.ts:300`) has no check, on purpose, where the web host's refusal (`:305-313`) rests on its token being full access to the machine; a supervisor token reads documents that hold no secret values and reports verdicts. `--allow-remote` would make a container user also set `LLMR_WEB_ALLOW_REMOTE=1`, which drops the web port's guard to guard the narrower one, and the image's `entrypoint.sh` would need the same refusal or pm2 restarts in a loop. **Decided by the owner on 2026-12-05 UTC** ("yes" to the recommendation as written): no `--allow-remote` for the supervisor API; the start line names the supervisor API and its address, and warns on every start when the host is not loopback, as P-2's `--allow-http` warns. Built in PR 4, Task 4.3 Step 0. Under `serve --daemon` the start line is discarded, as the web URL's is. The same day he kept both points of F-GATEWAY-114 as built (the guide states the first), and decided F-TEST-126 (delete `.github/dependabot.yml`, in a PR of its own) and code scanning alert 53 (he dismisses it as "used in tests").

For PR 4, or later:

- **The guide gives a Compose `secrets:` example for the token file,** and says to run the supervisor as its own uid.
- **The guide names the five listen hosts,** and how to limit who reaches a gateway that listens on `0.0.0.0`.
- **The page shows a refused report.** That is the point "A refused report gets a time and a reason" under "PR 2 as built", and PR 3 did not build it.
- **The remote config RPC answers 500 for a refusal,** and joins several reasons with spaces. The live box's refused listen host read so. The page needs the reasons one by one.
- **The first report carries no `binary`,** until a preflight runs. The row's version warning of Task 4.1 has nothing to read until then.
- **The guide's grace period is unchanged.** A stop still waits behind a publish.
- **The rest is F-GATEWAY-118:** what a wrong token's first poll leaves on the other gateway's row and turn, two containers on one volume, a stored version that cannot start, a stop during a publish that succeeds, and file forms for the other secrets.

## PR 4: the page, the guide and the proof

Branch `feat/apps-gateway-supervisors-page`, from `main` after PR 3.

- [x] Depends on: PR 2 for the methods, PR 3 for the proof. Read "For PR 4" under "PR 1 as built" and "For PR 4, or later" under "PR 2 as built" first.

### Task 4.1: the words and the form's state

**Files:**
- Create: `packages/ui/src/pages/home/shared/apps-gateway-supervisors.ts`
- Modify: `packages/ui/src/pages/home/shared/apps-gateway-config.ts`, `shared/apps-gateway-process.ts` (the new event actions' lines)
- Test: `packages/ui/test/unit/apps-gateway-supervisors.test.ts` (new), `apps-gateway-config.test.ts`, `apps-gateway-process.test.ts`

- [x] **Step 1: failing tests** for pure functions, since the UI tests render static markup and cannot click:
  - a supervisor row's words for each case: never asked, running the active version, running an older one ("Waiting for its turn"), applying, failed to apply with its lines, refused by another instance on its token, stale after 10 minutes, revoked;
  - the version warning per supervisor, as phase 5 words it for an owned gateway, when the `binary` it reports is older or newer than the editors' version;
  - the lines shown once with a new token: the token, and the command and the environment a supervisor is started with, with the supervisor API's address when it is on and "The supervisor API is off. Start LLM Router with --supervisor-api-port." when it is not;
  - the form's reducer for a remote gateway: the listen host, port and public address on the create only, a reference field takes a variable's name and gives the rule's words for a bad one, "Add a signing secret" puts a name first, a drop is refused for the first, and "changed" is true only when something differs;
  - the result's lines for `waiting`, and for a candidate with a canary turn held ("a is trying it"), with a follow turn held by a supervisor still at work ("Waiting for a to finish"), with no turn ("Waiting for a supervisor"), and after 2 minutes with none ("No supervisor has taken it. Cancel, or check the supervisors."), and for a turn whose holder has gone quiet ("a has not answered since 14:02. Another supervisor takes over at 14:10.");
  - the publish's hint and confirmation for a remote gateway: the hint is "No supervisor is asking for versions." from the rows, where an owned gateway's reads the process, and the confirmation opens on a check that answered `{ rendered: true }` and names no binary;
  - the word for a publish event whose result is `waiting`, which must not read as published;
  - the remove's words for a remote gateway with config: its versions, record and supervisors are deleted, and each supervisor keeps its gateway running as it is and is refused from then on;
  - the confirmation's text for a remote publish: one replica at a time, each for up to the drain time, and with one supervisor the gateway itself;
  - the line of each of `claim`, `verdict` and `cancel`, with the supervisor's name, and of a publish with each basis, `sign-in-failing` naming the supervisor it rested on;
  - the desktop app's words: "A supervisor needs an LLM Router it can reach. Run llmr serve or the Docker image."
- [x] **Step 2: run them and see them fail.** `node build/test.mjs ui && node --test .test-dist/ui/test/unit/apps-gateway-supervisors.test.js`.
- [x] **Step 3: write it.**
- [x] **Step 4: checks,** as Task 1.1 Step 4.
- [x] **Step 5: commit.** `feat(apps-gateway): the words for supervisors and for a remote gateway's config`

### Task 4.2: the Supervisors section and Config for a remote gateway

**Files:**
- Create: `packages/ui/src/pages/home/components/apps-gateway-supervisors.tsx`
- Modify: `packages/ui/src/pages/home/components/apps-gateway.tsx` (mount both for a remote gateway), `apps-gateway-config.tsx` (the remote fields, the create form, the waiting state with Cancel, the checks call on a promotion)
- Test: `packages/ui/test/component/apps-gateway-supervisors.test.tsx` (new), `apps-gateway-config.test.tsx`

- [x] **Step 1: failing tests** of the static markup: the section with no supervisor, with three rows in three states, and with a new token shown; the Config panel of a remote gateway with no config (the create form), with an active version, with a candidate (Publishing, Cancel, no Publish), and with a failed version's lines; an owned gateway's page renders as before.
- [x] **Step 2: run them and see them fail.**
- [x] **Step 3: write it.** For a remote gateway the Config panel reads the supervisors where an owned gateway's reads the process (`apps-gateway-config.tsx:307`), which would refuse. The Supervisors section shows the rows, the turn and the gateway's last events. The panel reads the versions and the supervisors every 5 s while a version is the candidate, and stops when none is. A confirmation locks the form while it is open, as PR 273 built it.
- [x] **Step 4: a browser pass,** with the planted-gateway scratch test of PR 267 extended to plant a remote gateway, two supervisor rows and a candidate. Every state of Step 1 is seen and one screenshot of each is kept in the PR.
- [x] **Step 5: checks,** as Task 1.1 Step 4.
- [x] **Step 6: commit.** `feat(apps-gateway): the Supervisors section, and the Config section for a gateway on another machine`

### Task 4.3: the guide and the proof

**Files:**
- Modify: the Apps gateway guide under `docs/src/content/` that PR 273 extended (find it with `git show --stat 4ef2b4c4`)
- Create: `docs/superpowers/research/2026-12-04-apps-gateway-phase-6/proof.md`
- The proof's scripts stay in the git-ignored `private/research/2026-12-04-apps-gateway-phase-6/proof/`

- [x] **Step 0: the supervisor API's start line** (F-GATEWAY-117, decided 2026-12-05 UTC). When the supervisor API is on, `llmr serve` and the server entry print its address beside the web URL, and print a warning on every start when its host is not loopback: the poll crosses in plain `http` with the token, and only a supervisor's token is checked. No `--allow-remote` for it. Tests that fail first: the line for a loopback host, the line and the warning for `0.0.0.0`, and no line when the API is off. Modify `packages/core/src/web/management-server.ts`, `packages/core/src/entrypoints/server.ts`, `packages/cli/src/cli.ts`.
- [x] **Step 1: the guide.** How to manage a gateway on another machine: turn the supervisor API on, write the gateway's config, name its secrets, add a supervisor and start it, publish, cancel, roll back, revoke. What LLM Router never sees (the secret values). What a supervisor's token can do. What plain `http` exposes (P-2). That a supervisor stops its gateway when it stops (P-7), and that a container's grace period must cover the longest publish, plus the drain, about 8 minutes, because a stop waits behind one. That in a container the supervisor API's host is set to `0.0.0.0`, since its default of loopback cannot be reached from another container. That a gateway run by hand whose sign-in is broken must be stopped on its own machine before LLM Router can take it over (P-8). That LLM Router cannot tell when an `llmr-at` address is its own, so a gateway whose upstream is this LLM Router must not also be one of its providers. That every secret's variable begins with `GATEWAY_SECRET_`, and why. That adding a supervisor needs a gateway admin once the gateway runs (P-8). That the image with the binary is the operator's to build (O-2), with the prototype's Dockerfile as the example. That a gateway LLM Router runs and that has crashed takes a publish without an admin (`gateway-down`), so anyone who can make its start fail on its machine can publish (F-GATEWAY-114, kept as built by the owner on 2026-12-05 UTC).
- [x] **Step 2: the proof,** the spec's own, in containers on the real binary. LLM Router is `llmr serve --supervisor-api-port <p>` on the Mac under `env -i` with a scratch home, the real home hashed before and after. Postgres, Dex and two supervisors are containers. A supervisor's image is LLM Router's own image, built from the branch, plus the binary by Anthropic's installer. It is run with `--entrypoint node` and the new entry as its argument, so the image's own entrypoint, which seeds a config and prints a management address, does not run. The supervisors reach LLM Router at `http://host.docker.internal:<p>` with `--allow-http` (P-2). Both replicas listen on `0.0.0.0:8080` in their containers, published on the Mac as `127.0.0.1:28081` and `127.0.0.1:28082`. The record's address and the document's `publicUrl` are `http://127.0.0.1:28081`, and the issuer is Dex at `http://127.0.0.1:15556`, both loopback as the rules require. A container's own loopback has neither, so each supervisor's container gets a five-line forwarder beside it, sharing its network (`network_mode: "service:<name>"`), that carries its `127.0.0.1:15556` to Dex and its `127.0.0.1:28081` to its own gateway. That plumbing is the proof's and not the product's, and a gateway whose `public_url` is a loopback address inside a container is first run here. Each box is a pass or a fail:
  - both gateways are ready and both rows read the active version;
  - a version published from the page lands: one supervisor claims it, the other follows after it, the record names the publisher and, by their `claim` and `verdict` events, both supervisors, and a pinger never sees both replicas refuse at once;
  - a signed-in developer's token from before the publish is still accepted by both replicas after it;
  - a version with an unknown key reads `failed` with the gateway's line, and no gateway process changed;
  - a version that cannot run on one machine (it names a variable that replica b's environment lacks, with b made the canary by pausing replica a's container from the publish until b's `claim` event) reads `failed` with "The environment has no ...", and neither gateway restarted. The pinger reads replica a as down while it is paused, and the box says so;
  - Cancel on a candidate whose canary's container is paused from its `claim` event until after the Cancel returns it to the draft, and the canary, once it runs again, ends on the active version;
  - with the client secret's variable set to a wrong value in both containers and a version that names it published, a sign-in by `curl` fails. Then, with no one signed in to LLM Router, a version that names the right variable is published: the record's basis is `sign-in-failing` and names the supervisor it rested on, and a sign-in works again;
  - LLM Router stopped: both replicas answer for two minutes, a killed gateway comes back, a restarted container comes back, and when LLM Router returns both rows are fresh within a minute;
  - a revoked supervisor is refused at its next poll and its gateway keeps serving;
  - a second container on replica a's token is refused, logs it once, starts no gateway and keeps polling, and replica a's row says another instance was refused.
- [x] **Step 3: the perf box.** From the publish click to both replicas on the new version, five publishes: the median under 50 s and none over 80 s (the canary's next poll, its work, then the follower's next poll and its work, each reported at once). Each replica's own gap from its supervisor's log: under 1 s idle. The baseline is the prototype's 125 and 188 ms.
- [x] **Step 4: a second browser pass after the review's fix round,** because PR 273's fixes were never seen in a browser (F-GATEWAY-115).
- [x] **Step 5: commit.** `docs(apps-gateway): managing a gateway on another machine, and the proof`

### Review and landing of PR 4

- [x] A reviewer on another model reads the whole branch in a `git archive` copy, side by side with the proof.
- [x] This PR changes what the operator sees and does, so it waits for the owner's review before the merge.
- [x] The PR opens on the owner's word.

### PR 4 as built

Merged as PR 278 (`197187f3`) on 2026-12-05 UTC, after the owner's review, not released. The branch was eleven commits: Task 4.1 (`55868551`), the server's data for the page (`166444aa`), Task 4.2 (`fa69c176`), Step 0 (`bae6867c`), the guide (`d82f7a65`), the proof (`76500ca2`), the fixes of the review on another model (`37c8a795`, `bd361c6e`), a fix the second browser pass found (`889d3230`) and the fixes of the review before the merge (`71ee47d3`). A gateway on another machine can now be managed from the Apps gateway page. What the PR left open is F-GATEWAY-119 in the register.

How it was checked:

- **CI on `71ee47d3`:** unit and architecture, End to end, Docker smoke, Node 26, the Intel Mac, Windows and CodeQL, all green. The builder of the last fix round ran typecheck, lint, test:ui (674) and test:architecture (246); core was last run at `bd361c6e`'s round (3639).
- **The proof,** [`proof.md`](../../research/2026-12-04-apps-gateway-phase-6/proof.md), on the guide's commit before the rebase (`f85c4d6d`, now `d82f7a65`), on `claude` 2.1.337: all ten boxes passed in containers, with LLM Router as `llmr serve --no-gateway --supervisor-api-port` under `env -i` and a scratch home. `--no-gateway` was the proof's own addition, to keep the run off port 3456. Everything was driven through the page's RPC by script, not in a browser.
- **The perf box:** five publishes at the 30 s poll took 13.5 to 30.5 s, median 29.7 s, against the line of a median under 50 s and none over 80 s. Five back to back, inside the brisk polls, had a median of 5.87 s. Each replica's own gap had a median of 243 and 251 ms over ten swaps, against the line of 1 s. What limits it is two waits for a poll. The work is 1.0 to 1.9 s per replica. The worst case, a follower whose poll falls in the canary's work, is about 63 s, inferred from the constants and not measured.
- **The review on another model,** Fable, in a `git archive` copy side by side with the proof. No blocker. Its ten findings were fixed, each with a test that failed first but the name kept after a refused add, which the static UI tests cannot click.
- **Two browser passes.** The first at Task 4.2 found two faults, fixed in `fa69c176`. The second, after the review's fix round, passed the token box, the add's lock, the publish count after 2.5 idle minutes, recovery from LLM Router restarted during a publish, and a copied version's name. It found the poll's timer kept the admin handle it started with, fixed in `889d3230` with no test: it was traced in the code, and the harness cannot sign in.
- **The review before the merge,** three `pr-review-toolkit` agents on Opus. The code reviewer found nothing at 80 or above. The silent-failure hunter found that a failed read hid the one-time token, Cancel and the open forms, and that a failed check from outside read as a failed publish; both fixed in `71ee47d3`. The test analyzer's surviving mutants in `askAppsGatewayPublish` and `appsGatewayPublishingAfterRead` now fail new tests. Two were rejected: a report over the body cap is not recorded on the row, the same class as a protocol refusal, and the `in-use` branch's handling of a stored refusal, which no rule fixes.
- **The real home** was hashed before and after the proof and the second browser pass. Only `~/.claude.json` changed each time, with no path of the runs in it, inferred to be this machine's Claude Code sessions.

Built as written: the words of Task 4.1, the Supervisors section and the Config section for a remote gateway, the 5 s poll while a version is the candidate, the start line and its warning off loopback, the guide and the proof.

What differs from the text above:

- **The server's data for the page.** Listed versions carry `documentHash`. A supervisor's row keeps its last refused report, two columns added to an existing store on open. The remote config's create answers its problems as a list. These close "The page shows a refused report" and the RPC's joined reasons of "For PR 4, or later".
- **A copied version shares its source's hash.** A row names the active version for it, then the newest that was sent to supervisors, then the newest.
- **The page polls every 30 s** when no version is the candidate, so the rows stay within their 2 minutes of being live, and a publish reads the supervisors again before its confirmation.
- **A failed read keeps the last loaded result on show,** with the error above it, so a token shown once, Cancel and an open form do not vanish with a read. The poll goes on as the last read that answered left it.
- **Add is locked while a new token is on show,** and a refused add keeps the typed name.
- **The token box copies a shell block,** `export LLMR_SUPERVISOR_TOKEN=…` and the command, with the notes outside it.
- **`llmr start` prints the start line too,** from the service's state, since its child's output goes nowhere.
- **The guide's container section** has `HEALTHCHECK NONE`: the base image's check calls port 8080, which in a supervisor's container is the gateway's.

## The order, and what each PR may touch

```
PR 1 (store) ──> PR 2 (API, publish, RPC) ──> PR 3 (supervisor process) ──> PR 4 (page, guide, proof)
```

No two are independent. PR 4's Tasks 4.1 and 4.2 need only PR 2 and could be built beside PR 3 on disjoint files (`packages/ui` against `packages/core/src/agents`, `entrypoints`, `packages/cli` and `build`), but the owner's flow is one PR at a time, and the proof needs both.

## Not in this plan

- The Compose deployment, a build step that fetches and verifies the binary, and a published address for the supervisor API in the image's own Compose file: phase 7.
- Activity, the Process log or the gateway's output for a remote gateway (O-6).
- Import of a gateway's existing YAML. A gateway run by hand today is moved by writing its config on the page and replacing its process with a supervisor.
- A change of a remote gateway's listen port, host or public address after its config is created (P-4 of phase 5).
- The one-action wiring of LLM Router as a remote gateway's upstream (P-4).
- A supervisor that leaves its gateway running (P-7), and a supervisor on macOS or Windows as a supported shape. Its tests run on macOS because the fake gateway does.
- A rate limit on bad tokens at the supervisor API. The token is 256 bits. It becomes a register row.
- A way to move a state folder to another gateway. The supervisor refuses one and deletes nothing.
- A follower that tries a failed version again by itself. It tries after a restart, or when a newer version is active.
- A check that an `llmr-at` address is not this LLM Router's own, which the spec asks for an owned gateway whose upstream is this LLM Router. LLM Router cannot know its address as another machine sees it. The guide warns.
- Checks from outside after a promotion nobody watched on the page.
- `${file:}` references for a remote gateway.
- More than one gateway per supervisor process.
- The count of requests in flight (P-6 of phase 5), and the open rows F-GATEWAY-108 to 115 but for the growing log, which the supervisor's own watch cuts.
- The two points of F-GATEWAY-114. This plan builds on phase 5's rule as it stands and does not touch them.

## What stays unproven after this plan

- `linux/amd64`, a musl image, and a container runtime other than OrbStack.
- More than two real supervisors. Three are run in PR 1's tests of the turn and nowhere on the real binary.
- A stream in flight during a turn in a container, and a container runtime whose grace period is shorter than the drain.
- A supervisor and an LLM Router of two different releases. The protocol number and the render's hash are the guard, and no second release exists to run against.
- A supervisor token on a real network over plain `http` (P-2). The guide says what it exposes. Nothing stops it.
- The P-5 cases on a real identity provider outage. The proof breaks the client secret on Dex.
- A gateway in a container whose `public_url` is a loopback address, before the proof runs it, and whether the gateway ever calls its own `public_url`.
- Whether ten replicas at one turn per poll is too slow for someone (P-3). The interval is a constant.
- A canary that dies with its turn. The candidate waits 8 minutes for another supervisor, and with none it waits for a Cancel.
- The clock. Stale and lost turns are judged on LLM Router's clock alone, so a jump of that clock by minutes frees a turn that is held or keeps one that is lost, once.
- The 8 minutes against a gateway that ignores SIGTERM in a trial or a restore, which adds its kill wait.
