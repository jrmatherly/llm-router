import assert from "node:assert/strict";
import test from "node:test";
import type { AppsGatewayAdminRequest, AppsGatewayAuditEvent, ManagedAppsGateway } from "@llmr/core/contracts/app.ts";
import {
  addAppsGatewayCap,
  appsGatewayCandidateListed,
  appsGatewayCapDraft,
  appsGatewayCapDraftError,
  appsGatewayCapPoolAllowed,
  appsGatewayLoadAfterRead,
  appsGatewayLoadGate,
  appsGatewayReloadEnded,
  appsGatewayRereadFailed,
  appsGatewayShowable,
  appsGatewaySignInEnded,
  appsGatewaySignInEndedRereads,
  appsGatewayUnavailableLine,
  formatCents,
  formatUsd,
  loadAppsGatewaySection,
  loadOlderAppsGatewayAudit,
  parseDollars,
  removeAppsGatewayCap,
  type AppsGatewayAdminApi,
  type AppsGatewayCapForm
} from "@llmr/ui/pages/home/shared/apps-gateway-admin.ts";

const request: AppsGatewayAdminRequest = { adminHandle: "handle-1", gatewayId: "g-1" };
const form: AppsGatewayCapForm = { amount: "", groupId: "", noLimit: false, period: "monthly", pool: "", scope: "organization", userId: "" };
const gateways: ManagedAppsGateway[] = [{ id: "a", mode: "remote", name: "A", url: "https://gw.example.test" }];

function event(id: string): AppsGatewayAuditEvent {
  return { action: "cap.create", actor: "kilgore@kilgore.trout", at: "2026-11-30T00:00:00Z", id, targetId: `cap-${id}` };
}

function fakeApi(overrides: Partial<AppsGatewayAdminApi> = {}) {
  const calls: Record<string, any[]> = {
    clearAppsGatewayAdminKey: [], createAppsGatewayCap: [], deleteAppsGatewayCap: [], getAppsGatewayAudit: [], getAppsGatewayCaps: [],
    getAppsGatewayPeople: [], getAppsGatewayServed: [], getAppsGatewaySpend: [], setAppsGatewayAdminKey: []
  };
  const api: AppsGatewayAdminApi = {
    clearAppsGatewayAdminKey: async (gatewayId) => {
      calls.clearAppsGatewayAdminKey.push(gatewayId);
      return [];
    },
    createAppsGatewayCap: async (input) => {
      calls.createAppsGatewayCap.push(input);
      return { state: "ok", value: { ...input.draft, id: "cap-1" }, via: "bearer" };
    },
    deleteAppsGatewayCap: async (input) => {
      calls.deleteAppsGatewayCap.push(input);
      return { state: "ok", value: { deleted: true }, via: "bearer" };
    },
    getAppsGatewayAudit: async (input) => {
      calls.getAppsGatewayAudit.push(input);
      return { state: "ok", value: { events: [event("3")], more: false }, via: "bearer" };
    },
    getAppsGatewayCaps: async (input) => {
      calls.getAppsGatewayCaps.push(input);
      return { state: "ok", value: { caps: [], more: false }, via: "bearer" };
    },
    getAppsGatewayPeople: async (input) => {
      calls.getAppsGatewayPeople.push(input);
      return { state: "ok", value: { identitySeen: true, more: false, period: input.period, rows: [], since: "2026-12-01T00:00:00.000Z" }, via: "bearer" };
    },
    getAppsGatewayServed: async (input) => {
      calls.getAppsGatewayServed.push(input);
      return { state: "signed-out" };
    },
    getAppsGatewaySpend: async (input) => {
      calls.getAppsGatewaySpend.push(input);
      return { state: "ok", value: { more: false, period: input.period, rows: [] }, via: "bearer" };
    },
    setAppsGatewayAdminKey: async (input) => {
      calls.setAppsGatewayAdminKey.push(input);
      return [];
    },
    ...overrides
  };
  return { api, calls };
}

