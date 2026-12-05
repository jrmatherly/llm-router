import assert from "node:assert/strict";
import test from "node:test";
import {
  type AppsGatewayDocument, type AppsGatewayPublishResult, type AppsGatewayVersion, type AppsGatewayVersions, type AppsGatewayVersionState, appsGatewayEditorsVersion
} from "@llmr/core/contracts/app.ts";
import {
  appsGatewayConfigChanged, appsGatewayConfirmation, appsGatewayConfirmRequest, appsGatewayConfigFormAfterRead, appsGatewayExportLine, appsGatewayRollbackCandidate, type AppsGatewayConfigAction, appsGatewayConfigReducer, type AppsGatewayConfigState,
  appsGatewayDraftRequest, appsGatewayDraftStale, appsGatewayPublishConfirmLines, appsGatewayPublishHint, appsGatewayPublishResultLines, appsGatewayPublishUnasked,
  appsGatewayRemoteConfigRequest, appsGatewayRollbackAfterChecks, appsGatewaySecretNameProblem, appsGatewaySigningNames, appsGatewayVersionStateLabel, appsGatewayVersionWarning, loadAppsGatewayConfig,
  newAppsGatewayRemoteConfig, parseAppsGatewayExtra
} from "@llmr/ui/pages/home/shared/apps-gateway-config.ts";

const document: AppsGatewayDocument = {
  adminGroups: ["ops"],
  autoIncludeBuiltinModels: true,
  drainSeconds: 25,
  extra: {},
  listen: { host: "127.0.0.1", port: 18080 },
  oidc: { allowedEmailDomains: ["example.test"], allowedGroups: [], clientId: "llmr", clientSecretRef: "ref-client", issuer: "https://idp.example.test" },
  session: { jwtSecretRefs: ["ref-jwt-1", "ref-jwt-2"], ttlHours: 8 },
  store: { postgresUrlRef: "ref-postgres" },
  upstream: { kind: "llmr" }
};

function version(number: number, state: AppsGatewayVersionState, overrides: Partial<AppsGatewayVersion> = {}): AppsGatewayVersion {
  return { createdAt: "2026-12-04T09:00:00.000Z", document, number, sha256: "a".repeat(64), state, updatedAt: "2026-12-04T09:00:00.000Z", ...overrides };
}

function run(state: AppsGatewayConfigState, ...actions: AppsGatewayConfigAction[]): AppsGatewayConfigState {
  return actions.reduce(appsGatewayConfigReducer, state);
}

const loaded = loadAppsGatewayConfig(version(3, "draft", { note: "longer sessions", updatedAt: "2026-12-04T10:00:00.000Z" }));

test("a loaded draft is its own baseline and reads as unchanged", () => {
  assert.deepEqual(loaded.current, loaded.loaded);
  assert.equal(appsGatewayConfigChanged(loaded), false);
  assert.equal(loaded.current.clientId, "llmr");
  assert.equal(loaded.current.drainSeconds, "25");
  assert.equal(loaded.current.ttlHours, "8");
  assert.equal(loaded.current.extra, "");
  assert.equal(loaded.current.note, "longer sessions");
  assert.deepEqual(loaded.current.signing, { rotate: false, secrets: ["kept", "kept"] });
  assert.deepEqual(loaded.current.secrets, { clientSecret: { state: "kept" }, postgresUrl: { state: "kept" } });
});

test("a load replaces the state, so what was edited before is dropped", () => {
  const edited = run(loaded, { field: "clientId", type: "field", value: "other" });
  const reloaded = appsGatewayConfigReducer(edited, { type: "load", version: version(4, "draft") });
  assert.equal(reloaded.current.clientId, "llmr");
  assert.equal(reloaded.current.number, 4);
  assert.equal(appsGatewayConfigChanged(reloaded), false);
});

test("each field changes the form, and setting it back reads as unchanged", () => {
  for (const [field, value] of [["clientId", "other"], ["issuer", "https://idp2.example.test"], ["groupsClaim", "roles"], ["drainSeconds", "40"], ["ttlHours", "9"], ["extra", "{\"limits\":{}}"], ["note", "x"]] as const) {
    const changed = run(loaded, { field, type: "field", value });
    assert.equal(changed.current[field], value);
    assert.equal(appsGatewayConfigChanged(changed), true, field);
    assert.equal(appsGatewayConfigChanged(run(changed, { field, type: "field", value: loaded.loaded[field] })), false, field);
  }
  const off = run(loaded, { type: "auto-include", value: false });
  assert.equal(appsGatewayConfigChanged(off), true);
  assert.equal(appsGatewayConfigChanged(run(off, { type: "auto-include", value: true })), false);
});

test("the raw block is unchanged when only its spacing changes", () => {
  const withExtra = loadAppsGatewayConfig(version(3, "draft", { document: { ...document, extra: { limits: { rpm: 5 } } } }));
  assert.equal(appsGatewayConfigChanged(run(withExtra, { field: "extra", type: "field", value: "{ \"limits\": { \"rpm\": 5 } }" })), false);
  assert.equal(appsGatewayConfigChanged(run(withExtra, { field: "extra", type: "field", value: "{ \"limits\": { \"rpm\": 6 } }" })), true);
});

test("a list takes an entry and gives one up, and an empty or repeated entry is not added", () => {
  const added = run(loaded, { list: "adminGroups", type: "list-add", value: " admins " });
  assert.deepEqual(added.current.adminGroups, ["ops", "admins"]);
  assert.equal(appsGatewayConfigChanged(added), true);
  assert.deepEqual(run(added, { list: "adminGroups", type: "list-add", value: "ops" }).current.adminGroups, ["ops", "admins"]);
  assert.deepEqual(run(added, { list: "adminGroups", type: "list-add", value: "  " }).current.adminGroups, ["ops", "admins"]);
  assert.equal(appsGatewayConfigChanged(run(added, { index: 1, list: "adminGroups", type: "list-remove" })), false);
  const removed = run(loaded, { index: 0, list: "allowedEmailDomains", type: "list-remove" });
  assert.deepEqual(removed.current.allowedEmailDomains, []);
  assert.equal(appsGatewayConfigChanged(removed), true);
  assert.deepEqual(run(loaded, { list: "allowedGroups", type: "list-add", value: "eng" }).current.allowedGroups, ["eng"]);
});

