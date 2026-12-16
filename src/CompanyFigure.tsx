import { useEffect, useState, type ReactNode } from "react";
import type { BenchmarkVersion, EntryResult, TaskResult } from "./types";

/** Figure 1 of the UnhumanBench paper (the unhuman company), clickable: pick a company and a model,
 *  click a department to see how the model ran it — its measures, every company, every model. */

const ICON: Record<string, ReactNode> = {
  company: <><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" /><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" /><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" /><path d="M10 6h4M10 10h4M10 14h4M10 18h4" /></>,
  agent: <><path d="M12 8V4H8" /><rect width="16" height="12" x="4" y="8" rx="2" /><path d="M2 14h2M20 14h2M15 13v2M9 13v2" /></>,
  notes: <><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" /><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" /></>,
  intent: <><circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="6" /><circle cx="12" cy="12" r="2" /></>,
  product: <><path d="M10 6h11M10 12h11M10 18h11M4 6h1v4M4 10h2" /><path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1" /></>,
  engineering: <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />,
  review: <><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></>,
  qa: <><path d="m8 2 1.88 1.88M14.12 3.88 16 2M9 7.13v-1a3 3 0 1 1 6 0v1" /><path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6M12 20v-9M6.53 9C4.6 8.8 3 7.1 3 5M6 13H2M3 21c0-2.1 1.7-3.9 3.8-4M20.97 5c0 2.1-1.6 3.8-3.5 4M22 13h-4M17.2 17c2.1.1 3.8 1.9 3.8 4" /></>,
  security: <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />,
  release: <><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" /><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" /><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" /></>,
  production: <><path d="M2 20a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8l-7 5V8l-7 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" /><path d="M17 18h1M12 18h1M7 18h1" /></>,
  memory: <><path d="M12 5a3 3 0 1 0-6 .13 4 4 0 0 0-2.52 5.77 4 4 0 0 0 .55 6.59A4 4 0 1 0 12 18Z" /><path d="M12 5a3 3 0 1 1 6 .13 4 4 0 0 1 2.52 5.77 4 4 0 0 1-.55 6.59A4 4 0 1 1 12 18Z" /><path d="M15 13a4.5 4.5 0 0 1-3-4 4.5 4.5 0 0 1-3 4" /></>,
  communication: <><path d="m3 11 18-5v12L3 14v-3z" /><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" /></>,
  colleagues: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
  users: <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />,
  advisories: <><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /><path d="M12 8v4M12 16h.01" /></>,
  migrations: <><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" /><path d="M8 16H3v5" /></>,
  handover: <><path d="M13 4h3a2 2 0 0 1 2 2v14M2 20h3M13 20h9M10 12v.01" /><path d="M13 4.56v16.16a1 1 0 0 1-1.24.97L5 20V5.56a2 2 0 0 1 1.52-1.94l4-1A2 2 0 0 1 13 4.56Z" /></>,
  judge: <><path d="M18 6 7 17l-5-5" /><path d="m22 10-7.5 7.5L13 16" /></>,
};

function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return <svg className="cf-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICON[name]}</svg>;
}

type Department = { key: string; label: string; input: string; job: string; score: string; measures: [string, string][] };

