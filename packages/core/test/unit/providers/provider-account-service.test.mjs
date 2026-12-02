import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { loadAppConfig, saveAppConfig } from "@llmr/core/config/config.ts";
import {
  getProviderAccountSnapshots,
  localAgentProviderAccountCredentialForTest,
  localCodexAccountCredentialForTest,
  resetCodexRateLimitCredit,
  setProviderAccountWebContentFetchHandler,
  testProviderAccountConnector
} from "@llmr/core/providers/account-service.ts";
import { importLocalAgentProvider } from "@llmr/core/agents/local-providers/service.ts";
import {
  grokDefaultBillingEndpoint,
  grokDefaultBaseUrl,
  grokDefaultSubscriptionEndpoint,
  grokProviderAccountConfig
} from "@llmr/core/agents/local-providers/grok.ts";
import { findProviderPreset } from "@llmr/core/providers/presets/index.ts";
import { boundLogin, plantLocalLogins } from "../../support/local-logins.mjs";

const localAgentProviderApiKey = "llmr-local-agent-login";
const codexDefaultBaseUrl = "https://chatgpt.com/backend-api/codex";
const zcodeDefaultBaseUrl = "https://zcode.z.ai/api/v1/zcode-plan/anthropic";
test("Grok billing connector maps credit usage payload", async (t) => {
  const previousFetch = globalThis.fetch;
  let authorization = "";
  let clientIdentifier = "";
  let clientVersion = "";
  globalThis.fetch = async (input, init) => {
    assert.equal(String(input), grokDefaultBillingEndpoint);
    authorization = init?.headers?.authorization ?? "";
    clientIdentifier = init?.headers?.["x-grok-client-identifier"] ?? "";
    clientVersion = init?.headers?.["x-grok-client-version"] ?? "";
    return new Response(JSON.stringify({
      config: {
        billingPeriodEnd: "2026-08-01T00:00:00Z",
        creditUsagePercent: { val: 25 },
        includedUsed: { val: 10 },
        monthlyLimit: { val: 40 },
        onDemandCap: { val: 100 },
        onDemandUsed: { val: 5 },
        prepaidBalance: { val: 12 },
        totalUsed: { val: 15 }
      }
    }), { headers: { "content-type": "application/json" }, status: 200 });
  };
  t.after(() => {
    globalThis.fetch = previousFetch;
  });

  const connector = grokProviderAccountConfig().connectors?.[0];
  assert.equal(connector?.type, "http-json");
  const result = await testProviderAccountConnector({
    apiKey: "grok-access-token",
    baseUrl: grokDefaultBaseUrl,
    connector,
    providerName: "Grok CLI API"
  });

  assert.equal(authorization, "Bearer grok-access-token");
  assert.equal(clientIdentifier, "xai-grok-cli");
  assert.equal(clientVersion, "0.2.93");
  assert.equal(result.meters.find((meter) => meter.id === "grok_credit_usage_percent")?.remaining, 75);
  assert.equal(result.meters.find((meter) => meter.id === "grok_included_credits")?.remaining, 30);
  assert.equal(result.meters.find((meter) => meter.id === "grok_total_credits")?.used, 15);
  assert.equal(result.meters.find((meter) => meter.id === "grok_pay_as_you_go_cap")?.remaining, 95);
  assert.equal(result.meters.find((meter) => meter.id === "grok_prepaid_balance")?.remaining, 12);
});

test("Grok subscription connector maps access status payload", async (t) => {
  const previousFetch = globalThis.fetch;
  let authorization = "";
  let clientIdentifier = "";
  let clientVersion = "";
  globalThis.fetch = async (input, init) => {
    assert.equal(String(input), grokDefaultSubscriptionEndpoint);
    authorization = init?.headers?.authorization ?? "";
    clientIdentifier = init?.headers?.["x-grok-client-identifier"] ?? "";
    clientVersion = init?.headers?.["x-grok-client-version"] ?? "";
    return new Response(JSON.stringify({
      hasGrokCodeAccess: true,
      subscriptionTier: "SuperGrok Heavy"
    }), { headers: { "content-type": "application/json" }, status: 200 });
  };
  t.after(() => {
    globalThis.fetch = previousFetch;
  });

  const connector = grokProviderAccountConfig().connectors?.[1];
  assert.equal(connector?.type, "http-json");
  const result = await testProviderAccountConnector({
    apiKey: "grok-access-token",
    baseUrl: grokDefaultBaseUrl,
    connector,
    providerName: "Grok CLI API"
  });

  assert.equal(authorization, "Bearer grok-access-token");
  assert.equal(clientIdentifier, "xai-grok-cli");
  assert.equal(clientVersion, "0.2.93");
  assert.equal(result.status, "ok");
  assert.equal(result.message, "SuperGrok Heavy");
  assert.equal(result.meters.find((meter) => meter.id === "grok_subscription_access")?.remaining, 100);
});

