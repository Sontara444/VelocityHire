import mongoose from 'mongoose'
import { Application } from '../models/Application'
import { Job } from '../models/Job'

export interface JobStageCounts {
  applicantCount: number
  screenedCount: number
  shortlistedCount: number
  hiredCount: number
}

const EMPTY_COUNTS: JobStageCounts = {
  applicantCount: 0,
  screenedCount: 0,
  shortlistedCount: 0,
  hiredCount: 0,
}

const SCREENED_OR_BEYOND = ['screened', 'assessment', 'interview', 'shortlisted', 'hired']
const SHORTLISTED_OR_BEYOND = ['shortlisted', 'hired']

function extractJobId(raw: unknown): string | null {
  if (!raw) return null
  const value =
    typeof raw === 'object' && raw !== null && '_id' in raw
      ? (raw as { _id: unknown })._id
      : raw
  const str = String(value)
  return mongoose.Types.ObjectId.isValid(str) ? str : null
}

/**
 * Aggregate live application, screened, shortlisted, and hired counts for a set of job IDs
 * in a single query.
 */
export async function getJobStageCounts(
  jobIds: unknown[]
): Promise<Map<string, JobStageCounts>> {
  const uniqueIds = Array.from(
    new Set(jobIds.map(extractJobId).filter((id): id is string => id !== null))
  )
  const map = new Map<string, JobStageCounts>()
  if (uniqueIds.length === 0) return map

  const objectIds = uniqueIds.map((id) => new mongoose.Types.ObjectId(id))
  const rows = await Application.aggregate<{
    _id: mongoose.Types.ObjectId
    applicantCount: number
    screenedCount: number
    shortlistedCount: number
    hiredCount: number
  }>([
    { $match: { jobId: { $in: objectIds } } },
    {
      $group: {
        _id: '$jobId',
        applicantCount: { $sum: 1 },
        screenedCount: {
          $sum: { $cond: [{ $in: ['$stage', SCREENED_OR_BEYOND] }, 1, 0] },
        },
        shortlistedCount: {
          $sum: { $cond: [{ $in: ['$stage', SHORTLISTED_OR_BEYOND] }, 1, 0] },
        },
        hiredCount: {
          $sum: { $cond: [{ $eq: ['$stage', 'hired'] }, 1, 0] },
        },
      },
    },
  ])

  for (const row of rows) {
    map.set(String(row._id), {
      applicantCount: row.applicantCount,
      screenedCount: row.screenedCount,
      shortlistedCount: row.shortlistedCount,
      hiredCount: row.hiredCount,
    })
  }
  return map
}

/**
 * Recompute and persist accurate stage counts on a Job document after any stage change.
 */
export async function syncJobCounters(jobId: unknown): Promise<void> {
  const id = extractJobId(jobId)
  if (!id) return

  const counts = (await getJobStageCounts([id])).get(id) ?? EMPTY_COUNTS
  await Job.findByIdAndUpdate(id, {
    $set: {
      applicantCount: counts.applicantCount,
      screenedCount: counts.screenedCount,
      shortlistedCount: counts.shortlistedCount,
    },
  })
}
