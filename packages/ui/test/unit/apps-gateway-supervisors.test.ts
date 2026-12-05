import assert from "node:assert/strict";
import test from "node:test";
import { type AppsGatewayDocument, appsGatewayEditorsVersion, type AppsGatewaySupervisor, type AppsGatewaySupervisorReport, type AppsGatewayVersion } from "@llmr/core/contracts/app.ts";
import { appsGatewayPublishUnasked } from "@llmr/ui/pages/home/shared/apps-gateway-config.ts";
import {
  appsGatewayCandidateLine, appsGatewayOutsideCheckFailedLine, appsGatewayPublishingAfterRead, askAppsGatewayPublish, appsGatewayRemotePublishHint, appsGatewayRemoteRemoveLines, appsGatewaySupervisorLines, appsGatewaySupervisorRefusedReportLine, appsGatewaySupervisorTokenLines,
  appsGatewaySupervisorVersionWarning
} from "@llmr/ui/pages/home/shared/apps-gateway-supervisors.ts";

const now = Date.UTC(2026, 11, 5, 14, 30, 0);
const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
const when = (iso: string) => new Date(iso).toLocaleString();
const activeHash = "a".repeat(64);
const olderHash = "b".repeat(64);
const candidateHash = "c".repeat(64);
const numbers = new Map([[activeHash, 4], [olderHash, 3], [candidateHash, 5]]);
const context = { activeNumber: 4, numbers };

function report(overrides: Partial<AppsGatewaySupervisorReport> = {}): AppsGatewaySupervisorReport {
  return { instance: "i-1", protocol: 1, running: activeHash, state: "running", ...overrides } as AppsGatewaySupervisorReport;
}

function supervisor(overrides: Partial<AppsGatewaySupervisor> = {}): AppsGatewaySupervisor {
  return { createdAt: ago(60), name: "edge-1", report: report(), seenAt: ago(0.5), stale: false, ...overrides };
}

const remoteDocument: AppsGatewayDocument = {
  adminGroups: [],
  autoIncludeBuiltinModels: true,
  drainSeconds: 25,
  extra: {},
  listen: { host: "0.0.0.0", port: 8080, publicUrl: "https://gateway.example.test" },
  oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: "llmr", clientSecretRef: "env:GATEWAY_SECRET_CLIENT", issuer: "https://idp.example.test" },
  session: { jwtSecretRefs: ["env:GATEWAY_SECRET_JWT_2", "env:GATEWAY_SECRET_JWT_1"], ttlHours: 8 },
  store: { postgresUrlRef: "env:GATEWAY_SECRET_PG" },
  upstream: { keyRef: "env:GATEWAY_SECRET_CLIENT", kind: "anthropic" }
};

test("a supervisor that never asked says so", () => {
  assert.deepEqual(appsGatewaySupervisorLines(supervisor({ report: undefined, seenAt: undefined }), context), ["Has not asked for versions yet."]);
});

test("a supervisor running the active version says so, and one running an older version waits for its turn", () => {
  assert.deepEqual(appsGatewaySupervisorLines(supervisor(), context), ["Runs version 4, the active version."]);
  assert.deepEqual(appsGatewaySupervisorLines(supervisor({ report: report({ running: olderHash }) }), context), ["Runs version 3. Waiting for its turn."]);
  assert.deepEqual(appsGatewaySupervisorLines(supervisor({ report: report({ running: "d".repeat(64) }) }), context), ["Runs a version this page does not list."]);
});

test("a supervisor at work names the version it applies", () => {
  assert.deepEqual(appsGatewaySupervisorLines(supervisor({ report: report({ applying: candidateHash }) }), context), ["Applying version 5."]);
  assert.deepEqual(appsGatewaySupervisorLines(supervisor({ report: report({ applying: "d".repeat(64) }) }), context), ["Applying a version this page does not list."]);
});

test("a gateway that is not running reads its state", () => {
  for (const [state, line] of [["starting", "Its gateway is starting."], ["stopped", "Its gateway is stopped."], ["crashed", "Its gateway crashed."]] as const) {
    assert.deepEqual(appsGatewaySupervisorLines(supervisor({ report: { instance: "i-1", protocol: 1, state } }), context), [line]);
  }
});

