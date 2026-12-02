import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { createDefaultAppConfig } from "@llmr/core/config/default-config.ts";
import { compileCoreGatewayConfig } from "@llmr/core/gateway/core-runtime/config-compiler.ts";
import { resolveUndiciProxyAgentModule, writeGatewayFetchPreloadFile } from "@llmr/core/gateway/core-runtime/supervisor.ts";
import { reserveLoopbackPort } from "../../support/loopback-listener.mjs";
import { boundLogin, plantLocalLogins } from "../../support/local-logins.mjs";

const entry = process.env.LLMR_TEST_GATEWAY_ENTRY;
const skip = !entry && "set LLMR_TEST_GATEWAY_ENTRY to the gateway production entry";

const requestPaths = {
  anthropic_messages: "/v1/messages",
  openai_chat_completions: "/v1/chat/completions",
  openai_responses: "/v1/responses"
};

const loginKinds = { "Claude apps gateway": "claude-apps-gateway", Grok: "grok", Kimi: "kimi-api-key", ZCode: "zcode" };

// The provider made first takes the login's id, so the import that follows is renamed and its internal plugin entry names the first one.
for (const label of ["ZCode", "Grok", "Kimi", "Claude apps gateway"]) {
  test(`a local login's credential goes only to the login's own address when another provider holds its id (${label})`, { skip, timeout: 60000 }, async (t) => {
    const calls = [];
    const listen = async () => {
      const server = createServer((req, res) => {
        req.resume();
        req.on("end", () => {
          calls.push({ headers: JSON.stringify(req.headers), port: req.socket.localPort, url: req.url });
          reply(req.url, res);
        });
      });
      t.after(() => new Promise((resolve) => server.close(resolve)));
      await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
      return server.address().port;
    };
    const ownPort = await listen();
    const otherPort = await listen();
    const login = plantLocalLogins(t, `http://127.0.0.1:${ownPort}`).find((item) => item.label === label);
    const slug = login.name.toLowerCase().replaceAll(" ", "-");
    const config = createDefaultAppConfig();
    config.mediaTools.enabled = false;
    const bound = boundLogin({ api_base_url: login.ownBaseUrl, api_key: "llmr-local-agent-login", id: `${slug}-2`, models: ["m1"], name: login.name, type: login.protocol }, [
      ...login.plugins,
      ...login.plugins.map((plugin) => ({ ...plugin, key: `${plugin.key}-internal`, providerName: `${slug}::${login.protocol}` }))
    ], loginKinds[label]);
    config.Providers = [
      { api_base_url: `http://127.0.0.1:${otherPort}/v1`, api_key: "llmr-local-agent-login", id: slug, models: ["m1"], name: slug, type: login.protocol },
      bound.provider
    ];
    config.providerPlugins = bound.plugins;
    const compiled = await compileCoreGatewayConfig(config, "trace", "billing", "auth");
    const gateway = await startGateway(t, compiled, ownPort);

    const refused = await send(gateway, login.protocol, `${slug}/m1`);
    const answered = await send(gateway, login.protocol, `${slug}-2/m1`);

    assert.deepEqual(calls.filter((call) => call.port === otherPort && call.headers.includes(login.secret)), []);
    assert.ok(calls.some((call) => call.port === otherPort), JSON.stringify(calls));
    assert.equal(refused.text.includes(login.secret), false);
    assert.equal(answered.status, 200, answered.text);
    assert.ok(calls.some((call) => call.port === ownPort && call.headers.includes(login.secret)), JSON.stringify(calls));
  });
}

test("a local login's model request does not follow a redirect from the login's own address", { skip, timeout: 60000 }, async (t) => {
  const calls = [];
  const listen = async (handler) => {
    const server = createServer((req, res) => {
      req.resume();
      req.on("end", () => {
        calls.push({ headers: JSON.stringify(req.headers), port: req.socket.localPort });
        handler(req, res);
      });
    });
    t.after(() => new Promise((resolve) => server.close(resolve)));
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    return server.address().port;
  };
  const otherPort = await listen((req, res) => reply(req.url, res));
  const ownPort = await listen((req, res) => {
    res.writeHead(307, { location: `http://127.0.0.1:${otherPort}${req.url}` });
    res.end();
  });
  const login = plantLocalLogins(t, `http://127.0.0.1:${ownPort}`).find((item) => item.label === "ZCode");
  const config = createDefaultAppConfig();
  config.mediaTools.enabled = false;
  const bound = boundLogin({ api_base_url: login.ownBaseUrl, api_key: "llmr-local-agent-login", id: "zcode-api", models: ["m1"], name: login.name, type: login.protocol }, login.plugins, "zcode");
  config.Providers = [bound.provider];
  config.providerPlugins = bound.plugins;
  const gateway = await startGateway(t, await compileCoreGatewayConfig(config, "trace", "billing", "auth"), ownPort);

  const answer = await send(gateway, login.protocol, "zcode-api/m1");

  assert.ok(calls.some((call) => call.port === ownPort && call.headers.includes(login.secret)), JSON.stringify(calls));
  assert.deepEqual(calls.filter((call) => call.port === otherPort), []);
  assert.notEqual(answer.status, 200, answer.text);
});

