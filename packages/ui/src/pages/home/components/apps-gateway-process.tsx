import type { AppsGatewayEvent, AppsGatewayRemoval, ManagedAppsGateway } from "@llmr/core/contracts/app";
import type { AppsGatewayLoad } from "../shared/apps-gateway-admin";
import {
  appsGatewayActorLabel, appsGatewayEventWords, appsGatewayOnQuitChoice, type AppsGatewayOnQuitChoice, appsGatewayProcessLines, type AppsGatewayProcessLoaded, appsGatewayRemoveLines,
  appsGatewayProcessUpdate, appsGatewayRestartsLine, loadAppsGatewayProcess, removeOwnedAppsGateway, runAppsGatewayProcessAct, setAppsGatewayOnQuit
} from "../shared/apps-gateway-process";
import { Button, Field, LoaderCircle, Play, Power, Select, Trash2, useEffect, useRef, useState } from "../shared/index";
import { AppsGatewayLoadBody, AppsGatewayMuted, ErrorBox, SectionTitle } from "./apps-gateway-parts";

const onQuitOptions: Array<{ label: string; value: AppsGatewayOnQuitChoice }> = [
  { label: "Follow LLM Router: stop with the desktop app, keep running under a server", value: "follow" },
  { label: "Always stop", value: "stop" },
  { label: "Always keep running", value: "leave" }
];
export const rowListClass = "divide-y divide-border/60 rounded-lg border border-border";
export const rowClass = "flex min-w-0 items-center gap-3 px-3 py-2";

