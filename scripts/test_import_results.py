"""Run with: python3 -m unittest discover -s scripts -p 'test_*.py'."""
import unittest

from import_results import aggregate_companies, aggregate_usage


class UsageAggregationTests(unittest.TestCase):
    def test_totals_include_recorded_zero_cost(self):
        runs = [
            {"usage": {"factory_seconds": 10.2, "total_tokens": 100, "cost_usd": 0}},
            {"usage": {"factory_seconds": 20.4, "total_tokens": 200, "cost_usd": 0.5}},
        ]
        self.assertEqual(aggregate_usage(runs), {
            "factorySeconds": 30.6, "totalTokens": 300, "costUsd": 0.5,
        })

    def test_partial_coverage_is_not_reported_as_a_complete_total(self):
        runs = [
            {"usage": {"factory_seconds": 10, "total_tokens": 100, "cost_usd": 1}},
            {"usage": {"factory_seconds": 20}},
        ]
        self.assertEqual(aggregate_usage(runs), {"factorySeconds": 30})

    def test_invalid_values_are_not_imported(self):
        for value in (None, -1, float("nan"), float("inf"), True, "1"):
            with self.subTest(value=value):
                self.assertEqual(aggregate_usage([{"usage": {"cost_usd": value}}]), {})

    def test_missing_usage_does_not_become_zero(self):
        self.assertEqual(aggregate_usage([{}]), {})
        self.assertEqual(aggregate_usage([]), {})

    def test_companies_pool_seeds_without_mixing_scenarios(self):
        runs = [
            {"scenario": "browse-b", "metrics": {"TA": 2, "TR": 3}, "usage": {"factory_seconds": 10, "cost_usd": 0}},
            {"scenario": "browse-a", "metrics": {"TA": 1, "FA": 4}, "usage": {"factory_seconds": 20}},
            {"scenario": "browse-b", "metrics": {"TA": 3, "FR": 2}, "usage": {"factory_seconds": 30, "cost_usd": 2}},
        ]
        companies = aggregate_companies(runs)
        self.assertEqual([company["id"] for company in companies], ["browse-a", "browse-b"])
        self.assertEqual(companies[0]["counts"], {"ta": 1, "fa": 4, "fr": 0, "tr": 0})
        self.assertNotIn("costUsd", companies[0]["usage"])
        self.assertEqual(companies[1], {
            "id": "browse-b", "runs": 2,
            "counts": {"ta": 5, "fa": 0, "fr": 2, "tr": 3},
            "usage": {"factorySeconds": 40, "costUsd": 2},
        })


if __name__ == "__main__":
    unittest.main()
