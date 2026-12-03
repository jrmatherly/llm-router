import { spawnSync } from "node:child_process";

// The host is matched whole: a look-alike host, or github.com inside a path, must not name a repository there.
const forms = [
  /^(?:[a-z][a-z0-9+.-]*:\/\/)(?:[^@/\s]+@)?(?:www\.)?github\.com(?::\d+)?\/([^/\s]+\/[^/\s]+?)(?:\.git)?\/?$/i,
  /^(?:[^@/\s]+@)?github\.com:([^/\s]+\/[^/\s]+?)(?:\.git)?\/?$/i
];

export function githubRepo(remoteUrl) {
  const url = String(remoteUrl ?? "").trim();
  for (const form of forms) {
    const repo = url.match(form)?.[1];
    if (repo) return repo;
  }
  return undefined;
}

// Read from origin: in a fork, gh picks the parent repository until `gh repo set-default` is run.
export function originRepo(cwd) {
  return githubRepo(spawnSync("git", ["remote", "get-url", "origin"], { cwd, encoding: "utf8", stdio: "pipe" }).stdout);
}
