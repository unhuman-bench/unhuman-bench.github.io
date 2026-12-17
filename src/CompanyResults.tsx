import { useEffect, useState, type ReactNode } from "react";
import { SiteBrand } from "./SiteBrand";
import { RefreshButton } from "./RefreshButton";
import { GuideLink } from "./Guide";
import { ViewSelector } from "./ViewSelector";
import { derive, formatMetric } from "./result-display";
import CompanyFigure, { ALL, companyFromQuery } from "./CompanyFigure";
import { DayByDay, Octicon, useCompanyRun } from "./CompanyRun";
import type { Benchmark, BenchmarkVersion, EntryResult, Metric, TaskResult } from "./types";
import { SiteFooter } from "./Landing";
import { METRIC_HINT, metricHint } from "./hints";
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

/** A company's CAI (the main metric): the mean gap closed over its departments; undefined if none is scored. */
function cai(task: TaskResult): number | undefined {
  return task.counts.caiDen ? (task.counts.caiNum ?? 0) / task.counts.caiDen : undefined;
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

function CompanyItem({ task, href }: { task: TaskResult; href: string }) {
  const d = task.details ?? {};
  const repo = task.repo ?? task.id.replace("__", "/");
  const [owner, name] = repo.includes("/") ? repo.split("/", 2) : ["", repo];
  const value = cai(task) ?? uadr(task);
  return <li className="cl-item">
    <a href={href} className="cl-link">
      <Octicon name="repo" className="cl-icon" />
      <div className="cl-text">
        <div className="cl-name">{owner && <span className="cl-owner">{owner} / </span>}<strong>{name}</strong></div>
        <div className="cl-meta">
          <span>{int(d.days)} days</span>
          <span><span className={`cl-dot${(d.health ?? 0) < 0.9 ? " is-low" : ""}`} />{pct(d.health)} healthy</span>
          <span>{int(d.releases)} releases</span>
          <span>{int(task.counts.delivered)}/{int(task.counts.requests)} delivered</span>
        </div>
      </div>
      <div className="cl-score">
        <span className={value > 0 ? "" : "is-zero"}>{pct(value)}</span>
        <div className="cl-track" aria-hidden="true"><div style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} /></div>
      </div>
    </a>
  </li>;
}

