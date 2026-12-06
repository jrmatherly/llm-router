import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import test from "node:test";
import { APP_CONFIG_DB_FILE } from "@llmr/core/config/constants.ts";
import { addAppsGateway, addOwnedAppsGateway, appsGatewayStateDir, removeAppsGateway } from "@llmr/core/config/config.ts";
import { appsGatewayTurnKey, insertPersistedAppsGatewaySupervisor, loadPersistedAppsGatewaySupervisors, loadPersistedRuntimeState, replacePersistedRuntimeState } from "@llmr/core/config/config-repository.ts";
import { createBetterSqliteDatabase } from "@llmr/core/storage/sqlite-native.ts";
import { appsGatewayDocumentHash } from "@llmr/core/agents/claude-apps-gateway/supervisor/document.ts";
import {
  addAppsGatewaySupervisor,
  appsGatewaySupervisorTokenDigest,
  cancelAppsGatewayPublish,
  listAppsGatewaySupervisors,
  pollAppsGatewaySupervisor,
  revokeAppsGatewaySupervisor
} from "@llmr/core/agents/claude-apps-gateway/supervisor/supervisors.ts";
import * as versions from "@llmr/core/agents/claude-apps-gateway/supervisor/versions.ts";
import { withEnv } from "../../support/with-env.mjs";

async function remoteGateway() {
  const listed = await addAppsGateway({ name: `Remote ${randomUUID()}`, url: `https://gw-${randomUUID()}.example.test` });
  return listed.at(-1);
}

// A publisher every act accepts, for tests of what an add or a revoke does once it is allowed.
const asOperator = async () => ({ actor: { kind: "operator" }, basis: "admin" });
const minute = 60_000;
const at = (base, minutes) => new Date(base.getTime() + minutes * minute);

test("adding a supervisor returns its token once and stores only the token's SHA-256", async () => {
  const { id } = await remoteGateway();
  const now = new Date("2026-12-04T10:00:00.000Z");
  const { supervisor, token } = await addAppsGatewaySupervisor(id, "replica-1", asOperator, now);
  assert.match(token, /^llmr-sup-[A-Za-z0-9_-]{43}$/);
  assert.equal(Buffer.from(token.slice("llmr-sup-".length), "base64url").length, 32);
  assert.deepEqual(supervisor, { createdAt: now.toISOString(), name: "replica-1", stale: false });
  assert.equal(appsGatewaySupervisorTokenDigest(token), createHash("sha256").update(token).digest("hex"));

  const database = createBetterSqliteDatabase(APP_CONFIG_DB_FILE);
  try {
    const rows = database.prepare("SELECT * FROM apps_gateway_supervisors WHERE gateway_id = ?").all(id);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].token_sha256, appsGatewaySupervisorTokenDigest(token));
    assert.ok(Object.values(rows[0]).every((value) => !String(value).includes(token.slice("llmr-sup-".length))));
  } finally {
    database.close();
  }
  assert.ok(!JSON.stringify(await listAppsGatewaySupervisors(id, now)).includes(token));

  const second = await addAppsGatewaySupervisor(id, "replica-2", asOperator, now);
  assert.notEqual(second.token, token);
});

