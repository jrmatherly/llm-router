import { modelCatalogRefreshError, refreshModelCatalog } from "@llmr/core/models/catalog-file";
import { spawn } from "node:child_process";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import packageJson from "../../package.json";
import { redactWebRpcValue, redactWebSecrets, rejectWebSecretReferences, restoreWebConfigSecrets, restoreWebProbeSecrets } from "@llmr/core/web/provider-secrets";
import { writeAppDataExport } from "@llmr/core/config/data-export";
import { loadOnboardingFinished, markOnboardingFinished } from "@llmr/core/config/onboarding-state";
import { scanBotHandoffBluetoothTargets, scanBotHandoffWifiTargets } from "@llmr/core/agents/bot-gateway/handoff-scan-service";
import { cancelBotGatewayQrLogin, startBotGatewayQrLogin, waitBotGatewayQrLogin } from "@llmr/core/agents/bot-gateway/qr-login-service";
import { dropAppsGatewayAdminSession, keepAppsGatewayAdminSession, resolveAppsGatewayAdminSession } from "@llmr/core/agents/claude-apps-gateway/admin-sessions";
import { cancelClaudeAppsGatewayLogin, startClaudeAppsGatewayLogin, waitClaudeAppsGatewayLoginSession } from "@llmr/core/agents/claude-apps-gateway/device-login-service";
import { readAppsGatewayIdentity } from "@llmr/core/agents/claude-apps-gateway/status";
import { createAppsGatewayCap, deleteAppsGatewayCap, readAppsGatewayAudit, readAppsGatewayCaps, readAppsGatewaySpend, type AppsGatewayAdminTarget } from "@llmr/core/agents/claude-apps-gateway/admin-api";
import { saveAppsGatewayAdminKey } from "@llmr/core/agents/claude-apps-gateway/admin-key";
import { readAppsGatewayPeople } from "@llmr/core/agents/claude-apps-gateway/people";
import { readAppsGatewayServed } from "@llmr/core/agents/claude-apps-gateway/served";
import { appsGatewayHttpHostsWarning } from "@llmr/core/agents/claude-apps-gateway/http-hosts";
import { type AppsGatewaySupervisorApi, startAppsGatewaySupervisorApi } from "@llmr/core/agents/claude-apps-gateway/supervisor-api";
import { checkOwnedAppsGatewayDraft, createOwnedAppsGateway } from "@llmr/core/agents/claude-apps-gateway/supervisor/create";
import {
  addAppsGatewaySupervisorRecord,
  cancelAppsGatewayPublishRecord,
  checkAppsGatewayDraftRecord,
  checkAppsGatewayFromOutsideRecord,
  copyAppsGatewayVersionRecord,
  createAppsGatewayRemoteConfigRecord,
  discardAppsGatewayDraftRecord,
  exportAppsGatewayVersionRecord,
  markAppsGatewayHostRunning,
  publishAppsGatewayDraftRecord,
  readAppsGatewayActivity,
  readAppsGatewayProcess,
  readAppsGatewaySupervisorList,
  readAppsGatewayVersionList,
  readListedAppsGatewayStatus,
  removeOwnedAppsGatewayRecord,
  revokeAppsGatewaySupervisorRecord,
  rollbackAppsGatewayRecord,
  saveAppsGatewayDraftRecord,
  startAppsGatewayProcess,
  startOwnedAppsGateways,
  stopAppsGatewayProcess,
  stopOwnedAppsGateways
} from "@llmr/core/agents/claude-apps-gateway/supervisor/registry";
import { ClaudeAppsGatewayAuthError } from "@llmr/core/agents/claude-apps-gateway/session-store";
import { syncClaudeAppGatewayConfig } from "@llmr/core/agents/claude-app/gateway-service";
import { getAppInfoPaths } from "@llmr/core/agents/app-info-paths";
import { addAppsGateway, clearAppsGatewayAdminKey, listedAppsGateway, loadAppConfig, removeAppsGateway, saveApiKeysConfig, saveAppConfig, setAppsGatewayOnQuit } from "@llmr/core/config/config";
import {
  APP_CONFIG_DB_FILE,
  APP_NAME,
  CONFIGDIR,
  DATADIR,
  PROXY_CA_CERT_FILE,
  REQUEST_LOGS_DB_FILE,
  USAGE_DB_FILE
} from "@llmr/core/config/constants";
import { appDeepLinkProtocol } from "@llmr/core/contracts/deep-link";
import { detectProviderIcon } from "@llmr/core/providers/icons";
import { fetchProviderManifest } from "@llmr/core/providers/manifest-service";
import { signOutClaudeAppsGateway } from "@llmr/core/agents/local-providers/claude-apps-gateway";
import { getLocalAgentProviderCandidates, importLocalAgentProvider, probeLocalAgentProvider } from "@llmr/core/agents/local-providers/service";
import { getProviderCatalogModels } from "@llmr/core/providers/model-catalog";
import { getOpenRouterProviderCatalog } from "@llmr/core/providers/openrouter-provider-catalog";
import { getProviderPresets } from "@llmr/core/providers/presets/index";
import { checkGatewayProviderConnectivity, probeGatewayProvider, probeGatewayProviderCandidates } from "@llmr/core/providers/probe";
import { stopProviderModelAutoRefreshService, syncProviderModelAutoRefreshService } from "@llmr/core/providers/model-auto-refresh";
import { applyProfileConfig, applyTakeoversAfterGatewayReplaced, mergeProfileStatuses, reconcileProfileApiKeys, recoverGlobalAgentProfile, restoreTakeoversWhenNoGatewayServes } from "@llmr/core/profiles/service";
import { getProfileOpenCommand, getProfileRuntimeStatus, openProfileFromLlmr, openProfileInTerminal, stopProfileFromLlmr } from "@llmr/core/profiles/launch-service";
import { getPluginMarketplace } from "@llmr/core/plugins/marketplace";
import { ensureProxyCertificateAuthority } from "@llmr/core/proxy/certificates";
import { proxyService } from "@llmr/core/proxy/service";
import { withoutLlmrSecretEnv } from "@llmr/core/mcp/child-env";
import { listMcpServerTools } from "@llmr/core/mcp/tool-discovery";
import { applyRequestLogRetentionDays, closeRequestLogRuntime, getAgentAnalysis, getAgentTracePayload, getRequestLogBodyChunk, getRequestLogDetail, getRequestLogs } from "@llmr/core/observability/request-log-store";
import { shouldRecordRequestLogs } from "@llmr/core/observability/raw-trace-sync";
import { getUsageStats, resetOverviewStatistics } from "@llmr/core/usage/store";
import { gatewayService } from "@llmr/core/gateway/service";
import { shouldRestartGatewayForRuntimeConfigChange } from "@llmr/core/gateway/runtime-change";
import { getProviderAccountSnapshots, invalidateProviderAccountSnapshotCache, resetCodexRateLimitCredit, testProviderAccountConnector } from "@llmr/core/providers/account-service";
import type {
  AgentAnalysisFilter,
  AgentAnalysisTracePayloadRequest,
  ApiKeyConfig,
  AppConfig,
  AppDataExportResult,
  AppInfo,
  AppSaveConfigOptions,
  AppUpdateStatus,
  AppsGatewayAdminRequest,
  AppsGatewayAuditRequest,
  AppsGatewayCapCreateRequest,
  AppsGatewayCapDeleteRequest,
  AppsGatewayIdentityRequest,
  AppsGatewayOnQuitRequest,
  AppsGatewaySignOutRequest,
  AppsGatewaySpendRequest,
  AppsGatewayStatusRequest,
  BotGatewayQrLoginCancelRequest,
  BotGatewayQrLoginStartRequest,
  BotGatewayQrLoginWaitRequest,
  BotGatewayQrWindowOpenRequest,
  ClaudeAppsGatewayLoginCancelRequest,
  ClaudeAppsGatewayLoginStartRequest,
  ClaudeAppsGatewayLoginWaitRequest,
  ClaudeAppsGatewaySignOutRequest,
  GatewayPluginAppConfig,
  GatewayPluginPermission,
  GatewayPluginSurface,
  GatewayProviderConnectivityCheckRequest,
  GatewayProviderProbeCandidatesRequest,
  GatewayProviderProbeRequest,
  GatewayStatus,
  LocalAgentProviderImportRequest,
  LocalAgentProviderProbeRequest,
  OpenRouterProviderCatalogRequest,
  PluginDependency,
  PluginDirectorySelection,
  ProfileApplyResult,
  ProfileOpenRequest,
  ProviderAccountResetRequest,
  ProviderAccountSnapshotRequestOptions,
  ProviderAccountTestRequest,
  ProviderCatalogModelsRequest,
  ProviderIconDetectionRequest,
  ProviderManifestFetchRequest,
  RequestLogBodyChunkRequest,
  RequestLogDetailRequest,
  RequestLogListFilter,
  RouteScriptTestRequest,
  RouteScriptValidationRequest,
  UsageStatsFilter,
  UsageStatsRange
} from "@llmr/core/contracts/app";
import { GATEWAY_PLUGIN_PERMISSION_IDS, GATEWAY_PLUGIN_SURFACE_IDS } from "@llmr/core/contracts/app";

const gatewayPluginPermissionIdSet = new Set<string>(GATEWAY_PLUGIN_PERMISSION_IDS);
const gatewayPluginSurfaceIdSet = new Set<string>(GATEWAY_PLUGIN_SURFACE_IDS);

export type WebManagementServerOptions = {
  allowRemote?: boolean;
  authToken?: string;
  host?: string;
  open?: boolean;
  port?: number;
  startGateway?: boolean;
  supervisorApiHost?: string;
  supervisorApiPort?: number;
};

