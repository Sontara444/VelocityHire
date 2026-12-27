import { Router, Request, Response } from 'express'
import { z } from 'zod'
import { Interview } from '../models/Interview'
import { Application } from '../models/Application'
import { Job } from '../models/Job'
import { User } from '../models/User'
import { authMiddleware, requireRole } from '../middleware/auth'
import { asyncWrapper, CustomError } from '../middleware/errorHandler'
import { resolveOrgId } from '../utils/organization'
import { evaluateInterviewAnswers } from '../services/aiService'
import { notifyUser } from '../services/emailService'

const router = Router()

router.use(authMiddleware)

async function syncApplicationInterviewScore(
  applicationId: unknown,
  interviewScore: number
): Promise<void> {
  if (!applicationId) return
  const appDoc = await Application.findById(applicationId)
  if (!appDoc) return

  const parts = [appDoc.scores?.resume, appDoc.scores?.assessment, interviewScore].filter(
    (n): n is number => typeof n === 'number' && n > 0
  )
  appDoc.scores = {
    ...appDoc.scores,
    interview: interviewScore,
    overall:
      parts.length > 0
        ? Math.round(parts.reduce((s, n) => s + n, 0) / parts.length)
        : interviewScore,
  }
  await appDoc.save()
}

const scheduleSchema = z.object({
  applicationId: z.string(),
  candidateId: z.string(),
  jobId: z.string(),
  type: z.enum(['ai', 'human', 'panel']),
  scheduledAt: z.string().optional(),
  questions: z
    .array(
      z.object({
        id: z.string(),
        text: z.string(),
      })
    )
    .default([]),
})

const completeSchema = z.object({
  aiScores: z
    .object({
      communication: z.number().min(0).max(100),
      technical: z.number().min(0).max(100),
      behavioral: z.number().min(0).max(100),
      overall: z.number().min(0).max(100),
      confidence: z.number().min(0).max(100),
    })
    .optional(),
  transcriptUrl: z.string().optional(),
  recordingUrl: z.string().optional(),
  proctoringReport: z
    .object({
      riskScore: z.number(),
      riskLevel: z.enum(['low', 'medium', 'high']),
      faceDetectionRate: z.number(),
      tabSwitches: z.number(),
      events: z
        .array(
          z.object({
            time: z.number(),
            event: z.string(),
            severity: z.enum(['low', 'medium', 'high']),
          })
        )
        .default([]),
      identityVerified: z.boolean(),
    })
    .optional(),
  feedback: z.string().optional(),
  duration: z.number().optional(),
  answers: z
    .array(
      z.object({
        id: z.string(),
        text: z.string().optional(),
        answer: z.string(),
        score: z.number().optional(),
      })
    )
    .optional(),
})

// GET /api/interviews
router.get(
  '/',
  asyncWrapper(async (req: Request, res: Response) => {
    const { status, candidateId, jobId, page = '1', limit = '20' } = req.query

    const filter: Record<string, unknown> = {}

    if (req.user!.role === 'candidate') {
      filter.candidateId = req.user!.userId
    } else {
      const organizationId = await resolveOrgId(req.user!)
      if (!organizationId) {
        return res.json({
          success: true,
          data: [],
          pagination: { page: 1, limit: 20, total: 0, pages: 0 },
        })
      }
      const orgJobIds = await Job.find({ organizationId }).distinct('_id')
      filter.jobId = jobId ? jobId : { $in: orgJobIds }
    }

    if (status) filter.status = status
    if (candidateId && req.user!.role !== 'candidate') filter.candidateId = candidateId
    if (jobId && req.user!.role === 'candidate') filter.jobId = jobId

    const pageNum = parseInt(page as string, 10)
    const limitNum = parseInt(limit as string, 10)
    const skip = (pageNum - 1) * limitNum

    const [interviews, total] = await Promise.all([
      Interview.find(filter)
        .populate('candidateId', 'name email avatar')
        .populate('jobId', 'title department')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum),
      Interview.countDocuments(filter),
    ])

    res.json({
      success: true,
      data: interviews,
      pagination: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) },
    })
  })
)

// POST /api/interviews
router.post(
  '/',
  requireRole('recruiter', 'admin'),
  asyncWrapper(async (req: Request, res: Response) => {
    const parsed = scheduleSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new CustomError(parsed.error.errors[0].message, 400)
    }

    const interview = new Interview({
      ...parsed.data,
      scheduledAt: parsed.data.scheduledAt ? new Date(parsed.data.scheduledAt) : undefined,
      status: 'scheduled',
    })

    await interview.save()

    // Update application stage
    await Application.findByIdAndUpdate(parsed.data.applicationId, {
      $set: { stage: 'interview' },
      $push: {
        stageHistory: {
          stage: 'interview',
          changedAt: new Date(),
          changedBy: req.user!.userId,
        },
      },
    })

    const [cand, job] = await Promise.all([
      User.findById(parsed.data.candidateId).select('email'),
      Job.findById(parsed.data.jobId).select('title'),
    ])
    await notifyUser({
      userId: parsed.data.candidateId,
      type: 'interview',
      title: `Interview Scheduled — ${job?.title || 'Position'}`,
      message: `Your ${parsed.data.type.toUpperCase()} interview${interview.scheduledAt ? ` is scheduled for ${interview.scheduledAt.toLocaleString()}` : ' is ready'}.`,
      link: `/candidate/interview/${interview._id}`,
      emailTo: cand?.email,
    })

    res.status(201).json({ success: true, data: interview })
  })
)

