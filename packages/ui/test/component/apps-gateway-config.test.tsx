import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  type AppsGatewayDocument, appsGatewayEditorsVersion, type AppsGatewaySupervisor, type AppsGatewaySupervisors, type AppsGatewayVersion, type AppsGatewayVersionState, type ManagedAppsGateway
} from "@llmr/core/contracts/app.ts";
import { AppsGatewayView } from "@llmr/ui/pages/home/components/apps-gateway.tsx";
import { type AppsGatewayConfigLoaded, ConfigSection } from "@llmr/ui/pages/home/components/apps-gateway-config.tsx";
import type { AppsGatewayLoad } from "@llmr/ui/pages/home/shared/apps-gateway-admin.ts";
import { appsGatewayConfigReducer, loadAppsGatewayConfig, newAppsGatewayRemoteConfig } from "@llmr/ui/pages/home/shared/apps-gateway-config.ts";
import { appConfigFixture } from "../fixtures/index.ts";

const noop = () => undefined;
const at = "2026-12-04T09:00:00.000Z";
const owned: ManagedAppsGateway = { id: "g-1", mode: "owned", name: "Team", stateDir: "/data/apps-gateways/g-1", url: "http://127.0.0.1:18080" };
const remote: ManagedAppsGateway = { id: "g-2", mode: "remote", name: "Remote", url: "https://gw.example.test" };
const document: AppsGatewayDocument = {
  adminGroups: ["ops"],
  autoIncludeBuiltinModels: true,
  drainSeconds: 25,
  extra: {},
  listen: { host: "127.0.0.1", port: 18080 },
  oidc: { allowedEmailDomains: ["example.test"], allowedGroups: [], clientId: "llmr", clientSecretRef: "ref-client-secret", issuer: "https://idp.example.test" },
  session: { jwtSecretRefs: ["ref-jwt-1", "ref-jwt-2"], ttlHours: 8 },
  store: { postgresUrlRef: "ref-postgres-url" },
  upstream: { keyRef: "ref-api-key", kind: "anthropic" }
};

function version(number: number, state: AppsGatewayVersionState, overrides: Partial<AppsGatewayVersion> = {}): AppsGatewayVersion {
  return { createdAt: at, document, number, sha256: "a".repeat(64), state, updatedAt: at, ...overrides };
}

const active = version(3, "active", { author: { email: "ana@example.test", kind: "person" }, note: "longer sessions" });
const history = [active, version(2, "failed", { failure: ["error: unknown key frobnicate", "error: the gateway did not start"] }), version(1, "superseded", { author: { kind: "operator" } })];
const draft = version(4, "draft", { note: "try 9 hours", updatedAt: "2026-12-04T10:00:00.000Z" });

// A version's document hash, as the list answers it, made from its number.
const hashOf = (number: number) => number.toString(16).padStart(64, "0");
const withHash = (version: AppsGatewayVersion) => ({ ...version, documentHash: hashOf(version.number) });

function loaded(versions: AppsGatewayVersion[], state: "running" | "stopped" = "running"): AppsGatewayLoad<AppsGatewayConfigLoaded> {
  const process = state === "running" ? { pid: 4242, restarts: 0, since: Date.parse(at), state } as const : { restarts: 0, since: Date.parse(at), state } as const;
  return { result: { process, versions: { editorsVersion: appsGatewayEditorsVersion, newSecrets: [], versions: versions.map(withHash) } }, state: "loaded" };
}

function render(props: Partial<Parameters<typeof ConfigSection>[0]> = {}) {
  return renderToStaticMarkup(
    <ConfigSection
      busy={false}
      error=""
      load={loaded(history)}
      on={new Proxy({}, { get: () => noop }) as Parameters<typeof ConfigSection>[0]["on"]}
      problems={[]}
      {...props}
    />
  );
}

function button(html: string, label: string): string | undefined {
  return html.match(new RegExp(`<button[^>]*>(?:(?!</button>).)*${label}</button>`))?.[0];
}

function input(html: string, label: string): string | undefined {
  return html.match(new RegExp(`<input[^>]*aria-label="${label}"[^>]*>`))?.[0];
}

