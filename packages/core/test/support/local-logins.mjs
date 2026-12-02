import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { claudeAppsGatewaySessionFile, persistClaudeAppsGatewaySession } from "@llmr/core/agents/claude-apps-gateway/session-store.ts";

// Each login's own address is the loopback origin `own`, except Codex and ZCode: Codex's address is fixed in the code,
// and a ZCode config at a loopback address is not read as a ZCode login.
const zcodeBaseUrl = "https://zcode.z.ai/api/v1/zcode-plan/anthropic";

export function boundLogin(provider, plugins, kind, id = "login-1") {
  return { plugins: plugins.map((plugin) => ({ ...plugin, login: { id, kind } })), provider: { ...provider, loginId: id } };
}

export function plantLocalLogins(t, own) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "llmr-login-origins-"));
  const previous = Object.fromEntries(["CODEX_HOME", "GROK_CLI_CHAT_PROXY_BASE_URL", "GROK_HOME", "KIMI_CODE_HOME", "ZCODE_HOME"].map((name) => [name, process.env[name]]));
  const b64 = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const codexToken = `${b64({ alg: "none" })}.${b64({ "https://api.openai.com/auth": { chatgpt_account_id: "acct-1" }, exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
  fs.mkdirSync(path.join(dir, "codex"));
  fs.writeFileSync(path.join(dir, "codex", "auth.json"), JSON.stringify({ auth_mode: "chatgpt", tokens: { access_token: codexToken, account_id: "acct-1" } }));
  fs.mkdirSync(path.join(dir, "zcode", "cli"), { recursive: true });
  fs.writeFileSync(path.join(dir, "zcode", "cli", "config.json"), JSON.stringify({ provider: { zcode: { enabled: true, kind: "anthropic", models: ["m1"], name: "ZCode", options: { apiKey: "zcode-secret", baseURL: zcodeBaseUrl } } } }));
  fs.mkdirSync(path.join(dir, "kimi"));
  fs.writeFileSync(path.join(dir, "kimi", "config.toml"), `[providers.kimi]\ntype = "kimi"\napi_key = "kimi-secret"\nbase_url = "${own}/kimi/v1"\n`);
  fs.mkdirSync(path.join(dir, "grok"));
  Object.assign(process.env, { CODEX_HOME: path.join(dir, "codex"), GROK_CLI_CHAT_PROXY_BASE_URL: `${own}/grok/v1`, GROK_HOME: path.join(dir, "grok"), KIMI_CODE_HOME: path.join(dir, "kimi"), ZCODE_HOME: path.join(dir, "zcode") });
  const sessionFile = claudeAppsGatewaySessionFile(own);
  persistClaudeAppsGatewaySession({ accessToken: "gateway-secret", expiresAt: Math.floor(Date.now() / 1000) + 3600, gatewayUrl: own, models: ["m1"], sourceFile: sessionFile });
  t.after(() => {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    fs.rmSync(sessionFile, { force: true });
    fs.rmSync(dir, { force: true, recursive: true });
  });
  return [
    { label: "Claude apps gateway", name: "Gateway Login", ownBaseUrl: own, plugins: [{ auth: { headers: { authorization: "Bearer llmr-local-agent-login" }, removeHeaders: ["x-api-key"], strict: true }, claudeAppsGateway: { url: own }, key: "llmr-local-agent-gateway-login-claude-apps-gateway-oauth", providerName: "Gateway Login" }], protocol: "anthropic_messages", secret: "gateway-secret" },
    { label: "ZCode", name: "ZCode API", ownBaseUrl: zcodeBaseUrl, plugins: [{ auth: { headers: { "x-api-key": "zcode-secret" }, removeHeaders: ["authorization"], strict: true }, key: "llmr-local-agent-zcode-api-zcode-api-key", providerName: "ZCode API" }], protocol: "anthropic_messages", secret: "zcode-secret" },
    { label: "Grok", name: "Grok CLI API", ownBaseUrl: `${own}/grok/v1`, plugins: [{ auth: { headers: { authorization: "Bearer grok-secret" }, removeHeaders: ["x-api-key"], strict: true }, key: "llmr-local-agent-grok-cli-api-grok-cli-oauth", providerName: "Grok CLI API" }], protocol: "openai_responses", secret: "grok-secret" },
    { label: "Kimi", name: "Kimi CLI API", ownBaseUrl: `${own}/kimi/v1`, plugins: [{ auth: { headers: { authorization: "Bearer kimi-secret" }, removeHeaders: ["x-api-key"], strict: true }, key: "llmr-local-agent-kimi-cli-api-kimi-cli-api-key", providerName: "Kimi CLI API" }], protocol: "openai_chat_completions", secret: "kimi-secret" },
    { label: "Codex", name: "Codex API", ownBaseUrl: "https://chatgpt.com/backend-api/codex", plugins: [{ codexOauth: {}, key: "llmr-local-agent-codex-api-codex-oauth", providerName: "Codex API" }], protocol: "openai_responses", secret: codexToken }
  ];
}
