import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  type AppsGatewayDocument, appsGatewayEditorsVersion, type AppsGatewayEvent, type AppsGatewaySupervisor, type AppsGatewaySupervisors, type AppsGatewayVersion, type AppsGatewayVersionState
} from "@llmr/core/contracts/app.ts";
import { SupervisorsSection } from "@llmr/ui/pages/home/components/apps-gateway-supervisors.tsx";
import type { AppsGatewayRemoteLoaded } from "@llmr/ui/pages/home/components/apps-gateway-config.tsx";

const noop = () => undefined;
const now = Date.UTC(2026, 11, 5, 14, 30, 0);
const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
const hashOf = (number: number) => number.toString(16).padStart(64, "0");
const document: AppsGatewayDocument = {
  adminGroups: [],
  autoIncludeBuiltinModels: true,
  drainSeconds: 25,
  extra: {},
  listen: { host: "0.0.0.0", port: 8080, publicUrl: "https://gw.example.test" },
  oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr", clientSecretRef: "env:GATEWAY_SECRET_OIDC", issuer: "https://idp.example.test" },
  session: { jwtSecretRefs: ["env:GATEWAY_SECRET_JWT"], ttlHours: 8 },
  store: { postgresUrlRef: "env:GATEWAY_SECRET_PG" },
  upstream: { keyRef: "env:GATEWAY_SECRET_KEY", kind: "anthropic" }
};

function version(number: number, state: AppsGatewayVersionState): AppsGatewayVersion & { documentHash: string } {
  return { createdAt: ago(30), document, documentHash: hashOf(number), number, sha256: "f".repeat(64), state, updatedAt: ago(1) };
}

type Listed = AppsGatewayVersion & { documentHash: string };
const listed: Listed[] = [version(5, "candidate"), version(4, "active"), version(3, "superseded")];

function loaded(supervisors: AppsGatewaySupervisor[], extra: Partial<AppsGatewaySupervisors> = {}, desktop = false, versions = listed) {
  const remote: AppsGatewayRemoteLoaded = { desktop, supervisors: { api: { host: "127.0.0.1", port: 4100 }, events: [], supervisors, ...extra } };
  return { result: { remote, versions: { editorsVersion: appsGatewayEditorsVersion, newSecrets: [], versions } }, state: "loaded" as const };
}

function render(props: Partial<Parameters<typeof SupervisorsSection>[0]> = {}) {
  return renderToStaticMarkup(
    <SupervisorsSection
      busy={false}
      error=""
      load={loaded([])}
      on={new Proxy({}, { get: () => noop }) as Parameters<typeof SupervisorsSection>[0]["on"]}
      {...props}
    />
  );
}

function text(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/&quot;/g, "\"").replace(/&#x27;/g, "'").replace(/\s+/g, " ");
}

function button(html: string, label: string): string | undefined {
  return html.match(new RegExp(`<button[^>]*>(?:(?!</button>).)*${label}</button>`))?.[0];
}

const running = (name: string, number: number): AppsGatewaySupervisor => ({
  createdAt: ago(60), name, report: { binary: appsGatewayEditorsVersion, instance: `i-${name}`, protocol: 1, running: hashOf(number), state: "running" }, seenAt: ago(0.5), stale: false
});

test("with no supervisor the section says how to add one, and offers a name and Add supervisor", () => {
  const html = render();
  assert.match(text(html), /Supervisors/);
  assert.match(text(html), /No supervisor yet\. Add one for each machine that runs this gateway\./);
  assert.match(html, /<input[^>]*aria-label="Supervisor name"/);
  assert.match(button(html, "Add supervisor") ?? "", / disabled=""/);
});

