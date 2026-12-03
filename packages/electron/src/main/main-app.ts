import { refreshModelCatalog } from "@llmr/core/models/catalog-file";
import { app, BrowserWindow, dialog, shell } from "electron";
import { setupApplicationMenu } from "./app-menu";
import { loadAppConfig } from "@llmr/core/config/config";
import { loadOnboardingFinished } from "@llmr/core/config/onboarding-state";
import { syncClaudeAppGatewayConfig } from "@llmr/core/agents/claude-app/gateway-service";
import { markAppsGatewayHostRunning, startOwnedAppsGateways, stopOwnedAppsGateways } from "@llmr/core/agents/claude-apps-gateway/supervisor/registry";
import { deepLinkService } from "./deep-link";
import { gatewayService } from "@llmr/core/gateway/service";
import "./ipc";
import { applyProfileConfig, applyTakeoversAfterGatewayReplaced, reconcileProfileApiKeys, restoreTakeoversWhenNoGatewayServes } from "@llmr/core/profiles/service";
import { ensureLlmrCliLauncher, persistPreparedLlmrCliPath, prepareLlmrCliLauncherRuntime, type LlmrCliLauncherPreparation } from "@llmr/core/profiles/launch-service";
import { syncLaunchAtLogin } from "./launch-at-login";
import { proxyService } from "@llmr/core/proxy/service";
import trayController from "./tray-controller";
import { appUpdateService } from "./update-service";
import { browserAutomationMcpService } from "./browser-automation-mcp";
import { browserWebSearchMcpService } from "./electron-web-search-mcp";
import { applyNativeThemePreference } from "./native-theme";
import { installPermissionPolicy } from "./permission-policy";
import windowsManager from "./windows";
import { applyRequestLogRetentionDays, closeRequestLogRuntime } from "@llmr/core/observability/request-log-store";
import { stopProviderModelAutoRefreshService, syncProviderModelAutoRefreshService } from "@llmr/core/providers/model-auto-refresh";
import type { AppConfig } from "@llmr/core/contracts/app";

const gotTheLock = app.requestSingleInstanceLock();
const quitProxyRestoreTimeoutMs = 30_000;
let quitPrepared = false;
let stoppingForQuit = false;
let ensureProxyModePromise: Promise<void> | undefined;
let startServicesPromise: Promise<void> | undefined;
let stopForQuitPromise: Promise<void> | undefined;

if (!gotTheLock) {
  app.quit();
} else {
  startPrimaryInstance();
}

function startPrimaryInstance(): void {
  markAppsGatewayHostRunning();
  // Fires for the default session and every partition, so no session escapes the policy.
  app.on("session-created", installPermissionPolicy);
  gatewayService.setAdoptedGatewayReplacedHandler(applyTakeoversAfterGatewayReplaced);
  gatewayService.setBrowserAutomationMcpIntegration(browserAutomationMcpService);
  gatewayService.setBrowserWebSearchMcpIntegration(browserWebSearchMcpService);
  deepLinkService.register();
  deepLinkService.handleArgv(process.argv);

  app.on("second-instance", (_event, argv) => {
    windowsManager.showMainWindow();
    deepLinkService.handleArgv(argv);
    queueEnsureConfiguredProxyModeActive("second-instance");
  });

  void app.whenReady().then(async () => {
    void refreshModelCatalog();
    const config = await loadAppConfig();
    applyNativeThemePreference(config.theme);
    windowsManager.setOnboardingFinished(await loadOnboardingFinished());
    configureProxyDesktopIntegration();
    let llmrLauncherPreparation: LlmrCliLauncherPreparation | undefined;
    try {
      llmrLauncherPreparation = prepareLlmrCliLauncherRuntime();
    } catch (error) {
      console.error(`Failed to prepare llmr CLI runtime: ${formatError(error)}`);
    }
    setupApplicationMenu();
    const mainWindow = windowsManager.createMainWindow();
    if (llmrLauncherPreparation?.persistentPathRequired) {
      mainWindow.once("ready-to-show", () => {
        setTimeout(() => {
          try {
            persistPreparedLlmrCliPath(llmrLauncherPreparation);
          } catch (error) {
            console.error(`Failed to persist llmr CLI PATH: ${formatError(error)}`);
          }
        }, 0);
      });
    }
    trayController.start();
    appUpdateService.start();
    appUpdateService.setInstallPreparation(prepareForUpdateInstall);
    void startConfiguredServices("startup");

    app.on("activate", () => {
      const mainWindow = windowsManager.getWindow("main");
      if (!trayController.consumeMainWindowActivationSuppression() && (!mainWindow || !mainWindow.isVisible())) {
        windowsManager.showMainWindow();
      }
      queueEnsureConfiguredProxyModeActive("activate");
    });
  }).catch((error) => {
    const detail = formatErrorDetail(error);
    console.error(`Failed to initialize ${app.name || "application"}: ${detail}`);
    try {
      dialog.showErrorBox("LLM Router failed to start", detail);
    } catch {
      // Keep the console log as the fallback diagnostic channel.
    }
    app.exit(1);
  });

  app.on("before-quit", (event) => {
    if (quitPrepared || appUpdateService.isInstallingUpdate()) {
      return;
    }
    event.preventDefault();
    prepareAndQuit();
  });

  app.on("will-quit", (event) => {
    if (quitPrepared || appUpdateService.isInstallingUpdate()) {
      return;
    }
    event.preventDefault();
    prepareAndQuit();
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
      app.quit();
    }
  });

  process.once("SIGINT", () => handleTerminationSignal("SIGINT"));
  process.once("SIGTERM", () => handleTerminationSignal("SIGTERM"));
}

