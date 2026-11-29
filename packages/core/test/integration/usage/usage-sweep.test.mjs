import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { RequestLogStore } from "@llmr/core/observability/request-log-store.ts";
import { providerRuntimeId } from "@llmr/core/routing/model-registry.ts";
import { createBetterSqliteDatabase } from "@llmr/core/storage/sqlite-native.ts";
import { onUsageRecorded, UsageStore } from "@llmr/core/usage/store.ts";
import { removeTestDir, testTempRoot } from "../../support/test-temp-dir.mjs";

globalThis.fetch = async () => {
  throw new Error("usage sweep tests do not reach the network");
};

const price = { price: { pricing: { inputUsdPerMillionTokens: 100_000, outputUsdPerMillionTokens: 0 }, source: "litellm" }, state: "priced" };
const event = { durationMs: 1, method: "POST", model: "known-model", path: "/v1/messages", price: { state: "no-catalog" }, provider: "alpha", statusCode: 200, usage: { inputTokens: 10, outputTokens: 1 } };

function open(prefix, options = {}) {
  const dir = mkdtempSync(path.join(testTempRoot, prefix));
  const file = path.join(dir, "usage.sqlite");
  const query = (sql, ...params) => {
    const database = createBetterSqliteDatabase(file);
    try {
      return database.prepare(sql).all(...params).map((row) => ({ ...row }));
    } finally {
      database.close();
    }
  };
  return {
    dir,
    file,
    query,
    row: (requestId) => query("SELECT cost_source, cost_usd FROM usage_events WHERE request_id = ?", requestId)[0],
    store: new UsageStore(file, { loadPriceCatalog: async () => {}, priceCatalogNeedsRefresh: () => true, ...options })
  };
}

async function until(read) {
  const deadline = performance.now() + 2_000;
  while (!(await read()) && performance.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 10));
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