test("a failure to apply shows its kind, the time of its turn and the gateway's lines", () => {
  const takenAt = ago(3);
  const failed = (outcome: "failed" | "outage" | "refused") => supervisor({ report: report({ failed: { documentHash: candidateHash, lines: ["line 1", "line 2"], outcome, takenAt } }) });
  assert.deepEqual(appsGatewaySupervisorLines(failed("failed"), context), [
    "Runs version 4, the active version.",
    `Version 5 failed on its machine, in the turn taken at ${when(takenAt)}. Its gateway kept the version it ran.`,
    "line 1",
    "line 2"
  ]);
  assert.deepEqual(appsGatewaySupervisorLines(failed("refused"), context).slice(1, 2), [
    `Version 5 cannot run on its machine, found in the turn taken at ${when(takenAt)}. Its gateway was not restarted.`
  ]);
  assert.deepEqual(appsGatewaySupervisorLines(failed("outage"), context).slice(1, 2), [
    `Version 5 could not be tried in the turn taken at ${when(takenAt)}: an outage on its machine, not a fault of the config.`
  ]);
});

test("a token another instance tried to use is named on the row", () => {
  const refusedInstanceAt = ago(1);
  assert.deepEqual(appsGatewaySupervisorLines(supervisor({ refusedInstanceAt }), context), [
    "Runs version 4, the active version.",
    `Another instance was refused on this token at ${when(refusedInstanceAt)}. One token runs one machine: add a supervisor for each replica.`
  ]);
});

test("a stale supervisor shows when it was last seen, not its old report", () => {
  const seenAt = ago(11);
  assert.deepEqual(appsGatewaySupervisorLines(supervisor({ seenAt, stale: true }), context), [`Not seen since ${when(seenAt)}.`]);
});

test("a revoked supervisor shows only its revoke", () => {
  const revokedAt = ago(5);
  assert.deepEqual(appsGatewaySupervisorLines(supervisor({ refusedInstanceAt: ago(1), revokedAt, stale: true }), context), [
    `Revoked at ${when(revokedAt)}. Its token is refused, and its gateway keeps running as it is.`
  ]);
});

test("a refused report shows its time and reason", () => {
  const at = ago(1);
  assert.equal(appsGatewaySupervisorRefusedReportLine({ at, reason: "failed.takenAt" }), `LLM Router refused its report at ${when(at)}: failed.takenAt`);
});

test("a supervisor's row shows a refused report: one that never got a report through asks, and is not taken for one that never asked", () => {
  const refusedReport = { at: ago(0.5), reason: "The body is not a supervisor's report: its state is not valid." };
  const line = `LLM Router refused its report at ${when(refusedReport.at)}: The body is not a supervisor's report: its state is not valid.`;
  assert.deepEqual(appsGatewaySupervisorLines(supervisor({ refusedReport, report: undefined, seenAt: undefined }), context), [line]);
  const seenAt = ago(11);
  assert.deepEqual(appsGatewaySupervisorLines(supervisor({ refusedReport, seenAt, stale: true }), context), [`Not seen since ${when(seenAt)}.`, line]);
  assert.deepEqual(appsGatewaySupervisorLines(supervisor({ refusedReport, revokedAt: ago(0.2) }), context), [`Revoked at ${when(ago(0.2))}. Its token is refused, and its gateway keeps running as it is.`]);
});

test("the version warning names the supervisor, with an unknown version until its first check", () => {
  assert.equal(
    appsGatewaySupervisorVersionWarning(supervisor({ report: report({ binary: "2.1.300 (Claude Code)" }) }), "2.1.336"),
    "edge-1's gateway runs claude 2.1.300, older than 2.1.336, the release these fields were written for. A field it does not know fails the check."
  );
  assert.equal(
    appsGatewaySupervisorVersionWarning(supervisor({ report: report({ binary: "2.1.400" }) }), "2.1.336"),
    "edge-1's gateway runs claude 2.1.400, newer than 2.1.336, the release these fields were written for. A key added since then goes in the raw block."
  );
  assert.equal(appsGatewaySupervisorVersionWarning(supervisor({ report: report({ binary: "2.1.336" }) }), "2.1.336"), undefined);
  assert.equal(appsGatewaySupervisorVersionWarning(supervisor(), "2.1.336"), "edge-1 has not said which claude it runs yet. It says so once it has checked a version.");
  assert.equal(appsGatewaySupervisorVersionWarning(supervisor({ report: undefined, seenAt: undefined }), "2.1.336"), "edge-1 has not said which claude it runs yet. It says so once it has checked a version.");
  assert.equal(appsGatewaySupervisorVersionWarning(supervisor({ revokedAt: ago(1) }), "2.1.336"), undefined);
});

