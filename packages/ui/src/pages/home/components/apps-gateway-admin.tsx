import type {
  AppsGatewayAdminKeyAccess, AppsGatewayAudit, AppsGatewayCapPeriod, AppsGatewayIdentity, AppsGatewayServed, AppsGatewaySpend, ManagedAppsGateway
} from "@llmr/core/contracts/app";
import {
  addAppsGatewayCap, type AppsGatewayAdminReloaded, appsGatewayCapPoolAllowed, appsGatewayLoadGate, appsGatewayReloadEnded, appsGatewayScopeLabel,
  appsGatewayShowable, appsGatewaySignInEnded, appsGatewayUnavailableLine, appsGatewayViaLine, type AppsGatewayCapForm, type AppsGatewayCapList,
  type AppsGatewayLoad, type AppsGatewayLoadGate, type AppsGatewaySection, formatCents, formatUsd, loadAppsGatewaySection, loadOlderAppsGatewayAudit,
  parseDollars, removeAppsGatewayCap
} from "../shared/apps-gateway-admin";
import {
  Button, Checkbox, CircleAlert, Field, formatAppError, Input, Label, LoaderCircle, type ReactNode, Select, useEffect, useRef, useState
} from "../shared/index";

const appsGatewayPeriodOptions = [
  { label: "Monthly", value: "monthly" },
  { label: "Weekly", value: "weekly" },
  { label: "Daily", value: "daily" }
];
const appsGatewayEmptyCapForm: AppsGatewayCapForm = { amount: "", groupId: "", noLimit: false, period: "monthly", pool: "", scope: "organization", userId: "" };
const appsGatewayRowListClass = "divide-y divide-border/60 rounded-lg border border-border";
const appsGatewayRowClass = "flex min-w-0 items-center gap-3 px-3 py-2";

export function ErrorBox({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive" role="alert">
      <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span className="break-words">{message}</span>
    </div>
  );
}

export function SectionTitle({ children }: { children: string }) {
  return <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{children}</div>;
}

function AppsGatewayMuted({ children }: { children: ReactNode }) {
  return <div className="break-words text-muted-foreground">{children}</div>;
}

function AppsGatewayLoadBody<R>({ children, load }: { children: (result: R) => ReactNode; load: AppsGatewayLoad<R> }) {
  if (load.state === "loading") return <LoaderCircle aria-label="Loading" className="h-3.5 w-3.5 animate-spin text-muted-foreground" />;
  if (load.state === "failed") return <ErrorBox message={load.error} />;
  return <>{children(load.result)}</>;
}

function AppsGatewayAdminBody<T>({ children, section, who }: { children: (value: T) => ReactNode; section: AppsGatewaySection<T>; who: string | undefined }) {
  return (
    <AppsGatewayLoadBody load={section}>
      {(result) => result.state === "unavailable" ? <AppsGatewayMuted>{appsGatewayUnavailableLine(result.reason, result.message)}</AppsGatewayMuted> : (
        <>
          {appsGatewayViaLine(result.via, who) ? <AppsGatewayMuted>{appsGatewayViaLine(result.via, who)}</AppsGatewayMuted> : null}
          {children(result.value)}
        </>
      )}
    </AppsGatewayLoadBody>
  );
}

