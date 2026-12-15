"""Original-synthetic, whole-path Perception stack acceptance.

This is a deliberately small research pipeline:
Docling Markdown parsing -> Haystack BM25 -> BEIR scoring ->
conservative evidence-verdict contract -> disabled-export Langfuse SDK.
No AVeriTeC data or licensing-restricted benchmark is downloaded.
No Brave/API model call, remote telemetry, production data or user information.
"""
from __future__ import annotations

import json
import os

from stack_bundle import Evidence, claim_verdict, DOCS, assert_installed


def main() -> int:
    os.environ["HAYSTACK_TELEMETRY_ENABLED"] = "false"
    os.environ["LANGFUSE_TRACING_ENABLED"] = "false"
    os.environ["HF_HUB_OFFLINE"] = "1"
    os.environ["TRANSFORMERS_OFFLINE"] = "1"
    versions = {name: assert_installed(name) for name in
                ("haystack", "docling", "beir", "langfuse")}

    # 1. Parse only original Markdown text. The source is not a third-party file.
    from docling.document_converter import DocumentConverter
    from docling.datamodel.base_models import InputFormat

    raw = "# Test evidence\n\n" + DOCS[1][1]
    parsed = DocumentConverter(allowed_formats=[InputFormat.MD]).convert_string(
        raw, format=InputFormat.MD, name="original-fixture")
    converted_text = parsed.document.export_to_markdown()
    assert DOCS[1][1] in converted_text, "Docling changed or dropped the evidence text"

    # 2. Index and retrieve the parsed evidence with the actual Haystack engine.
    from haystack import Document
    from haystack.document_stores.in_memory import InMemoryDocumentStore
    from haystack.components.retrievers.in_memory import InMemoryBM25Retriever
    store = InMemoryDocumentStore()
    store.write_documents([
        Document(id="rail", content=converted_text),
        Document(id="orchard", content=DOCS[0][1]),
        Document(id="ocean", content=DOCS[2][1]),
    ])
    items = InMemoryBM25Retriever(document_store=store).run(
        query="railway train station timetable", top_k=3)["documents"]
    assert items and items[0].id == "rail"
    # The rank scores are produced by retrieval, not fabricated answer relevance.
    ranked_scores = {d.id: float(d.score or 0.0) for d in items}

    # 3. Compare actual rank scores with the original synthetic relevance judgment
    # via real BEIR evaluation; not an official or rights-cleared BEIR corpus.
    from beir.retrieval.evaluation import EvaluateRetrieval
    ndcg, _, recall, _ = EvaluateRetrieval.evaluate(
        {"q_rail": {"rail": 1}}, {"q_rail": ranked_scores}, [1, 3])
    assert ndcg["NDCG@1"] >= 0.999
    assert recall["Recall@1"] >= 0.999

    # 4. AVeriTeC-shaped conservative verdict contract: the verified label is only
    # about the *synthetic fixture*. Require explicitly original provenance.
    verdict = claim_verdict(DOCS[1][1], [
        Evidence("rail", DOCS[1][1], "fixture:rail")
    ])
    assert verdict["verdict"] == "supported_by_fixture_only"
    assert verdict["evidence_ids"] == ["rail"]
    assert verdict["fact_check_validated"] is False

    # 5. Resolve the real Langfuse SDK, but do not construct a client, emit a
    # trace or connect to any server. Only a local redacted receipt is produced.
    from langfuse import Langfuse
    assert callable(Langfuse)
    receipt = {
        "components": versions,
        "stages": ["docling_parse", "haystack_bm25", "beir_score",
                   "original_claim_contract", "langfuse_sdk_import_no_export"],
        "top_doc": items[0].id,
        "ndcg_at_1": ndcg["NDCG@1"],
        "recall_at_1": recall["Recall@1"],
        "claim_label": verdict["verdict"],
        "source_license": "original-synthetic",
        "averitec_dataset_used": False,
        "beir_official_dataset_used": False,
        "langfuse_remote_trace_exported": False,
        "brave_queries": 0,
        "production_ready": False,
        "scope": "isolated-synthetic-stack",
    }
    print(json.dumps(receipt, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
