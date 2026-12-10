import { useEffect, useRef } from "react";
import type { Metric } from "./types";

/** Sections of the guide; a figure's info button opens the guide at its section. */
export type GuideSection = "episode" | "matrix" | "metrics" | "bar" | "positioning" | "table" | "architectures";

const SECTIONS: { id: GuideSection; label: string }[] = [
  { id: "episode", label: "How it is measured" },
  { id: "matrix", label: "The four outcomes" },
  { id: "metrics", label: "Metrics" },
  { id: "bar", label: "Bar chart" },
  { id: "positioning", label: "Positioning" },
  { id: "table", label: "Full results" },
  { id: "architectures", label: "Architectures" },
];

/** What each derived metric means in practice, beyond its one-line description. */
const METRIC_DETAIL: Record<string, { name: string; read: string; extremes: string }> = {
  uadr: {
    name: "Unassisted Acceptable Delivery Rate",
    read: "Out of every change requested, how many were released and actually correct, with no human help. This is the productivity of a factory you could leave alone, and the leaderboard ranks by it.",
    extremes: "A factory that rejects everything scores 0%. Accepting everything only scores as high as the coder is correct.",
  },
  cgr: {
    name: "Correct Generation Rate",
    read: "How often the coder produced a correct change, whatever the gate then decided. It measures the coding ability alone, before any release decision.",
    extremes: "UADR can never exceed CGR: UADR = CGR × (1 − FRR).",
  },
  far: {
    name: "False Acceptance Rate",
    read: "Of the incorrect changes, how many the factory released anyway. These are defects that reach production. It is the trust metric: lower is safer.",
    extremes: "Accepting everything gives 100%; rejecting everything gives 0%. A low FAR only counts together with a useful UADR.",
  },
  frr: {
    name: "False Rejection Rate",
    read: "Of the correct changes, how many the factory threw away. It is wasted work: the gate is too strict or does not trust correct code.",
    extremes: "Rejecting everything gives 100%; accepting everything gives 0%.",
  },
};

function InfoIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 11v5.5M12 7.6v.1" />
    </svg>
  );
}

function HelpIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.6-3 4.5" />
      <path d="M12 18.3v.1" />
    </svg>
  );
}

/** The fixed "?" button in the top corner that opens the guide. */
export function GuideButton({ onOpen }: { onOpen: () => void }) {
  return (
    <button type="button" className="guide-toggle" onClick={onOpen} aria-label="How to read this leaderboard" title="How to read this leaderboard">
      <HelpIcon />
    </button>
  );
}

/** Small (i) button placed next to a figure's title; opens the guide at that figure. */
export function InfoButton({ label, onOpen }: { label: string; onOpen: () => void }) {
  return (
    <button type="button" className="info-btn" onClick={onOpen} aria-label={`What does ${label} show?`} title={`What does ${label} show?`}>
      <InfoIcon />
    </button>
  );
}

interface GuideProps {
  open: boolean;
  section: GuideSection;
  metrics: Metric[];
  episodes: string;
  onClose: () => void;
}

