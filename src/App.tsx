import { ViewSelector, SITE_VIEWS, type SiteView } from "./ViewSelector";
import { BenchmarkActions } from "./BenchmarkDownload";
import { Filters } from "./Filters";
import { SiteBrand } from "./SiteBrand";
import { SiteHeader, SunIcon, MoonIcon } from "./SiteHeader";
import { LandingHero, LandingSections, SiteFooter } from "./Landing";
import { lazy, Suspense, useEffect, useMemo, useState, type MouseEvent } from "react";
import dataJson from "./data/results.json";
import { ComparisonPicker } from "./ComparisonPicker";
import { readComparison, writeComparison } from "./comparison";
import { Guide, InfoLink } from "./Guide";
import { RefreshButton } from "./RefreshButton";
import { USAGE_COLUMNS, formatMetric, formatUsage, ProviderLogo, derive, MetricScore } from "./result-display";
import { ArchitectureIcon } from "./ArchitectureIcon";
import { entriesForTasks, taskIds, usagePerTask, type UsageKey } from "./tasks";
import { isCompanyVersion } from "./company-version";
import type { BenchmarkVersion, Direction, EntryResult, LeaderboardData, Metric } from "./types";

const publishedData = dataJson as LeaderboardData;
const defaultVersion = publishedData.benchmarks[0].versions[0];
// Keep the existing leaderboard layout available while v0.5 has no recorded runs.
const data: LeaderboardData = {
  benchmarks: publishedData.benchmarks.map(benchmark => ({
    ...benchmark,
    versions: benchmark.versions.some(version => version.id === "v0.5") ? benchmark.versions : [
      { id: "v0.5", label: "v0.5 · Example", updated: "2026-12-15",
        rankBy: defaultVersion.rankBy, metrics: defaultVersion.metrics, results: [] },
      ...benchmark.versions,
    ],
  })),
};
const TaskExplorer = lazy(() => import("./TaskExplorer"));
const CompanyResults = lazy(() => import("./CompanyResults"));
const TaskCatalog = lazy(() => import("./TaskCatalog"));
const RunBenchmark = lazy(() => import("./RunBenchmark"));
const ModelComparison = lazy(() => import("./TaskComparison").then((module) => ({ default: module.TaskComparison })));

type SortDir = "asc" | "desc";
type SortKey = "rank" | "name" | "provider" | "architecture" | (string & {});
type View = SiteView;

function UsageCells({ entry, columns = USAGE_COLUMNS }: { entry: EntryResult; columns?: typeof USAGE_COLUMNS }) {
  return <>{columns.map(({ key, label, description }) => {
    const value = usagePerTask(entry, key);
    const total = entry.usage?.[key];
    const title = value === null
      ? `${label}: not recorded for all episodes.`
      : `${description} Total: ${total?.toLocaleString("en-US")} ${key === "factorySeconds" ? "seconds" : key === "costUsd" ? "USD" : "tokens"}.`;
    return <td key={key} className="col-usage num" title={title}>{formatUsage(value, key)}</td>;
  })}</>;
}

