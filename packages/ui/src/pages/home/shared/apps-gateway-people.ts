import type { AppsGatewayPeople, AppsGatewayPerson } from "@llmr/core/contracts/app";
import { formatUsd } from "./apps-gateway-admin";

const list = new Intl.ListFormat("en", { type: "conjunction" });

function count(n: number, noun: string): string {
  return `${n.toLocaleString("en-US")} ${noun}${n === 1 ? "" : "s"}`;
}

export function appsGatewayPeopleNote(people: AppsGatewayPeople): string | undefined {
  const lines = [
    people.identitySeen ? "" : "LLM Router has recorded no gateway user in this period. It records one only for a request made with a key marked as a trusted forwarder, which is how a gateway that forwards to this LLM Router is set up.",
    people.more ? "Showing the 1,000 people with the highest spend." : ""
  ].filter(Boolean);
  return lines.length ? lines.join(" ") : undefined;
}

export function appsGatewayPersonUsageLine(person: AppsGatewayPerson): string {
  const usage = person.usage;
  if (!usage) return "No requests through LLM Router";
  return [
    count(usage.requests, "request"),
    count(usage.totalTokens, "token"),
    formatUsd(usage.costUsd),
    ...(usage.unpricedRequests ? [`${count(usage.unpricedRequests, "request")} without a price`] : []),
    ...(usage.models.length ? [list.format(usage.models)] : []),
    ...(usage.providers.length ? [`through ${list.format(usage.providers)}`] : [])
  ].join(", ");
}
