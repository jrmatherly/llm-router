import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import * as yaml from "js-yaml";
import { defaults as initDefaults, recordUrl, required as initRequired, main as runInit, supervisorUid } from "../../docker/claude-apps-gateway/deploy/init.mjs";

const folder = "docker/claude-apps-gateway/deploy";
const read = (file) => readFileSync(file, "utf8");
const dockerfile = read(`${folder}/Dockerfile`);
const stages = () => {
  const [head, fetch, last, ...rest] = dockerfile.split(/^(?=FROM )/m);
  assert.equal(rest.length, 0);
  return { fetch, head, last };
};
const guide = read("docs/src/content/docs/en/guides/claude-apps-gateway.md");

test("the fetch stage's base is the root image's NODE_IMAGE, digest included", () => {
  const nodeImage = read("Dockerfile").match(/^ARG NODE_IMAGE=(\S+)$/m)[1];
  assert.match(nodeImage, /@sha256:[0-9a-f]{64}$/);
  assert.equal(stages().fetch.split("\n")[0], `FROM ${nodeImage} AS fetch`);
});

test("CLAUDE_VERSION and LLMR_IMAGE have no default, and an empty or unset CLAUDE_VERSION fails with a message", () => {
  const { fetch, head } = stages();
  assert.match(head, /^ARG LLMR_IMAGE$/m);
  assert.match(fetch, /^ARG CLAUDE_VERSION$/m);
  assert.doesNotMatch(dockerfile, /ARG (CLAUDE_VERSION|LLMR_IMAGE)=/);
  assert.match(fetch, /\[ -n "\$\{CLAUDE_VERSION:-\}" \] \|\| fail "set the build argument CLAUDE_VERSION/);
});

test("the key is pinned by its primary fingerprint, fetched at build, and no key file is in the folder", () => {
  const fetch = stages().fetch;
  assert.match(fetch, /^ARG CLAUDE_KEY_FINGERPRINT=31DDDE24DDFAB679F42D7BD2BAA929FF1A7ECACE$/m);
  assert.match(fetch, /curl -fsSL "\$key" -o key\.asc \|\| fail/);
  assert.match(fetch, /\$1 == "pub" \{ primary = 1; next \} \$1 == "fpr" && primary \{ print \$10 \}/);
  assert.match(fetch, /grep -qx "\$CLAUDE_KEY_FINGERPRINT" \|\| fail "the key at \$key is not \$CLAUDE_KEY_FINGERPRINT/);
  assert.deepEqual(readdirSync(folder).sort(), [".dockerignore", ".env.example", "Dockerfile", "compose.yaml", "init.mjs"]);
});

test("the manifest's detached signature must verify as a good signature made by the pinned key", () => {
  const fetch = stages().fetch;
  const detached = fetch.indexOf("--list-packets manifest.json.sig");
  const verify = fetch.indexOf("--verify manifest.json.sig manifest.json");
  assert.ok(detached > 0 && verify > detached);
  assert.match(fetch, /curl -fsSL "\$base\/manifest\.json\.sig" -o manifest\.json\.sig \|\| fail/);
  assert.match(fetch, /grep '\^:' \| grep -qv '\^:signature packet:' && fail "manifest\.json\.sig is not a detached signature/);
  assert.match(fetch, /gpg --batch --status-fd 1 --verify manifest\.json\.sig manifest\.json > verify\.txt 2>\/dev\/null \|\| fail "the manifest of \$CLAUDE_VERSION is not signed by/);
  assert.match(fetch, /grep -q "\^\\\[GNUPG:\\\] VALIDSIG \$CLAUDE_KEY_FINGERPRINT " verify\.txt \|\| fail "the manifest of \$CLAUDE_VERSION is not signed by/);
  assert.match(fetch, /grep -q "\^\\\[GNUPG:\\\] GOODSIG " verify\.txt \|\| fail "the signature on the manifest of \$CLAUDE_VERSION has expired, or its key is revoked"/);
});

test("the manifest's version must be the pin, and the binary must match its checksum and say the pin", () => {
  const fetch = stages().fetch;
  assert.match(fetch, /\[ "\$version" = "\$CLAUDE_VERSION" \] \|\| fail "the manifest is for/);
  assert.match(fetch, /\/\^\[0-9a-f\]\{64\}\$\//);
  assert.match(fetch, /\|\| fail "the manifest of \$CLAUDE_VERSION has no build for \$platform"/);
  assert.match(fetch, /sha256sum -c --status \|\| fail "the binary's sha256/);
  assert.match(fetch, /case "\$v" in "\$CLAUDE_VERSION "\*\) ;; \*\) fail "the binary says it is/);
});

test("TARGETARCH is declared in the fetch stage and maps amd64 and arm64, and anything else fails", () => {
  const fetch = stages().fetch;
  assert.match(fetch, /^ARG TARGETARCH$/m);
  assert.match(fetch, /case "\$\{TARGETARCH:-\}" in amd64\) platform=linux-x64 ;; arm64\) platform=linux-arm64 ;; \*\) fail "there is no claude build for the platform/);
});

test("every refusal and every download prints its own message", () => {
  const fetch = stages().fetch;
  assert.match(fetch, /^\s+fail\(\) \{ echo "claude: \$\*" >&2; exit 1; \}; \\$/m);
  const messages = [...fetch.matchAll(/fail "([^"]*)/g)].map((match) => match[1]);
  assert.equal(new Set(messages).size, messages.length);
  for (const refusal of [/is not \$CLAUDE_KEY_FINGERPRINT/, /not a detached signature/, /is not signed by/, /expired, or its key is revoked/, /the manifest is for/, /no claude build for the platform/, /has no build for/, /sha256/, /the binary says it is/]) {
    assert.ok(messages.some((message) => refusal.test(message)), String(refusal));
  }
  const curls = fetch.split(/; \\\n/).filter((line) => line.includes("curl -fsSL"));
  assert.equal(curls.length, 4);
  for (const line of curls) assert.match(line, /curl -fsSL [^|]+ \|\| fail "/);
});

test("the image names no installer and no moving tag", () => {
  assert.doesNotMatch(dockerfile, /install\.sh|claude\.ai\/install|latest/);
  assert.match(dockerfile, /https:\/\/code\.claude\.com\/docs\/en\/setup#binary-integrity-and-code-signing/);
});

test("the last stage installs nothing and copies the binary alone from the fetch stage", () => {
  const { fetch, last } = stages();
  assert.match(fetch, /GNUPGHOME=\/fetch\/gnupg/);
  assert.doesNotMatch(last, /apt|npm|curl|gpg|GNUPGHOME/);
  assert.deepEqual([...last.matchAll(/^COPY .*$/gm)].map((match) => match[0]), ["COPY --from=fetch /fetch/claude /usr/local/bin/claude"]);
});

test("the last stage is LLM Router's image run as the supervisor's own user, with /state its own", () => {
  const last = stages().last;
  assert.equal(last.split("\n")[0], "FROM ${LLMR_IMAGE}");
  assert.match(last, /useradd --uid 10002 --gid 10002 --home-dir \/home\/supervisor /);
  assert.doesNotMatch(last, /--home-dir \/state/);
  assert.match(last, /mkdir -p \/state && chown supervisor:supervisor \/state/);
  assert.match(last, /^HEALTHCHECK NONE$/m);
  const lines = last.trim().split("\n");
  assert.equal(lines.at(-1), 'ENTRYPOINT ["node", "/app/packages/core/dist/main/apps-gateway-supervisor.js"]');
  assert.equal(lines.filter((line) => line.startsWith("USER ")).at(-1), "USER supervisor");
});

test("the Dockerfile is the one its live box and attack review ran", () => {
  const sha256 = createHash("sha256").update(dockerfile).digest("hex");
  assert.equal(sha256, "642ed4f8b80a7b07b363a35d611d9455966cbe9d957e47c6bfe2a47f85824b5c", "The Dockerfile changed. Fragment checks miss a weakened check, so rerun PR 1's live box in the phase 7 plan, then update this hash.");
});

test("the build sends nothing of the folder", () => {
  assert.equal(read(`${folder}/.dockerignore`), "*\n");
});

test("the guide's one dockerfile block is the shipped Dockerfile, and it names no installer", () => {
  const blocks = [...guide.matchAll(/^```dockerfile\n([\s\S]*?)^```$/gm)].map((match) => match[1]);
  assert.deepEqual(blocks, [dockerfile]);
  assert.ok(!guide.includes("install.sh"), "the guide names install.sh");
});

test("the guide's Compose block is cut from the shipped compose.yaml: every value it shows is the file's", () => {
  const blocks = [...guide.matchAll(/^```yaml\n(services:\n[\s\S]*?)^```$/gm)].map((match) => yaml.load(match[1]));
  assert.equal(blocks.length, 1);
  const shipped = yaml.load(read(`${folder}/compose.yaml`));
  const within = (shown, file, at) => {
    if (shown === null || typeof shown !== "object") return assert.deepEqual(shown, file, at);
    if (Array.isArray(shown)) return assert.deepEqual(shown, file, at);
    for (const [key, value] of Object.entries(shown)) within(value, file?.[key], `${at}.${key}`);
  };
  within(blocks[0], shipped, "compose");
  assert.deepEqual(blocks[0].services.gateway.build, shipped.services.gateway.build);
});

test("no workflow builds the gateway image or fetches claude", () => {
  const workflows = ".github/workflows";
  for (const name of readdirSync(workflows)) {
    assert.doesNotMatch(read(path.join(workflows, name)), /claude-apps-gateway\/deploy|downloads\.claude\.ai/, name);
  }
});

// init.mjs, against a fake LLM Router on loopback: its web RPC and its supervisor API.

const initEnv = {
  GATEWAY_ADMIN_GROUP: "gateway-admins",
  GATEWAY_PUBLIC_URL: "https://gateway.example.com",
  GATEWAY_UPSTREAM_KEY: "upstream-key-value-1234",
  LLMR_WEB_AUTH_TOKEN: "web-token-value-5678",
  OIDC_CLIENT_ID: "llmr-gateway",
  OIDC_ISSUER: "https://idp.example.com"
};
const minted = "llmr-sup-minted-token-9012";
const record = { id: "gw-1", mode: "remote", name: "Compose", url: "http://gateway:8080" };
const ownKey = (key) => ({ createdAt: "x", id: "apps-gateway-compose-upstream", key, trustedForwarder: true });

async function fakeLlmr(t, { apiKeys = [], dropOnSave = false, gateways = [], poll = 409, problems, raw, supervisors = [], versions = [], versionsRefusal } = {}) {
  const calls = [];
  const store = { apiKeys, gateways, supervisors, versions };
  const handlers = {
    addAppsGateway: ({ name, url }) => {
      store.gateways = [...store.gateways, { id: "gw-1", mode: "remote", name, url }];
      return store.gateways;
    },
    addAppsGatewaySupervisor: ({ name }) => {
      store.supervisors = [...store.supervisors, { name }];
      return { supervisor: { name }, token: minted };
    },
    createAppsGatewayRemoteConfig: () => {
      if (problems) return { problems };
      store.versions = [{ number: 1, state: "active" }];
      return { version: { number: 1 } };
    },
    getAppsGatewaySupervisors: () => ({ supervisors: store.supervisors }),
    getAppsGatewayVersions: () => {
      if (versionsRefusal) throw new Error(versionsRefusal);
      if (store.versions.length === 0) throw new Error("This gateway has no config in LLM Router yet.");
      return { versions: store.versions };
    },
    getConfig: () => ({ APIKEYS: store.apiKeys, appsGateways: store.gateways }),
    saveApiKeys: (next) => {
      store.apiKeys = dropOnSave ? next.filter(({ id }) => id !== "apps-gateway-compose-upstream") : next;
      return { config: { APIKEYS: store.apiKeys } };
    }
  };
  const server = createServer((request, response) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      const body = Buffer.concat(chunks).toString("utf8");
      const send = (status, value) => {
        response.writeHead(status, { "content-type": "application/json" });
        response.end(JSON.stringify(value));
      };
      if (request.url === "/apps-gateway/supervisor/v1/poll") {
        calls.push({ authorization: request.headers.authorization, body, method: "poll" });
        return send(poll, { error: poll === 409 ? "The body is not a supervisor's report." : "The store could not be read." });
      }
      if (raw) {
        response.writeHead(raw.status, { "content-type": "text/html" });
        return response.end(raw.body);
      }
      const { args, method } = JSON.parse(body);
      calls.push({ args, auth: request.headers["x-llmr-web-auth"], method });
      try {
        send(200, { ok: true, value: handlers[method](...args) });
      } catch (error) {
        send(500, { error: { message: error.message }, ok: false });
      }
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => {
    server.close(() => resolve());
    server.closeAllConnections();
  }));
  const url = `http://127.0.0.1:${server.address().port}`;
  return { calls, methods: () => calls.map(({ method }) => method), store, url };
}

function initRun(t, llmr, { env = initEnv, supervisorApiUrl = llmr.url, token } = {}) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "apps-gateway-init-"));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  const tokenFile = path.join(dir, "supervisor.token");
  if (token !== undefined) writeFileSync(tokenFile, `${token}\n`, { mode: 0o400 });
  const chowned = [];
  const printed = [];
  t.mock.method(console, "log", (line) => printed.push(String(line)));
  t.mock.method(console, "error", (line) => printed.push(String(line)));
  const options = { chown: (...args) => chowned.push(args), llmrUrl: llmr.url, supervisorApiUrl, tokenFile };
  return { chowned, printed, run: () => runInit(env, options), tokenFile };
}

const noSecretPrinted = (printed) => {
  const said = printed.join("\n");
  for (const secret of [initEnv.LLMR_WEB_AUTH_TOKEN, initEnv.GATEWAY_UPSTREAM_KEY, minted, "the-old-token"]) {
    assert.ok(!said.includes(secret), "a secret was printed");
  }
};

test("init on a fresh store saves the upstream key, makes the record, its config and its first supervisor, and writes the token as the supervisor's", async (t) => {
  const llmr = await fakeLlmr(t);
  const init = initRun(t, llmr);
  assert.equal(await init.run(), 0);
  assert.deepEqual(llmr.methods(), ["getConfig", "saveApiKeys", "addAppsGateway", "getAppsGatewayVersions", "createAppsGatewayRemoteConfig", "getAppsGatewaySupervisors", "addAppsGatewaySupervisor"]);
  assert.ok(llmr.calls.every(({ auth }) => auth === initEnv.LLMR_WEB_AUTH_TOKEN));
  const [saved, base] = llmr.calls[1].args;
  assert.deepEqual(base, []);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].key, initEnv.GATEWAY_UPSTREAM_KEY);
  assert.equal(saved[0].trustedForwarder, true);
  assert.deepEqual(llmr.calls[2].args, [{ name: "Compose", url: "http://gateway:8080" }]);
  assert.equal(readFileSync(init.tokenFile, "utf8"), `${minted}\n`);
  assert.equal(statSync(init.tokenFile).mode & 0o777, 0o400);
  assert.deepEqual(init.chowned, [[`${init.tokenFile}.partial`, supervisorUid, supervisorUid], [`${init.tokenFile}.partial`, supervisorUid, supervisorUid]]);
  assert.deepEqual(readdirSync(path.dirname(init.tokenFile)), ["supervisor.token"]);
  noSecretPrinted(init.printed);
});

