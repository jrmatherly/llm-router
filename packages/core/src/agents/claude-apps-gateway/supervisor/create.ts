import { execFile } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { appsGatewayDocumentNeedsLoopback, renderAppsGatewayConfig } from "@llmr/core/agents/claude-apps-gateway/supervisor/document";
import { appsGatewayEnv, findAppsGatewayBinary, hideAppsGatewaySecrets } from "@llmr/core/agents/claude-apps-gateway/supervisor/gateway-process";
import { superviseAppsGateway } from "@llmr/core/agents/claude-apps-gateway/supervisor/registry";
import { portAccepts } from "@llmr/core/agents/claude-apps-gateway/supervisor/supervisor";
import { appsGatewaySecretRef, deleteAppsGatewayData, deleteAppsGatewaySecrets, readAppsGatewayEvents, recordAppsGatewayEvent, writeAppsGatewayVersion } from "@llmr/core/agents/claude-apps-gateway/supervisor/versions";
import { addOwnedAppsGateway, appsGatewayStateDir, loadAppConfig, removeAppsGateway } from "@llmr/core/config/config";
import { replacePersistedSecret, updatePersistedApiKeys } from "@llmr/core/config/config-repository";
import type { ApiKeyConfig, AppConfig, AppsGatewayDocument, AppsGatewayRemoval, OwnedAppsGatewayDraft, OwnedAppsGatewayDraftCheck } from "@llmr/core/contracts/app";
import { publicGatewayEndpoint } from "@llmr/core/gateway/existing-gateway-probe";
import { isLocalHostname, isLoopbackHostname, urlPort } from "@llmr/core/net/loopback";

export type OwnedAppsGatewayCreateStep = "record" | "secrets" | "key" | "version";
// The ports this process serves on beyond those in its config: the web page's, when it serves one.
type HostPorts = { ownPorts?: number[] };
type CheckOptions = HostPorts & { runLimitMs?: number };

const execFileAsync = promisify(execFile);
const runLimitMs = 10_000;
const notOnWindows = "LLM Router does not run a gateway on Windows. Add one that is already running.";

function formatError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// The draft arrives over RPC, so every field is read as unknown. The client secret is kept as typed, other strings trimmed.
function readDraft(input: unknown): { draft?: OwnedAppsGatewayDraft; problems: string[] } {
  const record: Record<string, unknown> = typeof input === "object" && input !== null ? { ...input } : {};
  const problems: string[] = [];
  const read = (field: string, label: string, trim = true): string => {
    const raw = record[field];
    const value = typeof raw === "string" ? (trim ? raw.trim() : raw) : "";
    if (!value.trim()) problems.push(`${label} is required.`);
    return value;
  };
  const name = read("name", "A name");
  const issuer = read("issuer", "The issuer");
  const clientId = read("clientId", "The client id");
  const clientSecret = read("clientSecret", "The client secret", false);
  const postgresUrl = read("postgresUrl", "The Postgres address");
  if (issuer && !issuerAllowed(issuer)) problems.push("The issuer must be an https address, or an http address on localhost, 127.0.0.1 or ::1.");
  // The gateway's own config check passes such an address, and the gateway then exits at every start.
  if (postgresUrl && !postgresUrlReadable(postgresUrl)) {
    problems.push("The Postgres address must be a postgres:// address with a host, such as postgres://user:password@host/database. Write a / ? # or % in the password percent-encoded, a # as %23.");
  }
  const { port } = record;
  if (typeof port !== "number" || !Number.isInteger(port) || port < 1 || port > 65535) problems.push("The port must be a whole number from 1 to 65535.");
  const groups = record.adminGroups;
  if (!Array.isArray(groups) || !groups.every((group) => typeof group === "string")) problems.push("The admin groups must be a list of names.");
  const upstream = readUpstream(record.upstream);
  if (!upstream) problems.push("The upstream must be this LLM Router or an Anthropic API key.");
  const binaryPath = typeof record.binaryPath === "string" && record.binaryPath.trim() ? record.binaryPath.trim() : undefined;
  if (binaryPath && !path.isAbsolute(binaryPath)) problems.push("The path to claude must be an absolute path.");
  if (problems.length || !upstream || typeof port !== "number" || !Array.isArray(groups)) return { problems };
  const adminGroups = groups.map((group: string) => group.trim()).filter(Boolean);
  return { draft: { adminGroups, ...(binaryPath ? { binaryPath } : {}), clientId, clientSecret, issuer, name, port, postgresUrl, upstream }, problems };
}