function text(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/&quot;/g, "\"").replace(/&#x27;/g, "'").replace(/\s+/g, " ");
}

test("an owned gateway mounts Config after Process, and a remote one Supervisors, then Config, and no Process", () => {
  const page = (appsGateways: ManagedAppsGateway[]) => renderToStaticMarkup(
    <AppsGatewayView config={{ ...appConfigFixture(), appsGateways }} onAddGateway={async () => undefined} onChangeKey={async () => undefined} onCreateOwnedGateway={async () => undefined} onRemoveGateway={async () => undefined} />
  );
  const ownedHtml = page([owned]);
  assert.ok(ownedHtml.indexOf(">Config<") > ownedHtml.indexOf(">Process<"));
  assert.doesNotMatch(ownedHtml, />Supervisors</);
  const remoteHtml = page([remote]);
  assert.ok(remoteHtml.indexOf(">Config<") > remoteHtml.indexOf(">Supervisors<"));
  assert.ok(remoteHtml.indexOf(">Supervisors<") > 0);
  assert.doesNotMatch(remoteHtml, />Process</);
});

// A gateway on another machine: its secrets are variables there, and its supervisors take a publish.
const now = Date.parse("2026-12-04T10:30:00.000Z");
const remoteDocument: AppsGatewayDocument = {
  ...document,
  listen: { host: "0.0.0.0", port: 8080, publicUrl: "https://gw.example.test" },
  oidc: { ...document.oidc, clientSecretRef: "env:GATEWAY_SECRET_OIDC" },
  session: { jwtSecretRefs: ["env:GATEWAY_SECRET_JWT_2", "env:GATEWAY_SECRET_JWT"], ttlHours: 8 },
  store: { postgresUrlRef: "env:GATEWAY_SECRET_PG" },
  upstream: { keyRef: "env:GATEWAY_SECRET_KEY", kind: "anthropic" }
};
const remoteVersion = (number: number, state: AppsGatewayVersionState, overrides: Partial<AppsGatewayVersion> = {}) => version(number, state, { document: remoteDocument, ...overrides });
const live: AppsGatewaySupervisor = {
  createdAt: at, name: "edge-1", report: { instance: "i-1", protocol: 1, running: hashOf(3), state: "running" }, seenAt: new Date(now - 20_000).toISOString(), stale: false
};

function remoteLoaded(versions: AppsGatewayVersion[] | undefined, supervisors: AppsGatewaySupervisor[] = [live], turn?: AppsGatewaySupervisors["turn"]): AppsGatewayLoad<AppsGatewayConfigLoaded> {
  return {
    result: {
      remote: { desktop: false, supervisors: { api: null, events: [], supervisors, ...(turn ? { turn } : {}) } },
      ...(versions ? { versions: { editorsVersion: appsGatewayEditorsVersion, newSecrets: [], versions: versions.map(withHash) } } : {})
    },
    state: "loaded"
  };
}

test("a remote gateway with no config shows the create form: where it listens, its address, its upstream and each secret by its variable", () => {
  const html = render({ form: newAppsGatewayRemoteConfig("https://gw.example.test"), load: remoteLoaded(undefined), now });
  assert.match(text(html), /This gateway has no config in LLM Router yet\./);
  for (const label of ["Listen host", "Listen port", "Public address", "Issuer", "Client ID", "Client secret variable", "Postgres address variable", "API key variable", "Signing secret variable"]) {
    assert.ok(input(html, label), label);
  }
  assert.match(input(html, "Public address") ?? "", /value="https:\/\/gw\.example\.test"/);
  assert.match(input(html, "Listen host") ?? "", /value="0\.0\.0\.0"/);
  assert.ok(input(html, "The upstream is LLM Router at an address"));
  assert.equal(input(html, "LLM Router address"), undefined);
  assert.ok(button(html, "Create config"));
  for (const label of ["Publish", "Save draft", "Close", "Edit", "Check"]) assert.equal(button(html, label), undefined, label);
  const llmr = appsGatewayConfigReducer(newAppsGatewayRemoteConfig("https://gw.example.test"), { kind: "llmr-at", type: "remote-upstream" });
  assert.ok(input(render({ form: llmr, load: remoteLoaded(undefined), now }), "LLM Router address"));
});

