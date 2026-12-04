import type { AppsGatewayActivity, AppsGatewayActivityKind, ManagedAppsGateway } from "@llmr/core/contracts/app";
import { appsGatewayActivityLine, loadAppsGatewayActivity } from "../shared/apps-gateway-activity";
import type { AppsGatewayLoad } from "../shared/apps-gateway-admin";
import { cn, Select, useEffect, useRef, useState } from "../shared/index";
import { AppsGatewayLoadBody, AppsGatewayMuted, SectionTitle } from "./apps-gateway-parts";
import { rowClass, rowListClass } from "./apps-gateway-process";

const showOptions: Array<{ label: string; value: AppsGatewayActivityKind | "all" }> = [
  { label: "All", value: "all" },
  { label: "Sign-ins", value: "sign-in" },
  { label: "Requests", value: "request" },
  { label: "Refused", value: "refused" },
  { label: "Cap changes", value: "caps" }
];

export function ActivitySection({ kind, load, onKindChange }: {
  kind: AppsGatewayActivityKind | undefined;
  load: AppsGatewayLoad<AppsGatewayActivity>;
  onKindChange: (kind: AppsGatewayActivityKind | undefined) => void;
}) {
  return (
    <div className="space-y-2 text-[12px]">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1"><SectionTitle>Activity</SectionTitle></div>
        <Select
          aria-label="Show"
          className="h-7 w-[130px] text-[12px]"
          onValueChange={(value) => onKindChange(value === "all" ? undefined : value as AppsGatewayActivityKind)}
          options={showOptions}
          value={kind ?? "all"}
        />
      </div>
      <AppsGatewayLoadBody load={load}>
        {({ events, oldestAt, withheld }) => withheld ? <AppsGatewayMuted>Activity is not shown, because a secret to hide in it could not be read.</AppsGatewayMuted> : (
          <>
            {events.length === 0 ? <AppsGatewayMuted>{kind ? "Nothing of this kind in the log." : "The gateway has recorded nothing yet."}</AppsGatewayMuted> : (
              <div aria-label="Gateway activity" className={cn(rowListClass, "max-h-80 overflow-auto")} role="region" tabIndex={0}>
                {events.map((event, index) => {
                  const { what, who } = appsGatewayActivityLine(event);
                  return (
                    <div className={rowClass} key={`${event.at}-${index}`}>
                      <div className="min-w-0 flex-1">
                        <div className="break-words">{who ? <><span className="font-semibold">{who}</span> </> : null}{what}</div>
                        <div className="break-words text-muted-foreground">{new Date(event.at).toLocaleString()}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {oldestAt ? <AppsGatewayMuted>{`The log reaches back to ${new Date(oldestAt).toLocaleString()}.`}</AppsGatewayMuted> : null}
          </>
        )}
      </AppsGatewayLoadBody>
    </div>
  );
}

export function AppsGatewayActivityPanel({ gateway, reads }: { gateway: ManagedAppsGateway; reads: number }) {
  const [choice, setChoice] = useState<{ gatewayId: string; kind?: AppsGatewayActivityKind }>({ gatewayId: gateway.id });
  const [load, setLoad] = useState<AppsGatewayLoad<AppsGatewayActivity>>({ state: "loading" });
  const readRequest = useRef(0);
  // Another gateway goes back to All without a second read.
  const kind = choice.gatewayId === gateway.id ? choice.kind : undefined;

  useEffect(() => {
    const api = window.llmr;
    if (!api) return;
    const started = ++readRequest.current;
    setLoad({ state: "loading" });
    void loadAppsGatewayActivity(api, gateway.id, kind).then((next) => {
      if (started === readRequest.current) setLoad(next);
    });
  }, [gateway.id, reads, kind]);

  return <ActivitySection kind={kind} load={load} onKindChange={(next) => setChoice({ gatewayId: gateway.id, kind: next })} />;
}