export type WebManagementServerRuntime = {
  authToken: string;
  close: () => Promise<void>;
  openUrl: string;
  server: Server;
  supervisorApi: AppsGatewaySupervisorApi["address"] | null;
  tokenGenerated: boolean;
  url: string;
};

type RpcRequest = {
  args?: unknown[];
  method?: string;
};

type RpcHandler = (...args: unknown[]) => Promise<unknown> | unknown;

type WebManagementSecurityContext = {
  allowIpLiteralHosts: boolean;
  allowedHostnames: Set<string>;
  authToken: string;
  port: number;
};

const defaultWebHost = "127.0.0.1";
const defaultWebPort = 3458;
const maxRpcBodyBytes = 8 * 1024 * 1024;
const minWebAuthTokenLength = 32;
// frame-ancestors is ignored in the page's <meta> policy, so it has to be a header.
const webSecurityHeaders = {
  "content-security-policy": "frame-ancestors 'none'",
  "referrer-policy": "same-origin",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY"
};
const webAuthHeader = "x-llmr-web-auth";
const webAuthFragmentParam = "llmr_web_token";
const staticRoot = resolveRendererRoot();
const homeHtmlFile = path.join(staticRoot, "pages", "home", "index.html");
const rendererAssetsRoot = path.join(staticRoot, "assets");
const webBridgeScriptTag = '    <script src="../../assets/web-client-bridge.js"></script>';


export async function startWebManagementServer(options: WebManagementServerOptions = {}): Promise<WebManagementServerRuntime> {
  // Serve from the bundled or cached catalog at once; the catalog indexes
  // rebuild on the next lookup when the download lands.
  void refreshModelCatalog();
  assertWebManagementStartAllowed(options);
  // A server closed and opened again in one process starts its gateways again.
  markAppsGatewayHostRunning();
  const host = webManagementHost(options);
  const requestedPort = options.port ?? readEnvPort("LLMR_WEB_PORT") ?? defaultWebPort;
  const supervisorApiPort = options.supervisorApiPort ?? readSupervisorApiPortEnv();
  const supervisorApiHost = appsGatewaySupervisorApiHost(options.supervisorApiHost);
  const suppliedToken = options.authToken?.trim() || readEnvString("LLMR_WEB_AUTH_TOKEN");
  // Processes started from here on must not inherit the token.
  delete process.env.LLMR_WEB_AUTH_TOKEN;
  const tokenGenerated = !suppliedToken;
  const authToken = suppliedToken || randomBytes(32).toString("base64url");
  let security: WebManagementSecurityContext | undefined;
  const server = createServer((request, response) => {
    if (!security) {
      sendJson(response, 503, { error: { message: "LLMR web management server is not ready." }, ok: false });
      return;
    }
    void handleRequest(request, response, security).catch((error) => {
      sendJson(response, 500, { error: { message: formatError(error) }, ok: false });
    });
  });

  const listenedPort = await listenWithFallback(server, requestedPort, host);
  let supervisorApi: AppsGatewaySupervisorApi | undefined;
  if (supervisorApiPort !== undefined) {
    try {
      supervisorApi = await startAppsGatewaySupervisorApi({ host: supervisorApiHost, port: supervisorApiPort });
    } catch (error) {
      await closeServer(server);
      throw error;
    }
    runningSupervisorApi = supervisorApi;
  }
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : listenedPort;
  const url = `http://${formatListenHost(host)}:${port}/`;
  const openUrl = tokenGenerated ? webManagementOpenUrl(url, authToken) : url;
  security = createWebManagementSecurityContext(host, port, authToken);
  servedWebPorts.add(port);
  warnAboutUnusableWebOrigins();

  if (options.startGateway !== false) {
    gatewayService.setAdoptedGatewayReplacedHandler(applyTakeoversAfterGatewayReplaced);
    await startConfiguredServices("web startup");
  } else {
    // A database used only by --no-gateway servers would otherwise never get a retention or be pruned.
    void loadAppConfig()
      .then((config) => applyRequestLogRetentionDays(config.observability.requestLogRetentionDays))
      .catch((error) => console.warn(`[request-log] Failed to apply request log retention: ${formatError(error)}`));
  }
  if (options.open) {
    await openSystemExternal(openUrl).catch((error) => {
      console.warn(`[web] Failed to open ${describeWebManagementUrl({ openUrl, tokenGenerated, url })}: ${formatError(error)}`);
    });
  }

  return {
    authToken,
    close: async () => {
      // First, so no poll is answered while the services stop.
      if (supervisorApi) {
        if (runningSupervisorApi === supervisorApi) runningSupervisorApi = undefined;
        await supervisorApi.close();
      }
      await closeServer(server);
      servedWebPorts.delete(port);
      await stopConfiguredServices();
      await closeRequestLogRuntime();
    },
    openUrl,
    server,
    supervisorApi: supervisorApi?.address ?? null,
    tokenGenerated,
    url
  };
}

let runningSupervisorApi: AppsGatewaySupervisorApi | undefined;

export function appsGatewaySupervisorApiAddress(): AppsGatewaySupervisorApi["address"] | null {
  return runningSupervisorApi?.address ?? null;
}

function readSupervisorApiPortEnv(): number | undefined {
  const value = readEnvString("LLMR_SUPERVISOR_API_PORT");
  if (value === undefined) return undefined;
  const port = readEnvPort("LLMR_SUPERVISOR_API_PORT");
  if (port === undefined) throw new Error(`LLMR_SUPERVISOR_API_PORT must be a port from 1 to 65535, not ${value}.`);
  return port;
}

const unbracketed = (host: string) => host.replace(/^\[(.*)\]$/, "$1");

function webManagementHost(options: Pick<WebManagementServerOptions, "host">): string {
  return unbracketed(options.host?.trim() || readEnvString("LLMR_WEB_HOST") || defaultWebHost);
}

// Same precedence as the web host, but with no `--allow-remote` check.
export function appsGatewaySupervisorApiHost(host?: string): string {
  return unbracketed(host?.trim() || readEnvString("LLMR_SUPERVISOR_API_HOST") || defaultWebHost);
}

export function assertWebManagementStartAllowed(options: Pick<WebManagementServerOptions, "allowRemote" | "host"> = {}): void {
  const envToken = readEnvString("LLMR_WEB_AUTH_TOKEN");
  if (envToken && envToken.length < minWebAuthTokenLength) {
    throw new Error(`LLMR_WEB_AUTH_TOKEN must be at least ${minWebAuthTokenLength} characters. Generate one with: openssl rand -base64 32`);
  }
  const host = webManagementHost(options);
  if (!loopbackWebCorsHosts.has(normalizeHostname(host)) && !options.allowRemote && readEnvString("LLMR_WEB_ALLOW_REMOTE") !== "1") {
    throw new Error(`Refusing to listen on ${host}: the management token is full access to this machine. Only localhost, 127.0.0.1 and ::1 are local. Pass --allow-remote or set LLMR_WEB_ALLOW_REMOTE=1 to expose it.`);
  }
}

export function describeWebManagementUrl(runtime: Pick<WebManagementServerRuntime, "openUrl" | "tokenGenerated" | "url">): string {
  return runtime.tokenGenerated ? runtime.openUrl : `${runtime.url} (sign in with your LLMR_WEB_AUTH_TOKEN)`;
}

export function describeAppsGatewaySupervisorApi(address: WebManagementServerRuntime["supervisorApi"]): { lines: string[]; warnings: string[] } {
  if (!address) return { lines: [], warnings: [] };
  const lines = [`The supervisor API is running at http://${formatListenHost(address.host)}:${address.port}/`];
  if (loopbackWebCorsHosts.has(normalizeHostname(address.host))) return { lines, warnings: [] };
  return {
    lines,
    warnings: [`Warning: the supervisor API listens on ${address.host}, which is not loopback. Supervisors poll it in plain http, which carries their token in the clear, and it checks nothing but a supervisor's token. Keep it on a network you trust.`]
  };
}

export function describeAppsGatewayHttpHosts(env: NodeJS.ProcessEnv = process.env): string[] {
  const warning = appsGatewayHttpHostsWarning("as a gateway's address and as a gateway's LLM Router upstream, so a gateway admin's sign-in tokens and admin key, the forwarder key, and every prompt and reply cross that network in the clear.", env);
  return warning ? [warning] : [];
}

export function writeAppsGatewayStartLines(address: WebManagementServerRuntime["supervisorApi"]): void {
  const { lines, warnings } = describeAppsGatewaySupervisorApi(address);
  for (const line of lines) process.stdout.write(`${line}\n`);
  for (const warning of [...warnings, ...describeAppsGatewayHttpHosts()]) process.stderr.write(`${warning}\n`);
}

async function handleRequest(request: IncomingMessage, response: ServerResponse, security: WebManagementSecurityContext): Promise<void> {
  if (!isAllowedWebRequestHost(request, security)) {
    sendText(response, 403, "Forbidden host");
    return;
  }

  const corsOrigin = allowedWebCorsOrigin(request);
  if (corsOrigin) {
    applyWebCorsHeaders(response, corsOrigin);
  }
  if (request.method === "OPTIONS") {
    if (untrustedWebBrowserSource(request, security)) {
      sendText(response, 403, "Forbidden origin");
      return;
    }
    response.writeHead(204, webSecurityHeaders);
    response.end();
    return;
  }

  const url = requestUrl(request);
  if (url.pathname === "/api/llmr/rpc") {
    await handleRpcRequest(request, response, security);
    return;
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    sendText(response, 405, "Method not allowed");
    return;
  }
  if (url.pathname === "/" || url.pathname === "/pages/home/index.html") {
    sendHomeHtml(response, request.method === "HEAD");
    return;
  }
  if (url.pathname.startsWith("/assets/")) {
    sendStaticFile(response, rendererAssetsRoot, decodeURIComponent(url.pathname.slice("/assets/".length)), request.method === "HEAD");
    return;
  }
  sendText(response, 404, "Not found");
}

