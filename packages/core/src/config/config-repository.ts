import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
  APP_CONFIG_DB_FILE,
  LEGACY_ACTIVE_CONFIG_FILE,
  LEGACY_APP_CONFIG_DB_FILES,
  LEGACY_API_KEYS_DB_FILES,
  LEGACY_CONFIG_FILE,
  ONBOARDING_FINISHED_AT_SETTING_KEY,
  ONBOARDING_FINISHED_FILE
} from "@llmr/core/config/constants";
import type { ApiKeyConfig, ApiKeyLimitConfig, AppsGatewayTurn } from "@llmr/core/contracts/app";
import { profileIdFromApiKeyId } from "@llmr/core/profiles/api-key";
import { createBetterSqliteDatabase, type BetterSqliteDatabase } from "@llmr/core/storage/sqlite-native";

type SqlDatabase = BetterSqliteDatabase;
type SqlValue = bigint | Buffer | number | string | null;

type StoredApiKeyRow = {
  createdAt: string;
  encryption: string;
  expiresAt: string;
  id: string;
  limitsJson: string;
  name: string;
  storedKey: string;
  trustedForwarder: boolean;
};

// `author` is an actor's JSON and `failureJson` a list of lines. A row written without `updatedAt` reads it as `createdAt`.
export type AppsGatewayVersionRow = {
  author?: string;
  binaryVersion?: string;
  createdAt: string;
  documentJson: string;
  failureJson?: string;
  gatewayId: string;
  note?: string;
  number: number;
  sha256: string;
  state: string;
  updatedAt?: string;
};

export type AppsGatewayDraftRow = Pick<AppsGatewayVersionRow, "author" | "documentJson" | "gatewayId" | "note" | "sha256"> & {
  // The `updatedAt` the caller loaded, the draft's or with no draft the active version's, or "replace" to replace any draft.
  loaded: { updatedAt: string } | "replace";
  // New values by their new refs. A ref is never written over.
  secrets: Record<string, string>;
};

export type AppsGatewaySupervisorRow = {
  createdAt: string;
  gatewayId: string;
  instance?: string;
  name: string;
  outageAt?: string;
  refusedInstanceAt?: string;
  refusedReportAt?: string;
  refusedReportReason?: string;
  reportJson?: string;
  revokedAt?: string;
  seenAt?: string;
};

// The turn to restart a remote gateway is one runtime_state row per gateway.
export function appsGatewayTurnKey(gatewayId: string): string {
  return `apps-gateway-turn:${gatewayId}`;
}

export type AppsGatewayVersionChange =
  | { from: "draft"; to: "active" | "candidate"; updatedAt: string }
  | { from: "candidate"; to: "active" | "draft" }
  | { failureJson: string; from: "candidate"; to: "failed" };

// The reads and writes of one transaction over a gateway's versions, events, supervisors and turn. Each is synchronous.
export type AppsGatewaySupervision = {
  changeVersionState(gatewayId: string, number: number, change: AppsGatewayVersionChange, secretPrefix: string, now: Date): void;
  insertEvent(gatewayId: string, event: AppsGatewayEventRow): void;
  readTurn(gatewayId: string): unknown;
  setVersionBinary(gatewayId: string, number: number, binaryVersion: string): void;
  supervisorByTokenDigest(tokenDigest: string): AppsGatewaySupervisorRow | undefined;
  version(gatewayId: string, number: number): AppsGatewayVersionRow | undefined;
  versionInState(gatewayId: string, state: "active" | "candidate"): AppsGatewayVersionRow | undefined;
  writeSupervisor(supervisor: AppsGatewaySupervisorRow): void;
  // undefined deletes the turn.
  writeTurn(gatewayId: string, turn: AppsGatewayTurn | undefined): void;
};

type AppsGatewayEventRow = {
  action: string;
  actorJson: string;
  at: string;
  basis?: string;
  detail?: string;
  outcome: string;
  version?: number;
};

const appConfigKey = "default";
const plainStorage = "plain";
const privateDirMode = 0o700;
const privateFileMode = 0o600;
const backupDedupMigrationId = "legacy-storage-backup-dedup-v1";
const cleanupQueueBackfillMigrationId = "legacy-storage-cleanup-queue-v1";
const unifiedConfigMigrationId = "unified-config-store-v1";
const appsGatewayAdminKeyRefsMigrationId = "apps-gateway-admin-key-refs-v1";
// A record names its secret by ref, so only a ref this code wrote, marked by this prefix, is read or deleted.
export const appsGatewayAdminKeyRefPrefix = "apps-gateway-admin-key:";
// 9.3.0 to 9.4.0 stored an admin key under a bare UUID, a form no other secret takes.
const olderAdminKeyRef = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const legacyJsonConfigFiles = [
  LEGACY_ACTIVE_CONFIG_FILE,
  LEGACY_CONFIG_FILE
];

type ConfigRepositoryOptions = {
  removeFile?: (file: string) => void;
};

export class AppConfigConflictError extends Error {
  readonly statusCode = 409;
  constructor() {
    super("Configuration changed since it was loaded. Reload the configuration and reapply your changes before saving.");
    this.name = "AppConfigConflictError";
  }
}

/** Theme, managed apps gateways and gateway credentials have independent, atomic save operations. */
export function appConfigRevision(value: unknown): string {
  const { appsGateways: _appsGateways, theme: _theme, configRevision: _revision, APIKEY: _key, APIKEYS: _keys, ...settings } =
    value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
  return createHash("sha256").update(JSON.stringify(settings)).digest("hex");
}

export class ConfigRepository {
  private database?: SqlDatabase;
  private initPromise?: Promise<SqlDatabase>;
  private readonly removeFile: (file: string) => void;

  constructor(
    private readonly dbFile: string,
    options: ConfigRepositoryOptions = {}
  ) {
    this.removeFile = options.removeFile ?? ((file) => rmSync(file, { force: true }));
  }

  async readAppConfig(): Promise<unknown | undefined> {
    return this.readSetting(appConfigKey);
  }

  async readSetting(key: string): Promise<unknown | undefined> {
    const database = await this.getDatabase();
    const row = queryRows(database, "SELECT value_json FROM app_config WHERE key = ? LIMIT 1", [key])[0];
    const valueJson = readString(row?.value_json);
    return valueJson ? JSON.parse(valueJson) as unknown : undefined;
  }

  async replaceAppConfig(value: unknown): Promise<void> {
    const database = await this.getDatabase();
    replaceAppConfigRow(database, appConfigKey, value);
    secureDatabaseFilePermissions(this.dbFile);
  }

  async updateAppConfig(update: (current: unknown | undefined) => unknown): Promise<void> {
    const database = await this.getDatabase();
    runTransaction(database, () => {
      const row = database.prepare("SELECT value_json FROM app_config WHERE key = ?").get(appConfigKey) as { value_json: string } | undefined;
      replaceAppConfigRow(database, appConfigKey, update(row ? JSON.parse(row.value_json) : undefined));
    });
    secureDatabaseFilePermissions(this.dbFile);
  }

  async replaceSetting(key: string, value: unknown): Promise<void> {
    const database = await this.getDatabase();
    replaceAppConfigRow(database, key, value);
    secureDatabaseFilePermissions(this.dbFile);
  }

  async readRuntimeState(key: string): Promise<unknown | undefined> {
    const database = await this.getDatabase();
    const row = queryRows(database, "SELECT value_json FROM runtime_state WHERE key = ? LIMIT 1", [key])[0];
    const valueJson = readString(row?.value_json);
    return valueJson ? JSON.parse(valueJson) as unknown : undefined;
  }

  async replaceRuntimeState(key: string, value: unknown): Promise<void> {
    const database = await this.getDatabase();
    replaceJsonRow(database, "runtime_state", key, value);
    secureDatabaseFilePermissions(this.dbFile);
  }

