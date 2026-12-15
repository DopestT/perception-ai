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