// GET /api/interviews/:id
router.get(
  '/:id',
  asyncWrapper(async (req: Request, res: Response) => {
    const query: Record<string, unknown> = { _id: req.params.id }
    if (req.user!.role === 'candidate') {
      query.candidateId = req.user!.userId
    }

    const interview = await Interview.findOne(query)
      .populate('candidateId', 'name email avatar')
      .populate('jobId', 'title department location')
      .populate('applicationId')

    if (!interview) {
      throw new CustomError('Interview not found', 404)
    }

    res.json({ success: true, data: interview })
  })
)

// PUT /api/interviews/:id
router.put(
  '/:id',
  requireRole('recruiter', 'admin'),
  asyncWrapper(async (req: Request, res: Response) => {
    const interview = await Interview.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { new: true, runValidators: true }
    )

    if (!interview) {
      throw new CustomError('Interview not found', 404)
    }

    res.json({ success: true, data: interview })
  })
)

// DELETE /api/interviews/:id
router.delete(
  '/:id',
  requireRole('recruiter', 'admin'),
  asyncWrapper(async (req: Request, res: Response) => {
    const interview = await Interview.findByIdAndUpdate(
      req.params.id,
      { $set: { status: 'cancelled' } },
      { new: true }
    )

    if (!interview) {
      throw new CustomError('Interview not found', 404)
    }

    res.json({ success: true, message: 'Interview cancelled' })
  })
)

// POST /api/interviews/:id/start
router.post(
  '/:id/start',
  asyncWrapper(async (req: Request, res: Response) => {
    const query: Record<string, unknown> = { _id: req.params.id }
    if (req.user!.role === 'candidate') {
      query.candidateId = req.user!.userId
    }

    const interview = await Interview.findOneAndUpdate(
      query,
      {
        $set: {
          status: 'in_progress',
          startedAt: new Date(),
        },
      },
      { new: true }
    )

    if (!interview) {
      throw new CustomError('Interview not found', 404)
    }

    res.json({ success: true, data: interview })
  })
)

// POST /api/interviews/:id/complete
router.post(
  '/:id/complete',
  asyncWrapper(async (req: Request, res: Response) => {
    const parsed = completeSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new CustomError(parsed.error.errors[0].message, 400)
    }

    const { aiScores, transcriptUrl, recordingUrl, proctoringReport, feedback, duration, answers } =
      parsed.data

    const query: Record<string, unknown> = { _id: req.params.id }
    if (req.user!.role === 'candidate') {
      query.candidateId = req.user!.userId
    }

    const existing = await Interview.findOne(query)
      .populate('jobId', 'title description skills requirements')
      .populate('candidateId', 'name')
    if (!existing) {
      throw new CustomError('Interview not found', 404)
    }

    const updateData: Record<string, unknown> = {
      status: 'completed',
      completedAt: new Date(),
    }

    if (transcriptUrl) updateData.transcriptUrl = transcriptUrl
    if (recordingUrl) updateData.recordingUrl = recordingUrl
    if (proctoringReport) updateData.proctoringReport = proctoringReport
    if (duration !== undefined) updateData.duration = duration

    let finalQuestions = (existing.questions ?? []).map((q) => ({
      id: q.id,
      text: q.text,
      answer: q.answer,
      score: q.score,
    }))

    if (answers && answers.length > 0) {
      const existingTextById = new Map(existing.questions.map((q) => [q.id, q.text]))
      finalQuestions = answers.map((a) => ({
        id: a.id,
        text: a.text || existingTextById.get(a.id) || 'Interview Question',
        answer: a.answer,
        score: a.score,
      }))
    }

    if (req.user!.role === 'candidate') {
      // Never trust client-submitted scores; evaluate AI interviews server-side
      if (existing.type === 'ai') {
        const job = existing.jobId as unknown as {
          title?: string
          description?: string
          skills?: string[]
          requirements?: string[]
        } | null
        const cand = existing.candidateId as unknown as { name?: string } | null
        const evaluation = await evaluateInterviewAnswers({
          candidateName: cand?.name,
          questions: finalQuestions,
          jobContext: {
            title: job?.title,
            description: job?.description,
            skills: job?.skills,
            requirements: job?.requirements,
          },
        })
        updateData.aiScores = evaluation.scores
        updateData.feedback = `${evaluation.recommendation} — ${evaluation.insights.join('. ')}.`
        if (evaluation.questionScores) {
          finalQuestions = finalQuestions.map((q, i) => ({
            ...q,
            score: evaluation.questionScores?.[i] ?? q.score,
          }))
        }
      }
    } else {
      if (aiScores) updateData.aiScores = aiScores
      if (feedback) updateData.feedback = feedback
    }

    updateData.questions = finalQuestions

    const interview = await Interview.findByIdAndUpdate(
      req.params.id,
      { $set: updateData },
      { new: true }
    )

    if (!interview) {
      throw new CustomError('Interview not found', 404)
    }

    if (interview.aiScores?.overall) {
      await syncApplicationInterviewScore(interview.applicationId, interview.aiScores.overall)
    }

    res.json({ success: true, data: interview })
  })
)

