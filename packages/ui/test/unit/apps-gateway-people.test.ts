import assert from "node:assert/strict";
import test from "node:test";
import type { AppsGatewayPeople, AppsGatewayPerson } from "@llmr/core/contracts/app.ts";
import { appsGatewayPeopleNote, appsGatewayPersonUsageLine } from "@llmr/ui/pages/home/shared/apps-gateway-people.ts";

const people: AppsGatewayPeople = { identitySeen: true, more: false, period: "monthly", rows: [], since: "2026-12-01T00:00:00.000Z" };
const person: AppsGatewayPerson = { capCents: null, groups: [], spentCents: 0, userId: "sub-1" };
const noIdentity = "LLM Router has recorded no gateway user in this period. It records one only for a request made with a key marked as a trusted forwarder, which is how a gateway that forwards to this LLM Router is set up.";
const cut = "Showing the 1,000 people with the highest spend.";

test("the people note says why there is no usage, that the list was cut, both, or nothing", () => {
  assert.equal(appsGatewayPeopleNote({ ...people, identitySeen: false }), noIdentity);
  assert.equal(appsGatewayPeopleNote({ ...people, more: true }), cut);
  assert.equal(appsGatewayPeopleNote({ ...people, identitySeen: false, more: true }), `${noIdentity} ${cut}`);
  assert.equal(appsGatewayPeopleNote(people), undefined);
});

test("a person's usage line gives requests, tokens, cost, models and providers, and a person with no usage says so", () => {
  assert.equal(
    appsGatewayPersonUsageLine({ ...person, usage: { costUsd: 0.5, models: ["a", "b"], providers: ["p"], requests: 3, totalTokens: 1234, unpricedRequests: 0 } }),
    "3 requests, 1,234 tokens, $0.50, a and b, through p"
  );
  assert.equal(appsGatewayPersonUsageLine(person), "No requests through LLM Router");
});

test("one request and one token are counted in the singular", () => {
  assert.equal(
    appsGatewayPersonUsageLine({ ...person, usage: { costUsd: 0, models: ["a"], providers: ["p", "q"], requests: 1, totalTokens: 1, unpricedRequests: 0 } }),
    "1 request, 1 token, $0.00, a, through p and q"
  );
});

test("a usage line with no models or providers leaves them out, and zero is counted in the plural", () => {
  assert.equal(
    appsGatewayPersonUsageLine({ ...person, usage: { costUsd: 0, models: [], providers: [], requests: 2, totalTokens: 0, unpricedRequests: 0 } }),
    "2 requests, 0 tokens, $0.00"
  );
});

test("a usage line says how many requests have no price, after the cost", () => {
  assert.equal(
    appsGatewayPersonUsageLine({ ...person, usage: { costUsd: 0.5, models: ["a"], providers: ["p"], requests: 3, totalTokens: 90, unpricedRequests: 2 } }),
    "3 requests, 90 tokens, $0.50, 2 requests without a price, a, through p"
  );
  assert.equal(
    appsGatewayPersonUsageLine({ ...person, usage: { costUsd: 0, models: [], providers: [], requests: 1, totalTokens: 9, unpricedRequests: 1 } }),
    "1 request, 9 tokens, $0.00, 1 request without a price"
  );
});
