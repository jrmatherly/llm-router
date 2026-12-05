import { type AppsGatewaySupervisor, type AppsGatewaySupervisorAdded, appsGatewayEditorsVersion, type ManagedAppsGateway } from "@llmr/core/contracts/app";
import type { AppsGatewayLoad } from "../shared/apps-gateway-admin";
import { appsGatewaySupervisorLines, type AppsGatewaySupervisorContext, appsGatewaySupervisorTokenLines, appsGatewaySupervisorVersionWarning, appsGatewayTurnLine } from "../shared/apps-gateway-supervisors";
import { Button, Copy, copyTextToClipboard, formatAppError, Input, useState } from "../shared/index";
import type { AppsGatewayRemoteConfigLoaded } from "./apps-gateway-config";
import { AppsGatewayLoadBody, AppsGatewayMuted, ErrorBox, SectionTitle } from "./apps-gateway-parts";
import { AppsGatewayEventRows, rowListClass } from "./apps-gateway-process";

type SupervisorHandlers = {
  // Resolves true once the supervisor is added.
  add: (name: string) => Promise<boolean>;
  ask: (name: string | undefined) => void;
  copy: (text: string) => void;
  dismiss: () => void;
  revoke: () => void;
};

const actsClass = "flex min-w-0 flex-wrap items-center gap-2";

function SupervisorRow({ context, editorsVersion, locked, on, supervisor }: {
  context: AppsGatewaySupervisorContext;
  editorsVersion: string;
  locked: boolean;
  on: SupervisorHandlers;
  supervisor: AppsGatewaySupervisor;
}) {
  const warning = appsGatewaySupervisorVersionWarning(supervisor, editorsVersion);
  return (
    <li className="min-w-0 space-y-1 px-3 py-2">
      <div className={actsClass}>
        <span className="min-w-0 flex-1 break-words font-semibold">{supervisor.name}</span>
        {supervisor.revokedAt ? null : (
          <Button aria-label={`Revoke ${supervisor.name}`} disabled={locked} onClick={() => on.ask(supervisor.name)} size="sm" type="button" variant="outline">Revoke</Button>
        )}
      </div>
      {appsGatewaySupervisorLines(supervisor, context).map((line, index) => <div className="break-words" key={`${index}-${line}`}>{line}</div>)}
      {warning ? <AppsGatewayMuted>{warning}</AppsGatewayMuted> : null}
    </li>
  );
}

