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

test("a job cancelled at its timeout is a failed first attempt, and one cancelled sooner, skipped or still running counts for nothing", () => {
  const job = (conclusion, minutes) => ({ conclusion, name: "mac", ranMs: minutes * 60_000 });
  const rates = firstAttemptRates([
    { createdAt: "2026-12-01T00:00:00Z", id: 1, jobs: [job("success", 4)] },
    { createdAt: "2026-12-02T00:00:00Z", id: 2, jobs: [job("cancelled", 35)] },
    { createdAt: "2026-12-03T00:00:00Z", id: 3, jobs: [job("cancelled", 2)] },
    { createdAt: "2026-12-04T00:00:00Z", id: 4, jobs: [job("skipped", 0)] },
    { createdAt: "2026-12-05T00:00:00Z", id: 5, jobs: [job(null, 0)] },
    { createdAt: "2026-12-06T00:00:00Z", id: 6, jobs: [job("timed_out", 30)] },
    { createdAt: "2026-12-07T00:00:00Z", id: 7, jobs: [job("success", 4)] }
  ]);
  assert.deepEqual(rates.get("mac"), { cleanStreak: 1, failed: 2, failedRuns: [2, 6], finished: 4 });
});

test("the gate passes only with enough finished runs and a rate at or under the baseline's", () => {
  const rates = firstAttemptRates(runs);
  const gate = (minRuns) => gateVerdict(rates, { baseline: "linux", candidate: "windows", minRuns });
  assert.equal(gate(4).pass, false, "3 finished runs are fewer than 4");
  assert.equal(gate(3).pass, false, "1 of 3 is a higher rate than 1 of 4");
  assert.equal(gateVerdict(rates, { baseline: "windows", candidate: "linux", minRuns: 4 }).pass, true, "1 of 4 is under 1 of 3");
  assert.equal(gateVerdict(rates, { baseline: "linux", candidate: "missing", minRuns: 1 }).pass, false);
  assert.equal(gateVerdict(rates, { baseline: "missing", candidate: "linux", minRuns: 1 }).pass, false);
  const clean = firstAttemptRates([run(1, "2026-12-01T00:00:00Z", { linux: "success", windows: "success" })]);
  assert.equal(gateVerdict(clean, { baseline: "linux", candidate: "windows", minRuns: 1 }).pass, true, "none failed on either side");
});
