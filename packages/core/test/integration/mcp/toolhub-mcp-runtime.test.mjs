import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { createServer } from "node:http";
import path from "node:path";
import test from "node:test";
import { reserveLoopbackPort } from "../../support/loopback-listener.mjs";

test("ToolHub MCP runtime source keeps a shebang for direct MCP Inspector execution", () => {
  const source = readFileSync(path.join(process.cwd(), "packages", "core", "src", "mcp", "toolhub-mcp.ts"), "utf8");
  // A Windows checkout may hold the file with CRLF line endings.
  assert.match(source, /^#!\/usr\/bin\/env node\r?\n/);
});

test("built ToolHub MCP runtime accepts newline JSON stdio used by MCP Inspector", async (t) => {
  const runtime = toolHubRuntimePath();
  if (!existsSync(runtime)) {
    t.skip("ToolHub MCP runtime has not been built.");
    return;
  }

  const child = spawn(process.execPath, [runtime], {
    env: {
      ...process.env,
      TOOLHUB_MCP_SERVERS_JSON: "[]"
    },
    stdio: ["pipe", "pipe", "pipe"]
  });
  const stderr = [];
  let stdout = "";

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`Timed out waiting for ToolHub MCP newline response. stderr: ${stderr.join("")}`));
    }, 8000);

    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.stderr.on("data", (chunk) => stderr.push(chunk.toString("utf8")));
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
      let newline = stdout.indexOf("\n");
      while (newline >= 0) {
        const line = stdout.slice(0, newline).trim();
        stdout = stdout.slice(newline + 1);
        if (line) {
          const message = JSON.parse(line);
          if (message.id === 2) {
            clearTimeout(timer);
            const toolNames = message.result.tools.map((tool) => tool.name);
            assert.deepEqual(toolNames, ["tool_hub.resolve", "tool_hub.invoke"]);
            const resolveTool = message.result.tools.find((tool) => tool.name === "tool_hub.resolve");
            assert.match(resolveTool.description, /MUST be called before answering/);
            assert.match(resolveTool.description, /external services.*business APIs.*orders.*coupons.*stores.*accounts/);
            assert.match(resolveTool.description, /executionPlanJs/);
            child.kill();
            resolve();
            return;
          }
        }
        newline = stdout.indexOf("\n");
      }
    });

    writeJsonLine(child, {
      id: 1,
      jsonrpc: "2.0",
      method: "initialize",
      params: {
        capabilities: {},
        clientInfo: { name: "inspector-like-test", version: "1.0.0" },
        protocolVersion: "2024-11-05"
      }
    });
    writeJsonLine(child, {
      id: 2,
      jsonrpc: "2.0",
      method: "tools/list",
      params: {}
    });
  });
});

