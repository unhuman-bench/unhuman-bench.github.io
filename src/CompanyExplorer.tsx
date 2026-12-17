import { ViewSelector } from "./ViewSelector";
import { useJson } from "./useJson";
import { CompanyList } from "./CompanyCatalog";
import { SiteBrand } from "./SiteBrand";
import { useEffect, useState, type ReactNode } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { comparisonPageHref, writeComparison } from "./comparison";
import { ChangesView } from "./ChangesView";
import { RunTimeline } from "./RunTimeline";
import { FileBrowser } from "./FileBrowser";
import { episodeOutcome, modelEntries, modelIdentity, selectModelRun } from "./model-navigation";
import { RefreshButton } from "./RefreshButton";
import { freshDataUrl } from "./site-refresh";
import { GuideLink } from "./Guide";
import type { Benchmark } from "./types";
import type { RecordedEpisode, RecordedRun, RecordedUsage, RunSummary, CompanyDetail, CompanyCatalogEntry } from "./company-browser-types";
import "./company-explorer.css";

function number(value: number | undefined) {
  return value === undefined || !Number.isFinite(value) ? "—" : value.toLocaleString("en-US");
}
function time(value: number | undefined) {
  if (value === undefined || !Number.isFinite(value)) return "—";
  if (value < 60) return `${value.toFixed(1)}s`;
  if (value < 3600) return `${(value / 60).toFixed(1)}m`;
  return `${(value / 3600).toFixed(1)}h`;
}
function cost(value: number | undefined) {
  return value === undefined || !Number.isFinite(value) ? "—" : value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 4 });
}
function tokens(usage: RecordedUsage) {
  return usage.total_tokens ?? (usage.prompt_tokens !== undefined && usage.completion_tokens !== undefined ? usage.prompt_tokens + usage.completion_tokens : undefined);
}
function companyRate(run: RunSummary, metric: string) {
  let value = run.metrics[metric];
  if (metric === "CGR" && value == null) {
    const counts = ["TA", "FA", "FR", "TR"].map((key) => run.metrics[key]);
    if (counts.every((count) => typeof count === "number")) {
      const total = counts.reduce<number>((sum, count) => sum + (count ?? 0), 0);
      value = total > 0 ? (run.metrics.TA! + run.metrics.FR!) / total : null;
    }
  }
  return value == null ? "—" : `${(value * 100).toFixed(1)}%`;
}
function Stats({ items }: { items: [string, string, string?][] }) {
  return <dl className="browse-stats">{items.map(([label, value, title]) => <div key={label} title={title}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}
function UsageComparison({ run, episode }: { run: RunSummary; episode: RecordedEpisode }) {
  const usage = episode.trace?.usage ?? {};
  return <div className="usage-comparison"><table aria-label="Episode and company usage">
    <thead><tr><th scope="col"><span className="visually-hidden">Scope</span></th><th scope="col">Time</th><th scope="col">Tokens</th><th scope="col">Cost <span className="usage-unit">USD</span></th></tr></thead>
    <tbody>{[
      { label: episode.episode, title: "Selected episode", seconds: episode.factory_seconds, usage },
      { label: "Company total", title: "All episodes in this company run", seconds: run.usage.factory_seconds, usage: run.usage },
    ].map((row) => <tr key={row.label}><th scope="row" title={row.title}>{row.label}</th>
      <td title="Factory runtime, excluding benchmark evaluation">{time(row.seconds)}</td>
      <td>{number(tokens(row.usage))}</td>
      <td title={row.usage.cost_usd == null ? "Cost was not recorded" : "Recorded cost in USD"}>{cost(row.usage.cost_usd)}</td>
    </tr>)}</tbody>
  </table>{run.usage.cost_usd == null && usage.cost_usd == null && <p className="usage-note">Cost not recorded.</p>}</div>;
}

function EpisodeAnswer({ episode, episodes, company, run, file, onFile }: {
  episode: RecordedEpisode; episodes: RecordedEpisode[]; company: CompanyDetail; run: RunSummary; file: string | null; onFile: (path: string) => void;
}) {
  const usage = episode.trace?.usage ?? {};
  const [changeJump, setChangeJump] = useState(0);
  const outcome = episodeOutcome(episode);
  const total = ["TA", "FA", "FR", "TR"].reduce((sum, key) => sum + (run.metrics[key] ?? 0), 0);

  return <>
    <div className="answer-summary">
      <div className="answer-context">
        <p className={`episode-outcome ${outcome.tone}`} title={outcome.description}>
          <span aria-hidden="true">{outcome.tone === "success" ? "✓" : outcome.tone === "failure" ? "×" : "−"}</span>{outcome.label}
        </p>
        <p className="delivery-summary"><strong>{run.metrics.TA ?? "—"} / {total || "—"}</strong> correct deliveries across this company</p>
      </div>
    </div>
    <RunTimeline episode={episode} onFile={(path) => { onFile(path); setChangeJump((value) => value + 1); }} />
    <ChangesView company={company} episodes={episodes} episode={episode} file={file} onFile={onFile} jump={changeJump} />
    <details className="run-details"><summary>Episode details & tests</summary>
      <p>{outcome.description}</p>
      {episode.rationale && <p>Recorded reason: <code>{episode.rationale}</code></p>}
      <Stats items={[
        ["Outcome code", episode.outcome ?? "—"],
        ["Input tokens", number(usage.prompt_tokens)], ["Output tokens", number(usage.completion_tokens)],
        ["Model time", time(usage.model_seconds)], ["Evaluation time", time(episode.eval_seconds)],
        ["Model calls", number(usage.calls)], ["Truncated replies", number(usage.truncated)],
        ["Gate tests", number(episode.trace?.gate_tests)], ["Human interventions", number(episode.human_interventions)],
        ["Production passed", episode.production_ok === undefined ? "—" : episode.production_ok ? "Yes" : "No"],
      ]} />
      {episode.failed_tests?.length ? <><h4>Failed tests</h4><ul>{episode.failed_tests.map((test) => <li key={test}><code>{test}</code></li>)}</ul></> : <p>No failed tests recorded.</p>}
      {episode.trace?.gate_output && <><h4>Gate output</h4><pre>{episode.trace.gate_output}</pre></>}
      {episode.trace?.generated_tests_source && <><h4>Generated tests</h4><pre>{episode.trace.generated_tests_source}</pre></>}
      <details><summary>Full episode record</summary><pre>{JSON.stringify(episode, null, 2)}</pre></details>
    </details>
  </>;
}

export default function CompanyExplorer({ benchmark, themeControl }: { benchmark: Benchmark; themeControl: ReactNode }) {
  const [query, setQuery] = useState(() => new URLSearchParams(location.search));
  useEffect(() => {
    const sync = () => setQuery(new URLSearchParams(location.search));
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  const version = benchmark.versions.find((item) => item.id === query.get("version")) ?? benchmark.versions[0];
  const modelPage = location.pathname.endsWith("/model.html");
  const model = query.get("model") ?? (modelPage ? modelIdentity(version.results[0]?.name ?? "").model : null);
  const entries = model ? modelEntries(version, model) : [];
  const architecture = query.get("architecture") ?? (modelPage && entries[0] ? modelIdentity(entries[0].name).architecture : null);
  const modelEntry = entries.find((entry) => modelIdentity(entry.name).architecture === architecture);
  const tab = ["instructions", "files", "runs", "compare"].includes(query.get("tab") ?? "") ? query.get("tab")! : modelPage ? "runs" : "instructions";
  const companyId = query.get("company") ?? (tab === "compare" ? version.results.flatMap((entry) => entry.companies ?? [])[0]?.id ?? null : modelPage ? modelEntry?.companies?.[0]?.id ?? null : null);
  useEffect(() => {
    if (query.get("tab") === "compare") location.replace(comparisonPageHref(query, companyId));
  }, [query, companyId]);
  const base = `./company-files/${encodeURIComponent(version.id)}`;
  const catalog = useJson<CompanyCatalogEntry[]>(`${base}/catalog.json`);
  const knownCompany = catalog.data?.find((company) => company.id === companyId);
  const companyState = useJson<CompanyDetail>(knownCompany ? `${base}/${encodeURIComponent(knownCompany.id)}/company.json` : null);
  const company = companyState.data;
  const selectedRun = selectModelRun(company?.runs ?? [], {
    model, architecture, id: query.get("run"), provider: query.get("provider"), seed: query.get("seed"),
  });
  const runUrl = selectedRun ? `${base}/${selectedRun.path.split("/").map(encodeURIComponent).join("/")}` : null;
  const runState = useJson<RecordedRun>(tab === "runs" ? runUrl : null);
  const episodes = runState.data?.run?.episodes ?? [];
  const episode = episodes.find((item) => item.episode === query.get("episode")) ?? episodes[0];
  const documentPath = query.get("episode")
    ? company?.episodes.find((item) => item.id === query.get("episode"))?.spec ?? company?.contract : company?.contract;
  const instruction = company?.files.find((file) => file.path === documentPath);
  const listHref = `./?version=${encodeURIComponent(version.id)}&view=companies`;

  const pagePath = modelPage ? "./model.html" : "./companies.html";
  useEffect(() => { document.title = modelPage && model ? `${model} — Unhuman Bench` : company ? `${company.id} — Unhuman Bench` : "Companies — Unhuman Bench"; }, [company, modelPage, model]);
  function navigate(changes: Record<string, string | string[] | null>) {
    const next = new URLSearchParams(query);
    for (const [key, value] of Object.entries(changes)) {
      if (Array.isArray(value)) writeComparison(next, key, value);
      else if (value === null) next.delete(key);
      else next.set(key, value);
    }
    const url = new URL(location.href);
    url.search = next.toString();
    history.pushState(null, "", url);
    setQuery(next);
  }
  function tabHref(nextTab: string) {
    const next = new URLSearchParams(query);
    next.set("version", version.id); next.set("tab", nextTab); next.delete("file");
    if (companyId) next.set("company", companyId);
    return `${pagePath}?${next}`;
  }
  function changeCompany(nextCompany: string) {
    navigate({ company: nextCompany, model: selectedRun?.model ?? model, architecture: selectedRun?.architecture ?? architecture,
      provider: selectedRun?.provider ?? query.get("provider"), seed: selectedRun ? String(selectedRun.seed) : query.get("seed"), run: null, episode: null, file: null });
  }
  function changeVersion(versionId: string) {
    const next = benchmark.versions.find((item) => item.id === versionId)!;
    const nextEntry = next.results.find((entry) => entry.name === modelEntry?.name);
    const keepCompany = next.results.some((entry) => entry.companies?.some((item) => item.id === companyId));
    navigate({ version: versionId, company: (modelPage && tab !== "compare" ? nextEntry?.companies?.some((item) => item.id === companyId) : keepCompany) ? companyId : null,
      model: modelPage ? model : null, architecture: modelPage ? architecture : null, run: null, episode: null, file: null,
      provider: null, seed: null });
  }
  const companyControl = <label className="browse-control compact-browse-control"><span className="visually-hidden">Company</span><select aria-label="Company" value={companyId ?? ""} onChange={(event) => changeCompany(event.target.value)}>
    {catalog.data?.map((item) => <option key={item.id} value={item.id}>{item.id}</option>)}
  </select></label>;
  const error = (modelPage && tab !== "compare" && !modelEntry ? "This model and architecture have no results in this benchmark version." : undefined) ?? catalog.error ?? companyState.error ?? (companyId && catalog.data && !knownCompany ? "Company not found in this benchmark version." : undefined);
  if (tab === "compare") return <p className="page" role="status">Opening comparison…</p>;
  return <div className="page leaderboard-page browse-page">
    <header className="hero leaderboard-hero"><div className="leaderboard-header">
      <h1><SiteBrand name={benchmark.name} /></h1>
      <div className="leaderboard-controls">
        <div className="benchmark-select"><select aria-label="Benchmark version" value={version.id}
          onChange={(event) => changeVersion(event.target.value)}>
          {benchmark.versions.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select></div>
        <ViewSelector value="companies" onChange={(view) => {
          const next = new URLSearchParams({ version: version.id, view });
          if (view !== "companies" && companyId) next.set("companies", companyId);
          location.assign(`./?${next}`);
        }} />
      </div>
      <div className="leaderboard-tools"><RefreshButton />{themeControl}<GuideLink href={`./guide.html?version=${encodeURIComponent(version.id)}`} /></div>
    </div></header>
    <main>
      {error ? <div className="browse-empty" role="alert"><p>{error}</p><a href={listHref}>Back to companies</a></div>
      : !catalog.data || (companyId && !company) ? <p className="browse-empty" role="status">Loading {companyId ? "company" : "companies"}…</p>
      : !company ? <CompanyList versionId={version.id} companies={catalog.data} /> : <section className="browse-workspace">
        <div className={`workspace-heading${tab === "runs" ? " workspace-heading--answer" : ""}`}>
          <div className="workspace-identity">
            <nav className="browse-breadcrumb" aria-label="Breadcrumb"><a href={listHref}>Companies</a><span aria-hidden="true">/</span>{companyControl}</nav>
            <h2>{company.name}</h2>
          </div>
          {tab === "runs" && selectedRun && <>
            <div className="workspace-model-control">
              <div className="workspace-control-label"><label htmlFor="workspace-model-run">Model</label>
                {!modelPage && <a href={`./model.html?${new URLSearchParams({ version: version.id, company: company.id, model: selectedRun.model, architecture: selectedRun.architecture, provider: selectedRun.provider, seed: String(selectedRun.seed), ...(episode ? { episode: episode.episode } : {}) })}`}>View model ↗</a>}
              </div>
              <select id="workspace-model-run" aria-label="Model run" value={selectedRun.id}
                onChange={(event) => { const run = company.runs.find((item) => item.id === event.target.value)!; navigate({ run: run.id, model: run.model, architecture: run.architecture, seed: String(run.seed), provider: run.provider, file: null }); }}>
                {company.runs.map((run) => <option key={run.id} value={run.id}>{run.model} · {run.architecture}{company.runs.filter((item) => item.model === run.model && item.architecture === run.architecture).length > 1 ? ` · ${run.provider} · seed ${run.seed}` : ""}</option>)}
              </select>
            </div>
            {episode && <label className="browse-control workspace-episode-control">Episode<select aria-label="Run episode" value={episode.episode}
              onChange={(event) => navigate({ episode: event.target.value, file: null, company: company.id })}>
              {episodes.map((item) => <option key={item.episode} value={item.episode}>{item.episode} · {company.episodes.find((spec) => spec.id === item.episode)?.title ?? item.episode}</option>)}
            </select></label>}
            {episode && <UsageComparison run={selectedRun} episode={episode} />}
          </>}
        </div>
        <nav className="browse-tabs" aria-label="Company sections">
          {[["instructions", "Instructions"], ["files", "Company files"], ["runs", "Model answers"]].map(([id, label]) =>
            <a key={id} href={tabHref(id)} aria-current={tab === id ? "page" : undefined}
              onClick={(event) => { if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) { event.preventDefault(); navigate({ tab: id, company: companyId, file: null }); } }}>{label}</a>)}
        </nav>
        {tab === "instructions" && <>
          <div className="browse-toolbar"><label className="browse-control">Specification<select aria-label="Specification" value={query.get("episode") && company.episodes.some((item) => item.id === query.get("episode")) ? query.get("episode")! : ""}
            onChange={(event) => navigate({ episode: event.target.value || null })}>
            <option value="">General contract</option>{company.episodes.map((item) => <option key={item.id} value={item.id}>{item.id} · {item.title ?? item.id}</option>)}
          </select></label>
          {company.budget.max_seconds_per_episode !== undefined && <span className="browse-hint">{time(company.budget.max_seconds_per_episode)} limit / episode</span>}
          <a href={`${tabHref("files")}&file=${encodeURIComponent(documentPath ?? "")}`}>View source</a></div>
          <article className="browse-markdown"><Markdown remarkPlugins={[remarkGfm]} skipHtml components={{
            a: ({ href, children }) => {
              const path = href?.replace(/^\.\//, "");
              const source = company.files.find((file) => file.path === path);
              return <a href={source ? `${tabHref("files")}&file=${encodeURIComponent(source.path)}` : href}>{children}</a>;
            },
          }}>{instruction?.content ?? "No instruction file is available."}</Markdown></article>
        </>}
        {tab === "files" && <FileBrowser files={company.files} selectedPath={query.get("file")} defaultPath="scenario.toml" onSelect={(file) => navigate({ file })} />}
        {tab === "runs" && <>
          {selectedRun ? <>
            {runState.error ? <p className="browse-empty" role="alert">{runState.error}</p>
              : !runState.data ? <p className="browse-empty" role="status">Loading model answer…</p>
              : episode ? <>
                <EpisodeAnswer key={`${selectedRun.id}/${episode.episode}`} run={selectedRun} episode={episode} company={company} episodes={episodes} file={query.get("file")} onFile={(file) => navigate({ file, company: company.id })} />
              </> : <p className="browse-empty">This run has no recorded episodes.</p>}
            {runState.data && <details className="run-details"><summary>Company details & download</summary>
              <p className="run-metadata">{selectedRun.modelId ?? selectedRun.model} · {selectedRun.architecture} · {selectedRun.provider} · seed {selectedRun.seed}</p>
              <Stats items={[
                ["Model time", time(selectedRun.usage.model_seconds)], ["Evaluation time", time(selectedRun.usage.eval_seconds)], ["Wall time", time(selectedRun.wallSeconds)],
                ...["UADR", "CGR", "FAR", "FRR"].map((metric): [string, string] => [metric, companyRate(selectedRun, metric)]),
                ...["TA", "FA", "FR", "TR"].map((metric): [string, string] => [metric, number(selectedRun.metrics[metric] ?? undefined)]),
              ]} />
              <a className="download-run" href={freshDataUrl(runUrl!)} download={`${company.id}-${selectedRun.model}-${selectedRun.architecture}-seed${selectedRun.seed}.json`}>Download full run (JSON)</a>
              <details><summary>View raw record</summary><pre>{JSON.stringify(runState.data, null, 2)}</pre></details>
            </details>}
          </> : <p className="browse-empty">No run is available for this model and architecture on this company. Choose another company or architecture.</p>}
        </>}
      </section>}
    </main>
    <footer className="footer"><span>© 2026 unhuman-bench</span></footer>
  </div>;
}
