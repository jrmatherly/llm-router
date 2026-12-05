import { type ChildProcess, spawn } from "node:child_process";
import {
  accessSync,
  chmodSync,
  closeSync,
  constants,
  existsSync,
  fstatSync,
  ftruncateSync,
  mkdirSync,
  openSync,
  readSync,
  statSync,
  writeFileSync,
  writeSync
} from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  type AppsGatewayActivityEvent,
  type AppsGatewayActivityKind,
  type AppsGatewayActivityValue,
  appsGatewayActivityKind,
  type ManagedAppsGateway
} from "@llmr/core/contracts/app";

export type OwnedAppsGateway = Extract<ManagedAppsGateway, { mode: "owned" }>;

const proxyNames = ["HTTPS_PROXY", "HTTP_PROXY", "NO_PROXY"];
const logName = "gateway.log";
// Written by the first trim that finds none, before its cut, and never removed, so a reader can tell a log that lost
// its start from one that is short.
const logCutName = "gateway.log.cut";
export const appsGatewayLogCapBytes = 8 * 1_048_576;

// Where one gateway process keeps its files: the live gateway in its state folder, a trial in a folder of its own.
export type AppsGatewayFiles = { claudeDir: string; configFile: string; homeDir: string; logFile: string };

export function appsGatewayFiles(dir: string): AppsGatewayFiles {
  return { claudeDir: path.join(dir, "claude"), configFile: path.join(dir, "gateway.yaml"), homeDir: path.join(dir, "home"), logFile: path.join(dir, logName) };
}

export function appsGatewayEnv(
  files: Pick<AppsGatewayFiles, "claudeDir" | "homeDir">,
  secrets: Record<string, string>,
  base: NodeJS.ProcessEnv,
  options: { drainMs?: number; loopback: boolean }
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...secrets };
  for (const name of ["PATH", ...proxyNames]) {
    if (base[name] !== undefined) env[name] = base[name];
  }
  if (options.drainMs !== undefined) env.CLAUDE_GATEWAY_DRAIN_TIMEOUT_MS = String(options.drainMs);
  if (options.loopback) env.CLAUDE_GATEWAY_ALLOW_LOOPBACK = "1";
  // Written last, so no secret name can point the gateway at another home.
  env.CLAUDE_CONFIG_DIR = files.claudeDir;
  env.CLAUDE_GATEWAY_LOG_FORMAT = "json";
  env.HOME = files.homeDir;
  return env;
}

export function isExecutableFile(file: string): boolean {
  try {
    accessSync(file, constants.X_OK);
    return statSync(file).isFile();
  } catch {
    return false;
  }
}

// ~/.local/bin is searched too, because a desktop app started from the Finder has a short PATH.
export function findAppsGatewayBinary(gateway: Pick<OwnedAppsGateway, "binaryPath">, env: NodeJS.ProcessEnv = process.env): string | undefined {
  if (gateway.binaryPath && path.isAbsolute(gateway.binaryPath) && isExecutableFile(gateway.binaryPath)) return gateway.binaryPath;
  const folders = [...(env.PATH ?? "").split(path.delimiter), path.join(env.HOME ?? os.homedir(), ".local", "bin")];
  return folders
    .filter((folder) => path.isAbsolute(folder))
    .map((folder) => path.join(folder, "claude"))
    .find(isExecutableFile);
}

// What a start or a publish says when findAppsGatewayBinary finds none: the record's path too, when it names one.
export function appsGatewayBinaryMissing(gateway: Pick<OwnedAppsGateway, "binaryPath">): string {
  return `No claude command was found, on PATH or in ~/.local/bin.${gateway.binaryPath === undefined ? "" : ` ${gateway.binaryPath} is not an executable file.`}`;
}

export function spawnAppsGateway(binary: string, files: AppsGatewayFiles, env: NodeJS.ProcessEnv): ChildProcess {
  for (const dir of [path.dirname(files.configFile), files.homeDir, files.claudeDir]) {
    mkdirSync(dir, { mode: 0o700, recursive: true });
    // mkdir leaves a folder that already exists as it was, and the config file may have been written first.
    chmodSync(dir, 0o700);
  }
  // A file and not a pipe: the gateway outlives its supervisor, and what it writes after that is kept.
  const log = openSync(files.logFile, "a", 0o600);
  try {
    return spawn(binary, ["gateway", "--config", files.configFile], { detached: true, env, stdio: ["ignore", log, log] });
  } finally {
    closeSync(log);
  }
}

