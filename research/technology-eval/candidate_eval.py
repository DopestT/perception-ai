"""Offline comparison harness: candidate lexical retrieval methods on original judgments.

Run: python3 research/technology-eval/candidate_eval.py [--with-haystack]
This is NOT a real-web, semantic, BEIR, RTEB or production quality benchmark.
No network calls, model downloads, credentials or telemetry are used at runtime.
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
import re
import sqlite3
import statistics
import time
from typing import Callable

ROOT = Path(__file__).resolve().parent
DEFAULT_FIXTURE = ROOT / "fixtures.json"
TOKEN = re.compile(r"\w+", flags=re.UNICODE)


def tokens(value: str) -> list[str]:
    return TOKEN.findall(value.casefold())


def validate_fixture(data: dict) -> None:
    if data.get("license") != "original-synthetic" or data.get("schema") != 1:
        raise ValueError("Fixture is not the approved original synthetic schema")
    docs, queries = data.get("documents"), data.get("queries")
    if not isinstance(docs, list) or not isinstance(queries, list) or not docs or not queries:
        raise ValueError("Documents and queries must both be nonempty")
    ids = [d.get("id") for d in docs]
    if len(ids) != len(set(ids)) or not all(isinstance(i, str) and i for i in ids):
        raise ValueError("Document ids must be unique and nonblank")
    for d in docs:
        if d.get("license") != "original-synthetic" or d.get("provenance") != f"fixture:{d['id']}":
            raise PermissionError("Missing fixture provenance or unknown data rights")
        if not all(isinstance(d.get(k), str) and d[k] for k in ("title", "body")):
            raise ValueError("Every document needs original text")
    qids = []
    for q in queries:
        if not isinstance(q.get("id"), str) or not q["id"]:
            raise ValueError("Every query needs an id")
        qids.append(q["id"])
        if not isinstance(q.get("query"), str) or not tokens(q["query"]):
            raise ValueError("Every query needs search text")
        if q.get("group") not in ("lexical", "paraphrase"):
            raise ValueError("Every query needs a declared group")
        r = q.get("relevant")
        if not isinstance(r, list) or not r or len(r) != len(set(r)) or not set(r) <= set(ids):
            raise ValueError("Each judgment must refer to known unique documents")
    if len(qids) != len(set(qids)):
        raise ValueError("Duplicate queries are forbidden")


def lexical_ranker(docs: list[dict]) -> Callable[[str], list[str]]:
    doc_terms = {d["id"]: set(tokens(d["title"] + " " + d["body"])) for d in docs}

    def rank(query: str) -> list[str]:
        query_terms = set(tokens(query))
        ranked = sorted(
            ((len(query_terms & terms), id) for id, terms in doc_terms.items()),
            key=lambda pair: (-pair[0], pair[1]),
        )
        return [id for score, id in ranked if score > 0]
    return rank


def sqlite_fts_ranker(docs: list[dict]) -> tuple[Callable[[str], list[str]], sqlite3.Connection]:
    connection = sqlite3.connect(":memory:")
    try:
        connection.execute("CREATE VIRTUAL TABLE documents USING fts5(id UNINDEXED, body, tokenize='porter unicode61')")
    except sqlite3.OperationalError as exc:
        connection.close()
        raise RuntimeError("SQLite FTS5 is required; do not silently substitute another index") from exc
    connection.executemany(
        "INSERT INTO documents (id, body) VALUES (?, ?)",
        [(d["id"], d["title"] + " " + d["body"]) for d in docs],
    )

    def rank(query: str) -> list[str]:
        words = sorted(set(tokens(query)))
        # Quote every token, and use SQL parameters: user input never forms SQL.
        match = " OR ".join('"' + w.replace('"', '""') + '"' for w in words)
        rows = connection.execute(
            "SELECT id FROM documents WHERE documents MATCH ? ORDER BY bm25(documents), id",
            (match,),
        ).fetchall()
        return [row[0] for row in rows]
    return rank, connection


def haystack_ranker(docs: list[dict]) -> Callable[[str], list[str]]:
    from haystack import Document
    from haystack.document_stores.in_memory import InMemoryDocumentStore
    from haystack.components.retrievers.in_memory import InMemoryBM25Retriever
    store = InMemoryDocumentStore()
    store.write_documents([Document(id=d["id"], content=d["title"] + " " + d["body"]) for d in docs])
    retriever = InMemoryBM25Retriever(document_store=store)

    def rank(query: str) -> list[str]:
        result = retriever.run(query=query, top_k=len(docs))
        return [item.id for item in result["documents"]]
    return rank


def reciprocal_rank_fusion(first: list[str], second: list[str], k: int = 60) -> list[str]:
    scores: dict[str, float] = {}
    for ranked in (first, second):
        for position, identifier in enumerate(ranked, 1):
            scores[identifier] = scores.get(identifier, 0.0) + 1 / (k + position)
    return sorted(scores, key=lambda identifier: (-scores[identifier], identifier))


def metrics(ranked: list[str], relevant: list[str], k: int = 3) -> dict[str, float]:
    if len(ranked) != len(set(ranked)):
        raise ValueError("Duplicate ranks invalidate quality evaluation")
    if not relevant or len(relevant) != len(set(relevant)):
        raise ValueError("Relevance judgments must be nonempty and unique")
    truth = set(relevant)
    hits = [index for index, identifier in enumerate(ranked[:k]) if identifier in truth]
    dcg = sum(1 / math.log2(index + 2) for index in hits)
    ideal = sum(1 / math.log2(index + 2) for index in range(min(k, len(truth))))
    first = next((index for index, identifier in enumerate(ranked[:10]) if identifier in truth), None)
    return {
        "recall_at_3": len(set(ranked[:k]) & truth) / len(truth),
        "ndcg_at_3": dcg / ideal if ideal else 0.0,
        "mrr_at_10": 1 / (first + 1) if first is not None else 0.0,
        "success_at_1": float(bool(ranked) and ranked[0] in truth),
    }


def compare(corpus: dict, include_haystack: bool = False) -> dict:
    validate_fixture(corpus)
    docs = corpus["documents"]
    rankers: dict[str, Callable[[str], list[str]]] = {"token_overlap": lexical_ranker(docs)}
    fts_rank, db = sqlite_fts_ranker(docs)
    rankers["sqlite_fts5_bm25"] = fts_rank
    if include_haystack:
        rankers["haystack_bm25"] = haystack_ranker(docs)
    outputs: dict[str, dict] = {}
    try:
        for query in corpus["queries"]:
            q = query["query"]
            rankings = {name: rank(q) for name, rank in rankers.items()}
            rankings["rrf_overlap_fts5"] = reciprocal_rank_fusion(
                rankings["token_overlap"], rankings["sqlite_fts5_bm25"]
            )
            for method, ranked in rankings.items():
                if not set(ranked) <= {d["id"] for d in docs}:
                    raise ValueError("Retriever returned unknown document")
                item = outputs.setdefault(method, {"scores": [], "group_scores": {}, "failures": [], "queries": 0})
                score = metrics(ranked, query["relevant"])
                item["scores"].append(score)
                item["group_scores"].setdefault(query["group"], []).append(score)
                item["queries"] += 1
                if score["success_at_1"] == 0:
                    item["failures"].append({"query_id": query["id"], "expected": query["relevant"], "ranked_top_3": ranked[:3]})
        candidates: dict[str, dict] = {}
        for method, item in outputs.items():
            mean_score = lambda metric, scores: round(statistics.mean(s[metric] for s in scores), 4)
            candidates[method] = {
                "evaluated_queries": item["queries"],
                "overall": {metric: mean_score(metric, item["scores"]) for metric in item["scores"][0]},
                "by_group": {
                    group: {metric: mean_score(metric, samples) for metric in samples[0]}
                    for group, samples in item["group_scores"].items()
                },
                "missed_top_result": item["failures"],
            }
        return {
            "fixture": corpus["dataset"], "fixture_license": corpus["license"],
            "documents": len(docs), "queries": len(corpus["queries"]),
            "candidates": candidates,
            "comparison_scope": "synthetic lexical and paraphrase prompts",
            "provider_requests": 0, "production_ready": False,
            "official_benchmark": False, "chosen_for_production": None,
        }
    finally:
        db.close()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--with-haystack", action="store_true")
    parser.add_argument("--fixture", type=Path, default=DEFAULT_FIXTURE)
    args = parser.parse_args()
    data = json.loads(args.fixture.read_text(encoding="utf-8"))
    result = compare(data, include_haystack=args.with_haystack)
    print(json.dumps(result, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
