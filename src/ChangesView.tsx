import { useEffect, useMemo, useRef, useState } from "react";
import { formatPatch } from "diff";
import { episodeBaseline, fileChanges, hunkRows } from "./episode-changes";
import type { RecordedEpisode, CompanyDetail } from "./company-browser-types";

export function ChangesView({ company, episodes, episode, file, onFile, jump }: {
  company: CompanyDetail; episodes: RecordedEpisode[]; episode: RecordedEpisode;
  file: string | null; onFile: (path: string) => void; jump: number;
}) {
  const section = useRef<HTMLElement>(null);
  const baseline = useMemo(() => episodeBaseline(company, episodes, episode.episode), [company, episodes, episode.episode]);
  const changes = useMemo(() => baseline && episode.trace?.final_code
    ? fileChanges(baseline.files, episode.trace.final_code, company.editable) : [], [baseline, episode, company.editable]);
  const changed = changes.filter((item) => item.status !== "unchanged");
  const selected = changes.find((item) => item.path === file)
    ?? changed.find((item) => item.path.endsWith("/core.py")) ?? changed[0];
  const missingSelection = Boolean(file && !changes.some((item) => item.path === file));
  const [download, setDownload] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!jump) return;
    section.current?.scrollIntoView({ block: "start", behavior: "auto" });
    section.current?.focus({ preventScroll: true });
  }, [jump]);
  useEffect(() => {
    setCopied(false);
    if (!selected) return;
    const url = URL.createObjectURL(new Blob([formatPatch(selected.patch)], { type: "text/plain;charset=utf-8" }));
    setDownload(url);
    return () => URL.revokeObjectURL(url);
  }, [selected]);
  return <section className="changes-view" aria-label="Episode changes" tabIndex={-1} ref={section}>
    <div className="changes-heading"><h3>Changes</h3>
      {baseline && <span className="changes-baseline">{baseline.label} → {episode.episode}</span>}
      {baseline && episode.trace?.final_code && <span className="changes-totals">{changed.length} {changed.length === 1 ? "file" : "files"}
        <span className="diff-added">+{changed.reduce((sum, item) => sum + item.additions, 0)}</span>
        <span className="diff-removed">−{changed.reduce((sum, item) => sum + item.deletions, 0)}</span></span>}
    </div>
    {(episode.trace?.attempts?.length ?? 0) > 1 && <p className="changes-note">Final episode changes. Intermediate attempt snapshots were not saved.</p>}
    {!baseline ? <p className="changes-empty">The starting code for this episode was not recorded, so a diff is unavailable.</p>
      : !episode.trace?.final_code ? <p className="changes-empty">No code snapshot was recorded for this episode.</p>
      : <div className="changes-layout">
        <nav className="changed-files" aria-label="Changed files">
          {changed.map((item) => <button type="button" key={item.path} aria-current={!missingSelection && selected?.path === item.path ? "true" : undefined}
            onClick={() => onFile(item.path)} title={`${item.path} · ${item.status}`}>
            <span className={`file-status ${item.status}`} aria-label={item.status}>{item.status === "added" ? "A" : item.status === "deleted" ? "D" : "M"}</span>
            <span className="changed-path">{item.path}</span><span className="file-diff-count"><span className="diff-added">+{item.additions}</span><span className="diff-removed">−{item.deletions}</span></span>
          </button>)}
          {!changed.length && <p className="changes-empty">No files changed.</p>}
        </nav>
        <div className="diff-viewer">
          {missingSelection ? <p className="changes-empty">No saved before-and-after code is available for <code>{file}</code>.</p>
            : selected ? <>
              <div className="diff-toolbar"><code>{selected.path}</code><span className="diff-added">+{selected.additions}</span><span className="diff-removed">−{selected.deletions}</span>
                {selected.status !== "unchanged" && <div className="file-actions"><button type="button" onClick={async () => {
                  try { await navigator.clipboard.writeText(formatPatch(selected.patch)); setCopied(true); } catch { setCopied(false); }
                }}>{copied ? "Copied" : "Copy diff"}</button><a href={download} download={`${selected.path.split("/").at(-1)}.patch`}>Download patch</a></div>}
              </div>
              {selected.patch.hunks.length ? <div className="diff-scroll" role="region" aria-label={`Diff for ${selected.path}`} tabIndex={0}>
                <table className="diff-table"><thead className="visually-hidden"><tr><th>Old line</th><th>New line</th><th>Change</th><th>Code</th></tr></thead>
                  {selected.patch.hunks.map((hunk, index) => <tbody key={index}>
                    <tr className="diff-hunk"><td colSpan={4}><code>@@ −{hunk.oldStart},{hunk.oldLines} +{hunk.newStart},{hunk.newLines} @@</code></td></tr>
                    {hunkRows(hunk).map((row, line) => <tr key={line} className={`diff-row ${row.kind}`}>
                      <td className="diff-line-number">{row.oldLine}</td><td className="diff-line-number">{row.newLine}</td>
                      <td className="diff-sign" aria-label={row.kind === "addition" ? "Added" : row.kind === "deletion" ? "Removed" : undefined}>{row.kind === "addition" ? "+" : row.kind === "deletion" ? "−" : " "}</td>
                      <td className="diff-code"><code>{row.text || " "}</code></td>
                    </tr>)}
                  </tbody>)}
                </table>
              </div> : <p className="changes-empty">{selected.status === "unchanged" ? "This file matches the episode’s starting code." : `Empty file ${selected.status}.`}</p>}
            </> : <p className="changes-empty">The submitted code matches the starting version.</p>}
        </div>
      </div>}
  </section>;
}
