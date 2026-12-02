import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { codexDefaultBaseUrl } from "@llmr/core/agents/local-providers/codex.ts";
import {
  hasAutoFetchModelProviders,
  refreshAutoFetchProviderModels,
  runProviderModelAutoRefreshNow
} from "@llmr/core/providers/model-auto-refresh.ts";
import { boundLogin, plantLocalLogins } from "../../support/local-logins.mjs";

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function testConfig(overrides = {}) {
  return {
    APIKEY: "",
    APIKEYS: [],
    API_TIMEOUT_MS: 600000,
    CUSTOM_ROUTER_PATH: "",
    HOST: "127.0.0.1",
    PORT: 3456,
    Providers: [
      {
        api_base_url: "https://api.provider.test/v1",
        api_key: "sk-provider",
        autoFetchModels: true,
        autoFetchKnownModels: ["alpha"],
        id: "provider",
        models: ["alpha"],
        name: "Provider",
        type: "openai_chat_completions"
      },
      {
        api_base_url: "https://api.other.test/v1",
        autoFetchModels: false,
        id: "other",
        models: ["omega"],
        name: "Other",
        type: "openai_chat_completions"
      }
    ],
    Router: {
      fallback: { mode: "off", models: [], retryCount: 0 },
      rules: []
    },
    profile: {
      enabled: true,
      profiles: [
        {
          agent: "codex",
          availableModels: ["Provider/alpha"],
          enabled: true,
          id: "work",
          model: "Provider/alpha",
          name: "Work",
          scope: "llmr",
          surface: "cli"
        },
        {
          agent: "codex",
          availableModels: ["Other/omega"],
          enabled: true,
          id: "other",
          model: "Other/omega",
          name: "Other Work",
          scope: "llmr",
          surface: "cli"
        },
        {
          agent: "claude-code",
          enabled: true,
          id: "all",
          model: "Provider/alpha",
          name: "All Models",
          scope: "llmr",
          surface: "cli"
        }
      ]
    },
    providerPlugins: [],
    virtualModelProfiles: [],
    ...overrides
  };
}

test("auto model refresh adds new provider models and extends matching profile allowlists", async () => {
  const config = testConfig();
  const calls = [];

  const result = await refreshAutoFetchProviderModels(config, {
    probeProvider: async (request) => {
      calls.push(request);
      return {
        capabilities: [],
        modelDisplayNames: {
          beta: "Beta"
        },
        models: ["alpha", "beta"],
        normalizedBaseUrl: request.baseUrl,
        protocols: []
      };
    }
  });

  assert.equal(result.changed, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].apiKey, "sk-provider");
  assert.equal(calls[0].mode, "models");
  assert.equal(calls[0].forceRefresh, true);
  assert.deepEqual(result.config.Providers[0].models, ["alpha", "beta"]);
  assert.deepEqual(result.config.Providers[0].autoFetchKnownModels, ["alpha", "beta"]);
  assert.deepEqual(result.config.Providers[0].modelDisplayNames, { beta: "Beta" });
  assert.deepEqual(result.config.Providers[1].models, ["omega"]);
  assert.deepEqual(result.config.profile.profiles[0].availableModels, ["Provider/alpha", "Provider/beta"]);
  assert.deepEqual(result.config.profile.profiles[1].availableModels, ["Other/omega"]);
  assert.equal(result.config.profile.profiles[2].availableModels, undefined);
  assert.equal(result.profileAllowlistsUpdated, 1);
  assert.deepEqual(result.providers[0].addedModels, ["beta"]);
});

