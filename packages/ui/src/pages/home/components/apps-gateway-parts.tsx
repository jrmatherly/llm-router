import { appsGatewayUnavailableLine, appsGatewayViaLine, type AppsGatewayLoad, type AppsGatewaySection, formatCents } from "../shared/apps-gateway-admin";
import { CircleAlert, LoaderCircle, type ReactNode } from "../shared/index";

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

export function AppsGatewayMuted({ children }: { children: ReactNode }) {
  return <div className="break-words text-muted-foreground">{children}</div>;
}

export function AppsGatewayLoadBody<R>({ children, load }: { children: (result: R) => ReactNode; load: AppsGatewayLoad<R> }) {
  if (load.state === "loading") return <LoaderCircle aria-label="Loading" className="h-3.5 w-3.5 animate-spin text-muted-foreground" />;
  if (load.state === "failed") return <ErrorBox message={load.error} />;
  return <>{children(load.result)}</>;
}

export function AppsGatewayAdminBody<T>({ children, section, who }: { children: (value: T) => ReactNode; section: AppsGatewaySection<T>; who: string | undefined }) {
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

export function AppsGatewaySpent({ capCents, spentCents }: { capCents: number | null; spentCents: number }) {
  return capCents === null ? <>{formatCents(spentCents)} <span className="text-muted-foreground">No limit</span></> : `${formatCents(spentCents)} of ${formatCents(capCents)}`;
}
