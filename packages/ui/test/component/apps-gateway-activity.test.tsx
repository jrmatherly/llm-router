import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { AppsGatewayActivity, ManagedAppsGateway } from "@llmr/core/contracts/app.ts";
import { AppsGatewayView } from "@llmr/ui/pages/home/components/apps-gateway.tsx";
import { ActivitySection } from "@llmr/ui/pages/home/components/apps-gateway-activity.tsx";
import type { AppsGatewayLoad } from "@llmr/ui/pages/home/shared/apps-gateway-admin.ts";
import { appConfigFixture } from "../fixtures/index.ts";

const noop = () => undefined;
const newer = "2026-12-03T20:07:50.580Z";
const older = "2026-12-03T20:07:49.793Z";
const email = "kilgore@kilgore.trout";
const activity: AppsGatewayActivity = {
  events: [
    { at: newer, evt: "inference", fields: { email, model: "claude-sonnet-4-5-20250929", ms: 21, request_id: "req-2", status: 200, sub: "sub-kilgore", upstream: "anthropic" } },
    { at: older, evt: "session.mint", fields: { client_ip: "127.0.0.1", email, request_id: "req-1", result: "success", sub: "sub-kilgore" } }
  ],
  oldestAt: older
};

function render(load: AppsGatewayLoad<AppsGatewayActivity>, kind?: "sign-in") {
  return renderToStaticMarkup(<ActivitySection kind={kind} load={load} onKindChange={noop} />);
}

test("each event shows its time, who and what, and the log says how far back it reaches", () => {
  const html = render({ result: activity, state: "loaded" });
  assert.match(html, />Activity</);
  assert.ok(html.includes(new Date(newer).toLocaleString()));
  assert.match(html, /kilgore@kilgore\.trout<\/span> claude-sonnet-4-5-20250929 through anthropic, 200 in 21 ms/);
  assert.match(html, /kilgore@kilgore\.trout<\/span> Signed in from 127\.0\.0\.1/);
  assert.ok(html.includes(`The log reaches back to ${new Date(older).toLocaleString()}.`));
});

test("a list cut at its limit says only the newest are shown, above how far back the log reaches", () => {
  const html = render({ result: { ...activity, more: true }, state: "loaded" });
  const cut = html.indexOf("Only the newest 2 are shown.");
  assert.ok(cut > 0);
  assert.ok(cut < html.indexOf("The log reaches back to"));
  assert.doesNotMatch(render({ result: activity, state: "loaded" }), /Only the newest/);
});

test("an event with no person shows its line alone", () => {
  const html = render({ result: { events: [{ at: newer, evt: "device.deny", fields: { result: "denied" } }], oldestAt: newer }, state: "loaded" });
  assert.match(html, /A sign-in was denied/);
  assert.doesNotMatch(html, /font-semibold/);
});

test("the list is a named region that scrolls and takes focus", () => {
  assert.match(render({ result: activity, state: "loaded" }), /<div aria-label="Gateway activity" class="[^"]*\boverflow-auto\b[^"]*" role="region" tabindex="0">/);
});

test("the Show select offers all, sign-ins, requests, refused and cap changes", () => {
  const html = render({ result: activity, state: "loaded" }, "sign-in");
  assert.match(html, /<label[^>]*>(?:(?!<\/label>).)*>Show<\/span>(?:(?!<\/label>).)*<select[^>]*aria-label="Show"/);
  assert.match(html, /<option[^>]*value="all">All<\/option>/);
  assert.match(html, /<option[^>]*value="sign-in" selected="">Sign-ins<\/option>/);
  assert.match(html, /<option[^>]*value="request">Requests<\/option>/);
  assert.match(html, /<option[^>]*value="refused">Refused<\/option>/);
  assert.match(html, /<option[^>]*value="caps">Cap changes<\/option>/);
});

test("a time that is not a date is shown as it was written", () => {
  const html = render({ result: { events: [{ at: "soon", evt: "device.deny", fields: {} }], oldestAt: "soon" }, state: "loaded" });
  assert.match(html, />soon</);
  assert.ok(html.includes("The log reaches back to soon."));
  assert.doesNotMatch(html, /Invalid Date/);
});

test("an empty log, and a kind with no events, each say so", () => {
  assert.match(render({ result: { events: [] }, state: "loaded" }), /The gateway has recorded nothing yet\./);
  const none = render({ result: { events: [], oldestAt: older }, state: "loaded" }, "sign-in");
  assert.match(none, /Nothing of this kind in the log\./);
  assert.doesNotMatch(none, /recorded nothing yet/);
});

test("activity withheld for a secret that could not be read says so, not that the log is empty", () => {
  const html = render({ result: { events: [], withheld: true }, state: "loaded" });
  assert.match(html, /Activity is not shown, because a secret to hide in it could not be read\./);
  assert.doesNotMatch(html, /recorded nothing yet/);
});

test("a section still reading shows a spinner, and a failed read shows its error", () => {
  assert.match(render({ state: "loading" }), /aria-label="Loading"/);
  assert.match(render({ error: "This gateway is not run by LLM Router.", state: "failed" }), /role="alert".*This gateway is not run by LLM Router\./);
});

test("the Activity section shows for an owned gateway only, after the Process section", () => {
  const owned: ManagedAppsGateway = { activeVersion: 1, id: "g-1", mode: "owned", name: "Team", stateDir: "/data/apps-gateways/g-1", url: "http://127.0.0.1:18080" };
  const remote: ManagedAppsGateway = { id: "g-2", mode: "remote", name: "Remote", url: "https://gw.example.test" };
  const page = (appsGateways: ManagedAppsGateway[]) => renderToStaticMarkup(
    <AppsGatewayView config={{ ...appConfigFixture(), appsGateways }} onAddGateway={async () => undefined} onChangeKey={async () => undefined} onCreateOwnedGateway={async () => undefined} onRemoveGateway={async () => undefined} />
  );
  const ownedHtml = page([owned]);
  assert.ok(ownedHtml.indexOf(">Activity<") > ownedHtml.indexOf(">Process<"));
  assert.doesNotMatch(page([remote]), />Activity</);
});