test("a sweep that finds no catalog writes nothing and sends nothing, and the next sweep prices the row", async () => {
  const { dir, row, store } = open("llmr-usage-sweep-no-catalog-");
  try {
    let outcome = { state: "no-catalog" };
    const sent = [];
    store.connectPricing({ enqueueRequestLogPrices: (updates) => sent.push(...updates), resolvePrice: () => outcome });
    await store.record({ ...event, requestId: "first" });
    await settle();
    assert.deepEqual(row("first"), { cost_source: "", cost_usd: null });
    assert.deepEqual(sent, []);
    outcome = price;
    await store.record({ ...event, requestId: "second" });
    await until(() => row("first").cost_usd !== null && row("second").cost_usd !== null);
    assert.deepEqual(row("first"), { cost_source: "litellm", cost_usd: 1 });
    assert.deepEqual(sent.map((update) => update.requestId).sort(), ["first", "second"]);
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("the sweep sends one list of at most 500 updates for each page, after the page's rows are written", async () => {
  const { dir, query, store } = open("llmr-usage-sweep-pages-");
  try {
    const calls = [];
    await store.record({ ...event, price: { state: "unpriced" }, requestId: "seed" });
    const database = createBetterSqliteDatabase(path.join(dir, "usage.sqlite"));
    try {
      const insert = database.prepare("INSERT INTO usage_events (created_at, request_id, method, path, model, provider, input_tokens, total_tokens) VALUES (?, ?, 'POST', '/v1/messages', 'known-model', 'alpha', 10, 10)");
      database.transaction(() => {
        for (let index = 0; index < 1_200; index += 1) insert.run(new Date().toISOString(), `row-${index}`);
      })();
    } finally {
      database.close();
    }
    store.connectPricing({
      enqueueRequestLogPrices: (updates) => {
        const ids = updates.map((update) => update.requestId);
        const written = query(`SELECT COUNT(*) AS priced FROM usage_events WHERE cost_usd IS NOT NULL AND request_id IN (${ids.map(() => "?").join(",")})`, ...ids)[0].priced;
        calls.push({ size: updates.length, written });
      },
      resolvePrice: () => price
    });
    await store.record({ ...event, requestId: "trigger" });
    await until(() => query("SELECT COUNT(*) AS waiting FROM usage_events WHERE cost_usd IS NULL AND cost_source = ''")[0].waiting === 0);
    await settle();
    const first = calls.slice(0, 3);
    assert.deepEqual(first, [{ size: 500, written: 500 }, { size: 500, written: 500 }, { size: 201, written: 201 }]);
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("recordCapture stores the routed model as the model to price by, so a sweep prices a row whose response named a rule alias", async () => {
  const { dir, query, row, store } = open("llmr-usage-sweep-alias-");
  try {
    const provider = { baseUrl: "https://api.example.com", models: ["Vendor/some-model"], name: "ProviderA", type: "anthropic_messages" };
    const asked = [];
    store.connectPricing({
      enqueueRequestLogPrices: () => undefined,
      resolvePrice: (providerName, model) => {
        asked.push([providerName, model]);
        return model === "Vendor/some-model" ? price : { state: "unpriced" };
      }
    });
    await store.recordCapture({
      bodyText: JSON.stringify({ model: "my-alias", usage: { input_tokens: 10, output_tokens: 1 } }),
      config: { Providers: [provider] },
      durationMs: 40,
      fallbackModel: `${providerRuntimeId(provider)}::anthropic_messages/Vendor/some-model`,
      method: "POST",
      path: "/v1/messages",
      price: { state: "no-catalog" },
      providerName: `${providerRuntimeId(provider)}::anthropic_messages`,
      requestId: "alias-request",
      responseHeaders: new Headers({ "content-type": "application/json" }),
      statusCode: 200
    });
    await until(() => row("alias-request").cost_source !== "");
    assert.deepEqual(query("SELECT model, price_model, provider FROM usage_events"), [{ model: "my-alias", price_model: "Vendor/some-model", provider: "ProviderA" }]);
    assert.deepEqual(row("alias-request"), { cost_source: "litellm", cost_usd: 1 });
    assert.deepEqual(asked[0], ["ProviderA", "Vendor/some-model"]);
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a usage database made before the price_model column gains it, and its old rows are priced by their model", async () => {
  const { dir, file, row } = open("llmr-usage-sweep-old-database-");
  try {
    await new UsageStore(file).record({ ...event, requestId: "old" });
    const legacy = createBetterSqliteDatabase(file);
    try {
      legacy.exec("ALTER TABLE usage_events DROP COLUMN price_model");
    } finally {
      legacy.close();
    }
    const store = new UsageStore(file, { loadPriceCatalog: async () => {}, priceCatalogNeedsRefresh: () => true });
    store.connectPricing({ enqueueRequestLogPrices: () => undefined, resolvePrice: (_provider, model) => model === "known-model" ? price : { state: "unpriced" } });
    await store.record({ ...event, requestId: "new" });
    await until(() => row("old").cost_usd !== null);
    assert.deepEqual(row("old"), { cost_source: "litellm", cost_usd: 1 });
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a usage database made before the service_tier column gains it, and its old rows have no tier", async () => {
  const { dir, file, query } = open("llmr-usage-sweep-old-tier-database-");
  try {
    await new UsageStore(file).record({ ...event, requestId: "old" });
    const legacy = createBetterSqliteDatabase(file);
    try {
      legacy.exec("ALTER TABLE usage_events DROP COLUMN service_tier");
    } finally {
      legacy.close();
    }
    await new UsageStore(file).record({ ...event, requestId: "new", usage: { ...event.usage, serviceTier: "fast" } });
    assert.deepEqual(query("SELECT request_id, service_tier FROM usage_events ORDER BY id"), [
      { request_id: "old", service_tier: "" },
      { request_id: "new", service_tier: "fast" }
    ]);
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a Logs database made before the service_tier column gains it, and its old rows have no tier", async () => {
  const dir = mkdtempSync(path.join(testTempRoot, "llmr-usage-sweep-old-log-tier-database-"));
  const file = path.join(dir, "request-logs.sqlite");
  const now = new Date().toISOString();
  const record = (requestId, usage, sequence) => ({ eventId: requestId, input: { completedAt: now, durationMs: 1, method: "POST", model: "known-model", path: "/v1/messages", providerName: "alpha", requestBody: Buffer.from("{}"), requestHeaders: {}, requestId, responseBodyText: JSON.stringify({ model: "known-model", type: "message", usage: { input_tokens: 10, output_tokens: 1, ...usage } }), responseHeaders: {}, startedAt: now, statusCode: 200, url: "http://127.0.0.1:3456/v1/messages" }, kind: "record", sequence });
  let logs = new RequestLogStore(file);
  try {
    await logs.writeBatch([record("old", {}, 1)]);
    await logs.close();
    const legacy = createBetterSqliteDatabase(file);
    try {
      legacy.exec("ALTER TABLE request_logs DROP COLUMN service_tier");
    } finally {
      legacy.close();
    }
    logs = new RequestLogStore(file);
    await logs.writeBatch([record("new", { speed: "fast" }, 2)]);
    assert.deepEqual((await logs.getDatabase()).prepare("SELECT request_id, service_tier FROM request_logs ORDER BY rowid").all().map((row) => ({ ...row })), [
      { request_id: "old", service_tier: "" },
      { request_id: "new", service_tier: "fast" }
    ]);
  } finally {
    await logs.close();
    removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]);
  }
});

test("a usage database made before the priced_at column gains it, and a row priced late there is an estimate", async () => {
  const { dir, file, row } = open("llmr-usage-sweep-old-priced-at-database-");
  try {
    await new UsageStore(file).record({ ...event, createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(), requestId: "old" });
    const legacy = createBetterSqliteDatabase(file);
    try {
      legacy.exec("ALTER TABLE usage_events DROP COLUMN priced_at");
    } finally {
      legacy.close();
    }
    const store = new UsageStore(file, { loadPriceCatalog: async () => {}, priceCatalogNeedsRefresh: () => true });
    store.connectPricing({ enqueueRequestLogPrices: () => undefined, resolvePrice: () => price });
    await store.getStats("7d");
    await until(() => row("old").cost_usd !== null);
    assert.equal((await store.getStats("7d")).totals.estimatedCostUsd, 1);
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a Logs database made before the priced_at column gains it, and a row priced late there is marked as late", async () => {
  const dir = mkdtempSync(path.join(testTempRoot, "llmr-usage-sweep-old-log-priced-at-database-"));
  const file = path.join(dir, "request-logs.sqlite");
  const startedAt = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
  let logs = new RequestLogStore(file);
  try {
    await logs.writeBatch([{ eventId: "old", input: { completedAt: startedAt, durationMs: 1, method: "POST", model: "known-model", path: "/v1/messages", price: { state: "no-catalog" }, providerName: "alpha", requestBody: Buffer.from("{}"), requestHeaders: {}, requestId: "old", responseBodyText: '{"usage":{"input_tokens":10,"output_tokens":0}}', responseHeaders: {}, startedAt, statusCode: 200, url: "http://127.0.0.1:3456/v1/messages" }, kind: "record", sequence: 1 }]);
    await logs.close();
    const legacy = createBetterSqliteDatabase(file);
    try {
      legacy.exec("ALTER TABLE request_logs DROP COLUMN priced_at");
    } finally {
      legacy.close();
    }
    logs = new RequestLogStore(file);
    await logs.writeBatch([{ input: [{ price, requestId: "old" }], kind: "price-update", sequence: 2 }]);
    const [entry] = (await logs.list({ pageSize: 10 })).items;
    assert.deepEqual([entry.costBasis, entry.pricedLate], ["estimate", true]);
  } finally {
    await logs.close();
    removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]);
  }
});

test("the raw trace's tier reaches a usage row the client's translated reply left without one, and never replaces a stored tier", async () => {
  const { dir, query, store } = open("llmr-usage-sweep-trace-tier-", { priceCatalogNeedsRefresh: () => false });
  try {
    const capture = (requestId, bodyText) => ({ bodyText, config: { Providers: [] }, durationMs: 1, fallbackModel: "known-model", method: "POST", path: "/v1/messages", price, providerName: "alpha", requestId, responseHeaders: new Headers(), statusCode: 200 });
    const upstream = (tier) => JSON.stringify({ model: "known-model", service_tier: tier, usage: { completion_tokens: 1, prompt_tokens: 10 } });
    await store.recordCapture(capture("translated", JSON.stringify({ model: "known-model", type: "message", usage: { input_tokens: 10, output_tokens: 1 } })));
    await store.recordCapture(capture("stored", upstream("flex")));
    assert.equal((await store.getStats("24h", { includeProxy: true })).totals.estimatedCostUsd, 1);
    await store.recordCaptureIfMissing(capture("translated", upstream("priority")));
    await store.recordCaptureIfMissing(capture("stored", upstream("priority")));
    assert.deepEqual(query("SELECT request_id, service_tier, cost_usd, cost_source FROM usage_events ORDER BY id"), [
      { cost_source: "litellm", cost_usd: 1, request_id: "translated", service_tier: "priority" },
      { cost_source: "litellm", cost_usd: 1, request_id: "stored", service_tier: "flex" }
    ]);
    assert.equal((await store.getStats("24h", { includeProxy: true })).totals.estimatedCostUsd, 2);
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a Logs row keeps the tier a response reports, and a trace without one leaves it in place", async () => {
  const dir = mkdtempSync(path.join(testTempRoot, "llmr-usage-sweep-log-tier-"));
  const logs = new RequestLogStore(path.join(dir, "request-logs.sqlite"));
  try {
    const now = new Date().toISOString();
    const message = (usage) => JSON.stringify({ model: "known-model", type: "message", usage: { input_tokens: 10, output_tokens: 1, ...usage } });
    const record = (requestId, responseBodyText, sequence) => ({ eventId: requestId, input: { completedAt: now, durationMs: 1, method: "POST", model: "known-model", path: "/v1/messages", providerName: "alpha", requestBody: Buffer.from("{}"), requestHeaders: {}, requestId, responseBodyText, responseHeaders: {}, startedAt: now, statusCode: 200, url: "http://127.0.0.1:3456/v1/messages" }, kind: "record", sequence });
    await logs.writeBatch([record("fast", message({ speed: "fast" }), 1), record("standard", message({ speed: "standard" }), 2), record("traced", "{}", 3)]);
    const entries = new Map((await logs.list()).items.map((entry) => [entry.requestId, entry]));
    assert.equal(entries.get("fast").serviceTier, "fast");
    assert.equal("serviceTier" in entries.get("standard"), false);

    const tier = async () => (await logs.getDatabase()).prepare("SELECT service_tier FROM request_logs WHERE request_id = 'traced'").get().service_tier;
    assert.equal(await tier(), "");
    await logs.writeBatch([{ input: { requestId: "traced", responseBodyText: JSON.stringify({ model: "known-model", service_tier: "priority", usage: { completion_tokens: 1, prompt_tokens: 10 } }) }, kind: "raw-trace-update", sequence: 4 }]);
    assert.equal(await tier(), "priority");
    await logs.writeBatch([{ input: { requestId: "traced", responseBodyText: JSON.stringify({ model: "known-model", usage: { completion_tokens: 2, prompt_tokens: 10 } }) }, kind: "raw-trace-update", sequence: 5 }]);
    assert.equal(await tier(), "priority");
  } finally {
    await logs.close();
    removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]);
  }
});

test("a waiting request ends with the same cost and source in its usage row and its log row, whichever store hears of the price first", async () => {
  const { dir, row, store } = open("llmr-usage-sweep-both-stores-");
  const logs = new RequestLogStore(path.join(dir, "request-logs.sqlite"));
  try {
    const logRow = async (requestId) => ({ ...(await logs.getDatabase()).prepare("SELECT cost_source, cost_usd FROM request_logs WHERE request_id = ?").get(requestId) });
    const now = new Date().toISOString();
    const logRecord = (requestId, sequence) => ({
      eventId: `${requestId}-event`,
      input: { completedAt: now, durationMs: 1, method: "POST", model: "known-model", path: "/v1/messages", price: { state: "no-catalog" }, providerName: "alpha", requestBody: Buffer.from("{}"), requestHeaders: {}, requestId, responseBodyText: '{"usage":{"input_tokens":10,"output_tokens":1}}', responseHeaders: {}, startedAt: now, statusCode: 200, url: "http://127.0.0.1:3456/v1/messages" },
      kind: "record",
      sequence
    });
    let sequence = 10;
    let writes = Promise.resolve();
    store.connectPricing({
      enqueueRequestLogPrices: (updates) => { writes = writes.then(() => logs.writeBatch([{ input: updates, kind: "price-update", sequence: sequence += 1 }])); },
      resolvePrice: () => price
    });
    await logs.writeBatch([logRecord("log-first", 1)]);
    await store.record({ ...event, requestId: "log-first" });
    await store.record({ ...event, requestId: "usage-first" });
    await until(() => row("usage-first").cost_usd !== null);
    await writes;
    await logs.writeBatch([logRecord("usage-first", 99)]);
    for (const requestId of ["log-first", "usage-first"]) {
      assert.deepEqual(await logRow(requestId), row(requestId), requestId);
      assert.deepEqual(row(requestId), { cost_source: "litellm", cost_usd: 1 });
    }
  } finally {
    await logs.close();
    removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]);
  }
});

// Finding, not a rule: a raw trace re-prices the log row from its own tokens
// and the usage row is never touched again, as for a row priced on the request path.
test("FINDING a raw trace that changes a swept row's tokens leaves the log row and the usage row with different costs", async () => {
  const { dir, row, store } = open("llmr-usage-sweep-raw-trace-");
  const logs = new RequestLogStore(path.join(dir, "request-logs.sqlite"));
  try {
    const now = new Date().toISOString();
    let writes = Promise.resolve();
    store.connectPricing({
      enqueueRequestLogPrices: (updates) => { writes = writes.then(() => logs.writeBatch([{ input: updates, kind: "price-update", sequence: 2 }])); },
      resolvePrice: () => price
    });
    await logs.writeBatch([{
      eventId: "event",
      input: { completedAt: now, durationMs: 1, method: "POST", model: "known-model", path: "/v1/messages", price: { state: "no-catalog" }, providerName: "alpha", requestBody: Buffer.from("{}"), requestHeaders: {}, requestId: "request", responseBodyText: '{"usage":{"input_tokens":10,"output_tokens":1}}', responseHeaders: {}, startedAt: now, statusCode: 200, url: "http://127.0.0.1:3456/v1/messages" },
      kind: "record",
      sequence: 1
    }]);
    await store.record({ ...event, requestId: "request" });
    await until(() => row("request").cost_usd !== null);
    await writes;
    await logs.writeBatch([{ input: { requestId: "request", responseBodyText: '{"usage":{"input_tokens":30,"output_tokens":1}}' }, kind: "raw-trace-update", sequence: 3 }]);
    const logRow = { ...(await logs.getDatabase()).prepare("SELECT cost_source, cost_usd FROM request_logs WHERE request_id = 'request'").get() };
    assert.deepEqual(row("request"), { cost_source: "litellm", cost_usd: 1 });
    assert.deepEqual(logRow, { cost_source: "litellm", cost_usd: 3 });
  } finally {
    await logs.close();
    removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]);
  }
});

test("a row recorded with no catalog after the catalog has landed is swept, and one recorded while the rule still finds no catalog starts no sweep", async () => {
  let loads = 0;
  const { dir, row, store } = open("llmr-usage-sweep-not-due-", { loadPriceCatalog: async () => { loads += 1; }, priceCatalogNeedsRefresh: () => false });
  try {
    let outcome = { state: "no-catalog" };
    store.connectPricing({ enqueueRequestLogPrices: () => undefined, resolvePrice: () => outcome });
    await store.record({ ...event, requestId: "still-none" });
    await settle();
    assert.equal(loads, 0);
    outcome = price;
    await store.record({ ...event, requestId: "landed" });
    await until(() => row("landed").cost_usd !== null);
    assert.deepEqual(row("landed"), { cost_source: "litellm", cost_usd: 1 });
    assert.deepEqual(row("still-none"), { cost_source: "litellm", cost_usd: 1 });
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a row whose resolved price gives no amount for its tokens is marked once, in both tables, and no catalog load reads it again", async () => {
  let version = "first";
  const { dir, row, store } = open("llmr-usage-sweep-zero-amount-", { priceCatalogVersion: () => version });
  try {
    const sent = [];
    let resolved = 0;
    const outputOnly = { price: { pricing: { inputUsdPerMillionTokens: 0, outputUsdPerMillionTokens: 5 }, source: "models.dev" }, state: "priced" };
    store.connectPricing({
      enqueueRequestLogPrices: (updates) => sent.push(...updates),
      resolvePrice: (_provider, model) => {
        if (model !== "input-only") return price;
        resolved += 1;
        return outputOnly;
      }
    });
    await store.record({ ...event, model: "input-only", requestId: "zero", usage: { inputTokens: 10 } });
    await store.record({ ...event, requestId: "marker" });
    await until(() => row("zero").cost_source !== "");
    assert.deepEqual(row("zero"), { cost_source: "no-amount", cost_usd: null });
    assert.deepEqual(sent.filter((update) => update.requestId === "zero"), [{ price: { state: "unpriced" }, requestId: "zero" }]);
    const before = resolved;
    version = "second";
    await store.record({ ...event, requestId: "again" });
    await until(() => row("again").cost_usd !== null);
    assert.equal(resolved, before);
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a waiting log row copied into the totals is priced by the routed model the log row holds, in both rows", async () => {
  const dir = mkdtempSync(path.join(testTempRoot, "llmr-usage-sweep-copied-routed-"));
  const logFile = path.join(dir, "request-logs.sqlite");
  const logs = new RequestLogStore(logFile);
  try {
    const now = new Date().toISOString();
    await logs.writeBatch([{
      eventId: "event",
      input: { completedAt: now, durationMs: 1, method: "POST", model: "Vendor/some-model", path: "/v1/messages", price: { state: "no-catalog" }, providerName: "ProviderA", requestBody: Buffer.from("{}"), requestHeaders: {}, requestId: "copied", resolvedModel: "Vendor/some-model", responseBodyText: '{"model":"my-alias","service_tier":"priority","usage":{"input_tokens":10,"output_tokens":1}}', responseHeaders: {}, startedAt: now, statusCode: 200, url: "http://127.0.0.1:3456/v1/messages" },
      kind: "record",
      sequence: 1
    }]);
    const store = new UsageStore(path.join(dir, "usage.sqlite"), { loadPriceCatalog: async () => {}, priceCatalogNeedsRefresh: () => true, requestLogDbFile: logFile });
    let writes = Promise.resolve();
    store.connectPricing({
      enqueueRequestLogPrices: (updates) => { writes = writes.then(() => logs.writeBatch([{ input: updates, kind: "price-update", sequence: 2 }])); },
      resolvePrice: (_provider, model) => model === "Vendor/some-model" || model === "known-model" ? price : { state: "unpriced" }
    });
    await store.getStats("24h", { includeProxy: true });
    await store.record({ ...event, requestId: "trigger" });
    const read = (database, table) => ({ ...database.prepare(`SELECT cost_source, cost_usd FROM ${table} WHERE request_id = 'copied'`).get() });
    await until(async () => read(await store.getDatabase(), "usage_events").cost_source !== "");
    await writes;
    assert.deepEqual({ ...(await store.getDatabase()).prepare("SELECT price_model, service_tier FROM usage_events WHERE request_id = 'copied'").get() }, { price_model: "Vendor/some-model", service_tier: "priority" });
    assert.deepEqual(read(await store.getDatabase(), "usage_events"), { cost_source: "litellm", cost_usd: 1 });
    assert.deepEqual(read(await logs.getDatabase(), "request_logs"), { cost_source: "litellm", cost_usd: 1 });
  } finally {
    await logs.close();
    removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]);
  }
});

test("a log database with no resolved_model column is still copied into the totals", async () => {
  const dir = mkdtempSync(path.join(testTempRoot, "llmr-usage-sweep-copied-old-log-"));
  const logFile = path.join(dir, "request-logs.sqlite");
  try {
    const legacy = createBetterSqliteDatabase(logFile);
    try {
      legacy.exec(`CREATE TABLE request_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, source_usage_id INTEGER, created_at TEXT NOT NULL, request_id TEXT NOT NULL DEFAULT '', client TEXT NOT NULL DEFAULT 'unknown', method TEXT NOT NULL, path TEXT NOT NULL, provider TEXT NOT NULL DEFAULT 'unknown', credential_id TEXT NOT NULL DEFAULT '', model TEXT NOT NULL DEFAULT 'unknown', status_code INTEGER NOT NULL DEFAULT 0, duration_ms INTEGER NOT NULL DEFAULT 0, input_tokens INTEGER NOT NULL DEFAULT 0, output_tokens INTEGER NOT NULL DEFAULT 0, cache_read_tokens INTEGER NOT NULL DEFAULT 0, cache_write_tokens INTEGER NOT NULL DEFAULT 0, total_tokens INTEGER NOT NULL DEFAULT 0, cost_usd REAL)`);
      legacy.prepare("INSERT INTO request_logs (created_at, request_id, method, path, provider, model, input_tokens, output_tokens, total_tokens) VALUES (?, 'old-log', 'POST', '/v1/messages', 'alpha', 'known-model', 10, 1, 11)").run(new Date().toISOString());
    } finally {
      legacy.close();
    }
    const store = new UsageStore(path.join(dir, "usage.sqlite"), { loadPriceCatalog: async () => {}, priceCatalogNeedsRefresh: () => true, requestLogDbFile: logFile });
    await store.getStats("24h", { includeProxy: true });
    assert.deepEqual({ ...(await store.getDatabase()).prepare("SELECT model, price_model FROM usage_events WHERE request_id = 'old-log'").get() }, { model: "known-model", price_model: "" });
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a waiting row is priced by a stats read when the catalog is due, with no later request", async () => {
  let due = false;
  let loads = 0;
  const { dir, row, store } = open("llmr-usage-sweep-read-", { loadPriceCatalog: async () => { loads += 1; }, priceCatalogNeedsRefresh: () => due });
  try {
    let outcome = { state: "no-catalog" };
    const sent = [];
    store.connectPricing({ enqueueRequestLogPrices: (updates) => sent.push(...updates), resolvePrice: () => outcome });
    await store.record({ ...event, requestId: "waiting" });
    await store.getStats("24h");
    await settle();
    assert.equal(loads, 0);
    assert.deepEqual(row("waiting"), { cost_source: "", cost_usd: null });
    due = true;
    outcome = price;
    await store.getStats("24h");
    await until(() => row("waiting").cost_usd !== null);
    assert.equal(loads, 1);
    assert.deepEqual(row("waiting"), { cost_source: "litellm", cost_usd: 1 });
    assert.deepEqual(sent.map((update) => update.requestId), ["waiting"]);
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a read of the totals since a date loads a due catalog too", async () => {
  let loads = 0;
  const { dir, store } = open("llmr-usage-sweep-totals-read-", { loadPriceCatalog: async () => { loads += 1; } });
  try {
    store.connectPricing({ enqueueRequestLogPrices: () => undefined, resolvePrice: () => ({ state: "no-catalog" }) });
    await store.getTotalsSince(new Date(0));
    await settle();
    assert.equal(loads, 1);
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a row copied from Logs is priced by the read that copied it, with the catalog not due", async () => {
  const dir = mkdtempSync(path.join(testTempRoot, "llmr-usage-sweep-copied-read-"));
  const logFile = path.join(dir, "request-logs.sqlite");
  try {
    const legacy = createBetterSqliteDatabase(logFile);
    try {
      legacy.exec(`CREATE TABLE request_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, source_usage_id INTEGER, created_at TEXT NOT NULL, request_id TEXT NOT NULL DEFAULT '', client TEXT NOT NULL DEFAULT 'unknown', method TEXT NOT NULL, path TEXT NOT NULL, provider TEXT NOT NULL DEFAULT 'unknown', credential_id TEXT NOT NULL DEFAULT '', model TEXT NOT NULL DEFAULT 'unknown', resolved_model TEXT NOT NULL DEFAULT '', status_code INTEGER NOT NULL DEFAULT 0, duration_ms INTEGER NOT NULL DEFAULT 0, input_tokens INTEGER NOT NULL DEFAULT 0, output_tokens INTEGER NOT NULL DEFAULT 0, cache_read_tokens INTEGER NOT NULL DEFAULT 0, cache_write_tokens INTEGER NOT NULL DEFAULT 0, total_tokens INTEGER NOT NULL DEFAULT 0, cost_usd REAL, cost_source TEXT NOT NULL DEFAULT '')`);
      legacy.prepare("INSERT INTO request_logs (created_at, request_id, method, path, provider, model, input_tokens, output_tokens, total_tokens) VALUES (?, 'copied', 'POST', '/v1/messages', 'alpha', 'known-model', 10, 1, 11)").run(new Date().toISOString());
    } finally {
      legacy.close();
    }
    const store = new UsageStore(path.join(dir, "usage.sqlite"), { loadPriceCatalog: async () => {}, priceCatalogNeedsRefresh: () => false, requestLogDbFile: logFile });
    store.connectPricing({ enqueueRequestLogPrices: () => undefined, resolvePrice: () => price });
    await store.getStats("24h", { includeProxy: true });
    const read = async () => ({ ...(await store.getDatabase()).prepare("SELECT cost_source, cost_usd FROM usage_events WHERE request_id = 'copied'").get() });
    await until(async () => (await read()).cost_usd !== null);
    assert.deepEqual(await read(), { cost_source: "litellm", cost_usd: 1 });
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a waiting row older than seven days is priced when the catalog arrives", async () => {
  const { dir, row, store } = open("llmr-usage-sweep-old-row-");
  try {
    let outcome = { state: "no-catalog" };
    store.connectPricing({ enqueueRequestLogPrices: () => undefined, resolvePrice: () => outcome });
    await store.record({ ...event, createdAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString(), requestId: "old" });
    await settle();
    outcome = price;
    await store.getStats("30d");
    await until(() => row("old").cost_usd !== null);
    assert.deepEqual(row("old"), { cost_source: "litellm", cost_usd: 1 });
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a row whose routed model has no price is priced by its own model", async () => {
  const { dir, row, store } = open("llmr-usage-sweep-virtual-model-");
  try {
    const sent = [];
    store.connectPricing({ enqueueRequestLogPrices: (updates) => sent.push(...updates), resolvePrice: (_provider, model) => model === "known-model" ? price : { state: "unpriced" } });
    await store.record({ ...event, priceModel: "my-profile", requestId: "virtual" });
    await until(() => row("virtual").cost_source !== "");
    assert.deepEqual(row("virtual"), { cost_source: "litellm", cost_usd: 1 });
    assert.deepEqual(sent, [{ price, requestId: "virtual" }]);
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a row that states only a total token count is counted as a request without a price", async () => {
  const { dir, row, store } = open("llmr-usage-sweep-total-only-");
  try {
    store.connectPricing({ enqueueRequestLogPrices: () => undefined, resolvePrice: () => price });
    await store.record({ ...event, requestId: "total-only", usage: { totalTokens: 50 } });
    await until(() => row("total-only").cost_source !== "");
    assert.deepEqual(row("total-only"), { cost_source: "no-amount", cost_usd: null });
    const stats = await store.getStats("24h");
    assert.equal(stats.totals.unpricedRequestCount, 1);
    assert.equal(stats.totals.pricedRequestCount, 0);
    assert.equal(stats.recentRequests[0].unpricedRequestCount, 1);
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a log row with a NULL resolved_model is still copied into the totals", async () => {
  const dir = mkdtempSync(path.join(testTempRoot, "llmr-usage-sweep-copied-null-resolved-"));
  const logFile = path.join(dir, "request-logs.sqlite");
  try {
    const legacy = createBetterSqliteDatabase(logFile);
    try {
      legacy.exec(`CREATE TABLE request_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, source_usage_id INTEGER, created_at TEXT NOT NULL, request_id TEXT NOT NULL DEFAULT '', client TEXT NOT NULL DEFAULT 'unknown', method TEXT NOT NULL, path TEXT NOT NULL, provider TEXT NOT NULL DEFAULT 'unknown', credential_id TEXT NOT NULL DEFAULT '', model TEXT NOT NULL DEFAULT 'unknown', resolved_model TEXT, status_code INTEGER NOT NULL DEFAULT 0, duration_ms INTEGER NOT NULL DEFAULT 0, input_tokens INTEGER NOT NULL DEFAULT 0, output_tokens INTEGER NOT NULL DEFAULT 0, cache_read_tokens INTEGER NOT NULL DEFAULT 0, cache_write_tokens INTEGER NOT NULL DEFAULT 0, total_tokens INTEGER NOT NULL DEFAULT 0, cost_usd REAL)`);
      legacy.prepare("INSERT INTO request_logs (created_at, request_id, method, path, provider, model, resolved_model, input_tokens, output_tokens, total_tokens) VALUES (?, 'null-resolved', 'POST', '/v1/messages', 'alpha', 'known-model', NULL, 10, 1, 11)").run(new Date().toISOString());
    } finally {
      legacy.close();
    }
    const store = new UsageStore(path.join(dir, "usage.sqlite"), { loadPriceCatalog: async () => {}, priceCatalogNeedsRefresh: () => true, requestLogDbFile: logFile });
    await store.getStats("24h", { includeProxy: true });
    assert.deepEqual({ ...(await store.getDatabase()).prepare("SELECT model, price_model FROM usage_events WHERE request_id = 'null-resolved'").get() }, { model: "known-model", price_model: "" });
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a long prompt's log row whose tokens arrive after its price takes the tier its usage row takes, in every order of price update and trace", async () => {
  const dir = mkdtempSync(path.join(testTempRoot, "llmr-usage-sweep-late-tokens-tier-"));
  const logs = new RequestLogStore(path.join(dir, "request-logs.sqlite"));
  const usage = new UsageStore(path.join(dir, "usage.sqlite"), { loadPriceCatalog: async () => {}, priceCatalogNeedsRefresh: () => false });
  try {
    const tiered = {
      price: {
        pricing: { inputUsdPerMillionTokens: 1, outputUsdPerMillionTokens: 2 },
        source: "models.dev",
        tiers: [{ abovePromptTokens: 100_000, pricing: { inputUsdPerMillionTokens: 3, outputUsdPerMillionTokens: 6 } }]
      },
      state: "priced"
    };
    const longBody = '{"usage":{"input_tokens":150000,"output_tokens":0}}';
    await usage.record({ ...event, price: tiered, requestId: "usage-row", usage: { inputTokens: 150_000 } });
    const usageCost = (await usage.getDatabase()).prepare("SELECT cost_usd FROM usage_events WHERE request_id = 'usage-row'").get().cost_usd;
    assert.ok(Math.abs(usageCost - 0.45) < 1e-12, "the usage row takes the tier");

    const now = new Date().toISOString();
    let sequence = 0;
    const record = (requestId, price, responseBodyText) => ({
      eventId: `${requestId}-event`,
      input: { completedAt: now, durationMs: 1, method: "POST", model: "known-model", path: "/v1/messages", price, providerName: "alpha", requestBody: Buffer.from("{}"), requestHeaders: {}, requestId, responseBodyText, responseHeaders: {}, startedAt: now, statusCode: 200, url: "http://127.0.0.1:3456/v1/messages" },
      kind: "record",
      sequence: sequence += 1
    });
    const trace = (requestId) => ({ input: { requestId, responseBodyText: longBody }, kind: "raw-trace-update", sequence: sequence += 1 });
    const priceUpdate = (requestId) => ({ input: [{ price: tiered, requestId }], kind: "price-update", sequence: sequence += 1 });

    await logs.writeBatch([record("priced-no-tokens", tiered, "{}")]);
    await logs.writeBatch([trace("priced-no-tokens")]);
    await logs.writeBatch([record("waiting-no-tokens", { state: "no-catalog" }, "{}")]);
    await logs.writeBatch([priceUpdate("waiting-no-tokens")]);
    await logs.writeBatch([trace("waiting-no-tokens")]);
    const shortBody = '{"usage":{"input_tokens":50000,"output_tokens":0}}';
    await logs.writeBatch([record("update-then-trace", { state: "no-catalog" }, shortBody)]);
    await logs.writeBatch([priceUpdate("update-then-trace")]);
    await logs.writeBatch([trace("update-then-trace")]);
    await logs.writeBatch([record("trace-then-update", { state: "no-catalog" }, shortBody)]);
    await logs.writeBatch([trace("trace-then-update")]);
    await logs.writeBatch([priceUpdate("trace-then-update")]);

    const logCost = async (requestId) => (await logs.getDatabase()).prepare("SELECT cost_usd FROM request_logs WHERE request_id = ?").get(requestId).cost_usd;
    const ids = ["priced-no-tokens", "waiting-no-tokens", "update-then-trace", "trace-then-update"];
    const costs = Object.fromEntries(await Promise.all(ids.map(async (requestId) => [requestId, await logCost(requestId)])));
    assert.deepEqual(costs, Object.fromEntries(ids.map((requestId) => [requestId, usageCost])));
  } finally {
    await logs.close();
    removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]);
  }
});

test("a trace's cache reads count toward the tier, as they do for the usage row", async () => {
  const dir = mkdtempSync(path.join(testTempRoot, "llmr-usage-sweep-cache-tier-"));
  const logs = new RequestLogStore(path.join(dir, "request-logs.sqlite"));
  const usage = new UsageStore(path.join(dir, "usage.sqlite"), { loadPriceCatalog: async () => {}, priceCatalogNeedsRefresh: () => false });
  try {
    const tiered = { price: { pricing: { cacheReadUsdPerMillionTokens: 0.1, inputUsdPerMillionTokens: 1, outputUsdPerMillionTokens: 2 }, source: "models.dev", tiers: [{ abovePromptTokens: 100_000, pricing: { cacheReadUsdPerMillionTokens: 0.3, inputUsdPerMillionTokens: 3, outputUsdPerMillionTokens: 6 } }] }, state: "priced" };
    await usage.record({ ...event, price: tiered, requestId: "usage-row", usage: { cacheReadTokens: 60_000, inputTokens: 60_000 } });
    const usageCost = (await usage.getDatabase()).prepare("SELECT cost_usd FROM usage_events WHERE request_id = 'usage-row'").get().cost_usd;
    const now = new Date().toISOString();
    await logs.writeBatch([{ eventId: "e", input: { completedAt: now, durationMs: 1, method: "POST", model: "known-model", path: "/v1/messages", price: tiered, providerName: "alpha", requestBody: Buffer.from("{}"), requestHeaders: {}, requestId: "log-row", responseBodyText: "{}", responseHeaders: {}, startedAt: now, statusCode: 200, url: "http://127.0.0.1:3456/v1/messages" }, kind: "record", sequence: 1 }]);
    await logs.writeBatch([{ input: { requestId: "log-row", responseBodyText: '{"usage":{"cache_read_input_tokens":60000,"input_tokens":60000,"output_tokens":0}}' }, kind: "raw-trace-update", sequence: 2 }]);
    const logCost = (await logs.getDatabase()).prepare("SELECT cost_usd FROM request_logs WHERE request_id = 'log-row'").get().cost_usd;
    assert.ok(Math.abs(logCost - usageCost) < 1e-12, `log ${logCost} usage ${usageCost}`);
  } finally {
    await logs.close();
    removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]);
  }
});

test("a log row whose pricing_json is the old flat shape is re-priced by a trace at its stored price", async () => {
  const dir = mkdtempSync(path.join(testTempRoot, "llmr-usage-sweep-old-flat-"));
  const logs = new RequestLogStore(path.join(dir, "request-logs.sqlite"));
  try {
    const now = new Date().toISOString();
    await logs.writeBatch([{
      eventId: "flat-event",
      input: { completedAt: now, durationMs: 1, method: "POST", model: "known-model", path: "/v1/messages", price: { state: "no-catalog" }, providerName: "alpha", requestBody: Buffer.from("{}"), requestHeaders: {}, requestId: "flat", responseBodyText: "{}", responseHeaders: {}, startedAt: now, statusCode: 200, url: "http://127.0.0.1:3456/v1/messages" },
      kind: "record",
      sequence: 1
    }]);
    (await logs.getDatabase()).prepare("UPDATE request_logs SET cost_source = 'models.dev', pricing_json = ? WHERE request_id = 'flat'")
      .run(JSON.stringify({ inputUsdPerMillionTokens: 3, outputUsdPerMillionTokens: 6 }));
    await logs.writeBatch([{ input: { requestId: "flat", responseBodyText: '{"usage":{"input_tokens":150000,"output_tokens":0}}' }, kind: "raw-trace-update", sequence: 2 }]);
    const row = { ...(await logs.getDatabase()).prepare("SELECT cost_source, cost_usd FROM request_logs WHERE request_id = 'flat'").get() };
    assert.equal(row.cost_source, "models.dev");
    assert.ok(Math.abs(row.cost_usd - 0.45) < 1e-12, `cost ${row.cost_usd}`);
  } finally {
    await logs.close();
    removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]);
  }
});

const logRecord = (requestId, price, sequence) => {
  const now = new Date().toISOString();
  return { eventId: `${requestId}-event`, input: { completedAt: now, durationMs: 1, method: "POST", model: "known-model", path: "/v1/messages", price, providerName: "alpha", requestBody: Buffer.from("{}"), requestHeaders: {}, requestId, responseBodyText: "{}", responseHeaders: {}, startedAt: now, statusCode: 200, url: "http://127.0.0.1:3456/v1/messages" }, kind: "record", sequence };
};

test("a trace's cache writes count toward the tier, as they do for the usage row", async () => {
  const dir = mkdtempSync(path.join(testTempRoot, "llmr-usage-sweep-cache-write-tier-"));
  const logs = new RequestLogStore(path.join(dir, "request-logs.sqlite"));
  const usage = new UsageStore(path.join(dir, "usage.sqlite"), { loadPriceCatalog: async () => {}, priceCatalogNeedsRefresh: () => false });
  try {
    const tiered = { price: { pricing: { cacheWriteUsdPerMillionTokens: 1.25, inputUsdPerMillionTokens: 1, outputUsdPerMillionTokens: 2 }, source: "models.dev", tiers: [{ abovePromptTokens: 100_000, pricing: { cacheWriteUsdPerMillionTokens: 3.75, inputUsdPerMillionTokens: 3, outputUsdPerMillionTokens: 6 } }] }, state: "priced" };
    await usage.record({ ...event, price: tiered, requestId: "usage-row", usage: { cacheWriteTokens: 60_000, inputTokens: 60_000 } });
    const usageCost = (await usage.getDatabase()).prepare("SELECT cost_usd FROM usage_events WHERE request_id = 'usage-row'").get().cost_usd;
    assert.ok(Math.abs(usageCost - 0.405) < 1e-12, `the usage row takes the tier: ${usageCost}`);
    await logs.writeBatch([logRecord("log-row", tiered, 1)]);
    await logs.writeBatch([{ input: { requestId: "log-row", responseBodyText: '{"usage":{"cache_creation_input_tokens":60000,"input_tokens":60000,"output_tokens":0}}' }, kind: "raw-trace-update", sequence: 2 }]);
    const logCost = (await logs.getDatabase()).prepare("SELECT cost_usd FROM request_logs WHERE request_id = 'log-row'").get().cost_usd;
    assert.ok(Math.abs(logCost - usageCost) < 1e-12, `log ${logCost} usage ${usageCost}`);
  } finally {
    await logs.close();
    removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]);
  }
});

test("a log row whose cost_source is not a price source keeps its cost when a trace brings tokens", async () => {
  const dir = mkdtempSync(path.join(testTempRoot, "llmr-usage-sweep-unknown-source-"));
  const logs = new RequestLogStore(path.join(dir, "request-logs.sqlite"));
  try {
    let sequence = 0;
    for (const source of ["", "unpriced", "something-new"]) {
      const requestId = `source-${source || "empty"}`;
      await logs.writeBatch([logRecord(requestId, { state: "no-catalog" }, sequence += 1)]);
      (await logs.getDatabase()).prepare("UPDATE request_logs SET cost_source = ?, pricing_json = ? WHERE request_id = ?")
        .run(source, JSON.stringify({ inputUsdPerMillionTokens: 3, outputUsdPerMillionTokens: 6 }), requestId);
      await logs.writeBatch([{ input: { requestId, responseBodyText: '{"usage":{"input_tokens":150000,"output_tokens":0}}' }, kind: "raw-trace-update", sequence: sequence += 1 }]);
      const row = { ...(await logs.getDatabase()).prepare("SELECT cost_source, cost_usd, input_tokens FROM request_logs WHERE request_id = ?").get(requestId) };
      assert.deepEqual(row, { cost_source: source, cost_usd: null, input_tokens: 150_000 });
    }
  } finally {
    await logs.close();
    removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]);
  }
});