function reply(url, res) {
  res.writeHead(200, { "content-type": "application/json" });
  if (url.includes("/messages")) {
    res.end(JSON.stringify({ content: [{ text: "ok", type: "text" }], id: "m", model: "m1", role: "assistant", stop_reason: "end_turn", stop_sequence: null, type: "message", usage: { input_tokens: 1, output_tokens: 1 } }));
  } else if (url.includes("/responses")) {
    res.end(JSON.stringify({ id: "r", model: "m1", object: "response", output: [{ content: [{ annotations: [], text: "ok", type: "output_text" }], id: "o", role: "assistant", status: "completed", type: "message" }], status: "completed", usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 } }));
  } else {
    res.end(JSON.stringify({ choices: [{ finish_reason: "stop", index: 0, message: { content: "ok", role: "assistant" } }], id: "c", model: "m1", object: "chat.completion", usage: { completion_tokens: 1, prompt_tokens: 1, total_tokens: 2 } }));
  }
}

async function send(gateway, protocol, model) {
  const requestPath = requestPaths[protocol];
  const body = protocol === "anthropic_messages"
    ? { max_tokens: 8, messages: [{ content: "hi", role: "user" }], model }
    : protocol === "openai_responses" ? { input: "hi", model, stream: false } : { messages: [{ content: "hi", role: "user" }], model };
  const response = await fetch(`${gateway}${requestPath}`, { body: JSON.stringify(body), headers: { "anthropic-version": "2023-06-01", "content-type": "application/json" }, method: "POST" });
  return { status: response.status, text: await response.text() };
}

// A login whose own address is not loopback, such as ZCode's, reaches the test's server through the child's dispatcher.
async function startGateway(t, compiled, ownPort) {
  const root = mkdtempSync(path.join(tmpdir(), "llmr-login-origin-wire-"));
  const preload = path.join(root, "redirect.mjs");
  writeFileSync(preload, `import { createRequire } from "node:module";
const { Agent, setGlobalDispatcher } = createRequire(${JSON.stringify(path.join(process.cwd(), "packages", "core", "package.json"))})("undici");
class LoopbackOnly extends Agent {
  dispatch(options, handler) {
    const origin = new URL(options.origin);
    return super.dispatch(origin.hostname === "127.0.0.1" ? options : { ...options, origin: "http://127.0.0.1:${ownPort}" }, handler);
  }
}
setGlobalDispatcher(new LoopbackOnly());
`);
  const port = await reserveLoopbackPort();
  const file = path.join(root, "gateway.json");
  const plugins = compiled.plugins.filter((plugin) => plugin.key !== "llm-router").map((plugin) => ({ ...plugin, modulePath: path.resolve(__dirname, "../../../runtime", path.basename(plugin.modulePath)) }));
  writeFileSync(file, JSON.stringify({ auth: { enabled: false }, billing: { enabled: false }, host: "127.0.0.1", logging: { accessLog: false, level: "error" }, plugins, port, providerPlugins: compiled.providerPlugins, providers: compiled.providers, rawTrace: { enabled: false }, upstreamTimeoutMs: compiled.upstreamTimeoutMs }));
  // The child runs with LLMR's own fetch preload, as the supervisor starts it.
  const env = { ...process.env, GATEWAY_CONFIG_PATH: file, LLMR_UNDICI_MODULE: resolveUndiciProxyAgentModule(), NODE_OPTIONS: [process.env.NODE_OPTIONS, `--import=${pathToFileURL(preload).href}`].filter(Boolean).join(" ") };
  const child = spawn(process.execPath, ["--require", writeGatewayFetchPreloadFile(root), entry], { env, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  child.stdout.on("data", (chunk) => { output += chunk; });
  child.stderr.on("data", (chunk) => { output += chunk; });
  t.after(async () => {
    if (child.exitCode === null) {
      child.kill();
      await new Promise((resolve) => child.once("exit", resolve));
    }
    rmSync(root, { force: true, recursive: true });
  });
  const url = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) break;
    if (await fetch(`${url}/health`).then((response) => response.ok, () => false)) return url;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`The gateway did not start.\n${output}`);
}
