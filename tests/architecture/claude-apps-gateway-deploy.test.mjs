import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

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
  assert.deepEqual(readdirSync(folder).sort(), [".dockerignore", "Dockerfile"]);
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

test("the guide's Compose block passes LLMR_IMAGE and CLAUDE_VERSION to the gateway's build", () => {
  const gateway = guide.match(/^ {2}gateway-a:\n(?: {4}.*\n)+/m)?.[0] ?? "";
  assert.ok(/^ {4}build:\n {6}context: \S+\n {6}args:\n {8}CLAUDE_VERSION: \$\{CLAUDE_VERSION:\?\}\n {8}LLMR_IMAGE: \$\{LLMR_IMAGE:\?\}$/m.test(gateway), "the gateway build passes no CLAUDE_VERSION and LLMR_IMAGE args");
});

test("no workflow builds the gateway image or fetches claude", () => {
  const workflows = ".github/workflows";
  for (const name of readdirSync(workflows)) {
    assert.doesNotMatch(read(path.join(workflows, name)), /claude-apps-gateway\/deploy|downloads\.claude\.ai/, name);
  }
});
