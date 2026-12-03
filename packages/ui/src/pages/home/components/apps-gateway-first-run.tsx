import type { OwnedAppsGatewayDraft } from "@llmr/core/contracts/app";
import {
  appsGatewayKindOptions, type AppsGatewayKind, checkOwnedAppsGatewayForm, createOwnedAppsGatewayFromForm, emptyOwnedAppsGatewayForm, type OwnedAppsGatewayForm,
  type OwnedAppsGatewayFormCheck, ownedAppsGatewayCheckLines, ownedAppsGatewayCreateReady
} from "../shared/apps-gateway-first-run";
import { Button, Field, Input, LoaderCircle, Plus, Select, useRef, useState } from "../shared/index";
import { AppsGatewayMuted, ErrorBox } from "./apps-gateway-parts";

const upstreamOptions: Array<{ label: string; value: OwnedAppsGatewayForm["upstream"] }> = [
  { label: "This LLM Router", value: "llmr" },
  { label: "An Anthropic API key", value: "anthropic" }
];

export function AppsGatewayKindChoice({ kind, onKind, platform }: { kind: AppsGatewayKind; onKind: (kind: AppsGatewayKind) => void; platform: string | undefined }) {
  const { note, options } = appsGatewayKindOptions(platform);
  return (
    <div className="space-y-1.5">
      <Field label="Which gateway">
        <Select aria-label="Which gateway" onValueChange={(value) => onKind(value as AppsGatewayKind)} options={options} value={kind} />
      </Field>
      {note ? <AppsGatewayMuted>{note}</AppsGatewayMuted> : null}
    </div>
  );
}

function TextField({ label, onChange, optional, placeholder, secret, value }: {
  label: string;
  onChange: (value: string) => void;
  optional?: boolean;
  placeholder?: string;
  secret?: boolean;
  value: string;
}) {
  return (
    <Field label={label} requirement={optional ? "optional" : undefined}>
      <Input aria-label={label} autoComplete={secret ? "off" : undefined} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} type={secret ? "password" : "text"} value={value} />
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
        <TextField label="Name" onChange={set("name")} value={form.name} />
        <TextField label="Port" onChange={set("port")} placeholder="18080" value={form.port} />
        <TextField label="Issuer" onChange={set("issuer")} placeholder="https://login.example.com" value={form.issuer} />
        <TextField label="Client ID" onChange={set("clientId")} value={form.clientId} />
        <TextField label="Client secret" onChange={set("clientSecret")} secret value={form.clientSecret} />
        <TextField label="Postgres address" onChange={set("postgresUrl")} placeholder="postgres://user:password@host/db" secret value={form.postgresUrl} />
        <TextField label="Admin groups" onChange={set("adminGroups")} placeholder="Separated by commas" value={form.adminGroups} />
        <TextField label="Path to claude" onChange={set("binaryPath")} optional placeholder="Found on PATH when empty" value={form.binaryPath} />
        <Field label="Upstream">
          <Select aria-label="Upstream" onValueChange={(value) => onChange({ ...form, upstream: value as OwnedAppsGatewayForm["upstream"] })} options={upstreamOptions} value={form.upstream} />
        </Field>
        {form.upstream === "anthropic" ? <TextField label="Anthropic API key" onChange={set("anthropicKey")} secret value={form.anthropicKey} /> : null}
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
        <pre aria-label="Check output" className="max-h-60 overflow-auto rounded-lg border border-border bg-muted/30 p-2 font-mono text-[11px]" role="region" tabIndex={0}>{result.check.output}</pre>
      ) : null}
      {error ? <ErrorBox message={error} /> : null}
    </div>
  );
}

export function OwnedAppsGatewayFormPanel({ onCreate, onCreated }: { onCreate: (draft: OwnedAppsGatewayDraft) => Promise<string | undefined>; onCreated: () => void }) {
  const [form, setForm] = useState(emptyOwnedAppsGatewayForm);
  const [check, setCheck] = useState<OwnedAppsGatewayFormCheck>({ state: "idle" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // An edit makes a check in flight stale, so its answer must not enable Create.
  const checkRequest = useRef(0);

  function change(next: OwnedAppsGatewayForm) {
    checkRequest.current += 1;
    setForm(next);
    setCheck({ state: "idle" });
  }

  async function runCheck() {
    const api = window.llmr;
    if (!api) return;
    const request = ++checkRequest.current;
    setCheck({ state: "checking" });
    const next = await checkOwnedAppsGatewayForm(api, form);
    if (request === checkRequest.current) setCheck(next);
  }

  async function create() {
    if (busy || !ownedAppsGatewayCreateReady(check)) return;
    setBusy(true);
    const done = await createOwnedAppsGatewayFromForm(onCreate, form);
    setBusy(false);
    change(done.error ? done.form : emptyOwnedAppsGatewayForm);
    setError(done.error ?? "");
    if (!done.error) onCreated();
  }

  return <OwnedAppsGatewayFields busy={busy} check={check} error={error} form={form} onChange={change} onCheck={() => void runCheck()} onCreate={() => void create()} />;
}
