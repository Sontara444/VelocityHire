import { Router, Request, Response } from 'express'
import { z } from 'zod'
import { Application } from '../models/Application'
import { Job } from '../models/Job'
import { User } from '../models/User'
import { authMiddleware } from '../middleware/auth'
import { asyncWrapper, CustomError } from '../middleware/errorHandler'
import { notifyUser } from '../services/emailService'
import { syncJobCounters } from '../utils/jobCounters'
import { checkOrgMonthlyCandidateLimit } from '../utils/orgSettings'

const router = Router()
router.use(authMiddleware)

const applySchema = z.object({
  jobId: z.string().min(1),
  resumeUrl: z.string().trim().optional(),
  resumeText: z.string().optional(),
  resumeFilename: z.string().trim().optional(),
  coverLetter: z.string().trim().optional(),
  source: z.string().trim().optional(),
})

// POST /api/applications — candidate applies to an active job
router.post(
  '/',
  asyncWrapper(async (req: Request, res: Response) => {
    const parsed = applySchema.safeParse(req.body)
    if (!parsed.success) {
      throw new CustomError(parsed.error.errors[0].message, 400)
    }

    const { jobId, resumeUrl, resumeText, resumeFilename, coverLetter, source } = parsed.data

    const job = await Job.findOne({ _id: jobId, status: 'active' })
    if (!job) {
      throw new CustomError('Active job not found', 404)
    }

    await checkOrgMonthlyCandidateLimit(job.organizationId)

    const existing = await Application.findOne({
      candidateId: req.user!.userId,
      jobId: job._id,
    })
    if (existing) {
      throw new CustomError('You have already applied to this position', 409)
    }

    const candidateUser = await User.findById(req.user!.userId).select('name email resumeUrl resumeText resumeFilename')
    const finalResumeUrl = resumeUrl || candidateUser?.resumeUrl || undefined
    const finalResumeText = resumeText !== undefined ? resumeText : candidateUser?.resumeText || undefined
    const finalResumeFilename = resumeFilename || candidateUser?.resumeFilename || undefined

    const application = await Application.create({
      candidateId: req.user!.userId,
      jobId: job._id,
      organizationId: job.organizationId,
      stage: 'applied',
      resumeUrl: finalResumeUrl,
      resumeText: finalResumeText,
      resumeFilename: finalResumeFilename,
      coverLetter: coverLetter || undefined,
      source: source || 'Direct Apply',
      stageHistory: [
        {
          stage: 'applied',
          changedAt: new Date(),
          changedBy: req.user!.userId,
        },
      ],
    })

    await syncJobCounters(job._id)

    const populated = await Application.findById(application._id)
      .populate('jobId', 'title department location type status')

    await notifyUser({
      userId: req.user!.userId,
      type: 'application',
      title: `Application Submitted — ${job.title}`,
      message: `Your application for ${job.title} has been received.`,
      link: `/candidate/applications/${application._id}`,
      emailTo: candidateUser?.email,
      respectPreferences: false,
      ctaLabel: 'View Application',
      eventKey: `app-received:${application._id}`,
    })

    if (job.recruiterId) {
      const rec = await User.findById(job.recruiterId).select('email preferences')
      const wantsEmail = rec?.preferences?.notifications?.newApplication !== false
      await notifyUser({
        userId: job.recruiterId,
        type: 'application',
        title: `New Applicant: ${candidateUser?.name || 'Candidate'}`,
        message: `${candidateUser?.name || 'A candidate'} applied for ${job.title}.`,
        link: `/dashboard/candidates/${application._id}`,
        emailTo: rec?.email,
        sendEmail: wantsEmail,
        ctaLabel: 'View Candidate Profile',
        eventKey: `rec-new-app:${application._id}`,
      })
    }

    res.status(201).json({ success: true, data: populated })
  })
)

// GET /api/applications/me — candidate sees their own applications
router.get(
  '/me',
  asyncWrapper(async (req: Request, res: Response) => {
    const applications = await Application.find({ candidateId: req.user!.userId })
      .populate('jobId', 'title department location type status')
      .sort({ createdAt: -1 })
      .limit(20)

    res.json({ success: true, data: applications })
  })
)

// GET /api/applications/:id — candidate sees a single application (must own it)
router.get(
  '/:id',
  asyncWrapper(async (req: Request, res: Response) => {
    const application = await Application.findOne({
      _id: req.params.id,
      candidateId: req.user!.userId,
    })
      .populate('jobId', 'title department location type status skills description requirements')
      .populate('notes.recruiterId', 'name avatar')
      .populate('stageHistory.changedBy', 'name')

    if (!application) {
      throw new CustomError('Application not found', 404)
    }

    res.json({ success: true, data: application })
  })
)

export default router
