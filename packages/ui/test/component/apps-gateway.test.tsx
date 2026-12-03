import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { AppInfo, AppsGatewayIdentity, AppsGatewayStatus } from "@llmr/core/contracts/app.ts";
import type { ClaudeAppsGatewayLoginStartResult } from "@llmr/core/contracts/app.ts";
import { AppsGatewayStatusSection, AppsGatewayView, SignedIn } from "@llmr/ui/pages/home/components/apps-gateway.tsx";
import {
  appsGatewayAdminHandleKey,
  appsGatewayAdminLine,
  appsGatewayBadge,
  appsGatewayDraftError,
  appsGatewayRereadSettled,
  appsGatewayViewWhileReading,
  loadAppsGatewayView,
  readAppsGatewayAdminHandle,
  writeAppsGatewayAdminHandle,
  type AppsGatewayApi
} from "@llmr/ui/pages/home/shared/apps-gateway.ts";
import { appConfigFixture } from "../fixtures/index.ts";

const gatewayUrl = "http://127.0.0.1:18080";
const ready: AppsGatewayStatus = { protocolVersion: 1, signIn: true, state: "ready", version: "2.1.332" };
const signedIn: AppsGatewayIdentity = { admin: "yes", canRefresh: true, expiresAt: 1, groups: [], state: "signed-in" };

function fakeApi({ calls, desktop, identity = signedIn, status = ready }: {
  calls: string[];
  desktop: boolean;
  identity?: AppsGatewayIdentity;
  status?: AppsGatewayStatus;
}): AppsGatewayApi {
  return {
    addAppsGateway: async () => [],
    getAppInfo: async () => {
      calls.push("info");
      return { desktop } as AppInfo;
    },
    getAppsGatewayIdentity: async ({ adminHandle, url }) => {
      calls.push(`identity:${url}:${adminHandle ?? "none"}`);
      return identity;
    },
    getAppsGatewayStatus: async ({ url }) => {
      calls.push(`status:${url}`);
      return status;
    },
    removeAppsGateway: async () => [],
    signOutAppsGateway: async () => ({ signedOut: true })
  };
}

function memoryStorage(entries: Record<string, string> = {}) {
  const values = new Map(Object.entries(entries));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    removeItem: (key: string) => {
      values.delete(key);
    },
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    values
  };
}

const throwingStorage = {
  getItem: (): string | null => {
    throw new Error("blocked");
  },
  removeItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  }
};

test("the view asks who is signed in only once the gateway is ready", async () => {
  const calls: string[] = [];
  const view = await loadAppsGatewayView(fakeApi({ calls, desktop: true, status: { reason: "store unavailable", state: "not-ready" } }), undefined, gatewayUrl);
  assert.equal(calls.some((call) => call.startsWith("identity:")), false);
  assert.equal(view.state, "loaded");
  assert.equal(view.state === "loaded" ? view.identity : "missing", undefined);
});

test("in the desktop app the view sends no handle, and in the web interface it sends the one this browser kept", async () => {
  const storage = memoryStorage({ [appsGatewayAdminHandleKey(gatewayUrl)]: "h-1" });
  const desktopCalls: string[] = [];
  await loadAppsGatewayView(fakeApi({ calls: desktopCalls, desktop: true }), storage, gatewayUrl);
  assert.ok(desktopCalls.includes(`identity:${gatewayUrl}:none`));
  const webCalls: string[] = [];
  const view = await loadAppsGatewayView(fakeApi({ calls: webCalls, desktop: false }), storage, gatewayUrl);
  assert.ok(webCalls.includes(`identity:${gatewayUrl}:h-1`));
  assert.equal(view.state === "loaded" && view.web, true);
});

test("the view knows the mode before it asks for an identity", async () => {
  const calls: string[] = [];
  await loadAppsGatewayView(fakeApi({ calls, desktop: false }), memoryStorage(), gatewayUrl);
  const identityIndex = calls.findIndex((call) => call.startsWith("identity:"));
  assert.ok(identityIndex >= 0);
  assert.ok(calls.indexOf("info") < identityIndex);
});

test("an identity call that fails still gives a loaded view, with the error and the handle kept", async () => {
  const key = appsGatewayAdminHandleKey(gatewayUrl);
  const storage = memoryStorage({ [key]: "h-1" });
  const api: AppsGatewayApi = {
    ...fakeApi({ calls: [], desktop: false }),
    getAppsGatewayIdentity: async () => {
      throw new Error("identity read failed");
    }
  };
  const view = await loadAppsGatewayView(api, storage, gatewayUrl);
  assert.deepEqual(view, { identityError: "identity read failed", signInEnded: false, state: "loaded", status: ready, url: gatewayUrl, web: true });
  assert.equal(storage.values.get(key), "h-1");
  assert.equal(appsGatewayRereadSettled(view), true);
});

