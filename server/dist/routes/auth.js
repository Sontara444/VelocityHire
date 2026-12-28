"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const crypto_1 = __importDefault(require("crypto"));
const mongoose_1 = __importDefault(require("mongoose"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const zod_1 = require("zod");
const User_1 = require("../models/User");
const Organization_1 = require("../models/Organization");
const auth_1 = require("../middleware/auth");
const errorHandler_1 = require("../middleware/errorHandler");
const emailService_1 = require("../services/emailService");
const router = (0, express_1.Router)();
const registerSchema = zod_1.z.object({
    name: zod_1.z.string().min(2),
    email: zod_1.z.string().email(),
    password: zod_1.z.string().min(8),
    role: zod_1.z.enum(['recruiter', 'candidate']).default('candidate'),
    organizationId: zod_1.z.string().optional(),
    companyName: zod_1.z.string().trim().min(2).optional(),
});
async function createWorkspaceOrg(userId, ownerName, email, companyName) {
    const rawBase = (companyName || email.split('@')[1] || 'workspace')
        .toLowerCase()
        .replace(/[^a-z0-9.-]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'workspace';
    const domain = `${rawBase}-${userId.toString().slice(-6)}`;
    const org = await Organization_1.Organization.create({
        name: companyName || `${ownerName.trim()}'s Workspace`,
        domain,
        plan: 'starter',
        recruiterCount: 1,
    });
    return org._id;
}
const loginSchema = zod_1.z.object({
    email: zod_1.z.string().email(),
    password: zod_1.z.string().min(1),
});
function signToken(payload) {
    const secret = process.env.JWT_SECRET || 'default-secret';
    const expiresIn = process.env.JWT_EXPIRES_IN || '7d';
    return jsonwebtoken_1.default.sign(payload, secret, { expiresIn });
}
const googleExchangeStore = new Map();
const googlePendingStore = new Map();
function pruneExpiredMap(store) {
    const now = Date.now();
    for (const [k, v] of store.entries()) {
        if (v.expiresAt <= now)
            store.delete(k);
    }
}
function issueGoogleAuthPayload(user) {
    const token = signToken({
        userId: user._id.toString(),
        role: user.role,
        organizationId: user.organizationId?.toString() || '',
    });
    return {
        token,
        user: {
            id: user._id,
            name: user.name,
            email: user.email,
            role: user.role,
            organizationId: user.organizationId?.toString(),
        },
    };
}
function createGoogleExchangeCode(user) {
    pruneExpiredMap(googleExchangeStore);
    const exchangeCode = crypto_1.default.randomBytes(24).toString('hex');
    const payload = issueGoogleAuthPayload(user);
    googleExchangeStore.set(exchangeCode, {
        ...payload,
        expiresAt: Date.now() + 60 * 1000,
    });
    return exchangeCode;
}
function getGoogleOAuthConfig() {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
    const isConfigured = Boolean(clientId && clientSecret) &&
        clientId !== 'your-google-oauth-client-id' &&
        clientSecret !== 'your-google-oauth-client-secret';
    const serverPort = process.env.PORT || '3001';
    const redirectUri = process.env.GOOGLE_REDIRECT_URI?.trim() ||
        `http://localhost:${serverPort}/api/auth/google/callback`;
    const clientUrl = process.env.CLIENT_URL?.trim() || 'http://localhost:3000';
    return { clientId, clientSecret, isConfigured, redirectUri, clientUrl };
}
// POST /api/auth/register
router.post('/register', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    const { name, email, password, role, organizationId, companyName } = parsed.data;
    const existing = await User_1.User.findOne({ email });
    if (existing) {
        throw new errorHandler_1.CustomError('Email already registered', 409);
    }
    const userId = new mongoose_1.default.Types.ObjectId();
    let resolvedOrgId = organizationId && mongoose_1.default.Types.ObjectId.isValid(organizationId)
        ? new mongoose_1.default.Types.ObjectId(organizationId)
        : undefined;
    if (!resolvedOrgId && role === 'recruiter') {
        resolvedOrgId = await createWorkspaceOrg(userId, name, email, companyName);
    }
    const user = new User_1.User({
        _id: userId,
        name,
        email,
        password,
        role,
        organizationId: resolvedOrgId,
    });
    await user.save();
    const token = signToken({
        userId: user._id.toString(),
        role: user.role,
        organizationId: user.organizationId?.toString() || '',
    });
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
    });
}));
// POST /api/auth/login
router.post('/login', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    const { email, password } = parsed.data;
    const user = await User_1.User.findOne({ email }).select('+password');
    if (!user) {
        throw new errorHandler_1.CustomError('Invalid credentials', 401);
    }
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
        if (user.authProvider === 'google') {
            throw new errorHandler_1.CustomError('This account uses Google Sign-In. Click "Continue with Google" or use Forgot password to set a password.', 401);
        }
        throw new errorHandler_1.CustomError('Invalid credentials', 401);
    }
    if (!user.isActive) {
        throw new errorHandler_1.CustomError('Account is deactivated', 403);
    }
    if ((user.role === 'recruiter' || user.role === 'admin') && !user.organizationId) {
        user.organizationId = await createWorkspaceOrg(user._id, user.name, user.email);
    }
    user.lastLogin = new Date();
    await user.save();
    const token = signToken({
        userId: user._id.toString(),
        role: user.role,
        organizationId: user.organizationId?.toString() || '',
    });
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
    });
}));
// GET /api/auth/me
router.get('/me', auth_1.authMiddleware, (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const user = await User_1.User.findById(req.user.userId).populate('organizationId');
    if (!user) {
        throw new errorHandler_1.CustomError('User not found', 404);
    }
    res.json({ success: true, user });
}));
const updateMeSchema = zod_1.z.object({
    name: zod_1.z.string().trim().min(2).optional(),
    avatar: zod_1.z.string().optional(),
    headline: zod_1.z.string().trim().max(160).optional(),
    skills: zod_1.z.array(zod_1.z.string().trim()).max(30).optional(),
    resumeUrl: zod_1.z.string().trim().max(500).optional(),
    bio: zod_1.z.string().trim().max(2000).optional(),
    preferences: zod_1.z
        .object({
        notifications: zod_1.z
            .object({
            newApplication: zod_1.z.boolean().optional(),
            assessmentComplete: zod_1.z.boolean().optional(),
            interviewScheduled: zod_1.z.boolean().optional(),
            candidateMessage: zod_1.z.boolean().optional(),
            weeklyDigest: zod_1.z.boolean().optional(),
            productUpdates: zod_1.z.boolean().optional(),
        })
            .optional(),
        inAppNotifications: zod_1.z
            .object({
            stageChange: zod_1.z.boolean().optional(),
            scoreAvailable: zod_1.z.boolean().optional(),
            systemAnnouncements: zod_1.z.boolean().optional(),
        })
            .optional(),
        appearance: zod_1.z
            .object({
            density: zod_1.z.enum(['comfortable', 'compact']).optional(),
            dateFormat: zod_1.z.enum(['MMM DD YYYY', 'DD/MM/YYYY', 'MM/DD/YYYY']).optional(),
            timezone: zod_1.z.string().optional(),
            language: zod_1.z.string().optional(),
        })
            .optional(),
    })
        .optional(),
});
const changePasswordSchema = zod_1.z.object({
    currentPassword: zod_1.z.string().optional(),
    newPassword: zod_1.z.string().min(8, 'New password must be at least 8 characters'),
});
const forgotPasswordSchema = zod_1.z.object({
    email: zod_1.z.string().email(),
});
const resetPasswordSchema = zod_1.z.object({
    token: zod_1.z.string().min(10),
    newPassword: zod_1.z.string().min(8, 'New password must be at least 8 characters'),
});
// PUT /api/auth/me
router.put('/me', auth_1.authMiddleware, (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = updateMeSchema.safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    const user = await User_1.User.findById(req.user.userId);
    if (!user)
        throw new errorHandler_1.CustomError('User not found', 404);
    if (parsed.data.name)
        user.name = parsed.data.name;
    if (parsed.data.avatar !== undefined)
        user.avatar = parsed.data.avatar;
    if (parsed.data.headline !== undefined)
        user.headline = parsed.data.headline;
    if (parsed.data.skills !== undefined)
        user.skills = parsed.data.skills;
    if (parsed.data.resumeUrl !== undefined)
        user.resumeUrl = parsed.data.resumeUrl;
    if (parsed.data.bio !== undefined)
        user.bio = parsed.data.bio;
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
        };
    }
    await user.save();
    const populated = await User_1.User.findById(user._id).populate('organizationId');
    res.json({ success: true, user: populated });
}));
// PUT /api/auth/password
router.put('/password', auth_1.authMiddleware, (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    const user = await User_1.User.findById(req.user.userId).select('+password');
    if (!user)
        throw new errorHandler_1.CustomError('User not found', 404);
    if (user.authProvider !== 'google') {
        if (!parsed.data.currentPassword) {
            throw new errorHandler_1.CustomError('Current password is required', 400);
        }
        const isMatch = await user.comparePassword(parsed.data.currentPassword);
        if (!isMatch) {
            throw new errorHandler_1.CustomError('Current password is incorrect', 400);
        }
    }
    user.password = parsed.data.newPassword;
    user.authProvider = 'local';
    await user.save();
    res.json({ success: true, message: 'Password updated successfully', authProvider: 'local' });
}));
// POST /api/auth/deactivate
router.post('/deactivate', auth_1.authMiddleware, (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const user = await User_1.User.findByIdAndUpdate(req.user.userId, { $set: { isActive: false } }, { new: true });
    if (!user)
        throw new errorHandler_1.CustomError('User not found', 404);
    res.json({ success: true, message: 'Account deactivated' });
}));
// POST /api/auth/forgot-password
router.post('/forgot-password', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = forgotPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    const user = await User_1.User.findOne({ email: parsed.data.email.toLowerCase().trim() });
    if (!user || !user.isActive) {
        return res.json({
            success: true,
            message: 'If an account with that email exists, a password reset link has been sent.',
        });
    }
    const rawToken = crypto_1.default.randomBytes(32).toString('hex');
    const hashedToken = crypto_1.default.createHash('sha256').update(rawToken).digest('hex');
    user.resetPasswordToken = hashedToken;
    user.resetPasswordExpires = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();
    const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000';
    const resetUrl = `${clientUrl}/reset-password?token=${rawToken}`;
    const emailSent = await (0, emailService_1.sendPasswordResetEmail)(user.email, user.name, resetUrl);
    res.json({
        success: true,
        message: 'If an account with that email exists, a password reset link has been sent.',
        ...(process.env.NODE_ENV !== 'production' && !emailSent ? { devResetUrl: resetUrl } : {}),
    });
}));
// POST /api/auth/reset-password
router.post('/reset-password', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    const hashedToken = crypto_1.default.createHash('sha256').update(parsed.data.token).digest('hex');
    const user = await User_1.User.findOne({
        resetPasswordToken: hashedToken,
        resetPasswordExpires: { $gt: new Date() },
    }).select('+password +resetPasswordToken +resetPasswordExpires');
    if (!user) {
        throw new errorHandler_1.CustomError('Invalid or expired password reset token', 400);
    }
    user.password = parsed.data.newPassword;
    user.authProvider = 'local';
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();
    res.json({ success: true, message: 'Password reset successfully. You can now sign in.' });
}));
// POST /api/auth/logout
router.post('/logout', (_req, res) => {
    res.json({ success: true, message: 'Logged out' });
});
// POST /api/auth/refresh
router.post('/refresh', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const { token } = req.body;
    if (!token) {
        throw new errorHandler_1.CustomError('No token provided', 400);
    }
    const secret = process.env.JWT_SECRET || 'default-secret';
    let decoded;
    try {
        decoded = jsonwebtoken_1.default.verify(token, secret);
    }
    catch {
        throw new errorHandler_1.CustomError('Invalid or expired token', 401);
    }
    const user = await User_1.User.findById(decoded.userId);
    if (!user || !user.isActive) {
        throw new errorHandler_1.CustomError('User not found or inactive', 401);
    }
    const newToken = signToken({
        userId: user._id.toString(),
        role: user.role,
        organizationId: user.organizationId?.toString() || '',
    });
    res.json({ success: true, token: newToken });
}));
// GET /api/auth/google/status
router.get('/google/status', (_req, res) => {
    const { isConfigured, redirectUri } = getGoogleOAuthConfig();
    res.json({ success: true, configured: isConfigured, redirectUri });
});
// GET /api/auth/google
router.get('/google', (req, res) => {
    const { clientId, isConfigured, redirectUri, clientUrl } = getGoogleOAuthConfig();
    const fromPath = req.query.from === 'signup' ? '/signup' : '/login';
    if (!isConfigured || !clientId) {
        const msg = encodeURIComponent('Google Sign-In is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in server/.env.');
        return res.redirect(`${clientUrl}${fromPath}?error=${msg}`);
    }
    const role = req.query.role === 'recruiter' ? 'recruiter' : 'candidate';
    const companyName = typeof req.query.companyName === 'string'
        ? req.query.companyName.trim().slice(0, 80)
        : '';
    const secret = process.env.JWT_SECRET || 'default-secret';
    const state = jsonwebtoken_1.default.sign({ role, companyName, fromPath, nonce: crypto_1.default.randomBytes(12).toString('hex') }, secret, { expiresIn: '10m' });
    const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid email profile',
        prompt: 'select_account',
        state,
    });
    res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});