test("a secret's new value is set and cleared, and an empty value keeps the saved one", () => {
  const set = run(loaded, { name: "clientSecret", type: "secret-set", value: "s3cret" });
  assert.deepEqual(set.current.secrets.clientSecret, { state: "new", value: "s3cret" });
  assert.equal(appsGatewayConfigChanged(set), true);
  assert.equal(appsGatewayConfigChanged(run(set, { name: "clientSecret", type: "secret-clear" })), false);
  assert.deepEqual(run(set, { name: "clientSecret", type: "secret-set", value: "" }).current.secrets.clientSecret, { state: "kept" });
  assert.equal(loaded.loaded.secrets.clientSecret.state, "kept");
});

test("the upstream's API key is a secret only for an Anthropic upstream", () => {
  const anthropic = loadAppsGatewayConfig(version(3, "draft", { document: { ...document, upstream: { keyRef: "ref-key", kind: "anthropic" } } }));
  assert.deepEqual(anthropic.current.secrets.upstreamApiKey, { state: "kept" });
  assert.equal(appsGatewayConfigChanged(run(anthropic, { name: "upstreamApiKey", type: "secret-set", value: "sk-ant" })), true);
  assert.deepEqual(run(loaded, { name: "upstreamApiKey", type: "secret-set", value: "sk-ant" }), loaded);
});

test("a signing secret is rotated and dropped, and the first one cannot be dropped", () => {
  const rotated = run(loaded, { rotate: true, type: "rotate" });
  assert.equal(rotated.current.signing.rotate, true);
  assert.equal(appsGatewayConfigChanged(rotated), true);
  assert.equal(appsGatewayConfigChanged(run(rotated, { rotate: false, type: "rotate" })), false);
  const dropped = run(loaded, { dropped: true, position: 1, type: "signing-drop" });
  assert.deepEqual(dropped.current.signing.secrets, ["kept", "dropped"]);
  assert.equal(appsGatewayConfigChanged(dropped), true);
  assert.equal(appsGatewayConfigChanged(run(dropped, { dropped: false, position: 1, type: "signing-drop" })), false);
  assert.deepEqual(run(loaded, { dropped: true, position: 0, type: "signing-drop" }), loaded);
  assert.deepEqual(run(loaded, { dropped: true, position: 5, type: "signing-drop" }), loaded);
});

test("the save's request carries the fields, only the new secret values, the signing changes, the note and the loaded time", () => {
  const edited = run(
    loaded,
    { field: "clientId", type: "field", value: " client " },
    { field: "ttlHours", type: "field", value: "9" },
    { field: "drainSeconds", type: "field", value: "40" },
    { field: "extra", type: "field", value: "{\"limits\": {\"rpm\": 5}}" },
    { name: "postgresUrl", type: "secret-set", value: "postgres://u:p@db/gw" },
    { rotate: true, type: "rotate" },
    { dropped: true, position: 1, type: "signing-drop" }
  );
  assert.deepEqual(appsGatewayDraftRequest(edited, "g-1"), {
    request: {
      fields: {
        adminGroups: ["ops"],
        autoIncludeBuiltinModels: true,
        drainSeconds: 40,
        extra: { limits: { rpm: 5 } },
        oidc: { allowedEmailDomains: ["example.test"], allowedGroups: [], clientId: "client", issuer: "https://idp.example.test" },
        ttlHours: 9
      },
      gatewayId: "g-1",
      note: "longer sessions",
      secrets: { postgresUrl: "postgres://u:p@db/gw" },
      signing: { drop: [1], rotate: true },
      updatedAt: "2026-12-04T10:00:00.000Z"
    }
  });
});

test("an unchanged save sends no secrets and no signing, a groups claim when one is typed, and an unreadable number as NaN", () => {
  assert.deepEqual(appsGatewayDraftRequest(loaded, "g-1"), {
    request: {
      fields: {
        adminGroups: ["ops"], autoIncludeBuiltinModels: true, drainSeconds: 25, extra: {},
        oidc: { allowedEmailDomains: ["example.test"], allowedGroups: [], clientId: "llmr", issuer: "https://idp.example.test" }, ttlHours: 8
      },
      gatewayId: "g-1",
      note: "longer sessions",
      updatedAt: "2026-12-04T10:00:00.000Z"
    }
  });
  const claim = appsGatewayDraftRequest(run(loaded, { field: "groupsClaim", type: "field", value: " roles " }), "g-1");
  assert.equal("request" in claim ? claim.request.fields.oidc.groupsClaim : undefined, "roles");
  const bad = appsGatewayDraftRequest(run(loaded, { field: "drainSeconds", type: "field", value: "1e3" }), "g-1");
  assert.ok("request" in bad && Number.isNaN(bad.request.fields.drainSeconds));
  const noNote = appsGatewayDraftRequest(run(loaded, { field: "note", type: "field", value: " " }), "g-1");
  assert.equal("request" in noNote ? noNote.request.note : "missing", undefined);
});

test("the save's request carries the lists and the built-in models as edited, not as loaded", () => {
  const edited = run(
    loaded,
    { list: "adminGroups", type: "list-add", value: "admins" },
    { list: "allowedGroups", type: "list-add", value: "eng" },
    { index: 0, list: "allowedEmailDomains", type: "list-remove" },
    { type: "auto-include", value: false }
  );
  const built = appsGatewayDraftRequest(edited, "g-1");
  assert.ok("request" in built);
  assert.deepEqual(built.request.fields.adminGroups, ["ops", "admins"]);
  assert.deepEqual(built.request.fields.oidc.allowedGroups, ["eng"]);
  assert.deepEqual(built.request.fields.oidc.allowedEmailDomains, []);
  assert.equal(built.request.fields.autoIncludeBuiltinModels, false);
});

test("a rotation alone sends only the rotation, with no list of secrets to drop", () => {
  const built = appsGatewayDraftRequest(run(loaded, { rotate: true, type: "rotate" }), "g-1");
  assert.ok("request" in built);
  assert.deepEqual(built.request.signing, { rotate: true });
});

