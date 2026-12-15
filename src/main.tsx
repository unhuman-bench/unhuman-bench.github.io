import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { initializeRefresh } from "./site-refresh";

initializeRefresh();

const Companies = lazy(() => import("./Companies"));
const params = new URLSearchParams(window.location.search);
const isCompanyExample = window.location.pathname.endsWith("/companies.html")
  || (params.get("version") === "v0.5" && params.get("view") === "tasks");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {isCompanyExample ? <Suspense fallback={<p role="status">Loading companies…</p>}><Companies /></Suspense> : <App />}
  </StrictMode>,
);
