import type { Server } from "node:http";
import { existsSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import type { Duplex } from "node:stream";
import { gatewayStopGraceMs } from "@llmr/core/gateway/core-runtime/stop-grace";

type GatewayStartMessage = {
  config: Record<string, unknown>;
  gatewayEntry: string;
  protocolVersion: 1;
  type: "gateway:start";
};

type MutableFs = {
  existsSync: (file: unknown) => boolean;
  readFileSync: (file: unknown, options?: unknown) => unknown;
  renameSync: (oldPath: unknown, newPath: unknown) => void;
  writeFileSync: (file: unknown, data: unknown, options?: unknown) => void;
};

type ClosableGateway = { close: () => Promise<unknown>; server?: Server };

const requireFromHere = createRequire(__filename);
const virtualConfigPath = path.resolve(process.cwd(), `.llmr-gateway-config-${process.pid}`);
let gatewayServer: ClosableGateway | undefined;
let rawTraceSpoolDir: string | undefined;
const upgradedSockets = new Set<Duplex>();
let started = false;
let stopping = false;

process.once("disconnect", () => {
  process.exit(0);
});

process.on("SIGTERM", stopGatewayProcess);

process.on("message", (message: unknown) => {
  if (isObject(message) && message.type === "gateway:stop" && message.protocolVersion === 1) {
    stopGatewayProcess();
    return;
  }
  if (started) {
    return;
  }
  try {
    const start = parseStartMessage(message);
    started = true;
    const rawTrace = start.config.rawTrace;
    rawTraceSpoolDir = isObject(rawTrace) && typeof rawTrace.spoolDir === "string" ? rawTrace.spoolDir : undefined;
    installVirtualConfigFile(start.config);
    process.env.GATEWAY_CONFIG_PATH = virtualConfigPath;
    try {
      captureGatewayServer(start.gatewayEntry);
    } catch (error) {
      console.error(`[gateway-bootstrap] The gateway made no server this process could capture, so a stop will not wait for open trace writes. ${formatError(error)}`);
    }
    requireFromHere(start.gatewayEntry);
    if (!gatewayServer) {
      console.error("[gateway-bootstrap] The gateway made no server this process could capture, so a stop will not wait for open trace writes.");
    }
    process.send?.({ protocolVersion: 1, type: "gateway:config-accepted" });
  } catch (error) {
    console.error(`[gateway-bootstrap] ${formatError(error)}`);
    process.exit(1);
  }
});

function captureGatewayServer(gatewayEntry: string): void {
  const gatewayRequire = createRequire(gatewayEntry);
  const fastifyPath = gatewayRequire.resolve("fastify");
  const createServer = gatewayRequire(fastifyPath) as (options?: Record<string, unknown>) => ClosableGateway;
  const cached = gatewayRequire.cache[fastifyPath];
  if (!cached) return;
  // Fastify closes its listener before it runs the gateway's onClose hooks, so an open connection would hold the trace drain.
  const wrapped = Object.assign((options?: Record<string, unknown>) => {
    const server = createServer({ ...options, forceCloseConnections: true });
    // forceCloseConnections skips upgraded sockets, so an open WebSocket would hold close() until the grace ran out.
    server.server?.on("upgrade", (_request, socket: Duplex) => {
      upgradedSockets.add(socket);
      socket.once("close", () => upgradedSockets.delete(socket));
    });
    gatewayServer = server;
    return server;
  }, createServer, {});
  Object.assign(wrapped, { default: wrapped, fastify: wrapped });
  cached.exports = wrapped;
}

function stopGatewayProcess(): void {
  if (stopping) return;
  stopping = true;
  if (!gatewayServer) {
    process.exit(0);
    return;
  }
  setTimeout(() => {
    console.error(`[gateway-bootstrap] The stop ran out of its ${gatewayStopGraceMs} ms, so open trace bundles were cut. Bundles with no manifest: ${bundlesWithoutManifest()}.`);
    process.exit(0);
  }, gatewayStopGraceMs).unref();
  for (const socket of upgradedSockets) socket.destroy();
  gatewayServer.close().then(
    () => process.exit(0),
    (error: unknown) => {
      console.error(`[gateway-bootstrap] The gateway's close failed, so open trace bundles may be cut. ${formatError(error)}`);
      process.exit(0);
    }
  );
}

function bundlesWithoutManifest(): string {
  const spoolDir = rawTraceSpoolDir;
  if (!spoolDir) return "none";
  try {
    return readdirSync(spoolDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith(".") && !existsSync(path.join(spoolDir, entry.name, "manifest.json")))
      .map((entry) => entry.name)
      .join(", ") || "none";
  } catch (error) {
    return `unknown (${(error as NodeJS.ErrnoException).code ?? formatError(error)})`;
  }
}

function installVirtualConfigFile(config: Record<string, unknown>): void {
  const fs = requireFromHere("node:fs") as MutableFs;
  const content = `${JSON.stringify(config)}\n`;
  const originalExistsSync = fs.existsSync.bind(fs);
  const originalReadFileSync = fs.readFileSync.bind(fs);
  const originalRenameSync = fs.renameSync.bind(fs);
  const originalWriteFileSync = fs.writeFileSync.bind(fs);

  fs.existsSync = (file) => isVirtualConfigPath(file) || originalExistsSync(file);
  fs.readFileSync = (file, options) => {
    if (!isVirtualConfigPath(file)) {
      return originalReadFileSync(file, options);
    }
    return readsText(options) ? content : Buffer.from(content, "utf8");
  };
  fs.writeFileSync = (file, data, options) => {
    if (isManagedConfigPath(file)) {
      throw new Error("Gateway configuration is managed by LLM Router.");
    }
    originalWriteFileSync(file, data, options);
  };
  fs.renameSync = (oldPath, newPath) => {
    if (isManagedConfigPath(oldPath) || isManagedConfigPath(newPath)) {
      throw new Error("Gateway configuration is managed by LLM Router.");
    }
    originalRenameSync(oldPath, newPath);
  };
}

function parseStartMessage(value: unknown): GatewayStartMessage {
  if (!isObject(value) || value.type !== "gateway:start" || value.protocolVersion !== 1) {
    throw new Error("Invalid gateway start message.");
  }
  if (!isObject(value.config)) {
    throw new Error("Gateway start message does not include a configuration object.");
  }
  if (typeof value.gatewayEntry !== "string" || !value.gatewayEntry.trim()) {
    throw new Error("Gateway start message does not include a runtime entry.");
  }
  return {
    config: value.config,
    gatewayEntry: path.resolve(value.gatewayEntry),
    protocolVersion: 1,
    type: "gateway:start"
  };
}

function readsText(options: unknown): boolean {
  if (typeof options === "string") {
    return Boolean(options);
  }
  return isObject(options) && typeof options.encoding === "string" && Boolean(options.encoding);
}

function isVirtualConfigPath(value: unknown): boolean {
  return typeof value === "string" && path.resolve(value) === virtualConfigPath;
}

function isManagedConfigPath(value: unknown): boolean {
  if (typeof value !== "string") {
    return false;
  }
  const resolved = path.resolve(value);
  return resolved === virtualConfigPath || resolved.startsWith(`${virtualConfigPath}.`);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function formatError(error: unknown): string {
  return error instanceof Error ? error.stack || error.message : String(error);
}
