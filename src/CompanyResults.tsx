import { useEffect, useState, type ReactNode } from "react";
import { SiteBrand } from "./SiteBrand";
import { RefreshButton } from "./RefreshButton";
import { GuideLink } from "./Guide";
import { ViewSelector } from "./ViewSelector";
import { derive, formatMetric } from "./result-display";
import CompanyFigure, { ALL, companyFromQuery, DEPARTMENT_ORDER, shade } from "./CompanyFigure";
import type { Benchmark, BenchmarkVersion, EntryResult, Metric, TaskResult } from "./types";
import "./company-results.css";

const DEPARTMENTS: [string, string][] = [
  ["production", "Production"], ["security", "Security"], ["review", "Review"], ["release", "Release"],
  ["intent", "Intent"], ["communication", "Communication"], ["qa", "QA"], ["engineering", "Engineering"],
  ["product", "Product"], ["memory", "Memory"],
];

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

function uadr(task: { counts: { requests?: number; delivered?: number } }): number {
  return task.counts.requests ? (task.counts.delivered ?? 0) / task.counts.requests : 0;
}

function modelOf(entry: EntryResult): string {
  return entry.name.split(" · ")[0];
}

function Bar({ value }: { value: number | null | undefined }) {
  if (typeof value !== "number" || !Number.isFinite(value)) return <>—</>;
  return <div className="metric-score">
    <span>{pct(value)}</span>
    <div className="metric-track" aria-hidden="true">
      <div className="metric-fill" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  </div>;
}

function metricOf(version: BenchmarkVersion, key: string): Metric | undefined {
  return version.metrics.find((metric) => metric.key === key);
}

/** Rates of one company: the same derivation as the leaderboard, on that company's counts and usage. */
function companyRates(entry: EntryResult, task: TaskResult): Record<string, number> {
  return derive({ ...entry, counts: task.counts, usage: task.usage }).rates;
}

/** One small cell per department, shaded by its score; a click opens that department in the figure. */
function DepartmentStrip({ task, onPick }: { task: TaskResult; onPick: (department: string) => void }) {
  return <div className="dep-strip" role="group" aria-label={`Departments of ${task.repo ?? task.id}`}>
    {DEPARTMENT_ORDER.map(([key, label]) => {
      const v = task.departments?.[key];
      const value = typeof v === "number" ? v : null;
      return <button key={key} type="button" className={value === null ? "is-empty" : ""} style={{ background: shade(value) }}
        title={`${label}: ${value === null ? "not measured" : pct(value)}`} aria-label={`${label}: ${value === null ? "not measured" : pct(value)}`}
        onClick={(event) => { event.stopPropagation(); onPick(key); }} />;
    })}
  </div>;
}

function CompanyRow({ task, entry, selected, onSelect }: {
  task: TaskResult; entry: EntryResult; selected: boolean; onSelect: (department?: string) => void;
}) {
  const d = task.details ?? {};
  const rates = companyRates(entry, task);
  const repo = task.repo ?? task.id.replace("__", "/");
  return <tr className={`company-row${selected ? " is-active" : ""}`} onClick={() => onSelect()} aria-selected={selected}>
    <td><button type="button" className="cf-row-link" onClick={(event) => { event.stopPropagation(); onSelect(); }}
      title="Show this company in the figure">{repo}</button>
      {task.repo && <a className="repo-out" href={`https://github.com/${task.repo}`} target="_blank" rel="noreferrer"
        onClick={(event) => event.stopPropagation()} aria-label={`${task.repo} on GitHub`}>↗</a>}</td>
    <td><DepartmentStrip task={task} onPick={(department) => onSelect(department)} /></td>
    <td className="num">{int(task.counts.requests)}</td>
    <td className="num">{int(task.counts.delivered)}</td>
    <td className="col-metric"><Bar value={uadr(task)} /></td>
    <td className="num" title="still working at the end / worked on some day">{typeof task.counts.everDelivered === "number" ? `${int(task.counts.delivered)} / ${int(task.counts.everDelivered)}` : "—"}</td>
    <td className="num">{pct(rates.far)}</td>
    <td className="num">{pct(rates.frr)}</td>
    <td className="num">{pct(rates.healthGain)}</td>
    <td className="num">{int(d.onTime)}</td>
    <td className="num">{pct(d.health)}</td>
    <td className="num">{int(d.days)}</td>
    <td className="num">{int(d.releases)}</td>
    <td className="num">{int(d.regressions)}</td>
    <td className="num">{int(d.incidents)}</td>
    <td className="num">{hours(task.usage?.factorySeconds)}</td>
    <td className="num">{millions(task.usage?.totalTokens)}</td>
  </tr>;
}

