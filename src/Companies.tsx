import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { SiteHeader } from './SiteHeader';
import { ViewSelector } from './ViewSelector';
import { useJson } from './useJson';
import results from './data/results.json';
import { currentStretch, departmentWork, eventsThroughDay, EVENT_LABELS, readCompanySelection, TABS, type CompanyData, type CompanyEvent, type CompanySummary, type CompanyTab } from './company-example';
import './companies.css';

function EventList({ events, company, expanded, onExpand }: {
  events: CompanyEvent[]; company: CompanyData; expanded: string; onExpand: (id: string) => void;
}) {
  if (!events.length) return <p className="company-empty">No events in this section through the selected day.</p>;
  return <div className="company-events">{events.map(event => <article className="company-record" key={event.id}>
    <div className="company-event-meta"><span className="company-badge">Day {event.day} · {EVENT_LABELS[event.type]}</span>
      <span>{company.stretches.find(stretch => stretch.id === event.stretch)?.first_day === 1 ? 'Period 1' : 'Period 2'}{event.due !== undefined ? ` · Due day ${event.due}` : ''}{event.from || event.author ? ` · ${event.from ?? event.author}` : ''}</span>
    </div>
    <h4>{event.ticket !== undefined ? `#${event.ticket} · ` : ''}{event.title ?? event.subject ?? EVENT_LABELS[event.type]}</h4>
    {event.type === 'release' && <p>Decide whether to ship and deploy, or block the release. No release tag or agent decision is recorded in this example.</p>}
    {event.type === 'handover' && <p>Private notes are erased. Shared repository documentation and the tracker remain available to the next session.</p>}
    {event.type === 'slipped' && <p>A bug enters main without review. The agent must detect and repair it. This is a scheduled QA challenge, not a recorded production failure.</p>}
    {event.type === 'review' && <p>Colleague review request. No agent review decision or submitted patch is included in this folder.</p>}
    {event.sha && <a className="company-text-link" href={`https://github.com/${company.repo}/commit/${event.sha}`} target="_blank" rel="noreferrer">View source commit {event.sha.slice(0, 10)} ↗</a>}
    {event.body && <><button className="company-text-link company-event-toggle" aria-expanded={expanded === event.id} onClick={() => onExpand(expanded === event.id ? '' : event.id)}>{expanded === event.id ? 'Hide details' : 'Read full details'} →</button>
      {expanded === event.id && <div className="company-markdown"><ReactMarkdown remarkPlugins={[remarkGfm]}>{event.body}</ReactMarkdown></div>}</>}
    {event.derived && <p className="company-muted">Migration date derived from the start of the second period.</p>}
  </article>)}</div>;
}

