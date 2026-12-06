# The operator's gateway image: LLM Router's image plus a pinned claude, checked as
# https://code.claude.com/docs/en/setup#binary-integrity-and-code-signing describes.
ARG LLMR_IMAGE

FROM node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS fetch
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl gnupg && rm -rf /var/lib/apt/lists/*
ARG CLAUDE_VERSION
ARG CLAUDE_KEY_FINGERPRINT=31DDDE24DDFAB679F42D7BD2BAA929FF1A7ECACE
ARG TARGETARCH
WORKDIR /fetch
RUN set -eu; \
  fail() { echo "claude: $*" >&2; exit 1; }; \
  [ -n "${CLAUDE_VERSION:-}" ] || fail "set the build argument CLAUDE_VERSION to the release to install, such as 2.1.337"; \
  case "${TARGETARCH:-}" in amd64) platform=linux-x64 ;; arm64) platform=linux-arm64 ;; *) fail "there is no claude build for the platform '${TARGETARCH:-}'" ;; esac; \
  export GNUPGHOME=/fetch/gnupg; mkdir -m 700 "$GNUPGHOME"; \
  key=https://downloads.claude.ai/keys/claude-code.asc; \
  base=https://downloads.claude.ai/claude-code-releases/$CLAUDE_VERSION; \
  curl -fsSL "$key" -o key.asc || fail "could not fetch the signing key from $key"; \
  gpg --batch --quiet --import key.asc || fail "could not import the signing key from $key"; \
  gpg --batch --with-colons --fingerprint | awk -F: '$1 == "pub" { primary = 1; next } $1 == "fpr" && primary { print $10 } { primary = 0 }' \
    | grep -qx "$CLAUDE_KEY_FINGERPRINT" || fail "the key at $key is not $CLAUDE_KEY_FINGERPRINT. If the setup page lists a new key, set CLAUDE_KEY_FINGERPRINT to it"; \
  curl -fsSL "$base/manifest.json" -o manifest.json || fail "there is no manifest for $CLAUDE_VERSION at $base/manifest.json"; \
  curl -fsSL "$base/manifest.json.sig" -o manifest.json.sig || fail "there is no signature for $CLAUDE_VERSION at $base/manifest.json.sig"; \
  gpg --batch --list-packets manifest.json.sig 2>/dev/null | grep '^:' | grep -qv '^:signature packet:' && fail "manifest.json.sig is not a detached signature"; \
  gpg --batch --status-fd 1 --verify manifest.json.sig manifest.json > verify.txt 2>/dev/null || fail "the manifest of $CLAUDE_VERSION is not signed by $CLAUDE_KEY_FINGERPRINT"; \
  grep -q "^\[GNUPG:\] VALIDSIG $CLAUDE_KEY_FINGERPRINT " verify.txt || fail "the manifest of $CLAUDE_VERSION is not signed by $CLAUDE_KEY_FINGERPRINT itself"; \
  grep -q "^\[GNUPG:\] GOODSIG " verify.txt || fail "the signature on the manifest of $CLAUDE_VERSION has expired, or its key is revoked"; \
  version=$(node -e 'process.stdout.write(String(JSON.parse(require("fs").readFileSync("manifest.json", "utf8")).version))') || fail "the manifest of $CLAUDE_VERSION is not JSON"; \
  [ "$version" = "$CLAUDE_VERSION" ] || fail "the manifest is for $version, not $CLAUDE_VERSION"; \
  checksum=$(node -e 'const c = JSON.parse(require("fs").readFileSync("manifest.json", "utf8")).platforms?.[process.argv[1]]?.checksum; if (typeof c !== "string" || !/^[0-9a-f]{64}$/.test(c)) process.exit(1); process.stdout.write(c)' "$platform") \
    || fail "the manifest of $CLAUDE_VERSION has no build for $platform"; \
  curl -fsSL "$base/$platform/claude" -o claude || fail "could not fetch $base/$platform/claude"; \
  echo "$checksum  claude" | sha256sum -c --status || fail "the binary's sha256 is not $checksum, the manifest's"; \
  chmod 755 claude; \
  v=$(./claude --version) || fail "the binary did not run its --version"; \
  case "$v" in "$CLAUDE_VERSION "*) ;; *) fail "the binary says it is $v, not $CLAUDE_VERSION" ;; esac

FROM ${LLMR_IMAGE}
USER root
RUN groupadd --gid 10002 supervisor \
  && useradd --uid 10002 --gid 10002 --home-dir /home/supervisor --no-create-home --shell /usr/sbin/nologin supervisor \
  && mkdir -p /state && chown supervisor:supervisor /state
COPY --from=fetch /fetch/claude /usr/local/bin/claude
USER supervisor
HEALTHCHECK NONE
ENTRYPOINT ["node", "/app/packages/core/dist/main/apps-gateway-supervisor.js"]