test("a remote gateway with an active version offers Edit, and its form names each secret's variable and adds a signing secret by name", () => {
  const active = remoteVersion(3, "active");
  assert.ok(button(render({ load: remoteLoaded([active]), now }), "Edit"));
  const html = render({ form: loadAppsGatewayConfig(active), load: remoteLoaded([active]), now });
  assert.match(input(html, "Client secret variable") ?? "", /value="GATEWAY_SECRET_OIDC"/);
  assert.match(input(html, "API key variable") ?? "", /value="GATEWAY_SECRET_KEY"/);
  assert.ok(input(html, "Add a signing secret"));
  assert.ok(input(html, "Drop signing secret 2"));
  assert.match(text(html), /GATEWAY_SECRET_JWT_2/);
  for (const label of ["Client secret", "Put a new signing secret first", "Listen host", "Public address"]) assert.equal(input(html, label), undefined, label);
  assert.ok(button(html, "Save draft"));
});

test("a remote draft's Publish waits for a supervisor that asks, and says so", () => {
  const versions = [remoteVersion(4, "draft"), remoteVersion(3, "active")];
  const html = render({ form: loadAppsGatewayConfig(versions[0]), load: remoteLoaded(versions, [{ ...live, seenAt: new Date(now - 5 * 60_000).toISOString() }]), now });
  assert.match(text(html), /No supervisor is asking for versions\./);
  assert.match(button(html, "Publish") ?? "", / disabled=""/);
  assert.doesNotMatch(button(render({ form: loadAppsGatewayConfig(versions[0]), load: remoteLoaded(versions), now }), "Publish") ?? "", / disabled=""/);
});

test("a remote candidate reads Publishing with who is trying it, offers Cancel and no Publish", () => {
  const versions = [remoteVersion(4, "candidate", { updatedAt: new Date(now - 30_000).toISOString() }), remoteVersion(3, "active")];
  const html = render({ load: remoteLoaded(versions, [live], { kind: "canary", number: 4, seenAt: new Date(now - 10_000).toISOString(), supervisor: "edge-1" }), now });
  assert.match(text(html), /Version 4 Publishing/);
  assert.match(text(html), /Publishing version 4\. edge-1 is trying it\./);
  assert.ok(button(html, "Cancel the publish"));
  assert.equal(button(html, "Publish"), undefined);
  const waiting = render({ form: loadAppsGatewayConfig(versions[1]), load: remoteLoaded(versions), now });
  assert.match(text(waiting), /Publishing version 4\. Waiting for a supervisor\./);
  assert.equal(button(waiting, "Publish"), undefined);
});

test("a remote gateway's failed version shows its lines, and a passed check says it renders", () => {
  const versions = [remoteVersion(4, "failed", { failure: ["edge-1: unknown key frobnicate"] }), remoteVersion(3, "active")];
  const html = render({ load: remoteLoaded(versions), now });
  assert.match(html, /<pre[^>]*aria-label="Why version 4 failed"[^>]*>edge-1: unknown key frobnicate<\/pre>/);
  assert.match(render({ check: { rendered: true }, load: remoteLoaded(versions), now }), /role="status"[^>]*>(?:(?!<\/div>).)*The check found no problem\. Each supervisor tries it on its own machine\./);
});

test("the version list shows each version's number, state, author, time and note, with the active one marked", () => {
  const html = text(render());
  assert.match(html, /Version 3 Active ana@example\.test/);
  assert.ok(html.includes(new Date(at).toLocaleString()));
  assert.match(html, /longer sessions/);
  assert.match(html, /Version 2 Failed/);
  assert.match(html, /Version 1 Superseded Operator/);
  assert.match(render(), /aria-current="true"[^>]*>(?:(?!<\/li>).)*Version 3/);
});

test("each version offers its acts: roll back a superseded one, copy a failed one, export every one", () => {
  const html = render();
  assert.equal(html.match(/>Roll back to this version<\/button>/g)?.length, 1);
  assert.equal(html.match(/>Copy to draft<\/button>/g)?.length, 1);
  assert.equal(html.match(/>Export<\/button>/g)?.length, 3);
});

