import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { AppsGatewayAudit, AppsGatewayCap, AppsGatewayServed, AppsGatewaySpend, ManagedAppsGateway } from "@llmr/core/contracts/app.ts";
import {
  AdminKeySection, AppsGatewayStoredKey, AuditSection, CapsSection, ServedSection, SpendSection
} from "@llmr/ui/pages/home/components/apps-gateway-admin.tsx";
import type { AppsGatewayCapForm, AppsGatewaySection } from "@llmr/ui/pages/home/shared/apps-gateway-admin.ts";

const emptyForm: AppsGatewayCapForm = { amount: "", groupId: "", noLimit: false, period: "monthly", pool: "", scope: "organization", userId: "" };
const gateway: ManagedAppsGateway = { id: "g-1", mode: "remote", name: "Team", url: "http://127.0.0.1:18080" };
const noop = () => undefined;

function ok<T>(value: T, via: "bearer" | "key" = "bearer"): AppsGatewaySection<T> {
  return { result: { state: "ok", value, via }, state: "loaded" };
}

const caps: AppsGatewayCap[] = [
  { amountCents: 50000, id: "cap-a", period: "monthly", scope: { groupId: "authors", type: "group" } },
  { amountCents: null, id: "cap-b", period: "weekly", scope: { type: "user", userId: "sub-1" } }
];

function renderCaps(section: AppsGatewaySection<{ caps: AppsGatewayCap[]; more: boolean }>, { confirmingId, form = emptyForm }: { confirmingId?: string; form?: AppsGatewayCapForm } = {}) {
  return renderToStaticMarkup(
    <CapsSection
      busy={false}
      confirmingId={confirmingId}
      error=""
      form={form}
      onAdd={noop}
      onConfirm={noop}
      onFormChange={noop}
      onRemove={noop}
      section={section}
      who="kilgore@kilgore.trout"
    />
  );
}

function renderSpend(section: AppsGatewaySection<AppsGatewaySpend>) {
  return renderToStaticMarkup(<SpendSection onPeriodChange={noop} period="monthly" section={section} who="kilgore@kilgore.trout" />);
}

function renderAudit(section: AppsGatewaySection<AppsGatewayAudit>) {
  return renderToStaticMarkup(<AuditSection loadingOlder={false} onOlder={noop} section={section} who="kilgore@kilgore.trout" />);
}

function renderKey({ access = "read", stored, web = false }: { access?: "read" | "write"; stored?: ManagedAppsGateway["adminKey"]; web?: boolean }) {
  return renderToStaticMarkup(
    <AdminKeySection
      access={access}
      busy={false}
      draft=""
      error=""
      gateway={{ ...gateway, adminKey: stored }}
      onAccessChange={noop}
      onClear={noop}
      onDraftChange={noop}
      onSave={noop}
      web={web}
    />
  );
}

function renderServed(served: AppsGatewayServed) {
  return renderToStaticMarkup(<ServedSection served={{ result: served, state: "loaded" }} />);
}

test("a section that cannot be served says why", () => {
  assert.match(renderCaps({ result: { reason: "no-admin-api", state: "unavailable" }, state: "loaded" }), /This gateway has no admin API\./);
  assert.match(renderCaps({ result: { reason: "signed-out", state: "unavailable" }, state: "loaded" }), /Sign in to this gateway, or store an admin key, to see this\./);
  assert.match(
    renderCaps({ result: { message: "missing the admins group", reason: "not-admin", state: "unavailable" }, state: "loaded" }),
    /The gateway does not treat you as an admin\. missing the admins group/
  );
  const unavailable = renderCaps({ result: { reason: "no-admin-api", state: "unavailable" }, state: "loaded" });
  assert.doesNotMatch(unavailable, /aria-label="Amount"/);
});

test("a section that failed shows the fault", () => {
  const html = renderCaps({ error: "boom", state: "failed" });
  assert.match(html, /role="alert"[^>]*>(?:(?!<\/div>).)*boom/);
});

