import { Router, Request, Response } from 'express'
import mongoose from 'mongoose'
import { z } from 'zod'
import { v4 as uuidv4 } from 'uuid'
import { Assessment } from '../models/Assessment'
import { Application } from '../models/Application'
import { authMiddleware, requireRole } from '../middleware/auth'
import { asyncWrapper, CustomError } from '../middleware/errorHandler'
import {
  generateQuestions,
  gradeOpenAssessmentAnswer,
} from '../services/aiService'
import { resolveOrgId } from '../utils/organization'
import { notifyUser } from '../services/emailService'
import { syncJobCounters } from '../utils/jobCounters'

const router = Router()

router.use(authMiddleware)

const questionSchema = z.object({
  text: z.string().min(1),
  options: z.array(z.string()).default([]),
  correct: z.union([z.number(), z.string()]).default(''),
  starterCode: z.string().optional(),
  expectedKeywords: z.array(z.string()).default([]),
  explanation: z.string().optional(),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  points: z.number().default(1),
  tags: z.array(z.string()).default([]),
})

const assessmentSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  type: z.enum(['coding', 'mcq', 'aptitude', 'behavioral']),
  jobId: z.string().optional().nullable(),
  timeLimit: z.number().min(1),
  passingScore: z.number().min(0).max(100),
  dueDate: z.string().optional().nullable(),
  questions: z.array(questionSchema).default([]),
})