test("a stored tier with a size of 0 or an incomplete price is skipped, and the row is re-priced at its base price", async () => {
  const dir = mkdtempSync(path.join(testTempRoot, "llmr-usage-sweep-bad-stored-tier-"));
  const logs = new RequestLogStore(path.join(dir, "request-logs.sqlite"));
  try {
    const base = { inputUsdPerMillionTokens: 1, outputUsdPerMillionTokens: 2 };
    const shapes = {
      "size-0": [{ abovePromptTokens: 0, pricing: { inputUsdPerMillionTokens: 3, outputUsdPerMillionTokens: 6 } }],
      "half-a-price": [{ abovePromptTokens: 100_000, pricing: { inputUsdPerMillionTokens: 3 } }],
      "not-a-record": ["tier", null, { abovePromptTokens: "100000", pricing: { inputUsdPerMillionTokens: 3, outputUsdPerMillionTokens: 6 } }]
    };
    let sequence = 0;
    for (const [requestId, tiers] of Object.entries(shapes)) {
      await logs.writeBatch([logRecord(requestId, { state: "no-catalog" }, sequence += 1)]);
      (await logs.getDatabase()).prepare("UPDATE request_logs SET cost_source = 'models.dev', pricing_json = ? WHERE request_id = ?").run(JSON.stringify({ ...base, tiers }), requestId);
      await logs.writeBatch([{ input: { requestId, responseBodyText: '{"usage":{"input_tokens":150000,"output_tokens":0}}' }, kind: "raw-trace-update", sequence: sequence += 1 }]);
      const cost = (await logs.getDatabase()).prepare("SELECT cost_usd FROM request_logs WHERE request_id = ?").get(requestId).cost_usd;
      assert.ok(typeof cost === "number" && Math.abs(cost - 0.15) < 1e-12, `${requestId}: ${cost}`);
    }
  } finally {
    await logs.close();
    removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]);
  }
});

