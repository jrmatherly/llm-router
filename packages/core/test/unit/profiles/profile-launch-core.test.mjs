import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import {
  buildProfileLaunchPlan,
  llmrManagedProfileDir,
  defaultProfileOpenSurface,
  findProfileForOpen,
  profileOpenCommand,
  profileOpenSurfaces,
  resolveClaudeCodeSettingsFile,
  resolveCodexConfigFile,
  resolveKiloConfigFile,
  resolveOpenCodeConfigFile,
  resolveProfileOpenSurface,
  shouldAutoStartProfileGateway
} from "@llmr/core/profiles/launch-core.ts";

const claudeProfile = {
  agent: "claude-code",
  enabled: true,
  fableModel: "provider,fable",
  haikuModel: "provider,haiku",
  id: "claude-main",
  model: "provider,model",
  name: "Claude Main",
  opusModel: "provider,opus",
  scope: "llmr",
  sonnetModel: "provider,sonnet",
  smallFastModel: "provider,small",
  surface: "auto"
};

const codexProfile = {
  agent: "codex",
  enabled: true,
  id: "codex-main",
  model: "provider,model",
  name: "Codex Main",
  providerId: "openai-codex",
  scope: "llmr",
  surface: "auto"
};

const grokProfile = {
  agent: "grok",
  enabled: true,
  id: "grok-main",
  model: "provider,model",
  name: "Grok Main",
  scope: "llmr",
  surface: "cli"
};

const kimiProfile = {
  agent: "kimi",
  enabled: true,
  id: "kimi-main",
  model: "provider,model",
  name: "Kimi Main",
  scope: "llmr",
  surface: "cli"
};

const piProfile = {
  agent: "pi",
  enabled: true,
  id: "pi-main",
  model: "provider,model",
  name: "Pi Main",
  scope: "llmr",
  surface: "cli"
};

const openCodeProfile = {
  agent: "opencode",
  enabled: true,
  id: "opencode-main",
  model: "provider,model",
  name: "OpenCode Main",
  providerId: "llm-router",
  scope: "llmr",
  surface: "auto"
};

const kiloProfile = {
  agent: "kilo",
  enabled: true,
  id: "kilo-main",
  model: "provider,model",
  name: "Kilo Main",
  providerId: "llm-router",
  scope: "llmr",
  surface: "cli"
};

const workbuddyProfile = {
  agent: "workbuddy",
  enabled: true,
  id: "workbuddy-main",
  model: "provider,model",
  name: "Workbuddy Main",
  providerId: "llm-router",
  scope: "llmr",
  surface: "app"
};

test("findProfileForOpen resolves enabled profiles and reports ambiguous names", () => {
  const config = {
    profile: {
      profiles: [
        claudeProfile,
        { ...claudeProfile, enabled: false, id: "disabled", name: "Disabled" },
        { ...codexProfile, id: "duplicate-a", name: "Duplicate Name" },
        { ...codexProfile, id: "duplicate-b", name: "duplicate name" }
      ]
    }
  };

  assert.equal(findProfileForOpen(config, "claude-main").id, "claude-main");
  assert.equal(findProfileForOpen(config, "claude main").id, "claude-main");
  assert.throws(() => findProfileForOpen(config, "duplicate name"), /ambiguous/);
  assert.throws(() => findProfileForOpen(config, "Disabled"), /not found or is disabled/);
});

test("profile open surfaces enforce agent capabilities", () => {
  assert.deepEqual(profileOpenSurfaces(claudeProfile), ["cli", "app"]);
  assert.deepEqual(profileOpenSurfaces({ ...claudeProfile, surface: "cli" }), ["cli"]);
  assert.deepEqual(profileOpenSurfaces({ ...codexProfile, agent: "zcode" }), ["app"]);
  assert.deepEqual(profileOpenSurfaces(grokProfile), ["cli"]);
  assert.deepEqual(profileOpenSurfaces(kimiProfile), ["cli"]);
  assert.deepEqual(profileOpenSurfaces(piProfile), ["cli"]);
  assert.deepEqual(profileOpenSurfaces(kiloProfile), ["cli"]);
  assert.deepEqual(profileOpenSurfaces(workbuddyProfile), ["app"]);
  assert.deepEqual(profileOpenSurfaces(openCodeProfile), ["cli", "app"]);
  assert.equal(resolveProfileOpenSurface(codexProfile, "app"), "app");
  assert.throws(() => resolveProfileOpenSurface({ ...claudeProfile, surface: "cli" }, "app"), /does not support APP/);
  assert.throws(() => resolveProfileOpenSurface(grokProfile, "app"), /does not support APP/);
  assert.throws(() => resolveProfileOpenSurface(kimiProfile, "app"), /does not support APP/);
  assert.throws(() => resolveProfileOpenSurface(piProfile, "app"), /does not support APP/);
  assert.throws(() => resolveProfileOpenSurface(kiloProfile, "app"), /does not support APP/);
  assert.throws(() => resolveProfileOpenSurface(workbuddyProfile, "cli"), /does not support CLI/);
});

