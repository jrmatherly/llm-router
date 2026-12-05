import type { AppConfig, AppsGatewayRemoval, AppsGatewayStatus, ClaudeAppsGatewayLoginStartResult, ManagedAppsGateway, OwnedAppsGatewayDraft } from "@llmr/core/contracts/app";
import {
  appsGatewayAdminLine, appsGatewayBadge, appsGatewayDraftError, appsGatewayRereadSettled, appsGatewayViewWhileReading, type AppsGatewayViewState, loadAppsGatewayView,
  readAppsGatewayAdminHandle, writeAppsGatewayAdminHandle
} from "../shared/apps-gateway";
import { appsGatewayRereadFailed, appsGatewaySignInEndedRereads } from "../shared/apps-gateway-admin";
import { appsGatewayProviderNames } from "../shared/apps-gateway-process";
import { runClaudeAppsGatewayLogin } from "../shared/claude-apps-gateway-login";
import type { AppsGatewayKind } from "../shared/apps-gateway-first-run";
import { AppsGatewayActivityPanel } from "./apps-gateway-activity";
import { AppsGatewayAdminSections, AppsGatewayStoredKey } from "./apps-gateway-admin";
import { AppsGatewayConfigPanel } from "./apps-gateway-config";
import { AppsGatewayKindChoice, OwnedAppsGatewayFormPanel } from "./apps-gateway-first-run";
import { AppsGatewayProcessPanel } from "./apps-gateway-process";
import { ErrorBox, SectionTitle } from "./apps-gateway-parts";
import {
  Badge, Button, Card, CardContent, CardHeader, CardTitle, cn, Field, formatAppError, Globe, Input,
  LoaderCircle, motion, Plus, RefreshCw, Trash2, useEffect, useRef, useState
} from "../shared/index";

const sessionStorageRefused = "This browser does not allow session storage, so the sign-in cannot be kept.";

