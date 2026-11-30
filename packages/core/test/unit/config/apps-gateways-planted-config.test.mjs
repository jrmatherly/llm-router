import assert from "node:assert/strict";
import test from "node:test";
import { loadAppConfig, saveAppConfig } from "@llmr/core/config/config.ts";
import { loadPersistedAppConfig, updatePersistedAppConfig } from "@llmr/core/config/config-repository.ts";

test("a config save cannot plant a gateway, or a key reference, in a stored config that has no gateway list", async () => {
  await loadAppConfig();
  await updatePersistedAppConfig((current) => {
    const { appsGateways: _list, ...rest } = current;
    return rest;
  });
  const loaded = await loadAppConfig();
  assert.equal("appsGateways" in (await loadPersistedAppConfig()), false);

  const saved = await saveAppConfig({
    ...loaded,
    appsGateways: [{ adminKey: { access: "write", keyRef: "another-secret" }, id: "planted", mode: "remote", name: "Planted", url: "https://planted.example.test" }]
  });

  assert.deepEqual(saved.appsGateways, []);
  assert.deepEqual((await loadPersistedAppConfig()).appsGateways, []);
});