// Cut in place, not by rename: the gateway holds the file open for append, so its next line lands at the new end.
// shortcut: a line the gateway writes between the read and the truncate is lost, acceptable for a log.
export function trimAppsGatewayLog(stateDir: string, capBytes = appsGatewayLogCapBytes): void {
  let fd: number;
  try {
    fd = openSync(path.join(stateDir, logName), "r+");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
    throw error;
  }
  try {
    const size = fstatSync(fd).size;
    if (size <= capBytes) return;
    // Read from one byte before the half, so a newline there makes the half itself the line start.
    const from = size - Math.floor(capBytes / 2) - 1;
    const tail = Buffer.alloc(size - from);
    readSync(fd, tail, 0, tail.length, from);
    // With no line start inside the tail, the tail is kept whole rather than emptying the file.
    const lineStart = tail.indexOf(10) + 1;
    const kept = tail.subarray(lineStart < tail.length ? lineStart : 0);
    try {
      writeFileSync(path.join(stateDir, logCutName), "", { flag: "wx", mode: 0o600 });
    } catch (error) {
      // Uncut, the log is read as cut once past the cap anyway, and a throw here would fail the start that trims.
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") return;
    }
    writeSync(fd, kept, 0, kept.length, 0);
    ftruncateSync(fd, kept.length);
  } finally {
    closeSync(fd);
  }
}

// Hides each secret's value, and the password of each secret that is a URL, in any text the gateway wrote.
export function hideAppsGatewaySecrets(secretValues: string[]): (text: string) => string {
  const hidden = hiddenStrings(secretValues);
  return (text) => hidden.reduce((out, secret) => out.split(secret).join("[hidden]"), text);
}

function hiddenStrings(secretValues: string[]): string[] {
  const hidden = new Set<string>();
  for (const value of secretValues) {
    if (!value) continue;
    hidden.add(value);
    const password = URL.canParse(value) ? new URL(value).password : "";
    if (password) {
      hidden.add(password);
      try {
        hidden.add(decodeURIComponent(password));
      } catch {}
    }
  }
  // A value can reach a URL encoded, with %20 or, in a form body, + for a space.
  for (const value of [...hidden]) {
    const encoded = encodeURIComponent(value);
    hidden.add(encoded);
    hidden.add(encoded.replaceAll("%20", "+"));
  }
  // The gateway logs JSON, so a value holding a quote or a backslash appears escaped.
  for (const value of [...hidden]) hidden.add(JSON.stringify(value).slice(1, -1));
  // Longest first, so a secret that holds another is hidden whole.
  return [...hidden].sort((a, b) => b.length - a.length);
}

// A log nothing cuts can grow past the cap, so only its last capBytes are read, less the line the start cut through.
// `since` is a byte offset at a line start, of a log not cut since. `cut` says the read did not start at the file's start.
function readAppsGatewayLogLines(stateDir: string, capBytes = appsGatewayLogCapBytes, since = 0): { cut: boolean; lines: string[] } {
  let fd: number;
  try {
    fd = openSync(path.join(stateDir, logName), "r");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { cut: false, lines: [] };
    throw error;
  }
  try {
    const size = fstatSync(fd).size;
    // One byte before the window, so a window that starts at a line start keeps that line.
    const start = since > size ? 0 : since;
    const from = Math.max(start, size > capBytes ? size - capBytes - 1 : 0);
    const buffer = Buffer.alloc(size - from);
    const read = readSync(fd, buffer, 0, buffer.length, from);
    const lines = buffer.subarray(0, read).toString("utf8").split("\n");
    if (from > start) lines.shift();
    return { cut: from > 0, lines: lines.filter(Boolean) };
  } finally {
    closeSync(fd);
  }
}

type AppsGatewayAuditLine = Record<string, unknown> & { evt: string; ts: string };

function parseAppsGatewayAuditLine(line: string): AppsGatewayAuditLine | undefined {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return undefined;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const { evt, ts } = value as Record<string, unknown>;
  return typeof ts === "string" && typeof evt === "string" ? value as AppsGatewayAuditLine : undefined;
}