export function SpendSection({ onPeriodChange, period, section, who }: {
  onPeriodChange: (period: AppsGatewayCapPeriod) => void;
  period: AppsGatewayCapPeriod;
  section: AppsGatewaySection<AppsGatewaySpend>;
  who: string | undefined;
}) {
  return (
    <div className="space-y-2 text-[12px]">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1"><SectionTitle>Spend</SectionTitle></div>
        <Select aria-label="Spend period" className="h-7 w-[120px] text-[12px]" onValueChange={(value) => onPeriodChange(value as AppsGatewayCapPeriod)} options={appsGatewayPeriodOptions} value={period} />
      </div>
      <AppsGatewayAdminBody section={section} who={who}>
        {(spend) => (
          <>
            {spend.rows.length === 0 ? <AppsGatewayMuted>No spend in this period.</AppsGatewayMuted> : (
              <div className={appsGatewayRowListClass}>
                {spend.rows.map((row) => (
                  <div className={appsGatewayRowClass} key={row.userId}>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold">{row.name ?? row.email ?? row.userId}</div>
                      {row.name || row.email ? (
                        <div className="truncate text-muted-foreground">
                          {row.name && row.email ? `${row.email} · ` : null}
                          <span className="font-mono">{row.userId}</span>
                        </div>
                      ) : null}
                    </div>
                    {row.capCents === null ? (
                      <div className="text-right">{formatCents(row.spentCents)} <span className="text-muted-foreground">No limit</span></div>
                    ) : (
                      <div className="text-right">{`${formatCents(row.spentCents)} of ${formatCents(row.capCents)}`}</div>
                    )}
                  </div>
                ))}
              </div>
            )}
            {spend.more ? <AppsGatewayMuted>Showing the 200 highest spenders.</AppsGatewayMuted> : null}
            {spend.costUnavailable ? <AppsGatewayMuted>{spend.costUnavailable}</AppsGatewayMuted> : null}
            {spend.costByDay?.length ? (
              <div className={appsGatewayRowListClass}>
                {spend.costByDay.map((day) => (
                  <div className={appsGatewayRowClass} key={day.day}>
                    <div className="min-w-0 flex-1 font-mono">{day.day}</div>
                    <div>{formatUsd(day.costUsd)}</div>
                  </div>
                ))}
              </div>
            ) : null}
          </>
        )}
      </AppsGatewayAdminBody>
    </div>
  );
}

