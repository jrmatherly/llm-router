import { useId } from "react";
import type {
  AppsGatewayExport, AppsGatewayPreflight, AppsGatewayProcess, AppsGatewayPublishResult, AppsGatewaySupervisors, AppsGatewayVersion, AppsGatewayVersions, ManagedAppsGateway
} from "@llmr/core/contracts/app";
import { type AppsGatewayLoad, appsGatewayLoadAfterRead, loadAppsGatewaySection } from "../shared/apps-gateway-admin";
import {
  type AppsGatewayConfigAct, appsGatewayConfigChanged, type AppsGatewayConfigAction, appsGatewayConfigFormAfterRead, type AppsGatewayConfigList, appsGatewayConfigReducer, type AppsGatewayConfigState, type AppsGatewayConfigText,
  type AppsGatewayConfirm, appsGatewayConfirmation, appsGatewayConfirmRequest, appsGatewayDraftRequest, appsGatewayDraftStale, appsGatewayExportLine, appsGatewayHasNoConfig, appsGatewayPublishHint,
  appsGatewayPublishResultLines, appsGatewayRemoteConfigRequest, type AppsGatewayRemoteName, appsGatewayRollbackAfterChecks, type AppsGatewayValueSecret,
  appsGatewayVersionStateLabel, appsGatewayVersionWarning, loadAppsGatewayConfig, newAppsGatewayRemoteConfig, parseAppsGatewayExtra
} from "../shared/apps-gateway-config";
import { appsGatewayCandidateLine, appsGatewayLiveSupervisorCount, appsGatewayOutsideCheckFailedLine, appsGatewayPublishingAfterRead, appsGatewayRemotePublishHint, askAppsGatewayPublish } from "../shared/apps-gateway-supervisors";
import { appsGatewayActorLabel } from "../shared/apps-gateway-process";
import { Badge, Button, Checkbox, Copy, copyTextToClipboard, Field, formatAppError, Input, LoaderCircle, Textarea, useEffect, useRef, useState, X } from "../shared/index";
import { AppsGatewayTextField } from "./apps-gateway-first-run";
import { AppsGatewayLoadBody, AppsGatewayMuted, ErrorBox, SectionTitle } from "./apps-gateway-parts";
import { rowListClass } from "./apps-gateway-process";
import { AppsGatewaySupervisorsPanel } from "./apps-gateway-supervisors";

// A gateway on another machine reads its supervisors where an owned one reads its process, and has no versions until its
// config is created.
export type AppsGatewayRemoteLoaded = { desktop: boolean; supervisors: AppsGatewaySupervisors };
export type AppsGatewayRemoteConfigLoaded = { remote: AppsGatewayRemoteLoaded; versions?: AppsGatewayVersions };
export type AppsGatewayConfigLoaded = { process: AppsGatewayProcess; versions: AppsGatewayVersions } | AppsGatewayRemoteConfigLoaded;
type ConfigHandlers = {
  ask: (act: AppsGatewayConfigAct, number: number) => void;
  cancel: () => void;
  cancelPublish: () => void;
  check: () => void;
  close: () => void;
  confirm: () => void;
  copyText: () => void;
  create: () => void;
  edit: () => void;
  export: (number: number) => void;
  form: (action: AppsGatewayConfigAction) => void;
  reload: () => void;
  save: () => void;
};

const confirmLabels: Record<AppsGatewayConfigAct, string> = { copy: "Yes, copy", discard: "Yes, discard", publish: "Yes, publish", rollback: "Yes, roll back" };
const confirmNames: Record<AppsGatewayConfigAct, string> = { copy: "Confirm the copy", discard: "Confirm the discard", publish: "Confirm the publish", rollback: "Confirm the rollback" };
const listLabels: Record<AppsGatewayConfigList, string> = { adminGroups: "Admin groups", allowedEmailDomains: "Allowed email domains", allowedGroups: "Allowed groups" };
const secretLabels: Record<AppsGatewayValueSecret, string> = { clientSecret: "Client secret", postgresUrl: "Postgres address", upstreamApiKey: "Anthropic API key" };
const nameLabels: Record<AppsGatewayRemoteName, string> = { clientSecret: "Client secret variable", postgresUrl: "Postgres address variable", upstreamApiKey: "API key variable" };
const namePlaceholder = "GATEWAY_SECRET_NAME";
const actsClass = "flex min-w-0 flex-wrap items-center gap-2";
const regionClass = "max-h-60 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-muted/30 p-2 font-mono text-[11px]";

