import assert from "node:assert/strict";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import test from "node:test";
import { createDefaultAppConfig } from "@llmr/core/config/default-config.ts";
import { preloadUsagePriceCatalog } from "@llmr/core/models/pricing-service.ts";
import { providerRuntimeId } from "@llmr/core/routing/model-registry.ts";
import { rawTraceSyncHeader } from "@llmr/core/gateway/internal/shared.ts";
import { rawTraceHardMaxBodyBytes, rawTraceMaxPartBytes } from "@llmr/core/observability/request-log-limits.ts";
import {
  applyRawTraceRequestLogPolicy,
  buildRawTraceConfig,
  createBodySampler,
  isToleratedDirectorySyncErrorForTest,
  readRawTraceRequestLogBundle,
  RawTraceSynchronizer
} from "@llmr/core/observability/raw-trace-sync.ts";

test("#1809 raw trace resolves runtime provider aliases and custom pricing", () => {
  const config = createConfig();
  const pricing = { inputUsdPerMillionTokens: 2, outputUsdPerMillionTokens: 6 };
  const provider = { name: "Local Ollama", type: "openai_chat_completions", baseUrl: "http://localhost:11434/v1", models: ["local-model"], modelMetadata: { "local-model": { pricing } } };
  config.Providers = [provider];
  const policy = applyRawTraceRequestLogPolicy(config, {
    model: "local-model", provider: `${providerRuntimeId(provider)}::openai_chat_completions`, requestId: "local-alias", statusCode: 200
  });
  assert.equal(policy.update.provider, "Local Ollama");
  assert.deepEqual(policy.update.price, { price: { pricing, source: "custom" }, state: "priced" });
  assert.equal("pricing" in policy.update, false);
  assert.equal("pricingSource" in policy.update, false);
});

test("raw trace carries an unpriced outcome for a model the loaded catalog cannot price", async () => {
  const config = createConfig();
  const provider = { name: "Local Ollama", type: "openai_chat_completions", baseUrl: "http://localhost:11434/v1", models: ["local-model"] };
  config.Providers = [provider];
  const previousFetch = globalThis.fetch;
  const serveCatalogs = (loaded) => async (url) => {
    const target = String(url);
    if (!loaded) return Response.json({});
    if (target.includes("litellm")) return Response.json({ "other-model": { input_cost_per_token: 0.000001, output_cost_per_token: 0.000001 } });
    if (target.includes("models.dev")) return Response.json({ host: { models: { "other-model": { cost: { input: 1, output: 1 } } } } });
    return Response.json({ data: [{ id: "lab/other-model", pricing: { completion: "0.000001", prompt: "0.000001" } }] });
  };
  try {
    globalThis.fetch = serveCatalogs(true);
    await preloadUsagePriceCatalog({ forceRefresh: true });
    const policy = applyRawTraceRequestLogPolicy(config, {
      model: "local-model", provider: "Local Ollama", requestId: "unpriced-trace", statusCode: 200
    });
    assert.deepEqual(policy.update.price, { state: "unpriced" });
  } finally {
    globalThis.fetch = serveCatalogs(false);
    await preloadUsagePriceCatalog({ forceRefresh: true }).catch(() => undefined);
    globalThis.fetch = previousFetch;
  }
});

test("raw trace applies metadata-only body privacy while retaining original sizes", () => {
  const config = createConfig();
  config.observability.requestLogBodyCapture = "none";

  const policy = applyRawTraceRequestLogPolicy(config, {
    requestBodySizeBytes: 1_024,
    requestId: "privacy-request",
    responseBodySizeBytes: 2_048,
    statusCode: 200
  });

  assert.equal(policy.action, "enqueue");
  assert.equal(policy.bodyDisposition, "suppress");
  assert.equal(policy.update.requestBodyText, "");
  assert.equal(policy.update.requestBodySizeBytes, 1_024);
  assert.equal(policy.update.requestBodyTruncated, true);
  assert.equal(policy.update.responseBodyText, "");
  assert.equal(policy.update.responseBodySizeBytes, 2_048);
  assert.equal(policy.update.responseBodyTruncated, true);
});

test("raw trace defers successful-request sampling to the final request admission", () => {
  const config = createConfig();
  config.observability.requestLogSuccessSampleRate = 0;

  const provisional = applyRawTraceRequestLogPolicy(config, {
    requestBodySizeBytes: 128,
    requestId: "sampled-request",
    statusCode: 200
  });
  assert.equal(provisional.action, "enqueue");
  assert.equal(provisional.update.deferOutcomeUntilRecord, true);

  const errorPolicy = applyRawTraceRequestLogPolicy(config, {
    requestBodySizeBytes: 128,
    requestId: "error-request",
    statusCode: 429
  });
  assert.equal(errorPolicy.action, "enqueue");
  assert.equal(errorPolicy.update.deferOutcomeUntilRecord, true);
});

test("raw trace defers HTTP 200 stream sampling and errors-only body policy", () => {
  const config = createConfig();
  config.observability.requestLogBodyCapture = "errors";
  config.observability.requestLogSuccessSampleRate = 0;

  const policy = applyRawTraceRequestLogPolicy(config, {
    isStream: true,
    requestId: "stream-with-late-error",
    responseBodyText: "event: error\ndata: {\"error\":\"late\"}\n\n",
    statusCode: 200
  });

  assert.equal(policy.action, "enqueue");
  assert.equal(policy.bodyDisposition, "defer");
  assert.equal(policy.update.deferBodyCaptureUntilRecord, true);
  assert.equal(policy.update.deferOutcomeUntilRecord, true);
  assert.match(policy.update.responseBodyText, /late/);
});

test("raw trace captures known error bodies and defers provisional 2xx bodies in errors-only mode", () => {
  const config = createConfig();
  config.observability.requestLogBodyCapture = "errors";

  const successful = applyRawTraceRequestLogPolicy(config, {
    requestBodySizeBytes: 64,
    requestId: "successful-request",
    statusCode: 200
  });
  assert.equal(successful.action, "enqueue");
  assert.equal(successful.bodyDisposition, "defer");
  assert.equal(successful.update.deferOutcomeUntilRecord, true);

  const failed = applyRawTraceRequestLogPolicy(config, {
    requestBodySizeBytes: 64,
    requestId: "failed-request",
    statusCode: 500
  });
  assert.equal(failed.action, "enqueue");
  assert.equal(failed.bodyDisposition, "capture");
});

test("raw trace defers body persistence when the upstream status is unknown", () => {
  const config = createConfig();
  config.observability.requestLogBodyCapture = "errors";
  config.observability.requestLogSuccessSampleRate = 0;

  const policy = applyRawTraceRequestLogPolicy(config, {
    requestBodySizeBytes: 64,
    requestBodyText: "private request body",
    requestId: "network-failure-without-status"
  });

  assert.equal(policy.action, "enqueue");
  assert.equal(policy.bodyDisposition, "defer");
  assert.equal(policy.update.bodyCapturePolicy, "errors");
  assert.equal(policy.update.deferBodyCaptureUntilRecord, true);
  assert.equal(policy.update.requestBodyText, "private request body");
});

test("raw trace source keeps raw body parts unbounded for sidecar storage", () => {
  const config = createConfig();
  const rawTrace = buildRawTraceConfig(config, "sync-token");
  assert.equal(rawTrace.enabled, true);
  assert.equal(rawTrace.mode, "wire_raw");
  assert.equal(rawTrace.maxPartBytes, rawTraceMaxPartBytes);
  assert.ok(rawTrace.maxPartBytes > rawTraceHardMaxBodyBytes);
  config.observability.requestLogMaxBodyBytes = Number.MAX_SAFE_INTEGER;
  assert.equal(buildRawTraceConfig(config, "sync-token").maxPartBytes, rawTraceMaxPartBytes);
});

test("the gateway child tries a trace bundle and its notice once", () => {
  const rawTrace = buildRawTraceConfig(createConfig(), "sync-token");
  assert.equal(rawTrace.maxAttempts, 1);
  assert.equal(rawTrace.sync.maxAttempts, 1);
});

test("raw trace capture is metadata-only for standalone usage when body logging is disabled", () => {
  const config = createConfig();
  config.observability.requestLogBodyCapture = "none";
  assert.equal(buildRawTraceConfig(config, "sync-token").enabled, false);
  const standalone = buildRawTraceConfig(config, "sync-token", { standaloneUsageCapture: true });
  assert.equal(standalone.enabled, true);
  assert.equal(standalone.mode, "body_redacted");

  const previous = process.env.LLMR_RAW_TRACE;
  process.env.LLMR_RAW_TRACE = "false";
  try {
    assert.equal(buildRawTraceConfig(config, "sync-token", { standaloneUsageCapture: true }).enabled, false);
  } finally {
    if (previous === undefined) delete process.env.LLMR_RAW_TRACE;
    else process.env.LLMR_RAW_TRACE = previous;
  }
});

test("raw trace bundle preserves manifest lifecycle metadata", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-lifecycle-test-"));
  const spoolDirectory = path.join(dir, "spool");
  const bundleDirectory = path.join(spoolDirectory, "producer-bundle");
  const clientMetadataFile = path.join(bundleDirectory, "client_request_metadata.json");
  const bodyFile = path.join(bundleDirectory, "upstream_request.json");
  const startedAt = "2026-08-26T01:02:03.004Z";
  const completedAt = "2026-08-26T01:02:04.238Z";
  mkdirSync(bundleDirectory, { recursive: true });
  writeFileSync(clientMetadataFile, JSON.stringify({ headers: { "x-auth-sub": "wire", "x-llmr-client": "opencode" } }));
  writeFileSync(bodyFile, "{}");
  try {
    const bundle = await readRawTraceRequestLogBundle({
      completedAt,
      durationMs: 1234,
      parts: [{
        filePath: clientMetadataFile,
        partType: "client_request_metadata"
      }, {
        contentType: "application/json",
        filePath: bodyFile,
        originalBytes: 2,
        partType: "upstream_request"
      }],
      requestId: "core-bundle-lifecycle",
      startedAt,
      turnKey: "logical-lifecycle-request",
      uploadedAt: completedAt
    }, spoolDirectory);

    assert.ok(bundle);
    assert.equal(bundle.update.requestId, "logical-lifecycle-request");
    assert.equal(bundle.update.client, "opencode");
    assert.equal(bundle.update.startedAt, startedAt);
    assert.equal(bundle.update.completedAt, completedAt);
    assert.equal(bundle.update.durationMs, 1234);
    assert.equal(bundle.update.bundleCapturedAt, completedAt);
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});

