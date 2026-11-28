import assert from "node:assert/strict";
import test from "node:test";
import "@llmr/core/gateway/application/gateway-service.ts";
import { usagePriceCatalogStatus } from "@llmr/core/models/pricing-service.ts";
import { usageStore } from "@llmr/core/usage/store.ts";

test("a process that serves no gateway loads the catalog on a stats read and prices no row", async () => {
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.includes("litellm")) return Response.json({ "known-model": { input_cost_per_token: 0.000001, output_cost_per_token: 0.000001 } });
    if (url.includes("models.dev")) return Response.json({ lab: { models: { "known-model": { cost: { input: 1, output: 1 } } } } });
    return Response.json({ data: [{ id: "lab/known-model", pricing: { completion: "0.000001", prompt: "0.000001" } }] });
  };
  await usageStore.record({ durationMs: 1, method: "POST", model: "known-model", path: "/v1/messages", price: { state: "no-catalog" }, provider: "lab", requestId: "waiting", statusCode: 200, usage: { inputTokens: 10, outputTokens: 1 } });
  const deadline = performance.now() + 2_000;
  while (usagePriceCatalogStatus().length === 0 && performance.now() < deadline) {
    await usageStore.getStats("24h");
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.deepEqual(usagePriceCatalogStatus().map((status) => [status.source, status.failing ?? false]), [["litellm", false], ["models.dev", false], ["openrouter", false]]);
  await new Promise((resolve) => setTimeout(resolve, 100));
  const row = (await usageStore.getDatabase()).prepare("SELECT cost_source, cost_usd FROM usage_events WHERE request_id = 'waiting'").get();
  assert.deepEqual({ ...row }, { cost_source: "", cost_usd: null });
});
