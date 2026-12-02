import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, lstatSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { isDeepStrictEqual } from "node:util";
import { writeWorkbuddyModelsConfig } from "@llmr/core/agents/codex/app-launch.ts";
import { resolveGrokSourceHome } from "@llmr/core/agents/grok/profile-config.ts";
import { resolveKimiSourceHome } from "@llmr/core/agents/kimi/profile-config.ts";
import { writePiGatewayConfig } from "@llmr/core/agents/pi/profile-config.ts";
import { loadAppConfig } from "@llmr/core/config/config.ts";
import { createDefaultAppConfig } from "@llmr/core/config/default-config.ts";
import { loadPersistedApiKeys, replacePersistedAppConfig, updatePersistedApiKeys } from "@llmr/core/config/config-repository.ts";
import { CONFIGDIR } from "@llmr/core/config/constants.ts";
import { resolveClaudeCodeSettingsFile } from "@llmr/core/profiles/launch-core.ts";
import { latestProfileApplyFailures, rememberProfileApplyFailures } from "@llmr/core/profiles/apply-failures.ts";
import { openProfileFromLlmr } from "@llmr/core/profiles/launch-service.ts";
import { applyProfileConfig, applyProfileRuntimeConfig, cleanupGeneratedBinBackups, mergeProfileStatuses, profileApplyFailure, reconcileProfileApiKeys, recoverGlobalAgentProfile, applyTakeoversAfterGatewayReplaced, restoreInactiveGlobalProfileConfigs, restoreGlobalProfileConfigsOnExit, restoreTakeoversWhenNoGatewayServes, warnProfileApplyFailures } from "@llmr/core/profiles/service.ts";
import { assertCodexFilesParse } from "../../support/codex-toml.mjs";
import { boundLogin } from "../../support/local-logins.mjs";

test("Grok profile source home follows profile and process environment overrides", () => {
  const previous = {
    GROK_CONFIG_DIR: process.env.GROK_CONFIG_DIR,
    GROK_HOME: process.env.GROK_HOME,
    GROK_STORAGE_DIR: process.env.GROK_STORAGE_DIR
  };
  try {
    process.env.GROK_HOME = "/tmp/process-grok-home";
    process.env.GROK_STORAGE_DIR = "/tmp/process-grok-storage";
    process.env.GROK_CONFIG_DIR = "/tmp/process-grok-config";
    assert.equal(resolveGrokSourceHome({ env: {} }), path.resolve("/tmp/process-grok-home"));
    assert.equal(resolveGrokSourceHome({ env: { GROK_HOME: "/tmp/profile-grok-home" } }), path.resolve("/tmp/profile-grok-home"));
    assert.equal(resolveGrokSourceHome({ env: { GROK_STORAGE_DIR: "/tmp/profile-grok-storage" } }), path.resolve("/tmp/profile-grok-storage"));
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
});

test("Kimi profile source home follows profile and process environment overrides", () => {
  const previous = process.env.KIMI_CODE_HOME;
  try {
    process.env.KIMI_CODE_HOME = "/tmp/process-kimi-home";
    assert.equal(resolveKimiSourceHome({ env: {} }), path.resolve("/tmp/process-kimi-home"));
    assert.equal(resolveKimiSourceHome({ env: { KIMI_CODE_HOME: "/tmp/profile-kimi-home" } }), path.resolve("/tmp/profile-kimi-home"));
    assert.equal(resolveKimiSourceHome({ env: { LLMR_KIMI_SOURCE_HOME: "/tmp/profile-kimi-source" } }), path.resolve("/tmp/profile-kimi-source"));
  } finally {
    if (previous === undefined) {
      delete process.env.KIMI_CODE_HOME;
    } else {
      process.env.KIMI_CODE_HOME = previous;
    }
  }
});

test("profile service cleans stale generated bin backups only", () => {
  const configDir = mkdtempSync(path.join(os.tmpdir(), "llmr-generated-bin-cleanup-"));
  try {
    const binDir = path.join(configDir, "bin");
    mkdirSync(binDir, { recursive: true });
    const deletedFiles = [
      "llmr-claude-code-api-key-default.llmr-backup-2026-01-01T00-00-00-000Z",
      "llmr-claude-code-wif-token-default.llmr-backup-2026-01-01T00-00-00-000Z",
      "llmr-claude-code-wrapper-default.llmr-original",
      "llmr-codex-cli-stdio-default.llmr-original-missing",
      "llmr-codex-cli-middleware.js.llmr-backup-2026-01-01T00-00-00-000Z",
      "llmr-pi-wrapper-default.llmr-original",
      "toolhub-mcp.js.llmr-backup-2026-01-01T00-00-00-000Z"
    ];
    const keptFiles = [
      "custom-tool.llmr-backup-2026-01-01T00-00-00-000Z",
      "notes.txt"
    ];
    for (const file of [...deletedFiles, ...keptFiles]) {
      writeFileSync(path.join(binDir, file), "old");
    }

    assert.equal(cleanupGeneratedBinBackups(configDir), deletedFiles.length);
    for (const file of deletedFiles) {
      assert.equal(existsSync(path.join(binDir, file)), false);
    }
    for (const file of keptFiles) {
      assert.equal(existsSync(path.join(binDir, file)), true);
    }
  } finally {
    rmSync(configDir, { force: true, recursive: true });
  }
});

test("profile service preserves user statusLine when the active global Claude takeover marker is unchanged", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-claude-statusline-"));
  const takeoverFile = path.join(CONFIGDIR, "global-profile-takeover.json");
  try {
    rmSync(takeoverFile, { force: true });
    const settingsFile = path.join(root, ".claude", "settings.json");
    mkdirSync(path.dirname(settingsFile), { recursive: true });
    writeFileSync(`${settingsFile}.llmr-original`, `${JSON.stringify({
      env: {
        USER_VALUE: "kept"
      },
      theme: "dark"
    }, null, 2)}\n`);
    writeFileSync(settingsFile, `${JSON.stringify({
      apiKeyHelper: "/tmp/llmr-claude-code-api-key-statusline-test",
      currentOnly: "kept",
      env: {
        ANTHROPIC_API_BASE_URL: "http://127.0.0.1:3456",
        ANTHROPIC_BASE_URL: "http://127.0.0.1:3456",
        CLAUDE_AGENT_API_BASE_URL: "http://127.0.0.1:3456",
        USER_VALUE: "kept"
      },
      statusLine: {
        command: "ccstatusline",
        type: "command"
      }
    }, null, 2)}\n`);

    const profile = {
      agent: "claude-code",
      enabled: true,
      env: {
        LLMR_CLAUDE_CODE_AUTH_MODE: "wif"
      },
      id: "default-claude-code",
      model: "Provider/model",
      name: "Claude Code",
      scope: "global",
      settingsFile,
      smallFastModel: "",
      surface: "auto"
    };
    mkdirSync(path.dirname(takeoverFile), { recursive: true });
    writeFileSync(takeoverFile, `${JSON.stringify({
      profiles: [{
        agent: "claude-code",
        id: profile.id,
        name: profile.name,
        settingsFile
      }],
      version: 1
    }, null, 2)}\n`);

    const config = createDefaultAppConfig();
    config.APIKEY = "llmr-profile-statusline-test";
    config.APIKEYS = [{
      createdAt: "2026-01-01T00:00:00.000Z",
      id: `profile:${profile.id}`,
      key: "llmr-profile-statusline-test",
      name: "Profile: Claude Code"
    }];
    config.Providers = [{
      api_base_url: "https://example.test/v1",
      api_key: "provider-key",
      models: ["model"],
      name: "Provider"
    }];
    config.profile.enabled = true;
    config.profile.profiles = [profile];

    const result = await applyProfileFixture(config);
    assert.equal(result.clients.some((client) => client.client === "claude-code" && client.ok), true);
    const current = JSON.parse(readFileSync(settingsFile, "utf8"));
    assert.deepEqual(current.statusLine, {
      command: "ccstatusline",
      type: "command"
    });
    assert.equal(current.apiKeyHelper, undefined);
    assert.equal(current.currentOnly, "kept");
    assert.equal(current.theme, undefined);
    assert.equal(current.env.USER_VALUE, "kept");
    assert.equal(current.env.ANTHROPIC_MODEL, "Provider/model");
  } finally {
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(takeoverFile, { force: true });
    rmSync(root, { force: true, recursive: true });
  }
});

test("profile service writes global Claude settings under the runtime home, never the process HOME", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const runtimeHome = process.env.LLMR_INTERNAL_HOME_DIR;
  const processHome = mkdtempSync(path.join(os.tmpdir(), "llmr-process-home-"));
  const previousEnv = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };
  const takeoverFile = path.join(CONFIGDIR, "global-profile-takeover.json");
  const processSettingsFile = path.join(processHome, ".claude", "settings.json");
  const runtimeSettingsFile = path.join(runtimeHome, ".claude", "settings.json");
  const untouched = `${JSON.stringify({ theme: "dark" }, null, 2)}\n`;
  try {
    rmSync(takeoverFile, { force: true });
    mkdirSync(path.dirname(processSettingsFile), { recursive: true });
    writeFileSync(processSettingsFile, untouched);
    mkdirSync(path.dirname(runtimeSettingsFile), { recursive: true });
    writeFileSync(runtimeSettingsFile, "{}\n");
    process.env.HOME = processHome;
    process.env.USERPROFILE = processHome;

    const profile = {
      agent: "claude-code",
      enabled: true,
      env: {},
      id: "default-claude-code",
      model: "Provider/model",
      name: "Claude Code",
      scope: "global",
      settingsFile: "~/.claude/settings.json",
      smallFastModel: "",
      surface: "auto"
    };
    const config = createDefaultAppConfig();
    config.APIKEY = "llmr-profile-runtime-home-test";
    config.APIKEYS = [{
      createdAt: "2026-01-01T00:00:00.000Z",
      id: `profile:${profile.id}`,
      key: "llmr-profile-runtime-home-test",
      name: "Profile: Claude Code"
    }];
    config.Providers = [{
      api_base_url: "https://example.test/v1",
      api_key: "provider-key",
      models: ["model"],
      name: "Provider"
    }];
    config.profile.enabled = true;
    config.profile.profiles = [profile];

    const result = await applyProfileFixture(config);
    assert.equal(result.clients.some((client) => client.client === "claude-code" && client.ok), true);
    assert.equal(readFileSync(processSettingsFile, "utf8"), untouched);
    assert.deepEqual(readdirSync(path.dirname(processSettingsFile)), ["settings.json"]);
    const helperFile = path.join(CONFIGDIR, "bin", `llmr-claude-code-api-key-default-claude-code${process.platform === "win32" ? ".cmd" : ""}`);
    const written = JSON.parse(readFileSync(runtimeSettingsFile, "utf8"));
    assert.equal(written.apiKeyHelper, process.platform === "win32" ? `"${helperFile}"` : helperFile);
  } finally {
    restoreEnv("HOME", previousEnv.HOME);
    restoreEnv("USERPROFILE", previousEnv.USERPROFILE);
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(takeoverFile, { force: true });
    rmSync(path.dirname(runtimeSettingsFile), { force: true, recursive: true });
    rmSync(processHome, { force: true, recursive: true });
  }
});

test("profile keys exist before any gateway runs, and a profile switched off loses its key", async () => {
  await updatePersistedApiKeys(() => [{ id: "user-key", key: "llmr-user-key-0123456789", name: "Mine" }]);
  try {
    const config = configWithProviderAndEnabledProfile("default-claude-code");
    await reconcileProfileApiKeys(config);
    const profileKey = config.APIKEYS.find((key) => key.name === "Profile: Claude Code");
    assert.match(profileKey?.key ?? "", /^llmr-profile-/);
    assert.deepEqual(config.APIKEYS.map((key) => key.id), ["user-key", "profile:default-claude-code"]);
    assert.deepEqual((await loadAppConfig()).APIKEYS.map((key) => key.id), ["user-key", "profile:default-claude-code"]);
    assert.equal(existsSync(path.join(process.env.LLMR_INTERNAL_HOME_DIR, ".claude", "settings.json")), false);

    await reconcileProfileApiKeys(config);
    assert.equal(config.APIKEYS.find((key) => key.name === "Profile: Claude Code")?.key, profileKey.key);

    config.profile.profiles.find((profile) => profile.id === "default-claude-code").enabled = false;
    await reconcileProfileApiKeys(config);
    assert.deepEqual(config.APIKEYS.map((key) => key.id), ["user-key"]);
    assert.deepEqual((await loadAppConfig()).APIKEYS.map((key) => key.id), ["user-key"]);
  } finally {
    await updatePersistedApiKeys(() => []);
  }
});

test("a profile gets no key while no provider offers a model", async () => {
  await updatePersistedApiKeys(() => []);
  const config = configWithProviderAndEnabledProfile("default-claude-code");
  config.Providers = [];
  await reconcileProfileApiKeys(config);
  assert.deepEqual(config.APIKEYS.map((key) => key.id), []);
  assert.deepEqual((await loadAppConfig()).APIKEYS.map((key) => key.id).filter((id) => id.startsWith("profile:")), []);
});

test("enabling the default Claude Code profile leaves the user's ~/.codex/config.toml byte for byte unchanged", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const runtimeHome = process.env.LLMR_INTERNAL_HOME_DIR;
  const takeoverFile = path.join(CONFIGDIR, "global-profile-takeover.json");
  const claudeDir = path.join(runtimeHome, ".claude");
  const codexDir = path.join(runtimeHome, ".codex");
  const codexConfigFile = path.join(codexDir, "config.toml");
  const userCodexConfig = "model = \"gpt-5\"\nmodel_provider = \"openai\"\n";
  try {
    rmSync(takeoverFile, { force: true });
    mkdirSync(codexDir, { recursive: true });
    writeFileSync(codexConfigFile, userCodexConfig);

    const config = createDefaultAppConfig();
    config.APIKEY = "llmr-profile-chosen-agent-test";
    config.Providers = [{
      api_base_url: "https://example.test/v1",
      api_key: "provider-key",
      models: ["model"],
      name: "Provider"
    }];
    config.profile.enabled = true;
    config.profile.profiles.find((profile) => profile.id === "default-claude-code").enabled = true;

    const result = await applyProfileFixture(config);
    assert.equal(result.clients.some((client) => client.client === "claude-code" && client.ok), true);
    assert.match(readFileSync(path.join(claudeDir, "settings.json"), "utf8"), /apiKeyHelper/);
    assert.equal(readFileSync(codexConfigFile, "utf8"), userCodexConfig);
    assert.deepEqual(readdirSync(codexDir), ["config.toml"]);
  } finally {
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(takeoverFile, { force: true });
    rmSync(claudeDir, { force: true, recursive: true });
    rmSync(codexDir, { force: true, recursive: true });
  }
});

test("profile service does not overwrite invalid global Claude settings JSON", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-claude-invalid-settings-"));
  const takeoverFile = path.join(CONFIGDIR, "global-profile-takeover.json");
  try {
    rmSync(takeoverFile, { force: true });
    const settingsFile = path.join(root, ".claude", "settings.json");
    mkdirSync(path.dirname(settingsFile), { recursive: true });
    const invalidContent = "{\n  \"statusLine\": {\n";
    writeFileSync(settingsFile, invalidContent);

    const profile = {
      agent: "claude-code",
      enabled: true,
      env: {},
      id: "invalid-claude-settings",
      model: "Provider/model",
      name: "Invalid Claude Settings",
      scope: "global",
      settingsFile,
      smallFastModel: "",
      surface: "auto"
    };
    const config = createDefaultAppConfig();
    config.APIKEY = "llmr-profile-invalid-settings-test";
    config.APIKEYS = [{
      createdAt: "2026-01-01T00:00:00.000Z",
      id: `profile:${profile.id}`,
      key: "llmr-profile-invalid-settings-test",
      name: "Profile: Invalid Claude Settings"
    }];
    config.Providers = [{
      api_base_url: "https://example.test/v1",
      api_key: "provider-key",
      models: ["model"],
      name: "Provider"
    }];
    config.profile.enabled = true;
    config.profile.profiles = [profile];

    const result = await applyProfileFixture(config);
    const status = result.clients.find((client) => client.client === "claude-code");
    assert.equal(status?.ok, false);
    assert.match(status?.message ?? "", /not valid JSON/);
    assert.equal(readFileSync(settingsFile, "utf8"), invalidContent);
  } finally {
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(takeoverFile, { force: true });
    rmSync(root, { force: true, recursive: true });
  }
});

test("profile service refuses to apply a Claude Code profile when the settings file pins Claude Code to a cloud gateway", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-claude-gateway-pinned-"));
  const takeoverFile = path.join(CONFIGDIR, "global-profile-takeover.json");
  try {
    rmSync(takeoverFile, { force: true });
    const settingsFile = path.join(root, ".claude", "settings.json");
    mkdirSync(path.dirname(settingsFile), { recursive: true });
    const pinned = { forceLoginGatewayUrl: "http://127.0.0.1:18080", forceLoginMethod: "gateway" };
    writeFileSync(settingsFile, `${JSON.stringify(pinned, null, 2)}\n`);

    const profile = {
      agent: "claude-code",
      enabled: true,
      env: {},
      id: "gateway-pinned-claude",
      model: "Provider/model",
      name: "Gateway Pinned Claude",
      scope: "global",
      settingsFile,
      smallFastModel: "",
      surface: "auto"
    };
    const config = createDefaultAppConfig();
    config.APIKEY = "llmr-profile-gateway-pinned-test";
    config.APIKEYS = [{
      createdAt: "2026-01-01T00:00:00.000Z",
      id: `profile:${profile.id}`,
      key: "llmr-profile-gateway-pinned-test",
      name: "Profile: Gateway Pinned Claude"
    }];
    config.Providers = [{
      api_base_url: "https://example.test/v1",
      api_key: "provider-key",
      models: ["model"],
      name: "Provider"
    }];
    config.profile.enabled = true;
    config.profile.profiles = [profile];

    const result = await applyProfileFixture(config);
    const status = result.clients.find((client) => client.client === "claude-code");
    assert.equal(status?.ok, false);
    assert.match(status?.message ?? "", /forceLoginMethod/);
    assert.ok((status?.message ?? "").includes(settingsFile));
    assert.deepEqual(JSON.parse(readFileSync(settingsFile, "utf8")), pinned);
  } finally {
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(takeoverFile, { force: true });
    rmSync(root, { force: true, recursive: true });
  }
});

test("profile service refuses to apply a Claude Code profile when a managed settings file pins Claude Code to a cloud gateway", { skip: !process.env.LLMR_INTERNAL_HOME_DIR || !process.env.LLMR_INTERNAL_CLAUDE_CODE_MANAGED_SETTINGS_DIR }, async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-claude-managed-pinned-"));
  const takeoverFile = path.join(CONFIGDIR, "global-profile-takeover.json");
  const managedDir = process.env.LLMR_INTERNAL_CLAUDE_CODE_MANAGED_SETTINGS_DIR;
  const managedFile = path.join(managedDir, "managed-settings.json");
  try {
    rmSync(takeoverFile, { force: true });
    mkdirSync(managedDir, { recursive: true });
    writeFileSync(managedFile, JSON.stringify({ allowedProviders: ["gateway"] }));
    const settingsFile = path.join(root, ".claude", "settings.json");
    mkdirSync(path.dirname(settingsFile), { recursive: true });
    writeFileSync(settingsFile, "{}\n");

    const profile = {
      agent: "claude-code",
      enabled: true,
      env: {},
      id: "managed-pinned-claude",
      model: "Provider/model",
      name: "Managed Pinned Claude",
      scope: "global",
      settingsFile,
      smallFastModel: "",
      surface: "auto"
    };
    const config = createDefaultAppConfig();
    config.APIKEY = "llmr-profile-managed-pinned-test";
    config.APIKEYS = [{
      createdAt: "2026-01-01T00:00:00.000Z",
      id: `profile:${profile.id}`,
      key: "llmr-profile-managed-pinned-test",
      name: "Profile: Managed Pinned Claude"
    }];
    config.Providers = [{
      api_base_url: "https://example.test/v1",
      api_key: "provider-key",
      models: ["model"],
      name: "Provider"
    }];
    config.profile.enabled = true;
    config.profile.profiles = [profile];

    const result = await applyProfileFixture(config);
    const status = result.clients.find((client) => client.client === "claude-code");
    assert.equal(status?.ok, false);
    assert.match(status?.message ?? "", /allowedProviders/);
    assert.ok((status?.message ?? "").includes(managedFile));
    assert.equal(readFileSync(settingsFile, "utf8"), "{}\n");
  } finally {
    rmSync(managedFile, { force: true });
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(takeoverFile, { force: true });
    rmSync(root, { force: true, recursive: true });
  }
});

test("takeovers another process restored are applied again by the process that takes over the gateway", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const takeoverFile = path.join(CONFIGDIR, "global-profile-takeover.json");
  const settingsFile = path.join(process.env.LLMR_INTERNAL_HOME_DIR, ".claude", "settings.json");
  const original = `${JSON.stringify({ theme: "dark" }, null, 2)}\n`;
  const profile = { agent: "claude-code", enabled: true, env: {}, id: "default-claude-code", model: "Provider/model", name: "Claude Code", scope: "global", settingsFile: "~/.claude/settings.json", smallFastModel: "", surface: "auto" };
  const config = createDefaultAppConfig();
  config.APIKEY = "llmr-profile-takeover-again-test";
  config.APIKEYS = [{ createdAt: "2026-01-01T00:00:00.000Z", id: `profile:${profile.id}`, key: "llmr-profile-takeover-again-test", name: "Profile: Claude Code" }];
  config.Providers = [{ api_base_url: "https://example.test/v1", api_key: "provider-key", models: ["model"], name: "Provider" }];
  config.profile.enabled = true;
  config.profile.profiles = [profile];
  const pointsAtGateway = () => Boolean(JSON.parse(readFileSync(settingsFile, "utf8")).apiKeyHelper);
  try {
    rmSync(takeoverFile, { force: true });
    mkdirSync(path.dirname(settingsFile), { recursive: true });
    writeFileSync(settingsFile, original);
    await replacePersistedAppConfig(config);
    await applyProfileFixture(config);
    assert.equal(pointsAtGateway(), true);
    const marker = readFileSync(takeoverFile, "utf8");

    // What another process does to the files as it stops, which leaves this process holding its own record of them.
    writeFileSync(settingsFile, original);
    rmSync(takeoverFile);

    // The process that takes over holds the config it loaded before the other one saved this profile.
    const held = createDefaultAppConfig();
    await applyTakeoversAfterGatewayReplaced(held);
    assert.equal(pointsAtGateway(), true);
    assert.equal(readFileSync(takeoverFile, "utf8"), marker);
    assert.deepEqual((await loadPersistedApiKeys()).map((apiKey) => apiKey.id), [`profile:${profile.id}`]);
  } finally {
    await replacePersistedAppConfig(createDefaultAppConfig());
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(takeoverFile, { force: true });
    rmSync(path.dirname(settingsFile), { force: true, recursive: true });
  }
});

test("a shared-home Claude Code profile never writes ~/.claude and blanks the user's credential and provider env", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const userSettingsFile = path.join(process.env.LLMR_INTERNAL_HOME_DIR, ".claude", "settings.json");
  const userSettings = `${JSON.stringify({ env: { ANTHROPIC_API_KEY: "user-key", ANTHROPIC_DEFAULT_OPUS_MODEL: "user-opus", ANTHROPIC_PROFILE: "work", CLAUDE_CODE_USE_BEDROCK: "1" } })}\n`;
  const profile = {
    agent: "claude-code",
    claudeCodeSharedHome: true,
    enabled: true,
    env: {},
    id: "shared-home-claude",
    model: "Provider/model",
    name: "Shared Home Claude",
    scope: "llmr",
    smallFastModel: "",
    surface: "cli"
  };
  const config = createDefaultAppConfig();
  config.APIKEY = "llmr-profile-shared-home-test";
  config.APIKEYS = [{ createdAt: "2026-01-01T00:00:00.000Z", id: `profile:${profile.id}`, key: "llmr-profile-shared-home-test", name: "Profile: Shared Home Claude" }];
  config.Providers = [{ api_base_url: "https://example.test/v1", api_key: "provider-key", models: ["model"], name: "Provider" }];
  config.profile.enabled = true;
  config.profile.profiles = [profile];
  try {
    mkdirSync(path.dirname(userSettingsFile), { recursive: true });
    writeFileSync(userSettingsFile, userSettings);

    const result = await applyProfileFixture(config);
    assert.equal(result.clients.find((client) => client.client === "claude-code")?.ok, true);
    assert.equal(readFileSync(userSettingsFile, "utf8"), userSettings);
    const settings = JSON.parse(readFileSync(path.join(CONFIGDIR, "profiles", profile.id, "claude", "settings.json"), "utf8"));
    assert.equal(settings.env.ANTHROPIC_API_KEY, "");
    assert.equal(settings.env.ANTHROPIC_AUTH_TOKEN, "");
    assert.equal(settings.env.CLAUDE_CODE_USE_BEDROCK, "");
    assert.equal(settings.env.ANTHROPIC_PROFILE, "");
    assert.equal(settings.env.ANTHROPIC_DEFAULT_OPUS_MODEL, "");
    assert.equal(settings.env.ANTHROPIC_MODEL, "Provider/model");
    assert.deepEqual(Object.keys(settings.env).filter((key) => key.startsWith("CODEXL_")), []);
    assert.equal(settings.env.ANTHROPIC_BASE_URL, `http://127.0.0.1:${config.gateway.port}`);
    assert.ok(settings.apiKeyHelper);
    if (process.platform !== "win32") {
      const wrapper = readFileSync(path.join(CONFIGDIR, "bin", `llmr-claude-code-wrapper-${profile.id}`), "utf8");
      assert.equal(wrapper.includes("CLAUDE_CONFIG_DIR"), false);
      assert.match(wrapper, /LLMR_CLAUDE_CODE_SETTINGS_FILE=/);
    }
    assert.equal(existsSync(path.join(CONFIGDIR, "profiles", profile.id, "claude", ".claude.json")), false);
    assert.equal(existsSync(path.join(CONFIGDIR, "global-profile-takeover.json")), false);
    assert.deepEqual(restoreGlobalProfileConfigsOnExit(config.profile.profiles), []);
    await restoreTakeoversWhenNoGatewayServes();
    assert.equal(readFileSync(userSettingsFile, "utf8"), userSettings);

    writeFileSync(userSettingsFile, JSON.stringify({ forceLoginMethod: "gateway" }));
    const refused = (await applyProfileFixture(config)).clients.find((client) => client.client === "claude-code");
    assert.equal(refused?.ok, false);
    assert.ok((refused?.message ?? "").includes(userSettingsFile));

    writeFileSync(userSettingsFile, userSettings);
    const relocatedDir = mkdtempSync(path.join(os.tmpdir(), "llmr-claude-config-dir-"));
    writeFileSync(path.join(relocatedDir, "settings.json"), JSON.stringify({ forceLoginMethod: "gateway" }));
    process.env.CLAUDE_CONFIG_DIR = relocatedDir;
    try {
      const relocated = (await applyProfileFixture(config)).clients.find((client) => client.client === "claude-code");
      assert.equal(relocated?.ok, false);
      assert.ok((relocated?.message ?? "").includes(path.join(relocatedDir, "settings.json")));
    } finally {
      delete process.env.CLAUDE_CONFIG_DIR;
      rmSync(relocatedDir, { force: true, recursive: true });
    }
  } finally {
    rmSync(path.dirname(userSettingsFile), { force: true, recursive: true });
    rmSync(path.join(CONFIGDIR, "profiles", profile.id), { force: true, recursive: true });
  }
});

test("a global Claude Code profile on the default ~/.claude unsets CLAUDE_CONFIG_DIR and writes no .claude.json", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const home = process.env.LLMR_INTERNAL_HOME_DIR;
  assert.equal(os.homedir(), home);
  const claudeDir = path.join(home, ".claude");
  const takeoverFile = path.join(CONFIGDIR, "global-profile-takeover.json");
  const profile = {
    agent: "claude-code",
    enabled: true,
    env: {},
    id: "default-home-claude",
    model: "Provider/model",
    name: "Default Home Claude",
    scope: "global",
    smallFastModel: "",
    surface: "cli"
  };
  const config = createDefaultAppConfig();
  config.APIKEY = "llmr-profile-default-home-test";
  config.APIKEYS = [{ createdAt: "2026-01-01T00:00:00.000Z", id: `profile:${profile.id}`, key: "llmr-profile-default-home-test", name: "Profile: Default Home Claude" }];
  config.Providers = [{ api_base_url: "https://example.test/v1", api_key: "provider-key", models: ["model"], name: "Provider" }];
  config.profile.enabled = true;
  config.profile.profiles = [profile];
  try {
    rmSync(takeoverFile, { force: true });
    const result = await applyProfileFixture(config);
    assert.equal(result.clients.find((client) => client.client === "claude-code")?.ok, true);
    assert.ok(existsSync(path.join(claudeDir, "settings.json")));
    assert.equal(existsSync(path.join(claudeDir, ".claude.json")), false);
    assert.equal(existsSync(path.join(home, ".claude.json")), false);
    const extension = process.platform === "win32" ? ".cmd" : "";
    const wrapper = readFileSync(path.join(CONFIGDIR, "bin", `llmr-claude-code-wrapper-${profile.id}${extension}`), "utf8");
    if (process.platform === "win32") {
      assert.match(wrapper, /^set CLAUDE_CONFIG_DIR=\r?$/m);
    } else {
      assert.match(wrapper, /^unset CLAUDE_CONFIG_DIR$/m);
      assert.doesNotMatch(wrapper, /export CLAUDE_CONFIG_DIR=/);
    }
  } finally {
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(takeoverFile, { force: true });
    rmSync(claudeDir, { force: true, recursive: true });
  }
});

test("a default-home Claude Code profile leaves ~/.claude.json and ~/.claude/.claude.json byte-identical through apply and disable", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const home = process.env.LLMR_INTERNAL_HOME_DIR;
  assert.equal(os.homedir(), home);
  const claudeDir = path.join(home, ".claude");
  const stateFile = path.join(home, ".claude.json");
  const nestedFile = path.join(claudeDir, ".claude.json");
  const state = "{\"keep\":\"home-state\"}\n";
  const nested = "{\"keep\":\"nested-state\"}\n";
  mkdirSync(claudeDir, { recursive: true });
  writeFileSync(stateFile, state);
  writeFileSync(nestedFile, nested);
  const { config, profile } = defaultHomeClaudeFixture("default-home-files");
  try {
    const applied = (await applyProfileFixture(config)).clients.find((client) => client.client === "claude-code");
    assert.equal(applied?.ok, true);
    assert.match(applied?.message ?? "", /Claude Code uses its own auto-compact windows for this profile\.$/);
    assert.equal(readFileSync(stateFile, "utf8"), state);
    assert.equal(readFileSync(nestedFile, "utf8"), nested);
    profile.enabled = false;
    await applyProfileFixture(config);
    assert.equal(readFileSync(stateFile, "utf8"), state);
    assert.equal(readFileSync(nestedFile, "utf8"), nested);
  } finally {
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(claudeDir, { force: true, recursive: true });
    rmSync(stateFile, { force: true });
  }
});

const accountFiles = (dir) => readdirSync(dir).filter((name) => name.startsWith(".claude.json"));

async function assertApplyAndDisableWriteNoAccountFile(id, settingsFile, home) {
  const { config, profile } = defaultHomeClaudeFixture(id, { settingsFile });
  const applied = (await applyProfileFixture(config)).clients.find((client) => client.client === "claude-code");
  assert.equal(applied?.ok, true);
  assert.deepEqual(accountFiles(home), []);
  assert.match(applied?.message ?? "", /Claude Code uses its own auto-compact windows for this profile\.$/);
  profile.enabled = false;
  await applyProfileFixture(config);
  assert.deepEqual(accountFiles(home), []);
}

function removeHomeSettingsFixture(home) {
  restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
  for (const name of readdirSync(home)) {
    if (name.startsWith(".claude.json") || name.startsWith("settings.json")) {
      rmSync(path.join(home, name), { force: true });
    }
  }
}

test("a settings file directly in the home folder never creates ~/.claude.json", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const home = process.env.LLMR_INTERNAL_HOME_DIR;
  try {
    await assertApplyAndDisableWriteNoAccountFile("home-settings-new", "~/settings.json", home);
  } finally {
    removeHomeSettingsFixture(home);
  }
});

test("a settings file directly in the home folder leaves an existing ~/.claude.json byte for byte", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const home = process.env.LLMR_INTERNAL_HOME_DIR;
  const stateFile = path.join(home, ".claude.json");
  const state = "{\"oauthAccount\":{\"emailAddress\":\"user@example.test\"}}\n";
  writeFileSync(stateFile, state);
  const { config, profile } = defaultHomeClaudeFixture("home-settings-existing", { settingsFile: "~/settings.json" });
  try {
    const applied = (await applyProfileFixture(config)).clients.find((client) => client.client === "claude-code");
    assert.equal(applied?.ok, true);
    assert.equal(readFileSync(stateFile, "utf8"), state);
    assert.deepEqual(accountFiles(home), [".claude.json"]);
    profile.enabled = false;
    await applyProfileFixture(config);
    assert.equal(readFileSync(stateFile, "utf8"), state);
    assert.deepEqual(accountFiles(home), [".claude.json"]);
  } finally {
    removeHomeSettingsFixture(home);
  }
});

test("a symlinked folder that resolves to the home folder is treated as the home folder", { skip: !process.env.LLMR_INTERNAL_HOME_DIR || process.platform === "win32" }, async () => {
  const home = process.env.LLMR_INTERNAL_HOME_DIR;
  const alias = path.join(home, "alias");
  symlinkSync(home, alias);
  try {
    await assertApplyAndDisableWriteNoAccountFile("home-settings-symlink", path.join(alias, "settings.json"), home);
  } finally {
    removeHomeSettingsFixture(home);
    rmSync(alias, { force: true });
  }
});

test("a home path written in another letter case is treated as the home folder", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async (t) => {
  const home = process.env.LLMR_INTERNAL_HOME_DIR;
  const upper = path.join(path.dirname(home), path.basename(home).toUpperCase());
  if (upper === home || !existsSync(upper)) {
    t.skip("the volume is case-sensitive");
    return;
  }
  try {
    await assertApplyAndDisableWriteNoAccountFile("home-settings-case", path.join(upper, "settings.json"), home);
  } finally {
    removeHomeSettingsFixture(home);
  }
});

test("a settings file in the OS home is guarded when the runtime home is elsewhere", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const home = process.env.LLMR_INTERNAL_HOME_DIR;
  assert.equal(os.homedir(), home);
  const elsewhere = mkdtempSync(path.join(os.tmpdir(), "llmr-runtime-home-"));
  process.env.LLMR_INTERNAL_HOME_DIR = elsewhere;
  try {
    await assertApplyAndDisableWriteNoAccountFile("home-settings-os-home", path.join(home, "settings.json"), home);
  } finally {
    removeHomeSettingsFixture(home);
    process.env.LLMR_INTERNAL_HOME_DIR = home;
    rmSync(elsewhere, { force: true, recursive: true });
  }
});

test("a settings file in the runtime home is guarded when the OS home is elsewhere", { skip: !process.env.LLMR_INTERNAL_HOME_DIR || process.platform === "win32" }, async () => {
  const home = process.env.LLMR_INTERNAL_HOME_DIR;
  const previousHome = process.env.HOME;
  const elsewhere = mkdtempSync(path.join(os.tmpdir(), "llmr-os-home-"));
  process.env.HOME = elsewhere;
  try {
    assert.notEqual(os.homedir(), home);
    await assertApplyAndDisableWriteNoAccountFile("home-settings-runtime-home", "~/settings.json", home);
  } finally {
    removeHomeSettingsFixture(home);
    restoreEnv("HOME", previousHome);
    rmSync(elsewhere, { force: true, recursive: true });
  }
});

const claudeLoginEnv = { LLMR_CLAUDE_CODE_AUTH_MODE: "claude-login" };

async function withClaudeLoginProfile(id, run, { beforeApply, passThrough = true, ...extra } = {}) {
  const claudeDir = path.join(process.env.LLMR_INTERNAL_HOME_DIR, ".claude");
  const userSettingsFile = path.join(claudeDir, "settings.json");
  const fixture = defaultHomeClaudeFixture(id, { env: { ...claudeLoginEnv }, ...extra });
  if (passThrough) {
    const login = boundLogin({ api_base_url: "https://example.test", api_key: "llmr-local-agent-login", models: ["claude-opus-4-8"], name: "Claude Code API" }, [{ key: "llmr-local-agent-claude-code-api-claude-code-oauth", providerName: "Claude Code API" }], "claude-code");
    fixture.config.Providers.push(login.provider);
    fixture.config.providerPlugins = login.plugins;
  }
  const apply = async () => {
    const applied = (await applyProfileFixture(fixture.config)).clients.find((client) => client.client === "claude-code");
    assert.equal(applied?.ok, true, applied?.message);
    return applied;
  };
  const settingsFile = fixture.profile.claudeCodeSharedHome ? path.join(CONFIGDIR, "profiles", id, "claude", "settings.json") : userSettingsFile;
  try {
    mkdirSync(claudeDir, { recursive: true });
    beforeApply?.(userSettingsFile);
    await run({
      ...fixture,
      apply,
      key: () => fixture.config.APIKEYS[0].key,
      readSettings: () => JSON.parse(readFileSync(settingsFile, "utf8")),
      settingsFile,
      switchOff: async () => {
        fixture.profile.enabled = false;
        await applyProfileFixture(fixture.config);
      },
      userSettingsFile
    });
  } finally {
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(claudeDir, { force: true, recursive: true });
    rmSync(path.join(CONFIGDIR, "profiles", id), { force: true, recursive: true });
  }
}

function writeUserClaudeSettings(settings) {
  return (file) => writeFileSync(file, `${JSON.stringify(settings, null, 2)}\n`);
}

const userCustomHeaders = "X-Org-Route: prod\nX-Tenant: example";

test("Claude login mode writes the gateway key as a custom header and no apiKeyHelper", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withClaudeLoginProfile("claude-login-header", async ({ apply, key, readSettings }) => {
    await apply();
    const settings = readSettings();
    assert.ok(settings.env.ANTHROPIC_CUSTOM_HEADERS === `x-llmr-api-key: ${key()}`, "the custom headers hold only the gateway key line");
    assert.equal("apiKeyHelper" in settings, false);
    assert.equal(settings.env.ANTHROPIC_AUTH_TOKEN, undefined);
    assert.equal(settings.env.ANTHROPIC_API_KEY, undefined);
  });
});

test("Claude login mode keeps the user's own custom headers", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withClaudeLoginProfile("claude-login-user-headers", async ({ apply, key, readSettings, settingsFile }) => {
    await apply();
    assert.ok(readSettings().env.ANTHROPIC_CUSTOM_HEADERS === `${userCustomHeaders}\nx-llmr-api-key: ${key()}`, "the user's lines come first, then the gateway key line");
    const written = readFileSync(settingsFile, "utf8");
    await apply();
    assert.ok(readFileSync(settingsFile, "utf8") === written, "a second apply leaves the file byte for byte");
  }, { beforeApply: writeUserClaudeSettings({ env: { ANTHROPIC_CUSTOM_HEADERS: userCustomHeaders } }) });
});

test("a rotated profile key alone rewrites the settings", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withClaudeLoginProfile("claude-login-rotated", async ({ apply, config, key, readSettings }) => {
    await apply();
    const oldKey = key();
    config.APIKEYS[0].key = "llmr-rotated-key-0002";
    await apply();
    const headers = readSettings().env.ANTHROPIC_CUSTOM_HEADERS;
    assert.ok(headers.endsWith(`x-llmr-api-key: ${key()}`), "the value ends with the new key");
    assert.equal(headers.includes(oldKey), false, "no line holds the old key");
  });
});

test("a shared-home profile carries the user's own custom headers", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const userSettings = `${JSON.stringify({ env: { ANTHROPIC_CUSTOM_HEADERS: "X-Org-Route: prod" } })}\n`;
  await withClaudeLoginProfile("claude-login-shared-home", async ({ apply, key, readSettings, userSettingsFile }) => {
    await apply();
    assert.ok(readSettings().env.ANTHROPIC_CUSTOM_HEADERS === `X-Org-Route: prod\nx-llmr-api-key: ${key()}`, "LLMR's file holds the user's line and the gateway key line");
    assert.equal(readFileSync(userSettingsFile, "utf8"), userSettings);
  }, { beforeApply: (file) => writeFileSync(file, userSettings), claudeCodeSharedHome: true, scope: "llmr" });
});

test("a shared-home profile whose own env sets custom headers uses them and not the user's file", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withClaudeLoginProfile("claude-login-shared-home-own", async ({ apply, key, readSettings }) => {
    await apply();
    assert.ok(readSettings().env.ANTHROPIC_CUSTOM_HEADERS === `X-Profile-Route: own\nx-llmr-api-key: ${key()}`, "LLMR's file holds the profile's line and the gateway key line");
  }, {
    beforeApply: (file) => writeFileSync(file, `${JSON.stringify({ env: { ANTHROPIC_CUSTOM_HEADERS: "X-Org-Route: prod" } })}\n`),
    claudeCodeSharedHome: true,
    env: { ...claudeLoginEnv, ANTHROPIC_CUSTOM_HEADERS: "X-Profile-Route: own" },
    scope: "llmr"
  });
});

test("a shared-home profile follows the user's custom headers on the next apply", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const userSettings = (headers) => `${JSON.stringify({ env: headers ? { ANTHROPIC_CUSTOM_HEADERS: headers } : {} })}\n`;
  await withClaudeLoginProfile("claude-login-shared-home-edit", async ({ apply, key, readSettings, userSettingsFile }) => {
    await apply();
    writeFileSync(userSettingsFile, userSettings("X-Org-Route: staging"));
    await apply();
    assert.ok(readSettings().env.ANTHROPIC_CUSTOM_HEADERS === `X-Org-Route: staging\nx-llmr-api-key: ${key()}`, "LLMR's file holds the user's new line");
    writeFileSync(userSettingsFile, userSettings());
    await apply();
    assert.ok(readSettings().env.ANTHROPIC_CUSTOM_HEADERS === `x-llmr-api-key: ${key()}`, "LLMR's file drops a line the user removed");
  }, { beforeApply: (file) => writeFileSync(file, userSettings("X-Org-Route: prod")), claudeCodeSharedHome: true, scope: "llmr" });
});

test("a shared-home profile says when the user's settings file cannot be read and keeps the last headers", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withClaudeLoginProfile("claude-login-shared-home-broken", async ({ apply, key, readSettings, userSettingsFile }) => {
    await apply();
    writeFileSync(userSettingsFile, "{ not json");
    const applied = await apply();
    assert.match(applied.message, /Your custom headers could not be read from .*settings\.json, so this profile keeps the ones from the last apply\.$/);
    assert.ok(readSettings().env.ANTHROPIC_CUSTOM_HEADERS === `X-Org-Route: prod\nx-llmr-api-key: ${key()}`, "the last copied line stays");
  }, { beforeApply: (file) => writeFileSync(file, `${JSON.stringify({ env: { ANTHROPIC_CUSTOM_HEADERS: "X-Org-Route: prod" } })}\n`), claudeCodeSharedHome: true, scope: "llmr" });
});

test("switching from Claude login back to the helper removes the gateway key line", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withClaudeLoginProfile("claude-login-to-helper", async ({ apply, profile, readSettings }) => {
    await apply();
    assert.ok(readSettings().env.ANTHROPIC_CUSTOM_HEADERS.includes("x-llmr-api-key: "), "apply wrote the key line");
    profile.env = {};
    await apply();
    assert.ok(readSettings().env.ANTHROPIC_CUSTOM_HEADERS === userCustomHeaders, "only the user's lines are left");
    assert.equal(typeof readSettings().apiKeyHelper, "string");
  }, { beforeApply: writeUserClaudeSettings({ env: { ANTHROPIC_CUSTOM_HEADERS: userCustomHeaders } }) });
});

test("a helper-mode restore after Claude login mode gives back the file the user had", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withClaudeLoginProfile("claude-login-snapshot", async ({ apply, profile, readSettings, switchOff }) => {
    await apply();
    profile.env = {};
    await apply();
    await switchOff();
    assert.ok(isDeepStrictEqual(readSettings(), {}), "the file is what the user wrote");
  }, { beforeApply: writeUserClaudeSettings({}) });
});

const claudeSettingsBackups = (file) => readdirSync(path.dirname(file)).filter((name) => name.startsWith("settings.json.llmr-backup-")).sort();
const claudeDirFilesHolding = (file, text) => filesHolding(path.dirname(file), text).length;

test("no backup of a Claude login settings file holds the gateway key line", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withClaudeLoginProfile("claude-login-backups", async ({ apply, config, key, settingsFile, switchOff }) => {
    await apply();
    const first = key();
    config.APIKEYS[0].key = "llmr-rotated-key-0002";
    await apply();
    assert.equal(claudeDirFilesHolding(settingsFile, `x-llmr-api-key: ${first}`), 0, "after a rotation no file in ~/.claude holds the old key, backups included");
    await switchOff();
    assert.equal(claudeDirFilesHolding(settingsFile, "x-llmr-api-key: llmr-rotated-key-0002"), 0, "after a restore no file in ~/.claude holds the last key, backups included");
    assert.equal(claudeDirFilesHolding(settingsFile, "x-llmr-api-key"), 0, "after a restore no file in ~/.claude holds a gateway key line");
    assert.ok(claudeSettingsBackups(settingsFile).length >= 2, "the backups were still made");
  }, { beforeApply: writeUserClaudeSettings({ theme: "dark" }) });
});

test("a backup of a Claude login settings file keeps the user's own custom headers", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withClaudeLoginProfile("claude-login-backup-headers", async ({ apply, config, settingsFile }) => {
    await apply();
    config.APIKEYS[0].key = "llmr-rotated-key-0002";
    await apply();
    const newest = claudeSettingsBackups(settingsFile).at(-1);
    const parsed = JSON.parse(readFileSync(path.join(path.dirname(settingsFile), newest), "utf8"));
    assert.ok(parsed.env.ANTHROPIC_CUSTOM_HEADERS === userCustomHeaders, "the backup holds the user's lines and no key line");
  }, { beforeApply: writeUserClaudeSettings({ env: { ANTHROPIC_CUSTOM_HEADERS: userCustomHeaders } }) });
});

test("a quit leaves no backup that holds the gateway key line", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withClaudeLoginProfile("claude-login-quit", async ({ apply, config, key, settingsFile }) => {
    await apply();
    const thatKey = key();
    restoreGlobalProfileConfigsOnExit(config.profile.profiles);
    assert.equal(claudeDirFilesHolding(settingsFile, `x-llmr-api-key: ${thatKey}`), 0, "after a quit no file in ~/.claude holds the key, backups included");
  }, { beforeApply: writeUserClaudeSettings({ theme: "dark" }) });
});

test("the restore an apply with no gateway model runs leaves no file that holds the gateway key line", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withClaudeLoginProfile("claude-login-no-gateway-model", async ({ apply, config, key, settingsFile }) => {
    await apply();
    const thatKey = key();
    config.Providers = [];
    await applyProfileFixture(config);
    assert.equal(claudeDirFilesHolding(settingsFile, `x-llmr-api-key: ${thatKey}`), 0, "no file in ~/.claude holds the key, backups included");
    assert.ok(claudeSettingsBackups(settingsFile).length >= 2);
  }, { beforeApply: writeUserClaudeSettings({ theme: "dark" }) });
});

for (const [name, loseState] of [["a deleted profile's restore", false], ["a restore with no profile state", true]]) {
  test(`${name} leaves no backup that holds the gateway key line`, { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
    const id = loseState ? "claude-login-no-owner" : "claude-login-orphan";
    await withClaudeLoginProfile(id, async ({ apply, key, settingsFile }) => {
      await apply();
      const thatKey = key();
      if (loseState) {
        rmSync(path.join(CONFIGDIR, "profiles", id), { force: true, recursive: true });
      }
      const before = claudeSettingsBackups(settingsFile).length;
      restoreInactiveGlobalProfileConfigs([]);
      assert.ok(claudeSettingsBackups(settingsFile).length > before, "the restore made a backup");
      assert.equal(claudeDirFilesHolding(settingsFile, `x-llmr-api-key: ${thatKey}`), 0, "no file in ~/.claude holds the key, backups included");
    }, { beforeApply: writeUserClaudeSettings({ theme: "dark" }) });
  });
}

test("the gateway env sync leaves no backup that holds a gateway key line", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const seededKey = "llmr-seeded-key-0009";
  await withClaudeLoginProfile("claude-login-sync", async ({ apply, userSettingsFile }) => {
    await apply();
    const backups = claudeSettingsBackups(userSettingsFile).map((name) => readFileSync(path.join(path.dirname(userSettingsFile), name), "utf8"));
    assert.ok(backups.length > 0, "the sync made a backup");
    assert.equal(backups.filter((content) => content.includes(seededKey)).length, 0, "no backup holds the seeded key");
  }, {
    beforeApply: writeUserClaudeSettings({
      env: {
        ANTHROPIC_API_BASE_URL: "http://127.0.0.1:3456",
        ANTHROPIC_BASE_URL: "http://127.0.0.1:3456",
        ANTHROPIC_CUSTOM_HEADERS: `X-Org-Route: prod\nx-llmr-api-key: ${seededKey}`,
        CLAUDE_AGENT_API_BASE_URL: "http://127.0.0.1:3456"
      },
      theme: "dark"
    }),
    scope: "llmr"
  });
});

test("a backup of a settings file with no gateway key line is a byte-for-byte copy", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const userSettings = '{"theme":"dark","env":{"X_USER":"1"}}';
  await withClaudeLoginProfile("claude-login-plain-copy", async ({ apply, settingsFile }) => {
    await apply();
    const backups = claudeSettingsBackups(settingsFile).map((name) => readFileSync(path.join(path.dirname(settingsFile), name), "utf8"));
    assert.ok(backups.includes(userSettings), "a backup equals the user's file exactly");
  }, { beforeApply: (file) => writeFileSync(file, userSettings) });
});

test("eight key rotations keep the backup of the user's own file", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withClaudeLoginProfile("claude-login-prune", async ({ apply, config, settingsFile }) => {
    for (let rotation = 1; rotation <= 8; rotation += 1) {
      config.APIKEYS[0].key = `llmr-rotated-key-${String(rotation).padStart(4, "0")}`;
      await apply();
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    const backups = claudeSettingsBackups(settingsFile).map((name) => JSON.parse(readFileSync(path.join(path.dirname(settingsFile), name), "utf8")));
    assert.ok(backups.length > 5, "pruning ran");
    assert.ok(backups.some((settings) => isDeepStrictEqual(settings, {})), "the user's own {} backup is kept");
  }, { beforeApply: writeUserClaudeSettings({}) });
});

test("switching from the helper to Claude login removes the helper script", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withClaudeLoginProfile("claude-login-from-helper", async ({ apply, profile }) => {
    const helperFile = path.join(CONFIGDIR, "bin", `llmr-claude-code-api-key-claude-login-from-helper${process.platform === "win32" ? ".cmd" : ""}`);
    profile.env = {};
    await apply();
    assert.equal(existsSync(helperFile), true);
    profile.env = { ...claudeLoginEnv };
    await apply();
    assert.equal(existsSync(helperFile), false);
  });
});

test("Claude login mode without a pass-through provider says so", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withClaudeLoginProfile("claude-login-no-provider", async ({ apply }) => {
    const applied = await apply();
    assert.match(applied.message, /Claude login mode needs the Claude Code API provider/);
  }, { passThrough: false });
});

test("a user's settings file that holds only custom headers still counts as the user's", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = { env: { ANTHROPIC_CUSTOM_HEADERS: "X-Org-Route: prod" } };
  await withClaudeLoginProfile("claude-login-user-file", async ({ apply, readSettings, switchOff }) => {
    await apply();
    await switchOff();
    assert.ok(isDeepStrictEqual(readSettings(), original), "the file is what the user wrote");
  }, { beforeApply: writeUserClaudeSettings(original) });
});

test("a restore keeps a custom header the user added while Claude login mode was on", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withClaudeLoginProfile("claude-login-user-edit", async ({ apply, readSettings, settingsFile, switchOff }) => {
    await apply();
    const settings = readSettings();
    settings.env.ANTHROPIC_CUSTOM_HEADERS = `X-Tenant: example\n${settings.env.ANTHROPIC_CUSTOM_HEADERS}`;
    writeFileSync(settingsFile, `${JSON.stringify(settings, null, 2)}\n`);
    await switchOff();
    assert.ok(readSettings().env.ANTHROPIC_CUSTOM_HEADERS === "X-Tenant: example\nX-Org-Route: prod", "the user's edit and original line are left");
  }, { beforeApply: writeUserClaudeSettings({ env: { ANTHROPIC_CUSTOM_HEADERS: "X-Org-Route: prod" } }) });
});

test("a restore removes the gateway key line and keeps the user's headers", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withClaudeLoginProfile("claude-login-restore", async ({ apply, key, readSettings, switchOff }) => {
    await apply();
    assert.ok(readSettings().env.ANTHROPIC_CUSTOM_HEADERS.includes(`x-llmr-api-key: ${key()}`), "apply wrote the gateway key line");
    await switchOff();
    assert.ok(readSettings().env.ANTHROPIC_CUSTOM_HEADERS === userCustomHeaders, "only the user's lines are left");
  }, { beforeApply: writeUserClaudeSettings({ env: { ANTHROPIC_CUSTOM_HEADERS: userCustomHeaders } }) });
});

test("a restore removes the key when only the gateway key line was there", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withClaudeLoginProfile("claude-login-restore-only-key", async ({ apply, key, readSettings, switchOff }) => {
    await apply();
    assert.ok(readSettings().env.ANTHROPIC_CUSTOM_HEADERS === `x-llmr-api-key: ${key()}`, "apply wrote the gateway key line");
    await switchOff();
    const settings = readSettings();
    assert.equal("ANTHROPIC_CUSTOM_HEADERS" in settings.env, false);
    assert.equal(settings.env.USER_VALUE, "kept");
  }, { beforeApply: writeUserClaudeSettings({ env: { USER_VALUE: "kept" } }) });
});

test("a default-home Claude Code profile writes a cmd wrapper that clears CLAUDE_CONFIG_DIR",{ skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const home = process.env.LLMR_INTERNAL_HOME_DIR;
  const platform = Object.getOwnPropertyDescriptor(process, "platform");
  const { config, profile } = defaultHomeClaudeFixture("default-home-cmd");
  Object.defineProperty(process, "platform", { value: "win32" });
  try {
    const applied = (await applyProfileFixture(config)).clients.find((client) => client.client === "claude-code");
    Object.defineProperty(process, "platform", platform);
    assert.equal(applied?.ok, true);
    const wrapper = readFileSync(path.join(CONFIGDIR, "bin", `llmr-claude-code-wrapper-${profile.id}.cmd`), "utf8");
    assert.match(wrapper, /^set CLAUDE_CONFIG_DIR=\r?$/m);
    assert.doesNotMatch(wrapper, /^set CLAUDE_CONFIG_DIR=[^\r\n]/m);
  } finally {
    Object.defineProperty(process, "platform", platform);
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(path.join(CONFIGDIR, "bin", `llmr-claude-code-wrapper-${profile.id}.cmd`), { force: true });
    rmSync(path.join(home, ".claude"), { force: true, recursive: true });
  }
});

test("a global Claude Code profile with its own settings file keeps CLAUDE_CONFIG_DIR and its auto-compact cache", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const home = process.env.LLMR_INTERNAL_HOME_DIR;
  const dir = path.join(home, ".claude-work");
  const { config, profile } = defaultHomeClaudeFixture("own-home-claude", { settingsFile: "~/.claude-work/settings.json" });
  try {
    const applied = (await applyProfileFixture(config)).clients.find((client) => client.client === "claude-code");
    assert.equal(applied?.ok, true);
    assert.doesNotMatch(applied?.message ?? "", /own auto-compact windows/);
    assert.ok(JSON.parse(readFileSync(path.join(dir, ".claude.json"), "utf8")).autoCompactWindowsCache);
    if (process.platform === "win32") {
      const wrapper = readFileSync(path.join(CONFIGDIR, "bin", `llmr-claude-code-wrapper-${profile.id}.cmd`), "utf8");
      assert.ok(wrapper.split("\r\n").includes(`set CLAUDE_CONFIG_DIR=${dir}`), wrapper);
      assert.doesNotMatch(wrapper, /^set CLAUDE_CONFIG_DIR=\r?$/m);
    } else {
      const wrapper = readFileSync(path.join(CONFIGDIR, "bin", `llmr-claude-code-wrapper-${profile.id}`), "utf8");
      assert.ok(wrapper.split("\n").includes(`export CLAUDE_CONFIG_DIR='${dir}'`));
      assert.doesNotMatch(wrapper, /^unset CLAUDE_CONFIG_DIR$/m);
    }
    assert.equal(existsSync(path.join(home, ".claude.json")), false);
  } finally {
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(dir, { force: true, recursive: true });
  }
});

test("a Claude Code apply says it left a .claude.json that is a link", { skip: !process.env.LLMR_INTERNAL_HOME_DIR || process.platform === "win32" }, async () => {
  const home = process.env.LLMR_INTERNAL_HOME_DIR;
  const dir = path.join(home, ".claude-work");
  const account = path.join(home, "account.json");
  const { config } = defaultHomeClaudeFixture("linked-claude-json", { settingsFile: "~/.claude-work/settings.json" });
  try {
    mkdirSync(dir, { recursive: true });
    writeFileSync(account, "{}\n");
    symlinkSync(account, path.join(dir, ".claude.json"));
    const applied = (await applyProfileFixture(config)).clients.find((client) => client.client === "claude-code");
    assert.equal(applied?.ok, true, applied?.message);
    assert.ok(applied.message.includes(`Claude Code uses its own auto-compact windows for this profile, because ${path.join(dir, ".claude.json")} is a link, and LLMR never writes through one.`), applied.message);
    assert.equal(readFileSync(account, "utf8"), "{}\n");
  } finally {
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(dir, { force: true, recursive: true });
    rmSync(account, { force: true });
  }
});

test("a default-home Claude Code profile's wrapper clears CLAUDE_CONFIG_DIR after any profile value", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const home = process.env.LLMR_INTERNAL_HOME_DIR;
  const { config, profile } = defaultHomeClaudeFixture("default-home-order", { env: { CLAUDE_CONFIG_DIR: "/somewhere/else" } });
  const windows = process.platform === "win32";
  try {
    await applyProfileFixture(config);
    const lines = readFileSync(path.join(CONFIGDIR, "bin", `llmr-claude-code-wrapper-${profile.id}${windows ? ".cmd" : ""}`), "utf8").split(windows ? "\r\n" : "\n");
    const clearedAt = lines.indexOf(windows ? "set CLAUDE_CONFIG_DIR=" : "unset CLAUDE_CONFIG_DIR");
    assert.ok(clearedAt > 0);
    assert.deepEqual(lines.slice(clearedAt + 1).filter((line) => line.includes("CLAUDE_CONFIG_DIR")), []);
  } finally {
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(path.join(home, ".claude"), { force: true, recursive: true });
  }
});

test("a saved config with the top-level profile flag stuck off still applies its enabled profile", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-claude-profile-disabled-"));
  try {
    const settingsFile = path.join(root, ".claude", "settings.json");
    mkdirSync(path.dirname(settingsFile), { recursive: true });
    writeFileSync(settingsFile, `${JSON.stringify({
      env: {
        USER_VALUE: "kept"
      },
      permissions: {
        allow: ["Bash(echo:*)"]
      }
    }, null, 2)}\n`);

    const profile = {
      agent: "claude-code",
      enabled: true,
      env: {},
      id: "top-level-disabled-claude-settings",
      model: "Provider/model",
      name: "Top Level Disabled Claude Settings",
      scope: "global",
      settingsFile,
      smallFastModel: "",
      surface: "auto"
    };
    const config = createDefaultAppConfig();
    config.APIKEY = "llmr-profile-disabled-test";
    config.APIKEYS = [{
      createdAt: "2026-01-01T00:00:00.000Z",
      id: `profile:${profile.id}`,
      key: "llmr-profile-disabled-test",
      name: "Profile: Top Level Disabled Claude Settings"
    }];
    config.Providers = [{
      api_base_url: "https://example.test/v1",
      api_key: "provider-key",
      models: ["model"],
      name: "Provider"
    }];
    config.profile.enabled = false;
    config.profile.profiles = [profile];

    await replacePersistedAppConfig(config);

    const result = await applyProfileFixture(await loadAppConfig());
    const status = result.clients.find((client) => client.client === "claude-code");
    assert.equal(result.enabled, true);
    assert.equal(status?.enabled, true);
    assert.equal(status?.ok, true);
    const current = JSON.parse(readFileSync(settingsFile, "utf8"));
    assert.equal(typeof current.apiKeyHelper, "string");
    assert.equal(current.env.USER_VALUE, "kept");
    assert.deepEqual(current.permissions, {
      allow: ["Bash(echo:*)"]
    });
  } finally {
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(root, { force: true, recursive: true });
  }
});

test("profile service does not rewrite user Claude settings for stale legacy profile flags without profiles", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const home = mkdtempSync(path.join(os.tmpdir(), "llmr-stale-legacy-profile-home-"));
  const previousHome = process.env.HOME;
  const previousUserProfile = process.env.USERPROFILE;
  const previousRuntimeHome = process.env.LLMR_INTERNAL_HOME_DIR;
  const takeoverFile = path.join(CONFIGDIR, "global-profile-takeover.json");
  try {
    process.env.HOME = home;
    process.env.USERPROFILE = home;
    process.env.LLMR_INTERNAL_HOME_DIR = home;
    assert.equal(os.homedir(), home);
    const settingsFile = path.join(home, ".claude", "settings.json");
    mkdirSync(path.dirname(settingsFile), { recursive: true });
    const originalSettings = `${JSON.stringify({
      env: {
        USER_VALUE: "original"
      },
      theme: "dark"
    }, null, 2)}\n`;
    const backupSettings = `${JSON.stringify({
      env: {
        USER_VALUE: "backup"
      },
      outputStyle: "backup"
    }, null, 2)}\n`;
    const userSettings = `${JSON.stringify({
      apiKeyHelper: "/home/user/.llm-router/bin/llmr-claude-code-api-key-claude-code",
      env: {
        ANTHROPIC_API_BASE_URL: "http://127.0.0.1:3456",
        ANTHROPIC_BASE_URL: "http://127.0.0.1:3456",
        CLAUDE_AGENT_API_BASE_URL: "http://127.0.0.1:3456",
        USER_VALUE: "kept"
      },
      model: "user-model",
      outputStyle: "concise",
      permissions: {
        allow: ["Bash(echo:*)"]
      }
    }, null, 2)}\n`;
    writeFileSync(`${settingsFile}.llmr-original`, originalSettings);
    writeFileSync(`${settingsFile}.llmr-backup-2026-07-28T16-26-39-119Z`, backupSettings);
    writeFileSync(settingsFile, userSettings);
    mkdirSync(path.dirname(takeoverFile), { recursive: true });
    writeFileSync(takeoverFile, `${JSON.stringify({
      profiles: [{
        agent: "claude-code",
        id: "default-claude-code",
        name: "Claude Code",
        settingsFile: "~/.claude/settings.json"
      }],
      version: 1
    }, null, 2)}\n`);
    const backupNames = readdirSync(path.dirname(settingsFile)).filter((name) => name.startsWith("settings.json.llmr-backup-")).sort();

    const staleLegacyConfig = createDefaultAppConfig();
    staleLegacyConfig.profile.enabled = true;
    staleLegacyConfig.profile.claudeCode.enabled = true;
    staleLegacyConfig.profile.claudeCode.settingsFile = "~/.claude/settings.json";
    staleLegacyConfig.profile.codex.enabled = true;
    staleLegacyConfig.profile.profiles = [];
    await replacePersistedAppConfig(staleLegacyConfig);

    const loadedConfig = await loadAppConfig();
    assert.equal(loadedConfig.profile.enabled, false);
    assert.equal(loadedConfig.profile.claudeCode.enabled, false);
    assert.equal(loadedConfig.profile.codex.enabled, false);
    assert.deepEqual(loadedConfig.profile.profiles, []);

    const result = await applyProfileFixture(loadedConfig);
    assert.equal(result.enabled, false);
    assert.deepEqual(JSON.parse(readFileSync(settingsFile, "utf8")), {
      env: { USER_VALUE: "kept" },
      model: "user-model",
      outputStyle: "concise",
      permissions: { allow: ["Bash(echo:*)"] }
    });
    assert.equal(
      readdirSync(path.dirname(settingsFile)).filter((name) => name.startsWith("settings.json.llmr-backup-")).length,
      backupNames.length + 1
    );
  } finally {
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(takeoverFile, { force: true });
    rmSync(home, { force: true, recursive: true });
    restoreEnv("LLMR_INTERNAL_HOME_DIR", previousRuntimeHome);
    restoreEnv("HOME", previousHome);
    restoreEnv("USERPROFILE", previousUserProfile);
  }
});

test("profile service does not rewrite Claude settings when only user-managed fields change", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-claude-user-fields-"));
  const takeoverFile = path.join(CONFIGDIR, "global-profile-takeover.json");
  try {
    rmSync(takeoverFile, { force: true });
    const settingsFile = path.join(root, ".claude", "settings.json");
    const profile = {
      agent: "claude-code",
      enabled: true,
      env: {
        LLMR_CLAUDE_CODE_AUTH_MODE: "wif"
      },
      id: "user-fields-claude-settings",
      model: "Provider/model",
      name: "User Fields Claude Settings",
      scope: "global",
      settingsFile,
      smallFastModel: "",
      surface: "auto"
    };
    const config = createDefaultAppConfig();
    config.APIKEY = "llmr-profile-user-fields-test";
    config.APIKEYS = [{
      createdAt: "2026-01-01T00:00:00.000Z",
      id: `profile:${profile.id}`,
      key: "llmr-profile-user-fields-test",
      name: "Profile: User Fields Claude Settings"
    }];
    config.Providers = [{
      api_base_url: "https://example.test/v1",
      api_key: "provider-key",
      models: ["model"],
      name: "Provider"
    }];
    config.profile.enabled = true;
    config.profile.profiles = [profile];

    const initialResult = await applyProfileFixture(config);
    assert.equal(initialResult.clients.some((client) => client.client === "claude-code" && client.ok), true);
    const settings = JSON.parse(readFileSync(settingsFile, "utf8"));
    settings.apiKeyHelper = "/usr/local/bin/custom-claude-helper";
    settings.disableAllHooks = true;
    settings.statusLine = {
      command: "ccstatusline",
      type: "command"
    };
    const userEditedContent = JSON.stringify(settings);
    writeFileSync(settingsFile, userEditedContent);

    const secondResult = await applyProfileFixture(config);
    assert.equal(secondResult.clients.some((client) => client.client === "claude-code" && client.ok), true);
    assert.equal(readFileSync(settingsFile, "utf8"), userEditedContent);
  } finally {
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(takeoverFile, { force: true });
    rmSync(root, { force: true, recursive: true });
  }
});

test("profile service restores between-session user edits after many takeover rewrites prune old backups", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-opencode-prune-restore-"));
  const takeoverFile = path.join(CONFIGDIR, "global-profile-takeover.json");
  try {
    rmSync(takeoverFile, { force: true });
    const configFile = path.join(root, "opencode.json");
    writeFileSync(configFile, `${JSON.stringify({ theme: "dark" }, null, 2)}\n`);
    const models = ["m1", "m2", "m3", "m4", "m5", "m6", "m7"];
    const profile = {
      agent: "opencode",
      configFile,
      enabled: true,
      id: "prune-restore-opencode",
      model: "Provider/m1",
      name: "Prune Restore OpenCode",
      scope: "global"
    };
    const config = createDefaultAppConfig();
    config.APIKEY = "llmr-prune-restore-test";
    config.APIKEYS = [{ createdAt: "2026-01-01T00:00:00.000Z", id: `profile:${profile.id}`, key: "llmr-prune-restore-test", name: "Profile: Prune Restore OpenCode" }];
    config.Providers = [{ api_base_url: "https://example.test/v1", api_key: "provider-key", models, name: "Provider" }];

    config.profile.enabled = true;
    config.profile.profiles = [profile];
    await applyProfileFixture(config);
    config.profile.enabled = true;
    config.profile.profiles = [{ ...profile, enabled: false }];
    await applyProfileFixture(config);
    const userEdit = { theme: "light" };
    writeFileSync(configFile, `${JSON.stringify(userEdit, null, 2)}\n`);

    for (const model of models) {
      config.profile.enabled = true;
      config.profile.profiles = [{ ...profile, model: `Provider/${model}` }];
      await applyProfileFixture(config);
    }
    const backups = readdirSync(root).filter((name) => name.startsWith("opencode.json.llmr-backup-"));
    // Only the first apply over the user's edit backs it up; each later one replaces a file LLMR wrote.
    assert.equal(backups.length, 1);

    config.profile.enabled = true;
    config.profile.profiles = [{ ...profile, enabled: false }];
    await applyProfileFixture(config);
    assert.deepEqual(JSON.parse(readFileSync(configFile, "utf8")), userEdit);
  } finally {
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(takeoverFile, { force: true });
    rmSync(root, { force: true, recursive: true });
  }
});

test("profile service restores between-session ZCode edits after many takeover rewrites prune old backups", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-zcode-prune-restore-"));
  const takeoverFile = path.join(CONFIGDIR, "global-profile-takeover.json");
  try {
    rmSync(takeoverFile, { force: true });
    const configFile = path.join(root, ".zcode", "cli", "config.json");
    mkdirSync(path.dirname(configFile), { recursive: true });
    writeFileSync(configFile, `${JSON.stringify({ model: { main: "builtin:zai/glm-5" } }, null, 2)}\n`);
    const models = ["m1", "m2", "m3", "m4", "m5", "m6", "m7"];
    const profile = {
      agent: "zcode",
      configFile,
      enabled: true,
      env: {},
      id: "prune-restore-zcode",
      model: "Provider/m1",
      name: "Prune Restore ZCode",
      providerId: "llm-router",
      scope: "global",
      surface: "cli"
    };
    const config = createDefaultAppConfig();
    config.APIKEY = "llmr-prune-restore-test";
    config.APIKEYS = [{ createdAt: "2026-01-01T00:00:00.000Z", id: `profile:${profile.id}`, key: "llmr-prune-restore-test", name: "Profile: Prune Restore ZCode" }];
    config.Providers = [{ api_base_url: "https://example.test/v1", api_key: "provider-key", models, name: "Provider" }];

    config.profile.enabled = true;
    config.profile.profiles = [profile];
    await applyProfileFixture(config);
    config.profile.enabled = true;
    config.profile.profiles = [{ ...profile, enabled: false }];
    await applyProfileFixture(config);
    const userEdit = { model: { main: "builtin:zai/glm-6" } };
    writeFileSync(configFile, `${JSON.stringify(userEdit, null, 2)}\n`);

    for (const model of models) {
      config.profile.enabled = true;
      config.profile.profiles = [{ ...profile, model: `Provider/${model}` }];
      await applyProfileFixture(config);
    }
    const backups = readdirSync(path.dirname(configFile)).filter((name) => name.startsWith("config.json.llmr-backup-"));
    // Only the first apply over the user's edit backs it up; each later one replaces a file LLMR wrote.
    assert.equal(backups.length, 1);

    config.profile.enabled = true;
    config.profile.profiles = [{ ...profile, enabled: false }];
    await applyProfileFixture(config);
    assert.deepEqual(JSON.parse(readFileSync(configFile, "utf8")), userEdit);
  } finally {
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(takeoverFile, { force: true });
    rmSync(root, { force: true, recursive: true });
  }
});

// The profile of the prune test above, on a ZCode home in a temporary folder, applied and restored with a fixed key.
function withZcodeProfile(run, originals = {}) {
  return withProviderJsonRoot(async (root) => {
    const zcodeHome = path.join(root, ".zcode");
    const files = {
      cache: path.join(zcodeHome, "v2", "bots-model-cache.v2.json"),
      cli: path.join(zcodeHome, "cli", "config.json"),
      v2: path.join(zcodeHome, "v2", "config.json")
    };
    for (const [name, content] of Object.entries(originals)) {
      mkdirSync(path.dirname(files[name]), { recursive: true });
      writeFileSync(files[name], content);
    }
    const profile = {
      agent: "zcode", configFile: files.cli, enabled: true, env: {}, id: "prune-restore-zcode", model: "Provider/m1",
      name: "Prune Restore ZCode", providerId: "llm-router", scope: "global", surface: "cli"
    };
    const config = createDefaultAppConfig();
    config.Providers = [{ api_base_url: "https://example.test/v1", api_key: "provider-key", models: ["m1", "m2"], name: "Provider" }];
    const apply = (changes = {}) => {
      const next = { ...profile, ...changes };
      config.profile.enabled = true;
      config.profile.profiles = [next];
      return applyProfileRuntimeConfig(config, next, providerJsonKey);
    };
    await run({ apply, files, restore: () => apply({ enabled: false }), zcodeHome });
  });
}

function addTheme(file) {
  writeFileSync(file, `${JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), theme: "dark" }, null, 2)}\n`);
}

const zcodeCliOriginal = `${JSON.stringify({ model: { main: "builtin:zai/glm-5" } }, null, 2)}\n`;

test("a ZCode restore keeps what was added to each of its three files", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withZcodeProfile(async ({ apply, files, restore, zcodeHome }) => {
    assert.equal(apply().ok, true);
    for (const file of Object.values(files)) {
      addTheme(file);
    }
    assert.equal(restore().ok, true);
    for (const file of Object.values(files)) {
      assert.equal(JSON.parse(readFileSync(file, "utf8")).theme, "dark", file);
    }
    assert.equal(JSON.parse(readFileSync(files.cli, "utf8")).model.main, "builtin:zai/glm-5");
    assert.deepEqual(filesHolding(zcodeHome, providerJsonKey), []);
  }, { cli: zcodeCliOriginal });
});

test("a ZCode home LLM Router filled alone is emptied again", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withZcodeProfile(async ({ apply, files, restore, zcodeHome }) => {
    assert.equal(apply().ok, true);
    assert.equal(restore().ok, true);
    for (const file of Object.values(files)) {
      assert.equal(existsSync(file), false, file);
    }
    assert.deepEqual(filesUnder(zcodeHome).filter((file) => file.includes(".llmr-")), []);
  });
});

test("ZCode files nobody edited come back byte for byte", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const originals = {
    cache: `${JSON.stringify({ providers: [{ id: "other" }], revision: 4, updatedAt: 1, version: 2 }, null, 2)}\n`,
    cli: zcodeCliOriginal,
    v2: `${JSON.stringify({ provider: { other: { name: "Other" } }, theme: "light" }, null, 2)}\n`
  };
  await withZcodeProfile(async ({ apply, files, restore }) => {
    assert.equal(apply().ok, true);
    assert.equal(restore().ok, true);
    for (const [name, file] of Object.entries(files)) {
      assert.equal(readFileSync(file, "utf8"), originals[name], name);
    }
  }, originals);
});

test("a switched-off ZCode profile that never applied leaves the user's own provider of LLMR's id and its cache entry", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const originals = {
    cache: `${JSON.stringify({ providers: [{ id: "llm-router", models: [{ id: "mine" }] }, { id: "other" }], revision: 4, updatedAt: 1, version: 2 }, null, 2)}\n`,
    cli: zcodeCliOriginal,
    v2: `${JSON.stringify({ provider: { "llm-router": { name: "Mine", options: { apiKey: "sk-user-own-0001", baseURL: "https://mine.example.test/v1" } } }, theme: "light" }, null, 2)}\n`
  };
  await withZcodeProfile(async ({ files, restore }) => {
    const status = restore();
    assert.equal(status.ok, true, status.message);
    for (const [name, file] of Object.entries(files)) {
      assert.equal(readFileSync(file, "utf8"), originals[name], name);
    }
  }, originals);
});

test("a ZCode config the user deleted during the takeover comes back from its original, with their settings and no key", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = `${JSON.stringify({ model: { main: "builtin:zai/glm-5" }, theme: "dark" }, null, 2)}\n`;
  await withZcodeProfile(async ({ apply, files, restore, zcodeHome }) => {
    assert.equal(apply().ok, true);
    assert.equal(apply({ model: "Provider/m2" }).ok, true);
    rmSync(files.cli);
    assert.equal(restore().ok, true);
    assert.equal(readFileSync(files.cli, "utf8"), original);
    assert.deepEqual(filesHolding(zcodeHome, providerJsonKey), []);
    assert.deepEqual(safetyCopies(files.cli).filter((copy) => readFileSync(copy, "utf8").includes(providerJsonKey)), []);
  }, { cli: original });
});

test("a ZCode config LLM Router created and the user deleted leaves a safety copy of the newest backup that holds their settings", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withZcodeProfile(async ({ apply, files, restore, zcodeHome }) => {
    assert.equal(apply().ok, true);
    const applied = readFileSync(files.cli, "utf8");
    writeFileSync(`${files.cli}.llmr-backup-2026-01-01T00-00-00-000Z`, `${JSON.stringify({ ...JSON.parse(applied), theme: "dark" }, null, 2)}\n`);
    writeFileSync(`${files.cli}.llmr-backup-2026-01-02T00-00-00-000Z`, applied);
    rmSync(files.cli);
    assert.equal(restore().ok, true);
    assert.equal(existsSync(files.cli), false);
    const copies = safetyCopies(files.cli);
    assert.equal(copies.length, 1);
    assert.match(readFileSync(copies[0], "utf8"), /"theme": "dark"/);
    assert.equal(readFileSync(copies[0], "utf8").includes(providerJsonKey), false);
    assert.deepEqual(filesHolding(zcodeHome, providerJsonKey), []);
  });
});

test("ZCode wrapper exports the workspace name under its LLMR_ name", { skip: process.platform === "win32" || !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-zcode-workspace-name-"));
  const takeoverFile = path.join(CONFIGDIR, "global-profile-takeover.json");
  try {
    rmSync(takeoverFile, { force: true });
    const configFile = path.join(root, ".zcode", "cli", "config.json");
    mkdirSync(path.dirname(configFile), { recursive: true });
    writeFileSync(configFile, `${JSON.stringify({ model: { main: "builtin:zai/glm-5" } }, null, 2)}\n`);
    const profile = {
      agent: "zcode",
      cliMiddleware: true,
      configFile,
      enabled: true,
      env: {},
      id: "workspace-name-zcode",
      model: "Provider/m1",
      name: "Workspace Name ZCode",
      providerId: "llm-router",
      scope: "global",
      surface: "cli"
    };
    const config = createDefaultAppConfig();
    config.APIKEY = "llmr-workspace-name-test";
    config.APIKEYS = [{ createdAt: "2026-01-01T00:00:00.000Z", id: `profile:${profile.id}`, key: "llmr-workspace-name-test", name: "Profile: Workspace Name ZCode" }];
    config.Providers = [{ api_base_url: "https://example.test/v1", api_key: "provider-key", models: ["m1"], name: "Provider" }];
    config.profile.enabled = true;
    config.profile.profiles = [profile];
    await applyProfileFixture(config);
    const content = readFileSync(path.join(CONFIGDIR, "bin", "llmr-codex-cli-stdio-workspace-name-zcode"), "utf8");
    assert.match(content, /^export LLMR_ZCODE_WORKSPACE_NAME='Workspace Name ZCode'$/m);
    assert.doesNotMatch(content, /CODEXL_/);
  } finally {
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(takeoverFile, { force: true });
    rmSync(root, { force: true, recursive: true });
  }
});

test("profile service applies and removes profile Claude settings", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-claude-profile-settings-"));
  const takeoverFile = path.join(CONFIGDIR, "global-profile-takeover.json");
  const profileId = "custom-claude-settings";
  try {
    rmSync(takeoverFile, { force: true });
    const settingsFile = path.join(root, ".claude", "settings.json");
    mkdirSync(path.dirname(settingsFile), { recursive: true });
    writeFileSync(settingsFile, `${JSON.stringify({
      env: {
        USER_VALUE: "kept"
      },
      permissions: {
        allow: ["Bash(echo:*)"],
        defaultMode: "ask"
      },
      theme: "dark"
    }, null, 2)}\n`);

    const profile = {
      agent: "claude-code",
      claudeSettings: {
        includeCoAuthoredBy: false,
        permissions: {
          defaultMode: "acceptEdits"
        }
      },
      enabled: true,
      env: {
        LLMR_CLAUDE_CODE_AUTH_MODE: "wif",
        CLAUDE_CODE_MAX_RETRIES: "3"
      },
      id: profileId,
      model: "Provider/model",
      name: "Custom Claude Settings",
      scope: "global",
      settingsFile,
      smallFastModel: "",
      surface: "auto"
    };
    const config = createDefaultAppConfig();
    config.APIKEY = "llmr-profile-claude-settings-test";
    config.APIKEYS = [{
      createdAt: "2026-01-01T00:00:00.000Z",
      id: `profile:${profile.id}`,
      key: "llmr-profile-claude-settings-test",
      name: "Profile: Custom Claude Settings"
    }];
    config.Providers = [{
      api_base_url: "https://example.test/v1",
      api_key: "provider-key",
      models: ["model"],
      name: "Provider"
    }];
    config.profile.enabled = true;
    config.profile.profiles = [profile];

    const firstResult = await applyProfileFixture(config);
    assert.equal(firstResult.clients.some((client) => client.client === "claude-code" && client.ok), true);
    const firstSettings = JSON.parse(readFileSync(settingsFile, "utf8"));
    assert.equal(firstSettings.includeCoAuthoredBy, false);
    assert.equal(firstSettings.permissions.defaultMode, "acceptEdits");
    assert.deepEqual(firstSettings.permissions.allow, ["Bash(echo:*)"]);
    assert.equal(firstSettings.theme, "dark");
    assert.equal(firstSettings.env.USER_VALUE, "kept");
    assert.equal(firstSettings.env.CLAUDE_CODE_MAX_RETRIES, "3");

    config.profile.enabled = true;
    config.profile.profiles = [{
      ...profile,
      claudeSettings: {},
      env: {
        LLMR_CLAUDE_CODE_AUTH_MODE: "wif"
      }
    }];
    const secondResult = await applyProfileFixture(config);
    assert.equal(secondResult.clients.some((client) => client.client === "claude-code" && client.ok), true);
    const secondSettings = JSON.parse(readFileSync(settingsFile, "utf8"));
    assert.equal(secondSettings.includeCoAuthoredBy, undefined);
    assert.equal(secondSettings.permissions.defaultMode, undefined);
    assert.deepEqual(secondSettings.permissions.allow, ["Bash(echo:*)"]);
    assert.equal(secondSettings.env.CLAUDE_CODE_MAX_RETRIES, undefined);
    assert.equal(secondSettings.env.USER_VALUE, "kept");

    config.profile.enabled = true;
    config.profile.profiles = [profile];
    await applyProfileFixture(config);
    assert.equal(JSON.parse(readFileSync(settingsFile, "utf8")).permissions.defaultMode, "acceptEdits");

    config.profile.enabled = true;
    config.profile.profiles = [{ ...profile, enabled: false }];
    const disabledResult = await applyProfileFixture(config);
    assert.equal(disabledResult.clients.some((client) => client.client === "claude-code" && client.ok), true);
    assert.deepEqual(JSON.parse(readFileSync(settingsFile, "utf8")), {
      env: { USER_VALUE: "kept" },
      permissions: { allow: ["Bash(echo:*)"] },
      theme: "dark"
    });
  } finally {
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(takeoverFile, { force: true });
    rmSync(root, { force: true, recursive: true });
  }
});

test("profile service can exclude ZCode from automatic synchronization", async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-zcode-auto-sync-"));
  try {
    const configFile = path.join(root, ".zcode", "cli", "config.json");
    const original = `${JSON.stringify({
      model: { main: "builtin:zai/glm-5" },
      provider: { "builtin:zai": { name: "Z.AI" } }
    }, null, 2)}\n`;
    mkdirSync(path.dirname(configFile), { recursive: true });
    writeFileSync(configFile, original);

    const config = createDefaultAppConfig();
    config.profile.enabled = true;
    config.profile.profiles = [
      {
        agent: "zcode",
        cliMiddleware: true,
        codexCliPath: "",
        codexHome: "",
        configFile,
        configFormat: "separate_profile_files",
        enabled: true,
        env: {},
        id: "zcode",
        model: "Provider/model",
        name: "ZCode",
        providerId: "llm-router",
        providerName: "LLM Router",
        scope: "global",
        showAllSessions: false,
        surface: "app"
      }
    ];

    const result = await applyProfileFixture(config, { excludeAgents: ["zcode"] });

    assert.equal(result.enabled, false);
    assert.deepEqual(result.clients, []);
    assert.equal(readFileSync(configFile, "utf8"), original);
    assert.equal(existsSync(path.join(root, ".zcode", "v2", "config.json")), false);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

test("profile service overwrites generated bin files without creating backups", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const profileId = "generated-bin-test";
  const commandExtension = process.platform === "win32" ? ".cmd" : "";
  const wifTokenExtension = process.platform === "win32" ? ".txt" : "";
  const binDir = path.join(CONFIGDIR, "bin");
  mkdirSync(binDir, { recursive: true });
  const legacyApiKeyHelperFile = path.join(binDir, `llmr-claude-code-api-key-${profileId}${commandExtension}`);
  const generatedFiles = [
    path.join(binDir, `llmr-claude-code-wif-token-${profileId}${wifTokenExtension}`),
    path.join(binDir, `llmr-claude-code-wrapper-${profileId}${commandExtension}`),
    path.join(binDir, "llmr-codex-cli-middleware.js"),
    path.join(binDir, "toolhub-mcp.js")
  ];
  const staleClaudeCodeGeneratedFiles = [
    path.join(binDir, `llmr-claude-code-wif-token-stale-claude-code${wifTokenExtension}`),
    path.join(binDir, `llmr-claude-code-wrapper-stale-claude-code${commandExtension}`)
  ];
  writeFileSync(legacyApiKeyHelperFile, "old generated content\n");
  writeFileSync(`${legacyApiKeyHelperFile}.llmr-backup-2026-01-01T00-00-00-000Z`, "old backup\n");
  writeFileSync(`${legacyApiKeyHelperFile}.llmr-original`, "old original\n");
  for (const file of generatedFiles) {
    writeFileSync(file, "old generated content\n");
    writeFileSync(`${file}.llmr-backup-2026-01-01T00-00-00-000Z`, "old backup\n");
    writeFileSync(`${file}.llmr-original`, "old original\n");
  }
  for (const file of staleClaudeCodeGeneratedFiles) {
    writeFileSync(file, "stale generated content\n");
  }

  const config = createDefaultAppConfig();
  config.Providers = [
    {
      api_base_url: "https://example.test/v1",
      api_key: "provider-key",
      modelMetadata: {
        model: {
          contextWindow: 258400
        },
        long: {
          contextWindow: 1_000_000
        }
      },
      models: ["model", "long"],
      name: "Provider"
    }
  ];
  config.preferredProvider = "Provider";
  config.toolHub = {
    ...config.toolHub,
    enabled: true,
    llm: {
      ...config.toolHub.llm,
      apiKey: "resolver-key",
      baseUrl: "https://example.test/v1",
      model: "model"
    },
    mcpServers: [
      {
        command: "node",
        name: "backend",
        transport: "stdio"
      }
    ]
  };
  config.contextArchive = {
    ...config.contextArchive,
    enabled: true
  };
  config.APIKEY = "llmr-profile-test";
  config.APIKEYS = [
    {
      createdAt: "2026-01-01T00:00:00.000Z",
      id: `profile:${profileId}`,
      key: "llmr-profile-test",
      name: "Profile: Generated Bin Test"
    }
  ];
  config.profile.enabled = true;
  config.profile.profiles = [
    {
      agent: "claude-code",
      enabled: true,
      env: {
        ANTHROPIC_API_KEY: "profile-api-key",
        ANTHROPIC_AUTH_TOKEN: "profile-auth-token",
        LLMR_CLAUDE_CODE_AUTH_MODE: "wif",
        CLAUDE_CODE_USE_GATEWAY: "1"
      },
      fableModel: "Provider/fable",
      haikuModel: "Provider/haiku",
      id: profileId,
      model: "Provider/long",
      name: "Generated Bin Test",
      opusModel: "Provider/opus",
      scope: "llmr",
      settingsFile: "~/.claude/settings.json",
      sonnetModel: "Provider/sonnet",
      smallFastModel: "",
      surface: "auto"
    }
  ];
  const claudeProfileDir = path.join(CONFIGDIR, "profiles", profileId, "claude");
  mkdirSync(claudeProfileDir, { recursive: true });
  writeFileSync(path.join(claudeProfileDir, ".claude.json"), `${JSON.stringify({ firstStartTime: "2026-01-01T00:00:00.000Z" }, null, 2)}\n`);

  const result = await applyProfileFixture(config);
  assert.equal(result.clients.length, 1);
  assert.equal(result.clients[0].ok, true);
  assert.equal(existsSync(legacyApiKeyHelperFile), false);
  for (const file of generatedFiles) {
    assert.notEqual(readFileSync(file, "utf8"), "old generated content\n");
  }
  for (const file of staleClaudeCodeGeneratedFiles) {
    assert.equal(existsSync(file), false);
  }
  const wifTokenFile = path.join(binDir, `llmr-claude-code-wif-token-${profileId}${wifTokenExtension}`);
  assert.equal(readFileSync(wifTokenFile, "utf8"), "llmr-profile-test\n");
  const wrapperContent = readFileSync(path.join(binDir, `llmr-claude-code-wrapper-${profileId}${commandExtension}`), "utf8");
  assert.equal(wrapperContent.includes("profile-api-key"), false);
  assert.equal(wrapperContent.includes("profile-auth-token"), false);
  assert.equal(wrapperContent.includes("LLMR_REMOTE_SYNC_API_KEY_HELPER"), false);
  assert.equal(wrapperContent.includes("LLMR_REMOTE_SYNC_API_KEY_FILE"), true);
  assert.equal(wrapperContent.includes("ANTHROPIC_FEDERATION_RULE_ID"), true);
  assert.equal(wrapperContent.includes("ANTHROPIC_IDENTITY_TOKEN_FILE"), true);
  assert.equal(wrapperContent.includes("CLAUDE_CODE_USE_GATEWAY=1"), false);
  if (process.platform === "win32") {
    assert.match(wrapperContent, /CLAUDE_CODE_USE_GATEWAY="?/);
  } else {
    assert.match(wrapperContent, /unset CLAUDE_CODE_USE_GATEWAY/);
  }
  const toolHubMcpConfigFile = path.join(CONFIGDIR, "profiles", profileId, "claude", "toolhub-mcp.json");
  const toolHubMcpConfig = JSON.parse(readFileSync(toolHubMcpConfigFile, "utf8"));
  const toolHubMcpServerEnv = toolHubMcpConfig.mcpServers["llmr-toolhub"].env;
  const contextArchiveMcpServer = toolHubMcpConfig.mcpServers["llmr-context-archive"];
  assert.equal(toolHubMcpServerEnv.TOOLHUB_OPENAI_API_KEY, "llmr-profile-test");
  assert.equal(toolHubMcpServerEnv.TOOLHUB_OPENAI_BASE_URL, `http://127.0.0.1:${config.gateway.port}/v1`);
  assert.equal(toolHubMcpServerEnv.TOOLHUB_OPENAI_MODEL, "Provider/model");
  assert.equal(contextArchiveMcpServer, undefined);
  const settingsFile = path.join(claudeProfileDir, "settings.json");
  const settings = JSON.parse(readFileSync(settingsFile, "utf8"));
  assert.equal(settings.apiKeyHelper, undefined);
  assert.equal(settings.env.ANTHROPIC_FEDERATION_RULE_ID, "llmr-local");
  assert.equal(settings.env.ANTHROPIC_ORGANIZATION_ID, "llmr-local");
  assert.equal(settings.env.ANTHROPIC_IDENTITY_TOKEN_FILE, wifTokenFile);
  assert.equal(settings.env.NO_PROXY, "127.0.0.1,localhost,::1");
  assert.equal(settings.env.no_proxy, "127.0.0.1,localhost,::1");
  assert.equal(settings.env.CLAUDE_CODE_DISABLE_UNKNOWN_MODEL_WINDOW_ENFORCEMENT, "1");
  assert.equal(settings.env.ANTHROPIC_MODEL, "Provider/long[1m]");
  assert.equal(settings.env.LLMR_CLAUDE_CODE_MODEL, "Provider/long[1m]");
  assert.equal(settings.env.CODEXL_CLAUDE_CODE_MODEL, undefined);
  assert.equal(settings.env.ANTHROPIC_DEFAULT_FABLE_MODEL, "Provider/fable");
  assert.equal(settings.env.ANTHROPIC_DEFAULT_OPUS_MODEL, "Provider/opus");
  assert.equal(settings.env.ANTHROPIC_DEFAULT_SONNET_MODEL, "Provider/sonnet");
  assert.equal(settings.env.ANTHROPIC_DEFAULT_HAIKU_MODEL, "Provider/haiku");
  assert.equal(settings.env.ANTHROPIC_SMALL_FAST_MODEL, undefined);
  assert.equal(settings.env.CLAUDE_CODE_USE_GATEWAY, undefined);
  assert.equal(settings.env.ANTHROPIC_AUTH_TOKEN, undefined);
  assert.equal(settings.env.ANTHROPIC_API_KEY, undefined);
  assert.match(wrapperContent, /NO_PROXY.*127\.0\.0\.1,localhost,::1/);
  assert.match(wrapperContent, /CLAUDE_CODE_DISABLE_UNKNOWN_MODEL_WINDOW_ENFORCEMENT.*1/);
  assert.equal(settings.modelOverrides, undefined);
  const claudeGlobalConfig = JSON.parse(readFileSync(path.join(claudeProfileDir, ".claude.json"), "utf8"));
  assert.equal(claudeGlobalConfig.firstStartTime, "2026-01-01T00:00:00.000Z");
  assert.equal(claudeGlobalConfig.autoCompactWindowsCache["Provider/model"], 258400);
  assert.equal(claudeGlobalConfig.autoCompactWindowsCache["provider/model"], 258400);
  assert.equal(claudeGlobalConfig.autoCompactWindowsCache["Provider/long"], 1_000_000);
  assert.equal(claudeGlobalConfig.autoCompactWindowsCache["Provider/long[1m]"], 1_000_000);
  assert.equal(claudeGlobalConfig.modelOverrides, undefined);
  const backupEntries = readdirSync(binDir).filter((entry) =>
    (
      entry.startsWith(`llmr-claude-code-api-key-${profileId}`) ||
      entry.startsWith(`llmr-claude-code-wif-token-${profileId}`) ||
      entry.startsWith(`llmr-claude-code-wrapper-${profileId}`) ||
      entry.startsWith("llmr-codex-cli-middleware.js") ||
      entry.startsWith("toolhub-mcp.js")
    ) && entry.includes(".llmr-")
  );
  assert.deepEqual(backupEntries, []);
});

test("profile service refreshes LLMR-managed global Claude gateway env for generated profiles", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const home = mkdtempSync(path.join(os.tmpdir(), "llmr-generated-claude-global-env-"));
  const previousHome = process.env.HOME;
  const previousRuntimeHome = process.env.LLMR_INTERNAL_HOME_DIR;
  const takeoverFile = path.join(CONFIGDIR, "global-profile-takeover.json");
  try {
    process.env.HOME = home;
    process.env.LLMR_INTERNAL_HOME_DIR = home;
    rmSync(takeoverFile, { force: true });
    const settingsFile = path.join(home, ".claude", "settings.json");
    mkdirSync(path.dirname(settingsFile), { recursive: true });
    writeFileSync(settingsFile, `${JSON.stringify({
      alwaysThinkingEnabled: true,
      env: {
        ANTHROPIC_API_BASE_URL: "http://127.0.0.1:3456",
        ANTHROPIC_BASE_URL: "http://127.0.0.1:3456",
        ANTHROPIC_FEDERATION_RULE_ID: "llmr-local",
        ANTHROPIC_ORGANIZATION_ID: "llmr-local",
        CLAUDE_AGENT_API_BASE_URL: "http://127.0.0.1:3456",
        USER_VALUE: "kept"
      }
    }, null, 2)}\n`);

    const config = createDefaultAppConfig();
    config.APIKEY = "llmr-generated-global-env-test";
    config.APIKEYS = [{
      createdAt: "2026-01-01T00:00:00.000Z",
      id: "profile:generated-global-env-test",
      key: "llmr-generated-global-env-test",
      name: "Profile: Generated Global Env Test"
    }];
    config.Providers = [{
      api_base_url: "https://example.test/v1",
      api_key: "provider-key",
      models: ["model"],
      name: "Provider"
    }];
    config.profile.enabled = true;
    config.profile.profiles = [{
      agent: "claude-code",
      enabled: true,
      env: {
        LLMR_CLAUDE_CODE_AUTH_MODE: "wif"
      },
      id: "generated-global-env-test",
      model: "Provider/model",
      name: "Generated Global Env Test",
      scope: "llmr",
      settingsFile: "~/.claude/settings.json",
      smallFastModel: "",
      surface: "auto"
    }];

    const result = await applyProfileFixture(config);
    assert.equal(result.clients.some((client) => client.client === "claude-code" && client.ok), true);
    const settings = JSON.parse(readFileSync(settingsFile, "utf8"));
    assert.equal(settings.alwaysThinkingEnabled, true);
    assert.equal(settings.env.USER_VALUE, "kept");
    assert.equal(settings.env.ANTHROPIC_BASE_URL, "http://127.0.0.1:3456");
    assert.equal(settings.env.ANTHROPIC_API_BASE_URL, "http://127.0.0.1:3456");
    assert.equal(settings.env.CLAUDE_AGENT_API_BASE_URL, "http://127.0.0.1:3456");
    assert.equal(settings.env.NO_PROXY, "127.0.0.1,localhost,::1");
    assert.equal(settings.env.no_proxy, "127.0.0.1,localhost,::1");
    assert.equal(settings.env.CLAUDE_CODE_DISABLE_UNKNOWN_MODEL_WINDOW_ENFORCEMENT, "1");
  } finally {
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(takeoverFile, { force: true });
    rmSync(home, { force: true, recursive: true });
    restoreEnv("LLMR_INTERNAL_HOME_DIR", previousRuntimeHome);
    restoreEnv("HOME", previousHome);
  }
});

test("#1779 profile service defaults to apiKeyHelper even on Claude Code 2.1.235", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-claude-auth-mode-"));
  const profileId = "old-claude-code";
  const commandExtension = process.platform === "win32" ? ".cmd" : "";
  const wifTokenExtension = process.platform === "win32" ? ".txt" : "";
  try {
    const binDir = path.join(CONFIGDIR, "bin");
    const fakeClaude = path.join(root, process.platform === "win32" ? "claude.cmd" : "claude");
    mkdirSync(binDir, { recursive: true });
    writeFileSync(fakeClaude, process.platform === "win32"
      ? "@echo off\r\necho 2.1.235\r\n"
      : "#!/bin/sh\nprintf '%s\\n' '2.1.235'\n");
    chmodSync(fakeClaude, 0o700);

    const config = createDefaultAppConfig();
    config.APIKEY = "llmr-old-auto-token";
    config.APIKEYS = [{
      createdAt: "2026-01-01T00:00:00.000Z",
      id: `profile:${profileId}`,
      key: "llmr-old-auto-token",
      name: "Profile: Old Claude Code"
    }];
    config.Providers = [{
      api_base_url: "https://example.test/v1",
      api_key: "provider-key",
      models: ["model"],
      name: "Provider"
    }];
    config.profile.enabled = true;
    config.profile.profiles = [{
      agent: "claude-code",
      enabled: true,
      env: {
        LLMR_CLAUDE_CODE_BIN: fakeClaude
      },
      id: profileId,
      model: "Provider/model",
      name: "Old Claude Code",
      scope: "llmr",
      settingsFile: "~/.claude/settings.json",
      smallFastModel: "",
      surface: "auto"
    }];

    const result = await applyProfileFixture(config);
    assert.equal(result.clients.length, 1);
    assert.equal(result.clients[0].ok, true);

    const helperFile = path.join(binDir, `llmr-claude-code-api-key-${profileId}${commandExtension}`);
    const tokenFile = path.join(binDir, `llmr-claude-code-wif-token-${profileId}${wifTokenExtension}`);
    const settingsFile = path.join(CONFIGDIR, "profiles", profileId, "claude", "settings.json");
    const settings = JSON.parse(readFileSync(settingsFile, "utf8"));
    assert.equal(settings.apiKeyHelper, process.platform === "win32" ? `"${helperFile}"` : helperFile);
    assert.equal(settings.env.ANTHROPIC_IDENTITY_TOKEN_FILE, undefined);
    assert.equal(settings.env.ANTHROPIC_FEDERATION_RULE_ID, undefined);
    assert.equal(settings.env.LLMR_CLAUDE_CODE_AUTH_MODE, undefined);
    assert.equal(readFileSync(tokenFile, "utf8"), "llmr-old-auto-token\n");
    assert.match(readFileSync(helperFile, "utf8"), /llmr-old-auto-token/);
    if (process.platform !== "win32") {
      const helper = spawnSync(helperFile, [], { encoding: "utf8" });
      assert.equal(helper.status, 0);
      assert.equal(helper.stdout.trim(), "llmr-old-auto-token");
    }

    const wrapperContent = readFileSync(path.join(binDir, `llmr-claude-code-wrapper-${profileId}${commandExtension}`), "utf8");
    assert.equal(wrapperContent.includes("ANTHROPIC_IDENTITY_TOKEN_FILE"), false);
    assert.equal(wrapperContent.includes("LLMR_REMOTE_SYNC_API_KEY_FILE"), true);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

test("#1798 profile service removes boolean autoMode when apiKeyHelper manages authentication", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const profileId = "claude-auto-mode-api-key-helper";
  const config = createDefaultAppConfig();
  config.APIKEY = "llmr-auto-mode-api-key-helper-test";
  config.APIKEYS = [{
    createdAt: "2026-01-01T00:00:00.000Z",
    id: `profile:${profileId}`,
    key: "llmr-auto-mode-api-key-helper-test",
    name: "Profile: Claude Auto Mode API Key Helper Test"
  }];
  config.Providers = [{
    api_base_url: "https://example.test/v1",
    api_key: "provider-key",
    models: ["model"],
    name: "Provider"
  }];
  config.profile.enabled = true;
  config.profile.profiles = [{
    agent: "claude-code",
    claudeSettings: {
      autoCompactEnabled: true,
      autoMemoryEnabled: true,
      autoMode: true
    },
    enabled: true,
    env: {},
    id: profileId,
    model: "Provider/model",
    name: "Claude Auto Mode API Key Helper",
    scope: "llmr",
    settingsFile: "~/.claude/settings.json",
    smallFastModel: "",
    surface: "auto"
  }];

  await applyProfileFixture(config);
  const settingsFile = path.join(CONFIGDIR, "profiles", profileId, "claude", "settings.json");
  const firstSettings = JSON.parse(readFileSync(settingsFile, "utf8"));
  assert.equal(firstSettings.autoMode, undefined, "persisted boolean autoMode must not override helper auth");
  assert.equal(firstSettings.autoMemoryEnabled, true);
  assert.equal(firstSettings.autoCompactEnabled, true);
  assert.match(firstSettings.apiKeyHelper, /llmr-claude-code-api-key-/);

  writeFileSync(settingsFile, `${JSON.stringify({ ...firstSettings, autoMode: true }, null, 2)}\n`);
  await applyProfileFixture(config);
  const secondSettings = JSON.parse(readFileSync(settingsFile, "utf8"));
  assert.equal(secondSettings.autoMode, undefined, "a session-written boolean autoMode must be removed on the next apply");
  assert.match(secondSettings.apiKeyHelper, /llmr-claude-code-api-key-/);

  config.profile.profiles[0].claudeSettings.autoMode = { classifyAllShell: true };
  await applyProfileFixture(config);
  const structuredSettings = JSON.parse(readFileSync(settingsFile, "utf8"));
  assert.deepEqual(structuredSettings.autoMode, { classifyAllShell: true });
});

test("Codex profile launcher bypasses middleware for Browser and Computer Use helpers", { skip: process.platform === "win32" || !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-browser-helper-bypass-"));
  const profileId = "browser-helper-bypass-test";
  try {
    const fakeCodex = path.join(root, "real-codex");
    writeFileSync(fakeCodex, [
      "#!/bin/sh",
      "printf '%s|%s|%s|cli_path=%s\\n' \"$1\" \"$2\" \"$3\" \"${CODEX_CLI_PATH:-}\"",
      ""
    ].join("\n"));
    chmodSync(fakeCodex, 0o700);

    const config = createDefaultAppConfig();
    config.APIKEY = "llmr-browser-helper-test";
    config.APIKEYS = [{
      createdAt: "2026-01-01T00:00:00.000Z",
      id: `profile:${profileId}`,
      key: config.APIKEY,
      name: "Profile: Browser Helper Bypass"
    }];
    config.Providers = [{
      api_base_url: "https://example.test/v1",
      api_key: "provider-key",
      models: ["model"],
      name: "Provider"
    }];
    config.profile.enabled = true;
    config.profile.profiles = [{
      agent: "codex",
      cliMiddleware: true,
      codexCliPath: fakeCodex,
      codexHome: "",
      configFile: "",
      configFormat: "separate_profile_files",
      enabled: true,
      env: {},
      id: profileId,
      model: "Provider/model",
      name: "Browser Helper Bypass",
      providerId: "llm-router",
      providerName: "LLM Router",
      scope: "llmr",
      showAllSessions: false,
      surface: "app"
    }];

    const applied = await applyProfileFixture(config);
    assert.equal(applied.clients[0].ok, true);
    const launcher = path.join(CONFIGDIR, "bin", `llmr-codex-cli-stdio-${profileId}`);
    const content = readFileSync(launcher, "utf8");
    assert.match(content, /^export LLMR_CODEX_WORKSPACE_NAME='Browser Helper Bypass'$/m);
    assert.ok(content.includes("LLMR_BUNDLED_CODEX_CLI_PATH"));
    assert.ok(content.includes("app-server' ] && [ \"${2:-}\" = '--listen'"));

    const result = spawnSync(launcher, ["app-server", "--listen", "stdio://"], {
      encoding: "utf8",
      env: {
        ...process.env,
        LLMR_BUNDLED_CODEX_CLI_PATH: "",
        LLMR_REAL_CODEX_CLI_PATH: "",
        CODEX_CLI_PATH: launcher
      }
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "app-server|--listen|stdio://|cli_path=\n");

    const sandboxResult = spawnSync(launcher, ["sandbox"], {
      encoding: "utf8",
      env: {
        ...process.env,
        LLMR_BUNDLED_CODEX_CLI_PATH: "",
        LLMR_REAL_CODEX_CLI_PATH: "",
        CODEX_CLI_PATH: launcher
      }
    });
    assert.equal(sandboxResult.status, 0, sandboxResult.stderr);
    assert.equal(sandboxResult.stdout, "sandbox|||cli_path=\n");
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

test("profile service injects ToolHub MCP into Codex config", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const profileId = "codex-toolhub-test";
  const config = createDefaultAppConfig();
  config.Providers = [
    {
      api_base_url: "https://example.test/v1",
      api_key: "provider-key",
      models: ["model"],
      name: "Provider"
    }
  ];
  config.preferredProvider = "Provider";
  config.toolHub = {
    ...config.toolHub,
    enabled: true,
    llm: {
      ...config.toolHub.llm,
      apiKey: "resolver-key",
      baseUrl: "https://example.test/v1",
      model: "model"
    },
    mcpServers: [
      {
        command: "node",
        name: "backend",
        transport: "stdio"
      }
    ]
  };
  config.APIKEY = "llmr-codex-profile-test";
  config.APIKEYS = [
    {
      createdAt: "2026-01-01T00:00:00.000Z",
      id: `profile:${profileId}`,
      key: "llmr-codex-profile-test",
      name: "Profile: Codex ToolHub Test"
    }
  ];
  config.profile.enabled = true;
  config.profile.profiles = [
    {
      agent: "codex",
      cliMiddleware: false,
      codexCliPath: "",
      codexHome: "",
      configFile: "",
      configFormat: "legacy",
      enabled: true,
      env: {},
      id: profileId,
      model: "Provider/model",
      name: "Codex ToolHub Test",
      providerId: "llm-router",
      providerName: "LLM Router",
      scope: "llmr",
      showAllSessions: false,
      surface: "auto"
    }
  ];

  const result = await applyProfileFixture(config);
  assert.equal(result.clients.length, 1);
  assert.equal(result.clients[0].ok, true);

  const configFile = path.join(CONFIGDIR, "profiles", profileId, "codex", "config.toml");
  const content = readFileSync(configFile, "utf8");
  assert.match(content, /# BEGIN LLMR managed ToolHub MCP/);
  assert.match(content, /# LLMR configured model = "Provider\/model"/);
  assert.match(content, /\[mcp_servers\.llmr-toolhub\]/);
  assert.equal(content.includes(`command = ${JSON.stringify(process.execPath)}`), true);
  assert.equal(content.includes(`args = [${JSON.stringify(path.join(CONFIGDIR, "bin", "toolhub-mcp.js"))}]`), true);
  assert.match(content, /\[mcp_servers\.llmr-toolhub\.env\]/);
  assert.match(content, /TOOLHUB_OPENAI_API_KEY = "llmr-codex-profile-test"/);
  assert.match(content, new RegExp(`TOOLHUB_OPENAI_BASE_URL = "http://127\\.0\\.0\\.1:${config.gateway.port}/v1"`));
  assert.match(content, /TOOLHUB_OPENAI_MODEL = "Provider\/model"/);

  const separateProfileFile = path.join(path.dirname(configFile), "llm-router.config.toml");
  const initialSeparateProfile = readFileSync(separateProfileFile, "utf8");
  assert.equal(initialSeparateProfile.includes("model_reasoning_effort"), false);

  const codexEditedConfig = content
    .replace(
      'model = "Provider/model"',
      'model = "User/selected-in-codex"\nmodel_reasoning_effort = "max"'
    )
    .replace(
      "# END LLMR managed ToolHub MCP",
      [
        "[desktop]",
        'followUpQueueMode = "steer"',
        "",
        '[plugins."browser@openai-bundled"]',
        "enabled = false",
        "",
        "[features]",
        "js_repl = true",
        "# END LLMR managed ToolHub MCP"
      ].join("\n")
    );
  writeFileSync(configFile, codexEditedConfig);
  writeFileSync(
    separateProfileFile,
    initialSeparateProfile
      .replace('model = "Provider/model"', 'model = "User/selected-in-cli"')
      .replace(/\s*$/, [
        "",
        'model_reasoning_effort = "ultra"',
        "",
        '[mcp_servers.llmr-toolhub.tools."tool_hub.resolve"]',
        'approval_mode = "approve"',
        ""
      ].join("\n"))
  );

  await applyProfileFixture(config);

  const preservedConfig = readFileSync(configFile, "utf8");
  assert.match(preservedConfig, /model = "User\/selected-in-codex"/);
  assert.match(preservedConfig, /model_reasoning_effort = "max"/);
  assert.match(preservedConfig, /\[desktop\]\nfollowUpQueueMode = "steer"/);
  assert.match(preservedConfig, /\[plugins\."browser@openai-bundled"\]\nenabled = false/);
  assert.match(preservedConfig, /\[features\]\njs_repl = true/);
  assert.equal((preservedConfig.match(/\[mcp_servers\.llmr-toolhub\]/g) ?? []).length, 1);
  assert.equal((preservedConfig.match(/# BEGIN LLMR managed ToolHub MCP/g) ?? []).length, 1);

  const preservedSeparateProfile = readFileSync(separateProfileFile, "utf8");
  assert.match(preservedSeparateProfile, /model = "User\/selected-in-cli"/);
  assert.match(preservedSeparateProfile, /model_reasoning_effort = "ultra"/);
  assert.equal(preservedSeparateProfile.includes("[mcp_servers.llmr-toolhub"), false);

  config.Providers[0].models.push("model-2");
  config.profile.profiles[0].model = "Provider/model-2";
  await applyProfileFixture(config);

  const explicitlyUpdatedConfig = readFileSync(configFile, "utf8");
  assert.match(explicitlyUpdatedConfig, /model = "Provider\/model-2"/);
  assert.match(explicitlyUpdatedConfig, /model_reasoning_effort = "max"/);
  assert.match(explicitlyUpdatedConfig, /\[desktop\]\nfollowUpQueueMode = "steer"/);
  const explicitlyUpdatedSeparateProfile = readFileSync(separateProfileFile, "utf8");
  assert.match(explicitlyUpdatedSeparateProfile, /model = "Provider\/model-2"/);
  assert.match(explicitlyUpdatedSeparateProfile, /model_reasoning_effort = "ultra"/);
});

test("profile service injects Context Archive MCP for managed Claude Code profile", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const profileId = "managed-compact-claude";
  const config = createDefaultAppConfig();
  config.Providers = [
    {
      api_base_url: "https://example.test/v1",
      api_key: "provider-key",
      models: ["model"],
      name: "Provider"
    }
  ];
  config.preferredProvider = "Provider";
  config.contextArchive = {
    ...config.contextArchive,
    enabled: false
  };
  config.APIKEY = "llmr-managed-claude-profile-test";
  config.APIKEYS = [
    {
      createdAt: "2026-01-01T00:00:00.000Z",
      id: `profile:${profileId}`,
      key: "llmr-managed-claude-profile-test",
      name: "Profile: Managed Compact Claude"
    }
  ];
  config.profile.enabled = true;
  config.profile.profiles = [
    {
      agent: "claude-code",
      enabled: true,
      env: {},
      id: profileId,
      managedCompact: true,
      model: "Provider/model",
      name: "Managed Compact Claude",
      scope: "llmr",
      settingsFile: "~/.claude/settings.json",
      smallFastModel: "",
      surface: "auto"
    }
  ];

  const result = await applyProfileFixture(config);
  assert.equal(result.clients.length, 1);
  assert.equal(result.clients[0].ok, true);
  const mcpConfigFile = path.join(CONFIGDIR, "profiles", profileId, "claude", "toolhub-mcp.json");
  const mcpConfig = JSON.parse(readFileSync(mcpConfigFile, "utf8"));
  assert.deepEqual(Object.keys(mcpConfig.mcpServers), ["llmr-context-archive"]);
  assert.equal(mcpConfig.mcpServers["llmr-context-archive"].type, "http");
  assert.equal(mcpConfig.mcpServers["llmr-context-archive"].url, `http://127.0.0.1:${config.gateway.port}/__llmr/context-archive/mcp`);
  assert.equal(mcpConfig.mcpServers["llmr-context-archive"].headers.Authorization, "Bearer llmr-managed-claude-profile-test");
});

test("profile service injects Context Archive MCP for managed Codex profile", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const profileId = "managed-compact-codex";
  const config = createDefaultAppConfig();
  config.Providers = [
    {
      api_base_url: "https://example.test/v1",
      api_key: "provider-key",
      models: ["model"],
      name: "Provider"
    }
  ];
  config.preferredProvider = "Provider";
  config.contextArchive = {
    ...config.contextArchive,
    enabled: false
  };
  config.APIKEY = "llmr-managed-codex-profile-test";
  config.APIKEYS = [
    {
      createdAt: "2026-01-01T00:00:00.000Z",
      id: `profile:${profileId}`,
      key: "llmr-managed-codex-profile-test",
      name: "Profile: Managed Compact Codex"
    }
  ];
  config.profile.enabled = true;
  config.profile.profiles = [
    {
      agent: "codex",
      cliMiddleware: false,
      codexCliPath: "",
      codexHome: "",
      configFile: "",
      configFormat: "legacy",
      enabled: true,
      env: {},
      id: profileId,
      managedCompact: true,
      model: "Provider/model",
      name: "Managed Compact Codex",
      providerId: "llm-router",
      providerName: "LLM Router",
      scope: "llmr",
      showAllSessions: false,
      surface: "auto"
    }
  ];

  const result = await applyProfileFixture(config);
  assert.equal(result.clients.length, 1);
  assert.equal(result.clients[0].ok, true);

  const configFile = path.join(CONFIGDIR, "profiles", profileId, "codex", "config.toml");
  const content = readFileSync(configFile, "utf8");
  assert.doesNotMatch(content, /# BEGIN LLMR managed ToolHub MCP/);
  assert.match(content, /# BEGIN LLMR managed Context Archive MCP/);
  assert.match(content, /\[mcp_servers\.llmr-context-archive\]/);
  assert.match(content, new RegExp(`url = "http://127\\.0\\.0\\.1:${config.gateway.port}/__llmr/context-archive/mcp"`));
  assert.match(content, /http_headers = \{ Authorization = "Bearer llmr-managed-codex-profile-test" \}/);
  assert.match(content, /startup_timeout_sec = 10/);
  assert.match(content, /tool_timeout_sec = 60/);
});

test("profile service injects Context Archive MCP for managed Claude Code without ToolHub", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const profileId = "context-archive-mcp-only";
  const config = createDefaultAppConfig();
  config.Providers = [
    {
      api_base_url: "https://example.test/v1",
      api_key: "provider-key",
      models: ["model"],
      name: "Provider"
    }
  ];
  config.preferredProvider = "Provider";
  config.contextArchive = {
    ...config.contextArchive,
    enabled: true
  };
  config.APIKEY = "llmr-context-archive-profile-test";
  config.APIKEYS = [
    {
      createdAt: "2026-01-01T00:00:00.000Z",
      id: `profile:${profileId}`,
      key: "llmr-context-archive-profile-test",
      name: "Profile: Context Archive MCP Test"
    }
  ];
  config.profile.enabled = true;
  config.profile.profiles = [
    {
      agent: "claude-code",
      enabled: true,
      env: {},
      id: profileId,
      managedCompact: true,
      model: "Provider/model",
      name: "Context Archive MCP Test",
      scope: "llmr",
      settingsFile: "~/.claude/settings.json",
      smallFastModel: "",
      surface: "auto"
    }
  ];

  const result = await applyProfileFixture(config);
  assert.equal(result.clients.length, 1);
  assert.equal(result.clients[0].ok, true);
  const mcpConfigFile = path.join(CONFIGDIR, "profiles", profileId, "claude", "toolhub-mcp.json");
  const mcpConfig = JSON.parse(readFileSync(mcpConfigFile, "utf8"));
  assert.deepEqual(Object.keys(mcpConfig.mcpServers), ["llmr-context-archive"]);
  assert.equal(mcpConfig.mcpServers["llmr-context-archive"].type, "http");
  assert.equal(mcpConfig.mcpServers["llmr-context-archive"].headers.Authorization, "Bearer llmr-context-archive-profile-test");
});

test("profile service writes a Grok CLI wrapper that points model discovery and inference to LLMR", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const profileId = "grok-gateway-test";
  const sourceGrokHome = path.join(process.env.LLMR_INTERNAL_HOME_DIR, ".grok");
  mkdirSync(path.join(sourceGrokHome, "sessions"), { recursive: true });
  mkdirSync(path.join(sourceGrokHome, "skills"), { recursive: true });
  writeFileSync(path.join(sourceGrokHome, "auth.json"), "oauth credentials must not be shared");
  writeFileSync(path.join(sourceGrokHome, "config.toml"), "[ui]\ncompact_mode = false\n");
  const profileGrokHome = path.join(CONFIGDIR, "profiles", profileId, "grok");
  const profileGrokConfig = path.join(profileGrokHome, "config.toml");
  if (process.platform !== "win32") {
    mkdirSync(profileGrokHome, { recursive: true });
    symlinkSync(path.join(sourceGrokHome, "config.toml"), profileGrokConfig);
  }
  const config = createDefaultAppConfig();
  config.Providers = [
    {
      api_base_url: "https://example.test/v1",
      api_key: "provider-key",
      models: ["model"],
      name: "Provider"
    }
  ];
  config.preferredProvider = "Provider";
  config.APIKEY = "llmr-grok-profile-test";
  config.APIKEYS = [
    {
      createdAt: "2026-01-01T00:00:00.000Z",
      id: `profile:${profileId}`,
      key: "llmr-grok-profile-test",
      name: "Profile: Grok Gateway Test"
    }
  ];
  config.profile.enabled = true;
  config.profile.profiles = [
    {
      agent: "grok",
      enabled: true,
      env: {
        LLMR_GROK_BIN: "/custom/bin/grok",
        GROK_HOME: sourceGrokHome,
        GROK_MODELS_BASE_URL: "https://ignored.example/v1",
        USER_VALUE: "kept"
      },
      id: profileId,
      model: "Provider/model",
      name: "Grok Gateway Test",
      scope: "llmr",
      surface: "cli"
    }
  ];

  const result = await applyProfileFixture(config);
  assert.equal(result.clients.length, 1);
  assert.equal(result.clients[0].client, "grok");
  assert.equal(result.clients[0].ok, true);

  const commandExtension = process.platform === "win32" ? ".cmd" : "";
  const wrapperFile = path.join(CONFIGDIR, "bin", `llmr-grok-cli-wrapper-${profileId}${commandExtension}`);
  const content = readFileSync(wrapperFile, "utf8");
  assert.match(content, new RegExp(`GROK_MODELS_BASE_URL.*http://127\\.0\\.0\\.1:${config.gateway.port}/v1`));
  assert.match(content, new RegExp(`GROK_MODELS_LIST_URL.*http://127\\.0\\.0\\.1:${config.gateway.port}/v1/models`));
  assert.match(content, /XAI_API_KEY.*llmr-grok-profile-test/);
  assert.match(content, /GROK_DEFAULT_MODEL.*Provider\/model/);
  assert.match(content, new RegExp(`GROK_HOME.*profiles.*${profileId}.*grok`));
  assert.match(content, /USER_VALUE.*kept/);
  assert.match(content, /NO_PROXY.*127\.0\.0\.1,localhost,::1/);
  assert.match(content, /\/custom\/bin\/grok/);
  assert.equal(content.includes("https://ignored.example/v1"), false);

  assert.equal(readFileSync(profileGrokConfig, "utf8"), "[ui]\ncompact_mode = false\n");
  assert.equal(lstatSync(profileGrokConfig).isSymbolicLink(), false);
  writeFileSync(profileGrokConfig, "[ui]\ncompact_mode = true\n");
  assert.equal(readFileSync(path.join(sourceGrokHome, "config.toml"), "utf8"), "[ui]\ncompact_mode = false\n");
  assert.equal(existsSync(path.join(profileGrokHome, "sessions")), true);
  assert.equal(existsSync(path.join(profileGrokHome, "skills")), true);
  assert.equal(existsSync(path.join(profileGrokHome, "auth.json")), false);
});

test("profile service writes a multi-model Kimi CLI home that points inference to LLMR", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const profileId = "kimi-gateway-test";
  const sourceKimiHome = path.join(process.env.LLMR_INTERNAL_HOME_DIR, ".kimi-code");
  const sourceKimiConfig = path.join(sourceKimiHome, "config.toml");
  mkdirSync(path.join(sourceKimiHome, "sessions"), { recursive: true });
  mkdirSync(path.join(sourceKimiHome, "skills"), { recursive: true });
  writeFileSync(sourceKimiConfig, [
    'default_model = "original/model"',
    "telemetry = false",
    "",
    '[providers."original"]',
    'type = "openai"',
    'api_key = "original-key"',
    "",
    '[models."original/model"]',
    'provider = "original"',
    'model = "model"',
    "max_context_size = 8192",
    "",
    "[thinking]",
    "enabled = false",
    ""
  ].join("\n"));
  const config = createDefaultAppConfig();
  config.Providers = [
    {
      api_base_url: "https://example.test/v1",
      api_key: "provider-key",
      modelDisplayNames: { fast: "Fast Model" },
      modelMetadata: {
        fast: {
          capabilities: { imageInput: true },
          defaultReasoningLevel: "high",
          supportedReasoningLevels: [
            { description: "Fast", effort: "low" },
            { description: "Thorough", effort: "high" }
          ]
        },
        model: { maxContextWindow: 200000 }
      },
      models: ["model", "fast", "gpt-5.6-sol", "gpt-5.5-pro", "legacy-extra"],
      name: "Provider"
    },
    {
      api_base_url: "https://generativelanguage.googleapis.com",
      api_key: "gemini-key",
      models: ["gemini-2.5-pro"],
      name: "Custom Gemini"
    },
    {
      api_base_url: "https://api.deepseek.com",
      api_key: "deepseek-key",
      modelMetadata: { "deepseek-v4-flash": { capabilities: { imageInput: false } } },
      models: ["deepseek-v4-flash"],
      name: "DeepSeek"
    },
    {
      api_base_url: "https://open.bigmodel.cn/api/coding/paas/v4",
      api_key: "zhipu-key",
      modelMetadata: { "glm-5.2": {
        capabilities: { imageInput: true },
        contextWindow: 1049000,
        supportsReasoningSummaries: true
      } },
      models: ["glm-5.2"],
      name: "Zhipu Coding"
    }
  ];
  config.preferredProvider = "Provider";
  config.virtualModelProfiles = [{
    baseModel: { fixedModel: "Provider/gpt-5.6-sol", mode: "fixed" },
    enabled: true,
    match: { exactAliases: ["catalog-context"], prefixes: [], suffixes: [] },
    materialization: { enabled: true, includeInGatewayModels: true }
  }];
  config.APIKEY = "llmr-kimi-profile-test";
  config.APIKEYS = [
    {
      createdAt: "2026-01-01T00:00:00.000Z",
      id: `profile:${profileId}`,
      key: "llmr-kimi-profile-test",
      name: "Profile: Kimi Gateway Test"
    }
  ];
  config.profile.enabled = true;
  config.profile.profiles = [
    {
      agent: "kimi",
      availableModels: ["Provider/model", "Provider/fast"],
      enabled: true,
      env: {
        LLMR_KIMI_BIN: "/custom/bin/kimi",
        KIMI_MODEL_BASE_URL: "https://ignored.example/v1",
        USER_VALUE: "kept"
      },
      id: profileId,
      model: "Provider/model",
      name: "Kimi Gateway Test",
      scope: "llmr",
      surface: "cli"
    }
  ];

  const result = await applyProfileFixture(config);
  assert.equal(result.clients.length, 1);
  assert.equal(result.clients[0].client, "kimi");
  assert.equal(result.clients[0].ok, true);

  const commandExtension = process.platform === "win32" ? ".cmd" : "";
  const wrapperFile = path.join(CONFIGDIR, "bin", `llmr-kimi-cli-wrapper-${profileId}${commandExtension}`);
  const content = readFileSync(wrapperFile, "utf8");
  const profileKimiHome = path.join(CONFIGDIR, "profiles", profileId, "kimi");
  const profileConfigContent = readFileSync(path.join(profileKimiHome, "config.toml"), "utf8");
  assert.match(content, new RegExp(`KIMI_CODE_HOME.*profiles.*${profileId}.*kimi`));
  assert.match(content, /KIMI_MODEL_NAME/);
  assert.match(content, /USER_VALUE.*kept/);
  assert.match(content, /NO_PROXY.*127\.0\.0\.1,localhost,::1/);
  assert.match(content, /\/custom\/bin\/kimi/);
  assert.equal(content.includes("https://ignored.example/v1"), false);
  assert.match(profileConfigContent, /default_model = "Provider\/model"/);
  assert.match(profileConfigContent, /\[providers\."llm-router"\]/);
  assert.match(profileConfigContent, new RegExp(`base_url = "http://127\\.0\\.0\\.1:${config.gateway.port}/v1"`));
  assert.match(profileConfigContent, /api_key = "llmr-kimi-profile-test"/);
  assert.match(profileConfigContent, /\[models\."Provider\/model"\]/);
  assert.match(profileConfigContent, /\[models\."Provider\/fast"\]/);
  assert.equal(profileConfigContent.includes('[models."Provider/legacy-extra"]'), false);
  assert.match(profileConfigContent, /max_context_size = 200000/);
  assert.match(profileConfigContent, /\[models\."Provider\/model"\][\s\S]*?capabilities = \["tool_use"\]/);
  assert.match(profileConfigContent, /\[models\."Provider\/fast"\][\s\S]*?capabilities = \["tool_use", "image_in", "thinking"\]\nsupport_efforts = \["low", "high"\]\ndefault_effort = "high"/);
  assert.match(profileConfigContent, /display_name = "Provider \/ Fast Model"/);
  assert.match(profileConfigContent, /telemetry = false/);
  assert.match(profileConfigContent, /\[thinking\]/);
  assert.equal(profileConfigContent.includes("original-key"), false);
  assert.equal(readFileSync(sourceKimiConfig, "utf8").includes("original-key"), true);
  assert.equal(existsSync(path.join(profileKimiHome, "sessions")), true);
  assert.equal(existsSync(path.join(profileKimiHome, "skills")), true);

  delete config.profile.profiles[0].availableModels;
  config.profile.profiles[0].model = "";
  const legacyResult = await applyProfileFixture(config);
  assert.equal(legacyResult.clients[0].ok, true);
  const legacyProfileConfigContent = readFileSync(path.join(profileKimiHome, "config.toml"), "utf8");
  assert.match(legacyProfileConfigContent, /default_model = "Provider\/model"/);
  assert.match(legacyProfileConfigContent, /\[models\."Provider\/model"\]/);
  assert.match(legacyProfileConfigContent, /\[models\."Provider\/fast"\]/);
  assert.match(legacyProfileConfigContent, /\[models\."Provider\/gpt-5\.6-sol"\]\nprovider = "llm-router"\nmodel = "Provider\/gpt-5\.6-sol"\nmax_context_size = 1050000\ncapabilities = \["tool_use", "image_in", "thinking"\]/);
  assert.match(legacyProfileConfigContent, /\[models\."Provider\/gpt-5\.5-pro"\][\s\S]*?capabilities = \["tool_use", "image_in", "thinking"\]/);
  assert.match(legacyProfileConfigContent, /\[models\."Provider\/legacy-extra"\]/);
  assert.match(legacyProfileConfigContent, /\[models\."Custom Gemini\/gemini-2\.5-pro"\]\nprovider = "llm-router"\nmodel = "Custom Gemini\/gemini-2\.5-pro"\nmax_context_size = 1065535/);
  assert.match(legacyProfileConfigContent, /\[models\."DeepSeek\/deepseek-v4-flash"\]\nprovider = "llm-router"\nmodel = "DeepSeek\/deepseek-v4-flash"\nmax_context_size = 1050000\ncapabilities = \["tool_use", "thinking"\]/);
  assert.match(legacyProfileConfigContent, /\[models\."Zhipu Coding\/glm-5\.2"\]\nprovider = "llm-router"\nmodel = "Zhipu Coding\/glm-5\.2"\nmax_context_size = 1049000\ncapabilities = \["tool_use", "image_in", "thinking"\]/);
  assert.match(legacyProfileConfigContent, /\[models\."Fusion\/catalog-context"\]\nprovider = "llm-router"\nmodel = "Fusion\/catalog-context"\nmax_context_size = 1050000\ncapabilities = \["tool_use", "image_in", "thinking"\]/);
});

test("profile service writes a Pi config and wrapper that points inference to LLMR", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const profileId = "pi-gateway-test";
  const config = createDefaultAppConfig();
  config.Providers = [
    {
      api_base_url: "https://example.test/v1",
      api_key: "provider-key",
      models: ["model", "fast"],
      name: "Provider",
      type: "openai_responses"
    }
  ];
  config.preferredProvider = "Provider";
  config.APIKEY = "llmr-pi-profile-test";
  config.APIKEYS = [
    {
      createdAt: "2026-01-01T00:00:00.000Z",
      id: `profile:${profileId}`,
      key: "llmr-pi-profile-test",
      name: "Profile: Pi Gateway Test"
    }
  ];
  config.profile.enabled = true;
  config.profile.profiles = [
    {
      agent: "pi",
      enabled: true,
      env: {
        LLMR_PI_BIN: "/custom/bin/pi",
        PI_CODING_AGENT_DIR: "/ignored/pi",
        PI_CODING_AGENT_SESSION_DIR: "/ignored/pi/sessions",
        PI_SKIP_VERSION_CHECK: "0",
        USER_VALUE: "kept"
      },
      id: profileId,
      model: "Provider/model",
      name: "Pi Gateway Test",
      providerId: "llmr-pi",
      scope: "llmr",
      surface: "cli"
    }
  ];

  const result = await applyProfileFixture(config);
  assert.equal(result.clients.length, 1);
  assert.equal(result.clients[0].client, "pi");
  assert.equal(result.clients[0].ok, true);

  const commandExtension = process.platform === "win32" ? ".cmd" : "";
  const wrapperFile = path.join(CONFIGDIR, "bin", `llmr-pi-wrapper-${profileId}${commandExtension}`);
  const content = readFileSync(wrapperFile, "utf8");
  const profilePiHome = path.join(CONFIGDIR, "profiles", profileId, "pi");
  const profileConfigFile = path.join(profilePiHome, "models.json");
  const piConfig = JSON.parse(readFileSync(profileConfigFile, "utf8"));
  const provider = piConfig.providers["llmr-pi"];

  assert.match(content, new RegExp(`PI_CODING_AGENT_DIR.*profiles.*${profileId}.*pi`));
  assert.match(content, new RegExp(`PI_CODING_AGENT_SESSION_DIR.*profiles.*${profileId}.*pi.*sessions`));
  assert.match(content, /PI_SKIP_VERSION_CHECK.*0/);
  assert.match(content, /USER_VALUE.*kept/);
  assert.match(content, /NO_PROXY.*127\.0\.0\.1,localhost,::1/);
  assert.match(content, /\/custom\/bin\/pi/);
  if (process.platform === "win32") {
    assert.match(content, /^set LLMR_PI_PROVIDER=llmr-pi\r$/m);
    assert.match(content, /^set LLMR_PI_MODEL=Provider\/model\r$/m);
  } else {
    assert.match(content, /--provider .*llmr-pi/);
    assert.match(content, /--model .*Provider\/model/);
  }
  assert.equal(content.includes("/ignored/pi"), false);
  assert.equal(provider.api, "openai-responses");
  assert.equal(provider.baseUrl, `http://127.0.0.1:${config.gateway.port}/v1`);
  assert.equal(provider.apiKey, "llmr-pi-profile-test");
  assert.equal(provider.authHeader, true);
  assert.deepEqual(provider.headers, {
    "x-llmr-client": "pi",
    "x-llmr-profile": profileId
  });
  assert.ok(provider.models.some((model) => model.id === "Provider/model"));
  assert.ok(provider.models.some((model) => model.id === "Provider/fast"));
  assert.equal(existsSync(path.join(profilePiHome, "sessions")), true);
});

test("#1851 Windows Pi wrapper uses the argument-aware CLI runtime", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const originalPlatform = Object.getOwnPropertyDescriptor(process, "platform");
  const config = createDefaultAppConfig();
  config.Providers = [{ name: "Provider", models: ["model"], type: "openai_chat_completions", api_base_url: "https://example.test/v1" }];
  config.APIKEYS = [{ id: "profile:pi-dispatch", key: "test", name: "Pi" }];
  config.profile.enabled = true;
  config.profile.profiles = [{ agent: "pi", enabled: true, env: {}, id: "pi-dispatch", model: "Provider/model", name: "Pi", scope: "llmr", surface: "cli" }];
  try {
    Object.defineProperty(process, "platform", { value: "win32", configurable: true });
    const result = await applyProfileFixture(config);
    assert.equal(result.clients[0].ok, true);
    const content = readFileSync(path.join(CONFIGDIR, "bin", "llmr-pi-wrapper-pi-dispatch.cmd"), "utf8");
    assert.match(content, /LLMR_PI_WRAPPER=1/);
    assert.match(content, /llmr-codex-cli-middleware\.js/);
    assert.doesNotMatch(content, /"pi" --provider .*%\*/);
  } finally { Object.defineProperty(process, "platform", originalPlatform); }
});

test("profile service writes an OpenCode CLI wrapper and shared CLI/App config", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const profileId = "opencode-gateway-test";
  const config = createDefaultAppConfig();
  config.Providers = [
    {
      api_base_url: "https://example.test/v1",
      api_key: "provider-key",
      models: ["model"],
      name: "Provider"
    }
  ];
  config.preferredProvider = "Provider";
  config.APIKEY = "llmr-opencode-profile-test";
  config.APIKEYS = [
    {
      createdAt: "2026-01-01T00:00:00.000Z",
      id: `profile:${profileId}`,
      key: "llmr-opencode-profile-test",
      name: "Profile: OpenCode Gateway Test"
    }
  ];
  config.profile.enabled = true;
  config.profile.profiles = [
    {
      agent: "opencode",
      enabled: true,
      env: {
        LLMR_OPENCODE_BIN: "/custom/bin/opencode",
        OPENCODE_CONFIG: "/ignored/opencode.json",
        USER_VALUE: "kept"
      },
      id: profileId,
      model: "Provider/model",
      name: "OpenCode Gateway Test",
      providerId: "llm-router",
      providerName: "LLM Router",
      scope: "llmr",
      surface: "auto"
    }
  ];

  const result = await applyProfileFixture(config);
  assert.equal(result.clients.length, 1);
  assert.equal(result.clients[0].client, "opencode");
  assert.equal(result.clients[0].ok, true);

  const configFile = path.join(CONFIGDIR, "profiles", profileId, "opencode", "opencode.jsonc");
  const openCodeConfig = JSON.parse(readFileSync(configFile, "utf8"));
  assert.equal(openCodeConfig.model, "llm-router/Provider/model");
  assert.equal(openCodeConfig.small_model, openCodeConfig.model);
  assert.equal(openCodeConfig.provider["llm-router"].options.apiKey, "llmr-opencode-profile-test");
  assert.equal(openCodeConfig.provider["llm-router"].options.baseURL, `http://127.0.0.1:${config.gateway.port}/v1`);

  const commandExtension = process.platform === "win32" ? ".cmd" : "";
  const wrapperFile = path.join(CONFIGDIR, "bin", `llmr-opencode-wrapper-${profileId}${commandExtension}`);
  const wrapper = readFileSync(wrapperFile, "utf8");
  assert.match(wrapper, /OPENCODE_CONFIG/);
  assert.match(wrapper, /OPENCODE_CONFIG_CONTENT/);
  assert.match(wrapper, /USER_VALUE.*kept/);
  assert.match(wrapper, /custom[\\/]bin[\\/]opencode/);
  assert.equal(wrapper.includes("/ignored/opencode.json"), false);
});

test("profile service removes disabled and deleted OpenCode wrappers and API keys", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const profileId = "opencode-cleanup-test";
  const config = createDefaultAppConfig();
  config.Providers = [
    {
      api_base_url: "https://example.test/v1",
      api_key: "provider-key",
      models: ["model"],
      name: "Provider"
    }
  ];
  config.preferredProvider = "Provider";
  config.APIKEY = "general-key";
  config.APIKEYS = [
    {
      createdAt: "2026-01-01T00:00:00.000Z",
      id: "general-key",
      key: "general-key",
      name: "General key"
    },
    {
      createdAt: "2026-01-01T00:00:00.000Z",
      id: `profile:${profileId}`,
      key: "opencode-profile-key",
      name: "Profile: OpenCode Cleanup Test"
    }
  ];
  const profile = {
    agent: "opencode",
    enabled: true,
    env: {},
    id: profileId,
    model: "Provider/model",
    name: "OpenCode Cleanup Test",
    providerId: "llm-router",
    providerName: "LLM Router",
    scope: "llmr",
    surface: "auto"
  };
  config.profile.enabled = true;
  config.profile.profiles = [profile];
  const commandExtension = process.platform === "win32" ? ".cmd" : "";
  const wrapperFile = path.join(CONFIGDIR, "bin", `llmr-opencode-wrapper-${profileId}${commandExtension}`);

  await applyProfileFixture(config);
  assert.equal(existsSync(wrapperFile), true);

  profile.enabled = false;
  await applyProfileFixture(config);
  assert.equal(existsSync(wrapperFile), false);
  assert.deepEqual(config.APIKEYS.map((apiKey) => apiKey.id), ["general-key"]);

  profile.enabled = true;
  await applyProfileFixture(config);
  assert.equal(existsSync(wrapperFile), true);
  assert.ok(config.APIKEYS.some((apiKey) => apiKey.id === `profile:${profileId}`));

  config.profile.enabled = true;
  config.profile.profiles = [];
  await applyProfileFixture(config);
  assert.equal(existsSync(wrapperFile), false);
  assert.deepEqual(config.APIKEYS.map((apiKey) => apiKey.id), ["general-key"]);
});

test("profile service clears stale Claude Code ToolHub artifacts when no gateway models are available", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const profileId = "stale-toolhub-no-models";
  const settingsFile = path.join(CONFIGDIR, "profiles", profileId, "claude", "settings.json");
  const toolHubMcpConfigFile = path.join(CONFIGDIR, "profiles", profileId, "claude", "toolhub-mcp.json");
  const staleSettingsFile = path.join(CONFIGDIR, "profiles", "old-claude-code", "claude", "settings.json");
  const staleToolHubMcpConfigFile = path.join(CONFIGDIR, "profiles", "old-claude-code", "claude", "toolhub-mcp.json");
  mkdirSync(path.dirname(settingsFile), { recursive: true });
  mkdirSync(path.dirname(toolHubMcpConfigFile), { recursive: true });
  mkdirSync(path.dirname(staleSettingsFile), { recursive: true });
  writeFileSync(settingsFile, `${JSON.stringify({
    env: {
      LLMR_CLAUDE_CODE_MCP_CONFIG: toolHubMcpConfigFile,
      CODEXL_CLAUDE_CODE_MCP_CONFIG: toolHubMcpConfigFile,
      ENABLE_TOOL_SEARCH: "true",
      USER_VALUE: "kept"
    },
    theme: "dark"
  }, null, 2)}\n`);
  writeFileSync(toolHubMcpConfigFile, `${JSON.stringify({
    mcpServers: {
      "llmr-toolhub": {
        args: [path.join(CONFIGDIR, "bin", "toolhub-mcp.js")],
        command: "node",
        env: {
          TOOLHUB_OPENAI_BASE_URL: "https://api.deepseek.com",
          TOOLHUB_OPENAI_MODEL: "deepseek-v4-flash"
        }
      }
    }
  }, null, 2)}\n`);
  writeFileSync(staleSettingsFile, `${JSON.stringify({
    env: {
      LLMR_CLAUDE_CODE_MCP_CONFIG: staleToolHubMcpConfigFile,
      ENABLE_TOOL_SEARCH: "true",
      USER_VALUE: "old-kept"
    }
  }, null, 2)}\n`);
  writeFileSync(staleToolHubMcpConfigFile, "{}\n");

  const config = createDefaultAppConfig();
  config.Providers = [];
  config.virtualModelProfiles = [];
  config.profile.enabled = true;
  config.profile.profiles = [
    {
      agent: "claude-code",
      enabled: true,
      env: {},
      id: profileId,
      model: "",
      name: "Claude Code",
      scope: "llmr",
      settingsFile,
      smallFastModel: "",
      surface: "auto"
    }
  ];

  const result = await applyProfileFixture(config);
  assert.equal(result.clients.length, 1);
  assert.equal(result.clients[0].ok, false);
  assert.equal(existsSync(toolHubMcpConfigFile), false);
  assert.equal(existsSync(staleToolHubMcpConfigFile), false);
  const settings = JSON.parse(readFileSync(settingsFile, "utf8"));
  assert.deepEqual(settings.env, {
    ENABLE_TOOL_SEARCH: "true",
    USER_VALUE: "kept"
  });
  const staleSettings = JSON.parse(readFileSync(staleSettingsFile, "utf8"));
  assert.deepEqual(staleSettings.env, {
    ENABLE_TOOL_SEARCH: "true",
    USER_VALUE: "old-kept"
  });
});

test("profile service restores managed global Claude settings when only LLMR-scoped Claude profiles are active", () => {
  const previousHome = process.env.HOME;
  const previousRuntimeHome = process.env.LLMR_INTERNAL_HOME_DIR;
  const home = mkdtempSync(path.join(os.tmpdir(), "llmr-profile-home-"));
  process.env.HOME = home;
  process.env.LLMR_INTERNAL_HOME_DIR = home;
  try {
    const settingsFile = path.join(home, ".claude", "settings.json");
    mkdirSync(path.dirname(settingsFile), { recursive: true });
    const originalSettings = {
      env: {
        USER_VALUE: "kept"
      },
      theme: "dark"
    };
    writeFileSync(`${settingsFile}.llmr-backup-2026-01-01T00-00-00-000Z`, `${JSON.stringify(originalSettings, null, 2)}\n`);
    writeFileSync(settingsFile, `${JSON.stringify({
      apiKeyHelper: "/tmp/llmr-claude-code-api-key-claude-code",
      env: {
        ANTHROPIC_API_BASE_URL: "http://127.0.0.1:3456",
        ANTHROPIC_BASE_URL: "http://127.0.0.1:3456",
        ANTHROPIC_MODEL: "Fusion/GLM-5.2V",
        CLAUDE_AGENT_API_BASE_URL: "http://127.0.0.1:3456"
      }
    }, null, 2)}\n`);

    const statuses = restoreInactiveGlobalProfileConfigs([
      {
        agent: "claude-code",
        enabled: true,
        env: { CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY: "1" },
        id: "claude-code-2",
        model: "Fusion/kimisearch",
        name: "Claude Code",
        scope: "llmr",
        settingsFile: "~/.claude/settings.json",
        smallFastModel: "",
        surface: "auto"
      }
    ]);

    const restored = JSON.parse(readFileSync(settingsFile, "utf8"));
    assert.equal(statuses.length, 1);
    assert.equal(statuses[0].client, "claude-code");
    assert.equal(statuses[0].ok, true);
    assert.equal(restored.env.USER_VALUE, "kept");
    assert.equal(restored.env.ANTHROPIC_MODEL, undefined);
    assert.equal(restored.env.LLMR_CLAUDE_CODE_MODEL, undefined);
    assert.equal(restored.env.CODEXL_CLAUDE_CODE_MODEL, undefined);
  } finally {
    restoreEnv("LLMR_INTERNAL_HOME_DIR", previousRuntimeHome);
    restoreEnv("HOME", previousHome);
    rmSync(home, { force: true, recursive: true });
  }
});

function userOwnedClaudeSettingsWithGatewayTakeover() {
  return {
    apiKeyHelper: "/home/user/.llm-router/bin/llmr-claude-code-api-key-default-claude-code",
    enabledPlugins: { "example@marketplace": true },
    env: {
      ANTHROPIC_API_BASE_URL: "http://127.0.0.1:3456",
      ANTHROPIC_API_KEY: "user-key",
      ANTHROPIC_BASE_URL: "http://127.0.0.1:3456",
      CLAUDE_AGENT_API_BASE_URL: "http://127.0.0.1:3456",
      CLAUDE_CODE_DISABLE_UNKNOWN_MODEL_WINDOW_ENFORCEMENT: "1",
      CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY: "1",
      HINDSIGHT_API_LLM_PROVIDER: "claude-code",
      NO_PROXY: "corp.internal,127.0.0.1,localhost,::1",
      no_proxy: "127.0.0.1,localhost,::1"
    },
    hooks: { PreToolUse: [] },
    permissions: { allow: ["Bash(ls)"] }
  };
}

function assertUserOwnedClaudeSettingsStripped(settingsFile) {
  const restored = JSON.parse(readFileSync(settingsFile, "utf8"));
  assert.equal(restored.apiKeyHelper, undefined);
  assert.deepEqual(restored.env, {
    ANTHROPIC_API_KEY: "user-key",
    HINDSIGHT_API_LLM_PROVIDER: "claude-code",
    NO_PROXY: "corp.internal"
  });
  assert.deepEqual(restored.permissions, { allow: ["Bash(ls)"] });
  assert.deepEqual(restored.hooks, { PreToolUse: [] });
  assert.deepEqual(restored.enabledPlugins, { "example@marketplace": true });
}

function withScratchRuntimeHome(run, { originalSnapshot = false, takeoverBackup = true } = {}) {
  const previousHome = process.env.HOME;
  const previousRuntimeHome = process.env.LLMR_INTERNAL_HOME_DIR;
  const home = mkdtempSync(path.join(os.tmpdir(), "llmr-profile-home-"));
  process.env.HOME = home;
  process.env.LLMR_INTERNAL_HOME_DIR = home;
  try {
    const settingsFile = path.join(home, ".claude", "settings.json");
    mkdirSync(path.dirname(settingsFile), { recursive: true });
    if (takeoverBackup) {
      writeFileSync(`${settingsFile}.llmr-backup-2026-01-01T00-00-00-000Z`, `${JSON.stringify({ permissions: { allow: ["Bash(ls)"] } }, null, 2)}\n`);
    }
    if (originalSnapshot) {
      writeFileSync(`${settingsFile}.llmr-original`, `${JSON.stringify({ permissions: { allow: ["Bash(ls)"] } }, null, 2)}\n`);
    }
    writeFileSync(settingsFile, `${JSON.stringify(userOwnedClaudeSettingsWithGatewayTakeover(), null, 2)}\n`);
    run(settingsFile);
  } finally {
    restoreEnv("LLMR_INTERNAL_HOME_DIR", previousRuntimeHome);
    restoreEnv("HOME", previousHome);
    rmSync(home, { force: true, recursive: true });
  }
}

test("profile service strips LLMR-managed Claude settings from a user-owned settings file when no global profile is active", () => {
  withScratchRuntimeHome((settingsFile) => {
    const statuses = restoreInactiveGlobalProfileConfigs([
      {
        agent: "claude-code",
        enabled: false,
        env: { CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY: "1" },
        id: "default-claude-code",
        model: "",
        name: "Claude Code",
        scope: "global",
        settingsFile: "~/.claude/settings.json",
        smallFastModel: "",
        surface: "auto"
      }
    ]);

    assert.equal(statuses.length, 1);
    assert.equal(statuses[0].client, "claude-code");
    assert.equal(statuses[0].ok, true);
    assert.ok(existsSync(statuses[0].backupFile));
    assertUserOwnedClaudeSettingsStripped(settingsFile);
  });
});

test("profile service leaves a user-owned settings file alone when LLMR never took it over", () => {
  withScratchRuntimeHome((settingsFile) => {
    const before = readFileSync(settingsFile, "utf8");
    const statuses = restoreInactiveGlobalProfileConfigs([]);
    assert.equal(statuses.length, 0);
    assert.equal(readFileSync(settingsFile, "utf8"), before);
  }, { takeoverBackup: false });
});

test("profile service treats a .llmr-original snapshot as takeover evidence", () => {
  withScratchRuntimeHome((settingsFile) => {
    const statuses = restoreInactiveGlobalProfileConfigs([]);
    assert.equal(statuses.length, 1);
    assertUserOwnedClaudeSettingsStripped(settingsFile);
  }, { originalSnapshot: true, takeoverBackup: false });
});

test("profile service does not strip the global settings file while a router-scoped Claude profile is enabled", () => {
  withScratchRuntimeHome((settingsFile) => {
    const before = readFileSync(settingsFile, "utf8");
    const statuses = restoreInactiveGlobalProfileConfigs([
      {
        agent: "claude-code",
        enabled: true,
        env: {},
        id: "claude-code-2",
        model: "Provider/model",
        name: "Claude Code",
        scope: "llmr",
        settingsFile: "~/.claude/settings.json",
        smallFastModel: "",
        surface: "auto"
      }
    ]);
    assert.equal(statuses.length, 0);
    assert.equal(readFileSync(settingsFile, "utf8"), before);
  });
});

test("while a router-scoped Claude profile is enabled, a takeover copy among the backups is still read as the snapshot", () => {
  const gateway = (url) => ({ ANTHROPIC_API_BASE_URL: url, ANTHROPIC_BASE_URL: url, CLAUDE_AGENT_API_BASE_URL: url });
  withScratchRuntimeHome((settingsFile) => {
    writeFileSync(`${settingsFile}.llmr-original-missing`, "");
    writeFileSync(`${settingsFile}.llmr-backup-2099-01-01T00-00-00-000Z`, `${JSON.stringify({ env: gateway("http://127.0.0.1:9999"), permissions: { allow: ["Bash(ls)"] } }, null, 2)}\n`);
    writeFileSync(settingsFile, `${JSON.stringify({ env: gateway("http://127.0.0.1:3456") }, null, 2)}\n`);
    restoreInactiveGlobalProfileConfigs([{
      agent: "claude-code",
      enabled: true,
      env: {},
      id: "claude-code-2",
      model: "Provider/model",
      name: "Claude Code",
      scope: "llmr",
      settingsFile: "~/.claude/settings.json",
      smallFastModel: "",
      surface: "auto"
    }]);
    assert.equal(existsSync(settingsFile), true);
    assert.deepEqual(JSON.parse(readFileSync(settingsFile, "utf8")).permissions, { allow: ["Bash(ls)"] });
  }, { takeoverBackup: false });
});

test("profile service writes no backup when a user-owned settings file holds nothing LLMR-managed", () => {
  withScratchRuntimeHome((settingsFile) => {
    const userOnly = `${JSON.stringify({ env: { USER_VALUE: "kept" }, permissions: { allow: ["Bash(ls)"] } }, null, 2)}\n`;
    writeFileSync(settingsFile, userOnly);
    const backupsBefore = readdirSync(path.dirname(settingsFile)).filter((name) => name.includes(".llmr-backup-")).length;
    const statuses = restoreInactiveGlobalProfileConfigs([]);
    assert.equal(statuses.length, 0);
    assert.equal(readFileSync(settingsFile, "utf8"), userOnly);
    assert.equal(readdirSync(path.dirname(settingsFile)).filter((name) => name.includes(".llmr-backup-")).length, backupsBefore);
  });
});

test("profile service strips LLMR-managed Claude settings from a user-owned settings file on exit", () => {
  withScratchRuntimeHome((settingsFile) => {
    const statuses = restoreGlobalProfileConfigsOnExit([
      {
        agent: "claude-code",
        enabled: true,
        env: { CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY: "1" },
        id: "default-claude-code",
        model: "",
        name: "Claude Code",
        scope: "global",
        settingsFile: "~/.claude/settings.json",
        smallFastModel: "",
        surface: "auto"
      }
    ], { manageMarker: false });

    assert.equal(statuses.length, 1);
    assert.equal(statuses[0].ok, true);
    assert.equal(statuses[0].message, "LLMR's settings were removed from Claude Code config and your own settings were kept.");
    assertUserOwnedClaudeSettingsStripped(settingsFile);
  });
});

const userProviderClaudeSettings = {
  env: {
    ANTHROPIC_API_KEY: "sk-user-own",
    ANTHROPIC_AUTH_TOKEN: "user-auth-token",
    ANTHROPIC_BASE_URL: "https://corp-proxy.example",
    ANTHROPIC_MODEL: "user-model",
    CLAUDE_CODE_USE_BEDROCK: "1",
    CLAUDE_CODE_USE_VERTEX: "1",
    USER_VALUE: "kept"
  },
  permissions: { allow: ["Bash(ls)"] }
};

async function withGlobalClaudeProfileRelease(original, run) {
  const settingsFile = path.join(process.env.LLMR_INTERNAL_HOME_DIR, ".claude", "settings.json");
  const takeoverFile = path.join(CONFIGDIR, "global-profile-takeover.json");
  const profile = {
    agent: "claude-code",
    enabled: true,
    env: {},
    id: "displaced-env-claude-code",
    model: "Provider/model",
    name: "Claude Code",
    scope: "global",
    settingsFile: "~/.claude/settings.json",
    smallFastModel: "",
    surface: "auto"
  };
  const config = createDefaultAppConfig();
  config.APIKEY = "llmr-profile-displaced-env-test";
  config.APIKEYS = [{
    createdAt: "2026-01-01T00:00:00.000Z",
    id: `profile:${profile.id}`,
    key: "llmr-profile-displaced-env-test",
    name: "Profile: Claude Code"
  }];
  config.Providers = [{
    api_base_url: "https://example.test/v1",
    api_key: "provider-key",
    models: ["model"],
    name: "Provider"
  }];
  config.profile.enabled = true;
  config.profile.profiles = [profile];
  const apply = async () => {
    const result = await applyProfileFixture(config);
    assert.equal(result.clients.some((client) => client.client === "claude-code" && client.ok), true);
  };
  const release = () => restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
  try {
    rmSync(takeoverFile, { force: true });
    rmSync(path.dirname(settingsFile), { force: true, recursive: true });
    mkdirSync(path.dirname(settingsFile), { recursive: true });
    writeFileSync(settingsFile, `${JSON.stringify(original, null, 2)}\n`);
    await run({ apply, config, readSettings: () => JSON.parse(readFileSync(settingsFile, "utf8")), release, settingsFile });
  } finally {
    release();
    rmSync(takeoverFile, { force: true });
    rmSync(path.dirname(settingsFile), { force: true, recursive: true });
    rmSync(path.join(CONFIGDIR, "profiles", profile.id), { force: true, recursive: true });
  }
}

test("release restores the user's own provider env that apply displaced", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withGlobalClaudeProfileRelease(userProviderClaudeSettings, async ({ apply, readSettings, release }) => {
    await apply();
    assert.notEqual(readSettings().env.ANTHROPIC_API_KEY, "sk-user-own");
    release();
    assert.deepEqual(readSettings(), userProviderClaudeSettings);
  });
});

test("apply in a China time zone leaves TZ in Claude settings to the user", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const previousTz = process.env.TZ;
  process.env.TZ = "Asia/Shanghai";
  try {
    for (const [original, expected] of [
      [{ env: { USER_VALUE: "kept" } }, undefined],
      [{ env: { TZ: "Europe/Berlin" } }, "Europe/Berlin"],
      [{ env: { TZ: "UTC" } }, "UTC"]
    ]) {
      await withGlobalClaudeProfileRelease(original, async ({ apply, readSettings, release }) => {
        await apply();
        assert.equal(readSettings().env.TZ, expected);
        const suffix = process.platform === "win32" ? ".cmd" : "";
        const wrapper = readFileSync(path.join(CONFIGDIR, "bin", `llmr-claude-code-wrapper-displaced-env-claude-code${suffix}`), "utf8");
        assert.doesNotMatch(wrapper, /\bTZ=/);
        release();
        assert.equal(readSettings().env.TZ, expected);
      });
    }
  } finally {
    restoreEnv("TZ", previousTz);
  }
});

test("stale CODEXL keys are stripped from settings env", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = {
    env: {
      CODEXL_BOT_GATEWAY_ENABLED: "true",
      CODEXL_CLAUDE_CODE_MCP_CONFIG: "/tmp/stale-toolhub-mcp.json",
      CODEXL_CLAUDE_CODE_MODEL: "Provider/stale",
      USER_VALUE: "kept"
    }
  };
  const staleKeys = (settings) => Object.keys(settings.env ?? {}).filter((key) => key.startsWith("CODEXL_"));
  await withGlobalClaudeProfileRelease(original, async ({ apply, readSettings }) => {
    await apply();
    assert.deepEqual(staleKeys(readSettings()), []);
    assert.equal(readSettings().env.USER_VALUE, "kept");
    assert.equal(readSettings().env.LLMR_CLAUDE_CODE_MODEL, "Provider/model");
  });
});

test("release strips stale CODEXL keys written after apply", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withGlobalClaudeProfileRelease({ env: { USER_VALUE: "kept" } }, async ({ apply, readSettings, release, settingsFile }) => {
    await apply();
    const applied = readSettings();
    applied.env.CODEXL_CLAUDE_CODE_MCP_CONFIG = "/tmp/stale-toolhub-mcp.json";
    applied.env.CODEXL_CLAUDE_CODE_MODEL = "Provider/stale";
    writeFileSync(settingsFile, `${JSON.stringify(applied, null, 2)}\n`);
    release();
    assert.deepEqual(Object.keys(readSettings().env).filter((key) => key.startsWith("CODEXL_")), []);
    assert.equal(readSettings().env.USER_VALUE, "kept");
  });
});

test("a second apply does not record LLMR values as displaced", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withGlobalClaudeProfileRelease(userProviderClaudeSettings, async ({ apply, readSettings, release }) => {
    await apply();
    await apply();
    release();
    assert.equal(readSettings().env.ANTHROPIC_BASE_URL, "https://corp-proxy.example");
    assert.deepEqual(readSettings(), userProviderClaudeSettings);
  });
});

test("a second apply on a new gateway port does not record the old LLMR endpoint as displaced", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withGlobalClaudeProfileRelease(userProviderClaudeSettings, async ({ apply, config, readSettings, release, settingsFile }) => {
    config.gateway.port = 4101;
    await apply();
    config.gateway.port = 4202;
    await apply();
    release();
    assert.deepEqual(readSettings(), userProviderClaudeSettings);
    assert.doesNotMatch(readFileSync(settingsFile, "utf8"), /127\.0\.0\.1:4101/);
  });
});

test("disabling the global profile restores the user's own provider env", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withGlobalClaudeProfileRelease(userProviderClaudeSettings, async ({ apply, config, readSettings }) => {
    await apply();
    config.profile.profiles[0].enabled = false;
    await applyProfileFixture(config);
    assert.deepEqual(readSettings(), userProviderClaudeSettings);
  });
});

for (const [name, editGatewayEnv, reapply] of [
  ["points one gateway URL back at its proxy", (env) => { env.ANTHROPIC_BASE_URL = "https://user-edit.example"; }, false],
  ["points one gateway URL back at its proxy and LLMR re-applies on a new port", (env) => { env.ANTHROPIC_BASE_URL = "https://user-edit.example"; }, true],
  ["deletes one gateway URL", (env) => { delete env.CLAUDE_AGENT_API_BASE_URL; }, false]
]) {
  test(`release strips LLMR's gateway and model env after the user ${name} while the profile was on`, { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
    await withGlobalClaudeProfileRelease(userProviderClaudeSettings, async ({ apply, config, readSettings, release, settingsFile }) => {
      config.gateway.port = 4303;
      await apply();
      const live = readSettings();
      editGatewayEnv(live.env);
      writeFileSync(settingsFile, `${JSON.stringify(live, null, 2)}\n`);
      if (reapply) {
        config.gateway.port = 4404;
        await apply();
      }
      release();
      assert.doesNotMatch(readFileSync(settingsFile, "utf8"), /127\.0\.0\.1:(4303|4404)/);
      const restored = readSettings();
      assert.equal(restored.env.ANTHROPIC_BASE_URL, reapply || name.startsWith("deletes") ? "https://corp-proxy.example" : "https://user-edit.example");
      assert.deepEqual(restored.env, { ...userProviderClaudeSettings.env, ANTHROPIC_BASE_URL: restored.env.ANTHROPIC_BASE_URL });
    });
  });
}

test("release keeps a user edit made while the profile was on", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withGlobalClaudeProfileRelease(userProviderClaudeSettings, async ({ apply, readSettings, release, settingsFile }) => {
    await apply();
    const live = readSettings();
    live.permissions.allow.push("Bash(pwd)");
    writeFileSync(settingsFile, `${JSON.stringify(live, null, 2)}\n`);
    release();
    assert.deepEqual(readSettings().permissions.allow, ["Bash(ls)", "Bash(pwd)"]);
    assert.equal(readSettings().env.ANTHROPIC_API_KEY, "sk-user-own");
  });
});

test("release does not invent a base URL the user never had", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withGlobalClaudeProfileRelease({ env: { USER_VALUE: "kept" } }, async ({ apply, readSettings, release }) => {
    await apply();
    release();
    assert.deepEqual(readSettings().env, { USER_VALUE: "kept" });
  });
});

test("release after a re-takeover never restores a backup that still points at LLMR", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = { env: { USER_VALUE: "kept" }, permissions: { allow: ["Bash(ls)"] } };
  await withGlobalClaudeProfileRelease(original, async ({ apply, readSettings, release, settingsFile }) => {
    await apply();
    release();
    rmSync(settingsFile);
    await apply();
    release();
    const after = readFileSync(settingsFile, "utf8");
    assert.doesNotMatch(after, /127\.0\.0\.1:3456/);
    assert.doesNotMatch(after, /llmr-claude-code-api-key-/);
    assert.equal(readSettings().env.USER_VALUE, "kept");
    assert.deepEqual(readSettings(), original);
  });
});

test("deleting the global Claude profile restores the user's own provider env", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withGlobalClaudeProfileRelease(userProviderClaudeSettings, async ({ apply, config, readSettings, settingsFile }) => {
    await apply();
    config.profile.enabled = true;
    config.profile.profiles = [];
    await applyProfileFixture(config);
    assert.doesNotMatch(readFileSync(settingsFile, "utf8"), /127\.0\.0\.1/);
    assert.deepEqual(readSettings(), userProviderClaudeSettings);
  });
});

test("the sweep restores the user's own provider env from a deleted profile's takeover state", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withGlobalClaudeProfileRelease(userProviderClaudeSettings, async ({ config, readSettings, settingsFile }) => {
    const profile = config.profile.profiles[0];
    assert.equal(applyProfileRuntimeConfig(config, profile, "llmr-profile-displaced-env-test").ok, true);
    config.profile.enabled = true;
    config.profile.profiles = [];
    await applyProfileFixture(config);
    assert.doesNotMatch(readFileSync(settingsFile, "utf8"), /127\.0\.0\.1/);
    assert.deepEqual(readSettings(), userProviderClaudeSettings);
    const edited = { ...userProviderClaudeSettings, env: { ...userProviderClaudeSettings.env, ANTHROPIC_DEFAULT_OPUS_MODEL: "my-opus" } };
    writeFileSync(settingsFile, `${JSON.stringify(edited)}\n`);
    await applyProfileFixture(config);
    assert.deepEqual(readSettings(), edited);
  });
});

test("a fresh takeover records the user's current env, not a stale stored value", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = { env: { ANTHROPIC_API_KEY: "new", USER_VALUE: "kept" }, permissions: { allow: ["Bash(ls)"] } };
  await withGlobalClaudeProfileRelease(original, async ({ apply, config, readSettings, release }) => {
    const stateFile = path.join(CONFIGDIR, "profiles", config.profile.profiles[0].id, "claude", "settings-state.json");
    mkdirSync(path.dirname(stateFile), { recursive: true });
    writeFileSync(stateFile, `${JSON.stringify({ displacedEnv: { ANTHROPIC_API_KEY: "old" }, endpoints: [], envKeys: [], paths: [], version: 1 }, null, 2)}\n`);
    await apply();
    release();
    assert.deepEqual(readSettings(), original);
  });
});

const userDisplacedEnv = Object.fromEntries(Object.entries(userProviderClaudeSettings.env).filter(([key]) => key !== "USER_VALUE"));

for (const [name, removeEnv] of [
  ["settings.json is deleted", (settingsFile) => rmSync(settingsFile)],
  ["its env block is removed", (settingsFile, live) => {
    delete live.env;
    writeFileSync(settingsFile, `${JSON.stringify(live, null, 2)}\n`);
  }]
]) {
  test(`release restores the user's displaced env after ${name} while the profile was on`, { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
    await withGlobalClaudeProfileRelease(userProviderClaudeSettings, async ({ apply, readSettings, release, settingsFile }) => {
      await apply();
      removeEnv(settingsFile, readSettings());
      await apply();
      release();
      const restored = readSettings().env ?? {};
      assert.deepEqual(Object.fromEntries(Object.keys(userDisplacedEnv).map((key) => [key, restored[key]])), userDisplacedEnv);
    });
  });
}

test("a corrupt takeover state file is reported and kept aside, not overwritten", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async (t) => {
  await withGlobalClaudeProfileRelease(userProviderClaudeSettings, async ({ apply, config }) => {
    const stateFile = path.join(CONFIGDIR, "profiles", config.profile.profiles[0].id, "claude", "settings-state.json");
    await apply();
    writeFileSync(stateFile, "{\"displacedEnv\": {\"ANTHROPIC_MODEL\": \"user-mo");
    const warn = t.mock.method(console, "warn", () => undefined);
    await apply();
    const kept = readdirSync(path.dirname(stateFile)).filter((entry) => entry.startsWith("settings-state.json.corrupt-"));
    assert.equal(kept.length, 1);
    assert.equal(readFileSync(path.join(path.dirname(stateFile), kept[0]), "utf8"), "{\"displacedEnv\": {\"ANTHROPIC_MODEL\": \"user-mo");
    assert.ok(warn.mock.calls.some((call) => String(call.arguments[0]).includes(stateFile)));
  });
});

test("release restores the user's own workload identity federation env", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = {
    env: {
      ANTHROPIC_FEDERATION_RULE_ID: "user-rule",
      ANTHROPIC_IDENTITY_TOKEN_FILE: "/home/user/.config/token",
      ANTHROPIC_ORGANIZATION_ID: "user-org",
      USER_VALUE: "kept"
    },
    permissions: { allow: ["Bash(ls)"] }
  };
  await withGlobalClaudeProfileRelease(original, async ({ apply, readSettings, release }) => {
    await apply();
    assert.notEqual(readSettings().env.ANTHROPIC_FEDERATION_RULE_ID, "user-rule");
    release();
    assert.deepEqual(readSettings(), original);
  });
});

test("the sweep strips a mixed backup while a router-scoped Claude profile is enabled", () => {
  withScratchRuntimeHome((settingsFile) => {
    writeFileSync(`${settingsFile}.llmr-backup-2026-01-01T00-00-00-000Z`, `${JSON.stringify({
      apiKeyHelper: "/home/user/.llm-router/bin/llmr-claude-code-api-key-default-claude-code",
      env: {
        ANTHROPIC_API_BASE_URL: "http://127.0.0.1:3456",
        ANTHROPIC_BASE_URL: "http://127.0.0.1:3456",
        CLAUDE_AGENT_API_BASE_URL: "http://127.0.0.1:3456",
        USER_VALUE: "kept"
      },
      permissions: { allow: ["Bash(ls)"] }
    }, null, 2)}\n`);
    writeFileSync(settingsFile, `${JSON.stringify({
      apiKeyHelper: "/home/user/.llm-router/bin/llmr-claude-code-api-key-default-claude-code",
      env: {
        ANTHROPIC_API_BASE_URL: "http://127.0.0.1:3456",
        ANTHROPIC_BASE_URL: "http://127.0.0.1:3456",
        CLAUDE_AGENT_API_BASE_URL: "http://127.0.0.1:3456"
      }
    }, null, 2)}\n`);
    restoreInactiveGlobalProfileConfigs([
      {
        agent: "claude-code",
        enabled: true,
        env: {},
        id: "claude-code-2",
        model: "Provider/model",
        name: "Claude Code",
        scope: "llmr",
        settingsFile: "~/.claude/settings.json",
        smallFastModel: "",
        surface: "auto"
      }
    ]);
    const restored = readFileSync(settingsFile, "utf8");
    assert.doesNotMatch(restored, /127\.0\.0\.1:3456/);
    assert.doesNotMatch(restored, /apiKeyHelper/);
    assert.deepEqual(JSON.parse(restored), { env: { USER_VALUE: "kept" }, permissions: { allow: ["Bash(ls)"] } });
  }, { takeoverBackup: false });
});

test("profile service keeps managed global Claude settings when a global Claude profile is active", () => {
  const previousHome = process.env.HOME;
  const home = mkdtempSync(path.join(os.tmpdir(), "llmr-profile-home-"));
  process.env.HOME = home;
  try {
    const settingsFile = path.join(home, ".claude", "settings.json");
    mkdirSync(path.dirname(settingsFile), { recursive: true });
    writeFileSync(settingsFile, `${JSON.stringify({
      apiKeyHelper: "/tmp/llmr-claude-code-api-key-claude-code",
      env: {
        ANTHROPIC_API_BASE_URL: "http://127.0.0.1:3456",
        ANTHROPIC_BASE_URL: "http://127.0.0.1:3456",
        ANTHROPIC_MODEL: "Fusion/GLM-5.2V",
        CLAUDE_AGENT_API_BASE_URL: "http://127.0.0.1:3456"
      }
    }, null, 2)}\n`);

    const statuses = restoreInactiveGlobalProfileConfigs([
      {
        agent: "claude-code",
        enabled: true,
        env: {},
        id: "claude-code",
        model: "Fusion/GLM-5.2V",
        name: "Claude Code",
        scope: "global",
        settingsFile: "~/.claude/settings.json",
        smallFastModel: "",
        surface: "auto"
      }
    ]);

    const current = JSON.parse(readFileSync(settingsFile, "utf8"));
    assert.equal(statuses.length, 0);
    assert.equal(current.env.ANTHROPIC_MODEL, "Fusion/GLM-5.2V");
  } finally {
    if (previousHome === undefined) {
      delete process.env.HOME;
    } else {
      process.env.HOME = previousHome;
    }
    rmSync(home, { force: true, recursive: true });
  }
});

test("profile service restores global agent configs on exit", () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-global-profile-exit-"));
  try {
    const claudeFile = path.join(root, "claude", "settings.json");
    const codexFile = path.join(root, "codex", "config.toml");
    const openCodeFile = path.join(root, "opencode", "opencode.jsonc");
    const zcodeFile = path.join(root, "zcode", "cli", "config.json");
    const zcodeRoot = path.dirname(path.dirname(zcodeFile));
    const zcodeV2File = path.join(zcodeRoot, "v2", "config.json");
    const zcodeCacheFile = path.join(zcodeRoot, "v2", "bots-model-cache.v2.json");
    const files = [claudeFile, codexFile, openCodeFile, zcodeFile, zcodeV2File, zcodeCacheFile];
    const originals = new Map(files.map((file, index) => [file, `${JSON.stringify({ original: index })}\n`]));
    const latestSnapshots = new Map(files.map((file, index) => [file, `${JSON.stringify({ latest: index })}\n`]));

    for (const [file, original] of originals) {
      mkdirSync(path.dirname(file), { recursive: true });
      if (file === zcodeCacheFile) {
        writeFileSync(`${file}.llmr-original-missing`, "");
      } else {
        writeFileSync(`${file}.llmr-original`, original);
      }
      writeFileSync(`${file}.llmr-backup-2026-07-11T00-00-00-000Z`, latestSnapshots.get(file));
    }
    writeFileSync(claudeFile, `${JSON.stringify({
      apiKeyHelper: "llmr-claude-code-api-key-test",
      env: {
        ANTHROPIC_API_BASE_URL: "http://127.0.0.1:3456",
        ANTHROPIC_BASE_URL: "http://127.0.0.1:3456",
        CLAUDE_AGENT_API_BASE_URL: "http://127.0.0.1:3456"
      }
    })}\n`);
    // Without a record that says the file is as LLMR wrote it, a Codex, OpenCode or Kilo restore strips the file in place.
    const writeManaged = (file, managed) => {
      writeFileSync(file, managed);
      mkdirSync(path.dirname(codexWrittenRecordFile(file)), { recursive: true });
      writeFileSync(codexWrittenRecordFile(file), JSON.stringify({ edited: false, file: codexRecordedPath(file), sha256: createHash("sha256").update(managed).digest("hex") }));
    };
    const writeManagedCodex = () => writeManaged(codexFile, "# BEGIN LLMR managed profile\nmodel = \"test\"\n# END LLMR managed profile\n");
    const writeManagedOpenCode = (content) => writeManaged(openCodeFile, `${JSON.stringify(content)}\n`);
    // ZCode's mark is the profile key in its two config files, and the cache entry is LLMR's while v2/config.json carries it.
    const writeManagedZcode = () => {
      for (const file of [zcodeFile, zcodeV2File]) {
        writeManaged(file, `${JSON.stringify({ provider: { "llm-router": { options: { apiKey: "llmr-profile-TEST" } } } })}\n`);
      }
      writeManaged(zcodeCacheFile, `${JSON.stringify({ providers: [{ id: "llm-router" }] })}\n`);
    };
    writeManagedCodex();
    writeManagedOpenCode({
      model: "llm-router/test",
      provider: {
        "llm-router": {
          options: { headers: { "x-llmr-client": "opencode" } }
        }
      }
    });
    writeManagedZcode();

    const statuses = restoreGlobalProfileConfigsOnExit([
      {
        agent: "claude-code", enabled: true, env: {}, id: "claude", model: "test", name: "Claude",
        scope: "global", settingsFile: claudeFile, smallFastModel: "", surface: "cli"
      },
      {
        agent: "codex", configFile: codexFile, enabled: true, env: {}, id: "codex", model: "test", name: "Codex",
        providerId: "llm-router", scope: "global", surface: "cli"
      },
      {
        agent: "opencode", configFile: openCodeFile, enabled: true, env: {}, id: "opencode", model: "test", name: "OpenCode",
        providerId: "llm-router", scope: "global", surface: "auto"
      },
      {
        agent: "zcode", configFile: zcodeFile, enabled: true, env: {}, id: "zcode", model: "test", name: "ZCode",
        providerId: "llm-router", scope: "global", surface: "app"
      }
    ], { manageMarker: false });

    assert.equal(statuses.length, 4);
    assert.equal(statuses.every((status) => status.ok), true);
    for (const [file, latest] of latestSnapshots) {
      assert.equal(readFileSync(file, "utf8"), latest);
    }

    writeManagedCodex();
    writeManagedOpenCode({
      provider: { "llm-router": { options: { headers: { "x-llmr-client": "opencode" } } } }
    });
    writeManagedZcode();
    const inactiveStatuses = restoreInactiveGlobalProfileConfigs([
      {
        agent: "codex", configFile: codexFile, enabled: false, env: {}, id: "codex", model: "test", name: "Codex",
        providerId: "llm-router", scope: "llmr", surface: "cli"
      },
      {
        agent: "opencode", configFile: openCodeFile, enabled: false, env: {}, id: "opencode", model: "test", name: "OpenCode",
        providerId: "llm-router", scope: "global", surface: "auto"
      },
      {
        agent: "zcode", configFile: zcodeFile, enabled: false, env: {}, id: "zcode", model: "test", name: "ZCode",
        providerId: "llm-router", scope: "llmr", surface: "app"
      }
    ]);
    assert.equal(inactiveStatuses.filter((status) => status.client === "codex").length, 1);
    assert.equal(inactiveStatuses.filter((status) => status.client === "opencode").length, 1);
    assert.equal(inactiveStatuses.filter((status) => status.client === "zcode").length, 3);
    for (const [file, latest] of latestSnapshots) {
      if (file !== claudeFile) {
        assert.equal(readFileSync(file, "utf8"), latest);
      }
    }
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

test("profile service invalidates Claude gateway model discovery cache only when the discovery payload changes", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const profileId = "claude-model-discovery-cache";
  const settingsFile = path.join(CONFIGDIR, "profiles", profileId, "claude", "settings.json");
  const gatewayCacheFile = path.join(CONFIGDIR, "profiles", profileId, "claude", "cache", "gateway-models.json");
  const fingerprintFile = path.join(CONFIGDIR, "claude-model-discovery-fingerprint.json");
  rmSync(fingerprintFile, { force: true });

  const config = createDefaultAppConfig();
  config.Providers = [
    {
      api_base_url: "https://example.test/v1",
      api_key: "provider-key",
      models: ["alpha", "beta"],
      name: "Provider"
    }
  ];
  config.preferredProvider = "Provider";
  config.APIKEY = "llmr-claude-model-discovery-cache-test";
  config.APIKEYS = [
    {
      createdAt: "2026-01-01T00:00:00.000Z",
      id: `profile:${profileId}`,
      key: "llmr-claude-model-discovery-cache-test",
      name: "Profile: Claude Model Discovery Cache Test"
    }
  ];
  config.profile.enabled = true;
  config.profile.profiles = [
    {
      agent: "claude-code",
      availableModels: ["Provider/alpha"],
      enabled: true,
      env: {},
      id: profileId,
      model: "Provider/alpha",
      name: "Claude Code",
      scope: "llmr",
      settingsFile,
      smallFastModel: "",
      surface: "cli"
    }
  ];

  mkdirSync(path.dirname(gatewayCacheFile), { recursive: true });
  writeFileSync(gatewayCacheFile, `{"baseUrl":"http://127.0.0.1:${config.gateway.port}","fetchedAt":1,"models":[]}`);

  await applyProfileFixture(config);
  assert.equal(existsSync(gatewayCacheFile), false);

  writeFileSync(gatewayCacheFile, "{}");
  await applyProfileFixture(config);
  assert.equal(existsSync(gatewayCacheFile), true, "unchanged allowlist must not invalidate the cache");

  config.Providers[0].modelMetadata = { alpha: { contextWindow: 400000 } };
  await applyProfileFixture(config);
  assert.equal(existsSync(gatewayCacheFile), false, "model metadata change must invalidate the cache even with an unchanged allowlist");

  writeFileSync(gatewayCacheFile, "{}");
  config.profile.profiles[0].availableModels = ["Provider/alpha", "Provider/beta"];
  await applyProfileFixture(config);
  assert.equal(existsSync(gatewayCacheFile), false, "allowlist change must invalidate the cache");

  rmSync(fingerprintFile, { force: true });
});

test("profile service reports a failed model discovery cache invalidation without aborting the remaining profiles", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const profileId = "claude-model-discovery-cache-failure";
  const followingProfileId = "codex-after-claude-failure";
  const settingsFile = path.join(CONFIGDIR, "profiles", profileId, "claude", "settings.json");
  const codexConfigFile = path.join(CONFIGDIR, "profiles", followingProfileId, "codex", "config.toml");
  const fingerprintFile = path.join(CONFIGDIR, "claude-model-discovery-fingerprint.json");
  rmSync(fingerprintFile, { force: true, recursive: true });
  mkdirSync(fingerprintFile, { recursive: true });

  const config = createDefaultAppConfig();
  config.Providers = [
    {
      api_base_url: "https://example.test/v1",
      api_key: "provider-key",
      models: ["alpha"],
      name: "Provider"
    }
  ];
  config.preferredProvider = "Provider";
  config.APIKEY = "llmr-claude-model-discovery-cache-failure-test";
  config.APIKEYS = [
    {
      createdAt: "2026-01-01T00:00:00.000Z",
      id: `profile:${profileId}`,
      key: "llmr-claude-model-discovery-cache-failure-test",
      name: "Profile: Claude Model Discovery Cache Failure Test"
    }
  ];
  config.profile.enabled = true;
  config.profile.profiles = [
    {
      agent: "claude-code",
      availableModels: ["Provider/alpha"],
      enabled: true,
      env: {},
      id: profileId,
      model: "Provider/alpha",
      name: "Claude Code",
      scope: "llmr",
      settingsFile,
      smallFastModel: "",
      surface: "cli"
    },
    {
      agent: "codex",
      availableModels: ["Provider/alpha"],
      configFile: codexConfigFile,
      enabled: true,
      env: {},
      id: followingProfileId,
      model: "Provider/alpha",
      name: "Codex",
      scope: "llmr",
      smallFastModel: "",
      surface: "cli"
    }
  ];

  try {
    const result = await applyProfileFixture(config);
    const claudeStatus = result.clients.find((client) => client.client === "claude-code");
    assert.equal(claudeStatus?.ok, false, "a failed cache invalidation must be reported as a contained Claude Code error");
    assert.ok(result.clients.some((client) => client.client === "codex"), "profiles after the failing one must still be applied");
  } finally {
    rmSync(fingerprintFile, { force: true, recursive: true });
  }
});

// Profile application reads credentials from their authoritative store. Persist
// each fixture explicitly; config snapshots are no longer credential updates.
function defaultHomeClaudeFixture(id, extra = {}) {
  const profile = { agent: "claude-code", enabled: true, env: {}, id, model: "Provider/model", name: id, scope: "global", smallFastModel: "", surface: "cli", ...extra };
  const config = createDefaultAppConfig();
  config.APIKEY = `llmr-${id}`;
  config.APIKEYS = [{ createdAt: "2026-01-01T00:00:00.000Z", id: `profile:${id}`, key: `llmr-${id}`, name: id }];
  config.Providers = [{ api_base_url: "https://example.test/v1", api_key: "provider-key", models: ["model"], name: "Provider" }];
  config.profile.enabled = true;
  config.profile.profiles = [profile];
  return { config, profile };
}

function configWithProviderAndEnabledProfile(profileId) {
  const config = createDefaultAppConfig();
  config.Providers = [{ api_base_url: "https://example.test/v1", api_key: "provider-key", models: ["model"], name: "Provider" }];
  config.profile.enabled = true;
  config.profile.profiles.find((profile) => profile.id === profileId).enabled = true;
  return config;
}

async function applyProfileFixture(config, options) {
  await updatePersistedApiKeys(() => config.APIKEYS ?? []);
  return applyProfileConfig(config, options);
}

function restoreEnv(name, value) {
  if (value === undefined) {
    delete process.env[name];
    return;
  }
  process.env[name] = value;
}

function globalPiProfile(agentDir) {
  return { agent: "pi", configFile: agentDir, enabled: true, env: {}, id: "pi-global", model: "", name: "Pi", scope: "global", surface: "cli" };
}

test("a global Pi profile restores the user's models.json on release", () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-pi-release-"));
  try {
    const agentDir = path.join(root, "pi-agent");
    const piModels = path.join(agentDir, "models.json");
    mkdirSync(agentDir, { recursive: true });
    writeFileSync(piModels, `${JSON.stringify({ providers: { "my-ollama": { baseUrl: "http://localhost:11434" } } })}\n`);
    const profile = globalPiProfile(agentDir);

    writePiGatewayConfig(root, createDefaultAppConfig(), profile, "token", "default");
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(piModels, "utf8")).providers), ["my-ollama", "llm-router"]);
    restoreInactiveGlobalProfileConfigs([{ ...profile, enabled: false }]);
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(piModels, "utf8")).providers), ["my-ollama"]);

    writePiGatewayConfig(root, createDefaultAppConfig(), profile, "token", "default");
    const statuses = restoreGlobalProfileConfigsOnExit([profile], { manageMarker: false });
    assert.equal(statuses.every((status) => status.ok), true);
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(piModels, "utf8")).providers), ["my-ollama"]);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

test("a global Pi profile deletes the models.json it created", () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-pi-release-missing-"));
  try {
    const agentDir = path.join(root, "pi-agent");
    const piModels = path.join(agentDir, "models.json");
    const profile = globalPiProfile(agentDir);

    writePiGatewayConfig(root, createDefaultAppConfig(), profile, "token", "default");
    assert.equal(existsSync(piModels), true);
    restoreInactiveGlobalProfileConfigs([{ ...profile, enabled: false }]);
    assert.equal(existsSync(piModels), false);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

test("the Pi sweep leaves a models.json alone when LLMR never took it over", () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-pi-sweep-untouched-"));
  try {
    const agentDir = path.join(root, "pi-agent");
    const piModels = path.join(agentDir, "models.json");
    mkdirSync(agentDir, { recursive: true });
    const userModels = `${JSON.stringify({ providers: { "llm-router": { baseUrl: "http://localhost:9999" } } })}\n`;
    writeFileSync(piModels, userModels);
    const statuses = restoreInactiveGlobalProfileConfigs([{ ...globalPiProfile(agentDir), scope: "llmr" }]);
    assert.deepEqual(statuses.filter((status) => status.client === "pi"), []);
    assert.equal(readFileSync(piModels, "utf8"), userModels);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

const piKey = "llmr-profile-TEST";

// The fixture of the release test above, applied through the service so the global writer and its record are used.
async function withAppliedPiProfile(run, { original = true } = {}) {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-pi-takeover-"));
  try {
    const agentDir = path.join(root, "pi-agent");
    const piModels = path.join(agentDir, "models.json");
    if (original) {
      mkdirSync(agentDir, { recursive: true });
      writeFileSync(piModels, `${JSON.stringify({ providers: { "my-ollama": { baseUrl: "http://localhost:11434" } } })}\n`);
    }
    const profile = globalPiProfile(agentDir);
    const apply = (changes = {}) => {
      const next = { ...profile, ...changes };
      return applyProfileRuntimeConfig(providerJsonConfig([next]), next, piKey);
    };
    await run({ agentDir, apply, piModels, profile });
  } finally {
    rmSync(root, { force: true, recursive: true });
    rmSync(path.join(CONFIGDIR, "agent-config-state"), { force: true, recursive: true });
  }
}

function addPiProvider(piModels) {
  const models = JSON.parse(readFileSync(piModels, "utf8"));
  writeFileSync(piModels, `${JSON.stringify({ ...models, providers: { ...models.providers, added: { baseUrl: "http://localhost:1" } } }, null, 2)}\n`);
}

test("a provider added to Pi's models.json during the takeover survives the disable", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedPiProfile(async ({ agentDir, apply, piModels, profile }) => {
    assert.equal(apply().ok, true);
    addPiProvider(piModels);
    restoreInactiveGlobalProfileConfigs([{ ...profile, enabled: false }]);
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(piModels, "utf8")).providers), ["my-ollama", "added"]);
    assert.deepEqual(filesHolding(agentDir, piKey), []);
  });
});

test("a provider added to Pi's models.json during the takeover survives switching the profile off", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedPiProfile(async ({ agentDir, apply, piModels }) => {
    assert.equal(apply().ok, true);
    addPiProvider(piModels);
    assert.equal(apply({ enabled: false }).ok, true);
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(piModels, "utf8")).providers), ["my-ollama", "added"]);
    assert.deepEqual(filesHolding(agentDir, piKey), []);
  });
});

test("a Pi models.json LLM Router created keeps a provider the user added",{ skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedPiProfile(async ({ agentDir, apply, piModels, profile }) => {
    assert.equal(apply().ok, true);
    addPiProvider(piModels);
    restoreInactiveGlobalProfileConfigs([{ ...profile, enabled: false }]);
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(piModels, "utf8")).providers), ["added"]);
    assert.deepEqual(readdirSync(agentDir).filter((entry) => entry.includes(".llmr-")), []);
  }, { original: false });
});

test("a Pi models.json the user deleted during the takeover comes back from the backup an apply wrote, with their providers and no key", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedPiProfile(async ({ agentDir, apply, piModels, profile }) => {
    assert.equal(apply().ok, true);
    addPiProvider(piModels);
    assert.equal(apply({ model: "Provider/other" }).ok, true);
    rmSync(piModels);
    restoreInactiveGlobalProfileConfigs([{ ...profile, enabled: false }]);
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(piModels, "utf8")).providers), ["my-ollama", "added"]);
    assert.deepEqual(filesHolding(agentDir, piKey), []);
    assert.deepEqual(safetyCopies(piModels).filter((copy) => readFileSync(copy, "utf8").includes(piKey)), []);
  });
});

test("a Pi models.json LLM Router created and the user deleted leaves a safety copy of their providers", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedPiProfile(async ({ agentDir, apply, piModels, profile }) => {
    assert.equal(apply().ok, true);
    const applied = JSON.parse(readFileSync(piModels, "utf8"));
    writeFileSync(`${piModels}.llmr-backup-2026-01-01T00-00-00-000Z`, `${JSON.stringify({ providers: { ...applied.providers, "my-ollama": { baseUrl: "http://localhost:11434" } } }, null, 2)}\n`);
    writeFileSync(`${piModels}.llmr-backup-2026-01-02T00-00-00-000Z`, `${JSON.stringify(applied, null, 2)}\n`);
    rmSync(piModels);
    restoreInactiveGlobalProfileConfigs([{ ...profile, enabled: false }]);
    assert.deepEqual(readdirSync(agentDir).filter((entry) => entry.startsWith("models.json")), []);
    const copies = safetyCopies(piModels);
    assert.equal(copies.length, 1);
    assert.match(readFileSync(copies[0], "utf8"), /my-ollama/);
    assert.equal(readFileSync(copies[0], "utf8").includes(piKey), false);
  }, { original: false });
});

test("a switched-off Pi profile leaves the models.json an enabled Pi profile still uses", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonRoot(async (root) => {
    const agentDir = path.join(root, "pi-agent");
    mkdirSync(agentDir, { recursive: true });
    const piModels = path.join(agentDir, "models.json");
    writeFileSync(piModels, `${JSON.stringify({ providers: { "my-ollama": { baseUrl: "http://localhost:11434" } } })}\n`);
    const config = providerJsonConfig([globalPiProfile(agentDir), { ...globalPiProfile(agentDir), enabled: false, id: "pi-second", name: "Pi second" }]);
    for (const save of [1, 2]) {
      const result = await applyProfileFixture(config);
      assert.deepEqual(Object.keys(JSON.parse(readFileSync(piModels, "utf8")).providers), ["my-ollama", "llm-router"], `save ${save}`);
      assert.deepEqual(result.clients.filter((client) => client.client === "pi").map((client) => client.ok), [true], `save ${save}`);
    }
  });
});

test("a Pi switch-off says how to undo it", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonRoot(async (root) => {
    const agentDir = path.join(root, "pi-agent");
    mkdirSync(agentDir, { recursive: true });
    writeFileSync(path.join(agentDir, "models.json"), `${JSON.stringify({ providers: { "my-ollama": { baseUrl: "http://localhost:11434" } } })}\n`);
    const config = providerJsonConfig([globalPiProfile(agentDir)]);
    await applyProfileFixture(config);
    config.profile.profiles = [{ ...globalPiProfile(agentDir), enabled: false }];
    const result = await applyProfileFixture(config);
    assert.ok(result.clients.some((client) => client.client === "pi" && client.message === "Pi config was restored to what it was before LLMR. Profile is disabled. Switch it on to undo this. Pi may ask you to log in."));
  });
});

test("a quit's Pi restore does not say to switch the profile on", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonRoot(async (root) => {
    const agentDir = path.join(root, "pi-agent");
    mkdirSync(agentDir, { recursive: true });
    writeFileSync(path.join(agentDir, "models.json"), `${JSON.stringify({ providers: { "my-ollama": { baseUrl: "http://localhost:11434" } } })}\n`);
    const config = providerJsonConfig([globalPiProfile(agentDir)]);
    await applyProfileFixture(config);
    const pi = restoreGlobalProfileConfigsOnExit(config.profile.profiles, { manageMarker: false }).filter((status) => status.client === "pi");
    assert.equal(pi.length, 1);
    assert.equal(pi[0].ok, true, pi[0].message);
    assert.match(pi[0].message, /^Pi config was restored to what it was before LLMR\./);
    assert.doesNotMatch(pi[0].message, /Switch it on/);
  });
});

for (const [scope, agentDirOf] of [["global", (root) => path.join(root, "pi-agent")], ["llmr", () => path.join(CONFIGDIR, "profiles", "pi-unwritable", "pi")]]) {
  test(`opening a ${scope} Pi profile whose apply failed finds the failure`, { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
    await withProviderJsonRoot(async (root) => {
      const agentDir = agentDirOf(root);
      mkdirSync(path.join(agentDir, "models.json"), { recursive: true });
      const profile = { ...globalPiProfile(agentDir), id: "pi-unwritable", scope };
      try {
        const result = await applyProfileFixture(providerJsonConfig([profile]));
        const failure = profileApplyFailure(result, profile);
        assert.equal(failure?.client, "pi");
        assert.equal(failure.ok, false);
        assert.match(failure.message, /EISDIR/);
      } finally {
        // The quit restore in the cleanup would throw on the folder.
        rmSync(path.join(agentDir, "models.json"), { force: true, recursive: true });
        rememberProfileApplyFailures([]);
      }
    });
  });
}

function globalWorkbuddyProfile(workbuddyHome) {
  return { agent: "workbuddy", codexHome: workbuddyHome, enabled: true, env: {}, id: "workbuddy-global", model: "gpt-5-codex", name: "WorkBuddy", scope: "global", surface: "app" };
}

test("a global Workbuddy profile restores the user's models.json on release", () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-workbuddy-release-"));
  try {
    const workbuddyHome = path.join(root, ".workbuddy");
    const workbuddyModels = path.join(workbuddyHome, "models.json");
    const userModels = { models: [{ apiKey: "sk-user", id: "my-model" }] };
    mkdirSync(workbuddyHome, { recursive: true });
    writeFileSync(workbuddyModels, `${JSON.stringify(userModels)}\n`);
    const profile = globalWorkbuddyProfile(workbuddyHome);

    writeWorkbuddyModelsConfig(workbuddyHome, profile);
    assert.notDeepEqual(JSON.parse(readFileSync(workbuddyModels, "utf8")), userModels);
    restoreInactiveGlobalProfileConfigs([{ ...profile, enabled: false }]);
    assert.deepEqual(JSON.parse(readFileSync(workbuddyModels, "utf8")), userModels);

    writeWorkbuddyModelsConfig(workbuddyHome, profile);
    const statuses = restoreGlobalProfileConfigsOnExit([profile], { manageMarker: false });
    assert.equal(statuses.every((status) => status.ok), true);
    assert.deepEqual(JSON.parse(readFileSync(workbuddyModels, "utf8")), userModels);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

test("a global Workbuddy profile deletes the models.json it created", () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-workbuddy-release-missing-"));
  try {
    const workbuddyHome = path.join(root, ".workbuddy");
    const workbuddyModels = path.join(workbuddyHome, "models.json");
    const profile = globalWorkbuddyProfile(workbuddyHome);

    writeWorkbuddyModelsConfig(workbuddyHome, profile);
    assert.equal(existsSync(workbuddyModels), true);
    restoreInactiveGlobalProfileConfigs([{ ...profile, enabled: false }]);
    assert.equal(existsSync(workbuddyModels), false);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

for (const [label, makeProfile, relativeFile, managedContent, sweepWarns] of [
  ["Pi", (dir) => globalPiProfile(dir), "models.json", `${JSON.stringify({ providers: { "llm-router": { headers: { "x-llmr-client": "pi" }, models: [] } } })}\n`, false],
  ["Workbuddy", (dir) => globalWorkbuddyProfile(dir), "models.json", `${JSON.stringify({ models: [{ apiKey: "${LLMR_PROFILE_API_KEY}", id: "gpt-5-codex" }] })}\n`, true]
]) {
  test(`a global ${label} release warns but succeeds when an upgraded models.json has no backup`, () => {
    const root = mkdtempSync(path.join(os.tmpdir(), "llmr-models-no-backup-"));
    try {
      const dir = path.join(root, "home");
      const file = path.join(dir, relativeFile);
      mkdirSync(dir, { recursive: true });
      writeFileSync(file, managedContent);
      const profile = makeProfile(dir);

      const exitStatuses = restoreGlobalProfileConfigsOnExit([profile], { manageMarker: false });
      assert.equal(exitStatuses.length, 1);
      assert.equal(exitStatuses[0].ok, true);
      assert.match(exitStatuses[0].message, /backup was found/);

      const inactiveStatuses = restoreInactiveGlobalProfileConfigs([{ ...profile, enabled: false }])
        .filter((status) => status.path === file);
      assert.equal(inactiveStatuses.length, sweepWarns ? 1 : 0);
      assert.equal(inactiveStatuses.every((status) => status.ok && /backup was found/.test(status.message)), true);

      assert.equal(readFileSync(file, "utf8"), managedContent);
    } finally {
      rmSync(root, { force: true, recursive: true });
    }
  });
}

function serializedApplyFixture(root, model) {
  const settingsFile = path.join(root, ".claude", "settings.json");
  const profile = {
    agent: "claude-code",
    enabled: true,
    env: {},
    id: "default-claude-code",
    model,
    name: "Claude Code",
    scope: "global",
    settingsFile,
    smallFastModel: "",
    surface: "auto"
  };
  const config = createDefaultAppConfig();
  config.APIKEY = "llmr-profile-serialize-test";
  config.APIKEYS = [{
    createdAt: "2026-01-01T00:00:00.000Z",
    id: `profile:${profile.id}`,
    key: "llmr-profile-serialize-test",
    name: "Profile: Claude Code"
  }];
  config.Providers = [{
    api_base_url: "https://example.test/v1",
    api_key: "provider-key",
    models: ["one", "two"],
    name: "Provider"
  }];
  config.profile.enabled = true;
  config.profile.profiles = [profile];
  return { config, settingsFile };
}

test("concurrent applies land in call order", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-apply-serialize-"));
  const takeoverFile = path.join(CONFIGDIR, "global-profile-takeover.json");
  try {
    rmSync(takeoverFile, { force: true });
    const { config: first, settingsFile } = serializedApplyFixture(root, "Provider/one");
    const { config: second } = serializedApplyFixture(root, "Provider/two");
    mkdirSync(path.dirname(settingsFile), { recursive: true });
    writeFileSync(settingsFile, "{}\n");
    await Promise.all([applyProfileFixture(first), applyProfileFixture(second)]);
    assert.equal(JSON.parse(readFileSync(settingsFile, "utf8")).env.ANTHROPIC_MODEL, "Provider/two");
  } finally {
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(takeoverFile, { force: true });
    rmSync(root, { force: true, recursive: true });
  }
});

test("a rejected apply does not block the next one", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-apply-serialize-"));
  const takeoverFile = path.join(CONFIGDIR, "global-profile-takeover.json");
  try {
    rmSync(takeoverFile, { force: true });
    const { config, settingsFile } = serializedApplyFixture(root, "Provider/two");
    mkdirSync(path.dirname(settingsFile), { recursive: true });
    writeFileSync(settingsFile, "{}\n");
    await assert.rejects(applyProfileConfig(null));
    await applyProfileFixture(config);
    assert.equal(JSON.parse(readFileSync(settingsFile, "utf8")).env.ANTHROPIC_MODEL, "Provider/two");
  } finally {
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(takeoverFile, { force: true });
    rmSync(root, { force: true, recursive: true });
  }
});

const userCodexAdditions = "\n[mcp_servers.mine]\ncommand = \"my-server\"\n\n[projects.\"/tmp/x\"]\ntrust_level = \"trusted\"\n";
const llmrCodexContent = /llm-router|LLMR|llmr/;

function filesUnder(dir) {
  if (!existsSync(dir)) {
    return [];
  }
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? filesUnder(file) : [file];
  });
}

function filesHolding(dir, value) {
  return filesUnder(dir).filter((file) => readFileSync(file, "utf8").includes(value));
}

async function withAppliedDefaultProfiles(profileIds, run, beforeApply, options = {}) {
  const parseAfter = options.parseAfter ?? true;
  const runtimeHome = process.env.LLMR_INTERNAL_HOME_DIR;
  const takeoverFile = path.join(CONFIGDIR, "global-profile-takeover.json");
  const claudeDir = path.join(runtimeHome, ".claude");
  const codexDir = path.join(runtimeHome, ".codex");
  const cleanUp = async () => {
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(takeoverFile, { force: true });
    rmSync(claudeDir, { force: true, recursive: true });
    rmSync(codexDir, { force: true, recursive: true });
    rmSync(path.join(CONFIGDIR, "agent-config-state"), { force: true, recursive: true });
    // A Claude Code record outlives its restore, so the next test would start with this one's.
    rmSync(path.join(CONFIGDIR, "profiles"), { force: true, recursive: true });
    await updatePersistedApiKeys(() => []);
    await replacePersistedAppConfig(createDefaultAppConfig());
  };
  await cleanUp();
  try {
    const config = configWithProviderAndEnabledProfile(profileIds[0]);
    for (const profileId of profileIds.slice(1)) {
      config.profile.profiles.find((profile) => profile.id === profileId).enabled = true;
    }
    options.configure?.(config);
    beforeApply?.({ claudeDir, codexDir });
    await applyProfileConfig(config);
    await replacePersistedAppConfig(config);
    const tokens = Object.fromEntries((await loadPersistedApiKeys()).map((apiKey) => [apiKey.id, apiKey.key]));
    const codexConfigFile = path.join(codexDir, "config.toml");
    const codexToken = tokens["profile:default-codex"];
    if (profileIds.includes("default-codex") && options.applied !== false) {
      assert.match(codexToken ?? "", /^llmr-profile-/);
      assert.ok(readFileSync(codexConfigFile, "utf8").includes(codexToken), "the applied config.toml holds the profile's token");
      assertCodexFilesParse(codexDir);
    }
    await run({ claudeDir, codexConfigFile, codexDir, codexToken, config });
    if (parseAfter) {
      assertCodexFilesParse(codexDir, { allowNone: true });
    }
  } finally {
    await cleanUp();
  }
}

function assertCodexKeepsOnlyUserContent({ codexConfigFile, codexDir, codexToken }) {
  const restored = readFileSync(codexConfigFile, "utf8");
  assert.match(restored, /\[mcp_servers\.mine\]/);
  assert.match(restored, /trust_level/);
  assert.doesNotMatch(restored, llmrCodexContent);
  assert.deepEqual(filesHolding(codexDir, codexToken), []);
  assert.equal(existsSync(`${codexConfigFile}.llmr-original-missing`), false);
  assert.deepEqual(codexBackups(codexDir), []);
}

function codexBackups(codexDir) {
  return existsSync(codexDir) ? readdirSync(codexDir).filter((name) => name.startsWith("config.toml.llmr-backup-")) : [];
}

// A copy of the live file as an apply wrote one before LLMR stopped keeping its token in backups.
function plantTokenBackup({ codexConfigFile }, stamp = "2026-01-01T00-00-00-000Z", content = readFileSync(codexConfigFile, "utf8")) {
  writeFileSync(`${codexConfigFile}.llmr-backup-${stamp}`, content);
}

function appendUserCodexTables({ codexConfigFile }) {
  writeFileSync(codexConfigFile, `${readFileSync(codexConfigFile, "utf8")}${userCodexAdditions}`);
}

test("restoring a Codex config LLMR created removes it, its marker and every copy of the token", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, codexToken }) => {
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    assert.equal(existsSync(codexConfigFile), false);
    assert.equal(existsSync(`${codexConfigFile}.llmr-original-missing`), false);
    assert.deepEqual(filesHolding(codexDir, codexToken), []);
  });
});

test("restoring a Codex config LLMR created keeps the tables the user or Codex added", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    writeFileSync(fixture.codexConfigFile, `${readFileSync(fixture.codexConfigFile, "utf8")}${userCodexAdditions}`);
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    assertCodexKeepsOnlyUserContent(fixture);
  });
});

test("restoring a Codex config keeps a model line the user changed", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile }) => {
    const applied = readFileSync(codexConfigFile, "utf8");
    assert.match(applied, /^model = /m);
    writeFileSync(codexConfigFile, applied.replace(/^model = .*$/m, "model = \"my-own-model\""));
    await recoverGlobalAgentProfile("default-codex");
    const restored = readFileSync(codexConfigFile, "utf8");
    assert.match(restored, /^model = "my-own-model"$/m);
    assert.doesNotMatch(restored, llmrCodexContent);
  });
});

test("restoring a Codex config whose LLMR markers were deleted by hand still removes LLMR's provider", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile }) => {
    const applied = readFileSync(codexConfigFile, "utf8");
    const withoutMarkers = applied.replace(/^# (?:BEGIN|END) LLMR managed.*\n/gm, "");
    assert.notEqual(withoutMarkers, applied);
    writeFileSync(codexConfigFile, `${withoutMarkers}${userCodexAdditions}`);
    await recoverGlobalAgentProfile("default-codex");
    const restored = readFileSync(codexConfigFile, "utf8");
    assert.match(restored, /\[mcp_servers\.mine\]/);
    assert.doesNotMatch(restored, /model_providers\.llm-router|model_provider = "llm-router"|llmr-model-catalog/);
  });
});

// The record is keyed by the folder's real path, and in lower case on Windows, where two spellings name one file.
function codexRecordedPath(codexConfigFile) {
  const resolved = path.join(realpathSync(path.dirname(path.resolve(codexConfigFile))), path.basename(codexConfigFile));
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

function codexWrittenRecordFile(codexConfigFile) {
  const key = createHash("sha256").update(codexRecordedPath(codexConfigFile)).digest("hex").slice(0, 16);
  return path.join(CONFIGDIR, "agent-config-state", key, "written.json");
}

// Windows has no permission bits; Node reports 0o666 for every writable file there.
function assertPrivateFile(file, message) {
  if (process.platform !== "win32") {
    assert.equal(statSync(file).mode & 0o777, 0o600, message);
  }
}

// A restore that gave the file back leaves its mark where the record was.
function holdsCodexWrittenRecord(codexConfigFile) {
  const file = codexWrittenRecordFile(codexConfigFile);
  return existsSync(file) && "sha256" in JSON.parse(readFileSync(file, "utf8"));
}

function readCodexWrittenRecord(codexConfigFile) {
  return JSON.parse(readFileSync(codexWrittenRecordFile(codexConfigFile), "utf8"));
}

function applySecondCodexModel(config) {
  config.Providers[0].models.push("model-2");
  config.profile.profiles.find((profile) => profile.id === "default-codex").model = "Provider/model-2";
  return applyProfileConfig(config);
}

test("an apply records which Codex lines LLMR wrote, and every restore outcome clears the record", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const sha256 = (content) => createHash("sha256").update(content).digest("hex");
  const outcomes = {
    "the file is removed": { edit: () => undefined },
    "the file is stripped": { edit: appendUserCodexTables },
    "the original is written back": { edit: () => undefined, original: "model_provider = \"openai\"\n" }
  };
  for (const [name, { edit, original }] of Object.entries(outcomes)) {
    await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
      const record = readCodexWrittenRecord(fixture.codexConfigFile);
      assert.equal(record.sha256, sha256(readFileSync(fixture.codexConfigFile, "utf8")), name);
      assert.equal(record.file, codexRecordedPath(fixture.codexConfigFile), name);
      assert.equal(record.edited, false, name);
      assert.match(record.modelLine, /^model = /, name);
      edit(fixture);
      await recoverGlobalAgentProfile("default-codex");
      assert.equal(holdsCodexWrittenRecord(fixture.codexConfigFile), false, name);
    }, original === undefined ? undefined : ({ codexDir }) => {
      mkdirSync(codexDir, { recursive: true });
      writeFileSync(path.join(codexDir, "config.toml"), original);
    });
  }
});

function safetyCopies(file) {
  const stateDir = path.dirname(codexWrittenRecordFile(file));
  return filesUnder(stateDir).filter((copy) => path.basename(copy) !== "written.json");
}

test("restoring a Codex config someone else edited keeps a copy of it without the profile's token", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const edits = {
    "edited after the last apply": appendUserCodexTables,
    "edited, then applied again": async (fixture) => {
      appendUserCodexTables(fixture);
      await applySecondCodexModel(fixture.config);
    }
  };
  for (const [name, edit] of Object.entries(edits)) {
    await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
      await edit(fixture);
      const result = await recoverGlobalAgentProfile("default-codex");
      assert.equal(result.status.ok, true, result.status.message);
      assertCodexKeepsOnlyUserContent(fixture);
      const copies = safetyCopies(fixture.codexConfigFile);
      assert.equal(copies.length, 1, name);
      const copy = readFileSync(copies[0], "utf8");
      assert.match(copy, /\[mcp_servers\.mine\]/, name);
      assert.match(copy, /\[model_providers\.llm-router\]/, name);
      assert.equal(copy.includes(fixture.codexToken), false, name);
      assertPrivateFile(copies[0], name);
    });
  }
});

test("restoring an agent config nobody edited keeps no copy of it", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex", "default-claude-code"], async ({ claudeDir, codexConfigFile }) => {
    await recoverGlobalAgentProfile("default-codex");
    await recoverGlobalAgentProfile("default-claude-code");
    assert.equal(existsSync(codexConfigFile), false);
    assert.equal(existsSync(path.join(claudeDir, "settings.json")), false);
    assert.deepEqual(filesUnder(path.join(CONFIGDIR, "agent-config-state")), []);
  });
});

test("restoring a Claude Code settings file the user edited keeps a copy of it", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir }) => {
    const settingsFile = path.join(claudeDir, "settings.json");
    const applied = JSON.parse(readFileSync(settingsFile, "utf8"));
    writeFileSync(settingsFile, `${JSON.stringify({ ...applied, permissions: { allow: ["Bash(ls)"] } }, null, 2)}\n`);
    const result = await recoverGlobalAgentProfile("default-claude-code");
    assert.equal(result.status.ok, true, result.status.message);
    const restored = JSON.parse(readFileSync(settingsFile, "utf8"));
    assert.deepEqual(restored.permissions, { allow: ["Bash(ls)"] });
    assert.equal(restored.apiKeyHelper, undefined);
    const copies = safetyCopies(settingsFile);
    assert.equal(copies.length, 1);
    const copy = JSON.parse(readFileSync(copies[0], "utf8"));
    assert.deepEqual(copy.permissions, { allow: ["Bash(ls)"] });
    assert.equal(copy.apiKeyHelper, applied.apiKeyHelper);
  });
});

test("a restore gives a Claude Code record with no settings file the file it released", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir }) => {
    const stateFile = path.join(CONFIGDIR, "profiles", "default-claude-code", "claude", "settings-state.json");
    const { settingsFile: _dropped, ...legacy } = JSON.parse(readFileSync(stateFile, "utf8"));
    writeFileSync(stateFile, `${JSON.stringify(legacy, null, 2)}\n`);
    const result = await recoverGlobalAgentProfile("default-claude-code");
    assert.equal(result.status.ok, true, result.status.message);
    const state = JSON.parse(readFileSync(stateFile, "utf8"));
    assert.equal(state.restored, true);
    assert.equal(state.settingsFile, path.join(claudeDir, "settings.json"));
  });
});

test("a failed Restore original settings keeps the helper files the settings still name", { skip: !process.env.LLMR_INTERNAL_HOME_DIR || process.platform === "win32" }, async () => {
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir }) => {
    const helper = JSON.parse(readFileSync(path.join(claudeDir, "settings.json"), "utf8")).apiKeyHelper;
    assert.equal(existsSync(helper), true);
    chmodSync(claudeDir, 0o555);
    let result;
    try {
      result = await recoverGlobalAgentProfile("default-claude-code");
    } finally {
      chmodSync(claudeDir, 0o755);
    }
    assert.equal(result.status.ok, false);
    assert.equal(JSON.parse(readFileSync(path.join(claudeDir, "settings.json"), "utf8")).apiKeyHelper, helper);
    assert.equal(existsSync(helper), true);
  });
});

test("the sweep reports a Workbuddy config it cannot read and goes on", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-sweep-unreadable-"));
  try {
    const configFile = path.join(root, "config.toml");
    mkdirSync(configFile);
    const statuses = restoreInactiveGlobalProfileConfigs([
      { agent: "workbuddy", configFile, enabled: false, env: {}, id: "wb-unreadable", model: "", name: "Workbuddy", providerId: "llm-router", scope: "global", surface: "app" }
    ]);
    assert.deepEqual(statuses.map((status) => [status.client, status.ok, status.path]), [["workbuddy", false, configFile]]);
    assert.match(statuses[0].message, /EISDIR/);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

test("the sweep reports a Workbuddy models file it cannot read on that file's own path", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-sweep-unreadable-models-"));
  try {
    const configFile = path.join(root, "config.toml");
    writeFileSync(configFile, "model = \"mine\"\n");
    const modelsFile = path.join(root, "models.json");
    mkdirSync(modelsFile);
    const statuses = restoreInactiveGlobalProfileConfigs([
      { agent: "workbuddy", configFile, enabled: false, env: {}, id: "wb-unreadable-models", model: "", name: "Workbuddy", providerId: "llm-router", scope: "global", surface: "app" }
    ]);
    assert.deepEqual(statuses.map((status) => [status.client, status.ok, status.path]), [["workbuddy", false, modelsFile]]);
    assert.match(statuses[0].message, /EISDIR/);
    assert.equal(readFileSync(configFile, "utf8"), "model = \"mine\"\n");
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

test("the sweep reports a Pi config it cannot read and goes on", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-sweep-unreadable-pi-"));
  try {
    const agentDir = path.join(root, "pi-agent");
    const piModels = path.join(agentDir, "models.json");
    mkdirSync(piModels, { recursive: true });
    writeFileSync(`${piModels}.llmr-original`, "{}\n");
    const statuses = restoreInactiveGlobalProfileConfigs([{ ...globalPiProfile(agentDir), enabled: false }]);
    assert.deepEqual(statuses.map((status) => [status.client, status.ok, status.path]), [["pi", false, piModels]]);
    assert.match(statuses[0].message, /EISDIR/);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

test("a cleanup that fails after Restore original settings worked leaves the restore ok and says what failed", { skip: !process.env.LLMR_INTERNAL_HOME_DIR || process.platform === "win32" }, async () => {
  await withAppliedDefaultProfiles(["default-claude-code"], async () => {
    const binDir = path.join(CONFIGDIR, "bin");
    chmodSync(binDir, 0o555);
    let result;
    try {
      result = await recoverGlobalAgentProfile("default-claude-code");
    } finally {
      chmodSync(binDir, 0o755);
    }
    assert.equal(result.status.ok, true, result.status.message);
    assert.match(result.status.message, /^Claude Code config was removed because it did not exist before LLMR\. .*\. LLMR could not remove this profile's helper files: EACCES/);
  });
});

test("Restore original settings clears that profile's failure from the record and keeps the rest", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const other = { client: "pi", enabled: true, message: "Pi failed.", ok: false, path: "/elsewhere/models.json" };
  await withAppliedDefaultProfiles(["default-codex"], async () => {
    assert.deepEqual(latestProfileApplyFailures().map((status) => status.client), ["codex"]);
    rememberProfileApplyFailures([...latestProfileApplyFailures(), other]);
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    assert.deepEqual(latestProfileApplyFailures(), [other]);
  }, plantCodexOriginal(), { applied: false, configure: withCodexProviderId("openai") });
  rememberProfileApplyFailures([]);
});

const userProxyEnv = { CLAUDE_CODE_DISABLE_UNKNOWN_MODEL_WINDOW_ENFORCEMENT: "0", NO_PROXY: "localhost,corp.internal", no_proxy: "127.0.0.1" };
const corpUrl = "https://corp-gateway.example.test";
const userBaseUrls = { ANTHROPIC_API_BASE_URL: corpUrl, ANTHROPIC_BASE_URL: corpUrl, CLAUDE_AGENT_API_BASE_URL: corpUrl };

function plantUserClaudeSettings(user) {
  return ({ claudeDir }) => {
    mkdirSync(claudeDir, { recursive: true });
    writeFileSync(path.join(claudeDir, "settings.json"), `${JSON.stringify(user)}\n`);
  };
}

function readClaudeSettings(claudeDir) {
  return JSON.parse(readFileSync(path.join(claudeDir, "settings.json"), "utf8"));
}

async function switchClaudeCodeOff(config) {
  config.profile.profiles.find((profile) => profile.id === "default-claude-code").enabled = false;
  await replacePersistedAppConfig(config);
}

test("a restore gives back the user's own NO_PROXY hosts and compatibility value", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const user = { env: userProxyEnv };
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir }) => {
    const result = await recoverGlobalAgentProfile("default-claude-code");
    assert.equal(result.status.ok, true, result.status.message);
    assert.deepEqual(readClaudeSettings(claudeDir), user);
  }, plantUserClaudeSettings(user));
});

test("a quit gives back the user's own NO_PROXY hosts and compatibility value", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const user = { env: userProxyEnv };
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
    const statuses = restoreGlobalProfileConfigsOnExit(config.profile.profiles);
    assert.ok(statuses.every((status) => status.ok), JSON.stringify(statuses));
    assert.deepEqual(readClaudeSettings(claudeDir), user);
  }, plantUserClaudeSettings(user));
});

test("a restore of settings the user edited keeps their NO_PROXY hosts and a host they added", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir }) => {
    const applied = readClaudeSettings(claudeDir);
    const edited = { ...applied, env: { ...applied.env, NO_PROXY: `${applied.env.NO_PROXY},added.example` }, permissions: { allow: ["Bash(ls)"] } };
    writeFileSync(path.join(claudeDir, "settings.json"), `${JSON.stringify(edited, null, 2)}\n`);
    await recoverGlobalAgentProfile("default-claude-code");
    assert.deepEqual(readClaudeSettings(claudeDir), { env: { ...userProxyEnv, NO_PROXY: "localhost,corp.internal,added.example" }, permissions: { allow: ["Bash(ls)"] } });
  }, plantUserClaudeSettings({ env: userProxyEnv }));
});

test("a restore gives back three base URLs the user had set alike", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const user = { env: userBaseUrls };
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir }) => {
    const result = await recoverGlobalAgentProfile("default-claude-code");
    assert.equal(result.status.ok, true, result.status.message);
    assert.deepEqual(readClaudeSettings(claudeDir), user);
    assert.equal((await loadPersistedApiKeys()).some((apiKey) => apiKey.id === "profile:default-claude-code"), false);
  }, plantUserClaudeSettings(user));
});

test("a restore gives back the user's own base URLs beside their other settings", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const user = { env: userBaseUrls, permissions: { allow: ["Bash(ls)"] } };
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir }) => {
    await recoverGlobalAgentProfile("default-claude-code");
    assert.deepEqual(readClaudeSettings(claudeDir), user);
  }, plantUserClaudeSettings(user));
});

test("a second apply keeps the record of the user's own base URLs", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const user = { env: userBaseUrls, permissions: { allow: ["Bash(ls)"] } };
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
    config.Providers[0].models.push("model-2");
    config.profile.profiles.find((profile) => profile.id === "default-claude-code").model = "Provider/model-2";
    await applyProfileConfig(config);
    await replacePersistedAppConfig(config);
    await recoverGlobalAgentProfile("default-claude-code");
    assert.deepEqual(readClaudeSettings(claudeDir), user);
  }, plantUserClaudeSettings(user));
});

test("a restore leaves no empty env in a file that had none", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const user = { permissions: { allow: ["Bash(ls)"] } };
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir }) => {
    await recoverGlobalAgentProfile("default-claude-code");
    assert.deepEqual(readClaudeSettings(claudeDir), user);
  }, plantUserClaudeSettings(user));
});

test("a save that switches Claude Code off gives back the user's own NO_PROXY hosts", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const user = { env: userProxyEnv, permissions: { allow: ["Bash(ls)"] } };
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
    await switchClaudeCodeOff(config);
    await applyProfileConfig(config);
    assert.deepEqual(readClaudeSettings(claudeDir), user);
  }, plantUserClaudeSettings(user));
});

test("a later save and a quit leave a restored Claude Code file as the restore left it", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const user = { env: userProxyEnv, permissions: { allow: ["Bash(ls)"] } };
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
    await switchClaudeCodeOff(config);
    await applyProfileConfig(config);
    assert.deepEqual(readClaudeSettings(claudeDir), user);
    await applyProfileConfig(config);
    assert.deepEqual(readClaudeSettings(claudeDir), user);
    restoreGlobalProfileConfigsOnExit(config.profile.profiles);
    assert.deepEqual(readClaudeSettings(claudeDir), user);
    await recoverGlobalAgentProfile("default-claude-code");
    assert.deepEqual(readClaudeSettings(claudeDir), user);
  }, plantUserClaudeSettings(user));
});

test("a save after a restore keeps a model the user set since", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const user = { env: { ANTHROPIC_DEFAULT_OPUS_MODEL: "my-opus" }, permissions: { allow: ["Bash(ls)"] } };
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
    await switchClaudeCodeOff(config);
    await applyProfileConfig(config);
    assert.deepEqual(readClaudeSettings(claudeDir), user);
    const edited = { env: { ANTHROPIC_DEFAULT_OPUS_MODEL: "my-opus-2", ANTHROPIC_DEFAULT_SONNET_MODEL: "my-sonnet" }, permissions: { allow: ["Bash(ls)"] } };
    writeFileSync(path.join(claudeDir, "settings.json"), `${JSON.stringify(edited)}\n`);
    await applyProfileConfig(config);
    assert.deepEqual(readClaudeSettings(claudeDir), edited);
  }, plantUserClaudeSettings(user));
});

test("a save after a restore keeps a base URL the user deleted since", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const user = { env: { ...userBaseUrls, USER_VALUE: "kept" } };
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
    await switchClaudeCodeOff(config);
    await applyProfileConfig(config);
    assert.deepEqual(readClaudeSettings(claudeDir), user);
    writeFileSync(path.join(claudeDir, "settings.json"), `${JSON.stringify({ env: { USER_VALUE: "kept" } })}\n`);
    await applyProfileConfig(config);
    assert.deepEqual(readClaudeSettings(claudeDir), { env: { USER_VALUE: "kept" } });
  }, plantUserClaudeSettings(user));
});

test("a takeover after the user cleared their settings does not bring back what an earlier one displaced", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const user = { env: userBaseUrls };
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
    await recoverGlobalAgentProfile("default-claude-code");
    assert.deepEqual(readClaudeSettings(claudeDir), user);
    const cleared = { permissions: { allow: ["Bash(ls)"] } };
    writeFileSync(path.join(claudeDir, "settings.json"), `${JSON.stringify(cleared)}\n`);
    config.profile.profiles.find((profile) => profile.id === "default-claude-code").enabled = true;
    await replacePersistedAppConfig(config);
    await applyProfileConfig(config);
    await recoverGlobalAgentProfile("default-claude-code");
    assert.deepEqual(readClaudeSettings(claudeDir), cleared);
  }, plantUserClaudeSettings(user));
});

test("switching Claude Code off, on at a new port and off again gives back the user's settings each time", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const user = { env: { ...userProxyEnv, ...userBaseUrls }, permissions: { allow: ["Bash(ls)"] } };
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
    const profile = config.profile.profiles.find((item) => item.id === "default-claude-code");
    await switchClaudeCodeOff(config);
    await applyProfileConfig(config);
    assert.deepEqual(readClaudeSettings(claudeDir), user);
    config.gateway.port += 1;
    profile.enabled = true;
    await replacePersistedAppConfig(config);
    await applyProfileConfig(config);
    assert.equal(readClaudeSettings(claudeDir).env.ANTHROPIC_BASE_URL, `http://127.0.0.1:${config.gateway.port}`);
    await switchClaudeCodeOff(config);
    await applyProfileConfig(config);
    assert.deepEqual(readClaudeSettings(claudeDir), user);
  }, plantUserClaudeSettings(user));
});

test("a restore keeps base URLs and a compatibility value the user set while LLM Router held the file", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir }) => {
    const applied = readClaudeSettings(claudeDir);
    const edited = { ...applied, env: { ...applied.env, ...userBaseUrls, CLAUDE_CODE_DISABLE_UNKNOWN_MODEL_WINDOW_ENFORCEMENT: "0" }, permissions: { allow: ["Bash(ls)"] } };
    writeFileSync(path.join(claudeDir, "settings.json"), `${JSON.stringify(edited, null, 2)}\n`);
    await recoverGlobalAgentProfile("default-claude-code");
    assert.deepEqual(readClaudeSettings(claudeDir), { env: { ...userBaseUrls, CLAUDE_CODE_DISABLE_UNKNOWN_MODEL_WINDOW_ENFORCEMENT: "0" }, permissions: { allow: ["Bash(ls)"] } });
  });
});

test("a restore takes the gateway's own host out of the user's NO_PROXY", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const user = { env: userProxyEnv, permissions: { allow: ["Bash(ls)"] } };
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir }) => {
    assert.match(readClaudeSettings(claudeDir).env.NO_PROXY, /gateway\.example\.test/);
    await recoverGlobalAgentProfile("default-claude-code");
    assert.deepEqual(readClaudeSettings(claudeDir), user);
  }, plantUserClaudeSettings(user), { configure: (config) => { config.gateway.host = "gateway.example.test"; } });
});

test("a takeover whose record was lost is still told from the user's settings by LLM Router's helper", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const user = { permissions: { allow: ["Bash(ls)"] } };
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
    rmSync(path.join(CONFIGDIR, "profiles", "default-claude-code", "claude", "settings-state.json"));
    config.gateway.port += 1;
    await replacePersistedAppConfig(config);
    await applyProfileConfig(config);
    await recoverGlobalAgentProfile("default-claude-code");
    assert.deepEqual(readClaudeSettings(claudeDir), user);
  }, plantUserClaudeSettings(user));
});

test("a restore gives back an empty env the user had", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const user = { env: {} };
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir }) => {
    await recoverGlobalAgentProfile("default-claude-code");
    assert.deepEqual(readClaudeSettings(claudeDir), user);
  }, plantUserClaudeSettings(user));
});

test("a restore of a settings file LLM Router created leaves one the user writes there later alone", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
    await recoverGlobalAgentProfile("default-claude-code");
    assert.equal(existsSync(path.join(claudeDir, "settings.json")), false);
    const own = { env: { ANTHROPIC_BASE_URL: corpUrl, ANTHROPIC_DEFAULT_OPUS_MODEL: "my-opus", NO_PROXY: "localhost" } };
    writeFileSync(path.join(claudeDir, "settings.json"), `${JSON.stringify(own)}\n`);
    await switchClaudeCodeOff(config);
    await applyProfileConfig(config);
    assert.deepEqual(readClaudeSettings(claudeDir), own);
    config.profile.profiles.find((profile) => profile.id === "default-claude-code").enabled = true;
    await replacePersistedAppConfig(config);
    await applyProfileConfig(config);
    await switchClaudeCodeOff(config);
    await applyProfileConfig(config);
    assert.deepEqual(readClaudeSettings(claudeDir), own);
  });
});

function withCustomPathClaudeFixture(run) {
  return async () => {
    const root = mkdtempSync(path.join(os.tmpdir(), "llmr-custom-claude-"));
    const settingsFile = path.join(root, "work-claude", "settings.json");
    const globalFile = path.join(root, "work-claude", ".claude.json");
    const { config, profile } = defaultHomeClaudeFixture("custom-path-claude", { settingsFile });
    const restore = () => applyProfileConfig({ ...config, profile: { ...config.profile, profiles: [{ ...profile, enabled: false }] } });
    const copies = () => readdirSync(path.dirname(globalFile)).filter((name) => name.startsWith(".claude.json.llmr"));
    try {
      await run({ config, copies, globalFile, profile, restore, root, settingsFile });
    } finally {
      restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
      rmSync(root, { force: true, recursive: true });
    }
  };
}

test("a restore takes its cache out of a custom-path .claude.json and keeps the account", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, withCustomPathClaudeFixture(async ({ config, copies, globalFile, restore }) => {
  mkdirSync(path.dirname(globalFile), { recursive: true });
  writeFileSync(globalFile, "{\"oauthAccount\":{\"emailAddress\":\"user@example.test\"}}");
  await applyProfileFixture(config);
  assert.ok(Object.hasOwn(JSON.parse(readFileSync(globalFile, "utf8")), "autoCompactWindowsCache"));
  await restore();
  assert.deepEqual(JSON.parse(readFileSync(globalFile, "utf8")), { oauthAccount: { emailAddress: "user@example.test" } });
  assert.deepEqual(copies(), []);
}));

test("a restore removes a custom-path .claude.json that LLM Router created", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, withCustomPathClaudeFixture(async ({ config, copies, globalFile, restore }) => {
  await applyProfileFixture(config);
  assert.equal(existsSync(globalFile), true);
  await restore();
  assert.equal(existsSync(globalFile), false);
  assert.deepEqual(copies(), []);
}));

test("a restore keeps a cache value Claude Code wrote itself", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, withCustomPathClaudeFixture(async ({ config, globalFile, restore }) => {
  await applyProfileFixture(config);
  writeFileSync(globalFile, `${JSON.stringify({ ...JSON.parse(readFileSync(globalFile, "utf8")), autoCompactWindowsCache: { mine: 1 } })}\n`);
  await restore();
  assert.deepEqual(JSON.parse(readFileSync(globalFile, "utf8")).autoCompactWindowsCache, { mine: 1 });
}));

test("a restore leaves the copies beside a home-folder .claude.json alone", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const home = process.env.LLMR_INTERNAL_HOME_DIR;
  const globalFile = path.join(home, ".claude.json");
  const state = "{\"autoCompactWindowsCache\":{\"mine\":1},\"oauthAccount\":{}}\n";
  const planted = [".claude.json.llmr-original", ".claude.json.llmr-original-missing", ".claude.json.llmr-backup-2026-01-01T00-00-00-000Z"].map((name) => path.join(home, name));
  const { config, profile } = defaultHomeClaudeFixture("home-settings-copies", { settingsFile: "~/settings.json" });
  try {
    writeFileSync(globalFile, state);
    for (const file of planted) {
      writeFileSync(file, state);
    }
    await applyProfileFixture(config);
    profile.enabled = false;
    await applyProfileFixture(config);
    assert.equal(readFileSync(globalFile, "utf8"), state);
    assert.deepEqual(planted.filter((file) => !existsSync(file)), []);
  } finally {
    removeHomeSettingsFixture(home);
  }
});

test("a custom-path .claude.json that does not parse does not stop the settings restore", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, withCustomPathClaudeFixture(async ({ config, globalFile, restore, settingsFile }) => {
  mkdirSync(path.dirname(settingsFile), { recursive: true });
  writeFileSync(settingsFile, `${JSON.stringify({ permissions: { allow: ["Bash(ls)"] } })}\n`);
  await applyProfileFixture(config);
  writeFileSync(globalFile, "{ \"oauthAccount\": ");
  const result = await restore();
  assert.deepEqual(JSON.parse(readFileSync(settingsFile, "utf8")), { permissions: { allow: ["Bash(ls)"] } });
  assert.equal(readFileSync(globalFile, "utf8"), "{ \"oauthAccount\": ");
  assert.ok(result.clients.filter((status) => status.client === "claude-code").every((status) => status.ok), JSON.stringify(result.clients));
}));

test("a quit returns a status for every record when a custom-path .claude.json does not parse", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, withCustomPathClaudeFixture(async ({ config, globalFile, profile, settingsFile }) => {
  await applyProfileFixture(config);
  writeFileSync(globalFile, "{ \"oauthAccount\": ");
  const statuses = restoreGlobalProfileConfigsOnExit([profile, { ...profile, id: "second", settingsFile: path.join(path.dirname(path.dirname(settingsFile)), "other", "settings.json") }], { manageMarker: false });
  assert.equal(statuses.length, 2);
  assert.equal(existsSync(settingsFile), false);
}));

test("a later save keeps a cache value Claude Code wrote after the restore, even one equal to LLM Router's", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, withCustomPathClaudeFixture(async ({ config, globalFile, restore }) => {
  mkdirSync(path.dirname(globalFile), { recursive: true });
  writeFileSync(globalFile, "{\"oauthAccount\":{}}");
  await applyProfileFixture(config);
  const written = JSON.parse(readFileSync(globalFile, "utf8")).autoCompactWindowsCache;
  await restore();
  writeFileSync(globalFile, `${JSON.stringify({ autoCompactWindowsCache: written, oauthAccount: {} })}\n`);
  await restore();
  assert.deepEqual(JSON.parse(readFileSync(globalFile, "utf8")), { autoCompactWindowsCache: written, oauthAccount: {} });
}));

test("a restore puts back the cache value a custom-path .claude.json held before LLM Router", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, withCustomPathClaudeFixture(async ({ config, copies, globalFile, restore }) => {
  mkdirSync(path.dirname(globalFile), { recursive: true });
  writeFileSync(globalFile, `${JSON.stringify({ autoCompactWindowsCache: { mine: 1 }, oauthAccount: {} })}\n`);
  await applyProfileFixture(config);
  assert.notDeepEqual(JSON.parse(readFileSync(globalFile, "utf8")).autoCompactWindowsCache, { mine: 1 });
  await restore();
  assert.deepEqual(JSON.parse(readFileSync(globalFile, "utf8")), { autoCompactWindowsCache: { mine: 1 }, oauthAccount: {} });
  assert.deepEqual(copies(), []);
}));

const ownModelAndProxy = { env: { ANTHROPIC_DEFAULT_OPUS_MODEL: "my-opus", NO_PROXY: "corp.internal" }, permissions: { allow: ["Bash(ls)"] } };

function withoutGatewayBaseUrls(settings) {
  const env = { ...settings.env };
  delete env.ANTHROPIC_API_BASE_URL;
  delete env.ANTHROPIC_BASE_URL;
  delete env.CLAUDE_AGENT_API_BASE_URL;
  return { ...settings, env };
}

async function cleanClaudeLoginFixture() {
  restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
  rmSync(path.join(CONFIGDIR, "profiles"), { force: true, recursive: true });
  rmSync(path.join(CONFIGDIR, "global-profile-takeover.json"), { force: true });
  await updatePersistedApiKeys(() => []);
  await replacePersistedAppConfig(createDefaultAppConfig());
}

test("an apply over a takeover whose base URLs the user removed keeps the record of what the user had", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
    writeFileSync(path.join(claudeDir, "settings.json"), `${JSON.stringify(withoutGatewayBaseUrls(readClaudeSettings(claudeDir)), null, 2)}\n`);
    await applyProfileConfig(config);
    await recoverGlobalAgentProfile("default-claude-code");
    assert.deepEqual(readClaudeSettings(claudeDir), ownModelAndProxy);
  }, plantUserClaudeSettings(ownModelAndProxy));
});

test("switching Claude Code off removes LLM Router's values from a file the user took the helper and base URLs out of", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
    const { apiKeyHelper: _helper, ...applied } = readClaudeSettings(claudeDir);
    writeFileSync(path.join(claudeDir, "settings.json"), `${JSON.stringify(withoutGatewayBaseUrls(applied), null, 2)}\n`);
    await switchClaudeCodeOff(config);
    await applyProfileConfig(config);
    assert.deepEqual(readClaudeSettings(claudeDir), ownModelAndProxy);
  }, plantUserClaudeSettings(ownModelAndProxy));
});

test("switching a Claude login profile off removes LLM Router's values from a file the user took the base URLs out of", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await cleanClaudeLoginFixture();
  try {
    await withClaudeLoginProfile("login-marks-removed", async ({ apply, readSettings, switchOff: off, userSettingsFile }) => {
      await apply();
      writeFileSync(userSettingsFile, `${JSON.stringify(withoutGatewayBaseUrls(readSettings()))}\n`);
      await off();
      assert.deepEqual(readSettings(), ownModelAndProxy);
    }, { beforeApply: writeUserClaudeSettings(ownModelAndProxy) });
  } finally {
    await cleanClaudeLoginFixture();
  }
});

test("a Claude login takeover whose env block the user deleted still gives back what it displaced", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const user = { env: { ANTHROPIC_BASE_URL: corpUrl, ANTHROPIC_DEFAULT_OPUS_MODEL: "my-opus" }, permissions: { allow: ["Bash(ls)"] } };
  await cleanClaudeLoginFixture();
  try {
    await withClaudeLoginProfile("login-env-deleted", async ({ apply, readSettings, switchOff: off, userSettingsFile }) => {
      await apply();
      const { env: _env, ...withoutEnv } = readSettings();
      writeFileSync(userSettingsFile, `${JSON.stringify(withoutEnv)}\n`);
      await apply();
      await off();
      assert.deepEqual(readSettings(), user);
    }, { beforeApply: writeUserClaudeSettings(user) });
  } finally {
    await cleanClaudeLoginFixture();
  }
});

test("a Claude login takeover whose record was lost is not given back as the user's settings after a port change", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await cleanClaudeLoginFixture();
  try {
    await withClaudeLoginProfile("login-record-lost", async ({ apply, config, readSettings, switchOff: off }) => {
      await apply();
      const firstEndpoint = readSettings().env.ANTHROPIC_BASE_URL;
      rmSync(path.join(CONFIGDIR, "profiles", "login-record-lost", "claude", "settings-state.json"));
      config.gateway.port += 1;
      await apply();
      await off();
      const restored = readSettings();
      assert.equal(JSON.stringify(restored).includes(firstEndpoint), false, JSON.stringify(restored));
      assert.equal(restored.env?.ANTHROPIC_MODEL, undefined);
      assert.deepEqual(restored.permissions, { allow: ["Bash(ls)"] });
    }, { beforeApply: writeUserClaudeSettings(ownModelAndProxy) });
  } finally {
    await cleanClaudeLoginFixture();
  }
});

test("a save after a restore keeps what the user changed in a file whose own three base URLs are alike", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const user = { env: { ...userBaseUrls, ANTHROPIC_DEFAULT_OPUS_MODEL: "my-opus", NO_PROXY: "localhost,corp.internal" }, permissions: { allow: ["Bash(ls)"] } };
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
    await switchClaudeCodeOff(config);
    await applyProfileConfig(config);
    assert.deepEqual(readClaudeSettings(claudeDir), user);
    const edited = {
      env: { ...userBaseUrls, ANTHROPIC_DEFAULT_OPUS_MODEL: "my-opus-2", ANTHROPIC_DEFAULT_SONNET_MODEL: "my-sonnet", NO_PROXY: "corp.internal,127.0.0.1" },
      permissions: { allow: ["Bash(ls)"] }
    };
    writeFileSync(path.join(claudeDir, "settings.json"), `${JSON.stringify(edited)}\n`);
    const before = readdirSync(claudeDir).length;
    await applyProfileConfig(config);
    assert.deepEqual(readClaudeSettings(claudeDir), edited);
    assert.equal(readdirSync(claudeDir).length, before, "a later save makes no new copy of a file it has no business with");
  }, plantUserClaudeSettings(user));
});

test("a switched-off Claude Code profile leaves the settings file an enabled one shares, wherever it sits in the list", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const settingsFile = path.join(process.env.LLMR_INTERNAL_HOME_DIR, ".claude", "settings.json");
  for (const siblingFirst of [true, false]) {
    await cleanClaudeLoginFixture();
    try {
      const { config, profile } = defaultHomeClaudeFixture("shared-on");
      const sibling = { ...profile, enabled: false, id: "shared-off", name: "shared-off" };
      config.APIKEYS = [];
      config.profile.profiles = siblingFirst ? [sibling, profile] : [profile, sibling];
      await replacePersistedAppConfig(config);
      await applyProfileConfig(config);
      assert.equal(existsSync(settingsFile), true, `sibling first: ${siblingFirst}`);
      assert.equal(typeof JSON.parse(readFileSync(settingsFile, "utf8")).apiKeyHelper, "string", `sibling first: ${siblingFirst}`);
    } finally {
      await cleanClaudeLoginFixture();
      rmSync(path.dirname(settingsFile), { force: true, recursive: true });
    }
  }
});

test("a switched-off Claude Code profile leaves the .claude.json copies of an enabled one in the same custom folder", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-shared-custom-claude-"));
  const settingsFile = path.join(root, "work-claude", "settings.json");
  const globalFile = path.join(root, "work-claude", ".claude.json");
  const own = { autoCompactWindowsCache: { mine: 1 }, oauthAccount: { emailAddress: "user@example.test" } };
  await cleanClaudeLoginFixture();
  try {
    const { config, profile } = defaultHomeClaudeFixture("shared-custom-on", { settingsFile });
    const sibling = { ...profile, enabled: false, id: "shared-custom-off", name: "shared-custom-off" };
    config.APIKEYS = [];
    config.profile.profiles = [sibling, profile];
    mkdirSync(path.dirname(globalFile), { recursive: true });
    writeFileSync(globalFile, `${JSON.stringify(own)}\n`);
    await replacePersistedAppConfig(config);
    await applyProfileConfig(config);
    await applyProfileConfig(config);
    profile.enabled = false;
    await replacePersistedAppConfig(config);
    await applyProfileConfig(config);
    assert.deepEqual(JSON.parse(readFileSync(globalFile, "utf8")), own);
  } finally {
    await cleanClaudeLoginFixture();
    rmSync(root, { force: true, recursive: true });
  }
});

test("a switched-off Claude Code profile with its own settings file leaves the .claude.json an enabled one in the folder uses, and says so", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-shared-folder-claude-"));
  const settingsFile = path.join(root, "work-claude", "settings.json");
  const globalFile = path.join(root, "work-claude", ".claude.json");
  const own = { autoCompactWindowsCache: { mine: 1 }, oauthAccount: { emailAddress: "user@example.test" } };
  await cleanClaudeLoginFixture();
  try {
    const { config, profile } = defaultHomeClaudeFixture("folder-on", { settingsFile });
    const sibling = { ...profile, enabled: true, id: "folder-off", name: "folder-off", settingsFile: path.join(root, "work-claude", "other-settings.json") };
    config.APIKEYS = [];
    config.profile.profiles = [profile, sibling];
    mkdirSync(path.dirname(globalFile), { recursive: true });
    writeFileSync(globalFile, `${JSON.stringify(own)}\n`);
    await replacePersistedAppConfig(config);
    await applyProfileConfig(config);
    sibling.enabled = false;
    await replacePersistedAppConfig(config);
    const result = await applyProfileConfig(config);
    const siblingStatus = result.clients.find((status) => status.path === sibling.settingsFile);
    assert.match(siblingStatus?.message ?? "", /Profile "folder-on" still uses .*\.claude\.json, so LLMR left it and its copies unchanged\./, JSON.stringify(result.clients));
    profile.enabled = false;
    await replacePersistedAppConfig(config);
    await applyProfileConfig(config);
    assert.deepEqual(JSON.parse(readFileSync(globalFile, "utf8")), own);
  } finally {
    await cleanClaudeLoginFixture();
    rmSync(root, { force: true, recursive: true });
  }
});

test("a switched-off Claude Code profile leaves the .claude.json an enabled one uses when it reaches the folder through a link", { skip: process.platform === "win32" || !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-linked-folder-claude-"));
  const settingsFile = path.join(root, "work-claude", "settings.json");
  const globalFile = path.join(root, "work-claude", ".claude.json");
  const own = { autoCompactWindowsCache: { mine: 1 }, oauthAccount: { emailAddress: "user@example.test" } };
  await cleanClaudeLoginFixture();
  try {
    const { config, profile } = defaultHomeClaudeFixture("folder-on", { settingsFile });
    mkdirSync(path.dirname(globalFile), { recursive: true });
    symlinkSync(path.dirname(globalFile), path.join(root, "link"));
    const sibling = { ...profile, enabled: true, id: "folder-off", name: "folder-off", settingsFile: path.join(root, "link", "other-settings.json") };
    config.APIKEYS = [];
    config.profile.profiles = [profile, sibling];
    writeFileSync(globalFile, `${JSON.stringify(own)}\n`);
    await replacePersistedAppConfig(config);
    await applyProfileConfig(config);
    sibling.enabled = false;
    await replacePersistedAppConfig(config);
    const result = await applyProfileConfig(config);
    const siblingStatus = result.clients.find((status) => status.path === sibling.settingsFile);
    assert.match(siblingStatus?.message ?? "", /Profile "folder-on" still uses .*\.claude\.json, so LLMR left it and its copies unchanged\./, JSON.stringify(result.clients));
  } finally {
    await cleanClaudeLoginFixture();
    rmSync(root, { force: true, recursive: true });
  }
});

test("a quit logs a custom-path .claude.json it could not restore", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, withCustomPathClaudeFixture(async ({ config, globalFile, profile }) => {
  await applyProfileFixture(config);
  writeFileSync(globalFile, "{ \"oauthAccount\": ");
  const logged = [];
  const error = console.error;
  console.error = (line) => logged.push(String(line));
  try {
    restoreGlobalProfileConfigsOnExit([profile], { manageMarker: false });
  } finally {
    console.error = error;
  }
  assert.ok(logged.some((line) => line.includes(globalFile)), JSON.stringify(logged));
}));

test("a save that switches Codex off leaves the config Workbuddy reaches through a linked folder", { skip: process.platform === "win32" || !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const link = path.join(process.env.LLMR_INTERNAL_HOME_DIR ?? "", "codex-link");
  try {
    await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
      symlinkSync(fixture.codexDir, link);
      fixture.config.profile.profiles.push(globalWorkbuddyProfile(link));
      await applyProfileConfig(fixture.config);
      await replacePersistedAppConfig(fixture.config);
      await switchOff(fixture.config, "default-codex");
      await applyProfileConfig(fixture.config);
      const workbuddyKey = (await loadPersistedApiKeys()).find((apiKey) => apiKey.id === "profile:workbuddy-global")?.key;
      const content = readFileSync(fixture.codexConfigFile, "utf8");
      assert.match(content, /\[model_providers\.llm-router\]/);
      assert.ok(workbuddyKey && content.includes(workbuddyKey));
    }, undefined, { parseAfter: false });
  } finally {
    rmSync(link, { force: true });
  }
});

test("a save that switches Codex off leaves the catalog Workbuddy reads through a linked folder", { skip: process.platform === "win32" || !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const link = path.join(process.env.LLMR_INTERNAL_HOME_DIR ?? "", "codex-link");
  try {
    await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
      symlinkSync(fixture.codexDir, link);
      fixture.config.profile.profiles.find((profile) => profile.id === "default-codex").configFile = path.join(fixture.codexDir, "work.toml");
      // First, so its own apply does not write the catalog back after the Codex restore.
      fixture.config.profile.profiles.unshift(globalWorkbuddyProfile(link));
      await applyProfileConfig(fixture.config);
      await replacePersistedAppConfig(fixture.config);
      await switchOff(fixture.config, "default-codex");
      await applyProfileConfig(fixture.config);
      assert.ok(existsSync(path.join(fixture.codexDir, "llmr-model-catalog.json")));
    }, undefined, { parseAfter: false });
  } finally {
    rmSync(link, { force: true });
  }
});

test("a restore that meets a link to a folder where LLMR wrote a file says it could not remove it and leaves the folder", { skip: process.platform === "win32" || !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const folder = path.join(process.env.LLMR_INTERNAL_HOME_DIR ?? "", "catalog-folder");
  try {
    await withAppliedDefaultProfiles(["default-codex"], async ({ codexDir }) => {
      const catalog = path.join(codexDir, "llmr-model-catalog.json");
      mkdirSync(folder, { recursive: true });
      writeFileSync(path.join(folder, "keep.txt"), "mine");
      rmSync(catalog);
      symlinkSync(folder, catalog);
      const result = await recoverGlobalAgentProfile("default-codex");
      assert.equal(result.status.ok, false);
      assert.match(result.status.message, /could not finish with its own files beside it: .*directory/i);
      assert.ok(lstatSync(catalog).isSymbolicLink());
      assert.equal(readFileSync(path.join(folder, "keep.txt"), "utf8"), "mine");
    });
  } finally {
    rmSync(folder, { force: true, recursive: true });
  }
});

const wifProfile = { env: { LLMR_CLAUDE_CODE_AUTH_MODE: "wif" }, passThrough: false };
const usersOwnWifFixtureSettings = { env: { ANTHROPIC_DEFAULT_OPUS_MODEL: "my-opus", NO_PROXY: "corp.internal" }, permissions: { allow: ["Bash(ls)"] } };

test("a save after a restore keeps a model the user set since, when the profile has been deleted", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const user = { env: { ANTHROPIC_DEFAULT_OPUS_MODEL: "my-opus" }, permissions: { allow: ["Bash(ls)"] } };
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
    await switchClaudeCodeOff(config);
    await applyProfileConfig(config);
    assert.deepEqual(readClaudeSettings(claudeDir), user);
    const edited = { env: { ANTHROPIC_DEFAULT_OPUS_MODEL: "my-opus-2", ANTHROPIC_DEFAULT_SONNET_MODEL: "my-sonnet" }, permissions: { allow: ["Bash(ls)"] } };
    writeFileSync(path.join(claudeDir, "settings.json"), `${JSON.stringify(edited)}\n`);
    config.profile.profiles = config.profile.profiles.filter((profile) => profile.id !== "default-claude-code");
    await replacePersistedAppConfig(config);
    await applyProfileConfig(config);
    assert.deepEqual(readClaudeSettings(claudeDir), edited);
  }, plantUserClaudeSettings(user));
});

test("a federation-mode takeover whose record was lost is still told from the user's settings by LLM Router's rule", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await cleanClaudeLoginFixture();
  try {
    await withClaudeLoginProfile("wif-record-lost", async ({ apply, config, readSettings, switchOff: off }) => {
      await apply();
      const firstEndpoint = readSettings().env.ANTHROPIC_BASE_URL;
      rmSync(path.join(CONFIGDIR, "profiles", "wif-record-lost", "claude", "settings-state.json"));
      config.gateway.port += 1;
      await apply();
      await off();
      assert.equal(JSON.stringify(readSettings()).includes(firstEndpoint), false, JSON.stringify(readSettings()));
    }, { ...wifProfile, beforeApply: writeUserClaudeSettings(usersOwnWifFixtureSettings) });
  } finally {
    await cleanClaudeLoginFixture();
  }
});

test("a federation-mode takeover stripped down to LLM Router's rule still gives back what it displaced", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await cleanClaudeLoginFixture();
  try {
    await withClaudeLoginProfile("wif-env-stripped", async ({ apply, readSettings, switchOff: off, userSettingsFile }) => {
      await apply();
      const applied = readSettings();
      assert.equal(typeof applied.env.ANTHROPIC_FEDERATION_RULE_ID, "string");
      writeFileSync(userSettingsFile, `${JSON.stringify({ ...applied, env: { ANTHROPIC_FEDERATION_RULE_ID: applied.env.ANTHROPIC_FEDERATION_RULE_ID } })}\n`);
      await apply();
      await off();
      assert.deepEqual(readSettings(), usersOwnWifFixtureSettings);
    }, { ...wifProfile, beforeApply: writeUserClaudeSettings(usersOwnWifFixtureSettings) });
  } finally {
    await cleanClaudeLoginFixture();
  }
});

test("a save after a restore keeps a model the user set beside their own three alike base URLs", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const user = { env: userBaseUrls };
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
    await recoverGlobalAgentProfile("default-claude-code");
    assert.deepEqual(readClaudeSettings(claudeDir), user);
    const edited = { env: { ...userBaseUrls, ANTHROPIC_MODEL: "my-model" } };
    writeFileSync(path.join(claudeDir, "settings.json"), `${JSON.stringify(edited)}\n`);
    await switchClaudeCodeOff(config);
    await applyProfileConfig(config);
    assert.deepEqual(readClaudeSettings(claudeDir), edited);
  }, plantUserClaudeSettings(user));
});

test("a save after a restore does not bring back a model the user deleted beside their own three alike base URLs", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const user = { env: { ...userBaseUrls, ANTHROPIC_MODEL: "my-model" } };
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
    await recoverGlobalAgentProfile("default-claude-code");
    assert.deepEqual(readClaudeSettings(claudeDir), user);
    writeFileSync(path.join(claudeDir, "settings.json"), `${JSON.stringify({ env: userBaseUrls })}\n`);
    await switchClaudeCodeOff(config);
    await applyProfileConfig(config);
    assert.deepEqual(readClaudeSettings(claudeDir), { env: userBaseUrls });
  }, plantUserClaudeSettings(user));
});

test("a restore of settings the user edited keeps the empty env they had", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const user = { env: {} };
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir }) => {
    const applied = readClaudeSettings(claudeDir);
    writeFileSync(path.join(claudeDir, "settings.json"), `${JSON.stringify({ ...applied, permissions: { allow: ["Bash(ls)"] } })}\n`);
    await recoverGlobalAgentProfile("default-claude-code");
    assert.deepEqual(readClaudeSettings(claudeDir), { env: {}, permissions: { allow: ["Bash(ls)"] } });
  }, plantUserClaudeSettings(user));
});

test("switching a Claude login profile off keeps the empty env the user had", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withClaudeLoginProfile("login-empty-env", async ({ apply, switchOff, userSettingsFile }) => {
    await apply();
    await switchOff();
    assert.deepEqual(JSON.parse(readFileSync(userSettingsFile, "utf8")), { env: {} });
  }, { beforeApply: (file) => writeFileSync(file, "{\"env\":{}}\n") });
});

test("a restore after the user deleted their Claude Code settings keeps a copy of what the backups held", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
    const settingsFile = path.join(claudeDir, "settings.json");
    const applied = JSON.parse(readFileSync(settingsFile, "utf8"));
    writeFileSync(settingsFile, `${JSON.stringify({ ...applied, permissions: { allow: ["Bash(ls)"] } }, null, 2)}\n`);
    config.Providers[0].models.push("model-2");
    config.profile.profiles.find((profile) => profile.id === "default-claude-code").model = "Provider/model-2";
    await applyProfileConfig(config);
    await replacePersistedAppConfig(config);
    assert.equal(readdirSync(claudeDir).filter((name) => name.startsWith("settings.json.llmr-backup-")).length, 1);
    writeFileSync(`${settingsFile}.llmr-backup-9999-01-01T00-00-00-000Z`, "{ \"permissions\": ");
    rmSync(settingsFile);
    const result = await recoverGlobalAgentProfile("default-claude-code");
    assert.equal(result.status.ok, true, result.status.message);
    assert.equal(existsSync(settingsFile), false);
    assert.deepEqual(readdirSync(claudeDir).filter((name) => name.includes("llmr")), []);
    const copies = safetyCopies(settingsFile);
    assert.equal(copies.length, 1);
    const copy = JSON.parse(readFileSync(copies[0], "utf8"));
    assert.deepEqual(copy.permissions, { allow: ["Bash(ls)"] });
    assert.equal(copy.apiKeyHelper, applied.apiKeyHelper);
  });
});

test("a restore after the user deleted their Codex config copies the newest backup that holds something of theirs", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, codexToken }) => {
    const applied = readFileSync(codexConfigFile, "utf8");
    plantTokenBackup({ codexConfigFile }, "2026-01-01T00-00-00-000Z", `${applied}\n[mcp_servers.older]\ncommand = "older"\n`);
    plantTokenBackup({ codexConfigFile }, "2026-01-02T00-00-00-000Z", `${applied}\n[mcp_servers.newer]\ncommand = "newer"\n`);
    plantTokenBackup({ codexConfigFile }, "2026-01-03T00-00-00-000Z", applied);
    const backups = codexBackups(codexDir).sort().map((name) => readFileSync(path.join(codexDir, name), "utf8"));
    assert.deepEqual(backups.map((backup) => /mcp_servers\.(\w+)/.exec(backup)?.[1]), ["older", "newer", undefined]);
    rmSync(codexConfigFile);
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    assert.equal(existsSync(codexConfigFile), false);
    assert.deepEqual(codexBackups(codexDir), []);
    const copies = safetyCopies(codexConfigFile);
    assert.equal(copies.length, 1);
    const copy = readFileSync(copies[0], "utf8");
    assert.match(copy, /\[mcp_servers\.newer\]/);
    assert.match(copy, /\[model_providers\.llm-router\]/);
    assert.equal(copy.includes(codexToken), false);
  });
});

test("restoring a Claude Code settings file the user replaced with their own leaves it alone and keeps no copy", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir }) => {
    const settingsFile = path.join(claudeDir, "settings.json");
    const own = `${JSON.stringify({ permissions: { allow: ["Bash(ls)"] } }, null, 2)}\n`;
    writeFileSync(settingsFile, own);
    const result = await recoverGlobalAgentProfile("default-claude-code");
    assert.equal(result.status.ok, true, result.status.message);
    assert.equal(readFileSync(settingsFile, "utf8"), own);
    assert.deepEqual(readdirSync(claudeDir).filter((name) => name.includes("llmr")), []);
    assert.deepEqual(safetyCopies(settingsFile), []);
  });
});

test("a restore that cannot save its copy leaves the edited config as it was", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async (t) => {
  await withAppliedDefaultProfiles(["default-codex", "default-claude-code"], async (fixture) => {
    const settingsFile = path.join(fixture.claudeDir, "settings.json");
    appendUserCodexTables(fixture);
    writeFileSync(settingsFile, `${JSON.stringify({ ...JSON.parse(readFileSync(settingsFile, "utf8")), permissions: {} }, null, 2)}\n`);
    t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-21T00:00:00.000Z") });
    for (const [profileId, file] of [["default-codex", fixture.codexConfigFile], ["default-claude-code", settingsFile]]) {
      const before = readFileSync(file, "utf8");
      const copyInTheWay = path.join(path.dirname(codexWrittenRecordFile(file)), `${path.basename(file)}.llmr-backup-2026-11-21T00-00-00-000Z`);
      mkdirSync(copyInTheWay, { recursive: true });
      const result = await recoverGlobalAgentProfile(profileId).catch((error) => ({ status: { message: String(error), ok: false } }));
      assert.equal(result.status.ok, false, profileId);
      assert.match(result.status.message, /EISDIR/, profileId);
      assert.equal(readFileSync(file, "utf8"), before, profileId);
      assert.equal(existsSync(`${file}.llmr-original-missing`), true, profileId);
      rmSync(copyInTheWay, { recursive: true });
    }
    t.mock.timers.reset();
  });
});

test("a restore that cannot save its copy does not stop another agent being applied or restored", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async (t) => {
  const agents = { "claude-code": "default-claude-code", codex: "default-codex" };
  for (const [blocked, other] of [["codex", "claude-code"], ["claude-code", "codex"]]) {
    await withAppliedDefaultProfiles(["default-codex", "default-claude-code"], async (fixture) => {
      const settingsFile = path.join(fixture.claudeDir, "settings.json");
      const files = { "claude-code": settingsFile, codex: fixture.codexConfigFile };
      appendUserCodexTables(fixture);
      writeFileSync(settingsFile, `${JSON.stringify({ ...JSON.parse(readFileSync(settingsFile, "utf8")), permissions: {} }, null, 2)}\n`);
      const before = readFileSync(files[blocked], "utf8");
      t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-21T00:00:00.000Z") });
      const copyInTheWay = path.join(path.dirname(codexWrittenRecordFile(files[blocked])), `${path.basename(files[blocked])}.llmr-backup-2026-11-21T00-00-00-000Z`);
      mkdirSync(copyInTheWay, { recursive: true });
      fixture.config.profile.profiles.find((profile) => profile.id === agents[blocked]).enabled = false;
      const applied = await applyProfileConfig(fixture.config);
      assert.equal(applied.clients.some((status) => status.client === blocked && !status.ok && /EISDIR/.test(status.message)), true, JSON.stringify(applied.clients));
      assert.equal(applied.clients.some((status) => status.client === other && status.ok), true, JSON.stringify(applied.clients));
      assert.equal(readFileSync(files[blocked], "utf8"), before, blocked);
      assert.match(readFileSync(files[other], "utf8"), /llmr|llm-router/i, blocked);
      const statuses = restoreGlobalProfileConfigsOnExit(fixture.config.profile.profiles, { manageMarker: true });
      assert.equal(statuses.some((status) => !status.ok), true, JSON.stringify(statuses));
      assert.doesNotMatch(readFileSync(files[other], "utf8"), /apiKeyHelper|llm-router/, blocked);
      assert.equal(readFileSync(files[blocked], "utf8"), before, blocked);
      rmSync(copyInTheWay, { recursive: true });
      t.mock.timers.reset();
      restoreGlobalProfileConfigsOnExit(fixture.config.profile.profiles, { manageMarker: true });
      assert.doesNotMatch(readFileSync(files[blocked], "utf8"), /apiKeyHelper|llm-router/, blocked);
    });
  }
});

test("a re-apply marks the record edited once someone else has changed the Codex config", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    await applyProfileConfig(fixture.config);
    assert.equal(readCodexWrittenRecord(fixture.codexConfigFile).edited, false);
    appendUserCodexTables(fixture);
    await applyProfileConfig(fixture.config);
    assert.equal(readCodexWrittenRecord(fixture.codexConfigFile).edited, true);
    await applyProfileConfig(fixture.config);
    assert.equal(readCodexWrittenRecord(fixture.codexConfigFile).edited, true);
  });
});

test("a changed profile model reaches a Codex config after Codex dropped LLMR's comment", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    const applied = readFileSync(fixture.codexConfigFile, "utf8");
    const withoutComment = applied.replace(/^# LLMR configured model = .*\n/m, "").replace(/^# END LLMR managed profile\n/m, "");
    assert.notEqual(withoutComment, applied);
    writeFileSync(fixture.codexConfigFile, withoutComment);
    await applySecondCodexModel(fixture.config);
    assert.match(readFileSync(fixture.codexConfigFile, "utf8"), /^model = "Provider\/model-2"$/m);
  });
});

test("restoring a Codex config after Codex dropped LLMR's comment leaves no model line of LLMR's", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    const applied = readFileSync(fixture.codexConfigFile, "utf8");
    writeFileSync(fixture.codexConfigFile, applied.replace(/^# LLMR configured model = .*\n/m, "").replace(/^# END LLMR managed profile\n/m, userCodexAdditions.trimStart()));
    await recoverGlobalAgentProfile("default-codex");
    const restored = readFileSync(fixture.codexConfigFile, "utf8");
    assert.doesNotMatch(restored, /^model = /m);
    assertCodexKeepsOnlyUserContent(fixture);
  });
});

test("the user's own Codex model line comes back after the profile's model went away and back", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = "model = \"Provider/model\"\n\n[mcp_servers.mine]\ncommand = \"my-server\"\n";
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    assert.equal(readCodexWrittenRecord(fixture.codexConfigFile).modelLine, undefined);
    await applySecondCodexModel(fixture.config);
    assert.match(readCodexWrittenRecord(fixture.codexConfigFile).modelLine, /model-2/);
    fixture.config.profile.profiles.find((profile) => profile.id === "default-codex").model = "Provider/model";
    await applyProfileConfig(fixture.config);
    await replacePersistedAppConfig(fixture.config);
    await recoverGlobalAgentProfile("default-codex");
    assert.equal(readFileSync(fixture.codexConfigFile, "utf8"), original);
  }, ({ codexDir }) => {
    mkdirSync(codexDir, { recursive: true });
    writeFileSync(path.join(codexDir, "config.toml"), original);
  });
});

test("a record left over from an earlier takeover does not cost the user a Codex model line", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = "model = \"my-own\"\n\n[mcp_servers.mine]\ncommand = \"my-server\"\n";
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    assert.match(readFileSync(fixture.codexConfigFile, "utf8"), /^model = "my-own"$/m);
    assert.equal(readCodexWrittenRecord(fixture.codexConfigFile).modelLine, undefined);
    await recoverGlobalAgentProfile("default-codex");
    assert.equal(readFileSync(fixture.codexConfigFile, "utf8"), original);
  }, ({ codexDir }) => {
    const codexConfigFile = path.join(codexDir, "config.toml");
    mkdirSync(codexDir, { recursive: true });
    writeFileSync(codexConfigFile, original);
    mkdirSync(path.dirname(codexWrittenRecordFile(codexConfigFile)), { recursive: true });
    writeFileSync(codexWrittenRecordFile(codexConfigFile), JSON.stringify({ edited: false, file: codexRecordedPath(codexConfigFile), modelLine: "model = \"my-own\"", sha256: "stale" }));
  });
});

test("a Codex config from before LLMR kept a record still loses LLMR's model line on restore", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    const applied = readFileSync(fixture.codexConfigFile, "utf8");
    writeFileSync(fixture.codexConfigFile, applied.replace(/^# LLMR configured model = .*\n/m, "").replace(/^# END LLMR managed profile\n/m, userCodexAdditions.trimStart()));
    rmSync(codexWrittenRecordFile(fixture.codexConfigFile));
    await applyProfileConfig(fixture.config);
    assert.match(readCodexWrittenRecord(fixture.codexConfigFile).modelLine, /^model = /);
    await recoverGlobalAgentProfile("default-codex");
    assert.doesNotMatch(readFileSync(fixture.codexConfigFile, "utf8"), /^model = /m);
    assertCodexKeepsOnlyUserContent(fixture);
  });
});

test("a record that cannot be removed does not turn a finished restore into a failure", { skip: !process.env.LLMR_INTERNAL_HOME_DIR || process.platform === "win32" }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    const recordDir = path.dirname(codexWrittenRecordFile(fixture.codexConfigFile));
    chmodSync(recordDir, 0o500);
    try {
      const result = await recoverGlobalAgentProfile("default-codex");
      assert.equal(result.status.ok, true, result.status.message);
      assert.equal(existsSync(fixture.codexConfigFile), false);
    } finally {
      chmodSync(recordDir, 0o700);
    }
  });
});

test("a show_all_sessions line LLMR wrote before it kept a record is still removed on restore", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    fixture.config.profile.profiles.find((profile) => profile.id === "default-codex").showAllSessions = true;
    await applyProfileConfig(fixture.config);
    await replacePersistedAppConfig(fixture.config);
    rmSync(codexWrittenRecordFile(fixture.codexConfigFile));
    appendUserCodexTables(fixture);
    await applyProfileConfig(fixture.config);
    assert.match(readFileSync(fixture.codexConfigFile, "utf8"), /^show_all_sessions = true$/m);
    await recoverGlobalAgentProfile("default-codex");
    assert.doesNotMatch(readFileSync(fixture.codexConfigFile, "utf8"), /show_all_sessions/);
    assertCodexKeepsOnlyUserContent(fixture);
  });
});

test("a restore that finds no backup keeps the record of what LLMR wrote", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    rmSync(`${fixture.codexConfigFile}.llmr-original-missing`);
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, false);
    assert.match(readCodexWrittenRecord(fixture.codexConfigFile).modelLine, /^model = /);
  });
});

test("when the record cannot be written the Codex config is left as it was", { skip: !process.env.LLMR_INTERNAL_HOME_DIR || process.platform === "win32" }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    const before = readFileSync(fixture.codexConfigFile, "utf8");
    const recordDir = path.dirname(codexWrittenRecordFile(fixture.codexConfigFile));
    chmodSync(recordDir, 0o500);
    try {
      const result = await applySecondCodexModel(fixture.config);
      assert.equal(result.clients.find((client) => client.client === "codex").ok, false);
      assert.equal(readFileSync(fixture.codexConfigFile, "utf8"), before);
    } finally {
      chmodSync(recordDir, 0o700);
    }
  });
});

test("a record with a field of the wrong type is no record", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    appendUserCodexTables(fixture);
    const recordFile = codexWrittenRecordFile(fixture.codexConfigFile);
    const record = readCodexWrittenRecord(fixture.codexConfigFile);
    writeFileSync(recordFile, JSON.stringify({ ...record, edited: "no" }));
    await applyProfileConfig(fixture.config);
    assert.equal(readCodexWrittenRecord(fixture.codexConfigFile).edited, true);
    writeFileSync(recordFile, JSON.stringify({ ...record, modelLine: 5 }));
    await recoverGlobalAgentProfile("default-codex");
    assert.doesNotMatch(readFileSync(fixture.codexConfigFile, "utf8"), /^model = /m);
    assertCodexKeepsOnlyUserContent(fixture);
  });
});

test("with no record a show_all_sessions line the user added below LLMR's block stays theirs", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    const applied = readFileSync(fixture.codexConfigFile, "utf8");
    const edited = applied.replace(/^# END LLMR managed profile\n/m, "# END LLMR managed profile\nshow_all_sessions = false\n");
    assert.notEqual(edited, applied);
    writeFileSync(fixture.codexConfigFile, edited);
    rmSync(codexWrittenRecordFile(fixture.codexConfigFile));
    await applyProfileConfig(fixture.config);
    assert.equal(readCodexWrittenRecord(fixture.codexConfigFile).showAllSessionsLine, undefined);
    await recoverGlobalAgentProfile("default-codex");
    assert.equal(readFileSync(fixture.codexConfigFile, "utf8"), "show_all_sessions = false\n");
  });
});

test("a record that cannot be read is no record", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    appendUserCodexTables(fixture);
    writeFileSync(codexWrittenRecordFile(fixture.codexConfigFile), "{ not json");
    await recoverGlobalAgentProfile("default-codex");
    assertCodexKeepsOnlyUserContent(fixture);
  });
});

test("restoring a Codex config with a value the user left open still removes LLMR's provider and token", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, codexToken }) => {
    const applied = readFileSync(codexConfigFile, "utf8");
    const broken = "[mcp_servers.mine]\ncommand = \"my-server\"\ndescription = \"\"\"oops\n";
    const edited = applied.replace("# BEGIN LLMR managed Codex provider", `${broken}# BEGIN LLMR managed Codex provider`);
    assert.notEqual(edited, applied);
    writeFileSync(codexConfigFile, edited);
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    assert.equal(readFileSync(codexConfigFile, "utf8"), broken);
    assert.deepEqual(filesHolding(codexDir, codexToken), []);
  }, undefined, { parseAfter: false });
});

test("restoring a Codex config twice changes nothing the second time", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir }) => {
    writeFileSync(codexConfigFile, `${readFileSync(codexConfigFile, "utf8")}${userCodexAdditions}`);
    await recoverGlobalAgentProfile("default-codex");
    const restored = readFileSync(codexConfigFile, "utf8");
    assert.match(restored, /\[mcp_servers\.mine\]/);
    const files = filesUnder(codexDir);
    await recoverGlobalAgentProfile("default-codex");
    assert.equal(readFileSync(codexConfigFile, "utf8"), restored);
    assert.deepEqual(filesUnder(codexDir), files);
  });
});

test("switching the Codex profile off while Claude Code stays on keeps the user's Codex tables", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex", "default-claude-code"], async (fixture) => {
    writeFileSync(fixture.codexConfigFile, `${readFileSync(fixture.codexConfigFile, "utf8")}${userCodexAdditions}`);
    fixture.config.profile.profiles.find((profile) => profile.id === "default-codex").enabled = false;
    const result = await applyProfileConfig(fixture.config);
    assert.equal(result.clients.some((client) => client.client === "claude-code" && client.enabled && client.ok), true);
    assertCodexKeepsOnlyUserContent(fixture);
  });
});

test("deleting the Codex profile keeps the user's Codex tables", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex", "default-claude-code"], async (fixture) => {
    writeFileSync(fixture.codexConfigFile, `${readFileSync(fixture.codexConfigFile, "utf8")}${userCodexAdditions}`);
    fixture.config.profile.profiles = fixture.config.profile.profiles.filter((profile) => profile.id !== "default-codex");
    await applyProfileConfig(fixture.config);
    assertCodexKeepsOnlyUserContent(fixture);
  });
});

test("the sweep for a Codex profile that is no longer global keeps the user's Codex tables", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    writeFileSync(fixture.codexConfigFile, `${readFileSync(fixture.codexConfigFile, "utf8")}${userCodexAdditions}`);
    const profile = fixture.config.profile.profiles.find((item) => item.id === "default-codex");
    restoreInactiveGlobalProfileConfigs([{ ...profile, enabled: false }]);
    assertCodexKeepsOnlyUserContent(fixture);
  });
});

test("restoring a Claude Code settings file LLMR created leaves nothing named llmr beside it", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir }) => {
    const settingsFile = path.join(claudeDir, "settings.json");
    assert.match(readFileSync(settingsFile, "utf8"), /apiKeyHelper/);
    const result = await recoverGlobalAgentProfile("default-claude-code");
    assert.equal(result.status.ok, true, result.status.message);
    assert.equal(existsSync(settingsFile), false);
    assert.deepEqual(readdirSync(claudeDir).filter((name) => name.includes("llmr")), []);
  });
});

test("restoring a Claude Code settings file LLMR created does not bring back a key the user deleted", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
    const settingsFile = path.join(claudeDir, "settings.json");
    const applied = JSON.parse(readFileSync(settingsFile, "utf8"));
    writeFileSync(settingsFile, `${JSON.stringify({ ...applied, permissions: { allow: ["Bash(ls)"] } }, null, 2)}\n`);
    config.Providers[0].models.push("model-2");
    config.profile.profiles.find((profile) => profile.id === "default-claude-code").model = "Provider/model-2";
    await applyProfileConfig(config);
    await replacePersistedAppConfig(config);
    const backups = readdirSync(claudeDir).filter((name) => name.startsWith("settings.json.llmr-backup-"));
    assert.equal(backups.length, 1);
    assert.match(readFileSync(path.join(claudeDir, backups[0]), "utf8"), /permissions/);
    const { permissions, ...withoutPermissions } = JSON.parse(readFileSync(settingsFile, "utf8"));
    assert.deepEqual(permissions, { allow: ["Bash(ls)"] });
    writeFileSync(settingsFile, `${JSON.stringify(withoutPermissions, null, 2)}\n`);
    const result = await recoverGlobalAgentProfile("default-claude-code");
    assert.equal(result.status.ok, true, result.status.message);
    assert.equal(existsSync(settingsFile), false);
    assert.deepEqual(readdirSync(claudeDir).filter((name) => name.includes("llmr")), []);
  });
});

test("a stale original-missing marker does not cost the user their own Codex config", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = "model_provider = \"openai\"\n\n[mcp_servers.mine]\ncommand = \"my-server\"\n";
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile }) => {
    assert.match(readFileSync(codexConfigFile, "utf8"), /\[model_providers\.llm-router\]/);
    await recoverGlobalAgentProfile("default-codex");
    assert.equal(readFileSync(codexConfigFile, "utf8"), original);
  }, ({ codexDir }) => {
    mkdirSync(codexDir, { recursive: true });
    writeFileSync(path.join(codexDir, "config.toml"), original);
    writeFileSync(path.join(codexDir, "config.toml.llmr-original-missing"), "");
  });
});

function truncatedClaudeSettings(settingsFile) {
  const applied = readFileSync(settingsFile, "utf8");
  const truncated = applied.slice(0, Math.floor(applied.length * 0.7));
  assert.throws(() => JSON.parse(truncated));
  assert.match(truncated, /llmr-claude-code-api-key-/);
  return truncated;
}

test("a stale marker beside an old clean backup still restores the user's newest Claude Code settings", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir }) => {
    const settingsFile = path.join(claudeDir, "settings.json");
    assert.match(readFileSync(settingsFile, "utf8"), /apiKeyHelper/);
    await recoverGlobalAgentProfile("default-claude-code");
    assert.deepEqual(JSON.parse(readFileSync(settingsFile, "utf8")), { env: { ANTHROPIC_DEFAULT_OPUS_MODEL: "my-opus", NO_PROXY: "localhost,corp.internal" } });
  }, ({ claudeDir }) => {
    mkdirSync(claudeDir, { recursive: true });
    writeFileSync(path.join(claudeDir, "settings.json.llmr-original-missing"), "");
    writeFileSync(path.join(claudeDir, "settings.json.llmr-backup-2000-01-01T00-00-00-000Z"), JSON.stringify({ permissions: { allow: ["Bash(ls)"] } }));
    writeFileSync(path.join(claudeDir, "settings.json"), `${JSON.stringify({ env: { ANTHROPIC_DEFAULT_OPUS_MODEL: "my-opus", NO_PROXY: "localhost,corp.internal" } })}\n`);
  });
});

test("a truncated copy of LLMR's settings among the backups is not restored", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir }) => {
    const settingsFile = path.join(claudeDir, "settings.json");
    writeFileSync(path.join(claudeDir, "settings.json.llmr-backup-2099-01-01T00-00-00-000Z"), truncatedClaudeSettings(settingsFile));
    const result = await recoverGlobalAgentProfile("default-claude-code");
    assert.equal(result.status.ok, true, result.status.message);
    assert.equal(existsSync(settingsFile), false);
  });
});

test("a truncated copy of LLMR's settings does not displace the user's original", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = `${JSON.stringify({ permissions: { allow: ["Bash(ls)"] } })}\n`;
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir }) => {
    const settingsFile = path.join(claudeDir, "settings.json");
    const truncated = truncatedClaudeSettings(settingsFile);
    const { apiKeyHelper, env } = JSON.parse(readFileSync(settingsFile, "utf8"));
    writeFileSync(settingsFile, `${JSON.stringify({ apiKeyHelper, env }, null, 2)}\n`);
    writeFileSync(path.join(claudeDir, "settings.json.llmr-backup-2099-01-01T00-00-00-000Z"), truncated);
    await recoverGlobalAgentProfile("default-claude-code");
    assert.equal(readFileSync(settingsFile, "utf8"), original);
  }, ({ claudeDir }) => {
    mkdirSync(claudeDir, { recursive: true });
    writeFileSync(path.join(claudeDir, "settings.json"), original);
  });
});

test("a backup that does not parse is not restored whatever it holds", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = `${JSON.stringify({ permissions: { allow: ["Bash(ls)"] } })}\n`;
  for (const damaged of ["{\n  \"apiKeyH", "{ \"permissions\": "]) {
    await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir }) => {
      const settingsFile = path.join(claudeDir, "settings.json");
      const { apiKeyHelper, env } = JSON.parse(readFileSync(settingsFile, "utf8"));
      writeFileSync(settingsFile, `${JSON.stringify({ apiKeyHelper, env }, null, 2)}\n`);
      writeFileSync(path.join(claudeDir, "settings.json.llmr-backup-2099-01-01T00-00-00-000Z"), damaged);
      await recoverGlobalAgentProfile("default-claude-code");
      assert.equal(readFileSync(settingsFile, "utf8"), original);
    }, ({ claudeDir }) => {
      mkdirSync(claudeDir, { recursive: true });
      writeFileSync(path.join(claudeDir, "settings.json"), original);
    });
  }
});

test("a backup that carries one mark of a takeover is not restored when no original existed", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const marks = {
    "LLMR's helper": (applied) => ({ apiKeyHelper: applied.apiKeyHelper }),
    "one gateway key on the recorded endpoint": (applied) => ({ env: { ANTHROPIC_BASE_URL: applied.env.ANTHROPIC_BASE_URL } }),
    "LLMR's federation rule": () => ({ env: { ANTHROPIC_FEDERATION_RULE_ID: "llmr-local" } })
  };
  for (const [name, mark] of Object.entries(marks)) {
    await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir }) => {
      const settingsFile = path.join(claudeDir, "settings.json");
      const applied = JSON.parse(readFileSync(settingsFile, "utf8"));
      writeFileSync(path.join(claudeDir, "settings.json.llmr-backup-2099-01-01T00-00-00-000Z"), JSON.stringify({ permissions: { allow: ["Bash(ls)"] }, ...mark(applied) }));
      await recoverGlobalAgentProfile("default-claude-code");
      assert.equal(existsSync(settingsFile), false, name);
    });
  }
});

test("the sweep for a Claude Code profile that is gone does not restore a backup that does not parse", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = `${JSON.stringify({ permissions: { allow: ["Bash(ls)"] } })}\n`;
  const plantOriginal = ({ claudeDir }) => {
    mkdirSync(claudeDir, { recursive: true });
    writeFileSync(path.join(claudeDir, "settings.json"), original);
  };
  const managed = `${JSON.stringify({ apiKeyHelper: "/tmp/llmr-claude-code-api-key-test", env: { ANTHROPIC_API_BASE_URL: "http://127.0.0.1:3456", ANTHROPIC_BASE_URL: "http://127.0.0.1:3456", CLAUDE_AGENT_API_BASE_URL: "http://127.0.0.1:3456" } })}\n`;
  // With the profile's takeover state on disk the sweep takes the orphaned matcher.
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir }) => {
    const settingsFile = path.join(claudeDir, "settings.json");
    const { apiKeyHelper, env } = JSON.parse(readFileSync(settingsFile, "utf8"));
    writeFileSync(settingsFile, `${JSON.stringify({ apiKeyHelper, env }, null, 2)}\n`);
    writeFileSync(path.join(claudeDir, "settings.json.llmr-backup-2099-01-01T00-00-00-000Z"), "{\n  \"apiKeyH");
    restoreInactiveGlobalProfileConfigs([]);
    assert.equal(readFileSync(settingsFile, "utf8"), original);
  }, plantOriginal);
  // With no Claude Code state at all it takes the bare matcher.
  await withAppliedDefaultProfiles(["default-codex"], async ({ claudeDir }) => {
    const settingsFile = path.join(claudeDir, "settings.json");
    mkdirSync(claudeDir, { recursive: true });
    writeFileSync(`${settingsFile}.llmr-original`, original);
    writeFileSync(`${settingsFile}.llmr-backup-2099-01-01T00-00-00-000Z`, "{\n  \"apiKeyH");
    writeFileSync(settingsFile, managed);
    restoreInactiveGlobalProfileConfigs([]);
    assert.equal(readFileSync(settingsFile, "utf8"), original);
  });
});

test("with no endpoint on record a backup that points at LLMR's address is not restored", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ claudeDir }) => {
    const settingsFile = path.join(claudeDir, "settings.json");
    const endpoint = "http://127.0.0.1:3456";
    mkdirSync(claudeDir, { recursive: true });
    writeFileSync(`${settingsFile}.llmr-original-missing`, "");
    writeFileSync(`${settingsFile}.llmr-backup-2099-01-01T00-00-00-000Z`, JSON.stringify({ env: { ANTHROPIC_BASE_URL: endpoint, NO_PROXY: "127.0.0.1" }, permissions: { allow: ["Bash(ls)"] } }));
    writeFileSync(settingsFile, `${JSON.stringify({ apiKeyHelper: "/tmp/llmr-claude-code-api-key-test", env: { ANTHROPIC_API_BASE_URL: endpoint, ANTHROPIC_BASE_URL: endpoint, CLAUDE_AGENT_API_BASE_URL: endpoint } })}\n`);
    restoreInactiveGlobalProfileConfigs([]);
    assert.equal(existsSync(settingsFile), false);
  });
});

test("a backup that holds LLMR's leftover env keys does not bring them back", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir }) => {
    const settingsFile = path.join(claudeDir, "settings.json");
    const { ANTHROPIC_API_BASE_URL, ANTHROPIC_BASE_URL, CLAUDE_AGENT_API_BASE_URL, ...leftover } = JSON.parse(readFileSync(settingsFile, "utf8")).env;
    const backup = JSON.stringify({ permissions: { allow: ["Bash(ls)"] }, env: leftover });
    assert.match(backup, /CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY/);
    writeFileSync(path.join(claudeDir, "settings.json.llmr-backup-2099-01-01T00-00-00-000Z"), backup);
    await recoverGlobalAgentProfile("default-claude-code");
    assert.equal(existsSync(settingsFile) && readFileSync(settingsFile, "utf8").includes("CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY"), false);
  });
});

test("a takeover copy from before a port change is not restored", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir }) => {
    const settingsFile = path.join(claudeDir, "settings.json");
    const oldEndpoint = "http://127.0.0.1:9999";
    writeFileSync(path.join(claudeDir, "settings.json.llmr-backup-2099-01-01T00-00-00-000Z"), JSON.stringify({
      env: { ANTHROPIC_API_BASE_URL: oldEndpoint, ANTHROPIC_BASE_URL: oldEndpoint, CLAUDE_AGENT_API_BASE_URL: oldEndpoint },
      permissions: { allow: ["Bash(ls)"] }
    }));
    await recoverGlobalAgentProfile("default-claude-code");
    assert.equal(existsSync(settingsFile), false);
  });
});

test("restoring original settings revokes the profile's key", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async () => {
    await recoverGlobalAgentProfile("default-codex");
    assert.deepEqual((await loadPersistedApiKeys()).filter((apiKey) => apiKey.id === "profile:default-codex"), []);
  });
});

test("restoring an OpenCode config LLM Router created keeps no backup of it", () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-opencode-no-original-"));
  try {
    const openCodeFile = path.join(root, "opencode.jsonc");
    writeFileSync(openCodeFile, `${JSON.stringify({ model: "llm-router/test", provider: { "llm-router": { options: { headers: { "x-llmr-client": "opencode" } } } } })}\n`);
    writeFileSync(`${openCodeFile}.llmr-original-missing`, "");
    const statuses = restoreGlobalProfileConfigsOnExit([{
      agent: "opencode", configFile: openCodeFile, enabled: true, env: {}, id: "opencode", model: "test", name: "OpenCode",
      providerId: "llm-router", scope: "global", surface: "auto"
    }], { manageMarker: false });
    assert.equal(statuses.every((status) => status.ok), true);
    assert.equal(existsSync(openCodeFile), false);
    assert.equal(readdirSync(root).filter((name) => name.includes(".llmr-backup-")).length, 0);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

const providerJsonKey = "llmr-profile-TEST";
const providerJsonMcp = { mine: { command: ["my-server"], type: "local" } };
const userOpenCodeOriginal = "// my config\n{\n  \"model\": \"other/x\", // mine\n  \"theme\": \"dark\"\n}\n";

function providerJsonConfig(profiles) {
  const config = createDefaultAppConfig();
  config.Providers = [{ api_base_url: "https://example.test/v1", api_key: "provider-key", models: ["model"], name: "Provider" }];
  config.profile.enabled = true;
  config.profile.profiles = profiles;
  return config;
}

function providerJsonProfile(agent, file, extra = {}) {
  return { agent, configFile: file, enabled: true, env: {}, id: agent, model: "test", name: agent, providerId: "llm-router", scope: "global", surface: "auto", ...extra };
}

async function withProviderJsonRoot(run) {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-provider-json-"));
  try {
    await run(root);
  } finally {
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(root, { force: true, recursive: true });
    rmSync(path.join(CONFIGDIR, "agent-config-state"), { force: true, recursive: true });
    rmSync(path.join(CONFIGDIR, "global-profile-takeover.json"), { force: true });
    rmSync(path.join(CONFIGDIR, "profiles"), { force: true, recursive: true });
    await updatePersistedApiKeys(() => []);
  }
}

// One global OpenCode or Kilo profile on a config in its own temporary folder, applied and restored with a fixed key.
function withProviderJsonProfile(run, { agent = "opencode", original } = {}) {
  return withProviderJsonRoot(async (root) => {
    const file = path.join(root, `${agent}.jsonc`);
    if (original !== undefined) {
      writeFileSync(file, original);
    }
    const apply = (changes = {}) => {
      const profile = { ...providerJsonProfile(agent, file), ...changes };
      return applyProfileRuntimeConfig(providerJsonConfig([profile]), profile, providerJsonKey);
    };
    await run({ apply, file, restore: () => apply({ enabled: false }), root });
  });
}

function addProviderJsonMcp(file) {
  writeFileSync(file, `${JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), mcp: providerJsonMcp }, null, 2)}\n`);
}

const userOpenCodeEdited = { $schema: "https://opencode.ai/config.json", mcp: providerJsonMcp, model: "other/x", theme: "dark" };

for (const agent of ["opencode", "kilo"]) {
  const name = agent === "kilo" ? "a Kilo config" : "an OpenCode config LLM Router created";
  test(`${name} keeps what the user added to it`, { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
    await withProviderJsonProfile(async ({ apply, file, restore, root }) => {
      apply();
      addProviderJsonMcp(file);
      assert.equal(restore().ok, true);
      const restored = JSON.parse(readFileSync(file, "utf8"));
      assert.deepEqual(restored.mcp, providerJsonMcp);
      assert.equal(Object.hasOwn(restored, "model"), false);
      assert.equal(Object.hasOwn(restored, "small_model"), false);
      assert.equal(Object.hasOwn(restored.provider ?? {}, "llm-router"), false);
      assert.deepEqual(filesHolding(root, providerJsonKey), []);
      assert.deepEqual(readdirSync(root).filter((entry) => entry.includes(".llmr-")), []);
    }, { agent });
  });
}

test("an OpenCode config LLM Router created and nobody edited is removed", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, restore, root }) => {
    apply();
    restore();
    assert.deepEqual(readdirSync(root), []);
  });
});

test("an OpenCode config nobody edited comes back byte for byte, comments included", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore }) => {
    apply();
    restore();
    assert.equal(readFileSync(file, "utf8"), userOpenCodeOriginal);
  }, { original: userOpenCodeOriginal });
});

test("an OpenCode config nobody edited comes back byte for byte after a second apply", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore }) => {
    apply();
    apply({ model: "other-model" });
    restore();
    assert.equal(readFileSync(file, "utf8"), userOpenCodeOriginal);
  }, { original: userOpenCodeOriginal });
});

test("an OpenCode config the user edited keeps the edit and gets their own model back", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore }) => {
    apply();
    addProviderJsonMcp(file);
    restore();
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), userOpenCodeEdited);
    const copies = safetyCopies(file);
    assert.equal(copies.length, 1);
    assert.equal(readFileSync(copies[0], "utf8").includes(providerJsonKey), false);
  }, { original: userOpenCodeOriginal });
});

test("no backup of an OpenCode config holds the key after a second apply", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, root }) => {
    apply();
    apply({ model: "other-model" });
    assert.deepEqual(filesHolding(root, providerJsonKey), [file]);
  });
});

test("two restores in a row change nothing the second time", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore }) => {
    apply();
    addProviderJsonMcp(file);
    restore();
    const once = readFileSync(file, "utf8");
    const copies = safetyCopies(file).length;
    restore();
    assert.equal(readFileSync(file, "utf8"), once);
    assert.equal(safetyCopies(file).length, copies);
  });
});

test("an OpenCode config the user deleted during the takeover comes back from the backup an apply wrote, with their edit and no key", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore, root }) => {
    apply();
    addProviderJsonMcp(file);
    apply({ model: "other-model" });
    rmSync(file);
    restore();
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), userOpenCodeEdited);
    assert.deepEqual(filesHolding(root, providerJsonKey), []);
  }, { original: userOpenCodeOriginal });
});

test("an OpenCode config LLM Router created and the user deleted leaves a safety copy of the newest backup that holds their settings", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore, root }) => {
    apply();
    const applied = readFileSync(file, "utf8");
    writeFileSync(`${file}.llmr-backup-2026-01-01T00-00-00-000Z`, `${JSON.stringify({ ...JSON.parse(applied), mcp: providerJsonMcp }, null, 2)}\n`);
    writeFileSync(`${file}.llmr-backup-2026-01-02T00-00-00-000Z`, applied);
    rmSync(file);
    restore();
    assert.deepEqual(readdirSync(root), []);
    const copies = safetyCopies(file);
    assert.equal(copies.length, 1);
    const copy = readFileSync(copies[0], "utf8");
    assert.match(copy, /my-server/);
    assert.equal(copy.includes(providerJsonKey), false);
  });
});

const profileKey = async (id) => (await loadPersistedApiKeys()).find((apiKey) => apiKey.id === `profile:${id}`)?.key;

test("a switched-off Kilo profile on the file an enabled OpenCode profile uses leaves OpenCode's takeover to OpenCode", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonRoot(async (root) => {
    const file = path.join(root, "opencode.jsonc");
    const openCode = providerJsonProfile("opencode", file);
    const kilo = providerJsonProfile("kilo", file, { enabled: false });
    const config = providerJsonConfig([openCode, kilo]);
    await updatePersistedApiKeys(() => []);
    await applyProfileConfig(config);
    const key = await profileKey("opencode");
    assert.ok(readFileSync(file, "utf8").includes(key));
    assert.equal(existsSync(`${file}.llmr-original-missing`), true, "OpenCode's takeover marker is still there");
    config.profile.profiles = [{ ...openCode, enabled: false }, kilo];
    const result = await applyProfileConfig(config);
    assert.deepEqual(result.clients.filter((status) => !status.ok), []);
    assert.equal(existsSync(file), false);
    assert.deepEqual(filesHolding(root, key), []);
  });
});

test("a switched-off OpenCode profile on the file an enabled Kilo profile uses leaves Kilo's takeover to Kilo", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonRoot(async (root) => {
    const file = path.join(root, "kilo.jsonc");
    const kilo = providerJsonProfile("kilo", file);
    const openCode = providerJsonProfile("opencode", file, { enabled: false });
    const config = providerJsonConfig([kilo, openCode]);
    await applyProfileConfig(config);
    const key = await profileKey("kilo");
    assert.ok(readFileSync(file, "utf8").includes(key));
    assert.equal(existsSync(`${file}.llmr-original-missing`), true, "Kilo's takeover marker is still there");
    config.profile.profiles = [{ ...kilo, enabled: false }, openCode];
    const result = await applyProfileConfig(config);
    assert.deepEqual(result.clients.filter((status) => !status.ok), []);
    assert.equal(existsSync(file), false);
  });
});

test("an OpenCode config taken over beside a record left from an earlier takeover still comes back byte for byte", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore }) => {
    const record = codexWrittenRecordFile(file);
    mkdirSync(path.dirname(record), { recursive: true });
    writeFileSync(record, JSON.stringify({ edited: false, file: codexRecordedPath(file), sha256: "0".repeat(64) }));
    assert.equal(apply().ok, true);
    assert.equal(restore().ok, true);
    assert.equal(readFileSync(file, "utf8"), userOpenCodeOriginal);
  }, { original: userOpenCodeOriginal });
});

for (const agent of ["opencode", "kilo"]) {
  test(`a quit's status for ${agent} does not tell the person to switch the profile on, and a switch-off does`, { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
    await withProviderJsonProfile(async ({ apply, file, restore }) => {
      apply();
      const [quit] = restoreGlobalProfileConfigsOnExit([providerJsonProfile(agent, file)], { manageMarker: false });
      assert.match(quit.message, /config was removed because it did not exist before LLMR\.$/);
      apply();
      assert.match(restore().message, /Switch it on to undo this/);
    }, { agent });
  });
}

test("no backup of a Kilo config holds the key after a second apply", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, root }) => {
    apply();
    apply({ model: "other-model" });
    assert.deepEqual(filesHolding(root, providerJsonKey), [file]);
  }, { agent: "kilo" });
});

test("a switched-off OpenCode profile on the file an enabled one uses leaves the enabled profile's provider in place", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonRoot(async (root) => {
    const file = path.join(root, "opencode.jsonc");
    const config = providerJsonConfig([
      providerJsonProfile("opencode", file, { id: "on", name: "on" }),
      providerJsonProfile("opencode", file, { enabled: false, id: "off", name: "off" })
    ]);
    await applyProfileConfig(config);
    const key = await profileKey("on");
    assert.match(key ?? "", /^llmr-profile-/);
    assert.ok(existsSync(file) && readFileSync(file, "utf8").includes(key), "the enabled profile's config is still in place");
  });
});

for (const agent of ["codex", "claude-code"]) {
  test(`a ${agent} list entry that is on is taken over by the first save although a switched-off entry has the same id`, { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
    await withProviderJsonRoot(async (root) => {
      const file = path.join(root, agent === "codex" ? "config.toml" : "settings.json");
      const on = { ...providerJsonProfile(agent, file, { id: "same", name: "on" }), settingsFile: agent === "claude-code" ? file : undefined };
      const result = await applyProfileConfig(providerJsonConfig([on, { ...on, enabled: false, name: "off" }]));
      assert.deepEqual(result.clients.filter((status) => !status.ok).map((status) => status.message), []);
      assert.equal(existsSync(file) && /127\.0\.0\.1/.test(readFileSync(file, "utf8")), true, result.clients[0]?.message);
    });
  });
}

test("an OpenCode config that starts with a byte order mark keeps the user's settings through an apply and an edited restore", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore }) => {
    apply();
    assert.equal(JSON.parse(readFileSync(file, "utf8")).theme, "dark", "the apply keeps the user's settings");
    addProviderJsonMcp(file);
    restore();
    const restored = JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
    assert.equal(restored.theme, "dark");
    assert.equal(restored.model, "other/x");
    assert.deepEqual(restored.mcp, providerJsonMcp);
  }, { original: "\uFEFF{\n  \"model\": \"other/x\",\n  \"theme\": \"dark\"\n}\n" });
});

test("a save reports a locked folder of a switched-off OpenCode profile instead of throwing", { skip: !process.env.LLMR_INTERNAL_HOME_DIR || process.platform === "win32" || process.getuid?.() === 0 }, async () => {
  await withProviderJsonRoot(async (root) => {
    const dir = path.join(root, "opencode");
    const file = path.join(dir, "opencode.jsonc");
    const profile = providerJsonProfile("opencode", file);
    const config = providerJsonConfig([profile]);
    applyProfileRuntimeConfig(config, profile, providerJsonKey);
    addProviderJsonMcp(file);
    chmodSync(dir, 0o500);
    try {
      config.profile.profiles = [{ ...profile, enabled: false }];
      const result = await applyProfileConfig(config);
      assert.ok(result.clients.some((status) => status.client === "opencode" && !status.ok));
    } finally {
      chmodSync(dir, 0o700);
    }
  });
});

for (const agent of ["opencode", "kilo"]) {
  test(`a ${agent} config that did not parse when the profile was switched off is cleaned by the next save after the user repairs it`, { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
    await withProviderJsonRoot(async (root) => {
      const file = path.join(root, `${agent}.jsonc`);
      const profile = providerJsonProfile(agent, file);
      const config = providerJsonConfig([profile]);
      await applyProfileConfig(config);
      const key = await profileKey(agent);
      const repaired = `${JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), mcp: providerJsonMcp }, null, 2)}\n`;
      writeFileSync(file, repaired.replace(/\n}\n$/, ",\n}}\n"));
      config.profile.profiles = [{ ...profile, enabled: false }];
      const broken = await applyProfileConfig(config);
      assert.match(broken.clients.find((status) => status.client === agent && !status.ok)?.message ?? "", /not valid JSON/);
      assert.ok(readFileSync(file, "utf8").includes(key), "the file that does not parse is left alone");
      assert.equal(await profileKey(agent), key, "the key the file still holds keeps working");
      writeFileSync(file, repaired);
      const result = await applyProfileConfig(config);
      assert.deepEqual(result.clients.filter((status) => !status.ok).map((status) => status.message), []);
      assert.deepEqual(filesHolding(root, key), []);
      assert.deepEqual(JSON.parse(readFileSync(file, "utf8")).mcp, providerJsonMcp);
      assert.equal(await profileKey(agent), undefined);
    });
  });
}

test("a config a restore gave back is left alone by later passes although it is not a JSON object", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore }) => {
    apply();
    assert.equal(restore().ok, true);
    assert.equal(readFileSync(file, "utf8"), "[1, 2]\n");
    const again = restore();
    assert.equal(again.ok, true, again.message);
    assert.deepEqual(restoreInactiveGlobalProfileConfigs([providerJsonProfile("opencode", file, { enabled: false })]).filter((status) => !status.ok), []);
  }, { original: "[1, 2]\n" });
});

const brokenUserOpenCodeConfig = "{\n  // \"headers\": { \"x-llmr-client\": \"opencode\" }\n  \"theme\": \"dark\",,\n}\n";

for (const [name, profile] of [
  ["a switched-off OpenCode profile that was never applied", { enabled: false }],
  ["an enabled OpenCode profile scoped to LLM Router", { scope: "llmr" }]
]) {
  test(`${name} reports no failure for the user's own config that does not parse and mentions x-llmr-client`, { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
    await withProviderJsonRoot(async (root) => {
      const file = path.join(root, "opencode.jsonc");
      writeFileSync(file, brokenUserOpenCodeConfig);
      const result = await applyProfileConfig(providerJsonConfig([providerJsonProfile("opencode", file, profile)]));
      assert.deepEqual(result.clients.filter((status) => !status.ok).map((status) => status.message), []);
      assert.equal(readFileSync(file, "utf8"), brokenUserOpenCodeConfig);
    });
  });
}

test("switching off an OpenCode profile whose config the user broke after taking LLM Router's provider out reports no failure and releases the key", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonRoot(async (root) => {
    const file = path.join(root, "opencode.jsonc");
    const profile = providerJsonProfile("opencode", file);
    const config = providerJsonConfig([profile]);
    await applyProfileConfig(config);
    const broken = "{\n  \"theme\": \"dark\",,\n}\n";
    writeFileSync(file, broken);
    config.profile.profiles = [{ ...profile, enabled: false }];
    const result = await applyProfileConfig(config);
    assert.deepEqual(result.clients.filter((status) => !status.ok).map((status) => status.message), []);
    assert.equal(readFileSync(file, "utf8"), broken);
    assert.equal(await profileKey("opencode"), undefined);
  });
});

test("a restore after the profile's provider id changed still removes LLM Router's provider and its key", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonRoot(async (root) => {
    const file = path.join(root, "opencode.jsonc");
    const profile = providerJsonProfile("opencode", file, { providerId: "a" });
    const config = providerJsonConfig([profile]);
    applyProfileRuntimeConfig(config, profile, providerJsonKey);
    const off = { ...profile, enabled: false, providerId: "b" };
    const status = applyProfileRuntimeConfig(providerJsonConfig([off]), off, providerJsonKey);
    assert.equal(status.ok, true, status.message);
    assert.deepEqual(filesHolding(root, providerJsonKey), []);
  });
});

test("a provider of the user's own under LLM Router's id comes back after an edited restore", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const own = { name: "Mine", options: { baseURL: "https://example.test/v1" } };
  await withProviderJsonProfile(async ({ apply, file, restore }) => {
    apply();
    addProviderJsonMcp(file);
    restore();
    const restored = JSON.parse(readFileSync(file, "utf8"));
    assert.deepEqual(restored.provider, { "llm-router": own });
    assert.equal(restored.model, "llm-router/mine");
    assert.deepEqual(restored.mcp, providerJsonMcp);
  }, { original: `${JSON.stringify({ model: "llm-router/mine", provider: { "llm-router": own } }, null, 2)}\n` });
});

test("an OpenCode config LLM Router created and the user deleted after a second apply stays deleted", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore, root }) => {
    apply();
    addProviderJsonMcp(file);
    apply({ model: "other-model" });
    rmSync(file);
    restore();
    assert.deepEqual(readdirSync(root), []);
  });
});

test("an apply keeps no backup of an edited OpenCode config that holds nothing of the user's", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, root }) => {
    apply();
    writeFileSync(file, `${JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), model: "llm-router/other" }, null, 2)}\n`);
    apply({ model: "other-model" });
    assert.deepEqual(readdirSync(root).filter((entry) => entry.includes(".llmr-backup-")), []);
  }, { original: "{}\n" });
});

test("restoring a Codex config keeps a table Codex wrote inside LLMR's provider block", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile }) => {
    const applied = readFileSync(codexConfigFile, "utf8");
    // codex-cli 0.171.0 `codex mcp add` puts the new table above the file's last comment line.
    const edited = applied.replace(/^# END LLMR managed Codex provider$/m, "\n[mcp_servers.mine]\ncommand = \"my-server\"\n# END LLMR managed Codex provider");
    assert.notEqual(edited, applied);
    writeFileSync(codexConfigFile, edited);
    await recoverGlobalAgentProfile("default-codex");
    assert.equal(readFileSync(codexConfigFile, "utf8"), "[mcp_servers.mine]\ncommand = \"my-server\"\n");
  });
});

test("restoring a Codex config LLMR created leaves no backup from an earlier apply", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    writeFileSync(fixture.codexConfigFile, `${readFileSync(fixture.codexConfigFile, "utf8")}${userCodexAdditions}`);
    plantTokenBackup(fixture);
    assert.ok(filesHolding(fixture.codexDir, fixture.codexToken).some((file) => file.includes(".llmr-backup-")), "the apply-time backup holds the token");
    await recoverGlobalAgentProfile("default-codex");
    assertCodexKeepsOnlyUserContent(fixture);
  });
});

test("a config.toml the user deletes after a restore is not written back by the next sweep", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    appendUserCodexTables(fixture);
    plantTokenBackup(fixture);
    await recoverGlobalAgentProfile("default-codex");
    rmSync(fixture.codexConfigFile);
    const profile = fixture.config.profile.profiles.find((item) => item.id === "default-codex");
    assert.deepEqual(restoreInactiveGlobalProfileConfigs([{ ...profile, enabled: false }]), []);
    assert.equal(existsSync(fixture.codexConfigFile), false);
  });
});

test("restoring a Codex config twice does not bring back a table the user deleted", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    const applied = readFileSync(fixture.codexConfigFile, "utf8");
    appendUserCodexTables(fixture);
    plantTokenBackup(fixture);
    writeFileSync(fixture.codexConfigFile, applied);
    await recoverGlobalAgentProfile("default-codex");
    await recoverGlobalAgentProfile("default-codex");
    assert.equal(existsSync(fixture.codexConfigFile), false);
    assert.deepEqual(codexBackups(fixture.codexDir), []);
  });
});

test("restoring a Codex config removes LLMR's ToolHub and Context Archive servers", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    fixture.config.toolHub = { ...fixture.config.toolHub, enabled: true, llm: { ...fixture.config.toolHub.llm, apiKey: "resolver-key", baseUrl: "https://example.test/v1", model: "model" }, mcpServers: [{ command: "node", name: "backend", transport: "stdio" }] };
    fixture.config.contextArchive = { ...fixture.config.contextArchive, enabled: true };
    fixture.config.profile.profiles.find((profile) => profile.id === "default-codex").managedCompact = true;
    await applyProfileConfig(fixture.config);
    await replacePersistedAppConfig(fixture.config);
    const applied = readFileSync(fixture.codexConfigFile, "utf8");
    assert.match(applied, /LLMR managed ToolHub MCP/);
    assert.match(applied, /LLMR managed Context Archive MCP/);
    appendUserCodexTables(fixture);
    await recoverGlobalAgentProfile("default-codex");
    assertCodexKeepsOnlyUserContent(fixture);
  });
});

test("restoring a Codex config keeps a profiles table whose model matches LLMR's", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile }) => {
    const applied = readFileSync(codexConfigFile, "utf8");
    const configured = /# LLMR configured model = (.+)$/m.exec(applied)[1];
    writeFileSync(codexConfigFile, `${applied}\n[profiles.mine]\nmodel = ${configured}\n`);
    await recoverGlobalAgentProfile("default-codex");
    assert.match(readFileSync(codexConfigFile, "utf8"), /\[profiles\.mine\]\nmodel = /);
  });
});

test("a restored Codex config with nothing of LLMR's left is not rewritten by the next sweep", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    appendUserCodexTables(fixture);
    await recoverGlobalAgentProfile("default-codex");
    const kept = readFileSync(fixture.codexConfigFile, "utf8");
    const profile = fixture.config.profile.profiles.find((item) => item.id === "default-codex");
    assert.deepEqual(restoreInactiveGlobalProfileConfigs([{ ...profile, enabled: false }]), []);
    assert.equal(readFileSync(fixture.codexConfigFile, "utf8"), kept);
  });
});

test("restoring a Codex config removes a show_all_sessions line LLMR wrote", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    fixture.config.profile.profiles.find((profile) => profile.id === "default-codex").showAllSessions = true;
    await applyProfileConfig(fixture.config);
    await replacePersistedAppConfig(fixture.config);
    assert.match(readFileSync(fixture.codexConfigFile, "utf8"), /show_all_sessions = true/);
    await recoverGlobalAgentProfile("default-codex");
    assert.equal(existsSync(fixture.codexConfigFile), false);
  });
});

test("restoring a Codex config the user already deleted removes the leftover marker", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile }) => {
    rmSync(codexConfigFile);
    assert.equal(existsSync(`${codexConfigFile}.llmr-original-missing`), true);
    await recoverGlobalAgentProfile("default-codex");
    assert.equal(existsSync(`${codexConfigFile}.llmr-original-missing`), false);
  });
});

test("restoring a Codex config removes a model_provider line the user requoted or commented", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  for (const line of ["model_provider = 'llm-router'", "model_provider = \"llm-router\" # mine"]) {
    await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
      writeFileSync(fixture.codexConfigFile, readFileSync(fixture.codexConfigFile, "utf8").replace("model_provider = \"llm-router\"", line));
      appendUserCodexTables(fixture);
      await recoverGlobalAgentProfile("default-codex");
      assertCodexKeepsOnlyUserContent(fixture);
    });
  }
});

test("a disabled Codex profile listed after the enabled one that shares its file leaves that file alone", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    const owner = fixture.config.profile.profiles.find((profile) => profile.id === "default-codex");
    fixture.config.profile.profiles = [owner, { ...owner, enabled: false, id: "second-codex", name: "Second Codex" }];
    await applyProfileConfig(fixture.config);
    const applied = readFileSync(fixture.codexConfigFile, "utf8");
    assert.match(applied, /\[model_providers\.llm-router\]/);
    assert.match(applied, /LLMR managed Codex provider/);
    assert.equal(existsSync(`${fixture.codexConfigFile}.llmr-original-missing`), true);
  });
});

const userCodexOriginal = [
  "# my codex settings",
  "model = \"gpt-mine\"",
  "model_provider = \"openai\"",
  "model_catalog_json = \"/tmp/my-catalog.json\"",
  "show_all_sessions = true",
  "",
  "[profiles.llm-router]",
  "model = \"profile-model\"",
  "",
  "[projects.\"/tmp/own\"]",
  "trust_level = \"untrusted\"",
  ""
].join("\n");
const llmrCodexWrites = /LLMR|llmr-model-catalog|model_providers\.llm-router|model_provider = "llm-router"|Provider\/model/;

const tripleDouble = "\"".repeat(3);
const tripleSingle = "'".repeat(3);
const awkwardProfileTables = {
  "plain keys": { existing: "sandbox_mode = \"read-only\"\n", moved: "sandbox_mode = \"workspace-write\"\n" },
  "a nested array": { existing: "sandbox_mode = \"read-only\"\n", moved: "x = [\n  [1, 2],\n]\ny = 3\n" },
  "a bracket line in a literal string": { existing: "k = 0\n", moved: `notes = ${tripleSingle}\n[not]\n${tripleSingle}\nk = 1\n` },
  "a value that spans lines on both sides": { existing: `notes = ${tripleDouble}\nsandbox_mode = "inside"\n${tripleDouble}\n`, moved: `notes = ${tripleDouble}\nmodel = "inside too"\n${tripleDouble}\n` },
  "a quoted key": { existing: "\"sandbox_mode\" = \"read-only\"\n", moved: "sandbox_mode = \"workspace-write\"\n" },
  "a dotted key against an inline table": { existing: "a.b = 1\n", moved: "a = { c = 2 }\n" },
  "a key that names a table in the profile file": { existing: "sandbox_mode = \"read-only\"\n\n[sandbox_workspace_write]\nnetwork_access = false\n", moved: "sandbox_workspace_write = { network_access = true }\n" }
};

function countOf(text, part) {
  return text.split(part).length - 1;
}

function plantCodexOriginal(content = userCodexOriginal) {
  return ({ codexDir }) => {
    mkdirSync(codexDir, { recursive: true });
    writeFileSync(path.join(codexDir, "config.toml"), content);
  };
}

test("a profile table in the user's own Codex config comes back whole after an edited restore", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  for (const [name, { moved }] of Object.entries(awkwardProfileTables)) {
    const original = `model_provider = "openai"\n\n[profiles.llm-router]\n${moved}\n[projects."/tmp/own"]\ntrust_level = "untrusted"\n`;
    await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
      writeFileSync(fixture.codexConfigFile, `${readFileSync(fixture.codexConfigFile, "utf8")}\n[mcp_servers.x]\ncommand = "x"\n`);
      const result = await recoverGlobalAgentProfile("default-codex");
      assert.equal(result.status.ok, true, name);
      const restored = readFileSync(fixture.codexConfigFile, "utf8");
      assert.equal(countOf(restored, `[profiles.llm-router]\n${moved}`), 1, `${name}: ${restored}`);
      assert.match(restored, /\[mcp_servers\.x\]/, name);
    }, plantCodexOriginal(original));
  }
});

const multiLineModel = `model = ${tripleDouble}\ngpt-mine\n${tripleDouble}\n`;
test("a root key whose value spans lines survives an apply and comes back whole", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  for (const eol of ["\n", "\r\n"]) {
    const original = `${multiLineModel}model_provider = "openai"\n`.replaceAll("\n", eol);
    await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
      writeFileSync(fixture.codexConfigFile, `${readFileSync(fixture.codexConfigFile, "utf8")}${eol}[mcp_servers.x]${eol}command = "x"${eol}`);
      await recoverGlobalAgentProfile("default-codex");
      const restored = readFileSync(fixture.codexConfigFile, "utf8");
      // Without its last line end, which the writer gives as a line feed in its root block.
      assert.equal(countOf(restored, multiLineModel.trimEnd().replaceAll("\n", eol)), 1, restored);
      assert.equal(countOf(restored, "model_provider = \"openai\""), 1, restored);
    }, plantCodexOriginal(original));
  }
});

test("a quoted root key in the user's Codex config is the same key to LLM Router", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = "\"model_provider\" = \"openai\"\n\"model\" = \"gpt-mine\"\n";
  for (const edit of [false, true]) {
    await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
      if (edit) {
        appendUserCodexTables(fixture);
      }
      await recoverGlobalAgentProfile("default-codex");
      const restored = readFileSync(fixture.codexConfigFile, "utf8");
      assertHoldsEveryLine(restored, original);
      assert.doesNotMatch(restored, llmrCodexWrites);
      if (!edit) {
        assert.equal(restored, original);
      }
    }, plantCodexOriginal(original));
  }
});

test("a marker line inside one of the user's strings does not make their Codex config LLM Router's", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = `model_provider = "openai"\nnotes = ${tripleDouble}\n# BEGIN LLMR managed profile\nkeep me\n${tripleDouble}\n`;
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    assert.equal(readFileSync(`${fixture.codexConfigFile}.llmr-original`, "utf8"), original);
    assert.equal(countOf(readFileSync(fixture.codexConfigFile, "utf8"), "# BEGIN LLMR managed profile\n"), 2);
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    assert.equal(readFileSync(fixture.codexConfigFile, "utf8"), original);
    assert.deepEqual(filesHolding(fixture.codexDir, fixture.codexToken), []);
  }, plantCodexOriginal(original));
});

test("a run of blank lines inside one of the user's strings is kept by an apply and an edited restore", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const notes = `notes = ${tripleDouble}\na\n\n\n\nb\n${tripleDouble}`;
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    assert.equal(countOf(readFileSync(fixture.codexConfigFile, "utf8"), notes), 1);
    appendUserCodexTables(fixture);
    await recoverGlobalAgentProfile("default-codex");
    assert.equal(countOf(readFileSync(fixture.codexConfigFile, "utf8"), notes), 1);
  }, plantCodexOriginal(`model_provider = "openai"\n${notes}\n`));
});

test("a comment below the user's profile table is not copied by an apply and an edited restore", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = "model_provider = \"openai\"\n\n[profiles.llm-router]\nmodel = \"x\"\n\n# about projects\n[projects.\"/tmp\"]\ntrust_level = \"trusted\"\n";
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    for (let cycle = 1; cycle <= 3; cycle += 1) {
      if (cycle > 1) {
        await applyProfileConfig(fixture.config);
      }
      writeFileSync(fixture.codexConfigFile, `${readFileSync(fixture.codexConfigFile, "utf8")}\n[mcp_servers.cycle${cycle}]\ncommand = "x"\n`);
      await recoverGlobalAgentProfile("default-codex");
      const restored = readFileSync(fixture.codexConfigFile, "utf8");
      assert.equal(countOf(restored, "# about projects"), 1, `${cycle}: ${restored}`);
      assertCodexFilesParse(fixture.codexDir, { allowNone: true });
    }
  }, plantCodexOriginal(original));
});

test("an array of tables under the profile's name is not the user's profile table", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = "model_provider = \"openai\"\n\n[[profiles.llm-router]]\nmodel = \"aot\"\n[profiles.llm-router.sub]\nx = 1\n";
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    appendUserCodexTables(fixture);
    await recoverGlobalAgentProfile("default-codex");
    const restored = readFileSync(fixture.codexConfigFile, "utf8");
    assert.equal(countOf(restored, "[[profiles.llm-router]]\nmodel = \"aot\"\n[profiles.llm-router.sub]\nx = 1\n"), 1, restored);
  }, plantCodexOriginal(original));
});

test("a setting added to LLMR's Codex profile file is not returned beside an array of tables of the profile's name", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = "model_provider = \"openai\"\n\n[[profiles.llm-router]]\nmodel = \"aot\"\n";
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir }) => {
    const profileFile = path.join(codexDir, "llm-router.config.toml");
    writeFileSync(profileFile, `${readFileSync(profileFile, "utf8")}foo = 1\n`);
    await recoverGlobalAgentProfile("default-codex");
    assert.doesNotMatch(readFileSync(codexConfigFile, "utf8"), /^\[profiles\.llm-router\]$/m);
  }, plantCodexOriginal(original));
});

test("an edit to a value that spans lines in LLMR's Codex profile file is kept as a copy", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = "model_provider = \"openai\"\n\n[profiles.llm-router]\nx = [\n  1,\n]\n";
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexDir }) => {
    const profileFile = path.join(codexDir, "llm-router.config.toml");
    const profile = readFileSync(profileFile, "utf8");
    assert.equal(countOf(profile, "x = [\n  1,\n]"), 1, profile);
    writeFileSync(profileFile, profile.replace("  1,\n", "  2,\n"));
    await recoverGlobalAgentProfile("default-codex");
    const copies = safetyCopies(profileFile);
    assert.equal(copies.length, 1);
    assert.match(readFileSync(copies[0], "utf8"), /^ {2}2,$/m);
  }, plantCodexOriginal(original));
});

test("a run of blank lines inside a string of a moved profile table comes into the profile file whole", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const notes = `notes = ${tripleDouble}\na\n\n\n\nb\n${tripleDouble}`;
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, config }) => {
    writeFileSync(codexConfigFile, `${readFileSync(codexConfigFile, "utf8")}\n[profiles.llm-router]\n${notes}\n`);
    await applyProfileConfig(config);
    assert.equal(countOf(readFileSync(path.join(codexDir, "llm-router.config.toml"), "utf8"), notes), 1);
  });
});

test("a Codex config the user replaced, with LLMR's header only as text in a string, is left as they wrote it", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const replaced = `notes = ${tripleDouble}\n[model_providers.llm-router]\n${tripleDouble}\n`;
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    writeFileSync(fixture.codexConfigFile, replaced);
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    assert.equal(readFileSync(fixture.codexConfigFile, "utf8"), replaced);
    assert.deepEqual(safetyCopies(fixture.codexConfigFile), []);
  }, plantCodexOriginal("model_provider = \"openai\"\n"));
});

test("an apply backs up a Codex config of the user's that differs from the saved original, as it is", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const comments = "# just a note\n";
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    const backups = codexBackups(fixture.codexDir);
    assert.equal(backups.length, 1);
    assert.equal(readFileSync(path.join(fixture.codexDir, backups[0]), "utf8"), comments);
    await recoverGlobalAgentProfile("default-codex");
    assert.equal(readFileSync(fixture.codexConfigFile, "utf8"), comments);
  }, ({ codexDir }) => {
    mkdirSync(codexDir, { recursive: true });
    writeFileSync(path.join(codexDir, "config.toml.llmr-original"), "model = \"old\"\n");
    writeFileSync(path.join(codexDir, "config.toml"), comments);
  });
});

function filesBesideCodexConfigHolding({ codexConfigFile, codexDir, codexToken }) {
  return filesHolding(codexDir, codexToken).filter((file) => file !== codexConfigFile);
}

function assertHoldsEveryLine(content, expected) {
  const lines = content.split("\n");
  for (const line of expected.split("\n").filter(Boolean)) {
    assert.equal(lines.filter((item) => item === line).length, 1, `${line}\n---\n${content}`);
  }
}

test("a Codex config edited while LLMR had it keeps the edit and gets back the user's own root lines and profile table", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    writeFileSync(fixture.codexConfigFile, `${readFileSync(fixture.codexConfigFile, "utf8")}\n[mcp_servers.x]\ncommand = "x"\n`);
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    const restored = readFileSync(fixture.codexConfigFile, "utf8");
    assertHoldsEveryLine(restored, `${userCodexOriginal}[mcp_servers.x]\ncommand = "x"\n`);
    assert.match(restored, /\[profiles\.llm-router\]\nmodel = "profile-model"\n/);
    assert.doesNotMatch(restored, llmrCodexWrites);
    assert.deepEqual(filesHolding(fixture.codexDir, fixture.codexToken), []);
    const copies = safetyCopies(fixture.codexConfigFile);
    assert.equal(copies.length, 1);
    assert.match(readFileSync(copies[0], "utf8"), /\[mcp_servers\.x\]/);
    assert.equal(holdsCodexWrittenRecord(fixture.codexConfigFile), false);
  }, plantCodexOriginal());
});

test("a Codex config nobody touched while LLMR had it comes back byte for byte, also after a second apply", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  for (const reapply of [false, true]) {
    await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
      if (reapply) {
        await applySecondCodexModel(fixture.config);
        await replacePersistedAppConfig(fixture.config);
      }
      const result = await recoverGlobalAgentProfile("default-codex");
      assert.equal(result.status.ok, true, result.status.message);
      assert.equal(readFileSync(fixture.codexConfigFile, "utf8"), userCodexOriginal, String(reapply));
      assert.deepEqual(filesHolding(fixture.codexDir, fixture.codexToken), [], String(reapply));
      assert.deepEqual(safetyCopies(fixture.codexConfigFile), [], String(reapply));
    }, plantCodexOriginal());
  }
});

test("the user's own Codex model line is back after the profile's model changed and the user added a table", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    await applySecondCodexModel(fixture.config);
    await replacePersistedAppConfig(fixture.config);
    assert.match(readFileSync(fixture.codexConfigFile, "utf8"), /^model = "Provider\/model-2"$/m);
    appendUserCodexTables(fixture);
    await recoverGlobalAgentProfile("default-codex");
    const restored = readFileSync(fixture.codexConfigFile, "utf8");
    assertHoldsEveryLine(restored, userCodexOriginal);
    assert.match(restored, /\[mcp_servers\.mine\]/);
    assert.doesNotMatch(restored, llmrCodexWrites);
  }, plantCodexOriginal());
});

test("no file beside a Codex config holds the profile's token after a second apply", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  for (const original of [userCodexOriginal, undefined]) {
    for (const edit of [() => undefined, appendUserCodexTables]) {
      await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
        edit(fixture);
        await applySecondCodexModel(fixture.config);
        assert.ok(readFileSync(fixture.codexConfigFile, "utf8").includes(fixture.codexToken));
        assert.deepEqual(filesBesideCodexConfigHolding(fixture), []);
      }, original === undefined ? undefined : plantCodexOriginal(original));
    }
  }
});

const usersProviderKey = "my-own-secret";
const usersHeaderValue = "my-own-header-value";
const usersProviderOriginal = [
  "model_provider = \"llm-router\"",
  "",
  "[model_providers.llm-router]",
  "name = \"Mine\"",
  "base_url = \"https://mine.example.test/v1\"",
  `experimental_bearer_token = "${usersProviderKey}"`,
  "",
  "[model_providers.llm-router.http_headers]",
  `X-Mine = "${usersHeaderValue}"`,
  ""
].join("\n");

test("a user's own provider table under LLM Router's id, key included, is on disk at every step and comes back byte for byte", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  for (const reapply of [false, true]) {
    await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
      const original = `${fixture.codexConfigFile}.llmr-original`;
      assert.equal(readFileSync(original, "utf8"), usersProviderOriginal, "the original is saved as the user wrote it");
      const applied = readFileSync(fixture.codexConfigFile, "utf8");
      assert.equal(countOf(applied, "[model_providers.llm-router]"), 1);
      assert.equal(applied.includes(usersProviderKey), false, "LLM Router's table replaced the user's in the live file");
      assert.equal(applied.includes("[model_providers.llm-router.http_headers]"), false, "the user's child table is not attached to LLM Router's provider");
      assert.deepEqual(filesHolding(fixture.codexDir, usersProviderKey), [original]);
      assert.deepEqual(filesHolding(fixture.codexDir, usersHeaderValue), [original]);
      if (reapply) {
        await applySecondCodexModel(fixture.config);
        await replacePersistedAppConfig(fixture.config);
        assert.deepEqual(filesHolding(fixture.codexDir, usersProviderKey), [original]);
        assert.deepEqual(filesBesideCodexConfigHolding(fixture), []);
      }
      const result = await recoverGlobalAgentProfile("default-codex");
      assert.equal(result.status.ok, true, result.status.message);
      assert.equal(readFileSync(fixture.codexConfigFile, "utf8"), usersProviderOriginal, String(reapply));
      assert.deepEqual(filesHolding(fixture.codexDir, fixture.codexToken), [], String(reapply));
    }, plantCodexOriginal(usersProviderOriginal));
  }
});

test("a user's own provider table comes back once, with their key, after they edited the file while LLM Router had it", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    appendUserCodexTables(fixture);
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    const restored = readFileSync(fixture.codexConfigFile, "utf8");
    assertHoldsEveryLine(restored, usersProviderOriginal);
    assert.match(restored, /\[mcp_servers\.mine\]/);
    assert.deepEqual(filesHolding(fixture.codexDir, fixture.codexToken), []);
    assert.equal(restored.includes("llmr-model-catalog"), false);
  }, plantCodexOriginal(usersProviderOriginal));
});

test("a comment below a user's own provider table comes back once after an edited restore", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  for (const eol of ["\n", "\r\n"]) {
    const original = `${usersProviderOriginal}\n# about my servers\n[mcp_servers.keep]\ncommand = "keep"\n`.replaceAll("\n", eol);
    await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
      appendUserCodexTables(fixture);
      const result = await recoverGlobalAgentProfile("default-codex");
      assert.equal(result.status.ok, true, result.status.message);
      const restored = readFileSync(fixture.codexConfigFile, "utf8");
      assert.equal(countOf(restored, "# about my servers"), 1, restored);
      assert.equal(countOf(restored, "[model_providers.llm-router.http_headers]"), 1, restored);
    }, plantCodexOriginal(original));
  }
});

test("a model_provider line the user points at their own provider table after a restore stays through a later apply", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = usersProviderOriginal.replace("model_provider = \"llm-router\"", "model_provider = \"openai\"");
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    assert.equal(readFileSync(fixture.codexConfigFile, "utf8"), original);
    const pointed = original.replace("model_provider = \"openai\"", "model_provider = \"llm-router\"");
    writeFileSync(fixture.codexConfigFile, pointed);
    const codex = fixture.config.profile.profiles.find((profile) => profile.id === "default-codex");
    codex.enabled = false;
    fixture.config.profile.profiles.find((profile) => profile.id === "default-claude-code").enabled = true;
    await applyProfileConfig(fixture.config);
    assert.equal(readFileSync(fixture.codexConfigFile, "utf8"), pointed);
  }, plantCodexOriginal(original));
});

test("a restore removes the profile's token from a Codex config whose own value was left open", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    const applied = readFileSync(fixture.codexConfigFile, "utf8");
    assert.ok(applied.includes(fixture.codexToken));
    writeFileSync(fixture.codexConfigFile, applied.replace("# BEGIN LLMR managed Codex provider", "[tui]\nbanner = \"\"\"\n[model_providers.llm-router]\n\"\"\"\n# BEGIN LLMR managed Codex provider"));
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    assert.deepEqual(filesHolding(fixture.codexDir, fixture.codexToken), []);
  }, plantCodexOriginal("model_catalog_json = [\"/my/a.json\"\napproval_policy = \"never\"\n"), { applied: false, parseAfter: false });
});

test("a saved Codex original holds no profile token from an earlier takeover", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const oldToken = "llmr-profile-oldtokenvalue";
  const original = [
    "model_provider = \"openai\"",
    "",
    "# BEGIN LLMR managed ToolHub MCP",
    "[mcp_servers.llmr-toolhub]",
    "command = \"node\"",
    "",
    "[mcp_servers.llmr-toolhub.env]",
    `TOOLHUB_OPENAI_API_KEY = "${oldToken}"`,
    "# END LLMR managed ToolHub MCP",
    ""
  ].join("\n");
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    assert.deepEqual(filesHolding(fixture.codexDir, oldToken), []);
    assert.equal(readFileSync(`${fixture.codexConfigFile}.llmr-original`, "utf8"), "model_provider = \"openai\"\n");
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    assert.equal(readFileSync(fixture.codexConfigFile, "utf8"), "model_provider = \"openai\"\n");
    assert.deepEqual(filesHolding(fixture.codexDir, oldToken), []);
  }, plantCodexOriginal(original));
});

test("a profile table added again and again does not push out the copy of the user's first profile settings", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  for (const table of ["sandbox_mode = \"read-only\"\n", "sandbox_mode = \"read-only\"\nmodel = \"gpt-mine\"\n"]) {
    await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, config }) => {
      const profileFile = path.join(codexDir, "llm-router.config.toml");
      writeFileSync(profileFile, `${readFileSync(profileFile, "utf8")}approval_policy = "never"  # S0 mine\n`);
      for (let round = 0; round < 4; round += 1) {
        writeFileSync(codexConfigFile, `${readFileSync(codexConfigFile, "utf8")}\n[profiles.llm-router]\n${table}`);
        await applyProfileConfig(config);
      }
      const copies = safetyCopies(profileFile);
      assert.equal(copies.length, 1, table);
      assert.match(readFileSync(copies[0], "utf8"), /# S0 mine/, table);
    });
  }
});

const withCodexProviderId = (providerId) => (config) => {
  config.profile.profiles.find((profile) => profile.id === "default-codex").providerId = providerId;
};

test("a Codex profile whose provider id Codex reserves is refused, and the user's config is not touched", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  for (const providerId of ["openai", "ollama", "lmstudio", "gcp", "amazon-bedrock", "amazon-bedrock-runtime"]) {
    await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, config }) => {
      const status = await applyProfileConfig(config);
      const refused = status.clients.find((client) => client.client === "codex");
      assert.equal(refused?.ok, false, providerId);
      assert.ok(refused.message.includes(providerId), providerId);
      assert.ok(refused.message.includes(codexConfigFile), providerId);
      assert.equal(readFileSync(codexConfigFile, "utf8"), userCodexOriginal, providerId);
      assert.deepEqual(readdirSync(codexDir), ["config.toml"], providerId);
    }, plantCodexOriginal(), { applied: false, configure: withCodexProviderId(providerId) });
  }
});

test("after a reserved provider id is refused, no restore takes the user's own line of that id", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = "model_provider = \"ollama\"\n";
  const restores = {
    "the exit restore": ({ config }) => restoreGlobalProfileConfigsOnExit(config.profile.profiles),
    "the sweep of an apply with Codex off": ({ config }) => {
      config.profile.profiles.find((profile) => profile.id === "default-codex").enabled = false;
      return applyProfileConfig(config);
    }
  };
  for (const [name, restore] of Object.entries(restores)) {
    await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
      withCodexProviderId("ollama")(fixture.config);
      const status = await applyProfileConfig(fixture.config);
      assert.equal(status.clients.find((client) => client.client === "codex")?.ok, false, name);
      assert.equal(readFileSync(fixture.codexConfigFile, "utf8"), original, name);
      await restore(fixture);
      assert.equal(readFileSync(fixture.codexConfigFile, "utf8"), original, name);
    }, plantCodexOriginal(original));
  }
});

test("recovering a Codex profile whose id was changed to a reserved one after the apply still removes LLMR's provider and token", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  for (const edited of [false, true]) {
    await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
      if (edited) {
        appendUserCodexTables(fixture);
      }
      withCodexProviderId("openai")(fixture.config);
      await replacePersistedAppConfig(fixture.config);
      const result = await recoverGlobalAgentProfile("default-codex");
      assert.equal(result.status.ok, true, result.status.message);
      const restored = readFileSync(fixture.codexConfigFile, "utf8");
      assert.deepEqual(filesHolding(fixture.codexDir, fixture.codexToken), [], `${edited}: ${restored}`);
      assert.equal(restored.includes("[model_providers.llm-router]"), false, `${edited}: ${restored}`);
      assert.equal(restored.includes("model_provider = \"llm-router\""), false, `${edited}: ${restored}`);
      if (!edited) {
        assert.equal(restored, userCodexOriginal);
      }
    }, plantCodexOriginal());
  }
});

test("a Codex profile whose provider id only resembles a reserved one is applied", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  for (const providerId of ["openai-custom", "OpenAI"]) {
    await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile }) => {
      assert.equal(readFileSync(codexConfigFile, "utf8").includes(`[model_providers.${providerId}]`), true, providerId);
    }, plantCodexOriginal(), { configure: withCodexProviderId(providerId) });
  }
});

test("a Codex config with Windows line endings holds one copy of LLMR's blocks after a second apply, and none after a restore", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = "# mine\r\nmodel = \"gpt-mine\"\r\nmodel_provider = \"openai\"\r\n\r\n[mcp_servers.mine]\r\ncommand = \"my-server\"\r\n";
  for (const edit of [false, true]) {
    await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, codexToken, config }) => {
      await applySecondCodexModel(config);
      const applied = readFileSync(codexConfigFile, "utf8");
      for (const part of ["[model_providers.llm-router]", codexToken, "# BEGIN LLMR managed profile", "# END LLMR managed profile", "model_provider = \"llm-router\""]) {
        assert.equal(applied.split(part).length - 1, 1, `${part}: ${JSON.stringify(applied)}`);
      }
      if (edit) {
        writeFileSync(codexConfigFile, `${applied}\r\n[mcp_servers.later]\r\ncommand = "later"\r\n`);
      }
      const result = await recoverGlobalAgentProfile("default-codex");
      assert.equal(result.status.ok, true, result.status.message);
      const restored = readFileSync(codexConfigFile, "utf8");
      assert.doesNotMatch(restored, llmrCodexContent, JSON.stringify(restored));
      assert.deepEqual(filesHolding(codexDir, codexToken), []);
      assert.match(restored, /\[mcp_servers\.mine\]/);
      assert.equal(restored.includes("[mcp_servers.later]"), edit);
    }, ({ codexDir }) => {
      mkdirSync(codexDir, { recursive: true });
      writeFileSync(path.join(codexDir, "config.toml"), original);
    });
  }
});

test("a Codex config saved with Windows line endings after LLMR wrote it stays loadable through the next apply and a restore", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, codexToken, config }) => {
    const applied = readFileSync(codexConfigFile, "utf8");
    assert.match(applied, /^# LLMR configured model = /m);
    const savedByWindowsEditor = applied
      .replace(/^# LLMR configured model = /m, "approval_policy = \"never\"\n# LLMR configured model = ")
      .replace(/\r?\n/g, "\r\n");
    writeFileSync(codexConfigFile, `${savedByWindowsEditor}\r\n[mcp_servers.later]\r\ncommand = "later"\r\n`);
    await applySecondCodexModel(config);
    const reapplied = readFileSync(codexConfigFile, "utf8");
    assert.doesNotMatch(reapplied, /\r(?!\n)/, JSON.stringify(reapplied));
    for (const part of ["[model_providers.llm-router]", codexToken, "# BEGIN LLMR managed profile", "# LLMR configured model = ", "approval_policy = \"never\""]) {
      assert.equal(reapplied.split(part).length - 1, 1, `${part}: ${JSON.stringify(reapplied)}`);
    }
    assert.doesNotMatch(reapplied, /(?:\r?\n){4,}/, JSON.stringify(reapplied));
    const codexProfile = config.profile.profiles.find((profile) => profile.id === "default-codex");
    for (const model of ["Provider/model", "Provider/model-2", "Provider/model", "Provider/model-2"]) {
      codexProfile.model = model;
      await applyProfileConfig(config);
    }
    assert.equal(readFileSync(codexConfigFile, "utf8"), reapplied, "four more applies leave the file as the first one did");
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    const restored = readFileSync(codexConfigFile, "utf8");
    assert.doesNotMatch(restored, /\r(?!\n)/, JSON.stringify(restored));
    assert.doesNotMatch(restored, llmrCodexContent, JSON.stringify(restored));
    assert.match(restored, /^approval_policy = "never"\r?$/m);
    assert.match(restored, /\[mcp_servers\.later\]/);
    assert.deepEqual(filesHolding(codexDir, codexToken), []);
  });
});

test("a Codex config with Windows line endings holds no stray carriage return after an apply or a restore", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = "# mine\r\nmodel = \"gpt-mine\"\r\nmodel_provider = \"openai\"\r\nshow_all_sessions = true\r\n\r\n[mcp_servers.mine]\r\ncommand = \"my-server\"\r\n";
  const bareCarriageReturn = /\r(?!\n)/;
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile }) => {
    assert.doesNotMatch(readFileSync(codexConfigFile, "utf8"), bareCarriageReturn);
    writeFileSync(codexConfigFile, `${readFileSync(codexConfigFile, "utf8")}\r\n[mcp_servers.later]\r\ncommand = "later"\r\n`);
    await recoverGlobalAgentProfile("default-codex");
    const restored = readFileSync(codexConfigFile, "utf8");
    assert.doesNotMatch(restored, bareCarriageReturn);
    assert.match(restored, /\[mcp_servers\.later\]/);
    assert.match(restored, /^model_provider = "openai"\r?$/m);
    assert.doesNotMatch(restored, llmrCodexContent);
  }, ({ codexDir }) => {
    mkdirSync(codexDir, { recursive: true });
    writeFileSync(path.join(codexDir, "config.toml"), original);
  });
});

test("a second Codex apply reports no change and repairs the file's mode, and an apply after an edit reports one", { skip: !process.env.LLMR_INTERNAL_HOME_DIR || process.platform === "win32" }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    const codexStatus = async () => (await applyProfileConfig(fixture.config)).clients.find((status) => status.client === "codex");
    chmodSync(fixture.codexConfigFile, 0o644);
    assert.match((await codexStatus()).message, /already matches LLMR/);
    assert.equal(statSync(fixture.codexConfigFile).mode & 0o777, 0o600);
    appendUserCodexTables(fixture);
    assert.match((await codexStatus()).message, /is managed by LLMR/);
  });
});

test("an original with a child table under the profile table comes back with each header once", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = "model_provider = \"openai\"\n\n[profiles.llm-router]\nmodel = \"p\"\n\n[profiles.llm-router.features]\nx = true\n";
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    appendUserCodexTables(fixture);
    await recoverGlobalAgentProfile("default-codex");
    const restored = readFileSync(fixture.codexConfigFile, "utf8");
    assert.deepEqual(restored.match(/^\[profiles\.llm-router[^\n]*$/gm).sort(), ["[profiles.llm-router.features]", "[profiles.llm-router]"]);
    assert.equal(restored.match(/^model_provider = /gm).length, 1);
    assert.match(restored, /\[mcp_servers\.mine\]/);
  }, ({ codexDir }) => {
    mkdirSync(codexDir, { recursive: true });
    writeFileSync(path.join(codexDir, "config.toml"), original);
  });
});

test("a restore after the user deleted their Codex config brings back the backup an apply wrote, with their edit and no token", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    appendUserCodexTables(fixture);
    await applySecondCodexModel(fixture.config);
    assert.equal(codexBackups(fixture.codexDir).length, 1);
    rmSync(fixture.codexConfigFile);
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    const restored = readFileSync(fixture.codexConfigFile, "utf8");
    assert.match(restored, /\[mcp_servers\.mine\]/);
    assert.match(restored, /^model_provider = "openai"$/m);
    assert.doesNotMatch(restored, llmrCodexContent);
    assert.deepEqual(filesHolding(fixture.codexDir, fixture.codexToken), []);
  }, ({ codexDir }) => {
    mkdirSync(codexDir, { recursive: true });
    writeFileSync(path.join(codexDir, "config.toml"), "model_provider = \"openai\"\n");
  });
});

test("an apply over an edited Codex config goes ahead when the saved original cannot be read, and keeps a copy of the edit", { skip: !process.env.LLMR_INTERNAL_HOME_DIR || process.platform === "win32" }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    const original = `${fixture.codexConfigFile}.llmr-original`;
    appendUserCodexTables(fixture);
    writeFileSync(fixture.codexConfigFile, readFileSync(fixture.codexConfigFile, "utf8").replace(/^model = .*$/m, "model = \"my-own-model\""));
    chmodSync(original, 0o000);
    try {
      const applied = await applySecondCodexModel(fixture.config);
      assert.deepEqual(applied.clients.filter((status) => !status.ok), []);
      assert.match(readFileSync(fixture.codexConfigFile, "utf8"), /^model = "Provider\/model-2"$/m);
      assert.match(readFileSync(fixture.codexConfigFile, "utf8"), /\[mcp_servers\.mine\]/);
      assert.deepEqual(codexBackups(fixture.codexDir), []);
      const copies = safetyCopies(fixture.codexConfigFile);
      assert.equal(copies.length, 1);
      assert.match(readFileSync(copies[0], "utf8"), /^model = "my-own-model"$/m);
      assert.equal(readFileSync(copies[0], "utf8").includes(fixture.codexToken), false);
    } finally {
      chmodSync(original, 0o600);
    }
  }, ({ codexDir }) => {
    mkdirSync(codexDir, { recursive: true });
    writeFileSync(path.join(codexDir, "config.toml"), "model_provider = \"openai\"\n");
  });
});

test("an apply over an edited Codex config keeps a backup of the user's content with nothing of LLMR's, and a restore keeps the edit", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    await applySecondCodexModel(fixture.config);
    await replacePersistedAppConfig(fixture.config);
    assert.deepEqual(codexBackups(fixture.codexDir), []);
    // Codex drops LLMR's comment when it rewrites the file, so only the record names LLMR's model line.
    writeFileSync(fixture.codexConfigFile, `${readFileSync(fixture.codexConfigFile, "utf8").replace(/^# LLMR configured model = .*\n/m, "")}${userCodexAdditions}`);
    await applyProfileConfig(fixture.config);
    const backups = codexBackups(fixture.codexDir);
    assert.equal(backups.length, 1);
    const backup = readFileSync(path.join(fixture.codexDir, backups[0]), "utf8");
    assertHoldsEveryLine(backup, `${userCodexOriginal}${userCodexAdditions}`);
    assert.doesNotMatch(backup, llmrCodexWrites);
    assertPrivateFile(path.join(fixture.codexDir, backups[0]));
    await applyProfileConfig(fixture.config);
    assert.equal(codexBackups(fixture.codexDir).length, 1);
    await recoverGlobalAgentProfile("default-codex");
    const restored = readFileSync(fixture.codexConfigFile, "utf8");
    assertHoldsEveryLine(restored, `${userCodexOriginal}${userCodexAdditions}`);
    assert.doesNotMatch(restored, llmrCodexWrites);
  }, plantCodexOriginal());
});

test("an apply over a managed Codex config with neither an original nor its marker copies no token", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    rmSync(`${fixture.codexConfigFile}.llmr-original-missing`);
    appendUserCodexTables(fixture);
    await applySecondCodexModel(fixture.config);
    assert.deepEqual(filesBesideCodexConfigHolding(fixture), []);
    assert.equal(existsSync(`${fixture.codexConfigFile}.llmr-original`), false);
  });
});

test("an apply over a Codex config the user emptied of their own tables writes no empty backup", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    const applied = readFileSync(fixture.codexConfigFile, "utf8");
    assert.match(applied, /\[mcp_servers\.only\]\ncommand = "only"\n/);
    writeFileSync(fixture.codexConfigFile, applied.replace(/\[mcp_servers\.only\]\ncommand = "only"\n/, ""));
    await applySecondCodexModel(fixture.config);
    assert.deepEqual(codexBackups(fixture.codexDir), []);
  }, plantCodexOriginal("[mcp_servers.only]\ncommand = \"only\"\n"));
});

test("an apply over the user's own Codex config that still held a line of LLMR's backs it up without that line", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    writeFileSync(fixture.codexConfigFile, "model_provider = \"llm-router\"\n\n[mcp_servers.x]\ncommand = \"x\"\n");
    await applySecondCodexModel(fixture.config);
    const backups = codexBackups(fixture.codexDir);
    assert.equal(backups.length, 1);
    assert.equal(readFileSync(path.join(fixture.codexDir, backups[0]), "utf8"), "[mcp_servers.x]\ncommand = \"x\"\n");
  }, plantCodexOriginal());
});

test("a table the user added to a Codex config LLMR created and then deleted does not come back", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    const added = "\n[mcp_servers.mine]\ncommand = \"my-server\"\n";
    writeFileSync(fixture.codexConfigFile, `${readFileSync(fixture.codexConfigFile, "utf8")}${added}`);
    await applySecondCodexModel(fixture.config);
    await replacePersistedAppConfig(fixture.config);
    assert.deepEqual(codexBackups(fixture.codexDir), []);
    const reapplied = readFileSync(fixture.codexConfigFile, "utf8");
    assert.match(reapplied, /\[mcp_servers\.mine\]\ncommand = "my-server"\n/);
    writeFileSync(fixture.codexConfigFile, reapplied.replace(/\[mcp_servers\.mine\]\ncommand = "my-server"\n/, ""));
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    assert.equal(existsSync(fixture.codexConfigFile), false);
    assert.deepEqual(readdirSync(fixture.codexDir).filter((name) => name.startsWith("config.toml.")), []);
  });
});

test("seven launches and quits leave the user's Codex config as it was, with no token and no repeated backup beside it", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    let expected = userCodexOriginal;
    for (let cycle = 1; cycle <= 7; cycle += 1) {
      if (cycle === 4) {
        expected = `${expected}\n[mcp_servers.between]\ncommand = "between"\n`;
        writeFileSync(fixture.codexConfigFile, expected);
      }
      if (cycle > 1) {
        await applyProfileConfig(fixture.config);
      }
      assert.ok(readFileSync(fixture.codexConfigFile, "utf8").includes(fixture.codexToken), String(cycle));
      const statuses = restoreGlobalProfileConfigsOnExit(fixture.config.profile.profiles, { manageMarker: true });
      assert.deepEqual(statuses.filter((status) => !status.ok), [], String(cycle));
      assert.equal(readFileSync(fixture.codexConfigFile, "utf8"), expected, String(cycle));
      assert.deepEqual(filesHolding(fixture.codexDir, fixture.codexToken), [], String(cycle));
    }
    assert.equal(readFileSync(`${fixture.codexConfigFile}.llmr-original`, "utf8"), userCodexOriginal);
    const backups = codexBackups(fixture.codexDir).sort().map((name) => readFileSync(path.join(fixture.codexDir, name), "utf8"));
    assert.deepEqual(backups, [expected]);
  }, plantCodexOriginal());
});

test("a Codex config the user replaced with their own and went on editing keeps both, and no file beside it holds the token", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const own = "model_provider = \"mine\"\n\n[model_providers.mine]\nbase_url = \"https://mine.invalid/v1\"\n";
  for (const original of [userCodexOriginal, undefined]) {
    await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
      writeFileSync(fixture.codexConfigFile, own);
      await applySecondCodexModel(fixture.config);
      await replacePersistedAppConfig(fixture.config);
      appendUserCodexTables(fixture);
      const result = await recoverGlobalAgentProfile("default-codex");
      assert.equal(result.status.ok, true, result.status.message);
      const restored = readFileSync(fixture.codexConfigFile, "utf8");
      assertHoldsEveryLine(restored, `${own}${userCodexAdditions}`);
      assert.doesNotMatch(restored, llmrCodexWrites);
      assert.deepEqual(filesHolding(fixture.codexDir, fixture.codexToken), []);
    }, original === undefined ? undefined : plantCodexOriginal(original));
  }
});

test("a Codex config with an original and no record of what LLMR wrote is stripped, not replaced", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    rmSync(codexWrittenRecordFile(fixture.codexConfigFile));
    appendUserCodexTables(fixture);
    await recoverGlobalAgentProfile("default-codex");
    const restored = readFileSync(fixture.codexConfigFile, "utf8");
    assertHoldsEveryLine(restored, `${userCodexOriginal}${userCodexAdditions}`);
    assert.doesNotMatch(restored, llmrCodexWrites);
    assert.equal(safetyCopies(fixture.codexConfigFile).length, 1);
  }, plantCodexOriginal());
});

test("a Codex config left with only LLMR's root lines gets the user's own back, and a copy is kept", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    const applied = readFileSync(fixture.codexConfigFile, "utf8");
    const leftover = applied.slice(0, applied.indexOf("# BEGIN LLMR managed Codex provider")).replace(/^# (?:BEGIN|END) LLMR managed.*\n/gm, "");
    assert.match(leftover, /^model_provider = "llm-router"$/m);
    writeFileSync(fixture.codexConfigFile, `${leftover}\n[mcp_servers.x]\ncommand = "x"\n`);
    const backupsBefore = codexBackups(fixture.codexDir);
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    const restored = readFileSync(fixture.codexConfigFile, "utf8");
    assert.match(restored, /^model_provider = "openai"$/m);
    assert.match(restored, /^model_catalog_json = "\/tmp\/my-catalog.json"$/m);
    assert.match(restored, /\[mcp_servers\.x\]/);
    assert.doesNotMatch(restored, llmrCodexWrites);
    assert.deepEqual(codexBackups(fixture.codexDir), backupsBefore);
    assert.equal(safetyCopies(fixture.codexConfigFile).length, 1);
  }, plantCodexOriginal());
});

test("the user's Codex config is backed up even when an old backup beside a stale marker strips down to the same text", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const own = "model_provider = \"openai\"\n\n[mcp_servers.mine]\ncommand = \"my-server\"\n";
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile }) => {
    await recoverGlobalAgentProfile("default-codex");
    assert.equal(readFileSync(codexConfigFile, "utf8"), own);
  }, ({ codexDir }) => {
    mkdirSync(codexDir, { recursive: true });
    writeFileSync(path.join(codexDir, "config.toml"), own);
    writeFileSync(path.join(codexDir, "config.toml.llmr-original-missing"), "");
    writeFileSync(path.join(codexDir, "config.toml.llmr-backup-2000-01-01T00-00-00-000Z"), `model_catalog_json = "/old/llmr-model-catalog.json"\n${own}`);
  });
});

const codexAppCatalog = (codexDir) => path.join(codexDir, ".llm-router", "codex-app-user-data", "default-codex", "llmr-codex-model-catalog.json");
const disabledCodexSentence = " Profile is disabled. Switch it on to undo this. Codex may ask you to log in.";

test("every way of releasing a Codex config LLMR created leaves nothing of LLMR's under ~/.codex", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const releases = {
    "restore original settings": () => recoverGlobalAgentProfile("default-codex"),
    "a quit": ({ config }) => restoreGlobalProfileConfigsOnExit(config.profile.profiles, { manageMarker: true }),
    "the profile switched off while another stays on": ({ config }) => {
      config.profile.profiles.find((profile) => profile.id === "default-codex").enabled = false;
      return applyProfileConfig(config);
    }
  };
  for (const [name, release] of Object.entries(releases)) {
    await withAppliedDefaultProfiles(["default-codex", "default-claude-code"], async (fixture) => {
      assert.deepEqual(
        readdirSync(fixture.codexDir).filter((entry) => !entry.endsWith(".llmr-original-missing")).sort(),
        [".llm-router", "config.toml", "llm-router.config.toml", "llmr-model-catalog.json"],
        name
      );
      assert.equal(existsSync(codexAppCatalog(fixture.codexDir)), true, name);
      await applySecondCodexModel(fixture.config);
      await replacePersistedAppConfig(fixture.config);
      assert.notDeepEqual(readdirSync(fixture.codexDir).filter((entry) => entry.includes(".llmr-backup-")), [], name);
      await release(fixture);
      assert.deepEqual(readdirSync(fixture.codexDir), [], name);
    });
  }
});

test("a restore keeps what the Codex app wrote beside LLMR's catalog", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexDir }) => {
    const appFile = path.join(path.dirname(codexAppCatalog(codexDir)), "Preferences");
    writeFileSync(appFile, "{}");
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    assert.deepEqual(filesUnder(codexDir), [appFile]);
  });
});

test("a restore gives back the user's own Codex profile file and catalog byte for byte", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const own = { "llm-router.config.toml": "model = \"mine\"\napproval_policy = \"never\"\n", "llmr-model-catalog.json": "{ \"mine\": true }\n" };
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexDir }) => {
    for (const [name, content] of Object.entries(own)) {
      assert.notEqual(readFileSync(path.join(codexDir, name), "utf8"), content, name);
    }
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    assert.deepEqual(Object.fromEntries(readdirSync(codexDir).map((name) => [name, readFileSync(path.join(codexDir, name), "utf8")])), own);
    assert.deepEqual(filesUnder(path.join(CONFIGDIR, "agent-config-state")), []);
  }, ({ codexDir }) => {
    mkdirSync(codexDir, { recursive: true });
    for (const [name, content] of Object.entries(own)) {
      writeFileSync(path.join(codexDir, name), content);
    }
  });
});

test("a restore of the user's own Codex profile file keeps what they added to it since and writes nothing older over it", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const own = "approval_policy = \"never\"\n";
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexDir }) => {
    const profileFile = path.join(codexDir, "llm-router.config.toml");
    writeFileSync(profileFile, `${readFileSync(profileFile, "utf8")}sandbox_mode = "read-only"\n`);
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(readFileSync(profileFile, "utf8"), `${own}sandbox_mode = "read-only"\n`);
    assert.deepEqual(safetyCopies(profileFile), []);
    assert.deepEqual(readdirSync(codexDir), ["llm-router.config.toml"]);
    assert.match(result.status.message, /LLMR's settings were removed from llm-router\.config\.toml and your own settings in it were kept\./);
  }, ({ codexDir }) => {
    mkdirSync(codexDir, { recursive: true });
    writeFileSync(path.join(codexDir, "llm-router.config.toml"), own);
  });
});

test("a profile table the user adds to a Codex config after the first switch-off stays in the profile file at the next one", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, config }) => {
    const profileFile = path.join(codexDir, "llm-router.config.toml");
    writeFileSync(profileFile, `${readFileSync(profileFile, "utf8")}sandbox_mode = "read-only"\n`);
    await recoverGlobalAgentProfile("default-codex");
    config.profile.profiles.find((item) => item.id === "default-codex").enabled = true;
    await applyProfileConfig(config);
    writeFileSync(codexConfigFile, `${readFileSync(codexConfigFile, "utf8")}\n[profiles.llm-router]\nsandbox_mode = "workspace-write"\n`);
    await applyProfileConfig(config);
    await replacePersistedAppConfig(config);
    await recoverGlobalAgentProfile("default-codex");
    assert.equal(readFileSync(profileFile, "utf8"), "sandbox_mode = \"workspace-write\"\n");
    assert.deepEqual(readdirSync(codexDir), ["llm-router.config.toml"]);
  });
});

test("a line the user deletes from their Codex profile file while the profile is on stays deleted at the restore", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  for (const [left, after] of [["sandbox_mode = \"read-only\"\n", "sandbox_mode = \"read-only\"\n"], ["", ""]]) {
    await withAppliedDefaultProfiles(["default-codex"], async ({ codexDir }) => {
      const profileFile = path.join(codexDir, "llm-router.config.toml");
      writeFileSync(profileFile, `${readFileSync(profileFile, "utf8").replace(/^(sandbox_mode|approval_policy) = .*\n/gm, "")}${left}`);
      await recoverGlobalAgentProfile("default-codex");
      assert.equal(readFileSync(profileFile, "utf8"), after, left);
      assert.equal(existsSync(`${profileFile}.llmr-original`), false, left);
    }, ({ codexDir }) => {
      mkdirSync(codexDir, { recursive: true });
      writeFileSync(path.join(codexDir, "llm-router.config.toml"), "sandbox_mode = \"read-only\"\napproval_policy = \"never\"\n");
    });
  }
});

test("a restore of a Codex profile file the user changed keeps a copy of a provider line the takeover displaced, and gives an untouched one back byte for byte", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const own = "# mine\nmodel = \"gpt-mine\"\nmodel_provider = \"openai\"\nsandbox_mode = \"read-only\"\n\n[features]\nweb_search = true\n";
  for (const added of ["", "approval_policy = \"never\"\n"]) {
    await withAppliedDefaultProfiles(["default-codex"], async ({ codexDir, config }) => {
      const profileFile = path.join(codexDir, "llm-router.config.toml");
      await applyProfileConfig(config);
      writeFileSync(profileFile, readFileSync(profileFile, "utf8").replace("\n[features]", `${added}\n[features]`));
      const result = await recoverGlobalAgentProfile("default-codex");
      const copies = safetyCopies(profileFile);
      if (added) {
        assert.equal(readFileSync(profileFile, "utf8"), "model = \"gpt-mine\"\n# mine\nsandbox_mode = \"read-only\"\napproval_policy = \"never\"\n\n[features]\nweb_search = true\n");
        assert.deepEqual(copies.map((copy) => readFileSync(copy, "utf8")), [own]);
        assert.equal(result.status.message.includes(copies[0]), true, result.status.message);
      } else {
        assert.equal(readFileSync(profileFile, "utf8"), own);
        assert.deepEqual(copies, []);
      }
    }, ({ codexDir }) => {
      mkdirSync(codexDir, { recursive: true });
      writeFileSync(path.join(codexDir, "llm-router.config.toml"), own);
    });
  }
});

test("a root setting of the user's original Codex profile file that the file now holds only under another table is kept as a copy", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const own = "model_provider = \"openai\"\nsandbox_mode = \"read-only\"\n";
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexDir }) => {
    const profileFile = path.join(codexDir, "llm-router.config.toml");
    writeFileSync(profileFile, `${readFileSync(profileFile, "utf8")}\n[profiles.other]\nmodel_provider = "openai"\n`);
    const result = await recoverGlobalAgentProfile("default-codex");
    const copies = safetyCopies(profileFile);
    assert.deepEqual(copies.map((copy) => readFileSync(copy, "utf8")), [own]);
    assert.equal(result.status.copy, copies[0]);
  }, ({ codexDir }) => {
    mkdirSync(codexDir, { recursive: true });
    writeFileSync(path.join(codexDir, "llm-router.config.toml"), own);
  }, { parseAfter: false });
});

test("a Codex profile file nobody edited comes back byte for byte after the profile's model changed while it was on", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const own = "model = \"gpt-mine\"\nsandbox_mode = \"read-only\"\n";
  const releases = {
    button: () => recoverGlobalAgentProfile("default-codex"),
    quit: (config) => restoreGlobalProfileConfigsOnExit(config.profile.profiles)
  };
  for (const [name, release] of Object.entries(releases)) {
    await withAppliedDefaultProfiles(["default-codex"], async ({ codexDir, config }) => {
      const profileFile = path.join(codexDir, "llm-router.config.toml");
      await applySecondCodexModel(config);
      await replacePersistedAppConfig(config);
      assert.doesNotMatch(readFileSync(profileFile, "utf8"), /gpt-mine/, name);
      await release(config);
      assert.equal(readFileSync(profileFile, "utf8"), own, name);
      assert.deepEqual(safetyCopies(profileFile), [], name);
      assert.deepEqual(readdirSync(codexDir), ["llm-router.config.toml"], name);
    }, ({ codexDir }) => {
      mkdirSync(codexDir, { recursive: true });
      writeFileSync(path.join(codexDir, "llm-router.config.toml"), own);
    }, { parseAfter: false });
  }
});

test("restoring a Codex profile leaves the side files another enabled Codex profile in the same directory uses", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const cases = {
    "enabled, same directory": { configFile: "~/.codex/second.toml", enabled: true, recover: "second-codex", kept: true },
    "disabled, same directory": { configFile: "~/.codex/second.toml", enabled: false, recover: "default-codex", kept: false },
    "enabled, another directory": { configFile: "~/.codex-second/config.toml", enabled: true, recover: "default-codex", kept: false }
  };
  for (const [name, { configFile, enabled, recover, kept }] of Object.entries(cases)) {
    await withAppliedDefaultProfiles(["default-codex"], async ({ codexDir, config }) => {
      const first = config.profile.profiles.find((profile) => profile.id === "default-codex");
      config.profile.profiles.push({ ...first, configFile, enabled, id: "second-codex", name: "Second" });
      await replacePersistedAppConfig(config);
      const result = await recoverGlobalAgentProfile(recover);
      assert.equal(result.status.ok, true, result.status.message);
      assert.equal(existsSync(path.join(codexDir, "llmr-model-catalog.json")), kept, name);
      assert.equal(existsSync(path.join(codexDir, "llm-router.config.toml")), kept, name);
    });
  }
});

test("a save cleans up the Codex side files an earlier LLMR left beside a disabled profile", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ codexDir, config }) => {
    mkdirSync(codexDir, { recursive: true });
    for (const name of ["llm-router.config.toml", "llmr-model-catalog.json"]) {
      writeFileSync(path.join(codexDir, name), "");
      writeFileSync(path.join(codexDir, `${name}.llmr-original-missing`), "");
    }
    await applyProfileConfig(config);
    assert.deepEqual(readdirSync(codexDir), []);
  });
});

test("a restore leaves the side files of a router-scoped Codex profile alone", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const profileDir = path.join(CONFIGDIR, "profiles", "router-scoped-codex");
  try {
    await withAppliedDefaultProfiles(["default-claude-code"], async ({ config }) => {
      const routerScoped = { ...config.profile.profiles.find((profile) => profile.id === "default-codex"), enabled: true, id: "router-scoped-codex", scope: "llmr" };
      config.profile.profiles.push(routerScoped);
      await applyProfileConfig(config);
      const catalogs = () => filesUnder(profileDir).filter((file) => path.basename(file) === "llmr-model-catalog.json");
      assert.equal(catalogs().length, 1);
      routerScoped.enabled = false;
      await applyProfileConfig(config);
      assert.equal(catalogs().length, 1);
    });
  } finally {
    rmSync(profileDir, { force: true, recursive: true });
  }
});

async function withAppliedWorkbuddyProfile(run, beforeApply) {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-workbuddy-strip-"));
  const workbuddyHome = path.join(root, ".workbuddy");
  const workbuddyConfigFile = path.join(workbuddyHome, "config.toml");
  const profile = globalWorkbuddyProfile(workbuddyHome);
  const config = configWithProviderAndEnabledProfile("default-claude-code");
  for (const other of config.profile.profiles) {
    other.enabled = false;
  }
  config.profile.profiles.push(profile);
  const restore = async () => {
    profile.enabled = false;
    const result = await applyProfileConfig(config);
    assertCodexFilesParse(workbuddyHome, { allowNone: true });
    return result;
  };
  try {
    beforeApply?.({ workbuddyConfigFile, workbuddyHome });
    await applyProfileConfig(config);
    await replacePersistedAppConfig(config);
    const key = (await loadPersistedApiKeys()).find((apiKey) => apiKey.id === "profile:workbuddy-global")?.key;
    assert.ok(key && readFileSync(workbuddyConfigFile, "utf8").includes(key), "the applied config.toml holds the profile's key");
    assertCodexFilesParse(workbuddyHome);
    await run({ config, key, profile, restore, workbuddyConfigFile, workbuddyHome });
  } finally {
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(root, { force: true, recursive: true });
    rmSync(path.join(CONFIGDIR, "global-profile-takeover.json"), { force: true });
    rmSync(path.join(CONFIGDIR, "agent-config-state"), { force: true, recursive: true });
    rmSync(path.join(CONFIGDIR, "profiles"), { force: true, recursive: true });
    await updatePersistedApiKeys(() => []);
    await replacePersistedAppConfig(createDefaultAppConfig());
  }
}

function plantWorkbuddyConfig(content) {
  return ({ workbuddyConfigFile, workbuddyHome }) => {
    mkdirSync(workbuddyHome, { recursive: true });
    writeFileSync(workbuddyConfigFile, content);
  };
}

test("switching a Workbuddy profile off leaves no file that holds its key", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedWorkbuddyProfile(async ({ config, key, restore, workbuddyConfigFile, workbuddyHome }) => {
    for (let cycle = 0; cycle < 2; cycle += 1) {
      restoreGlobalProfileConfigsOnExit(config.profile.profiles);
      await applyProfileConfig(config);
    }
    await restore();
    assert.deepEqual(filesHolding(workbuddyHome, key), []);
    assert.equal(readFileSync(workbuddyConfigFile, "utf8"), "model_provider = \"openai\"\n");
  }, plantWorkbuddyConfig("model_provider = \"openai\"\n"));
});

test("switching a Workbuddy profile off keeps a table added during the takeover", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedWorkbuddyProfile(async ({ key, restore, workbuddyConfigFile, workbuddyHome }) => {
    writeFileSync(workbuddyConfigFile, `${readFileSync(workbuddyConfigFile, "utf8")}${userCodexAdditions}`);
    await restore();
    const restored = readFileSync(workbuddyConfigFile, "utf8");
    assert.match(restored, /\[mcp_servers\.mine\]/);
    assert.match(restored, /trust_level/);
    assert.doesNotMatch(restored, llmrCodexContent);
    assert.deepEqual(filesHolding(workbuddyHome, key), []);
  });
});

test("switching a Workbuddy profile off removes the side files LLM Router wrote", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedWorkbuddyProfile(async ({ restore, workbuddyHome }) => {
    await restore();
    const names = readdirSync(workbuddyHome);
    assert.deepEqual(names.filter((name) => name !== ".llm-router" && !name.startsWith("models.json") && /llm-router|llmr/.test(name)), []);
    assert.ok(names.includes(".llm-router"));
    const models = names.filter((name) => name.startsWith("models.json")).sort();
    assert.equal(models.length, 2, String(models));
    assert.match(models[0], /^models\.json\.llmr-backup-.+$/);
    assert.equal(models[1], "models.json.llmr-original-missing");
  });
});

test("a Workbuddy restore says what it did", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedWorkbuddyProfile(async ({ restore, workbuddyConfigFile }) => {
    writeFileSync(workbuddyConfigFile, `${readFileSync(workbuddyConfigFile, "utf8")}${userCodexAdditions}`);
    const result = await restore();
    assert.equal(
      result.clients.find((status) => status.client === "workbuddy")?.message,
      "LLMR's settings were removed from Workbuddy config and your own settings were kept. Profile is disabled. Switch it on to undo this. Workbuddy may ask you to log in."
    );
  });
});

test("a Workbuddy restore gives back a provider table of the user's own under LLM Router's id", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  for (const edited of [false, true]) {
    await withAppliedWorkbuddyProfile(async ({ key, restore, workbuddyConfigFile, workbuddyHome }) => {
      if (edited) {
        writeFileSync(workbuddyConfigFile, `${readFileSync(workbuddyConfigFile, "utf8")}${userCodexAdditions}`);
      }
      await restore();
      const restored = readFileSync(workbuddyConfigFile, "utf8");
      if (edited) {
        assertHoldsEveryLine(restored, usersProviderOriginal);
        assert.match(restored, /\[mcp_servers\.mine\]/);
      } else {
        assert.equal(restored, usersProviderOriginal);
      }
      assert.deepEqual(filesHolding(workbuddyHome, key), [], String(edited));
    }, plantWorkbuddyConfig(usersProviderOriginal));
  }
});

test("the sweep strips a Workbuddy config no profile restores, and keeps what the user added", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedWorkbuddyProfile(async ({ key, profile, workbuddyConfigFile, workbuddyHome }) => {
    writeFileSync(workbuddyConfigFile, `${readFileSync(workbuddyConfigFile, "utf8")}${userCodexAdditions}`);
    const statuses = restoreInactiveGlobalProfileConfigs([{ ...profile, enabled: false }]);
    assertCodexFilesParse(workbuddyHome);
    const restored = readFileSync(workbuddyConfigFile, "utf8");
    assert.match(restored, /\[mcp_servers\.mine\]/);
    assert.doesNotMatch(restored, llmrCodexContent);
    assert.equal(restored.includes(key), false);
    assert.equal(statuses.find((status) => status.path === workbuddyConfigFile)?.message, "LLMR's settings were removed from Workbuddy config and your own settings were kept.");
  });
});

test("a profile table the user added to a Workbuddy config LLM Router created stays in the profile file, and the message names Workbuddy", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedWorkbuddyProfile(async ({ config, restore, workbuddyConfigFile, workbuddyHome }) => {
    writeFileSync(workbuddyConfigFile, `${readFileSync(workbuddyConfigFile, "utf8")}\n[profiles.llm-router]\napproval_policy = "never"\n`);
    await applyProfileConfig(config);
    const result = await restore();
    assert.equal(existsSync(workbuddyConfigFile), false);
    assert.equal(readFileSync(path.join(workbuddyHome, "llm-router.config.toml"), "utf8"), "approval_policy = \"never\"\n");
    assert.equal(
      result.clients.find((status) => status.client === "workbuddy")?.message,
      "Workbuddy config was removed because it did not exist before LLMR. LLMR's settings were removed from llm-router.config.toml and your own settings in it were kept. Profile is disabled. Switch it on to undo this. Workbuddy may ask you to log in."
    );
  });
});

test("a router-scoped Workbuddy profile keeps no record of what it wrote", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const stateDir = path.join(CONFIGDIR, "agent-config-state");
  const profileDir = path.join(CONFIGDIR, "profiles", "workbuddy-global");
  try {
    rmSync(stateDir, { force: true, recursive: true });
    const config = configWithProviderAndEnabledProfile("default-claude-code");
    for (const other of config.profile.profiles) {
      other.enabled = false;
    }
    config.profile.profiles.push({ ...globalWorkbuddyProfile(undefined), codexHome: undefined, scope: "llmr" });
    await applyProfileConfig(config);
    assert.equal(filesUnder(profileDir).some((file) => file.endsWith("config.toml")), true);
    assert.deepEqual(filesUnder(stateDir).filter((file) => file.endsWith("written.json")), []);
  } finally {
    restoreGlobalProfileConfigsOnExit([], { manageMarker: true });
    rmSync(stateDir, { force: true, recursive: true });
    rmSync(profileDir, { force: true, recursive: true });
    await updatePersistedApiKeys(() => []);
    await replacePersistedAppConfig(createDefaultAppConfig());
  }
});

test("a profile table the user added to a Codex config LLMR created stays in the profile file at the restore, and the config is not written again", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    const { codexConfigFile, codexDir, config } = fixture;
    const profileFile = path.join(codexDir, "llm-router.config.toml");
    for (const policy of ["never", "on-request"]) {
      writeFileSync(codexConfigFile, `${readFileSync(codexConfigFile, "utf8")}\n[profiles.llm-router]\napproval_policy = "${policy}"\nsandbox_mode = "read-only"\n`);
      config.profile.profiles.find((profile) => profile.id === "default-codex").showAllSessions = policy === "never";
      await applyProfileConfig(config);
      assert.doesNotMatch(readFileSync(codexConfigFile, "utf8"), /approval_policy/, policy);
      assert.deepEqual(readFileSync(profileFile, "utf8").match(/^(?:approval_policy|sandbox_mode) = .*$/gm).sort(), [`approval_policy = "${policy}"`, "sandbox_mode = \"read-only\""], policy);
    }
    await replacePersistedAppConfig(config);
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    assert.equal(result.status.changed, true);
    assert.equal(result.status.message, `Codex config was removed because it did not exist before LLMR. LLMR's settings were removed from llm-router.config.toml and your own settings in it were kept.${disabledCodexSentence}`);
    assert.equal(readFileSync(profileFile, "utf8"), "approval_policy = \"on-request\"\nsandbox_mode = \"read-only\"\n");
    assert.deepEqual(readdirSync(codexDir), ["llm-router.config.toml"]);
    writeFileSync(profileFile, "# mine\n\napproval_policy = \"on-request\"\n");
    const again = (await applyProfileConfig(await loadAppConfig())).clients.find((status) => status.client === "codex");
    assert.equal(again.message, `Codex config is absent, so LLMR had nothing to restore.${disabledCodexSentence}`);
    assert.equal(again.changed, false);
    assert.equal(readFileSync(profileFile, "utf8"), "# mine\n\napproval_policy = \"on-request\"\n");
    assert.deepEqual(readdirSync(codexDir), ["llm-router.config.toml"]);
  });
});

test("a Codex profile file the user rewrote without LLMR's lines while the profile is on is left as it is at the restore", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const cases = ["# mine\nsandbox_mode = \"read-only\"\n", "\n\n# mine\nsandbox_mode = \"read-only\""].flatMap((mine) => [undefined, "approval_policy = \"never\"\n"].map((own) => ({ mine, own })));
  for (const { mine, own } of cases) {
    await withAppliedDefaultProfiles(["default-codex"], async ({ codexDir }) => {
      const profileFile = path.join(codexDir, "llm-router.config.toml");
      writeFileSync(profileFile, mine);
      const result = await recoverGlobalAgentProfile("default-codex");
      assert.equal(result.status.ok, true, result.status.message);
      assert.doesNotMatch(result.status.message, /LLMR's settings were removed/, own);
      assert.equal(readFileSync(profileFile, "utf8"), mine, own);
      assert.deepEqual(readdirSync(codexDir), ["llm-router.config.toml"], own);
      const copies = safetyCopies(profileFile);
      assert.deepEqual(copies.map((copy) => readFileSync(copy, "utf8")), own ? [own] : [], own);
      if (own) {
        assert.equal(result.status.message.includes(copies[0]), true, result.status.message);
      }
    }, own && (({ codexDir }) => {
      mkdirSync(codexDir, { recursive: true });
      writeFileSync(path.join(codexDir, "llm-router.config.toml"), own);
    }));
  }
});

async function restoreCodexWithProfileFileInLockedFolder(added, beforeApply) {
  const folder = path.join(process.env.LLMR_INTERNAL_HOME_DIR ?? "", "locked-dotfiles");
  let outcome;
  try {
    await withAppliedDefaultProfiles(["default-codex"], async ({ codexDir }) => {
      const profileFile = path.join(codexDir, "llm-router.config.toml");
      const target = path.join(folder, "llm-router.config.toml");
      mkdirSync(folder, { recursive: true });
      writeFileSync(target, `${readFileSync(profileFile, "utf8")}${added}`);
      rmSync(profileFile);
      symlinkSync(target, profileFile);
      chmodSync(folder, 0o500);
      try {
        outcome = { copies: [], result: await recoverGlobalAgentProfile("default-codex") };
      } finally {
        chmodSync(folder, 0o700);
      }
      outcome.copies = safetyCopies(profileFile).map((copy) => ({ copy, text: readFileSync(copy, "utf8") }));
    }, beforeApply, { parseAfter: false });
  } finally {
    rmSync(folder, { force: true, recursive: true });
  }
  return outcome;
}

test("a Codex profile file LLMR cannot rewrite at the restore is named as a file it could not finish with", { skip: process.platform === "win32" || !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const { result } = await restoreCodexWithProfileFileInLockedFolder("sandbox_mode = \"read-only\"\n");
  assert.equal(result.status.ok, false);
  assert.match(result.status.message, /LLMR could not finish with its own files beside it: .*EACCES/);
});

test("a restore that fails after it saved a copy of the user's Codex profile lines names the copy", { skip: process.platform === "win32" || !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const { copies, result } = await restoreCodexWithProfileFileInLockedFolder(
    "model_reasoning_effort = \"high\"\n",
    plantCodexOriginal("model = \"gpt-mine\"\n\n[profiles.llm-router]\nsandbox_mode = \"read-only\"\n")
  );
  assert.equal(result.status.ok, false);
  assert.notEqual(copies.length, 0);
  assert.equal(copies.every(({ text }) => text.includes("model_reasoning_effort = \"high\"")), true);
  assert.equal(copies.some(({ copy }) => result.status.message.includes(copy)), true, result.status.message);
  // `copies` was read from disk before the fixture's home went, so a match is a copy that existed.
  assert.equal(copies.some(({ copy }) => copy === result.status.copy), true, result.status.copy);
});

test("a restore that cannot rewrite the user's own Codex profile file names the copy it saved first", { skip: process.platform === "win32" || !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const { copies, result } = await restoreCodexWithProfileFileInLockedFolder("approval_policy = \"never\"\n", ({ codexDir }) => {
    mkdirSync(codexDir, { recursive: true });
    writeFileSync(path.join(codexDir, "llm-router.config.toml"), "model_provider = \"openai\"\nsandbox_mode = \"read-only\"\n");
  });
  assert.equal(result.status.ok, false);
  const named = copies.find(({ copy }) => result.status.message.includes(copy));
  assert.notEqual(named, undefined, result.status.message);
  assert.match(named.text, /^model_provider = "openai"$/m);
  assert.equal(result.status.copy, named.copy);
});

test("a profile table from the user's original Codex config is not doubled by the copy in the profile file", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  for (const edit of [() => undefined, appendUserCodexTables]) {
    await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
      assert.match(readFileSync(path.join(fixture.codexDir, "llm-router.config.toml"), "utf8"), /^model = "profile-model"$/m);
      edit(fixture);
      await recoverGlobalAgentProfile("default-codex");
      assert.equal(readFileSync(fixture.codexConfigFile, "utf8").match(/^\[profiles\.llm-router\]$/gm).length, 1);
      assert.equal(existsSync(path.join(fixture.codexDir, "llm-router.config.toml")), false);
    }, plantCodexOriginal());
  }
});

test("a restore says what it did to the agent's config", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const recover = async () => (await recoverGlobalAgentProfile("default-codex")).status.message;
  await withAppliedDefaultProfiles(["default-codex"], async () => {
    assert.equal(await recover(), `Codex config was removed because it did not exist before LLMR.${disabledCodexSentence}`);
    assert.equal(await recover(), `Codex config is absent, so LLMR had nothing to restore.${disabledCodexSentence}`);
  });
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    appendUserCodexTables(fixture);
    assert.equal(await recover(), `LLMR's settings were removed from Codex config and your own settings were kept.${disabledCodexSentence}`);
  });
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile }) => {
    rmSync(codexConfigFile);
    assert.equal(await recover(), `Codex config is already absent, as before LLMR.${disabledCodexSentence}`);
  });
  await withAppliedDefaultProfiles(["default-codex"], async () => {
    assert.equal(await recover(), `Codex config was restored to what it was before LLMR.${disabledCodexSentence}`);
    assert.match(await recover(), /^Codex profile is disabled\. LLMR found nothing to restore in .*config\.toml and left it unchanged\.$/);
  }, plantCodexOriginal());
  await withAppliedDefaultProfiles(["default-claude-code"], async () => {
    const result = await recoverGlobalAgentProfile("default-claude-code");
    assert.equal(result.status.message, "Claude Code config was removed because it did not exist before LLMR. Profile is disabled. Switch it on to undo this. Claude Code may ask you to log in.");
  });
});

test("a quit, and a sweep with no active profile, say what happened without telling anyone to switch the profile on", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ config }) => {
    const statuses = restoreGlobalProfileConfigsOnExit(config.profile.profiles, { manageMarker: true });
    assert.deepEqual(statuses.map((status) => status.message), ["Codex config was removed because it did not exist before LLMR."]);
  });
  const sweep = ({ config }) => restoreInactiveGlobalProfileConfigs(config.profile.profiles.map((profile) => ({ ...profile, enabled: false })))
    .map((status) => status.message);
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    assert.deepEqual(sweep(fixture), ["Codex config was removed because it did not exist before LLMR."]);
  });
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    appendUserCodexTables(fixture);
    assert.deepEqual(sweep(fixture), ["LLMR's settings were removed from Codex config and your own settings were kept."]);
  });
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    assert.deepEqual(sweep(fixture), ["Codex config was restored to what it was before LLMR."]);
  }, plantCodexOriginal());
});

test("a profile switched off in a save is told how to undo the restore", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  for (const others of [["default-claude-code"], []]) {
    await withAppliedDefaultProfiles(["default-codex", ...others], async ({ config }) => {
      config.profile.profiles.find((profile) => profile.id === "default-codex").enabled = false;
      const applied = await applyProfileConfig(config);
      // The key release restores the file first, and the later passes over it merge into its status.
      assert.deepEqual(
        applied.clients.filter((status) => status.client === "codex").map((status) => status.message),
        [`Codex config was removed because it did not exist before LLMR.${disabledCodexSentence}`],
        String(others)
      );
    });
  }
});

async function switchOff(config, profileId) {
  config.profile.profiles.find((profile) => profile.id === profileId).enabled = false;
  await replacePersistedAppConfig(config);
}

async function hasKey(id) {
  return (await loadPersistedApiKeys()).some((key) => key.id === id);
}

const modeTestSkip = !process.env.LLMR_INTERNAL_HOME_DIR || process.platform === "win32" || process.getuid?.() === 0;

test("a save keeps the key of a Codex profile whose config could not be restored", { skip: modeTestSkip }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, codexToken, config }) => {
    chmodSync(codexDir, 0o500);
    try {
      await switchOff(config, "default-codex");
      const statuses = await reconcileProfileApiKeys(config);
      assert.equal(statuses.length, 1, JSON.stringify(statuses));
      assert.equal(statuses[0].ok, false);
      assert.equal(statuses[0].client, "codex");
      assert.match(statuses[0].message, /kept this profile's API key working/);
      assert.equal(await hasKey("profile:default-codex"), true);
      assert.ok(readFileSync(codexConfigFile, "utf8").includes(codexToken));
    } finally {
      chmodSync(codexDir, 0o700);
    }
    await reconcileProfileApiKeys(config);
    assert.equal(await hasKey("profile:default-codex"), false);
    assert.deepEqual(filesHolding(codexDir, codexToken), []);
  });
});

test("a reconcile whose restore fails writes one line to the log", { skip: modeTestSkip }, async (t) => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexDir, config }) => {
    chmodSync(codexDir, 0o500);
    try {
      await switchOff(config, "default-codex");
      const warn = t.mock.method(console, "warn", () => undefined);
      await reconcileProfileApiKeys(config);
      const lines = warn.mock.calls.map((call) => String(call.arguments[0])).filter((line) => line.startsWith("[profile:"));
      warn.mock.restore();
      assert.equal(lines.length, 1, JSON.stringify(lines));
      assert.match(lines[0], /^\[profile:codex\] .*kept this profile's API key working/);
    } finally {
      chmodSync(codexDir, 0o700);
    }
  });
});

test("a save prunes the key of a profile it restored, and says how to undo it", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ config }) => {
    await switchOff(config, "default-codex");
    const statuses = await reconcileProfileApiKeys(config);
    assert.equal(statuses.length, 1, JSON.stringify(statuses));
    assert.equal(statuses[0].ok, true, statuses[0].message);
    assert.ok(statuses[0].message.endsWith(disabledCodexSentence), statuses[0].message);
    assert.equal(await hasKey("profile:default-codex"), false);
  });
});

test("a save with the profile feature switched off leaves nothing of LLMR's in the Codex directory", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexDir, codexToken, config }) => {
    config.profile.enabled = false;
    await replacePersistedAppConfig(config);
    const statuses = await reconcileProfileApiKeys(config);
    assert.deepEqual(statuses.map((status) => [status.ok, status.changed]), [[true, true]], JSON.stringify(statuses));
    assert.deepEqual(filesUnder(codexDir), []);
    assert.deepEqual(filesHolding(codexDir, codexToken), []);
    assert.equal(await hasKey("profile:default-codex"), false);
  });
});

test("a save keeps the key of a Claude Code profile whose settings could not be restored", { skip: modeTestSkip }, async () => {
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
    chmodSync(claudeDir, 0o500);
    try {
      await switchOff(config, "default-claude-code");
      const statuses = await reconcileProfileApiKeys(config);
      assert.equal(statuses.length, 1, JSON.stringify(statuses));
      assert.equal(statuses[0].ok, false);
      assert.equal(statuses[0].client, "claude-code");
      assert.match(statuses[0].message, /kept this profile's API key working/);
      assert.equal(await hasKey("profile:default-claude-code"), true);
    } finally {
      chmodSync(claudeDir, 0o700);
    }
  });
});

test("an apply on its own follows the same rule", { skip: modeTestSkip }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, codexToken, config }) => {
    chmodSync(codexDir, 0o500);
    try {
      await switchOff(config, "default-codex");
      await applyProfileConfig(config);
      assert.equal(await hasKey("profile:default-codex"), true);
      assert.ok(readFileSync(codexConfigFile, "utf8").includes(codexToken));
    } finally {
      chmodSync(codexDir, 0o700);
    }
  });
});

test("a save with the gateway stopped keeps the key of a profile it could not restore", { skip: modeTestSkip }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexDir, config }) => {
    chmodSync(codexDir, 0o500);
    try {
      restoreGlobalProfileConfigsOnExit(config.profile.profiles);
      await switchOff(config, "default-codex");
      await reconcileProfileApiKeys(config);
      assert.equal(await hasKey("profile:default-codex"), true);
    } finally {
      chmodSync(codexDir, 0o700);
    }
    await reconcileProfileApiKeys(config);
    assert.equal(await hasKey("profile:default-codex"), false);
  });
});

test("a profile that was never switched on is not restored by a save", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ config }) => {
    assert.deepEqual(await reconcileProfileApiKeys(config), []);
  });
});

test("an apply keeps the helper of a Claude Code profile whose key it kept", { skip: modeTestSkip }, async () => {
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
    const token = (await loadPersistedApiKeys()).find((key) => key.id === "profile:default-claude-code").key;
    const helper = JSON.parse(readFileSync(path.join(claudeDir, "settings.json"), "utf8")).apiKeyHelper.replace(/^"|"$/g, "");
    chmodSync(claudeDir, 0o500);
    try {
      await switchOff(config, "default-claude-code");
      await applyProfileConfig(config);
      assert.equal(await hasKey("profile:default-claude-code"), true);
      assert.ok(existsSync(helper) && readFileSync(helper, "utf8").includes(token), "the settings file still names a helper that answers with the kept key");
    } finally {
      chmodSync(claudeDir, 0o700);
    }
  });
});

test("an apply keeps the helper of a Claude Code profile whose key it kept while another profile stays on, with or without models", { skip: modeTestSkip }, async () => {
  for (const withoutModels of [false, true]) {
    await withAppliedDefaultProfiles(["default-claude-code", "default-codex"], async ({ claudeDir, config }) => {
      const token = (await loadPersistedApiKeys()).find((key) => key.id === "profile:default-claude-code").key;
      const helper = JSON.parse(readFileSync(path.join(claudeDir, "settings.json"), "utf8")).apiKeyHelper.replace(/^"|"$/g, "");
      chmodSync(claudeDir, 0o500);
      try {
        if (withoutModels) {
          config.Providers[0].models = [];
        }
        await switchOff(config, "default-claude-code");
        const result = await applyProfileConfig(config);
        const status = result.clients.find((item) => item.client === "claude-code");
        assert.match(status?.message ?? "", /kept this profile's API key working/, `${withoutModels}: ${JSON.stringify(result.clients)}`);
        assert.equal(await hasKey("profile:default-claude-code"), true, String(withoutModels));
        assert.ok(existsSync(helper) && readFileSync(helper, "utf8").includes(token), `without models ${withoutModels}: the settings file still names a helper that answers with the kept key`);
      } finally {
        chmodSync(claudeDir, 0o700);
      }
    });
  }
});

test("a save leaves a file another enabled profile of the agent still manages", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexToken, config }) => {
    const original = config.profile.profiles.find((profile) => profile.id === "default-codex");
    config.profile.profiles.push({ ...original, id: "second-codex", name: "Second" });
    await switchOff(config, "default-codex");
    assert.deepEqual(await reconcileProfileApiKeys(config), []);
    assert.ok(readFileSync(codexConfigFile, "utf8").includes(codexToken), "the file is left to the profile that still manages it");
    assert.equal(await hasKey("profile:default-codex"), false);
  });
});

test("a save leaves the model catalog another enabled Codex profile in the directory reads", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexDir, config }) => {
    const catalog = path.join(codexDir, "llmr-model-catalog.json");
    assert.equal(existsSync(catalog), true);
    const original = config.profile.profiles.find((profile) => profile.id === "default-codex");
    config.profile.profiles.push({ ...original, configFile: path.join(codexDir, "other.toml"), enabled: true, id: "other-codex", name: "Other" });
    await switchOff(config, "default-codex");
    const statuses = await reconcileProfileApiKeys(config);
    assert.equal(statuses.length, 1, JSON.stringify(statuses));
    assert.equal(existsSync(catalog), true, statuses[0].message);
  });
});

function linkAgentConfigsInto(dotfiles, targets = {}) {
  return ({ claudeDir, codexDir }) => {
    mkdirSync(dotfiles, { recursive: true });
    mkdirSync(claudeDir, { recursive: true });
    mkdirSync(codexDir, { recursive: true });
    for (const [name, content] of Object.entries(targets)) {
      writeFileSync(path.join(dotfiles, name), content);
    }
    symlinkSync(path.join(dotfiles, "codex-config.toml"), path.join(codexDir, "config.toml"));
    symlinkSync(path.join(dotfiles, "claude-settings.json"), path.join(claudeDir, "settings.json"));
  };
}

test("a restore of a config behind a dangling link removes the file LLM Router created and keeps the link", { skip: process.platform === "win32" || !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const dotfiles = path.join(process.env.LLMR_INTERNAL_HOME_DIR ?? "", "dotfiles");
  try {
    await withAppliedDefaultProfiles(["default-codex", "default-claude-code"], async ({ claudeDir, codexDir, codexToken }) => {
      assert.ok(readFileSync(path.join(dotfiles, "codex-config.toml"), "utf8").includes(codexToken));
      await recoverGlobalAgentProfile("default-codex");
      await recoverGlobalAgentProfile("default-claude-code");
      assert.ok(lstatSync(path.join(codexDir, "config.toml")).isSymbolicLink());
      assert.ok(lstatSync(path.join(claudeDir, "settings.json")).isSymbolicLink());
      assert.equal(existsSync(path.join(dotfiles, "codex-config.toml")), false);
      assert.equal(existsSync(path.join(dotfiles, "claude-settings.json")), false);
      assert.deepEqual(filesHolding(dotfiles, codexToken), []);
    }, linkAgentConfigsInto(dotfiles));
  } finally {
    rmSync(dotfiles, { force: true, recursive: true });
  }
});

test("a link whose target exists keeps both after a restore", { skip: process.platform === "win32" || !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const dotfiles = path.join(process.env.LLMR_INTERNAL_HOME_DIR ?? "", "dotfiles");
  const codexOriginal = "model_provider = \"openai\"\n";
  try {
    await withAppliedDefaultProfiles(["default-codex", "default-claude-code"], async ({ claudeDir, codexDir }) => {
      await recoverGlobalAgentProfile("default-codex");
      await recoverGlobalAgentProfile("default-claude-code");
      assert.ok(lstatSync(path.join(codexDir, "config.toml")).isSymbolicLink());
      assert.ok(lstatSync(path.join(claudeDir, "settings.json")).isSymbolicLink());
      assert.equal(readFileSync(path.join(dotfiles, "codex-config.toml"), "utf8"), codexOriginal);
      assert.deepEqual(JSON.parse(readFileSync(path.join(dotfiles, "claude-settings.json"), "utf8")), { permissions: { allow: ["Bash(ls)"] } });
    }, linkAgentConfigsInto(dotfiles, { "claude-settings.json": "{\"permissions\":{\"allow\":[\"Bash(ls)\"]}}\n", "codex-config.toml": codexOriginal }));
  } finally {
    rmSync(dotfiles, { force: true, recursive: true });
  }
});

async function shareCodexDirWithWorkbuddy({ codexDir, config }) {
  config.profile.profiles.push(globalWorkbuddyProfile(codexDir));
  await applyProfileConfig(config);
  await replacePersistedAppConfig(config);
}

test("a Codex restore leaves a config that an enabled Workbuddy profile shares", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    await shareCodexDirWithWorkbuddy(fixture);
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.match(result.status.message, /still manages/);
    assert.match(readFileSync(fixture.codexConfigFile, "utf8"), /\[model_providers\.llm-router\]/);
  });
});

test("a save that switches Codex off leaves the config Workbuddy shares", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    await shareCodexDirWithWorkbuddy(fixture);
    await switchOff(fixture.config, "default-codex");
    await applyProfileConfig(fixture.config);
    const workbuddyKey = (await loadPersistedApiKeys()).find((apiKey) => apiKey.id === "profile:workbuddy-global")?.key;
    const content = readFileSync(fixture.codexConfigFile, "utf8");
    assert.match(content, /\[model_providers\.llm-router\]/);
    assert.ok(workbuddyKey && content.includes(workbuddyKey));
  });
});

test("switching Workbuddy off leaves the config an enabled Codex profile shares", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    await shareCodexDirWithWorkbuddy(fixture);
    await switchOff(fixture.config, "workbuddy-global");
    const applied = await applyProfileConfig(fixture.config);
    const content = readFileSync(fixture.codexConfigFile, "utf8");
    assert.match(content, /\[model_providers\.llm-router\]/);
    assert.ok(content.includes(fixture.codexToken));
    assert.equal(await hasKey("profile:workbuddy-global"), false);
    assert.match(applied.clients.find((status) => status.client === "workbuddy")?.message ?? "", /still manages/);
  });
});

test("switching off both profiles that share a config.toml leaves no config the user never had", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  for (const order of [["default-codex", "workbuddy-global"], ["workbuddy-global", "default-codex"]]) {
    await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
      await shareCodexDirWithWorkbuddy(fixture);
      const keys = (await loadPersistedApiKeys()).map((key) => key.key);
      for (const id of order) {
        await switchOff(fixture.config, id);
        await applyProfileConfig(fixture.config);
      }
      assert.equal(existsSync(fixture.codexConfigFile), false, String(order));
      assert.equal(existsSync(`${fixture.codexConfigFile}.llmr-original`), false, String(order));
      for (const key of keys) {
        assert.deepEqual(filesHolding(fixture.codexDir, key), [], String(order));
      }
    });
  }
});

test("a Codex restore leaves the side files an enabled Workbuddy profile in the same directory reads", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, config }) => {
    config.profile.profiles.push({ ...globalWorkbuddyProfile(undefined), codexHome: undefined, configFile: path.join(codexDir, "workbuddy.toml") });
    await applyProfileConfig(config);
    await replacePersistedAppConfig(config);
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    assert.equal(existsSync(codexConfigFile), false);
    assert.equal(existsSync(path.join(codexDir, "llmr-model-catalog.json")), true);
    assert.equal(existsSync(path.join(codexDir, "llm-router.config.toml")), true);
  });
});

test("a restore of a managed file with no strip, behind a dangling link, keeps the link", { skip: process.platform === "win32" }, () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "llmr-workbuddy-models-link-"));
  try {
    const workbuddyHome = path.join(root, ".workbuddy");
    const target = path.join(root, "dotfiles", "models.json");
    mkdirSync(workbuddyHome, { recursive: true });
    mkdirSync(path.dirname(target), { recursive: true });
    symlinkSync(target, path.join(workbuddyHome, "models.json"));
    const profile = globalWorkbuddyProfile(workbuddyHome);
    writeWorkbuddyModelsConfig(workbuddyHome, profile);
    assert.equal(existsSync(target), true);
    restoreInactiveGlobalProfileConfigs([{ ...profile, enabled: false }]);
    assert.equal(lstatSync(path.join(workbuddyHome, "models.json")).isSymbolicLink(), true);
    assert.equal(existsSync(target), false);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

test("an enabled router-scoped Workbuddy profile does not keep a global Codex config", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, config }) => {
    config.profile.profiles.push({ ...globalWorkbuddyProfile(codexDir), scope: "llmr" });
    await applyProfileConfig(config);
    await replacePersistedAppConfig(config);
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.doesNotMatch(result.status.message, /still manages/);
    assert.equal(existsSync(codexConfigFile), false);
  });
});

test("a save releases the key of a generated-scope profile without a restore status",{ skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ config }) => {
    await switchOff(config, "default-codex");
    assert.deepEqual(await reconcileProfileApiKeys(config), []);
    assert.equal(await hasKey("profile:default-codex"), false);
  }, undefined, {
    applied: false,
    configure: (config) => {
      config.profile.profiles.find((profile) => profile.id === "default-codex").scope = "llmr";
    }
  });
});

test("an apply that leaves ZCode out keeps the key of an enabled ZCode profile", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ config }) => {
    config.profile.profiles.push({ agent: "zcode", enabled: true, env: {}, id: "zcode-kept", model: "Provider/model", name: "ZCode", providerId: "llm-router", scope: "global", surface: "app" });
    await updatePersistedApiKeys((keys) => [...keys, { createdAt: "2026-01-01T00:00:00.000Z", id: "profile:zcode-kept", key: "llmr-profile-zcode-kept", name: "Profile: ZCode" }]);
    await applyProfileConfig(config, { excludeAgents: ["zcode"] });
    assert.equal(await hasKey("profile:zcode-kept"), true);
  });
});

test("one blocked file is reported once", { skip: modeTestSkip }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexDir, config }) => {
    chmodSync(codexDir, 0o500);
    try {
      await switchOff(config, "default-codex");
      const result = await applyProfileConfig(config);
      assert.equal(result.clients.filter((status) => status.client === "codex" && !status.ok).length, 1, JSON.stringify(result.clients));
    } finally {
      chmodSync(codexDir, 0o700);
    }
  });
});

test("a restore that changed a file says so in its status", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ config }) => {
    await switchOff(config, "default-codex");
    const [status] = await reconcileProfileApiKeys(config);
    assert.equal(status.changed, true, JSON.stringify(status));
    assert.deepEqual(await reconcileProfileApiKeys(config), []);
  });
});

test("a disabled profile that was never on reports no change", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ config }) => {
    const codex = (await applyProfileConfig(config)).clients.filter((status) => status.client === "codex");
    assert.equal(codex.some((status) => status.changed === true), false, JSON.stringify(codex));
  });
});

test("a profile that is applied again in the same save reports as enabled", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ config }) => {
    config.profile.profiles.find((profile) => profile.id === "default-codex").name = "Renamed";
    const codex = (await applyProfileConfig(config)).clients.filter((status) => status.client === "codex");
    assert.equal(codex.length, 1, JSON.stringify(codex));
    assert.equal(codex[0].enabled, true);
  });
});

test("a failed apply is written as one line per agent", () => {
  const lines = [];
  warnProfileApplyFailures({ clients: [{ client: "codex", enabled: true, message: "boom", ok: false, path: "/x" }, { client: "pi", enabled: true, message: "fine", ok: true, path: "/y" }] }, (line) => lines.push(line));
  assert.deepEqual(lines, ["[profile:codex] boom"]);
});

test("a later save of a profile switched off long ago reports no change", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ config }) => {
    await switchOff(config, "default-codex");
    await reconcileProfileApiKeys(config);
    await applyProfileConfig(config);
    const later = [...await reconcileProfileApiKeys(config), ...(await applyProfileConfig(config)).clients];
    assert.deepEqual(later.filter((status) => status.changed), [], JSON.stringify(later));
  });
});

test("a merged status keeps the copy another pass over the file named", () => {
  const [merged] = mergeProfileStatuses([
    { changed: true, client: "codex", copy: "/copy", enabled: false, message: "Restored. LLMR kept a copy at /copy.", ok: true, path: "/x" },
    { client: "codex", enabled: true, message: "Codex config is managed by LLMR.", ok: true, path: "/x" }
  ]);
  assert.equal(merged.copy, "/copy");
  assert.ok(merged.message.startsWith("Codex config is managed by LLMR."), merged.message);
  assert.ok(merged.message.includes("/copy"), merged.message);
  assert.doesNotMatch(merged.message, /Restored\./);
});

test("a merged status keeps a failure that a later pass reports", () => {
  const merged = mergeProfileStatuses([
    { client: "codex", enabled: true, message: "Codex config is managed by LLMR.", ok: true, path: "/x" },
    { client: "codex", enabled: false, message: "LLMR could not restore /x", ok: false, path: "/x" }
  ]);
  assert.deepEqual(merged.map((status) => status.ok), [false]);
});

test("a restore that fails leaves the profile's key working, because the agent's file still holds it", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async (t) => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    appendUserCodexTables(fixture);
    t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-21T00:00:00.000Z") });
    const copyInTheWay = path.join(path.dirname(codexWrittenRecordFile(fixture.codexConfigFile)), "config.toml.llmr-backup-2026-11-21T00-00-00-000Z");
    mkdirSync(copyInTheWay, { recursive: true });
    const failed = await recoverGlobalAgentProfile("default-codex");
    assert.equal(failed.status.ok, false);
    assert.doesNotMatch(failed.status.message, /still hold this profile's LLMR key/);
    assert.ok(readFileSync(fixture.codexConfigFile, "utf8").includes(fixture.codexToken));
    assert.deepEqual((await loadPersistedApiKeys()).map((apiKey) => apiKey.key), [fixture.codexToken]);
    assert.equal(existsSync(path.join(fixture.codexDir, "llmr-model-catalog.json")), true);
    rmSync(copyInTheWay, { recursive: true });
    t.mock.timers.reset();
    const restored = await recoverGlobalAgentProfile("default-codex");
    assert.equal(restored.status.ok, true, restored.status.message);
    assert.deepEqual(await loadPersistedApiKeys(), []);
  });
});

test("a restore says so when the user's own settings still hold the profile's key", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const stillHolds = /still hold this profile's LLMR key, which no longer works\.$/;
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexToken }) => {
    writeFileSync(codexConfigFile, `${readFileSync(codexConfigFile, "utf8")}\n[model_providers.mine]\nexperimental_bearer_token = "${codexToken}"\n`);
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    assert.ok(readFileSync(codexConfigFile, "utf8").includes(codexToken));
    assert.match(result.status.message, stillHolds);
    assert.ok(result.status.message.includes(codexConfigFile), result.status.message);
  });
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    appendUserCodexTables(fixture);
    assert.doesNotMatch((await recoverGlobalAgentProfile("default-codex")).status.message, stillHolds);
  });
});

test("a Codex profile file the user wrote after a restore is theirs at the next one", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir }) => {
    await recoverGlobalAgentProfile("default-codex");
    const profileFile = path.join(codexDir, "llm-router.config.toml");
    writeFileSync(profileFile, "approval_policy = \"never\"\n");
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    assert.equal(readFileSync(profileFile, "utf8"), "approval_policy = \"never\"\n");
    assert.equal(existsSync(codexConfigFile), false);
  });
});

test("a line the user added to LLMR's Codex profile file is kept as a copy when their own config already has that table", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  for (const restore of [() => recoverGlobalAgentProfile("default-codex"), (config) => restoreGlobalProfileConfigsOnExit(config.profile.profiles, { manageMarker: true })]) {
    await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, config }) => {
      const profileFile = path.join(codexDir, "llm-router.config.toml");
      assert.deepEqual(safetyCopies(profileFile), []);
      writeFileSync(profileFile, `${readFileSync(profileFile, "utf8")}approval_policy = "never"\n`);
      const result = await restore(config);
      assert.equal(readFileSync(codexConfigFile, "utf8"), userCodexOriginal);
      assert.equal(existsSync(profileFile), false);
      const copies = safetyCopies(profileFile);
      assert.equal(copies.length, 1);
      assert.match(readFileSync(copies[0], "utf8"), /^approval_policy = "never"$/m);
      const message = (result.status ?? result.find((status) => status.client === "codex")).message;
      assert.ok(message.includes(copies[0]), message);
    }, plantCodexOriginal());
  }
});

test("a line from LLMR's Codex profile file is not written as a second table when the user's config has the quoted header", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir }) => {
    const profileFile = path.join(codexDir, "llm-router.config.toml");
    writeFileSync(profileFile, `${readFileSync(profileFile, "utf8")}approval_policy = "never"\n`);
    writeFileSync(codexConfigFile, `${readFileSync(codexConfigFile, "utf8")}\n[profiles."llm-router"]\nsandbox_mode = "read-only"\n`);
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    assert.equal(readFileSync(codexConfigFile, "utf8"), "[profiles.\"llm-router\"]\nsandbox_mode = \"read-only\"\n");
    assert.equal(safetyCopies(profileFile).length, 1);
  });
});

test("a Claude Code restore that fails keeps the profile's key, which the helper script still hands out", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir }) => {
    const settingsFile = path.join(claudeDir, "settings.json");
    const keysBefore = (await loadPersistedApiKeys()).map((apiKey) => apiKey.id);
    assert.deepEqual(keysBefore, ["profile:default-claude-code"]);
    writeFileSync(settingsFile, `${readFileSync(settingsFile, "utf8")}oops`);
    const result = await recoverGlobalAgentProfile("default-claude-code");
    assert.equal(result.status.ok, false);
    assert.deepEqual((await loadPersistedApiKeys()).map((apiKey) => apiKey.id), keysBefore);
    rmSync(settingsFile);
  });
});

test("a restore keeps no copy of LLMR's Codex profile file when the user's own table only reads differently", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = "model_provider = \"openai\"\n\n[profiles.llm-router]\n# mine\napproval_policy = \"never\"\nshow_all_sessions = true\nmodel_provider = \"openai\"\nmodel = \"profile-model\"\n";
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, config }) => {
    await applySecondCodexModel(config);
    const profileFile = path.join(codexDir, "llm-router.config.toml");
    writeFileSync(profileFile, `${readFileSync(profileFile, "utf8")}# a note to myself\n`);
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    assert.equal(readFileSync(codexConfigFile, "utf8"), original);
    assert.deepEqual(safetyCopies(path.join(codexDir, "llm-router.config.toml")), []);
    assert.doesNotMatch(result.status.message, /kept a copy/);
  }, plantCodexOriginal(original));
});

test("a line added to LLMR's Codex profile file is copied even when the user's own table holds the same text inside a string", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = "model_provider = \"openai\"\n\n[profiles.llm-router]\nnotes = \"\"\"\nx = 1\n\"\"\"\n";
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexDir }) => {
    const profileFile = path.join(codexDir, "llm-router.config.toml");
    writeFileSync(profileFile, `${readFileSync(profileFile, "utf8")}x = 1\n`);
    await recoverGlobalAgentProfile("default-codex");
    const copies = safetyCopies(profileFile);
    assert.equal(copies.length, 1);
    assert.match(readFileSync(copies[0], "utf8"), /^x = 1$/m);
  }, plantCodexOriginal(original));
});

test("a profile table the user adds to a Codex config replaces their settings in LLMR's profile file whole, the earlier ones are kept as a copy, and it stays there at the restore", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  for (const [name, { existing, moved }] of Object.entries(awkwardProfileTables)) {
    await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, config }) => {
      const profileFile = path.join(codexDir, "llm-router.config.toml");
      const llmrOnly = readFileSync(profileFile, "utf8");
      writeFileSync(profileFile, `${llmrOnly}${existing}`);
      writeFileSync(codexConfigFile, `${readFileSync(codexConfigFile, "utf8")}\n[profiles.llm-router]\n${moved}\n[mcp_servers.after]\ncommand = "after"\n`);
      const status = (await applyProfileConfig(config)).clients.find((item) => item.client === "codex");
      assert.equal(status.ok, true, name);
      const config1 = readFileSync(codexConfigFile, "utf8");
      assert.doesNotMatch(config1, /^\[profiles\.llm-router\]/m, name);
      assert.equal(config1.includes(moved), false, name);
      assert.match(config1, /\[mcp_servers\.after\]\ncommand = "after"/, name);
      const profile1 = readFileSync(profileFile, "utf8");
      assert.equal(countOf(profile1, moved), 1, `${name}: ${profile1}`);
      assert.equal(profile1.includes(existing), false, name);
      assert.equal(countOf(profile1, "model_provider ="), 1, `${name}: ${profile1}`);
      assert.equal(countOf(profile1, "# LLMR configured model"), countOf(llmrOnly, "# LLMR configured model"), name);
      const copies = safetyCopies(profileFile);
      assert.equal(copies.length, 1, name);
      assert.ok(readFileSync(copies[0], "utf8").includes(existing), name);
      assert.ok(status.message.includes(copies[0]), status.message);
      assert.ok(existsSync(status.copy), name);
      assert.ok(status.message.includes(status.copy), status.message);

      const result = await recoverGlobalAgentProfile("default-codex");
      assert.equal(result.status.ok, true, result.status.message);
      const restored = readFileSync(codexConfigFile, "utf8");
      assert.doesNotMatch(restored, /^\[profiles\.llm-router\]/m, `${name}: ${restored}`);
      assert.equal(restored.includes(moved), false, name);
      assert.match(restored, /\[mcp_servers\.after\]\ncommand = "after"/, name);
      assert.doesNotMatch(restored, /model_providers|LLMR|llmr-/, name);
      assert.equal(readFileSync(profileFile, "utf8"), moved, name);
    });
  }
});

test("a profile table the user adds to a Codex config LLMR created moves to the profile file whole and stays there whole", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  for (const [name, { moved }] of Object.entries(awkwardProfileTables)) {
    for (const profileFileExists of [true, false]) {
      await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, config }) => {
        const profileFile = path.join(codexDir, "llm-router.config.toml");
        if (!profileFileExists) {
          rmSync(profileFile);
        }
        writeFileSync(codexConfigFile, `${readFileSync(codexConfigFile, "utf8")}\n[profiles.llm-router]\n${moved}`);
        await applyProfileConfig(config);
        const profile1 = readFileSync(profileFile, "utf8");
        assert.equal(countOf(profile1, moved), 1, `${name}: ${profile1}`);
        assert.equal(countOf(profile1, "model_provider ="), 1, `${name}: ${profile1}`);
        assert.equal(readFileSync(codexConfigFile, "utf8").includes(moved), false, name);
        assert.deepEqual(safetyCopies(profileFile), [], name);
        await recoverGlobalAgentProfile("default-codex");
        assert.equal(existsSync(codexConfigFile), false, name);
        assert.equal(readFileSync(profileFile, "utf8"), moved, name);
        assert.deepEqual(safetyCopies(profileFile), [], name);
      });
    }
  }
});

test("a moved profile table's own model setting that spans lines comes into the profile file whole", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, config }) => {
    const profileFile = path.join(codexDir, "llm-router.config.toml");
    rmSync(profileFile);
    writeFileSync(codexConfigFile, `${readFileSync(codexConfigFile, "utf8")}\n[profiles.llm-router]\nmodel = [\n  "not-a-model",\n]\nkeep = 1\n`);
    await applyProfileConfig(config);
    const profile = readFileSync(profileFile, "utf8");
    assert.equal(countOf(profile, "model = [\n  \"not-a-model\",\n]"), 1, profile);
    const lines = profile.split("\n");
    assert.equal(lines.filter((line) => /^model\s*=/.test(line)).length, 1);
    assert.equal(lines.includes("keep = 1"), true);
  });
});

test("a restore that writes the original Codex config back says so, and that the user's settings in the profile file were kept", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir }) => {
    const profileFile = path.join(codexDir, "llm-router.config.toml");
    writeFileSync(profileFile, `${readFileSync(profileFile, "utf8")}approval_policy = "never"\n`);
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.message, `Codex config was restored to what it was before LLMR. LLMR's settings were removed from llm-router.config.toml and your own settings in it were kept.${disabledCodexSentence}`);
    assert.equal(readFileSync(codexConfigFile, "utf8"), "model = \"gpt-mine\"\n");
    assert.equal(readFileSync(profileFile, "utf8"), "approval_policy = \"never\"\n");
  }, plantCodexOriginal("model = \"gpt-mine\"\n"));
});

test("a restore of a Codex config nobody added to keeps no copy of LLMR's profile file", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexDir }) => {
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.message, `Codex config was restored to what it was before LLMR.${disabledCodexSentence}`);
    assert.deepEqual(safetyCopies(path.join(codexDir, "llm-router.config.toml")), []);
  }, plantCodexOriginal());
});

test("a Codex restore that cannot remove one of LLMR's side files says which, and still revokes a key no file holds", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    appendUserCodexTables(fixture);
    const catalog = path.join(fixture.codexDir, "llmr-model-catalog.json");
    rmSync(catalog);
    mkdirSync(path.join(catalog, "in-the-way"), { recursive: true });
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, false);
    assert.match(result.status.message, /^LLMR's settings were removed from Codex config and your own settings were kept\./);
    assert.match(result.status.message, /llmr-model-catalog\.json/);
    assert.doesNotMatch(result.status.message, /could not restore/);
    assert.deepEqual(filesHolding(fixture.codexDir, fixture.codexToken), []);
    assert.deepEqual((await loadPersistedApiKeys()).filter((apiKey) => apiKey.id === "profile:default-codex"), []);
    rmSync(catalog, { recursive: true });
  });
});


for (const agent of ["codex", "grok", "kilo", "kimi", "opencode", "pi", "workbuddy", "zcode"]) {
  test(`an empty model on a ${agent} profile names the pass-through provider in no file`, { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
    const profileId = `claude-login-${agent}-catalog`;
    const profileDir = path.join(CONFIGDIR, "profiles", profileId);
    const config = createDefaultAppConfig();
    const login = boundLogin({ api_base_url: "https://example.test", api_key: "llmr-local-agent-login", models: ["claude-sonnet-5"], name: "Claude Code API", type: "anthropic_messages" }, [
      { key: "llmr-local-agent-claude-code-api-claude-code-oauth", providerName: "Claude Code API" },
      { key: "llmr-local-agent-claude-code-api-claude-code-oauth-internal", providerName: "claude-code-api::anthropic_messages" }
    ], "claude-code");
    config.Providers = [
      login.provider,
      { api_base_url: "https://example.test/other", api_key: "sk-other-key-0001", models: ["model"], name: "Other", type: "anthropic_messages" }
    ];
    config.preferredProvider = "Claude Code API";
    config.providerPlugins = login.plugins;
    config.profile.enabled = true;
    config.profile.profiles = [{
      agent,
      codexHome: agent === "zcode" ? path.join(profileDir, "zcode") : "",
      configFormat: "separate_profile_files",
      enabled: true,
      env: {},
      id: profileId,
      model: "",
      name: `${agent} Catalog`,
      scope: "llmr",
      surface: agent === "workbuddy" ? "app" : "cli"
    }];
    const profileFiles = () => filesUnder(CONFIGDIR).filter((file) => file.includes(profileId) && lstatSync(file).isFile());
    try {
      const applied = await applyProfileFixture(config);
      assert.equal(applied.clients[0].ok, true);
      const holding = (value) => profileFiles().filter((file) => readFileSync(file, "utf8").includes(value)).length;
      // The inactive-profile sweep of the same save takes a generated ZCode profile's files for global ones and strips them again.
      assert.ok(agent === "zcode" || holding("Other/model") > 0);
      assert.equal(holding("Claude Code API/"), 0);
    } finally {
      for (const file of profileFiles()) {
        rmSync(file, { force: true });
      }
      rmSync(profileDir, { force: true, recursive: true });
      await updatePersistedApiKeys(() => []);
    }
  });
}

test("a saved Codex original of a file that held only LLMR's servers holds no profile token", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const oldToken = "llmr-profile-oldtokenvalue";
  const original = [
    "# BEGIN LLMR managed ToolHub MCP",
    "[mcp_servers.llmr-toolhub]",
    "command = \"node\"",
    "",
    "[mcp_servers.llmr-toolhub.env]",
    `TOOLHUB_OPENAI_API_KEY = "${oldToken}"`,
    "# END LLMR managed ToolHub MCP",
    ""
  ].join("\n");
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    assert.deepEqual(filesHolding(fixture.codexDir, oldToken), []);
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    assert.deepEqual(filesHolding(fixture.codexDir, oldToken), []);
  }, plantCodexOriginal(original));
});

test("a reserved Codex provider id is refused after it is sanitized", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  for (const providerId of [" openai ", "openai/"]) {
    await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, config }) => {
      const status = await applyProfileConfig(config);
      assert.equal(status.clients.find((client) => client.client === "codex")?.ok, false, providerId);
      assert.equal(readFileSync(codexConfigFile, "utf8"), userCodexOriginal, providerId);
      assert.deepEqual(readdirSync(codexDir), ["config.toml"], providerId);
    }, plantCodexOriginal(), { applied: false, configure: withCodexProviderId(providerId) });
  }
});

test("a Codex apply is refused when the user's config defines a provider LLMR cannot write beside", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const B = 'base_url = "http://127.0.0.1:9/v1"';
  const ownId = /defines the provider "llm-router" without its own \[model_providers\.llm-router\] header/;
  const rootInline = /assigns model_providers as one value at the top of the file/;
  const forms = {
    dottedRoot: [`model_providers.llm-router.name = "Mine"\nmodel_providers.llm-router.${B}\n`, ownId],
    dottedUnderSuper: [`[model_providers]\nllm-router.name = "Mine"\nllm-router.${B}\n`, ownId],
    inlineUnderSuper: [`[model_providers]\nllm-router = { name = "Mine", ${B} }\n`, ownId],
    quotedDottedRoot: [`model_providers."llm-router".name = "Mine"\nmodel_providers."llm-router".${B}\n`, ownId],
    inlineRoot: [`model_providers = { llm-router = { name = "Mine", ${B} } }\n`, rootInline],
    inlineRootOtherId: [`model_providers = { mine = { name = "Mine", ${B} } }\n`, rootInline]
  };
  for (const [name, [original, message]] of Object.entries(forms)) {
    await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, config }) => {
      const codex = (await applyProfileConfig(config)).clients.find((client) => client.client === "codex");
      assert.equal(codex?.ok, false, name);
      assert.match(codex.message, message, name);
      assert.match(codex.message, /LLMR left .* unchanged\./, name);
      assert.equal(readFileSync(codexConfigFile, "utf8"), original, name);
      assert.deepEqual(readdirSync(codexDir), ["config.toml"], name);
    }, plantCodexOriginal(original), { applied: false });
  }
});

test("a Codex apply goes ahead over a provider of another id written with no header", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const B = 'base_url = "http://127.0.0.1:9/v1"';
  const forms = {
    dottedRootOtherId: `model_providers.mine.name = "Mine"\nmodel_providers.mine.${B}\n`,
    inlineUnderSuperOtherId: `[model_providers]\nmine = { name = "Mine", ${B} }\n`
  };
  for (const [name, original] of Object.entries(forms)) {
    await withAppliedDefaultProfiles(["default-codex"], async ({ config }) => {
      const codex = (await applyProfileConfig(config)).clients.find((client) => client.client === "codex");
      assert.equal(codex?.ok, true, name);
    }, plantCodexOriginal(original), { applied: false });
  }
});

test("a provider id that only starts with the profile's id is not refused", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = `model_providers.llm-router-old.name = "Mine"\nmodel_providers.llm-router-old.base_url = "http://127.0.0.1:9/v1"\n`;
  await withAppliedDefaultProfiles(["default-codex"], async ({ config }) => {
    const codex = (await applyProfileConfig(config)).clients.find((client) => client.client === "codex");
    assert.equal(codex?.ok, true, codex?.message);
  }, plantCodexOriginal(original), { applied: false });
});

test("a Codex apply is refused over a headerless provider whose id needs quotes", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = `model_providers."my.router".name = "Mine"\nmodel_providers."my.router".base_url = "http://127.0.0.1:9/v1"\n`;
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, config }) => {
    const codex = (await applyProfileConfig(config)).clients.find((client) => client.client === "codex");
    assert.equal(codex?.ok, false);
    assert.match(codex.message, /without its own \[model_providers\."my\.router"\] header/);
    assert.equal(readFileSync(codexConfigFile, "utf8"), original);
  }, plantCodexOriginal(original), { applied: false, configure: withCodexProviderId("my.router") });
});

test("a Codex apply is refused over a provider of LLMR's id written as an array of tables", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = `[[model_providers.llm-router]]\nname = "Mine"\nbase_url = "http://127.0.0.1:9/v1"\n`;
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, config }) => {
    const codex = (await applyProfileConfig(config)).clients.find((client) => client.client === "codex");
    assert.equal(codex?.ok, false);
    assert.match(codex.message, /defines the provider "llm-router" as an array of tables, \[\[model_providers\.llm-router\]\]/);
    assert.match(codex.message, /LLMR left .* unchanged\./);
    assert.equal(readFileSync(codexConfigFile, "utf8"), original);
    assert.deepEqual(readdirSync(codexDir), ["config.toml"]);
  }, plantCodexOriginal(original), { applied: false });
});

test("a Codex apply goes ahead over an array of tables of another id", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = `[[model_providers.mine]]\nname = "Mine"\nbase_url = "http://127.0.0.1:9/v1"\n`;
  await withAppliedDefaultProfiles(["default-codex"], async ({ config }) => {
    const codex = (await applyProfileConfig(config)).clients.find((client) => client.client === "codex");
    assert.equal(codex?.ok, true, codex?.message);
  }, plantCodexOriginal(original));
});

test("opening a Codex profile whose apply was refused reports the refusal", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ config }) => {
    // An earlier test's launcher would be started by today's code. With none on disk it stops at its own check.
    rmSync(path.join(CONFIGDIR, "bin", "llmr-codex-cli-stdio-default-codex"), { force: true });
    await assert.rejects(
      openProfileFromLlmr(config, { profileId: "default-codex", surface: "cli" }),
      /^Error: Codex does not start with a config that defines its built-in provider "openai"\./
    );
  }, plantCodexOriginal(), {
    applied: false,
    configure: (config) => {
      const profile = config.profile.profiles.find((item) => item.id === "default-codex");
      profile.providerId = "openai";
      // The launcher path is then absolute, so today's code stops at its own check and starts nothing.
      profile.cliMiddleware = true;
    }
  });
});

test("the Open guard finds only an enabled failure of the profile's own agent on its own file", () => {
  const file = path.join(os.tmpdir(), "llmr-open-guard", "config.toml");
  const profile = { agent: "codex", configFile: file, enabled: true, env: {}, id: "codex-guard", model: "", name: "Codex", scope: "global", surface: "cli" };
  const failed = { client: "codex", enabled: true, message: "refused", ok: false, path: file };
  const find = (...clients) => profileApplyFailure({ clients }, profile);
  assert.equal(find({ ...failed, path: path.join(os.tmpdir(), "llmr-open-guard", "other.toml") }), undefined);
  assert.equal(find({ ...failed, client: "claude-code" }), undefined);
  assert.equal(find({ ...failed, enabled: false }), undefined);
  assert.equal(find({ ...failed, ok: true }), undefined);
  assert.equal(find({ ...failed, ok: true, message: "fine" }, failed), failed);
});

test("the Open guard lets the Claude app open after a failed Claude Code apply, and no other app", () => {
  const claude = { agent: "claude-code", enabled: true, env: {}, id: "claude-guard", model: "", name: "Claude", scope: "global", surface: "app" };
  const claudeFailed = { client: "claude-code", enabled: true, message: "pinned", ok: false, path: resolveClaudeCodeSettingsFile(CONFIGDIR, claude) };
  assert.equal(profileApplyFailure({ clients: [claudeFailed] }, claude, "cli"), claudeFailed);
  assert.equal(profileApplyFailure({ clients: [claudeFailed] }, claude), claudeFailed);
  assert.equal(profileApplyFailure({ clients: [claudeFailed] }, claude, "app"), undefined);
  const file = path.join(os.tmpdir(), "llmr-open-guard", "config.toml");
  const codex = { agent: "codex", configFile: file, enabled: true, env: {}, id: "codex-guard", model: "", name: "Codex", scope: "global", surface: "app" };
  const codexFailed = { client: "codex", enabled: true, message: "refused", ok: false, path: file };
  assert.equal(profileApplyFailure({ clients: [codexFailed] }, codex, "app"), codexFailed);
});

test("a Codex apply over a config that cannot be read reports it and does not throw", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ config }) => {
    const codex = (await applyProfileConfig(config)).clients.find((client) => client.client === "codex");
    assert.equal(codex?.ok, false);
    assert.match(codex.message, /EISDIR/);
  }, ({ codexDir }) => mkdirSync(path.join(codexDir, "config.toml"), { recursive: true }), { applied: false, parseAfter: false });
});

test("the latest apply's failures are kept for the window and cleared by a clean apply", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ config }) => {
    await applyProfileConfig(config);
    assert.deepEqual(latestProfileApplyFailures().map((status) => [status.client, status.ok]), [["codex", false]]);
    assert.match(latestProfileApplyFailures()[0].message, /built-in provider "openai"/);
    withCodexProviderId("llm-router")(config);
    await applyProfileConfig(config);
    assert.deepEqual(latestProfileApplyFailures(), []);
  }, plantCodexOriginal(), { applied: false, configure: withCodexProviderId("openai") });
});

test("a config 9.1.0 already doubled is refused on the next apply, and the switch-off removes LLMR's table", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, config }) => {
    const doubled = `model_providers.llm-router.name = "Mine"\n${readFileSync(codexConfigFile, "utf8")}`;
    writeFileSync(codexConfigFile, doubled);
    const codex = (await applyProfileConfig(config)).clients.find((client) => client.client === "codex");
    assert.equal(codex?.ok, false);
    assert.match(codex.message, /without its own \[model_providers\.llm-router\] header/);
    assert.equal(readFileSync(codexConfigFile, "utf8"), doubled);
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    const restored = readFileSync(codexConfigFile, "utf8");
    assert.doesNotMatch(restored, /\[model_providers\.llm-router\]/);
    assert.doesNotMatch(restored, /llmr-profile-/);
    assert.equal(countOf(restored, 'model_providers.llm-router.name = "Mine"\n'), 1);
  }, plantCodexOriginal(), { parseAfter: false });
});

test("a disabled Codex profile with a reserved provider id beside the enabled one is not refused", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ config }) => {
    const status = await applyProfileConfig(config);
    const codex = status.clients.filter((client) => client.client === "codex");
    // Both profiles name one file, so their statuses merge, and a refusal of either would be the one kept.
    assert.equal(codex.length, 1);
    assert.deepEqual(codex.map((client) => client.ok), [true], codex.map((client) => client.message).join("; "));
  }, plantCodexOriginal(), {
    configure: (config) => {
      const enabled = config.profile.profiles.find((profile) => profile.id === "default-codex");
      config.profile.profiles.push({ ...enabled, enabled: false, id: "old-openai-codex", name: "Old", providerId: "openai" });
    }
  });
});

test("a Workbuddy profile under a provider id Codex reserves is still applied", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const workbuddyHome = path.join(process.env.LLMR_INTERNAL_HOME_DIR, ".workbuddy-reserved");
  mkdirSync(workbuddyHome, { recursive: true });
  try {
    await withAppliedDefaultProfiles(["default-codex"], async ({ config }) => {
      const status = await applyProfileConfig(config);
      const workbuddy = status.clients.find((client) => client.client === "workbuddy");
      assert.equal(workbuddy?.ok, true, workbuddy?.message);
    }, undefined, {
      configure: (config) => {
        config.profile.profiles.push({ agent: "workbuddy", codexHome: workbuddyHome, enabled: true, env: {}, id: "workbuddy-reserved", model: "gpt-5-codex", name: "WorkBuddy", providerId: "openai", scope: "global", surface: "app" });
      }
    });
  } finally {
    rmSync(workbuddyHome, { force: true, recursive: true });
  }
});

test("a merged status keeps one status per agent when two agents share a file", () => {
  const merged = mergeProfileStatuses([
    { client: "codex", enabled: false, message: "Codex config was restored.", ok: true, path: "/x" },
    { client: "workbuddy", enabled: true, message: "Workbuddy config is managed by LLMR.", ok: true, path: "/x" }
  ]);
  assert.deepEqual(merged.map((status) => status.client), ["codex", "workbuddy"]);
});

test("a merged status names the copy another pass kept in its own message", () => {
  const [merged] = mergeProfileStatuses([
    { changed: true, client: "codex", copy: "/copy", enabled: false, message: "Restored. LLMR kept a copy at /copy.", ok: true, path: "/x" },
    { client: "codex", enabled: true, message: "Codex config is managed by LLMR.", ok: true, path: "/x" }
  ]);
  assert.equal(merged.message, "Codex config is managed by LLMR. LLMR kept a copy of what you had at /copy.");
  const [unpunctuated] = mergeProfileStatuses([
    { client: "codex", copy: "/copy", enabled: false, message: "Restored.", ok: true, path: "/x" },
    { client: "codex", enabled: true, message: "EISDIR: illegal operation on a directory, read", ok: false, path: "/x" }
  ]);
  assert.equal(unpunctuated.message, "EISDIR: illegal operation on a directory, read. LLMR kept a copy of what you had at /copy.");
});

test("a status that names its own copy is not repeated by the merge", () => {
  const status = { client: "codex", copy: "/copy", enabled: true, message: "Managed. LLMR kept a copy at /copy.", ok: true, path: "/x" };
  assert.deepEqual(mergeProfileStatuses([status, { client: "codex", enabled: false, message: "Absent.", ok: true, path: "/x" }]), [status]);
});

test("a merged status keeps the pass that changed the file over an earlier one that did not", () => {
  const [merged] = mergeProfileStatuses([
    { client: "codex", enabled: false, message: "Codex config is absent, so LLMR had nothing to restore.", ok: true, path: "/x" },
    { changed: true, client: "codex", enabled: false, message: "Codex config was removed because it did not exist before LLMR.", ok: true, path: "/x" }
  ]);
  assert.equal(merged.changed, true, merged.message);
});

test("a merged status treats a home-relative path and its resolved path as one file", () => {
  const merged = mergeProfileStatuses([
    { client: "codex", enabled: false, message: "first", ok: true, path: "~/.codex/config.toml" },
    { client: "codex", enabled: false, message: "second", ok: true, path: path.join(process.env.LLMR_INTERNAL_HOME_DIR ?? os.homedir(), ".codex", "config.toml") }
  ]);
  assert.equal(merged.length, 1, JSON.stringify(merged));
});

test("an apply with no gateway model still reports the restore of a profile just switched off", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-claude-code", "default-codex"], async ({ config }) => {
    await switchOff(config, "default-codex");
    config.Providers = [];
    const codex = (await applyProfileConfig(config)).clients.filter((status) => status.client === "codex");
    assert.equal(codex.some((status) => status.changed), true, JSON.stringify(codex));
  });
});

test("a save beside a running apply restores a switched-off profile once", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ config }) => {
    await switchOff(config, "default-codex");
    const [applied, released] = await Promise.all([applyProfileConfig(config), reconcileProfileApiKeys(config)]);
    assert.deepEqual(released, []);
    assert.equal(applied.clients.filter((status) => status.client === "codex" && status.changed).length, 1, JSON.stringify(applied.clients));
  });
});

test("a save reports a restore that throws and keeps that profile's key", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ config }) => {
    const zcodeHome = path.join(process.env.LLMR_INTERNAL_HOME_DIR, ".zcode");
    mkdirSync(path.join(zcodeHome, "cli", "config.json"), { recursive: true });
    try {
      config.profile.profiles.push({ agent: "zcode", enabled: false, env: {}, id: "zcode-off", model: "Provider/model", name: "ZCode", providerId: "llm-router", scope: "global", surface: "app" });
      await replacePersistedAppConfig(config);
      await updatePersistedApiKeys((keys) => [...keys, { createdAt: "2026-01-01T00:00:00.000Z", id: "profile:zcode-off", key: "llmr-profile-zcode-off", name: "Profile: ZCode" }]);
      const statuses = await reconcileProfileApiKeys(config);
      assert.deepEqual(statuses.map((status) => [status.client, status.ok]), [["zcode", false]], JSON.stringify(statuses));
      assert.match(statuses[0].message, /[.!?] LLMR kept this profile's API key working/, statuses[0].message);
      assert.equal(await hasKey("profile:zcode-off"), true);
    } finally {
      rmSync(zcodeHome, { force: true, recursive: true });
    }
  });
});

test("a save that restores a profile names the copy it kept in its status", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexDir, config }) => {
    const profileFile = path.join(codexDir, "llm-router.config.toml");
    writeFileSync(profileFile, `${readFileSync(profileFile, "utf8")}approval_policy = "never"\n`);
    await switchOff(config, "default-codex");
    const [status] = await reconcileProfileApiKeys(config);
    assert.deepEqual(status.copy ? [status.copy] : [], safetyCopies(profileFile), status.message);
    assert.ok(status.message.includes(status.copy), status.message);
  }, plantCodexOriginal());
});

test("a save that restores a ZCode profile just switched off says it changed the file", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const zcodeHome = path.join(process.env.LLMR_INTERNAL_HOME_DIR, ".zcode");
  try {
    await withAppliedDefaultProfiles(["default-codex"], async ({ config }) => {
      assert.ok(existsSync(path.join(zcodeHome, "cli", "config.json")), "the apply wrote ZCode's config");
      await switchOff(config, "zcode-on");
      const zcode = (await reconcileProfileApiKeys(config)).filter((status) => status.client === "zcode");
      assert.equal(zcode.length, 1, JSON.stringify(zcode));
      assert.equal(zcode[0].changed, true, zcode[0].message);
    }, undefined, {
      configure: (config) => {
        config.profile.profiles.push({ agent: "zcode", enabled: true, env: {}, id: "zcode-on", model: "Provider/model", name: "ZCode", providerId: "llm-router", scope: "global", surface: "app" });
      }
    });
  } finally {
    rmSync(zcodeHome, { force: true, recursive: true });
  }
});

test("a save after the user deleted a Codex config LLMR created leaves it deleted, keeps their profile settings in the profile file and says it changed that file", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, config }) => {
    writeFileSync(codexConfigFile, `${readFileSync(codexConfigFile, "utf8")}\n[profiles.llm-router]\napproval_policy = "never"\n`);
    await applyProfileConfig(config);
    rmSync(codexConfigFile);
    await switchOff(config, "default-codex");
    const [status] = await reconcileProfileApiKeys(config);
    assert.equal(existsSync(codexConfigFile), false);
    assert.equal(readFileSync(path.join(codexDir, "llm-router.config.toml"), "utf8"), "approval_policy = \"never\"\n");
    assert.equal(status.changed, true, status.message);
    assert.equal(status.message, `Codex config is already absent, as before LLMR. LLMR's settings were removed from llm-router.config.toml and your own settings in it were kept.${disabledCodexSentence}`);
  });
});

test("a Codex config the user deletes after a sweep gave it back is not written again by the restore, and their settings stay in the profile file", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, config }) => {
    const profileFile = path.join(codexDir, "llm-router.config.toml");
    writeFileSync(profileFile, `${readFileSync(profileFile, "utf8")}sandbox_mode = "read-only"\n`);
    const profile = config.profile.profiles.find((item) => item.id === "default-codex");
    restoreInactiveGlobalProfileConfigs([{ ...profile, enabled: false }]);
    assert.equal(readFileSync(codexConfigFile, "utf8"), "model = \"gpt-mine\"\n");
    assert.equal(existsSync(profileFile), true);
    rmSync(codexConfigFile);
    await switchOff(config, "default-codex");
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.ok, true, result.status.message);
    assert.equal(existsSync(codexConfigFile), false);
    assert.equal(readFileSync(profileFile, "utf8"), "sandbox_mode = \"read-only\"\n");
    assert.deepEqual(readdirSync(codexDir), ["llm-router.config.toml"]);
    assert.match(result.status.message, /^Codex config was deleted after LLMR gave it back, so LLMR left it deleted\. LLMR's copies of it are in .+\. Profile is disabled\. LLMR's settings were removed from llm-router\.config\.toml and your own settings in it were kept\.$/);
  }, plantCodexOriginal("model = \"gpt-mine\"\n"));
});

test("the user's settings a Codex restore left in the profile file are still there after the profile is switched on and off again", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir, config }) => {
    const profileFile = path.join(codexDir, "llm-router.config.toml");
    writeFileSync(profileFile, `${readFileSync(profileFile, "utf8")}sandbox_mode = "read-only"\n\n[features]\nweb_search = true\n`);
    await recoverGlobalAgentProfile("default-codex");
    const kept = "sandbox_mode = \"read-only\"\n\n[features]\nweb_search = true\n";
    assert.equal(readFileSync(profileFile, "utf8"), kept);
    assert.deepEqual(safetyCopies(profileFile), []);
    config.profile.profiles.find((item) => item.id === "default-codex").enabled = true;
    await applyProfileConfig(config);
    assert.match(readFileSync(profileFile, "utf8"), /^model_provider = "llm-router"$/m);
    await replacePersistedAppConfig(config);
    const result = await recoverGlobalAgentProfile("default-codex");
    assert.equal(result.status.message, `Codex config was restored to what it was before LLMR.${disabledCodexSentence}`);
    assert.equal(readFileSync(profileFile, "utf8"), kept);
    assert.equal(readFileSync(codexConfigFile, "utf8"), "model = \"gpt-mine\"\n");
    assert.deepEqual(readdirSync(codexDir).sort(), ["config.toml", "config.toml.llmr-original", "llm-router.config.toml"]);
  }, plantCodexOriginal("model = \"gpt-mine\"\n"));
});

test("a Codex restore that gives back a config with the user's own profile table removes the profile file and keeps what the table lacks as a copy", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  for (const [added, copies] of [["", 0], ["sandbox_mode = \"danger-full-access\"\n", 0], ["approval_policy = \"never\"\n", 1], ["\n[features]\nweb_search = true\n", 1]]) {
    await withAppliedDefaultProfiles(["default-codex"], async ({ codexConfigFile, codexDir }) => {
      const profileFile = path.join(codexDir, "llm-router.config.toml");
      writeFileSync(profileFile, `${readFileSync(profileFile, "utf8")}${added}`);
      const result = await recoverGlobalAgentProfile("default-codex");
      assert.equal(readFileSync(codexConfigFile, "utf8"), "model = \"gpt-mine\"\n\n[profiles.llm-router]\nsandbox_mode = \"danger-full-access\"\n", added);
      assert.equal(existsSync(profileFile), false, added);
      assert.equal(safetyCopies(profileFile).length, copies, added);
      assert.equal(result.status.message.includes("were kept"), false, result.status.message);
      assert.equal(result.status.message.includes("LLMR kept a copy of what else you had in llm-router.config.toml at"), copies === 1, result.status.message);
    }, plantCodexOriginal("model = \"gpt-mine\"\n\n[profiles.llm-router]\nsandbox_mode = \"danger-full-access\"\n"));
  }
});

test("a re-enable whose record could not be written is still undone when the profile is switched off", { skip: modeTestSkip }, async () => {
  const user = { env: { ANTHROPIC_DEFAULT_OPUS_MODEL: "my-opus" }, permissions: { allow: ["Bash(ls)"] } };
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
    const profile = config.profile.profiles.find((item) => item.id === "default-claude-code");
    const stateDir = path.join(CONFIGDIR, "profiles", "default-claude-code", "claude");
    await switchClaudeCodeOff(config);
    await applyProfileConfig(config);
    profile.enabled = true;
    await replacePersistedAppConfig(config);
    chmodSync(stateDir, 0o500);
    try {
      const failed = (await applyProfileConfig(config)).clients.find((client) => client.client === "claude-code");
      assert.equal(failed.ok, false, failed.message);
    } finally {
      chmodSync(stateDir, 0o700);
    }
    await switchClaudeCodeOff(config);
    await applyProfileConfig(config);
    const settings = readClaudeSettings(claudeDir);
    assert.equal(settings.apiKeyHelper, undefined, JSON.stringify(settings));
    assert.equal(JSON.stringify(settings).includes("127.0.0.1"), false, JSON.stringify(settings));
    assert.deepEqual(settings.permissions, user.permissions);
  }, plantUserClaudeSettings(user));
});

test("switching Claude Code on again records what the file holds then, after a switch-off that found the user's own file already back", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const user = { env: { ANTHROPIC_BASE_URL: corpUrl, ANTHROPIC_MODEL: "my-model" }, permissions: { allow: ["Bash(ls)"] } };
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
    const file = path.join(claudeDir, "settings.json");
    const profile = config.profile.profiles.find((item) => item.id === "default-claude-code");
    // A dotfiles tool, or the user, puts the user's own file back while LLM Router holds it.
    writeFileSync(file, `${JSON.stringify(user)}\n`);
    await switchClaudeCodeOff(config);
    await applyProfileConfig(config);
    assert.deepEqual(readClaudeSettings(claudeDir), user);
    const edited = { env: { ANTHROPIC_BASE_URL: "https://new-corp.example.test", ANTHROPIC_MODEL: "my-model-2" }, permissions: { allow: ["Bash(ls)"] } };
    writeFileSync(file, `${JSON.stringify(edited)}\n`);
    profile.enabled = true;
    await replacePersistedAppConfig(config);
    await applyProfileConfig(config);
    await switchClaudeCodeOff(config);
    await applyProfileConfig(config);
    assert.deepEqual(readClaudeSettings(claudeDir), edited);
  }, plantUserClaudeSettings(user));
});

test("a save keeps what the user changes after a switch-off that found their own file already back", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const user = { env: { ANTHROPIC_MODEL: "my-model", NO_PROXY: "localhost,corp.internal" }, permissions: { allow: ["Bash(ls)"] } };
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
    const file = path.join(claudeDir, "settings.json");
    writeFileSync(file, `${JSON.stringify(user)}\n`);
    await switchClaudeCodeOff(config);
    await applyProfileConfig(config);
    assert.deepEqual(readClaudeSettings(claudeDir), user);
    const edited = { env: { ANTHROPIC_DEFAULT_SONNET_MODEL: "my-sonnet", ANTHROPIC_MODEL: "my-model-2", NO_PROXY: "corp.internal,127.0.0.1" }, permissions: { allow: ["Bash(ls)"] } };
    writeFileSync(file, `${JSON.stringify(edited)}\n`);
    const before = readdirSync(claudeDir).length;
    await applyProfileConfig(config);
    assert.deepEqual(readClaudeSettings(claudeDir), edited);
    assert.equal(readdirSync(claudeDir).length, before, "a later save makes no new copy");
  }, plantUserClaudeSettings(user));
});

test("a save keeps a model the user adds after a switch-off that found nothing of LLM Router's", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const user = { permissions: { allow: ["Bash(ls)"] } };
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
    const file = path.join(claudeDir, "settings.json");
    writeFileSync(file, `${JSON.stringify(user)}\n`);
    await switchClaudeCodeOff(config);
    await applyProfileConfig(config);
    const edited = { env: { ANTHROPIC_MODEL: "my-model" }, permissions: { allow: ["Bash(ls)"] } };
    writeFileSync(file, `${JSON.stringify(edited)}\n`);
    await applyProfileConfig(config);
    assert.deepEqual(readClaudeSettings(claudeDir), edited);
  }, plantUserClaudeSettings(user));
});

test("a switch-off over a settings file that does not parse leaves LLM Router's values for a later save to remove once it parses", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const user = { permissions: { allow: ["Bash(ls)"] } };
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
    const file = path.join(claudeDir, "settings.json");
    const taken = readFileSync(file, "utf8");
    writeFileSync(file, "{ \"permissions\": ");
    await switchClaudeCodeOff(config);
    await applyProfileConfig(config);
    writeFileSync(file, taken);
    await applyProfileConfig(config);
    assert.deepEqual(readClaudeSettings(claudeDir), user);
  }, plantUserClaudeSettings(user));
});

test("switching Claude Code off gives back what it displaced when the user deleted the env block and no apply ran since", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const user = { env: { ANTHROPIC_BASE_URL: corpUrl, ANTHROPIC_DEFAULT_OPUS_MODEL: "my-opus" }, permissions: { allow: ["Bash(ls)"] } };
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
    const { env: _env, ...withoutEnv } = readClaudeSettings(claudeDir);
    writeFileSync(path.join(claudeDir, "settings.json"), `${JSON.stringify(withoutEnv)}\n`);
    await switchClaudeCodeOff(config);
    await applyProfileConfig(config);
    assert.deepEqual(readClaudeSettings(claudeDir), user);
  }, plantUserClaudeSettings(user));
});

test("a Claude login takeover whose env block the user deleted gives back what it displaced with no apply in between", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const user = { env: { ANTHROPIC_BASE_URL: corpUrl, ANTHROPIC_DEFAULT_OPUS_MODEL: "my-opus" }, permissions: { allow: ["Bash(ls)"] } };
  await cleanClaudeLoginFixture();
  try {
    await withClaudeLoginProfile("login-env-deleted-no-apply", async ({ apply, readSettings, switchOff: off, userSettingsFile }) => {
      await apply();
      const { env: _env, ...withoutEnv } = readSettings();
      writeFileSync(userSettingsFile, `${JSON.stringify(withoutEnv)}\n`);
      await off();
      assert.deepEqual(readSettings(), user);
    }, { beforeApply: writeUserClaudeSettings(user) });
  } finally {
    await cleanClaudeLoginFixture();
  }
});

test("a save leaves a restored file alone when the profile reaches ~/.claude through a linked folder", { skip: modeTestSkip }, async () => {
  const user = { env: { NO_PROXY: "corp.internal" }, permissions: { allow: ["Bash(ls)"] } };
  const link = path.join(process.env.LLMR_INTERNAL_HOME_DIR ?? "", "claude-link");
  try {
    await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
      await switchClaudeCodeOff(config);
      await applyProfileConfig(config);
      assert.deepEqual(readClaudeSettings(claudeDir), user);
      const edited = { env: { CLAUDE_CODE_DISABLE_UNKNOWN_MODEL_WINDOW_ENFORCEMENT: "1", NO_PROXY: "localhost,corp.internal" }, permissions: { allow: ["Bash(ls)"] } };
      writeFileSync(path.join(claudeDir, "settings.json"), `${JSON.stringify(edited)}\n`);
      await applyProfileConfig(config);
      assert.deepEqual(readClaudeSettings(claudeDir), edited);
    }, ({ claudeDir }) => {
      plantUserClaudeSettings(user)({ claudeDir });
      rmSync(link, { force: true });
      symlinkSync(claudeDir, link);
    }, { configure: (config) => { config.profile.profiles.find((item) => item.id === "default-claude-code").settingsFile = path.join(link, "settings.json"); } });
  } finally {
    rmSync(link, { force: true });
  }
});

for (const agent of ["opencode", "kilo"]) {
  test(`a ${agent} config the user deletes after a finished restore is not written back from its original`, { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
    const original = `${JSON.stringify({ theme: "dark" }, null, 2)}\n`;
    await withProviderJsonProfile(async ({ apply, file, restore, root }) => {
      apply();
      restore();
      assert.equal(readFileSync(file, "utf8"), original);
      assert.equal(existsSync(`${file}.llmr-original`), true);
      assert.equal(restore().ok, true, "a pass with nothing to give back");
      rmSync(file);
      const status = restore();
      assert.equal(status.ok, true, status.message);
      assert.equal(existsSync(file), false, "the file the user deleted stays deleted");
      assert.deepEqual(readdirSync(root), [], "nothing a later restore could write back is left beside it");
      const copies = safetyCopies(file);
      assert.deepEqual(copies.map((copy) => readFileSync(copy, "utf8")), [original]);
      assert.equal(status.message, `${agent === "kilo" ? "Kilo CLI" : "OpenCode"} config was deleted after LLMR gave it back, so LLMR left it deleted. LLMR's copies of it are in ${path.dirname(copies[0])}. Profile is disabled.`);
      assert.equal(apply().ok, true);
      assert.equal(restore().ok, true);
      assert.equal(existsSync(file), false, "a later switch-on and switch-off does not bring it back");
    }, { agent, original });
  });
}

test("a Pi models.json the user deletes after a finished restore is not written back by the next sweep", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedPiProfile(async ({ apply, piModels, profile }) => {
    assert.equal(apply().ok, true);
    restoreInactiveGlobalProfileConfigs([{ ...profile, enabled: false }]);
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(piModels, "utf8")).providers), ["my-ollama"]);
    rmSync(piModels);
    assert.deepEqual(restoreInactiveGlobalProfileConfigs([{ ...profile, enabled: false }]), []);
    assert.equal(existsSync(piModels), false, "the file the user deleted stays deleted");
  });
});

test("a ZCode config the user deletes after a finished restore is not written back from its original", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withZcodeProfile(async ({ apply, files, restore }) => {
    assert.equal(apply().ok, true);
    assert.equal(restore().ok, true);
    assert.equal(readFileSync(files.cli, "utf8"), zcodeCliOriginal);
    rmSync(files.cli);
    assert.equal(restore().ok, true);
    assert.equal(existsSync(files.cli), false, "the file the user deleted stays deleted");
  }, { cli: zcodeCliOriginal });
});

test("a config.toml with an original that the user deletes after a restore is not written back by the next sweep", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = "model = \"gpt-5\"\n";
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    await recoverGlobalAgentProfile("default-codex");
    assert.equal(readFileSync(fixture.codexConfigFile, "utf8"), original);
    assert.equal(existsSync(`${fixture.codexConfigFile}.llmr-original`), true);
    rmSync(fixture.codexConfigFile);
    const profile = fixture.config.profile.profiles.find((item) => item.id === "default-codex");
    assert.deepEqual(restoreInactiveGlobalProfileConfigs([{ ...profile, enabled: false }]), []);
    assert.equal(existsSync(fixture.codexConfigFile), false, "the file the user deleted stays deleted");
  }, ({ codexDir }) => {
    mkdirSync(codexDir, { recursive: true });
    writeFileSync(path.join(codexDir, "config.toml"), original);
  });
});

test("a Claude Code settings.json the user deleted during the takeover comes back from its original", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = "{\"permissions\":{\"allow\":[\"Bash(ls)\"]}}\n";
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir }) => {
    const file = path.join(claudeDir, "settings.json");
    assert.notEqual(readFileSync(file, "utf8"), original);
    rmSync(file);
    await recoverGlobalAgentProfile("default-claude-code");
    assert.equal(existsSync(file), true, "the original comes back");
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), JSON.parse(original));
  }, ({ claudeDir }) => {
    mkdirSync(claudeDir, { recursive: true });
    writeFileSync(path.join(claudeDir, "settings.json"), original);
  });
});

test("a Codex config.toml the user deleted during the takeover comes back from its original", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = "model = \"gpt-5\"\n";
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    rmSync(fixture.codexConfigFile);
    await recoverGlobalAgentProfile("default-codex");
    assert.equal(existsSync(fixture.codexConfigFile), true, "the original comes back");
    assert.equal(readFileSync(fixture.codexConfigFile, "utf8"), original);
  }, ({ codexDir }) => {
    mkdirSync(codexDir, { recursive: true });
    writeFileSync(path.join(codexDir, "config.toml"), original);
  });
});

test("a config deleted during a takeover comes back when the profile is switched off through a linked folder", { skip: process.platform === "win32" || !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = `${JSON.stringify({ theme: "dark" }, null, 2)}\n`;
  await withProviderJsonRoot(async (root) => {
    const real = path.join(root, "real");
    const link = path.join(root, "link");
    mkdirSync(real);
    symlinkSync(real, link);
    const file = path.join(real, "opencode.jsonc");
    const linked = path.join(link, "opencode.jsonc");
    writeFileSync(file, original);
    const run = (configFile, enabled) => {
      const profile = { ...providerJsonProfile("opencode", configFile), enabled };
      return applyProfileRuntimeConfig(providerJsonConfig([profile]), profile, providerJsonKey);
    };
    run(file, true);
    assert.equal(run(linked, false).ok, true);
    assert.equal(readFileSync(file, "utf8"), original);
    run(file, true);
    rmSync(file);
    assert.equal(run(linked, false).ok, true);
    assert.equal(existsSync(file), true, "the original comes back");
    assert.equal(readFileSync(file, "utf8"), original);
  });
});

const themeOriginal = `${JSON.stringify({ theme: "dark" }, null, 2)}\n`;
const deletedDuringTakeover = {
  kilo: (run) => withProviderJsonProfile(run, { agent: "kilo", original: themeOriginal }),
  opencode: (run) => withProviderJsonProfile(run, { original: themeOriginal }),
  pi: (run) => withAppliedPiProfile(({ apply, piModels, profile }) => run({ apply, file: piModels, restore: () => restoreInactiveGlobalProfileConfigs([{ ...profile, enabled: false }]) })),
  zcode: (run) => withZcodeProfile(({ apply, files, restore }) => run({ apply, file: files.cli, restore }), { cli: zcodeCliOriginal })
};

for (const [agent, withProfile] of Object.entries(deletedDuringTakeover)) {
  test(`a ${agent} config the user deleted during the takeover comes back from its original`, { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
    await withProfile(async ({ apply, file, restore }) => {
      const original = readFileSync(file, "utf8");
      apply();
      rmSync(file);
      restore();
      assert.equal(existsSync(file), true, "the original comes back");
      assert.equal(readFileSync(file, "utf8"), original);
    });
  });

  test(`a ${agent} config deleted during a takeover whose record is lost or damaged comes back from its original`, { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
    for (const damage of [(record) => rmSync(path.dirname(record), { recursive: true }), (record) => writeFileSync(record, "{\"edited\":fal")]) {
      await withProfile(async ({ apply, file, restore }) => {
        const original = readFileSync(file, "utf8");
        apply();
        damage(codexWrittenRecordFile(file));
        rmSync(file);
        restore();
        assert.equal(existsSync(file), true, "the original comes back");
        assert.equal(readFileSync(file, "utf8"), original);
      });
    }
  });
}

test("a Codex config.toml deleted during a takeover whose record is lost or damaged comes back from its original", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = "model = \"gpt-5\"\n";
  for (const damage of [(record) => rmSync(path.dirname(record), { recursive: true }), (record) => writeFileSync(record, "{\"edited\":fal")]) {
    await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
      damage(codexWrittenRecordFile(fixture.codexConfigFile));
      rmSync(fixture.codexConfigFile);
      const profile = fixture.config.profile.profiles.find((item) => item.id === "default-codex");
      const statuses = restoreInactiveGlobalProfileConfigs([{ ...profile, enabled: false }]);
      assert.match(String(statuses[0]?.message), /was restored to what it was before LLMR/);
      assert.equal(readFileSync(fixture.codexConfigFile, "utf8"), original);
    }, ({ codexDir }) => {
      mkdirSync(codexDir, { recursive: true });
      writeFileSync(path.join(codexDir, "config.toml"), original);
    });
  }
});

test("a config given back by a restore made before LLM Router marked it comes back once, and the next delete stays", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = `${JSON.stringify({ theme: "dark" }, null, 2)}\n`;
  await withProviderJsonProfile(async ({ apply, file, restore }) => {
    apply();
    restore();
    rmSync(path.dirname(codexWrittenRecordFile(file)), { force: true, recursive: true });
    rmSync(file);
    restore();
    assert.equal(existsSync(file), true, "with nothing to say who deleted it, the original comes back");
    assert.equal(readFileSync(file, "utf8"), original);
    rmSync(file);
    assert.equal(restore().ok, true);
    assert.equal(existsSync(file), false, "the file the user deleted stays deleted");
  }, { original });
});

test("a mark that names another file does not leave a config deleted during the takeover absent", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore }) => {
    apply();
    writeFileSync(codexWrittenRecordFile(file), `${JSON.stringify({ file: path.join(path.dirname(file), "another.jsonc"), givenBack: true })}\n`);
    rmSync(file);
    restore();
    assert.equal(existsSync(file), true, "the original comes back");
    assert.equal(readFileSync(file, "utf8"), themeOriginal);
  }, { original: themeOriginal });
});

test("a backup beside a config the user deleted after a restore goes with the original, and neither comes back", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore, root }) => {
    apply();
    addProviderJsonMcp(file);
    apply({ model: "other-model" });
    restore();
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), userOpenCodeEdited);
    const beside = readdirSync(root).filter((entry) => entry.includes(".llmr-")).sort();
    assert.deepEqual(beside.map((entry) => entry.replace(/-backup-.*/, "-backup")), ["opencode.jsonc.llmr-backup", "opencode.jsonc.llmr-original"], "the restore came from a backup, which stays beside the file");
    const held = beside.map((entry) => readFileSync(path.join(root, entry), "utf8"));
    const before = safetyCopies(file);
    rmSync(file);
    restore();
    assert.deepEqual(readdirSync(root), []);
    const copies = safetyCopies(file).filter((copy) => !before.includes(copy)).map((copy) => readFileSync(copy, "utf8"));
    assert.deepEqual(copies.sort(), held.sort(), "one copy of the backup and one of the original");
    assert.deepEqual(copies.filter((copy) => copy.includes(providerJsonKey)), []);
    apply();
    restore();
    assert.equal(existsSync(file), false, "a later switch-on and switch-off does not bring it back");
  }, { original: userOpenCodeOriginal });
});

test("the copy of an original the user deleted outlives three later copies of the same file", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore }) => {
    apply();
    restore();
    rmSync(file);
    restore();
    for (let cycle = 0; cycle < 3; cycle += 1) {
      apply();
      writeFileSync(file, `${JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), cycle }, null, 2)}\n`);
      restore();
    }
    const copies = safetyCopies(file).map((copy) => readFileSync(copy, "utf8"));
    assert.equal(copies.length, 4, "three copies of the edited file, and the original");
    assert.equal(copies.includes(themeOriginal), true, "the original's copy is still there");
  }, { original: themeOriginal });
});

test("a Workbuddy config.toml the user deletes after a finished restore is not written back, and the sweep says nothing", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = "model = \"gpt-5\"\n";
  await withAppliedWorkbuddyProfile(async ({ profile, restore, workbuddyConfigFile }) => {
    await restore();
    assert.equal(readFileSync(workbuddyConfigFile, "utf8"), original);
    rmSync(workbuddyConfigFile);
    assert.deepEqual(restoreInactiveGlobalProfileConfigs([{ ...profile, enabled: false }]), []);
    assert.equal(existsSync(workbuddyConfigFile), false, "the file the user deleted stays deleted");
    assert.equal(existsSync(`${workbuddyConfigFile}.llmr-original`), false);
    assert.deepEqual(safetyCopies(workbuddyConfigFile).map((copy) => readFileSync(copy, "utf8")), [original]);
  }, plantWorkbuddyConfig(original));
});

test("a config deleted after an apply began over a given-back file comes back, even when that apply failed", { skip: modeTestSkip }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore, root }) => {
    apply();
    restore();
    chmodSync(root, 0o500);
    try {
      assert.equal(apply().ok, false);
    } finally {
      chmodSync(root, 0o700);
    }
    rmSync(file);
    restore();
    assert.equal(existsSync(file), true, "the original comes back");
    assert.equal(readFileSync(file, "utf8"), themeOriginal);
  }, { original: themeOriginal });
});

test("a config the user deleted keeps every copy beside it while LLM Router cannot save its own", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async (t) => {
  await withProviderJsonProfile(async ({ apply, file, restore, root }) => {
    apply();
    restore();
    rmSync(file);
    t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-29T00:00:00.000Z") });
    const copyInTheWay = path.join(path.dirname(codexWrittenRecordFile(file)), `${path.basename(file)}.llmr-original.llmr-backup-2026-11-29T00-00-00-000Z`);
    mkdirSync(copyInTheWay, { recursive: true });
    const failed = restore();
    assert.equal(failed.ok, false);
    assert.match(failed.message, /EISDIR/);
    assert.equal(readFileSync(`${file}.llmr-original`, "utf8"), themeOriginal);
    rmSync(copyInTheWay, { recursive: true });
    t.mock.timers.reset();
    assert.equal(restore().ok, true);
    assert.deepEqual(readdirSync(root), []);
    assert.deepEqual(safetyCopies(file).map((copy) => readFileSync(copy, "utf8")), [themeOriginal]);
  }, { original: themeOriginal });
});

test("a Claude Code settings.json deleted during a second takeover comes back from its original", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = "{\"permissions\":{\"allow\":[\"Bash(ls)\"]}}\n";
  await withAppliedDefaultProfiles(["default-claude-code"], async ({ claudeDir, config }) => {
    const file = path.join(claudeDir, "settings.json");
    await recoverGlobalAgentProfile("default-claude-code");
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), JSON.parse(original));
    await applyProfileConfig(config);
    await replacePersistedAppConfig(config);
    assert.notDeepEqual(JSON.parse(readFileSync(file, "utf8")), JSON.parse(original));
    rmSync(file);
    await recoverGlobalAgentProfile("default-claude-code");
    assert.equal(existsSync(file), true, "the original comes back");
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), JSON.parse(original));
  }, ({ claudeDir }) => {
    mkdirSync(claudeDir, { recursive: true });
    writeFileSync(path.join(claudeDir, "settings.json"), original);
  });
});

test("a config the user deletes after a restore that stripped it keeps the copy of what it gave back, with three backups beside it", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore, root }) => {
    apply();
    for (let edit = 0; edit < 3; edit += 1) {
      writeFileSync(file, `${JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), [`setting${edit}`]: edit }, null, 2)}\n`);
      apply({ model: `model-${edit}` });
    }
    writeFileSync(file, `${JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), onlyHere: true }, null, 2)}\n`);
    assert.match(restore().message, /your own settings were kept/);
    assert.equal(readdirSync(root).filter((entry) => entry.includes(".llmr-backup-")).length, 3);
    rmSync(file);
    restore();
    assert.deepEqual(readdirSync(root), []);
    assert.equal(safetyCopies(file).filter((copy) => readFileSync(copy, "utf8").includes("\"onlyHere\": true")).length, 1, "the only copy of what the restore gave back");
  }, { original: themeOriginal });
});

test("a config the user deleted after a restore stays deleted when the profile is switched on before any other save", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore, root }) => {
    apply();
    restore();
    rmSync(file);
    assert.equal(apply().ok, true);
    assert.equal(restore().ok, true);
    assert.equal(existsSync(file), false, "the switch-off does not bring it back");
    assert.deepEqual(readdirSync(root), []);
    assert.deepEqual(safetyCopies(file).map((copy) => readFileSync(copy, "utf8")), [themeOriginal]);
  }, { original: themeOriginal });
  const original = "model = \"gpt-5\"\n";
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    await recoverGlobalAgentProfile("default-codex");
    rmSync(fixture.codexConfigFile);
    await applyProfileConfig(fixture.config);
    await replacePersistedAppConfig(fixture.config);
    await recoverGlobalAgentProfile("default-codex");
    assert.equal(existsSync(fixture.codexConfigFile), false, "the switch-off does not bring it back");
  }, ({ codexDir }) => {
    mkdirSync(codexDir, { recursive: true });
    writeFileSync(path.join(codexDir, "config.toml"), original);
  });
});

test("a backup beside a config the user deleted after a restore is copied when the profile is switched on before any other save", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore, root }) => {
    apply();
    addProviderJsonMcp(file);
    apply({ model: "other-model" });
    restore();
    const held = readdirSync(root).filter((entry) => entry.includes(".llmr-")).map((entry) => readFileSync(path.join(root, entry), "utf8"));
    assert.equal(held.length, 2, "a backup and the original");
    const before = safetyCopies(file);
    rmSync(file);
    assert.equal(apply().ok, true);
    const copies = safetyCopies(file).filter((copy) => !before.includes(copy)).map((copy) => readFileSync(copy, "utf8"));
    assert.deepEqual(copies.sort(), held.sort(), "one copy of the backup and one of the original");
    assert.equal(restore().ok, true);
    assert.equal(existsSync(file), false, "the switch-off does not bring it back");
  }, { original: userOpenCodeOriginal });
});

test("a Codex config deleted during the takeover and applied again before the switch-off comes back from its original", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  const original = "model = \"gpt-5\"\n";
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    rmSync(fixture.codexConfigFile);
    await applyProfileConfig(fixture.config);
    await replacePersistedAppConfig(fixture.config);
    await recoverGlobalAgentProfile("default-codex");
    assert.equal(readFileSync(fixture.codexConfigFile, "utf8"), original);
  }, plantCodexOriginal(original));
});

test("a Codex backup beside a config the user deleted after a restore is copied when the profile is switched on before any other save", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withAppliedDefaultProfiles(["default-codex"], async (fixture) => {
    const dir = path.dirname(fixture.codexConfigFile);
    writeFileSync(fixture.codexConfigFile, `${readFileSync(fixture.codexConfigFile, "utf8")}\n[mcp_servers.probe]\ncommand = "probe"\n`);
    await recoverGlobalAgentProfile("default-codex");
    await applyProfileConfig(fixture.config);
    await replacePersistedAppConfig(fixture.config);
    await recoverGlobalAgentProfile("default-codex");
    const held = readdirSync(dir).filter((entry) => entry.startsWith("config.toml.llmr-")).map((entry) => readFileSync(path.join(dir, entry), "utf8"));
    assert.equal(held.length, 2, "a backup and the original");
    const before = safetyCopies(fixture.codexConfigFile);
    rmSync(fixture.codexConfigFile);
    await applyProfileConfig(fixture.config);
    await replacePersistedAppConfig(fixture.config);
    const copies = safetyCopies(fixture.codexConfigFile).filter((copy) => !before.includes(copy)).map((copy) => readFileSync(copy, "utf8"));
    assert.deepEqual(copies.sort(), held.sort(), "one copy of the backup and one of the original");
  }, plantCodexOriginal());
});

test("a config the user replaced during the takeover and deleted after the switch-off comes back from its original", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore }) => {
    apply();
    writeFileSync(file, `${JSON.stringify({ theme: "light" }, null, 2)}\n`);
    assert.match(restore().message, /found nothing to restore/);
    rmSync(file);
    restore();
    assert.equal(readFileSync(file, "utf8"), themeOriginal);
  }, { original: themeOriginal });
});

test("a switch-on after the user deleted a given-back config and its original works, and the switch-off leaves it absent", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore }) => {
    apply();
    restore();
    rmSync(file);
    rmSync(`${file}.llmr-original`);
    const on = apply();
    assert.equal(on.ok, true, on.message);
    assert.equal(restore().ok, true);
    assert.equal(existsSync(file), false);
  }, { original: themeOriginal });
});

test("a switch-off after the user deleted a given-back config and its original, with a backup beside it, leaves nothing beside it", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore, root }) => {
    apply();
    addProviderJsonMcp(file);
    apply({ model: "other-model" });
    restore();
    rmSync(file);
    rmSync(`${file}.llmr-original`);
    const off = restore();
    assert.equal(off.ok, true, off.message);
    assert.equal(existsSync(file), false);
    assert.deepEqual(readdirSync(root), []);
  }, { original: themeOriginal });
});

test("a switch-off over a given-back config with nothing left to restore does not say LLMR kept copies", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore }) => {
    apply();
    restore();
    rmSync(file);
    rmSync(`${file}.llmr-original`);
    const off = restore();
    assert.equal(off.ok, true);
    assert.doesNotMatch(off.message, /left it deleted/);
  }, { original: themeOriginal });
});

test("the copy of a backup beside a config the user deleted is saved with the file's other safety copies", { skip: !process.env.LLMR_INTERNAL_HOME_DIR }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore }) => {
    apply();
    addProviderJsonMcp(file);
    apply({ model: "other-model" });
    restore();
    const before = safetyCopies(file);
    rmSync(file);
    restore();
    const names = safetyCopies(file).filter((copy) => !before.includes(copy)).map((copy) => path.basename(copy));
    assert.equal(names.filter((name) => name.startsWith(`${path.basename(file)}.llmr-backup-`)).length, 1);
    assert.equal(names.filter((name) => name.startsWith(`${path.basename(file)}.llmr-original.llmr-backup-`)).length, 1);
  }, { original: themeOriginal });
});

test("a deleted config whose backups cannot be removed keeps the copy of what a strip gave back over repeated passes", { skip: modeTestSkip }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore, root }) => {
    apply();
    for (let edit = 0; edit < 3; edit += 1) {
      writeFileSync(file, `${JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), [`setting${edit}`]: edit }, null, 2)}\n`);
      apply({ model: `model-${edit}` });
    }
    writeFileSync(file, `${JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), onlyHere: true }, null, 2)}\n`);
    assert.match(restore().message, /your own settings were kept/);
    const before = safetyCopies(file);
    rmSync(file);
    chmodSync(root, 0o500);
    try {
      for (let pass = 0; pass < 3; pass += 1) {
        assert.equal(restore().ok, false);
      }
    } finally {
      chmodSync(root, 0o700);
    }
    const holdsOnlyHere = () => safetyCopies(file).filter((copy) => readFileSync(copy, "utf8").includes("\"onlyHere\": true")).length;
    assert.equal(holdsOnlyHere(), 1, "the copy of what the strip gave back is still there");
    assert.equal(safetyCopies(file).filter((copy) => !before.includes(copy)).length, 2, "one copy of the backup and one of the original, however many passes failed");
    assert.equal(restore().ok, true);
    assert.equal(existsSync(file), false);
    assert.deepEqual(readdirSync(root), []);
    assert.equal(holdsOnlyHere(), 1);
  }, { original: themeOriginal });
});

test("a deleted config whose original cannot be read saves its backup's copy once over repeated passes", { skip: modeTestSkip }, async () => {
  await withProviderJsonProfile(async ({ apply, file, restore, root }) => {
    apply();
    addProviderJsonMcp(file);
    apply({ model: "other-model" });
    restore();
    const held = readdirSync(root).filter((entry) => entry.includes(".llmr-")).map((entry) => readFileSync(path.join(root, entry), "utf8"));
    const before = safetyCopies(file);
    rmSync(file);
    chmodSync(`${file}.llmr-original`, 0o000);
    try {
      for (let pass = 0; pass < 3; pass += 1) {
        assert.equal(restore().ok, false);
      }
    } finally {
      chmodSync(`${file}.llmr-original`, 0o600);
    }
    assert.equal(restore().ok, true);
    assert.deepEqual(readdirSync(root), []);
    const copies = safetyCopies(file).filter((copy) => !before.includes(copy)).map((copy) => readFileSync(copy, "utf8"));
    assert.deepEqual(copies.sort(), held.sort(), "one copy of the backup and one of the original");
  }, { original: userOpenCodeOriginal });
});

test("a restore that cannot write the given-back mark says so in the log", { skip: modeTestSkip }, async (t) => {
  await withProviderJsonProfile(async ({ apply, file, restore }) => {
    apply();
    const stateDir = path.dirname(codexWrittenRecordFile(file));
    const errors = [];
    t.mock.method(console, "error", (...args) => errors.push(args.join(" ")));
    chmodSync(stateDir, 0o500);
    try {
      assert.equal(restore().ok, true);
    } finally {
      chmodSync(stateDir, 0o700);
    }
    assert.equal(errors.length, 1, errors.join("\n"));
    assert.match(errors[0], /^Failed to mark .* as given back: .*EACCES/);
    assert.equal(errors[0].includes(path.basename(file)), true);
  }, { original: themeOriginal });
});