test("spend shows each person's spend against their cap, and no cap as no limit", () => {
  const html = renderSpend(ok<AppsGatewaySpend>({
    more: false,
    period: "monthly",
    rows: [
      { capCents: 50000, email: "kilgore@kilgore.trout", groups: [], spentCents: 0, userId: "sub-1" },
      { capCents: null, groups: [], name: "Eliot Rosewater", spentCents: 0, userId: "sub-2" }
    ]
  }));
  assert.match(html, /kilgore@kilgore\.trout/);
  assert.match(html, /\$0\.00 of \$500\.00/);
  assert.match(html, /Eliot Rosewater/);
  assert.match(html, /No limit/);
  assert.doesNotMatch(html, /\$0\.00 of \$0\.00/);
  assert.doesNotMatch(html, /Showing the 200 highest spenders\./);
});

test("a spend row with a name or e-mail shows the person's user id on its second line", () => {
  const html = renderSpend(ok<AppsGatewaySpend>({
    more: false,
    period: "monthly",
    rows: [
      { capCents: null, email: "kilgore@kilgore.trout", groups: [], name: "Kilgore Trout", spentCents: 0, userId: "sub-1" },
      { capCents: null, groups: [], name: "Eliot Rosewater", spentCents: 0, userId: "sub-2" },
      { capCents: null, email: "billy@pilgrim.test", groups: [], spentCents: 0, userId: "sub-3" },
      { capCents: null, groups: [], spentCents: 0, userId: "sub-4" }
    ]
  }));
  assert.match(html, />Kilgore Trout<\/div><div[^>]*>kilgore@kilgore\.trout · <span[^>]*>sub-1<\/span><\/div>/);
  assert.match(html, />Eliot Rosewater<\/div><div[^>]*><span[^>]*>sub-2<\/span><\/div>/);
  assert.match(html, />billy@pilgrim\.test<\/div><div[^>]*><span[^>]*>sub-3<\/span><\/div>/);
  assert.equal(html.match(/sub-4/g)?.length, 1);
});

test("the cap form asks for a group id and a user id", () => {
  const group = renderCaps(ok({ caps: [], more: false }), { form: { ...emptyForm, scope: "group" } });
  assert.match(group, />Group id</);
  assert.match(group, /aria-label="Group id"/);
  const user = renderCaps(ok({ caps: [], more: false }), { form: { ...emptyForm, scope: "user" } });
  assert.match(user, />User id</);
  assert.match(user, /aria-label="User id"/);
});

test("spend says when the list was cut and when there is no cost report", () => {
  const html = renderSpend(ok<AppsGatewaySpend>({
    costUnavailable: "This gateway runs 2.1.300, and its cost report needs 2.1.317 or later.",
    more: true,
    period: "monthly",
    rows: []
  }));
  assert.match(html, /Showing the 200 highest spenders\./);
  assert.match(html, /This gateway runs 2\.1\.300, and its cost report needs 2\.1\.317 or later\./);
});

test("spend shows the cost report by day when the gateway gives one", () => {
  const html = renderSpend(ok<AppsGatewaySpend>({ costByDay: [{ costUsd: 1.25, day: "2026-11-29" }], more: false, period: "monthly", rows: [] }));
  assert.match(html, /2026-11-29/);
  assert.match(html, /\$1\.25/);
});

test("a section answered with the stored key says a change names no person", () => {
  const html = renderCaps(ok({ caps, more: false }, "key"));
  assert.match(html, /With the stored admin key\. A change made with it names no person\./);
  assert.doesNotMatch(html, /As kilgore@kilgore\.trout\./);
});

test("a section answered as a person names them", () => {
  const html = renderCaps(ok({ caps, more: false }));
  assert.match(html, /As kilgore@kilgore\.trout\./);
  assert.doesNotMatch(html, /names no person/);
});

test("each cap row shows who it is for, its period and its amount, and no amount as no limit", () => {
  const html = renderCaps(ok({ caps, more: false }));
  assert.match(html, /Group authors/);
  assert.match(html, /\$500\.00/);
  assert.match(html, /User sub-1/);
  assert.match(html, /No limit/);
  assert.doesNotMatch(html, /\$0\.00/);
});

test("a cap of zero in the form warns that it blocks the people it applies to, and that a narrower cap counts instead", () => {
  assert.match(renderCaps(ok({ caps: [], more: false }), { form: { ...emptyForm, amount: "0" } }), /A cap of \$0\.00 blocks every request from the people it applies to\. A narrower cap that covers a person counts instead\./);
  assert.doesNotMatch(renderCaps(ok({ caps: [], more: false }), { form: { ...emptyForm, amount: "5" } }), /blocks every request/);
  assert.doesNotMatch(renderCaps(ok({ caps: [], more: false }), { form: { ...emptyForm, amount: "0", noLimit: true } }), /blocks every request/);
});

