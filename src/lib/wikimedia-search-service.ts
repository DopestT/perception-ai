import { GuestSearchFailure } from './guest-web-search-service.js'
import { normalizeWebQuery, normalizeWebSearchPage, type WebSearchPage } from './web-search-contract.js'

type WikimediaSearchPage = Readonly<{
  key?: unknown
  title?: unknown
  excerpt?: unknown
  description?: unknown
}>
type WikimediaReply = Readonly<{ pages?: unknown }>

/**
 * LIMITED PREVIEW ONLY: searches Wikipedia articles through Wikimedia's documented
 * public REST API. It is NOT a general web index, and it never calls Brave.
 *
 * Wikimedia's read API needs no paid credentials; honor their User-Agent and
 * rate-limit policies. Vercel SSO protects the preview while the shared paid
 * search quota / third-party commercial-license checks are unresolved.
 */
export async function retrieveWikimediaPreview(
  rawQuery: unknown,
  deps: Readonly<{
    fetcher: typeof fetch
    now: () => Date
    timeoutMs?: number
  }>,
): Promise<WebSearchPage> {
  let query: string
  try { query = normalizeWebQuery(rawQuery) }
  catch { throw new GuestSearchFailure('invalid_request', 400) }

  const url = new URL('https://en.wikipedia.org/w/rest.php/v1/search/page')
  url.searchParams.set('q', query)
  url.searchParams.set('limit', '8')

  let response: Response
  try {
    response = await deps.fetcher(url.toString(), {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        // Public, non-secret project contact address required by Wikimedia policy.
        'User-Agent': 'PerceptionPreviewSearch/0.1 (https://github.com/DopestT/perception-ai)',
      },
      signal: AbortSignal.timeout(Math.min(6000, Math.max(1000, deps.timeoutMs ?? 4500))),
      cache: 'no-store',
    })
  } catch {
    throw new GuestSearchFailure('upstream_unavailable', 502)
  }

  if (response.status === 429) throw new GuestSearchFailure('quota_exceeded', 429)
  if (!response.ok) throw new GuestSearchFailure('upstream_unavailable', 502)

  let payload: WikimediaReply | null
  try { payload = await response.json() as WikimediaReply }
  catch { throw new GuestSearchFailure('upstream_unavailable', 502) }
  if (!payload || !Array.isArray(payload.pages)) {
    throw new GuestSearchFailure('upstream_unavailable', 502)
  }

  const hits = payload.pages.map((raw: unknown) => {
    const page: WikimediaSearchPage =
      raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as WikimediaSearchPage : {}

    const key = typeof page.key === 'string' && page.key.length <= 512 ? page.key : ''
    // HTML snippets are treated as untrusted text, never rendered as markup.
    const extract = typeof page.excerpt === 'string'
      ? page.excerpt.replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ')
        .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
        .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&amp;/gi, '&')
      : ''
    const description = typeof page.description === 'string' ? page.description : ''
    return {
      url: key ? `https://en.wikipedia.org/wiki/${encodeURIComponent(key)}` : '',
      title: page.title,
      snippet: [description, extract].filter(Boolean).join(' — ').slice(0, 600),
    }
  })

  return normalizeWebSearchPage({
    query,
    retrievedAt: deps.now().toISOString(),
    providerHits: hits,
    limit: 8,
  })
}
