import { contextBridge, ipcRenderer, webFrame, webUtils } from "electron";
import { formatErrorMessage } from "@llmr/core/contracts/error-message";
import { IPC_CHANNELS } from "@llmr/core/contracts/ipc-channels";
import type {
  AgentAnalysisFilter,
  AgentAnalysisSnapshot,
  AgentAnalysisTracePayloadFullResult,
  AgentAnalysisTracePayloadRequest,
  AppConfig,
  AppCaptureElementPngRequest,
  AppCaptureElementPngResult,
  AppDataExportResult,
  AppInfo,
  AppImageExportTargetRequest,
  AppImageExportTargetResult,
  AppRenderHtmlPngRequest,
  AppRenderHtmlPngResult,
  AppSaveConfigOptions,
  AppSaveResult,
  AppUpdateStatus,
  AppsGatewayActivity,
  AppsGatewayActivityRequest,
  AppsGatewayAdminKeyRequest,
  AppsGatewayAdminRequest,
  AppsGatewayAdminResult,
  AppsGatewayAudit,
  AppsGatewayAuditRequest,
  AppsGatewayCap,
  AppsGatewayCapCreateRequest,
  AppsGatewayCapDeleteRequest,
  AppsGatewayIdentity,
  AppsGatewayIdentityRequest,
  AppsGatewayOnQuitRequest,
  AppsGatewayPeople,
  AppsGatewayProcess,
  AppsGatewayProcessRequest,
  AppsGatewayProcessView,
  AppsGatewayRemoval,
  AppsGatewayServed,
  AppsGatewaySignOutRequest,
  AppsGatewaySpend,
  AppsGatewaySpendRequest,
  AppsGatewayStatus,
  AppsGatewayStatusRequest,
  ApiKeyConfig,
  BotGatewayQrLoginCancelRequest,
  BotGatewayQrLoginCancelResult,
  BotGatewayQrLoginStartRequest,
  BotGatewayQrLoginStartResult,
  BotGatewayQrLoginWaitRequest,
  BotGatewayQrLoginWaitResult,
  BotGatewayQrWindowCloseRequest,
  BotGatewayQrWindowCloseResult,
  BotGatewayQrWindowOpenRequest,
  BotGatewayQrWindowOpenResult,
  BotHandoffScanTarget,
  ChromeLoginImportJob,
  ChromeLoginImportRequest,
  ClaudeAppGatewayApplyResult,
  ClaudeAppsGatewayLoginCancelRequest,
  ClaudeAppsGatewayLoginCancelResult,
  ClaudeAppsGatewayLoginStartRequest,
  ClaudeAppsGatewayLoginStartResult,
  ClaudeAppsGatewayLoginWaitRequest,
  ClaudeAppsGatewayLoginWaitResult,
  ClaudeAppsGatewaySignOutRequest,
  ClaudeAppsGatewaySignOutResult,
  GatewayMcpToolInfo,
  GatewayProviderConnectivityCheckReport,
  GatewayProviderConnectivityCheckRequest,
  GatewayProviderProbeCandidateResult,
  GatewayProviderProbeCandidatesRequest,
  GatewayProviderProbeRequest,
  GatewayProviderProbeResult,
  GatewayStatus,
  GlobalProfileRecoveryResult,
  ManagedAppsGateway,
  OwnedAppsGatewayDraft,
  OwnedAppsGatewayDraftCheck,
  LocalAgentProviderCandidate,
  LocalAgentProviderImportRequest,
  LocalAgentProviderImportResult,
  LocalAgentProviderProbeRequest,
  LocalAgentProviderProbeResult,
  OpenRouterProviderCatalogRequest,
  OpenRouterProviderCatalogResult,
  PluginDirectorySelection,
  PluginMarketplaceEntry,
  ProfileOpenCommandResult,
  ProfileOpenRequest,
  ProfileOpenResult,
  ProfileRuntimeStatus,
  ProfileStopResult,
  ProviderAccountResetRequest,
  ProviderAccountResetResult,
  ProviderAccountSnapshotRequestOptions,
  ProviderAccountTestRequest,
  ProviderAccountTestResult,
  ProviderIconDetectionRequest,
  ProviderIconDetectionResult,
  ProviderAccountSnapshot,
  ProviderCatalogModelsRequest,
  ProviderCatalogModelsResult,
  ProviderDeepLinkRequest,
  ProviderManifestFetchRequest,
  ProviderManifestFetchResult,
  ProfileApplyResult,
  ProxyCertificateInstallResult,
  ProxyCertificateStatus,
  ProxyNetworkSnapshot,
  ProxyStatus,
  RequestLogDetailRequest,
  RequestLogBodyChunk,
  RequestLogBodyChunkRequest,
  RequestLogEntry,
  RequestLogListFilter,
  RequestLogPage,
  RouteScriptTestRequest,
  RouteScriptTestResult,
  RouteScriptValidationRequest,
  RouteScriptValidationResult,
  UsageStatsFilter,
  UsageStatsRange,
  UsageStatsResetResult,
  UsageStatsSnapshot
} from "@llmr/core/contracts/app";
import type { ProviderPreset } from "@llmr/core/providers/presets/types";
import type { RouteDiagnostic } from "@llmr/core/routing/contracts";

