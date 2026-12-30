import { Router, Request, Response } from 'express'
import { z } from 'zod'
import { Job } from '../models/Job'
import { Application } from '../models/Application'
import { authMiddleware, requireRole } from '../middleware/auth'
import { asyncWrapper, CustomError } from '../middleware/errorHandler'
import { generateJobDescription } from '../services/aiService'
import { resolveOrgId } from '../utils/organization'
import { getJobStageCounts } from '../utils/jobCounters'
import { deriveAssessmentStatus } from '../utils/assessmentHelpers'
import { checkOrgJobLimit, requireOrgFeature, syncOrgJobCount } from '../utils/orgSettings'

const router = Router()

type JobRow = InstanceType<typeof Job>

async function enrichJobsWithCounts(jobs: JobRow[]) {
  if (jobs.length === 0) return jobs
  const countsByJob = await getJobStageCounts(jobs.map((j) => j._id))
  return jobs.map((job) => {
    const counts = countsByJob.get(String(job._id))
    return counts
      ? {
          ...job.toObject(),
          applicantCount: counts.applicantCount,
          screenedCount: counts.screenedCount,
          shortlistedCount: counts.shortlistedCount,
        }
      : job
  })
}

// GET /api/jobs/public — open active jobs for candidates
router.get(
  '/public',
  asyncWrapper(async (req: Request, res: Response) => {
    const { department, type, search, page = '1', limit = '20' } = req.query
    const filter: Record<string, unknown> = { status: 'active' }

    if (department && department !== 'all') filter.department = department
    if (type && type !== 'all') filter.type = type
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { skills: { $elemMatch: { $regex: search, $options: 'i' } } },
      ]
    }

    const pageNum = parseInt(page as string, 10)
    const limitNum = parseInt(limit as string, 10)
    const skip = (pageNum - 1) * limitNum

    const [jobs, total] = await Promise.all([
      Job.find(filter)
        .populate('organizationId', 'name domain')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum),
      Job.countDocuments(filter),
    ])

    res.json({
      success: true,
      data: jobs,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum),
      },
    })
  })
)

router.use(authMiddleware)

const jobSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  requirements: z.array(z.string()).default([]),
  department: z.string().min(1),
  location: z.string().min(1),
  type: z.enum(['full-time', 'part-time', 'remote', 'contract']).default('full-time'),
  status: z.enum(['draft', 'active', 'closed', 'paused']).optional(),
  salary: z
    .object({
      min: z.number().default(0),
      max: z.number().default(0),
      currency: z.string().default('USD'),
    })
    .optional(),
  skills: z.array(z.string()).default([]),
  aiConfig: z
    .object({
      minScore: z.number().default(60),
      autoScreen: z.boolean().default(false),
      autoAssessment: z.boolean().default(false),
    })
    .optional(),
})

const generateDescriptionSchema = z.object({
  title: z.string().min(1),
  department: z.string().default('General'),
  experience: z.string().optional(),
  skills: z.array(z.string()).default([]),
})

// POST /api/jobs/generate-description
router.post(
  '/generate-description',
  requireRole('recruiter', 'admin'),
  asyncWrapper(async (req: Request, res: Response) => {
    const parsed = generateDescriptionSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new CustomError(parsed.error.errors[0].message, 400)
    }

    const organizationId = await resolveOrgId(req.user!)
    if (organizationId) {
      await requireOrgFeature(organizationId, 'aiEnabled')
    }

    const generated = await generateJobDescription(
      parsed.data.title,
      parsed.data.department,
      parsed.data.experience,
      parsed.data.skills
    )

    res.json({ success: true, data: generated })
  })
)

// GET /api/jobs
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
    const { status, department, search, page = '1', limit = '20' } = req.query

    const filter: Record<string, unknown> = {
      organizationId,
    }

    if (status) filter.status = status
    if (department) filter.department = department
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ]
    }

    const pageNum = parseInt(page as string, 10)
    const limitNum = parseInt(limit as string, 10)
    const skip = (pageNum - 1) * limitNum

    const [jobs, total] = await Promise.all([
      Job.find(filter)
        .populate('recruiterId', 'name email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum),
      Job.countDocuments(filter),
    ])

    const enrichedJobs = await enrichJobsWithCounts(jobs)

    res.json({
      success: true,
      data: enrichedJobs,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum),
      },
    })
  })
)