function ListField({ busy, list, onForm, values }: { busy: boolean; list: AppsGatewayConfigList; onForm: (action: AppsGatewayConfigAction) => void; values: string[] }) {
  const [entry, setEntry] = useState("");
  const label = listLabels[list];
  const add = () => {
    onForm({ list, type: "list-add", value: entry });
    setEntry("");
  };
  return (
    <div className="min-w-0 space-y-1" role="group" aria-label={label}>
      <div className="text-[12px] font-medium text-muted-foreground">{label}</div>
      {values.length > 0 ? (
        <div className="flex min-w-0 flex-wrap gap-1">
          {values.map((value, index) => (
            <Badge className="max-w-full gap-1" key={value} variant="secondary">
              <span className="break-all">{value}</span>
              <button aria-label={`Remove ${value} from ${label}`} disabled={busy} onClick={() => onForm({ index, list, type: "list-remove" })} type="button"><X className="h-3 w-3" /></button>
            </Badge>
          ))}
        </div>
      ) : null}
      <div className="flex min-w-0 items-center gap-2">
        <Input
          aria-label={`Add to ${label}`}
          className="min-w-0 flex-1"
          disabled={busy}
          onChange={(event) => setEntry(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            add();
          }}
          value={entry}
        />
        <Button disabled={busy || !entry.trim()} onClick={add} size="sm" type="button" variant="outline">Add</Button>
      </div>
    </div>
  );
}

function CheckLine({ checked, disabled, label, onChange }: { checked: boolean; disabled: boolean; label: string; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex min-w-0 items-center gap-2">
      <Checkbox aria-label={label} checked={checked} disabled={disabled} onCheckedChange={onChange} />
      <span className="break-words">{label}</span>
    </label>
  );
}

function RemoteFields({ form: { current }, locked, on }: { form: AppsGatewayConfigState; locked: boolean; on: ConfigHandlers }) {
  const { remote } = current;
  if (!remote) return null;
  const field = (label: string, value: string, onChange: (value: string) => void, placeholder?: string) => (
    <AppsGatewayTextField disabled={locked} label={label} onChange={onChange} placeholder={placeholder} value={value} />
  );
  return (
    <>
      {remote.create ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {field("Listen host", remote.create.host, (value) => on.form({ field: "host", type: "remote-listen", value }))}
          {field("Listen port", remote.create.port, (value) => on.form({ field: "port", type: "remote-listen", value }), "8080")}
          {field("Public address", remote.create.publicUrl, (value) => on.form({ field: "publicUrl", type: "remote-listen", value }))}
        </div>
      ) : null}
      <AppsGatewayMuted>Each secret is a variable on the gateway's machine, named GATEWAY_SECRET_ and up to 48 of A to Z, 0 to 9 and _. LLM Router never sees its value.</AppsGatewayMuted>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {(Object.keys(nameLabels) as AppsGatewayRemoteName[]).map((name) => (
          <AppsGatewayTextField disabled={locked} key={name} label={nameLabels[name]} onChange={(value) => on.form({ name, type: "remote-name", value })} placeholder={namePlaceholder} value={remote.names[name]} />
        ))}
        {remote.create ? field("Signing secret variable", current.signing.add ?? "", (value) => on.form({ type: "signing-add", value }), namePlaceholder) : null}
      </div>
      {remote.create ? (
        <CheckLine
          checked={remote.baseUrl !== undefined}
          disabled={locked}
          label="The upstream is LLM Router at an address"
          onChange={(llmr) => on.form({ kind: llmr ? "llmr-at" : "anthropic", type: "remote-upstream" })}
        />
      ) : null}
      {remote.baseUrl === undefined ? null : field("LLM Router address", remote.baseUrl, (value) => on.form({ type: "remote-base-url", value }), "https://llmr.example.com")}
    </>
  );
}

