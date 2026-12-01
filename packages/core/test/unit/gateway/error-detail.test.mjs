import assert from "node:assert/strict";
import test from "node:test";
import {
  appendAggregateErrorAttemptSummary,
  maxAggregateErrorDetailBodyBytes,
  shouldBufferAggregateErrorBody
} from "@llmr/core/gateway/http/error-detail.ts";

function aggregateErrorPayload() {
  return {
    error: {
      attempts: [
        {
          message: "upstream status 429: Throttling: Request rate increased too quickly.",
          provider: "anthropic",
          stage: "upstream",
          status: 429
        },
        {
          message: "upstream status 403: Model access denied.",
          provider: "anthropic",
          stage: "upstream",
          status: 403
        }
      ],
      message: "All target providers failed.",
      target_providers: ["anthropic"]
    }
  };
}

test("#1819 final model-resolution errors retain earlier LLMR fallback failures", () => {
  const payload = { error: { message: "All target providers failed.", attempts: [{ stage: "model_resolution", status: 400, message: "Unknown final model" }] } };
  const previous = [{ model: "Primary/model", statusCode: 429 }, { model: "Wrong endpoint/model", statusCode: 404 }];
  const enriched = appendAggregateErrorAttemptSummary(JSON.stringify(payload), previous);
  const parsed = JSON.parse(enriched);
  assert.deepEqual(parsed.error.attempts.map(attempt => attempt.status), [429, 404, 400]);
  assert.deepEqual(parsed.error.attempts.slice(0, 2).map(attempt => attempt.fallbackReason), ["http:429", "http:404"]);
  assert.match(parsed.error.message, /Primary\/model: HTTP 429/);
  assert.match(parsed.error.message, /Wrong endpoint\/model: HTTP 404/);
  assert.match(parsed.error.message, /Unknown final model/);
  assert.equal(appendAggregateErrorAttemptSummary(enriched, previous), undefined);
});

test("appendAggregateErrorAttemptSummary appends per-attempt summaries to the message", () => {
  const enriched = appendAggregateErrorAttemptSummary(JSON.stringify(aggregateErrorPayload()));
  assert.ok(enriched);
  const parsed = JSON.parse(enriched);
  assert.equal(
    parsed.error.message,
    "All target providers failed. "
      + "[anthropic|upstream|429] upstream status 429: Throttling: Request rate increased too quickly. "
      + "| [anthropic|upstream|403] upstream status 403: Model access denied."
  );
  // per-attempt details must survive for clients that render them
  assert.equal(parsed.error.attempts.length, 2);
  assert.deepEqual(parsed.error.target_providers, ["anthropic"]);
});

test("#1951 a client rendering only error.message sees the failed provider, root cause and requested model", () => {
  const input = JSON.stringify({ error: { message: "All target providers failed.", attempts: [{
    provider: "openai", provider_name: "Devin", stage: "upstream_response", status: 500,
    message: "Upstream request failed.", details: { error: { message: "DEVIN_AGENTIC_HOME must be an absolute path inside the bridge sandbox" } }
  }] } });
  const context = { requestedModel: "Devin/agent" };
  const result = appendAggregateErrorAttemptSummary(input, [], context);
  const message = JSON.parse(result).error.message;
  assert.match(message, /Devin.*500.*DEVIN_AGENTIC_HOME/);
  assert.match(message, /Requested model: Devin\/agent/);
  assert.equal(appendAggregateErrorAttemptSummary(result, [], context), undefined);
});

test("a summary the gateway already put in the message is not added twice", () => {
  const attempts = [{ provider_name: "Provider", stage: "upstream", status: 429, message: "Too many requests" }];
  const input = JSON.stringify({ error: { message: "All target providers failed. [Provider|upstream|429] Too many requests", attempts } });
  const output = JSON.parse(appendAggregateErrorAttemptSummary(input, [], { requestedModel: "Provider/native" }));
  assert.equal(output.error.message, "All target providers failed. [Provider|upstream|429] Too many requests Requested model: Provider/native.");
});

test("a gateway summary is replaced, not repeated, when earlier model-chain failures are added", () => {
  const attempts = [{ provider_name: "Provider", stage: "model_resolution", status: 400, message: "Unknown final model" }];
  const input = JSON.stringify({ error: { message: "All target providers failed. [Provider|model_resolution|400] Unknown final model", attempts } });
  const previous = [{ model: "Primary/model", statusCode: 429 }];
  const output = appendAggregateErrorAttemptSummary(input, previous);
  assert.equal(JSON.parse(output).error.message, "All target providers failed. [Primary/model|llmr_fallback|429] Model Primary/model: HTTP 429 | [Provider|model_resolution|400] Unknown final model");
  assert.equal(appendAggregateErrorAttemptSummary(output, previous), undefined);
});

