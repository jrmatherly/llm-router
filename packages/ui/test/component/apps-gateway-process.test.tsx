import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { AppsGatewayEvent, AppsGatewayProcess, AppsGatewayProcessView, ManagedAppsGateway } from "@llmr/core/contracts/app.ts";
import { AppsGatewayView } from "@llmr/ui/pages/home/components/apps-gateway.tsx";
import { ProcessSection } from "@llmr/ui/pages/home/components/apps-gateway-process.tsx";
import type { AppsGatewayLoad } from "@llmr/ui/pages/home/shared/apps-gateway-admin.ts";
import type { AppsGatewayProcessLoaded } from "@llmr/ui/pages/home/shared/apps-gateway-process.ts";
import { appConfigFixture } from "../fixtures/index.ts";

const noop = () => undefined;
const since = Date.UTC(2026, 11, 3, 9, 0, 0);
const owned: ManagedAppsGateway = { id: "g-1", mode: "owned", name: "Team", stateDir: "/data/apps-gateways/g-1", url: "http://127.0.0.1:18080" };
const remote: ManagedAppsGateway = { id: "g-2", mode: "remote", name: "Remote", url: "https://gw.example.test" };
const running: AppsGatewayProcess = { pid: 4242, restarts: 2, since, state: "running" };

function loaded(process: AppsGatewayProcess, patch: Partial<AppsGatewayProcessView> = {}, platform = "linux"): AppsGatewayLoad<AppsGatewayProcessLoaded> {
  return { result: { platform, view: { events: [], loopbackAllowed: false, process, tail: ["first line", "second line"], ...patch } }, state: "loaded" };
}

function render(load: AppsGatewayLoad<AppsGatewayProcessLoaded>, props: Partial<Parameters<typeof ProcessSection>[0]> = {}) {
  return renderToStaticMarkup(
    <ProcessSection
      busy={false}
      confirmingRemove={false}
      error=""
      gateway={owned}
      load={load}
      onAct={noop}
      onConfirmRemove={noop}
      onQuitChange={noop}
      onRemove={noop}
      providerNames={[]}
      {...props}
    />
  );
}

function button(html: string, label: string): string | undefined {
  return html.match(new RegExp(`<button[^>]*>(?:(?!</button>).)*${label}</button>`))?.[0];
}

function renderPage(appsGateways: ManagedAppsGateway[]) {
  return renderToStaticMarkup(
    <AppsGatewayView config={{ ...appConfigFixture(), appsGateways }} onAddGateway={async () => undefined} onChangeKey={async () => undefined} onCreateOwnedGateway={async () => undefined} onRemoveGateway={async () => undefined} />
  );
}

test("the Process section shows for an owned gateway only, and its Remove replaces the page's", () => {
  const ownedHtml = renderPage([owned]);
  assert.match(ownedHtml, />Process</);
  assert.equal(ownedHtml.match(/>Remove<\/button>/g)?.length, 1);
  assert.ok(ownedHtml.indexOf(">Remove</button>") > ownedHtml.indexOf(">Process<"));
  const remoteHtml = renderPage([remote]);
  assert.doesNotMatch(remoteHtml, />Process</);
  assert.ok(button(remoteHtml, "Remove"));
});

test("a running gateway shows its pid, since when, the restart count, and Start and Stop", () => {
  const html = render(loaded(running));
  assert.ok(html.includes(`Running as process 4242 since ${new Date(since).toLocaleString()}.`));
  assert.match(html, /Automatic restarts since LLM Router started: 2/);
  assert.ok(button(html, "Start"));
  assert.ok(button(html, "Stop"));
});

test("starting, stopped and crashed each have their line", () => {
  assert.match(render(loaded({ restarts: 0, since, state: "starting" })), /Starting\./);
  assert.match(render(loaded({ restarts: 0, since, state: "stopped" })), /Stopped\./);
  const next = since + 8000;
  const crashed = render(loaded({ lastExit: { code: 1, signal: null }, nextStartAt: next, restarts: 1, since, state: "crashed" }));
  assert.match(crashed, /Crashed\./);
  assert.match(crashed, /It exited with code 1\./);
  assert.ok(crashed.includes(`LLM Router tries again at ${new Date(next).toLocaleString()}.`));
});

test("a gateway another LLM Router runs names that process, offers no Start or Stop, and Remove is disabled", () => {
  const html = render(loaded({ ownerPid: 77, state: "owned-elsewhere" }));
  assert.match(html, /Another LLM Router, pid 77, runs this gateway\. Start and stop it there\./);
  assert.equal(button(html, "Start"), undefined);
  assert.equal(button(html, "Stop"), undefined);
  assert.match(button(html, "Remove") ?? "", /disabled=""/);
  assert.doesNotMatch(html, /Restarts since/);
});

test("on Windows the section says the gateway is not offered there", () => {
  const html = render(loaded({ state: "unsupported" }));
  assert.match(html, /LLM Router does not run a gateway on Windows\./);
  assert.equal(button(html, "Start"), undefined);
});

test("the log tail is in a named region that scrolls and takes focus", () => {
  const html = render(loaded(running));
  assert.match(html, /<pre aria-label="Gateway log" class="[^"]*\boverflow-auto\b[^"]*" role="region" tabindex="0">first line\nsecond line<\/pre>/);
  assert.match(render(loaded(running, { tail: [] })), /No messages of its own in the log\./);
});

