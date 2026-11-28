import { isRestorableGlobalProfile } from "@llmr/core/contracts/app";
import { useDraftClose } from "./unsaved-changes";
import {
  AddProfileDraft, AddRoutingRuleDraft, AgentLogo, AnimatedIconSwap, AnimatedPopover, AnimatePresence, AppConfig, Badge, BotGatewaySavedConfig, botGatewaySavedConfigLabel, BotHandoffScanTarget, Button,
  Card, CardContent, CardHeader, CardTitle, Check, ChevronDown, CircleAlert, claudeLoginEnabled, claudeLoginModelNotice, type ClaudeLoginModelField, Copy,
  createKeyValueDraftRow,
  createRoutingRuleDraft, createRoutingRuleDraftFromRule,
  cn, Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader,
  DialogTitle, Field, GatewayProviderConfig, Info, Input, isClaudeLoginProvider, KeyValueRowsControl, LoaderCircle, motion,
  normalizeProfileScope, normalizeProfileSurface, Pencil, Plus, PopoverContent,
  profileAgentLabel, profileAgentOptions, ProfileConfig, type ProfileAgentOption, parseProfileModelValue, profileModelProviderOptions, profileModelProviders, profileOpenSurfaces, profileScopeLabel, profileScopeOptions, profileSummaryItems, profileSurfaceLabel, profileSurfaceOptions,
  Play, Power, RefreshCw, Search, Select, SelectControl, Settings, Terminal, Toggle, Trash2, formatAppError, useLayoutEffect, type KeyValueDraftRow, type ProfileOpenSurface, type ProfileRuntimeStatus, type ReactDragEvent, type ReactNode, type VirtualModelProfileConfig,
  copyTextToClipboard, formatClaudeSettingsDraft, formatRouterRuleCondition, formatRouterRuleTarget, isClaudeSettingsDraftValid, isPlainRecord, isRoutingRuleDraftSubmittable, normalizeProviderModelSelector, routerRuleTypeLabel, routingRuleFromDraft, type RouterRule, uniqueStrings, validateProfileEnvRows,
  useCallback, useEffect, useMemo, useRef, useState, withClaudeLogin, X
} from "../shared/index";
import claudeCodeConfigOptionsJson from "@/generated/claude-code-config-options.json";
import { PopoverPortal } from "@/components/ui/popover";
import { Tooltip } from "@/components/ui/tooltip";
import { ModelMultiSelector, ModelSelector } from "./model-selector";
import { AddRoutingRuleDialog } from "./routing";

const useClientLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

type ClaudeCodeConfigOption = {
  default?: string;
  description?: string;
  enumValues?: string[];
  example?: string;
  key: string;
  path?: string[];
  scope?: string;
  type?: string;
  valueKind?: string;
};

type ClaudeCodeConfigCatalog = {
  env: ClaudeCodeConfigOption[];
  generatedAt?: string;
  settings: ClaudeCodeConfigOption[];
};

const claudeCodeConfigOptions = claudeCodeConfigOptionsJson as ClaudeCodeConfigCatalog;
const CLAUDE_CONFIG_SETTINGS_TAB = "settings";
const CLAUDE_CONFIG_ENV_TAB = "env";

type ProfileActionBusy = {
  profileId: string;
  surface: ProfileOpenSurface;
};