function readUpstream(value: unknown): OwnedAppsGatewayDraft["upstream"] | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { apiKey, kind } = value as Record<string, unknown>;
  if (kind === "llmr") return { kind };
  return kind === "anthropic" && typeof apiKey === "string" && apiKey.trim() ? { apiKey: apiKey.trim(), kind } : undefined;
}

function issuerAllowed(issuer: string): boolean {
  if (!URL.canParse(issuer)) return false;
  const url = new URL(issuer);
  return url.protocol === "https:" || (url.protocol === "http:" && isLoopbackHostname(url.hostname));
}

function postgresUrlReadable(address: string): boolean {
  if (!URL.canParse(address)) return false;
  const url = new URL(address);
  return (url.protocol === "postgres:" || url.protocol === "postgresql:") && Boolean(url.hostname);
}

function draftDocument(draft: OwnedAppsGatewayDraft, id: string): AppsGatewayDocument {
  // Each ref names one value for good, so a later version's new value takes a new ref and never overwrites this one.
  const ref = (name: string) => appsGatewaySecretRef(id, `${name}-${randomBytes(8).toString("hex")}`);
  return {
    adminGroups: draft.adminGroups,
    autoIncludeBuiltinModels: true,
    drainSeconds: 25,
    extra: {},
    listen: { host: "127.0.0.1", port: draft.port },
    oidc: { allowedEmailDomains: [], allowedGroups: [], clientId: draft.clientId, clientSecretRef: ref("oidc-client-secret"), issuer: draft.issuer },
    session: { jwtSecretRefs: [ref("jwt-secret")], ttlHours: 8 },
    store: { postgresUrlRef: ref("postgres-url") },
    upstream: draft.upstream.kind === "anthropic" ? { apiKeyRef: ref("upstream-api-key"), kind: "anthropic" } : { kind: "llmr" }
  };
}

// Keyed by secret ref. The signing secret is generated: nothing else has to know it.
function draftSecrets(draft: OwnedAppsGatewayDraft, document: AppsGatewayDocument): Record<string, string> {
  return {
    [document.oidc.clientSecretRef]: draft.clientSecret,
    [document.session.jwtSecretRefs[0]]: randomBytes(32).toString("base64url"),
    [document.store.postgresUrlRef]: draft.postgresUrl,
    ...(document.upstream.kind === "anthropic" && draft.upstream.kind === "anthropic" ? { [document.upstream.apiKeyRef]: draft.upstream.apiKey } : {})
  };
}

// `localhost` and `127.0.0.1` are two addresses to the gateway list, so a listed gateway on this machine is matched by its port.
async function draftProblems(draft: OwnedAppsGatewayDraft, document: AppsGatewayDocument, config: AppConfig, ownPorts: number[]): Promise<string[]> {
  if (process.platform === "win32") return [notOnWindows];
  const { port } = draft;
  const problems: string[] = [];
  const reserved: Array<[number, string]> = [
    [config.gateway.port, "its gateway"],
    [config.gateway.corePort, "its core"],
    [config.proxy.port, "its proxy"],
    ...ownPorts.map((own): [number, string] => [own, "its web page"])
  ];
  const owner = reserved.find(([used]) => used === port);
  if (owner) problems.push(`Port ${port} is LLM Router's own: ${owner[1]} uses it.`);
  for (const gateway of config.appsGateways) {
    const url = new URL(gateway.url);
    if (isLocalHostname(url.hostname) && urlPort(url) === port) problems.push(`The listed gateway ${gateway.name} already uses port ${port} on this machine.`);
  }
  if (!problems.length && await portAccepts("127.0.0.1", port)) problems.push(`Something on this machine already answers on port ${port}.`);
  try {
    renderAppsGatewayConfig(document, { llmrBaseUrl: publicGatewayEndpoint(config) });
  } catch (error) {
    problems.push(`The gateway's config cannot be written: ${formatError(error)}`);
  }
  return problems;
}

