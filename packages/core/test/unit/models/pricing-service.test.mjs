import assert from "node:assert/strict";
import test, { mock } from "node:test";
import { costBasisFor, totalCostBasis } from "@llmr/core/contracts/app.ts";
import {
  estimateUsageCost,
  parseUsagePricingSource,
  preloadUsagePriceCatalog,
  pricingForPrompt,
  promptTokenCount,
  providerModelPricingForUsage,
  resolveRequestPrice,
  usagePriceCatalogStatus
} from "@llmr/core/models/pricing-service.ts";

const pricing = {
  cacheReadUsdPerMillionTokens: 0.5,
  cacheWriteUsdPerMillionTokens: 3,
  inputUsdPerMillionTokens: 2,
  outputUsdPerMillionTokens: 8
};

test("custom model pricing is used without loading the remote catalog", async () => {
  const input = {
    cacheReadTokens: 250000,
    cacheWriteTokens: 100000,
    inputTokens: 1000000,
    model: "custom-model",
    outputTokens: 500000,
    pricing,
    provider: "Custom"
  };

  assert.deepEqual(estimateUsageCost(input), {
    amountUsd: 6.425,
    model: "custom-model",
    source: "custom"
  });
});

test("custom pricing requires both input and output prices", async () => {
  const result = estimateUsageCost({
    inputTokens: 1000,
    model: "custom-model",
    pricing: { inputUsdPerMillionTokens: 2 },
    provider: "Custom"
  });

  assert.equal(result, undefined);
});

test("custom pricing applies separate 5m and 1h cache-write rates", () => {
  const result = estimateUsageCost({
    cacheWrite1hTokens: 40000,
    cacheWrite5mTokens: 60000,
    cacheWriteTokens: 120000,
    model: "custom-model",
    pricing: {
      cacheWrite1hUsdPerMillionTokens: 6,
      cacheWrite5mUsdPerMillionTokens: 3,
      inputUsdPerMillionTokens: 2,
      outputUsdPerMillionTokens: 8
    },
    provider: "Custom"
  });

  assert.ok(Math.abs((result?.amountUsd ?? 0) - 0.48) < 1e-12);
  assert.equal(result?.model, "custom-model");
  assert.equal(result?.source, "custom");
});

test("provider model pricing lookup is case-insensitive and accepts a full selector", () => {
  const config = {
    Providers: [{
      modelMetadata: {
        "Custom-Model": { pricing },
        "Vendor/some-model": { pricing }
      },
      models: ["Custom-Model", "Vendor/some-model"],
      name: "Custom"
    }]
  };

  assert.deepEqual(providerModelPricingForUsage(config, "custom", "CUSTOM/Custom-Model"), pricing);
  assert.deepEqual(
    providerModelPricingForUsage(config, "custom", "custom::openai_chat_completions/Custom-Model"),
    pricing
  );
  assert.deepEqual(
    providerModelPricingForUsage(
      config,
      "custom",
      "custom::openai_chat_completions::cred:main/Custom-Model"
    ),
    pricing
  );
  assert.deepEqual(
    providerModelPricingForUsage(config, "custom", "custom::anthropic_messages/Vendor/some-model"),
    pricing
  );
  assert.equal(providerModelPricingForUsage(config, "custom", "my-alias"), undefined);
  assert.equal(providerModelPricingForUsage(config, "other", "custom-model"), undefined);
});

test("a price source that failed is fetched again well before the 24h catalog TTL", async () => {
  const originalFetch = globalThis.fetch;
  let modelsDevUp = false;
  const fetched = [];
  globalThis.fetch = async (url) => {
    fetched.push(String(url));
    if (String(url).includes("litellm")) {
      return Response.json({ "litellm-model": { input_cost_per_token: 0.000001, output_cost_per_token: 0.000002 } });
    }
    if (String(url).includes("models.dev")) {
      if (!modelsDevUp) throw new Error("models.dev unreachable");
      return Response.json({
        anthropic: { models: { "retry-model": { cost: { input: 2, output: 8 }, id: "retry-model" } } }
      });
    }
    return Response.json({ data: [] });
  };
  mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const resolve = () => resolveRequestPrice(undefined, "anthropic", "retry-model");
  try {
    await preloadUsagePriceCatalog({ forceRefresh: true });
    assert.deepEqual(resolve(), { state: "no-catalog" });

    modelsDevUp = true;
    mock.timers.tick(5 * 60 * 1000);
    await preloadUsagePriceCatalog();
    assert.deepEqual(resolve(), {
      price: { pricing: { inputUsdPerMillionTokens: 2, outputUsdPerMillionTokens: 8 }, source: "models.dev" },
      state: "priced"
    });
    assert.equal(fetched.filter((url) => url.includes("litellm")).length, 1, "a healthy source is not refetched");

    mock.timers.tick(60 * 60 * 1000);
    assert.equal(resolve().state, "priced", "a complete catalog keeps the full TTL");
  } finally {
    mock.timers.reset();
    globalThis.fetch = originalFetch;
  }
});

