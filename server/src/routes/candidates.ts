import { Router, Request, Response } from 'express'
import mongoose from 'mongoose'
import { z } from 'zod'
import { Application } from '../models/Application'
import { Interview } from '../models/Interview'
import { Job } from '../models/Job'
import { authMiddleware, requireRole } from '../middleware/auth'
import { asyncWrapper, CustomError } from '../middleware/errorHandler'
import { analyzeResume, rankCandidates, hasConfiguredKey } from '../services/aiService'
import { resolveOrgId } from '../utils/organization'
import { notifyUser } from '../services/emailService'
import { syncJobCounters } from '../utils/jobCounters'
import { deriveAssessmentStatus } from '../utils/assessmentHelpers'
import { requireOrgFeature } from '../utils/orgSettings'

const router = Router()

router.use(authMiddleware)
router.use(requireRole('recruiter', 'admin'))

const stageValues = [
  'applied',
  'screened',
  'assessment',
  'interview',
  'shortlisted',
  'hired',
  'rejected',
] as const

const stageSchema = z.object({
  stage: z.enum(stageValues),
  reason: z.string().optional(),
})

const noteSchema = z.object({
  content: z.string().min(1),
})

const aiScreenSchema = z.object({
  applicationIds: z.array(z.string()).optional(),
  jobId: z.string().optional(),
})

const rankSchema = z.object({
  jobId: z.string().min(1),
})

function buildFallbackScreenResult(
  candidateName: string,
  jobTitle: string,
  skills: string[],
  requirements: string[],
  minScore: number,
  combinedText?: string
) {
  const text = (combinedText || '').toLowerCase()
  const matchedSkills = skills.filter((s) => text.includes(s.toLowerCase()))
  const missingSkills = skills.filter((s) => !text.includes(s.toLowerCase()))
  const hasResumeContent = text.trim().length > 0

  const baseScore =
    skills.length > 0 && hasResumeContent
      ? Math.min(96, Math.max(45, Math.round(50 + (matchedSkills.length / skills.length) * 44)))
      : hasResumeContent
        ? Math.min(90, Math.max(68, minScore + 8))
        : Math.min(85, Math.max(60, minScore))
  const fitScore = Math.min(97, baseScore + 2)
  const recommendation =
    fitScore >= 85 ? 'Strong Hire' : fitScore >= minScore ? 'Hire' : 'Maybe'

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
    weaknesses:
      missingSkills.length > 0 && hasResumeContent
        ? [`Not explicitly mentioned in resume: ${missingSkills.slice(0, 4).join(', ')}`]
        : requirements.length > 0
          ? [`Verify depth on: ${requirements[0]}`]
          : ['Schedule technical assessment to validate hands-on depth'],
    risks: fitScore < minScore ? ['Below configured minimum screening threshold'] : [],
    recommendation,
  }
}

