# Unhuman Bench — Leaderboard

A small, static leaderboard for benchmark results. Built with Vite + React + TypeScript and
driven entirely by a JSON file — no backend needed.

## Run locally

```bash
npm install
npm run dev
```

Build for production with `npm run build` (outputs to `dist/`).
The build includes `index.html` for the leaderboard and `guide.html` for the
standalone guide. Help links open the relevant guide section; the site name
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

## Deploy

Pushes to `main` deploy automatically via GitHub Actions
([`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)). Enable
**Settings → Pages → Build and deployment → GitHub Actions** once in the repo.
