# Unhuman Bench {{VERSION}}

This bundle contains the complete benchmark release, evaluator and model runner.
No GitHub account or repository clones are needed. Model weights are not included.
Python 3.11+ and macOS, Linux or Windows through WSL are required.
Setup downloads Python dependencies. Generated code runs in local subprocesses,
not a security sandbox: use a disposable environment for untrusted models.

## 1. Install

From this extracted folder:

```sh
bash setup.sh
source .venv/bin/activate
cd unhuman-bench-run
```

## 2. Connect your model

Start an Ollama server with your model already installed, or an OpenAI-compatible
server (such as vLLM or llama.cpp). Replace `configs/models.toml` with:

```toml
[[model]]
key = "my-model"
name = "My model"
vendor = "Local"
[model.ids]
ollama = "YOUR_OLLAMA_MODEL_TAG"
hf = "YOUR_SERVED_MODEL_ID"
```

Only the ID for the chosen provider is used. Ollama defaults to
http://localhost:11434 (override with OLLAMA_HOST). For another endpoint:

```sh
export CUSTOM_BASE_URL='http://localhost:8000/v1'
```

If it requires authentication, set CUSTOM_API_KEY locally in your environment
or the runner's `.env` file. Never put an API key in models.toml or result files.
Hosted providers may charge for requests; this runner uses the endpoint you select.

## 3. Start with one company

```sh
fbrun ping --provider ollama
fbrun run --provider ollama --models my-model --release {{VERSION_NUMBER}} --architectures self-test --seeds 0 --scenarios booking-g0001
```

Use `--provider custom` for the OpenAI-compatible endpoint. This command does
not download model weights. One company includes its five cumulative episodes.
For the whole release, omit `--scenarios booking-g0001`. For both architectures,
use `--architectures self-test tester-agent`. For repeated runs, use `--seeds 0 1 2`.

## 4. Read your results

```sh
fbrun summary --release {{VERSION_NUMBER}} --save
```

Results are local in `unhuman-bench-run/results/{{VERSION}}/`, organized by company,
provider, model, architecture and seed. They include decisions, code, tests, time
and token usage. USD cost is not calculated by this runner. No results are
automatically uploaded to the website. Rerunning skips completed runs; use a new
`--out` directory for a fresh evaluation. Some CLI/package names still use the
internal name `factorybench`.

## Contents and integrity

- `unhuman-bench/{{VERSION}}/`: instructions, starter files, tests, references,
  release manifest, JSONL exports and quality reports.
- `unhuman-bench-build/`: evaluator source and its MIT license.
- `unhuman-bench-run/`: runner source, provider/model configuration and MIT license.
- `CONTENTS.json`: SHA-256 of every bundled source file.
- `verify.py`: checks source hashes and loads every scenario against the release manifest.

Run `python verify.py` from the bundle root before editing the configuration.
The source is a snapshot of the local repositories at packaging time; content
hashes identify its exact files. Keep the benchmark files unchanged when comparing runs.