test("Roll back is on the superseded row and not the failed one, and Copy to draft the other way round", () => {
  const html = render();
  const row = (number: number) => html.match(new RegExp(`<li[^>]*>(?:(?!</li>).)*?>Version ${number}<(?:(?!</li>).)*</li>`, "s"))?.[0] ?? "";
  assert.ok(button(row(1), "Roll back to this version"));
  assert.equal(button(row(1), "Copy to draft"), undefined);
  assert.ok(button(row(2), "Copy to draft"));
  assert.equal(button(row(2), "Roll back to this version"), undefined);
  for (const label of ["Roll back to this version", "Copy to draft"]) assert.equal(button(row(3), label), undefined, label);
});

test("with a draft and no form open the section offers no Edit, since the draft opens on its own", () => {
  assert.equal(button(render({ load: loaded([draft, ...history]) }), "Edit"), undefined);
});

test("a failed version's lines sit in a named region that a keyboard can reach and scroll", () => {
  const region = render().match(/<pre[^>]*aria-label="Why version 2 failed"[^>]*>[^<]*<\/pre>/)?.[0] ?? "";
  assert.match(region, /role="region"/);
  assert.match(region, /tabindex="0"/);
  assert.match(region, /overflow-auto/);
  assert.match(region, /error: unknown key frobnicate\nerror: the gateway did not start/);
});

test("with no draft the section offers Edit and no form", () => {
  const html = render();
  assert.ok(button(html, "Edit"));
  assert.equal(button(html, "Save draft"), undefined);
  assert.equal(button(html, "Publish"), undefined);
});

test("an editor opened from the active version saves a draft or closes, and cannot check or publish what is not saved", () => {
  const html = render({ form: loadAppsGatewayConfig(active) });
  assert.equal(button(html, "Edit"), undefined);
  assert.ok(button(html, "Save draft"));
  assert.ok(button(html, "Close"));
  assert.equal(button(html, "Publish"), undefined);
  assert.equal(button(html, "Discard draft"), undefined);
  assert.equal(button(html, "Check"), undefined);
  assert.match(html, />New draft from version 3</);
  assert.match(render({ form: loadAppsGatewayConfig(draft), load: loaded([draft, ...history]) }), />Draft, version 4</);
});

test("the signing secrets say how many are saved", () => {
  assert.match(render({ form: loadAppsGatewayConfig(draft), load: loaded([draft, ...history]) }), /2 secrets are saved\./);
});

test("a draft shows its form with every field labelled, and Check, Save draft, Discard draft and Publish", () => {
  const html = render({ form: loadAppsGatewayConfig(draft), load: loaded([draft, ...history]) });
  for (const label of ["Issuer", "Client ID", "Client secret", "Postgres address", "Anthropic API key", "Groups claim", "Session length in hours", "Drain time in seconds", "Note"]) {
    assert.ok(input(html, label), label);
  }
  for (const label of ["Add to Admin groups", "Add to Allowed email domains", "Add to Allowed groups"]) assert.ok(input(html, label), label);
  assert.match(input(html, "Issuer") ?? "", /value="https:\/\/idp\.example\.test"/);
  assert.ok(button(html, "Remove ops from Admin groups") ?? html.includes('aria-label="Remove ops from Admin groups"'));
  assert.ok(input(html, "Include the built-in models"));
  assert.ok(input(html, "Put a new signing secret first"));
  assert.ok(input(html, "Drop signing secret 2"));
  assert.equal(input(html, "Drop signing secret 1"), undefined);
  for (const label of ["Check", "Save draft", "Discard draft", "Publish"]) assert.ok(button(html, label), label);
  assert.equal(button(html, "Edit"), undefined);
  assert.match(button(html, "Save draft") ?? "", / disabled=""/);
  assert.doesNotMatch(button(html, "Publish") ?? "", / disabled=""/);
});

