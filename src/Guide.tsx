import { useEffect, useState, type ReactNode } from "react";
import type { Metric } from "./types";
import { METRIC_HINT } from "./hints";
import "./guide.css";

export function GuideLink({ href }: { href: string }) {
  return (
    <a className="guide-toggle" href={href} aria-label="Guide" title="Guide">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.6-3 4.5M12 18.3v.1" />
      </svg>
    </a>
  );
}

export function InfoLink({ label, href }: { label: string; href: string }) {
  return (
    <a className="info-btn" href={href} aria-label={`Guide to ${label}`} title={`Guide to ${label}`}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" />
        <path d="M12 11v5.5M12 7.6v.1" />
      </svg>
    </a>
  );
}

const LEVELS = [
  { id: "L0", name: "Harmful", cai: -12, weakest: -20, description: "The company is worse off than with nobody at work. Its CAI is below zero." },
  { id: "L1", name: "Assisting", cai: 35, weakest: 20, description: "The agent contributes, but its weakest department closes less than half the gap to the real team." },
  { id: "L2", name: "Partial autonomy", cai: 72, weakest: 60, description: "Every scored department closes at least half the gap. The company still needs help to reach L3." },
  { id: "L3", name: "Runs alone", cai: 98, weakest: 97, description: "Every scored department closes at least 95% of the gap, with no recorded harm." },
];

function FlowIcon({ children }: { children: ReactNode }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>;
}

function AutonomyGraph() {
  const [selected, setSelected] = useState(1);
  const level = LEVELS[selected];
  const x = (value: number) => 64 + (value + 25) / 125 * 610;
  const y = (value: number) => 290 - (value + 25) / 125 * 260;
  return <div className="guide-lab">
    <div className="guide-lab-heading"><span className="guide-eyebrow">Explore the levels</span><span>Illustrative company · not model results</span></div>
    <div className="guide-level-buttons" role="group" aria-label="Choose an autonomy example">
      {LEVELS.map((item, index) => <button type="button" key={item.id} aria-pressed={selected === index}
        className={`guide-level level-${index}`} onClick={() => setSelected(index)}><strong>{item.id}</strong><span>{item.name}</span></button>)}
    </div>
    <div className="guide-lab-body">
      <div className="guide-plot-scroll" tabIndex={0} role="region" aria-label="Autonomy example graph">
        <svg className="guide-plot" viewBox="0 0 720 350" role="img" aria-labelledby="guide-plot-title guide-plot-desc">
          <title id="guide-plot-title">How to read the autonomy chart</title>
          <desc id="guide-plot-desc">{`${level.id}: CAI ${level.cai}%, weakest department ${level.weakest}%. Up means higher CAI; right means a stronger weakest department. These are illustrative values for one company.`}</desc>
          <rect className="guide-zone zone-l1" x={x(-25)} y={y(100)} width={x(50) - x(-25)} height={y(0) - y(100)} />
          <rect className="guide-zone zone-l2" x={x(50)} y={y(100)} width={x(95) - x(50)} height={y(0) - y(100)} />
          <rect className="guide-zone zone-l3" x={x(95)} y={y(100)} width={x(100) - x(95)} height={y(0) - y(100)} />
          <rect className="guide-zone zone-l0" x={x(-25)} y={y(0)} width={610} height={y(-25) - y(0)} />
          {[-25, 0, 50, 100].map(value => <g key={value}>
            <line className="guide-grid" x1={64} x2={674} y1={y(value)} y2={y(value)} />
            <text x={52} y={y(value) + 4} textAnchor="end">{value}%</text>
          </g>)}
          {[0, 50, 95].map(value => <g key={value}>
            <line className="guide-threshold" x1={x(value)} x2={x(value)} y1={30} y2={290} />
            <text x={x(value)} y={312} textAnchor="middle">{value}%</text>
          </g>)}
          <text x={64} y={17} className="guide-axis-title">CAI ↑</text>
          <text x={369} y={338} textAnchor="middle" className="guide-axis-title">Weakest department →</text>
          <line className="guide-projection" x1={64} x2={x(level.weakest)} y1={y(level.cai)} y2={y(level.cai)} />
          <line className="guide-projection" x1={x(level.weakest)} x2={x(level.weakest)} y1={y(level.cai)} y2={290} />
          <circle className="guide-marker-halo" cx={x(level.weakest)} cy={y(level.cai)} r={18} />
          <circle className="guide-marker" cx={x(level.weakest)} cy={y(level.cai)} r={7} />
          <text className="guide-marker-label" x={x(level.weakest) + (selected === 3 ? -25 : 25)} y={y(level.cai) + 5} textAnchor={selected === 3 ? "end" : "start"}>{level.id}</text>
        </svg>
      </div>
      <div className="guide-example" aria-live="polite" aria-atomic="true">
        <span className="guide-eyebrow">{level.id} · {level.name}</span>
        <div className="guide-example-score">{level.cai}<span>% CAI</span></div>
        <p>{level.description}</p>
        <div className="guide-example-weakest"><span>Weakest department</span><strong>{level.weakest}%</strong></div>
      </div>
    </div>
  </div>;
}

