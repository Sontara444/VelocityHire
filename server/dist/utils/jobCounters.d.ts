export interface JobStageCounts {
    applicantCount: number;
    screenedCount: number;
    shortlistedCount: number;
    hiredCount: number;
}
/**
 * Aggregate live application, screened, shortlisted, and hired counts for a set of job IDs
 * in a single query.
 */
export declare function getJobStageCounts(jobIds: unknown[]): Promise<Map<string, JobStageCounts>>;
/**
 * Recompute and persist accurate stage counts on a Job document after any stage change.
 */
export declare function syncJobCounters(jobId: unknown): Promise<void>;
//# sourceMappingURL=jobCounters.d.ts.map