"""Perception five-component research stack, offline preflight.
No downloads, provider calls, tracing exports, or production integrations.
Run: python3.12 research/perception-stack/preflight.py
Optional installed-package smoke: python3.12 research/perception-stack/preflight.py --haystack-smoke
"""
import argparse
import importlib.metadata
import json
import math
import sys
import unittest

STACK = {
    "haystack": {"repo": "https://github.com/deepset-ai/haystack", "package": "haystack-ai", "role": "retrieval"},
    "averitec": {"repo": "https://github.com/MichSchli/AVeriTeC", "package": None, "role": "claim evaluation; rights review required"},
    "docling": {"repo": "https://github.com/docling-project/docling", "package": "docling", "role": "document parsing"},
    "beir": {"repo": "https://github.com/beir-cellar/beir", "package": "beir", "role": "retrieval benchmark; dataset-specific rights review"},
    "langfuse": {"repo": "https://github.com/langfuse/langfuse", "package": "langfuse", "role": "observability; export disabled"},
}

def inventory():
    result = {}
    for name, component in STACK.items():
        package = component["package"]
        version = None
        if package:
            try:
                version = importlib.metadata.version(package)
            except importlib.metadata.PackageNotFoundError:
                pass
        result[name] = {**component, "installed_version": version,
                        "status": "installed_not_validated" if version else
                        ("not_installed" if package else "dataset_not_acquired")}
    return result

def retrieval_metrics(ranked_ids, relevant_ids, k=3):
    """Binary recall and nDCG on a tiny synthetic fixture, not an official BEIR run."""
    if k < 1 or not relevant_ids or len(set(ranked_ids)) != len(ranked_ids):
        raise ValueError("Invalid evaluation input")
    relevant = set(relevant_ids)
    top = ranked_ids[:k]
    dcg = sum(1 / math.log2(i + 2) for i, doc in enumerate(top) if doc in relevant)
    ideal = sum(1 / math.log2(i + 2) for i in range(min(k, len(relevant))))
    return {"recall_at_k": len(set(top) & relevant) / len(relevant), "ndcg_at_k": dcg / ideal}

class ContractTests(unittest.TestCase):
    def test_perfect(self):
        self.assertEqual(retrieval_metrics(["a", "b"], ["a", "b"]), {"recall_at_k": 1.0, "ndcg_at_k": 1.0})
    def test_miss(self):
        self.assertEqual(retrieval_metrics(["b"], ["a"]), {"recall_at_k": 0.0, "ndcg_at_k": 0.0})
    def test_rank_sensitive(self):
        self.assertLess(retrieval_metrics(["b", "a"], ["a"])["ndcg_at_k"], 1.0)
    def test_duplicate_rejected(self):
        with self.assertRaises(ValueError):
            retrieval_metrics(["a", "a"], ["a"])

def haystack_smoke():
    from haystack import Document
    from haystack.document_stores.in_memory import InMemoryDocumentStore
    from haystack.components.retrievers.in_memory import InMemoryBM25Retriever
    store = InMemoryDocumentStore()
    store.write_documents([
        Document(id="orchard", content="Apple orchard trees fruit harvest"),
        Document(id="rail", content="Railway train station passenger timetable"),
        Document(id="ocean", content="Ocean tides waves coastal marine waters"),
    ])
    retrieved = InMemoryBM25Retriever(document_store=store).run(query="railway train timetable", top_k=3)["documents"]
    ids = [doc.id for doc in retrieved]
    metrics = retrieval_metrics(ids, ["rail"])
    if not ids or ids[0] != "rail":
        raise RuntimeError("Synthetic retrieval acceptance failed")
    return {"ranked_ids": ids, "metrics": metrics, "scope": "synthetic Haystack smoke only"}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--haystack-smoke", action="store_true")
    args = parser.parse_args()
    results = unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(ContractTests))
    if not results.wasSuccessful():
        return 1
    report = {"python": sys.version.split()[0], "inventory": inventory(), "contract_tests": results.testsRun,
              "external_integrations_validated": [], "production_ready": False, "trace_export": False}
    if args.haystack_smoke:
        report["haystack_smoke"] = haystack_smoke()
        report["external_integrations_validated"] = ["haystack_synthetic_retrieval"]
    print(json.dumps(report, indent=2))
    return 0

if __name__ == "__main__":
    sys.exit(main())