test("cents are shown as dollars and no cap as no limit", () => {
  assert.equal(formatCents(12345), "$123.45");
  assert.equal(formatCents(0), "$0.00");
  assert.equal(formatCents(null), "No limit");
  assert.equal(formatUsd(1.25), "$1.25");
});

test("spend with a fraction of a cent is shown to the cent as toFixed gives it", () => {
  assert.equal(formatCents(12050.5), "$120.50");
});

test("a group or user cap without its id, and a pool of $0.00, are each refused with their own message", () => {
  assert.equal(appsGatewayCapDraftError({ ...form, amount: "5", scope: "group" }), "A group cap needs a group id.");
  assert.equal(appsGatewayCapDraftError({ ...form, amount: "5", scope: "user" }), "A user cap needs a user id.");
  for (const pool of ["0", "0.00", "0.0"]) {
    assert.equal(appsGatewayCapDraftError({ ...form, amount: "5", groupId: "authors", pool, scope: "group" }), "A pool is more than $0.00.", pool);
  }
  assert.equal(appsGatewayCapDraftError({ ...form, amount: "5", groupId: "authors", pool: "0.01", scope: "group" }), undefined);
});

test("a key the gateway answers as read-only says so in the gateway's words", () => {
  assert.equal(
    appsGatewayUnavailableLine("read-only-key", "requires write:spend_limits"),
    "The stored key is read-only. Sign in as an admin to change caps. requires write:spend_limits"
  );
  assert.equal(appsGatewayUnavailableLine("read-only-key"), "The stored key is read-only. Sign in as an admin to change caps.");
});

test("dollars typed into the form become whole cents, and anything else is refused", () => {
  assert.equal(parseDollars("123.45"), 12345);
  assert.equal(parseDollars("0.1"), 10);
  assert.equal(parseDollars(""), null);
  for (const bad of ["1.234", "-1", "abc", "1e3", " "]) assert.equal(parseDollars(bad), undefined);
});

test("a form with no amount and no-limit unticked, a group cap with no group, and a bad pool on a group's monthly cap are each refused", () => {
  const noAmount = appsGatewayCapDraftError(form);
  const noGroup = appsGatewayCapDraftError({ ...form, amount: "5", scope: "group" });
  const badPool = appsGatewayCapDraftError({ ...form, amount: "5", groupId: "authors", pool: "1.234", scope: "group" });
  for (const message of [noAmount, noGroup, badPool]) assert.equal(typeof message, "string");
  assert.equal(new Set([noAmount, noGroup, badPool]).size, 3);
  assert.equal(appsGatewayCapDraftError({ ...form, amount: "5", groupId: "authors", pool: "100", scope: "group" }), undefined);
  assert.equal(appsGatewayCapDraftError({ ...form, noLimit: true }), undefined);
});

test("an amount that is not whole cents is refused by the check and never becomes no limit", () => {
  for (const amount of ["12.345", "-5", "abc", ""]) {
    assert.equal(typeof appsGatewayCapDraftError({ ...form, amount }), "string", amount);
    assert.throws(() => appsGatewayCapDraft({ ...form, amount }), Error, amount);
  }
});

test("a pool typed for a cap that cannot have one is ignored by the check and left out of the draft", () => {
  for (const hidden of [{ ...form, amount: "5", pool: "abc" }, { ...form, amount: "5", groupId: "authors", period: "weekly" as const, pool: "100", scope: "group" as const }]) {
    assert.equal(appsGatewayCapPoolAllowed(hidden), false);
    assert.equal(appsGatewayCapDraftError(hidden), undefined);
    assert.equal("pooledBudgetCents" in appsGatewayCapDraft(hidden), false);
  }
  assert.equal(appsGatewayCapPoolAllowed({ ...form, scope: "group" }), true);
});

test("a form with no-limit ticked makes a draft with a null amount", () => {
  assert.equal(appsGatewayCapDraft({ ...form, noLimit: true }).amountCents, null);
  assert.deepEqual(appsGatewayCapDraft({ ...form, amount: "5", groupId: " authors ", pool: "100", scope: "group" }), {
    amountCents: 500,
    period: "monthly",
    pooledBudgetCents: 10000,
    scope: { groupId: "authors", type: "group" }
  });
});

