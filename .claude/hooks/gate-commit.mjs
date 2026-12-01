import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Fails closed: a regex cannot parse shell, so the word "git" followed anywhere by the separate word "commit" runs the gate.
const COMMIT_COMMAND = /(^|[\s;&|("'`\\/])git["']?\s[\s\S]*?(?<![\w.-])commit(?![\w.-])/;
const DEFAULT_CHECKS = [["npm", ["run", "typecheck"]], ["npm", ["run", "lint"]], ["npm", ["run", "test:architecture"]]];

let input;
try {
  input = JSON.parse(readFileSync(0, "utf8"));
} catch {
  block("commit gate could not parse its hook input");
}

const isCommit = input.tool_name !== "Bash" || COMMIT_COMMAND.test(String(input.tool_input?.command ?? ""));
if (!isCommit) {
  process.exit(0);
}

const project = packageName(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", ".."));
let root = resolveRoot(commitDir(input.cwd, String(input.tool_input?.command ?? "")));
// The folder read from the command can belong to a command other than the commit, so it never skips the gate on its own.
if (packageName(root) !== project) {
  root = resolveRoot(input.cwd);
}
if (packageName(root) !== project) {
  process.exit(0);
}
if (!existsSync(path.join(root, "node_modules"))) {
  block(`run npm ci in ${root} before committing`);
}

const checks = process.env.LLMR_GATE_COMMANDS ? JSON.parse(process.env.LLMR_GATE_COMMANDS) : DEFAULT_CHECKS;
for (const [command, args] of checks) {
  const result = spawnSync(command, args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: "pipe" });
  if (result.status !== 0) {
    // A test runner names the failing test on stdout, so stdout goes last, where the kept tail is.
    const output = `${result.error ? `${result.error.message}\n` : ""}${result.stderr ?? ""}${result.stdout ?? ""}`;
    const tail = output.trimEnd().split("\n").slice(-60).join("\n");
    block(`commit gate: ${[command, ...args].join(" ")} failed (status ${result.status}) in ${root}\n${tail}`);
  }
}

process.exit(0);

function commitDir(cwd, command) {
  const commit = COMMIT_COMMAND.exec(command);
  if (!cwd || !commit) {
    return cwd;
  }
  const word = String.raw`(?:"([^"]*)"|'([^']*)'|([^\s;&|()"']+))`;
  const dirOf = (match) => (match[1] ?? match[2] ?? match[3]).replace(/^~(?=\/|$)/, process.env.HOME ?? "~");
  // A cd inside a group that closed before the commit does not move the commit.
  const before = command.slice(0, commit.index + commit[0].length).replace(/\([^()]*\)/g, " ");
  let dir = cwd;
  const cd = [...before.matchAll(new RegExp(String.raw`(?:^|[\s;&|("'])(?:cd|pushd)\s+(?:-[LPe@]+\s+)*(?:--\s+)?${word}`, "g"))].at(-1);
  if (cd) {
    dir = path.resolve(dir, dirOf(cd));
  }
  // The match starts at the command's first git, so the commit's own words are what follows the last separator in it.
  const gitC = new RegExp(String.raw`\s-C\s*${word}`).exec(commit[0].split(/[;&|]/).at(-1));
  if (gitC) {
    dir = path.resolve(dir, dirOf(gitC));
  }
  return dir;
}

function resolveRoot(cwd) {
  if (cwd) {
    const git = spawnSync("git", ["rev-parse", "--show-toplevel"], { cwd, encoding: "utf8", stdio: "pipe" });
    if (git.status === 0 && git.stdout.trim()) {
      return git.stdout.trim();
    }
    return cwd;
  }
  return process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
}

function packageName(dir) {
  try {
    return JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8")).name;
  } catch {
    return undefined;
  }
}

function block(message) {
  process.stderr.write(`${message}\n`);
  process.exit(2);
}
