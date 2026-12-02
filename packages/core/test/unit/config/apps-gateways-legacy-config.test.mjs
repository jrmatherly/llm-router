import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { LEGACY_CONFIG_FILE } from "@llmr/core/config/constants.ts";
import { addAppsGateway, loadAppConfig } from "@llmr/core/config/config.ts";

test("adding a gateway on a machine with a legacy config keeps that config", async () => {
  mkdirSync(path.dirname(LEGACY_CONFIG_FILE), { recursive: true });
  const listed = { id: "legacy", mode: "remote", name: "Legacy", url: "https://legacy-gw.example.test" };
  writeFileSync(LEGACY_CONFIG_FILE, JSON.stringify({ appsGateways: [listed], HOST: "legacy.example.test" }), "utf8");

  await addAppsGateway({ name: "Team", url: "https://gw.example.test" });
  const config = await loadAppConfig();

  assert.equal(config.HOST, "legacy.example.test");
  assert.deepEqual(config.appsGateways.map((gateway) => gateway.url), [listed.url, "https://gw.example.test"]);
});
