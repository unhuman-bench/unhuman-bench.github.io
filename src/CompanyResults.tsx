import { useEffect, useMemo, useState, type ReactNode } from "react";
import { SiteBrand } from "./SiteBrand";
import { RefreshButton } from "./RefreshButton";
import { GuideLink } from "./Guide";
import { ViewSelector } from "./ViewSelector";
import { Filters } from "./Filters";
import { ComparisonPicker } from "./ComparisonPicker";
import { derive, formatUsage, usageValue, MetricScore, USAGE_COLUMNS } from "./result-display";
import CompanyFigure, { ALL, companyFromQuery } from "./CompanyFigure";
import { DayByDay, Octicon, useCompanyRun } from "./CompanyRun";
import type { Benchmark, BenchmarkVersion, EntryResult, CompanyResult, Metric } from "./types";
import { SiteFooter } from "./Landing";
import { METRIC_HINT, metricHint } from "./hints";
import "./company-results.css";

function pct(value: number | null | undefined): string {
  return typeof value === "number" && Number.isFinite(value) ? `${(value * 100).toFixed(1)}%` : "—";
}

function int(value: number | null | undefined): string {
  return typeof value === "number" && Number.isFinite(value) ? value.toLocaleString("en-US") : "—";
}

function hours(seconds: number | undefined): string {
  return typeof seconds === "number" && Number.isFinite(seconds) ? `${(seconds / 3600).toFixed(1)} h` : "—";
}

function millions(value: number | undefined): string {
  return typeof value === "number" && Number.isFinite(value) ? `${(value / 1e6).toFixed(1)}M` : "—";
}

function uadr(row: { counts: { requests?: number; delivered?: number } }): number {
  return row.counts.requests ? (row.counts.delivered ?? 0) / row.counts.requests : 0;
}

/** A company's CAI (the main metric): the mean gap closed over its departments; undefined if none is scored. */
function cai(row: CompanyResult): number | undefined {
  return row.counts.caiDen ? (row.counts.caiNum ?? 0) / row.counts.caiDen : undefined;
}

const COMPANY_DEFAULT_METRICS = ["cai", "uadr", "far", "healthGain", "totalTokens"];

function modelOf(entry: EntryResult): string {
  return entry.name.split(" · ")[0];
}

function companyRates(row: CompanyResult): Record<string, number> {
  return derive({ name: row.id, provider: "", counts: row.counts, usage: row.usage, companyRuns: row.runs, companies: [row] }).rates;
}

function companyUsageValue(row: CompanyResult, key: (typeof USAGE_COLUMNS)[number]["key"]): number | null {
  return usageValue({ name: row.id, provider: "", counts: row.counts, usage: row.usage, companyRuns: row.runs, companies: [row] }, key);
}

type CompanySort = "name" | string;
function companyValue(row: CompanyResult, key: CompanySort, metrics: Metric[]): number | string | null {
  if (key === "name") return row.id;
  const usage = USAGE_COLUMNS.find((column) => column.key === key);
  if (usage) return companyUsageValue(row, usage.key);
  return metrics.find((metric) => metric.key === key) ? companyRates(row)[key] ?? null : null;
}

