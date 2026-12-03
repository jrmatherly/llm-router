import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

const hooksDir = path.join(process.cwd(), ".claude", "hooks");
const run = (script, payload, env = {}) => spawnSync(process.execPath, [path.join(hooksDir, script)], {
  encoding: "utf8",
  env: { ...process.env, ...env },
  input: JSON.stringify(payload)
});
const projectName = JSON.parse(readFileSync(path.join(process.cwd(), "package.json"), "utf8")).name;
const tempRepo = (name = projectName) => {
  const dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), "llmr-gate-")));
  mkdirSync(path.join(dir, "node_modules"));
  writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name }));
  return dir;
};
const pass = JSON.stringify([[process.execPath, ["-e", "process.exit(0)"]]]);
const fail = JSON.stringify([[process.execPath, ["-e", "console.log('tsc says no'); process.exit(1)"]]]);

test("protect blocks the model catalog and names the generator", () => {
  const r = run("protect-generated.mjs", { tool_name: "Edit", tool_input: { file_path: "/repo/packages/core/models.json" } });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /npm run models:build/);
});
test("protect blocks a Serena edit by relative path", () => {
  assert.equal(run("protect-generated.mjs", { tool_name: "mcp__serena__replace_content", tool_input: { relative_path: "packages/ui/src/generated/claude-code-config-options.json" } }).status, 2);
});
test("protect blocks a project-wide Serena replace_in_files", () => {
  assert.equal(run("protect-generated.mjs", { tool_name: "mcp__serena__replace_in_files", tool_input: { needle: "a", repl: "b", mode: "literal" } }).status, 2);
});
test("protect blocks a dot-prefixed Serena scope that contains a generated file", () => {
  assert.equal(run("protect-generated.mjs", { tool_name: "mcp__serena__replace_in_files", tool_input: { relative_path: "./packages/core", needle: "a", repl: "b", mode: "literal" } }).status, 2);
});
test("protect allows a scoped Serena replace_in_files", () => {
  assert.equal(run("protect-generated.mjs", { tool_name: "mcp__serena__replace_in_files", tool_input: { relative_path: "packages/core/src/routing", needle: "a", repl: "b", mode: "literal" } }).status, 0);
});
test("protect blocks relative dist paths but not node_modules dist", () => {
  assert.equal(run("protect-generated.mjs", { tool_name: "Write", tool_input: { file_path: "dist/main/x.js" } }).status, 2);
  assert.equal(run("protect-generated.mjs", { tool_name: "Write", tool_input: { file_path: "/repo/node_modules/x/dist/y.js" } }).status, 0);
});
test("protect allows ordinary source and ignores payloads with no path", () => {
  assert.equal(run("protect-generated.mjs", { tool_name: "Edit", tool_input: { file_path: "/repo/packages/core/src/x.ts" } }).status, 0);
  assert.equal(run("protect-generated.mjs", { tool_name: "Edit", tool_input: {} }).status, 0);
});
test("protect blocks when its hook input is not JSON", () => {
  const r = spawnSync(process.execPath, [path.join(hooksDir, "protect-generated.mjs")], { encoding: "utf8", input: "not json" });
  assert.equal(r.status, 2);
});
test("gate passes through non-commit git commands without running checks", () => {
  for (const command of ["git status", "git log --oneline", "legit commit", "git committed", "git add commit.txt", "git log -- gate-commit.mjs", "git commit-tree abc"]) {
    assert.equal(run("gate-commit.mjs", { cwd: tempRepo(), tool_name: "Bash", tool_input: { command } }, { LLMR_GATE_COMMANDS: fail }).status, 0, command);
  }
});
test("settings wire the commit gate to Bash and the Jean commit tool", () => {
  const { hooks } = JSON.parse(readFileSync(path.join(process.cwd(), ".claude", "settings.json"), "utf8"));
  const gated = (tool) => hooks.PreToolUse.some(({ matcher, hooks: handlers }) => matcher.split("|").includes(tool) && handlers.some(({ args }) => args?.some((arg) => arg.endsWith("gate-commit.mjs"))));
  assert.ok(gated("Bash"));
  assert.ok(gated("mcp__jean__create_commit"));
});
test("gate recognizes the common commit spellings", () => {
  for (const command of ["git commit -m x", "git -C sub commit", "git -c a=b commit -m x", "git --no-pager commit -m x", "git --git-dir=.git --work-tree=. commit", "rtk git commit -m x", "npm test && git commit -m x", "/usr/bin/git commit -m x", "cd sub && /usr/bin/git commit -m x", "command git commit -m x", "bash -c \"git commit -m x\"", "sh -c 'git commit -m x'", "(git commit -m x)", "echo $(git commit -m x)", "echo `git commit -m x`", "git -C \"my dir\" commit -m x", "git -c user.name=\"A B\" commit -m x", "git --git-dir='a b/.git' commit -m x", "sh -c 'git -C \"my dir\" commit'", "git -c user.name=O\\'Brien commit -m x", "git -c a=b\\\" commit -m x", "git -c user.name=O\\'Brien commit -m 'x y'", "git -c a=\"b c\" -c d='e f' commit", "sh -c \"git -C \\\"my dir\\\" commit\"", "\\git commit -m x", "\"git\" commit -m x", "git \"commit\" -m x", "git \\\n  commit -m x", "git commit>/dev/null -m x", "git commit\\\n -m x", "git -c a=\"b;c\" commit", "git -c a=b 2>&1 commit"]) {
    const r = run("gate-commit.mjs", { cwd: tempRepo(), tool_name: "Bash", tool_input: { command } }, { LLMR_GATE_COMMANDS: fail });
    assert.equal(r.status, 2, command);
  }
});
test("gate blocks a Bash commit and the Jean commit tool when a check fails, reporting its output", () => {
  for (const tool of [{ tool_name: "Bash", tool_input: { command: "git commit -m x" } }, { tool_name: "mcp__jean__create_commit", tool_input: { message: "x" } }]) {
    const r = run("gate-commit.mjs", { cwd: tempRepo(), ...tool }, { LLMR_GATE_COMMANDS: fail });
    assert.equal(r.status, 2, tool.tool_name);
    assert.match(r.stderr, /tsc says no/);
  }
});
test("gate skips a checkout of another project instead of running its scripts", () => {
  const r = run("gate-commit.mjs", { cwd: tempRepo("someone-elses-package"), tool_name: "Bash", tool_input: { command: "git commit -m x" } }, { LLMR_GATE_COMMANDS: fail });
  assert.equal(r.status, 0, r.stderr);
});
test("gate blocks a tree without node_modules", () => {
  const dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), "llmr-gate-bare-")));
  writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: projectName }));
  const r = run("gate-commit.mjs", { cwd: dir, tool_name: "Bash", tool_input: { command: "git commit -m x" } }, { LLMR_GATE_COMMANDS: pass });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /npm ci/);
});
test("gate runs in the hook input cwd, not CLAUDE_PROJECT_DIR", () => {
  const dir = tempRepo();
  const record = JSON.stringify([[process.execPath, ["-e", "require('fs').writeFileSync('ran-here', process.cwd())"]]]);
  const r = run("gate-commit.mjs", { cwd: dir, tool_name: "Bash", tool_input: { command: "git commit -m x" } }, { LLMR_GATE_COMMANDS: record, CLAUDE_PROJECT_DIR: "/nonexistent" });
  assert.equal(r.status, 0);
  assert.equal(readFileSync(path.join(dir, "ran-here"), "utf8"), dir);
});
test("gate runs in the checkout a cd or git -C in the command names, not the session's folder", () => {
  const session = tempRepo();
  const target = tempRepo();
  const record = JSON.stringify([[process.execPath, ["-e", "require('fs').writeFileSync('ran-here', process.cwd())"]]]);
  for (const [command, ranIn] of [
    [`cd ${target} && git commit -m x`, target],
    [`git -C ${target} commit -m x`, target],
    [`cd '${path.dirname(target)}' && git -C "${path.basename(target)}" commit -m x`, target],
    ["cd $NOT_SET_HERE && git commit -m x", session],
    [`cd ${session} && cd ${target} && git commit -m x`, target],
    [`git commit -m x && cd ${target}`, session],
    [`(cd ${target} && git pull) && git commit -m x`, session],
    [`git add . && cd ${target} && git commit -m x`, target],
    [`git -C ${session} add . && git -C ${target} commit -m x`, target],
    [`bash -c "cd ${target} && git commit -m x"`, target],
    [`cd -- ${target} && git commit -m x`, target],
    [`cd -P ${target} && git commit -m x`, target],
    [`pushd ${target} && git commit -m x`, target],
    [`cd ~/${path.basename(target)} && git commit -m x`, target]
  ]) {
    const r = run("gate-commit.mjs", { cwd: session, tool_name: "Bash", tool_input: { command } }, { HOME: path.dirname(target), LLMR_GATE_COMMANDS: record });
    assert.equal(r.status, 0, `${command}: ${r.stderr}`);
    assert.equal(readFileSync(path.join(ranIn, "ran-here"), "utf8"), ranIn, command);
    rmSync(path.join(ranIn, "ran-here"));
  }
});
test("gate still checks the session's checkout when the folder a command names is another project", () => {
  const session = tempRepo();
  const other = tempRepo("someone-elses-package");
  for (const command of [
    `git -C ${other} status && git commit -m x`,
    `(cd ${other} && git pull) && git commit -m x`,
    `echo cd ${other}; git commit -m x`
  ]) {
    const r = run("gate-commit.mjs", { cwd: session, tool_name: "Bash", tool_input: { command } }, { LLMR_GATE_COMMANDS: fail });
    assert.equal(r.status, 2, command);
    assert.match(r.stderr, new RegExp(` in ${session}$`, "m"), command);
  }
});
test("gate checks the repository when the command enters a workspace folder with its own package name", () => {
  const repo = tempRepo();
  assert.equal(spawnSync("git", ["init", "-q"], { cwd: repo }).status, 0);
  mkdirSync(path.join(repo, "packages", "core"), { recursive: true });
  writeFileSync(path.join(repo, "packages", "core", "package.json"), JSON.stringify({ name: "@llm-router/core" }));
  const r = run("gate-commit.mjs", { cwd: repo, tool_name: "Bash", tool_input: { command: "cd packages/core && git commit -m x" } }, { LLMR_GATE_COMMANDS: fail });
  assert.equal(r.status, 2);
  assert.match(r.stderr, new RegExp(` in ${repo}$`, "m"));
});
test("gate keeps a failing check's last stdout lines after its stderr, where a test runner names the failing test", () => {
  // The name is built at run time because the block message also quotes the check's command line.
  const check = "console.log('not ok 1 - ' + ['the', 'failing', 'test'].join(' ')); for (let i = 0; i < 40; i++) console.log('stdout ' + i); for (let i = 0; i < 25; i++) console.error('stderr ' + i); process.exit(1)";
  const r = run("gate-commit.mjs", { cwd: tempRepo(), tool_name: "Bash", tool_input: { command: "git commit -m x" } }, { LLMR_GATE_COMMANDS: JSON.stringify([[process.execPath, ["-e", check]]]) });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /the failing test/);
});

