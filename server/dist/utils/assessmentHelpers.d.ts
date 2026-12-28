import { AssessmentAttemptStatus } from '../models/Application';
export interface AssessmentStatusSource {
    scores?: {
        assessment?: number | null;
    };
    assessmentStatus?: string;
    assessmentCompletedAt?: Date | string;
    assessmentStartedAt?: Date | string;
    assessmentId?: unknown;
    stage?: string;
}
/**
 * Derive normalized candidate assessment status while keeping legacy applications
 * that predate `assessmentStatus` accurate.
 */
export declare function deriveAssessmentStatus(app: AssessmentStatusSource): AssessmentAttemptStatus | null;
//# sourceMappingURL=assessmentHelpers.d.ts.map