function selectionFromUrl(): { versionId: string; view: View; tasks: string[] | null; models: string[] | null; metrics: string[] | null; series: string[] | null } {
  const params = new URLSearchParams(window.location.search);
  const versions = data.benchmarks[0].versions;
  const version = versions.find((item) => item.id === params.get("version")) ?? defaultVersion;
  const view = SITE_VIEWS.find((item) => item.id === params.get("view"))?.id ?? "table";
  const requestedTask = params.get("task");
  const tasks = params.has("tasks") ? readComparison(params, "tasks", taskIds(version))
    : requestedTask && taskIds(version).includes(requestedTask) ? [requestedTask] : null;
  return { versionId: version.id, view, tasks,
    series: readComparison(params, "series", version.results.map((entry) => entry.name)),
    models: readComparison(params, "models", version.results.map((entry) => entryIdentity(entry).model)),
    metrics: readComparison(params, "metrics", [...version.metrics.map((metric) => metric.key), ...USAGE_COLUMNS.map((column) => column.key)]),
  };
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
                  title={`${metric.description ?? metric.label}${metric.formula ? ` (${metric.formula})` : ""}`}
                >
                  {metric.label}
                  <span className="dir">{metric.direction === "lower" ? "↓" : "↑"}</span>
                </th>
              ))}
              {USAGE_COLUMNS.map((column) => (
                <th key={column.key} className="col-usage" scope="col" title={column.description}>{column.label}</th>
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
  const availableTasks = useMemo(() => taskIds(version), [version]);
  const selectedTaskId = selection.tasks?.length === 1 ? selection.tasks[0] : null;
  const taskSelectionKey = JSON.stringify(selection.tasks);
  const modelOptions = [...new Set(version.results.map((entry) => entryIdentity(entry).model))].sort().map((name) => ({ id: name, label: name }));
  const metricOptions = [
    ...version.metrics.map((metric) => ({ id: metric.key, label: metric.label, description: metric.description })),
    ...USAGE_COLUMNS.map((column) => ({ id: column.key, label: column.label, description: column.description })),
  ];
  const displayedMetrics = version.metrics.filter((metric) => selection.metrics === null || selection.metrics.includes(metric.key));
  const displayedUsage = USAGE_COLUMNS.filter((column) => selection.metrics === null || selection.metrics.includes(column.key));


  function changeSelection(next: typeof selection) {
    const nextVersion = benchmark.versions.find((item) => item.id === next.versionId) ?? benchmark.versions[0];
    next = { ...next, versionId: nextVersion.id, tasks: next.tasks === null ? null : next.tasks.filter((task) => taskIds(nextVersion).includes(task)) };
    if (JSON.stringify(next) === JSON.stringify(selection)) return;
    const url = new URL(window.location.href);
    url.searchParams.set("version", next.versionId);
    url.searchParams.set("view", next.view);
    url.searchParams.delete("task");
    writeComparison(url.searchParams, "tasks", next.tasks);
    writeComparison(url.searchParams, "series", next.series);
    writeComparison(url.searchParams, "models", next.models);
    writeComparison(url.searchParams, "metrics", next.metrics);
    window.history.pushState(null, "", url);
    setSelection(next);
    setTooltip(null);
  }

  function changeComparison(changes: Record<string, string | string[] | null>) {
    const url = new URL(window.location.href);
    if ("tasks" in changes) url.searchParams.delete("task");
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
    const task = entry.tasks?.find((task) => task.id === selectedTaskId)?.id ?? entry.tasks?.[0]?.id;
    return `./model.html?${new URLSearchParams({ version: version.id, ...entryIdentity(entry), ...(task ? { task } : {}) })}`;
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
  }, [version.id, taskSelectionKey, rankBy]);
  const isGuidePage = window.location.pathname.endsWith("/guide.html");
  const isRunPage = window.location.pathname.endsWith("/run.html");
  const guideHref = (section = "") => `./guide.html?version=${encodeURIComponent(version.id)}${selectedTaskId ? `&task=${encodeURIComponent(selectedTaskId)}` : ""}${section ? `#guide-${section}` : ""}`;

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

  const derived = useMemo(() => entriesForTasks(version, selection.tasks).map(derive), [version, taskSelectionKey]);

  const ranks = useMemo(
    () => computeRanks(derived, rankBy, rankMetric.direction),
    [derived, rankBy, rankMetric.direction],
  );

  const previousRanks = useMemo(() => {
    if (!previousVersion) return null;
    const prevRankBy = previousVersion.rankBy ?? previousVersion.metrics[0]?.key;
    const prevRankMetric =
      previousVersion.metrics.find((m) => m.key === prevRankBy) ?? previousVersion.metrics[0];
    const entries = entriesForTasks(previousVersion, selection.tasks);
    return entries.length > 0 ? computeRanks(entries.map(derive), prevRankBy, prevRankMetric.direction) : null;
  }, [previousVersion, taskSelectionKey]);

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
  }, [metricSelectionKey, version.id, taskSelectionKey]);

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
        const left = usagePerTask(a.entry, usageColumn.key);
        const right = usagePerTask(b.entry, usageColumn.key);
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
  if (/\/(tasks|model)\.html$/.test(window.location.pathname) && isCompanyVersion(pageVersion)) {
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
  if (/\/(tasks|model)\.html$/.test(window.location.pathname)) {
    return <Suspense fallback={<p className="page" role="status">Loading tasks…</p>}>
      <TaskExplorer benchmark={benchmark} themeControl={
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
        <Guide metrics={version.metrics} episodes={episodeSummary(selectedTaskId ?? version.label, derived)} />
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
            if (view === "tasks" && isCompanyVersion(target)) window.location.href = `./tasks.html?version=${encodeURIComponent(event.target.value)}`;
            else if (event.target.value === "v0.5" && view === "tasks") window.location.href = "./companies.html?version=v0.5";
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
        if (view === "tasks" && isCompanyVersion(version)) window.location.href = `./tasks.html?version=${encodeURIComponent(version.id)}`;
        else if (view === "tasks") window.location.href = "./companies.html?version=v0.5";
        else if (isRunPage) window.location.href = `./?${new URLSearchParams({ version: version.id, view })}`;
        else changeSelection({ ...selection, view });
      }} />
      {view !== "tasks" && selectedTaskId && <a className="header-link" href={`./tasks.html?version=${encodeURIComponent(version.id)}&task=${encodeURIComponent(selectedTaskId)}`}>Open task</a>}
      </SiteHeader>

      {!isRunPage && (view === "table" && isCompanyVersion(version)
        ? <LandingHero version={version} actions={<BenchmarkActions versionId={version.id} />} />
        : <BenchmarkActions versionId={version.id} />)}
      {isRunPage ? <Suspense fallback={<p role="status">Loading run instructions…</p>}><RunBenchmark key={version.id} version={version} /></Suspense> : view === "tasks" ? <Suspense fallback={<p role="status">Loading tasks…</p>}><TaskCatalog versionId={version.id} /></Suspense> : view === "table" ? (
        <section className="card" id="leaderboard">
          <div className="card-head comparison-head">
            <h2>
              Leaderboard
              <InfoLink label="the results table" href={guideHref("table")} />
            </h2>
            <Filters>
              <ComparisonPicker label="Tasks" options={availableTasks.map((id) => ({ id, label: id }))} selected={selection.tasks} onChange={(tasks) => changeSelection({ ...selection, tasks })} />
              <ComparisonPicker label="Models" options={modelOptions} selected={selection.models} onChange={(models) => changeSelection({ ...selection, models, series: null })} />
              <ComparisonPicker label="Metrics" options={metricOptions} selected={selection.metrics} onChange={(metrics) => changeSelection({ ...selection, metrics })} />
            </Filters>
          </div>

          {previousVersion && previousRanks ? (
            <div className="delta-legend">
              <span>Compared with {previousVersion.label}</span>
              <span>
                <span className="delta up">▲</span> improved
              </span>
              <span>
                <span className="delta down">▼</span> declined
              </span>
              <span>
                <span className="delta new">new</span> not in {previousVersion.label}
              </span>
            </div>
          ) : null}

          {displayedMetrics.length + displayedUsage.length === 0 && <p className="comparison-empty" role="status">Choose a metric above to compare results.</p>}
          <div className="table-wrap">
            <table className="results-table" aria-label={`${benchmark.name} ${version.label}${selectedTaskId ? ` · ${selectedTaskId}` : ""} results`}>
              <thead>
                <tr>
                  <th className="col-rank" scope="col" aria-sort={ariaSort("rank")}>
                    <button type="button" onClick={() => toggleSort("rank")} title={`${rankMetric.label} rank across all models in this task or benchmark`}>
                      {selection.metrics === null ? "Rank" : `${rankMetric.label} rank`} <span className="arrow">{sortIndicator("rank")}</span>
                    </button>
                  </th>
                  <th scope="col" aria-sort={ariaSort("name")}>
                    <button type="button" onClick={() => toggleSort("name")}>
                      Model <span className="arrow">{sortIndicator("name")}</span>
                    </button>
                  </th>
                  <th className="col-architecture" scope="col" aria-sort={ariaSort("architecture")}>
                    <button type="button" onClick={() => toggleSort("architecture")}>
                      Architecture <span className="arrow">{sortIndicator("architecture")}</span>
                    </button>
                  </th>
                  <th className="col-provider" scope="col" aria-sort={ariaSort("provider")}>
                    <button type="button" onClick={() => toggleSort("provider")}>
                      Provider <span className="arrow">{sortIndicator("provider")}</span>
                    </button>
                  </th>
                  {displayedMetrics.map((metric, index) => (
                    <th
                      key={metric.key}
                      scope="col"
                      aria-sort={ariaSort(metric.key)}
                      className={`col-metric ${index === 0 ? "metric-start" : ""} ${
                        metric.key === rankBy ? "is-active" : ""
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleSort(metric.key)}
                        title={`${metric.description ?? metric.label}${metric.formula ? ` (${metric.formula})` : ""}`}
                      >
                        {metric.label}
                        <span className="dir">{metric.direction === "lower" ? "↓" : "↑"}</span>
                        <span className="arrow">{sortIndicator(metric.key)}</span>
                      </button>
                    </th>
                  ))}
                  {displayedUsage.map((column) => (
                    <th key={column.key} className="col-usage" scope="col" aria-sort={ariaSort(column.key)}>
                      <button type="button" onClick={() => toggleSort(column.key)} title={column.description}>
                        {column.label} <span className="arrow">{sortIndicator(column.key)}</span>
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((d) => {
                  const rank = ranks.get(d.entry.name) ?? 0;
                  return (
                    <tr key={d.entry.name}>
                      <td>
                        <span className="rank-cell">
                          <span className={medalClass(rank)}>{rank}</span>
                          {previousRanks ? <RankDelta delta={rankDelta(d.entry.name)} /> : null}
                        </span>
                      </td>
                      <td>
                        <div className="model-cell">
                          <a className="row-name" href={`./model.html?${new URLSearchParams({ version: version.id, ...(selectedTaskId ? { task: selectedTaskId } : {}), model: entryIdentity(d.entry).model, architecture: entryIdentity(d.entry).architecture })}`} title="View model results and switch tasks">{entryIdentity(d.entry).model}</a>
                        </div>
                      </td>
                      <td className="col-architecture">
                        <a
                          className="architecture-link"
                          href={guideHref("architectures")}
                          title={entryIdentity(d.entry).architecture === "self-test"
                            ? "Self-test: the model checks its own code"
                            : entryIdentity(d.entry).architecture === "tester-agent"
                              ? "Tester-agent: a separate agent writes additional tests"
                              : entryIdentity(d.entry).architecture}
                        >
                          <ArchitectureIcon architecture={entryIdentity(d.entry).architecture} />
                        </a>
                      </td>
                      <td className="col-provider"><ProviderLogo provider={d.entry.provider} /></td>
                      {displayedMetrics.map((metric, index) => {
                        const value = d.rates[metric.key];
                        return (
                          <td
                            key={metric.key}
                            className={`col-metric num ${index === 0 ? "metric-start" : ""} ${
                              metric.key === rankBy ? "is-active" : ""
                            }`}
                            onMouseEnter={(event) => buildCellTooltip(event, d, metric)}
                            onMouseMove={(event) => moveTooltip(event)}
                            onMouseLeave={() => setTooltip(null)}
                          >
                            <MetricScore value={value} metric={metric} />
                          </td>
                        );
                      })}
                      <UsageCells entry={d.entry} columns={displayedUsage} />
                    </tr>
                  );
                })}
                {rows.length === 0 ? (
                  <tr>
                    <td className="no-results" colSpan={displayedMetrics.length + 4 + displayedUsage.length}>
                      {version.results.length === 0 ? `No model runs recorded for ${version.id} yet.` : "No results match these filters. Select tasks and models above."}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      ) : view === "compare" ? (
        <section className="task-workspace is-comparing">
          <Suspense fallback={<p className="task-empty" role="status">Loading comparison…</p>}>
            <ModelComparison version={version} taskId={selectedTaskId ?? availableTasks[0] ?? ""}
              query={new URLSearchParams(window.location.search)} selectedTasks={selection.tasks} onChange={changeComparison}
              answerHref={comparisonAnswerHref} onAnswer={(entry) => window.location.assign(comparisonAnswerHref(entry))} />
          </Suspense>
        </section>
      ) : (
        <section className="card">
          <div className="card-head comparison-head">
            <h2>
              Positioning
              <InfoLink label="the positioning plots" href={guideHref("positioning")} />
            </h2>
            <Filters>
              <ComparisonPicker label="Tasks" options={availableTasks.map((id) => ({ id, label: id }))} selected={selection.tasks} onChange={(tasks) => changeSelection({ ...selection, tasks })} />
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

          {!version.metrics.some((metric) => metric.key === "far") ? (
            <p className="empty">Positioning plots FAR against FRR and UADR. {version.label} does not measure FAR,
              so there is nothing to plot. See the <a href={`./tasks.html?version=${encodeURIComponent(version.id)}`}>results per company</a>.</p>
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
            <p className="empty">No results match these filters. Select tasks and models above.</p>
          )}
        </section>
      )}

      {!isRunPage && view === "table" && isCompanyVersion(version) && <LandingSections version={version} />}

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
