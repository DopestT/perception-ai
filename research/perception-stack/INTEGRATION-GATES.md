# Integration gates — 2026-12-14 ET

## Haystack first integration candidate

- Candidate: `haystack-ai==3.6.0` (stable release December 10, 2026). **Now installed and tested on a fresh, isolated GitHub CI runner only**; not installed on the owner's Mac or wired into production.
- Python 3.12 is supported by the published release metadata: https://pypi.org/project/haystack-ai/3.6.0/ .
- Published wheel SHA-256: `a560eaf688ca17a84fe1a987c44f002c92cd87267176c6dacbf0f93ae680279f`. This identifies the upstream wheel only, not a complete dependency lock or a security audit.
- Apache-2.0: https://github.com/deepset-ai/haystack/blob/main/LICENSE .
- GitHub runner installed `haystack-ai==3.6.0` in an isolated Python 3.12 environment, `pip check` passed, with Haystack telemetry disabled. The existing optional real BM25 smoke ranked `rail` first from an original three-document synthetic corpus; recall@3=1.0 and nDCG@3=1.0. [Benchmark run #2](https://github.com/DopestT/perception-ai/actions/runs/49458918186) passed the baseline and actual Haystack smoke jobs on December 15, 2026 UTC. This does not audit all transitive dependencies, certify that no networking occurred at the OS level, or prove live web ranking quality. Local resource admission and a reproducible dependency lock remain gates before any Mac install. No production wiring until independent acceptance.

## Remaining integration gates

- AVeriTeC: upstream README explicitly states CC BY-NC 4.0: https://github.com/MichSchli/AVeriTeC#license . Do not acquire or use its materials for commercial development without separate rights or an independently rights-cleared alternative; use original synthetic claim fixtures meanwhile.
- Docling: MIT codebase, https://github.com/docling-project/docling ; model weights and input document rights require separate checks. Test local document parsing without implicit model downloads.
- BEIR: upstream warns datasets have separate rights, https://github.com/beir-cellar/beir . Select and document an approved dataset before downloading. Do not equate synthetic retrieval metrics with BEIR results.
- Langfuse: core self-hosted features, https://github.com/langfuse/langfuse ; review edition restrictions and disable usage telemetry/export before using synthetic traces. Do not send production or personal data.

## Verified checkpoint

2026-12-14 ET: Mac Python 3.12.5, 7.0 GiB available storage, 8 GiB RAM, 30% memory free reported. Existing preflight at commit `8b88d68c329ec66e22269633c7f54b7790c696dc` reran 4/4 synthetic metric tests. Four upstream Python packages absent in the interpreter; AVeriTeC dataset not acquired. No package installs, provider calls, production changes or data acquisition. Defer heavy installs under shared machine resource policy. Existing benchmark is not an intelligence accuracy improvement. Next gate: isolated compatible Haystack install and successful synthetic retrieval after resource admission.

## Post-test verification — December 15, 2026 UTC

- [Recorded retrieval and Haystack CI #2](https://github.com/DopestT/perception-ai/actions/runs/49458918186): **SUCCESS**; baseline 4/4 and real installed Haystack BM25 smoke passed (query `railway train timetable`, expected top document `rail`, recall@3/nDCG@3 both 1.0 on 3 synthetic texts). Explicit `production_ready=false`, `trace_export=false` checked.
- [Perception CI #463](https://github.com/DopestT/perception-ai/actions/runs/49458918076): **SUCCESS** on the same review head (`f9d95bd94ceee46bcda0a8a531b528c4343f4da0`). This checks the main application regression suite, sovereignty checks, and Vite/TypeScript build; it does not exercise provider-backed search or the experimental other tools.
- Remaining evidence gaps: rights-cleared held-out retrieval dataset and source relevance metrics; AVeriTeC commercial use restrictions; Docling PDF/table fidelity; BEIR scored dataset; Langfuse telemetry isolation; live Brave search, account hard overage caps, licensing and signed-out browser completion. Keep these as **unverified**, not as bugs fixed or as successful production integrations.
- All work remains on review branch / draft PR #134. No owner Mac package install, provider call, secrets, production deployment, or paid API use.
