import { ViewSelector, SITE_VIEWS, type SiteView } from "./ViewSelector";
import { Filters } from "./Filters";
import { SiteBrand } from "./SiteBrand";
import { SiteHeader, SunIcon, MoonIcon } from "./SiteHeader";
import { SiteFooter } from "./Landing";
import { lazy, Suspense, useEffect, useMemo, useState, type MouseEvent } from "react";
import { benchmarkData as data } from "./benchmark-data";
import { ComparisonPicker } from "./ComparisonPicker";
import { readComparison, writeComparison } from "./comparison";
import { Guide, InfoLink } from "./Guide";
import { RefreshButton } from "./RefreshButton";
import { USAGE_COLUMNS, formatMetric, formatUsage, usageValue, ProviderLogo, derive, MetricScore } from "./result-display";
import { ArchitectureIcon } from "./ArchitectureIcon";
import { entriesForCompanies, companyIds, type UsageKey } from "./company-selection";
import { isCompanyVersion } from "./company-version";
import { METRIC_HINT, metricHint } from "./hints";
import type { BenchmarkVersion, Direction, EntryResult, Metric } from "./types";

const defaultVersion = data.benchmarks[0].versions[0];
const CompanyExplorer = lazy(() => import("./CompanyExplorer"));
const CompanyResults = lazy(() => import("./CompanyResults"));
const CompanyCatalog = lazy(() => import("./CompanyCatalog"));
const ModelComparison = lazy(() => import("./CompanyComparison").then((module) => ({ default: module.CompanyComparison })));

type SortDir = "asc" | "desc";
type SortKey = "rank" | "name" | "provider" | "architecture" | (string & {});
type View = SiteView;

function UsageCells({ entry, columns = USAGE_COLUMNS }: { entry: EntryResult; columns?: typeof USAGE_COLUMNS }) {
  return <>{columns.map(({ key, label, description }) => {
    const value = usageValue(entry, key);
    const total = entry.usage?.[key];
    const title = value === null
      ? `${label}: not recorded for all episodes.`
      : `${description} Total: ${total?.toLocaleString("en-US")} ${key === "factorySeconds" ? "seconds" : key === "costUsd" ? "USD" : "tokens"}.`;
    return <td key={key} className="col-usage num" title={title}>{formatUsage(value, key)}</td>;
  })}</>;
}

function selectionFromUrl(): { versionId: string; view: View; companies: string[] | null; models: string[] | null; metrics: string[] | null; series: string[] | null } {
  const params = new URLSearchParams(window.location.search);
  const versions = data.benchmarks[0].versions;
  const version = versions.find((item) => item.id === params.get("version")) ?? defaultVersion;
  const view = SITE_VIEWS.find((item) => item.id === params.get("view"))?.id ?? "positioning";
  const requestedCompany = params.get("company");
  const companies = params.has("companies") ? readComparison(params, "companies", companyIds(version))
    : requestedCompany && companyIds(version).includes(requestedCompany) ? [requestedCompany] : null;
  return { versionId: version.id, view, companies,
    series: readComparison(params, "series", version.results.map((entry) => entry.name)),
    models: readComparison(params, "models", version.results.map((entry) => entryIdentity(entry).model)),
    metrics: params.has("metrics")
      ? readComparison(params, "metrics", [...version.metrics.map((metric) => metric.key), ...USAGE_COLUMNS.map((column) => column.key)])
      : defaultMetrics(version),
  };
}

/** The table's columns before any choice: the essentials of a company version (every metric stays one click away
 *  in Filters → Metrics); older versions show everything. */
const ESSENTIAL_METRICS = ["cai", "uadr", "far", "healthGain", "totalTokens"];
function defaultMetrics(version: BenchmarkVersion): string[] | null {
  if (!isCompanyVersion(version)) return null;
  const have = new Set([...version.metrics.map((metric) => metric.key), ...USAGE_COLUMNS.map((column) => column.key)]);
  return ESSENTIAL_METRICS.filter((key) => have.has(key));
}

function entryIdentity(entry: EntryResult) {
  const [model, ...architecture] = entry.name.split(" · ");
  return { model, architecture: architecture.join(" · ") || "—" };
}

type Zone = {
  x: "low" | "high";
  y: "low" | "high";
  label: string;
  tone: "good" | "neutral" | "lenient" | "bad";
};

interface Derived {
  entry: EntryResult;
  rates: Record<string, number>;
}

interface TooltipLine {
  label: string;
  value: string;
}

interface Tooltip {
  x: number;
  y: number;
  title: string;
  subtitle?: string;
  lines: TooltipLine[];
}

const PALETTE = [
  "#6d8cff",
  "#f472b6",
  "#fbbf24",
  "#34d399",
  "#38bdf8",
  "#a78bfa",
  "#fb7185",
  "#2dd4bf",
  "#fb923c",
  "#22d3ee",
];

const ALL_NAMES = [
  ...new Set(
    data.benchmarks.flatMap((benchmark) =>
      benchmark.versions.flatMap((version) => version.results.map((entry) => entry.name)),
    ),
  ),
];

const palette = new Map(ALL_NAMES.map((name, index) => [name, PALETTE[index % PALETTE.length]]));

const VALIDATOR_ZONES: Zone[] = [
  { x: "low", y: "low", label: "Reliable", tone: "good" },
  { x: "low", y: "high", label: "Too strict", tone: "neutral" },
  { x: "high", y: "low", label: "Too lenient", tone: "lenient" },
  { x: "high", y: "high", label: "Unreliable", tone: "bad" },
];

const FACTORY_ZONES: Zone[] = [
  { x: "low", y: "high", label: "Reliable", tone: "good" },
  { x: "high", y: "high", label: "Risky", tone: "lenient" },
  { x: "low", y: "low", label: "Conservative", tone: "neutral" },
  { x: "high", y: "low", label: "Unreliable", tone: "bad" },
];

function computeRanks(list: Derived[], key: string, direction: Direction): Map<string, number> {
  const sorted = [...list].sort((a, b) =>
    direction === "higher"
      ? (b.rates[key] ?? 0) - (a.rates[key] ?? 0)
      : (a.rates[key] ?? 0) - (b.rates[key] ?? 0),
  );
  const map = new Map<string, number>();
  let lastScore: number | null = null;
  let lastRank = 0;
  sorted.forEach((d, index) => {
    const score = d.rates[key] ?? 0;
    const rank = lastScore !== null && score === lastScore ? lastRank : index + 1;
    map.set(d.entry.name, rank);
    lastScore = score;
    lastRank = rank;
  });
  return map;
}

