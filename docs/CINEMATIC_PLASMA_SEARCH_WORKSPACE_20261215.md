# PERCEPTION — Cinematic plasma / source-first results layout

**Review branch:** `design/cinematic-plasma-search-workspace-20261215` | December 15, 2026.
**Release:** draft/review only; `main` and production homepage unchanged until a separate explicit release decision.

## Principle

Keep the recognizable original, fluid, cinematic PERCEPTION plasma and ambient fish. It should feel like a **living visual instrument**, not a stock sci-fi wallpaper, cartoon map, fake neural activity monitor, or an aggressively flashing game. Make *real* keyboard, pointer, search or backend states legible without pretending unseen processing.

## Liquid-field system: now in review

1. **Optical depth:** the existing one-pass WebGL fluid ring gains two independently drifting orbital filaments; gently braided variation, controlled noise/eddy displacement and selective microglints. Preserve the original shader's per-experience palette and pointer/focus/submit energy signals.
2. **Readability:** relax the opaque center-blackening veil, increase optical contrast and brightness so the ring is visible behind the hero. Content stays highest contrast and clickable.
3. **Depth field:** two CSS-only atmospheric layers (sparse light particles and restrained soft caustic-like glows) add spatial texture behind the existing WebGL canvas. No extra dependency, canvas, observer, network request or provider service.
4. **Visual continuity:** the full-screen portal compacts to a low, atmospheric search header only after genuine provider-backed results arrive. On ordinary SEARCH, never require login or auto-launch PERCEIVE.
5. **Safeguards:** reduced-motion disables effect drift and freezes the shader time; WebGL context-loss fallback still visibly draws the plasma shape. On mobile, particles and blur are reduced. All new atmospheric layers have `pointer-events: none`; no fake "AI thinking" progress or claimed retrieval counts.

## Results workspace map

```text
DESKTOP >870px
┌─────────────────────────────────────────────────────────────────┐
│ PERCEPTION brand             SEARCH DISCOVER PERCEIVE FORECAST   │
├─────────────────────────────────────────────────────────────────┤
│ Compact living plasma / same search box / same mode controls     │
├─────────────────────────────────────────────────────────────────┤
│ PERCEPTION / SEARCH            LINKS FIRST · ANALYSIS OPTIONAL  │
│ Results for “user's query”   Retrieval timestamp and caveat     │
│ ┌────────────────────────────────┬─────────────────────────────┐ │
│ │ SOURCE RESULTS                 │ THE SEARCH LENS             │ │
│ │ 01  provider-returned title ↗  │ Returned result count       │ │
│ │     source host, snippet, date │ Unique source hostnames     │ │
│ │ 02  next source                │ Dates actually provided     │ │
│ │ ...                            ├─────────────────────────────┤ │
│ │                                │ PERCEIVE / OPTIONAL         │ │
│ │                                │ Analyze with PERCEPTION     │ │
│ └────────────────────────────────┴─────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘

MOBILE ≤870px
Compact living portal + query
Result header
Source list (full width)
Source-context and optional analysis cards (stacked)
```

No AI answer summary is invented, no unreturned source is displayed, no ratings or relevance scores are guessed, and the result count is the length of the returned array, **not** the search provider's estimated number of total hits. The source/context panel is evidence metadata—not an implicit assertion that sources have been verified. Search errors and empty results remain honest.

## Technical next-stage upgrades (not implemented)

- **Fluid distortion:** controlled refraction and soft, light-sensitive glass surface, benchmarked for low-end mobile GPUs.
- **Pointer attractor:** add a near-field curl/drag and smooth return-to-idle without mouse-only dependencies.
- **True evidence-reactive animation:** only on actual typed, loading, approved action, retrieved result or cited verification events; no ungrounded system claims.
- **Advanced rendering performance:** compare DPR=1/1.5/2, cap shader frame cost in low-power mode, pause hidden tab and reduced-motion, measure Chrome/Safari 60/30 fps and GPU context restoration.
- **Usability and accessibility:** 320/375px layout, iPhone Safari, low-contrast audit, keyboard-only input/links, WebGL disabled fallback, screen-reader labels and error states.

## Verify before release

- Current branch GitHub CI `npm test`, `npm run test:sovereignty`, `npm run build` all green at the *same final commit*.
- Preview WebGL physically viewed in desktop and mobile, reduced-motion and WebGL loss. A READY Vercel deployment **does not prove** a compelling or stable visual.
- Real source search on this branch may remain unavailable because Brave licensing/zero-overage flags are still disabled. The separately gated Wikipedia preview is [PR #136](https://github.com/DopestT/perception-ai/pull/136), not silently merged into this design branch. Design reviewers may inspect the layout markup and CSS without fabricating results.
- No merge, production deployment, browser access permissions, secret changes, paid data providers or new persistent tracking without owner approval.