test("gate default checks are typecheck, lint and the architecture tests", () => {
  const repo = (lintExit) => {
    const dir = tempRepo();
    const step = (name, exit = 0) => `node -e "require('fs').appendFileSync('order', '${name} '); process.exit(${exit})"`;
    writeFileSync(path.join(dir, "package.json"), JSON.stringify({
      name: projectName,
      scripts: { lint: step("lint", lintExit), "test:architecture": step("test:architecture"), typecheck: step("typecheck") }
    }));
    return dir;
  };
  const gate = (dir) => run("gate-commit.mjs", { cwd: dir, tool_name: "Bash", tool_input: { command: "git commit -m x" } }, { LLMR_GATE_COMMANDS: "" });

  const passing = repo(0);
  assert.equal(gate(passing).status, 0);
  assert.equal(readFileSync(path.join(passing, "order"), "utf8"), "typecheck lint test:architecture ");

  const failing = repo(1);
  const blocked = gate(failing);
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /npm run lint failed/);
  assert.equal(readFileSync(path.join(failing, "order"), "utf8"), "typecheck lint ");
});

test("a session start names a red Tests run on main that no file under docs/superpowers names", () => {
  const dir = tempRepo();
  spawnSync("git", ["init", "-q"], { cwd: dir });
  mkdirSync(path.join(dir, "docs", "superpowers"), { recursive: true });
  writeFileSync(path.join(dir, "docs", "superpowers", "findings.md"), "| F-TEST-1 | Failed once, run 222. |\n");
  const runs = JSON.stringify([
    { conclusion: "failure", databaseId: 111, headSha: "f0e1d2c3b4a5968778695a4b3c2d1e0ff0e1d2c3" },
    { conclusion: "failure", databaseId: 222, headSha: "0f1e2d3c4b5a69788796a5b4c3d2e1f00f1e2d3c" },
    { conclusion: "success", databaseId: 333, headSha: "89abcdef0123456789abcdef0123456789abcdef" },
    { conclusion: "", databaseId: 444, headSha: "89abcdef0123456789abcdef0123456789abcdef" },
    { conclusion: "cancelled", databaseId: 555, headSha: "89abcdef0123456789abcdef0123456789abcdef" },
    { conclusion: "timed_out", databaseId: 666, headSha: "a1b2c3d4e5f60718293a4b5c6d7e8f9001a2b3c4" }
  ]);
  mkdirSync(path.join(dir, "packages", "core"), { recursive: true });
  for (const cwd of [dir, path.join(dir, "packages", "core")]) {
    const r = run("red-main.mjs", { cwd }, { LLMR_RED_MAIN_RUNS: runs });
    assert.equal(r.status, 0);
    assert.deepEqual(r.stdout.trim().split("\n").map((line) => line.match(/gh run view (\d+) --log-failed/)?.[1]), ["111", "666"], r.stdout);
    assert.match(r.stdout, /failed at f0e1d2c3 /);
  }
});
test("a session start says nothing and does not fail when the runs cannot be read", () => {
  for (const runs of ["", "not json", "null", "{}"]) {
    const r = run("red-main.mjs", { cwd: process.cwd() }, { LLMR_RED_MAIN_RUNS: runs, PATH: "" });
    assert.equal(r.status, 0, runs);
    assert.equal(r.stdout, "", runs);
  }
});
test("a session start asks for the runs of origin's repository, not the one gh resolves in a fork", { skip: process.platform === "win32" }, () => {
  const dir = tempRepo();
  spawnSync("git", ["init", "-q"], { cwd: dir });
  spawnSync("git", ["remote", "add", "origin", "https://github.com/someone/some-fork.git"], { cwd: dir });
  spawnSync("git", ["remote", "add", "upstream", "https://github.com/parent/project.git"], { cwd: dir });
  const bin = mkdtempSync(path.join(os.tmpdir(), "llmr-fake-gh-"));
  const seen = path.join(bin, "args");
  const runs = JSON.stringify([{ conclusion: "failure", databaseId: 111, headSha: "f0e1d2c3b4a5968778695a4b3c2d1e0ff0e1d2c3" }]);
  writeFileSync(path.join(bin, "gh"), `#!/bin/sh\nprintf '%s\\n' "$@" > '${seen}'\nprintf '%s' '${runs}'\n`, { mode: 0o755 });
  const r = run("red-main.mjs", { cwd: dir }, { LLMR_RED_MAIN_RUNS: undefined, PATH: `${bin}${path.delimiter}${process.env.PATH}` });
  assert.equal(r.status, 0);
  const args = readFileSync(seen, "utf8").trim().split("\n");
  assert.equal(args[args.indexOf("--repo") + 1], "someone/some-fork", args.join(" "));
  assert.match(r.stdout, /gh run view 111 --log-failed --repo someone\/some-fork\)/);
  const noOrigin = tempRepo();
  spawnSync("git", ["init", "-q"], { cwd: noOrigin });
  rmSync(seen);
  const silent = run("red-main.mjs", { cwd: noOrigin }, { LLMR_RED_MAIN_RUNS: undefined, PATH: `${bin}${path.delimiter}${process.env.PATH}` });
  assert.deepEqual([silent.status, silent.stdout], [0, ""], "with no origin, gh is not asked");
  assert.throws(() => readFileSync(seen), /ENOENT/);
});
test("a repository is read only from a remote on github.com itself", async () => {
  const { githubRepo } = await import(pathToFileURL(path.join(hooksDir, "origin-repo.mjs")).href);
  for (const url of ["https://github.com/o/r.git", "https://github.com/o/r", "https://github.com/o/r/", "https://github.com/o/r.git/", "git@github.com:o/r.git", "ssh://git@github.com/o/r.git", "ssh://git@github.com:22/o/r.git", "https://user:token@github.com/o/r.git", "https://www.github.com/o/r", " https://github.com/o/r.git\n"]) {
    assert.equal(githubRepo(url), "o/r", url);
  }
  assert.equal(githubRepo("https://github.com/o/r.js"), "o/r.js");
  assert.equal(githubRepo("https://github.com/o/my.repo.git"), "o/my.repo");
  for (const url of ["https://notgithub.com/o/r.git", "https://evil.com/github.com/o/r.git", "https://github.com.evil.com/o/r.git", "https://github.company.com/o/r.git", "git@github.com-work:o/r.git", "git@notgithub.com:o/r.git", "https://gitlab.com/o/r.git", "https://github.com/o", "https://github.com/o/r/extra", "", undefined]) {
    assert.equal(githubRepo(url), undefined, String(url));
  }
});
test("settings run the red main notice at session start", () => {
  const { hooks } = JSON.parse(readFileSync(path.join(process.cwd(), ".claude", "settings.json"), "utf8"));
  assert.ok(hooks.SessionStart.some(({ hooks: handlers }) => handlers.some(({ args }) => args?.some((arg) => arg.endsWith("red-main.mjs")))));
});
test("a session start names the open Dependabot alerts that no file under docs/superpowers names, in one line", () => {
  const dir = tempRepo();
  spawnSync("git", ["init", "-q"], { cwd: dir });
  mkdirSync(path.join(dir, "docs", "superpowers"), { recursive: true });
  writeFileSync(path.join(dir, "docs", "superpowers", "findings.md"), "| F-TEST-1 | Dependabot alert 15 stays open. Dependabot alert 1540 too. |\n| 9 | line 160, alert 154 |\n");
  spawnSync("git", ["remote", "add", "origin", "git@github.com:someone/some-fork.git"], { cwd: dir });
  const alert = (number, name, severity) => ({ dependency: { package: { name } }, number, security_advisory: { severity } });
  const alerts = JSON.stringify([alert(15, "minimatch", "medium"), alert(154, "tar", "high"), alert(9, "tar", "high"), alert(160, "glob", "medium")]);
  mkdirSync(path.join(dir, "packages", "core"), { recursive: true });
  for (const cwd of [dir, path.join(dir, "packages", "core")]) {
    const r = run("dependabot-alerts.mjs", { cwd }, { LLMR_DEPENDABOT_ALERTS: alerts });
    assert.equal(r.status, 0);
    assert.equal(r.stdout.trim().split("\n").length, 1, r.stdout);
    assert.match(r.stdout, /^3 open Dependabot alerts are named by no file under docs\/superpowers: glob 160 \(medium\), tar 9 and 154 \(high\)\./, r.stdout);
    assert.doesNotMatch(r.stdout, /minimatch/);
    assert.match(r.stdout, /gh api repos\/someone\/some-fork\/dependabot\/alerts\/<number>/, "the repository is origin, not what gh resolves in a fork");
  }
  const named = run("dependabot-alerts.mjs", { cwd: dir }, { LLMR_DEPENDABOT_ALERTS: JSON.stringify([alert(15, "minimatch", "medium")]) });
  assert.equal(named.stdout, "");
});
test("a session start says nothing and does not fail when the alerts cannot be read", () => {
  for (const alerts of ["", "not json", "null", "{}", "[]"]) {
    const r = run("dependabot-alerts.mjs", { cwd: process.cwd() }, { LLMR_DEPENDABOT_ALERTS: alerts, PATH: "" });
    assert.equal(r.status, 0, alerts);
    assert.equal(r.stdout, "", alerts);
  }
  const noTools = run("dependabot-alerts.mjs", { cwd: process.cwd() }, { LLMR_DEPENDABOT_ALERTS: undefined, PATH: "" });
  assert.deepEqual([noTools.status, noTools.stdout], [0, ""], "with neither gh nor git on the path");
  const noInput = spawnSync(process.execPath, [path.join(hooksDir, "dependabot-alerts.mjs")], { encoding: "utf8", env: { ...process.env, LLMR_DEPENDABOT_ALERTS: "[]" }, input: "not json" });
  assert.deepEqual([noInput.status, noInput.stdout], [0, ""], "with a hook input that is not JSON");
});
test("settings run the Dependabot alerts notice at session start", () => {
  const { hooks } = JSON.parse(readFileSync(path.join(process.cwd(), ".claude", "settings.json"), "utf8"));
  assert.ok(hooks.SessionStart.some(({ hooks: handlers }) => handlers.some(({ args }) => args?.some((arg) => arg.endsWith("dependabot-alerts.mjs")))));
});