test("default profile command surface is CLI unless the agent is app-only", () => {
  assert.equal(defaultProfileOpenSurface(claudeProfile), "cli");
  assert.equal(defaultProfileOpenSurface(codexProfile), "cli");
  assert.equal(defaultProfileOpenSurface({ ...codexProfile, surface: "app" }), "cli");
  assert.equal(defaultProfileOpenSurface(workbuddyProfile), "app");
  assert.equal(defaultProfileOpenSurface({ ...codexProfile, agent: "zcode" }), "app");
});

test("Grok and Kimi CLI start a temporary LLMR gateway when none is already running", () => {
  assert.equal(shouldAutoStartProfileGateway(grokProfile, "cli"), true);
  assert.equal(shouldAutoStartProfileGateway(kimiProfile, "cli"), true);
  assert.equal(shouldAutoStartProfileGateway(piProfile, "cli"), true);
  assert.equal(shouldAutoStartProfileGateway(workbuddyProfile, "app"), false);
  assert.equal(shouldAutoStartProfileGateway(kiloProfile, "cli"), false);
  assert.equal(shouldAutoStartProfileGateway(codexProfile, "cli"), false);
  assert.equal(shouldAutoStartProfileGateway(claudeProfile, "app"), false);
});

test("a shared-home Claude Code launch keeps the user's config dir and passes the generated settings file", () => {
  const configDir = path.join(path.sep, "tmp", "llmr-config");
  const shared = buildProfileLaunchPlan(configDir, { ...claudeProfile, claudeCodeSharedHome: true }, "cli");
  assert.equal(shared.env.CLAUDE_CONFIG_DIR, undefined);
  assert.equal(shared.env.LLMR_CLAUDE_CODE_SETTINGS_FILE, path.join(configDir, "profiles", "claude-main", "claude", "settings.json"));

  const global = buildProfileLaunchPlan(configDir, { ...claudeProfile, claudeCodeSharedHome: true, scope: "global", settingsFile: "/tmp/claude-work/settings.json" }, "cli");
  assert.equal(global.env.LLMR_CLAUDE_CODE_SETTINGS_FILE, undefined);
  assert.equal(global.env.CLAUDE_CONFIG_DIR, path.resolve("/tmp/claude-work"));
});

test("a Claude Code launch plan on the default ~/.claude leaves CLAUDE_CONFIG_DIR unset", () => {
  const configDir = path.join(path.sep, "tmp", "llmr-config");
  const defaultHome = buildProfileLaunchPlan(configDir, { ...claudeProfile, scope: "global" }, "cli");
  assert.equal("CLAUDE_CONFIG_DIR" in defaultHome.env, false);

  const generated = buildProfileLaunchPlan(configDir, claudeProfile, "cli");
  assert.equal(generated.env.CLAUDE_CONFIG_DIR, path.join(configDir, "profiles", "claude-main", "claude"));
});

test("a Claude Code launch plan in a China time zone sets no TZ", () => {
  const previousTz = process.env.TZ;
  process.env.TZ = "Asia/Shanghai";
  try {
    const plan = buildProfileLaunchPlan(path.join(path.sep, "tmp", "llmr-config"), claudeProfile, "cli");
    assert.equal(plan.env.TZ, undefined);
  } finally {
    if (previousTz === undefined) delete process.env.TZ;
    else process.env.TZ = previousTz;
  }
});