  // update runs inside BEGIN IMMEDIATE and the commit follows its return, so it must not await. A row that is not
  // JSON reaches it as undefined.
  async updateRuntimeState(key: string, update: (current: unknown) => unknown): Promise<unknown> {
    const database = await this.getDatabase();
    let next: unknown;
    runTransaction(database, () => {
      const row = database.prepare("SELECT value_json FROM runtime_state WHERE key = ?").get(key) as { value_json: string } | undefined;
      next = update(row ? parseJsonOrUndefined(row.value_json) : undefined);
      if (next instanceof Promise) throw new Error("updateRuntimeState needs a synchronous update.");
      if (next === undefined) database.prepare("DELETE FROM runtime_state WHERE key = ?").run(key);
      else replaceJsonRow(database, "runtime_state", key, next);
    });
    secureDatabaseFilePermissions(this.dbFile);
    return next;
  }

  async deleteRuntimeState(key: string): Promise<void> {
    const database = await this.getDatabase();
    database.prepare("DELETE FROM runtime_state WHERE key = ?").run(key);
    secureDatabaseFilePermissions(this.dbFile);
  }

  async readSecret(ref: string): Promise<string | undefined> {
    const database = await this.getDatabase();
    const row = queryRows(database, "SELECT value FROM secrets WHERE ref = ? LIMIT 1", [ref])[0];
    return typeof row?.value === "string" ? row.value : undefined;
  }

  async replaceSecret(ref: string, value: string): Promise<void> {
    if (!ref) throw new Error("A secret needs a reference.");
    if (!value) throw new Error("A secret needs a value.");
    const database = await this.getDatabase();
    database.prepare(`
      INSERT INTO secrets (ref, value, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(ref) DO UPDATE SET
        value = excluded.value,
        updated_at = excluded.updated_at
    `).run(ref, value, new Date().toISOString());
    secureDatabaseFilePermissions(this.dbFile);
  }

  async deleteSecret(ref: string): Promise<void> {
    const database = await this.getDatabase();
    database.prepare("DELETE FROM secrets WHERE ref = ?").run(ref);
    secureDatabaseFilePermissions(this.dbFile);
  }

  async deleteSecretsWithPrefix(prefix: string): Promise<void> {
    if (!prefix) throw new Error("A prefix is needed to delete secrets by prefix.");
    const database = await this.getDatabase();
    deleteSecretsWithPrefix(database, prefix);
    secureDatabaseFilePermissions(this.dbFile);
  }

  // The number is checked first: a taken number would otherwise be reported by whichever index SQLite checks first.
  async insertAppsGatewayVersion(version: AppsGatewayVersionRow, event?: AppsGatewayEventRow): Promise<void> {
    const database = await this.getDatabase();
    runTransaction(database, () => {
      if (queryRows(database, "SELECT 1 FROM apps_gateway_versions WHERE gateway_id = ? AND number = ?", [version.gatewayId, version.number]).length > 0) {
        throw new Error(`The gateway ${version.gatewayId} already has version ${version.number}.`);
      }
      insertAppsGatewayVersionRow(database, version);
      if (event) insertAppsGatewayEventRow(database, version.gatewayId, event);
    });
    secureDatabaseFilePermissions(this.dbFile);
  }

  async readAppsGatewayVersionInState(gatewayId: string, state: string): Promise<AppsGatewayVersionRow | undefined> {
    const database = await this.getDatabase();
    const row = queryRows(database, `
      SELECT ${versionColumns}
      FROM apps_gateway_versions
      WHERE gateway_id = ? AND state = ?
      ORDER BY number DESC
      LIMIT 1
    `, [gatewayId, state])[0];
    return row ? toAppsGatewayVersionRow(gatewayId, row) : undefined;
  }

  async readAppsGatewayVersion(gatewayId: string, number: number): Promise<AppsGatewayVersionRow | undefined> {
    const database = await this.getDatabase();
    const row = queryRows(database, `SELECT ${versionColumns} FROM apps_gateway_versions WHERE gateway_id = ? AND number = ?`, [gatewayId, number])[0];
    return row ? toAppsGatewayVersionRow(gatewayId, row) : undefined;
  }

  async listAppsGatewayVersions(gatewayId: string): Promise<AppsGatewayVersionRow[]> {
    const database = await this.getDatabase();
    return queryRows(database, `SELECT ${versionColumns} FROM apps_gateway_versions WHERE gateway_id = ? ORDER BY number DESC`, [gatewayId])
      .map((row) => toAppsGatewayVersionRow(gatewayId, row));
  }

  // The draft takes the number after the highest one. This method changes or deletes only a draft's row. Its new secrets,
  // the row and the sweep share one transaction, so a failed write leaves no new secret behind.
  async saveAppsGatewayDraft(draft: AppsGatewayDraftRow, secretPrefix: string): Promise<number> {
    const database = await this.getDatabase();
    let number = 0;
    runTransaction(database, () => {
      refuseWhilePublishing(database, draft.gatewayId);
      const current = versionRowInState(database, draft.gatewayId, "draft");
      // With no draft the editor loaded the active version, whose time a publish moves. A new draft's time comes after
      // it, so the two never match.
      const loadedFrom = current ?? versionRowInState(database, draft.gatewayId, "active");
      if (draft.loaded !== "replace" && !sameTime(loadedFrom?.updatedAt, draft.loaded.updatedAt)) throw new Error("The draft changed since you opened it.");
      const updatedAt = nextUpdatedAt(loadedFrom?.updatedAt);
      for (const [ref, value] of Object.entries(draft.secrets)) {
        if (!ref.startsWith(secretPrefix) || !value) throw new Error("A draft's new secret needs this gateway's reference and a value.");
        database.prepare("INSERT INTO secrets (ref, value, updated_at) VALUES (?, ?, ?)").run(ref, value, updatedAt);
      }
      if (current && draft.loaded !== "replace") {
        number = current.number;
        database.prepare(`
          UPDATE apps_gateway_versions SET document_json = ?, sha256 = ?, author = ?, note = ?, updated_at = ?
          WHERE gateway_id = ? AND number = ? AND state = 'draft'
        `).run(draft.documentJson, draft.sha256, draft.author ?? null, draft.note ?? null, updatedAt, draft.gatewayId, number);
      } else {
        if (current) database.prepare("DELETE FROM apps_gateway_versions WHERE gateway_id = ? AND number = ? AND state = 'draft'").run(draft.gatewayId, current.number);
        number = Number(queryRows(database, "SELECT COALESCE(MAX(number), 0) + 1 AS next FROM apps_gateway_versions WHERE gateway_id = ?", [draft.gatewayId])[0]?.next);
        insertAppsGatewayVersionRow(database, { ...draft, createdAt: updatedAt, number, state: "draft", updatedAt });
      }
      sweepAppsGatewaySecrets(database, draft.gatewayId, secretPrefix);
    });
    secureDatabaseFilePermissions(this.dbFile);
    return number;
  }

  async discardAppsGatewayDraft(gatewayId: string, secretPrefix: string): Promise<void> {
    const database = await this.getDatabase();
    runTransaction(database, () => {
      refuseWhilePublishing(database, gatewayId);
      database.prepare("DELETE FROM apps_gateway_versions WHERE gateway_id = ? AND state = 'draft'").run(gatewayId);
      sweepAppsGatewaySecrets(database, gatewayId, secretPrefix);
    });
    secureDatabaseFilePermissions(this.dbFile);
  }

  async changeAppsGatewayVersionState(gatewayId: string, number: number, change: AppsGatewayVersionChange, secretPrefix: string): Promise<void> {
    const database = await this.getDatabase();
    runTransaction(database, () => changeVersionState(database, gatewayId, number, change, secretPrefix, Date.now()));
    secureDatabaseFilePermissions(this.dbFile);
  }