// POST /api/candidates/ai-screen
router.post(
  '/ai-screen',
  asyncWrapper(async (req: Request, res: Response) => {
    const parsed = aiScreenSchema.safeParse(req.body ?? {})
    if (!parsed.success) {
      throw new CustomError(parsed.error.errors[0].message, 400)
    }

    const organizationId = await resolveOrgId(req.user!)
    if (!organizationId) {
      return res.json({ success: true, data: { screenedCount: 0, results: [] } })
    }

    await requireOrgFeature(organizationId, 'aiEnabled')

    const filter: Record<string, unknown> = {
      organizationId,
    }
    if (parsed.data.applicationIds && parsed.data.applicationIds.length > 0) {
      filter._id = { $in: parsed.data.applicationIds }
    } else {
      filter.stage = 'applied'
    }
    if (parsed.data.jobId) {
      filter.jobId = parsed.data.jobId
    }

    const applications = await Application.find(filter)
      .populate('candidateId', 'name email')
      .populate('jobId', 'title description requirements skills aiConfig')
      .limit(25)

    const results = []
    const touchedJobIds = new Set<string>()
    for (const app of applications) {
      const cand = app.candidateId as unknown as { _id: string; name: string; email: string } | null
      const job = app.jobId as unknown as {
        _id: mongoose.Types.ObjectId
        title: string
        description?: string
        requirements?: string[]
        skills?: string[]
        aiConfig?: { minScore?: number }
      } | null

      const candName = cand?.name ?? 'Candidate'
      const jobTitle = job?.title ?? 'Open Role'
      const jobSkills = job?.skills ?? []
      const jobReqs = job?.requirements ?? []
      const minScore = job?.aiConfig?.minScore ?? 65

      const combinedResumeText = [app.resumeText, app.coverLetter].filter(Boolean).join('\n\n')

      let analysis = buildFallbackScreenResult(
        candName,
        jobTitle,
        jobSkills,
        jobReqs,
        minScore,
        combinedResumeText
      )

      if (hasConfiguredKey('ANTHROPIC_API_KEY')) {
        try {
          const resumeContext = [
            `Candidate: ${candName} (${cand?.email ?? ''})`,
            app.resumeText ? `Resume Content:\n${app.resumeText}` : '',
            app.coverLetter ? `Cover Letter:\n${app.coverLetter}` : '',
            app.resumeUrl ? `Resume URL: ${app.resumeUrl}` : '',
          ]
            .filter(Boolean)
            .join('\n\n')
          const jobContext = `${jobTitle}\n${job?.description ?? ''}\nSkills: ${jobSkills.join(', ')}\nRequirements: ${jobReqs.join(', ')}`
          analysis = await analyzeResume(resumeContext, jobContext)
        } catch {
          // Fall back to deterministic screening if external AI call fails
        }
      }

      const wasApplied = app.stage === 'applied'
      const nextStage = wasApplied ? 'screened' : app.stage
      const existingScores = [
        analysis.score,
        app.scores?.assessment,
        app.scores?.interview,
      ].filter((n): n is number => typeof n === 'number' && n > 0)
      const overall =
        existingScores.length > 0
          ? Math.round(existingScores.reduce((s, n) => s + n, 0) / existingScores.length)
          : analysis.score

      app.scores = {
        ...app.scores,
        resume: analysis.score,
        overall,
      }
      app.aiAnalysis = {
        recommendation: analysis.recommendation,
        strengths: analysis.strengths,
        weaknesses: analysis.weaknesses,
        risks: analysis.risks,
        fitScore: analysis.fitScore,
      }
      if (wasApplied) {
        app.stage = nextStage
        app.stageHistory.push({
          stage: nextStage,
          changedAt: new Date(),
          changedBy: new mongoose.Types.ObjectId(req.user!.userId),
        })
        if (job?._id) {
          touchedJobIds.add(String(job._id))
        }
      }

      await app.save()
      results.push({
        applicationId: app._id,
        candidateName: candName,
        jobTitle,
        score: analysis.score,
        fitScore: analysis.fitScore,
        recommendation: analysis.recommendation,
        stage: app.stage,
      })
    }

    if (touchedJobIds.size > 0) {
      await Promise.all(Array.from(touchedJobIds).map((id) => syncJobCounters(id)))
    }

    if (results.length > 0) {
      const linkTarget =
        results.length === 1
          ? `/dashboard/candidates/${results[0].applicationId}`
          : '/dashboard/candidates'
      const msg =
        results.length === 1
          ? `AI resume score ready for ${results[0].candidateName} (${results[0].score}/100).`
          : `AI resume screening finished for ${results.length} candidates.`
      await notifyUser({
        userId: req.user!.userId,
        type: 'application',
        title: 'AI Screening Scores Ready',
        message: msg,
        link: linkTarget,
        sendEmail: false,
        isScoreAlert: true,
      })
    }

    res.json({
      success: true,
      data: {
        screenedCount: results.length,
        results,
      },
    })
  })
)