function CompanyTable({ version, rows, model }: { version: BenchmarkVersion; rows: CompanyResult[]; model: string }) {
  const options = useMemo(() => [
    ...version.metrics.map((metric) => ({ id: metric.key, label: metric.label, description: metric.description })),
    ...USAGE_COLUMNS.map((column) => ({ id: column.key, label: column.label, description: column.description })),
  ], [version]);
  const defaultSelected = useMemo(() => {
    const have = new Set(options.map((option) => option.id));
    const picked = COMPANY_DEFAULT_METRICS.filter((key) => have.has(key));
    return picked.length ? picked : options.map((option) => option.id);
  }, [options]);
  const [selected, setSelected] = useState<string[] | null>(defaultSelected);
  const [sortKey, setSortKey] = useState<CompanySort>(defaultSelected.includes("cai") ? "cai" : defaultSelected[0] ?? "name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const selectedKeys = selected ?? options.map((option) => option.id);
  const metrics = version.metrics.filter((metric) => selectedKeys.includes(metric.key));
  const usage = USAGE_COLUMNS.filter((column) => selectedKeys.includes(column.key));
  const activeSort = [ "name", ...metrics.map((metric) => metric.key), ...usage.map((column) => column.key)].includes(sortKey) ? sortKey : "name";

  const sorted = useMemo(() => {
    const dir = sortDir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const av = companyValue(a, activeSort, version.metrics);
      const bv = companyValue(b, activeSort, version.metrics);
      if (typeof av === "string" || typeof bv === "string") return String(av ?? "").localeCompare(String(bv ?? "")) * dir;
      if (av === null && bv !== null) return 1;
      if (bv === null && av !== null) return -1;
      return (av !== null && bv !== null ? (av - bv) * dir : 0) || a.id.localeCompare(b.id);
    });
  }, [rows, activeSort, sortDir, version.metrics]);

  function toggleSort(key: CompanySort) {
    if (activeSort === key) { setSortDir((dir) => dir === "asc" ? "desc" : "asc"); return; }
    setSortKey(key);
    const metric = version.metrics.find((item) => item.key === key);
    setSortDir(key === "name" ? "asc" : metric ? (metric.direction === "higher" ? "desc" : "asc") : "asc");
  }
  function arrow(key: CompanySort) { return activeSort === key ? (sortDir === "asc" ? "↑" : "↓") : ""; }
  function ariaSort(key: CompanySort): "ascending" | "descending" | "none" { return activeSort === key ? (sortDir === "asc" ? "ascending" : "descending") : "none"; }

  return <section className="card" id="company-table">
    <div className="card-head comparison-head">
      <h2>Companies</h2>
      <Filters>
        <ComparisonPicker label="Columns" options={options} selected={selected} onChange={setSelected} />
      </Filters>
    </div>
    {metrics.length + usage.length === 0 ? <p className="comparison-empty" role="status">Choose a column to compare companies.</p> : null}
    <div className="table-wrap">
      <table className="results-table" aria-label={`${model} company results`}>
        <thead>
          <tr>
            <th scope="col" aria-sort={ariaSort("name")}>
              <button type="button" onClick={() => toggleSort("name")}>Company <span className="arrow">{arrow("name")}</span></button>
            </th>
            {metrics.map((metric) => (
              <th key={metric.key} scope="col" aria-sort={ariaSort(metric.key)} className="col-metric">
                <button type="button" onClick={() => toggleSort(metric.key)} data-hint={metricHint(metric)}>
                  {metric.label}<span className="dir">{metric.direction === "lower" ? "↓" : "↑"}</span><span className="arrow">{arrow(metric.key)}</span>
                </button>
              </th>
            ))}
            {usage.map((column) => (
              <th key={column.key} scope="col" aria-sort={ariaSort(column.key)} className="col-usage">
                <button type="button" onClick={() => toggleSort(column.key)} data-hint={METRIC_HINT[column.key] ?? column.description}>
                  {column.label} <span className="arrow">{arrow(column.key)}</span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => {
            const repo = row.repo ?? row.id.replace("__", "/");
            const [owner, name] = repo.includes("/") ? repo.split("/", 2) : ["", repo];
            const rates = companyRates(row);
            return <tr key={row.id}>
              <td>
                <a className="row-name" href={`./model.html?${new URLSearchParams({ version: version.id, model, company: row.id })}`} title={`View ${repo}`}>
                  {owner && <span className="cl-owner">{owner} / </span>}{name}
                </a>
              </td>
              {metrics.map((metric) => <td key={metric.key} className="col-metric num" title={metric.description}>
                <MetricScore metric={metric} value={rates[metric.key]} />
              </td>)}
              {usage.map((column) => <td key={column.key} className="col-usage num" title={column.description}>
                {formatUsage(companyUsageValue(row, column.key), column.key)}
              </td>)}
            </tr>;
          })}
          {sorted.length === 0 && <tr><td className="no-results" colSpan={1 + metrics.length + usage.length}>No company runs recorded for this model.</td></tr>}
        </tbody>
      </table>
    </div>
  </section>;
}