test("#1951 a failure behind a system-default profile names the profile and the recovery action", () => {
  const input = JSON.stringify({ error: { message: "All target providers failed.", attempts: [{ provider_name: "Devin", stage: "upstream_response", status: 500, message: "Upstream request failed." }] } });
  const context = { recoveryProfile: "Codex\r\nMain", requestedModel: "Devin/agent" };
  const result = appendAggregateErrorAttemptSummary(input, [], context);
  const message = JSON.parse(result).error.message;
  assert.match(message, /Requested model: Devin\/agent\. To stop LLMR routing for profile "Codex {2}Main", open Agent Profiles in LLMR and choose Restore original settings\.$/);
  assert.equal(appendAggregateErrorAttemptSummary(result, [], context), undefined);
});

test("an attempt summary leads with provider and model, and the requested model is sanitized and capped", () => {
  const input = JSON.stringify({ error: { message: "All target providers failed.", attempts: [
    { provider: "p", model: "m", stage: "s", status: 500, message: "x" }
  ] } });
  const result = appendAggregateErrorAttemptSummary(input, [], { requestedModel: `a\r\nb${"x".repeat(300)}` });
  const message = JSON.parse(result).error.message;
  assert.match(message, /\[p\/m\|s\|500\] x/);
  assert.ok(message.endsWith(` Requested model: a  b${"x".repeat(156)}.`));
});

test("appendAggregateErrorAttemptSummary is idempotent", () => {
  const once = appendAggregateErrorAttemptSummary(JSON.stringify(aggregateErrorPayload()));
  assert.ok(once);
  assert.equal(appendAggregateErrorAttemptSummary(once), undefined);
});

test("appendAggregateErrorAttemptSummary leaves non-aggregate payloads untouched", () => {
  assert.equal(appendAggregateErrorAttemptSummary("not json"), undefined);
  assert.equal(appendAggregateErrorAttemptSummary(JSON.stringify({ ok: true })), undefined);
  assert.equal(appendAggregateErrorAttemptSummary(JSON.stringify({ error: { message: "x" } })), undefined);
  assert.equal(
    appendAggregateErrorAttemptSummary(JSON.stringify({ error: { attempts: [], message: "x" } })),
    undefined
  );
  assert.equal(
    appendAggregateErrorAttemptSummary(JSON.stringify({ error: { attempts: [{}], message: "x" } })),
    undefined
  );
});

test("appendAggregateErrorAttemptSummary caps attempt count and message length", () => {
  const payload = {
    error: {
      attempts: Array.from({ length: 12 }, () => ({
        message: "x".repeat(500),
        stage: "upstream",
        status: 429
      })),
      message: "All target providers failed."
    }
  };
  const enriched = appendAggregateErrorAttemptSummary(JSON.stringify(payload));
  assert.ok(enriched);
  const message = JSON.parse(enriched).error.message;
  const summaries = message.split(" | ");
  assert.equal(summaries.length, 8);
  for (const summary of summaries.slice(1)) {
    assert.ok(summary.length <= "[upstream|429] ".length + 200);
  }
});

test("appendAggregateErrorAttemptSummary tolerates non-primitive attempt fields", () => {
  const mixedPayload = {
    error: {
      attempts: [{ message: { nested: true }, stage: "upstream", status: 429 }],
      message: "All target providers failed."
    }
  };
  const enriched = appendAggregateErrorAttemptSummary(JSON.stringify(mixedPayload));
  assert.ok(enriched);
  assert.equal(JSON.parse(enriched).error.message, "All target providers failed. [upstream|429]");

  const unusablePayload = {
    error: {
      attempts: [{ message: { nested: true }, stage: null, status: [500] }],
      message: "All target providers failed."
    }
  };
  assert.equal(appendAggregateErrorAttemptSummary(JSON.stringify(unusablePayload)), undefined);
});

