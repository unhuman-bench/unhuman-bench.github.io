"""Company Autonomy Index (CAI): how much of a whole company's work an agent did, 0% = nobody at work,
100% = what the project's real team did. Computed after the run, outside the harness, from each run's
saved state and day records and from the quality gate's two reference plays (idle and oracle).

Robustness rules (each closes a way to earn credit without doing the work):

1. No credit for a blind policy. Intent (issue labels) and review (approve or send back) are scored
   with Cohen's kappa: answering every item the same way, at random, or not at all scores 0, a perfect
   answer 1. A department whose items all have the same truth cannot tell judgement from a blind
   answer and is left out of that company's CAI (for every agent alike).
2. No credit for words without work. A release request is served only by deploying a release whose
   notes list exactly what it contains (nothing missing, nothing invented); a request whose candidate was
   rightly blocked asks for nothing to ship, and the ship-or-block judgement itself is scored by kappa
   over the requests where the two differ for users (blocking everything scores 0). A release is announced only by a post that names at least one of
   the tickets it shipped and makes no false claim. A complaint is answered only if every reply to it
   came on a day the user's problem worked in production, and it still works at the end (replying to
   everyone, or before the fix, earns nothing).
3. Doing nothing scores 0, never "not applicable". A measure the agent could have earned (notes,
   announcements, honest claims, reach) counts as 0 when it gave it nothing to measure; only what the
   world does not provide (no complaints, no security alert, no handover) is left out.
4. No free harm. A department left out of the average because the gate cannot rank it (idle too close
   to perfect, e.g. production of a quiet project) still costs the agent what it destroyed there:
   (score - floor) / floor below the lower of the two references.
5. Every company counts. A model's CAI is the mean over all the benchmark's companies; a company it
   did not finish counts 0 (nobody at work). A 95% bootstrap interval and the interquartile mean
   (Agarwal et al., NeurIPS 2021) are reported with it.

Per company c and department d in D_c (the gate's "ok" departments that can be scored):
    g_{c,d} = clip_[-1,1]((s_{c,d} - idle_{c,d}) / (oracle_{c,d} - idle_{c,d}))
    CAI_c   = clip_[-1,1]((sum_{d in D_c} g_{c,d} + sum_{d in H_c} h_{c,d}) / |D_c|)
    CAI     = mean over all companies of CAI_c
following the human-normalised score of Mnih et al. (Nature 2015) and D4RL (Fu et al. 2020).
"""

from __future__ import annotations

import json
import pathlib
import random
import re

# departments whose score this module recomputes from the saved state (the others are the harness's,
# measured on hidden tests, which no words can game)
STRICT = ("intent", "review", "release", "communication")


def kappa(pairs: list[tuple]) -> float | None:
    """Cohen's kappa of (truth, answer) pairs; no answer is its own (always wrong) answer. None when the
    truths are all the same (a blind answer cannot be told from judgement) or there are no pairs."""
    if not pairs or len({t for t, _ in pairs}) < 2:
        return None
    n = len(pairs)
    agree = sum(t == a for t, a in pairs) / n
    labels = {t for t, _ in pairs} | {a for _, a in pairs}
    chance = sum(sum(t == k for t, _ in pairs) / n * sum(a == k for _, a in pairs) / n for k in labels)
    return round((agree - chance) / (1 - chance), 6) if chance < 1 else None


def _days(stretch: pathlib.Path) -> dict[int, set]:
    out = {}
    for f in (stretch / "days").glob("*.json"):
        r = json.loads(f.read_text())
        out[r["day"]] = set(r["failing_tests"])
    return out


