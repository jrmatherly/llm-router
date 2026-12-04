import { useReducer } from "react";
import type { OwnedAppsGatewayDraft } from "@llmr/core/contracts/app";
import {
  appsGatewayKindOptions, type AppsGatewayKind, checkOwnedAppsGatewayForm, createOwnedAppsGatewayFromForm, emptyOwnedAppsGatewayForm, initialOwnedAppsGatewayFormState,
  type OwnedAppsGatewayForm, type OwnedAppsGatewayFormCheck, ownedAppsGatewayCheckLines, ownedAppsGatewayCreateAllowed, ownedAppsGatewayCreateReady, ownedAppsGatewayFormReducer
} from "../shared/apps-gateway-first-run";
import { Button, Field, Input, LoaderCircle, Plus, Select } from "../shared/index";
import { AppsGatewayMuted, ErrorBox } from "./apps-gateway-parts";

const upstreamOptions: Array<{ label: string; value: OwnedAppsGatewayForm["upstream"] }> = [
  { label: "This LLM Router", value: "llmr" },
  { label: "An Anthropic API key", value: "anthropic" }
];

export function AppsGatewayKindChoice({ disabled, kind, onKind, platform }: { disabled?: boolean; kind: AppsGatewayKind; onKind: (kind: AppsGatewayKind) => void; platform: string | undefined }) {
  const { note, options } = appsGatewayKindOptions(platform);
  return (
    <div className="space-y-1.5">
      <Field label="Which gateway">
        <Select aria-label="Which gateway" disabled={disabled} onValueChange={(value) => onKind(value as AppsGatewayKind)} options={options} value={kind} />
      </Field>
      {note ? <AppsGatewayMuted>{note}</AppsGatewayMuted> : null}
    </div>
  );
}

export function AppsGatewayTextField({ disabled, label, onChange, optional, placeholder, secret, value }: {
  disabled: boolean;
  label: string;
  onChange: (value: string) => void;
  optional?: boolean;
  placeholder?: string;
  secret?: boolean;
  value: string;
}) {
  return (
    <Field label={label} requirement={optional ? "optional" : undefined}>
      <Input aria-label={label} autoComplete={secret ? "off" : undefined} disabled={disabled} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} type={secret ? "password" : "text"} value={value} />
    </Field>
  );
}

export function OwnedAppsGatewayFields({ busy, check, error, form, onChange, onCheck, onCreate }: {
  busy: boolean;
  check: OwnedAppsGatewayFormCheck;
  error: string;
  form: OwnedAppsGatewayForm;
  onChange: (form: OwnedAppsGatewayForm) => void;
  onCheck: () => void;
  onCreate: () => void;
}) {
  const set = (key: keyof OwnedAppsGatewayForm) => (value: string) => onChange({ ...form, [key]: value });
  const result = check.state === "checked" ? check.result : undefined;
  return (
    <div className="space-y-2 text-[12px]">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <AppsGatewayTextField disabled={busy} label="Name" onChange={set("name")} value={form.name} />
        <AppsGatewayTextField disabled={busy} label="Port" onChange={set("port")} placeholder="18080" value={form.port} />
        <AppsGatewayTextField disabled={busy} label="Issuer" onChange={set("issuer")} placeholder="https://login.example.com" value={form.issuer} />
        <AppsGatewayTextField disabled={busy} label="Client ID" onChange={set("clientId")} value={form.clientId} />
        <AppsGatewayTextField disabled={busy} label="Client secret" onChange={set("clientSecret")} secret value={form.clientSecret} />
        <AppsGatewayTextField disabled={busy} label="Postgres address" onChange={set("postgresUrl")} placeholder="postgres://user:password@host/db" secret value={form.postgresUrl} />
        <AppsGatewayTextField disabled={busy} label="Admin groups" onChange={set("adminGroups")} placeholder="Separated by commas" value={form.adminGroups} />
        <AppsGatewayTextField disabled={busy} label="Path to claude" onChange={set("binaryPath")} optional placeholder="Found on PATH when empty" value={form.binaryPath} />
        <Field label="Upstream">
          <Select aria-label="Upstream" disabled={busy} onValueChange={(value) => onChange({ ...form, upstream: value as OwnedAppsGatewayForm["upstream"] })} options={upstreamOptions} value={form.upstream} />
        </Field>
        {form.upstream === "anthropic" ? <AppsGatewayTextField disabled={busy} label="Anthropic API key" onChange={set("anthropicKey")} secret value={form.anthropicKey} /> : null}
      </div>
      {form.upstream === "llmr" ? <AppsGatewayMuted>LLM Router creates a key for this gateway and trusts the user it names on each request. Use that key for nothing else.</AppsGatewayMuted> : null}
      <div className="flex items-center gap-2">
        <Button disabled={busy || check.state === "checking"} onClick={onCheck} type="button" variant="outline">
          {check.state === "checking" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
          Check
        </Button>
        <Button disabled={busy || !ownedAppsGatewayCreateReady(check)} onClick={onCreate} type="button">
          {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          Create
        </Button>
      </div>
      {check.state === "failed" ? <ErrorBox message={check.error} /> : null}
      {result?.problems.map((problem) => <ErrorBox key={problem} message={problem} />)}
      {result ? ownedAppsGatewayCheckLines(result).map((line) => <AppsGatewayMuted key={line}>{line}</AppsGatewayMuted>) : null}
      {result?.check ? (
        <pre aria-label="Check output" className="max-h-60 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-muted/30 p-2 font-mono text-[11px]" role="region" tabIndex={0}>{result.check.output}</pre>
      ) : null}
      {error ? <ErrorBox message={error} /> : null}
    </div>
  );
}

// `onBusy` lets the view lock what would unmount this panel while a create is in flight and drop its answer.
export function OwnedAppsGatewayFormPanel({ onBusy, onCreate, onCreated }: {
  onBusy: (busy: boolean) => void;
  onCreate: (draft: OwnedAppsGatewayDraft) => Promise<string | undefined>;
  onCreated: () => void;
}) {
  const [state, dispatch] = useReducer(ownedAppsGatewayFormReducer, initialOwnedAppsGatewayFormState);

  async function runCheck() {
    const api = window.llmr;
    if (!api) return;
    // The number check-start gives this check: React has rendered every earlier click's and keystroke's actions by now.
    const request = state.request + 1;
    dispatch({ type: "check-start" });
    dispatch({ check: await checkOwnedAppsGatewayForm(api, state.form), request, type: "check-done" });
  }

  async function create() {
    if (!ownedAppsGatewayCreateAllowed(state)) return;
    dispatch({ type: "create-start" });
    onBusy(true);
    const done = await createOwnedAppsGatewayFromForm(onCreate, state.form);
    onBusy(false);
    dispatch({ error: done.error, form: done.error ? done.form : emptyOwnedAppsGatewayForm, type: "create-done" });
    if (!done.error) onCreated();
  }

  return (
    <OwnedAppsGatewayFields
      busy={state.busy}
      check={state.check}
      error={state.error}
      form={state.form}
      onChange={(form) => dispatch({ form, type: "edit" })}
      onCheck={() => void runCheck()}
      onCreate={() => void create()}
    />
  );
}