test("a trace records the developer only when its key is a trusted forwarder", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-forwarder-test-"));
  const spoolDirectory = path.join(dir, "spool");
  const bundleDirectory = path.join(spoolDirectory, "producer-bundle");
  const clientMetadataFile = path.join(bundleDirectory, "client_request_metadata.json");
  const bodyFile = path.join(bundleDirectory, "upstream_request.json");
  mkdirSync(bundleDirectory, { recursive: true });
  writeFileSync(bodyFile, "{}");
  const headers = { "user-agent": "claude-cli/2.1.310", "x-auth-sub": "gw", "x-auth-api-key-id": "***", "x-claude-gateway-user-email": "dev@example.com" };
  const manifest = {
    parts: [
      { filePath: clientMetadataFile, partType: "client_request_metadata" },
      { contentType: "application/json", filePath: bodyFile, originalBytes: 2, partType: "upstream_request" }
    ],
    requestId: "core-bundle-forwarder",
    turnKey: "logical-forwarder-request"
  };
  const key = (id, trustedForwarder) => ({ createdAt: new Date(0).toISOString(), id, key: `${id}-token`, ...(trustedForwarder ? { trustedForwarder } : {}) });
  const clientFor = async (clientHeaders, apiKeys) => {
    writeFileSync(clientMetadataFile, JSON.stringify({ headers: clientHeaders }));
    const { update } = await readRawTraceRequestLogBundle(manifest, spoolDirectory, apiKeys);
    return [update.client, update.forwardedUserEmail];
  };
  try {
    assert.deepEqual(await clientFor(headers, [key("gw", true)]), ["gw", "dev@example.com"]);
    assert.deepEqual(await clientFor(headers, [key("gw", false)]), ["gw", undefined]);
    assert.deepEqual(await clientFor(headers, []), ["Claude", undefined]);
    assert.deepEqual(await clientFor({ ...headers, "x-llmr-client": "Named" }, []), ["Named", undefined]);
    assert.deepEqual(await clientFor(headers, [{ ...key("gw", true), name: "Gateway box" }]), ["Gateway box", "dev@example.com"]);
    assert.deepEqual(await clientFor({ ...headers, "x-auth-sub": "profile:codex" }, [key("profile:codex", true)]), ["profile:codex", undefined]);
    const { "x-auth-sub": _sub, ...withoutKey } = headers;
    assert.deepEqual(await clientFor({ ...withoutKey, "x-llmr-client": "Spoof" }, [key("gw", true)]), ["Claude", undefined]);
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});

test("a trace refused before any upstream call takes its path and body from the client request", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-refused-test-"));
  try {
    const { clientBody, manifest, spoolDirectory } = writeRefusedRawTrace(dir, { model: "unknown-model" });
    const bundle = await readRawTraceRequestLogBundle(manifest, spoolDirectory);

    assert.ok(bundle);
    assert.equal(bundle.update.statusCode, 400);
    assert.equal(bundle.update.model, "unknown-model");
    assert.equal(bundle.update.provider, "Stub");
    assert.equal(bundle.update.method, "POST");
    assert.equal(bundle.update.path, "/v1/chat/completions");
    assert.equal(bundle.update.url, "/v1/chat/completions");
    assert.equal(bundle.update.requestHeaders, undefined);
    assert.ok(bundle.files.requestBody);
    assert.equal(readFileSync(bundle.files.requestBody.filePath, "utf8"), clientBody);
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});

test("a refused trace redacts a key the client sent in its query string", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-refused-key-test-"));
  try {
    const { manifest, spoolDirectory } = writeRefusedRawTrace(dir, {
      clientUrl: "/v1/chat/completions?key=SECRET-CLIENT-KEY",
      model: "unknown-model"
    });
    const bundle = await readRawTraceRequestLogBundle(manifest, spoolDirectory);

    assert.ok(bundle);
    assert.equal(bundle.update.path, "/v1/chat/completions");
    assert.match(bundle.update.url, /redacted/);
    assert.doesNotMatch(bundle.update.url, /SECRET-CLIENT-KEY/);
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});

test("a trace with an upstream URL keeps the upstream path, body and headers", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-upstream-test-"));
  try {
    const { manifest, spoolDirectory } = writeRefusedRawTrace(dir, { model: "known-model" });
    const bundleDirectory = path.join(spoolDirectory, "refused-bundle");
    const upstreamBody = JSON.stringify({ model: "upstream-model" });
    writeFileSync(path.join(bundleDirectory, "upstream_request_metadata.json"), JSON.stringify({
      headers: { "content-type": "application/json" },
      method: "PUT",
      url: "https://provider.example/v2/complete?api_key=PROVIDER-KEY"
    }));
    writeFileSync(path.join(bundleDirectory, "upstream_request.json"), upstreamBody);
    manifest.parts.push({
      contentType: "application/json",
      filePath: path.join(bundleDirectory, "upstream_request.json"),
      originalBytes: upstreamBody.length,
      partType: "upstream_request"
    });
    const bundle = await readRawTraceRequestLogBundle(manifest, spoolDirectory);

    assert.ok(bundle);
    assert.equal(bundle.update.method, "PUT");
    assert.equal(bundle.update.path, "/v2/complete");
    assert.doesNotMatch(bundle.update.url, /PROVIDER-KEY/);
    assert.match(bundle.update.url, /^https:\/\/provider\.example\/v2\/complete/);
    assert.deepEqual(bundle.update.requestHeaders, { "content-type": "application/json" });
    assert.equal(readFileSync(bundle.files.requestBody.filePath, "utf8"), upstreamBody);
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});

test("a trace with an upstream body but no upstream URL keeps the upstream body and headers", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-upstream-no-url-test-"));
  try {
    const { manifest, spoolDirectory } = writeRefusedRawTrace(dir, { model: "known-model" });
    const bundleDirectory = path.join(spoolDirectory, "refused-bundle");
    const upstreamBody = JSON.stringify({ model: "upstream-model" });
    writeFileSync(path.join(bundleDirectory, "upstream_request_metadata.json"), JSON.stringify({
      headers: { "x-provider": "kept" },
      truncated: true
    }));
    writeFileSync(path.join(bundleDirectory, "upstream_request.json"), upstreamBody);
    manifest.parts.push({
      contentType: "application/json",
      filePath: path.join(bundleDirectory, "upstream_request.json"),
      originalBytes: upstreamBody.length,
      partType: "upstream_request"
    });
    const bundle = await readRawTraceRequestLogBundle(manifest, spoolDirectory);

    assert.ok(bundle);
    assert.deepEqual(bundle.update.requestHeaders, { "x-provider": "kept" });
    assert.equal(readFileSync(bundle.files.requestBody.filePath, "utf8"), upstreamBody);
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});

function writeRefusedRawTrace(dir, { clientUrl = "/v1/chat/completions", model }) {
  const spoolDirectory = path.join(dir, "spool");
  const bundleDirectory = path.join(spoolDirectory, "refused-bundle");
  const clientBody = JSON.stringify({ messages: [{ content: "hi", role: "user" }], model });
  const errorBody = JSON.stringify({ error: { message: "No route for model.", stage: "model_resolution" } });
  const file = (name) => path.join(bundleDirectory, name);
  mkdirSync(bundleDirectory, { recursive: true });
  writeFileSync(file("client_request_metadata.json"), JSON.stringify({
    headers: { authorization: "Bearer CLIENT-SECRET", "content-type": "application/json" },
    method: "POST",
    url: clientUrl
  }));
  writeFileSync(file("client_request.json"), clientBody);
  writeFileSync(file("upstream_request_metadata.json"), JSON.stringify({ method: "POST" }));
  writeFileSync(file("upstream_response_metadata.json"), JSON.stringify({
    headers: { "content-type": "application/json" },
    statusCode: 400
  }));
  writeFileSync(file("upstream_response.json"), errorBody);
  return {
    clientBody,
    manifest: {
      parts: [
        { filePath: file("client_request_metadata.json"), partType: "client_request_metadata" },
        { contentType: "application/json", filePath: file("client_request.json"), originalBytes: clientBody.length, partType: "client_request" },
        { filePath: file("upstream_request_metadata.json"), partType: "upstream_request_metadata" },
        { filePath: file("upstream_response_metadata.json"), partType: "upstream_response_metadata" },
        { contentType: "application/json", filePath: file("upstream_response.json"), originalBytes: errorBody.length, partType: "upstream_response" }
      ],
      requestId: "refused-bundle",
      target: { model, providerName: "Stub" },
      turnKey: "refused-request"
    },
    spoolDirectory
  };
}

test("stream sampler retains the original response byte size after capture truncation", () => {
  const sampler = createBodySampler();
  const body = Buffer.alloc(9 * 1024 * 1024, "x");
  sampler.append(body);

  assert.equal(sampler.isTruncated(), true);
  assert.equal(Buffer.byteLength(sampler.read()), 8 * 1024 * 1024);
  assert.equal(sampler.sizeBytes(), body.byteLength);
});