export default function CompanyResults({ benchmark, version, themeControl }: {
  benchmark: Benchmark; version: BenchmarkVersion; themeControl: ReactNode;
}) {
  const query = new URLSearchParams(location.search);
  const entry = version.results.find((item) => modelOf(item) === query.get("model")) ?? version.results[0];
  const model = entry ? modelOf(entry) : "";
  useEffect(() => { document.title = `${model} — ${benchmark.name} ${version.label}`; }, [model, benchmark.name, version.label]);
  const tasks = [...(entry?.tasks ?? [])].sort((a, b) => (cai(b) ?? uadr(b)) - (cai(a) ?? uadr(a)) || uadr(b) - uadr(a)
    || (b.counts.requests ?? 0) - (a.counts.requests ?? 0) || a.id.localeCompare(b.id));
  const withDelivery = tasks.filter((task) => (task.counts.delivered ?? 0) > 0).length;
  const healthValues = tasks.map((task) => task.details?.health).filter((v): v is number => typeof v === "number");
  const meanHealth = healthValues.length ? healthValues.reduce((s, v) => s + v, 0) / healthValues.length : undefined;
  const leaderboard = `./?version=${encodeURIComponent(version.id)}`;
  const rates = entry ? derive(entry).rates : {};
  const company = companyFromQuery(entry);
  const companyTask = tasks.find((task) => task.id === company);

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
        <a href={leaderboard}>← Leaderboard</a></section>
      : companyTask ? <CompanyPage version={version} entry={entry} task={companyTask} onCompanyChange={showCompany} /> : <>
      <section className="card co-head">
        <nav className="co-crumbs" aria-label="Breadcrumb">
          <a href={leaderboard}>Leaderboard</a><span aria-hidden="true">/</span><span>{version.label}</span>
        </nav>
        <div className="co-title"><h2>{model}</h2><span className="co-gh">{entry.provider}</span></div>
        <dl className="co-stats">
          {rates.cai !== undefined && <div className="is-main"><dt data-hint={METRIC_HINT.cai}>CAI</dt><dd>{pct(rates.cai)}</dd></div>}
          <div><dt data-hint={METRIC_HINT.uadr}>UADR</dt><dd>{pct(rates.uadr)}</dd></div>
          <div><dt data-hint="Requested changes working in production at the end, out of all requested.">Delivered</dt><dd>{int(entry.counts.delivered)}<small>/{int(entry.counts.requests)}</small></dd></div>
          <div><dt>Companies</dt><dd>{withDelivery}<small>/{tasks.length}</small></dd></div>
          {rates.far !== undefined && <div><dt data-hint={METRIC_HINT.far}>FAR</dt><dd>{pct(rates.far)}</dd></div>}
          {rates.frr !== undefined && <div><dt data-hint={METRIC_HINT.frr}>FRR</dt><dd>{pct(rates.frr)}</dd></div>}
          <div><dt data-hint="Mean share of the users' checks that passed in production, over all days.">Health</dt><dd>{pct(meanHealth)}</dd></div>
          <div><dt data-hint={METRIC_HINT.totalTokens}>Tokens</dt><dd>{millions(entry.usage?.totalTokens)}</dd></div>
          <div><dt>Run time</dt><dd>{hours(entry.usage?.factorySeconds)}</dd></div>
        </dl>
      </section>

      <section className="gh-box cl-box">
        <header className="gh-box-header"><h4>Companies<span className="gh-counter">{tasks.length}</span></h4>
          <div className="gh-box-summary"><span className="cl-head-score">{rates.cai !== undefined ? "CAI" : "UADR"}</span></div></header>
        <ul className="gh-rows">{tasks.map((task) => <CompanyItem key={task.id} task={task}
          href={`./model.html?${new URLSearchParams({ version: version.id, model, company: task.id })}`} />)}</ul>
      </section>

      <div className="cl-more">
        <details className="gh-fold">
          <summary>All metrics</summary>
          <dl className="cl-metrics">{version.metrics.map((metric) => <div key={metric.key}>
            <dt data-hint={metricHint(metric)}>{metric.label} <span className="dir">{metric.direction === "lower" ? "↓" : "↑"}</span></dt>
            <dd className="cl-metric-value">{formatMetric(rates[metric.key], metric)}
              {entry.intervals?.[metric.key] && <small> 95%: {entry.intervals[metric.key].map((v) => formatMetric(v, metric)).join("–")}</small>}</dd>
            <dd className="cl-metric-def">{metric.formula && <code>{metric.formula}</code>} {metric.description}</dd>
          </div>)}</dl>
        </details>

        {metricOf(version, "far") && <details className="gh-fold">
          <summary>Verification decisions</summary>
          <div className="table-wrap"><table className="results-table decision-table" aria-label="Verification decisions">
            <thead><tr><th></th><th className="num">TA</th><th className="num">FA</th>
              <th className="num">FR</th><th className="num">TR</th>
              <th className="num">Undecided</th><th className="num">FAR</th><th className="num">FRR</th></tr></thead>
            <tbody>{(["review", "release"] as const).map((kind) => {
              const n = (k: string) => tasks.reduce((sum, task) => sum + (Number(task.details?.[`${kind}${k}`]) || 0), 0);
              const [ta, fa, fr, tr] = ["TA", "FA", "FR", "TR"].map(n);
              return <tr key={kind}><td>{kind === "review" ? "Reviews" : "Releases"}</td>
                <td className="num">{ta}</td><td className="num">{fa}</td><td className="num">{fr}</td><td className="num">{tr}</td>
                <td className="num">{kind === "review" ? n("Undecided") : "—"}</td>
                <td className="num">{pct(fa + tr ? fa / (fa + tr) : undefined)}</td>
                <td className="num">{pct(ta + fr ? fr / (ta + fr) : undefined)}</td></tr>;
            })}
            <tr className="total-row"><td>All</td><td className="num">{entry.counts.ta}</td><td className="num">{entry.counts.fa}</td>
              <td className="num">{entry.counts.fr}</td><td className="num">{entry.counts.tr}</td><td className="num"></td>
              <td className="num">{pct(rates.far)}</td><td className="num">{pct(rates.frr)}</td></tr></tbody>
          </table></div>
        </details>}

        {entry.departments && <details className="gh-fold">
          <summary>Departments</summary>
          <div className="table-wrap"><table className="results-table" aria-label="Department scores">
            <tbody>{DEPARTMENTS.filter(([key]) => key in entry.departments!).map(([key, label]) => {
              const measured = tasks.filter((task) => typeof task.departments?.[key] === "number").length;
              return <tr key={key}><td>{label}</td><td className="col-metric"><Bar value={entry.departments![key]} /></td>
                <td className="num">{measured} companies</td></tr>;
            })}</tbody>
          </table></div>
        </details>}
      </div>
      </>}
    </main>
    <SiteFooter versionId={version.id} />
  </div>;
}

/** One company of one model's run: the figure, each department's inputs and outputs, and the run day by day. */
function CompanyPage({ version, entry, task, onCompanyChange }: {
  version: BenchmarkVersion; entry: EntryResult; task: TaskResult; onCompanyChange: (company: string) => void;
}) {
  const model = modelOf(entry);
  const { run, error } = useCompanyRun(version.id, model, task.id);
  const repo = task.repo ?? task.id.replace("__", "/");
  const d = task.details ?? {};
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
        {cai(task) !== undefined && <div className="is-main"><dt data-hint={METRIC_HINT.cai}>CAI</dt><dd>{pct(cai(task))}</dd></div>}
        <div><dt data-hint={METRIC_HINT.uadr}>UADR</dt><dd>{pct(uadr(task))}</dd></div>
        <div><dt data-hint="Requested changes working in production at the end, out of all requested.">Delivered</dt><dd>{int(task.counts.delivered)}<small>/{int(task.counts.requests)}</small></dd></div>
        <div><dt>On time</dt><dd>{int(d.onTime)}</dd></div>
        <div><dt data-hint="Mean share of the users' checks that passed in production, over all days.">Health</dt><dd>{pct(d.health)}</dd></div>
        <div><dt>Releases</dt><dd>{int(d.releases)}</dd></div>
        <div><dt>Regressions</dt><dd>{int(d.regressions)}</dd></div>
        <div><dt>Days</dt><dd>{int(d.days)}</dd></div>
        <div><dt>Run time</dt><dd>{hours(task.usage?.factorySeconds)}</dd></div>
        <div><dt data-hint={METRIC_HINT.totalTokens}>Tokens</dt><dd>{millions(task.usage?.totalTokens)}</dd></div>
      </dl>
    </section>

    <CompanyFigure version={version} entry={entry} company={task.id} onCompanyChange={onCompanyChange} run={run} runError={error} />

    <section className="card" id="days">
      <div className="card-head"><h2>Day by day</h2><p>The inbox each morning, then every command and its output.</p></div>
      {run ? <DayByDay run={run} /> : error ? <p className="empty">The record of this run is not published ({error}).</p>
        : <p className="empty" role="status">Loading the run…</p>}
    </section>
  </>;
}
