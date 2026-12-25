'use client'

import { useEffect, useState, useCallback } from 'react'
import { motion } from 'framer-motion'
import Link from 'next/link'
import {
  Clock, AlertCircle, ArrowRight, FileText, Video, Award, Briefcase,
} from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { getUser } from '@/lib/auth'
import { useAutoRefresh } from '@/lib/useAutoRefresh'

// ─── Types ────────────────────────────────────────────────────────────────────

interface JobPopulated {
  _id: string
  title: string
  department: string
  location: string
  type: string
  status: string
}

interface ApplicationData {
  _id: string
  jobId: JobPopulated
  stage: string
  scores: { overall?: number; resume?: number; assessment?: number; interview?: number }
  createdAt: string
  updatedAt: string
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const STAGES = ['Applied', 'Screening', 'Assessment', 'Interview', 'Decision']

function stageToIndex(stage: string): number {
  switch (stage) {
    case 'applied':    return 0
    case 'screened':   return 1
    case 'assessment': return 2
    case 'interview':  return 3
    default:           return 4
  }
}

function nextAction(app: ApplicationData): string {
  switch (app.stage) {
    case 'applied':    return 'Application submitted — awaiting review'
    case 'screened':   return 'AI screening complete — assessment coming up'
    case 'assessment': return `Complete your assessment for ${app.jobId?.title ?? 'this position'}`
    case 'interview':  return `Interview scheduled for ${app.jobId?.title ?? 'this position'}`
    case 'shortlisted':return "You've been shortlisted — expect an offer soon!"
    case 'hired':      return 'Congratulations! An offer has been extended to you.'
    case 'rejected':   return 'This application was not selected.'
    default:           return 'Check back for updates'
  }
}

function jobInitials(title: string): string {
  return title.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase()
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
  })
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} minute${mins > 1 ? 's' : ''} ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs} hour${hrs > 1 ? 's' : ''} ago`
  const days = Math.floor(hrs / 24)
  return `${days} day${days > 1 ? 's' : ''} ago`
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function Skeleton({ className }: { className?: string }) {
  return <div className={`bg-[#F0EDE8] animate-pulse rounded ${className ?? ''}`} />
}