const makerHaiku = { cacheReadUsdPerMillionTokens: 0.01, cacheWriteUsdPerMillionTokens: 0.125, inputUsdPerMillionTokens: 0.1, outputUsdPerMillionTokens: 0.5 };
const makerHaikuOffer = { cost: { cache_read: 0.01, cache_write: 0.125, input: 0.1, output: 0.5 }, id: "claude-haiku-5-5" };
const resellerHaikuOffer = (input, output) => ({
  canonical_model_id: "anthropic/claude-haiku-5-5",
  cost: { input, output },
  id: "claude-haiku-5-5"
});
const haikuModelsDev = {
  "reseller-a": { models: { "claude-haiku-5-5": resellerHaikuOffer(0.06, 0.3) } },
  anthropic: { models: { "claude-haiku-5-5": makerHaikuOffer } },
  "reseller-b": { models: { "claude-haiku-5-5": resellerHaikuOffer(0.1714, 0.8571) } }
};
const customProvider = { baseUrl: "https://api.example.com", models: ["claude-haiku-5-5"], name: "VM Custom" };
const customConfig = { Providers: [customProvider] };
const million = { inputTokens: 1_000_000, outputTokens: 1_000_000 };
const priced = (price) => ({ price, state: "priced" });

// Every source holds a price unless a test empties it: a source with none is in its retry state.
const otherCatalogs = {
  liteLlm: { "unrelated-model": { input_cost_per_token: 0.000001, output_cost_per_token: 0.000001 } },
  modelsDev: { "unrelated-host": { models: { "unrelated-model": { cost: { input: 1, output: 1 } } } } },
  openRouter: [{ id: "unrelated/unrelated-model", pricing: { completion: "0.000001", prompt: "0.000001" } }]
};

async function withPriceCatalogs({
  liteLlm = otherCatalogs.liteLlm,
  modelsDev = otherCatalogs.modelsDev,
  openRouter = otherCatalogs.openRouter
}, run) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const target = String(url);
    if (target.includes("litellm")) return Response.json(liteLlm);
    if (target.includes("models.dev")) return Response.json(modelsDev);
    if (target.includes("openrouter.ai")) return Response.json({ data: openRouter });
    throw new Error(`a test must not reach ${target}`);
  };
  try {
    await preloadUsagePriceCatalog({ forceRefresh: true });
    return await run();
  } finally {
    globalThis.fetch = originalFetch;
  }
}

test("two catalogs that list the same offers in a different provider order give the same price", async () => {
  const reversed = Object.fromEntries(Object.entries(haikuModelsDev).reverse());
  for (const modelsDev of [haikuModelsDev, reversed]) {
    await withPriceCatalogs({ modelsDev }, () => {
      assert.deepEqual(resolveRequestPrice(customConfig, "VM Custom", "claude-haiku-5-5"), priced({
        pricing: makerHaiku,
        source: "models.dev"
      }));
    });
  }
});

test("a price the user set for the provider's model wins over every catalog", async () => {
  const pricing = { inputUsdPerMillionTokens: 9, outputUsdPerMillionTokens: 9 };
  const config = { Providers: [{ ...customProvider, modelMetadata: { "claude-haiku-5-5": { pricing } } }] };
  await withPriceCatalogs({ modelsDev: haikuModelsDev }, () => {
    assert.deepEqual(resolveRequestPrice(config, "VM Custom", "claude-haiku-5-5"), priced({ pricing, source: "custom" }));
  });
});

test("a user price of zero is a real price of zero", async () => {
  const pricing = { inputUsdPerMillionTokens: 0, outputUsdPerMillionTokens: 0 };
  const config = { Providers: [{ ...customProvider, modelMetadata: { "claude-haiku-5-5": { pricing } } }] };
  await withPriceCatalogs({ modelsDev: haikuModelsDev }, () => {
    const outcome = resolveRequestPrice(config, "VM Custom", "claude-haiku-5-5");
    assert.deepEqual(outcome, priced({ pricing, source: "custom" }));
    const usage = { model: "claude-haiku-5-5", pricing: outcome.price.pricing, pricingSource: outcome.price.source, provider: "VM Custom" };
    assert.deepEqual(estimateUsageCost({ ...usage, inputTokens: 143, outputTokens: 4 }), {
      amountUsd: 0,
      model: "claude-haiku-5-5",
      source: "custom"
    });
    assert.equal(estimateUsageCost(usage), undefined, "no tokens, no cost");
  });
});

test("a catalog entry the request's own provider prices 0 for input and output stops the rule at zero", async () => {
  const modelsDev = {
    ...otherCatalogs.modelsDev,
    deepseek: { models: { "deepseek-chat": { cost: { input: 0, output: 0 } } } }
  };
  const liteLlm = { "deepseek-chat": { input_cost_per_token: 0.0000008, output_cost_per_token: 0.000002 } };
  const config = { Providers: [{ baseUrl: "https://api.deepseek.com", models: ["deepseek-chat"], name: "DeepSeek" }] };
  await withPriceCatalogs({ liteLlm, modelsDev }, () => {
    assert.deepEqual(resolveRequestPrice(config, "DeepSeek", "deepseek-chat"), priced({
      pricing: { inputUsdPerMillionTokens: 0, outputUsdPerMillionTokens: 0 },
      source: "listed-free"
    }));
    const resolved = { inputUsdPerMillionTokens: 0, outputUsdPerMillionTokens: 5 };
    assert.equal(
      estimateUsageCost({ inputTokens: 10, model: "m", pricing: resolved, pricingSource: "models.dev" }),
      undefined,
      "a list price that comes to zero is no cost"
    );
  });
});

