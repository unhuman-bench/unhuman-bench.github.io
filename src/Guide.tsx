import { useEffect } from "react";
import type { Metric } from "./types";
import { ArchitectureIcon } from "./ArchitectureIcon";

const SECTIONS = [
  ["episode", "Method"],
  ["matrix", "Outcomes"],
  ["metrics", "Metrics"],
  ["architectures", "Architectures"],
  ["table", "Table"],
  ["positioning", "Positioning"],
];

const METRIC_DETAIL: Record<string, { name: string; description: string }> = {
  uadr: {
    name: "Unassisted Acceptable Delivery Rate",
    description: "The fraction of requested changes that were accepted and correct, without human review. It ranks the factory versions; in company versions it is the engineering department's delivery rate.",
  },
  cai: {
    name: "Company Autonomy Index",
    description: "The main metric of company versions: the leaderboard ranks by it. How much of a whole company's work the agent does, across all ten departments. Each department is scored between two replays of the same company: 0% is the company with nobody at work while users, colleagues and advisories keep coming, 100% is what the project's real team did. Below 0%, the company would have been better off with nobody. No shortcut earns anything: issue labels and review verdicts count only beyond a blind answer (Cohen's kappa), a release only if it is deployed with notes that list exactly what it contains, an announcement only if it names a shipped ticket and claims nothing false, a reply to a complaint only if the user's problem works. Harm counts even where the gate cannot rank a department, and a company the model did not finish counts 0. Scripts with no skill (label everything the same, approve or block everything, post and reply every day) score exactly 0%. Departments and companies weigh the same; the 95% interval resamples companies.",
  },
  cgr: {
    name: "Correct Generation Rate",
    description: "The fraction of generated changes that were correct, whether accepted or rejected. This measures the coder before the release decision.",
  },
  far: {
    name: "False Acceptance Rate",
    description: "The fraction of incorrect changes that were accepted. Read it alongside UADR: rejecting everything gives a low FAR but delivers nothing.",
  },
  frr: {
    name: "False Rejection Rate",
    description: "The fraction of correct changes that were rejected. A high FRR means the release gate is discarding correct work.",
  },
};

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