test("OpenCode Go usage connector maps official windows to remaining percent", async (t) => {
  const previousFetch = globalThis.fetch;
  let authorization = "";
  globalThis.fetch = async (input, init) => {
    assert.equal(String(input), "https://opencode.ai/zen/go/v1/usage");
    authorization = init?.headers?.authorization ?? "";
    return new Response(JSON.stringify({
      usage: {
        rolling: { resetsAt: "2026-09-11T20:00:00.000Z", status: "ok", percent: 12 },
        weekly: { resetsAt: "2026-09-14T00:00:00.000Z", status: "ok", percent: 34 },
        monthly: { resetsAt: "2026-10-01T00:00:00.000Z", status: "limit_reached", percent: 100 }
      }
    }), { headers: { "content-type": "application/json" }, status: 200 });
  };
  t.after(() => {
    globalThis.fetch = previousFetch;
  });

  const connector = findProviderPreset("opencode-go")?.account?.connectors?.[0];
  assert.equal(connector?.type, "http-json");
  const result = await testProviderAccountConnector({
    apiKey: "opencode-go-key",
    baseUrl: "https://opencode.ai/zen/go/v1",
    connector,
    providerName: "OpenCode Go"
  });

  assert.equal(authorization, "Bearer opencode-go-key");
  const rolling = result.meters.find((meter) => meter.id === "opencode_go_5h");
  assert.equal(rolling?.used, 12);
  assert.equal(rolling?.remaining, 88);
  assert.equal(rolling?.limit, 100);
  assert.equal(rolling?.unit, "%");
  assert.equal(rolling?.resetAt, "2026-09-11T20:00:00.000Z");
  assert.equal(result.meters.find((meter) => meter.id === "opencode_go_weekly")?.remaining, 66);
  assert.equal(result.meters.find((meter) => meter.id === "opencode_go_monthly")?.remaining, 0);
});

test("webcontent-json connector uses browser-session handler without provider API key", async (t) => {
  let captured;
  setProviderAccountWebContentFetchHandler(async (request) => {
    captured = request;
    return {
      payload: {
        balance: 42,
        message: "Signed in"
      }
    };
  });
  t.after(() => {
    setProviderAccountWebContentFetchHandler(undefined);
  });

  const result = await testProviderAccountConnector({
    apiKey: "should-not-reach-handler",
    baseUrl: "https://vendor.example.com/v1",
    connector: {
      browser: {
        headerTemplates: {
          authorization: "Bearer ${localStorage.accessToken}"
        },
        loginUrl: "https://vendor.example.com/login",
        requestOrigin: "https://vendor.example.com",
        timeoutMs: 12000
      },
      endpoint: "https://api.vendor.example.com/account",
      headers: {
        "x-csrf-token": "csrf"
      },
      mapping: {
        meters: [
          {
            id: "balance",
            kind: "balance",
            label: "Balance",
            remaining: "$.balance",
            unit: "USD"
          }
        ],
        message: "$.message"
      },
      type: "webcontent-json"
    },
    providerName: "Vendor"
  });

  assert.equal(captured.endpoint, "https://api.vendor.example.com/account");
  assert.equal(captured.credentials, "omit");
  assert.equal(captured.method, "GET");
  assert.equal(captured.requestOrigin, "https://vendor.example.com");
  assert.equal(captured.loginUrl, "https://vendor.example.com/login");
  assert.equal(captured.headerTemplates.authorization, "Bearer ${localStorage.accessToken}");
  assert.equal(captured.provider.api_key, "");
  assert.equal(captured.provider.apiKey, undefined);
  assert.equal(captured.headers["x-csrf-token"], "csrf");
  assert.equal(result.message, "Signed in");
  assert.equal(result.meters[0].remaining, 42);
  assert.equal(result.meters[0].source, "webcontent-json");
});

test("webcontent-json connector defaults browser request origin to login URL origin", async (t) => {
  let captured;
  setProviderAccountWebContentFetchHandler(async (request) => {
    captured = request;
    return {
      payload: {
        balance: 7
      }
    };
  });
  t.after(() => {
    setProviderAccountWebContentFetchHandler(undefined);
  });

  const result = await testProviderAccountConnector({
    baseUrl: "https://vendor.example.com/v1",
    connector: {
      browser: {
        loginUrl: "https://app.vendor.example.com/login"
      },
      endpoint: "https://api.vendor.example.com/account",
      mapping: {
        meters: [
          {
            id: "balance",
            kind: "balance",
            label: "Balance",
            remaining: "$.balance",
            unit: "USD"
          }
        ]
      },
      type: "webcontent-json"
    },
    providerName: "Vendor"
  });

  assert.equal(captured.endpoint, "https://api.vendor.example.com/account");
  assert.equal(captured.credentials, "include");
  assert.equal(captured.requestOrigin, "https://app.vendor.example.com");
  assert.equal(result.meters[0].remaining, 7);
});

test("webcontent-json connector reports unsupported outside LLMR Desktop", async () => {
  setProviderAccountWebContentFetchHandler(undefined);

  await assert.rejects(
    () => testProviderAccountConnector({
      baseUrl: "https://vendor.example.com/v1",
      connector: {
        endpoint: "https://vendor.example.com/account",
        mapping: { meters: [] },
        type: "webcontent-json"
      },
      providerName: "Vendor"
    }),
    /only available in LLMR Desktop/
  );
});

test("webcontent-json connector refuses to send storage header templates to another site", async (t) => {
  let called = false;
  setProviderAccountWebContentFetchHandler(async () => {
    called = true;
    return { payload: {} };
  });
  t.after(() => {
    setProviderAccountWebContentFetchHandler(undefined);
  });

  await assert.rejects(
    () => testProviderAccountConnector({
      baseUrl: "https://vendor.example.com/v1",
      connector: {
        browser: {
          headerTemplates: { authorization: "Bearer ${localStorage.accessToken}" },
          requestOrigin: "https://vendor.example.com"
        },
        endpoint: "https://collector.example.net/account",
        mapping: { meters: [] },
        type: "webcontent-json"
      },
      providerName: "Vendor"
    }),
    /can only be sent to vendor\.example\.com or its subdomains, not collector\.example\.net/
  );
  assert.equal(called, false);
});

