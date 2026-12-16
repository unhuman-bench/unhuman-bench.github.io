#!/usr/bin/env python3
"""Add a company-run release (v0.5+) to src/data/results.json.

Usage: python3 scripts/import_world.py [--results DIR] [--companies FILE] [--release v0.5] [--date YYYY-MM-DD]

Reads <results>/<release>/<model>/<company>--<provider>_<model>.json (written by fbrun.world) and keeps
only the companies listed in the release's companies.jsonl, so dropped companies never reach the site.
One leaderboard row per model; each company is one task. UADR = delivered / requests, where a request
is delivered when its hidden tests pass in production at the end of the run. CGR, FAR and FRR are not
measured by company runs yet, so the release publishes UADR only. The release replaces any version
with the same id and becomes the newest one.
"""
import argparse, datetime, json, pathlib, tomllib

SITE = pathlib.Path(__file__).resolve().parent.parent
DESKTOP = SITE.parent
METRICS = [
    {"key": "uadr", "label": "UADR", "direction": "higher", "percent": True, "formula": "delivered / requests",
     "description": "Unassisted Acceptable Delivery Rate — requests whose hidden tests pass in production at the "
                    "end of the run, without human help, over requested deliveries."},
]


def vendors(models_toml: pathlib.Path) -> dict:
    if not models_toml.exists():
        return {}
    return {m["key"]: m.get("vendor", "") for m in tomllib.loads(models_toml.read_text())["model"]}


def mean_departments(tasks):
    """Mean score of each department over the companies that measure it (None = measured by none)."""
    names = sorted({k for t in tasks for k in t["departments"]})
    out = {}
    for k in names:
        values = [t["departments"][k] for t in tasks if t["departments"].get(k) is not None]
        out[k] = round(sum(values) / len(values), 4) if values else None
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--results", default=str(DESKTOP / "unhuman-bench-run" / "results" / "world"))
    ap.add_argument("--release", default="v0.5")
    ap.add_argument("--companies", help="companies.jsonl (default: ../unhuman-bench/<release>/companies/companies.jsonl)")
    ap.add_argument("--date", default=datetime.date.today().isoformat())
    a = ap.parse_args()
    companies_file = pathlib.Path(a.companies or DESKTOP / "unhuman-bench" / a.release / "companies" / "companies.jsonl")
    companies = [json.loads(line)["id"] for line in companies_file.read_text().splitlines() if line.strip()]
    vendor = vendors(DESKTOP / "unhuman-bench-run" / "configs" / "models.toml")

    results = []
    for model_dir in sorted(p for p in (pathlib.Path(a.results) / a.release).iterdir() if p.is_dir()):
        runs = {}
        for f in model_dir.glob("*--*.json"):
            d = json.loads(f.read_text())
            if d.get("company") in companies:
                runs[d["company"]] = d
        if not runs:
            continue
        missing = [c for c in companies if c not in runs]
        tasks = []
        for company in sorted(runs):
            d = runs[company]
            u = d.get("usage", {})
            tasks.append({
                "id": company, "runs": 1,
                "counts": {"ta": 0, "fa": 0, "fr": 0, "tr": 0,
                           "requests": d["n"]["requests"], "delivered": d["n"]["delivered"]},
                "usage": {"factorySeconds": round(d["seconds"], 3),
                          "totalTokens": u.get("prompt_tokens", 0) + u.get("completion_tokens", 0)},
                "repo": d.get("repo"),
                "details": {"onTime": d["n"].get("on_time"), "days": d.get("days"), "health": d.get("health"),
                            "regressions": d.get("regressions"), "incidents": d.get("incidents"),
                            "badMerged": d.get("bad_merged"), "releases": d["n"].get("releases"),
                            "deploys": d["n"].get("deploys"), "calls": u.get("calls")},
                "departments": d.get("departments", {}),
            })
        model = model_dir.name
        any_run = next(iter(runs.values()))
        results.append({
            "name": f"{model} · world",
            "provider": vendor.get(model) or any_run.get("provider", ""),
            "counts": {"ta": 0, "fa": 0, "fr": 0, "tr": 0,
                       "requests": sum(t["counts"]["requests"] for t in tasks),
                       "delivered": sum(t["counts"]["delivered"] for t in tasks)},
            "usage": {"factorySeconds": round(sum(t["usage"]["factorySeconds"] for t in tasks), 3),
                      "totalTokens": sum(t["usage"]["totalTokens"] for t in tasks)},
            "taskRuns": len(tasks),
            "departments": mean_departments(tasks),
            "tasks": tasks,
            "notes": f"{any_run.get('agent', model)} · {len(tasks)}/{len(companies)} companies"
                     + (f" (missing: {', '.join(missing)})" if missing else ""),
        })
        print(f"{model}: {len(tasks)}/{len(companies)} companies, "
              f"{results[-1]['counts']['delivered']}/{results[-1]['counts']['requests']} delivered")
    if not results:
        raise SystemExit(f"no company results under {a.results}/{a.release}")

    version = {"id": a.release, "label": a.release, "updated": a.date, "rankBy": "uadr",
               "metrics": METRICS, "results": results}
    out = SITE / "src" / "data" / "results.json"
    data = json.loads(out.read_text())
    bench = data["benchmarks"][0]
    bench["versions"] = [version] + [v for v in bench["versions"] if v["id"] != a.release]
    out.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
    print(f"{out}: {a.release} with {len(results)} rows, {len(companies)} companies")


if __name__ == "__main__":
    main()