function parseDueDateInput(raw?: string | null): Date | undefined {
  if (!raw || !raw.trim()) return undefined
  const s = raw.trim()
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T23:59:59.999Z` : s
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? undefined : d
}

const submitSchema = z.object({
  answers: z.array(
    z.object({
      questionId: z.string(),
      answer: z.union([z.number(), z.string()]),
    })
  ),
  applicationId: z.string(),
  timeTaken: z.number().optional(),
})

// GET /api/assessments
router.get(
  '/',
  requireRole('recruiter', 'admin'),
  asyncWrapper(async (req: Request, res: Response) => {
    const organizationId = await resolveOrgId(req.user!)
    if (!organizationId) {
      return res.json({
        success: true,
        data: [],
        pagination: { page: 1, limit: 20, total: 0, pages: 0 },
      })
    }

    const { jobId, type, page = '1', limit = '20' } = req.query
    const filter: Record<string, unknown> = {
      organizationId,
    }
    if (jobId) filter.jobId = jobId
    if (type) filter.type = type

    const pageNum = parseInt(page as string, 10)
    const limitNum = parseInt(limit as string, 10)
    const skip = (pageNum - 1) * limitNum

    const [assessments, total] = await Promise.all([
      Assessment.find(filter)
        .populate('jobId', 'title department')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum),
      Assessment.countDocuments(filter),
    ])

    const formatted = assessments.map((a) => {
      const obj = a.toObject()
      return {
        ...obj,
        questionCount: obj.questions.length,
        questions: undefined,
      }
    })

    res.json({
      success: true,
      data: formatted,
      pagination: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) },
    })
  })
)

const generateQuestionsSchema = z.object({
  jobTitle: z.string().min(1),
  skills: z.array(z.string()).default([]),
  count: z.number().min(1).max(20).default(5),
  type: z.enum(['mcq', 'aptitude', 'behavioral', 'coding']).default('mcq'),
})

// POST /api/assessments/generate
router.post(
  '/generate',
  requireRole('recruiter', 'admin'),
  asyncWrapper(async (req: Request, res: Response) => {
    const parsed = generateQuestionsSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new CustomError(parsed.error.errors[0].message, 400)
    }

    const { jobTitle, skills, count, type } = parsed.data
    const questions = await generateQuestions(jobTitle, skills, count, type)
    res.json({ success: true, data: questions })
  })
)

// POST /api/assessments
router.post(
  '/',
  requireRole('recruiter', 'admin'),
  asyncWrapper(async (req: Request, res: Response) => {
    const parsed = assessmentSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new CustomError(parsed.error.errors[0].message, 400)
    }

    const organizationId = await resolveOrgId(req.user!, true)
    if (!organizationId) {
      throw new CustomError('User account not found', 404)
    }

    const questionsWithIds = parsed.data.questions.map((q) => ({
      ...q,
      id: uuidv4(),
    }))

    const { jobId, dueDate, ...restData } = parsed.data
    const parsedDueDate = parseDueDateInput(dueDate)
    const assessment = new Assessment({
      ...restData,
      ...(jobId ? { jobId } : {}),
      ...(parsedDueDate ? { dueDate: parsedDueDate } : {}),
      questions: questionsWithIds,
      organizationId,
    })

    await assessment.save()

    res.status(201).json({ success: true, data: assessment })
  })
)

// GET /api/assessments/me (candidate: assessments for their assessment-stage applications)
router.get(
  '/me',
  asyncWrapper(async (req: Request, res: Response) => {
    const pendingApps = await Application.find({
      candidateId: req.user!.userId,
      stage: 'assessment',
      'scores.assessment': { $exists: false },
    }).populate('jobId', 'title department')

    const completedApps = await Application.find({
      candidateId: req.user!.userId,
      'scores.assessment': { $exists: true },
    }).populate('jobId', 'title department')

    const allApps = [...pendingApps, ...completedApps]
    const jobIds = allApps.map((a) => (a.jobId as unknown as { _id: unknown })._id).filter(Boolean)
    const assignedIds = allApps.map((a) => a.assessmentId).filter(Boolean)

    const orFilters: Record<string, unknown>[] = []
    if (assignedIds.length > 0) orFilters.push({ _id: { $in: assignedIds } })
    if (jobIds.length > 0) orFilters.push({ jobId: { $in: jobIds } })

    const assessments =
      orFilters.length > 0
        ? await Assessment.find({ isActive: true, $or: orFilters }).select('-questions')
        : []

    const byId = new Map(assessments.map((a) => [String(a._id), a]))
    const byJobId = new Map(
      assessments.filter((a) => a.jobId).map((a) => [String(a.jobId), a])
    )

    const now = Date.now()
    const mappedPending = pendingApps.map((app) => {
      const jid = String((app.jobId as unknown as { _id: unknown })._id)
      const a = (app.assessmentId ? byId.get(String(app.assessmentId)) : undefined) ?? byJobId.get(jid)
      const job = app.jobId as unknown as { _id: unknown; title: string; department: string } | null
      const dueDate = a?.dueDate ? new Date(a.dueDate) : undefined
      const isExpired = Boolean(dueDate && dueDate.getTime() < now)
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
        status: isExpired ? ('expired' as const) : ('pending' as const),
      }
    })

    const pending = mappedPending.filter((p) => p.status === 'pending')
    const expired = mappedPending.filter((p) => p.status === 'expired')

    const completed = completedApps.map((app) => {
      const jid = String((app.jobId as unknown as { _id: unknown })._id)
      const a = (app.assessmentId ? byId.get(String(app.assessmentId)) : undefined) ?? byJobId.get(jid)
      const job = app.jobId as unknown as { _id: unknown; title: string; department: string } | null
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
        status: 'completed' as const,
        score: app.scores.assessment ?? 0,
        completedAt: app.updatedAt,
      }
    })

    res.json({ success: true, data: { pending, completed, expired } })
  })
)

// GET /api/assessments/:id
router.get(
  '/:id',
  asyncWrapper(async (req: Request, res: Response) => {
    const organizationId = await resolveOrgId(req.user!)
    if (!organizationId) throw new CustomError('Assessment not found', 404)

    const assessment = await Assessment.findOne({
      _id: req.params.id,
      organizationId,
    }).populate('jobId', 'title department')

    if (!assessment) {
      throw new CustomError('Assessment not found', 404)
    }

    res.json({ success: true, data: assessment })
  })
)

// PUT /api/assessments/:id
router.put(
  '/:id',
  requireRole('recruiter', 'admin'),
  asyncWrapper(async (req: Request, res: Response) => {
    const parsed = assessmentSchema.partial().safeParse(req.body)
    if (!parsed.success) {
      throw new CustomError(parsed.error.errors[0].message, 400)
    }

    const updateData: Record<string, unknown> = { ...parsed.data }
    const unsetData: Record<string, 1> = {}
    if (parsed.data.jobId === '' || parsed.data.jobId === null) {
      delete updateData.jobId
      unsetData.jobId = 1
    }
    if (parsed.data.dueDate === '' || parsed.data.dueDate === null) {
      delete updateData.dueDate
      unsetData.dueDate = 1
    } else if (parsed.data.dueDate) {
      const parsedDue = parseDueDateInput(parsed.data.dueDate)
      if (parsedDue) updateData.dueDate = parsedDue
      else delete updateData.dueDate
    }
    if (parsed.data.questions) {
      const mapped = parsed.data.questions.map((q) => ({
        ...q,
        id: (q as { id?: string }).id || uuidv4(),
      }))
      updateData.questions = mapped
      updateData.totalPoints = mapped.reduce((sum, q) => sum + (q.points ?? 1), 0)
    }

    const organizationId = await resolveOrgId(req.user!)
    if (!organizationId) throw new CustomError('Assessment not found', 404)

    const updateQuery: Record<string, unknown> = { $set: updateData }
    if (Object.keys(unsetData).length > 0) updateQuery.$unset = unsetData

    const assessment = await Assessment.findOneAndUpdate(
      { _id: req.params.id, organizationId },
      updateQuery,
      { new: true, runValidators: true }
    )

    if (!assessment) {
      throw new CustomError('Assessment not found', 404)
    }

    res.json({ success: true, data: assessment })
  })
)

// DELETE /api/assessments/:id
router.delete(
  '/:id',
  requireRole('recruiter', 'admin'),
  asyncWrapper(async (req: Request, res: Response) => {
    const organizationId = await resolveOrgId(req.user!)
    if (!organizationId) throw new CustomError('Assessment not found', 404)

    const assessment = await Assessment.findOneAndUpdate(
      { _id: req.params.id, organizationId },
      { $set: { isActive: false } },
      { new: true }
    )

    if (!assessment) {
      throw new CustomError('Assessment not found', 404)
    }

    res.json({ success: true, message: 'Assessment deactivated' })
  })
)

// POST /api/assessments/:id/assign
router.post(
  '/:id/assign',
  requireRole('recruiter', 'admin'),
  asyncWrapper(async (req: Request, res: Response) => {
    const { applicationId } = req.body

    if (!applicationId) {
      throw new CustomError('applicationId is required', 400)
    }

    const organizationId = await resolveOrgId(req.user!)
    if (!organizationId) throw new CustomError('Assessment not found', 404)

    const assessment = await Assessment.findOne({
      _id: req.params.id,
      organizationId,
    })

    if (!assessment) {
      throw new CustomError('Assessment not found', 404)
    }

    const application = await Application.findOneAndUpdate(
      { _id: applicationId, organizationId },
      {
        $set: { stage: 'assessment', assessmentId: assessment._id },
        $push: {
          stageHistory: {
            stage: 'assessment',
            changedAt: new Date(),
            changedBy: req.user!.userId,
          },
        },
      },
      { new: true }
    ).populate('candidateId', 'name email')

    if (!application) {
      throw new CustomError('Application not found', 404)
    }

    await syncJobCounters(application.jobId)

    const cand = application.candidateId as unknown as { _id: string; email?: string } | null
    if (cand?._id) {
      await notifyUser({
        userId: cand._id,
        type: 'assessment',
        title: `Assessment Assigned — ${assessment.title}`,
        message: `You have been invited to complete "${assessment.title}" (${assessment.timeLimit} min).`,
        link: `/candidate/assessments/${assessment._id}?applicationId=${application._id}`,
        emailTo: cand.email,
      })
    }

    res.json({
      success: true,
      message: 'Assessment assigned',
      data: { assessment: assessment._id, application: application._id },
    })
  })
)

// GET /api/assessments/:id/questions (candidates: randomized)
router.get(
  '/:id/questions',
  asyncWrapper(async (req: Request, res: Response) => {
    const assessment = await Assessment.findOne({
      _id: req.params.id,
      isActive: true,
    })

    if (!assessment) {
      throw new CustomError('Assessment not found', 404)
    }

    if (req.user!.role === 'candidate') {
      if (assessment.dueDate && new Date(assessment.dueDate) < new Date()) {
        throw new CustomError('This assessment has expired', 410)
      }
      const ownershipOr: Record<string, unknown>[] = [{ assessmentId: assessment._id }]
      if (assessment.jobId) ownershipOr.push({ jobId: assessment.jobId })
      const reqAppId =
        typeof req.query.applicationId === 'string' && req.query.applicationId.trim()
          ? req.query.applicationId.trim()
          : undefined

      if (reqAppId) {
        if (!mongoose.Types.ObjectId.isValid(reqAppId)) {
          throw new CustomError('Assessment not assigned to you', 403)
        }
        const appDoc = await Application.findOne({
          _id: reqAppId,
          candidateId: req.user!.userId,
          $or: ownershipOr,
        }).select('scores')
        if (!appDoc) {
          throw new CustomError('Assessment not assigned to you', 403)
        }
        if (appDoc.scores?.assessment !== undefined && appDoc.scores?.assessment !== null) {
          throw new CustomError('Assessment has already been submitted for this application', 409)
        }
      } else {
        const hasApp = await Application.exists({
          candidateId: req.user!.userId,
          $or: ownershipOr,
        })
        if (!hasApp) {
          throw new CustomError('Assessment not assigned to you', 403)
        }
      }
    } else {
      const orgId = await resolveOrgId(req.user!)
      if (!orgId || String(assessment.organizationId) !== orgId) {
        throw new CustomError('Assessment not found', 404)
      }
    }

    // Convert to plain objects so spread works correctly (Mongoose subdocs have non-enumerable fields)
    let questions = assessment.questions.map(q => (q as unknown as { toObject?: () => Record<string, unknown> }).toObject?.() ?? { ...q as unknown as Record<string, unknown> })

    // Randomize order for candidates and strip correct answers
    if (req.user!.role === 'candidate') {
      questions = questions.sort(() => Math.random() - 0.5)
      questions = questions.map((q) => {
        const { correct: _c, explanation: _e, ...rest } = q as Record<string, unknown>
        void _c; void _e
        return rest
      })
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
    })
  })
)

// POST /api/assessments/:id/submit
router.post(
  '/:id/submit',
  asyncWrapper(async (req: Request, res: Response) => {
    const parsed = submitSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new CustomError(parsed.error.errors[0].message, 400)
    }

    const { answers, applicationId } = parsed.data

    const assessment = await Assessment.findOne({
      _id: req.params.id,
      isActive: true,
    })

    if (!assessment) {
      throw new CustomError('Assessment not found', 404)
    }

    let appDoc: InstanceType<typeof Application> | null = null
    if (req.user!.role === 'candidate') {
      if (assessment.dueDate && new Date(assessment.dueDate) < new Date()) {
        throw new CustomError('This assessment has expired', 410)
      }
      if (!mongoose.Types.ObjectId.isValid(applicationId)) {
        throw new CustomError('Valid applicationId is required', 400)
      }
      const ownershipOr: Record<string, unknown>[] = [{ assessmentId: assessment._id }]
      if (assessment.jobId) ownershipOr.push({ jobId: assessment.jobId })
      appDoc = await Application.findOne({
        _id: applicationId,
        candidateId: req.user!.userId,
        $or: ownershipOr,
      })
      if (!appDoc) {
        throw new CustomError('Application not found for this assessment', 403)
      }
    } else {
      const orgId = await resolveOrgId(req.user!)
      if (!orgId || String(assessment.organizationId) !== orgId) {
        throw new CustomError('Assessment not found', 404)
      }
      if (mongoose.Types.ObjectId.isValid(applicationId)) {
        appDoc = await Application.findOne({
          _id: applicationId,
          organizationId: orgId,
        })
      }
    }

    if (appDoc && appDoc.scores?.assessment !== undefined && appDoc.scores?.assessment !== null) {
      throw new CustomError('Assessment has already been submitted for this application', 409)
    }

    let earnedPoints = 0
    const breakdown = assessment.questions.map((question) => {
      const submitted = answers.find((a) => a.questionId === question.id)
      let isCorrect = false
      let pts = 0

      if ((question.options ?? []).length > 0) {
        isCorrect =
          submitted !== undefined &&
          String(submitted.answer) === String(question.correct)
        pts = isCorrect ? question.points : 0
      } else {
        const graded = gradeOpenAssessmentAnswer(
          question,
          submitted?.answer,
          assessment.type === 'coding'
        )
        isCorrect = graded.isCorrect
        pts = graded.earnedPoints
      }

      earnedPoints += pts
      return {
        questionId: question.id,
        question: question.text,
        submitted: submitted?.answer,
        correct: question.correct,
        isCorrect,
        points: pts,
        explanation: question.explanation,
      }
    })

    const totalPoints = assessment.totalPoints || 1
    const scorePercent = Math.round((earnedPoints / totalPoints) * 100)
    const passed = scorePercent >= assessment.passingScore

    if (appDoc) {
      const parts = [appDoc.scores?.resume, scorePercent, appDoc.scores?.interview].filter(
        (n): n is number => typeof n === 'number' && n > 0
      )
      const overall = parts.length > 0 ? Math.round(parts.reduce((s, n) => s + n, 0) / parts.length) : scorePercent
      appDoc.scores = {
        ...appDoc.scores,
        assessment: scorePercent,
        overall,
      }
      await appDoc.save()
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
    })
  })
)

// GET /api/assessments/:id/results
router.get(
  '/:id/results',
  requireRole('recruiter', 'admin'),
  asyncWrapper(async (req: Request, res: Response) => {
    const organizationId = await resolveOrgId(req.user!)
    if (!organizationId) throw new CustomError('Assessment not found', 404)

    const assessment = await Assessment.findOne({
      _id: req.params.id,
      organizationId,
    })

    if (!assessment) {
      throw new CustomError('Assessment not found', 404)
    }

    // Find applications assigned to this assessment or matching its linked job
    const matchOr: Record<string, unknown>[] = [{ assessmentId: assessment._id }]
    if (assessment.jobId) matchOr.push({ jobId: assessment.jobId })

    const applications = await Application.find({
      organizationId,
      'scores.assessment': { $exists: true },
      $or: matchOr,
    })
      .populate('candidateId', 'name email')
      .select('candidateId scores stage createdAt')

    const results = applications.map((app) => ({
      candidate: app.candidateId,
      score: app.scores.assessment,
      stage: app.stage,
      appliedAt: app.createdAt,
      passed: (app.scores.assessment ?? 0) >= assessment.passingScore,
    }))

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
          averageScore:
            results.length > 0
              ? Math.round(
                  results.reduce((s, r) => s + (r.score ?? 0), 0) / results.length
                )
              : 0,
        },
      },
    })
  })
)

export default router