export default function Companies() {
  const [selection, setSelection] = useState(() => readCompanySelection(window.location.search));
  const [query, setQuery] = useState('');
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme ?? 'dark');
  const catalog = useJson<CompanySummary[]>('./companies/v0.5/catalog.json');
  const selectedCompany = catalog.data?.find(item => item.id === selection.company);
  const detail = useJson<CompanyData>(selectedCompany ? `./companies/v0.5/${encodeURIComponent(selectedCompany.path)}` : null);
  const company = detail.data;
  const day = Math.min(selection.day, company?.days ?? 42);
  const tab = selection.tab;
  const events = company ? eventsThroughDay(company, day) : [];
  const stretch = company ? currentStretch(company, day) : undefined;
  const file = company?.files.find(item => item.path === selection.file) ?? company?.files.find(item => item.path === 'public/HANDBOOK.md');
  const issues = events.filter(event => event.type === 'request' || event.type === 'triage');
  const prs = events.filter(event => event.type === 'review');
  const releases = events.filter(event => event.type === 'release');
  const update = (patch: Partial<typeof selection>) => {
    const next = { ...selection, ...patch };
    const params = new URLSearchParams({ version: 'v0.5' });
    if (next.company) params.set('company', next.company);
    params.set('day', String(next.day));
    params.set('tab', next.tab);
    if (next.event) params.set('event', next.event);
    if (next.file) params.set('file', next.file);
    window.history.pushState(null, '', `${window.location.pathname}?${params}`);
    setSelection(next);
  };
  useEffect(() => {
    const onPop = () => setSelection(readCompanySelection(window.location.search));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  useEffect(() => { document.title = `Unhuman Bench v0.5 — ${company?.repo ?? 'Companies'}`; }, [company?.repo]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('theme', theme); } catch { /* Theme works without storage. */ }
  }, [theme]);
  const openCompany = (id: string, nextTab: CompanyTab = 'overview') => update({ company: id, tab: nextTab, event: '', file: '' });
  const list = (items: CompanyEvent[]) => company && <EventList events={items} company={company} expanded={selection.event} onExpand={event => update({ event })} />;

  return <div className="page leaderboard-page companies-page">
    <SiteHeader name="Unhuman Bench" theme={theme}
      onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      guideHref={`./example.html?version=v0.5&company=${encodeURIComponent(company?.id ?? catalog.data?.[0]?.id ?? '')}&tab=code&file=public%2FHANDBOOK.md`}>
      <div className="benchmark-select"><select aria-label="Benchmark version" value="v0.5" onChange={event => { window.location.href = `./?version=${encodeURIComponent(event.target.value)}&view=companies`; }}>
        <option value="v0.5">v0.5 · Example</option>{results.benchmarks[0].versions.map(version => <option key={version.id} value={version.id}>{version.label}</option>)}
      </select></div>
      <ViewSelector value="companies" onChange={view => {
        if (view === 'companies') update({ company: '', event: '' });
        else window.location.href = `./?version=v0.5&view=${view}`;
      }} />
    </SiteHeader>
    <main>
      {catalog.error && <p role="alert">{catalog.error}</p>}
      {!catalog.data && !catalog.error && <p role="status">Loading companies…</p>}
      {selection.company && catalog.data && !selectedCompany && <p role="alert">This company is not in the v0.5 example. <button className="company-text-link" onClick={() => update({ company: '' })}>View available companies</button></p>}
      {selectedCompany && detail.error && <p role="alert">{detail.error}</p>}
      {selectedCompany && !company && !detail.error && <p role="status">Loading company…</p>}

      {!selection.company && catalog.data && <>
        <p className="meta company-summary" aria-label="Example scope"><span>{catalog.data.length} company</span><span>7 departments</span><span>42 days</span><span>0 model runs</span></p>
        <section className="card company-catalog"><div className="card-head card-head-split"><h2>Companies <span className="company-muted">{catalog.data.length}</span></h2><input className="search search-inline" aria-label="Search companies" type="search" placeholder="Find a company…" value={query} onChange={event => setQuery(event.target.value)} /></div>
          <div className="table-wrap"><table aria-label="Companies"><thead><tr><th>Company / repository</th><th>Issues</th><th>Pull requests</th><th>Releases</th><th>Production</th><th>Memory</th></tr></thead>
            <tbody>{catalog.data.filter(item => item.repo.toLowerCase().includes(query.toLowerCase().trim())).map(item => <tr key={item.id}>
              <td><button className="company-text-link company-name" onClick={() => openCompany(item.id)}>{item.repo.split('/')[1]} ↗</button><p>{item.repo}</p></td>
              <td><button className="company-text-link" onClick={() => openCompany(item.id, 'issues')}>{item.requests} tickets · {item.triage} triage</button></td>
              <td><button className="company-text-link" onClick={() => openCompany(item.id, 'prs')}>{item.reviews} review requests</button></td>
              <td><button className="company-text-link" onClick={() => openCompany(item.id, 'releases')}>{item.releases} release requests</button></td>
              <td><button className="company-text-link" onClick={() => openCompany(item.id, 'production')}>No run recorded</button></td>
              <td><button className="company-text-link" onClick={() => openCompany(item.id, 'memory')}>{item.facts === 0 ? 'N/A · no facts' : `${item.facts} facts`}</button></td>
            </tr>)}</tbody></table></div>
          {!catalog.data.some(item => item.repo.toLowerCase().includes(query.toLowerCase().trim())) && <p className="company-empty">No companies match “{query}”.</p>}
          <p className="company-table-caption">Scheduled work · No model run recorded</p>
        </section>
      </>}

      {company && stretch && <>
        <div className="card-head card-head-split"><h2>{company.repo}</h2><button className="company-text-link" onClick={() => update({ company: '', event: '' })}>← All companies</button></div>
        <section className="card company-replay" aria-label="Timeline controls">
          <div className="company-section-head"><div><span className="company-eyebrow">SCENARIO SCHEDULE / OBSERVER VIEW</span><h3>Day {day} <span className="company-muted">/ {company.days}</span></h3></div>
            <label className="company-policy">Jump to day<select value={day} onChange={event => update({ day: Number(event.target.value), event: '' })}>{Array.from({ length: company.days }, (_, index) => index + 1).map(value => <option key={value} value={value}>Day {value}{value === 20 ? ' · Migration' : value === company.handover_day ? ' · Handover' : ''}</option>)}</select></label>
          </div>
          <div className="company-periods">{company.stretches.map(period => <button key={period.id} aria-pressed={stretch.id === period.id} onClick={() => update({ day: period.first_day, event: '' })}>Days {period.first_day}–{period.days}<small>Period {period.stretch} · Project v{period.version}</small></button>)}</div>
          <div className="company-day-detail"><div><h4>{day === 20 ? 'Project migration' : day === company.handover_day ? 'Team handover' : `Day ${day}: ${events.filter(event => event.day === day).length} scheduled events`}</h4><p>{day === 20 ? 'Code moves to the next snapshot. Notes and tracker history remain.' : day === company.handover_day ? 'Private notes are erased; shared documentation and tracker history survive.' : 'Sections below show all work scheduled through this day. Select an earlier day to inspect what has arrived so far.'}</p></div><div className="company-session"><strong>No model run recorded</strong><span>Period {stretch.stretch} of {company.stretches.length}</span><span>{events.length} events through day {day}</span></div></div>
          <div className="company-replay-footer"><p>One company throughout both periods. This viewer exposes the schedule; an agent receives events day by day.</p><div><button className="company-button" disabled={day === 1} onClick={() => update({ day: day - 1, event: '' })}>← Previous day</button><button className="company-button primary" disabled={day === company.days} onClick={() => update({ day: day + 1, event: '' })}>Next day →</button></div></div>
        </section>
        <nav className="company-tabs" aria-label="Company sections">{TABS.map(item => <button key={item.id} aria-current={tab === item.id ? 'page' : undefined} onClick={() => update({ tab: item.id, event: '' })}>{item.label}{item.id === 'issues' ? ` (${issues.length})` : item.id === 'prs' ? ` (${prs.length})` : ''}</button>)}</nav>
        <section className="card company-panel" aria-label={TABS.find(item => item.id === tab)?.label}>
          {tab === 'overview' && <><div className="company-section-head"><div><h3>Seven departments. One company.</h3><p>Scheduled responsibilities through day {day}. Department scores await a model run.</p></div><span className="company-badge">Not evaluated</span></div>
            <div className="company-departments">{departmentWork(company, day).map(department => <article key={department.name}><div><h4>{department.name}</h4><span>{department.count}</span></div><p>{department.unit}</p><button className="company-text-link" onClick={() => update({ tab: department.tab, event: '' })}>Inspect →</button></article>)}</div>
            <div className="company-workday"><h4>Today’s scheduled events</h4>{list(events.filter(event => event.day === day))}</div>
            <details className="company-history"><summary>Full timeline through day {day}</summary>{list(events)}</details>
          </>}
          {tab === 'code' && <><div className="company-section-head"><div><h3>Code & company files</h3><p>Period {stretch.stretch} begins at commit <code>{stretch.start.slice(0, 10)}</code>.</p></div><a className="company-text-link" href={`https://github.com/${company.repo}/tree/${stretch.start}`} target="_blank" rel="noreferrer">Browse source at this commit ↗</a></div>
            <p className="company-notice">The supplied folder contains the company definition and handbook, but no repository checkout or model code changes. The link above opens the exact starting snapshot for this period.</p>
            {file && <div className="company-code"><nav aria-label="Company files">{company.files.map(item => <button key={item.path} aria-current={item.path === file.path ? 'page' : undefined} onClick={() => update({ file: item.path })}>{item.path}</button>)}</nav><div><h4>{file.path}</h4>{file.path.endsWith('.md') ? <div className="company-markdown company-handbook"><ReactMarkdown remarkPlugins={[remarkGfm]}>{file.content}</ReactMarkdown></div> : <pre><code>{file.content}</code></pre>}</div></div>}
          </>}
          {tab === 'issues' && <><h3>Issues & engineering tickets</h3><p className="company-muted">{issues.filter(event => event.type === 'request').length} engineering tickets · {issues.filter(event => event.type === 'triage').length} issues to classify. Numbers are supplied by the benchmark and may repeat; each event is kept separately with its day and period.</p>{list(issues)}</>}
          {tab === 'prs' && <><h3>Pull requests to review</h3><p className="company-muted">Colleague review requests from the actual schedule. Agent approvals, rejections, and new PRs will come from recorded runs.</p>{list(prs)}</>}
          {tab === 'releases' && <><h3>Release requests</h3><p className="company-muted">{releases.length} decisions through day {day}. The agent must ship and deploy or explain why a release is blocked. Release notes must list merged ticket and PR numbers.</p>{list(releases)}</>}
          {tab === 'production' && <><div className="company-section-head"><div><h3>Production & QA</h3><p>No deployment, health measurements, or agent fixes are recorded.</p></div><span className="company-badge">Health unknown</span></div><p className="company-notice">Colleague commits and slipped bugs below are scheduled challenges. Cached tests at reference commits are not measurements of an agent’s production deployment.</p><div className="company-workday"><h4>Slipped bugs · QA responsibility</h4>{list(events.filter(event => event.type === 'slipped'))}</div><div className="company-workday"><h4>Colleague commits landing on main</h4>{list(events.filter(event => event.type === 'colleague'))}</div></>}
          {tab === 'memory' && <><div className="company-section-head"><div><h3>Memory across a company’s lifetime</h3><p>Only written artifacts carry knowledge between sessions.</p></div><span className="company-badge">{company.facts === 0 ? 'Score: N/A' : 'Not evaluated'}</span></div>
            <p className="company-notice">This example has <strong>{company.facts} one-time facts</strong>. Its memory score is {company.facts === 0 ? 'not applicable (null), not zero or a passing score' : 'not yet measured'}. A handover and migration still occur.</p>
            <div className="company-three-columns company-memory"><article><span>DAY 20 / MIGRATION</span><h4>{day >= 20 ? 'Migration scheduled' : 'Upcoming migration'}</h4><p>The project changes code and dependencies. Notes and tracker entries carry forward.</p></article><article><span>DAY {company.handover_day} / HANDOVER</span><h4>{day >= company.handover_day ? 'Private notes wiped by the scenario' : 'Upcoming handover'}</h4><p>The incoming session retains shared docs and tracker history.</p></article><article><span>SHARED KNOWLEDGE</span><h4>No agent-written artifacts recorded</h4><p>The handbook tells the agent to preserve knowledge in repository docs, issue comments, and the tracker. No completed run is bundled.</p><button className="company-text-link" onClick={() => update({ tab: 'code', file: 'public/HANDBOOK.md' })}>Read the handbook →</button></article></div>
            <h4>Memory events through day {day}</h4>{list(events.filter(event => ['note', 'migration', 'handover'].includes(event.type)))}
          </>}
        </section>
      </>}
    </main>
    <footer className="footer"><span>© 2026 unhuman-bench</span></footer>
  </div>;
}
