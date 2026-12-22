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
    role: zod_1.z.enum(['recruiter', 'candidate', 'admin']).default('candidate'),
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
    if (!resolvedOrgId && (role === 'recruiter' || role === 'admin')) {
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
    currentPassword: zod_1.z.string().min(1),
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
    const isMatch = await user.comparePassword(parsed.data.currentPassword);
    if (!isMatch) {
        throw new errorHandler_1.CustomError('Current password is incorrect', 400);
    }
    user.password = parsed.data.newPassword;
    await user.save();
    res.json({ success: true, message: 'Password updated successfully' });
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
exports.default = router;
//# sourceMappingURL=auth.js.map