test("secrets are password fields that say a value is saved and never show one", () => {
  const html = render({ form: loadAppsGatewayConfig(draft), load: loaded([draft, ...history]) });
  for (const label of ["Client secret", "Postgres address", "Anthropic API key"]) {
    const field = input(html, label) ?? "";
    assert.match(field, /type="password"/, label);
    assert.match(field, /placeholder="A value is saved\."/, label);
    assert.match(field, /value=""/, label);
  }
  for (const ref of ["ref-client-secret", "ref-postgres-url", "ref-api-key", "ref-jwt-1", "ref-jwt-2"]) assert.doesNotMatch(html, new RegExp(ref));
});

test("the raw block is a labelled text area with its warning, and one that is not a JSON object says so", () => {
  const html = render({ form: loadAppsGatewayConfig(draft), load: loaded([draft, ...history]) });
  assert.match(html, /<textarea[^>]*aria-label="Raw block"/);
  assert.match(html, /This block is stored and exported as you type it\. Do not put a secret in it\./);
  const typed = appsGatewayConfigReducer(loadAppsGatewayConfig(draft), { field: "extra", type: "field", value: "[1]" });
  assert.match(render({ form: typed, load: loaded([draft, ...history]) }), /The raw block must be a JSON object\./);
});

test("unsaved changes hold Check and Publish back until the draft is saved", () => {
  const typed = appsGatewayConfigReducer(loadAppsGatewayConfig(draft), { field: "ttlHours", type: "field", value: "9" });
  const html = render({ form: typed, load: loaded([draft, ...history]) });
  assert.match(button(html, "Publish") ?? "", / disabled=""/);
  assert.match(button(html, "Check") ?? "", / disabled=""/);
  assert.doesNotMatch(button(html, "Save draft") ?? "", / disabled=""/);
  assert.match(html, /Save the draft to check or publish it\./);
});

test("a stopped gateway says to start it, and Publish waits", () => {
  const html = render({ form: loadAppsGatewayConfig(draft), load: loaded([draft, ...history], "stopped") });
  assert.match(html, /Start the gateway to publish\./);
  assert.match(button(html, "Publish") ?? "", / disabled=""/);
});

test("an act in flight disables every act", () => {
  const html = render({ busy: true, form: loadAppsGatewayConfig(draft), load: loaded([draft, ...history]) });
  for (const label of ["Check", "Discard draft", "Publish", "Roll back to this version", "Copy to draft", "Export"]) assert.match(button(html, label) ?? "", / disabled=""/, label);
});

test("a confirmation shows its lines and asks before the act, as Remove does", () => {
  const lines = ["Publish version 4? It is tried beside the live gateway first, and the gateway restarts on it only if the trial passes.", "While it restarts, connections are refused for up to 25 seconds, and a reply still streaming then is cut."];
  const html = render({ confirm: { act: "publish", lines, number: 4 }, form: loadAppsGatewayConfig(draft), load: loaded([draft, ...history]) });
  for (const line of lines) assert.ok(text(html).includes(line), line);
  assert.ok(button(html, "Yes, publish"));
  assert.ok(button(html, "No"));
  assert.match(render({ confirm: { act: "rollback", lines: ["Roll back to version 1?"], number: 1 } }), />Yes, roll back<\/button>/);
  assert.match(render({ confirm: { act: "discard", lines: ["Discard the draft, version 4?"], number: 4 } }), />Yes, discard<\/button>/);
  assert.match(render({ confirm: { act: "copy", lines: ["Copy version 2 into a new draft?"], number: 2 } }), />Yes, copy<\/button>/);
});

test("an open confirmation locks the form, so nothing typed or saved after it is lost or sent unseen, and leaves its No", () => {
  const open = { form: appsGatewayConfigReducer(loadAppsGatewayConfig(draft), { field: "ttlHours", type: "field", value: "9" }), load: loaded([draft, ...history]) };
  assert.doesNotMatch(button(render(open), "Save draft") ?? "", / disabled=""/);
  const html = render({ ...open, confirm: { act: "discard", lines: ["Discard the draft, version 4?"], number: 4 } });
  for (const label of ["Issuer", "Client secret", "Add to Admin groups", "Include the built-in models", "Drop signing secret 2"]) assert.match(input(html, label) ?? "", / disabled=""/, label);
  assert.match(html, /<textarea[^>]*aria-label="Raw block"[^>]*disabled=""/);
  for (const label of ["Save draft", "Discard draft"]) assert.match(button(html, label) ?? "", / disabled=""/, label);
  assert.doesNotMatch(button(html, "No") ?? "", / disabled=""/);
});

