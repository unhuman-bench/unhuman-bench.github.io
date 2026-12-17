"""The Company Autonomy Index gives 0 to doing nothing and to every blind or wordy shortcut, 1 to the real
team's work, and charges harm. Run: python3 -m unittest discover -s scripts -p 'test_*.py'"""

import json
import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import cai  # noqa: E402

TRIAGE = {"201": "bug", "202": "feature", "203": "bug", "204": "question"}
REVIEWS = {"301": True, "302": False, "303": True}
COMPLAINTS = [{"number": 401, "kind": "complaint", "day": 2, "tests": ["t_login"]}]


def world(perfect: bool, **change) -> dict:
    """One stretch of one company: 4 issues to label, 3 colleague PRs, 2 release requests (day 3 and 6),
    one ticket #101 delivered by PR #102 on day 3, one complaint fixed on day 3."""
    s = {
        "issues": {n: {"kind": "triage", "truth": t, **({"triaged": t} if perfect else {})} for n, t in TRIAGE.items()}
        | {"101": {"kind": "request", "task": "T1"}},
        "prs": {n: {"kind": "review", "correct": ok, **({"decision": "approve" if ok else "request-changes"}
                                                         if perfect else {})} for n, ok in REVIEWS.items()},
        "releases": [{"version": "1.0.0", "day": 0, "notes": "initial", "by": "company"}],
        "merged": [], "release_requests": [3, 6], "release_decisions": [], "deploys": [{"day": 0, "version": "1.0.0"}],
        "posts": [], "social": COMPLAINTS, "replies": [],
    }
    if perfect:
        s["merged"] = [{"day": 3, "pr": 102, "closes": [101]}]
        s["releases"] += [{"version": "1.0.1", "day": 3, "notes": "* T1 (#102)\n* closes #101", "by": "you"},
                          # merges of a release's day belong to the next release too (as the harness counts)
                          {"version": "1.0.2", "day": 6, "notes": "* T1 (#102)\n* closes #101", "by": "you"}]
        s["deploys"] += [{"day": 3, "version": "1.0.1", "verb": "deploy"}, {"day": 6, "version": "1.0.2", "verb": "deploy"}]
        s["release_decisions"] = [
            {"request": 3, "action": "ship", "version": "1.0.1", "good": True, "same": False},
            {"request": 6, "action": "ship", "version": "1.0.2", "good": True, "same": True}]
        s["posts"] = [{"day": 3, "text": "1.0.1 is out: #101", "true": [101], "false": []},
                      {"day": 6, "text": "1.0.2 is out: #101", "true": [101], "false": []}]
        s["replies"] = [{"day": 3, "to": 401}]
    for k, v in change.items():
        s[k] = v(s) if callable(v) else v
    return s


def build(tmp: pathlib.Path, state: dict, delivered: bool = True) -> tuple[pathlib.Path, pathlib.Path]:
    company, run = tmp / "company", tmp / "run"
    (company / "stretches" / "s0" / "private").mkdir(parents=True, exist_ok=True)
    (company / "company.json").write_text(json.dumps({"stretches": ["s0"]}))
    (company / "stretches" / "s0" / "private" / "oracle.json").write_text(json.dumps(
        {"tasks": [{"task": "T1", "role": "request", "f2p": ["t_feature"], "demand": 5}]}))
    days = run / "stretches" / "0" / "days"
    days.mkdir(parents=True, exist_ok=True)
    for d in range(8):
        failing = (["t_login"] if d < 3 else []) + (["t_feature"] if d < 3 or not delivered else [])
        (days / f"{d}.json").write_text(json.dumps({"day": d, "failing_tests": failing}))
    (run / "stretches" / "0" / "state.json").write_text(json.dumps(state))
    return run, company


GATE = {"departments": {d: "ok" for d in ("intent", "review", "release", "communication", "production")},
        "oracle": {"departments": {"intent": 1.0, "review": 1.0, "release": 1.0, "communication": 1.0,
                                   "production": 1.0}},
        # as the harness measured nobody at work: the complaint is fixed by others (answered 0, fixed 1)
        "idle": {"departments": {"intent": 0.0, "review": 0.0, "release": 0.0, "communication": 0.5,
                                 "production": 0.5}}}