test("appendAggregateErrorAttemptSummary extracts structured detail causes for generic attempt messages", () => {
  const payload = {
    error: {
      attempts: [
        {
          details: { code: "InvalidParameter", message: "messages.content.type is invalid; allowed values ['text']", request_id: "abc" },
          message: "Upstream request failed.",
          stage: "upstream_response",
          status: 400
        },
        {
          details: { code: null, message: "invalid api-key", param: null, type: "authentication_error" },
          message: "Upstream request failed.",
          stage: "upstream_response",
          status: 403
        }
      ],
      message: "All target providers failed."
    }
  };
  const enriched = appendAggregateErrorAttemptSummary(JSON.stringify(payload));
  assert.ok(enriched);
  assert.equal(
    JSON.parse(enriched).error.message,
    "All target providers failed. "
      + "[upstream_response|400] InvalidParameter: messages.content.type is invalid; allowed values ['text'] "
      + "| [upstream_response|403] authentication_error: invalid api-key"
  );
});

test("appendAggregateErrorAttemptSummary reads a detail field for a generic attempt message", () => {
  const payload = {
    error: {
      attempts: [{
        details: { detail: "Missing scopes: api.connectors.invoke" },
        message: "Upstream request failed.",
        stage: "upstream_response",
        status: 403
      }],
      message: "All target providers failed."
    }
  };
  const enriched = appendAggregateErrorAttemptSummary(JSON.stringify(payload));
  assert.ok(enriched);
  assert.equal(
    JSON.parse(enriched).error.message,
    "All target providers failed. [upstream_response|403] Missing scopes: api.connectors.invoke"
  );
});

test("appendAggregateErrorAttemptSummary translates the issue 1799 vLLM context-limit error", () => {
  const upstreamMessage = "Requested token count exceeds the model's maximum context length of 262144 tokens. "
    + "You requested a total of 262462 tokens: 230462 tokens from the input messages and 32000 tokens for the completion.";
  const payload = {
    error: {
      attempts: [
        {
          details: { message: upstreamMessage, object: "error", type: "BadRequestError" },
          message: "Upstream request failed.",
          provider: "openai",
          stage: "upstream_response",
          status: 400
        }
      ],
      message: "All target providers failed.",
      target_providers: ["openai"]
    }
  };

  const translated = appendAggregateErrorAttemptSummary(JSON.stringify(payload));
  assert.ok(translated);
  const parsed = JSON.parse(translated);
  assert.equal(
    parsed.error.message,
    "input length and `max_tokens` exceed context limit: 230462 + 32000 > 262144"
  );
  assert.deepEqual(parsed.error.attempts, payload.error.attempts);
  assert.deepEqual(parsed.error.target_providers, ["openai"]);
  assert.equal(appendAggregateErrorAttemptSummary(translated), undefined);
});

test("appendAggregateErrorAttemptSummary translates common OpenAI and LiteLLM context-limit formats", () => {
  const cases = [
    {
      expected: "input length and `max_tokens` exceed context limit: 8000 + 1000 > 8192",
      message: "This model's maximum context length is 8,192 tokens. However, you requested 9,000 tokens "
        + "(8,000 in the messages, 1,000 in the completion)."
    },
    {
      expected: "input length and `max_tokens` exceed context limit: 4851 + 509 > 4097",
      message: "litellm.BadRequestError: ContextWindowExceededError: This model's maximum context length is "
        + "4097 tokens, however you requested 5360 tokens (4851 in your prompt; 509 for the completion)."
    },
    {
      expected: "input length and `max_tokens` exceed context limit: 130000 + 4096 > 131072",
      message: "ContextWindowExceededError: maximum context window is 131072 tokens. "
        + "The input length is 130000 tokens and max_tokens is 4096."
    },
    {
      expected: "input length and `max_tokens` exceed context limit: 230462 + 32000 > 262144",
      message: "input length and `max_tokens` exceed context limit: 230462 + 32000 > 262144",
      source: "attempt"
    }
  ];

  for (const { expected, message, source } of cases) {
    const attempt = source === "attempt"
      ? { message, status: 400 }
      : { details: { error: { message } }, message: "Upstream request failed.", status: 400 };
    const payload = {
      error: {
        attempts: [attempt],
        message: "All target providers failed."
      }
    };
    const translated = appendAggregateErrorAttemptSummary(JSON.stringify(payload));
    assert.ok(translated);
    assert.equal(JSON.parse(translated).error.message, expected);
  }
});

