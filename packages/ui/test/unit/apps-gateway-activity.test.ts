import assert from "node:assert/strict";
import test from "node:test";
import type { AppsGatewayActivity, AppsGatewayActivityEvent } from "@llmr/core/contracts/app.ts";
import { appsGatewayActivityLine, type AppsGatewayActivityApi, appsGatewayActivityTime, loadAppsGatewayActivity } from "@llmr/ui/pages/home/shared/apps-gateway-activity.ts";

const at = "2026-12-03T20:07:49.793Z";
const email = "kilgore@kilgore.trout";
const sub = "sub-kilgore";

function event(evt: string, fields: AppsGatewayActivityEvent["fields"]): AppsGatewayActivityEvent {
  return { at, evt, fields };
}

const inference = event("inference", {
  email, model: "claude-sonnet-4-5-20250929", ms: 21, path: "/v1/messages", request_id: "req-1", status: 200, sub, upstream: "anthropic", upstream_cloud_request_id: null, upstream_request_id: null
});

test("a successful sign-in and a renewal name the person", () => {
  assert.deepEqual(appsGatewayActivityLine(event("session.mint", { client_ip: "127.0.0.1", email, request_id: "req-1", result: "success", sub, ttl_hours: 8 })), { what: "Signed in from 127.0.0.1", who: email });
  assert.deepEqual(appsGatewayActivityLine(event("session.refresh", { client_ip: "127.0.0.1", email, request_id: "req-1", result: "success", sub, ttl_hours: 8 })), { what: "Renewed the sign-in", who: email });
});

test("a failed renewal gives the provider's error and no person", () => {
  const failed = event("session.refresh", { answer: "invalid_grant", client_ip: "127.0.0.1", email, err: "invalid_grant (Refresh token is invalid.)", request_id: "req-1", result: "fail", step: "token_endpoint" });
  assert.deepEqual(appsGatewayActivityLine(failed), { what: "A sign-in could not be renewed: invalid_grant (Refresh token is invalid.)" });
});

test("the device sign-in steps each have their line", () => {
  assert.deepEqual(appsGatewayActivityLine(event("device.authorize", { client_ip: "127.0.0.1", request_id: "req-1", result: "success" })), { what: "A sign-in was started from 127.0.0.1" });
  assert.deepEqual(appsGatewayActivityLine(event("device.verify", { client_ip: "127.0.0.1", request_id: "req-1", result: "redirect" })), { what: "The sign-in page was opened from 127.0.0.1" });
  assert.deepEqual(appsGatewayActivityLine(event("device.verify", { client_ip: "127.0.0.1", request_id: "req-1", result: "unknown_code" })), { what: "A sign-in code from 127.0.0.1 was refused: unknown_code" });
  assert.deepEqual(appsGatewayActivityLine(event("device.callback", { client_ip: "127.0.0.1", request_id: "req-1", result: "browser_mismatch" })), { what: "A sign-in from 127.0.0.1 could not finish: browser_mismatch" });
  assert.deepEqual(
    appsGatewayActivityLine(event("device.deny", { client_ip: "127.0.0.1", request_id: "req-1", requested_at: at, requested_from: "127.0.0.1", result: "denied" })),
    { what: "A sign-in was denied" }
  );
});

test("a request names the model, the upstream, the status and the time it took", () => {
  assert.deepEqual(appsGatewayActivityLine(inference), { what: "claude-sonnet-4-5-20250929 through anthropic, 200 in 21 ms", who: email });
  assert.deepEqual(appsGatewayActivityLine(event("inference", { ...inference.fields, status: 502, upstream: null })), { what: "claude-sonnet-4-5-20250929, 502 in 21 ms", who: email });
});

test("a metered request gives its tokens and cents, by sub", () => {
  const metered = event("spend.metered", { cents: 0.0111, input_tokens: 12, model: "claude-sonnet-4-5-20250929", output_tokens: 5, request_id: "req-1", sub });
  assert.deepEqual(appsGatewayActivityLine(metered), { what: "claude-sonnet-4-5-20250929: 12 tokens in, 5 out, 0.0111 cents", who: sub });
});

test("refusals name the path or address and the reason", () => {
  assert.deepEqual(
    appsGatewayActivityLine(event("auth.denied", { client_ip: "127.0.0.1", path: "/v1/messages", reason: "invalid_token", request_id: "req-1" })),
    { what: "Refused /v1/messages from 127.0.0.1: invalid_token" }
  );
  assert.deepEqual(appsGatewayActivityLine(event("access.denied", { client_ip: "127.0.0.1", reason: "ip_denylist", request_id: "req-1" })), { what: "Refused 127.0.0.1: ip_denylist" });
  assert.deepEqual(
    appsGatewayActivityLine(event("admin.denied", { client_ip: "127.0.0.1", method: "GET", path: "/v1/organizations/spend_limits", reason: "invalid_key" })),
    { what: "Refused GET /v1/organizations/spend_limits from 127.0.0.1: invalid_key" }
  );
});

