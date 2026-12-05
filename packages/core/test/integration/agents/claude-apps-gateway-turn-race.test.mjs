import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline";
import test from "node:test";

// Every module that reads the home is imported dynamically: a bundled file is given a home of its own when it loads,
// and a contender must set the shared one first.
const contender = process.env.LLMR_TEST_APPS_GATEWAY_TURN_CONTENDER;
const homeNames = ["HOME", "USERPROFILE", "LLMR_INTERNAL_HOME_DIR", "LLMR_INTERNAL_APP_DATA_DIR", "LLMR_INTERNAL_USER_DATA_DIR"];
const rounds = 40;

function documentWith(adminGroups) {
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

// A contender polls in a loop. Each turn it is given it fails at once and publishes the next candidate, so the turn
// passes back and forth between the two processes.
async function contend({ activeHash, digest, home, id, name, startAt }) {
  Object.assign(process.env, home);
  const { pollAppsGatewaySupervisor } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/supervisors.ts");
  const { markAppsGatewayCandidate, replaceAppsGatewayDraft } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/versions.ts");
  const processStartedAt = new Date();
  const report = { instance: name, protocol: 1, running: activeHash, state: "running" };
  const poll = (extra = {}) => pollAppsGatewaySupervisor(digest, { ...report, ...extra }, { now: new Date(), processStartedAt });
  while (Date.now() < startAt) {
    // Spin rather than wait on a timer, so both contenders start as close together as they can.
  }
  let held = 0;
  for (let round = 0; round < rounds; round += 1) {
    const { turn } = (await poll()).answer;
    if (!turn) continue;
    held += 1;
    await poll({ failed: { documentHash: turn.documentHash, lines: ["no"], outcome: "failed", takenAt: turn.takenAt } });
    try {
      const draft = await replaceAppsGatewayDraft(id, documentWith([`${name}-${round}`]));
      await markAppsGatewayCandidate(id, draft.number, draft.updatedAt);
    } catch {
      // The other contender published first.
    }
  }
  console.log(JSON.stringify({ held }));
}

if (contender) {
  contend(JSON.parse(contender)).then(
    () => process.exit(0),
    (error) => {
      console.error(error);
      process.exit(1);
    }
  );
} else {
  test("two supervisors in two processes polling one store for the turn never both hold it", async (t) => {
    const { addAppsGateway, removeAppsGateway } = await import("@llmr/core/config/config.ts");
    const { appsGatewayDocumentHash } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/document.ts");
    const versions = await import("@llmr/core/agents/claude-apps-gateway/supervisor/versions.ts");
    const { addAppsGatewaySupervisor, appsGatewaySupervisorTokenDigest } = await import("@llmr/core/agents/claude-apps-gateway/supervisor/supervisors.ts");
    const asOperator = async () => ({ actor: { kind: "operator" }, basis: "admin" });

    const { id } = (await addAppsGateway({ name: "Race", url: `https://race-${randomUUID()}.example.test` })).at(-1);
    t.after(() => removeAppsGateway(id));
    await versions.writeAppsGatewayVersion(id, documentWith(["admins"]));
    const first = await versions.replaceAppsGatewayDraft(id, documentWith(["first"]));
    await versions.markAppsGatewayCandidate(id, first.number, first.updatedAt);
    const home = Object.fromEntries(homeNames.map((name) => [name, process.env[name]]));
    const startAt = Date.now() + 1000;
    const contenders = await Promise.all(["a", "b"].map(async (name) => {
      const digest = appsGatewaySupervisorTokenDigest((await addAppsGatewaySupervisor(id, name, asOperator)).token);
      const env = { ...process.env, LLMR_TEST_APPS_GATEWAY_TURN_CONTENDER: JSON.stringify({ activeHash: appsGatewayDocumentHash(documentWith(["admins"])), digest, home, id, name, startAt }) };
      delete env.NODE_TEST_CONTEXT;
      const child = spawn(process.execPath, [process.argv[1]], { env, stdio: ["ignore", "pipe", "inherit"] });
      const exited = new Promise((resolve) => child.once("exit", resolve));
      const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
      return { child, exited, lines };
    }));
    t.after(() => {
      for (const { child } of contenders) if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    });

    const held = [];
    for (const { exited, lines } of contenders) {
      const { done, value } = await lines.next();
      assert.equal(done, false);
      held.push(JSON.parse(value).held);
      assert.equal(await exited, 0);
    }

    const events = (await versions.readAppsGatewayEvents(id, 1000)).filter(({ action }) => action === "claim" || action === "verdict").toReversed();
    assert.equal(events.filter(({ action }) => action === "claim").length, held[0] + held[1]);
    assert.ok(held[0] + held[1] >= 4, `turns ${held}`);
    events.forEach(({ action, actor }, index) => {
      assert.equal(action, index % 2 === 0 ? "claim" : "verdict", `event ${index}`);
      if (action === "verdict") assert.equal(actor.name, events[index - 1].actor.name, `event ${index}`);
    });
  });
}