test("init's supervisor uid is the Dockerfile's supervisor user", () => {
  assert.match(dockerfile, new RegExp(`useradd --uid ${supervisorUid} --gid ${supervisorUid} `));
});

test("init sends the config the Compose shape needs: listen on 0.0.0.0:8080, the four secret names and LLM Router as the upstream at its service name", async (t) => {
  const llmr = await fakeLlmr(t);
  await initRun(t, llmr).run();
  const [request] = llmr.calls.find(({ method }) => method === "createAppsGatewayRemoteConfig").args;
  assert.equal(request.gatewayId, "gw-1");
  assert.deepEqual(request.fields.listen, { host: "0.0.0.0", port: 8080 });
  assert.equal(request.fields.publicUrl, initEnv.GATEWAY_PUBLIC_URL);
  assert.deepEqual(request.fields.adminGroups, [initEnv.GATEWAY_ADMIN_GROUP]);
  assert.deepEqual(request.fields.oidc, { allowedEmailDomains: [], allowedGroups: [], clientId: initEnv.OIDC_CLIENT_ID, issuer: initEnv.OIDC_ISSUER });
  assert.deepEqual(request.names, { clientSecret: "GATEWAY_SECRET_CLIENT_SECRET", jwtSecret: "GATEWAY_SECRET_JWT", postgresUrl: "GATEWAY_SECRET_PG", upstreamApiKey: "GATEWAY_SECRET_UPSTREAM" });
  assert.deepEqual(request.upstream, { baseUrl: "http://llmr:8080", kind: "llmr-at" });
  assert.deepEqual(llmr.calls.find(({ method }) => method === "addAppsGatewaySupervisor").args, [{ gatewayId: "gw-1", name: "gateway-1" }]);
});

