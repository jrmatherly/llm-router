import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const testRoot = path.join(
  process.env.LLMR_INTERNAL_HOME_DIR || os.tmpdir(),
  `claude-app-gateway-sync-${process.pid}`
);
process.env.LLMR_INTERNAL_HOME_DIR = path.join(testRoot, "home");
process.env.LLMR_INTERNAL_APP_DATA_DIR = path.join(testRoot, "app-data");
process.env.LLMR_INTERNAL_USER_DATA_DIR = path.join(testRoot, "user-data");
if (process.platform === "win32") {
  process.env.LOCALAPPDATA = path.join(testRoot, "local-app-data");
}

async function loadModules() {
  const {
    NO_CLAUDE_APP_ENTRY_PROFILE_MESSAGE,
    applyClaudeAppGatewayConfig,
    claudeAppTakesOverDirectLaunches,
    hasClaudeAppTakeoverProfile,
    syncClaudeAppGatewayConfig
  } = await import("@llmr/core/agents/claude-app/gateway-service.ts");
  const { CONFIGDIR } = await import("@llmr/core/config/constants.ts");
  return {
    BACKUP_FILE: path.join(CONFIGDIR, "claude-app-gateway-backup.json"),
    NO_CLAUDE_APP_ENTRY_PROFILE_MESSAGE,
    applyClaudeAppGatewayConfig,
    claudeAppTakesOverDirectLaunches,
    hasClaudeAppTakeoverProfile,
    syncClaudeAppGatewayConfig
  };
}

test("sync skips and restores the backup when no enabled claude-code profile opens the app", async () => {
  const { BACKUP_FILE, NO_CLAUDE_APP_ENTRY_PROFILE_MESSAGE, hasClaudeAppTakeoverProfile, syncClaudeAppGatewayConfig } = await loadModules();
  seedGatewayBackup(BACKUP_FILE);
  const synced = await syncClaudeAppGatewayConfig(createConfig({
    profile: {
      profiles: [claudeCodeProfile({ surface: "cli" })]
    }
  }));

  assert.equal(hasClaudeAppTakeoverProfile(synced.config), false);
  assert.equal(synced.configChanged, false);
  assert.equal(synced.result.message, NO_CLAUDE_APP_ENTRY_PROFILE_MESSAGE);
  assert.equal(existsSync(BACKUP_FILE), false);
  const libraryConfig = JSON.parse(readFileSync(claudeAppPaths().configLibraryFile, "utf8"));
  assert.equal(libraryConfig.inferenceProvider, "gateway");
  assert.equal(JSON.parse(readFileSync(claudeAppPaths().rootConfigFile, "utf8")).deploymentMode, "native");
  cleanup(BACKUP_FILE);
});

test("sync skips and restores the backup when the only claude-code profile is disabled", async () => {
  const { BACKUP_FILE, NO_CLAUDE_APP_ENTRY_PROFILE_MESSAGE, hasClaudeAppTakeoverProfile, syncClaudeAppGatewayConfig } = await loadModules();
  seedGatewayBackup(BACKUP_FILE);
  const synced = await syncClaudeAppGatewayConfig(createConfig({
    profile: {
      profiles: [claudeCodeProfile({ enabled: false })]
    }
  }));

  assert.equal(hasClaudeAppTakeoverProfile(synced.config), false);
  assert.equal(synced.result.message, NO_CLAUDE_APP_ENTRY_PROFILE_MESSAGE);
  assert.equal(existsSync(BACKUP_FILE), false);
  assert.equal(existsSync(claudeAppPaths().configLibraryFile), true);
  cleanup(BACKUP_FILE);
});

test("sync skips when only a non-Claude-Code profile is enabled", async () => {
  const { BACKUP_FILE, NO_CLAUDE_APP_ENTRY_PROFILE_MESSAGE, hasClaudeAppTakeoverProfile, syncClaudeAppGatewayConfig } = await loadModules();
  seedGatewayBackup(BACKUP_FILE);
  const synced = await syncClaudeAppGatewayConfig(createConfig({
    profile: {
      profiles: [{
        agent: "zcode",
        enabled: true,
        id: "zcode",
        model: "test-model",
        name: "zcode"
      }]
    }
  }));

  assert.equal(hasClaudeAppTakeoverProfile(synced.config), false);
  assert.equal(synced.result.message, NO_CLAUDE_APP_ENTRY_PROFILE_MESSAGE);
  assert.equal(existsSync(BACKUP_FILE), false);
  cleanup(BACKUP_FILE);
});

