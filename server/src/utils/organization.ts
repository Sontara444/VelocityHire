import mongoose from 'mongoose'
import { Organization } from '../models/Organization'
import { User } from '../models/User'
import { JwtPayload } from '../middleware/auth'

/**
 * Resolve a valid organizationId for the authenticated user.
 * When createIfMissing is true (for write operations by a recruiter without an org),
 * creates a workspace Organization and links it to the User record.
 */
export async function resolveOrgId(
  jwtUser: JwtPayload,
  createIfMissing = false
): Promise<string | null> {
  if (mongoose.Types.ObjectId.isValid(jwtUser.organizationId)) {
    return jwtUser.organizationId
  }

  const dbUser = await User.findById(jwtUser.userId)
  if (!dbUser) return null

  if (dbUser.organizationId && mongoose.Types.ObjectId.isValid(String(dbUser.organizationId))) {
    return String(dbUser.organizationId)
  }

  if (!createIfMissing) return null

  const domainBase = dbUser.email.split('@')[1] || 'workspace.local'
  const uniqueDomain = `${domainBase}-${dbUser._id.toString().slice(-6)}`
  const org = await Organization.create({
    name: `${dbUser.name}'s Workspace`,
    domain: uniqueDomain,
    plan: 'starter',
    recruiterCount: 1,
  })
  dbUser.organizationId = org._id as mongoose.Types.ObjectId
  await dbUser.save()
  return String(org._id)
}
