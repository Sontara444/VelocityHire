export type OrgFeatureFlag = 'aiEnabled' | 'assessmentsEnabled';
/**
 * Enforce organization feature toggles configured in Settings -> Workspace.
 * Fails open when an organization document or settings object is absent.
 */
export declare function requireOrgFeature(organizationId: unknown, feature: OrgFeatureFlag): Promise<void>;
/**
 * Enforce the workspace's open-job quota (non-closed jobs vs settings.maxJobs).
 */
export declare function checkOrgJobLimit(organizationId: unknown): Promise<void>;
/**
 * Sync the persisted Organization.jobCount field with live non-closed jobs.
 */
export declare function syncOrgJobCount(organizationId: unknown): Promise<number>;
/**
 * Enforce monthly candidate application quota (settings.maxCandidatesPerMonth).
 */
export declare function checkOrgMonthlyCandidateLimit(organizationId: unknown): Promise<void>;
//# sourceMappingURL=orgSettings.d.ts.map