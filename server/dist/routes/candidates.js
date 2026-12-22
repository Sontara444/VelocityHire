"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const mongoose_1 = __importDefault(require("mongoose"));
const zod_1 = require("zod");
const Application_1 = require("../models/Application");
const Interview_1 = require("../models/Interview");
const Job_1 = require("../models/Job");
const auth_1 = require("../middleware/auth");
const errorHandler_1 = require("../middleware/errorHandler");
const aiService_1 = require("../services/aiService");
const organization_1 = require("../utils/organization");
const router = (0, express_1.Router)();
router.use(auth_1.authMiddleware);
router.use((0, auth_1.requireRole)('recruiter', 'admin'));
const stageValues = [
    'applied',
    'screened',
    'assessment',
    'interview',
    'shortlisted',
    'hired',
    'rejected',
];
const stageSchema = zod_1.z.object({
    stage: zod_1.z.enum(stageValues),
    reason: zod_1.z.string().optional(),
});
const noteSchema = zod_1.z.object({
    content: zod_1.z.string().min(1),
});
const aiScreenSchema = zod_1.z.object({
    applicationIds: zod_1.z.array(zod_1.z.string()).optional(),
    jobId: zod_1.z.string().optional(),
});
function buildFallbackScreenResult(candidateName, jobTitle, skills, requirements, minScore, combinedText) {
    const text = (combinedText || '').toLowerCase();
    const matchedSkills = skills.filter((s) => text.includes(s.toLowerCase()));
    const missingSkills = skills.filter((s) => !text.includes(s.toLowerCase()));
    const hasResumeContent = text.trim().length > 0;
    const baseScore = skills.length > 0 && hasResumeContent
        ? Math.min(96, Math.max(45, Math.round(50 + (matchedSkills.length / skills.length) * 44)))
        : hasResumeContent
            ? Math.min(90, Math.max(68, minScore + 8))
            : Math.min(85, Math.max(60, minScore));
    const fitScore = Math.min(97, baseScore + 2);
    const recommendation = fitScore >= 85 ? 'Strong Hire' : fitScore >= minScore ? 'Hire' : 'Maybe';
    return {
        score: baseScore,
        fitScore,
        skills: matchedSkills.length > 0 ? matchedSkills : skills.slice(0, 3),
        strengths: [
            ...(matchedSkills.length > 0
                ? [`Matched skills in resume: ${matchedSkills.join(', ')}`]
                : [`Aligned background for ${jobTitle}`]),
            `${candidateName} meets baseline screening criteria for ${jobTitle}`,
        ],
        weaknesses: missingSkills.length > 0 && hasResumeContent
            ? [`Not explicitly mentioned in resume: ${missingSkills.slice(0, 4).join(', ')}`]
            : requirements.length > 0
                ? [`Verify depth on: ${requirements[0]}`]
                : ['Schedule technical assessment to validate hands-on depth'],
        risks: fitScore < minScore ? ['Below configured minimum screening threshold'] : [],
        recommendation,
    };
}
// POST /api/candidates/ai-screen
router.post('/ai-screen', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = aiScreenSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    const organizationId = await (0, organization_1.resolveOrgId)(req.user);
    if (!organizationId) {
        return res.json({ success: true, data: { screenedCount: 0, results: [] } });
    }
    const filter = {
        organizationId,
    };
    if (parsed.data.applicationIds && parsed.data.applicationIds.length > 0) {
        filter._id = { $in: parsed.data.applicationIds };
    }
    else {
        filter.stage = 'applied';
    }
    if (parsed.data.jobId) {
        filter.jobId = parsed.data.jobId;
    }
    const applications = await Application_1.Application.find(filter)
        .populate('candidateId', 'name email')
        .populate('jobId', 'title description requirements skills aiConfig')
        .limit(25);
    const results = [];
    for (const app of applications) {
        const cand = app.candidateId;
        const job = app.jobId;
        const candName = cand?.name ?? 'Candidate';
        const jobTitle = job?.title ?? 'Open Role';
        const jobSkills = job?.skills ?? [];
        const jobReqs = job?.requirements ?? [];
        const minScore = job?.aiConfig?.minScore ?? 65;
        const combinedResumeText = [app.resumeText, app.coverLetter].filter(Boolean).join('\n\n');
        let analysis = buildFallbackScreenResult(candName, jobTitle, jobSkills, jobReqs, minScore, combinedResumeText);
        if ((0, aiService_1.hasConfiguredKey)('ANTHROPIC_API_KEY')) {
            try {
                const resumeContext = [
                    `Candidate: ${candName} (${cand?.email ?? ''})`,
                    app.resumeText ? `Resume Content:\n${app.resumeText}` : '',
                    app.coverLetter ? `Cover Letter:\n${app.coverLetter}` : '',
                    app.resumeUrl ? `Resume URL: ${app.resumeUrl}` : '',
                ]
                    .filter(Boolean)
                    .join('\n\n');
                const jobContext = `${jobTitle}\n${job?.description ?? ''}\nSkills: ${jobSkills.join(', ')}\nRequirements: ${jobReqs.join(', ')}`;
                analysis = await (0, aiService_1.analyzeResume)(resumeContext, jobContext);
            }
            catch {
                // Fall back to deterministic screening if external AI call fails
            }
        }
        const wasApplied = app.stage === 'applied';
        const nextStage = wasApplied ? 'screened' : app.stage;
        const existingScores = [
            analysis.score,
            app.scores?.assessment,
            app.scores?.interview,
        ].filter((n) => typeof n === 'number' && n > 0);
        const overall = existingScores.length > 0
            ? Math.round(existingScores.reduce((s, n) => s + n, 0) / existingScores.length)
            : analysis.score;
        app.scores = {
            ...app.scores,
            resume: analysis.score,
            overall,
        };
        app.aiAnalysis = {
            recommendation: analysis.recommendation,
            strengths: analysis.strengths,
            weaknesses: analysis.weaknesses,
            risks: analysis.risks,
            fitScore: analysis.fitScore,
        };
        if (wasApplied) {
            app.stage = nextStage;
            app.stageHistory.push({
                stage: nextStage,
                changedAt: new Date(),
                changedBy: new mongoose_1.default.Types.ObjectId(req.user.userId),
            });
            if (job?._id) {
                await Job_1.Job.findByIdAndUpdate(job._id, { $inc: { screenedCount: 1 } });
            }
        }
        await app.save();
        results.push({
            applicationId: app._id,
            candidateName: candName,
            jobTitle,
            score: analysis.score,
            fitScore: analysis.fitScore,
            recommendation: analysis.recommendation,
            stage: app.stage,
        });
    }
    res.json({
        success: true,
        data: {
            screenedCount: results.length,
            results,
        },
    });
}));
// GET /api/candidates
router.get('/', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const organizationId = await (0, organization_1.resolveOrgId)(req.user);
    if (!organizationId) {
        return res.json({
            success: true,
            data: [],
            pagination: { page: 1, limit: 20, total: 0, pages: 0 },
        });
    }
    const { stage, jobId, minScore, sort = '-createdAt', page = '1', limit = '20', } = req.query;
    const filter = {
        organizationId,
    };
    if (stage)
        filter.stage = stage;
    if (jobId)
        filter.jobId = jobId;
    if (minScore) {
        filter['scores.overall'] = { $gte: parseFloat(minScore) };
    }
    const pageNum = parseInt(page, 10);
    const limitNum = parseInt(limit, 10);
    const skip = (pageNum - 1) * limitNum;
    const [applications, total] = await Promise.all([
        Application_1.Application.find(filter)
            .populate('candidateId', 'name email avatar createdAt')
            .populate('jobId', 'title department location')
            .sort(sort)
            .skip(skip)
            .limit(limitNum),
        Application_1.Application.countDocuments(filter),
    ]);
    res.json({
        success: true,
        data: applications,
        pagination: {
            page: pageNum,
            limit: limitNum,
            total,
            pages: Math.ceil(total / limitNum),
        },
    });
}));
// GET /api/candidates/:id
router.get('/:id', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const organizationId = await (0, organization_1.resolveOrgId)(req.user);
    if (!organizationId)
        throw new errorHandler_1.CustomError('Application not found', 404);
    const application = await Application_1.Application.findOne({
        _id: req.params.id,
        organizationId,
    })
        .populate('candidateId', 'name email avatar createdAt')
        .populate('jobId', 'title department location type')
        .populate('notes.recruiterId', 'name avatar')
        .populate('stageHistory.changedBy', 'name');
    if (!application) {
        throw new errorHandler_1.CustomError('Application not found', 404);
    }
    res.json({ success: true, data: application });
}));
// PATCH /api/candidates/:id/stage
router.patch('/:id/stage', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = stageSchema.safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    const { stage } = parsed.data;
    const organizationId = await (0, organization_1.resolveOrgId)(req.user);
    if (!organizationId)
        throw new errorHandler_1.CustomError('Application not found', 404);
    const application = await Application_1.Application.findOneAndUpdate({
        _id: req.params.id,
        organizationId,
    }, {
        $set: { stage },
        $push: {
            stageHistory: {
                stage,
                changedAt: new Date(),
                changedBy: req.user.userId,
            },
        },
    }, { new: true })
        .populate('candidateId', 'name email')
        .populate('jobId', 'title');
    if (!application) {
        throw new errorHandler_1.CustomError('Application not found', 404);
    }
    res.json({ success: true, data: application });
}));
// POST /api/candidates/:id/notes
router.post('/:id/notes', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = noteSchema.safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    const organizationId = await (0, organization_1.resolveOrgId)(req.user);
    if (!organizationId)
        throw new errorHandler_1.CustomError('Application not found', 404);
    const application = await Application_1.Application.findOneAndUpdate({
        _id: req.params.id,
        organizationId,
    }, {
        $push: {
            notes: {
                recruiterId: req.user.userId,
                content: parsed.data.content,
                createdAt: new Date(),
            },
        },
    }, { new: true }).populate('notes.recruiterId', 'name avatar');
    if (!application) {
        throw new errorHandler_1.CustomError('Application not found', 404);
    }
    res.json({ success: true, data: application });
}));
// GET /api/candidates/:id/report
router.get('/:id/report', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const organizationId = await (0, organization_1.resolveOrgId)(req.user);
    if (!organizationId)
        throw new errorHandler_1.CustomError('Application not found', 404);
    const application = await Application_1.Application.findOne({
        _id: req.params.id,
        organizationId,
    })
        .populate('candidateId', 'name email avatar createdAt')
        .populate('jobId', 'title department location type skills')
        .populate('notes.recruiterId', 'name avatar')
        .populate('stageHistory.changedBy', 'name');
    if (!application) {
        throw new errorHandler_1.CustomError('Application not found', 404);
    }
    const interview = await Interview_1.Interview.findOne({
        applicationId: application._id,
    }).sort({ createdAt: -1 });
    const report = {
        application,
        scores: application.scores,
        aiAnalysis: application.aiAnalysis,
        stageHistory: application.stageHistory,
        interview: interview
            ? {
                _id: interview._id,
                type: interview.type,
                status: interview.status,
                scheduledAt: interview.scheduledAt,
                duration: interview.duration,
                recordingUrl: interview.recordingUrl,
                transcriptUrl: interview.transcriptUrl,
                feedback: interview.feedback,
                questions: interview.questions,
                aiScores: interview.aiScores,
                proctoringReport: interview.proctoringReport,
                proctoringStatus: interview.proctoringStatus,
                completedAt: interview.completedAt,
            }
            : null,
    };
    res.json({ success: true, data: report });
}));
exports.default = router;
//# sourceMappingURL=candidates.js.map