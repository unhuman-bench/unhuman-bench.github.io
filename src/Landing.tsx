import type { ReactNode } from "react";
import { derive } from "./result-display";
import type { BenchmarkVersion, EntryResult } from "./types";
import "./landing.css";

/** The front page around the leaderboard: what the benchmark is, its numbers, how it works, its companies. */

const modelOf = (entry: EntryResult) => entry.name.split(" · ")[0];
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

/** Below the leaderboard: the companies of the release. */
export function LandingSections({ version }: { version: BenchmarkVersion }) {
  const top = best(version);
  const model = top ? modelOf(top.entry) : "";
  const tasks = [...(top?.entry.tasks ?? [])].sort((a, b) => (a.repo ?? a.id).localeCompare(b.repo ?? b.id, "en", { sensitivity: "base" }));
  return <>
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

  </>;
}

/** The footer of every page. */
export function SiteFooter({ versionId }: { versionId?: string }) {
  const q = versionId ? `?version=${encodeURIComponent(versionId)}` : "";
  return <footer className="lp-footer">
    <div className="lp-footer-brand">
      <strong>Unhuman Bench</strong>
      <span>AI agents running real software projects, judged by programs only.</span>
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