test("a cap whose Remove was pressed asks in its row", () => {
  const html = renderCaps(ok({ caps, more: false }), { confirmingId: "cap-b" });
  assert.equal(html.match(/Remove this cap\?/g)?.length, 1);
  const rowB = html.slice(html.indexOf("User sub-1"));
  assert.match(rowB, /Remove this cap\?(?:(?!>User|>Group).)*>Yes<(?:(?!>User|>Group).)*>No</);
  const rowA = html.slice(html.indexOf("Group authors"), html.indexOf("User sub-1"));
  assert.doesNotMatch(rowA, /Remove this cap\?/);
  assert.match(rowA, />Remove</);
  assert.doesNotMatch(renderCaps(ok({ caps, more: false })), /Remove this cap\?/);
});

test("the two period selects have names that say which period they set", () => {
  assert.match(renderSpend(ok<AppsGatewaySpend>({ more: false, period: "monthly", rows: [] })), /<select[^>]*aria-label="Spend period"/);
  const form = renderCaps(ok({ caps: [], more: false }));
  assert.match(form, /<select[^>]*aria-label="Cap period"/);
  assert.doesNotMatch(form, /aria-label="Period"/);
});

test("a cap row's Remove, Yes and No name the cap they act on", () => {
  const eng: AppsGatewayCap = { amountCents: 1000, id: "cap-eng", period: "monthly", scope: { groupId: "eng", type: "group" } };
  assert.match(renderCaps(ok({ caps: [eng], more: false })), /<button[^>]*aria-label="Remove the cap for Group eng, monthly"[^>]*>Remove</);
  const confirming = renderCaps(ok({ caps: [eng], more: false }), { confirmingId: "cap-eng" });
  assert.match(confirming, /<button[^>]*aria-label="Yes, remove the cap for Group eng, monthly"[^>]*>Yes</);
  assert.match(confirming, /<button[^>]*aria-label="No, keep the cap for Group eng, monthly"[^>]*>No</);
});

test("the cap form holds a status region before the $0.00 warning appears, and the warning goes in it", () => {
  assert.match(renderCaps(ok({ caps: [], more: false }), { form: { ...emptyForm, amount: "5" } }), /<div role="status"><\/div>/);
  assert.match(renderCaps(ok({ caps: [], more: false }), { form: { ...emptyForm, amount: "0" } }), /<div role="status">A cap of \$0\.00 blocks every request/);
});

test("a long audit line wraps instead of being cut", () => {
  const actor = `oidc:${"a".repeat(65)}`;
  const html = renderAudit(ok({ events: [{ action: "cap.update", actor, at: "2026-11-30T00:00:00Z", id: "e-1", targetId: "cap-a" }], more: false }));
  const line = html.match(/<div class="([^"]*)"><span class="font-semibold">oidc:/);
  assert.ok(line, "audit line not found");
  assert.match(line[1], /\bbreak-words\b/);
  assert.doesNotMatch(line[1], /\btruncate\b/);
});

test("audit shows who did what, and offers older events only when there are more", () => {
  const events = [{ action: "cap.delete", actor: "kilgore@kilgore.trout", at: "2026-11-30T00:00:00Z", id: "e-1", targetId: "cap-a" }];
  const html = renderAudit(ok({ events, more: true }));
  assert.match(html, /kilgore@kilgore\.trout/);
  assert.match(html, /cap\.delete/);
  assert.match(html, /cap-a/);
  assert.match(html, />Show older</);
  assert.doesNotMatch(renderAudit(ok({ events, more: false })), /Show older/);
});

test("the key section says a key is stored and whether it is read-only, and holds no value", () => {
  const readOnly = renderKey({ stored: { access: "read", keyRef: "ref-1" } });
  assert.match(readOnly, /An admin key is stored \(read-only\)\./);
  assert.match(renderKey({ stored: { access: "write", keyRef: "ref-1" } }), /An admin key is stored \(read and write\)\./);
  assert.doesNotMatch(renderKey({}), /An admin key is stored/);
  assert.match(readOnly, /LLM Router stores the key and never shows it again\./);
  assert.match(readOnly, /<input[^>]*type="password"/);
  assert.doesNotMatch(readOnly, /<input[^>]*value="[^"]/);
  assert.doesNotMatch(readOnly, /ref-1/);
});