test("an OpenRouter provider is priced by OpenRouter's own entry, and no other provider is", async () => {
  const openRouter = [{ id: "anthropic/claude-haiku-5-5", pricing: { completion: "0.0000007", prompt: "0.0000002" } }];
  const openRouterOnly = [{ id: "lab/only-on-openrouter", pricing: { completion: "0.000002", prompt: "0.000001" } }];
  const config = {
    Providers: [
      { baseUrl: "https://openrouter.ai/api/v1", models: ["anthropic/claude-haiku-5-5"], name: "Router" },
      { ...customProvider, models: ["lab/only-on-openrouter"] }
    ]
  };
  const modelsDev = {
    ...haikuModelsDev,
    openrouter: { models: { "anthropic/claude-haiku-5-5": { cost: { input: 9, output: 9 } } } }
  };
  await withPriceCatalogs({ modelsDev, openRouter: [...openRouter, ...openRouterOnly] }, () => {
    assert.deepEqual(resolveRequestPrice(config, "Router", "anthropic/claude-haiku-5-5"), priced({
      pricing: { inputUsdPerMillionTokens: 0.2, outputUsdPerMillionTokens: 0.7 },
      source: "openrouter"
    }));
    assert.deepEqual(resolveRequestPrice(config, "VM Custom", "lab/only-on-openrouter"), { state: "unpriced" });
  });
});

test("the catalog provider a base URL maps to prices its own model before the maker does", async () => {
  const modelsDev = {
    deepseek: { models: { "shared-model": { canonical_model_id: "lab/shared-model", cost: { input: 0.3, output: 0.9 } } } },
    lab: { models: { "shared-model": { cost: { input: 1, output: 3 } } } }
  };
  const config = { Providers: [{ baseUrl: "https://api.deepseek.com", models: ["shared-model"], name: "My DS" }] };
  await withPriceCatalogs({ modelsDev }, () => {
    assert.deepEqual(resolveRequestPrice(config, "My DS", "shared-model"), priced({
      pricing: { inputUsdPerMillionTokens: 0.3, outputUsdPerMillionTokens: 0.9 },
      source: "models.dev"
    }));
  });
});

test("the maker's entry is found by a provider/model name, by the one canonical id, and by the provider's name", async () => {
  const modelsDev = {
    anthropic: { models: { "claude-haiku-5-5": makerHaikuOffer, "claude-hinted": { cost: { input: 4, output: 5 } } } },
    "reseller-a": {
      models: {
        "claude-haiku-5-5": resellerHaikuOffer(0.06, 0.3),
        "claude-hinted": { cost: { input: 1, output: 1 } }
      }
    },
    "reseller-b": { models: { "claude-hinted": { cost: { input: 2, output: 2 } } } }
  };
  const proxy = { baseUrl: "https://proxy.example.com", models: ["claude-hinted"], name: "Anthropic Proxy" };
  const config = { Providers: [customProvider, proxy] };
  const maker = { pricing: makerHaiku, source: "models.dev" };
  await withPriceCatalogs({ modelsDev }, () => {
    assert.deepEqual(resolveRequestPrice(config, "VM Custom", "reseller-a/claude-haiku-5-5"), priced(maker));
    assert.deepEqual(resolveRequestPrice(config, "VM Custom", "claude-haiku-5-5"), priced(maker));
    assert.deepEqual(resolveRequestPrice(config, "Anthropic Proxy", "claude-hinted"), priced({
      pricing: { inputUsdPerMillionTokens: 4, outputUsdPerMillionTokens: 5 },
      source: "models.dev"
    }));
  });
});

const labOffer = (input, output, extra = {}) => ({
  canonical_model_id: "lab/lab-model",
  cost: { input, output, ...extra }
});
const labModelsDev = {
  "reseller-a": { models: { "lab-model": labOffer(50, 60) } },
  "reseller-b": { models: { "lab-model": labOffer(5, 6, { cache_read: 0.5 }) } },
  "reseller-c": { models: { "lab-model": labOffer(1, 100) } }
};
const labMedian = {
  pricing: { cacheReadUsdPerMillionTokens: 0.5, inputUsdPerMillionTokens: 5, outputUsdPerMillionTokens: 6 },
  source: "models.dev-median"
};

test("a canonical id that names no priced entry is priced by the median reseller offer, labelled as such", async () => {
  await withPriceCatalogs({ modelsDev: labModelsDev }, () => {
    assert.deepEqual(resolveRequestPrice(customConfig, "VM Custom", "lab-model"), priced(labMedian));
    assert.deepEqual(resolveRequestPrice(customConfig, "VM Custom", "reseller-a/lab-model"), priced(labMedian));
  });
});

test("the median offer does not depend on the order the catalog lists its providers", async () => {
  const reversed = Object.fromEntries(Object.entries(labModelsDev).reverse());
  await withPriceCatalogs({ modelsDev: reversed }, () => {
    assert.deepEqual(resolveRequestPrice(customConfig, "VM Custom", "lab-model"), priced(labMedian));
  });
});

test("an even number of offers takes the lower middle offer, ordered by input then output price", async () => {
  const modelsDev = {
    "reseller-a": { models: { "lab-model": labOffer(2, 9) } },
    "reseller-b": { models: { "lab-model": labOffer(8, 8) } },
    "reseller-c": { models: { "lab-model": labOffer(1, 1) } },
    "reseller-d": { models: { "lab-model": labOffer(2, 3) } }
  };
  await withPriceCatalogs({ modelsDev }, () => {
    assert.deepEqual(resolveRequestPrice(customConfig, "VM Custom", "lab-model"), priced({
      pricing: { inputUsdPerMillionTokens: 2, outputUsdPerMillionTokens: 3 },
      source: "models.dev-median"
    }));
  });
});