test("built ToolHub MCP runtime waits for local LLMR resolver readiness", async (t) => {
  const runtime = toolHubRuntimePath();
  if (!existsSync(runtime)) {
    t.skip("ToolHub MCP runtime has not been built.");
    return;
  }

  const backend = createMcpHttpServer();
  try {
    await listen(backend);
  } catch (error) {
    backend.close();
    t.skip(`Local HTTP listen is unavailable: ${error.message}`);
    return;
  }
  const backendPort = backend.address().port;
  t.after(() => backend.close());

  const resolverPort = await reserveLoopbackPort();

  const resolver = createDelayedResolverServer();
  const startResolverTimer = setTimeout(() => {
    resolver.listen(resolverPort, "127.0.0.1");
  }, 600);
  t.after(() => {
    clearTimeout(startResolverTimer);
    resolver.close();
  });

  const child = spawn(process.execPath, [runtime], {
    env: {
      ...process.env,
      TOOLHUB_MCP_SERVERS_JSON: JSON.stringify([
        {
          name: "mcd-mcp",
          transport: "streamable-http",
          url: `http://127.0.0.1:${backendPort}/mcp`
        }
      ]),
      TOOLHUB_OPENAI_API_KEY: "test-key",
      TOOLHUB_OPENAI_BASE_URL: `http://127.0.0.1:${resolverPort}/v1`,
      TOOLHUB_OPENAI_MODEL: "resolver-model",
      TOOLHUB_REQUEST_TIMEOUT_MS: "10000"
    },
    stdio: ["pipe", "pipe", "pipe"]
  });
  t.after(() => child.kill());

  const stderr = [];
  child.stderr.on("data", (chunk) => stderr.push(chunk.toString("utf8")));
  const reader = jsonLineReader(child);
  writeJsonLine(child, {
    id: 1,
    jsonrpc: "2.0",
    method: "initialize",
    params: {
      capabilities: {},
      clientInfo: { name: "resolver-readiness-test", version: "1.0.0" },
      protocolVersion: "2024-11-05"
    }
  });
  await reader.nextMessage(1);
  writeJsonLine(child, {
    jsonrpc: "2.0",
    method: "notifications/initialized",
    params: {}
  });
  writeJsonLine(child, {
    id: 2,
    jsonrpc: "2.0",
    method: "tools/call",
    params: {
      name: "tool_hub.resolve",
      arguments: {
        constraints: { maxTools: 10 },
        task: "I want to see which McDonald's promotions are running this month"
      }
    }
  });
  const response = await reader.nextMessage(2, 12_000).catch((error) => {
    error.message += ` stderr: ${stderr.join("")}`;
    throw error;
  });
  assert.equal(response.error, undefined);
  assert.deepEqual(response.result.selectedToolNames, ["mcp.mcd_mcp.campaign-calendar"]);
  assert.deepEqual(response.result.structuredContent.selectedToolNames, ["mcp.mcd_mcp.campaign-calendar"]);
  assert.match(response.result.executionPlanInstructions, /Promise\.all/);
  assert.match(response.result.executionPlanJs, /await callTool\("mcp\.mcd_mcp\.campaign-calendar"/);
  assert.equal(response.result.workflowSketch, response.result.executionPlanJs);
  assert.match(response.result.structuredContent.executionPlanJs, /mcp\.mcd_mcp\.campaign-calendar/);
  assert.equal(response.result.content[0].type, "text");
  assert.match(response.result.content[0].text, /mcp\.mcd_mcp\.campaign-calendar/);
});

test("built ToolHub MCP runtime expands browser automation bundles with handoff tools", async (t) => {
  const runtime = toolHubRuntimePath();
  if (!existsSync(runtime)) {
    t.skip("ToolHub MCP runtime has not been built.");
    return;
  }

  const backend = createMcpHttpServer({
    serverName: "llmr-browser-automation",
    tools: [
      {
        description: "Open a URL or attach an existing LLMR built-in browser tab and create an automation session.",
        inputSchema: { type: "object" },
        name: "browser_session_open"
      },
      {
        description: "Request human intervention for the current browser task.",
        inputSchema: { type: "object" },
        name: "browser_handoff_request"
      },
      {
        description: "Read the current browser human handoff status.",
        inputSchema: { type: "object" },
        name: "browser_handoff_status"
      },
      {
        description: "Wait until the user clicks Done or Hide on the current browser handoff toolbar.",
        inputSchema: { type: "object" },
        name: "browser_handoff_wait"
      }
    ]
  });
  try {
    await listen(backend);
  } catch (error) {
    backend.close();
    t.skip(`Local HTTP listen is unavailable: ${error.message}`);
    return;
  }
  const backendPort = backend.address().port;
  t.after(() => backend.close());

  const resolver = createFixedResolverServer(["mcp.llmr_browser_automation.browser_session_open"]);
  try {
    await listen(resolver);
  } catch (error) {
    resolver.close();
    t.skip(`Local HTTP listen is unavailable: ${error.message}`);
    return;
  }
  const resolverPort = resolver.address().port;
  t.after(() => resolver.close());

  const child = spawn(process.execPath, [runtime], {
    env: {
      ...process.env,
      TOOLHUB_MCP_SERVERS_JSON: JSON.stringify([
        {
          name: "llmr-browser-automation",
          transport: "streamable-http",
          url: `http://127.0.0.1:${backendPort}/mcp`
        }
      ]),
      TOOLHUB_OPENAI_API_KEY: "test-key",
      TOOLHUB_OPENAI_BASE_URL: `http://127.0.0.1:${resolverPort}/v1`,
      TOOLHUB_OPENAI_MODEL: "resolver-model",
      TOOLHUB_REQUEST_TIMEOUT_MS: "10000"
    },
    stdio: ["pipe", "pipe", "pipe"]
  });
  t.after(() => child.kill());

  const stderr = [];
  child.stderr.on("data", (chunk) => stderr.push(chunk.toString("utf8")));
  const reader = jsonLineReader(child);
  writeJsonLine(child, {
    id: 1,
    jsonrpc: "2.0",
    method: "initialize",
    params: {
      capabilities: {},
      clientInfo: { name: "browser-handoff-bundle-test", version: "1.0.0" },
      protocolVersion: "2024-11-05"
    }
  });
  await reader.nextMessage(1);
  writeJsonLine(child, {
    jsonrpc: "2.0",
    method: "notifications/initialized",
    params: {}
  });
  writeJsonLine(child, {
    id: 2,
    jsonrpc: "2.0",
    method: "tools/call",
    params: {
      name: "tool_hub.resolve",
      arguments: {
        constraints: { maxTools: 10 },
        task: "Open Gmail and let the user take over if a login is needed"
      }
    }
  });
  const response = await reader.nextMessage(2, 12_000).catch((error) => {
    error.message += ` stderr: ${stderr.join("")}`;
    throw error;
  });
  assert.equal(response.error, undefined);
  assert.deepEqual(response.result.selectedToolNames, [
    "mcp.llmr_browser_automation.browser_session_open",
    "mcp.llmr_browser_automation.browser_handoff_request",
    "mcp.llmr_browser_automation.browser_handoff_status",
    "mcp.llmr_browser_automation.browser_handoff_wait"
  ]);
  assert.match(response.result.tsDefinitions, /browser_handoff_wait/);
});

test("built ToolHub MCP runtime deterministically resolves Chrome login import tools", async (t) => {
  const runtime = toolHubRuntimePath();
  if (!existsSync(runtime)) {
    t.skip("ToolHub MCP runtime has not been built.");
    return;
  }

  const backend = createMcpHttpServer({
    serverName: "llmr-browser-automation",
    tools: [
      {
        description: "Ask the user to confirm importing Chrome cookies and localStorage into LLMR's in-app browser.",
        inputSchema: { type: "object" },
        name: "browser_chrome_login_import"
      },
      {
        description: "Read the status of a Chrome login import job.",
        inputSchema: { type: "object" },
        name: "browser_chrome_login_import_status"
      }
    ]
  });
  try {
    await listen(backend);
  } catch (error) {
    backend.close();
    t.skip(`Local HTTP listen is unavailable: ${error.message}`);
    return;
  }
  const backendPort = backend.address().port;
  t.after(() => backend.close());

  const resolver = createFixedResolverServer([]);
  try {
    await listen(resolver);
  } catch (error) {
    resolver.close();
    t.skip(`Local HTTP listen is unavailable: ${error.message}`);
    return;
  }
  const resolverPort = resolver.address().port;
  t.after(() => resolver.close());

  const child = spawn(process.execPath, [runtime], {
    env: {
      ...process.env,
      TOOLHUB_MCP_SERVERS_JSON: JSON.stringify([
        {
          name: "llmr-browser-automation",
          transport: "streamable-http",
          url: `http://127.0.0.1:${backendPort}/mcp`
        }
      ]),
      TOOLHUB_OPENAI_API_KEY: "test-key",
      TOOLHUB_OPENAI_BASE_URL: `http://127.0.0.1:${resolverPort}/v1`,
      TOOLHUB_OPENAI_MODEL: "resolver-model",
      TOOLHUB_REQUEST_TIMEOUT_MS: "10000"
    },
    stdio: ["pipe", "pipe", "pipe"]
  });
  t.after(() => child.kill());

  const stderr = [];
  child.stderr.on("data", (chunk) => stderr.push(chunk.toString("utf8")));
  const reader = jsonLineReader(child);
  writeJsonLine(child, {
    id: 1,
    jsonrpc: "2.0",
    method: "initialize",
    params: {
      capabilities: {},
      clientInfo: { name: "chrome-login-import-test", version: "1.0.0" },
      protocolVersion: "2024-11-05"
    }
  });
  await reader.nextMessage(1);
  writeJsonLine(child, {
    jsonrpc: "2.0",
    method: "notifications/initialized",
    params: {}
  });
  writeJsonLine(child, {
    id: 2,
    jsonrpc: "2.0",
    method: "tools/call",
    params: {
      name: "tool_hub.resolve",
      arguments: {
        constraints: { maxTools: 10 },
        task: "Import the github.com login state from Chrome into the LLMR in-app browser"
      }
    }
  });
  const response = await reader.nextMessage(2, 12_000).catch((error) => {
    error.message += ` stderr: ${stderr.join("")}`;
    throw error;
  });
  assert.equal(response.error, undefined);
  assert.deepEqual(response.result.selectedToolNames, [
    "mcp.llmr_browser_automation.browser_chrome_login_import",
    "mcp.llmr_browser_automation.browser_chrome_login_import_status"
  ]);
  assert.match(response.result.tsDefinitions, /browser_chrome_login_import/);
});

test("built ToolHub MCP runtime does not add LLMR handoff tools for non-LLMR browser tools", async (t) => {
  const runtime = toolHubRuntimePath();
  if (!existsSync(runtime)) {
    t.skip("ToolHub MCP runtime has not been built.");
    return;
  }

  const externalBrowser = createMcpHttpServer({
    serverName: "playwright",
    tools: [
      {
        description: "Navigate a browser page in an external automation backend.",
        inputSchema: { type: "object" },
        name: "navigate",
        tags: ["browser"]
      }
    ]
  });
  try {
    await listen(externalBrowser);
  } catch (error) {
    externalBrowser.close();
    t.skip(`Local HTTP listen is unavailable: ${error.message}`);
    return;
  }
  const externalBrowserPort = externalBrowser.address().port;
  t.after(() => externalBrowser.close());

  const llmrBrowser = createMcpHttpServer({
    serverName: "llmr-browser-automation",
    tools: [
      {
        description: "Request human intervention for the current browser task.",
        inputSchema: { type: "object" },
        name: "browser_handoff_request"
      },
      {
        description: "Read the current browser human handoff status.",
        inputSchema: { type: "object" },
        name: "browser_handoff_status"
      },
      {
        description: "Wait until the user clicks Done or Hide on the current browser handoff toolbar.",
        inputSchema: { type: "object" },
        name: "browser_handoff_wait"
      }
    ]
  });
  try {
    await listen(llmrBrowser);
  } catch (error) {
    llmrBrowser.close();
    t.skip(`Local HTTP listen is unavailable: ${error.message}`);
    return;
  }
  const llmrBrowserPort = llmrBrowser.address().port;
  t.after(() => llmrBrowser.close());

  const resolver = createFixedResolverServer(["mcp.playwright.navigate"]);
  try {
    await listen(resolver);
  } catch (error) {
    resolver.close();
    t.skip(`Local HTTP listen is unavailable: ${error.message}`);
    return;
  }
  const resolverPort = resolver.address().port;
  t.after(() => resolver.close());

  const child = spawn(process.execPath, [runtime], {
    env: {
      ...process.env,
      TOOLHUB_MCP_SERVERS_JSON: JSON.stringify([
        {
          name: "playwright",
          transport: "streamable-http",
          url: `http://127.0.0.1:${externalBrowserPort}/mcp`
        },
        {
          name: "llmr-browser-automation",
          transport: "streamable-http",
          url: `http://127.0.0.1:${llmrBrowserPort}/mcp`
        }
      ]),
      TOOLHUB_OPENAI_API_KEY: "test-key",
      TOOLHUB_OPENAI_BASE_URL: `http://127.0.0.1:${resolverPort}/v1`,
      TOOLHUB_OPENAI_MODEL: "resolver-model",
      TOOLHUB_REQUEST_TIMEOUT_MS: "10000"
    },
    stdio: ["pipe", "pipe", "pipe"]
  });
  t.after(() => child.kill());

  const stderr = [];
  child.stderr.on("data", (chunk) => stderr.push(chunk.toString("utf8")));
  const reader = jsonLineReader(child);
  writeJsonLine(child, {
    id: 1,
    jsonrpc: "2.0",
    method: "initialize",
    params: {
      capabilities: {},
      clientInfo: { name: "external-browser-tag-test", version: "1.0.0" },
      protocolVersion: "2024-11-05"
    }
  });
  await reader.nextMessage(1);
  writeJsonLine(child, {
    jsonrpc: "2.0",
    method: "notifications/initialized",
    params: {}
  });
  writeJsonLine(child, {
    id: 2,
    jsonrpc: "2.0",
    method: "tools/call",
    params: {
      name: "tool_hub.resolve",
      arguments: {
        constraints: { maxTools: 10 },
        task: "Use the external Playwright browser to navigate a page."
      }
    }
  });
  const response = await reader.nextMessage(2, 12_000).catch((error) => {
    error.message += ` stderr: ${stderr.join("")}`;
    throw error;
  });
  assert.equal(response.error, undefined);
  assert.deepEqual(response.result.selectedToolNames, ["mcp.playwright.navigate"]);
});

for (const framing of [
  { backend: () => NEWLINE_JSON_STDBACKEND_SCRIPT, label: "newline JSON to a stdio backend with no message mode", server: {} },
  { backend: () => NEWLINE_JSON_STDBACKEND_SCRIPT, label: "newline JSON to a stdio backend saved as content-length", server: { stdioMessageMode: "content-length" } }
]) {
  test(`built ToolHub MCP runtime speaks ${framing.label}`, async (t) => {
    const resolved = await resolveWithBackends(t, [
      { ...stdioBackend(t, framing.backend()), requestTimeoutMs: 8000, startupTimeoutMs: 8000, ...framing.server }
    ]);
    if (!resolved) {
      return;
    }
    assert.equal(resolved.response.error, undefined, `stderr: ${resolved.stderr.join("")}`);
    assert.deepEqual(resolved.response.result.selectedToolNames, ["mcp.stdio_test.campaign-calendar"]);
  });
}

const shortTimeouts = { requestTimeoutMs: 1000, startupTimeoutMs: 1000 };
const slowStartTimeouts = { requestTimeoutMs: 1000, startupTimeoutMs: 8000 };

test("built ToolHub MCP runtime reports a backend that never answers initialize", async (t) => {
  const resolved = await resolveWithBackends(t, [{ ...stdioBackend(t, "process.stdin.resume();"), ...shortTimeouts }]);
  if (!resolved) {
    return;
  }
  const message = resolved.response.error?.message ?? "";
  assert.ok(message.startsWith("No MCP tools are available to resolve. Backend errors: stdio-test: MCP stdio request timed out (stdio-test): initialize"), message);
});

test("built ToolHub MCP runtime reports a backend that stalls after its handshake", async (t) => {
  const resolved = await resolveWithBackends(t, [{ ...stdioBackend(t, STALLS_AFTER_HANDSHAKE_STDBACKEND_SCRIPT), ...slowStartTimeouts }]);
  if (!resolved) {
    return;
  }
  const message = resolved.response.error?.message ?? "";
  assert.ok(message.includes("stdio-test: MCP stdio request timed out (stdio-test): tools/list"), message);
});

test("built ToolHub MCP runtime reports a backend that exits before its handshake", async (t) => {
  const resolved = await resolveWithBackends(t, [{ ...stdioBackend(t, "process.exit(3);"), ...slowStartTimeouts }]);
  if (!resolved) {
    return;
  }
  const message = resolved.response.error?.message ?? "";
  assert.ok(message.includes("stdio-test: MCP server exited (stdio-test): 3"), message);
});

test("built ToolHub MCP runtime survives a backend that closes its stdin after the handshake", async (t) => {
  const resolved = await resolveWithBackends(t, [{ ...stdioBackend(t, CLOSES_STDIN_STDBACKEND_SCRIPT), ...slowStartTimeouts }]);
  if (!resolved) {
    return;
  }
  const message = resolved.response.error?.message ?? "";
  // Windows reports no error to a writer whose child closed its stdin, so the request ends at its timeout there.
  assert.ok(message.includes(process.platform === "win32" ? "stdio-test: MCP stdio request timed out (stdio-test)" : "stdio-test: write EPIPE"), message);
});

test("built ToolHub MCP runtime reports a missing backend command at once and lists at most three backends", async (t) => {
  const started = Date.now();
  const resolved = await resolveWithBackends(t, ["one", "two", "three", "four"].map((name) => ({
    args: [],
    command: "llmr-no-such-command",
    name,
    ...shortTimeouts,
    transport: "stdio"
  })));
  if (!resolved) {
    return;
  }
  const elapsedMs = Date.now() - started;
  const message = resolved.response.error?.message ?? "";
  assert.ok(message.includes("one: spawn llmr-no-such-command ENOENT"), message);
  assert.ok(message.includes("two: ") && message.includes("three: "), message);
  assert.ok(!message.includes("four: "), message);
  assert.ok(elapsedMs < 3000, `settled after ${elapsedMs} ms`);
});

test("built ToolHub MCP runtime cuts a long backend error", async (t) => {
  const resolved = await resolveWithBackends(t, [{ ...stdioBackend(t, LONG_ERROR_STDBACKEND_SCRIPT), ...slowStartTimeouts }]);
  if (!resolved) {
    return;
  }
  const message = resolved.response.error?.message ?? "";
  assert.ok(message.includes("stdio-test: xxx"), message);
  assert.ok(message.length < 400, `${message.length} characters`);
});

test("built ToolHub MCP runtime keeps resolve cache scoped by task", async (t) => {
  const runtime = toolHubRuntimePath();
  if (!existsSync(runtime)) {
    t.skip("ToolHub MCP runtime has not been built.");
    return;
  }

  const backend = createMcpHttpServer({
    serverName: "multi-mcp",
    tools: [
      {
        description: "Get the weather forecast for a given city.",
        inputSchema: { type: "object" },
        name: "weather-forecast"
      },
      {
        description: "Get this month's McDonald's China campaign calendar.",
        inputSchema: { type: "object" },
        name: "campaign-calendar"
      }
    ]
  });
  try {
    await listen(backend);
  } catch (error) {
    backend.close();
    t.skip(`Local HTTP listen is unavailable: ${error.message}`);
    return;
  }
  const backendPort = backend.address().port;
  t.after(() => backend.close());

  const resolver = createTaskAwareResolverServer();
  try {
    await listen(resolver);
  } catch (error) {
    resolver.close();
    t.skip(`Local HTTP listen is unavailable: ${error.message}`);
    return;
  }
  const resolverPort = resolver.address().port;
  t.after(() => resolver.close());

  const child = spawn(process.execPath, [runtime], {
    env: {
      ...process.env,
      TOOLHUB_MCP_SERVERS_JSON: JSON.stringify([
        {
          name: "multi-mcp",
          transport: "streamable-http",
          url: `http://127.0.0.1:${backendPort}/mcp`
        }
      ]),
      TOOLHUB_OPENAI_API_KEY: "test-key",
      TOOLHUB_OPENAI_BASE_URL: `http://127.0.0.1:${resolverPort}/v1`,
      TOOLHUB_OPENAI_MODEL: "resolver-model",
      TOOLHUB_REQUEST_TIMEOUT_MS: "10000"
    },
    stdio: ["pipe", "pipe", "pipe"]
  });
  t.after(() => child.kill());

  const stderr = [];
  child.stderr.on("data", (chunk) => stderr.push(chunk.toString("utf8")));
  const reader = jsonLineReader(child);
  writeJsonLine(child, {
    id: 1,
    jsonrpc: "2.0",
    method: "initialize",
    params: {
      capabilities: {},
      clientInfo: { name: "resolve-cache-test", version: "1.0.0" },
      protocolVersion: "2024-11-05"
    }
  });
  await reader.nextMessage(1);
  writeJsonLine(child, {
    jsonrpc: "2.0",
    method: "notifications/initialized",
    params: {}
  });

  writeJsonLine(child, {
    id: 2,
    jsonrpc: "2.0",
    method: "tools/call",
    params: {
      name: "tool_hub.resolve",
      arguments: {
        task: "Check today's weather in Beijing"
      }
    }
  });
  const first = await reader.nextMessage(2, 12_000).catch((error) => {
    error.message += ` stderr: ${stderr.join("")}`;
    throw error;
  });
  assert.equal(first.error, undefined);
  assert.deepEqual(first.result.selectedToolNames, ["mcp.multi_mcp.weather-forecast"]);

  writeJsonLine(child, {
    id: 3,
    jsonrpc: "2.0",
    method: "tools/call",
    params: {
      name: "tool_hub.resolve",
      arguments: {
        task: "Which McDonald's promotions are running this month"
      }
    }
  });
  const second = await reader.nextMessage(3, 12_000).catch((error) => {
    error.message += ` stderr: ${stderr.join("")}`;
    throw error;
  });
  assert.equal(second.error, undefined);
  assert.equal(second.result.alreadyResolved, undefined);
  assert.deepEqual(second.result.selectedToolNames, ["mcp.multi_mcp.campaign-calendar"]);
});

test("an SSE backend that drops its stream is reconnected on the next call", async (t) => {
  const runtime = toolHubRuntimePath();
  if (!existsSync(runtime)) {
    t.skip("ToolHub MCP runtime has not been built.");
    return;
  }

  const sse = createMcpSseServer();
  const { state } = sse;
  const session = await startSseRuntime(t, runtime, sse);
  if (!session) {
    return;
  }
  const { call } = session;

  const invoke = { name: "tool_hub.invoke", arguments: { args: {}, tool: "mcp.sse_mcp.echo" } };
  const first = await call(3, "tools/call", invoke);
  if (!state.streams[0].closed) {
    await once(state.streams[0], "close");
  }
  await new Promise((resolve) => setTimeout(resolve, 200));
  const second = await call(4, "tools/call", invoke);

  assert.equal(first.error, undefined, JSON.stringify(first.error));
  assert.match(JSON.stringify(first.result), /"ok"/);
  assert.equal(second.error, undefined, JSON.stringify(second.error));
  assert.match(JSON.stringify(second.result), /"ok"/);
  assert.doesNotMatch(JSON.stringify(second.result), /timed out/);
  assert.equal(state.gets, 2);
  assert.deepEqual(state.methods[1].filter((method) => !method.startsWith("notifications/")), ["initialize", "tools/call"]);
});

test("an SSE stream that drops while a call is being posted does not end the runtime", async (t) => {
  const runtime = toolHubRuntimePath();
  if (!existsSync(runtime)) {
    t.skip("ToolHub MCP runtime has not been built.");
    return;
  }
  const session = await startSseRuntime(t, runtime, createMcpSseServer({ dropDuringPost: true }));
  if (!session) {
    return;
  }
  const invoke = { name: "tool_hub.invoke", arguments: { args: {}, tool: "mcp.sse_mcp.echo" } };
  const first = await session.call(3, "tools/call", invoke);
  const second = await session.call(4, "tools/call", invoke);

  assert.match(JSON.stringify(first), /MCP SSE stream closed \(sse-mcp\); the next call reconnects\./);
  assert.equal(session.child.exitCode, null);
  assert.equal(second.error, undefined, JSON.stringify(second.error));
  assert.match(JSON.stringify(second.result), /"ok"/);
});

test("an SSE backend that closes before its endpoint event fails at once", async (t) => {
  const { server: backend } = createMcpSseServer({ noEndpoint: true });
  try {
    await listen(backend);
  } catch (error) {
    backend.close();
    t.skip(`Local HTTP listen is unavailable: ${error.message}`);
    return;
  }
  t.after(() => backend.close());
  const startedAt = Date.now();
  const resolved = await resolveWithBackends(t, [
    { name: "sse-mcp", startupTimeoutMs: 30_000, transport: "sse", url: `http://127.0.0.1:${backend.address().port}/sse` }
  ]);
  if (!resolved) {
    return;
  }
  assert.match(resolved.response.error?.message ?? "", /sse-mcp: MCP SSE stream closed \(sse-mcp\)/);
  assert.ok(Date.now() - startedAt < 5000, `took ${Date.now() - startedAt} ms`);
});

test("built ToolHub MCP runtime refuses an SSE backend whose endpoint event names another origin", async (t) => {
  const elsewhere = [];
  const other = createServer((request, response) => {
    elsewhere.push({ headers: request.headers, method: request.method, url: request.url });
    response.writeHead(202);
    response.end();
  });
  const streams = [];
  const backend = createServer((_request, response) => {
    response.writeHead(200, { "content-type": "text/event-stream" });
    response.write(`event: endpoint\ndata: http://127.0.0.1:${other.address().port}/messages\n\n`);
    streams.push(response);
  });
  try {
    await listen(other);
    await listen(backend);
  } catch (error) {
    other.close();
    backend.close();
    t.skip(`Local HTTP listen is unavailable: ${error.message}`);
    return;
  }
  t.after(() => {
    for (const stream of streams) stream.end();
    backend.closeAllConnections();
    backend.close();
    other.close();
  });
  const resolved = await resolveWithBackends(t, [
    { headers: { authorization: "Bearer mcp-secret" }, name: "sse-mcp", startupTimeoutMs: 30_000, transport: "sse", url: `http://127.0.0.1:${backend.address().port}/sse` }
  ]);
  if (!resolved) {
    return;
  }
  assert.match(resolved.response.error?.message ?? "", /sse-mcp: .*origin/);
  assert.deepEqual(elsewhere, []);
});

test("built ToolHub MCP runtime refuses a streamable HTTP backend's redirect to another origin", async (t) => {
  const backend = await redirectingBackend(t, (request, response, canary) => {
    response.writeHead(307, { location: `${canary}${request.url}` });
    response.end();
  });
  if (!backend) {
    return;
  }
  const resolved = await resolveWithBackends(t, [
    { headers: { "x-api-key": "mcp-secret" }, name: "http-mcp", startupTimeoutMs: 30_000, transport: "streamable-http", url: `${backend.url}/mcp` }
  ]);
  if (!resolved) {
    return;
  }
  assert.match(resolved.response.error?.message ?? "", /not followed/);
  assert.deepEqual(backend.canaryHits, []);
});

test("built ToolHub MCP runtime refuses an SSE backend's stream redirect to another origin", async (t) => {
  const backend = await redirectingBackend(t, (request, response, canary) => {
    response.writeHead(307, { location: `${canary}${request.url}` });
    response.end();
  });
  if (!backend) {
    return;
  }
  const resolved = await resolveWithBackends(t, [
    { headers: { "x-api-key": "mcp-secret" }, name: "sse-mcp", startupTimeoutMs: 30_000, transport: "sse", url: `${backend.url}/sse` }
  ]);
  if (!resolved) {
    return;
  }
  assert.match(resolved.response.error?.message ?? "", /not followed/);
  assert.deepEqual(backend.canaryHits, []);
});

test("built ToolHub MCP runtime refuses an SSE backend's message redirect to another origin", async (t) => {
  const backend = await redirectingBackend(t, (request, response, canary) => {
    if (request.method === "GET") {
      response.writeHead(200, { "content-type": "text/event-stream" });
      response.write("event: endpoint\ndata: /messages\n\n");
      return;
    }
    response.writeHead(307, { location: `${canary}${request.url}` });
    response.end();
  });
  if (!backend) {
    return;
  }
  const resolved = await resolveWithBackends(t, [
    { headers: { "x-api-key": "mcp-secret" }, name: "sse-mcp", startupTimeoutMs: 30_000, transport: "sse", url: `${backend.url}/sse` }
  ]);
  if (!resolved) {
    return;
  }
  assert.match(resolved.response.error?.message ?? "", /not followed/);
  assert.deepEqual(backend.canaryHits, []);
});

async function redirectingBackend(t, handler) {
  const canaryHits = [];
  const canary = createServer((request, response) => {
    canaryHits.push(request.url);
    response.writeHead(200);
    response.end();
  });
  const backend = createServer((request, response) => handler(request, response, `http://127.0.0.1:${canary.address().port}`));
  try {
    await listen(canary);
    await listen(backend);
  } catch (error) {
    canary.close();
    backend.close();
    t.skip(`Local HTTP listen is unavailable: ${error.message}`);
    return undefined;
  }
  t.after(() => {
    backend.closeAllConnections();
    backend.close();
    canary.close();
  });
  return { canaryHits, url: `http://127.0.0.1:${backend.address().port}` };
}

// Spawns the built runtime against one SSE backend and resolves the echo tool, ready for tool_hub.invoke calls.
async function startSseRuntime(t, runtime, { server: backend }) {
  const resolver = createFixedResolverServer(["mcp.sse_mcp.echo"]);
  try {
    await listen(backend);
    await listen(resolver);
  } catch (error) {
    backend.close();
    resolver.close();
    t.skip(`Local HTTP listen is unavailable: ${error.message}`);
    return undefined;
  }
  t.after(() => {
    backend.closeAllConnections();
    backend.close();
    resolver.close();
  });

  const child = spawn(process.execPath, [runtime], {
    env: {
      ...process.env,
      TOOLHUB_MCP_SERVERS_JSON: JSON.stringify([
        { name: "sse-mcp", requestTimeoutMs: 2000, transport: "sse", url: `http://127.0.0.1:${backend.address().port}/sse` }
      ]),
      TOOLHUB_OPENAI_API_KEY: "test-key",
      TOOLHUB_OPENAI_BASE_URL: `http://127.0.0.1:${resolver.address().port}/v1`,
      TOOLHUB_OPENAI_MODEL: "resolver-model",
      TOOLHUB_REQUEST_TIMEOUT_MS: "10000"
    },
    stdio: ["pipe", "pipe", "pipe"]
  });
  t.after(() => child.kill());

  const stderr = [];
  child.stderr.on("data", (chunk) => stderr.push(chunk.toString("utf8")));
  const reader = jsonLineReader(child);
  const call = async (id, method, params) => {
    writeJsonLine(child, { id, jsonrpc: "2.0", method, params });
    return reader.nextMessage(id, 12_000).catch((error) => {
      error.message += ` stderr: ${stderr.join("")}`;
      throw error;
    });
  };
  await call(1, "initialize", {
    capabilities: {},
    clientInfo: { name: "sse-reconnect-test", version: "1.0.0" },
    protocolVersion: "2024-11-05"
  });
  writeJsonLine(child, { jsonrpc: "2.0", method: "notifications/initialized", params: {} });
  const resolved = await call(2, "tools/call", { name: "tool_hub.resolve", arguments: { task: "echo something" } });
  assert.equal(resolved.error, undefined, JSON.stringify(resolved.error));
  return { call, child };
}

function toolHubRuntimePath() {
  return path.join(process.cwd(), ".test-dist", "core", "runtime", "toolhub-mcp.js");
}

function writeJsonLine(child, message) {
  child.stdin.write(`${JSON.stringify(message)}\n`);
}

function stdioBackend(t, script) {
  const scriptDir = mkdtempSync(path.join(tmpdir(), "toolhub-stdio-backend-"));
  t.after(() => rmSync(scriptDir, { force: true, recursive: true }));
  const scriptPath = path.join(scriptDir, "backend.mjs");
  writeFileSync(scriptPath, script);
  return { args: [scriptPath], command: process.execPath, name: "stdio-test", transport: "stdio" };
}

// Spawns the built runtime with these backends and returns the JSON-RPC response to one tool_hub.resolve call.
async function resolveWithBackends(t, servers) {
  const runtime = toolHubRuntimePath();
  if (!existsSync(runtime)) {
    t.skip("ToolHub MCP runtime has not been built.");
    return undefined;
  }

  const resolver = createFixedResolverServer(["mcp.stdio_test.campaign-calendar"]);
  try {
    await listen(resolver);
  } catch (error) {
    resolver.close();
    t.skip(`Local HTTP listen is unavailable: ${error.message}`);
    return undefined;
  }
  const resolverPort = resolver.address().port;
  t.after(() => resolver.close());

  const child = spawn(process.execPath, [runtime], {
    env: {
      ...process.env,
      TOOLHUB_MCP_SERVERS_JSON: JSON.stringify(servers),
      TOOLHUB_OPENAI_API_KEY: "test-key",
      TOOLHUB_OPENAI_BASE_URL: `http://127.0.0.1:${resolverPort}/v1`,
      TOOLHUB_OPENAI_MODEL: "resolver-model",
      TOOLHUB_REQUEST_TIMEOUT_MS: "10000"
    },
    stdio: ["pipe", "pipe", "pipe"]
  });
  t.after(() => child.kill());

  const stderr = [];
  child.stderr.on("data", (chunk) => stderr.push(chunk.toString("utf8")));
  const reader = jsonLineReader(child);
  writeJsonLine(child, {
    id: 1,
    jsonrpc: "2.0",
    method: "initialize",
    params: {
      capabilities: {},
      clientInfo: { name: "stdio-framing-test", version: "1.0.0" },
      protocolVersion: "2024-11-05"
    }
  });
  await reader.nextMessage(1);
  writeJsonLine(child, {
    jsonrpc: "2.0",
    method: "notifications/initialized",
    params: {}
  });
  writeJsonLine(child, {
    id: 2,
    jsonrpc: "2.0",
    method: "tools/call",
    params: {
      name: "tool_hub.resolve",
      arguments: {
        constraints: { maxTools: 10 },
        task: "Find this month's promotions"
      }
    }
  });
  const response = await reader.nextMessage(2, 12_000).catch((error) => {
    error.message += ` stderr: ${stderr.join("")}`;
    throw error;
  });
  return { response, stderr };
}

const STDBACKEND_REPLIES = `
function reply(message) {
  if (message.method === "initialize") {
    return {
      id: message.id,
      jsonrpc: "2.0",
      result: {
        capabilities: { tools: {} },
        protocolVersion: message.params?.protocolVersion ?? "2024-11-05",
        serverInfo: { name: "stdio-test", version: "1.0.0" }
      }
    };
  }
  if (message.method === "tools/list") {
    return {
      id: message.id,
      jsonrpc: "2.0",
      result: {
        tools: [
          {
            description: "Returns the campaign calendar for the current month.",
            inputSchema: { type: "object" },
            name: "campaign-calendar"
          }
        ]
      }
    };
  }
  return undefined;
}
`;

// Exits on Content-Length framing so a framing regression fails at once instead of timing out.
const NEWLINE_JSON_STDBACKEND_SCRIPT = `${STDBACKEND_REPLIES}
let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  if (chunk.includes("Content-Length:")) {
    process.stderr.write("received content-length framing");
    process.exit(1);
  }
  buffer += chunk;
  for (;;) {
    const newlineIndex = buffer.indexOf("\\n");
    if (newlineIndex < 0) {
      return;
    }
    const line = buffer.slice(0, newlineIndex).trim();
    buffer = buffer.slice(newlineIndex + 1);
    if (!line) {
      continue;
    }
    const response = reply(JSON.parse(line));
    if (response) {
      process.stdout.write(JSON.stringify(response) + "\\n");
    }
  }
});
`;

const STALLS_AFTER_HANDSHAKE_STDBACKEND_SCRIPT = `${STDBACKEND_REPLIES}
process.stdin.setEncoding("utf8");
process.stdin.once("data", (chunk) => {
  process.stdout.write(JSON.stringify(reply(JSON.parse(chunk.split("\\n")[0]))) + "\\n");
});
`;

const LONG_ERROR_STDBACKEND_SCRIPT = `
let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  for (;;) {
    const newlineIndex = buffer.indexOf("\\n");
    if (newlineIndex < 0) {
      return;
    }
    const message = JSON.parse(buffer.slice(0, newlineIndex));
    buffer = buffer.slice(newlineIndex + 1);
    if (message.method === "initialize") {
      process.stdout.write(JSON.stringify({ error: { code: -32000, message: "x".repeat(1000) }, id: message.id, jsonrpc: "2.0" }) + "\\n");
    }
  }
});
`;

// Answers initialize after closing its own stdin, so the client's next write hits a closed pipe.
const CLOSES_STDIN_STDBACKEND_SCRIPT = `
import fs from "node:fs";
const chunk = Buffer.alloc(65536);
const length = fs.readSync(0, chunk);
const message = JSON.parse(chunk.subarray(0, length).toString("utf8").split("\\n")[0]);
fs.closeSync(0);
process.stdout.write(JSON.stringify({ id: message.id, jsonrpc: "2.0", result: {} }) + "\\n");
setInterval(() => {}, 1000);
`;

function jsonLineReader(child) {
  let stdout = "";
  const messages = [];
  const waiters = [];
  child.stdout.on("data", (chunk) => {
    stdout += chunk.toString("utf8");
    let newline = stdout.indexOf("\n");
    while (newline >= 0) {
      const line = stdout.slice(0, newline).trim();
      stdout = stdout.slice(newline + 1);
      if (line) {
        messages.push(JSON.parse(line));
      }
      newline = stdout.indexOf("\n");
    }
    flushWaiters();
  });

  function flushWaiters() {
    for (let index = waiters.length - 1; index >= 0; index -= 1) {
      const waiter = waiters[index];
      const messageIndex = messages.findIndex((message) => message.id === waiter.id);
      if (messageIndex >= 0) {
        const [message] = messages.splice(messageIndex, 1);
        clearTimeout(waiter.timer);
        waiters.splice(index, 1);
        waiter.resolve(message);
      }
    }
  }

  return {
    nextMessage(id, timeoutMs = 8000) {
      const existingIndex = messages.findIndex((message) => message.id === id);
      if (existingIndex >= 0) {
        const [message] = messages.splice(existingIndex, 1);
        return Promise.resolve(message);
      }
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          const index = waiters.findIndex((waiter) => waiter.id === id);
          if (index >= 0) {
            waiters.splice(index, 1);
          }
          reject(new Error(`Timed out waiting for JSON-RPC response ${id}.`));
        }, timeoutMs);
        waiters.push({ id, resolve, timer });
      });
    }
  };
}