async function handleRpcRequest(request: IncomingMessage, response: ServerResponse, security: WebManagementSecurityContext): Promise<void> {
  if (request.method !== "POST") {
    sendJson(response, 405, { error: { message: "RPC only supports POST." }, ok: false });
    return;
  }
  if (!isJsonRequest(request)) {
    sendJson(response, 415, { error: { message: "RPC requests must use application/json." }, ok: false });
    return;
  }
  if (!hasValidWebAuthToken(request, security)) {
    sendJson(response, 401, { error: { message: "LLMR web authentication token is missing or invalid." }, ok: false });
    return;
  }
  const untrustedSource = untrustedWebBrowserSource(request, security);
  if (untrustedSource) {
    sendJson(response, 403, { error: { message: `LLMR web request origin is not allowed: ${untrustedSource}. Set LLMR_PUBLIC_BASE_URL or LLMR_WEB_ALLOWED_ORIGINS to the address in the browser.` }, ok: false });
    return;
  }

  let payload: RpcRequest;
  try {
    payload = JSON.parse((await readRequestBody(request, maxRpcBodyBytes)).toString("utf8")) as RpcRequest;
  } catch (error) {
    sendJson(response, 400, { error: { message: `Invalid JSON: ${formatError(error)}` }, ok: false });
    return;
  }

  const method = typeof payload.method === "string" ? payload.method.trim() : "";
  const handler = rpcHandlers[method];
  if (!method || !handler) {
    sendJson(response, 404, { error: { message: `Unknown LLMR web RPC method: ${method || "(empty)"}` }, ok: false });
    return;
  }

  try {
    const args = Array.isArray(payload.args) ? [...payload.args] : [];
    if (webConfigMethods.has(method)) {
      args[0] = restoreWebConfigSecrets(args[0]);
    } else if (webProbeMethods.has(method)) {
      args[0] = restoreWebProbeSecrets(args[0]);
    }
    rejectWebSecretReferences(webConfigMethods.has(method) || webProbeMethods.has(method) ? args.slice(1) : args);
    const value = await handler(...args);
    sendJson(response, 200, { ok: true, value: webImportMethods.has(method) ? redactWebSecrets(value) : redactWebRpcValue(value) });
  } catch (error) {
    sendJson(response, error instanceof Error && error.name === "AppConfigConflictError" ? 409 : 500, { error: { message: formatError(error) }, ok: false });
  }
}

const webConfigMethods = new Set(["applyClaudeAppGateway", "routeDiagnostics", "saveConfig"]);
const webImportMethods = new Set(["fetchProviderManifest", "importLocalAgentProvider"]);
const webProbeMethods = new Set(["checkProviderConnectivity", "getOpenRouterProviderCatalog", "probeProvider", "probeProviderCandidates", "testProviderAccountConnector"]);

const unsupportedUpdateStatus: AppUpdateStatus = {
  canCheck: false,
  canDownload: false,
  canInstall: false,
  currentVersion: packageJson.version,
  lastError: "Updates are only available in the desktop app.",
  state: "idle",
  supported: false
};

// The ports the web servers of this process listen on, which an owned gateway must not take.
const servedWebPorts = new Set<number>();