// What Copy copies is pasted into a shell, so it is the export and the command alone, and the words are outside it.
test("a new token's lines give the variables to set, and a block of the export and the command with the supervisor API's address", () => {
  const added = { supervisor: supervisor({ report: undefined, seenAt: undefined }), token: "llmr-sup-secret" };
  assert.deepEqual(appsGatewaySupervisorTokenLines({ added, api: { host: "127.0.0.1", port: 3459 }, desktop: false, document: remoteDocument }), {
    block: ["export LLMR_SUPERVISOR_TOKEN=llmr-sup-secret", "llmr apps-gateway-supervisor --llmr-url http://127.0.0.1:3459 --state-dir <folder>"],
    notes: [
      "The supervisor's shell needs GATEWAY_SECRET_CLIENT, GATEWAY_SECRET_JWT_2, GATEWAY_SECRET_JWT_1, and GATEWAY_SECRET_PG, set to the gateway's secrets.",
      "On the gateway's machine, run these in a shell, with a folder of the supervisor's own as --state-dir:"
    ],
    title: "The token of edge-1. It is shown this once: copy it now."
  });
});

test("a supervisor API on every address names a placeholder for this machine and needs --allow-http", () => {
  const added = { supervisor: supervisor(), token: "llmr-sup-secret" };
  assert.deepEqual(appsGatewaySupervisorTokenLines({ added, api: { host: "0.0.0.0", port: 3459 }, desktop: false }), {
    block: ["export LLMR_SUPERVISOR_TOKEN=llmr-sup-secret", "llmr apps-gateway-supervisor --llmr-url http://<this machine's address>:3459 --state-dir <folder> --allow-http"],
    notes: [
      "The supervisor API speaks plain http, which carries the token in the clear: --allow-http accepts that. Keep it on a network you trust.",
      "On the gateway's machine, run these in a shell, with a folder of the supervisor's own as --state-dir:"
    ],
    title: "The token of edge-1. It is shown this once: copy it now."
  });
  assert.equal(appsGatewaySupervisorTokenLines({ added, api: { host: "::1", port: 3459 }, desktop: false }).block[1], "llmr apps-gateway-supervisor --llmr-url http://[::1]:3459 --state-dir <folder>");
  assert.equal(appsGatewaySupervisorTokenLines({ added, api: { host: "10.0.0.5", port: 3459 }, desktop: false }).block[1], "llmr apps-gateway-supervisor --llmr-url http://10.0.0.5:3459 --state-dir <folder> --allow-http");
});

test("with the supervisor API off the lines say how to turn it on, and the desktop app says a supervisor cannot reach it", () => {
  const added = { supervisor: supervisor(), token: "llmr-sup-secret" };
  const off = appsGatewaySupervisorTokenLines({ added, api: null, desktop: false });
  assert.deepEqual(off.notes, ["The supervisor API is off. Start LLM Router with --supervisor-api-port.", "On the gateway's machine, run these in a shell, with a folder of the supervisor's own as --state-dir:"]);
  assert.deepEqual(off.block, ["export LLMR_SUPERVISOR_TOKEN=llmr-sup-secret", "llmr apps-gateway-supervisor --llmr-url <address> --state-dir <folder>"]);
  assert.equal(appsGatewaySupervisorTokenLines({ added, api: null, desktop: true }).notes[0], "A supervisor needs an LLM Router it can reach. Run llmr serve or the Docker image.");
});

test("the publish hint for a remote gateway reads the rows", () => {
  assert.equal(appsGatewayRemotePublishHint([], now), "No supervisor is asking for versions.");
  assert.equal(appsGatewayRemotePublishHint([supervisor({ seenAt: ago(3) }), supervisor({ revokedAt: ago(1) }), supervisor({ seenAt: undefined })], now), "No supervisor is asking for versions.");
  assert.equal(appsGatewayRemotePublishHint([supervisor({ seenAt: ago(3) }), supervisor({ seenAt: ago(1) })], now), undefined);
});