// POST /api/jobs
router.post(
  '/',
  requireRole('recruiter', 'admin'),
  asyncWrapper(async (req: Request, res: Response) => {
    const parsed = jobSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new CustomError(parsed.error.errors[0].message, 400)
    }

    const organizationId = await resolveOrgId(req.user!, true)
    if (!organizationId) {
      throw new CustomError('User account not found', 404)
    }

    await checkOrgJobLimit(organizationId)

    const job = new Job({
      ...parsed.data,
      organizationId,
      recruiterId: req.user!.userId,
    })

    await job.save()
    await syncOrgJobCount(organizationId)

    res.status(201).json({ success: true, data: job })
  })
)

// GET /api/jobs/:id
router.get(
  '/:id',
  requireRole('recruiter', 'admin'),
  asyncWrapper(async (req: Request, res: Response) => {
    const organizationId = await resolveOrgId(req.user!)
    if (!organizationId) throw new CustomError('Job not found', 404)
    const job = await Job.findOne({
      _id: req.params.id,
      organizationId,
    }).populate('recruiterId', 'name email avatar')

    if (!job) {
      throw new CustomError('Job not found', 404)
    }

    const [data] = await enrichJobsWithCounts([job])

    res.json({ success: true, data })
  })
)

// PUT /api/jobs/:id
router.put(
  '/:id',
  requireRole('recruiter', 'admin'),
  asyncWrapper(async (req: Request, res: Response) => {
    const parsed = jobSchema.partial().safeParse(req.body)
    if (!parsed.success) {
      throw new CustomError(parsed.error.errors[0].message, 400)
    }

    const organizationId = await resolveOrgId(req.user!)
    if (!organizationId) throw new CustomError('Job not found', 404)

    const existingJob = await Job.findOne({ _id: req.params.id, organizationId })
    if (!existingJob) {
      throw new CustomError('Job not found', 404)
    }
    if (existingJob.status === 'closed' && parsed.data.status && parsed.data.status !== 'closed') {
      await checkOrgJobLimit(organizationId)
    }

    const job = await Job.findOneAndUpdate(
      { _id: req.params.id, organizationId },
      { $set: parsed.data },
      { new: true, runValidators: true }
    )

    if (!job) {
      throw new CustomError('Job not found', 404)
    }
    if (parsed.data.status !== undefined) {
      await syncOrgJobCount(organizationId)
    }

    const [data] = await enrichJobsWithCounts([job])

    res.json({ success: true, data })
  })
)

// DELETE /api/jobs/:id (soft delete)
router.delete(
  '/:id',
  requireRole('recruiter', 'admin'),
  asyncWrapper(async (req: Request, res: Response) => {
    const organizationId = await resolveOrgId(req.user!)
    if (!organizationId) throw new CustomError('Job not found', 404)

    const job = await Job.findOneAndUpdate(
      { _id: req.params.id, organizationId },
      { $set: { status: 'closed', closedAt: new Date() } },
      { new: true }
    )

    if (!job) {
      throw new CustomError('Job not found', 404)
    }

    await syncOrgJobCount(organizationId)

    res.json({ success: true, message: 'Job closed successfully', data: job })
  })
)

// GET /api/jobs/:id/applications
router.get(
  '/:id/applications',
  requireRole('recruiter', 'admin'),
  asyncWrapper(async (req: Request, res: Response) => {
    const organizationId = await resolveOrgId(req.user!)
    if (!organizationId) throw new CustomError('Job not found', 404)

    const job = await Job.findOne({
      _id: req.params.id,
      organizationId,
    })

    if (!job) {
      throw new CustomError('Job not found', 404)
    }

    const { page = '1', limit = '20', stage } = req.query
    const pageNum = parseInt(page as string, 10)
    const limitNum = parseInt(limit as string, 10)
    const skip = (pageNum - 1) * limitNum

    const filter: Record<string, unknown> = { jobId: req.params.id }
    if (stage) filter.stage = stage

    const [applications, total] = await Promise.all([
      Application.find(filter)
        .populate('candidateId', 'name email avatar')
        .sort({ createdAt: -1 })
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

// POST /api/jobs/:id/publish
router.post(
  '/:id/publish',
  requireRole('recruiter', 'admin'),
  asyncWrapper(async (req: Request, res: Response) => {
    const organizationId = await resolveOrgId(req.user!)
    if (!organizationId) throw new CustomError('Job not found', 404)

    const existingJob = await Job.findOne({ _id: req.params.id, organizationId })
    if (!existingJob) {
      throw new CustomError('Job not found', 404)
    }
    if (existingJob.status === 'closed') {
      await checkOrgJobLimit(organizationId)
    }

    const job = await Job.findOneAndUpdate(
      { _id: req.params.id, organizationId },
      { $set: { status: 'active' } },
      { new: true }
    )

    if (!job) {
      throw new CustomError('Job not found', 404)
    }

    await syncOrgJobCount(organizationId)

    res.json({ success: true, message: 'Job published', data: job })
  })
)

export default router
