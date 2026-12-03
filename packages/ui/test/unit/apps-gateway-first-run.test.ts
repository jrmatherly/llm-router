import assert from "node:assert/strict";
import test from "node:test";
import type { OwnedAppsGatewayDraft, OwnedAppsGatewayDraftCheck } from "@llmr/core/contracts/app.ts";
import {
  appsGatewayKindOptions, checkOwnedAppsGatewayForm, createOwnedAppsGatewayFromForm, emptyOwnedAppsGatewayForm, type OwnedAppsGatewayForm, ownedAppsGatewayCheckLines,
  ownedAppsGatewayCreateReady, ownedAppsGatewayDraft
} from "@llmr/ui/pages/home/shared/apps-gateway-first-run.ts";

const form: OwnedAppsGatewayForm = {
  ...emptyOwnedAppsGatewayForm,
  adminGroups: " admins, ops ,,",
  anthropicKey: "sk-ant-secret",
  binaryPath: " ",
  clientId: " client ",
  clientSecret: "client-secret",
  issuer: " https://idp.example.test ",
  name: " Team ",
  port: "18080",
  postgresUrl: "postgres://user:pw@db/gw"
};

test("the upstream defaults to this LLM Router", () => {
  assert.equal(emptyOwnedAppsGatewayForm.upstream, "llmr");
});

test("a form becomes a draft with trimmed values, a numeric port and the groups split", () => {
  assert.deepEqual(ownedAppsGatewayDraft(form), {
    adminGroups: ["admins", "ops"],
    clientId: "client",
    clientSecret: "client-secret",
    issuer: "https://idp.example.test",
    name: "Team",
    port: 18080,
    postgresUrl: "postgres://user:pw@db/gw",
    upstream: { kind: "llmr" }
  } satisfies OwnedAppsGatewayDraft);
  const anthropic = ownedAppsGatewayDraft({ ...form, binaryPath: " /opt/claude ", upstream: "anthropic" });
  assert.deepEqual(anthropic.upstream, { apiKey: "sk-ant-secret", kind: "anthropic" });
  assert.equal(anthropic.binaryPath, "/opt/claude");
});

test("Create is allowed only after a check that found no problem and a file that passed or was not checked", () => {
  const checked = (result: OwnedAppsGatewayDraftCheck) => ({ result, state: "checked" as const });
  assert.equal(ownedAppsGatewayCreateReady({ state: "idle" }), false);
  assert.equal(ownedAppsGatewayCreateReady({ state: "checking" }), false);
  assert.equal(ownedAppsGatewayCreateReady({ error: "down", state: "failed" }), false);
  assert.equal(ownedAppsGatewayCreateReady(checked({ problems: ["The port is taken."] })), false);
  assert.equal(ownedAppsGatewayCreateReady(checked({ check: { ok: false, output: "bad" }, problems: [] })), false);
  assert.equal(ownedAppsGatewayCreateReady(checked({ check: { ok: true, output: "ok" }, problems: [] })), true);
  assert.equal(ownedAppsGatewayCreateReady(checked({ problems: [] })), true);
});

test("a check sends the draft and answers its result, or the error it failed with", async () => {
  const sent: OwnedAppsGatewayDraft[] = [];
  const result: OwnedAppsGatewayDraftCheck = { problems: [] };
  assert.deepEqual(
    await checkOwnedAppsGatewayForm({ checkOwnedAppsGatewayDraft: async (draft) => {
      sent.push(draft);
      return result;
    } }, form),
    { result, state: "checked" }
  );
  assert.deepEqual(sent, [ownedAppsGatewayDraft(form)]);
  const failed = await checkOwnedAppsGatewayForm({ checkOwnedAppsGatewayDraft: async () => { throw new Error("LLM Router is stopping."); } }, form);
  assert.equal(failed.state, "failed");
  assert.match(failed.state === "failed" ? failed.error : "", /LLM Router is stopping\./);
});

test("Create sends the draft and clears every secret field, whether it worked or not", async () => {
  const sent: OwnedAppsGatewayDraft[] = [];
  const done = await createOwnedAppsGatewayFromForm(async (draft) => {
    sent.push(draft);
    return undefined;
  }, form);
  assert.deepEqual(sent, [ownedAppsGatewayDraft(form)]);
  assert.equal(done.error, undefined);
  const failed = await createOwnedAppsGatewayFromForm(async () => "The key could not be written.", form);
  assert.equal(failed.error, "The key could not be written.");
  for (const after of [done.form, failed.form]) {
    assert.equal(after.clientSecret, "");
    assert.equal(after.postgresUrl, "");
    assert.equal(after.anthropicKey, "");
    assert.equal(after.name, form.name);
    assert.equal(after.issuer, form.issuer);
  }
});

test("the check names the binary it found, and says when the file was not checked", () => {
  assert.deepEqual(ownedAppsGatewayCheckLines({ binary: { path: "/usr/local/bin/claude", version: "2.1.400" }, problems: [] }), [
    "Found claude 2.1.400 at /usr/local/bin/claude.",
    "This claude cannot check a config file, so LLM Router did not check it."
  ]);
  assert.deepEqual(ownedAppsGatewayCheckLines({ binary: { path: "/c", version: "1" }, check: { ok: true, output: "" }, problems: [] }), ["Found claude 1 at /c."]);
  assert.deepEqual(ownedAppsGatewayCheckLines({ problems: ["No claude was found."] }), []);
});

test("both kinds are offered off Windows, and on Windows only a running one, with why", () => {
  assert.deepEqual(appsGatewayKindOptions("darwin").options.map((option) => option.label), ["One that is already running", "One that LLM Router runs"]);
  const windows = appsGatewayKindOptions("win32");
  assert.deepEqual(windows.options.map((option) => option.value), ["remote"]);
  assert.equal(windows.note, "LLM Router does not run a gateway on Windows, so only one that is already running can be added.");
  assert.equal(appsGatewayKindOptions(undefined).note, undefined);
});
