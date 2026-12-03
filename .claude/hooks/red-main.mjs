import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

// Fails open: a session must start without gh, without a network and outside this repository.
let cwd;
try {
  cwd = JSON.parse(readFileSync(0, "utf8")).cwd;
} catch {
  process.exit(0);
}

// The repository is read from origin: in a fork, gh picks the parent until `gh repo set-default` is run.
const origin = spawnSync("git", ["remote", "get-url", "origin"], { cwd, encoding: "utf8", stdio: "pipe" }).stdout ?? "";
const repo = origin.trim().match(/github\.com[:/]([^/\s]+\/[^/\s]+?)(?:\.git)?$/)?.[1];
const text = process.env.LLMR_RED_MAIN_RUNS ?? (repo ? spawnSync("gh", ["run", "list", "--repo", repo, "--branch", "main", "--workflow", "test.yml", "--limit", "30", "--json", "conclusion,databaseId,headSha"], { cwd, encoding: "utf8", stdio: "pipe", timeout: 10_000 }).stdout : "");
let runs;
try {
  runs = JSON.parse(text);
} catch {}
if (!Array.isArray(runs)) {
  process.exit(0);
}

// The run's id, not its commit: a merge commit is named in the docs for the merge itself.
const red = new Set(["failure", "startup_failure", "timed_out"]);
const named = (id) => spawnSync("git", ["grep", "-q", "-F", "--untracked", String(id), "--", ":/docs/superpowers"], { cwd, stdio: "ignore" }).status === 0;
for (const run of runs.filter((item) => red.has(item.conclusion) && !named(item.databaseId))) {
  console.log(`The Tests run on main failed at ${run.headSha.slice(0, 8)} and no file under docs/superpowers names run ${run.databaseId}. Read it before other work (gh run view ${run.databaseId} --log-failed${repo ? ` --repo ${repo}` : ""}), then name the run under docs/superpowers: in the fault's row of the open findings register, or in its closing entry once it is fixed.`);
}
