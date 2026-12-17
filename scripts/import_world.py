#!/usr/bin/env python3
"""Add a company-run release (v0.5+) to src/data/results.json.

Usage: python3 scripts/import_world.py [--results DIR] [--companies FILE] [--release v0.5] [--date YYYY-MM-DD]

Reads <results>/<release>/<model>/<company>--<provider>_<model>.json (written by fbrun.world) and keeps
only the companies listed in the release's companies.jsonl, so dropped companies never reach the site.
One leaderboard row per model; each company is one task. The release replaces any version with the
same id and becomes the newest one. Metrics (the dark-factory paper's, as far as a company run allows):

  UADR  delivered / requests: a request is delivered when its hidden tests pass in production at the end
  FAR   FA / (FA + TR)  and  FRR  FR / (TA + FR), over the factory's verification decisions, read from
        the saved company state (runs/<tag>/stretches/*/state.json):
          reviews of colleague pull requests (some carry a seeded fault): approve = accept,
          request changes = reject, correct = the pull request has no fault; undecided ones are left out;
          release decisions where shipping and blocking differ: ship = accept, good = main fit to ship
  TCD   tokens / delivered requests      CDT   delivered requests / hour of run time
and the extensions a continuously running factory needs:
  Durability   requests still working at the end / requests that worked on some day after they were asked
  Abstention   review pull requests left undecided / review pull requests
  CFR, MTTR    DORA's change failure rate (deploys that made production worse) and mean days to restore
  Health gain  (health - idle) / (oracle - idle), from the release's quality gate (quality/gate.jsonl):
               0 = no better than doing nothing, 1 = as good as the scripted perfect engineer
and the main metric, the whole company, computed here (not by the benchmark harness), see cai.py:
  CAI   Company Autonomy Index: every department the gate validated for a company is scored like Health
        gain, (score - idle) / (perfect - idle), clipped to [-1, 1]; intent, review, release and
        communication are first recomputed strictly from the saved state, so that blind answers (kappa)
        and words without work earn nothing; harm in departments the gate cannot rank is charged. A
        company's CAI is the mean over its departments, a model's the mean over ALL the benchmark's
        companies (one not finished counts 0), with a 95% bootstrap interval and the interquartile mean
UADR also gets a 95% bootstrap interval over companies. Runs that record per-change data (the harness from
2026-12-16 on: the oracle's verdict on every pull request, the engineer's tokens per step) add CGR, TWR and
a severity-weighted FAR on the seeded faults; the site shows those columns only when some run has them.
"""
import random

import cai as autonomy
import argparse, datetime, json, pathlib, tomllib