  // `operation` runs inside BEGIN IMMEDIATE and the commit follows its return, so it must not await.
  async runAppsGatewaySupervision<T>(operation: (store: AppsGatewaySupervision) => T): Promise<T> {
    const database = await this.getDatabase();
    let result: T | undefined;
    runTransaction(database, () => {
      result = operation({
        changeVersionState: (gatewayId, number, change, secretPrefix, now) => changeVersionState(database, gatewayId, number, change, secretPrefix, now.getTime()),
        insertEvent: (gatewayId, event) => insertAppsGatewayEventRow(database, gatewayId, event),
        readTurn: (gatewayId) => {
          const row = database.prepare("SELECT value_json FROM runtime_state WHERE key = ?").get(appsGatewayTurnKey(gatewayId)) as { value_json: string } | undefined;
          return row ? parseJsonOrUndefined(row.value_json) : undefined;
        },
        setVersionBinary: (gatewayId, number, binaryVersion) => {
          database.prepare("UPDATE apps_gateway_versions SET binary_version = ? WHERE gateway_id = ? AND number = ?").run(binaryVersion, gatewayId, number);
        },
        supervisorByTokenDigest: (tokenDigest) => supervisorRows(database, "token_sha256 = ?", [tokenDigest])[0],
        version: (gatewayId, number) => {
          const row = queryRows(database, `SELECT ${versionColumns} FROM apps_gateway_versions WHERE gateway_id = ? AND number = ?`, [gatewayId, number])[0];
          return row ? toAppsGatewayVersionRow(gatewayId, row) : undefined;
        },
        versionInState: (gatewayId, state) => versionRowInState(database, gatewayId, state),
        writeSupervisor: (supervisor) => {
          database.prepare(`
            UPDATE apps_gateway_supervisors SET instance = ?, seen_at = ?, refused_instance_at = ?, outage_at = ?, report_json = ?,
              refused_report_at = ?, refused_report_reason = ?
            WHERE gateway_id = ? AND name = ?
          `).run(
            supervisor.instance ?? null, supervisor.seenAt ?? null, supervisor.refusedInstanceAt ?? null, supervisor.outageAt ?? null,
            supervisor.reportJson ?? null, supervisor.refusedReportAt ?? null, supervisor.refusedReportReason ?? null, supervisor.gatewayId, supervisor.name
          );
        },
        writeTurn: (gatewayId, turn) => {
          if (turn === undefined) database.prepare("DELETE FROM runtime_state WHERE key = ?").run(appsGatewayTurnKey(gatewayId));
          else replaceJsonRow(database, "runtime_state", appsGatewayTurnKey(gatewayId), turn);
        }
      });
      if (result instanceof Promise) throw new Error("runAppsGatewaySupervision needs a synchronous operation.");
    });
    secureDatabaseFilePermissions(this.dbFile);
    return result as T;
  }

  // Not a change of the version, so its updated_at stays, and an editor that loaded it is not refused.
  async setAppsGatewayVersionBinary(gatewayId: string, number: number, binaryVersion: string): Promise<void> {
    const database = await this.getDatabase();
    const { changes } = database.prepare("UPDATE apps_gateway_versions SET binary_version = ? WHERE gateway_id = ? AND number = ?").run(binaryVersion, gatewayId, number);
    if (changes === 0) throw new Error(`The gateway ${gatewayId} has no version ${number}.`);
    secureDatabaseFilePermissions(this.dbFile);
  }

  async insertAppsGatewayEvent(gatewayId: string, event: AppsGatewayEventRow): Promise<void> {
    const database = await this.getDatabase();
    insertAppsGatewayEventRow(database, gatewayId, event);
    secureDatabaseFilePermissions(this.dbFile);
  }

  async listAppsGatewayEvents(gatewayId: string, limit: number): Promise<Array<AppsGatewayEventRow & { id: number }>> {
    if (!Number.isInteger(limit) || limit < 1) throw new Error("An event history's limit must be a whole number from 1.");
    const database = await this.getDatabase();
    return queryRows(database, `
      SELECT id, at, actor_json, action, version, outcome, basis, detail
      FROM apps_gateway_events
      WHERE gateway_id = ?
      ORDER BY id DESC
      LIMIT ?
    `, [gatewayId, limit]).map((row) => ({
      action: String(row.action),
      actorJson: String(row.actor_json),
      at: String(row.at),
      ...(row.basis === null ? {} : { basis: String(row.basis) }),
      ...(row.detail === null ? {} : { detail: String(row.detail) }),
      id: Number(row.id),
      outcome: String(row.outcome),
      ...(row.version === null ? {} : { version: Number(row.version) })
    }));
  }

  // The remove event is kept so the record of a removal outlives the gateway. A remote gateway names no secret of this
  // store, so its remove passes no prefix.
  async deleteAppsGatewayData(gatewayId: string, secretPrefix?: string): Promise<void> {
    if (secretPrefix === "") throw new Error("A prefix is needed to delete a gateway's secrets.");
    const database = await this.getDatabase();
    runTransaction(database, () => {
      database.prepare("DELETE FROM apps_gateway_versions WHERE gateway_id = ?").run(gatewayId);
      if (secretPrefix !== undefined) deleteSecretsWithPrefix(database, secretPrefix);
      database.prepare("DELETE FROM apps_gateway_events WHERE gateway_id = ? AND action <> 'remove'").run(gatewayId);
      database.prepare("DELETE FROM apps_gateway_supervisors WHERE gateway_id = ?").run(gatewayId);
      database.prepare("DELETE FROM runtime_state WHERE key = ?").run(appsGatewayTurnKey(gatewayId));
    });
    secureDatabaseFilePermissions(this.dbFile);
  }

  // A revoked row stays, so a name the record still shows is never given to another supervisor.
  async insertAppsGatewaySupervisor(supervisor: AppsGatewaySupervisorRow & { tokenSha256: string }, event?: AppsGatewayEventRow): Promise<void> {
    const database = await this.getDatabase();
    runTransaction(database, () => {
      const existing = supervisorRows(database, "gateway_id = ? AND name = ?", [supervisor.gatewayId, supervisor.name])[0];
      if (existing) {
        throw new Error(existing.revokedAt
          ? `This gateway's supervisor ${supervisor.name} was revoked, and a revoked name is not used again.`
          : `This gateway already has a supervisor named ${supervisor.name}.`);
      }
      database.prepare("INSERT INTO apps_gateway_supervisors (gateway_id, name, token_sha256, created_at) VALUES (?, ?, ?, ?)")
        .run(supervisor.gatewayId, supervisor.name, supervisor.tokenSha256, supervisor.createdAt);
      if (event) insertAppsGatewayEventRow(database, supervisor.gatewayId, event);
    });
    secureDatabaseFilePermissions(this.dbFile);
  }

  // A revoke of a revoked supervisor keeps its first time and writes no second event.
  async revokeAppsGatewaySupervisor(gatewayId: string, name: string, revokedAt: string, event?: AppsGatewayEventRow): Promise<void> {
    const database = await this.getDatabase();
    runTransaction(database, () => {
      const existing = supervisorRows(database, "gateway_id = ? AND name = ?", [gatewayId, name])[0];
      if (!existing) throw new Error(`This gateway has no supervisor named ${name}.`);
      if (existing.revokedAt !== undefined) return;
      database.prepare("UPDATE apps_gateway_supervisors SET revoked_at = ? WHERE gateway_id = ? AND name = ?").run(revokedAt, gatewayId, name);
      if (event) insertAppsGatewayEventRow(database, gatewayId, event);
    });
    secureDatabaseFilePermissions(this.dbFile);
  }

  async readAppsGatewaySupervisorByTokenDigest(tokenDigest: string): Promise<AppsGatewaySupervisorRow | undefined> {
    const database = await this.getDatabase();
    return supervisorRows(database, "token_sha256 = ?", [tokenDigest])[0];
  }

  async listAppsGatewaySupervisors(gatewayId: string): Promise<AppsGatewaySupervisorRow[]> {
    const database = await this.getDatabase();
    return supervisorRows(database, "gateway_id = ? ORDER BY created_at, name", [gatewayId]);
  }

  async listApiKeys(): Promise<ApiKeyConfig[]> {
    const database = await this.getDatabase();
    return listApiKeys(database);
  }

  async updateApiKeys(update: (current: ApiKeyConfig[]) => ApiKeyConfig[]): Promise<ApiKeyConfig[]> {
    const database = await this.getDatabase();
    let result: ApiKeyConfig[] = [];
    runTransaction(database, () => {
      const current = listApiKeys(database);
      result = uniqueApiKeyConfigs(update(current));
      if (JSON.stringify(result) !== JSON.stringify(current)) {
        replaceApiKeyRows(database, result);
      }
    });
    secureDatabaseFilePermissions(this.dbFile);
    return result;
  }