test("raw trace sync acknowledges only after durable inbox ownership and retains queue rejections", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-sync-reject-test-"));
  const spoolDirectory = path.join(dir, "spool");
  const bundleDirectory = path.join(spoolDirectory, "bundle");
  const bodyFile = path.join(bundleDirectory, "upstream_request.json");
  mkdirSync(bundleDirectory, { recursive: true });
  writeFileSync(bodyFile, '{"message":"keep me"}');
  let enqueueCalls = 0;
  const synchronizer = new RawTraceSynchronizer({
    enqueueUpdate: async () => {
      enqueueCalls += 1;
      return false;
    },
    getConfig: createConfig,
    spoolDirectory
  });
  const request = Readable.from([JSON.stringify({
    parts: [{
      contentType: "application/json",
      filePath: bodyFile,
      originalBytes: 21,
      partType: "upstream_request"
    }],
    requestId: "core-bundle-queue-rejected",
    turnKey: "queue-rejected-request"
  })]);
  request.method = "POST";
  request.headers = { [rawTraceSyncHeader]: synchronizer.token };
  const result = {};
  const response = {
    end(body) {
      result.body = JSON.parse(body);
    },
    writeHead(statusCode) {
      result.statusCode = statusCode;
    }
  };

  try {
    await synchronizer.handle(request, response);
    assert.equal(result.statusCode, 202);
    assert.equal(result.body.accepted, true);
    assert.equal(result.body.durable, true);
    assert.equal(result.body.bundleId, "core-bundle-queue-rejected");
    assert.equal(existsSync(bundleDirectory), false);
    const inbox = path.join(spoolDirectory, ".llmr-inbox");
    assert.equal(readdirSync(inbox).length, 1);
    assert.equal(existsSync(path.join(inbox, readdirSync(inbox)[0], "upstream_request.json")), true);
    await waitFor(() => enqueueCalls === 1);
  } finally {
    await synchronizer.stop();
    rmSync(dir, { force: true, recursive: true });
  }
});

test("raw trace sync acknowledges and cleans bundles for terminally dropped records", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-sync-record-dropped-test-"));
  const spoolDirectory = path.join(dir, "spool");
  const bundleDirectory = path.join(spoolDirectory, "bundle");
  const bodyFile = path.join(bundleDirectory, "upstream_request.json");
  mkdirSync(bundleDirectory, { recursive: true });
  writeFileSync(bodyFile, '{"message":"discard me"}');
  const synchronizer = new RawTraceSynchronizer({
    enqueueUpdate: async () => ({
      accepted: false,
      degraded: false,
      reason: "record_dropped"
    }),
    getConfig: createConfig,
    spoolDirectory
  });
  const request = Readable.from([JSON.stringify({
    parts: [{
      contentType: "application/json",
      filePath: bodyFile,
      originalBytes: 24,
      partType: "upstream_request"
    }],
    requestId: "core-bundle-terminal-drop",
    turnKey: "terminally-dropped-request"
  })]);
  request.method = "POST";
  request.headers = { [rawTraceSyncHeader]: synchronizer.token };
  const result = {};
  const response = {
    end(body) {
      result.body = JSON.parse(body);
    },
    writeHead(statusCode) {
      result.statusCode = statusCode;
    }
  };

  try {
    await synchronizer.handle(request, response);
    assert.equal(result.statusCode, 202);
    assert.equal(result.body.durable, true);
    await waitFor(() => readdirSync(path.join(spoolDirectory, ".llmr-inbox")).length === 0);
    assert.equal(existsSync(bundleDirectory), false);
  } finally {
    await synchronizer.stop();
    rmSync(dir, { force: true, recursive: true });
  }
});

test("raw trace startup replay outlives producer retries and applies a pending bundle later", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-replay-test-"));
  const spoolDirectory = path.join(dir, "spool");
  const bundleDirectory = path.join(spoolDirectory, "producer-bundle");
  const bodyFile = path.join(bundleDirectory, "upstream_request.json");
  mkdirSync(bundleDirectory, { recursive: true });
  writeFileSync(bodyFile, '{"message":"replay me"}');
  writeFileSync(path.join(bundleDirectory, "manifest.json"), JSON.stringify({
    parts: [{
      contentType: "application/json",
      filePath: bodyFile,
      originalBytes: 23,
      partType: "upstream_request"
    }],
    requestId: "core-bundle-replay",
    turnKey: "logical-replay-request",
    uploadedAt: new Date().toISOString()
  }));
  let attempts = 0;
  const synchronizer = new RawTraceSynchronizer({
    enqueueUpdate: async (_update, files) => {
      attempts += 1;
      if (attempts === 1) {
        return { accepted: false, degraded: false, reason: "record_pending" };
      }
      rmSync(files.cleanupDirectory, { force: true, recursive: true });
      return { accepted: true, degraded: false };
    },
    getConfig: createConfig,
    replayIntervalMs: 10,
    retryCooldownMs: 10,
    spoolDirectory
  });

  try {
    await synchronizer.start();
    await waitFor(() => attempts >= 2 &&
      readdirSync(path.join(spoolDirectory, ".llmr-inbox")).length === 0);
    assert.equal(existsSync(bundleDirectory), false);
  } finally {
    await synchronizer.stop();
    rmSync(dir, { force: true, recursive: true });
  }
});

test("raw trace replay recovers an inbox bundle after the accepting process crashes", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-crash-replay-test-"));
  const spoolDirectory = path.join(dir, "spool");
  const bundleDirectory = path.join(spoolDirectory, "producer-bundle");
  const bodyFile = path.join(bundleDirectory, "upstream_request.json");
  mkdirSync(bundleDirectory, { recursive: true });
  writeFileSync(bodyFile, '{"message":"survive ack"}');
  const first = new RawTraceSynchronizer({
    enqueueUpdate: async () => ({ accepted: true, degraded: false }),
    getConfig: createConfig,
    spoolDirectory
  });
  const request = Readable.from([JSON.stringify({
    parts: [{ filePath: bodyFile, originalBytes: 25, partType: "upstream_request" }],
    requestId: "core-bundle-crash",
    turnKey: "logical-crash-request"
  })]);
  request.method = "POST";
  request.headers = { [rawTraceSyncHeader]: first.token };
  const response = { end() {}, writeHead() {} };

  try {
    await first.handle(request, response);
    const inbox = path.join(spoolDirectory, ".llmr-inbox");
    await waitFor(() => readdirSync(inbox).length === 1);
    await first.stop();

    let replayed = 0;
    const second = new RawTraceSynchronizer({
      enqueueUpdate: async (_update, files) => {
        replayed += 1;
        rmSync(files.cleanupDirectory, { force: true, recursive: true });
        return { accepted: true, degraded: false };
      },
      getConfig: createConfig,
      replayIntervalMs: 10,
      retryCooldownMs: 10,
      spoolDirectory
    });
    await second.start();
    await waitFor(() => replayed === 1 && readdirSync(inbox).length === 0);
    await second.stop();
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});

test("raw trace durable ACK waits for every part fsync and refuses ACK when fsync fails", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-fsync-test-"));
  const spoolDirectory = path.join(dir, "spool");
  try {
    for (const shouldFail of [false, true]) {
      const bundleDirectory = path.join(spoolDirectory, `bundle-${shouldFail}`);
      const bodyFile = path.join(bundleDirectory, "upstream_request.json");
      mkdirSync(bundleDirectory, { recursive: true });
      writeFileSync(bodyFile, '{"message":"fsync me"}');
      let partSynced = false;
      let responseObservedSync = false;
      const synchronizer = new RawTraceSynchronizer({
        enqueueUpdate: async () => ({ accepted: false, degraded: false, reason: "record_dropped" }),
        getConfig: createConfig,
        spoolDirectory,
        syncPartFile: async () => {
          partSynced = true;
          if (shouldFail) throw new Error("injected fsync failure");
        }
      });
      const result = await sendRawTrace(synchronizer, {
        parts: [{
          filePath: bodyFile,
          partType: "upstream_request",
          storedBytes: Buffer.byteLength('{"message":"fsync me"}')
        }],
        requestId: `fsync-bundle-${shouldFail}`,
        turnKey: `fsync-request-${shouldFail}`
      }, () => {
        responseObservedSync = partSynced;
      });
      assert.equal(partSynced, true);
      assert.equal(responseObservedSync, true);
      assert.equal(result.statusCode, shouldFail ? 503 : 202);
      assert.equal(result.body.durable, shouldFail ? undefined : true);
      await synchronizer.stop();
    }
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});

test("raw trace flushes a bundle's part files together", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-parallel-fsync-test-"));
  const spoolDirectory = path.join(dir, "spool");
  const bundleDirectory = path.join(spoolDirectory, "bundle");
  mkdirSync(bundleDirectory, { recursive: true });
  const parts = ["client_request_metadata", "upstream_request", "upstream_response"].map((partType) => {
    const filePath = path.join(bundleDirectory, `${partType}.json`);
    writeFileSync(filePath, "{}");
    return { filePath, partType, storedBytes: 2 };
  });
  let calls = 0;
  let open = 0;
  let mostOpenAtOnce = 0;
  let releaseAll;
  const allOpen = new Promise((resolve) => {
    releaseAll = resolve;
  });
  const synchronizer = new RawTraceSynchronizer({
    enqueueUpdate: async () => ({ accepted: false, degraded: false, reason: "record_dropped" }),
    getConfig: createConfig,
    spoolDirectory,
    syncPartFile: async () => {
      calls += 1;
      open += 1;
      mostOpenAtOnce = Math.max(mostOpenAtOnce, open);
      if (open === parts.length) releaseAll();
      // Each part is stat-ed before its flush, so a flush held for one tick can end before the last one starts.
      let fallback;
      await Promise.race([allOpen, new Promise((resolve) => {
        fallback = setTimeout(resolve, 2_000);
      })]);
      clearTimeout(fallback);
      open -= 1;
    }
  });
  try {
    const result = await sendRawTrace(synchronizer, {
      parts,
      requestId: "parallel-fsync-bundle",
      turnKey: "parallel-fsync-request"
    });
    assert.equal(result.statusCode, 202);
    assert.equal(calls, 3);
    assert.equal(mostOpenAtOnce, 3);
  } finally {
    await synchronizer.stop();
    rmSync(dir, { force: true, recursive: true });
  }
});

