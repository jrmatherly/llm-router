---
title: Agent Profiles
pageTitle: Agent Profiles
eyebrow: Detailed configuration
lead: Create reusable launch configs for Claude Code, Codex, OpenCode, Grok CLI, Kimi CLI, ZCode, and WorkBuddy, and open independent agent instances from different configs. Use this page to run multiple agents side by side or pin different models to different purposes.
---

> For a detailed, field-by-field setup guide to a single agent, open its page under **Agents** in the sidebar — for example, [Claude Code](/en/configuration/agents/claude-code/), [Codex](/en/configuration/agents/codex/), or [Grok CLI](/en/configuration/agents/grok/).

## Configuration flow

1. Add at least one usable provider and model in **Provider Config**, or create the Fusion model you want to use.
2. Open **Agent Profiles** and click **Add profile**.
3. Choose the agent type, name the config, then choose the effect scope and entry mode.
4. Select a model. The value is usually `Provider name/model name`, and Fusion models can be selected too.
5. If the entry mode includes App, optionally bind the Bot used by AgentClaw and choose whether to forward agent messages or enable handoff.
6. Save the config, then open it from the Agent Profile card: the terminal button copies the CLI command, and the play button starts the App instance.

During trial, prefer **Only opened from LLMR** and always open the agent from LLMR. That keeps the config limited to LLMR-launched instances and avoids changing the Claude Code, Codex, Grok CLI, Kimi CLI, ZCode, or WorkBuddy setup you open directly from the system.

## Multi-instance

Each Agent Profile is a separate launch configuration. Create multiple profiles when you want different models, scopes, Bots, or App windows for the same agent. Reopening an already-running profile activates its existing window when that agent supports only one active App window.

## Common options

| Option | Applies to | Description |
| --- | --- | --- |
| Agent | All | Claude Code, Codex, OpenCode, Grok CLI, Kimi CLI, ZCode, or WorkBuddy. Grok CLI and Kimi CLI support CLI only; ZCode and WorkBuddy support App only. |
| Config name | All | Identifies the config in LLMR. Commands use `llmr <config-name>`. Names can contain spaces; copied commands are quoted automatically. |
| Enabled | All | Disabled configs are not exposed as active launch entries and are not applied as effective startup configs. |
| Effect scope | All | **Only opened from LLMR** limits changes to LLMR launches; **System default** also affects the agent when opened directly. Only one enabled system-default config is allowed per agent. For a Claude Code App entry, use the profile's takeover toggle instead. |
| Entry mode | Claude Code, Codex, OpenCode, Grok CLI, Kimi CLI | `CLI & APP` exposes both CLI and App entry points; `CLI only` only generates a CLI command; `App only` only exposes the App entry point. Grok CLI and Kimi CLI are fixed to `CLI only`; ZCode and WorkBuddy are fixed to `App only`. |
| Model | All | Default model for the opened agent, either a provider model or Fusion model. For Claude Code, leaving it empty keeps the Claude Code default. |
| Available models | Kimi CLI | Models exposed by Kimi's `/model` command. The default model is always included. |
| Bot | App entry | The IM entry used by AgentClaw. Bot forwarding only works for App mode opened from LLMR; CLI does not forward Bot messages yet. See [AgentClaw](/en/agentclaw/) for the full setup. |
| Environment variables | All | Optional advanced overrides; leave empty for normal use. |

## Per-agent options

### Claude Code

| Option | What it does |
| --- | --- |
| Model override | Default model for this profile. Leave it empty to keep Claude Code's own default model. |
| Small fast model | Optional model for Claude Code lightweight tasks. Leave it empty to keep the Claude Code default. |
| Settings file | Used for the system-default Claude Code profile. |
| Environment variables | Optional advanced overrides; leave empty for normal use. |
| Bot | Applies only to the Claude App entry. Select a saved Bot, then choose AgentClaw message forwarding or handoff. |
| Route Claude App launched outside LLMR through LLMR | Off by default. On, Claude App opened from the Dock or an account switcher also runs through LLMR in third-party mode, signed out of claude.ai. One profile at a time. |
| Sign in with my Claude login | Off by default. CLI only. On, Claude Code signs in with your own claude.ai login and LLMR forwards it. See **Claude login mode** below. |

After Claude Code CLI is opened from LLMR, it uses LLMR gateway model discovery. In Claude Code CLI, enter `/model` to view and switch the models exposed by LLMR, including normal provider models and visible Fusion models. In Claude login mode Claude Code shows its own list instead.