export function SupervisorsSection({ added, busy, copied, error, load, on, readError, revoking }: {
  added?: AppsGatewaySupervisorAdded;
  busy: boolean;
  copied?: boolean;
  error: string;
  load: AppsGatewayLoad<AppsGatewayRemoteConfigLoaded>;
  on: SupervisorHandlers;
  readError?: string;
  revoking?: string;
}) {
  const [name, setName] = useState("");
  const locked = busy || revoking !== undefined;
  // A second add would replace the token on show, which is never shown again, so adding waits for Done.
  const adding = locked || added !== undefined;
  // A refused add keeps the name, to correct.
  const add = () => void on.add(name.trim()).then((done) => done && setName(""));
  return (
    <div className="space-y-2 text-[12px]">
      <SectionTitle>Supervisors</SectionTitle>
      {readError ? <ErrorBox message={readError} /> : null}
      <AppsGatewayLoadBody load={load}>
        {({ remote: { desktop, supervisors }, versions }) => {
          const listed = versions?.versions ?? [];
          const active = listed.find((version) => version.state === "active");
          // A copy shares its source's hash, so the active version wins it, then the newest that was sent to supervisors, then
          // the newest, which the list gives first. A later entry of the map wins.
          const rank = ({ state }: { state: string }) => (state === "active" ? 2 : state === "draft" ? 0 : 1);
          const numbers = new Map(listed.toReversed().toSorted((a, b) => rank(a) - rank(b)).map((version) => [version.documentHash, version.number]));
          const context = { ...(active ? { activeNumber: active.number } : {}), numbers };
          const tokenLines = added && appsGatewaySupervisorTokenLines({ added, api: supervisors.api, desktop, ...(active ? { document: active.document } : {}) });
          return (
            <>
              {supervisors.turn ? <div className="break-words">{appsGatewayTurnLine(supervisors.turn)}</div> : null}
              {supervisors.supervisors.length === 0 ? <AppsGatewayMuted>No supervisor yet. Add one for each machine that runs this gateway.</AppsGatewayMuted> : (
                <ul aria-label="Supervisors" className={rowListClass}>
                  {supervisors.supervisors.map((supervisor) => (
                    <SupervisorRow context={context} editorsVersion={versions?.editorsVersion ?? appsGatewayEditorsVersion} key={supervisor.name} locked={locked} on={on} supervisor={supervisor} />
                  ))}
                </ul>
              )}
              {added && tokenLines ? (
                <div className="space-y-2 rounded-lg border border-border bg-background p-3">
                  <div className="break-words font-semibold">{tokenLines.title}</div>
                  {tokenLines.notes.map((line) => <div className="break-words" key={line}>{line}</div>)}
                  <pre aria-label={`The token of ${added.supervisor.name}`} className="max-h-60 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-border bg-muted/30 p-2 font-mono text-[11px]" role="region" tabIndex={0}>
                    {tokenLines.block.join("\n")}
                  </pre>
                  <div className={actsClass}>
                    <Button onClick={() => on.copy(tokenLines.block.join("\n"))} size="sm" type="button" variant="outline">
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </Button>
                    <Button onClick={on.dismiss} size="sm" type="button" variant="outline">Done</Button>
                    {copied === undefined ? null : <span aria-live="polite">{copied ? "Copied." : "The text could not be copied. Select it and copy it by hand."}</span>}
                  </div>
                </div>
              ) : null}
              {revoking ? (
                <div aria-label="Confirm the revoke" className="space-y-2 rounded-lg border border-border bg-background p-3" role="group">
                  <div className="break-words">{`Revoke ${revoking}? Its token is refused from its next poll, and its gateway keeps running as it is.`}</div>
                  <div className={actsClass}>
                    <Button disabled={busy} onClick={on.revoke} size="sm" type="button" variant="outline">Yes, revoke</Button>
                    <Button onClick={() => on.ask(undefined)} size="sm" type="button" variant="outline">No</Button>
                  </div>
                </div>
              ) : null}
              <div className="flex min-w-0 items-center gap-2">
                <Input
                  aria-label="Supervisor name"
                  className="min-w-0 flex-1"
                  disabled={adding}
                  onChange={(event) => setName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" || !name.trim() || adding) return;
                    event.preventDefault();
                    add();
                  }}
                  placeholder="edge-1"
                  value={name}
                />
                <Button disabled={adding || !name.trim()} onClick={add} size="sm" type="button" variant="outline">Add supervisor</Button>
              </div>
              <AppsGatewayEventRows events={supervisors.events} />
            </>
          );
        }}
      </AppsGatewayLoadBody>
      {error ? <ErrorBox message={error} /> : null}
    </div>
  );
}

// The rows come from the Config panel's read, which polls, fast while a version is the candidate. `onChanged` asks it to read again.
export function AppsGatewaySupervisorsPanel({ adminHandle, gateway, load, onChanged, readError }: {
  adminHandle: string | undefined;
  gateway: ManagedAppsGateway;
  load: AppsGatewayLoad<AppsGatewayRemoteConfigLoaded>;
  onChanged: () => void;
  readError: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [added, setAdded] = useState<AppsGatewaySupervisorAdded | undefined>();
  const [revoking, setRevoking] = useState<string | undefined>();
  const [copied, setCopied] = useState<boolean | undefined>();
  const request = { ...(adminHandle ? { adminHandle } : {}), gatewayId: gateway.id };

  async function act(run: (api: NonNullable<Window["llmr"]>) => Promise<void>) {
    const api = window.llmr;
    if (!api || busy) return;
    setBusy(true);
    setError("");
    try {
      await run(api);
    } catch (caught) {
      setError(formatAppError(caught));
    } finally {
      setBusy(false);
      onChanged();
    }
  }

  const on: SupervisorHandlers = {
    add: async (name) => {
      let done = false;
      await act(async (api) => {
        setCopied(undefined);
        setAdded(await api.addAppsGatewaySupervisor({ ...request, name }));
        done = true;
      });
      return done;
    },
    ask: setRevoking,
    copy: (text) => void copyTextToClipboard(text).then(setCopied, () => setCopied(false)),
    dismiss: () => setAdded(undefined),
    revoke: () => {
      const name = revoking;
      setRevoking(undefined);
      if (name) void act((api) => api.revokeAppsGatewaySupervisor({ ...request, name }));
    }
  };

  return <SupervisorsSection added={added} busy={busy} copied={copied} error={error} load={load} on={on} readError={readError} revoking={revoking} />;
}
