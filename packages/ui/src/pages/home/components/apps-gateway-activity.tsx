import { type AppsGatewayActivity, type AppsGatewayActivityKind, appsGatewayActivityKinds, type ManagedAppsGateway } from "@llmr/core/contracts/app";
import { appsGatewayActivityLine, appsGatewayActivityTime, loadAppsGatewayActivity } from "../shared/apps-gateway-activity";
import type { AppsGatewayLoad } from "../shared/apps-gateway-admin";
import { cn, Field, Select, useEffect, useRef, useState } from "../shared/index";
import { AppsGatewayLoadBody, AppsGatewayMuted, SectionTitle } from "./apps-gateway-parts";
import { rowClass, rowListClass } from "./apps-gateway-process";

const kindLabels = {
  "sign-in": "Sign-ins",
  request: "Requests",
  refused: "Refused",
  caps: "Cap changes"
} satisfies Record<AppsGatewayActivityKind, string>;

const showOptions: Array<{ label: string; value: AppsGatewayActivityKind | "all" }> = [
  { label: "All", value: "all" },
  ...appsGatewayActivityKinds.map((value) => ({ label: kindLabels[value], value }))
];

export function ActivitySection({ kind, load, onKindChange }: {
  kind: AppsGatewayActivityKind | undefined;
  load: AppsGatewayLoad<AppsGatewayActivity>;
  onKindChange: (kind: AppsGatewayActivityKind | undefined) => void;
}) {
  return (
    <div className="space-y-2 text-[12px]">
      <SectionTitle>Activity</SectionTitle>
      <Field className="w-[130px]" label="Show">
        <Select
          aria-label="Show"
          className="h-7 text-[12px]"
          onValueChange={(value) => onKindChange(value === "all" ? undefined : value as AppsGatewayActivityKind)}
          options={showOptions}
          value={kind ?? "all"}
        />
      </Field>
      <AppsGatewayLoadBody load={load}>
        {({ events, more, oldestAt, withheld }) => withheld ? <AppsGatewayMuted>Activity is not shown, because a secret to hide in it could not be read.</AppsGatewayMuted> : (
          <>
            {events.length === 0 ? <AppsGatewayMuted>{kind ? "Nothing of this kind in the log." : "The gateway has recorded nothing yet."}</AppsGatewayMuted> : (
              <div aria-label="Gateway activity" className={cn(rowListClass, "max-h-80 overflow-auto")} role="region" tabIndex={0}>
                {events.map((event, index) => {
                  const { what, who } = appsGatewayActivityLine(event);
                  return (
                    <div className={rowClass} key={`${event.at}-${index}`}>
                      <div className="min-w-0 flex-1">
                        <div className="break-words">{who ? <><span className="font-semibold">{who}</span> </> : null}{what}</div>
                        <div className="break-words text-muted-foreground">{appsGatewayActivityTime(event.at)}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {more ? <AppsGatewayMuted>{`Only the newest ${events.length} are shown.`}</AppsGatewayMuted> : null}
            {oldestAt ? <AppsGatewayMuted>{`The log reaches back to ${appsGatewayActivityTime(oldestAt)}.`}</AppsGatewayMuted> : null}
          </>
        )}
      </AppsGatewayLoadBody>
    </div>
  );
}

export function AppsGatewayActivityPanel({ gateway, reads }: { gateway: ManagedAppsGateway; reads: number }) {
  const [kind, setKind] = useState<AppsGatewayActivityKind | undefined>();
  const [load, setLoad] = useState<AppsGatewayLoad<AppsGatewayActivity>>({ state: "loading" });
  const readRequest = useRef(0);

  useEffect(() => {
    const api = window.llmr;
    if (!api) return;
    const started = ++readRequest.current;
    setLoad({ state: "loading" });
    void loadAppsGatewayActivity(api, gateway.id, kind).then((next) => {
      if (started === readRequest.current) setLoad(next);
    });
  }, [gateway.id, reads, kind]);

  return <ActivitySection kind={kind} load={load} onKindChange={setKind} />;
}