If Claude App is already running, restart it or reopen it from LLMR when prompted.

#### Claude login mode

Use this mode to run Claude Code through LLMR on your Claude subscription. It needs the `Claude Code API` provider, which you add from **Providers** through the Claude Code import entry. Claude Code keeps its own login. It sends that login with each request, and LLMR forwards it to Anthropic without reading, refreshing or storing it.

The profile writes LLMR's base URL to its settings file and adds one line, `x-llmr-api-key: <gateway key>`, to `ANTHROPIC_CUSTOM_HEADERS`. Lines you already had in that variable stay. The gateway key sits in that file in plain text. If your `settings.json` is a link, as in a dotfiles setup, a **System default** profile writes the key into the file the link points to and keeps the link. A profile with **Only opened from LLMR** has its own settings file and does not touch yours. LLMR writes its `settings.json.llmr-backup-<time>` copies without that line. Switching the profile off revokes that key once LLMR has put the profile's settings back. A profile that shares your Claude Code home keeps its own settings file in LLMR's folder, and that file keeps the line of the revoked key until you enable the profile again or delete that file. Quitting LLMR puts a system-default profile's settings back and keeps the profile and its key. The profile writes no `apiKeyHelper`.

Claude Code then shows its own model list, not the one LLMR serves. A model you pin as `Provider/model` still goes through LLMR to that provider, with its routing rules.

With the toggle on, **Default model** is optional, unless the profile has an allowed model list. A model from another provider in **Default model** starts every new session on that provider, and one in the Fable, Opus, Sonnet or Haiku field sends that choice there. The form says so under the field. Leave **Default model** empty and Claude Code starts on its own default model, on your subscription.

An allowed model list applies to every model Claude Code asks for in this mode, including a pick from its own `/model` list and its background model. A request for a model that is not in the list is refused. The profile's own default model is always allowed.

A profile opened only from LLMR has its own Claude home and starts signed out. Run `/login` once inside it, or turn on **Use my ~/.claude in the terminal**. A **System default** profile uses your normal login.

A request on your subscription works differently from other LLMR traffic:

- A model named without a provider prefix goes to your subscription through the `Claude Code API` provider. It skips Router rules and virtual models.
- LLMR sends the request as Claude Code wrote it. The context archive, web search and ToolHub do not run on it.
- It does not fall back to another provider when it hits a limit or an error. Claude Code sees Anthropic's own error.
- If Claude Code is signed out, the request fails with a message that tells you to sign in. No other provider answers it.
- Gateway plugins you installed may still see the request, including the login, on its way to Anthropic.

Claude App and Claude Code CLI expose models differently:

| Entry | Model list source | Notes |
| --- | --- | --- |
| Claude Code CLI | LLMR gateway model discovery, except in Claude login mode | Use `/model` in the CLI to view the list; selected requests still go through LLMR providers, routing, and Fusion. |
| Claude App | LLMR model list | Open Claude App from LLMR to use the model list for this profile. |

### OpenCode

| Option | What it does |
| --- | --- |
| Provider reference | Not editable. LLMR registers itself in OpenCode as `llm-router` (`claude-code-router` in profiles made before the rename) with the display name `LLM Router`. |
| OpenCode model | Default model for OpenCode CLI and App. It can be a provider model or Fusion model. |
| Config file | Used for the system-default OpenCode profile. |
| Environment variables | Optional advanced overrides; leave empty for normal use. |
| Bot | Applies to the OpenCode App entry opened from LLMR. |

With a Bot bound, OpenCode can relay conversations through the selected IM channel.

### Codex

| Option | What it does |
| --- | --- |
| Provider reference | Not editable. LLMR registers itself in Codex as `llm-router` (`claude-code-router` in profiles made before the rename) with the display name `LLM Router`. |
| Codex model | Default Codex model. It can be a provider model or Fusion model; if left empty, LLMR uses the first available default model. |
| Show all sessions | Lets Codex show all sessions. |
| Config file | Used for the system-default Codex profile. |
| Environment variables | Optional advanced overrides; leave empty for normal use. |
| Bot | Applies only to the ChatGPT app entry. |

After saving, use the terminal button on the desktop config card to copy the Codex CLI command, for example `llmr "Codex - Work"`. Use the play button to open ChatGPT.

### Grok CLI

