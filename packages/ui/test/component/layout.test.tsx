import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { GatewayStartupErrorBanner } from "@llmr/ui/pages/home/components/gateway-startup-error-banner.tsx";
import { groupSidebarNavigation, MainLayout, UpdateEntryButton } from "@llmr/ui/pages/home/components/layout.tsx";
import type { PluginMarketplaceEntry } from "@llmr/core/contracts/app.ts";
import { InstallExtensionDialog, MediaModelConfigurationPanel, VirtualModelsView } from "@llmr/ui/pages/home/components/virtual-models.tsx";
import { appCopy } from "@llmr/ui/pages/home/shared/i18n.tsx";
import { createVirtualModelDraft } from "@llmr/ui/pages/home/shared/virtual-models.ts";
import { appConfigFixture } from "../fixtures/index.ts";
import { fallbackGatewayStatus, fallbackUpdateStatus } from "@llmr/ui/pages/home/shared/fallbacks.ts";
import { navigation } from "@llmr/ui/pages/home/shared/options.ts";
import { formatUpdateReleaseNotes, shouldCheckForUpdateOnOpen, UpdateDialog } from "@llmr/ui/pages/home/components/update.tsx";

test("sidebar navigation groups pages and hides networking from the sidebar", () => {
  const groups = groupSidebarNavigation(navigation);

  assert.deepEqual(groups.map((group) => group.label), ["Workspace", "Setup", "Monitor", "Advanced"]);
  assert.deepEqual(groups.map((group) => group.items.map((item) => item.id)), [
    ["overview"],
    ["providers", "apps-gateway", "profile", "routing"],
    ["logs", "observability"],
    ["virtual-models", "models", "api-keys", "extensions"]
  ]);
  assert.equal(groups.some((group) => group.items.some((item) => item.id === "networking")), false);

  const filteredGroups = groupSidebarNavigation(navigation.filter((item) => item.id !== "observability"));
  assert.deepEqual(filteredGroups.map((group) => group.items.map((item) => item.id)), [
    ["overview"],
    ["providers", "apps-gateway", "profile", "routing"],
    ["logs"],
    ["virtual-models", "models", "api-keys", "extensions"]
  ]);
});

function renderMainLayout(overrides: { isMac?: boolean; sidebarOpen?: boolean; updateSupported?: boolean } = {}): string {
  const isMac = overrides.isMac ?? false;
  const sidebarOpen = overrides.sidebarOpen ?? true;
  return renderToStaticMarkup(
    <MainLayout
      activeView="networking"
      agentAnalysisEnabled={false}
      compactLayout={false}
      config={appConfigFixture()}
      copy={appCopy}
      gatewayActionBusy={false}
      gatewayEndpoint="http://127.0.0.1:3456"
      gatewayStatus={fallbackGatewayStatus}
      isMac={isMac}
      needsTrafficLightSafeArea={isMac && !sidebarOpen}
      networkCaptureEnabled={false}
      onOpenServerSettings={() => undefined}
      onOpenSettings={() => undefined}
      onOpenUpdate={() => undefined}
      onSelectNavigationItem={() => undefined}
      onToggleSidebar={() => undefined}
      requestLogsEnabled={false}
      shouldReduceMotion={true}
      sidebarOpen={sidebarOpen}
      toggleGatewayService={() => undefined}
      updateActionBusy={false}
      updateStatus={{ ...fallbackUpdateStatus, supported: overrides.updateSupported ?? false }}
      viewProps={{} as never}
      visibleNavigation={navigation}
    />
  );
}