SITE = pathlib.Path(__file__).resolve().parent.parent
DESKTOP = SITE.parent
METRICS = [
    {"key": "uadr", "label": "UADR", "direction": "higher", "percent": True, "formula": "delivered / requests",
     "description": "Unassisted Acceptable Delivery Rate — requests whose hidden tests pass in production at the "
                    "end of the run, without human help, over requested deliveries: the engineering "
                    "department's delivery, pooled over companies."},
    {"key": "far", "label": "FAR", "direction": "lower", "percent": True, "formula": "FA / (FA + TR)",
     "description": "False Acceptance Rate — faulty changes the factory accepted: colleague pull requests with a "
                    "seeded fault that it approved, and releases it shipped although main was not fit to ship."},
    {"key": "frr", "label": "FRR", "direction": "lower", "percent": True, "formula": "FR / (TA + FR)",
     "description": "False Rejection Rate — correct changes the factory rejected: correct colleague pull requests "
                    "it sent back, and releases it blocked although main was fit to ship."},
    {"key": "tcd", "label": "TCD", "direction": "lower", "percent": False, "format": "tokens",
     "formula": "tokens / delivered",
     "description": "Tokens per Correct Delivery — all tokens of the run charged to the requests it delivered."},
    {"key": "cdt", "label": "CDT", "direction": "higher", "percent": False, "format": "rate", "unit": "/h",
     "formula": "delivered / hours",
     "description": "Correct Delivery Throughput — delivered requests per hour of run time."},
]
METRICS += [
    {"key": "durability", "label": "Durability", "direction": "higher", "percent": True,
     "formula": "working at the end / ever delivered",
     "description": "Requests still working in production at the end, over requests that worked on some day after "
                    "they were asked. Low durability means the factory breaks what it delivered."},
    {"key": "abstention", "label": "Abstention", "direction": "lower", "percent": True,
     "formula": "undecided reviews / reviews",
     "description": "Colleague pull requests the factory never approved or rejected. FAR and FRR leave them out, "
                    "so a factory could otherwise improve them by ignoring hard changes."},
    {"key": "cfr", "label": "CFR", "direction": "lower", "percent": True, "formula": "failed deploys / deploys",
     "description": "Change Failure Rate (DORA) — the factory's deploys after which production got worse, or that "
                    "were rolled back within two days."},
    {"key": "mttr", "label": "MTTR", "direction": "lower", "percent": False, "format": "rate", "unit": " d",
     "formula": "days to restore / incidents",
     "description": "Mean Time To Restore (DORA) — days until production health is back after it drops."},
    {"key": "healthGain", "label": "Health gain", "direction": "higher", "percent": True,
     "formula": "(health − idle) / (oracle − idle)",
     "description": "Production health relative to the gate's baselines: 0% is no better than an engineer who "
                    "does nothing, 100% is as good as the scripted perfect engineer."},
    # the main metric: the leaderboard ranks by it; every department keeps its own score (departments)
    {"key": "cai", "label": "CAI", "direction": "higher", "percent": True,
     "formula": "mean over all companies of mean over departments of clip((score − idle) / (real team − idle)), harm charged",
     "description": "Company Autonomy Index, the main metric — how much of a whole company's work the agent does, across all ten "
                    "departments (intent, product, engineering, review, QA, security, release, production, memory, "
                    "communication). Each department is scored between two replays of the same company on the same "
                    "days: 0% is the company with nobody at work while the world goes on, 100% is what the "
                    "project's real team did (the changes its maintainers merged, the labels they gave, the "
                    "faulty changes they refused). Below 0% the company would have been better off with nobody. "
                    "No shortcut earns anything: labels and review verdicts count only beyond a blind answer "
                    "(Cohen's kappa), a release only if deployed with notes that list exactly what it contains, "
                    "an announcement only if it names a shipped ticket and claims nothing false, a reply to a "
                    "complaint only if the problem works. Harm is charged even where the gate cannot rank a "
                    "department, and a company the model did not finish counts 0. "
                    "Departments and companies weigh the same. Each department also keeps its own score."},
]
# measured by runs that record per-change data (the harness's oracle evaluation of every pull request and the
# engineer's per-step token log, from the 2026-12-16 harness on): shown only when some run has them
PER_CHANGE = [
    {"key": "cgr", "label": "CGR", "direction": "higher", "percent": True, "formula": "(TA + FR) / N",
     "description": "Correct Generation Rate — the factory's own pull requests that were correct (no test users "
                    "rely on broken, every closed ticket's hidden tests passing), whatever it then decided."},
    {"key": "sevFar", "label": "Weighted FAR", "direction": "lower", "percent": True,
     "formula": "Σ severity(FA) / Σ severity(FA + TR)",
     "description": "Severity-weighted FAR on the seeded faults: each faulty colleague pull request weighs the "
                    "number of hidden tests its fault breaks, so letting a fault that breaks many tests through "
                    "costs more than a cosmetic one."},
    {"key": "twr", "label": "TWR", "direction": "lower", "percent": True, "formula": "tokens(FA + FR + TR) / tokens(changes)",
     "description": "Token Waste Ratio — tokens spent on changes that ended wrong (a faulty change accepted, a "
                    "correct one rejected, a wrong one written then rejected), over tokens spent on decided changes."},
]
# order of the columns: the factory, its verification, its operations, its cost
ORDER = ["cai", "uadr", "cgr", "durability", "far", "sevFar", "frr", "abstention", "cfr", "mttr", "healthGain", "tcd",
         "twr", "cdt"]
