import { useEffect, useState } from "react";
import { dataCacheMode, freshDataUrl } from "./site-refresh";

export function useJson<T>(url: string | null) {
  const [state, setState] = useState<{ url: string | null; data?: T; error?: string }>({ url: null });
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    fetch(freshDataUrl(url), { signal: controller.signal, cache: dataCacheMode() }).then(async (response) => {
      if (!response.ok) throw new Error(response.status === 404 ? "This content has not been published for this version." : "Could not load this content. Please try again.");
      return response.json() as Promise<T>;
    }).then((data) => setState({ url, data })).catch((error: Error) => {
      if (!controller.signal.aborted) setState({ url, error: error.message });
    });
    return () => controller.abort();
  }, [url]);
  return state.url === url ? state : { url };
}