test("an offer priced 0 for input and output is not counted toward the median", async () => {
  const modelsDev = {
    "free-tier": { models: { "lab-model": labOffer(0, 0) } },
    "reseller-a": { models: { "lab-model": labOffer(3, 3) } },
    "reseller-b": { models: { "lab-model": labOffer(6, 6) } },
    "reseller-c": { models: { "lab-model": labOffer(9, 9) } }
  };
  await withPriceCatalogs({ modelsDev }, () => {
    assert.deepEqual(resolveRequestPrice(customConfig, "VM Custom", "lab-model"), priced({
      pricing: { inputUsdPerMillionTokens: 6, outputUsdPerMillionTokens: 6 },
      source: "models.dev-median"
    }));
  });
});

test("a LiteLLM entry wins over the median reseller offer", async () => {
  const liteLlm = { "lab-model": { input_cost_per_token: 0.000007, output_cost_per_token: 0.000008 } };
  await withPriceCatalogs({ liteLlm, modelsDev: labModelsDev }, () => {
    assert.deepEqual(resolveRequestPrice(customConfig, "VM Custom", "lab-model"), priced({
      pricing: { inputUsdPerMillionTokens: 7, outputUsdPerMillionTokens: 8 },
      source: "litellm"
    }));
  });
});

test("a stored models.dev-median source reads back as a pricing source", () => {
  assert.equal(parseUsagePricingSource("models.dev-median"), "models.dev-median");
  assert.equal(parseUsagePricingSource("models.dev-mean"), undefined);
});

test("a bare name with more than one canonical id skips the maker and is priced by LiteLLM", async () => {
  const modelsDev = {
    "lab-one": { models: { "twin": { cost: { input: 1, output: 1 } } } },
    "lab-two": { models: { "twin": { cost: { input: 2, output: 2 } } } },
    "reseller-a": { models: { "twin": { canonical_model_id: "lab-one/twin", cost: { input: 3, output: 3 } } } },
    "reseller-b": { models: { "twin": { canonical_model_id: "lab-two/twin", cost: { input: 4, output: 4 } } } }
  };
  const liteLlm = { twin: { input_cost_per_token: 0.000007, output_cost_per_token: 0.000008 } };
  await withPriceCatalogs({ liteLlm, modelsDev }, () => {
    assert.deepEqual(resolveRequestPrice(customConfig, "VM Custom", "twin"), priced({
      pricing: { inputUsdPerMillionTokens: 7, outputUsdPerMillionTokens: 8 },
      source: "litellm"
    }));
  });
});

test("the only offer of a bare name, requested through a provider no catalog maps, prices it as an estimate", async () => {
  const modelsDev = { "small-host": { models: { "org/rare-model": { cost: { input: 0.4, output: 0.6 } } } } };
  const liteLlm = { "rare-model": { input_cost_per_token: 0.000009, output_cost_per_token: 0.000009 } };
  await withPriceCatalogs({ liteLlm, modelsDev }, () => {
    assert.deepEqual(resolveRequestPrice(customConfig, "VM Custom", "rare-model"), priced({
      pricing: { inputUsdPerMillionTokens: 0.4, outputUsdPerMillionTokens: 0.6 },
      source: "models.dev-sole-offer"
    }));
  });
  assert.equal(costBasisFor({ billableTokens: 10, costSource: "models.dev-sole-offer", costUsd: 0.1 }), "estimate");
  assert.equal(parseUsagePricingSource("models.dev-sole-offer"), "models.dev-sole-offer");
});

test("the only offer of a bare name is a list price when the request's own provider lists it", async () => {
  const modelsDev = { deepseek: { models: { "org/rare-model": { cost: { input: 0.4, output: 0.6 } } } } };
  const config = { Providers: [{ baseUrl: "https://api.deepseek.com", models: ["rare-model"], name: "My DS" }] };
  await withPriceCatalogs({ modelsDev }, () => {
    assert.deepEqual(resolveRequestPrice(config, "My DS", "rare-model"), priced({
      pricing: { inputUsdPerMillionTokens: 0.4, outputUsdPerMillionTokens: 0.6 },
      source: "models.dev"
    }));
  });
});

test("LiteLLM prices a model by its exact key, then by its bare name", async () => {
  const liteLlm = {
    "host/lite-model": { input_cost_per_token: 0.000001, output_cost_per_token: 0.000002 },
    "lite-model": { input_cost_per_token: 0.000003, output_cost_per_token: 0.000004 }
  };
  await withPriceCatalogs({ liteLlm }, () => {
    assert.deepEqual(resolveRequestPrice(customConfig, "VM Custom", "host/lite-model").price?.pricing, {
      inputUsdPerMillionTokens: 1,
      outputUsdPerMillionTokens: 2
    });
    assert.deepEqual(resolveRequestPrice(customConfig, "VM Custom", "other/lite-model"), priced({
      pricing: { inputUsdPerMillionTokens: 3, outputUsdPerMillionTokens: 4 },
      source: "litellm"
    }));
  });
});

test("a model only resellers offer, with no canonical id and no LiteLLM entry, gets the median offer", async () => {
  const modelsDev = {
    "reseller-a": { models: { "orphan": { cost: { input: 1, output: 1 } } } },
    "reseller-b": { models: { "orphan": { cost: { input: 2, output: 2 } } } }
  };
  await withPriceCatalogs({ liteLlm: { other: { input_cost_per_token: 1, output_cost_per_token: 1 } }, modelsDev }, () => {
    assert.deepEqual(resolveRequestPrice(customConfig, "VM Custom", "orphan"), priced({
      pricing: { inputUsdPerMillionTokens: 1, outputUsdPerMillionTokens: 1 },
      source: "models.dev-median"
    }));
  });
});