async function run(file: string, args: string[], env: NodeJS.ProcessEnv, limitMs: number): Promise<{ ok: boolean; output: string }> {
  try {
    const { stdout, stderr } = await execFileAsync(file, args, { encoding: "utf8", env, timeout: limitMs });
    return { ok: true, output: `${stdout}${stderr}` };
  } catch (error) {
    const { killed, stderr = "", stdout = "" } = error as { killed?: boolean; stderr?: string; stdout?: string };
    const output = `${stdout}${stderr}`;
    if (killed) return { ok: false, output: `Stopped after ${limitMs / 1000} s.${output ? ` ${output}` : ""}` };
    return { ok: false, output: output || formatError(error) };
  }
}

// A path the form names is the only one tried, so a mistyped path never runs some other claude found on PATH.
function draftBinary(draft: OwnedAppsGatewayDraft): string | undefined {
  const found = findAppsGatewayBinary({ binaryPath: draft.binaryPath });
  return draft.binaryPath === undefined || found === draft.binaryPath ? found : undefined;
}

function binaryMissing(draft: OwnedAppsGatewayDraft): string {
  return draft.binaryPath ? `No executable file is at ${draft.binaryPath}.` : "No claude command was found, on PATH or in ~/.local/bin.";
}

// Writes nothing outside a temp folder. Its config file is never the gateway's own `<stateDir>/gateway.yaml`, so a check
// running when a supervisor looks for gateway processes by that path is never adopted or signalled.
export async function checkOwnedAppsGatewayDraft(input: unknown, options: CheckOptions = {}): Promise<OwnedAppsGatewayDraftCheck> {
  const { draft, problems } = readDraft(input);
  if (!draft) return { problems };
  const config = await loadAppConfig();
  const document = draftDocument(draft, randomUUID());
  problems.push(...await draftProblems(draft, document, config, options.ownPorts ?? []));
  if (process.platform === "win32") return { problems };
  const binary = draftBinary(draft);
  if (!binary) {
    problems.push(binaryMissing(draft));
    return { problems };
  }
  const scratch = mkdtempSync(path.join(os.tmpdir(), "llmr-apps-gateway-check-"));
  try {
    for (const folder of ["home", "claude"]) mkdirSync(path.join(scratch, folder), { mode: 0o700 });
    const plainEnv = appsGatewayEnv({ stateDir: scratch }, {}, process.env, { loopback: false });
    const limitMs = options.runLimitMs ?? runLimitMs;
    const version = await run(binary, ["--version"], plainEnv, limitMs);
    if (!version.ok) {
      problems.push(`${binary} --version failed: ${version.output.trim()}`);
      return { problems };
    }
    const found = { binary: { path: binary, version: version.output.trim() } };
    const help = await run(binary, ["gateway", "--help"], plainEnv, limitMs);
    if (!help.ok) {
      problems.push(`${binary} gateway --help failed: ${help.output.trim()}`);
      return { ...found, problems };
    }
    if (!help.output.includes("--check")) return { ...found, problems };
    const llmrBaseUrl = publicGatewayEndpoint(config);
    let rendered: ReturnType<typeof renderAppsGatewayConfig>;
    try {
      rendered = renderAppsGatewayConfig(document, { llmrBaseUrl });
    } catch {
      return { ...found, problems };
    }
    // The check fails on an undefined ${VAR}, so each name gets the draft's value or, for what is made at create, a throwaway.
    const byRef = draftSecrets(draft, document);
    const values = Object.fromEntries(Object.entries(rendered.envNames).map(([name, ref]) => [name, byRef[ref] ?? randomBytes(24).toString("hex")]));
    const configFile = path.join(scratch, "gateway.yaml");
    writeFileSync(configFile, rendered.yaml, { mode: 0o600 });
    const env = appsGatewayEnv({ stateDir: scratch }, values, process.env, { loopback: appsGatewayDocumentNeedsLoopback(document, { llmrBaseUrl }) });
    const check = await run(binary, ["gateway", "--config", configFile, "--check", "config"], env, limitMs);
    return { ...found, check: { ok: check.ok, output: hideAppsGatewaySecrets(Object.values(values))(check.output) }, problems };
  } finally {
    rmSync(scratch, { force: true, recursive: true });
  }
}