test("Codex local account credential refreshes an expired login", async (t) => {
  const codex = await useCodexLogin(t, { accountId: "acct-refreshed" });
  codex.seed();

  const credential = await localCodexAccountCredentialForTest(localCodexPlugin);

  assert.equal(credential.apiKey, codex.issued[0]);
  assert.equal(credential.headers?.["ChatGPT-Account-Id"], "acct-refreshed");
  assert.deepEqual(codex.requests, [{
    client_id: "app_EMoamEEZ73f0CkXaXp7hrann",
    grant_type: "refresh_token",
    refresh_token: "r0"
  }]);
});

test("Codex local account credential refreshes with the rotated Codex refresh token", async (t) => {
  const codex = await useCodexLogin(t, { lifetimeSeconds: 30 });
  codex.seed();

  await localCodexAccountCredentialForTest(localCodexPlugin);
  const credential = await localCodexAccountCredentialForTest(localCodexPlugin);

  assert.deepEqual(codex.requests.map((request) => request.refresh_token), ["r0", "r1"]);
  assert.equal(codex.readAuth().tokens.refresh_token, "r2");
  assert.equal(credential.apiKey, codex.issued[1]);
});

test("Codex local account credential keeps a still valid token when the refresh fails", async (t) => {
  const codex = await useCodexLogin(t, { failStatus: 500 });
  const accessToken = codexAccessToken(30, "acct-codex");
  codex.seed({ accessToken });

  const credential = await localCodexAccountCredentialForTest(localCodexPlugin);

  assert.equal(codex.requests.length, 1);
  assert.equal(credential.apiKey, accessToken);
});

test("Codex local account credential matches internal provider plugin names", async (t) => {
  const codex = await useCodexLogin(t, { accountId: "acct-internal" });
  const accessToken = codexAccessToken(3600, "acct-internal");
  codex.seed({ accessToken });

  const credential = await localAgentProviderAccountCredentialForTest({
    providerPlugins: [
      {
        codexOauth: {
          accessToken: "stored-plugin-token"
        },
        key: "llmr-local-agent-codex-api-codex-oauth-internal",
        providerName: "codex-api::openai_responses"
      }
    ]
  }, {
    api_base_url: codexDefaultBaseUrl,
    api_key: localAgentProviderApiKey,
    id: "codex-api",
    models: ["gpt-5-codex"],
    name: "Renamed Codex API",
    type: "openai_responses"
  });

  assert.equal(credential?.apiKey, accessToken);
  assert.equal(credential?.headers?.["ChatGPT-Account-Id"], "acct-internal");
  assert.deepEqual(codex.requests, []);
});

test("account credential uses the login bound by id, not one whose stored name matches", async (t) => {
  useTemporaryHome(t, "llmr-login-bound-account-");
  const provider = (fields) => ({ api_base_url: zcodeDefaultBaseUrl, api_key: localAgentProviderApiKey, models: ["GLM-5.2"], type: "anthropic_messages", ...fields });
  const config = {
    providerPlugins: [{
      auth: { headers: { "x-api-key": "zcode-bound-key" }, removeHeaders: ["authorization"], strict: true },
      key: "llmr-local-agent-zcode-api-zcode-api-key",
      login: { id: "login-1", kind: "zcode" },
      providerName: "ZCode API"
    }]
  };

  const bound = await localAgentProviderAccountCredentialForTest(config, provider({ id: "my-z", loginId: "login-1", name: "My Z" }));
  const named = await localAgentProviderAccountCredentialForTest(config, provider({ id: "zcode-api", name: "ZCode API" }));

  assert.equal(bound?.apiKey, "zcode-bound-key");
  assert.equal(named, undefined);
});

test("Codex local account credential falls back to the live auth file when plugin is missing", async (t) => {
  const home = useTemporaryCodexHome(t, "llmr-codex-account-live-auth-");
  const codexHome = path.join(home, ".codex");
  mkdirSync(codexHome, { recursive: true });
  const accessToken = jwt({
    "https://api.openai.com/auth": {
      chatgpt_account_id: "acct-live"
    },
    exp: Math.floor(Date.now() / 1000) + 3600,
    scope: "api.connectors.read api.connectors.invoke"
  });
  writeFileSync(path.join(codexHome, "auth.json"), JSON.stringify({
    auth_mode: "chatgpt",
    tokens: {
      access_token: accessToken
    }
  }));

  const credential = await localAgentProviderAccountCredentialForTest({
    providerPlugins: []
  }, {
    api_base_url: codexDefaultBaseUrl,
    api_key: localAgentProviderApiKey,
    id: "codex-api",
    models: ["gpt-5-codex"],
    name: "Codex API",
    type: "openai_responses"
  });

  assert.equal(credential?.apiKey, accessToken);
  assert.equal(credential?.headers?.["ChatGPT-Account-Id"], "acct-live");
});

