import { isLoopbackHostname } from "@llmr/core/net/loopback";

// A deployment fact, read from the process's environment only: nothing stores it, so no RPC or document can widen it.
export const appsGatewayHttpHostsVariable = "LLMR_APPS_GATEWAY_HTTP_HOSTS";

const label = /^[a-z0-9-]{1,63}$/;

export type AppsGatewayHttpHosts = { accepted: string[]; ignored: { entry: string; reason: string }[] };

export function parseAppsGatewayHttpHosts(value: string | undefined): AppsGatewayHttpHosts {
  const accepted: string[] = [];
  const ignored: AppsGatewayHttpHosts["ignored"] = [];
  for (const part of (value ?? "").split(",")) {
    const entry = part.trim().toLowerCase();
    if (!entry) continue;
    // A URL reads an all-digit label such as 123 as an IPv4 address, so it would never match one.
    if (label.test(entry) && new URL(`http://${entry}`).hostname === entry) {
      if (!accepted.includes(entry)) accepted.push(entry);
    } else {
      ignored.push({ entry, reason: "only one name of a private network is accepted: 1 to 63 of a to z, 0 to 9 and -, with no dot, port or address" });
    }
  }
  return { accepted, ignored };
}

// Callers pass a parsed URL's hostname, never a part of the text, so user info or a fragment cannot pose as the host.
export function isListedHttpHost(hostname: string, env: NodeJS.ProcessEnv = process.env): boolean {
  return parseAppsGatewayHttpHosts(env[appsGatewayHttpHostsVariable]).accepted.includes(hostname.toLowerCase());
}

// The warning a start prints, or nothing while the variable lists nothing. `use` says what this process takes a listed
// host as, and what then crosses.
export function appsGatewayHttpHostsWarning(use: string, env: NodeJS.ProcessEnv = process.env): string | undefined {
  const { accepted, ignored } = parseAppsGatewayHttpHosts(env[appsGatewayHttpHostsVariable]);
  const parts = [
    ...(accepted.length ? [`${appsGatewayHttpHostsVariable} accepts ${accepted.join(", ")} in plain http ${use} A name is not a network: list only names of a private network you trust.`] : []),
    ...ignored.map(({ entry, reason }) => `${appsGatewayHttpHostsVariable} does not accept ${JSON.stringify(entry)}: ${reason}.`)
  ];
  return parts.length ? `Warning: ${parts.join(" ")}` : undefined;
}

// The host of a plain-http URL that the variable could list and does not, or nothing.
export function unlistedHttpHost(url: URL, env: NodeJS.ProcessEnv = process.env): string | undefined {
  const { hostname, protocol } = url;
  if (protocol !== "http:" || !label.test(hostname) || isLoopbackHostname(hostname) || isListedHttpHost(hostname, env)) return undefined;
  return hostname;
}
