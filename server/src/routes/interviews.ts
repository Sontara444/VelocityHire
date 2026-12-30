import { Router, Request, Response } from 'express'
import mongoose from 'mongoose'
import { z } from 'zod'
import { Interview } from '../models/Interview'
import { Application } from '../models/Application'
import { Job } from '../models/Job'
import { User } from '../models/User'
import { authMiddleware, requireRole, JwtPayload } from '../middleware/auth'
import { asyncWrapper, CustomError } from '../middleware/errorHandler'
import { resolveOrgId } from '../utils/organization'
import { syncJobCounters } from '../utils/jobCounters'
import { evaluateInterviewAnswers } from '../services/aiService'
import { notifyUser } from '../services/emailService'
import { requireOrgFeature } from '../utils/orgSettings'

const router = Router()

router.use(authMiddleware)

const STAGE_RANK: Record<string, number> = {
  applied: 0,
  screened: 1,
  assessment: 2,
  interview: 3,
  shortlisted: 4,
  hired: 5,
}

async function findAuthorizedInterview(
  interviewId: string,
  jwtUser: JwtPayload,
  populateOptions?: Array<{ path: string; select?: string }>
) {
  if (!mongoose.Types.ObjectId.isValid(interviewId)) {
    throw new CustomError('Interview not found', 404)
  }

  if (jwtUser.role === 'candidate') {
    let q = Interview.findOne({ _id: interviewId, candidateId: jwtUser.userId })
    if (populateOptions) {
      for (const pop of populateOptions) {
        q = pop.select ? q.populate(pop.path, pop.select) : q.populate(pop.path)
      }
    }
    const doc = await q
    if (!doc) throw new CustomError('Interview not found', 404)
    return doc
  }

  const organizationId = await resolveOrgId(jwtUser)
  if (!organizationId) {
    throw new CustomError('Interview not found', 404)
  }

  let q = Interview.findById(interviewId)
  if (populateOptions) {
    for (const pop of populateOptions) {
      q = pop.select ? q.populate(pop.path, pop.select) : q.populate(pop.path)
    }
  }
  const doc = await q
  if (!doc) {
    throw new CustomError('Interview not found', 404)
  }

  const rawJobId =
    doc.jobId && typeof doc.jobId === 'object' && '_id' in (doc.jobId as object)
      ? (doc.jobId as { _id: unknown })._id
      : doc.jobId
  const rawAppId =
    doc.applicationId &&
    typeof doc.applicationId === 'object' &&
    '_id' in (doc.applicationId as object)
      ? (doc.applicationId as { _id: unknown })._id
      : doc.applicationId

  const [ownsJob, ownsApp] = await Promise.all([
    rawJobId ? Job.exists({ _id: rawJobId, organizationId }) : Promise.resolve(null),
    rawAppId ? Application.exists({ _id: rawAppId, organizationId }) : Promise.resolve(null),
  ])

  if (!ownsJob && !ownsApp) {
    throw new CustomError('Interview not found', 404)
  }

  return doc
}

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