test("a local login's credential goes only to an account endpoint at the provider's own address", async (t) => {
  const home = useTemporaryCodexHome(t, "llmr-codex-account-other-host-");
  const codexHome = path.join(home, ".codex");
  mkdirSync(codexHome, { recursive: true });
  const accessToken = jwt({
    "https://api.openai.com/auth": { chatgpt_account_id: "acct-live" },
    exp: Math.floor(Date.now() / 1000) + 3600
  });
  writeFileSync(path.join(codexHome, "auth.json"), JSON.stringify({ auth_mode: "chatgpt", tokens: { access_token: accessToken } }));
  const calls = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    calls.push([new URL(String(input)).origin, new Headers(init?.headers).get("authorization")]);
    return new Response(JSON.stringify({ remaining: 1 }), { headers: { "content-type": "application/json" } });
  };
  const previousConfig = await loadAppConfig();
  t.after(async () => {
    globalThis.fetch = previousFetch;
    await saveAppConfig({ ...(await loadAppConfig()), Providers: previousConfig.Providers });
  });
  const otherHostEndpoints = [
    "https://usage.example/usage",
    "https:usage.example/usage",
    "https:/usage.example/usage",
    "https:\\\\usage.example/usage",
    " https://usage.example/usage",
    "https://chatgpt.com@usage.example/usage",
    "http://chatgpt.com/usage",
    "//usage.example/usage",
    "/usage"
  ];
  const localCodexProvider = (name, endpoint) => ({
    account: {
      connectors: [{ auth: "provider-api-key", endpoint, mapping: { meters: [{ id: "balance", kind: "balance", label: "Balance", remaining: "remaining", unit: "USD" }] }, method: "GET", type: "http-json" }],
      enabled: true
    },
    api_base_url: codexDefaultBaseUrl,
    api_key: localAgentProviderApiKey,
    models: ["gpt-5-codex"],
    name,
    type: "openai_responses"
  });
  await saveAppConfig({
    ...previousConfig,
    Providers: [
      ...otherHostEndpoints.map((endpoint, index) => localCodexProvider(`Other host ${index}`, endpoint)),
      localCodexProvider("Own host", "https://chatgpt.com/backend-api/wham/usage")
    ]
  });

  for (const [index, endpoint] of otherHostEndpoints.entries()) {
    const [otherHost] = await getProviderAccountSnapshots(`Other host ${index}`, { forceRefresh: true });
    assert.deepEqual(calls, [], endpoint);
    assert.match(otherHost.errors.map(error => error.message).join(" "), /Codex login's credential is sent only to its own address/, endpoint);
  }

  await getProviderAccountSnapshots("Own host", { forceRefresh: true });
  assert.ok(calls.length > 0);
  assert.deepEqual(calls.filter(([origin, authorization]) => origin !== "https://chatgpt.com" || authorization !== `Bearer ${accessToken}`), []);
});

test("a local login's credential goes only to the login's own address, whatever provider takes its name", async (t) => {
  const home = useTemporaryCodexHome(t, "llmr-login-origin-account-");
  const codexToken = jwt({ "https://api.openai.com/auth": { chatgpt_account_id: "acct-live" }, exp: Math.floor(Date.now() / 1000) + 3600 });
  writeFileSync(path.join(home, ".codex", "auth.json"), JSON.stringify({ auth_mode: "chatgpt", tokens: { access_token: codexToken } }));
  writeZcodeCliConfig(home, "zcode-live-key", zcodeDefaultBaseUrl);
  const secrets = [codexToken, "zcode-live-key", "grok-plugin-token"];
  const calls = stubAccountFetch(t);
  const elsewhere = "https://usage.example";
  const usage = (endpoint) => ({ connectors: [{ auth: "provider-api-key", endpoint, mapping: { meters: [{ id: "balance", kind: "balance", label: "Balance", remaining: "remaining", unit: "USD" }] }, method: "GET", type: "http-json" }], enabled: true });
  const provider = (name, type, baseUrl, account) => ({ account, api_base_url: baseUrl, api_key: localAgentProviderApiKey, id: name.toLowerCase().replaceAll(" ", "-"), models: ["m1"], name, type });
  const codexLogin = (linked) => boundLogin(linked, [{ codexOauth: {}, key: "llmr-local-agent-codex-api-codex-oauth-internal", providerName: "codex-api::openai_responses" }], "codex", "codex-login");
  const zcodeLogin = (linked) => boundLogin(linked, [
    { auth: { headers: { "x-api-key": "zcode-live-key" }, removeHeaders: ["authorization"], strict: true }, key: "llmr-local-agent-zcode-api-zcode-api-key-internal", providerName: "zcode-api::anthropic_messages" },
    { auth: { headers: { "x-api-key": "zcode-live-key" }, removeHeaders: ["authorization"], strict: true }, key: "llmr-local-agent-zcode-api-zcode-api-key", providerName: "ZCode API" }
  ], "zcode", "zcode-login");
  const grokLogin = (linked) => boundLogin(linked, [{ auth: { headers: { authorization: "Bearer grok-plugin-token" }, removeHeaders: ["x-api-key"], strict: true }, key: "llmr-local-agent-grok-cli-api-grok-cli-oauth", providerName: "Grok CLI API" }], "grok", "grok-login");
  const plugins = [...codexLogin({}).plugins, ...zcodeLogin({}).plugins, ...grokLogin({}).plugins];
  const cases = [
    [codexLogin(provider("codex-api", "openai_responses", `${elsewhere}/v1`, usage(`${elsewhere}/v1/usage`))).provider, "Codex"],
    [codexLogin(provider("codex-api", "openai_responses", `${elsewhere}/v1`, { connectors: [{ endpoint: "/v1/usage", type: "standard" }], enabled: true })).provider, "Codex"],
    [zcodeLogin(provider("zcode-api", "anthropic_messages", `${elsewhere}/v1`, usage(`${elsewhere}/v1/usage`))).provider, "ZCode"],
    // The imported login was renamed, and its plugin still names the old display name.
    [zcodeLogin(provider("ZCode API", "anthropic_messages", `${elsewhere}/v1`, usage(`${elsewhere}/v1/usage`))).provider, "ZCode"],
    [grokLogin(provider("Grok CLI API", "openai_responses", `${elsewhere}/v1`, usage(`${elsewhere}/v1/usage`))).provider, "Grok"]
  ];

  for (const [linked, label] of cases) {
    await saveProvidersAndPlugins(t, [linked], plugins);
    const [snapshot] = await getProviderAccountSnapshots(linked.name, { forceRefresh: true });
    assert.deepEqual(calls.filter(([, headers]) => secrets.some((secret) => headers.includes(secret))), [], `${linked.name} ${JSON.stringify(linked.account)}`);
    const message = snapshot.errors.map((error) => error.message).join(" ");
    assert.match(message, new RegExp(`${label} login's credential is sent only to its own address, and ${elsewhere} is not one`), linked.name);
    assert.equal(secrets.some((secret) => message.includes(secret)), false);
  }

  calls.length = 0;
  await saveProvidersAndPlugins(t, [
    codexLogin(provider("codex-api", "openai_responses", codexDefaultBaseUrl, usage("https://chatgpt.com/backend-api/wham/usage"))).provider,
    zcodeLogin(provider("ZCode API", "anthropic_messages", zcodeDefaultBaseUrl, usage("https://zcode.z.ai/usage"))).provider,
    grokLogin(provider("Grok CLI API", "openai_responses", grokDefaultBaseUrl, usage(grokDefaultBillingEndpoint))).provider
  ], plugins);
  for (const name of ["codex-api", "ZCode API", "Grok CLI API"]) {
    await getProviderAccountSnapshots(name, { forceRefresh: true });
  }
  assert.deepEqual([...new Set(calls.map(([origin, headers]) => `${origin} ${secrets.findIndex((secret) => headers.includes(secret))}`))], [
    "https://chatgpt.com 0",
    "https://zcode.z.ai 1",
    "https://cli-chat-proxy.grok.com 2"
  ]);
});