test("a drain with a decimal goes as NaN, and a padded issuer is trimmed", () => {
  const drain = appsGatewayDraftRequest(run(loaded, { field: "drainSeconds", type: "field", value: "1.5" }), "g-1");
  assert.ok("request" in drain && Number.isNaN(drain.request.fields.drainSeconds));
  const issuer = appsGatewayDraftRequest(run(loaded, { field: "issuer", type: "field", value: "  https://idp2.example.test  " }), "g-1");
  assert.equal("request" in issuer ? issuer.request.fields.oidc.issuer : undefined, "https://idp2.example.test");
});

test("a save with a raw block that is not a JSON object answers the problem and no request", () => {
  assert.deepEqual(appsGatewayDraftRequest(run(loaded, { field: "extra", type: "field", value: "[1]" }), "g-1"), { problems: ["The raw block must be a JSON object."] });
});

test("the raw block takes a JSON object, empty text as none, and refuses the rest in the server's words", () => {
  assert.deepEqual(parseAppsGatewayExtra("{\"limits\": {\"rpm\": 5}}"), { extra: { limits: { rpm: 5 } } });
  assert.deepEqual(parseAppsGatewayExtra("  "), { extra: {} });
  for (const text of ["[]", "null", "5", "\"x\"", "{", "limits: {}"]) assert.deepEqual(parseAppsGatewayExtra(text), { problem: "The raw block must be a JSON object." }, text);
  assert.deepEqual(parseAppsGatewayExtra("{\"oidc\": {}}"), { problem: "the gateway's extra must not hold oidc: LLM Router writes that block itself" });
  assert.deepEqual(parseAppsGatewayExtra("{\"auto_include_builtin_models\": false}"), { problem: "the gateway's extra must not hold auto_include_builtin_models: LLM Router writes that block itself" });
  assert.deepEqual(parseAppsGatewayExtra("{\"managed\": {\"env\": {\"TOKEN\": \"${TOKEN}\"}}}"), { problem: "the gateway's extra must not hold \"${\"" });
  assert.deepEqual(parseAppsGatewayExtra("{\"managed\": {\"${X}\": 1}}"), { problem: "the gateway's extra must not hold \"${\"" });
  assert.deepEqual(parseAppsGatewayExtra("{\"listen\": \"${X}\"}"), { problem: "the gateway's extra must not hold \"${\"" });
});

test("each version state has its label, and a candidate reads as Publishing", () => {
  const labels: Record<AppsGatewayVersionState, string> = { active: "Active", candidate: "Publishing", draft: "Draft", failed: "Failed", superseded: "Superseded" };
  for (const [state, label] of Object.entries(labels)) assert.equal(appsGatewayVersionStateLabel(state as AppsGatewayVersionState), label);
});

test("a form opened from the active version starts with an empty note, so an edit after a rollback is not saved as the rollback", () => {
  const fromActive = loadAppsGatewayConfig(version(4, "active", { note: "Rollback to version 1" }));
  assert.equal(fromActive.current.note, "");
  const built = appsGatewayDraftRequest(fromActive, "g-1");
  assert.equal("request" in built ? built.request.note : "missing", undefined);
  assert.equal(loadAppsGatewayConfig(version(5, "draft", { note: "Rollback to version 1" })).current.note, "Rollback to version 1");
});

const restartLine = "While it restarts, connections are refused for up to 25 seconds, and a reply still streaming then is cut.";

test("the publish confirmation names the version and says what the restart costs", () => {
  assert.deepEqual(appsGatewayPublishConfirmLines({ active: version(2, "active"), candidate: version(3, "draft") }), [
    "Publish version 3? It is tried beside the live gateway first, and the gateway restarts on it only if the trial passes.",
    restartLine
  ]);
});

test("the restart's drain is the live version's, which is the process that is ended, not the candidate's", () => {
  const longer = version(3, "draft", { document: { ...document, drainSeconds: 90 } });
  assert.equal(appsGatewayPublishConfirmLines({ active: version(2, "active"), candidate: longer })[1], restartLine);
});

test("the session length takes a decimal and refuses an exponent, as the drain time refuses one", () => {
  const ttl = (value: string) => {
    const built = appsGatewayDraftRequest(run(loaded, { field: "ttlHours", type: "field", value }), "g-1");
    return "request" in built ? built.request.fields.ttlHours : undefined;
  };
  assert.equal(ttl(" 1.5 "), 1.5);
  for (const value of ["1e3", "0x10", "-2", "1.", ""]) assert.ok(Number.isNaN(ttl(value)), value);
});

test("the confirmation warns when the secret that signs today's tokens leaves the list, and not for a rotation", () => {
  const signingLine = "This version no longer holds the secret that signs today's tokens, so every access token is refused at once. A person is back when their client refreshes or signs in again.";
  const without = version(3, "draft", { document: { ...document, session: { jwtSecretRefs: ["ref-jwt-2"], ttlHours: 8 } } });
  assert.deepEqual(appsGatewayPublishConfirmLines({ active: version(2, "active"), candidate: without }).slice(2), [signingLine]);
  const rotated = version(3, "draft", { document: { ...document, session: { jwtSecretRefs: ["ref-jwt-new", "ref-jwt-1", "ref-jwt-2"], ttlHours: 8 } } });
  assert.deepEqual(appsGatewayPublishConfirmLines({ active: version(2, "active"), candidate: rotated }).slice(2), []);
});

test("the confirmation says when the candidate names no admin group", () => {
  const none = version(3, "draft", { document: { ...document, adminGroups: [] } });
  assert.deepEqual(appsGatewayPublishConfirmLines({ active: version(2, "active"), candidate: none }).slice(2), ["After this, the gateway names no admin group, and a publish will need no admin."]);
});

test("the confirmation shows the binary's version beside the live gateway's when the two differ", () => {
  const confirm = (binaryVersion: string, liveVersion?: string) =>
    appsGatewayPublishConfirmLines({ active: version(2, "active"), candidate: version(3, "draft"), preflight: { binaryVersion, ...(liveVersion ? { liveVersion } : {}) } }).slice(2);
  assert.deepEqual(confirm("2.1.340 (Claude Code)", "2.1.336"), ["The trial and the restart run claude 2.1.340 (Claude Code). The live gateway runs 2.1.336."]);
  assert.deepEqual(confirm("2.1.336 (Claude Code)", "2.1.336"), []);
  assert.deepEqual(confirm("2.1.336"), []);
});

