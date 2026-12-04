import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import test from "node:test";
import { APP_CONFIG_DB_FILE } from "@llmr/core/config/constants.ts";
import { addAppsGateway } from "@llmr/core/config/config.ts";
import { createBetterSqliteDatabase } from "@llmr/core/storage/sqlite-native.ts";
import {
  addAppsGatewaySupervisor,
  appsGatewaySupervisorTokenDigest,
  listAppsGatewaySupervisors,
  revokeAppsGatewaySupervisor
} from "@llmr/core/agents/claude-apps-gateway/supervisor/supervisors.ts";

async function remoteGateway() {
  const listed = await addAppsGateway({ name: `Remote ${randomUUID()}`, url: `https://gw-${randomUUID()}.example.test` });
  return listed.at(-1);
}

const minute = 60_000;
const at = (base, minutes) => new Date(base.getTime() + minutes * minute);

test("adding a supervisor returns its token once and stores only the token's SHA-256", async () => {
  const { id } = await remoteGateway();
  const now = new Date("2026-12-04T10:00:00.000Z");
  const { supervisor, token } = await addAppsGatewaySupervisor(id, "replica-1", now);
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

  const second = await addAppsGatewaySupervisor(id, "replica-2", now);
  assert.notEqual(second.token, token);
});

test("a supervisor's name is 1 to 40 of a to z, 0 to 9 and -, unique for its gateway, and a revoked name is not given again", async () => {
  const { id } = await remoteGateway();
  for (const name of ["", "Replica", "a_b", "a b", "é", "a".repeat(41), 7]) {
    await assert.rejects(addAppsGatewaySupervisor(id, name), /1 to 40 of a to z, 0 to 9 and -/, String(name));
  }
  await addAppsGatewaySupervisor(id, "a".repeat(40));
  await addAppsGatewaySupervisor(id, "edge-1");
  await assert.rejects(addAppsGatewaySupervisor(id, "edge-1"), /^Error: This gateway already has a supervisor named edge-1\.$/);
  await revokeAppsGatewaySupervisor(id, "edge-1");
  await assert.rejects(addAppsGatewaySupervisor(id, "edge-1"), /^Error: This gateway had a supervisor named edge-1, revoked, and a name is not given again\.$/);

  const other = await remoteGateway();
  await addAppsGatewaySupervisor(other.id, "edge-1");
});

test("a supervisor is added only to a listed remote gateway", async () => {
  await assert.rejects(addAppsGatewaySupervisor(randomUUID(), "edge-1"), /not listed/);
});

test("the list gives each supervisor by when it was added, a revoke stays on its row, and one not seen for 10 minutes reads stale", async () => {
  const { id } = await remoteGateway();
  const base = new Date("2026-12-04T10:00:00.000Z");
  await addAppsGatewaySupervisor(id, "first", base);
  await addAppsGatewaySupervisor(id, "second", at(base, 1));
  await revokeAppsGatewaySupervisor(id, "first", at(base, 2));
  await revokeAppsGatewaySupervisor(id, "first", at(base, 3));
  await assert.rejects(revokeAppsGatewaySupervisor(id, "nobody"), /^Error: This gateway has no supervisor named nobody\.$/);

  assert.deepEqual(await listAppsGatewaySupervisors(id, at(base, 10)), [
    { createdAt: base.toISOString(), name: "first", revokedAt: at(base, 2).toISOString(), stale: true },
    { createdAt: at(base, 1).toISOString(), name: "second", stale: false }
  ]);
  assert.deepEqual((await listAppsGatewaySupervisors(id, at(base, 11))).map(({ stale }) => stale), [true, true]);
  assert.deepEqual(await listAppsGatewaySupervisors(randomUUID(), base), []);
});