Grok CLI profiles are fixed to **Only opened from LLMR** and **CLI only**. After saving, run the profile command: `llmr "Grok - Work"`. Inside Grok CLI, use `/model` to switch among the provider and Fusion models returned by LLMR.

### Kimi CLI

Kimi CLI profiles are fixed to **Only opened from LLMR** and **CLI only**. Select one default model and one or more available models. Kimi's `/model` command can switch among the models you selected.

### ZCode

| Option | What it does |
| --- | --- |
| Provider reference | Not editable. LLMR registers itself in ZCode as `llm-router` (`claude-code-router` in profiles made before the rename) with the display name `LLM Router`. |
| ZCode model | Default model when ZCode App opens. It can be a provider model or Fusion model. |
| Config file | Used for the system-default ZCode profile. |
| Environment variables | Optional advanced overrides; leave empty for normal use. |
| Bot | Applies only to the ZCode App entry. |

ZCode supports App only, so its entry mode is fixed to `App only`. The `Show all sessions` option is hidden for ZCode.

### WorkBuddy

| Option | What it does |
| --- | --- |
| Provider reference | Not editable. LLMR registers itself in WorkBuddy as `llm-router` (`claude-code-router` in profiles made before the rename) with the display name `LLM Router`. |
| WorkBuddy model | Default model when WorkBuddy App opens. It can be a provider model or Fusion model. |
| Allowed model list | Models visible in WorkBuddy; empty means every LLMR model. |
| APP_PATH | Optional WorkBuddy executable path when auto-detection does not find the App. |
| Config file | Used for the system-default WorkBuddy profile. |
| Environment variables | Optional advanced overrides; leave empty for normal use. |
| Bot | Applies only to the WorkBuddy App entry. |

WorkBuddy supports App only, so its entry mode is fixed to `App only`.

## CLI and App modes

| Mode | How to open | Best for | Key differences |
| --- | --- | --- | --- |
| CLI | Click the terminal button to copy, or run `llmr <config-name>` | Working inside a project directory, shell workflows, scripting | Opens the selected profile in the terminal; Bot forwarding support is pending. |
| App | Click the play button in the LLMR desktop app | Desktop windows, Bot forwarding, handoff | Reopening the same config activates the existing window. Multi-instance behavior depends on the Agent; OpenCode Desktop is single-instance, so LLMR stops the managed instance before switching OpenCode profiles. |
| CLI & APP | One config exposes both CLI and App entry points | Reusing the same model config in both terminal and desktop App workflows | Both entries share the config name, model, effect scope, and environment variables, but launch differently. |

## Agent differences

### Claude Code

Claude Code supports CLI and App. Create separate profiles when you want different models, scopes, or Bots.

To use your Claude subscription in the CLI, turn on **Sign in with my Claude login**. Claude Code then keeps and sends its own login, LLMR forwards it, and Claude Code shows its own model list. The details are under **Claude login mode** above.

With a Bot bound, Claude App can relay conversations through the selected IM channel.

### Codex

Codex supports CLI and App. Use the terminal button for Codex CLI and the play button for ChatGPT.

With a Bot bound, ChatGPT can relay conversations through the selected IM channel.

### OpenCode

OpenCode supports CLI and App. OpenCode Desktop is single-instance, so switch profiles from LLMR rather than launching a second App.

With a Bot bound, OpenCode can relay conversations through the selected IM channel.

### Grok CLI

Grok CLI supports CLI only. Use `/model` inside Grok CLI to switch among LLMR models.

### Kimi CLI

Kimi CLI supports CLI only. Select one default model and any additional models you want in `/model`.

### ZCode

ZCode supports App only. Open it with the play button.

With a Bot bound, ZCode can relay conversations through the selected IM channel. Closing ZCode App immediately takes the relay offline.

### WorkBuddy

WorkBuddy supports App only. Open it with the play button.

With a Bot bound, WorkBuddy can relay conversations through the selected IM channel. Closing WorkBuddy takes the relay offline.

## Multi-instance suggestions

1. Create one Agent Profile for each agent instance that should run independently.
2. While testing, prefer **Only opened from LLMR** to avoid changing the system default agent.
3. To keep desktop windows side by side, use `App only` or `CLI & APP`, then open the App from LLMR.
4. If the same config is already running, opening it again activates the existing window. Create another Agent Profile when you need a second instance.

## Repair unavailable model selections

