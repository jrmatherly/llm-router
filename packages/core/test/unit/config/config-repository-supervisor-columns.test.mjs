import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { ConfigRepository } from "@llmr/core/config/config-repository.ts";
import { createBetterSqliteDatabase } from "@llmr/core/storage/sqlite-native.ts";
import { removeTestDir, testTempRoot } from "../../support/test-temp-dir.mjs";

test("a store whose supervisors table predates refused reports gains the columns, and a refused report round-trips", async (t) => {
  const dir = mkdtempSync(path.join(testTempRoot, "llmr-supervisor-columns-"));
  t.after(() => removeTestDir(dir, ["config.sqlite"]));
  const file = path.join(dir, "config.sqlite");
  // The table as main 781c6748 created it.
  const old = createBetterSqliteDatabase(file);
  old.exec(`
    CREATE TABLE apps_gateway_supervisors (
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
      PRIMARY KEY (gateway_id, name)
    );
    INSERT INTO apps_gateway_supervisors (gateway_id, name, token_sha256, created_at) VALUES ('g-1', 'edge-1', 'digest-1', '2026-12-01T00:00:00.000Z');
  `);
  old.close();

  const repository = new ConfigRepository(file);
  const refusedReportAt = "2026-12-05T14:30:00.000Z";
  const refusedReportReason = "The body is not a supervisor's report.";
  const row = await repository.runAppsGatewaySupervision((store) => {
    store.writeSupervisor({ ...store.supervisorByTokenDigest("digest-1"), refusedReportAt, refusedReportReason });
    return store.supervisorByTokenDigest("digest-1");
  });
  assert.equal(row.refusedReportAt, refusedReportAt);
  assert.equal(row.refusedReportReason, refusedReportReason);
  assert.equal(row.name, "edge-1");
});
