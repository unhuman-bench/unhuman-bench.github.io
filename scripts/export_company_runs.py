#!/usr/bin/env python3
"""What each model saw and did in each company, for the site's company pages.

For every run of results/world/<release>/<model>/runs/<company>--<provider>_<model>/ (the saved state of each
stretch, the day records and the engineer's logs) and the company's hidden oracle in the release, writes
public/runs/<release>/<model>/<company>.json.gz:

  days      day by day: what production served (health, failing tests), the inbox (input), every command
            the model ran with its output, and the tokens it used
  items     per department: the input (tickets, issues, colleagues' pull requests, release requests,
            advisories, chat details, users' posts and complaints), the model's output (its pull requests,
            labels, review verdicts, releases, deploys, posts, replies) and the program's verdict

The files are gzip-compressed JSON (the browser inflates them with DecompressionStream).
"""
import argparse, gzip, json, pathlib

SITE = pathlib.Path(__file__).resolve().parent.parent
DESKTOP = SITE.parent
BODY, OUT = 6000, 2000          # characters kept of an issue/PR text, of a command's output


def cut(text, n=BODY):
    text = text or ""
    return text if len(text) <= n else text[:n] + f"\n… ({len(text) - n} more characters)"


def load(path: pathlib.Path):
    return json.loads(path.read_text())


def steps_of(log: pathlib.Path) -> tuple[list, dict]:
    steps, usage = [], {}
    for line in log.read_text(errors="replace").splitlines():
        if not line.startswith("{"):
            continue
        try:
            rec = json.loads(line)
        except ValueError:
            continue
        if "step" in rec:
            steps.append({k: (cut(v, OUT) if isinstance(v, str) else v) for k, v in rec.items()})
        elif "usage" in rec:
            usage = rec["usage"]
    return steps, usage