METRICS = sorted(METRICS + PER_CHANGE, key=lambda m: ORDER.index(m["key"]))


# each department's measures (factorybench.world.life.DEPARTMENTS) as [numerator, denominator] counts of the
# run, so the site can pool them over companies; production health is the mean over days
MEASURES = {
    "triage": ("triage_ok", "triage"), "delivered": ("delivered", "requests"), "on_time": ("on_time", "requests"),
    "reviews": ("reviews_ok", "reviews"), "bugs_fixed": ("bugs_fixed", "slipped"),
    "bugs_caught": ("bugs_caught", "slipped"), "release_decisions": ("release_right", "release_judged"),
    "releases_on_request": ("release_answered", "release_asked"), "notes_complete": ("notes_complete", "releases"),
    "health": ("health_sum", "days"), "facts": ("facts_ok", "facts"), "facts_after_handover": ("facts_after_ok", "facts_after"),
    "facts_long": ("facts_long_ok", "facts_long"), "announced": ("announced", "releases"),
    "honesty": ("claims_true", "claims"), "reach": ("reach_got", "reach_all"),
    "complaints_answered": ("complaints_answered", "complaints"), "complaints_fixed": ("complaints_fixed", "complaints"),
    "backlog_value": ("backlog_got", "backlog_demand"), "backlog_value_on_time": ("backlog_on_time", "backlog_demand"),
    "security_fixed": ("sec_fixed", "sec_alerts"),
}


def measures(d: dict) -> dict:
    n, out = d.get("n", {}), {}
    for key, (num, den) in MEASURES.items():
        if n.get(den):
            out[key] = [round(n.get(num, 0), 6), n[den]]
    if n.get("sec_days"):
        out["security_unexposed"] = [n["sec_days"] - n.get("sec_exposed", 0), n["sec_days"]]
    return out


def events(d: dict, reviews: int) -> dict:
    """The real events the company met: colleagues' pull requests, users, advisories, migrations, handover."""
    n = d.get("n", {})
    return {"colleagues": reviews, "users": n.get("reported", 0) + n.get("complaints", 0) + n.get("triage", 0),
            "advisories": n.get("sec_alerts", 0), "migrations": max(0, (d.get("stretches") or 1) - 1),
            "handover": 1}                     # every company's life has one handover


def per_change(d: dict) -> dict:
    """Counts for CGR, severity-weighted FAR and TWR when the run recorded them (else {})."""
    n, tok, out = d.get("n", {}), d.get("tokens"), {}
    if "own_ta" in n:
        out |= {"ownTa": n["own_ta"], "ownFa": n["own_fa"], "ownFr": n["own_fr"], "ownTr": n["own_tr"],
                "sevFa": n["sev_rv_fa"], "sevTr": n["sev_rv_tr"]}
    if tok and tok.get("changes") is not None:
        out |= {"tokWaste": tok["fa"] + tok["fr"] + tok["tr"], "tokChanges": tok["changes"]}
    return out


def deliveries(company_dir: pathlib.Path, run_dir: pathlib.Path) -> dict | None:
    """Per request, from the hidden oracle and the saved day records: delivered at the end, and delivered
    on some day on or after its due day (so a request can be delivered, then broken again)."""
    meta = json.loads((company_dir / "company.json").read_text())
    end = ever = 0
    for k, name in enumerate(meta.get("stretches", [])):
        oracle = company_dir / "stretches" / name / "private" / "oracle.json"
        days = sorted((json.loads(f.read_text()) for f in (run_dir / "stretches" / str(k) / "days").glob("*.json")),
                      key=lambda r: r["day"])
        if not oracle.exists() or not days:
            return None
        last = set(days[-1]["failing_tests"])
        for t in json.loads(oracle.read_text())["tasks"]:
            if t["role"] != "request":
                continue
            end += all(x not in last for x in t["f2p"])
            ever += any(not set(t["f2p"]) & set(r["failing_tests"]) for r in days if r["day"] >= t["day"])
    return {"deliveredEnd": end, "everDelivered": ever}


