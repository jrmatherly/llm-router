import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { AppsGatewayAddButton, AppsGatewayView } from "@llmr/ui/pages/home/components/apps-gateway.tsx";
import { AppsGatewayKindChoice, OwnedAppsGatewayFields } from "@llmr/ui/pages/home/components/apps-gateway-first-run.tsx";
import { emptyOwnedAppsGatewayForm, type OwnedAppsGatewayFormCheck } from "@llmr/ui/pages/home/shared/apps-gateway-first-run.ts";
import { appConfigFixture } from "../fixtures/index.ts";

const noop = () => undefined;

function renderFields(props: Partial<Parameters<typeof OwnedAppsGatewayFields>[0]> = {}) {
  return renderToStaticMarkup(
    <OwnedAppsGatewayFields busy={false} check={{ state: "idle" }} error="" form={emptyOwnedAppsGatewayForm} onChange={noop} onCheck={noop} onCreate={noop} {...props} />
  );
}

function button(html: string, label: string): string | undefined {
  return html.match(new RegExp(`<button[^>]*>(?:(?!</button>).)*${label}</button>`))?.[0];
}

function input(html: string, label: string): string | undefined {
  return html.match(new RegExp(`<input[^>]*aria-label="${label}"[^>]*>`))?.[0];
}

test("the add form asks first which kind of gateway, and keeps the address form for one already running", () => {
  const html = renderToStaticMarkup(
    <AppsGatewayView config={{ ...appConfigFixture(), appsGateways: [] }} onAddGateway={async () => undefined} onChangeKey={async () => undefined} onCreateOwnedGateway={async () => undefined} onRemoveGateway={async () => undefined} />
  );
  const kind = html.indexOf('aria-label="Which gateway"');
  assert.ok(kind >= 0);
  assert.ok(kind < html.indexOf('aria-label="Address"'));
  assert.match(html, />One that is already running</);
  assert.match(html, />One that LLM Router runs</);
});

test("on Windows the kind LLM Router runs is absent, with one line saying why", () => {
  const html = renderToStaticMarkup(<AppsGatewayKindChoice kind="remote" onKind={noop} platform="win32" />);
  assert.match(html, />One that is already running</);
  assert.doesNotMatch(html, /One that LLM Router runs/);
  assert.match(html, /LLM Router does not run a gateway on Windows, so only one that is already running can be added\./);
});

test("the form has every field, each labelled, and the secrets are password inputs", () => {
  const html = renderFields();
  for (const label of ["Name", "Port", "Issuer", "Client ID", "Client secret", "Postgres address", "Admin groups", "Path to claude"]) assert.ok(input(html, label), label);
  assert.match(html, /<select[^>]*aria-label="Upstream"/);
  for (const label of ["Client secret", "Postgres address"]) assert.match(input(html, label) ?? "", /type="password"/);
  assert.doesNotMatch(input(html, "Name") ?? "", /type="password"/);
  assert.match(renderFields({ form: { ...emptyOwnedAppsGatewayForm, upstream: "anthropic" } }), /<input[^>]*aria-label="Anthropic API key"[^>]*type="password"/);
});

test("the upstream defaults to this LLM Router and says what that means", () => {
  const html = renderFields();
  assert.match(html, /<option[^>]*value="llmr" selected="">This LLM Router<\/option>/);
  assert.match(html, /LLM Router creates a key for this gateway and trusts the user it names on each request\. Use that key for nothing else\./);
  assert.equal(input(html, "Anthropic API key"), undefined);
});

test("Create is disabled until a check passed, and a draft's problems show beside the form", () => {
  const checked = (result: Extract<OwnedAppsGatewayFormCheck, { state: "checked" }>["result"]): OwnedAppsGatewayFormCheck => ({ result, state: "checked" });
  assert.match(button(renderFields(), "Create") ?? "", / disabled=""/);
  const problems = renderFields({ check: checked({ problems: ["The port 3456 is LLM Router&#x27;s own."] }) });
  assert.match(button(problems, "Create") ?? "", / disabled=""/);
  assert.match(problems, /role="alert"[^>]*>(?:(?!<\/div>).)*The port 3456 is LLM Router/);
  assert.doesNotMatch(button(renderFields({ check: checked({ check: { ok: true, output: "config ok" }, problems: [] }) }), "Create") ?? "", / disabled=""/);
  assert.doesNotMatch(button(renderFields({ check: checked({ problems: [] }) }), "Create") ?? "", / disabled=""/);
  assert.ok(button(renderFields(), "Check"));
});

test("while a create is in flight every field and both buttons are disabled", () => {
  const form = { ...emptyOwnedAppsGatewayForm, upstream: "anthropic" as const };
  const busy = renderFields({ busy: true, check: { result: { problems: [] }, state: "checked" }, form });
  for (const label of ["Name", "Port", "Issuer", "Client ID", "Client secret", "Postgres address", "Admin groups", "Path to claude", "Anthropic API key"]) {
    assert.match(input(busy, label) ?? "", / disabled=""/, label);
  }
  assert.match(busy.match(/<select[^>]*aria-label="Upstream"[^>]*>/)?.[0] ?? "", / disabled=""/);
  for (const label of ["Check", "Create"]) assert.match(button(busy, label) ?? "", / disabled=""/, label);
  const idle = renderFields({ form });
  assert.doesNotMatch(input(idle, "Name") ?? "", / disabled=""/);
  assert.doesNotMatch(idle.match(/<select[^>]*aria-label="Upstream"[^>]*>/)?.[0] ?? "", / disabled=""/);
});

test("the check's output shows as the gateway wrote it, and a file not checked says so", () => {
  const output = "line one\n  indented: ${CLAUDE_GATEWAY_SIGNING_SECRET}\nerror: bad";
  const html = renderFields({ check: { result: { binary: { path: "/bin/claude", version: "2.1.400" }, check: { ok: false, output }, problems: [] }, state: "checked" } });
  assert.ok(html.includes(`<pre aria-label="Check output"`));
  assert.ok(html.includes(">line one\n  indented: ${CLAUDE_GATEWAY_SIGNING_SECRET}\nerror: bad</pre>"));
  assert.match(html, /Found claude 2\.1\.400 at \/bin\/claude\./);
  const unchecked = renderFields({ check: { result: { binary: { path: "/bin/claude", version: "2.1.400" }, problems: [] }, state: "checked" } });
  assert.match(unchecked, /This claude cannot check a config file, so LLM Router did not check it\./);
});

test("while an owned create is in flight the Add gateway toggle and the kind choice are disabled", () => {
  const kind = (disabled: boolean) => renderToStaticMarkup(<AppsGatewayKindChoice disabled={disabled} kind="owned" onKind={noop} platform="darwin" />).match(/<select[^>]*aria-label="Which gateway"[^>]*>/)?.[0] ?? "";
  assert.match(kind(true), / disabled=""/);
  assert.doesNotMatch(kind(false), / disabled=""/);
  assert.match(button(renderToStaticMarkup(<AppsGatewayAddButton disabled onClick={noop} />), "Add gateway") ?? "", / disabled=""/);
  assert.doesNotMatch(button(renderToStaticMarkup(<AppsGatewayAddButton disabled={false} onClick={noop} />), "Add gateway") ?? "", / disabled=""/);
});