function invoke(channel: string, ...args: unknown[]): Promise<unknown> {
  return ipcRenderer.invoke(channel, ...args).catch((error) => {
    throw cleanIpcError(error);
  });
}

function cleanIpcError(error: unknown): Error {
  const cleaned = new Error(formatErrorMessage(error));
  if (error instanceof Error && error.stack) {
    cleaned.stack = error.stack.replace(error.message, cleaned.message);
  }
  return cleaned;
}

function publishZoomFactor(): void {
  document.documentElement?.style.setProperty("--llmr-zoom", String(webFrame.getZoomFactor()));
}

// A zoom change resizes the CSS viewport, so "resize" also reports it.
window.addEventListener("DOMContentLoaded", publishZoomFactor);
window.addEventListener("resize", publishZoomFactor);

contextBridge.exposeInMainWorld("llmr", {
  addAppsGateway: (draft: { name: string; url: string }) => invoke(IPC_CHANNELS.appAddAppsGateway, draft) as Promise<ManagedAppsGateway[]>,
  applyClaudeAppGateway: (config?: AppConfig) => invoke(IPC_CHANNELS.appApplyClaudeAppGateway, config) as Promise<ClaudeAppGatewayApplyResult>,
  applyProfile: () => invoke(IPC_CHANNELS.appApplyProfile) as Promise<ProfileApplyResult>,
  cancelBotGatewayQrLogin: (request: BotGatewayQrLoginCancelRequest) => invoke(IPC_CHANNELS.appBotGatewayQrLoginCancel, request) as Promise<BotGatewayQrLoginCancelResult>,
  cancelClaudeAppsGatewayLogin: (request: ClaudeAppsGatewayLoginCancelRequest) => invoke(IPC_CHANNELS.appClaudeAppsGatewayLoginCancel, request) as Promise<ClaudeAppsGatewayLoginCancelResult>,
  captureElementPng: (request: AppCaptureElementPngRequest) => invoke(IPC_CHANNELS.appCaptureElementPng, request) as Promise<AppCaptureElementPngResult>,
  checkOwnedAppsGatewayDraft: (draft: OwnedAppsGatewayDraft) => invoke(IPC_CHANNELS.appCheckOwnedAppsGatewayDraft, draft) as Promise<OwnedAppsGatewayDraftCheck>,
  checkProviderConnectivity: (request: GatewayProviderConnectivityCheckRequest) => invoke(IPC_CHANNELS.appCheckProviderConnectivity, request) as Promise<GatewayProviderConnectivityCheckReport>,
  clearAppsGatewayAdminKey: (gatewayId: string) => invoke(IPC_CHANNELS.appClearAppsGatewayAdminKey, gatewayId) as Promise<ManagedAppsGateway[]>,
  closeBotGatewayQrWindow: (request: BotGatewayQrWindowCloseRequest) => invoke(IPC_CHANNELS.appBotGatewayQrWindowClose, request) as Promise<BotGatewayQrWindowCloseResult>,
  clearProxyNetworkCaptures: () => invoke(IPC_CHANNELS.appClearProxyNetworkCaptures) as Promise<ProxyNetworkSnapshot>,
  closeTray: () => invoke(IPC_CHANNELS.appCloseTray) as Promise<void>,
  createAppsGatewayCap: (request: AppsGatewayCapCreateRequest) => invoke(IPC_CHANNELS.appCreateAppsGatewayCap, request) as Promise<AppsGatewayAdminResult<AppsGatewayCap>>,
  createOwnedAppsGateway: (draft: OwnedAppsGatewayDraft) => invoke(IPC_CHANNELS.appCreateOwnedAppsGateway, draft) as Promise<AppsGatewayRemoval>,
  deleteAppsGatewayCap: (request: AppsGatewayCapDeleteRequest) => invoke(IPC_CHANNELS.appDeleteAppsGatewayCap, request) as Promise<AppsGatewayAdminResult<{ deleted: true }>>,
  detectProviderIcon: (request: ProviderIconDetectionRequest) => invoke(IPC_CHANNELS.appDetectProviderIcon, request) as Promise<ProviderIconDetectionResult>,
  exportData: () => invoke(IPC_CHANNELS.appExportData) as Promise<AppDataExportResult>,
  fetchProviderManifest: (request: ProviderManifestFetchRequest) => invoke(IPC_CHANNELS.appFetchProviderManifest, request) as Promise<ProviderManifestFetchResult>,
  getAgentAnalysis: (filter?: AgentAnalysisFilter) => invoke(IPC_CHANNELS.appGetAgentAnalysis, filter) as Promise<AgentAnalysisSnapshot>,
  getAgentTracePayload: (request: AgentAnalysisTracePayloadRequest) => invoke(IPC_CHANNELS.appGetAgentTracePayload, request) as Promise<AgentAnalysisTracePayloadFullResult>,
  getAppInfo: () => invoke(IPC_CHANNELS.appGetInfo) as Promise<AppInfo>,
  getAppsGatewayActivity: (request: AppsGatewayActivityRequest) => invoke(IPC_CHANNELS.appGetAppsGatewayActivity, request) as Promise<AppsGatewayActivity>,
  getAppsGatewayAudit: (request: AppsGatewayAuditRequest) => invoke(IPC_CHANNELS.appGetAppsGatewayAudit, request) as Promise<AppsGatewayAdminResult<AppsGatewayAudit>>,
  getAppsGatewayCaps: (request: AppsGatewayAdminRequest) => invoke(IPC_CHANNELS.appGetAppsGatewayCaps, request) as Promise<AppsGatewayAdminResult<{ caps: AppsGatewayCap[]; more: boolean }>>,
  getAppsGatewayIdentity: (request: AppsGatewayIdentityRequest) => invoke(IPC_CHANNELS.appGetAppsGatewayIdentity, request) as Promise<AppsGatewayIdentity>,
  getAppsGatewayPeople: (request: AppsGatewaySpendRequest) => invoke(IPC_CHANNELS.appGetAppsGatewayPeople, request) as Promise<AppsGatewayAdminResult<AppsGatewayPeople>>,
  getAppsGatewayProcess: (request: AppsGatewayProcessRequest) => invoke(IPC_CHANNELS.appGetAppsGatewayProcess, request) as Promise<AppsGatewayProcessView>,
  getAppsGatewayServed: (request: AppsGatewayAdminRequest) => invoke(IPC_CHANNELS.appGetAppsGatewayServed, request) as Promise<AppsGatewayServed>,
  getAppsGatewaySpend: (request: AppsGatewaySpendRequest) => invoke(IPC_CHANNELS.appGetAppsGatewaySpend, request) as Promise<AppsGatewayAdminResult<AppsGatewaySpend>>,
  getAppsGatewayStatus: (request: AppsGatewayStatusRequest) => invoke(IPC_CHANNELS.appGetAppsGatewayStatus, request) as Promise<AppsGatewayStatus>,
  getConfig: () => invoke(IPC_CHANNELS.appGetConfig) as Promise<AppConfig>,
  getFilePath: (file: File) => webUtils.getPathForFile(file),
  getGatewayStatus: () => invoke(IPC_CHANNELS.appGetGatewayStatus) as Promise<GatewayStatus>,
  getLocalAgentProviderCandidates: () => invoke(IPC_CHANNELS.appGetLocalAgentProviderCandidates) as Promise<LocalAgentProviderCandidate[]>,
  getOnboardingFinished: () => invoke(IPC_CHANNELS.appGetOnboardingFinished) as Promise<boolean>,
  getPendingProviderDeepLinks: () => invoke(IPC_CHANNELS.appGetPendingProviderDeepLinks) as Promise<ProviderDeepLinkRequest[]>,
  getProfileOpenCommand: (request: ProfileOpenRequest) => invoke(IPC_CHANNELS.appGetProfileOpenCommand, request) as Promise<ProfileOpenCommandResult>,
  getProfileRuntimeStatus: () => invoke(IPC_CHANNELS.appGetProfileRuntimeStatus) as Promise<ProfileRuntimeStatus>,
  getProviderAccountSnapshots: (provider?: string, options?: ProviderAccountSnapshotRequestOptions) => invoke(IPC_CHANNELS.appGetProviderAccountSnapshots, provider, options) as Promise<ProviderAccountSnapshot[]>,
  getProviderCatalogModels: (request: ProviderCatalogModelsRequest) => invoke(IPC_CHANNELS.appGetProviderCatalogModels, request) as Promise<ProviderCatalogModelsResult>,
  getOpenRouterProviderCatalog: (request: OpenRouterProviderCatalogRequest) => invoke(IPC_CHANNELS.appGetOpenRouterProviderCatalog, request) as Promise<OpenRouterProviderCatalogResult>,
  getProviderPresets: () => invoke(IPC_CHANNELS.appGetProviderPresets) as Promise<ProviderPreset[]>,
  getPluginMarketplace: () => invoke(IPC_CHANNELS.appGetPluginMarketplace) as Promise<PluginMarketplaceEntry[]>,
  getProxyCertificateStatus: () => invoke(IPC_CHANNELS.appGetProxyCertificateStatus) as Promise<ProxyCertificateStatus>,
  getProxyNetworkCaptures: () => invoke(IPC_CHANNELS.appGetProxyNetworkCaptures) as Promise<ProxyNetworkSnapshot>,
  getProxyStatus: () => invoke(IPC_CHANNELS.appGetProxyStatus) as Promise<ProxyStatus>,
  getRequestLogDetail: (request: RequestLogDetailRequest) => invoke(IPC_CHANNELS.appGetRequestLogDetail, request) as Promise<RequestLogEntry | undefined>,
  getRequestLogBodyChunk: (request: RequestLogBodyChunkRequest) => invoke(IPC_CHANNELS.appGetRequestLogBodyChunk, request) as Promise<RequestLogBodyChunk | undefined>,
  getRequestLogs: (filter?: RequestLogListFilter) => invoke(IPC_CHANNELS.appGetRequestLogs, filter) as Promise<RequestLogPage>,
  getUpdateStatus: () => invoke(IPC_CHANNELS.appGetUpdateStatus) as Promise<AppUpdateStatus>,
  getUsageStats: (range?: UsageStatsRange, filter?: UsageStatsFilter) => invoke(IPC_CHANNELS.appGetUsageStats, range, filter) as Promise<UsageStatsSnapshot>,
  installProxyCertificate: () => invoke(IPC_CHANNELS.appInstallProxyCertificate) as Promise<ProxyCertificateInstallResult>,
  importLocalAgentProvider: (request: LocalAgentProviderImportRequest) => invoke(IPC_CHANNELS.appImportLocalAgentProvider, request) as Promise<LocalAgentProviderImportResult>,
  listMcpServerTools: (serverName: string) => invoke(IPC_CHANNELS.appListMcpServerTools, serverName) as Promise<GatewayMcpToolInfo[]>,
  getChromeLoginImport: (id: string) => invoke(IPC_CHANNELS.appGetChromeLoginImport, id) as Promise<ChromeLoginImportJob | undefined>,
  openBuiltInBrowser: (url?: string) => invoke(IPC_CHANNELS.appOpenBuiltInBrowser, url) as Promise<void>,
  openBotGatewayQrWindow: (request: BotGatewayQrWindowOpenRequest) => invoke(IPC_CHANNELS.appBotGatewayQrWindowOpen, request) as Promise<BotGatewayQrWindowOpenResult>,
  openExternal: (url: string) => invoke(IPC_CHANNELS.appOpenExternal, url) as Promise<void>,
  openPluginApp: (pluginId: string, appId?: string) => invoke(IPC_CHANNELS.appOpenPluginApp, pluginId, appId) as Promise<void>,
  openProfile: (request: ProfileOpenRequest) => invoke(IPC_CHANNELS.appOpenProfile, request) as Promise<ProfileOpenResult>,
  openProfileInTerminal: (request: ProfileOpenRequest) => invoke(IPC_CHANNELS.appOpenProfileInTerminal, request) as Promise<ProfileOpenResult>,
  prepareImageExportTarget: (request: AppImageExportTargetRequest) => invoke(IPC_CHANNELS.appPrepareImageExportTarget, request) as Promise<AppImageExportTargetResult>,
  probeLocalAgentProvider: (request: LocalAgentProviderProbeRequest) => invoke(IPC_CHANNELS.appProbeLocalAgentProvider, request) as Promise<LocalAgentProviderProbeResult>,
  probeProviderCandidates: (request: GatewayProviderProbeCandidatesRequest) => invoke(IPC_CHANNELS.appProbeProviderCandidates, request) as Promise<GatewayProviderProbeCandidateResult | undefined>,
  probeProvider: (request: GatewayProviderProbeRequest) => invoke(IPC_CHANNELS.appProbeProvider, request) as Promise<GatewayProviderProbeResult>,
  quitApp: () => invoke(IPC_CHANNELS.appQuit) as Promise<void>,
  recoverGlobalProfile: (profileId: string) => invoke(IPC_CHANNELS.appRecoverGlobalProfile, profileId) as Promise<GlobalProfileRecoveryResult>,
  removeAppsGateway: (id: string) => invoke(IPC_CHANNELS.appRemoveAppsGateway, id) as Promise<ManagedAppsGateway[]>,
  removeOwnedAppsGateway: (request: AppsGatewayAdminRequest) => invoke(IPC_CHANNELS.appRemoveOwnedAppsGateway, request) as Promise<AppsGatewayRemoval>,
  revealProxyCertificate: () => invoke(IPC_CHANNELS.appRevealProxyCertificate) as Promise<void>,
  renderHtmlPng: (request: AppRenderHtmlPngRequest) => invoke(IPC_CHANNELS.appRenderHtmlPng, request) as Promise<AppRenderHtmlPngResult>,
  resetCodexRateLimitCredit: (request: ProviderAccountResetRequest) => invoke(IPC_CHANNELS.appResetCodexRateLimitCredit, request) as Promise<ProviderAccountResetResult>,
  resetOverviewStatistics: () => invoke(IPC_CHANNELS.appResetOverviewStatistics) as Promise<UsageStatsResetResult>,
  restartGateway: () => invoke(IPC_CHANNELS.appRestartGateway) as Promise<GatewayStatus>,
  restartProxy: () => invoke(IPC_CHANNELS.appRestartProxy) as Promise<ProxyStatus>,
  routeDiagnostics: (config: AppConfig) => invoke(IPC_CHANNELS.appRouteDiagnostics, config) as Promise<RouteDiagnostic[]>,
  saveApiKeys: (apiKeys: ApiKeyConfig[], base: ApiKeyConfig[]) => invoke(IPC_CHANNELS.appSaveApiKeys, apiKeys, base) as Promise<AppSaveResult>,
  saveConfig: (config: AppConfig, options?: AppSaveConfigOptions) => invoke(IPC_CHANNELS.appSaveConfig, config, options) as Promise<AppSaveResult>,
  selectPluginDirectory: () => invoke(IPC_CHANNELS.appSelectPluginDirectory) as Promise<PluginDirectorySelection | undefined>,
  setAppsGatewayAdminKey: (request: AppsGatewayAdminKeyRequest) => invoke(IPC_CHANNELS.appSetAppsGatewayAdminKey, request) as Promise<ManagedAppsGateway[]>,
  setAppsGatewayOnQuit: (request: AppsGatewayOnQuitRequest) => invoke(IPC_CHANNELS.appSetAppsGatewayOnQuit, request) as Promise<ManagedAppsGateway[]>,
  setOnboardingFinished: () => invoke(IPC_CHANNELS.appSetOnboardingFinished) as Promise<boolean>,
  setProxyNetworkCaptureEnabled: (enabled: boolean) => invoke(IPC_CHANNELS.appSetProxyNetworkCaptureEnabled, enabled) as Promise<ProxyNetworkSnapshot>,
  setThemePreference: (theme: AppConfig["theme"]) => invoke(IPC_CHANNELS.appSetThemePreference, theme) as Promise<AppConfig["theme"]>,
  setTrayDetailOpen: (open: boolean, provider?: string) => invoke(IPC_CHANNELS.appSetTrayDetailOpen, open, provider) as Promise<void>,
  showMainWindow: () => invoke(IPC_CHANNELS.appShowMainWindow) as Promise<void>,
  signOutAppsGateway: (request: AppsGatewaySignOutRequest) => invoke(IPC_CHANNELS.appSignOutAppsGateway, request) as Promise<ClaudeAppsGatewaySignOutResult>,
  signOutClaudeAppsGateway: (request: ClaudeAppsGatewaySignOutRequest) => invoke(IPC_CHANNELS.appClaudeAppsGatewaySignOut, request) as Promise<ClaudeAppsGatewaySignOutResult>,
  startAppsGateway: (request: AppsGatewayAdminRequest) => invoke(IPC_CHANNELS.appStartAppsGateway, request) as Promise<AppsGatewayProcess>,
  startChromeLoginImport: (request: ChromeLoginImportRequest) => invoke(IPC_CHANNELS.appStartChromeLoginImport, request) as Promise<ChromeLoginImportJob>,
  startGateway: () => invoke(IPC_CHANNELS.appStartGateway) as Promise<GatewayStatus>,
  startBotGatewayQrLogin: (request: BotGatewayQrLoginStartRequest) => invoke(IPC_CHANNELS.appBotGatewayQrLoginStart, request) as Promise<BotGatewayQrLoginStartResult>,
  startClaudeAppsGatewayLogin: (request: ClaudeAppsGatewayLoginStartRequest) => invoke(IPC_CHANNELS.appClaudeAppsGatewayLoginStart, request) as Promise<ClaudeAppsGatewayLoginStartResult>,
  stopAppsGateway: (request: AppsGatewayAdminRequest) => invoke(IPC_CHANNELS.appStopAppsGateway, request) as Promise<AppsGatewayProcess>,
  stopGateway: () => invoke(IPC_CHANNELS.appStopGateway) as Promise<GatewayStatus>,
  stopProfile: (request: ProfileOpenRequest) => invoke(IPC_CHANNELS.appStopProfile, request) as Promise<ProfileStopResult>,
  scanBotHandoffBluetoothTargets: () => invoke(IPC_CHANNELS.appBotHandoffBluetoothTargetsScan) as Promise<BotHandoffScanTarget[]>,
  scanBotHandoffWifiTargets: () => invoke(IPC_CHANNELS.appBotHandoffWifiTargetsScan) as Promise<BotHandoffScanTarget[]>,
  testProviderAccountConnector: (request: ProviderAccountTestRequest) => invoke(IPC_CHANNELS.appTestProviderAccountConnector, request) as Promise<ProviderAccountTestResult>,
  testRouteScript: (request: RouteScriptTestRequest) => invoke(IPC_CHANNELS.appTestRouteScript, request) as Promise<RouteScriptTestResult>,
  updateCheck: () => invoke(IPC_CHANNELS.appUpdateCheck) as Promise<AppUpdateStatus>,
  updateDownload: () => invoke(IPC_CHANNELS.appUpdateDownload) as Promise<AppUpdateStatus>,
  updateInstall: () => invoke(IPC_CHANNELS.appUpdateInstall) as Promise<void>,
  validateRouteScript: (request: RouteScriptValidationRequest) => invoke(IPC_CHANNELS.appValidateRouteScript, request) as Promise<RouteScriptValidationResult>,
  waitBotGatewayQrLogin: (request: BotGatewayQrLoginWaitRequest) => invoke(IPC_CHANNELS.appBotGatewayQrLoginWait, request) as Promise<BotGatewayQrLoginWaitResult>,
  waitClaudeAppsGatewayLogin: (request: ClaudeAppsGatewayLoginWaitRequest) => invoke(IPC_CHANNELS.appClaudeAppsGatewayLoginWait, request) as Promise<ClaudeAppsGatewayLoginWaitResult>,
  onBeforeQuit: (callback: () => void) => {
    const handler = () => callback();
    ipcRenderer.on(IPC_CHANNELS.appBeforeQuit, handler);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.appBeforeQuit, handler);
  },
  onProviderDeepLink: (callback: (request: ProviderDeepLinkRequest) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, request: ProviderDeepLinkRequest) => callback(request);
    ipcRenderer.on(IPC_CHANNELS.appProviderDeepLink, handler);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.appProviderDeepLink, handler);
  },
  onOpenSettingsRequest: (callback: () => void) => {
    const handler = () => callback();
    ipcRenderer.on(IPC_CHANNELS.appOpenSettings, handler);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.appOpenSettings, handler);
  },
  onOpenUpdateRequest: (callback: () => void) => {
    const handler = () => callback();
    ipcRenderer.on(IPC_CHANNELS.appOpenUpdate, handler);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.appOpenUpdate, handler);
  },
  onThemePreferenceChanged: (callback: (theme: AppConfig["theme"]) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, theme: AppConfig["theme"]) => callback(theme);
    ipcRenderer.on(IPC_CHANNELS.appThemePreferenceChanged, handler);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.appThemePreferenceChanged, handler);
  },
  onUpdateStatusChanged: (callback: (status: AppUpdateStatus) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, status: AppUpdateStatus) => callback(status);
    ipcRenderer.on(IPC_CHANNELS.appUpdateStatusChanged, handler);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.appUpdateStatusChanged, handler);
  }
});