test("sync with a cli-only profile restores missing files as absent", async () => {
  const { BACKUP_FILE, NO_CLAUDE_APP_ENTRY_PROFILE_MESSAGE, syncClaudeAppGatewayConfig } = await loadModules();
  seedGatewayBackupWithoutExistingFiles(BACKUP_FILE);
  const synced = await syncClaudeAppGatewayConfig(createConfig({
    profile: {
      profiles: [claudeCodeProfile({ surface: "cli" })]
    }
  }));

  assert.equal(synced.result.message, NO_CLAUDE_APP_ENTRY_PROFILE_MESSAGE);
  assert.equal(existsSync(claudeAppPaths().rootConfigFile), false);
  assert.equal(existsSync(claudeAppPaths().metaFile), false);
  assert.equal(existsSync(claudeAppPaths().configLibraryFile), false);
  cleanup(BACKUP_FILE);
});

test("sync applies the gateway config for auto, app, and unset surfaces", async () => {
  const { BACKUP_FILE, hasClaudeAppTakeoverProfile, syncClaudeAppGatewayConfig } = await loadModules();
  for (const surface of ["auto", "app", undefined]) {
    const synced = await syncClaudeAppGatewayConfig(createConfig({
      profile: {
        profiles: [claudeCodeProfile({ claudeAppTakeover: true, surface })]
      }
    }));

    assert.equal(hasClaudeAppTakeoverProfile(synced.config), true);
    assert.equal(synced.configChanged, false);
    const libraryConfig = JSON.parse(readFileSync(claudeAppPaths().configLibraryFile, "utf8"));
    assert.equal(libraryConfig.inferenceProvider, "gateway");
    assert.equal(libraryConfig.inferenceGatewayApiKey, "existing-test-key");
    cleanup(BACKUP_FILE);
  }
});

test("sync writes the shared gateway config only when the profile opts in", async () => {
  const { BACKUP_FILE, hasClaudeAppTakeoverProfile, syncClaudeAppGatewayConfig } = await loadModules();
  for (const scope of ["llmr", "global", "custom"]) {
    const synced = await syncClaudeAppGatewayConfig(createConfig({
      profile: { profiles: [claudeCodeProfile({ claudeAppTakeover: true, scope, surface: "auto" })] }
    }));
    assert.equal(hasClaudeAppTakeoverProfile(synced.config), true, scope);
    const libraryConfig = JSON.parse(readFileSync(claudeAppPaths().configLibraryFile, "utf8"));
    assert.equal(libraryConfig.inferenceProvider, "gateway", scope);
    cleanup(BACKUP_FILE);
  }
});

test("sync leaves a directly opened Claude App alone unless the profile opts in", async () => {
  const { BACKUP_FILE, NO_CLAUDE_APP_ENTRY_PROFILE_MESSAGE, hasClaudeAppTakeoverProfile, syncClaudeAppGatewayConfig } = await loadModules();
  const cases = [
    claudeCodeProfile({ scope: "global", surface: "auto" }),
    claudeCodeProfile({ claudeAppTakeover: false, scope: "global", surface: "app" }),
    claudeCodeProfile({ claudeAppTakeover: true, enabled: false, surface: "auto" }),
    claudeCodeProfile({ claudeAppTakeover: true, surface: "cli" })
  ];
  for (const profile of cases) {
    seedGatewayBackup(BACKUP_FILE);
    const synced = await syncClaudeAppGatewayConfig(createConfig({ profile: { profiles: [profile] } }));
    assert.equal(hasClaudeAppTakeoverProfile(synced.config), false, JSON.stringify(profile));
    assert.equal(synced.result.message, NO_CLAUDE_APP_ENTRY_PROFILE_MESSAGE);
    assert.equal(existsSync(BACKUP_FILE), false);
    assert.equal(JSON.parse(readFileSync(claudeAppPaths().rootConfigFile, "utf8")).deploymentMode, "native");
    cleanup(BACKUP_FILE);
  }
});

