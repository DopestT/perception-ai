"""Regressions for Perception's offline technology selection contract."""
from __future__ import annotations
import json
from pathlib import Path
import unittest

from candidate_eval import (
    compare, lexical_ranker, metrics, reciprocal_rank_fusion,
    sqlite_fts_ranker, validate_fixture,
)

DATA = json.loads((Path(__file__).resolve().parent / "fixtures.json").read_text())


class CandidateSelectionTests(unittest.TestCase):
    def test_frozen_fixture_is_original_and_judged(self):
        validate_fixture(DATA)
        self.assertEqual(len(DATA["queries"]), 29)
        self.assertEqual(len(DATA["documents"]), 14)

    def test_missing_or_unlicensed_provenance_fails(self):
        clone = json.loads(json.dumps(DATA))
        clone["documents"][0]["license"] = "unknown"
        with self.assertRaises(PermissionError):
            validate_fixture(clone)

    def test_missing_relevance_document_fails(self):
        clone = json.loads(json.dumps(DATA))
        clone["queries"][0]["relevant"] = ["invented-document"]
        with self.assertRaises(ValueError):
            validate_fixture(clone)

    def test_duplicates_fail_in_predictions(self):
        with self.assertRaises(ValueError):
            metrics(["d01", "d01"], ["d01"])

    def test_lexical_ranking_is_deterministic(self):
        ranker = lexical_ranker(DATA["documents"])
        first = ranker("brave search redistribution")
        self.assertEqual(first, ranker("brave search redistribution"))
        self.assertEqual(len(first), len(set(first)))

    def test_sqlite_fts5_returns_valid_document_ids(self):
        ranker, conn = sqlite_fts_ranker(DATA["documents"])
        try:
            result = ranker("railway OR station")
            self.assertTrue(set(result) <= {d["id"] for d in DATA["documents"]})
        finally:
            conn.close()

    def test_rrf_has_unique_union(self):
        result = reciprocal_rank_fusion(["d01", "d02"], ["d02", "d03"])
        self.assertEqual(set(result), {"d01", "d02", "d03"})
        self.assertEqual(len(result), 3)

    def test_metrics_use_judgments_not_answer_text(self):
        self.assertEqual(metrics(["d02", "d01"], ["d01"])["success_at_1"], 0.0)
        self.assertEqual(metrics(["d01", "d02"], ["d01"])["success_at_1"], 1.0)
        self.assertEqual(metrics(["d03"], ["d01"])["recall_at_3"], 0.0)

    def test_report_has_no_production_winner_or_provider_calls(self):
        report = compare(DATA)
        self.assertEqual(report["queries"], 29)
        self.assertEqual(report["documents"], 14)
        self.assertEqual(report["provider_requests"], 0)
        self.assertIsNone(report["chosen_for_production"])
        self.assertFalse(report["production_ready"])
        self.assertFalse(report["official_benchmark"])
        self.assertEqual(
            set(report["candidates"]),
            {"token_overlap", "sqlite_fts5_bm25", "rrf_overlap_fts5"},
        )
        for candidate in report["candidates"].values():
            self.assertEqual(candidate["evaluated_queries"], 29)
            for number in candidate["overall"].values():
                self.assertGreaterEqual(number, 0)
                self.assertLessEqual(number, 1)


if __name__ == "__main__":
    unittest.main()