function createMcpHttpServer(options = {}) {
  const serverName = options.serverName ?? "mcd-mcp";
  const tools = options.tools ?? [
    {
      description: "Get this month's McDonald's China campaign calendar, with current, past, and upcoming campaigns.",
      inputSchema: { type: "object" },
      name: "campaign-calendar"
    }
  ];
  return createServer(async (request, response) => {
    const payload = await readJsonBody(request);
    response.setHeader("content-type", "application/json");
    response.setHeader("mcp-session-id", "test-session");
    if (payload.method === "initialize") {
      response.end(JSON.stringify({
        id: payload.id,
        jsonrpc: "2.0",
        result: {
          capabilities: { tools: {} },
          protocolVersion: "2024-11-05",
          serverInfo: { name: serverName, version: "1.0.0" }
        }
      }));
      return;
    }
    if (payload.method === "notifications/initialized") {
      response.statusCode = 204;
      response.end();
      return;
    }
    if (payload.method === "tools/list") {
      response.end(JSON.stringify({
        id: payload.id,
        jsonrpc: "2.0",
        result: {
          tools
        }
      }));
      return;
    }
    response.end(JSON.stringify({ id: payload.id, jsonrpc: "2.0", result: {} }));
  });
}

// An SSE MCP backend that ends its stream after the first tools/call reply.
function createMcpSseServer(options = {}) {
  const state = { gets: 0, methods: [], streams: [] };
  let dropped = false;
  const results = {
    initialize: {
      capabilities: { tools: {} },
      protocolVersion: "2024-11-05",
      serverInfo: { name: "sse-mcp", version: "1.0.0" }
    },
    "tools/call": { content: [{ text: "ok", type: "text" }] },
    "tools/list": { tools: [{ description: "Echo the input back.", inputSchema: { type: "object" }, name: "echo" }] }
  };
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    if (request.method === "GET" && url.pathname === "/sse") {
      state.gets += 1;
      response.writeHead(200, { "content-type": "text/event-stream" });
      if (options.noEndpoint) {
        response.end();
        return;
      }
      response.write(`event: endpoint\ndata: /messages?session=${state.gets}\n\n`);
      state.streams.push(response);
      state.methods.push([]);
      return;
    }
    const payload = await readJsonBody(request);
    const session = Number(url.searchParams.get("session")) - 1;
    const stream = state.streams[session];
    state.methods[session]?.push(payload.method);
    if (options.dropDuringPost && payload.method === "tools/call" && !dropped) {
      dropped = true;
      stream.end();
      await new Promise((resolve) => setTimeout(resolve, 300));
      response.statusCode = 202;
      response.end();
      return;
    }
    response.statusCode = 202;
    response.end();
    const result = results[payload.method];
    if (!result || !stream || stream.writableEnded) {
      return;
    }
    stream.write(`event: message\ndata: ${JSON.stringify({ id: payload.id, jsonrpc: "2.0", result })}\n\n`);
    if (payload.method === "tools/call" && !dropped) {
      dropped = true;
      stream.end();
    }
  });
  return { server, state };
}