const rpcHandlers: Record<string, RpcHandler> = {
  addAppsGateway: (draft) => addAppsGateway(draft),
  applyClaudeAppGateway: async (config?: unknown) => {
    const previousConfig = await loadAppConfig();
    const baseConfig = config ? await saveAppConfig(config as AppConfig) : previousConfig;
    const synced = await syncClaudeAppGatewayConfig(baseConfig);
    const savedConfig = synced.config;
    let runtimeStatus = gatewayService.getStatus();
    const restartRequired = synced.configChanged ||
      shouldRestartGatewayForRuntimeConfigChange(previousConfig, savedConfig) ||
      runtimeStatus.state !== "running";
    if (runtimeStatus.gatewayManagedExternally) {
      if (restartRequired) {
        runtimeStatus = await gatewayService.restart(savedConfig);
      } else {
        await gatewayService.updateConfig(savedConfig);
        runtimeStatus = gatewayService.getStatus();
      }
    } else if (restartRequired) {
      runtimeStatus = await gatewayService.start(savedConfig);
    } else {
      await gatewayService.updateConfig(savedConfig);
    }
    if (config || synced.configChanged) {
      invalidateProviderAccountSnapshotCache();
    }
    const gatewayDetail = runtimeStatus.state === "running"
      ? "LLMR gateway is running."
      : `LLMR gateway did not start: ${runtimeStatus.lastError || "unknown error"}`;
    const apiKeyDetail = synced.result.apiKeyGenerated ? "Generated a Claude App API key." : "Reused an existing LLMR API key.";
    return {
      ...synced.result,
      message: `${synced.result.message}\n${gatewayDetail}\n${apiKeyDetail}`
    };
  },
  applyProfile: async () => applyProfileConfig(await loadAppConfig()),
  cancelBotGatewayQrLogin: (request) => cancelBotGatewayQrLogin(request as BotGatewayQrLoginCancelRequest),
  cancelClaudeAppsGatewayLogin: (request) => cancelClaudeAppsGatewayLogin(request as ClaudeAppsGatewayLoginCancelRequest),
  checkOwnedAppsGatewayDraft: (draft) => checkOwnedAppsGatewayDraft(draft, { ownPorts: [...servedWebPorts] }),
  checkProviderConnectivity: async (request) => {
    const config = await loadAppConfig();
    return checkGatewayProviderConnectivity(request as GatewayProviderConnectivityCheckRequest, {
      requestLog: {
        bodyCapturePolicy: config.observability.requestLogBodyCapture,
        enabled: shouldRecordRequestLogs(config),
        maxBodyBytes: config.observability.requestLogMaxBodyBytes,
        successSampleRate: config.observability.requestLogSuccessSampleRate
      }
    });
  },
  clearAppsGatewayAdminKey: (gatewayId) => clearAppsGatewayAdminKey(gatewayId),
  clearProxyNetworkCaptures: () => proxyService.clearNetworkCaptures(),
  closeBotGatewayQrWindow: (_request) => ({ closed: false }),
  createAppsGatewayCap: async (request) => {
    const create = request as AppsGatewayCapCreateRequest | undefined;
    return createAppsGatewayCap(() => webAppsGatewayAdminTarget(request), create?.draft, create?.via);
  },
  createOwnedAppsGateway: (draft) => createOwnedAppsGateway(draft, { ownPorts: [...servedWebPorts] }),
  deleteAppsGatewayCap: async (request) => {
    const remove = request as AppsGatewayCapDeleteRequest | undefined;
    return deleteAppsGatewayCap(() => webAppsGatewayAdminTarget(request), remove?.capId, remove?.via);
  },
  detectProviderIcon: (request) => detectProviderIcon(request as ProviderIconDetectionRequest),
  exportData: () => exportAppData(),
  fetchProviderManifest: (request) => fetchProviderManifest(request as ProviderManifestFetchRequest),
  getAgentAnalysis: (filter) => getAgentAnalysis(filter as AgentAnalysisFilter | undefined),
  getAgentTracePayload: (request) => getAgentTracePayload(request as AgentAnalysisTracePayloadRequest),
  getAppInfo: () => getCliAppInfo(),
  getAppsGatewayAudit: async (request) => readAppsGatewayAudit(() => webAppsGatewayAdminTarget(request), (request as AppsGatewayAuditRequest | undefined)?.afterId),
  getAppsGatewayCaps: async (request) => readAppsGatewayCaps(() => webAppsGatewayAdminTarget(request)),
  getAppsGatewayIdentity: async (request) => {
    const { adminHandle, url } = request as AppsGatewayIdentityRequest;
    const identity = await readAppsGatewayIdentity(await resolveAppsGatewayAdminSession(adminHandle, url));
    if (identity.state === "signed-out" && identity.rejected) dropAppsGatewayAdminSession(adminHandle, url);
    return identity;
  },
  getAppsGatewayActivity: (request) => readAppsGatewayActivity(request),
  getAppsGatewayProcess: (request) => readAppsGatewayProcess(request),
  getAppsGatewayVersions: (request) => readAppsGatewayVersionList(request),
  saveAppsGatewayDraft: (request) => saveAppsGatewayDraftRecord(request, () => webAppsGatewayAdminTarget(request)),
  discardAppsGatewayDraft: (request) => discardAppsGatewayDraftRecord(request),
  checkAppsGatewayDraft: (request) => checkAppsGatewayDraftRecord(request),
  publishAppsGatewayVersion: (request) => publishAppsGatewayDraftRecord(request, () => webAppsGatewayAdminTarget(request)),
  copyAppsGatewayVersionToDraft: (request) => copyAppsGatewayVersionRecord(request, () => webAppsGatewayAdminTarget(request)),
  rollbackAppsGateway: (request) => rollbackAppsGatewayRecord(request, () => webAppsGatewayAdminTarget(request)),
  exportAppsGatewayVersion: (request) => exportAppsGatewayVersionRecord(request),
  getAppsGatewaySupervisors: (request) => readAppsGatewaySupervisorList(request, appsGatewaySupervisorApiAddress()),
  addAppsGatewaySupervisor: (request) => addAppsGatewaySupervisorRecord(request, () => webAppsGatewayAdminTarget(request)),
  revokeAppsGatewaySupervisor: (request) => revokeAppsGatewaySupervisorRecord(request, () => webAppsGatewayAdminTarget(request)),
  createAppsGatewayRemoteConfig: (request) => createAppsGatewayRemoteConfigRecord(request, () => webAppsGatewayAdminTarget(request)),
  cancelAppsGatewayPublish: (request) => cancelAppsGatewayPublishRecord(request, () => webAppsGatewayAdminTarget(request)),
  checkAppsGatewayFromOutside: (request) => checkAppsGatewayFromOutsideRecord(() => webAppsGatewayAdminTarget(request)),
  getAppsGatewayPeople: async (request) => readAppsGatewayPeople(() => webAppsGatewayAdminTarget(request), (request as AppsGatewaySpendRequest | undefined)?.period),
  getAppsGatewayServed: async (request) => {
    const { session, sessionError } = await webAppsGatewayAdminTarget(request);
    if (sessionError) throw sessionError;
    return readAppsGatewayServed(session);
  },
  getAppsGatewaySpend: async (request) => readAppsGatewaySpend(() => webAppsGatewayAdminTarget(request), (request as AppsGatewaySpendRequest | undefined)?.period),
  getAppsGatewayStatus: (request) => readListedAppsGatewayStatus((request as AppsGatewayStatusRequest).url),
  getConfig: () => loadAppConfig(),
  getGatewayStatus: () => gatewayService.getStatus(),
  getServiceIdentity: (serviceToken) => ({
    pid: process.pid,
    serviceTokenConfigured: Boolean(process.env.LLMR_SERVICE_INSTANCE_TOKEN?.trim()),
    serviceTokenMatches: typeof serviceToken === "string" &&
      Boolean(serviceToken.trim()) &&
      serviceToken === process.env.LLMR_SERVICE_INSTANCE_TOKEN
  }),
  getLocalAgentProviderCandidates: () => getLocalAgentProviderCandidates(),
  getOnboardingFinished: () => loadOnboardingFinished(),
  getPluginMarketplace,
  getProfileOpenCommand: async (request) => getProfileOpenCommand(await loadAppConfig(), request as ProfileOpenRequest),
  getProfileRuntimeStatus: () => getProfileRuntimeStatus(),
  getProviderAccountSnapshots: (provider, options) => getProviderAccountSnapshots(provider as string | undefined, options as ProviderAccountSnapshotRequestOptions | undefined),
  getProviderCatalogModels: (request) => getProviderCatalogModels(request as ProviderCatalogModelsRequest),
  getOpenRouterProviderCatalog: (request) => getOpenRouterProviderCatalog(request as OpenRouterProviderCatalogRequest),
  getProviderPresets: () => getProviderPresets(),
  getProxyCertificateStatus: () => proxyService.getCertificateStatus(),
  getProxyNetworkCaptures: () => proxyService.getNetworkCaptures(),
  getProxyStatus: () => proxyService.getStatus(),
  getRequestLogDetail: (request) => getRequestLogDetail(request as RequestLogDetailRequest),
  getRequestLogBodyChunk: (request) => getRequestLogBodyChunk(request as RequestLogBodyChunkRequest),
  getRequestLogs: (filter) => getRequestLogs(filter as RequestLogListFilter | undefined),
  getUpdateStatus: () => unsupportedUpdateStatus,
  getUsageStats: (range, filter) => getUsageStats(range as UsageStatsRange | undefined, filter as UsageStatsFilter | undefined),
  importLocalAgentProvider: (request) => importLocalAgentProvider(request as LocalAgentProviderImportRequest),
  installProxyCertificate: () => proxyService.installCertificate(),
  listMcpServerTools: async (serverName) => {
    const name = typeof serverName === "string" ? serverName.trim() : "";
    if (!name) {
      throw new Error("MCP server name is required.");
    }
    const config = await loadAppConfig();
    const server = config.agent.mcpServers.find((candidate) => candidate.name === name);
    if (!server) {
      throw new Error("MCP server must be saved before tool discovery.");
    }
    return listMcpServerTools(server);
  },
  openBotGatewayQrWindow: async (request) => {
    const qrRequest = request as BotGatewayQrWindowOpenRequest;
    await openSystemExternal(qrRequest.url);
    return {
      message: "Opened the QR login URL in your default browser.",
      observed: false,
      opened: true
    };
  },
  openBuiltInBrowser: async (url) => {
    const targetUrl = readString(url);
    if (targetUrl) {
      await openSystemExternal(targetUrl);
      return;
    }
    const config = await loadAppConfig();
    const appUrl = firstConfiguredBrowserAppUrl(config) || "about:blank";
    if (appUrl === "about:blank") {
      throw new Error("No browser app is configured.");
    }
    await openSystemExternal(appUrl);
  },
  openProfile: async (request) => {
    const syncedClaudeAppConfig = await syncClaudeAppGatewayConfig(await loadAppConfig());
    const config = syncedClaudeAppConfig.config;
    await reconcileProfileApiKeys(config);
    const status = await gatewayService.ensureStarted(config);
    if (status.state !== "running") {
      throw new Error(status.lastError || "LLMR gateway did not start.");
    }
    return openProfileFromLlmr(config, request as ProfileOpenRequest);
  },
  openProfileInTerminal: async (request) => openProfileInTerminal(await loadAppConfig(), request as ProfileOpenRequest),
  probeLocalAgentProvider: (request) => probeLocalAgentProvider(request as LocalAgentProviderProbeRequest),
  probeProvider: (request) => probeGatewayProvider(request as GatewayProviderProbeRequest),
  probeProviderCandidates: (request) => probeGatewayProviderCandidates(request as GatewayProviderProbeCandidatesRequest),
  quitApp: async () => {
    setTimeout(() => process.kill(process.pid, "SIGTERM"), 50).unref();
  },
  restartGateway: async () => {
    const syncedClaudeAppConfig = await syncClaudeAppGatewayConfig(await loadAppConfig());
    const config = syncedClaudeAppConfig.config;
    await reconcileProfileApiKeys(config);
    const status = await gatewayService.restart(config);
    await applyProfileIfServiceRunning(config, status);
    return status;
  },
  restartProxy: async () => {
    const syncedClaudeAppConfig = await syncClaudeAppGatewayConfig(await loadAppConfig());
    const config = syncedClaudeAppConfig.config;
    await reconcileProfileApiKeys(config);
    const status = await gatewayService.restart(config);
    await applyProfileIfServiceRunning(config, status);
    return proxyService.getStatus();
  },
  removeAppsGateway: (id) => removeAppsGateway(id, { refuseOwned: true }),
  removeOwnedAppsGateway: (request) => removeOwnedAppsGatewayRecord(request, () => webAppsGatewayAdminTarget(request)),
  revealProxyCertificate: async () => {
    ensureProxyCertificateAuthority();
    await revealFile(PROXY_CA_CERT_FILE);
  },
  recoverGlobalProfile: (profileId) => recoverGlobalAgentProfile(readRequiredString(profileId, "Profile ID is required."), (config) => gatewayService.updateConfig(config)),
  resetCodexRateLimitCredit: (request) => resetCodexRateLimitCredit(request as ProviderAccountResetRequest),
  resetOverviewStatistics: () => resetOverviewStatistics(),
  routeDiagnostics: (config) => gatewayService.routeDiagnostics(config as AppConfig),
  saveApiKeys: async (apiKeys, base) => {
    const savedConfig = await saveApiKeysConfig(apiKeys as ApiKeyConfig[], base as ApiKeyConfig[]);
    const syncedClaudeAppConfig = await syncClaudeAppGatewayConfig(savedConfig);
    const nextConfig = syncedClaudeAppConfig.config;
    const released = await reconcileProfileApiKeys(nextConfig);
    await gatewayService.updateConfig(nextConfig);
    const applied = await applyProfileIfServiceRunning(nextConfig, gatewayService.getStatus());
    invalidateProviderAccountSnapshotCache();
    return { config: nextConfig, statuses: mergeProfileStatuses([...released, ...(applied?.clients ?? [])]) };
  },
  saveConfig: async (config, options) => {
    const previousConfig = await loadAppConfig();
    const nextInput = config as AppConfig;
    if (nextInput.proxy.enabled) {
      const certificateStatus = await proxyService.getCertificateStatus();
      if (!certificateStatus.trusted) {
        throw new Error(certificateStatus.message);
      }
    }
    let savedConfig = await saveAppConfig(nextInput);
    void applyRequestLogRetentionDays(savedConfig.observability.requestLogRetentionDays);
    const syncedClaudeAppConfig = await syncClaudeAppGatewayConfig(savedConfig);
    savedConfig = syncedClaudeAppConfig.config;
    const applyProfile = (options as AppSaveConfigOptions | undefined)?.applyProfile !== false;
    const released = applyProfile ? await reconcileProfileApiKeys(savedConfig) : [];
    let runtimeStatus = gatewayService.getStatus();
    const restartRequired = syncedClaudeAppConfig.configChanged ||
      shouldRestartGatewayForRuntimeConfigChange(previousConfig, savedConfig);
    if (runtimeStatus.gatewayManagedExternally) {
      if (restartRequired) {
        runtimeStatus = await gatewayService.restart(savedConfig);
      } else {
        await gatewayService.updateConfig(savedConfig);
        runtimeStatus = gatewayService.getStatus();
      }
    } else if (restartRequired) {
      runtimeStatus = await gatewayService.start(savedConfig);
    } else {
      await gatewayService.updateConfig(savedConfig);
    }
    const applied = applyProfile ? await applyProfileIfServiceRunning(savedConfig, runtimeStatus) : undefined;
    invalidateProviderAccountSnapshotCache();
    syncProviderModelAutoRefresh(savedConfig);
    return { config: savedConfig, statuses: mergeProfileStatuses([...released, ...(applied?.clients ?? [])]) };
  },
  scanBotHandoffBluetoothTargets: () => scanBotHandoffBluetoothTargets(),
  scanBotHandoffWifiTargets: () => scanBotHandoffWifiTargets(),
  selectPluginDirectory: (directory) => inspectPluginDirectory(readRequiredString(directory, "Plugin directory path is required.")),
  setAppsGatewayAdminKey: (request) => saveAppsGatewayAdminKey(request),
  setAppsGatewayOnQuit: (request) => {
    const { gatewayId, onQuit } = (request ?? {}) as Partial<AppsGatewayOnQuitRequest>;
    return setAppsGatewayOnQuit(gatewayId, onQuit);
  },
  setOnboardingFinished: async () => {
    await markOnboardingFinished();
    return true;
  },
  setProxyNetworkCaptureEnabled: (enabled) => proxyService.setNetworkCaptureEnabled(Boolean(enabled)),
  signOutAppsGateway: (request) => {
    const { adminHandle, url } = request as AppsGatewaySignOutRequest;
    return { signedOut: dropAppsGatewayAdminSession(adminHandle, url) };
  },
  signOutClaudeAppsGateway: (request) => signOutClaudeAppsGateway(request as ClaudeAppsGatewaySignOutRequest),
  startAppsGateway: (request) => startAppsGatewayProcess(request, () => webAppsGatewayAdminTarget(request)),
  startBotGatewayQrLogin: (request) => startBotGatewayQrLogin(request as BotGatewayQrLoginStartRequest),
  startClaudeAppsGatewayLogin: (request) => startClaudeAppsGatewayLogin(request as ClaudeAppsGatewayLoginStartRequest),
  startGateway: async () => {
    const syncedClaudeAppConfig = await syncClaudeAppGatewayConfig(await loadAppConfig());
    const config = syncedClaudeAppConfig.config;
    await reconcileProfileApiKeys(config);
    const status = await gatewayService.ensureStarted(config);
    await applyProfileIfServiceRunning(config, status);
    return status;
  },
  stopAppsGateway: (request) => stopAppsGatewayProcess(request, () => webAppsGatewayAdminTarget(request)),
  stopGateway: async () => {
    const status = await gatewayService.stop();
    await restoreTakeoversWhenNoGatewayServes();
    return status;
  },
  stopProfile: async (request) => stopProfileFromLlmr(await loadAppConfig(), request as ProfileOpenRequest),
  testProviderAccountConnector: (request) => testProviderAccountConnector(request as ProviderAccountTestRequest),
  testRouteScript: async (request) => gatewayService.testRouteScript(await loadAppConfig(), request as RouteScriptTestRequest),
  validateRouteScript: (request) => gatewayService.validateRouteScript(request as RouteScriptValidationRequest),
  updateCheck: () => unsupportedUpdateStatus,
  updateDownload: () => unsupportedUpdateStatus,
  updateInstall: () => {
    throw new Error("Updates are only available in the desktop app.");
  },
  waitBotGatewayQrLogin: (request) => waitBotGatewayQrLogin(request as BotGatewayQrLoginWaitRequest),
  waitClaudeAppsGatewayLogin: async (request) => {
    const { result, session } = await waitClaudeAppsGatewayLoginSession(request as ClaudeAppsGatewayLoginWaitRequest);
    return session ? { ...result, adminHandle: keepAppsGatewayAdminSession(session) } : result;
  }
};