export function AppsGatewayEventRows({ events }: { events: AppsGatewayEvent[] }) {
  return events.length === 0 ? <AppsGatewayMuted>No events yet.</AppsGatewayMuted> : (
    <div className={rowListClass}>
      {events.map((event, index) => (
        <div className={rowClass} key={`${event.at}-${index}`}>
          <div className="min-w-0 flex-1">
            <div className="break-words"><span className="font-semibold">{appsGatewayActorLabel(event.actor)}</span> {appsGatewayEventWords(event)}</div>
            <div className="break-words text-muted-foreground">{`${new Date(event.at).toLocaleString()} · ${event.outcome}`}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function ProcessSection({ busy, confirmingRemove, error, gateway, load, onAct, onConfirmRemove, onQuitChange, onRemove, providerNames }: {
  busy: boolean;
  confirmingRemove: boolean;
  error: string;
  gateway: ManagedAppsGateway;
  load: AppsGatewayLoad<AppsGatewayProcessLoaded>;
  onAct: (act: "start" | "stop") => void;
  onConfirmRemove: (confirming: boolean) => void;
  onQuitChange: (choice: AppsGatewayOnQuitChoice) => void;
  onRemove: () => void;
  providerNames: string[];
}) {
  const process = load.state === "loaded" ? load.result.view.process : undefined;
  const actsOffered = process !== undefined && process.state !== "owned-elsewhere" && process.state !== "unsupported";
  return (
    <div className="space-y-2 text-[12px]">
      <SectionTitle>Process</SectionTitle>
      <AppsGatewayLoadBody load={load}>
        {({ platform, view }) => {
          const restarts = appsGatewayRestartsLine(view.process);
          return (
            <>
              {appsGatewayProcessLines(view.process, view.events).map((line) => <div className="break-words" key={line}>{line}</div>)}
              {restarts ? <AppsGatewayMuted>{restarts}</AppsGatewayMuted> : null}
              {view.loopbackAllowed ? <AppsGatewayMuted>LLM Router turns off the gateway's loopback guard, because its sign-in provider or LLM Router, its upstream, is on this machine.</AppsGatewayMuted> : null}
              {platform === "darwin" ? <AppsGatewayMuted>Anthropic supports the gateway on macOS for development only.</AppsGatewayMuted> : null}
              {actsOffered ? (
                <div className="flex items-center gap-2">
                  <Button disabled={busy} onClick={() => onAct("start")} size="sm" type="button" variant="outline">
                    {busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                    Start
                  </Button>
                  <Button disabled={busy} onClick={() => onAct("stop")} size="sm" type="button" variant="outline">
                    <Power className="h-3.5 w-3.5" />
                    Stop
                  </Button>
                </div>
              ) : null}
              {view.tailWithheld ? <AppsGatewayMuted>The log is not shown, because a secret to hide in it could not be read.</AppsGatewayMuted> : view.tail.length === 0 ? <AppsGatewayMuted>No messages of its own in the log.</AppsGatewayMuted> : (
                <pre aria-label="Gateway log" className="max-h-60 overflow-auto rounded-lg border border-border bg-muted/30 p-2 font-mono text-[11px]" role="region" tabIndex={0}>{view.tail.join("\n")}</pre>
              )}
              <AppsGatewayEventRows events={view.events} />
            </>
          );
        }}
      </AppsGatewayLoadBody>
      <Field label="When LLM Router quits">
        <Select
          aria-label="When LLM Router quits"
          disabled={busy}
          onValueChange={(value) => onQuitChange(value as AppsGatewayOnQuitChoice)}
          options={onQuitOptions}
          value={appsGatewayOnQuitChoice(gateway)}
        />
      </Field>
      {confirmingRemove ? (
        <div className="space-y-2 rounded-lg border border-border bg-background p-3">
          {appsGatewayRemoveLines(providerNames).map((line) => <div className="break-words" key={line}>{line}</div>)}
          <div className="flex items-center gap-2">
            <span>Remove this gateway?</span>
            <Button disabled={busy} onClick={onRemove} size="sm" type="button" variant="outline">Yes, remove</Button>
            <Button onClick={() => onConfirmRemove(false)} size="sm" type="button" variant="outline">No, keep it</Button>
          </div>
        </div>
      ) : (
        <Button disabled={busy || process?.state === "owned-elsewhere"} onClick={() => onConfirmRemove(true)} size="sm" type="button" variant="outline">
          <Trash2 className="h-3.5 w-3.5" />
          Remove
        </Button>
      )}
      {error ? <ErrorBox message={error} /> : null}
    </div>
  );
}

export function AppsGatewayProcessPanel({ adminHandle, gateway, onActed, onWrite, providerNames, reads }: {
  adminHandle: string | undefined;
  gateway: ManagedAppsGateway;
  onActed: () => void;
  onWrite: (write: () => Promise<ManagedAppsGateway[] | AppsGatewayRemoval>) => Promise<string | undefined>;
  providerNames: string[];
  reads: number;
}) {
  const [load, setLoad] = useState<AppsGatewayLoad<AppsGatewayProcessLoaded>>({ state: "loading" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const readRequest = useRef(0);
  // Two clicks in one frame both see the same `busy`, so the act in flight is held here.
  const acting = useRef(false);
  const request = { adminHandle, gatewayId: gateway.id };

  async function read(next: () => Promise<{ error?: string; load: AppsGatewayLoad<AppsGatewayProcessLoaded> }>, act: boolean) {
    const started = ++readRequest.current;
    const update = appsGatewayProcessUpdate(await next(), { act, latest: started === readRequest.current });
    if (update.load) setLoad(update.load);
    if (update.error !== undefined) setError(update.error);
  }

  useEffect(() => {
    const api = window.llmr;
    if (!api) return;
    setConfirmingRemove(false);
    setError("");
    setLoad({ state: "loading" });
    void read(async () => ({ load: await loadAppsGatewayProcess(api, gateway.id) }), false);
  }, [gateway.id, reads]);

  async function act(which: "start" | "stop") {
    const api = window.llmr;
    if (!api || busy || acting.current) return;
    acting.current = true;
    setBusy(true);
    await read(() => runAppsGatewayProcessAct(api, which, request), true);
    acting.current = false;
    setBusy(false);
    onActed();
  }

  async function write(run: () => Promise<string | undefined>) {
    setBusy(true);
    const failure = await run();
    setBusy(false);
    setError(failure ?? "");
  }

  return (
    <ProcessSection
      busy={busy}
      confirmingRemove={confirmingRemove}
      error={error}
      gateway={gateway}
      load={load}
      onAct={(which) => void act(which)}
      onConfirmRemove={setConfirmingRemove}
      onQuitChange={(choice) => {
        const api = window.llmr;
        if (api) void write(() => setAppsGatewayOnQuit(onWrite, api, gateway.id, choice));
      }}
      onRemove={() => {
        const api = window.llmr;
        setConfirmingRemove(false);
        if (api) void write(() => removeOwnedAppsGateway(onWrite, api, request));
      }}
      providerNames={providerNames}
    />
  );
}
