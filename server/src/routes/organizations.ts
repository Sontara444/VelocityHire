import { Router, Request, Response } from 'express'
import crypto from 'crypto'
import { z } from 'zod'
import { Organization } from '../models/Organization'
import { User } from '../models/User'
import { Job } from '../models/Job'
import { Application } from '../models/Application'
import { authMiddleware, requireRole } from '../middleware/auth'
import { asyncWrapper, CustomError } from '../middleware/errorHandler'
import { resolveOrgId } from '../utils/organization'
import { sendTeamInviteEmail } from '../services/emailService'

const router = Router()

router.use(authMiddleware)
router.use(requireRole('recruiter', 'admin'))

const updateOrgSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  domain: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9.-]+$/, 'Domain may only contain letters, numbers, dots, and hyphens')
    .min(2)
    .max(80)
    .optional(),
  settings: z
    .object({
      aiEnabled: z.boolean().optional(),
      assessmentsEnabled: z.boolean().optional(),
      videoInterviewEnabled: z.boolean().optional(),
    })
    .optional(),
})

const inviteMemberSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  role: z.enum(['recruiter', 'admin']).default('recruiter'),
})

// GET /api/organization
router.get(
  '/',
  asyncWrapper(async (req: Request, res: Response) => {
    const organizationId = await resolveOrgId(req.user!, true)
    if (!organizationId) {
      throw new CustomError('Organization not found', 404)
    }

    const now = new Date()
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))

    const [organization, members, openJobs, monthlyCandidates] = await Promise.all([
      Organization.findById(organizationId),
      User.find({ organizationId })
        .select('name email role isActive lastLogin createdAt')
        .sort({ createdAt: 1 }),
      Job.countDocuments({ organizationId, status: { $ne: 'closed' } }),
      Application.countDocuments({ organizationId, createdAt: { $gte: monthStart } }),
    ])

    if (!organization) {
      throw new CustomError('Organization not found', 404)
    }

    if (organization.jobCount !== openJobs) {
      organization.jobCount = openJobs
      await Organization.findByIdAndUpdate(organizationId, { $set: { jobCount: openJobs } })
    }

    res.json({
      success: true,
      data: {
        organization,
        members,
        usage: {
          openJobs,
          maxJobs: organization.settings?.maxJobs ?? 10,
          monthlyCandidates,
          maxCandidatesPerMonth: organization.settings?.maxCandidatesPerMonth ?? 100,
        },
      },
    })
  })
)

// PUT /api/organization
router.put(
  '/',
  asyncWrapper(async (req: Request, res: Response) => {
    const parsed = updateOrgSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new CustomError(parsed.error.errors[0].message, 400)
    }

    const organizationId = await resolveOrgId(req.user!, true)
    if (!organizationId) {
      throw new CustomError('Organization not found', 404)
    }

    const org = await Organization.findById(organizationId)
    if (!org) {
      throw new CustomError('Organization not found', 404)
    }

    if (parsed.data.domain && parsed.data.domain !== org.domain) {
      const taken = await Organization.exists({ domain: parsed.data.domain, _id: { $ne: org._id } })
      if (taken) {
        throw new CustomError('That workspace domain is already in use', 409)
      }
      org.domain = parsed.data.domain
    }
    if (parsed.data.name) org.name = parsed.data.name
    if (parsed.data.settings) {
      org.settings = {
        ...org.settings,
        ...parsed.data.settings,
      }
    }

    await org.save()
    res.json({ success: true, data: org })
  })
)

// POST /api/organization/invite
router.post(
  '/invite',
  asyncWrapper(async (req: Request, res: Response) => {
    const parsed = inviteMemberSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new CustomError(parsed.error.errors[0].message, 400)
    }

    const organizationId = await resolveOrgId(req.user!, true)
    if (!organizationId) {
      throw new CustomError('Organization not found', 404)
    }

    const org = await Organization.findById(organizationId)
    if (!org) {
      throw new CustomError('Organization not found', 404)
    }

    const email = parsed.data.email.toLowerCase()
    const existing = await User.findOne({ email })
    if (existing) {
      if (String(existing.organizationId) === organizationId) {
        throw new CustomError('This user is already a member of your workspace', 409)
      }
      throw new CustomError('An account with this email already exists', 409)
    }

    const rawToken = crypto.randomBytes(32).toString('hex')
    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex')

    const member = new User({
      name: parsed.data.name,
      email,
      password: crypto.randomBytes(32).toString('hex'),
      role: parsed.data.role,
      organizationId,
      resetPasswordToken: hashedToken,
      resetPasswordExpires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    })
    await member.save()

    const activeCount = await User.countDocuments({ organizationId, isActive: true })
    org.recruiterCount = activeCount
    await org.save()

    const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000'
    const inviteUrl = `${clientUrl}/reset-password?token=${rawToken}`
    const emailSent = await sendTeamInviteEmail(email, member.name, org.name, inviteUrl)

    res.status(201).json({
      success: true,
      data: {
        member: {
          _id: member._id,
          name: member.name,
          email: member.email,
          role: member.role,
          isActive: member.isActive,
          createdAt: member.createdAt,
        },
        emailSent,
        ...(process.env.NODE_ENV !== 'production' && !emailSent ? { devInviteUrl: inviteUrl } : {}),
      },
    })
  })
)

// DELETE /api/organization/members/:id
router.delete(
  '/members/:id',
  asyncWrapper(async (req: Request, res: Response) => {
    const organizationId = await resolveOrgId(req.user!)
    if (!organizationId) {
      throw new CustomError('Organization not found', 404)
    }
    if (req.params.id === req.user!.userId) {
      throw new CustomError('You cannot remove yourself from the workspace', 400)
    }

    const member = await User.findOneAndUpdate(
      { _id: req.params.id, organizationId },
      { $set: { isActive: false }, $unset: { organizationId: 1 } },
      { new: true }
    )
    if (!member) {
      throw new CustomError('Team member not found', 404)
    }

    const activeCount = await User.countDocuments({ organizationId, isActive: true })
    await Organization.findByIdAndUpdate(organizationId, { $set: { recruiterCount: activeCount } })

    res.json({ success: true, message: 'Team member removed from workspace' })
  })
)

export default router
