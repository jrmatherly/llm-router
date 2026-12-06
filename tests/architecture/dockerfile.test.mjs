import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import * as yaml from "js-yaml";
import { gatewayStopKillMs } from "../../packages/core/src/gateway/core-runtime/stop-grace.ts";

test("the runtime image runs as llmr and checks the management server", () => {
  const dockerfile = readFileSync("Dockerfile", "utf8");
  assert.match(dockerfile, /^USER llmr$/m);
  assert.match(dockerfile, /HEALTHCHECK[\s\S]*\/api\/llmr\/rpc/);
});

test("every base image is pinned by digest", () => {
  const images = [...readFileSync("Dockerfile", "utf8").matchAll(/^ARG \w*NODE_IMAGE=(\S+)$/gm)].map((match) => match[1]);
  assert.equal(images.length, 2);
  for (const image of images) assert.match(image, /@sha256:[0-9a-f]{64}$/);
});

test("compose publishes the management port on loopback only", () => {
  assert.match(readFileSync("docker-compose.yml", "utf8"), /^\s+- "127\.0\.0\.1:3458:8080"$/m);
});

test("a manual Docker release moves latest only when asked", () => {
  const workflow = readFileSync(".github/workflows/docker-release.yml", "utf8");
  assert.doesNotMatch(workflow, /default: v\d/);
  assert.doesNotMatch(workflow, /^\s+\$\{\{ env\.IMAGE_NAME \}\}:latest$/m);
  assert.match(workflow, /github\.event_name == 'workflow_run' \|\| inputs\.latest/);
});

test("every npm ci of the image build seeds npm's cache with the release assets first", () => {
  const installs = readFileSync("Dockerfile", "utf8").split(/^(?=RUN )/m).filter((block) => /\bnpm ci\b/.test(block));
  assert.equal(installs.length, 2);
  for (const install of installs) assert.match(install, /^RUN node docker\/seed-npm-cache\.mjs && npm ci\b/);
});

const pm2Server = () => createRequire(path.resolve("package.json"))("./docker/pm2.config.cjs").apps.find((app) => app.name === "llmr-server");

// The gateway child takes up to gatewayStopKillMs to stop; the CLI's service stop waits 5 s more for the same stop.
test("pm2 gives llmr-server longer than the gateway child's stop", () => {
  const server = pm2Server();
  assert.ok(server.kill_timeout >= gatewayStopKillMs + 5000, `kill_timeout ${server.kill_timeout}`);
});

test("each llmr Compose service waits longer than pm2", () => {
  const killMs = pm2Server().kill_timeout;
  for (const file of ["docker-compose.yml", "docker/claude-apps-gateway/deploy/compose.yaml"]) {
    const grace = /^(\d+)s$/.exec(String(yaml.load(readFileSync(file, "utf8")).services.llmr.stop_grace_period))?.[1];
    assert.ok(Number(grace) * 1000 > killMs, `${file}: stop_grace_period ${grace}`);
  }
});

test("each docker run the repository gives waits longer than pm2", () => {
  const killMs = pm2Server().kill_timeout;
  const runs = [
    JSON.parse(readFileSync("package.json", "utf8")).scripts["docker:run"],
    ...["docker/README.md", "docs/src/content/docs/en/guides/docker.md"].flatMap((file) => readFileSync(file, "utf8").match(/^docker run [\s\S]*?^ {2}llm-router:local$/gm) ?? [])
  ];
  assert.equal(runs.length, 3);
  for (const run of runs) {
    const seconds = /--stop-timeout (\d+)/.exec(run)?.[1];
    assert.ok(Number(seconds) * 1000 > killMs, `${run.split("\n")[0]}: --stop-timeout ${seconds}`);
  }
});