  async replaceConfigSnapshot(
    update: (current: unknown | undefined) => unknown,
    updateApiKeys: (current: ApiKeyConfig[]) => ApiKeyConfig[],
    expectedRevision?: string
  ): Promise<ApiKeyConfig[]> {
    const database = await this.getDatabase();
    let result: ApiKeyConfig[] = [];
    runTransaction(database, () => {
      const row = database.prepare("SELECT value_json FROM app_config WHERE key = ?").get(appConfigKey) as { value_json: string } | undefined;
      const stored = row ? JSON.parse(row.value_json) as unknown : undefined;
      if (expectedRevision !== undefined && appConfigRevision(stored) !== expectedRevision) throw new AppConfigConflictError();
      replaceAppConfigRow(database, appConfigKey, update(stored));
      const current = listApiKeys(database);
      result = uniqueApiKeyConfigs(updateApiKeys(current));
      if (JSON.stringify(result) !== JSON.stringify(current)) {
        replaceApiKeyRows(database, result);
      }
    });
    secureDatabaseFilePermissions(this.dbFile);
    return result;
  }

  async archiveLegacyJsonConfigFiles(files: string[]): Promise<void> {
    const requestedFiles = uniquePaths(files);
    const unsupportedFiles = requestedFiles.filter(
      (file) => !legacyJsonConfigFiles.some((candidate) => samePath(candidate, file))
    );
    if (unsupportedFiles.length > 0) {
      throw new Error(`Refusing to archive unknown legacy JSON config file: ${unsupportedFiles.join(", ")}`);
    }
    if (requestedFiles.length === 0) {
      return;
    }
    const database = await this.getDatabase();
    archiveAndRemoveFiles(database, requestedFiles, "legacy-json-config", this.removeFile);
  }

  private async getDatabase(): Promise<SqlDatabase> {
    if (this.database) {
      return this.database;
    }
    this.initPromise ??= this.open().catch((error) => {
      this.initPromise = undefined;
      throw error;
    });
    return this.initPromise;
  }

  private async open(): Promise<SqlDatabase> {
    const dbDir = dirname(this.dbFile);
    mkdirSync(dbDir, { mode: privateDirMode, recursive: true });
    securePathPermissions(dbDir, privateDirMode);
    const database = createBetterSqliteDatabase(this.dbFile);
    try {
      configureSqliteDatabase(database);
      createSchema(database);
      migrateLegacySqliteStores(database, this.removeFile);
      migrateLegacyOnboardingMarker(database, this.removeFile);
      clearOlderAppsGatewayAdminKeys(database);
      drainLegacyCleanup(database, this.removeFile, "legacy-json-config");
    } catch (error) {
      database.close();
      throw error;
    }

    this.database = database;
    secureDatabaseFilePermissions(this.dbFile);
    return database;
  }
}

export const configRepository = new ConfigRepository(APP_CONFIG_DB_FILE);

export async function loadPersistedAppConfig(): Promise<unknown | undefined> {
  return configRepository.readAppConfig();
}

export async function loadPersistedAppSetting(key: string): Promise<unknown | undefined> {
  return configRepository.readSetting(key);
}

export async function replacePersistedAppConfig(value: unknown): Promise<void> {
  await configRepository.replaceAppConfig(value);
}

export async function updatePersistedAppConfig(update: (current: unknown | undefined) => unknown): Promise<void> {
  await configRepository.updateAppConfig(update);
}

export async function replacePersistedAppSetting(key: string, value: unknown): Promise<void> {
  await configRepository.replaceSetting(key, value);
}

export async function loadPersistedRuntimeState(key: string): Promise<unknown | undefined> {
  return configRepository.readRuntimeState(key);
}

export async function replacePersistedRuntimeState(key: string, value: unknown): Promise<void> {
  await configRepository.replaceRuntimeState(key, value);
}

export async function updatePersistedRuntimeState(key: string, update: (current: unknown) => unknown): Promise<unknown> {
  return configRepository.updateRuntimeState(key, update);
}

export async function deletePersistedRuntimeState(key: string): Promise<void> {
  await configRepository.deleteRuntimeState(key);
}

export async function loadPersistedSecret(ref: string): Promise<string | undefined> {
  return configRepository.readSecret(ref);
}

export async function replacePersistedSecret(ref: string, value: string): Promise<void> {
  await configRepository.replaceSecret(ref, value);
}

export async function deletePersistedSecret(ref: string): Promise<void> {
  await configRepository.deleteSecret(ref);
}

export async function deletePersistedSecretsWithPrefix(prefix: string): Promise<void> {
  await configRepository.deleteSecretsWithPrefix(prefix);
}

export async function insertPersistedAppsGatewayVersion(version: AppsGatewayVersionRow, event?: AppsGatewayEventRow): Promise<void> {
  await configRepository.insertAppsGatewayVersion(version, event);
}

export async function loadPersistedAppsGatewayVersionInState(gatewayId: string, state: string): Promise<AppsGatewayVersionRow | undefined> {
  return configRepository.readAppsGatewayVersionInState(gatewayId, state);
}

export async function loadPersistedAppsGatewayVersion(gatewayId: string, number: number): Promise<AppsGatewayVersionRow | undefined> {
  return configRepository.readAppsGatewayVersion(gatewayId, number);
}

export async function loadPersistedAppsGatewayVersions(gatewayId: string): Promise<AppsGatewayVersionRow[]> {
  return configRepository.listAppsGatewayVersions(gatewayId);
}

export async function savePersistedAppsGatewayDraft(draft: AppsGatewayDraftRow, secretPrefix: string): Promise<number> {
  return configRepository.saveAppsGatewayDraft(draft, secretPrefix);
}

export async function discardPersistedAppsGatewayDraft(gatewayId: string, secretPrefix: string): Promise<void> {
  await configRepository.discardAppsGatewayDraft(gatewayId, secretPrefix);
}

export async function runPersistedAppsGatewaySupervision<T>(operation: (store: AppsGatewaySupervision) => T): Promise<T> {
  return configRepository.runAppsGatewaySupervision(operation);
}

export async function changePersistedAppsGatewayVersionState(
  ...args: Parameters<ConfigRepository["changeAppsGatewayVersionState"]>
): Promise<void> {
  await configRepository.changeAppsGatewayVersionState(...args);
}

export async function setPersistedAppsGatewayVersionBinary(gatewayId: string, number: number, binaryVersion: string): Promise<void> {
  await configRepository.setAppsGatewayVersionBinary(gatewayId, number, binaryVersion);
}

export async function insertPersistedAppsGatewayEvent(gatewayId: string, event: AppsGatewayEventRow): Promise<void> {
  await configRepository.insertAppsGatewayEvent(gatewayId, event);
}

export async function loadPersistedAppsGatewayEvents(gatewayId: string, limit: number): Promise<Array<AppsGatewayEventRow & { id: number }>> {
  return configRepository.listAppsGatewayEvents(gatewayId, limit);
}

export async function deletePersistedAppsGatewayData(gatewayId: string, secretPrefix?: string): Promise<void> {
  await configRepository.deleteAppsGatewayData(gatewayId, secretPrefix);
}

export async function insertPersistedAppsGatewaySupervisor(supervisor: AppsGatewaySupervisorRow & { tokenSha256: string }, event?: AppsGatewayEventRow): Promise<void> {
  await configRepository.insertAppsGatewaySupervisor(supervisor, event);
}

export async function revokePersistedAppsGatewaySupervisor(gatewayId: string, name: string, revokedAt: string, event?: AppsGatewayEventRow): Promise<void> {
  await configRepository.revokeAppsGatewaySupervisor(gatewayId, name, revokedAt, event);
}

export async function loadPersistedAppsGatewaySupervisorByTokenDigest(tokenDigest: string): Promise<AppsGatewaySupervisorRow | undefined> {
  return configRepository.readAppsGatewaySupervisorByTokenDigest(tokenDigest);
}

export async function loadPersistedAppsGatewaySupervisors(gatewayId: string): Promise<AppsGatewaySupervisorRow[]> {
  return configRepository.listAppsGatewaySupervisors(gatewayId);
}

export async function loadPersistedApiKeys(): Promise<ApiKeyConfig[]> {
  return configRepository.listApiKeys();
}

export async function updatePersistedApiKeys(update: (current: ApiKeyConfig[]) => ApiKeyConfig[]): Promise<ApiKeyConfig[]> {
  return configRepository.updateApiKeys(update);
}

