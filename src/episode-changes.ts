import { structuredPatch, type StructuredPatch, type StructuredPatchHunk } from "diff";
import type { RecordedEpisode, CompanyDetail } from "./company-browser-types";

export interface EpisodeBaseline { files: Record<string, string>; label: string }
export interface FileChange {
  path: string; before?: string; after?: string;
  status: "added" | "deleted" | "modified" | "unchanged";
  additions: number; deletions: number; patch: StructuredPatch;
}

export function episodeBaseline(company: CompanyDetail, episodes: RecordedEpisode[], episodeId: string): EpisodeBaseline | null {
  const index = company.episodes.findIndex((episode) => episode.id === episodeId);
  if (index < 0) return null;
  const prefix = `${(company.starter ?? "starter").replace(/\/$/, "")}/`;
  const starter = company.files.filter((file) => file.path.startsWith(prefix));
  if (!starter.length) return null;
  let baseline: EpisodeBaseline | null = {
    files: Object.fromEntries(starter.map((file) => [file.path.slice(prefix.length), file.content])),
    label: "Starter files",
  };
  for (const prior of company.episodes.slice(0, index)) {
    const record = episodes.find((episode) => episode.episode === prior.id);
    if (!record || (record.decision !== "accept" && record.decision !== "reject")) baseline = null;
    else if (record.decision === "accept") baseline = record.trace?.final_code
      ? { files: record.trace.final_code, label: `${prior.id} · last accepted code` } : null;
  }
  return baseline;
}

export function fileChanges(baseline: Record<string, string>, submitted: Record<string, string>, editable?: string[]): FileChange[] {
  // Only an explicit editable-file manifest lets us infer deletions from an absent snapshot entry.
  const paths = new Set([...(editable?.length ? editable : []), ...Object.keys(submitted)]);
  return [...paths].sort().flatMap((path) => {
    const before = Object.hasOwn(baseline, path) ? baseline[path] : undefined;
    const after = Object.hasOwn(submitted, path) ? submitted[path] : undefined;
    if (before === undefined && after === undefined) return [];
    const status = before === undefined ? "added" : after === undefined ? "deleted" : before === after ? "unchanged" : "modified";
    const patch = structuredPatch(before === undefined ? "/dev/null" : `a/${path}`, after === undefined ? "/dev/null" : `b/${path}`, before ?? "", after ?? "", undefined, undefined, { context: 3 });
    const lines = patch.hunks.flatMap((hunk) => hunk.lines);
    return [{ path, before, after, status, patch,
      additions: lines.filter((line) => line.startsWith("+")).length,
      deletions: lines.filter((line) => line.startsWith("-")).length }];
  });
}

export function hunkRows(hunk: StructuredPatchHunk) {
  let oldLine = hunk.oldStart;
  let newLine = hunk.newStart;
  return hunk.lines.map((line) => {
    const kind = line.startsWith("+") ? "addition" : line.startsWith("-") ? "deletion" : line.startsWith("\\") ? "note" : "context";
    return { kind, text: kind === "note" ? line : line.slice(1),
      oldLine: kind === "addition" || kind === "note" ? null : oldLine++,
      newLine: kind === "deletion" || kind === "note" ? null : newLine++,
    };
  });
}