const refused = { accepted: false, degraded: false, reason: "queue_full" };

function captureWarnings() {
  const warn = console.warn;
  const warnings = [];
  console.warn = (message) => warnings.push(String(message));
  return { restore: () => { console.warn = warn; }, warnings };
}

async function seedWaiting(store, count, costSource = "") {
  (await store.getDatabase()).prepare(`
    WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?)
    INSERT INTO usage_events (created_at, request_id, method, path, model, provider, input_tokens, total_tokens, cost_source)
    SELECT ?, 'row-' || i, 'POST', '/v1/messages', 'known-model', 'alpha', 10, 10, ? FROM n
  `).run(count, new Date().toISOString(), costSource);
}

test("a page the request log refuses is offered again by the next read with the catalog fresh, and the refusal is warned once", async () => {
  const { restore, warnings } = captureWarnings();
  const { dir, row, store } = open("llmr-usage-sweep-refused-read-", { priceCatalogNeedsRefresh: () => false });
  try {
    const offered = [];
    let refuse = true;
    store.connectPricing({
      enqueueRequestLogPrices: (updates) => {
        offered.push(...updates.map((update) => update.requestId));
        return refuse ? refused : { accepted: true, degraded: false };
      },
      resolvePrice: () => price
    });
    await store.record({ ...event, requestId: "waiting" });
    await until(() => offered.length === 1);
    await settle();
    await store.getStats("24h");
    await until(() => offered.length === 2);
    await settle();
    assert.deepEqual(offered, ["waiting", "waiting"]);
    assert.deepEqual(row("waiting"), { cost_source: "", cost_usd: null });
    assert.deepEqual(warnings.filter((warning) => warning.includes("refused")), ["[usage] The request log refused 1 price update (queue_full); the rows wait for the next read."]);
    refuse = false;
    await store.getStats("24h");
    await until(() => row("waiting").cost_usd !== null);
    assert.deepEqual(row("waiting"), { cost_source: "litellm", cost_usd: 1 });
    assert.deepEqual(offered, ["waiting", "waiting", "waiting"]);
  } finally {
    restore();
    removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]);
  }
});