export async function replacePersistedConfigSnapshot(
  update: (current: unknown | undefined) => unknown,
  updateApiKeys: (current: ApiKeyConfig[]) => ApiKeyConfig[],
  expectedRevision?: string
): Promise<ApiKeyConfig[]> {
  return configRepository.replaceConfigSnapshot(update, updateApiKeys, expectedRevision);
}

export async function archiveLegacyJsonConfigFiles(files: string[]): Promise<void> {
  await configRepository.archiveLegacyJsonConfigFiles(files);
}

function createSchema(database: SqlDatabase): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS app_config (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS api_keys (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL DEFAULT '',
      encrypted_key TEXT NOT NULL,
      encryption TEXT NOT NULL DEFAULT '${plainStorage}',
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL DEFAULT '',
      limits_json TEXT NOT NULL DEFAULT '',
      trusted_forwarder INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS api_keys_created_at_idx ON api_keys(created_at);

    CREATE TABLE IF NOT EXISTS secrets (
      ref TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS apps_gateway_versions (
      gateway_id TEXT NOT NULL,
      number INTEGER NOT NULL,
      document_json TEXT NOT NULL,
      sha256 TEXT NOT NULL,
      author TEXT,
      note TEXT,
      created_at TEXT NOT NULL,
      state TEXT NOT NULL,
      PRIMARY KEY (gateway_id, number)
    );

    CREATE TABLE IF NOT EXISTS apps_gateway_events (
      id INTEGER PRIMARY KEY,
      gateway_id TEXT NOT NULL,
      at TEXT NOT NULL,
      actor_json TEXT NOT NULL,
      action TEXT NOT NULL,
      version INTEGER,
      outcome TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS apps_gateway_events_gateway_idx ON apps_gateway_events(gateway_id, id);
    CREATE UNIQUE INDEX IF NOT EXISTS apps_gateway_versions_one_draft_idx ON apps_gateway_versions(gateway_id) WHERE state = 'draft';
    CREATE UNIQUE INDEX IF NOT EXISTS apps_gateway_versions_one_candidate_idx ON apps_gateway_versions(gateway_id) WHERE state = 'candidate';
    CREATE UNIQUE INDEX IF NOT EXISTS apps_gateway_versions_one_active_idx ON apps_gateway_versions(gateway_id) WHERE state = 'active';

    CREATE TABLE IF NOT EXISTS apps_gateway_supervisors (
      gateway_id TEXT NOT NULL,
      name TEXT NOT NULL,
      token_sha256 TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL,
      revoked_at TEXT,
      instance TEXT,
      seen_at TEXT,
      refused_instance_at TEXT,
      outage_at TEXT,
      report_json TEXT,
      refused_report_at TEXT,
      refused_report_reason TEXT,
      PRIMARY KEY (gateway_id, name)
    );

    CREATE TABLE IF NOT EXISTS config_schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL,
      details_json TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS runtime_state (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS legacy_storage_backups (
      id TEXT PRIMARY KEY,
      source_path TEXT NOT NULL,
      source_kind TEXT NOT NULL,
      sha256 TEXT NOT NULL,
      content BLOB NOT NULL,
      archived_at TEXT NOT NULL
    );

    DELETE FROM legacy_storage_backups
    WHERE NOT EXISTS (
      SELECT 1
      FROM config_schema_migrations
      WHERE id = '${backupDedupMigrationId}'
    )
    AND rowid NOT IN (
      SELECT MIN(rowid)
      FROM legacy_storage_backups
      GROUP BY source_path, source_kind, sha256
    );

    CREATE UNIQUE INDEX IF NOT EXISTS legacy_storage_backups_content_idx
    ON legacy_storage_backups(source_kind, source_path, sha256);

    INSERT OR IGNORE INTO config_schema_migrations (id, applied_at, details_json)
    VALUES ('${backupDedupMigrationId}', '${new Date().toISOString()}', '');

    CREATE TABLE IF NOT EXISTS legacy_storage_cleanup (
      source_path TEXT PRIMARY KEY,
      source_kind TEXT NOT NULL,
      sha256 TEXT NOT NULL,
      queued_at TEXT NOT NULL
    );

    INSERT OR IGNORE INTO legacy_storage_cleanup (
      source_path,
      source_kind,
      sha256,
      queued_at
    )
    SELECT
      source_path,
      source_kind,
      sha256,
      archived_at
    FROM legacy_storage_backups
    WHERE NOT EXISTS (
      SELECT 1
      FROM config_schema_migrations
      WHERE id = '${cleanupQueueBackfillMigrationId}'
    );

    INSERT OR IGNORE INTO config_schema_migrations (id, applied_at, details_json)
    VALUES ('${cleanupQueueBackfillMigrationId}', '${new Date().toISOString()}', '');
  `);
  runTransaction(database, () => {
    if (!queryRows(database, "PRAGMA table_info(api_keys)").some((column) => column.name === "trusted_forwarder")) {
      database.exec("ALTER TABLE api_keys ADD COLUMN trusted_forwarder INTEGER NOT NULL DEFAULT 0");
    }
    addTextColumns(database, "apps_gateway_versions", ["updated_at", "binary_version", "failure_json"]);
    addTextColumns(database, "apps_gateway_events", ["basis", "detail"]);
    addTextColumns(database, "apps_gateway_supervisors", ["refused_report_at", "refused_report_reason"]);
  });
}

function addTextColumns(database: SqlDatabase, table: string, columns: string[]): void {
  const present = new Set(queryRows(database, `PRAGMA table_info(${table})`).map((column) => column.name));
  for (const column of columns) {
    if (!present.has(column)) database.exec(`ALTER TABLE ${table} ADD COLUMN ${column} TEXT`);
  }
}

const versionColumns = "number, document_json, sha256, author, note, created_at, updated_at, state, binary_version, failure_json";

function toAppsGatewayVersionRow(gatewayId: string, row: Record<string, SqlValue>): AppsGatewayVersionRow {
  const text = (value: SqlValue) => (value === null ? undefined : String(value));
  return {
    author: text(row.author),
    binaryVersion: text(row.binary_version),
    createdAt: String(row.created_at),
    documentJson: String(row.document_json),
    failureJson: text(row.failure_json),
    gatewayId,
    note: text(row.note),
    number: Number(row.number),
    sha256: String(row.sha256),
    state: String(row.state),
    updatedAt: text(row.updated_at) ?? String(row.created_at)
  };
}

function insertAppsGatewayVersionRow(database: SqlDatabase, version: AppsGatewayVersionRow): void {
  database.prepare(`
    INSERT INTO apps_gateway_versions (gateway_id, number, document_json, sha256, author, note, created_at, updated_at, state, binary_version, failure_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    version.gatewayId, version.number, version.documentJson, version.sha256, version.author ?? null, version.note ?? null,
    version.createdAt, version.updatedAt ?? null, version.state, version.binaryVersion ?? null, version.failureJson ?? null
  );
}

const supervisorColumns = "gateway_id, name, created_at, revoked_at, instance, seen_at, refused_instance_at, outage_at, report_json, refused_report_at, refused_report_reason";

function supervisorRows(database: SqlDatabase, where: string, params: SqlValue[]): AppsGatewaySupervisorRow[] {
  const text = (value: SqlValue) => (value === null ? undefined : String(value));
  return queryRows(database, `SELECT ${supervisorColumns} FROM apps_gateway_supervisors WHERE ${where}`, params).map((row) => ({
    createdAt: String(row.created_at),
    gatewayId: String(row.gateway_id),
    instance: text(row.instance),
    name: String(row.name),
    outageAt: text(row.outage_at),
    refusedInstanceAt: text(row.refused_instance_at),
    refusedReportAt: text(row.refused_report_at),
    refusedReportReason: text(row.refused_report_reason),
    reportJson: text(row.report_json),
    revokedAt: text(row.revoked_at),
    seenAt: text(row.seen_at)
  }));
}

function refuseWhilePublishing(database: SqlDatabase, gatewayId: string): void {
  if (queryRows(database, "SELECT 1 FROM apps_gateway_versions WHERE gateway_id = ? AND state = 'candidate'", [gatewayId]).length > 0) {
    throw new Error("A publish is running.");
  }
}

function versionRowInState(database: SqlDatabase, gatewayId: string, state: "active" | "candidate" | "draft"): AppsGatewayVersionRow | undefined {
  const row = queryRows(database, `SELECT ${versionColumns} FROM apps_gateway_versions WHERE gateway_id = ? AND state = ?`, [gatewayId, state])[0];
  return row ? toAppsGatewayVersionRow(gatewayId, row) : undefined;
}

// Only a draft is ever deleted, so a ref of this gateway's that no remaining version names is one a draft replaced,
// dropped or discarded. With no version, or one that does not parse and might name any ref, nothing is deleted.
function sweepAppsGatewaySecrets(database: SqlDatabase, gatewayId: string, prefix: string): void {
  if (!prefix) throw new Error("A prefix is needed to sweep a gateway's secrets.");
  const documents = queryRows(database, "SELECT document_json FROM apps_gateway_versions WHERE gateway_id = ?", [gatewayId])
    .map((row) => parseJsonOrUndefined(String(row.document_json)));
  if (documents.length === 0 || documents.includes(undefined)) return;
  const named = new Set<string>();
  const collect = (value: unknown): void => {
    if (typeof value === "string") {
      if (value.startsWith(prefix)) named.add(value);
    } else if (Array.isArray(value)) {
      value.forEach(collect);
    } else if (isObject(value)) {
      Object.values(value).forEach(collect);
    }
  };
  documents.forEach(collect);
  for (const row of queryRows(database, "SELECT ref FROM secrets WHERE substr(ref, 1, length(?)) = ?", [prefix, prefix])) {
    if (!named.has(String(row.ref))) database.prepare("DELETE FROM secrets WHERE ref = ?").run(row.ref);
  }
}

function insertAppsGatewayEventRow(database: SqlDatabase, gatewayId: string, event: AppsGatewayEventRow): void {
  database.prepare(`
    INSERT INTO apps_gateway_events (gateway_id, at, actor_json, action, version, outcome, basis, detail)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(gatewayId, event.at, event.actorJson, event.action, event.version ?? null, event.outcome, event.basis ?? null, event.detail ?? null);
}

// A change to active also sets the old active to superseded. `now` is the caller's clock, so a caller that is given its
// time writes that time, or 1 ms past the last one.
function changeVersionState(database: SqlDatabase, gatewayId: string, number: number, change: AppsGatewayVersionChange, secretPrefix: string, now: number): void {
  const row = queryRows(database, `SELECT ${versionColumns} FROM apps_gateway_versions WHERE gateway_id = ? AND number = ?`, [gatewayId, number])[0];
  const version = row ? toAppsGatewayVersionRow(gatewayId, row) : undefined;
  if (version?.state !== change.from) throw new Error(change.from === "draft" ? `Version ${number} is not the draft.` : `Version ${number} is not being published.`);
  if (change.from === "draft" && !sameTime(version.updatedAt, change.updatedAt)) throw new Error("The draft changed since you opened it.");
  if (change.to === "active") {
    const active = queryRows(database, `SELECT ${versionColumns} FROM apps_gateway_versions WHERE gateway_id = ? AND state = 'active'`, [gatewayId])
      .map((activeRow) => toAppsGatewayVersionRow(gatewayId, activeRow));
    for (const old of active) setAppsGatewayVersionState(database, old, "superseded", undefined, now);
  }
  setAppsGatewayVersionState(database, version, change.to, "failureJson" in change ? change.failureJson : undefined, now);
  sweepAppsGatewaySecrets(database, gatewayId, secretPrefix);
}

function setAppsGatewayVersionState(database: SqlDatabase, version: AppsGatewayVersionRow, state: string, failureJson: string | undefined, now: number): void {
  database.prepare("UPDATE apps_gateway_versions SET state = ?, updated_at = ?, failure_json = COALESCE(?, failure_json) WHERE gateway_id = ? AND number = ?")
    .run(state, nextUpdatedAt(version.updatedAt, now), failureJson ?? null, version.gatewayId, version.number);
}

// Times are compared as instants, so two spellings of one time match. A time that does not parse matches none.
function sameTime(stored: string | undefined, loaded: string): boolean {
  return stored !== undefined && Date.parse(stored) === Date.parse(loaded);
}

// A change in the same millisecond as the one before would leave a stale editor's time matching, so time only moves on.
function nextUpdatedAt(previous: string | undefined, now = Date.now()): string {
  return new Date(Math.max(now, (previous ? Date.parse(previous) + 1 : 0) || 0)).toISOString();
}

function migrateLegacySqliteStores(database: SqlDatabase, removeFile: (file: string) => void): void {
  const legacyAppConfig = readLegacyAppConfigRows();
  const legacyApiKeys = readLegacyApiKeyRows();
  const appConfigRows = legacyAppConfig.rows;
  const apiKeyRows = legacyApiKeys.rows;
  const failedFiles = uniquePaths([...legacyAppConfig.failedFiles, ...legacyApiKeys.failedFiles]);
  const readableFiles = uniquePaths([...legacyAppConfig.readableFiles, ...legacyApiKeys.readableFiles])
    .filter((file) => !failedFiles.some((failedFile) => samePath(file, failedFile)));
  const backups = collectFileBackups(readableFiles.flatMap(sqliteDataFiles), "legacy-sqlite-config");

  runTransaction(database, () => {
    for (const row of appConfigRows) {
      database.prepare(`
        INSERT INTO app_config (key, value_json, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(key) DO NOTHING
      `).run(row.key, row.valueJson, row.updatedAt);
    }
    insertRawApiKeyRows(database, apiKeyRows);
    insertLegacyBackups(database, backups);
  });

  const cleanupFailures = drainLegacyCleanup(database, removeFile, "legacy-sqlite-config");
  const incompleteFiles = uniquePaths([...failedFiles, ...cleanupFailures]);
  runTransaction(database, () => {
    if (incompleteFiles.length > 0) {
      database.prepare("DELETE FROM config_schema_migrations WHERE id = ?").run(unifiedConfigMigrationId);
      return;
    }
    database.prepare(`
      INSERT INTO config_schema_migrations (id, applied_at, details_json)
      VALUES (?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        applied_at = excluded.applied_at,
        details_json = excluded.details_json
    `).run(
      unifiedConfigMigrationId,
      new Date().toISOString(),
      JSON.stringify({
        appConfigRows: appConfigRows.length,
        apiKeyRows: apiKeyRows.length,
        archivedFiles: backups.length
      })
    );
  });

  if (incompleteFiles.length > 0) {
    console.warn(
      `[config] Preserving legacy SQLite source${incompleteFiles.length === 1 ? "" : "s"} for a future migration retry: ${incompleteFiles.join(", ")}`
    );
  }
}

// A delete takes only a prefixed ref, so an older key would never be deleted: it is cleared once, record and secret.
// A config that does not parse is left for the load to report, and the clear runs at a later open.
function clearOlderAppsGatewayAdminKeys(database: SqlDatabase): void {
  const clearedIds: string[] = [];
  runTransaction(database, () => {
    if (queryRows(database, "SELECT 1 FROM config_schema_migrations WHERE id = ?", [appsGatewayAdminKeyRefsMigrationId]).length > 0) return;
    const valueJson = readString(queryRows(database, "SELECT value_json FROM app_config WHERE key = ?", [appConfigKey])[0]?.value_json);
    const config = valueJson ? parseJsonOrUndefined(valueJson) : {};
    if (!isObject(config)) return;
    const cleared: string[] = [];
    if (Array.isArray(config.appsGateways)) {
      const appsGateways = config.appsGateways.map((gateway) => {
        if (!isObject(gateway) || !isObject(gateway.adminKey) || typeof gateway.adminKey.keyRef !== "string" || !olderAdminKeyRef.test(gateway.adminKey.keyRef)) {
          return gateway;
        }
        cleared.push(gateway.adminKey.keyRef);
        clearedIds.push(String(gateway.id));
        const { adminKey: _older, ...rest } = gateway;
        return rest;
      });
      if (cleared.length > 0) replaceAppConfigRow(database, appConfigKey, { ...config, appsGateways });
      for (const ref of cleared) database.prepare("DELETE FROM secrets WHERE ref = ?").run(ref);
    }
    database.prepare("INSERT INTO config_schema_migrations (id, applied_at, details_json) VALUES (?, ?, ?)")
      .run(appsGatewayAdminKeyRefsMigrationId, new Date().toISOString(), JSON.stringify({ clearedAdminKeys: cleared.length }));
  });
  if (clearedIds.length === 1) {
    console.warn(`[apps-gateway] Cleared the stored admin key of the gateway ${clearedIds[0]}, which an older build stored in a form this one does not read. Enter the key again.`);
  } else if (clearedIds.length > 1) {
    console.warn(`[apps-gateway] Cleared the stored admin keys of the gateways ${clearedIds.join(", ")}, which an older build stored in a form this one does not read. Enter each key again.`);
  }
}

function migrateLegacyOnboardingMarker(database: SqlDatabase, removeFile: (file: string) => void): void {
  if (!existsSync(ONBOARDING_FINISHED_FILE)) {
    drainLegacyCleanup(database, removeFile, "legacy-onboarding-state");
    return;
  }
  const backup = collectFileBackups([ONBOARDING_FINISHED_FILE], "legacy-onboarding-state")[0];
  if (!backup) {
    return;
  }
  const existing = queryRows(
    database,
    "SELECT key FROM app_config WHERE key = ? LIMIT 1",
    [ONBOARDING_FINISHED_AT_SETTING_KEY]
  ).length > 0;

  runTransaction(database, () => {
    if (!existing) {
      const finishedAt = statSync(ONBOARDING_FINISHED_FILE).mtime.toISOString();
      replaceAppConfigRow(database, ONBOARDING_FINISHED_AT_SETTING_KEY, finishedAt);
    }
    insertLegacyBackups(database, [backup]);
  });
  drainLegacyCleanup(database, removeFile, "legacy-onboarding-state");
}

function archiveAndRemoveFiles(
  database: SqlDatabase,
  files: string[],
  sourceKind: string,
  removeFile: (file: string) => void
): void {
  const backups = collectFileBackups(uniquePaths(files), sourceKind);
  if (backups.length > 0) {
    runTransaction(database, () => insertLegacyBackups(database, backups));
  }
  drainLegacyCleanup(database, removeFile, sourceKind);
}

type LegacyBackup = {
  content: Buffer;
  id: string;
  sha256: string;
  sourceKind: string;
  sourcePath: string;
};

function collectFileBackups(files: string[], sourceKind: string): LegacyBackup[] {
  return files.flatMap((file): LegacyBackup[] => {
    if (!existsSync(file) || samePath(file, APP_CONFIG_DB_FILE)) {
      return [];
    }
    const content = readFileSync(file);
    const sha256 = createHash("sha256").update(content).digest("hex");
    return [{
      content,
      id: createHash("sha256").update(`${sourceKind}\0${resolve(file)}\0${sha256}`).digest("hex"),
      sha256,
      sourceKind,
      sourcePath: resolve(file)
    }];
  });
}

function insertLegacyBackups(database: SqlDatabase, backups: LegacyBackup[]): void {
  const archivedAt = new Date().toISOString();
  const backupStatement = database.prepare(`
    INSERT OR IGNORE INTO legacy_storage_backups (
      id, source_path, source_kind, sha256, content, archived_at
    ) VALUES (?, ?, ?, ?, ?, ?)
  `);
  const cleanupStatement = database.prepare(`
    INSERT INTO legacy_storage_cleanup (
      source_path, source_kind, sha256, queued_at
    ) VALUES (?, ?, ?, ?)
    ON CONFLICT(source_path) DO UPDATE SET
      source_kind = excluded.source_kind,
      sha256 = excluded.sha256,
      queued_at = excluded.queued_at
  `);
  for (const backup of backups) {
    backupStatement.run(
      backup.id,
      backup.sourcePath,
      backup.sourceKind,
      backup.sha256,
      backup.content,
      archivedAt
    );
    cleanupStatement.run(
      backup.sourcePath,
      backup.sourceKind,
      backup.sha256,
      archivedAt
    );
  }
}

function drainLegacyCleanup(
  database: SqlDatabase,
  removeFile: (file: string) => void,
  sourceKind: string
): string[] {
  const rows = queryRows(
    database,
    `
      SELECT source_path, sha256
      FROM legacy_storage_cleanup
      WHERE source_kind = ?
      ORDER BY queued_at, source_path
    `,
    [sourceKind]
  );
  const failedFiles: string[] = [];
  for (const row of rows) {
    const file = readString(row.source_path);
    const archivedSha256 = readString(row.sha256);
    if (!file || !archivedSha256) {
      continue;
    }
    if (!existsSync(file)) {
      deleteLegacyCleanupRow(database, file);
      continue;
    }
    try {
      const currentSha256 = createHash("sha256").update(readFileSync(file)).digest("hex");
      if (currentSha256 !== archivedSha256) {
        const matchingBackup = queryRows(
          database,
          `
            SELECT id
            FROM legacy_storage_backups
            WHERE source_path = ? AND sha256 = ?
            LIMIT 1
          `,
          [file, currentSha256]
        )[0];
        if (!matchingBackup) {
          failedFiles.push(file);
          console.warn(`[config] Preserving changed legacy config source for a future migration retry: ${file}`);
          continue;
        }
        database.prepare(`
          UPDATE legacy_storage_cleanup
          SET sha256 = ?, queued_at = ?
          WHERE source_path = ?
        `).run(currentSha256, new Date().toISOString(), file);
      }
      removeFile(file);
      if (existsSync(file)) {
        throw new Error("source still exists after cleanup");
      }
      deleteLegacyCleanupRow(database, file);
    } catch (error) {
      failedFiles.push(file);
      console.warn(`[config] Failed to remove migrated config source ${file}: ${formatError(error)}`);
    }
  }
  return failedFiles;
}

function deleteLegacyCleanupRow(database: SqlDatabase, file: string): void {
  database.prepare("DELETE FROM legacy_storage_cleanup WHERE source_path = ?").run(file);
}

type LegacyAppConfigRow = {
  key: string;
  updatedAt: string;
  valueJson: string;
};

type LegacySqliteReadResult<Row> = {
  failedFiles: string[];
  readableFiles: string[];
  rows: Row[];
};

function readLegacyAppConfigRows(): LegacySqliteReadResult<LegacyAppConfigRow> {
  const result: LegacySqliteReadResult<LegacyAppConfigRow> = {
    failedFiles: [],
    readableFiles: [],
    rows: []
  };
  for (const dbFile of LEGACY_APP_CONFIG_DB_FILES) {
    if (!existsSync(dbFile) || samePath(dbFile, APP_CONFIG_DB_FILE)) {
      continue;
    }
    let database: SqlDatabase | undefined;
    try {
      database = createBetterSqliteDatabase(dbFile, { fileMustExist: true, readonly: true });
      const rows = queryRows(database, "SELECT key, value_json, updated_at FROM app_config");
      result.readableFiles.push(dbFile);
      result.rows.push(...rows.flatMap((row): LegacyAppConfigRow[] => {
        const key = readString(row.key);
        const valueJson = readString(row.value_json);
        if (!key || !valueJson) {
          return [];
        }
        return [{
          key,
          updatedAt: readString(row.updated_at) || new Date(0).toISOString(),
          valueJson
        }];
      }));
    } catch (error) {
      result.failedFiles.push(dbFile);
      console.warn(`[config] Failed to read legacy app config database ${dbFile}: ${formatError(error)}`);
    } finally {
      database?.close();
    }
  }
  return result;
}

function readLegacyApiKeyRows(): LegacySqliteReadResult<Record<string, SqlValue>> {
  const result: LegacySqliteReadResult<Record<string, SqlValue>> = {
    failedFiles: [],
    readableFiles: [],
    rows: []
  };
  for (const dbFile of LEGACY_API_KEYS_DB_FILES) {
    if (!existsSync(dbFile) || samePath(dbFile, APP_CONFIG_DB_FILE)) {
      continue;
    }
    let database: SqlDatabase | undefined;
    try {
      database = createBetterSqliteDatabase(dbFile, { fileMustExist: true, readonly: true });
      const rows = queryRows(database, `
        SELECT id, name, encrypted_key, encryption, created_at, expires_at, limits_json
        FROM api_keys
        ORDER BY rowid
      `);
      result.readableFiles.push(dbFile);
      result.rows.push(...rows);
    } catch (error) {
      result.failedFiles.push(dbFile);
      console.warn(`[config] Failed to read legacy API key database ${dbFile}: ${formatError(error)}`);
    } finally {
      database?.close();
    }
  }
  return result;
}

function insertRawApiKeyRows(database: SqlDatabase, rows: Array<Record<string, SqlValue>>): void {
  const statement = database.prepare(`
    INSERT OR IGNORE INTO api_keys (
      id, name, encrypted_key, encryption, created_at, expires_at, limits_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  for (const row of rows) {
    const stored = toStoredApiKeyRow(row);
    if (!stored) {
      continue;
    }
    statement.run(
      stored.id,
      stored.name,
      stored.storedKey,
      stored.encryption,
      stored.createdAt,
      stored.expiresAt,
      stored.limitsJson
    );
  }
}

// substr, not LIKE: LIKE treats _ and % as wildcards and ignores ASCII case.
function deleteSecretsWithPrefix(database: SqlDatabase, prefix: string): void {
  database.prepare("DELETE FROM secrets WHERE substr(ref, 1, length(?)) = ?").run(prefix, prefix);
}

function replaceAppConfigRow(database: SqlDatabase, key: string, value: unknown): void {
  replaceJsonRow(database, "app_config", key, value);
}

function replaceJsonRow(database: SqlDatabase, table: "app_config" | "runtime_state", key: string, value: unknown): void {
  database.prepare(`
    INSERT INTO ${table} (key, value_json, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET
      value_json = excluded.value_json,
      updated_at = excluded.updated_at
  `).run(key, JSON.stringify(value), new Date().toISOString());
}

function listApiKeys(database: SqlDatabase): ApiKeyConfig[] {
  const rows = queryRows(database, `
    SELECT id, name, encrypted_key, encryption, created_at, expires_at, limits_json, trusted_forwarder
    FROM api_keys
    ORDER BY rowid
  `);
  return uniqueApiKeyConfigs(rows.map(toApiKeyConfig));
}

function replaceApiKeyRows(database: SqlDatabase, apiKeys: ApiKeyConfig[]): void {
  const statement = database.prepare(`
    INSERT INTO api_keys (
      id, name, encrypted_key, encryption, created_at, expires_at, limits_json, trusted_forwarder
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  database.exec("DELETE FROM api_keys");
  for (const apiKey of apiKeys) {
    statement.run(
      apiKey.id,
      apiKey.name ?? "",
      apiKey.key,
      plainStorage,
      apiKey.createdAt,
      apiKey.expiresAt ?? "",
      apiKey.limits ? JSON.stringify(apiKey.limits) : "",
      apiKey.trustedForwarder === true ? 1 : 0
    );
  }
}

function toApiKeyConfig(row: Record<string, SqlValue>): ApiKeyConfig | undefined {
  const stored = toStoredApiKeyRow(row);
  if (!stored) {
    return undefined;
  }
  if (stored.encryption !== plainStorage) {
    console.warn(`[api-keys] Stored API key uses unsupported storage "${stored.encryption}". Re-save the API key to migrate it.`);
    return undefined;
  }
  const key = stored.storedKey.trim();
  if (!key) {
    return undefined;
  }
  const limits = parseApiKeyLimits(stored.limitsJson);
  return {
    createdAt: stored.createdAt,
    ...(stored.expiresAt ? { expiresAt: stored.expiresAt } : {}),
    id: stored.id,
    key,
    ...(limits ? { limits } : {}),
    ...(stored.name ? { name: stored.name } : {}),
    ...(stored.trustedForwarder ? { trustedForwarder: true } : {})
  };
}

function toStoredApiKeyRow(row: Record<string, SqlValue>): StoredApiKeyRow | undefined {
  const id = readString(row.id);
  const storedKey = readString(row.encrypted_key);
  if (!id || !storedKey) {
    return undefined;
  }
  return {
    createdAt: readString(row.created_at) || new Date(0).toISOString(),
    encryption: readString(row.encryption) || plainStorage,
    expiresAt: readString(row.expires_at) || "",
    id,
    limitsJson: readString(row.limits_json) || "",
    name: readString(row.name) || "",
    storedKey,
    trustedForwarder: Number(row.trusted_forwarder) === 1
  };
}

function parseJsonOrUndefined(value: string): unknown {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return undefined;
  }
}

function parseApiKeyLimits(value: string): ApiKeyLimitConfig | undefined {
  if (!value) {
    return undefined;
  }
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!isObject(parsed)) {
      return undefined;
    }
    const limits: ApiKeyLimitConfig = {};
    for (const key of ["ipd", "iph", "ipm", "maxRequests", "maxTokens", "quotaWindowMs", "rpd", "rph", "rpm", "tpd", "tph", "tpm", "windowMs"] as const) {
      const limit = readPositiveInteger(parsed[key]);
      if (limit) {
        limits[key] = limit;
      }
    }
    return Object.keys(limits).length ? limits : undefined;
  } catch {
    return undefined;
  }
}

function uniqueApiKeyConfigs(values: Array<ApiKeyConfig | undefined>): ApiKeyConfig[] {
  const seenKeys = new Set<string>();
  const seenIds = new Set<string>();
  const result: ApiKeyConfig[] = [];
  for (const [index, value] of values.entries()) {
    const key = value?.key.trim();
    if (!value || !key || seenKeys.has(key)) {
      continue;
    }
    seenKeys.add(key);
    const id = uniqueApiKeyId(value.id || `key-${index + 1}`, seenIds, index);
    result.push({
      createdAt: value.createdAt || new Date(0).toISOString(),
      ...(value.expiresAt ? { expiresAt: value.expiresAt } : {}),
      id,
      key,
      ...(value.limits ? { limits: value.limits } : {}),
      ...(value.name ? { name: value.name } : {}),
      ...(value.trustedForwarder === true && profileIdFromApiKeyId(id) === undefined ? { trustedForwarder: true } : {})
    });
  }
  return result;
}

function uniqueApiKeyId(id: string, seenIds: Set<string>, index: number): string {
  const base = id.trim() || `key-${index + 1}`;
  let candidate = base;
  let suffix = 2;
  while (seenIds.has(candidate)) {
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
  seenIds.add(candidate);
  return candidate;
}

function runTransaction(database: SqlDatabase, operation: () => void): void {
  try {
    database.exec("BEGIN IMMEDIATE");
    operation();
    database.exec("COMMIT");
  } catch (error) {
    try {
      database.exec("ROLLBACK");
    } catch {
      // Preserve the original transaction error.
    }
    throw error;
  }
}

function sqliteDataFiles(file: string): string[] {
  return [file, `${file}-wal`, `${file}-shm`];
}

function configureSqliteDatabase(database: SqlDatabase): void {
  database.pragma("journal_mode = WAL");
  database.pragma("synchronous = NORMAL");
  database.pragma("busy_timeout = 5000");
}

function queryRows(database: SqlDatabase, sql: string, params: SqlValue[] = []): Array<Record<string, SqlValue>> {
  return database.prepare(sql).all(...params) as Array<Record<string, SqlValue>>;
}

function readPositiveInteger(value: unknown): number | undefined {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.ceil(number) : undefined;
}

function readString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function secureDatabaseFilePermissions(file: string): void {
  securePathPermissions(file, privateFileMode);
  securePathPermissions(`${file}-wal`, privateFileMode);
  securePathPermissions(`${file}-shm`, privateFileMode);
}

function securePathPermissions(file: string, mode: number): void {
  if (process.platform === "win32" || !existsSync(file)) {
    return;
  }
  try {
    chmodSync(file, mode);
  } catch {
    // Best effort for filesystems that do not support chmod.
  }
}

function uniquePaths(files: string[]): string[] {
  const seen = new Set<string>();
  return files.filter((file) => {
    const normalized = resolve(file).toLowerCase();
    if (seen.has(normalized)) {
      return false;
    }
    seen.add(normalized);
    return true;
  });
}

function samePath(left: string, right: string): boolean {
  return resolve(left).toLowerCase() === resolve(right).toLowerCase();
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function formatError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
