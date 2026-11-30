import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

// Fails open: a session must start without gh, without a network and outside this repository.
let cwd;
try {
  cwd = JSON.parse(readFileSync(0, "utf8")).cwd;
} catch {
  process.exit(0);
}

const text = process.env.LLMR_RED_MAIN_RUNS ?? spawnSync("gh", ["run", "list", "--branch", "main", "--workflow", "test.yml", "--limit", "30", "--json", "conclusion,databaseId,headSha"], { cwd, encoding: "utf8", stdio: "pipe", timeout: 10_000 }).stdout;
let runs;
try {
  runs = JSON.parse(text);
} catch {
  process.exit(0);
}

// The run's id, not its commit: a merge commit is named in the docs for the merge itself.
const named = (id) => spawnSync("git", ["grep", "-q", "-F", "--untracked", String(id), "--", "docs/superpowers"], { cwd, stdio: "ignore" }).status === 0;
for (const run of runs.filter((item) => item.conclusion === "failure" && !named(item.databaseId))) {
  console.log(`The Tests run on main failed at ${run.headSha.slice(0, 8)} and no file under docs/superpowers names run ${run.databaseId}. Read it before other work (gh run view ${run.databaseId} --log-failed), then fix the fault or give it a row in the open findings register that names the run.`);
}