test("raw trace refuses a bundle only after every part's flush has ended", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-settled-fsync-test-"));
  const spoolDirectory = path.join(dir, "spool");
  const bundleDirectory = path.join(spoolDirectory, "bundle");
  mkdirSync(bundleDirectory, { recursive: true });
  const parts = ["upstream_request", "upstream_response"].map((partType) => {
    const filePath = path.join(bundleDirectory, `${partType}.json`);
    writeFileSync(filePath, "{}");
    return { filePath, partType, storedBytes: 2 };
  });
  let slowFlushOpen = false;
  let releaseSlowFlush;
  const failed = new Promise((resolve) => {
    releaseSlowFlush = resolve;
  });
  const synchronizer = new RawTraceSynchronizer({
    enqueueUpdate: async () => ({ accepted: false, degraded: false, reason: "record_dropped" }),
    getConfig: createConfig,
    spoolDirectory,
    syncPartFile: async (filePath) => {
      if (filePath.endsWith("upstream_response.json")) {
        setImmediate(releaseSlowFlush);
        throw new Error("fsync failed in fixture");
      }
      slowFlushOpen = true;
      await failed;
      // Longer than the refusal takes, so a refusal that does not wait finds this flush open.
      await new Promise((resolve) => setTimeout(resolve, 100));
      slowFlushOpen = false;
    }
  });
  const warn = console.warn;
  console.warn = () => {};
  try {
    const result = await sendRawTrace(synchronizer, {
      parts,
      requestId: "settled-fsync-bundle",
      turnKey: "settled-fsync-request"
    });
    assert.equal(result.statusCode, 503);
    assert.equal(slowFlushOpen, false);
  } finally {
    console.warn = warn;
    await synchronizer.stop();
    rmSync(dir, { force: true, recursive: true });
  }
});

test("raw trace publishes a fully durable staging directory atomically", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-atomic-publish-test-"));
  const spoolDirectory = path.join(dir, "spool");
  const bundleDirectory = path.join(spoolDirectory, "bundle");
  const bodyFile = path.join(bundleDirectory, "upstream_request.json");
  mkdirSync(bundleDirectory, { recursive: true });
  writeFileSync(bodyFile, '{"message":"atomic"}');
  let releaseSync;
  const syncGate = new Promise((resolve) => {
    releaseSync = resolve;
  });
  let syncing = false;
  const synchronizer = new RawTraceSynchronizer({
    enqueueUpdate: async () => ({ accepted: false, degraded: false, reason: "record_pending" }),
    getConfig: createConfig,
    spoolDirectory,
    syncPartFile: async () => {
      syncing = true;
      await syncGate;
    }
  });
  try {
    const upload = sendRawTrace(synchronizer, {
      parts: [{ filePath: bodyFile, partType: "upstream_request" }],
      requestId: "atomic-publish-bundle",
      turnKey: "atomic-publish-request"
    });
    await waitFor(() => syncing);
    assert.equal(readdirSync(path.join(spoolDirectory, ".llmr-inbox")).length, 0);
    assert.equal(readdirSync(path.join(spoolDirectory, ".llmr-staging")).length, 1);
    releaseSync();
    const result = await upload;
    assert.equal(result.statusCode, 202);
    const published = readdirSync(path.join(spoolDirectory, ".llmr-inbox"));
    assert.equal(published.length, 1);
    assert.equal(existsSync(path.join(spoolDirectory, ".llmr-inbox", published[0], ".llmr-delivery.json")), true);
    assert.equal(readdirSync(path.join(spoolDirectory, ".llmr-staging")).length, 0);
  } finally {
    releaseSync?.();
    await synchronizer.stop();
    rmSync(dir, { force: true, recursive: true });
  }
});

test("raw trace startup does not wait for backlog delivery", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-background-replay-test-"));
  const spoolDirectory = path.join(dir, "spool");
  const inboxDirectory = path.join(spoolDirectory, ".llmr-inbox");
  const bundleDirectory = path.join(inboxDirectory, "backlog");
  const bodyFile = path.join(bundleDirectory, "upstream_request.json");
  mkdirSync(bundleDirectory, { recursive: true });
  writeFileSync(bodyFile, '{"message":"backlog"}');
  writeFileSync(path.join(bundleDirectory, "manifest.json"), JSON.stringify({
    parts: [{ filePath: bodyFile, partType: "upstream_request" }],
    requestId: "background-replay-bundle",
    turnKey: "background-replay-request"
  }));
  let releaseDelivery;
  const deliveryGate = new Promise((resolve) => {
    releaseDelivery = resolve;
  });
  let deliveryStarted = false;
  const synchronizer = new RawTraceSynchronizer({
    enqueueUpdate: async () => {
      deliveryStarted = true;
      await deliveryGate;
      return { accepted: false, degraded: false, reason: "record_pending" };
    },
    getConfig: createConfig,
    replayIntervalMs: 60_000,
    spoolDirectory
  });
  try {
    await synchronizer.start();
    await waitFor(() => deliveryStarted);
    assert.equal(deliveryStarted, true);
  } finally {
    releaseDelivery?.();
    await synchronizer.stop();
    rmSync(dir, { force: true, recursive: true });
  }
});

test("raw trace inbox and dead letters stay within configured capacity", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-capacity-test-"));
  const spoolDirectory = path.join(dir, "spool");
  const synchronizer = new RawTraceSynchronizer({
    deadLetterMaxBundles: 1,
    deadLetterMaxBytes: 1024 * 1024,
    enqueueUpdate: async () => ({ accepted: false, degraded: false, reason: "record_pending" }),
    getConfig: createConfig,
    inboxMaxBundles: 1,
    inboxMaxBytes: 1024 * 1024,
    spoolDirectory
  });
  try {
    for (let index = 1; index <= 3; index += 1) {
      const bundleDirectory = path.join(spoolDirectory, `bundle-${index}`);
      const bodyFile = path.join(bundleDirectory, "upstream_request.json");
      mkdirSync(bundleDirectory, { recursive: true });
      writeFileSync(bodyFile, JSON.stringify({ index }));
      await sendRawTrace(synchronizer, {
        parts: [{ filePath: bodyFile, partType: "upstream_request" }],
        requestId: `capacity-bundle-${index}`,
        turnKey: `capacity-request-${index}`
      });
      await synchronizer.stop();
    }
    assert.equal(readdirSync(path.join(spoolDirectory, ".llmr-inbox")).length, 1);
    assert.equal(readdirSync(path.join(spoolDirectory, ".llmr-dead-letter")).length, 1);
  } finally {
    await synchronizer.stop();
    rmSync(dir, { force: true, recursive: true });
  }
});

test("raw trace isolates incomplete source bundles under the same bounded retention", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-incomplete-source-test-"));
  const spoolDirectory = path.join(dir, "spool");
  for (let index = 0; index < 3; index += 1) {
    const bundleDirectory = path.join(spoolDirectory, `incomplete-${index}`);
    mkdirSync(bundleDirectory, { recursive: true });
    writeFileSync(path.join(bundleDirectory, "orphaned.part"), "x".repeat(128));
    if (index === 1) writeFileSync(path.join(bundleDirectory, "manifest.json"), "{broken-json");
  }
  await new Promise((resolve) => setTimeout(resolve, 5));
  const synchronizer = new RawTraceSynchronizer({
    deadLetterMaxBundles: 1,
    deadLetterMaxBytes: 1024 * 1024,
    getConfig: createConfig,
    inboxMaxBundles: 1,
    inboxMaxBytes: 1024 * 1024,
    replayIntervalMs: 5,
    sourceBundleGraceMs: 1,
    sourceScanIntervalMs: 1,
    spoolDirectory
  });
  try {
    await synchronizer.start();
    await waitFor(() => readdirSync(spoolDirectory)
      .filter((name) => ![".llmr-inbox", ".llmr-dead-letter", ".llmr-staging"].includes(name))
      .length === 0);
    const sourceEntries = readdirSync(spoolDirectory)
      .filter((name) => ![".llmr-inbox", ".llmr-dead-letter", ".llmr-staging"].includes(name));
    assert.deepEqual(sourceEntries, []);
    assert.equal(readdirSync(path.join(spoolDirectory, ".llmr-inbox")).length, 0);
    await waitFor(() => readdirSync(path.join(spoolDirectory, ".llmr-dead-letter")).length === 1);
    assert.equal(readdirSync(path.join(spoolDirectory, ".llmr-dead-letter")).length, 1);
  } finally {
    await synchronizer.stop();
    rmSync(dir, { force: true, recursive: true });
  }
});

test("raw trace keeps an over-capacity streaming source while its files are active", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-active-source-test-"));
  const spoolDirectory = path.join(dir, "spool");
  const bundleDirectory = path.join(spoolDirectory, "active-stream");
  const bodyFile = path.join(bundleDirectory, "upstream_response.sse");
  mkdirSync(bundleDirectory, { recursive: true });
  writeFileSync(bodyFile, "data: start\n\n");
  const graceMs = 60_000;
  let clock = Date.now();
  let clockReads = 0;
  const synchronizer = new RawTraceSynchronizer({
    getConfig: createConfig,
    inboxMaxBytes: 1,
    now: () => {
      clockReads += 1;
      return clock;
    },
    replayIntervalMs: 5,
    sourceBundleGraceMs: graceMs,
    sourceScanIntervalMs: 5,
    spoolDirectory
  });
  // A scan reads the clock once to observe the source and once to judge it, so three reads span one whole scan.
  const nextScan = async () => {
    const reads = clockReads;
    await waitFor(() => clockReads >= reads + 3);
  };
  try {
    await synchronizer.start();
    await nextScan();
    for (let index = 0; index < 4; index += 1) {
      // Half a grace: the first sighting dates activity to the file's time, just before the frozen clock.
      clock += graceMs / 2;
      appendFileSync(bodyFile, `data: ${index}\n\n`);
      await nextScan();
      assert.equal(existsSync(bundleDirectory), true, `append ${index} kept the source`);
    }
    clock += graceMs;
    await waitFor(() => !existsSync(bundleDirectory));
    assert.equal(readdirSync(path.join(spoolDirectory, ".llmr-dead-letter")).length, 1);
  } finally {
    await synchronizer.stop();
    rmSync(dir, { force: true, recursive: true });
  }
});

