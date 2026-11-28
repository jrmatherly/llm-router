import assert from "node:assert/strict";
import { createServer } from "node:http";
import http2 from "node:http2";
import { createRequire } from "node:module";
import net from "node:net";
import path from "node:path";
import test from "node:test";
import tls from "node:tls";
import forge from "node-forge";
import { loadAppConfig } from "@llmr/core/config/config.ts";
import { replacePersistedAppConfig } from "@llmr/core/config/config-repository.ts";
import { fetchWithSystemProxy } from "@llmr/core/proxy/system-proxy-fetch.ts";

test("a request to an outside host goes through the configured upstream proxy", async (t) => {
  const seen = [];
  // One loopback server is both the proxy and, through a CONNECT tunnel back to itself, the outside host.
  const proxy = createServer((req, res) => {
    seen.push(`${req.method} ${req.headers.host} ${req.url}`);
    res.end(`via proxy ${req.headers.host}`);
  });
  proxy.on("connect", (req, client, head) => {
    seen.push(`CONNECT ${req.url}`);
    const tunnel = net.connect(proxy.address().port, "127.0.0.1", () => {
      client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      tunnel.write(head);
      tunnel.pipe(client);
      client.pipe(tunnel);
    });
    tunnel.on("error", () => client.destroy());
    client.on("error", () => tunnel.destroy());
  });
  await new Promise((resolve) => proxy.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => proxy.close(resolve)));
  proxy.unref();

  const config = await loadAppConfig();
  await replacePersistedAppConfig({
    ...config,
    proxy: { ...config.proxy, upstream: { custom: { password: "", port: proxy.address().port, server: "127.0.0.1", username: "" }, mode: "custom" } }
  });

  // A documentation address (RFC 5737). undici 8 names a hostname target in net.connect, and the test network guard refuses it.
  const response = await fetchWithSystemProxy("http://192.0.2.1/models");

  assert.equal(response.status, 200);
  assert.equal(await response.text(), "via proxy 192.0.2.1");
  assert.ok(seen.some((line) => line.includes("192.0.2.1")), seen.join("\n"));
});

test("an https request to an outside host tunnels through the proxy and stays on HTTP/1.1", async (t) => {
  const httpVersions = [];
  const target = http2.createSecureServer({ allowHTTP1: true, ...trustedTestCertificate(t) }, (req, res) => {
    httpVersions.push(req.httpVersion);
    res.end(`tls ${req.headers.host ?? req.headers[":authority"]} ${req.url}`);
  });
  await new Promise((resolve) => target.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => target.close(resolve)));
  target.unref();

  const seen = [];
  const proxy = createServer();
  proxy.on("connect", (req, client, head) => {
    seen.push(`CONNECT ${req.url}`);
    const tunnel = net.connect(target.address().port, "127.0.0.1", () => {
      client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      tunnel.write(head);
      tunnel.pipe(client);
      client.pipe(tunnel);
    });
    tunnel.on("error", () => client.destroy());
    client.on("error", () => tunnel.destroy());
  });
  await new Promise((resolve) => proxy.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => proxy.close(resolve)));
  proxy.unref();

  const config = await loadAppConfig();
  await replacePersistedAppConfig({
    ...config,
    proxy: { ...config.proxy, upstream: { custom: { password: "", port: proxy.address().port, server: "127.0.0.1", username: "" }, mode: "custom" } }
  });

  const response = await fetchWithSystemProxy("https://192.0.2.1/models");

  assert.equal(response.status, 200);
  assert.equal(await response.text(), "tls 192.0.2.1 /models");
  assert.deepEqual(seen, ["CONNECT 192.0.2.1:443"]);
  assert.deepEqual(httpVersions, ["1.1"]);
});

test("a direct request stays on HTTP/1.1 when the host offers HTTP/2", async (t) => {
  const httpVersions = [];
  const target = http2.createSecureServer({ allowHTTP1: true, ...trustedTestCertificate(t) }, (req, res) => {
    httpVersions.push(req.httpVersion);
    if (req.httpVersion === "1.1") res.setHeader("connection", "close");
    res.end("ok");
  });
  await new Promise((resolve) => target.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => target.close(resolve)));
  target.unref();
  await useNoUpstreamProxy(t);
  const inits = stubFetch(t);

  await fetchWithSystemProxy("https://192.0.2.1/models");
  assert.ok(inits[0]?.dispatcher, "no dispatcher was passed");

  // undici 8's own fetch, because Node 24's fetch never negotiates HTTP/2 whatever the dispatcher.
  const { Agent, fetch: undiciFetch } = createRequire(path.join(process.cwd(), "packages", "core", "package.json"))("undici");
  const url = `https://127.0.0.1:${target.address().port}/models`;
  await (await undiciFetch(url, { dispatcher: inits[0].dispatcher })).text();
  const unpinned = new Agent();
  t.after(() => unpinned.close());
  await (await undiciFetch(url, { dispatcher: unpinned })).text();

  assert.deepEqual(httpVersions, ["1.1", "2.0"]);
});

test("a direct request keeps the caller's dispatcher, and a non-http URL gets none", async (t) => {
  await useNoUpstreamProxy(t);
  const inits = stubFetch(t);
  const callerDispatcher = { caller: true };

  await fetchWithSystemProxy("https://192.0.2.1/models", { dispatcher: callerDispatcher, method: "POST" });
  await fetchWithSystemProxy("data:,hi");

  assert.equal(inits[0].dispatcher, callerDispatcher);
  assert.equal(inits[0].method, "POST");
  assert.equal(inits[1], undefined);
});

function trustedTestCertificate(t) {
  const keys = forge.pki.rsa.generateKeyPair(2048);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = "01";
  cert.validity.notBefore = new Date(Date.now() - 60_000);
  cert.validity.notAfter = new Date(Date.now() + 3_600_000);
  cert.setSubject([{ name: "commonName", value: "192.0.2.1" }]);
  cert.setIssuer([{ name: "commonName", value: "192.0.2.1" }]);
  cert.setExtensions([{ altNames: [{ ip: "192.0.2.1", type: 7 }, { ip: "127.0.0.1", type: 7 }], name: "subjectAltName" }]);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  const certPem = forge.pki.certificateToPem(cert);

  // Trust the self-signed certificate for this test only, with verification still on.
  const defaultCas = tls.getCACertificates("default");
  tls.setDefaultCACertificates([...defaultCas, certPem]);
  t.after(() => tls.setDefaultCACertificates(defaultCas));
  return { cert: certPem, key: forge.pki.privateKeyToPem(keys.privateKey) };
}

async function useNoUpstreamProxy(t) {
  const config = await loadAppConfig();
  await replacePersistedAppConfig({ ...config, proxy: { ...config.proxy, upstream: { ...config.proxy.upstream, mode: "none" } } });
  t.after(() => replacePersistedAppConfig(config));
}

function stubFetch(t) {
  const inits = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (_input, init) => {
    inits.push(init);
    return new Response("stub");
  };
  t.after(() => { globalThis.fetch = realFetch; });
  return inits;
}
