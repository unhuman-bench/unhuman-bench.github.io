import type { RecordedEpisode } from "./company-browser-types";

export interface RunEvent {
  id: string;
  title: string;
  detail: string;
  tone: "neutral" | "success" | "failure";
  files?: string[];
  text?: string;
}

/** Describe only saved facts; no synthetic thoughts, timestamps, or intermediate code. */
export function runEvents(episode: RecordedEpisode): RunEvent[] {
  const trace = episode.trace;
  const events: RunEvent[] = [];
  if (trace?.thinking?.trim()) events.push({ id: "thinking", title: "Recorded thinking", detail: "Saved model text", tone: "neutral", text: trace.thinking });
  if (trace?.generated_tests === true) events.push({ id: "tests", title: "Additional tests generated", detail: "The tester agent produced tests for the release checks.", tone: "neutral" });
  for (const [index, attempt] of (trace?.attempts ?? []).entries()) {
    const number = typeof attempt.attempt === "number" ? attempt.attempt + 1 : index + 1;
    const label = `Attempt ${number}`;
    const files = attempt.files;
    const code = attempt.code === false ? "No code files could be extracted from the response."
      : files?.length ? `Updated ${files.length} ${files.length === 1 ? "file" : "files"}.` : attempt.code === true ? "Code change recorded." : "Attempt recorded; code outcome was not saved.";
    events.push({ id: `attempt-${index}`, title: label, detail: code, files, tone: attempt.code === false ? "failure" : "neutral" });
    if (typeof attempt.gate_passed === "boolean") {
      const counts = typeof attempt.gate_tests === "number"
        ? `${attempt.gate_tests} release checks${typeof attempt.gate_failed === "number" ? ` · ${attempt.gate_failed} failed` : ""}.`
        : "Recorded release-check result.";
      events.push({ id: `checks-${index}`, title: attempt.gate_passed ? "Release checks passed" : "Release checks failed", detail: counts, tone: attempt.gate_passed ? "success" : "failure" });
    }
  }
  if (episode.decision === "accept" || episode.decision === "reject") events.push({
    id: "decision", title: episode.decision === "accept" ? "Candidate accepted" : "Candidate rejected",
    detail: "Factory decision before the benchmark evaluation.", tone: "neutral",
  });
  if (typeof episode.correct === "boolean") events.push({
    id: "evaluation", title: episode.correct ? "Benchmark found the code correct" : "Benchmark found the code incorrect",
    detail: episode.failed_tests?.length ? `${episode.failed_tests.length} failed benchmark ${episode.failed_tests.length === 1 ? "test" : "tests"} recorded.` : "Independent benchmark result.",
    tone: episode.correct ? "success" : "failure",
  });
  return events;
}