test("buildProfileLaunchPlan creates LLMR-managed launcher paths", () => {
  const configDir = path.join(path.sep, "tmp", "llmr-config");
  const codexPlan = buildProfileLaunchPlan(configDir, codexProfile, "app");
  const claudePlan = buildProfileLaunchPlan(configDir, claudeProfile, "cli", ["--debug"]);
  const grokPlan = buildProfileLaunchPlan(configDir, grokProfile, "cli", ["--debug"]);
  const kimiPlan = buildProfileLaunchPlan(configDir, kimiProfile, "cli", ["--debug"]);
  const piPlan = buildProfileLaunchPlan(configDir, piProfile, "cli", ["--debug"]);
  const openCodePlan = buildProfileLaunchPlan(configDir, openCodeProfile, "cli", ["--debug"]);
  const kiloPlan = buildProfileLaunchPlan(configDir, kiloProfile, "cli", ["--debug"]);
  const workbuddyPlan = buildProfileLaunchPlan(configDir, workbuddyProfile, "app");

  assert.equal(codexPlan.surface, "app");
  assert.deepEqual(codexPlan.args, ["app"]);
  assert.equal(path.basename(codexPlan.command), process.platform === "win32" ? "llmr-codex-cli-stdio-codex-main.cmd" : "llmr-codex-cli-stdio-codex-main");
  assert.equal(codexPlan.env.LLMR_PROFILE_SURFACE, "app");

  assert.equal(claudePlan.surface, "cli");
  assert.deepEqual(claudePlan.args, ["--debug"]);
  assert.equal(path.basename(claudePlan.command), process.platform === "win32" ? "llmr-claude-code-wrapper-claude-main.cmd" : "llmr-claude-code-wrapper-claude-main");
  assert.equal(claudePlan.env.LLMR_PROFILE_SURFACE, "cli");
  assert.match(claudePlan.env.CLAUDE_CONFIG_DIR, /claude$/);
  assert.equal(claudePlan.env.ANTHROPIC_MODEL, "provider/model");
  assert.equal(claudePlan.env.LLMR_CLAUDE_CODE_MODEL, "provider/model");
  assert.equal(claudePlan.env.CODEXL_CLAUDE_CODE_MODEL, undefined);
  assert.equal(claudePlan.env.ANTHROPIC_DEFAULT_FABLE_MODEL, "provider/fable");
  assert.equal(claudePlan.env.ANTHROPIC_DEFAULT_OPUS_MODEL, "provider/opus");
  assert.equal(claudePlan.env.ANTHROPIC_DEFAULT_SONNET_MODEL, "provider/sonnet");
  assert.equal(claudePlan.env.ANTHROPIC_DEFAULT_HAIKU_MODEL, "provider/haiku");
  assert.equal(claudePlan.env.ANTHROPIC_SMALL_FAST_MODEL, undefined);

  assert.equal(grokPlan.surface, "cli");
  assert.deepEqual(grokPlan.args, ["--debug"]);
  assert.equal(path.basename(grokPlan.command), process.platform === "win32" ? "llmr-grok-cli-wrapper-grok-main.cmd" : "llmr-grok-cli-wrapper-grok-main");
  assert.equal(grokPlan.env.LLMR_PROFILE_SURFACE, "cli");

  assert.equal(kimiPlan.surface, "cli");
  assert.deepEqual(kimiPlan.args, ["--debug"]);
  assert.equal(path.basename(kimiPlan.command), process.platform === "win32" ? "llmr-kimi-cli-wrapper-kimi-main.cmd" : "llmr-kimi-cli-wrapper-kimi-main");
  assert.equal(kimiPlan.env.LLMR_PROFILE_SURFACE, "cli");

  assert.equal(piPlan.surface, "cli");
  assert.deepEqual(piPlan.args, ["--debug"]);
  assert.equal(path.basename(piPlan.command), process.platform === "win32" ? "llmr-pi-wrapper-pi-main.cmd" : "llmr-pi-wrapper-pi-main");
  assert.equal(piPlan.env.LLMR_PROFILE_SURFACE, "cli");
  assert.match(piPlan.env.PI_CODING_AGENT_DIR, /pi-main[\\/]pi$/);
  assert.match(piPlan.env.PI_CODING_AGENT_SESSION_DIR, /pi-main[\\/]pi[\\/]sessions$/);

  assert.equal(openCodePlan.surface, "cli");
  assert.deepEqual(openCodePlan.args, ["--debug"]);
  assert.equal(path.basename(openCodePlan.command), process.platform === "win32" ? "llmr-opencode-wrapper-opencode-main.cmd" : "llmr-opencode-wrapper-opencode-main");
  assert.match(openCodePlan.env.OPENCODE_CONFIG, /opencode[\\/]opencode\.jsonc$/);
  assert.throws(() => buildProfileLaunchPlan(configDir, openCodeProfile, "app"), /OpenCode App profiles/);

  assert.equal(kiloPlan.surface, "cli");
  assert.deepEqual(kiloPlan.args, ["--debug"]);
  assert.equal(path.basename(kiloPlan.command), process.platform === "win32" ? "llmr-kilo-wrapper-kilo-main.cmd" : "llmr-kilo-wrapper-kilo-main");
  assert.equal(kiloPlan.env.LLMR_PROFILE_SURFACE, "cli");
  assert.match(kiloPlan.env.KILO_CONFIG, /kilo[\\/]kilo\.jsonc$/);
  assert.throws(() => buildProfileLaunchPlan(configDir, kiloProfile, "app"), /does not support APP/);

  assert.equal(workbuddyPlan.surface, "app");
  assert.deepEqual(workbuddyPlan.args, ["app"]);
  assert.equal(path.basename(workbuddyPlan.command), process.platform === "win32" ? "llmr-codex-cli-stdio-workbuddy-main.cmd" : "llmr-codex-cli-stdio-workbuddy-main");
  assert.equal(workbuddyPlan.env.LLMR_PROFILE_SURFACE, "app");
  assert.throws(() => buildProfileLaunchPlan(configDir, workbuddyProfile, "cli"), /does not support CLI/);

  assert.throws(() => buildProfileLaunchPlan(configDir, claudeProfile, "app"), /Claude App opening/);
});