test("the upstream key is settled on every run: an unchanged key is not saved again, and a changed one replaces init's own row and keeps the others", async (t) => {
  const other = { createdAt: "2026-01-01T00:00:00.000Z", id: "mine", key: "someone-elses" };
  const same = await fakeLlmr(t, { apiKeys: [other, ownKey(initEnv.GATEWAY_UPSTREAM_KEY)] });
  await initRun(t, same).run();
  assert.ok(!same.methods().includes("saveApiKeys"));

  const old = ownKey("old-key");
  const changed = await fakeLlmr(t, { apiKeys: [other, old] });
  await initRun(t, changed).run();
  const [saved, base] = changed.calls.find(({ method }) => method === "saveApiKeys").args;
  assert.deepEqual(base, [other, old]);
  assert.deepEqual(saved.map(({ id, key }) => [id, key]), [["mine", "someone-elses"], ["apps-gateway-compose-upstream", initEnv.GATEWAY_UPSTREAM_KEY]]);
});

test("a token LLM Router knows: the key is settled, then nothing is made or written", async (t) => {
  const llmr = await fakeLlmr(t, { apiKeys: [{ createdAt: "x", id: "k", key: "old" }], poll: 409 });
  const init = initRun(t, llmr, { token: "the-old-token" });
  assert.equal(await init.run(), 0);
  assert.deepEqual(llmr.methods(), ["getConfig", "saveApiKeys", "poll"]);
  const poll = llmr.calls.at(-1);
  assert.equal(poll.authorization, "Bearer the-old-token");
  assert.equal(poll.body, "{}");
  assert.equal(readFileSync(init.tokenFile, "utf8"), "the-old-token\n");
  assert.ok(init.printed.includes("Nothing to do."));
  assert.deepEqual(init.chowned, [[init.tokenFile, supervisorUid, supervisorUid]]);
  noSecretPrinted(init.printed);
});

