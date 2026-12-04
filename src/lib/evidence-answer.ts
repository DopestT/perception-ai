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
  // Compare equally relevant observations. Preserve numbers, punctuation and negation
  // so different measurements and opposite claims cannot collapse into agreement.
  const groups = new Map<string, Map<string, typeof best>>()
  const seenRefs = new Map<string, Set<string>>()
  for (const candidate of candidates) {
    if (candidate.hits !== best.hits) break
    const claim = candidate.row.summary.trim().replace(/\s+/g, ' ')
    const reports = groups.get(claim) ?? new Map<string, typeof best>()
    const refs = seenRefs.get(claim) ?? new Set<string>()
    const ref = candidate.row.source_ref?.trim()
    if (reports.has(candidate.source.id) || (ref && refs.has(ref))) continue
    reports.set(candidate.source.id, candidate)
    if (ref) refs.add(ref)
    groups.set(claim, reports)
    seenRefs.set(claim, refs)
  }

  const findings = [...groups.entries()].sort((a, b) => b[1].size - a[1].size)
  const [claim, reports] = findings[0]
  const describe = ([summary, sources]: typeof findings[number]) =>
    summary + ' (' + [...sources.values()].map(attribution).join(', ') + ')'

  if (findings.length === 1 || reports.size > findings[1][1].size) {
    const support = [...reports.values()].map(attribution).join(', ')
    return {
      headline: claim,
      detail: (reports.size === 1 ? 'Reported by ' : 'Matching reports from ') + support + '.' +
        (findings.length > 1 ? ' Other relevant evidence: ' + describe(findings[1]) : ''),
    }
  }

  return {
    headline: 'The leading reports differ. A single conclusion is still uncertain.',
    detail: findings.filter(([, sources]) => sources.size === reports.size).slice(0, 3).map(describe).join(' · '),
  }
}
