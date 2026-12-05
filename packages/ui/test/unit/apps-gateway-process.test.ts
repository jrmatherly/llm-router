import assert from "node:assert/strict";
import test from "node:test";
import type { AppInfo, AppsGatewayEvent, AppsGatewayProcessView, GatewayProviderConfig, ManagedAppsGateway } from "@llmr/core/contracts/app.ts";
import { appsGatewayBadge } from "@llmr/ui/pages/home/shared/apps-gateway.ts";
import {
  appsGatewayActorLabel, appsGatewayEventWords, appsGatewayOnQuitChoice, appsGatewayProcessLines, appsGatewayProcessUpdate, appsGatewayProviderNames, appsGatewayRemoveLines, appsGatewayRestartsLine,
  type AppsGatewayProcessApi, loadAppsGatewayProcess, removeOwnedAppsGateway, runAppsGatewayProcessAct, setAppsGatewayOnQuit
} from "@llmr/ui/pages/home/shared/apps-gateway-process.ts";

const since = Date.UTC(2026, 11, 3, 9, 0, 0);
const at = "2026-12-03T09:05:00.000Z";
const owned: ManagedAppsGateway = { id: "g-1", mode: "owned", name: "Team", stateDir: "/data/apps-gateways/g-1", url: "http://127.0.0.1:18080" };
const view: AppsGatewayProcessView = { events: [], loopbackAllowed: false, process: { restarts: 0, since, state: "stopped" }, tail: [] };

function event(action: AppsGatewayEvent["action"], outcome: string): AppsGatewayEvent {
  return { action, actor: { kind: "supervisor" }, at, outcome };
}

function fakeApi(calls: string[], overrides: Partial<AppsGatewayProcessApi> = {}): AppsGatewayProcessApi {
  return {
    getAppInfo: async () => ({ platform: "darwin" }) as AppInfo,
    getAppsGatewayProcess: async ({ gatewayId }) => {
      calls.push(`read:${gatewayId}`);
      return view;
    },
    removeOwnedAppsGateway: async (request) => {
      calls.push(`remove:${request.gatewayId}:${request.adminHandle ?? "none"}`);
      return { apiKeys: [], gateways: [] };
    },
    setAppsGatewayOnQuit: async (request) => {
      calls.push(`on-quit:${request.gatewayId}:${request.onQuit ?? "follow"}`);
      return [];
    },
    startAppsGateway: async (request) => {
      calls.push(`start:${request.gatewayId}:${request.adminHandle ?? "none"}`);
      return { restarts: 0, since, state: "running" };
    },
    stopAppsGateway: async (request) => {
      calls.push(`stop:${request.gatewayId}:${request.adminHandle ?? "none"}`);
      return { restarts: 0, since, state: "stopped" };
    },
    ...overrides
  };
}

test("a publish and a rollback name their version and why no admin was needed, and other events their action", () => {
  const publish = (action: AppsGatewayEvent["action"], basis?: AppsGatewayEvent["basis"]): AppsGatewayEvent => ({ ...event(action, "ok"), ...(basis ? { basis } : {}), version: 4 });
  assert.equal(appsGatewayEventWords(publish("publish", "admin")), "published version 4 as a gateway admin");
  assert.equal(appsGatewayEventWords(publish("publish", "gateway-down")), "published version 4 without an admin, because the gateway was down");
  assert.equal(appsGatewayEventWords(publish("publish", "no-admin-group")), "published version 4 without an admin, because the gateway names no admin group");
  assert.equal(appsGatewayEventWords(publish("rollback", "sign-in-failing")), "rolled back with version 4 without an admin, because sign-in was failing");
  assert.equal(appsGatewayEventWords(publish("publish")), "published version 4");
  assert.equal(appsGatewayEventWords({ ...event("publish", "ok"), basis: "admin" }), "published as a gateway admin");
  assert.equal(appsGatewayEventWords({ ...event("rollback", "ok"), basis: "admin" }), "rolled back as a gateway admin");
  assert.equal(appsGatewayEventWords(event("rollback", "ok")), "rolled back");
  assert.equal(appsGatewayEventWords(event("stop", "Stopped.")), "stop");
});