test("the rollback's confirmation names the draft it replaces and its new secret values, and what each way a rollback stops leaves as the draft", () => {
  const keeps = "A refusal before the copy is made changes nothing. After the copy, a refusal, an outage or an error leaves the copy as the draft, and a failed trial or restart marks it Failed and leaves no draft.";
  // With no active version the confirmation holds no publish lines, so these are the rollback's own.
  const lines = (versions: AppsGatewayVersion[], newSecrets: AppsGatewayVersions["newSecrets"] = []) => appsGatewayConfirmation({ act: "rollback", number: 2, versions: listed(versions, newSecrets) })?.lines;
  assert.deepEqual(lines([version(2, "superseded")]), ["Roll back to version 2? It is copied into a new draft, which is then published.", keeps]);
  assert.deepEqual(lines([version(5, "draft", { note: "longer sessions" }), version(2, "superseded")], ["clientSecret", "signingSecret"]), [
    "Roll back to version 2? It is copied into a new draft, which is then published.",
    "This replaces the draft, version 5 (\"longer sessions\"), and the new values it holds for the client secret and a signing secret.",
    keeps
  ]);
  assert.deepEqual(lines([version(5, "draft"), version(2, "superseded")])?.[1], "This replaces the draft, version 5.");
});

test("a copy and a discard say what they do to the draft", () => {
  const lines = (act: "copy" | "discard", number: number, versions: AppsGatewayVersion[], newSecrets: AppsGatewayVersions["newSecrets"] = []) =>
    appsGatewayConfirmation({ act, number, versions: listed(versions, newSecrets) })?.lines;
  assert.deepEqual(lines("copy", 4, [version(4, "failed")]), ["Copy version 4 into a new draft?"]);
  assert.deepEqual(lines("copy", 4, [version(5, "draft"), version(4, "failed")], ["postgresUrl", "upstreamApiKey"]), [
    "Copy version 4 into the draft?",
    "This replaces the draft, version 5, and the new values it holds for the Postgres URL and the Anthropic API key."
  ]);
  assert.deepEqual(lines("discard", 5, [version(5, "draft")]), ["Discard the draft, version 5?", "This deletes the draft, version 5."]);
  assert.deepEqual(lines("discard", 5, [version(5, "draft")], ["clientSecret"]), ["Discard the draft, version 5?", "This deletes the draft, version 5, and the new values it holds for the client secret."]);
});

test("a refusal shows each message the server can give, and a stale draft says how to see the change", () => {
  const messages = [
    "Start the gateway to publish.",
    "Sign in to this gateway as an admin to publish.",
    "LLM Router could not check whether you are an admin of this gateway: fetch failed.",
    "LLM Router could not check whether you are an admin of this gateway.",
    "Another LLM Router, pid 77, runs this gateway.",
    "LLM Router does not run a gateway on Windows.",
    "LLM Router is stopping.",
    "This gateway is being removed.",
    "The gateway has no version 9.",
    "Version 3 is failed, and only the draft is published. Copy it into the draft to publish it again.",
    "Version 3 is active, and only a superseded version is rolled back to.",
    "This gateway has no active version.",
    "No claude command was found, on PATH or in ~/.local/bin.",
    "/usr/local/bin/claude --version failed: killed",
    "/usr/local/bin/claude gateway --check config failed and wrote nothing.",
    "The secret behind APPS_GATEWAY_OIDC_CLIENT_SECRET is missing.",
    "The API key this gateway forwards with was deleted."
  ];
  for (const message of messages) assert.deepEqual(appsGatewayPublishResultLines({ outcome: "refused", problems: [message] }), ["Nothing was published.", message], message);
  assert.deepEqual(appsGatewayPublishResultLines({ outcome: "refused", problems: ["config: unknown key \"lmits\"", "line 3"] }), ["Nothing was published.", "config: unknown key \"lmits\"", "line 3"]);
  assert.deepEqual(appsGatewayPublishResultLines({ outcome: "refused", problems: ["The draft changed since you opened it."] }), [
    "Nothing was published.",
    "The draft changed since you opened it.",
    "Load the draft again to see what changed."
  ]);
  assert.equal(appsGatewayDraftStale(["The draft changed since you opened it."]), true);
  assert.equal(appsGatewayDraftStale(["Start the gateway to publish."]), false);
});

const noToken = "LLM Router made the check with no token, so Activity shows it as a refused request for /v1/models with a missing token.";
const notChecked = "No check can find, before a person signs in, a wrong client secret, an upstream that does not answer, an address rule that admits no one, or admin or allowed groups that no one is in.";

test("a publish that restarted shows each check passed, failed or skipped, and what no check can find", () => {
  const result: AppsGatewayPublishResult = {
    checks: [
      { detail: "/v1/models with no token answered 401.", name: "reachable", ok: true },
      { detail: "/v1/models answered 500.", name: "models", ok: false },
      { detail: "No one is signed in.", name: "admin", ok: "skipped" }
    ],
    outcome: "published",
    restarted: true,
    version: 3
  };
  assert.deepEqual(appsGatewayPublishResultLines(result), [
    "Version 3 is live. The gateway restarted on it.",
    "Reachable with no token: passed. /v1/models with no token answered 401.",
    "Models with your sign-in: failed. /v1/models answered 500.",
    "Admin read with your sign-in: skipped. No one is signed in.",
    noToken,
    notChecked
  ]);
  const passed = appsGatewayPublishResultLines({ ...result, checks: [{ detail: "/v1/models answered 200.", name: "models", ok: true }, { detail: "The admin read answered 200.", name: "admin", ok: true }, { detail: "/v1/models with no token answered 403: an address rule blocks LLM Router.", name: "reachable", ok: false }] });
  assert.deepEqual(passed.slice(1, 4), [
    "Models with your sign-in: passed. /v1/models answered 200.",
    "Admin read with your sign-in: passed. The admin read answered 200.",
    "Reachable with no token: failed. /v1/models with no token answered 403: an address rule blocks LLM Router."
  ]);
});