function DraftForm({ busy, create, form, hasDraft, hint, locked, on }: {
  busy: boolean;
  create?: boolean;
  form: AppsGatewayConfigState;
  hasDraft: boolean;
  hint: string | undefined;
  locked: boolean;
  on: ConfigHandlers;
}) {
  const extraProblemId = useId();
  const { current } = form;
  const { remote } = current;
  const changed = appsGatewayConfigChanged(form);
  const extraProblem = parseAppsGatewayExtra(current.extra);
  const text = (label: string, key: AppsGatewayConfigText, optional?: boolean) => (
    <AppsGatewayTextField disabled={locked} label={label} onChange={(value) => on.form({ field: key, type: "field", value })} optional={optional} value={current[key]} />
  );
  return (
    <div className="space-y-3 rounded-lg border border-border bg-background p-3">
      <div className="font-semibold">{create ? "Its config, version 1" : hasDraft ? `Draft, version ${current.number}` : `New draft from version ${current.number}`}</div>
      <RemoteFields form={form} locked={locked} on={on} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {text("Issuer", "issuer")}
        {text("Client ID", "clientId")}
        {remote ? null : (Object.keys(secretLabels) as AppsGatewayValueSecret[]).map((name) => {
          const secret = current.secrets[name];
          return secret ? (
            <AppsGatewayTextField
              disabled={locked}
              key={name}
              label={secretLabels[name]}
              onChange={(value) => on.form(value ? { name, type: "secret-set", value } : { name, type: "secret-clear" })}
              placeholder="A value is saved."
              secret
              value={secret.state === "new" ? secret.value : ""}
            />
          ) : null;
        })}
        {text("Groups claim", "groupsClaim", true)}
        {text("Session length in hours", "ttlHours")}
        {text("Drain time in seconds", "drainSeconds")}
      </div>
      <ListField busy={locked} list="adminGroups" onForm={on.form} values={current.adminGroups} />
      <ListField busy={locked} list="allowedEmailDomains" onForm={on.form} values={current.allowedEmailDomains} />
      <ListField busy={locked} list="allowedGroups" onForm={on.form} values={current.allowedGroups} />
      <CheckLine checked={current.autoIncludeBuiltinModels} disabled={locked} label="Include the built-in models" onChange={(value) => on.form({ type: "auto-include", value })} />
      {create ? null : (
      <div className="space-y-1">
        <div className="text-[12px] font-medium text-muted-foreground">Signing secrets</div>
        <AppsGatewayMuted>{`${current.signing.secrets.length === 1 ? "One secret is saved" : `${current.signing.secrets.length} secrets are saved`}. The first signs new tokens, and every one is accepted.`}</AppsGatewayMuted>
        {remote ? <AppsGatewayMuted>{remote.signingNames.map((name, position) => `${position + 1}. ${name}`).join(" ")}</AppsGatewayMuted> : null}
        {current.signing.secrets.map((kept, position) => (position === 0 ? null : (
          <CheckLine
            checked={kept === "dropped"}
            disabled={locked}
            key={position}
            label={`Drop signing secret ${position + 1}`}
            onChange={(dropped) => on.form({ dropped, position, type: "signing-drop" })}
          />
        )))}
        {remote ? (
          <AppsGatewayTextField disabled={locked} label="Add a signing secret" onChange={(value) => on.form({ type: "signing-add", value })} optional placeholder={namePlaceholder} value={current.signing.add ?? ""} />
        ) : (
          <CheckLine checked={current.signing.rotate} disabled={locked} label="Put a new signing secret first" onChange={(rotate) => on.form({ rotate, type: "rotate" })} />
        )}
      </div>
      )}
      <Field label="Raw block">
        <Textarea
          aria-describedby={"problem" in extraProblem ? extraProblemId : undefined}
          aria-label="Raw block"
          className="min-h-24 font-mono text-[11px]"
          disabled={locked}
          onChange={(event) => on.form({ field: "extra", type: "field", value: event.target.value })}
          placeholder="{}"
          spellCheck={false}
          value={current.extra}
        />
      </Field>
      <AppsGatewayMuted>This block is stored and exported as you type it. Do not put a secret in it.</AppsGatewayMuted>
      {/* Not an alert, which would be read out again on every keystroke. */}
      {"problem" in extraProblem ? <div className="break-words text-destructive" id={extraProblemId}>{extraProblem.problem}</div> : null}
      {text("Note", "note", true)}
      {create ? (
        <div className={actsClass}>
          <Button disabled={locked} onClick={on.create} size="sm" type="button">
            {busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : null}
            Create config
          </Button>
        </div>
      ) : (
      <div className={actsClass}>
        {hasDraft ? <Button disabled={locked || changed} onClick={on.check} size="sm" type="button" variant="outline">Check</Button> : null}
        <Button disabled={locked || !changed} onClick={on.save} size="sm" type="button" variant="outline">
          {busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : null}
          Save draft
        </Button>
        {hasDraft ? (
          <>
            <Button disabled={locked} onClick={() => on.ask("discard", current.number)} size="sm" type="button" variant="outline">Discard draft</Button>
            <Button disabled={locked || changed || hint !== undefined} onClick={() => on.ask("publish", current.number)} size="sm" type="button">Publish</Button>
          </>
        ) : (
          <Button disabled={locked} onClick={on.close} size="sm" type="button" variant="outline">Close</Button>
        )}
      </div>
      )}
      {hasDraft && changed ? <AppsGatewayMuted>Save the draft to check or publish it.</AppsGatewayMuted> : null}
      {hasDraft && hint ? <AppsGatewayMuted>{hint}</AppsGatewayMuted> : null}
    </div>
  );
}