test("a re-read is settled once the identity answered, and not while the view loads or the gateway is not ready", async () => {
  assert.equal(appsGatewayRereadSettled(await loadAppsGatewayView(fakeApi({ calls: [], desktop: true }), undefined, gatewayUrl)), true);
  assert.equal(appsGatewayRereadSettled({ state: "loading" }), false);
  assert.equal(appsGatewayRereadSettled({ signInEnded: false, state: "loaded", status: { error: "down", state: "unreachable" }, url: gatewayUrl, web: true }), false);
});

test("a re-read keeps the view loaded for the same address, and shows loading for another", async () => {
  const loaded = await loadAppsGatewayView(fakeApi({ calls: [], desktop: true }), undefined, gatewayUrl);
  assert.equal(appsGatewayViewWhileReading(loaded, gatewayUrl), loaded);
  assert.deepEqual(appsGatewayViewWhileReading(loaded, "https://gw.example.test"), { state: "loading" });
  assert.deepEqual(appsGatewayViewWhileReading({ state: "loading" }, gatewayUrl), { state: "loading" });
});

test("an identity error from the desktop app loses Electron's remote-method wrapper", async () => {
  const api: AppsGatewayApi = {
    ...fakeApi({ calls: [], desktop: true }),
    getAppsGatewayIdentity: async () => {
      throw new Error("Error invoking remote method 'app:get-apps-gateway-identity': Error: identity read failed");
    }
  };
  const view = await loadAppsGatewayView(api, undefined, gatewayUrl);
  assert.equal(view.state === "loaded" ? view.identityError : undefined, "identity read failed");
});

test("a kept handle is read back for its own gateway and not for another", () => {
  const storage = memoryStorage();
  writeAppsGatewayAdminHandle(storage, gatewayUrl, "h-1");
  assert.equal(readAppsGatewayAdminHandle(storage, gatewayUrl), "h-1");
  assert.equal(readAppsGatewayAdminHandle(storage, "https://gw.example.test"), undefined);
  writeAppsGatewayAdminHandle(storage, gatewayUrl, undefined);
  assert.equal(readAppsGatewayAdminHandle(storage, gatewayUrl), undefined);
});

test("a storage that throws is treated as empty", async () => {
  assert.equal(readAppsGatewayAdminHandle(throwingStorage, gatewayUrl), undefined);
  assert.doesNotThrow(() => writeAppsGatewayAdminHandle(throwingStorage, gatewayUrl, "h-1"));
  assert.doesNotThrow(() => writeAppsGatewayAdminHandle(throwingStorage, gatewayUrl, undefined));
  const calls: string[] = [];
  const view = await loadAppsGatewayView(fakeApi({ calls, desktop: false, identity: { state: "signed-out" } }), throwingStorage, gatewayUrl);
  assert.ok(calls.includes(`identity:${gatewayUrl}:none`));
  assert.equal(view.state === "loaded" && view.signInEnded, false);
});

test("a draft with no name, with no address, or at an address already listed is refused before it is sent, and a good one is not", () => {
  const gateways = [{ id: "g-1", mode: "remote" as const, name: "Team", url: "https://gw.example.test" }];
  assert.ok(appsGatewayDraftError(gateways, { name: " ", url: "https://other.example.test" }));
  assert.ok(appsGatewayDraftError(gateways, { name: "Other", url: " " }));
  assert.ok(appsGatewayDraftError(gateways, { name: "Again", url: " https://gw.example.test/ " }));
  assert.equal(appsGatewayDraftError(gateways, { name: "Other", url: "https://other.example.test" }), undefined);
});

test("a handle the server no longer knows is removed, and the view says the sign-in ended", async () => {
  const key = appsGatewayAdminHandleKey(gatewayUrl);
  const storage = memoryStorage({ [key]: "h-gone" });
  const view = await loadAppsGatewayView(fakeApi({ calls: [], desktop: false, identity: { state: "signed-out" } }), storage, gatewayUrl);
  assert.equal(storage.values.has(key), false);
  assert.equal(view.state === "loaded" && view.signInEnded, true);
  const fresh = await loadAppsGatewayView(fakeApi({ calls: [], desktop: false, identity: { state: "signed-out" } }), memoryStorage(), gatewayUrl);
  assert.equal(fresh.state === "loaded" && fresh.signInEnded, false);
});

test("in the desktop app a session the gateway rejects says the sign-in ended, and no storage is touched", async () => {
  const key = appsGatewayAdminHandleKey(gatewayUrl);
  const storage = memoryStorage({ [key]: "h-1" });
  const view = await loadAppsGatewayView(fakeApi({ calls: [], desktop: true, identity: { rejected: true, state: "signed-out" } }), storage, gatewayUrl);
  assert.equal(view.state === "loaded" && view.signInEnded, true);
  assert.equal(storage.values.get(key), "h-1");
});

test("each status has its badge, and no status yet reads Checking", () => {
  assert.equal(appsGatewayBadge(undefined), "Checking");
  assert.equal(appsGatewayBadge(ready), "Ready");
  assert.equal(appsGatewayBadge({ reason: "store unavailable", state: "not-ready" }), "Not ready");
  assert.equal(appsGatewayBadge({ error: "connect ECONNREFUSED", state: "unreachable" }), "Unreachable");
});