// As the publish's own refusal: it asks, but is not live, since a report LLM Router refuses settles no turn.
test("the publish hint names a supervisor whose reports are refused, while it asks", () => {
  const refusedReport = { at: ago(0.5), reason: "The body is not a supervisor's report: its state is not valid." };
  assert.equal(
    appsGatewayRemotePublishHint([supervisor({ seenAt: ago(3) }), supervisor({ name: "edge-2", refusedReport, report: undefined, seenAt: undefined })], now),
    "The supervisor edge-2 asks for versions, but LLM Router refuses its reports: The body is not a supervisor's report: its state is not valid."
  );
  assert.equal(appsGatewayRemotePublishHint([supervisor({ refusedReport: { ...refusedReport, at: ago(3) }, seenAt: ago(3) })], now), "No supervisor is asking for versions.");
  assert.equal(appsGatewayRemotePublishHint([supervisor({ refusedReport, revokedAt: ago(0.2), seenAt: ago(3) })], now), "No supervisor is asking for versions.");
});

function candidate(minutes: number): AppsGatewayVersion {
  return { createdAt: ago(30), document: remoteDocument, number: 5, sha256: "f".repeat(64), state: "candidate", updatedAt: ago(minutes) };
}

test("a candidate's line follows the turn", () => {
  assert.equal(appsGatewayCandidateLine({ candidate: candidate(0.5), now, turn: { kind: "canary", number: 5, seenAt: ago(0.2), supervisor: "a" } }), "a is trying it.");
  assert.equal(appsGatewayCandidateLine({ candidate: candidate(0.5), now, turn: { kind: "follow", number: 4, seenAt: ago(0.2), supervisor: "a" } }), "Waiting for a to finish.");
  assert.equal(appsGatewayCandidateLine({ candidate: candidate(0.5), now }), "Waiting for a supervisor.");
  assert.equal(appsGatewayCandidateLine({ candidate: candidate(2), now }), "No supervisor has taken it. Cancel, or check the supervisors.");
});

test("a turn whose holder has gone quiet says when another supervisor takes over", () => {
  const seenAt = ago(3);
  const takesOver = new Date(Date.parse(seenAt) + 8 * 60_000).toISOString();
  for (const kind of ["canary", "follow"] as const) {
    assert.equal(
      appsGatewayCandidateLine({ candidate: candidate(4), now, turn: { kind, number: 5, seenAt, supervisor: "a" } }),
      `a has not answered since ${when(seenAt)}. Another supervisor takes over at ${when(takesOver)}.`
    );
  }
});

test("the remove of a remote gateway with config says what is deleted and what its supervisors do", () => {
  assert.deepEqual(appsGatewayRemoteRemoveLines([]), [
    "Removing this gateway deletes its versions, its record, its supervisors and its history of events.",
    "Each supervisor keeps its gateway running as it is, and LLM Router refuses it from then on. Stop each on its own machine."
  ]);
  assert.deepEqual(appsGatewayRemoteRemoveLines(["Team"]).at(-1), "The provider Team uses this gateway and is left in place.");
});

// The page reads its supervisors with the versions, which it polls only during a publish, so by the click its rows can be
// minutes old and count none live.
test("a remote publish's confirmation counts the supervisors live at the click, read again then", async () => {
  const at = (number: number, state: AppsGatewayVersion["state"]) => ({ createdAt: ago(30), document: remoteDocument, documentHash: activeHash, number, sha256: "f".repeat(64), state, updatedAt: ago(5) });
  const versions = { editorsVersion: appsGatewayEditorsVersion, newSecrets: [], versions: [at(5, "draft"), at(4, "active")] };
  const api = {
    checkAppsGatewayDraft: async () => ({ rendered: true as const }),
    getAppsGatewaySupervisors: async () => ({ api: null, events: [], supervisors: [supervisor(), supervisor({ name: "edge-2" })] })
  };
  const asked = await askAppsGatewayPublish(api, { gatewayId: "g-1", number: 5, remote: true, versions }, () => now);
  assert.deepEqual(asked.problems, []);
  assert.match(asked.confirm?.lines.join(" ") ?? "", /The replicas restart one at a time\./);
});