test("appendAggregateErrorAttemptSummary only translates a context limit from the final attempt", () => {
  const payload = {
    error: {
      attempts: [
        {
          details: {
            message: "Requested token count exceeds the model's maximum context length of 1000 tokens. "
              + "You requested a total of 1100 tokens: 900 tokens from the input messages and 200 tokens for the completion."
          },
          message: "Upstream request failed.",
          status: 400
        },
        {
          details: { message: "invalid api-key", type: "authentication_error" },
          message: "Upstream request failed.",
          status: 403
        }
      ],
      message: "All target providers failed."
    }
  };

  const enriched = appendAggregateErrorAttemptSummary(JSON.stringify(payload));
  assert.ok(enriched);
  assert.match(JSON.parse(enriched).error.message, /^All target providers failed\./);
});

test("appendAggregateErrorAttemptSummary does not translate inconsistent context-limit counts", () => {
  const payload = {
    error: {
      attempts: [
        {
          details: {
            message: "This model's maximum context length is 10000 tokens. However, you requested 5000 tokens "
              + "(4000 in the messages, 1000 in the completion)."
          },
          message: "Upstream request failed.",
          status: 400
        }
      ],
      message: "All target providers failed."
    }
  };

  const enriched = appendAggregateErrorAttemptSummary(JSON.stringify(payload));
  assert.ok(enriched);
  assert.match(JSON.parse(enriched).error.message, /^All target providers failed\./);
});

test("appendAggregateErrorAttemptSummary extracts causes from SSE error frames in details.raw", () => {
  const payload = {
    error: {
      attempts: [
        {
          details: { raw: 'event:error\ndata:{"code":"InvalidParameter","message":"messages.content.type is invalid; allowed values [\'text\']","request_id":"f956-1"}\n\n' },
          message: "Upstream request failed.",
          stage: "upstream_response",
          status: 400
        }
      ],
      message: "All target providers failed."
    }
  };
  const enriched = appendAggregateErrorAttemptSummary(JSON.stringify(payload));
  assert.ok(enriched);
  assert.equal(
    JSON.parse(enriched).error.message,
    "All target providers failed. "
      + "[upstream_response|400] InvalidParameter: messages.content.type is invalid; allowed values ['text']"
  );

  // unparsable raw frames fall back to the trimmed raw text
  const rawTextPayload = {
    error: {
      attempts: [
        { details: { raw: "  opaque upstream text  " }, message: "Upstream request failed.", stage: "upstream", status: 500 }
      ],
      message: "All target providers failed."
    }
  };
  const rawEnriched = appendAggregateErrorAttemptSummary(JSON.stringify(rawTextPayload));
  assert.ok(rawEnriched);
  assert.equal(
    JSON.parse(rawEnriched).error.message,
    "All target providers failed. [upstream|500] opaque upstream text"
  );
});

test("appendAggregateErrorAttemptSummary keeps specific attempt messages over details", () => {
  const payload = {
    error: {
      attempts: [
        {
          details: { message: "inner detail that must not win" },
          message: "upstream status 429: Throttling: Request rate increased too quickly.",
          stage: "upstream",
          status: 429
        }
      ],
      message: "All target providers failed."
    }
  };
  const enriched = appendAggregateErrorAttemptSummary(JSON.stringify(payload));
  assert.ok(enriched);
  assert.equal(
    JSON.parse(enriched).error.message,
    "All target providers failed. [upstream|429] upstream status 429: Throttling: Request rate increased too quickly."
  );
});

test("appendAggregateErrorAttemptSummary falls back to the generic message when details carry nothing usable", () => {
  const payload = {
    error: {
      attempts: [
        { details: { request_id: "abc" }, message: "Upstream request failed.", stage: "upstream", status: 502 },
        { details: "plain string", message: "Upstream request failed.", stage: "upstream", status: 502 }
      ],
      message: "All target providers failed."
    }
  };
  const enriched = appendAggregateErrorAttemptSummary(JSON.stringify(payload));
  assert.ok(enriched);
  assert.equal(
    JSON.parse(enriched).error.message,
    "All target providers failed. [upstream|502] Upstream request failed. | [upstream|502] Upstream request failed."
  );
});

test("shouldBufferAggregateErrorBody requires bounded JSON bodies", () => {
  const headers = (entries) => new Headers(entries);
  assert.equal(shouldBufferAggregateErrorBody(headers([["content-type", "application/json"], ["content-length", "120"]])), true);
  assert.equal(shouldBufferAggregateErrorBody(headers([["content-type", "text/event-stream"], ["content-length", "120"]])), false);
  assert.equal(shouldBufferAggregateErrorBody(headers([["content-type", "application/json"]])), false);
  assert.equal(shouldBufferAggregateErrorBody(headers([["content-type", "application/json"], ["content-length", "0"]])), false);
  assert.equal(shouldBufferAggregateErrorBody(headers([["content-type", "application/json"], ["content-length", "abc"]])), false);
  assert.equal(
    shouldBufferAggregateErrorBody(headers([["content-type", "application/json"], ["content-length", String(maxAggregateErrorDetailBodyBytes + 1)]])),
    false
  );
});

