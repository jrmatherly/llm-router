import type { AppsGatewayActivity, AppsGatewayActivityEvent, AppsGatewayActivityKind, AppsGatewayActivityValue } from "@llmr/core/contracts/app";
import { type AppsGatewayLoad, appsGatewayScopeLabel, formatCents, loadAppsGatewaySection } from "./apps-gateway-admin";

export type AppsGatewayActivityApi = Pick<NonNullable<Window["llmr"]>, "getAppsGatewayActivity">;
export type AppsGatewayActivityLine = { what: string; who?: string };

type Fields = AppsGatewayActivityEvent["fields"];

const idFields = new Set(["request_id", "upstream_request_id", "upstream_cloud_request_id"]);

function text(fields: Fields, key: string): string | undefined {
  const value = fields[key];
  return value === undefined || value === null || value === "" ? undefined : String(value);
}

function cents(value: AppsGatewayActivityValue | undefined): string | undefined {
  return typeof value === "string" && /^\d+$/.test(value) ? formatCents(Number(value)) : undefined;
}

function scope(fields: Fields): string | undefined {
  const id = text(fields, "scope_id");
  if (fields.scope_type === "organization") return appsGatewayScopeLabel({ type: "organization" });
  if (fields.scope_type === "rbac_group" && id) return appsGatewayScopeLabel({ groupId: id, type: "group" });
  if (fields.scope_type === "user" && id) return appsGatewayScopeLabel({ type: "user", userId: id });
  return undefined;
}

// A part that is missing drops the whole line, so the event falls back to its name and fields.
function line(...parts: Array<string | undefined>): string | undefined {
  return parts.some((part) => part === undefined) ? undefined : parts.join("");
}

const words = {
  "access.denied": (f) => line("Refused ", text(f, "client_ip"), ": ", text(f, "reason")),
  "admin.denied": (f) => line("Refused ", text(f, "method"), " ", text(f, "path"), " from ", text(f, "client_ip"), ": ", text(f, "reason")),
  "admin.limit.delete": (f) => line("Removed the ", text(f, "period"), " cap for ", scope(f)),
  "admin.limit.upsert": (f) => line("Set the ", text(f, "period"), " cap for ", scope(f), " to ", f.amount === null ? formatCents(null) : cents(f.amount)),
  "auth.denied": (f) => line("Refused ", text(f, "path"), " from ", text(f, "client_ip"), ": ", text(f, "reason")),
  "config.load": (f) => line("Started with the config at ", text(f, "path")),
  "device.authorize": (f) => (f.result === "success" ? line("A sign-in was started from ", text(f, "client_ip")) : undefined),
  "device.callback": (f) => line("A sign-in from ", text(f, "client_ip"), " could not finish: ", text(f, "result")),
  "device.deny": () => "A sign-in was denied",
  "device.verify": (f) => (f.result === "redirect"
    ? line("The sign-in page was opened from ", text(f, "client_ip"))
    : line("A sign-in code from ", text(f, "client_ip"), " was refused: ", text(f, "result"))),
  inference: (f) => line(text(f, "model"), text(f, "upstream") ? ` through ${text(f, "upstream")}` : "", ", ", text(f, "status"), " in ", text(f, "ms"), " ms"),
  "session.mint": (f) => (f.result === "success" ? line("Signed in from ", text(f, "client_ip")) : undefined),
  "session.refresh": (f) => (f.result === "success" ? "Renewed the sign-in" : line("A sign-in could not be renewed: ", text(f, "err"))),
  "spend.blocked": (f) => line(
    "Blocked by the ", text(f, "period"), " cap for ", f.source === "organization" ? "Everyone" : text(f, "source"), ", ", cents(f.cap_cents), ": ", text(f, "cause")
  ),
  "spend.metered": (f) => line(text(f, "model"), ": ", text(f, "input_tokens"), " tokens in, ", text(f, "output_tokens"), " out, ", text(f, "cents"), " cents")
} satisfies Record<string, (fields: Fields) => string | undefined>;

type WordedEvent = keyof typeof words;

const whoFields: Partial<Record<WordedEvent, string>> = {
  "admin.limit.delete": "actor",
  "admin.limit.upsert": "actor",
  inference: "email",
  "session.mint": "email",
  "session.refresh": "email",
  "spend.blocked": "sub",
  "spend.metered": "sub"
};

// The name comes from the gateway, so a name such as "constructor" must not reach the object's prototype.
function isWordedEvent(evt: string): evt is WordedEvent {
  return Object.hasOwn(words, evt);
}

function who(fields: Fields, key: string | undefined): string | undefined {
  const value = key ? text(fields, key) : undefined;
  if (key !== "actor" || !value) return value;
  if (value.startsWith("admin-key:")) return `Admin key ${value.slice("admin-key:".length)}`;
  return value.startsWith("oidc:") ? value.slice("oidc:".length) : value;
}

export function appsGatewayActivityLine({ evt, fields }: AppsGatewayActivityEvent): AppsGatewayActivityLine {
  if (isWordedEvent(evt)) {
    const what = words[evt](fields);
    if (what !== undefined) {
      const person = evt === "session.refresh" && fields.result !== "success" ? undefined : who(fields, whoFields[evt]);
      return person ? { what, who: person } : { what };
    }
  }
  const whoKey = ["email", "sub", "actor"].find((key) => text(fields, key) !== undefined);
  const shown = Object.keys(fields).filter((key) => key !== whoKey && !idFields.has(key) && text(fields, key) !== undefined).map((key) => `${key} ${text(fields, key)}`);
  const person = who(fields, whoKey);
  return { what: [evt, ...shown].join(", "), ...(person ? { who: person } : {}) };
}

export async function loadAppsGatewayActivity(
  api: AppsGatewayActivityApi,
  gatewayId: string,
  kind: AppsGatewayActivityKind | undefined
): Promise<AppsGatewayLoad<AppsGatewayActivity>> {
  return loadAppsGatewaySection(() => api.getAppsGatewayActivity(kind ? { gatewayId, kind } : { gatewayId }));
}

export function appsGatewayActivityTime(at: string): string {
  const date = new Date(at);
  return Number.isNaN(date.getTime()) ? at : date.toLocaleString();
}
