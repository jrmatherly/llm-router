import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { costBasisFor, listedCostSources, pricedLateFor, totalCostBasis } from "@llmr/core/contracts/app.ts";
import { RequestLogStore } from "@llmr/core/observability/request-log-store.ts";
import { UsageStore } from "@llmr/core/usage/store.ts";
import { removeTestDir, testTempRoot } from "../../support/test-temp-dir.mjs";

globalThis.fetch = async () => {
  throw new Error("cost-basis tests do not reach the network");
};

const costFields = (totals) => ({
  estimatedCostUsd: totals.estimatedCostUsd,
  pricedRequestCount: totals.pricedRequestCount,
  unpricedRequestCount: totals.unpricedRequestCount
});

async function usageStoreWithRows(prefix, rows) {
  const dir = mkdtempSync(path.join(testTempRoot, prefix));
  const store = new UsageStore(path.join(dir, "usage.sqlite"));
  const database = await store.getDatabase();
  const insert = database.prepare(`
    INSERT INTO usage_events (created_at, request_id, client, method, path, model, logical_model, provider, status_code, duration_ms,
      input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, total_tokens, cost_usd, cost_source, service_tier)
    VALUES (?, ?, 'test', 'POST', '/v1/messages', ?, ?, 'alpha', 200, 1, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  rows.forEach((row, index) => {
    const tokens = { cacheRead: 0, cacheWrite: 0, input: 0, output: 0, total: 0, ...row.tokens };
    insert.run(new Date(Date.now() - index).toISOString(), `row-${index}`, row.model ?? `model-${index}`, row.model ?? `model-${index}`,
      tokens.input, tokens.output, tokens.cacheRead, tokens.cacheWrite, tokens.total, row.costUsd ?? null, row.costSource, row.serviceTier ?? "");
  });
  return { dir, store };
}

test("the SQL totals and the per-request rows give every stored source, cost and token shape the same basis", async () => {
  const sources = ["", "custom", ...listedCostSources, "models.dev-median", "gateway_billing", "request_log", "unpriced", "Custom", "something-new"];
  const costs = [undefined, 0, 0.5];
  const tokenShapes = [{ input: 10 }, { output: 3 }, { cacheRead: 7 }, { cacheWrite: 5 }, {}, { total: 12 }];
  for (const costSource of sources) {
    for (const costUsd of costs) {
      for (const tokens of tokenShapes) {
        for (const serviceTier of ["", "priority"]) {
          const { dir, store } = await usageStoreWithRows("llmr-usage-basis-matrix-test-", [{ costSource, costUsd, serviceTier, tokens }]);
          try {
            const stats = await store.getStats("24h", { includeProxy: true });
            const label = JSON.stringify({ costSource, costUsd, serviceTier, tokens });
            const billableTokens = Math.max((tokens.input ?? 0) + (tokens.output ?? 0) + (tokens.cacheRead ?? 0) + (tokens.cacheWrite ?? 0), tokens.total ?? 0);
            const basis = costBasisFor({ billableTokens, costSource, costUsd, serviceTier });
            const expected = {
              estimatedCostUsd: basis === "estimate" ? costUsd : 0,
              pricedRequestCount: basis !== undefined && basis !== "unknown" ? 1 : 0,
              unpricedRequestCount: basis === "unknown" ? 1 : 0
            };
            assert.deepEqual(costFields(stats.totals), expected, `SQL totals ${label}`);
            assert.deepEqual(costFields(stats.recentRequests[0]), expected, `recent request ${label}`);
            assert.deepEqual(costFields(stats.series.at(-1)), expected, `series point ${label}`);
            assert.deepEqual(costFields(stats.models[0]), expected, `model row ${label}`);
            assert.deepEqual(costFields(stats.clientModels[0]), expected, `client row ${label}`);
            assert.deepEqual(costFields(stats.providerModels[0]), expected, `provider row ${label}`);
          } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
        }
      }
    }
  }
});

test("series points, model rows, recent requests and the totals since a date all carry the same three cost figures", async () => {
  const rows = [
    { costSource: "models.dev", costUsd: 1, tokens: { input: 10 } },
    { costSource: "models.dev-median", costUsd: 0.25, tokens: { input: 10 } },
    { costSource: "gateway_billing", costUsd: 0.5, tokens: { output: 10 } },
    { costSource: "custom", costUsd: 0, tokens: { input: 10 } },
    { costSource: "unpriced", tokens: { input: 10 } },
    { costSource: "", tokens: { input: 10 } },
    { costSource: "", tokens: {} }
  ];
  const { dir, store } = await usageStoreWithRows("llmr-usage-basis-sum-test-", rows);
  try {
    const stats = await store.getStats("24h", { includeProxy: true });
    const expected = { estimatedCostUsd: 0.75, pricedRequestCount: 4, unpricedRequestCount: 2 };
    const summed = (items) => items.reduce((sum, item) => ({
      estimatedCostUsd: sum.estimatedCostUsd + item.estimatedCostUsd,
      pricedRequestCount: sum.pricedRequestCount + item.pricedRequestCount,
      unpricedRequestCount: sum.unpricedRequestCount + item.unpricedRequestCount
    }), { estimatedCostUsd: 0, pricedRequestCount: 0, unpricedRequestCount: 0 });
    assert.deepEqual(costFields(stats.totals), expected);
    assert.deepEqual(summed(stats.series), expected);
    assert.deepEqual(summed(stats.models), expected);
    assert.deepEqual(summed(stats.clientModels), expected);
    assert.deepEqual(summed(stats.providerModels), expected);
    assert.deepEqual(summed(stats.recentRequests), expected);
    assert.deepEqual(costFields(await store.getTotalsSince(new Date(Date.now() - 60_000), { includeProxy: true })), expected);
    assert.equal(totalCostBasis(stats.totals), "estimate");
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("an empty range and an empty series point carry zero for the three cost figures", async () => {
  const { dir, store } = await usageStoreWithRows("llmr-usage-basis-empty-test-", []);
  try {
    const stats = await store.getStats("24h", { includeProxy: true });
    const zero = { estimatedCostUsd: 0, pricedRequestCount: 0, unpricedRequestCount: 0 };
    assert.deepEqual(costFields(stats.totals), zero);
    assert.deepEqual(costFields(stats.series[0]), zero);
    assert.equal(totalCostBasis(stats.totals), undefined);
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

test("a row waiting for the catalog counts as a request without a price until the sweep prices it", async () => {
  const dir = mkdtempSync(path.join(testTempRoot, "llmr-usage-basis-waiting-test-"));
  try {
    let catalogLoaded = false;
    let releaseCatalog;
    const catalog = new Promise((resolve) => { releaseCatalog = resolve; });
    const store = new UsageStore(path.join(dir, "usage.sqlite"), { loadPriceCatalog: () => catalog, priceCatalogNeedsRefresh: () => !catalogLoaded });
    const price = { price: { pricing: { inputUsdPerMillionTokens: 100_000, outputUsdPerMillionTokens: 0 }, source: "models.dev-median" }, state: "priced" };
    store.connectPricing({ enqueueRequestLogPrices: () => undefined, resolvePrice: () => catalogLoaded ? price : { state: "no-catalog" } });
    await store.record({ durationMs: 1, method: "POST", model: "known-model", path: "/v1/messages", price: { state: "no-catalog" }, provider: "alpha", requestId: "waiting", statusCode: 200, usage: { inputTokens: 10 } });
    const waiting = await store.getStats("24h", { includeProxy: true });
    assert.deepEqual(costFields(waiting.totals), { estimatedCostUsd: 0, pricedRequestCount: 0, unpricedRequestCount: 1 });
    assert.equal(totalCostBasis(waiting.totals), "unknown");
    assert.equal(waiting.recentRequests[0].unpricedRequestCount, 1);

    catalogLoaded = true;
    releaseCatalog();
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if ((await store.getStats("24h", { includeProxy: true })).totals.pricedRequestCount === 1) break;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    const priced = await store.getStats("24h", { includeProxy: true });
    assert.deepEqual(costFields(priced.totals), { estimatedCostUsd: 1, pricedRequestCount: 1, unpricedRequestCount: 0 });
    assert.equal(totalCostBasis(priced.totals), "estimate");
  } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
});

function logRecord(requestId, responseBodyText, price, sequence, sessionId = "basis-session") {
  const now = new Date(Date.now() + sequence).toISOString();
  return {
    eventId: `${requestId}-event`,
    input: {
      completedAt: now,
      durationMs: 10,
      method: "POST",
      model: `${requestId}-model`,
      path: "/v1/messages",
      price,
      providerName: "basis-provider",
      requestBody: Buffer.from("{}"),
      requestHeaders: { "content-type": "application/json", "user-agent": "openai-codex test", "x-codex-session-id": sessionId },
      requestId,
      responseBodyText,
      responseHeaders: { "content-type": "application/json" },
      startedAt: now,
      statusCode: 200,
      url: "http://127.0.0.1:3456/v1/messages"
    },
    kind: "record",
    sequence
  };
}

const usage = '{"usage":{"input_tokens":1000000,"output_tokens":0}}';
const pricedBy = (source, inputUsdPerMillionTokens = 2) => ({ price: { pricing: { inputUsdPerMillionTokens, outputUsdPerMillionTokens: 8 }, source }, state: "priced" });

test("a log entry waiting for the catalog reads as unknown with an empty source, and a user price of 0 reads as the user's", async () => {
  const dir = mkdtempSync(path.join(testTempRoot, "llmr-log-basis-waiting-test-"));
  const store = new RequestLogStore(path.join(dir, "request-logs.sqlite"));
  try {
    await store.writeBatch([
      logRecord("waiting", usage, { state: "no-catalog" }, 1),
      logRecord("user-zero", usage, { price: { pricing: { inputUsdPerMillionTokens: 0, outputUsdPerMillionTokens: 0 }, source: "custom" }, state: "priced" }, 2),
      logRecord("litellm", usage, pricedBy("litellm"), 3),
      logRecord("openrouter", usage, pricedBy("openrouter"), 4),
      logRecord("cache-only", '{"usage":{"input_tokens":0,"output_tokens":0,"cache_read_input_tokens":1000000}}', { state: "unpriced" }, 5),
      logRecord("litellm-fast", '{"usage":{"input_tokens":1000000,"output_tokens":0,"speed":"fast"}}', pricedBy("litellm"), 7)
    ]);
    const page = await store.list({ pageSize: 10 });
    const byRequest = Object.fromEntries(page.items.map((item) => [item.requestId, [item.costBasis, item.costSource, item.costUsd]]));
    assert.equal((await store.getDetail({ id: page.items.find((item) => item.requestId === "litellm-fast").id })).serviceTier, "fast");
    assert.deepEqual(byRequest, {
      "cache-only": ["unknown", "unpriced", undefined],
      litellm: ["listed", "litellm", 2],
      "litellm-fast": ["estimate", "litellm", 2],
      openrouter: ["listed", "openrouter", 2],
      "user-zero": ["user", "custom", 0],
      waiting: ["unknown", "", undefined]
    });
    await store.writeBatch([{ input: [{ price: pricedBy("models.dev-median"), requestId: "waiting" }], kind: "price-update", sequence: 6 }]);
    const waiting = (await store.list({ pageSize: 10 })).items.find((item) => item.requestId === "waiting");
    assert.deepEqual([waiting.costBasis, waiting.costSource, waiting.costUsd], ["estimate", "models.dev-median", 2]);
  } finally {
    await store.close();
    removeTestDir(dir, ["request-logs.sqlite"]);
  }
});

test("Agent Analysis totals count each request by its basis, and the session's root run takes the total's basis", async () => {
  const dir = mkdtempSync(path.join(testTempRoot, "llmr-log-basis-analysis-test-"));
  const store = new RequestLogStore(path.join(dir, "request-logs.sqlite"));
  try {
    await store.writeBatch([
      logRecord("listed", usage, pricedBy("models.dev"), 1),
      logRecord("median", usage, pricedBy("models.dev-median", 0.5), 2),
      logRecord("unpriced", usage, { state: "unpriced" }, 3),
      logRecord("no-tokens", "{}", pricedBy("models.dev"), 4),
      logRecord("only-listed", usage, pricedBy("models.dev"), 5, "listed-session"),
      logRecord("only-unpriced", usage, { state: "unpriced" }, 6, "unpriced-session"),
      logRecord("listed-fast", '{"usage":{"input_tokens":1000000,"output_tokens":0,"speed":"fast"}}', pricedBy("models.dev"), 7, "fast-session")
    ]);
    const all = await store.analyze({ range: "30d" });
    assert.deepEqual(costFields(all.totals), { estimatedCostUsd: 2.5, pricedRequestCount: 4, unpricedRequestCount: 2 });
    assert.equal(all.totals.costUsd, 6.5);
    assert.deepEqual(costFields(all.agents[0]), costFields(all.totals));
    const analysis = await store.analyze({ range: "30d", sessionAgent: "codex", sessionId: "basis-session" });

    const sessions = Object.fromEntries(analysis.sessions.map((session) => [session.id, session]));
    assert.deepEqual(costFields(sessions["basis-session"]), { estimatedCostUsd: 0.5, pricedRequestCount: 2, unpricedRequestCount: 1 });
    assert.deepEqual(costFields(sessions["listed-session"]), { estimatedCostUsd: 0, pricedRequestCount: 1, unpricedRequestCount: 0 });
    assert.deepEqual(costFields(sessions["unpriced-session"]), { estimatedCostUsd: 0, pricedRequestCount: 0, unpricedRequestCount: 1 });

    const selected = analysis.selectedSession;
    assert.deepEqual(costFields(selected.totals), { estimatedCostUsd: 0.5, pricedRequestCount: 2, unpricedRequestCount: 1 });
    assert.deepEqual(Object.fromEntries(selected.requests.map((request) => [request.requestId, request.costBasis])), {
      listed: "listed",
      median: "estimate",
      "no-tokens": undefined,
      unpriced: "unknown"
    });
    const runs = selected.trace.runs;
    assert.equal(runs.find((run) => run.id === selected.trace.rootRunId).costBasis, "estimate");
    assert.deepEqual(runs.filter((run) => run.kind === "llm").map((run) => run.costBasis).sort(), ["estimate", "listed", "unknown", undefined].sort());

    const rootBasis = async (sessionId) => {
      const detail = (await store.analyze({ range: "30d", sessionAgent: "codex", sessionId })).selectedSession;
      return detail.trace.runs.find((run) => run.id === detail.trace.rootRunId).costBasis;
    };
    assert.equal(await rootBasis("listed-session"), undefined);
    assert.equal(await rootBasis("unpriced-session"), "unknown");
  } finally {
    await store.close();
    removeTestDir(dir, ["request-logs.sqlite"]);
  }
});

test("a stored cost on a request with no tokens counts in the totals by its source, and a total beside an unpriced request is an estimate, not a dash", async () => {
  const billedNoTokens = { costSource: "gateway_billing", costUsd: 0.5, tokens: {} };
  const alone = await usageStoreWithRows("llmr-usage-basis-no-token-cost-test-", [billedNoTokens]);
  const beside = await usageStoreWithRows("llmr-usage-basis-no-token-cost-beside-test-", [billedNoTokens, { costSource: "", tokens: { input: 10 } }]);
  try {
    const aloneTotals = (await alone.store.getStats("24h", { includeProxy: true })).totals;
    assert.deepEqual(costFields(aloneTotals), { estimatedCostUsd: 0.5, pricedRequestCount: 1, unpricedRequestCount: 0 });
    assert.equal(totalCostBasis(aloneTotals), "estimate");
    const besideTotals = (await beside.store.getStats("24h", { includeProxy: true })).totals;
    assert.deepEqual(costFields(besideTotals), { estimatedCostUsd: 0.5, pricedRequestCount: 1, unpricedRequestCount: 1 });
    assert.equal(totalCostBasis(besideTotals), "estimate");
    assert.equal(costBasisFor({ billableTokens: 0, costSource: "gateway_billing", costUsd: 0.5 }), "estimate");
    assert.equal(costBasisFor({ billableTokens: 0, costSource: "models.dev", costUsd: 0.5 }), "listed");
    assert.equal(costBasisFor({ billableTokens: 0, costSource: "custom", costUsd: 0.5 }), "user");
    assert.equal(costBasisFor({ billableTokens: 0, costSource: "gateway_billing", costUsd: 0 }), undefined);
    assert.equal(costBasisFor({ billableTokens: 0, costSource: "", costUsd: undefined }), undefined);
  } finally {
    removeTestDir(alone.dir, ["usage.sqlite", "request-logs.sqlite"]);
    removeTestDir(beside.dir, ["usage.sqlite", "request-logs.sqlite"]);
  }
});

test("a cost of exactly zero that is not the user's own is listed, not an estimate", () => {
  assert.equal(costBasisFor({ billableTokens: 10, costSource: "gateway_billing", costUsd: 0 }), "listed");
  assert.equal(costBasisFor({ billableTokens: 10, costSource: "gateway_billing", costUsd: 0.5 }), "estimate");
  assert.equal(costBasisFor({ billableTokens: 10, costSource: "custom", costUsd: 0 }), "user");
  assert.equal(costBasisFor({ billableTokens: 0, costSource: "gateway_billing", costUsd: 0 }), undefined);
});

test("a listed cost on a request that ran on a separately priced tier is an estimate, and a user's price is not", () => {
  const row = { billableTokens: 10, costUsd: 0.5 };
  assert.equal(costBasisFor({ ...row, costSource: "models.dev", serviceTier: "fast" }), "estimate");
  assert.equal(costBasisFor({ ...row, costSource: "models.dev", serviceTier: "" }), "listed");
  assert.equal(costBasisFor({ ...row, costSource: "models.dev" }), "listed");
  assert.equal(costBasisFor({ ...row, costSource: "custom", serviceTier: "fast" }), "user");
  assert.equal(costBasisFor({ billableTokens: 10, costSource: "", costUsd: undefined, serviceTier: "fast" }), "unknown");
});

test("a listed free request that ran on a separately priced tier stays listed at zero, with no tilde", () => {
  assert.equal(costBasisFor({ billableTokens: 10, costSource: "listed-free", costUsd: 0, serviceTier: "fast" }), "listed");
  assert.equal(costBasisFor({ billableTokens: 10, costSource: "models.dev", costUsd: 0, serviceTier: "priority" }), "listed");
});

test("a row priced more than a day after its request is an estimate in the SQL totals and in each row, unless its price is the user's or its cost is 0", async () => {
  const day = 24 * 60 * 60 * 1000;
  const createdAt = new Date(Date.now() - 2 * day).toISOString();
  for (const costSource of ["custom", ...listedCostSources, "models.dev-median", "gateway_billing"]) {
    for (const costUsd of [0, 0.5]) {
      for (const gap of [undefined, day - 60_000, day + 60_000]) {
        for (const serviceTier of ["", "priority"]) {
          const pricedAt = gap === undefined ? "" : new Date(Date.parse(createdAt) + gap).toISOString();
          const dir = mkdtempSync(path.join(testTempRoot, "llmr-usage-basis-late-test-"));
          const store = new UsageStore(path.join(dir, "usage.sqlite"));
          try {
            (await store.getDatabase()).prepare(`
              INSERT INTO usage_events (created_at, request_id, method, path, model, provider, input_tokens, total_tokens, cost_usd, cost_source, service_tier, priced_at)
              VALUES (?, 'row', 'POST', '/v1/messages', 'model', 'alpha', 10, 10, ?, ?, ?, ?)
            `).run(createdAt, costUsd, costSource, serviceTier, pricedAt);
            const late = gap !== undefined && gap > day;
            const basis = costSource === "custom" ? "user" : costUsd === 0 ? "listed" : late || serviceTier || !listedCostSources.includes(costSource) ? "estimate" : "listed";
            const label = JSON.stringify({ costSource, costUsd, gap, serviceTier });
            assert.equal(costBasisFor({ billableTokens: 10, costSource, costUsd, pricedLate: late, serviceTier }), basis, `basis ${label}`);
            const stats = await store.getStats("7d", { includeProxy: true });
            const expected = basis === "estimate" ? costUsd : 0;
            assert.equal(stats.totals.estimatedCostUsd, expected, `SQL totals ${label}`);
            assert.equal(stats.recentRequests[0].estimatedCostUsd, expected, `recent request ${label}`);
          } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
        }
      }
    }
  }
});

test("a Logs row that takes a later price more than a day after its request is an estimate marked as late, and a row priced within a day stays listed", async () => {
  const dir = mkdtempSync(path.join(testTempRoot, "llmr-log-basis-late-test-"));
  const store = new RequestLogStore(path.join(dir, "request-logs.sqlite"));
  const day = 24 * 60 * 60 * 1000;
  const at = (record, ms) => {
    const time = new Date(Date.now() - ms).toISOString();
    return { ...record, input: { ...record.input, completedAt: time, startedAt: time } };
  };
  try {
    await store.writeBatch([
      at(logRecord("late", usage, { state: "no-catalog" }, 1), 3 * day),
      at(logRecord("late-unlisted", usage, { state: "unpriced" }, 2), 3 * day),
      at(logRecord("late-user", usage, { state: "no-catalog" }, 3), 3 * day),
      at(logRecord("same-day", usage, { state: "no-catalog" }, 4), day - 60_000)
    ]);
    await store.writeBatch([{
      input: [
        { price: pricedBy("litellm"), requestId: "late" },
        { price: pricedBy("models.dev"), requestId: "late-unlisted" },
        { price: pricedBy("custom"), requestId: "late-user" },
        { price: pricedBy("litellm"), requestId: "same-day" }
      ],
      kind: "price-update",
      sequence: 5
    }]);
    const page = await store.list({ pageSize: 10 });
    assert.deepEqual(Object.fromEntries(page.items.map((item) => [item.requestId, [item.costBasis, item.pricedLate]])), {
      late: ["estimate", true],
      "late-unlisted": ["estimate", true],
      "late-user": ["user", true],
      "same-day": ["listed", undefined]
    });
    assert.equal((await store.getDetail({ id: page.items.find((item) => item.requestId === "late").id })).pricedLate, true);
    const totals = (await store.analyze({ range: "7d" })).totals;
    assert.deepEqual([totals.costUsd, totals.estimatedCostUsd], [8, 4]);
  } finally {
    await store.close();
    removeTestDir(dir, ["request-logs.sqlite"]);
  }
});


test("a price written exactly a day after its request is not late and one a millisecond later is, in the rule, the SQL totals and each row", async () => {
  const day = 24 * 60 * 60 * 1000;
  const createdAt = new Date(Date.now() - 2 * day).toISOString();
  for (const [gap, late] of [[day - 1, false], [day, false], [day + 1, true], [day + 1_000, true]]) {
    const pricedAt = new Date(Date.parse(createdAt) + gap).toISOString();
    const dir = mkdtempSync(path.join(testTempRoot, "llmr-usage-basis-late-edge-test-"));
    const store = new UsageStore(path.join(dir, "usage.sqlite"));
    try {
      (await store.getDatabase()).prepare(`
        INSERT INTO usage_events (created_at, request_id, method, path, model, provider, input_tokens, total_tokens, cost_usd, cost_source, priced_at)
        VALUES (?, 'row', 'POST', '/v1/messages', 'model', 'alpha', 10, 10, 0.5, 'litellm', ?)
      `).run(createdAt, pricedAt);
      assert.equal(pricedLateFor(createdAt, pricedAt), late, `rule ${gap}`);
      const stats = await store.getStats("7d", { includeProxy: true });
      assert.equal(stats.totals.estimatedCostUsd, late ? 0.5 : 0, `SQL totals ${gap}`);
      assert.equal(stats.recentRequests[0].estimatedCostUsd, late ? 0.5 : 0, `recent request ${gap}`);
    } finally { removeTestDir(dir, ["usage.sqlite", "request-logs.sqlite"]); }
  }
});
