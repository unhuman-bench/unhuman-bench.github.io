const STORAGE_KEY = "unhuman-bench-refresh";
let refreshToken = "";

/** A fresh document URL loads the latest hashed JS/CSS; data requests bypass old caches too. */
export function initializeRefresh() {
  const url = new URL(window.location.href);
  const requested = url.searchParams.get("_refresh");
  try { refreshToken = sessionStorage.getItem(STORAGE_KEY) ?? ""; } catch { /* Storage may be disabled. */ }
  if (requested && /^\d{10,20}$/.test(requested)) {
    refreshToken = requested;
    try { sessionStorage.setItem(STORAGE_KEY, requested); } catch { /* In-memory token still works. */ }
    url.searchParams.delete("_refresh");
    window.history.replaceState(window.history.state, "", url);
  }
}

export function freshDataUrl(path: string) {
  const url = new URL(path, window.location.href);
  if (refreshToken) url.searchParams.set("_refresh", refreshToken);
  return url.toString();
}

export function dataCacheMode(): RequestCache {
  return refreshToken ? "reload" : "no-cache";
}

export function refreshSite() {
  const url = new URL(window.location.href);
  url.searchParams.set("_refresh", String(Date.now()));
  window.location.replace(url.toString());
}