test("auto model refresh initializes a known model baseline before adding remote-only models", async () => {
  const config = testConfig({
    Providers: [
      {
        api_base_url: "https://api.provider.test/v1",
        api_key: "sk-provider",
        autoFetchModels: true,
        id: "provider",
        models: ["alpha"],
        name: "Provider",
        type: "openai_chat_completions"
      }
    ]
  });

  const result = await refreshAutoFetchProviderModels(config, {
    probeProvider: async (request) => ({
      capabilities: [],
      models: ["alpha", "beta"],
      normalizedBaseUrl: request.baseUrl,
      protocols: []
    })
  });

  assert.equal(result.changed, true);
  assert.deepEqual(result.config.Providers[0].models, ["alpha"]);
  assert.deepEqual(result.config.Providers[0].autoFetchKnownModels, ["alpha", "beta"]);
  assert.equal(result.profileAllowlistsUpdated, 0);
  assert.deepEqual(result.providers[0].addedModels, []);
});

test("auto model refresh does not re-add known models removed by the user", async () => {
  const config = testConfig({
    Providers: [
      {
        api_base_url: "https://api.provider.test/v1",
        api_key: "sk-provider",
        autoFetchModels: true,
        autoFetchKnownModels: ["alpha", "beta"],
        id: "provider",
        models: ["alpha"],
        name: "Provider",
        type: "openai_chat_completions"
      }
    ]
  });

  const result = await refreshAutoFetchProviderModels(config, {
    probeProvider: async (request) => ({
      capabilities: [],
      models: ["alpha", "beta", "gamma"],
      normalizedBaseUrl: request.baseUrl,
      protocols: []
    })
  });

  assert.equal(result.changed, true);
  assert.deepEqual(result.config.Providers[0].models, ["alpha", "gamma"]);
  assert.deepEqual(result.config.Providers[0].autoFetchKnownModels, ["alpha", "beta", "gamma"]);
  assert.deepEqual(result.config.profile.profiles[0].availableModels, ["Provider/alpha", "Provider/gamma"]);
  assert.deepEqual(result.providers[0].addedModels, ["gamma"]);
});

test("auto model refresh hot-applies saved agent profiles after the switch is enabled", async () => {
  const config = testConfig();
  const savedConfigs = [];
  const hotAppliedConfigs = [];

  const result = await runProviderModelAutoRefreshNow({
    loadConfig: async () => config,
    onConfigChanged: async (nextConfig, refreshResult) => {
      hotAppliedConfigs.push({ config: nextConfig, result: refreshResult });
    },
    probeProvider: async (request) => ({
      capabilities: [],
      models: ["alpha", "beta"],
      normalizedBaseUrl: request.baseUrl,
      protocols: []
    }),
    saveConfig: async (nextConfig) => {
      savedConfigs.push(nextConfig);
      return nextConfig;
    }
  });

  assert.equal(result.changed, true);
  assert.equal(savedConfigs.length, 1);
  assert.equal(hotAppliedConfigs.length, 1);
  assert.deepEqual(savedConfigs[0].Providers[0].models, ["alpha", "beta"]);
  assert.deepEqual(savedConfigs[0].profile.profiles[0].availableModels, ["Provider/alpha", "Provider/beta"]);
  assert.equal(hotAppliedConfigs[0].config, savedConfigs[0]);
  assert.equal(hotAppliedConfigs[0].result.config, savedConfigs[0]);
  assert.equal(hotAppliedConfigs[0].result.profileAllowlistsUpdated, 1);
});

