import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";

export type ProcessIdentity = { command: string; pid: number; start: string };

// ps prints lstart in the reader's zone and language, so every reader pins both. LC_ALL stays unset: under it ps
// prints a non-ASCII byte of a command line as M-x, and a gateway in a folder named with one would never match.
const psEnv = { LANG: "C", LC_CTYPE: "UTF-8", PATH: "/bin:/usr/bin", TZ: "UTC" };
const psLine = /^\s*(\d+)\s+(\w{3} \w{3} [ \d]\d \d\d:\d\d:\d\d \d{4}) +(.*)$/;

// The command name in field 2 may hold spaces and ")", so the fields are counted from the last ")".
export function parseProcStatStart(stat: string): string | undefined {
  const close = stat.lastIndexOf(")");
  if (close < 0) return undefined;
  return stat.slice(close + 1).trim().split(" ")[19];
}

// Only a pid that is gone reads as undefined. Any other failure throws, so a live owner is never read as dead.
function readLinuxIdentity(pid: number, skipDenied = false): ProcessIdentity | undefined {
  try {
    const start = parseProcStatStart(readFileSync(`/proc/${pid}/stat`, "utf8"));
    if (!start) return undefined;
    const command = readFileSync(`/proc/${pid}/cmdline`, "utf8").replace(/\0+$/, "").split("\0").join(" ");
    return { command, pid, start };
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ESRCH") return undefined;
    // Under hidepid a list meets other users' processes, which it may not read and which are not this user's gateway.
    if (skipDenied && (code === "EACCES" || code === "EPERM")) return undefined;
    throw new Error("The process list could not be read.", { cause: error });
  }
}

// ps exits 1 with no output for a pid that is gone. Any failure other than exit 1 with no output throws, so a live
// owner is never read as dead.
function runPs(args: string[]): string {
  try {
    return execFileSync("/bin/ps", args, { encoding: "utf8", env: psEnv, stdio: ["ignore", "pipe", "ignore"] });
  } catch (error) {
    const { status, stdout } = error as { status?: number | null; stdout?: string };
    if (status === 1 && !stdout) return "";
    throw new Error("The process list could not be read.", { cause: error });
  }
}

function parsePsLine(line: string): ProcessIdentity | undefined {
  const match = psLine.exec(line);
  return match ? { command: match[3], pid: Number(match[1]), start: match[2] } : undefined;
}

export function readProcessIdentity(pid: number): ProcessIdentity | undefined {
  if (!Number.isInteger(pid) || pid <= 0) return undefined;
  if (process.platform === "linux") return readLinuxIdentity(pid);
  if (process.platform === "win32") return undefined;
  const out = runPs(["-p", String(pid), "-o", "pid=,lstart=,command="]);
  if (!out) return undefined;
  const identity = parsePsLine(out.replace(/\n$/, ""));
  if (!identity) throw new Error("The process list could not be read.");
  return identity.pid === pid ? identity : undefined;
}

function runsConfig(command: string, configFile: string): boolean {
  return `${command} `.includes(`gateway --config ${configFile} `);
}

export function isSameProcess(pid: number, start: string): boolean {
  return readProcessIdentity(pid)?.start === start;
}

export function isGatewayProcess(pid: number, start: string, configFile: string): boolean {
  const identity = readProcessIdentity(pid);
  return identity?.start === start && runsConfig(identity.command, configFile);
}

function listProcesses(): ProcessIdentity[] {
  if (process.platform === "win32") return [];
  if (process.platform === "linux") {
    return readdirSync("/proc")
      .filter((name) => /^\d+$/.test(name))
      .flatMap((name) => readLinuxIdentity(Number(name), true) ?? []);
  }
  return runPs(["-axo", "pid=,lstart=,command="]).split("\n").flatMap((line) => parsePsLine(line) ?? []);
}

export function findGatewayProcesses(configFile: string): Array<{ pid: number; start: string }> {
  return listProcesses()
    .filter((identity) => runsConfig(identity.command, configFile))
    .map(({ pid, start }) => ({ pid, start }));
}
