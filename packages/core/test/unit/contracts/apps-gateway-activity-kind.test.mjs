import assert from "node:assert/strict";
import test from "node:test";
import { appsGatewayActivityKind } from "@llmr/core/contracts/app.ts";

test("each event name and result maps to its kind, a refusal before a sign-in", () => {
  const cases = [
    ["auth.denied", {}, "refused"],
    ["access.denied", {}, "refused"],
    ["admin.denied", {}, "refused"],
    ["spend.blocked", {}, "refused"],
    ["desktop_bootstrap.denied", {}, "refused"],
    ["policy.blocked", {}, "refused"],
    ["session.refresh", { result: "fail" }, "refused"],
    ["device.verify", { result: "redirect" }, "sign-in"],
    ["session.mint", { result: "success" }, "sign-in"],
    ["session.mint", { result: 1 }, "sign-in"],
    ["device.deny", { result: null }, "sign-in"],
    ["inference", { status: 502 }, "request"],
    ["spend.metered", {}, "request"],
    ["admin.limit.upsert", {}, "caps"],
    ["admin.limit.delete", {}, "caps"],
    ["config.load", {}, undefined],
    ["gateway.new_thing", {}, undefined]
  ];
  for (const [evt, fields, kind] of cases) assert.equal(appsGatewayActivityKind({ evt, fields }), kind, `${evt} ${JSON.stringify(fields)}`);
});