test("the direct launch gate opens only for an enabled App-capable claude-code profile that opts in", async () => {
  const { claudeAppTakesOverDirectLaunches } = await loadModules();
  assert.equal(claudeAppTakesOverDirectLaunches(claudeCodeProfile({ surface: "app" })), false);
  assert.equal(claudeAppTakesOverDirectLaunches(claudeCodeProfile({ claudeAppTakeover: true, surface: "app" })), true);
  assert.equal(claudeAppTakesOverDirectLaunches(claudeCodeProfile({ claudeAppTakeover: true, surface: "cli" })), false);
  assert.equal(claudeAppTakesOverDirectLaunches(claudeCodeProfile({ claudeAppTakeover: true, enabled: false, surface: "app" })), false);
});

test("sync persists a generated Claude App credential through the credential store", async () => {
  const { BACKUP_FILE, syncClaudeAppGatewayConfig } = await loadModules();
  const { createDefaultAppConfig } = await import("@llmr/core/config/default-config.ts");
  const { loadPersistedApiKeys } = await import("@llmr/core/config/config-repository.ts");
  const config = createDefaultAppConfig();
  config.Providers = [{ name: "test-provider", models: ["test-model"], api_base_url: "https://example.test/v1" }];
  config.profile.profiles = [claudeCodeProfile({ claudeAppTakeover: true, surface: "app" })];
  try {
    const synced = await syncClaudeAppGatewayConfig(config);
    assert.equal(synced.result.apiKeyGenerated, true);
    const libraryConfig = JSON.parse(readFileSync(claudeAppPaths().configLibraryFile, "utf8"));
    const keys = await loadPersistedApiKeys();
    assert.ok(keys.some((key) => key.key === libraryConfig.inferenceGatewayApiKey));
    assert.ok(synced.config.APIKEYS.some((key) => key.key === libraryConfig.inferenceGatewayApiKey));
  } finally {
    cleanup(BACKUP_FILE);
  }
});

function claudeCodeProfile(overrides = {}) {
  return {
    agent: "claude-code",
    enabled: true,
    id: "p1",
    model: "test-model",
    name: "claude-code",
    ...overrides
  };
}

function claudeAppPaths() {
  const dataDir = process.platform === "darwin"
    ? path.join(testRoot, "home", "Library", "Application Support", "Claude-3p")
    : process.platform === "win32"
      ? path.join(testRoot, "local-app-data", "Claude-3p")
      : path.join(testRoot, "app-data", "Claude-3p");
  return {
    configLibraryFile: path.join(dataDir, "configLibrary", "8f69f2f1-3275-4ad8-9317-4aa7e972f311.json"),
    dataDir,
    metaFile: path.join(dataDir, "configLibrary", "_meta.json"),
    rootConfigFile: path.join(dataDir, "claude_desktop_config.json")
  };
}

function seedGatewayBackup(backupFile) {
  writeJsonFile(claudeAppPaths().configLibraryFile, { inferenceProvider: "gateway" });
  writeJsonFile(backupFile, {
    configLibraryFile: { content: '{"inferenceProvider":"original"}', exists: true },
    createdAt: "2026-01-01T00:00:00.000Z",
    metaFile: { content: "{}", exists: true },
    rootConfigFile: { content: '{"deploymentMode":"native"}', exists: true },
    version: 1
  });
}

