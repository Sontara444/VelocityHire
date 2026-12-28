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
  role: z.enum(['recruiter', 'candidate']).default('candidate'),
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

const googleExchangeStore = new Map<
  string,
  {
    token: string
    user: {
      id: unknown
      name: string
      email: string
      role: 'recruiter' | 'candidate' | 'admin'
      organizationId?: string
    }
    expiresAt: number
  }
>()

const googlePendingStore = new Map<
  string,
  {
    email: string
    name: string
    googleId?: string
    avatar?: string
    suggestedRole: 'recruiter' | 'candidate'
    expiresAt: number
  }
>()

function pruneExpiredMap<T extends { expiresAt: number }>(store: Map<string, T>) {
  const now = Date.now()
  for (const [k, v] of store.entries()) {
    if (v.expiresAt <= now) store.delete(k)
  }
}

function issueGoogleAuthPayload(user: {
  _id: mongoose.Types.ObjectId | string
  name: string
  email: string
  role: 'recruiter' | 'candidate' | 'admin'
  organizationId?: mongoose.Types.ObjectId | string
}) {
  const token = signToken({
    userId: user._id.toString(),
    role: user.role,
    organizationId: user.organizationId?.toString() || '',
  })
  return {
    token,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId?.toString(),
    },
  }
}

function createGoogleExchangeCode(user: {
  _id: mongoose.Types.ObjectId | string
  name: string
  email: string
  role: 'recruiter' | 'candidate' | 'admin'
  organizationId?: mongoose.Types.ObjectId | string
}): string {
  pruneExpiredMap(googleExchangeStore)
  const exchangeCode = crypto.randomBytes(24).toString('hex')
  const payload = issueGoogleAuthPayload(user)
  googleExchangeStore.set(exchangeCode, {
    ...payload,
    expiresAt: Date.now() + 60 * 1000,
  })
  return exchangeCode
}

function getGoogleOAuthConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim()
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim()
  const isConfigured =
    Boolean(clientId && clientSecret) &&
    clientId !== 'your-google-oauth-client-id' &&
    clientSecret !== 'your-google-oauth-client-secret'
  const serverPort = process.env.PORT || '3001'
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI?.trim() ||
    `http://localhost:${serverPort}/api/auth/google/callback`
  const clientUrl = process.env.CLIENT_URL?.trim() || 'http://localhost:3000'
  return { clientId, clientSecret, isConfigured, redirectUri, clientUrl }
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

    if (!resolvedOrgId && role === 'recruiter') {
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
      if (user.authProvider === 'google') {
        throw new CustomError(
          'This account uses Google Sign-In. Click "Continue with Google" or use Forgot password to set a password.',
          401
        )
      }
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
  currentPassword: z.string().optional(),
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

    if (user.authProvider !== 'google') {
      if (!parsed.data.currentPassword) {
        throw new CustomError('Current password is required', 400)
      }
      const isMatch = await user.comparePassword(parsed.data.currentPassword)
      if (!isMatch) {
        throw new CustomError('Current password is incorrect', 400)
      }
    }

    user.password = parsed.data.newPassword
    user.authProvider = 'local'
    await user.save()

    res.json({ success: true, message: 'Password updated successfully', authProvider: 'local' })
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
    user.authProvider = 'local'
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

// GET /api/auth/google/status
router.get('/google/status', (_req: Request, res: Response) => {
  const { isConfigured, redirectUri } = getGoogleOAuthConfig()
  res.json({ success: true, configured: isConfigured, redirectUri })
})

// GET /api/auth/google
router.get('/google', (req: Request, res: Response) => {
  const { clientId, isConfigured, redirectUri, clientUrl } = getGoogleOAuthConfig()
  const fromPath = req.query.from === 'signup' ? '/signup' : '/login'

  if (!isConfigured || !clientId) {
    const msg = encodeURIComponent(
      'Google Sign-In is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in server/.env.'
    )
    return res.redirect(`${clientUrl}${fromPath}?error=${msg}`)
  }

  const role = req.query.role === 'recruiter' ? 'recruiter' : 'candidate'
  const companyName =
    typeof req.query.companyName === 'string'
      ? req.query.companyName.trim().slice(0, 80)
      : ''

  const secret = process.env.JWT_SECRET || 'default-secret'
  const state = jwt.sign(
    { role, companyName, fromPath, nonce: crypto.randomBytes(12).toString('hex') },
    secret,
    { expiresIn: '10m' }
  )

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    prompt: 'select_account',
    state,
  })

  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`)
})

// GET /api/auth/google/callback
router.get('/google/callback', async (req: Request, res: Response) => {
  const { clientId, clientSecret, isConfigured, redirectUri, clientUrl } =
    getGoogleOAuthConfig()
  const code = typeof req.query.code === 'string' ? req.query.code : ''
  const rawState = typeof req.query.state === 'string' ? req.query.state : ''
  const oauthError = typeof req.query.error === 'string' ? req.query.error : ''

  let fromPath: '/login' | '/signup' = '/login'
  let role: 'recruiter' | 'candidate' = 'candidate'
  let companyName = ''

  if (rawState) {
    try {
      const secret = process.env.JWT_SECRET || 'default-secret'
      const decoded = jwt.verify(rawState, secret) as {
        role?: string
        companyName?: string
        fromPath?: string
      }
      if (decoded.fromPath === '/signup') fromPath = '/signup'
      if (decoded.role === 'recruiter') role = 'recruiter'
      if (decoded.companyName) companyName = decoded.companyName
    } catch {
      const msg = encodeURIComponent('Google sign-in session expired. Please try again.')
      return res.redirect(`${clientUrl}/login?error=${msg}`)
    }
  } else {
    const msg = encodeURIComponent('Invalid Google sign-in state.')
    return res.redirect(`${clientUrl}/login?error=${msg}`)
  }

  if (oauthError || !code) {
    const msg = encodeURIComponent(
      oauthError === 'access_denied'
        ? 'Google sign-in was cancelled.'
        : 'Google sign-in failed. Please try again.'
    )
    return res.redirect(`${clientUrl}${fromPath}?error=${msg}`)
  }

  if (!isConfigured || !clientId || !clientSecret) {
    const msg = encodeURIComponent('Google Sign-In is not configured on the server.')
    return res.redirect(`${clientUrl}${fromPath}?error=${msg}`)
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }).toString(),
    })

    if (!tokenRes.ok) {
      throw new Error('Failed to exchange Google authorization code')
    }

    const tokenJson = (await tokenRes.json()) as { access_token?: string }
    if (!tokenJson.access_token) {
      throw new Error('Missing Google access token')
    }

    const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    })

    if (!userInfoRes.ok) {
      throw new Error('Failed to fetch Google user profile')
    }

    const profile = (await userInfoRes.json()) as {
      sub?: string
      email?: string
      email_verified?: boolean
      name?: string
      picture?: string
    }

    if (!profile.email || !profile.email_verified) {
      const msg = encodeURIComponent('Your Google email must be verified to sign in.')
      return res.redirect(`${clientUrl}${fromPath}?error=${msg}`)
    }

    const normalizedEmail = profile.email.toLowerCase().trim()
    let user = await User.findOne({ email: normalizedEmail })

    if (!user) {
      if (fromPath === '/login') {
        pruneExpiredMap(googlePendingStore)
        const setupToken = crypto.randomBytes(24).toString('hex')
        const displayName = profile.name?.trim() || normalizedEmail.split('@')[0]
        googlePendingStore.set(setupToken, {
          email: normalizedEmail,
          name: displayName,
          googleId: profile.sub,
          avatar: profile.picture,
          suggestedRole: role,
          expiresAt: Date.now() + 10 * 60 * 1000,
        })
        return res.redirect(`${clientUrl}/auth/google/callback?setup=${setupToken}`)
      }

      const userId = new mongoose.Types.ObjectId()
      const displayName = profile.name?.trim() || normalizedEmail.split('@')[0]
      let orgId: mongoose.Types.ObjectId | undefined
      if (role === 'recruiter') {
        orgId = await createWorkspaceOrg(
          userId,
          displayName,
          normalizedEmail,
          companyName || undefined
        )
      }
      user = new User({
        _id: userId,
        email: normalizedEmail,
        name: displayName,
        password: crypto.randomBytes(32).toString('hex'),
        role,
        organizationId: orgId,
        googleId: profile.sub,
        authProvider: 'google',
        avatar: profile.picture,
        lastLogin: new Date(),
      })
      await user.save()
    } else {
      if (!user.isActive) {
        const msg = encodeURIComponent('Account is deactivated.')
        return res.redirect(`${clientUrl}${fromPath}?error=${msg}`)
      }
      if (!user.googleId && profile.sub) user.googleId = profile.sub
      if (!user.avatar && profile.picture) user.avatar = profile.picture
      if ((user.role === 'recruiter' || user.role === 'admin') && !user.organizationId) {
        user.organizationId = await createWorkspaceOrg(
          user._id as mongoose.Types.ObjectId,
          user.name,
          user.email
        )
      }
      user.lastLogin = new Date()
      await user.save()
    }

    const exchangeCode = createGoogleExchangeCode(user)
    return res.redirect(`${clientUrl}/auth/google/callback?code=${exchangeCode}`)
  } catch {
    const msg = encodeURIComponent('Unable to sign in with Google. Please try again.')
    return res.redirect(`${clientUrl}${fromPath}?error=${msg}`)
  }
})

// GET /api/auth/google/pending — inspect pending Google onboarding session before role choice
router.get('/google/pending', (req: Request, res: Response) => {
  pruneExpiredMap(googlePendingStore)
  const setupToken = typeof req.query.setup === 'string' ? req.query.setup : ''
  const pending = setupToken ? googlePendingStore.get(setupToken) : undefined
  if (!pending || pending.expiresAt <= Date.now()) {
    throw new CustomError('Google sign-up session expired. Please try again.', 400)
  }

  res.json({
    success: true,
    data: {
      name: pending.name,
      email: pending.email,
      suggestedRole: pending.suggestedRole,
    },
  })
})

const completeGoogleSchema = z.object({
  setupToken: z.string().min(10),
  role: z.enum(['recruiter', 'candidate']),
  companyName: z.string().trim().max(80).optional(),
})

// POST /api/auth/google/complete — finalize new Google account creation with chosen role
router.post(
  '/google/complete',
  asyncWrapper(async (req: Request, res: Response) => {
    const parsed = completeGoogleSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new CustomError(parsed.error.errors[0].message, 400)
    }

    pruneExpiredMap(googlePendingStore)
    const { setupToken, role, companyName } = parsed.data
    const pending = googlePendingStore.get(setupToken)
    googlePendingStore.delete(setupToken)

    if (!pending || pending.expiresAt <= Date.now()) {
      throw new CustomError('Google sign-up session expired. Please try again.', 400)
    }

    let user = await User.findOne({ email: pending.email })
    if (user) {
      if (!user.isActive) {
        throw new CustomError('Account is deactivated', 403)
      }
      if (!user.googleId && pending.googleId) user.googleId = pending.googleId
      if (!user.avatar && pending.avatar) user.avatar = pending.avatar
      user.lastLogin = new Date()
      await user.save()
    } else {
      const userId = new mongoose.Types.ObjectId()
      let orgId: mongoose.Types.ObjectId | undefined
      if (role === 'recruiter') {
        orgId = await createWorkspaceOrg(userId, pending.name, pending.email, companyName)
      }
      user = new User({
        _id: userId,
        email: pending.email,
        name: pending.name,
        password: crypto.randomBytes(32).toString('hex'),
        role,
        organizationId: orgId,
        googleId: pending.googleId,
        authProvider: 'google',
        avatar: pending.avatar,
        lastLogin: new Date(),
      })
      await user.save()
    }

    const payload = issueGoogleAuthPayload(user)
    res.status(201).json({ success: true, ...payload })
  })
)

// POST /api/auth/google/exchange
router.post('/google/exchange', (req: Request, res: Response) => {
  const code = typeof req.body?.code === 'string' ? req.body.code : ''
  const entry = code ? googleExchangeStore.get(code) : undefined
  if (code) googleExchangeStore.delete(code)

  if (!entry || entry.expiresAt <= Date.now()) {
    throw new CustomError('Invalid or expired Google sign-in code', 400)
  }

  res.json({ success: true, token: entry.token, user: entry.user })
})

export default router