test("a refused stored key is told apart from a person who is not an admin", () => {
  assert.equal(appsGatewayUnavailableLine("key-refused", "requires write:spend_limits"), "The gateway refused the stored admin key. requires write:spend_limits");
  assert.equal(appsGatewayUnavailableLine("key-refused"), "The gateway refused the stored admin key.");
  assert.equal(appsGatewayUnavailableLine("not-admin", "no"), "The gateway does not treat you as an admin. no");
});

test("a stored key whose secret is gone says to add it again", () => {
  assert.equal(appsGatewayUnavailableLine("key-missing"), "The stored admin key is missing. Remove it and add it again.");
});

test("adding a cap sends cents with the credential the caps section showed, and reloads caps, audit, spend and people", async () => {
  const { api, calls } = fakeApi();
  const result = await addAppsGatewayCap(api, request, { ...form, amount: "500", groupId: "authors", period: "monthly", scope: "group" }, { period: "weekly", via: "key" });
  assert.equal(calls.createAppsGatewayCap[0].draft.amountCents, 50000);
  assert.equal(calls.createAppsGatewayCap[0].gatewayId, "g-1");
  assert.equal(calls.createAppsGatewayCap[0].adminHandle, "handle-1");
  assert.equal(calls.createAppsGatewayCap[0].via, "key");
  assert.equal(calls.getAppsGatewayCaps.length, 1);
  assert.equal(calls.getAppsGatewayAudit.length, 1);
  assert.equal(calls.getAppsGatewayAudit[0].afterId, undefined);
  assert.deepEqual(calls.getAppsGatewaySpend, [{ ...request, period: "weekly" }]);
  assert.deepEqual(calls.getAppsGatewayPeople, [{ ...request, period: "weekly" }]);
  assert.equal(result.error, undefined);
  assert.equal(result.sections?.caps.state, "loaded");
  assert.equal(result.sections?.audit.state, "loaded");
  assert.equal(result.sections?.spend.state, "loaded");
  assert.equal(result.sections?.people.state, "loaded");
});

test("a form the check refuses sends nothing", async () => {
  const { api, calls } = fakeApi();
  const result = await addAppsGatewayCap(api, request, form, { period: "monthly", via: "bearer" });
  assert.deepEqual(result, { error: appsGatewayCapDraftError(form) });
  assert.equal(calls.createAppsGatewayCap.length, 0);
  assert.equal(calls.getAppsGatewayCaps.length, 0);
});

test("the gateway's refusal of a cap is given back as it was said", async () => {
  const { api, calls } = fakeApi({
    createAppsGatewayCap: async () => {
      throw new Error("a cap for this scope and period already exists");
    }
  });
  const result = await addAppsGatewayCap(api, request, { ...form, amount: "5" }, { period: "monthly", via: "bearer" });
  assert.deepEqual(result, { error: "a cap for this scope and period already exists" });
  assert.equal(calls.getAppsGatewayCaps.length, 0);
});

test("a create that is unavailable gives back its line and reloads the sections, so their credential line is current", async () => {
  const { api, calls } = fakeApi({ createAppsGatewayCap: async () => ({ reason: "signed-out", state: "unavailable" }) });
  const result = await addAppsGatewayCap(api, request, { ...form, amount: "5" }, { period: "monthly", via: "bearer" });
  assert.equal(result.error, "Sign in to this gateway, or store an admin key, to see this.");
  assert.equal(calls.getAppsGatewayCaps.length, 1);
  assert.equal(calls.getAppsGatewayAudit.length, 1);
  assert.equal(calls.getAppsGatewaySpend.length, 1);
  assert.equal(result.sections?.caps.state, "loaded");
});