test("a failed read keeps the fast poll of a publish going, and a read that answers settles it", () => {
  const listing = (state: AppsGatewayVersion["state"]) => ({
    result: { versions: { editorsVersion: appsGatewayEditorsVersion, newSecrets: [], versions: [{ createdAt: ago(1), document: remoteDocument, documentHash: candidateHash, number: 5, sha256: "f".repeat(64), state, updatedAt: ago(1) }] } },
    state: "loaded" as const
  });
  const failed = { error: "fetch failed", state: "failed" as const };
  assert.equal(appsGatewayPublishingAfterRead(false, listing("candidate")), true);
  assert.equal(appsGatewayPublishingAfterRead(true, failed), true);
  assert.equal(appsGatewayPublishingAfterRead(false, failed), false);
  assert.equal(appsGatewayPublishingAfterRead(true, listing("active")), false);
  assert.equal(appsGatewayPublishingAfterRead(true, { result: {}, state: "loaded" }), false);
});

test("a check from outside that could not run after a remote publish says the version is active all the same", () => {
  assert.equal(appsGatewayOutsideCheckFailedLine(5, "fetch failed"), "Version 5 is active, but the check from outside could not run: fetch failed");
});

function publishFixture(supervisors: AppsGatewaySupervisor[] = [], check: () => Promise<{ problems: string[] } | { rendered: true }> = async () => ({ rendered: true as const })) {
  const at = (number: number, state: AppsGatewayVersion["state"]) => ({ createdAt: ago(30), document: remoteDocument, documentHash: activeHash, number, sha256: "f".repeat(64), state, updatedAt: ago(5) });
  const versions = { editorsVersion: appsGatewayEditorsVersion, newSecrets: [], versions: [at(5, "draft"), at(4, "active")] };
  const api = { checkAppsGatewayDraft: check, getAppsGatewaySupervisors: async () => ({ api: null, events: [], supervisors }) };
  return { api, versions };
}

test("an owned gateway's publish reads no supervisors, and its confirmation names none", async () => {
  const { versions } = publishFixture();
  const api = {
    checkAppsGatewayDraft: async () => ({ binaryPath: "/usr/local/bin/claude", binaryVersion: "2.1.336" }),
    getAppsGatewaySupervisors: async (): Promise<never> => {
      throw new Error("an owned gateway has no supervisors");
    }
  };
  const asked = await askAppsGatewayPublish(api, { gatewayId: "g-1", number: 5, remote: false, versions }, () => now);
  assert.ok(asked.confirm);
  assert.doesNotMatch(asked.confirm.lines.join(" "), /supervisor/i);
});

test("a remote publish's confirmation counts only the live supervisors", async () => {
  const { api, versions } = publishFixture([supervisor(), supervisor({ name: "edge-2", seenAt: ago(3) })]);
  const asked = await askAppsGatewayPublish(api, { gatewayId: "g-1", number: 5, remote: true, versions }, () => now);
  assert.doesNotMatch(asked.confirm?.lines.join(" ") ?? "", /one at a time/);
  assert.match(asked.confirm?.lines.join(" ") ?? "", /With one supervisor/);
});

test("a publish of a version that is not the draft says why, and a check with problems leaves them to the check", async () => {
  const { api, versions } = publishFixture([supervisor()]);
  const active = await askAppsGatewayPublish(api, { gatewayId: "g-1", number: 4, remote: true, versions }, () => now);
  assert.deepEqual(active.problems, [appsGatewayPublishUnasked(4, versions.versions)]);
  const failing = publishFixture([supervisor()], async () => ({ problems: ["oidc.issuer is not a URL"] }));
  const refused = await askAppsGatewayPublish(failing.api, { gatewayId: "g-1", number: 5, remote: true, versions: failing.versions }, () => now);
  assert.deepEqual(refused.problems, []);
  assert.equal(refused.confirm, undefined);
});

test("a read that lists only a draft ends the fast poll", () => {
  const listing = { result: { versions: { editorsVersion: appsGatewayEditorsVersion, newSecrets: [], versions: [{ createdAt: ago(1), document: remoteDocument, documentHash: candidateHash, number: 5, sha256: "f".repeat(64), state: "draft" as const, updatedAt: ago(1) }] } }, state: "loaded" as const };
  assert.equal(appsGatewayPublishingAfterRead(true, listing), false);
});