test("an error shows beside the form, before the version list", () => {
  const html = render({ error: "LLM Router could not publish: socket hang up", form: loadAppsGatewayConfig(draft), load: loaded([draft, ...history]) });
  const at = html.indexOf("socket hang up");
  assert.ok(at > html.indexOf(">Save draft<"));
  assert.ok(at < html.indexOf("aria-label=\"Versions\""));
});

test("a publish's result shows its checks and what no check can find before a person signs in", () => {
  const markup = render({ result: { checks: [{ detail: "401", name: "reachable", ok: true }, { detail: "No one is signed in.", name: "models", ok: "skipped" }], outcome: "published", restarted: true, version: 4 } });
  assert.match(markup, /role="status"[^>]*><div[^>]*>Version 4 is live\./);
  const html = text(markup);
  assert.match(html, /Version 4 is live\. The gateway restarted on it\./);
  assert.match(html, /Reachable with no token: passed\. 401/);
  assert.match(html, /Models with your sign-in: skipped\. No one is signed in\./);
  assert.match(html, /No check can find, before a person signs in, a wrong client secret/);
});

test("a stale draft says so and offers to load the draft again, from a save or a refused publish", () => {
  const stale = "The draft changed since you opened it.";
  const saved = render({ form: loadAppsGatewayConfig(draft), load: loaded([draft, ...history]), problems: [stale] });
  assert.ok(text(saved).includes(stale));
  assert.ok(button(saved, "Load the draft again"));
  const refused = render({ result: { outcome: "refused", problems: [stale] } });
  assert.ok(button(refused, "Load the draft again"));
  assert.equal(button(render({ result: { outcome: "refused", problems: ["Sign in to this gateway as an admin to publish."] } }), "Load the draft again"), undefined);
});