test("a publish or a rollback shows the first 8 characters of its document and how it ended", () => {
  const hash = `1a2b3c4d${"e".repeat(56)}`;
  const publish = (action: AppsGatewayEvent["action"], result: string): AppsGatewayEvent => ({
    ...event(action, "ok"), basis: "admin", detail: JSON.stringify({ document: hash, result }), version: 4
  });
  assert.equal(appsGatewayEventWords(publish("publish", "published")), "published version 4 as a gateway admin, document 1a2b3c4d");
  assert.equal(appsGatewayEventWords(publish("publish", "failed")), "tried to publish version 4 as a gateway admin, document 1a2b3c4d, and it failed");
  assert.equal(appsGatewayEventWords(publish("publish", "outage")), "tried to publish version 4 as a gateway admin, document 1a2b3c4d, and it ended in an outage");
  assert.equal(appsGatewayEventWords(publish("publish", "fault")), "tried to publish version 4 as a gateway admin, document 1a2b3c4d, and it failed with an error");
  assert.equal(appsGatewayEventWords(publish("rollback", "published")), "rolled back with version 4 as a gateway admin, document 1a2b3c4d");
  assert.equal(appsGatewayEventWords(publish("rollback", "fault")), "tried to roll back with version 4 as a gateway admin, document 1a2b3c4d, and it failed with an error");
});

test("a publish that waits for a supervisor does not read as published", () => {
  const hash = `1a2b3c4d${"e".repeat(56)}`;
  const waiting = (action: AppsGatewayEvent["action"]): AppsGatewayEvent => ({ ...event(action, "ok"), basis: "admin", detail: JSON.stringify({ document: hash, result: "waiting" }), version: 4 });
  assert.equal(appsGatewayEventWords(waiting("publish")), "asked to publish version 4 as a gateway admin, document 1a2b3c4d, and it waits for a supervisor to try it");
  assert.equal(appsGatewayEventWords(waiting("rollback")), "asked to roll back with version 4 as a gateway admin, document 1a2b3c4d, and it waits for a supervisor to try it");
});

test("each basis reads as a reason, LLM Router's and the first supervisor's among them", () => {
  const publish = (basis: AppsGatewayEvent["basis"]): AppsGatewayEvent => ({ ...event("publish", "ok"), basis, version: 4 });
  assert.equal(appsGatewayEventWords(publish("llmr")), "published version 4 because LLM Router sent it");
  assert.equal(appsGatewayEventWords({ ...event("supervisor-add", "Added the supervisor edge-1."), actor: { kind: "operator" }, basis: "first-supervisor" }), "added a supervisor without an admin, because the gateway had never had a supervisor");
  assert.equal(appsGatewayEventWords({ ...event("supervisor-add", "Added the supervisor edge-2."), basis: "admin" }), "added a supervisor as a gateway admin");
  assert.equal(appsGatewayEventWords({ ...event("supervisor-revoke", "Revoked the supervisor edge-1."), basis: "gateway-down" }), "revoked a supervisor without an admin, because the gateway was down");
});

test("a publish whose basis rested on a supervisor's report names it", () => {
  const detail = JSON.stringify({ document: "a".repeat(64), result: "waiting", supervisor: "edge-1" });
  assert.equal(
    appsGatewayEventWords({ ...event("publish", "ok"), basis: "sign-in-failing", detail, version: 4 }),
    "asked to publish version 4 without an admin, because sign-in was failing on edge-1, document aaaaaaaa, and it waits for a supervisor to try it"
  );
});

