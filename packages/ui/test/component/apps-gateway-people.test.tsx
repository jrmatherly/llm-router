import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { AppsGatewayPeople, AppsGatewaySpend } from "@llmr/core/contracts/app.ts";
import { SpendSection } from "@llmr/ui/pages/home/components/apps-gateway-admin.tsx";
import { PeopleSection } from "@llmr/ui/pages/home/components/apps-gateway-people.tsx";
import type { AppsGatewaySection } from "@llmr/ui/pages/home/shared/apps-gateway-admin.ts";

const noop = () => undefined;
const usage = { costUsd: 0.5, models: ["a", "b"], providers: ["p"], requests: 3, totalTokens: 1234, unpricedRequests: 0 };
const people: AppsGatewayPeople = {
  identitySeen: true,
  more: false,
  period: "monthly",
  rows: [
    { capCents: 50000, email: "kilgore@kilgore.trout", groups: ["authors", "eng"], name: "Kilgore Trout", spentCents: 1250, usage, usageBy: "id", userId: "sub-1" },
    { capCents: null, email: "billy@pilgrim.test", groups: [], spentCents: 0, usage, usageBy: "email", userId: "sub-2" },
    { capCents: null, groups: [], spentCents: 300, userId: "sub-3" }
  ],
  since: "2026-12-01T00:00:00.000Z"
};

function ok<T>(value: T): AppsGatewaySection<T> {
  return { result: { state: "ok", value, via: "bearer" }, state: "loaded" };
}

function render(section: AppsGatewaySection<AppsGatewayPeople>) {
  return renderToStaticMarkup(<PeopleSection section={section} who="kilgore@kilgore.trout" />);
}

function bodyRows(html: string) {
  return html.match(/<tbody[^>]*>(.*)<\/tbody>/)?.[1].match(/<tr[^>]*>.*?<\/tr>/g) ?? [];
}

test("people shows one row per person named by name, else e-mail, else id, with groups, spend against cap and usage", () => {
  const html = render(ok(people));
  assert.match(html, />People</);
  assert.match(html, /What the gateway reports for each person, beside what LLM Router recorded for them since 2026-12-01\./);
  const rows = bodyRows(html);
  assert.equal(rows.length, 3);
  assert.match(rows[0], />Kilgore Trout</);
  assert.match(rows[0], /authors, eng/);
  assert.match(rows[0], /\$12\.50 of \$500\.00/);
  assert.match(rows[0], /3 requests, 1,234 tokens, \$0\.50, a and b, through p/);
  assert.doesNotMatch(rows[0], /matched by e-mail/);
  assert.match(rows[1], />billy@pilgrim\.test</);
  assert.match(rows[1], /\$0\.00 <span[^>]*>No limit<\/span>/);
  assert.match(rows[1], /matched by e-mail/);
  assert.match(rows[2], />sub-3</);
  assert.match(rows[2], /No requests through LLM Router/);
});

test("people formats the cap and spend as the Spend section does", () => {
  const spend: AppsGatewaySpend = { more: false, period: "monthly", rows: people.rows };
  const spendHtml = renderToStaticMarkup(<SpendSection onPeriodChange={noop} period="monthly" section={ok(spend)} who={undefined} />);
  const peopleHtml = render(ok(people));
  for (const cell of ["$12.50 of $500.00", "$0.00 <span class=\"text-muted-foreground\">No limit</span>", "$3.00 <span class=\"text-muted-foreground\">No limit</span>"]) {
    assert.ok(spendHtml.includes(cell), cell);
    assert.ok(peopleHtml.includes(cell), cell);
  }
});

test("people is a table with column headers, inside a named region that scrolls sideways and takes focus, and has no totals row", () => {
  const html = render(ok(people));
  assert.match(html, /<div aria-label="People" class="[^"]*\boverflow-x-auto\b[^"]*" role="region" tabindex="0"><table/);
  assert.equal(html.match(/<th[^>]* scope="col"/g)?.length, 4);
  assert.doesNotMatch(html, /<tfoot/);
  assert.doesNotMatch(html, /total/i);
});

test("with no gateway user recorded, people says why and shows no usage column", () => {
  const html = render(ok({ ...people, identitySeen: false, rows: people.rows.map(({ usage: _usage, usageBy: _usageBy, ...row }) => row) }));
  assert.match(html, /LLM Router has recorded no gateway user in this period\. It records one only for a request made with a key marked as a trusted forwarder, which is how a gateway that forwards to this LLM Router is set up\./);
  assert.equal(html.match(/<th[^>]* scope="col"/g)?.length, 3);
  assert.doesNotMatch(html, /No requests through LLM Router/);
  assert.doesNotMatch(html, /aria-hidden/);
});

test("a cut list says so", () => {
  assert.match(render(ok({ ...people, more: true })), /Showing the 1,000 people with the highest spend\./);
  assert.doesNotMatch(render(ok(people)), /Showing the 1,000/);
});

test("no people says no one has made a request", () => {
  const html = render(ok({ ...people, rows: [] }));
  assert.match(html, /No one has made a request through this gateway in this period\./);
  assert.doesNotMatch(html, /<table/);
});

test("an unavailable people answer shows the line the Spend section shows for that reason", () => {
  const unavailable = { result: { message: "missing the admins group", reason: "not-admin" as const, state: "unavailable" as const }, state: "loaded" as const };
  const spendHtml = renderToStaticMarkup(<SpendSection onPeriodChange={noop} period="monthly" section={unavailable} who={undefined} />);
  const line = "The gateway does not treat you as an admin. missing the admins group";
  assert.ok(spendHtml.includes(line));
  assert.ok(render(unavailable).includes(line));
  assert.doesNotMatch(render(unavailable), /<table/);
});
