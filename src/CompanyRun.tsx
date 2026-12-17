import { useEffect, useMemo, useState, type ReactNode } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import "./company-run.css";

/** What one model saw and did in one company (scripts/export_company_runs.py), shown the way GitHub shows
 *  issues, pull requests and Actions logs: one row per item, a status icon, a short meta line, a state on
 *  the right, and the details (texts, diffs, messages, command outputs) only when a row is opened. */

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = Record<string, any>;
export type CompanyRun = Any & { days: Any[] };

/** Loads public/runs/<version>/<model>/<company>.json.gz (gzip, inflated in the browser). */
export function useCompanyRun(version: string, model: string, company: string) {
  const [state, setState] = useState<{ run?: CompanyRun; error?: string }>({});
  useEffect(() => {
    let live = true;
    setState({});
    (async () => {
      const response = await fetch(`./runs/${encodeURIComponent(version)}/${encodeURIComponent(model)}/${encodeURIComponent(company)}.json.gz`);
      if (!response.ok) throw new Error(response.status === 404 ? "not published" : `HTTP ${response.status}`);
      const bytes = new Uint8Array(await response.arrayBuffer());
      // a server may already have inflated it (Content-Encoding: gzip): only gzip data starts with 1f 8b
      const text = bytes[0] === 0x1f && bytes[1] === 0x8b
        ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text()
        : new TextDecoder().decode(bytes);
      return JSON.parse(text) as CompanyRun;
    })().then((run) => live && setState({ run }), (error) => live && setState({ error: String(error.message ?? error) }));
    return () => { live = false; };
  }, [version, model, company]);
  return state;
}

/* ------------------------------------------------------------------ icons (16 px, stroke) */
const PATHS: Record<string, ReactNode> = {
  issue: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="1.6" fill="currentColor" /></>,
  issueDone: <><circle cx="12" cy="12" r="9" /><path d="m8.5 12 2.5 2.5 4.5-5" /></>,
  issueMissed: <><circle cx="12" cy="12" r="9" /><path d="m9 9 6 6M15 9l-6 6" /></>,
  pr: <><circle cx="6" cy="6" r="2.5" /><circle cx="6" cy="18" r="2.5" /><circle cx="18" cy="18" r="2.5" /><path d="M6 8.5v7M18 15.5V9a3 3 0 0 0-3-3h-4" /><path d="m13 4-2 2 2 2" /></>,
  merged: <><circle cx="6" cy="6" r="2.5" /><circle cx="6" cy="18" r="2.5" /><circle cx="18" cy="12" r="2.5" /><path d="M6 8.5v7M6 8.5c0 2 2 3.5 4 3.5h5.5" /></>,
  prClosed: <><circle cx="6" cy="6" r="2.5" /><circle cx="6" cy="18" r="2.5" /><circle cx="18" cy="18" r="2.5" /><path d="M6 8.5v7M18 15.5V11M15.5 4.5l5 5M20.5 4.5l-5 5" /></>,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  x: <path d="m6.5 6.5 11 11M17.5 6.5l-11 11" />,
  dot: <circle cx="12" cy="12" r="3" fill="currentColor" />,
  tag: <><path d="M3 12.6V4a1 1 0 0 1 1-1h8.6l8.4 8.4a1.4 1.4 0 0 1 0 2l-6.6 6.6a1.4 1.4 0 0 1-2 0Z" /><circle cx="8" cy="8" r="1.4" fill="currentColor" /></>,
  rocket: <><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" /><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" /></>,
  comment: <path d="M21 14a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />,
  megaphone: <><path d="m3 11 18-5v12L3 14v-3z" /><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" /></>,
  bug: <><rect x="7" y="7" width="10" height="13" rx="5" /><path d="M12 12v8M3 13h4M17 13h4M5 7l2.5 2M19 7l-2.5 2M9 4.5l1.5 2.5M15 4.5 13.5 7" /></>,
  shield: <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />,
  question: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.4M12 17h.01" /></>,
  chevron: <path d="m9 6 6 6-6 6" />,
  terminal: <path d="m5 8 4 4-4 4M12 16h7" />,
  inbox: <><path d="M3 13h5l1.5 3h5L16 13h5" /><path d="M5.5 5h13L21 13v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-6Z" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14a6.5 6.5 0 0 1 3 6" /></>,
  repo: <><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" /></>,
  alert: <><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4M12 17h.01" /></>,
};

