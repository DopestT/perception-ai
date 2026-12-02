import type { ProjectWorld } from './perception-backend'

const stopWords = new Set('a an the is are was were has have how why what which when where who can will did does do of to in and or for on with me tell please about my latest current status'.split(' '))
const terms = (text: string) => new Set((text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(word => !stopWords.has(word)))

export function evidenceAnswer(world: Pick<ProjectWorld, 'sources' | 'source_observations'>, question: string) {
  const query = terms(question)
  const sources = new Map(world.sources.filter(s => s.binding.active && s.source.enabled).map(s => [s.source.id, s.source]))
  const candidates = world.source_observations.flatMap(row => {
    const source = sources.get(row.source_id)
    if (!source || !row.summary.trim()) return []
    const words = terms(row.summary)
    const hits = [...query].filter(word => words.has(word)).length
    if (!hits || hits < query.size / 2) return []
    return [{ row, source, hits }]
  }).sort((a, b) => b.hits - a.hits || b.source.trust_weight - a.source.trust_weight ||
    b.row.observed_at.localeCompare(a.row.observed_at) || a.row.id.localeCompare(b.row.id))

  const best = candidates[0]
  if (!best) return { headline: 'More evidence is needed to answer this objective.', detail: 'No active source observation matched enough of the objective to select a finding.' }
  const attribution = (candidate: typeof best) => candidate.source.label + ' · ' + candidate.row.observed_at.slice(0, 10)
  const peer = candidates.find(other => other.source.id !== best.source.id && other.hits === best.hits &&
    other.row.summary.trim().toLowerCase() !== best.row.summary.trim().toLowerCase())
  return {
    headline: best.row.summary.trim(),
    detail: 'Best matching observation from ' + attribution(best) + '.' +
      (peer ? ' Another source reports: ' + peer.row.summary.trim() + ' (' + attribution(peer) + ').' : ''),
  }
}