function adminStorage(): Storage | undefined {
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

function badgeVariant(status: AppsGatewayStatus | undefined) {
  if (!status || status.state === "stopped") return "outline";
  if (status.state === "ready") return "success";
  return status.state === "not-ready" || status.state === "starting" ? "warning" : "danger";
}

function statusLine(status: Exclude<AppsGatewayStatus, { state: "ready" }>): string | undefined {
  if (status.state === "not-ready") return status.reason;
  return status.state === "unreachable" ? status.error : status.detail;
}

export function AppsGatewayStatusSection({ remote, status }: { remote: boolean; status: AppsGatewayStatus | undefined }) {
  return (
    <div className="space-y-1.5 text-[12px]">
      <SectionTitle>Status</SectionTitle>
      <div>{appsGatewayBadge(status)}</div>
      {status?.state === "ready" ? (
        <>
          {status.version ? <div>Version {status.version}</div> : null}
          <div>Protocol version {status.protocolVersion}</div>
        </>
      ) : null}
      {status && status.state !== "ready" ? (
        <>
          {statusLine(status) ? <div className="break-words text-muted-foreground">{statusLine(status)}</div> : null}
          {remote && (status.state === "not-ready" || status.state === "unreachable") ? <div className="text-muted-foreground">Check the address, or ask whoever runs the gateway.</div> : null}
        </>
      ) : null}
    </div>
  );
}

export function AppsGatewayAddButton({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  return (
    <Button disabled={disabled} onClick={onClick} type="button">
      <Plus className="h-4 w-4" />
      Add gateway
    </Button>
  );
}

export function AppsGatewayView({
  config,
  onAddGateway,
  onChangeKey,
  onCreateOwnedGateway,
  onRemoveGateway
}: {
  config: AppConfig;
  onAddGateway: (draft: { name: string; url: string }) => Promise<string | undefined>;
  onChangeKey: (write: () => Promise<ManagedAppsGateway[] | AppsGatewayRemoval>) => Promise<string | undefined>;
  onCreateOwnedGateway: (draft: OwnedAppsGatewayDraft) => Promise<string | undefined>;
  onRemoveGateway: (id: string) => Promise<string | undefined>;
}) {
  const gateways = config.appsGateways;
  const [addOpen, setAddOpen] = useState(false);
  const [draft, setDraft] = useState({ name: "", url: "" });
  const [addError, setAddError] = useState("");
  const [addKind, setAddKind] = useState<AppsGatewayKind>("remote");
  const [platform, setPlatform] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [ownedBusy, setOwnedBusy] = useState(false);
  const [pageError, setPageError] = useState("");
  const [selectedId, setSelectedId] = useState<string | undefined>();
  const [statuses, setStatuses] = useState<Record<string, AppsGatewayStatus>>({});
  const [view, setView] = useState<AppsGatewayViewState>({ state: "loading" });
  const [identityError, setIdentityError] = useState("");
  const [reading, setReading] = useState(false);
  const [viewReads, setViewReads] = useState(0);
  const [processReads, setProcessReads] = useState(0);
  const [activityReads, setActivityReads] = useState(0);
  const [configReads, setConfigReads] = useState(0);
  const [keyBusyId, setKeyBusyId] = useState<string | undefined>();
  const [keyError, setKeyError] = useState<{ id: string; message: string } | undefined>();
  const [loginPrompt, setLoginPrompt] = useState<ClaudeAppsGatewayLoginStartResult | undefined>();
  const login = useRef<ReturnType<typeof runClaudeAppsGatewayLogin> | undefined>(undefined);
  const statusRequest = useRef(0);
  const viewRequest = useRef(0);
  const signInEndedRereads = useRef(new Set<string>());
  const selected = gateways.find((gateway) => gateway.id === selectedId) ?? gateways[0];
  const selectedGatewayId = useRef(selected?.id);
  selectedGatewayId.current = selected?.id;
  const gatewayKey = gateways.map((gateway) => `${gateway.id}=${gateway.url}`).join(" ");

  async function readStatuses() {
    const api = window.llmr;
    if (!api) return;
    const request = ++statusRequest.current;
    let failure = "";
    const entries = await Promise.all(gateways.map(async (gateway): Promise<[string, AppsGatewayStatus] | undefined> => {
      try {
        return [gateway.id, await api.getAppsGatewayStatus({ url: gateway.url })];
      } catch (error) {
        // The status call answers every stored address, so a rejection is LLM Router's own fault, not the gateway's.
        failure = formatAppError(error);
        return undefined;
      }
    }));
    if (request !== statusRequest.current) return;
    setStatuses(Object.fromEntries(entries.filter((entry) => entry !== undefined)));
    setPageError(failure);
  }

  async function readView(gateway: ManagedAppsGateway | undefined): Promise<boolean> {
    const api = window.llmr;
    // A call for a gateway no longer selected would blank the selected one's view and drop its answer.
    if (gateway && gateway.id !== selectedGatewayId.current) return false;
    const request = ++viewRequest.current;
    // Keeping a loaded view keeps its sections mounted, so a re-read leaves what the admin typed.
    setView((current) => (gateway ? appsGatewayViewWhileReading(current, gateway.url) : { state: "loading" }));
    setIdentityError("");
    if (!api || !gateway) return false;
    setReading(true);
    try {
      const next = await loadAppsGatewayView(api, adminStorage(), gateway.url);
      if (request !== viewRequest.current || gateway.id !== selectedGatewayId.current) return false;
      setView(next);
      setViewReads((count) => count + 1);
      if (next.state === "loaded" && next.identityError) setIdentityError(next.identityError);
      if (next.state === "loaded") setStatuses((current) => ({ ...current, [gateway.id]: next.status }));
      return appsGatewayRereadSettled(next);
    } catch (error) {
      if (request === viewRequest.current && gateway.id === selectedGatewayId.current) setIdentityError(formatAppError(error));
      return false;
    } finally {
      if (request === viewRequest.current) setReading(false);
    }
  }

  useEffect(() => {
    void readStatuses();
  }, [gatewayKey]);

  useEffect(() => {
    login.current?.cancel();
    login.current = undefined;
    setLoginPrompt(undefined);
    void readView(selected);
  }, [selected?.id, selected?.url]);

  useEffect(() => () => login.current?.cancel(), []);

  useEffect(() => {
    // Unread, the platform offers both kinds, and the create of an owned gateway refuses itself on Windows.
    void window.llmr?.getAppInfo().then((info) => setPlatform(info.platform), () => undefined);
  }, []);

  async function addGateway() {
    const draftError = appsGatewayDraftError(gateways, draft);
    if (draftError) {
      setAddError(draftError);
      return;
    }
    setBusy(true);
    const error = await onAddGateway({ name: draft.name.trim(), url: draft.url.trim() });
    setBusy(false);
    setAddError(error ?? "");
    if (!error) {
      setDraft({ name: "", url: "" });
      setAddOpen(false);
    }
  }

  async function removeGateway(gateway: ManagedAppsGateway) {
    setBusy(true);
    setPageError((await onRemoveGateway(gateway.id)) ?? "");
    setBusy(false);
  }

  async function clearKey(gateway: ManagedAppsGateway) {
    const api = window.llmr;
    if (!api) return;
    setKeyBusyId(gateway.id);
    const error = await onChangeKey(() => api.clearAppsGatewayAdminKey(gateway.id));
    setKeyBusyId((id) => (id === gateway.id ? undefined : id));
    setKeyError(error ? { id: gateway.id, message: error } : undefined);
  }

  function checkAgain() {
    setKeyError(undefined);
    readAll();
  }

  function readAll() {
    setProcessReads((count) => count + 1);
    setActivityReads((count) => count + 1);
    setConfigReads((count) => count + 1);
    void readStatuses();
    void readView(selected);
  }

  function signIn(gateway: ManagedAppsGateway, web: boolean) {
    const api = window.llmr;
    if (!api || login.current) return;
    setIdentityError("");
    const run = runClaudeAppsGatewayLogin(api, gateway.url, {
      onConfirmed: (result) => {
        setLoginPrompt(undefined);
        if (!web) {
          void readView(gateway);
          return;
        }
        writeAppsGatewayAdminHandle(adminStorage(), gateway.url, result.adminHandle);
        const kept = Boolean(readAppsGatewayAdminHandle(adminStorage(), gateway.url));
        void readView(gateway).then(() => {
          if (!kept && gateway.id === selectedGatewayId.current) setIdentityError(sessionStorageRefused);
        });
      },
      onError: (message) => {
        setLoginPrompt(undefined);
        setIdentityError(message);
      },
      onPrompt: setLoginPrompt
    }, web ? { inMemory: true } : {});
    login.current = run;
    void run.done.finally(() => {
      if (login.current === run) login.current = undefined;
    });
  }

  async function signOut(gateway: ManagedAppsGateway, web: boolean) {
    const api = window.llmr;
    if (!api) return;
    try {
      await api.signOutAppsGateway({ adminHandle: web ? readAppsGatewayAdminHandle(adminStorage(), gateway.url) : undefined, url: gateway.url });
      if (web) writeAppsGatewayAdminHandle(adminStorage(), gateway.url, undefined);
      await readView(gateway);
    } catch (error) {
      if (gateway.id === selectedGatewayId.current) setIdentityError(formatAppError(error));
    }
  }

  const formShown = addOpen || gateways.length === 0;
  const status = selected ? statuses[selected.id] : undefined;
  const viewReady = view.state === "loaded" && view.status.state === "ready";
  const adminHandle = selected && view.state === "loaded" && view.web ? readAppsGatewayAdminHandle(adminStorage(), selected.url) : undefined;

  return (
    <motion.div
      animate={{ opacity: 1 }}
      className="flex h-full min-h-0 min-w-0 flex-col"
      initial={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
    >
      <Card className="flex h-full min-h-0 min-w-0 flex-col">
        <CardHeader className="flex-row items-center gap-2">
          <div className="min-w-0 flex-1">
            <CardTitle>Apps gateway</CardTitle>
            <div className="mt-0.5 text-[12px] text-muted-foreground">Manage Anthropic's Claude apps gateway from here.</div>
          </div>
          <AppsGatewayAddButton disabled={ownedBusy} onClick={() => setAddOpen((open) => !open)} />
        </CardHeader>
        <CardContent className="min-h-0 flex-1 space-y-4 overflow-auto p-4">
          {pageError ? <ErrorBox message={pageError} /> : null}
          {formShown ? (
            <div className="space-y-2 rounded-lg border border-border bg-background p-3">
              <AppsGatewayKindChoice disabled={ownedBusy} kind={addKind} onKind={setAddKind} platform={platform} />
              {addKind === "owned" && platform !== "win32" ? <OwnedAppsGatewayFormPanel onBusy={setOwnedBusy} onCreate={onCreateOwnedGateway} onCreated={() => setAddOpen(false)} /> : (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field label="Name">
                      <Input aria-label="Name" onChange={(event) => setDraft({ ...draft, name: event.target.value })} value={draft.name} />
                    </Field>
                    <Field label="Address">
                      <Input aria-label="Address" onChange={(event) => setDraft({ ...draft, url: event.target.value })} placeholder="https://claude-gateway.internal.example.com" value={draft.url} />
                    </Field>
                  </div>
                  <Button disabled={busy} onClick={() => void addGateway()} type="button">
                    {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                    Add
                  </Button>
                  {addError ? <ErrorBox message={addError} /> : null}
                </>
              )}
            </div>
          ) : null}
          {gateways.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border bg-muted/30 px-3 py-10 text-center">
              <Globe className="mx-auto mb-2 h-7 w-7 text-muted-foreground/40" />
              <div className="text-[12px] text-muted-foreground">No gateway yet. Add one by its address to see its status and sign in.</div>
            </div>
          ) : (
            <div className="divide-y divide-border/60 rounded-lg border border-border">
              {gateways.map((gateway) => (
                <Button
                  aria-pressed={gateway.id === selected?.id}
                  className={cn("flex w-full min-w-0 items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-muted/35", gateway.id === selected?.id && "bg-muted/50")}
                  key={gateway.id}
                  onClick={() => setSelectedId(gateway.id)}
                  type="button"
                  unstyled
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12px] font-semibold">{gateway.name}</div>
                    <div className="truncate font-mono text-[11px] text-muted-foreground">{gateway.url}</div>
                  </div>
                  <Badge variant={badgeVariant(statuses[gateway.id])}>{appsGatewayBadge(statuses[gateway.id])}</Badge>
                </Button>
              ))}
            </div>
          )}
          {selected ? (
            <div className="space-y-4 rounded-lg border border-border p-3">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1 truncate text-[13px] font-semibold">{selected.name}</div>
                <Button disabled={reading} onClick={checkAgain} size="sm" type="button" variant="outline">
                  <RefreshCw className={reading ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />
                  Check again
                </Button>
                {selected.mode === "remote" ? (
                  <Button disabled={busy} onClick={() => void removeGateway(selected)} size="sm" type="button" variant="outline">
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </Button>
                ) : null}
              </div>
              <AppsGatewayStatusSection remote={selected.mode === "remote"} status={status} />
              {selected.mode === "owned" ? (
                <>
                  <AppsGatewayProcessPanel
                    adminHandle={adminHandle}
                    gateway={selected}
                    onActed={() => {
                      setActivityReads((count) => count + 1);
                      setConfigReads((count) => count + 1);
                      void readStatuses();
                      void readView(selected);
                    }}
                    onWrite={onChangeKey}
                    providerNames={appsGatewayProviderNames(config.Providers, selected.url)}
                    reads={processReads}
                  />
                  <AppsGatewayConfigPanel
                    adminHandle={adminHandle}
                    gateway={selected}
                    gatewayVersion={status?.state === "ready" ? status.version : undefined}
                    key={`config-${selected.id}`}
                    onPublished={readAll}
                    reads={configReads}
                  />
                  <AppsGatewayActivityPanel gateway={selected} key={selected.id} reads={activityReads} />
                </>
              ) : (
                <AppsGatewayConfigPanel
                  adminHandle={adminHandle}
                  gateway={selected}
                  gatewayVersion={status?.state === "ready" ? status.version : undefined}
                  key={`config-${selected.id}`}
                  onPublished={readAll}
                  reads={configReads}
                />
              )}
              {viewReady || identityError ? (
                <div className="space-y-2 text-[12px]">
                  <SectionTitle>Signed in</SectionTitle>
                  {identityError ? <ErrorBox message={identityError} /> : null}
                  {view.state === "loaded" && view.status.state === "ready" ? <SignedIn gateway={selected} loginPrompt={loginPrompt} onSignIn={signIn} onSignOut={signOut} view={view} /> : null}
                </div>
              ) : null}
              {/* A save needs the gateway to answer, so only the clear is offered while it is not ready. */}
              {view.state === "loaded" && view.status.state !== "ready" && selected.adminKey ? (
                <div className="space-y-2 text-[12px]">
                  <SectionTitle>Admin key</SectionTitle>
                  <AppsGatewayStoredKey busy={keyBusyId === selected.id} gateway={selected} onClear={() => void clearKey(selected)} />
                  {keyError?.id === selected.id ? <ErrorBox message={keyError.message} /> : null}
                </div>
              ) : null}
              {view.state === "loaded" && view.status.state === "ready" ? (
                <AppsGatewayAdminSections
                  adminHandle={adminHandle}
                  gateway={selected}
                  identity={view.identity}
                  onChangeKey={onChangeKey}
                  onSignInEnded={() => {
                    if (!adminHandle || !appsGatewaySignInEndedRereads(signInEndedRereads.current, adminHandle)) return;
                    void readView(selected).then((loaded) => {
                      if (!loaded) appsGatewayRereadFailed(signInEndedRereads.current, adminHandle);
                    });
                  }}
                  reads={viewReads}
                  web={view.web}
                />
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </motion.div>
  );
}

export function SignedIn({
  gateway,
  loginPrompt,
  onSignIn,
  onSignOut,
  view
}: {
  gateway: ManagedAppsGateway;
  loginPrompt: ClaudeAppsGatewayLoginStartResult | undefined;
  onSignIn: (gateway: ManagedAppsGateway, web: boolean) => void;
  onSignOut: (gateway: ManagedAppsGateway, web: boolean) => Promise<void>;
  view: Extract<AppsGatewayViewState, { state: "loaded" }>;
}) {
  const { identity, signInEnded, status, web } = view;
  const signInOffered = status.state === "ready" && status.signIn;
  return (
    <>
      {web ? (
        <div className="text-muted-foreground">
          This sign-in is yours and lasts for this browser tab. It ends after an hour without use, after eight hours, or when LLM Router restarts. LLM Router uses it for admin work only. Provider traffic uses the sign-in under Providers.
        </div>
      ) : null}
      {identity?.state === "signed-in" ? (
        <>
          <div className="font-semibold">{identity.email ?? identity.sub ?? "Signed in"}</div>
          {identity.groups.length > 0 ? (
            <div className="flex flex-wrap gap-1">
              {identity.groups.map((group) => <Badge key={group} variant="secondary">{group}</Badge>)}
            </div>
          ) : null}
          <div>
            Token expires {new Date(identity.expiresAt * 1000).toLocaleString()}.{identity.canRefresh ? " It renews on its own." : ""}
          </div>
          <div>{appsGatewayAdminLine(identity.admin)}{identity.adminError ? ` ${identity.adminError}` : ""}</div>
          <div className="flex items-center gap-2">
            <Button onClick={() => void onSignOut(gateway, web)} size="sm" type="button" variant="outline">Sign out</Button>
            <span className="text-muted-foreground">
              {web
                ? "Signing out here forgets this sign-in. The gateway keeps the token valid until it expires."
                : "Signing out deletes the stored sign-in that providers imported from this gateway use."}
            </span>
          </div>
        </>
      ) : (
        <>
          {signInEnded ? <div>Your sign-in to this gateway ended. Sign in again.</div> : null}
          {signInOffered ? (
            <Button onClick={() => onSignIn(gateway, web)} size="sm" type="button" variant="outline">
              {loginPrompt ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : null}
              Sign in
            </Button>
          ) : (
            <div className="text-muted-foreground">This gateway offers no device sign-in.</div>
          )}
          {loginPrompt ? (
            <div className="text-muted-foreground">
              Enter this code in the browser: <span className="font-mono font-semibold text-foreground">{loginPrompt.userCode}</span>
            </div>
          ) : null}
        </>
      )}
    </>
  );
}