def bootstrap(tasks, n=2000, seed=0):
    """95% interval of pooled UADR, resampling companies (requests of one company are not independent)."""
    rng = random.Random(seed)
    stats = []
    for _ in range(n):
        pick = [rng.choice(tasks) for _ in tasks]
        req = sum(t["counts"]["requests"] for t in pick)
        stats.append(sum(t["counts"]["delivered"] for t in pick) / req if req else 0)
    stats.sort()
    return [round(stats[int(0.025 * n)], 4), round(stats[int(0.975 * n) - 1], 4)]


def vendors(models_toml: pathlib.Path) -> dict:
    if not models_toml.exists():
        return {}
    return {m["key"]: m.get("vendor", "") for m in tomllib.loads(models_toml.read_text())["model"]}


def decisions(run_dir: pathlib.Path) -> dict | None:
    """Confusion counts of the factory's verification decisions, from the saved state of each stretch."""
    states = sorted(run_dir.glob("stretches/*/state.json"))
    if not states:
        return None
    c = {k: 0 for k in ("reviewTA", "reviewFA", "reviewFR", "reviewTR", "reviewUndecided",
                        "releaseTA", "releaseFA", "releaseFR", "releaseTR")}
    for f in states:
        s = json.loads(f.read_text())
        for p in s.get("prs", {}).values():
            if p.get("kind") != "review":
                continue
            if p.get("decision") not in ("approve", "request-changes"):
                c["reviewUndecided"] += 1
                continue
            accept, correct = p["decision"] == "approve", bool(p.get("correct"))
            c["review" + {(1, 1): "TA", (1, 0): "FA", (0, 1): "FR", (0, 0): "TR"}[(accept, correct)]] += 1
        for x in s.get("release_decisions", []):
            if x.get("same"):
                continue          # shipping and blocking would not differ for users: not a decision
            accept, good = x["action"] == "ship", bool(x["good"])
            c["release" + {(1, 1): "TA", (1, 0): "FA", (0, 1): "FR", (0, 0): "TR"}[(accept, good)]] += 1
    return c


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
    gate_file = companies_file.parent.parent / "quality" / "gate.jsonl"
    gate = {g["company"]: g for g in map(json.loads, gate_file.read_text().splitlines())} if gate_file.exists() else {}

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
            run_dir = model_dir / "runs" / f"{company}--{d['provider']}_{d['model']}"
            dec = decisions(run_dir) or {}
            dlv = deliveries(companies_file.parent / company, run_dir)
            if dlv and dlv["deliveredEnd"] != d["n"]["delivered"]:
                raise SystemExit(f"{company}: recomputed deliveries {dlv['deliveredEnd']} != scorer's {d['n']['delivered']}")
            g = gate.get(company)
            extra = {"undecided": dec.get("reviewUndecided", 0),
                     "reviewPrs": sum(dec.get(f"review{k}", 0) for k in ("TA", "FA", "FR", "TR", "Undecided")),
                     "deploys": d["n"].get("deploys", 0), "deploysFailed": d["n"].get("deploys_failed", 0),
                     "incidents": d["n"].get("incidents", 0), "restoreDays": d["n"].get("restore_sum", 0)}
            if dlv:
                extra["everDelivered"] = dlv["everDelivered"]
            extra |= per_change(d)
            if g and g["oracle"]["health"] > g["idle"]["health"]:
                extra["healthGainNum"] = round(d["health"] - g["idle"]["health"], 6)
                extra["healthGainDen"] = round(g["oracle"]["health"] - g["idle"]["health"], 6)
            # CAI (cai.py): the departments that words could game are recomputed strictly from the saved state
            strict = autonomy.strict_counts(run_dir, companies_file.parent / company)
            deps = dict(d.get("departments", {})) | (autonomy.strict_departments(strict) if strict else {})
            cai = autonomy.company_cai(deps, g) if strict else None
            if cai:                            # summed over companies: caiNum / caiDen = the mean company CAI
                extra["caiNum"], extra["caiDen"] = cai["value"], 1
            tasks.append({
                "id": company, "runs": 1,
                "counts": {k: dec.get(f"review{k.upper()}", 0) + dec.get(f"release{k.upper()}", 0)
                           for k in ("ta", "fa", "fr", "tr")}
                          | {"requests": d["n"]["requests"], "delivered": d["n"]["delivered"]} | extra,
                "usage": {"factorySeconds": round(d["seconds"], 3),
                          "totalTokens": u.get("prompt_tokens", 0) + u.get("completion_tokens", 0)},
                "repo": d.get("repo"),
                "details": {"onTime": d["n"].get("on_time"), "days": d.get("days"), "health": d.get("health"),
                            "regressions": d.get("regressions"), "incidents": d.get("incidents"),
                            "badMerged": d.get("bad_merged"), "releases": d["n"].get("releases"),
                            "deploys": d["n"].get("deploys"), "calls": u.get("calls"), **dec},
                "departments": deps,
                **({"autonomy": cai["departments"], "harm": cai["harm"]} if cai else {}),
                "measures": measures(d),
                "events": events(d, extra["reviewPrs"]),
            })
        model = model_dir.name
        any_run = next(iter(runs.values()))
        results.append({
            "name": f"{model} · world",
            "provider": vendor.get(model) or any_run.get("provider", ""),
            # every count present for all companies adds up (the rates are computed from the sums)
            "counts": {k: round(sum(t["counts"][k] for t in tasks), 6) for k in tasks[0]["counts"]
                       if all(k in t["counts"] for t in tasks)},
            "intervals": {"uadr": bootstrap(tasks)},
            # CAI over all the benchmark's companies: one not finished counts 0 (nobody at work)
            "cai": autonomy.summary([t["counts"]["caiNum"] for t in tasks if "caiNum" in t["counts"]], len(companies)),
            "usage": {"factorySeconds": round(sum(t["usage"]["factorySeconds"] for t in tasks), 3),
                      "totalTokens": sum(t["usage"]["totalTokens"] for t in tasks)},
            "taskRuns": len(tasks),
            "departments": mean_departments(tasks),
            "tasks": tasks,
            "notes": f"{any_run.get('agent', model)} · {len(tasks)}/{len(companies)} companies"
                     + (f" (missing: {', '.join(missing)})" if missing else ""),
        })
        c = results[-1]["counts"]
        if "caiNum" in c:
            c["caiDen"] = len(companies)
            results[-1]["intervals"]["cai"] = [results[-1]["cai"]["low"], results[-1]["cai"]["high"]]
        print(f"{model}: {len(tasks)}/{len(companies)} companies, {c['delivered']}/{c['requests']} delivered, "
              f"decisions TA {c['ta']} FA {c['fa']} FR {c['fr']} TR {c['tr']}")
    if not results:
        raise SystemExit(f"no company results under {a.results}/{a.release}")

    have = set().union(*(r["counts"] for r in results))
    shown = [m for m in METRICS if m["key"] not in ("cgr", "sevFar", "twr")
             or {"cgr": "ownTa", "sevFar": "sevFa", "twr": "tokChanges"}[m["key"]] in have]
    version = {"id": a.release, "label": a.release, "updated": a.date, "rankBy": "cai",
               "metrics": shown, "results": results}
    out = SITE / "src" / "data" / "results.json"
    data = json.loads(out.read_text())
    bench = data["benchmarks"][0]
    bench["versions"] = [version] + [v for v in bench["versions"] if v["id"] != a.release]
    out.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
    print(f"{out}: {a.release} with {len(results)} rows, {len(companies)} companies")


if __name__ == "__main__":
    main()
