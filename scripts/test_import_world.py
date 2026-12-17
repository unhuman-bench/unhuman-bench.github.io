"""Company Autonomy Index (CAI): scored like Health gain in every department the quality gate validated."""
import importlib.util
import pathlib
import unittest

spec = importlib.util.spec_from_file_location("import_world", pathlib.Path(__file__).with_name("import_world.py"))
import_world = importlib.util.module_from_spec(spec)
spec.loader.exec_module(import_world)
company_autonomy = import_world.company_autonomy


def gate(oracle, idle, status):
    return {"oracle": {"departments": oracle}, "idle": {"departments": idle}, "departments": status}


class CompanyAutonomy(unittest.TestCase):
    def test_baselines_give_zero_and_one(self):
        g = gate({"intent": 1.0, "review": 1.0}, {"intent": 0.0, "review": 0.0}, {"intent": "ok", "review": "ok"})
        self.assertEqual(company_autonomy({"intent": 0.0, "review": 0.0}, g)["value"], 0.0)
        self.assertEqual(company_autonomy({"intent": 1.0, "review": 1.0}, g)["value"], 1.0)

    def test_rescaled_between_idle_and_perfect(self):
        g = gate({"production": 1.0}, {"production": 0.6}, {"production": "ok"})
        self.assertAlmostEqual(company_autonomy({"production": 0.9}, g)["value"], 0.75)

    def test_only_departments_the_gate_validated(self):
        g = gate({"intent": 1.0, "production": 1.0, "security": None},
                 {"intent": 0.0, "production": 0.99, "security": None},
                 {"intent": "ok", "production": "idle 0.99 too close", "security": "n/a"})
        cai = company_autonomy({"intent": 0.5, "production": 0.2, "security": None}, g)
        self.assertEqual(cai["departments"], {"intent": 0.5})
        self.assertEqual(cai["value"], 0.5)

    def test_worse_than_doing_nothing_is_negative_and_clipped(self):
        g = gate({"production": 1.0}, {"production": 0.9}, {"production": "ok"})
        self.assertEqual(company_autonomy({"production": 0.85}, g)["value"], -0.5)
        self.assertEqual(company_autonomy({"production": 0.2}, g)["value"], -1.0)

    def test_departments_weigh_the_same(self):
        g = gate({"intent": 1.0, "review": 1.0, "memory": 1.0}, {"intent": 0.0, "review": 0.0, "memory": 0.0},
                 {"intent": "ok", "review": "ok", "memory": "ok"})
        self.assertAlmostEqual(company_autonomy({"intent": 0.9, "review": 0.3, "memory": 0.0}, g)["value"], 0.4)

    def test_nothing_to_score(self):
        self.assertIsNone(company_autonomy({"intent": 0.5}, None))
        g = gate({"intent": 1.0}, {"intent": 0.0}, {"intent": "oracle only 0.9"})
        self.assertIsNone(company_autonomy({"intent": 0.5}, g))


if __name__ == "__main__":
    unittest.main()
