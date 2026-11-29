import assert from "node:assert/strict";
import test from "node:test";
import { appConfigFixture } from "../fixtures/index.ts";

test("the web bridge asks the management server for the diagnostics of the config it is handed", async (t) => {
  const sent: unknown[] = [];
  const sessionStorage = { getItem: () => "token", removeItem: () => undefined, setItem: () => undefined };
  Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { hash: "", pathname: "/", search: "" }, sessionStorage } });
  t.after(() => { Reflect.deleteProperty(globalThis, "window"); });
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)));
    return Response.json({ ok: true, value: [] });
  });
  await import("@llmr/ui/web-client-bridge.ts");
  const config = appConfigFixture();
  assert.deepEqual(await window.llmr?.routeDiagnostics(config), []);
  assert.deepEqual(sent, [JSON.parse(JSON.stringify({ args: [config], method: "routeDiagnostics" }))]);
});
