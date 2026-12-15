# Unhuman Bench — Leaderboard

A small, static leaderboard for benchmark results. Built with Vite + React + TypeScript and
driven entirely by a JSON file — no backend needed.

## v0.5 company example

Open `companies.html?version=v0.5` (or choose **v0.5 · Example** in the version
selector). The company list shows the actual **MIT-LCP/wfdb-python** example
from `../unhuman-bench-v0.5-example`: 42 days, 11 engineering tickets, 3 triage
issues, 4 review requests, 5 release requests, 2 slipped bugs, and 8 colleague
commits. Migration starts day 20; handover is day 22. This company has no
one-time facts, so memory is **not applicable**, not zero or a perfect score.

The viewer shows the scenario schedule, not a model run. Release decisions,
deployments, health, code submissions, and scores are unrecorded. The supplied
folder has no repository checkout: Code & files shows its public handbook and
selected company metadata, with links to exact upstream starting commits.
Published v0.3 results stay separate. Day, company, section, expanded event,
and file are shareable in the URL and support Back/Forward.

Regenerate the static data with:

```sh
python3 scripts/import_companies.py --source ../unhuman-bench-v0.5-example
python3 -m unittest discover -s scripts -p 'test_import_companies.py'
node --experimental-strip-types --test scripts/company-example.test.mjs
npm run build
```

The importer exports an explicit allowlist of timeline fields into
`public/companies/v0.5/`; it omits oracle answers, test caches, fault mutations,
expected labels, review correctness, and identity mappings. The schedule is an
observer view; it is not an agent-facing inbox. Timeline days are already global
across both periods, so no offset is added. Ticket numbers can repeat, even
within one period; stable event IDs preserve each occurrence independently.
The site runs from static files without access to the original Desktop folder.

## Download and run the benchmark

The site's **Run benchmark** action opens `run.html`, with setup steps and
commands for a user's own Ollama model or OpenAI-compatible endpoint. **Download**
serves a versioned ZIP directly from `public/downloads/`. Each bundle contains
the dataset, runner, evaluator, licenses, setup script and source checksums.
Users need Python 3.11+ on macOS/Linux (or Windows with WSL), plus their own
model server. No model weights or recorded runs are bundled.

To rebuild a download from the three sibling source repositories:

```sh
python3 scripts/build_downloads.py --version v0.3
python3 -m unittest discover -s scripts -p 'test_*.py'
npm run build
```

Use `--sources /path/to/parent` if the dataset, build and run repositories live
elsewhere. The packager includes only tracked files in its explicit allowlist,
checks every scenario against the pinned release hash, and updates
`src/data/downloads.json`. Commit the ZIP, checksum and metadata together.
Future versions need their own bundle; unavailable downloads are not offered.
This packages working-tree source snapshots, identified by file hashes rather
than claiming they are unchanged Git commits. No deployment happens here.

## Run locally

```bash
npm install
npm run dev
```

Build for production with `npm run build` (outputs to `dist/`).
The build includes `index.html` for the leaderboard, `guide.html` for the
standalone guide, `tasks.html` for the task explorer, and `model.html` for model
results across tasks. Help links open the relevant guide section; the site name
links back to the home leaderboard.

## Add or update results

Everything lives in [`src/data/results.json`](src/data/results.json). Each model
stores the confusion-matrix counts `TA/FA/FR/TR`; the rates are computed
automatically:

| Metric | Formula | Better |
| ------ | ------- | ------ |
| UADR   | TA / N              | higher |
| CGR    | (TA + FR) / N       | higher |
| FAR    | FA / (FA + TR)      | lower  |
| FRR    | FR / (TA + FR)      | lower  |

`N = TA + FA + FR + TR`, and for one attempt with no human help
`UADR = CGR × (1 − FRR)`.

```jsonc
{
  "benchmarks": [
    {
      "id": "unhuman-bench",
      "name": "Unhuman Bench",
      "versions": [
        {
          "id": "v2.0",
          "label": "v2.0",
          "updated": "2026-12-07",
          "rankBy": "uadr",      // metric key used for the overall rank
          "metrics": [
            {
              "key": "uadr",
              "label": "UADR",
              "description": "…",
              "direction": "higher", // "higher" or "lower" is better
              "percent": true,       // display as % (rates are 0–1)
              "formula": "TA / N"    // optional, shown in tooltips
            }
          ],
          "results": [
            {
              "name": "Atlas-3",
              "provider": "Example Labs",
              "counts": { "ta": 200, "fa": 2, "fr": 17, "tr": 31 },
              "usage": {                 // optional totals for all episodes
                "factorySeconds": 15000,
                "totalTokens": 750000,
                "costUsd": 12.50         // omit if dollar cost was not recorded
              },
              "taskRuns": 50,            // denominator for per-task usage averages
              "url": "https://…",        // optional, links the model name
              "notes": "Open weights"    // optional, shown on model-name hover
            }
          ]
        }
      ]
    }
  ]
}
```

- **Versions:** order `versions` newest first. The latest opens by default; the
  **Benchmark version** selector opens any version in the same interactive
  leaderboard. Rank changes (▲/▼/new/flat) compare the selected version against
  the next older one. The **Archive** (`#archive`) also links to older versions.
- **Views:** the table opens first. Choose **Table** or **Positioning** from the view dropdown beside the version selector.
  Version and view selections are shareable in the URL
  (for example, `?version=v0.3&view=positioning`) and support browser Back/Forward.