test("a source already quiet for a full grace when first seen is moved on the first scan", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-quiet-source-test-"));
  const spoolDirectory = path.join(dir, "spool");
  const bundleDirectory = path.join(spoolDirectory, "quiet-stream");
  mkdirSync(bundleDirectory, { recursive: true });
  writeFileSync(path.join(bundleDirectory, "upstream_response.sse"), "data: start\n\n");
  const graceMs = 60_000;
  const synchronizer = new RawTraceSynchronizer({
    getConfig: createConfig,
    inboxMaxBytes: 1,
    now: () => Date.now() + 2 * graceMs,
    replayIntervalMs: 5,
    sourceBundleGraceMs: graceMs,
    sourceScanIntervalMs: 5,
    spoolDirectory
  });
  try {
    await synchronizer.start();
    await waitFor(() => !existsSync(bundleDirectory));
    assert.equal(readdirSync(path.join(spoolDirectory, ".llmr-dead-letter")).length, 1);
  } finally {
    await synchronizer.stop();
    rmSync(dir, { force: true, recursive: true });
  }
});

test("a bundle moved to the dead letters with no manifest is reported with its name", async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-dead-letter-warning-test-"));
  const spoolDirectory = path.join(dir, "spool");
  const bundleDirectory = path.join(spoolDirectory, "quiet-stream");
  mkdirSync(bundleDirectory, { recursive: true });
  writeFileSync(path.join(bundleDirectory, "upstream_response.sse"), "data: start\n\n");
  const graceMs = 60_000;
  const warn = t.mock.method(console, "warn", () => undefined);
  const synchronizer = new RawTraceSynchronizer({
    getConfig: createConfig,
    now: () => Date.now() + 2 * graceMs,
    replayIntervalMs: 5,
    sourceBundleGraceMs: graceMs,
    sourceScanIntervalMs: 5,
    spoolDirectory
  });
  try {
    await synchronizer.start();
    const pattern = /Moved the unfinished raw trace quiet-stream to the dead letters \(incomplete_source\), so its Logs row and usage event are not recorded/;
    const reported = () => warn.mock.calls.filter((call) => pattern.test(call.arguments.join(" "))).length;
    // The move syncs both directories after the rename, so the warning comes after the directory is gone.
    await waitFor(() => !existsSync(bundleDirectory) && reported() > 0);
    assert.equal(readdirSync(path.join(spoolDirectory, ".llmr-dead-letter")).length, 1);
    assert.equal(reported(), 1);
  } finally {
    await synchronizer.stop();
    rmSync(dir, { force: true, recursive: true });
  }
});

test("raw trace ACK measures only the newly admitted bundle after startup indexing", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-incremental-capacity-test-"));
  const spoolDirectory = path.join(dir, "spool");
  const inboxDirectory = path.join(spoolDirectory, ".llmr-inbox");
  mkdirSync(inboxDirectory, { recursive: true });
  for (let index = 0; index < 40; index += 1) {
    const bundleDirectory = path.join(inboxDirectory, `backlog-${index}`);
    const metadataFile = path.join(bundleDirectory, "upstream_response_metadata.json");
    mkdirSync(bundleDirectory, { recursive: true });
    writeFileSync(metadataFile, JSON.stringify({ statusCode: 200 }));
    writeFileSync(path.join(bundleDirectory, "manifest.json"), JSON.stringify({
      parts: [{ filePath: metadataFile, partType: "upstream_response_metadata" }],
      requestId: `backlog-bundle-${index}`,
      turnKey: `backlog-request-${index}`
    }));
  }
  const measuredDirectories = [];
  const synchronizer = new RawTraceSynchronizer({
    enqueueUpdate: async () => ({ accepted: false, degraded: false, reason: "record_pending" }),
    getConfig: createConfig,
    measureDirectorySize: async (directory) => {
      measuredDirectories.push(directory);
      return 1;
    },
    replayIntervalMs: 60_000,
    spoolDirectory
  });
  try {
    await synchronizer.start();
    await waitFor(() => measuredDirectories.length === 40);
    assert.equal(measuredDirectories.length, 40);
    measuredDirectories.length = 0;

    const producerDirectory = path.join(spoolDirectory, "new-producer-bundle");
    const bodyFile = path.join(producerDirectory, "upstream_request.json");
    mkdirSync(producerDirectory, { recursive: true });
    writeFileSync(bodyFile, '{"message":"incremental"}');
    let result;
    const deadline = Date.now() + 10_000;
    do {
      result = await sendRawTrace(synchronizer, {
        parts: [{ filePath: bodyFile, partType: "upstream_request" }],
        requestId: "incremental-capacity-bundle",
        turnKey: "incremental-capacity-request"
      });
      if (result.statusCode !== 503) break;
      assert.equal(result.body.reason, "initializing");
      await new Promise((resolve) => setTimeout(resolve, 5));
    } while (Date.now() < deadline);
    assert.equal(result.statusCode, 202);
    assert.equal(measuredDirectories.length, 1);
    assert.equal(measuredDirectories[0].includes("new-producer-bundle"), false);
  } finally {
    await synchronizer.stop();
    rmSync(dir, { force: true, recursive: true });
  }
});

test("raw trace ACK indexes the admitted bundle before a queued replay pass can re-read it", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-admit-lock-test-"));
  const spoolDirectory = path.join(dir, "spool");
  const measuredDirectories = [];
  let syncing = false;
  let releaseSync = () => {};
  const syncGate = new Promise((resolve) => { releaseSync = resolve; });
  const synchronizer = new RawTraceSynchronizer({
    enqueueUpdate: async () => ({ accepted: false, degraded: false, reason: "record_pending" }),
    getConfig: createConfig,
    measureDirectorySize: async (directory) => {
      measuredDirectories.push(directory);
      return 1;
    },
    replayIntervalMs: 5,
    spoolDirectory,
    syncPartFile: async () => {
      syncing = true;
      await syncGate;
    }
  });
  try {
    await synchronizer.start();
    const producerDirectory = path.join(spoolDirectory, "gated-producer-bundle");
    const bodyFile = path.join(producerDirectory, "upstream_request.json");
    mkdirSync(producerDirectory, { recursive: true });
    writeFileSync(bodyFile, '{"message":"gated"}');
    const manifest = {
      parts: [{ filePath: bodyFile, partType: "upstream_request" }],
      requestId: "gated-admission-bundle",
      turnKey: "gated-admission-request"
    };
    let admission;
    while (!admission) {
      let resolved;
      const attempt = sendRawTrace(synchronizer, manifest).then((result) => { resolved = result; return result; });
      await waitFor(() => syncing || resolved !== undefined);
      if (syncing) {
        admission = attempt;
        break;
      }
      assert.equal(resolved.body.reason, "initializing");
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    // Replay passes now queue behind the held storage lock; the admission must
    // leave the bundle indexed before any of them can read the inbox.
    await new Promise((resolve) => setTimeout(resolve, 30));
    releaseSync();
    const result = await admission;
    assert.equal(result.statusCode, 202);
    await waitFor(() => measuredDirectories.length >= 1);
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.equal(measuredDirectories.filter((directory) => directory.includes(".llmr-inbox")).length, 1);
  } finally {
    releaseSync();
    await synchronizer.stop();
    rmSync(dir, { force: true, recursive: true });
  }
});

test("raw trace moves permanently pending bundles to bounded dead letter after max attempts", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-max-attempt-test-"));
  const spoolDirectory = path.join(dir, "spool");
  const bundleDirectory = path.join(spoolDirectory, "pending-bundle");
  const bodyFile = path.join(bundleDirectory, "upstream_request.json");
  mkdirSync(bundleDirectory, { recursive: true });
  writeFileSync(bodyFile, '{"message":"pending"}');
  writeFileSync(path.join(bundleDirectory, "manifest.json"), JSON.stringify({
    parts: [{ filePath: bodyFile, partType: "upstream_request" }],
    requestId: "max-attempt-bundle",
    turnKey: "max-attempt-request"
  }));
  let attempts = 0;
  const synchronizer = new RawTraceSynchronizer({
    bundleMaxAttempts: 1,
    enqueueUpdate: async () => {
      attempts += 1;
      return { accepted: false, degraded: false, reason: "record_pending" };
    },
    getConfig: createConfig,
    replayIntervalMs: 10,
    retryCooldownMs: 10,
    spoolDirectory
  });
  try {
    await synchronizer.start();
    await waitFor(() => readdirSync(path.join(spoolDirectory, ".llmr-dead-letter")).length === 1);
    assert.equal(attempts, 1);
    assert.equal(readdirSync(path.join(spoolDirectory, ".llmr-inbox")).length, 0);
  } finally {
    await synchronizer.stop();
    rmSync(dir, { force: true, recursive: true });
  }
});

test("raw trace persists the delivery budget across record-pending retries", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-pending-backoff-test-"));
  const spoolDirectory = path.join(dir, "spool");
  const bundleDirectory = path.join(spoolDirectory, "pending-backoff-bundle");
  const bodyFile = path.join(bundleDirectory, "upstream_request.json");
  mkdirSync(bundleDirectory, { recursive: true });
  writeFileSync(bodyFile, '{"message":"pending"}');
  let attempts = 0;
  const synchronizer = new RawTraceSynchronizer({
    bundleMaxAttempts: 100,
    enqueueUpdate: async () => {
      attempts += 1;
      return { accepted: false, degraded: false, reason: "record_pending" };
    },
    getConfig: createConfig,
    pendingRetryMaxMs: 1_000,
    replayIntervalMs: 5,
    retryCooldownMs: 15,
    spoolDirectory
  });
  try {
    const result = await sendRawTrace(synchronizer, {
      parts: [{ filePath: bodyFile, partType: "upstream_request" }],
      requestId: "pending-backoff-bundle-id",
      turnKey: "pending-backoff-request"
    });
    assert.equal(result.statusCode, 202);
    await synchronizer.start();
    await waitFor(() => attempts >= 1);
    const inboxDirectory = path.join(spoolDirectory, ".llmr-inbox");
    const storedDirectory = path.join(inboxDirectory, readdirSync(inboxDirectory)[0]);
    const deliveryFile = path.join(storedDirectory, ".llmr-delivery.json");
    await waitFor(() => JSON.parse(readFileSync(deliveryFile, "utf8")).lastError === "record_pending");

    await waitFor(() => attempts >= 2);
    // A retry reserves its budget before enqueue. Drain that work before
    // comparing durable reservations with completed enqueue calls.
    await synchronizer.stop();
    assert.equal(JSON.parse(readFileSync(deliveryFile, "utf8")).attempts, attempts);
  } finally {
    await synchronizer.stop();
    rmSync(dir, { force: true, recursive: true });
  }
});

