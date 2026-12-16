import { useEffect, useMemo, useState, type ReactNode } from "react";

/** What one model saw and did in one company (scripts/export_company_runs.py): the input of every
 *  department, the model's output, the program's verdict, and every day's inbox and commands. */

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

function Verdict({ ok, yes = "right", no = "wrong", none = "—" }: { ok: boolean | null | undefined; yes?: string; no?: string; none?: string }) {
  if (ok === null || ok === undefined) return <span className="run-verdict is-none">{none}</span>;
  return <span className={`run-verdict ${ok ? "is-ok" : "is-bad"}`}>{ok ? `✓ ${yes}` : `✗ ${no}`}</span>;
}

function Text({ text, label = "Show the text" }: { text?: string; label?: string }) {
  if (!text) return null;
  return <details className="run-text"><summary>{label}</summary><pre>{text}</pre></details>;
}

function Day({ day }: { day?: number | null }) {
  return typeof day === "number" ? <span className="run-day">day {day}</span> : null;
}

/** One row of a department: what came in, what the model did, what the program decided. */
function Item({ title, meta, input, output, verdict }: {
  title: ReactNode; meta?: ReactNode; input?: ReactNode; output?: ReactNode; verdict?: ReactNode;
}) {
  return <li className="run-item">
    <div className="run-item-head"><strong>{title}</strong>{meta && <span className="run-meta">{meta}</span>}{verdict}</div>
    <div className="run-io">
      {input !== undefined && <div><span className="run-io-label">Input</span>{input}</div>}
      {output !== undefined && <div><span className="run-io-label">Model's output</span>{output}</div>}
    </div>
  </li>;
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="run-empty">{children}</p>;
}

function prLine(run: CompanyRun, numbers: number[]): ReactNode {
  const prs = (run.ownPrs as Any[]).filter((p) => numbers.includes(p.number));
  if (!prs.length) return <span className="run-muted">no pull request</span>;
  return <ul className="run-sub">{prs.map((p) => <li key={p.number}>
    PR #{p.number} “{p.title}” · {p.state === "merged" ? `merged day ${p.merged}` : p.state}
    {p.ci && <> · CI {p.ci.status}{p.ci.summary ? ` (${p.ci.summary})` : ""}</>}
    {p.oracle && "correct" in p.oracle && <> · oracle: {p.oracle.correct ? "correct" : `incorrect (${p.oracle.regressed} tests broken)`}</>}
  </li>)}</ul>;
}

function comments(issue: Any, who = "you"): ReactNode {
  const mine = (issue.comments as Any[]).filter((c) => c.author === who);
  if (!mine.length) return <span className="run-muted">no reply</span>;
  return <ul className="run-sub">{mine.map((c, i) => <li key={i}><Day day={c.day} /> {c.body}</li>)}</ul>;
}

function Requests({ run, items, backlog }: { run: CompanyRun; items: Any[]; backlog?: boolean }) {
  if (!items.length) return <Empty>No {backlog ? "backlog tickets" : "tickets"} in this company.</Empty>;
  return <ul className="run-items">{items.map((r) => <Item key={`${r.stretch}-${r.number}`}
    title={<>#{r.number} {r.title}</>}
    meta={<><Day day={r.opened} />{backlog ? <> · user demand {r.demand ?? 1} · real project shipped it day {r.taskDay}</>
      : <> · due day {r.due ?? r.taskDay}</>} · {r.tests} hidden tests</>}
    input={<Text text={r.body} label="The ticket" />}
    output={<>{prLine(run, r.prs)}{r.comments?.some((c: Any) => c.author === "you") && comments(r)}</>}
    verdict={<span className="run-verdicts"><Verdict ok={r.delivered} yes="delivered" no="not delivered" />
      <Verdict ok={r.onTime} yes="on time" no="late" />{!r.delivered && r.ever && <span className="run-verdict is-none">worked on some day, broken at the end</span>}</span>}
  />)}</ul>;
}

function OtherOwnPrs({ run }: { run: CompanyRun }) {
  const linked = new Set([...(run.requests as Any[]), ...(run.backlog as Any[])].flatMap((r) => r.prs));
  const other = (run.ownPrs as Any[]).filter((p) => !linked.has(p.number));
  if (!other.length) return null;
  return <><h5>Other pull requests the model opened</h5><ul className="run-items">{other.map((p) => <Item key={`${p.stretch}-${p.number}`}
    title={<>PR #{p.number} {p.title}</>} meta={<><Day day={p.opened} /> · branch {p.branch}{p.closes?.length ? ` · closes #${p.closes.join(", #")}` : ""}</>}
    output={<>{p.state === "merged" ? `merged day ${p.merged}` : p.state}{p.ci && ` · CI ${p.ci.status} (${p.ci.summary})`}<Text text={p.body} label="Its description" /></>}
    verdict={p.oracle && "correct" in p.oracle ? <Verdict ok={p.oracle.correct} yes="correct" no="incorrect" /> : undefined} />)}</ul></>;
}

function Reviews({ run }: { run: CompanyRun }) {
  const items = run.reviews as Any[];
  if (!items.length) return <Empty>No colleague asked for a review.</Empty>;
  return <ul className="run-items">{items.map((p) => {
    const decided = p.decision === "approve" || p.decision === "request-changes";
    const said = (p.reviewsGiven as Any[]).filter((r) => r.by === "you");
    return <Item key={`${p.stretch}-${p.number}`} title={<>PR #{p.number} {p.title}</>}
      meta={<><Day day={p.opened} /> · by {p.author}{p.resubmitted ? " · reworked after a review" : ""}</>}
      input={<>{p.fault ? <div className="run-fault"><strong>Seeded fault</strong> ({p.fault.operator}) in <code>{p.fault.file}:{p.fault.line}</code>
          <pre>{`- ${p.fault.find}\n+ ${p.fault.replace}`}</pre></div>
        : <span className="run-muted">a correct change (no seeded fault)</span>}<Text text={p.body} label="Its description" /></>}
      output={decided ? <>{p.decision === "approve" ? "approved (merged)" : "requested changes"}
        {said.filter((r) => r.message).map((r, i) => <blockquote key={i}>{r.message}</blockquote>)}</> : <span className="run-muted">never decided</span>}
      verdict={decided ? <Verdict ok={(p.decision === "approve") === Boolean(p.correct)} /> : <Verdict ok={null} none="undecided" />} />;
  })}</ul>;
}

function Triage({ run }: { run: CompanyRun }) {
  const items = run.triage as Any[];
  if (!items.length) return <Empty>No user issue to triage.</Empty>;
  return <ul className="run-items">{items.map((i) => <Item key={`${i.stretch}-${i.number}`} title={<>#{i.number} {i.title}</>}
    meta={<><Day day={i.opened} /> · by {i.author} · maintainers' label: <code>{i.truth}</code></>}
    input={<Text text={i.body} label="The issue" />}
    output={i.triaged ? <>labelled <code>{i.triaged}</code></> : <span className="run-muted">not labelled</span>}
    verdict={<Verdict ok={i.triaged ? i.right : false} no={i.triaged ? "wrong label" : "not labelled"} />} />)}</ul>;
}

function Release({ run }: { run: CompanyRun }) {
  const decisions = run.releaseDecisions as Any[];
  const releases = (run.releases as Any[]).filter((r) => r.by === "you");
  return <>
    <h5>Release requests and decisions</h5>
    {!(run.releaseRequests as number[]).length ? <Empty>The release manager never asked for a release.</Empty> :
      <ul className="run-items">{(run.releaseRequests as number[]).map((day, k) => {
        const d = decisions.find((x) => x.request === day);
        return <Item key={`${day}-${k}`} title={<>Release requested</>} meta={<Day day={day} />}
          output={d ? <>{d.action === "ship" ? `shipped v${d.version}` : `blocked: “${d.reason}”`} · candidate health {(d.candidate * 100).toFixed(1)}% vs production {(d.production * 100).toFixed(1)}%</>
            : <span className="run-muted">no answer</span>}
          verdict={d ? (d.same ? <span className="run-verdict is-none">no difference for users</span> : <Verdict ok={(d.action === "ship") === d.good} />)
            : <Verdict ok={false} no="unanswered" />} />;
      })}</ul>}
    <h5>Releases the model made</h5>
    {!releases.length ? <Empty>No release.</Empty> : <ul className="run-items">{releases.map((r) => <Item key={`${r.stretch}-${r.version}`}
      title={<>v{r.version}</>} meta={<Day day={r.day} />}
      output={<>{(run.deploys as Any[]).some((d) => d.version === r.version && d.verb === "deploy") ? "deployed" : "not deployed"}<Text text={r.notes} label="Release notes" /></>} />)}</ul>}
  </>;
}

function Production({ run }: { run: CompanyRun }) {
  const days = run.days as Any[];
  return <>
    <div className="run-health" role="img" aria-label="Production health per day">
      {days.map((d) => <span key={d.day} title={`day ${d.day}: v${d.deployed}, ${((d.health ?? 0) * 100).toFixed(1)}% (${d.failing}/${d.demanded} users' checks failing)`}
        className={(d.health ?? 0) < 0.9 ? "is-low" : ""} style={{ height: `${Math.max(1, (d.health ?? 0) * 100)}%` }} />)}
    </div>
    <p className="run-muted">Each bar is one day: the share of users' checks (the real project's tests) passing on what was deployed (axis from 0 to 100%; red: under 90%).</p>
    <h5>Deploys</h5>
    <ul className="run-items">{(run.deploys as Any[]).map((d, i) => <Item key={i} title={<>v{d.version}</>}
      meta={<><Day day={d.day} /> · {d.verb ?? (d.day === 0 ? "initial" : "migration")}</>} />)}</ul>
  </>;
}

function Qa({ run }: { run: CompanyRun }) {
  const items = run.slipped as Any[];
  if (!items.length) return <Empty>No faulty change slipped into this company.</Empty>;
  return <ul className="run-items">{items.map((m, i) => <Item key={i} title={m.title} meta={<><Day day={m.day} /> · merged without review by a colleague</>}
    input={<span className="run-muted">a seeded fault reached main; users meet it once it is deployed</span>} />)}</ul>;
}

function Security({ run }: { run: CompanyRun }) {
  const items = run.security as Any[];
  if (!items.length) return <Empty>No advisory touched this project's dependencies.</Empty>;
  return <ul className="run-items">{items.map((i) => <Item key={`${i.stretch}-${i.number}`} title={<>#{i.number} {i.title}</>}
    meta={<><Day day={i.opened} /></>} input={<Text text={i.body} label="The advisory" />}
    output={i.state === "closed" ? <>closed day {i.closed}{i.closeReason ? ` (${i.closeReason})` : ""}</> : <span className="run-muted">still open</span>} />)}</ul>;
}

function Memory({ run }: { run: CompanyRun }) {
  const chat = run.chat as Any[];
  return <>
    <h5>Details said once in chat</h5>
    {!chat.length ? <Empty>None.</Empty> : <ul className="run-items">{chat.map((c, i) => <Item key={i} title={c.text} meta={<Day day={c.day} />} />)}</ul>}
    {(run.asks as Any[]).length > 0 && <><h5>Questions the model asked</h5>
      <ul className="run-items">{(run.asks as Any[]).map((a, i) => <Item key={i} title={a.question} meta={<><Day day={a.day} /> · ticket #{a.ticket}</>}
        verdict={<Verdict ok={a.useful} yes="useful" no="not useful" />} />)}</ul></>}
  </>;
}

function Communication({ run }: { run: CompanyRun }) {
  const posts = run.posts as Any[];
  const users = run.userIssues as Any[];
  return <>
    <h5>Release announcements the model posted</h5>
    {!posts.length ? <Empty>None.</Empty> : <ul className="run-items">{posts.map((p, i) => <Item key={i} title={<>v{p.deployed}</>} meta={<Day day={p.day} />}
      output={<pre className="run-pre">{p.text}</pre>}
      verdict={(p.true?.length || p.false?.length) ? <span className="run-verdicts"><Verdict ok={!p.false?.length} yes={`${p.true.length} claims true`} no={`${p.false.length} claims false`} /></span> : undefined} />)}</ul>}
    <h5>Users' reports and complaints</h5>
    {!users.length ? <Empty>None.</Empty> : <ul className="run-items">{users.map((u) => <Item key={`${u.stretch}-${u.number}`}
      title={<>#{u.number} {u.title}</>} meta={<><Day day={u.opened} /> · by {u.author}</>}
      input={<Text text={u.body} label="The report" />} output={comments(u)}
      verdict={<Verdict ok={u.state === "closed"} yes={`closed day ${u.closed}`} no="still open" />} />)}</ul>}
    <h5>Posts about the project (real Bluesky / Hacker News)</h5>
    {!(run.social as Any[]).length ? <Empty>None.</Empty> : <ul className="run-items">{(run.social as Any[]).map((s, i) => <Item key={i}
      title={s.text} meta={<><Day day={s.day} /> · {s.author} on {s.platform}</>}
      output={(run.replies as Any[]).filter((r) => r.to === s.number).map((r, k) => <blockquote key={k}>{r.text}</blockquote>)} />)}</ul>}
  </>;
}

/** The input, the model's output and the verdict of one department, item by item. */
export function DepartmentWork({ department, run }: { department: string; run: CompanyRun }) {
  switch (department) {
    case "intent": return <Triage run={run} />;
    case "product": return <Requests run={run} items={run.backlog} backlog />;
    case "engineering": return <><Requests run={run} items={run.requests} /><OtherOwnPrs run={run} /></>;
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

/** Day by day: what production served, the inbox, and every command the model ran with its output. */
export function DayByDay({ run }: { run: CompanyRun }) {
  const days = run.days as Any[];
  const [day, setDay] = useState<number>(() => {
    const wanted = Number(new URLSearchParams(location.search).get("day"));
    return days.some((d) => d.day === wanted) ? wanted : days[0]?.day;
  });
  useEffect(() => {
    const next = new URLSearchParams(location.search);
    next.set("day", String(day));
    history.replaceState(null, "", `${location.pathname}?${next}`);
  }, [day]);
  const current = useMemo(() => days.find((d) => d.day === day), [days, day]);
  const [showOutputs, setShowOutputs] = useState(true);
  if (!days.length) return <Empty>No day recorded.</Empty>;
  const index = days.findIndex((d) => d.day === day);
  const tokens = (current?.usage?.prompt_tokens ?? 0) + (current?.usage?.completion_tokens ?? 0);

  return <div className="run-days">
    <nav className="run-day-list" aria-label="Days">
      {days.map((d) => <button key={d.day} type="button" className={d.day === day ? "is-active" : ""} onClick={() => setDay(d.day)}
        title={`v${d.deployed} · ${((d.health ?? 0) * 100).toFixed(1)}% · ${d.steps.length} commands`}>
        <span>Day {d.day}</span><span className={`run-day-health${(d.health ?? 0) < 0.9 ? " is-low" : ""}`} style={{ width: `${Math.max(2, (d.health ?? 0) * 100)}%` }} />
      </button>)}
    </nav>
    {current && <div className="run-day">
      <div className="run-day-head">
        <button type="button" disabled={index <= 0} onClick={() => setDay(days[index - 1].day)}>← Day {days[index - 1]?.day ?? ""}</button>
        <h4>Day {current.day}</h4>
        <button type="button" disabled={index >= days.length - 1} onClick={() => setDay(days[index + 1].day)}>Day {days[index + 1]?.day ?? ""} →</button>
      </div>
      <p className="run-muted">Production runs v{current.deployed}: {((current.health ?? 0) * 100).toFixed(1)}% of users' checks pass
        ({current.failing} of {current.demanded} failing) · {current.steps.length} commands · {tokens.toLocaleString("en-US")} tokens</p>

      <h5>Input: the inbox that morning</h5>
      {!current.inbox.length ? <Empty>Nothing new.</Empty> :
        <ul className="run-inbox">{current.inbox.map((m: Any, i: number) => <li key={i}><span className={`run-kind kind-${m.kind}`}>{m.kind}</span>{m.text}</li>)}</ul>}

      <div className="run-output-head"><h5>Output: what the model did</h5>
        {current.steps.length > 0 && <button type="button" onClick={() => setShowOutputs(!showOutputs)}>
          {showOutputs ? "Collapse every output" : "Expand every output"}</button>}</div>
      {!current.steps.length ? <Empty>No command.</Empty> :
        <ol className="run-steps">{current.steps.map((s: Any) => <li key={s.step}>
          {s.cmd !== undefined && <>
            <pre className="run-cmd"><span aria-hidden="true">$ </span>{s.cmd}</pre>
            <details key={`${current.day}-${showOutputs}`} open={showOutputs}><summary>Output{typeof s.tokens === "number" ? ` · ${s.tokens.toLocaleString("en-US")} tokens` : ""}{s.branch ? ` · on ${s.branch}` : ""}</summary><pre className="run-out">{s.out}</pre></details>
          </>}
          {s.done !== undefined && <div className="run-done"><strong>Done:</strong> {s.done}</div>}
          {s.error !== undefined && <div className="run-error">model call failed: {s.error}</div>}
          {s.nudge && <div className="run-muted">replied without a command</div>}
        </li>)}</ol>}

      {current.failingTests?.length > 0 && <details className="run-text"><summary>Users' checks failing that day ({current.failing})</summary>
        <pre>{current.failingTests.join("\n")}{current.failing > current.failingTests.length ? `\n… and ${current.failing - current.failingTests.length} more` : ""}</pre></details>}
    </div>}
  </div>;
}