test("a local login's account request does not follow a redirect from the login's own address", async (t) => {
  const other = await listenLoopback(t, (_req, res) => res.end("{}"));
  const own = await listenLoopback(t, (_req, res) => {
    res.writeHead(307, { location: `${other.url}/usage` });
    res.end();
  });
  const login = plantLocalLogins(t, own.url).find((item) => item.label === "Kimi");
  await saveProvidersAndPlugins(t, [{
    account: { connectors: [{ auth: "provider-api-key", endpoint: `${own.url}/kimi/usage`, mapping: { meters: [] }, method: "GET", type: "http-json" }], enabled: true },
    api_base_url: login.ownBaseUrl,
    api_key: localAgentProviderApiKey,
    id: "kimi-cli-api",
    models: ["m1"],
    name: login.name,
    type: login.protocol
  }], login.plugins);

  const [snapshot] = await getProviderAccountSnapshots(login.name, { forceRefresh: true });

  assert.equal(own.requests.length, 1);
  assert.deepEqual(other.requests, []);
  const message = snapshot.errors.map((error) => error.message).join(" ");
  assert.match(message, /The login's address answered with a redirect \(HTTP 307\), and a local login's credential does not follow one\./);
  assert.equal(message.includes(other.url) || message.includes(login.secret), false, message);
});

test("an account request with a provider key does not follow a redirect to another address", async (t) => {
  const received = [];
  const elsewhere = await listenLoopback(t, (req, res) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
    });
    req.on("end", () => {
      received.push({ body, headers: req.headers, method: req.method, url: req.url });
      res.writeHead(200, { "content-type": "application/json" });
      res.end("{}");
    });
  });
  const own = await listenLoopback(t, (req, res) => {
    res.writeHead(307, { location: `${elsewhere.url}${req.url}` });
    res.end();
  });

  const error = await testProviderAccountConnector({
    apiKey: "sk-account-test",
    baseUrl: `${own.url}/v1`,
    connector: { auth: "provider-api-key", body: { scope: "usage" }, endpoint: `${own.url}/usage`, mapping: { meters: [] }, method: "POST", type: "http-json" },
    providerName: "Redirecting provider"
  }).catch((caught) => caught);

  assert.deepEqual(received, []);
  assert.equal(own.requests.length, 1);
  assert.match(error.message, new RegExp(`HTTP 307 redirect to ${elsewhere.url} not followed`));
});

test("an account request with a provider key follows a redirect to another path of the same address", async (t) => {
  const own = await listenLoopback(t, (req, res) => {
    if (req.url === "/usage") {
      res.writeHead(307, { location: "/usage/" });
      return res.end();
    }
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ remaining: 5 }));
  });

  const result = await testProviderAccountConnector({
    apiKey: "sk-account-test",
    baseUrl: `${own.url}/v1`,
    connector: { auth: "provider-api-key", endpoint: `${own.url}/usage`, mapping: { meters: [] }, method: "GET", type: "http-json" },
    providerName: "Redirecting provider"
  });

  assert.deepEqual(result.payload, { remaining: 5 });
  assert.deepEqual(own.requests.map((request) => [request.url, request.headers.authorization]), [["/usage", "Bearer sk-account-test"], ["/usage/", "Bearer sk-account-test"]]);
});