test("#1768 restore preserves live library, root preferences and metadata across restarts", async () => {
  const { BACKUP_FILE, syncClaudeAppGatewayConfig } = await loadModules();
  const paths = claudeAppPaths();
  const enabled = createConfig({ profile: { profiles: [claudeCodeProfile({ claudeAppTakeover: true, surface: "app" })] } });
  try {
    writeJsonFile(paths.rootConfigFile, { deploymentMode: "native", preference: false });
    writeJsonFile(paths.metaFile, { appliedId: "original", entries: [{ id: "original", name: "Original" }] });
    for (let cycle = 0; cycle < 2; cycle++) {
      await syncClaudeAppGatewayConfig(enabled);
      const read = (file) => JSON.parse(readFileSync(file, "utf8"));
      writeJsonFile(paths.configLibraryFile, { ...read(paths.configLibraryFile), chatTabEnabled: true, coworkEgressAllowedHosts: ["example.test"] });
      writeJsonFile(paths.rootConfigFile, { ...read(paths.rootConfigFile), preference: true });
      const meta = read(paths.metaFile);
      writeJsonFile(paths.metaFile, { ...meta, userPreference: true, entries: [...meta.entries, { id: `new-${cycle}`, name: "New" }] });
      await syncClaudeAppGatewayConfig(createConfig());
      assert.equal(read(paths.rootConfigFile).deploymentMode, "native");
      assert.equal(read(paths.rootConfigFile).preference, true);
      assert.equal(read(paths.configLibraryFile).chatTabEnabled, true);
      assert.deepEqual(read(paths.configLibraryFile).coworkEgressAllowedHosts, ["example.test"]);
      assert.equal(read(paths.metaFile).appliedId, "original");
      assert.equal(read(paths.metaFile).userPreference, true);
      assert.ok(read(paths.metaFile).entries.some((entry) => entry.id === `new-${cycle}`));
      assert.equal(existsSync(BACKUP_FILE), false);
    }
  } finally {
    cleanup(BACKUP_FILE);
  }
});

test("#1768 restore removes absent takeover keys while preserving newly created preferences", async () => {
  const { BACKUP_FILE, syncClaudeAppGatewayConfig } = await loadModules();
  const paths = claudeAppPaths();
  try {
    await syncClaudeAppGatewayConfig(createConfig({ profile: { profiles: [claudeCodeProfile({ claudeAppTakeover: true })] } }));
    writeJsonFile(paths.rootConfigFile, { deploymentMode: "3p", userPreference: true });
    await syncClaudeAppGatewayConfig(createConfig());
    assert.deepEqual(JSON.parse(readFileSync(paths.rootConfigFile, "utf8")), { userPreference: true });
    assert.equal(JSON.parse(readFileSync(paths.metaFile, "utf8")).appliedId, undefined);
    assert.equal(existsSync(paths.configLibraryFile), true);
  } finally {
    cleanup(BACKUP_FILE);
  }
});

function takeoverConfig() {
  return createConfig({ profile: { profiles: [claudeCodeProfile({ claudeAppTakeover: true })] } });
}

function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}

function writeRaw(file, content) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, content);
}

function corruptBackups(backupFile) {
  const dir = path.dirname(backupFile);
  return readdirSync(dir)
    .filter((name) => name.startsWith("claude-app-gateway-backup.json.corrupt-"))
    .map((name) => path.join(dir, name));
}

function cleanupCorrupt(backupFile) {
  for (const file of corruptBackups(backupFile)) {
    rmSync(file, { force: true });
  }
  cleanup(backupFile);
}

test("sync skips and leaves an unparseable claude_desktop_config.json unchanged", async (t) => {
  const { BACKUP_FILE, syncClaudeAppGatewayConfig } = await loadModules();
  const paths = claudeAppPaths();
  const warn = t.mock.method(console, "warn", () => {});
  try {
    writeRaw(paths.rootConfigFile, "{ not json");
    const synced = await syncClaudeAppGatewayConfig(takeoverConfig());
    assert.equal(readFileSync(paths.rootConfigFile, "utf8"), "{ not json");
    assert.match(synced.result.message, /could not be parsed; LLMR left it unchanged\.$/);
    assert.equal(synced.result.requiresRestart, false);
    assert.equal(synced.configChanged, false);
    assert.equal(existsSync(paths.configLibraryFile), false);
    assert.equal(existsSync(BACKUP_FILE), false);
    assert.equal(warn.mock.callCount(), 1);
  } finally {
    cleanup(BACKUP_FILE);
  }
});

test("an explicit apply throws on an unparseable claude_desktop_config.json", async () => {
  const { BACKUP_FILE, applyClaudeAppGatewayConfig } = await loadModules();
  const paths = claudeAppPaths();
  try {
    writeRaw(paths.rootConfigFile, "{ not json");
    assert.throws(() => applyClaudeAppGatewayConfig(takeoverConfig()), /could not be parsed; LLMR left it unchanged\.$/);
    assert.equal(readFileSync(paths.rootConfigFile, "utf8"), "{ not json");
  } finally {
    cleanup(BACKUP_FILE);
  }
});

