import { Router, Request, Response } from 'express'
import { Application } from '../models/Application'
import { Job } from '../models/Job'
import { authMiddleware, requireRole } from '../middleware/auth'
import { asyncWrapper } from '../middleware/errorHandler'
import { resolveOrgId } from '../utils/organization'
import { getJobStageCounts } from '../utils/jobCounters'

const router = Router()

router.use(authMiddleware)
router.use(requireRole('recruiter', 'admin'))

// GET /api/analytics/overview
router.get(
  '/overview',
  asyncWrapper(async (req: Request, res: Response) => {
    const organizationId = await resolveOrgId(req.user!)
    if (!organizationId) {
      return res.json({
        success: true,
        data: {
          totalApplicants: 0,
          hired: 0,
          screened: 0,
          shortlisted: 0,
          rejected: 0,
          activeJobs: 0,
          avgTimeToHire: 0,
          costPerHire: 0,
          conversionRate: 0,
        },
      })
    }

    const [
      totalApplicants,
      hiredCount,
      screenedCount,
      shortlistedCount,
      rejectedCount,
      activeJobs,
    ] = await Promise.all([
      Application.countDocuments({ organizationId }),
      Application.countDocuments({ organizationId, stage: 'hired' }),
      Application.countDocuments({ organizationId, stage: 'screened' }),
      Application.countDocuments({ organizationId, stage: 'shortlisted' }),
      Application.countDocuments({ organizationId, stage: 'rejected' }),
      Job.countDocuments({ organizationId, status: 'active' }),
    ])

    // Avg time to hire (days between applied -> hired)
    const hiredApps = await Application.find({
      organizationId,
      stage: 'hired',
    }).select('createdAt stageHistory')

    let avgTimeToHire = 0
    if (hiredApps.length > 0) {
      const totalDays = hiredApps.reduce((sum, app) => {
        const hiredEntry = app.stageHistory.find((h) => h.stage === 'hired')
        if (hiredEntry) {
          const days =
            (hiredEntry.changedAt.getTime() - app.createdAt.getTime()) /
            (1000 * 60 * 60 * 24)
          return sum + days
        }
        return sum
      }, 0)
      avgTimeToHire = Math.round(totalDays / hiredApps.length)
    }

    res.json({
      success: true,
      data: {
        totalApplicants,
        hired: hiredCount,
        screened: screenedCount,
        shortlisted: shortlistedCount,
        rejected: rejectedCount,
        activeJobs,
        avgTimeToHire,
        costPerHire: hiredCount > 0 ? Math.round(5000 / hiredCount) : 0,
        conversionRate:
          totalApplicants > 0 ? Math.round((hiredCount / totalApplicants) * 100) : 0,
      },
    })
  })
)

// GET /api/analytics/funnel
router.get(
  '/funnel',
  asyncWrapper(async (req: Request, res: Response) => {
    const organizationId = await resolveOrgId(req.user!)
    if (!organizationId) {
      return res.json({ success: true, data: [] })
    }

    const stages = [
      'applied',
      'screened',
      'assessment',
      'interview',
      'shortlisted',
      'hired',
      'rejected',
    ]

    const counts = await Promise.all(
      stages.map((stage) => Application.countDocuments({ organizationId, stage }))
    )

    const funnel = stages.map((stage, i) => ({
      stage,
      count: counts[i],
    }))

    const totalApps = counts.reduce((sum, n) => sum + n, 0)

    const funnelWithRate = funnel.map((item) => ({
      ...item,
      rate: totalApps > 0 ? Math.round((item.count / totalApps) * 100) : 0,
    }))

    res.json({ success: true, data: funnelWithRate })
  })
)

// GET /api/analytics/trends
router.get(
  '/trends',
  asyncWrapper(async (req: Request, res: Response) => {
    const organizationId = await resolveOrgId(req.user!)
    if (!organizationId) {
      return res.json({ success: true, data: [] })
    }
    const months = parseInt((req.query.months as string) || '6', 10)

    const startDate = new Date()
    startDate.setMonth(startDate.getMonth() - months)

    const applications = await Application.find({
      organizationId,
      createdAt: { $gte: startDate },
    }).select('createdAt stage')

    // Group by month
    const monthlyData: Record<string, { applications: number; hired: number; screened: number }> =
      {}

    applications.forEach((app) => {
      const key = `${app.createdAt.getFullYear()}-${String(app.createdAt.getMonth() + 1).padStart(2, '0')}`
      if (!monthlyData[key]) {
        monthlyData[key] = { applications: 0, hired: 0, screened: 0 }
      }
      monthlyData[key].applications++
      if (app.stage === 'hired') monthlyData[key].hired++
      if (['screened', 'assessment', 'interview', 'shortlisted', 'hired'].includes(app.stage)) {
        monthlyData[key].screened++
      }
    })

    const trends = Object.entries(monthlyData)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, data]) => ({ month, ...data }))

    res.json({ success: true, data: trends })
  })
)

// GET /api/analytics/jobs
router.get(
  '/jobs',
  asyncWrapper(async (req: Request, res: Response) => {
    const organizationId = await resolveOrgId(req.user!)
    if (!organizationId) {
      return res.json({ success: true, data: [] })
    }

    const jobs = await Job.find({ organizationId })
      .select('title department applicantCount screenedCount shortlistedCount status createdAt')
      .sort({ createdAt: -1 })
      .limit(20)

    const countsByJob = await getJobStageCounts(jobs.map((j) => j._id))

    const jobMetrics = jobs.map((job) => {
      const counts = countsByJob.get(String(job._id)) ?? {
        applicantCount: 0,
        screenedCount: 0,
        shortlistedCount: 0,
        hiredCount: 0,
      }

      return {
        job: {
          id: job._id,
          title: job.title,
          department: job.department,
          status: job.status,
        },
        applicants: counts.applicantCount,
        screened: counts.screenedCount,
        shortlisted: counts.shortlistedCount,
        hired: counts.hiredCount,
        conversionRate:
          counts.applicantCount > 0
            ? Math.round((counts.hiredCount / counts.applicantCount) * 100)
            : 0,
      }
    })

    res.json({ success: true, data: jobMetrics })
  })
)

// GET /api/analytics/sources
router.get(
  '/sources',
  asyncWrapper(async (req: Request, res: Response) => {
    const organizationId = await resolveOrgId(req.user!)
    if (!organizationId) {
      return res.json({ success: true, data: [] })
    }

    const apps = await Application.find({ organizationId }).select('source')
    const totalApplicants = apps.length
    if (totalApplicants === 0) {
      return res.json({ success: true, data: [] })
    }

    const counts: Record<string, number> = {}
    for (const app of apps) {
      const src = app.source || 'Direct Apply'
      counts[src] = (counts[src] ?? 0) + 1
    }

    const sources = Object.entries(counts)
      .sort(([, a], [, b]) => b - a)
      .map(([source, count]) => ({
        source,
        count,
        percentage: Math.round((count / totalApplicants) * 100),
      }))

    res.json({ success: true, data: sources })
  })
)

export default router