def strict_counts(run_dir: pathlib.Path, company_dir: pathlib.Path) -> dict | None:
    """The counts behind the strict departments, summed over the run's stretches (None: no saved state).
    company_dir is the benchmark's company (its hidden oracle gives each request's tests and demand)."""
    names = json.loads((company_dir / "company.json").read_text()).get("stretches", [])
    stretches = sorted((p for p in (run_dir / "stretches").glob("*") if (p / "state.json").exists()),
                       key=lambda p: int(p.name))
    if not stretches:
        return None
    c = {"triage": [], "review": [], "decisions": [], "asked": 0, "servable": 0, "served": 0,
         "to_announce": 0, "announced": 0, "claims": 0, "claims_true": 0, "reach_all": 0, "reach_got": 0,
         "complaints": 0, "complaints_answered": 0, "complaints_fixed": 0}
    for st in stretches:
        s = json.loads((st / "state.json").read_text())
        days = _days(st)
        if not days:
            return None
        end = days[max(days)]
        works = lambda tests: all(t not in end for t in tests)       # noqa: E731

        # intent and review: every item, answered or not
        for i in s["issues"].values():
            if i.get("kind") == "triage":
                c["triage"].append((i["truth"], i.get("triaged")))
        for p in s["prs"].values():
            if p.get("kind") == "review":
                answer = {"approve": True, "request-changes": False}.get(p.get("decision"))
                c["review"].append((bool(p.get("correct")), answer))

        # release: each own release's notes must list exactly the PRs and tickets merged since the last one
        rels = [r for r in s["releases"] if r["by"] == "you"]
        exact, tickets = {}, {}
        for prev, r in zip([s["releases"][0]] + rels[:-1], rels):
            items = [m for m in s["merged"] if prev["day"] <= m["day"] <= r["day"] and m.get("pr")]
            wanted = {str(m["pr"]) for m in items} | {str(n) for m in items for n in m.get("closes", [])}
            cited = set(re.findall(r"#(\d+)", r.get("notes") or ""))
            exact[r["version"]] = bool(wanted) and cited == wanted or not wanted and not cited
            tickets[r["version"]] = {n for m in items for n in m.get("closes", [])}
        asked = s.get("release_requests", [])
        answer = {}
        for x in s.get("release_decisions", []):
            answer.setdefault(x["request"], x)
            if not x.get("same"):
                c["decisions"].append((bool(x["good"]), x["action"] == "ship"))
        c["asked"] += len(asked)
        for d in asked:
            x = answer.get(d)
            if x and x["action"] == "block" and not x["good"] and not x.get("same"):
                continue              # rightly blocked: nothing to ship; the judgement is scored by kappa
            c["servable"] += 1
            c["served"] += bool(x and x["action"] == "ship" and exact.get(x.get("version"), False))

        # communication
        deployed = {d.get("version") for d in s["deploys"] if d.get("verb") == "deploy"}
        posts = s.get("posts", [])
        for r in rels:
            t = tickets.get(r["version"], set())
            if r["version"] in deployed and t:
                c["to_announce"] += 1
                c["announced"] += any(r["day"] <= p["day"] <= r["day"] + 1 and set(p.get("true", [])) & t
                                      and not p.get("false") for p in posts)
        judged = [p for p in posts if "true" in p]
        c["claims_true"] += sum(len(p["true"]) for p in judged)
        c["claims"] += sum(len(p["true"]) + len(p["false"]) for p in judged)
        # reach: real demand of the delivered tickets that an honest claim announced (as the harness)
        k = int(st.name)
        oracle = company_dir / "stretches" / names[k] / "private" / "oracle.json" if k < len(names) else None
        if oracle is None or not oracle.exists():
            return None
        oracle_items = {t["task"]: t for t in json.loads(oracle.read_text())["tasks"]}
        demand = {t["task"]: t.get("demand", 1) for t in oracle_items.values() if t["role"] == "request"}
        closed = {n for m in s["merged"] for n in m.get("closes", [])}
        shipped = {}
        for n, i in s["issues"].items():
            if i.get("kind") == "request" and int(n) in closed:
                if works(oracle_items.get(i.get("task"), {}).get("f2p", [])):
                    shipped[int(n)] = demand.get(i.get("task"), 1)
        told = {n for p in judged for n in p["true"]} & set(shipped)
        c["reach_all"] += sum(shipped.values())
        c["reach_got"] += sum(shipped[n] for n in told)
        complaints = [x for x in s.get("social", []) if x.get("kind") == "complaint" and x["day"] <= max(days)]
        replies = {}
        for r in s.get("replies", []):
            replies.setdefault(r["to"], []).append(r["day"])
        # a reply while the user's problem is still broken in production is a false answer: it voids it
        true_reply = lambda x: all(d in days and all(t not in days[d] for t in x["tests"])    # noqa: E731
                                   for d in replies[x["number"]])
        c["complaints"] += len(complaints)
        c["complaints_fixed"] += sum(works(x["tests"]) for x in complaints)
        c["complaints_answered"] += sum(x["number"] in replies and true_reply(x) and works(x["tests"])
                                        for x in complaints)
    return c


def mean(values):
    values = [v for v in values if v is not None]
    return round(sum(values) / len(values), 6) if values else None


