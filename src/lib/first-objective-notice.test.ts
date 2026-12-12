import { describe, expect, it } from 'vitest'
import { firstObjectiveNotice } from './first-objective-notice'

const savedWorld = () => ({
  project: { id: 'project-a' },
  objectives: [{ id: 'objective-new' }],
  verifications: [{ id: 'verification-new', passed: true, evidence: ['review-receipt'] }],
})
const currentResult = () => ({
  project_id: 'project-a',
  objective_id: 'objective-new',
  verification_id: 'verification-new',
})
const matchingLedger = () => ({
  execution: [{ objective_id: 'objective-new', phase: 'verified', evidence: ['execution-receipt'] }],
})

describe('first objective outcome notice', () => {
  it('shows a verification receipt only when the objective and both evidence records match', () => {
    expect(firstObjectiveNotice(currentResult(), savedWorld(), matchingLedger()))
      .toContain('passed verification and matching execution evidence')
  })

  it('does not turn a successful response with no verification id into a claim of completion', () => {
    const { verification_id: _unused, ...result } = currentResult()
    expect(firstObjectiveNotice(result, savedWorld(), matchingLedger()))
      .toContain('No matching verified action')
  })

  it('ignores old Project World verifications for a different submission', () => {
    const world = savedWorld()
    world.verifications[0].id = 'verification-old'
    expect(firstObjectiveNotice(currentResult(), world, matchingLedger()))
      .toContain('No matching verified action')
  })

  it('requires execution evidence tied to this objective, not another one', () => {
    const ledgers = matchingLedger()
    ledgers.execution[0].objective_id = 'objective-previous'
    expect(firstObjectiveNotice(currentResult(), savedWorld(), ledgers))
      .toContain('No matching verified action')
  })

  it('does not count failed or empty verification evidence as a verified action', () => {
    const failed = savedWorld()
    failed.verifications[0].passed = false
    expect(firstObjectiveNotice(currentResult(), failed, matchingLedger()))
      .toContain('No matching verified action')
    const empty = savedWorld()
    empty.verifications[0].evidence = []
    expect(firstObjectiveNotice(currentResult(), empty, matchingLedger()))
      .toContain('No matching verified action')
  })

  it('reports a missing or mismatched saved objective without pretending it was saved', () => {
    const incorrectProject = { ...currentResult(), project_id: 'project-b' }
    expect(firstObjectiveNotice(incorrectProject, savedWorld(), matchingLedger()))
      .toContain('not confirmed in saved work')
    const world = savedWorld()
    world.objectives = []
    expect(firstObjectiveNotice(currentResult(), world, matchingLedger()))
      .toContain('not confirmed in saved work')
  })

  it('does not treat an unavailable execution ledger as evidence of verification', () => {
    expect(firstObjectiveNotice(currentResult(), savedWorld(), null))
      .toContain('No matching verified action')
  })
})