test("a check shows the binary it ran on, or its problems, and says no more than that it found no problem", () => {
  assert.match(text(render({ check: { binaryPath: "/usr/bin/claude", binaryVersion: "2.1.336 (Claude Code)" } })), /The check found no problem with claude 2\.1\.336 \(Claude Code\)\./);
  assert.match(render({ check: { problems: ["the gateway's extra must not hold listen"] } }), /role="alert"[^>]*>(?:(?!<\/div>).)*the gateway&#x27;s extra must not hold listen/);
});

test("a confirmation, a check, a save's problems and a result sit after the draft form and before the version list", () => {
  const before = (html: string, first: string) => {
    const at = html.indexOf(first);
    assert.ok(at > html.indexOf(">Save draft<"), first);
    assert.ok(at < html.indexOf("aria-label=\"Versions\""), first);
  };
  const withDraft = { form: loadAppsGatewayConfig(draft), load: loaded([draft, ...history]) };
  before(render({ ...withDraft, confirm: { act: "publish", lines: ["Publish version 4?"], number: 4 } }), "Publish version 4?");
  before(render({ ...withDraft, check: { problems: ["config: unknown key"] } }), "config: unknown key");
  before(render({ ...withDraft, check: { binaryPath: "/usr/bin/claude", binaryVersion: "2.1.336" } }), "found no problem");
  before(render({ ...withDraft, problems: ["the issuer must be an https address"] }), "the issuer must be an https address");
  before(render({ ...withDraft, result: { outcome: "refused", problems: ["Start the gateway to publish."] } }), "Nothing was published.");
  const unloaded = text(render({ load: { error: "LLM Router could not read the versions.", state: "failed" }, result: { outcome: "refused", problems: ["Start the gateway to publish."] } }));
  assert.match(unloaded, /Nothing was published\./);
});

test("a confirmation is a named group that takes focus, and a passed check is announced as a status", () => {
  const confirm = render({ confirm: { act: "rollback", lines: ["Roll back to version 1?"], number: 1 } }).match(/<div[^>]*aria-label="Confirm the rollback"[^>]*>/)?.[0] ?? "";
  assert.match(confirm, /role="group"/);
  assert.match(confirm, /tabindex="-1"/);
  assert.match(render({ check: { binaryPath: "/usr/bin/claude", binaryVersion: "2.1.336" } }), /role="status"[^>]*>(?:(?!<\/div>).)*The check found no problem/);
});

test("the raw block's problem is plain text the text area points to, not an alert read out on each keystroke", () => {
  const typed = appsGatewayConfigReducer(loadAppsGatewayConfig(draft), { field: "extra", type: "field", value: "[1]" });
  const html = render({ form: typed, load: loaded([draft, ...history]) });
  const described = html.match(/<textarea[^>]*aria-label="Raw block"[^>]*aria-describedby="([^"]+)"|<textarea[^>]*aria-describedby="([^"]+)"[^>]*aria-label="Raw block"/);
  const id = described?.[1] ?? described?.[2];
  assert.ok(id);
  assert.match(html, new RegExp(`id="${id}"[^>]*>The raw block must be a JSON object\\.<`));
  assert.doesNotMatch(html, /role="alert"[^>]*>(?:(?!<\/div>).)*The raw block must be a JSON object/);
  assert.doesNotMatch(render({ form: loadAppsGatewayConfig(draft), load: loaded([draft, ...history]) }), /aria-describedby/);
});

test("an export is a read-only text area with the file's text and a Copy button", () => {
  const html = render({ exported: { envNames: ["LLMR_GATEWAY_CLIENT_SECRET"], filename: "gateway-v3.yaml", number: 3, yaml: "listen:\n  port: 18080\n" } });
  assert.match(html, /<textarea[^>]*aria-label="gateway-v3\.yaml"[^>]*readOnly=""/);
  assert.match(html, /listen:\n {2}port: 18080/);
  assert.ok(button(html, "Copy"));
  assert.match(text(html), /set LLMR_GATEWAY_CLIENT_SECRET where the gateway reads it/);
  assert.match(text(render({ copied: true, exported: { envNames: [], filename: "gateway-v3.yaml", number: 3, yaml: "x" } })), /Copied\./);
  assert.match(text(render({ copied: false, exported: { envNames: [], filename: "gateway-v3.yaml", number: 3, yaml: "x" } })), /The text could not be copied\. Select it and copy it by hand\./);
});

test("the version warning, and the error box for a failed load", () => {
  const older = render({ gatewayVersion: "2.1.300" });
  assert.match(older, /older than 2\.1\.336/);
  const failed = render({ load: { error: "LLM Router could not read the versions.", state: "failed" } });
  assert.match(failed, /role="alert"[^>]*>(?:(?!<\/div>).)*LLM Router could not read the versions\./);
});

test("a failed check after a publish offers the version that was live before, and a passed one does not", () => {
  const published = { outcome: "published", restarted: true, version: 4 } as const;
  const versions = loaded([version(4, "active"), version(3, "superseded"), version(2, "failed"), version(1, "superseded")]);
  const failed = render({ load: versions, result: { ...published, checks: [{ detail: "403", name: "reachable", ok: false }] } });
  assert.ok(button(failed, "Roll back to version 3"));
  const passed = render({ load: versions, result: { ...published, checks: [{ detail: "401", name: "reachable", ok: true }, { detail: "No one is signed in.", name: "admin", ok: "skipped" }] } });
  assert.equal(button(passed, "Roll back to version 3"), undefined);
});

// A failed read keeps the last result on show, so Cancel the publish stays, with the read's error above it.
test("a failed read that kept the last result shows its error above the candidate and its Cancel", () => {
  const versions = [remoteVersion(4, "candidate", { updatedAt: new Date(now - 30_000).toISOString() }), remoteVersion(3, "active")];
  const html = render({ load: remoteLoaded(versions, [live]), now, readError: "fetch failed" });
  assert.match(html, /role="alert"[^>]*>(?:(?!<\/div>).)*fetch failed/);
  assert.ok(html.indexOf("fetch failed") < html.indexOf("Publishing version 4"));
  assert.ok(button(html, "Cancel the publish"));
});