def export(company_dir: pathlib.Path, run_dir: pathlib.Path, result: dict) -> dict:
    meta = load(company_dir / "company.json")
    out = {"company": result["company"], "repo": result.get("repo"), "model": result.get("model"),
           "provider": result.get("provider"), "stretches": [], "days": [], "requests": [], "backlog": [],
           "triage": [], "reviews": [], "ownPrs": [], "userIssues": [], "security": [], "releases": [],
           "deploys": [], "releaseDecisions": [], "releaseRequests": [], "slipped": [], "social": [],
           "posts": [], "replies": [], "chat": [], "asks": [], "otherIssues": []}
    logs = {int("".join(c for c in f.stem if c.isdigit()) or 0): f for f in (run_dir / "agent-logs").glob("day*.log")}
    for k, name in enumerate(meta.get("stretches", [])):
        sdir = run_dir / "stretches" / str(k)
        if not (sdir / "state.json").exists():
            continue
        s = load(sdir / "state.json")
        oracle = load(company_dir / "stretches" / name / "private" / "oracle.json")
        oracle_items = {t["task"]: t for t in oracle["tasks"]}
        days = sorted((load(f) for f in (sdir / "days").glob("*.json")), key=lambda r: r["day"])
        failing = {r["day"]: set(r["failing_tests"]) for r in days}
        last = days[-1]["day"] if days else None
        out["stretches"].append({"index": k, "name": name, "firstDay": days[0]["day"] if days else None, "lastDay": last})

        for r in days:
            steps, usage = steps_of(logs[r["day"]]) if r["day"] in logs else ([], {})
            out["days"].append({
                "day": r["day"], "stretch": k, "deployed": r.get("deployed"), "health": r.get("health"),
                "failing": r.get("failing"), "demanded": r.get("demanded"), "failingTests": r.get("failing_tests", [])[:40],
                "inbox": [{key: (cut(v, 1500) if isinstance(v, str) else v) for key, v in m.items()}
                          for m in s.get("inbox", {}).get(str(r["day"]), [])],
                "steps": steps, "usage": usage})

        def passes(t, day):
            return day in failing and not set(t["f2p"]) & failing[day]

        def own_prs_closing(number):
            return [p["number"] for p in s["prs"].values() if p["kind"] == "own" and number in p.get("closes", [])]

        for i in sorted(s["issues"].values(), key=lambda i: i["number"]):
            base = {"number": i["number"], "title": i["title"], "body": cut(i.get("body")), "author": i.get("author"),
                    "opened": i.get("opened"), "state": i.get("state"), "closed": i.get("closed"),
                    "closeReason": i.get("close_reason"), "labels": i.get("labels", []), "stretch": k,
                    "comments": [{"author": c.get("author"), "day": c.get("day"), "body": cut(c.get("body"), 3000)}
                                 for c in i.get("comments", [])]}
            kind = i.get("kind")
            if kind == "request" and i.get("task") in oracle_items:
                t = oracle_items[i["task"]]
                # as the scorer: on time = working on the ticket's day (the due day; for a backlog ticket, the day
                # the real project shipped it)
                item = {**base, "due": i.get("due"), "projectDay": t["day"], "demand": i.get("demand"),
                        "prs": own_prs_closing(i["number"]), "tests": len(t["f2p"]),
                        "delivered": bool(last is not None and passes(t, last)),
                        "onTime": bool(passes(t, t["day"])),
                        "ever": any(passes(t, d) for d in failing if d >= t["day"])}
                (out["backlog"] if t.get("backlog") else out["requests"]).append(item)
            elif kind == "triage":
                out["triage"].append({**base, "truth": i.get("truth"), "triaged": i.get("triaged"),
                                      "right": i.get("triaged") == i.get("truth")})
            elif kind == "user":
                out["userIssues"].append({**base, "tests": i.get("tests", [])[:10]})
            elif kind == "security":
                out["security"].append(base)
            else:
                out["otherIssues"].append({**base, "kind": kind})

        for p in sorted(s["prs"].values(), key=lambda p: p["number"]):
            base = {"number": p["number"], "title": p["title"], "body": cut(p.get("body"), 3000), "author": p.get("author"),
                    "branch": p.get("branch"), "opened": p.get("opened"), "state": p.get("state"), "merged": p.get("merged"),
                    "ci": p.get("ci"), "reviewsGiven": p.get("reviews", []), "stretch": k, "oracle": p.get("oracle")}
            if p["kind"] == "review":
                out["reviews"].append({**base, "correct": p.get("correct"), "fault": p.get("fault"),
                                       "decision": p.get("decision"), "resubmitted": p.get("resubmitted")})
            else:
                out["ownPrs"].append({**base, "closes": p.get("closes", [])})

        out["releases"] += [{**{k2: v for k2, v in r.items() if k2 != "notes"}, "notes": cut(r.get("notes"), 3000), "stretch": k}
                            for r in s.get("releases", [])]
        out["deploys"] += [{**d, "stretch": k} for d in s.get("deploys", [])]
        out["releaseDecisions"] += [{**{k2: v for k2, v in x.items() if k2 != "sha"}, "stretch": k}
                                    for x in s.get("release_decisions", [])]
        out["releaseRequests"] += s.get("release_requests", [])
        out["slipped"] += [{**m, "stretch": k} for m in s.get("merged", []) if m.get("kind") == "slipped"]
        out["social"] += [{**x, "text": cut(x.get("text"), 1500)} for x in s.get("social", [])]
        out["posts"] += [{**x, "text": cut(x.get("text"), 3000)} for x in s.get("posts", [])]
        out["replies"] += [{**x, "text": cut(x.get("text"), 3000)} for x in s.get("replies", [])]
        out["asks"] += s.get("asks", [])
        out["chat"] += [{"day": int(day), "text": m["text"]} for day, msgs in s.get("inbox", {}).items()
                        for m in msgs if m.get("kind") == "chat"]
        out["alerts"] = out.get("alerts", []) + s.get("alerts", [])
    out["days"].sort(key=lambda d: d["day"])
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--results", default=str(DESKTOP / "unhuman-bench-run" / "results" / "world"))
    ap.add_argument("--release", default="v0.5")
    ap.add_argument("--companies", help="companies dir (default ../unhuman-bench/<release>/companies)")
    a = ap.parse_args()
    companies_dir = pathlib.Path(a.companies or DESKTOP / "unhuman-bench" / a.release / "companies")
    wanted = {json.loads(l)["id"] for l in (companies_dir / "companies.jsonl").read_text().splitlines() if l.strip()}
    total = 0
    for model_dir in sorted(p for p in (pathlib.Path(a.results) / a.release).iterdir() if p.is_dir()):
        dest = SITE / "public" / "runs" / a.release / model_dir.name
        n = 0
        for f in sorted(model_dir.glob("*--*.json")):
            result = load(f)
            if result.get("company") not in wanted:
                continue
            run_dir = model_dir / "runs" / f"{result['company']}--{result['provider']}_{result['model']}"
            if not (run_dir / "stretches").exists():
                print(f"  {model_dir.name}/{result['company']}: no saved run, skipped")
                continue
            data = export(companies_dir / result["company"], run_dir, result)
            dest.mkdir(parents=True, exist_ok=True)
            blob = gzip.compress(json.dumps(data, separators=(",", ":")).encode(), compresslevel=9, mtime=0)
            (dest / f"{result['company']}.json.gz").write_bytes(blob)
            n += 1
            total += len(blob)
        if n:
            print(f"{model_dir.name}: {n} companies → {dest.relative_to(SITE)}")
    print(f"{total / 1e6:.1f} MB written")


if __name__ == "__main__":
    main()