test("three supervisors in three states each read their own lines, with the turn, a Revoke for each that is not revoked, and the gateway's events", () => {
  const failedAt = ago(3);
  const supervisors: AppsGatewaySupervisor[] = [
    running("edge-1", 4),
    { ...running("edge-2", 4), report: { applying: hashOf(5), instance: "i-edge-2", protocol: 1, running: hashOf(4), state: "running" } },
    {
      createdAt: ago(60), name: "edge-3", refusedReport: { at: ago(0.5), reason: "The body is not a supervisor's report: its state is not valid." },
      report: { failed: { documentHash: hashOf(5), lines: ["error: unknown key frobnicate"], outcome: "failed", takenAt: failedAt }, instance: "i-edge-3", protocol: 1, running: hashOf(3), state: "running" },
      revokedAt: ago(0.2), seenAt: ago(1), stale: false
    }
  ];
  const events: AppsGatewayEvent[] = [{ action: "claim", actor: { kind: "remote-supervisor", name: "edge-2" }, at: ago(0.4), detail: JSON.stringify({ document: hashOf(5), result: "waiting", turn: "canary" }), outcome: "edge-2 took the canary's turn for version 5.", version: 5 }];
  const html = render({ load: loaded(supervisors, { events, turn: { kind: "canary", number: 5, seenAt: ago(0.2), supervisor: "edge-2" } }) });
  const words = text(html);
  assert.match(words, /edge-1 .*Runs version 4, the active version\./);
  assert.match(words, /edge-2 .*Applying version 5\./);
  assert.match(words, /edge-3 .*Revoked at /);
  assert.match(words, /edge-2 is trying version 5\./);
  assert.match(words, /edge-2 took the canary's turn for version 5/);
  assert.match(html, /<button[^>]*aria-label="Revoke edge-1"/);
  assert.match(html, /<button[^>]*aria-label="Revoke edge-2"/);
  assert.doesNotMatch(html, /aria-label="Revoke edge-3"/);
  assert.doesNotMatch(words, /No supervisor yet/);
});

// A copy holds the document it was copied from, so a copied version and a draft copied from the active one share its hash.
test("a hash two versions share reads as the active one, else the newest that was sent to supervisors, else the newest", () => {
  const shared = (number: number, state: AppsGatewayVersionState): Listed => ({ ...version(number, state), documentHash: hashOf(2) });
  const rows = (versions: Listed[]) => text(render({ load: loaded([running("edge-1", 2)], {}, false, versions) }));
  assert.match(rows([shared(4, "draft"), shared(3, "active"), shared(2, "failed")]), /Runs version 3, the active version\./);
  assert.match(rows([shared(3, "superseded"), shared(2, "failed"), version(1, "active")]), /Runs version 3\. Waiting for its turn\./);
  assert.match(rows([shared(3, "draft"), version(1, "active")]), /Runs version 3\. Waiting for its turn\./);
  // A draft copied from failed version 3 is not what failed.
  const failed: AppsGatewaySupervisor = {
    ...running("edge-1", 4),
    report: { failed: { documentHash: hashOf(2), lines: [], outcome: "failed", takenAt: ago(3) }, instance: "i-edge-1", protocol: 1, running: hashOf(4), state: "running" }
  };
  const copied = text(render({ load: loaded([failed], {}, false, [shared(5, "draft"), version(4, "active"), shared(3, "failed")]) }));
  assert.match(copied, /Version 3 failed on its machine/);
});

test("a supervisor that never asked, one that is stale, and the version warning for an older claude", () => {
  const stale: AppsGatewaySupervisor = { ...running("edge-2", 4), report: { binary: "2.1.300", instance: "i", protocol: 1, running: hashOf(4), state: "running" }, seenAt: ago(11), stale: true };
  const words = text(render({ load: loaded([{ createdAt: ago(5), name: "edge-1", stale: false }, stale]) }));
  assert.match(words, /edge-1 .*Has not asked for versions yet\./);
  assert.match(words, /edge-2 .*Not seen since /);
  assert.match(words, /edge-2's gateway runs claude 2\.1\.300, older than/);
});

test("a revoke asks first, and the form is locked while it does", () => {
  const html = render({ load: loaded([running("edge-1", 4)]), revoking: "edge-1" });
  assert.match(text(html), /Revoke edge-1\? Its token is refused from its next poll, and its gateway keeps running as it is\./);
  assert.ok(button(html, "Yes, revoke"));
  assert.ok(button(html, "No"));
  assert.match(html, /<input[^>]*aria-label="Supervisor name"[^>]*disabled=""/);
});

test("a new token is shown once with the command and environment that start its supervisor, a Copy and a Done", () => {
  const added = { supervisor: { createdAt: ago(0), name: "edge-4", stale: false }, token: "llmr-sup-abc" };
  const html = render({ added, load: loaded([running("edge-1", 4)]) });
  const region = html.match(/<pre[^>]*aria-label="The token of edge-4"[^>]*>[^<]*<\/pre>/)?.[0] ?? "";
  assert.match(region, /role="region"/);
  // The region is what Copy copies, so it holds only what a shell runs.
  assert.match(region, />export LLMR_SUPERVISOR_TOKEN=llmr-sup-abc\nllmr apps-gateway-supervisor --llmr-url http:\/\/127\.0\.0\.1:4100 --state-dir &lt;folder&gt;<\/pre>/);
  assert.match(text(html), /The supervisor's shell needs GATEWAY_SECRET_OIDC, GATEWAY_SECRET_JWT, GATEWAY_SECRET_PG, and GATEWAY_SECRET_KEY, set to the gateway's secrets\./);
  assert.match(text(html), /The token of edge-4\. It is shown this once: copy it now\./);
  assert.ok(button(html, "Copy"));
  assert.ok(button(html, "Done"));
  // A second add would replace this token, which is never shown again, so adding waits for Done.
  assert.match(html, /<input[^>]*aria-label="Supervisor name"[^>]*disabled=""/);
  assert.doesNotMatch(button(html, "Revoke") ?? "", / disabled=""/);
});

test("the desktop app's token says a supervisor needs an LLM Router it can reach", () => {
  const added = { supervisor: { createdAt: ago(0), name: "edge-4", stale: false }, token: "llmr-sup-abc" };
  const html = render({ added, load: loaded([], { api: null }, true) });
  assert.match(html, /A supervisor needs an LLM Router it can reach\. Run llmr serve or the Docker image\./);
});

test("an error shows in the section, and a failed load is an alert", () => {
  assert.match(render({ error: "This gateway already has a supervisor named edge-1." }), /role="alert"[^>]*>(?:(?!<\/div>).)*already has a supervisor named edge-1/);
  assert.match(render({ load: { error: "LLM Router could not read the supervisors.", state: "failed" } }), /role="alert"/);
});

// The token is shown once, so a failed read after it keeps it on show, with the read's error above the section.
test("a failed read that kept the last result shows its error above the rows and the token", () => {
  const added = { supervisor: { createdAt: ago(0), name: "edge-4", stale: false }, token: "llmr-sup-abc" };
  const html = render({ added, load: loaded([running("edge-1", 4)]), readError: "fetch failed" });
  const words = text(html);
  assert.match(html, /role="alert"[^>]*>(?:(?!<\/div>).)*fetch failed/);
  assert.ok(words.indexOf("fetch failed") < words.indexOf("edge-1"));
  assert.match(html, /aria-label="The token of edge-4"/);
});