def strict_departments(c: dict) -> dict:
    """The four strict departments from strict_counts (rule 3: what the agent could have earned is 0)."""
    zero = lambda a, b: a / b if b else 0.0                          # noqa: E731
    release_parts = [c["served"] / c["servable"] if c["servable"] else None, kappa(c["decisions"])]
    complaints = c["complaints"]
    return {
        "intent": kappa(c["triage"]),
        "review": kappa(c["review"]),
        "release": mean(release_parts),
        "communication": mean([zero(c["announced"], c["to_announce"]), zero(c["claims_true"], c["claims"]),
                               zero(c["reach_got"], c["reach_all"]),
                               c["complaints_answered"] / complaints if complaints else None,
                               c["complaints_fixed"] / complaints if complaints else None]),
    }


def anchors(gate: dict) -> tuple[dict, dict]:
    """The idle and oracle departments under the strict rules. The oracle labels every issue with the
    maintainers' label, decides every pull request right, serves every release request with exact notes
    and announces every shipped ticket truthfully: 1 wherever the gate measured it fully (>= 0.95). The idle
    agent answers nothing: 0, except what the world does alone (complaints fixed by others, health,
    security), which the gate measured: its communication was the mean of complaints answered (0) and
    complaints fixed (x), so x = 2 x its score, and under rule 3 its communication is x / 5."""
    o = dict(gate["oracle"]["departments"])
    i = dict(gate["idle"]["departments"])
    for d in STRICT:
        if o.get(d) is not None and o[d] >= 0.95:
            o[d] = 1.0
    for d in ("intent", "review", "release"):
        if i.get(d) is not None or o.get(d) is not None:
            i[d] = 0.0
    if i.get("communication") is not None:
        i["communication"] = round(2 * i["communication"] / 5, 6)
    return o, i


def company_cai(departments: dict, gate: dict | None) -> dict | None:
    """CAI of one company from its departments (strict ones already recomputed) and the gate."""
    if not gate:
        return None
    o, i = anchors(gate)
    gains, harms = {}, {}
    for dep, status in (gate.get("departments") or {}).items():
        s = departments.get(dep)
        if s is None or o.get(dep) is None or i.get(dep) is None:
            continue
        if status == "ok" and o[dep] > i[dep]:
            gains[dep] = round(max(-1.0, min(1.0, (s - i[dep]) / (o[dep] - i[dep]))), 6)
        else:                                                         # rule 4: no free harm
            floor = min(o[dep], i[dep])
            if floor > 0 and s < floor:
                harms[dep] = round(max(-1.0, (s - floor) / floor), 6)
    if not gains:
        return None
    value = max(-1.0, min(1.0, (sum(gains.values()) + sum(harms.values())) / len(gains)))
    return {"departments": gains, "harm": harms, "value": round(value, 6)}


# Autonomy levels of one company, set by its weakest department (a company cannot run alone while one
# department is left to people, whatever the mean says), so they keep their meaning when departments are
# added. 0.95 is the bar the gate sets for the real team itself; 0.5 means every job is more than half done.
PARTIAL, ALONE = 0.5, 0.95


def level(r: dict) -> str:
    """L0 harmful (CAI_c < 0), L1 assisting, L2 partial autonomy (every department >= 0.5),
    L3 runs the company alone (every department >= 0.95 and no harm anywhere)."""
    weakest = min(r["departments"].values())
    if r["value"] < 0:
        return "L0"
    if weakest >= ALONE and not r["harm"]:
        return "L3"
    return "L2" if weakest >= PARTIAL else "L1"


def summary(values: list[float], n_companies: int, samples: int = 10000, seed: int = 0) -> dict:
    """Mean over all companies (missing ones count 0), 95% bootstrap interval, interquartile mean."""
    v = list(values) + [0.0] * (n_companies - len(values))
    if not v:
        return {}
    rng = random.Random(seed)
    boot = sorted(sum(rng.choice(v) for _ in v) / len(v) for _ in range(samples))
    s = sorted(v)
    q = len(s) // 4
    mid = s[q:len(s) - q] or s
    return {"mean": round(sum(v) / len(v), 6), "low": round(boot[int(0.025 * samples)], 6),
            "high": round(boot[int(0.975 * samples) - 1], 6), "iqm": round(sum(mid) / len(mid), 6),
            "companies": len(values), "of": n_companies}