test("a refusal on a later page still tells listeners about the earlier page it priced", async () => {
  const { restore } = captureWarnings();
  const { dir, query, store } = open("llmr-usage-sweep-refused-second-page-");
  let recorded = 0;
  const stop = onUsageRecorded(() => { recorded += 1; });
  try {
    await seedWaiting(store, 600);
    const offered = [];
    store.connectPricing({
      enqueueRequestLogPrices: (updates) => {
        offered.push(updates.length);
        return offered.length === 1 ? { accepted: true, degraded: false } : refused;
      },
      resolvePrice: () => price
    });
    await store.getStats("24h");
    await until(() => offered.length === 2);
    await settle();
    assert.deepEqual(offered, [500, 100]);
    assert.equal(query("SELECT COUNT(*) AS priced FROM usage_events WHERE cost_usd IS NOT NULL")[0].priced, 500);
    assert.equal(recorded, 1);
  } finally {
    stop();
    restore();
    removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]);
  }
});

test("a refused page ends the sweep, and a sweep that priced nothing it kept tells no listener", async () => {
  const { restore } = captureWarnings();
  const { dir, query, store } = open("llmr-usage-sweep-refused-stops-");
  let recorded = 0;
  const stop = onUsageRecorded(() => { recorded += 1; });
  try {
    await seedWaiting(store, 601);
    const offered = [];
    store.connectPricing({
      enqueueRequestLogPrices: (updates) => {
        offered.push(updates.length);
        return refused;
      },
      resolvePrice: () => price
    });
    await store.getStats("24h");
    await until(() => offered.length === 1);
    await settle();
    assert.deepEqual(offered, [500]);
    assert.equal(query("SELECT COUNT(*) AS waiting FROM usage_events WHERE cost_usd IS NULL AND cost_source = ''")[0].waiting, 601);
    assert.equal(recorded, 0);
  } finally {
    stop();
    restore();
    removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]);
  }
});

