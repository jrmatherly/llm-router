import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { fetchSameOriginOnly } from "@llmr/core/proxy/redirect-guard.ts";

async function serve(t, handler) {
  const hits = [];
  const server = http.createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
    });
    request.on("end", () => {
      hits.push({ body, headers: request.headers, method: request.method, url: request.url });
      handler(request, response);
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return { hits, origin: `http://127.0.0.1:${server.address().port}` };
}

const init = { body: "{\"a\":1}", headers: { "x-api-key": "secret" }, method: "POST" };

test("a redirect to another origin is refused and nothing is sent there", async (t) => {
  const canary = await serve(t, (_request, response) => response.end("ok"));
  for (const status of [301, 302, 303, 307, 308]) {
    const upstream = await serve(t, (_request, response) => {
      response.writeHead(status, { location: `${canary.origin}/v1/messages` });
      response.end();
    });
    await assert.rejects(fetchSameOriginOnly(fetch, `${upstream.origin}/v1/messages`, init), {
      message: `HTTP ${status} redirect to ${canary.origin} not followed. If that is the right address, set it as the URL.`,
    });
  }
  assert.deepEqual(canary.hits, []);
});

test("a 307 or 308 to the same origin is followed with the method, headers and body", async (t) => {
  for (const status of [307, 308]) {
    const upstream = await serve(t, (request, response) => {
      if (request.url === "/v1/messages") {
        response.writeHead(status, { location: "/v1/messages/" });
        response.end();
        return;
      }
      response.writeHead(200);
      response.end("second");
    });
    const response = await fetchSameOriginOnly(fetch, `${upstream.origin}/v1/messages`, init);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), "second");
    const second = upstream.hits[1];
    assert.equal(second.url, "/v1/messages/");
    assert.equal(second.method, "POST");
    assert.equal(second.headers["x-api-key"], "secret");
    assert.equal(second.body, "{\"a\":1}");
  }
});

test("a GET or HEAD follows any redirect status to the same origin, with its headers", async (t) => {
  for (const method of ["GET", "HEAD"]) {
    for (const status of [301, 302, 303, 307, 308]) {
      const upstream = await serve(t, (request, response) => {
        if (request.url === "/v1/models") {
          response.writeHead(status, { location: "/v1/models/" });
          response.end();
          return;
        }
        response.writeHead(200);
        response.end("second");
      });
      const response = await fetchSameOriginOnly(fetch, `${upstream.origin}/v1/models`, { headers: { "x-api-key": "secret" }, method });
      assert.equal(response.status, 200);
      assert.deepEqual(upstream.hits.map((hit) => [hit.method, hit.url, hit.headers["x-api-key"]]), [
        [method, "/v1/models", "secret"],
        [method, "/v1/models/", "secret"],
      ]);
    }
  }
});

test("a GET's redirect to another origin, or to an address with credentials, is refused", async (t) => {
  const canary = await serve(t, (_request, response) => response.end("ok"));
  for (const status of [301, 302, 303, 307, 308]) {
    const upstream = await serve(t, (_request, response) => {
      response.writeHead(status, { location: `${canary.origin}/v1/models` });
      response.end();
    });
    await assert.rejects(fetchSameOriginOnly(fetch, `${upstream.origin}/v1/models`, { headers: { "x-api-key": "secret" } }), {
      message: `HTTP ${status} redirect to ${canary.origin} not followed. If that is the right address, set it as the URL.`,
    });
  }
  assert.deepEqual(canary.hits, []);

  const upstream = await serve(t, (request, response) => {
    response.writeHead(301, { location: `http://user:pass@${request.headers.host}/v1/models/` });
    response.end();
  });
  await assert.rejects(fetchSameOriginOnly(fetch, `${upstream.origin}/v1/models`, { headers: { "x-api-key": "secret" } }), {
    message: "HTTP 301 redirect to another address not followed. If that is the right address, set it as the URL.",
  });
  assert.equal(upstream.hits.length, 1);
});

test("a GET's fourth same-origin hop is refused", async (t) => {
  const upstream = await serve(t, (_request, response) => {
    response.writeHead(301, { location: "/again" });
    response.end();
  });
  await assert.rejects(fetchSameOriginOnly(fetch, `${upstream.origin}/start`), /HTTP 301 redirect to .*\/again not followed/);
  assert.equal(upstream.hits.length, 4);
});

test("a POST's 301, 302 or 303 to the same origin is refused and the message names the path", async (t) => {
  for (const status of [301, 302, 303]) {
    const upstream = await serve(t, (_request, response) => {
      response.writeHead(status, { location: "/v1/other?x=1" });
      response.end();
    });
    await assert.rejects(
      fetchSameOriginOnly(fetch, `${upstream.origin}/v1/messages`, init),
      /redirect to http:\/\/127\.0\.0\.1:\d+\/v1\/other not followed/,
    );
    assert.equal(upstream.hits.length, 1);
  }
});

test("a fourth same-origin hop is refused", async (t) => {
  const upstream = await serve(t, (_request, response) => {
    response.writeHead(307, { location: "/again" });
    response.end();
  });
  await assert.rejects(fetchSameOriginOnly(fetch, `${upstream.origin}/start`, init), /HTTP 307 redirect to .*\/again not followed/);
  assert.equal(upstream.hits.length, 4);
});

test("the refusal names no path or query of another origin", async (t) => {
  const canary = await serve(t, (_request, response) => response.end("ok"));
  const upstream = await serve(t, (_request, response) => {
    response.writeHead(307, { location: `${canary.origin}/signed?token=abc` });
    response.end();
  });
  const error = await fetchSameOriginOnly(fetch, `${upstream.origin}/v1`, init).then(
    () => undefined,
    (caught) => caught,
  );
  assert.ok(error instanceof Error);
  assert.doesNotMatch(error.message, /token=abc|\/signed/);
  assert.deepEqual(canary.hits, []);
});

test("a redirect to an address that is not http or https is refused as another address", async (t) => {
  for (const location of ["file:///etc/passwd", "data:text/plain,hi"]) {
    const upstream = await serve(t, (_request, response) => {
      response.writeHead(307, { location });
      response.end();
    });
    await assert.rejects(fetchSameOriginOnly(fetch, `${upstream.origin}/v1`, init), {
      message: "HTTP 307 redirect to another address not followed. If that is the right address, set it as the URL.",
    });
  }
});

test("a 3xx without a Location is returned as it is", async (t) => {
  const upstream = await serve(t, (_request, response) => {
    response.writeHead(304);
    response.end();
  });
  const response = await fetchSameOriginOnly(fetch, `${upstream.origin}/v1`, { headers: { "x-api-key": "secret" } });
  assert.equal(response.status, 304);
});