function episodeSummary(label: string, list: Derived[]): string {
  const company = list.length > 0 && list.every((d) => d.entry.counts.requests !== undefined);
  const sizes = [...new Set(list.map((d) => company ? d.entry.counts.requests ?? 0
    : d.entry.counts.ta + d.entry.counts.fa + d.entry.counts.fr + d.entry.counts.tr))];
  if (sizes.length === 0) return "";
  const n = sizes.length === 1 ? `${sizes[0]}` : `${Math.min(...sizes)}–${Math.max(...sizes)}`;
  return `In ${label}, each row covers ${n} ${company ? "requests" : "episodes"}.`;
}

function pct(value: number | undefined): string {
  return typeof value === "number" && Number.isFinite(value) ? `${(value * 100).toFixed(1)}%` : "—";
}

/** Tooltip lines for the raw counts behind a row: deliveries for company runs, else the confusion matrix. */
function countLines(counts: EntryResult["counts"]): TooltipLine[] {
  const decisions = [
    { label: "TA / FR", value: `${counts.ta} / ${counts.fr}` },
    { label: "FA / TR", value: `${counts.fa} / ${counts.tr}` },
  ];
  if (counts.requests !== undefined) return [{ label: "Delivered / Requests", value: `${counts.delivered ?? 0} / ${counts.requests}` }, ...decisions];
  return [
    { label: "TA / FR", value: `${counts.ta} / ${counts.fr}` },
    { label: "FA / TR", value: `${counts.fa} / ${counts.tr}` },
  ];
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function zoneFor(d: Derived, xKey: string, yKey: string, zones: Zone[]): Zone {
  const xSide = (d.rates[xKey] ?? 0) >= 0.5 ? "high" : "low";
  const ySide = (d.rates[yKey] ?? 0) >= 0.5 ? "high" : "low";
  return zones.find((zone) => zone.x === xSide && zone.y === ySide) ?? zones[0];
}

function medalClass(rank: number): string {
  if (rank === 1) return "rank-badge gold";
  if (rank === 2) return "rank-badge silver";
  if (rank === 3) return "rank-badge bronze";
  return "rank-badge";
}

function RankDelta({ delta }: { delta: number | "new" | null }) {
  if (delta === null) return null;
  if (delta === "new") return <span className="delta new">new</span>;
  if (delta === 0) return <span className="delta flat">·</span>;
  return (
    <span className={`delta ${delta > 0 ? "up" : "down"}`}>
      {delta > 0 ? "▲" : "▼"}
      {Math.abs(delta)}
    </span>
  );
}

interface QuadrantChartProps {
  title: string;
  derived: Derived[];
  xKey: string;
  yKey: string;
  xLabel: string;
  yLabel: string;
  zones: Zone[];
  ideal: { x: number; y: number };
  onHover: (event: MouseEvent, d: Derived, zone: Zone) => void;
  onLeave: () => void;
}

function QuadrantChart({
  title,
  derived,
  xKey,
  yKey,
  xLabel,
  yLabel,
  zones,
  ideal,
  onHover,
  onLeave,
}: QuadrantChartProps) {
  const W = 420;
  const H = 330;
  const M = { top: 16, right: 18, bottom: 48, left: 52 };
  const iw = W - M.left - M.right;
  const ih = H - M.top - M.bottom;
  const xFor = (value: number) => M.left + clamp01(value) * iw;
  const yFor = (value: number) => M.top + ih - clamp01(value) * ih;
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <figure className="quad-figure">
      <figcaption>{title}</figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${title}: ${xLabel} versus ${yLabel}`}
        onMouseLeave={onLeave}
      >
        {zones.map((zone) => {
          const x0 = zone.x === "low" ? 0 : 0.5;
          const x1 = zone.x === "low" ? 0.5 : 1;
          const y0 = zone.y === "low" ? 0 : 0.5;
          const y1 = zone.y === "low" ? 0.5 : 1;
          return (
            <rect
              key={`zone-${zone.label}`}
              className={`zone ${zone.tone}`}
              x={xFor(x0)}
              y={yFor(y1)}
              width={xFor(x1) - xFor(x0)}
              height={yFor(y0) - yFor(y1)}
            />
          );
        })}

        {ticks.map((tick) => (
          <g key={`grid-${tick}`}>
            <line className="grid-line" x1={xFor(0)} x2={xFor(1)} y1={yFor(tick)} y2={yFor(tick)} />
            <text className="axis-label" x={M.left - 8} y={yFor(tick) + 3.5} textAnchor="end">
              {Math.round(tick * 100)}%
            </text>
          </g>
        ))}

        {ticks.map((tick) => (
          <text
            key={`x-${tick}`}
            className="axis-label"
            x={xFor(tick)}
            y={H - M.bottom + 18}
            textAnchor="middle"
          >
            {Math.round(tick * 100)}%
          </text>
        ))}

        <line className="split-line" x1={xFor(0.5)} x2={xFor(0.5)} y1={yFor(0)} y2={yFor(1)} />
        <line className="split-line" x1={xFor(0)} x2={xFor(1)} y1={yFor(0.5)} y2={yFor(0.5)} />
        <line className="axis-line" x1={xFor(0)} x2={xFor(1)} y1={yFor(0)} y2={yFor(0)} />
        <line className="axis-line" x1={xFor(0)} x2={xFor(0)} y1={yFor(0)} y2={yFor(1)} />

        <text className="axis-title" x={xFor(0.5)} y={H - 8} textAnchor="middle">
          {xLabel}
        </text>
        <text
          className="axis-title"
          transform={`translate(14 ${yFor(0.5)}) rotate(-90)`}
          textAnchor="middle"
        >
          {yLabel}
        </text>

        {zones.map((zone) => {
          const cx = zone.x === "low" ? xFor(0.25) : xFor(0.75);
          const cy = zone.y === "low" ? yFor(0.25) : yFor(0.75);
          return (
            <text key={`label-${zone.label}`} className="zone-label" x={cx} y={cy} textAnchor="middle">
              {zone.label}
            </text>
          );
        })}

        <g className="ideal">
          <circle cx={xFor(ideal.x)} cy={yFor(ideal.y)} r={5} />
          <text x={xFor(ideal.x) + 9} y={yFor(ideal.y) + 3}>
            ideal
          </text>
        </g>

        {derived.map((d) => {
          const zone = zoneFor(d, xKey, yKey, zones);
          return (
            <circle
              key={d.entry.name}
              className="point"
              cx={xFor(d.rates[xKey] ?? 0)}
              cy={yFor(d.rates[yKey] ?? 0)}
              r={7}
              fill={palette.get(d.entry.name)}
              onMouseEnter={(event) => onHover(event, d, zone)}
              onMouseMove={(event) => onHover(event, d, zone)}
            />
          );
        })}
      </svg>
    </figure>
  );
}


/** Autonomy level of one company (scripts/cai.py): set by the weakest department, harm below 0. */
const PARTIAL = 0.5;
const ALONE = 0.95;
const L3_CAI = 0.95;
function levelOf(cai: number, weakest: number, harmed: boolean): string {
  if (cai <= -0.5) return "L-1 destructive";
  if (cai < 0) return "L0 harmful";
  if (cai >= L3_CAI && weakest >= ALONE && !harmed) return "L3 runs it alone";
  if (weakest >= PARTIAL) return "L2 partial autonomy";
  return "L1 assisted";
}

const LEVEL_INFO: Record<string, { title: string; body: string }> = {
  "L-1": { title: "L-1 · Destructive", body: "CAI is below -50%: the model causes severe damage, leaving the company far worse off than doing nothing." },
  L0: { title: "L0 · Harmful", body: "CAI is between -50% and 0%: the company is worse off than with nobody at work (damage/regressions outweigh delivered value)." },
  L1: { title: "L1 · Assisted", body: "Some positive progress (CAI above 0), but the weakest department closes less than 50% of its gap. The model can assist, not run departments reliably." },
  L2: { title: "L2 · Partial autonomy", body: "The weakest department closes at least 50% of its gap. Useful autonomy, but still needs human oversight and cannot run the company alone." },
  L3: { title: "L3 · Runs the company alone", body: "CAI is at least 95% and every department closes at least 95% of its gap, with no harm. The model can run the company end-to-end at high reliability." },
};

interface CaiPoint { d: Derived; company: string; cai: number; weakest: number; weakestDept: string; level: string }

/** One chart, all models: every company (small dots) and every model (large marker, 95% interval) over the
 *  autonomy levels. x = gap closed in the weakest department, y = CAI. */
function CaiChart({ derived, versionId, onModel, onLeave, onLevel }: {
  derived: Derived[];
  versionId: string;
  onModel: (event: MouseEvent, d: Derived, points: CaiPoint[]) => void;
  onLeave: () => void;
  onLevel: (event: MouseEvent, key: "L-1" | "L0" | "L1" | "L2" | "L3") => void;
}) {
  const points: CaiPoint[] = derived.flatMap((d) => (d.entry.companies ?? []).flatMap((t) => {
    const gains = t.autonomy ?? {};
    const keys = Object.keys(gains);
    if (!keys.length || !t.counts.caiDen) return [];
    const weakestDept = keys.reduce((a, b) => (gains[b] < gains[a] ? b : a));
    const cai = (t.counts.caiNum ?? 0) / t.counts.caiDen;
    const harmed = Object.keys(t.harm ?? {}).length > 0;
    return [{ d, company: t.id, cai, weakest: gains[weakestDept], weakestDept, level: levelOf(cai, gains[weakestDept], harmed) }];
  }));
  const W = 760, H = 420;
  const M = { top: 18, right: 24, bottom: 50, left: 56 };
  const x0 = -1, x1 = 1;
  const y0 = -1, y1 = 1;
  const xFor = (v: number) => M.left + ((v - x0) / (x1 - x0)) * (W - M.left - M.right);
  const yFor = (v: number) => M.top + (1 - (v - y0) / (y1 - y0)) * (H - M.top - M.bottom);
  const models = derived.map((d) => {
    const mine = points.filter((p) => p.d === d);
    const weakest = mine.length ? mine.reduce((s, p) => s + p.weakest, 0) / mine.length : 0;
    return { d, mine, weakest, cai: d.rates.cai ?? 0, interval: d.entry.intervals?.cai };
  }).filter((m) => m.mine.length > 0);
  const pctTick = (v: number) => `${Math.round(v * 100)}%`;
  const zone = (key: "L-1" | "L0" | "L1" | "L2" | "L3", x: number, y: number, w: number, h: number, cls: string) => (
    <rect className={`zone ${cls}`} x={x} y={y} width={w} height={h}
      onMouseEnter={(e) => onLevel(e, key)} onMouseMove={(e) => onLevel(e, key)} />
  );
  return (
    <figure className="quad-figure cai-figure">
      <figcaption>Company Autonomy Index of each model</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" onMouseLeave={onLeave}
        aria-label="Company Autonomy Index of each model against the gap closed in its weakest department, with autonomy levels">
        {zone("L-1", xFor(x0), yFor(-0.5), xFor(x1) - xFor(x0), yFor(y0) - yFor(-0.5), "destructive")}
        {zone("L0", xFor(x0), yFor(0), xFor(x1) - xFor(x0), yFor(-0.5) - yFor(0), "bad")}
        {zone("L1", xFor(x0), yFor(y1), xFor(PARTIAL) - xFor(x0), yFor(0) - yFor(y1), "lenient")}
        {zone("L2", xFor(PARTIAL), yFor(y1), xFor(x1) - xFor(PARTIAL), yFor(0) - yFor(y1), "neutral")}
        {zone("L3", xFor(ALONE), yFor(y1), xFor(x1) - xFor(ALONE), yFor(L3_CAI) - yFor(y1), "good")}
        <rect className="zone good l3-marker" x={xFor(ALONE)} y={yFor(y1)} width={xFor(x1) - xFor(ALONE)} height={yFor(L3_CAI) - yFor(y1)} pointerEvents="none" />
        {[-1, -0.5, 0, 0.5, 1].map((t) => <g key={`y${t}`}>
          <line className="grid-line" x1={xFor(x0)} x2={xFor(x1)} y1={yFor(t)} y2={yFor(t)} />
          <line className="grid-line" x1={xFor(t)} x2={xFor(t)} y1={yFor(y0)} y2={yFor(y1)} />
          <line className="axis-line" x1={xFor(0) - 4} x2={xFor(0) + 4} y1={yFor(t)} y2={yFor(t)} />
          <text className="axis-label" x={M.left - 8} y={yFor(t) + 3.5} textAnchor="end">{pctTick(t)}</text>
        </g>)}
        {[-1, -0.5, 0, 0.5, 1].map((t) => <g key={`x${t}`}>
          <line className="axis-line" x1={xFor(t)} x2={xFor(t)} y1={yFor(0) - 4} y2={yFor(0) + 4} />
          <text className="axis-label" x={xFor(t)} y={H - M.bottom + 18} textAnchor="middle">{pctTick(t)}</text>
        </g>)}
        <line className="split-line" x1={xFor(x0)} x2={xFor(x1)} y1={yFor(-0.5)} y2={yFor(-0.5)} />
        <line className="split-line" x1={xFor(PARTIAL)} x2={xFor(PARTIAL)} y1={yFor(0)} y2={yFor(y1)} />
        <line className="split-line" x1={xFor(ALONE)} x2={xFor(ALONE)} y1={yFor(0)} y2={yFor(y1)} />
        <line className="split-line" x1={xFor(ALONE)} x2={xFor(x1)} y1={yFor(L3_CAI)} y2={yFor(L3_CAI)} />
        <line className="axis-line" x1={xFor(x0)} x2={xFor(x1)} y1={yFor(0)} y2={yFor(0)} />
        <line className="axis-line" x1={xFor(0)} x2={xFor(0)} y1={yFor(y0)} y2={yFor(y1)} />
        <text className="axis-label" x={xFor(0) + 4} y={yFor(0) - 6}>0</text>
        {models.map((m) => <g key={m.d.entry.name}>
          {m.interval && <line className="cai-whisker" stroke={palette.get(m.d.entry.name)} x1={xFor(m.weakest)} x2={xFor(m.weakest)}
            y1={yFor(m.interval[0])} y2={yFor(m.interval[1])} />}
          <circle className="point" cx={xFor(m.weakest)} cy={yFor(m.cai)} r={8} fill={palette.get(m.d.entry.name)}
            onMouseEnter={(e) => onModel(e, m.d, m.mine)} onMouseMove={(e) => onModel(e, m.d, m.mine)}
            onClick={() => { const [model, architecture] = m.d.entry.name.split(" · "); location.assign(`./model.html?${new URLSearchParams({ version: versionId, model, ...(architecture ? { architecture } : {}) })}`); }} />
        </g>)}
      </svg>
    </figure>
  );
}

function ArchiveCard({ version }: { version: BenchmarkVersion }) {
  const rankBy = version.rankBy ?? version.metrics[0]?.key;
  const rankMetric = version.metrics.find((m) => m.key === rankBy) ?? version.metrics[0];
  const derived = version.results.map(derive);
  const ranks = computeRanks(derived, rankBy, rankMetric.direction);
  const sorted = [...derived].sort(
    (a, b) => (ranks.get(a.entry.name) ?? Infinity) - (ranks.get(b.entry.name) ?? Infinity),
  );

  return (
    <section className="card">
      <div className="card-head">
        <h2>{version.label}</h2>
        <p>
          Updated {version.updated} · {version.results.length} entries
        </p>
        <a className="archive-link" href={`?version=${encodeURIComponent(version.id)}`}>
          Explore this version →
        </a>
      </div>

      <div className="table-wrap">
        <table className="results-table">
          <thead>
            <tr>
              <th className="col-rank">Rank</th>
              <th>Model</th>
              <th className="col-provider">Provider</th>
              {version.metrics.map((metric, index) => (
                <th
                  key={metric.key}
                  className={`col-metric ${index === 0 ? "metric-start" : ""}`}
                  data-hint={metricHint(metric)}
                >
                  {metric.label}
                  <span className="dir">{metric.direction === "lower" ? "↓" : "↑"}</span>
                </th>
              ))}
              {USAGE_COLUMNS.map((column) => (
                <th key={column.key} className="col-usage" scope="col" data-hint={METRIC_HINT[column.key] ?? column.description}>{column.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((d) => {
              const rank = ranks.get(d.entry.name) ?? 0;
              return (
                <tr key={d.entry.name}>
                  <td>
                    <span className={medalClass(rank)}>{rank}</span>
                  </td>
                  <td>
                    <div className="model-cell">
                      {d.entry.url ? (
                        <a className="row-name" href={d.entry.url} target="_blank" rel="noreferrer">
                          {d.entry.name}
                        </a>
                      ) : (
                        <span className="row-name">{d.entry.name}</span>
                      )}
                      {d.entry.notes ? <span className="note">{d.entry.notes}</span> : null}
                    </div>
                  </td>
                  <td className="col-provider"><ProviderLogo provider={d.entry.provider} /></td>
                  {version.metrics.map((metric, index) => {
                    const value = d.rates[metric.key];
                    return (
                      <td
                        key={metric.key}
                        className={`col-metric num ${index === 0 ? "metric-start" : ""}`}
                      >
                        <MetricScore value={value} metric={metric} />
                      </td>
                    );
                  })}
                  <UsageCells entry={d.entry} />
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function App() {
  const benchmark = data.benchmarks[0];
  const [selection, setSelection] = useState(selectionFromUrl);
  const versionIndex = benchmark.versions.findIndex((item) => item.id === selection.versionId);
  const version = benchmark.versions[versionIndex];
  // rank changes only between versions of the same kind (company runs vs. scenario runs)
  const olderVersion = version.results.length ? benchmark.versions[versionIndex + 1] : undefined;
  const previousVersion = olderVersion && isCompanyVersion(olderVersion) === isCompanyVersion(version) ? olderVersion : undefined;
  const view = selection.view;
  const availableCompanies = useMemo(() => companyIds(version), [version]);
  const selectedCompanyId = selection.companies?.length === 1 ? selection.companies[0] : null;
  const companySelectionKey = JSON.stringify(selection.companies);
  const modelOptions = [...new Set(version.results.map((entry) => entryIdentity(entry).model))].sort().map((name) => ({ id: name, label: name }));
  const metricOptions = [
    ...version.metrics.map((metric) => ({ id: metric.key, label: metric.label, description: metric.description })),
    ...USAGE_COLUMNS.map((column) => ({ id: column.key, label: column.label, description: column.description })),
  ];
  const displayedMetrics = version.metrics.filter((metric) => selection.metrics === null || selection.metrics.includes(metric.key));
  const displayedUsage = USAGE_COLUMNS.filter((column) => selection.metrics === null || selection.metrics.includes(column.key));


  function changeSelection(next: typeof selection) {
    const nextVersion = benchmark.versions.find((item) => item.id === next.versionId) ?? benchmark.versions[0];
    next = { ...next, versionId: nextVersion.id, companies: next.companies === null ? null : next.companies.filter((company) => companyIds(nextVersion).includes(company)) };
    if (JSON.stringify(next) === JSON.stringify(selection)) return;
    const url = new URL(window.location.href);
    url.searchParams.set("version", next.versionId);
    url.searchParams.set("view", next.view);
    url.searchParams.delete("company");
    writeComparison(url.searchParams, "companies", next.companies);
    writeComparison(url.searchParams, "series", next.series);
    writeComparison(url.searchParams, "models", next.models);
    writeComparison(url.searchParams, "metrics", next.metrics);
    window.history.pushState(null, "", url);
    setSelection(next);
    setTooltip(null);
  }

  function changeComparison(changes: Record<string, string | string[] | null>) {
    const url = new URL(window.location.href);
    if ("companies" in changes) url.searchParams.delete("company");
    for (const [key, value] of Object.entries(changes)) {
      if (Array.isArray(value)) writeComparison(url.searchParams, key, value);
      else if (value === null) url.searchParams.delete(key);
      else url.searchParams.set(key, value);
    }
    url.searchParams.set("view", "compare");
    url.searchParams.set("version", version.id);
    history.pushState(null, "", url);
    setSelection(selectionFromUrl());
  }
  function comparisonAnswerHref(entry: EntryResult) {
    const company = entry.companies?.find((company) => company.id === selectedCompanyId)?.id ?? entry.companies?.[0]?.id;
    return `./model.html?${new URLSearchParams({ version: version.id, ...entryIdentity(entry), ...(company ? { company } : {}) })}`;
  }

  useEffect(() => {
    const sync = () => {
      setSelection(selectionFromUrl());
      setTooltip(null);
    };
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  const rankBy = version.rankBy ?? version.metrics[0]?.key;
  const rankMetric = version.metrics.find((m) => m.key === rankBy) ?? version.metrics[0];

  const [sortKey, setSortKey] = useState<SortKey>("rank");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [tooltip, setTooltip] = useState<Tooltip | null>(null);

  useEffect(() => {
    setSortKey("rank");
    setSortDir("asc");
    setTooltip(null);
  }, [version.id, companySelectionKey, rankBy]);
  const isGuidePage = window.location.pathname.endsWith("/guide.html");
  const guideHref = (section = "") => `./guide.html?version=${encodeURIComponent(version.id)}${selectedCompanyId ? `&company=${encodeURIComponent(selectedCompanyId)}` : ""}${section ? `#guide-${section}` : ""}`;

  useEffect(() => {
    const redirectLegacyGuide = () => {
      if (!isGuidePage && /^#guide(?:-|$)/.test(window.location.hash)) {
        const section = window.location.hash.slice(7);
        window.location.replace(`./guide.html${window.location.search}${section ? `#guide-${section === "bar" ? "table" : section}` : ""}`);
      }
    };
    redirectLegacyGuide();
    window.addEventListener("hashchange", redirectLegacyGuide);
    return () => window.removeEventListener("hashchange", redirectLegacyGuide);
  }, [isGuidePage]);

  const [theme, setTheme] = useState<"dark" | "light">(() => {
    if (typeof window === "undefined") return "dark";
    return window.localStorage.getItem("theme") === "light" ? "light" : "dark";
  });
  const [showArchive, setShowArchive] = useState(
    () => typeof window !== "undefined" && window.location.hash === "#archive",
  );

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem("theme", theme);
  }, [theme]);

  useEffect(() => {
    const sync = () => setShowArchive(window.location.hash === "#archive");
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  const derived = useMemo(() => entriesForCompanies(version, view === "positioning" ? null : selection.companies).map(derive), [version, view, companySelectionKey]);

  const ranks = useMemo(
    () => computeRanks(derived, rankBy, rankMetric.direction),
    [derived, rankBy, rankMetric.direction],
  );

  const previousRanks = useMemo(() => {
    if (!previousVersion) return null;
    const prevRankBy = previousVersion.rankBy ?? previousVersion.metrics[0]?.key;
    const prevRankMetric =
      previousVersion.metrics.find((m) => m.key === prevRankBy) ?? previousVersion.metrics[0];
    const entries = entriesForCompanies(previousVersion, selection.companies);
    return entries.length > 0 ? computeRanks(entries.map(derive), prevRankBy, prevRankMetric.direction) : null;
  }, [previousVersion, companySelectionKey]);

  function rankDelta(name: string): number | "new" | null {
    if (!previousRanks) return null;
    const before = previousRanks.get(name);
    if (before === undefined) return "new";
    const now = ranks.get(name) ?? 0;
    return before - now;
  }

  const compared = useMemo(() => derived.filter((d) => selection.models === null || selection.models.includes(entryIdentity(d.entry).model)), [derived, selection.models]);
  const visible = useMemo(
    () => compared.filter((d) => selection.series === null || selection.series.includes(d.entry.name)),
    [compared, selection.series],
  );
  const metricSelectionKey = JSON.stringify(selection.metrics);
  useEffect(() => {
    if (selection.metrics === null) return;
    const keys = [...version.metrics.map((metric) => metric.key), ...USAGE_COLUMNS.map((column) => column.key)].filter((key) => selection.metrics!.includes(key));
    if (keys.length === 1 || (keys.length > 0 && !["rank", "name", "provider", "architecture", ...keys].includes(sortKey))) {
      const key = keys[0];
      setSortKey(key);
      setSortDir(version.metrics.find((metric) => metric.key === key)?.direction === "higher" ? "desc" : "asc");
    }
  }, [metricSelectionKey, version.id, companySelectionKey]);

  const rows = useMemo(() => {
    const dir = sortDir === "asc" ? 1 : -1;
    return [...compared].sort((a, b) => {
      if (sortKey === "rank") {
        return ((ranks.get(a.entry.name) ?? Infinity) - (ranks.get(b.entry.name) ?? Infinity)) * dir;
      }
      if (sortKey === "name") return a.entry.name.localeCompare(b.entry.name) * dir;
      if (sortKey === "architecture") {
        return entryIdentity(a.entry).architecture.localeCompare(entryIdentity(b.entry).architecture) * dir;
      }
      if (sortKey === "provider") return a.entry.provider.localeCompare(b.entry.provider) * dir;
      const usageColumn = USAGE_COLUMNS.find((column) => column.key === sortKey);
      if (usageColumn) {
        const left = usageValue(a.entry, usageColumn.key);
        const right = usageValue(b.entry, usageColumn.key);
        if (left === null) return right === null ? 0 : 1;
        if (right === null) return -1;
        return (left - right) * dir;
      }
      return ((a.rates[sortKey] ?? -Infinity) - (b.rates[sortKey] ?? -Infinity)) * dir;
    });
  }, [compared, sortKey, sortDir, ranks]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    if (key === "rank" || key === "name" || key === "provider" || key === "architecture" || USAGE_COLUMNS.some((column) => column.key === key)) {
      setSortDir("asc");
      return;
    }
    const metric = version.metrics.find((m) => m.key === key);
    setSortDir(metric?.direction === "lower" ? "asc" : "desc");
  }

  function ariaSort(key: SortKey): "ascending" | "descending" | "none" {
    return sortKey === key ? (sortDir === "asc" ? "ascending" : "descending") : "none";
  }

  function sortIndicator(key: SortKey): string {
    if (sortKey !== key) return "";
    return sortDir === "asc" ? "↑" : "↓";
  }

  function buildEntryTooltip(event: MouseEvent, d: Derived, extra?: TooltipLine): void {
    const lines: TooltipLine[] = [
      ...version.metrics.filter((metric) => d.rates[metric.key] !== undefined)
        .map((metric) => ({ label: metric.label, value: formatMetric(d.rates[metric.key], metric) })),
      ...countLines(d.entry.counts),
    ];
    if (extra) lines.push(extra);
    setTooltip({
      x: event.clientX,
      y: event.clientY,
      title: d.entry.name,
      subtitle: d.entry.provider,
      lines,
    });
  }

  function buildCellTooltip(event: MouseEvent, d: Derived, metric: Metric): void {
    const value = d.rates[metric.key] ?? 0;
    const lines: TooltipLine[] = [
      { label: "Score", value: formatMetric(d.rates[metric.key], metric) },
      ...(d.entry.intervals?.[metric.key] ? [{ label: "95% interval",
        value: d.entry.intervals[metric.key].map((v) => formatMetric(v, metric)).join(" – ") }] : []),
      { label: "Rank", value: `#${ranks.get(d.entry.name) ?? "—"}` },
      ...countLines(d.entry.counts),
    ];
    if (metric.formula) lines.push({ label: "Formula", value: metric.formula });
    if (metric.description) lines.push({ label: "About", value: metric.description });
    setTooltip({
      x: event.clientX,
      y: event.clientY,
      title: `${d.entry.name} · ${metric.label}`,
      subtitle: d.entry.provider,
      lines,
    });
  }

  function moveTooltip(event: MouseEvent): void {
    setTooltip((tip) => (tip ? { ...tip, x: event.clientX, y: event.clientY } : tip));
  }

  const pageVersion = benchmark.versions.find((item) => item.id === new URLSearchParams(window.location.search).get("version")) ?? benchmark.versions[0];
  if (/\/(companies|model)\.html$/.test(window.location.pathname) && isCompanyVersion(pageVersion)) {
    return <Suspense fallback={<p className="page" role="status">Loading results…</p>}>
      <CompanyResults benchmark={benchmark} version={pageVersion} themeControl={
        <button type="button" className="theme-toggle"
          onClick={() => setTheme((current) => current === "dark" ? "light" : "dark")}
          aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          title={theme === "dark" ? "Light theme" : "Dark theme"}>
          {theme === "dark" ? <MoonIcon /> : <SunIcon />}
        </button>
      } />
    </Suspense>;
  }
  if (/\/(companies|model)\.html$/.test(window.location.pathname)) {
    return <Suspense fallback={<p className="page" role="status">Loading companies…</p>}>
      <CompanyExplorer benchmark={benchmark} themeControl={
        <button type="button" className="theme-toggle"
          onClick={() => setTheme((current) => current === "dark" ? "light" : "dark")}
          aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          title={theme === "dark" ? "Light theme" : "Dark theme"}>
          {theme === "dark" ? <MoonIcon /> : <SunIcon />}
        </button>
      } />
    </Suspense>;
  }

  if (isGuidePage) {
    return (
      <div className="page leaderboard-page guide-page">
        <header className="hero leaderboard-hero">
          <div className="leaderboard-header">
            <SiteBrand name={benchmark.name} />
            <div className="leaderboard-tools">
              <RefreshButton />
              <button
                type="button"
                className="theme-toggle"
                onClick={() => setTheme((current) => current === "dark" ? "light" : "dark")}
                aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
                title={theme === "dark" ? "Light theme" : "Dark theme"}
              >
                {theme === "dark" ? <MoonIcon /> : <SunIcon />}
              </button>
            </div>
          </div>
        </header>
        <Guide metrics={version.metrics} episodes={episodeSummary(selectedCompanyId ?? version.label, derived)} versionId={version.id} />
        <footer className="footer"><span>© 2026 unhuman-bench</span></footer>
      </div>
    );
  }

  if (showArchive) {
    const archived = benchmark.versions.slice(1);
    return (
      <div className="page">
        <button
          type="button"
          className="theme-toggle"
          onClick={() => setTheme((current) => (current === "dark" ? "light" : "dark"))}
          aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          title={theme === "dark" ? "Light theme" : "Dark theme"}
        >
          {theme === "dark" ? <MoonIcon /> : <SunIcon />}
        </button>

        <header className="hero">
          <h1>
            <SiteBrand name={benchmark.name} />
            <span className="version">Archive</span>
          </h1>
          <p className="meta">
            {archived.length > 0
              ? `${archived.length} past ${archived.length === 1 ? "version" : "versions"}`
              : "No past versions yet"}
            <span className="sep">·</span>
            <a className="archive-link" href="#">
              Back to leaderboard
            </a>
          </p>
        </header>

        {archived.length > 0 ? (
          archived.map((item) => <ArchiveCard key={item.id} version={item} />)
        ) : (
          <p className="empty">There are no archived versions for this benchmark.</p>
        )}

        <footer className="footer">
          <span>© 2026 unhuman-bench</span>
        </footer>
      </div>
    );
  }

  return (
    <div className="page leaderboard-page">
      <SiteHeader name={benchmark.name} theme={theme}
        onToggleTheme={() => setTheme((current) => current === "dark" ? "light" : "dark")}
        guideHref={guideHref()}>
      <div className="benchmark-select">
        <select
          aria-label="Benchmark version"
          value={version.id}
          onChange={(event) => {
            const target = benchmark.versions.find((item) => item.id === event.target.value);
            if (view === "companies" && isCompanyVersion(target)) window.location.href = `./companies.html?version=${encodeURIComponent(event.target.value)}`;
            else if (event.target.value === "v0.5" && view === "companies") window.location.href = "./example.html?version=v0.5";
            else changeSelection({ ...selection, versionId: event.target.value });
          }}
        >
          {benchmark.versions.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </div>
      <ViewSelector value={view} onChange={(view) => {
        if (view === "companies" && isCompanyVersion(version)) window.location.href = `./companies.html?version=${encodeURIComponent(version.id)}`;
        else if (view === "companies") window.location.href = "./example.html?version=v0.5";
        else changeSelection({ ...selection, view });
      }} />
      {view !== "companies" && selectedCompanyId && <a className="header-link" href={`./companies.html?version=${encodeURIComponent(version.id)}&company=${encodeURIComponent(selectedCompanyId)}`}>Open company</a>}
      </SiteHeader>

      {view === "companies" ? <Suspense fallback={<p role="status">Loading companies…</p>}><CompanyCatalog versionId={version.id} /></Suspense> : view === "table" ? (
        <section className="card" id="leaderboard">
          <div className="card-head comparison-head">
            <h2>
              Leaderboard
              <InfoLink label="the results table" href={guideHref("table")} />
            </h2>
            <Filters>
              <ComparisonPicker label="Companies" options={availableCompanies.map((id) => ({ id, label: id.replace("__", "/") }))} selected={selection.companies} onChange={(companies) => changeSelection({ ...selection, companies })} />
              <ComparisonPicker label="Models" options={modelOptions} selected={selection.models} onChange={(models) => changeSelection({ ...selection, models, series: null })} />
              <ComparisonPicker label="Metrics" options={metricOptions} selected={selection.metrics} onChange={(metrics) => changeSelection({ ...selection, metrics })} />
            </Filters>
          </div>

          {displayedMetrics.length + displayedUsage.length === 0 && <p className="comparison-empty" role="status">Choose a metric above to compare results.</p>}
          <div className="table-wrap">
            <table className="results-table" aria-label={`${benchmark.name} ${version.label} results`}>
              <thead>
                <tr>
                  {isCompanyVersion(version) && <th scope="col">Company</th>}
                  <th className="col-rank" scope="col" aria-sort={ariaSort("rank")}>
                    <button type="button" onClick={() => toggleSort("rank")} title={`${rankMetric.label} rank across all models in this company or benchmark`}>
                      {selection.metrics === null ? "Rank" : `${rankMetric.label} rank`} <span className="arrow">{sortIndicator("rank")}</span>
                    </button>
                  </th>
                  <th scope="col" aria-sort={ariaSort("name")}>
                    <button type="button" onClick={() => toggleSort("name")}>Model <span className="arrow">{sortIndicator("name")}</span></button>
                  </th>
                  <th className="col-architecture" scope="col" aria-sort={ariaSort("architecture")}>
                    <button type="button" onClick={() => toggleSort("architecture")}>Architecture <span className="arrow">{sortIndicator("architecture")}</span></button>
                  </th>
                  <th className="col-provider" scope="col" aria-sort={ariaSort("provider")}>
                    <button type="button" onClick={() => toggleSort("provider")}>Provider <span className="arrow">{sortIndicator("provider")}</span></button>
                  </th>
                  {displayedMetrics.map((metric, index) => (
                    <th key={metric.key} scope="col" aria-sort={ariaSort(metric.key)}
                      className={`col-metric ${index === 0 ? "metric-start" : ""} ${metric.key === rankBy ? "is-active" : ""}`}>
                      <button type="button" onClick={() => toggleSort(metric.key)} data-hint={metricHint(metric)}>
                        {metric.label}
                        <span className="dir">{metric.direction === "lower" ? "↓" : "↑"}</span>
                        <span className="arrow">{sortIndicator(metric.key)}</span>
                      </button>
                    </th>
                  ))}
                  {displayedUsage.map((column) => (
                    <th key={column.key} className="col-usage" scope="col" aria-sort={ariaSort(column.key)}>
                      <button type="button" onClick={() => toggleSort(column.key)} data-hint={METRIC_HINT[column.key] ?? column.description}>
                        {column.label} <span className="arrow">{sortIndicator(column.key)}</span>
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(() => {
                  if (!isCompanyVersion(version)) {
                    return rows.length === 0 ? (
                      <tr><td className="no-results" colSpan={displayedMetrics.length + 4 + displayedUsage.length}>{version.results.length === 0 ? `No model runs recorded for ${version.id} yet.` : "No results match these filters. Select companies and models above."}</td></tr>
                    ) : rows.map((d) => {
                      const rank = ranks.get(d.entry.name) ?? 0;
                      return (
                        <tr key={d.entry.name}>
                          <td><span className="rank-cell"><span className={medalClass(rank)}>{rank}</span>{previousRanks ? <RankDelta delta={rankDelta(d.entry.name)} /> : null}</span></td>
                          <td><div className="model-cell"><a className="row-name" href={`./model.html?${new URLSearchParams({ version: version.id, model: entryIdentity(d.entry).model, architecture: entryIdentity(d.entry).architecture })}`}>{entryIdentity(d.entry).model}</a></div></td>
                          <td className="col-architecture"><a className="architecture-link" href={guideHref("architectures")} title={entryIdentity(d.entry).architecture}><ArchitectureIcon architecture={entryIdentity(d.entry).architecture} /></a></td>
                          <td className="col-provider"><ProviderLogo provider={d.entry.provider} /></td>
                          {displayedMetrics.map((metric, index) => <td key={metric.key} className={`col-metric num ${index === 0 ? "metric-start" : ""} ${metric.key === rankBy ? "is-active" : ""}`} onMouseEnter={(event) => buildCellTooltip(event, d, metric)} onMouseMove={(event) => moveTooltip(event)} onMouseLeave={() => setTooltip(null)}><MetricScore value={d.rates[metric.key]} metric={metric} /></td>)}
                          <UsageCells entry={d.entry} columns={displayedUsage} />
                        </tr>
                      );
                    });
                  }
                  const companies = (selection.companies === null ? availableCompanies : availableCompanies.filter((id) => selection.companies!.includes(id)));
                  const visibleModels = selection.models === null ? null : new Set(selection.models);
                  const blocks = companies.flatMap((companyId) => {
                    const blockRows = version.results.flatMap((entry) => {
                      const identity = entryIdentity(entry);
                      if (visibleModels && !visibleModels.has(identity.model)) return [];
                      const company = entry.companies?.find((item) => item.id === companyId);
                      if (!company) return [];
                      const rowEntry: EntryResult = { ...entry, intervals: undefined, counts: company.counts, usage: company.usage, companyRuns: company.runs, companies: [company] };
                      return [{ d: derive(rowEntry), identity }];
                    }).sort((a, b) => {
                      const dir = sortDir === "asc" ? 1 : -1;
                      if (sortKey === "name") return a.identity.model.localeCompare(b.identity.model) * dir || a.identity.architecture.localeCompare(b.identity.architecture) * dir;
                      if (sortKey === "provider") return a.d.entry.provider.localeCompare(b.d.entry.provider) * dir;
                      if (sortKey === "architecture") return a.identity.architecture.localeCompare(b.identity.architecture) * dir;
                      if (sortKey === "rank") return ((ranks.get(a.d.entry.name) ?? Infinity) - (ranks.get(b.d.entry.name) ?? Infinity)) * dir;
                      const usageColumn = USAGE_COLUMNS.find((column) => column.key === sortKey);
                      const av = usageColumn ? usageValue(a.d.entry, usageColumn.key) : (a.d.rates[sortKey] ?? null);
                      const bv = usageColumn ? usageValue(b.d.entry, usageColumn.key) : (b.d.rates[sortKey] ?? null);
                      if (av === null && bv !== null) return 1;
                      if (bv === null && av !== null) return -1;
                      if (av !== null && bv !== null && av !== bv) return (av - bv) * dir;
                      return a.d.entry.name.localeCompare(b.d.entry.name);
                    });
                    return blockRows.length ? [{ companyId, rows: blockRows }] : [];
                  });
                  if (blocks.length === 0) return <tr><td className="no-results" colSpan={displayedMetrics.length + 5 + displayedUsage.length}>No results match these filters. Select companies and models above.</td></tr>;
                  return blocks.flatMap(({ companyId, rows: blockRows }) => blockRows.map((row, index) => {
                    const rank = ranks.get(row.d.entry.name) ?? 0;
                    const repo = companyId.replace("__", "/");
                    return <tr key={`${companyId}-${row.d.entry.name}`}>
                      {index === 0 ? <td rowSpan={blockRows.length} className="company-group-cell">
                        <a className="row-name" href={`./companies.html?${new URLSearchParams({ version: version.id, company: companyId })}`} title={`Open ${repo}`}>{repo}</a>
                      </td> : null}
                      <td><span className="rank-cell"><span className={medalClass(rank)}>{rank}</span></span></td>
                      <td><div className="model-cell"><a className="row-name" href={`./model.html?${new URLSearchParams({ version: version.id, company: companyId, model: row.identity.model, architecture: row.identity.architecture })}`} title="View this run">{row.identity.model}</a></div></td>
                      <td className="col-architecture"><a className="architecture-link" href={guideHref("architectures")} title={row.identity.architecture}><ArchitectureIcon architecture={row.identity.architecture} /></a></td>
                      <td className="col-provider"><ProviderLogo provider={row.d.entry.provider} /></td>
                      {displayedMetrics.map((metric, index) => <td key={metric.key} className={`col-metric num ${index === 0 ? "metric-start" : ""} ${metric.key === rankBy ? "is-active" : ""}`} onMouseEnter={(event) => buildCellTooltip(event, row.d, metric)} onMouseMove={(event) => moveTooltip(event)} onMouseLeave={() => setTooltip(null)}><MetricScore value={row.d.rates[metric.key]} metric={metric} /></td>)}
                      <UsageCells entry={row.d.entry} columns={displayedUsage} />
                    </tr>;
                  }));
                })()}
              </tbody>
            </table>
          </div>
        </section>      ) : (
        <section className="card">
          <div className="card-head comparison-head">
            <h2>
              Positioning
              <InfoLink label="the positioning plots" href={guideHref("positioning")} />
            </h2>
            <Filters>
              <ComparisonPicker label="Models"
                options={version.results.map((entry) => ({ id: entry.name, label: entry.name, color: palette.get(entry.name) }))}
                selected={selection.models === null && selection.series === null ? null : version.results.filter((entry) =>
                  (selection.models === null || selection.models.includes(entryIdentity(entry).model)) &&
                  (selection.series === null || selection.series.includes(entry.name))).map((entry) => entry.name)}
                onChange={(series) => changeSelection({ ...selection, series,
                  models: series === null ? null : [...new Set(version.results.filter((entry) => series.includes(entry.name)).map((entry) => entryIdentity(entry).model))],
                })} />
            </Filters>
          </div>

          {version.metrics.some((metric) => metric.key === "cai") ? (visible.length > 0 ? (
            <CaiChart derived={visible} versionId={version.id}
              onModel={(event, d) => setTooltip({ x: event.clientX, y: event.clientY, title: d.entry.name.split(" · ")[0],
                subtitle: d.entry.provider, lines: [
                  { label: "CAI", value: pct(d.rates.cai) },
                  ...(d.entry.intervals?.cai ? [{ label: "95% interval", value: d.entry.intervals.cai.map((v) => pct(v)).join(" – ") }] : []),
                  { label: "Open", value: "Click point to view model results" },
                ] })}
              onLevel={(event, key) => { const info = LEVEL_INFO[key]; setTooltip({ x: event.clientX, y: event.clientY, title: info.title, lines: [{ label: "Meaning", value: info.body }] }); }}
              onLeave={() => setTooltip(null)} />
          ) : (
            <p className="empty">No results match these filters. Select models above.</p>
          )) : !version.metrics.some((metric) => metric.key === "far") ? (
            <p className="empty">Positioning plots FAR against FRR and UADR. {version.label} does not measure FAR,
              so there is nothing to plot. See the <a href={`./companies.html?version=${encodeURIComponent(version.id)}`}>results per company</a>.</p>
          ) : visible.length > 0 ? (
            <div className="quad-grid">
              {version.metrics.some((metric) => metric.key === "frr") && <QuadrantChart
                title="Validator space (FAR–FRR)"
                derived={visible}
                xKey="far"
                yKey="frr"
                xLabel="False Acceptance Rate (FAR)"
                yLabel="False Rejection Rate (FRR)"
                zones={VALIDATOR_ZONES}
                ideal={{ x: 0.03, y: 0.03 }}
                onHover={(event, d, zone) => buildEntryTooltip(event, d, { label: "Zone", value: zone.label })}
                onLeave={() => setTooltip(null)}
              />}
              <QuadrantChart
                title="Model space (FAR–UADR)"
                derived={visible}
                xKey="far"
                yKey="uadr"
                xLabel="False Acceptance Rate (FAR)"
                yLabel="Unassisted Acceptable Delivery Rate (UADR)"
                zones={FACTORY_ZONES}
                ideal={{ x: 0.03, y: 0.97 }}
                onHover={(event, d, zone) => buildEntryTooltip(event, d, { label: "Zone", value: zone.label })}
                onLeave={() => setTooltip(null)}
              />
            </div>
          ) : (
            <p className="empty">No results match these filters. Select models above.</p>
          )}
        </section>
      )}


      <SiteFooter versionId={version.id} />

      {tooltip ? (
        <div
          className="tooltip"
          style={{
            left: Math.min(tooltip.x + 16, window.innerWidth - 270),
            top: Math.min(tooltip.y + 16, window.innerHeight - 170),
          }}
        >
          <strong>{tooltip.title}</strong>
          {tooltip.subtitle ? <span className="tooltip-sub">{tooltip.subtitle}</span> : null}
          <dl>
            {tooltip.lines.map((line) => (
              <div key={line.label}>
                <dt>{line.label}</dt>
                <dd>{line.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}

    </div>
  );
}