- Table sorting preserves the overall rank; tied scores share a rank. Model names
  following `model · architecture` appear in separate table columns.
- **Comparison controls:** Models selects which models appear (including their
  available architectures); Metrics selects UADR, CGR, FAR, FRR, time, tokens,
  and/or cost columns. Choosing one metric sorts by its preferred direction.
  Rank continues to show the benchmark's UADR rank across all models for the
  selected task. Repeated `models` and `metrics` URL parameters preserve choices
  across task changes, refresh, and Back/Forward. Missing parameters mean all
  options; an empty parameter means none. Model choices also filter positioning.
- Architectures use distinct icons: one code window for self-test, two connected
  windows for tester-agent. Hover for the name or select an icon to open the guide.
- Provider logos appear in their own sortable column, with accessible names and
  hover labels. Local assets and their source credits live in `public/providers/`.
- Add a metric by appending to `metrics` if you compute an extra rate; keys
  `uadr`, `cgr`, `far`, and `frr` are derived from `counts` automatically.
- Click a model in the Positioning legend to hide it from both plots.
- **Tasks:** choose an individual scenario in the task selector. Metrics, counts,
  ranks, usage, and positioning update together. URLs include `task=<scenario-id>`;
  unknown task IDs fall back to All tasks. Models missing that task are omitted.
- **Time and cost:** the sortable **Time / task**, **Tokens / task**, and **Cost / task**
  columns divide recorded totals by `taskRuns`, including all episodes in each run.
  Selecting one task uses its `runs` count (seeds) instead. Time is factory
  runtime, excluding benchmark evaluation; cost is recorded USD. Missing totals
  show `—`, not zero. Local execution does not imply zero hardware or energy cost.
- `python3 scripts/import_results.py --release v0.3 --date YYYY-MM-DD` imports
  counts and usage from `../unhuman-bench-run/results`. It maps `usage.factory_seconds`,
  `usage.total_tokens`, and optional `usage.cost_usd` to the fields above. A total
  is included only when every source run records a valid nonnegative value.
  Each entry also includes `tasks`: scenario `id`, `runs`, pooled `counts`, and
  `usage` totals. Overall scores and totals are unchanged by this breakdown.

## Task source files and model answers

The **Tasks** link opens the task catalog. Each task has its contract and episode
specifications, a folder tree with all published source files, and model answers
with submitted code, generated tests, gate output, and full execution records.
Every leaderboard model name opens its model page, where task and architecture
selectors keep the model in context. Task switches reset the episode and file,
while retaining the model, architecture, and available provider/seed. Missing
runs show an empty state. Model/seed, episode, and file selections
can be shared in a URL. Only the requested task and run are fetched.

Regenerate the static explorer data from local folders (Python 3.11+):

```bash
python3 scripts/import_tasks.py --release v0.3 \
  --tasks ../unhuman-bench \
  --results ../unhuman-bench-run/results
```

`--tasks` and `--results` are repeatable to combine folders. Task inputs can be a
dataset root, release folder, `scenarios/`, or an individual folder containing
`scenario.toml`. Results follow
`v<release>/<task>/<provider>/<model>/<architecture>/seed*.json`. Identical copies
are deduplicated; conflicting tasks/runs fail the import. Scripted reference
factories are excluded, matching the main leaderboard.

Generated data lives in `public/tasks/<version>/`: a small `catalog.json`, a
`<task>/task.json` with source files and run summaries, and separate raw run JSON
files. Commit this generated directory with site changes. Production builds
need only this repository; visitors never need access to the original folders.
Re-run `scripts/import_results.py` as well when updating leaderboard results.

The importer includes regular text source files inside task folders, including
the reference solutions and oracle tests from the published dataset. Hidden
files, caches, and symbolic links are excluded. Model answers display the
recorded `trace.final_code`; the runner does not save a full chat transcript.
Time and tokens are shown for the complete task run and each episode separately.
USD cost is shown only when recorded, otherwise `—`.

Answers show a connected timeline of the saved attempts, changed files, release
checks, factory decision, and independent benchmark evaluation. No intermediate
thoughts or timestamps are inferred. The current runs contain no thinking
transcript; if a future imported episode includes `trace.thinking` as a string,
its text appears in the timeline with original line breaks.

Answer files use a unified diff with added/removed line counts and old/new line
numbers. The baseline is the starter code for the first episode, then the last
accepted candidate, matching the runner's release policy. Rejected candidates
do not become baselines. The editable-file manifest identifies deletions;
unchanged files are excluded from the list. Timeline file links open the final
episode diff. Intermediate attempt snapshots are not present in these records.
Users can copy or download a unified patch for the selected file.

Each release has its own `public/tasks/<version>/` folder. Importing another
release leaves existing versions available. Also import that release into
`src/data/results.json` to list it in the site's version selector. Switching
versions selects that release's task catalog, source files, and recorded answers;
scores reflect that release's measurements.

The refresh icon reloads the current page through a fresh document URL. Vite's
content-hashed JS/CSS loads the current build; task data and provider images get
a fresh query token, and data fetches bypass the browser cache. The token stays
in session storage for subsequent navigation. Current selections and theme are
preserved. Without an explicit refresh, task data requests revalidate cached
responses normally.

## Deploy

Pushes to `main` deploy automatically via GitHub Actions
([`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)). Enable
**Settings → Pages → Build and deployment → GitHub Actions** once in the repo.