function configureProxyDesktopIntegration(): void {
  proxyService.setDesktopIntegration({
    requestMacosCertificateInstallPermission,
    revealFile: async (file) => {
      shell.showItemInFolder(file);
    }
  });
}

async function requestMacosCertificateInstallPermission(): Promise<boolean> {
  const window = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
  const options = {
    buttons: ["Continue", "Cancel"],
    cancelId: 1,
    defaultId: 0,
    detail:
      "macOS will ask for administrator credentials. This is required so Chrome can trust HTTPS certificates generated by LLMR proxy mode.",
    message: "Install the LLM Router proxy certificate authority into the macOS System keychain?",
    noLink: true,
    type: "warning" as const
  };
  const result = window ? await dialog.showMessageBox(window, options) : await dialog.showMessageBox(options);
  return result.response === 0;
}

function prepareAndQuit(): void {
  if (stoppingForQuit) {
    return;
  }

  stoppingForQuit = true;
  void stopServicesForQuit().finally(() => {
    quitPrepared = true;
    app.quit();
  });
}

async function prepareForUpdateInstall(): Promise<void> {
  if (!stoppingForQuit) {
    stoppingForQuit = true;
  }
  await stopServicesForQuit();
  quitPrepared = true;
}

function handleTerminationSignal(signal: NodeJS.Signals): void {
  if (stoppingForQuit) {
    return;
  }

  stoppingForQuit = true;
  void stopServicesForQuit().finally(() => {
    quitPrepared = true;
    app.exit(signal === "SIGINT" ? 130 : 143);
  });
}

function stopServicesForQuit(): Promise<void> {
  if (!stopForQuitPromise) {
    stopProviderModelAutoRefreshService();
    // The owned gateways stop first, because one that forwards here still has requests to finish through LLM Router.
    stopForQuitPromise = stopOwnedAppsGateways({ desktop: true })
      .catch((error) => {
        console.error(`Failed to stop the Claude apps gateways before quit: ${formatError(error)}`);
      })
      .then(() => gatewayService.stop({ proxyRestoreTimeoutMs: quitProxyRestoreTimeoutMs }))
      .then(() => undefined)
      .catch((error) => {
        console.error(`Failed to stop services before quit: ${formatError(error)}`);
      })
      .finally(async () => {
        await closeRequestLogRuntime().catch((error) => {
          console.error(`Failed to flush request logs before quit: ${formatError(error)}`);
        });
        await restoreTakeoversWhenNoGatewayServes();
        trayController.destroy();
      });
  }
  return stopForQuitPromise;
}

