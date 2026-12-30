"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const crypto_1 = __importDefault(require("crypto"));
const zod_1 = require("zod");
const Organization_1 = require("../models/Organization");
const User_1 = require("../models/User");
const Job_1 = require("../models/Job");
const Application_1 = require("../models/Application");
const auth_1 = require("../middleware/auth");
const errorHandler_1 = require("../middleware/errorHandler");
const organization_1 = require("../utils/organization");
const emailService_1 = require("../services/emailService");
const router = (0, express_1.Router)();
router.use(auth_1.authMiddleware);
router.use((0, auth_1.requireRole)('recruiter', 'admin'));
const updateOrgSchema = zod_1.z.object({
    name: zod_1.z.string().trim().min(2).max(100).optional(),
    domain: zod_1.z
        .string()
        .trim()
        .toLowerCase()
        .regex(/^[a-z0-9.-]+$/, 'Domain may only contain letters, numbers, dots, and hyphens')
        .min(2)
        .max(80)
        .optional(),
    settings: zod_1.z
        .object({
        aiEnabled: zod_1.z.boolean().optional(),
        assessmentsEnabled: zod_1.z.boolean().optional(),
        videoInterviewEnabled: zod_1.z.boolean().optional(),
    })
        .optional(),
});
const inviteMemberSchema = zod_1.z.object({
    name: zod_1.z.string().trim().min(2).max(80),
    email: zod_1.z.string().trim().email(),
    role: zod_1.z.enum(['recruiter', 'admin']).default('recruiter'),
});
// GET /api/organization
router.get('/', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const organizationId = await (0, organization_1.resolveOrgId)(req.user, true);
    if (!organizationId) {
        throw new errorHandler_1.CustomError('Organization not found', 404);
    }
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const [organization, members, openJobs, monthlyCandidates] = await Promise.all([
        Organization_1.Organization.findById(organizationId),
        User_1.User.find({ organizationId })
            .select('name email role isActive lastLogin createdAt')
            .sort({ createdAt: 1 }),
        Job_1.Job.countDocuments({ organizationId, status: { $ne: 'closed' } }),
        Application_1.Application.countDocuments({ organizationId, createdAt: { $gte: monthStart } }),
    ]);
    if (!organization) {
        throw new errorHandler_1.CustomError('Organization not found', 404);
    }
    if (organization.jobCount !== openJobs) {
        organization.jobCount = openJobs;
        await Organization_1.Organization.findByIdAndUpdate(organizationId, { $set: { jobCount: openJobs } });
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
    });
}));
// PUT /api/organization
router.put('/', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = updateOrgSchema.safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    const organizationId = await (0, organization_1.resolveOrgId)(req.user, true);
    if (!organizationId) {
        throw new errorHandler_1.CustomError('Organization not found', 404);
    }
    const org = await Organization_1.Organization.findById(organizationId);
    if (!org) {
        throw new errorHandler_1.CustomError('Organization not found', 404);
    }
    if (parsed.data.domain && parsed.data.domain !== org.domain) {
        const taken = await Organization_1.Organization.exists({ domain: parsed.data.domain, _id: { $ne: org._id } });
        if (taken) {
            throw new errorHandler_1.CustomError('That workspace domain is already in use', 409);
        }
        org.domain = parsed.data.domain;
    }
    if (parsed.data.name)
        org.name = parsed.data.name;
    if (parsed.data.settings) {
        org.settings = {
            ...org.settings,
            ...parsed.data.settings,
        };
    }
    await org.save();
    res.json({ success: true, data: org });
}));
// POST /api/organization/invite
router.post('/invite', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = inviteMemberSchema.safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    const organizationId = await (0, organization_1.resolveOrgId)(req.user, true);
    if (!organizationId) {
        throw new errorHandler_1.CustomError('Organization not found', 404);
    }
    const org = await Organization_1.Organization.findById(organizationId);
    if (!org) {
        throw new errorHandler_1.CustomError('Organization not found', 404);
    }
    const email = parsed.data.email.toLowerCase();
    const existing = await User_1.User.findOne({ email });
    if (existing) {
        if (String(existing.organizationId) === organizationId) {
            throw new errorHandler_1.CustomError('This user is already a member of your workspace', 409);
        }
        throw new errorHandler_1.CustomError('An account with this email already exists', 409);
    }
    const rawToken = crypto_1.default.randomBytes(32).toString('hex');
    const hashedToken = crypto_1.default.createHash('sha256').update(rawToken).digest('hex');
    const member = new User_1.User({
        name: parsed.data.name,
        email,
        password: crypto_1.default.randomBytes(32).toString('hex'),
        role: parsed.data.role,
        organizationId,
        resetPasswordToken: hashedToken,
        resetPasswordExpires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });
    await member.save();
    const activeCount = await User_1.User.countDocuments({ organizationId, isActive: true });
    org.recruiterCount = activeCount;
    await org.save();
    const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000';
    const inviteUrl = `${clientUrl}/reset-password?token=${rawToken}`;
    const emailSent = await (0, emailService_1.sendTeamInviteEmail)(email, member.name, org.name, inviteUrl);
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
    });
}));
// DELETE /api/organization/members/:id
router.delete('/members/:id', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const organizationId = await (0, organization_1.resolveOrgId)(req.user);
    if (!organizationId) {
        throw new errorHandler_1.CustomError('Organization not found', 404);
    }
    if (req.params.id === req.user.userId) {
        throw new errorHandler_1.CustomError('You cannot remove yourself from the workspace', 400);
    }
    const member = await User_1.User.findOneAndUpdate({ _id: req.params.id, organizationId }, { $set: { isActive: false }, $unset: { organizationId: 1 } }, { new: true });
    if (!member) {
        throw new errorHandler_1.CustomError('Team member not found', 404);
    }
    const activeCount = await User_1.User.countDocuments({ organizationId, isActive: true });
    await Organization_1.Organization.findByIdAndUpdate(organizationId, { $set: { recruiterCount: activeCount } });
    res.json({ success: true, message: 'Team member removed from workspace' });
}));
exports.default = router;
//# sourceMappingURL=organizations.js.map