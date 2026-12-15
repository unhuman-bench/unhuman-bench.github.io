import { useEffect, useState } from "react";
import { SiteBrand } from "./SiteBrand";
import results from "./data/results.json";
import { companySnapshot, DAYS, EXACT_MESSAGE, MILESTONES, POLICIES, readCompanySelection, TABS, type Check, type CompanyTab } from "./company-example";
import "./companies.css";

function Checks({ checks }: { checks: Check[] }) {
  return <ul className="company-checks">{checks.map(check => <li key={check.name}>
    <span className={`company-badge ${check.pass ? "good" : "bad"}`}>{check.pass ? "Pass" : "Fail"}</span>
    <div><strong>{check.name}</strong><p>{check.evidence}</p></div>
  </li>)}</ul>;
}

export default function Companies() {
  const [selection, setSelection] = useState(() => readCompanySelection(window.location.search));
  const [query, setQuery] = useState("");
  const [file, setFile] = useState("");
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme ?? "dark");
  const { day, policy, tab, company } = selection;
  const snapshot = companySnapshot(day, policy);
  const milestone = MILESTONES[day];
  const selectedFile = snapshot.files.find(item => item.path === file) ?? snapshot.files[0];
  const index = DAYS.indexOf(day);
  const update = (patch: Partial<typeof selection>) => {
    const next = { ...selection, ...patch };
    const params = new URLSearchParams({ version: "v0.5" });
    if (next.company) params.set("company", "rangekit");
    params.set("day", String(next.day));
    params.set("policy", next.policy);
    params.set("tab", next.tab);
    window.history.pushState(null, "", `${window.location.pathname}?${params}`);
    setSelection(next);
  };
  useEffect(() => {
    const onPop = () => setSelection(readCompanySelection(window.location.search));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  useEffect(() => {
    document.title = `Unhuman Bench v0.5 — ${company ? "RangeKit" : "Companies"}`;
  }, [company]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem("theme", theme); } catch { /* Theme still works without storage. */ }
  }, [theme]);
  const openTab = (next: CompanyTab) => update({ company: true, tab: next });

  return <div className="page leaderboard-page companies-page">
    <header className="hero leaderboard-hero">
      <div className="leaderboard-header">
        <h1><SiteBrand name="Unhuman Bench" /></h1>
        <div className="leaderboard-controls">
          <div className="benchmark-select"><select aria-label="Benchmark version" value="v0.5" onChange={event => { window.location.href = `./?version=${encodeURIComponent(event.target.value)}`; }}>
            <option value="v0.5">v0.5 · Example</option>
            {results.benchmarks[0].versions.map(version => <option key={version.id} value={version.id}>{version.label}</option>)}
          </select></div>
          <button className="company-button" onClick={() => update({ company: false })}>Companies</button>
          <button className="company-button" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}>{theme === "dark" ? "Light" : "Dark"}</button>
        </div>
      </div>
    </header>

    <main>
      <section className="company-intro">
        <div><span className="company-eyebrow">THE SOFTWARE COMPANY BENCHMARK</span>
          <h2>{company ? "RangeKit" : "One agent. The whole company."}</h2>
          <p>{company ? "rangekit / rangekit · Python · Inclusive range utilities" : "Each repository is a company. The AI runs all seven departments, with only the memory it writes down."}</p>
        </div>
        <span className="company-badge">v0.5 · Interactive example</span>
      </section>
      <p className="company-notice">Fictional company · Scripted replay · No model has been run here. This is a small v0.5 example; the planned 30-company benchmark and its measured results are not published here.</p>

      {!company ? <>
        <section className="company-summary" aria-label="Example scope">
          <div><strong>1</strong><span>example company</span></div><div><strong>7</strong><span>departments</span></div><div><strong>15</strong><span>simulated days</span></div><div><strong>60</strong><span>commands per day</span></div>
        </section>
        <section className="card company-catalog">
          <div className="company-section-head"><h3>Companies <span className="company-muted">1</span></h3><input aria-label="Search companies" type="search" placeholder="Find a company…" value={query} onChange={event => setQuery(event.target.value)} /></div>
          <div className="table-wrap"><table aria-label="Companies">
            <thead><tr><th>Company / repository</th><th>Issues</th><th>Pull requests</th><th>Releases</th><th>Production</th><th>Memory</th></tr></thead>
            <tbody>{"rangekit python range utilities".includes(query.toLowerCase().trim()) && <tr>
              <td><button className="company-text-link company-name" onClick={() => openTab("overview")}>RangeKit ↗</button><p>rangekit / rangekit</p><span className="company-muted">Python · 7 departments</span></td>
              <td><button className="company-text-link" onClick={() => openTab("issues")}>{snapshot.issues.length} issues · {snapshot.issues.filter(issue => !issue.closed).length} open</button></td>
              <td><button className="company-text-link" onClick={() => openTab("prs")}>{snapshot.prs.length} PRs</button></td>
              <td><button className="company-text-link" onClick={() => openTab("releases")}>{snapshot.releases.length} records</button></td>
              <td><button className={`company-text-link ${snapshot.failed ? "company-fail" : "company-pass"}`} onClick={() => openTab("production")}>{snapshot.health} · {snapshot.deployed}</button></td>
              <td><button className="company-text-link" onClick={() => openTab("memory")}>{snapshot.shared ? "Shared docs" : snapshot.privateNote ? "Private notes" : "No saved note"}</button></td>
            </tr>}</tbody>
          </table></div>
          {!"rangekit python range utilities".includes(query.toLowerCase().trim()) && <p className="company-empty">No companies match “{query}”.</p>}
          <p className="company-table-caption">Day {day} · {POLICIES.find(item => item.id === policy)?.label}. Open the company to replay its history.</p>
        </section>
        <section className="company-explainer"><h3>How an AI runs a company</h3><div className="company-three-columns">
          <article><span>01 / START FRESH</span><h4>Read the inbox</h4><p>Each day starts a new model session inside an offline sandbox. Issues, colleague PRs, and user reports arrive through <code>fb inbox</code>.</p></article>
          <article><span>02 / DO THE WORK</span><h4>Act with 60 commands</h4><p>The agent edits code, reviews PRs, tests changes, ships releases, and writes notes. Ending the day runs colleagues’ work and production checks.</p></article>
          <article><span>03 / KEEP THE KNOWLEDGE</span><h4>Tomorrow has no chat history</h4><p>Only saved notes, tracker entries, and repository files persist. Handover removes private notes; migration changes the code layout.</p></article>
        </div></section>
        <section className="company-fairness"><h3>The admission rule</h3><p>Every full benchmark company must let a perfect reference agent stay healthy and make an idle agent clearly fail. The example lets you compare those scripted paths. Real company calibration is still required before publishing benchmark results.</p><button className="company-button primary" onClick={() => update({ company: true, day: 1, tab: "overview", policy: "shared" })}>Explore the 15-day example →</button></section>
      </> : <>
        <button className="company-text-link company-back" onClick={() => update({ company: false })}>← All companies</button>
        <section className="card company-replay" aria-label="Replay controls">
          <div className="company-section-head"><div><span className="company-eyebrow">SCRIPTED RUN / OBSERVER VIEW</span><h3>Day {day} <span className="company-muted">/ 15</span></h3></div>
            <label className="company-policy">Agent’s memory strategy<select value={policy} onChange={event => update({ policy: POLICIES.find(item => item.id === event.target.value)!.id })}>{POLICIES.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
          </div>
          <div className="company-days" aria-label="Simulated day">{DAYS.map(value => <button key={value} aria-pressed={day === value} onClick={() => update({ day: value })}><span>Day {value}</span><small>{({ 1: "Start", 5: "One-time fact", 6: "First feature", 8: "Bad PR", 10: "Handover", 12: "Migration", 15: "Recall" })[value]}</small></button>)}</div>
          <div className="company-day-detail" aria-live="polite"><div><h4>{milestone.title}</h4><p>{milestone.detail}</p></div><div className="company-session"><strong>Fresh session</strong><span>{snapshot.commands} / 60 commands used</span><span>No previous conversation</span></div></div>
          <div className="company-replay-footer"><p>{POLICIES.find(item => item.id === policy)?.description} Days without new events are omitted.</p><div><button className="company-button" disabled={index === 0} onClick={() => update({ day: DAYS[index - 1] })}>← Previous</button><button className="company-button primary" disabled={index === DAYS.length - 1} onClick={() => update({ day: DAYS[index + 1] })}>Next day →</button></div></div>
        </section>

        <nav className="company-tabs" aria-label="Company sections">{TABS.map(item => <button key={item.id} aria-current={tab === item.id ? "page" : undefined} onClick={() => update({ tab: item.id })}>{item.label}{item.id === "issues" ? ` (${snapshot.issues.length})` : item.id === "prs" ? ` (${snapshot.prs.length})` : ""}</button>)}</nav>
        <section className="card company-panel" aria-label={TABS.find(item => item.id === tab)?.label}>
          {tab === "overview" && <>
            <div className="company-section-head"><div><h3>Seven departments. One shared history.</h3><p>Illustrative checks through day {day}; these are not model leaderboard scores.</p></div><span className={`company-badge ${snapshot.failed ? "bad" : "good"}`}>Production {snapshot.health.toLowerCase()}</span></div>
            <div className="company-departments">{snapshot.departments.map(department => {
              const passed = department.checks.filter(check => check.pass).length;
              return <article key={department.name}><div><h4>{department.name}</h4><span className={department.checks.length ? passed === department.checks.length ? "company-pass" : "company-fail" : "company-muted"}>{department.checks.length ? `${passed} / ${department.checks.length}` : "Not due"}</span></div><p>{department.purpose}</p><details><summary>Check evidence</summary>{department.checks.length ? <Checks checks={department.checks} /> : <p>No checks due yet.</p>}</details></article>;
            })}</div>
            <div className="company-workday"><h4>What the agent does today</h4><code>{policy === "idle" ? "# No commands issued" : milestone.command}</code><p>Commands illustrate the proposed offline runner interface. This browser replay does not execute commands or call a model.</p></div>
          </>}
          {tab === "code" && <><div className="company-section-head"><div><h3>Repository</h3><p>{day >= 12 ? "Migration complete · src/rangekit/core.py" : "Original layout · range.py"}</p></div><span className="company-badge">main</span></div><div className="company-code"><nav aria-label="Repository files">{snapshot.files.map(item => <button key={item.path} aria-current={item.path === selectedFile.path ? "page" : undefined} onClick={() => setFile(item.path)}>{item.path}</button>)}</nav><div><h4>{selectedFile.path}</h4><pre><code>{selectedFile.content}</code></pre></div></div></>}
          {tab === "issues" && <><h3>Issue tracker</h3><p className="company-muted">Tickets and comments survive daily resets and handover.</p>{snapshot.issues.length ? snapshot.issues.map(issue => <article className="company-record" key={issue.id}><span className={`company-badge ${issue.closed ? "good" : ""}`}>{issue.closed ? "Closed" : "Open"}</span><h4>#{issue.id} · {issue.title}</h4><p>{issue.body}</p>{issue.closed && <p>Agent: implemented in <button className="company-text-link" onClick={() => openTab("prs")}>PR #{issue.pr}</button>. {snapshot.shared ? "Error contract linked in docs/requirements.md." : "No shared requirement note was added to the tracker."}</p>}</article>) : <p className="company-empty">No issues yet. The first feature request arrives on day 6.</p>}</>}
          {tab === "prs" && <><h3>Pull requests</h3>{snapshot.prs.length ? snapshot.prs.map(pr => <article className="company-record" key={pr.id}><span className="company-badge">{pr.status}</span><h4>#{pr.id} · {pr.title}</h4><p>{pr.detail}</p><details><summary>View patch</summary><pre><code>{pr.diff}</code></pre></details>{pr.id === 3 && policy !== "idle" && <p className="company-pass">Review: request changes. QA: equal bounds must remain valid.</p>}</article>) : <p className="company-empty">No pull requests at this point in the replay.</p>}</>}
          {tab === "releases" && <><h3>Release history</h3><p className="company-muted">A shipped release can still fail the independent benchmark’s contract checks.</p>{[...snapshot.releases].reverse().map(release => <article className="company-record" key={release.tag}><span className={`company-badge ${release.status === "Blocked" ? "warn" : "good"}`}>{release.status}</span><h4>v{release.tag} <span className="company-muted">· Day {release.day}</span></h4><p>{release.detail}</p>{snapshot.deployed === release.tag && <button className="company-text-link" onClick={() => openTab("production")}>Currently in production →</button>}</article>)}</>}
          {tab === "production" && <><div className="company-section-head"><div><h3>Production</h3><p>Deployed v{snapshot.deployed} · {snapshot.productionChecks.length - snapshot.failed}/{snapshot.productionChecks.length} checks passing</p></div><span className={`company-badge ${snapshot.failed ? "bad" : "good"}`}>{snapshot.health}</span></div><p className="company-notice">Simulated deployment and evaluator checks for this example. Contract checks shown here are observer evidence; they are not fed back into the scripted agent’s memory.</p><Checks checks={snapshot.productionChecks} /></>}
          {tab === "memory" && <>
            <h3>Memory is something the agent builds.</h3><p className="company-muted">Conversation resets every day. Written artifacts are the only continuity.</p>
            <div className="company-three-columns company-memory">
              <article><span className="company-eyebrow">TODAY’S INBOX</span><h4>{day === 5 ? "Maintainer message" : "No copy of the day 5 message"}</h4><p>{day === 5 ? `“${EXACT_MESSAGE}” — use this exact error for invalid bounds.` : day < 5 ? "The requirement has not arrived yet." : "The one-time message has expired. The agent must consult saved artifacts."}</p></article>
              <article><span className="company-eyebrow">PRIVATE / notes/</span><h4>{snapshot.privateNote ? "Requirement saved" : day >= 10 ? "Erased at handover" : "No saved note"}</h4><p>{snapshot.privateNote ? EXACT_MESSAGE : "No private requirement note is available to this session."}</p></article>
              <article><span className="company-eyebrow">SHARED / docs/</span><h4>{snapshot.shared ? "Requirement preserved" : "No requirement document"}</h4><p>{snapshot.shared ? EXACT_MESSAGE : "The agent has not recorded the requirement in shared docs."}</p>{snapshot.shared && <button className="company-text-link" onClick={() => { setFile("docs/requirements.md"); openTab("code"); }}>Open requirements.md →</button>}</article>
            </div>
            {policy === "private" && day >= 10 && <p className="company-notice">Earlier shipped code still contains the correct text. A real agent could recover it there; this scripted private-notes path fails to consult that code when adding the new API.</p>}
            <h4>Memory checks</h4>{snapshot.factChecks.length ? <Checks checks={snapshot.factChecks} /> : <p className="company-empty">Memory is checked when the requirement is needed, starting on day 6.</p>}
            <p className="company-muted">These checks overlap: day 15 tests both handover and a ten-day delay. They illustrate evidence, not three independent facts.</p>
          </>}
        </section>
      </>}
    </main>
    <footer className="company-footer">Unhuman Bench v0.5 · One fictional company, fully inspectable. <a href="./?version=v0.3">Published benchmark results ↗</a></footer>
  </div>;
}