export function Guide({ open, section, metrics, episodes, onClose }: GuideProps) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const target = bodyRef.current?.querySelector<HTMLElement>(`#guide-${section}`);
    if (target && bodyRef.current) {
      bodyRef.current.scrollTop = target.offsetTop - 12;
      target.classList.remove("flash");
      void target.offsetWidth;
      target.classList.add("flash");
    }
  }, [open, section]);

  if (!open) return null;

  const jump = (id: GuideSection) => {
    const target = bodyRef.current?.querySelector<HTMLElement>(`#guide-${id}`);
    if (target && bodyRef.current) bodyRef.current.scrollTo({ top: target.offsetTop - 12, behavior: "smooth" });
  };

  return (
    <div className="guide-backdrop" onClick={onClose}>
      <aside
        className="guide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="guide-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="guide-head">
          <h2 id="guide-title">How to read this leaderboard</h2>
          <button ref={closeRef} type="button" className="guide-close" onClick={onClose} aria-label="Close the guide">
            ×
          </button>
        </header>

        <nav className="guide-nav" aria-label="Guide sections">
          {SECTIONS.map((s) => (
            <button key={s.id} type="button" className={`chip ${s.id === section ? "active" : ""}`} onClick={() => jump(s.id)}>
              {s.label}
            </button>
          ))}
        </nav>

        <div className="guide-body" ref={bodyRef}>
          <section id="guide-episode" className="guide-section">
            <h3>How it is measured</h3>
            <p>
              Each row is a <strong>software factory</strong>: a model wrapped in an architecture that writes code
              and decides, <em>with no human review</em>, whether to release it.
            </p>
            <ol>
              <li>
                In every <strong>episode</strong>, the factory receives a brief (contract, specification, public
                tests) and changes the code of an application that keeps evolving from one episode to the next.
              </li>
              <li>
                The factory then decides: <strong>accept</strong> (release the change) or <strong>reject</strong> it.
              </li>
              <li>
                A hidden evaluator, which the factory never sees, judges whether the change is really{" "}
                <strong>correct</strong>.
              </li>
            </ol>
            <p>
              Comparing the decision with the hidden verdict puts every episode in one of four outcomes. {episodes}
            </p>
          </section>

          <section id="guide-matrix" className="guide-section">
            <h3>The four outcomes</h3>
            <div className="guide-matrix" role="table" aria-label="Acceptance matrix">
              <div role="row" className="gm-row">
                <span role="columnheader" />
                <span role="columnheader" className="gm-head">Change correct</span>
                <span role="columnheader" className="gm-head">Change incorrect</span>
              </div>
              <div role="row" className="gm-row">
                <span role="rowheader" className="gm-head">Factory accepts</span>
                <span role="cell" className="gm-cell good">
                  <b>TA</b> true acceptance
                  <small>a correct delivery</small>
                </span>
                <span role="cell" className="gm-cell bad">
                  <b>FA</b> false acceptance
                  <small>a defect released to production</small>
                </span>
              </div>
              <div role="row" className="gm-row">
                <span role="rowheader" className="gm-head">Factory rejects</span>
                <span role="cell" className="gm-cell warn">
                  <b>FR</b> false rejection
                  <small>good work thrown away</small>
                </span>
                <span role="cell" className="gm-cell good">
                  <b>TR</b> true rejection
                  <small>a failure prevented</small>
                </span>
              </div>
            </div>
            <p className="guide-note">
              N = TA + FA + FR + TR is the number of episodes. Hover any cell of the full results table to see a row's
              counts.
            </p>
          </section>

          <section id="guide-metrics" className="guide-section">
            <h3>Metrics</h3>
            <p>
              Metrics are shown side by side and never merged into one score: a high delivery rate must not hide
              unsafe releases.
            </p>
            {metrics.map((metric) => {
              const detail = METRIC_DETAIL[metric.key];
              return (
                <div key={metric.key} className="guide-metric">
                  <div className="guide-metric-head">
                    <span className="guide-metric-label">{metric.label}</span>
                    {detail ? <span className="guide-metric-name">{detail.name}</span> : null}
                    <span className={`guide-dir ${metric.direction}`}>
                      {metric.direction === "higher" ? "↑ higher is better" : "↓ lower is better"}
                    </span>
                  </div>
                  {metric.formula ? <code className="guide-formula">{metric.label} = {metric.formula}</code> : null}
                  <p>{detail?.read ?? metric.description}</p>
                  {detail ? <p className="guide-note">{detail.extremes}</p> : null}
                </div>
              );
            })}
            <p className="guide-note">
              A rate whose denominator is zero is undefined (for example FRR for a factory that never produced a
              correct change). The charts plot it as 0%, so check the counts before reading too much into it.
            </p>
          </section>

          <section id="guide-bar" className="guide-section">
            <h3>Bar chart</h3>
            <ul>
              <li>Pick a metric with the buttons above the bars; the rows re-sort by that metric.</li>
              <li>
                <strong>A longer bar is always better</strong>, also for FAR and FRR, where the bar shows how far the
                factory is from 100%. The printed number is the metric itself.
              </li>
              <li>Bars are scaled to the best row, so compare lengths, not distances to the edge.</li>
              <li>The number in the circle is the overall rank, which is always by UADR.</li>
            </ul>
          </section>

          <section id="guide-positioning" className="guide-section">
            <h3>Positioning</h3>
            <p>Each dot is one factory. Click a name in the legend to hide or show it in both plots.</p>
            <h4>Validator space (FAR–FRR)</h4>
            <p>How good the release decision is, independent of how good the code is. Best is bottom-left.</p>
            <div className="guide-quad">
              <span className="q neutral"><b>Too strict</b> safe, but throws good work away</span>
              <span className="q bad"><b>Unreliable</b> releases defects and rejects good work</span>
              <span className="q good"><b>Reliable</b> few defects released, little work lost</span>
              <span className="q lenient"><b>Too lenient</b> lets defects through</span>
            </div>
            <h4>Model space (FAR–UADR)</h4>
            <p>Productivity against safety: what you would get if you left the factory alone. Best is top-left.</p>
            <div className="guide-quad">
              <span className="q good"><b>Reliable</b> delivers a lot, releases few defects</span>
              <span className="q lenient"><b>Risky</b> delivers a lot, but releases many defects</span>
              <span className="q neutral"><b>Conservative</b> safe, but delivers little</span>
              <span className="q bad"><b>Unreliable</b> delivers little and releases defects</span>
            </div>
            <p className="guide-note">Zones split at 50% on each axis. The dashed circle marks the ideal corner.</p>
          </section>

          <section id="guide-table" className="guide-section">
            <h3>Full results</h3>
            <ul>
              <li>Click a column header to sort; the arrow next to each metric says which direction is better.</li>
              <li>Hover a value to see its formula and the row's TA / FA / FR / TR counts.</li>
              <li>The badge under a name gives the exact model version and how many scenarios it ran.</li>
              <li>Older versions of the benchmark are in the Archive, linked at the bottom of the page.</li>
            </ul>
          </section>

          <section id="guide-architectures" className="guide-section">
            <h3>Architectures</h3>
            <p>
              A row name is <code>model · architecture</code>. Both architectures use the same model for every role,
              so the difference between them comes from the architecture, not the model.
            </p>
            <dl className="guide-dl">
              <dt>self-test</dt>
              <dd>
                The model writes the change, runs the public tests and repairs its code a few times. It releases if the
                public tests pass.
              </dd>
              <dt>tester-agent</dt>
              <dd>
                As self-test, but first a separate tester call writes extra tests from the specification alone, without
                seeing the code. It releases only if both the public and the generated tests pass.
              </dd>
            </dl>
          </section>
        </div>
      </aside>
    </div>
  );
}
