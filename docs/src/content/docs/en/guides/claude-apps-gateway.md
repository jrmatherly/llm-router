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

Open **Apps gateway** under **Setup**, after **Providers**. Click **Add gateway** and enter a name and the gateway's address: `https://`, or plain `http://` for `localhost`, `127.0.0.1`, `[::1]` or a name that `LLMR_APPS_GATEWAY_HTTP_HOSTS` lists (see [Plain http to a private network's names](#plain-http-to-a-private-networks-names)). LLMR keeps the address as its origin, so a path is dropped, and refuses a second gateway at the same address.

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

To change the config afterwards, see [Change a gateway's config](#change-a-gateways-config).

### The Process section

For a gateway LLM Router runs, the page has a **Process** section: whether it is running, starting, stopped or crashed, its pid, how often it was restarted, the gateway's own last messages from its log (start-up lines, warnings and errors) with secrets hidden, and the last ten things done to it with who did each. The sign-ins, requests and refusals the gateway records are in **Activity** instead. **Start** and **Stop** act on the process. A gateway that dies is started again after a wait that grows with each failure.

Two LLM Routers on one data folder see the same gateway, and only one of them runs it. The other shows which process runs it, offers no Start or Stop, and has Remove disabled. An LLM Router started with `--no-gateway` runs no gateway of its own: once the one that ran the gateway has quit and left it running, that page says "Running as process `<pid>`. No LLM Router is watching it, so it is not restarted if it exits. Start takes it over."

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

## Change a gateway's config

For a gateway LLM Router runs, the page has a **Config** section after **Process**. A gateway on another machine has one too, after **Supervisors**: see [Manage a gateway on another machine](#manage-a-gateway-on-another-machine), which says where its config differs from what follows.

### Versions and the draft

The config is kept as numbered versions. **Create** wrote version 1. The section lists every version, newest first, with its state, who saved it, its note and a time. The time is when the version was last saved or changed state, so a superseded version shows when it was replaced. The states are:

- **Active** is the version the gateway runs.
- **Draft** is the one version you can edit. A gateway has at most one.
- **Publishing** is a draft whose publish is under way.
- **Superseded** was active before a later version replaced it.
- **Failed** was published and the gateway did not come up on it.

When a draft exists, the form opens on it and there is no **Edit** button. Otherwise click **Edit** to open a form filled from the active version. Change what you need and click **Save draft**. The draft takes the next number. Nothing reaches the gateway until you publish. **Discard draft** deletes the draft, and the new secret values it holds, after asking.

The form has the issuer, the client id, the client secret, the Postgres address, the Anthropic API key when that is the upstream, the groups claim, the session length in hours, the drain time in seconds (1 to 120), the admin groups, the allowed email domains, the allowed groups, whether the built-in models are included, the signing secrets, a raw block and a note. A secret's field is empty and reads "A value is saved." Leave it empty to keep the saved value, or type a new one. The page never shows a saved value.

If someone else saved the draft after you opened it, your save or publish answers "The draft changed since you opened it." Click **Load the draft again** to see what changed. If they published it before you clicked **Publish**, the check answers "The gateway has no draft." If they published it after your confirmation appeared, your publish answers that only the draft is published. A publish or a rollback sends the draft as its confirmation showed it, so a draft saved after the confirmation appeared is refused the same way, never published or replaced unseen.

When the gateway's `claude` is older or newer than the release the form's fields were written for, the section says so. An older gateway can fail the check on a field it does not know. A key added in a newer release goes in the raw block.

### The raw block

The top-level keys the form has no field for go in **Raw block**, typed as one JSON object, such as `managed`, `models`, `access_control`, `pricing`, `telemetry`, `limits`, `timeouts`, `rate_limits`, `enforcement` and `login_notice`. LLM Router checks only that it is a JSON object with no `${` and no block it writes itself. The gateway checks the rest.

The block is stored and exported as you type it, so do not put a secret in it. LLM Router cannot tell a token typed into a policy from any other text. The block may not hold `${`, and it may not hold a block that LLM Router writes itself: `listen`, `oidc`, `session`, `store`, `upstreams`, `admin` or `auto_include_builtin_models`.

### What a publish does

**Check** and **Publish** work on the saved draft, so save first. **Check** stops nothing. It finds the `claude` binary, reads every secret the draft names and, when the binary can check a config file, has it check the draft's file.

**Publish** runs the same check, then asks. The confirmation names the version and says "It is tried beside the live gateway first, and the gateway restarts on it only if the trial passes." It also says how long connections can be refused. Click **Yes, publish**. LLM Router then does these steps in order:

1. It decides who is publishing. See [Who may publish](#who-may-publish).
2. It runs the check again. A problem ends the publish here with its reason, and with the gateway's own lines when its check failed.
3. It starts a second gateway process on a spare port of `127.0.0.1`, with the draft's config and the live gateway's database. Only the port differs. It waits for that process to be ready, then ends it. The live gateway serves throughout.
4. When that trial passes, it ends the live process, starts the gateway on the new version and waits for it to be ready. The old process gets its drain time to finish open requests. While the gateway restarts, connections are refused for up to the drain time, and a reply still streaming at the end of it is cut. People stay signed in across the restart as long as the signing secret that signed their tokens is still in the list.
5. When the gateway is ready, the new version is **Active** and the one before it **Superseded**.

A publish ends in one of four ways, or with an error. After an error the page shows it and reads the gateway again.

- **Published.** "Version N is live. The gateway restarted on it." While the gateway runs, a draft that is the same config as the active version becomes active with no trial and no restart, and the page says the gateway did not restart. On a gateway that crashed, such a draft is still tried and started.
- **Refused.** "Nothing was published." followed by the reason. No process was touched. The draft is unchanged, except after a rollback refused by the check or later, which has already replaced the draft with its copy. A publish to a gateway you stopped is refused with "Start the gateway to publish." A gateway that crashed is published to, with a start in place of the restart.
- **Failed.** The trial failed, or the gateway did not become ready on the new version and LLM Router put the previous version back. The active version stays active. If it failed after the restart, the gateway was started again on the active version. The version is **Failed** and its row shows the gateway's last lines, with secrets hidden. Click **Copy to draft** on it to correct it and publish again.
- **Outage.** The trial failed and a trial of the active version failed as well, or the gateway came back on neither version. The fault is then likely outside the config, such as the database or the identity provider. The version is the draft again. When the gateway is down after it, LLM Router keeps trying to start the active version.

### What is checked after a publish

A gateway that starts is not proof that its config is right. After a publish that restarted the gateway, LLM Router makes three requests from outside and shows each as passed, failed or skipped:

- **Reachable with no token.** A healthy gateway refuses the request for its missing token. A gateway whose address rule blocks LLM Router refuses it for the address, and the check fails. LLM Router makes this request itself, so it shows in **Activity** as a refused request for `/v1/models` with a missing token, and the result says so.
- **Models with your sign-in.** The model list, asked as you.
- **Admin read with your sign-in.** An admin request, asked as you.

The last two are skipped with "No one is signed in." when you published without a sign-in. A failed check changes nothing: the version stays active. To go back, click **Roll back to version N** in the result, which shows once the list has the new version as active, or **Roll back to this version** on the version before it.

Four faults pass every check, and the page says so after each publish that restarted the gateway: "No check can find, before a person signs in, a wrong client secret, an upstream that does not answer, an address rule that admits no one, or admin or allowed groups that no one is in." Sign in through the gateway yourself after a publish that touched any of them.

### Who may publish

Every publish and every rollback needs you to be signed in to the gateway, under **Signed in**, as a person the gateway treats as an admin. LLM Router asks the gateway at the moment of the publish. A stored admin key is not enough, because it names no person. Without an admin sign-in the publish is refused with "Sign in to this gateway as an admin to publish." When LLM Router could not ask the gateway whether you are an admin, the refusal says "LLM Router could not check whether you are an admin of this gateway", with the reason when it has one. When it could not load your stored sign-in, the refusal gives the reason.

A publish goes through without an admin in three other cases, so that a gateway nobody can sign in to can still be repaired:

- The gateway is down: it crashed, or it runs and is not ready or not reachable. A gateway you stopped does not count. A start that fails leaves the gateway crashed, so anyone who can make its start fail on its machine, for example by holding its port, can then publish without an admin.
- The active version names no admin group, so the gateway has no admin to ask. The confirmation of a publish that removes the last admin group says "After this, the gateway names no admin group, and a publish will need no admin."
- Sign-in is failing: the gateway's log holds a failed sign-in after the active version went live, and no successful sign-in or renewed sign-in since the active version went live.

LLM Router records every publish and rollback with who made it, the version, which of the four reasons allowed it and how it ended. A refused one writes no record. The **Process** section shows that in its list of things done to the gateway, as "as a gateway admin" or, for example, "without an admin, because the gateway was down". Saving a draft, discarding it, **Copy to draft**, **Check** and **Export** need no admin.

In the web interface (`llmr serve` or Docker) the web token is the outer gate, and whoever holds it can already read LLM Router's config database and end processes on the machine. The rule is a check and a record for the people who share that token. It is not a wall against one of them. A gateway can still be removed and created again with any config.

### Rotate the signing secret

The gateway signs its tokens with the first signing secret and accepts a token signed with any secret in the list. To rotate:

1. Tick **Put a new signing secret first**, save the draft and publish. LLM Router generates the new secret. Tokens from before stay valid, because the old secret is still in the list.
2. To retire the old secret, open the form again, tick **Drop signing secret 2**, save and publish. A token signed with a dropped secret is refused.

The first secret cannot be dropped, so dropping the old one takes a second save, after the save that put the new one first. When a version no longer holds the secret that signs today's tokens, the publish confirmation warns that every access token is refused at once, and that a person is back when their client refreshes or signs in again.

### Roll back

Click **Roll back to this version** on a superseded version. LLM Router copies that version into a new draft, with the note "Rollback to version N", and publishes it by the same steps and the same rule for who may publish. The copy replaces a draft that exists, and the confirmation names that draft and which of its secrets have new values, never a value. When the form holds unsaved changes, the confirmation says the rollback discards them. A refusal before the copy is made changes nothing. After the copy, a refusal, an outage or an error leaves the copy as the draft, and a failed trial or restart marks the copy **Failed** and leaves no draft.

Every version but a discarded or replaced draft is kept, and a secret's value is kept in LLM Router's config database for as long as any version names it. They go when the gateway is removed. So a rollback can put back a signing secret that was rotated out: if you rotated a secret because it leaked, do not roll back to a version from before the rotation.

### Export a version

**Export** on any version shows its rendered `gateway.yaml` in a text area, with a **Copy** button. It is not downloaded as a file. The text holds `${NAME}` placeholders and no secret's value, and the line above it names the variables to set where a gateway reads the file.

### What cannot be edited

- **The port and the host.** The gateway's listed address, its stored sign-ins and the redirect address at your identity provider all hold the port, and the trial runs on another port, so it cannot test a change of port. The gateway listens on `127.0.0.1` only. To move a gateway, remove it and create it again.
- **The kind of upstream.** A gateway created with **This LLM Router** or **An Anthropic API key** keeps that upstream, because the key a gateway forwards to LLM Router with is made only by **Create**. The Anthropic API key's value can be changed. The gateway's other kinds of upstream have no fields.
- **Admin keys.** The `admin` block holds the admin groups and nothing else. An admin key is a secret, and the raw block may not hold one.

## Manage a gateway on another machine

LLM Router can also keep the config of a gateway that runs on another machine, or on several machines as replicas. On each of those machines a supervisor, `llmr apps-gateway-supervisor`, runs the gateway. It asks LLM Router for the active version, tries each new one beside the running gateway on its own machine as [What a publish does](#what-a-publish-does) describes, and reports the result. When LLM Router cannot be reached, the supervisor keeps running the last version that ran there, and restarts the gateway when it dies.

The gateway's secrets live on its own machine, as variables of the supervisor's environment. LLM Router stores only their names, so it never sees a secret's value, and neither does anyone who reads its page or its config database.

This needs `llmr serve` or the Docker image. The desktop app runs no server that a supervisor could reach.

### Turn the supervisor API on

Supervisors ask LLM Router on a port of its own, the supervisor API, which is off until you give it a port. Start LLM Router with `--supervisor-api-port <port>`, or set `LLMR_SUPERVISOR_API_PORT`. Its host is `127.0.0.1` unless you give `--supervisor-api-host <host>` or set `LLMR_SUPERVISOR_API_HOST`. Nothing about it is stored: it is on for as long as LLM Router runs with it.

At start, beside the address of the web interface, LLM Router prints:

```text
The supervisor API is running at http://0.0.0.0:3460/
```

The default host, loopback, is reached only from the same machine. A container on Docker Desktop or OrbStack can reach the host's loopback through `host.docker.internal`, but a supervisor on another machine, or in a container on another host, cannot. When the supervisors are elsewhere, the host is `0.0.0.0` or an address of the machine. The supervisor API needs no `--allow-remote`, because its token is not the web token: a supervisor's token reads a version and reports on it, and nothing else. When the host is not loopback, LLM Router warns on every start:

```text
Warning: the supervisor API listens on 0.0.0.0, which is not loopback. Supervisors poll it in plain http, which carries their token in the clear, and it checks nothing but a supervisor's token. Keep it on a network you trust.
```

### Add the gateway and write its config

Add the gateway as for any other: **Add gateway**, then **One that is already running** under **Which gateway**, with its name and the address people reach it at. Open it. Its **Config** section says "This gateway has no config in LLM Router yet." and offers a form.

The form has the fields of [Change a gateway's config](#change-a-gateways-config), with these differences:

- **Listen host** is one of `0.0.0.0`, `::`, `127.0.0.1`, `::1` or `localhost`, and starts as `0.0.0.0`. The gateway answers only on its listen host, and its supervisor asks it on loopback whether it is ready, so no other host could ever read as ready. To limit who reaches a gateway that listens on `0.0.0.0`, put a firewall in front of it, or set `access_control.allow_cidrs` in the raw block.
- **Listen port** is the port on the gateway's machine.
- **Public address** is where people reach the gateway, and starts as the address you added it with. It is the gateway's `public_url`, so register `<public address>/oauth/callback` at your identity provider. It must be `https`, or `http` on a loopback address.
- Each secret is a variable name, not a value: **Client secret variable**, **Postgres address variable**, **Signing secret variable**, and **API key variable** for the upstream's key. Every name begins with `GATEWAY_SECRET_`, followed by 1 to 48 of `A` to `Z`, `0` to `9` and `_`. The prefix is the operator's consent: without it, whoever can publish could name any variable of that machine, a cloud credential say, as the upstream's key, and have the gateway send it to an address of their choosing. The gateway itself gets only the variables its version names, with `PATH` and the proxy variables.
- The upstream is Anthropic's API with a key, or, with **The upstream is LLM Router at an address** ticked, an LLM Router at the **LLM Router address** the gateway's machine reaches it at. For the second, make a key under **API Keys**, mark it as a trusted forwarder, and set it on the gateway's machine as the variable you name. The address must be `https`, `http` on loopback, or `http` on a name that `LLMR_APPS_GATEWAY_HTTP_HOSTS` lists. LLM Router cannot tell when that address is its own, so a gateway whose upstream is this LLM Router must not also be imported as one of this LLM Router's providers: each request would go round between the two.

**Create config** writes the config as version 1, active at once, since no supervisor has run anything yet. The listen host and port, and the public address, cannot be changed afterwards, as for a gateway LLM Router runs.

Creating the config follows [Who may publish](#who-may-publish), read from the supervisors (see [Publish, cancel and roll back](#publish-cancel-and-roll-back)). A gateway that does not run yet does not answer at its address and has no supervisor, so it counts as down and needs no sign-in. A gateway that already runs, by hand, and answers ready needs a gateway admin. If its sign-in is broken, no one can be that admin, so stop it on its own machine first. LLM Router can then give it a config and a supervisor.

### Add a supervisor and start it

Add one supervisor for each machine that runs the gateway. Under **Supervisors**, type a name of 1 to 40 lower-case letters, digits and `-`, and click **Add supervisor**. A name is never given twice for a gateway, not even after a revoke. Adding a supervisor needs a signed-in gateway admin, except for the first supervisor a gateway ever has, revoked ones counted, and except when the active version names no admin group. Without that rule, whoever holds the web token could add a supervisor of their own and have it report a version as running that no gateway ever tried.

The page then shows the supervisor's token once, with the environment and the command to start it with. Copy them before you click **Done**: LLM Router keeps only a hash of the token. On the gateway's machine:

```bash
export LLMR_SUPERVISOR_TOKEN_FILE=/etc/llmr/edge-1.token  # a file that holds the token
export GATEWAY_SECRET_CLIENT_SECRET=...                    # each variable the config names
llmr apps-gateway-supervisor --llmr-url http://10.0.0.5:3460 --state-dir /var/lib/llmr-supervisor --allow-http
```

- **The token** comes from the file named by `--token-file` or `LLMR_SUPERVISOR_TOKEN_FILE`, else from `LLMR_SUPERVISOR_TOKEN`, and never from the command line. The supervisor removes both variables from its environment before it starts anything, so the gateway never inherits them. A file that cannot be read, or is empty, stops it with the file's path.
- **`--llmr-url`** (`LLMR_SUPERVISOR_URL`) is the supervisor API's address as this machine reaches it. It must be `https`, or `http` on loopback.
- **`--allow-http`** (`LLMR_SUPERVISOR_ALLOW_HTTP=1`) accepts plain `http` to another host, and the supervisor warns about it on every start. See [What crosses the network](#what-crosses-the-network).
- **`--state-dir`** (`LLMR_SUPERVISOR_STATE_DIR`) is a folder of the supervisor's own, which holds its store, the versions it ran and the gateway's files. It is refused when it is the home folder, so that it never touches the config of an LLM Router on the same machine.
- **`--claude`** (`LLMR_SUPERVISOR_CLAUDE`) is the `claude` binary that runs the gateway, else `claude` on `PATH`. LLM Router ships no `claude` binary, so you install it on each machine.

Once the supervisor asks, its row shows which version its gateway runs, what it is applying, and the last version that failed there with the gateway's own lines. A row says when another machine was refused on the same token: one token runs one machine. A supervisor not seen for 10 minutes reads as not seen since then.

### What a supervisor's token can do

A token asks for the gateway's active version and the version it is to try, and reports what its gateway runs, whether a version failed there, and whether sign-ins there succeed or fail. A version holds variable names and no secret's value, so a token reads no secret. It cannot open the page, call the web interface or reach another gateway.

Its reports count, though. A supervisor's report settles a publish, so a stolen token can report a version as running that never ran, or a failed sign-in that makes a publish need no admin. Revoke a token you think is stolen.

### What crosses the network

With `http`, the token crosses the network in the clear, in each poll, and so do the versions, which hold no secret's value. Anyone who can read that traffic can take the token and send false reports. Use `--allow-http` only on a network you trust, such as a private container network, and `https` everywhere else, for example with a proxy in front of the supervisor API.

### Plain http to a private network's names

A gateway's address and an LLM Router upstream's address must be `https`, or `http` on loopback. In a Compose file neither is loopback: LLM Router reaches the gateway at its service name, such as `http://gateway:8080`, and the gateway reaches LLM Router at `http://llmr:8080`. `LLMR_APPS_GATEWAY_HTTP_HOSTS` lists the names that these two addresses may reach in plain `http`:

```bash
LLMR_APPS_GATEWAY_HTTP_HOSTS=gateway,llmr
```

- **Where it is set.** In the environment of `llmr serve`, the Docker image and each supervisor, and nowhere else. Nothing stores it, and no page or RPC sets it, so whoever holds the web token or may publish cannot widen it. Each side lists the names it reaches: LLM Router lists the gateway's name and the upstream's, and a supervisor lists the upstream's. A supervisor that does not list its version's upstream refuses that version, keeps running what it ran, and says why: `This machine does not list llmr in LLMR_APPS_GATEWAY_HTTP_HOSTS, so its gateway may not reach http://llmr:8080 in plain http.`
- **What a name is.** One name of 1 to 63 of `a` to `z`, `0` to `9` and `-`, compared in lower case with the address's host. An entry with a dot, a colon, a slash or a `*`, and an IP address, is ignored, so `gw.example.com` cannot be listed. Each start names what it ignored and why.
- **What it opens.** A gateway recorded at a listed name, with every call LLM Router makes to it, and an LLM Router upstream at a listed name.
- **What it never opens.** The issuer and the public address keep their rule, because a person's browser and a developer's client reach them, and neither can reach a service name. So does the sign-in address a gateway hands to a browser. The supervisor's `--llmr-url` has a way out of its own, `--allow-http`.
- **What crosses in the clear.** On LLM Router's reads of the gateway, a signed-in admin's access and refresh tokens and the static admin key. From the gateway to LLM Router, the forwarder key, whose holder can name any person to LLM Router, and every prompt and reply. On one host's Docker network that traffic stays inside the host, where root on the host, or a compromised container on that network, may read it: the trust a Compose file already places in Postgres's password. A name is not a network, though: a single name can resolve to a machine on your LAN through a search domain, and then the same traffic crosses the wire in the clear.

LLM Router warns on every start, and a supervisor prints the same warning for its side:

```text
Warning: LLMR_APPS_GATEWAY_HTTP_HOSTS accepts gateway, llmr in plain http as a gateway's address and as a gateway's LLM Router upstream, so a gateway admin's sign-in tokens and admin key, the forwarder key, and every prompt and reply cross that network in the clear. A name is not a network: list only names of a private network you trust.
```

The desktop app also reads the variable from its environment and accepts the names, but prints no warning.

Three things follow:

- Every LLM Router process that has the variable accepts the names, the provider import included.
- Taking the variable away hides more than the record. LLM Router skips the gateway's record and logs `[config] The stored gateway "Compose" is skipped: its address is plain http to gateway, which LLMR_APPS_GATEWAY_HTTP_HOSTS does not list.` Every version and draft whose upstream is at a listed name then reads as "cannot be read", with a reason that names the host and the variable, whether or not its record still lists. Each supervisor's poll then fails: 503 with that reason while the gateway's record still lists, and 401, as for an unknown token, once the record is skipped. The gateways keep running what they run. Nothing is deleted, and it all reads again once the variable is back.
- A gateway at a listed name can be imported as a provider of this LLM Router, and when its upstream is this LLM Router, each request would go round between the two. LLM Router does not catch that, so do not import it.

### Publish, cancel and roll back

Edit, **Save draft**, **Check** and **Publish** work as for a gateway LLM Router runs, with these differences:

- **Check** only renders the draft. The gateway that would judge it is on another machine.
- **Publish** is refused when no supervisor has asked in the last 2 minutes, with "No supervisor is asking for versions. Start one, or check its address and token." When a supervisor asks but LLM Router refuses its reports, the refusal names it instead: "The supervisor edge-1 asks for versions, but LLM Router refuses its reports:", then the reason. A report that is refused settles no turn, so that supervisor does not count.
- The version becomes **Publishing**, and the page waits. At its next poll one supervisor takes it, tries it beside its gateway and restarts its gateway on it only if the trial passes. Then the version is **Active**, and the other supervisors follow one at a time, so at most one replica restarts at once. A supervisor asks every 30 seconds, and every 5 seconds for 2 minutes after a version settles, so a publish can wait up to 30 seconds before it starts. The checks from outside run when the page sees the version become active.
- When the trial fails there, the version is **Failed** with the gateway's lines, and every gateway keeps the version it ran. When the fault is on that machine and not in the config, such as a database that is down, the version is the draft again, and the supervisor's row says so.
- **Cancel the publish** puts the version back to the draft. A supervisor in the middle of trying it finishes, then returns to the active version.
- A supervisor that holds a version and stops answering keeps it for 8 minutes, which is longer than the longest publish. After that the next supervisor to ask takes it over, and the page says when.
- **Roll back** works the same way, through the supervisors.
- To rotate the signing secret, set the new secret on every machine first, then type its variable's name in **Add a signing secret**, which puts it first, and publish. Drop the old one in a later publish, as in [Rotate the signing secret](#rotate-the-signing-secret).

Without a signed-in admin, a publish to a gateway on another machine goes through in the three cases of [Who may publish](#who-may-publish), read from the supervisors: the gateway is down when no supervisor that asked in the last 2 minutes reports its gateway running and LLM Router's own read of the address is not ready, and sign-in is failing when a supervisor reports a failed sign-in since the active version went live and none reports a successful one. The record then names the supervisor whose report it rested on.

### Revoke a supervisor or remove the gateway

**Revoke** on a supervisor's row refuses its token from its next poll. Its gateway keeps running as it is, so stop it on its own machine. A revoke needs a signed-in admin, except in the three cases of a publish.

**Remove** deletes the gateway's versions, its record, its supervisors and its history of events. Each supervisor then keeps its gateway running as it is, and LLM Router refuses it from then on. Stop each on its own machine.

### When a supervisor stops

A supervisor told to stop (SIGTERM or SIGINT) stops its gateway, with the version's drain time for open requests, and exits. Told twice, it exits at once. A stop that arrives during a publish waits for the publish to end first, and a publish can take a little over 5 minutes. So give a supervisor a grace period of the longest publish plus the drain, about 8 minutes, and not the drain alone: anything shorter can kill the gateway in the middle of a swap.

### In containers

The repository's `docker/claude-apps-gateway/deploy/` folder is a supported Compose shape: LLM Router, Postgres and one gateway whose supervisor takes its versions from that LLM Router. One `docker compose up` takes a clean machine to a ready gateway, and a version you publish on the page then lands on it.

| Service | What it is |
|---|---|
| `llmr` | LLM Router's image, with its data volume. Its page is on `127.0.0.1:3458`, or the port `LLMR_PORT` sets. Its supervisor API listens on `0.0.0.0:3460` inside the Compose network, and no host port is published for it. |
| `postgres` | The gateway's database. Its one user owns the database, so the gateway creates and alters its own tables at boot. No host port is published. |
| `init` | A one-shot service on LLM Router's image. It makes the gateway's record, its config and its first supervisor, writes that supervisor's token into a volume, and exits. |
| `gateway` | An image built on your machine from LLM Router's image plus a verified `claude`. Its first process is the supervisor. Its address is `127.0.0.1:18081`, or the port `GATEWAY_PORT` sets. |

#### Start it

1. Set `LLMR_IMAGE` to an LLM Router image that holds the supervisor: 10.0.0 or later, such as `ghcr.io/jrmatherly/llm-router:10.0.0@sha256:16669cfb04e7899412b94b9e9823604530a8a4b84ff681d00da4feb277725ff7`. An image built from a checkout with `docker build -t llm-router:local .` works too, with the default `docker` driver of buildx: a `docker-container` builder cannot see a local tag.
2. Register a client at your identity provider, with `<GATEWAY_PUBLIC_URL>/oauth/callback` as its redirect address.
3. In the folder, run `cp .env.example .env` and fill in every line. Each secret you generate names its command on its line, such as `openssl rand -hex 32`. `OIDC_CLIENT_SECRET` is the one your identity provider gave the client. Compose stops `up` with the name of any line left empty. Use hex for `POSTGRES_PASSWORD`, as its line's command makes, because it goes into the gateway's Postgres address.
4. Run `docker compose up -d --wait`.

A fresh LLM Router has no provider and records no requests. Add a provider on **Providers** before a request through the gateway can get an answer, and turn on request logs to see each request with the person who sent it.

`up` builds the gateway image on your machine, because LLM Router publishes no image with a `claude` binary in it. The build checks the binary against Anthropic's signed manifest, as [The gateway image](#the-gateway-image) says. The gateway is built again at every `up`, from the build cache, so a changed `LLMR_IMAGE` never leaves it on an older LLM Router.

#### What `init` does and holds

`init` waits for LLM Router's health check, then calls LLM Router's web interface with the web token. It saves `GATEWAY_UPSTREAM_KEY` as a trusted-forwarder API key, adds the gateway at `http://gateway:8080`, creates its config with your issuer, client, public address and admin group, and adds the supervisor `gateway-1`. A gateway's first supervisor and the config of a gateway that does not answer need no signed-in admin, so no one signs in for this. `init` writes the token into the `gateway-token` volume, readable only by the supervisor's user, and the gateway starts once `init` exits 0.

`init` holds the web token, which is full access to LLM Router, and the gateway's upstream key, whose holder can name any person to LLM Router. Keep `.env` out of version control: it is git-ignored and docker-ignored in the repository.

A second `up` changes nothing: `init` asks LLM Router whether the token in the volume still works, prints `Nothing to do.` and exits. It never makes a token over one that exists. It saves `GATEWAY_UPSTREAM_KEY` again when you change it in `.env`. `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `GATEWAY_PUBLIC_URL` and `GATEWAY_ADMIN_GROUP` are read only when `init` creates the config: change them later in a draft on the page, and publish it.

#### The addresses

Two addresses are Compose service names in plain `http`: LLM Router reaches the gateway at `http://gateway:8080`, and the gateway reaches LLM Router, its upstream, at `http://llmr:8080`. Each needs its name in `LLMR_APPS_GATEWAY_HTTP_HOSTS`, which the Compose file sets on both sides, as [Plain http to a private network's names](#plain-http-to-a-private-networks-names) says, with what then crosses the network in the clear. The `llmr` service sets `dns_search: .`, so Docker gives it no search domains of the host's, and a name such as `gateway` is looked up only as itself. The proof on OrbStack, which gives containers no search domains anyway, could not show a difference.

The issuer and the public address must be real ones. A person's browser and a developer's client reach both, and neither can reach a service name. The issuer must also be reachable from inside the gateway's container, so a loopback issuer does not work. The public address may be `http://127.0.0.1:<GATEWAY_PORT>` for a trial on one machine. Use `https` everywhere else.

#### When `init` stops

`init` exits 1 and the gateway does not start in a few cases. These are the ones you can meet in normal use:

- **LLM Router does not know the token in the volume, and lists no gateway at `http://gateway:8080`.** First check that `LLMR_APPS_GATEWAY_HTTP_HOSTS` on the `llmr` service lists `gateway`, since LLM Router skips a record at an unlisted name and then refuses its token too. Otherwise the gateway was removed on the page, or LLM Router's data volume was replaced, and the token and the gateway's state folder belong to a gateway the store no longer holds. Run `docker compose down`, remove this project's `gateway-token` and `gateway-state` volumes, and run `up` again, which makes everything anew.
- **LLM Router refuses the token, and the gateway is listed.** Its supervisor was revoked on the page. Add a supervisor there and put its token into the volume as `supervisor.token`, readable by uid 10002 only.
- **The token volume is empty and the gateway already has a supervisor.** A token is shown once. Add a supervisor on the Apps gateway page and put its token into the volume the same way. Or remove the token volume, the state volume and the gateway on the page. When every supervisor of the gateway is revoked, `init` says so, and the same two ways out apply.
- **LLM Router did not keep the upstream key as a trusted forwarder.** Another of its API keys likely has the same value. Generate a new `GATEWAY_UPSTREAM_KEY`.

A config that LLM Router refuses prints each problem on its own line, and any other refusal prints LLM Router's own reason.

#### Run it

- **After a reboot or a restart of Docker,** run `docker compose up -d`. `llmr` and `postgres` come back by themselves. The gateway does not, because Docker does not restart an `on-failure` container with the daemon, and a supervisor stopped by the daemon exits 0.
- **Back up four volumes together:** LLM Router's data, `gateway-token`, `gateway-state` and Postgres's. A restore of mixed ages can leave a token the store never issued.
- **Move the binary's pin.** Change `CLAUDE_VERSION` in `.env` and run `docker compose up -d`. The gateway migrates its own schema at boot.
- **A new signing key from Anthropic** shows as a refused fingerprint in the build. Check the [setup page](https://code.claude.com/docs/en/setup#binary-integrity-and-code-signing), then set `CLAUDE_KEY_FINGERPRINT`.
- **A second replica** is a second gateway service with a state volume of its own, and a supervisor you add on the page, which needs a signed-in admin. Put its token into its own token volume by hand.
- **Anonymous volumes.** The `init` and `gateway` containers each carry an unused anonymous volume from the base image's `VOLUME /data`. `docker compose down -v` removes them with the rest.

The Compose file's services, cut to what explains them:

```yaml
services:
  llmr:
    image: ${LLMR_IMAGE:?set LLMR_IMAGE in .env}
    environment:
      LLMR_APPS_GATEWAY_HTTP_HOSTS: gateway,llmr
      LLMR_SUPERVISOR_API_HOST: 0.0.0.0
      LLMR_SUPERVISOR_API_PORT: "3460"
    dns_search: .
  init:
    image: ${LLMR_IMAGE:?set LLMR_IMAGE in .env}
    user: "0"
    entrypoint: ["node", "/init.mjs"]
    restart: "no"
  gateway:
    build:
      context: .
      args:
        CLAUDE_VERSION: ${CLAUDE_VERSION:?set CLAUDE_VERSION in .env}
        LLMR_IMAGE: ${LLMR_IMAGE:?set LLMR_IMAGE in .env}
    pull_policy: build
    environment:
      LLMR_APPS_GATEWAY_HTTP_HOSTS: llmr
      LLMR_SUPERVISOR_ALLOW_HTTP: "1"
      LLMR_SUPERVISOR_STATE_DIR: /state
      LLMR_SUPERVISOR_TOKEN_FILE: /token/supervisor.token
      LLMR_SUPERVISOR_URL: http://llmr:3460
    stop_grace_period: 8m
    restart: "on-failure:5"
```

The supervisor exits 2 for a token file or a state folder that will not mend by itself, so the gateway is tried five times and then stays down with its message in the log. A token LLM Router refuses is no exit: the supervisor logs the answer and keeps asking. The one refusal that ends it is a token of another gateway than the one its state folder holds: LLM Router refuses it before it writes anything, and the supervisor exits 2, before it starts the version its state folder holds. The grace period of 8 minutes is the longest publish plus the drain, as [When a supervisor stops](#when-a-supervisor-stops) says.

#### The gateway image

The repository's `docker/claude-apps-gateway/deploy/Dockerfile` builds the gateway image from LLM Router's own image plus a pinned `claude`, with a user of its own:

```dockerfile
# The operator's gateway image: LLM Router's image plus a pinned claude, checked as
# https://code.claude.com/docs/en/setup#binary-integrity-and-code-signing describes.
ARG LLMR_IMAGE

FROM node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS fetch
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl gnupg && rm -rf /var/lib/apt/lists/*
ARG CLAUDE_VERSION
ARG CLAUDE_KEY_FINGERPRINT=31DDDE24DDFAB679F42D7BD2BAA929FF1A7ECACE
ARG TARGETARCH
WORKDIR /fetch
RUN set -eu; \
  fail() { echo "claude: $*" >&2; exit 1; }; \
  [ -n "${CLAUDE_VERSION:-}" ] || fail "set the build argument CLAUDE_VERSION to the release to install, such as 2.1.337"; \
  case "${TARGETARCH:-}" in amd64) platform=linux-x64 ;; arm64) platform=linux-arm64 ;; *) fail "there is no claude build for the platform '${TARGETARCH:-}'" ;; esac; \
  export GNUPGHOME=/fetch/gnupg; mkdir -m 700 "$GNUPGHOME"; \
  key=https://downloads.claude.ai/keys/claude-code.asc; \
  base=https://downloads.claude.ai/claude-code-releases/$CLAUDE_VERSION; \
  curl -fsSL "$key" -o key.asc || fail "could not fetch the signing key from $key"; \
  gpg --batch --quiet --import key.asc || fail "could not import the signing key from $key"; \
  gpg --batch --with-colons --fingerprint | awk -F: '$1 == "pub" { primary = 1; next } $1 == "fpr" && primary { print $10 } { primary = 0 }' \
    | grep -qx "$CLAUDE_KEY_FINGERPRINT" || fail "the key at $key is not $CLAUDE_KEY_FINGERPRINT. If the setup page lists a new key, set CLAUDE_KEY_FINGERPRINT to it"; \
  curl -fsSL "$base/manifest.json" -o manifest.json || fail "there is no manifest for $CLAUDE_VERSION at $base/manifest.json"; \
  curl -fsSL "$base/manifest.json.sig" -o manifest.json.sig || fail "there is no signature for $CLAUDE_VERSION at $base/manifest.json.sig"; \
  gpg --batch --list-packets manifest.json.sig 2>/dev/null | grep '^:' | grep -qv '^:signature packet:' && fail "manifest.json.sig is not a detached signature"; \
  gpg --batch --status-fd 1 --verify manifest.json.sig manifest.json > verify.txt 2>/dev/null || fail "the manifest of $CLAUDE_VERSION is not signed by $CLAUDE_KEY_FINGERPRINT"; \
  grep -q "^\[GNUPG:\] VALIDSIG $CLAUDE_KEY_FINGERPRINT " verify.txt || fail "the manifest of $CLAUDE_VERSION is not signed by $CLAUDE_KEY_FINGERPRINT itself"; \
  grep -q "^\[GNUPG:\] GOODSIG " verify.txt || fail "the signature on the manifest of $CLAUDE_VERSION has expired, or its key is revoked"; \
  version=$(node -e 'process.stdout.write(String(JSON.parse(require("fs").readFileSync("manifest.json", "utf8")).version))') || fail "the manifest of $CLAUDE_VERSION is not JSON"; \
  [ "$version" = "$CLAUDE_VERSION" ] || fail "the manifest is for $version, not $CLAUDE_VERSION"; \
  checksum=$(node -e 'const c = JSON.parse(require("fs").readFileSync("manifest.json", "utf8")).platforms?.[process.argv[1]]?.checksum; if (typeof c !== "string" || !/^[0-9a-f]{64}$/.test(c)) process.exit(1); process.stdout.write(c)' "$platform") \
    || fail "the manifest of $CLAUDE_VERSION has no build for $platform"; \
  curl -fsSL "$base/$platform/claude" -o claude || fail "could not fetch $base/$platform/claude"; \
  echo "$checksum  claude" | sha256sum -c --status || fail "the binary's sha256 is not $checksum, the manifest's"; \
  chmod 755 claude; \
  v=$(./claude --version) || fail "the binary did not run its --version"; \
  case "$v" in "$CLAUDE_VERSION "*) ;; *) fail "the binary says it is $v, not $CLAUDE_VERSION" ;; esac

FROM ${LLMR_IMAGE}
USER root
RUN groupadd --gid 10002 supervisor \
  && useradd --uid 10002 --gid 10002 --home-dir /home/supervisor --no-create-home --shell /usr/sbin/nologin supervisor \
  && mkdir -p /state && chown supervisor:supervisor /state
COPY --from=fetch /fetch/claude /usr/local/bin/claude
USER supervisor
HEALTHCHECK NONE
ENTRYPOINT ["node", "/app/packages/core/dist/main/apps-gateway-supervisor.js"]
```

The build follows Anthropic's [binary integrity steps](https://code.claude.com/docs/en/setup#binary-integrity-and-code-signing). It fetches Anthropic's signing key and refuses it unless its fingerprint is `CLAUDE_KEY_FINGERPRINT`. It fetches the manifest of `CLAUDE_VERSION` and its detached signature, and refuses the manifest unless that key itself signed it, the signature has not expired, the key is not revoked, and the manifest names that version. It then fetches the build for the image's platform, and refuses it unless its sha256 is the one in the manifest and it reports that version. Each refusal prints its reason and stops the build. Only the binary reaches the image: the key, the manifest and `gpg` stay in the `fetch` stage. Anthropic's installer is not used, because it checks no signature and runs the latest build to install the pinned one.

The build takes two arguments, and neither has a default. `CLAUDE_VERSION` is the release of `claude` to install. `LLMR_IMAGE` is the LLM Router image to build on. Use the image your `llmr` service runs, since a supervisor refuses a version it renders differently from LLM Router, which another release can do. LLM Router 10.0.0 is the first release whose image includes the supervisor. To build on a checkout instead, run `docker build -t llm-router:local .` and set `LLMR_IMAGE=llm-router:local`. A local tag works as the base only with buildx's default `docker` driver, because a `docker-container` builder cannot see the local image store. A new signing key from Anthropic is refused until you set `CLAUDE_KEY_FINGERPRINT` to the fingerprint the setup page lists, as 40 upper-case hex characters with no spaces.

The entrypoint replaces the image's own, which would set up and start an LLM Router. `HEALTHCHECK NONE` drops the image's own health check, which asks for LLM Router's web interface on port 8080: on a gateway that listens on 8080 it writes a refused request into the gateway's log every 30 seconds, and on any other port it marks the container unhealthy. Run the supervisor as a user of its own, as here, so that no other process of the container's user can read its token file or its environment.

On another machine, without this Compose file, the supervisor needs the supervisor API's host set to `0.0.0.0` in LLM Router's container, and `--allow-http` when it reaches LLM Router over a private network in plain `http`.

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
2. Enter the gateway URL (`https://` for a remote gateway; plain `http://` is accepted only for `localhost`, `127.0.0.1`, `[::1]` and a name that `LLMR_APPS_GATEWAY_HTTP_HOSTS` lists) and click **Sign in**.
3. LLMR opens the gateway's sign-in page in your browser and shows a code. Approve the sign-in there with your identity provider.
4. When the panel says the sign-in is confirmed, a **Claude apps gateway (host)** row appears. Click **Import**, pick models, and save.

The token names the developer who approved the sign-in, not LLMR. The gateway's spend limits and model allowlist for that developer therefore apply to every agent LLMR routes to this provider, and the model list LLMR imports is that developer's allowlist.

The session refreshes itself in the background. When the gateway refuses a refresh, for example after the developer is removed from the identity provider or the gateway's JWT secret rotates, requests to the provider fail with a message to sign in again. Signing in again from the same panel repairs a provider you already imported; there is no need to import it a second time.

To sign out, open **Providers → Add → Import local agent provider** and choose **Sign out** on the gateway's row. A provider imported from that gateway then fails with a message to sign in again. The gateway offers no revocation endpoint, so sign-out is local: it deletes the stored session, and the gateway's own session ends when its token expires. A request already in flight can finish. The gateway process LLM Router runs refreshes sessions on its own: if it is refreshing this one at that instant it can write the session back, and the row returns on the next scan, and it may keep a token it holds in memory until it restarts.

Verified 2026-11-01 against the local harness in load-test mode (`claude gateway` from Claude Code 2.1.316, LLMR commit `215c6d19`, `llmr serve` web UI): device sign-in, import, Check Connection on all 14 models, and a `/v1/messages` request through LLMR that returned the gateway's canned reply with `authorization` logged as `[redacted]`.

## Reference deployments

- [sample-claude-apps-gateway-on-aws](https://github.com/aws-samples/sample-claude-apps-gateway-on-aws): an AWS reference deployment of the gateway.
- Anthropic's documentation: [Claude apps gateway](https://code.claude.com/docs/en/claude-apps-gateway), [configuration](https://code.claude.com/docs/en/claude-apps-gateway-config), [spend limits](https://code.claude.com/docs/en/claude-apps-gateway-spend-limits).
