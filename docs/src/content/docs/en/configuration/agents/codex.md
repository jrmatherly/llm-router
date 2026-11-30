---
title: Codex setup and configuration
pageTitle: Codex
eyebrow: Detailed configuration
lead: "Connect Codex (CLI and the ChatGPT desktop app) to LLMR."
---

## Who this is for

Codex is OpenAI's coding agent. LLMR supports both surfaces:

- **Codex CLI** — the terminal agent.
- **ChatGPT app** — the desktop app (the renamed Codex desktop app).

Use this page to route Codex to a non-OpenAI provider, pin a model, or run separate Codex/ChatGPT instances.

> New to LLMR? Add a provider and model first. See [Add a provider](/en/guides/provider/) and the [Agent Profiles overview](/en/configuration/profiles/).

## Prerequisites

1. LLMR Desktop is running with at least one provider + model configured.
2. Codex CLI 0.134.0 or later is installed (available as `codex` on `PATH`), or the ChatGPT desktop app is installed.
3. You are on **Agent Profiles** and click **Add profile**.

## Create the profile

1. On **Agent Profiles**, click **Add profile** and choose **Codex**.
2. Enter a **Config name** (for example `Codex - Work`).
3. Choose **Effect scope** and **Entry mode**.
4. Confirm the **Codex model**.
5. Adjust advanced settings only if your local setup needs them.
6. If the entry mode includes App and you use AgentClaw, bind a **Bot**.
7. **Save**, then open Codex from LLMR (terminal button for CLI, play button for ChatGPT).

## Configuration reference

| Field | How to set it | Effect |
| --- | --- | --- |
| Agent | Choose **Codex** | Creates Codex launch entries in LLMR. |
| Config name | Free text, e.g. `Codex - Work` | Identifies the profile. Commands use `llmr "<name>"`. |
| Enabled | Toggle on/off | Disabled profiles are not applied and not offered as launch entries. |
| Effect scope | `Only opened from LLMR` / `System default` | Keeps changes limited to LLMR launches, or makes this the system-default Codex profile. Only one enabled system-default Codex profile is allowed. |
| Entry mode | `CLI & APP` / `CLI only` / `App only` | Which launch entries (terminal command and/or ChatGPT app) are exposed. |
| Provider reference | Not editable | LLMR registers itself in Codex as `llm-router` (`claude-code-router` in profiles made before the rename) with the display name `LLM Router`. |
| Codex model | Provider model or Fusion model | Default Codex model. If left empty, LLMR uses the first available default model. |
| Show all sessions | Toggle | Writes `show_all_sessions` so Codex lists all sessions. |
| Config file | Path | Used for the system-default Codex profile. |
| Codex CLI path | Optional absolute path to the `codex` binary | Fill only when Codex is not on `PATH`. |
| Codex home | Optional directory | Sets `CODEX_HOME`. Fill only when you need a specific home directory. |
| Remote frontend mode | `app` / `cli` / `claude-code` | Leave default unless you have a specific reason. |
| LLMR managed compact | Toggle | Lets LLMR manage context compaction for this profile. |
| Environment variables | Key/value rows | Optional advanced overrides; leave empty for normal use. |
| Bot | Select a saved Bot (App entry only) | Binds an AgentClaw IM bot to the ChatGPT app entry. |

## Open and use

- **CLI:** click the terminal button in the desktop app and run the copied command:
  ```text
  llmr "Codex - Work"
  ```
  For CLI, run:
  ```text
  llmr "Codex - Work"
  ```
- **App:** click the play button to open ChatGPT with this profile's model and provider. Reopening the same profile activates the existing window.

### Which ChatGPT login the app uses

A profile that is not the **System default** has its own Codex home, but the ChatGPT app opened from it does not get its own identity. The app signs in with the first login LLMR finds:

1. `auth.json` in the profile's own Codex home, if you signed in there.
2. The file named by `LLMR_CODEX_CHATGPT_AUTH_FILE` in LLMR's environment, when it holds a ChatGPT login. Otherwise your personal Codex login, `~/.codex/auth.json`.
3. A placeholder account that LLMR makes up, when neither file holds a ChatGPT login.

So every such profile normally acts as your personal ChatGPT account in the app. Model requests are separate: they go to LLMR with the profile's gateway key, not with the ChatGPT login.

LLMR answers the app's account requests itself on `localhost:8000` and records each one in `codex-app-inspector.log` in its configuration directory: the time, method, path, status and body size. LLMR writes no request body to it and replaces the account id in a path with `:account`. On macOS and Linux the file is readable only by you. A log from an earlier version that holds account ids or request bodies is deleted the next time you open the app from LLMR.

## Multi-instance

Create separate Codex profiles when you want different models or providers.

## AgentClaw (Bot)

With a Bot bound and ChatGPT opened from LLMR, ChatGPT can relay conversations through the selected IM channel. See [AgentClaw](/en/agentclaw/).

## Verify

1. Open Codex from LLMR.
2. Send one message and confirm it replies.
3. Open **Request logs** in LLMR and confirm the request passed through the gateway.
4. In the CLI, confirm the configured model is the one in use.

## Common issues

- **Requests bypass LLMR:** confirm the profile is **Enabled** and you opened Codex from LLMR; a directly-opened Codex is unaffected unless the scope is **System default**.
- **Codex stops because it cannot find the `llm-router` profile:** update Codex. LLMR starts Codex with `--profile llm-router` and writes that profile to its own file, which Codex reads from 0.134.0 on. `codex --version` prints the version you have.
- **You want Codex off LLMR again:** use **Restore original settings** on the System default profile. See [Restore original settings](/en/configuration/profiles/#restore-original-settings).
- **Codex refuses `config.toml` with a duplicate key after you enable a System default profile:** your own file defines providers without a `[model_providers.<id>]` header: either a provider with the same id as the profile's written as an inline table or as dotted keys, or all providers in one `model_providers = { ... }` line, whatever their ids. LLMR does not recognise those forms and writes a table Codex cannot combine with yours. Switch the profile off to get your original file back, then write your provider under a header or give it another id.
- **ChatGPT keeps asking to sign in:** sign in to ChatGPT normally, then reopen it from LLMR.
- **Wrong model in the app:** confirm the **Codex model** field; if left empty, LLMR falls back to the first available default model.
- **The app says application network requirements are missing:** update LLMR and reopen the app. LLMR explicitly declares that this entry point needs no additional application network domains.
- **A task stays read-only after you allow a write:** sandbox mode and approval routing are separate settings; typing “allow writing” in chat does not change the sandbox. Select **Workspace write** in the task permissions. LLMR preserves the approval reviewer selected in the Codex app; **Approve for me** changes who reviews eligible approval requests but does not widen the sandbox.