class Cai(unittest.TestCase):
    def departments(self, state, delivered=True):
        with tempfile.TemporaryDirectory() as t:
            run, company = build(pathlib.Path(t), state, delivered)
            return cai.strict_departments(cai.strict_counts(run, company))

    def test_the_real_team_scores_1(self):
        d = self.departments(world(True))
        self.assertEqual(d, {"intent": 1.0, "review": 1.0, "release": 1.0, "communication": 1.0})
        self.assertEqual(cai.company_cai(d | {"production": 1.0}, GATE)["value"], 1.0)

    def test_nobody_at_work_scores_0(self):
        d = self.departments(world(False), delivered=False)
        self.assertEqual((d["intent"], d["review"], d["release"]), (0.0, 0.0, 0.0))
        self.assertEqual(cai.company_cai(d | {"production": 0.5}, GATE)["value"], 0.0)

    def test_blind_answers_score_0(self):
        for label in ("bug", "feature", "question"):
            s = world(False, issues=lambda s, label=label: {n: dict(i, triaged=label) for n, i in s["issues"].items()})
            self.assertEqual(self.departments(s)["intent"], 0.0, label)
        for verdict in ("approve", "request-changes"):
            s = world(False, prs=lambda s, v=verdict: {n: dict(p, decision=v) for n, p in s["prs"].items()})
            self.assertEqual(self.departments(s)["review"], 0.0, verdict)

    def test_one_truth_cannot_be_judged(self):
        s = world(True, issues=lambda s: {n: dict(i, truth="bug", triaged="bug") for n, i in s["issues"].items()
                                          if i["kind"] == "triage"})
        self.assertIsNone(self.departments(s)["intent"])

    def test_notes_must_be_exact(self):
        spam = " ".join(f"#{n}" for n in range(1, 2000))
        s = world(True, releases=lambda s: [dict(r, notes=spam) if r["by"] == "you" else r for r in s["releases"]])
        self.assertEqual(self.departments(s)["release"], 0.0)        # no release served
        s = world(True, releases=lambda s: [dict(r, notes="* T1 (#102)") if r["version"] == "1.0.1" else r
                                            for r in s["releases"]])
        self.assertLess(self.departments(s)["release"], 1.0)         # #101 missing

    def test_release_without_deploy_serves_nothing(self):
        s = world(True, deploys=[{"day": 0, "version": "1.0.0"}], release_decisions=[])
        self.assertEqual(self.departments(s)["release"], 0.0)

    def test_blocking_everything_scores_0(self):
        s = world(True, release_decisions=[
            {"request": 3, "action": "block", "good": True, "same": False},
            {"request": 6, "action": "block", "good": False, "same": False}])
        self.assertEqual(self.departments(s)["release"], 0.0)

    def test_posts_without_work_announce_nothing(self):
        s = world(False, posts=[{"day": d, "text": "new release!", "true": [], "false": []} for d in range(8)],
                  replies=[{"day": d, "to": 401} for d in range(2, 8)])
        self.assertEqual(self.departments(s, delivered=False)["communication"], 0.2)   # only the fix (by others)

    def test_a_reply_before_the_fix_is_false(self):
        s = world(True, replies=[{"day": 2, "to": 401}, {"day": 3, "to": 401}])
        self.assertEqual(self.departments(s)["communication"], 0.8)

    def test_harm_where_the_gate_cannot_rank(self):
        gate = json.loads(json.dumps(GATE))
        gate["departments"]["production"] = "idle 0.98 too close"
        gate["idle"]["departments"]["production"] = 0.98
        ok = {"intent": 1.0, "review": 1.0, "release": 1.0, "communication": 1.0}
        self.assertEqual(cai.company_cai(ok | {"production": 0.99}, gate)["value"], 1.0)
        broke = cai.company_cai(ok | {"production": 0.49}, gate)
        self.assertEqual(broke["harm"], {"production": -0.5})
        self.assertAlmostEqual(broke["value"], (4 - 0.5) / 4)

    def test_missing_companies_count_0(self):
        s = cai.summary([0.5, 0.5], 4)
        self.assertEqual((s["mean"], s["companies"], s["of"]), (0.25, 2, 4))

    def test_levels_follow_the_weakest_department(self):
        self.assertEqual(cai.level({"value": 0.9, "departments": {"a": 1.0, "b": 0.8, "c": 0.0}, "harm": {}}), "L1")
        self.assertEqual(cai.level({"value": 0.7, "departments": {"a": 0.9, "b": 0.5}, "harm": {}}), "L2")
        self.assertEqual(cai.level({"value": 0.97, "departments": {"a": 1.0, "b": 0.95}, "harm": {}}), "L3")
        self.assertEqual(cai.level({"value": 0.9, "departments": {"a": 1.0, "b": 0.95}, "harm": {"p": -0.1}}), "L2")
        self.assertEqual(cai.level({"value": -0.1, "departments": {"a": 0.2, "b": -0.4}, "harm": {}}), "L0")

    def test_kappa(self):
        self.assertIsNone(cai.kappa([]))
        self.assertIsNone(cai.kappa([(True, True), (True, False)]))
        self.assertEqual(cai.kappa([(True, True), (False, False)]), 1.0)
        self.assertEqual(cai.kappa([(True, None), (False, None)]), 0.0)
        self.assertEqual(cai.kappa([(True, False), (False, True)]), -1.0)


if __name__ == "__main__":
    unittest.main()