test("apply treats an empty claude_desktop_config.json as missing", async () => {
  const { BACKUP_FILE, syncClaudeAppGatewayConfig } = await loadModules();
  const paths = claudeAppPaths();
  try {
    writeRaw(paths.rootConfigFile, "");
    await syncClaudeAppGatewayConfig(takeoverConfig());
    assert.deepEqual(readJson(paths.rootConfigFile), { deploymentMode: "3p" });
  } finally {
    cleanup(BACKUP_FILE);
  }
});

test("restore with a corrupt backup removes LLMR's takeover keys and keeps the backup bytes", async (t) => {
  const { BACKUP_FILE, syncClaudeAppGatewayConfig } = await loadModules();
  const paths = claudeAppPaths();
  const warn = t.mock.method(console, "warn", () => {});
  try {
    writeJsonFile(paths.rootConfigFile, { deploymentMode: "3p", preference: true });
    writeJsonFile(paths.metaFile, { appliedId: "8f69f2f1-3275-4ad8-9317-4aa7e972f311", entries: [] });
    writeRaw(BACKUP_FILE, "{ truncated");
    await syncClaudeAppGatewayConfig(createConfig());
    assert.deepEqual(readJson(paths.rootConfigFile), { preference: true });
    assert.deepEqual(readJson(paths.metaFile), { entries: [] });
    assert.equal(existsSync(BACKUP_FILE), false);
    const kept = corruptBackups(BACKUP_FILE);
    assert.equal(kept.length, 1);
    assert.equal(readFileSync(kept[0], "utf8"), "{ truncated");
    assert.equal(warn.mock.callCount(), 1);
  } finally {
    cleanupCorrupt(BACKUP_FILE);
  }
});

test("restore with a corrupt backup leaves a user's own 3p mode alone", async (t) => {
  const { BACKUP_FILE, syncClaudeAppGatewayConfig } = await loadModules();
  const paths = claudeAppPaths();
  t.mock.method(console, "warn", () => {});
  try {
    writeJsonFile(paths.rootConfigFile, { deploymentMode: "3p" });
    writeJsonFile(paths.metaFile, { appliedId: "someone-else" });
    writeRaw(BACKUP_FILE, "{ truncated");
    await syncClaudeAppGatewayConfig(createConfig());
    assert.deepEqual(readJson(paths.rootConfigFile), { deploymentMode: "3p" });
    assert.deepEqual(readJson(paths.metaFile), { appliedId: "someone-else" });
    assert.equal(existsSync(BACKUP_FILE), false);
    assert.equal(corruptBackups(BACKUP_FILE).length, 1);
  } finally {
    cleanupCorrupt(BACKUP_FILE);
  }
});

test("sync skips and writes nothing when the library or meta file is unparseable", async (t) => {
  const { BACKUP_FILE, syncClaudeAppGatewayConfig } = await loadModules();
  const paths = claudeAppPaths();
  const warn = t.mock.method(console, "warn", () => {});
  for (const broken of [paths.configLibraryFile, paths.metaFile]) {
    try {
      writeRaw(broken, "{ not json");
      writeJsonFile(paths.rootConfigFile, { preference: true });
      const synced = await syncClaudeAppGatewayConfig(takeoverConfig());
      assert.match(synced.result.message, /could not be parsed; LLMR left it unchanged\.$/);
      assert.equal(readFileSync(broken, "utf8"), "{ not json");
      assert.deepEqual(readJson(paths.rootConfigFile), { preference: true });
      assert.equal(existsSync(BACKUP_FILE), false);
    } finally {
      cleanup(BACKUP_FILE);
    }
  }
  assert.equal(warn.mock.callCount(), 2);
});

