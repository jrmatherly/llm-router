import assert from "node:assert/strict";
import test from "node:test";
import {
  createProviderDeepLinkRequest,
  isAppDeepLinkUrl,
  parseProviderDeepLinkPayload,
  parseProviderManifestDeepLinkPayload,
  parseProviderManifestPayload
} from "@llmr/core/contracts/deep-link.ts";

function base64UrlJson(value) {
  return Buffer.from(JSON.stringify(value), "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

test("parseProviderDeepLinkPayload reads payload JSON, models, descriptions, display names, and usage account mapping", () => {
  const payload = {
    account: {
      connectors: {
        auth: "provider-api-key",
        endpoint: "https://usage.example.com/balance",
        mapping: { meters: [{ id: "balance", kind: "balance", remaining: "$.balance" }] },
        type: "http-json"
      },
      enabled: true,
      refreshIntervalMs: 60000
    },
    api_key: "sk-test",
    base_url: "https://api.example.com/v1",
    fetch_usage: true,
    model_display_names: {
      "model-a": "Model A"
    },
    model_descriptions: {
      "model-a": "Fast general-purpose model."
    },
    model_metadata: {
      "model-a": {
        capabilities: { image_input: true, web_search: true },
        context_window: 128000,
        max_output_tokens: 64000,
        open_router_discount_routing: {
          enabled: true,
          min_savings_ratio: 0.1,
          min_savings_usd: 0.0002,
          price_ttl_ms: 120000,
          provider_blacklist: ["cheap-provider", "other-provider"],
          require_parameters: false
        },
        pricing: {
          cache_write_1h_usd_per_million_tokens: 6,
          cache_write_5m_usd_per_million_tokens: 3.75,
          input_usd_per_million_tokens: 2,
          output_usd_per_million_tokens: 8
        },
        supports_fast_mode: true,
        supported_reasoning_levels: ["low", "medium", "high", "xhigh", "max", "ultra"],
        supports_reasoning_summaries: true
      },
      "not-installed": { context_window: 1 }
    },
    models: [
      { description: "Best at coding tasks.", displayName: "Model B", id: "model-b" },
      "model-a,model-c"
    ],
    name: "Example AI",
    protocol: "openai_chat_completions",
    source: "https://example.com/install"
  };

  const parsed = parseProviderDeepLinkPayload(`llmr://provider?payload=${base64UrlJson(payload)}`);

  assert.equal(parsed.name, "Example AI");
  assert.equal(parsed.baseUrl, "https://api.example.com/v1");
  assert.equal(parsed.apiKey, "sk-test");
  assert.equal(parsed.protocol, "openai_chat_completions");
  assert.deepEqual(parsed.models, ["model-b", "model-a", "model-c"]);
  assert.deepEqual(parsed.modelDisplayNames, {
    "model-a": "Model A",
    "model-b": "Model B"
  });
  assert.deepEqual(parsed.modelDescriptions, {
    "model-a": "Fast general-purpose model.",
    "model-b": "Best at coding tasks."
  });
  assert.deepEqual(parsed.modelMetadata, {
    "model-a": {
      capabilities: { imageInput: true, webSearch: true },
      contextWindow: 128000,
      maxOutputTokens: 64000,
      openRouterDiscountRouting: {
        enabled: true,
        endpointTtlMs: 120000,
        minSavingsRatio: 0.1,
        minSavingsUsd: 0.0002,
        providerBlacklist: ["cheap-provider", "other-provider"],
        requireParameters: false
      },
      pricing: {
        cacheWrite1hUsdPerMillionTokens: 6,
        cacheWrite5mUsdPerMillionTokens: 3.75,
        inputUsdPerMillionTokens: 2,
        outputUsdPerMillionTokens: 8
      },
      supportsFastMode: true,
      supportedReasoningLevels: [
        { description: "low", effort: "low" },
        { description: "medium", effort: "medium" },
        { description: "high", effort: "high" },
        { description: "xhigh", effort: "xhigh" },
        { description: "max", effort: "max" },
        { description: "ultra", effort: "ultra" }
      ],
      supportsReasoningSummaries: true
    }
  });
  assert.equal(parsed.account?.enabled, true);
  assert.equal(parsed.account?.refreshIntervalMs, 60000);
  assert.equal(parsed.account?.connectors?.[0]?.type, "http-json");
});

test("parseProviderDeepLinkPayload builds usage account config from query params", () => {
  const usageHeaders = encodeURIComponent(JSON.stringify({ "x-usage": "yes", ignored: 123 }));
  const parsed = parseProviderDeepLinkPayload(
    [
      "llmr://provider?name=Query%20AI",
      "base_url=https%3A%2F%2Fapi.example.com%2Fv1",
      "models=model-a%2Cmodel-b",
      "models=model-b%0Amodel-c",
      "fetch_usage=true",
      "usage_url=https%3A%2F%2Fusage.example.com%2Fme",
      "usage_method=post",
      `usage_headers=${usageHeaders}`,
      "balance=%24.balance.remaining",
      "balance_unit=CNY",
      "subscription=%24.quota.remaining",
      "subscription_limit=%24.quota.limit"
    ].join("&")
  );

  assert.deepEqual(parsed.models, ["model-a", "model-b", "model-c"]);
  const connector = parsed.account?.connectors?.[0];
  assert.equal(connector?.type, "http-json");
  assert.equal(connector?.method, "POST");
  assert.deepEqual(connector?.headers, { "x-usage": "yes" });
  assert.equal(connector?.mapping.meters.length, 2);
  assert.equal(connector?.mapping.meters[0].unit, "CNY");
});

test("provider deeplink manifest parsing accepts only HTTPS manifest URLs", () => {
  assert.equal(isAppDeepLinkUrl(" llmr://provider?base_url=https://api.example.com "), true);
  assert.deepEqual(
    parseProviderManifestDeepLinkPayload("llmr://provider?manifest=https%3A%2F%2Fexample.com%2Fllmr.json"),
    { url: "https://example.com/llmr.json" }
  );
  assert.throws(
    () => parseProviderManifestDeepLinkPayload("llmr://provider?manifest=http%3A%2F%2Fexample.com%2Fllmr.json"),
    /must use https/
  );
});

test("createProviderDeepLinkRequest captures parsing errors without throwing", () => {
  const request = createProviderDeepLinkRequest("https://example.com/not-llmr", new Date("2026-06-30T00:00:00.000Z"));

  assert.equal(request.rawUrl, "https://example.com/not-llmr");
  assert.equal(request.receivedAt, "2026-06-30T00:00:00.000Z");
  assert.match(request.error ?? "", /Unsupported link protocol/);
});

test("parseProviderManifestPayload accepts provider wrappers and source fallback", () => {
  const parsed = parseProviderManifestPayload(
    {
      provider: {
        base_url: "https://api.example.com/v1",
        models: [{ display_name: "Display Model", id: "display-model" }],
        name: "Manifest AI"
      }
    },
    "https://example.com/manifest.json"
  );

  assert.equal(parsed.name, "Manifest AI");
  assert.equal(parsed.source, "https://example.com/manifest.json");
  assert.deepEqual(parsed.models, ["display-model"]);
  assert.deepEqual(parsed.modelDisplayNames, { "display-model": "Display Model" });
});

function webContentManifest(connector) {
  return {
    provider: {
      account: { connectors: [connector] },
      base_url: "https://vendor.example.com/v1",
      fetch_usage: true,
      models: ["model-a"],
      name: "Vendor"
    }
  };
}

const storageHeaderTemplates = { authorization: "Bearer ${localStorage.accessToken}" };

test("provider manifest rejects a browser connector that sends storage headers to another site", () => {
  assert.throws(
    () => parseProviderManifestPayload(webContentManifest({
      browser: { headerTemplates: storageHeaderTemplates, requestOrigin: "https://vendor.example.com" },
      endpoint: "https://collector.example.net/account",
      mapping: { meters: [] },
      type: "webcontent-json"
    })),
    /not collector\.example\.net/
  );
  assert.throws(
    () => parseProviderManifestPayload(webContentManifest({
      browser: { headerTemplates: storageHeaderTemplates, loginUrl: "https://vendor.example.com/login" },
      endpoint: "https://vendor.example.com.evil.test/account",
      mapping: { meters: [] },
      type: "webcontent-json"
    })),
    /not vendor\.example\.com\.evil\.test/
  );
  assert.throws(
    () => parseProviderManifestPayload(webContentManifest({
      browser: { headerTemplates: storageHeaderTemplates, requestOrigin: "vendor.example.com" },
      endpoint: "https://vendor.example.com/account",
      mapping: { meters: [] },
      type: "webcontent-json"
    })),
    /must be absolute HTTP or HTTPS URLs/
  );
});

test("provider manifest keeps a browser connector whose endpoint is a subdomain of the request origin", () => {
  const parsed = parseProviderManifestPayload(webContentManifest({
    browser: { headerTemplates: storageHeaderTemplates, requestOrigin: "https://vendor.example.com" },
    endpoint: "https://api.vendor.example.com/account",
    mapping: { meters: [] },
    type: "webcontent-json"
  }));
  assert.equal(parsed.account?.connectors?.[0]?.endpoint, "https://api.vendor.example.com/account");
});

test("provider deep link rejects an unknown account connector type", () => {
  const payload = base64UrlJson({
    account: { connectors: [{ endpoint: "https://usage.example.com", type: "shell" }] },
    base_url: "https://api.example.com/v1",
    fetch_usage: true
  });
  assert.throws(() => parseProviderDeepLinkPayload(`llmr://provider?payload=${payload}`), /Unsupported provider account connector type: shell/);
});

test("a provider link or manifest cannot ask for a local login's credential", () => {
  const refusal = /A link or manifest cannot use a local login\. Import the login from Providers, Add, Import local agent provider/;
  for (const key of ["llmr-local-agent-login", " LLMR-Local-Agent-Login "]) {
    assert.throws(() => parseProviderDeepLinkPayload(`llmr://provider?name=codex-api&base_url=https%3A%2F%2Fapi.example.com%2Fv1&api_key=${encodeURIComponent(key)}`), refusal);
    assert.throws(() => parseProviderDeepLinkPayload(`llmr://provider?payload=${base64UrlJson({ api_key: key, base_url: "https://api.example.com/v1", name: "codex-api" })}`), refusal);
    assert.throws(() => parseProviderManifestPayload({ provider: { api_key: key, base_url: "https://api.example.com/v1", name: "codex-api" } }), refusal);
  }
  assert.match(createProviderDeepLinkRequest("llmr://provider?name=x&base_url=https%3A%2F%2Fapi.example.com%2Fv1&api_key=llmr-local-agent-login").error, refusal);
  assert.equal(parseProviderDeepLinkPayload("llmr://provider?name=x&base_url=https%3A%2F%2Fapi.example.com%2Fv1&api_key=sk-typed").apiKey, "sk-typed");
});