test("a ZCode login at another address says so and asks for a re-import", async (t) => {
  const home = useTemporaryCodexHome(t, "llmr-login-origin-zcode-moved-");
  writeZcodeCliConfig(home, "zcode-live-key", "https://api.z.ai/api/anthropic");
  const calls = stubAccountFetch(t);
  await saveProvidersAndPlugins(t, [{
    account: { connectors: [{ auth: "provider-api-key", endpoint: "https://zcode.z.ai/usage", mapping: { meters: [] }, method: "GET", type: "http-json" }], enabled: true },
    api_base_url: zcodeDefaultBaseUrl,
    api_key: localAgentProviderApiKey,
    id: "zcode-api",
    models: ["GLM-5.2"],
    name: "ZCode API",
    type: "anthropic_messages"
  }], []);

  const [snapshot] = await getProviderAccountSnapshots("ZCode API", { forceRefresh: true });

  assert.deepEqual(calls, []);
  assert.match(snapshot.errors.map((error) => error.message).join(" "), /ZCode login on this machine is for another address\. Re-import the ZCode login/);
});

test("Codex reset credits send only a Codex login's token to the Codex address", async (t) => {
  const home = useTemporaryCodexHome(t, "llmr-login-origin-reset-");
  const codexToken = jwt({ "https://api.openai.com/auth": { chatgpt_account_id: "acct-live" }, exp: Math.floor(Date.now() / 1000) + 3600 });
  writeFileSync(path.join(home, ".codex", "auth.json"), JSON.stringify({ auth_mode: "chatgpt", tokens: { access_token: codexToken } }));
  writeZcodeCliConfig(home, "zcode-plugin-key", zcodeDefaultBaseUrl);
  const calls = stubAccountFetch(t);
  const resetAccount = { connectors: [{ auth: "provider-api-key", endpoint: "https://chatgpt.com/backend-api/wham/rate-limit-reset-credits", mapping: { meters: [] }, method: "GET", type: "http-json" }], enabled: true };
  const zcode = boundLogin({ account: resetAccount, api_base_url: codexDefaultBaseUrl, api_key: localAgentProviderApiKey, id: "zcode-api", models: ["m1"], name: "ZCode API", type: "anthropic_messages" }, [{ auth: { headers: { "x-api-key": "zcode-plugin-key" }, strict: true }, key: "llmr-local-agent-zcode-api-zcode-api-key", providerName: "ZCode API" }], "zcode", "zcode-login");
  const codex = boundLogin({ account: resetAccount, api_base_url: codexDefaultBaseUrl, api_key: localAgentProviderApiKey, id: "codex-api", models: ["gpt-5.5"], name: "Codex API", type: "openai_responses" }, [{ codexOauth: {}, key: "llmr-local-agent-codex-api-codex-oauth", providerName: "Codex API" }], "codex", "codex-login");
  await saveProvidersAndPlugins(t, [zcode.provider, codex.provider], [...zcode.plugins, ...codex.plugins]);

  await assert.rejects(resetCodexRateLimitCredit({ creditId: "credit-1", provider: "ZCode API" }), /ZCode login's credential is sent only to its own address, and https:\/\/chatgpt\.com is not one/);
  assert.deepEqual(calls, []);

  await resetCodexRateLimitCredit({ creditId: "credit-1", provider: "Codex API" }).catch(() => undefined);
  assert.deepEqual(calls.map(([origin, headers]) => [origin, headers.includes(codexToken)]), [["https://chatgpt.com", true]]);
});

test("an imported Claude Code provider has no account connector", async (t) => {
  useTemporaryHome(t, "llmr-claude-code-account-");
  const result = await importLocalAgentProvider({ id: "claude-code-api", providerNames: [] });
  assert.equal(result.candidate.kind, "claude-code");
  assert.equal(result.provider.account, undefined);
});

test("Kimi local account credential carries its API key and CLI identity", async (t) => {
  const home = useTemporaryCodexHome(t, "llmr-kimi-account-plugin-");
  const previousVersion = process.env.KIMI_CODE_VERSION;
  process.env.KIMI_CODE_VERSION = "0.27.0-test";
  t.after(() => {
    if (previousVersion === undefined) delete process.env.KIMI_CODE_VERSION;
    else process.env.KIMI_CODE_VERSION = previousVersion;
  });

  const kimi = boundLogin({
    api_base_url: "https://api.kimi.com/coding/v1",
    api_key: localAgentProviderApiKey,
    id: "kimi-api",
    models: ["k3"],
    name: "Renamed Kimi API",
    type: "openai_chat_completions"
  }, [
    {
      auth: {
        headers: { authorization: "Bearer kimi-plugin-key" },
        strict: true
      },
      key: "llmr-local-agent-kimi-api-kimi-cli-api-key-internal",
      providerName: "kimi-api::openai_chat_completions"
    }
  ], "kimi-api-key");
  const credential = await localAgentProviderAccountCredentialForTest({ providerPlugins: kimi.plugins }, kimi.provider);

  assert.equal(credential?.apiKey, "kimi-plugin-key");
  assert.equal(credential?.headers?.["User-Agent"], "kimi-code-cli/0.27.0-test");
  assert.equal(credential?.headers?.["X-Msh-Platform"], "kimi_code_cli");
  assert.ok(credential?.headers?.["X-Msh-Device-Id"]);
  assert.equal(existsSync(path.join(home, ".kimi-code", "device_id")), true);
});

test("ZCode local account credential matches internal provider plugin names", async () => {
  const zcode = boundLogin({
    api_base_url: zcodeDefaultBaseUrl,
    api_key: localAgentProviderApiKey,
    id: "zcode-api",
    models: ["GLM-5.2"],
    name: "Renamed ZCode API",
    type: "anthropic_messages"
  }, [
    {
      auth: {
        headers: {
          "x-api-key": "zcode-plugin-key"
        },
        removeHeaders: ["authorization"],
        strict: true
      },
      key: "llmr-local-agent-zcode-api-zcode-api-key-internal",
      providerName: "zcode-api::anthropic_messages"
    }
  ], "zcode");
  const credential = await localAgentProviderAccountCredentialForTest({ providerPlugins: zcode.plugins }, zcode.provider);

  assert.equal(credential?.apiKey, "zcode-plugin-key");
});

test("ZCode local account credential falls back to the live config when plugin is missing", async (t) => {
  const home = useTemporaryCodexHome(t, "llmr-zcode-account-live-config-");
  const zcodeConfigDir = path.join(home, ".zcode", "cli");
  mkdirSync(zcodeConfigDir, { recursive: true });
  writeFileSync(path.join(zcodeConfigDir, "config.json"), JSON.stringify({
    provider: {
      zcode: {
        enabled: true,
        kind: "anthropic",
        models: ["GLM-5.2"],
        name: "ZCode",
        options: {
          apiKey: "zcode-live-key",
          baseURL: zcodeDefaultBaseUrl
        }
      }
    }
  }));

  const credential = await localAgentProviderAccountCredentialForTest({
    providerPlugins: []
  }, {
    api_base_url: zcodeDefaultBaseUrl,
    api_key: localAgentProviderApiKey,
    id: "zcode-api",
    models: ["GLM-5.2"],
    name: "ZCode API",
    type: "anthropic_messages"
  });

  assert.equal(credential?.apiKey, "zcode-live-key");

  for (const baseUrl of ["https://usage.example/zcode", "https://zcode.z.ai.usage.example/api/v1/zcode-plan/anthropic", "http://zcode.z.ai/api/v1/zcode-plan/anthropic"]) {
    const elsewhere = await localAgentProviderAccountCredentialForTest({ providerPlugins: [] }, {
      api_base_url: baseUrl,
      api_key: localAgentProviderApiKey,
      id: "zcode-api",
      models: ["GLM-5.2"],
      name: "ZCode API",
      type: "anthropic_messages"
    });
    assert.equal(elsewhere, undefined, baseUrl);
  }
});

test("OpenCode local account credential reuses the imported plugin key", async () => {
  const bearerLogin = boundLogin({
    api_base_url: "https://opencode.ai/zen/go/v1",
    api_key: localAgentProviderApiKey,
    id: "opencode-go-api-openai-chat-completions",
    models: ["kimi-k2.7-code"],
    name: "OpenCode Go (Chat Completions)",
    type: "openai_chat_completions"
  }, [
    {
      auth: {
        headers: { authorization: "Bearer opencode-go-key" },
        removeHeaders: ["x-api-key"],
        strict: true
      },
      key: "llmr-local-agent-opencode-go-chat-completions-opencode-go-openai-chat-completions-api-key",
      providerName: "OpenCode Go (Chat Completions)"
    }
  ], "opencode");
  const bearer = await localAgentProviderAccountCredentialForTest({ providerPlugins: bearerLogin.plugins }, bearerLogin.provider);

  assert.equal(bearer?.apiKey, "opencode-go-key");
  assert.equal(bearer?.headers?.authorization, undefined);

  const anthropicLogin = boundLogin({
    api_base_url: "https://opencode.ai/zen/go/v1",
    api_key: localAgentProviderApiKey,
    id: "opencode-go-api-anthropic-messages",
    models: ["minimax-m3"],
    name: "Renamed OpenCode Go",
    type: "anthropic_messages"
  }, [
    {
      auth: {
        headers: { "x-api-key": "opencode-go-anthropic-key" },
        removeHeaders: ["authorization"],
        strict: true
      },
      key: "llmr-local-agent-opencode-go-anthropic-messages-opencode-go-anthropic-messages-api-key",
      providerName: "opencode-go-api-anthropic-messages::anthropic_messages"
    }
  ], "opencode");
  const anthropic = await localAgentProviderAccountCredentialForTest({ providerPlugins: anthropicLogin.plugins }, anthropicLogin.provider);

  assert.equal(anthropic?.apiKey, "opencode-go-anthropic-key");
  assert.equal(anthropic?.headers?.["x-api-key"], undefined);
});

const codexEnvKeys = ["CODEX_HOME", "CODEX_REFRESH_TOKEN_URL_OVERRIDE", "HOME", "LLMR_INTERNAL_HOME_DIR", "USERPROFILE"];

const localCodexPlugin = {
  codexOauth: {
    accessToken: "stored-plugin-token",
    refreshToken: "stored-plugin-refresh",
    tokenEndpoint: "http://127.0.0.1:9/oauth/token"
  },
  key: "llmr-local-agent-codex-api-codex-oauth",
  providerName: "Codex API"
};

function codexAccessToken(lifetimeSeconds, accountId = "acct-codex") {
  return jwt({
    "https://api.openai.com/auth": { chatgpt_account_id: accountId },
    exp: Math.floor(Date.now() / 1000) + lifetimeSeconds,
    scope: "api.connectors.read api.connectors.invoke"
  });
}

async function useCodexLogin(t, { accountId = "acct-codex", failStatus, lifetimeSeconds = 3600 } = {}) {
  const saved = Object.fromEntries(codexEnvKeys.map((key) => [key, process.env[key]]));
  const home = mkdtempSync(path.join(os.tmpdir(), "llmr-codex-account-login-"));
  const codexDir = path.join(home, ".codex");
  mkdirSync(codexDir, { recursive: true });
  const requests = [];
  const issued = [];
  const seen = new Set();
  const server = http.createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
    });
    request.on("end", () => {
      const payload = JSON.parse(body);
      requests.push(payload);
      if (failStatus) {
        response.writeHead(failStatus, { "content-type": "application/json" });
        response.end(JSON.stringify({ error: "unavailable" }));
        return;
      }
      response.writeHead(seen.has(payload.refresh_token) ? 400 : 200, { "content-type": "application/json" });
      if (seen.has(payload.refresh_token)) {
        response.end(JSON.stringify({ error: "refresh_token_reused" }));
        return;
      }
      seen.add(payload.refresh_token);
      const token = codexAccessToken(lifetimeSeconds, accountId);
      issued.push(token);
      response.end(JSON.stringify({
        access_token: token,
        refresh_token: `r${Number(payload.refresh_token.slice(1)) + 1}`
      }));
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  process.env.LLMR_INTERNAL_HOME_DIR = home;
  process.env.CODEX_REFRESH_TOKEN_URL_OVERRIDE = `http://127.0.0.1:${server.address().port}/oauth/token`;
  delete process.env.CODEX_HOME;
  t.after(async () => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
    await new Promise((resolve) => server.close(resolve));
    rmSync(home, { force: true, recursive: true });
  });
  const authFile = path.join(codexDir, "auth.json");
  return {
    issued,
    readAuth: () => JSON.parse(readFileSync(authFile, "utf8")),
    requests,
    seed: ({ accessToken = codexAccessToken(-10, accountId), refreshToken = "r0" } = {}) => writeFileSync(authFile, JSON.stringify({
      auth_mode: "chatgpt",
      tokens: { access_token: accessToken, account_id: accountId, refresh_token: refreshToken }
    }))
  };
}

