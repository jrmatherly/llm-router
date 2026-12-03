import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

// Fails open: a session must start without gh, without a network and outside this repository.
let cwd;
try {
  cwd = JSON.parse(readFileSync(0, "utf8")).cwd;
} catch {
  process.exit(0);
}

// The repository is read from origin: in a fork, gh's own {owner}/{repo} names the parent until `gh repo set-default` is run.
const origin = spawnSync("git", ["remote", "get-url", "origin"], { cwd, encoding: "utf8", stdio: "pipe" }).stdout ?? "";
const repo = origin.trim().match(/github\.com[:/]([^/\s]+\/[^/\s]+?)(?:\.git)?$/)?.[1];
const text = process.env.LLMR_DEPENDABOT_ALERTS ?? (repo ? spawnSync("gh", ["api", `repos/${repo}/dependabot/alerts?state=open&per_page=100`], { cwd, encoding: "utf8", stdio: "pipe", timeout: 10_000 }).stdout : "");
let alerts;
try {
  alerts = JSON.parse(text);
} catch {}
if (!Array.isArray(alerts)) {
  process.exit(0);
}

// The words and the number together: an alert number alone is short enough to match a line count or a port.
const named = (number) => spawnSync("git", ["grep", "-q", "-E", "--untracked", `Dependabot alert ${number}([^0-9]|$)`, "--", ":/docs/superpowers"], { cwd, stdio: "ignore" }).status === 0;
const severities = ["low", "medium", "high", "critical"];
const byPackage = new Map();
let count = 0;
for (const alert of alerts) {
  const name = alert?.dependency?.package?.name;
  if (!Number.isInteger(alert?.number) || typeof name !== "string" || named(alert.number)) continue;
  const entry = byPackage.get(name) ?? { numbers: [], severity: -1 };
  entry.numbers.push(alert.number);
  entry.severity = Math.max(entry.severity, severities.indexOf(alert.security_advisory?.severity));
  byPackage.set(name, entry);
  count += 1;
}
if (count > 0) {
  const list = [...byPackage].sort(([a], [b]) => a.localeCompare(b)).map(([name, { numbers, severity }]) => {
    const sorted = numbers.sort((a, b) => a - b);
    const joined = sorted.length > 1 ? `${sorted.slice(0, -1).join(", ")} and ${sorted.at(-1)}` : String(sorted[0]);
    return `${name} ${joined} (${severities[severity] ?? "severity not given"})`;
  });
  console.log(`${count} open Dependabot alert${count > 1 ? "s are" : " is"} named by no file under docs/superpowers: ${list.join(", ")}. Renovate raises no fix for a package under overrides or one that is only in the lockfile, so read each (gh api repos/${repo ?? "{owner}/{repo}"}/dependabot/alerts/<number>), then name it as "Dependabot alert <number>" under docs/superpowers: in its row of the open findings register, with what was decided.`);
}