test("a request blocked by a cap names the period, whose cap, its amount and the cause", () => {
  const blocked = { cap_cents: "0", cause: "over_limit", period: "monthly", request_id: "req-1", source: "organization", sub };
  assert.deepEqual(appsGatewayActivityLine(event("spend.blocked", blocked)), { what: "Blocked by the monthly cap for Everyone, $0.00: over_limit", who: sub });
  assert.deepEqual(appsGatewayActivityLine(event("spend.blocked", { ...blocked, cap_cents: "2500", source: "user" })), { what: "Blocked by the monthly cap for user, $25.00: over_limit", who: sub });
});

test("made up, not measured: a block for a store error has no cap fields and is shown whole", () => {
  assert.deepEqual(
    appsGatewayActivityLine(event("spend.blocked", { cause: "store_error", request_id: "req-1", sub })),
    { what: "spend.blocked, cause store_error", who: sub }
  );
});

test("a cap change names the period, the scope, the amount and the admin", () => {
  const upsert = { actor: "admin-key:ops", amount: "50000", period: "monthly", scope_id: "", scope_type: "organization", target: "spl_1" };
  assert.deepEqual(appsGatewayActivityLine(event("admin.limit.upsert", upsert)), { what: "Set the monthly cap for Everyone to $500.00", who: "Admin key ops" });
  assert.deepEqual(
    appsGatewayActivityLine(event("admin.limit.upsert", { ...upsert, actor: `oidc:${sub}`, pooled_budget: null, scope_id: "eng", scope_type: "rbac_group" })),
    { what: "Set the monthly cap for Group eng to $500.00", who: sub }
  );
  assert.deepEqual(appsGatewayActivityLine(event("admin.limit.upsert", { ...upsert, amount: null, scope_id: "u-1", scope_type: "user" })), { what: "Set the monthly cap for User u-1 to No limit", who: "Admin key ops" });
  assert.deepEqual(
    appsGatewayActivityLine(event("admin.limit.delete", { actor: "admin-key:ops", period: "weekly", scope_id: "", scope_type: "organization", target: "spl_1" })),
    { what: "Removed the weekly cap for Everyone", who: "Admin key ops" }
  );
});

test("a cap change with an amount that is absent or not a number, or a scope it cannot name, is shown whole", () => {
  const upsert = { actor: "admin-key:ops", period: "monthly", scope_id: "", scope_type: "organization", target: "spl_1" };
  assert.deepEqual(appsGatewayActivityLine(event("admin.limit.upsert", upsert)), { what: "admin.limit.upsert, period monthly, scope_type organization, target spl_1", who: "Admin key ops" });
  assert.equal(appsGatewayActivityLine(event("admin.limit.upsert", { ...upsert, amount: "lots" })).what, "admin.limit.upsert, period monthly, scope_type organization, target spl_1, amount lots");
  assert.match(appsGatewayActivityLine(event("admin.limit.delete", { ...upsert, scope_type: "rbac_group" })).what, /^admin\.limit\.delete, /);
  assert.match(appsGatewayActivityLine(event("admin.limit.delete", { ...upsert, scope_type: "team" })).what, /^admin\.limit\.delete, /);
});

test("a config load names the file", () => {
  assert.deepEqual(appsGatewayActivityLine(event("config.load", { path: "/gateway/config.yaml", sha256: "abc" })), { what: "Started with the config at /gateway/config.yaml" });
});

test("an event with no words is shown by its name and its fields, without the request ids and the person", () => {
  const served = event("managed.serve", { checksum: "sha256:abc", email, policy_index: 0, request_id: "req-1", sub });
  assert.deepEqual(appsGatewayActivityLine(served), { what: "managed.serve, checksum sha256:abc, policy_index 0, sub sub-kilgore", who: email });
  assert.deepEqual(appsGatewayActivityLine(event("access.public_client", { client_ip: "203.0.113.7", request_id: "req-1" })), { what: "access.public_client, client_ip 203.0.113.7" });
  assert.deepEqual(appsGatewayActivityLine(event("policy.skipped", { flag: true, note: "", sub })), { what: "policy.skipped, flag true", who: sub });
  assert.deepEqual(appsGatewayActivityLine(event("guardrail.trace", {})), { what: "guardrail.trace" });
});