test("a token LLM Router refuses while its gateway is listed was revoked: exit 1, nothing made, and the page named as the way out", async (t) => {
  const llmr = await fakeLlmr(t, { gateways: [record], poll: 401 });
  const init = initRun(t, llmr, { token: "the-old-token" });
  assert.equal(await init.run(), 1);
  assert.deepEqual(llmr.methods(), ["getConfig", "saveApiKeys", "poll"]);
  assert.equal(readFileSync(init.tokenFile, "utf8"), "the-old-token\n");
  const said = init.printed.join("\n");
  assert.match(said, /revoked on the Apps gateway page/);
  assert.doesNotMatch(said, /remove this project/);
  noSecretPrinted(init.printed);
});

test("no token file and a supervisor already on the record exits 1 with the page's way out, and writes nothing", async (t) => {
  const llmr = await fakeLlmr(t, { gateways: [record], supervisors: [{ name: "gateway-1" }], versions: [{ number: 1 }] });
  const init = initRun(t, llmr);
  assert.equal(await init.run(), 1);
  assert.ok(!llmr.methods().includes("addAppsGatewaySupervisor"));
  assert.ok(!existsSync(init.tokenFile));
  assert.ok(init.printed.some((line) => line.startsWith("The token of supervisor gateway-1 was shown once and is gone. Remove the gateway on the Apps gateway page")));
});

