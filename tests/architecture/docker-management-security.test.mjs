import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import test from "node:test";

test("#1835 shipped Compose binds management to loopback by default", () => {
  const compose = readFileSync("docker-compose.yml", "utf8");
  assert.match(compose, /127\.0\.0\.1:3458:8080/);
  const scripts = JSON.parse(readFileSync("package.json", "utf8")).scripts;
  assert.match(scripts["docker:run"], /-p 127\.0\.0\.1:3458:8080/);
  assert.match(scripts["docker:run"], /--stop-timeout 20 /);
});

test("#1835 generated Nginx config forwards browser sources without forging them", () => {
  const entrypoint = readFileSync("docker/entrypoint.sh", "utf8");
  const template = entrypoint.split("cat > /etc/nginx/conf.d/default.conf <<EOF\n")[1].split("\nEOF")[0];
  const rendered = spawnSync("sh", ["-c", `cat <<EOF\n${template}\nEOF`], {
    encoding: "utf8", env: { LLMR_WEB_HOST: "127.0.0.1", LLMR_WEB_PORT: "3459", LLMR_NGINX_PORT: "8080", LLMR_GATEWAY_HOST: "127.0.0.1", LLMR_GATEWAY_PORT: "3456" }
  });
  assert.equal(rendered.status, 0, rendered.stderr);
  assert.match(rendered.stdout, /proxy_set_header Origin \$http_origin;/);
  assert.match(rendered.stdout, /proxy_set_header Referer \$http_referer;/);
  for (const header of [`Content-Security-Policy "frame-ancestors 'none'"`, `Referrer-Policy "same-origin"`, `X-Frame-Options "DENY"`]) {
    assert.ok(rendered.stdout.includes(`add_header ${header} always;`), header);
  }
});

test("the Docker entrypoint keeps the management token out of the URL query", () => {
  const entrypoint = readFileSync("docker/entrypoint.sh", "utf8");
  assert.match(entrypoint, /return 302 \/pages\/home\/index\.html;/, "the root redirect carries no query");
  assert.doesNotMatch(entrypoint, /\?llmr_web_token=/);
  assert.doesNotMatch(entrypoint, /export LLMR_WEB_AUTH_TOKEN_QUERY/, "the encoded token is not handed to child processes");
  assert.match(entrypoint, /\/#llmr_web_token=/, "a generated token is printed in the fragment");
});