function contextLimitBody(message) {
  return JSON.stringify({
    error: {
      attempts: [{ message, provider: "p", stage: "upstream", status: 400 }],
      message: "All target providers failed."
    }
  });
}

test("a context-limit message with a very long number still gives its counts", () => {
  const body = contextLimitBody(`This model's maximum context length is 8192 tokens ${"1,_".repeat(16_667)} however you requested 9000 tokens (8000 in the messages, 1000 in the completion).`);
  let enriched;
  const fastestMs = Math.min(...[1, 2, 3].map(() => {
    const startedAt = performance.now();
    enriched = appendAggregateErrorAttemptSummary(body);
    return performance.now() - startedAt;
  }));
  assert.equal(JSON.parse(enriched).error.message, "input length and `max_tokens` exceed context limit: 8000 + 1000 > 8192");
  assert.ok(fastestMs < 500, `fastest of three calls took ${Math.round(fastestMs)} ms`);
});

test("a context-limit message gives the same counts however its numbers are written", () => {
  const limit = "This model's maximum context length is 8192 tokens.";
  for (const message of [
    `${limit} However, you requested 9000 tokens (8,000 in the messages, 1_000 in the completion).`,
    `${limit} However, you requested 9000 tokens (gpt-4o-8000 tokens in the messages, 1000 in the completion).`,
    `${limit} However, you requested 9000 tokens (x8000 in the messages, 1000 in the completion).`,
    `8000 in the messages, 1000 in the completion. ${limit}`
  ]) {
    assert.equal(JSON.parse(appendAggregateErrorAttemptSummary(contextLimitBody(message))).error.message, "input length and `max_tokens` exceed context limit: 8000 + 1000 > 8192", message);
  }
});

test("an Anthropic error body gives its nested type and message as the reason, not its top-level type", () => {
  const details = { type: "error", error: { type: "overloaded_error", message: "Overloaded" }, request_id: "req_1" };
  const input = JSON.stringify({ error: { message: "All target providers failed.", attempts: [{ provider_name: "P", stage: "upstream_response", status: 529, message: "Upstream request failed.", details }] } });
  assert.equal(JSON.parse(appendAggregateErrorAttemptSummary(input)).error.message, "All target providers failed. [P|upstream_response|529] overloaded_error: Overloaded");
});