test("a run that died halfway is finished: a record with no config, and a record with a config and no supervisor", async (t) => {
  const noConfig = await fakeLlmr(t, { apiKeys: [ownKey(initEnv.GATEWAY_UPSTREAM_KEY)], gateways: [record] });
  assert.equal(await initRun(t, noConfig).run(), 0);
  assert.deepEqual(noConfig.methods(), ["getConfig", "getAppsGatewayVersions", "createAppsGatewayRemoteConfig", "getAppsGatewaySupervisors", "addAppsGatewaySupervisor"]);

  const noSupervisor = await fakeLlmr(t, { apiKeys: noConfig.store.apiKeys, gateways: [record], versions: [{ number: 1 }] });
  const init = initRun(t, noSupervisor);
  assert.equal(await init.run(), 0);
  assert.deepEqual(noSupervisor.methods(), ["getConfig", "getAppsGatewayVersions", "getAppsGatewaySupervisors", "addAppsGatewaySupervisor"]);
  assert.equal(readFileSync(init.tokenFile, "utf8"), `${minted}\n`);
});

test("a create that answers problems prints each on its own line and exits 1", async (t) => {
  const llmr = await fakeLlmr(t, { problems: ["The issuer must be https.", "The admin group is empty."] });
  const init = initRun(t, llmr);
  assert.equal(await init.run(), 1);
  assert.ok(init.printed.includes("The issuer must be https."));
  assert.ok(init.printed.includes("The admin group is empty."));
  assert.ok(!llmr.methods().includes("addAppsGatewaySupervisor"));
});

test("a token check with no answer exits 1 with the address it asked, and writes nothing", async (t) => {
  const llmr = await fakeLlmr(t);
  const unanswered = "http://127.0.0.1:9";
  const init = initRun(t, llmr, { supervisorApiUrl: unanswered, token: "the-old-token" });
  assert.equal(await init.run(), 1);
  assert.ok(init.printed.some((line) => line.includes(unanswered)));
  assert.equal(readFileSync(init.tokenFile, "utf8"), "the-old-token\n");
});

test("a required variable that is missing exits 1 with its name, before any call", async (t) => {
  const llmr = await fakeLlmr(t);
  const { GATEWAY_UPSTREAM_KEY: _dropped, ...env } = initEnv;
  const init = initRun(t, llmr, { env: { ...env, OIDC_ISSUER: " " } });
  assert.equal(await init.run(), 1);
  assert.deepEqual(llmr.calls, []);
  assert.ok(init.printed.some((line) => line.includes("GATEWAY_UPSTREAM_KEY") && line.includes("OIDC_ISSUER")));
});