test("profile config paths honor LLMR, custom, and global scopes", () => {
  const configDir = path.join(path.sep, "tmp", "llmr-config");
  const customProfile = { ...codexProfile, id: "Custom Profile", scope: "custom" };
  const globalCodex = { ...codexProfile, codexHome: "~/codex-home", scope: "global" };

  assert.equal(
    llmrManagedProfileDir(configDir, customProfile),
    path.join(configDir, "profiles", "custom-profile", "custom")
  );
  assert.equal(
    resolveClaudeCodeSettingsFile(configDir, claudeProfile),
    path.join(configDir, "profiles", "claude-main", "claude", "settings.json")
  );
  assert.equal(
    resolveCodexConfigFile(configDir, customProfile),
    path.join(configDir, "profiles", "custom-profile", "custom", "codex", "config.toml")
  );
  assert.equal(
    resolveCodexConfigFile(configDir, workbuddyProfile),
    path.join(configDir, "profiles", "workbuddy-main", "workbuddy", "config.toml")
  );
  const runtimeHome = path.join(configDir, "runtime-home");
  const previousRuntimeHome = process.env.LLMR_INTERNAL_HOME_DIR;
  process.env.LLMR_INTERNAL_HOME_DIR = runtimeHome;
  try {
    assert.equal(resolveCodexConfigFile(configDir, globalCodex), path.join(runtimeHome, "codex-home", "config.toml"));
  } finally {
    process.env.LLMR_INTERNAL_HOME_DIR = previousRuntimeHome;
  }
  assert.equal(
    resolveOpenCodeConfigFile(configDir, openCodeProfile),
    path.join(configDir, "profiles", "opencode-main", "opencode", "opencode.jsonc")
  );
  assert.equal(
    resolveKiloConfigFile(configDir, kiloProfile),
    path.join(configDir, "profiles", "kilo-main", "kilo", "kilo.jsonc")
  );
});

test("on Windows a profile name the shell would read differently is given by id in the copied command", (t) => {
  const platform = Object.getOwnPropertyDescriptor(process, "platform");
  Object.defineProperty(process, "platform", { value: "win32" });
  t.after(() => Object.defineProperty(process, "platform", platform));

  for (const name of ['x" & calc & "', "my dir\\", "100%", "$env:USERNAME", "x”; echo INJECTED; “", "x„", "a!b", "a^b", "a`b"]) {
    assert.equal(profileOpenCommand(claudeProfile, "cli", "llmr", name), "llmr claude-main", name);
  }
  assert.equal(profileOpenCommand(claudeProfile, "cli", "llmr", "Claude & Main"), 'llmr "Claude & Main"');
  assert.equal(profileOpenCommand(claudeProfile, "cli", "C:\\Users\\a b\\llmr.cmd", "Claude Main"), '"C:\\Users\\a b\\llmr.cmd" "Claude Main"');
});

test("profileOpenCommand quotes profile references for shell usage", () => {
  const cliCommand = profileOpenCommand(claudeProfile, "cli", "llmr", "Claude Main");
  const appCommand = profileOpenCommand(codexProfile, "app", "llmr", "Codex Main");
  const workbuddyCommand = profileOpenCommand(workbuddyProfile, undefined, "llmr", "Workbuddy Main");

  assert.match(cliCommand, /Claude/);
  assert.match(cliCommand, /Main/);
  assert.equal(cliCommand.endsWith(" cli"), false);
  assert.match(appCommand, / app$/);
  assert.match(workbuddyCommand, / app$/);
});
