import { freshDataUrl } from "./site-refresh";
import { usagePerCompany, type UsageKey } from "./company-selection";
import type { EntryResult, Metric } from "./types";

export const USAGE_COLUMNS: { key: UsageKey; label: string; description: string }[] = [
  { key: "factorySeconds", label: "Run time", description: "Average run time per company, including all its episodes and excluding hidden evaluation." },
  { key: "totalTokens", label: "Total tokens", description: "Total prompt and completion tokens across the selected companies and their recorded runs." },
  { key: "costUsd", label: "Cost", description: "Average recorded USD cost per company, including all its episodes. — means cost was not recorded." },
];

export function usageValue(entry: EntryResult, key: UsageKey): number | null {
  if (key !== "totalTokens") return usagePerCompany(entry, key);
  const total = entry.usage?.totalTokens;
  return typeof total === "number" && Number.isFinite(total) && total >= 0 ? total : null;
}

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
  Alibaba: "./providers/qwen.svg",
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
    // company runs: UADR from deliveries; FAR/FRR from the verification decisions (reviews of colleague
    // pull requests, some with seeded faults, and release ship/block decisions); cost from usage
    const rates: Record<string, number> = { uadr: requests ? (delivered ?? 0) / requests : 0 };
    if (fa + tr) rates.far = fa / (fa + tr);
    if (ta + fr) rates.frr = fr / (ta + fr);
    const c = entry.counts;
    const ratio = (key: string, num: number | undefined, den: number | undefined) => {
      if (typeof num === "number" && typeof den === "number" && den > 0) rates[key] = num / den;
    };
    ratio("durability", c.delivered, c.everDelivered);
    ratio("abstention", c.undecided, c.reviewPrs);
    ratio("cfr", c.deploysFailed, c.deploys);
    ratio("mttr", c.restoreDays, c.incidents);
    ratio("healthGain", c.healthGainNum, c.healthGainDen);
    ratio("cai", c.caiNum, c.caiDen);        // mean CAI of the companies
    // runs that record per-change data: CGR, severity-weighted FAR, TWR
    if (typeof c.ownTa === "number") {
      ratio("cgr", c.ownTa + (c.ownFr ?? 0), c.ownTa + (c.ownFa ?? 0) + (c.ownFr ?? 0) + (c.ownTr ?? 0));
      ratio("sevFar", c.sevFa, (c.sevFa ?? 0) + (c.sevTr ?? 0));
    }
    ratio("twr", c.tokWaste, c.tokChanges);
    const tokens = entry.usage?.totalTokens, seconds = entry.usage?.factorySeconds;
    if (delivered && typeof tokens === "number") rates.tcd = tokens / delivered;
    if (typeof seconds === "number" && seconds > 0) rates.cdt = (delivered ?? 0) / (seconds / 3600);
    return { entry, rates };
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

/** A metric value as text: a percentage, compact tokens, or a number with its unit ("—" when missing). */
export function formatMetric(value: number | undefined, metric: Metric): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  if (metric.percent !== false) return `${(value * 100).toFixed(1)}%`;
  if (metric.format === "tokens") {
    const [div, suffix] = value >= 1e9 ? [1e9, "B"] : value >= 1e6 ? [1e6, "M"] : value >= 1e3 ? [1e3, "K"] : [1, ""];
    return `${(value / div).toFixed(div === 1 ? 0 : 1)}${suffix}${metric.unit ?? ""}`;
  }
  return `${value.toFixed(metric.format === "rate" ? 2 : 3)}${metric.unit ?? ""}`;
}

export function MetricScore({ value, metric }: { value: number | undefined; metric: Metric }) {
  if (typeof value !== "number" || !Number.isFinite(value)) return <>—</>;
  if (metric.percent === false) return <>{formatMetric(value, metric)}</>;

  return (
    <div className="metric-score">
      <span>{`${(value * 100).toFixed(1)}%`}</span>
      <div className="metric-track" aria-hidden="true">
        <div className="metric-fill" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
      </div>
    </div>
  );
}