test("a claim, a verdict and a cancel each have their line, and the actor label names the supervisor", () => {
  const turnEvent = (action: "claim" | "verdict", result: string, turn: string): AppsGatewayEvent => ({
    ...event(action, "ok"), actor: { kind: "remote-supervisor", name: "edge-1" }, detail: JSON.stringify({ document: "a".repeat(64), result, turn }), version: 5
  });
  assert.equal(appsGatewayActorLabel(turnEvent("claim", "waiting", "canary").actor), "edge-1");
  assert.equal(appsGatewayEventWords(turnEvent("claim", "waiting", "canary")), "took the canary's turn for version 5");
  assert.equal(appsGatewayEventWords(turnEvent("claim", "waiting", "follow")), "took a turn to follow version 5");
  assert.equal(appsGatewayEventWords(turnEvent("verdict", "published", "canary")), "ran version 5 as the canary");
  assert.equal(appsGatewayEventWords(turnEvent("verdict", "published", "follow")), "followed to version 5");
  assert.equal(appsGatewayEventWords(turnEvent("verdict", "failed", "canary")), "tried version 5 as the canary, and it failed");
  assert.equal(appsGatewayEventWords(turnEvent("verdict", "outage", "follow")), "tried to follow version 5, and it ended in an outage");
  assert.equal(appsGatewayEventWords({ ...event("verdict", "ok"), version: 5 }), "ended a turn for version 5");
  assert.equal(appsGatewayEventWords({ ...event("cancel", "ok"), actor: { email: "a@example.test", kind: "person" }, version: 5 }), "cancelled the publish of version 5");
});

test("a detail that does not parse shows no document", () => {
  const words = (detail: string) => appsGatewayEventWords({ ...event("publish", "ok"), basis: "admin", detail, version: 4 });
  for (const detail of ["not json", "null", "{}", JSON.stringify({ document: 5, result: "published" }), JSON.stringify({ document: "short", result: "published" }), JSON.stringify({ document: "a".repeat(63), result: "published" })]) {
    assert.equal(words(detail), "published version 4 as a gateway admin", detail);
  }
});

test("a result named like a property of every object shows no result words", () => {
  for (const result of ["toString", "constructor", "hasOwnProperty", "__proto__", "valueOf"]) {
    const words = appsGatewayEventWords({ ...event("publish", "ok"), basis: "admin", detail: JSON.stringify({ result }), version: 4 });
    assert.equal(words, "published version 4 as a gateway admin", result);
  }
});

test("a running process no LLM Router watches says so, with no since", () => {
  assert.deepEqual(appsGatewayProcessLines({ pid: 4242, restarts: 0, since, state: "running", unwatched: true }, []), [
    "Running as process 4242. No LLM Router is watching it, so it is not restarted if it exits. Start takes it over."
  ]);
});

test("each process state has its line", () => {
  const when = new Date(since).toLocaleString();
  assert.deepEqual(appsGatewayProcessLines({ pid: 4242, restarts: 0, since, state: "running" }, []), [`Running as process 4242 since ${when}.`]);
  assert.deepEqual(appsGatewayProcessLines({ pid: 4242, restarts: 0, since, state: "starting" }, []), ["Starting as process 4242."]);
  assert.deepEqual(appsGatewayProcessLines({ restarts: 0, since, state: "starting" }, []), ["Starting."]);
  assert.deepEqual(appsGatewayProcessLines({ restarts: 0, since, state: "stopped" }, []), ["Stopped."]);
  assert.deepEqual(appsGatewayProcessLines({ ownerPid: 77, state: "owned-elsewhere" }, []), ["Another LLM Router, pid 77, runs this gateway. Start and stop it there."]);
  assert.deepEqual(appsGatewayProcessLines({ state: "unsupported" }, []), ["LLM Router does not run a gateway on Windows."]);
});

test("a crash shows how the process ended and when the next try is", () => {
  const next = since + 4000;
  assert.deepEqual(
    appsGatewayProcessLines({ lastExit: { code: 1, signal: null }, nextStartAt: next, restarts: 2, since, state: "crashed" }, [event("restart", "ignored")]),
    ["Crashed.", "It exited with code 1.", `LLM Router tries again at ${new Date(next).toLocaleString()}.`]
  );
  assert.deepEqual(appsGatewayProcessLines({ lastExit: { code: null, signal: "SIGKILL" }, restarts: 0, since, state: "crashed" }, []), ["Crashed.", "It was ended by SIGKILL."]);
});