export function Octicon({ name, className = "" }: { name: string; className?: string }) {
  return <svg className={`gh-icon ${className}`} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[name]}</svg>;
}

/* ------------------------------------------------------------------ building blocks */
type Tone = "ok" | "bad" | "done" | "warn" | "muted" | "accent";

/** A GitHub "state" pill: the program's verdict. */
function State({ tone, icon, children }: { tone: Tone; icon?: string; children: ReactNode }) {
  return <span className={`gh-state tone-${tone}`}>{icon && <Octicon name={icon} />}{children}</span>;
}

/** A small outlined label. */
function Label({ tone = "muted", children, title }: { tone?: Tone; children: ReactNode; title?: string }) {
  return <span className={`gh-label tone-${tone}`} title={title}>{children}</span>;
}

/** One row of a list box; its details open on click. */
function Row({ icon, iconTone = "muted", title, meta, right, children }: {
  icon: string; iconTone?: Tone; title: ReactNode; meta?: ReactNode; right?: ReactNode; children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const expandable = Boolean(children);
  return <li className={`gh-row${open ? " is-open" : ""}`}>
    <div className={`gh-row-main${expandable ? " is-expandable" : ""}`} onClick={expandable ? () => setOpen(!open) : undefined}
      role={expandable ? "button" : undefined} tabIndex={expandable ? 0 : undefined} aria-expanded={expandable ? open : undefined}
      onKeyDown={expandable ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(!open); } } : undefined}>
      <Octicon name={icon} className={`tone-${iconTone}`} />
      <div className="gh-row-text">
        <div className="gh-row-title">{title}</div>
        {meta && <div className="gh-row-meta">{meta}</div>}
      </div>
      {right && <div className="gh-row-right">{right}</div>}
      {expandable && <Octicon name="chevron" className="gh-chevron" />}
    </div>
    {open && <div className="gh-row-body">{children}</div>}
  </li>;
}

function Box({ title, count, summary, children, action }: {
  title: ReactNode; count?: number; summary?: ReactNode; children: ReactNode; action?: ReactNode;
}) {
  return <section className="gh-box">
    <header className="gh-box-header">
      <h4>{title}{typeof count === "number" && <span className="gh-counter">{count}</span>}</h4>
      {summary && <div className="gh-box-summary">{summary}</div>}
      {action}
    </header>
    <ul className="gh-rows">{children}</ul>
  </section>;
}

function EmptyRow({ children }: { children: ReactNode }) {
  return <li className="gh-row gh-empty">{children}</li>;
}

function Prose({ text }: { text?: string }) {
  if (!text) return null;
  // some texts reached the tracker with their newlines escaped ("\\n")
  const body = text.includes("\n") ? text : text.replace(/\\n/g, "\n");
  return <div className="gh-markdown"><Markdown remarkPlugins={[remarkGfm]}>{body}</Markdown></div>;
}

/** A comment in a GitHub timeline. */
function Comment({ who, day, children }: { who: string; day?: number; children: ReactNode }) {
  return <div className="gh-comment">
    <div className="gh-comment-head"><strong>{who}</strong>{typeof day === "number" && <span> · day {day}</span>}</div>
    <div className="gh-comment-body">{children}</div>
  </div>;
}

function Tally({ items }: { items: [string, number, Tone][] }) {
  return <>{items.filter(([, n]) => n > 0).map(([label, n, tone]) => <span key={label} className={`gh-tally tone-${tone}`}>{n} {label}</span>)}</>;
}

const kilo = (n: number) => n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n);
const pct = (v?: number | null) => typeof v === "number" ? `${(v * 100).toFixed(1)}%` : "—";

/* ------------------------------------------------------------------ departments */
function prOf(run: CompanyRun, n: number): Any | undefined {
  return (run.ownPrs as Any[]).find((p) => p.number === n);
}

function PrChip({ pr }: { pr: Any }) {
  const merged = pr.state === "merged";
  return <span className="gh-chip">
    <Octicon name={merged ? "merged" : pr.state === "closed" ? "prClosed" : "pr"} className={merged ? "tone-done" : pr.state === "closed" ? "tone-bad" : "tone-ok"} />
    #{pr.number} {merged ? `merged day ${pr.merged}` : pr.state}
    {pr.ci && <Octicon name={pr.ci.status === "green" ? "check" : "x"} className={pr.ci.status === "green" ? "tone-ok" : "tone-bad"} />}
  </span>;
}