test("a log tail withheld for a secret that could not be read says so, not that the log is empty", () => {
  const html = render(loaded(running, { tail: [], tailWithheld: true }));
  assert.match(html, /The log is not shown, because a secret to hide in it could not be read\./);
  assert.doesNotMatch(html, /no messages of its own yet/);
});

test("the loopback line shows only when the guard is off", () => {
  const line = "LLM Router turns off the gateway&#x27;s loopback guard, because its sign-in provider or LLM Router, its upstream, is on this machine.";
  assert.ok(render(loaded(running, { loopbackAllowed: true })).includes(line));
  assert.ok(!render(loaded(running)).includes(line));
});

test("on macOS the section says Anthropic supports the gateway there for development only", () => {
  const line = "Anthropic supports the gateway on macOS for development only.";
  assert.ok(render(loaded(running, {}, "darwin")).includes(line));
  assert.ok(!render(loaded(running, {}, "linux")).includes(line));
});

test("Start and Stop are disabled while one is in flight, and a failure shows in the section", () => {
  const html = render(loaded(running), { busy: true, error: "Another LLM Router, pid 77, runs this gateway." });
  assert.match(button(html, "Start") ?? "", /disabled=""/);
  assert.match(button(html, "Stop") ?? "", /disabled=""/);
  assert.match(html, /role="alert"[^>]*>.*Another LLM Router, pid 77, runs this gateway\./);
  assert.doesNotMatch(button(render(loaded(running)), "Start") ?? "", /disabled=""/);
});

test("Remove is offered for a gateway this LLM Router runs, and Remove, Yes, remove and the quit select are disabled while busy", () => {
  assert.doesNotMatch(button(render(loaded(running)), "Remove") ?? "missing", /disabled=""/);
  assert.match(button(render(loaded(running), { busy: true }), "Remove") ?? "", /disabled=""/);
  assert.match(button(render(loaded(running), { busy: true, confirmingRemove: true }), "Yes, remove") ?? "", /disabled=""/);
  assert.match(render(loaded(running), { busy: true }), /<select[^>]*disabled=""[^>]*aria-label="When LLM Router quits"|<select[^>]*aria-label="When LLM Router quits"[^>]*disabled=""/);
  assert.doesNotMatch(render(loaded(running)), /<select[^>]*disabled=""/);
});

test("the quit select offers follow, always stop and always keep running, and shows the stored choice", () => {
  const html = render(loaded(running), { gateway: { ...owned, onQuit: "leave" } });
  assert.match(html, /When LLM Router quits/);
  assert.match(html, /<select[^>]*aria-label="When LLM Router quits"/);
  assert.match(html, /<option[^>]*value="follow">Follow LLM Router: stop with the desktop app, keep running under a server<\/option>/);
  assert.match(html, /<option[^>]*value="stop">Always stop<\/option>/);
  assert.match(html, /<option[^>]*value="leave" selected="">Always keep running<\/option>/);
});

test("each event shows its time, who acted, what and the outcome", () => {
  const events: AppsGatewayEvent[] = [
    { action: "start", actor: { email: "kilgore@kilgore.trout", kind: "person" }, at: "2026-12-03T09:05:00.000Z", outcome: "running" },
    { action: "restart", actor: { kind: "supervisor" }, at: "2026-12-03T09:01:00.000Z", outcome: "port in use" }
  ];
  const html = render(loaded(running, { events }));
  assert.ok(html.includes(new Date("2026-12-03T09:05:00.000Z").toLocaleString()));
  assert.match(html, /kilgore@kilgore\.trout<\/span> start/);
  assert.match(html, /LLM Router<\/span> restart/);
  assert.match(html, /port in use/);
  assert.match(render(loaded(running)), /No events yet\./);
});

test("a publish event shows its words, with its version and why it was allowed", () => {
  const events: AppsGatewayEvent[] = [
    { action: "publish", actor: { kind: "operator" }, at: "2026-12-03T09:05:00.000Z", basis: "gateway-down", outcome: "published", version: 3 }
  ];
  assert.match(render(loaded(running, { events })), /Operator<\/span> published version 3 without an admin, because the gateway was down/);
});

test("Remove first says what it deletes, names a provider left in place, and asks to confirm", () => {
  const asked = render(loaded(running), { confirmingRemove: true, providerNames: ["Team apps"] });
  assert.match(asked, /Removing this gateway stops its process and deletes its config, its secrets, its sign-in, the API key made for it, its folder and its history of events\./);
  assert.match(asked, /The provider Team apps uses this gateway and is left in place\./);
  assert.match(asked, /Remove this gateway\?/);
  assert.ok(button(asked, "Yes, remove"));
  assert.ok(button(asked, "No, keep it"));
  assert.doesNotMatch(render(loaded(running)), /Removing this gateway/);
});

test("a section still reading shows a spinner, and a failed read shows its error", () => {
  assert.match(render({ state: "loading" }), /aria-label="Loading"/);
  assert.match(render({ error: "This gateway is not run by LLM Router.", state: "failed" }), /role="alert".*This gateway is not run by LLM Router\./);
});
