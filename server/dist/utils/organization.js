"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveOrgId = resolveOrgId;
const mongoose_1 = __importDefault(require("mongoose"));
const Organization_1 = require("../models/Organization");
const User_1 = require("../models/User");
/**
 * Resolve a valid organizationId for the authenticated user.
 * When createIfMissing is true (for write operations by a recruiter without an org),
 * creates a workspace Organization and links it to the User record.
 */
async function resolveOrgId(jwtUser, createIfMissing = false) {
    if (mongoose_1.default.Types.ObjectId.isValid(jwtUser.organizationId)) {
        return jwtUser.organizationId;
    }
    const dbUser = await User_1.User.findById(jwtUser.userId);
    if (!dbUser)
        return null;
    if (dbUser.organizationId && mongoose_1.default.Types.ObjectId.isValid(String(dbUser.organizationId))) {
        return String(dbUser.organizationId);
    }
    if (!createIfMissing)
        return null;
    const domainBase = dbUser.email.split('@')[1] || 'workspace.local';
    const uniqueDomain = `${domainBase}-${dbUser._id.toString().slice(-6)}`;
    const org = await Organization_1.Organization.create({
        name: `${dbUser.name}'s Workspace`,
        domain: uniqueDomain,
        plan: 'starter',
        recruiterCount: 1,
    });
    dbUser.organizationId = org._id;
    await dbUser.save();
    return String(org._id);
}
//# sourceMappingURL=organization.js.map