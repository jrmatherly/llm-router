import type { AppSaveResult, AppsGatewayRemoval, ManagedAppsGateway } from "@llmr/core/contracts/app";
import type { RouteDiagnostic } from "@llmr/core/routing/contracts";
import {
  AddApiKeyDraft, AddProfileDraft, AddProviderDraft, AddRoutingRuleDraft, AgentAnalysisSessionSelection, AgentAnalysisSnapshot, AgentFilterValue,
  ApiKeyConfig, AppConfig, appCopy, AppInfo, AppSaveConfigOptions, AppUpdateStatus,
  applyProviderProbeResult, AppToast, BotGatewaySavedConfig, buildExtensionList, buildProviderImportDraft,
  cloneConfig, createApiKeyDraft, createApiKeyEditDraft,
  createApiKeyList, createEmptyAgentAnalysis,
  copyTextToClipboard, createEmptyRequestLogPage, createEmptyUsageStats, createExtensionInstallDraft, createGeneratedApiKey, createPluginSettingsDraft, createProfileDraft,
  createProfileDraftFromProfile, createProviderDraft, createProviderDraftFromProvider, createRoutingRuleDraft, createRoutingRuleDraftFromRule,
  createVirtualModelDraft, createVirtualModelDraftFromProfile, DEFAULT_TRAY_WIDGETS, detectSystemTheme,
  enforceSingleEnabledGlobalProfilePerAgent,
  ExtensionConfigTarget, ExtensionDeleteTarget, ExtensionInstallDraft, ExtensionSource, fallbackAgentAnalysis, fallbackConfig,
  fallbackGatewayStatus, fallbackInfo, fallbackProxyNetworkSnapshot, fallbackProxyStatus, fallbackRequestLogPage,
  fallbackUpdateStatus, fallbackUsageStats, formatAppError, GatewayProviderConfig, GatewayProviderProtocol,
  fusionCustomMcpServerFromDraft, fusionCustomToolConfigFromProfile,
  GatewayProviderProbeResult, gatewayServiceMessage, GatewayStatus, getDefaultOnboardingStep,
  isGatewayProviderEnabled, isMacPlatform, isPlainRecord, isProfileDraftSubmittable, isProviderNameDuplicate, isProviderProbeCandidateReady,
  isRoutingRuleDraftSubmittable,
  hasLocalAgentLoginKey, isClaudeLoginProviderDraft, isLocalAgentLoginDraft, isLocalCodexProviderDraft, isTraySupportedPlatform,
  LayoutGroup, loginAddressChangedMessage, mergeProviderModelLists, missingPluginDependenciesMessage, modelDescriptionsForModels, modelDisplayNamesForModels, modelMetadataForModels,
  navigation, NavigationId, normalizeApiKeys, normalizeBotGatewaySavedConfigs, normalizeConfig, normalizeObservabilityConfig, normalizeOverviewWidgets, normalizeProxyConfig,
  normalizeProfileItem, normalizeProviderBaseUrl, normalizeRouterFallbackConfig, normalizeThemePreference, normalizeToolHubConfig, normalizeTrayBalanceProgressConfig, normalizeTrayIconPreference,
  normalizeTrayWidgets, normalizeTrayWindowModules, normalizeVirtualModelDraftPatch, OnboardingReadinessOptions, OnboardingStepId, onboardingStepOrder,
  OverviewWidgetConfig, parseProviderAccountDraft, parseProviderExtraJsonDraft, pluginConfigPatchFromSettingsDraft,
  providerCredentialsFromDraft,
  PluginInstallCandidate, PluginMarketplaceEntry, PluginSettingsDraft, presetCapabilitiesFromDraft,
  probeProviderCandidates, probeProviderDeepLinkPayload, profileAgentLabel, profileAgentOptions, profileDraftWithDetectedAppPath, profileEnvRowsForAgent, profileHasUsableModels, ProfileConfig, ProfileOpenSurface, ProfileRuntimeStatus, profileConfigFromDraft, providerAccountApiKeySafetyIssue,
  profileOpenCommandFallback, profileOpenSurfaces, ProviderAccountSnapshot, providerApiKeySafetyIssue, ProviderConnectivityCheckReport, ProviderDeepLinkPayload, ProviderDeepLinkRequest, providerIdentitySafetyIssue, providerProbeCandidates,
  providerAutoFetchKnownModelsForSave, providerBaseUrl, providerCapabilitiesForProtocols, providerCapabilitiesForSave, providerConnectivityApiKeyFromDraft, providerConnectivityProbeAfterCheck, providerConnectivityProviderPlugins, providerGlobalBaseUrlForProbe, providerManualFieldsForSave, providerProbeCandidatesApiKeySafetyIssue, providerProbeHasSupportedProtocol, providerProbeInputKey, providerProtocolOptions, providerSelectableProtocolsFromProbe, providerSupportsDeferredToolsForSave, ProxyNetworkSnapshot, savedLoginAddressChanged,
  ProxyStatus, RequestLogListFilter, RequestLogPage,
  ResolvedTheme, resolvePluginInstallPlan, resolveProviderDeepLinkCatalogModels, providerLoginIdForSave, providerPluginsForSave, removeLocalAgentProviderPluginsForProvider, RouterRule, routingRuleFromDraft, SettingsPageId,
  setProviderPresets, splitLines, appErrorMessage, TrayBalanceProgressConfig, TrayWidgetConfig,
  uniqueProviderProtocols, updateApiKeyEditableConfig, UsageStatsFilter, UsageStatsRange, UsageStatsSnapshot, useEffect,
  useMemo, useReducedMotion, useRef, useState, validateVirtualModelDraft, ViewId,
  VirtualModelDraft, virtualModelProfileFromDraft, virtualModelProfilesUseMediaTools, watchRouteDiagnostics
} from "./shared/index";
import { preserveEqualPollingSnapshot, startVisiblePolling } from "./shared/polling";
import { configsEqual, createConfigSaveQueue, mergeSavedApiKeys, reconcileRecoveredProfileConfig, reconcileSavedConfig, withSavedAppsGateways } from "./shared/config-persistence";
import { onboardingProfileIndex, withOnboardingProfile } from "./shared/onboarding-profile";
import { profileErrorText, profileStatusNotices } from "./shared/profile-status-notices";
import { renameProviderReferences } from "./shared/provider-references";
import {
  AppDialogStack, FeedbackStack, LightToast, MainLayout, OnboardingLayout, PersistenceFeedback, shouldCheckForUpdateOnOpen
} from "./components/index";

type ProfileOpenDialogState = {
  busy?: "" | "cli" | "app";
  command?: string;
  error?: string;
  mode: "choose" | "cli";
  profile: ProfileConfig;
};

type ProfileActionBusy = {
  profileId: string;
  surface: ProfileOpenSurface;
};

type ConfigSaveFeedbackTarget = "global" | "form" | "silent";

const providerNamePlaceholder = "__LLMR_PROVIDER_NAME__";
const providerNameSlugPlaceholder = "__LLMR_PROVIDER_NAME_SLUG__";
const providerInternalNamePlaceholder = "__LLMR_PROVIDER_INTERNAL_NAME__";
const localCodexProviderId = "codex-api";

function localCodexProviderDraftProbeKey(draft: AddProviderDraft): string {
  return JSON.stringify([
    draft.apiKey.trim(),
    normalizeProviderBaseUrl(draft.baseUrl),
    draft.protocol
  ]);
}

function overviewUsageStatsFilter(range: UsageStatsRange, providerFilter: string, modelFilter: string): UsageStatsFilter {
  return {
    ...(range === "today" ? { includeProxy: true } : {}),
    ...(providerFilter ? { provider: providerFilter } : {}),
    ...(modelFilter ? { model: modelFilter } : {})
  };
}

function materializeProviderPluginTemplates(
  templates: unknown[],
  providerName: string,
  protocol: GatewayProviderConfig["type"],
  providerId: string
): unknown[] {
  if (templates.length === 0) {
    return [];
  }
  // The core gateway matches provider plugins against the provider's runtime
  // identifier (provider.id, or its slug), not the human-readable display name
  // — the internal name here must mirror providerCapabilityInternalName() in
  // gateway/service.ts or the plugin's auth-header override silently never applies.
  const internalName = protocol ? `${providerId}::${protocol}` : providerId;
  const replacements: Record<string, string> = {
    [providerInternalNamePlaceholder]: internalName,
    [providerNamePlaceholder]: providerName,
    [providerNameSlugPlaceholder]: providerNameSlug(providerName)
  };
  return templates.map((template) => replaceProviderPluginPlaceholders(template, replacements));
}

function replaceProviderPluginPlaceholders(value: unknown, replacements: Record<string, string>): unknown {
  if (typeof value === "string") {
    return Object.entries(replacements).reduce((result, [search, replacement]) => result.split(search).join(replacement), value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => replaceProviderPluginPlaceholders(item, replacements));
  }
  if (isPlainRecord(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, replaceProviderPluginPlaceholders(item, replacements)])
    );
  }
  return value;
}

function providerNameSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.-]+/g, "-")
    .replace(/^-+|-+$/g, "") || "provider";
}

const disconnectedPoll = "runtime connection";

async function loadProviderAccountSnapshots(forceRefresh = false): Promise<ProviderAccountSnapshot[]> {
  if (!window.llmr) {
    return [];
  }
  return window.llmr.getProviderAccountSnapshots(undefined, forceRefresh ? { forceRefresh: true } : undefined);
}

function providerRefreshModelsInputKey(
  draft: AddProviderDraft,
  protocols: GatewayProviderProtocol[] | undefined
): string {
  return JSON.stringify([
    providerProbeInputKey(
      providerProbeCandidates(draft).filter(isProviderProbeCandidateReady),
      providerConnectivityApiKeyFromDraft(draft),
      []
    ),
    protocols ?? [],
    draft.protocolDetectionMode,
    draft.providerPlugins
  ]);
}

function extensionActionIndexes(index: number, groupIndexes?: number[]): number[] {
  const indexes = groupIndexes?.length ? groupIndexes : [index];
  return [...new Set(indexes.filter((item) => Number.isInteger(item) && item >= 0))];
}

function canInstallExtensionCandidate(candidate: PluginInstallCandidate): boolean {
  return Boolean(candidate.id.trim() && (candidate.modulePath.trim() || (candidate.apps?.length ?? 0) > 0));
}

