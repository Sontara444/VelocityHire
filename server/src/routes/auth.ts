import { Router, Request, Response } from 'express'
import crypto from 'crypto'
import mongoose from 'mongoose'
import jwt from 'jsonwebtoken'
import { z } from 'zod'
import { User } from '../models/User'
import { Organization } from '../models/Organization'
import { authMiddleware } from '../middleware/auth'
import { asyncWrapper, CustomError } from '../middleware/errorHandler'
import { sendPasswordResetEmail } from '../services/emailService'

const router = Router()

const registerSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(8),
  role: z.enum(['recruiter', 'candidate', 'admin']).default('candidate'),
  organizationId: z.string().optional(),
  companyName: z.string().trim().min(2).optional(),
})

async function createWorkspaceOrg(
  userId: mongoose.Types.ObjectId,
  ownerName: string,
  email: string,
  companyName?: string
): Promise<mongoose.Types.ObjectId> {
  const rawBase = (companyName || email.split('@')[1] || 'workspace')
    .toLowerCase()
    .replace(/[^a-z0-9.-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'workspace'
  const domain = `${rawBase}-${userId.toString().slice(-6)}`
  const org = await Organization.create({
    name: companyName || `${ownerName.trim()}'s Workspace`,
    domain,
    plan: 'starter',
    recruiterCount: 1,
  })
  return org._id as mongoose.Types.ObjectId
}

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
})

function signToken(payload: {
  userId: string
  role: string
  organizationId: string
}): string {
  const secret = process.env.JWT_SECRET || 'default-secret'
  const expiresIn = process.env.JWT_EXPIRES_IN || '7d'
  return jwt.sign(payload, secret, { expiresIn } as jwt.SignOptions)
}

// POST /api/auth/register
router.post(
  '/register',
  asyncWrapper(async (req: Request, res: Response) => {
    const parsed = registerSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new CustomError(parsed.error.errors[0].message, 400)
    }

    const { name, email, password, role, organizationId, companyName } = parsed.data

    const existing = await User.findOne({ email })
    if (existing) {
      throw new CustomError('Email already registered', 409)
    }

    const userId = new mongoose.Types.ObjectId()
    let resolvedOrgId: mongoose.Types.ObjectId | undefined =
      organizationId && mongoose.Types.ObjectId.isValid(organizationId)
        ? new mongoose.Types.ObjectId(organizationId)
        : undefined

    if (!resolvedOrgId && (role === 'recruiter' || role === 'admin')) {
      resolvedOrgId = await createWorkspaceOrg(userId, name, email, companyName)
    }

    const user = new User({
      _id: userId,
      name,
      email,
      password,
      role,
      organizationId: resolvedOrgId,
    })

    await user.save()

    const token = signToken({
      userId: user._id.toString(),
      role: user.role,
      organizationId: user.organizationId?.toString() || '',
    })

    res.status(201).json({
      success: true,
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        organizationId: user.organizationId,
      },
    })
  })
)

// POST /api/auth/login
router.post(
  '/login',
  asyncWrapper(async (req: Request, res: Response) => {
    const parsed = loginSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new CustomError(parsed.error.errors[0].message, 400)
    }

    const { email, password } = parsed.data

    const user = await User.findOne({ email }).select('+password')
    if (!user) {
      throw new CustomError('Invalid credentials', 401)
    }

    const isMatch = await user.comparePassword(password)
    if (!isMatch) {
      throw new CustomError('Invalid credentials', 401)
    }

    if (!user.isActive) {
      throw new CustomError('Account is deactivated', 403)
    }

    if ((user.role === 'recruiter' || user.role === 'admin') && !user.organizationId) {
      user.organizationId = await createWorkspaceOrg(
        user._id as mongoose.Types.ObjectId,
        user.name,
        user.email
      )
    }

    user.lastLogin = new Date()
    await user.save()

    const token = signToken({
      userId: user._id.toString(),
      role: user.role,
      organizationId: user.organizationId?.toString() || '',
    })

    res.json({
      success: true,
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        organizationId: user.organizationId,
        lastLogin: user.lastLogin,
      },
    })
  })
)

// GET /api/auth/me
router.get(
  '/me',
  authMiddleware,
  asyncWrapper(async (req: Request, res: Response) => {
    const user = await User.findById(req.user!.userId).populate('organizationId')
    if (!user) {
      throw new CustomError('User not found', 404)
    }

    res.json({ success: true, user })
  })
)

const updateMeSchema = z.object({
  name: z.string().trim().min(2).optional(),
  avatar: z.string().optional(),
  headline: z.string().trim().max(160).optional(),
  skills: z.array(z.string().trim()).max(30).optional(),
  resumeUrl: z.string().trim().max(500).optional(),
  bio: z.string().trim().max(2000).optional(),
  preferences: z
    .object({
      notifications: z
        .object({
          newApplication: z.boolean().optional(),
          assessmentComplete: z.boolean().optional(),
          interviewScheduled: z.boolean().optional(),
          candidateMessage: z.boolean().optional(),
          weeklyDigest: z.boolean().optional(),
          productUpdates: z.boolean().optional(),
        })
        .optional(),
      inAppNotifications: z
        .object({
          stageChange: z.boolean().optional(),
          scoreAvailable: z.boolean().optional(),
          systemAnnouncements: z.boolean().optional(),
        })
        .optional(),
      appearance: z
        .object({
          density: z.enum(['comfortable', 'compact']).optional(),
          dateFormat: z.enum(['MMM DD YYYY', 'DD/MM/YYYY', 'MM/DD/YYYY']).optional(),
          timezone: z.string().optional(),
          language: z.string().optional(),
        })
        .optional(),
    })
    .optional(),
})

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
})