// The web interface serves many browsers, so an admin call uses only the sign-in its own browser holds, never the sign-in stored on disk for provider traffic.
async function webAppsGatewayAdminTarget(request: unknown): Promise<AppsGatewayAdminTarget> {
  const { adminHandle, gatewayId } = (request ?? {}) as Partial<AppsGatewayAdminRequest>;
  const gateway = await listedAppsGateway(gatewayId);
  try {
    return { gateway, session: await resolveAppsGatewayAdminSession(adminHandle, gateway.url) };
  } catch (error) {
    if (error instanceof ClaudeAppsGatewayAuthError) return { gateway, session: undefined };
    return { gateway, session: undefined, sessionError: error instanceof Error ? error : new Error(String(error)) };
  }
}

async function startConfiguredServices(reason: string): Promise<void> {
  try {
    let config = await loadAppConfig();
    void applyRequestLogRetentionDays(config.observability.requestLogRetentionDays);
    try {
      config = (await syncClaudeAppGatewayConfig(config)).config;
    } catch (error) {
      console.error(`Failed to sync Claude App gateway config during ${reason}: ${formatError(error)}`);
    }
    // At launch the gateway must still start when the key store cannot be written.
    await reconcileProfileApiKeys(config).catch((error) => {
      console.error(`Failed to prepare profile API keys during ${reason}: ${formatError(error)}`);
    });
    const status = await gatewayService.ensureStarted(config);
    if (status.state === "error") {
      console.error(`Failed to start gateway during ${reason}: ${status.lastError}`);
    }
    // Not awaited: a gateway can take its whole readiness limit, and the server answers meanwhile.
    void startOwnedAppsGateways(config.appsGateways);
    if (status.state === "running") {
      const profileResult = await applyProfileConfig(config, { excludeAgents: ["zcode"] });
      logProfileApplyResult(profileResult);
    }
    if (config.proxy.enabled && config.proxy.systemProxy) {
      const proxyStatus = await proxyService.ensureSystemProxyActive();
      if (proxyStatus.systemProxy.state !== "active") {
        const details = proxyStatus.systemProxy.lastError ? `: ${proxyStatus.systemProxy.lastError}` : "";
        console.error(`Proxy mode is enabled, but system proxy is ${proxyStatus.systemProxy.state} during ${reason}${details}`);
      }
    }
    syncProviderModelAutoRefresh(config);
  } catch (error) {
    console.error(`Failed to start configured services during ${reason}: ${formatError(error)}`);
  }
}

async function stopConfiguredServices(): Promise<void> {
  stopProviderModelAutoRefreshService();
  // First, because a gateway that forwards here still has requests to finish through LLM Router's own gateway.
  await stopOwnedAppsGateways({ desktop: false }).catch((error) => {
    console.error(`Failed to stop the Claude apps gateways: ${formatError(error)}`);
  });
  await gatewayService.stop({ proxyRestoreTimeoutMs: 30_000 }).catch((error) => {
    console.error(`Failed to stop gateway: ${formatError(error)}`);
  });
  await restoreTakeoversWhenNoGatewayServes();
}

async function applyProfileIfServiceRunning(config: AppConfig, status: GatewayStatus): Promise<ProfileApplyResult | undefined> {
  if (status.state !== "running") {
    return undefined;
  }
  const result = await applyProfileConfig(config);
  logProfileApplyResult(result);
  return result;
}

function syncProviderModelAutoRefresh(config: AppConfig): void {
  syncProviderModelAutoRefreshService(config, {
    logger: console,
    onConfigChanged: async (nextConfig) => {
      await reconcileProfileApiKeys(nextConfig);
      await gatewayService.updateConfig(nextConfig);
      await applyProfileIfServiceRunning(nextConfig, gatewayService.getStatus());
      invalidateProviderAccountSnapshotCache();
    }
  });
}

function logProfileApplyResult(result: ProfileApplyResult): void {
  for (const client of result.clients) {
    if (!client.ok) {
      console.warn(`[profile:${client.client}] ${client.message}`);
    }
  }
}

function getCliAppInfo(): AppInfo {
  const { chatgptAppPath, opencodeAppPath, workbuddyAppPath } = getAppInfoPaths();
  const catalogRefreshError = modelCatalogRefreshError();
  return {
    ...(chatgptAppPath ? { chatgptAppPath } : {}),
    configDbFile: APP_CONFIG_DB_FILE,
    configDir: CONFIGDIR,
    dataDir: DATADIR,
    desktop: false,
    launchAtLoginSupported: false,
    ...(catalogRefreshError ? { modelCatalogRefreshError: catalogRefreshError } : {}),
    name: APP_NAME,
    ...(opencodeAppPath ? { opencodeAppPath } : {}),
    platform: process.platform,
    requestLogsDbFile: REQUEST_LOGS_DB_FILE,
    usageDbFile: USAGE_DB_FILE,
    version: packageJson.version,
    ...(workbuddyAppPath ? { workbuddyAppPath } : {})
  };
}

function sendHomeHtml(response: ServerResponse, headOnly: boolean): void {
  if (!existsSync(homeHtmlFile)) {
    sendText(response, 500, `LLMR renderer assets were not found at ${homeHtmlFile}. Reinstall LLMR, or run npm run build:assets in a source checkout.`);
    return;
  }
  let html = readFileSync(homeHtmlFile, "utf8");
  if (!html.includes("web-client-bridge.js")) {
    html = html.replace('    <script type="module" src="../../assets/main.js"></script>', `${webBridgeScriptTag}\n    <script type="module" src="../../assets/main.js"></script>`);
  }
  sendBuffer(response, 200, Buffer.from(html, "utf8"), "text/html; charset=utf-8", headOnly);
}

function sendStaticFile(response: ServerResponse, root: string, relativePath: string, headOnly: boolean): void {
  const normalizedRelativePath = relativePath.replace(/^[/\\]+/, "");
  const file = path.resolve(root, normalizedRelativePath);
  const resolvedRoot = path.resolve(root);
  if (!file.startsWith(`${resolvedRoot}${path.sep}`) && file !== resolvedRoot) {
    sendText(response, 403, "Forbidden");
    return;
  }
  if (!isFile(file)) {
    sendText(response, 404, "Not found");
    return;
  }
  sendBuffer(response, 200, readFileSync(file), contentTypeForFile(file), headOnly);
}