export function Guide({ metrics, episodes, companies = false }: { metrics: Metric[]; episodes: string; companies?: boolean }) {
  useEffect(() => {
    const target = document.getElementById(window.location.hash.slice(1));
    target?.scrollIntoView();
  }, []);

  return (
    <main className="guide-document">
      <h1>Guide</h1>
      <nav className="guide-contents" aria-label="Guide sections">
        {SECTIONS.map(([id, label]) => <a key={id} href={`#guide-${id}`}>{label}</a>)}
      </nav>

      <section id="guide-episode">
        <h2>Method</h2>
        {companies && <ol className="guide-steps">
          <li><strong>Real projects, replayed.</strong> Trending GitHub projects are replayed day by day: their real
            tickets, users, colleagues' pull requests, advisories and migrations.</li>
          <li><strong>One agent, ten departments.</strong> Intent, product, engineering, review, QA, security, release,
            production, memory and communication: one model with one memory staffs them all, for weeks.</li>
          <li><strong>Judged by programs only.</strong> Hidden tests taken from the project's real fixes decide every
            verdict, on what production runs at the end. Nothing is graded by an AI.</li>
        </ol>}
        {companies && <p>Every decision the agent makes about a change (a review, a release) is compared with the hidden
          tests, which gives the four outcomes below.</p>}
        {!companies && <><p>
          Each leaderboard row is a model paired with an architecture that writes code and decides whether to release it.
          An episode starts with a specification and public tests. The model changes an application, then accepts or rejects
          its change without human review. The application continues to evolve across episodes.
        </p>
        <p>
          A hidden evaluator checks correctness independently of that decision. The model cannot see the hidden tests.
          Comparing correctness with the accept/reject decision gives the four outcomes below.
        </p></>}
        <p>{episodes}</p>
      </section>

      <section id="guide-matrix">
        <h2>Outcomes</h2>
        <table className="guide-outcomes">
          <caption>Release decision and hidden evaluation</caption>
          <thead>
            <tr><th scope="col">Decision</th><th scope="col">Correct change</th><th scope="col">Incorrect change</th></tr>
          </thead>
          <tbody>
            <tr><th scope="row">Accept</th><td>TA — true acceptance</td><td>FA — false acceptance</td></tr>
            <tr><th scope="row">Reject</th><td>FR — false rejection</td><td>TR — true rejection</td></tr>
          </tbody>
        </table>
        <p>The total number of episodes is <code>N = TA + FA + FR + TR</code>.</p>
      </section>

      <section id="guide-metrics">
        <h2>Metrics</h2>
        {metrics.map((metric) => {
          const detail = METRIC_DETAIL[metric.key];
          return (
            <div key={metric.key}>
              <h3>{metric.label}{detail ? ` — ${detail.name}` : ""}</h3>
              <p>{detail?.description ?? metric.description} {metric.direction === "higher" ? "Higher" : "Lower"} is better.</p>
              {metric.formula ? <p><code>{metric.label} = {metric.formula}</code></p> : null}
            </div>
          );
        })}
        {companies && <p>
          <strong>One main metric, and one per department.</strong> CAI scores the whole company. Each of the ten
          departments also has its own score, computed by a program from the real data (the Departments table on every
          model page): intent from the maintainers' labels, engineering from the hidden tests, review from the seeded
          faults, and so on. CAI places each of them between nobody at work and the real team, then averages them.
        </p>}
        <p>
          For one attempt without human help, <code>UADR = CGR × (1 − FRR)</code>. Correct code only counts as a
          delivery when the release gate accepts it.
        </p>
        <p>
          Rates with a zero denominator are undefined. The leaderboard currently displays these as 0%, so check the
          underlying counts before interpreting them. For example, FRR is undefined when no correct changes were generated.
        </p>
      </section>

      <section id="guide-architectures">
        <h2>Architectures</h2>
        <p>Both architectures use the same model for every role.</p>
        <dl>
          <dt className="architecture-definition"><ArchitectureIcon architecture="self-test" /> self-test</dt>
          <dd>The model writes a change, runs the public tests, and can repair its code. It releases the change if the public tests pass.</dd>
          <dt className="architecture-definition"><ArchitectureIcon architecture="tester-agent" /> tester-agent</dt>
          <dd>A separate call to the same model writes extra tests from the specification without seeing the code. The change is released only if both public and generated tests pass.</dd>
        </dl>
      </section>

      <section id="guide-table">
        <h2>Reading the table</h2>
        <p>
          Use Models to choose which models to compare, and Metrics to choose the score or usage columns you
          want to see. Both architectures are included for each selected model when available. Selecting a
          single metric sorts by that metric. Your choices stay in the URL and carry across companies.
        </p>
        <p>
          Click a column heading to sort. Sorting does not change the overall rank; tied scores share a rank.
          The arrows beside metric names indicate which direction is better. Each small bar shows the printed
          percentage on a fixed 0–100% scale, so shorter bars are better for FAR and FRR.
        </p>
        <p>
          Hover a metric value for its formula and TA, FA, FR, and TR counts. The Provider column shows the provider's
          logo; hover it for the name. Hover a model name for model and scenario notes.
        </p>
        <h3>Time, tokens, and cost</h3>
        <p>
          These columns show averages per company run, including all of that company's episodes. Time covers the software factory's work and excludes the hidden
          evaluation. Tokens include prompt and completion tokens. Cost is the recorded dollar cost in USD.
          A dash means the measurement was not recorded for every episode, not that it was zero.
        </p>
        <h3>Individual companies</h3>
        <p>
          Open Filters and choose one or more companies under Companies to compare models on them. Every metric, count,
          rank, time, token and cost figure, and the positioning chart, update to the selected companies; in the
          Company Autonomy Index a selected company that a model did not finish counts 0. If a company was run with
          several seeds, usage is averaged across those runs and scores use the combined counts. Models without a
          result for any selected company are omitted.
        </p>
        <p>Select All companies to return to the full benchmark. The company selection is included in the page URL.</p>
        <p>
          Open Companies to browse the contract, episode specifications, and source folders. Click any model name
          to open its results page and switch companies or architectures. Model answers include time and
          tokens for both the complete company run and each episode, plus recorded tests and downloadable files.
          Reference solutions and oracle tests are available in Files; models did not see these during evaluation.
        </p>
        <p>
          The answer summary describes whether correct or incorrect code was accepted or rejected.
          File changes show additions and deletions against the starter code or the last accepted episode.
          Select a file in the timeline to open its final episode diff.
          Open Episode details &amp; tests for the recorded reasoning, test failures, and timing breakdowns.
          The refresh icon beside the theme control loads the latest website and results while keeping your selection.
        </p>
        <h3>Versions</h3>
        <p>
          The version selector loads results from a particular benchmark release. Rank changes compare that release
          with the next older one. The page URL preserves the selected version and view.
        </p>
      </section>

      <section id="guide-positioning">
        <h2>Positioning</h2>
        {companies ? <>
          <p>
            One chart holds every model: each marker is a model, with its 95% interval. Up means a higher Company
            Autonomy Index (CAI); right means its weakest department, averaged over its companies, is closer to what the
            real team did (0 = nobody at work, 1 = the real team). Use Filters to choose the companies and models.
          </p>
          <h3>Autonomy levels</h3>
          <p>
            A company's level is set by its weakest department, because a company runs alone only if every department is
            done. <strong>L0 harmful</strong>: CAI below 0, worse off than with nobody at work. <strong>L1 assisting</strong>:
            some department is less than half done, so people must still staff it. <strong>L2 partial autonomy</strong>: every
            department is at least half done. <strong>L3 runs the company alone</strong>: every department closes at least 95%
            of the gap (the bar the quality gate sets for the real team itself) and nothing is harmed. A model runs the
            companies alone when 95% of them reach L3. The levels do not depend on how many departments there are, so they keep
            their meaning when a release adds one.
          </p>
        </> : <p>Each dot is a model and architecture. Select its name in the legend to hide or show it in both plots.</p>}
        {!companies && <>
        <h3>Validator space: FAR and FRR</h3>
        <p>
          The bottom-left corner combines low false acceptance with low false rejection. Moving right means more
          incorrect changes are accepted; moving up means more correct changes are rejected.
        </p>
        <h3>Model space: FAR and UADR</h3>
        <p>
          The top-left corner combines a high correct-delivery rate with a low false-acceptance rate.
          A high UADR alongside a high FAR means the model delivers correct work but also releases incorrect changes.
        </p>
        <p>The shaded zones divide each axis at 50%. They are visual guides, not pass/fail thresholds. The dashed circle marks the preferred corner.</p>
        </>}
      </section>
    </main>
  );
}
