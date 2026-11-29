import assert from "node:assert/strict";
import test from "node:test";
import { firstAttemptRates, gateVerdict } from "../../scripts/ci-first-attempts.mjs";

const run = (id, createdAt, jobs) => ({ createdAt, id, jobs: Object.entries(jobs).map(([name, conclusion]) => ({ conclusion, name })) });
const runs = [
  run(3, "2026-12-03T00:00:00Z", { linux: "success", windows: "success" }),
  run(1, "2026-12-01T00:00:00Z", { linux: "success", windows: "failure" }),
  run(2, "2026-12-02T00:00:00Z", { linux: "failure", windows: "cancelled" }),
  run(4, "2026-12-04T00:00:00Z", { linux: "success", windows: "success" })
];

test("first-attempt rates count finished jobs only, name the failed runs and count the clean runs since the last failure", () => {
  const rates = firstAttemptRates(runs);
  assert.deepEqual(rates.get("windows"), { cleanStreak: 2, failed: 1, failedRuns: [1], finished: 3 });
  assert.deepEqual(rates.get("linux"), { cleanStreak: 2, failed: 1, failedRuns: [2], finished: 4 });
});

test("the gate passes only with enough finished runs and a rate at or under the baseline's", () => {
  const rates = firstAttemptRates(runs);
  const gate = (minRuns) => gateVerdict(rates, { baseline: "linux", candidate: "windows", minRuns });
  assert.equal(gate(4).pass, false, "3 finished runs are fewer than 4");
  assert.equal(gate(3).pass, false, "1 of 3 is a higher rate than 1 of 4");
  assert.equal(gateVerdict(rates, { baseline: "windows", candidate: "linux", minRuns: 4 }).pass, true, "1 of 4 is under 1 of 3");
  assert.equal(gateVerdict(rates, { baseline: "linux", candidate: "missing", minRuns: 1 }).pass, false);
  const clean = firstAttemptRates([run(1, "2026-12-01T00:00:00Z", { linux: "success", windows: "success" })]);
  assert.equal(gateVerdict(clean, { baseline: "linux", candidate: "windows", minRuns: 1 }).pass, true, "none failed on either side");
});