function hideAppsGatewayField(field: unknown, hide: (text: string) => string): AppsGatewayActivityValue {
  if (field !== null && typeof field === "object") return hide(JSON.stringify(field));
  if (typeof field === "string") return hide(field);
  if (typeof field !== "number") return field as AppsGatewayActivityValue;
  const shown = hide(String(field));
  return shown === String(field) ? field : shown;
}

// Hidden after the parse and in values only: hiding in the raw line could rewrite a key, a name or a time.
export function readAppsGatewayLogEvents(
  stateDir: string,
  options: { capBytes?: number; kind?: AppsGatewayActivityKind; limit: number },
  secretValues: string[]
): { events: AppsGatewayActivityEvent[]; more?: true; oldestAt?: string } {
  const { lines } = readAppsGatewayLogLines(stateDir, options.capBytes);
  const hide = hideAppsGatewaySecrets(secretValues);
  const events: AppsGatewayActivityEvent[] = [];
  // One past the limit, so the page can say there are more.
  for (let index = lines.length - 1; index >= 0 && events.length <= options.limit; index -= 1) {
    const audit = parseAppsGatewayAuditLine(lines[index]);
    // The kind is checked on the result as the event will carry it, before the other fields are rebuilt and hidden, so a line it drops costs only its parse and that one field.
    if (!audit || (options.kind && appsGatewayActivityKind({ evt: audit.evt, fields: { result: hideAppsGatewayField(audit.result, hide) } }) !== options.kind)) continue;
    const { evt, ts, ...rest } = audit;
    events.push({ at: ts, evt, fields: Object.fromEntries(Object.entries(rest).map(([key, field]) => [key, hideAppsGatewayField(field, hide)])) });
  }
  const more = events.length > options.limit;
  if (more) events.pop();
  let oldestAt: string | undefined;
  for (const line of lines) {
    oldestAt = parseAppsGatewayAuditLine(line)?.ts;
    if (oldestAt) break;
  }
  return { events, ...(more ? { more: true as const } : {}), ...(oldestAt ? { oldestAt } : {}) };
}

// Reads every line the log read returns, not the Activity read, which stops at the newest 200 of a kind. `reachesBack` says
// the lines read hold all since `afterMs`: the log was never cut, or its oldest audit line read is not later.
export function readAppsGatewaySignIns(stateDir: string, afterMs: number): { failedMint: boolean; reachesBack: boolean; succeeded: boolean } {
  const { cut, lines } = readAppsGatewayLogLines(stateDir);
  let failedMint = false;
  let succeeded = false;
  let oldestMs: number | undefined;
  for (const line of lines) {
    if (oldestMs === undefined) {
      const ts = parseAppsGatewayAuditLine(line)?.ts;
      if (ts !== undefined) oldestMs = Date.parse(ts);
    }
    if (!line.includes("session.")) continue;
    const audit = parseAppsGatewayAuditLine(line);
    if (!audit || (audit.evt !== "session.mint" && audit.evt !== "session.refresh") || !(Date.parse(audit.ts) > afterMs)) continue;
    if (audit.result === "success") succeeded = true;
    else if (audit.evt === "session.mint") failedMint = true;
  }
  const reachesBack = !(cut || existsSync(path.join(stateDir, logCutName))) || (oldestMs !== undefined && oldestMs <= afterMs);
  return { failedMint, reachesBack, succeeded };
}

// The audit lines are shown by Activity, so the tail keeps the gateway's own messages.
export function readAppsGatewayLogTail(stateDir: string, lines: number, secretValues: string[], since?: number): string[] {
  const own = readAppsGatewayLogLines(stateDir, appsGatewayLogCapBytes, since).lines.filter((line) => !parseAppsGatewayAuditLine(line));
  return own.slice(Math.max(0, own.length - lines)).map(hideAppsGatewaySecrets(secretValues));
}

const failureLines = 40;

// What a process that failed leaves to show: the last of its own log lines and the reason, 40 lines, secrets hidden.
export function appsGatewayFailureLines(dir: string, secretValues: string[], reason: string, since?: number): string[] {
  return [...readAppsGatewayLogTail(dir, failureLines - 1, secretValues, since), hideAppsGatewaySecrets(secretValues)(reason)];
}
