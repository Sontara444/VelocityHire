import { AssessmentAttemptStatus } from '../models/Application'

export interface AssessmentStatusSource {
  scores?: { assessment?: number | null }
  assessmentStatus?: string
  assessmentCompletedAt?: Date | string
  assessmentStartedAt?: Date | string
  assessmentId?: unknown
  stage?: string
}

/**
 * Derive normalized candidate assessment status while keeping legacy applications
 * that predate `assessmentStatus` accurate.
 */
export function deriveAssessmentStatus(
  app: AssessmentStatusSource
): AssessmentAttemptStatus | null {
  if (
    (app.scores?.assessment !== undefined && app.scores?.assessment !== null) ||
    app.assessmentStatus === 'completed' ||
    Boolean(app.assessmentCompletedAt)
  ) {
    return 'completed'
  }
  if (app.assessmentStatus === 'in_progress' || Boolean(app.assessmentStartedAt)) {
    return 'in_progress'
  }
  if (
    app.assessmentStatus === 'not_started' ||
    Boolean(app.assessmentId) ||
    app.stage === 'assessment'
  ) {
    return 'not_started'
  }
  return null
}
