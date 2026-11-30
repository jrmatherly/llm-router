import assert from "node:assert/strict";
import { mkdtempSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, test } from "node:test";
import { ConfigRepository } from "@llmr/core/config/config-repository.ts";

let dbFile;
let repository;

beforeEach(() => {
  dbFile = path.join(mkdtempSync(path.join(os.tmpdir(), "llmr-secrets-store-")), "config.sqlite");
  repository = new ConfigRepository(dbFile);
});

test("a secret that was stored is read back", async () => {
  await repository.replaceSecret("ref-1", "value-1");
  assert.equal(await repository.readSecret("ref-1"), "value-1");
});

test("storing a secret under a reference in use replaces it", async () => {
  await repository.replaceSecret("ref-1", "value-1");
  await repository.replaceSecret("ref-1", "value-2");
  assert.equal(await repository.readSecret("ref-1"), "value-2");
});

test("a deleted secret and one never stored both read as undefined", async () => {
  await repository.replaceSecret("ref-1", "value-1");
  await repository.deleteSecret("ref-1");
  assert.equal(await repository.readSecret("ref-1"), undefined);
  assert.equal(await repository.readSecret("ref-2"), undefined);
});

test("a stored secret is in no setting and no key list", async () => {
  await repository.replaceAppConfig({ PORT: 3456 });
  await repository.replaceSecret("ref-1", "value-1");
  assert.equal(JSON.stringify(await repository.readAppConfig()).includes("value-1"), false);
  assert.deepEqual(await repository.listApiKeys(), []);
});

test("an empty reference or an empty value is refused", async () => {
  await assert.rejects(repository.replaceSecret("", "value-1"), /reference/);
  await assert.rejects(repository.replaceSecret("ref-1", ""), /value/);
});

test("the database file stays private after a secret is stored", { skip: process.platform === "win32" }, async () => {
  await repository.replaceSecret("ref-1", "value-1");
  assert.equal(statSync(dbFile).mode & 0o777, 0o600);
});