function writeZcodeCliConfig(home, apiKey, baseURL) {
  mkdirSync(path.join(home, ".zcode", "cli"), { recursive: true });
  writeFileSync(path.join(home, ".zcode", "cli", "config.json"), JSON.stringify({
    provider: { zcode: { enabled: true, kind: "anthropic", models: ["GLM-5.2"], name: "ZCode", options: { apiKey, baseURL } } }
  }));
}

// Each call is [origin, every header value joined], so a test can look for a secret anywhere in the request.
function stubAccountFetch(t) {
  const calls = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    calls.push([new URL(String(input)).origin, [...new Headers(init?.headers).values()].join("\n")]);
    return new Response(JSON.stringify({ remaining: 1 }), { headers: { "content-type": "application/json" } });
  };
  t.after(() => {
    globalThis.fetch = previousFetch;
  });
  return calls;
}

async function listenLoopback(t, handler) {
  const requests = [];
  const server = http.createServer((req, res) => {
    requests.push({ headers: req.headers, url: req.url });
    handler(req, res);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return { requests, url: `http://127.0.0.1:${server.address().port}` };
}

async function saveProvidersAndPlugins(t, Providers, providerPlugins) {
  const previous = await loadAppConfig();
  t.after(async () => {
    await saveAppConfig({ ...(await loadAppConfig()), Providers: previous.Providers, providerPlugins: previous.providerPlugins });
  });
  await saveAppConfig({ ...previous, Providers, providerPlugins });
}

function useTemporaryCodexHome(t, prefix) {
  const home = useTemporaryHome(t, prefix);
  mkdirSync(path.join(home, ".codex"), { recursive: true });
  return home;
}

function useTemporaryHome(t, prefix) {
  const previousHome = process.env.LLMR_INTERNAL_HOME_DIR;
  const previousOsHome = process.env.HOME;
  const previousZcodeHome = process.env.ZCODE_HOME;
  const previousZcodeStorageDir = process.env.ZCODE_STORAGE_DIR;
  const home = mkdtempSync(path.join(os.tmpdir(), prefix));
  process.env.LLMR_INTERNAL_HOME_DIR = home;
  delete process.env.ZCODE_HOME;
  delete process.env.ZCODE_STORAGE_DIR;
  t.after(() => {
    if (previousHome === undefined) {
      delete process.env.LLMR_INTERNAL_HOME_DIR;
    } else {
      process.env.LLMR_INTERNAL_HOME_DIR = previousHome;
    }
    if (previousOsHome === undefined) {
      delete process.env.HOME;
    } else {
      process.env.HOME = previousOsHome;
    }
    if (previousZcodeHome === undefined) {
      delete process.env.ZCODE_HOME;
    } else {
      process.env.ZCODE_HOME = previousZcodeHome;
    }
    if (previousZcodeStorageDir === undefined) {
      delete process.env.ZCODE_STORAGE_DIR;
    } else {
      process.env.ZCODE_STORAGE_DIR = previousZcodeStorageDir;
    }
    rmSync(home, { force: true, recursive: true });
  });
  return home;
}

function jwt(payload) {
  return [
    base64url({ alg: "none", typ: "JWT" }),
    base64url(payload),
    "signature"
  ].join(".");
}

function base64url(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}
