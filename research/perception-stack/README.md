# Perception five-component research stack

Isolated evaluation lab; does not change the application, database, search provider or deployment. No autonomous code changes or remote telemetry. Use Python 3.12 in a dedicated environment. The preflight uses only the standard library.

```sh
python3.12 research/perception-stack/preflight.py
```

## Integration order and acceptance

| Component | Upstream | Acceptance gate |
|---|---|---|
| Haystack | https://github.com/deepset-ai/haystack | Installed in an isolated environment; run `preflight.py --haystack-smoke` and verify relevant synthetic document ranks first. |
| AVeriTeC | https://github.com/MichSchli/AVeriTeC | Confirm dataset/code rights before acquisition; use an approved fixed evaluation split, score factual verdicts and evidence separately, no reuse for training. |
| Docling | https://github.com/docling-project/docling | Parse a local synthetic Markdown document and later a licensed sample PDF; verify text/table fidelity and source provenance. No remote document fetch or implicit model downloads. |
| BEIR | https://github.com/beir-cellar/beir | Select a small rights-cleared dataset, pin version and checksum, compare recall and nDCG against frozen baseline. Synthetic metrics in preflight are not official BEIR results. |
| Langfuse | https://github.com/langfuse/langfuse | First verify redacted synthetic spans with an isolated self-hosted instance; no cloud export or production traces. Review telemetry, storage and deployment requirements before enabling. |

## Resource and isolation gates

Before dependency installation, inspect existing machine-wide job reservations and actual disk/memory; choose compatible pinned releases, resolve dependency conflicts and audit packages. Install separately rather than forcing all heavy ML dependencies into one environment. Keep AVeriTeC and BEIR datasets outside Git; no unapproved data, API requests, provider keys, background services or deployment. Record experiment versions and independent held-out evaluation. Production controls and acceptance criteria are external to experimental code.

## First checkpoint

Run preflight, record inventory and four synthetic metric tests. The optional Haystack smoke requires its installed dependency. Other integrations remain pending. Reference docs: https://docs.haystack.deepset.ai/docs/inmemorydocumentstore and https://docling-project.github.io/docling/reference/document_converter/. Rollback: abandon this isolated branch; no main changes.

## Development bundle — installed components are isolated

A five-role research stack is now packaged in this review branch. It is deliberately **not one unbounded production runtime**: four open-source Python packages have separate pinned profiles so heavy ML dependencies cannot alter Perception's React/Supabase deployment, and the AVeriTeC-shaped claim contract uses only original synthetic evidence without downloading its CC BY-NC-4.0 dataset.

| Role | Profile / implementation | Concrete acceptance |
|---|---|---|
| Retrieval: Haystack | `profiles/haystack.txt` = `haystack-ai==3.6.0` | Original three-document BM25 ranking, expected `rail` first. |
| Claim/evidence checks: AVeriTeC-shaped interface | `stack_bundle.py --component claims` (no external package or dataset) | Five original evidence fixtures: supported, refuted, conflicting, unknown, disallowed provenance. Not true AVeriTeC evaluation or verified factual truth. |
| Document conversion: Docling | `profiles/docling.txt` = `docling==2.159.0` | Original local Markdown heading and body text survive conversion; **PDF and OCR not yet certified**. |
| Retrieval scoring: BEIR | `profiles/beir.txt` = `beir==2.2.0` | Run official `EvaluateRetrieval.evaluate` over tiny **original synthetic** query/qrels; no BEIR benchmark dataset. |
| Observability interface: Langfuse | `profiles/langfuse.txt` = `langfuse==5.3.0` | SDK loads with tracing/export disabled. No server, credentials or production telemetry. |

One entry point for developers with enough disk and **explicitly isolated** Python 3.12 virtual environments:

```sh
python3.12 research/perception-stack/stackctl.py --inventory
python3.12 research/perception-stack/stackctl.py --setup haystack
python3.12 research/perception-stack/stackctl.py --run haystack
# Only on a machine with >=10 GiB free and available memory:
python3.12 research/perception-stack/stackctl.py --setup all
python3.12 research/perception-stack/stackctl.py --run all
```

`--setup` refuses local installation with under 10 GiB available, does not delete other files, and uses separate environments. Avoid `--setup all` on the shared owner's Mac until resource admission is satisfied. Four separate GitHub Actions matrix jobs validate the individual profiles without altering the Mac. Each CI install contacts the package registry only; runtime tests use original fixtures with offline model flags and no Brave/provider keys. Profile pins are *top-level package pins*, **not a fully hashed transitive dependency lock**. Review exact dependency resolution, vulnerabilities and runtime costs before shipping.

The only publication target is a **draft PR**. Do not merge, install server services, enable exports, change Supabase permissions, or deploy until independently validated and separately authorized. The CI checks are exploratory evidence, not source truth, user-facing search functionality, or a production AI stack.