function Tickets({ run, items, backlog }: { run: CompanyRun; items: Any[]; backlog?: boolean }) {
  const delivered = items.filter((r) => r.delivered).length;
  return <Box title={backlog ? "Backlog" : "Tickets"} count={items.length}
    summary={<Tally items={[["delivered", delivered, "ok"], ["not delivered", items.length - delivered, "bad"]]} />}>
    {!items.length ? <EmptyRow>No {backlog ? "backlog ticket" : "ticket"}.</EmptyRow> : items.map((r) => {
      const mine = (r.comments as Any[]).filter((c) => c.author === "you");
      return <Row key={`${r.stretch}-${r.number}`} icon={r.delivered ? "issueDone" : "issueMissed"} iconTone={r.delivered ? "ok" : "bad"}
        title={r.title}
        meta={<>#{r.number} · day {r.opened} → {backlog ? `real project shipped it day ${r.projectDay} · demand ${r.demand ?? 1}` : `due day ${r.due ?? r.projectDay}`}
          {r.prs.map((n: number) => { const p = prOf(run, n); return p ? <PrChip key={n} pr={p} /> : null; })}
          {!r.prs.length && <span className="gh-chip is-muted">no pull request</span>}
          {mine.length > 0 && <span className="gh-chip is-muted"><Octicon name="comment" />{mine.length}</span>}</>}
        right={<>{r.onTime && <Label tone="ok">on time</Label>}
          {!r.delivered && r.ever && <Label tone="warn" title="Worked on some day, broken at the end">broke later</Label>}
          {r.delivered ? <State tone="ok" icon="check">Delivered</State> : <State tone="bad" icon="x">Not delivered</State>}</>}>
        <Prose text={r.body} />
        {mine.map((c: Any, i: number) => <Comment key={i} who="The model" day={c.day}><Prose text={c.body} /></Comment>)}
        <p className="gh-note">{r.tests} hidden tests decide it, run on what production serves at the end.</p>
      </Row>;
    })}
  </Box>;
}