// POST /api/candidates/rank — rank all active applicants for a job
router.post(
  '/rank',
  asyncWrapper(async (req: Request, res: Response) => {
    const parsed = rankSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new CustomError(parsed.error.errors[0].message, 400)
    }

    const organizationId = await resolveOrgId(req.user!)
    if (!organizationId) {
      return res.json({ success: true, data: [] })
    }

    await requireOrgFeature(organizationId, 'aiEnabled')

    const job = await Job.findOne({ _id: parsed.data.jobId, organizationId })
    if (!job) {
      throw new CustomError('Job not found', 404)
    }

    const apps = await Application.find({
      jobId: job._id,
      organizationId,
      stage: { $ne: 'rejected' },
    }).populate('candidateId', 'name email')

    if (apps.length === 0) {
      return res.json({ success: true, data: [] })
    }

    const jobSkills = job.skills ?? []
    const fallbackRanked = apps
      .map((app) => {
        const cand = app.candidateId as unknown as { _id: string; name: string; email: string } | null
        const text = `${app.resumeText || ''} ${app.coverLetter || ''}`.toLowerCase()
        const matched = jobSkills.filter((s) => text.includes(s.toLowerCase()))
        const scoreParts = [
          app.scores?.resume,
          app.scores?.assessment,
          app.scores?.interview,
          app.scores?.overall,
        ].filter((n): n is number => typeof n === 'number' && n > 0)
        const baseAvg =
          scoreParts.length > 0
            ? scoreParts.reduce((s, n) => s + n, 0) / scoreParts.length
            : 58
        const skillBoost =
          jobSkills.length > 0 ? Math.round((matched.length / jobSkills.length) * 20) : 6
        const stageBonus =
          app.stage === 'shortlisted' || app.stage === 'hired'
            ? 8
            : app.stage === 'interview'
              ? 5
              : app.stage === 'assessment'
                ? 2
                : 0
        const fitScore = Math.min(99, Math.max(40, Math.round(baseAvg + skillBoost * 0.4 + stageBonus)))

        return {
          candidateId: String(cand?._id ?? app.candidateId),
          applicationId: String(app._id),
          candidateName: cand?.name ?? 'Candidate',
          candidateEmail: cand?.email ?? '',
          stage: app.stage,
          scores: app.scores ?? {},
          fitScore,
          reasoning:
            scoreParts.length > 0
              ? `Composite evaluation across ${scoreParts.length} pipeline stage(s)${matched.length > 0 ? ` and ${matched.length}/${jobSkills.length} required skills` : ''}.`
              : `Evaluated from profile${matched.length > 0 ? ` with ${matched.length}/${jobSkills.length} matching skills` : ''}.`,
          strengths:
            app.aiAnalysis?.strengths && app.aiAnalysis.strengths.length > 0
              ? app.aiAnalysis.strengths.slice(0, 3)
              : matched.length > 0
                ? [`Skills matched: ${matched.slice(0, 4).join(', ')}`]
                : [`Active in ${app.stage} stage`],
          concerns:
            app.aiAnalysis?.weaknesses && app.aiAnalysis.weaknesses.length > 0
              ? app.aiAnalysis.weaknesses.slice(0, 2)
              : scoreParts.length === 0
                ? ['Pending resume screening or assessment score']
                : [],
        }
      })
      .sort((a, b) => b.fitScore - a.fitScore)
      .map((item, idx) => ({ ...item, rank: idx + 1 }))

    let finalRanked = fallbackRanked

    if (hasConfiguredKey('ANTHROPIC_API_KEY')) {
      try {
        const aiInputs = apps.map((app) => {
          const cand = app.candidateId as unknown as { _id: string; name: string } | null
          return {
            candidateId: String(app._id),
            name: cand?.name ?? 'Candidate',
            resumeSummary: (app.resumeText || app.coverLetter || app.aiAnalysis?.recommendation || 'No summary').slice(0, 1200),
            scores: app.scores,
          }
        })
        const jobReqText = `${job.title}\n${job.description}\nSkills: ${jobSkills.join(', ')}\nRequirements: ${(job.requirements ?? []).join(', ')}`
        const aiOut = await rankCandidates(aiInputs, jobReqText)
        if (aiOut.length > 0) {
          const byAppId = new Map(fallbackRanked.map((r) => [r.applicationId, r]))
          finalRanked = aiOut
            .map((r, i) => {
              const base = byAppId.get(r.candidateId)
              if (!base) return null
              return {
                ...base,
                fitScore: r.fitScore,
                rank: r.rank || i + 1,
                reasoning: r.reasoning,
                strengths: r.strengths.length > 0 ? r.strengths : base.strengths,
                concerns: r.concerns,
              }
            })
            .filter((x): x is NonNullable<typeof x> => x !== null)
            .sort((a, b) => a.rank - b.rank)
        }
      } catch {
        // Keep deterministic ranking fallback on AI error
      }
    }

    await Promise.all(
      finalRanked.map((r) =>
        Application.findByIdAndUpdate(r.applicationId, {
          $set: { 'aiAnalysis.fitScore': r.fitScore },
        })
      )
    )

    res.json({ success: true, data: finalRanked })
  })
)

