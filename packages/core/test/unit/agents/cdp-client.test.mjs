import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import { CdpClient } from "@llmr/core/agents/cdp-client.ts";

// A text-only WebSocket server: enough of RFC 6455 for one short JSON message each way.
async function cdpServer(t, onMessage) {
  const upgrades = [];
  const sockets = new Set();
  const server = createServer();
  server.on("upgrade", (request, socket) => {
    upgrades.push(request.headers);
    sockets.add(socket);
    const accept = createHash("sha1").update(`${request.headers["sec-websocket-key"]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64");
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    const send = (value) => {
      const payload = Buffer.from(JSON.stringify(value));
      assert.ok(payload.length < 126);
      socket.write(Buffer.concat([Buffer.from([0x81, payload.length]), payload]));
    };
    socket.on("error", () => {});
    socket.on("data", (frame) => {
      if ((frame[0] & 0x0f) !== 1) return;
      const length = frame[1] & 0x7f;
      assert.ok(length < 126);
      const mask = frame.subarray(2, 6);
      const text = Buffer.from(frame.subarray(6, 6 + length).map((byte, index) => byte ^ mask[index % 4])).toString("utf8");
      onMessage(JSON.parse(text), { destroy: () => socket.destroy(), send });
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    for (const socket of sockets) socket.destroy();
    server.close();
  });
  return { upgrades, url: `ws://127.0.0.1:${server.address().port}/devtools/page/1` };
}

test("a CDP command gets its result, a failed command its message, and an event reaches its handler", { timeout: 10_000 }, async (t) => {
  const { upgrades, url } = await cdpServer(t, (message, peer) => {
    if (message.method === "Runtime.enable") {
      peer.send({ method: "Runtime.bindingCalled", params: { name: "llmr" } });
      peer.send({ id: message.id, result: { ok: true } });
    } else {
      peer.send({ error: { code: -32601, message: "no such method" }, id: message.id });
    }
  });
  const client = await CdpClient.connect(url, { label: "Test" });
  t.after(() => client.close());
  const events = [];
  client.on("Runtime.bindingCalled", (params) => events.push(params));
  assert.deepEqual(await client.send("Runtime.enable", { a: 1 }), { ok: true });
  assert.deepEqual(events, [{ name: "llmr" }]);
  await assert.rejects(client.send("Nope.nope"), /no such method/);
  assert.equal(upgrades.length, 1);
  assert.equal(upgrades[0].origin, undefined, "Chromium refuses a DevTools client that sends an Origin");
});

test("a CDP socket the app drops rejects the pending command and settles waitForClose", { timeout: 10_000 }, async (t) => {
  const { url } = await cdpServer(t, (_message, peer) => peer.destroy());
  const client = await CdpClient.connect(url, { label: "Test" });
  await assert.rejects(client.send("Page.enable"), /Test CDP WebSocket (closed|failed)\./);
  await client.waitForClose();
  await assert.rejects(client.send("Page.enable"), /Test CDP WebSocket is not open\./);
});

test("a CDP connect to a port nothing listens on fails with the app's label", async () => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  await assert.rejects(CdpClient.connect(`ws://127.0.0.1:${port}/`, { label: "Test" }), /Failed to connect to Test CDP WebSocket\./);
});

test("a CDP connect the app never answers times out", async (t) => {
  const sockets = new Set();
  const server = createServer();
  server.on("upgrade", (_request, socket) => { sockets.add(socket); socket.on("error", () => {}); });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => { for (const socket of sockets) socket.destroy(); server.close(); });
  await assert.rejects(CdpClient.connect(`ws://127.0.0.1:${server.address().port}/`, { connectTimeoutMs: 50, label: "Test" }), /Timed out connecting to Test CDP WebSocket\./);
});
