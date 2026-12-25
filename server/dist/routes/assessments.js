"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const uuid_1 = require("uuid");
const Assessment_1 = require("../models/Assessment");
const Application_1 = require("../models/Application");
const auth_1 = require("../middleware/auth");
const errorHandler_1 = require("../middleware/errorHandler");
const aiService_1 = require("../services/aiService");
const organization_1 = require("../utils/organization");
const emailService_1 = require("../services/emailService");
const router = (0, express_1.Router)();
router.use(auth_1.authMiddleware);
const questionSchema = zod_1.z.object({
    text: zod_1.z.string().min(1),
    options: zod_1.z.array(zod_1.z.string()).default([]),
    correct: zod_1.z.union([zod_1.z.number(), zod_1.z.string()]),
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
    type: zod_1.z.enum(['mcq', 'aptitude', 'behavioral']).default('mcq'),
});
// POST /api/assessments/generate
router.post('/generate', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = generateQuestionsSchema.safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    const { jobTitle, skills, count, type } = parsed.data;
    const skillLabel = skills[0] || jobTitle;
    const buildFallbackQuestions = () => Array.from({ length: count }, (_, idx) => ({
        id: (0, uuid_1.v4)(),
        text: `(${skillLabel}) Question ${idx + 1}: Which practice best supports scalability and maintainability for a ${jobTitle}?`,
        options: [
            'Clear modular architecture with automated tests',
            'Skipping code reviews to move faster',
            'Hardcoding environment configuration values',
            'Ignoring error handling in production paths',
        ],
        correct: 0,
        explanation: 'Modular design, automated tests, and proper error handling keep systems reliable.',
        difficulty: (idx % 3 === 0 ? 'easy' : idx % 3 === 1 ? 'medium' : 'hard'),
        points: 10,
        tags: skills.length > 0 ? skills.slice(0, 3) : [jobTitle],
    }));
    if (!(0, aiService_1.hasConfiguredKey)('GOOGLE_AI_API_KEY')) {
        return res.json({ success: true, data: buildFallbackQuestions() });
    }
    try {
        const questions = await (0, aiService_1.generateQuestions)(jobTitle, skills, count, type);
        res.json({ success: true, data: questions });
    }
    catch {
        res.json({ success: true, data: buildFallbackQuestions() });
    }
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
router.get('/:id', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const organizationId = await (0, organization_1.resolveOrgId)(req.user);
    if (!organizationId)
        throw new errorHandler_1.CustomError('Assessment not found', 404);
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
    const assessment = await Assessment_1.Assessment.findOneAndUpdate({ _id: req.params.id, organizationId }, { $set: { isActive: false } }, { new: true });
    if (!assessment) {
        throw new errorHandler_1.CustomError('Assessment not found', 404);
    }
    res.json({ success: true, message: 'Assessment deactivated' });
}));
// POST /api/assessments/:id/assign
router.post('/:id/assign', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const { applicationId } = req.body;
    if (!applicationId) {
        throw new errorHandler_1.CustomError('applicationId is required', 400);
    }
    const organizationId = await (0, organization_1.resolveOrgId)(req.user);
    if (!organizationId)
        throw new errorHandler_1.CustomError('Assessment not found', 404);
    const assessment = await Assessment_1.Assessment.findOne({
        _id: req.params.id,
        organizationId,
    });
    if (!assessment) {
        throw new errorHandler_1.CustomError('Assessment not found', 404);
    }
    const application = await Application_1.Application.findOneAndUpdate({ _id: applicationId, organizationId }, {
        $set: { stage: 'assessment', assessmentId: assessment._id },
        $push: {
            stageHistory: {
                stage: 'assessment',
                changedAt: new Date(),
                changedBy: req.user.userId,
            },
        },
    }, { new: true }).populate('candidateId', 'name email');
    if (!application) {
        throw new errorHandler_1.CustomError('Application not found', 404);
    }
    const cand = application.candidateId;
    if (cand?._id) {
        await (0, emailService_1.notifyUser)({
            userId: cand._id,
            type: 'assessment',
            title: `Assessment Assigned — ${assessment.title}`,
            message: `You have been invited to complete "${assessment.title}" (${assessment.timeLimit} min).`,
            link: `/candidate/assessments/${assessment._id}?applicationId=${application._id}`,
            emailTo: cand.email,
        });
    }
    res.json({
        success: true,
        message: 'Assessment assigned',
        data: { assessment: assessment._id, application: application._id },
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
        const hasApp = await Application_1.Application.exists({
            candidateId: req.user.userId,
            $or: ownershipOr,
        });
        if (!hasApp) {
            throw new errorHandler_1.CustomError('Assessment not assigned to you', 403);
        }
    }
    else {
        const orgId = await (0, organization_1.resolveOrgId)(req.user);
        if (!orgId || String(assessment.organizationId) !== orgId) {
            throw new errorHandler_1.CustomError('Assessment not found', 404);
        }
    }
    // Convert to plain objects so spread works correctly (Mongoose subdocs have non-enumerable fields)
    let questions = assessment.questions.map(q => q.toObject?.() ?? { ...q });
    // Randomize order for candidates and strip correct answers
    if (req.user.role === 'candidate') {
        questions = questions.sort(() => Math.random() - 0.5);
        questions = questions.map((q) => {
            const { correct: _c, explanation: _e, ...rest } = q;
            void _c;
            void _e;
            return rest;
        });
    }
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
    if (req.user.role === 'candidate') {
        if (assessment.dueDate && new Date(assessment.dueDate) < new Date()) {
            throw new errorHandler_1.CustomError('This assessment has expired', 410);
        }
        const ownershipOr = [{ assessmentId: assessment._id }];
        if (assessment.jobId)
            ownershipOr.push({ jobId: assessment.jobId });
        const ownedApp = await Application_1.Application.findOne({
            _id: applicationId,
            candidateId: req.user.userId,
            $or: ownershipOr,
        });
        if (!ownedApp) {
            throw new errorHandler_1.CustomError('Application not found for this assessment', 403);
        }
    }
    else {
        const orgId = await (0, organization_1.resolveOrgId)(req.user);
        if (!orgId || String(assessment.organizationId) !== orgId) {
            throw new errorHandler_1.CustomError('Assessment not found', 404);
        }
    }
    let earnedPoints = 0;
    const breakdown = assessment.questions.map((question) => {
        const submitted = answers.find((a) => a.questionId === question.id);
        const isCorrect = submitted !== undefined &&
            String(submitted.answer) === String(question.correct);
        if (isCorrect)
            earnedPoints += question.points;
        return {
            questionId: question.id,
            question: question.text,
            submitted: submitted?.answer,
            correct: question.correct,
            isCorrect,
            points: isCorrect ? question.points : 0,
            explanation: question.explanation,
        };
    });
    const totalPoints = assessment.totalPoints || 1;
    const scorePercent = Math.round((earnedPoints / totalPoints) * 100);
    const passed = scorePercent >= assessment.passingScore;
    const appDoc = await Application_1.Application.findById(applicationId);
    if (appDoc) {
        const parts = [appDoc.scores?.resume, scorePercent, appDoc.scores?.interview].filter((n) => typeof n === 'number' && n > 0);
        const overall = parts.length > 0 ? Math.round(parts.reduce((s, n) => s + n, 0) / parts.length) : scorePercent;
        appDoc.scores = {
            ...appDoc.scores,
            assessment: scorePercent,
            overall,
        };
        await appDoc.save();
    }
    res.json({
        success: true,
        data: {
            score: scorePercent,
            earnedPoints,
            totalPoints,
            passed,
            passingScore: assessment.passingScore,
            breakdown,
        },
    });
}));
// GET /api/assessments/:id/results
router.get('/:id/results', (0, auth_1.requireRole)('recruiter', 'admin'), (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const organizationId = await (0, organization_1.resolveOrgId)(req.user);
    if (!organizationId)
        throw new errorHandler_1.CustomError('Assessment not found', 404);
    const assessment = await Assessment_1.Assessment.findOne({
        _id: req.params.id,
        organizationId,
    });
    if (!assessment) {
        throw new errorHandler_1.CustomError('Assessment not found', 404);
    }
    // Find applications assigned to this assessment or matching its linked job
    const matchOr = [{ assessmentId: assessment._id }];
    if (assessment.jobId)
        matchOr.push({ jobId: assessment.jobId });
    const applications = await Application_1.Application.find({
        organizationId,
        'scores.assessment': { $exists: true },
        $or: matchOr,
    })
        .populate('candidateId', 'name email')
        .select('candidateId scores stage createdAt');
    const results = applications.map((app) => ({
        candidate: app.candidateId,
        score: app.scores.assessment,
        stage: app.stage,
        appliedAt: app.createdAt,
        passed: (app.scores.assessment ?? 0) >= assessment.passingScore,
    }));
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
            summary: {
                total: results.length,
                passed: results.filter((r) => r.passed).length,
                failed: results.filter((r) => !r.passed).length,
                averageScore: results.length > 0
                    ? Math.round(results.reduce((s, r) => s + (r.score ?? 0), 0) / results.length)
                    : 0,
            },
        },
    });
}));
exports.default = router;
//# sourceMappingURL=assessments.js.map