test("each admin answer has its own sentence", () => {
  assert.equal(appsGatewayAdminLine("yes"), "Admin: yes");
  assert.equal(appsGatewayAdminLine("no"), "Admin: no");
  assert.equal(appsGatewayAdminLine("no-admin-api"), "This gateway has no admin API.");
  assert.equal(appsGatewayAdminLine("unknown"), "LLM Router could not tell whether you are an admin.");
});

function renderPage(appsGateways: Array<{ id: string; mode: "remote"; name: string; url: string }>) {
  return renderToStaticMarkup(
    <AppsGatewayView config={{ ...appConfigFixture(), appsGateways }} onAddGateway={async () => undefined} onChangeKey={async () => undefined} onCreateOwnedGateway={async () => undefined} onRemoveGateway={async () => undefined} />
  );
}

test("with no gateway the page says how to add one", () => {
  const html = renderPage([]);
  assert.match(html, /Manage Anthropic&#x27;s Claude apps gateway from here\./);
  assert.match(html, /No gateway yet\. Add one by its address to see its status and sign in\./);
});

test("a gateway's row shows its name and address", () => {
  const html = renderPage([{ id: "g-1", mode: "remote", name: "Team gateway", url: "https://gw.example.test" }]);
  assert.match(html, /Team gateway/);
  assert.match(html, /https:\/\/gw\.example\.test/);
  assert.match(html, />Checking</);
});

test("the add form's inputs have labels", () => {
  const html = renderPage([]);
  assert.match(html, /<label[^>]*>(?:(?!<\/label>).)*Name(?:(?!<\/label>).)*<input/);
  assert.match(html, /<label[^>]*>(?:(?!<\/label>).)*Address(?:(?!<\/label>).)*<input/);
  assert.match(html, /<input[^>]*aria-label="Name"/);
  assert.match(html, /<input[^>]*aria-label="Address"/);
});

const gateway = { id: "g-1", mode: "remote" as const, name: "Team", url: gatewayUrl };

function renderSignedIn({ identity, loginPrompt, signInEnded = false, status = ready, web = false }: {
  identity?: AppsGatewayIdentity;
  loginPrompt?: ClaudeAppsGatewayLoginStartResult;
  signInEnded?: boolean;
  status?: AppsGatewayStatus;
  web?: boolean;
}) {
  return renderToStaticMarkup(
    <SignedIn
      gateway={gateway}
      loginPrompt={loginPrompt}
      onSignIn={() => undefined}
      onSignOut={async () => undefined}
      view={{ identity, signInEnded, state: "loaded", status, url: gatewayUrl, web }}
    />
  );
}

test("a signed-in person is shown by e-mail, by id when there is none, and as Signed in when there is neither", () => {
  assert.match(renderSignedIn({ identity: { ...signedIn, email: "dev@example.test", sub: "u-1" } }), />dev@example\.test</);
  assert.match(renderSignedIn({ identity: { ...signedIn, sub: "u-1" } }), />u-1</);
  assert.match(renderSignedIn({ identity: signedIn }), /<div class="font-semibold">Signed in<\/div>/);
});

test("the web sign-in says it lasts for this tab, a gateway without device sign-in says so, and an ended sign-in says so", () => {
  assert.match(renderSignedIn({ identity: { state: "signed-out" }, web: true }), /lasts for this browser tab/);
  assert.match(renderSignedIn({ identity: { state: "signed-out" }, status: { ...ready, signIn: false } }), /This gateway offers no device sign-in\./);
  assert.match(renderSignedIn({ identity: { rejected: true, state: "signed-out" }, signInEnded: true }), /Your sign-in to this gateway ended\. Sign in again\./);
});

test("a token that renews says so", () => {
  assert.match(renderSignedIn({ identity: signedIn }), /Token expires [^<]*\. It renews on its own\./);
  const once = renderSignedIn({ identity: { ...signedIn, canRefresh: false } });
  assert.match(once, /Token expires [^<]*\./);
  assert.doesNotMatch(once, /renews/);
});

test("an admin check that failed says LLM Router could not tell, and why", () => {
  assert.match(renderSignedIn({ identity: { ...signedIn, admin: "unknown", adminError: "fetch failed: ECONNRESET" } }), /LLM Router could not tell whether you are an admin\. fetch failed: ECONNRESET/);
});

test("a gateway that does not answer asks to check the address only when it is a remote one", () => {
  const unreachable: AppsGatewayStatus = { error: "connect ECONNREFUSED", state: "unreachable" };
  const hint = /Check the address, or ask whoever runs the gateway\./;
  assert.match(renderToStaticMarkup(<AppsGatewayStatusSection remote status={unreachable} />), hint);
  assert.match(renderToStaticMarkup(<AppsGatewayStatusSection remote status={{ reason: "store unavailable", state: "not-ready" }} />), hint);
  assert.doesNotMatch(renderToStaticMarkup(<AppsGatewayStatusSection remote={false} status={unreachable} />), hint);
  assert.doesNotMatch(renderToStaticMarkup(<AppsGatewayStatusSection remote={false} status={{ state: "stopped" }} />), hint);
});
