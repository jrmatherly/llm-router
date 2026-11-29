import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";
import { CdpClient } from "@llmr/core/agents/cdp-client.ts";

// A text-only WebSocket server: enough of RFC 6455 to read masked frames of any length and send frames under 64 KiB.
async function cdpServer(t, onMessage) {
  const upgrades = [];
  const sockets = [];
  const connections = new Set();
  const server = createServer();
  server.on("connection", (connection) => connections.add(connection));
  server.on("upgrade", (request, socket) => {
    upgrades.push(request.headers);
    sockets.push(socket);
    const accept = createHash("sha1").update(`${request.headers["sec-websocket-key"]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64");
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    const sendText = (text) => {
      const payload = Buffer.from(text);
      assert.ok(payload.length < 65_536);
      const header = payload.length < 126 ? [0x81, payload.length] : [0x81, 126, payload.length >> 8, payload.length & 0xff];
      socket.write(Buffer.concat([Buffer.from(header), payload]));
    };
    const peer = { destroy: () => socket.destroy(), send: (value) => sendText(JSON.stringify(value)), sendText };
    socket.on("error", () => {});
    let buffered = Buffer.alloc(0);
    socket.on("data", (chunk) => {
      buffered = Buffer.concat([buffered, chunk]);
      while (buffered.length >= 6) {
        let length = buffered[1] & 0x7f;
        let maskStart = 2;
        if (length === 126) {
          length = buffered.readUInt16BE(2);
          maskStart = 4;
        } else if (length === 127) {
          if (buffered.length < 10) return;
          length = Number(buffered.readBigUInt64BE(2));
          maskStart = 10;
        }
        const end = maskStart + 4 + length;
        if (buffered.length < end) return;
        const opcode = buffered[0] & 0x0f;
        const mask = buffered.subarray(maskStart, maskStart + 4);
        const text = Buffer.from(buffered.subarray(maskStart + 4, end).map((byte, index) => byte ^ mask[index % 4])).toString("utf8");
        buffered = buffered.subarray(end);
        socket.emit("frame", opcode);
        if (opcode === 1) onMessage(JSON.parse(text), peer);
      }
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    for (const connection of connections) connection.destroy();
    server.close();
  });
  return { sockets, upgrades, url: `ws://127.0.0.1:${server.address().port}/devtools/page/1` };
}

test("a CDP command gets its result, a failed command its message, and an event reaches its handler", { timeout: 10_000 }, async (t) => {
  const received = [];
  const { upgrades, url } = await cdpServer(t, (message, peer) => {
    received.push(message);
    if (message.method === "Runtime.enable") {
      peer.send({ method: "Runtime.bindingCalled", params: { name: "llmr" } });
      peer.send({ id: message.id, result: { ok: true } });
    } else if (message.method === "Page.enable") {
      peer.send({ id: message.id, result: {} });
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
  await client.send("Page.enable");
  await assert.rejects(client.send("Nope.nope"), /no such method/);
  assert.deepEqual(received.map(({ id: _id, ...sent }) => sent), [{ method: "Runtime.enable", params: { a: 1 } }, { method: "Page.enable" }, { method: "Nope.nope" }]);
  assert.equal(upgrades.length, 1);
  assert.equal(upgrades[0].origin, undefined, "Chromium refuses a DevTools client that sends an Origin");
});

test("two CDP commands in flight each get their own answer", { timeout: 10_000 }, async (t) => {
  const held = [];
  const { url } = await cdpServer(t, (message, peer) => {
    held.push(message);
    if (held.length === 2) for (const command of held.reverse()) peer.send({ id: command.id, result: { method: command.method } });
  });
  const client = await CdpClient.connect(url, { label: "Test" });
  t.after(() => client.close());
  assert.deepEqual(await Promise.all([client.send("A.a"), client.send("B.b")]), [{ method: "A.a" }, { method: "B.b" }]);
});

test("a 70,000-character CDP command and a 300-byte event cross intact", { timeout: 10_000 }, async (t) => {
  const { url } = await cdpServer(t, (message, peer) => {
    peer.send({ method: "Runtime.bindingCalled", params: { payload: "y".repeat(300) } });
    peer.send({ id: message.id, result: { length: message.params.data.length } });
  });
  const client = await CdpClient.connect(url, { label: "Test" });
  t.after(() => client.close());
  const events = [];
  client.on("Runtime.bindingCalled", (params) => events.push(params.payload));
  assert.deepEqual(await client.send("Runtime.evaluate", { data: "x".repeat(70_000) }), { length: 70_000 });
  assert.deepEqual(events, ["y".repeat(300)]);
});

test("a CDP frame that is not JSON, or answers no command, is skipped", { timeout: 10_000 }, async (t) => {
  const { url } = await cdpServer(t, (message, peer) => {
    peer.sendText("not json");
    peer.send({ id: 999, result: {} });
    peer.send({ id: message.id, result: { ok: true } });
  });
  const client = await CdpClient.connect(url, { label: "Test" });
  t.after(() => client.close());
  assert.deepEqual(await client.send("Page.enable"), { ok: true });
});

test("waitForClose stays pending while the CDP socket is open, and close() ends the socket and settles it", { timeout: 10_000 }, async (t) => {
  const { sockets, url } = await cdpServer(t, (message, peer) => peer.send({ id: message.id, result: {} }));
  const client = await CdpClient.connect(url, { label: "Test" });
  let closed = false;
  const settled = client.waitForClose().then(() => {
    closed = true;
  });
  await client.send("Page.enable");
  await new Promise(setImmediate);
  assert.equal(closed, false);
  const closeFrame = once(sockets[0], "frame");
  client.close();
  assert.deepEqual(await closeFrame, [8]);
  await settled;
});

test("a CDP socket the app drops rejects the pending command and settles waitForClose", { timeout: 10_000 }, async (t) => {
  const { url } = await cdpServer(t, (_message, peer) => peer.destroy());
  const client = await CdpClient.connect(url, { label: "Test" });
  await assert.rejects(client.send("Page.enable"), /Test CDP WebSocket (closed|failed)\./);
  await client.waitForClose();
  await assert.rejects(client.send("Page.enable"), /Test CDP WebSocket is not open\./);
});

test("a CDP connect to a port nothing listens on fails with the app's label", { timeout: 10_000 }, async () => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  await assert.rejects(CdpClient.connect(`ws://127.0.0.1:${port}/`, { label: "Test" }), /Failed to connect to Test CDP WebSocket\./);
});

test("a CDP connect the app never answers times out and closes its socket", { timeout: 2_000 }, async (t) => {
  const connections = new Set();
  const server = createServer();
  server.on("connection", (connection) => connections.add(connection));
  const upgraded = new Promise((resolve) => {
    server.on("upgrade", (_request, socket) => {
      socket.on("error", () => {});
      socket.resume();
      resolve(socket);
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    for (const connection of connections) connection.destroy();
    server.close();
  });
  await assert.rejects(CdpClient.connect(`ws://127.0.0.1:${server.address().port}/`, { connectTimeoutMs: 200, label: "Test" }), /Timed out connecting to Test CDP WebSocket\./);
  const socket = await upgraded;
  if (!socket.readableEnded) await once(socket, "end");
});