// GET /api/interviews/:id/transcript
router.get(
  '/:id/transcript',
  asyncWrapper(async (req: Request, res: Response) => {
    const query: Record<string, unknown> = { _id: req.params.id }
    if (req.user!.role === 'candidate') {
      query.candidateId = req.user!.userId
    }

    const interview = await Interview.findOne(query).select(
      'transcriptUrl questions status completedAt'
    )

    if (!interview) {
      throw new CustomError('Interview not found', 404)
    }

    if (interview.status !== 'completed') {
      throw new CustomError('Transcript not available until interview is completed', 400)
    }

    res.json({
      success: true,
      data: {
        transcriptUrl: interview.transcriptUrl,
        questions: interview.questions,
        completedAt: interview.completedAt,
      },
    })
  })
)

const proctoringActionSchema = z.object({
  status: z.enum(['pending', 'cleared', 'flagged']),
  note: z.string().optional(),
  advanceStage: z.string().optional(),
})

// PATCH /api/interviews/:id/proctoring
router.patch(
  '/:id/proctoring',
  requireRole('recruiter', 'admin'),
  asyncWrapper(async (req: Request, res: Response) => {
    const parsed = proctoringActionSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new CustomError(parsed.error.errors[0].message, 400)
    }

    const update: Record<string, unknown> = {
      proctoringStatus: parsed.data.status,
    }
    if (parsed.data.note !== undefined) {
      update.proctoringNote = parsed.data.note
    }

    const interview = await Interview.findByIdAndUpdate(
      req.params.id,
      { $set: update },
      { new: true }
    )

    if (!interview) {
      throw new CustomError('Interview not found', 404)
    }

    if (parsed.data.status === 'cleared' && parsed.data.advanceStage) {
      await Application.findByIdAndUpdate(interview.applicationId, {
        $set: { stage: parsed.data.advanceStage },
        $push: {
          stageHistory: {
            stage: parsed.data.advanceStage,
            changedAt: new Date(),
            changedBy: req.user!.userId,
          },
        },
      })
    }

    res.json({ success: true, data: interview })
  })
)

// GET /api/interviews/:id/proctoring-report
router.get(
  '/:id/proctoring-report',
  requireRole('recruiter', 'admin'),
  asyncWrapper(async (req: Request, res: Response) => {
    const interview = await Interview.findById(req.params.id).select(
      'proctoringReport candidateId jobId completedAt'
    )

    if (!interview) {
      throw new CustomError('Interview not found', 404)
    }

    res.json({
      success: true,
      data: {
        proctoringReport: interview.proctoringReport,
        candidateId: interview.candidateId,
        jobId: interview.jobId,
        completedAt: interview.completedAt,
      },
    })
  })
)

// POST /api/interviews/:id/ai-evaluate — grade completed interview transcript with AI/fallback
router.post(
  '/:id/ai-evaluate',
  requireRole('recruiter', 'admin'),
  asyncWrapper(async (req: Request, res: Response) => {
    const interview = await Interview.findById(req.params.id)
      .populate('jobId', 'title description skills requirements')
      .populate('candidateId', 'name')

    if (!interview) {
      throw new CustomError('Interview not found', 404)
    }

    const job = interview.jobId as unknown as {
      title?: string
      description?: string
      skills?: string[]
      requirements?: string[]
    } | null
    const cand = interview.candidateId as unknown as { name?: string } | null

    const evaluation = await evaluateInterviewAnswers({
      candidateName: cand?.name,
      questions: interview.questions ?? [],
      jobContext: {
        title: job?.title,
        description: job?.description,
        skills: job?.skills,
        requirements: job?.requirements,
      },
      existingNotes: interview.feedback,
    })

    if (evaluation.questionScores && interview.questions?.length) {
      interview.questions = interview.questions.map((q, i) => ({
        id: q.id,
        text: q.text,
        answer: q.answer,
        score: evaluation.questionScores?.[i] ?? q.score,
      }))
    }
    interview.aiScores = evaluation.scores
    interview.status = 'completed'
    interview.completedAt = interview.completedAt ?? new Date()
    interview.feedback = `${evaluation.recommendation} — ${evaluation.insights.join('. ')}.`
    await interview.save()

    await syncApplicationInterviewScore(interview.applicationId, evaluation.scores.overall)

    res.json({ success: true, data: { interview, evaluation } })
  })
)

export default router
