"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const Interview_1 = require("../models/Interview");
const Application_1 = require("../models/Application");
const Job_1 = require("../models/Job");
const User_1 = require("../models/User");
const auth_1 = require("../middleware/auth");
const errorHandler_1 = require("../middleware/errorHandler");
const organization_1 = require("../utils/organization");
const aiService_1 = require("../services/aiService");
const emailService_1 = require("../services/emailService");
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
    const [cand, job] = await Promise.all([
        User_1.User.findById(parsed.data.candidateId).select('email'),
        Job_1.Job.findById(parsed.data.jobId).select('title'),
    ]);
    await (0, emailService_1.notifyUser)({
        userId: parsed.data.candidateId,
        type: 'interview',
        title: `Interview Scheduled — ${job?.title || 'Position'}`,
        message: `Your ${parsed.data.type.toUpperCase()} interview${interview.scheduledAt ? ` is scheduled for ${interview.scheduledAt.toLocaleString()}` : ' is ready'}.`,
        link: `/candidate/interview/${interview._id}`,
        emailTo: cand?.email,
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
// POST /api/interviews/:id/ai-evaluate — grade completed interview transcript with AI/fallback
router.post('/:id/ai-evaluate', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const interview = await Interview_1.Interview.findById(req.params.id)
        .populate('jobId', 'title description skills requirements')
        .populate('candidateId', 'name');
    if (!interview) {
        throw new errorHandler_1.CustomError('Interview not found', 404);
    }
    const job = interview.jobId;
    const cand = interview.candidateId;
    const qaLines = (interview.questions ?? []).map((q, i) => `Q${i + 1}: ${q.text}\nA${i + 1}: ${q.answer || '(No written response recorded)'}`);
    const transcript = [
        `Candidate: ${cand?.name ?? 'Candidate'}`,
        `Role: ${job?.title ?? 'Open Role'}`,
        ...qaLines,
        interview.feedback ? `Existing Notes: ${interview.feedback}` : '',
    ]
        .filter(Boolean)
        .join('\n\n');
    const answered = (interview.questions ?? []).filter((q) => (q.answer || '').trim().length > 0);
    const totalQ = Math.max(1, (interview.questions ?? []).length);
    const avgChars = answered.length > 0
        ? answered.reduce((s, q) => s + (q.answer || '').trim().length, 0) / answered.length
        : 0;
    const allAnswerText = answered.map((q) => (q.answer || '').toLowerCase()).join(' ');
    const jobSkills = job?.skills ?? [];
    const matchedSkills = jobSkills.filter((s) => allAnswerText.includes(s.toLowerCase()));
    const comm = Math.min(95, Math.max(58, Math.round(62 + (answered.length / totalQ) * 18 + Math.min(15, avgChars / 15))));
    const tech = Math.min(96, Math.max(55, Math.round(60 + (jobSkills.length > 0 ? (matchedSkills.length / jobSkills.length) * 28 : 18) + (answered.length / totalQ) * 8)));
    const behav = Math.min(95, Math.max(60, Math.round(64 + (answered.length / totalQ) * 20 + Math.min(10, avgChars / 20))));
    const conf = Math.min(94, Math.max(60, Math.round((comm + behav) / 2)));
    const overall = Math.round((comm + tech + behav + conf) / 4);
    let evaluation = {
        scores: {
            communication: comm,
            technical: tech,
            behavioral: behav,
            confidence: conf,
            overall,
        },
        insights: [
            `Answered ${answered.length} of ${totalQ} interview prompts`,
            matchedSkills.length > 0
                ? `Referenced role skills: ${matchedSkills.join(', ')}`
                : 'Responses reviewed for structure and clarity',
        ],
        strengths: [
            answered.length >= Math.ceil(totalQ / 2)
                ? 'Consistent engagement across interview questions'
                : 'Completed interview session',
            ...(matchedSkills.length > 0 ? [`Demonstrated familiarity with ${matchedSkills.slice(0, 3).join(', ')}`] : []),
        ],
        areasForImprovement: answered.length < totalQ
            ? ['Provide written/verbal answers for all prompts']
            : ['Follow up on system depth in final panel round'],
        recommendation: overall >= 85 ? 'Strong Hire' : overall >= 72 ? 'Hire' : 'Maybe',
    };
    if ((0, aiService_1.hasConfiguredKey)('ANTHROPIC_API_KEY')) {
        try {
            const jobDesc = `${job?.title ?? ''}\n${job?.description ?? ''}\nSkills: ${jobSkills.join(', ')}`;
            evaluation = await (0, aiService_1.analyzeInterview)(transcript, jobDesc);
        }
        catch {
            // Fallback to deterministic grading
        }
    }
    interview.aiScores = evaluation.scores;
    interview.status = 'completed';
    interview.completedAt = interview.completedAt ?? new Date();
    interview.feedback = `${evaluation.recommendation} — ${evaluation.insights.join('. ')}.`;
    await interview.save();
    const appDoc = await Application_1.Application.findById(interview.applicationId);
    if (appDoc) {
        const parts = [appDoc.scores?.resume, appDoc.scores?.assessment, evaluation.scores.overall].filter((n) => typeof n === 'number' && n > 0);
        appDoc.scores = {
            ...appDoc.scores,
            interview: evaluation.scores.overall,
            overall: parts.length > 0
                ? Math.round(parts.reduce((s, n) => s + n, 0) / parts.length)
                : evaluation.scores.overall,
        };
        await appDoc.save();
    }
    res.json({ success: true, data: { interview, evaluation } });
}));
exports.default = router;
//# sourceMappingURL=interviews.js.map