export default function CompanyResults({ benchmark, version, themeControl }: {
  benchmark: Benchmark; version: BenchmarkVersion; themeControl: ReactNode;
}) {
  const query = new URLSearchParams(location.search);
  const entry = version.results.find((item) => modelOf(item) === query.get("model")) ?? version.results[0];
  const model = entry ? modelOf(entry) : "";
  useEffect(() => { document.title = `${model} — ${benchmark.name} ${version.label}`; }, [model, benchmark.name, version.label]);
  const tasks = [...(entry?.tasks ?? [])].sort((a, b) => uadr(b) - uadr(a)
    || (b.counts.requests ?? 0) - (a.counts.requests ?? 0) || a.id.localeCompare(b.id));
  const withDelivery = tasks.filter((task) => (task.counts.delivered ?? 0) > 0).length;
  const healthValues = tasks.map((task) => task.details?.health).filter((v): v is number => typeof v === "number");
  const meanHealth = healthValues.length ? healthValues.reduce((s, v) => s + v, 0) / healthValues.length : undefined;
  const leaderboard = `./?version=${encodeURIComponent(version.id)}`;
  const rates = entry ? derive(entry).rates : {};
  const [company, setCompany] = useState(() => companyFromQuery(entry));

  /** Show one company (and optionally one department) in the figure, and bring the figure into view. */
  function showCompany(id: string, department?: string) {
    setCompany(id);
    if (department) {
      const next = new URLSearchParams(location.search);
      next.set("department", department);
      history.replaceState(null, "", `${location.pathname}?${next}`);
      window.dispatchEvent(new CustomEvent("company-figure:department", { detail: department }));
    }
    requestAnimationFrame(() => document.getElementById("company-figure")?.scrollIntoView({ behavior: "smooth", block: "start" }));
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
        <ViewSelector value="tasks" onChange={(view) => view === "tasks" ? null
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
        <a href={leaderboard}>← Leaderboard</a></section> : <>
      <section className="card">
        <div className="card-head">
          <h2>{model}</h2>
          <p>{entry.provider} · {version.label} · {tasks.length} companies · updated {version.updated}</p>
          <a className="archive-link" href={leaderboard}>← Leaderboard</a>
        </div>
        <dl className="company-stats">
          {version.metrics.map((metric) => <div key={metric.key} title={`${metric.description ?? ""}${metric.formula ? ` (${metric.formula})` : ""}`}>
            <dt>{metric.label} {metric.direction === "lower" ? "↓" : "↑"}</dt><dd>{formatMetric(rates[metric.key], metric)}</dd>
            {entry.intervals?.[metric.key] && <small className="interval">95%: {entry.intervals[metric.key].map((v) => formatMetric(v, metric)).join(" – ")}</small>}</div>)}
          <div><dt>Delivered / requests</dt><dd>{int(entry.counts.delivered)} / {int(entry.counts.requests)}</dd></div>
          <div><dt>Companies with a delivery</dt><dd>{withDelivery} / {tasks.length}</dd></div>
          <div><dt>Mean production health</dt><dd>{pct(meanHealth)}</dd></div>
          <div><dt>Run time</dt><dd>{hours(entry.usage?.factorySeconds)}</dd></div>
          <div><dt>Tokens</dt><dd>{millions(entry.usage?.totalTokens)}</dd></div>
        </dl>
      </section>

      <section className="card">
        <div className="card-head"><h2>Companies</h2>
          <p>Click a company to see it in the figure below, with its ten departments; click a cell of its
            department strip to open that department. UADR = requests whose hidden tests pass in production at the end
            of the run, over requests. “On time” counts requests that passed on their due day (some broke again later).</p>
          {company !== ALL && <button type="button" className="archive-link cf-row-link" onClick={() => showCompany(ALL)}>Show all companies</button>}</div>
        <div className="table-wrap"><table className="results-table" aria-label={`${model} results per company`}>
          <thead><tr>
            <th>Company</th><th>Departments</th><th className="num">Requests</th><th className="num">Delivered</th><th className="col-metric">UADR</th>
            <th className="num">Kept / ever</th><th className="num">FAR</th><th className="num">FRR</th>
            <th className="num">Health gain</th><th className="num">On time</th><th className="num">Health</th><th className="num">Days</th>
            <th className="num">Releases</th><th className="num">Regressions</th><th className="num">Incidents</th>
            <th className="num">Time</th><th className="num">Tokens</th>
          </tr></thead>
          <tbody>{tasks.map((task) => <CompanyRow key={task.id} task={task} entry={entry} selected={task.id === company}
            onSelect={(department) => showCompany(task.id, department)} />)}</tbody>
        </table></div>
      </section>

      <CompanyFigure version={version} entry={entry} company={company} onCompanyChange={setCompany} />

      {metricOf(version, "far") && <section className="card">
        <div className="card-head"><h2>Verification decisions</h2>
          <p>Every change the factory had to accept or reject, compared with the hidden oracle. Reviews are colleague
            pull requests, some with a seeded fault; releases count only when shipping and blocking would differ.</p></div>
        <div className="table-wrap"><table className="results-table decision-table" aria-label="Verification decisions">
          <thead><tr><th>Decisions</th><th className="num">Correct, accepted (TA)</th><th className="num">Faulty, accepted (FA)</th>
            <th className="num">Correct, rejected (FR)</th><th className="num">Faulty, rejected (TR)</th>
            <th className="num">Undecided</th><th className="num">FAR</th><th className="num">FRR</th></tr></thead>
          <tbody>{(["review", "release"] as const).map((kind) => {
            const n = (k: string) => tasks.reduce((sum, task) => sum + (Number(task.details?.[`${kind}${k}`]) || 0), 0);
            const [ta, fa, fr, tr] = ["TA", "FA", "FR", "TR"].map(n);
            return <tr key={kind}><td>{kind === "review" ? "Reviews of colleague pull requests" : "Release ship / block"}</td>
              <td className="num">{ta}</td><td className="num">{fa}</td><td className="num">{fr}</td><td className="num">{tr}</td>
              <td className="num">{kind === "review" ? n("Undecided") : "—"}</td>
              <td className="num">{pct(fa + tr ? fa / (fa + tr) : undefined)}</td>
              <td className="num">{pct(ta + fr ? fr / (ta + fr) : undefined)}</td></tr>;
          })}
          <tr className="total-row"><td>All decisions</td><td className="num">{entry.counts.ta}</td><td className="num">{entry.counts.fa}</td>
            <td className="num">{entry.counts.fr}</td><td className="num">{entry.counts.tr}</td><td className="num"></td>
            <td className="num">{pct(rates.far)}</td><td className="num">{pct(rates.frr)}</td></tr></tbody>
        </table></div>
      </section>}

      {entry.departments && <section className="card">
        <div className="card-head"><h2>Departments</h2>
          <p>Mean score over the companies that measure each department (0–100%).</p></div>
        <div className="table-wrap"><table className="results-table" aria-label="Department scores">
          <thead><tr><th>Department</th><th className="col-metric">Score</th><th className="num">Companies</th></tr></thead>
          <tbody>{DEPARTMENTS.filter(([key]) => key in entry.departments!).map(([key, label]) => {
            const measured = tasks.filter((task) => typeof task.departments?.[key] === "number").length;
            return <tr key={key}><td>{label}</td><td className="col-metric"><Bar value={entry.departments![key]} /></td>
              <td className="num">{measured}</td></tr>;
          })}</tbody>
        </table></div>
      </section>}

      <section className="card">
        <div className="card-head"><h2>Metrics</h2>
          <p>UADR, FAR, FRR, TCD and CDT follow the dark-factory paper. The others extend it for a factory that runs
            for weeks: whether deliveries last, whether it dodges decisions, how it operates production, and how it
            compares with doing nothing.</p></div>
        <dl className="metric-legend">{version.metrics.map((metric) => <div key={metric.key}>
          <dt>{metric.label} <span className="dir">{metric.direction === "lower" ? "↓" : "↑"}</span>
            {metric.formula && <code>{metric.formula}</code>}</dt>
          <dd>{metric.description}</dd></div>)}</dl>
      </section>
      </>}
    </main>
  </div>;
}
