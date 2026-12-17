#!/usr/bin/env python3
"""Rebuild src/data/results.json from unhuman-bench-run result files.

Usage: python3 scripts/import_results.py [RESULTS_DIR] [--release v0.3] [--date YYYY-MM-DD]

RESULTS_DIR defaults to ../unhuman-bench-run/results. Every
<release>/<scenario>/<provider>/<model>/<architecture>/seed*.json file of an
LLM provider (scripted baselines are skipped) is summed into one leaderboard
row per model and architecture. The release replaces any version with the same
id in results.json and becomes the newest one.
"""
import argparse, collections, datetime, json, math, pathlib

SITE = pathlib.Path(__file__).resolve().parent.parent
METRICS = [
    {"key": "uadr", "label": "UADR", "direction": "higher", "percent": True, "formula": "TA / N",
     "description": "Unassisted Acceptable Delivery Rate — correct deliveries without human help, over requested deliveries."},
    {"key": "cgr", "label": "CGR", "direction": "higher", "percent": True, "formula": "(TA + FR) / N",
     "description": "Correct Generation Rate — fraction of changes that are correct, i.e. the coding agents' capability."},
    {"key": "far", "label": "FAR", "direction": "lower", "percent": True, "formula": "FA / (FA + TR)",
     "description": "False Acceptance Rate — incorrect changes accepted by the verifier. Lower is better."},
    {"key": "frr", "label": "FRR", "direction": "lower", "percent": True, "formula": "FR / (TA + FR)",
     "description": "False Rejection Rate — correct changes rejected by the verifier. Lower is better."},
]

USAGE_FIELDS = {
    "factory_seconds": "factorySeconds",
    "total_tokens": "totalTokens",
    "cost_usd": "costUsd",
}


def aggregate_usage(runs):
    """Only publish totals when every run records a valid value, including zero."""
    totals = {}
    for source, target in USAGE_FIELDS.items():
        values = [run.get("usage", {}).get(source) for run in runs]
        if values and all(
            isinstance(value, (int, float)) and not isinstance(value, bool)
            and math.isfinite(value) and value >= 0 for value in values
        ):
            total = sum(values)
            totals[target] = round(total, 3) if source == "factory_seconds" else total
    return totals


def aggregate_companies(runs):
    """Pool each scenario's seeds, retaining browse-level counts and measured usage."""
    companies = collections.defaultdict(list)
    for run in runs:
        companies[run["scenario"]].append(run)
    return [
        {
            "id": company_id,
            "runs": len(company_runs),
            "counts": {
                key.lower(): sum(run["metrics"].get(key) or 0 for run in company_runs)
                for key in ("TA", "FA", "FR", "TR")
            },
            "usage": aggregate_usage(company_runs),
        }
        for company_id, company_runs in sorted(companies.items())
    ]

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("results", nargs="?", default=str(SITE.parent / "unhuman-bench-run" / "results"))
    ap.add_argument("--release", default="v0.3")
    ap.add_argument("--date", default=datetime.date.today().isoformat())
    a = ap.parse_args()
    root = pathlib.Path(a.results) / a.release
    rows, meta, scen = collections.defaultdict(collections.Counter), {}, collections.defaultdict(set)
    usage_runs = collections.defaultdict(list)
    for f in sorted(root.glob("*/*/*/*/seed*.json")):
        d = json.loads(f.read_text())
        if d.get("provider") == "scripted":
            continue
        key = (d["model"], d["architecture"])
        usage_runs[key].append({"usage": d.get("usage", {}), "scenario": d["scenario"], "metrics": d["metrics"]})
        m = d["metrics"]
        for k in ("TA", "FA", "FR", "TR"):
            rows[key][k.lower()] += m.get(k) or 0
        scen[key].add(d["scenario"])
        meta[key] = d
    if not rows:
        raise SystemExit(f"no LLM result files under {root}")
    results = []
    for (model, arch), c in sorted(rows.items()):
        d = meta[(model, arch)]
        results.append({
            "name": f"{model} · {arch}",
            "provider": d.get("vendor") or d["provider"],
            "counts": {k: c[k] for k in ("ta", "fa", "fr", "tr")},
            "usage": aggregate_usage(usage_runs[(model, arch)]),
            "companyRuns": len(usage_runs[(model, arch)]),
            "companies": aggregate_companies(usage_runs[(model, arch)]),
            "notes": f"{d.get('model_id') or model} · {len(scen[(model, arch)])} scenarios",
        })
    version = {"id": a.release, "label": a.release, "updated": a.date, "rankBy": "uadr",
               "metrics": METRICS, "results": results}
    out = SITE / "src" / "data" / "results.json"
    data = json.loads(out.read_text())
    bench = data["benchmarks"][0]
    bench["versions"] = [version] + [v for v in bench["versions"] if v["id"] != a.release]
    out.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
    print(f"{out}: {a.release} with {len(results)} rows")

if __name__ == "__main__":
    main()
