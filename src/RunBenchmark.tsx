import { useEffect, useState } from "react";
import { DownloadBenchmark, downloads } from "./BenchmarkDownload";
import type { BenchmarkVersion } from "./types";
import { companyIds } from "./company-selection";

function shellQuote(value: string) { return "'" + value.replaceAll("'", "'\"'\"'") + "'"; }

function Code({ title, children }: { title: string; children: string }) {
  const [status, setStatus] = useState("");
  useEffect(() => setStatus(""), [children]);
  async function copy() {
    try { await navigator.clipboard.writeText(children); setStatus("Copied"); }
    catch { setStatus("Select the text to copy"); }
  }
  return <div className="run-code">
    <div className="run-code-heading"><span>{title}</span><button type="button" onClick={copy} aria-label={`Copy ${title}`}>{status === "Copied" ? "Copied" : "Copy"}</button><span className="run-code-status" role="status">{status}</span></div>
    <pre tabIndex={0} aria-label={title}><code>{children}</code></pre>
  </div>;
}

export default function RunBenchmark({ version }: { version: BenchmarkVersion }) {
  const availableCompanies = companyIds(version);
  const [provider, setProvider] = useState("ollama");
  const [model, setModel] = useState("");
  const [endpoint, setEndpoint] = useState("http://localhost:8000/v1");
  const [company, setCompany] = useState(availableCompanies[0] ?? "");
  const [architecture, setArchitecture] = useState("self-test");
  const release = downloads[version.id];
  const number = version.id.replace(/^v/, "");
  const modelId = model.trim() || (provider === "ollama" ? "YOUR_OLLAMA_MODEL_TAG" : "YOUR_SERVED_MODEL_ID");
  const config = `[[model]]\nkey = "my-model"\nname = "My model"\nvendor = "Local"\n[model.ids]\n${provider === "ollama" ? "ollama" : "hf"} = ${JSON.stringify(modelId)}`;
  const validEndpoint = (() => { try { return ["http:", "https:"].includes(new URL(endpoint).protocol); } catch { return false; } })();
  const command = `fbrun ping --provider ${provider}\nfbrun run --provider ${provider} --models my-model \\\n  --release ${shellQuote(number)} --architectures ${architecture} --seeds 0${company ? ` \\\n  --scenarios ${shellQuote(company)}` : ""}`;

  if (!release) return <section className="card run-page"><h2>Run benchmark</h2><p>A runnable download is not available for {version.label} yet.</p></section>;
  return <main className="card run-page">
    <header className="run-page-heading">
      <div><a href={`./?version=${encodeURIComponent(version.id)}`}>← Leaderboard</a><h2>Run Unhuman Bench <span>{version.label}</span></h2><p>{release.companies} companies · {release.episodes} episodes · Your model, on your machine.</p></div>
      <DownloadBenchmark versionId={version.id} />
    </header>
    <div className="run-steps">
      <section className="run-step">
        <h3><span>1</span> Download and set up</h3>
        <p>Extract the ZIP, then open a terminal in its <code>unhuman-bench-{version.id}</code> folder. It includes the companies, evaluator and runner.</p>
        <p className="run-note">Python 3.11+ · macOS, Linux, or Windows with WSL. Setup installs Python dependencies; model weights are separate.</p>
        <Code title="Setup">{"bash setup.sh\nsource .venv/bin/activate\ncd unhuman-bench-run"}</Code>
      </section>
      <section className="run-step">
        <h3><span>2</span> Connect your model</h3>
        <div className="run-fields">
          <label htmlFor="run-provider">Connection<select id="run-provider" aria-label="Connection" value={provider} onChange={event => setProvider(event.target.value)}><option value="ollama">Ollama</option><option value="custom">OpenAI-compatible API</option></select></label>
          <label htmlFor="run-model">Model ID<input id="run-model" value={model} onChange={event => setModel(event.target.value)} placeholder={provider === "ollama" ? "Your installed Ollama model tag" : "The model ID served by your endpoint"} autoComplete="off" spellCheck={false} /></label>
          {provider === "custom" && <label className="run-endpoint" htmlFor="run-endpoint">API base URL<input id="run-endpoint" type="url" value={endpoint} onChange={event => setEndpoint(event.target.value)} autoComplete="off" spellCheck={false} aria-invalid={!validEndpoint} /></label>}
        </div>
        <p>{provider === "ollama" ? "Start Ollama with your model already installed. Use the exact tag shown by ollama list." : "Start your model server, or use a hosted endpoint that supports /chat/completions. Use its exact model ID."} Replace <code>configs/models.toml</code> with:</p>
        <Code title="Model configuration">{config}</Code>
        {provider === "custom" && (validEndpoint ? <Code title="Endpoint">{`export CUSTOM_BASE_URL=${shellQuote(endpoint)}`}</Code> : <p role="alert">Enter a valid HTTP or HTTPS base URL.</p>)}
        <p className="run-note">{provider === "custom" ? <>If authentication is required, set <code>CUSTOM_API_KEY</code> in your local environment or <code>.env</code> file. Hosted requests may incur provider charges.</> : <>The default Ollama address is <code>http://localhost:11434</code>. Set <code>OLLAMA_HOST</code> locally to use another address.</>}</p>
      </section>
      <section className="run-step">
        <h3><span>3</span> Run and read the results</h3>
        <div className="run-fields">
          <label htmlFor="run-companies">Companies<select id="run-companies" aria-label="Companies" value={company} onChange={event => setCompany(event.target.value)}><option value="">All companies ({availableCompanies.length})</option>{availableCompanies.map(id => <option key={id} value={id}>{id}</option>)}</select></label>
          <label htmlFor="run-architecture">Architecture<select id="run-architecture" aria-label="Architecture" value={architecture} onChange={event => setArchitecture(event.target.value)}><option value="self-test">Self-test</option><option value="tester-agent">Tester agent</option><option value="self-test tester-agent">Both architectures</option></select></label>
        </div>
        <p>{company ? "Start with one company and its cumulative episodes." : `This runs the full ${release.companies}-company release.`} These commands use seed 0. Change to <code>--seeds 0 1 2</code> for three runs per company.</p>
        <Code title="Run">{command}</Code>
        <Code title="Results">{`fbrun summary --release ${shellQuote(number)} --save`}</Code>
        <p>Results are saved in <code>unhuman-bench-run/results/{version.id}/</code>, grouped by company, model, architecture and seed. They include submitted code, tests, decisions, time and tokens. Dollar cost is not calculated.</p>
        <p className="run-note">Rerunning skips completed runs. Use a different <code>--out</code> directory for a fresh run. Results are not automatically uploaded to the leaderboard.</p>
      </section>
      <details className="run-package-details"><summary>Package contents and verification</summary>
        <p>The ZIP contains versioned company folders, instructions, starter files, reference solutions, tests, JSONL exports, quality reports, runner and evaluator source, licenses, and a README with these steps.</p>
        <p>Setup checks all source hashes and the release manifest. Keep the benchmark files unchanged for comparable results. The evaluator runs generated code in local subprocesses, not a security sandbox; use a disposable environment for untrusted code.</p>
        <a href={`./downloads/${release.file}.sha256`} download>Download SHA-256 checksum</a>
        <code className="run-checksum">{release.sha256}</code>
      </details>
    </div>
  </main>;
}
