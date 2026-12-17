"""Tests for combining published companies and recorded model runs."""
import json
from pathlib import Path
import tempfile
import unittest

from import_company_files import collect, publish


class CompanyFileImportTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)

    def company(self, root, name="browse-a"):
        folder = root / "v1" / "scenarios" / name
        folder.mkdir(parents=True)
        (folder / "scenario.toml").write_text(f'id = "{name}"\nname = "Example company"\n[[episode]]\nid = "E0"\nspec = "E0.md"\n')
        (folder / "CONTRACT.md").write_text("# Contract\n")
        (folder / "E0.md").write_text("# Implement this\n")
        return folder

    def make_run(self, root, *, company="browse-a", seed=0, cost=None):
        path = root / "v1" / company / "local" / "model-a" / "self-test" / f"seed{seed}.json"
        path.parent.mkdir(parents=True, exist_ok=True)
        record = {"release": "1", "scenario": company, "provider": "local", "model": "model-a",
                  "architecture": "self-test", "seed": seed, "usage": {"total_tokens": 45},
                  "metrics": {"TA": 1}, "run": {"episodes": [{"episode": "E0", "trace": {
                      "final_code": {"app.py": "print('answer')\n"}}}]}}
        if cost is not None:
            record["usage"]["cost_usd"] = cost
        path.write_text(json.dumps(record))
        return record, path

    def test_multiple_sources_preserve_files_answers_seeds_and_unknown_cost(self):
        self.company(self.root / "dataset-a")
        self.company(self.root / "dataset-b", "browse-b")
        first, _ = self.make_run(self.root / "runs-a")
        second, _ = self.make_run(self.root / "runs-b", seed=1, cost=0)
        output = self.root / "public"
        publish([self.root / "dataset-a", self.root / "dataset-b"],
                [self.root / "runs-a", self.root / "runs-b"], "v1", output)
        catalog = json.loads((output / "v1/catalog.json").read_text())
        self.assertEqual([company["runs"] for company in catalog], [2, 0])
        company = json.loads((output / "v1/browse-a/company.json").read_text())
        self.assertEqual(next(file["content"] for file in company["files"] if file["path"] == "E0.md"), "# Implement this\n")
        for summary, raw in zip(company["runs"], [first, second]):
            self.assertEqual(json.loads((output / "v1" / summary["path"]).read_text()), raw)
        self.assertNotIn("cost_usd", company["runs"][0]["usage"])
        self.assertEqual(company["runs"][1]["usage"]["cost_usd"], 0)

    def test_identical_roots_deduplicate_but_conflicting_runs_fail(self):
        self.company(self.root / "dataset")
        self.make_run(self.root / "runs-a")
        companies, runs = collect([self.root / "dataset"] * 2, [self.root / "runs-a"] * 2, "v1")
        self.assertEqual(len(companies["browse-a"]["runs"]), 1)
        self.assertEqual(len(runs), 1)
        self.make_run(self.root / "runs-b", cost=5)
        with self.assertRaisesRegex(ValueError, "Conflicting copies"):
            collect([self.root / "dataset"], [self.root / "runs-a", self.root / "runs-b"], "v1")

    def test_conflicting_company_folders_and_missing_instructions_fail(self):
        self.company(self.root / "a")
        folder = self.company(self.root / "b")
        (folder / "E0.md").write_text("Different company")
        with self.assertRaisesRegex(ValueError, "Conflicting company"):
            collect([self.root / "a", self.root / "b"], [], "v1")
        (folder / "E0.md").unlink()
        with self.assertRaisesRegex(ValueError, "missing source file"):
            collect([self.root / "b"], [], "v1")

    def test_private_and_linked_files_are_not_published(self):
        folder = self.company(self.root / "dataset")
        (folder / ".env").write_text("private")
        (self.root / "outside.py").write_text("outside")
        (folder / "linked.py").symlink_to(self.root / "outside.py")
        companies, _ = collect([folder], [], "v1")
        self.assertEqual({file["path"] for file in companies["browse-a"]["files"]}, {"scenario.toml", "CONTRACT.md", "E0.md"})


if __name__ == "__main__":
    unittest.main()