test("a publish of the same config says it did not restart and shows no checks", () => {
  assert.deepEqual(appsGatewayPublishResultLines({ checks: [], outcome: "published", restarted: false, version: 3 }), ["Version 3 is live. The gateway already ran the same config, so it did not restart."]);
});

test("a failed version and an outage give the gateway's lines", () => {
  assert.deepEqual(appsGatewayPublishResultLines({ lines: ["error: postgres auth"], outcome: "failed", version: 3 }), [
    "Version 3 failed. The active version stays active. If it failed after the restart, the gateway was started again on the active version. Copy it into the draft to correct it.",
    "error: postgres auth"
  ]);
  assert.deepEqual(appsGatewayPublishResultLines({ lines: ["error: db down", "error: db down"], outcome: "outage", version: 3 }), [
    "Version 3 is the draft again. The active version failed as well, so the fault is likely outside the config, such as the database or the identity provider.",
    "The gateway may be down. If it is, LLM Router keeps starting the active version. Process shows whether it runs.",
    "error: db down",
    "error: db down"
  ]);
});

test("the version warning is silent for the editors' version and an unknown one, and says older or newer otherwise", () => {
  assert.equal(appsGatewayVersionWarning(appsGatewayEditorsVersion, appsGatewayEditorsVersion), undefined);
  assert.equal(appsGatewayVersionWarning(`${appsGatewayEditorsVersion} (Claude Code)`, appsGatewayEditorsVersion), undefined);
  assert.equal(appsGatewayVersionWarning(undefined, appsGatewayEditorsVersion), undefined);
  assert.equal(appsGatewayVersionWarning("unknown", appsGatewayEditorsVersion), undefined);
  assert.equal(
    appsGatewayVersionWarning("2.1.300", "2.1.336"),
    "The gateway runs claude 2.1.300, older than 2.1.336, the release these fields were written for. A field it does not know fails the check."
  );
  assert.equal(
    appsGatewayVersionWarning("2.2.0", "2.1.336"),
    "The gateway runs claude 2.2.0, newer than 2.1.336, the release these fields were written for. A key added since then goes in the raw block."
  );
  assert.match(appsGatewayVersionWarning("2.1.4", "2.1.336") ?? "", /older/);
});

test("Start the gateway to publish shows only for a stopped gateway, not for one running with no LLM Router watching it", () => {
  const since = Date.UTC(2026, 11, 4);
  assert.equal(appsGatewayPublishHint({ restarts: 0, since, state: "stopped" }), "Start the gateway to publish.");
  assert.equal(appsGatewayPublishHint({ pid: 4242, restarts: 0, since, state: "running", unwatched: true }), undefined);
  assert.equal(appsGatewayPublishHint({ restarts: 0, since, state: "crashed" }), undefined);
  assert.equal(appsGatewayPublishHint({ ownerPid: 77, state: "owned-elsewhere" }), undefined);
});

test("a re-read keeps what the person typed, follows a changed draft, and closes an editor whose version is gone", () => {
  const draft = version(3, "draft", { updatedAt: "2026-12-04T10:00:00.000Z" });
  const active = version(2, "active");
  const fromDraft = loadAppsGatewayConfig(draft);
  const typed = run(fromDraft, { name: "clientSecret", type: "secret-set", value: "typed" });
  assert.equal(appsGatewayConfigFormAfterRead(typed, [active]), typed);
  assert.equal(appsGatewayConfigFormAfterRead(fromDraft, [draft, active]), fromDraft);
  const newer = version(3, "draft", { updatedAt: "2026-12-04T11:00:00.000Z" });
  assert.equal(appsGatewayConfigFormAfterRead(fromDraft, [newer, active])?.loaded.updatedAt, newer.updatedAt);
  assert.equal(appsGatewayConfigFormAfterRead(undefined, [draft, active])?.loaded.number, 3);
  const fromActive = loadAppsGatewayConfig(active);
  assert.equal(appsGatewayConfigFormAfterRead(fromActive, [active]), fromActive);
  assert.equal(appsGatewayConfigFormAfterRead(fromActive, [version(2, "superseded"), version(3, "active", { updatedAt: "2026-12-04T12:00:00.000Z" })]), undefined);
  assert.equal(appsGatewayConfigFormAfterRead(fromDraft, [version(3, "active", { updatedAt: "2026-12-04T12:00:00.000Z" })]), undefined);
  assert.equal(appsGatewayConfigFormAfterRead(undefined, [active]), undefined);
});

test("a rollback publishes a copy that takes the number after every version but the draft it replaces", () => {
  const target = version(1, "superseded", { note: "first" });
  assert.deepEqual(appsGatewayRollbackCandidate(target, [version(4, "draft"), version(3, "active"), version(2, "failed"), target]), { ...target, number: 4, state: "draft" });
  assert.equal(appsGatewayRollbackCandidate(target, [version(2, "active"), target]).number, 3);
});

function listed(versions: AppsGatewayVersion[], newSecrets: AppsGatewayVersions["newSecrets"] = []): AppsGatewayVersions {
  return { editorsVersion: appsGatewayEditorsVersion, newSecrets, versions: versions.map((version) => ({ ...version, documentHash: "0".repeat(64) })) };
}

const binary = { binaryPath: "/usr/bin/claude", binaryVersion: "2.1.336 (Claude Code)" };

test("a rollback's Yes sends the draft its confirmation saw, so a draft saved after it is not replaced unseen", () => {
  const noDraft = appsGatewayConfirmation({ act: "rollback", number: 1, versions: listed([version(2, "active"), version(1, "superseded")]) });
  assert.ok(noDraft);
  assert.equal(noDraft.seen, undefined);
  assert.ok(!noDraft.lines.some((line) => line.includes("replaces the draft")));
  assert.deepEqual(appsGatewayConfirmRequest(noDraft, { adminHandle: "h", gatewayId: "g-1" }), { act: "rollback", request: { adminHandle: "h", gatewayId: "g-1", number: 1 } });
  const draft = version(3, "draft", { updatedAt: "2026-12-04T10:30:00.000Z" });
  const withDraft = appsGatewayConfirmation({ act: "rollback", number: 1, versions: listed([draft, version(2, "active"), version(1, "superseded")]) });
  assert.ok(withDraft);
  assert.equal(withDraft.seen, draft.updatedAt);
  assert.deepEqual(appsGatewayConfirmRequest(withDraft, { gatewayId: "g-1" }), { act: "rollback", request: { draftUpdatedAt: draft.updatedAt, gatewayId: "g-1", number: 1 } });
  assert.equal(appsGatewayConfirmation({ act: "rollback", number: 9, versions: listed([version(2, "active")]) }), undefined);
});

