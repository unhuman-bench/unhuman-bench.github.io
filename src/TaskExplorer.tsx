import { ViewSelector } from "./ViewSelector";
import { useJson } from "./useJson";
import { TaskList } from "./TaskCatalog";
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
import type { RecordedEpisode, RecordedRun, RecordedUsage, RunSummary, TaskDetail, TaskSummary } from "./task-browser-types";
import "./task-explorer.css";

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
function taskRate(run: RunSummary, metric: string) {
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
  return <dl className="task-stats">{items.map(([label, value, title]) => <div key={label} title={title}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}
function UsageComparison({ run, episode }: { run: RunSummary; episode: RecordedEpisode }) {
  const usage = episode.trace?.usage ?? {};
  return <div className="usage-comparison"><table aria-label="Episode and task usage">
    <thead><tr><th scope="col"><span className="visually-hidden">Scope</span></th><th scope="col">Time</th><th scope="col">Tokens</th><th scope="col">Cost <span className="usage-unit">USD</span></th></tr></thead>
    <tbody>{[
      { label: episode.episode, title: "Selected episode", seconds: episode.factory_seconds, usage },
      { label: "Task total", title: "All episodes in this task run", seconds: run.usage.factory_seconds, usage: run.usage },
    ].map((row) => <tr key={row.label}><th scope="row" title={row.title}>{row.label}</th>
      <td title="Factory runtime, excluding benchmark evaluation">{time(row.seconds)}</td>
      <td>{number(tokens(row.usage))}</td>
      <td title={row.usage.cost_usd == null ? "Cost was not recorded" : "Recorded cost in USD"}>{cost(row.usage.cost_usd)}</td>
    </tr>)}</tbody>
  </table>{run.usage.cost_usd == null && usage.cost_usd == null && <p className="usage-note">Cost not recorded.</p>}</div>;
}

function EpisodeAnswer({ episode, episodes, task, run, file, onFile }: {
  episode: RecordedEpisode; episodes: RecordedEpisode[]; task: TaskDetail; run: RunSummary; file: string | null; onFile: (path: string) => void;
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
        <p className="delivery-summary"><strong>{run.metrics.TA ?? "—"} / {total || "—"}</strong> correct deliveries across this task</p>
      </div>
    </div>
    <RunTimeline episode={episode} onFile={(path) => { onFile(path); setChangeJump((value) => value + 1); }} />
    <ChangesView task={task} episodes={episodes} episode={episode} file={file} onFile={onFile} jump={changeJump} />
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

export default function TaskExplorer({ benchmark, themeControl }: { benchmark: Benchmark; themeControl: ReactNode }) {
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
  const taskId = query.get("task") ?? (tab === "compare" ? version.results.flatMap((entry) => entry.tasks ?? [])[0]?.id ?? null : modelPage ? modelEntry?.tasks?.[0]?.id ?? null : null);
  useEffect(() => {
    if (query.get("tab") === "compare") location.replace(comparisonPageHref(query, taskId));
  }, [query, taskId]);
  const base = `./tasks/${encodeURIComponent(version.id)}`;
  const catalog = useJson<TaskSummary[]>(`${base}/catalog.json`);
  const knownTask = catalog.data?.find((task) => task.id === taskId);
  const taskState = useJson<TaskDetail>(knownTask ? `${base}/${encodeURIComponent(knownTask.id)}/task.json` : null);
  const task = taskState.data;
  const selectedRun = selectModelRun(task?.runs ?? [], {
    model, architecture, id: query.get("run"), provider: query.get("provider"), seed: query.get("seed"),
  });
  const runUrl = selectedRun ? `${base}/${selectedRun.path.split("/").map(encodeURIComponent).join("/")}` : null;
  const runState = useJson<RecordedRun>(tab === "runs" ? runUrl : null);
  const episodes = runState.data?.run?.episodes ?? [];
  const episode = episodes.find((item) => item.episode === query.get("episode")) ?? episodes[0];
  const documentPath = query.get("episode")
    ? task?.episodes.find((item) => item.id === query.get("episode"))?.spec ?? task?.contract : task?.contract;
  const instruction = task?.files.find((file) => file.path === documentPath);
  const listHref = `./?version=${encodeURIComponent(version.id)}&view=tasks`;

  const pagePath = modelPage ? "./model.html" : "./tasks.html";
  useEffect(() => { document.title = modelPage && model ? `${model} — Unhuman Bench` : task ? `${task.id} — Unhuman Bench` : "Tasks — Unhuman Bench"; }, [task, modelPage, model]);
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
    if (taskId) next.set("task", taskId);
    return `${pagePath}?${next}`;
  }
  function changeTask(nextTask: string) {
    navigate({ task: nextTask, model: selectedRun?.model ?? model, architecture: selectedRun?.architecture ?? architecture,
      provider: selectedRun?.provider ?? query.get("provider"), seed: selectedRun ? String(selectedRun.seed) : query.get("seed"), run: null, episode: null, file: null });
  }
  function changeVersion(versionId: string) {
    const next = benchmark.versions.find((item) => item.id === versionId)!;
    const nextEntry = next.results.find((entry) => entry.name === modelEntry?.name);
    const keepTask = next.results.some((entry) => entry.tasks?.some((item) => item.id === taskId));
    navigate({ version: versionId, task: (modelPage && tab !== "compare" ? nextEntry?.tasks?.some((item) => item.id === taskId) : keepTask) ? taskId : null,
      model: modelPage ? model : null, architecture: modelPage ? architecture : null, run: null, episode: null, file: null,
      provider: null, seed: null });
  }
  const taskControl = <label className="task-control compact-task-control"><span className="visually-hidden">Task</span><select aria-label="Task" value={taskId ?? ""} onChange={(event) => changeTask(event.target.value)}>
    {catalog.data?.map((item) => <option key={item.id} value={item.id}>{item.id}</option>)}
  </select></label>;
  const error = (modelPage && tab !== "compare" && !modelEntry ? "This model and architecture have no results in this benchmark version." : undefined) ?? catalog.error ?? taskState.error ?? (taskId && catalog.data && !knownTask ? "Task not found in this benchmark version." : undefined);
  if (tab === "compare") return <p className="page" role="status">Opening comparison…</p>;
  return <div className="page leaderboard-page task-page">
    <header className="hero leaderboard-hero"><div className="leaderboard-header">
      <h1><SiteBrand name={benchmark.name} /></h1>
      <div className="leaderboard-controls">
        <div className="benchmark-select"><select aria-label="Benchmark version" value={version.id}
          onChange={(event) => changeVersion(event.target.value)}>
          {benchmark.versions.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select></div>
        <ViewSelector value="tasks" onChange={(view) => {
          const next = new URLSearchParams({ version: version.id, view });
          if (view !== "tasks" && taskId) next.set("tasks", taskId);
          location.assign(`./?${next}`);
        }} />
      </div>
      <div className="leaderboard-tools"><RefreshButton />{themeControl}<GuideLink href={`./guide.html?version=${encodeURIComponent(version.id)}`} /></div>
    </div></header>
    <main>
      {error ? <div className="task-empty" role="alert"><p>{error}</p><a href={listHref}>Back to tasks</a></div>
      : !catalog.data || (taskId && !task) ? <p className="task-empty" role="status">Loading {taskId ? "task" : "tasks"}…</p>
      : !task ? <TaskList versionId={version.id} tasks={catalog.data} /> : <section className="task-workspace">
        <div className={`workspace-heading${tab === "runs" ? " workspace-heading--answer" : ""}`}>
          <div className="workspace-identity">
            <nav className="task-breadcrumb" aria-label="Breadcrumb"><a href={listHref}>Tasks</a><span aria-hidden="true">/</span>{taskControl}</nav>
            <h2>{task.name}</h2>
          </div>
          {tab === "runs" && selectedRun && <>
            <div className="workspace-model-control">
              <div className="workspace-control-label"><label htmlFor="workspace-model-run">Model</label>
                {!modelPage && <a href={`./model.html?${new URLSearchParams({ version: version.id, task: task.id, model: selectedRun.model, architecture: selectedRun.architecture, provider: selectedRun.provider, seed: String(selectedRun.seed), ...(episode ? { episode: episode.episode } : {}) })}`}>View model ↗</a>}
              </div>
              <select id="workspace-model-run" aria-label="Model run" value={selectedRun.id}
                onChange={(event) => { const run = task.runs.find((item) => item.id === event.target.value)!; navigate({ run: run.id, model: run.model, architecture: run.architecture, seed: String(run.seed), provider: run.provider, file: null }); }}>
                {task.runs.map((run) => <option key={run.id} value={run.id}>{run.model} · {run.architecture}{task.runs.filter((item) => item.model === run.model && item.architecture === run.architecture).length > 1 ? ` · ${run.provider} · seed ${run.seed}` : ""}</option>)}
              </select>
            </div>
            {episode && <label className="task-control workspace-episode-control">Episode<select aria-label="Run episode" value={episode.episode}
              onChange={(event) => navigate({ episode: event.target.value, file: null, task: task.id })}>
              {episodes.map((item) => <option key={item.episode} value={item.episode}>{item.episode} · {task.episodes.find((spec) => spec.id === item.episode)?.title ?? item.episode}</option>)}
            </select></label>}
            {episode && <UsageComparison run={selectedRun} episode={episode} />}
          </>}
        </div>
        <nav className="task-tabs" aria-label="Task sections">
          {[["instructions", "Instructions"], ["files", "Task files"], ["runs", "Model answers"]].map(([id, label]) =>
            <a key={id} href={tabHref(id)} aria-current={tab === id ? "page" : undefined}
              onClick={(event) => { if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) { event.preventDefault(); navigate({ tab: id, task: taskId, file: null }); } }}>{label}</a>)}
        </nav>
        {tab === "instructions" && <>
          <div className="task-toolbar"><label className="task-control">Specification<select aria-label="Specification" value={query.get("episode") && task.episodes.some((item) => item.id === query.get("episode")) ? query.get("episode")! : ""}
            onChange={(event) => navigate({ episode: event.target.value || null })}>
            <option value="">General contract</option>{task.episodes.map((item) => <option key={item.id} value={item.id}>{item.id} · {item.title ?? item.id}</option>)}
          </select></label>
          {task.budget.max_seconds_per_episode !== undefined && <span className="task-hint">{time(task.budget.max_seconds_per_episode)} limit / episode</span>}
          <a href={`${tabHref("files")}&file=${encodeURIComponent(documentPath ?? "")}`}>View source</a></div>
          <article className="task-markdown"><Markdown remarkPlugins={[remarkGfm]} skipHtml components={{
            a: ({ href, children }) => {
              const path = href?.replace(/^\.\//, "");
              const source = task.files.find((file) => file.path === path);
              return <a href={source ? `${tabHref("files")}&file=${encodeURIComponent(source.path)}` : href}>{children}</a>;
            },
          }}>{instruction?.content ?? "No instruction file is available."}</Markdown></article>
        </>}
        {tab === "files" && <FileBrowser files={task.files} selectedPath={query.get("file")} defaultPath="scenario.toml" onSelect={(file) => navigate({ file })} />}
        {tab === "runs" && <>
          {selectedRun ? <>
            {runState.error ? <p className="task-empty" role="alert">{runState.error}</p>
              : !runState.data ? <p className="task-empty" role="status">Loading model answer…</p>
              : episode ? <>
                <EpisodeAnswer key={`${selectedRun.id}/${episode.episode}`} run={selectedRun} episode={episode} task={task} episodes={episodes} file={query.get("file")} onFile={(file) => navigate({ file, task: task.id })} />
              </> : <p className="task-empty">This run has no recorded episodes.</p>}
            {runState.data && <details className="run-details"><summary>Task details & download</summary>
              <p className="run-metadata">{selectedRun.modelId ?? selectedRun.model} · {selectedRun.architecture} · {selectedRun.provider} · seed {selectedRun.seed}</p>
              <Stats items={[
                ["Model time", time(selectedRun.usage.model_seconds)], ["Evaluation time", time(selectedRun.usage.eval_seconds)], ["Wall time", time(selectedRun.wallSeconds)],
                ...["UADR", "CGR", "FAR", "FRR"].map((metric): [string, string] => [metric, taskRate(selectedRun, metric)]),
                ...["TA", "FA", "FR", "TR"].map((metric): [string, string] => [metric, number(selectedRun.metrics[metric] ?? undefined)]),
              ]} />
              <a className="download-run" href={freshDataUrl(runUrl!)} download={`${task.id}-${selectedRun.model}-${selectedRun.architecture}-seed${selectedRun.seed}.json`}>Download full run (JSON)</a>
              <details><summary>View raw record</summary><pre>{JSON.stringify(runState.data, null, 2)}</pre></details>
            </details>}
          </> : <p className="task-empty">No run is available for this model and architecture on this task. Choose another task or architecture.</p>}
        </>}
      </section>}
    </main>
    <footer className="footer"><span>© 2026 unhuman-bench</span></footer>
  </div>;
}
