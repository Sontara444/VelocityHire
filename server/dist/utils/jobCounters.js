"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getJobStageCounts = getJobStageCounts;
exports.syncJobCounters = syncJobCounters;
const mongoose_1 = __importDefault(require("mongoose"));
const Application_1 = require("../models/Application");
const Job_1 = require("../models/Job");
const EMPTY_COUNTS = {
    applicantCount: 0,
    screenedCount: 0,
    shortlistedCount: 0,
    hiredCount: 0,
};
const SCREENED_OR_BEYOND = ['screened', 'assessment', 'interview', 'shortlisted', 'hired'];
const SHORTLISTED_OR_BEYOND = ['shortlisted', 'hired'];
function extractJobId(raw) {
    if (!raw)
        return null;
    const value = typeof raw === 'object' && raw !== null && '_id' in raw
        ? raw._id
        : raw;
    const str = String(value);
    return mongoose_1.default.Types.ObjectId.isValid(str) ? str : null;
}
/**
 * Aggregate live application, screened, shortlisted, and hired counts for a set of job IDs
 * in a single query.
 */
async function getJobStageCounts(jobIds) {
    const uniqueIds = Array.from(new Set(jobIds.map(extractJobId).filter((id) => id !== null)));
    const map = new Map();
    if (uniqueIds.length === 0)
        return map;
    const objectIds = uniqueIds.map((id) => new mongoose_1.default.Types.ObjectId(id));
    const rows = await Application_1.Application.aggregate([
        { $match: { jobId: { $in: objectIds } } },
        {
            $group: {
                _id: '$jobId',
                applicantCount: { $sum: 1 },
                screenedCount: {
                    $sum: { $cond: [{ $in: ['$stage', SCREENED_OR_BEYOND] }, 1, 0] },
                },
                shortlistedCount: {
                    $sum: { $cond: [{ $in: ['$stage', SHORTLISTED_OR_BEYOND] }, 1, 0] },
                },
                hiredCount: {
                    $sum: { $cond: [{ $eq: ['$stage', 'hired'] }, 1, 0] },
                },
            },
        },
    ]);
    for (const row of rows) {
        map.set(String(row._id), {
            applicantCount: row.applicantCount,
            screenedCount: row.screenedCount,
            shortlistedCount: row.shortlistedCount,
            hiredCount: row.hiredCount,
        });
    }
    return map;
}
/**
 * Recompute and persist accurate stage counts on a Job document after any stage change.
 */
async function syncJobCounters(jobId) {
    const id = extractJobId(jobId);
    if (!id)
        return;
    const counts = (await getJobStageCounts([id])).get(id) ?? EMPTY_COUNTS;
    await Job_1.Job.findByIdAndUpdate(id, {
        $set: {
            applicantCount: counts.applicantCount,
            screenedCount: counts.screenedCount,
            shortlistedCount: counts.shortlistedCount,
        },
    });
}
//# sourceMappingURL=jobCounters.js.map