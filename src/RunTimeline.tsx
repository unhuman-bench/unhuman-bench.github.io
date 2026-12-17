import type { RecordedEpisode } from "./company-browser-types";
import { runEvents } from "./run-timeline";

export function RunTimeline({ episode, onFile }: { episode: RecordedEpisode; onFile: (path: string) => void }) {
  const events = runEvents(episode);
  return <section className="run-timeline" aria-label="Run timeline">
    <div className="timeline-heading"><h3>Run timeline</h3>
      {!episode.trace?.thinking?.trim() && <span>Thinking text was not saved for this run.</span>}
    </div>
    {events.length ? <ol aria-label="Recorded run activity">{events.map((event, index) => <li key={event.id} className={`timeline-event ${event.tone}`}>
      <span className="timeline-marker" aria-hidden="true">{event.tone === "success" ? "✓" : event.tone === "failure" ? "×" : index + 1}</span>
      <div className="timeline-content"><div className="timeline-event-heading"><h4>{event.title}</h4><p>{event.detail}</p></div>
        {event.files?.length ? <details><summary>Changed files</summary><ul>{event.files.map((file) => <li key={file}><button type="button" className="timeline-file-link" onClick={() => onFile(file)} title="View final episode diff"><code>{file}</code></button></li>)}</ul></details> : null}
        {event.text && <pre className="thinking-lines">{event.text}</pre>}
      </div>
    </li>)}</ol> : <p className="timeline-empty">No activity was recorded for this episode.</p>}
  </section>;
}
