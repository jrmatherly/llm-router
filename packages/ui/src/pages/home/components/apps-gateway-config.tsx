import { useId } from "react";
import type { AppsGatewayExport, AppsGatewayPreflight, AppsGatewayProcess, AppsGatewayPublishResult, AppsGatewayVersion, AppsGatewayVersions, ManagedAppsGateway } from "@llmr/core/contracts/app";
import { type AppsGatewayLoad, loadAppsGatewaySection } from "../shared/apps-gateway-admin";
import {
  type AppsGatewayConfigAct, appsGatewayConfigChanged, type AppsGatewayConfigAction, appsGatewayConfigFormAfterRead, type AppsGatewayConfigList, appsGatewayConfigReducer, type AppsGatewayConfigState,
  type AppsGatewayConfirm, appsGatewayConfirmation, appsGatewayConfirmRequest, appsGatewayDraftRequest, appsGatewayDraftStale, appsGatewayExportLine, appsGatewayPublishHint, appsGatewayPublishResultLines,
  appsGatewayPublishUnasked, appsGatewayRollbackAfterChecks, type AppsGatewayValueSecret, appsGatewayVersionStateLabel, appsGatewayVersionWarning, loadAppsGatewayConfig, parseAppsGatewayExtra
} from "../shared/apps-gateway-config";
import { appsGatewayActorLabel } from "../shared/apps-gateway-process";
import { Badge, Button, Checkbox, Copy, copyTextToClipboard, Field, formatAppError, Input, LoaderCircle, Textarea, useEffect, useRef, useState, X } from "../shared/index";
import { AppsGatewayTextField } from "./apps-gateway-first-run";
import { AppsGatewayLoadBody, AppsGatewayMuted, ErrorBox, SectionTitle } from "./apps-gateway-parts";
import { rowListClass } from "./apps-gateway-process";