test("an error body gives the reason the gateway fork's table gives for it", async (t) => {
  for (const [name, details, reason] of [
    ["Anthropic", { type: "error", error: { type: "overloaded_error", message: "Overloaded" }, request_id: "req_1" }, "overloaded_error: Overloaded"],
    ["Anthropic with details", { type: "error", error: { type: "rate_limit_error", message: "You have reached your API usage limits", details: { error_code: "enforced_spend_limit_reached" } }, request_id: "req_1" }, "rate_limit_error: You have reached your API usage limits"],
    ["OpenAI", { error: { message: "Invalid model", type: "invalid_request_error", param: "model", code: "model_not_found" } }, "model_not_found: Invalid model"],
    ["OpenAI without a code", { error: { message: "Rate limit reached", type: "requests", param: null, code: null } }, "requests: Rate limit reached"],
    ["OpenAI Responses", { error: { message: "Unsupported parameter", type: "invalid_request_error", param: "temperature", code: "unsupported_parameter" } }, "unsupported_parameter: Unsupported parameter"],
    ["Azure OpenAI", { error: { message: "Filtered", param: "prompt", code: "content_filter", status: 400, innererror: { code: "ResponsibleAIPolicyViolation" } } }, "content_filter: Filtered"],
    ["Gemini and Vertex", { error: { code: 400, message: "API key not valid.", status: "INVALID_ARGUMENT", details: [] } }, "400: API key not valid."],
    ["Gemini Interactions", { error: { code: "invalid_request", message: "The value is not supported" } }, "invalid_request: The value is not supported"],
    ["Bedrock", { message: "Model access denied." }, "Model access denied."],
    ["an error nested two levels deep", { error: { error: { type: "deep_type", message: "Deep" } } }, "Upstream request failed."],
    ["a code beside a nested type", { code: "insufficient_quota", error: { type: "server_error" } }, "insufficient_quota: server_error"],
    ["a status beside a nested type", { code: 429, error: { type: "rate_limit_error", message: "Slow down" } }, "429: rate_limit_error: Slow down"],
    ["a code beside a nested code", { code: "bad_request", error: { code: "context_length_exceeded", message: "Too long" } }, "bad_request: context_length_exceeded: Too long"],
    ["a type beside a nested code", { type: "rate_limit_exceeded", error: { code: "too_many_tokens" } }, "rate_limit_exceeded: too_many_tokens"],
    ["the same code at both levels", { code: "overloaded", error: { code: "overloaded", message: "Busy" } }, "overloaded: Busy"],
    ["a bare type beside a nested type", { type: "error", error: { type: "overloaded_error" } }, "overloaded_error"],
    ["a type beside an empty nested error", { type: "rate_limited", error: {} }, "rate_limited"],
    ["a type and a message beside a nested error", { type: "top_type", message: "Top", error: { type: "nested_type", message: "Nested" } }, "top_type: Top"],
    ["xAI", { code: "Client specified an invalid argument", error: "Incorrect API key provided" }, "Client specified an invalid argument: Incorrect API key provided"],
    ["a code beside a detail", { code: "validation_error", detail: "Validation failed" }, "validation_error: Validation failed"],
    ["a code longer than a label may be", { code: "c".repeat(500) }, "c".repeat(60)],
    ["two long labels before a message", { code: "a".repeat(190), error: { code: "b".repeat(190), message: "Still shown" } }, `${"a".repeat(60)}: ${"b".repeat(60)}: Still shown`],
    ["a type equal to its error string", { type: "overloaded", error: "overloaded" }, "overloaded"],
    ["a bare type beside a nested message", { type: "error", error: { message: "Overloaded" } }, "Overloaded"],
    ["a bare type beside an empty nested error", { type: "error", error: {} }, "error"],
    ["a body with its own message and a nested error", { code: "top_code", message: "Top", error: { type: "nested_type", message: "Nested" } }, "top_code: Top"],
    ["OpenRouter", { error: { code: 402, message: "Insufficient credits", metadata: {} } }, "402: Insufficient credits"],
    ["Mistral", { object: "error", message: "Invalid model: x", type: "invalid_request_error", param: "model", code: "unknown_model" }, "unknown_model: Invalid model: x"],
    ["Mistral 422", { detail: "Validation failed" }, "Validation failed"],
    ["Groq", { error: { message: "Model decommissioned", type: "invalid_request_error" } }, "invalid_request_error: Model decommissioned"],
    ["Ollama", { error: "model \"x\" not found" }, "model \"x\" not found"],
    ["an Anthropic SSE error frame", { raw: "event: error\ndata: {\"type\":\"error\",\"error\":{\"type\":\"overloaded_error\",\"message\":\"Overloaded\"}}\n\n" }, "overloaded_error: Overloaded"],
    ["an OpenAI Responses SSE error frame", { raw: "event: error\ndata: {\"type\":\"error\",\"code\":\"ERR_X\",\"message\":\"Went wrong\",\"param\":null,\"sequence_number\":1}\n\n" }, "ERR_X: Went wrong"],
    ["a reason longer than 200 characters, label included", { code: "too_long", message: "m".repeat(300) }, `too_long: ${"m".repeat(190)}`],
    ["a bare type beside its own message", { type: "error", message: "Boom" }, "error: Boom"],
    ["a message with surrounding spaces", { code: "c", message: "  spaced  " }, "c: spaced"],
    ["a string error beside a detail", { error: "a", detail: "b" }, "a"],
    ["a capitalised Error type beside a nested type", { type: "Error", error: { type: "x" } }, "Error: x"],
    ["a bare type beside an array error and a detail", { type: "error", error: [], detail: "d" }, "error: d"]
  ]) {
    await t.test(name, () => {
      const input = JSON.stringify({ error: { message: "All target providers failed.", attempts: [{ provider_name: "P", stage: "upstream_response", status: 400, message: "Upstream request failed.", details }] } });
      const message = JSON.parse(appendAggregateErrorAttemptSummary(input)).error.message;
      assert.ok(message.endsWith(`[P|upstream_response|400] ${reason}`), message);
    });
  }
});