test("a refused page leaves a row another connection priced meanwhile with that price", async () => {
  const { restore } = captureWarnings();
  const dir = mkdtempSync(path.join(testTempRoot, "llmr-usage-sweep-refused-race-"));
  const file = path.join(dir, "usage.sqlite");
  const other = () => createBetterSqliteDatabase(file);
  try {
    const store = new UsageStore(file, {
      estimateCost: (input) => {
        if (!input.pricing) return undefined;
        if (input.model === "raced") {
          const database = other();
          try {
            database.prepare("UPDATE usage_events SET cost_usd = 2, cost_source = 'custom' WHERE request_id = 'raced'").run();
          } finally {
            database.close();
          }
        }
        return { amountUsd: 1, source: "litellm" };
      },
      loadPriceCatalog: async () => {},
      priceCatalogNeedsRefresh: () => true
    });
    let outcome = { state: "no-catalog" };
    const offered = [];
    store.connectPricing({
      enqueueRequestLogPrices: (updates) => {
        offered.push(...updates.map((update) => update.requestId));
        return refused;
      },
      resolvePrice: () => outcome
    });
    await store.record({ ...event, model: "raced", requestId: "raced" });
    await store.record({ ...event, requestId: "plain" });
    await settle();
    outcome = price;
    await store.getStats("24h");
    await until(() => offered.length === 1);
    await settle();
    const database = other();
    try {
      const rows = database.prepare("SELECT request_id, cost_source, cost_usd FROM usage_events ORDER BY request_id").all().map((row) => ({ ...row }));
      assert.deepEqual(rows, [
        { cost_source: "", cost_usd: null, request_id: "plain" },
        { cost_source: "custom", cost_usd: 2, request_id: "raced" }
      ]);
    } finally {
      database.close();
    }
    assert.deepEqual(offered, ["plain"]);
  } finally {
    restore();
    removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]);
  }
});

