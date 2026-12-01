import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { detectProviderIcon } from "@llmr/core/providers/icons.ts";

const png = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");

function listen(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, "127.0.0.1", () => resolve({ port: server.address().port, server }));
  });
}

// The favicon service is always a candidate; it is not this test's subject and must not leave the machine.
function loopbackOnlyFetch(t) {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (input, init) => new URL(String(input)).hostname === "127.0.0.1" ? realFetch(input, init) : Promise.reject(new Error("offline"));
  t.after(() => {
    globalThis.fetch = realFetch;
  });
}

async function iconSite(iconHref, hopTo) {
  const hits = [];
  const site = await listen((request, response) => {
    hits.push(request.url);
    if (request.url === "/") {
      response.writeHead(200, { "content-type": "text/html" });
      response.end(`<html><head><link rel="icon" href="${iconHref(site.port)}"></head></html>`);
      return;
    }
    if (request.url === "/hop" && hopTo) {
      response.writeHead(302, { location: hopTo });
      response.end();
      return;
    }
    if (request.url === "/static/icon.png") {
      response.writeHead(200, { "content-type": "image/png" });
      response.end(png);
      return;
    }
    response.writeHead(404);
    response.end();
  });
  return { ...site, hits };
}

test("an icon link in a provider page cannot reach another address on this machine", async (t) => {
  loopbackOnlyFetch(t);
  const inner = await listen((request, response) => {
    inner.hits.push(request.url);
    response.writeHead(302, { location: "/" });
    response.end();
  });
  inner.hits = [];
  const site = await iconSite(() => `http://127.0.0.1:${inner.port}/internal-only`);
  const hopSite = await iconSite((port) => `http://127.0.0.1:${port}/hop`, `http://127.0.0.1:${inner.port}/via-redirect`);
  t.after(() => {
    for (const server of [inner.server, site.server, hopSite.server]) server.close();
  });

  await detectProviderIcon({ baseUrl: `http://127.0.0.1:${site.port}/v1`, force: true });
  await detectProviderIcon({ baseUrl: `http://127.0.0.1:${hopSite.port}/v1`, force: true });

  assert.deepEqual(inner.hits, []);
});

test("a local provider still gets the icon its own page names", async (t) => {
  loopbackOnlyFetch(t);
  const site = await iconSite((port) => `http://127.0.0.1:${port}/static/icon.png`);
  t.after(() => site.server.close());

  const result = await detectProviderIcon({ baseUrl: `http://127.0.0.1:${site.port}/v1`, force: true });

  assert.equal(result.sourceUrl, `http://127.0.0.1:${site.port}/static/icon.png`);
  assert.ok(result.cachedFile);
});

test("a local provider still gets an icon its page names with a fragment", async (t) => {
  loopbackOnlyFetch(t);
  const site = await iconSite(() => "/static/icon.png#v2");
  t.after(() => site.server.close());

  const result = await detectProviderIcon({ baseUrl: `http://127.0.0.1:${site.port}/v1`, force: true });

  assert.match(result.sourceUrl ?? "", /\/static\/icon\.png/);
  assert.ok(result.cachedFile);
});

test("a provider page whose own address redirects to another address on this machine gets no icon from there", async (t) => {
  loopbackOnlyFetch(t);
  const inner = await listen((request, response) => {
    inner.hits.push(request.url);
    response.writeHead(200, { "content-type": "text/html" });
    response.end("<html></html>");
  });
  inner.hits = [];
  const site = await listen((request, response) => {
    response.writeHead(request.url === "/" ? 302 : 404, request.url === "/" ? { location: `http://127.0.0.1:${inner.port}/` } : {});
    response.end();
  });
  t.after(() => {
    for (const server of [inner.server, site.server]) server.close();
  });

  await detectProviderIcon({ baseUrl: `http://127.0.0.1:${site.port}/v1`, force: true });

  assert.deepEqual(inner.hits, []);
});
