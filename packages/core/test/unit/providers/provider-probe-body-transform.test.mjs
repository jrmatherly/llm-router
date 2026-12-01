import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { probeGatewayProvider } from "@llmr/core/providers/probe.ts";

async function probeWith(t, request) {
  const bodies = [];
  const server = http.createServer((incoming, response) => {
    let body = "";
    incoming.on("data", (chunk) => {
      body += chunk;
    });
    incoming.on("end", () => {
      bodies.push(body);
      response.setHeader("content-type", "application/json");
      response.end(JSON.stringify({ content: [{ text: "ok", type: "text" }], id: "x", model: "m", role: "assistant", type: "message", usage: { input_tokens: 1, output_tokens: 1 } }));
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  await probeGatewayProvider({
    apiKey: "k",
    baseUrl: `http://127.0.0.1:${server.address().port}`,
    forceRefresh: true,
    mode: "connectivity",
    models: ["m"],
    protocols: ["anthropic_messages"],
    providerPlugins: [{ request }]
  });
  return bodies.map((body) => JSON.parse(body));
}

test("a provider plugin's body transform cannot write to every object's prototype", async (t) => {
  const objectToString = Object.prototype.toString;
  t.after(() => {
    delete Object.prototype.pollutedMerge;
    delete Object.prototype.pollutedSet;
    delete Object.prototype.pollutedCtor;
    delete Object.prototype.pollutedNested;
    Object.prototype.toString = objectToString;
  });

  await probeWith(t, { bodyMerge: JSON.parse('{"__proto__":{"pollutedMerge":"yes"}}') });
  await probeWith(t, {
    bodySet: { "__proto__.pollutedSet": "yes", "constructor.prototype.pollutedCtor": "yes", "metadata.__proto__.pollutedNested": "yes" }
  });
  await probeWith(t, { bodyRemove: ["metadata.__proto__.toString", "__proto__.toString"] });

  assert.equal({}.pollutedMerge, undefined);
  assert.equal({}.pollutedSet, undefined);
  assert.equal({}.pollutedCtor, undefined);
  assert.equal({}.pollutedNested, undefined);
  assert.equal(typeof {}.toString, "function");
});

test("a provider plugin's body transform still merges and sets ordinary fields", async (t) => {
  const bodies = await probeWith(t, { bodyMerge: { metadata: { tier: "pro" } }, bodySet: { "thinking.type": "enabled" } });

  assert.ok(bodies.length > 0);
  for (const body of bodies) {
    assert.equal(body.metadata.tier, "pro");
    assert.equal(body.thinking.type, "enabled");
  }
});