test("sidebar navigation scrolls vertically without displacing the settings footer", () => {
  const html = renderMainLayout();

  assert.match(html, /<nav class="[^"]*overflow-y-auto[^"]*max-\[720px\]:overflow-y-hidden[^"]*"/);
  assert.match(html, /class="grid shrink-0 gap-1 border-t/);
  assert.ok(html.indexOf("</nav>") < html.indexOf("Settings"));
});

test("the macOS window-button inset divides by the page zoom, and other platforms keep fixed insets", () => {
  const mac = renderMainLayout({ isMac: true, sidebarOpen: false });
  assert.match(mac, /app-window-controls[^"]*left-\[calc\(84px\/var\(--llmr-zoom,1\)\)\]/);
  assert.match(mac, / pl-\[calc\(84px\/var\(--llmr-zoom,1\)\+32px\)\] max-\[720px\]:pl-\[calc\(84px\/var\(--llmr-zoom,1\)\+32px\)\]"/);
  assert.match(mac, /style="width:calc\(84px \/ var\(--llmr-zoom, 1\) \+ 68px\)"/);

  const macOpen = renderMainLayout({ isMac: true });
  assert.match(macOpen, /style="width:calc\(84px \/ var\(--llmr-zoom, 1\) \+ 68px\)"/);

  const macWithUpdateButton = renderMainLayout({ isMac: true, updateSupported: true });
  assert.match(macWithUpdateButton, /style="width:calc\(84px \/ var\(--llmr-zoom, 1\) \+ 104px\)"/);

  const other = renderMainLayout({ sidebarOpen: false });
  assert.doesNotMatch(other, /--llmr-zoom/);
  assert.match(other, /app-window-controls[^"]*left-3/);
});

test("GatewayStartupErrorBanner renders startup failure details", () => {
  const html = renderToStaticMarkup(
    <GatewayStartupErrorBanner message="No models are available. Configure a provider first." onOpenServerSettings={() => undefined} />
  );

  assert.match(html, /role="alert"/);
  assert.match(html, /aria-live="assertive"/);
  assert.match(html, /Service failed to start/);
  assert.match(html, /No models are available\. Configure a provider first\./);
  assert.match(html, />Server<\/button>/);
});

test("GatewayStartupErrorBanner stays hidden without a failure message", () => {
  const html = renderToStaticMarkup(<GatewayStartupErrorBanner message="" />);

  assert.equal(html, "");
});

test("Fusion page does not render a standalone Grok media panel", () => {
  const html = renderToStaticMarkup(
    <VirtualModelsView
      addVirtualModel={() => undefined}
      editVirtualModel={() => undefined}
      profiles={[]}
      removeVirtualModel={() => undefined}
      setVirtualModelEnabled={() => undefined}
    />
  );

  assert.doesNotMatch(html, /Grok image and video generation/i);
  assert.doesNotMatch(html, /Fusion built-in tools/i);
});

test("media tool configuration renders a generic provider model selector without backend settings", () => {
  const config = appConfigFixture();
  config.Providers = [{
    apikey: "provider-key",
    baseUrl: "https://media.example/v1",
    capabilities: [{ baseUrl: "https://media.example/v1", type: "openai_image_generations" }],
    models: ["image-model"],
    name: "Media Provider"
  }];
  const draft = createVirtualModelDraft(config);
  const html = renderToStaticMarkup(
    <MediaModelConfigurationPanel
      draft={draft}
      kind="image"
      modelOptions={[{ label: "Media Provider/Image Model", value: "Media Provider/image-model" }]}
      onChange={() => undefined}
    />
  );

  assert.match(html, /Image model/);
  assert.match(html, /Media Provider\/Image Model/);
  assert.match(html, /ai-gateway/);
  assert.match(html, /Grok Agent/);
  assert.doesNotMatch(html, /Grok CLI \(built-in\)/);
  assert.doesNotMatch(html, /API Key|Allow image reads|Artifact retention|Image concurrency|Video concurrency|Execution backend/);
});

test("UpdateEntryButton keeps update-center semantics when an update is available", () => {
  const html = renderToStaticMarkup(
    <UpdateEntryButton
      actionBusy={false}
      onOpen={() => undefined}
      status={{
        ...fallbackUpdateStatus,
        availableVersion: "3.0.15",
        canDownload: true,
        state: "available",
        supported: true
      }}
    />
  );

  assert.match(html, /aria-label="Update available"/);
  assert.match(html, /lucide-refresh-cw/);
  assert.match(html, /data-update-available-indicator/);
  assert.doesNotMatch(html, /lucide-download/);
});

test("UpdateDialog shows a compact action set and sanitized release notes", () => {
  const html = renderToStaticMarkup(
    <UpdateDialog
      actionBusy=""
      actionError=""
      copy={appCopy}
      onCheck={async () => undefined}
      onClose={() => undefined}
      onDownload={async () => undefined}
      onInstall={async () => undefined}
      status={{
        ...fallbackUpdateStatus,
        availableVersion: "3.0.17",
        canDownload: true,
        currentVersion: "3.0.13",
        releaseNotes: `3.0.17
<h2>What's Changed</h2>
<ul>
<li>fix(zcode): keep the correct context length when syncing models by <a class="user-mention" href="https://github.com/jesieleo">@jesieleo</a> in <a href="https://github.com/musistudio/claude-code-router/pull/437">#437</a></li>
</ul>`,
        state: "available",
        supported: true
      }}
    />
  );

  assert.match(html, /Download update/);
  assert.match(html, /fix\(zcode\): keep the correct context length when syncing models/);
  assert.doesNotMatch(html, /Check for updates|Install and restart|Feed URL|Last checked/);
  assert.doesNotMatch(html, /&lt;h2|user-mention|@jesieleo|#437/);
});

test("formatUpdateReleaseNotes converts GitHub release HTML to concise text", () => {
  assert.equal(formatUpdateReleaseNotes(`3.0.17
<h2>What's Changed</h2>
<ul>
<li>feat: add &amp; verify update notes by <a class="user-mention" href="https://github.com/a">@author</a> in <a href="https://github.com/musistudio/claude-code-router/pull/1">#1</a></li>
</ul>
<p>Full Changelog: <a href="https://github.com/musistudio/claude-code-router/compare/v3.0.13...v3.0.17">v3.0.13...v3.0.17</a></p>`), "- feat: add & verify update notes");
});

test("opening the update entry only checks when the status is not already actionable", () => {
  for (const state of ["idle", "not-available", "error"] as const) {
    assert.equal(shouldCheckForUpdateOnOpen({ ...fallbackUpdateStatus, state }), true, state);
  }
  for (const state of ["checking", "available", "downloading", "downloaded", "installing"] as const) {
    assert.equal(shouldCheckForUpdateOnOpen({ ...fallbackUpdateStatus, state }), false, state);
  }
});

test("InstallExtensionDialog shows a failed integrity check and disables that entry", () => {
  const entry = { capabilities: [], dependencies: [], description: "Usage connector", id: "bad", modulePath: "", name: "Bad plugin" };
  const draft = { dependencies: [], key: "", marketplaceId: "", modulePath: "", selectedName: "" };
  const render = (marketplace: PluginMarketplaceEntry[]) => renderToStaticMarkup(
    <InstallExtensionDialog canSubmit={false} draft={draft} error="" marketplace={marketplace} onChange={() => undefined} onChooseLocal={() => undefined} onClose={() => undefined} onSubmit={() => undefined} />
  );
  const failed = render([{ ...entry, error: "Integrity check failed" }]);
  assert.match(failed, /Integrity check failed/);
  assert.match(failed, /<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Bad plugin/s);
  const healthy = render([{ ...entry, modulePath: "/tmp/bad.cjs" }]);
  assert.doesNotMatch(healthy, /Integrity check failed/);
  assert.doesNotMatch(healthy, /<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Bad plugin/s);
});
