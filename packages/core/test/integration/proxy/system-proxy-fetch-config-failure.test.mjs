import assert from "node:assert/strict";
import test from "node:test";
import Database from "better-sqlite3";
import { appConfigLoadError, loadAppConfig } from "@llmr/core/config/config.ts";
import { replacePersistedAppConfig } from "@llmr/core/config/config-repository.ts";
import { APP_CONFIG_DB_FILE } from "@llmr/core/config/constants.ts";
import { fetchWithSystemProxy } from "@llmr/core/proxy/system-proxy-fetch.ts";

// First in the file: each test file is its own process, and no request has loaded the config in it yet.
test("a process that has never loaded its config fails a request to an outside host, and a loopback request goes out", async (t) => {
  await loadAppConfig();
  const inits = stubFetch(t);
  await withStoredConfigBroken(async () => {
    const loadError = appConfigLoadError(await loadAppConfig());
    assert.ok(loadError, "the broken row did not fail the load");
    await assert.rejects(fetchWithSystemProxy("https://192.0.2.1/models"), (error) => error.message.includes("config failed to load") && error.message.includes("[config] Failed to load config") && !error.message.includes(loadError));
    assert.equal(inits.length, 0);
    await fetchWithSystemProxy("http://127.0.0.1:9/health");
    assert.equal(inits.length, 1);
  });
  await fetchWithSystemProxy("https://192.0.2.1/models");
  assert.equal(inits.length, 2);
});

test("a failed config load keeps the proxy setting of the last config that loaded, and a newer one replaces it", async (t) => {
  const config = await loadAppConfig();
  t.after(() => replacePersistedAppConfig(config));
  const inits = stubFetch(t);
  const outside = "https://192.0.2.1/models";

  await replacePersistedAppConfig({
    ...config,
    proxy: { ...config.proxy, upstream: { custom: { password: "", port: 9, server: "127.0.0.1", username: "" }, mode: "custom" } }
  });
  await fetchWithSystemProxy(outside);
  await withStoredConfigBroken(() => fetchWithSystemProxy(outside));
  assert.equal(inits[1].dispatcher, inits[0].dispatcher, "the failed load did not keep the custom proxy");

  await replacePersistedAppConfig({ ...config, proxy: { ...config.proxy, upstream: { ...config.proxy.upstream, mode: "none" } } });
  await fetchWithSystemProxy(outside);
  assert.notEqual(inits[2].dispatcher, inits[0].dispatcher, "the newer config's direct route was not taken");
  await withStoredConfigBroken(() => fetchWithSystemProxy(outside));
  assert.equal(inits[3].dispatcher, inits[2].dispatcher, "the failed load used an older config's proxy");
});

async function withStoredConfigBroken(run) {
  const database = new Database(APP_CONFIG_DB_FILE);
  const { value_json: stored } = database.prepare("SELECT value_json FROM app_config WHERE key = 'default'").get();
  database.prepare("UPDATE app_config SET value_json = '{' WHERE key = 'default'").run();
  try {
    return await run();
  } finally {
    database.prepare("UPDATE app_config SET value_json = ? WHERE key = 'default'").run(stored);
    database.close();
  }
}

function stubFetch(t) {
  const inits = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (_input, init) => {
    inits.push(init);
    return new Response("stub");
  };
  t.after(() => { globalThis.fetch = realFetch; });
  return inits;
}
