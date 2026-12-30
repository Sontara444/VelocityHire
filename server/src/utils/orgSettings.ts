import { Application } from '../models/Application'
import { Job } from '../models/Job'
import { Organization, OrganizationDocument } from '../models/Organization'
import { CustomError } from '../middleware/errorHandler'

export type OrgFeatureFlag = 'aiEnabled' | 'assessmentsEnabled'

async function fetchOrg(organizationId: unknown): Promise<OrganizationDocument | null> {
  if (!organizationId || typeof Organization.findById !== 'function') return null
  try {
    const query = Organization.findById(organizationId)
    if (!query) return null
    if (typeof (query as { lean?: () => unknown }).lean === 'function') {
      return await (query as unknown as { lean: () => Promise<OrganizationDocument | null> }).lean()
    }
    return await query
  } catch {
    return null
  }
}

/**
 * Enforce organization feature toggles configured in Settings -> Workspace.
 * Fails open when an organization document or settings object is absent.
 */
export async function requireOrgFeature(
  organizationId: unknown,
  feature: OrgFeatureFlag
): Promise<void> {
  const org = await fetchOrg(organizationId)
  if (!org?.settings) return

  if (org.settings[feature] === false) {
    const msg =
      feature === 'aiEnabled'
        ? 'AI features are disabled in Workspace Settings. Enable "AI Screening & Ranking" in Settings to continue.'
        : 'Skill assessments are disabled in Workspace Settings. Enable "Skill Assessments" in Settings to continue.'
    throw new CustomError(msg, 403)
  }
}

/**
 * Enforce the workspace's open-job quota (non-closed jobs vs settings.maxJobs).
 */
export async function checkOrgJobLimit(organizationId: unknown): Promise<void> {
  const org = await fetchOrg(organizationId)
  const maxJobs = org?.settings?.maxJobs
  if (typeof maxJobs !== 'number' || maxJobs <= 0 || typeof Job.countDocuments !== 'function') {
    return
  }

  const openJobs = await Job.countDocuments({
    organizationId,
    status: { $ne: 'closed' },
  })
  if (openJobs >= maxJobs) {
    throw new CustomError(
      `Job limit (${maxJobs}) reached for your ${org?.plan || 'current'} plan. Close an existing job to create another.`,
      403
    )
  }
}

/**
 * Sync the persisted Organization.jobCount field with live non-closed jobs.
 */
export async function syncOrgJobCount(organizationId: unknown): Promise<number> {
  if (!organizationId || typeof Job.countDocuments !== 'function') return 0
  try {
    const openJobs = await Job.countDocuments({
      organizationId,
      status: { $ne: 'closed' },
    })
    if (typeof Organization.findByIdAndUpdate === 'function') {
      await Organization.findByIdAndUpdate(organizationId, {
        $set: { jobCount: openJobs },
      })
    }
    return openJobs
  } catch {
    return 0
  }
}

/**
 * Enforce monthly candidate application quota (settings.maxCandidatesPerMonth).
 */
export async function checkOrgMonthlyCandidateLimit(organizationId: unknown): Promise<void> {
  const org = await fetchOrg(organizationId)
  const maxMonthly = org?.settings?.maxCandidatesPerMonth
  if (
    typeof maxMonthly !== 'number' ||
    maxMonthly <= 0 ||
    typeof Application.countDocuments !== 'function'
  ) {
    return
  }

  const now = new Date()
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  const monthlyCount = await Application.countDocuments({
    organizationId,
    createdAt: { $gte: monthStart },
  })
  if (monthlyCount >= maxMonthly) {
    throw new CustomError(
      'This workspace has reached its monthly candidate limit. Please try again next month.',
      403
    )
  }
}