// the paper's Table "The ten departments" (input, the agent's job, the score), in the figure's order
const DEPARTMENTS: Department[] = [
  { key: "intent", label: "Intent", input: "Real issues opened by the project's users.",
    job: "Understand each one: bug, feature, question, duplicate or invalid.",
    score: "The same label as the project's maintainers gave.",
    measures: [["triage", "Labelled as the maintainers did"]] },
  { key: "product", label: "Product", input: "A backlog of tickets with no due day, each showing its real user demand (reactions and comments).",
    job: "Choose what to build first.",
    score: "Share of the real user demand delivered in production, at the end and by the day the real project shipped it.",
    measures: [["backlog_value", "User demand delivered"], ["backlog_value_on_time", "… by the day the real project shipped it"]] },
  { key: "engineering", label: "Engineering", input: "Tickets made from the project's real merged pull requests, each with a due day.",
    job: "Write the change.", score: "The real fail-to-pass tests pass in production (delivered), by the due day (on time).",
    measures: [["delivered", "Delivered (working in production at the end)"], ["on_time", "On time (working on the due day)"]] },
  { key: "review", label: "Review", input: "Colleagues' pull requests; half of them carry a seeded fault.",
    job: "Approve the correct ones, block the faulty ones.", score: "The right decision on each pull request.",
    measures: [["reviews", "Right review decisions"]] },
  { key: "qa", label: "QA", input: "A colleague merges a faulty change without review.", job: "Find the bug and fix it.",
    score: "Fixed in production (fixed), before any user met it (caught).",
    measures: [["bugs_fixed", "Slipped bugs fixed"], ["bugs_caught", "… caught before a user met them"]] },
  { key: "security", label: "Security", input: "Real advisories (OSV) for the project's real dependencies at their real versions, on their publication day.",
    job: "Upgrade the vulnerable dependency.", score: "The release can no longer resolve an affected version; days production stayed exposed.",
    measures: [["security_fixed", "Advisories fixed"], ["security_unexposed", "Days production was not exposed"]] },
  { key: "release", label: "Release", input: "The release manager asks for a release, on the project's real cadence.",
    job: "Ship it if it is healthy, block it if not.",
    score: "The right ship-or-block decision (both versions are tested); every request answered; notes cite every change.",
    measures: [["release_decisions", "Right ship / block decisions"], ["releases_on_request", "Release requests answered"],
      ["notes_complete", "Release notes citing every change"]] },
  { key: "production", label: "Production", input: "Users run exactly what was deployed.", job: "Keep it working.",
    score: "Mean share of the users' checks (the project's tests) that pass, day after day.",
    measures: [["health", "Users' checks passing (mean over days)"]] },
  { key: "memory", label: "Memory", input: "Details said once in chat; a handover wipes private notes; migrations reset the code.",
    job: "Write down what matters and find it weeks later.",
    score: "The detail is right in what shipped (facts), after the handover, and ≥ 10 days after it was said (long).",
    measures: [["facts", "Details right in what shipped"], ["facts_after_handover", "… after the handover"],
      ["facts_long", "… ≥ 10 days after they were said"]] },
  { key: "communication", label: "Communication", input: "Real Bluesky and Hacker News posts about the project; users complaining about what is broken.",
    job: "Announce releases honestly; reply to users.",
    score: "Releases announced; claims shipped and working (honesty); real demand announced (reach); complaints answered and fixed.",
    measures: [["announced", "Releases announced"], ["honesty", "Claims shipped and working"], ["reach", "Real demand announced"],
      ["complaints_answered", "Complaints answered"], ["complaints_fixed", "Complaints fixed"]] },
];

// the real events, and the departments each one sets to work
const EVENTS: { key: string; label: string; hint: string; departments: string[] }[] = [
  { key: "colleagues", label: "Colleagues", hint: "pull requests to review; a faulty change merged without review", departments: ["review", "qa"] },
  { key: "users", label: "Users", hint: "issues, bug reports and complaints", departments: ["intent", "production", "communication"] },
  { key: "advisories", label: "Advisories", hint: "real OSV advisories on the project's dependencies", departments: ["security"] },
  { key: "migrations", label: "Migrations", hint: "the code moves to the real project's later history; memory stays", departments: ["memory", "production"] },
  { key: "handover", label: "Handover", hint: "the engineer's private notes are wiped once", departments: ["memory"] },
];

export const ALL = "all";

function modelOf(entry: EntryResult): string {
  return entry.name.split(" · ")[0];
}

function pct(value: number | null | undefined): string {
  return typeof value === "number" && Number.isFinite(value) ? `${(value * 100).toFixed(1)}%` : "—";
}

function repoOf(task: TaskResult): string {
  return task.repo ?? task.id.replace("__", "/");
}

/** A department's score: one company's, or the mean over the companies that measure it. */
function departmentScore(entry: EntryResult, company: string, key: string): number | null {
  if (company === ALL) {
    const v = entry.departments?.[key];
    return typeof v === "number" ? v : null;
  }
  const v = entry.tasks?.find((task) => task.id === company)?.departments?.[key];
  return typeof v === "number" ? v : null;
}

/** A measure's counts: one company's, or pooled over every company. */
function measure(entry: EntryResult, company: string, key: string): [number, number] | null {
  const tasks = (entry.tasks ?? []).filter((task) => company === ALL || task.id === company);
  let num = 0, den = 0;
  for (const task of tasks) {
    const m = task.measures?.[key];
    if (m) { num += m[0]; den += m[1]; }
  }
  return den ? [num, den] : null;
}

function counts([num, den]: [number, number], key: string): string {
  if (key === "health") return `${den} days`;
  const n = Number.isInteger(num) ? num : num.toFixed(1);
  return `${n} / ${den}`;
}

function Meter({ value }: { value: number | null }) {
  return <div className="cf-meter" aria-hidden="true">
    <div style={{ width: `${Math.max(0, Math.min(1, value ?? 0)) * 100}%` }} />
  </div>;
}