function App() {
  const [activeView, setActiveView] = useState<ViewId>("onboarding");
  const [onboardingStep, setOnboardingStep] = useState<OnboardingStepId>(() => getDefaultOnboardingStep(fallbackConfig));
  const [onboardingFinished, setOnboardingFinished] = useState(() => !window.llmr);
  const [onboardingProfileConfirmed, setOnboardingProfileConfirmed] = useState(() => !window.llmr);
  const [onboardingProfileSkipped, setOnboardingProfileSkipped] = useState(false);
  const [appInfo, setAppInfo] = useState<AppInfo>(fallbackInfo);
  const [draftConfig, setDraftConfig] = useState<AppConfig>(fallbackConfig);
  const [routeDiagnostics, setRouteDiagnostics] = useState<RouteDiagnostic[]>([]);
  useEffect(() => watchRouteDiagnostics(window.llmr, draftConfig, setRouteDiagnostics), [draftConfig]);
  const [configLoaded, setConfigLoaded] = useState(() => !window.llmr);
  const [onboardingStatusLoaded, setOnboardingStatusLoaded] = useState(() => !window.llmr);
  const [providerPresetsLoaded, setProviderPresetsLoaded] = useState(() => !window.llmr);
  const [gatewayStatus, setGatewayStatus] = useState<GatewayStatus>(fallbackGatewayStatus);
  const [proxyNetworkSnapshot, setProxyNetworkSnapshot] = useState<ProxyNetworkSnapshot>(fallbackProxyNetworkSnapshot);
  const [proxyStatus, setProxyStatus] = useState<ProxyStatus>(fallbackProxyStatus);
  const [updateActionBusy, setUpdateActionBusy] = useState<"" | "check" | "download" | "install">("");
  const [updateActionError, setUpdateActionError] = useState("");
  const [updateDialogOpen, setUpdateDialogOpen] = useState(false);
  const [updateDialogStatus, setUpdateDialogStatus] = useState<AppUpdateStatus>(fallbackUpdateStatus);
  const [gatewayActionBusy, setGatewayActionBusy] = useState(false);
  const [gatewayActionTargetActive, setGatewayActionTargetActive] = useState<boolean>();
  const [, setActionMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [configSaveState, setConfigSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [configSaveError, setConfigSaveError] = useState("");
  const [autoSaveResumeRevision, setAutoSaveResumeRevision] = useState(0);
  const [runtimeDisconnected, setRuntimeDisconnected] = useState(false);
  const [profileActionError, setProfileActionError] = useState("");
  const [profileAddOpen, setProfileAddOpen] = useState(false);
  const [profileAgentTab, setProfileAgentTab] = useState<ProfileConfig["agent"]>("claude-code");
  const [profileDraft, setProfileDraft] = useState<AddProfileDraft>(() => createProfileDraft());
  const [profileEditDraft, setProfileEditDraft] = useState<AddProfileDraft>(() => createProfileDraft());
  const [profileEditIndex, setProfileEditIndex] = useState<number>();
  const [profileDeleteIndex, setProfileDeleteIndex] = useState<number>();
  const [profileOpenDialog, setProfileOpenDialog] = useState<ProfileOpenDialogState>();
  const [profileActionBusy, setProfileActionBusy] = useState<ProfileActionBusy>();
  const [profileRuntimeStatus, setProfileRuntimeStatus] = useState<ProfileRuntimeStatus>({ profiles: [] });
  const [profileSubmitBusy, setProfileSubmitBusy] = useState<"" | "add" | "edit">("");
  const [apiKeyAddOpen, setApiKeyAddOpen] = useState(false);
  const [apiKeyDraft, setApiKeyDraft] = useState<AddApiKeyDraft>(() => createApiKeyDraft());
  const [apiKeyEditDraft, setApiKeyEditDraft] = useState<AddApiKeyDraft>(() => createApiKeyDraft());
  const [apiKeyEditIndex, setApiKeyEditIndex] = useState<number>();
  const [apiKeyError, setApiKeyError] = useState("");
  const [createdApiKey, setCreatedApiKey] = useState<ApiKeyConfig>();
  const [providerAddOpen, setProviderAddOpen] = useState(false);
  const [providerDeleteIndex, setProviderDeleteIndex] = useState<number>();
  const [providerEditIndex, setProviderEditIndex] = useState<number>();
  const [providerDraft, setProviderDraft] = useState<AddProviderDraft>(() => createProviderDraft(fallbackConfig.Providers));
  const [providerProbe, setProviderProbe] = useState<GatewayProviderProbeResult>();
  const [providerProbeLoading, setProviderProbeLoading] = useState(false);
  const [providerConnectivityProbe, setProviderConnectivityProbe] = useState<GatewayProviderProbeResult>();
  const [providerConnectivityLoading, setProviderConnectivityLoading] = useState(false);
  const [providerImportOpen, setProviderImportOpen] = useState(false);
  const [providerImportDetectPending, setProviderImportDetectPending] = useState(false);
  const [providerImportPayload, setProviderImportPayload] = useState<ProviderDeepLinkPayload>();
  const [providerDeepLinkRequest, setProviderDeepLinkRequest] = useState<ProviderDeepLinkRequest>();
  const [providerDeepLinkBusy, setProviderDeepLinkBusy] = useState(false);
  const [providerDeepLinkError, setProviderDeepLinkError] = useState("");
  const [providerProbeError, setProviderProbeError] = useState("");
  const [extensionInstallOpen, setExtensionInstallOpen] = useState(false);
  const [extensionInstallDraft, setExtensionInstallDraft] = useState<ExtensionInstallDraft>(() => createExtensionInstallDraft());
  const [extensionInstallError, setExtensionInstallError] = useState("");
  const [extensionConfigTarget, setExtensionConfigTarget] = useState<ExtensionConfigTarget>();
  const [pluginSettingsDraft, setPluginSettingsDraft] = useState<PluginSettingsDraft>(() => createPluginSettingsDraft());
  const [pluginSettingsError, setPluginSettingsError] = useState("");
  const [extensionDeleteTarget, setExtensionDeleteTarget] = useState<ExtensionDeleteTarget>();
  const [virtualModelDialogOpen, setVirtualModelDialogOpen] = useState(false);
  const [virtualModelDraft, setVirtualModelDraft] = useState<VirtualModelDraft>(() => createVirtualModelDraft(fallbackConfig));
  const [virtualModelEditIndex, setVirtualModelEditIndex] = useState<number>();
  const [virtualModelError, setVirtualModelError] = useState("");
  const [pluginMarketplace, setPluginMarketplace] = useState<PluginMarketplaceEntry[]>([]);
  const [routingAddOpen, setRoutingAddOpen] = useState(false);
  const [routingDeleteIndex, setRoutingDeleteIndex] = useState<number>();
  const [routingEditIndex, setRoutingEditIndex] = useState<number>();
  const [routingRuleDraft, setRoutingRuleDraft] = useState<AddRoutingRuleDraft>(() => createRoutingRuleDraft());
  const [savedConfig, setSavedConfig] = useState<AppConfig>(fallbackConfig);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialPage, setSettingsInitialPage] = useState<SettingsPageId>("appearance");
  const [settingsBotAddRequestKey, setSettingsBotAddRequestKey] = useState(0);
  const [compactLayout, setCompactLayout] = useState(() => window.matchMedia("(max-width: 720px)").matches);
  const [toast, setToast] = useState<AppToast>();
  const [themePreference, setThemePreference] = useState<AppConfig["theme"]>(() => fallbackConfig.theme || "system");
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(() => detectSystemTheme());
  const [requestLogError, setRequestLogError] = useState("");
  const [requestLogFilter, setRequestLogFilter] = useState<RequestLogListFilter>({
    page: 1,
    pageSize: 25,
    status: "all"
  });
  const [focusedRequestLogId, setFocusedRequestLogId] = useState<number>();
  const [requestLogLoading, setRequestLogLoading] = useState(false);
  const [requestLogPage, setRequestLogPage] = useState<RequestLogPage>(fallbackRequestLogPage);
  const [agentAnalysis, setAgentAnalysis] = useState<AgentAnalysisSnapshot>(fallbackAgentAnalysis);
  const [agentAnalysisAgent, setAgentAnalysisAgent] = useState<AgentFilterValue>("all");
  const [agentAnalysisError, setAgentAnalysisError] = useState("");
  const [agentAnalysisLoading, setAgentAnalysisLoading] = useState(false);
  const [agentAnalysisRange, setAgentAnalysisRange] = useState<UsageStatsRange>("7d");
  const [agentAnalysisSession, setAgentAnalysisSession] = useState<AgentAnalysisSessionSelection>();
  const [usageModelFilter, setUsageModelFilter] = useState("");
  const [usageProviderFilter, setUsageProviderFilter] = useState("");
  const [usageRange, setUsageRange] = useState<UsageStatsRange>("7d");
  const [usageStats, setUsageStats] = useState<UsageStatsSnapshot>(fallbackUsageStats);
  const [providerAccountSnapshots, setProviderAccountSnapshots] = useState<ProviderAccountSnapshot[]>([]);
  const [providerAccountRefreshing, setProviderAccountRefreshing] = useState(false);
  const updateActionBusyRef = useRef(false);
  const usageStatsRequestId = useRef(0);
  const copy = appCopy;

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 720px)");
    const updateCompactLayout = () => setCompactLayout(mediaQuery.matches);
    updateCompactLayout();
    mediaQuery.addEventListener("change", updateCompactLayout);
    return () => mediaQuery.removeEventListener("change", updateCompactLayout);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const theme = themePreference;
    if (theme === "system") {
      root.removeAttribute("data-theme");
      return;
    }

    root.dataset.theme = theme;
  }, [themePreference]);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const updateSystemTheme = () => setSystemTheme(mediaQuery.matches ? "dark" : "light");
    updateSystemTheme();
    mediaQuery.addEventListener("change", updateSystemTheme);
    return () => mediaQuery.removeEventListener("change", updateSystemTheme);
  }, []);

  useEffect(() => {
    // The catalog refresh usually settles after the first app-info fetch, so a
    // failure recorded since then must be picked up when Settings opens.
    if (!settingsOpen || !window.llmr) {
      return;
    }
    void window.llmr.getAppInfo().then((info) => {
      clearPollFailure("app info");
      setAppInfo(info);
    }).catch((error) => reportPollFailure("app info", error));
  }, [settingsOpen]);

  useEffect(() => {
    if (!window.llmr) {
      return;
    }

    void window.llmr.getAppInfo().then((info) => {
      clearPollFailure("app info");
      setAppInfo(info);
    }).catch((error) => reportPollFailure("app info", error));
    void window.llmr.getProviderPresets()
      .then(setProviderPresets)
      .catch(() => setProviderPresets([]))
      .finally(() => setProviderPresetsLoaded(true));
    void window.llmr.getConfig()
      .then(syncConfigState)
      .catch(() => {
        // Fall back to the bundled defaults; the rest of the UI can still render.
      })
      .finally(() => setConfigLoaded(true));
    void window.llmr.getOnboardingFinished()
      .then((finished) => {
        setOnboardingFinished(finished);
        setOnboardingProfileConfirmed(finished);
        setActiveView(finished ? "overview" : "onboarding");
      })
      .catch(() => setActiveView("onboarding"))
      .finally(() => setOnboardingStatusLoaded(true));
    void window.llmr.getPluginMarketplace().then(setPluginMarketplace).catch((error) => {
      setPluginMarketplace([]);
      showToast(`Could not load the plugin marketplace: ${formatAppError(error)}`);
    });
    const unsubscribeOpenSettings = window.llmr.onOpenSettingsRequest(openSettingsDialog);
    const unsubscribeOpenUpdate = window.llmr.onOpenUpdateRequest(openUpdateDialog);
    const refreshRuntimeStatus = async () => {
      const llmr = window.llmr;
      if (!llmr) {
        return;
      }
      await Promise.allSettled([
        llmr.getGatewayStatus().then((next) => {
          setGatewayStatus((current) => preserveEqualPollingSnapshot(current, next));
          clearPollFailure(disconnectedPoll);
          setRuntimeDisconnected(false);
        }).catch(() => {
          failingPolls.current.add(disconnectedPoll);
          setRuntimeDisconnected(true);
        }),
        llmr.getProxyStatus().then((next) => {
          setProxyStatus((current) => preserveEqualPollingSnapshot(current, next));
        }),
        refreshProfileRuntimeStatus()
      ]);
    };
    const stopPolling = startVisiblePolling(refreshRuntimeStatus, 2000);
    return () => {
      stopPolling();
      unsubscribeOpenSettings();
      unsubscribeOpenUpdate();
    };
  }, []);

  useEffect(() => {
    if (!appInfo.chatgptAppPath && !appInfo.opencodeAppPath && !appInfo.workbuddyAppPath) {
      return;
    }
    setProfileDraft((current) => profileDraftWithDetectedAppPath(current, appInfo.chatgptAppPath, appInfo.opencodeAppPath, appInfo.workbuddyAppPath));
    setProfileEditDraft((current) => profileDraftWithDetectedAppPath(current, appInfo.chatgptAppPath, appInfo.opencodeAppPath, appInfo.workbuddyAppPath));
  }, [appInfo.chatgptAppPath, appInfo.opencodeAppPath, appInfo.workbuddyAppPath]);

  useEffect(() => {
    if (!window.llmr) {
      return;
    }

    let disposed = false;
    void window.llmr.getUpdateStatus()
      .then((status) => {
        if (!disposed) {
          setUpdateDialogStatus(status);
        }
      })
      .catch(() => {
        if (!disposed) {
          setUpdateDialogStatus(fallbackUpdateStatus);
        }
      });

    const unsubscribe = window.llmr.onUpdateStatusChanged((status) => {
      if (!disposed) {
        setUpdateDialogStatus(status);
      }
    });

    return () => {
      disposed = true;
      unsubscribe();
    };
  }, [appInfo.version]);

  useEffect(() => {
    if (!window.llmr) {
      return;
    }

    const showProviderDeepLink = (request: ProviderDeepLinkRequest) => {
      providerProbeRequestId.current += 1;
      providerConnectivityRequestId.current += 1;
      setProviderAddOpen(false);
      setProviderImportOpen(false);
      setProviderImportPayload(undefined);
      setProviderEditIndex(undefined);
      setProviderProbe(undefined);
      setProviderConnectivityProbe(undefined);
      setProviderProbeError("");
      setProviderProbeLoading(false);
      setProviderConnectivityLoading(false);
      setProviderDeepLinkRequest(request);
      setProviderDeepLinkError("");
      setProviderDeepLinkBusy(false);
      setActiveView("providers");
    };

    const unsubscribe = window.llmr.onProviderDeepLink(showProviderDeepLink);
    void window.llmr.getPendingProviderDeepLinks()
      .then((requests) => {
        for (const request of requests) {
          showProviderDeepLink(request);
        }
      })
      .catch(() => {
        // Deep links are opportunistic; normal app startup should continue.
      });

    return unsubscribe;
  }, []);

  useEffect(() => {
    const payload = providerDeepLinkRequest?.provider;
    if (!payload || !configLoaded || !providerPresetsLoaded) {
      return;
    }
    openImportProviderDialog(payload);
  }, [configLoaded, providerDeepLinkRequest?.id, providerDeepLinkRequest?.provider, providerPresetsLoaded]);

  useEffect(() => {
    if (!window.llmr) {
      setUsageStats(createEmptyUsageStats(usageRange));
      return;
    }

    let cancelled = false;
    const refreshUsageStats = () => {
      const requestId = ++usageStatsRequestId.current;
      const filter = overviewUsageStatsFilter(usageRange, usageProviderFilter, usageModelFilter);
      void window.llmr?.getUsageStats(usageRange, filter).then((snapshot) => {
        clearPollFailure("usage statistics");
        if (!cancelled && requestId === usageStatsRequestId.current) {
          setUsageStats(snapshot);
        }
      }).catch((error) => {
        if (!cancelled) {
          reportPollFailure("usage statistics", error);
        }
      });
    };
    const stopPolling = startVisiblePolling(refreshUsageStats, 5000);
    return () => {
      cancelled = true;
      stopPolling();
    };
  }, [usageModelFilter, usageProviderFilter, usageRange]);

  useEffect(() => {
    if (!usageProviderFilter) {
      return;
    }
    if (!draftConfig.Providers.some((provider) => provider.name === usageProviderFilter)) {
      setUsageProviderFilter("");
    }
  }, [draftConfig.Providers, usageProviderFilter]);

  useEffect(() => {
    if (!usageModelFilter) {
      return;
    }
    const modelAvailable = draftConfig.Providers.some((provider) =>
      isGatewayProviderEnabled(provider) &&
      (!usageProviderFilter || provider.name === usageProviderFilter) &&
      provider.models.some((model) => model.trim() === usageModelFilter)
    );
    if (!modelAvailable) {
      setUsageModelFilter("");
    }
  }, [draftConfig.Providers, usageModelFilter, usageProviderFilter]);

  useEffect(() => {
    if (!window.llmr) {
      setProviderAccountSnapshots([]);
      return;
    }

    let cancelled = false;
    const refreshProviderAccounts = () => {
      void loadProviderAccountSnapshots()
        .then((snapshots) => {
          clearPollFailure("provider accounts");
          if (!cancelled) {
            setProviderAccountSnapshots(snapshots);
          }
        })
        .catch((error) => {
          if (!cancelled) {
            setProviderAccountSnapshots([]);
            reportPollFailure("provider accounts", error);
          }
        });
    };
    const stopPolling = startVisiblePolling(refreshProviderAccounts, 30000);
    return () => {
      cancelled = true;
      stopPolling();
    };
  }, [draftConfig.Providers]);

  async function refreshProviderAccountsNow() {
    if (providerAccountRefreshing) {
      return;
    }
    setProviderAccountRefreshing(true);
    try {
      setProviderAccountSnapshots(await loadProviderAccountSnapshots(true));
    } catch (error) {
      setProviderAccountSnapshots([]);
      showToast(`Could not refresh provider accounts: ${formatAppError(error)}`);
    } finally {
      setProviderAccountRefreshing(false);
    }
  }

  const requestLogsEnabled = Boolean(draftConfig.observability.requestLogs);
  const agentAnalysisEnabled = Boolean(draftConfig.observability.agentAnalysis);
  const agentAnalysisFilterKey = JSON.stringify({
    agent: agentAnalysisAgent,
    range: agentAnalysisRange,
    sessionAgent: agentAnalysisSession?.agent,
    sessionId: agentAnalysisSession?.id
  });

  useEffect(() => {
    if (activeView !== "observability") {
      return;
    }
    if (!agentAnalysisEnabled) {
      setAgentAnalysis(createEmptyAgentAnalysis(agentAnalysisRange));
      setAgentAnalysisError("");
      setAgentAnalysisLoading(false);
      return;
    }
    if (!window.llmr) {
      setAgentAnalysis(createEmptyAgentAnalysis(agentAnalysisRange));
      return;
    }

    let cancelled = false;
    const refreshAgentAnalysis = (showLoading = false) => {
      if (showLoading) {
        setAgentAnalysisLoading(true);
      }
      void window.llmr?.getAgentAnalysis({
        agent: agentAnalysisAgent,
        range: agentAnalysisRange,
        sessionAgent: agentAnalysisSession?.agent,
        sessionId: agentAnalysisSession?.id
      })
        .then((snapshot) => {
          if (!cancelled) {
            setAgentAnalysis(snapshot);
            setAgentAnalysisError("");
          }
        })
        .catch((error) => {
          if (!cancelled) {
            setAgentAnalysisError(formatAppError(error));
          }
        })
        .finally(() => {
          if (!cancelled) {
            setAgentAnalysisLoading(false);
          }
        });
    };

    const stopPolling = startVisiblePolling(() => refreshAgentAnalysis(), 5000, { immediate: false });
    refreshAgentAnalysis(true);
    return () => {
      cancelled = true;
      stopPolling();
    };
  }, [activeView, agentAnalysisEnabled, agentAnalysisFilterKey]);

  const requestLogFilterKey = JSON.stringify(requestLogFilter);

  useEffect(() => {
    if (activeView !== "logs") {
      return;
    }
    if (!requestLogsEnabled) {
      setRequestLogPage(createEmptyRequestLogPage(requestLogFilter));
      setRequestLogError("");
      setRequestLogLoading(false);
      return;
    }
    if (!window.llmr) {
      setRequestLogPage(createEmptyRequestLogPage(requestLogFilter));
      return;
    }

    let cancelled = false;
    const refreshRequestLogs = (showLoading = false) => {
      if (showLoading) {
        setRequestLogLoading(true);
      }
      void window.llmr?.getRequestLogs(requestLogFilter)
        .then((page) => {
          if (!cancelled) {
            setRequestLogPage(page);
            setRequestLogError("");
          }
        })
        .catch((error) => {
          if (!cancelled) {
            setRequestLogError(formatAppError(error));
          }
        })
        .finally(() => {
          if (!cancelled) {
            setRequestLogLoading(false);
          }
        });
    };

    const stopPolling = startVisiblePolling(() => refreshRequestLogs(), 5000, { immediate: false });
    refreshRequestLogs(true);
    return () => {
      cancelled = true;
      stopPolling();
    };
  }, [activeView, requestLogsEnabled, requestLogFilterKey]);

  useEffect(() => {
    if (activeView !== "networking" || !draftConfig.proxy.captureNetwork) {
      return;
    }
    if (!window.llmr) {
      setProxyNetworkSnapshot(fallbackProxyNetworkSnapshot);
      return;
    }

    let cancelled = false;
    const refreshNetworkCaptures = () => {
      void window.llmr?.getProxyNetworkCaptures().then((snapshot) => {
        if (!cancelled) {
          setProxyNetworkSnapshot(snapshot);
        }
      });
    };
    const stopPolling = startVisiblePolling(refreshNetworkCaptures, 1500);
    return () => {
      cancelled = true;
      stopPolling();
    };
  }, [activeView, draftConfig.proxy.captureNetwork]);

  const dirty = draftConfig !== savedConfig;
  const apiKeys = useMemo(() => createApiKeyList(draftConfig), [draftConfig.APIKEY, draftConfig.APIKEYS]);
  const apiKeyEditItem = apiKeyEditIndex === undefined ? undefined : apiKeys.find((apiKey) => apiKey.index === apiKeyEditIndex);
  const profileDeleteItem = profileDeleteIndex === undefined ? undefined : draftConfig.profile.profiles[profileDeleteIndex];
  const providerDeleteItem = providerDeleteIndex === undefined ? undefined : draftConfig.Providers[providerDeleteIndex];
  const routingDeleteRule = routingDeleteIndex === undefined ? undefined : draftConfig.Router.rules[routingDeleteIndex];
  const extensionDeleteItem = useMemo(() => {
    if (!extensionDeleteTarget) {
      return undefined;
    }
    return buildExtensionList(draftConfig).find((extension) =>
      extension.source === extensionDeleteTarget.source && extension.index === extensionDeleteTarget.index
    );
  }, [draftConfig.plugins, draftConfig.providerPlugins, extensionDeleteTarget]);
  const extensionConfigItem = useMemo(() => {
    if (!extensionConfigTarget) {
      return undefined;
    }
    return buildExtensionList(draftConfig).find((extension) =>
      extension.source === "plugins" && extension.index === extensionConfigTarget.index
    );
  }, [draftConfig.plugins, extensionConfigTarget]);
  const providers = useMemo(() => draftConfig.Providers.map((provider, index) => ({ provider, index })), [draftConfig.Providers]);
  const gatewayEndpoint = gatewayStatus.endpoint || draftConfig.routerEndpoint;
  const gatewayStartupError = gatewayStatus.state === "error"
    ? appErrorMessage(gatewayStatus.lastError || "Service did not start.")
    : "";
  const networkCaptureEnabled = draftConfig.proxy.enabled && draftConfig.proxy.captureNetwork;
  const visibleNavigation = useMemo(
    () => navigation.filter((item) =>
      (item.id !== "networking" || networkCaptureEnabled) &&
      (item.id !== "observability" || agentAnalysisEnabled)
    ),
    [agentAnalysisEnabled, networkCaptureEnabled]
  );
  const autoSaveRequestId = useRef(0);
  const autoSaveTimer = useRef<number | undefined>(undefined);
  const explicitSaveKey = useRef<string | undefined>(undefined);
  const explicitConfigSaves = useRef(0);
  const configSaveQueue = useRef(createConfigSaveQueue());
  const apiKeySaveBusy = useRef(false);
  const currentDraft = useRef(draftConfig);
  const currentSaved = useRef(savedConfig);
  currentDraft.current = draftConfig;
  currentSaved.current = savedConfig;
  const themePreferenceRequestId = useRef(0);
  const onboardingProfileDraftSource = useRef("");
  const providerProbeRequestId = useRef(0);
  const providerConnectivityRequestId = useRef(0);
  const toastTimer = useRef<number | undefined>(undefined);
  const failingPolls = useRef(new Set<string>());

  const shouldReduceMotion = useReducedMotion();
  const isMac = isMacPlatform(appInfo.platform);
  const traySupported = isTraySupportedPlatform(appInfo.platform);
  const needsTrafficLightSafeArea = isMac && !sidebarOpen;
  const providerTypedModels = splitLines(providerDraft.modelsText);
  const providerDialogModels = mergeProviderModelLists(providerDraft.selectedModels, providerTypedModels);
  const canSubmitProvider =
    Boolean(providerDraft.name.trim() && providerDraft.baseUrl.trim()) &&
    providerDialogModels.length > 0;
  const profileDraftHasModels = profileHasUsableModels(profileDraft, draftConfig);
  const profileEditDraftHasModels = profileHasUsableModels(profileEditDraft, draftConfig);
  const canSubmitProfile = profileDraftHasModels && isProfileDraftSubmittable(profileDraft) && isProfileBotSelectionValid(profileDraft, draftConfig.botConfigs);
  const canSubmitProfileEdit = profileEditDraftHasModels && profileEditIndex !== undefined && isProfileDraftSubmittable(profileEditDraft) && isProfileBotSelectionValid(profileEditDraft, draftConfig.botConfigs);
  const canSubmitApiKey = Boolean(apiKeyDraft.name.trim()) && (apiKeyDraft.expirationPreset !== "custom" || Boolean(apiKeyDraft.expiresAt.trim()));
  const canSubmitApiKeyEdit = apiKeyEditDraft.expirationPreset !== "custom" || Boolean(apiKeyEditDraft.expiresAt.trim());
  const canSubmitRoutingRule = isRoutingRuleDraftSubmittable(routingRuleDraft);
  const virtualModelValidationError = useMemo(() => validateVirtualModelDraft(virtualModelDraft), [virtualModelDraft]);
  const virtualModelValidationMessage = useMemo(
    () => virtualModelValidationError ? appErrorMessage(virtualModelValidationError) : "",
    [virtualModelValidationError]
  );
  const canSubmitVirtualModel = !virtualModelValidationError;
  const canInstallExtension = canInstallExtensionCandidate({
    apps: extensionInstallDraft.apps,
    dependencies: extensionInstallDraft.dependencies,
    id: extensionInstallDraft.key,
    modulePath: extensionInstallDraft.modulePath,
    name: extensionInstallDraft.selectedName,
    permissions: extensionInstallDraft.permissions,
    surfaces: extensionInstallDraft.surfaces
  });
  const onboardingReadiness = useMemo<OnboardingReadinessOptions>(() => ({
    profileConfirmed: onboardingProfileConfirmed,
    profileSkipped: onboardingProfileSkipped,
    requireProfileConfirmation: activeView === "onboarding" && !onboardingFinished
  }), [activeView, onboardingFinished, onboardingProfileConfirmed, onboardingProfileSkipped]);
  const deferProfileApplyOnSave = activeView === "onboarding" && !onboardingFinished && !onboardingProfileConfirmed;

  useEffect(() => {
    if (!networkCaptureEnabled && activeView === "networking") {
      setActiveView("overview");
    }
  }, [activeView, networkCaptureEnabled]);

  useEffect(() => {
    if (activeView === "observability" && !agentAnalysisEnabled) {
      setActiveView("overview");
    }
  }, [activeView, agentAnalysisEnabled]);

  useEffect(() => {
    if (activeView !== "onboarding" || !configLoaded || !onboardingStatusLoaded || !providerPresetsLoaded) {
      return;
    }
    const defaultStep = getDefaultOnboardingStep(draftConfig, onboardingReadiness);
    const defaultIndex = onboardingStepOrder.indexOf(defaultStep);
    setOnboardingStep((current) => {
      const currentIndex = onboardingStepOrder.indexOf(current);
      return defaultIndex > currentIndex ? defaultStep : current;
    });
  }, [activeView, configLoaded, onboardingStatusLoaded, providerPresetsLoaded, draftConfig, onboardingReadiness]);

  useEffect(() => {
    if (activeView !== "onboarding" || onboardingStep !== "profile" || onboardingProfileConfirmed || !configLoaded) {
      return;
    }

    const sameAgentIndex = onboardingProfileIndex(draftConfig.profile.profiles, profileDraft.agent);
    const fallbackIndex = onboardingProfileDraftSource.current
      ? -1
      : draftConfig.profile.profiles.findIndex((profile) => profile.enabled);
    const profileIndex = sameAgentIndex >= 0 ? sameAgentIndex : fallbackIndex;
    const profile = profileIndex >= 0 ? draftConfig.profile.profiles[profileIndex] : undefined;
    if (!profile) {
      return;
    }

    const source = `${profile.agent}:${profile.id || profile.name || profileIndex}`;
    if (onboardingProfileDraftSource.current === source) {
      return;
    }

    onboardingProfileDraftSource.current = source;
    setProfileAgentTab(profile.agent);
    setProfileDraft(profileDraftWithDetectedAppPath(
      createProfileDraftFromProfile(profile, draftConfig.botConfigs),
      appInfo.chatgptAppPath,
      appInfo.opencodeAppPath,
      appInfo.workbuddyAppPath
    ));
    setProfileActionError("");
  }, [activeView, onboardingStep, onboardingProfileConfirmed, configLoaded, draftConfig.profile.profiles, draftConfig.botConfigs, profileDraft.agent, appInfo.chatgptAppPath, appInfo.opencodeAppPath, appInfo.workbuddyAppPath]);

  useEffect(() => {
    if (activeView !== "onboarding" || !configLoaded || !onboardingStatusLoaded || !providerPresetsLoaded || providerAddOpen) {
      return;
    }

    const providerIndex = draftConfig.Providers.findIndex((provider) => provider.name === draftConfig.preferredProvider);
    const resolvedIndex = providerIndex >= 0 ? providerIndex : draftConfig.Providers.length > 0 ? 0 : -1;
    const provider = resolvedIndex >= 0 ? draftConfig.Providers[resolvedIndex] : undefined;
    if (!provider) {
      setProviderEditIndex(undefined);
      return;
    }

    setProviderEditIndex(resolvedIndex);
    providerProbeRequestId.current += 1;
    providerConnectivityRequestId.current += 1;
    setProviderDraft(createProviderDraftFromProvider(provider));
    setProviderProbe(undefined);
    setProviderConnectivityProbe(undefined);
    setProviderProbeError("");
    setProviderProbeLoading(false);
    setProviderConnectivityLoading(false);
  }, [activeView, configLoaded, onboardingStatusLoaded, providerPresetsLoaded, draftConfig.Providers, draftConfig.preferredProvider, providerAddOpen]);

  useEffect(() => () => {
    if (toastTimer.current !== undefined) {
      window.clearTimeout(toastTimer.current);
    }
  }, []);

  useEffect(() => {
    if (!window.llmr || !dirty || explicitConfigSaves.current > 0) {
      return;
    }

    const configToSave = normalizeConfig({
      ...draftConfig,
      theme: themePreference
    });
    if (explicitSaveKey.current === JSON.stringify(configToSave)) {
      return;
    }
    const requestId = ++autoSaveRequestId.current;
    setConfigSaveState("saving");
    setConfigSaveError("");
    const options = deferProfileApplyOnSave ? { applyProfile: false } : undefined;
    const timer = window.setTimeout(() => {
      autoSaveTimer.current = undefined;
      void enqueueConfigSave(configToSave, options)
        .then(() => {
          if (autoSaveRequestId.current === requestId) {
            setActionError("");
            setConfigSaveState("saved");
          }
        })
        .catch((error) => {
          if (autoSaveRequestId.current === requestId) {
            setConfigSaveError(formatAppError(error));
            setConfigSaveState("error");
          }
        });
    }, 400);
    autoSaveTimer.current = timer;

    return () => {
      window.clearTimeout(timer);
      if (autoSaveTimer.current === timer) autoSaveTimer.current = undefined;
    };
  }, [dirty, draftConfig, deferProfileApplyOnSave, themePreference, autoSaveResumeRevision]);

  function syncConfigState(config: AppConfig) {
    const normalized = normalizeConfig(config);
    setConfigSnapshots(normalized, normalized);
    setThemePreference(normalized.theme || "system");
  }

  function setConfigSnapshots(saved: AppConfig, draft: AppConfig) {
    const nextDraft = configsEqual(saved, draft) ? saved : draft;
    currentSaved.current = saved;
    currentDraft.current = nextDraft;
    setSavedConfig(saved);
    setDraftConfig(nextDraft);
  }

  // Polls repeat every few seconds, so each failing load is announced once until it recovers,
  // and not at all while the connection-lost banner already explains it.
  function reportPollFailure(load: string, error: unknown) {
    if (failingPolls.current.has(load) || failingPolls.current.has(disconnectedPoll)) {
      return;
    }
    failingPolls.current.add(load);
    showToast(`Could not load ${load}: ${formatAppError(error)}`);
  }

  function clearPollFailure(load: string) {
    failingPolls.current.delete(load);
  }

  function showToast(message: string) {
    if (toastTimer.current !== undefined) {
      window.clearTimeout(toastTimer.current);
    }
    setToast({ id: Date.now(), message });
    toastTimer.current = window.setTimeout(() => {
      setToast(undefined);
      toastTimer.current = undefined;
    }, 1800);
  }

  async function resetOverviewStatistics() {
    if (!window.llmr?.resetOverviewStatistics) {
      throw new Error("Overview statistics reset is unavailable.");
    }

    usageStatsRequestId.current += 1;
    await window.llmr.resetOverviewStatistics();
    const requestId = ++usageStatsRequestId.current;
    const snapshot = await window.llmr.getUsageStats(
      usageRange,
      overviewUsageStatsFilter(usageRange, usageProviderFilter, usageModelFilter)
    );
    if (requestId === usageStatsRequestId.current) {
      setUsageStats(snapshot);
    }
    showToast("Overview statistics reset.");
  }

  function openUpdateDialog() {
    setUpdateDialogOpen(true);
    setUpdateActionError("");
    void checkForAppUpdate();
  }

  function openSidebarUpdateDialog() {
    setUpdateDialogOpen(true);
    setUpdateActionError("");
    if (shouldCheckForUpdateOnOpen(updateDialogStatus)) {
      void checkForAppUpdate();
    }
  }

  async function checkForAppUpdate() {
    if (updateActionBusyRef.current) {
      return;
    }
    if (!window.llmr?.updateCheck) {
      setUpdateDialogStatus({
        ...fallbackUpdateStatus,
        currentVersion: appInfo.version,
        lastError: "Updates are only available in packaged builds.",
        state: "error"
      });
      return;
    }

    updateActionBusyRef.current = true;
    setUpdateActionBusy("check");
    setUpdateActionError("");
    try {
      setUpdateDialogStatus(await window.llmr.updateCheck());
    } catch (error) {
      setUpdateActionError(formatAppError(error));
    } finally {
      updateActionBusyRef.current = false;
      setUpdateActionBusy("");
    }
  }

  async function downloadAppUpdate() {
    if (updateActionBusyRef.current || !window.llmr?.updateDownload) {
      return;
    }

    updateActionBusyRef.current = true;
    setUpdateActionBusy("download");
    setUpdateActionError("");
    try {
      setUpdateDialogStatus(await window.llmr.updateDownload());
    } catch (error) {
      setUpdateActionError(formatAppError(error));
    } finally {
      updateActionBusyRef.current = false;
      setUpdateActionBusy("");
    }
  }

  async function installAppUpdate() {
    if (updateActionBusyRef.current || !window.llmr?.updateInstall) {
      return;
    }

    updateActionBusyRef.current = true;
    setUpdateActionBusy("install");
    setUpdateActionError("");
    try {
      await window.llmr.updateInstall();
    } catch (error) {
      setUpdateActionError(formatAppError(error));
      updateActionBusyRef.current = false;
      setUpdateActionBusy("");
    }
  }

  function updateConfig(mutator: (config: AppConfig) => AppConfig) {
    setConfigDraft(mutator(cloneConfig(currentDraft.current)));
  }

  function buildConfigUpdate(mutator: (config: AppConfig) => AppConfig): AppConfig {
    return normalizeConfig(mutator(cloneConfig(currentDraft.current)));
  }

  function setConfigDraft(config: AppConfig): AppConfig {
    const normalized = normalizeConfig(config);
    currentDraft.current = normalized;
    setDraftConfig(normalized);
    return normalized;
  }

  function cancelPendingAutoSave(): number {
    if (autoSaveTimer.current !== undefined) {
      window.clearTimeout(autoSaveTimer.current);
      autoSaveTimer.current = undefined;
    }
    return ++autoSaveRequestId.current;
  }

  async function persistConfig(config: AppConfig, setError: (message: string) => void, options?: AppSaveConfigOptions, feedbackTarget: ConfigSaveFeedbackTarget = "global"): Promise<boolean> {
    const requestId = cancelPendingAutoSave();
    const configWithTheme = normalizeConfig({
      ...config,
      theme: themePreference
    });
    if (!window.llmr) {
      syncConfigState(configWithTheme);
      return true;
    }

    const key = JSON.stringify(configWithTheme);
    explicitSaveKey.current = key;
    explicitConfigSaves.current += 1;
    setError("");
    const showSaveFeedback = feedbackTarget !== "silent";
    if (showSaveFeedback) {
      setConfigSaveState("saving");
      setConfigSaveError("");
    } else {
      setConfigSaveState("idle");
      setConfigSaveError("");
    }
    let committed = false;
    try {
      const saveOptions = options ?? (deferProfileApplyOnSave ? { applyProfile: false } : undefined);
      await enqueueConfigSave(configWithTheme, saveOptions);
      committed = true;
      if (showSaveFeedback && (autoSaveRequestId.current === requestId || JSON.stringify(currentDraft.current) === key)) {
        setConfigSaveState("saved");
        setConfigSaveError("");
      }
      return true;
    } catch (error) {
      const message = formatAppError(error);
      setError(message);
      if (showSaveFeedback && autoSaveRequestId.current === requestId) {
        setConfigSaveError(message);
        setConfigSaveState(feedbackTarget === "form" ? "idle" : "error");
      }
      return false;
    } finally {
      explicitConfigSaves.current -= 1;
      if (explicitSaveKey.current === key) explicitSaveKey.current = undefined;
      // A failed form leaves the global draft untouched, so changing a ref alone
      // would never restart its cancelled autosave for unrelated pending edits.
      if (explicitConfigSaves.current === 0 && currentDraft.current !== currentSaved.current && (committed || feedbackTarget === "form")) {
        setAutoSaveResumeRevision((revision) => revision + 1);
      }
    }
  }

  function enqueueConfigSave(config: AppConfig, options?: AppSaveConfigOptions): Promise<AppSaveResult> {
    const baseDraft = currentDraft.current;
    return configSaveQueue.current.run(
      () => window.llmr!.saveConfig(config, options),
      (saved) => {
        const normalized = normalizeConfig(saved.config);
        const draft = normalizeConfig(reconcileSavedConfig(baseDraft, currentDraft.current, normalized));
        setConfigSnapshots(normalized, draft);
        showProfileStatuses(saved);
      }
    );
  }

  function showProfileStatuses(saved: AppSaveResult) {
    const { errors, notices } = profileStatusNotices(saved.statuses);
    if (errors.length > 0) setProfileActionError(errors.join(" "));
    if (notices.length > 0) showToast(notices.join(" "));
  }

  async function persistApiKeys(apiKeys: ApiKeyConfig[], setError: (message: string) => void): Promise<boolean> {
    const base = currentDraft.current.APIKEYS;
    if (!window.llmr) {
      setError("API key persistence is only available in the Electron app.");
      return false;
    }

    if (apiKeySaveBusy.current) return false;
    apiKeySaveBusy.current = true;
    try {
      if (!window.llmr.saveApiKeys) {
        throw new Error("This app build does not expose API key persistence. Rebuild and restart the Electron app.");
      }
      await configSaveQueue.current.run(
        () => window.llmr!.saveApiKeys(apiKeys, base),
        (saved) => {
          const normalized = normalizeConfig(saved.config);
          setConfigSnapshots(
            mergeSavedApiKeys(currentSaved.current, normalized),
            mergeSavedApiKeys(currentDraft.current, normalized)
          );
          showProfileStatuses(saved);
        }
      );
      setError("");
      return true;
    } catch (error) {
      setError(formatAppError(error));
      return false;
    } finally {
      apiKeySaveBusy.current = false;
    }
  }

  // Removing an owned gateway also removes the API key made for it, so that answer carries the keys too.
  async function persistAppsGateways(write: () => Promise<ManagedAppsGateway[] | AppsGatewayRemoval>): Promise<string | undefined> {
    try {
      await configSaveQueue.current.run(write, (answer) => {
        const { apiKeys, gateways } = Array.isArray(answer) ? { apiKeys: undefined, gateways: answer } : answer;
        const saved = apiKeys ? { ...currentSaved.current, APIKEYS: apiKeys } : currentSaved.current;
        const draft = apiKeys ? { ...currentDraft.current, APIKEYS: apiKeys } : currentDraft.current;
        const next = withSavedAppsGateways(saved, draft, gateways);
        setConfigSnapshots(next.saved, next.draft);
      });
      return undefined;
    } catch (error) {
      return formatAppError(error);
    }
  }

  function openAddApiKeyDialog() {
    setCreatedApiKey(undefined);
    setApiKeyDraft(createApiKeyDraft());
    setApiKeyError("");
    setApiKeyAddOpen(true);
  }

  function updateApiKeyDraft(patch: Partial<AddApiKeyDraft>) {
    setApiKeyDraft((current) => ({ ...current, ...patch }));
    setApiKeyError("");
  }

  function openEditApiKeyDialog(index: number) {
    const apiKey = apiKeys.find((item) => item.index === index);
    if (!apiKey) {
      return;
    }
    setApiKeyEditIndex(index);
    setApiKeyEditDraft(createApiKeyEditDraft(apiKey.key));
    setApiKeyError("");
  }

  function updateApiKeyEditDraft(patch: Partial<AddApiKeyDraft>) {
    setApiKeyEditDraft((current) => ({ ...current, ...patch }));
    setApiKeyError("");
  }

  async function submitApiKeyDraft() {
    if (!apiKeyDraft.name.trim()) {
      setApiKeyError("Name is required.");
      return;
    }
    if (!canSubmitApiKey) {
      setApiKeyError("Expiration is required.");
      return;
    }
    const apiKey = createGeneratedApiKey(apiKeyDraft);

    const next = buildConfigUpdate((config) => {
      const keys = normalizeApiKeys([...config.APIKEYS, apiKey], config.APIKEY);
      config.APIKEYS = keys;
      config.APIKEY = keys[0]?.key ?? "";
      return config;
    });
    if (await persistApiKeys(next.APIKEYS, setApiKeyError)) {
      setApiKeyAddOpen(false);
      setCreatedApiKey(apiKey);
    }
  }

  async function submitApiKeyEditDraft() {
    if (apiKeyEditIndex === undefined) {
      return;
    }
    if (!canSubmitApiKeyEdit) {
      setApiKeyError("Expiration is required.");
      return;
    }

    const next = buildConfigUpdate((config) => {
      const keys = normalizeApiKeys(config.APIKEYS, config.APIKEY).map((apiKey, index) =>
        index === apiKeyEditIndex ? updateApiKeyEditableConfig(apiKey, apiKeyEditDraft) : apiKey
      );
      config.APIKEYS = keys;
      config.APIKEY = keys[0]?.key ?? "";
      return config;
    });
    if (await persistApiKeys(next.APIKEYS, setApiKeyError)) {
      setApiKeyEditIndex(undefined);
    }
  }

  async function removeApiKey(index: number) {
    const next = buildConfigUpdate((config) => {
      const keys = normalizeApiKeys(config.APIKEYS, config.APIKEY).filter((_, itemIndex) => itemIndex !== index);
      config.APIKEYS = keys;
      config.APIKEY = keys[0]?.key ?? "";
      return config;
    });
    await persistApiKeys(next.APIKEYS, setApiKeyError);
  }

  function openAddProviderDialog() {
    if (!providerPresetsLoaded) {
      return;
    }
    providerProbeRequestId.current += 1;
    providerConnectivityRequestId.current += 1;
    setProviderEditIndex(undefined);
    setProviderImportOpen(false);
    setProviderImportPayload(undefined);
    setProviderDraft(createProviderDraft(draftConfig.Providers));
    setProviderProbe(undefined);
    setProviderConnectivityProbe(undefined);
    setProviderProbeError("");
    setProviderProbeLoading(false);
    setProviderConnectivityLoading(false);
    setProviderAddOpen(true);
  }

  function closeProviderDialog() {
    providerProbeRequestId.current += 1;
    setProviderAddOpen(false);
    setProviderEditIndex(undefined);
    setProviderImportOpen(false);
    setProviderImportPayload(undefined);
  }

  function openEditProviderDialog(index: number) {
    if (!providerPresetsLoaded) {
      return;
    }
    const provider = draftConfig.Providers[index];
    if (!provider) {
      return;
    }
    providerProbeRequestId.current += 1;
    providerConnectivityRequestId.current += 1;
    setProviderEditIndex(index);
    setProviderImportOpen(false);
    setProviderImportPayload(undefined);
    setProviderDraft(createProviderDraftFromProvider(provider));
    setProviderProbe(undefined);
    setProviderConnectivityProbe(undefined);
    setProviderProbeError("");
    setProviderProbeLoading(false);
    setProviderConnectivityLoading(false);
    setProviderAddOpen(true);
  }

  function openImportProviderDialog(payload: ProviderDeepLinkPayload) {
    if (!providerPresetsLoaded) {
      return;
    }
    providerProbeRequestId.current += 1;
    providerConnectivityRequestId.current += 1;
    setProviderEditIndex(undefined);
    setProviderImportOpen(true);
    setProviderImportPayload(payload);
    setProviderImportDetectPending(true);
    setProviderDraft(buildProviderImportDraft(payload, draftConfig.Providers));
    setProviderProbe(undefined);
    setProviderConnectivityProbe(undefined);
    setProviderProbeError("");
    setProviderProbeLoading(false);
    setProviderConnectivityLoading(false);
    setProviderDeepLinkRequest(undefined);
    setProviderDeepLinkError("");
    setProviderDeepLinkBusy(false);
    setProviderAddOpen(true);
  }

  async function detectImportedProvider() {
    const payload = providerImportPayload;
    if (!payload || providerProbeLoading) {
      return;
    }
    const requestId = providerProbeRequestId.current + 1;
    providerProbeRequestId.current = requestId;
    providerConnectivityRequestId.current += 1;
    setProviderProbeError("");
    setProviderProbeLoading(true);
    let nextPayload = payload;
    let catalogModelDisplayNames: Record<string, string> | undefined;
    let catalogModelMetadata: ProviderDeepLinkPayload["modelMetadata"] | undefined;
    if (nextPayload.models.length === 0) {
      const catalogModels = await resolveProviderDeepLinkCatalogModels(nextPayload);
      if (providerProbeRequestId.current !== requestId) {
        return;
      }
      catalogModelDisplayNames = catalogModels.modelDisplayNames;
      catalogModelMetadata = catalogModels.modelMetadata;
      if (catalogModels.models.length > 0) {
        nextPayload = {
          ...nextPayload,
          models: catalogModels.models
        };
      }
    }
    const probe = await probeProviderDeepLinkPayload(nextPayload);
    if (providerProbeRequestId.current !== requestId) {
      return;
    }
    if (nextPayload.apiKey?.trim() && probe?.models.length) {
      nextPayload = {
        ...nextPayload,
        models: probe.models
      };
    }

    const detectedDraft = buildProviderImportDraft(nextPayload, draftConfig.Providers, {
      modelDisplayNames: catalogModelDisplayNames,
      modelMetadata: catalogModelMetadata
    });
    setProviderImportPayload(nextPayload);
    setProviderDraft((current) => {
      const next = {
        ...current,
        catalogModelMetadata: detectedDraft.catalogModelMetadata,
        modelDescriptions: detectedDraft.modelDescriptions,
        modelDisplayNames: detectedDraft.modelDisplayNames,
        modelMetadata: detectedDraft.modelMetadata,
        modelsText: detectedDraft.modelsText
      };
      return probe ? applyProviderProbeResult(next, probe) : next;
    });
    setProviderProbe(probe);
    setProviderProbeLoading(false);
    setProviderImportDetectPending(false);
  }

  function updateProviderDraft(patch: Partial<AddProviderDraft>, resetProbe = false) {
    const shouldResetProtocolProbe = resetProbe && (
      patch.baseUrl !== undefined ||
      patch.presetId !== undefined ||
      patch.protocol !== undefined ||
      patch.protocolDetectionMode !== undefined
    );
    const shouldResetConnectivityProbe = resetProbe ||
      patch.apiKey !== undefined ||
      patch.baseUrl !== undefined ||
      patch.modelsText !== undefined ||
      patch.presetId !== undefined ||
      patch.protocol !== undefined ||
      patch.protocolDetectionMode !== undefined ||
      patch.selectedModels !== undefined ||
      patch.selectedProtocols !== undefined;

    setProviderDraft((current) => {
      const next = { ...current, ...patch };
      if (!shouldResetProtocolProbe) {
        return next;
      }
      if (patch.selectedModels !== undefined) {
        return next;
      }

      return {
        ...next,
        catalogModelMetadata: patch.catalogModelMetadata,
        modelDescriptions: patch.modelDescriptions ?? current.modelDescriptions,
        modelDisplayNames: patch.modelDisplayNames,
        modelMetadata: "modelMetadata" in patch ? patch.modelMetadata : current.modelMetadata,
        modelsText: mergeProviderModelLists(current.selectedModels, splitLines(next.modelsText)).join("\n"),
        selectedModels: [],
        selectedProtocols: patch.selectedProtocols ?? current.selectedProtocols
      };
    });
    setProviderProbeError("");
    if (patch.baseUrl !== undefined) {
      setProviderImportDetectPending(false);
    }
    if (shouldResetConnectivityProbe) {
      providerConnectivityRequestId.current += 1;
      setProviderConnectivityProbe(undefined);
      setProviderConnectivityLoading(false);
    }
    if (shouldResetProtocolProbe) {
      providerProbeRequestId.current += 1;
      setProviderProbe(undefined);
      setProviderProbeLoading(false);
    }
  }

  const claudeLoginProviderDraft = isClaudeLoginProviderDraft(
    providerDraft,
    draftConfig.providerPlugins,
    providerEditIndex === undefined ? undefined : draftConfig.Providers[providerEditIndex]
  );
  const localAgentLoginDraft = isLocalAgentLoginDraft(providerDraft, draftConfig.providerPlugins, providerEditIndex === undefined ? undefined : draftConfig.Providers[providerEditIndex]);

  useEffect(() => {
    const providerFormVisible = providerAddOpen || (activeView === "onboarding" && onboardingStep === "provider");
    if (!window.llmr || !providerFormVisible) {
      return;
    }
    // A deep-linked endpoint is untrusted: probe it only after the user clicks Detect.
    if (providerImportOpen && providerImportDetectPending) {
      return;
    }
    if (providerDraft.protocolDetectionMode === "manual") {
      providerProbeRequestId.current += 1;
      setProviderProbeError("");
      setProviderProbeLoading(false);
      return;
    }
    if (isLocalCodexProviderDraft(providerDraft)) {
      providerProbeRequestId.current += 1;
      const requestId = providerProbeRequestId.current;
      const inputKey = localCodexProviderDraftProbeKey(providerDraft);

      setProviderProbeError("");
      if (!window.llmr.probeLocalAgentProvider) {
        setProviderProbe(undefined);
        setProviderProbeLoading(false);
        return undefined;
      }
      setProviderProbeLoading(true);

      const timer = window.setTimeout(() => {
        void window.llmr?.probeLocalAgentProvider?.({ id: localCodexProviderId })
          .then((result) => {
            if (providerProbeRequestId.current !== requestId) {
              return;
            }
            setProviderProbe(result.probe);
            setProviderDraft((current) => {
              if (!isLocalCodexProviderDraft(current) || localCodexProviderDraftProbeKey(current) !== inputKey) {
                return current;
              }
              return applyProviderProbeResult(current, result.probe);
            });
          })
          .catch((error) => {
            if (providerProbeRequestId.current === requestId) {
              setProviderProbe(undefined);
              setProviderProbeError(formatAppError(error));
            }
          })
          .finally(() => {
            if (providerProbeRequestId.current === requestId) {
              setProviderProbeLoading(false);
            }
          });
      }, 350);

      return () => {
        window.clearTimeout(timer);
        if (providerProbeRequestId.current === requestId) {
          providerProbeRequestId.current += 1;
          setProviderProbeLoading(false);
        }
      };
    }
    // An edit draft carries no plugins, so an automatic probe would send only the placeholder key. A saved local login provider is asked on Refresh or Check.
    if (providerEditIndex !== undefined && localAgentLoginDraft) {
      providerProbeRequestId.current += 1;
      setProviderProbeError("");
      setProviderProbeLoading(false);
      return;
    }
    if (savedLoginAddressChanged(providerDraft, undefined)) {
      providerProbeRequestId.current += 1;
      setProviderProbe(undefined);
      setProviderProbeError(loginAddressChangedMessage(providerDraft));
      setProviderProbeLoading(false);
      return;
    }
    // Local agent imports authenticate through their plugins, so their models can be discovered.
    // The Claude login provider holds no login of its own, so there is nothing to probe.
    if ((providerDraft.providerPlugins.length > 0 && !hasLocalAgentLoginKey(providerDraft)) || claudeLoginProviderDraft) {
      providerProbeRequestId.current += 1;
      setProviderProbe(undefined);
      setProviderProbeError("");
      setProviderProbeLoading(false);
      return;
    }

    providerProbeRequestId.current += 1;
    const requestId = providerProbeRequestId.current;
    const candidates = providerProbeCandidates(providerDraft).filter(isProviderProbeCandidateReady);
    const draftProbeApiKey = providerConnectivityApiKeyFromDraft(providerDraft);
    const shouldDiscoverModels = Boolean(draftProbeApiKey);
    const probeMode = shouldDiscoverModels ? "models" : "protocols";
    const probeApiKey = shouldDiscoverModels ? draftProbeApiKey : "";
    const inputKey = providerProbeInputKey(candidates, probeApiKey, []);

    setProviderProbeError("");
    if (candidates.length === 0) {
      setProviderProbeLoading(false);
      return undefined;
    }
    setProviderProbeLoading(true);

    const timer = window.setTimeout(() => {
      void probeProviderCandidates(candidates, probeApiKey, [], { mode: probeMode, providerPlugins: providerDraft.providerPlugins })
        .then((result) => {
          if (providerProbeRequestId.current !== requestId) {
            return;
          }
          if (!result) {
            setProviderProbe(undefined);
            setProviderProbeError("Request failed.");
            return;
          }

          setProviderProbe(result.probe);
          setProviderDraft((current) => {
            const currentCandidates = providerProbeCandidates(current).filter(isProviderProbeCandidateReady);
            const currentDraftProbeApiKey = providerConnectivityApiKeyFromDraft(current);
            const currentShouldDiscoverModels = Boolean(currentDraftProbeApiKey);
            const currentProbeApiKey = currentShouldDiscoverModels ? currentDraftProbeApiKey : "";
            const currentKey = providerProbeInputKey(currentCandidates, currentProbeApiKey, []);
            if (currentKey !== inputKey) {
              return current;
            }
            return applyProviderProbeResult(current, result.probe);
          });

          // In "models" mode the probe still reports protocol support, so a rejected API key
          // surfaces here as unsupported protocols and an empty catalog. Report it instead of
          // leaving the model picker silently empty, but stay quiet when models were discovered
          // (a provider can expose a working catalog while a protocol probe endpoint 404s).
          if (!providerProbeHasSupportedProtocol(result.probe) && (probeMode !== "models" || result.probe.models.length === 0)) {
            const message = result.probe.protocols.find((item) => item.message)?.message || "Request failed.";
            setProviderProbeError(appErrorMessage(message));
          }
        })
        .catch((error) => {
          if (providerProbeRequestId.current === requestId) {
            setProviderProbe(undefined);
            setProviderProbeError(formatAppError(error));
          }
        })
        .finally(() => {
          if (providerProbeRequestId.current === requestId) {
            setProviderProbeLoading(false);
          }
        });
    }, 350);

    return () => {
      window.clearTimeout(timer);
      if (providerProbeRequestId.current === requestId) {
        providerProbeRequestId.current += 1;
        setProviderProbeLoading(false);
      }
    };
  }, [activeView, claudeLoginProviderDraft, localAgentLoginDraft, onboardingStep, providerAddOpen, providerDraft.apiKey, providerDraft.baseUrl, providerDraft.credentialMode, providerDraft.credentials, providerDraft.presetId, providerDraft.protocol, providerDraft.protocolDetectionMode, providerDraft.providerPlugins, providerEditIndex, providerImportDetectPending, providerImportOpen]);

  async function refreshProviderModels(): Promise<void> {
    if (providerProbeLoading) {
      return;
    }
    if (!window.llmr) {
      setProviderProbeError("Request failed.");
      return;
    }
    const existingProvider = providerEditIndex === undefined ? undefined : draftConfig.Providers[providerEditIndex];
    if (savedLoginAddressChanged(providerDraft, draftConfig.providerPlugins, existingProvider)) {
      setProviderProbeError(loginAddressChangedMessage(providerDraft));
      return;
    }

    providerProbeRequestId.current += 1;
    providerConnectivityRequestId.current += 1;
    const requestId = providerProbeRequestId.current;
    const refreshProtocols = providerDraft.protocolDetectionMode === "manual"
      ? uniqueProviderProtocols(providerDraft.selectedProtocols.length > 0 ? providerDraft.selectedProtocols : [providerDraft.protocol])
      : undefined;
    const refreshInputKey = providerRefreshModelsInputKey(providerDraft, refreshProtocols);

    setProviderProbeError("");
    setProviderConnectivityProbe(undefined);
    setProviderConnectivityLoading(false);
    setProviderProbeLoading(true);

    try {
      if (isLocalCodexProviderDraft(providerDraft)) {
        if (!window.llmr.probeLocalAgentProvider) {
          setProviderProbe(undefined);
          return;
        }
        const result = await window.llmr.probeLocalAgentProvider({ forceRefresh: true, id: localCodexProviderId });
        if (providerProbeRequestId.current !== requestId) {
          return;
        }
        setProviderProbe(result.probe);
        setProviderDraft((current) => {
          const currentProtocols = current.protocolDetectionMode === "manual"
            ? uniqueProviderProtocols(current.selectedProtocols.length > 0 ? current.selectedProtocols : [current.protocol])
            : undefined;
          if (!isLocalCodexProviderDraft(current) || providerRefreshModelsInputKey(current, currentProtocols) !== refreshInputKey) {
            return current;
          }
          return applyProviderProbeResult(current, result.probe);
        });
        return;
      }

      const candidates = providerProbeCandidates(providerDraft).filter(isProviderProbeCandidateReady);
      if (candidates.length === 0) {
        setProviderProbe(undefined);
        setProviderProbeError("No endpoint candidates available.");
        return;
      }

      const apiKey = providerConnectivityApiKeyFromDraft(providerDraft);
      const providerPlugins = providerConnectivityProviderPlugins(providerDraft, draftConfig.providerPlugins, existingProvider);
      const result = await probeProviderCandidates(candidates, apiKey, [], {
        forceRefresh: true,
        mode: "models",
        providerPlugins,
        protocols: refreshProtocols
      });
      if (providerProbeRequestId.current !== requestId) {
        return;
      }
      if (!result) {
        setProviderProbe(undefined);
        setProviderProbeError("Request failed.");
        return;
      }

      setProviderProbe(result.probe);
      setProviderDraft((current) => {
        const currentProtocols = current.protocolDetectionMode === "manual"
          ? uniqueProviderProtocols(current.selectedProtocols.length > 0 ? current.selectedProtocols : [current.protocol])
          : undefined;
        if (providerRefreshModelsInputKey(current, currentProtocols) !== refreshInputKey) {
          return current;
        }
        return applyProviderProbeResult(current, result.probe);
      });

      if (result.probe.models.length === 0 && !providerProbeHasSupportedProtocol(result.probe)) {
        const message = result.probe.protocols.find((item) => item.message)?.message || "Request failed.";
        setProviderProbeError(appErrorMessage(message));
      }
    } catch (error) {
      if (providerProbeRequestId.current === requestId) {
        setProviderProbe(undefined);
        setProviderProbeError(formatAppError(error));
      }
    } finally {
      if (providerProbeRequestId.current === requestId) {
        setProviderProbeLoading(false);
      }
    }
  }

  async function checkProviderDraft(modelsToCheck?: string[]): Promise<ProviderConnectivityCheckReport> {
    const emptyReport: ProviderConnectivityCheckReport = { failed: [], passed: [], results: [] };
    providerConnectivityRequestId.current += 1;
    const requestId = providerConnectivityRequestId.current;
    const apiKey = providerConnectivityApiKeyFromDraft(providerDraft);
    const models = mergeProviderModelLists(modelsToCheck ?? mergeProviderModelLists(providerDraft.selectedModels, splitLines(providerDraft.modelsText)));
    const protocols = providerDraft.selectedProtocols.length > 0 ? providerDraft.selectedProtocols : [providerDraft.protocol];
    const existingProvider = providerEditIndex === undefined ? undefined : draftConfig.Providers[providerEditIndex];
    const providerPlugins = providerConnectivityProviderPlugins(providerDraft, draftConfig.providerPlugins, existingProvider);
    const candidates = providerProbeCandidates(providerDraft)
      .map((candidate) => ({
        ...candidate,
        protocols: candidate.protocols.filter((protocol) => protocols.some((selected) => selected === protocol))
      }))
      .filter((candidate) => isProviderProbeCandidateReady(candidate) && candidate.protocols.length > 0);

    if (savedLoginAddressChanged(providerDraft, draftConfig.providerPlugins, existingProvider)) {
      setProviderProbeError(loginAddressChangedMessage(providerDraft));
      return emptyReport;
    }
    setProviderProbeError("");
    if (!window.llmr) {
      setProviderProbeError("Request failed.");
      return emptyReport;
    }
    if (candidates.length === 0) {
      setProviderProbeError("No endpoint candidates available.");
      return emptyReport;
    }
    if (models.length === 0) {
      setProviderProbeError("Select or enter at least one model.");
      return emptyReport;
    }
    const safetyIssue = providerProbeCandidatesApiKeySafetyIssue(
      candidates,
      apiKey,
      providerDraft.name,
      providerDraft.presetId
    );
    if (safetyIssue) {
      setProviderProbeError(appErrorMessage(safetyIssue.message));
      return emptyReport;
    }

    setProviderConnectivityLoading(true);
    try {
      const report = await window.llmr.checkProviderConnectivity({
        apiKey,
        candidates,
        forceRefresh: true,
        models,
        providerPlugins,
        protocols
      });
      if (providerConnectivityRequestId.current !== requestId) {
        return emptyReport;
      }

      setProviderConnectivityProbe(providerConnectivityProbeAfterCheck(report.probe));

      if (report.passed.length === 0) {
        setProviderProbeError(appErrorMessage(report.failed[0]?.message || "Request failed."));
      }
      return report;
    } catch (error) {
      if (providerConnectivityRequestId.current === requestId) {
        setProviderConnectivityProbe(providerConnectivityProbeAfterCheck());
        setProviderProbeError(formatAppError(error));
      }
      return emptyReport;
    } finally {
      if (providerConnectivityRequestId.current === requestId) {
        setProviderConnectivityLoading(false);
      }
    }
  }

  async function submitProviderDraft(): Promise<boolean> {
    if (providerProbeLoading || providerConnectivityLoading) {
      return false;
    }

    const probe = providerProbe;

    const usesCatalog = Boolean(probe?.models.length);
    const typedModels = splitLines(providerDraft.modelsText);
    const models = mergeProviderModelLists(providerDraft.selectedModels, typedModels);
    if (models.length === 0) {
      setProviderProbeError(usesCatalog ? "Select or enter at least one model." : "Enter at least one model.");
      return false;
    }

    const providerName = providerDraft.name.trim();
    if (isProviderNameDuplicate(draftConfig.Providers, providerName, providerEditIndex)) {
      setProviderProbeError("Provider name already exists.");
      return false;
    }

    const accountConfig = parseProviderAccountDraft(providerDraft);
    if (typeof accountConfig === "string") {
      setProviderProbeError(appErrorMessage(accountConfig));
      return false;
    }
    const useCredentialPool = providerDraft.credentialMode === "pool";
    const primaryApiKey = useCredentialPool ? "" : providerDraft.apiKey.trim();
    const credentials = useCredentialPool ? providerCredentialsFromDraft(providerDraft) : [];
    if (typeof credentials === "string") {
      setProviderProbeError(appErrorMessage(credentials));
      return false;
    }
    const manualProtocolDetection = providerDraft.protocolDetectionMode === "manual";
    const saveProbe = manualProtocolDetection ? undefined : probe;
    const selectableProtocols = providerSelectableProtocolsFromProbe(saveProbe);
    const selectedProtocols = providerDraft.selectedProtocols.length > 0
      ? manualProtocolDetection
        ? uniqueProviderProtocols(providerDraft.selectedProtocols)
        : providerDraft.selectedProtocols.filter((protocol) => !saveProbe || selectableProtocols.includes(protocol))
      : [];
    if ((manualProtocolDetection || selectableProtocols.length > 0) && selectedProtocols.length === 0) {
      setProviderProbeError("Select at least one protocol.");
      return false;
    }

    const protocolsToSave = selectedProtocols.length > 0 ? selectedProtocols : [saveProbe?.detectedProtocol ?? providerDraft.protocol];
    const fallbackProtocol = protocolsToSave.includes(providerDraft.protocol)
      ? providerDraft.protocol
      : protocolsToSave[0] ?? saveProbe?.detectedProtocol ?? providerDraft.protocol;
    const fallbackBaseUrl = providerGlobalBaseUrlForProbe(providerDraft.baseUrl, saveProbe, protocolsToSave);
    const modelDescriptions = modelDescriptionsForModels(providerDraft.modelDescriptions, models);
    const modelDisplayNames = modelDisplayNamesForModels(providerDraft.modelDisplayNames, models);
    const modelMetadata = modelMetadataForModels(providerDraft.modelMetadata, models);
    const existingProvider = providerEditIndex !== undefined ? draftConfig.Providers[providerEditIndex] : undefined;
    const capabilities = providerCapabilitiesForSave(
      providerCapabilitiesForProtocols(providerDraft.baseUrl, protocolsToSave, saveProbe, presetCapabilitiesFromDraft(providerDraft)),
      providerDraft.capabilities,
      existingProvider ? providerBaseUrl(existingProvider) : undefined,
      providerDraft.baseUrl
    );
    const primaryCapability =
      capabilities.find((capability) => capability.type === fallbackProtocol) ??
      capabilities.find((capability) => providerProtocolOptions.some((option) => option.value === capability.type));
    const protocol = primaryCapability && providerProtocolOptions.some((option) => option.value === primaryCapability.type)
      ? primaryCapability.type as GatewayProviderProtocol
      : fallbackProtocol;
    const baseUrl = fallbackBaseUrl;

    const keySafetyIssue = providerApiKeySafetyIssue({
      apiKey: primaryApiKey,
      baseUrl,
      name: providerName,
      presetId: providerDraft.presetId
    });
    if (keySafetyIssue) {
      setProviderProbeError(appErrorMessage(keySafetyIssue.message));
      return false;
    }
    for (const credential of credentials) {
      const credentialKeySafetyIssue = providerApiKeySafetyIssue({
        apiKey: credential.api_key || credential.apiKey || credential.apikey,
        baseUrl,
        name: providerName,
        presetId: providerDraft.presetId
      });
      if (credentialKeySafetyIssue) {
        setProviderProbeError(appErrorMessage(credentialKeySafetyIssue.message));
        return false;
      }
    }
    const identityIssue = providerIdentitySafetyIssue({
      baseUrl,
      name: providerName,
      presetId: providerDraft.presetId
    });
    if (identityIssue) {
      setProviderProbeError(appErrorMessage(identityIssue.message));
      return false;
    }

    const accountKeySafetyIssue = providerAccountApiKeySafetyIssue(accountConfig, {
      apiKey: primaryApiKey,
      baseUrl,
      providerName,
      providerPresetId: providerDraft.presetId
    });
    if (accountKeySafetyIssue) {
      setProviderProbeError(appErrorMessage(accountKeySafetyIssue.message));
      return false;
    }

    const extraBody = parseProviderExtraJsonDraft(providerDraft.extraBodyText, "extraBody");
    if (typeof extraBody === "string") {
      setProviderProbeError(appErrorMessage(extraBody));
      return false;
    }
    const extraHeaders = parseProviderExtraJsonDraft(providerDraft.extraHeadersText, "extraHeaders");
    if (typeof extraHeaders === "string") {
      setProviderProbeError(appErrorMessage(extraHeaders));
      return false;
    }

    const providerId = existingProvider?.id ?? providerNameSlug(providerName);
    const autoFetchKnownModels = providerAutoFetchKnownModelsForSave({
      currentModels: models,
      detectedModels: saveProbe?.models ?? probe?.models ?? [],
      draftKnownModels: providerDraft.autoFetchKnownModels,
      existingProvider,
      nextBaseUrl: baseUrl
    });
    const provider: GatewayProviderConfig = {
      ...providerManualFieldsForSave(existingProvider),
      api_base_url: normalizeProviderBaseUrl(baseUrl),
      api_key: primaryApiKey,
      autoFetchModels: providerDraft.autoFetchModels || undefined,
      autoFetchKnownModels,
      capabilities: capabilities.length > 0 ? capabilities : undefined,
      account: accountConfig,
      extraBody,
      extraHeaders,
      credentials: credentials.length > 0 ? credentials : undefined,
      enabled: existingProvider?.enabled === false ? false : undefined,
      icon: providerDraft.icon.trim() || undefined,
      id: providerId,
      loginId: providerLoginIdForSave(providerDraft, existingProvider),
      modelDescriptions,
      modelDisplayNames,
      modelMetadata,
      models,
      name: providerName,
      protocolDetectionMode: providerDraft.protocolDetectionMode === "manual" ? "manual" : undefined,
      supportsDeferredTools: providerSupportsDeferredToolsForSave(providerDraft),
      type: protocol
    };
    const importedProviderPlugins = materializeProviderPluginTemplates(providerDraft.providerPlugins, providerName, protocol, providerId);
    const wasImport = providerImportOpen;

    const next = buildConfigUpdate((config) => {
      if (providerEditIndex === undefined) {
        config.Providers.push(provider);
      } else {
        config.Providers[providerEditIndex] = provider;
      }
      config.providerPlugins = providerPluginsForSave(config.providerPlugins, existingProvider, provider.loginId, importedProviderPlugins);
      if (!config.preferredProvider) {
        config.preferredProvider = provider.name;
      }
      return existingProvider ? renameProviderReferences(config, existingProvider.name, provider.name) : config;
    });
    if (await persistConfig(next, setProviderProbeError, undefined, "form")) {
      setProviderEditIndex(undefined);
      setProviderImportOpen(false);
      setProviderImportPayload(undefined);
      setProviderAddOpen(false);
      if (wasImport) {
        showToast(`Imported provider ${provider.name}`.trim());
      }
      if (activeView === "onboarding") {
        setOnboardingStep(getDefaultOnboardingStep(next, onboardingReadiness));
      }
      return true;
    }
    return false;
  }

  async function confirmProviderDeepLinkImport() {
    const request = providerDeepLinkRequest;
    if (!request || providerDeepLinkBusy) {
      return;
    }

    if (request.provider) {
      openImportProviderDialog(request.provider);
      return;
    }

    setProviderDeepLinkBusy(true);
    setProviderDeepLinkError("");
    try {
      if (request.manifest) {
        if (!window.llmr?.fetchProviderManifest) {
          throw new Error("Request failed.");
        }
        const result = await window.llmr.fetchProviderManifest({ url: request.manifest.url });
        setProviderDeepLinkRequest({
          ...request,
          provider: result.provider
        });
        setProviderDeepLinkBusy(false);
        return;
      }

      setProviderDeepLinkBusy(false);
    } catch (error) {
      setProviderDeepLinkError(formatAppError(error));
      setProviderDeepLinkBusy(false);
    }
  }

  async function removeProvider(index: number): Promise<boolean> {
    const next = buildConfigUpdate((config) => {
      const removedProvider = config.Providers[index];
      config.Providers.splice(index, 1);
      config.providerPlugins = removeLocalAgentProviderPluginsForProvider(config.providerPlugins, removedProvider);
      return config;
    });
    setConfigDraft(next);
    return persistConfig(next, setActionError);
  }

  function setProviderEnabled(index: number, enabled: boolean) {
    const next = buildConfigUpdate((config) => {
      const provider = config.Providers[index];
      if (!provider) {
        return config;
      }
      config.Providers[index] = {
        ...provider,
        enabled: enabled ? undefined : false
      };
      return config;
    });
    setConfigDraft(next);
    void persistConfig(next, setActionError);
  }

  function updateProviderModelDescription(providerIndex: number, model: string, description: string) {
    const next = buildConfigUpdate((config) => {
      const provider = config.Providers[providerIndex];
      const models = provider ? mergeProviderModelLists(provider.models) : [];
      if (!provider || !models.includes(model)) {
        return config;
      }
      const descriptions = { ...(provider.modelDescriptions ?? {}) };
      const trimmed = description.trim();
      if (trimmed) {
        descriptions[model] = trimmed;
      } else {
        delete descriptions[model];
      }
      provider.modelDescriptions = modelDescriptionsForModels(descriptions, models);
      return config;
    });
    setConfigDraft(next);
    void persistConfig(next, setActionError);
  }

  async function confirmProviderDelete() {
    if (providerDeleteIndex === undefined) {
      return;
    }
    const index = providerDeleteIndex;
    // The draft already lost the provider, so a failed save must not leave the dialog pointing at the next one.
    setProviderDeleteIndex(undefined);
    await removeProvider(index);
  }

  function openAddRoutingRuleDialog() {
    setRoutingEditIndex(undefined);
    setRoutingRuleDraft(createRoutingRuleDraft(draftConfig));
    setRoutingAddOpen(true);
  }

  function openEditRoutingRuleDialog(index: number) {
    const rule = draftConfig.Router.rules[index];
    if (!rule) {
      return;
    }
    setRoutingEditIndex(index);
    setRoutingRuleDraft(createRoutingRuleDraftFromRule(rule, draftConfig));
    setRoutingAddOpen(true);
  }

  function updateRoutingRuleDraft(patch: Partial<AddRoutingRuleDraft>) {
    setRoutingRuleDraft((current) => ({ ...current, ...patch }));
  }

  function submitRoutingRuleDraft() {
    if (!canSubmitRoutingRule) {
      return;
    }

    const rule = routingRuleFromDraft(
      routingRuleDraft,
      draftConfig.Router.rules,
      routingEditIndex === undefined ? undefined : draftConfig.Router.rules[routingEditIndex]
    );

    updateConfig((config) => {
      if (routingEditIndex === undefined) {
        config.Router.rules = [...config.Router.rules, rule];
      } else {
        config.Router.rules[routingEditIndex] = rule;
      }
      return config;
    });
    setRoutingEditIndex(undefined);
    setRoutingAddOpen(false);
  }

  function updateRoutingRule(index: number, patch: Partial<RouterRule>) {
    updateConfig((config) => {
      config.Router.rules = config.Router.rules.map((rule, ruleIndex) =>
        ruleIndex === index ? { ...rule, ...patch } : rule
      );
      return config;
    });
  }

  function moveRoutingRule(index: number, direction: -1 | 1) {
    updateConfig((config) => {
      const nextIndex = index + direction;
      if (nextIndex < 0 || nextIndex >= config.Router.rules.length) {
        return config;
      }
      const rules = [...config.Router.rules];
      const [rule] = rules.splice(index, 1);
      rules.splice(nextIndex, 0, rule);
      config.Router.rules = rules;
      return config;
    });
  }

  function removeRoutingRule(index: number) {
    updateConfig((config) => {
      config.Router.rules.splice(index, 1);
      return config;
    });
  }

  function confirmRoutingRuleDelete() {
    if (routingDeleteIndex === undefined) {
      return;
    }
    removeRoutingRule(routingDeleteIndex);
    setRoutingDeleteIndex(undefined);
  }

  function openAddVirtualModelDialog() {
    setVirtualModelEditIndex(undefined);
    setVirtualModelDraft(createVirtualModelDraft(draftConfig));
    setVirtualModelError("");
    setVirtualModelDialogOpen(true);
  }

  function openEditVirtualModelDialog(index: number) {
    const profile = draftConfig.virtualModelProfiles?.[index];
    if (!profile) {
      return;
    }
    setVirtualModelEditIndex(index);
    setVirtualModelDraft(createVirtualModelDraftFromProfile(profile, draftConfig));
    setVirtualModelError("");
    setVirtualModelDialogOpen(true);
  }

  function updateVirtualModelDraft(patch: Partial<VirtualModelDraft>) {
    setVirtualModelDraft((current) => normalizeVirtualModelDraftPatch(current, patch));
    setVirtualModelError("");
  }

  function submitVirtualModelDraft() {
    if (virtualModelValidationError) {
      setVirtualModelError(virtualModelValidationMessage);
      return;
    }

    updateConfig((config) => {
      const values = [...(config.virtualModelProfiles ?? [])];
      const previousProfile = virtualModelEditIndex === undefined ? undefined : values[virtualModelEditIndex];
      const profile = virtualModelProfileFromDraft(virtualModelDraft, values, virtualModelEditIndex);
      const previousMcpServerName = previousProfile ? fusionCustomToolConfigFromProfile(previousProfile)?.mcpServerName : undefined;
      if (virtualModelEditIndex === undefined) {
        values.push(profile);
      } else {
        values[virtualModelEditIndex] = profile;
      }
      config.virtualModelProfiles = values;
      config.mediaTools.enabled = virtualModelProfilesUseMediaTools(values);
      const existingMcpServers = [...(config.agent?.mcpServers ?? [])];
      const replacementIndex = previousMcpServerName
        ? existingMcpServers.findIndex((server) => server.name === previousMcpServerName)
        : existingMcpServers.findIndex((server) => server.name === virtualModelDraft.customMcpServer.name.trim());
      const customMcpServer = fusionCustomMcpServerFromDraft(virtualModelDraft, existingMcpServers, replacementIndex >= 0 ? replacementIndex : undefined);
      if (customMcpServer) {
        if (replacementIndex >= 0) {
          existingMcpServers[replacementIndex] = customMcpServer;
        } else {
          existingMcpServers.push(customMcpServer);
        }
      } else if (previousMcpServerName && replacementIndex >= 0) {
        existingMcpServers.splice(replacementIndex, 1);
      }
      config.agent = {
        ...(config.agent ?? { mcpServers: [] }),
        mcpServers: existingMcpServers
      };
      return config;
    });
    setVirtualModelEditIndex(undefined);
    setVirtualModelDialogOpen(false);
    setVirtualModelError("");
  }

  function setVirtualModelEnabled(index: number, enabled: boolean) {
    updateConfig((config) => {
      const values = [...(config.virtualModelProfiles ?? [])];
      const item = values[index];
      if (!item) {
        return config;
      }
      values[index] = { ...item, enabled };
      config.virtualModelProfiles = values;
      config.mediaTools.enabled = virtualModelProfilesUseMediaTools(values);
      return config;
    });
  }

  function removeVirtualModel(index: number) {
    updateConfig((config) => {
      config.virtualModelProfiles = (config.virtualModelProfiles ?? []).filter((_, itemIndex) => itemIndex !== index);
      config.mediaTools.enabled = virtualModelProfilesUseMediaTools(config.virtualModelProfiles);
      return config;
    });
  }

  function openInstallExtensionDialog() {
    setExtensionInstallDraft(createExtensionInstallDraft());
    setExtensionInstallError("");
    setExtensionInstallOpen(true);
  }

  function updateExtensionInstallDraft(patch: Partial<ExtensionInstallDraft>) {
    setExtensionInstallError("");
    setExtensionInstallDraft((current) => ({ ...current, ...patch }));
  }

  async function chooseLocalExtensionDirectory() {
    if (!window.llmr?.selectPluginDirectory) {
      setActionError("Local plugin selection is available in the Electron app.");
      return;
    }

    try {
      const selection = await window.llmr.selectPluginDirectory();
      if (!selection) {
        return;
      }
      const candidate = {
        apps: selection.apps,
        dependencies: selection.dependencies,
        id: selection.id,
        modulePath: selection.modulePath,
        name: selection.name || selection.id,
        permissions: selection.permissions,
        surfaces: selection.surfaces
      };
      setExtensionInstallDraft((current) => ({
        ...current,
        apps: candidate.apps,
        dependencies: candidate.dependencies,
        key: candidate.id,
        marketplaceId: "",
        modulePath: candidate.modulePath,
        permissions: candidate.permissions,
        selectedName: candidate.name,
        surfaces: candidate.surfaces
      }));
      installExtensionCandidate(candidate);
    } catch (error) {
      setActionError(formatAppError(error));
    }
  }

  function submitExtensionInstallDraft() {
    installExtensionCandidate({
      apps: extensionInstallDraft.apps,
      dependencies: extensionInstallDraft.dependencies,
      id: extensionInstallDraft.key,
      modulePath: extensionInstallDraft.modulePath,
      name: extensionInstallDraft.selectedName,
      permissions: extensionInstallDraft.permissions,
      surfaces: extensionInstallDraft.surfaces
    });
  }

  function installExtensionCandidate(candidate: PluginInstallCandidate) {
    if (!canInstallExtensionCandidate(candidate)) {
      return;
    }

    const normalizedCandidate = {
      ...candidate,
      id: candidate.id.trim(),
      modulePath: candidate.modulePath.trim()
    };
    const installPlan = resolvePluginInstallPlan(normalizedCandidate, pluginMarketplace, draftConfig.plugins ?? []);
    if (installPlan.missing.length > 0) {
      setExtensionInstallError(missingPluginDependenciesMessage(installPlan.missing, pluginMarketplace));
      return;
    }

    updateConfig((config) => {
      const existingIds = new Set((config.plugins ?? []).map((plugin) => plugin.id));
      const pluginsToAdd = installPlan.items
        .filter((item) => !existingIds.has(item.id))
        .map((item) => ({
          ...(item.apps?.length ? { apps: item.apps } : {}),
          enabled: true,
          id: item.id,
          ...(item.modulePath.trim() ? { module: item.modulePath.trim() } : {}),
          ...(item.permissions?.length ? { permissions: item.permissions } : {}),
          ...(item.surfaces ? { surfaces: item.surfaces } : {})
        }));
      config.plugins = [...(config.plugins ?? []), ...pluginsToAdd];
      return config;
    });
    setActionError("");
    setExtensionInstallError("");

    setExtensionInstallOpen(false);
  }

  async function openExtensionApp(index: number, appId?: string) {
    const plugin = draftConfig.plugins[index];
    if (!plugin?.id) {
      setActionError("Plugin app is not configured or enabled.");
      return;
    }
    if (!window.llmr?.openPluginApp) {
      setActionError("Plugin apps can be opened from the Electron app.");
      return;
    }

    try {
      if (!await persistConfig(draftConfig, setActionError)) {
        return;
      }
      await window.llmr.openPluginApp(plugin.id, appId);
      setActionError("");
    } catch (error) {
      setActionError(formatAppError(error));
    }
  }

  function removeExtension(source: ExtensionSource, index: number, groupIndexes?: number[]) {
    const indexes = new Set(extensionActionIndexes(index, groupIndexes));
    updateConfig((config) => {
      if (source === "plugins") {
        config.plugins = (config.plugins ?? []).filter((_, itemIndex) => !indexes.has(itemIndex));
      } else {
        config.providerPlugins = (config.providerPlugins ?? []).filter((_, itemIndex) => !indexes.has(itemIndex));
      }
      return config;
    });
  }

  function confirmExtensionDelete() {
    if (!extensionDeleteTarget) {
      return;
    }
    removeExtension(extensionDeleteTarget.source, extensionDeleteTarget.index, extensionDeleteTarget.groupIndexes);
    setExtensionDeleteTarget(undefined);
  }

  function openConfigureExtension(source: ExtensionSource, index: number) {
    if (source !== "plugins") {
      return;
    }
    const item = draftConfig.plugins[index];
    if (!item) {
      return;
    }
    setPluginSettingsDraft(createPluginSettingsDraft(item));
    setPluginSettingsError("");
    setExtensionConfigTarget({ index });
  }

  function updatePluginSettingsDraft(patch: Partial<PluginSettingsDraft>) {
    setPluginSettingsDraft((current) => ({ ...current, ...patch }));
    setPluginSettingsError("");
  }

  function submitPluginSettingsDraft() {
    if (!extensionConfigTarget) {
      return;
    }

    const settingsResult = pluginConfigPatchFromSettingsDraft(
      draftConfig.plugins[extensionConfigTarget.index]?.config,
      pluginSettingsDraft
    );
    if (!settingsResult.ok) {
      setPluginSettingsError(settingsResult.message);
      return;
    }

    updateConfig((config) => {
      const values = [...(config.plugins ?? [])];
      const item = values[extensionConfigTarget.index];
      if (!item) {
        return config;
      }
      values[extensionConfigTarget.index] = {
        ...item,
        ...settingsResult.value
      };
      config.plugins = values;
      return config;
    });
    setExtensionConfigTarget(undefined);
    setPluginSettingsError("");
  }

  function setExtensionEnabled(source: ExtensionSource, index: number, enabled: boolean, groupIndexes?: number[]) {
    const indexes = new Set(extensionActionIndexes(index, groupIndexes));
    updateConfig((config) => {
      if (source === "plugins") {
        const values = [...(config.plugins ?? [])];
        for (const itemIndex of indexes) {
          const item = values[itemIndex];
          if (!item) {
            continue;
          }
          values[itemIndex] = { ...item, enabled };
        }
        config.plugins = values;
        return config;
      }

      if (source === "providerPlugins") {
        const values = [...(config.providerPlugins ?? [])];
        for (const itemIndex of indexes) {
          const item = values[itemIndex];
          if (!isPlainRecord(item)) {
            continue;
          }
          values[itemIndex] = { ...item, enabled };
        }
        config.providerPlugins = values;
        return config;
      }
      return config;
    });
  }

  function changeThemePreference(value: string) {
    const theme = normalizeThemePreference(value);
    const previousTheme = themePreference;
    setThemePreference(theme);

    if (!window.llmr?.setThemePreference) {
      updateConfig((config) => ({
        ...config,
        theme
      }));
      return;
    }

    const requestId = themePreferenceRequestId.current + 1;
    themePreferenceRequestId.current = requestId;
    void window.llmr.setThemePreference(theme)
      .then((savedTheme) => {
        if (themePreferenceRequestId.current !== requestId) {
          return;
        }
        setThemePreference(savedTheme);
        setActionError("");
      })
      .catch((error) => {
        if (themePreferenceRequestId.current !== requestId) {
          return;
        }
        setThemePreference(previousTheme);
        setActionError(formatAppError(error));
      });
  }

  function changeLaunchAtLogin(launchAtLogin: boolean) {
    updateConfig((config) => ({
      ...config,
      launchAtLogin
    }));
  }

  function changeTrayIconPreference(value: string) {
    const trayIcon = normalizeTrayIconPreference(value);
    if (trayIcon === "progress" && !normalizeTrayBalanceProgressConfig(draftConfig.trayBalanceProgress)) {
      return;
    }
    updateConfig((config) => ({
      ...config,
      trayIcon
    }));
  }

  function changeTrayShowTokenRate(trayShowTokenRate: boolean) {
    updateConfig((config) => ({
      ...config,
      trayShowTokenRate
    }));
  }

  function changeTrayBalanceProgress(config: TrayBalanceProgressConfig) {
    const trayBalanceProgress = normalizeTrayBalanceProgressConfig(config);
    updateConfig((current) => ({
      ...current,
      trayBalanceProgress,
      trayIcon: trayBalanceProgress ? "progress" : current.trayIcon === "progress" ? "random" : current.trayIcon
    }));
  }

  function changeTrayWidgets(widgets: TrayWidgetConfig[]) {
    const trayWidgets = normalizeTrayWidgets(widgets);
    updateConfig((config) => ({
      ...config,
      trayWidgets,
      trayWindowModules: normalizeTrayWindowModules([...trayWidgets.map((widget) => widget.type), "footer"])
    }));
  }

  function changeBotConfigs(botConfigs: BotGatewaySavedConfig[]) {
    const normalizedBotConfigs = normalizeBotGatewaySavedConfigs(botConfigs);
    const validIds = new Set(normalizedBotConfigs.map((config) => config.id));
    updateConfig((config) => ({
      ...config,
      botConfigs: normalizedBotConfigs,
      profile: {
        ...config.profile,
        profiles: config.profile.profiles.map((profile) =>
          profile.botConfigId && !validIds.has(profile.botConfigId)
            ? removeProfileBotReference(profile)
            : profile
        )
      }
    }));
  }

  function changeObservabilityConfig(patch: Partial<AppConfig["observability"]>) {
    updateConfig((config) => ({
      ...config,
      observability: normalizeObservabilityConfig({
        ...config.observability,
        ...patch
      })
    }));
  }

  function changeProxyConfig(patch: Partial<AppConfig["proxy"]>) {
    updateConfig((config) => ({
      ...config,
      proxy: normalizeProxyConfig({
        ...config.proxy,
        ...patch,
        upstream: {
          ...config.proxy.upstream,
          ...(patch.upstream ?? {}),
          custom: {
            ...config.proxy.upstream.custom,
            ...(patch.upstream?.custom ?? {})
          }
        }
      })
    }));
  }

  function changeToolHubConfig(patch: Partial<AppConfig["toolHub"]>) {
    updateConfig((config) => ({
      ...config,
      toolHub: normalizeToolHubConfig({
        ...config.toolHub,
        ...patch,
        llm: {
          ...config.toolHub.llm,
          ...(patch.llm ?? {})
        }
      })
    }));
  }

  function openBotSettingsWithAddDialog() {
    setSettingsInitialPage("bots");
    setSettingsBotAddRequestKey((current) => current + 1);
    setSettingsOpen(true);
  }

  function openSettingsDialog() {
    setSettingsInitialPage("appearance");
    setSettingsOpen(true);
  }

  function openGeneralSettingsDialog() {
    setSettingsInitialPage("general");
    setSettingsOpen(true);
  }

  function changeOverviewWidgets(widgets: OverviewWidgetConfig[]) {
    updateConfig((config) => ({
      ...config,
      overviewWidgets: normalizeOverviewWidgets(widgets)
    }));
  }

  async function completeOnboarding() {
    if (window.llmr) {
      try {
        await window.llmr.setOnboardingFinished();
      } catch (error) {
        setActionError(formatAppError(error));
        return;
      }
    }
    setOnboardingFinished(true);
    setOnboardingProfileConfirmed(true);
    setActiveView("overview");
  }

  function selectNavigationItem(id: NavigationId) {
    setActiveView(id);
  }

  async function toggleGatewayService() {
    if (!window.llmr) {
      setActionError("Service control is available in the Electron app.");
      return;
    }

    const shouldStop = gatewayStatus.state === "running" || gatewayStatus.state === "starting";
    setGatewayActionTargetActive(!shouldStop);
    setGatewayActionBusy(true);
    setActionError("");
    setActionMessage("");
    try {
      const status = shouldStop ? await window.llmr.stopGateway() : await window.llmr.startGateway();
      setGatewayStatus(status);
      const nextProxyStatus = await window.llmr.getProxyStatus();
      setProxyStatus(nextProxyStatus);
      setActionMessage(appErrorMessage(gatewayServiceMessage(status, shouldStop)));
    } catch (error) {
      setActionError(formatAppError(error));
    } finally {
      setGatewayActionBusy(false);
      setGatewayActionTargetActive(undefined);
    }
  }

  async function refreshProxyNetworkCaptures() {
    if (!window.llmr) {
      setProxyNetworkSnapshot(fallbackProxyNetworkSnapshot);
      return;
    }
    setProxyNetworkSnapshot(await window.llmr.getProxyNetworkCaptures());
  }

  async function refreshRequestLogs() {
    if (!requestLogsEnabled) {
      setRequestLogPage(createEmptyRequestLogPage(requestLogFilter));
      setRequestLogError("");
      setRequestLogLoading(false);
      return;
    }
    if (!window.llmr) {
      setRequestLogPage(createEmptyRequestLogPage(requestLogFilter));
      return;
    }

    setRequestLogLoading(true);
    try {
      setRequestLogPage(await window.llmr.getRequestLogs(requestLogFilter));
      setRequestLogError("");
    } catch (error) {
      setRequestLogError(formatAppError(error));
    } finally {
      setRequestLogLoading(false);
    }
  }

  async function refreshAgentAnalysis() {
    if (!agentAnalysisEnabled) {
      setAgentAnalysis(createEmptyAgentAnalysis(agentAnalysisRange));
      setAgentAnalysisError("");
      setAgentAnalysisLoading(false);
      return;
    }
    if (!window.llmr) {
      setAgentAnalysis(createEmptyAgentAnalysis(agentAnalysisRange));
      return;
    }

    setAgentAnalysisLoading(true);
    try {
      setAgentAnalysis(await window.llmr.getAgentAnalysis({
        agent: agentAnalysisAgent,
        range: agentAnalysisRange,
        sessionAgent: agentAnalysisSession?.agent,
        sessionId: agentAnalysisSession?.id
      }));
      setAgentAnalysisError("");
    } catch (error) {
      setAgentAnalysisError(formatAppError(error));
    } finally {
      setAgentAnalysisLoading(false);
    }
  }

  function updateRequestLogFilter(patch: RequestLogListFilter, resetPage = true) {
    setRequestLogFilter((current) => ({
      ...current,
      ...patch,
      page: resetPage ? 1 : patch.page ?? current.page
    }));
  }

  function updateAgentAnalysisAgent(value: AgentFilterValue) {
    setAgentAnalysisAgent(value);
    setAgentAnalysisSession(undefined);
  }

  function updateAgentAnalysisRange(value: UsageStatsRange) {
    setAgentAnalysisRange(value);
    setAgentAnalysisSession(undefined);
  }

  async function clearProxyNetworkCaptures() {
    if (!window.llmr) {
      setProxyNetworkSnapshot(fallbackProxyNetworkSnapshot);
      return;
    }
    setProxyNetworkSnapshot(await window.llmr.clearProxyNetworkCaptures());
  }

  async function setProxyNetworkCaptureEnabled(enabled: boolean) {
    updateConfig((next) => ({ ...next, proxy: { ...next.proxy, captureNetwork: enabled } }));
    setProxyNetworkSnapshot((current) => ({ ...current, captureEnabled: enabled }));
    if (!enabled && activeView === "networking") {
      setActiveView("overview");
    }
    if (!window.llmr) {
      return;
    }
    try {
      setProxyNetworkSnapshot(await window.llmr.setProxyNetworkCaptureEnabled(enabled));
      setActionError("");
    } catch (error) {
      setActionError(formatAppError(error));
    }
  }

  function openAddProfileDialog(agent: ProfileConfig["agent"] = profileAgentTab) {
    setProfileAgentTab(agent);
    setProfileDraft(profileDraftWithDetectedAppPath(createProfileDraft(agent), appInfo.chatgptAppPath, appInfo.opencodeAppPath, appInfo.workbuddyAppPath));
    setProfileActionError("");
    setProfileAddOpen(true);
  }

  function openEditProfileDialog(index: number) {
    const profile = draftConfig.profile.profiles[index];
    if (!profile) {
      return;
    }
    setProfileEditIndex(index);
    setProfileEditDraft(profileDraftWithDetectedAppPath(
      createProfileDraftFromProfile(profile, draftConfig.botConfigs),
      appInfo.chatgptAppPath,
      appInfo.opencodeAppPath,
      appInfo.workbuddyAppPath
    ));
    setProfileActionError("");
  }

  async function copyProfileCliCommand(index: number) {
    const profile = draftConfig.profile.profiles[index];
    if (!profile?.enabled || !profileOpenSurfaces(profile).includes("cli") || profileActionBusy) {
      return;
    }

    setProfileActionError("");
    setProfileActionBusy({ profileId: profile.id, surface: "cli" });
    try {
      let saveError = "";
      const setSaveError = (message: string) => {
        saveError = message;
        setProfileActionError(message);
      };
      if (!(await persistConfig(draftConfig, setSaveError))) {
        if (!saveError) {
          setProfileActionError("Failed to save profile before copying.");
        }
        return;
      }

      let command = profileOpenCommandFallback(profile, "cli");
      if (window.llmr?.getProfileOpenCommand) {
        const result = await window.llmr.getProfileOpenCommand({ profileId: profile.id, surface: "cli" });
        command = result.command;
      }
      await copyTextToClipboard(command);
      showToast("Copied");
    } catch (error) {
      setProfileActionError(formatAppError(error));
    } finally {
      setProfileActionBusy((current) =>
        current?.profileId === profile.id && current.surface === "cli" ? undefined : current
      );
    }
  }

  async function openProfileAppFromList(index: number) {
    const profile = draftConfig.profile.profiles[index];
    if (!profile?.enabled || !profileOpenSurfaces(profile).includes("app") || profileActionBusy) {
      return;
    }

    setProfileActionError("");
    setProfileActionBusy({ profileId: profile.id, surface: "app" });
    try {
      let saveError = "";
      const setSaveError = (message: string) => {
        saveError = message;
        setProfileActionError(message);
      };
      if (!(await persistConfig(draftConfig, setSaveError, undefined, "silent"))) {
        if (!saveError) {
          setProfileActionError("Failed to save profile before opening.");
        }
        return;
      }

      if (!window.llmr?.openProfile) {
        setProfileActionError("Profile opening is only available in the Electron app.");
        return;
      }
      const result = await window.llmr.openProfile({ profileId: profile.id, surface: "app" });
      await refreshProfileRuntimeStatus();
      showToast(appErrorMessage(result.message));
    } catch (error) {
      setProfileActionError(formatAppError(error));
    } finally {
      setProfileActionBusy((current) =>
        current?.profileId === profile.id && current.surface === "app" ? undefined : current
      );
    }
  }

  async function stopProfileAppFromList(index: number) {
    const profile = draftConfig.profile.profiles[index];
    if (!profile?.enabled || !profileOpenSurfaces(profile).includes("app") || profileActionBusy) {
      return;
    }

    setProfileActionError("");
    setProfileActionBusy({ profileId: profile.id, surface: "app" });
    try {
      if (!window.llmr?.stopProfile) {
        setProfileActionError("Profile stopping is only available in the Electron app.");
        return;
      }
      const result = await window.llmr.stopProfile({ profileId: profile.id, surface: "app" });
      removeProfileRuntimeEntry(result.profileId, result.surface);
      await refreshProfileRuntimeStatus();
      showToast(appErrorMessage(result.message));
    } catch (error) {
      setProfileActionError(formatAppError(error));
    } finally {
      setProfileActionBusy((current) =>
        current?.profileId === profile.id && current.surface === "app" ? undefined : current
      );
    }
  }

  async function showProfileReadyDialog(profile: ProfileConfig) {
    if (!profile.enabled) {
      return;
    }
    const surfaces = profileOpenSurfaces(profile);
    const mode: "choose" | "cli" = surfaces.includes("app") && surfaces.includes("cli")
      ? "choose"
      : surfaces[0] === "cli"
        ? "cli"
        : "choose";
    if (!surfaces.includes("cli")) {
      setProfileOpenDialog({ busy: "", mode, profile });
      return;
    }

    const fallbackCommand = profileOpenCommandFallback(profile, "cli");
    setProfileOpenDialog({ busy: "cli", command: fallbackCommand, mode, profile });
    if (!window.llmr?.getProfileOpenCommand) {
      setProfileOpenDialog((current) => current?.profile.id === profile.id ? { ...current, busy: "" } : current);
      return;
    }
    try {
      const result = await window.llmr.getProfileOpenCommand({ profileId: profile.id, surface: "cli" });
      setProfileOpenDialog((current) => current?.profile.id === profile.id
        ? { ...current, busy: "", command: result.command, error: "" }
        : current);
    } catch (error) {
      setProfileOpenDialog((current) => current?.profile.id === profile.id
        ? { ...current, busy: "", error: formatAppError(error) }
        : current);
    }
  }

  async function openProfileApp(profile: ProfileConfig) {
    setProfileOpenDialog((current) => current?.profile.id === profile.id
      ? { ...current, busy: "app", error: "" }
      : { busy: "app", mode: "choose", profile });
    let saveError = "";
    const setSaveError = (message: string) => {
      saveError = message;
      setProfileActionError(message);
    };
    if (!(await persistConfig(draftConfig, setSaveError, undefined, "silent"))) {
      setProfileOpenDialog((current) => current?.profile.id === profile.id
        ? { ...current, busy: "", error: saveError || "Failed to save profile before opening." }
        : current);
      return;
    }
    if (!window.llmr?.openProfile) {
      setProfileOpenDialog((current) => current?.profile.id === profile.id
        ? { ...current, busy: "", error: "Profile opening is only available in the Electron app." }
        : current);
      return;
    }
    try {
      const result = await window.llmr.openProfile({ profileId: profile.id, surface: "app" });
      await refreshProfileRuntimeStatus();
      setProfileOpenDialog(undefined);
      showToast(appErrorMessage(result.message));
    } catch (error) {
      setProfileOpenDialog((current) => current?.profile.id === profile.id
        ? { ...current, busy: "", error: formatAppError(error) }
        : current);
    }
  }

  async function openProfileInTerminal(profile: ProfileConfig) {
    setProfileOpenDialog((current) => current?.profile.id === profile.id ? { ...current, busy: "cli", error: "" } : current);
    let saveError = "";
    if (!(await persistConfig(draftConfig, (message) => { saveError = message; }, undefined, "silent"))) {
      setProfileOpenDialog((current) => current?.profile.id === profile.id
        ? { ...current, busy: "", error: saveError || "Failed to save profile before opening." }
        : current);
      return;
    }
    try {
      if (!window.llmr?.openProfileInTerminal) {
        throw new Error("Opening a terminal is only available in the LLMR app.");
      }
      const result = await window.llmr.openProfileInTerminal({ profileId: profile.id, surface: "cli" });
      setProfileOpenDialog(undefined);
      showToast(appErrorMessage(result.message));
    } catch (error) {
      setProfileOpenDialog((current) => current?.profile.id === profile.id
        ? { ...current, busy: "", error: formatAppError(error) }
        : current);
    }
  }

  async function stopProfileApp(profile: ProfileConfig) {
    setProfileOpenDialog((current) => current?.profile.id === profile.id
      ? { ...current, busy: "app", error: "" }
      : current);
    if (!window.llmr?.stopProfile) {
      setProfileOpenDialog((current) => current?.profile.id === profile.id
        ? { ...current, busy: "", error: "Profile stopping is only available in the Electron app." }
        : current);
      return;
    }
    try {
      const result = await window.llmr.stopProfile({ profileId: profile.id, surface: "app" });
      removeProfileRuntimeEntry(result.profileId, result.surface);
      await refreshProfileRuntimeStatus();
      setProfileOpenDialog(undefined);
      showToast(appErrorMessage(result.message));
    } catch (error) {
      setProfileOpenDialog((current) => current?.profile.id === profile.id
        ? { ...current, busy: "", error: formatAppError(error) }
        : current);
    }
  }

  async function refreshProfileRuntimeStatus(): Promise<void> {
    if (!window.llmr?.getProfileRuntimeStatus) {
      setProfileRuntimeStatus((current) => preserveEqualPollingSnapshot(current, { profiles: [] }));
      return;
    }
    try {
      const next = await window.llmr.getProfileRuntimeStatus();
      clearPollFailure("profile runtime status");
      setProfileRuntimeStatus((current) => preserveEqualPollingSnapshot(current, next));
    } catch (error) {
      setProfileRuntimeStatus((current) => preserveEqualPollingSnapshot(current, { profiles: [] }));
      reportPollFailure("profile runtime status", error);
    }
  }

  function removeProfileRuntimeEntry(profileId: string, surface: ProfileOpenSurface) {
    setProfileRuntimeStatus((current) => ({
      profiles: current.profiles.filter((entry) => entry.profileId !== profileId || entry.surface !== surface)
    }));
  }

  function updateProfileDraft(patch: Partial<AddProfileDraft>) {
    setProfileDraft((current) => {
      const next = { ...current, ...patch };
      if (patch.agent && patch.agent !== current.agent) {
        const name = current.name === profileAgentLabel(current.agent) ? undefined : next.name;
        return profileDraftWithDetectedAppPath({
          ...createProfileDraft(patch.agent, name),
          envRows: profileEnvRowsForAgent(patch.agent, current.envRows)
        }, appInfo.chatgptAppPath, appInfo.opencodeAppPath, appInfo.workbuddyAppPath);
      }
      return next;
    });
    setProfileActionError("");
  }

  function updateProfileEditDraft(patch: Partial<AddProfileDraft>) {
    setProfileEditDraft((current) => {
      const next = { ...current, ...patch };
      if (patch.agent && patch.agent !== current.agent) {
        const name = current.name === profileAgentLabel(current.agent) ? undefined : next.name;
        return profileDraftWithDetectedAppPath({
          ...createProfileDraft(patch.agent, name),
          envRows: profileEnvRowsForAgent(patch.agent, current.envRows)
        }, appInfo.chatgptAppPath, appInfo.opencodeAppPath, appInfo.workbuddyAppPath);
      }
      return next;
    });
    setProfileActionError("");
  }

  async function submitProfileDraft(): Promise<boolean> {
    if (profileSubmitBusy) {
      return false;
    }
    if (!profileDraftHasModels) {
      setProfileActionError("This profile needs an enabled provider model it can use before it can be saved.");
      return false;
    }
    if (!canSubmitProfile) {
      setProfileActionError("Profile name, required target settings, and environment variable keys are required.");
      return false;
    }
    setProfileSubmitBusy("add");
    const onboardingIndex = activeView === "onboarding"
      ? onboardingProfileIndex(draftConfig.profile.profiles, profileDraft.agent)
      : -1;
    const existingProfile = onboardingIndex >= 0 ? draftConfig.profile.profiles[onboardingIndex] : undefined;
    const profile = profileConfigFromDraft(profileDraft, draftConfig.profile.profiles, existingProfile, draftConfig.botConfigs);
    setProfileAgentTab(profile.agent);
    const next = buildConfigUpdate((config) => ({
      ...config,
      profile: {
        ...config.profile,
        enabled: true,
        profiles: (() => {
          const profileIndex = onboardingIndex >= 0 && config.profile.profiles[onboardingIndex]
            ? onboardingIndex
            : config.profile.profiles.length;
          const profiles = activeView === "onboarding"
            ? withOnboardingProfile(config.profile.profiles, profileIndex, profile)
            : [...config.profile.profiles, profile];
          return enforceSingleEnabledGlobalProfilePerAgent(profiles, profileIndex);
        })()
      }
    }));
    try {
      if (!(await persistConfig(next, setProfileActionError, { applyProfile: true }, "form"))) {
        return false;
      }
      setProfileAddOpen(false);
      setProfileDraft(createProfileDraft());
      if (activeView === "onboarding") {
        setOnboardingProfileConfirmed(true);
        setOnboardingProfileSkipped(false);
        setOnboardingStep("enter");
      } else {
        void showProfileReadyDialog(profile);
      }
      return true;
    } finally {
      setProfileSubmitBusy("");
    }
  }

  async function submitProfileEditDraft(): Promise<boolean> {
    if (profileSubmitBusy) {
      return false;
    }
    if (profileEditIndex === undefined) {
      return false;
    }
    if (!profileEditDraftHasModels) {
      setProfileActionError("This profile needs an enabled provider model it can use before it can be saved.");
      return false;
    }
    if (!canSubmitProfileEdit) {
      setProfileActionError("Profile name, required target settings, and environment variable keys are required.");
      return false;
    }
    setProfileSubmitBusy("edit");
    const currentProfile = draftConfig.profile.profiles[profileEditIndex];
    if (!currentProfile) {
      setProfileSubmitBusy("");
      setProfileActionError("Profile no longer exists.");
      return false;
    }
    const nextProfile = profileConfigFromDraft(profileEditDraft, draftConfig.profile.profiles, currentProfile, draftConfig.botConfigs);
    setProfileAgentTab(nextProfile.agent);
    const next = buildConfigUpdate((config) => {
      const profiles = [...config.profile.profiles];
      profiles[profileEditIndex] = nextProfile;
      return {
        ...config,
        profile: {
          ...config.profile,
          profiles: enforceSingleEnabledGlobalProfilePerAgent(profiles, profileEditIndex)
        }
      };
    });
    try {
      if (!(await persistConfig(next, setProfileActionError, undefined, "form"))) {
        return false;
      }
      setProfileEditIndex(undefined);
      setProfileEditDraft(createProfileDraft());
      return true;
    } finally {
      setProfileSubmitBusy("");
    }
  }

  function updateProfileItem(index: number, patch: Partial<ProfileConfig>) {
    setProfileActionError("");
    updateConfig((next) => {
      const profiles = [...next.profile.profiles];
      const current = profiles[index];
      if (!current) {
        return next;
      }
      profiles[index] = normalizeProfileItem({ ...current, ...patch }, index);
      return {
        ...next,
        profile: {
          ...next.profile,
          profiles: enforceSingleEnabledGlobalProfilePerAgent(profiles, index)
        }
      };
    });
  }

  async function recoverGlobalProfile(index: number) {
    const profile = currentDraft.current.profile.profiles[index];
    if (!profile || !window.llmr || profileActionBusy) {
      return;
    }
    cancelPendingAutoSave();
    explicitConfigSaves.current += 1;
    setProfileActionBusy({ profileId: profile.id, surface: "cli" });
    setProfileActionError("");
    try {
      const result = await configSaveQueue.current.run(
        () => window.llmr!.recoverGlobalProfile(profile.id),
        (recovered) => {
          const saved = normalizeConfig(recovered.config);
          setConfigSnapshots(saved, normalizeConfig(reconcileRecoveredProfileConfig(currentSaved.current, currentDraft.current, saved, profile.id)));
        }
      );
      if (!result.status.ok) {
        throw new Error(result.status.message);
      }
      showToast(`${result.status.message} Reopen the agent.`);
    } catch (error) {
      setProfileActionError(formatAppError(error));
    } finally {
      explicitConfigSaves.current -= 1;
      setProfileActionBusy(undefined);
      setAutoSaveResumeRevision((revision) => revision + 1);
    }
  }

  function removeProfile(index: number) {
    updateConfig((next) => ({
      ...next,
      profile: {
        ...next.profile,
        profiles: next.profile.profiles.filter((_, itemIndex) => itemIndex !== index)
      }
    }));
  }

  function confirmProfileDelete() {
    if (profileDeleteIndex === undefined) {
      return;
    }
    removeProfile(profileDeleteIndex);
    setProfileDeleteIndex(undefined);
  }

  const persistenceFeedback = (
    <PersistenceFeedback
      actionError={actionError}
      disconnected={runtimeDisconnected}
      error={configSaveError}
      inline={settingsOpen}
      onDismissAction={() => setActionError("")}
      onRetry={() => void persistConfig(draftConfig, setActionError)}
      state={configSaveState}
    />
  );

  return (
    <LayoutGroup id="home-shell">
      <div className="relative flex h-full min-h-0 w-full min-w-0 overflow-hidden bg-background text-foreground max-[720px]:flex-col">
        {activeView === "onboarding" ? (
          <OnboardingLayout
            gatewayStartupError={gatewayStartupError}
            loaded={configLoaded && onboardingStatusLoaded && providerPresetsLoaded}
            onboarding={{
              activeStep: onboardingStep,
              agentOptions: profileAgentOptions,
              canSubmitProfile,
              canSubmitProvider,
              config: draftConfig,
              endpoint: gatewayEndpoint,
              existingProvider: providerEditIndex === undefined ? undefined : draftConfig.Providers[providerEditIndex],
              gatewayStatus,
              onCheckProvider: checkProviderDraft,
              onComplete: completeOnboarding,
              onRefreshProviderModels: refreshProviderModels,
              onChangeProfile: updateProfileDraft,
              onChangeProvider: updateProviderDraft,
              onSelectStep: (step) => {
                if (step === "profile") {
                  setOnboardingProfileSkipped(false);
                }
                setOnboardingStep(step);
              },
              onSkipProfile: () => {
                setOnboardingProfileSkipped(true);
                setOnboardingStep("enter");
              },
              onSubmitProfile: submitProfileDraft,
              onSubmitProvider: submitProviderDraft,
              profileDraft,
              profileError: profileActionError,
              providerDraft,
              providerError: providerProbeError,
              providerConnectivityLoading,
              providerConnectivityProbe,
              providerProbe,
              providerProbeLoading,
              readiness: onboardingReadiness
            }}
          />
        ) : (
          <MainLayout
            activeView={activeView}
            agentAnalysisEnabled={agentAnalysisEnabled}
            compactLayout={compactLayout}
            config={draftConfig}
            copy={copy}
            gatewayActionBusy={gatewayActionBusy}
            gatewayEndpoint={gatewayEndpoint}
            gatewayStartupError={gatewayStartupError}
            gatewayStatus={gatewayStatus}
            gatewayTargetActive={gatewayActionTargetActive}
            isMac={isMac}
            needsTrafficLightSafeArea={needsTrafficLightSafeArea}
            networkCaptureEnabled={networkCaptureEnabled}
            onOpenUpdate={openSidebarUpdateDialog}
            onOpenServerSettings={openGeneralSettingsDialog}
            onOpenSettings={openSettingsDialog}
            onSelectNavigationItem={selectNavigationItem}
            onToggleSidebar={() => setSidebarOpen((current) => !current)}
            requestLogsEnabled={requestLogsEnabled}
            shouldReduceMotion={shouldReduceMotion}
            sidebarOpen={sidebarOpen}
            toggleGatewayService={toggleGatewayService}
            updateActionBusy={Boolean(updateActionBusy)}
            updateStatus={updateDialogStatus}
            visibleNavigation={visibleNavigation}
            viewProps={{
              apiKeys: {
                addApiKey: openAddApiKeyDialog,
                apiKeys,
                editApiKey: openEditApiKeyDialog,
                error: apiKeyError,
                notify: showToast,
                removeApiKey
              },
              appsGateway: {
                config: draftConfig,
                onAddGateway: (draft) => persistAppsGateways(() => window.llmr!.addAppsGateway(draft)),
                onChangeKey: (write) => persistAppsGateways(write),
                onCreateOwnedGateway: (draft) => persistAppsGateways(() => window.llmr!.createOwnedAppsGateway(draft)),
                onRemoveGateway: (id) => persistAppsGateways(() => window.llmr!.removeAppsGateway(id))
              },
              extensions: {
                configureExtension: openConfigureExtension,
                config: draftConfig,
                installExtension: openInstallExtensionDialog,
                openExtensionApp: (index, appId) => void openExtensionApp(index, appId),
                removeExtension: (source, index, groupIndexes) => setExtensionDeleteTarget({ groupIndexes: extensionActionIndexes(index, groupIndexes), index, source }),
                setExtensionEnabled
              },
              logs: {
                enabled: requestLogsEnabled,
                error: requestLogError,
                filter: requestLogFilter,
                focusedRequestId: focusedRequestLogId,
                loading: requestLogLoading,
                onEnable: () => changeObservabilityConfig({ requestLogs: true }),
                onFocusedRequestHandled: () => setFocusedRequestLogId(undefined),
                page: requestLogPage,
                refreshLogs: () => void refreshRequestLogs(),
                refusedForKey: gatewayStatus.refusedForKey,
                retentionDays: draftConfig.observability.requestLogRetentionDays,
                updateFilter: updateRequestLogFilter
              },
              models: {
                config: draftConfig,
                updateModelDescription: updateProviderModelDescription
              },
              networking: {
                clearCaptures: () => void clearProxyNetworkCaptures(),
                proxyStatus,
                refreshCaptures: () => void refreshProxyNetworkCaptures(),
                setCaptureEnabled: (enabled) => void setProxyNetworkCaptureEnabled(enabled),
                snapshot: proxyNetworkSnapshot
              },
              observability: {
                agentFilter: agentAnalysisAgent,
                error: agentAnalysisError,
                loading: agentAnalysisLoading,
                range: agentAnalysisRange,
                refreshAnalysis: () => void refreshAgentAnalysis(),
                retentionDays: draftConfig.observability.requestLogRetentionDays,
                selectedSession: agentAnalysisSession,
                setAgentFilter: updateAgentAnalysisAgent,
                setRange: updateAgentAnalysisRange,
                setSelectedSession: setAgentAnalysisSession,
                snapshot: agentAnalysis
              },
              overview: {
                onConfigureProviderAccounts: () => selectNavigationItem("providers"),
                usageFilters: {
                  modelFilter: usageModelFilter,
                  providerFilter: usageProviderFilter,
                  providers: draftConfig.Providers,
                  setModelFilter: setUsageModelFilter,
                  setProviderFilter: setUsageProviderFilter
                },
                resetOverviewStatistics,
                onWidgetsChange: changeOverviewWidgets,
                overviewWidgets: normalizeOverviewWidgets(draftConfig.overviewWidgets),
                providerAccounts: providerAccountSnapshots,
                providerAccountRefreshing,
                refreshProviderAccounts: () => void refreshProviderAccountsNow(),
                setUsageRange,
                usageRange,
                usageStats
              },
              profile: {
                addProfile: openAddProfileDialog,
                agentOptions: profileAgentOptions,
                applyError: profileErrorText(profileActionError, gatewayStatus.profileApplyFailures),
                copyProfileCliCommand: (index) => void copyProfileCliCommand(index),
                config: draftConfig,
                editProfile: openEditProfileDialog,
                openProfileApp: (index) => void openProfileAppFromList(index),
                profileActionBusy,
                profileRuntimeStatus,
                recoverGlobalProfile: (index) => void recoverGlobalProfile(index),
                removeProfile: setProfileDeleteIndex,
                stopProfileApp: (index) => void stopProfileAppFromList(index),
                updateProfileItem
              },
              providers: {
                accountSnapshots: providerAccountSnapshots,
                addProvider: openAddProviderDialog,
                editProvider: openEditProviderDialog,
                notify: showToast,
                providers,
                removeProvider: setProviderDeleteIndex,
                setProviderEnabled
              },
              routing: {
                addRule: openAddRoutingRuleDialog,
                config: draftConfig,
                diagnostics: routeDiagnostics,
                editRule: openEditRoutingRuleDialog,
                moveRule: moveRoutingRule,
                providers: draftConfig.Providers,
                removeRule: setRoutingDeleteIndex,
                updateFallback: (fallback) => updateConfig((config) => {
                  config.Router.fallback = normalizeRouterFallbackConfig(fallback);
                  return config;
                }),
                updateRule: updateRoutingRule
              },
              virtualModels: {
                addVirtualModel: openAddVirtualModelDialog,
                editVirtualModel: openEditVirtualModelDialog,
                profiles: draftConfig.virtualModelProfiles ?? [],
                removeVirtualModel,
                setVirtualModelEnabled
              }
            }}
          />
        )}

        <AppDialogStack
          apiKeyAdd={apiKeyAddOpen ? {
            canSubmit: canSubmitApiKey,
            draft: apiKeyDraft,
            error: apiKeyError,
            onChange: updateApiKeyDraft,
            onClose: () => setApiKeyAddOpen(false),
            onSubmit: submitApiKeyDraft
          } : undefined}
          apiKeyCreated={createdApiKey ? {
            apiKeyName: createdApiKey.name?.trim() || "API key",
            apiKeyValue: createdApiKey.key,
            onClose: () => setCreatedApiKey(undefined)
          } : undefined}
          apiKeyEdit={apiKeyEditItem ? {
            canSubmit: canSubmitApiKeyEdit,
            draft: apiKeyEditDraft,
            error: apiKeyError,
            onChange: updateApiKeyEditDraft,
            onClose: () => setApiKeyEditIndex(undefined),
            onSubmit: submitApiKeyEditDraft,
            showTrustedForwarder: !apiKeyEditItem.key.id.startsWith("profile:")
          } : undefined}
          extensionDelete={extensionDeleteItem ? {
            extension: extensionDeleteItem,
            onClose: () => setExtensionDeleteTarget(undefined),
            onConfirm: confirmExtensionDelete
          } : undefined}
          extensionInstall={extensionInstallOpen ? {
            canSubmit: canInstallExtension,
            draft: extensionInstallDraft,
            error: extensionInstallError,
            marketplace: pluginMarketplace,
            onChange: updateExtensionInstallDraft,
            onChooseLocal: chooseLocalExtensionDirectory,
            onClose: () => setExtensionInstallOpen(false),
            onSubmit: submitExtensionInstallDraft
          } : undefined}
          extensionSettings={extensionConfigItem ? {
            draft: pluginSettingsDraft,
            error: pluginSettingsError,
            extension: extensionConfigItem,
            onChange: updatePluginSettingsDraft,
            onClose: () => setExtensionConfigTarget(undefined),
            onSubmit: submitPluginSettingsDraft
          } : undefined}
          profileAdd={profileAddOpen ? {
            agentOptions: profileAgentOptions,
            botConfigs: draftConfig.botConfigs,
            canSubmit: canSubmitProfile,
            draft: profileDraft,
            error: profileActionError,
            mode: "add",
            onChange: updateProfileDraft,
            onCreateBot: openBotSettingsWithAddDialog,
            onClose: () => setProfileAddOpen(false),
            providerPlugins: draftConfig.providerPlugins,
            providers: draftConfig.Providers,
            submitting: profileSubmitBusy === "add",
            virtualModelProfiles: draftConfig.virtualModelProfiles ?? [],
            onSubmit: submitProfileDraft
          } : undefined}
          profileDelete={profileDeleteItem ? {
            onClose: () => setProfileDeleteIndex(undefined),
            onConfirm: confirmProfileDelete,
            profile: profileDeleteItem
          } : undefined}
          profileEdit={profileEditIndex !== undefined ? {
            agentOptions: profileAgentOptions,
            botConfigs: draftConfig.botConfigs,
            canSubmit: canSubmitProfileEdit,
            draft: profileEditDraft,
            error: profileActionError,
            mode: "edit",
            onChange: updateProfileEditDraft,
            onCreateBot: openBotSettingsWithAddDialog,
            onClose: () => {
              setProfileEditIndex(undefined);
              setProfileActionError("");
            },
            providerPlugins: draftConfig.providerPlugins,
            providers: draftConfig.Providers,
            submitting: profileSubmitBusy === "edit",
            virtualModelProfiles: draftConfig.virtualModelProfiles ?? [],
            onSubmit: submitProfileEditDraft
          } : undefined}
          profileOpen={profileOpenDialog ? {
            appRunning: profileRuntimeStatus.profiles.some((entry) =>
              entry.profileId === profileOpenDialog.profile.id && entry.surface === "app" && entry.state === "running"
            ),
            busy: profileOpenDialog.busy,
            command: profileOpenDialog.command,
            error: profileOpenDialog.error,
            mode: profileOpenDialog.mode,
            onChooseApp: () => void openProfileApp(profileOpenDialog.profile),
            onClose: () => setProfileOpenDialog(undefined),
            onOpenTerminal: isMac ? () => void openProfileInTerminal(profileOpenDialog.profile) : undefined,
            onStopApp: () => void stopProfileApp(profileOpenDialog.profile),
            profile: profileOpenDialog.profile
          } : undefined}
          providerDeepLink={providerDeepLinkRequest && !providerDeepLinkRequest.provider ? {
            busy: providerDeepLinkBusy,
            error: providerDeepLinkError,
            onClose: () => {
              if (!providerDeepLinkBusy) {
                setProviderDeepLinkRequest(undefined);
              }
            },
            onSubmit: confirmProviderDeepLinkImport,
            presetsLoaded: providerPresetsLoaded,
            request: providerDeepLinkRequest
          } : undefined}
          providerDelete={providerDeleteItem ? {
            onClose: () => setProviderDeleteIndex(undefined),
            onConfirm: confirmProviderDelete,
            provider: providerDeleteItem
          } : undefined}
          providerUpsert={providerAddOpen ? {
            appsGateways: savedConfig.appsGateways,
            canSubmit: canSubmitProvider,
            connectivityLoading: providerConnectivityLoading,
            connectivityProbe: providerConnectivityProbe,
            draft: providerDraft,
            error: providerProbeError,
            existingProvider: providerEditIndex === undefined ? undefined : draftConfig.Providers[providerEditIndex],
            importProvider: providerImportOpen ? providerImportPayload : undefined,
            onChange: updateProviderDraft,
            mode: providerEditIndex === undefined ? "add" : "edit",
            onClose: closeProviderDialog,
            onCheck: checkProviderDraft,
            onDetect: providerImportOpen && providerImportDetectPending ? detectImportedProvider : undefined,
            onOpenAppsGateway: () => {
              closeProviderDialog();
              setActiveView("apps-gateway");
            },
            onRefreshModels: refreshProviderModels,
            onSubmit: submitProviderDraft,
            probe: providerProbe,
            probeLoading: providerProbeLoading,
            providerPlugins: draftConfig.providerPlugins ?? [],
            providers: draftConfig.Providers,
            submitLabel: providerImportOpen ? "Import" : undefined,
            title: providerImportOpen ? "Import Provider" : undefined
          } : undefined}
          routingDelete={routingDeleteRule ? {
            onClose: () => setRoutingDeleteIndex(undefined),
            onConfirm: confirmRoutingRuleDelete,
            rule: routingDeleteRule
          } : undefined}
          routingUpsert={routingAddOpen ? {
            canSubmit: canSubmitRoutingRule,
            draft: routingRuleDraft,
            mode: routingEditIndex === undefined ? "add" : "edit",
            onChange: updateRoutingRuleDraft,
            onClose: () => {
              setRoutingAddOpen(false);
              setRoutingEditIndex(undefined);
            },
            onSubmit: submitRoutingRuleDraft,
            providerPlugins: draftConfig.providerPlugins,
            providers: draftConfig.Providers
          } : undefined}
          settings={settingsOpen ? {
            saveFeedback: persistenceFeedback,
            appInfo,
            botAddRequestKey: settingsBotAddRequestKey,
            botConfigs: draftConfig.botConfigs,
            config: draftConfig,
            copy,
            initialPage: settingsInitialPage,
            launchAtLogin: Boolean(draftConfig.launchAtLogin),
            onChangeBotConfigs: changeBotConfigs,
            onChangeLaunchAtLogin: changeLaunchAtLogin,
            onChangeObservability: changeObservabilityConfig,
            onChangeProxy: changeProxyConfig,
            onChangeTheme: changeThemePreference,
            onChangeToolHub: changeToolHubConfig,
            onChangeTrayBalanceProgress: changeTrayBalanceProgress,
            onChangeTrayIcon: changeTrayIconPreference,
            onChangeTrayShowTokenRate: changeTrayShowTokenRate,
            onChangeTrayWidgets: changeTrayWidgets,
            onClose: () => setSettingsOpen(false),
            observability: draftConfig.observability,
            profiles: draftConfig.profile.profiles,
            proxy: draftConfig.proxy,
            providers: draftConfig.Providers,
            systemTheme,
            themePreference,
            toolHub: draftConfig.toolHub,
            providerAccountSnapshots,
            trayBalanceProgress: normalizeTrayBalanceProgressConfig(draftConfig.trayBalanceProgress),
            trayIconPreference: draftConfig.trayIcon || "random",
            trayShowTokenRate: Boolean(draftConfig.trayShowTokenRate),
            traySupported,
            trayWidgets: normalizeTrayWidgets(draftConfig.trayWidgets ?? DEFAULT_TRAY_WIDGETS, draftConfig.trayWindowModules, draftConfig.trayComponentVariants),
            updateConfig
          } : undefined}
          update={updateDialogOpen ? {
            actionBusy: updateActionBusy,
            actionError: updateActionError,
            copy,
            onCheck: checkForAppUpdate,
            onClose: () => {
              if (updateActionBusy !== "install") {
                setUpdateDialogOpen(false);
                setUpdateActionError("");
              }
            },
            onDownload: downloadAppUpdate,
            onInstall: installAppUpdate,
            status: updateDialogStatus
          } : undefined}
          virtualModelUpsert={virtualModelDialogOpen ? {
            canSubmit: canSubmitVirtualModel,
            draft: virtualModelDraft,
            error: virtualModelError || virtualModelValidationMessage,
            mcpServers: draftConfig.agent?.mcpServers ?? [],
            mode: virtualModelEditIndex === undefined ? "add" : "edit",
            onChange: updateVirtualModelDraft,
            onClose: () => {
              setVirtualModelDialogOpen(false);
              setVirtualModelEditIndex(undefined);
            },
            onSubmit: submitVirtualModelDraft,
            providerPlugins: draftConfig.providerPlugins,
            providers: draftConfig.Providers
          } : undefined}
        />
        <FeedbackStack>
          {!settingsOpen ? persistenceFeedback : null}
          <LightToast toast={toast} />
        </FeedbackStack>
      </div>
    </LayoutGroup>
  );
}

function removeProfileBotReference(profile: ProfileConfig): ProfileConfig {
  const { botConfigId: _botConfigId, botGateway: _botGateway, ...rest } = profile;
  return rest;
}

function isProfileBotSelectionValid(draft: AddProfileDraft, botConfigs: BotGatewaySavedConfig[]): boolean {
  return !draft.botEnabled || botConfigs.some((config) => config.id === draft.botConfigId.trim());
}

export default App;
