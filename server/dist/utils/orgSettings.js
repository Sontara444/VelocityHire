"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireOrgFeature = requireOrgFeature;
exports.checkOrgJobLimit = checkOrgJobLimit;
exports.syncOrgJobCount = syncOrgJobCount;
exports.checkOrgMonthlyCandidateLimit = checkOrgMonthlyCandidateLimit;
const Application_1 = require("../models/Application");
const Job_1 = require("../models/Job");
const Organization_1 = require("../models/Organization");
const errorHandler_1 = require("../middleware/errorHandler");
async function fetchOrg(organizationId) {
    if (!organizationId || typeof Organization_1.Organization.findById !== 'function')
        return null;
    try {
        const query = Organization_1.Organization.findById(organizationId);
        if (!query)
            return null;
        if (typeof query.lean === 'function') {
            return await query.lean();
        }
        return await query;
    }
    catch {
        return null;
    }
}
/**
 * Enforce organization feature toggles configured in Settings -> Workspace.
 * Fails open when an organization document or settings object is absent.
 */
async function requireOrgFeature(organizationId, feature) {
    const org = await fetchOrg(organizationId);
    if (!org?.settings)
        return;
    if (org.settings[feature] === false) {
        const msg = feature === 'aiEnabled'
            ? 'AI features are disabled in Workspace Settings. Enable "AI Screening & Ranking" in Settings to continue.'
            : 'Skill assessments are disabled in Workspace Settings. Enable "Skill Assessments" in Settings to continue.';
        throw new errorHandler_1.CustomError(msg, 403);
    }
}
/**
 * Enforce the workspace's open-job quota (non-closed jobs vs settings.maxJobs).
 */
async function checkOrgJobLimit(organizationId) {
    const org = await fetchOrg(organizationId);
    const maxJobs = org?.settings?.maxJobs;
    if (typeof maxJobs !== 'number' || maxJobs <= 0 || typeof Job_1.Job.countDocuments !== 'function') {
        return;
    }
    const openJobs = await Job_1.Job.countDocuments({
        organizationId,
        status: { $ne: 'closed' },
    });
    if (openJobs >= maxJobs) {
        throw new errorHandler_1.CustomError(`Job limit (${maxJobs}) reached for your ${org?.plan || 'current'} plan. Close an existing job to create another.`, 403);
    }
}
/**
 * Sync the persisted Organization.jobCount field with live non-closed jobs.
 */
async function syncOrgJobCount(organizationId) {
    if (!organizationId || typeof Job_1.Job.countDocuments !== 'function')
        return 0;
    try {
        const openJobs = await Job_1.Job.countDocuments({
            organizationId,
            status: { $ne: 'closed' },
        });
        if (typeof Organization_1.Organization.findByIdAndUpdate === 'function') {
            await Organization_1.Organization.findByIdAndUpdate(organizationId, {
                $set: { jobCount: openJobs },
            });
        }
        return openJobs;
    }
    catch {
        return 0;
    }
}
/**
 * Enforce monthly candidate application quota (settings.maxCandidatesPerMonth).
 */
async function checkOrgMonthlyCandidateLimit(organizationId) {
    const org = await fetchOrg(organizationId);
    const maxMonthly = org?.settings?.maxCandidatesPerMonth;
    if (typeof maxMonthly !== 'number' ||
        maxMonthly <= 0 ||
        typeof Application_1.Application.countDocuments !== 'function') {
        return;
    }
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const monthlyCount = await Application_1.Application.countDocuments({
        organizationId,
        createdAt: { $gte: monthStart },
    });
    if (monthlyCount >= maxMonthly) {
        throw new errorHandler_1.CustomError('This workspace has reached its monthly candidate limit. Please try again next month.', 403);
    }
}
//# sourceMappingURL=orgSettings.js.map