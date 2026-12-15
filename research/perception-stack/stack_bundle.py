"""Perception modular stack validation, using original synthetic evidence only.

No provider calls, benchmark dataset downloads, remote tracing, or production writes.
Run each component in an *isolated* Python 3.12 environment from profiles/*.txt.
The AVeriTeC-shaped fixture does not incorporate any AVeriTeC data or code.
"""
from __future__ import annotations

import argparse
import importlib.metadata
import json
import os
from dataclasses import dataclass
from typing import Any

PROFILES = {
    "haystack": ("haystack-ai", "3.6.0"),
    "docling": ("docling", "2.159.0"),
    "beir": ("beir", "2.2.0"),
    "langfuse": ("langfuse", "5.3.0"),
}
DOCS = (
    ("orchard", "Apple orchard trees fruit harvest"),
    ("rail", "Railway train station passenger timetable"),
    ("ocean", "Ocean tides waves coastal marine waters"),
)


@dataclass(frozen=True)
class Evidence:
    identifier: str
    text: str
    provenance: str
    license: str = "original-synthetic"


def require_synthetic_only(items: list[Evidence]) -> None:
    if not items:
        raise ValueError("Evidence is missing")
    ids = set()
    for evidence in items:
        if not evidence.identifier or evidence.identifier in ids:
            raise ValueError("Every evidence item needs a unique identifier")
        if evidence.license != "original-synthetic" or not evidence.provenance.startswith("fixture:"):
            raise PermissionError("Unapproved or untraceable evidence must not enter this bench")
        ids.add(evidence.identifier)


def claim_verdict(claim: str, items: list[Evidence]) -> dict[str, Any]:
    """Conservative *fixture label*, not internet fact verification."""
    require_synthetic_only(items)
    relevant = [e for e in items if e.text.casefold() == claim.casefold()]
    counter = [e for e in items if e.text.casefold() == ("not " + claim).casefold()]
    # Contradictory fixture evidence cannot be collapsed into a certainty.
    if relevant and counter:
        verdict = "conflicting_fixture_evidence"
    elif relevant:
        verdict = "supported_by_fixture_only"
    elif counter:
        verdict = "refuted_by_fixture_only"
    else:
        verdict = "unknown"
    return {"verdict": verdict, "evidence_ids": [e.identifier for e in relevant + counter],
            "source": "original-synthetic", "fact_check_validated": False}


def smoke_claims() -> dict[str, Any]:
    items = [
        Evidence("s1", "The test railway includes a station", "fixture:rail"),
        Evidence("s2", "not The test railway includes a station", "fixture:counter"),
    ]
    assert claim_verdict("The test railway includes a station", [items[0]])["verdict"] == "supported_by_fixture_only"
    assert claim_verdict("The test railway includes a station", [items[1]])["verdict"] == "refuted_by_fixture_only"
    assert claim_verdict("The test railway includes a station", items)["verdict"] == "conflicting_fixture_evidence"
    assert claim_verdict("This claim has no evidence", items)["verdict"] == "unknown"
    try:
        require_synthetic_only([Evidence("blocked", "X", "remote", "unknown")])
    except PermissionError:
        pass
    else:
        raise AssertionError("Unknown dataset rights not blocked")
    return {"component": "original-claim-contract", "cases": 5,
            "dataset": "original-synthetic", "averitec_dataset_used": False,
            "real_fact_verification": False}


def assert_installed(name: str) -> str:
    package, expected = PROFILES[name]
    actual = importlib.metadata.version(package)
    if actual != expected:
        raise AssertionError(f"{package} expected {expected}, installed {actual}")
    return actual


def smoke_haystack() -> dict[str, Any]:
    version = assert_installed("haystack")
    from haystack import Document
    from haystack.document_stores.in_memory import InMemoryDocumentStore
    from haystack.components.retrievers.in_memory import InMemoryBM25Retriever

    store = InMemoryDocumentStore()
    store.write_documents([Document(id=identifier, content=text) for identifier, text in DOCS])
    ranked = InMemoryBM25Retriever(document_store=store).run(
        query="railway train timetable", top_k=3)["documents"]
    ids = [d.id for d in ranked]
    if not ids or ids[0] != "rail":
        raise AssertionError(f"Expected railway document first; got {ids}")
    return {"component": "haystack", "version": version, "top_document": ids[0],
            "corpus": "original-synthetic", "provider_calls": False}


def smoke_docling() -> dict[str, Any]:
    version = assert_installed("docling")
    from docling.document_converter import DocumentConverter
    from docling.datamodel.base_models import InputFormat

    converter = DocumentConverter(allowed_formats=[InputFormat.MD])
    text = "# Original Fixture\n\nRailway train station passenger timetable."
    result = converter.convert_string(text, format=InputFormat.MD, name="perception-fixture")
    rendered = result.document.export_to_markdown()
    if "Original Fixture" not in rendered or "Railway train station" not in rendered:
        raise AssertionError("Docling discarded source text or heading")
    return {"component": "docling", "version": version,
            "source": "synthetic-Markdown", "text_preserved": True,
            "pdf_parsing_validated": False, "remote_documents": False}


def smoke_beir() -> dict[str, Any]:
    version = assert_installed("beir")
    from beir.retrieval.evaluation import EvaluateRetrieval

    qrels = {"q_rail": {"rail": 1}, "q_ocean": {"ocean": 1}}
    scores = {
        "q_rail": {"rail": 3.0, "ocean": 0.1, "orchard": 0.05},
        "q_ocean": {"ocean": 3.0, "rail": 0.1, "orchard": 0.05},
    }
    ndcg, _map, recall, precision = EvaluateRetrieval.evaluate(qrels, scores, [1, 3])
    if abs(ndcg["NDCG@1"] - 1.0) > 1e-9 or abs(recall["Recall@1"] - 1.0) > 1e-9:
        raise AssertionError(f"BEIR synthetic evaluation unexpectedly failed: {ndcg} {recall}")
    return {"component": "beir", "version": version, "ndcg_at_1": ndcg["NDCG@1"],
            "recall_at_1": recall["Recall@1"], "dataset": "original-synthetic",
            "official_beir_dataset_used": False}


def smoke_langfuse() -> dict[str, Any]:
    version = assert_installed("langfuse")
    # An SDK import is not a running Langfuse server or a tracing integration.
    # No client constructed, credentials accepted, spans emitted, or network calls made.
    os.environ["LANGFUSE_TRACING_ENABLED"] = "false"
    from langfuse import Langfuse
    if not callable(Langfuse):
        raise AssertionError("Langfuse SDK import did not expose its client")
    return {"component": "langfuse", "version": version, "sdk_imported": True,
            "tracing_enabled": False, "remote_export": False,
            "server_connected": False}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--component", required=True,
                        choices=("claims", "haystack", "docling", "beir", "langfuse"))
    args = parser.parse_args()
    runner = {
        "claims": smoke_claims, "haystack": smoke_haystack,
        "docling": smoke_docling, "beir": smoke_beir, "langfuse": smoke_langfuse,
    }[args.component]
    report = runner()
    report.update({"project": "perception", "scope": "isolated-development",
                   "production_ready": False, "brave_calls": False})
    print(json.dumps(report, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