export function Guide({ metrics, episodes, versionId }: { metrics: Metric[]; episodes: string; versionId: string }) {
  useEffect(() => {
    const scrollToSection = () => document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
    scrollToSection();
    window.addEventListener("hashchange", scrollToSection);
    return () => window.removeEventListener("hashchange", scrollToSection);
  }, []);
  const q = `?version=${encodeURIComponent(versionId)}`;
  const otherMetrics = metrics.filter(metric => !["cai", "uadr", "far"].includes(metric.key));

  return <main className="guide-document guide-visual">
    <header className="guide-intro">
      <span className="guide-eyebrow">The guide · {versionId}</span>
      <h1>How the benchmark works.</h1>
      <p>One model takes a real software project through weeks of work. Follow what it does, what reaches production, and how much of the company it can handle.</p>
      <div className="guide-intro-links"><a href={`./${q}`}>Explore results <span aria-hidden="true">→</span></a></div>
    </header>
    <nav className="guide-contents" aria-label="Guide sections">
      <a href="#guide-episode">01 · The workflow</a><a href="#guide-metrics">02 · The scores</a>
      <a href="#guide-positioning">03 · The graph</a><a href="#guide-table">04 · The results</a>
    </nav>

    <section id="guide-episode">
      <div className="guide-section-heading"><span className="guide-section-number">01</span><div><h2>A company, one day at a time</h2><p>The project keeps moving. The agent has to keep up.</p></div></div>
      <ol className="guide-flow" aria-label="Benchmark workflow">
        <li><div className="guide-flow-icon"><FlowIcon><rect x="3" y="4" width="18" height="17" rx="3" /><path d="M7 2v4m10-4v4M3 10h18M8 14h3m-3 3h7" /></FlowIcon></div><span className="guide-eyebrow">01 / Receive</span><h3>Real work arrives</h3><p>Tickets, reviews, user reports and security alerts enter the daily inbox.</p></li>
        <li id="guide-architectures"><div className="guide-flow-icon"><FlowIcon><path d="m5 7 5 5-5 5m8 0h6" /><rect x="2" y="3" width="20" height="18" rx="3" /></FlowIcon></div><span className="guide-eyebrow">02 / Act</span><h3>The agent works</h3><p>One model plans, edits code, tests, reviews changes and updates its shared memory.</p></li>
        <li><div className="guide-flow-icon"><FlowIcon><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" /></FlowIcon></div><span className="guide-eyebrow">03 / Ship</span><h3>Changes go live</h3><p>The agent decides what to release and deploy. Users encounter what actually runs.</p></li>
        <li><div className="guide-flow-icon"><FlowIcon><path d="m5 12 4 4L19 6M5 21h14" /></FlowIcon></div><span className="guide-eyebrow">04 / Measure</span><h3>Outcomes count</h3><p>Hidden tests and recorded project state measure deliveries, mistakes and recovery.</p></li>
      </ol>
      <div className="guide-loop"><span aria-hidden="true">↳</span> Next day: the repository, tracker and notes carry forward. The conversation starts fresh.</div>
      <p className="guide-scope">{episodes}</p>
    </section>

    <section id="guide-metrics">
      <div className="guide-section-heading"><span className="guide-section-number">02</span><div><h2>Read the score, then the tradeoffs</h2><p>Start with autonomy. Check delivery, mistakes and the tokens spent getting there.</p></div></div>
      <div className="guide-score-cards">
        <article className="guide-score-card guide-score-main"><span className="guide-eyebrow">Main score · higher is better</span><h3>CAI <span>Company Autonomy Index</span></h3><p>How much of the whole company’s work the model handles, relative to an idle company and the real team.</p>
          <div className="guide-baseline"><div><strong>0%</strong><span>Nobody at work</span></div><div className="guide-baseline-line" aria-hidden="true" /><div><strong>100%</strong><span>The real team</span></div></div>
          <p className="guide-card-note">Below zero means harm. Scores combine measured work across the company’s ten departments; unfinished companies count as zero.</p>
        </article>
        <article className="guide-score-card"><span className="guide-eyebrow">Delivery · higher is better</span><h3>UADR</h3><p>The share of requested changes that work in production at the end.</p><div className="guide-formula">Delivered requests / all requests</div></article>
        <article className="guide-score-card"><span className="guide-eyebrow">Mistakes · lower is better</span><h3>FAR</h3><p>The share of faulty changes the agent lets through its review and release decisions.</p><div className="guide-formula">Faulty changes accepted / faulty changes judged</div></article>
        <article className="guide-score-card"><span className="guide-eyebrow">Usage · summed across selected companies</span><h3>Total tokens</h3><p>All recorded prompt and completion tokens. Selecting one company shows that company’s total; selecting several adds their totals together.</p><div className="guide-formula">Prompt tokens + completion tokens</div></article>
      </div>
      <div className="guide-outcome-block" id="guide-matrix"><h3>What happens to a change?</h3><p>Correctness and the agent’s decision are separate. Both matter.</p>
        <div className="guide-outcome-grid">
          <div className="guide-outcome-good"><span>Correct + accepted</span><strong>Good work delivered</strong><small>TA · true acceptance</small></div>
          <div className="guide-outcome-bad"><span>Faulty + accepted</span><strong>A mistake gets through</strong><small>FA · false acceptance</small></div>
          <div className="guide-outcome-bad"><span>Correct + rejected</span><strong>Good work is blocked</strong><small>FR · false rejection</small></div>
          <div className="guide-outcome-good"><span>Faulty + rejected</span><strong>A mistake is caught</strong><small>TR · true rejection</small></div>
        </div>
      </div>
      <details className="guide-reference"><summary>More score definitions</summary><dl>{otherMetrics.map(metric => <div key={metric.key}><dt>{metric.label} <span>{metric.direction === "higher" ? "Higher" : "Lower"} is better</span></dt><dd>{METRIC_HINT[metric.key] ?? metric.description}{metric.formula && <code>{metric.formula}</code>}</dd></div>)}</dl></details>
    </section>

    <section id="guide-positioning">
      <div className="guide-section-heading"><span className="guide-section-number">03</span><div><h2>Higher scores. Fewer weak spots.</h2><p>Up means more work handled overall. Right means a stronger weakest department.</p></div></div>
      <AutonomyGraph />
      <div className="guide-reading-notes"><p><strong>Why two axes?</strong> A high overall score can hide a department that still needs people. A company’s autonomy level also depends on its weakest department.</p><p><strong>On the results chart</strong> Each dot represents a model across all companies. Its horizontal position averages the weakest-department score of its recorded companies; its vertical line shows the 95% CAI interval. Filters select models.</p></div>
    </section>

    <section id="guide-table">
      <div className="guide-section-heading"><span className="guide-section-number">04</span><div><h2>From a score to the actual work</h2><p>Open a model, choose a company, and follow its run.</p></div></div>
      <div className="guide-results-path"><a href={`./${q}&view=table`}><span>01</span><strong>Compare models</strong><small>Sort columns and choose metrics.</small><b aria-hidden="true">↗</b></a><a href={`./companies.html${q}`}><span>02</span><strong>Open a company</strong><small>See the project and its recorded results.</small><b aria-hidden="true">↗</b></a><div><span>03</span><strong>Follow the days</strong><small>Read the inbox, commands, code and outcomes.</small></div></div>
      <div className="guide-reading-notes"><p><strong>Table filters</strong> Choose companies, models and metrics. Token totals follow the selected companies. Click a model name to inspect its companies and daily logs.</p><p><strong>Read missing values carefully</strong> A dash means no recorded or defined value. Time and cost remain averages per company run; tokens are totals. Sorting changes row order, while rank remains tied to the main score.</p></div>
    </section>
  </main>;
}
