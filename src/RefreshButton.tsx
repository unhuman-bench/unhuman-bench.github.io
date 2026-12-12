import { useState } from "react";
import { refreshSite } from "./site-refresh";

export function RefreshButton() {
  const [refreshing, setRefreshing] = useState(false);
  return <button type="button" className="refresh-site" aria-label="Refresh site"
    title="Reload the latest website and results" disabled={refreshing}
    onClick={() => { setRefreshing(true); refreshSite(); }}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 7v5h-5M4 17v-5h5" />
      <path d="M6.1 6.4A8 8 0 0 1 20 12M4 12a8 8 0 0 0 13.9 5.6" />
    </svg>
  </button>;
}