// The record is written first and names all that follows, so a crash between writes leaves a listed gateway that the
// Process section's Remove deletes whole. Until its version is written a start refuses it. Each write is undone, the
// record last, when a later one fails, and an undo that fails stops there so the record still names what is left. A
// start that fails is not undone: the gateway lists as crashed with the reason.
export async function createOwnedAppsGateway(
  input: unknown,
  options: HostPorts & { fail?: (step: OwnedAppsGatewayCreateStep | `undo ${OwnedAppsGatewayCreateStep}`) => void } = {}
): Promise<AppsGatewayRemoval> {
  const { draft, problems } = readDraft(input);
  if (!draft) throw new Error(problems.join(" "));
  const config = await loadAppConfig();
  const id = randomUUID();
  const document = draftDocument(draft, id);
  const found = await draftProblems(draft, document, config, options.ownPorts ?? []);
  // A named path is the only one the supervisor should run, and it falls back to PATH when that path is not executable.
  if (!found.length && draft.binaryPath && !draftBinary(draft)) found.push(binaryMissing(draft));
  if (found.length) throw new Error(found.join(" "));
  const actor = { kind: "operator" } as const;
  const forwarderKeyId = draft.upstream.kind === "llmr" ? randomUUID() : undefined;
  const undo: Array<[OwnedAppsGatewayCreateStep, () => Promise<unknown>]> = [];
  try {
    undo.push(["record", () => removeAppsGateway(id)]);
    await addOwnedAppsGateway({
      activeVersion: 1,
      ...(draft.binaryPath ? { binaryPath: draft.binaryPath } : {}),
      ...(forwarderKeyId ? { forwarderKeyId } : {}),
      id,
      mode: "owned",
      name: draft.name,
      stateDir: appsGatewayStateDir(id),
      url: `http://127.0.0.1:${draft.port}`
    });
    options.fail?.("record");
    undo.push(["secrets", () => deleteAppsGatewaySecrets(id)]);
    for (const [ref, value] of Object.entries(draftSecrets(draft, document))) await replacePersistedSecret(ref, value);
    options.fail?.("secrets");
    if (forwarderKeyId) {
      // Its value lives only in the API keys: the supervisor reads it by id at each start.
      const key: ApiKeyConfig = {
        createdAt: new Date().toISOString(),
        id: forwarderKeyId,
        key: `llmr-${randomBytes(24).toString("hex")}`,
        name: `Apps gateway ${draft.name}`,
        trustedForwarder: true
      };
      undo.push(["key", () => updatePersistedApiKeys((current) => current.filter((item) => item.id !== key.id))]);
      await updatePersistedApiKeys((current) => [...current, key]);
      options.fail?.("key");
    }
    undo.push(["version", () => deleteAppsGatewayData(id)]);
    await writeAppsGatewayVersion(id, document);
    options.fail?.("version");
    await recordAppsGatewayEvent(id, { action: "create", actor, at: new Date().toISOString(), outcome: "Created version 1.", version: 1 });
  } catch (error) {
    for (const [step, undoStep] of undo.reverse()) {
      try {
        options.fail?.(`undo ${step}`);
        await undoStep();
      } catch (undoError) {
        throw new Error(`${formatError(error)} Undoing it failed too: ${formatError(undoError)} The gateway ${draft.name} is still listed. Remove it from its Process section.`);
      }
    }
    throw error;
  }
  await superviseAppsGateway(id, actor).catch(async (error) => {
    const outcome = formatError(error);
    console.warn(`[apps-gateway] The new gateway ${id} did not start: ${outcome}`);
    try {
      // A fault in the supervisor has recorded its event already. A refusal before it ran has not, and the Process
      // section shows a crashed gateway's reason from that event.
      const [newest] = await readAppsGatewayEvents(id, 1);
      if (newest?.action !== "start" || newest.outcome !== outcome) {
        await recordAppsGatewayEvent(id, { action: "start", actor, at: new Date().toISOString(), outcome, version: 1 });
      }
    } catch (eventError) {
      console.warn(`[apps-gateway] The start event of gateway ${id} was not recorded: ${formatError(eventError)}`);
    }
  });
  const after = await loadAppConfig();
  return { apiKeys: after.APIKEYS, gateways: after.appsGateways };
}