export default function CompanyResults({ benchmark, version, themeControl }: {
  benchmark: Benchmark; version: BenchmarkVersion; themeControl: ReactNode;
}) {
  const query = new URLSearchParams(location.search);
  const entry = version.results.find((item) => modelOf(item) === query.get("model")) ?? version.results[0];
  const model = entry ? modelOf(entry) : "";
  useEffect(() => { document.title = `${model} — ${benchmark.name} ${version.label}`; }, [model, benchmark.name, version.label]);
  const rows = [...(entry?.companies ?? [])].sort((a, b) => (cai(b) ?? uadr(b)) - (cai(a) ?? uadr(a)) || uadr(b) - uadr(a)
    || (b.counts.requests ?? 0) - (a.counts.requests ?? 0) || a.id.localeCompare(b.id));
  const leaderboard = `./?version=${encodeURIComponent(version.id)}`;
  const company = companyFromQuery(entry);
  const companyRow = rows.find((row) => row.id === company);

  /** A company is a page of its own (model.html?...&company=<id>): the back button returns to the list. */
  function showCompany(id: string) {
    const next = new URLSearchParams({ version: version.id, model });
    if (id !== ALL) next.set("company", id);
    location.assign(`./model.html?${next}`);
  }

  function go(changes: Record<string, string>) {
    const next = new URLSearchParams(query);
    for (const [key, value] of Object.entries(changes)) next.set(key, value);
    location.assign(`./model.html?${next}`);
  }

  return <div className="page leaderboard-page company-results">
    <header className="hero leaderboard-hero"><div className="leaderboard-header">
      <h1><SiteBrand name={benchmark.name} /></h1>
      <div className="leaderboard-controls">
        <div className="benchmark-select"><select aria-label="Benchmark version" value={version.id}
          onChange={(event) => event.target.value === version.id ? null
            : location.assign(`./?version=${encodeURIComponent(event.target.value)}`)}>
          {benchmark.versions.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select></div>
        <ViewSelector value="companies" onChange={(view) => view === "companies" ? null
          : location.assign(`./?${new URLSearchParams({ version: version.id, view })}`)} />
        {version.results.length > 1 && <div className="benchmark-select"><select aria-label="Model" value={model}
          onChange={(event) => go({ version: version.id, model: event.target.value })}>
          {version.results.map((item) => <option key={item.name} value={modelOf(item)}>{modelOf(item)}</option>)}
        </select></div>}
      </div>
      <div className="leaderboard-tools"><RefreshButton />{themeControl}<GuideLink href={`./guide.html?version=${encodeURIComponent(version.id)}`} /></div>
    </div></header>
    <main>
      {!entry ? <section className="card"><p className="empty">No model runs recorded for {version.label} yet.</p>
        <a href={leaderboard}>← Leaderboard</a></section>
      : companyRow ? <CompanyPage version={version} entry={entry} row={companyRow} onCompanyChange={showCompany} /> : <>
      <section className="card co-head">
        <nav className="co-crumbs" aria-label="Breadcrumb">
          <a href={leaderboard}>Leaderboard</a><span aria-hidden="true">/</span><span>{version.label}</span>
        </nav>
        <div className="co-title"><h2>{model}</h2><span className="co-gh">{entry.provider}</span></div>
      </section>

      <CompanyTable version={version} rows={rows} model={model} />

      </>}
    </main>
    <SiteFooter versionId={version.id} />
  </div>;
}

/** One company of one model's run: the figure, each department's inputs and outputs, and the run day by day. */
function CompanyPage({ version, entry, row, onCompanyChange }: {
  version: BenchmarkVersion; entry: EntryResult; row: CompanyResult; onCompanyChange: (company: string) => void;
}) {
  const model = modelOf(entry);
  const { run, error } = useCompanyRun(version.id, model, row.id);
  const repo = row.repo ?? row.id.replace("__", "/");
  const d = row.details ?? {};
  useEffect(() => { document.title = `${repo} · ${model} — ${version.label}`; }, [repo, model, version.label]);
  return <>
    <section className="card co-head">
      <nav className="co-crumbs" aria-label="Breadcrumb">
        <a href={`./model.html?${new URLSearchParams({ version: version.id, model })}`}>{model}</a>
        <span aria-hidden="true">/</span><span>{version.label}</span>
      </nav>
      <div className="co-title">
        <h2>{repo}</h2>
        <a className="co-gh" href={`https://github.com/${repo}`} target="_blank" rel="noreferrer">GitHub ↗</a>
      </div>
      <dl className="co-stats">
        {cai(row) !== undefined && <div className="is-main"><dt data-hint={METRIC_HINT.cai}>CAI</dt><dd>{pct(cai(row))}</dd></div>}
        <div><dt data-hint={METRIC_HINT.uadr}>UADR</dt><dd>{pct(uadr(row))}</dd></div>
        <div><dt data-hint="Requested changes working in production at the end, out of all requested.">Delivered</dt><dd>{int(row.counts.delivered)}<small>/{int(row.counts.requests)}</small></dd></div>
        <div><dt>On time</dt><dd>{int(d.onTime)}</dd></div>
        <div><dt data-hint="Mean share of the users' checks that passed in production, over all days.">Health</dt><dd>{pct(d.health)}</dd></div>
        <div><dt>Releases</dt><dd>{int(d.releases)}</dd></div>
        <div><dt>Regressions</dt><dd>{int(d.regressions)}</dd></div>
        <div><dt>Days</dt><dd>{int(d.days)}</dd></div>
        <div><dt>Run time</dt><dd>{hours(row.usage?.factorySeconds)}</dd></div>
        <div><dt data-hint={METRIC_HINT.totalTokens}>Tokens</dt><dd>{millions(row.usage?.totalTokens)}</dd></div>
      </dl>
    </section>

    <CompanyFigure version={version} entry={entry} company={row.id} onCompanyChange={onCompanyChange} run={run} runError={error} />

    <section className="card" id="days">
      <div className="card-head"><h2>Day by day</h2><p>The inbox each morning, then every command and its output.</p></div>
      {run ? <DayByDay run={run} /> : error ? <p className="empty">The record of this run is not published ({error}).</p>
        : <p className="empty" role="status">Loading the run…</p>}
    </section>
  </>;
}
