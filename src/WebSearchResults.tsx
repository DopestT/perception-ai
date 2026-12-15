import type { WebSearchPage } from './lib/web-search-contract'
import './web-search-results.css'

type Props = Readonly<{
  page: WebSearchPage
  /** Optional and separately authorized. Never invoked automatically. */
  onAnalyze?: (query: string) => void
}>

/** Honest search workspace: all numbers and links derive from returned sources. */
export function WebSearchResults({ page, onAnalyze }: Props) {
  const sourceCount = new Set(page.results.map((hit) => hit.source)).size
  const datedCount = page.results.filter((hit) => hit.publishedAt).length

  return (
    <section className="web-results" aria-label="Web search results">
      <header className="web-results__heading">
        <div className="web-results__masthead">
          <p className="web-results__eyebrow">PERCEPTION / SEARCH</p>
          <span className="web-results__badge">LINKS FIRST · ANALYSIS OPTIONAL</span>
        </div>
        <h2>Results for <span>{page.query}</span></h2>
        <p className="web-results__time">
          Retrieved {new Date(page.retrievedAt).toLocaleString()} ·
          Search links are external sources, not independently verified claims.
        </p>
      </header>

      <div className="web-results__layout">
        <div className="web-results__primary">
          <div className="web-results__section-head">
            <h3>Source results</h3>
            <span>{page.results.length} {page.results.length === 1 ? 'result' : 'results'} returned</span>
          </div>
          {page.status === 'empty' ? (
            <div className="web-results__empty" role="status">
              <strong>No matching web results were returned.</strong>
              <p>Try a different phrase or a broader query. No substitute links have been generated.</p>
            </div>
          ) : (
            <ol className="web-results__list">
              {page.results.map((hit) => (
                <li key={hit.url} className="web-results__item">
                  <span className="web-results__rank" aria-hidden="true">
                    {String(hit.rank).padStart(2, '0')}
                  </span>
                  <div className="web-results__item-body">
                    <p className="web-results__source">{hit.source}</p>
                    <a href={hit.url} className="web-results__link">
                      {hit.title}
                      <span aria-hidden="true" className="web-results__outbound">↗</span>
                    </a>
                    {hit.snippet && <p className="web-results__snippet">{hit.snippet}</p>}
                    {hit.publishedAt && (
                      <p className="web-results__date">
                        Source date: {new Date(hit.publishedAt).toLocaleDateString()}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>

        <aside className="web-results__sidebar" aria-label="Search context">
          <div className="web-results__context">
            <p className="web-results__eyebrow">THE SEARCH LENS</p>
            <h3>Sources before answers.</h3>
            <p>
              Explore the original links first. Perception does not
              invent a summary or treat source rankings as proof.
            </p>
            <dl className="web-results__facts">
              <div><dt>Results returned</dt><dd>{page.results.length}</dd></div>
              <div><dt>Distinct websites</dt><dd>{sourceCount}</dd></div>
              <div><dt>Source dates supplied</dt><dd>{datedCount}</dd></div>
            </dl>
          </div>
          {onAnalyze && page.status === 'results' && page.results.length > 0 && (
            <div className="web-results__optional">
              <p className="web-results__eyebrow">PERCEIVE / OPTIONAL</p>
              <h3>Look beyond the list.</h3>
              <p>Open a separate analysis workflow to examine claims and supporting evidence.</p>
              <button type="button" onClick={() => onAnalyze(page.query)}>
                Analyze with PERCEPTION (optional)
              </button>
              <small>Never starts automatically. Additional permissions may be required.</small>
            </div>
          )}
        </aside>
      </div>
    </section>
  )
}