test("removing a cap sends the credential the caps section showed, and reloads caps, audit, spend and people", async () => {
  const { api, calls } = fakeApi();
  const result = await removeAppsGatewayCap(api, request, "cap-9", { period: "daily", via: "bearer" });
  assert.equal(calls.deleteAppsGatewayCap[0].capId, "cap-9");
  assert.equal(calls.deleteAppsGatewayCap[0].via, "bearer");
  assert.equal(calls.getAppsGatewayCaps.length, 1);
  assert.equal(calls.getAppsGatewayAudit.length, 1);
  assert.equal(calls.getAppsGatewayAudit[0].afterId, undefined);
  assert.deepEqual(calls.getAppsGatewaySpend, [{ ...request, period: "daily" }]);
  assert.deepEqual(calls.getAppsGatewayPeople, [{ ...request, period: "daily" }]);
  assert.equal(result.sections.caps.state, "loaded");
  assert.equal(result.sections.audit.state, "loaded");
  assert.equal(result.sections.spend.state, "loaded");
  assert.equal(result.error, undefined);
});

test("a remove the gateway refuses says why and still reloads", async () => {
  const { api, calls } = fakeApi({ deleteAppsGatewayCap: async () => ({ reason: "read-only-key", state: "unavailable" }) });
  const result = await removeAppsGatewayCap(api, request, "cap-9", { period: "monthly", via: "key" });
  assert.equal(result.error, "The stored key is read-only. Sign in as an admin to change caps.");
  assert.equal(calls.getAppsGatewayCaps.length, 1);
  assert.equal(calls.getAppsGatewaySpend.length, 1);
});

test("a remove whose delete throws gives back the error and still reloads", async () => {
  const { api, calls } = fakeApi({
    deleteAppsGatewayCap: async () => {
      throw new Error("Error invoking remote method 'app:delete-apps-gateway-cap': Error: The gateway answered 500 to the cap delete call.");
    }
  });
  const result = await removeAppsGatewayCap(api, request, "cap-9", { period: "monthly", via: "bearer" });
  assert.equal(result.error, "The gateway answered 500 to the cap delete call.");
  assert.equal(calls.getAppsGatewayCaps.length, 1);
  assert.equal(calls.getAppsGatewayAudit.length, 1);
  assert.equal(calls.getAppsGatewaySpend.length, 1);
  assert.equal(result.sections.caps.state, "loaded");
});

test("older audit events are asked for after the last one shown, and added below it", async () => {
  const { api, calls } = fakeApi();
  const next = await loadOlderAppsGatewayAudit(api, request, { events: [event("5"), event("4")], more: true });
  assert.equal(calls.getAppsGatewayAudit[0].afterId, "4");
  assert.deepEqual(next.events.map((item) => item.id), ["5", "4", "3"]);
  assert.equal(next.more, false);
});

test("a section whose read throws is failed with the message, and one that answers is loaded", async () => {
  const failed = await loadAppsGatewaySection(async () => {
    throw new Error("Error invoking remote method 'app:get-apps-gateway-caps': Error: boom");
  });
  assert.deepEqual(failed, { error: "boom", state: "failed" });
  const loaded = await loadAppsGatewaySection(async () => ({ reason: "no-admin-api" as const, state: "unavailable" as const }));
  assert.deepEqual(loaded, { result: { reason: "no-admin-api", state: "unavailable" }, state: "loaded" });
});

test("a sign-in that ended is told apart from never having signed in", () => {
  assert.equal(appsGatewaySignInEnded("handle-1", { reason: "signed-out", state: "unavailable" }), true);
  assert.equal(appsGatewaySignInEnded("handle-1", { state: "signed-out" }), true);
  assert.equal(appsGatewaySignInEnded(undefined, { reason: "signed-out", state: "unavailable" }), false);
  assert.equal(appsGatewaySignInEnded("handle-1", { reason: "not-admin", state: "unavailable" }), false);
  assert.equal(appsGatewaySignInEnded("handle-1", { state: "ok" }), false);
});

test("one handle re-reads the page once after its sign-in ended until that re-read fails, and a new handle may re-read again", () => {
  const reread = new Set<string>();
  assert.equal(appsGatewaySignInEndedRereads(reread, "handle-1"), true);
  assert.equal(appsGatewaySignInEndedRereads(reread, "handle-1"), false);
  assert.equal(appsGatewaySignInEndedRereads(reread, "handle-1"), false);
  assert.equal(appsGatewaySignInEndedRereads(reread, "handle-2"), true);
  assert.equal(appsGatewaySignInEndedRereads(reread, "handle-2"), false);
  assert.equal(appsGatewaySignInEndedRereads(reread, undefined), false);
});