// GET /api/auth/google/callback
router.get('/google/callback', async (req, res) => {
    const { clientId, clientSecret, isConfigured, redirectUri, clientUrl } = getGoogleOAuthConfig();
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const rawState = typeof req.query.state === 'string' ? req.query.state : '';
    const oauthError = typeof req.query.error === 'string' ? req.query.error : '';
    let fromPath = '/login';
    let role = 'candidate';
    let companyName = '';
    if (rawState) {
        try {
            const secret = process.env.JWT_SECRET || 'default-secret';
            const decoded = jsonwebtoken_1.default.verify(rawState, secret);
            if (decoded.fromPath === '/signup')
                fromPath = '/signup';
            if (decoded.role === 'recruiter')
                role = 'recruiter';
            if (decoded.companyName)
                companyName = decoded.companyName;
        }
        catch {
            const msg = encodeURIComponent('Google sign-in session expired. Please try again.');
            return res.redirect(`${clientUrl}/login?error=${msg}`);
        }
    }
    else {
        const msg = encodeURIComponent('Invalid Google sign-in state.');
        return res.redirect(`${clientUrl}/login?error=${msg}`);
    }
    if (oauthError || !code) {
        const msg = encodeURIComponent(oauthError === 'access_denied'
            ? 'Google sign-in was cancelled.'
            : 'Google sign-in failed. Please try again.');
        return res.redirect(`${clientUrl}${fromPath}?error=${msg}`);
    }
    if (!isConfigured || !clientId || !clientSecret) {
        const msg = encodeURIComponent('Google Sign-In is not configured on the server.');
        return res.redirect(`${clientUrl}${fromPath}?error=${msg}`);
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
        });
        if (!tokenRes.ok) {
            throw new Error('Failed to exchange Google authorization code');
        }
        const tokenJson = (await tokenRes.json());
        if (!tokenJson.access_token) {
            throw new Error('Missing Google access token');
        }
        const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: { Authorization: `Bearer ${tokenJson.access_token}` },
        });
        if (!userInfoRes.ok) {
            throw new Error('Failed to fetch Google user profile');
        }
        const profile = (await userInfoRes.json());
        if (!profile.email || !profile.email_verified) {
            const msg = encodeURIComponent('Your Google email must be verified to sign in.');
            return res.redirect(`${clientUrl}${fromPath}?error=${msg}`);
        }
        const normalizedEmail = profile.email.toLowerCase().trim();
        let user = await User_1.User.findOne({ email: normalizedEmail });
        if (!user) {
            if (fromPath === '/login') {
                pruneExpiredMap(googlePendingStore);
                const setupToken = crypto_1.default.randomBytes(24).toString('hex');
                const displayName = profile.name?.trim() || normalizedEmail.split('@')[0];
                googlePendingStore.set(setupToken, {
                    email: normalizedEmail,
                    name: displayName,
                    googleId: profile.sub,
                    avatar: profile.picture,
                    suggestedRole: role,
                    expiresAt: Date.now() + 10 * 60 * 1000,
                });
                return res.redirect(`${clientUrl}/auth/google/callback?setup=${setupToken}`);
            }
            const userId = new mongoose_1.default.Types.ObjectId();
            const displayName = profile.name?.trim() || normalizedEmail.split('@')[0];
            let orgId;
            if (role === 'recruiter') {
                orgId = await createWorkspaceOrg(userId, displayName, normalizedEmail, companyName || undefined);
            }
            user = new User_1.User({
                _id: userId,
                email: normalizedEmail,
                name: displayName,
                password: crypto_1.default.randomBytes(32).toString('hex'),
                role,
                organizationId: orgId,
                googleId: profile.sub,
                authProvider: 'google',
                avatar: profile.picture,
                lastLogin: new Date(),
            });
            await user.save();
        }
        else {
            if (!user.isActive) {
                const msg = encodeURIComponent('Account is deactivated.');
                return res.redirect(`${clientUrl}${fromPath}?error=${msg}`);
            }
            if (!user.googleId && profile.sub)
                user.googleId = profile.sub;
            if (!user.avatar && profile.picture)
                user.avatar = profile.picture;
            if ((user.role === 'recruiter' || user.role === 'admin') && !user.organizationId) {
                user.organizationId = await createWorkspaceOrg(user._id, user.name, user.email);
            }
            user.lastLogin = new Date();
            await user.save();
        }
        const exchangeCode = createGoogleExchangeCode(user);
        return res.redirect(`${clientUrl}/auth/google/callback?code=${exchangeCode}`);
    }
    catch {
        const msg = encodeURIComponent('Unable to sign in with Google. Please try again.');
        return res.redirect(`${clientUrl}${fromPath}?error=${msg}`);
    }
});
// GET /api/auth/google/pending — inspect pending Google onboarding session before role choice
router.get('/google/pending', (req, res) => {
    pruneExpiredMap(googlePendingStore);
    const setupToken = typeof req.query.setup === 'string' ? req.query.setup : '';
    const pending = setupToken ? googlePendingStore.get(setupToken) : undefined;
    if (!pending || pending.expiresAt <= Date.now()) {
        throw new errorHandler_1.CustomError('Google sign-up session expired. Please try again.', 400);
    }
    res.json({
        success: true,
        data: {
            name: pending.name,
            email: pending.email,
            suggestedRole: pending.suggestedRole,
        },
    });
});
const completeGoogleSchema = zod_1.z.object({
    setupToken: zod_1.z.string().min(10),
    role: zod_1.z.enum(['recruiter', 'candidate']),
    companyName: zod_1.z.string().trim().max(80).optional(),
});
// POST /api/auth/google/complete — finalize new Google account creation with chosen role
router.post('/google/complete', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = completeGoogleSchema.safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    pruneExpiredMap(googlePendingStore);
    const { setupToken, role, companyName } = parsed.data;
    const pending = googlePendingStore.get(setupToken);
    googlePendingStore.delete(setupToken);
    if (!pending || pending.expiresAt <= Date.now()) {
        throw new errorHandler_1.CustomError('Google sign-up session expired. Please try again.', 400);
    }
    let user = await User_1.User.findOne({ email: pending.email });
    if (user) {
        if (!user.isActive) {
            throw new errorHandler_1.CustomError('Account is deactivated', 403);
        }
        if (!user.googleId && pending.googleId)
            user.googleId = pending.googleId;
        if (!user.avatar && pending.avatar)
            user.avatar = pending.avatar;
        user.lastLogin = new Date();
        await user.save();
    }
    else {
        const userId = new mongoose_1.default.Types.ObjectId();
        let orgId;
        if (role === 'recruiter') {
            orgId = await createWorkspaceOrg(userId, pending.name, pending.email, companyName);
        }
        user = new User_1.User({
            _id: userId,
            email: pending.email,
            name: pending.name,
            password: crypto_1.default.randomBytes(32).toString('hex'),
            role,
            organizationId: orgId,
            googleId: pending.googleId,
            authProvider: 'google',
            avatar: pending.avatar,
            lastLogin: new Date(),
        });
        await user.save();
    }
    const payload = issueGoogleAuthPayload(user);
    res.status(201).json({ success: true, ...payload });
}));
// POST /api/auth/google/exchange
router.post('/google/exchange', (req, res) => {
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const entry = code ? googleExchangeStore.get(code) : undefined;
    if (code)
        googleExchangeStore.delete(code);
    if (!entry || entry.expiresAt <= Date.now()) {
        throw new errorHandler_1.CustomError('Invalid or expired Google sign-in code', 400);
    }
    res.json({ success: true, token: entry.token, user: entry.user });
});
exports.default = router;
//# sourceMappingURL=auth.js.map