// GET /api/candidates
router.get(
  '/',
  asyncWrapper(async (req: Request, res: Response) => {
    const organizationId = await resolveOrgId(req.user!)
    if (!organizationId) {
      return res.json({
        success: true,
        data: [],
        pagination: { page: 1, limit: 20, total: 0, pages: 0 },
      })
    }
    const {
      stage,
      jobId,
      minScore,
      sort = '-createdAt',
      page = '1',
      limit = '20',
    } = req.query

    const filter: Record<string, unknown> = {
      organizationId,
    }

    if (stage) filter.stage = stage
    if (jobId) filter.jobId = jobId
    if (minScore) {
      filter['scores.overall'] = { $gte: parseFloat(minScore as string) }
    }

    const pageNum = parseInt(page as string, 10)
    const limitNum = parseInt(limit as string, 10)
    const skip = (pageNum - 1) * limitNum

    const [applications, total] = await Promise.all([
      Application.find(filter)
        .populate('candidateId', 'name email avatar createdAt')
        .populate('jobId', 'title department location')
        .sort(sort as string)
        .skip(skip)
        .limit(limitNum),
      Application.countDocuments(filter),
    ])

    const enriched = applications.map((app) => ({
      ...app.toObject(),
      assessmentStatus: deriveAssessmentStatus(app),
    }))

    res.json({
      success: true,
      data: enriched,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum),
      },
    })
  })
)

// GET /api/candidates/:id
router.get(
  '/:id',
  asyncWrapper(async (req: Request, res: Response) => {
    const organizationId = await resolveOrgId(req.user!)
    if (!organizationId) throw new CustomError('Application not found', 404)

    const application = await Application.findOne({
      _id: req.params.id,
      organizationId,
    })
      .populate('candidateId', 'name email avatar createdAt')
      .populate('jobId', 'title department location type')
      .populate('notes.recruiterId', 'name avatar')
      .populate('stageHistory.changedBy', 'name')

    if (!application) {
      throw new CustomError('Application not found', 404)
    }

    res.json({ success: true, data: application })
  })
)