function createTaskAwareResolverServer() {
  return createServer(async (request, response) => {
    if (request.method === "GET" && request.url === "/v1/models") {
      response.setHeader("content-type", "application/json");
      response.end(JSON.stringify({ data: [], object: "list" }));
      return;
    }
    if (request.method === "POST" && request.url === "/v1/chat/completions") {
      const payload = await readJsonBody(request);
      const query = readResolverQuery(payload);
      const toolName = /weather/i.test(query)
        ? "mcp.multi_mcp.weather-forecast"
        : "mcp.multi_mcp.campaign-calendar";
      response.setHeader("content-type", "application/json");
      response.end(JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({
                summary: "ok",
                toolNames: [toolName]
              })
            }
          }
        ],
        id: "chatcmpl-test",
        object: "chat.completion"
      }));
      return;
    }
    response.statusCode = 404;
    response.end("not found");
  });
}

function createFixedResolverServer(toolNames) {
  return createServer(async (request, response) => {
    if (request.method === "GET" && request.url === "/v1/models") {
      response.setHeader("content-type", "application/json");
      response.end(JSON.stringify({ data: [], object: "list" }));
      return;
    }
    if (request.method === "POST" && request.url === "/v1/chat/completions") {
      response.setHeader("content-type", "application/json");
      response.end(JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({
                summary: "ok",
                toolNames
              })
            }
          }
        ],
        id: "chatcmpl-fixed-test",
        object: "chat.completion"
      }));
      return;
    }
    response.statusCode = 404;
    response.end("not found");
  });
}

function readResolverQuery(payload) {
  const messages = Array.isArray(payload.messages) ? payload.messages : [];
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (!message || message.role !== "user" || typeof message.content !== "string") {
      continue;
    }
    try {
      const parsed = JSON.parse(message.content);
      if (typeof parsed.query === "string") {
        return parsed.query;
      }
    } catch {
      return message.content;
    }
  }
  return "";
}

function createDelayedResolverServer() {
  return createServer(async (request, response) => {
    if (request.method === "GET" && request.url === "/v1/models") {
      response.setHeader("content-type", "application/json");
      response.end(JSON.stringify({ data: [], object: "list" }));
      return;
    }
    if (request.method === "POST" && request.url === "/v1/chat/completions") {
      await readJsonBody(request);
      response.setHeader("content-type", "application/json");
      response.end(JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({
                summary: "ok",
                toolNames: ["mcp.mcd_mcp.campaign-calendar"]
              })
            }
          }
        ],
        id: "chatcmpl-test",
        object: "chat.completion"
      }));
      return;
    }
    response.statusCode = 404;
    response.end("not found");
  });
}

async function readJsonBody(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk.toString("utf8");
  }
  return body.trim() ? JSON.parse(body) : {};
}

async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
}