export function CapsSection({ busy, confirmingId, error, form, onAdd, onConfirm, onFormChange, onRemove, section, who }: {
  busy: boolean;
  confirmingId: string | undefined;
  error: string;
  form: AppsGatewayCapForm;
  onAdd: () => void;
  onConfirm: (capId: string | undefined) => void;
  onFormChange: (patch: Partial<AppsGatewayCapForm>) => void;
  onRemove: (capId: string) => void;
  section: AppsGatewaySection<AppsGatewayCapList>;
  who: string | undefined;
}) {
  return (
    <div className="space-y-2 text-[12px]">
      <SectionTitle>Caps</SectionTitle>
      <AppsGatewayAdminBody section={section} who={who}>
        {({ caps }) => (
          <>
            {caps.length === 0 ? <AppsGatewayMuted>No caps yet.</AppsGatewayMuted> : (
              <div className={appsGatewayRowListClass}>
                {caps.map((cap) => {
                  const capName = `the cap for ${appsGatewayScopeLabel(cap.scope)}, ${cap.period}`;
                  return (
                    <div className={appsGatewayRowClass} key={cap.id}>
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold">{appsGatewayScopeLabel(cap.scope)}</div>
                        <div className="text-muted-foreground">
                          {appsGatewayPeriodOptions.find((option) => option.value === cap.period)?.label}
                          {cap.pooledBudget ? `, pool ${formatCents(cap.pooledBudget.spentCents)} of ${formatCents(cap.pooledBudget.amountCents)}${cap.pooledBudget.paused ? " (paused)" : ""}` : ""}
                        </div>
                      </div>
                      <div>{formatCents(cap.amountCents)}</div>
                      {confirmingId === cap.id ? (
                        <div className="flex items-center gap-2">
                          <span>Remove this cap?</span>
                          <Button aria-label={`Yes, remove ${capName}`} disabled={busy} onClick={() => onRemove(cap.id)} size="sm" type="button" variant="outline">Yes</Button>
                          <Button aria-label={`No, keep ${capName}`} onClick={() => onConfirm(undefined)} size="sm" type="button" variant="outline">No</Button>
                        </div>
                      ) : (
                        <Button aria-label={`Remove ${capName}`} disabled={busy} onClick={() => onConfirm(cap.id)} size="sm" type="button" variant="outline">Remove</Button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            <div className="space-y-2 rounded-lg border border-border bg-background p-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Applies to">
                  <Select
                    aria-label="Applies to"
                    onValueChange={(value) => onFormChange({ scope: value as AppsGatewayCapForm["scope"] })}
                    options={[{ label: "Everyone", value: "organization" }, { label: "A group", value: "group" }, { label: "A user", value: "user" }]}
                    value={form.scope}
                  />
                </Field>
                {form.scope === "group" ? (
                  <Field label="Group id">
                    <Input aria-label="Group id" onChange={(event) => onFormChange({ groupId: event.target.value })} value={form.groupId} />
                  </Field>
                ) : null}
                {form.scope === "user" ? (
                  <Field label="User id">
                    <Input aria-label="User id" onChange={(event) => onFormChange({ userId: event.target.value })} value={form.userId} />
                  </Field>
                ) : null}
                <Field label="Period">
                  <Select aria-label="Cap period" onValueChange={(value) => onFormChange({ period: value as AppsGatewayCapPeriod })} options={appsGatewayPeriodOptions} value={form.period} />
                </Field>
                <Field label="Amount in dollars">
                  <Input aria-label="Amount" disabled={form.noLimit} inputMode="decimal" onChange={(event) => onFormChange({ amount: event.target.value })} placeholder="25.00" value={form.amount} />
                </Field>
                {appsGatewayCapPoolAllowed(form) ? (
                  <Field label="Pool in dollars" requirement="optional">
                    <Input aria-label="Pool" inputMode="decimal" onChange={(event) => onFormChange({ pool: event.target.value })} value={form.pool} />
                  </Field>
                ) : null}
              </div>
              <Label className="flex items-center gap-2 text-[12px]">
                <Checkbox checked={form.noLimit} onCheckedChange={(noLimit) => onFormChange({ noLimit })} />
                No limit
              </Label>
              <div role="status">{!form.noLimit && parseDollars(form.amount.trim()) === 0 ? "A cap of $0.00 blocks every request from the people it applies to. A narrower cap that covers a person counts instead." : null}</div>
              <Button disabled={busy} onClick={onAdd} size="sm" type="button">
                {busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : null}
                Add cap
              </Button>
            </div>
          </>
        )}
      </AppsGatewayAdminBody>
      {error ? <ErrorBox message={error} /> : null}
    </div>
  );
}

export function AuditSection({ error = "", loadingOlder, onOlder, section, who }: {
  error?: string;
  loadingOlder: boolean;
  onOlder: () => void;
  section: AppsGatewaySection<AppsGatewayAudit>;
  who: string | undefined;
}) {
  return (
    <div className="space-y-2 text-[12px]">
      <SectionTitle>Audit</SectionTitle>
      <AppsGatewayAdminBody section={section} who={who}>
        {(audit) => (
          <>
            {audit.events.length === 0 ? <AppsGatewayMuted>No audit events yet.</AppsGatewayMuted> : (
              <div className={appsGatewayRowListClass}>
                {audit.events.map((event) => (
                  <div className={appsGatewayRowClass} key={event.id}>
                    <div className="min-w-0 flex-1">
                      <div className="break-words"><span className="font-semibold">{event.actor}</span> {event.action} <span className="font-mono">{event.targetId}</span></div>
                      <div className="text-muted-foreground">
                        {new Date(event.at).toLocaleString()}
                        {event.before ? ` from ${formatCents(event.before.amountCents)}` : ""}
                        {event.after ? ` to ${formatCents(event.after.amountCents)}` : ""}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {audit.more ? (
              <Button disabled={loadingOlder} onClick={onOlder} size="sm" type="button" variant="outline">
                {loadingOlder ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : null}
                Show older
              </Button>
            ) : null}
          </>
        )}
      </AppsGatewayAdminBody>
      {error ? <ErrorBox message={error} /> : null}
    </div>
  );
}

export function ServedSection({ served }: { served: AppsGatewayLoad<AppsGatewayServed> }) {
  return (
    <div className="space-y-2 text-[12px]">
      <SectionTitle>Served to me</SectionTitle>
      <AppsGatewayLoadBody load={served}>
        {(result) => result.state === "signed-out" ? <AppsGatewayMuted>Sign in to see what this gateway serves you.</AppsGatewayMuted> : (
          <>
            {result.version ? <div>Version {result.version}</div> : null}
            {"error" in result.models ? <AppsGatewayMuted>{result.models.error}</AppsGatewayMuted> : result.models.length === 0 ? <AppsGatewayMuted>No models.</AppsGatewayMuted> : (
              <div className={appsGatewayRowListClass}>
                {result.models.map((model) => (
                  <div className={appsGatewayRowClass} key={model.id}>
                    {model.displayName === model.id ? (
                      <div className="min-w-0 flex-1 truncate font-mono font-semibold">{model.id}</div>
                    ) : (
                      <>
                        <div className="min-w-0 flex-1 truncate font-semibold">{model.displayName}</div>
                        <div className="truncate font-mono text-muted-foreground">{model.id}</div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
            {"error" in result.usage ? <AppsGatewayMuted>{result.usage.error}</AppsGatewayMuted> : (
              <>
                <div>
                  {result.usage.monthlyLimitCents === null
                    ? `${formatCents(result.usage.usedCents)} used this month. No limit.`
                    : `${formatCents(result.usage.usedCents)} of ${formatCents(result.usage.monthlyLimitCents)} used this month.`}
                </div>
                {result.usage.caps.map((cap) => (
                  <div key={`${cap.period}-${cap.resetsAt}`}>{`${cap.percent}% of the ${cap.period} cap used. It resets ${new Date(cap.resetsAt).toLocaleString()}.`}</div>
                ))}
              </>
            )}
            {result.managedSettings.state === "not-configured" ? <AppsGatewayMuted>No managed settings are configured.</AppsGatewayMuted> : null}
            {result.managedSettings.state === "unknown" ? <AppsGatewayMuted>{result.managedSettings.error}</AppsGatewayMuted> : null}
            {result.managedSettings.state === "configured" ? (
              <pre className="max-h-60 overflow-auto rounded-lg border border-border bg-muted/30 p-2 font-mono text-[11px]">{result.managedSettings.text}</pre>
            ) : null}
          </>
        )}
      </AppsGatewayLoadBody>
    </div>
  );
}

export function AppsGatewayStoredKey({ busy, gateway, onClear }: { busy: boolean; gateway: ManagedAppsGateway; onClear: () => void }) {
  if (!gateway.adminKey) return null;
  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">{`An admin key is stored (${gateway.adminKey.access === "read" ? "read-only" : "read and write"}).`}</div>
      <Button disabled={busy} onClick={onClear} size="sm" type="button" variant="outline">Remove key</Button>
    </div>
  );
}

export function AdminKeySection({ access, busy, draft, error, gateway, onAccessChange, onClear, onDraftChange, onSave, web }: {
  access: AppsGatewayAdminKeyAccess;
  busy: boolean;
  draft: string;
  error: string;
  gateway: ManagedAppsGateway;
  onAccessChange: (access: AppsGatewayAdminKeyAccess) => void;
  onClear: () => void;
  onDraftChange: (draft: string) => void;
  onSave: () => void;
  web: boolean;
}) {
  return (
    <div className="space-y-2 text-[12px]">
      <SectionTitle>Admin key</SectionTitle>
      <AppsGatewayStoredKey busy={busy} gateway={gateway} onClear={onClear} />
      {web ? <AppsGatewayMuted>Everyone who can open this LLM Router uses this key.</AppsGatewayMuted> : null}
      <AppsGatewayMuted>LLM Router stores the key and never shows it again.</AppsGatewayMuted>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Admin key">
          <Input aria-label="Admin key" autoComplete="off" onChange={(event) => onDraftChange(event.target.value)} type="password" value={draft} />
        </Field>
        <Field label="Access">
          <Select
            aria-label="Access"
            onValueChange={(value) => onAccessChange(value as AppsGatewayAdminKeyAccess)}
            options={[{ label: "Read-only", value: "read" }, { label: "Read and write", value: "write" }]}
            value={access}
          />
        </Field>
      </div>
      <AppsGatewayMuted>LLM Router cannot tell a read key from a write key. Choose Read-only for a key the gateway lets only read.</AppsGatewayMuted>
      {access === "write" ? <div>A change made with this key names no person. The gateway's audit trail records it under the id its config gives the key.</div> : null}
      <div className="flex items-center gap-2">
        <Button disabled={busy || !draft.trim()} onClick={onSave} size="sm" type="button">
          {busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : null}
          Save key
        </Button>
      </div>
      {error ? <ErrorBox message={error} /> : null}
    </div>
  );
}

export function AppsGatewayAdminSections({ adminHandle, gateway, identity, onChangeKey, onSignInEnded, reads, web }: {
  adminHandle: string | undefined;
  gateway: ManagedAppsGateway;
  identity: AppsGatewayIdentity | undefined;
  onChangeKey: (write: () => Promise<ManagedAppsGateway[]>) => Promise<string | undefined>;
  onSignInEnded: () => void;
  reads: number;
  web: boolean;
}) {
  const [period, setPeriod] = useState<AppsGatewayCapPeriod>("monthly");
  const [spend, setSpend] = useState<AppsGatewaySection<AppsGatewaySpend>>({ state: "loading" });
  const [caps, setCaps] = useState<AppsGatewaySection<AppsGatewayCapList>>({ state: "loading" });
  const [audit, setAudit] = useState<AppsGatewaySection<AppsGatewayAudit>>({ state: "loading" });
  const [served, setServed] = useState<AppsGatewayLoad<AppsGatewayServed>>({ state: "loading" });
  const [capForm, setCapForm] = useState(appsGatewayEmptyCapForm);
  const [capError, setCapError] = useState("");
  const [capBusy, setCapBusy] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | undefined>();
  const [auditError, setAuditError] = useState("");
  const [olderBusy, setOlderBusy] = useState(false);
  const [keyDraft, setKeyDraft] = useState("");
  const [keyAccess, setKeyAccess] = useState<AppsGatewayAdminKeyAccess>("read");
  const [keyBusy, setKeyBusy] = useState(false);
  const [keyError, setKeyError] = useState("");
  const request = { adminHandle, gatewayId: gateway.id };
  const who = identity?.state === "signed-in" ? identity.email ?? identity.sub : undefined;
  const loadKey = [gateway.id, gateway.url, gateway.adminKey?.access, gateway.adminKey?.keyRef, adminHandle].join(" ");
  // One gate per section, since a period change reloads only spend and must not drop a cap write's caps.
  const gates = useRef({ audit: appsGatewayLoadGate(), caps: appsGatewayLoadGate(), served: appsGatewayLoadGate(), spend: appsGatewayLoadGate() }).current;

  function keep<R extends { state: string; reason?: string }>(live: () => boolean, gate: AppsGatewayLoadGate, set: (load: AppsGatewayLoad<R>) => void) {
    const started = gate.next();
    return (load: AppsGatewayLoad<R>) => {
      if (!live() || !appsGatewayShowable(gate, started, load)) return;
      set(load);
      if (load.state === "loaded" && appsGatewaySignInEnded(adminHandle, load.result)) onSignInEnded();
    };
  }

  function show<T>(gate: AppsGatewayLoadGate, started: number, value: T, set: (value: T) => void) {
    if (!appsGatewayShowable(gate, started, value)) return;
    // An older load still in flight must not replace this answer.
    gate.next();
    set(value);
  }

  // `reads` counts the view's loaded answers, so a re-read reloads the sections without remounting them.
  useEffect(() => {
    const api = window.llmr;
    if (!api) return;
    let live = true;
    setCaps({ state: "loading" });
    setAudit({ state: "loading" });
    setServed({ state: "loading" });
    setCapError("");
    setAuditError("");
    void loadAppsGatewaySection(() => api.getAppsGatewayCaps(request)).then(keep(() => live, gates.caps, setCaps));
    void loadAppsGatewaySection(() => api.getAppsGatewayAudit(request)).then(keep(() => live, gates.audit, setAudit));
    void loadAppsGatewaySection(() => api.getAppsGatewayServed(request)).then(keep(() => live, gates.served, setServed));
    return () => {
      live = false;
    };
  }, [loadKey, reads]);

  useEffect(() => {
    const api = window.llmr;
    if (!api) return;
    let live = true;
    setSpend({ state: "loading" });
    void loadAppsGatewaySection(() => api.getAppsGatewaySpend({ ...request, period })).then(keep(() => live, gates.spend, setSpend));
    return () => {
      live = false;
    };
  }, [loadKey, reads, period]);

  const shown = { period, ...(caps.state === "loaded" && caps.result.state === "ok" ? { via: caps.result.via } : {}) };

  function sectionsStarted() {
    return { audit: gates.audit.current(), caps: gates.caps.current(), spend: gates.spend.current() };
  }

  function showSections(sections: AppsGatewayAdminReloaded | undefined, started: ReturnType<typeof sectionsStarted>) {
    if (!sections) return;
    show(gates.caps, started.caps, sections.caps, setCaps);
    show(gates.audit, started.audit, sections.audit, setAudit);
    show(gates.spend, started.spend, sections.spend, setSpend);
    if (appsGatewayReloadEnded(adminHandle, sections)) onSignInEnded();
  }

  async function addCap() {
    const api = window.llmr;
    if (!api) return;
    setCapBusy(true);
    const started = sectionsStarted();
    const result = await addAppsGatewayCap(api, request, capForm, shown);
    setCapBusy(false);
    showSections(result.sections, started);
    setCapError(result.error ?? "");
    if (!result.error) setCapForm(appsGatewayEmptyCapForm);
  }

  async function removeCap(capId: string) {
    const api = window.llmr;
    if (!api) return;
    setConfirmingId(undefined);
    setCapBusy(true);
    const started = sectionsStarted();
    const result = await removeAppsGatewayCap(api, request, capId, shown);
    setCapBusy(false);
    showSections(result.sections, started);
    setCapError(result.error ?? "");
  }

  async function showOlder() {
    const api = window.llmr;
    if (!api || audit.state !== "loaded" || audit.result.state !== "ok") return;
    const shown = audit.result;
    const started = gates.audit.current();
    setOlderBusy(true);
    try {
      const older = await loadOlderAppsGatewayAudit(api, request, shown.value);
      // Not a newer load: a cap write that began before this answer must still show its audit.
      if (appsGatewayShowable(gates.audit, started, older)) setAudit({ result: { ...shown, value: older }, state: "loaded" });
      setAuditError("");
    } catch (error) {
      setAuditError(formatAppError(error));
    } finally {
      setOlderBusy(false);
    }
  }

  async function changeKey(write: () => Promise<ManagedAppsGateway[]>, emptyDraft: boolean) {
    setKeyBusy(true);
    const error = await onChangeKey(write);
    setKeyBusy(false);
    setKeyError(error ?? "");
    if (!error && emptyDraft) setKeyDraft("");
  }

  const api = window.llmr;
  return (
    <>
      <SpendSection onPeriodChange={setPeriod} period={period} section={spend} who={who} />
      <CapsSection
        busy={capBusy}
        confirmingId={confirmingId}
        error={capError}
        form={capForm}
        onAdd={() => void addCap()}
        onConfirm={setConfirmingId}
        onFormChange={(patch) => setCapForm((current) => ({ ...current, ...patch }))}
        onRemove={(capId) => void removeCap(capId)}
        section={caps}
        who={who}
      />
      <AuditSection error={auditError} loadingOlder={olderBusy} onOlder={() => void showOlder()} section={audit} who={who} />
      <ServedSection served={served} />
      <AdminKeySection
        access={keyAccess}
        busy={keyBusy}
        draft={keyDraft}
        error={keyError}
        gateway={gateway}
        onAccessChange={setKeyAccess}
        onClear={() => api && void changeKey(() => api.clearAppsGatewayAdminKey(gateway.id), false)}
        onDraftChange={setKeyDraft}
        onSave={() => api && void changeKey(() => api.setAppsGatewayAdminKey({ access: keyAccess, gatewayId: gateway.id, key: keyDraft.trim() }), true)}
        web={web}
      />
    </>
  );
}
