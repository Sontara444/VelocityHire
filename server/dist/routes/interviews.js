"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const Interview_1 = require("../models/Interview");
const Application_1 = require("../models/Application");
const Job_1 = require("../models/Job");
const auth_1 = require("../middleware/auth");
const errorHandler_1 = require("../middleware/errorHandler");
const organization_1 = require("../utils/organization");
const router = (0, express_1.Router)();
router.use(auth_1.authMiddleware);
const scheduleSchema = zod_1.z.object({
    applicationId: zod_1.z.string(),
    candidateId: zod_1.z.string(),
    jobId: zod_1.z.string(),
    type: zod_1.z.enum(['ai', 'human', 'panel']),
    scheduledAt: zod_1.z.string().optional(),
    questions: zod_1.z
        .array(zod_1.z.object({
        id: zod_1.z.string(),
        text: zod_1.z.string(),
    }))
        .default([]),
});
const completeSchema = zod_1.z.object({
    aiScores: zod_1.z
        .object({
        communication: zod_1.z.number().min(0).max(100),
        technical: zod_1.z.number().min(0).max(100),
        behavioral: zod_1.z.number().min(0).max(100),
        overall: zod_1.z.number().min(0).max(100),
        confidence: zod_1.z.number().min(0).max(100),
    })
        .optional(),
    transcriptUrl: zod_1.z.string().optional(),
    recordingUrl: zod_1.z.string().optional(),
    proctoringReport: zod_1.z
        .object({
        riskScore: zod_1.z.number(),
        riskLevel: zod_1.z.enum(['low', 'medium', 'high']),
        faceDetectionRate: zod_1.z.number(),
        tabSwitches: zod_1.z.number(),
        events: zod_1.z
            .array(zod_1.z.object({
            time: zod_1.z.number(),
            event: zod_1.z.string(),
            severity: zod_1.z.enum(['low', 'medium', 'high']),
        }))
            .default([]),
        identityVerified: zod_1.z.boolean(),
    })
        .optional(),
    feedback: zod_1.z.string().optional(),
    duration: zod_1.z.number().optional(),
    answers: zod_1.z
        .array(zod_1.z.object({
        id: zod_1.z.string(),
        text: zod_1.z.string().optional(),
        answer: zod_1.z.string(),
        score: zod_1.z.number().optional(),
    }))
        .optional(),
});
// GET /api/interviews
router.get('/', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const { status, candidateId, jobId, page = '1', limit = '20' } = req.query;
    const filter = {};
    if (req.user.role === 'candidate') {
        filter.candidateId = req.user.userId;
    }
    else {
        const organizationId = await (0, organization_1.resolveOrgId)(req.user);
        if (!organizationId) {
            return res.json({
                success: true,
                data: [],
                pagination: { page: 1, limit: 20, total: 0, pages: 0 },
            });
        }
        const orgJobIds = await Job_1.Job.find({ organizationId }).distinct('_id');
        filter.jobId = jobId ? jobId : { $in: orgJobIds };
    }
    if (status)
        filter.status = status;
    if (candidateId && req.user.role !== 'candidate')
        filter.candidateId = candidateId;
    if (jobId && req.user.role === 'candidate')
        filter.jobId = jobId;
    const pageNum = parseInt(page, 10);
    const limitNum = parseInt(limit, 10);
    const skip = (pageNum - 1) * limitNum;
    const [interviews, total] = await Promise.all([
        Interview_1.Interview.find(filter)
            .populate('candidateId', 'name email avatar')
            .populate('jobId', 'title department')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limitNum),
        Interview_1.Interview.countDocuments(filter),
    ]);
    res.json({
        success: true,
        data: interviews,
        pagination: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) },
    });
}));
// POST /api/interviews
router.post('/', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = scheduleSchema.safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    const interview = new Interview_1.Interview({
        ...parsed.data,
        scheduledAt: parsed.data.scheduledAt ? new Date(parsed.data.scheduledAt) : undefined,
        status: 'scheduled',
    });
    await interview.save();
    // Update application stage
    await Application_1.Application.findByIdAndUpdate(parsed.data.applicationId, {
        $set: { stage: 'interview' },
        $push: {
            stageHistory: {
                stage: 'interview',
                changedAt: new Date(),
                changedBy: req.user.userId,
            },
        },
    });
    res.status(201).json({ success: true, data: interview });
}));
// GET /api/interviews/:id
router.get('/:id', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const query = { _id: req.params.id };
    if (req.user.role === 'candidate') {
        query.candidateId = req.user.userId;
    }
    const interview = await Interview_1.Interview.findOne(query)
        .populate('candidateId', 'name email avatar')
        .populate('jobId', 'title department location')
        .populate('applicationId');
    if (!interview) {
        throw new errorHandler_1.CustomError('Interview not found', 404);
    }
    res.json({ success: true, data: interview });
}));
// PUT /api/interviews/:id
router.put('/:id', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const interview = await Interview_1.Interview.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true, runValidators: true });
    if (!interview) {
        throw new errorHandler_1.CustomError('Interview not found', 404);
    }
    res.json({ success: true, data: interview });
}));
// DELETE /api/interviews/:id
router.delete('/:id', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const interview = await Interview_1.Interview.findByIdAndUpdate(req.params.id, { $set: { status: 'cancelled' } }, { new: true });
    if (!interview) {
        throw new errorHandler_1.CustomError('Interview not found', 404);
    }
    res.json({ success: true, message: 'Interview cancelled' });
}));
// POST /api/interviews/:id/start
router.post('/:id/start', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const query = { _id: req.params.id };
    if (req.user.role === 'candidate') {
        query.candidateId = req.user.userId;
    }
    const interview = await Interview_1.Interview.findOneAndUpdate(query, {
        $set: {
            status: 'in_progress',
            startedAt: new Date(),
        },
    }, { new: true });
    if (!interview) {
        throw new errorHandler_1.CustomError('Interview not found', 404);
    }
    res.json({ success: true, data: interview });
}));
// POST /api/interviews/:id/complete
router.post('/:id/complete', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = completeSchema.safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    const { aiScores, transcriptUrl, recordingUrl, proctoringReport, feedback, duration, answers } = parsed.data;
    const query = { _id: req.params.id };
    if (req.user.role === 'candidate') {
        query.candidateId = req.user.userId;
    }
    const existing = await Interview_1.Interview.findOne(query);
    if (!existing) {
        throw new errorHandler_1.CustomError('Interview not found', 404);
    }
    const updateData = {
        status: 'completed',
        completedAt: new Date(),
    };
    if (aiScores)
        updateData.aiScores = aiScores;
    if (transcriptUrl)
        updateData.transcriptUrl = transcriptUrl;
    if (recordingUrl)
        updateData.recordingUrl = recordingUrl;
    if (proctoringReport)
        updateData.proctoringReport = proctoringReport;
    if (feedback)
        updateData.feedback = feedback;
    if (duration !== undefined)
        updateData.duration = duration;
    if (answers && answers.length > 0) {
        const existingTextById = new Map(existing.questions.map((q) => [q.id, q.text]));
        updateData.questions = answers.map((a) => ({
            id: a.id,
            text: a.text || existingTextById.get(a.id) || 'Interview Question',
            answer: a.answer,
            score: a.score,
        }));
    }
    const interview = await Interview_1.Interview.findByIdAndUpdate(req.params.id, { $set: updateData }, { new: true });
    if (!interview) {
        throw new errorHandler_1.CustomError('Interview not found', 404);
    }
    // Update application interview score & overall average
    if (aiScores?.overall) {
        const appDoc = await Application_1.Application.findById(interview.applicationId);
        if (appDoc) {
            const parts = [appDoc.scores?.resume, appDoc.scores?.assessment, aiScores.overall].filter((n) => typeof n === 'number' && n > 0);
            const overall = parts.length > 0
                ? Math.round(parts.reduce((s, n) => s + n, 0) / parts.length)
                : aiScores.overall;
            appDoc.scores = {
                ...appDoc.scores,
                interview: aiScores.overall,
                overall,
            };
            await appDoc.save();
        }
    }
    res.json({ success: true, data: interview });
}));
// GET /api/interviews/:id/transcript
router.get('/:id/transcript', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const query = { _id: req.params.id };
    if (req.user.role === 'candidate') {
        query.candidateId = req.user.userId;
    }
    const interview = await Interview_1.Interview.findOne(query).select('transcriptUrl questions status completedAt');
    if (!interview) {
        throw new errorHandler_1.CustomError('Interview not found', 404);
    }
    if (interview.status !== 'completed') {
        throw new errorHandler_1.CustomError('Transcript not available until interview is completed', 400);
    }
    res.json({
        success: true,
        data: {
            transcriptUrl: interview.transcriptUrl,
            questions: interview.questions,
            completedAt: interview.completedAt,
        },
    });
}));
const proctoringActionSchema = zod_1.z.object({
    status: zod_1.z.enum(['pending', 'cleared', 'flagged']),
    note: zod_1.z.string().optional(),
    advanceStage: zod_1.z.string().optional(),
});
// PATCH /api/interviews/:id/proctoring
router.patch('/:id/proctoring', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = proctoringActionSchema.safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    const update = {
        proctoringStatus: parsed.data.status,
    };
    if (parsed.data.note !== undefined) {
        update.proctoringNote = parsed.data.note;
    }
    const interview = await Interview_1.Interview.findByIdAndUpdate(req.params.id, { $set: update }, { new: true });
    if (!interview) {
        throw new errorHandler_1.CustomError('Interview not found', 404);
    }
    if (parsed.data.status === 'cleared' && parsed.data.advanceStage) {
        await Application_1.Application.findByIdAndUpdate(interview.applicationId, {
            $set: { stage: parsed.data.advanceStage },
            $push: {
                stageHistory: {
                    stage: parsed.data.advanceStage,
                    changedAt: new Date(),
                    changedBy: req.user.userId,
                },
            },
        });
    }
    res.json({ success: true, data: interview });
}));
// GET /api/interviews/:id/proctoring-report
router.get('/:id/proctoring-report', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const interview = await Interview_1.Interview.findById(req.params.id).select('proctoringReport candidateId jobId completedAt');
    if (!interview) {
        throw new errorHandler_1.CustomError('Interview not found', 404);
    }
    res.json({
        success: true,
        data: {
            proctoringReport: interview.proctoringReport,
            candidateId: interview.candidateId,
            jobId: interview.jobId,
            completedAt: interview.completedAt,
        },
    });
}));
exports.default = router;
//# sourceMappingURL=interviews.js.map