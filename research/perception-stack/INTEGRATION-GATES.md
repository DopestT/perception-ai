# Integration gates — 2026-12-14 ET

## Haystack first integration candidate

- Candidate: `haystack-ai==3.6.0` (stable release December 10, 2026; not installed or compatibility-tested).
- Python 3.12 is supported by the published release metadata: https://pypi.org/project/haystack-ai/3.6.0/ .
- Published wheel SHA-256: `a560eaf688ca17a84fe1a987c44f002c92cd87267176c6dacbf0f93ae680279f`. This identifies the upstream wheel only, not a complete dependency lock or a security audit.
- Apache-2.0: https://github.com/deepset-ai/haystack/blob/main/LICENSE .
- Before installation: resolve and audit transitive dependencies, check active machine resource reservations and free disk; use a dedicated environment. Test the existing optional synthetic BM25 smoke with network/provider calls disabled. No production wiring until independent acceptance.

## Remaining integration gates

- AVeriTeC: upstream README explicitly states CC BY-NC 4.0: https://github.com/MichSchli/AVeriTeC#license . Do not acquire or use its materials for commercial development without separate rights or an independently rights-cleared alternative; use original synthetic claim fixtures meanwhile.
- Docling: MIT codebase, https://github.com/docling-project/docling ; model weights and input document rights require separate checks. Test local document parsing without implicit model downloads.
- BEIR: upstream warns datasets have separate rights, https://github.com/beir-cellar/beir . Select and document an approved dataset before downloading. Do not equate synthetic retrieval metrics with BEIR results.
- Langfuse: core self-hosted features, https://github.com/langfuse/langfuse ; review edition restrictions and disable usage telemetry/export before using synthetic traces. Do not send production or personal data.

## Verified checkpoint

2026-12-14 ET: Mac Python 3.12.5, 7.0 GiB available storage, 8 GiB RAM, 30% memory free reported. Existing preflight at commit `8b88d68c329ec66e22269633c7f54b7790c696dc` reran 4/4 synthetic metric tests. Four upstream Python packages absent in the interpreter; AVeriTeC dataset not acquired. No package installs, provider calls, production changes or data acquisition. Defer heavy installs under shared machine resource policy. Existing benchmark is not an intelligence accuracy improvement. Next gate: isolated compatible Haystack install and successful synthetic retrieval after resource admission.
