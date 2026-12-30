"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const Job_1 = require("../models/Job");
const Application_1 = require("../models/Application");
const auth_1 = require("../middleware/auth");
const errorHandler_1 = require("../middleware/errorHandler");
const aiService_1 = require("../services/aiService");
const organization_1 = require("../utils/organization");
const jobCounters_1 = require("../utils/jobCounters");
const assessmentHelpers_1 = require("../utils/assessmentHelpers");
const orgSettings_1 = require("../utils/orgSettings");
const router = (0, express_1.Router)();
async function enrichJobsWithCounts(jobs) {
    if (jobs.length === 0)
        return jobs;
    const countsByJob = await (0, jobCounters_1.getJobStageCounts)(jobs.map((j) => j._id));
    return jobs.map((job) => {
        const counts = countsByJob.get(String(job._id));
        return counts
            ? {
                ...job.toObject(),
                applicantCount: counts.applicantCount,
                screenedCount: counts.screenedCount,
                shortlistedCount: counts.shortlistedCount,
            }
            : job;
    });
}
// GET /api/jobs/public — open active jobs for candidates
router.get('/public', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const { department, type, search, page = '1', limit = '20' } = req.query;
    const filter = { status: 'active' };
    if (department && department !== 'all')
        filter.department = department;
    if (type && type !== 'all')
        filter.type = type;
    if (search) {
        filter.$or = [
            { title: { $regex: search, $options: 'i' } },
            { description: { $regex: search, $options: 'i' } },
            { skills: { $elemMatch: { $regex: search, $options: 'i' } } },
        ];
    }
    const pageNum = parseInt(page, 10);
    const limitNum = parseInt(limit, 10);
    const skip = (pageNum - 1) * limitNum;
    const [jobs, total] = await Promise.all([
        Job_1.Job.find(filter)
            .populate('organizationId', 'name domain')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limitNum),
        Job_1.Job.countDocuments(filter),
    ]);
    res.json({
        success: true,
        data: jobs,
        pagination: {
            page: pageNum,
            limit: limitNum,
            total,
            pages: Math.ceil(total / limitNum),
        },
    });
}));
router.use(auth_1.authMiddleware);
const jobSchema = zod_1.z.object({
    title: zod_1.z.string().min(1),
    description: zod_1.z.string().min(1),
    requirements: zod_1.z.array(zod_1.z.string()).default([]),
    department: zod_1.z.string().min(1),
    location: zod_1.z.string().min(1),
    type: zod_1.z.enum(['full-time', 'part-time', 'remote', 'contract']).default('full-time'),
    status: zod_1.z.enum(['draft', 'active', 'closed', 'paused']).optional(),
    salary: zod_1.z
        .object({
        min: zod_1.z.number().default(0),
        max: zod_1.z.number().default(0),
        currency: zod_1.z.string().default('USD'),
    })
        .optional(),
    skills: zod_1.z.array(zod_1.z.string()).default([]),
    aiConfig: zod_1.z
        .object({
        minScore: zod_1.z.number().default(60),
        autoScreen: zod_1.z.boolean().default(false),
        autoAssessment: zod_1.z.boolean().default(false),
    })
        .optional(),
});
const generateDescriptionSchema = zod_1.z.object({
    title: zod_1.z.string().min(1),
    department: zod_1.z.string().default('General'),
    experience: zod_1.z.string().optional(),
    skills: zod_1.z.array(zod_1.z.string()).default([]),
});
// POST /api/jobs/generate-description
router.post('/generate-description', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = generateDescriptionSchema.safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    const organizationId = await (0, organization_1.resolveOrgId)(req.user);
    if (organizationId) {
        await (0, orgSettings_1.requireOrgFeature)(organizationId, 'aiEnabled');
    }
    const generated = await (0, aiService_1.generateJobDescription)(parsed.data.title, parsed.data.department, parsed.data.experience, parsed.data.skills);
    res.json({ success: true, data: generated });
}));
// GET /api/jobs
router.get('/', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const organizationId = await (0, organization_1.resolveOrgId)(req.user);
    if (!organizationId) {
        return res.json({
            success: true,
            data: [],
            pagination: { page: 1, limit: 20, total: 0, pages: 0 },
        });
    }
    const { status, department, search, page = '1', limit = '20' } = req.query;
    const filter = {
        organizationId,
    };
    if (status)
        filter.status = status;
    if (department)
        filter.department = department;
    if (search) {
        filter.$or = [
            { title: { $regex: search, $options: 'i' } },
            { description: { $regex: search, $options: 'i' } },
        ];
    }
    const pageNum = parseInt(page, 10);
    const limitNum = parseInt(limit, 10);
    const skip = (pageNum - 1) * limitNum;
    const [jobs, total] = await Promise.all([
        Job_1.Job.find(filter)
            .populate('recruiterId', 'name email')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limitNum),
        Job_1.Job.countDocuments(filter),
    ]);
    const enrichedJobs = await enrichJobsWithCounts(jobs);
    res.json({
        success: true,
        data: enrichedJobs,
        pagination: {
            page: pageNum,
            limit: limitNum,
            total,
            pages: Math.ceil(total / limitNum),
        },
    });
}));
// POST /api/jobs
router.post('/', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = jobSchema.safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    const organizationId = await (0, organization_1.resolveOrgId)(req.user, true);
    if (!organizationId) {
        throw new errorHandler_1.CustomError('User account not found', 404);
    }
    await (0, orgSettings_1.checkOrgJobLimit)(organizationId);
    const job = new Job_1.Job({
        ...parsed.data,
        organizationId,
        recruiterId: req.user.userId,
    });
    await job.save();
    await (0, orgSettings_1.syncOrgJobCount)(organizationId);
    res.status(201).json({ success: true, data: job });
}));
// GET /api/jobs/:id
router.get('/:id', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const organizationId = await (0, organization_1.resolveOrgId)(req.user);
    if (!organizationId)
        throw new errorHandler_1.CustomError('Job not found', 404);
    const job = await Job_1.Job.findOne({
        _id: req.params.id,
        organizationId,
    }).populate('recruiterId', 'name email avatar');
    if (!job) {
        throw new errorHandler_1.CustomError('Job not found', 404);
    }
    const [data] = await enrichJobsWithCounts([job]);
    res.json({ success: true, data });
}));
// PUT /api/jobs/:id
router.put('/:id', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = jobSchema.partial().safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    const organizationId = await (0, organization_1.resolveOrgId)(req.user);
    if (!organizationId)
        throw new errorHandler_1.CustomError('Job not found', 404);
    const existingJob = await Job_1.Job.findOne({ _id: req.params.id, organizationId });
    if (!existingJob) {
        throw new errorHandler_1.CustomError('Job not found', 404);
    }
    if (existingJob.status === 'closed' && parsed.data.status && parsed.data.status !== 'closed') {
        await (0, orgSettings_1.checkOrgJobLimit)(organizationId);
    }
    const job = await Job_1.Job.findOneAndUpdate({ _id: req.params.id, organizationId }, { $set: parsed.data }, { new: true, runValidators: true });
    if (!job) {
        throw new errorHandler_1.CustomError('Job not found', 404);
    }
    if (parsed.data.status !== undefined) {
        await (0, orgSettings_1.syncOrgJobCount)(organizationId);
    }
    const [data] = await enrichJobsWithCounts([job]);
    res.json({ success: true, data });
}));
// DELETE /api/jobs/:id (soft delete)
router.delete('/:id', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const organizationId = await (0, organization_1.resolveOrgId)(req.user);
    if (!organizationId)
        throw new errorHandler_1.CustomError('Job not found', 404);
    const job = await Job_1.Job.findOneAndUpdate({ _id: req.params.id, organizationId }, { $set: { status: 'closed', closedAt: new Date() } }, { new: true });
    if (!job) {
        throw new errorHandler_1.CustomError('Job not found', 404);
    }
    await (0, orgSettings_1.syncOrgJobCount)(organizationId);
    res.json({ success: true, message: 'Job closed successfully', data: job });
}));
// GET /api/jobs/:id/applications
router.get('/:id/applications', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const organizationId = await (0, organization_1.resolveOrgId)(req.user);
    if (!organizationId)
        throw new errorHandler_1.CustomError('Job not found', 404);
    const job = await Job_1.Job.findOne({
        _id: req.params.id,
        organizationId,
    });
    if (!job) {
        throw new errorHandler_1.CustomError('Job not found', 404);
    }
    const { page = '1', limit = '20', stage } = req.query;
    const pageNum = parseInt(page, 10);
    const limitNum = parseInt(limit, 10);
    const skip = (pageNum - 1) * limitNum;
    const filter = { jobId: req.params.id };
    if (stage)
        filter.stage = stage;
    const [applications, total] = await Promise.all([
        Application_1.Application.find(filter)
            .populate('candidateId', 'name email avatar')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limitNum),
        Application_1.Application.countDocuments(filter),
    ]);
    const enriched = applications.map((app) => ({
        ...app.toObject(),
        assessmentStatus: (0, assessmentHelpers_1.deriveAssessmentStatus)(app),
    }));
    res.json({
        success: true,
        data: enriched,
        pagination: {
            page: pageNum,
            limit: limitNum,
            total,
            pages: Math.ceil(total / limitNum),
        },
    });
}));
// POST /api/jobs/:id/publish
router.post('/:id/publish', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const organizationId = await (0, organization_1.resolveOrgId)(req.user);
    if (!organizationId)
        throw new errorHandler_1.CustomError('Job not found', 404);
    const existingJob = await Job_1.Job.findOne({ _id: req.params.id, organizationId });
    if (!existingJob) {
        throw new errorHandler_1.CustomError('Job not found', 404);
    }
    if (existingJob.status === 'closed') {
        await (0, orgSettings_1.checkOrgJobLimit)(organizationId);
    }
    const job = await Job_1.Job.findOneAndUpdate({ _id: req.params.id, organizationId }, { $set: { status: 'active' } }, { new: true });
    if (!job) {
        throw new errorHandler_1.CustomError('Job not found', 404);
    }
    await (0, orgSettings_1.syncOrgJobCount)(organizationId);
    res.json({ success: true, message: 'Job published', data: job });
}));
exports.default = router;
//# sourceMappingURL=jobs.js.map