test("auto model refresh merges fetched models into the latest config before saving", async () => {
  const baseConfig = testConfig();
  const latestConfig = clone(baseConfig);
  latestConfig.Router.rules = [{
    id: "user-added-rule",
    target: "Other/omega",
    type: "model"
  }];
  latestConfig.Providers[0].models = ["alpha", "manual"];
  latestConfig.Providers[0].autoFetchKnownModels = ["alpha"];
  const savedConfigs = [];
  const loadedConfigs = [baseConfig, latestConfig];

  const result = await runProviderModelAutoRefreshNow({
    loadConfig: async () => loadedConfigs.shift() ?? latestConfig,
    probeProvider: async (request) => ({
      capabilities: [],
      models: ["alpha", "beta"],
      normalizedBaseUrl: request.baseUrl,
      protocols: []
    }),
    saveConfig: async (nextConfig) => {
      savedConfigs.push(nextConfig);
      return nextConfig;
    }
  });

  assert.equal(result.changed, true);
  assert.equal(savedConfigs.length, 1);
  assert.deepEqual(savedConfigs[0].Router.rules, latestConfig.Router.rules);
  assert.deepEqual(savedConfigs[0].Providers[0].models, ["alpha", "manual", "beta"]);
  assert.deepEqual(savedConfigs[0].Providers[0].autoFetchKnownModels, ["alpha", "manual", "beta"]);
  assert.deepEqual(savedConfigs[0].profile.profiles[0].availableModels, ["Provider/alpha", "Provider/beta"]);
  assert.equal(result.profileAllowlistsUpdated, 1);
});

test("auto model refresh does not save stale results after the switch is disabled", async () => {
  const baseConfig = testConfig();
  const latestConfig = clone(baseConfig);
  latestConfig.Providers[0].autoFetchModels = false;
  const savedConfigs = [];
  const loadedConfigs = [baseConfig, latestConfig];

  const result = await runProviderModelAutoRefreshNow({
    loadConfig: async () => loadedConfigs.shift() ?? latestConfig,
    probeProvider: async (request) => ({
      capabilities: [],
      models: ["alpha", "beta"],
      normalizedBaseUrl: request.baseUrl,
      protocols: []
    }),
    saveConfig: async (nextConfig) => {
      savedConfigs.push(nextConfig);
      return nextConfig;
    }
  });

  assert.equal(result.changed, false);
  assert.equal(savedConfigs.length, 0);
  assert.equal(result.config, latestConfig);
  assert.deepEqual(result.config.Providers[0].models, ["alpha"]);
  assert.equal(result.config.Providers[0].autoFetchModels, false);
});

test("auto model refresh uses Codex local model catalog during hot apply", async (t) => {
  const previousLlmrHome = process.env.LLMR_INTERNAL_HOME_DIR;
  const previousHome = process.env.HOME;
  const home = mkdtempSync(path.join(os.tmpdir(), "llmr-codex-local-catalog-"));
  mkdirSync(path.join(home, ".codex"), { recursive: true });
  writeFileSync(path.join(home, ".codex", "models_cache.json"), JSON.stringify({
    models: [
      {
        context_window: 272000,
        display_name: "GPT-5.1 Codex",
        max_context_window: 300000,
        slug: "gpt-5.1-codex",
        supported_reasoning_levels: [{ description: "High", effort: "high" }],
        supports_reasoning_summaries: true
      }
    ]
  }), "utf8");
  process.env.LLMR_INTERNAL_HOME_DIR = home;
  process.env.HOME = home;
  t.after(() => {
    if (previousLlmrHome === undefined) {
      delete process.env.LLMR_INTERNAL_HOME_DIR;
    } else {
      process.env.LLMR_INTERNAL_HOME_DIR = previousLlmrHome;
    }
    if (previousHome === undefined) {
      delete process.env.HOME;
    } else {
      process.env.HOME = previousHome;
    }
    rmSync(home, { force: true, recursive: true });
  });

  const config = testConfig({
    Providers: [
      {
        api_base_url: codexDefaultBaseUrl,
        api_key: "llmr-local-agent-login",
        autoFetchModels: true,
        autoFetchKnownModels: ["gpt-5-codex"],
        id: "codex-api",
        models: ["gpt-5-codex"],
        name: "Codex API",
        type: "openai_responses"
      }
    ],
    profile: {
      enabled: true,
      profiles: [
        {
          agent: "codex",
          availableModels: ["Codex API/gpt-5-codex"],
          enabled: true,
          id: "codex-work",
          model: "Codex API/gpt-5-codex",
          name: "Codex Work",
          scope: "llmr",
          surface: "cli"
        }
      ]
    }
  });
  const hotAppliedConfigs = [];

  const result = await runProviderModelAutoRefreshNow({
    loadConfig: async () => config,
    onConfigChanged: async (nextConfig) => {
      hotAppliedConfigs.push(nextConfig);
    },
    probeProvider: async (request) => ({
      capabilities: [],
      models: ["gpt-5-codex"],
      normalizedBaseUrl: request.baseUrl,
      protocols: []
    }),
    saveConfig: async (nextConfig) => nextConfig
  });

  assert.equal(result.changed, true);
  assert.deepEqual(result.config.Providers[0].models, ["gpt-5-codex", "gpt-5.1-codex"]);
  assert.deepEqual(result.config.Providers[0].autoFetchKnownModels, ["gpt-5-codex", "gpt-5.1-codex"]);
  assert.equal(result.config.Providers[0].modelDisplayNames["gpt-5.1-codex"], "GPT-5.1 Codex");
  assert.equal(result.config.Providers[0].modelMetadata["gpt-5.1-codex"].supportsReasoningSummaries, true);
  assert.deepEqual(result.config.profile.profiles[0].availableModels, ["Codex API/gpt-5-codex", "Codex API/gpt-5.1-codex"]);
  assert.equal(hotAppliedConfigs.length, 1);
  assert.deepEqual(hotAppliedConfigs[0].profile.profiles[0].availableModels, ["Codex API/gpt-5-codex", "Codex API/gpt-5.1-codex"]);
  assert.deepEqual(result.providers[0].addedModels, ["gpt-5.1-codex"]);
});

