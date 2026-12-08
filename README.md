# Unhuman Bench — Leaderboard

A small, static leaderboard for benchmark results. Built with Vite + React + TypeScript and
driven entirely by a JSON file — no backend needed.

## Run locally

```bash
npm install
npm run dev
```

Build for production with `npm run build` (outputs to `dist/`).

## Add or update results

Everything lives in [`src/data/results.json`](src/data/results.json). Each model
stores only the confusion-matrix counts `TA/FA/FR/TR`; the rates are computed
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
              "url": "https://…",        // optional, links the model name
              "notes": "Open weights"    // optional, shown as a badge
            }
          ]
        }
      ]
    }
  ]
}
```

- **Versions:** this is a single benchmark that grows by adding versions. Order
  `versions` newest first; the page always shows the latest one and every older
  version moves automatically to the **Archive** page (`#archive`, linked in the
  footer). Rank changes (▲/▼/new/flat) compare the latest version against the
  next older one.
- Add a metric by appending to `metrics` if you compute an extra rate; keys
  `uadr`, `cgr`, `far`, and `frr` are derived from `counts` automatically.
- Click a model in the legend to hide it from the charts.
- Ties share the same rank. The footer shows the selected version's `updated`
  date and the MIT license.

## Deploy

Pushes to `main` deploy automatically via GitHub Actions
([`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)). Enable
**Settings → Pages → Build and deployment → GitHub Actions** once in the repo.