test("a token LLM Router does not know, with no gateway listed at its address, names the hosts variable before the volumes", async (t) => {
  const llmr = await fakeLlmr(t, { poll: 401 });
  const init = initRun(t, llmr, { token: "the-old-token" });
  assert.equal(await init.run(), 1);
  assert.deepEqual(llmr.methods(), ["getConfig", "saveApiKeys", "poll"]);
  const said = init.printed.join("\n");
  assert.ok(said.indexOf("LLMR_APPS_GATEWAY_HTTP_HOSTS") >= 0 && said.indexOf("LLMR_APPS_GATEWAY_HTTP_HOSTS") < said.indexOf("gateway-token"));
});

test("no token file and only revoked supervisors exits 1 saying they are revoked, and writes nothing", async (t) => {
  const llmr = await fakeLlmr(t, { gateways: [record], supervisors: [{ name: "gateway-1", revokedAt: "2026-12-06T00:00:00.000Z" }], versions: [{ number: 1 }] });
  const init = initRun(t, llmr);
  assert.equal(await init.run(), 1);
  assert.ok(!existsSync(init.tokenFile));
  assert.ok(init.printed.some((line) => line.startsWith("This gateway's supervisors are all revoked.")));
});

test("an upstream key with spaces round it is compared and saved trimmed", async (t) => {
  const llmr = await fakeLlmr(t, { apiKeys: [ownKey(initEnv.GATEWAY_UPSTREAM_KEY)] });
  await initRun(t, llmr, { env: { ...initEnv, GATEWAY_UPSTREAM_KEY: ` ${initEnv.GATEWAY_UPSTREAM_KEY}\n` } }).run();
  assert.ok(!llmr.methods().includes("saveApiKeys"));
});

// compose.yaml and .env.example, by their text.

const composeText = read(`${folder}/compose.yaml`);
const compose = yaml.load(composeText);
const services = compose.services;
const initText = read(`${folder}/init.mjs`);

test("the shape is four services, and every published port is on loopback, 3460 and Postgres's among none", () => {
  assert.deepEqual(Object.keys(services).sort(), ["gateway", "init", "llmr", "postgres"]);
  const published = Object.values(services).flatMap((service) => service.ports ?? []);
  assert.deepEqual(published, ["127.0.0.1:${LLMR_PORT:-3458}:8080", "127.0.0.1:${GATEWAY_PORT:-18081}:8080"]);
  for (const port of published) assert.ok(!/:(3460|5432)$/.test(port), port);
});

test("llmr resolves no name through the host's search domains, init runs as root from its mounted script, and the gateway reads the token volume only", () => {
  assert.equal(services.llmr.dns_search, ".");
  assert.equal(services.init.user, "0");
  assert.deepEqual(services.init.entrypoint, ["node", "/init.mjs"]);
  assert.ok(services.init.volumes.includes("./init.mjs:/init.mjs:ro"));
  assert.ok(services.init.volumes.includes("gateway-token:/token"));
  assert.ok(services.gateway.volumes.includes("gateway-token:/token:ro"));
  assert.ok(services.gateway.volumes.includes("gateway-state:/state"));
});

test("the gateway is built here and named for no registry, and no service pulls a claude image", () => {
  assert.equal(services.gateway.build.context, ".");
  assert.equal(services.gateway.pull_policy, "build");
  assert.ok(!services.gateway.build.dockerfile);
  assert.ok(!services.gateway.image.split(":")[0].includes("/"), services.gateway.image);
  for (const [name, service] of Object.entries(services)) assert.doesNotMatch((service.image ?? "").split(":")[0], /claude/i, name);
});

test("llmr, init and the gateway's base are one LLMR_IMAGE", () => {
  const image = "${LLMR_IMAGE:?set LLMR_IMAGE in .env}";
  assert.equal(services.llmr.image, image);
  assert.equal(services.init.image, image);
  assert.equal(services.gateway.build.args.LLMR_IMAGE, image);
});

test("the gateway is checked on its /readyz and tries five times; llmr and Postgres come back unless stopped", () => {
  assert.match(services.gateway.healthcheck.test.join(" "), /http:\/\/127\.0\.0\.1:8080\/readyz/);
  assert.equal(services.gateway.healthcheck.start_interval, "1s");
  assert.equal(services.gateway.restart, "on-failure:5");
  assert.equal(services.llmr.restart, "unless-stopped");
  assert.equal(services.postgres.restart, "unless-stopped");
  assert.equal(services.init.restart, "no");
});

test("the gateway waits for init to finish and Postgres to be healthy, init waits for llmr, and a stop has 8 minutes", () => {
  assert.equal(services.gateway.stop_grace_period, "8m");
  assert.deepEqual(services.gateway.depends_on, { init: { condition: "service_completed_successfully" }, postgres: { condition: "service_healthy" } });
  assert.deepEqual(services.init.depends_on, { llmr: { condition: "service_healthy" } });
});