const forgotPasswordSchema = z.object({
  email: z.string().email(),
})

const resetPasswordSchema = z.object({
  token: z.string().min(10),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
})

// PUT /api/auth/me
router.put(
  '/me',
  authMiddleware,
  asyncWrapper(async (req: Request, res: Response) => {
    const parsed = updateMeSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new CustomError(parsed.error.errors[0].message, 400)
    }

    const user = await User.findById(req.user!.userId)
    if (!user) throw new CustomError('User not found', 404)

    if (parsed.data.name) user.name = parsed.data.name
    if (parsed.data.avatar !== undefined) user.avatar = parsed.data.avatar
    if (parsed.data.headline !== undefined) user.headline = parsed.data.headline
    if (parsed.data.skills !== undefined) user.skills = parsed.data.skills
    if (parsed.data.resumeUrl !== undefined) user.resumeUrl = parsed.data.resumeUrl
    if (parsed.data.bio !== undefined) user.bio = parsed.data.bio
    if (parsed.data.preferences) {
      user.preferences = {
        notifications: {
          ...user.preferences?.notifications,
          ...parsed.data.preferences.notifications,
        },
        inAppNotifications: {
          ...user.preferences?.inAppNotifications,
          ...parsed.data.preferences.inAppNotifications,
        },
        appearance: {
          ...user.preferences?.appearance,
          ...parsed.data.preferences.appearance,
        },
      }
    }

    await user.save()
    const populated = await User.findById(user._id).populate('organizationId')

    res.json({ success: true, user: populated })
  })
)

// PUT /api/auth/password
router.put(
  '/password',
  authMiddleware,
  asyncWrapper(async (req: Request, res: Response) => {
    const parsed = changePasswordSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new CustomError(parsed.error.errors[0].message, 400)
    }

    const user = await User.findById(req.user!.userId).select('+password')
    if (!user) throw new CustomError('User not found', 404)

    const isMatch = await user.comparePassword(parsed.data.currentPassword)
    if (!isMatch) {
      throw new CustomError('Current password is incorrect', 400)
    }

    user.password = parsed.data.newPassword
    await user.save()

    res.json({ success: true, message: 'Password updated successfully' })
  })
)

// POST /api/auth/deactivate
router.post(
  '/deactivate',
  authMiddleware,
  asyncWrapper(async (req: Request, res: Response) => {
    const user = await User.findByIdAndUpdate(
      req.user!.userId,
      { $set: { isActive: false } },
      { new: true }
    )
    if (!user) throw new CustomError('User not found', 404)

    res.json({ success: true, message: 'Account deactivated' })
  })
)

// POST /api/auth/forgot-password
router.post(
  '/forgot-password',
  asyncWrapper(async (req: Request, res: Response) => {
    const parsed = forgotPasswordSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new CustomError(parsed.error.errors[0].message, 400)
    }

    const user = await User.findOne({ email: parsed.data.email.toLowerCase().trim() })
    if (!user || !user.isActive) {
      return res.json({
        success: true,
        message: 'If an account with that email exists, a password reset link has been sent.',
      })
    }

    const rawToken = crypto.randomBytes(32).toString('hex')
    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex')

    user.resetPasswordToken = hashedToken
    user.resetPasswordExpires = new Date(Date.now() + 30 * 60 * 1000)
    await user.save()

    const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000'
    const resetUrl = `${clientUrl}/reset-password?token=${rawToken}`
    const emailSent = await sendPasswordResetEmail(user.email, user.name, resetUrl)

    res.json({
      success: true,
      message: 'If an account with that email exists, a password reset link has been sent.',
      ...(process.env.NODE_ENV !== 'production' && !emailSent ? { devResetUrl: resetUrl } : {}),
    })
  })
)

// POST /api/auth/reset-password
router.post(
  '/reset-password',
  asyncWrapper(async (req: Request, res: Response) => {
    const parsed = resetPasswordSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new CustomError(parsed.error.errors[0].message, 400)
    }

    const hashedToken = crypto.createHash('sha256').update(parsed.data.token).digest('hex')
    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: new Date() },
    }).select('+password +resetPasswordToken +resetPasswordExpires')

    if (!user) {
      throw new CustomError('Invalid or expired password reset token', 400)
    }

    user.password = parsed.data.newPassword
    user.resetPasswordToken = undefined
    user.resetPasswordExpires = undefined
    await user.save()

    res.json({ success: true, message: 'Password reset successfully. You can now sign in.' })
  })
)

// POST /api/auth/logout
router.post('/logout', (_req: Request, res: Response) => {
  res.json({ success: true, message: 'Logged out' })
})

// POST /api/auth/refresh
router.post(
  '/refresh',
  asyncWrapper(async (req: Request, res: Response) => {
    const { token } = req.body
    if (!token) {
      throw new CustomError('No token provided', 400)
    }

    const secret = process.env.JWT_SECRET || 'default-secret'

    let decoded: { userId: string; role: string; organizationId: string }
    try {
      decoded = jwt.verify(token, secret) as {
        userId: string
        role: string
        organizationId: string
      }
    } catch {
      throw new CustomError('Invalid or expired token', 401)
    }

    const user = await User.findById(decoded.userId)
    if (!user || !user.isActive) {
      throw new CustomError('User not found or inactive', 401)
    }

    const newToken = signToken({
      userId: user._id.toString(),
      role: user.role,
      organizationId: user.organizationId?.toString() || '',
    })

    res.json({ success: true, token: newToken })
  })
)

export default router