test("raw trace does not start a second attempt on a bundle while one is still running", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-overlap-test-"));
  const spoolDirectory = path.join(dir, "spool");
  const bundleDirectory = path.join(spoolDirectory, "overlap-bundle");
  const bodyFile = path.join(bundleDirectory, "upstream_request.json");
  mkdirSync(bundleDirectory, { recursive: true });
  writeFileSync(bodyFile, '{"message":"overlap"}');
  let attempts = 0;
  let releaseFirstAttempt;
  const firstAttemptHeld = new Promise((resolve) => {
    releaseFirstAttempt = resolve;
  });
  const synchronizer = new RawTraceSynchronizer({
    bundleMaxAttempts: 100,
    enqueueUpdate: async () => {
      attempts += 1;
      if (attempts === 1) await firstAttemptHeld;
      return { accepted: false, degraded: false, reason: "record_pending" };
    },
    getConfig: createConfig,
    pendingRetryMaxMs: 10,
    replayIntervalMs: 2,
    retryCooldownMs: 5,
    spoolDirectory
  });
  try {
    const result = await sendRawTrace(synchronizer, {
      parts: [{ filePath: bodyFile, partType: "upstream_request" }],
      requestId: "overlap-bundle-id",
      turnKey: "overlap-request"
    });
    assert.equal(result.statusCode, 202);
    await synchronizer.start();
    await waitFor(() => attempts === 1);
    await new Promise((resolve) => setTimeout(resolve, 80));
    assert.equal(attempts, 1);

    releaseFirstAttempt();
    await waitFor(() => attempts >= 2);
    await synchronizer.stop();
    const inboxDirectory = path.join(spoolDirectory, ".llmr-inbox");
    const deliveryFile = path.join(inboxDirectory, readdirSync(inboxDirectory)[0], ".llmr-delivery.json");
    assert.equal(JSON.parse(readFileSync(deliveryFile, "utf8")).attempts, attempts);
  } finally {
    releaseFirstAttempt();
    await synchronizer.stop();
    rmSync(dir, { force: true, recursive: true });
  }
});

test("raw trace replay rotates through a bounded number of bundles per pass", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-replay-budget-test-"));
  const spoolDirectory = path.join(dir, "spool");
  const inboxDirectory = path.join(spoolDirectory, ".llmr-inbox");
  mkdirSync(inboxDirectory, { recursive: true });
  for (let index = 0; index < 5; index += 1) {
    const bundleDirectory = path.join(inboxDirectory, `budget-${index}`);
    const bodyFile = path.join(bundleDirectory, "upstream_request.json");
    mkdirSync(bundleDirectory, { recursive: true });
    writeFileSync(bodyFile, JSON.stringify({ index }));
    writeFileSync(path.join(bundleDirectory, "manifest.json"), JSON.stringify({
      parts: [{ filePath: bodyFile, partType: "upstream_request" }],
      requestId: `budget-bundle-${index}`,
      turnKey: `budget-request-${index}`
    }));
  }
  const attemptedBundleIds = [];
  const synchronizer = new RawTraceSynchronizer({
    bundleMaxAttempts: 100,
    enqueueUpdate: async (update) => {
      attemptedBundleIds.push(update.bundleId);
      return { accepted: false, degraded: false, reason: "record_pending" };
    },
    getConfig: createConfig,
    replayIntervalMs: 60_000,
    replayMaxBundlesPerPass: 2,
    replayTimeBudgetMs: 60_000,
    retryCooldownMs: 60_000,
    spoolDirectory
  });
  try {
    // Stop drains the startup pass. Restart the same synchronizer to exercise
    // the next pass without racing a 50ms interval under parallel test load.
    for (const expected of [2, 4, 5]) {
      await synchronizer.start();
      try {
        await waitFor(() => attemptedBundleIds.length >= expected);
      } catch (error) {
        throw new Error(`${error.message} ${attemptedBundleIds.length} of ${expected} bundles attempted.`, { cause: error });
      }
      await synchronizer.stop();
      assert.equal(attemptedBundleIds.length, expected);
    }
    assert.equal(new Set(attemptedBundleIds).size, 5);
  } finally {
    await synchronizer.stop();
    rmSync(dir, { force: true, recursive: true });
  }
});

test("raw trace replay stops when its time budget is exhausted", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-replay-time-budget-test-"));
  const spoolDirectory = path.join(dir, "spool");
  const inboxDirectory = path.join(spoolDirectory, ".llmr-inbox");
  mkdirSync(inboxDirectory, { recursive: true });
  for (let index = 0; index < 3; index += 1) {
    const bundleDirectory = path.join(inboxDirectory, `timed-${index}`);
    const bodyFile = path.join(bundleDirectory, "upstream_request.json");
    mkdirSync(bundleDirectory, { recursive: true });
    writeFileSync(bodyFile, JSON.stringify({ index }));
    writeFileSync(path.join(bundleDirectory, "manifest.json"), JSON.stringify({
      parts: [{ filePath: bodyFile, partType: "upstream_request" }],
      requestId: `timed-bundle-${index}`,
      turnKey: `timed-request-${index}`
    }));
  }
  let attempts = 0;
  const synchronizer = new RawTraceSynchronizer({
    bundleMaxAttempts: 100,
    enqueueUpdate: async () => {
      attempts += 1;
      await new Promise((resolve) => setTimeout(resolve, 20));
      return { accepted: false, degraded: false, reason: "record_pending" };
    },
    getConfig: createConfig,
    replayIntervalMs: 200,
    replayMaxBundlesPerPass: 100,
    replayTimeBudgetMs: 5,
    retryCooldownMs: 60_000,
    spoolDirectory
  });
  try {
    await synchronizer.start();
    await waitFor(() => attempts >= 1);
    await synchronizer.stop();
    assert.equal(attempts, 1);
  } finally {
    await synchronizer.stop();
    rmSync(dir, { force: true, recursive: true });
  }
});

test("raw trace replay isolates a failing bundle and continues with later bundles", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-isolated-replay-test-"));
  const spoolDirectory = path.join(dir, "spool");
  const writeBundle = (name) => {
    const bundleDirectory = path.join(spoolDirectory, `${name}-bundle`);
    const bodyFile = path.join(bundleDirectory, "upstream_request.json");
    mkdirSync(bundleDirectory, { recursive: true });
    writeFileSync(bodyFile, JSON.stringify({ name }));
    writeFileSync(path.join(bundleDirectory, "manifest.json"), JSON.stringify({
      parts: [{ filePath: bodyFile, partType: "upstream_request" }],
      requestId: `${name}-bundle-id`,
      turnKey: `${name}-request`
    }));
  };
  const attempted = [];
  const createSynchronizer = () => new RawTraceSynchronizer({
    enqueueUpdate: async (update, files) => {
      attempted.push(update.bundleId);
      if (update.bundleId === "bad-bundle-id") throw new Error("permanent bad bundle");
      rmSync(files.cleanupDirectory, { force: true, recursive: true });
      return { accepted: true, degraded: false };
    },
    getConfig: createConfig,
    replayIntervalMs: 10_000,
    // The default 25 ms budget can end the pass after the failing bundle, and the next is 10 s away.
    replayTimeBudgetMs: 60_000,
    spoolDirectory
  });
  // A pass visits the inbox oldest first, so the failing bundle is accepted by an earlier run.
  const first = createSynchronizer();
  const second = createSynchronizer();
  try {
    writeBundle("bad");
    await first.start();
    await waitFor(() => attempted.length === 1);
    await first.stop();
    writeBundle("good");
    await second.start();
    await waitFor(() => attempted.includes("good-bundle-id"));
    assert.deepEqual(attempted, ["bad-bundle-id", "bad-bundle-id", "good-bundle-id"]);
    assert.equal(readdirSync(path.join(spoolDirectory, ".llmr-inbox")).length, 1);
  } finally {
    await first.stop();
    await second.stop();
    rmSync(dir, { force: true, recursive: true });
  }
});

test("fallback raw bundles keep unique bundle ids while sharing the logical request", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-fallback-id-test-"));
  const spoolDirectory = path.join(dir, "spool");
  try {
    const bundles = [];
    for (const attempt of [1, 2]) {
      const bundleDirectory = path.join(spoolDirectory, `bundle-${attempt}`);
      const clientMetadata = path.join(bundleDirectory, "client_request_metadata.json");
      const responseMetadata = path.join(bundleDirectory, "upstream_response_metadata.json");
      mkdirSync(bundleDirectory, { recursive: true });
      writeFileSync(clientMetadata, JSON.stringify({ headers: { "x-llmr-route-attempt": String(attempt) } }));
      writeFileSync(responseMetadata, JSON.stringify({ statusCode: attempt === 1 ? 500 : 200 }));
      bundles.push(await readRawTraceRequestLogBundle({
        parts: [
          { filePath: clientMetadata, partType: "client_request_metadata" },
          { filePath: responseMetadata, partType: "upstream_response_metadata" }
        ],
        requestId: `core-bundle-${attempt}`,
        turnKey: "shared-logical-request"
      }, spoolDirectory));
    }

    assert.deepEqual(bundles.map((bundle) => ({
      attempt: bundle.update.attempt,
      bundleId: bundle.update.bundleId,
      requestId: bundle.update.requestId
    })), [
      { attempt: 1, bundleId: "core-bundle-1", requestId: "shared-logical-request" },
      { attempt: 2, bundleId: "core-bundle-2", requestId: "shared-logical-request" }
    ]);
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});