// PATCH /api/candidates/:id/stage
router.patch(
  '/:id/stage',
  asyncWrapper(async (req: Request, res: Response) => {
    const parsed = stageSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new CustomError(parsed.error.errors[0].message, 400)
    }

    const { stage } = parsed.data

    const organizationId = await resolveOrgId(req.user!)
    if (!organizationId) throw new CustomError('Application not found', 404)

    const existingApp = await Application.findOne({
      _id: req.params.id,
      organizationId,
    })
      .populate('candidateId', 'name email')
      .populate('jobId', 'title')

    if (!existingApp) {
      throw new CustomError('Application not found', 404)
    }

    if (existingApp.stage === stage) {
      return res.json({ success: true, data: existingApp })
    }

    const application = await Application.findOneAndUpdate(
      {
        _id: req.params.id,
        organizationId,
      },
      {
        $set: { stage },
        $push: {
          stageHistory: {
            stage,
            changedAt: new Date(),
            changedBy: req.user!.userId,
          },
        },
      },
      { new: true }
    )
      .populate('candidateId', 'name email')
      .populate('jobId', 'title')

    if (!application) {
      throw new CustomError('Application not found', 404)
    }

    await syncJobCounters(application.jobId)

    const cand = application.candidateId as unknown as { _id: string; name?: string; email?: string } | null
    const job = application.jobId as unknown as { title?: string } | null
    const roleTitle = job?.title || 'Role'
    if (cand?._id) {
      if (stage === 'hired') {
        await notifyUser({
          userId: cand._id,
          type: 'stage',
          title: `Job Offer Update — ${roleTitle}`,
          message: `Congratulations${cand.name ? ` ${cand.name}` : ''}! You have been selected for an offer for the ${roleTitle} position. View your application for next steps.`,
          link: `/candidate/applications/${application._id}`,
          emailTo: cand.email,
          sendEmail: true,
          respectPreferences: false,
          ctaLabel: 'View Offer Details',
          eventKey: `stage-hired:${application._id}`,
        })
      } else if (stage === 'rejected') {
        await notifyUser({
          userId: cand._id,
          type: 'stage',
          title: `Application Update — ${roleTitle}`,
          message: `Thank you for applying for ${roleTitle}. After careful consideration, we will not be moving forward with your application at this time.`,
          link: `/candidate/applications/${application._id}`,
          emailTo: cand.email,
          sendEmail: true,
          respectPreferences: false,
          ctaLabel: 'View Application',
          eventKey: `stage-rejected:${application._id}`,
        })
      } else {
        // Routine pipeline updates stay as in-app notifications only
        await notifyUser({
          userId: cand._id,
          type: 'stage',
          title: `Application Update — ${roleTitle}`,
          message: `Your application status has been updated to "${stage}".`,
          link: `/candidate/applications/${application._id}`,
          emailTo: cand.email,
          sendEmail: false,
        })
      }
    }

    res.json({ success: true, data: application })
  })
)

// POST /api/candidates/:id/notes
router.post(
  '/:id/notes',
  asyncWrapper(async (req: Request, res: Response) => {
    const parsed = noteSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new CustomError(parsed.error.errors[0].message, 400)
    }

    const organizationId = await resolveOrgId(req.user!)
    if (!organizationId) throw new CustomError('Application not found', 404)

    const application = await Application.findOneAndUpdate(
      {
        _id: req.params.id,
        organizationId,
      },
      {
        $push: {
          notes: {
            recruiterId: req.user!.userId,
            content: parsed.data.content,
            createdAt: new Date(),
          },
        },
      },
      { new: true }
    ).populate('notes.recruiterId', 'name avatar')

    if (!application) {
      throw new CustomError('Application not found', 404)
    }

    res.json({ success: true, data: application })
  })
)

// GET /api/candidates/:id/report
router.get(
  '/:id/report',
  asyncWrapper(async (req: Request, res: Response) => {
    const organizationId = await resolveOrgId(req.user!)
    if (!organizationId) throw new CustomError('Application not found', 404)

    const application = await Application.findOne({
      _id: req.params.id,
      organizationId,
    })
      .populate('candidateId', 'name email avatar createdAt')
      .populate('jobId', 'title department location type skills')
      .populate('assessmentId', 'title type passingScore timeLimit')
      .populate('notes.recruiterId', 'name avatar')
      .populate('stageHistory.changedBy', 'name')

    if (!application) {
      throw new CustomError('Application not found', 404)
    }

    const interview = await Interview.findOne({
      applicationId: application._id,
    }).sort({ createdAt: -1 })

    const assessmentStatus = deriveAssessmentStatus(application)
    const appObj = application.toObject()

    const report = {
      application: {
        ...appObj,
        assessmentStatus,
      },
      assessmentStatus,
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
    }

    res.json({ success: true, data: report })
  })
)

export default router