test("a supervisor's name is 1 to 40 of a to z, 0 to 9 and -, unique for its gateway, and a revoked name is not given again", async () => {
  const { id } = await remoteGateway();
  for (const name of ["", "Replica", "a_b", "a b", "é", "a".repeat(41), 7]) {
    await assert.rejects(addAppsGatewaySupervisor(id, name, asOperator), /1 to 40 of a to z, 0 to 9 and -/, String(name));
  }
  await addAppsGatewaySupervisor(id, "a".repeat(40), asOperator);
  await addAppsGatewaySupervisor(id, "edge-1", asOperator);
  await assert.rejects(addAppsGatewaySupervisor(id, "edge-1", asOperator), /^Error: This gateway already has a supervisor named edge-1\.$/);
  await revokeAppsGatewaySupervisor(id, "edge-1", asOperator);
  await assert.rejects(addAppsGatewaySupervisor(id, "edge-1", asOperator), /^Error: This gateway's supervisor edge-1 was revoked, and a revoked name is not used again\.$/);

  const other = await remoteGateway();
  await addAppsGatewaySupervisor(other.id, "edge-1", asOperator);
});

test("a supervisor is added only to a listed remote gateway", async () => {
  await assert.rejects(addAppsGatewaySupervisor(randomUUID(), "edge-1", asOperator), /not listed/);
});

test("the list gives each supervisor by when it was added, a revoke stays on its row, and one not seen for 10 minutes reads stale", async () => {
  const { id } = await remoteGateway();
  const base = new Date("2026-12-04T10:00:00.000Z");
  await addAppsGatewaySupervisor(id, "first", asOperator, base);
  await addAppsGatewaySupervisor(id, "second", asOperator, at(base, 1));
  await revokeAppsGatewaySupervisor(id, "first", asOperator, at(base, 2));
  await revokeAppsGatewaySupervisor(id, "first", asOperator, at(base, 3));
  await assert.rejects(revokeAppsGatewaySupervisor(id, "nobody", asOperator), /^Error: This gateway has no supervisor named nobody\.$/);

  assert.deepEqual(await listAppsGatewaySupervisors(id, at(base, 10)), [
    { createdAt: base.toISOString(), name: "first", revokedAt: at(base, 2).toISOString(), stale: true },
    { createdAt: at(base, 1).toISOString(), name: "second", stale: false }
  ]);
  assert.deepEqual((await listAppsGatewaySupervisors(id, at(base, 11))).map(({ stale }) => stale), [true, true]);
  assert.deepEqual(await listAppsGatewaySupervisors(randomUUID(), base), []);
});

function remoteDocument(adminGroups = ["admins"]) {
  return {
    adminGroups,
    autoIncludeBuiltinModels: true,
    drainSeconds: 25,
    extra: {},
    listen: { host: "0.0.0.0", port: 8080, publicUrl: "https://gw.example.test" },
    oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr", clientSecretRef: "env:GATEWAY_SECRET_OIDC", issuer: "https://id.example.com" },
    session: { jwtSecretRefs: ["env:GATEWAY_SECRET_JWT"], ttlHours: 8 },
    store: { postgresUrlRef: "env:GATEWAY_SECRET_POSTGRES" },
    upstream: { keyRef: "env:GATEWAY_SECRET_KEY", kind: "anthropic" }
  };
}

// The poll and the cancel. Times are passed, never read: `base` is a minute past the real clock, so a version moved
// outside the poll, on the store's own clock, comes before every time a test passes.
async function fleet(names, { active = true } = {}) {
  const gateway = await remoteGateway();
  const base = new Date(Date.now() + minute);
  if (active) await versions.writeAppsGatewayVersion(gateway.id, remoteDocument());
  const digests = {};
  for (const name of names) digests[name] = appsGatewaySupervisorTokenDigest((await addAppsGatewaySupervisor(gateway.id, name, asOperator, base)).token);
  const startedAt = at(base, -60);
  const poll = (name, report, minutes, processStartedAt = startedAt) =>
    pollAppsGatewaySupervisor(digests[name], { instance: `instance-${name}`, protocol: 1, state: report.running === undefined ? "stopped" : "running", ...report }, { now: at(base, minutes), processStartedAt });
  return { base, digests, gateway, id: gateway.id, poll };
}

async function publish(id, adminGroups) {
  const draft = await versions.replaceAppsGatewayDraft(id, remoteDocument(adminGroups));
  await versions.markAppsGatewayCandidate(id, draft.number, draft.updatedAt);
  return { hash: appsGatewayDocumentHash(draft.document), number: draft.number };
}

const hashOf = (adminGroups) => appsGatewayDocumentHash(remoteDocument(adminGroups));
const activeHash = hashOf(["admins"]);
const turnOf = (id) => loadPersistedRuntimeState(appsGatewayTurnKey(id));
const person = { email: "p@example.com", kind: "person", sub: "s-1" };
const stateOf = async (id, number) => (await versions.readAppsGatewayVersion(id, number)).state;
const turnEvents = async (id) => (await versions.readAppsGatewayEvents(id, 50)).filter(({ action }) => action === "claim" || action === "verdict" || action === "cancel").toReversed()
  .map(({ action, actor, detail, outcome, version }) => ({ action, actor: actor.name ?? actor.kind, outcome, turn: detail && JSON.parse(detail).turn, version }));

test("a poll with an unknown or revoked token is unauthorized, another protocol is refused, and a second instance is in use for 2 minutes", async () => {
  const { base, id, poll } = await fleet(["a", "b"]);
  assert.deepEqual(await pollAppsGatewaySupervisor("0".repeat(64), { instance: "x", protocol: 1, state: "running" }, { now: base, processStartedAt: base }), { outcome: "unauthorized" });
  assert.deepEqual(await poll("a", { protocol: 2 }, 0), { outcome: "protocol" });
  assert.equal((await poll("a", { running: activeHash }, 0)).outcome, "answered");
  assert.deepEqual(await poll("a", { instance: "other", running: activeHash }, 1), { outcome: "in-use" });
  const [row] = await listAppsGatewaySupervisors(id, at(base, 1));
  assert.equal(row.refusedInstanceAt, at(base, 1).toISOString());
  assert.equal(row.seenAt, base.toISOString());
  assert.equal(row.report.instance, "instance-a");
  const taken = await poll("a", { instance: "other", running: activeHash }, 2);
  assert.equal(taken.outcome, "answered");
  assert.equal((await listAppsGatewaySupervisors(id, at(base, 2)))[0].report.instance, "other");
  assert.deepEqual(await poll("a", { running: activeHash }, 3), { outcome: "in-use" });

  await revokeAppsGatewaySupervisor(id, "b", asOperator);
  assert.deepEqual(await poll("b", { running: activeHash }, 3), { outcome: "unauthorized" });
});

test("F-GATEWAY-118 a report that names another gateway is refused before anything is written, even while its token is in use", async () => {
  const { base, id, poll } = await fleet(["a"]);
  await publish(id, ["two"]);
  const other = await remoteGateway();
  const before = { events: await turnEvents(id), supervisors: await listAppsGatewaySupervisors(id, base), turn: await turnOf(id) };
  assert.deepEqual(await poll("a", { gatewayId: other.id, running: activeHash }, 0), { gatewayId: id, outcome: "other-gateway" });
  assert.deepEqual({ events: await turnEvents(id), supervisors: await listAppsGatewaySupervisors(id, base), turn: await turnOf(id) }, before);

  assert.equal((await poll("a", { running: activeHash }, 1)).outcome, "answered");
  assert.deepEqual(await poll("a", { gatewayId: other.id, instance: "other", running: activeHash }, 1), { gatewayId: id, outcome: "other-gateway" });
  assert.equal((await poll("a", { gatewayId: id, running: activeHash }, 1)).outcome, "answered");
  for (const gatewayId of [123, null]) assert.equal((await poll("a", { gatewayId, running: activeHash }, 1)).outcome, "answered", "only a string is compared");
});

test("a poll answers the gateway, the supervisor's name and the active version, and active: null when it has none", async () => {
  const { gateway, poll } = await fleet(["a"]);
  const { answer } = await poll("a", { running: activeHash }, 0);
  const document = remoteDocument();
  assert.deepEqual(answer, {
    active: { document, documentHash: activeHash, number: 1, sha256: (await versions.readActiveAppsGatewayVersion(gateway.id)).sha256 },
    gatewayId: gateway.id,
    gatewayName: gateway.name,
    supervisor: "a"
  });
  const empty = await fleet(["a"], { active: false });
  assert.deepEqual((await empty.poll("a", { state: "stopped" }, 0)).answer, { active: null, gatewayId: empty.id, gatewayName: empty.gateway.name, supervisor: "a" });
});

test("with a candidate the first to ask takes the canary's turn once, and the next gets none", async () => {
  const { id, poll } = await fleet(["a", "b"]);
  const candidate = await publish(id, ["two"]);
  const first = (await poll("a", { running: activeHash }, 0)).answer;
  assert.equal(first.turn.kind, "canary");
  assert.equal(first.turn.number, candidate.number);
  assert.equal(first.turn.documentHash, candidate.hash);
  assert.deepEqual(first.turn.document, remoteDocument(["two"]));
  assert.equal((await poll("b", { running: activeHash }, 0)).answer.turn, undefined);
  const again = (await poll("a", { running: activeHash }, 1)).answer;
  assert.deepEqual(again.turn, first.turn);
  assert.deepEqual(await turnEvents(id), [{ action: "claim", actor: "a", outcome: "a took the canary's turn for version 2.", turn: "canary", version: 2 }]);
});

test("a canary that runs the candidate promotes it, writes the report's binary and a verdict, frees the turn, and the same report again changes nothing", async () => {
  const { id, poll } = await fleet(["a"]);
  const candidate = await publish(id, ["two"]);
  await poll("a", { running: activeHash }, 0);
  await poll("a", { applying: candidate.hash, running: activeHash }, 1);
  assert.equal(await stateOf(id, 2), "candidate");
  const settled = (await poll("a", { binary: "2.1.336", running: candidate.hash }, 2)).answer;
  assert.equal(settled.turn, undefined);
  assert.equal(settled.active.number, 2);
  assert.equal(await stateOf(id, 2), "active");
  assert.equal(await stateOf(id, 1), "superseded");
  assert.equal((await versions.readAppsGatewayVersion(id, 2)).binaryVersion, "2.1.336");
  assert.equal(await turnOf(id), undefined);
  const events = await turnEvents(id);
  assert.deepEqual(events.at(-1), { action: "verdict", actor: "a", outcome: "a runs version 2, which is now active.", turn: "canary", version: 2 });
  assert.equal(JSON.parse((await versions.readAppsGatewayEvents(id, 1))[0].detail).result, "published");

  await poll("a", { binary: "2.1.336", running: candidate.hash }, 3);
  assert.deepEqual(await turnEvents(id), events);
});

test("a canary's failure fails the candidate with its lines, its refusal with its problems, and its outage returns the draft", async () => {
  for (const [outcome, state] of [["failed", "failed"], ["refused", "failed"], ["outage", "draft"]]) {
    const { base, id, poll } = await fleet(["a"]);
    await publish(id, ["two"]);
    const { takenAt, documentHash } = (await poll("a", { running: activeHash }, 0)).answer.turn;
    const failed = { documentHash, lines: [`${outcome} line`], outcome, takenAt: takenAt };
    assert.equal((await poll("a", { failed, running: activeHash }, 1)).answer.turn, undefined, outcome);
    const version = await versions.readAppsGatewayVersion(id, 2);
    assert.equal(version.state, state, outcome);
    if (state === "failed") assert.deepEqual(version.failure, [`${outcome} line`]);
    assert.equal(JSON.parse((await versions.readAppsGatewayEvents(id, 1))[0].detail).result, outcome === "outage" ? "outage" : "failed");
    const [row] = await listAppsGatewaySupervisors(id, at(base, 1));
    assert.equal(row.report.failed.outcome, outcome);
    assert.equal(await turnOf(id), undefined);
  }
});

test("a failure whose takenAt is the turn's instant in another spelling settles the turn", async () => {
  const plusOne = (time) => new Date(Date.parse(time) + 60 * minute).toISOString().replace("Z", "+01:00");
  for (const spell of [(time) => time.replace("Z", "+00:00"), plusOne]) {
    const { id, poll } = await fleet(["a"]);
    await publish(id, ["two"]);
    const { takenAt, documentHash } = (await poll("a", { running: activeHash }, 0)).answer.turn;
    const failed = { documentHash, lines: ["no"], outcome: "failed", takenAt: spell(takenAt) };
    assert.equal((await poll("a", { failed, running: activeHash }, 1)).answer.turn, undefined, failed.takenAt);
    assert.equal(await stateOf(id, 2), "failed");
    assert.equal(await turnOf(id), undefined);
  }
});

test("a failure that names an earlier turn, or a crashed report of the candidate's hash, changes nothing", async () => {
  const { id, poll } = await fleet(["a"]);
  const candidate = await publish(id, ["two"]);
  const { takenAt } = (await poll("a", { running: activeHash }, 0)).answer.turn;
  const stale = { documentHash: candidate.hash, lines: ["old"], outcome: "failed", takenAt: at(new Date(takenAt), -5).toISOString() };
  assert.equal((await poll("a", { failed: stale, running: activeHash }, 1)).answer.turn.takenAt, takenAt);
  assert.equal((await poll("a", { running: candidate.hash, state: "crashed" }, 2)).answer.turn.takenAt, takenAt);
  assert.equal(await stateOf(id, 2), "candidate");
  assert.equal((await turnEvents(id)).length, 1);
});

test("a holder that neither runs, fails nor applies its turn keeps it and is answered it again", async () => {
  const { id, poll } = await fleet(["a", "b"]);
  await publish(id, ["two"]);
  const { turn } = (await poll("a", { running: activeHash }, 0)).answer;
  for (const [minutes, report] of [[1, { state: "stopped" }], [2, { running: hashOf(["other"]) }], [3, { state: "starting" }]]) {
    assert.deepEqual((await poll("a", report, minutes)).answer.turn, turn);
    assert.equal((await poll("b", { running: activeHash }, minutes)).answer.turn, undefined);
  }
  assert.equal((await turnOf(id)).seenAt, at(new Date(turn.takenAt), 3).toISOString());
});

test("a canary that already runs the candidate's document promotes it at its first report, and the verdict says it already ran it", async () => {
  const { id, poll } = await fleet(["a"]);
  const candidate = await publish(id, ["two"]);
  const { answer } = await poll("a", { running: candidate.hash }, 0);
  assert.equal(answer.turn, undefined);
  assert.equal(answer.active.number, 2);
  assert.deepEqual(await turnEvents(id), [
    { action: "claim", actor: "a", outcome: "a took the canary's turn for version 2.", turn: "canary", version: 2 },
    { action: "verdict", actor: "a", outcome: "a already ran version 2, which is now active with no restart.", turn: "canary", version: 2 }
  ]);
});

test("after a promotion three followers take one turn at a time in the order they ask, and a follower's failure frees its turn and changes no version", async () => {
  const { id, poll } = await fleet(["a", "b", "c", "d"]);
  const candidate = await publish(id, ["two"]);
  await poll("a", { running: activeHash }, 0);
  await poll("a", { running: candidate.hash }, 1);
  const reports = { b: { running: activeHash }, c: { running: activeHash }, d: { running: activeHash } };
  const ask = async (minutes) => {
    const turns = {};
    for (const name of ["c", "b", "d"]) turns[name] = (await poll(name, reports[name], minutes)).answer.turn?.kind;
    return turns;
  };
  assert.deepEqual(await ask(2), { b: undefined, c: "follow", d: undefined });
  const follow = (await poll("c", { applying: candidate.hash, running: activeHash }, 3)).answer.turn;
  assert.deepEqual({ documentHash: follow.documentHash, number: follow.number }, { documentHash: candidate.hash, number: 2 });
  reports.c = { running: candidate.hash };
  await poll("c", reports.c, 4);
  assert.deepEqual(await ask(5), { b: "follow", c: undefined, d: undefined });
  reports.b = { failed: { documentHash: candidate.hash, lines: ["no"], outcome: "failed", takenAt: (await turnOf(id)).takenAt }, running: activeHash };
  await poll("b", reports.b, 6);
  assert.deepEqual(await ask(7), { b: undefined, c: undefined, d: "follow" });
  assert.equal(await stateOf(id, 2), "active");
  assert.deepEqual((await turnEvents(id)).slice(2), [
    { action: "claim", actor: "c", outcome: "c took a turn to follow version 2.", turn: "follow", version: 2 },
    { action: "verdict", actor: "c", outcome: "c runs version 2.", turn: "follow", version: 2 },
    { action: "claim", actor: "b", outcome: "b took a turn to follow version 2.", turn: "follow", version: 2 },
    { action: "verdict", actor: "b", outcome: "Version 2 failed on b, which kept running its previous version.", turn: "follow", version: 2 },
    { action: "claim", actor: "d", outcome: "d took a turn to follow version 2.", turn: "follow", version: 2 }
  ]);
});

test("a follower that failed the active document after it went live gets no turn for it, and one that failed it before a republish gets one", async () => {
  const { id, poll } = await fleet(["a", "b"]);
  const old = hashOf(["old"]);
  assert.equal((await poll("b", { running: activeHash }, 0)).answer.turn, undefined);
  const { takenAt } = (await poll("a", { running: old }, 0)).answer.turn;
  const failed = { documentHash: activeHash, lines: ["no"], outcome: "refused", takenAt: takenAt };
  assert.equal((await poll("a", { failed, running: old }, 1)).answer.turn, undefined);
  assert.equal((await poll("a", { failed, running: old }, 2)).answer.turn, undefined);

  const republished = await publish(id, ["admins"]);
  assert.equal(republished.hash, activeHash);
  assert.equal((await poll("b", { running: activeHash }, 3)).answer.active.number, republished.number);
  assert.equal((await poll("a", { failed, running: old }, 4)).answer.turn?.kind, "follow");
});

test("a supervisor whose outage was settled less than 2 minutes ago is given no turn of either kind", async () => {
  const { id, poll } = await fleet(["a", "b"]);
  const old = hashOf(["old"]);
  const first = (await poll("a", { running: old }, 0)).answer.turn;
  await poll("a", { failed: { documentHash: activeHash, lines: ["db down"], outcome: "outage", takenAt: first.takenAt }, running: old }, 1);
  assert.equal(await turnOf(id), undefined);
  assert.equal((await poll("a", { running: old }, 2)).answer.turn, undefined);
  assert.equal((await poll("b", { running: old }, 2)).answer.turn.kind, "follow");
  await poll("b", { running: activeHash }, 2.5);
  await publish(id, ["two"]);
  assert.equal((await poll("a", { running: old }, 2.9)).answer.turn, undefined);
  assert.equal((await poll("b", { running: activeHash }, 2.9)).answer.turn.kind, "canary");
  assert.equal((await poll("a", { running: old }, 3.1)).answer.turn, undefined);
});

test("a follow turn whose holder is not applying is freed when a candidate exists, and the candidate's canary turn is then given", async () => {
  const { id, poll } = await fleet(["a", "b"]);
  const old = hashOf(["old"]);
  assert.equal((await poll("a", { running: old }, 0)).answer.turn.kind, "follow");
  const candidate = await publish(id, ["two"]);
  assert.equal((await poll("b", { running: activeHash }, 1)).answer.turn, undefined);
  const canary = (await poll("a", { running: old }, 2)).answer.turn;
  assert.deepEqual({ kind: canary.kind, number: canary.number }, { kind: "canary", number: candidate.number });
  assert.deepEqual((await turnEvents(id)).map(({ action, turn }) => `${action} ${turn}`), ["claim follow", "claim canary"]);

  const other = await fleet(["a"]);
  assert.equal((await other.poll("a", { running: old }, 0)).answer.turn.kind, "follow");
  await publish(other.id, ["two"]);
  assert.equal((await other.poll("a", { applying: activeHash, running: old }, 1)).answer.turn.kind, "follow");
});

test("a turn is held for 8 minutes from its holder's last poll or this process's start, whichever is later, a revoked holder's too", async () => {
  const { id, poll } = await fleet(["a", "b"]);
  await publish(id, ["two"]);
  await poll("a", { running: activeHash }, 0);
  assert.equal((await poll("b", { running: activeHash }, 7)).answer.turn, undefined);
  assert.equal((await poll("b", { running: activeHash }, 8 + 1 / 60)).answer.turn.kind, "canary");
  assert.equal((await turnOf(id)).supervisor, "b");
  assert.deepEqual((await turnEvents(id)).map(({ actor }) => actor), ["a", "b"]);

  const restarted = await fleet(["a", "b"]);
  await publish(restarted.id, ["two"]);
  await restarted.poll("a", { running: activeHash }, 0);
  assert.equal((await restarted.poll("b", { running: activeHash }, 10, at(restarted.base, 9))).answer.turn, undefined);
  assert.equal((await restarted.poll("b", { running: activeHash }, 17.1, at(restarted.base, 9))).answer.turn.kind, "canary");

  const revoked = await fleet(["a", "b"]);
  await publish(revoked.id, ["two"]);
  await revoked.poll("a", { running: activeHash }, 0);
  await revokeAppsGatewaySupervisor(revoked.id, "a", asOperator);
  assert.equal((await revoked.poll("b", { running: activeHash }, 7.9)).answer.turn, undefined);
  assert.equal((await revoked.poll("b", { running: activeHash }, 8)).answer.turn.kind, "canary");
});

test("a cancel returns the candidate to the draft, turns the held canary turn into a follow turn of the active version, and leaves a follow turn alone", async () => {
  const { base, id, poll } = await fleet(["a", "b"]);
  const candidate = await publish(id, ["two"]);
  const canary = (await poll("a", { running: activeHash }, 0)).answer.turn;
  await cancelAppsGatewayPublish(id, person, at(base, 1));
  assert.equal(await stateOf(id, 2), "draft");
  const turn = await turnOf(id);
  assert.deepEqual(turn, { documentHash: activeHash, kind: "follow", number: 1, seenAt: canary.takenAt, supervisor: "a", takenAt: at(base, 1).toISOString() });
  const cancel = (await versions.readAppsGatewayEvents(id, 1))[0];
  assert.deepEqual({ action: cancel.action, actor: cancel.actor, version: cancel.version }, { action: "cancel", actor: person, version: 2 });
  assert.equal((await poll("b", { running: activeHash }, 2)).answer.turn, undefined);

  const late = (await poll("a", { running: candidate.hash }, 3)).answer;
  assert.equal(late.active.number, 1);
  assert.deepEqual({ kind: late.turn.kind, number: late.turn.number, takenAt: late.turn.takenAt }, { kind: "follow", number: 1, takenAt: at(base, 1).toISOString() });
  assert.equal(await stateOf(id, 2), "draft");
  assert.equal(await stateOf(id, 1), "active");
  await poll("a", { running: activeHash }, 4);
  assert.equal(await turnOf(id), undefined);

  const following = await fleet(["a"]);
  const followTurn = (await following.poll("a", { running: hashOf(["old"]) }, 0)).answer.turn;
  await publish(following.id, ["two"]);
  const held = await turnOf(following.id);
  await cancelAppsGatewayPublish(following.id, person, at(following.base, 1));
  assert.deepEqual(await turnOf(following.id), held);
  assert.equal(held.takenAt, followTurn.takenAt);
  await assert.rejects(cancelAppsGatewayPublish(following.id, person), /^Error: No version is being published\.$/);
});

test("a cancel during the canary's swap keeps the turn with its holder until the swap ends, though it still runs the active version", async () => {
  const { base, id, poll } = await fleet(["a", "b"]);
  const candidate = await publish(id, ["two"]);
  await poll("a", { running: activeHash }, 0);
  await poll("a", { applying: candidate.hash, running: activeHash }, 0.5);
  await cancelAppsGatewayPublish(id, person, at(base, 1));

  const during = (await poll("a", { applying: candidate.hash, running: activeHash }, 2)).answer;
  assert.deepEqual({ kind: during.turn?.kind, number: during.turn?.number }, { kind: "follow", number: 1 });
  assert.equal((await turnOf(id))?.supervisor, "a");
  assert.equal((await poll("b", { running: hashOf(["old"]) }, 2)).answer.turn, undefined, "no one else restarts while the holder swaps");
  assert.equal((await turnEvents(id)).filter(({ action }) => action === "verdict").length, 0);

  assert.equal((await poll("a", { running: candidate.hash }, 3)).answer.turn?.kind, "follow");
  await poll("a", { running: activeHash }, 4);
  assert.equal(await turnOf(id), undefined);
  assert.deepEqual((await turnEvents(id)).at(-1), { action: "verdict", actor: "a", outcome: "a runs version 1.", turn: "follow", version: 1 });
});

test("a cancel with a held canary turn and no active version keeps the turn as it is, so no one else is given a republish while the holder may be mid-start", async () => {
  const { base, id, poll } = await fleet(["a", "b"], { active: false });
  const draft = await versions.replaceAppsGatewayDraft(id, remoteDocument(["one"]));
  await versions.markAppsGatewayCandidate(id, draft.number, draft.updatedAt);
  assert.equal((await poll("a", { state: "stopped" }, 0)).answer.turn.kind, "canary");
  await poll("a", { applying: hashOf(["one"]), state: "starting" }, 0.5);
  const held = await turnOf(id);
  await cancelAppsGatewayPublish(id, person, at(base, 1));
  assert.deepEqual(await turnOf(id), held);
  const again = await versions.readAppsGatewayVersion(id, draft.number);
  await versions.markAppsGatewayCandidate(id, draft.number, again.updatedAt);
  assert.equal((await poll("b", { state: "stopped" }, 1.5)).answer.turn, undefined);
});

test("a canary turn whose candidate was moved outside the poll is kept while its holder applies, and freed once it does not", async () => {
  const { id, poll } = await fleet(["a", "b"]);
  await publish(id, ["two"]);
  await poll("a", { running: activeHash }, 0);
  await versions.returnAppsGatewayDraft(id, 2);
  await poll("a", { applying: hashOf(["two"]), running: activeHash }, 1);
  assert.equal((await turnOf(id)).supervisor, "a");
  assert.equal((await poll("b", { running: activeHash }, 1.5)).answer.turn, undefined);
  await poll("a", { running: activeHash }, 2);
  assert.equal(await turnOf(id), undefined);
});

test("an owned gateway takes no supervisor, and its publish is not cancelled here", async () => {
  const id = randomUUID();
  await addOwnedAppsGateway({ id, mode: "owned", name: "Owned", stateDir: appsGatewayStateDir(id), url: `http://127.0.0.1:${20000 + Math.floor(Math.random() * 20000)}` });
  await assert.rejects(addAppsGatewaySupervisor(id, "edge-1", asOperator), /^Error: LLM Router runs this gateway, so it takes no supervisor\.$/);
  const ref = (name) => versions.appsGatewaySecretRef(id, name);
  const owned = {
    ...remoteDocument(),
    listen: { host: "127.0.0.1", port: 8080 },
    oidc: { ...remoteDocument().oidc, clientSecretRef: ref("a") },
    session: { jwtSecretRefs: [ref("b")], ttlHours: 8 },
    store: { postgresUrlRef: ref("c") },
    upstream: { kind: "llmr" }
  };
  await versions.writeAppsGatewayVersion(id, owned);
  const draft = await versions.replaceAppsGatewayDraft(id, { ...owned, adminGroups: ["x"] });
  await versions.markAppsGatewayCandidate(id, draft.number, draft.updatedAt);
  await assert.rejects(cancelAppsGatewayPublish(id, person), /^Error: LLM Router runs this gateway, so its publish is not cancelled here\.$/);
  assert.equal(await stateOf(id, 2), "candidate");
  await assert.rejects(cancelAppsGatewayPublish(randomUUID(), person), /not listed/);
  await versions.deleteAppsGatewayData(id);
  await removeAppsGateway(id);
});

test("a follower is given its turn again once its outage is more than 2 minutes old", async () => {
  const { poll } = await fleet(["a"]);
  const old = hashOf(["old"]);
  const first = (await poll("a", { running: old }, 0)).answer.turn;
  const failed = { documentHash: activeHash, lines: ["db down"], outcome: "outage", takenAt: first.takenAt };
  await poll("a", { failed, running: old }, 1);
  assert.equal((await poll("a", { failed, running: old }, 3)).answer.turn, undefined);
  const second = (await poll("a", { failed, running: old }, 3.01)).answer.turn;
  assert.equal(second.kind, "follow");
  assert.notEqual(second.takenAt, first.takenAt);
});

test("a follower is given its turn when the failure in its report is of another document, or is an outage", async () => {
  const later = at(new Date(), 60).toISOString();
  for (const failed of [
    { documentHash: hashOf(["cancelled"]), lines: ["no"], outcome: "failed", takenAt: later },
    { documentHash: activeHash, lines: ["db down"], outcome: "outage", takenAt: later }
  ]) {
    const { poll } = await fleet(["a"]);
    assert.equal((await poll("a", { failed, running: hashOf(["old"]) }, 0)).answer.turn?.kind, "follow", failed.outcome);
  }
});

test("a cancel before any supervisor claimed the candidate returns the draft and leaves no turn", async () => {
  const { base, id, poll } = await fleet(["a"]);
  await publish(id, ["two"]);
  await cancelAppsGatewayPublish(id, person, at(base, 1));
  assert.equal(await stateOf(id, 2), "draft");
  assert.equal(await turnOf(id), undefined);
  assert.equal((await poll("a", { running: activeHash }, 2)).answer.turn, undefined);
});

test("a turn taken over after 8 minutes has a takenAt of its own, so the first holder's failure does not settle it", async () => {
  const { id, poll } = await fleet(["a", "b"]);
  const candidate = await publish(id, ["two"]);
  const first = (await poll("a", { running: activeHash }, 0)).answer.turn;
  const second = (await poll("b", { running: activeHash }, 9)).answer.turn;
  assert.notEqual(second.takenAt, first.takenAt);
  await poll("b", { failed: { documentHash: candidate.hash, lines: ["a's"], outcome: "failed", takenAt: first.takenAt }, running: activeHash }, 9.5);
  assert.equal(await stateOf(id, 2), "candidate");
});

test("a follower whose gateway is not running is given a turn, and its outage frees the turn, reads as an outage and bars it for 2 minutes while another follows", async () => {
  const { id, poll } = await fleet(["down", "b"]);
  const old = hashOf(["old"]);
  const turn = (await poll("down", { state: "crashed" }, 0)).answer.turn;
  assert.equal(turn.kind, "follow");
  assert.equal((await poll("b", { running: old }, 0.1)).answer.turn, undefined);
  await poll("down", { failed: { documentHash: turn.documentHash, lines: ["db down"], outcome: "outage", takenAt: turn.takenAt }, state: "crashed" }, 0.5);
  const [verdict] = await versions.readAppsGatewayEvents(id, 1);
  assert.deepEqual({ action: verdict.action, result: JSON.parse(verdict.detail).result }, { action: "verdict", result: "outage" });
  assert.equal((await poll("down", { state: "crashed" }, 0.6)).answer.turn, undefined);
  assert.equal((await poll("b", { running: old }, 0.7)).answer.turn.kind, "follow");
});

test("a token whose gateway is not listed is unauthorized and the poll writes nothing", async () => {
  const gatewayId = randomUUID();
  const createdAt = new Date().toISOString();
  const tokenDigest = appsGatewaySupervisorTokenDigest(`llmr-sup-${randomUUID()}`);
  await insertPersistedAppsGatewaySupervisor({ createdAt, gatewayId, name: "orphan", tokenSha256: tokenDigest });
  const report = { instance: "x", protocol: 1, state: "running" };
  assert.deepEqual(await pollAppsGatewaySupervisor(tokenDigest, report, { now: new Date(), processStartedAt: new Date() }), { outcome: "unauthorized" });
  assert.deepEqual(JSON.parse(JSON.stringify(await loadPersistedAppsGatewaySupervisors(gatewayId))), [{ createdAt, gatewayId, name: "orphan" }]);
  assert.equal(await turnOf(gatewayId), undefined);
  assert.deepEqual(await versions.readAppsGatewayEvents(gatewayId, 10), []);
});

test("a canary turn whose candidate went back to the draft and was then edited is not sent as the turn", async () => {
  const { id, poll } = await fleet(["a"]);
  await publish(id, ["two"]);
  await poll("a", { running: activeHash }, 0);
  await versions.returnAppsGatewayDraft(id, 2);
  assert.equal((await poll("a", { applying: hashOf(["two"]), running: activeHash }, 1)).answer.turn.number, 2);
  await versions.replaceAppsGatewayDraft(id, remoteDocument(["edited"]));
  assert.equal((await poll("a", { applying: hashOf(["two"]), running: activeHash }, 2)).answer.turn, undefined);
  assert.equal((await turnOf(id)).supervisor, "a");
});

test("a follower whose report runs its turn's document while it names an outage for that turn is not barred from the next turn", async () => {
  const { id, poll } = await fleet(["a"]);
  const turn = (await poll("a", { running: hashOf(["old"]) }, 0)).answer.turn;
  const failed = { documentHash: turn.documentHash, lines: ["blip"], outcome: "outage", takenAt: turn.takenAt };
  await poll("a", { failed, running: activeHash }, 1);
  assert.equal(JSON.parse((await versions.readAppsGatewayEvents(id, 1))[0].detail).result, "published");
  await publish(id, ["two"]);
  assert.equal((await poll("a", { failed, running: activeHash }, 1.5)).answer.turn?.kind, "canary");
});

test("a stored turn whose times are not dates is free, and the next poll takes it", async () => {
  const { id, poll } = await fleet(["a", "b"]);
  await publish(id, ["two"]);
  await replacePersistedRuntimeState(appsGatewayTurnKey(id), { documentHash: hashOf(["two"]), kind: "canary", number: 2, seenAt: "soon", supervisor: "b", takenAt: "soon" });
  assert.equal((await poll("a", { running: activeHash }, 0)).answer.turn?.kind, "canary");
  assert.equal((await turnOf(id)).supervisor, "a");
});

test("a stored report that does not parse, or is not a report, leaves the list readable, without that report, and says so", async (t) => {
  const { base, id, poll } = await fleet(["a", "b", "c"]);
  for (const name of ["a", "b", "c"]) await poll(name, { running: activeHash }, 0);
  const database = createBetterSqliteDatabase(APP_CONFIG_DB_FILE);
  try {
    database.prepare("UPDATE apps_gateway_supervisors SET report_json = '{' WHERE gateway_id = ? AND name = 'a'").run(id);
    database.prepare(`UPDATE apps_gateway_supervisors SET report_json = '{"protocol":1,"instance":7,"state":"running"}' WHERE gateway_id = ? AND name = 'c'`).run(id);
  } finally {
    database.close();
  }
  const warn = t.mock.method(console, "warn", () => {});
  const listed = await listAppsGatewaySupervisors(id, at(base, 0));
  assert.deepEqual(listed.map(({ name, report }) => [name, report?.instance]), [["a", undefined], ["b", "instance-b"], ["c", undefined]]);
  assert.equal(warn.mock.callCount(), 2);
  assert.match(warn.mock.calls[0].arguments[0], new RegExp(`supervisor a of the gateway ${id}`));
  assert.match(warn.mock.calls[1].arguments[0], new RegExp(`supervisor c of the gateway ${id}: its instance is not valid`));
});

test("a turn's 8 minutes count from its holder's last poll, not from when it took the turn", async () => {
  const { id, poll } = await fleet(["a", "b"]);
  await publish(id, ["two"]);
  await poll("a", { running: activeHash }, 0);
  await poll("a", { applying: hashOf(["two"]), running: activeHash }, 6);
  assert.equal((await poll("b", { running: activeHash }, 9)).answer.turn, undefined);
  assert.equal((await poll("b", { running: activeHash }, 14.1)).answer.turn?.kind, "canary");
});

test("an outage on a canary turn bars that supervisor from the next canary turn for 2 minutes, and another takes it", async () => {
  const { id, poll } = await fleet(["a", "b"]);
  await publish(id, ["two"]);
  const turn = (await poll("a", { running: activeHash }, 0)).answer.turn;
  const failed = { documentHash: turn.documentHash, lines: ["db down"], outcome: "outage", takenAt: turn.takenAt };
  await poll("a", { failed, running: activeHash }, 1);
  assert.equal(await stateOf(id, 2), "draft");
  await publish(id, ["three"]);
  assert.equal((await poll("a", { failed, running: activeHash }, 1.5)).answer.turn, undefined);
  assert.equal((await poll("b", { running: activeHash }, 1.5)).answer.turn?.kind, "canary");
});

test("the answer's turn carries the candidate's own sha256, and its claim and verdict name the turn's document", async () => {
  const { id, poll } = await fleet(["a"]);
  const candidate = await publish(id, ["two"]);
  const { turn } = (await poll("a", { running: activeHash }, 0)).answer;
  assert.equal(turn.sha256, (await versions.readAppsGatewayVersion(id, 2)).sha256);
  await poll("a", { running: candidate.hash }, 1);
  const events = (await versions.readAppsGatewayEvents(id, 2)).map(({ action, detail }) => [action, JSON.parse(detail).document]);
  assert.deepEqual(events, [["verdict", candidate.hash], ["claim", candidate.hash]]);
});

test("a poll refused as in use settles and claims nothing", async () => {
  const { id, poll } = await fleet(["a"]);
  const candidate = await publish(id, ["two"]);
  await poll("a", { running: activeHash }, 0);
  assert.deepEqual(await poll("a", { instance: "other", running: candidate.hash }, 0.5), { outcome: "in-use" });
  assert.equal(await stateOf(id, 2), "candidate");
  assert.equal((await turnEvents(id)).length, 1);
});

test("a revoked token is unauthorized whatever protocol its report names", async () => {
  const { id, poll } = await fleet(["a"]);
  await revokeAppsGatewaySupervisor(id, "a", asOperator);
  assert.deepEqual(await poll("a", { protocol: 2, running: activeHash }, 0), { outcome: "unauthorized" });
});

test("a report that is not the protocol's shape is invalid after the token and protocol checks, and the poll writes only the refusal's time and reason", async () => {
  const { base, digests, id, poll } = await fleet(["a"]);
  const good = { instance: "instance-a", protocol: 1, running: activeHash, state: "running" };
  const failed = { documentHash: activeHash, lines: ["no"], outcome: "failed", takenAt: base.toISOString() };
  const cases = [
    [null], ["report"], [[]], [{ protocol: 1, state: "stopped" }, "instance"],
    [{ ...good, instance: 7 }, "instance"], [{ ...good, instance: "" }, "instance"], [{ ...good, instance: null }, "instance"],
    [{ ...good, running: undefined }, "running"], [{ ...good, running: "not a hash" }, "running"], [{ ...good, running: 7 }, "running"],
    [{ ...good, state: "unsupported" }, "state"], [{ ...good, state: "owned-elsewhere" }, "state"], [{ ...good, state: "bogus" }, "state"],
    [{ ...good, applying: null }, "applying"], [{ ...good, applying: "not a hash" }, "applying"], [{ ...good, binary: 7 }, "binary"],
    [{ ...good, failed: { ...failed, takenAt: undefined, turn: failed.takenAt } }, "failed"], [{ ...good, failed: { ...failed, takenAt: "yesterday" } }, "failed"],
    [{ ...good, failed: { ...failed, outcome: "maybe" } }, "failed"], [{ ...good, failed: { ...failed, lines: [7] } }, "failed"], [{ ...good, failed: { ...failed, documentHash: 7 } }, "failed"],
    [{ ...good, failed: null }, "failed"], [{ ...good, signIns: { failed: "yes", reachesBack: true, succeeded: false } }, "signIns"], [{ ...good, signIns: null }, "signIns"]
  ];
  for (const [report, field] of cases) {
    const outcome = await pollAppsGatewaySupervisor(digests.a, report, { now: base, processStartedAt: at(base, -60) });
    assert.deepEqual(outcome, { outcome: "invalid", ...(field === undefined ? {} : { field }) }, JSON.stringify(report));
  }
  assert.deepEqual(await pollAppsGatewaySupervisor("0".repeat(64), null, { now: base, processStartedAt: base }), { outcome: "unauthorized" });
  assert.deepEqual(await pollAppsGatewaySupervisor(digests.a, { ...good, protocol: 2, state: "bogus" }, { now: base, processStartedAt: base }), { outcome: "protocol" });
  const [row] = await listAppsGatewaySupervisors(id, base);
  assert.equal(row.seenAt, undefined);
  assert.equal(row.report, undefined);
  assert.deepEqual(row.refusedReport, { at: base.toISOString(), reason: "The body is not a supervisor's report: its signIns is not valid." });
  await pollAppsGatewaySupervisor(digests.a, null, { now: at(base, 1), processStartedAt: at(base, -60) });
  assert.deepEqual((await listAppsGatewaySupervisors(id, at(base, 1)))[0].refusedReport, { at: at(base, 1).toISOString(), reason: "The body is not a supervisor's report." });
  assert.equal(await turnOf(id), undefined);
  assert.deepEqual(await turnEvents(id), []);
  assert.equal((await poll("a", { running: activeHash }, 2)).outcome, "answered");
  assert.equal((await listAppsGatewaySupervisors(id, at(base, 2)))[0].refusedReport, undefined);
});

test("the poll stores a fresh report of the known fields only, and drops running unless the state is running", async () => {
  const { base, id, poll } = await fleet(["a"]);
  const signIns = { failed: false, reachesBack: true, succeeded: true };
  await poll("a", { binary: "2.1.336", extra: "dropped", running: activeHash, signIns: { ...signIns, more: 1 }, state: "crashed" }, 0);
  assert.deepEqual((await listAppsGatewaySupervisors(id, base))[0].report, { binary: "2.1.336", instance: "instance-a", protocol: 1, signIns, state: "crashed" });
  await poll("a", { running: activeHash }, 1);
  assert.deepEqual((await listAppsGatewaySupervisors(id, at(base, 1)))[0].report, { instance: "instance-a", protocol: 1, running: activeHash, state: "running" });
});

test("a remote supervisor's events name it with an actor kind of its own", async () => {
  const { id, poll } = await fleet(["a"]);
  await publish(id, ["two"]);
  await poll("a", { running: activeHash }, 0);
  const [claim] = await versions.readAppsGatewayEvents(id, 1);
  assert.deepEqual({ action: claim.action, actor: claim.actor }, { action: "claim", actor: { kind: "remote-supervisor", name: "a" } });
});

test("a supervisor's add and its gateway's remove go one after the other, so no supervisor outlives the record", async () => {
  for (let round = 0; round < 20; round += 1) {
    const { id } = await remoteGateway();
    let removal;
    const added = addAppsGatewaySupervisor(id, "edge-1", async () => {
      removal = removeAppsGateway(id);
      return { actor: { kind: "operator" }, basis: "admin" };
    });
    await assert.rejects(added, /^Error: This gateway is not listed\.$/);
    await removal;
    assert.deepEqual(await loadPersistedAppsGatewaySupervisors(id), [], `round ${round}`);
  }
});

test("a poll for a gateway whose active version's upstream is at a host LLMR_APPS_GATEWAY_HTTP_HOSTS lists throws while it is unset, naming the variable, and answers again once it is back", async (t) => {
  withEnv(t, { LLMR_APPS_GATEWAY_HTTP_HOSTS: "llmr" });
  const gateway = await remoteGateway();
  t.after(() => removeAppsGateway(gateway.id));
  const document = { ...remoteDocument(), upstream: { baseUrl: "http://llmr:8080", keyRef: "env:GATEWAY_SECRET_KEY", kind: "llmr-at" } };
  await versions.writeAppsGatewayVersion(gateway.id, document);
  const base = new Date(Date.now() + minute);
  const digest = appsGatewaySupervisorTokenDigest((await addAppsGatewaySupervisor(gateway.id, "a", asOperator, base)).token);
  const poll = () => pollAppsGatewaySupervisor(digest, { instance: "i", protocol: 1, state: "stopped" }, { now: base, processStartedAt: base });

  delete process.env.LLMR_APPS_GATEWAY_HTTP_HOSTS;
  await assert.rejects(poll(), (error) => error.message.includes("cannot be read") && error.message.includes("LLMR_APPS_GATEWAY_HTTP_HOSTS"));
  process.env.LLMR_APPS_GATEWAY_HTTP_HOSTS = "llmr";
  const { answer, outcome } = await poll();
  assert.equal(outcome, "answered");
  assert.deepEqual(answer.active.document, document);
});