test("a refused page puts back each row's own cost source", async () => {
  const { restore } = captureWarnings();
  const { dir, query, store } = open("llmr-usage-sweep-refused-source-");
  try {
    await seedWaiting(store, 1, "request_log");
    let offers = 0;
    store.connectPricing({ enqueueRequestLogPrices: () => { offers += 1; return refused; }, resolvePrice: () => price });
    await store.getStats("24h");
    await until(() => offers === 1);
    await settle();
    assert.deepEqual(query("SELECT cost_source, cost_usd FROM usage_events WHERE request_id = 'row-1'")[0], { cost_source: "request_log", cost_usd: null });
  } finally {
    restore();
    removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]);
  }
});

test("a row no catalog listed is priced by the first sweep after a catalog load, and read by no sweep before it", async () => {
  let version = "first";
  const { dir, row, store } = open("llmr-usage-sweep-unlisted-", { priceCatalogVersion: () => version });
  try {
    const sent = [];
    let listed = false;
    let resolved = 0;
    store.connectPricing({
      enqueueRequestLogPrices: (updates) => sent.push(...updates),
      resolvePrice: (_provider, model) => {
        if (model !== "new-model") return price;
        resolved += 1;
        return listed ? price : { state: "unpriced" };
      }
    });
    await store.record({ ...event, model: "new-model", price: { state: "unpriced" }, requestId: "at-write" });
    await store.record({ ...event, model: "new-model", requestId: "at-sweep" });
    await until(() => row("at-sweep").cost_source !== "");
    assert.deepEqual([row("at-write"), row("at-sweep")], [{ cost_source: "unpriced", cost_usd: null }, { cost_source: "unpriced", cost_usd: null }]);
    assert.deepEqual(sent, [{ price: { state: "unpriced" }, requestId: "at-sweep" }]);

    listed = true;
    const before = resolved;
    await store.record({ ...event, requestId: "same-catalog" });
    await until(() => row("same-catalog").cost_usd !== null);
    assert.equal(resolved, before, "a sweep with the same catalog does not read a marked row");
    assert.equal(row("at-write").cost_usd, null);

    version = "second";
    await store.record({ ...event, requestId: "after-load" });
    await until(() => row("at-write").cost_usd !== null && row("at-sweep").cost_usd !== null);
    assert.deepEqual([row("at-write"), row("at-sweep")], [{ cost_source: "litellm", cost_usd: 1 }, { cost_source: "litellm", cost_usd: 1 }]);
    assert.deepEqual(sent.filter((update) => update.price.state === "priced").map((update) => update.requestId).sort(), ["after-load", "at-sweep", "at-write", "same-catalog"]);
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a catalog load that still does not list a marked row's model reads it once, writes nothing and sends nothing", async () => {
  let version = "first";
  const { dir, row, store } = open("llmr-usage-sweep-still-unlisted-", { priceCatalogVersion: () => version });
  try {
    const sent = [];
    let resolved = 0;
    let recorded = 0;
    const stop = onUsageRecorded(() => { recorded += 1; });
    store.connectPricing({
      enqueueRequestLogPrices: (updates) => sent.push(...updates),
      resolvePrice: () => {
        resolved += 1;
        return { state: "unpriced" };
      }
    });
    await store.record({ ...event, price: { state: "unpriced" }, requestId: "unlisted" });
    const afterRecord = recorded;
    version = "second";
    await store.getStats("24h");
    await until(() => resolved > 0);
    await settle();
    await store.getStats("24h");
    await settle();
    stop();
    assert.equal(resolved, 1);
    assert.deepEqual(row("unlisted"), { cost_source: "unpriced", cost_usd: null });
    assert.deepEqual(sent, []);
    assert.equal(recorded, afterRecord);
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a stats read after a catalog load prices a row no catalog listed, with the catalog not due", async () => {
  let version = "first";
  const { dir, row, store } = open("llmr-usage-sweep-unlisted-read-", { priceCatalogNeedsRefresh: () => false, priceCatalogVersion: () => version });
  try {
    store.connectPricing({ enqueueRequestLogPrices: () => undefined, resolvePrice: () => price });
    await store.record({ ...event, price: { state: "unpriced" }, requestId: "unlisted" });
    await store.getStats("24h");
    await settle();
    assert.deepEqual(row("unlisted"), { cost_source: "unpriced", cost_usd: null });
    version = "second";
    await store.getStats("24h");
    await until(() => row("unlisted").cost_usd !== null);
    assert.deepEqual(row("unlisted"), { cost_source: "litellm", cost_usd: 1 });
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a database from before the second mark: an old mark on a row whose price gives no amount is read once more and becomes the mark that is never read", async () => {
  let version = "first";
  const { dir, file, row, store } = open("llmr-usage-sweep-old-mark-", { priceCatalogVersion: () => version });
  try {
    const sent = [];
    let resolved = 0;
    store.connectPricing({
      enqueueRequestLogPrices: (updates) => sent.push(...updates),
      resolvePrice: (_provider, model) => {
        if (model !== "old-model") return price;
        resolved += 1;
        return { price: { pricing: { inputUsdPerMillionTokens: 0, outputUsdPerMillionTokens: 5 }, source: "models.dev" }, state: "priced" };
      }
    });
    await store.record({ ...event, requestId: "seed" });
    await until(() => row("seed").cost_usd !== null);
    const database = createBetterSqliteDatabase(file);
    try {
      database.prepare("INSERT INTO usage_events (created_at, request_id, method, path, model, provider, input_tokens, total_tokens, cost_source) VALUES (?, 'old', 'POST', '/v1/messages', 'old-model', 'alpha', 10, 10, 'unpriced')").run(new Date().toISOString());
    } finally {
      database.close();
    }
    for (const next of ["second", "third"]) {
      version = next;
      await store.record({ ...event, requestId: `after-${next}` });
      await until(() => row(`after-${next}`).cost_usd !== null);
    }
    assert.deepEqual(row("old"), { cost_source: "no-amount", cost_usd: null });
    assert.equal(resolved, 1);
    assert.deepEqual(sent.filter((update) => update.requestId === "old"), []);
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a refused page of retried rows puts their mark back, and the next read tries that page again until the log takes it", async () => {
  let version = "first";
  const { dir, row, store } = open("llmr-usage-sweep-unlisted-refused-", { priceCatalogNeedsRefresh: () => false, priceCatalogVersion: () => version });
  const warn = console.warn;
  console.warn = () => {};
  try {
    let accept = false;
    let resolved = 0;
    store.connectPricing({
      enqueueRequestLogPrices: () => ({ accepted: accept, reason: "queue_full" }),
      resolvePrice: () => {
        resolved += 1;
        return price;
      }
    });
    await store.record({ ...event, price: { state: "unpriced" }, requestId: "unlisted" });
    version = "second";
    await store.getStats("24h");
    await until(() => resolved > 0);
    await settle();
    assert.deepEqual([resolved, row("unlisted")], [1, { cost_source: "unpriced", cost_usd: null }]);
    await store.getStats("24h");
    await settle();
    assert.deepEqual([resolved, row("unlisted")], [2, { cost_source: "unpriced", cost_usd: null }], "a read while the log refuses tries the page again");
    accept = true;
    await store.getStats("24h");
    await until(() => row("unlisted").cost_usd !== null);
    assert.deepEqual([resolved, row("unlisted")], [3, { cost_source: "litellm", cost_usd: 1 }]);
    await store.getStats("24h");
    await settle();
    assert.equal(resolved, 3, "a read after the retry finished does not start it again");
  } finally { console.warn = warn; removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a retry that throws is not repeated by the next read, and the next catalog load retries the rows once", async () => {
  let version = "first";
  const { dir, row, store } = open("llmr-usage-sweep-unlisted-throws-", { priceCatalogNeedsRefresh: () => false, priceCatalogVersion: () => version });
  const warn = console.warn;
  let warnings = 0;
  console.warn = () => { warnings += 1; };
  try {
    let fail = true;
    let resolved = 0;
    store.connectPricing({
      enqueueRequestLogPrices: () => undefined,
      resolvePrice: () => {
        resolved += 1;
        if (fail) throw new Error("resolver down");
        return price;
      }
    });
    await store.record({ ...event, price: { state: "unpriced" }, requestId: "unlisted" });
    version = "second";
    for (const next of [true, true, false, false]) {
      fail = next;
      await store.getStats("24h");
      await settle();
    }
    assert.deepEqual([resolved, warnings], [1, 1], "one attempt and one warning for the load");
    assert.deepEqual(row("unlisted"), { cost_source: "unpriced", cost_usd: null });
    version = "third";
    await store.getStats("24h");
    await until(() => row("unlisted").cost_usd !== null);
    assert.deepEqual(row("unlisted"), { cost_source: "litellm", cost_usd: 1 });
    assert.equal(resolved, 2);
  } finally { console.warn = warn; removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a retry the log refuses part way resumes at the refused page: no row read before it is read again, and a finished retry reads none", async () => {
  let version = "first";
  const { dir, file, query, row, store } = open("llmr-usage-sweep-unlisted-resume-", { priceCatalogNeedsRefresh: () => false, priceCatalogVersion: () => version });
  const warn = console.warn;
  console.warn = () => {};
  try {
    const resolved = { listed: 0, never: 0, waiting: 0 };
    let offers = 0;
    store.connectPricing({
      enqueueRequestLogPrices: () => ({ accepted: (offers += 1) !== 1, reason: "queue_full" }),
      resolvePrice: (_provider, model) => {
        if (model in resolved) resolved[model] += 1;
        if (model === "never") return { state: "unpriced" };
        return model === "waiting" ? { state: "no-catalog" } : price;
      }
    });
    await store.getStats("24h");
    let sequence = 0;
    const insert = (model, count, costSource) => {
      const database = createBetterSqliteDatabase(file);
      try {
        const statement = database.prepare("INSERT INTO usage_events (created_at, request_id, method, path, model, provider, input_tokens, total_tokens, cost_source) VALUES (?, ?, 'POST', '/v1/messages', ?, 'alpha', 10, 10, ?)");
        database.transaction(() => {
          for (let index = 0; index < count; index += 1) statement.run(new Date().toISOString(), `${model}-${(sequence += 1)}`, model, costSource);
        })();
      } finally {
        database.close();
      }
    };
    const pricedListed = () => query("SELECT COUNT(*) AS count FROM usage_events WHERE model = 'listed' AND cost_usd IS NOT NULL")[0].count;
    insert("never", 1, "unpriced");
    insert("listed", 700, "unpriced");
    insert("never", 500, "unpriced");
    version = "second";
    await store.getStats("24h");
    await until(() => offers > 0);
    await settle();
    assert.deepEqual([resolved, pricedListed()], [{ listed: 500, never: 500, waiting: 0 }, 0], "the first page is read, the second is refused");

    insert("waiting", 500, "");
    await store.getStats("24h");
    await until(() => pricedListed() === 700);
    await settle();
    assert.deepEqual([resolved, pricedListed()], [{ listed: 1_200, never: 501, waiting: 500 }, 700], "the next read starts at the refused page");

    await store.record({ ...event, requestId: "after" });
    await until(() => row("after").cost_usd !== null);
    await settle();
    assert.deepEqual(resolved, { listed: 1_200, never: 501, waiting: 1_000 }, "a sweep after the retry finished reads no marked row");
  } finally { console.warn = warn; removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a change to the user's prices has the next read retry the rows no catalog listed, once", async () => {
  const { dir, row, store } = open("llmr-usage-sweep-unlisted-user-price-", { priceCatalogNeedsRefresh: () => false, priceCatalogVersion: () => "only" });
  try {
    const userPrice = { price: { pricing: { inputUsdPerMillionTokens: 100_000, outputUsdPerMillionTokens: 0 }, source: "custom" }, state: "priced" };
    let priced = false;
    let resolved = 0;
    store.connectPricing({
      enqueueRequestLogPrices: () => undefined,
      resolvePrice: (_provider, model) => {
        resolved += 1;
        return priced && model === "private-model" ? userPrice : { state: "unpriced" };
      }
    });
    await store.record({ ...event, model: "private-model", price: { state: "unpriced" }, requestId: "private" });
    await store.record({ ...event, model: "other-model", price: { state: "unpriced" }, requestId: "other" });
    await store.getStats("24h");
    await settle();
    assert.equal(resolved, 0, "with the same catalog no read retries a marked row");
    priced = true;
    store.retryUnlistedPrices();
    await store.getStats("24h");
    await until(() => row("private").cost_usd !== null);
    await settle();
    assert.deepEqual([resolved, row("private"), row("other")], [2, { cost_source: "custom", cost_usd: 1 }, { cost_source: "unpriced", cost_usd: null }]);
    await store.getStats("24h");
    await settle();
    assert.equal(resolved, 2, "the next read does not retry them again");
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a row the sweep prices more than a day after its request is an estimate in the totals, whether it waited on a catalog or no catalog listed it, and a row priced within a day keeps its list price", async () => {
  let version = "first";
  const { dir, row, store } = open("llmr-usage-sweep-priced-late-", { priceCatalogVersion: () => version });
  try {
    let outcome = { state: "no-catalog" };
    store.connectPricing({ enqueueRequestLogPrices: () => undefined, resolvePrice: () => outcome });
    const ago = (ms) => new Date(Date.now() - ms).toISOString();
    const day = 24 * 60 * 60 * 1000;
    await store.record({ ...event, createdAt: ago(3 * day), requestId: "waited" });
    await store.record({ ...event, createdAt: ago(3 * day), price: { state: "unpriced" }, requestId: "unlisted" });
    await store.record({ ...event, createdAt: ago(day - 60_000), requestId: "same-day" });
    await settle();
    outcome = price;
    version = "second";
    await store.getStats("7d");
    await until(() => ["waited", "unlisted", "same-day"].every((requestId) => row(requestId).cost_usd !== null));
    const stats = await store.getStats("7d");
    assert.deepEqual([stats.totals.costUsd, stats.totals.estimatedCostUsd], [3, 2]);
    assert.deepEqual(stats.recentRequests.map((request) => request.estimatedCostUsd), [0, 1, 1]);
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a Logs row that took its price more than a day after its request is copied into the totals as an estimate", async () => {
  const dir = mkdtempSync(path.join(testTempRoot, "llmr-usage-sweep-copied-late-"));
  const logFile = path.join(dir, "request-logs.sqlite");
  const logs = new RequestLogStore(logFile);
  try {
    const startedAt = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
    await logs.writeBatch([{ eventId: "late-event", input: { completedAt: startedAt, durationMs: 1, method: "POST", model: "known-model", path: "/v1/messages", price: { state: "no-catalog" }, providerName: "alpha", requestBody: Buffer.from("{}"), requestHeaders: {}, requestId: "late", responseBodyText: '{"usage":{"input_tokens":10,"output_tokens":0}}', responseHeaders: {}, startedAt, statusCode: 200, url: "http://127.0.0.1/v1/messages" }, kind: "record", sequence: 1 }]);
    await logs.writeBatch([{ input: [{ price, requestId: "late" }], kind: "price-update", sequence: 2 }]);
    const store = new UsageStore(path.join(dir, "usage.sqlite"), { loadPriceCatalog: async () => {}, priceCatalogNeedsRefresh: () => false, requestLogDbFile: logFile });
    const stats = await store.getStats("7d", { includeProxy: true });
    assert.deepEqual([stats.totals.costUsd, stats.totals.estimatedCostUsd], [1, 1]);
  } finally { await logs.close(); removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});


test("a row put back after a refused offer keeps that write's time only until its next price, which writes its own", async () => {
  const { dir, file, row, store } = open("llmr-usage-sweep-put-back-time-");
  try {
    store.connectPricing({ enqueueRequestLogPrices: () => undefined, resolvePrice: () => price });
    await store.getStats("7d");
    const createdAt = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
    const database = createBetterSqliteDatabase(file);
    try {
      database.prepare("INSERT INTO usage_events (created_at, request_id, method, path, model, provider, input_tokens, total_tokens, priced_at) VALUES (?, 'put-back', 'POST', '/v1/messages', 'known-model', 'alpha', 10, 10, ?)")
        .run(createdAt, new Date(Date.parse(createdAt) + 60_000).toISOString());
    } finally {
      database.close();
    }
    await store.getStats("7d");
    await until(() => row("put-back").cost_usd !== null);
    const stats = await store.getStats("7d");
    assert.deepEqual([stats.totals.costUsd, stats.totals.estimatedCostUsd, stats.recentRequests[0].estimatedCostUsd], [1, 1, 1]);
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a retry whose page throws ends, so the rows recorded after it are priced and the row that threw is not read again before the next catalog load", async () => {
  let version = "first";
  const { dir, row, store } = open("llmr-usage-sweep-unlisted-throws-ends-", { priceCatalogNeedsRefresh: () => false, priceCatalogVersion: () => version });
  const warn = console.warn;
  let warnings = 0;
  console.warn = () => { warnings += 1; };
  try {
    store.connectPricing({
      enqueueRequestLogPrices: () => ({ accepted: true }),
      resolvePrice: (_provider, model) => {
        if (model === "bad") throw new Error("rule threw");
        return price;
      }
    });
    await store.record({ ...event, model: "bad", price: { state: "unpriced" }, requestId: "bad" });
    version = "second";
    await store.getStats("24h");
    await settle();
    for (const requestId of ["wait-0", "wait-1", "wait-2"]) {
      await store.record({ ...event, requestId });
      await until(() => row(requestId).cost_usd !== null);
      assert.deepEqual(row(requestId), { cost_source: "litellm", cost_usd: 1 }, requestId);
    }
    assert.equal(warnings, 1, "one warning for the load");
    assert.deepEqual(row("bad"), { cost_source: "unpriced", cost_usd: null });
  } finally { console.warn = warn; removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});
