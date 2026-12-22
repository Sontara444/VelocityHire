"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const Application_1 = require("../models/Application");
const Job_1 = require("../models/Job");
const User_1 = require("../models/User");
const auth_1 = require("../middleware/auth");
const errorHandler_1 = require("../middleware/errorHandler");
const router = (0, express_1.Router)();
router.use(auth_1.authMiddleware);
const applySchema = zod_1.z.object({
    jobId: zod_1.z.string().min(1),
    resumeUrl: zod_1.z.string().trim().optional(),
    resumeText: zod_1.z.string().optional(),
    resumeFilename: zod_1.z.string().trim().optional(),
    coverLetter: zod_1.z.string().trim().optional(),
    source: zod_1.z.string().trim().optional(),
});
// POST /api/applications — candidate applies to an active job
router.post('/', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = applySchema.safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    const { jobId, resumeUrl, resumeText, resumeFilename, coverLetter, source } = parsed.data;
    const job = await Job_1.Job.findOne({ _id: jobId, status: 'active' });
    if (!job) {
        throw new errorHandler_1.CustomError('Active job not found', 404);
    }
    const existing = await Application_1.Application.findOne({
        candidateId: req.user.userId,
        jobId: job._id,
    });
    if (existing) {
        throw new errorHandler_1.CustomError('You have already applied to this position', 409);
    }
    const candidateUser = await User_1.User.findById(req.user.userId).select('resumeUrl resumeText resumeFilename');
    const finalResumeUrl = resumeUrl || candidateUser?.resumeUrl || undefined;
    const finalResumeText = resumeText !== undefined ? resumeText : candidateUser?.resumeText || undefined;
    const finalResumeFilename = resumeFilename || candidateUser?.resumeFilename || undefined;
    const application = await Application_1.Application.create({
        candidateId: req.user.userId,
        jobId: job._id,
        organizationId: job.organizationId,
        stage: 'applied',
        resumeUrl: finalResumeUrl,
        resumeText: finalResumeText,
        resumeFilename: finalResumeFilename,
        coverLetter: coverLetter || undefined,
        source: source || 'Direct Apply',
        stageHistory: [
            {
                stage: 'applied',
                changedAt: new Date(),
                changedBy: req.user.userId,
            },
        ],
    });
    await Job_1.Job.findByIdAndUpdate(job._id, { $inc: { applicantCount: 1 } });
    const populated = await Application_1.Application.findById(application._id)
        .populate('jobId', 'title department location type status');
    res.status(201).json({ success: true, data: populated });
}));
// GET /api/applications/me — candidate sees their own applications
router.get('/me', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const applications = await Application_1.Application.find({ candidateId: req.user.userId })
        .populate('jobId', 'title department location type status')
        .sort({ createdAt: -1 })
        .limit(20);
    res.json({ success: true, data: applications });
}));
// GET /api/applications/:id — candidate sees a single application (must own it)
router.get('/:id', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const application = await Application_1.Application.findOne({
        _id: req.params.id,
        candidateId: req.user.userId,
    })
        .populate('jobId', 'title department location type status skills description requirements')
        .populate('notes.recruiterId', 'name avatar')
        .populate('stageHistory.changedBy', 'name');
    if (!application) {
        throw new errorHandler_1.CustomError('Application not found', 404);
    }
    res.json({ success: true, data: application });
}));
exports.default = router;
//# sourceMappingURL=applications.js.map