test("restore treats a backup of another version or shape as corrupt", async (t) => {
  const { BACKUP_FILE, syncClaudeAppGatewayConfig } = await loadModules();
  const paths = claudeAppPaths();
  t.mock.method(console, "warn", () => {});
  for (const backup of [
    { version: 2 },
    { configLibraryFile: { exists: false }, metaFile: { exists: false }, rootConfigFile: {}, version: 1 }
  ]) {
    try {
      writeJsonFile(paths.rootConfigFile, { deploymentMode: "3p", preference: true });
      writeJsonFile(paths.metaFile, { appliedId: "8f69f2f1-3275-4ad8-9317-4aa7e972f311", entries: [] });
      writeJsonFile(BACKUP_FILE, backup);
      await syncClaudeAppGatewayConfig(createConfig());
      assert.deepEqual(readJson(paths.rootConfigFile), { preference: true });
      assert.deepEqual(readJson(paths.metaFile), { entries: [] });
      assert.equal(existsSync(BACKUP_FILE), false);
      assert.deepEqual(corruptBackups(BACKUP_FILE).map(readJson), [backup]);
    } finally {
      cleanupCorrupt(BACKUP_FILE);
    }
  }
});

test("restore with a corrupt backup names the kept copy in its warning", async (t) => {
  const { BACKUP_FILE, syncClaudeAppGatewayConfig } = await loadModules();
  const warn = t.mock.method(console, "warn", () => {});
  try {
    writeRaw(BACKUP_FILE, "{ truncated");
    await syncClaudeAppGatewayConfig(createConfig());
    const [kept] = corruptBackups(BACKUP_FILE);
    assert.ok(String(warn.mock.calls[0].arguments[0]).includes(kept));
  } finally {
    cleanupCorrupt(BACKUP_FILE);
  }
});

test("restore leaves a backup it cannot read in place", { skip: process.platform === "win32" || process.getuid?.() === 0 }, async () => {
  const { BACKUP_FILE, syncClaudeAppGatewayConfig } = await loadModules();
  try {
    writeJsonFile(BACKUP_FILE, { version: 1 });
    chmodSync(BACKUP_FILE, 0o000);
    await syncClaudeAppGatewayConfig(createConfig());
    assert.equal(existsSync(BACKUP_FILE), true);
    assert.equal(corruptBackups(BACKUP_FILE).length, 0);
  } finally {
    cleanupCorrupt(BACKUP_FILE);
  }
});

function seedGatewayBackupWithoutExistingFiles(backupFile) {
  writeJsonFile(backupFile, {
    configLibraryFile: { exists: false },
    createdAt: "2026-01-01T00:00:00.000Z",
    metaFile: { exists: false },
    rootConfigFile: { exists: false },
    version: 1
  });
}

function writeJsonFile(file, value) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(value));
}

function cleanup(backupFile) {
  rmSync(claudeAppPaths().dataDir, { force: true, recursive: true });
  if (backupFile) {
    rmSync(backupFile, { force: true });
  }
}

function createConfig(overrides = {}) {
  return {
    APIKEY: "existing-test-key",
    APIKEYS: [],
    HOST: "0.0.0.0",
    PORT: 3456,
    Providers: [{
      models: ["test-model"],
      name: "test-provider"
    }],
    gateway: {
      enabled: true,
      host: "0.0.0.0",
      port: 3456
    },
    profile: {
      profiles: []
    },
    virtualModelProfiles: [],
    ...overrides
  };
}

test("sync with the pass-through provider as the only provider returns the no-models result", async () => {
  const { BACKUP_FILE, syncClaudeAppGatewayConfig } = await loadModules();
  const { NO_AVAILABLE_GATEWAY_MODELS_MESSAGE } = await import("@llmr/core/contracts/app.ts");
  const config = takeoverConfig();
  const { boundLogin } = await import("../../support/local-logins.mjs");
  const login = boundLogin({ api_base_url: "https://example.test", api_key: "llmr-local-agent-login", models: ["claude-sonnet-5"], name: "Claude Code API", type: "anthropic_messages" }, [{ key: "llmr-local-agent-claude-code-api-claude-code-oauth", providerName: "Claude Code API" }], "claude-code");
  config.Providers = [login.provider];
  config.providerPlugins = login.plugins;
  try {
    const synced = await syncClaudeAppGatewayConfig(config);
    assert.equal(synced.result.message, NO_AVAILABLE_GATEWAY_MODELS_MESSAGE);
    assert.equal(synced.configChanged, false);
    assert.equal(existsSync(claudeAppPaths().configLibraryFile), false);
  } finally {
    cleanup(BACKUP_FILE);
  }
});
