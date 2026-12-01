import { rmSync } from "node:fs";
import { createRequire } from "node:module";
import { Worker } from "node:worker_threads";
import { createBetterSqliteDatabase } from "@llmr/core/storage/sqlite-native";

// VACUUM INTO reads through the WAL, so rows not yet checkpointed are kept and the target needs no -wal or -shm.
export function snapshotSqliteDatabaseSync(source: string, target: string): void {
  const database = createBetterSqliteDatabase(source, { fileMustExist: true, readonly: true, timeout: 5000 });
  try {
    database.prepare("VACUUM INTO ?").run(target);
  } catch (error) {
    rmSync(target, { force: true });
    throw error;
  } finally {
    database.close();
  }
}

const snapshotWorkerSource = `
const { rmSync } = require("node:fs");
const { workerData } = require("node:worker_threads");
const Database = require(workerData.module);
const database = new Database(workerData.source, { fileMustExist: true, readonly: true, timeout: 5000 });
try {
  database.prepare("VACUUM INTO ?").run(workerData.target);
} catch (error) {
  rmSync(workerData.target, { force: true });
  throw error;
} finally {
  database.close();
}
`;

// A worker thread, so a large database does not stall the event loop. It settles on exit, once the thread is gone.
export function snapshotSqliteDatabase(source: string, target: string): Promise<void> {
  return new Promise((resolve, reject) => {
    let failure: Error | undefined;
    const worker = new Worker(snapshotWorkerSource, { eval: true, workerData: { module: createRequire(__filename).resolve("better-sqlite3"), source, target } });
    worker.once("error", (error) => {
      failure = error;
    });
    worker.once("exit", (code) => {
      if (failure) reject(failure);
      else if (code === 0) resolve();
      else reject(new Error(`SQLite snapshot of ${source} stopped with code ${code}`));
    });
  });
}