test("a model with no offer that has both an input and an output price above zero stays unpriced", async () => {
  const modelsDev = {
    ...otherCatalogs.modelsDev,
    "free-tier": { models: { "orphan": { cost: { input: 0, output: 0 } } } },
    "half-listed": { models: { "orphan": { cost: { input: 2 } } } }
  };
  await withPriceCatalogs({ liteLlm: { other: { input_cost_per_token: 1, output_cost_per_token: 1 } }, modelsDev }, () => {
    assert.deepEqual(resolveRequestPrice(customConfig, "VM Custom", "orphan"), { state: "unpriced" });
  });
});

test("the rule unwraps a route selector and strips the provider prefix", async () => {
  await withPriceCatalogs({ modelsDev: haikuModelsDev }, () => {
    for (const model of ["VM Custom/claude-haiku-5-5", "vm-custom::anthropic_messages/claude-haiku-5-5"]) {
      assert.deepEqual(resolveRequestPrice(customConfig, "VM Custom", model), priced({ pricing: makerHaiku, source: "models.dev" }), model);
    }
  });
});

test("an estimate with no complete price is no cost, whatever catalog is loaded", async () => {
  await withPriceCatalogs({ modelsDev: haikuModelsDev }, () => {
    assert.equal(resolveRequestPrice(customConfig, "VM Custom", "claude-haiku-5-5").state, "priced");
    assert.equal(estimateUsageCost({ ...million, model: "claude-haiku-5-5", provider: "VM Custom" }), undefined);
    assert.equal(estimateUsageCost({ ...million, model: "claude-haiku-5-5", pricing: { inputUsdPerMillionTokens: 1 }, provider: "VM Custom" }), undefined);
  });
});

test("with no catalog loaded only a user price resolves, and the outcome says so", async () => {
  const pricing = { inputUsdPerMillionTokens: 1, outputUsdPerMillionTokens: 2 };
  const config = { Providers: [{ ...customProvider, modelMetadata: { priced: { pricing } }, models: ["priced", "other"] }] };
  await withPriceCatalogs({ liteLlm: {}, modelsDev: {}, openRouter: [] }, () => {
    assert.deepEqual(resolveRequestPrice(config, "VM Custom", "other"), { state: "no-catalog" });
    assert.deepEqual(resolveRequestPrice(config, "VM Custom", "priced"), {
      price: { pricing, source: "custom" },
      state: "priced"
    });
  });
});

test("a lone reseller offer whose canonical id names no maker entry is priced by LiteLLM", async () => {
  const modelsDev = { "reseller-a": { models: { "solo-model": { canonical_model_id: "lab/solo-model", cost: { input: 5, output: 6 } } } } };
  const liteLlm = { "solo-model": { input_cost_per_token: 0.000007, output_cost_per_token: 0.000008 } };
  await withPriceCatalogs({ liteLlm, modelsDev }, () => {
    assert.deepEqual(resolveRequestPrice(customConfig, "VM Custom", "solo-model"), priced({
      pricing: { inputUsdPerMillionTokens: 7, outputUsdPerMillionTokens: 8 },
      source: "litellm"
    }));
  });
});

async function withFlakyModelsDev(run) {
  const originalFetch = globalThis.fetch;
  const state = { modelsDev: new Error("models.dev unreachable") };
  globalThis.fetch = async (url) => {
    const target = String(url);
    if (target.includes("litellm")) return Response.json(otherCatalogs.liteLlm);
    if (target.includes("openrouter.ai")) return Response.json({ data: otherCatalogs.openRouter });
    if (target.includes("models.dev")) {
      if (state.modelsDev instanceof Error) throw state.modelsDev;
      return Response.json(state.modelsDev);
    }
    throw new Error(`a test must not reach ${target}`);
  };
  mock.timers.enable({ apis: ["Date"], now: Date.now() });
  try {
    await run(state);
  } finally {
    mock.timers.reset();
    globalThis.fetch = originalFetch;
  }
}

test("while one price source is failing, a model the others cannot price resolves as no catalog rather than unpriced, and one they can is priced", async () => {
  const warn = mock.method(console, "warn", () => undefined);
  try {
    await withFlakyModelsDev(async (state) => {
      await preloadUsagePriceCatalog({ forceRefresh: true });
      assert.deepEqual(resolveRequestPrice(customConfig, "VM Custom", "claude-haiku-5-5"), { state: "no-catalog" });
      assert.equal(resolveRequestPrice(customConfig, "VM Custom", "unrelated-model").price?.source, "litellm");

      state.modelsDev = haikuModelsDev;
      mock.timers.tick(5 * 60 * 1000);
      await preloadUsagePriceCatalog();
      assert.deepEqual(resolveRequestPrice(customConfig, "VM Custom", "claude-haiku-5-5"), priced({
        pricing: makerHaiku,
        source: "models.dev"
      }));
    });
  } finally {
    warn.mock.restore();
  }
});

test("a failing price source is logged once per failure streak, and an empty payload counts as a failure", async () => {
  const warn = mock.method(console, "warn", () => undefined);
  const modelsDevWarnings = () => warn.mock.calls.map((call) => String(call.arguments[0])).filter((text) => text.includes("models.dev"));
  try {
    await withFlakyModelsDev(async (state) => {
      await preloadUsagePriceCatalog({ forceRefresh: true });
      assert.equal(modelsDevWarnings().length, 1);
      assert.match(modelsDevWarnings()[0], /models\.dev unreachable/);

      mock.timers.tick(5 * 60 * 1000);
      await preloadUsagePriceCatalog();
      state.modelsDev = {};
      mock.timers.tick(5 * 60 * 1000);
      await preloadUsagePriceCatalog();
      assert.equal(modelsDevWarnings().length, 1, "retries in the same streak are not logged again");

      state.modelsDev = haikuModelsDev;
      mock.timers.tick(5 * 60 * 1000);
      await preloadUsagePriceCatalog();
      state.modelsDev = {};
      mock.timers.tick(24 * 60 * 60 * 1000);
      await preloadUsagePriceCatalog();
      assert.equal(modelsDevWarnings().length, 2, "a new streak is logged");
      assert.match(modelsDevWarnings()[1], /no prices/);
    });
  } finally {
    warn.mock.restore();
  }
});