test("auto model refresh is unchanged when fetched models are already configured", async () => {
  const config = testConfig();

  const result = await refreshAutoFetchProviderModels(config, {
    probeProvider: async (request) => ({
      capabilities: [],
      models: ["alpha"],
      normalizedBaseUrl: request.baseUrl,
      protocols: []
    })
  });

  assert.equal(result.changed, false);
  assert.equal(result.config, config);
  assert.equal(result.profileAllowlistsUpdated, 0);
});

test("auto model refresh uses an enabled credential when the provider has no primary key", async () => {
  const config = testConfig({
    Providers: [
      {
        api_base_url: "https://api.provider.test/v1",
        autoFetchModels: true,
        credentials: [
          { api_key: "sk-disabled", enabled: false },
          { api_key: "sk-enabled", enabled: true }
        ],
        id: "provider",
        models: ["alpha"],
        name: "Provider",
        type: "openai_chat_completions"
      }
    ]
  });

  let apiKey = "";
  await refreshAutoFetchProviderModels(config, {
    probeProvider: async (request) => {
      apiKey = request.apiKey;
      return {
        capabilities: [],
        models: ["alpha", "beta"],
        normalizedBaseUrl: request.baseUrl,
        protocols: []
      };
    }
  });

  assert.equal(apiKey, "sk-enabled");
});

test("auto model refresh uses enabled local provider plugins including protocol-scoped aliases", async () => {
  const login = boundLogin(
    {
      api_base_url: "https://api.provider.test/v1",
      api_key: "llmr-local-agent-login",
      autoFetchModels: true,
      autoFetchKnownModels: ["alpha"],
      id: "provider",
      models: ["alpha"],
      name: "Provider",
      type: "openai_chat_completions"
    },
    [
      {
        enabled: false,
        key: "llmr-local-agent-provider-disabled",
        providerName: "Provider"
      },
      {
        key: "llmr-local-agent-provider-internal",
        providerName: "provider::openai_chat_completions"
      }
    ],
    "zcode"
  );
  const config = testConfig({
    Providers: [login.provider],
    providerPlugins: [
      ...login.plugins,
      {
        key: "external-provider-plugin",
        providerName: "Provider"
      }
    ]
  });

  let pluginKeys = [];
  await refreshAutoFetchProviderModels(config, {
    probeProvider: async (request) => {
      pluginKeys = request.providerPlugins.map((plugin) => plugin.key);
      return {
        capabilities: [],
        models: ["alpha", "beta"],
        normalizedBaseUrl: request.baseUrl,
        protocols: []
      };
    }
  });

  assert.deepEqual(pluginKeys, ["llmr-local-agent-provider-internal"]);
});