test("an answer started before a newer load is not shown, and the newest load's answer is", () => {
  const gate = appsGatewayLoadGate();
  const first = gate.next();
  const second = gate.next();
  assert.equal(gate.current(), second);
  assert.equal(appsGatewayShowable(gate, first, "older"), undefined);
  assert.equal(appsGatewayShowable(gate, second, "newer"), "newer");
});

test("a reload after a cap write whose caps answer signed-out reports that the sign-in ended, and not without a handle", async () => {
  const { api } = fakeApi({ getAppsGatewayCaps: async () => ({ reason: "signed-out", state: "unavailable" }) });
  const result = await addAppsGatewayCap(api, request, { ...form, amount: "5" }, { period: "monthly", via: "bearer" });
  assert.ok(result.sections);
  assert.equal(appsGatewayReloadEnded("handle-1", result.sections), true);
  assert.equal(appsGatewayReloadEnded(undefined, result.sections), false);
  const spendOnly = await addAppsGatewayCap(fakeApi({ getAppsGatewaySpend: async () => ({ reason: "signed-out", state: "unavailable" }) }).api, request, { ...form, amount: "5" }, { period: "monthly", via: "bearer" });
  assert.ok(spendOnly.sections);
  assert.equal(appsGatewayReloadEnded("handle-1", spendOnly.sections), true);
  const peopleOnly = await addAppsGatewayCap(fakeApi({ getAppsGatewayPeople: async () => ({ reason: "signed-out", state: "unavailable" }) }).api, request, { ...form, amount: "5" }, { period: "monthly", via: "bearer" });
  assert.ok(peopleOnly.sections);
  assert.equal(appsGatewayReloadEnded("handle-1", peopleOnly.sections), true);
  const fine = await addAppsGatewayCap(fakeApi().api, request, { ...form, amount: "5" }, { period: "monthly", via: "bearer" });
  assert.ok(fine.sections);
  assert.equal(appsGatewayReloadEnded("handle-1", fine.sections), false);
});

test("a re-read that failed lets the same handle re-read the page again", () => {
  const reread = new Set<string>();
  assert.equal(appsGatewaySignInEndedRereads(reread, "handle-1"), true);
  assert.equal(appsGatewaySignInEndedRereads(reread, "handle-1"), false);
  appsGatewayRereadFailed(reread, "handle-1");
  assert.equal(appsGatewaySignInEndedRereads(reread, "handle-1"), true);
});

test("a gateway candidate is matched to a listed gateway by its host", () => {
  assert.equal(appsGatewayCandidateListed("claude-apps-gateway:gw.example.test", [{ id: "a", mode: "remote", name: "A", url: "https://GW.example.test" }]), true);
  assert.equal(appsGatewayCandidateListed("claude-apps-gateway:gw.example.test-8443", [{ id: "a", mode: "remote", name: "A", url: "https://gw.example.test:8443" }]), true);
  assert.equal(appsGatewayCandidateListed("claude-apps-gateway:other.example.test", gateways), false);
  assert.equal(appsGatewayCandidateListed("claude-code:local", gateways), false);
});

// A section that showed a token once or a publish to cancel keeps showing it through a failed read, with the error beside it.
test("a failed read after one that loaded keeps the loaded result with the error, and a first failed read shows only the error", () => {
  const loaded = { result: 1, state: "loaded" as const };
  const failed = { error: "fetch failed", state: "failed" as const };
  assert.deepEqual(appsGatewayLoadAfterRead(loaded, failed), { load: loaded, readError: "fetch failed" });
  assert.deepEqual(appsGatewayLoadAfterRead<number>({ state: "loading" }, failed), { load: failed, readError: "" });
  assert.deepEqual(appsGatewayLoadAfterRead<number>(failed, { result: 2, state: "loaded" }), { load: { result: 2, state: "loaded" }, readError: "" });
});