test("each price source reports its last successful load and whether its latest load failed", async () => {
  const originalFetch = globalThis.fetch;
  let modelsDevUp = false;
  globalThis.fetch = async (url) => {
    const target = String(url);
    if (target.includes("litellm")) return Response.json({ "m": { input_cost_per_token: 0.000001, output_cost_per_token: 0.000002 } });
    if (target.includes("openrouter.ai")) return Response.json({ data: [{ id: "lab/m", pricing: { completion: "0.000001", prompt: "0.000001" } }] });
    if (!modelsDevUp) throw new Error("offline");
    return Response.json({ lab: { models: { m: { cost: { input: 1, output: 1 } } } } });
  };
  mock.timers.enable({ apis: ["Date"], now: Date.now() });
  try {
    await preloadUsagePriceCatalog({ forceRefresh: true });
    const failing = usagePriceCatalogStatus();
    assert.deepEqual(failing.map((status) => status.source), ["litellm", "models.dev", "openrouter"]);
    assert.deepEqual(failing[1], { failing: true, source: "models.dev" });
    assert.equal(typeof failing[0].loadedAt, "string");
    assert.equal(failing[0].failing, undefined);

    modelsDevUp = true;
    mock.timers.tick(5 * 60 * 1000);
    await preloadUsagePriceCatalog();
    const loaded = usagePriceCatalogStatus()[1];
    assert.equal(loaded.failing, undefined);
    assert.equal(typeof loaded.loadedAt, "string");

    modelsDevUp = false;
    mock.timers.tick(24 * 60 * 60 * 1000);
    await preloadUsagePriceCatalog();
    assert.deepEqual(usagePriceCatalogStatus()[1], { failing: true, loadedAt: loaded.loadedAt, source: "models.dev" });
  } finally {
    mock.timers.reset();
    globalThis.fetch = originalFetch;
  }
});

test("a cost's basis comes from its stored source, its amount and its tokens", () => {
  const basis = (costSource, costUsd, billableTokens = 10) => costBasisFor({ billableTokens, costSource, costUsd });
  assert.equal(basis("models.dev", 0.1), "listed");
  assert.equal(basis("litellm", 0.1), "listed");
  assert.equal(basis("openrouter", 0.1), "listed");
  assert.equal(basis("models.dev-median", 0.1), "estimate");
  assert.equal(basis("custom", 0), "user");
  assert.equal(basis("gateway_billing", 0.1), "estimate");
  assert.equal(basis("unpriced", undefined), "unknown");
  assert.equal(basis("", undefined), "unknown");
  assert.equal(basis("", 0.1), "estimate");
  assert.equal(basis("request_log", 0.1), "estimate");
  assert.equal(basis("models.dev", undefined, 0), undefined);
  assert.equal(basis("", undefined, 0), undefined);
});

test("a total's basis is unknown with nothing priced, an estimate with any approximate or missing part, and plain otherwise", () => {
  assert.equal(totalCostBasis({ estimatedCostUsd: 0, pricedRequestCount: 0, unpricedRequestCount: 2 }), "unknown");
  assert.equal(totalCostBasis({ estimatedCostUsd: 0, pricedRequestCount: 1, unpricedRequestCount: 2 }), "estimate");
  assert.equal(totalCostBasis({ estimatedCostUsd: 0.3, pricedRequestCount: 2, unpricedRequestCount: 0 }), "estimate");
  assert.equal(totalCostBasis({ estimatedCostUsd: 0, pricedRequestCount: 1, unpricedRequestCount: 0 }), undefined);
  assert.equal(totalCostBasis({ estimatedCostUsd: 0, pricedRequestCount: 0, unpricedRequestCount: 0 }), undefined);
});

test("a user price of 0 beside an unpriced request makes an estimate, not an unknown", () => {
  assert.equal(totalCostBasis({ estimatedCostUsd: 0, pricedRequestCount: 1, unpricedRequestCount: 1 }), "estimate");
});

const tieredHaiku = {
  anthropic: { models: { "claude-haiku-5-5": {
    cost: {
      cache_read: 0.01, input: 0.1, output: 0.5,
      tiers: [{ cache_read: 0.05, input: 0.5, output: 2.5, tier: { size: 100000, type: "context" } }]
    },
    id: "claude-haiku-5-5"
  } } }
};

test("a prompt over a tier's size is priced at the tier, and one at or under it at the base price", async () => {
  await withPriceCatalogs({ modelsDev: tieredHaiku }, () => {
    const outcome = resolveRequestPrice(customConfig, "VM Custom", "claude-haiku-5-5");
    assert.deepEqual(outcome.price.tiers, [{
      abovePromptTokens: 100000,
      pricing: { cacheReadUsdPerMillionTokens: 0.05, inputUsdPerMillionTokens: 0.5, outputUsdPerMillionTokens: 2.5 }
    }]);
    const cost = (usage) => estimateUsageCost({
      ...usage, model: "claude-haiku-5-5", outputTokens: 1000,
      pricing: pricingForPrompt(outcome.price, promptTokenCount(usage)), pricingSource: outcome.price.source
    }).amountUsd;
    assert.ok(Math.abs(cost({ cacheReadTokens: 130_000, inputTokens: 20_000 }) - 0.019) < 1e-12);
    assert.ok(Math.abs(cost({ cacheReadTokens: 30_000, inputTokens: 20_000 }) - 0.0028) < 1e-12);
    assert.ok(Math.abs(cost({ cacheReadTokens: 80_000, inputTokens: 20_000 }) - 0.0033) < 1e-12, "exactly 100,000 is the base price");
  });
});