test("a rollback's confirmation ends with the publish lines of its copy, numbered after every version but the draft, and the binary of the last check", () => {
  const preflight = { ...binary, binaryVersion: "2.1.340 (Claude Code)", liveVersion: "2.1.336" };
  const asked = appsGatewayConfirmation({ act: "rollback", number: 1, preflight, versions: listed([version(4, "draft"), version(3, "active"), version(2, "failed"), version(1, "superseded")]) });
  assert.ok(asked);
  assert.deepEqual(asked.lines.slice(-3), [
    "Publish version 4? It is tried beside the live gateway first, and the gateway restarts on it only if the trial passes.",
    restartLine,
    "The trial and the restart run claude 2.1.340 (Claude Code). The live gateway runs 2.1.336."
  ]);
});

test("a publish's Yes sends the draft its confirmation described, not the one the form holds at the click", () => {
  const draft = version(3, "draft", { updatedAt: "2026-12-04T10:00:00.000Z" });
  const asked = appsGatewayConfirmation({ act: "publish", number: 3, preflight: binary, versions: listed([draft, version(2, "active")]) });
  assert.ok(asked);
  assert.equal(asked.seen, draft.updatedAt);
  assert.deepEqual(asked.lines, appsGatewayPublishConfirmLines({ active: version(2, "active"), candidate: draft, preflight: binary }));
  assert.deepEqual(appsGatewayConfirmRequest(asked, { adminHandle: "h", gatewayId: "g-1" }), {
    act: "publish",
    request: { adminHandle: "h", gatewayId: "g-1", number: 3, updatedAt: draft.updatedAt }
  });
});

test("a publish asks nothing when the check has problems, when there is no active version, or for a version that is not the draft", () => {
  const versions = listed([version(3, "draft"), version(2, "active")]);
  assert.equal(appsGatewayConfirmation({ act: "publish", number: 3, preflight: { problems: ["config: unknown key"] }, versions }), undefined);
  assert.equal(appsGatewayConfirmation({ act: "publish", number: 3, versions }), undefined);
  assert.equal(appsGatewayConfirmation({ act: "publish", number: 2, preflight: binary, versions }), undefined);
  assert.equal(appsGatewayConfirmation({ act: "publish", number: 3, preflight: binary, versions: listed([version(3, "draft")]) }), undefined);
});

test("a publish that passes the check and still asks nothing answers the server's words for the refusal it would get", () => {
  assert.equal(appsGatewayPublishUnasked(3, [version(3, "draft")]), "This gateway has no active version.");
  assert.equal(appsGatewayPublishUnasked(2, [version(3, "draft"), version(2, "active")]), "Version 2 is active, and only the draft is published. Copy it into the draft to publish it again.");
  assert.equal(appsGatewayPublishUnasked(9, [version(3, "draft"), version(2, "active")]), "The gateway has no version 9.");
});

test("a copy and a discard send only what their acts take", () => {
  const versions = listed([version(4, "draft", { updatedAt: "2026-12-04T10:00:00.000Z" }), version(3, "active"), version(2, "failed")]);
  const copy = appsGatewayConfirmation({ act: "copy", number: 2, versions });
  assert.ok(copy);
  assert.deepEqual(appsGatewayConfirmRequest(copy, { adminHandle: "h", gatewayId: "g-1" }), { act: "copy", request: { adminHandle: "h", gatewayId: "g-1", number: 2 } });
  const discard = appsGatewayConfirmation({ act: "discard", number: 4, versions });
  assert.ok(discard);
  assert.deepEqual(discard.lines, ["Discard the draft, version 4?", "This deletes the draft, version 4."]);
  assert.deepEqual(appsGatewayConfirmRequest(discard, { adminHandle: "h", gatewayId: "g-1" }), { act: "discard", request: { gatewayId: "g-1" } });
  assert.equal(appsGatewayConfirmation({ act: "discard", number: 4, versions: listed([version(3, "active")]) }), undefined);
});

test("a copy or a rollback asked over unsaved changes says they are discarded and names the secrets with new values", () => {
  const versions = listed([version(3, "active"), version(2, "failed"), version(1, "superseded")]);
  const opened = loadAppsGatewayConfig(version(3, "active"));
  const typed = run(opened, { field: "issuer", type: "field", value: "https://typed.example.test" }, { name: "clientSecret", type: "secret-set", value: "typed-secret" });
  const discarded = "The unsaved changes in the form are discarded, among them the new values for the client secret.";
  for (const [act, number] of [["copy", 2], ["rollback", 1]] as const) {
    const lines = (form?: AppsGatewayConfigState) => {
      const asked = appsGatewayConfirmation({ act, form, number, versions });
      assert.ok(asked, act);
      return asked.lines;
    };
    assert.ok(lines(typed).includes(discarded), act);
    assert.ok(!lines(typed).join(" ").includes("typed-secret"), act);
    assert.ok(!lines(opened).some((line) => line.includes("unsaved")), act);
    assert.ok(!lines().some((line) => line.includes("unsaved")), act);
  }
  const noSecret = run(opened, { field: "issuer", type: "field", value: "https://typed.example.test" });
  assert.ok(appsGatewayConfirmation({ act: "copy", form: noSecret, number: 2, versions })?.lines.includes("The unsaved changes in the form are discarded."));
});