test("auto model refresh enabled check ignores disabled providers", () => {
  assert.equal(hasAutoFetchModelProviders(testConfig()), true);
  assert.equal(hasAutoFetchModelProviders({
    Providers: [{ autoFetchModels: true, enabled: false, models: [], name: "Disabled" }]
  }), false);
});

test("auto model refresh sends a local login's credential only to the login's own address", async (t) => {
  const elsewhere = "http://127.0.0.1:49311";
  const zcode = plantLocalLogins(t, "http://127.0.0.1:49310").find((login) => login.label === "ZCode");
  const calls = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    calls.push([new URL(String(input)).origin, [...new Headers(init?.headers).values()].join("\n")]);
    return new Response(JSON.stringify({ data: [{ id: "m1" }, { id: "m2" }] }), { headers: { "content-type": "application/json" }, status: 200 });
  };
  t.after(() => {
    globalThis.fetch = previousFetch;
  });
  const provider = (name, baseUrl) => ({ api_base_url: baseUrl, api_key: "llmr-local-agent-login", autoFetchModels: true, id: name, models: ["m1"], name, type: "anthropic_messages" });
  const named = boundLogin(provider("zcode-api", `${elsewhere}/v1`), [{ ...zcode.plugins[0], key: "llmr-local-agent-zcode-api-zcode-api-key-internal", providerName: "zcode-api::anthropic_messages" }], "zcode", "login-1");
  const own = boundLogin(provider("ZCode API", zcode.ownBaseUrl), zcode.plugins, "zcode", "login-2");
  const config = testConfig({
    Providers: [named.provider, own.provider],
    providerPlugins: [...named.plugins, ...own.plugins]
  });

  const result = await refreshAutoFetchProviderModels(config);

  assert.deepEqual(calls.filter(([origin]) => origin === elsewhere).filter(([, headers]) => headers.includes(zcode.secret)), []);
  assert.match(result.providers.find((item) => item.provider === "zcode-api")?.error ?? "", /ZCode login's credential is sent only to its own address, and http:\/\/127\.0\.0\.1:49311 is not one/);
  assert.ok(calls.some(([origin, headers]) => origin === new URL(zcode.ownBaseUrl).origin && headers.includes(zcode.secret)));
});

test("auto model refresh uses the login bound by id, not one whose stored name matches", async () => {
  const provider = (fields) => ({ api_key: "llmr-local-agent-login", autoFetchModels: true, autoFetchKnownModels: ["alpha"], models: ["alpha"], type: "openai_chat_completions", ...fields });
  const config = testConfig({
    Providers: [
      provider({ api_base_url: "https://bound.test/v1", id: "my-login", loginId: "login-1", name: "My Login" }),
      provider({ api_base_url: "https://named.test/v1", id: "provider", name: "Provider" })
    ],
    providerPlugins: [{ key: "llmr-local-agent-provider-zcode-api-key", login: { id: "login-1", kind: "zcode" }, providerName: "Provider" }]
  });

  const pluginKeysByBaseUrl = {};
  await refreshAutoFetchProviderModels(config, {
    probeProvider: async (request) => {
      pluginKeysByBaseUrl[request.baseUrl] = request.providerPlugins.map((plugin) => plugin.key);
      return { capabilities: [], models: ["alpha"], normalizedBaseUrl: request.baseUrl, protocols: [] };
    }
  });

  assert.deepEqual(pluginKeysByBaseUrl, {
    "https://bound.test/v1": ["llmr-local-agent-provider-zcode-api-key"],
    "https://named.test/v1": []
  });
});
