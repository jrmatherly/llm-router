import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { USAGE_DB_FILE } from "@llmr/core/config/constants.ts";
import { writeAppDataExport } from "@llmr/core/config/data-export.ts";

const exportedAt = "2026-12-01T00:00:00.000Z";
const app = { name: "LLM Router", platform: "test", version: "0.0.0" };

function exportFile(t) {
  const dir = mkdtempSync(path.join(tmpdir(), "llmr-data-export-"));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  return path.join(dir, "export.json");
}

test("an export keeps today's keys and its file mode", async (t) => {
  const file = exportFile(t);
  await writeAppDataExport(file, exportedAt, app);
  const payload = JSON.parse(readFileSync(file, "utf8"));
  assert.deepEqual(Object.keys(payload).sort(), ["app", "appState", "config", "exportedAt", "files", "kind", "version"]);
  assert.equal(payload.kind, "llm-router-data-export");
  assert.equal(payload.version, 1);
  for (const entry of payload.files) assert.deepEqual(Object.keys(entry).sort(), ["base64", "name", "path", "sizeBytes"]);
  if (process.platform !== "win32") assert.equal(statSync(file).mode & 0o777, 0o600);
});

test("an export stops with the database's error and leaves no file when a database cannot be read", async (t) => {
  const file = exportFile(t);
  mkdirSync(path.dirname(USAGE_DB_FILE), { recursive: true });
  writeFileSync(USAGE_DB_FILE, Buffer.alloc(64 * 1024, 0x07));
  t.after(() => rmSync(USAGE_DB_FILE, { force: true }));
  await assert.rejects(writeAppDataExport(file, exportedAt, app), (error) => {
    assert.match(error.message, /file is not a database/);
    assert.ok(error.message.includes(USAGE_DB_FILE), error.message);
    return true;
  });
  assert.equal(existsSync(file), false);
  assert.deepEqual(readdirSync(path.dirname(file)), []);
});

test("an export that fails leaves an older export at the same path as it was", async (t) => {
  const file = exportFile(t);
  writeFileSync(file, "last week's export");
  mkdirSync(path.dirname(USAGE_DB_FILE), { recursive: true });
  writeFileSync(USAGE_DB_FILE, Buffer.alloc(64 * 1024, 0x07));
  t.after(() => rmSync(USAGE_DB_FILE, { force: true }));
  await assert.rejects(writeAppDataExport(file, exportedAt, app), /file is not a database/);
  assert.equal(readFileSync(file, "utf8"), "last week's export");
  assert.deepEqual(readdirSync(path.dirname(file)), ["export.json"]);
});

test("an export replaces an older export at the same path", async (t) => {
  const file = exportFile(t);
  writeFileSync(file, "last week's export");
  await writeAppDataExport(file, exportedAt, app);
  assert.equal(JSON.parse(readFileSync(file, "utf8")).kind, "llm-router-data-export");
  assert.deepEqual(readdirSync(path.dirname(file)), ["export.json"]);
});

test("an export refuses to overwrite one of its own databases", async () => {
  await assert.rejects(writeAppDataExport(USAGE_DB_FILE, exportedAt, app), /Choose a different export path/);
});
