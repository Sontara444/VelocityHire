"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deriveAssessmentStatus = deriveAssessmentStatus;
/**
 * Derive normalized candidate assessment status while keeping legacy applications
 * that predate `assessmentStatus` accurate.
 */
function deriveAssessmentStatus(app) {
    if ((app.scores?.assessment !== undefined && app.scores?.assessment !== null) ||
        app.assessmentStatus === 'completed' ||
        Boolean(app.assessmentCompletedAt)) {
        return 'completed';
    }
    if (app.assessmentStatus === 'in_progress' || Boolean(app.assessmentStartedAt)) {
        return 'in_progress';
    }
    if (app.assessmentStatus === 'not_started' ||
        Boolean(app.assessmentId) ||
        app.stage === 'assessment') {
        return 'not_started';
    }
    return null;
}
//# sourceMappingURL=assessmentHelpers.js.map