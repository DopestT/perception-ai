import { afterEach, describe, expect, it, vi } from 'vitest'
import { GET } from '../../api/search'
import { retrieveWikimediaPreview } from './wikimedia-search-service'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

const previewSample = {
  pages: [
    {
      key: 'Albert_Einstein',
      title: 'Albert Einstein',
      description: 'German-born theoretical physicist',
      excerpt: 'Albert <span class="searchmatch">Einstein</span> was a physicist.',
    },
    {
      key: 'Special_Relativity',
      title: 'Special relativity',
      description: 'Theory of physics',
      excerpt: 'The theory of <b>special relativity</b>.',
    },
  ],
}

describe('actual Wikipedia source search, no paid Brave calls', () => {
  it('uses only Wikimedia REST and returns real provider fields with safe URLs', async () => {
    const mockedFetch = vi.fn(async (_url: string, _init?: RequestInit) => Response.json(previewSample))
    const page = await retrieveWikimediaPreview('Albert Einstein', {
      fetcher: mockedFetch as typeof fetch,
      now: () => new Date('2026-12-15T00:00:00.000Z'),
    })
    expect(page.status).toBe('results')
    expect(page.results).toHaveLength(2)
    expect(page.results[0]).toMatchObject({
      rank: 1,
      title: 'Albert Einstein',
      url: 'https://en.wikipedia.org/wiki/Albert_Einstein',
      source: 'en.wikipedia.org',
    })
    expect(page.results[0]?.snippet).toContain('Albert Einstein was a physicist.')
    expect(page.results[0]?.snippet).not.toContain('<span')
    const [requestUrl, options] = mockedFetch.mock.calls[0]!
    expect(requestUrl).toContain('https://en.wikipedia.org/w/rest.php/v1/search/page')
    expect(requestUrl).toContain('Albert+Einstein')
    expect(options?.headers).toHaveProperty('User-Agent')
    expect(JSON.stringify(options)).not.toContain('X-Subscription-Token')
  })

  it('returns empty for a valid but unmatched query, not fake fallback results', async () => {
    const page = await retrieveWikimediaPreview('a nonexistent encyclopedia topic', {
      fetcher: vi.fn(async () => Response.json({ pages: [] })) as typeof fetch,
      now: () => new Date('2026-12-15T00:00:00.000Z'),
    })
    expect(page.status).toBe('empty')
    expect(page.results).toEqual([])
  })

  it('does not invent articles when provider data is malformed', async () => {
    await expect(retrieveWikimediaPreview('science', {
      fetcher: vi.fn(async () => Response.json({ noPages: [] })) as typeof fetch,
      now: () => new Date(),
    })).rejects.toMatchObject({ code: 'upstream_unavailable', httpStatus: 502 })
  })

  it('blocks overlong requests before making any remote request', async () => {
    const fetcher = vi.fn()
    await expect(retrieveWikimediaPreview('a'.repeat(300), {
      fetcher: fetcher as typeof fetch, now: () => new Date(),
    })).rejects.toMatchObject({ code: 'invalid_request', httpStatus: 400 })
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('honors Wikimedia 429 rather than bypassing upstream rate limits', async () => {
    await expect(retrieveWikimediaPreview('science', {
      fetcher: vi.fn(async () => new Response('', { status: 429 })) as typeof fetch,
      now: () => new Date(),
    })).rejects.toMatchObject({ code: 'quota_exceeded', httpStatus: 429 })
  })

  it('is enabled only in Vercel Preview with its dedicated opt-in flag', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview')
    vi.stubEnv('PERCEPTION_SEARCH_WIKIMEDIA_PREVIEW_ENABLED', 'true')
    vi.stubEnv('PERCEPTION_SEARCH_PUBLIC_ENABLED', '')
    vi.stubEnv('PERCEPTION_SEARCH_BRAVE_USAGE_RIGHTS_CONFIRMED', '')
    const provider = vi.fn(async (_url: string, _init?: RequestInit) => Response.json(previewSample))
    vi.stubGlobal('fetch', provider)
    const result = await GET(new Request('https://perception-preview.vercel.app/api/search?q=Einstein'))
    expect(result.status).toBe(200)
    expect(await result.json()).toMatchObject({ status: 'results', provider: 'wikimedia' })
    expect(provider).toHaveBeenCalledTimes(1)
    expect(provider.mock.calls[0]?.[0]).toContain('en.wikipedia.org')
  })

  it('cannot accidentally enable Wikimedia search in production', async () => {
    vi.stubEnv('VERCEL_ENV', 'production')
    vi.stubEnv('PERCEPTION_SEARCH_WIKIMEDIA_PREVIEW_ENABLED', 'true')
    vi.stubEnv('PERCEPTION_SEARCH_PUBLIC_ENABLED', '')
    vi.stubEnv('PERCEPTION_SEARCH_BRAVE_USAGE_RIGHTS_CONFIRMED', '')
    const provider = vi.fn()
    vi.stubGlobal('fetch', provider)
    const result = await GET(new Request('https://perception-ai.vercel.app/api/search?q=Einstein'))
    expect(result.status).toBe(503)
    expect(provider).not.toHaveBeenCalled()
  })

  it('does not enable Wikimedia without a dedicated preview flag', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview')
    vi.stubEnv('PERCEPTION_SEARCH_WIKIMEDIA_PREVIEW_ENABLED', '')
    vi.stubEnv('PERCEPTION_SEARCH_PUBLIC_ENABLED', '')
    const provider = vi.fn()
    vi.stubGlobal('fetch', provider)
    const result = await GET(new Request('https://perception-preview.vercel.app/api/search?q=Einstein'))
    expect(result.status).toBe(503)
    expect(provider).not.toHaveBeenCalled()
  })
})