function sendBuffer(response: ServerResponse, status: number, body: Buffer, contentType: string, headOnly: boolean): void {
  response.writeHead(status, {
    "cache-control": "no-store",
    "content-length": body.length,
    "content-type": contentType,
    ...webSecurityHeaders
  });
  if (headOnly) {
    response.end();
    return;
  }
  response.end(body);
}

function sendJson(response: ServerResponse, status: number, payload: unknown): void {
  const body = Buffer.from(JSON.stringify(payload), "utf8");
  response.writeHead(status, {
    "cache-control": "no-store",
    "content-length": body.length,
    "content-type": "application/json; charset=utf-8",
    ...webSecurityHeaders
  });
  response.end(body);
}

function sendText(response: ServerResponse, status: number, text: string): void {
  sendBuffer(response, status, Buffer.from(`${text}\n`, "utf8"), "text/plain; charset=utf-8", false);
}

function requestUrl(request: IncomingMessage): URL {
  return new URL(request.url || "/", `http://${request.headers.host || "127.0.0.1"}`);
}

function createWebManagementSecurityContext(host: string, port: number, authToken: string): WebManagementSecurityContext {
  const normalizedHost = normalizeHostname(host);
  const allowedHostnames = new Set<string>(["localhost", "127.0.0.1", "::1", "0:0:0:0:0:0:0:1"]);
  if (normalizedHost) {
    allowedHostnames.add(normalizedHost);
  }
  return {
    allowIpLiteralHosts: isWildcardBindHost(normalizedHost),
    allowedHostnames,
    authToken,
    port
  };
}

// The desktop app copies the CLI into ~/.llm-router/bin, away from the renderer it ships.
export function resolveRendererRoot(
  moduleDir: string = __dirname,
  resourcesPath: string | undefined = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath
): string {
  const candidates = [
    path.resolve(moduleDir, "..", "renderer"),
    ...(resourcesPath
      ? [path.join(resourcesPath, "app.asar", "dist", "renderer"), path.join(resourcesPath, "app", "dist", "renderer")]
      : [])
  ];
  return candidates.find((candidate) => existsSync(path.join(candidate, "pages", "home", "index.html"))) ?? candidates[0];
}

export function webManagementOpenUrl(url: string, authToken: string): string {
  return `${url}#${webAuthFragmentParam}=${encodeURIComponent(authToken)}`;
}

function isAllowedWebRequestHost(request: IncomingMessage, security: WebManagementSecurityContext): boolean {
  const hostname = requestHostname(request);
  return Boolean(hostname && isAllowedWebHostname(hostname, security));
}

const loopbackWebCorsHosts = new Set(["localhost", "127.0.0.1", "::1", "0:0:0:0:0:0:0:1"]);

function allowedWebCorsOrigin(request: IncomingMessage): string | undefined {
  const origin = readHeaderValue(request.headers.origin);
  return origin && isTrustedWebOrigin(origin) ? origin : undefined;
}

function parseWebOrigin(value: string): string | undefined {
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password ? url.origin : undefined;
  } catch {
    return undefined;
  }
}

// Loopback origins on any port are trusted so local tools work. A remote
// deployment names its browser-facing origins in LLMR_PUBLIC_BASE_URL and
// LLMR_WEB_ALLOWED_ORIGINS. The server's own address and port count only for
// the request check, which passes `security`; a same-origin page needs no CORS.
function isTrustedWebOrigin(value: string, security?: WebManagementSecurityContext): boolean {
  const origin = parseWebOrigin(value);
  if (!origin || value.replace(/\/$/, "") !== origin) {
    return false;
  }
  const url = new URL(origin);
  if (loopbackWebCorsHosts.has(normalizeHostname(url.hostname))) {
    return true;
  }
  const configured = [readEnvString("LLMR_PUBLIC_BASE_URL"), ...(readEnvString("LLMR_WEB_ALLOWED_ORIGINS") ?? "").split(",")];
  if (configured.some((item) => item && parseWebOrigin(item.trim()) === origin)) {
    return true;
  }
  return Boolean(
    security &&
    url.protocol === "http:" &&
    Number(url.port || 80) === security.port &&
    isAllowedWebHostname(url.hostname, security)
  );
}

// The token already stops a page that does not hold it. This also stops a page
// that does, when a browser sent the request from an origin nobody trusted.
// A client that sends neither header (curl, the CLI) is not a browser page.
function untrustedWebBrowserSource(request: IncomingMessage, security: WebManagementSecurityContext): string | undefined {
  const origin = readHeaderValue(request.headers.origin);
  const referer = readHeaderValue(request.headers.referer);
  const refererOrigin = referer ? parseWebOrigin(referer) : undefined;
  const untrusted = origin && !isTrustedWebOrigin(origin, security)
    ? origin
    : referer && !(refererOrigin && isTrustedWebOrigin(refererOrigin, security))
      ? referer
      : undefined;
  if (untrusted) {
    console.warn(`[web] Rejected a request from the untrusted browser source ${JSON.stringify(untrusted)}. Set LLMR_PUBLIC_BASE_URL or LLMR_WEB_ALLOWED_ORIGINS to trust it.`);
  }
  return untrusted;
}

function warnAboutUnusableWebOrigins(): void {
  for (const key of ["LLMR_PUBLIC_BASE_URL", "LLMR_WEB_ALLOWED_ORIGINS"]) {
    for (const item of (readEnvString(key) ?? "").split(",").map((value) => value.trim()).filter(Boolean)) {
      if (!parseWebOrigin(item)) {
        console.warn(`[web] Ignored ${key} entry ${JSON.stringify(item)}: it is not an http or https URL.`);
      }
    }
  }
}

function applyWebCorsHeaders(response: ServerResponse, origin: string): void {
  response.setHeader("Access-Control-Allow-Origin", origin);
  response.setHeader("Vary", "Origin");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type, x-llmr-web-auth");
  response.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
}

function isAllowedWebHostname(hostname: string, security: WebManagementSecurityContext): boolean {
  const normalized = normalizeHostname(hostname);
  return security.allowedHostnames.has(normalized) ||
    (security.allowIpLiteralHosts && Boolean(net.isIP(normalized)));
}

function requestHostname(request: IncomingMessage): string | undefined {
  const host = readHeaderValue(request.headers.host);
  if (!host) {
    return undefined;
  }
  try {
    return normalizeHostname(new URL(`http://${host}`).hostname);
  } catch {
    return undefined;
  }
}

function isJsonRequest(request: IncomingMessage): boolean {
  const contentType = readHeaderValue(request.headers["content-type"])?.toLowerCase() ?? "";
  return contentType.split(";")[0]?.trim() === "application/json";
}

function hasValidWebAuthToken(request: IncomingMessage, security: WebManagementSecurityContext): boolean {
  const token = readHeaderValue(request.headers[webAuthHeader]);
  return constantTimeEquals(token, security.authToken);
}

function constantTimeEquals(value: string | undefined, expected: string): boolean {
  if (!value) {
    return false;
  }
  const valueBuffer = Buffer.from(value);
  const expectedBuffer = Buffer.from(expected);
  return valueBuffer.length === expectedBuffer.length && timingSafeEqual(valueBuffer, expectedBuffer);
}

function readHeaderValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return readString(value[0]);
  }
  return readString(value);
}

function normalizeHostname(value: string): string {
  return value.trim().toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
}

function isWildcardBindHost(host: string): boolean {
  return host === "" || host === "0.0.0.0" || host === "::" || host === "::0";
}

function readRequestBody(request: IncomingMessage, maxBytes: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    request.on("data", (chunk: Buffer) => {
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        reject(new Error(`Request body exceeds ${maxBytes} bytes.`));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.once("end", () => resolve(Buffer.concat(chunks)));
    request.once("error", reject);
  });
}

async function listenWithFallback(server: Server, port: number, host: string): Promise<number> {
  let candidate = port;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    try {
      await listen(server, candidate, host);
      return candidate;
    } catch (error) {
      if (!isAddressInUseError(error) || candidate >= 65535) {
        throw error;
      }
      candidate += 1;
    }
  }
  throw new Error(`No available LLMR web management port found starting at ${port}.`);
}

function listen(server: Server, port: number, host: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const onError = (error: Error) => {
      server.off("listening", onListening);
      reject(error);
    };
    const onListening = () => {
      server.off("error", onError);
      resolve();
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(port, host);
  });
}

function closeServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
}

async function exportAppData(): Promise<AppDataExportResult> {
  const exportedAt = new Date().toISOString();
  const exportDir = defaultExportDir();
  mkdirSync(exportDir, { recursive: true });
  const file = path.join(exportDir, `llm-router-data-${fileSafeTimestamp(exportedAt)}.json`);
  await writeAppDataExport(file, exportedAt, { name: APP_NAME, platform: process.platform, version: packageJson.version });
  return {
    canceled: false,
    exportedAt,
    file
  };
}

function defaultExportDir(): string {
  const downloads = path.join(os.homedir(), "Downloads");
  return existsSync(downloads) ? downloads : CONFIGDIR;
}

