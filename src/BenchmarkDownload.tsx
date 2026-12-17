import downloadsJson from "./data/downloads.json";
import "./run-benchmark.css";

export const downloads: Record<string, { file: string; bytes: number; sha256: string; companies: number; episodes: number }> = downloadsJson;

export function DownloadBenchmark({ versionId }: { versionId: string }) {
  const release = downloads[versionId];
  if (!release) return null;
  return <a className="benchmark-action" href={`./downloads/${release.file}`} download={release.file}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5" /></svg>
    Download {versionId}<span className="download-size">ZIP · {(release.bytes / 1048576).toFixed(1)} MB</span>
  </a>;
}

export function BenchmarkActions({ versionId }: { versionId: string }) {
  return <nav className="benchmark-actions" aria-label="Run and download benchmark">
    <a className="benchmark-action benchmark-action-primary" href={`./run.html?version=${encodeURIComponent(versionId)}`}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m5 5 6 6-6 6m8 0h6" /></svg>
      Run benchmark
    </a>
    <DownloadBenchmark versionId={versionId} />
  </nav>;
}
