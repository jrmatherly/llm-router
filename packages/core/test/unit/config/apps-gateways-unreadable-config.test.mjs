import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

// This test reads the stored list raw, so it runs in a home no other test file shares.
test("an add and a remove keep a stored gateway entry they cannot read", async () => {
  const home = mkdtempSync(path.join(process.env.LLMR_TEST_HOME || os.tmpdir(), "apps-gateways-unreadable-"));
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  process.env.LLMR_INTERNAL_HOME_DIR = home;
  process.env.LLMR_INTERNAL_APP_DATA_DIR = path.join(home, "app-data");
  process.env.LLMR_INTERNAL_USER_DATA_DIR = path.join(home, "user-data");
  const { addAppsGateway, loadAppConfig, removeAppsGateway } = await import("@llmr/core/config/config.ts");
  const { loadPersistedAppConfig, updatePersistedAppConfig } = await import("@llmr/core/config/config-repository.ts");
  const { APP_CONFIG_DB_FILE } = await import("@llmr/core/config/constants.ts");
  assert.ok(path.resolve(APP_CONFIG_DB_FILE).startsWith(home), "config DB lives in this test's home");

  const good = { id: "good", mode: "remote", name: "Good", url: "https://good.example.test" };
  const unreadable = { id: "later", mode: "local", name: "Later", socket: "/run/gateway.sock" };
  await loadAppConfig();
  await updatePersistedAppConfig((current) => ({ ...current, appsGateways: [good, unreadable] }));
  const storedList = async () => (await loadPersistedAppConfig()).appsGateways;

  const added = await addAppsGateway({ name: "New", url: "https://new.example.test" });
  assert.deepEqual(added.map((gateway) => gateway.id).slice(0, 1), ["good"]);
  assert.deepEqual((await storedList()).slice(0, 2), [good, unreadable]);
  assert.equal((await storedList()).length, 3);

  const remaining = await removeAppsGateway("good");
  assert.equal(remaining.some((gateway) => gateway.id === "good"), false);
  assert.deepEqual((await storedList())[0], unreadable);
  assert.equal((await storedList()).length, 2);
});
