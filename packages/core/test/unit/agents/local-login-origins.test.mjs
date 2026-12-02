import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { localLoginRefusal } from "@llmr/core/agents/local-providers/login-origins.ts";
import { boundLogin } from "../../support/local-logins.mjs";

const [kimiPlugin] = boundLogin({}, [{ auth: { headers: { authorization: "Bearer kimi-secret" } }, key: "llmr-local-agent-kimi-cli-api-kimi-cli-api-key", providerName: "Kimi CLI API" }], "kimi-api-key").plugins;
const [zcodePlugin] = boundLogin({}, [{ auth: { headers: { "x-api-key": "zcode-secret" } }, key: "llmr-local-agent-zcode-api-zcode-api-key", providerName: "ZCode API" }], "zcode").plugins;

function useEnvDir(t, name) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "llmr-login-origins-unit-"));
  const previous = process.env[name];
  process.env[name] = dir;
  t.after(() => {
    if (previous === undefined) delete process.env[name];
    else process.env[name] = previous;
    rmSync(dir, { force: true, recursive: true });
  });
  return dir;
}

test("a login's addresses are read again once its file changes", (t) => {
  const file = path.join(useEnvDir(t, "KIMI_CODE_HOME"), "config.toml");
  const writeBaseUrl = (baseUrl, seconds) => {
    writeFileSync(file, `[providers.kimi]\ntype = "kimi"\napi_key = "kimi-secret"\nbase_url = "${baseUrl}/v1"\n`);
    utimesSync(file, seconds, seconds);
  };

  writeBaseUrl("http://127.0.0.1:49301", 1_000_000);
  assert.equal(localLoginRefusal(kimiPlugin, "http://127.0.0.1:49301/v1/chat/completions"), undefined);
  assert.equal(localLoginRefusal(kimiPlugin, "http://127.0.0.1:49301/v1/chat/completions"), undefined);

  writeBaseUrl("http://127.0.0.1:49302", 1_000_001);
  assert.equal(localLoginRefusal(kimiPlugin, "http://127.0.0.1:49302/v1/chat/completions"), undefined);
  assert.match(localLoginRefusal(kimiPlugin, "http://127.0.0.1:49301/v1/chat/completions") ?? "", /and http:\/\/127\.0\.0\.1:49301 is not one/);

  const moved = path.join(useEnvDir(t, "KIMI_CODE_HOME"), "config.toml");
  writeFileSync(moved, `[providers.kimi]\ntype = "kimi"\napi_key = "kimi-secret"\nbase_url = "http://127.0.0.1:49303/v1"\n`);
  utimesSync(moved, 1_000_001, 1_000_001);
  assert.equal(localLoginRefusal(kimiPlugin, "http://127.0.0.1:49303/v1/chat/completions"), undefined);
  assert.match(localLoginRefusal(kimiPlugin, "http://127.0.0.1:49302/v1/chat/completions") ?? "", /is not one/);
});

test("a login's addresses are read again once a variable its reader uses changes", (t) => {
  useEnvDir(t, "GROK_HOME");
  const previous = process.env.GROK_CLI_CHAT_PROXY_BASE_URL;
  t.after(() => {
    if (previous === undefined) delete process.env.GROK_CLI_CHAT_PROXY_BASE_URL;
    else process.env.GROK_CLI_CHAT_PROXY_BASE_URL = previous;
  });
  const [grokPlugin] = boundLogin({}, [{ auth: { headers: { authorization: "Bearer grok-secret" } }, key: "llmr-local-agent-grok-cli-api-grok-cli-oauth", providerName: "Grok CLI API" }], "grok").plugins;

  process.env.GROK_CLI_CHAT_PROXY_BASE_URL = "http://127.0.0.1:49304/v1";
  assert.equal(localLoginRefusal(grokPlugin, "http://127.0.0.1:49304/v1/responses"), undefined);
  process.env.GROK_CLI_CHAT_PROXY_BASE_URL = "http://127.0.0.1:49305/v1";
  assert.equal(localLoginRefusal(grokPlugin, "http://127.0.0.1:49305/v1/responses"), undefined);
  assert.match(localLoginRefusal(grokPlugin, "http://127.0.0.1:49304/v1/responses") ?? "", /is not one/);
});

test("a login whose file is gone or half-written is refused with the file it was read from", (t) => {
  const home = useEnvDir(t, "ZCODE_HOME");
  const files = [path.join(home, "v2", "config.json"), path.join(home, "cli", "config.json")];
  const url = "https://zcode.z.ai/api/v1/zcode-plan/anthropic/v1/messages";
  const unreadable = new RegExp(`^No ZCode login could be read from ${files.map((file) => file.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(" or ")}, so its credential is not sent\\. If the login was removed, import it again from Providers, Add, Import local agent provider\\.$`);

  assert.match(localLoginRefusal(zcodePlugin, url) ?? "", unreadable);

  mkdirSync(path.dirname(files[1]), { recursive: true });
  writeFileSync(files[1], "{\"provider\": {\"zcode\": {\"options\": {\"apiKey\": \"zcode-se");
  assert.match(localLoginRefusal(zcodePlugin, url) ?? "", unreadable);

  writeFileSync(files[1], JSON.stringify({ provider: { zcode: { kind: "anthropic", options: { apiKey: "zcode-secret", baseURL: "https://zcode.z.ai/api/v1/zcode-plan/anthropic" } } } }));
  assert.equal(localLoginRefusal(zcodePlugin, url), undefined);
  assert.match(localLoginRefusal(zcodePlugin, "https://usage.example/v1/messages") ?? "", /ZCode login's credential is sent only to its own address, and https:\/\/usage\.example is not one/);
});

test("a login whose folder cannot be opened is refused, not an error", { skip: process.platform === "win32" || process.getuid?.() === 0 }, (t) => {
  const home = useEnvDir(t, "ZCODE_HOME");
  const folder = path.join(home, "cli");
  mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(folder, "config.json"), JSON.stringify({ provider: { zcode: { kind: "anthropic", options: { apiKey: "zcode-secret", baseURL: "https://zcode.z.ai/api/v1/zcode-plan/anthropic" } } } }));
  chmodSync(folder, 0o000);
  try {
    assert.match(localLoginRefusal(zcodePlugin, "https://zcode.z.ai/api/v1/zcode-plan/anthropic/v1/messages") ?? "", /^No ZCode login could be read from /);
  } finally {
    chmodSync(folder, 0o700);
  }
});