test("a tier with no cache price keeps the base entry's cache price", async () => {
  const modelsDev = { lab: { models: { m: { cost: { cache_read: 0.2, input: 1, output: 2, tiers: [{ input: 2, output: 4, tier: { size: 200000 } }] } } } } };
  await withPriceCatalogs({ modelsDev }, () => {
    const price = resolveRequestPrice({ Providers: [{ baseUrl: "https://api.example.com", models: ["m"], name: "Lab" }] }, "Lab", "lab/m").price;
    assert.deepEqual(pricingForPrompt(price, 200_001), { cacheReadUsdPerMillionTokens: 0.2, inputUsdPerMillionTokens: 2, outputUsdPerMillionTokens: 4 });
  });
});

test("LiteLLM's above-N fields become tiers, ascending", async () => {
  const liteLlm = { "tiered-model": {
    input_cost_per_token: 0.000001, input_cost_per_token_above_200k_tokens: 0.000002, input_cost_per_token_above_272k_tokens: 0.000003,
    input_cost_per_token_above_200k_tokens_priority: 0.000009,
    cache_read_input_token_cost: 0.0000001, cache_read_input_token_cost_above_200k_tokens: 0.0000002,
    output_cost_per_token: 0.000004, output_cost_per_token_above_200k_tokens: 0.000006
  } };
  await withPriceCatalogs({ liteLlm }, () => {
    const price = resolveRequestPrice(customConfig, "VM Custom", "tiered-model").price;
    assert.deepEqual(price.tiers.map((tier) => [tier.abovePromptTokens, tier.pricing.inputUsdPerMillionTokens, tier.pricing.outputUsdPerMillionTokens]), [[200000, 2, 6], [272000, 3, 4]]);
    assert.ok(Math.abs(price.tiers[0].pricing.cacheReadUsdPerMillionTokens - 0.2) < 1e-12, "a tier reads its own cache price");
    assert.equal(pricingForPrompt(price, 300_000).inputUsdPerMillionTokens, 3, "a prompt over two tiers takes the higher one");
  });
});

test("a prompt's size counts its cache writes", () => {
  assert.equal(promptTokenCount({ cacheWriteTokens: 90_000, inputTokens: 20_000 }), 110_000);
});

test("tiers listed out of order are stored ascending, and a tier with a size of 0 is left out", async () => {
  const tier = (size, input) => ({ input, output: 4, tier: { size } });
  const modelsDev = { lab: { models: { m: { cost: { input: 1, output: 2, tiers: [tier(200000, 3), tier(0, 9), tier(100000, 2)] } } } } };
  await withPriceCatalogs({ modelsDev }, () => {
    const price = resolveRequestPrice({ Providers: [{ baseUrl: "https://api.example.com", models: ["m"], name: "Lab" }] }, "Lab", "lab/m").price;
    assert.deepEqual(price.tiers.map((entry) => [entry.abovePromptTokens, entry.pricing.inputUsdPerMillionTokens]), [[100000, 2], [200000, 3]]);
  });
});

test("a user price has no tiers", async () => {
  const pricing = { inputUsdPerMillionTokens: 9, outputUsdPerMillionTokens: 9 };
  const config = { Providers: [{ ...customProvider, modelMetadata: { "claude-haiku-5-5": { pricing } } }] };
  await withPriceCatalogs({ modelsDev: tieredHaiku }, () => {
    assert.equal(resolveRequestPrice(config, "VM Custom", "claude-haiku-5-5").price.tiers, undefined);
  });
});

test("a 0 in a tier's field reads as absent, so the tier keeps the base entry's price for that field", async () => {
  const lab = { Providers: [{ baseUrl: "https://api.example.com", models: ["m"], name: "Lab" }] };
  const modelsDev = { lab: { models: { m: { cost: { cache_read: 0.2, cache_write: 1.25, input: 1, output: 2, tiers: [
    { cache_read: 0, cache_write: 0, input: 2, output: 4, tier: { size: 200000 } },
    { input: 0, output: 0, tier: { size: 300000 } }
  ] } } } } };
  await withPriceCatalogs({ modelsDev }, () => {
    const price = resolveRequestPrice(lab, "Lab", "lab/m").price;
    assert.deepEqual(pricingForPrompt(price, 200_001), { cacheReadUsdPerMillionTokens: 0.2, cacheWriteUsdPerMillionTokens: 1.25, inputUsdPerMillionTokens: 2, outputUsdPerMillionTokens: 4 });
    assert.deepEqual(price.tiers.map((tier) => tier.abovePromptTokens), [200000], "a tier whose input and output are both 0 is left out");
  });
  const liteLlm = { "tiered-model": {
    cache_creation_input_token_cost: 0.00000125, cache_creation_input_token_cost_above_200k_tokens: 0,
    input_cost_per_token: 0.000001, input_cost_per_token_above_200k_tokens: 0.000002,
    output_cost_per_token: 0.000004, output_cost_per_token_above_200k_tokens: 0
  } };
  await withPriceCatalogs({ liteLlm }, () => {
    const tier = pricingForPrompt(resolveRequestPrice(customConfig, "VM Custom", "tiered-model").price, 200_001);
    assert.deepEqual([tier.inputUsdPerMillionTokens, tier.outputUsdPerMillionTokens, tier.cacheWriteUsdPerMillionTokens], [2, 4, 1.25]);
  });
});

