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
  AppsGatewayCopyRequest,
  AppsGatewayDraftRequest,
  AppsGatewayDraftSaved,
  AppsGatewayExport,
  AppsGatewayIdentity,
  AppsGatewayIdentityRequest,
  AppsGatewayOnQuitRequest,
  AppsGatewayPeople,
  AppsGatewayPreflight,
  AppsGatewayProcess,
  AppsGatewayProcessRequest,
  AppsGatewaySupervisors,
  AppsGatewaySupervisorRequest,
  AppsGatewaySupervisorAdded,
  AppsGatewayRemoteConfigCreated,
  AppsGatewayRemoteConfigRequest,
  AppsGatewayPublishCheck,
  AppsGatewayProcessView,
  AppsGatewayPublishResult,
  AppsGatewayPublishVersionRequest,
  AppsGatewayRemoval,
  AppsGatewayRollbackRequest,
  AppsGatewayServed,
  AppsGatewaySignOutRequest,
  AppsGatewaySpend,
  AppsGatewaySpendRequest,
  AppsGatewayStatus,
  AppsGatewayStatusRequest,
  AppsGatewayVersion,
  AppsGatewayVersionRequest,
  AppsGatewayVersions,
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

declare global {
  interface Window {
    llmr?: {
      addAppsGateway: (draft: { name: string; url: string }) => Promise<ManagedAppsGateway[]>;
      applyClaudeAppGateway: (config?: AppConfig) => Promise<ClaudeAppGatewayApplyResult>;
      applyProfile: () => Promise<ProfileApplyResult>;
      cancelBotGatewayQrLogin: (request: BotGatewayQrLoginCancelRequest) => Promise<BotGatewayQrLoginCancelResult>;
      cancelClaudeAppsGatewayLogin: (request: ClaudeAppsGatewayLoginCancelRequest) => Promise<ClaudeAppsGatewayLoginCancelResult>;
      captureElementPng?: (request: AppCaptureElementPngRequest) => Promise<AppCaptureElementPngResult>;
      checkOwnedAppsGatewayDraft: (draft: OwnedAppsGatewayDraft) => Promise<OwnedAppsGatewayDraftCheck>;
      checkProviderConnectivity: (request: GatewayProviderConnectivityCheckRequest) => Promise<GatewayProviderConnectivityCheckReport>;
      clearAppsGatewayAdminKey: (gatewayId: string) => Promise<ManagedAppsGateway[]>;
      closeBotGatewayQrWindow: (request: BotGatewayQrWindowCloseRequest) => Promise<BotGatewayQrWindowCloseResult>;
      clearProxyNetworkCaptures: () => Promise<ProxyNetworkSnapshot>;
      closeTray: () => Promise<void>;
      createAppsGatewayCap: (request: AppsGatewayCapCreateRequest) => Promise<AppsGatewayAdminResult<AppsGatewayCap>>;
      createOwnedAppsGateway: (draft: OwnedAppsGatewayDraft) => Promise<AppsGatewayRemoval>;
      deleteAppsGatewayCap: (request: AppsGatewayCapDeleteRequest) => Promise<AppsGatewayAdminResult<{ deleted: true }>>;
      detectProviderIcon: (request: ProviderIconDetectionRequest) => Promise<ProviderIconDetectionResult>;
      exportData: () => Promise<AppDataExportResult>;
      fetchProviderManifest: (request: ProviderManifestFetchRequest) => Promise<ProviderManifestFetchResult>;
      getAgentAnalysis: (filter?: AgentAnalysisFilter) => Promise<AgentAnalysisSnapshot>;
      getAgentTracePayload: (request: AgentAnalysisTracePayloadRequest) => Promise<AgentAnalysisTracePayloadFullResult>;
      getAppInfo: () => Promise<AppInfo>;
      getChromeLoginImport?: (id: string) => Promise<ChromeLoginImportJob | undefined>;
      getAppsGatewayActivity: (request: AppsGatewayActivityRequest) => Promise<AppsGatewayActivity>;
      getAppsGatewayAudit: (request: AppsGatewayAuditRequest) => Promise<AppsGatewayAdminResult<AppsGatewayAudit>>;
      getAppsGatewayCaps: (request: AppsGatewayAdminRequest) => Promise<AppsGatewayAdminResult<{ caps: AppsGatewayCap[]; more: boolean }>>;
      getAppsGatewayIdentity: (request: AppsGatewayIdentityRequest) => Promise<AppsGatewayIdentity>;
      getAppsGatewayPeople: (request: AppsGatewaySpendRequest) => Promise<AppsGatewayAdminResult<AppsGatewayPeople>>;
      getAppsGatewayProcess: (request: AppsGatewayProcessRequest) => Promise<AppsGatewayProcessView>;
      getAppsGatewayVersions: (request: AppsGatewayProcessRequest) => Promise<AppsGatewayVersions>;
      saveAppsGatewayDraft: (request: AppsGatewayDraftRequest) => Promise<AppsGatewayDraftSaved>;
      discardAppsGatewayDraft: (request: AppsGatewayProcessRequest) => Promise<void>;
      checkAppsGatewayDraft: (request: AppsGatewayProcessRequest) => Promise<AppsGatewayPreflight>;
      publishAppsGatewayVersion: (request: AppsGatewayPublishVersionRequest) => Promise<AppsGatewayPublishResult>;
      copyAppsGatewayVersionToDraft: (request: AppsGatewayCopyRequest) => Promise<AppsGatewayVersion>;
      rollbackAppsGateway: (request: AppsGatewayRollbackRequest) => Promise<AppsGatewayPublishResult>;
      exportAppsGatewayVersion: (request: AppsGatewayVersionRequest) => Promise<AppsGatewayExport>;
      getAppsGatewaySupervisors: (request: AppsGatewayProcessRequest) => Promise<AppsGatewaySupervisors>;
      addAppsGatewaySupervisor: (request: AppsGatewaySupervisorRequest) => Promise<AppsGatewaySupervisorAdded>;
      revokeAppsGatewaySupervisor: (request: AppsGatewaySupervisorRequest) => Promise<void>;
      createAppsGatewayRemoteConfig: (request: AppsGatewayRemoteConfigRequest) => Promise<AppsGatewayRemoteConfigCreated>;
      cancelAppsGatewayPublish: (request: AppsGatewayAdminRequest) => Promise<void>;
      checkAppsGatewayFromOutside: (request: AppsGatewayAdminRequest) => Promise<AppsGatewayPublishCheck[]>;
      getAppsGatewayServed: (request: AppsGatewayAdminRequest) => Promise<AppsGatewayServed>;
      getAppsGatewaySpend: (request: AppsGatewaySpendRequest) => Promise<AppsGatewayAdminResult<AppsGatewaySpend>>;
      getAppsGatewayStatus: (request: AppsGatewayStatusRequest) => Promise<AppsGatewayStatus>;
      getConfig: () => Promise<AppConfig>;
      getFilePath?: (file: File) => string;
      getGatewayStatus: () => Promise<GatewayStatus>;
      getLocalAgentProviderCandidates: () => Promise<LocalAgentProviderCandidate[]>;
      getOnboardingFinished: () => Promise<boolean>;
      getPendingProviderDeepLinks: () => Promise<ProviderDeepLinkRequest[]>;
      getProfileOpenCommand: (request: ProfileOpenRequest) => Promise<ProfileOpenCommandResult>;
      getProfileRuntimeStatus: () => Promise<ProfileRuntimeStatus>;
      getProviderAccountSnapshots: (provider?: string, options?: ProviderAccountSnapshotRequestOptions) => Promise<ProviderAccountSnapshot[]>;
      getProviderCatalogModels: (request: ProviderCatalogModelsRequest) => Promise<ProviderCatalogModelsResult>;
      getOpenRouterProviderCatalog: (request: OpenRouterProviderCatalogRequest) => Promise<OpenRouterProviderCatalogResult>;
      getProviderPresets: () => Promise<ProviderPreset[]>;
      getPluginMarketplace: () => Promise<PluginMarketplaceEntry[]>;
      getProxyCertificateStatus: () => Promise<ProxyCertificateStatus>;
      getProxyNetworkCaptures: () => Promise<ProxyNetworkSnapshot>;
      getProxyStatus: () => Promise<ProxyStatus>;
      getRequestLogDetail: (request: RequestLogDetailRequest) => Promise<RequestLogEntry | undefined>;
      getRequestLogBodyChunk: (request: RequestLogBodyChunkRequest) => Promise<RequestLogBodyChunk | undefined>;
      getRequestLogs: (filter?: RequestLogListFilter) => Promise<RequestLogPage>;
      getUpdateStatus: () => Promise<AppUpdateStatus>;
      getUsageStats: (range?: UsageStatsRange, filter?: UsageStatsFilter) => Promise<UsageStatsSnapshot>;
      installProxyCertificate: () => Promise<ProxyCertificateInstallResult>;
      importLocalAgentProvider: (request: LocalAgentProviderImportRequest) => Promise<LocalAgentProviderImportResult>;
      listMcpServerTools: (serverName: string) => Promise<GatewayMcpToolInfo[]>;
      openBuiltInBrowser: (url?: string) => Promise<void>;
      openBotGatewayQrWindow: (request: BotGatewayQrWindowOpenRequest) => Promise<BotGatewayQrWindowOpenResult>;
      openExternal: (url: string) => Promise<void>;
      openPluginApp?: (pluginId: string, appId?: string) => Promise<void>;
      openProfile: (request: ProfileOpenRequest) => Promise<ProfileOpenResult>;
      openProfileInTerminal: (request: ProfileOpenRequest) => Promise<ProfileOpenResult>;
      prepareImageExportTarget?: (request: AppImageExportTargetRequest) => Promise<AppImageExportTargetResult>;
      probeLocalAgentProvider?: (request: LocalAgentProviderProbeRequest) => Promise<LocalAgentProviderProbeResult>;
      probeProviderCandidates: (request: GatewayProviderProbeCandidatesRequest) => Promise<GatewayProviderProbeCandidateResult | undefined>;
      probeProvider: (request: GatewayProviderProbeRequest) => Promise<GatewayProviderProbeResult>;
      quitApp: () => Promise<void>;
      recoverGlobalProfile: (profileId: string) => Promise<GlobalProfileRecoveryResult>;
      removeAppsGateway: (id: string) => Promise<ManagedAppsGateway[]>;
      removeOwnedAppsGateway: (request: AppsGatewayAdminRequest) => Promise<AppsGatewayRemoval>;
      revealProxyCertificate: () => Promise<void>;
      renderHtmlPng?: (request: AppRenderHtmlPngRequest) => Promise<AppRenderHtmlPngResult>;
      resetCodexRateLimitCredit: (request: ProviderAccountResetRequest) => Promise<ProviderAccountResetResult>;
      resetOverviewStatistics: () => Promise<UsageStatsResetResult>;
      restartGateway: () => Promise<GatewayStatus>;
      restartProxy: () => Promise<ProxyStatus>;
      routeDiagnostics: (config: AppConfig) => Promise<RouteDiagnostic[]>;
      saveApiKeys: (apiKeys: ApiKeyConfig[], base: ApiKeyConfig[]) => Promise<AppSaveResult>;
      /** Saves settings while preserving the credentials managed by saveApiKeys. */
      saveConfig: (config: AppConfig, options?: AppSaveConfigOptions) => Promise<AppSaveResult>;
      selectPluginDirectory: () => Promise<PluginDirectorySelection | undefined>;
      setAppsGatewayAdminKey: (request: AppsGatewayAdminKeyRequest) => Promise<ManagedAppsGateway[]>;
      setAppsGatewayOnQuit: (request: AppsGatewayOnQuitRequest) => Promise<ManagedAppsGateway[]>;
      setOnboardingFinished: () => Promise<boolean>;
      setProxyNetworkCaptureEnabled: (enabled: boolean) => Promise<ProxyNetworkSnapshot>;
      setThemePreference?: (theme: AppConfig["theme"]) => Promise<AppConfig["theme"]>;
      setTrayDetailOpen: (open: boolean, provider?: string) => Promise<void>;
      showMainWindow: () => Promise<void>;
      signOutAppsGateway: (request: AppsGatewaySignOutRequest) => Promise<ClaudeAppsGatewaySignOutResult>;
      signOutClaudeAppsGateway: (request: ClaudeAppsGatewaySignOutRequest) => Promise<ClaudeAppsGatewaySignOutResult>;
      startAppsGateway: (request: AppsGatewayAdminRequest) => Promise<AppsGatewayProcess>;
      startChromeLoginImport?: (request: ChromeLoginImportRequest) => Promise<ChromeLoginImportJob>;
      startGateway: () => Promise<GatewayStatus>;
      startBotGatewayQrLogin: (request: BotGatewayQrLoginStartRequest) => Promise<BotGatewayQrLoginStartResult>;
      startClaudeAppsGatewayLogin: (request: ClaudeAppsGatewayLoginStartRequest) => Promise<ClaudeAppsGatewayLoginStartResult>;
      stopAppsGateway: (request: AppsGatewayAdminRequest) => Promise<AppsGatewayProcess>;
      stopGateway: () => Promise<GatewayStatus>;
      stopProfile: (request: ProfileOpenRequest) => Promise<ProfileStopResult>;
      scanBotHandoffBluetoothTargets: () => Promise<BotHandoffScanTarget[]>;
      scanBotHandoffWifiTargets: () => Promise<BotHandoffScanTarget[]>;
      testProviderAccountConnector: (request: ProviderAccountTestRequest) => Promise<ProviderAccountTestResult>;
      testRouteScript: (request: RouteScriptTestRequest) => Promise<RouteScriptTestResult>;
      updateCheck: () => Promise<AppUpdateStatus>;
      updateDownload: () => Promise<AppUpdateStatus>;
      updateInstall: () => Promise<void>;
      validateRouteScript: (request: RouteScriptValidationRequest) => Promise<RouteScriptValidationResult>;
      waitBotGatewayQrLogin: (request: BotGatewayQrLoginWaitRequest) => Promise<BotGatewayQrLoginWaitResult>;
      waitClaudeAppsGatewayLogin: (request: ClaudeAppsGatewayLoginWaitRequest) => Promise<ClaudeAppsGatewayLoginWaitResult>;
      onBeforeQuit: (callback: () => void) => () => void;
      onOpenSettingsRequest: (callback: () => void) => () => void;
      onOpenUpdateRequest: (callback: () => void) => () => void;
      onProviderDeepLink: (callback: (request: ProviderDeepLinkRequest) => void) => () => void;
      onThemePreferenceChanged?: (callback: (theme: AppConfig["theme"]) => void) => () => void;
      onUpdateStatusChanged: (callback: (status: AppUpdateStatus) => void) => () => void;
    };
  }
}