test("a crash with no exit and no next try gives the outcome of the newest start or restart as its reason", () => {
  const events = [event("stop", "stopped"), event("restart", "port in use"), event("start", "running")];
  assert.deepEqual(appsGatewayProcessLines({ restarts: 0, since, state: "crashed" }, events), ["Crashed.", "port in use"]);
  assert.deepEqual(appsGatewayProcessLines({ restarts: 0, since, state: "crashed" }, [event("stop", "stopped")]), ["Crashed."]);
  assert.deepEqual(appsGatewayProcessLines({ restarts: 0, since, state: "crashed" }, [event("start", "refused")]), ["Crashed.", "refused"]);
});

test("a crash takes no reason from a start or restart older than the crash", () => {
  const older = { ...event("start", "Running, pid 123."), at: new Date(since - 1000).toISOString() };
  assert.deepEqual(appsGatewayProcessLines({ restarts: 0, since, state: "crashed" }, [older]), ["Crashed."]);
});

test("a crash with a next try and no exit says when it tries again", () => {
  const next = since + 4000;
  assert.deepEqual(appsGatewayProcessLines({ nextStartAt: next, restarts: 0, since, state: "crashed" }, []), ["Crashed.", `LLM Router tries again at ${new Date(next).toLocaleString()}.`]);
});

test("the restart count is labelled as counted since LLM Router started", () => {
  assert.equal(appsGatewayRestartsLine({ restarts: 3, since, state: "running" }), "Automatic restarts since LLM Router started: 3");
  assert.equal(appsGatewayRestartsLine({ restarts: 0, since, state: "crashed" }), "Automatic restarts since LLM Router started: 0");
  assert.equal(appsGatewayRestartsLine({ ownerPid: 77, state: "owned-elsewhere" }), undefined);
  assert.equal(appsGatewayRestartsLine({ state: "unsupported" }), undefined);
});

test("an event names who acted: the person, the operator, LLM Router or a remote supervisor by its name", () => {
  assert.equal(appsGatewayActorLabel({ email: "kilgore@kilgore.trout", kind: "person", sub: "sub-1" }), "kilgore@kilgore.trout");
  assert.equal(appsGatewayActorLabel({ kind: "person", sub: "sub-1" }), "sub-1");
  assert.equal(appsGatewayActorLabel({ kind: "person" }), "A signed-in person");
  assert.equal(appsGatewayActorLabel({ kind: "operator" }), "Operator");
  assert.equal(appsGatewayActorLabel({ kind: "supervisor" }), "LLM Router");
  assert.equal(appsGatewayActorLabel({ kind: "remote-supervisor", name: "edge-1" }), "edge-1");
});

test("the badge reads Starting, Stopped or Crashed for an owned gateway's states", () => {
  assert.equal(appsGatewayBadge({ state: "starting" }), "Starting");
  assert.equal(appsGatewayBadge({ state: "stopped" }), "Stopped");
  assert.equal(appsGatewayBadge({ detail: "port in use", state: "crashed" }), "Crashed");
});

test("the section's read asks for the process and the platform, and a failed read gives its error", async () => {
  const calls: string[] = [];
  assert.deepEqual(await loadAppsGatewayProcess(fakeApi(calls), "g-1"), { result: { platform: "darwin", view }, state: "loaded" });
  assert.deepEqual(calls, ["read:g-1"]);
  const failed = await loadAppsGatewayProcess(fakeApi([], { getAppsGatewayProcess: async () => Promise.reject(new Error("This gateway is not run by LLM Router.")) }), "g-1");
  assert.equal(failed.state, "failed");
  assert.match(failed.state === "failed" ? failed.error : "", /This gateway is not run by LLM Router\./);
});

test("Start and Stop send the request with the admin handle, then read the section again", async () => {
  const calls: string[] = [];
  const started = await runAppsGatewayProcessAct(fakeApi(calls), "start", { adminHandle: "h-1", gatewayId: "g-1" });
  assert.deepEqual(calls, ["start:g-1:h-1", "read:g-1"]);
  assert.equal(started.error, undefined);
  assert.equal(started.load.state, "loaded");
  calls.length = 0;
  await runAppsGatewayProcessAct(fakeApi(calls), "stop", { gatewayId: "g-1" });
  assert.deepEqual(calls, ["stop:g-1:none", "read:g-1"]);
});

