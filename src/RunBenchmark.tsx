import { useEffect, useState } from "react";
import type { BenchmarkVersion } from "./types";
import { companyIds } from "./company-selection";
import "./run-benchmark.css";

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
  const modelId = model.trim() || (provider === "ollama" ? "YOUR_OLLAMA_MODEL_TAG" : "YOUR_SERVED_MODEL_ID");
  const config = `[[model]]\nkey = "my-model"\nname = "My model"\nvendor = "Local"\n[model.ids]\n${provider === "ollama" ? "ollama" : "hf"} = ${JSON.stringify(modelId)}`;
  const validEndpoint = (() => { try { return ["http:", "https:"].includes(new URL(endpoint).protocol); } catch { return false; } })();
  const output = `results/world/${version.id}/${provider}/my-model`;
  const command = `python -m fbrun.world \\\n  --companies ${shellQuote(`../unhuman-bench/${version.id}/companies`)} \\\n  --clones cache/clones \\\n  --provider ${provider} --model my-model \\\n  --out ${shellQuote(output)} \\\n  --workers 1${company ? ` \\\n  --only ${shellQuote(company)}` : ""}`;
  const results = `python - <<'PY'\nimport json\nfrom pathlib import Path\n\nfor path in sorted(Path(${JSON.stringify(output)}).glob('*.json')):\n    result = json.loads(path.read_text())\n    print(result['company'])\n    print(json.dumps({key: result.get(key) for key in\n        ('delivered', 'health', 'departments', 'usage')}, indent=2))\nPY`;

  return <main className="card run-page">
    <header className="run-page-heading">
      <div><a href={`./?version=${encodeURIComponent(version.id)}`}>← Leaderboard</a><h2>How to run the benchmark <span>{version.label}</span></h2><p>Install the runner, connect your model, then run one company or the full benchmark.</p></div>
    </header>
    <div className="run-steps">
      <section className="run-step">
        <h3><span>1</span> Install the benchmark and runner</h3>
        <p>You need Python 3.11+, Git, Bash and Docker with its daemon running. Use Linux, macOS with Docker Desktop, or Windows through WSL with Docker integration. The runner gives each company container 4 CPUs and an 8 GB memory limit; your model needs its own memory.</p>
        <p>Run these commands in a terminal. Keep the three repositories in the same parent folder. Setup installs the Python dependencies; the company repositories and Docker images are fetched when you start a run.</p>
        <Code title="Check prerequisites">{"python3 --version\ngit --version\ndocker info"}</Code>
        <Code title="Install">{"mkdir -p unhuman-bench-workspace\ncd unhuman-bench-workspace\ngit clone https://github.com/unhuman-bench/unhuman-bench.git\ngit clone https://github.com/unhuman-bench/unhuman-bench-build.git\ngit clone https://github.com/unhuman-bench/unhuman-bench-run.git\ncd unhuman-bench-run\nbash scripts/setup.sh\nsource cache/venv/bin/activate"}</Code>
        <p className="run-note">Run all remaining commands from <code>unhuman-bench-workspace/unhuman-bench-run</code> in this terminal. In a new terminal, return to that folder and run <code>source cache/venv/bin/activate</code> again.</p>
      </section>
      <section className="run-step">
        <h3><span>2</span> Connect your model</h3>
        <div className="run-fields">
          <label htmlFor="run-provider">Connection<select id="run-provider" aria-label="Connection" value={provider} onChange={event => setProvider(event.target.value)}><option value="ollama">Ollama</option><option value="custom">OpenAI-compatible API</option></select></label>
          <label htmlFor="run-model">Model ID<input id="run-model" value={model} onChange={event => setModel(event.target.value)} placeholder={provider === "ollama" ? "Your installed Ollama model tag" : "The model ID served by your endpoint"} autoComplete="off" spellCheck={false} /></label>
          {provider === "custom" && <label className="run-endpoint" htmlFor="run-endpoint">API base URL<input id="run-endpoint" type="url" value={endpoint} onChange={event => setEndpoint(event.target.value)} autoComplete="off" spellCheck={false} aria-invalid={!validEndpoint} /></label>}
        </div>
        <p>{provider === "ollama" ? "Start Ollama on the host machine. If it is not already running, run ollama serve in a separate terminal. Use ollama list to find an installed model and enter its exact tag above; use ollama pull MODEL_TAG first if you need to download it." : "Start your model server, or use a hosted endpoint that supports /chat/completions. Enter its exact model ID and API base URL above."}</p>
        <p>Enter your model ID before copying the commands. This writes your configuration to <code>configs/models.toml</code>, replacing its sample model list:</p>
        <Code title="Save model configuration">{`printf '%s\\n' ${shellQuote(config)} > configs/models.toml`}</Code>
        {provider === "custom" && (validEndpoint ? <Code title="Endpoint">{`export CUSTOM_BASE_URL=${shellQuote(endpoint)}`}</Code> : <p role="alert">Enter a valid HTTP or HTTPS base URL.</p>)}
        <p className="run-note">{provider === "custom" ? <>If authentication is required, add <code>CUSTOM_API_KEY=your-key</code> to the runner’s local <code>.env</code> file. Hosted requests may incur provider charges.</> : <>The default Ollama address is <code>http://localhost:11434</code>. Set <code>OLLAMA_HOST</code> locally to use another address.</>}</p>
        <Code title="Check model connection">{`fbrun ping --provider ${provider}`}</Code>
        <p>Check that the endpoint responds and lists the model ID you entered before starting the benchmark.</p>
      </section>
      <section className="run-step">
        <h3><span>3</span> Run the benchmark</h3>
        <div className="run-fields">
          <label htmlFor="run-companies">Companies<select id="run-companies" aria-label="Companies" value={company} onChange={event => setCompany(event.target.value)}><option value="">All companies ({availableCompanies.length})</option>{availableCompanies.map(id => <option key={id} value={id}>{id.replace("__", "/")}</option>)}</select></label>
        </div>
        <p>{company ? "Start with one company to check your setup. Choose All companies above for the full benchmark." : `This runs all ${availableCompanies.length} companies, one at a time.`} The agent works through each company’s timeline, day by day. The terminal reports progress and prints each completed company’s delivery and health scores.</p>
        <Code title="Run">{command}</Code>
        <p className="run-note">Keep <code>--workers 1</code> for your first run. Increase it only when Docker and your model server can handle multiple companies at once. Rerun the same command to resume; completed companies are skipped. Use a new <code>--out</code> directory when changing models or starting a fresh evaluation.</p>
      </section>
      <section className="run-step">
        <h3><span>4</span> Read the results</h3>
        <p>Each finished company writes a JSON file to <code>{output}/</code>. Run this command to print delivery, production health, department scores and model usage:</p>
        <Code title="Read results">{results}</Code>
        <p>The <code>runs/</code> folder inside that directory contains the saved company state and daily agent logs. Docker build and execution logs are in <code>logs/</code>. Results stay on your machine; they are not automatically uploaded to the leaderboard.</p>
      </section>
      <details className="run-package-details"><summary>Troubleshooting</summary>
        <p><strong>Docker is unavailable:</strong> start Docker and check that <code>docker info</code> succeeds in the same terminal.</p>
        <p><strong>The model cannot be reached:</strong> check the server address, exact model ID and any API key, then retry the connection check.</p>
        <p><strong>A company reports FAILED:</strong> read its error in the terminal and the logs under <code>{output}/</code>. Fix the error and rerun the same command.</p>
        <p><strong>No companies start:</strong> check that <code>../unhuman-bench/{version.id}/companies</code> exists and that your selected company is in that folder.</p>
      </details>
    </div>
  </main>;
}