The model picker lists saved selections that no enabled provider or virtual model serves under **Unavailable selected models**, each with a **Remove** button. A selection written another way still counts as available: a different letter case, `provider,model` instead of `provider/model`, a bare model name, or a provider's ID instead of its name. The save also accepts any name the gateway's model registry resolves, so the picker can mark an entry unavailable that a save keeps.

Saving drops unavailable entries from a profile's model list. If no served entry is left, the save puts the profile's default model in the list, when that model is served. The gateway always allows a profile's default model, listed or not.

A save is refused in two cases, both only for an enabled profile with a model list:

- **The default model is not served.** This happens, for example, after you delete or disable its provider. If the provider is gone or disabled, the message says the model is not served by an enabled provider or virtual model. If the provider is enabled but does not list the model, the message names the provider and lists its models.
- **No entry in the list is served, and the profile has no default model.**

Each message names the profile. Choose a configured model for that profile, or disable the profile, and save again.

The refusal applies to every save, not only to a save of that profile. Until the profile is fixed or disabled, no settings change can be saved, including the provider change that caused it. LLMR never empties the list to make the save pass, because an empty list allows every model. A disabled profile whose list has no served model left keeps that list until you repair it.

## Restore original settings

A **System default** Claude Code or Codex profile has a **Restore original settings** button. It disables the profile and saves that, then puts the agent's own config file back. Reopen the agent afterwards. It works while the gateway is stopped, and other invalid settings, such as another profile's unavailable model, do not block it. Restarting LLMR keeps the profile disabled.

- **Claude Code**: LLMR removes the values it wrote to `settings.json`, gives back the ones it replaced, and keeps the rest of your edits. This holds even if you took LLMR's helper, its base URLs or the whole `env` block out of the file while LLMR held it. Before it changes the file, it copies the current one next to it as `settings.json.llmr-backup-<time>`. Your own base URLs come back, even all three set to one address, and so do your own `NO_PROXY` hosts, your `CLAUDE_CODE_DISABLE_UNKNOWN_MODEL_WINDOW_ENFORCEMENT` value and an empty `env` block. A value you set while LLMR held the file is removed if LLMR writes that key too: a model, a local `NO_PROXY` host such as `localhost`, or the value `1` for that setting. If you changed only values LLMR wrote, LLMR puts back the copy it saved before the takeover. An `apiKeyHelper` of your own that LLMR replaced comes back only with that copy, and is removed otherwise. Once a restore has given the file back, also one that found nothing to change, LLMR leaves it alone, whatever you write in it, until you enable the profile again. LLMR knows this from the profile's record of the file, so a file no record names, because you pointed the profile at another file or LLMR's `profiles` folder was lost, can still lose values a later save takes for LLMR's. If you point the file at LLMR's address yourself while another agent's profile is on, LLMR adds the rest of its gateway settings to it. If `settings.json` is not valid JSON, LLMR leaves it alone and reports that.
- **Codex**: LLMR replaces `config.toml` with the copy it saved before the takeover, after copying the current file next to it as `config.toml.llmr-backup-<time>`. Edits made to `config.toml` after the takeover are in that backup, not in the restored file. If there was no `config.toml` before the takeover, LLMR deletes it after making that backup. A `[model_providers.<id>]` table of your own with the same id as the profile's is set aside while the profile is on and comes back when you switch it off, so do not write it back while the profile is on. While the profile is on, LLMR keeps its profile settings in `llm-router.config.toml` beside `config.toml`, and moves a `[profiles.llm-router]` table you add to `config.toml` into that file. When you switch the profile off, LLMR removes its own lines from that file and leaves your current settings in it, and writes nothing older over them. It does not write them into `config.toml`. If you had the file before the takeover and did not change it while the profile was on, LLMR puts it back as it was. If you changed it, a setting that only the earlier file had, such as a `model_provider` line LLMR replaced, is kept in a copy whose path the message gives. If LLMR created the file, it deletes it when nothing of yours is left in it. It also deletes it when `config.toml` comes back with a `[profiles.llm-router]` table, and keeps what that table lacks in a copy whose path the message gives. From then on the file is yours. A `[profiles.llm-router]` table you add to a `config.toml` you already had comes back in `config.toml`. Codex 0.134.0 and later reads that file when you start it with `--profile llm-router`, and refuses `--profile` while `config.toml` has a `[profiles.llm-router]` table.