async function notifyCandidateForInterview(opts: {
  candidateId: unknown
  jobId: unknown
  titlePrefix: string
  message: string
  link: string
  jobTitle?: string
  ctaLabel?: string
  eventKey?: string
}): Promise<void> {
  const candidateId = String(opts.candidateId)
  const [cand, job] = await Promise.all([
    User.findById(candidateId).select('email'),
    opts.jobTitle
      ? Promise.resolve({ title: opts.jobTitle })
      : Job.findById(String(opts.jobId)).select('title'),
  ])

  await notifyUser({
    userId: candidateId,
    type: 'interview',
    title: `${opts.titlePrefix} — ${job?.title || 'Position'}`,
    message: opts.message,
    link: opts.link,
    emailTo: cand?.email,
    respectPreferences: false,
    ctaLabel: opts.ctaLabel ?? 'View Interview',
    eventKey: opts.eventKey,
  })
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
      if (jobId) {
        const ownsRequestedJob = orgJobIds.some((id) => String(id) === String(jobId))
        if (!ownsRequestedJob) {
          return res.json({
            success: true,
            data: [],
            pagination: { page: 1, limit: 20, total: 0, pages: 0 },
          })
        }
        filter.jobId = jobId
      } else {
        filter.jobId = { $in: orgJobIds }
      }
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

const updateInterviewSchema = z.object({
  type: z.enum(['ai', 'human', 'panel']).optional(),
  scheduledAt: z.string().optional(),
  status: z.enum(['scheduled', 'in_progress', 'completed', 'cancelled']).optional(),
  questions: scheduleSchema.shape.questions.optional(),
  feedback: z.string().optional(),
  duration: z.number().optional(),
})

// POST /api/interviews
router.post(
  '/',
  requireRole('recruiter', 'admin'),
  asyncWrapper(async (req: Request, res: Response) => {
    const parsed = scheduleSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new CustomError(parsed.error.errors[0].message, 400)
    }

    const organizationId = await resolveOrgId(req.user!)
    if (!organizationId) {
      throw new CustomError('Application not found', 404)
    }

    const [appDoc, jobDoc] = await Promise.all([
      Application.findOne({ _id: parsed.data.applicationId, organizationId }),
      Job.findOne({ _id: parsed.data.jobId, organizationId }).select('title'),
    ])

    if (
      !appDoc ||
      !jobDoc ||
      String(appDoc.jobId) !== String(jobDoc._id) ||
      String(appDoc.candidateId) !== String(parsed.data.candidateId)
    ) {
      throw new CustomError('Application or job not found in your organization', 404)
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
    await syncJobCounters(jobDoc._id)

    await notifyCandidateForInterview({
      candidateId: parsed.data.candidateId,
      jobId: jobDoc._id,
      jobTitle: jobDoc.title,
      titlePrefix: 'Interview Scheduled',
      message: `Your ${parsed.data.type.toUpperCase()} interview${interview.scheduledAt ? ` is scheduled for ${interview.scheduledAt.toLocaleString()}` : ' is ready'}.`,
      link: `/candidate/interview/${interview._id}`,
      ctaLabel: 'Open Interview',
      eventKey: `iv-scheduled:${interview._id}`,
    })

    res.status(201).json({ success: true, data: interview })
  })
)

// GET /api/interviews/:id
router.get(
  '/:id',
  asyncWrapper(async (req: Request, res: Response) => {
    const interview = await findAuthorizedInterview(req.params.id, req.user!, [
      { path: 'candidateId', select: 'name email avatar' },
      { path: 'jobId', select: 'title department location' },
      { path: 'applicationId' },
    ])

    res.json({ success: true, data: interview })
  })
)

// PUT /api/interviews/:id
router.put(
  '/:id',
  requireRole('recruiter', 'admin'),
  asyncWrapper(async (req: Request, res: Response) => {
    const parsed = updateInterviewSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new CustomError(parsed.error.errors[0].message, 400)
    }

    const existing = await findAuthorizedInterview(req.params.id, req.user!)

    const updateData: Record<string, unknown> = { ...parsed.data }
    if (parsed.data.scheduledAt !== undefined) {
      updateData.scheduledAt = new Date(parsed.data.scheduledAt)
    }

    const interview = await Interview.findByIdAndUpdate(
      req.params.id,
      { $set: updateData },
      { new: true, runValidators: true }
    )

    if (!interview) {
      throw new CustomError('Interview not found', 404)
    }

    const prevTime = existing.scheduledAt ? new Date(existing.scheduledAt).getTime() : null
    const nextTime = interview.scheduledAt ? new Date(interview.scheduledAt).getTime() : null
    const scheduleActuallyChanged =
      prevTime !== nextTime || existing.type !== interview.type
    const justCancelled = existing.status !== 'cancelled' && interview.status === 'cancelled'

    if (justCancelled) {
      await notifyCandidateForInterview({
        candidateId: interview.candidateId,
        jobId: interview.jobId,
        titlePrefix: 'Interview Cancelled',
        message: `Your ${interview.type.toUpperCase()} interview${interview.scheduledAt ? ` scheduled for ${interview.scheduledAt.toLocaleString()}` : ''} has been cancelled.`,
        link: `/candidate/interview`,
        ctaLabel: 'View Interviews',
        eventKey: `iv-cancelled:${interview._id}`,
      })
    } else if (
      scheduleActuallyChanged &&
      interview.status !== 'completed' &&
      interview.status !== 'cancelled'
    ) {
      await notifyCandidateForInterview({
        candidateId: interview.candidateId,
        jobId: interview.jobId,
        titlePrefix: 'Interview Rescheduled',
        message: `Your ${interview.type.toUpperCase()} interview${interview.scheduledAt ? ` has been rescheduled to ${interview.scheduledAt.toLocaleString()}` : ' details have been updated'}.`,
        link: `/candidate/interview/${interview._id}`,
        ctaLabel: 'Open Interview',
        eventKey: `iv-rescheduled:${interview._id}:${interview.type}:${nextTime ?? 'none'}`,
      })
    }

    res.json({ success: true, data: interview })
  })
)

