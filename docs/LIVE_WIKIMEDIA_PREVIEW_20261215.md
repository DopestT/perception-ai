# PERCEPTION — Live Wikipedia results, preview-only bridge

**Status:** a restricted, no-paid-provider proof for the "not activated" search UX. This deliberately **does not activate general web search**, turn on Brave, bypass commercial data rights, or alter production.

## Why this exists

On December 15, 2026, the owner opened a research preview and asked to **TURN IT ON** after seeing "Web search is not yet activated." The normal Brave-backed route remains gated because:
- `PERCEPTION_SEARCH_BRAVE_USAGE_RIGHTS_CONFIRMED` has not been substantiated under the provider's redistribution and AI-service restrictions.
- The provider account's prepaid zero-paid-overages setting has not been verified and the protected service-role quota credentials are absent.
- Disabling the gates would consume a paid resource or assert rights not established.

This branch adds a limited live-source proof using Wikimedia's documented **free-to-read article search API**. It is not a general internet web index and never calls the Brave provider.

## Configuration, isolated to ONE preview branch

On the `perception-ai` Vercel project, scope a server-side environment variable to **Preview** and only Git branch `feature/live-wikimedia-preview-20261215`:

```text
PERCEPTION_SEARCH_WIKIMEDIA_PREVIEW_ENABLED=true
```

The server route additionally requires Vercel's actual `VERCEL_ENV=preview`. Production builds cannot use this route even if the flag were accidentally copied. The existing Brave branch remains independently gated by `PERCEPTION_SEARCH_PUBLIC_ENABLED` and `PERCEPTION_SEARCH_BRAVE_USAGE_RIGHTS_CONFIRMED`.

No Wikimedia API key, user sign-in, paid request, Postgres secret, or Vercel provider billing configuration is needed. The preview is protected by Vercel Authentication.

## Request contract

- Guest sends one normal SEARCH query to same-origin `/api/search?q=...`. No automatic PERCEIVE/AI action.
- The Preview-only source requests Wikimedia's fixed host `https://en.wikipedia.org/w/rest.php/v1/search/page?q=...&limit=8`, sends project User-Agent, 4.5-second timeout, no storage.
- Returns only genuinely returned titles, article URLs, safe plain-text excerpts, and `provider: "wikimedia"`. The UI visibly labels **LIVE WIKIPEDIA PREVIEW**, says this is *not* general web search, and links to the article for source/attribution.
- Missing results are **empty**, not fabricated. Malformed/upstream errors are 502; Wikimedia rate limits are respected with 429. Query normalization, URL validation, deduplication, same-origin rules and maximum 8 results remain enforced.
- The preview uses Wikimedia, not Brave; no Brave tokens are transmitted to Wikimedia.
- [Official Wikimedia REST search docs](https://www.mediawiki.org/wiki/API:REST_API/Reference) and [user-agent/rate policies](https://www.mediawiki.org/wiki/API:REST_API/Policies). Article text/content is under the licenses shown on Wikipedia; do not retain or redistribute other content beyond this UI without independent license review.

## Acceptance

1. GitHub `npm test`, sovereignty gate and `npm run build` all PASS on exact head.
2. Tests verify Preview mode returns actual-shaped Wikipedia sources, blocks malformed/overlong queries, never invents results, respects Wikimedia 429, does not call Brave, and cannot activate in Production.
3. Deploy **Preview only**, then verify `/api/search?q=Albert%20Einstein` returns HTTP 200 with real linked `en.wikipedia.org` results and `provider: wikimedia` using an authorized preview fetch; verify UI clearly labels the limitation.
4. Confirm the original Brave path remains fail-closed when its rights flag or spending gates are absent. No production activation or paid query is authorized by this pilot.

**Limitations:** Wikipedia is one encyclopedic content source, not a competitive general web search product. For full real web results, pursue a provider with explicit commercial/public display/optional AI rights and a hard zero-overage cap, e.g. [Mojeek API](https://www.mojeek.com/services/search/web-search-api/) with account setup separately authorized, or obtain the relevant Brave license/plan permissions. No claim that the broader task is solved until ordinary internet links work.
