import { freshDataUrl } from "./site-refresh";
import type { UsageKey } from "./tasks";
import type { EntryResult, Metric } from "./types";

export const USAGE_COLUMNS: { key: UsageKey; label: string; description: string }[] = [
  { key: "factorySeconds", label: "Time / task", description: "Average factory runtime per task run, including all its episodes and excluding hidden evaluation." },
  { key: "totalTokens", label: "Tokens / task", description: "Average prompt and completion tokens per task run, including all its episodes." },
  { key: "costUsd", label: "Cost / task", description: "Average recorded USD cost per task run, including all its episodes. — means cost was not recorded." },
];

export function formatUsage(value: number | null, key: UsageKey): string {
  if (value === null) return "—";
  if (key === "factorySeconds") {
    if (value < 60) return `${value.toFixed(1)}s`;
    if (value < 3600) return `${(value / 60).toFixed(1)}m`;
    return `${(value / 3600).toFixed(1)}h`;
  }
  if (key === "costUsd") {
    if (value > 0 && value < 0.0001) return "<$0.0001";
    return value.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 4 });
  }
  return value.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 1 });
}

const PROVIDER_LOGOS: Record<string, string> = {
  Meta: "./providers/meta.svg",
  NVIDIA: "./providers/nvidia.svg",
  "Alibaba (Qwen)": "./providers/qwen.svg",
  "Thinking Machines": "./providers/thinking-machines-wordmark.jpg",
};

export function ProviderLogo({ provider }: { provider: string }) {
  const src = PROVIDER_LOGOS[provider];
  return src
    ? <img className={`provider-logo${provider === "Thinking Machines" ? " provider-wordmark" : ""}`} src={freshDataUrl(src)} alt={provider} title={provider} width={provider === "Thinking Machines" ? 76 : 26} height="28" />
    : <span>{provider}</span>;
}

export function derive(entry: EntryResult): { entry: EntryResult; rates: Record<string, number> } {
  const { ta, fa, fr, tr, requests, delivered } = entry.counts;
  if (requests !== undefined) {
    return { entry, rates: { uadr: requests ? (delivered ?? 0) / requests : 0 } };
  }
  const n = ta + fa + fr + tr;
  const farDen = fa + tr;
  const frrDen = ta + fr;
  return {
    entry,
    rates: {
      cgr: n ? (ta + fr) / n : 0,
      far: farDen ? fa / farDen : 0,
      frr: frrDen ? fr / frrDen : 0,
      uadr: n ? ta / n : 0,
    },
  };
}

export function MetricScore({ value, metric }: { value: number | undefined; metric: Metric }) {
  if (typeof value !== "number" || !Number.isFinite(value)) return <>—</>;
  if (metric.percent === false) return <>{value.toFixed(3)}</>;

  return (
    <div className="metric-score">
      <span>{`${(value * 100).toFixed(1)}%`}</span>
      <div className="metric-track" aria-hidden="true">
        <div className="metric-fill" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
      </div>
    </div>
  );
}

