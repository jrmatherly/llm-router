import assert from "node:assert/strict";
import test from "node:test";
import { extractUsageFromBody } from "@llmr/core/usage/response-usage.ts";

test("a JSON body gives its token counts, its model and its reasoning tokens", () => {
  const usage = extractUsageFromBody(JSON.stringify({
    model: "m",
    usage: { completion_tokens: 5, completion_tokens_details: { reasoning_tokens: 2 }, prompt_tokens: 10, prompt_tokens_details: { cached_tokens: 4 } }
  }));
  assert.equal(usage.inputTokens, 10);
  assert.equal(usage.outputTokens, 5);
  assert.equal(usage.cacheReadTokens, 4);
  assert.equal(usage.reasoningTokens, 2);
  assert.equal(usage.inputIncludesCacheTokens, true);
  assert.equal(usage.model, "m");
});

test("a stream takes each count from the last chunk that states it", () => {
  const stream = [
    `data: ${JSON.stringify({ message: { model: "m", usage: { cache_read_input_tokens: 3, input_tokens: 7 } }, type: "message_start" })}`,
    `data: ${JSON.stringify({ type: "message_delta", usage: { output_tokens: 9 } })}`,
    "data: [DONE]"
  ].join("\n");
  const usage = extractUsageFromBody(stream);
  assert.equal(usage.inputTokens, 7);
  assert.equal(usage.cacheReadTokens, 3);
  assert.equal(usage.outputTokens, 9);
  assert.equal(usage.inputIncludesCacheTokens, false);
});

test("a body with no usage gives nothing", () => {
  assert.equal(extractUsageFromBody("{}"), undefined);
  assert.equal(extractUsageFromBody(""), undefined);
});

test("a chunk that states only a reasoning count is read for Logs and skipped for the usage row", () => {
  const stream = [
    `data: ${JSON.stringify({ model: "a", usage: { completion_tokens: 5, prompt_tokens: 10 } })}`,
    `data: ${JSON.stringify({ model: "b", usage: { completion_tokens_details: { reasoning_tokens: 2 } } })}`
  ].join("\n");
  assert.equal(extractUsageFromBody(stream).model, "b");
  assert.equal(extractUsageFromBody(stream, false).model, "a");
  const reasoningOnly = JSON.stringify({ model: "b", usage: { reasoning_tokens: 2 } });
  assert.equal(extractUsageFromBody(reasoningOnly).reasoningTokens, 2);
  assert.equal(extractUsageFromBody(reasoningOnly, false), undefined);
});

const openAi = (tier) => JSON.stringify({ model: "m", ...(tier === undefined ? {} : { service_tier: tier }), usage: { completion_tokens: 5, prompt_tokens: 10 } });

test("an OpenAI response names the tier that served it when that tier has its own price", () => {
  for (const tier of ["priority", "fast", "flex", "ultrafast"]) assert.equal(extractUsageFromBody(openAi(tier)).serviceTier, tier);
  for (const tier of ["default", "auto", "scale", "on_demand", undefined]) assert.equal(extractUsageFromBody(openAi(tier)).serviceTier, undefined);
  const responses = JSON.stringify({ response: { model: "m", service_tier: "priority", usage: { input_tokens: 10, output_tokens: 5 } }, type: "response.completed" });
  assert.equal(extractUsageFromBody(`data: ${responses}\n\ndata: [DONE]`).serviceTier, "priority");
});

test("an Anthropic response is marked by usage.speed and never by usage.service_tier", () => {
  const message = (usage) => JSON.stringify({ model: "m", type: "message", usage: { input_tokens: 10, output_tokens: 5, ...usage } });
  assert.equal(extractUsageFromBody(message({ service_tier: "priority", speed: "fast" })).serviceTier, "fast");
  assert.equal(extractUsageFromBody(message({ service_tier: "priority", speed: "standard" })).serviceTier, undefined);
  assert.equal(extractUsageFromBody(message({ service_tier: "standard" })).serviceTier, undefined);
  const stream = [
    `data: ${JSON.stringify({ message: { model: "m", usage: { input_tokens: 7, service_tier: "standard", speed: "fast" } }, type: "message_start" })}`,
    `data: ${JSON.stringify({ type: "message_delta", usage: { output_tokens: 9 } })}`
  ].join("\n");
  assert.equal(extractUsageFromBody(stream).serviceTier, "fast");
  assert.equal(extractUsageFromBody(stream, false).serviceTier, "fast");
});
