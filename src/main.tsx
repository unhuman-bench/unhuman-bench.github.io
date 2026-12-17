import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { initializeRefresh } from "./site-refresh";
import { installHints } from "./hint-layer";

initializeRefresh();
installHints();

const Companies = lazy(() => import("./Companies"));
const params = new URLSearchParams(window.location.search);
// v0.5 company results live on companies.html (App); the company example keeps its own page
if (params.get("version") === "v0.5" && params.get("view") === "companies" && !window.location.pathname.endsWith("/example.html")) {
  window.location.replace(`./companies.html?version=v0.5`);
}
const isCompanyExample = window.location.pathname.endsWith("/example.html");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {isCompanyExample ? <Suspense fallback={<p role="status">Loading companies…</p>}><Companies /></Suspense> : <App />}
  </StrictMode>,
);
