import { chmodSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";
import { appsGatewayDocumentNeedsLoopback, renderAppsGatewayConfig } from "@llmr/core/agents/claude-apps-gateway/supervisor/document";
import {
  appsGatewayEnv,
  appsGatewayFiles,
  findAppsGatewayBinary,
  hideAppsGatewaySecrets,
  type OwnedAppsGateway,
  readAppsGatewayLogTail,
  spawnAppsGateway
} from "@llmr/core/agents/claude-apps-gateway/supervisor/gateway-process";
import { findGatewayProcesses, isGatewayProcess } from "@llmr/core/agents/claude-apps-gateway/supervisor/process-identity";
import {
  appsGatewayStopWaitMs,
  type AppsGatewaySupervisorTimings,
  defaultAppsGatewayTimings,
  endAppsGateway,
  portAccepts,
  waitForAppsGatewayIdentity,
  waitForAppsGatewayReady
} from "@llmr/core/agents/claude-apps-gateway/supervisor/supervisor";
import { loadAppConfig } from "@llmr/core/config/config";
import type { AppsGatewayDocument } from "@llmr/core/contracts/app";
import { publicGatewayEndpoint } from "@llmr/core/gateway/existing-gateway-probe";

export type AppsGatewayTrialResult = { ok: true } | { lines: string[]; ok: false };

const trialLines = 40;

// shortcut: a port taken between this close and the trial's bind is not retried; the trial fails with the gateway's own
// line, and a failed version can be published again.
export function freeLoopbackPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => (address && typeof address === "object" ? resolve(address.port) : reject(new Error("No loopback port was given."))));
    });
  });
}

// A trial left behind ran a document of its own, so its drain is unknown. The live gateway is matched by its own config
// path, so it is never one of these.
export async function endAppsGatewayTrials(stateDir: string, timings: Pick<AppsGatewaySupervisorTimings, "drainMarginMs" | "pollMs" | "stopLimitMs">): Promise<void> {
  const { configFile } = appsGatewayFiles(path.join(stateDir, "trial"));
  for (const left of findGatewayProcesses(configFile)) await endAppsGateway(left, configFile, appsGatewayStopWaitMs(timings), timings.pollMs);
}

// Boots a version beside the live gateway, on another port with its own folder, and ends it. Only the port differs from
// the live render, so `public_url`, the issuer of the live gateway's tokens, is the same. `secrets` holds the value of
// each ${VAR} the render names.
export async function trialAppsGateway(
  gateway: OwnedAppsGateway,
  version: { document: AppsGatewayDocument },
  secrets: Record<string, string>,
  options: { timings?: Partial<AppsGatewaySupervisorTimings> } = {}
): Promise<AppsGatewayTrialResult> {
  const timings = { ...defaultAppsGatewayTimings, ...options.timings };
  const trialDir = path.join(gateway.stateDir, "trial");
  const files = appsGatewayFiles(trialDir);
  const { configFile } = files;
  await endAppsGatewayTrials(gateway.stateDir, timings);
  rmSync(trialDir, { force: true, recursive: true });
  mkdirSync(trialDir, { mode: 0o700, recursive: true });
  chmodSync(trialDir, 0o700);

  const hide = hideAppsGatewaySecrets(Object.values(secrets));
  const failedWith = (reason: string): AppsGatewayTrialResult => ({
    lines: [...readAppsGatewayLogTail(trialDir, trialLines - 1, Object.values(secrets)), hide(reason)],
    ok: false
  });
  const binary = findAppsGatewayBinary(gateway);
  if (!binary) return failedWith("No claude command was found, on PATH or in ~/.local/bin.");
  const { document } = version;
  const llmrBaseUrl = document.upstream.kind === "llmr" ? publicGatewayEndpoint(await loadAppConfig()) : undefined;
  const port = await freeLoopbackPort();
  const listen = { ...document.listen, port };
  const { yaml } = renderAppsGatewayConfig(document, { llmrBaseUrl, port });
  writeFileSync(configFile, yaml, { mode: 0o600 });
  const env = appsGatewayEnv(files, secrets, process.env, {
    drainMs: document.drainSeconds * 1000,
    loopback: appsGatewayDocumentNeedsLoopback(document, { llmrBaseUrl })
  });
  if (await portAccepts(listen.host, port)) return failedWith(`The port ${port} is in use by another process.`);

  const child = spawnAppsGateway(binary, files, env);
  child.unref();
  let failure: string | undefined;
  child.on("error", (error) => {
    failure ??= `The gateway could not be started: ${error.message}`;
  });
  child.once("exit", (code, signal) => {
    failure ??= `The gateway exited with ${signal ?? `code ${code}`}.`;
  });
  const failed = () => failure;
  const deadline = Date.now() + timings.readinessLimitMs;
  try {
    const started = await waitForAppsGatewayIdentity(child, configFile, failed, deadline, timings.pollMs);
    await waitForAppsGatewayReady(listen, failed, deadline, timings);
    if (!isGatewayProcess(started.pid, started.start, configFile)) throw new Error("The process that answered is not the one the trial started.");
    return { ok: true };
  } catch (error) {
    return failedWith(error instanceof Error ? error.message : String(error));
  } finally {
    for (const left of findGatewayProcesses(configFile)) {
      // A trial that cannot be ended is a leftover the next start or stop ends, not the trial's result.
      await endAppsGateway(left, configFile, appsGatewayStopWaitMs(timings, document.drainSeconds), timings.pollMs).catch((error) => {
        console.warn(`[apps-gateway] The trial of gateway ${gateway.id}, pid ${left.pid}, could not be ended: ${error instanceof Error ? error.message : String(error)}`);
      });
    }
    // The search matches the command line, which a child that has not exec'd yet, or no longer runs the gateway, lacks.
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
  }
}
