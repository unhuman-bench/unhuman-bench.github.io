#!/usr/bin/env python3
"""Rebuild src/data/results.json from unhuman-bench-run result files.

Usage: python3 scripts/import_results.py [RESULTS_DIR] [--release v0.3] [--date YYYY-MM-DD]

RESULTS_DIR defaults to ../unhuman-bench-run/results. Every
<release>/<scenario>/<provider>/<model>/<architecture>/seed*.json file of an
LLM provider (scripted baselines are skipped) is summed into one leaderboard
row per model and architecture. The release replaces any version with the same
id in results.json and becomes the newest one.
"""
import argparse, collections, datetime, json, pathlib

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

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("results", nargs="?", default=str(SITE.parent / "unhuman-bench-run" / "results"))
    ap.add_argument("--release", default="v0.3")
    ap.add_argument("--date", default=datetime.date.today().isoformat())
    a = ap.parse_args()
    root = pathlib.Path(a.results) / a.release
    rows, meta, scen = collections.defaultdict(collections.Counter), {}, collections.defaultdict(set)
    for f in sorted(root.glob("*/*/*/*/seed*.json")):
        d = json.loads(f.read_text())
        if d.get("provider") == "scripted":
            continue
        key = (d["model"], d["architecture"])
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