function Confirmation({ busy, confirm, on }: { busy: boolean; confirm: AppsGatewayConfirm; on: ConfigHandlers }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.focus();
  }, [confirm]);
  return (
    <div aria-label={confirmNames[confirm.act]} className="space-y-2 rounded-lg border border-border bg-background p-3" ref={box} role="group" tabIndex={-1}>
      {confirm.lines.map((line) => <div className="break-words" key={line}>{line}</div>)}
      <div className={actsClass}>
        <Button disabled={busy} onClick={on.confirm} size="sm" type="button" variant="outline">{confirmLabels[confirm.act]}</Button>
        <Button onClick={on.cancel} size="sm" type="button" variant="outline">No</Button>
      </div>
    </div>
  );
}

function VersionRow({ busy, on, version }: { busy: boolean; on: ConfigHandlers; version: AppsGatewayVersion }) {
  return (
    <li aria-current={version.state === "active" ? "true" : undefined} className="min-w-0 space-y-1 px-3 py-2">
      <div className={actsClass}>
        <span className="font-semibold">{`Version ${version.number}`}</span>
        <Badge variant={version.state === "active" ? "success" : version.state === "failed" ? "danger" : "outline"}>{appsGatewayVersionStateLabel(version.state)}</Badge>
        {version.author ? <span className="break-words">{appsGatewayActorLabel(version.author)}</span> : null}
        <span className="break-words text-muted-foreground">{new Date(version.updatedAt).toLocaleString()}</span>
      </div>
      {version.note ? <div className="break-words">{version.note}</div> : null}
      {version.state === "failed" && version.failure?.length ? (
        <pre aria-label={`Why version ${version.number} failed`} className={regionClass} role="region" tabIndex={0}>{version.failure.join("\n")}</pre>
      ) : null}
      <div className={actsClass}>
        {version.state === "superseded" ? <Button disabled={busy} onClick={() => on.ask("rollback", version.number)} size="sm" type="button" variant="outline">Roll back to this version</Button> : null}
        {version.state === "failed" ? <Button disabled={busy} onClick={() => on.ask("copy", version.number)} size="sm" type="button" variant="outline">Copy to draft</Button> : null}
        <Button disabled={busy} onClick={() => on.export(version.number)} size="sm" type="button" variant="outline">Export</Button>
      </div>
    </li>
  );
}