test("a known event with another result is shown whole", () => {
  assert.deepEqual(
    appsGatewayActivityLine(event("device.authorize", { client_ip: "127.0.0.1", request_id: "req-1", result: "rate_limited" })),
    { what: "device.authorize, client_ip 127.0.0.1, result rate_limited" }
  );
  assert.deepEqual(
    appsGatewayActivityLine(event("session.mint", { client_ip: "127.0.0.1", request_id: "req-1", result: "fail" })),
    { what: "session.mint, client_ip 127.0.0.1, result fail" }
  );
});

test("made up, not measured: a request with a null model is shown whole, never as null", () => {
  const line = appsGatewayActivityLine(event("inference", { ...inference.fields, model: null }));
  assert.deepEqual(line, { what: "inference, ms 21, path /v1/messages, status 200, sub sub-kilgore, upstream anthropic", who: email });
  assert.doesNotMatch(line.what, /null|undefined/);
});

test("a known event whose field is an empty string falls back", () => {
  assert.deepEqual(appsGatewayActivityLine(event("access.denied", { client_ip: "", reason: "ip_denylist" })), { what: "access.denied, reason ip_denylist" });
});

test("the section's read sends the kind only when one is chosen, and a failed read gives its error", async () => {
  const answer: AppsGatewayActivity = { events: [inference], oldestAt: at };
  const requests: unknown[] = [];
  const api: AppsGatewayActivityApi = {
    getAppsGatewayActivity: async (request) => {
      requests.push(request);
      return answer;
    }
  };
  assert.deepEqual(await loadAppsGatewayActivity(api, "g-1", undefined), { result: answer, state: "loaded" });
  assert.deepEqual(await loadAppsGatewayActivity(api, "g-1", "refused"), { result: answer, state: "loaded" });
  assert.deepEqual(requests, [{ gatewayId: "g-1" }, { gatewayId: "g-1", kind: "refused" }]);
  const failed = await loadAppsGatewayActivity({ getAppsGatewayActivity: async () => Promise.reject(new Error("This gateway is not run by LLM Router.")) }, "g-1", undefined);
  assert.equal(failed.state, "failed");
  assert.match(failed.state === "failed" ? failed.error : "", /This gateway is not run by LLM Router\./);
});

test("an event named like an object's own property takes the fallback row", () => {
  for (const name of ["constructor", "__proto__", "toString", "valueOf", "hasOwnProperty"]) {
    assert.deepEqual(appsGatewayActivityLine(event(name, { client_ip: "127.0.0.1" })), { what: `${name}, client_ip 127.0.0.1` }, name);
  }
});

test("cents that are not whole digits take the fallback row, never $NaN", () => {
  const upsert = appsGatewayActivityLine(event("admin.limit.upsert", { actor: "admin-key:ops", amount: "5a", period: "monthly", scope_id: "", scope_type: "organization" }));
  assert.match(upsert.what, /^admin\.limit\.upsert, /);
  const blocked = appsGatewayActivityLine(event("spend.blocked", { cap_cents: "5a", cause: "over_limit", period: "monthly", source: "organization", sub }));
  assert.match(blocked.what, /^spend\.blocked, /);
  assert.doesNotMatch(`${upsert.what} ${blocked.what}`, /NaN/);
});

test("the fallback row leaves out the upstream and cloud request ids", () => {
  assert.deepEqual(
    appsGatewayActivityLine(event("gateway.new_thing", { upstream_cloud_request_id: "cloud-1", upstream_request_id: "up-1", what: "x" })),
    { what: "gateway.new_thing, what x" }
  );
});

test("a cap change for a user with no scope id takes the fallback row", () => {
  const line = appsGatewayActivityLine(event("admin.limit.upsert", { actor: "admin-key:ops", amount: "50000", period: "monthly", scope_type: "user" }));
  assert.match(line.what, /^admin\.limit\.upsert, /);
  assert.doesNotMatch(line.what, /undefined/);
});

test("a renewal with an error result reads as could not be renewed", () => {
  const failed = event("session.refresh", { client_ip: "127.0.0.1", email, err: "server_error", request_id: "req-1", result: "error" });
  assert.deepEqual(appsGatewayActivityLine(failed), { what: "A sign-in could not be renewed: server_error" });
});

test("a time is shown in local form, and a value that is not a time as it is", () => {
  assert.equal(appsGatewayActivityTime(at), new Date(at).toLocaleString());
  assert.equal(appsGatewayActivityTime("not a time"), "not a time");
});