test("init writes the token where the gateway's supervisor reads it, and the volumes its messages name are this file's", () => {
  assert.equal(initDefaults.tokenFile, "/token/supervisor.token");
  assert.equal(services.gateway.environment.LLMR_SUPERVISOR_TOKEN_FILE, "/token/supervisor.token");
  for (const volume of ["gateway-token", "gateway-state"]) {
    assert.ok(initText.includes(volume), volume);
    assert.ok(volume in compose.volumes, volume);
  }
});

test("init's addresses are the services' names, and the hosts each side lists are the ones it reaches in plain http", () => {
  assert.deepEqual([initDefaults.llmrUrl, initDefaults.supervisorApiUrl, recordUrl], ["http://llmr:8080", "http://llmr:3460", "http://gateway:8080"]);
  assert.equal(services.llmr.environment.LLMR_SUPERVISOR_API_PORT, "3460");
  assert.equal(services.llmr.environment.LLMR_APPS_GATEWAY_HTTP_HOSTS, "gateway,llmr");
  assert.equal(services.gateway.environment.LLMR_APPS_GATEWAY_HTTP_HOSTS, "llmr");
  assert.equal(services.gateway.environment.LLMR_SUPERVISOR_URL, "http://llmr:3460");
});

test("the web token reaches llmr and init alone, the gateway's secrets reach the gateway alone, and init gets every variable it requires", () => {
  for (const [name, service] of Object.entries(services)) {
    const environment = service.environment ?? {};
    assert.equal("LLMR_WEB_AUTH_TOKEN" in environment, name === "llmr" || name === "init", name);
    assert.equal(Object.keys(environment).some((key) => key.startsWith("GATEWAY_SECRET_")), name === "gateway", name);
  }
  assert.deepEqual(Object.keys(services.init.environment).sort(), [...initRequired].sort());
});

test("every value the stack cannot run without is required with ${NAME:?}", () => {
  const names = ["LLMR_IMAGE", "CLAUDE_VERSION", "LLMR_WEB_AUTH_TOKEN", "POSTGRES_PASSWORD", "OIDC_ISSUER", "OIDC_CLIENT_ID", "OIDC_CLIENT_SECRET", "GATEWAY_JWT_SECRET", "GATEWAY_UPSTREAM_KEY", "GATEWAY_PUBLIC_URL", "GATEWAY_ADMIN_GROUP"];
  for (const name of names) {
    const uses = [...composeText.matchAll(new RegExp(`\\$\\{${name}([^}]*)\\}`, "g"))].map((match) => match[1]);
    assert.ok(uses.length > 0, name);
    for (const use of uses) assert.ok(use.startsWith(":?"), `${name} is read without :?`);
  }
});

