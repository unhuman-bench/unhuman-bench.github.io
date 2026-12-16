<div align="center">

<img src="icons/unhuman-logo.png" alt="Unhuman logo" width="160">

# UnhumanBench · Website

The leaderboard and results explorer for [UnhumanBench](https://github.com/unhuman-bench/unhuman-bench).

**[unhuman-bench.github.io](https://unhuman-bench.github.io)**

</div>

A static site (Vite, React, TypeScript) built from JSON files. It has no backend and deploys to
GitHub Pages on every push to `main`.

## Pages

| Page | Shows |
|---|---|
| `index.html` | leaderboard: table, positioning plots, model comparison |
| `model.html` | one model's results: per company (v0.5) or per task (v0.3) |
| `tasks.html` | v0.5: results per company · v0.3: task catalog, source files, model answers |
| `companies.html` | an example company timeline (`MIT-LCP/wfdb-python`) |
| `run.html` | download a release and run it on your own model |
| `guide.html` | how to read the metrics and plots |

## Develop

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check and build to dist/
```

## Update the data

All data is generated from the sibling repositories (`../unhuman-bench`, `../unhuman-bench-run`)
and committed, so the site never needs access to them at build time.

| Release | Command | Writes |
|---|---|---|
| v0.5 (companies) | `python3 scripts/import_world.py` | `src/data/results.json` |
| v0.5 inputs and outputs (each company's tickets, pull requests, inbox, commands) | `python3 scripts/export_company_runs.py` | `public/runs/v0.5/<model>/<company>.json.gz` |
| v0.3 (scenarios) | `python3 scripts/import_results.py --release v0.3` | `src/data/results.json` |
| v0.3 task files and answers | `python3 scripts/import_tasks.py --release v0.3 --tasks ../unhuman-bench --results ../unhuman-bench-run/results` | `public/tasks/v0.3/` |
| example company | `python3 scripts/import_companies.py --source ../unhuman-bench-v0.5-example` | `public/companies/v0.5/` |
| downloads | `python3 scripts/build_downloads.py --version v0.3` | `public/downloads/`, `src/data/downloads.json` |

`import_world.py` reads `../unhuman-bench-run/results/world/v0.5/<model>/` and keeps only the
companies listed in `../unhuman-bench/v0.5/companies/companies.jsonl`, so companies dropped
from the release never reach the site.

## Metrics

v0.3 scores single decisions from `ta`, `fa`, `fr`, `tr` counts. v0.5 scores weeks of running a company:
the dark-factory paper's metrics, plus extensions for a factory that runs continuously.

| Metric | v0.5 definition | Better |
|---|---|---|
| UADR | delivered / requests (with a 95% bootstrap interval over companies) | higher |
| FAR · FRR | faulty accepted / faulty · correct rejected / correct, over reviews of colleague pull requests (seeded faults) and release decisions | lower |
| TCD · CDT | tokens per delivered request · delivered requests per hour | lower · higher |
| Durability | requests still working at the end / requests that worked on some day | higher |
| Abstention | review pull requests left undecided | lower |
| CFR · MTTR | failed deploys / deploys · mean days to restore production (DORA) | lower |
| Health gain | (health − idle) / (oracle − idle), against the quality gate's baselines | higher |
| CGR | own pull requests that were correct (oracle verdict) / own pull requests | higher |
| Weighted FAR | FAR on seeded faults, each weighted by the hidden tests it breaks | lower |
| TWR | tokens spent on changes that ended FA, FR or TR / tokens spent on decided changes | lower |

CGR, Weighted FAR and TWR need per-change data, which runs record from the 2026-12-16 harness on; the
columns appear only when some run has them (the qwen3-coder-480b run predates them). Rates are
computed in the browser from the counts in `results.json`, so filtering to some companies recomputes them.
A value that was not recorded shows as `—`, never as zero.

## Structure

```
src/data/results.json       leaderboard data, newest version first
src/App.tsx                 leaderboard, positioning, comparison
src/CompanyResults.tsx      v0.5 per-company results page
src/TaskExplorer.tsx        v0.3 tasks and model answers
src/Companies.tsx           example company timeline
public/tasks/<version>/     generated task files and runs
public/companies/v0.5/      generated example company
public/downloads/           release bundles and checksums
scripts/                    importers and their tests
```

## Test

```bash
for t in scripts/*.test.mjs; do node --test "$t"; done
python3 -m unittest discover -s scripts -p 'test_*.py'
```

## Deploy

[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) builds and publishes on every
push to `main`. Enable it once in **Settings → Pages → Source: GitHub Actions**.
