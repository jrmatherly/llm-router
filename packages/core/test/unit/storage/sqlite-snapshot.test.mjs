import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { snapshotSqliteDatabase, snapshotSqliteDatabaseSync } from "@llmr/core/storage/sqlite-snapshot.ts";

const Database = createRequire(path.join(process.cwd(), "package.json"))("better-sqlite3");

function tempFiles(t) {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-snapshot-"));
  const databases = [];
  // Windows refuses to delete an open file, so every connection closes before the directory goes.
  t.after(() => {
    for (const database of databases) database.close();
    rmSync(dir, { force: true, recursive: true });
  });
  return {
    open: (file, options) => {
      const database = new Database(file, options);
      databases.push(database);
      return database;
    },
    source: path.join(dir, "source.sqlite"),
    target: path.join(dir, "target.sqlite")
  };
}

test("a snapshot taken while a writer holds rows in the WAL opens alone with every committed row", async (t) => {
  const { open, source, target } = tempFiles(t);
  const writer = open(source);
  writer.pragma("journal_mode = WAL");
  writer.pragma("wal_autocheckpoint = 0");
  writer.exec("CREATE TABLE t (id INTEGER PRIMARY KEY, body TEXT)");
  const insert = writer.prepare("INSERT INTO t (body) VALUES (?)");
  for (let index = 0; index < 200; index += 1) insert.run(`row ${index}`);
  await snapshotSqliteDatabase(source, target);
  const reader = open(target, { readonly: true });
  assert.equal(reader.pragma("integrity_check", { simple: true }), "ok");
  assert.equal(reader.prepare("SELECT count(*) AS n FROM t").get().n, 200);
  assert.equal(reader.pragma("journal_mode", { simple: true }), "delete");
  assert.equal(existsSync(`${target}-wal`), false);
});

test("a snapshot of a file that is not a database rejects and leaves no target", async (t) => {
  const { source, target } = tempFiles(t);
  writeFileSync(source, Buffer.alloc(64 * 1024, 0x07));
  await assert.rejects(snapshotSqliteDatabase(source, target), /file is not a database/);
  assert.equal(existsSync(target), false);
  assert.throws(() => snapshotSqliteDatabaseSync(source, target), /file is not a database/);
});