function startConfiguredServices(reason: string): Promise<void> {
  if (!startServicesPromise) {
    startServicesPromise = loadAppConfig()
      .then(async (config) => {
        void applyRequestLogRetentionDays(config.observability.requestLogRetentionDays);
        try {
          config = (await syncClaudeAppGatewayConfig(config)).config;
        } catch (error) {
          console.error(`Failed to sync Claude App gateway config during ${reason}: ${formatError(error)}`);
        }
        try {
          ensureLlmrCliLauncher(config, { persistPath: false });
        } catch (error) {
          console.error(`Failed to install llmr CLI launcher during ${reason}: ${formatError(error)}`);
        }
        try {
          syncLaunchAtLogin(config);
        } catch (error) {
          console.error(`Failed to sync launch-at-login setting during ${reason}: ${formatError(error)}`);
        }
        // At launch the gateway must still start when the key store cannot be written.
        await reconcileProfileApiKeys(config).catch((error) => {
          console.error(`Failed to prepare profile API keys during ${reason}: ${formatError(error)}`);
        });
        const status = await gatewayService.ensureStarted(config);
        if (status.state === "error") {
          console.error(`Failed to start gateway during ${reason}: ${status.lastError}`);
        }
        // Not awaited: a gateway can take its whole readiness limit. A second call leaves a supervised gateway alone.
        if (!stoppingForQuit && !stopForQuitPromise) void startOwnedAppsGateways(config.appsGateways);
        if (status.state === "running") {
          const profileResult = await applyProfileConfig(config, { excludeAgents: ["zcode"] });
          for (const client of profileResult.clients) {
            if (!client.ok) {
              console.error(`Failed to apply ${client.client} profile during ${reason}: ${client.message}`);
            }
          }
        }
        if (config.proxy.enabled && config.proxy.systemProxy) {
          const proxyStatus = await proxyService.ensureSystemProxyActive();
          logProxySystemProxyIssue(reason, proxyStatus);
        }
        syncProviderModelAutoRefresh(config);
      })
      .catch((error) => {
        console.error(`Failed to start configured services during ${reason}: ${formatError(error)}`);
      })
      .finally(() => {
        trayController.refreshUsageTitle();
        startServicesPromise = undefined;
      });
  }
  return startServicesPromise;
}

function syncProviderModelAutoRefresh(config: AppConfig): void {
  syncProviderModelAutoRefreshService(config, {
    logger: console,
    onConfigChanged: async (nextConfig) => {
      await reconcileProfileApiKeys(nextConfig);
      await gatewayService.updateConfig(nextConfig);
      if (gatewayService.getStatus().state === "running") {
        const profileResult = await applyProfileConfig(nextConfig);
        for (const client of profileResult.clients) {
          if (!client.ok) {
            console.error(`Failed to apply ${client.client} profile during provider model refresh: ${client.message}`);
          }
        }
      }
      trayController.refreshUsageTitle();
    }
  });
}

function queueEnsureConfiguredProxyModeActive(reason: string): void {
  void (startServicesPromise ?? Promise.resolve())
    .then(() => ensureConfiguredProxyModeActive(reason))
    .catch((error) => {
      console.error(`Failed to ensure proxy mode during ${reason}: ${formatError(error)}`);
    });
}

function ensureConfiguredProxyModeActive(reason: string): Promise<void> {
  if (stoppingForQuit) {
    return Promise.resolve();
  }

  if (!ensureProxyModePromise) {
    ensureProxyModePromise = loadAppConfig()
      .then(async (config) => {
        if (!config.proxy.enabled || !config.proxy.systemProxy) {
          return;
        }

        const proxyStatus = proxyService.getStatus();
        if (proxyStatus.state !== "running") {
          await startConfiguredServices(reason);
          return;
        }

        const ensuredStatus = await proxyService.ensureSystemProxyActive();
        logProxySystemProxyIssue(reason, ensuredStatus);
      })
      .finally(() => {
        ensureProxyModePromise = undefined;
      });
  }
  return ensureProxyModePromise;
}

function logProxySystemProxyIssue(reason: string, status: ReturnType<typeof proxyService.getStatus>): void {
  if (status.systemProxy.state === "active") {
    return;
  }

  const details = status.systemProxy.lastError ? `: ${status.systemProxy.lastError}` : "";
  console.error(`Proxy mode is enabled, but system proxy is ${status.systemProxy.state} during ${reason}${details}`);
}

function formatError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function formatErrorDetail(error: unknown): string {
  return error instanceof Error ? error.stack || error.message : String(error);
}