// A real directory handle cannot drive these cases: on Linux and macOS the
// fsync either succeeds or fails with a code that depends on the filesystem
// under the temp directory, and on Windows it always fails. The predicate is
// the only place where the platform-independent contract can be pinned down.
test("raw trace tolerates every directory fsync rejection a platform may return", () => {
  // Node rejects fsync on a directory handle with EPERM on Windows
  // (errno -4048, verified on Node 24.14.1 win32) and with EINVAL, ENOTSUP or
  // EISDIR across POSIX filesystems. Flushing a directory is a best-effort
  // barrier, so none of these may fail the spool.
  for (const code of ["EINVAL", "EISDIR", "ENOTSUP", "EPERM"]) {
    assert.equal(
      isToleratedDirectorySyncErrorForTest(directorySyncError(code)),
      true,
      `expected a directory fsync ${code} to be tolerated`
    );
  }
});

test("raw trace still propagates real storage failures from a directory fsync", () => {
  // The tolerated set must stay a set. If it ever degrades into a blanket
  // catch, an unwritable or failing spool would be acknowledged as durable.
  for (const code of ["EACCES", "EIO", "ENOSPC", "EROFS", "EBADF", "EMFILE"]) {
    assert.equal(
      isToleratedDirectorySyncErrorForTest(directorySyncError(code)),
      false,
      `expected a directory fsync ${code} to keep propagating`
    );
  }
  assert.equal(isToleratedDirectorySyncErrorForTest(new Error("fsync failed")), false);
  assert.equal(isToleratedDirectorySyncErrorForTest(directorySyncError("")), false);
  assert.equal(isToleratedDirectorySyncErrorForTest(undefined), false);
});

function directorySyncError(code) {
  // Shaped like the rejection Node produces for fsync on a directory handle,
  // e.g. "EPERM: operation not permitted, fsync" on Windows.
  const error = new Error(`${code}: directory fsync rejected, fsync`);
  error.code = code;
  error.syscall = "fsync";
  return error;
}

test("#1867 source sweep and upload share one durable bundle adoption", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-adoption-race-"));
  const spoolDirectory = path.join(dir, "spool");
  const source = path.join(spoolDirectory, "source");
  mkdirSync(source, { recursive: true });
  const bodyFile = path.join(source, "upstream_request.json");
  writeFileSync(bodyFile, '{"model":"same-bundle"}');
  const manifest = { parts: [{ filePath: bodyFile, partType: "upstream_request" }], requestId: "shared-adoption", turnKey: "shared-request" };
  writeFileSync(path.join(source, "manifest.json"), JSON.stringify(manifest));
  let releaseSync;
  const syncGate = new Promise(resolve => { releaseSync = resolve; });
  let syncing = false;
  const synchronizer = new RawTraceSynchronizer({
    enqueueUpdate: async () => false,
    getConfig: createConfig,
    replayIntervalMs: 10000,
    spoolDirectory,
    syncPartFile: async () => { syncing = true; await syncGate; }
  });
  try {
    await synchronizer.start();
    await waitFor(() => syncing);
    const upload = sendRawTrace(synchronizer, manifest);
    // Let the upload reach the source already moved into staging by the sweep.
    await new Promise(resolve => setTimeout(resolve, 20));
    releaseSync();
    const result = await upload;
    assert.equal(result.statusCode, 202, JSON.stringify(result.body));
    assert.equal(result.body.durable, true);
    assert.equal(readdirSync(path.join(spoolDirectory, ".llmr-inbox")).length, 1);
    assert.equal(readdirSync(path.join(spoolDirectory, ".llmr-staging")).length, 0);
  } finally {
    releaseSync?.();
    await synchronizer.stop();
    rmSync(dir, { recursive: true, force: true });
  }
});

function writeSourceBundle(spoolDirectory, name) {
  const source = path.join(spoolDirectory, name);
  mkdirSync(source, { recursive: true });
  const bodyFile = path.join(source, "upstream_request.json");
  writeFileSync(bodyFile, `{"model":"${name}"}`);
  writeFileSync(path.join(source, "manifest.json"), JSON.stringify({
    parts: [{ filePath: bodyFile, partType: "upstream_request" }], requestId: `bundle-${name}`, turnKey: name
  }));
}

test("a scan asked for adopts a source bundle without waiting for the scan interval", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-scan-soon-"));
  const spoolDirectory = path.join(dir, "spool");
  const seen = [];
  writeSourceBundle(spoolDirectory, "a");
  const synchronizer = new RawTraceSynchronizer({
    enqueueUpdate: async (input) => { seen.push(input.requestId); return true; },
    getConfig: createConfig,
    replayIntervalMs: 60000,
    sourceScanIntervalMs: 60000,
    spoolDirectory
  });
  try {
    await synchronizer.start();
    await waitFor(() => seen.includes("a"));
    writeSourceBundle(spoolDirectory, "b");
    synchronizer.scanSourcesSoon();
    await waitFor(() => seen.includes("b"));
  } finally {
    await synchronizer.stop();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a scan asked for during a replay still runs", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-scan-during-replay-"));
  const spoolDirectory = path.join(dir, "spool");
  const seen = [];
  let entered = false;
  let openGate;
  const gate = new Promise(resolve => { openGate = resolve; });
  writeSourceBundle(spoolDirectory, "a");
  const synchronizer = new RawTraceSynchronizer({
    enqueueUpdate: async (input) => {
      if (input.requestId === "a") {
        entered = true;
        await gate;
      }
      seen.push(input.requestId);
      return true;
    },
    getConfig: createConfig,
    replayIntervalMs: 60000,
    sourceScanIntervalMs: 60000,
    spoolDirectory
  });
  try {
    await synchronizer.start();
    await waitFor(() => entered);
    writeSourceBundle(spoolDirectory, "b");
    synchronizer.scanSourcesSoon();
    openGate();
    await waitFor(() => seen.includes("a") && seen.includes("b"));
  } finally {
    openGate();
    await synchronizer.stop();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a scan asked for is spent by the replay that runs it", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-scan-spent-"));
  const spoolDirectory = path.join(dir, "spool");
  const seen = [];
  writeSourceBundle(spoolDirectory, "a");
  const synchronizer = new RawTraceSynchronizer({
    enqueueUpdate: async (input) => { seen.push(input.requestId); return true; },
    getConfig: createConfig,
    replayIntervalMs: 60000,
    sourceScanIntervalMs: 60000,
    spoolDirectory
  });
  try {
    await synchronizer.start();
    await waitFor(() => seen.includes("a"));
    writeSourceBundle(spoolDirectory, "b");
    synchronizer.scanSourcesSoon();
    await waitFor(() => seen.includes("b"));
    await synchronizer.replay();
    writeSourceBundle(spoolDirectory, "c");
    await synchronizer.replay();
    assert.equal(seen.includes("c"), false);
    assert.equal(existsSync(path.join(spoolDirectory, "c")), true);
  } finally {
    await synchronizer.stop();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a scan asked for after stop adopts nothing", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-scan-stopped-"));
  const spoolDirectory = path.join(dir, "spool");
  const seen = [];
  writeSourceBundle(spoolDirectory, "a");
  const synchronizer = new RawTraceSynchronizer({
    enqueueUpdate: async (input) => { seen.push(input.requestId); return true; },
    getConfig: createConfig,
    replayIntervalMs: 60000,
    sourceScanIntervalMs: 60000,
    spoolDirectory
  });
  try {
    await synchronizer.start();
    await waitFor(() => seen.includes("a"));
    await synchronizer.stop();
    writeSourceBundle(spoolDirectory, "b");
    synchronizer.scanSourcesSoon();
    await synchronizer.stop();
    assert.equal(seen.includes("b"), false);
    assert.equal(existsSync(path.join(spoolDirectory, "b")), true);
  } finally {
    await synchronizer.stop();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("#1867 broken source bundles expire even below inbox capacity", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-broken-source-"));
  const spoolDirectory = path.join(dir, "spool");
  const source = path.join(spoolDirectory, "broken");
  mkdirSync(source, { recursive: true });
  writeFileSync(path.join(source, "manifest.json"), JSON.stringify({
    parts: [{ filePath: path.join(source, "missing.json"), partType: "upstream_request" }],
    requestId: "broken-source", turnKey: "broken-request"
  }));
  const synchronizer = new RawTraceSynchronizer({
    bundleMaxAgeMs: 20,
    enqueueUpdate: async () => false,
    getConfig: createConfig,
    inboxMaxBundles: 100,
    replayIntervalMs: 5,
    sourceBundleGraceMs: 60,
    sourceScanIntervalMs: 1,
    spoolDirectory
  });
  try {
    await synchronizer.start();
    // Each failed publish retry parks the source in staging, so its absence alone is not the end state.
    await waitFor(() => readdirSync(path.join(spoolDirectory, ".llmr-dead-letter")).length === 1);
    assert.equal(existsSync(source), false);
    assert.equal(readdirSync(path.join(spoolDirectory, ".llmr-staging")).length, 0);
    assert.equal(readdirSync(path.join(spoolDirectory, ".llmr-inbox")).length, 0);
  } finally {
    await synchronizer.stop();
    rmSync(dir, { recursive: true, force: true });
  }
});

function createConfig() {
  const config = createDefaultAppConfig();
  config.observability.requestLogs = true;
  config.observability.requestLogBodyCapture = "all";
  config.observability.requestLogSuccessSampleRate = 1;
  return config;
}

async function waitFor(predicate, timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() >= deadline) assert.fail("Timed out waiting for raw trace state.");
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

async function sendRawTrace(synchronizer, manifest, onResponse) {
  const request = Readable.from([JSON.stringify(manifest)]);
  request.method = "POST";
  request.headers = { [rawTraceSyncHeader]: synchronizer.token };
  const result = {};
  const response = {
    end(body) {
      result.body = JSON.parse(body);
      onResponse?.();
    },
    writeHead(statusCode) {
      result.statusCode = statusCode;
    }
  };
  await synchronizer.handle(request, response);
  return result;
}

