const followedStatuses = new Set([307, 308]);

export class RedirectNotFollowedError extends Error {}

export async function fetchWithoutRedirect(fetchImpl: typeof fetch, url: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetchImpl(url, { ...init, redirect: "manual" });
  if (response.status < 300 || response.status >= 400 || !response.headers.get("location")) return response;
  await response.body?.cancel();
  throw new RedirectNotFollowedError(`${new URL(url).origin} answered HTTP ${response.status} with a redirect, which is not followed.`);
}

export async function fetchSameOriginOnly(fetchImpl: typeof fetch, url: string, init: RequestInit = {}): Promise<Response> {
  let current = url;
  for (let hop = 0; ; hop += 1) {
    const response = await fetchImpl(current, { ...init, redirect: "manual" });
    const location = response.status >= 300 && response.status < 400 ? response.headers.get("location") : null;
    if (!location) return response;
    await response.body?.cancel();
    let next: URL | undefined;
    try {
      next = new URL(location, current);
    } catch {}
    if (next && !/^https?:$/.test(next.protocol)) next = undefined;
    const sameOrigin = next?.origin === new URL(current).origin;
    if (next && sameOrigin && followedStatuses.has(response.status) && hop < 3) {
      current = next.toString();
      continue;
    }
    const target = !next ? "another address" : sameOrigin ? `${next.origin}${next.pathname}` : next.origin;
    throw new RedirectNotFollowedError(`HTTP ${response.status} redirect to ${target} not followed. If that is the right address, set it as the URL.`);
  }
}
