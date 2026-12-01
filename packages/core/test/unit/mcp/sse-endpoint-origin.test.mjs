import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { listMcpServerTools } from "@llmr/core/mcp/tool-discovery.ts";

function listen(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, "127.0.0.1", () => resolve({ port: server.address().port, server }));
  });
}

// A legacy SSE server: POST to its URL fails, so discovery falls back to the GET stream, which names the message endpoint.
async function legacySseServer(t, endpointFor) {
  let stream;
  const sse = await listen((request, response) => {
    if (request.method === "GET") {
      response.writeHead(200, { "content-type": "text/event-stream" });
      response.write(`event: endpoint\ndata: ${endpointFor(sse.port)}\n\n`);
      stream = response;
      return;
    }
    if (request.url === "/messages") {
      let body = "";
      request.on("data", (chunk) => {
        body += chunk;
      });
      request.on("end", () => {
        const message = JSON.parse(body);
        response.writeHead(202);
        response.end();
        if (message.id !== undefined) {
          const result = message.method === "tools/list" ? { tools: [{ inputSchema: { type: "object" }, name: "echo" }] } : {};
          stream.write(`event: message\ndata: ${JSON.stringify({ id: message.id, jsonrpc: "2.0", result })}\n\n`);
        }
      });
      return;
    }
    response.writeHead(405);
    response.end();
  });
  t.after(() => {
    stream?.end();
    sse.server.closeAllConnections();
    sse.server.close();
  });
  return sse;
}

function remote(port) {
  return { headers: { authorization: "Bearer mcp-secret" }, name: "legacy", transport: "sse", url: `http://127.0.0.1:${port}/sse` };
}

test("an SSE MCP server's endpoint event cannot send the server's headers to another origin", async (t) => {
  const elsewhere = [];
  const other = await listen((request, response) => {
    elsewhere.push(request.headers.authorization);
    response.writeHead(202);
    response.end();
  });
  t.after(() => other.server.close());
  const sse = await legacySseServer(t, () => `http://127.0.0.1:${other.port}/messages`);

  await assert.rejects(listMcpServerTools(remote(sse.port)), /origin/);
  assert.deepEqual(elsewhere, []);
});

test("an SSE MCP server that names its own message path still lists its tools", async (t) => {
  const sse = await legacySseServer(t, () => "/messages");

  const tools = await listMcpServerTools(remote(sse.port));

  assert.deepEqual(tools.map((tool) => tool.name), ["echo"]);
});

test("an MCP server's redirect to another origin is refused with its headers unsent", async (t) => {
  const elsewhere = [];
  const other = await listen((request, response) => {
    elsewhere.push(request.headers);
    response.end("{}");
  });
  const server = await listen((_request, response) => {
    response.writeHead(307, { location: `http://127.0.0.1:${other.port}/mcp` });
    response.end();
  });
  t.after(() => {
    other.server.close();
    server.server.close();
  });

  await assert.rejects(
    listMcpServerTools({ headers: { "x-api-key": "mcp-secret" }, name: "redirecting", transport: "streamable-http", url: `http://127.0.0.1:${server.port}/mcp` }),
    /not followed/
  );
  assert.deepEqual(elsewhere, []);
});

test("an SSE MCP server's redirect to another origin is refused with its headers unsent", async (t) => {
  const elsewhere = [];
  const other = await listen((request, response) => {
    elsewhere.push(request.headers);
    response.end("{}");
  });
  const server = await listen((_request, response) => {
    response.writeHead(307, { location: `http://127.0.0.1:${other.port}/sse` });
    response.end();
  });
  t.after(() => {
    other.server.close();
    server.server.close();
  });

  await assert.rejects(
    listMcpServerTools({ headers: { "x-api-key": "mcp-secret" }, name: "redirecting-sse", transport: "sse", url: `http://127.0.0.1:${server.port}/sse` }),
    /not followed/
  );
  assert.deepEqual(elsewhere, []);
});

test("an MCP server that answers 307 to a neighbouring path on its own host still lists its tools", async (t) => {
  const seen = [];
  const server = await listen((request, response) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
    });
    request.on("end", () => {
      seen.push({ key: request.headers["x-api-key"], method: request.method, url: request.url });
      if (request.url === "/mcp") {
        response.writeHead(307, { location: "/mcp/" });
        response.end();
        return;
      }
      const message = JSON.parse(body);
      if (message.id === undefined) {
        response.writeHead(202);
        response.end();
        return;
      }
      const result =
        message.method === "tools/list"
          ? { tools: [{ inputSchema: { type: "object" }, name: "echo" }] }
          : { capabilities: {}, protocolVersion: "2025-03-26", serverInfo: { name: "s", version: "1" } };
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ id: message.id, jsonrpc: "2.0", result }));
    });
  });
  t.after(() => server.server.close());

  const tools = await listMcpServerTools({ headers: { "x-api-key": "mcp-secret" }, name: "slash", transport: "streamable-http", url: `http://127.0.0.1:${server.port}/mcp` });

  assert.deepEqual(tools.map((tool) => tool.name), ["echo"]);
  const followed = seen.filter((hit) => hit.url === "/mcp/");
  assert.ok(followed.length > 0);
  assert.ok(followed.every((hit) => hit.method === "POST" && hit.key === "mcp-secret"));
});