OpenCode, Kilo CLI, Pi, ZCode and Workbuddy profiles have no such button. LLMR gives their config files back when you switch the profile off and save, when the gateway stops and when LLMR quits. If a save is refused because of another setting, stop the gateway or quit LLMR to get the file back. The next gateway start applies an enabled profile again, so switch the profile off once a save works. A ZCode switch-off can be refused in some setups, such as two System default ZCode profiles, and the message then says the restore did not finish.

Switching a System default OpenCode or Kilo CLI profile off gives its config file back too. If nobody changed the file since LLMR wrote it, LLMR puts back the copy it saved before the takeover, comments included, or deletes the file if there was none. LLMR tells this from a record it writes each time it writes the file, so a file it took over before this version has none, and its first restore treats it as changed. If you or the agent changed it, LLMR removes only its own provider, the one that carries its `x-llmr-client` header under any name, and the `model` and `small_model` values that point at that provider. It gives back the values those keys had before the takeover and keeps the rest of your edits, such as an `mcp` block. Before it changes the file, it saves a copy of it in LLMR's own folder with the profile's key blanked. The changed file is written as plain JSON, so its comments are only in that copy, and a `$schema` that LLMR added stays. A provider of your own under LLMR's name that lacks the header comes back. The copies LLMR keeps next to the file hold no profile key, with two exceptions: a backup an older version wrote, until five newer ones replace it, and the backup a save makes while the profile is on of a file you left not valid JSON. A file that starts with a byte order mark is read like any other. If LLMR took the file over and it is not valid JSON when you switch the profile off, LLMR leaves it unchanged while its text still has the `x-llmr-client` header, reports that, and keeps the profile's key working. The first save after you fix the file restores it. An OpenCode and a Kilo CLI profile on one config file are not supported. They get one when you set the same `configFile` for both, or when one's config folder is a link to the other's. A restore there can fail with "No original ... backup was found" and keep the key working, leave a profile key in the file or in a backup next to it, or rewrite the file as JSON without its comments.

If you delete a Codex, Workbuddy `config.toml`, OpenCode, Kilo CLI, Pi or ZCode config file after LLMR gave it back, it stays deleted, also when you switch the profile on and off again. LLMR saves the `.llmr-original` and the backup it would have written back, the newest `.llmr-backup-<time>` that holds something of yours, into its own folder with the profile's key blanked, and deletes its other backups beside the file. It keeps the last three copies of each name there, and the message names the folder. For OpenCode or Kilo CLI with no `configFile` set, LLMR uses whichever of the config's file names exists. If you delete the only one and it was not `opencode.jsonc` (for Kilo CLI, `kilo.jsonc`), LLMR looks at that default name from then on. The file you deleted stays deleted, but its `.llmr-original` stays beside it, and the message says the config is absent and LLMR had nothing to restore. A file that goes missing while the profile is on still comes back when you switch the profile off.

When LLMR writes an agent's main config file, such as `settings.json` or `config.toml`, it makes the file readable and writable only by you (mode 600), and a restore keeps that mode. If the file is a link, this applies to the file it points to, even one you made read-only. If LLMR cannot write in that file's folder, as in a Nix store, the profile is not applied and the LLMR log has the error.

The message after a restore says what LLMR did. If it found nothing of its own to restore, it says so and leaves the file unchanged. If another enabled system-default profile of the same agent uses the same file, LLMR leaves the file to that profile and names it. An enabled Workbuddy profile on the same folder keeps a Codex `config.toml` the same way, and an enabled Codex profile keeps Workbuddy's, also when one of them reaches the folder through a link. When an OpenCode and a Kilo CLI profile share a config file and you switch one off, LLMR leaves the file to the one still enabled. A Claude Code profile leaves the `.claude.json` in its custom folder, with LLMR's copies of it, while an enabled profile in that folder uses it, and says so. If the config file is a link you made, a restore keeps the link. It removes the file behind the link only when nothing but what LLMR wrote is left in it. If the link points to a folder, LLMR leaves it and reports that the restore failed. If LLMR has no copy of the original file, it says so and the profile stays disabled. If the running gateway could not take the new settings, the message says to restart LLMR. Enable the profile again to turn routing back on. Switching a System default profile off on the Profiles page shows the same message, and a failed restore shows as an error there.

When a request through a system-default Claude Code or Codex profile fails on every provider, the combined error can end with a pointer to this button. It names the requested model and the profile. Not every failure carries it.
