import type { ReactNode } from "react";
import { derive } from "./result-display";
import type { BenchmarkVersion, EntryResult } from "./types";
import "./landing.css";

/** The front page around the leaderboard: what the benchmark is, its numbers, how it works, its companies. */

const modelOf = (entry: EntryResult) => entry.name.split(" · ")[0];
const pct = (v?: number) => typeof v === "number" && Number.isFinite(v) ? `${(v * 100).toFixed(1)}%` : "—";
const GITHUB = "https://github.com/unhuman-bench";

function Icon({ d, size = 20 }: { d: ReactNode; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
}
const ICONS = {
  repo: <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />,
  org: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  check: <><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /><path d="m9 12 2 2 4-4" /></>,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  book: <><path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z" /><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z" /></>,
  github: <path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22" />,
};

function best(version: BenchmarkVersion) {
  return version.results
    .map((entry) => ({ entry, uadr: derive(entry).rates.uadr }))
    .sort((a, b) => (b.uadr ?? -1) - (a.uadr ?? -1))[0];
}

/** Hero: one sentence on what it is, the key numbers, and where to go next. */
export function LandingHero({ version, actions }: { version: BenchmarkVersion; actions: ReactNode }) {
  const top = best(version);
  const tasks = top?.entry.tasks ?? [];
  const days = tasks.reduce((sum, task) => sum + (Number(task.details?.days) || 0), 0);
  const requests = top?.entry.counts.requests ?? 0;
  return <section className="lp-hero" aria-labelledby="lp-title">
    <div className="lp-hero-text">
      <span className="lp-eyebrow"><span className="lp-dot" /><span>{version.label} · {tasks.length} real companies<span className="lp-eyebrow-date"> · updated {version.updated}</span></span></span>
      <h2 id="lp-title">Can an AI run a software company <em>on its own?</em></h2>
      <p className="lp-lead">One AI agent takes over a real open-source project for weeks and staffs all ten departments,
        from engineering to release. The project's own tests decide what worked. No AI judge.</p>
      <div className="lp-ctas">
        <a className="lp-btn is-primary" href="#leaderboard">See the leaderboard <Icon d={ICONS.arrow} size={16} /></a>
        {top && <a className="lp-btn" href={`./model.html?${new URLSearchParams({ version: version.id, model: modelOf(top.entry) })}`}>Browse the companies</a>}
        <span className="lp-actions">{actions}</span>
        <a className="lp-btn is-ghost" href={`./guide.html?version=${encodeURIComponent(version.id)}`}>How it is scored</a>
      </div>
    </div>
    <dl className="lp-stats" aria-label="Key numbers">
      <div className="is-main">
        <dt>Best UADR</dt>
        <dd>{pct(top?.uadr)}</dd>
        <span>{top ? modelOf(top.entry) : "—"}</span>
      </div>
      <div><dt>Companies</dt><dd>{tasks.length}</dd><span>real GitHub projects</span></div>
      <div><dt>Requests</dt><dd>{requests}</dd><span>tickets from real merged changes</span></div>
      <div><dt>Days played</dt><dd>{days.toLocaleString("en-US")}</dd><span>per model, day by day</span></div>
    </dl>
  </section>;
}

const STEPS: { icon: ReactNode; title: string; text: string }[] = [
  { icon: ICONS.repo, title: "Real projects, replayed",
    text: "Trending GitHub projects are replayed day by day: their real tickets, users, colleagues' pull requests, advisories and migrations." },
  { icon: ICONS.org, title: "One agent, ten departments",
    text: "Engineering, review, QA, security, release, production, memory, communication… one model with one memory staffs them all, for weeks." },
  { icon: ICONS.check, title: "Judged by programs only",
    text: "Hidden tests taken from the project's real fixes decide every verdict, in production, at the end. Nothing is graded by an AI." },
];

/** Below the leaderboard: how it works, the companies, and the metrics in one line each. */
export function LandingSections({ version }: { version: BenchmarkVersion }) {
  const top = best(version);
  const model = top ? modelOf(top.entry) : "";
  const tasks = [...(top?.entry.tasks ?? [])].sort((a, b) => (a.repo ?? a.id).localeCompare(b.repo ?? b.id, "en", { sensitivity: "base" }));
  return <>
    <section className="lp-section" aria-labelledby="lp-how">
      <header><span className="lp-kicker">Method</span><h2 id="lp-how">How it works</h2></header>
      <ol className="lp-steps">{STEPS.map((step, i) => <li key={step.title}>
        <span className="lp-step-icon"><Icon d={step.icon} /></span>
        <span className="lp-step-n">{String(i + 1).padStart(2, "0")}</span>
        <h3>{step.title}</h3>
        <p>{step.text}</p>
      </li>)}</ol>
    </section>

    {tasks.length > 0 && <section className="lp-section" aria-labelledby="lp-companies">
      <header><span className="lp-kicker">{version.label}</span><h2 id="lp-companies">The {tasks.length} companies</h2>
        <p>Click one to see what the model received, what it did, and what the tests decided, day by day.</p></header>
      <ul className="lp-companies">{tasks.map((task) => {
        const repo = task.repo ?? task.id.replace("__", "/");
        const [owner, name] = repo.includes("/") ? repo.split("/", 2) : ["", repo];
        return <li key={task.id}><a href={`./model.html?${new URLSearchParams({ version: version.id, model, company: task.id })}`}>
          <img src={`https://github.com/${owner}.png?size=64`} alt="" width={28} height={28} loading="lazy"
            onError={(event) => { event.currentTarget.style.visibility = "hidden"; }} />
          <span><small>{owner}</small><strong>{name}</strong></span>
        </a></li>;
      })}</ul>
    </section>}

    <section className="lp-section" aria-labelledby="lp-metrics">
      <header><span className="lp-kicker">Metrics</span><h2 id="lp-metrics">What is measured</h2></header>
      <dl className="lp-metrics">{version.metrics.slice(0, 6).map((metric) => <div key={metric.key}>
        <dt>{metric.label}<span>{metric.direction === "lower" ? "lower is better" : "higher is better"}</span></dt>
        <dd>{metric.description}</dd>
      </div>)}</dl>
      <a className="lp-more" href={`./guide.html?version=${encodeURIComponent(version.id)}#guide-metrics`}>All metrics and formulas <Icon d={ICONS.arrow} size={14} /></a>
    </section>
  </>;
}

/** The footer of every page. */
export function SiteFooter({ versionId }: { versionId?: string }) {
  const q = versionId ? `?version=${encodeURIComponent(versionId)}` : "";
  return <footer className="lp-footer">
    <div className="lp-footer-brand">
      <strong>Unhuman Bench</strong>
      <span>Can an AI run a software company on its own? Judged by programs only.</span>
    </div>
    <nav aria-label="Site">
      <a href={`./${q}`}>Leaderboard</a>
      <a href={`./guide.html${q}`}>Guide</a>
      <a href={`./run.html${q}`}>Run it</a>
      <a href={GITHUB} target="_blank" rel="noreferrer"><Icon d={ICONS.github} size={14} /> GitHub</a>
    </nav>
    <small>© 2026 unhuman-bench</small>
  </footer>;
}
