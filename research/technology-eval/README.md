# PERCEPTION — Best-available-technology selection, independent evidence

**Reviewed:** December 15, 2026. **Decision status:** evaluation underway; no provider or framework has been selected for production by this document.

This work is deliberately separate from [five-component integration draft PR #134](https://github.com/DopestT/perception-ai/pull/134), the Brave guest-search contract, and production. It investigates **quality, privacy, licenses, latency and realistic usefulness**, not which repository has the newest version or the most stars.

## Immediate evidence-backed shortlist

| Capability | Current baseline | Challengers or supplements | Specific test before any switch | Rights and operations gate |
| --- | --- | --- | --- | --- |
| Retrieval and ranking | Haystack 3.6 with BM25 | SQLite FTS5 (lightweight lexical baseline); actual hybrid keyword+dense+reranking via Haystack adapters, OpenSearch or Qdrant | Same rights-cleared held-out queries; top-1 usefulness, nDCG@10, Recall@10, paraphrase/long-tail performance, p95 latency, index size and cost | Embedding/reranking model weights and index data rights reviewed; no paid provider calls without zero-overage hard limit |
| PDF and document understanding | Docling 2.159 | Microsoft MarkItDown (lightweight), Marker, MinerU | Original/authorized PDFs: reading order, tables, headings, figures, OCR, evidence lineage, CPU/GPU memory and p95 time | MarkItDown MIT; Marker model weights have commercial thresholds; MinerU uses a conditional custom license; **no model downloads until approved** |
| Evidence verification | Original, conservative fixture-verdict contract; AVeriTeC is *not* integrated as a production verifier | A claim→evidence→contradiction pipeline, evaluated using FACTS Grounding/Search-style methodology; independent human adjudication | Citation support per assertion, false-support rate, conflict/unknown abstention, freshness, correction trace | AVeriTeC data CC BY-NC 4.0: not acquired for commercial use; private FACTS sets are not available for unapproved repurposing |
| Retrieval quality benchmark | Original synthetic metric tests + BEIR evaluation API | MTEB/RTEB families + a PERCEPTION-specific frozen, licensed real-world holdout | Held-out leakage checks, language/domain slices, versioned scoring, bootstrap confidence intervals | Every dataset independently licensed; synthetic scores are never official BEIR/MTEB/RTEB results |
| Tracing and observability | Langfuse SDK import test, export disabled; no live server | Vendor-neutral OpenTelemetry/OpenInference spans; compare Langfuse, Opik, Phoenix | Trace schema, redaction, local-only tests, collector failure, overhead, retention controls | Langfuse open-core MIT/enterprise folders; Opik Apache-2.0; Phoenix server Elastic License 2.0, not Apache-2.0. No production tracing/PII until approved |

Sources and provenance, checked December 15:
- [Haystack hybrid retrieval tutorial](https://haystack.deepset.ai/tutorials/33_hybrid_retrieval); [Haystack retriever components](https://docs.haystack.deepset.ai/docs/retrievers).
- [Microsoft MarkItDown MIT license](https://github.com/microsoft/markitdown/blob/main/LICENSE); [Docling code and documentation](https://github.com/docling-project/docling); [Marker current model licensing](https://github.com/VikParuchuri/marker); [MinerU conditional license](https://github.com/opendatalab/MinerU).
- [Google DeepMind FACTS suite](https://deepmind.google/blog/facts-benchmark-suite-systematically-evaluating-the-factuality-of-large-language-models/), [MTEB/RTEB benchmark inventory](https://docs.mteb.org/overview/available_benchmarks/).
- [OpenInference instrumentation contract](https://github.com/Arize-ai/openinference); [Langfuse license](https://github.com/langfuse/langfuse/blob/main/LICENSE); [Opik Apache-2.0](https://github.com/comet-ml/opik/blob/main/LICENSE); [Phoenix Elastic License 2.0](https://github.com/Arize-ai/phoenix/blob/main/docs/phoenix/self-hosting/license.mdx).

These are *candidate capabilities*, not verified head-to-head winners. The quality of a stack depends on the queries, models, index, license, evaluation rigor and hardware.

## Actual head-to-head evaluation: stage 1, no dependencies or provider spend

- `fixtures.json` freezes **14 original synthetic documents**, **29 original judgment queries**, and lexical/paraphrase slices. Every document has an original-synthetic provenance. All judgments are inspectable.
- `candidate_eval.py` reports **top-1 success**, **Recall@3**, **nDCG@3**, and **MRR@10** using identical queries, relevance judgments and documents.
- Candidates measured are `token_overlap` (basic baseline), `sqlite_fts5_bm25` (real SQLite FTS index), `rrf_overlap_fts5` (reciprocal rank fusion of two *lexical* methods, **not semantic hybrid retrieval**), and optional installed `haystack_bm25`. Query parsing uses parameterized SQLite FTS5 with sanitized tokens; no source or API request occurs.
- `test_candidate_eval.py` rejects unlicensed fixture content, missing/duplicate judgments, duplicate retrieval rankings, invented document IDs and any implied production winner.
- `.github/workflows/perception-tech-selection.yml` independently reruns the stdlib candidate report and the same corpus through actual pinned Haystack 3.6.0 in a separate isolated CI runner.
- A synthetic top-1 or nDCG difference is a **developer signal only**, never a claim of search quality on the public web. Perfect synthetic numbers do not prove superiority. We do not record a winner automatically.

Run locally (Python 3.12, no third-party dependency except for the optional Haystack comparison):

```sh
python3 -m unittest discover -s research/technology-eval -p 'test_*.py' -v
python3 research/technology-eval/candidate_eval.py
# Only in a disposable isolated virtualenv that already has haystack-ai==3.6.0:
python3 research/technology-eval/candidate_eval.py --with-haystack
```

## Required decision gates for real production selection

1. **Rights** — get positive rights clearance for every corpus, model weight, provider and commercial usage; never substitute unauthorized AVeriTeC, web-snippet retention or private RTEB/FACTS subsets.
2. **Frozen relevance set** — create an independent, rights-cleared, human-reviewed holdout of at least 100 varied intents (navigational, factual, ambiguous, news, multi-hop, multilingual, malformed); label multiple valid results, add adversarial/out-of-domain cases and disclose reviewer disagreements.
3. **Comparable head-to-head** — all candidates index exactly the same content, use same hardware and query budgets, and report per-group nDCG@10 / Recall@10 / p95 first-use latency / memory / cost. Evaluate actual learned dense embedding and reranker systems separately, *not* just a lexical RRF.
4. **Promotion threshold** — proposed minimum: at least +0.05 absolute nDCG@10 over the eligible baseline, no critical group falling more than 0.02, and no worse p95 latency without an accepted measured tradeoff. Human relevance and confidence intervals override tiny-fixture gains. These are **proposed gates**, not achieved data.
5. **Safe tracing and source grounding** — enforce zero prompt/secret leakage; source→claim receipts and correct abstentions on unknown/conflicting evidence. Observe real end-to-end guest searches only after Brave redistribution/AI rights, zero-overage ceiling and production approval gates are verified.
6. **Review before shipping** — PR review, full regression, install/reproducibility, hardware admission, rollback and separate owner approval for production deployment, permissions, external storage, paid services or publication.

**Current impact:** evaluation workflow and original offline fixtures only; no application/backend wiring, external provider calls, production settings, package/model installations on the owner's Mac, customer data usage or public release.
