"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const mongoose_1 = __importDefault(require("mongoose"));
const zod_1 = require("zod");
const Interview_1 = require("../models/Interview");
const Application_1 = require("../models/Application");
const Job_1 = require("../models/Job");
const User_1 = require("../models/User");
const auth_1 = require("../middleware/auth");
const errorHandler_1 = require("../middleware/errorHandler");
const organization_1 = require("../utils/organization");
const jobCounters_1 = require("../utils/jobCounters");
const aiService_1 = require("../services/aiService");
const emailService_1 = require("../services/emailService");
const orgSettings_1 = require("../utils/orgSettings");
const router = (0, express_1.Router)();
router.use(auth_1.authMiddleware);
const STAGE_RANK = {
    applied: 0,
    screened: 1,
    assessment: 2,
    interview: 3,
    shortlisted: 4,
    hired: 5,
};
async function findAuthorizedInterview(interviewId, jwtUser, populateOptions) {
    if (!mongoose_1.default.Types.ObjectId.isValid(interviewId)) {
        throw new errorHandler_1.CustomError('Interview not found', 404);
    }
    if (jwtUser.role === 'candidate') {
        let q = Interview_1.Interview.findOne({ _id: interviewId, candidateId: jwtUser.userId });
        if (populateOptions) {
            for (const pop of populateOptions) {
                q = pop.select ? q.populate(pop.path, pop.select) : q.populate(pop.path);
            }
        }
        const doc = await q;
        if (!doc)
            throw new errorHandler_1.CustomError('Interview not found', 404);
        return doc;
    }
    const organizationId = await (0, organization_1.resolveOrgId)(jwtUser);
    if (!organizationId) {
        throw new errorHandler_1.CustomError('Interview not found', 404);
    }
    let q = Interview_1.Interview.findById(interviewId);
    if (populateOptions) {
        for (const pop of populateOptions) {
            q = pop.select ? q.populate(pop.path, pop.select) : q.populate(pop.path);
        }
    }
    const doc = await q;
    if (!doc) {
        throw new errorHandler_1.CustomError('Interview not found', 404);
    }
    const rawJobId = doc.jobId && typeof doc.jobId === 'object' && '_id' in doc.jobId
        ? doc.jobId._id
        : doc.jobId;
    const rawAppId = doc.applicationId &&
        typeof doc.applicationId === 'object' &&
        '_id' in doc.applicationId
        ? doc.applicationId._id
        : doc.applicationId;
    const [ownsJob, ownsApp] = await Promise.all([
        rawJobId ? Job_1.Job.exists({ _id: rawJobId, organizationId }) : Promise.resolve(null),
        rawAppId ? Application_1.Application.exists({ _id: rawAppId, organizationId }) : Promise.resolve(null),
    ]);
    if (!ownsJob && !ownsApp) {
        throw new errorHandler_1.CustomError('Interview not found', 404);
    }
    return doc;
}
async function syncApplicationInterviewScore(applicationId, interviewScore) {
    if (!applicationId)
        return;
    const appDoc = await Application_1.Application.findById(applicationId);
    if (!appDoc)
        return;
    const parts = [appDoc.scores?.resume, appDoc.scores?.assessment, interviewScore].filter((n) => typeof n === 'number' && n > 0);
    appDoc.scores = {
        ...appDoc.scores,
        interview: interviewScore,
        overall: parts.length > 0
            ? Math.round(parts.reduce((s, n) => s + n, 0) / parts.length)
            : interviewScore,
    };
    await appDoc.save();
}
async function notifyCandidateForInterview(opts) {
    const candidateId = String(opts.candidateId);
    const [cand, job] = await Promise.all([
        User_1.User.findById(candidateId).select('email'),
        opts.jobTitle
            ? Promise.resolve({ title: opts.jobTitle })
            : Job_1.Job.findById(String(opts.jobId)).select('title'),
    ]);
    await (0, emailService_1.notifyUser)({
        userId: candidateId,
        type: 'interview',
        title: `${opts.titlePrefix} — ${job?.title || 'Position'}`,
        message: opts.message,
        link: opts.link,
        emailTo: cand?.email,
        respectPreferences: false,
        ctaLabel: opts.ctaLabel ?? 'View Interview',
        eventKey: opts.eventKey,
    });
}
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
        if (jobId) {
            const ownsRequestedJob = orgJobIds.some((id) => String(id) === String(jobId));
            if (!ownsRequestedJob) {
                return res.json({
                    success: true,
                    data: [],
                    pagination: { page: 1, limit: 20, total: 0, pages: 0 },
                });
            }
            filter.jobId = jobId;
        }
        else {
            filter.jobId = { $in: orgJobIds };
        }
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
const updateInterviewSchema = zod_1.z.object({
    type: zod_1.z.enum(['ai', 'human', 'panel']).optional(),
    scheduledAt: zod_1.z.string().optional(),
    status: zod_1.z.enum(['scheduled', 'in_progress', 'completed', 'cancelled']).optional(),
    questions: scheduleSchema.shape.questions.optional(),
    feedback: zod_1.z.string().optional(),
    duration: zod_1.z.number().optional(),
});
// POST /api/interviews
router.post('/', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = scheduleSchema.safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    const organizationId = await (0, organization_1.resolveOrgId)(req.user);
    if (!organizationId) {
        throw new errorHandler_1.CustomError('Application not found', 404);
    }
    const [appDoc, jobDoc] = await Promise.all([
        Application_1.Application.findOne({ _id: parsed.data.applicationId, organizationId }),
        Job_1.Job.findOne({ _id: parsed.data.jobId, organizationId }).select('title'),
    ]);
    if (!appDoc ||
        !jobDoc ||
        String(appDoc.jobId) !== String(jobDoc._id) ||
        String(appDoc.candidateId) !== String(parsed.data.candidateId)) {
        throw new errorHandler_1.CustomError('Application or job not found in your organization', 404);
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
    await (0, jobCounters_1.syncJobCounters)(jobDoc._id);
    await notifyCandidateForInterview({
        candidateId: parsed.data.candidateId,
        jobId: jobDoc._id,
        jobTitle: jobDoc.title,
        titlePrefix: 'Interview Scheduled',
        message: `Your ${parsed.data.type.toUpperCase()} interview${interview.scheduledAt ? ` is scheduled for ${interview.scheduledAt.toLocaleString()}` : ' is ready'}.`,
        link: `/candidate/interview/${interview._id}`,
        ctaLabel: 'Open Interview',
        eventKey: `iv-scheduled:${interview._id}`,
    });
    res.status(201).json({ success: true, data: interview });
}));
// GET /api/interviews/:id
router.get('/:id', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const interview = await findAuthorizedInterview(req.params.id, req.user, [
        { path: 'candidateId', select: 'name email avatar' },
        { path: 'jobId', select: 'title department location' },
        { path: 'applicationId' },
    ]);
    res.json({ success: true, data: interview });
}));
// PUT /api/interviews/:id
router.put('/:id', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = updateInterviewSchema.safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    const existing = await findAuthorizedInterview(req.params.id, req.user);
    const updateData = { ...parsed.data };
    if (parsed.data.scheduledAt !== undefined) {
        updateData.scheduledAt = new Date(parsed.data.scheduledAt);
    }
    const interview = await Interview_1.Interview.findByIdAndUpdate(req.params.id, { $set: updateData }, { new: true, runValidators: true });
    if (!interview) {
        throw new errorHandler_1.CustomError('Interview not found', 404);
    }
    const prevTime = existing.scheduledAt ? new Date(existing.scheduledAt).getTime() : null;
    const nextTime = interview.scheduledAt ? new Date(interview.scheduledAt).getTime() : null;
    const scheduleActuallyChanged = prevTime !== nextTime || existing.type !== interview.type;
    const justCancelled = existing.status !== 'cancelled' && interview.status === 'cancelled';
    if (justCancelled) {
        await notifyCandidateForInterview({
            candidateId: interview.candidateId,
            jobId: interview.jobId,
            titlePrefix: 'Interview Cancelled',
            message: `Your ${interview.type.toUpperCase()} interview${interview.scheduledAt ? ` scheduled for ${interview.scheduledAt.toLocaleString()}` : ''} has been cancelled.`,
            link: `/candidate/interview`,
            ctaLabel: 'View Interviews',
            eventKey: `iv-cancelled:${interview._id}`,
        });
    }
    else if (scheduleActuallyChanged &&
        interview.status !== 'completed' &&
        interview.status !== 'cancelled') {
        await notifyCandidateForInterview({
            candidateId: interview.candidateId,
            jobId: interview.jobId,
            titlePrefix: 'Interview Rescheduled',
            message: `Your ${interview.type.toUpperCase()} interview${interview.scheduledAt ? ` has been rescheduled to ${interview.scheduledAt.toLocaleString()}` : ' details have been updated'}.`,
            link: `/candidate/interview/${interview._id}`,
            ctaLabel: 'Open Interview',
            eventKey: `iv-rescheduled:${interview._id}:${interview.type}:${nextTime ?? 'none'}`,
        });
    }
    res.json({ success: true, data: interview });
}));
// DELETE /api/interviews/:id
router.delete('/:id', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const existing = await findAuthorizedInterview(req.params.id, req.user);
    const interview = await Interview_1.Interview.findByIdAndUpdate(req.params.id, { $set: { status: 'cancelled' } }, { new: true });
    if (!interview) {
        throw new errorHandler_1.CustomError('Interview not found', 404);
    }
    if (existing.status !== 'cancelled') {
        await notifyCandidateForInterview({
            candidateId: interview.candidateId,
            jobId: interview.jobId,
            titlePrefix: 'Interview Cancelled',
            message: `Your ${interview.type.toUpperCase()} interview${interview.scheduledAt ? ` scheduled for ${interview.scheduledAt.toLocaleString()}` : ''} has been cancelled.`,
            link: `/candidate/interview`,
            ctaLabel: 'View Interviews',
            eventKey: `iv-cancelled:${interview._id}`,
        });
    }
    res.json({ success: true, message: 'Interview cancelled' });
}));
// POST /api/interviews/:id/start
router.post('/:id/start', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    await findAuthorizedInterview(req.params.id, req.user);
    const interview = await Interview_1.Interview.findByIdAndUpdate(req.params.id, {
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
    const existing = await findAuthorizedInterview(req.params.id, req.user, [
        { path: 'jobId', select: 'title description skills requirements recruiterId organizationId' },
        { path: 'candidateId', select: 'name' },
    ]);
    const updateData = {
        status: 'completed',
        completedAt: new Date(),
    };
    if (transcriptUrl)
        updateData.transcriptUrl = transcriptUrl;
    if (recordingUrl)
        updateData.recordingUrl = recordingUrl;
    if (proctoringReport)
        updateData.proctoringReport = proctoringReport;
    if (duration !== undefined)
        updateData.duration = duration;
    let finalQuestions = (existing.questions ?? []).map((q) => ({
        id: q.id,
        text: q.text,
        answer: q.answer,
        score: q.score,
    }));
    if (answers && answers.length > 0) {
        const existingTextById = new Map(existing.questions.map((q) => [q.id, q.text]));
        finalQuestions = answers.map((a) => ({
            id: a.id,
            text: a.text || existingTextById.get(a.id) || 'Interview Question',
            answer: a.answer,
            score: a.score,
        }));
    }
    if (req.user.role === 'candidate') {
        // Never trust client-submitted scores; evaluate AI interviews server-side
        if (existing.type === 'ai') {
            const job = existing.jobId;
            const cand = existing.candidateId;
            const evaluation = await (0, aiService_1.evaluateInterviewAnswers)({
                candidateName: cand?.name,
                questions: finalQuestions,
                jobContext: {
                    title: job?.title,
                    description: job?.description,
                    skills: job?.skills,
                    requirements: job?.requirements,
                },
            });
            updateData.aiScores = evaluation.scores;
            updateData.feedback = `${evaluation.recommendation} — ${evaluation.insights.join('. ')}.`;
            if (evaluation.questionScores) {
                finalQuestions = finalQuestions.map((q, i) => ({
                    ...q,
                    score: evaluation.questionScores?.[i] ?? q.score,
                }));
            }
        }
    }
    else {
        if (aiScores)
            updateData.aiScores = aiScores;
        if (feedback)
            updateData.feedback = feedback;
    }
    updateData.questions = finalQuestions;
    const interview = await Interview_1.Interview.findByIdAndUpdate(req.params.id, { $set: updateData }, { new: true });
    if (!interview) {
        throw new errorHandler_1.CustomError('Interview not found', 404);
    }
    if (interview.aiScores?.overall) {
        await syncApplicationInterviewScore(interview.applicationId, interview.aiScores.overall);
    }
    if (req.user.role === 'candidate') {
        try {
            const job = existing.jobId;
            const cand = existing.candidateId;
            const candName = cand?.name || 'Candidate';
            const jobTitle = job?.title || 'Open Role';
            const rec = job?.recruiterId
                ? await User_1.User.findById(job.recruiterId).select('email preferences isActive').lean()
                : job?.organizationId
                    ? await User_1.User.findOne({
                        organizationId: job.organizationId,
                        role: { $in: ['recruiter', 'admin'] },
                        isActive: true,
                    })
                        .select('email preferences isActive')
                        .lean()
                    : null;
            if (rec && rec.isActive !== false) {
                const wantsEmail = rec.preferences?.notifications?.interviewScheduled !== false;
                await (0, emailService_1.notifyUser)({
                    userId: rec._id,
                    type: 'interview',
                    title: `Interview Completed — ${candName}`,
                    message: `${candName} completed the ${existing.type.toUpperCase()} interview for ${jobTitle}${interview.aiScores?.overall ? ` (AI Score: ${interview.aiScores.overall}/100)` : ''}.`,
                    link: `/dashboard/candidates/${interview.applicationId}`,
                    emailTo: rec.email,
                    sendEmail: wantsEmail,
                    isScoreAlert: Boolean(interview.aiScores?.overall),
                    ctaLabel: 'Review Interview Report',
                    eventKey: `iv-completed:${interview._id}`,
                });
            }
        }
        catch {
            // Non-fatal: recruiter notification error must not fail interview completion
        }
    }
    res.json({ success: true, data: interview });
}));
// GET /api/interviews/:id/transcript
router.get('/:id/transcript', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const interview = await findAuthorizedInterview(req.params.id, req.user);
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
    advanceStage: zod_1.z
        .enum([
        'applied',
        'screened',
        'assessment',
        'interview',
        'shortlisted',
        'hired',
        'rejected',
    ])
        .optional(),
});
// PATCH /api/interviews/:id/proctoring
router.patch('/:id/proctoring', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = proctoringActionSchema.safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    await findAuthorizedInterview(req.params.id, req.user);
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
    let stageUpdated = false;
    let currentStage;
    if (parsed.data.status === 'cleared' && parsed.data.advanceStage && interview.applicationId) {
        const appDoc = await Application_1.Application.findById(interview.applicationId);
        if (appDoc) {
            currentStage = appDoc.stage;
            const targetRank = STAGE_RANK[parsed.data.advanceStage];
            const currentRank = STAGE_RANK[appDoc.stage];
            const isTerminal = appDoc.stage === 'hired' || appDoc.stage === 'rejected';
            if (!isTerminal &&
                targetRank !== undefined &&
                currentRank !== undefined &&
                targetRank > currentRank) {
                appDoc.stage = parsed.data.advanceStage;
                appDoc.stageHistory.push({
                    stage: parsed.data.advanceStage,
                    changedAt: new Date(),
                    changedBy: new mongoose_1.default.Types.ObjectId(req.user.userId),
                });
                await appDoc.save();
                await (0, jobCounters_1.syncJobCounters)(appDoc.jobId);
                stageUpdated = true;
                currentStage = appDoc.stage;
            }
        }
    }
    res.json({ success: true, data: interview, stageUpdated, currentStage });
}));
// GET /api/interviews/:id/proctoring-report
router.get('/:id/proctoring-report', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const interview = await findAuthorizedInterview(req.params.id, req.user);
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
    const interview = await findAuthorizedInterview(req.params.id, req.user, [
        { path: 'jobId', select: 'title description skills requirements' },
        { path: 'candidateId', select: 'name' },
    ]);
    const organizationId = await (0, organization_1.resolveOrgId)(req.user);
    if (organizationId) {
        await (0, orgSettings_1.requireOrgFeature)(organizationId, 'aiEnabled');
    }
    const job = interview.jobId;
    const cand = interview.candidateId;
    const evaluation = await (0, aiService_1.evaluateInterviewAnswers)({
        candidateName: cand?.name,
        questions: interview.questions ?? [],
        jobContext: {
            title: job?.title,
            description: job?.description,
            skills: job?.skills,
            requirements: job?.requirements,
        },
        existingNotes: interview.feedback,
    });
    if (evaluation.questionScores && interview.questions?.length) {
        interview.questions = interview.questions.map((q, i) => ({
            id: q.id,
            text: q.text,
            answer: q.answer,
            score: evaluation.questionScores?.[i] ?? q.score,
        }));
    }
    interview.aiScores = evaluation.scores;
    interview.status = 'completed';
    interview.completedAt = interview.completedAt ?? new Date();
    interview.feedback = `${evaluation.recommendation} — ${evaluation.insights.join('. ')}.`;
    await interview.save();
    await syncApplicationInterviewScore(interview.applicationId, evaluation.scores.overall);
    await (0, emailService_1.notifyUser)({
        userId: req.user.userId,
        type: 'interview',
        title: `AI Interview Score Ready — ${cand?.name || 'Candidate'}`,
        message: `${evaluation.recommendation} (${evaluation.scores.overall}/100) for ${job?.title || 'Open Role'}.`,
        link: `/dashboard/candidates/${interview.applicationId}`,
        sendEmail: false,
        isScoreAlert: true,
    });
    res.json({ success: true, data: { interview, evaluation } });
}));
exports.default = router;
//# sourceMappingURL=interviews.js.map