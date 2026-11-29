import { execFileSync } from "node:child_process";
import path from "node:path";
import { parseArgs } from "node:util";

/**
 * @typedef {{ createdAt: string; id: number; jobs: { conclusion: string | null; name: string; ranMs?: number }[] }} Run
 * @typedef {{ cleanStreak: number; failed: number; failedRuns: number[]; finished: number }} Rate
 */

// The Tests workflow's timeout-minutes. A job that reaches it is reported as cancelled, like one a newer push replaced.
const defaultJobTimeoutMs = 30 * 60 * 1_000;

/**
 * @param {Run[]} runs
 * @param {{ jobTimeoutMs?: number }} [options]
 */
export function firstAttemptRates(runs, { jobTimeoutMs = defaultJobTimeoutMs } = {}) {
  /** @type {Map<string, Rate>} */
  const rates = new Map();
  const ordered = [...runs].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  for (const run of ordered) {
    for (const job of run.jobs) {
      const failed = job.conclusion === "failure" || job.conclusion === "timed_out" ||
        (job.conclusion === "cancelled" && (job.ranMs ?? 0) >= jobTimeoutMs);
      if (job.conclusion !== "success" && !failed) continue;
      const rate = rates.get(job.name) ?? { cleanStreak: 0, failed: 0, failedRuns: [], finished: 0 };
      rate.finished += 1;
      if (failed) {
        rate.failed += 1;
        rate.failedRuns.push(run.id);
        rate.cleanStreak = 0;
      } else {
        rate.cleanStreak += 1;
      }
      rates.set(job.name, rate);
    }
  }
  return rates;
}

/**
 * @param {Map<string, Rate>} rates
 * @param {{ baseline: string; candidate: string; minRuns: number }} options
 */
export function gateVerdict(rates, { baseline, candidate, minRuns }) {
  const base = rates.get(baseline);
  const cand = rates.get(candidate);
  if (!base) return { pass: false, reason: `no finished first attempts of ${baseline}` };
  if (!cand) return { pass: false, reason: `no finished first attempts of ${candidate}` };
  if (cand.finished < minRuns) return { pass: false, reason: `${candidate} has ${cand.finished} finished first attempts, fewer than ${minRuns}` };
  const counts = `${candidate} failed ${cand.failed} of ${cand.finished}, ${baseline} failed ${base.failed} of ${base.finished}`;
  return cand.failed * base.finished <= base.failed * cand.finished
    ? { pass: true, reason: `${counts}: a rate at or under the baseline's` }
    : { pass: false, reason: `${counts}: a rate above the baseline's` };
}

/** @param {string} endpoint */
function ghApi(endpoint, paginate = false) {
  const args = ["api", ...(paginate ? ["--paginate", "--slurp"] : []), endpoint];
  return JSON.parse(execFileSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
}

/** @param {string[]} argv */
function main(argv) {
  const { values } = parseArgs({
    args: argv,
    options: {
      baseline: { type: "string" },
      candidate: { type: "string" },
      event: { type: "string" },
      "min-runs": { type: "string" },
      repo: { type: "string" },
      since: { type: "string" }
    }
  });
  if (!values.repo || !values.since) {
    throw new Error("usage: node scripts/ci-first-attempts.mjs --repo=<owner/name> --since=<ISO time> [--event=pull_request|push] [--candidate=<job name> --baseline=<job name> --min-runs=<n>]");
  }
  const minRuns = Number(values["min-runs"] ?? 1);
  if (values.candidate && (!values.baseline || !Number.isInteger(minRuns) || minRuns < 1)) {
    throw new Error("--candidate needs --baseline=<job name>, and --min-runs must be a whole number of 1 or more");
  }
  const event = values.event ? `&event=${encodeURIComponent(values.event)}` : "";
  const pages = ghApi(`repos/${values.repo}/actions/workflows/test.yml/runs?per_page=100&created=${encodeURIComponent(`>=${values.since}`)}${event}`, true);
  /** @type {Run[]} */
  const runs = pages
    .flatMap((page) => page.workflow_runs)
    .map((run) => ({
      createdAt: run.created_at,
      id: run.id,
      jobs: ghApi(`repos/${values.repo}/actions/runs/${run.id}/attempts/1/jobs?per_page=100`).jobs.map((job) => ({
        conclusion: job.conclusion,
        name: job.name,
        ranMs: Date.parse(job.completed_at) - Date.parse(job.started_at)
      }))
    }));
  console.log(`${runs.length} Tests runs`);
  const rates = firstAttemptRates(runs);
  for (const name of [...rates.keys()].sort()) {
    const rate = rates.get(name);
    const failedRuns = rate.failedRuns.length > 0 ? `, failed runs ${rate.failedRuns.join(" ")}` : "";
    console.log(`${name}: failed ${rate.failed} of ${rate.finished}, clean streak ${rate.cleanStreak}${failedRuns}`);
  }
  if (values.candidate) {
    const verdict = gateVerdict(rates, { baseline: values.baseline ?? "", candidate: values.candidate, minRuns });
    console.log(`${verdict.pass ? "PASS" : "FAIL"}: ${verdict.reason}`);
    process.exitCode = verdict.pass ? 0 : 1;
  }
}

if (process.argv[1] && path.basename(process.argv[1]) === "ci-first-attempts.mjs") {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