export type AppsGatewayConfigLoaded = { process: AppsGatewayProcess; versions: AppsGatewayVersions };
type ConfigHandlers = {
  ask: (act: AppsGatewayConfigAct, number: number) => void;
  cancel: () => void;
  check: () => void;
  close: () => void;
  confirm: () => void;
  copyText: () => void;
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

function DraftForm({ busy, form, hasDraft, hint, locked, on }: { busy: boolean; form: AppsGatewayConfigState; hasDraft: boolean; hint: string | undefined; locked: boolean; on: ConfigHandlers }) {
  const extraProblemId = useId();
  const { current } = form;
  const changed = appsGatewayConfigChanged(form);
  const extraProblem = parseAppsGatewayExtra(current.extra);
  const text = (label: string, key: Extract<AppsGatewayConfigAction, { type: "field" }>["field"], optional?: boolean) => (
    <AppsGatewayTextField disabled={locked} label={label} onChange={(value) => on.form({ field: key, type: "field", value })} optional={optional} value={current[key]} />
  );
  return (
    <div className="space-y-3 rounded-lg border border-border bg-background p-3">
      <div className="font-semibold">{hasDraft ? `Draft, version ${current.number}` : `New draft from version ${current.number}`}</div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {text("Issuer", "issuer")}
        {text("Client ID", "clientId")}
        {(Object.keys(secretLabels) as AppsGatewayValueSecret[]).map((name) => {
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
      <div className="space-y-1">
        <div className="text-[12px] font-medium text-muted-foreground">Signing secrets</div>
        <AppsGatewayMuted>{`${current.signing.secrets.length === 1 ? "One secret is saved" : `${current.signing.secrets.length} secrets are saved`}. The first signs new tokens, and every one is accepted.`}</AppsGatewayMuted>
        {current.signing.secrets.map((kept, position) => (position === 0 ? null : (
          <CheckLine
            checked={kept === "dropped"}
            disabled={locked}
            key={position}
            label={`Drop signing secret ${position + 1}`}
            onChange={(dropped) => on.form({ dropped, position, type: "signing-drop" })}
          />
        )))}
        <CheckLine checked={current.signing.rotate} disabled={locked} label="Put a new signing secret first" onChange={(rotate) => on.form({ rotate, type: "rotate" })} />
      </div>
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

export function ConfigSection({ busy, check, confirm, copied, error, exported, form, gatewayVersion, load, on, problems, result }: {
  busy: boolean;
  check?: AppsGatewayPreflight;
  confirm?: AppsGatewayConfirm;
  copied?: boolean;
  error: string;
  exported?: AppsGatewayExport & { number: number };
  form?: AppsGatewayConfigState;
  gatewayVersion?: string;
  load: AppsGatewayLoad<AppsGatewayConfigLoaded>;
  on: ConfigHandlers;
  problems: string[];
  result?: AppsGatewayPublishResult;
}) {
  const stale = appsGatewayDraftStale(problems) || (result?.outcome === "refused" && appsGatewayDraftStale(result.problems));
  const before = load.state === "loaded" ? appsGatewayRollbackAfterChecks(result, load.result.versions.versions) : undefined;
  // Beside the form whose buttons asked for them, not below a long version list.
  const answers = (
    <>
      {confirm ? <Confirmation busy={busy} confirm={confirm} on={on} /> : null}
      {/* A binary with no --check answers as one whose check passed, so the line claims no more than that. */}
      {check ? (check.problems ? check.problems.map((problem) => <ErrorBox key={problem} message={problem} />) : <div className="break-words" role="status">{`The check found no problem with claude ${check.binaryVersion}.`}</div>) : null}
      {problems.map((problem) => <ErrorBox key={problem} message={problem} />)}
      {result ? (
        <div className="space-y-1 rounded-lg border border-border p-3" role="status">
          {appsGatewayPublishResultLines(result).map((line, index) => <div className={index === 0 ? "break-words font-semibold" : "break-words"} key={`${index}-${line}`}>{line}</div>)}
          {before === undefined ? null : <Button disabled={busy} onClick={() => on.ask("rollback", before)} size="sm" type="button" variant="outline">{`Roll back to version ${before}`}</Button>}
        </div>
      ) : null}
      {stale ? <Button disabled={busy} onClick={on.reload} size="sm" type="button" variant="outline">Load the draft again</Button> : null}
      {error ? <ErrorBox message={error} /> : null}
    </>
  );
  return (
    <div className="space-y-2 text-[12px]">
      <SectionTitle>Config</SectionTitle>
      <AppsGatewayLoadBody load={load}>
        {({ process, versions }) => {
          const warning = appsGatewayVersionWarning(gatewayVersion, versions.editorsVersion);
          const hasDraft = versions.versions.some((version) => version.state === "draft");
          return (
            <>
              {warning ? <AppsGatewayMuted>{warning}</AppsGatewayMuted> : null}
              {form ? <DraftForm busy={busy} form={form} hasDraft={hasDraft} hint={appsGatewayPublishHint(process)} locked={busy || confirm !== undefined} on={on} /> : hasDraft ? null : (
                <Button disabled={busy} onClick={on.edit} size="sm" type="button" variant="outline">Edit</Button>
              )}
              {answers}
              <ul aria-label="Versions" className={rowListClass}>
                {versions.versions.map((version) => <VersionRow busy={busy} key={version.number} on={on} version={version} />)}
              </ul>
            </>
          );
        }}
      </AppsGatewayLoadBody>
      {load.state === "loaded" ? null : answers}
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
  const [load, setLoad] = useState<AppsGatewayLoad<AppsGatewayConfigLoaded>>({ state: "loading" });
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
  const [preflight, setPreflight] = useState<Exclude<AppsGatewayPreflight, { problems: string[] }> | undefined>();
  const readRequest = useRef(0);
  const acting = useRef(false);
  const request = { adminHandle, gatewayId: gateway.id };
  const versions = load.state === "loaded" ? load.result.versions : undefined;
  const find = (state: AppsGatewayVersion["state"]) => versions?.versions.find((version) => version.state === state);

  async function read(reloadDraft = false) {
    const api = window.llmr;
    if (!api) return;
    const started = ++readRequest.current;
    const next = await loadAppsGatewaySection(async () => {
      const [process, list] = await Promise.all([api.getAppsGatewayProcess({ gatewayId: gateway.id }), api.getAppsGatewayVersions({ gatewayId: gateway.id })]);
      return { process: process.process, versions: list };
    });
    if (started !== readRequest.current) return;
    setLoad(next);
    if (next.state === "loaded") setForm((current) => appsGatewayConfigFormAfterRead(reloadDraft ? undefined : current, next.result.versions.versions));
  }

  useEffect(() => {
    void read();
  }, [gateway.id, reads]);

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
    if (!answer.problems) setPreflight(answer);
    return answer;
  }

  function ask(which: AppsGatewayConfigAct, number: number) {
    if (!versions) return;
    clearAnswers();
    if (which !== "publish") {
      setConfirm(appsGatewayConfirmation({ act: which, form, number, preflight, versions }));
      return;
    }
    // The check runs first, and its problems stop the publish.
    void act(async (api) => {
      const answer = await runCheck(api);
      if (answer.problems) setCheck(answer);
      const asked = appsGatewayConfirmation({ act: which, form, number, preflight: answer, versions });
      if (!answer.problems && !asked) setProblems([appsGatewayPublishUnasked(number, versions.versions)]);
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
        // A publish that throws may have restarted the gateway and has written its fault event, so the page re-reads either way.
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
    check: () => {
      clearAnswers();
      void act(async (api) => setCheck(await runCheck(api)));
    },
    close: () => setForm(undefined),
    confirm: confirmAct,
    copyText: () => {
      if (exported) void copyTextToClipboard(exported.yaml).then(setCopied, () => setCopied(false));
    },
    edit: () => {
      const active = find("active");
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

  return <ConfigSection busy={busy} check={check} confirm={confirm} copied={copied} error={error} exported={exported} form={form} gatewayVersion={gatewayVersion} load={load} on={on} problems={problems} result={result} />;
}
