---
title: Behind a Claude apps gateway
pageTitle: Behind a Claude apps gateway
eyebrow: Quick start
lead: "Run LLMR as the upstream of Anthropic's Claude apps gateway: the gateway signs developers in and enforces policy, LLMR routes to providers and attributes every request to the developer the gateway forwards."
---

## What the gateway does and where LLMR sits

The Claude apps gateway is the `claude gateway` subcommand of the Claude Code binary. It signs developers in through your identity provider, issues short-lived tokens, enforces model allowlists and spend limits, and forwards every `/v1/messages` request to one upstream. LLMR is that upstream: it does provider routing, credential pools and quotas behind the gateway, on one machine or on a shared host.

## Point the gateway at LLMR

Add LLMR as the `anthropic` upstream in the gateway's `gateway.yaml`, with a client key created under **API Keys** in LLMR, with **Trusted forwarder** switched on:

```yaml
upstreams:
  - provider: anthropic
    base_url: http://<llmr-host>:3456
    auth: { api_key: ${LLMR_CLIENT_KEY} }
    forward_user_identity: true
```

Switch **Trusted forwarder** on for this key and for no other. LLMR believes the identity headers only on requests sent with a key marked this way, because any holder of a key can send those headers. Use the key for the gateway alone.

The gateway appends `/v1/messages` itself, so `base_url` carries no `/v1` suffix. `GET /v1/models` is answered by the gateway from its own `models:` catalog and never reaches LLMR, and the gateway resolves a model alias such as `claude-sonnet-4-5` to its dated id (`claude-sonnet-4-5-20250929`) before forwarding, so the LLMR provider that should answer must list the dated id.

## What LLMR records

With `forward_user_identity: true` the gateway adds `x-claude-gateway-user-email`, `x-litellm-end-user-id` and `x-claude-gateway-user-id` to each forwarded request. For a request sent with a trusted forwarder key, LLMR records the developer's id from `x-claude-gateway-user-id` and e-mail from `x-claude-gateway-user-email` in fields of their own, and the Logs detail panel shows the e-mail as **Gateway user**. The client label is the tool or the key, as for any other request: `x-llmr-client` or `x-client-name` when the request carries one, otherwise the key's name or the `User-Agent`. A request sent with any other key records no gateway user, whatever identity headers it carries, and a caller refused for its key is named from its `User-Agent` alone. A label and each field are cut to 120 characters. The Logs page stores the identity headers' values as `[redacted]`. Before that, each request's headers rest for about a second in a file under `raw-trace-spool` in LLMR's data folder, the identity headers of any key among them, until the request is written to Logs and the file is removed. A request that cannot be written is retried for up to two days, then kept under `.llmr-dead-letter` there for up to seven more.

LLMR drops the three identity headers before the request leaves it, so the provider it routes the request to never sees the developer's e-mail or user id. There is no per-provider opt-in: a LiteLLM instance behind LLMR does not receive `x-litellm-end-user-id`, so its own spend attribution sees only the LLMR credential, and the request log in LLMR is where per-developer usage lives. Usage events keep the id and e-mail for 90 days, whether or not request logs are on. Request logs are local and keep them for as long as they are kept, 7 days by default. Enable **Request logs** under **Settings → Logs & Observability** to see the rows.

## See a gateway's status

Open **Apps gateway** under **Setup**, after **Providers**. Click **Add gateway** and enter a name and the gateway's address: `https://`, or plain `http://` for `localhost`, `127.0.0.1` or `[::1]` only. LLMR keeps the address as its origin, so a path is dropped, and refuses a second gateway at the same address.

Each gateway in the list shows one of three states:

- **Ready**: the gateway answers its health check, its readiness check and its sign-in discovery. The detail shows its protocol version, and its version when the gateway's landing page names one.
- **Not ready**: the address answers, but not as a working gateway. Its health check fails, it does not answer as a Claude apps gateway, or its readiness check answers anything but ready. When the readiness check answers 503, for example because the gateway's database is down, its reason is shown in the gateway's own words. Every other reason is a sentence of LLM Router's.
- **Unreachable**: a request to the address failed or timed out. The connection error is shown.

**Check again** reads every listed gateway once more. The page does not poll.