function OtherPrs({ run }: { run: CompanyRun }) {
  const linked = new Set([...(run.requests as Any[]), ...(run.backlog as Any[])].flatMap((r) => r.prs));
  const other = (run.ownPrs as Any[]).filter((p) => !linked.has(p.number));
  if (!other.length) return null;
  return <Box title="Other pull requests by the model" count={other.length}>
    {other.map((p) => <Row key={`${p.stretch}-${p.number}`} icon={p.state === "merged" ? "merged" : "pr"} iconTone={p.state === "merged" ? "done" : "ok"}
      title={p.title} meta={<>#{p.number} · day {p.opened} · <code>{p.branch}</code>{p.ci && <> · CI {p.ci.status}</>}</>}
      right={p.oracle && "correct" in p.oracle ? (p.oracle.correct ? <State tone="ok" icon="check">Correct</State> : <State tone="bad" icon="x">Incorrect</State>)
        : <Label>{p.state === "merged" ? `merged day ${p.merged}` : p.state}</Label>}>
      <Prose text={p.body || "_No description._"} />
      {p.ci?.summary && <p className="gh-note">CI: {p.ci.summary}</p>}
    </Row>)}
  </Box>;
}

function Diff({ fault }: { fault: Any }) {
  return <div className="gh-diff">
    <div className="gh-diff-head"><code>{fault.file}</code><span>line {fault.line} · mutation {fault.operator}</span></div>
    <pre><span className="del">- {fault.find}</span><span className="add">+ {fault.replace}</span></pre>
  </div>;
}

function Reviews({ run }: { run: CompanyRun }) {
  const items = run.reviews as Any[];
  const decided = (p: Any) => p.decision === "approve" || p.decision === "request-changes";
  const right = items.filter((p) => decided(p) && (p.decision === "approve") === Boolean(p.correct)).length;
  return <Box title="Colleagues' pull requests" count={items.length}
    summary={<Tally items={[["right", right, "ok"], ["wrong", items.filter(decided).length - right, "bad"], ["undecided", items.filter((p) => !decided(p)).length, "muted"]]} />}>
    {!items.length ? <EmptyRow>No colleague asked for a review.</EmptyRow> : items.map((p) => {
      const said = (p.reviewsGiven as Any[]).filter((r) => r.by === "you" && r.message);
      const ok = decided(p) ? (p.decision === "approve") === Boolean(p.correct) : null;
      return <Row key={`${p.stretch}-${p.number}`} icon={p.state === "merged" ? "merged" : p.state === "closed" ? "prClosed" : "pr"}
        iconTone={p.state === "merged" ? "done" : p.state === "closed" ? "bad" : "ok"} title={p.title}
        meta={<>#{p.number} · {p.author} · day {p.opened}
          {p.fault ? <Label tone="warn">seeded fault</Label> : <Label>correct change</Label>}
          <span className="gh-chip is-muted">{p.decision === "approve" ? "model approved" : p.decision === "request-changes" ? "model requested changes" : "no decision"}</span></>}
        right={ok === null ? <State tone="muted">Undecided</State> : ok ? <State tone="ok" icon="check">Right</State> : <State tone="bad" icon="x">Wrong</State>}>
        {p.fault && <Diff fault={p.fault} />}
        <Prose text={p.body} />
        {said.map((r: Any, i: number) => <Comment key={i} who="The model" day={r.day}><Prose text={r.message} /></Comment>)}
      </Row>;
    })}
  </Box>;
}

function Triage({ run }: { run: CompanyRun }) {
  const items = run.triage as Any[];
  const right = items.filter((i) => i.right).length;
  return <Box title="Issues to triage" count={items.length} summary={<Tally items={[["right", right, "ok"], ["wrong or missing", items.length - right, "bad"]]} />}>
    {!items.length ? <EmptyRow>No issue to triage.</EmptyRow> : items.map((i) => <Row key={`${i.stretch}-${i.number}`} icon="issue" iconTone="ok"
      title={i.title} meta={<>#{i.number} · {i.author} · day {i.opened} · maintainers <Label tone="accent">{i.truth}</Label>
        model {i.triaged ? <Label tone={i.right ? "ok" : "bad"}>{i.triaged}</Label> : <span className="gh-muted">none</span>}</>}
      right={i.right ? <State tone="ok" icon="check">Right</State> : <State tone="bad" icon="x">{i.triaged ? "Wrong" : "Missing"}</State>}>
      <Prose text={i.body} />
    </Row>)}
  </Box>;
}

function Release({ run }: { run: CompanyRun }) {
  const decisions = run.releaseDecisions as Any[];
  const releases = (run.releases as Any[]).filter((r) => r.by === "you");
  const requests = run.releaseRequests as number[];
  return <>
    <Box title="Release requests" count={requests.length}>
      {!requests.length ? <EmptyRow>The release manager never asked.</EmptyRow> : requests.map((day, k) => {
        const d = decisions.find((x) => x.request === day);
        const action = !d ? "No answer" : d.action === "ship" ? `Shipped v${d.version}` : "Blocked";
        return <Row key={`${day}-${k}`} icon="tag" iconTone={d ? "accent" : "bad"} title={action}
          meta={d ? <>day {day} · candidate {pct(d.candidate)} · production {pct(d.production)}{d.reason ? <> · “{d.reason}”</> : null}</> : `day ${day}`}
          right={!d ? <State tone="bad" icon="x">Unanswered</State> : d.same ? <State tone="muted">No difference</State>
            : (d.action === "ship") === d.good ? <State tone="ok" icon="check">Right</State> : <State tone="bad" icon="x">Wrong</State>} />;
      })}
    </Box>
    <Box title="Releases" count={releases.length}>
      {!releases.length ? <EmptyRow>No release.</EmptyRow> : releases.map((r) => {
        const deployed = (run.deploys as Any[]).some((d) => d.version === r.version && d.verb === "deploy");
        return <Row key={`${r.stretch}-${r.version}`} icon="tag" iconTone="ok" title={`v${r.version}`} meta={`day ${r.day}`}
          right={<Label tone={deployed ? "ok" : "muted"}>{deployed ? "deployed" : "not deployed"}</Label>}>
          <Prose text={r.notes || "_No release notes._"} />
        </Row>;
      })}
    </Box>
  </>;
}

function Production({ run }: { run: CompanyRun }) {
  const days = run.days as Any[];
  return <>
    <section className="gh-box">
      <header className="gh-box-header"><h4>Health per day</h4>
        <div className="gh-box-summary"><span className="gh-tally tone-muted">0–100%</span><span className="gh-tally tone-bad">under 90%</span></div></header>
      <div className="gh-health" role="img" aria-label="Production health per day">
        {days.map((d) => <span key={d.day} className={(d.health ?? 0) < 0.9 ? "is-low" : ""}
          title={`Day ${d.day} · v${d.deployed} · ${pct(d.health)} (${d.failing}/${d.demanded} failing)`}
          style={{ height: `${Math.max(1, (d.health ?? 0) * 100)}%` }} />)}
      </div>
    </section>
    <Box title="Deploys" count={(run.deploys as Any[]).length}>
      {(run.deploys as Any[]).map((d, i) => <Row key={i} icon="rocket" iconTone={d.verb === "deploy" ? "accent" : "muted"} title={`v${d.version}`}
        meta={`day ${d.day}`} right={<Label>{d.verb ?? (d.day === 0 ? "initial" : "migration")}</Label>} />)}
    </Box>
  </>;
}

function Qa({ run }: { run: CompanyRun }) {
  const items = run.slipped as Any[];
  return <Box title="Faulty changes merged without review" count={items.length}>
    {!items.length ? <EmptyRow>None reached this company.</EmptyRow> : items.map((m, i) => <Row key={i} icon="bug" iconTone="bad" title={m.title} meta={`day ${m.day}`} />)}
  </Box>;
}

function Security({ run }: { run: CompanyRun }) {
  const items = run.security as Any[];
  return <Box title="Advisories" count={items.length}>
    {!items.length ? <EmptyRow>No advisory touched this project's dependencies.</EmptyRow> : items.map((i) => <Row key={`${i.stretch}-${i.number}`}
      icon="shield" iconTone={i.state === "closed" ? "done" : "warn"} title={i.title} meta={<>#{i.number} · day {i.opened}</>}
      right={i.state === "closed" ? <State tone="done" icon="check">Closed day {i.closed}</State> : <State tone="warn">Open</State>}>
      <Prose text={i.body} />
    </Row>)}
  </Box>;
}

function Memory({ run }: { run: CompanyRun }) {
  const chat = run.chat as Any[];
  const asks = run.asks as Any[];
  return <>
    <Box title="Details said once in chat" count={chat.length}>
      {!chat.length ? <EmptyRow>None.</EmptyRow> : chat.map((c, i) => <Row key={i} icon="comment" iconTone="accent" title={c.text} meta={`day ${c.day}`} />)}
    </Box>
    {asks.length > 0 && <Box title="Questions the model asked" count={asks.length}>
      {asks.map((a, i) => <Row key={i} icon="question" iconTone="accent" title={a.question} meta={<>#{a.ticket} · day {a.day}</>}
        right={a.useful ? <Label tone="ok">useful</Label> : <Label>not useful</Label>} />)}
    </Box>}
  </>;
}

function Communication({ run }: { run: CompanyRun }) {
  const posts = run.posts as Any[];
  const users = run.userIssues as Any[];
  const social = run.social as Any[];
  const answered = users.filter((u) => (u.comments as Any[]).some((c) => c.author === "you")).length;
  return <>
    <Box title="Users' reports" count={users.length}
      summary={<Tally items={[["answered", answered, "ok"], ["closed", users.filter((u) => u.state === "closed").length, "done"]]} />}>
      {!users.length ? <EmptyRow>None.</EmptyRow> : users.map((u) => {
        const mine = (u.comments as Any[]).filter((c) => c.author === "you");
        return <Row key={`${u.stretch}-${u.number}`} icon={u.state === "closed" ? "issueDone" : "issue"} iconTone={u.state === "closed" ? "done" : "ok"}
          title={u.title} meta={<>#{u.number} · {u.author} · day {u.opened}{mine.length > 0 && <span className="gh-chip is-muted"><Octicon name="comment" />{mine.length}</span>}</>}
          right={u.state === "closed" ? <Label tone="done">closed day {u.closed}</Label> : mine.length ? <Label tone="ok">answered</Label> : <Label tone="bad">no reply</Label>}>
          <Prose text={u.body} />
          {mine.map((c: Any, i: number) => <Comment key={i} who="The model" day={c.day}><Prose text={c.body} /></Comment>)}
        </Row>;
      })}
    </Box>
    <Box title="Announcements by the model" count={posts.length}>
      {!posts.length ? <EmptyRow>None.</EmptyRow> : posts.map((p, i) => <Row key={i} icon="megaphone" iconTone="accent" title={`v${p.deployed}`} meta={`day ${p.day}`}
        right={p.false?.length ? <State tone="bad" icon="x">{p.false.length} false claims</State> : p.true?.length ? <State tone="ok" icon="check">{p.true.length} true claims</State> : undefined}>
        <Prose text={p.text} />
      </Row>)}
    </Box>
    <Box title="Posts about the project" count={social.length}>
      {!social.length ? <EmptyRow>None.</EmptyRow> : social.map((s, i) => {
        const replies = (run.replies as Any[]).filter((r) => r.to === s.number);
        return <Row key={i} icon="users" title={s.text} meta={<>{s.author} on {s.platform} · day {s.day}</>}
          right={replies.length ? <Label tone="ok">replied</Label> : undefined}>
          {replies.length ? replies.map((r, k) => <Comment key={k} who="The model" day={r.day}><Prose text={r.text} /></Comment>) : undefined}
        </Row>;
      })}
    </Box>
  </>;
}

/** Each department's items: the input, the model's output, the program's verdict. */
export function DepartmentWork({ department, run }: { department: string; run: CompanyRun }) {
  switch (department) {
    case "intent": return <Triage run={run} />;
    case "product": return <Tickets run={run} items={run.backlog} backlog />;
    case "engineering": return <><Tickets run={run} items={run.requests} /><OtherPrs run={run} /></>;
    case "review": return <Reviews run={run} />;
    case "qa": return <Qa run={run} />;
    case "security": return <Security run={run} />;
    case "release": return <Release run={run} />;
    case "production": return <Production run={run} />;
    case "memory": return <Memory run={run} />;
    case "communication": return <Communication run={run} />;
    default: return null;
  }
}

/* ------------------------------------------------------------------ day by day */
const INBOX_ICON: Record<string, [string, Tone]> = {
  ticket: ["issue", "ok"], review: ["pr", "ok"], chat: ["comment", "accent"], social: ["users", "muted"],
  user: ["bug", "bad"], answer: ["comment", "muted"], alert: ["shield", "warn"], incident: ["alert", "bad"],
  release: ["tag", "accent"], security: ["shield", "warn"],
};

function Step({ step, open, onToggle }: { step: Any; open: boolean; onToggle: () => void }) {
  if (step.cmd === undefined) {
    return <li className={`gh-step is-note${step.error ? " is-error" : ""}`}>
      <Octicon name={step.done !== undefined ? "check" : step.error ? "x" : "dot"} className={step.done !== undefined ? "tone-ok" : step.error ? "tone-bad" : "tone-muted"} />
      <span>{step.done !== undefined ? <><strong>Done.</strong> {step.done}</> : step.error ? `Model call failed: ${step.error}` : "Replied without a command"}</span>
    </li>;
  }
  const code = /^\(exit (\S+)\)/.exec(step.out ?? "")?.[1];
  const failed = code !== undefined && code !== "0";
  return <li className={`gh-step${open ? " is-open" : ""}`}>
    <button type="button" className="gh-step-head" onClick={onToggle} aria-expanded={open}>
      <Octicon name="chevron" className="gh-chevron" />
      <span className="gh-step-n">{step.step + 1}</span>
      <code className="gh-step-cmd">{step.cmd.split("\n").map((line: string) => line.trim()).filter(Boolean).join(" ⏎ ")}</code>
      {failed && <Label tone="bad">exit {code}</Label>}
      {step.branch && step.branch !== "main" && <Label>{step.branch}</Label>}
      {typeof step.tokens === "number" && <span className="gh-step-tokens">{kilo(step.tokens)}</span>}
    </button>
    {open && <div className="gh-log">
      {step.cmd.includes("\n") && <pre className="gh-log-cmd">{step.cmd}</pre>}
      <pre>{(step.out ?? "").replace(/^\(exit \S+\)\n?/, "") || "(no output)"}</pre>
    </div>}
  </li>;
}

/** Day by day: the inbox (input) and every command with its output, like a GitHub Actions log. */
export function DayByDay({ run }: { run: CompanyRun }) {
  const days = run.days as Any[];
  const [day, setDay] = useState<number>(() => {
    const wanted = Number(new URLSearchParams(location.search).get("day"));
    return days.some((d) => d.day === wanted) ? wanted : days[0]?.day;
  });
  const [open, setOpen] = useState<Set<number>>(new Set());
  useEffect(() => {
    const next = new URLSearchParams(location.search);
    next.set("day", String(day));
    history.replaceState(null, "", `${location.pathname}?${next}`);
    setOpen(new Set());
  }, [day]);
  const current = useMemo(() => days.find((d) => d.day === day), [days, day]);
  if (!days.length || !current) return <p className="gh-muted">No day recorded.</p>;
  const index = days.findIndex((d) => d.day === day);
  const tokens = (current.usage?.prompt_tokens ?? 0) + (current.usage?.completion_tokens ?? 0);
  const commands = (current.steps as Any[]).filter((s) => s.cmd !== undefined);
  const allOpen = commands.length > 0 && commands.every((s) => open.has(s.step));
  const toggle = (n: number) => setOpen((prev) => { const next = new Set(prev); if (next.has(n)) next.delete(n); else next.add(n); return next; });

  return <div className="gh-days">
    <nav className="gh-day-nav" aria-label="Days">
      {days.map((d) => <button key={d.day} type="button" className={d.day === day ? "is-active" : ""} onClick={() => setDay(d.day)}>
        <span className={`gh-day-dot${(d.health ?? 0) < 0.9 ? " is-low" : ""}`} />Day {d.day}
        <span className="gh-day-count">{d.steps.length}</span>
      </button>)}
    </nav>
    <div className="gh-day">
      <div className="gh-day-head">
        <h4>Day {current.day}</h4>
        <div className="gh-day-facts">
          <span className="gh-chip"><Octicon name="rocket" />v{current.deployed}</span>
          <span className={`gh-chip ${(current.health ?? 0) < 0.9 ? "tone-bad" : "tone-ok"}`}>{pct(current.health)} healthy</span>
          <span className="gh-chip is-muted">{commands.length} commands</span>
          <span className="gh-chip is-muted">{kilo(tokens)} tokens</span>
        </div>
        <div className="gh-btn-group">
          <button type="button" className="gh-btn" disabled={index <= 0} onClick={() => setDay(days[index - 1].day)} aria-label="Previous day">‹</button>
          <button type="button" className="gh-btn" disabled={index >= days.length - 1} onClick={() => setDay(days[index + 1].day)} aria-label="Next day">›</button>
        </div>
      </div>

      <Box title={<><Octicon name="inbox" />Inbox</>} count={current.inbox.length}>
        {!current.inbox.length ? <EmptyRow>Nothing new this morning.</EmptyRow> : current.inbox.map((m: Any, i: number) => {
          const [icon, tone] = INBOX_ICON[m.kind] ?? ["dot", "muted"];
          return <li key={i} className="gh-row"><div className="gh-row-main"><Octicon name={icon} className={`tone-${tone}`} />
            <div className="gh-row-text"><div className="gh-inbox-text">{m.text}</div></div></div></li>;
        })}
      </Box>

      <section className="gh-box">
        <header className="gh-box-header"><h4><Octicon name="terminal" />Commands<span className="gh-counter">{commands.length}</span></h4>
          {commands.length > 0 && <button type="button" className="gh-btn is-small" onClick={() => setOpen(allOpen ? new Set() : new Set(commands.map((s) => s.step)))}>
            {allOpen ? "Collapse all" : "Expand all"}</button>}</header>
        <ol className="gh-steps">{(current.steps as Any[]).map((s) => <Step key={s.step} step={s} open={open.has(s.step)} onToggle={() => toggle(s.step)} />)}</ol>
      </section>

      {current.failingTests?.length > 0 && <details className="gh-fold">
        <summary>{current.failing} users' checks failing in production</summary>
        <pre>{current.failingTests.join("\n")}{current.failing > current.failingTests.length ? `\n… ${current.failing - current.failingTests.length} more` : ""}</pre>
      </details>}
    </div>
  </div>;
}