function StageProgressBar({
  currentIndex,
  rejected,
}: {
  currentIndex: number
  rejected: boolean
}) {
  return (
    <div className="flex items-center w-full mt-5">
      {STAGES.map((stage, idx) => {
        const isCompleted = idx < currentIndex
        const isCurrent   = idx === currentIndex
        return (
          <div key={stage} className="flex items-center flex-1 last:flex-none">
            <div className="flex flex-col items-center">
              <div className="relative flex items-center justify-center">
                {isCurrent && !rejected && (
                  <span className="absolute w-8 h-8 rounded-full bg-[#0F766E]/20 animate-ping" />
                )}
                <div className={[
                  'w-6 h-6 rounded-full relative z-10 flex items-center justify-center text-xs font-bold',
                  isCompleted
                    ? 'bg-[#0F766E] text-white'
                    : isCurrent
                      ? rejected
                        ? 'bg-[#DC2626] text-white'
                        : 'bg-white text-[#0F766E] ring-2 ring-[#0F766E]'
                      : 'bg-[#F5F3EF] text-[#9CA3AF]',
                ].join(' ')}>
                  {isCompleted ? (
                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  ) : isCurrent && !rejected ? (
                    <span className="w-2 h-2 rounded-full bg-[#0F766E] animate-pulse" />
                  ) : isCurrent && rejected ? (
                    '✕'
                  ) : (
                    idx + 1
                  )}
                </div>
              </div>
              <span className={[
                'mt-1.5 text-[10px] font-medium whitespace-nowrap',
                isCompleted
                  ? 'text-[#0F766E]'
                  : isCurrent
                    ? rejected ? 'text-[#DC2626] font-semibold' : 'text-[#1C1C1C] font-semibold'
                    : 'text-[#9CA3AF]',
              ].join(' ')}>
                {stage}
              </span>
            </div>
            {idx < STAGES.length - 1 && (
              <div className="flex-1 h-px mb-4 mx-1">
                <div className={`h-full transition-all duration-300 ${idx < currentIndex ? 'bg-[#0F766E]' : 'bg-[#E8E4DD]'}`} />
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function CandidateDashboard() {
  const [firstName, setFirstName]       = useState('')
  const [applications, setApplications] = useState<ApplicationData[]>([])
  const [assessmentHrefByApp, setAssessmentHrefByApp] = useState<Record<string, string>>({})
  const [interviewHrefByApp, setInterviewHrefByApp] = useState<Record<string, string>>({})
  const [profilePct, setProfilePct]     = useState(40)
  const [loading, setLoading]           = useState(true)

  const loadCandidateData = useCallback(() => {
    Promise.allSettled([
      apiFetch<{ success: boolean; data: ApplicationData[] }>('/api/applications/me'),
      apiFetch<{ success: boolean; data: { pending: Array<{ applicationId: string; assessmentId: string | null }> } }>('/api/assessments/me'),
      apiFetch<{ success: boolean; data: Array<{ _id: string; applicationId?: string; status: string }> }>('/api/interviews?limit=50'),
      apiFetch<{ success: boolean; user: { name?: string; email?: string; headline?: string; skills?: string[]; resumeUrl?: string; bio?: string } }>('/api/auth/me'),
    ]).then(([appsRes, assessRes, ivRes, meRes]) => {
      if (appsRes.status === 'fulfilled') setApplications(appsRes.value.data)
      if (assessRes.status === 'fulfilled') {
        const map: Record<string, string> = {}
        for (const p of assessRes.value.data.pending) {
          if (p.assessmentId) {
            map[p.applicationId] = `/candidate/assessments/${p.assessmentId}?applicationId=${p.applicationId}`
          }
        }
        setAssessmentHrefByApp(map)
      }
      if (ivRes.status === 'fulfilled') {
        const map: Record<string, string> = {}
        for (const iv of ivRes.value.data) {
          if (iv.applicationId && (iv.status === 'scheduled' || iv.status === 'in_progress')) {
            map[String(iv.applicationId)] = `/candidate/interview/${iv._id}`
          }
        }
        setInterviewHrefByApp(map)
      }
      if (meRes.status === 'fulfilled' && meRes.value.user) {
        const usr = meRes.value.user
        const checks = [
          Boolean(usr.name),
          Boolean(usr.email),
          Boolean(usr.headline),
          Boolean(usr.skills && usr.skills.length > 0),
          Boolean(usr.resumeUrl),
          Boolean(usr.bio),
        ]
        setProfilePct(Math.round((checks.filter(Boolean).length / checks.length) * 100))
      }
      setLoading(false)
    })
  }, [])

  useEffect(() => {
    const u = getUser()
    setFirstName(u?.name?.split(' ')[0] ?? 'there')
    loadCandidateData()
  }, [loadCandidateData])

  useAutoRefresh(loadCandidateData)

  const statsItems = [
    { label: 'Applications',         value: applications.length,                                             icon: Briefcase },
    { label: 'Assessments Pending',  value: applications.filter(a => a.stage === 'assessment').length,       icon: FileText  },
    { label: 'Interviews Scheduled', value: applications.filter(a => a.stage === 'interview').length,        icon: Video     },
    { label: 'Offers',               value: applications.filter(a => a.stage === 'hired').length,            icon: Award     },
  ]

  const actionItems = applications.filter(a => a.stage === 'assessment' || a.stage === 'interview')

  return (
    <div className="bg-[#FAF8F5] min-h-full px-6 py-8">

      {/* A. WELCOME */}
      <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}
        className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold text-[#1C1C1C]">Welcome back, {firstName}</h1>
          <p className="text-sm text-[#6B6B6B] mt-1">Track your applications and complete pending tasks.</p>
        </div>
        <Link
          href="/candidate/jobs"
          className="inline-flex items-center gap-2 bg-[#0F766E] hover:bg-[#115E59] text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
        >
          Browse Open Jobs <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
        </Link>
      </motion.div>

      {/* B. ACTION REQUIRED */}
      {!loading && actionItems.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.05 }}
          className="mt-6 bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-4"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-4 h-4 text-[#D97706] mt-0.5 flex-shrink-0" strokeWidth={1.5} />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-[#1C1C1C]">Action Required</p>
              <div className="mt-2 space-y-2">
                {actionItems.map(app => (
                  <div key={app._id} className="flex items-center justify-between gap-4">
                    <p className="text-sm text-[#6B6B6B] truncate">
                      {app.stage === 'assessment' ? (
                        <>Complete assessment for <span className="font-medium">{app.jobId?.title}</span></>
                      ) : (
                        <>Interview scheduled for <span className="font-medium">{app.jobId?.title}</span></>
                      )}
                    </p>
                    <Link
                      href={
                        app.stage === 'assessment'
                          ? (assessmentHrefByApp[app._id] ?? '/candidate/assessments')
                          : (interviewHrefByApp[app._id] ?? '/candidate/interview')
                      }
                      className="flex-shrink-0 text-xs font-medium text-[#0F766E] hover:text-[#115E59] whitespace-nowrap"
                    >
                      {app.stage === 'assessment' ? 'Start Now →' : 'Join Now →'}
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </motion.div>
      )}

      {/* C. STATS */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.1 }}
        className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-4"
      >
        {statsItems.map(stat => {
          const Icon = stat.icon
          return (
            <div key={stat.label} className="bg-white border border-[#E8E4DD] rounded-xl p-4 shadow-sm">
              <div className="flex items-center gap-2 mb-2">
                <Icon className="w-4 h-4 text-[#6B6B6B]" strokeWidth={1.5} />
                <span className="text-xs text-[#6B6B6B]">{stat.label}</span>
              </div>
              {loading
                ? <Skeleton className="h-7 w-10" />
                : <p className="text-2xl font-semibold text-[#1C1C1C]">{stat.value}</p>
              }
            </div>
          )
        })}
      </motion.div>

      {/* D. APPLICATIONS */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.15 }}
        className="mt-8"
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-[#1C1C1C]">My Applications</h2>
        </div>

        {loading ? (
          <div className="space-y-4">
            {[1, 2].map(i => (
              <div key={i} className="bg-white border border-[#E8E4DD] rounded-xl p-6 shadow-sm">
                <div className="flex items-start gap-3">
                  <Skeleton className="w-10 h-10 rounded-full flex-shrink-0" />
                  <div className="flex-1">
                    <Skeleton className="h-5 w-1/2 mb-2" />
                    <Skeleton className="h-4 w-1/3" />
                  </div>
                </div>
                <Skeleton className="h-10 w-full mt-5" />
              </div>
            ))}
          </div>
        ) : applications.length === 0 ? (
          <div className="bg-white border border-[#E8E4DD] rounded-xl p-12 text-center shadow-sm">
            <Briefcase size={32} strokeWidth={1.5} className="text-[#9CA3AF] mx-auto mb-3" />
            <p className="text-sm font-medium text-[#1C1C1C]">No applications yet</p>
            <p className="text-xs text-[#6B6B6B] mt-1">Browse open roles and submit your first application</p>
            <Link
              href="/candidate/jobs"
              className="mt-4 inline-flex items-center gap-1.5 bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-medium px-4 py-2 rounded-lg transition-colors"
            >
              Explore Open Jobs <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {applications.map(app => {
              const stageIdx  = stageToIndex(app.stage)
              const isRejected = app.stage === 'rejected'
              return (
                <div key={app._id} className="bg-white border border-[#E8E4DD] rounded-xl p-6 shadow-sm">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-full bg-[#F0FDFA] flex items-center justify-center text-[#0F766E] font-bold text-sm flex-shrink-0">
                      {jobInitials(app.jobId?.title ?? 'JB')}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm font-semibold text-[#1C1C1C]">{app.jobId?.title ?? 'Position'}</h3>
                      <p className="text-sm text-[#6B6B6B]">{app.jobId?.department ?? ''}</p>
                    </div>
                    <p className="text-xs text-[#6B6B6B] flex-shrink-0">Applied {formatDate(app.createdAt)}</p>
                  </div>

                  <StageProgressBar currentIndex={stageIdx} rejected={isRejected} />

                  <div className={[
                    'mt-4 border rounded-lg px-4 py-3 flex items-center gap-2',
                    isRejected ? 'bg-[#FEF2F2] border-[#FECACA]' : 'bg-[#F0FDFA] border-[#CCFBF1]',
                  ].join(' ')}>
                    <ArrowRight
                      className={`w-4 h-4 flex-shrink-0 ${isRejected ? 'text-[#DC2626]' : 'text-[#0F766E]'}`}
                      strokeWidth={1.5}
                    />
                    <p className={`text-sm ${isRejected ? 'text-[#DC2626]' : 'text-[#0F766E]'}`}>
                      {nextAction(app)}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#6B6B6B]" strokeWidth={1.5} />
                      <span className="text-xs text-[#6B6B6B]">Updated {timeAgo(app.updatedAt)}</span>
                    </div>
                    <Link
                      href={`/candidate/applications/${app._id}`}
                      className="text-sm font-medium text-[#0F766E] hover:text-[#115E59]"
                    >
                      View Details
                    </Link>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </motion.div>

      {/* E. PROFILE COMPLETION */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.2 }}
        className="mt-6"
      >
        <div className="bg-white border border-[#E8E4DD] rounded-xl p-6 shadow-sm flex items-center gap-6">
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-[#1C1C1C]">Complete Your Profile</p>
              <span className="text-xs font-semibold text-[#0F766E]">{profilePct}%</span>
            </div>
            <p className="text-xs text-[#6B6B6B] mt-0.5">Add headline, skills, bio, and resume URL to improve your match score</p>
            <div className="mt-3 bg-[#F5F3EF] rounded-full h-2 overflow-hidden">
              <div className="h-full bg-[#0F766E] rounded-full transition-all duration-500" style={{ width: `${profilePct}%` }} />
            </div>
          </div>
          <Link href="/candidate/profile" className="flex-shrink-0 text-sm font-medium text-[#0F766E] hover:text-[#115E59]">
            {profilePct === 100 ? 'View Profile' : 'Complete Profile'}
          </Link>
        </div>
      </motion.div>

    </div>
  )
}