export function ConfigSection({ busy, check, confirm, copied, error, exported, form, gatewayVersion, load, now = Date.now(), on, problems, readError, result }: {
  busy: boolean;
  check?: AppsGatewayPreflight;
  confirm?: AppsGatewayConfirm;
  copied?: boolean;
  error: string;
  exported?: AppsGatewayExport & { number: number };
  form?: AppsGatewayConfigState;
  gatewayVersion?: string;
  load: AppsGatewayLoad<AppsGatewayConfigLoaded>;
  now?: number;
  on: ConfigHandlers;
  problems: string[];
  readError?: string;
  result?: AppsGatewayPublishResult;
}) {
  const stale = appsGatewayDraftStale(problems) || (result?.outcome === "refused" && appsGatewayDraftStale(result.problems));
  const listed = load.state === "loaded" ? load.result.versions?.versions : undefined;
  const before = listed ? appsGatewayRollbackAfterChecks(result, listed) : undefined;
  const locked = busy || confirm !== undefined;
  return (
    <div className="space-y-2 text-[12px]">
      <SectionTitle>Config</SectionTitle>
      {readError ? <ErrorBox message={readError} /> : null}
      <AppsGatewayLoadBody load={load}>
        {(loaded) => {
          const { versions } = loaded;
          if (!versions) {
            return (
              <>
                <AppsGatewayMuted>This gateway has no config in LLM Router yet. Write it here, then add a supervisor on each machine that runs it.</AppsGatewayMuted>
                {form ? <DraftForm busy={busy} create form={form} hasDraft={false} hint={undefined} locked={locked} on={on} /> : null}
              </>
            );
          }
          const warning = appsGatewayVersionWarning(gatewayVersion, versions.editorsVersion);
          const hasDraft = versions.versions.some((version) => version.state === "draft");
          const candidate = versions.versions.find((version) => version.state === "candidate");
          const hint = "process" in loaded ? appsGatewayPublishHint(loaded.process) : appsGatewayRemotePublishHint(loaded.remote.supervisors.supervisors, now);
          return (
            <>
              {warning ? <AppsGatewayMuted>{warning}</AppsGatewayMuted> : null}
              {candidate && "remote" in loaded ? (
                <div className="space-y-2 rounded-lg border border-border p-3" role="status">
                  <div className="break-words">{`Publishing version ${candidate.number}. ${appsGatewayCandidateLine({ candidate, now, ...(loaded.remote.supervisors.turn ? { turn: loaded.remote.supervisors.turn } : {}) })}`}</div>
                  <Button disabled={busy} onClick={on.cancelPublish} size="sm" type="button" variant="outline">Cancel the publish</Button>
                </div>
              ) : null}
              {form ? <DraftForm busy={busy} form={form} hasDraft={hasDraft} hint={hint} locked={locked} on={on} /> : hasDraft ? null : (
                <Button disabled={busy} onClick={on.edit} size="sm" type="button" variant="outline">Edit</Button>
              )}
            </>
          );
        }}
      </AppsGatewayLoadBody>
      {/* Beside the form whose buttons asked for them, not below a long version list. */}
      {confirm ? <Confirmation busy={busy} confirm={confirm} on={on} /> : null}
      {/* A binary with no --check answers as one whose check passed, so the line claims no more than that. */}
      {check ? (check.problems ? check.problems.map((problem) => <ErrorBox key={problem} message={problem} />) : (
        <div className="break-words" role="status">{"binaryVersion" in check ? `The check found no problem with claude ${check.binaryVersion}.` : "The check found no problem. Each supervisor tries it on its own machine."}</div>
      )) : null}
      {problems.map((problem) => <ErrorBox key={problem} message={problem} />)}
      {result ? (
        <div className="space-y-1 rounded-lg border border-border p-3" role="status">
          {appsGatewayPublishResultLines(result).map((line, index) => <div className={index === 0 ? "break-words font-semibold" : "break-words"} key={`${index}-${line}`}>{line}</div>)}
          {before === undefined ? null : <Button disabled={busy} onClick={() => on.ask("rollback", before)} size="sm" type="button" variant="outline">{`Roll back to version ${before}`}</Button>}
        </div>
      ) : null}
      {stale ? <Button disabled={busy} onClick={on.reload} size="sm" type="button" variant="outline">Load the draft again</Button> : null}
      {error ? <ErrorBox message={error} /> : null}
      {listed ? (
        <ul aria-label="Versions" className={rowListClass}>
          {listed.map((version) => <VersionRow busy={busy} key={version.number} on={on} version={version} />)}
        </ul>
      ) : null}
      {exported ? (
        <div className="space-y-2 rounded-lg border border-border p-3">
          <div className="break-words">{appsGatewayExportLine(exported.number, exported)}</div>
          <Textarea aria-label={exported.filename} className="min-h-40 font-mono text-[11px]" readOnly spellCheck={false} value={exported.yaml} />
          <div className={actsClass}>
            <Button onClick={on.copyText} size="sm" type="button" variant="outline">
              <Copy className="h-3.5 w-3.5" />
              Copy
            </Button>
            {copied === undefined ? null : <span aria-live="polite">{copied ? "Copied." : "The text could not be copied. Select it and copy it by hand."}</span>}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function AppsGatewayConfigPanel({ adminHandle, gateway, gatewayVersion, onPublished, reads }: {
  adminHandle: string | undefined;
  gateway: ManagedAppsGateway;
  gatewayVersion: string | undefined;
  onPublished: () => void;
  reads: number;
}) {
  const [{ load, readError }, setRead] = useState<{ load: AppsGatewayLoad<AppsGatewayConfigLoaded>; readError: string }>({ load: { state: "loading" }, readError: "" });
  const [form, setForm] = useState<AppsGatewayConfigState | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const [check, setCheck] = useState<AppsGatewayPreflight | undefined>();
  const [confirm, setConfirm] = useState<AppsGatewayConfirm | undefined>();
  const [result, setResult] = useState<AppsGatewayPublishResult | undefined>();
  const [exported, setExported] = useState<(AppsGatewayExport & { number: number }) | undefined>();
  const [copied, setCopied] = useState<boolean | undefined>();
  // The binary is the gateway's, not a version's, so the last check's answer serves a rollback's confirmation too.
  const [preflight, setPreflight] = useState<Extract<AppsGatewayPreflight, { binaryVersion: string }> | undefined>();
  const readRequest = useRef(0);
  const acting = useRef(false);
  // A remote gateway's candidate, until a read finds it settled. Found active, LLM Router checks the gateway from outside.
  const watched = useRef<number | undefined>(undefined);
  const request = { adminHandle, gatewayId: gateway.id };
  const remote = gateway.mode === "remote";
  const versions = load.state === "loaded" ? load.result.versions : undefined;
  const [publishing, setPublishing] = useState(false);

  async function readRemote(api: NonNullable<Window["llmr"]>): Promise<AppsGatewayRemoteConfigLoaded> {
    const [supervisors, list, info] = await Promise.all([
      api.getAppsGatewaySupervisors({ gatewayId: gateway.id }),
      api.getAppsGatewayVersions({ gatewayId: gateway.id }).catch((caught: unknown) => {
        if (appsGatewayHasNoConfig(formatAppError(caught))) return undefined;
        throw caught;
      }),
      api.getAppInfo()
    ]);
    return { remote: { desktop: Boolean(info.desktop), supervisors }, ...(list ? { versions: list } : {}) };
  }

  function promoted(api: NonNullable<Window["llmr"]>, list: AppsGatewayVersion[]) {
    const candidate = list.find((version) => version.state === "candidate");
    const number = watched.current;
    watched.current = candidate?.number;
    if (candidate || number === undefined) return;
    // The candidate settled, so "waits for a supervisor" no longer holds. The version's row says how it ended.
    setResult((current) => (current?.outcome === "waiting" ? undefined : current));
    if (!list.some((version) => version.number === number && version.state === "active")) return;
    void api.checkAppsGatewayFromOutside(request).then((checks) => setResult({ checks, outcome: "published", restarted: true, version: number }), (caught) => setError(appsGatewayOutsideCheckFailedLine(number, formatAppError(caught))));
  }

  async function read(reloadDraft = false) {
    const api = window.llmr;
    if (!api) return;
    const started = ++readRequest.current;
    const next = await loadAppsGatewaySection(async (): Promise<AppsGatewayConfigLoaded> => {
      if (remote) return readRemote(api);
      const [process, list] = await Promise.all([api.getAppsGatewayProcess({ gatewayId: gateway.id }), api.getAppsGatewayVersions({ gatewayId: gateway.id })]);
      return { process: process.process, versions: list };
    });
    if (started !== readRequest.current) return;
    setRead((current) => appsGatewayLoadAfterRead(current.load, next));
    setPublishing((current) => appsGatewayPublishingAfterRead(current, next));
    if (next.state !== "loaded") return;
    const list = next.result.versions?.versions;
    if (!list) {
      // The create form stays open across reads, with what was typed in it.
      setForm((current) => current ?? newAppsGatewayRemoteConfig(gateway.url));
      return;
    }
    setForm((current) => appsGatewayConfigFormAfterRead(reloadDraft || current?.current.remote?.create ? undefined : current, list));
    if (remote) promoted(api, list);
  }

  useEffect(() => {
    void read();
  }, [gateway.id, reads]);

  // The timer outlives renders, so it calls this render's read, whose checks from outside carry the current admin handle.
  const latestRead = useRef(read);
  latestRead.current = read;

  // A candidate waits for a supervisor's report, which a poll brings within seconds of the supervisor's own. Otherwise a slow
  // poll keeps the supervisors' rows within their 2 minutes of being live, which the publish hint reads.
  useEffect(() => {
    if (!remote) return;
    const timer = setInterval(() => void latestRead.current(), publishing ? 5000 : 30_000);
    return () => clearInterval(timer);
  }, [gateway.id, publishing]);

  async function act(run: (api: NonNullable<Window["llmr"]>) => Promise<void>) {
    const api = window.llmr;
    if (!api || acting.current) return;
    acting.current = true;
    setBusy(true);
    setError("");
    try {
      await run(api);
    } catch (caught) {
      setError(formatAppError(caught));
    } finally {
      acting.current = false;
      setBusy(false);
    }
  }

  function clearAnswers() {
    setCheck(undefined);
    setProblems([]);
    setResult(undefined);
  }

  async function runCheck(api: NonNullable<Window["llmr"]>): Promise<AppsGatewayPreflight> {
    const answer = await api.checkAppsGatewayDraft({ gatewayId: gateway.id });
    if ("binaryVersion" in answer) setPreflight(answer);
    return answer;
  }

  function ask(which: AppsGatewayConfigAct, number: number) {
    if (!versions) return;
    clearAnswers();
    // A rollback's live ones as the last read saw them, at most a slow poll old. A publish reads them again.
    const supervisors = load.state === "loaded" && "remote" in load.result ? { supervisors: appsGatewayLiveSupervisorCount(load.result.remote.supervisors.supervisors, Date.now()) } : {};
    if (which !== "publish") {
      setConfirm(appsGatewayConfirmation({ act: which, form, number, preflight, versions, ...supervisors }));
      return;
    }
    void act(async (api) => {
      const { answer, confirm: asked, problems: unasked } = await askAppsGatewayPublish(api, { form, gatewayId: gateway.id, number, remote, versions });
      if ("binaryVersion" in answer) setPreflight(answer);
      if (answer.problems) setCheck(answer);
      setProblems(unasked);
      setConfirm(asked);
    });
  }

  function confirmAct() {
    const chosen = confirm && appsGatewayConfirmRequest(confirm, request);
    setConfirm(undefined);
    if (!chosen) return;
    void act(async (api) => {
      if (chosen.act === "discard") {
        await api.discardAppsGatewayDraft(chosen.request);
        await read(true);
      } else if (chosen.act === "copy") {
        setForm(loadAppsGatewayConfig(await api.copyAppsGatewayVersionToDraft(chosen.request)));
        await read();
      } else {
        // A publish that throws may have restarted the gateway or written a fault event, so the page re-reads either way.
        try {
          setResult(chosen.act === "publish" ? await api.publishAppsGatewayVersion(chosen.request) : await api.rollbackAppsGateway(chosen.request));
          // A rollback that answered discarded the form's unsaved changes, so the re-read loads what the server now holds.
          if (chosen.act === "rollback") setForm(undefined);
        } finally {
          onPublished();
        }
      }
    });
  }

  const on: ConfigHandlers = {
    ask,
    cancel: () => setConfirm(undefined),
    cancelPublish: () => {
      clearAnswers();
      void act(async (api) => {
        await api.cancelAppsGatewayPublish(request);
        watched.current = undefined;
        await read();
      });
    },
    check: () => {
      clearAnswers();
      void act(async (api) => setCheck(await runCheck(api)));
    },
    close: () => setForm(undefined),
    confirm: confirmAct,
    copyText: () => {
      if (exported) void copyTextToClipboard(exported.yaml).then(setCopied, () => setCopied(false));
    },
    create: () => {
      if (!form) return;
      clearAnswers();
      const built = appsGatewayRemoteConfigRequest(form, gateway.id);
      if ("problems" in built) {
        setProblems(built.problems);
        return;
      }
      void act(async (api) => {
        const created = await api.createAppsGatewayRemoteConfig({ ...built.request, adminHandle });
        if (created.problems) {
          setProblems(created.problems);
          return;
        }
        setForm(undefined);
        onPublished();
      });
    },
    edit: () => {
      const active = versions?.versions.find((version) => version.state === "active");
      if (active) setForm(loadAppsGatewayConfig(active));
    },
    export: (number) => void act(async (api) => {
      setCopied(undefined);
      setExported({ ...(await api.exportAppsGatewayVersion({ ...request, number })), number });
    }),
    form: (action) => setForm((current) => current && appsGatewayConfigReducer(current, action)),
    reload: () => {
      clearAnswers();
      void read(true);
    },
    save: () => {
      if (!form) return;
      clearAnswers();
      const built = appsGatewayDraftRequest(form, gateway.id);
      if ("problems" in built) {
        setProblems(built.problems);
        return;
      }
      void act(async (api) => {
        const saved = await api.saveAppsGatewayDraft({ ...built.request, adminHandle });
        if (saved.problems) {
          setProblems(saved.problems);
          return;
        }
        setForm(loadAppsGatewayConfig(saved.draft));
        await read();
      });
    }
  };

  const config = <ConfigSection busy={busy} check={check} confirm={confirm} copied={copied} error={error} exported={exported} form={form} gatewayVersion={gatewayVersion} load={load} on={on} problems={problems} readError={readError} result={result} />;
  if (!remote) return config;
  const supervisorsLoad: AppsGatewayLoad<AppsGatewayRemoteConfigLoaded> = load.state !== "loaded" ? load : "remote" in load.result ? { result: load.result, state: "loaded" } : { state: "loading" };
  return (
    <>
      <AppsGatewaySupervisorsPanel adminHandle={adminHandle} gateway={gateway} load={supervisorsLoad} onChanged={() => void read()} readError={readError} />
      {config}
    </>
  );
}