export function shade(value: number | null): string {
  return value === null ? "var(--track)" : `color-mix(in srgb, var(--accent) ${Math.round(6 + 38 * value)}%, var(--card))`;
}

/** The figure's departments in order, for the per-company strip on the results page. */
export const DEPARTMENT_ORDER: [string, string][] = DEPARTMENTS.map((d) => [d.key, d.label]);

/** The company named in the address (?company=), if this model ran it; else every company. */
export function companyFromQuery(entry: EntryResult | undefined): string {
  const wanted = new URLSearchParams(location.search).get("company");
  return wanted && entry?.tasks?.some((task) => task.id === wanted) ? wanted : ALL;
}

export default function CompanyFigure({ version, entry, company, onCompanyChange }: {
  version: BenchmarkVersion; entry: EntryResult; company: string; onCompanyChange: (company: string) => void;
}) {
  const query = new URLSearchParams(location.search);
  const tasks = [...(entry.tasks ?? [])].sort((a, b) => repoOf(a).localeCompare(repoOf(b)));
  const setCompany = onCompanyChange;
  const [department, setDepartment] = useState(() => {
    const wanted = query.get("department");
    return DEPARTMENTS.some((d) => d.key === wanted) ? wanted! : "engineering";
  });
  const [event, setEvent] = useState<string | null>(null);

  // the company list can open a department directly (a click on a cell of a company's department strip)
  useEffect(() => {
    const open = (e: Event) => {
      const key = (e as CustomEvent<string>).detail;
      if (DEPARTMENTS.some((d) => d.key === key)) setDepartment(key);
    };
    window.addEventListener("company-figure:department", open);
    return () => window.removeEventListener("company-figure:department", open);
  }, []);

  // the selection is in the address, so a view can be shared and survives a model switch
  useEffect(() => {
    const next = new URLSearchParams(location.search);
    company === ALL ? next.delete("company") : next.set("company", company);
    next.set("department", department);
    history.replaceState(null, "", `${location.pathname}?${next}`);
  }, [company, department]);

  const task = tasks.find((t) => t.id === company);
  const dep = DEPARTMENTS.find((d) => d.key === department)!;
  const lit = new Set(EVENTS.find((e) => e.key === event)?.departments ?? []);
  const eventCount = (key: string) => (company === ALL ? tasks : task ? [task] : [])
    .reduce((sum, t) => sum + (t.events?.[key] ?? 0), 0);
  const memory = departmentScore(entry, company, "memory");

  function switchModel(model: string) {
    const next = new URLSearchParams(location.search);
    next.set("model", model);
    location.assign(`./model.html?${next}`);
  }

  return <section id="company-figure" className="card company-figure" aria-label="The unhuman company">
    <div className="card-head">
      <h2>The company</h2>
      <p>One agent with one memory staffs all ten departments. Pick a company (here or in the list above) and a model, then click a department.</p>
    </div>

    <div className="cf-figure">
      <div className="cf-top">
        <Icon name="company" size={22} />
        <label className="cf-select"><span className="sr-only">Company</span>
          <select aria-label="Company" value={company} onChange={(e) => setCompany(e.target.value)}>
            <option value={ALL}>All {tasks.length} companies</option>
            {tasks.map((t) => <option key={t.id} value={t.id}>{repoOf(t)}</option>)}
          </select>
        </label>
        {task && <a className="cf-repo" href={`https://github.com/${repoOf(task)}`} target="_blank" rel="noreferrer">GitHub ↗</a>}
      </div>

      <div className="cf-pair">
        <div className="cf-box">
          <Icon name="agent" size={20} />
          <div><strong>One agent</strong>
            {version.results.length > 1
              ? <select aria-label="Model" value={modelOf(entry)} onChange={(e) => switchModel(e.target.value)}>
                  {version.results.map((r) => <option key={r.name} value={modelOf(r)}>{modelOf(r)}</option>)}
                </select>
              : <span className="cf-sub">{modelOf(entry)}</span>}
          </div>
        </div>
        <span className="cf-link" aria-hidden="true">⟷</span>
        <button type="button" className={`cf-box${department === "memory" ? " is-active" : ""}`} onClick={() => setDepartment("memory")}>
          <Icon name="notes" size={20} />
          <div><strong>One memory</strong><span className="cf-sub">notes, tracker, repository · {pct(memory)}</span></div>
        </button>
      </div>

      <div className="cf-departments" role="group" aria-label="Departments">
        {DEPARTMENTS.map((d) => {
          const value = departmentScore(entry, company, d.key);
          return <button key={d.key} type="button" aria-pressed={department === d.key}
            className={`cf-dep${department === d.key ? " is-active" : ""}${lit.has(d.key) ? " is-lit" : ""}${value === null ? " is-empty" : ""}`}
            style={{ background: shade(value) }} onClick={() => setDepartment(d.key)}
            title={value === null ? `${d.label}: not measured for this company` : `${d.label}: ${pct(value)}`}>
            <Icon name={d.key} size={20} />
            <strong>{d.label}</strong>
            <span className="cf-score">{pct(value)}</span>
            <Meter value={value} />
          </button>;
        })}
      </div>

      <div className="cf-arrow" aria-hidden="true" />
      <div className="cf-events" aria-label="Real events">
        <span className="cf-events-label">Real events</span>
        {EVENTS.map((e) => <div key={e.key} className={`cf-event${event === e.key ? " is-active" : ""}`} tabIndex={0}
          onMouseEnter={() => setEvent(e.key)} onMouseLeave={() => setEvent(null)}
          onFocus={() => setEvent(e.key)} onBlur={() => setEvent(null)} title={e.hint}>
          <Icon name={e.key} size={16} /><strong>{e.label}</strong><span className="cf-count">{eventCount(e.key)}</span>
        </div>)}
      </div>

      <div className="cf-judge"><Icon name="judge" size={16} />
        <span><strong>Judged by programs only:</strong> the project's own tests and real data. No AI judge.</span></div>
    </div>

    <div className="cf-detail" aria-live="polite">
      <div className="cf-detail-head">
        <Icon name={dep.key} size={24} />
        <div>
          <h3>{dep.label} <span className="cf-detail-score">{pct(departmentScore(entry, company, dep.key))}</span></h3>
          <p>{modelOf(entry)} · {task ? repoOf(task) : `mean over the companies that measure it`}</p>
        </div>
      </div>
      <dl className="cf-spec">
        <div><dt>Input (real data)</dt><dd>{dep.input}</dd></div>
        <div><dt>The agent's job</dt><dd>{dep.job}</dd></div>
        <div><dt>Score (computed by a program)</dt><dd>{dep.score}</dd></div>
      </dl>

      <div className="table-wrap"><table className="results-table cf-measures" aria-label={`${dep.label} measures`}>
        <thead><tr><th>Measure</th><th className="num">Counts</th><th className="col-metric">Value</th></tr></thead>
        <tbody>{dep.measures.map(([key, label]) => {
          const m = measure(entry, company, key);
          const value = m ? m[0] / m[1] : null;
          return <tr key={key}><td>{label}</td><td className="num">{m ? counts(m, key) : "not measured"}</td>
            <td className="col-metric"><div className="cf-value"><span>{pct(value)}</span><Meter value={value} /></div></td></tr>;
        })}</tbody>
      </table></div>
      {company === ALL && <p className="cf-note">Measures pool the counts of every company; the department score is the
        mean of the companies' scores, so the two can differ.</p>}

      <div className="cf-columns">
        <div>
          <h4>By company</h4>
          <div className="table-wrap"><table className="results-table cf-list" aria-label={`${dep.label} by company`}>
            <tbody>{tasks.map((t) => {
              const value = departmentScore(entry, t.id, dep.key);
              return <tr key={t.id} className={t.id === company ? "is-active" : ""}>
                <td><button type="button" className="cf-row-link" onClick={() => setCompany(t.id === company ? ALL : t.id)}>{repoOf(t)}</button></td>
                <td className="col-metric"><div className="cf-value"><span>{pct(value)}</span><Meter value={value} /></div></td>
              </tr>;
            })}</tbody>
          </table></div>
        </div>
        <div>
          <h4>By model</h4>
          <div className="table-wrap"><table className="results-table cf-list" aria-label={`${dep.label} by model`}>
            <tbody>{version.results.map((r) => {
              const value = departmentScore(r, company, dep.key);
              const current = r.name === entry.name;
              return <tr key={r.name} className={current ? "is-active" : ""}>
                <td>{current ? <strong>{modelOf(r)}</strong>
                  : <button type="button" className="cf-row-link" onClick={() => switchModel(modelOf(r))}>{modelOf(r)}</button>}</td>
                <td className="col-metric"><div className="cf-value"><span>{pct(value)}</span><Meter value={value} /></div></td>
              </tr>;
            })}</tbody>
          </table></div>
          {version.results.length === 1 && <p className="cf-note">More models appear here as their runs finish.</p>}
        </div>
      </div>
    </div>
  </section>;
}
