"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const crypto_1 = __importDefault(require("crypto"));
const mongoose_1 = __importDefault(require("mongoose"));
const zod_1 = require("zod");
const uuid_1 = require("uuid");
const Assessment_1 = require("../models/Assessment");
const Application_1 = require("../models/Application");
const Job_1 = require("../models/Job");
const Organization_1 = require("../models/Organization");
const User_1 = require("../models/User");
const auth_1 = require("../middleware/auth");
const errorHandler_1 = require("../middleware/errorHandler");
const aiService_1 = require("../services/aiService");
const organization_1 = require("../utils/organization");
const emailService_1 = require("../services/emailService");
const jobCounters_1 = require("../utils/jobCounters");
const assessmentHelpers_1 = require("../utils/assessmentHelpers");
const orgSettings_1 = require("../utils/orgSettings");
const router = (0, express_1.Router)();
function hashInviteToken(raw) {
    return crypto_1.default.createHash('sha256').update(raw).digest('hex');
}
function sanitizeQuestionsForCandidate(assessment) {
    const plainQuestions = assessment.questions.map((q) => q.toObject?.() ?? {
        ...q,
    });
    return plainQuestions
        .sort(() => Math.random() - 0.5)
        .map((q) => {
        const { correct: _c, explanation: _e, ...rest } = q;
        void _c;
        void _e;
        return rest;
    });
}
async function evaluateAndSaveAssessmentSubmission(params) {
    const { assessment, answers, appDoc } = params;
    if (appDoc && appDoc.scores?.assessment !== undefined && appDoc.scores?.assessment !== null) {
        throw new errorHandler_1.CustomError('Assessment has already been submitted for this application', 409);
    }
    let earnedPoints = 0;
    const breakdown = assessment.questions.map((question) => {
        const submitted = answers.find((a) => a.questionId === question.id);
        let isCorrect = false;
        let pts = 0;
        if ((question.options ?? []).length > 0) {
            isCorrect =
                submitted !== undefined && String(submitted.answer) === String(question.correct);
            pts = isCorrect ? question.points : 0;
        }
        else {
            const graded = (0, aiService_1.gradeOpenAssessmentAnswer)(question, submitted?.answer, assessment.type === 'coding');
            isCorrect = graded.isCorrect;
            pts = graded.earnedPoints;
        }
        earnedPoints += pts;
        return {
            questionId: question.id,
            question: question.text,
            submitted: submitted?.answer,
            correct: question.correct,
            isCorrect,
            points: pts,
            explanation: question.explanation,
        };
    });
    const totalPoints = assessment.totalPoints || 1;
    const scorePercent = Math.round((earnedPoints / totalPoints) * 100);
    const passed = scorePercent >= assessment.passingScore;
    if (appDoc) {
        const parts = [appDoc.scores?.resume, scorePercent, appDoc.scores?.interview].filter((n) => typeof n === 'number' && n > 0);
        const overall = parts.length > 0
            ? Math.round(parts.reduce((s, n) => s + n, 0) / parts.length)
            : scorePercent;
        appDoc.scores = {
            ...appDoc.scores,
            assessment: scorePercent,
            overall,
        };
        appDoc.assessmentStatus = 'completed';
        appDoc.assessmentCompletedAt = new Date();
        await appDoc.save();
        try {
            const [candUser, jobDoc] = await Promise.all([
                User_1.User.findById(appDoc.candidateId).select('name').lean(),
                appDoc.jobId
                    ? Job_1.Job.findById(appDoc.jobId).select('title recruiterId').lean()
                    : Promise.resolve(null),
            ]);
            const recruiter = jobDoc?.recruiterId
                ? await User_1.User.findById(jobDoc.recruiterId).select('email preferences isActive').lean()
                : await User_1.User.findOne({
                    organizationId: appDoc.organizationId,
                    role: { $in: ['recruiter', 'admin'] },
                    isActive: true,
                })
                    .select('email preferences isActive')
                    .lean();
            if (recruiter && recruiter.isActive !== false) {
                const wantsEmail = recruiter.preferences?.notifications?.assessmentComplete !== false;
                const candName = candUser?.name || 'Candidate';
                const roleLabel = jobDoc?.title || 'Open Role';
                await (0, emailService_1.notifyUser)({
                    userId: recruiter._id,
                    type: 'assessment',
                    title: `Assessment Completed — ${candName}`,
                    message: `${candName} completed "${assessment.title}" for ${roleLabel} with ${scorePercent}% (${passed ? 'Passed' : 'Did not pass'}).`,
                    link: `/dashboard/candidates/${appDoc._id}`,
                    emailTo: recruiter.email,
                    sendEmail: wantsEmail,
                    ctaLabel: 'Review Candidate Report',
                    eventKey: `assess-completed:${appDoc._id}:${assessment._id}`,
                });
            }
        }
        catch {
            // Non-fatal: recruiter notification error must not fail candidate submission
        }
    }
    return {
        score: scorePercent,
        earnedPoints,
        totalPoints,
        passed,
        passingScore: assessment.passingScore,
        breakdown,
    };
}
const inviteSubmitSchema = zod_1.z.object({
    answers: zod_1.z.array(zod_1.z.object({
        questionId: zod_1.z.string(),
        answer: zod_1.z.union([zod_1.z.number(), zod_1.z.string()]),
    })),
    timeTaken: zod_1.z.number().optional(),
});
async function loadInviteContext(rawToken) {
    if (!/^[a-f0-9]{64}$/i.test(rawToken)) {
        throw new errorHandler_1.CustomError('Invalid or expired assessment invitation link', 404);
    }
    const appDoc = await Application_1.Application.findOne({
        'assessmentInvite.tokenHash': hashInviteToken(rawToken),
    })
        .select('+assessmentInvite.tokenHash')
        .populate('candidateId', 'name email')
        .populate('jobId', 'title department');
    if (!appDoc || !appDoc.assessmentId) {
        throw new errorHandler_1.CustomError('Invalid or expired assessment invitation link', 404);
    }
    const assessment = await Assessment_1.Assessment.findOne({
        _id: appDoc.assessmentId,
        isActive: true,
    });
    if (!assessment) {
        throw new errorHandler_1.CustomError('Assessment is no longer available', 404);
    }
    if ((appDoc.scores?.assessment !== undefined && appDoc.scores?.assessment !== null) ||
        appDoc.assessmentStatus === 'completed') {
        throw new errorHandler_1.CustomError('Assessment has already been submitted for this application', 409);
    }
    const now = new Date();
    if ((appDoc.assessmentInvite?.expiresAt && new Date(appDoc.assessmentInvite.expiresAt) < now) ||
        (assessment.dueDate && new Date(assessment.dueDate) < now)) {
        throw new errorHandler_1.CustomError('This assessment invitation has expired', 410);
    }
    return { appDoc, assessment };
}
// GET /api/assessments/invite/:token — public token-verified email assessment entry
router.get('/invite/:token', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const { appDoc, assessment } = await loadInviteContext(req.params.token);
    const now = new Date();
    const wasFreshStart = !appDoc.assessmentStartedAt;
    let dirty = false;
    if (appDoc.assessmentStatus !== 'in_progress') {
        appDoc.assessmentStatus = 'in_progress';
        dirty = true;
    }
    if (!appDoc.assessmentStartedAt) {
        appDoc.assessmentStartedAt = now;
        dirty = true;
    }
    if (appDoc.assessmentInvite && !appDoc.assessmentInvite.openedAt) {
        appDoc.assessmentInvite.openedAt = now;
        dirty = true;
    }
    if (dirty) {
        await appDoc.save();
    }
    const totalSeconds = assessment.timeLimit * 60;
    const elapsedSeconds = appDoc.assessmentStartedAt
        ? Math.max(0, Math.floor((Date.now() - appDoc.assessmentStartedAt.getTime()) / 1000))
        : 0;
    const remainingSeconds = wasFreshStart ? totalSeconds : Math.max(60, totalSeconds - elapsedSeconds);
    const cand = appDoc.candidateId;
    const job = appDoc.jobId;
    res.json({
        success: true,
        data: {
            id: assessment._id,
            title: assessment.title,
            type: assessment.type,
            timeLimit: assessment.timeLimit,
            remainingSeconds,
            totalPoints: assessment.totalPoints,
            passingScore: assessment.passingScore,
            dueDate: assessment.dueDate,
            candidateName: cand?.name,
            jobTitle: job?.title,
            questions: sanitizeQuestionsForCandidate(assessment),
        },
    });
}));
// POST /api/assessments/invite/:token/submit — evaluate and submit via email token
router.post('/invite/:token/submit', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = inviteSubmitSchema.safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    const { appDoc, assessment } = await loadInviteContext(req.params.token);
    const result = await evaluateAndSaveAssessmentSubmission({
        assessment,
        answers: parsed.data.answers,
        appDoc,
    });
    res.json({
        success: true,
        data: result,
    });
}));
router.use(auth_1.authMiddleware);
const questionSchema = zod_1.z.object({
    text: zod_1.z.string().min(1),
    options: zod_1.z.array(zod_1.z.string()).default([]),
    correct: zod_1.z.union([zod_1.z.number(), zod_1.z.string()]).default(''),
    starterCode: zod_1.z.string().optional(),
    expectedKeywords: zod_1.z.array(zod_1.z.string()).default([]),
    explanation: zod_1.z.string().optional(),
    difficulty: zod_1.z.enum(['easy', 'medium', 'hard']).default('medium'),
    points: zod_1.z.number().default(1),
    tags: zod_1.z.array(zod_1.z.string()).default([]),
});
const assessmentSchema = zod_1.z.object({
    title: zod_1.z.string().min(1),
    description: zod_1.z.string().min(1),
    type: zod_1.z.enum(['coding', 'mcq', 'aptitude', 'behavioral']),
    jobId: zod_1.z.string().optional().nullable(),
    timeLimit: zod_1.z.number().min(1),
    passingScore: zod_1.z.number().min(0).max(100),
    dueDate: zod_1.z.string().optional().nullable(),
    questions: zod_1.z.array(questionSchema).default([]),
});
function parseDueDateInput(raw) {
    if (!raw || !raw.trim())
        return undefined;
    const s = raw.trim();
    const iso = /^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T23:59:59.999Z` : s;
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? undefined : d;
}
const submitSchema = zod_1.z.object({
    answers: zod_1.z.array(zod_1.z.object({
        questionId: zod_1.z.string(),
        answer: zod_1.z.union([zod_1.z.number(), zod_1.z.string()]),
    })),
    applicationId: zod_1.z.string(),
    timeTaken: zod_1.z.number().optional(),
});
// GET /api/assessments
router.get('/', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const organizationId = await (0, organization_1.resolveOrgId)(req.user);
    if (!organizationId) {
        return res.json({
            success: true,
            data: [],
            pagination: { page: 1, limit: 20, total: 0, pages: 0 },
        });
    }
    const { jobId, type, page = '1', limit = '20' } = req.query;
    const filter = {
        organizationId,
    };
    if (jobId)
        filter.jobId = jobId;
    if (type)
        filter.type = type;
    const pageNum = parseInt(page, 10);
    const limitNum = parseInt(limit, 10);
    const skip = (pageNum - 1) * limitNum;
    const [assessments, total] = await Promise.all([
        Assessment_1.Assessment.find(filter)
            .populate('jobId', 'title department')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limitNum),
        Assessment_1.Assessment.countDocuments(filter),
    ]);
    const formatted = assessments.map((a) => {
        const obj = a.toObject();
        return {
            ...obj,
            questionCount: obj.questions.length,
            questions: undefined,
        };
    });
    res.json({
        success: true,
        data: formatted,
        pagination: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) },
    });
}));
const generateQuestionsSchema = zod_1.z.object({
    jobTitle: zod_1.z.string().min(1),
    skills: zod_1.z.array(zod_1.z.string()).default([]),
    count: zod_1.z.number().min(1).max(20).default(5),
    type: zod_1.z.enum(['mcq', 'aptitude', 'behavioral', 'coding']).default('mcq'),
});
// POST /api/assessments/generate
router.post('/generate', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = generateQuestionsSchema.safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    const organizationId = await (0, organization_1.resolveOrgId)(req.user);
    if (organizationId) {
        await (0, orgSettings_1.requireOrgFeature)(organizationId, 'assessmentsEnabled');
        await (0, orgSettings_1.requireOrgFeature)(organizationId, 'aiEnabled');
    }
    const { jobTitle, skills, count, type } = parsed.data;
    const questions = await (0, aiService_1.generateQuestions)(jobTitle, skills, count, type);
    res.json({ success: true, data: questions });
}));
// POST /api/assessments
router.post('/', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = assessmentSchema.safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    const organizationId = await (0, organization_1.resolveOrgId)(req.user, true);
    if (!organizationId) {
        throw new errorHandler_1.CustomError('User account not found', 404);
    }
    await (0, orgSettings_1.requireOrgFeature)(organizationId, 'assessmentsEnabled');
    const questionsWithIds = parsed.data.questions.map((q) => ({
        ...q,
        id: (0, uuid_1.v4)(),
    }));
    const { jobId, dueDate, ...restData } = parsed.data;
    const parsedDueDate = parseDueDateInput(dueDate);
    const assessment = new Assessment_1.Assessment({
        ...restData,
        ...(jobId ? { jobId } : {}),
        ...(parsedDueDate ? { dueDate: parsedDueDate } : {}),
        questions: questionsWithIds,
        organizationId,
    });
    await assessment.save();
    res.status(201).json({ success: true, data: assessment });
}));
// GET /api/assessments/me (candidate: assessments for their assessment-stage applications)
router.get('/me', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const pendingApps = await Application_1.Application.find({
        candidateId: req.user.userId,
        stage: 'assessment',
        'scores.assessment': { $exists: false },
    }).populate('jobId', 'title department');
    const completedApps = await Application_1.Application.find({
        candidateId: req.user.userId,
        'scores.assessment': { $exists: true },
    }).populate('jobId', 'title department');
    const allApps = [...pendingApps, ...completedApps];
    const jobIds = allApps.map((a) => a.jobId._id).filter(Boolean);
    const assignedIds = allApps.map((a) => a.assessmentId).filter(Boolean);
    const orFilters = [];
    if (assignedIds.length > 0)
        orFilters.push({ _id: { $in: assignedIds } });
    if (jobIds.length > 0)
        orFilters.push({ jobId: { $in: jobIds } });
    const assessments = orFilters.length > 0
        ? await Assessment_1.Assessment.find({ isActive: true, $or: orFilters }).select('-questions')
        : [];
    const byId = new Map(assessments.map((a) => [String(a._id), a]));
    const byJobId = new Map(assessments.filter((a) => a.jobId).map((a) => [String(a.jobId), a]));
    const now = Date.now();
    const mappedPending = pendingApps.map((app) => {
        const jid = String(app.jobId._id);
        const a = (app.assessmentId ? byId.get(String(app.assessmentId)) : undefined) ?? byJobId.get(jid);
        const job = app.jobId;
        const dueDate = a?.dueDate ? new Date(a.dueDate) : undefined;
        const isExpired = Boolean(dueDate && dueDate.getTime() < now);
        return {
            _id: String(a?._id ?? jid),
            assessmentId: a?._id ?? null,
            applicationId: app._id,
            title: a?.title ?? 'Assessment',
            type: a?.type ?? 'mcq',
            timeLimit: a?.timeLimit ?? 30,
            passingScore: a?.passingScore ?? 70,
            dueDate: dueDate ? dueDate.toISOString() : undefined,
            company: job?.title ?? 'Position',
            jobDepartment: job?.department ?? '',
            status: isExpired ? 'expired' : 'pending',
        };
    });
    const pending = mappedPending.filter((p) => p.status === 'pending');
    const expired = mappedPending.filter((p) => p.status === 'expired');
    const completed = completedApps.map((app) => {
        const jid = String(app.jobId._id);
        const a = (app.assessmentId ? byId.get(String(app.assessmentId)) : undefined) ?? byJobId.get(jid);
        const job = app.jobId;
        return {
            _id: String(a?._id ?? jid),
            assessmentId: a?._id ?? null,
            applicationId: app._id,
            title: a?.title ?? 'Assessment',
            type: a?.type ?? 'mcq',
            timeLimit: a?.timeLimit ?? 30,
            passingScore: a?.passingScore ?? 70,
            company: job?.title ?? 'Position',
            jobDepartment: job?.department ?? '',
            status: 'completed',
            score: app.scores.assessment ?? 0,
            completedAt: app.updatedAt,
        };
    });
    res.json({ success: true, data: { pending, completed, expired } });
}));
// GET /api/assessments/:id
router.get('/:id', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const organizationId = await (0, organization_1.resolveOrgId)(req.user);
    if (!organizationId)
        throw new errorHandler_1.CustomError('Assessment not found', 404);
    await (0, orgSettings_1.requireOrgFeature)(organizationId, 'assessmentsEnabled');
    const assessment = await Assessment_1.Assessment.findOne({
        _id: req.params.id,
        organizationId,
    }).populate('jobId', 'title department');
    if (!assessment) {
        throw new errorHandler_1.CustomError('Assessment not found', 404);
    }
    res.json({ success: true, data: assessment });
}));
// PUT /api/assessments/:id
router.put('/:id', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = assessmentSchema.partial().safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    const updateData = { ...parsed.data };
    const unsetData = {};
    if (parsed.data.jobId === '' || parsed.data.jobId === null) {
        delete updateData.jobId;
        unsetData.jobId = 1;
    }
    if (parsed.data.dueDate === '' || parsed.data.dueDate === null) {
        delete updateData.dueDate;
        unsetData.dueDate = 1;
    }
    else if (parsed.data.dueDate) {
        const parsedDue = parseDueDateInput(parsed.data.dueDate);
        if (parsedDue)
            updateData.dueDate = parsedDue;
        else
            delete updateData.dueDate;
    }
    if (parsed.data.questions) {
        const mapped = parsed.data.questions.map((q) => ({
            ...q,
            id: q.id || (0, uuid_1.v4)(),
        }));
        updateData.questions = mapped;
        updateData.totalPoints = mapped.reduce((sum, q) => sum + (q.points ?? 1), 0);
    }
    const organizationId = await (0, organization_1.resolveOrgId)(req.user);
    if (!organizationId)
        throw new errorHandler_1.CustomError('Assessment not found', 404);
    await (0, orgSettings_1.requireOrgFeature)(organizationId, 'assessmentsEnabled');
    const updateQuery = { $set: updateData };
    if (Object.keys(unsetData).length > 0)
        updateQuery.$unset = unsetData;
    const assessment = await Assessment_1.Assessment.findOneAndUpdate({ _id: req.params.id, organizationId }, updateQuery, { new: true, runValidators: true });
    if (!assessment) {
        throw new errorHandler_1.CustomError('Assessment not found', 404);
    }
    res.json({ success: true, data: assessment });
}));
// DELETE /api/assessments/:id
router.delete('/:id', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const organizationId = await (0, organization_1.resolveOrgId)(req.user);
    if (!organizationId)
        throw new errorHandler_1.CustomError('Assessment not found', 404);
    await (0, orgSettings_1.requireOrgFeature)(organizationId, 'assessmentsEnabled');
    const assessment = await Assessment_1.Assessment.findOneAndUpdate({ _id: req.params.id, organizationId }, { $set: { isActive: false } }, { new: true });
    if (!assessment) {
        throw new errorHandler_1.CustomError('Assessment not found', 404);
    }
    res.json({ success: true, message: 'Assessment deactivated' });
}));
// POST /api/assessments/:id/assign
router.post('/:id/assign', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const { applicationId } = req.body;
    if (!applicationId || !mongoose_1.default.Types.ObjectId.isValid(String(applicationId))) {
        throw new errorHandler_1.CustomError('Valid applicationId is required', 400);
    }
    if (!mongoose_1.default.Types.ObjectId.isValid(req.params.id)) {
        throw new errorHandler_1.CustomError('Assessment not found', 404);
    }
    const organizationId = await (0, organization_1.resolveOrgId)(req.user);
    if (!organizationId)
        throw new errorHandler_1.CustomError('Assessment not found', 404);
    await (0, orgSettings_1.requireOrgFeature)(organizationId, 'assessmentsEnabled');
    const assessment = await Assessment_1.Assessment.findOne({
        _id: req.params.id,
        organizationId,
    });
    if (!assessment) {
        throw new errorHandler_1.CustomError('Assessment not found', 404);
    }
    if (!assessment.isActive) {
        throw new errorHandler_1.CustomError('Cannot assign an inactive assessment', 400);
    }
    const existingApp = await Application_1.Application.findOne({ _id: applicationId, organizationId })
        .select('+assessmentInvite.tokenHash');
    if (!existingApp) {
        throw new errorHandler_1.CustomError('Application not found', 404);
    }
    if (existingApp.scores?.assessment !== undefined &&
        existingApp.scores?.assessment !== null &&
        String(existingApp.assessmentId) === String(assessment._id)) {
        throw new errorHandler_1.CustomError('Candidate has already completed this assessment', 409);
    }
    const isSameAssessment = Boolean(existingApp.assessmentId) &&
        String(existingApp.assessmentId) === String(assessment._id);
    const existingExpiresAt = existingApp.assessmentInvite?.expiresAt
        ? new Date(existingApp.assessmentInvite.expiresAt)
        : null;
    const hasUnexpiredInvite = isSameAssessment &&
        existingApp.assessmentStatus !== 'completed' &&
        existingApp.assessmentInvite?.emailSent === true &&
        (!existingExpiresAt || existingExpiresAt.getTime() > Date.now()) &&
        req.body?.resend !== true;
    if (hasUnexpiredInvite) {
        return res.json({
            success: true,
            message: 'Assessment invitation was already emailed to this candidate',
            data: {
                assessment: assessment._id,
                application: existingApp._id,
                emailSent: false,
                alreadyInvited: true,
            },
        });
    }
    const now = new Date();
    const rawInviteToken = crypto_1.default.randomBytes(32).toString('hex');
    const tokenHash = hashInviteToken(rawInviteToken);
    const inviteExpiresAt = assessment.dueDate
        ? new Date(assessment.dueDate)
        : new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
    const preserveInProgress = isSameAssessment && existingApp.assessmentStatus === 'in_progress';
    const updateQuery = {
        $set: {
            stage: 'assessment',
            assessmentId: assessment._id,
            assessmentStatus: preserveInProgress ? 'in_progress' : 'not_started',
            assessmentAssignedAt: existingApp.assessmentAssignedAt ?? now,
            assessmentInvite: {
                tokenHash,
                sentAt: now,
                expiresAt: inviteExpiresAt,
                ...(existingApp.assessmentInvite?.openedAt
                    ? { openedAt: existingApp.assessmentInvite.openedAt }
                    : {}),
                emailSent: false,
            },
        },
        $push: {
            stageHistory: {
                stage: 'assessment',
                changedAt: now,
                changedBy: req.user.userId,
            },
        },
    };
    if (!preserveInProgress) {
        updateQuery.$unset = {
            assessmentStartedAt: 1,
            assessmentCompletedAt: 1,
        };
    }
    const application = await Application_1.Application.findOneAndUpdate({ _id: applicationId, organizationId }, updateQuery, { new: true })
        .populate('candidateId', 'name email')
        .populate('jobId', 'title');
    if (!application) {
        throw new errorHandler_1.CustomError('Application not found', 404);
    }
    await (0, jobCounters_1.syncJobCounters)(application.jobId);
    const cand = application.candidateId;
    const job = application.jobId;
    const org = await Organization_1.Organization.findById(organizationId).select('name').lean();
    const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000';
    const assessmentUrl = `${clientUrl}/assessments/start/${rawInviteToken}`;
    let emailSent = false;
    if (cand?.email) {
        emailSent = await (0, emailService_1.sendAssessmentInviteEmail)({
            to: cand.email,
            candidateName: cand.name || 'Candidate',
            assessmentTitle: assessment.title,
            assessmentType: assessment.type,
            timeLimit: assessment.timeLimit,
            passingScore: assessment.passingScore,
            questionCount: assessment.questions.length,
            jobTitle: job?.title,
            companyName: org?.name,
            dueDate: assessment.dueDate,
            assessmentUrl,
        });
        if (emailSent) {
            await Application_1.Application.findByIdAndUpdate(application._id, {
                $set: { 'assessmentInvite.emailSent': true },
            });
        }
    }
    if (cand?._id) {
        await (0, emailService_1.notifyUser)({
            userId: cand._id,
            type: 'assessment',
            title: `Assessment Assigned — ${assessment.title}`,
            message: `You have been invited to complete "${assessment.title}" (${assessment.timeLimit} min).`,
            link: `/candidate/assessments/${assessment._id}?applicationId=${application._id}`,
            emailTo: cand.email,
            sendEmail: false,
            logEmailSent: emailSent,
            eventKey: `assess-assigned:${application._id}:${assessment._id}:${rawInviteToken.slice(0, 12)}`,
        });
    }
    res.json({
        success: true,
        message: 'Assessment assigned',
        data: {
            assessment: assessment._id,
            application: application._id,
            emailSent,
            ...(process.env.NODE_ENV !== 'production' && !emailSent
                ? { devAssessmentUrl: assessmentUrl }
                : {}),
        },
    });
}));
// GET /api/assessments/:id/questions (candidates: randomized)
router.get('/:id/questions', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const assessment = await Assessment_1.Assessment.findOne({
        _id: req.params.id,
        isActive: true,
    });
    if (!assessment) {
        throw new errorHandler_1.CustomError('Assessment not found', 404);
    }
    if (req.user.role === 'candidate') {
        if (assessment.dueDate && new Date(assessment.dueDate) < new Date()) {
            throw new errorHandler_1.CustomError('This assessment has expired', 410);
        }
        const ownershipOr = [{ assessmentId: assessment._id }];
        if (assessment.jobId)
            ownershipOr.push({ jobId: assessment.jobId });
        const reqAppId = typeof req.query.applicationId === 'string' && req.query.applicationId.trim()
            ? req.query.applicationId.trim()
            : undefined;
        if (reqAppId) {
            if (!mongoose_1.default.Types.ObjectId.isValid(reqAppId)) {
                throw new errorHandler_1.CustomError('Assessment not assigned to you', 403);
            }
            const appDoc = await Application_1.Application.findOne({
                _id: reqAppId,
                candidateId: req.user.userId,
                $or: ownershipOr,
            });
            if (!appDoc) {
                throw new errorHandler_1.CustomError('Assessment not assigned to you', 403);
            }
            if (appDoc.scores?.assessment !== undefined && appDoc.scores?.assessment !== null) {
                throw new errorHandler_1.CustomError('Assessment has already been submitted for this application', 409);
            }
            if (appDoc.assessmentStatus !== 'in_progress' || !appDoc.assessmentStartedAt) {
                appDoc.assessmentStatus = 'in_progress';
                appDoc.assessmentStartedAt = appDoc.assessmentStartedAt ?? new Date();
                await appDoc.save();
            }
        }
        else {
            const appDoc = await Application_1.Application.findOne({
                candidateId: req.user.userId,
                $or: ownershipOr,
            });
            if (!appDoc) {
                throw new errorHandler_1.CustomError('Assessment not assigned to you', 403);
            }
            if ((appDoc.scores?.assessment === undefined || appDoc.scores?.assessment === null) &&
                (appDoc.assessmentStatus !== 'in_progress' || !appDoc.assessmentStartedAt)) {
                appDoc.assessmentStatus = 'in_progress';
                appDoc.assessmentStartedAt = appDoc.assessmentStartedAt ?? new Date();
                await appDoc.save();
            }
        }
    }
    else {
        const orgId = await (0, organization_1.resolveOrgId)(req.user);
        if (!orgId || String(assessment.organizationId) !== orgId) {
            throw new errorHandler_1.CustomError('Assessment not found', 404);
        }
    }
    const questions = req.user.role === 'candidate'
        ? sanitizeQuestionsForCandidate(assessment)
        : assessment.questions.map((q) => q.toObject?.() ?? {
            ...q,
        });
    res.json({
        success: true,
        data: {
            id: assessment._id,
            title: assessment.title,
            type: assessment.type,
            timeLimit: assessment.timeLimit,
            totalPoints: assessment.totalPoints,
            questions,
        },
    });
}));
// POST /api/assessments/:id/submit
router.post('/:id/submit', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = submitSchema.safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    const { answers, applicationId } = parsed.data;
    const assessment = await Assessment_1.Assessment.findOne({
        _id: req.params.id,
        isActive: true,
    });
    if (!assessment) {
        throw new errorHandler_1.CustomError('Assessment not found', 404);
    }
    let appDoc = null;
    if (req.user.role === 'candidate') {
        if (assessment.dueDate && new Date(assessment.dueDate) < new Date()) {
            throw new errorHandler_1.CustomError('This assessment has expired', 410);
        }
        if (!mongoose_1.default.Types.ObjectId.isValid(applicationId)) {
            throw new errorHandler_1.CustomError('Valid applicationId is required', 400);
        }
        const ownershipOr = [{ assessmentId: assessment._id }];
        if (assessment.jobId)
            ownershipOr.push({ jobId: assessment.jobId });
        appDoc = await Application_1.Application.findOne({
            _id: applicationId,
            candidateId: req.user.userId,
            $or: ownershipOr,
        });
        if (!appDoc) {
            throw new errorHandler_1.CustomError('Application not found for this assessment', 403);
        }
    }
    else {
        const orgId = await (0, organization_1.resolveOrgId)(req.user);
        if (!orgId || String(assessment.organizationId) !== orgId) {
            throw new errorHandler_1.CustomError('Assessment not found', 404);
        }
        if (mongoose_1.default.Types.ObjectId.isValid(applicationId)) {
            appDoc = await Application_1.Application.findOne({
                _id: applicationId,
                organizationId: orgId,
            });
        }
    }
    const result = await evaluateAndSaveAssessmentSubmission({
        assessment,
        answers,
        appDoc,
    });
    res.json({
        success: true,
        data: result,
    });
}));
// GET /api/assessments/:id/results
router.get('/:id/results', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const organizationId = await (0, organization_1.resolveOrgId)(req.user);
    if (!organizationId)
        throw new errorHandler_1.CustomError('Assessment not found', 404);
    await (0, orgSettings_1.requireOrgFeature)(organizationId, 'assessmentsEnabled');
    const assessment = await Assessment_1.Assessment.findOne({
        _id: req.params.id,
        organizationId,
    });
    if (!assessment) {
        throw new errorHandler_1.CustomError('Assessment not found', 404);
    }
    // Find all assigned/linked applications so recruiters see Not Started, In Progress, and Completed
    const matchOr = [{ assessmentId: assessment._id }];
    if (assessment.jobId)
        matchOr.push({ jobId: assessment.jobId });
    const applications = await Application_1.Application.find({
        organizationId,
        $or: matchOr,
    })
        .populate('candidateId', 'name email')
        .populate('jobId', 'title')
        .select('candidateId jobId assessmentId stage scores assessmentStatus assessmentAssignedAt assessmentStartedAt assessmentCompletedAt assessmentInvite.emailSent createdAt updatedAt')
        .sort({ updatedAt: -1 });
    const assignments = applications
        .filter((app) => {
        if (app.assessmentId && String(app.assessmentId) !== String(assessment._id)) {
            return false;
        }
        return (0, assessmentHelpers_1.deriveAssessmentStatus)(app) !== null;
    })
        .map((app) => {
        const status = (0, assessmentHelpers_1.deriveAssessmentStatus)(app) ?? 'not_started';
        const score = app.scores?.assessment;
        const isCompleted = status === 'completed';
        return {
            applicationId: app._id,
            candidate: app.candidateId,
            job: app.jobId,
            stage: app.stage,
            status,
            score: score ?? null,
            passed: isCompleted && score != null ? score >= assessment.passingScore : null,
            assignedAt: app.assessmentAssignedAt ?? app.createdAt,
            startedAt: app.assessmentStartedAt ?? null,
            completedAt: isCompleted ? (app.assessmentCompletedAt ?? app.updatedAt) : null,
            emailSent: Boolean(app.assessmentInvite?.emailSent),
            appliedAt: app.createdAt,
        };
    });
    const completedRows = assignments.filter((a) => a.status === 'completed' && a.score !== null);
    const results = completedRows.map((a) => ({
        applicationId: a.applicationId,
        candidate: a.candidate,
        score: a.score,
        stage: a.stage,
        status: a.status,
        appliedAt: a.appliedAt,
        completedAt: a.completedAt,
        passed: Boolean(a.passed),
    }));
    const notStarted = assignments.filter((a) => a.status === 'not_started').length;
    const inProgress = assignments.filter((a) => a.status === 'in_progress').length;
    res.json({
        success: true,
        data: {
            assessment: {
                id: assessment._id,
                title: assessment.title,
                passingScore: assessment.passingScore,
                totalPoints: assessment.totalPoints,
            },
            results,
            assignments,
            summary: {
                total: results.length,
                passed: results.filter((r) => r.passed).length,
                failed: results.filter((r) => !r.passed).length,
                averageScore: results.length > 0
                    ? Math.round(results.reduce((s, r) => s + (r.score ?? 0), 0) / results.length)
                    : 0,
                assignedTotal: assignments.length,
                notStarted,
                inProgress,
                completed: completedRows.length,
            },
        },
    });
}));
exports.default = router;
//# sourceMappingURL=assessments.js.map