export function ProfileView({
  addProfile,
  applyError,
  agentOptions = profileAgentOptions,
  copyProfileCliCommand,
  config,
  editProfile,
  openProfileApp,
  profileActionBusy,
  profileRuntimeStatus,
  recoverGlobalProfile,
  removeProfile,
  stopProfileApp,
  updateProfileItem
}: {
  addProfile: (agent?: ProfileConfig["agent"]) => void;
  agentOptions?: ProfileAgentOption[];
  applyError: string;
  copyProfileCliCommand: (index: number) => void;
  config: AppConfig;
  editProfile: (index: number) => void;
  openProfileApp: (index: number) => void;
  profileActionBusy?: ProfileActionBusy;
  profileRuntimeStatus: ProfileRuntimeStatus;
  recoverGlobalProfile?: (index: number) => void;
  removeProfile: (index: number) => void;
  stopProfileApp: (index: number) => void;
  updateProfileItem: (index: number, patch: Partial<ProfileConfig>) => void;
}) {
  const profiles = config.profile.profiles;
  const visibleAgentValues = new Set(agentOptions.map((option) => option.value));
  const visibleProfiles = profiles
    .map((profile, index) => ({ index, profile }))
    .filter(({ profile }) => visibleAgentValues.has(profile.agent));

  return (
    <motion.div
      animate={{ opacity: 1 }}
      className="flex h-full min-h-0 min-w-0 flex-col"
      initial={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
    >
      <Card className="flex h-full min-h-0 min-w-0 flex-col">
        <CardHeader>
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <CardTitle>Agent profiles</CardTitle>
              <p className="mt-1 text-[12px] text-muted-foreground">
                Create profiles that tell each agent which model and entry mode to use.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button onClick={() => addProfile()} size="sm" type="button">
                <Plus className="h-3.5 w-3.5" />
                Add profile
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="min-h-0 flex-1 overflow-auto max-[720px]:p-3">
          <div className="grid min-w-0 gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr))] max-[720px]:gap-2.5">
            {visibleProfiles.length === 0 ? (
              <div className="col-span-full flex h-32 items-center justify-center rounded-md border border-dashed border-border bg-muted/20 text-[12px] text-muted-foreground">
                No profiles configured
              </div>
            ) : null}
            {visibleProfiles.map(({ profile, index }) => {
              const scope = normalizeProfileScope(profile.scope);
              const surface = profile.agent === "zcode" ? "app" : normalizeProfileSurface(profile.surface);
              const openSurfaces = profileOpenSurfaces(profile);
              const summaryItems = profileSummaryItems(profile, config);
              const cliBusy = profileActionBusy?.profileId === profile.id && profileActionBusy.surface === "cli";
              const appBusy = profileActionBusy?.profileId === profile.id && profileActionBusy.surface === "app";
              const runtimeEntry = profileRuntimeStatus.profiles.find((entry) =>
                entry.profileId === profile.id && entry.surface === "app" && entry.state === "running"
              );
              const appRunning = Boolean(runtimeEntry);
              const appActionLabel = appRunning ? "Stop" : "Start";
              const appActionTooltip = `${appActionLabel} App`;
              const cliActionTooltip = `Copy CLI command`;
              const showProfileLaunchActions = profile.enabled;
              const profileActionDisabled = Boolean(profileActionBusy);

              return (
                <div
                  className={cn(
                    "flex min-h-[220px] min-w-0 flex-col rounded-md border border-border p-3 transition-colors",
                    profile.enabled
                      ? "bg-background hover:bg-muted/10"
                      : "bg-muted/20"
                  )}
                  key={profile.id}
                >
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <AgentLogo agent={profile.agent} />
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-semibold">
                          {profile.name || "Unnamed"}
                        </div>
                      </div>
                    </div>
                    <Toggle
                      checked={profile.enabled}
                      onChange={(enabled) =>
                        updateProfileItem(index, { enabled })
                      }
                      title={profile.enabled ? "Enabled" : "Disabled"}
                    />
                  </div>
                  <div className="mt-3 min-w-0 flex-1 space-y-1.5 border-t border-border/60 pt-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <Badge variant="secondary">{profileAgentLabel(profile.agent)}</Badge>
                      <Badge variant={scope === "llmr" ? "success" : scope === "global" ? "warning" : "outline"}>
                        {profileScopeLabel(scope)}
                      </Badge>
                      <Badge variant="outline">{profileSurfaceLabel(surface)}</Badge>
                      {runtimeEntry?.botGateway ? (
                        <Badge variant={runtimeEntry.botGateway.state === "connected" ? "success" : runtimeEntry.botGateway.lastError ? "warning" : "outline"}>
                          Bot · {runtimeEntry.botGateway.state === "connected" ? "Connected" : runtimeEntry.botGateway.state === "starting" ? "Starting" : runtimeEntry.botGateway.state}
                        </Badge>
                      ) : null}
                    </div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground/70">
                      Configuration
                    </div>
                    {summaryItems.map((item) => (
                      <div className="grid min-w-0 grid-cols-[92px_minmax(0,1fr)] items-baseline gap-2 text-[12px]" key={item.label}>
                        <div className="truncate text-muted-foreground">{item.label}</div>
                        <div className="min-w-0 truncate font-medium text-foreground" title={item.value}>{item.value}</div>
                      </div>
                    ))}
                    {runtimeEntry?.botGateway ? (
                      <div className="grid min-w-0 grid-cols-[92px_minmax(0,1fr)] items-baseline gap-2 text-[12px]">
                        <div className="truncate text-muted-foreground">Bot activity</div>
                        <div className="min-w-0 truncate font-medium text-foreground" title={runtimeEntry.botGateway.lastError || runtimeEntry.botGateway.lastEventAt || ""}>
                          {runtimeEntry.botGateway.lastError
                            ? runtimeEntry.botGateway.lastError
                            : runtimeEntry.botGateway.lastEventAt
                              ? `Last event: ${new Date(runtimeEntry.botGateway.lastEventAt).toLocaleString()}`
                              : "Waiting for messages"}
                          {runtimeEntry.botGateway.outboxCount > 0 ? ` · ${runtimeEntry.botGateway.outboxCount} pending` : ""}
                        </div>
                      </div>
                    ) : null}
                  </div>
                  {recoverGlobalProfile && isRestorableGlobalProfile(profile) ? (
                    <Button className="mt-2 self-start" disabled={profileActionDisabled} onClick={() => recoverGlobalProfile(index)} size="sm" type="button" variant="outline">
                      Restore original settings
                    </Button>
                  ) : null}
                  <div
                    aria-label={`${profile.name || "Profile"} Profile actions`}
                    className="mt-3 flex min-w-0 items-center justify-between gap-2 border-t border-border/60 pt-2"
                    role="group"
                  >
                    <div className="flex min-w-0 items-center gap-1">
                      {showProfileLaunchActions && openSurfaces.includes("cli") ? (
                        <ProfileActionTooltip label={cliActionTooltip}>
                          <Button
                            aria-label={`${cliActionTooltip} ${profile.name || "Profile"}`}
                            disabled={profileActionDisabled}
                            onClick={() => copyProfileCliCommand(index)}
                            size="iconSm"
                            type="button"
                            variant="subtle"
                          >
                            <AnimatedIconSwap
                              iconKey={cliBusy ? "busy" : "terminal"}
                            >
                              {cliBusy ? (
                                <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Terminal className="h-3.5 w-3.5" />
                              )}
                            </AnimatedIconSwap>
                          </Button>
                        </ProfileActionTooltip>
                      ) : null}
                      {showProfileLaunchActions && openSurfaces.includes("app") ? (
                        <ProfileActionTooltip label={appActionTooltip}>
                          <Button
                            aria-label={`${appActionTooltip} ${profile.name || "Profile"}`}
                            disabled={profileActionDisabled}
                            onClick={() =>
                              appRunning
                                ? stopProfileApp(index)
                                : openProfileApp(index)
                            }
                            size="iconSm"
                            type="button"
                            variant={appRunning ? "outline" : "subtle"}
                          >
                            <AnimatedIconSwap
                              iconKey={
                                appBusy ? "busy" : appRunning ? "stop" : "play"
                              }
                            >
                              {appBusy ? (
                                <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                              ) : appRunning ? (
                                <Power className="h-3.5 w-3.5" />
                              ) : (
                                <Play className="h-3.5 w-3.5" />
                              )}
                            </AnimatedIconSwap>
                          </Button>
                        </ProfileActionTooltip>
                      ) : null}
                    </div>
                    <div className="ml-auto flex shrink-0 items-center gap-1">
                      <ProfileActionTooltip label="Edit">
                        <Button
                          aria-label={`Edit ${
                            profile.name || "Profile"
                          }`}
                          onClick={() => editProfile(index)}
                          size="iconSm"
                          type="button"
                          variant="ghost"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      </ProfileActionTooltip>
                      <ProfileActionTooltip label="Remove profile">
                        <Button
                          aria-label="Remove profile"
                          className="hover:bg-destructive/10 hover:text-destructive focus-visible:text-destructive"
                          onClick={() => removeProfile(index)}
                          size="iconSm"
                          type="button"
                          variant="ghost"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </ProfileActionTooltip>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {applyError ? (
            <div className="whitespace-pre-wrap rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">
              {applyError}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </motion.div>
  );
}

function ManagedCompactSetting({
  agent,
  checked,
  onChange
}: {
  agent: ProfileConfig["agent"];
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const title = "LLMR managed compact";

  return (
    <div className="rounded-md border border-border bg-muted/20 px-3 py-3">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <AgentLogo agent={agent} className="h-6 w-6 rounded-[5px]" />
            <div className="min-w-0">
              <div className="truncate text-[13px] font-semibold">{title}</div>
              <div className="mt-0.5 text-[12px] leading-5 text-muted-foreground">
                Use LLMR context archive for this profile's auto compact requests.
              </div>
            </div>
          </div>
        </div>
        <Toggle
          checked={checked}
          title={title}
          onChange={onChange}
        />
      </div>
    </div>
  );
}

export function DeleteProfileDialog({
  onClose,
  onConfirm,
  profile
}: {
  onClose: () => void;
  onConfirm: () => void;
  profile: ProfileConfig;
}) {
  const name = profile.name || "Unnamed";
  const agent = profileAgentLabel(profile.agent);

  return (
    <Dialog onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-[520px]">
        <DialogHeader>
          <div className="min-w-0">
            <DialogTitle>Delete Profile</DialogTitle>
          </div>
          <Button aria-label="Close dialog" onClick={onClose} size="iconSm" title="Close" type="button" variant="ghost">
            <X className="h-4 w-4" />
          </Button>
        </DialogHeader>

        <DialogBody>
          <div className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2.5">
            <div className="flex items-start gap-2 text-[12px] font-medium text-destructive">
              <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>Delete this agent profile from the configuration?</span>
            </div>
            <div className="mt-2 space-y-1 text-[11px] text-muted-foreground">
              <div className="truncate" title={name}>
                <span className="font-medium text-foreground">Name:</span> {name}
              </div>
              <div className="truncate" title={agent}>
                <span className="font-medium text-foreground">Agent:</span> {agent}
              </div>
              <div>This action is applied immediately to the draft config and will auto-save with other changes.</div>
            </div>
          </div>
        </DialogBody>

        <DialogFooter>
          <Button autoFocus onClick={onClose} type="button" variant="outline">
            Cancel
          </Button>
          <Button onClick={onConfirm} type="button" variant="destructive">
            <Trash2 className="h-4 w-4" />
            Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ProfileOpenDialog({
  appRunning = false,
  busy,
  command,
  error,
  mode,
  onChooseApp,
  onClose,
  onOpenTerminal,
  onStopApp,
  profile
}: {
  appRunning?: boolean;
  busy?: ProfileOpenSurface | "";
  command?: string;
  error?: string;
  mode: "choose" | "cli";
  onChooseApp: () => void;
  onClose: () => void;
  onOpenTerminal?: () => void;
  onStopApp: () => void;
  profile: ProfileConfig;
}) {
  const surfaces = profileOpenSurfaces(profile);
  const appActionLabel = appRunning ? "Stop" : "App";
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    setCopied(false);
  }, [command]);

  useEffect(() => () => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
    }
  }, []);

  async function copyCommand() {
    if (!command) {
      return;
    }
    await copyTextToClipboard(command);
    setCopied(true);
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => setCopied(false), 3000);
  }

  return (
    <Dialog onOpenChange={(open) => !open && onClose()} open>
      <DialogContent className="max-w-[560px]">
        <DialogHeader>
          <div className="min-w-0">
            <DialogTitle>Open Agent</DialogTitle>
          </div>
        </DialogHeader>
        <DialogBody>
          <div className="space-y-3">
            <div className="flex min-w-0 items-center gap-2 rounded-md border border-border bg-muted/20 px-3 py-2">
              <AgentLogo agent={profile.agent} className="h-6 w-6 rounded-[5px]" />
              <div className="min-w-0 flex-1 truncate text-[13px] font-semibold">{profile.name || profile.id}</div>
              {mode === "choose" && surfaces.includes("app") ? (
                <Button className="shrink-0" disabled={Boolean(busy)} onClick={appRunning ? onStopApp : onChooseApp} size="sm" type="button" variant="outline">
	                  <AnimatedIconSwap iconKey={busy === "app" ? "busy" : appRunning ? "stop" : "play"}>
	                    {busy === "app" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : appRunning ? <Power className="h-4 w-4" /> : <Play className="h-4 w-4" />}
	                  </AnimatedIconSwap>
                  {appActionLabel}
                </Button>
              ) : null}
            </div>
            {mode === "choose" ? (
              <div className="space-y-3">
                {surfaces.includes("cli") ? (
                  <ProfileCliCommandBlock
                    busy={busy === "cli"}
                    command={command}
                    copied={copied}
                    onCopy={() => void copyCommand()}
                    onOpenTerminal={onOpenTerminal}
                  />
                ) : null}
              </div>
            ) : (
              <ProfileCliCommandBlock
                busy={busy === "cli"}
                command={command}
                copied={copied}
                onCopy={() => void copyCommand()}
                onOpenTerminal={onOpenTerminal}
              />
            )}
            {error ? (
              <div className="whitespace-pre-wrap rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">
                {error}
              </div>
            ) : null}
          </div>
        </DialogBody>
        <DialogFooter>
          <Button onClick={onClose} type="button" variant="outline">
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ProfileActionTooltip({
  children,
  label
}: {
  children: ReactNode;
  label: string;
}) {
  return (
    <Tooltip
      content={<span className="block truncate whitespace-nowrap">{label}</span>}
      contentClassName="max-w-[180px]"
      side="top"
    >
      {children}
    </Tooltip>
  );
}

function ProfileCliCommandBlock({
  busy,
  command,
  copied,
  onCopy,
  onOpenTerminal
}: {
  busy: boolean;
  command?: string;
  copied: boolean;
  onCopy: () => void;
  onOpenTerminal?: () => void;
}) {
  return (
    <div className="space-y-2">
      <div className="text-[12px] font-medium text-muted-foreground">CLI command</div>
      <div className="flex min-w-0 items-center gap-2 rounded-md border border-border bg-muted/20 p-2">
        <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded-[5px] bg-background px-2 py-2 font-mono text-[12px] text-foreground">
          {command || "Loading"}
        </code>
        <Button aria-label={copied ? "Copied" : "Copy"} disabled={!command} onClick={onCopy} size="iconSm" title={copied ? "Copied" : "Copy"} type="button" variant={copied ? "default" : "outline"}>
	          <AnimatedIconSwap iconKey={copied ? "copied" : "copy"}>
	            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
	          </AnimatedIconSwap>
        </Button>
        {onOpenTerminal ? (
          <Button className="shrink-0" disabled={!command || busy} onClick={onOpenTerminal} size="sm" type="button" variant="outline">
            {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Terminal className="h-4 w-4" />}
            Open in Terminal
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function AgentSelectControl({
  agentOptions,
  onChange,
  value
}: {
  agentOptions: ProfileAgentOption[];
  onChange: (agent: ProfileConfig["agent"]) => void;
  value: ProfileConfig["agent"];
}) {
  const [open, setOpen] = useState(false);
  const [popoverLayout, setPopoverLayout] = useState<{
    left: number;
    maxHeight: number;
    offset: number;
    placement: "above" | "below";
    width: number;
  }>();
  const panelRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useClientLayoutEffect(() => {
    if (!open) {
      setPopoverLayout(undefined);
      return;
    }

    function updatePopoverLayout() {
      const root = rootRef.current;
      if (!root) {
        return;
      }
      const anchor = root.getBoundingClientRect();
      const margin = 12;
      const gap = 6;
      const viewportHeight = window.innerHeight;
      const listHeight = agentOptions.length * 36 + 8;
      const below = Math.max(0, viewportHeight - anchor.bottom - margin - gap);
      const above = Math.max(0, anchor.top - margin - gap);
      const placement = below < listHeight && above > below ? "above" : "below";
      setPopoverLayout({
        left: Math.max(margin, Math.min(anchor.left, window.innerWidth - anchor.width - margin)),
        maxHeight: Math.min(listHeight, Math.max(120, placement === "above" ? above : below)),
        offset: placement === "above" ? viewportHeight - anchor.top + gap : anchor.bottom + gap,
        placement,
        width: anchor.width
      });
    }

    updatePopoverLayout();
    window.addEventListener("resize", updatePopoverLayout);
    window.addEventListener("scroll", updatePopoverLayout, true);
    return () => {
      window.removeEventListener("resize", updatePopoverLayout);
      window.removeEventListener("scroll", updatePopoverLayout, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !panelRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div className="relative min-w-0" ref={rootRef}>
      <button
        aria-controls="profile-agent-select-options"
        aria-expanded={open}
        aria-haspopup="listbox"
        className={cn(
          "flex h-8 w-full min-w-0 items-center gap-2 rounded-md border border-input bg-background px-3 text-left text-[12px] font-medium shadow-[inset_0_1px_1px_rgba(0,0,0,0.03)] outline-none transition-[background-color,border-color,box-shadow,color] hover:border-muted-foreground/45 focus-visible:border-primary/60 focus-visible:ring-2 focus-visible:ring-ring/25",
          open && "border-ring/35 bg-muted/40"
        )}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setOpen(true);
          }
        }}
        type="button"
      >
        <AgentLogo agent={value} className="h-5 w-5 rounded-[5px]" />
        <span className="min-w-0 flex-1 truncate">{profileAgentLabel(value)}</span>
        <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>

      <PopoverPortal open={open && Boolean(popoverLayout)}>
        <AnimatePresence initial={false}>
          {open && popoverLayout ? (
            <AnimatedPopover
              className="fixed z-[140]"
              placement={popoverLayout.placement}
              style={{
                left: `${popoverLayout.left}px`,
                maxHeight: `${popoverLayout.maxHeight}px`,
                width: `${popoverLayout.width}px`,
                ...(popoverLayout.placement === "above"
                  ? { bottom: `${popoverLayout.offset}px` }
                  : { top: `${popoverLayout.offset}px` })
              }}
            >
              <PopoverContent
                className="overflow-auto p-1"
                id="profile-agent-select-options"
                ref={panelRef}
                role="listbox"
                style={{ maxHeight: `${popoverLayout.maxHeight}px` }}
              >
                {agentOptions.map((option) => {
                  const agent = option.value;
                  const selected = value === agent;

                  return (
                    <button
                      aria-selected={selected}
                      className={cn(
                        "flex h-9 w-full min-w-0 items-center gap-2 rounded-[5px] px-2 text-left text-[12px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/25",
                        selected ? "bg-primary/10 text-primary" : "text-foreground hover:bg-muted"
                      )}
                      key={agent}
                      onClick={() => {
                        onChange(agent);
                        setOpen(false);
                      }}
                      role="option"
                      type="button"
                    >
                      <AgentLogo agent={agent} className="h-6 w-6 rounded-[5px]" />
                      <span className="min-w-0 flex-1 truncate">{profileAgentLabel(agent)}</span>
                      {selected ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}
                    </button>
                  );
                })}
              </PopoverContent>
            </AnimatedPopover>
          ) : null}
        </AnimatePresence>
      </PopoverPortal>
    </div>
  );
}

export function AddProfileForm({
  agentOptions = profileAgentOptions,
  botConfigs,
  draft,
  error,
  mode = "add",
  onChange,
  onCreateBot,
  providerPlugins = [],
  providers: allProviders,
  virtualModelProfiles = []
}: {
  agentOptions?: ProfileAgentOption[];
  botConfigs: BotGatewaySavedConfig[];
  draft: AddProfileDraft;
  error: string;
  mode?: "add" | "edit";
  onChange: (patch: Partial<AddProfileDraft>) => void;
  onCreateBot: () => void;
  providerPlugins?: unknown[];
  providers: GatewayProviderConfig[];
  virtualModelProfiles?: VirtualModelProfileConfig[];
}) {
  const [advancedOpen, setAdvancedOpen] = useState(mode === "edit");
  const claudeLogin = draft.agent === "claude-code" && claudeLoginEnabled(draft.envRows);
  const defaultModelOptional = claudeLogin && draft.availableModels.length === 0;
  const providers = useMemo(
    () => profileModelProviders({ agent: draft.agent, envRows: draft.envRows }, allProviders, providerPlugins),
    [allProviders, draft.agent, draft.envRows, providerPlugins]
  );
  const passThroughNames = allProviders.filter((provider) => isClaudeLoginProvider(provider, providerPlugins)).map((provider) => provider.name);
  const namesPassThroughModel = !claudeLogin && [draft.model, draft.fableModel, draft.opusModel, draft.sonnetModel, draft.haikuModel, ...draft.availableModels]
    .some((value) => passThroughNames.includes(parseProfileModelValue(value, allProviders, virtualModelProfiles).provider));
  const claudeLoginProviderMissing = !providers.some((provider) => isClaudeLoginProvider(provider, providerPlugins));
  const claudeLoginNotice = (field: ClaudeLoginModelField) => {
    const notice = claudeLoginModelNotice(draft, field, providers, providerPlugins, virtualModelProfiles);
    return notice ? <p className="text-[12px] text-muted-foreground">{notice}</p> : null;
  };
  const [appPathDragActive, setAppPathDragActive] = useState(false);
  const appPathLabel = profileAppPathLabel(draft.agent);
  const showAppPathField = draft.surface !== "cli" && Boolean(appPathLabel);
  const modelProviderOptions = useMemo(
    () => profileModelProviderOptions(providers, virtualModelProfiles),
    [providers, virtualModelProfiles]
  );
  const availableModelCount = modelProviderOptions.reduce((count, provider) => count + provider.models.length, 0);
  const allAllowedModelValues = useMemo(
    () => profileAllowedModelValues(modelProviderOptions),
    [modelProviderOptions]
  );
  const hasExplicitAllowedModelSelection = draft.availableModels.length > 0;
  const allowedModelSelectorValue = draft.availableModels.length > 0
    ? draft.availableModels
    : allAllowedModelValues;
  const modelPlaceholder = firstProfileModelPlaceholder(modelProviderOptions);
  const onlyPassThroughModels = availableModelCount === 0 && profileModelProviderOptions(allProviders, virtualModelProfiles).length > 0;
  const validation = profileDraftValidation(draft, botConfigs, availableModelCount, onlyPassThroughModels);
  const optionalFieldLabel = "Optional";
  const requiredFieldLabel = "Required";
  const advancedIssueCount = [
    validation.allowedModels,
    validation.bot,
    validation.claudeSettings,
    validation.handoff,
    validation.env
  ].filter(Boolean).length;
  const advancedSummary = advancedIssueCount > 0
    ? "Advanced settings need attention"
    : "Models, paths, routing, bot, compact, Claude settings, and env";
  const handleAppPathDrop = useCallback((event: ReactDragEvent<HTMLElement>) => {
    if (!showAppPathField) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    setAppPathDragActive(false);
    const appPath = appPathFromDropEvent(event);
    if (appPath) {
      onChange({ appPath });
    }
  }, [onChange, showAppPathField]);
  const handleAppPathDragOver = useCallback((event: ReactDragEvent<HTMLElement>) => {
    if (!showAppPathField) {
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    setAppPathDragActive(true);
  }, [showAppPathField]);
  const handleAppPathDragLeave = useCallback(() => {
    setAppPathDragActive(false);
  }, []);

  return (
    <>
      <div
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        onDragLeave={showAppPathField ? handleAppPathDragLeave : undefined}
        onDragOver={showAppPathField ? handleAppPathDragOver : undefined}
        onDrop={showAppPathField ? handleAppPathDrop : undefined}
      >
        <Field label="Agent" requirement="required" requirementLabel={requiredFieldLabel}>
          <AgentSelectControl
            agentOptions={agentOptions}
            onChange={(agent) => onChange(agent === "grok" || agent === "kimi" || agent === "pi"
              ? {
                  agent,
                  availableModels: [],
                  botConfigId: "",
                  botConfigured: true,
                  botEnabled: false,
                  model: "",
                  scope: "llmr",
                  surface: "cli"
                }
              : agent === "kilo"
                ? {
                    agent,
                    botConfigId: "",
                    botConfigured: true,
                    botEnabled: false,
                    surface: "cli"
                  }
              : agent === "workbuddy" || agent === "zcode"
                  ? { agent, surface: "app" }
                  : { agent })}
            value={draft.agent}
          />
        </Field>
        <Field label="Profile name" requirement="required" requirementLabel={requiredFieldLabel}>
          <Input value={draft.name} onChange={(event) => onChange({ name: event.target.value })} />
          {validation.name ? <ProfileFieldHint>{validation.name}</ProfileFieldHint> : null}
        </Field>
        <Field label="Effect scope" requirement="required" requirementLabel={requiredFieldLabel}>
          <SelectControl
            onChange={(scope) => onChange({ scope: normalizeProfileScope(scope) })}
            options={draft.agent === "grok" || draft.agent === "kimi" || draft.agent === "pi"
                ? profileScopeOptions.filter((option) => option.value === "llmr")
                : profileScopeOptions}
            value={draft.scope}
          />
          {draft.agent === "claude-code" && draft.surface === "auto" ? (
            <p className="text-[12px] text-muted-foreground">Applies to the CLI entry. The App entry uses the toggle below.</p>
          ) : null}
          {draft.agent === "claude-code" && draft.surface === "app" ? (
            <p className="text-[12px] text-muted-foreground">The App entry uses the toggle below.</p>
          ) : null}
          {draft.scope === "global" && (draft.agent === "claude-code" || draft.agent === "codex") ? (
            <p className="text-[12px] text-muted-foreground">
              LLMR rewrites {draft.agent === "codex" ? "~/.codex/config.toml" : "~/.claude/settings.json"} while it runs. It keeps a copy of your file if you had one, and puts things back when you quit LLMR or click Restore original settings.{draft.agent === "claude-code" ? " If that file is a link, LLMR writes to the file it links to and keeps the link." : null}
            </p>
          ) : null}
        </Field>
        <Field label="Entry mode" requirement="required" requirementLabel={requiredFieldLabel}>
          <SelectControl
            onChange={(surface) => {
              const nextSurface = normalizeProfileSurface(surface);
              onChange(nextSurface !== "cli"
                ? { surface: nextSurface }
                : {
                    botConfigId: "",
                    botConfigured: true,
                    botEnabled: false,
                    surface: nextSurface
                  });
            }}
            options={draft.agent === "workbuddy" || draft.agent === "zcode"
                ? profileSurfaceOptions.filter((option) => option.value === "app")
                : draft.agent === "grok" || draft.agent === "kimi" || draft.agent === "pi" || draft.agent === "kilo"
                    ? profileSurfaceOptions.filter((option) => option.value === "cli")
                    : profileSurfaceOptions}
            value={draft.surface}
          />
        </Field>
        {draft.agent === "claude-code" && draft.surface !== "cli" ? (
          <div className="min-w-0 space-y-1">
            <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-muted/20 px-3 py-2">
              <span className="text-[12px] font-medium">Route Claude App launched outside LLMR through LLMR</span>
              <Toggle ariaLabel="Route Claude App launched outside LLMR through LLMR" checked={draft.claudeAppTakeover} onChange={(claudeAppTakeover) => onChange({ claudeAppTakeover })} />
            </div>
            <p className="text-[12px] text-muted-foreground">Also applies to launches from the Dock or an account switcher. Claude App then opens in third-party mode, signed out of claude.ai. Only one profile can have this on.</p>
          </div>
        ) : null}
        {draft.agent === "codex" && draft.surface !== "cli" && draft.scope !== "global" ? (
          <p className="min-w-0 text-[12px] text-muted-foreground">The ChatGPT app opened from this profile signs in with your personal Codex login (~/.codex/auth.json) unless you signed in inside the profile's own Codex home.</p>
        ) : null}
        {draft.agent === "claude-code" && draft.surface !== "app" && draft.scope !== "global" ? (
          <div className="min-w-0 space-y-1">
            <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-muted/20 px-3 py-2">
              <span className="text-[12px] font-medium">Use my ~/.claude in the terminal</span>
              <Toggle ariaLabel="Use my ~/.claude in the terminal" checked={draft.claudeCodeSharedHome} onChange={(claudeCodeSharedHome) => onChange({ claudeCodeSharedHome })} />
            </div>
            <p className="text-[12px] text-muted-foreground">Claude Code keeps your login, history, plugins and settings, and LLMR passes its gateway settings for each launch. LLMR does not write your settings.json.</p>
          </div>
        ) : null}
        {draft.agent === "claude-code" && draft.surface !== "app" ? (
          <div className="min-w-0 space-y-1">
            <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-muted/20 px-3 py-2">
              <span className="text-[12px] font-medium">Sign in with my Claude login</span>
              <Toggle ariaLabel="Sign in with my Claude login" checked={claudeLoginEnabled(draft.envRows)} onChange={(enabled) => onChange({ envRows: withClaudeLogin(draft.envRows, enabled) })} />
            </div>
            <p className="text-[12px] text-muted-foreground">Claude Code sends your claude.ai login and LLMR forwards it to Anthropic without storing it. The model list is Claude Code's own. The gateway key is written to the settings file of this profile, or to the file it links to.</p>
            {claudeLogin && claudeLoginProviderMissing ? (
              <p className="text-[12px] text-muted-foreground">No Claude Code API provider is on. Add it under Providers, or turn it on. Until then this profile uses your other providers.</p>
            ) : null}
            {claudeLogin && draft.scope !== "global" && !draft.claudeCodeSharedHome ? (
              <p className="text-[12px] text-muted-foreground">This profile has its own Claude home and starts signed out. Run /login once inside it, or turn on Use my ~/.claude in the terminal.</p>
            ) : null}
            {claudeLogin && draft.availableModels.length > 0 ? (
              <p className="text-[12px] text-muted-foreground">This profile has an allowed model list. In Claude login mode it applies to every model Claude Code uses, including a pick from its own /model list and its background model. A request for a model that is not in the list is refused. The list is under Advanced settings.</p>
            ) : null}
          </div>
        ) : null}
        {namesPassThroughModel ? (
          <p className="text-[12px] text-muted-foreground sm:col-span-2">This profile names a Claude Code API model. Those work only in a Claude Code profile with Sign in with my Claude login on.</p>
        ) : null}
        {draft.agent === "claude-code" ? (
          <>
            <Field
              label="Default model"
              requirement={defaultModelOptional ? "optional" : "required"}
              requirementLabel={defaultModelOptional ? optionalFieldLabel : requiredFieldLabel}
            >
              <ModelSelector
                placeholder={defaultModelOptional ? "Keep Claude Code default" : "Select default model"}
                providers={providers}
                value={draft.model}
                virtualModelProfiles={virtualModelProfiles}
                onChange={(model) => onChange({ model })}
              />
              {validation.defaultModel ? <ProfileFieldHint>{validation.defaultModel}</ProfileFieldHint> : null}
              {claudeLoginNotice("model")}
            </Field>
            <Field label="Fable model" requirement="optional" requirementLabel={optionalFieldLabel}>
              <ModelSelector
                placeholder="Keep Claude Code default"
                providers={providers}
                value={draft.fableModel}
                virtualModelProfiles={virtualModelProfiles}
                onChange={(fableModel) => onChange({ fableModel })}
              />
              {claudeLoginNotice("fableModel")}
            </Field>
            <Field label="Opus model" requirement="optional" requirementLabel={optionalFieldLabel}>
              <ModelSelector
                placeholder="Keep Claude Code default"
                providers={providers}
                value={draft.opusModel}
                virtualModelProfiles={virtualModelProfiles}
                onChange={(opusModel) => onChange({ opusModel })}
              />
              {claudeLoginNotice("opusModel")}
            </Field>
            <Field label="Sonnet model" requirement="optional" requirementLabel={optionalFieldLabel}>
              <ModelSelector
                placeholder="Keep Claude Code default"
                providers={providers}
                value={draft.sonnetModel}
                virtualModelProfiles={virtualModelProfiles}
                onChange={(sonnetModel) => onChange({ sonnetModel })}
              />
              {claudeLoginNotice("sonnetModel")}
            </Field>
            <Field label="Haiku model" requirement="optional" requirementLabel={optionalFieldLabel}>
              <ModelSelector
                placeholder="Keep Claude Code default"
                providers={providers}
                value={draft.haikuModel}
                virtualModelProfiles={virtualModelProfiles}
                onChange={(haikuModel) => onChange({ haikuModel, smallFastModel: haikuModel })}
              />
              {claudeLoginNotice("haikuModel")}
            </Field>
          </>
        ) : draft.agent === "grok" ? (
          <Field className="sm:col-span-2" label="Grok model" requirement="optional" requirementLabel={optionalFieldLabel}>
            <ModelSelector
              placeholder={modelPlaceholder}
              providers={providers}
              value={draft.model}
              virtualModelProfiles={virtualModelProfiles}
              onChange={(model) => onChange({ model })}
            />
          </Field>
        ) : draft.agent === "pi" ? (
          <Field className="sm:col-span-2" label="Pi model" requirement="optional" requirementLabel={optionalFieldLabel}>
            <ModelSelector
              placeholder={modelPlaceholder}
              providers={providers}
              value={draft.model}
              virtualModelProfiles={virtualModelProfiles}
              onChange={(model) => onChange({ model })}
            />
          </Field>
        ) : draft.agent === "kimi" ? (
          <Field className="sm:col-span-2" label="Kimi model" requirement="required" requirementLabel={requiredFieldLabel}>
            <ModelSelector
              placeholder="Select default model"
              providers={providers}
              value={draft.model}
              virtualModelProfiles={virtualModelProfiles}
              onChange={(model) => onChange({ model })}
            />
            {validation.kimiModel ? <ProfileFieldHint>{validation.kimiModel}</ProfileFieldHint> : null}
          </Field>
        ) : (
          <Field className="sm:col-span-2" label={draft.agent === "zcode" ? "ZCode model" : draft.agent === "opencode" ? "OpenCode model" : draft.agent === "kilo" ? "Kilo model" : draft.agent === "workbuddy" ? "Workbuddy model" : "Codex model"} requirement="optional" requirementLabel={optionalFieldLabel}>
            <ModelSelector
              placeholder={modelPlaceholder}
              providers={providers}
              value={draft.model}
              virtualModelProfiles={virtualModelProfiles}
              onChange={(model) => onChange({ model })}
            />
          </Field>
        )}
        <div className="sm:col-span-2">
          <button
            className={cn(
              "flex min-h-9 w-full min-w-0 items-center justify-between gap-3 rounded-md border border-border bg-muted/20 px-3 py-2 text-left outline-none transition-colors hover:bg-muted/35 focus-visible:ring-2 focus-visible:ring-ring/25",
              advancedOpen && "rounded-b-none"
            )}
            onClick={() => setAdvancedOpen((current) => !current)}
            type="button"
          >
            <span className="min-w-0">
              <span className="block truncate text-[12px] font-semibold text-foreground">Advanced settings</span>
              <span className={cn("mt-0.5 block truncate text-[11px]", advancedIssueCount > 0 ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground")}>
                {advancedSummary}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-2">
              {advancedIssueCount > 0 ? <Badge variant="warning">{advancedIssueCount}</Badge> : null}
              <ChevronDown className={cn("h-3.5 w-3.5 text-muted-foreground transition-transform", advancedOpen && "rotate-180")} />
            </span>
          </button>
          <AnimatePresence initial={false}>
            {advancedOpen ? (
              <motion.div
                animate={{ height: "auto", opacity: 1 }}
                className="overflow-hidden"
                exit={{ height: 0, opacity: 0 }}
                initial={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.16 }}
              >
                <div className="grid grid-cols-1 gap-3 rounded-b-md border border-t-0 border-border bg-background/60 p-3 sm:grid-cols-2">
                  {draft.agent === "claude-code" || draft.agent === "codex" ? (
                    <ProfileEnhancedRouteSetting draft={draft} onChange={onChange} />
                  ) : null}
                  <ProfileRoutingSettings
                    draft={draft}
                    onChange={onChange}
                    providers={providers}
                  />
                  <Field className="sm:col-span-2" label="Allowed model list" requirement="optional" requirementLabel={optionalFieldLabel}>
                    <ModelMultiSelector
                      providers={providers}
                      hasExplicitSelection={hasExplicitAllowedModelSelection}
                      requiredValues={draft.model.trim() ? [draft.model] : []}
                      value={allowedModelSelectorValue}
                      virtualModelProfiles={virtualModelProfiles}
                      onChange={(availableModels) => {
                        const nextAvailableModels = normalizeAllowedModelSelection(availableModels, allAllowedModelValues);
                        onChange({
                          availableModels: nextAvailableModels,
                          model: nextAvailableModels.length === 0 || nextAvailableModels.includes(draft.model) ? draft.model : nextAvailableModels[0] ?? ""
                        });
                      }}
                    />
                    {validation.allowedModels ? <ProfileFieldHint>{validation.allowedModels}</ProfileFieldHint> : null}
                  </Field>
                  {draft.agent === "codex" ? (
                    <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-muted/20 px-3 py-2">
                      <span className="text-[12px] font-medium">Show all sessions</span>
                      <Toggle checked={draft.showAllSessions} onChange={(showAllSessions) => onChange({ showAllSessions })} />
                    </div>
                  ) : null}
                  {draft.agent === "claude-code" || draft.agent === "codex" ? (
                    <div className="sm:col-span-2">
                      <ManagedCompactSetting
                        agent={draft.agent}
                        checked={draft.managedCompact}
                        onChange={(managedCompact) => onChange({ managedCompact })}
                      />
                    </div>
                  ) : null}
                  {draft.surface !== "cli" ? (
                    <div className="sm:col-span-2">
                      <BotGatewaySelectForm botConfigs={botConfigs} draft={draft} onChange={onChange} onCreateBot={onCreateBot} />
                      {validation.bot ? <ProfileFieldHint>{validation.bot}</ProfileFieldHint> : null}
                      {validation.handoff ? <ProfileFieldHint>{validation.handoff}</ProfileFieldHint> : null}
                    </div>
                  ) : null}
                  {showAppPathField && appPathLabel ? (
                    <Field className="sm:col-span-2" label={appPathLabel} requirement="optional" requirementLabel={optionalFieldLabel}>
                      <Input
                        className={appPathDragActive ? "border-primary bg-primary/5" : undefined}
                        placeholder="Drop the app here or paste the executable path"
                        value={draft.appPath}
                        onChange={(event) => onChange({ appPath: event.target.value })}
                      />
                    </Field>
                  ) : null}
                  {draft.agent === "claude-code" ? (
                    <ClaudeConfigEditor
                      draft={draft}
                      error={validation.claudeSettings ? validation.claudeSettings : ""}
                      onChange={onChange}
                    />
                  ) : null}
                  <Field className="sm:col-span-2" label="Environment variables" requirement="optional" requirementLabel={optionalFieldLabel}>
                    <KeyValueRowsControl
                      addLabel="Add env variable"
                      rows={draft.envRows}
                      onChange={(envRows) => onChange({ envRows })}
                    />
                    {validation.env ? <ProfileFieldHint>{validation.env}</ProfileFieldHint> : null}
                  </Field>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </div>
      {validation.models ? (
        <div className="mt-3 flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-[12px] text-amber-700 dark:text-amber-300">
          <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{validation.models}</span>
        </div>
      ) : null}
      {error ? (
        <div className="mt-3 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">
          {error}
        </div>
      ) : null}
    </>
  );
}

function ProfileRoutingSettings({
  draft,
  onChange,
  providers
}: {
  draft: AddProfileDraft;
  onChange: (patch: Partial<AddProfileDraft>) => void;
  providers: GatewayProviderConfig[];
}) {
  const [ruleDialog, setRuleDialog] = useState<{ draft: AddRoutingRuleDraft; index?: number }>();
  const canSubmitRule = ruleDialog ? isRoutingRuleDraftSubmittable(ruleDialog.draft) : false;

  function openAddRuleDialog() {
    setRuleDialog({
      draft: createRoutingRuleDraft()
    });
  }

  function openEditRuleDialog(index: number) {
    const rule = draft.routingRules[index];
    if (!rule) {
      return;
    }
    setRuleDialog({
      draft: createProfileRoutingRuleDraftFromRule(rule),
      index
    });
  }

  function updateRuleDialog(patch: Partial<AddRoutingRuleDraft>) {
    setRuleDialog((current) => current ? { ...current, draft: { ...current.draft, ...patch } } : current);
  }

  function submitRuleDialog() {
    if (!ruleDialog || !canSubmitRule) {
      return;
    }
    const rule = routingRuleFromDraft(
      ruleDialog.draft,
      draft.routingRules,
      ruleDialog.index === undefined ? undefined : draft.routingRules[ruleDialog.index]
    );
    const routingRules = ruleDialog.index === undefined
      ? [...draft.routingRules, rule]
      : draft.routingRules.map((item, index) => index === ruleDialog.index ? rule : item);
    onChange({
      routingEnabled: true,
      routingRules
    });
    setRuleDialog(undefined);
  }

  function removeRule(index: number) {
    onChange({
      routingRules: draft.routingRules.filter((_, ruleIndex) => ruleIndex !== index)
    });
  }

  return (
    <div className="sm:col-span-2 rounded-md border border-border bg-muted/20 p-3">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[12px] font-semibold">Profile routing</div>
          {draft.routingEnabled ? (
            <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
              {`${draft.routingRules.length} ${draft.routingRules.length === 1 ? "route" : "routes"}`}
            </div>
          ) : null}
        </div>
        <Toggle
          checked={draft.routingEnabled}
          onChange={(routingEnabled) => onChange({ routingEnabled })}
        />
      </div>
      {draft.routingEnabled ? (
        <div className="mt-3 grid grid-cols-1 gap-3 border-t border-border/70 pt-3">
          <div className="rounded-md border border-border bg-background p-3">
            <div className="flex min-w-0 items-center justify-between gap-3">
              <span className="text-[12px] font-medium">Profile routes</span>
              <Button onClick={openAddRuleDialog} size="sm" type="button" variant="outline">
                <Plus className="h-3.5 w-3.5" />
                Add
              </Button>
            </div>
            <div className="mt-3 space-y-2 border-t border-border/70 pt-3">
              {draft.routingRules.length === 0 ? (
                <div className="rounded-md border border-dashed border-border bg-muted/20 px-3 py-2 text-[12px] text-muted-foreground">
                  No routing rules configured
                </div>
              ) : draft.routingRules.map((rule, index) => (
                <div className="grid min-w-0 grid-cols-[1fr_auto] gap-2 rounded-md border border-border px-3 py-2" key={`${rule.id}-${index}`}>
                  <button
                    className="min-w-0 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
                    onClick={() => openEditRuleDialog(index)}
                    type="button"
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <span className="truncate text-[12px] font-semibold">{rule.name || "Unnamed"}</span>
                      <Badge variant={rule.enabled ? "success" : "outline"}>{rule.enabled ? "Enabled" : "Disabled"}</Badge>
                      <Badge variant="outline">{routerRuleTypeLabel(rule.type)}</Badge>
                    </div>
                    <div className="mt-1 min-w-0 truncate text-[11px] text-muted-foreground" title={formatRouterRuleCondition(rule)}>
                      {formatRouterRuleCondition(rule)}
                    </div>
                    <div className="mt-0.5 min-w-0 truncate font-mono text-[11px] text-muted-foreground" title={formatRouterRuleTarget(rule)}>
                      {formatRouterRuleTarget(rule)}
                    </div>
                  </button>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button aria-label="Edit" onClick={() => openEditRuleDialog(index)} size="iconSm" title="Edit" type="button" variant="ghost">
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button aria-label="Remove" onClick={() => removeRule(index)} size="iconSm" title="Remove" type="button" variant="ghost">
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
      {ruleDialog ? (
        <AddRoutingRuleDialog
          canSubmit={canSubmitRule}
          draft={ruleDialog.draft}
          mode={ruleDialog.index === undefined ? "add" : "edit"}
          onChange={updateRuleDialog}
          onClose={() => setRuleDialog(undefined)}
          onSubmit={submitRuleDialog}
          allowedRuleTypes={["condition"]}
          providers={providers}
        />
      ) : null}
    </div>
  );
}

function ProfileEnhancedRouteSetting({
  draft,
  onChange
}: {
  draft: AddProfileDraft;
  onChange: (patch: Partial<AddProfileDraft>) => void;
}) {
  const enhancedRouteDescription = draft.agent === "codex"
    ? "LLMR built-in Codex routing optimizes requests to third-party models for this profile."
    : "LLMR built-in Claude Code routing optimizes requests to third-party models for this profile.";

  return (
    <div className="sm:col-span-2 rounded-md border border-border bg-muted/20 p-3">
      <div className="flex min-w-0 items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="text-[12px] font-semibold">Enhanced route</span>
          <Tooltip
            aria-label={enhancedRouteDescription}
            className="h-5 w-5 items-center justify-center rounded-full text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
            content={enhancedRouteDescription}
            contentClassName="w-[260px] max-w-[calc(100vw-64px)] whitespace-normal px-2.5 py-2 text-left font-medium leading-4"
            side="right"
            tabIndex={0}
          >
            <button
              aria-label={enhancedRouteDescription}
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:bg-muted focus-visible:text-foreground focus-visible:ring-2 focus-visible:ring-ring/25"
              type="button"
            >
              <Info className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </Tooltip>
        </span>
        <Toggle
          checked={draft.routingEnhancedRoute}
          onChange={(routingEnhancedRoute) => onChange({ routingEnhancedRoute })}
        />
      </div>
    </div>
  );
}

function ClaudeConfigEditor({
  draft,
  error,
  onChange
}: {
  draft: AddProfileDraft;
  error: string;
  onChange: (patch: Partial<AddProfileDraft>) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="sm:col-span-2 rounded-md border border-border bg-muted/20 p-3">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            <Settings className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="truncate text-[12px] font-semibold">Claude settings</span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button onClick={() => setOpen(true)} size="sm" type="button" variant="outline">
            <Settings className="h-3.5 w-3.5" />
            Edit Claude settings
          </Button>
        </div>
      </div>
      {error ? <ProfileFieldHint>{error}</ProfileFieldHint> : null}
      {open ? (
        <Dialog onOpenChange={setOpen} open>
          <DialogContent className="h-[min(780px,calc(100dvh-1.5rem))] max-w-[980px]">
            <DialogHeader>
              <DialogTitle>Claude settings</DialogTitle>
              <Button aria-label="Close dialog" onClick={() => setOpen(false)} size="iconSm" title="Close" type="button" variant="ghost">
                <X className="h-4 w-4" />
              </Button>
            </DialogHeader>
            <DialogBody className="overflow-hidden p-0">
              <ClaudeConfigEditorContent
                draft={draft}
                error={error}
                onChange={onChange}
              />
            </DialogBody>
            <DialogFooter>
              <Button onClick={() => setOpen(false)} type="button" variant="outline">
                Done
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}

function ClaudeConfigEditorContent({
  draft,
  error,
  onChange
}: {
  draft: AddProfileDraft;
  error: string;
  onChange: (patch: Partial<AddProfileDraft>) => void;
}) {
  const [tab, setTab] = useState<typeof CLAUDE_CONFIG_SETTINGS_TAB | typeof CLAUDE_CONFIG_ENV_TAB>(CLAUDE_CONFIG_SETTINGS_TAB);
  const [query, setQuery] = useState("");
  const [configuredFilter, setConfiguredFilter] = useState("all");
  const [rawInputs, setRawInputs] = useState<Record<string, string>>({});
  const [inputErrors, setInputErrors] = useState<Record<string, string>>({});
  const settings = useMemo(() => claudeSettingsDraftObject(draft.claudeSettingsText), [draft.claudeSettingsText]);
  const env = useMemo(() => envRowsRecord(draft.envRows), [draft.envRows]);
  const options = tab === CLAUDE_CONFIG_SETTINGS_TAB ? claudeCodeConfigOptions.settings : claudeCodeConfigOptions.env;
  const filteredOptions = useMemo(() =>
    options.filter((option) => claudeConfigOptionVisible(option, {
      configuredFilter,
      env,
      query,
      settings,
      tab
    })),
  [configuredFilter, env, options, query, settings, tab]);

  function clearInputState(inputId: string) {
    setRawInputs((current) => {
      if (!hasOwnValue(current, inputId)) {
        return current;
      }
      const next = { ...current };
      delete next[inputId];
      return next;
    });
    setInputErrors((current) => {
      if (!hasOwnValue(current, inputId)) {
        return current;
      }
      const next = { ...current };
      delete next[inputId];
      return next;
    });
  }

  function setInputError(inputId: string, value: string, issue: string) {
    setRawInputs((current) => ({ ...current, [inputId]: value }));
    setInputErrors((current) => ({ ...current, [inputId]: issue }));
  }

  function updateSetting(option: ClaudeCodeConfigOption, value: unknown | undefined) {
    const nextSettings = cloneSettingsObject(settings);
    const pathParts = claudeConfigOptionPath(option);
    if (value === undefined) {
      deleteSettingsPath(nextSettings, pathParts);
    } else {
      setSettingsPath(nextSettings, pathParts, value);
    }
    onChange({ claudeSettingsText: formatClaudeSettingsDraft(nextSettings) });
  }

  function updateSettingInput(option: ClaudeCodeConfigOption, value: string) {
    const inputId = claudeConfigInputId(CLAUDE_CONFIG_SETTINGS_TAB, option.key);
    const parsed = parseClaudeConfigInputValue(option, value);
    if (!parsed.ok) {
      setInputError(inputId, value, parsed.error);
      return;
    }
    clearInputState(inputId);
    updateSetting(option, parsed.value);
  }

  function updateEnv(option: ClaudeCodeConfigOption, value: string) {
    const inputId = claudeConfigInputId(CLAUDE_CONFIG_ENV_TAB, option.key);
    clearInputState(inputId);
    onChange({ envRows: updateEnvRows(draft.envRows, option.key, value) });
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex min-w-0 flex-wrap items-center gap-2 border-b border-border p-3">
        <div className="grid h-8 shrink-0 grid-cols-2 rounded-md border border-border bg-background p-0.5">
          {([
            { label: "Settings", value: CLAUDE_CONFIG_SETTINGS_TAB },
            { label: "Environment", value: CLAUDE_CONFIG_ENV_TAB }
          ] as const).map((item) => (
            <button
              className={cn(
                "h-7 rounded-[5px] px-3 text-[12px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/25",
                tab === item.value ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
              )}
              key={item.value}
              onClick={() => setTab(item.value)}
              type="button"
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="h-8 pl-8"
            placeholder={tab === CLAUDE_CONFIG_SETTINGS_TAB ? "Search Claude settings" : "Search environment variables"}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <div className="min-w-[150px] shrink-0">
          <SelectControl
            onChange={setConfiguredFilter}
            options={[
              { label: "All items", value: "all" },
              { label: "Configured", value: "configured" },
              { label: "Unset", value: "unset" }
            ]}
            value={configuredFilter}
          />
        </div>
      </div>

      {error ? (
        <div className="border-b border-border px-3 py-2">
          <ProfileFieldHint>{error}</ProfileFieldHint>
        </div>
      ) : null}

      <div className="min-h-0 flex-1 overflow-auto bg-background">
        {filteredOptions.length === 0 ? (
          <div className="px-3 py-8 text-center text-[12px] text-muted-foreground">
            {tab === CLAUDE_CONFIG_SETTINGS_TAB ? "No matching Claude settings" : "No matching environment variables"}
          </div>
        ) : filteredOptions.map((option) => {
          const inputId = claudeConfigInputId(tab, option.key);
          const description = claudeConfigOptionDescription(option);
          const currentValue = tab === CLAUDE_CONFIG_SETTINGS_TAB
            ? readSettingsPath(settings, claudeConfigOptionPath(option))
            : env[option.key];
          const active = currentValue !== undefined;
          const managedOnly = tab === CLAUDE_CONFIG_SETTINGS_TAB && isManagedOnlyClaudeSetting(option);
          const rawValue = hasOwnValue(rawInputs, inputId)
            ? rawInputs[inputId]
            : formatClaudeConfigInputValue(currentValue);
          const inputError = inputErrors[inputId];

          return (
            <div className="grid min-w-0 gap-2 border-b border-border/60 p-3 last:border-b-0" key={`${tab}-${option.key}`}>
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <code className="min-w-0 truncate rounded border border-border bg-muted/30 px-1.5 py-0.5 font-mono text-[11px] font-semibold">
                  {option.key}
                </code>
                {option.valueKind ? <Badge variant="outline">{option.valueKind}</Badge> : null}
                {active ? <Badge variant="success">Set</Badge> : null}
              </div>
              {description ? (
                <div className="text-[11px] leading-4 text-muted-foreground">
                  {description}
                </div>
              ) : null}
              <div className="flex min-w-0 items-start gap-2">
                {tab === CLAUDE_CONFIG_SETTINGS_TAB && option.valueKind === "boolean" ? (
                  <div className="flex min-h-8 flex-1 items-center">
                    <Toggle
                      checked={currentValue === true}
                      disabled={managedOnly}
                      onChange={(checked) => updateSetting(option, checked)}
                      title={option.key}
                    />
                  </div>
                ) : (
                  <Input
                    className="min-h-8 flex-1 font-mono text-[12px]"
                    disabled={managedOnly}
                    placeholder={managedOnly ? "Managed settings can only be set by administrators." : claudeConfigPlaceholder(option, tab)}
                    value={managedOnly ? "" : rawValue}
                    onChange={(event) =>
                      tab === CLAUDE_CONFIG_SETTINGS_TAB
                        ? updateSettingInput(option, event.target.value)
                        : updateEnv(option, event.target.value)}
                  />
                )}
                {active ? (
                  <Button
                    aria-label={`Remove ${option.key}`}
                    disabled={managedOnly}
                    onClick={() =>
                      tab === CLAUDE_CONFIG_SETTINGS_TAB
                        ? updateSetting(option, undefined)
                        : updateEnv(option, "")}
                    size="iconSm"
                    title="Remove"
                    type="button"
                    variant="ghost"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                ) : null}
              </div>
              {inputError ? <ProfileFieldHint>{inputError}</ProfileFieldHint> : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function claudeConfigInputId(tab: string, key: string): string {
  return `${tab}:${key}`;
}

function claudeConfigOptionPath(option: ClaudeCodeConfigOption): string[] {
  return option.path?.length ? option.path : option.key.split(".").filter(Boolean);
}

function claudeConfigOptionDescription(option: ClaudeCodeConfigOption): string {
  return option.description?.trim() || "";
}

function claudeConfigOptionMatches(option: ClaudeCodeConfigOption, query: string): boolean {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) {
    return true;
  }
  return [
    option.key,
    option.type ?? "",
    option.valueKind ?? "",
    option.default ?? "",
    claudeConfigOptionDescription(option)
  ].some((value) => value.toLowerCase().includes(normalizedQuery));
}

function claudeConfigOptionVisible(
  option: ClaudeCodeConfigOption,
  filter: {
    configuredFilter: string;
    env: Record<string, string>;
    query: string;
    settings: Record<string, unknown>;
    tab: typeof CLAUDE_CONFIG_SETTINGS_TAB | typeof CLAUDE_CONFIG_ENV_TAB;
  }
): boolean {
  if (!claudeConfigOptionMatches(option, filter.query)) {
    return false;
  }
  const active = isClaudeConfigOptionActive(option, filter.tab, filter.settings, filter.env);
  if (filter.configuredFilter === "configured") {
    return active;
  }
  if (filter.configuredFilter === "unset") {
    return !active;
  }
  return true;
}

function isClaudeConfigOptionActive(
  option: ClaudeCodeConfigOption,
  tab: typeof CLAUDE_CONFIG_SETTINGS_TAB | typeof CLAUDE_CONFIG_ENV_TAB,
  settings: Record<string, unknown>,
  env: Record<string, string>
): boolean {
  return tab === CLAUDE_CONFIG_SETTINGS_TAB
    ? readSettingsPath(settings, claudeConfigOptionPath(option)) !== undefined
    : env[option.key] !== undefined;
}

function claudeSettingsDraftObject(value: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(value) as unknown;
    return isPlainRecord(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function envRowsRecord(rows: KeyValueDraftRow[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const row of rows) {
    const key = row.key.trim();
    if (key) {
      result[key] = row.value;
    }
  }
  return result;
}

function updateEnvRows(rows: KeyValueDraftRow[], key: string, value: string): KeyValueDraftRow[] {
  const nextRows = rows.filter((row) => row.key.trim() !== key);
  return value.trim()
    ? [...nextRows, createKeyValueDraftRow(key, value)]
    : nextRows;
}

function cloneSettingsObject(value: Record<string, unknown>): Record<string, unknown> {
  return JSON.parse(JSON.stringify(value)) as Record<string, unknown>;
}

function readSettingsPath(value: Record<string, unknown>, pathParts: string[]): unknown {
  let current: unknown = value;
  for (const key of pathParts) {
    if (!isPlainRecord(current) || !hasOwnValue(current, key)) {
      return undefined;
    }
    current = current[key];
  }
  return current;
}

function setSettingsPath(target: Record<string, unknown>, pathParts: string[], value: unknown): void {
  const key = pathParts[0];
  if (!key) {
    return;
  }
  if (pathParts.length === 1) {
    target[key] = value;
    return;
  }
  const current = target[key];
  const child = isPlainRecord(current) ? current : {};
  target[key] = child;
  setSettingsPath(child, pathParts.slice(1), value);
}

function deleteSettingsPath(target: Record<string, unknown>, pathParts: string[]): boolean {
  const key = pathParts[0];
  if (!key || !hasOwnValue(target, key)) {
    return false;
  }
  if (pathParts.length === 1) {
    delete target[key];
    return true;
  }
  const child = target[key];
  if (!isPlainRecord(child)) {
    return false;
  }
  const changed = deleteSettingsPath(child, pathParts.slice(1));
  if (changed && Object.keys(child).length === 0) {
    delete target[key];
  }
  return changed;
}

function hasOwnValue(value: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}

type ClaudeConfigInputParseResult =
  | { ok: true; value: unknown | undefined }
  | { error: string; ok: false };

function parseClaudeConfigInputValue(option: ClaudeCodeConfigOption, value: string): ClaudeConfigInputParseResult {
  const trimmed = value.trim();
  if (!trimmed) {
    return { ok: true, value: undefined };
  }
  switch (option.valueKind) {
    case "boolean": {
      const normalized = trimmed.toLowerCase();
      if (normalized === "true" || normalized === "false") {
        return { ok: true, value: normalized === "true" };
      }
      return { error: "Enter true or false.", ok: false };
    }
    case "integer": {
      const parsed = Number(trimmed);
      return Number.isInteger(parsed)
        ? { ok: true, value: parsed }
        : { error: "Enter an integer.", ok: false };
    }
    case "number": {
      const parsed = Number(trimmed);
      return Number.isFinite(parsed)
        ? { ok: true, value: parsed }
        : { error: "Enter a number.", ok: false };
    }
    case "array": {
      try {
        const parsed = JSON.parse(trimmed) as unknown;
        return Array.isArray(parsed)
          ? { ok: true, value: parsed }
          : { error: "Enter a JSON array.", ok: false };
      } catch {
        return { error: "Enter a JSON array.", ok: false };
      }
    }
    case "object": {
      try {
        const parsed = JSON.parse(trimmed) as unknown;
        return isPlainRecord(parsed)
          ? { ok: true, value: parsed }
          : { error: "Enter a JSON object.", ok: false };
      } catch {
        return { error: "Enter a JSON object.", ok: false };
      }
    }
    default:
      return { ok: true, value };
  }
}

function formatClaudeConfigInputValue(value: unknown): string {
  if (value === undefined) {
    return "";
  }
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return JSON.stringify(value);
}

function claudeConfigPlaceholder(option: ClaudeCodeConfigOption, tab: string): string {
  if (tab === CLAUDE_CONFIG_ENV_TAB) {
    return option.example?.trim() || option.default?.trim() || "";
  }
  const exampleValue = claudeConfigExampleValue(option);
  if (exampleValue !== undefined) {
    return formatClaudeConfigInputValue(exampleValue);
  }
  switch (option.valueKind) {
    case "array":
      return "[]";
    case "boolean":
      return "true";
    case "integer":
    case "number":
      return "1";
    case "object":
      return "{}";
    default:
      return option.default?.trim() || "";
  }
}

function claudeConfigExampleValue(option: ClaudeCodeConfigOption): unknown {
  if (!option.example?.trim()) {
    return undefined;
  }
  try {
    const parsed = JSON.parse(option.example) as unknown;
    return isPlainRecord(parsed) ? readSettingsPath(parsed, claudeConfigOptionPath(option)) : undefined;
  } catch {
    return undefined;
  }
}

function isManagedOnlyClaudeSetting(option: ClaudeCodeConfigOption): boolean {
  const scope = option.scope?.trim().toLowerCase() ?? "";
  return scope.startsWith("managed") && !scope.includes("any file");
}

function createProfileRoutingRuleDraftFromRule(rule: RouterRule): AddRoutingRuleDraft {
  const draft = createRoutingRuleDraftFromRule(rule);
  return draft.type === "condition"
    ? draft
    : {
        ...createRoutingRuleDraft(),
        enabled: rule.enabled,
        name: rule.name
      };
}

function ProfileFieldHint({ children }: { children: ReactNode }) {
  return <div className="text-[11px] leading-4 text-amber-700 dark:text-amber-300">{children}</div>;
}

function firstProfileModelPlaceholder(providers: ReturnType<typeof profileModelProviderOptions>): string {
  const provider = providers[0];
  const model = provider?.models[0];
  return provider && model ? `${provider.name}/${model}` : "";
}

function profileAllowedModelValues(providers: ReturnType<typeof profileModelProviderOptions>): string[] {
  return uniqueStrings(providers.flatMap((provider) =>
    provider.models.map((model) => normalizeProviderModelSelector(`${provider.name}/${model}`))
  ).filter(Boolean));
}

function normalizeAllowedModelSelection(value: string[], allValues: string[]): string[] {
  const selected = uniqueStrings(value.map(normalizeProviderModelSelector).filter(Boolean));
  const allSelected = allValues.length > 0 &&
    selected.length === allValues.length &&
    selected.every((model) => allValues.includes(model));
  return allSelected ? [] : selected;
}

function profileDraftValidation(
  draft: AddProfileDraft,
  botConfigs: BotGatewaySavedConfig[],
  availableModelCount: number,
  onlyPassThroughModels: boolean
): Partial<Record<"allowedModels" | "bot" | "claudeSettings" | "defaultModel" | "env" | "handoff" | "kimiModel" | "models" | "name", string>> {
  const issues: Partial<Record<"allowedModels" | "bot" | "claudeSettings" | "defaultModel" | "env" | "handoff" | "kimiModel" | "models" | "name", string>> = {};
  if (!draft.name.trim()) {
    issues.name = "Profile name is required.";
  }
  if (availableModelCount === 0) {
    issues.models = !onlyPassThroughModels
      ? "Configure at least one enabled provider model before saving an agent profile."
      : draft.agent === "claude-code"
        ? "Your only provider is Claude Code API. Turn on Sign in with my Claude login to use it, or add another provider."
        : "Your only provider is Claude Code API. It works only in a Claude Code profile with Sign in with my Claude login on. Add another provider for this agent.";
  }
  if (draft.agent === "claude-code" && !claudeLoginEnabled(draft.envRows) && !draft.model.trim()) {
    issues.defaultModel = "Default model is required.";
  }
  if (draft.availableModels.length > 0 && !draft.model.trim()) {
    issues.allowedModels = "Default model is required when allowed model list is set.";
  }
  if (draft.agent === "kimi") {
    if (!draft.model.trim()) {
      issues.kimiModel = "Kimi model is required.";
    }
  }
  if (draft.surface !== "cli" && draft.botEnabled && !botConfigs.some((config) => config.id === draft.botConfigId.trim())) {
    issues.bot = "Select an existing bot or turn Bot off.";
  }
  if (draft.surface !== "cli" && draft.botEnabled && draft.botHandoffEnabled && !profileNumberDraftValid(draft.botHandoffIdleSeconds, 30, 86_400)) {
    issues.handoff = "Idle seconds must be between 30 and 86400.";
  }
  if (!validateProfileEnvRows(draft.envRows)) {
    issues.env = "Environment variable rows need valid keys.";
  }
  if (draft.agent === "claude-code" && !isClaudeSettingsDraftValid(draft.claudeSettingsText)) {
    issues.claudeSettings = "Claude settings JSON must be an object.";
  }
  return issues;
}

function profileNumberDraftValid(value: string, min: number, max: number): boolean {
  const numeric = Number(value.trim());
  return Number.isFinite(numeric) && numeric >= min && numeric <= max;
}

function profileAppPathLabel(agent: ProfileConfig["agent"]): "APP_PATH" | undefined {
  if (agent === "claude-code" || agent === "codex" || agent === "opencode" || agent === "workbuddy") {
    return "APP_PATH";
  }
  return undefined;
}

function appPathFromDropEvent(event: ReactDragEvent<HTMLElement>): string {
  for (const file of Array.from(event.dataTransfer.files ?? [])) {
    const path = filePathFromDroppedFile(file);
    if (path) {
      return path;
    }
  }
  return appPathFromDroppedText(
    event.dataTransfer.getData("text/uri-list") ||
    event.dataTransfer.getData("text/plain")
  );
}

function filePathFromDroppedFile(file: File): string {
  try {
    const bridgedPath = window.llmr?.getFilePath?.(file)?.trim();
    if (bridgedPath) {
      return bridgedPath;
    }
  } catch {
    // Fall through to Electron versions that still expose File.path.
  }
  const legacyPath = (file as File & { path?: string }).path?.trim();
  return legacyPath || "";
}

function appPathFromDroppedText(value: string): string {
  const line = value
    .split(/\r?\n/)
    .map((item) => item.trim())
    .find((item) => item && !item.startsWith("#")) || "";
  if (!line) {
    return "";
  }
  if (!line.startsWith("file:")) {
    return line;
  }
  try {
    const pathname = decodeURIComponent(new URL(line).pathname);
    return /^\/[A-Za-z]:\//.test(pathname)
      ? pathname.slice(1)
      : pathname;
  } catch {
    return "";
  }
}

const ADD_BOT_SELECT_VALUE = "__add_bot__";
const HANDOFF_TARGET_NONE_VALUE = "__llmr_handoff_target_none__";

type BotHandoffScanState = {
  error: string;
  loading: boolean;
  results: BotHandoffScanTarget[];
};

const emptyHandoffScanState: BotHandoffScanState = {
  error: "",
  loading: false,
  results: []
};

function BotGatewaySelectForm({
  botConfigs,
  draft,
  onChange,
  onCreateBot
}: {
  botConfigs: BotGatewaySavedConfig[];
  draft: AddProfileDraft;
  onChange: (patch: Partial<AddProfileDraft>) => void;
  onCreateBot: () => void;
}) {
  const requiredFieldLabel = "Required";
  const options = [
    { label: "None", value: "none" },
    ...botConfigs.map((config) => ({ label: botGatewaySavedConfigLabel(config), value: config.id })),
    { label: "Add new bot", value: ADD_BOT_SELECT_VALUE }
  ];
  const selectedValue = draft.botEnabled && draft.botConfigId ? draft.botConfigId : "none";
  const selectedBot = draft.botEnabled
    ? botConfigs.find((config) => config.id === selectedValue)
    : undefined;
  const [wifiScan, setWifiScan] = useState<BotHandoffScanState>(emptyHandoffScanState);
  const [bluetoothScan, setBluetoothScan] = useState<BotHandoffScanState>(emptyHandoffScanState);
  const autoHandoffScanRef = useRef(false);

  const scanHandoffTargets = useCallback(async (kind: "bluetooth" | "wifi") => {
    const setScan = kind === "wifi" ? setWifiScan : setBluetoothScan;
    const scanner = kind === "wifi"
      ? window.llmr?.scanBotHandoffWifiTargets
      : window.llmr?.scanBotHandoffBluetoothTargets;
    if (!scanner) {
      setScan({
        error: "Handoff target scan is available in the Electron app.",
        loading: false,
        results: []
      });
      return;
    }
    setScan({ ...emptyHandoffScanState, loading: true });
    try {
      const results = await scanner();
      setScan({
        error: "",
        loading: false,
        results
      });
    } catch (error) {
      setScan({
        error: formatAppError(error),
        loading: false,
        results: []
      });
    }
  }, []);

  useEffect(() => {
    if (!draft.botEnabled || !draft.botHandoffEnabled || !selectedBot) {
      autoHandoffScanRef.current = false;
      return;
    }
    if (autoHandoffScanRef.current) {
      return;
    }
    autoHandoffScanRef.current = true;
    void scanHandoffTargets("wifi");
    void scanHandoffTargets("bluetooth");
  }, [draft.botEnabled, draft.botHandoffEnabled, scanHandoffTargets, selectedBot]);

  function updateEnabled(botEnabled: boolean) {
    if (!botEnabled) {
      onChange({ botConfigId: "", botConfigured: true, botEnabled: false });
      return;
    }
    const nextBotConfigId = draft.botConfigId || botConfigs[0]?.id || "";
    const nextBot = botConfigs.find((config) => config.id === nextBotConfigId);
    onChange({
      botConfigId: nextBotConfigId,
      botConfigured: true,
      botEnabled: true,
      botForwardAllAgentMessages: nextBot ? nextBot.botGateway.forwardAllAgentMessages !== false : draft.botForwardAllAgentMessages
    });
  }

  function updateBot(value: string) {
    if (value === ADD_BOT_SELECT_VALUE) {
      onCreateBot();
      return;
    }
    if (value === "none") {
      onChange({ botConfigId: "", botConfigured: true, botEnabled: false });
      return;
    }
    const nextBot = botConfigs.find((config) => config.id === value);
    onChange({
      botConfigId: value,
      botConfigured: true,
      botEnabled: true,
      botForwardAllAgentMessages: nextBot ? nextBot.botGateway.forwardAllAgentMessages !== false : draft.botForwardAllAgentMessages
    });
  }

  const botScopeHint = "Bot only forwards messages when opening the APP from LLMR. CLI does not forward messages yet.";

  return (
    <div className="rounded-md border border-border bg-muted/20 px-3 py-2">
      <div className="flex min-w-0 items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="text-[12px] font-medium">Bot</span>
          <Tooltip
            content={botScopeHint}
            contentClassName="w-[260px] max-w-[calc(100vw-64px)] whitespace-normal px-2 py-1.5 text-left font-medium leading-4 sm:w-[280px]"
            side="bottom"
          >
            <button
              aria-label={botScopeHint}
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:bg-muted focus-visible:text-foreground focus-visible:ring-2 focus-visible:ring-ring/25"
              type="button"
            >
              <Info
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
              />
            </button>
          </Tooltip>
        </span>
        <Toggle checked={draft.botEnabled} onChange={updateEnabled} />
      </div>
      {draft.botEnabled ? (
        <div className="mt-3 space-y-3 border-t border-border/70 pt-3">
          <Field label="Select bot" requirement="required" requirementLabel={requiredFieldLabel}>
            <SelectControl onChange={updateBot} options={options} value={selectedValue} />
          </Field>
          {selectedBot ? (
            <>
              <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-background px-3 py-2">
                <span className="text-[12px] font-medium">Forward agent messages</span>
                <Toggle checked={draft.botForwardAllAgentMessages} onChange={(botForwardAllAgentMessages) => onChange({ botForwardAllAgentMessages })} />
              </div>
              <div className="rounded-md border border-border bg-background p-3">
                <div className="flex min-w-0 items-center justify-between gap-3">
                  <span className="text-[12px] font-medium">Handoff</span>
                  <Toggle checked={draft.botHandoffEnabled} onChange={(botHandoffEnabled) => onChange({ botHandoffEnabled })} />
                </div>
                {draft.botHandoffEnabled ? (
                  <div className="mt-3 grid grid-cols-1 gap-3 border-t border-border/70 pt-3 sm:grid-cols-2">
                    <Field label="Idle seconds" requirement="required" requirementLabel={requiredFieldLabel}>
                      <Input
                        min={30}
                        max={86400}
                        type="number"
                        value={draft.botHandoffIdleSeconds}
                        onChange={(event) => onChange({ botHandoffIdleSeconds: event.target.value })}
                      />
                    </Field>
                    <HandoffTargetPicker
                      label="Phone Wi-Fi target"
                      scan={wifiScan}
                      selectedTarget={firstHandoffTarget(draft.botHandoffPhoneWifiTargets)}
                      onRefresh={() => void scanHandoffTargets("wifi")}
                      onSelect={(botHandoffPhoneWifiTargets) => onChange({ botHandoffPhoneWifiTargets })}
                    />
                    <HandoffTargetPicker
                      className="sm:col-span-2"
                      label="Phone Bluetooth target"
                      scan={bluetoothScan}
                      selectedTarget={firstHandoffTarget(draft.botHandoffPhoneBluetoothTargets)}
                      onRefresh={() => void scanHandoffTargets("bluetooth")}
                      onSelect={(botHandoffPhoneBluetoothTargets) => onChange({ botHandoffPhoneBluetoothTargets })}
                    />
                    <div className="sm:col-span-2 rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-[11px] leading-4 text-amber-700 dark:text-amber-300">
                      Phone presence targets are experimental and do not affect runtime handoff yet. Handoff currently uses screen lock and idle time.
                    </div>
                  </div>
                ) : null}
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function HandoffTargetPicker({
  className,
  label,
  scan,
  selectedTarget,
  onRefresh,
  onSelect
}: {
  className?: string;
  label: string;
  scan: BotHandoffScanState;
  selectedTarget: string;
  onRefresh: () => void;
  onSelect: (targetValue: string) => void;
}) {
  const options = selectedTarget && !scan.results.some((target) => handoffTargetMatchesSavedValue(target, selectedTarget))
    ? [
        {
          detail: "",
          id: `selected:${selectedTarget}`,
          label: selectedTarget,
          source: "selected",
          target: selectedTarget
        },
        ...scan.results
      ]
    : scan.results;
  const placeholderText = scan.loading
    ? "Scanning targets"
    : options.length > 0
      ? "Select a scanned target"
      : "No targets found";
  const selectedOption = options.find((target) => handoffTargetMatchesSavedValue(target, selectedTarget));
  const selectValue = selectedTarget || HANDOFF_TARGET_NONE_VALUE;
  const selectOptions = [
    ...(selectedTarget ? [{ label: "None", value: HANDOFF_TARGET_NONE_VALUE }] : []),
    ...(!selectedTarget ? [{ disabled: true, label: placeholderText, value: HANDOFF_TARGET_NONE_VALUE }] : []),
    ...options.map((target) => ({
      label: handoffTargetSelectionText(target),
      value: handoffTargetSavedValue(target)
    }))
  ];

  return (
    <div className={cn("min-w-0 space-y-1", className)}>
      <span className="block truncate text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</span>
      <div className="flex min-w-0 items-center gap-2">
        <Select
          className="min-w-0 flex-1"
          disabled={scan.loading || (!selectedTarget && options.length === 0)}
          onValueChange={(value) => onSelect(value === HANDOFF_TARGET_NONE_VALUE ? "" : value)}
          options={selectOptions}
          value={selectValue}
        />
        <Button
          className="h-8 w-8 border-0 bg-transparent p-0 shadow-none hover:bg-transparent"
          aria-label="Refresh targets"
          disabled={scan.loading}
          onClick={onRefresh}
          title="Refresh targets"
          type="button"
          unstyled
        >
          <RefreshCw className={cn("h-5 w-5 text-muted-foreground hover:text-foreground", scan.loading && "animate-spin")} />
        </Button>
      </div>
      {selectedOption?.detail ? (
        <div className="truncate text-[11px] text-muted-foreground" title={selectedOption.detail}>
          {selectedOption.detail}
        </div>
      ) : null}
      {scan.error ? (
        <div className="break-words text-[11px] text-destructive">{scan.error}</div>
      ) : null}
    </div>
  );
}

function firstHandoffTarget(value: string): string {
  return value.split(/\r?\n/).map((item) => item.trim()).find(Boolean) ?? "";
}

function handoffTargetSelectionText(target: BotHandoffScanTarget): string {
  if (target.source !== "bluetooth") {
    return target.label;
  }
  const label = target.label.trim();
  const value = target.target.trim();
  if (!label || !value || label === value || label.includes(value)) {
    return label || value;
  }
  return `${label}(${value})`;
}

function handoffTargetSavedValue(target: BotHandoffScanTarget): string {
  if (target.source === "bluetooth") {
    return handoffTargetSelectionText(target);
  }
  return target.target;
}

function handoffTargetMatchesSavedValue(target: BotHandoffScanTarget, savedValue: string): boolean {
  return target.target === savedValue || handoffTargetSavedValue(target) === savedValue;
}

export function AddProfileDialog({
  agentOptions,
  botConfigs,
  canSubmit,
  draft,
  error,
  mode = "add",
  onChange,
  onCreateBot,
  onClose,
  providerPlugins,
  providers,
  submitting = false,
  virtualModelProfiles = [],
  onSubmit
}: {
  agentOptions?: ProfileAgentOption[];
  botConfigs: BotGatewaySavedConfig[];
  canSubmit: boolean;
  draft: AddProfileDraft;
  error: string;
  mode?: "add" | "edit";
  onChange: (patch: Partial<AddProfileDraft>) => void;
  onCreateBot: () => void;
  onClose: () => void;
  providerPlugins?: unknown[];
  providers: GatewayProviderConfig[];
  submitting?: boolean;
  virtualModelProfiles?: VirtualModelProfileConfig[];
  onSubmit: () => Promise<boolean> | boolean | void;
}) {
  const { close, confirmation } = useDraftClose(draft, onClose);

  return (
    <>
    <Dialog onOpenChange={(open) => !open && !submitting && close()} open>
      <DialogContent>
        <DialogHeader>
          <div>
            <DialogTitle>{mode === "edit" ? "Edit Profile" : "Add Profile"}</DialogTitle>
          </div>
        </DialogHeader>
        <DialogBody>
          <AddProfileForm
            agentOptions={agentOptions}
            botConfigs={botConfigs}
            draft={draft}
            error={error}
            mode={mode}
            onChange={onChange}
            onCreateBot={onCreateBot}
            providerPlugins={providerPlugins}
            providers={providers}
            virtualModelProfiles={virtualModelProfiles}
          />
        </DialogBody>
        <DialogFooter>
          <div className="flex justify-end gap-2">
            <Button disabled={submitting} onClick={close} type="button" variant="outline">
              Cancel
            </Button>
            <Button disabled={!canSubmit || submitting} onClick={() => void onSubmit()} type="button">
              {submitting || mode === "add" ? (
                <AnimatedIconSwap iconKey={submitting ? "submitting" : "add"}>
                  {submitting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                </AnimatedIconSwap>
              ) : null}
              {mode === "edit" ? "Save" : "Add"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    {confirmation}
    </>
  );
}