// DELETE /api/interviews/:id
router.delete(
  '/:id',
  requireRole('recruiter', 'admin'),
  asyncWrapper(async (req: Request, res: Response) => {
    const existing = await findAuthorizedInterview(req.params.id, req.user!)

    const interview = await Interview.findByIdAndUpdate(
      req.params.id,
      { $set: { status: 'cancelled' } },
      { new: true }
    )

    if (!interview) {
      throw new CustomError('Interview not found', 404)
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
      })
    }

    res.json({ success: true, message: 'Interview cancelled' })
  })
)

// POST /api/interviews/:id/start
router.post(
  '/:id/start',
  asyncWrapper(async (req: Request, res: Response) => {
    await findAuthorizedInterview(req.params.id, req.user!)

    const interview = await Interview.findByIdAndUpdate(
      req.params.id,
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

    const existing = await findAuthorizedInterview(req.params.id, req.user!, [
      { path: 'jobId', select: 'title description skills requirements recruiterId organizationId' },
      { path: 'candidateId', select: 'name' },
    ])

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

    if (req.user!.role === 'candidate') {
      try {
        const job = existing.jobId as unknown as {
          title?: string
          recruiterId?: unknown
          organizationId?: unknown
        } | null
        const cand = existing.candidateId as unknown as { name?: string } | null
        const candName = cand?.name || 'Candidate'
        const jobTitle = job?.title || 'Open Role'
        const rec = job?.recruiterId
          ? await User.findById(job.recruiterId).select('email preferences isActive').lean()
          : job?.organizationId
            ? await User.findOne({
                organizationId: job.organizationId,
                role: { $in: ['recruiter', 'admin'] },
                isActive: true,
              })
                .select('email preferences isActive')
                .lean()
            : null

        if (rec && rec.isActive !== false) {
          const wantsEmail = rec.preferences?.notifications?.interviewScheduled !== false
          await notifyUser({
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
          })
        }
      } catch {
        // Non-fatal: recruiter notification error must not fail interview completion
      }
    }

    res.json({ success: true, data: interview })
  })
)

// GET /api/interviews/:id/transcript
router.get(
  '/:id/transcript',
  asyncWrapper(async (req: Request, res: Response) => {
    const interview = await findAuthorizedInterview(req.params.id, req.user!)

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
  advanceStage: z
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

    await findAuthorizedInterview(req.params.id, req.user!)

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

    let stageUpdated = false
    let currentStage: string | undefined
    if (parsed.data.status === 'cleared' && parsed.data.advanceStage && interview.applicationId) {
      const appDoc = await Application.findById(interview.applicationId)
      if (appDoc) {
        currentStage = appDoc.stage
        const targetRank = STAGE_RANK[parsed.data.advanceStage]
        const currentRank = STAGE_RANK[appDoc.stage]
        const isTerminal = appDoc.stage === 'hired' || appDoc.stage === 'rejected'
        if (
          !isTerminal &&
          targetRank !== undefined &&
          currentRank !== undefined &&
          targetRank > currentRank
        ) {
          appDoc.stage = parsed.data.advanceStage
          appDoc.stageHistory.push({
            stage: parsed.data.advanceStage,
            changedAt: new Date(),
            changedBy: new mongoose.Types.ObjectId(req.user!.userId),
          })
          await appDoc.save()
          await syncJobCounters(appDoc.jobId)
          stageUpdated = true
          currentStage = appDoc.stage
        }
      }
    }

    res.json({ success: true, data: interview, stageUpdated, currentStage })
  })
)

// GET /api/interviews/:id/proctoring-report
router.get(
  '/:id/proctoring-report',
  requireRole('recruiter', 'admin'),
  asyncWrapper(async (req: Request, res: Response) => {
    const interview = await findAuthorizedInterview(req.params.id, req.user!)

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
    const interview = await findAuthorizedInterview(req.params.id, req.user!, [
      { path: 'jobId', select: 'title description skills requirements' },
      { path: 'candidateId', select: 'name' },
    ])

    const organizationId = await resolveOrgId(req.user!)
    if (organizationId) {
      await requireOrgFeature(organizationId, 'aiEnabled')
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

    await notifyUser({
      userId: req.user!.userId,
      type: 'interview',
      title: `AI Interview Score Ready — ${cand?.name || 'Candidate'}`,
      message: `${evaluation.recommendation} (${evaluation.scores.overall}/100) for ${job?.title || 'Open Role'}.`,
      link: `/dashboard/candidates/${interview.applicationId}`,
      sendEmail: false,
      isScoreAlert: true,
    })

    res.json({ success: true, data: { interview, evaluation } })
  })
)

export default router
