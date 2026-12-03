import { existsSync, mkdirSync, rmSync } from "node:fs";
import { EventEmitter } from "node:events";
import { randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { decodeClaudeAppGatewayRouteId } from "@llmr/core/agents/claude-app/gateway-routes";
import { REQUEST_LOGS_DB_FILE, USAGE_DB_FILE } from "@llmr/core/config/constants";
import {
  estimateUsageCost,
  noAmountCostSource,
  preloadUsagePriceCatalog,
  pricingForPrompt,
  pricingForWrite,
  promptTokenCount as tierPromptTokens,
  resolveRequestPrice,
  unpricedCostSource,
  usagePriceCatalogNeedsRefresh,
  usagePriceCatalogStatus,
  type RequestPriceOutcome,
  type UsageCostEstimate,
  type UsageCostInput
} from "@llmr/core/models/pricing-service";
import type { RequestLogEnqueueResult } from "@llmr/core/observability/request-log-runtime";
import type { RequestLogPriceUpdate } from "@llmr/core/observability/request-log-store";
import { createBetterSqliteDatabase, type BetterSqliteDatabase } from "@llmr/core/storage/sqlite-native";
import { snapshotSqliteDatabaseSync } from "@llmr/core/storage/sqlite-snapshot";
import { normalizeUsageInputTokens } from "@llmr/core/usage/normalization";
import { extractUsageFromBody, mergeUsageSnapshots } from "@llmr/core/usage/response-usage";
import {
  isKnownProviderSelector,
  resolveUsageModelAttribution,
  type UsageModelAttribution
} from "@llmr/core/usage/model-attribution";
import { modelRegistryForConfig } from "@llmr/core/routing/model-registry";
import {
  costBasisFor,
  listedCostSources,
  pricedLateFor,
  type AppConfig,
  type AppsGatewayPersonUsage,
  type CostBasis,
  type GatewayProviderProtocol,
  type UsageComparisonRow,
  type UsageStatsFilter,
  type UsageSeriesPoint,
  type UsageStatsRange,
  type UsageStatsResetResult,
  type UsageStatsSnapshot,
  type UsageTotals
} from "@llmr/core/contracts/app";

type SqlDatabase = BetterSqliteDatabase;
type SqlValue = bigint | Buffer | number | string | null;

type UsageNumbers = {
  cacheReadTokens?: number;
  cacheWrite1hTokens?: number;
  cacheWrite5mTokens?: number;
  cacheWriteTokens?: number;
  inputIncludesCacheTokens?: boolean;
  inputTokens?: number;
  outputTokens?: number;
  serviceTier?: string;
  totalTokens?: number;
};

export type ForwardedUserUsage = AppsGatewayPersonUsage & { email: string; userId: string };

export type UsageEventInput = {
  client?: string;
  costSource?: string;
  costUsd?: number;
  createdAt?: string;
  credentialId?: string;
  durationMs: number;
  forwardedUserEmail?: string;
  forwardedUserId?: string;
  logicalModel?: string;
  method: string;
  model?: string;
  modelIsRouteSelector?: boolean;
  path: string;
  price?: RequestPriceOutcome;
  priceModel?: string;
  provider?: string;
  requestId?: string;
  statusCode: number;
  usage?: UsageNumbers;
};

export type UsageCaptureInput = {
  bodyText: string;
  client?: string;
  config?: Pick<AppConfig, "Providers" | "virtualModelProfiles">;
  createdAt?: string;
  durationMs: number;
  fallbackModel?: string;
  forwardedUserEmail?: string;
  forwardedUserId?: string;
  method: string;
  path: string;
  // Resolved once by the caller and shared with the request log write.
  // Absent, recordCapture resolves it.
  price?: RequestPriceOutcome;
  providerName?: string;
  providerProtocol?: GatewayProviderProtocol;
  requestId?: string;
  responseHeaders: Headers;
  statusCode: number;
};

export type UsagePricingTarget = {
  fallbackAttribution: UsageModelAttribution;
  model?: string;
  provider?: string;
  responseAttribution: UsageModelAttribution;
};

type UsageStatsQueryOptions = {
  includeProxy?: boolean;
};

type UsageCostEstimator = (
  input: UsageCostInput
) => UsageCostEstimate | undefined | Promise<UsageCostEstimate | undefined>;

type UsagePricingConnection = {
  enqueueRequestLogPrices: (updates: RequestLogPriceUpdate[]) => Pick<RequestLogEnqueueResult, "accepted" | "reason"> | undefined;
  resolvePrice: (provider: string, model: string) => RequestPriceOutcome;
};

type UsageStoreOptions = {
  estimateCost?: UsageCostEstimator;
  loadPriceCatalog?: () => Promise<void>;
  priceCatalogNeedsRefresh?: () => boolean;
  priceCatalogVersion?: () => string;
  requestLogDbFile?: string;
};

type UsageWhereClause = {
  params: SqlValue[];
  where: string;
};

type StoredUsageEvent = {
  cacheReadTokens: number;
  cacheWriteTokens: number;
  client: string;
  costBasis: CostBasis | undefined;
  costSource: string;
  costUsd: number;
  createdAt: string;
  credentialId: string;
  durationMs: number;
  id: number;
  inputTokens: number;
  logicalModel: string;
  method: string;
  model: string;
  outputTokens: number;
  path: string;
  provider: string;
  requestId: string;
  statusCode: number;
  totalTokens: number;
};

const usageEvents = new EventEmitter();
const usageStatsRanges = new Set<UsageStatsRange>(["today", "24h", "7d", "30d"]);
const usageStatsResetAtKey = "usage_stats_reset_at";
const unpricedUsageSweepPageSize = 500;
// Longer than every stats range (30d) and local account window (monthly).
const usageEventRetentionMs = 90 * 24 * 60 * 60 * 1_000;
const requestLogBackfillBackoffMs = 60_000;
const emptyTotals: UsageTotals = {
  avgDurationMs: 0,
  cacheRatio: 0,
  cacheTokens: 0,
  costUsd: 0,
  errorCount: 0,
  estimatedCostUsd: 0,
  inputTokens: 0,
  outputTokens: 0,
  pricedRequestCount: 0,
  requestCount: 0,
  successRate: 0,
  totalTokens: 0,
  unpricedRequestCount: 0
};

export class UsageStore {
  private database?: SqlDatabase;
  private readonly estimateCost: UsageCostEstimator;
  private initPromise?: Promise<SqlDatabase>;
  private readonly loadPriceCatalog: () => Promise<void>;
  private readonly priceCatalogNeedsRefresh: () => boolean;
  private readonly priceCatalogVersion: () => string;
  private pricing?: UsagePricingConnection;
  private pricesRefused = false;
  private pricingSweep?: Promise<void>;
  private pricingSweepQueued = false;
  private readonly requestLogDbFile?: string;
  private lastRetentionCleanupDay?: string;
  private requestLogBackfillFailureLogged = false;
  private requestLogBackfillRetryAt = 0;
  // The retry of the rows no catalog listed, for one catalog version: every marked row at or above `before` has been read. A refused page leaves it in place, so the next sweep resumes there. It starts at the version the process starts with, so only a load retries them.
  private unlistedRetry: { before: number; version: string | undefined };

  constructor(private readonly dbFile: string, options: UsageStoreOptions = {}) {
    this.estimateCost = options.estimateCost ?? estimateUsageCost;
    this.loadPriceCatalog = options.loadPriceCatalog ?? preloadUsagePriceCatalog;
    this.priceCatalogNeedsRefresh = options.priceCatalogNeedsRefresh ?? usagePriceCatalogNeedsRefresh;
    this.priceCatalogVersion = options.priceCatalogVersion ?? loadedPriceCatalogVersion;
    this.unlistedRetry = { before: 0, version: this.priceCatalogVersion() };
    this.requestLogDbFile = options.requestLogDbFile;
  }

  connectPricing(dependencies: UsagePricingConnection): void {
    this.pricing = dependencies;
  }

  // A config can add the user's price for a model no catalog listed, so the next read retries those rows.
  retryUnlistedPrices(): void {
    this.unlistedRetry = { before: 0, version: undefined };
  }

  async record(event: UsageEventInput): Promise<void> {
    const database = await this.getDatabase();
    const usage = event.usage ?? {};
    const inputTokens = normalizeCount(usage.inputTokens);
    const outputTokens = normalizeCount(usage.outputTokens);
    const cacheReadTokens = normalizeCount(usage.cacheReadTokens);
    const cacheWrite1hTokens = normalizeCount(usage.cacheWrite1hTokens);
    const cacheWrite5mTokens = normalizeCount(usage.cacheWrite5mTokens);
    const cacheWriteTokens = normalizeCount(usage.cacheWriteTokens);
    const cacheTokens = cacheReadTokens + cacheWriteTokens;
    const totalTokens = normalizeCount(usage.totalTokens) || inputTokens + outputTokens + cacheTokens;
    const route = event.modelIsRouteSelector === false ? {} : splitRouteSelector(event.model);
    const model = normalizeLabel(route.model ?? event.model, "unknown");
    const provider = normalizeLabel(event.provider ?? route.provider, "unknown");
    const logicalModel = normalizeLabel(event.logicalModel ?? event.model, model);
    const priceModel = normalizeLabel(event.priceModel, "");
    const credentialId = normalizeLabel(event.credentialId, "");
    const explicitCost = normalizeOptionalCost(event.costUsd);
    // Read before estimating: a catalog that lands in between must still sweep this row.
    const catalogNeedsRefresh = this.priceCatalogNeedsRefresh();
    const write = pricingForWrite(event);
    const estimatedCost = explicitCost === undefined && write.estimate
      ? await this.estimateCost({
          cacheReadTokens,
          cacheWrite1hTokens,
          cacheWrite5mTokens,
          cacheWriteTokens,
          inputTokens,
          model,
          outputTokens,
          pricing: write.price && pricingForPrompt(write.price, tierPromptTokens({ cacheReadTokens, cacheWriteTokens, inputTokens })),
          ...(write.price ? { pricingSource: write.price.source } : {}),
          provider
        })
      : undefined;
    const costUsd = explicitCost ?? estimatedCost?.amountUsd;
    const costSource = explicitCost !== undefined
      ? normalizeLabel(event.costSource, "gateway_billing")
      : write.estimate ? estimatedCost?.source ?? "" : unpricedCostSource;

    this.pruneOldUsageEvents(database);
    const statement = database.prepare(`
      INSERT INTO usage_events (
        created_at,
        request_id,
        client,
        method,
        path,
        model,
        logical_model,
        provider,
        credential_id,
        status_code,
        duration_ms,
        input_tokens,
        output_tokens,
        cache_read_tokens,
        cache_write_tokens,
        total_tokens,
        cost_usd,
        cost_source,
        forwarded_user_email,
        forwarded_user_id,
        price_model,
        service_tier
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    statement.run(
      event.createdAt ?? new Date().toISOString(),
      event.requestId ?? "",
      normalizeLabel(event.client, "unknown"),
      event.method,
      event.path,
      model,
      logicalModel,
      provider,
      credentialId,
      normalizeCount(event.statusCode),
      normalizeCount(event.durationMs),
      inputTokens,
      outputTokens,
      cacheReadTokens,
      cacheWriteTokens,
      totalTokens,
      costUsd ?? null,
      costSource,
      event.forwardedUserEmail ?? "",
      event.forwardedUserId ?? "",
      priceModel,
      normalizeLabel(usage.serviceTier, "")
    );
    usageEvents.emit("recorded");
    if (costUsd === undefined && write.estimate && totalTokens > 0 && model !== "unknown" &&
      (catalogNeedsRefresh || this.catalogLandedSince(event, provider, priceModel || model))) {
      this.priceUnpricedEventsAfterCatalogLoads(database);
    }
  }

  // The price was resolved before the row was written, so a catalog that landed
  // in between leaves a "no-catalog" row that no due catalog would sweep.
  private catalogLandedSince(event: UsageEventInput, provider: string, model: string): boolean {
    return event.price?.state === "no-catalog" && this.pricing !== undefined &&
      this.pricing.resolvePrice(provider, model).state !== "no-catalog";
  }

  // The remote price catalog can take seconds to load, so recording never
  // waits for it. A sweep after each load prices every recent row still missing
  // a cost, including rows left by an earlier run or a partial catalog.
  private priceUnpricedEventsAfterCatalogLoads(database: SqlDatabase): void {
    const pricing = this.pricing;
    if (!pricing) return;
    if (this.pricingSweep) {
      this.pricingSweepQueued = true;
      return;
    }
    this.pricingSweep = this.loadPriceCatalog()
      .then(() => this.priceUnpricedEvents(database, pricing))
      .catch((error) => {
        console.warn(`[usage] Failed to price usage events: ${formatError(error)}`);
      })
      .finally(() => {
        this.pricingSweep = undefined;
        if (this.pricingSweepQueued) {
          this.pricingSweepQueued = false;
          this.priceUnpricedEventsAfterCatalogLoads(database);
        }
      });
  }

  private async priceUnpricedEvents(database: SqlDatabase, pricing: UsagePricingConnection): Promise<void> {
    const update = database.prepare("UPDATE usage_events SET cost_usd = ?, cost_source = ?, priced_at = ? WHERE id = ? AND cost_usd IS NULL");
    const markUnpriced = database.prepare(`UPDATE usage_events SET cost_source = '${unpricedCostSource}' WHERE id = ? AND cost_usd IS NULL`);
    const putBack = database.prepare("UPDATE usage_events SET cost_usd = NULL, cost_source = ? WHERE id = ?");
    const markNoAmount = database.prepare(`UPDATE usage_events SET cost_source = '${noAmountCostSource}' WHERE id = ? AND cost_usd IS NULL`);
    // A row no catalog listed is read again once after each catalog load.
    const catalogVersion = this.priceCatalogVersion();
    if (this.unlistedRetry.version !== catalogVersion) this.unlistedRetry = { before: Number.MAX_SAFE_INTEGER, version: catalogVersion };
    const retry = this.unlistedRetry;
    let beforeId = Number.MAX_SAFE_INTEGER;
    let updated = 0;
    // A page that throws ends the retry, so the row that threw is not read again before the next catalog load.
    try {
      for (;;) {
        const rows = queryRows(
          database,
          `
            SELECT id, cache_read_tokens, cache_write_tokens, cost_source, input_tokens, model, output_tokens, price_model, provider, request_id
            FROM usage_events
            WHERE id < ?
              AND cost_usd IS NULL
              AND cost_source <> '${noAmountCostSource}'
              AND (cost_source <> '${unpricedCostSource}' OR id < ?)
              AND ${billableTokensSql} > 0
            ORDER BY id DESC
            LIMIT ?
          `,
          [beforeId, retry.before, unpricedUsageSweepPageSize]
        );
        const outcomes: Array<{ cost?: UsageCostEstimate; costSource: string; id: number; noAmount?: boolean; price: RequestLogPriceUpdate["price"]; requestId: string }> = [];
        for (const row of rows) {
          const model = String(row.model ?? "");
          const provider = String(row.provider ?? "");
          const priceModel = String(row.price_model ?? "");
          const routed = pricing.resolvePrice(provider, priceModel || model);
          const outcome = routed.state === "unpriced" && priceModel && priceModel !== model ? pricing.resolvePrice(provider, model) : routed;
          const base = { costSource: String(row.cost_source ?? ""), id: normalizeCount(row.id), requestId: String(row.request_id ?? "") };
          if (outcome.state === "unpriced") {
            if (base.costSource !== unpricedCostSource) outcomes.push({ ...base, price: outcome });
            continue;
          }
          if (outcome.state !== "priced") continue;
          const tokens = {
            cacheReadTokens: normalizeCount(row.cache_read_tokens),
            cacheWriteTokens: normalizeCount(row.cache_write_tokens),
            inputTokens: normalizeCount(row.input_tokens)
          };
          const cost = await this.estimateCost({
            ...tokens,
            model,
            outputTokens: normalizeCount(row.output_tokens),
            pricing: pricingForPrompt(outcome.price, tierPromptTokens(tokens)),
            pricingSource: outcome.price.source,
            provider
          });
          outcomes.push(cost ? { ...base, cost, price: outcome } : { ...base, noAmount: true, price: { state: "unpriced" } });
        }
        const sent: RequestLogPriceUpdate[] = [];
        const written: Array<{ costSource: string; id: number }> = [];
        database.transaction(() => {
          for (const { cost, costSource, id, noAmount, price, requestId } of outcomes) {
            const changes = Number((cost ? update.run(cost.amountUsd, cost.source, new Date().toISOString(), id) : (noAmount ? markNoAmount : markUnpriced).run(id)).changes);
            updated += changes;
            if (changes > 0) written.push({ costSource, id });
            // Logs already holds a row that carried the mark as one without a price.
            if (changes > 0 && requestId && (cost || costSource !== unpricedCostSource)) sent.push({ price, requestId });
          }
        })();
        // Rows are written before they are offered, so Logs never holds a price the usage row lacks.
        const offer = sent.length > 0 ? pricing.enqueueRequestLogPrices(sent) : undefined;
        if (offer?.accepted === false) {
          // A refused update would leave the usage row priced and its Logs row without a cost.
          database.transaction(() => {
            for (const { costSource, id } of written) putBack.run(costSource, id);
          })();
          updated -= written.length;
          if (!this.pricesRefused) {
            console.warn(`[usage] The request log refused ${sent.length} price update${sent.length === 1 ? "" : "s"} (${offer.reason ?? "unknown"}); the rows wait for the next read.`);
          }
          this.pricesRefused = true;
          if (updated > 0) usageEvents.emit("recorded");
          return;
        }
        if (rows.length < unpricedUsageSweepPageSize) {
          retry.before = 0;
          break;
        }
        beforeId = normalizeCount(rows[rows.length - 1]?.id);
        retry.before = Math.min(retry.before, beforeId);
        await new Promise((resolve) => setImmediate(resolve));
      }
    } catch (error) {
      retry.before = 0;
      throw error;
    }
    this.pricesRefused = false;
    if (updated > 0) usageEvents.emit("recorded");
  }

  async recordCapture(input: UsageCaptureInput): Promise<void> {
    const headersUsage = extractUsageFromBillingHeaders(input.responseHeaders);
    const bodyUsage = extractUsageFromBody(input.bodyText, false);
    // Normalize each source under its own convention before merging them: on a
    // translated response the billing headers and the body state input tokens
    // differently, and one shared rule is wrong for one of them.
    const usage = mergeUsageSnapshots(
      normalizeUsageInputTokens(headersUsage, {
        path: input.path,
        providerProtocol: input.providerProtocol,
        source: "providerBilling"
      }),
      normalizeUsageInputTokens(bodyUsage, {
        path: input.path,
        source: "responseBody"
      })
    );
    const target = resolveUsagePricingTarget(input.config, { ...input, responseModel: bodyUsage?.model });
    const { fallbackAttribution, provider, responseAttribution } = target;
    const model = responseAttribution.model ??
      fallbackAttribution.model ??
      splitRouteSelector(input.fallbackModel).model ??
      input.fallbackModel;

    await this.record({
      createdAt: input.createdAt,
      durationMs: input.durationMs,
      forwardedUserEmail: input.forwardedUserEmail,
      forwardedUserId: input.forwardedUserId,
      method: input.method,
      logicalModel: fallbackAttribution.logicalModel ?? input.fallbackModel,
      model,
      modelIsRouteSelector: false,
      path: input.path,
      client: input.client,
      price: input.price ?? resolveRequestPrice(input.config, provider, target.model),
      priceModel: target.model,
      provider,
      credentialId: readCredentialId(input.responseHeaders),
      requestId: input.requestId,
      statusCode: input.statusCode,
      usage
    });
  }

  async recordCaptureIfMissing(input: UsageCaptureInput): Promise<void> {
    const requestId = input.requestId?.trim();
    if (requestId && await this.hasRequestId(requestId)) {
      await this.setProviderIfUnknown(requestId, resolveUsagePricingTarget(input.config, input).provider);
      await this.setServiceTierIfMissing(requestId, extractUsageFromBody(input.bodyText, false)?.serviceTier);
      return;
    }
    await this.recordCapture(input);
  }

  // The client's body loses the tier when the gateway translates a reply; the raw trace's upstream body keeps it.
  private async setServiceTierIfMissing(requestId: string, serviceTier: string | undefined): Promise<void> {
    const tier = normalizeLabel(serviceTier, "");
    if (!tier) return;
    const database = await this.getDatabase();
    const result = database.prepare("UPDATE usage_events SET service_tier = ? WHERE request_id = ? AND service_tier = ''").run(tier, requestId);
    if (Number(result.changes) > 0) usageEvents.emit("recorded");
  }

  async setProviderIfUnknown(requestId: string, provider: string | undefined): Promise<void> {
    const normalizedRequestId = requestId.trim();
    const normalizedProvider = normalizeLabel(provider, "unknown");
    if (!normalizedRequestId || normalizedProvider === "unknown") return;
    const database = await this.getDatabase();
    // An event with tokens keeps the cost it was priced at under `unknown`.
    const result = database.prepare(
      "UPDATE usage_events SET provider = ? WHERE request_id = ? AND provider = 'unknown' AND total_tokens = 0 AND cost_usd IS NULL"
    ).run(normalizedProvider, normalizedRequestId);
    if (Number(result.changes) > 0) usageEvents.emit("recorded");
  }

  async hasRequestId(requestId: string): Promise<boolean> {
    const normalizedRequestId = requestId.trim();
    if (!normalizedRequestId) {
      return false;
    }
    const database = await this.getDatabase();
    return queryRows(
      database,
      "SELECT 1 FROM usage_events WHERE request_id = ? LIMIT 1",
      [normalizedRequestId]
    ).length > 0;
  }

  async getStats(range: UsageStatsRange | null | undefined = "7d", filter: UsageStatsFilter | null | undefined = {}): Promise<UsageStatsSnapshot> {
    const database = await this.getDatabase();
    const now = new Date();
    const normalizedRange = normalizeUsageRange(range);
    const since = getRangeSince(normalizedRange, now);
    this.priceAfterRead(database, this.backfillFromRequestLogs(database, since));
    const query = buildUsageWhereClause(since, filter);

    return {
      clientModels: readClientModelRows(database, query),
      generatedAt: now.toISOString(),
      models: readModelRows(database, query),
      priceSources: usagePriceCatalogStatus(),
      providerModels: readProviderModelRows(database, query),
      range: normalizedRange,
      recentRequests: readRecentRequestRows(database, query),
      series: readUsageSeries(database, normalizedRange, now, query),
      totals: readUsageTotals(database, query)
    };
  }

  async getTotalsSince(since: Date, filter: UsageStatsFilter | null | undefined = {}, options: UsageStatsQueryOptions | null | undefined = {}): Promise<UsageTotals> {
    const database = await this.getDatabase();
    this.priceAfterRead(database, this.backfillFromRequestLogs(database, since));
    return readUsageTotals(database, buildUsageWhereClause(since, filter, options));
  }

  async getUsageByForwardedUser(since: Date): Promise<ForwardedUserUsage[]> {
    const database = await this.getDatabase();
    this.priceAfterRead(database, this.backfillFromRequestLogs(database, since));
    const query = buildUsageWhereClause(since, {});
    // The prefix keeps an id from ever grouping with an e-mail.
    const rows = queryRows(
      database,
      `
        WITH forwarded AS (
          SELECT *, CASE WHEN forwarded_user_id <> '' THEN 'id:' || forwarded_user_id ELSE 'email:' || lower(forwarded_user_email) END AS person
          FROM usage_events
          WHERE ${query.where} AND (forwarded_user_id <> '' OR forwarded_user_email <> '')
        ),
        ranked AS (
          SELECT *, FIRST_VALUE(forwarded_user_email) OVER (PARTITION BY person ORDER BY created_at DESC, id DESC) AS newest_email
          FROM forwarded
        )
        SELECT
          MAX(forwarded_user_id) AS user_id,
          MAX(newest_email) AS email,
          json_group_array(DISTINCT model) AS models,
          json_group_array(DISTINCT provider) AS providers,
          ${usageTotalsSelect}
        FROM ranked
        GROUP BY person
        ORDER BY person
      `,
      query.params
    );
    return rows.map((row) => {
      const totals = usageTotalsFromRow(row);
      return {
        costUsd: totals.costUsd,
        email: String(row.email ?? ""),
        models: (JSON.parse(String(row.models)) as string[]).sort(),
        providers: (JSON.parse(String(row.providers)) as string[]).sort(),
        requests: totals.requestCount,
        totalTokens: totals.totalTokens,
        unpricedRequests: totals.unpricedRequestCount,
        userId: String(row.user_id ?? "")
      };
    });
  }

  async resetStatistics(): Promise<UsageStatsResetResult> {
    const database = await this.getDatabase();
    const resetAt = new Date().toISOString();
    let deletedEvents = 0;

    database.transaction(() => {
      const result = database.prepare("DELETE FROM usage_events").run();
      deletedEvents = Number(result.changes);
      database.prepare(`
        INSERT INTO usage_metadata (key, value)
        VALUES (?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
      `).run(usageStatsResetAtKey, resetAt);
    })();

    usageEvents.emit("recorded");
    return { deletedEvents, resetAt };
  }

  private async getDatabase(): Promise<SqlDatabase> {
    if (this.database) {
      return this.database;
    }

    this.initPromise ??= this.open();
    return this.initPromise;
  }

  private async open(): Promise<SqlDatabase> {
    mkdirSync(dirname(this.dbFile), { recursive: true });
    const database = createBetterSqliteDatabase(this.dbFile);
    configureSqliteDatabase(database);

    database.exec(`
      CREATE TABLE IF NOT EXISTS usage_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        created_at TEXT NOT NULL,
        request_id TEXT NOT NULL DEFAULT '',
        client TEXT NOT NULL DEFAULT 'unknown',
        method TEXT NOT NULL,
        path TEXT NOT NULL,
        model TEXT NOT NULL DEFAULT 'unknown',
        logical_model TEXT NOT NULL DEFAULT '',
        provider TEXT NOT NULL DEFAULT 'unknown',
        credential_id TEXT NOT NULL DEFAULT '',
        status_code INTEGER NOT NULL DEFAULT 0,
        duration_ms INTEGER NOT NULL DEFAULT 0,
        input_tokens INTEGER NOT NULL DEFAULT 0,
        output_tokens INTEGER NOT NULL DEFAULT 0,
        cache_read_tokens INTEGER NOT NULL DEFAULT 0,
        cache_write_tokens INTEGER NOT NULL DEFAULT 0,
        total_tokens INTEGER NOT NULL DEFAULT 0,
        cost_usd REAL,
        cost_source TEXT NOT NULL DEFAULT '',
        forwarded_user_email TEXT NOT NULL DEFAULT '',
        forwarded_user_id TEXT NOT NULL DEFAULT '',
        price_model TEXT NOT NULL DEFAULT '',
        service_tier TEXT NOT NULL DEFAULT '',
        priced_at TEXT NOT NULL DEFAULT ''
      );
      CREATE INDEX IF NOT EXISTS usage_events_created_at_idx ON usage_events(created_at);
      CREATE INDEX IF NOT EXISTS usage_events_model_idx ON usage_events(model);
      CREATE INDEX IF NOT EXISTS usage_events_path_idx ON usage_events(path);
      CREATE INDEX IF NOT EXISTS usage_events_request_id_idx ON usage_events(request_id);
      CREATE TABLE IF NOT EXISTS usage_metadata (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);
    const columns = new Set(queryRows(database, "PRAGMA table_info(usage_events)").map((row) => String(row.name ?? "")));
    if (usageSchemaColumns.every((column) => columns.has(column))) {
      ensureUsageSchema(database);
    } else {
      // Under the write lock, so another process cannot add a column between the read and the add.
      database.transaction(() => ensureUsageSchema(database)).immediate();
    }

    this.database = database;
    return database;
  }

  // A read is the clock: an idle gateway prices its waiting rows on a read, and a process with no config only loads the catalog.
  // A refused page is retried here, never from the sweep itself, so a log that keeps refusing cannot loop.
  private priceAfterRead(database: SqlDatabase, copiedRows: number): void {
    if (copiedRows > 0 || this.pricesRefused || this.priceCatalogNeedsRefresh() || this.priceCatalogVersion() !== this.unlistedRetry.version) this.priceUnpricedEventsAfterCatalogLoads(database);
  }

  private backfillFromRequestLogs(database: SqlDatabase, since: Date): number {
    const requestLogDbFile = this.requestLogDbFile;
    if (!requestLogDbFile || Date.now() < this.requestLogBackfillRetryAt || !existsSync(requestLogDbFile)) {
      return 0;
    }
    const backfillSince = usageBackfillSinceAfterReset(database, since);

    let tempRequestLogDbFile: string | undefined;
    try {
      let copied: number;
      try {
        copied = this.backfillFromAttachedRequestLog(database, requestLogDbFile, backfillSince);
      } catch {
        // The copy fallback duplicates the whole request-log database, so run it at most once per backoff window.
        this.requestLogBackfillRetryAt = Date.now() + requestLogBackfillBackoffMs;
        tempRequestLogDbFile = copySqliteDatabaseToTemp(requestLogDbFile);
        copied = this.backfillFromAttachedRequestLog(database, tempRequestLogDbFile, backfillSince);
      }
      this.requestLogBackfillFailureLogged = false;
      return copied;
    } catch (error) {
      if (!this.requestLogBackfillFailureLogged) {
        console.warn(`[usage] Failed to backfill usage from request logs: ${formatError(error)}`);
        this.requestLogBackfillFailureLogged = true;
      }
      return 0;
    } finally {
      if (tempRequestLogDbFile) {
        cleanupSqliteTempCopy(tempRequestLogDbFile);
      }
    }
  }

  private pruneOldUsageEvents(database: SqlDatabase): void {
    const now = new Date();
    const dayKey = floorDay(now).toISOString();
    if (this.lastRetentionCleanupDay === dayKey) {
      return;
    }
    database.prepare("DELETE FROM usage_events WHERE created_at < ?").run(new Date(now.getTime() - usageEventRetentionMs).toISOString());
    this.lastRetentionCleanupDay = dayKey;
  }

  private backfillFromAttachedRequestLog(database: SqlDatabase, requestLogDbFile: string, since: Date): number {
    database.exec(`ATTACH DATABASE ${sqlString(requestLogDbFile)} AS request_log_source`);
    try {
      // A log database the request log writer has not opened since the column was added lacks it.
      const sourceColumns = new Set(queryRows(database, "PRAGMA request_log_source.table_info(request_logs)").map((column) => column.name));
      const hasCostSource = sourceColumns.has("cost_source");
      const hasResolvedModel = sourceColumns.has("resolved_model");
      const hasForwardedIdentity = sourceColumns.has("forwarded_user_email") && sourceColumns.has("forwarded_user_id");
      const hasServiceTier = sourceColumns.has("service_tier");
      const hasPricedAt = sourceColumns.has("priced_at");
      return Number(database.prepare(`
          INSERT INTO usage_events (
            created_at,
            request_id,
            client,
            method,
            path,
            model,
            logical_model,
            price_model,
            provider,
            credential_id,
            status_code,
            duration_ms,
            input_tokens,
            output_tokens,
            cache_read_tokens,
            cache_write_tokens,
            total_tokens,
            cost_usd,
            cost_source,
            forwarded_user_email,
            forwarded_user_id,
            service_tier,
            priced_at
          )
          SELECT
            logs.created_at,
            logs.request_id,
            logs.client,
            logs.method,
            logs.path,
            logs.model,
            logs.model,
            ${hasResolvedModel ? "COALESCE(logs.resolved_model, '')" : "''"},
            logs.provider,
            logs.credential_id,
            logs.status_code,
            logs.duration_ms,
            logs.input_tokens,
            logs.output_tokens,
            logs.cache_read_tokens,
            logs.cache_write_tokens,
            logs.total_tokens,
            logs.cost_usd,
            ${hasCostSource ? "COALESCE(NULLIF(logs.cost_source, ''), 'request_log')" : "'request_log'"},
            ${hasForwardedIdentity ? "logs.forwarded_user_email" : "''"},
            ${hasForwardedIdentity ? "logs.forwarded_user_id" : "''"},
            ${hasServiceTier ? "logs.service_tier" : "''"},
            ${hasPricedAt ? "logs.priced_at" : "''"}
          FROM request_log_source.request_logs AS logs
          WHERE logs.source_usage_id IS NULL
            AND logs.path NOT LIKE ?
            AND logs.created_at >= ?
            AND NOT EXISTS (
              SELECT 1
              FROM usage_events AS existing
              WHERE (
                logs.request_id <> ''
                AND existing.request_id = logs.request_id
              ) OR (
                logs.request_id = ''
                AND existing.created_at = logs.created_at
                AND existing.path = logs.path
                AND existing.model = logs.model
              )
            )
        `).run("%/count_tokens%", since.toISOString()).changes);
    } finally {
      database.exec("DETACH DATABASE request_log_source");
    }
  }
}

// Changes whenever a catalog source is loaded again.
function loadedPriceCatalogVersion(): string {
  return usagePriceCatalogStatus().map((source) => `${source.source}:${source.loadedAt ?? ""}`).join("|");
}

export const usageStore = new UsageStore(USAGE_DB_FILE, { requestLogDbFile: REQUEST_LOGS_DB_FILE });

export function connectUsagePricing(dependencies: Parameters<UsageStore["connectPricing"]>[0]): void {
  usageStore.connectPricing(dependencies);
}

export function retryUnlistedUsagePrices(): void {
  usageStore.retryUnlistedPrices();
}

export function onUsageRecorded(listener: () => void): () => void {
  usageEvents.on("recorded", listener);
  return () => {
    usageEvents.off("recorded", listener);
  };
}

// A column that ensureUsageSchema adds goes into this list too.
const usageSchemaColumns = ["client", "cost_usd", "cost_source", "logical_model", "credential_id", "forwarded_user_email", "forwarded_user_id", "price_model", "service_tier", "priced_at"];

function ensureUsageSchema(database: SqlDatabase): void {
  const columns = new Set(
    queryRows(database, "PRAGMA table_info(usage_events)")
      .map((row) => String(row.name ?? ""))
      .filter(Boolean)
  );

  if (!columns.has("client")) {
    database.exec("ALTER TABLE usage_events ADD COLUMN client TEXT NOT NULL DEFAULT 'unknown'");
  }
  if (!columns.has("cost_usd")) {
    database.exec("ALTER TABLE usage_events ADD COLUMN cost_usd REAL");
  }
  if (!columns.has("cost_source")) {
    database.exec("ALTER TABLE usage_events ADD COLUMN cost_source TEXT NOT NULL DEFAULT ''");
  }
  if (!columns.has("logical_model")) {
    database.exec("ALTER TABLE usage_events ADD COLUMN logical_model TEXT NOT NULL DEFAULT ''");
    database.exec("UPDATE usage_events SET logical_model = model WHERE logical_model = ''");
  }
  if (!columns.has("credential_id")) {
    database.exec("ALTER TABLE usage_events ADD COLUMN credential_id TEXT NOT NULL DEFAULT ''");
  }
  if (!columns.has("forwarded_user_email")) {
    database.exec("ALTER TABLE usage_events ADD COLUMN forwarded_user_email TEXT NOT NULL DEFAULT ''");
  }
  if (!columns.has("forwarded_user_id")) {
    database.exec("ALTER TABLE usage_events ADD COLUMN forwarded_user_id TEXT NOT NULL DEFAULT ''");
  }
  if (!columns.has("price_model")) {
    database.exec("ALTER TABLE usage_events ADD COLUMN price_model TEXT NOT NULL DEFAULT ''");
  }
  if (!columns.has("service_tier")) {
    database.exec("ALTER TABLE usage_events ADD COLUMN service_tier TEXT NOT NULL DEFAULT ''");
  }
  if (!columns.has("priced_at")) {
    database.exec("ALTER TABLE usage_events ADD COLUMN priced_at TEXT NOT NULL DEFAULT ''");
  }
  database.exec("CREATE INDEX IF NOT EXISTS usage_events_client_idx ON usage_events(client)");
  database.exec("CREATE INDEX IF NOT EXISTS usage_events_created_at_idx ON usage_events(created_at)");
  database.exec("CREATE INDEX IF NOT EXISTS usage_events_credential_id_idx ON usage_events(credential_id)");
  database.exec("CREATE INDEX IF NOT EXISTS usage_events_model_idx ON usage_events(model)");
  database.exec("CREATE INDEX IF NOT EXISTS usage_events_path_idx ON usage_events(path)");
  database.exec("CREATE INDEX IF NOT EXISTS usage_events_request_id_idx ON usage_events(request_id)");
  database.exec("CREATE INDEX IF NOT EXISTS usage_events_created_filter_idx ON usage_events(created_at, provider, model, credential_id)");
  database.exec("CREATE INDEX IF NOT EXISTS usage_events_provider_created_at_idx ON usage_events(provider, created_at)");
  database.exec("CREATE INDEX IF NOT EXISTS usage_events_model_created_at_idx ON usage_events(model, created_at)");
  database.exec("CREATE INDEX IF NOT EXISTS usage_events_credential_created_at_idx ON usage_events(credential_id, created_at)");
}

export async function getUsageStats(range?: UsageStatsRange | null, filter?: UsageStatsFilter | null): Promise<UsageStatsSnapshot> {
  try {
    return await usageStore.getStats(range, filter);
  } catch (error) {
    console.warn(`[usage] Failed to read usage stats: ${formatError(error)}`);
    return emptySnapshot(normalizeUsageRange(range));
  }
}

export async function resetOverviewStatistics(): Promise<UsageStatsResetResult> {
  try {
    return await usageStore.resetStatistics();
  } catch (error) {
    console.warn(`[usage] Failed to reset overview statistics: ${formatError(error)}`);
    throw error;
  }
}

export async function getTodayUsageTotals(filter?: UsageStatsFilter | null, options?: UsageStatsQueryOptions | null): Promise<UsageTotals> {
  try {
    return await usageStore.getTotalsSince(floorDay(new Date()), filter, options);
  } catch (error) {
    console.warn(`[usage] Failed to read today's usage totals: ${formatError(error)}`);
    return { ...emptyTotals };
  }
}

export async function getUsageTotalsSince(since: Date, filter?: UsageStatsFilter | null, options?: UsageStatsQueryOptions | null): Promise<UsageTotals> {
  try {
    return await usageStore.getTotalsSince(since, filter, options);
  } catch (error) {
    console.warn(`[usage] Failed to read usage totals: ${formatError(error)}`);
    return { ...emptyTotals };
  }
}

export async function getUsageByForwardedUser(since: Date): Promise<ForwardedUserUsage[]> {
  try {
    return await usageStore.getUsageByForwardedUser(since);
  } catch (error) {
    console.warn(`[usage] Failed to read usage by forwarded user: ${formatError(error)}`);
    return [];
  }
}

export async function recordGatewayUsageCapture(input: UsageCaptureInput): Promise<void> {
  try {
    await usageStore.recordCapture(input);
  } catch (error) {
    console.warn(`[usage] Failed to record usage: ${formatError(error)}`);
  }
}

export async function recordGatewayUsageCaptureIfMissing(input: UsageCaptureInput): Promise<void> {
  try {
    await usageStore.recordCaptureIfMissing(input);
  } catch (error) {
    console.warn(`[usage] Failed to record usage: ${formatError(error)}`);
  }
}

// The provider and the model a request is priced by. The pipeline, the usage
// write and the raw-trace policy all resolve a price on these strings.
export function resolveUsagePricingTarget(
  config: Pick<AppConfig, "Providers" | "virtualModelProfiles"> | undefined,
  input: {
    fallbackModel?: string;
    providerName?: string;
    responseHeaders: Headers;
    responseModel?: string;
  }
): UsagePricingTarget {
  const fallbackAttribution = resolveUsageModelAttribution(config, input.fallbackModel);
  const responseAttribution = resolveUsageResponseModelAttribution(config, input.responseModel);
  const reportedProvider =
    input.providerName ??
    readHeader(input.responseHeaders, "x-gateway-target-provider-name") ??
    readHeader(input.responseHeaders, "x-gateway-target-provider") ??
    responseAttribution.provider ??
    fallbackAttribution.provider ??
    splitRouteSelector(input.fallbackModel).provider;
  return {
    fallbackAttribution,
    // Price the model that actually served the request. After a rewrite or
    // fallback the display model is still the requested alias.
    model: fallbackAttribution.model ?? input.fallbackModel ?? responseAttribution.model,
    provider: config
      ? modelRegistryForConfig(config).findProvider(reportedProvider)?.name ?? reportedProvider
      : reportedProvider,
    responseAttribution
  };
}

function resolveUsageResponseModelAttribution(
  config: Pick<AppConfig, "Providers" | "virtualModelProfiles"> | undefined,
  model: string | undefined
) {
  const decodedClaudeRouteModel = model ? decodeClaudeAppGatewayRouteId(model) : undefined;
  if (decodedClaudeRouteModel) {
    const attribution = resolveUsageModelAttribution(config, decodedClaudeRouteModel);
    return !config || attribution.provider ? attribution : {};
  }
  if (config && model && isKnownProviderSelector(config, model)) {
    // The gateway rewrites the response model back to the selector the client
    // requested, so a "provider/model" string here is a client-visible route
    // selector, not the physical model. Attribute through the selector so
    // per-model stats aggregate on the bare model name the provider is
    // configured with; physical echoes (unknown provider or no slash) still
    // fall through and are kept verbatim.
    const attribution = resolveUsageModelAttribution(config, model);
    if (attribution.provider) {
      return attribution;
    }
  }
  return resolveUsageModelAttribution(config, model, { physicalModel: true });
}

function buildUsageWhereClause(
  since: Date,
  filter: UsageStatsFilter | null | undefined,
  options: UsageStatsQueryOptions | null | undefined = {}
): UsageWhereClause {
  const normalizedFilter = normalizeUsageFilter(filter);
  const normalizedOptions = normalizeUsageQueryOptions(options);
  const where = ["created_at >= ?"];
  const params: SqlValue[] = [since.toISOString()];
  const credential = normalizeFilterValue(normalizedFilter.credential);
  const provider = normalizeFilterValue(normalizedFilter.provider);
  const model = normalizeFilterValue(normalizedFilter.model);

  if (provider) {
    where.push("provider = ?");
    params.push(provider);
  } else if (!normalizedOptions.includeProxy && normalizedFilter.includeProxy !== true) {
    where.push("provider <> ?");
    params.push("proxy");
  }
  if (model) {
    where.push("model = ?");
    params.push(model);
  }
  if (credential) {
    where.push("credential_id = ?");
    params.push(credential);
  }

  return {
    params,
    where: where.join(" AND ")
  };
}

function normalizeUsageRange(range: UsageStatsRange | null | undefined): UsageStatsRange {
  return range && usageStatsRanges.has(range) ? range : "7d";
}

function normalizeUsageFilter(filter: UsageStatsFilter | null | undefined): UsageStatsFilter {
  if (!isRecord(filter)) {
    return {};
  }
  return {
    credential: typeof filter.credential === "string" ? filter.credential : undefined,
    includeProxy: filter.includeProxy === true,
    model: typeof filter.model === "string" ? filter.model : undefined,
    provider: typeof filter.provider === "string" ? filter.provider : undefined
  };
}

function normalizeUsageQueryOptions(options: UsageStatsQueryOptions | null | undefined): UsageStatsQueryOptions {
  return isRecord(options) && options.includeProxy === true ? { includeProxy: true } : {};
}

function configureSqliteDatabase(database: SqlDatabase): void {
  database.pragma("journal_mode = WAL");
  database.pragma("synchronous = NORMAL");
  database.pragma("busy_timeout = 5000");
}

function queryRows(database: SqlDatabase, sql: string, params: SqlValue[] = []): Record<string, SqlValue>[] {
  return database.prepare(sql).all(...params) as Record<string, SqlValue>[];
}

function usageBackfillSinceAfterReset(database: SqlDatabase, since: Date): Date {
  const resetAt = readUsageStatsResetAt(database);
  if (!resetAt || resetAt.getTime() < since.getTime()) {
    return since;
  }
  return new Date(resetAt.getTime() + 1);
}

function readUsageStatsResetAt(database: SqlDatabase): Date | undefined {
  const row = queryRows(database, "SELECT value FROM usage_metadata WHERE key = ? LIMIT 1", [usageStatsResetAtKey])[0];
  if (typeof row?.value !== "string") {
    return undefined;
  }
  const date = new Date(row.value);
  return Number.isFinite(date.getTime()) ? date : undefined;
}

function sqlString(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function copySqliteDatabaseToTemp(file: string): string {
  const target = join(tmpdir(), `llmr-request-logs-${process.pid}-${Date.now()}-${randomBytes(4).toString("hex")}.sqlite`);
  snapshotSqliteDatabaseSync(file, target);
  return target;
}

function cleanupSqliteTempCopy(file: string): void {
  for (const item of [file, `${file}-wal`, `${file}-shm`]) {
    rmSync(item, { force: true });
  }
}

function toStoredUsageEvent(row: Record<string, SqlValue>): StoredUsageEvent {
  const costSource = String(row.cost_source ?? "");
  const cacheReadTokens = normalizeCount(row.cache_read_tokens);
  const cacheWriteTokens = normalizeCount(row.cache_write_tokens);
  const inputTokens = normalizeCount(row.input_tokens);
  const outputTokens = normalizeCount(row.output_tokens);
  return {
    cacheReadTokens,
    cacheWriteTokens,
    client: normalizeLabel(String(row.client ?? ""), "unknown"),
    costBasis: costBasisFor({
      billableTokens: Math.max(inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens, normalizeCount(row.total_tokens)),
      costSource,
      costUsd: row.cost_usd === null || row.cost_usd === undefined ? undefined : normalizeCost(row.cost_usd),
      pricedLate: pricedLateFor(String(row.created_at ?? ""), String(row.priced_at ?? "")),
      serviceTier: String(row.service_tier ?? "")
    }),
    costSource,
    costUsd: normalizeCost(row.cost_usd),
    createdAt: String(row.created_at ?? ""),
    credentialId: normalizeLabel(String(row.credential_id ?? ""), ""),
    durationMs: normalizeCount(row.duration_ms),
    id: normalizeCount(row.id),
    inputTokens,
    logicalModel: normalizeLabel(String(row.logical_model ?? row.model ?? ""), "unknown"),
    method: String(row.method ?? ""),
    model: normalizeLabel(String(row.model ?? ""), "unknown"),
    outputTokens,
    path: normalizeLabel(String(row.path ?? ""), "/"),
    provider: normalizeLabel(String(row.provider ?? ""), "unknown"),
    requestId: String(row.request_id ?? ""),
    statusCode: normalizeCount(row.status_code),
    totalTokens: normalizeCount(row.total_tokens)
  };
}

const billableTokensSql = "MAX(input_tokens + output_tokens + cache_read_tokens + cache_write_tokens, total_tokens)";
const usageTotalsSelect = `
            COUNT(*) AS request_count,
            COALESCE(SUM(CASE
              WHEN cost_usd IS NOT NULL AND (${billableTokensSql} > 0 OR cost_usd > 0)
                AND (cost_source NOT IN (${["custom", ...listedCostSources].map((source) => `'${source}'`).join(", ")}) OR ((service_tier <> '' OR (priced_at <> '' AND julianday(priced_at) - julianday(created_at) > 1)) AND cost_source <> 'custom'))
              THEN cost_usd ELSE 0
            END), 0) AS estimated_cost_usd,
            COALESCE(SUM(CASE WHEN cost_usd IS NOT NULL AND (${billableTokensSql} > 0 OR cost_usd > 0) THEN 1 ELSE 0 END), 0) AS priced_request_count,
            COALESCE(SUM(CASE WHEN cost_usd IS NULL AND ${billableTokensSql} > 0 THEN 1 ELSE 0 END), 0) AS unpriced_request_count,
            COALESCE(SUM(input_tokens), 0) AS input_tokens,
            COALESCE(SUM(output_tokens), 0) AS output_tokens,
            COALESCE(SUM(cache_read_tokens), 0) AS cache_read_tokens,
            COALESCE(SUM(cache_write_tokens), 0) AS cache_write_tokens,
            COALESCE(SUM(CASE
              WHEN total_tokens > input_tokens + output_tokens + cache_read_tokens + cache_write_tokens THEN total_tokens
              ELSE input_tokens + output_tokens + cache_read_tokens + cache_write_tokens
            END), 0) AS computed_total_tokens,
            COALESCE(SUM(COALESCE(cost_usd, 0)), 0) AS cost_usd,
            COALESCE(SUM(duration_ms), 0) AS duration_ms,
            COALESCE(SUM(CASE WHEN status_code >= 200 AND status_code < 400 THEN 1 ELSE 0 END), 0) AS success_count,
            COALESCE(SUM(CASE WHEN status_code > 0 AND (status_code < 200 OR status_code >= 400) THEN 1 ELSE 0 END), 0) AS error_count,
            COALESCE(SUM(CASE
              WHEN total_tokens - output_tokens > input_tokens + cache_read_tokens + cache_write_tokens THEN total_tokens - output_tokens
              ELSE input_tokens + cache_read_tokens + cache_write_tokens
            END), 0) AS prompt_tokens
`;

function readUsageTotals(database: SqlDatabase, query: UsageWhereClause): UsageTotals {
  const row = queryRows(
    database,
    `
      SELECT
        ${usageTotalsSelect}
      FROM usage_events
      WHERE ${query.where}
    `,
    query.params
  )[0];
  return usageTotalsFromRow(row);
}

function readUsageSeries(
  database: SqlDatabase,
  range: UsageStatsRange,
  now: Date,
  query: UsageWhereClause
): UsageSeriesPoint[] {
  const unit: "day" | "hour" = range === "today" || range === "24h" ? "hour" : "day";
  const bucketExpression = unit === "hour"
    ? "strftime('%Y-%m-%d %H:00', created_at, 'localtime')"
    : "strftime('%Y-%m-%d', created_at, 'localtime')";
  const rows = queryRows(
    database,
    `
      SELECT
        ${bucketExpression} AS bucket,
        ${usageTotalsSelect}
      FROM usage_events
      WHERE ${query.where}
      GROUP BY bucket
    `,
    query.params
  );
  const totalsByBucket = new Map(rows.map((row) => [String(row.bucket ?? ""), usageTotalsFromRow(row)]));

  return buildBuckets(range, now).map(({ key, label }) => ({
    ...(totalsByBucket.get(key) ?? { ...emptyTotals }),
    bucket: key,
    label
  }));
}

function readModelRows(database: SqlDatabase, query: UsageWhereClause): UsageComparisonRow[] {
  const rows = readUsageGroupRows(
    database,
    query,
    "provider, model",
    "provider, model, MAX(credential_id) AS credential_id",
    8
  ).map((row) => ({
    ...usageTotalsFromRow(row),
    caption: normalizeLabel(String(row.provider ?? ""), "unknown"),
    credentialId: normalizeFilterValue(String(row.credential_id ?? "")),
    key: `${normalizeLabel(String(row.provider ?? ""), "unknown")}::${normalizeLabel(String(row.model ?? ""), "unknown")}`,
    label: normalizeLabel(String(row.model ?? ""), "unknown"),
    maxShare: 0,
    model: normalizeLabel(String(row.model ?? ""), "unknown"),
    provider: normalizeLabel(String(row.provider ?? ""), "unknown")
  }));
  return applyMaxShare(rows, (row) => row.totalTokens || row.requestCount);
}

function readClientModelRows(database: SqlDatabase, query: UsageWhereClause): UsageComparisonRow[] {
  const rows = readUsageGroupRows(
    database,
    query,
    "client, provider, credential_id, model",
    "client, provider, credential_id, model",
    25
  ).map((row) => {
    const client = normalizeLabel(String(row.client ?? ""), "unknown");
    const model = normalizeLabel(String(row.model ?? ""), "unknown");
    const provider = normalizeLabel(String(row.provider ?? ""), "unknown");
    const credentialId = normalizeFilterValue(String(row.credential_id ?? "")) ?? "";
    return {
      ...usageTotalsFromRow(row),
      caption: credentialId ? `${provider} / ${credentialId} / ${model}` : `${provider} / ${model}`,
      client,
      credentialId: credentialId || undefined,
      key: `${client}::${provider}::${credentialId}::${model}`,
      label: client,
      maxShare: 0,
      model,
      provider
    };
  });
  return applyMaxShare(rows, (row) => row.totalTokens || row.requestCount);
}

function readProviderModelRows(database: SqlDatabase, query: UsageWhereClause): UsageComparisonRow[] {
  const rows = readUsageGroupRows(
    database,
    query,
    "provider, credential_id, model",
    "provider, credential_id, model",
    25
  ).map((row) => {
    const model = normalizeLabel(String(row.model ?? ""), "unknown");
    const provider = normalizeLabel(String(row.provider ?? ""), "unknown");
    const credentialId = normalizeFilterValue(String(row.credential_id ?? "")) ?? "";
    return {
      ...usageTotalsFromRow(row),
      caption: credentialId ? `${credentialId} / ${model}` : model,
      credentialId: credentialId || undefined,
      key: `${provider}::${credentialId}::${model}`,
      label: provider,
      maxShare: 0,
      model,
      provider
    };
  });
  return applyMaxShare(rows, (row) => row.totalTokens || row.requestCount);
}

function readUsageGroupRows(
  database: SqlDatabase,
  query: UsageWhereClause,
  groupBy: string,
  selectColumns: string,
  limit: number
): Record<string, SqlValue>[] {
  return queryRows(
    database,
    `
      SELECT
        ${selectColumns},
        ${usageTotalsSelect}
      FROM usage_events
      WHERE ${query.where}
      GROUP BY ${groupBy}
      ORDER BY computed_total_tokens DESC, request_count DESC
      LIMIT ?
    `,
    [...query.params, limit]
  );
}

function readRecentRequestRows(database: SqlDatabase, query: UsageWhereClause): UsageComparisonRow[] {
  const events = queryRows(
    database,
    `
      SELECT
        id,
        created_at,
        request_id,
        client,
        method,
        path,
        model,
        logical_model,
        provider,
        credential_id,
        status_code,
        duration_ms,
        input_tokens,
        output_tokens,
        cache_read_tokens,
        cache_write_tokens,
        total_tokens,
        cost_usd,
        cost_source,
        priced_at,
        service_tier
      FROM usage_events
      WHERE ${query.where}
      ORDER BY created_at DESC, id DESC
      LIMIT 10
    `,
    query.params
  ).map(toStoredUsageEvent).reverse();
  return buildRecentRequestRows(events);
}

function usageTotalsFromRow(row: Record<string, SqlValue> | undefined): UsageTotals {
  const requestCount = normalizeCount(row?.request_count);
  if (requestCount === 0) {
    return { ...emptyTotals };
  }
  const successfulRequests = normalizeCount(row?.success_count);
  const errorCount = normalizeCount(row?.error_count);
  const promptTokens = normalizeCount(row?.prompt_tokens);
  const cacheTokens = normalizeCount(row?.cache_read_tokens);
  return {
    avgDurationMs: Math.round(normalizeCount(row?.duration_ms) / requestCount),
    cacheRatio: ratio(cacheTokens, promptTokens),
    cacheTokens,
    costUsd: normalizeCost(row?.cost_usd),
    errorCount,
    estimatedCostUsd: normalizeCost(row?.estimated_cost_usd),
    inputTokens: normalizeCount(row?.input_tokens),
    outputTokens: normalizeCount(row?.output_tokens),
    pricedRequestCount: normalizeCount(row?.priced_request_count),
    requestCount,
    successRate: ratio(successfulRequests, successfulRequests + errorCount),
    totalTokens: normalizeCount(row?.computed_total_tokens),
    unpricedRequestCount: normalizeCount(row?.unpriced_request_count)
  };
}

function buildSeries(range: UsageStatsRange, now: Date, events: StoredUsageEvent[]): UsageSeriesPoint[] {
  const buckets = buildBuckets(range, now);
  const grouped = new Map<string, StoredUsageEvent[]>();
  for (const event of events) {
    const key = formatBucketKey(new Date(event.createdAt), range === "today" || range === "24h" ? "hour" : "day");
    const bucket = grouped.get(key) ?? [];
    bucket.push(event);
    grouped.set(key, bucket);
  }

  return buckets.map(({ key, label }) => ({
    ...buildTotals(grouped.get(key) ?? []),
    bucket: key,
    label
  }));
}

function buildBuckets(
  range: UsageStatsRange,
  now: Date
): Array<{ key: string; label: string }> {
  if (range === "today" || range === "24h") {
    const start = range === "today" ? floorDay(now) : floorHour(now);
    if (range === "24h") {
      start.setHours(start.getHours() - 23);
    }
    const count = range === "today" ? floorHour(now).getHours() + 1 : 24;
    return Array.from({ length: count }, (_, index) => {
      const date = new Date(start);
      date.setHours(start.getHours() + index);
      return {
        key: formatBucketKey(date, "hour"),
        label: `${String(date.getHours()).padStart(2, "0")}:00`
      };
    });
  }

  const count = range === "7d" ? 7 : 30;
  const start = floorDay(now);
  start.setDate(start.getDate() - (count - 1));
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return {
      key: formatBucketKey(date, "day"),
      label: `${date.getMonth() + 1}/${date.getDate()}`
    };
  });
}

function buildRecentRequestRows(events: StoredUsageEvent[]): UsageComparisonRow[] {
  const recent = events.slice(-10).reverse();
  const rows = recent.map((event) => ({
    ...buildTotals([event]),
    caption: `${formatRequestTime(event.createdAt)} · ${event.client} · ${event.path} · ${event.statusCode}`,
    client: event.client,
    credentialId: event.credentialId || undefined,
    key: String(event.id),
    label: event.model || "unknown",
    logicalModel: event.logicalModel,
    maxShare: 0,
    model: event.model,
    provider: event.provider
  }));

  return applyMaxShare(rows, (row) => row.totalTokens || row.avgDurationMs || 1);
}

function applyMaxShare<T extends UsageComparisonRow>(
  rows: T[],
  readValue: (row: T) => number
): T[] {
  const max = Math.max(...rows.map(readValue), 0);
  return rows.map((row) => ({
    ...row,
    maxShare: max > 0 ? readValue(row) / max : 0
  }));
}

function buildTotals(events: StoredUsageEvent[]): UsageTotals {
  if (events.length === 0) {
    return { ...emptyTotals };
  }

  const requestCount = events.length;
  const inputTokens = sum(events, (event) => event.inputTokens);
  const outputTokens = sum(events, (event) => event.outputTokens);
  const cacheTokens = sum(events, (event) => event.cacheReadTokens);
  const costUsd = sum(events, (event) => event.costUsd);
  const totalTokens = sum(events, totalTokenCount);
  const promptTokens = sum(events, promptTokenCount);
  const successfulRequests = events.filter((event) => event.statusCode >= 200 && event.statusCode < 400).length;
  const errorCount = events.filter((event) => event.statusCode > 0 && (event.statusCode < 200 || event.statusCode >= 400)).length;

  return {
    avgDurationMs: Math.round(sum(events, (event) => event.durationMs) / requestCount),
    cacheRatio: ratio(cacheTokens, promptTokens),
    cacheTokens,
    costUsd,
    errorCount,
    estimatedCostUsd: sum(events, (event) => event.costBasis === "estimate" ? event.costUsd : 0),
    inputTokens,
    outputTokens,
    pricedRequestCount: events.filter((event) => event.costBasis !== undefined && event.costBasis !== "unknown").length,
    requestCount,
    successRate: ratio(successfulRequests, successfulRequests + errorCount),
    totalTokens,
    unpricedRequestCount: events.filter((event) => event.costBasis === "unknown").length
  };
}

function promptTokenCount(event: StoredUsageEvent): number {
  const cacheTokens = event.cacheReadTokens + event.cacheWriteTokens;
  const promptTokensFromTotal = event.totalTokens - event.outputTokens;
  return Math.max(event.inputTokens + cacheTokens, promptTokensFromTotal);
}

function totalTokenCount(event: StoredUsageEvent): number {
  return Math.max(
    event.totalTokens,
    event.inputTokens + event.outputTokens + event.cacheReadTokens + event.cacheWriteTokens
  );
}

function extractUsageFromBillingHeaders(headers: Headers): UsageNumbers | undefined {
  const inputTokens = readNumberHeader(headers, "x-gateway-billing-input-tokens");
  const outputTokens = readNumberHeader(headers, "x-gateway-billing-output-tokens");
  const cacheReadTokens = readNumberHeader(headers, "x-gateway-billing-cache-read-tokens");
  const cacheWrite1hTokens = readNumberHeader(headers, "x-gateway-billing-cache-write-1h-tokens");
  const cacheWrite5mTokens = readNumberHeader(headers, "x-gateway-billing-cache-write-5m-tokens");
  const cacheWriteTokens = readNumberHeader(headers, "x-gateway-billing-cache-write-tokens") ??
    sumOptionalNumbers(cacheWrite5mTokens, cacheWrite1hTokens);
  const totalTokens = readNumberHeader(headers, "x-gateway-billing-total-tokens");

  if ([inputTokens, outputTokens, cacheReadTokens, cacheWrite1hTokens, cacheWrite5mTokens, cacheWriteTokens, totalTokens].every((value) => value === undefined)) {
    return undefined;
  }

  return {
    cacheReadTokens,
    cacheWrite1hTokens,
    cacheWrite5mTokens,
    cacheWriteTokens,
    inputTokens,
    outputTokens,
    totalTokens
  };
}

function sumOptionalNumbers(...values: Array<number | undefined>): number | undefined {
  const present = values.filter((value): value is number => value !== undefined);
  return present.length > 0 ? present.reduce((total, value) => total + value, 0) : undefined;
}

function readHeader(headers: Headers, name: string): string | undefined {
  const value = headers.get(name)?.trim();
  return value || undefined;
}

function readCredentialId(headers: Headers): string | undefined {
  return readHeader(headers, "x-llmr-provider-credential-id") ?? parseCredentialChain(readHeader(headers, "x-llmr-provider-credential-chain"))[0];
}

function parseCredentialChain(value: string | undefined): string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  for (const item of (value ?? "").split(",")) {
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) {
      continue;
    }
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

function readNumberHeader(headers: Headers, name: string): number | undefined {
  return asNumber(readHeader(headers, name));
}

function asNumber(value: unknown): number | undefined {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : undefined;
}

function normalizeCount(value: unknown): number {
  return asNumber(value) ?? 0;
}

function normalizeCost(value: unknown): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function normalizeOptionalCost(value: unknown): number | undefined {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function splitRouteSelector(value: string | undefined): { model?: string; provider?: string } {
  const trimmed = value?.trim();
  if (!trimmed) {
    return {};
  }

  const separator = trimmed.indexOf("/");
  if (separator <= 0 || separator >= trimmed.length - 1) {
    return { model: trimmed };
  }

  return {
    model: trimmed.slice(separator + 1).trim(),
    provider: trimmed.slice(0, separator).trim()
  };
}

function normalizeLabel(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim();
  return trimmed || fallback;
}

function normalizeFilterValue(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed || undefined;
}

function getRangeSince(range: UsageStatsRange, now: Date): Date {
  const date = new Date(now);
  if (range === "today") {
    return floorDay(date);
  }
  if (range === "24h") {
    date.setHours(date.getHours() - 24);
  } else if (range === "7d") {
    date.setDate(date.getDate() - 7);
  } else {
    date.setDate(date.getDate() - 30);
  }
  return date;
}

function floorHour(date: Date): Date {
  const next = new Date(date);
  next.setMinutes(0, 0, 0);
  return next;
}

function floorDay(date: Date): Date {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function formatBucketKey(date: Date, unit: "day" | "hour"): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  if (unit === "day") {
    return `${year}-${month}-${day}`;
  }
  const hour = String(date.getHours()).padStart(2, "0");
  return `${year}-${month}-${day} ${hour}:00`;
}

function formatRequestTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "--:--";
  }
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function ratio(numerator: number, denominator: number): number {
  if (numerator <= 0 || denominator <= 0) {
    return 0;
  }
  return Math.min(1, numerator / denominator);
}

function sum<T>(items: T[], read: (item: T) => number): number {
  return items.reduce((total, item) => total + read(item), 0);
}

function emptySnapshot(range: UsageStatsRange): UsageStatsSnapshot {
  return {
    clientModels: [],
    generatedAt: new Date().toISOString(),
    models: [],
    priceSources: [],
    providerModels: [],
    range,
    recentRequests: [],
    series: buildSeries(range, new Date(), []),
    totals: { ...emptyTotals }
  };
}

function formatError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
