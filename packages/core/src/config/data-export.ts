import { existsSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { type FileHandle, open, rename } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { loadAppConfig } from "@llmr/core/config/config";
import {
  APP_CONFIG_DB_FILE,
  LEGACY_ACTIVE_CONFIG_FILE,
  LEGACY_API_KEYS_DB_FILES,
  LEGACY_APP_CONFIG_DB_FILES,
  LEGACY_CONFIG_FILE,
  REQUEST_LOGS_DB_FILE,
  USAGE_DB_FILE
} from "@llmr/core/config/constants";
import { loadOnboardingFinished } from "@llmr/core/config/onboarding-state";
import { snapshotSqliteDatabase } from "@llmr/core/storage/sqlite-snapshot";

export type DataExportApp = {
  name: string;
  platform: string;
  version: string;
};

// Written piece by piece, so no database has to fit in one string (V8 stops at about 512 MiB, 384 MiB of data in base64).
export async function writeAppDataExport(file: string, exportedAt: string, app: DataExportApp): Promise<void> {
  assertExportTargetIsNotInternalDataFile(file);
  const head = {
    app,
    appState: {
      onboardingFinished: await loadOnboardingFinished()
    },
    config: await loadAppConfig(),
    exportedAt,
    kind: "llm-router-data-export",
    version: 1
  };
  const headText = `${JSON.stringify(head, null, 2).slice(0, -2)},\n  "files": [`;
  const snapshotDir = mkdtempSync(path.join(os.tmpdir(), "llmr-export-"));
  // Written beside the target and renamed when whole, so a failed export leaves an older file at that path as it was.
  const partial = `${file}.${process.pid}.partial`;
  try {
    const output = await open(partial, "w", 0o600);
    try {
      await output.write(headText);
      let separator = "\n";
      for (const [index, database] of dataExportDatabases().entries()) {
        if (!existsSync(database)) {
          continue;
        }
        const snapshot = path.join(snapshotDir, `${index}-${path.basename(database)}`);
        try {
          await snapshotSqliteDatabase(database, snapshot);
        } catch (error) {
          throw new Error(`Could not read ${database}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
        }
        const entry = { name: path.basename(database), path: database, sizeBytes: statSync(snapshot).size };
        await output.write(`${separator}    ${JSON.stringify(entry).slice(0, -1)},"base64":"`);
        await appendBase64(output, snapshot);
        await output.write("\"}");
        rmSync(snapshot);
        separator = ",\n";
      }
      await output.write("\n  ]\n}\n");
      await output.close();
      await rename(partial, file);
    } catch (error) {
      // The original error is the one to report; a second close of a closed handle is a no-op.
      await output.close().catch(() => undefined);
      try {
        rmSync(partial, { force: true });
      } catch (cleanupError) {
        console.warn(`[export] Could not remove ${partial}: ${cleanupError instanceof Error ? cleanupError.message : String(cleanupError)}`);
      }
      throw error;
    }
  } finally {
    rmSync(snapshotDir, { force: true, recursive: true });
  }
}

async function appendBase64(output: FileHandle, file: string): Promise<void> {
  const input = await open(file, "r");
  try {
    // A multiple of 3 bytes, so no piece but the last is padded.
    const buffer = Buffer.alloc(3 * 1024 * 1024);
    for (;;) {
      let filled = 0;
      while (filled < buffer.length) {
        const { bytesRead } = await input.read(buffer, filled, buffer.length - filled, null);
        if (bytesRead === 0) break;
        filled += bytesRead;
      }
      if (filled > 0) await output.write(buffer.toString("base64", 0, filled));
      if (filled < buffer.length) return;
    }
  } finally {
    await input.close();
  }
}

function dataExportDatabases(): string[] {
  return [...new Set([
    APP_CONFIG_DB_FILE,
    ...LEGACY_APP_CONFIG_DB_FILES,
    ...LEGACY_API_KEYS_DB_FILES,
    REQUEST_LOGS_DB_FILE,
    USAGE_DB_FILE
  ])];
}

function assertExportTargetIsNotInternalDataFile(file: string): void {
  const target = path.resolve(file);
  const reserved = new Set([
    LEGACY_ACTIVE_CONFIG_FILE,
    LEGACY_CONFIG_FILE,
    ...dataExportDatabases().flatMap((database) => [database, `${database}-wal`, `${database}-shm`])
  ].map((item) => path.resolve(item)));
  if (reserved.has(target)) {
    throw new Error("Choose a different export path. Internal LLMR data files cannot be overwritten.");
  }
}