test("#1807 accepted but uncommitted bundles retain their retry budget after restart", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-restart-budget-"));
  const spoolDirectory = path.join(dir, "spool");
  const bundleDirectory = path.join(spoolDirectory, "poison-bundle");
  mkdirSync(bundleDirectory, { recursive: true });
  const bodyFile = path.join(bundleDirectory, "upstream_request.json");
  writeFileSync(bodyFile, "{}");
  writeFileSync(path.join(bundleDirectory, "manifest.json"), JSON.stringify({
    parts: [{ filePath: bodyFile, partType: "upstream_request" }], requestId: "restart-budget", turnKey: "restart-request"
  }));
  let attempts = 0;
  const options = { bundleMaxAttempts: 1, getConfig: createConfig, replayIntervalMs: 10000, retryCooldownMs: 10000, spoolDirectory,
    enqueueUpdate: async () => { attempts += 1; return { accepted: true, degraded: false }; } };
  const first = new RawTraceSynchronizer(options);
  const second = new RawTraceSynchronizer(options);
  try {
    await first.start();
    await waitFor(() => {
      const inbox = path.join(spoolDirectory, ".llmr-inbox");
      if (!existsSync(inbox)) return false;
      return readdirSync(inbox).some(name => {
        const file = path.join(inbox, name, ".llmr-delivery.json");
        return existsSync(file) && JSON.parse(readFileSync(file, "utf8")).attempts === 1;
      });
    });
    await first.stop();
    await second.start();
    await waitFor(() => {
      const dead = path.join(spoolDirectory, ".llmr-dead-letter");
      return existsSync(dead) && readdirSync(dead).length === 1;
    });
    assert.equal(attempts, 1);
  } finally { await first.stop(); await second.stop(); rmSync(dir, { recursive: true, force: true }); }
});

test("raw trace usage capture keeps the client label the request log gets", async () => {
  const { usageStore } = await import("@llmr/core/usage/store.ts");
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-usage-client-"));
  const spoolDirectory = path.join(dir, "spool");
  const bundleDirectory = path.join(spoolDirectory, "bundle");
  const clientMetadataFile = path.join(bundleDirectory, "client_request_metadata.json");
  const responseMetadataFile = path.join(bundleDirectory, "upstream_response_metadata.json");
  const responseFile = path.join(bundleDirectory, "upstream_response.json");
  const model = `stub-model-${Date.now()}`;
  const responseBody = JSON.stringify({ model, usage: { input_tokens: 11, output_tokens: 7 } });
  mkdirSync(bundleDirectory, { recursive: true });
  writeFileSync(clientMetadataFile, JSON.stringify({ headers: { "user-agent": "claude-cli/2.1.310", "x-auth-sub": "gw", "x-claude-gateway-user-email": "dev@example.com", "x-claude-gateway-user-id": "sub-123" } }));
  writeFileSync(responseMetadataFile, JSON.stringify({ headers: { "content-type": "application/json" }, statusCode: 200 }));
  writeFileSync(responseFile, responseBody);
  const requestId = `usage-client-${Date.now()}`;
  let enqueued;
  const originalFetch = globalThis.fetch;
  // The price catalog is remote; usage must be recorded while it hangs.
  globalThis.fetch = (_url, init) => new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
  });
  const synchronizer = new RawTraceSynchronizer({
    enqueueUpdate: async (input) => {
      enqueued = input;
      return true;
    },
    getConfig: () => ({ ...createConfig(), APIKEYS: [{ createdAt: new Date(0).toISOString(), id: "gw", key: "gw-token", trustedForwarder: true }] }),
    spoolDirectory
  });
  try {
    const result = await sendRawTrace(synchronizer, {
      parts: [
        { filePath: clientMetadataFile, partType: "client_request_metadata" },
        { filePath: responseMetadataFile, partType: "upstream_response_metadata" },
        { contentType: "application/json", filePath: responseFile, originalBytes: responseBody.length, partType: "upstream_response" }
      ],
      requestId: "core-bundle-usage-client",
      target: { model, providerName: "Stub" },
      turnKey: requestId
    });
    assert.equal(result.statusCode, 202);
    // Usage is recorded before the request-log update is enqueued.
    await waitFor(() => enqueued !== undefined);
    assert.equal(enqueued.client, "gw");
    assert.deepEqual([enqueued.forwardedUserEmail, enqueued.forwardedUserId], ["dev@example.com", "sub-123"]);
    assert.equal(await usageStore.hasRequestId(requestId), true);
    const stats = await usageStore.getStats("today", { includeProxy: true });
    const row = stats.clientModels.find((entry) => entry.model === model && entry.provider === "Stub");
    assert.ok(row, JSON.stringify(stats.clientModels));
    assert.equal(row.client, "gw");
    const stored = (await usageStore.getDatabase()).prepare("SELECT forwarded_user_email, forwarded_user_id FROM usage_events WHERE request_id = ?").get(requestId);
    assert.deepEqual({ ...stored }, { forwarded_user_email: "dev@example.com", forwarded_user_id: "sub-123" });
  } finally {
    globalThis.fetch = originalFetch;
    await synchronizer.stop();
    rmSync(dir, { force: true, recursive: true });
  }
});

async function sendUsageTrace({ requestId, startedAt, target }) {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-raw-trace-usage-time-"));
  const spoolDirectory = path.join(dir, "spool");
  const bundleDirectory = path.join(spoolDirectory, "bundle");
  const clientMetadataFile = path.join(bundleDirectory, "client_request_metadata.json");
  const responseMetadataFile = path.join(bundleDirectory, "upstream_response_metadata.json");
  const responseFile = path.join(bundleDirectory, "upstream_response.json");
  const responseBody = JSON.stringify({ model: target.model, usage: { input_tokens: 11, output_tokens: 7 } });
  mkdirSync(bundleDirectory, { recursive: true });
  writeFileSync(clientMetadataFile, JSON.stringify({ headers: {} }));
  writeFileSync(responseMetadataFile, JSON.stringify({ headers: { "content-type": "application/json" }, statusCode: 200 }));
  writeFileSync(responseFile, responseBody);
  let enqueued = false;
  const originalFetch = globalThis.fetch;
  // The price catalog is remote; usage must be recorded while it hangs.
  globalThis.fetch = (_url, init) => new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
  });
  const synchronizer = new RawTraceSynchronizer({
    enqueueUpdate: async () => {
      enqueued = true;
      return true;
    },
    getConfig: createConfig,
    spoolDirectory
  });
  try {
    const result = await sendRawTrace(synchronizer, {
      parts: [
        { filePath: clientMetadataFile, partType: "client_request_metadata" },
        { filePath: responseMetadataFile, partType: "upstream_response_metadata" },
        { contentType: "application/json", filePath: responseFile, originalBytes: responseBody.length, partType: "upstream_response" }
      ],
      requestId: `bundle-${requestId}`,
      ...(startedAt === undefined ? {} : { startedAt }),
      target,
      turnKey: requestId
    });
    assert.equal(result.statusCode, 202);
    // Usage is recorded before the request-log update is enqueued.
    await waitFor(() => enqueued);
  } finally {
    globalThis.fetch = originalFetch;
    await synchronizer.stop();
    rmSync(dir, { force: true, recursive: true });
  }
}

async function usageEventsFor(requestId) {
  const { usageStore } = await import("@llmr/core/usage/store.ts");
  return (await usageStore.getDatabase()).prepare("SELECT created_at, provider FROM usage_events WHERE request_id = ?").all(requestId);
}

test("a trace's usage event is dated at the trace's start", async () => {
  const requestId = `usage-start-${Date.now()}`;
  const startedAt = new Date(Date.now() - 3_600_000).toISOString();
  await sendUsageTrace({ requestId, startedAt, target: { model: `stub-model-${requestId}`, providerName: "Stub" } });
  const [event] = await usageEventsFor(requestId);
  assert.equal(event.created_at, startedAt);
});

test("a trace's start time in another date format is stored as an ISO timestamp", async () => {
  const requestId = `usage-start-format-${Date.now()}`;
  const startedAt = new Date(Date.now() - 3_600_000).toUTCString();
  await sendUsageTrace({ requestId, startedAt, target: { model: `stub-model-${requestId}`, providerName: "Stub" } });
  const [event] = await usageEventsFor(requestId);
  assert.equal(event.created_at, new Date(startedAt).toISOString());
});

test("a trace with no usable start time is dated at its import", async () => {
  for (const [name, startedAt] of [["none", undefined], ["not-a-date", "not a date"], ["future", new Date(Date.now() + 3_600_000).toISOString()]]) {
    const requestId = `usage-bad-start-${name}-${Date.now()}`;
    const sentAt = new Date().toISOString();
    await sendUsageTrace({ requestId, startedAt, target: { model: `stub-model-${requestId}`, providerName: "Stub" } });
    const [event] = await usageEventsFor(requestId);
    assert.ok(event.created_at >= sentAt && event.created_at <= new Date().toISOString(), event.created_at);
  }
});

test("a trace names the provider of a usage event recorded as unknown", async () => {
  const { usageStore } = await import("@llmr/core/usage/store.ts");
  const cases = [
    ["unknown", {}, "Stub"],
    ["named", { provider: "Other" }, "Other"],
    ["with-tokens", { usage: { inputTokens: 5, outputTokens: 2 } }, "unknown"]
  ];
  for (const [name, recorded, expected] of cases) {
    const requestId = `usage-provider-${name}-${Date.now()}`;
    await usageStore.record({ durationMs: 1, method: "POST", path: "/v1/chat/completions", requestId, statusCode: 400, ...recorded });
    await sendUsageTrace({ requestId, target: { model: `stub-model-${requestId}`, providerName: "Stub" } });
    const events = await usageEventsFor(requestId);
    assert.equal(events.length, 1, name);
    assert.equal(events[0].provider, expected, name);
  }
});