test("a stored key shows its access and a Remove key button, and no stored key shows nothing", () => {
  const stored = renderToStaticMarkup(<AppsGatewayStoredKey busy={false} gateway={{ ...gateway, adminKey: { access: "write", keyRef: "ref-1" } }} onClear={noop} />);
  assert.match(stored, /An admin key is stored \(read and write\)\./);
  assert.match(stored, /<button[^>]*>Remove key<\/button>/);
  assert.doesNotMatch(stored, /<button[^>]* disabled=""/);
  assert.match(renderToStaticMarkup(<AppsGatewayStoredKey busy gateway={{ ...gateway, adminKey: { access: "write", keyRef: "ref-1" } }} onClear={noop} />), /<button[^>]* disabled=""[^>]*>Remove key<\/button>/);
  assert.doesNotMatch(stored, /ref-1/);
  assert.equal(renderToStaticMarkup(<AppsGatewayStoredKey busy={false} gateway={gateway} onClear={noop} />), "");
});

test("the key section in the web interface says everyone uses the key", () => {
  assert.match(renderKey({ web: true }), /Everyone who can open this LLM Router uses this key\./);
  assert.doesNotMatch(renderKey({ web: false }), /Everyone who can open/);
});

test("the key section says a read and write key names no person, where the key is offered", () => {
  const write = renderKey({ access: "write" });
  assert.match(write, /A change made with this key names no person\. The gateway&#x27;s audit trail records it under the id its config gives the key\./);
  assert.doesNotMatch(renderKey({ access: "read" }), /names no person/);
});

test("the key section says which access fits which key", () => {
  assert.match(renderKey({}), /LLM Router cannot tell a read key from a write key\. Choose Read-only for a key the gateway lets only read\./);
});

test("served to me lists the models and says when no managed settings are configured", () => {
  const html = renderServed({
    managedSettings: { state: "not-configured" },
    models: [{ displayName: "Claude Haiku", id: "claude-haiku-5-5" }],
    state: "signed-in",
    usage: { caps: [], monthlyLimitCents: null, usedCents: 1250 }
  });
  assert.match(html, /Claude Haiku/);
  assert.match(html, /claude-haiku-5-5/);
  assert.match(html, /No managed settings are configured\./);
  assert.match(html, /\$12\.50/);
  assert.match(html, /No limit/);
  assert.doesNotMatch(html, /\$0\.00/);
});

test("served to me shows a model's id once when its display name is the id", () => {
  const html = renderServed({
    managedSettings: { state: "not-configured" },
    models: [{ displayName: "claude-haiku-5-5", id: "claude-haiku-5-5" }, { displayName: "Claude Sonnet", id: "claude-sonnet-5-5" }],
    state: "signed-in",
    usage: { caps: [], monthlyLimitCents: null, usedCents: 0 }
  });
  assert.equal(html.match(/claude-haiku-5-5/g)?.length, 1);
  assert.match(html, /Claude Sonnet/);
  assert.equal(html.match(/claude-sonnet-5-5/g)?.length, 1);
});

test("a stored key the gateway refused says so in the gateway's words", () => {
  assert.match(
    renderCaps({ result: { message: "requires write:spend_limits", reason: "key-refused", state: "unavailable" }, state: "loaded" }),
    /The gateway refused the stored admin key\. requires write:spend_limits/
  );
});

test("served to me shows each part's own fault and the settings text", () => {
  const html = renderServed({
    managedSettings: { state: "configured", text: "{\"model\":\"claude-haiku-5-5\"}" },
    models: { error: "models read failed" },
    state: "signed-in",
    usage: { error: "usage read failed" }
  });
  assert.match(html, /models read failed/);
  assert.match(html, /usage read failed/);
  assert.match(html, /<pre[^>]*>\{&quot;model&quot;:&quot;claude-haiku-5-5&quot;\}<\/pre>/);
});

test("served to me asks for a sign-in when nobody is signed in", () => {
  assert.match(renderServed({ state: "signed-out" }), /Sign in to see what this gateway serves you\./);
});