test("a failed check offers the version before only once the list shows the published version as active", () => {
  const failed: AppsGatewayPublishResult = { checks: [{ detail: "403", name: "reachable", ok: false }], outcome: "published", restarted: true, version: 4 };
  const after = [version(4, "active"), version(3, "superseded"), version(2, "failed"), version(1, "superseded")];
  assert.equal(appsGatewayRollbackAfterChecks(failed, after), 3);
  assert.equal(appsGatewayRollbackAfterChecks(failed, [version(4, "draft"), version(3, "active"), version(2, "failed"), version(1, "superseded")]), undefined);
  assert.equal(appsGatewayRollbackAfterChecks(failed, [version(4, "candidate"), version(3, "active"), version(1, "superseded")]), undefined);
  assert.equal(appsGatewayRollbackAfterChecks({ ...failed, checks: [{ detail: "401", name: "reachable", ok: true }] }, after), undefined);
  assert.equal(appsGatewayRollbackAfterChecks({ ...failed, version: 5 }, [version(5, "active"), version(4, "failed"), version(3, "superseded")]), 3);
});

test("the export line names the file and the variables it needs, never a value", () => {
  assert.equal(
    appsGatewayExportLine(3, { envNames: ["LLMR_GATEWAY_CLIENT_SECRET", "LLMR_GATEWAY_POSTGRES_URL"], filename: "gateway-v3.yaml" }),
    "Version 3 as gateway-v3.yaml. The file names its secrets and holds none of them: set LLMR_GATEWAY_CLIENT_SECRET and LLMR_GATEWAY_POSTGRES_URL where the gateway reads it."
  );
  assert.equal(appsGatewayExportLine(1, { envNames: [], filename: "gateway-v1.yaml" }), "Version 1 as gateway-v1.yaml. The file holds no secret.");
});

const remoteDocument: AppsGatewayDocument = {
  ...document,
  listen: { host: "0.0.0.0", port: 8080, publicUrl: "https://gateway.example.test" },
  oidc: { ...document.oidc, clientSecretRef: "env:GATEWAY_SECRET_CLIENT" },
  session: { jwtSecretRefs: ["env:GATEWAY_SECRET_JWT_1", "env:GATEWAY_SECRET_JWT_0"], ttlHours: 8 },
  store: { postgresUrlRef: "env:GATEWAY_SECRET_PG" },
  upstream: { baseUrl: "https://llmr.example.test", keyRef: "env:GATEWAY_SECRET_KEY", kind: "llmr-at" }
};
const remoteLoaded = loadAppsGatewayConfig(version(3, "draft", { document: remoteDocument, updatedAt: "2026-12-04T10:00:00.000Z" }));
const nameRule = "A secret is read only from a variable named GATEWAY_SECRET_ and 1 to 48 of A to Z, 0 to 9 and _.";

test("a remote gateway's version loads its variables' names, its upstream's address, and no listen fields", () => {
  assert.deepEqual(remoteLoaded.current.remote, {
    baseUrl: "https://llmr.example.test",
    names: { clientSecret: "GATEWAY_SECRET_CLIENT", postgresUrl: "GATEWAY_SECRET_PG", upstreamApiKey: "GATEWAY_SECRET_KEY" },
    signingNames: ["GATEWAY_SECRET_JWT_1", "GATEWAY_SECRET_JWT_0"]
  });
  assert.equal(appsGatewayConfigChanged(remoteLoaded), false);
  assert.equal(loaded.current.remote, undefined);
});

test("listen, the public address and the upstream's kind change on the create only", () => {
  for (const action of [
    { field: "host", type: "remote-listen", value: "::" },
    { field: "port", type: "remote-listen", value: "9090" },
    { field: "publicUrl", type: "remote-listen", value: "https://other.example.test" },
    { kind: "anthropic", type: "remote-upstream" }
  ] as AppsGatewayConfigAction[]) {
    assert.equal(run(remoteLoaded, action), remoteLoaded, action.type);
    assert.equal(run(loaded, action), loaded, action.type);
  }
  const created = newAppsGatewayRemoteConfig("https://gateway.example.test");
  assert.deepEqual(created.current.remote?.create, { host: "0.0.0.0", port: "", publicUrl: "https://gateway.example.test" });
  assert.equal(appsGatewayConfigChanged(created), false);
  const edited = run(created, { field: "port", type: "remote-listen", value: "8080" }, { kind: "llmr-at", type: "remote-upstream" }, { type: "remote-base-url", value: "https://llmr.example.test" });
  assert.equal(edited.current.remote?.create?.port, "8080");
  assert.equal(edited.current.remote?.baseUrl, "https://llmr.example.test");
  assert.equal(appsGatewayConfigChanged(edited), true);
  assert.equal(run(edited, { kind: "anthropic", type: "remote-upstream" }).current.remote?.baseUrl, undefined);
});

test("an upstream's address changes only for LLM Router at an address", () => {
  const anthropic = loadAppsGatewayConfig(version(3, "draft", { document: { ...remoteDocument, upstream: { keyRef: "env:GATEWAY_SECRET_KEY", kind: "anthropic" } } }));
  assert.equal(run(anthropic, { type: "remote-base-url", value: "https://x.example.test" }), anthropic);
  assert.equal(run(remoteLoaded, { type: "remote-base-url", value: "https://x.example.test" }).current.remote?.baseUrl, "https://x.example.test");
});

test("a reference field takes a variable's name, and a bad one gets the rule's words", () => {
  const renamed = run(remoteLoaded, { name: "clientSecret", type: "remote-name", value: "GATEWAY_SECRET_CLIENT_2" });
  assert.equal(renamed.current.remote?.names.clientSecret, "GATEWAY_SECRET_CLIENT_2");
  assert.equal(appsGatewayConfigChanged(renamed), true);
  assert.equal(appsGatewayConfigChanged(run(renamed, { name: "clientSecret", type: "remote-name", value: "GATEWAY_SECRET_CLIENT" })), false);
  assert.equal(run(loaded, { name: "clientSecret", type: "remote-name", value: "GATEWAY_SECRET_X" }), loaded);
  for (const name of ["", "AWS_SECRET_ACCESS_KEY", "GATEWAY_SECRET_", "gateway_secret_x", "GATEWAY_SECRET_A-B", `GATEWAY_SECRET_${"A".repeat(49)}`]) {
    assert.equal(appsGatewaySecretNameProblem(name), nameRule, name);
  }
  assert.equal(appsGatewaySecretNameProblem(`GATEWAY_SECRET_${"A".repeat(48)}`), undefined);
  assert.deepEqual(appsGatewayDraftRequest(run(remoteLoaded, { name: "postgresUrl", type: "remote-name", value: "PGURL" }), "g-1"), { problems: [nameRule] });
});