function inspectPluginDirectory(directory: string): PluginDirectorySelection {
  const manifest = readFirstJson([
    path.join(directory, "plugin.json"),
    path.join(directory, "llmr-plugin.json"),
    path.join(directory, ".llmr-plugin", "plugin.json"),
    path.join(directory, ".codex-plugin", "plugin.json")
  ]);
  const packageJsonManifest = readFirstJson([path.join(directory, "package.json")]);
  const moduleValue =
    readString(manifest?.module) ||
    readString(manifest?.main) ||
    readString(manifest?.path) ||
    readString(readRecord(packageJsonManifest?.llmr)?.module) ||
    readString(readRecord(packageJsonManifest?.llmrPlugin)?.module) ||
    readString(packageJsonManifest?.main);
  const id =
    pluginIdValue(readString(manifest?.id) || readString(manifest?.key) || readString(packageJsonManifest?.name)) ||
    pluginIdValue(path.basename(directory)) ||
    "plugin";
  const name = readString(manifest?.name) || readString(packageJsonManifest?.displayName) || readString(packageJsonManifest?.name);
  const apps = readPluginApps(manifest, packageJsonManifest);
  const permissions = readPluginPermissions(manifest, packageJsonManifest);
  const surfaces = readPluginSurfaces(manifest, packageJsonManifest);
  return {
    ...(apps.length ? { apps } : {}),
    dependencies: readPluginDependencies(directory, manifest, packageJsonManifest),
    directory,
    id,
    modulePath: resolvePluginDirectoryModule(directory, moduleValue, Boolean(manifest || packageJsonManifest)),
    ...(name ? { name } : {}),
    ...(permissions ? { permissions } : {}),
    ...(surfaces ? { surfaces } : {})
  };
}

function readPluginPermissions(
  manifest: Record<string, unknown> | undefined,
  packageJsonManifest: Record<string, unknown> | undefined
): GatewayPluginPermission[] | undefined {
  const values = [
    manifest?.permissions,
    readRecord(manifest?.llmr)?.permissions,
    readRecord(manifest?.llmrPlugin)?.permissions,
    readRecord(packageJsonManifest?.llmr)?.permissions,
    readRecord(packageJsonManifest?.llmrPlugin)?.permissions
  ];
  const parsedValues = values.map(parsePluginPermissions).filter((value): value is GatewayPluginPermission[] => Boolean(value));
  return parsedValues.length > 0 ? [...new Set(parsedValues.flat())] : undefined;
}

function parsePluginPermissions(value: unknown): GatewayPluginPermission[] | undefined {
  if (value === undefined) {
    return undefined;
  }

  const permissions: GatewayPluginPermission[] = [];
  const seen = new Set<GatewayPluginPermission>();
  const add = (rawValue: unknown): void => {
    const permission = normalizePluginPermission(rawValue);
    if (!permission || seen.has(permission)) {
      return;
    }
    seen.add(permission);
    permissions.push(permission);
  };

  if (typeof value === "string") {
    add(value);
  } else if (Array.isArray(value)) {
    value.forEach(add);
  } else {
    const record = readRecord(value);
    if (!record) {
      return permissions;
    }
    for (const [key, enabled] of Object.entries(record)) {
      if (enabled === false) {
        continue;
      }
      if (isAllPluginPermissionsKey(key)) {
        GATEWAY_PLUGIN_PERMISSION_IDS.forEach(add);
      } else {
        add(key);
      }
    }
  }

  return permissions;
}

function readPluginSurfaces(
  manifest: Record<string, unknown> | undefined,
  packageJsonManifest: Record<string, unknown> | undefined
): PluginDirectorySelection["surfaces"] | undefined {
  const values = [
    manifest?.surfaces,
    manifest?.surface,
    readRecord(manifest?.llmr)?.surfaces,
    readRecord(manifest?.llmr)?.surface,
    readRecord(manifest?.llmrPlugin)?.surfaces,
    readRecord(manifest?.llmrPlugin)?.surface,
    readRecord(packageJsonManifest?.llmr)?.surfaces,
    readRecord(packageJsonManifest?.llmr)?.surface,
    readRecord(packageJsonManifest?.llmrPlugin)?.surfaces,
    readRecord(packageJsonManifest?.llmrPlugin)?.surface
  ];
  const parsedValues = values.map(parsePluginSurfaces).filter((value): value is PluginDirectorySelection["surfaces"] => Boolean(value));
  return parsedValues.length > 0 ? Object.assign({}, ...parsedValues) as PluginDirectorySelection["surfaces"] : undefined;
}

function parsePluginSurfaces(value: unknown): PluginDirectorySelection["surfaces"] | undefined {
  if (value === undefined) {
    return undefined;
  }

  const surfaces: PluginDirectorySelection["surfaces"] = {};
  const setSurface = (rawValue: unknown, enabled = true): boolean => {
    const surface = normalizePluginSurface(rawValue);
    if (!surface) {
      return false;
    }
    surfaces[surface] = enabled;
    return true;
  };

  if (typeof value === "string") {
    if (isAllPluginSurfacesKey(value)) {
      GATEWAY_PLUGIN_SURFACE_IDS.forEach((surface) => {
        surfaces[surface] = true;
      });
      return surfaces;
    }
    if (!setSurface(value)) {
      return undefined;
    }
    GATEWAY_PLUGIN_SURFACE_IDS.forEach((surface) => {
      surfaces[surface] ??= false;
    });
  } else if (Array.isArray(value)) {
    let matched = false;
    for (const item of value) {
      if (typeof item === "string" && isAllPluginSurfacesKey(item)) {
        GATEWAY_PLUGIN_SURFACE_IDS.forEach((surface) => {
          surfaces[surface] = true;
        });
        matched = true;
      } else {
        matched = setSurface(item) || matched;
      }
    }
    if (!matched) {
      return undefined;
    }
    GATEWAY_PLUGIN_SURFACE_IDS.forEach((surface) => {
      surfaces[surface] ??= false;
    });
  } else {
    const record = readRecord(value);
    if (!record) {
      return undefined;
    }
    for (const [key, enabled] of Object.entries(record)) {
      if (isAllPluginSurfacesKey(key)) {
        GATEWAY_PLUGIN_SURFACE_IDS.forEach((surface) => {
          surfaces[surface] = enabled !== false;
        });
      } else {
        setSurface(key, enabled !== false);
      }
    }
  }

  return Object.keys(surfaces).length > 0 ? surfaces : undefined;
}

function normalizePluginPermission(value: unknown): GatewayPluginPermission | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const normalized = value.trim().toLowerCase().replace(/[\s_]+/g, "-");
  const mapped = pluginPermissionAlias(normalized);
  return gatewayPluginPermissionIdSet.has(mapped) ? mapped as GatewayPluginPermission : undefined;
}

function normalizePluginSurface(value: unknown): GatewayPluginSurface | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const normalized = value.trim().toLowerCase().replace(/[\s_]+/g, "-");
  const mapped = pluginSurfaceAlias(normalized);
  return gatewayPluginSurfaceIdSet.has(mapped) ? mapped as GatewayPluginSurface : undefined;
}

function pluginSurfaceAlias(value: string): string {
  switch (value) {
    case "app":
    case "browser-app":
    case "browser-apps":
    case "ui":
      return "apps";
    case "gateway-route":
    case "route":
    case "routes":
    case "gateway-routes":
    case "proxy-route":
    case "proxy":
    case "proxy-routes":
    case "http-backend":
    case "http-backends":
    case "backend":
    case "backends":
    case "core-gateway":
    case "core-gateway-config":
    case "fusion-profile":
    case "fusion-profiles":
    case "virtual-model":
    case "virtual-models":
    case "virtual-model-profile":
    case "virtual-model-profiles":
    case "request":
    case "requests":
      return "gateway";
    case "core-provider-plugin":
    case "provider-plugin":
    case "provider-plugins":
    case "provider-account":
    case "provider-account-connector":
    case "provider-account-connectors":
    case "providers":
      return "provider";
    default:
      return value;
  }
}

function pluginPermissionAlias(value: string): string {
  switch (value) {
    case "code":
    case "execute-code":
    case "trusted":
    case "trusted-code":
      return "trusted-code";
    case "app":
    case "browser-app":
    case "browser-apps":
      return "apps";
    case "gateway-route":
    case "route":
    case "routes":
      return "gateway-routes";
    case "gateway-request-transform":
    case "gateway-request-transforms":
    case "request-transform":
    case "request-transforms":
      return "gateway-request-transforms";
    case "proxy":
    case "proxy-route":
      return "proxy-routes";
    case "backend":
    case "backends":
    case "http-backend":
      return "http-backends";
    case "provider-account":
    case "provider-account-connector":
      return "provider-account-connectors";
    case "core-gateway":
      return "core-gateway-config";
    case "provider-plugin":
    case "provider-plugins":
    case "core-provider-plugin":
      return "core-provider-plugins";
    case "fusion-profile":
    case "fusion-profiles":
    case "virtual-model":
    case "virtual-models":
    case "virtual-model-profile":
      return "virtual-model-profiles";
    case "sqlite":
    case "data-store":
    case "store":
      return "sqlite-store";
    case "launcher":
    case "mac-launcher":
      return "system-launcher";
    default:
      return value;
  }
}

function isAllPluginPermissionsKey(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  return normalized === "*" || normalized === "all";
}

function isAllPluginSurfacesKey(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  return normalized === "*" || normalized === "all";
}

function readPluginApps(
  manifest: Record<string, unknown> | undefined,
  packageJsonManifest: Record<string, unknown> | undefined
): GatewayPluginAppConfig[] {
  const values = [
    manifest?.apps,
    readRecord(manifest?.llmr)?.apps,
    readRecord(manifest?.llmrPlugin)?.apps,
    readRecord(packageJsonManifest?.llmr)?.apps,
    readRecord(packageJsonManifest?.llmrPlugin)?.apps
  ];
  const apps = values.flatMap(parsePluginApps);
  const byId = new Map<string, GatewayPluginAppConfig>();
  for (const app of apps) {
    const key = app.id || `${app.name}:${app.url}`;
    if (!byId.has(key)) {
      byId.set(key, app);
    }
  }
  return [...byId.values()];
}

