"""Run with: python3 -m unittest discover -s scripts -p 'test_*.py'."""
import unittest

from import_results import aggregate_usage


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


if __name__ == "__main__":
    unittest.main()