test("a tier that states 0 on one side takes the base entry's price for that side", async () => {
  const lab = { Providers: [{ baseUrl: "https://api.example.com", models: ["m"], name: "Lab" }] };
  const modelsDev = { lab: { models: { m: { cost: { input: 1, output: 2, tiers: [
    { input: 0, output: 4, tier: { size: 200000 } },
    { input: 3, output: 0, tier: { size: 300000 } }
  ] } } } } };
  await withPriceCatalogs({ modelsDev }, () => {
    const price = resolveRequestPrice(lab, "Lab", "lab/m").price;
    assert.deepEqual(pricingForPrompt(price, 200_001), { inputUsdPerMillionTokens: 1, outputUsdPerMillionTokens: 4 });
    assert.deepEqual(pricingForPrompt(price, 300_001), { inputUsdPerMillionTokens: 3, outputUsdPerMillionTokens: 2 });
  });
});

test("a base entry that lists input at 0 beside a real output stays priced with its 0", async () => {
  const lab = { Providers: [{ baseUrl: "https://api.example.com", models: ["m"], name: "Lab" }] };
  const modelsDev = { lab: { models: { m: { cost: { input: 0, output: 5 } } } } };
  await withPriceCatalogs({ modelsDev }, () => {
    const outcome = resolveRequestPrice(lab, "Lab", "lab/m");
    assert.equal(outcome.state, "priced");
    assert.deepEqual(outcome.price.pricing, { inputUsdPerMillionTokens: 0, outputUsdPerMillionTokens: 5 });
  });
});

test("a zero the request's own provider lists is a price of zero, and a zero offer leads nowhere else", async () => {
  const openRouter = [...otherCatalogs.openRouter, { id: "lab/model:free", pricing: { completion: "0", prompt: "0" } }];
  const modelsDev = {
    ...haikuModelsDev,
    "zai-coding-plan": { models: { "glm-9": { canonical_model_id: "zai/glm-9", cost: { input: 0, output: 0 } } } },
    zai: { models: { "glm-9": { cost: { input: 1, output: 3 } } } },
    "free-host": { models: { "claude-haiku-5-5-free": { canonical_model_id: "anthropic/claude-haiku-5-5", cost: { input: 0, output: 0 } } } }
  };
  const config = {
    Providers: [
      { baseUrl: "https://openrouter.ai/api/v1", models: ["lab/model:free"], name: "Router" },
      { baseUrl: "https://api.z.ai/api/coding/paas/v4", models: ["glm-9"], name: "Plan" },
      { ...customProvider, models: ["claude-haiku-5-5-free"] }
    ]
  };
  const free = priced({ pricing: { inputUsdPerMillionTokens: 0, outputUsdPerMillionTokens: 0 }, source: "listed-free" });
  await withPriceCatalogs({ modelsDev, openRouter }, () => {
    assert.deepEqual(resolveRequestPrice(config, "Router", "lab/model:free"), free);
    assert.equal(resolveRequestPrice(config, "Plan", "glm-9").price?.source, "listed-free");
    assert.deepEqual(resolveRequestPrice(config, "VM Custom", "claude-haiku-5-5-free"), { state: "unpriced" });
    const usage = { inputTokens: 10, model: "m", outputTokens: 1, pricing: free.price.pricing, pricingSource: "listed-free" };
    assert.equal(estimateUsageCost(usage)?.amountUsd, 0);
    assert.equal(costBasisFor({ billableTokens: 11, costSource: "listed-free", costUsd: 0 }), "listed");
  });
});

const zeroConfig = { Providers: [{ ...customProvider, models: ["x", "free-model", "y"] }] };

test("the maker step does not read a zero: a maker listed at zero leaves the reseller median", async () => {
  const modelsDev = {
    ...otherCatalogs.modelsDev,
    host: { models: { x: { canonical_model_id: "lab/x", cost: { input: 1, output: 2 } } } },
    lab: { models: { x: { cost: { input: 0, output: 0 } } } }
  };
  await withPriceCatalogs({ modelsDev }, () => {
    assert.deepEqual(resolveRequestPrice(zeroConfig, "VM Custom", "x"), priced({
      pricing: { inputUsdPerMillionTokens: 1, outputUsdPerMillionTokens: 2 },
      source: "models.dev-median"
    }));
  });
});

test("the LiteLLM step does not read a zero", async () => {
  const liteLlm = { ...otherCatalogs.liteLlm, "free-model": { input_cost_per_token: 0, output_cost_per_token: 0 } };
  await withPriceCatalogs({ liteLlm }, () => {
    assert.deepEqual(resolveRequestPrice(zeroConfig, "VM Custom", "free-model"), { state: "unpriced" });
  });
});

test("an offer with input 0 and a real output price still names its maker", async () => {
  const modelsDev = {
    ...otherCatalogs.modelsDev,
    host: { models: { y: { canonical_model_id: "lab/y", cost: { input: 0, output: 5 } } } },
    lab: { models: { y: { cost: { input: 1, output: 3 } } } }
  };
  await withPriceCatalogs({ modelsDev }, () => {
    assert.deepEqual(resolveRequestPrice(zeroConfig, "VM Custom", "y"), priced({
      pricing: { inputUsdPerMillionTokens: 1, outputUsdPerMillionTokens: 3 },
      source: "models.dev"
    }));
  });
});
