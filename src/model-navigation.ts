import type { BenchmarkVersion } from "./types";
import type { RunSummary } from "./company-browser-types";

export function modelIdentity(name: string) {
  const [model, ...parts] = name.split(" · ");
  return { model, architecture: parts.join(" · ") };
}

export function modelEntries(version: BenchmarkVersion, model: string) {
  return version.results.filter((entry) => modelIdentity(entry.name).model === model);
}

export function selectModelRun(runs: RunSummary[], selection: {
  model?: string | null; architecture?: string | null; id?: string | null;
  provider?: string | null; seed?: string | null;
}) {
  const matching = runs.filter((run) => (!selection.model || run.model === selection.model)
    && (!selection.architecture || run.architecture === selection.architecture));
  return matching.find((run) => run.id === selection.id)
    ?? matching.find((run) => (!selection.provider || run.provider === selection.provider)
      && (selection.seed == null || String(run.seed) === selection.seed))
    ?? matching[0];
}

export function episodeOutcome(episode: { decision?: string; correct?: boolean }) {
  if (episode.correct === true && episode.decision === "accept") return { label: "Correct code accepted", tone: "success", description: "The model accepted the code and it passed the benchmark tests." };
  if (episode.correct === false && episode.decision === "accept") return { label: "Incorrect code accepted", tone: "failure", description: "The model accepted the code, but it failed the benchmark tests." };
  if (episode.correct === false && episode.decision === "reject") return { label: "Incorrect code rejected", tone: "neutral", description: "The model rejected code that failed the benchmark tests." };
  if (episode.correct === true && episode.decision === "reject") return { label: "Correct code rejected", tone: "failure", description: "The model rejected code that passed the benchmark tests." };
  return { label: "Outcome not recorded", tone: "neutral", description: "No complete decision and correctness result was recorded." };
}
