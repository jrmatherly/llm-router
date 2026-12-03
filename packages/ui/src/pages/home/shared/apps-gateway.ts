import type { AppsGatewayAdmin, AppsGatewayIdentity, AppsGatewayStatus, ManagedAppsGateway } from "@llmr/core/contracts/app";
import { formatAppError } from "./i18n";

export type AppsGatewayApi = Pick<
  NonNullable<Window["llmr"]>,
  "addAppsGateway" | "getAppInfo" | "getAppsGatewayIdentity" | "getAppsGatewayStatus" | "removeAppsGateway" | "signOutAppsGateway"
>;

export type AppsGatewayViewState =
  | { state: "loading" }
  | { identity?: AppsGatewayIdentity; identityError?: string; signInEnded: boolean; state: "loaded"; status: AppsGatewayStatus; url: string; web: boolean };

export function appsGatewayViewWhileReading(current: AppsGatewayViewState, url: string): AppsGatewayViewState {
  return current.state === "loaded" && current.url === url ? current : { state: "loading" };
}

// A view whose identity read failed still reloads the sections, so re-reading for it again would repeat without end.
export function appsGatewayRereadSettled(view: AppsGatewayViewState): boolean {
  return view.state === "loaded" && (view.identity !== undefined || view.identityError !== undefined);
}

export function appsGatewayAdminHandleKey(url: string): string {
  return `llmr.appsGatewayAdminHandle:${url}`;
}

export function readAppsGatewayAdminHandle(storage: Pick<Storage, "getItem"> | undefined, url: string): string | undefined {
  try {
    return storage?.getItem(appsGatewayAdminHandleKey(url)) || undefined;
  } catch {
    return undefined;
  }
}

export function writeAppsGatewayAdminHandle(storage: Pick<Storage, "removeItem" | "setItem"> | undefined, url: string, handle: string | undefined): void {
  try {
    if (handle) storage?.setItem(appsGatewayAdminHandleKey(url), handle);
    else storage?.removeItem(appsGatewayAdminHandleKey(url));
  } catch {
    // A browser that refuses storage keeps no handle, so the next load reads as signed out.
  }
}

export async function loadAppsGatewayView(
  api: AppsGatewayApi,
  storage: Pick<Storage, "getItem" | "removeItem" | "setItem"> | undefined,
  url: string
): Promise<AppsGatewayViewState> {
  const web = !(await api.getAppInfo()).desktop;
  const status = await api.getAppsGatewayStatus({ url });
  if (status.state !== "ready") return { signInEnded: false, state: "loaded", status, url, web };
  const adminHandle = web ? readAppsGatewayAdminHandle(storage, url) : undefined;
  let identity: AppsGatewayIdentity;
  try {
    identity = await api.getAppsGatewayIdentity({ adminHandle, url });
  } catch (error) {
    return { identityError: formatAppError(error), signInEnded: false, state: "loaded", status, url, web };
  }
  const handleForgotten = Boolean(adminHandle) && identity.state === "signed-out";
  if (handleForgotten) writeAppsGatewayAdminHandle(storage, url, undefined);
  const rejected = identity.state === "signed-out" && identity.rejected === true;
  return { identity, signInEnded: handleForgotten || rejected, state: "loaded", status, url, web };
}

export function appsGatewayDraftError(gateways: ManagedAppsGateway[], draft: { name: string; url: string }): string | undefined {
  if (!draft.name.trim()) return "A gateway needs a name.";
  const url = draft.url.trim().replace(/\/$/, "");
  if (!url) return "A gateway needs an address.";
  if (gateways.some((gateway) => gateway.url === url)) return "A gateway at this address is already listed.";
  return undefined;
}

export function appsGatewayBadge(status: AppsGatewayStatus | undefined): "Checking" | "Crashed" | "Not ready" | "Ready" | "Starting" | "Stopped" | "Unreachable" {
  if (!status) return "Checking";
  return ({ crashed: "Crashed", "not-ready": "Not ready", ready: "Ready", starting: "Starting", stopped: "Stopped", unreachable: "Unreachable" } as const)[status.state];
}

export function appsGatewayAdminLine(admin: AppsGatewayAdmin): string {
  return {
    "no": "Admin: no",
    "no-admin-api": "This gateway has no admin API.",
    "unknown": "LLM Router could not tell whether you are an admin.",
    "yes": "Admin: yes"
  }[admin];
}
