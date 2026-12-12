/**
 * Report only receipts bound to the current submitted objective.
 * A successful HTTP/runtime response, an unrelated old verification, or an
 * attempted worker action is not proof that this objective was verified.
 * This function is presentation-only; it does not promote Project World truth.
 */
export function firstObjectiveNotice(
  result: { project_id?: string; objective_id?: string; verification_id?: string },
  world: {
    project: { id: string }
    objectives: readonly { id: string }[]
    verifications: readonly { id: string; passed: boolean; evidence: readonly unknown[] }[]
  },
  ledgers: {
    execution: readonly {
      objective_id: string | null
      phase: string
      evidence: readonly unknown[]
    }[]
  } | null,
): string {
  const objectiveWasReadBack = Boolean(
    result.project_id === world.project.id &&
    result.objective_id &&
    world.objectives.some((item) => item.id === result.objective_id),
  )
  if (!objectiveWasReadBack) {
    return 'Perception responded, but this objective was not confirmed in saved work. Check Project World before continuing.'
  }

  const passedReceipt = Boolean(
    result.verification_id &&
    world.verifications.some((record) =>
      record.id === result.verification_id &&
      record.passed === true &&
      Array.isArray(record.evidence) &&
      record.evidence.length > 0,
    ),
  )
  const executionEvidence = Boolean(
    result.objective_id &&
    ledgers?.execution.some((entry) =>
      entry.objective_id === result.objective_id &&
      entry.phase === 'verified' &&
      Array.isArray(entry.evidence) &&
      entry.evidence.length > 0,
    ),
  )
  if (passedReceipt && executionEvidence) {
    return 'This objective was saved with a passed verification and matching execution evidence. Review the evidence before marking the outcome complete.'
  }
  return 'This objective was saved in Project World. No matching verified action is confirmed for this request yet.'
}