Once a gateway is ready, **Sign in** runs the same device sign-in as the provider panel. The page then shows who you are signed in as, your groups, when the current token expires, and an admin line. The gateway decides that line, not LLMR: **Admin: yes** or **Admin: no** is its answer to an admin request made with your sign-in, **This gateway has no admin API.** means its config has no `admin:` block, and the last line means the gateway could not be asked or gave an answer LLM Router does not read.

In the desktop app the page uses the stored sign-in, the same one providers imported from that gateway use. Signing out there deletes the stored sign-in, so those providers fail until you sign in again. The exceptions are the ones listed under sign-out in [Use a gateway as an LLMR provider](#use-a-gateway-as-an-llmr-provider).

In the web interface (`llmr serve` or Docker) each browser tab signs in as its own person, for as long as the tab is open. That sign-in is apart from the one provider traffic uses, is kept in the server's memory and is never written to disk. It ends after an hour without use, after eight hours, or when LLM Router restarts. It also ends when more than 64 sign-ins are held and this one was used longest ago. Signing out there forgets the sign-in in LLM Router and revokes nothing: the gateway has no revocation, so its token stays valid until it expires.

## See spend and set caps

Once a gateway is ready, the page shows six more sections under **Signed in**: **Spend**, **People**, **Caps**, **Audit**, **Served to me** and **Admin key**.

**Spend**, **People**, **Caps** and **Audit** are the gateway's admin API, so only an admin sees them. The gateway decides who is an admin, not LLM Router. LLM Router asks with your sign-in first. When nobody is signed in, or the gateway does not treat you as an admin, it asks with the stored admin key, if there is one. With neither, each section says "Sign in to this gateway, or store an admin key, to see this." When you are signed in, the gateway does not treat you as an admin and no key is stored, each section says "The gateway does not treat you as an admin." followed by the gateway's own message. When the gateway refuses the stored key, it says "The gateway refused the stored admin key." followed by the gateway's message. A gateway whose config has no `admin:` block shows "This gateway has no admin API."

Each of the four says which credential answered it. "As" followed by your e-mail, or your user id when the gateway gave no e-mail, means your sign-in. "With the stored admin key. A change made with it names no person." means the key. A change to a cap is made with the credential the **Caps** section names. If that one can no longer answer, nothing is sent with the other, and the page reads its sections again.

- **Spend** lists what each person has spent in one period, with their cap as "$12.00 of $500.00" or "No limit". Pick **Monthly**, **Weekly** or **Daily** to switch periods. A person appears only after their first request through the gateway. Each row with a name or e-mail also shows the person's user id. It shows the 200 highest spenders and says so when there are more. Below the list is the organization's cost for each of the last 31 days that had a request. The gateway gives no row for a day without one. That report needs gateway version 2.1.317 or later; an older gateway shows a line saying so instead.
- **People** puts two records side by side for the period picked in **Spend**. The first half is the gateway's: each person's groups, cap and spend. The second half is LLM Router's own: the requests, tokens and cost it recorded for that person since the start of the period, with the models and providers used. The periods start as the gateway's caps do, in UTC: a day at midnight, a week on Monday, a month on the first. The LLM Router half exists only when the gateway forwards to this LLM Router with a key marked as a trusted forwarder, and it starts when that key was marked. A request LLM Router could not price is counted as "without a price" beside the cost. A person is matched by the id the identity provider gives them. A request recorded with no id is matched by e-mail, when exactly one person in the list has that address. A person matched only that way has "matched by e-mail" under their figures. A person with nothing recorded shows "No requests through LLM Router". The list holds the 1,000 people with the highest spend and says so when there are more, and it shows no total. A usage record names no gateway. So with two gateways, the line "LLM Router has recorded no gateway user in this period." shows only when LLM Router recorded no request forwarded by either in this period.
- **Caps** lists the gateway's spend caps, each for everyone, a group or a user, with its period and amount. To add one, choose what it applies to, the period and the amount in dollars, or tick **No limit**, then click **Add cap**. A cap for a group takes the gateway's group id in **Group id**, and a cap for a user takes the gateway's user id in **User id**, as **Spend** shows it. A cap of `$0.00` blocks every request from the people it applies to, and the form says so before you add it. When more than one cap covers a person, the narrowest counts: a user's own cap over their group's, and a group's over the one for everyone. A cap for everyone or for a group is each member's own limit, not a total they share. A group's monthly cap can also have a pool in dollars, which is the amount the group shares. **Remove** asks "Remove this cap?" in the row before it deletes anything. To change a cap, add it again for the same scope and period: the gateway replaces the one there and keeps its id, so there is no moment without a cap.
- **Audit** shows the gateway's last 100 changes to caps: who made each one, what it was, when, and the amount it changed from and to. A change made by a signed-in admin is named `oidc:` and their user id, and one made with a key `admin-key:` and the key's id. **Show older** loads the next 100.
- **Served to me** is what the gateway gives you, read with your sign-in only: its version, the models you may use, what you have used this month against your limit and caps, and its managed settings for Claude Code. It needs a sign-in, not an admin key, and says "Sign in to see what this gateway serves you." without one.

### Store an admin key

An admin key lets the page read the admin sections when no signed-in admin can answer. It is a key from the `admin:` block of the gateway's config. Enter it under **Admin key**, choose **Read-only** or **Read and write**, and click **Save key**. LLM Router first checks the key with a read and refuses one the gateway does not accept for reading. A read key passes that check too, so LLM Router cannot tell a read key from a write key. Choose **Read-only** for a key the gateway lets only read, and **Read and write** for a key it lets change caps. A read key saved as **Read and write** still reads the sections, and its first change answers "The stored key is read-only. Sign in as an admin to change caps." followed by the gateway's message.

With **Read and write** chosen, the form says "A change made with this key names no person. The gateway's audit trail records it under the id its config gives the key."

The key is stored in LLM Router's config database on the machine LLM Router runs on, and the gateway's entry keeps only a reference to it. The page never shows the key again; it says only that a key is stored, read-only or read and write. **Remove key** deletes it. Removing the gateway deletes it too. A file made with **Settings → Export data** holds the config database, so it holds a stored admin key as it holds API keys: keep it as you would the key.

Your sign-in still comes first. The stored key is used only when nobody is signed in or the gateway does not treat you as an admin. A key stored as read-only never sends a change: adding or removing a cap with it answers "The stored key is read-only. Sign in as an admin to change caps."

In the web interface (`llmr serve` or Docker), the key belongs to the LLM Router, not to a browser tab. Everyone who can open this LLM Router uses the stored key, and the page says so.

## Run a gateway from LLM Router

LLM Router can run a Claude apps gateway on its own machine: it starts `claude gateway`, restarts it when it dies, and shows what the process is doing. This is offered on macOS and Linux. Anthropic supports the gateway on macOS for development only, and the page says so. On Windows LLM Router does not run a gateway, and the form offers only one that is already running.

You supply three things. LLM Router does not run or manage any of them:

- A `claude` binary that has the `gateway` command, on `PATH`, in `~/.local/bin`, or at a path you give.
- A PostgreSQL address for the gateway's own data, as `postgres://user:password@host/database`. A `/`, `?`, `#` or `%` in the password is written percent-encoded, a `#` as `%23`.
- An OpenID Connect client at your identity provider: the issuer address, a client id and a client secret. Register `http://127.0.0.1:<port>/oauth/callback` as its redirect address, with the port you give the gateway. The issuer must be an `https` address, or an `http` address on `localhost`, a `127.x.x.x` address or `::1`.

Open **Apps gateway**, click **Add gateway** when the form is not already open, and choose **One that LLM Router runs** under **Which gateway**. Fill in the name, the port, the issuer, the client id and secret, the Postgres address, the admin groups separated by commas, and the upstream. **Check** reads the draft and answers what is wrong with it: a port LLM Router or a listed gateway already uses, a port something else answers on, an issuer or a Postgres address it cannot accept, no `claude` found. When the binary can check a config file, LLM Router has it check the file the gateway would start from and shows its output as the gateway wrote it, with every secret hidden. That check does not reach the database, the identity provider or the upstream. **Create** is enabled after a check that lists no problems and whose config check, when one ran, passed. Any edit asks for a new check.

**Create** lists the gateway, stores its secrets in LLM Router's config database, writes its config as version 1 and starts it. The gateway listens on `127.0.0.1` only. LLM Router generates the gateway's signing secret itself. If a step fails, what the earlier steps wrote is removed. If LLM Router itself dies part way, the gateway stays listed and **Remove** deletes what was written. The first start runs the gateway's database migrations, so Create can take several seconds. A gateway that was created and then fails to start stays listed as crashed, and LLM Router tries again after a wait unless the start was refused before the process ran. Its **Process** section says how the process ended, and the gateway's own reason is in the log lines below.

The upstream is one of two:

- **This LLM Router.** LLM Router creates an API key named "Apps gateway <name>", marked as a trusted forwarder, and the gateway sends its requests to this LLM Router with that key. LLM Router then trusts the user the gateway names on each request, so use that key for nothing else. Do not delete that key under **API Keys**: the page does not warn that a gateway uses it, every request through the gateway then fails at once with "Invalid API key.", and the gateway's next start ends crashed with "The API key this gateway forwards with was deleted." LLM Router's own gateway must be running for requests to be answered. A gateway set up this way cannot also be imported as one of this LLM Router's providers.
- **An Anthropic API key.** The gateway sends its requests to Anthropic with the key you enter.

When the issuer or LLM Router as the upstream is at a loopback address (`localhost`, `127.x.x.x`, `::1`), LLM Router starts the gateway with its loopback guard off, and the Process section says so.

The config cannot be changed yet. Until a later release adds editing, a wrong value means removing the gateway and creating it again.

### The Process section

For a gateway LLM Router runs, the page has a **Process** section: whether it is running, starting, stopped or crashed, its pid, how often it was restarted, the gateway's own last messages from its log (start-up lines, warnings and errors) with secrets hidden, and the last ten things done to it with who did each. The sign-ins, requests and refusals the gateway records are in **Activity** instead. **Start** and **Stop** act on the process. A gateway that dies is started again after a wait that grows with each failure.

Two LLM Routers on one data folder see the same gateway, and only one of them runs it. The other shows which process runs it, offers no Start or Stop, and has Remove disabled. An LLM Router started with `--no-gateway` runs no gateway of its own: once the one that ran the gateway has quit and left it running, that page reads **Stopped** for a gateway that still answers.

**When LLM Router quits** sets what happens to the gateway:

- **Follow LLM Router: stop with the desktop app, keep running under a server**, the default: the desktop app stops the gateway when it quits, and `llmr serve` leaves it running and takes it over again at its next start.
- **Always stop** and **Always keep running** hold whichever LLM Router quits.

A quit that stops the gateway waits for it to finish its open requests, up to 30 seconds, and then ends it.

**Remove** stops the process and deletes the gateway's config, its secrets, its sign-in, the key made for it, its folder and its history of events, after showing that list and asking. A provider that was imported from the gateway is left in place.

The gateway's files are in `~/.llm-router/app-data/apps-gateways/<id>`: the rendered `gateway.yaml`, which holds `${NAME}` placeholders and no secret, `gateway.log`, and the gateway's own home and Claude config folder, so it never reads or writes your Claude files. The log is cut back to its newer half when it passes 8 MiB, only while an LLM Router is running the gateway. A gateway left running after its LLM Router quit, or watched by one started with `--no-gateway`, keeps adding to the log until an LLM Router runs it again.

### The Activity section

For a gateway LLM Router runs, the **Activity** section lists what the gateway itself recorded, newest first: sign-ins and renewed sign-ins, each request it served with the model, the upstream, the status and the time it took, what it refused and why, and caps that were set or removed, each with its time and the person when the gateway names one. An event LLM Router has no words for is shown by its name and its fields. **Show** narrows the list to **Sign-ins**, **Requests**, **Refused** or **Cap changes**. It lists only the newest 200 events and says so when there are more. It re-reads on **Check again** and after a **Start** or **Stop**, and does not update on its own.

The events come from the gateway's own log, so Activity reaches back only as far as that log does, and the section says how far: with the 8 MiB cap, roughly the last 12,000 to 25,000 requests. Every secret's value is hidden in the values of an event before it reaches the page, while the keys, the event's name and its time are shown as written, and when a secret cannot be read, the section shows nothing and says so.

Activity shows each person's e-mail and the address they connected from. Unlike **People**, it needs no gateway sign-in: everyone who can open this LLM Router's page can read it, as they can read the Process section. Cost per request is not in it: the gateway records it only when its config sets `admin.billing_group_tag`, which LLM Router does not set. Spend per person is under **Spend** and **People**.

A gateway that LLM Router does not run has no Activity section.

## Claude Code profiles on a gateway-pinned machine

A machine whose managed settings set `forceLoginMethod: "gateway"` or `allowedProviders: ["gateway"]` runs Claude Code against the gateway only; a session that authenticates with an API key or `apiKeyHelper` exits at startup. LLMR's Claude Code profile apply writes exactly that kind of authentication (an API key or `apiKeyHelper`), so before writing it reads the per-OS managed settings (`/Library/Application Support/ClaudeCode/managed-settings.json` on macOS, `/etc/claude-code/managed-settings.json` on Linux and WSL, `%ProgramFiles%\ClaudeCode\managed-settings.json` on Windows, plus `managed-settings.d/*.json` beside each) and the profile's own settings file. When either pins the machine, the apply is refused with:

```text
Claude Code on this machine is pinned to a Claude apps gateway by <key> in <file>. LLMR did not change <settings file>; sign Claude Code in to the gateway, or point the gateway's upstream at LLMR instead.
```

`<key>` is whichever of `forceLoginMethod` or `allowedProviders` pinned the machine. Managed settings delivered through a macOS plist or the Windows registry are not read. Sign Claude Code in to the gateway on such a machine, and route the gateway to LLMR as above.

## Try it locally

The repository ships a harness under `docker/claude-apps-gateway/` that runs PostgreSQL and a mock OpenID Connect issuer in Docker and the native `claude gateway` on the host, pointed at a local LLMR:

```bash
node scripts/claude-apps-gateway-dev.mjs --api-key <llmr-client-key>
```

`--load-test` replaces the upstream with the gateway's canned reply so the sign-in surface can be checked without LLMR. `--port`, `--dex-port` and `--upstream` move the gateway, the issuer and the LLMR endpoint. Every login through the mock issuer is `kilgore@kilgore.trout`; after one request, LLMR's Logs page shows that e-mail as the Gateway user, once the key the gateway uses is marked as a trusted forwarder. The script removes the containers and the rendered files when the gateway exits. Pass --keep to leave them.

## Use a gateway as an LLMR provider

The other direction also works. LLMR signs in to your organization's gateway and adds it as a provider, so every agent LLMR fronts (Codex, Kilo, OpenCode, Pi, Claude Code through a profile) reaches the organization's Claude models through the gateway.

1. Open **Providers**, click **Add**, and find **Import local agent provider** at the top of the dialog.
2. Enter the gateway URL (`https://` for a remote gateway; plain `http://` is accepted only for `localhost`, `127.0.0.1` or `[::1]`) and click **Sign in**.
3. LLMR opens the gateway's sign-in page in your browser and shows a code. Approve the sign-in there with your identity provider.
4. When the panel says the sign-in is confirmed, a **Claude apps gateway (host)** row appears. Click **Import**, pick models, and save.

The token names the developer who approved the sign-in, not LLMR. The gateway's spend limits and model allowlist for that developer therefore apply to every agent LLMR routes to this provider, and the model list LLMR imports is that developer's allowlist.

The session refreshes itself in the background. When the gateway refuses a refresh, for example after the developer is removed from the identity provider or the gateway's JWT secret rotates, requests to the provider fail with a message to sign in again. Signing in again from the same panel repairs a provider you already imported; there is no need to import it a second time.

To sign out, open **Providers → Add → Import local agent provider** and choose **Sign out** on the gateway's row. A provider imported from that gateway then fails with a message to sign in again. The gateway offers no revocation endpoint, so sign-out is local: it deletes the stored session, and the gateway's own session ends when its token expires. A request already in flight can finish. The gateway process LLM Router runs refreshes sessions on its own: if it is refreshing this one at that instant it can write the session back, and the row returns on the next scan, and it may keep a token it holds in memory until it restarts.

Verified 2026-11-01 against the local harness in load-test mode (`claude gateway` from Claude Code 2.1.316, LLMR commit `215c6d19`, `llmr serve` web UI): device sign-in, import, Check Connection on all 14 models, and a `/v1/messages` request through LLMR that returned the gateway's canned reply with `authorization` logged as `[redacted]`.

## Reference deployments

- [sample-claude-apps-gateway-on-aws](https://github.com/aws-samples/sample-claude-apps-gateway-on-aws): an AWS reference deployment of the gateway.
- Anthropic's documentation: [Claude apps gateway](https://code.claude.com/docs/en/claude-apps-gateway), [configuration](https://code.claude.com/docs/en/claude-apps-gateway-config), [spend limits](https://code.claude.com/docs/en/claude-apps-gateway-spend-limits).
