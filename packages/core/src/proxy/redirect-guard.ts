const followedStatuses = new Set([307, 308]);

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
    const sameOrigin = next?.origin === new URL(current).origin;
    if (next && sameOrigin && followedStatuses.has(response.status) && hop < 3) {
      current = next.toString();
      continue;
    }
    const target = !next ? "another address" : sameOrigin ? `${next.origin}${next.pathname}` : next.origin;
    throw new Error(`HTTP ${response.status} redirect to ${target} not followed. If that is the right address, set it as the URL.`);
  }
}