test("a remote form takes no secret value and no rotation, and an owned one no added signing name", () => {
  assert.equal(run(remoteLoaded, { name: "clientSecret", type: "secret-set", value: "s3cret" }), remoteLoaded);
  assert.equal(run(remoteLoaded, { rotate: true, type: "rotate" }), remoteLoaded);
  assert.equal(run(loaded, { type: "signing-add", value: "GATEWAY_SECRET_JWT_2" }), loaded);
});

test("Add a signing secret puts a name first, a drop is refused for the first, and the request sends both", () => {
  const added = run(remoteLoaded, { type: "signing-add", value: "GATEWAY_SECRET_JWT_2" }, { dropped: true, position: 1, type: "signing-drop" }, { dropped: true, position: 0, type: "signing-drop" });
  assert.deepEqual(appsGatewaySigningNames(added), ["GATEWAY_SECRET_JWT_2", "GATEWAY_SECRET_JWT_1"]);
  assert.deepEqual(appsGatewaySigningNames(remoteLoaded), ["GATEWAY_SECRET_JWT_1", "GATEWAY_SECRET_JWT_0"]);
  assert.equal(appsGatewayConfigChanged(run(added, { type: "signing-add", value: "" }, { dropped: false, position: 1, type: "signing-drop" })), false);
  const request = appsGatewayDraftRequest(added, "g-1");
  assert.ok("request" in request);
  assert.deepEqual(request.request.signing, { add: "GATEWAY_SECRET_JWT_2", drop: [1] });
  assert.equal(request.request.secrets, undefined);
  assert.deepEqual(appsGatewayDraftRequest(run(remoteLoaded, { type: "signing-add", value: "jwt" }), "g-1"), { problems: [nameRule] });
});

test("a remote save sends only the names and the address that changed", () => {
  const unchanged = appsGatewayDraftRequest(remoteLoaded, "g-1");
  assert.ok("request" in unchanged);
  assert.equal(unchanged.request.names, undefined);
  assert.equal(unchanged.request.upstreamBaseUrl, undefined);
  assert.equal(unchanged.request.signing, undefined);
  const edited = appsGatewayDraftRequest(run(remoteLoaded, { name: "upstreamApiKey", type: "remote-name", value: "GATEWAY_SECRET_KEY_2" }, { type: "remote-base-url", value: " https://llmr2.example.test " }), "g-1");
  assert.ok("request" in edited);
  assert.deepEqual(edited.request.names, { upstreamApiKey: "GATEWAY_SECRET_KEY_2" });
  assert.equal(edited.request.upstreamBaseUrl, "https://llmr2.example.test");
});

test("the create's request carries listen, the public address, every name and the upstream", () => {
  const created = run(
    newAppsGatewayRemoteConfig("https://gateway.example.test"),
    { field: "port", type: "remote-listen", value: "8080" },
    { field: "issuer", type: "field", value: "https://idp.example.test" },
    { field: "clientId", type: "field", value: "llmr" },
    { name: "clientSecret", type: "remote-name", value: "GATEWAY_SECRET_CLIENT" },
    { name: "postgresUrl", type: "remote-name", value: "GATEWAY_SECRET_PG" },
    { name: "upstreamApiKey", type: "remote-name", value: "GATEWAY_SECRET_KEY" },
    { type: "signing-add", value: "GATEWAY_SECRET_JWT" }
  );
  assert.deepEqual(appsGatewayRemoteConfigRequest(created, "g-1"), {
    request: {
      fields: {
        adminGroups: [], autoIncludeBuiltinModels: true, drainSeconds: 25, extra: {}, listen: { host: "0.0.0.0", port: 8080 },
        oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr", issuer: "https://idp.example.test" }, publicUrl: "https://gateway.example.test", ttlHours: 8
      },
      gatewayId: "g-1",
      names: { clientSecret: "GATEWAY_SECRET_CLIENT", jwtSecret: "GATEWAY_SECRET_JWT", postgresUrl: "GATEWAY_SECRET_PG", upstreamApiKey: "GATEWAY_SECRET_KEY" },
      upstream: { kind: "anthropic" }
    }
  });
  const atLlmr = appsGatewayRemoteConfigRequest(run(created, { kind: "llmr-at", type: "remote-upstream" }, { type: "remote-base-url", value: "https://llmr.example.test" }), "g-1");
  assert.ok("request" in atLlmr);
  assert.deepEqual(atLlmr.request.upstream, { baseUrl: "https://llmr.example.test", kind: "llmr-at" });
  assert.deepEqual(appsGatewayRemoteConfigRequest(newAppsGatewayRemoteConfig("https://gateway.example.test"), "g-1"), { problems: [nameRule] });
  assert.deepEqual(appsGatewayRemoteConfigRequest(remoteLoaded, "g-1"), { problems: ["This gateway has a config already."] });
});

test("a remote publish's confirmation opens on a rendered check, names no binary, and says the replicas restart one at a time", () => {
  const versions = listed([version(3, "draft", { document: remoteDocument }), version(2, "active", { document: remoteDocument })]);
  const asked = (supervisors: number) => appsGatewayConfirmation({ act: "publish", number: 3, preflight: { rendered: true }, supervisors, versions })?.lines;
  assert.deepEqual(asked(2), [
    "Publish version 3? A supervisor tries it beside its gateway first, and restarts that gateway on it only if the trial passes. The other supervisors then follow it.",
    "The replicas restart one at a time. Each refuses connections for up to 25 seconds, and a reply still streaming then is cut."
  ]);
  assert.equal(asked(1)?.[1], "With one supervisor, its gateway is the whole gateway: connections are refused for up to 25 seconds, and a reply still streaming then is cut.");
  assert.equal(appsGatewayConfirmation({ act: "publish", number: 3, preflight: { rendered: true }, versions }), undefined);
});

test("the version warning can name whose gateway it is", () => {
  assert.equal(
    appsGatewayVersionWarning("2.1.300", "2.1.336", "edge-1's gateway"),
    "edge-1's gateway runs claude 2.1.300, older than 2.1.336, the release these fields were written for. A field it does not know fails the check."
  );
});