test(".env.example names every variable the Compose file reads and holds no value that could be a secret", () => {
  const example = read(`${folder}/.env.example`);
  const lines = example.split("\n").filter((line) => line && !line.startsWith("#"));
  const values = Object.fromEntries(lines.map((line) => line.split(/=(.*)/s).slice(0, 2)));
  const read_ = new Set([...composeText.matchAll(/\$\{([A-Z_]+)/g)].map((match) => match[1]));
  assert.deepEqual(Object.keys(values).sort(), [...read_].sort());
  for (const [name, value] of Object.entries(values)) assert.ok(value === "" || /^\d+$/.test(value), name);
});

test("the root .dockerignore keeps the deploy folder's .env out of every build", () => {
  assert.match(read(".dockerignore"), /^docker\/claude-apps-gateway\/deploy\/\.env$/m);
});

test("an upstream key the store does not keep as a trusted forwarder stops init before anything else", async (t) => {
  const llmr = await fakeLlmr(t, { dropOnSave: true });
  const init = initRun(t, llmr);
  assert.equal(await init.run(), 1);
  assert.deepEqual(llmr.methods(), ["getConfig", "saveApiKeys"]);
  assert.ok(init.printed.some((line) => line.startsWith("LLM Router did not keep GATEWAY_UPSTREAM_KEY as a trusted forwarder.")));
  noSecretPrinted(init.printed);
});

test("a partial token file LLM Router does not know is replaced, and a new token is written", async (t) => {
  const llmr = await fakeLlmr(t, { poll: 401 });
  const init = initRun(t, llmr);
  writeFileSync(`${init.tokenFile}.partial`, "half", { mode: 0o400 });
  assert.equal(await init.run(), 0);
  assert.equal(readFileSync(init.tokenFile, "utf8"), `${minted}\n`);
  assert.deepEqual(readdirSync(path.dirname(init.tokenFile)), ["supervisor.token"]);
});

test("run as `node init.mjs`, as Compose runs it, init does its work: with no variables it exits 1 naming them", () => {
  const ran = spawnSync(process.execPath, [`${folder}/init.mjs`], { encoding: "utf8", env: { PATH: process.env.PATH } });
  assert.equal(ran.status, 1);
  assert.match(ran.stderr, /GATEWAY_ADMIN_GROUP/);
});

test("another gateway in the store is left alone: init adds its own record and configures that one", async (t) => {
  const other = { id: "other", mode: "remote", name: "Elsewhere", url: "http://elsewhere:8080" };
  const llmr = await fakeLlmr(t, { gateways: [other] });
  assert.equal(await initRun(t, llmr).run(), 0);
  assert.ok(llmr.methods().includes("addAppsGateway"));
  assert.equal(llmr.calls.find(({ method }) => method === "createAppsGatewayRemoteConfig").args[0].gatewayId, "gw-1");
});

test("a key with the upstream value that is not a trusted forwarder is saved as one", async (t) => {
  const llmr = await fakeLlmr(t, { apiKeys: [{ createdAt: "x", id: "mine", key: initEnv.GATEWAY_UPSTREAM_KEY }] });
  await initRun(t, llmr).run();
  assert.ok(llmr.methods().includes("saveApiKeys"));
});

test("a version read refused for any reason but a missing config stops init before it creates a config", async (t) => {
  const llmr = await fakeLlmr(t, { gateways: [record], versionsRefusal: "The store could not be read." });
  const init = initRun(t, llmr);
  assert.equal(await init.run(), 1);
  assert.ok(!llmr.methods().includes("createAppsGatewayRemoteConfig"));
  assert.ok(init.printed.some((line) => line.includes("The store could not be read.")));
});

test("a token check answered with neither 401 nor 409 exits 1 with the address and the server's reason", async (t) => {
  const llmr = await fakeLlmr(t, { poll: 503 });
  const init = initRun(t, llmr, { token: "the-old-token" });
  assert.equal(await init.run(), 1);
  assert.ok(init.printed.some((line) => line.includes(llmr.url) && line.includes("The store could not be read.")));
  assert.ok(!init.printed.includes("Nothing to do."));
});

test("an answer that is not JSON, such as nginx's page for a 502, is named with its status and text", async (t) => {
  const llmr = await fakeLlmr(t, { raw: { body: "<html>502 Bad Gateway</html>", status: 502 } });
  const init = initRun(t, llmr);
  assert.equal(await init.run(), 1);
  assert.ok(init.printed.some((line) => line.includes("refused getConfig: HTTP 502: <html>502 Bad Gateway</html>")));
});

test("a run killed after the mint left its token in the partial file: the next run puts it in place and mints nothing", async (t) => {
  const llmr = await fakeLlmr(t, { gateways: [record], supervisors: [{ name: "gateway-1" }], versions: [{ number: 1 }] });
  const init = initRun(t, llmr);
  writeFileSync(`${init.tokenFile}.partial`, `${minted}\n`, { mode: 0o400 });
  assert.equal(await init.run(), 0);
  assert.ok(!llmr.methods().includes("addAppsGatewaySupervisor"));
  assert.equal(readFileSync(init.tokenFile, "utf8"), `${minted}\n`);
  assert.deepEqual(readdirSync(path.dirname(init.tokenFile)), ["supervisor.token"]);
  assert.deepEqual(init.chowned, [[`${init.tokenFile}.partial`, supervisorUid, supervisorUid]]);
  noSecretPrinted(init.printed);
});

test("a volume that refuses the token's owner stops init before a token is minted", async (t) => {
  const llmr = await fakeLlmr(t);
  const init = initRun(t, llmr);
  const refuse = () => {
    throw new Error("EPERM: operation not permitted");
  };
  const code = await runInit(initEnv, { chown: refuse, llmrUrl: llmr.url, supervisorApiUrl: llmr.url, tokenFile: init.tokenFile });
  assert.equal(code, 1);
  assert.ok(!llmr.methods().includes("addAppsGatewaySupervisor"));
});

test("a web token or a token file that a header cannot carry is refused without printing it", async (t) => {
  const llmr = await fakeLlmr(t);
  const bad = `${initEnv.LLMR_WEB_AUTH_TOKEN}\nTAIL`;
  const web = initRun(t, llmr, { env: { ...initEnv, LLMR_WEB_AUTH_TOKEN: bad } });
  assert.equal(await web.run(), 1);
  assert.deepEqual(llmr.calls, []);
  assert.ok(!web.printed.join("\n").includes(initEnv.LLMR_WEB_AUTH_TOKEN));
  const file = initRun(t, llmr, { token: "the-old-token\u0007bell" });
  assert.equal(await file.run(), 1);
  assert.ok(!file.printed.join("\n").includes("the-old-token"));
});