test("a Start that is refused gives its error and still reads the section again", async () => {
  const calls: string[] = [];
  const api = fakeApi(calls, { startAppsGateway: async () => Promise.reject(new Error("Another LLM Router, pid 77, runs this gateway.")) });
  const result = await runAppsGatewayProcessAct(api, "start", { gatewayId: "g-1" });
  assert.match(result.error ?? "", /pid 77/);
  assert.deepEqual(calls, ["read:g-1"]);
  assert.equal(result.load.state, "loaded");
});

test("only the newest read sets the section, an act's error survives a newer read, and a plain read leaves the error alone", () => {
  const load = { result: { platform: "darwin", view }, state: "loaded" } as const;
  assert.deepEqual(appsGatewayProcessUpdate({ error: "refused", load }, { act: true, latest: false }), { error: "refused" });
  assert.deepEqual(appsGatewayProcessUpdate({ error: "refused", load }, { act: true, latest: true }), { error: "refused", load });
  assert.deepEqual(appsGatewayProcessUpdate({ load }, { act: true, latest: true }), { error: "", load });
  assert.deepEqual(appsGatewayProcessUpdate({ load }, { act: false, latest: true }), { load });
  assert.deepEqual(appsGatewayProcessUpdate({ load }, { act: false, latest: false }), {});
});

test("the quit choice maps to the stored setting, and follow clears it", async () => {
  assert.equal(appsGatewayOnQuitChoice(owned), "follow");
  assert.equal(appsGatewayOnQuitChoice({ ...owned, onQuit: "stop" }), "stop");
  assert.equal(appsGatewayOnQuitChoice({ ...owned, onQuit: "leave" }), "leave");
  const calls: string[] = [];
  const persist = async (write: () => Promise<unknown>) => {
    await write();
    return undefined;
  };
  for (const choice of ["stop", "leave", "follow"] as const) await setAppsGatewayOnQuit(persist, fakeApi(calls), "g-1", choice);
  assert.deepEqual(calls, ["on-quit:g-1:stop", "on-quit:g-1:leave", "on-quit:g-1:follow"]);
});

test("Remove goes through removeOwnedAppsGateway with the admin handle, and its error comes back", async () => {
  const calls: string[] = [];
  const persist = async (write: () => Promise<unknown>) => {
    await write();
    return "refused";
  };
  assert.equal(await removeOwnedAppsGateway(persist, fakeApi(calls), { adminHandle: "h-1", gatewayId: "g-1" }), "refused");
  assert.deepEqual(calls, ["remove:g-1:h-1"]);
});

test("a provider uses the gateway when its base address is the gateway's address", () => {
  const providers = [
    { api_base_url: "http://127.0.0.1:18080", models: [], name: "Team apps" },
    { baseUrl: "http://127.0.0.1:18080/v1/", models: [], name: "Team v1" },
    { api_base_url: "http://127.0.0.1:180800", models: [], name: "Other port" },
    { api_base_url: "https://api.anthropic.com", models: [], name: "Anthropic" }
  ] satisfies GatewayProviderConfig[];
  assert.deepEqual(appsGatewayProviderNames(providers, "http://127.0.0.1:18080"), ["Team apps", "Team v1"]);
});

test("the removal says what it deletes, and names the providers it leaves in place", () => {
  const deletes = "Removing this gateway stops its process and deletes its config, its secrets, its sign-in, the API key made for it, its folder and its history of events.";
  assert.deepEqual(appsGatewayRemoveLines([]), [deletes]);
  assert.deepEqual(appsGatewayRemoveLines(["Team apps"]), [deletes, "The provider Team apps uses this gateway and is left in place."]);
  assert.deepEqual(appsGatewayRemoveLines(["A", "B"]), [deletes, "The providers A and B use this gateway and are left in place."]);
});