function parsePluginApps(value: unknown): GatewayPluginAppConfig[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map(parsePluginAppItem).filter((item): item is GatewayPluginAppConfig => Boolean(item));
}

function parsePluginAppItem(value: unknown): GatewayPluginAppConfig | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }

  const record = value as Record<string, unknown>;
  const name = readString(record.name) || readString(record.title);
  const url = normalizePluginAppUrl(readString(record.url) || readString(record.href) || readString(record.target));
  if (!name || !url) {
    return undefined;
  }
  const id = pluginIdValue(readString(record.id) || name);
  const description = readString(record.description);
  const icon = readString(record.icon);
  return {
    ...(description ? { description } : {}),
    ...(icon ? { icon } : {}),
    ...(id ? { id } : {}),
    name,
    url
  };
}

function normalizePluginAppUrl(value: string | undefined): string {
  const trimmed = value?.trim() || "";
  if (!trimmed) {
    return "";
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return new URL(trimmed).toString();
  }
  if (trimmed.startsWith("//")) {
    throw new Error("Plugin app URL cannot be protocol-relative.");
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    throw new Error("Plugin app URL must be an http(s) URL or an LLMR gateway path.");
  }
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}

function readPluginDependencies(
  directory: string,
  manifest: Record<string, unknown> | undefined,
  packageJsonManifest: Record<string, unknown> | undefined
): PluginDependency[] {
  const values = [
    manifest?.dependencies,
    manifest?.pluginDependencies,
    readRecord(manifest?.llmr)?.dependencies,
    readRecord(manifest?.llmrPlugin)?.dependencies,
    readRecord(packageJsonManifest?.llmr)?.dependencies,
    readRecord(packageJsonManifest?.llmrPlugin)?.dependencies
  ];
  const dependencies = values.flatMap((value) => parsePluginDependencies(value, directory));
  const byId = new Map<string, PluginDependency>();
  for (const dependency of dependencies) {
    if (dependency.id && !byId.has(dependency.id)) {
      byId.set(dependency.id, dependency);
    }
  }
  return [...byId.values()];
}

function parsePluginDependencies(value: unknown, directory: string): PluginDependency[] {
  if (Array.isArray(value)) {
    return value.map((item) => parsePluginDependencyItem(item, directory)).filter((item): item is PluginDependency => Boolean(item));
  }
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return Object.entries(value as Record<string, unknown>)
      .map(([id, item]) => parsePluginDependencyEntry(id, item, directory))
      .filter((item): item is PluginDependency => Boolean(item));
  }
  return [];
}

function parsePluginDependencyEntry(idValue: string, value: unknown, directory: string): PluginDependency | undefined {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return parsePluginDependencyItem({ id: idValue, ...(value as Record<string, unknown>) }, directory);
  }

  const id = pluginIdValue(idValue);
  if (!id) {
    return undefined;
  }
  const specifier = readString(value);
  const modulePath = specifier && looksLikeDependencyModulePath(specifier) ? resolveDependencyModulePath(directory, specifier) : undefined;
  return {
    id,
    ...(modulePath ? { modulePath } : {})
  };
}

function parsePluginDependencyItem(value: unknown, directory: string): PluginDependency | undefined {
  if (typeof value === "string") {
    const id = pluginIdValue(value);
    return id ? { id } : undefined;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }

  const record = value as Record<string, unknown>;
  const id = pluginIdValue(readString(record.id) || readString(record.key) || readString(record.name));
  if (!id) {
    return undefined;
  }
  const moduleValue = readString(record.module) || readString(record.path) || readString(record.modulePath);
  const modulePath = moduleValue ? resolveDependencyModulePath(directory, moduleValue) : undefined;
  const name = readString(record.name);
  return {
    id,
    ...(modulePath ? { modulePath } : {}),
    ...(name ? { name } : {})
  };
}

function resolveDependencyModulePath(directory: string, value: string): string {
  if (value === "~" || value.startsWith("~/")) {
    return path.join(os.homedir(), value.slice(2));
  }
  return path.isAbsolute(value) ? value : path.join(directory, value);
}

function looksLikeDependencyModulePath(value: string): boolean {
  return value.startsWith(".") || value.startsWith("/") || value.startsWith("~");
}

function resolvePluginDirectoryModule(directory: string, moduleValue: string | undefined, hasManifest = false): string {
  if (moduleValue) {
    return path.isAbsolute(moduleValue) ? moduleValue : path.join(directory, moduleValue);
  }
  if (hasManifest) {
    return "";
  }

  for (const filename of ["index.cjs", "index.mjs", "index.js", "plugin.cjs", "plugin.mjs", "plugin.js"]) {
    const candidate = path.join(directory, filename);
    if (isFile(candidate)) {
      return candidate;
    }
  }

  return "";
}

function readFirstJson(files: string[]): Record<string, unknown> | undefined {
  for (const file of files) {
    if (!isFile(file)) {
      continue;
    }
    try {
      const parsed = JSON.parse(readFileSync(file, "utf8")) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Ignore invalid plugin metadata and fall back to directory inference.
    }
  }
  return undefined;
}

function readRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function firstConfiguredBrowserAppUrl(config: AppConfig): string | undefined {
  for (const plugin of config.plugins) {
    if (plugin.enabled === false) {
      continue;
    }
    const app = configuredBrowserAppsForPlugin(plugin.id, plugin.apps)?.find((candidate) => readString(candidate.url));
    if (app?.url) {
      return resolveGatewayBrowserAppUrl(config, app.url);
    }
  }
  return undefined;
}

function configuredBrowserAppsForPlugin(_pluginId: string, apps: GatewayPluginAppConfig[] | undefined): GatewayPluginAppConfig[] {
  if (apps?.length) {
    return apps;
  }
  return [];
}

function resolveGatewayBrowserAppUrl(config: AppConfig, url: string): string {
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed) || trimmed === "about:blank") {
    return trimmed;
  }
  const path = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  const host = normalizeGatewayBrowserAppHost(config.gateway?.host || config.HOST || "127.0.0.1");
  const port = config.gateway?.port || config.PORT || 3456;
  return `http://${host}:${port}${path}`;
}

function normalizeGatewayBrowserAppHost(host: string): string {
  if (!host || host === "0.0.0.0") return "127.0.0.1";
  if (host === "::" || host === "[::]") return "[::1]";
  return host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;
}

async function revealFile(file: string): Promise<void> {
  if (process.platform === "darwin") {
    await execDetached("/usr/bin/open", ["-R", file]);
    return;
  }
  if (process.platform === "win32") {
    await execDetached("explorer.exe", ["/select,", file]);
    return;
  }
  await execDetached("xdg-open", [path.dirname(file)]);
}

export function openSystemExternal(target: string): Promise<void> {
  const url = normalizeExternalTarget(target);
  if (!url) {
    return Promise.resolve();
  }
  if (process.platform === "darwin") {
    return execDetached("/usr/bin/open", [url]);
  }
  if (process.platform === "win32") {
    return execDetached("rundll32.exe", ["url.dll,FileProtocolHandler", url]);
  }
  return execDetached("xdg-open", [url]);
}

export function normalizeExternalHttpTarget(target: unknown): string | undefined {
  const url = normalizeExternalTarget(target);
  if (!url?.startsWith("http://") && !url?.startsWith("https://")) {
    return undefined;
  }
  return url;
}

function normalizeExternalTarget(target: unknown): string | undefined {
  const trimmed = typeof target === "string" ? target.trim() : "";
  if (!trimmed || trimmed === "about:blank") {
    return undefined;
  }
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error("External URL must be a valid absolute URL.");
  }
  if (url.protocol === "http:" || url.protocol === "https:") {
    return url.toString();
  }
  if (url.protocol === `${appDeepLinkProtocol}:` && url.hostname.toLowerCase() === "plugin") {
    return url.toString();
  }
  throw new Error("Only http, https, and LLMR plugin URLs can be opened.");
}

function execDetached(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      detached: true,
      env: withoutLlmrSecretEnv(),
      stdio: "ignore",
      windowsHide: true
    });
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
}

function contentTypeForFile(file: string): string {
  switch (path.extname(file).toLowerCase()) {
    case ".css":
      return "text/css; charset=utf-8";
    case ".gif":
      return "image/gif";
    case ".html":
      return "text/html; charset=utf-8";
    case ".ico":
      return "image/x-icon";
    case ".js":
      return "text/javascript; charset=utf-8";
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".png":
      return "image/png";
    case ".svg":
      return "image/svg+xml";
    case ".webp":
      return "image/webp";
    default:
      return "application/octet-stream";
  }
}

function readRequiredString(value: unknown, message: string): string {
  const text = readString(value);
  if (!text) {
    throw new Error(message);
  }
  return text;
}

function readString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function readEnvString(key: string): string | undefined {
  return readString(process.env[key]);
}

function readEnvPort(key: string): number | undefined {
  const value = Number(process.env[key]);
  return Number.isInteger(value) && value > 0 && value < 65536 ? value : undefined;
}

function pluginIdValue(value: string | undefined): string {
  return value?.toLowerCase().replace(/^@/, "").replace(/[^a-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "";
}

function isFile(file: string): boolean {
  try {
    return existsSync(file) && statSync(file).isFile();
  } catch {
    return false;
  }
}

function fileSafeTimestamp(value: string): string {
  return value.replace(/[:.]/g, "-");
}

function formatListenHost(host: string): string {
  return host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;
}

function isAddressInUseError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: unknown }).code === "EADDRINUSE";
}

function formatError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
