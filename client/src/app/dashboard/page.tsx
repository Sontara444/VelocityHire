'use client'

import { useEffect, useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Users, Brain, Video, Star, CheckCircle,
  Plus, Briefcase, Clock, ArrowRight, Activity, X,
} from 'lucide-react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts'
import Link from 'next/link'
import { apiFetch } from '@/lib/api'
import { getUser } from '@/lib/auth'
import { useAutoRefresh } from '@/lib/useAutoRefresh'

// ─── Types ────────────────────────────────────────────────────────────────────

interface Overview {
  totalApplicants: number
  hired: number
  screened: number
  shortlisted: number
  activeJobs: number
  avgTimeToHire: number
  conversionRate: number
}

interface FunnelItem {
  stage: string
  count: number
  rate: number
}

interface CandidateApp {
  _id: string
  candidateId: { _id: string; name: string; email: string }
  jobId: { _id: string; title: string; department: string }
  scores: { overall?: number }
  stage: string
  createdAt: string
  updatedAt: string
}

interface JobItem {
  _id: string
  title: string
  department: string
  applicantCount: number
  status: string
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function initials(name: string): string {
  return name.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase()
}

const AVATAR_COLORS = [
  'bg-[#0F766E]', 'bg-[#16A34A]', 'bg-[#D97706]', 'bg-[#7C3AED]', 'bg-[#0369A1]',
]

function avatarColor(name: string): string {
  return AVATAR_COLORS[name.charCodeAt(0) % AVATAR_COLORS.length]
}

function stageStyle(stage: string): string {
  switch (stage) {
    case 'hired':      return 'bg-[#F0FDF4] text-[#16A34A]'
    case 'interview':  return 'bg-[#EFF6FF] text-[#1D4ED8]'
    case 'shortlisted':return 'bg-[#FFFBEB] text-[#D97706]'
    case 'rejected':   return 'bg-[#FEF2F2] text-[#DC2626]'
    default:           return 'bg-[#F5F3EF] text-[#6B6B6B]'
  }
}

function jobStatusStyle(status: string): string {
  switch (status) {
    case 'active': return 'bg-[#F0FDF4] text-[#16A34A]'
    case 'paused': return 'bg-[#FFFBEB] text-[#D97706]'
    case 'closed': return 'bg-[#FEF2F2] text-[#DC2626]'
    default:       return 'bg-[#F5F3EF] text-[#6B6B6B]'
  }
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs} hr${hrs > 1 ? 's' : ''} ago`
  const days = Math.floor(hrs / 24)
  return `${days} day${days > 1 ? 's' : ''} ago`
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function Skeleton({ className }: { className?: string }) {
  return <div className={`bg-[#F0EDE8] animate-pulse rounded ${className ?? ''}`} />
}

function CustomTooltip({ active, payload, label }: { active?: boolean; payload?: { value: number }[]; label?: string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-white border border-[#E8E4DD] rounded-lg shadow-sm p-3">
      <p className="text-xs text-[#6B6B6B] mb-0.5">{label}</p>
      <p className="text-sm font-semibold text-[#1C1C1C]">{payload[0].value.toLocaleString()} candidates</p>
    </div>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const [firstName, setFirstName]         = useState('')
  const [greeting, setGreeting]           = useState('Welcome back')
  const [today, setToday]                 = useState('')
  const [overview, setOverview]           = useState<Overview | null>(null)
  const [funnel, setFunnel]               = useState<FunnelItem[]>([])
  const [topCandidates, setTopCandidates] = useState<CandidateApp[]>([])
  const [recentActivity, setRecentActivity] = useState<CandidateApp[]>([])
  const [jobs, setJobs]                   = useState<JobItem[]>([])
  const [loading, setLoading]             = useState(true)
  const [screenOpen, setScreenOpen]       = useState(false)
  const [screening, setScreening]         = useState(false)
  const [screenJobId, setScreenJobId]     = useState('all')
  const [screenResults, setScreenResults] = useState<Array<{
    applicationId: string
    candidateName: string
    jobTitle: string
    score: number
    recommendation: string
  }> | null>(null)
  const [screenError, setScreenError]     = useState('')

  const loadDashboard = useCallback(async () => {
    const [ov, fn, cands, activity, jbs] = await Promise.allSettled([
      apiFetch<{ success: boolean; data: Overview }>('/api/analytics/overview'),
      apiFetch<{ success: boolean; data: FunnelItem[] }>('/api/analytics/funnel'),
      apiFetch<{ success: boolean; data: CandidateApp[] }>('/api/candidates?limit=5&sort=-scores.overall'),
      apiFetch<{ success: boolean; data: CandidateApp[] }>('/api/candidates?limit=5&sort=-createdAt'),
      apiFetch<{ success: boolean; data: JobItem[] }>('/api/jobs?status=active&limit=5'),
    ])
    if (ov.status       === 'fulfilled') setOverview(ov.value.data)
    if (fn.status       === 'fulfilled') {
      setFunnel(
        fn.value.data
          .filter(f => f.stage !== 'rejected')
          .map(f => ({ ...f, stage: cap(f.stage) }))
      )
    }
    if (cands.status    === 'fulfilled') setTopCandidates(cands.value.data)
    if (activity.status === 'fulfilled') setRecentActivity(activity.value.data)
    if (jbs.status      === 'fulfilled') setJobs(jbs.value.data)
    setLoading(false)
  }, [])

  useEffect(() => {
    const u = getUser()
    setFirstName(u?.name?.split(' ')[0] ?? 'there')
    const now = new Date()
    const hour = now.getHours()
    setGreeting(hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening')
    setToday(now.toLocaleDateString('en-US', {
      weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
    }))
    loadDashboard()
  }, [loadDashboard])

  useAutoRefresh(loadDashboard)

  const handleRunAiScreen = async () => {
    setScreening(true)
    setScreenError('')
    try {
      const res = await apiFetch<{
        success: boolean
        data: { screenedCount: number; results: NonNullable<typeof screenResults> }
      }>('/api/candidates/ai-screen', {
        method: 'POST',
        body: JSON.stringify(screenJobId === 'all' ? {} : { jobId: screenJobId }),
      })
      setScreenResults(res.data.results)
      await loadDashboard()
    } catch (e) {
      setScreenError(e instanceof Error ? e.message : 'Failed to run AI screening')
    } finally {
      setScreening(false)
    }
  }

  const interviewCount = funnel.find(f => f.stage === 'Interview')?.count ?? 0

  const statsItems = [
    { label: 'Total Applicants', value: overview?.totalApplicants ?? 0, icon: Users,       iconColor: 'text-[#6B6B6B]'  },
    { label: 'AI Screened',      value: overview?.screened        ?? 0, icon: Brain,       iconColor: 'text-[#0F766E]'  },
    { label: 'Interviews',       value: interviewCount,                 icon: Video,       iconColor: 'text-[#0F766E]'  },
    { label: 'Shortlisted',      value: overview?.shortlisted     ?? 0, icon: Star,        iconColor: 'text-[#D97706]'  },
    { label: 'Hired',            value: overview?.hired           ?? 0, icon: CheckCircle, iconColor: 'text-[#16A34A]'  },
  ]

  const total      = overview?.totalApplicants ?? 0
  const screenedN  = funnel
    .filter(f => ['Screened', 'Assessment', 'Interview', 'Shortlisted', 'Hired'].includes(f.stage))
    .reduce((sum, f) => sum + f.count, 0)
  const hiredN     = overview?.hired ?? 0
  const screenRate = total > 0 ? ((screenedN / total) * 100).toFixed(1) : '0.0'
  const hireRate   = total > 0 ? ((hiredN    / total) * 100).toFixed(1) : '0.0'

  return (
    <div className="p-8 bg-[#FAF8F5] min-h-full">

      {/* A. HEADER */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="flex items-start justify-between gap-4 flex-wrap"
      >
        <div>
          <h1 className="text-2xl font-semibold text-[#1C1C1C] tracking-tight">
            {greeting}, {firstName}
          </h1>
          <p className="text-sm text-[#6B6B6B] mt-0.5">{today}</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <Link
            href="/dashboard/jobs"
            className="flex items-center gap-2 bg-[#0F766E] text-white hover:bg-[#115E59] rounded-lg px-4 py-2 text-sm font-medium transition-colors duration-150"
          >
            <Plus size={16} strokeWidth={1.5} />
            Post New Job
          </Link>
          <button
            onClick={() => { setScreenResults(null); setScreenError(''); setScreenOpen(true) }}
            className="flex items-center gap-2 bg-white border border-[#E8E4DD] text-[#1C1C1C] hover:bg-[#F5F3EF] rounded-lg px-4 py-2 text-sm font-medium transition-colors duration-150 cursor-pointer"
          >
            <Brain size={16} strokeWidth={1.5} className="text-[#0F766E]" />
            Run AI Screen
          </button>
        </div>
      </motion.div>

      {/* B. STATS */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mt-6">
        {statsItems.map((stat, i) => {
          const Icon = stat.icon
          return (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: i * 0.05 }}
              className="bg-white rounded-xl border border-[#E8E4DD] shadow-sm p-5"
            >
              <div className="w-8 h-8 bg-[#F5F3EF] rounded-lg flex items-center justify-center mb-3">
                <Icon size={16} strokeWidth={1.5} className={stat.iconColor} />
              </div>
              {loading
                ? <Skeleton className="h-7 w-16 mb-1" />
                : <p className="text-2xl font-semibold text-[#1C1C1C] tabular-nums mb-0.5">{stat.value.toLocaleString()}</p>
              }
              <p className="text-xs font-medium text-[#6B6B6B] uppercase tracking-wide">{stat.label}</p>
            </motion.div>
          )
        })}
      </div>

      {/* C. FUNNEL + ACTIVITY */}
      <div className="mt-6 grid grid-cols-5 gap-6">

        {/* Funnel */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.25 }}
          className="col-span-5 lg:col-span-3 bg-white rounded-xl border border-[#E8E4DD] shadow-sm p-6"
        >
          <div className="mb-5">
            <h2 className="text-base font-semibold text-[#1C1C1C]">Hiring Funnel</h2>
            <p className="text-sm text-[#6B6B6B] mt-0.5">Candidate pipeline overview</p>
          </div>
          {loading ? (
            <Skeleton className="h-64 w-full" />
          ) : funnel.every(f => f.count === 0) ? (
            <div className="h-64 flex flex-col items-center justify-center text-center">
              <p className="text-sm text-[#6B6B6B]">No pipeline data yet</p>
              <p className="text-xs text-[#9CA3AF] mt-1">Post a job to start receiving applications</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={256}>
              <BarChart data={funnel} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
                <CartesianGrid stroke="#F5F3EF" strokeDasharray="0" vertical={false} />
                <XAxis dataKey="stage" tick={{ fill: '#6B6B6B', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#6B6B6B', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip content={<CustomTooltip />} cursor={{ fill: '#F5F3EF', radius: 4 }} />
                <Bar dataKey="count" fill="#0F766E" radius={[4, 4, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          )}
          <div className="flex items-center gap-6 mt-4 pt-4 border-t border-[#F5F3EF] flex-wrap">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-[#0F766E]" />
              <span className="text-xs text-[#6B6B6B]">Screen Rate</span>
              <span className="text-xs font-semibold text-[#1C1C1C]">{screenRate}%</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-[#16A34A]" />
              <span className="text-xs text-[#6B6B6B]">Hire Rate</span>
              <span className="text-xs font-semibold text-[#1C1C1C]">{hireRate}%</span>
            </div>
            {hiredN > 0 && (
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-[#D97706]" />
                <span className="text-xs text-[#6B6B6B]">Avg. Time to Hire</span>
                <span className="text-xs font-semibold text-[#1C1C1C]">
                  {overview?.avgTimeToHire ? `${overview.avgTimeToHire}d` : '< 1d'}
                </span>
              </div>
            )}
          </div>
        </motion.div>

        {/* Recent Activity */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.3 }}
          className="col-span-5 lg:col-span-2 bg-white rounded-xl border border-[#E8E4DD] shadow-sm p-6 flex flex-col"
        >
          <div className="flex items-start justify-between mb-5">
            <div>
              <h2 className="text-base font-semibold text-[#1C1C1C]">Recent Activity</h2>
              <p className="text-sm text-[#6B6B6B] mt-0.5">Latest applications</p>
            </div>
            <div className="w-8 h-8 bg-[#F5F3EF] rounded-lg flex items-center justify-center flex-shrink-0">
              <Clock size={16} strokeWidth={1.5} className="text-[#6B6B6B]" />
            </div>
          </div>
          <div className="flex-1 space-y-4">
            {loading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-start gap-3">
                  <Skeleton className="w-7 h-7 rounded-full flex-shrink-0" />
                  <div className="flex-1">
                    <Skeleton className="h-4 w-full mb-1" />
                    <Skeleton className="h-3 w-16" />
                  </div>
                </div>
              ))
            ) : recentActivity.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
                <Activity size={24} strokeWidth={1.5} className="text-[#9CA3AF] mb-2" />
                <p className="text-sm text-[#6B6B6B]">No activity yet</p>
              </div>
            ) : (
              recentActivity.map(app => (
                <div key={app._id} className="flex items-start gap-3">
                  <div className="w-7 h-7 rounded-full bg-[#F0FDFA] flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Users size={14} strokeWidth={1.5} className="text-[#0F766E]" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-[#1C1C1C] leading-snug">
                      <span className="font-medium">{app.candidateId?.name ?? 'Someone'}</span>
                      {' applied for '}
                      <span className="font-medium">{app.jobId?.title ?? 'a position'}</span>
                    </p>
                    <p className="text-xs text-[#6B6B6B] mt-0.5">{timeAgo(app.createdAt)}</p>
                  </div>
                </div>
              ))
            )}
          </div>
          <div className="mt-5 pt-4 border-t border-[#F5F3EF]">
            <Link href="/dashboard/candidates" className="flex items-center gap-1.5 text-sm text-[#0F766E] hover:text-[#115E59] font-medium group">
              View all candidates
              <ArrowRight size={14} strokeWidth={1.5} className="group-hover:translate-x-0.5 transition-transform duration-150" />
            </Link>
          </div>
        </motion.div>

      </div>

      {/* D. TOP CANDIDATES + ACTIVE JOBS */}
      <div className="mt-6 grid grid-cols-2 gap-6">

        {/* Top Candidates */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.4 }}
          className="col-span-2 lg:col-span-1 bg-white rounded-xl border border-[#E8E4DD] shadow-sm p-6"
        >
          <div className="flex items-start justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#1C1C1C]">Top Candidates</h2>
              <p className="text-sm text-[#6B6B6B] mt-0.5">Sorted by AI score</p>
            </div>
            <div className="w-8 h-8 bg-[#F5F3EF] rounded-lg flex items-center justify-center flex-shrink-0">
              <Star size={16} strokeWidth={1.5} className="text-[#D97706]" />
            </div>
          </div>
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 py-2">
                  <Skeleton className="w-8 h-8 rounded-full flex-shrink-0" />
                  <div className="flex-1"><Skeleton className="h-4 w-3/4 mb-1" /><Skeleton className="h-3 w-1/2" /></div>
                  <Skeleton className="h-5 w-8 rounded-full" />
                </div>
              ))}
            </div>
          ) : topCandidates.length === 0 ? (
            <div className="py-8 flex flex-col items-center text-center">
              <Star size={24} strokeWidth={1.5} className="text-[#9CA3AF] mb-2" />
              <p className="text-sm text-[#6B6B6B]">No candidates yet</p>
            </div>
          ) : (
            <div>
              {topCandidates.map((app, idx) => {
                const name  = app.candidateId?.name ?? 'Unknown'
                const score = app.scores?.overall
                return (
                  <Link
                    key={app._id}
                    href={`/dashboard/candidates/${app._id}`}
                    className={[
                      'flex items-center gap-3 py-3 hover:bg-[#FAF8F5] -mx-2 px-2 rounded-lg transition-colors duration-150',
                      idx < topCandidates.length - 1 ? 'border-b border-[#F5F3EF]' : '',
                    ].join(' ')}
                  >
                    <div className={`w-8 h-8 rounded-full ${avatarColor(name)} flex items-center justify-center text-white text-xs font-semibold flex-shrink-0`}>
                      {initials(name)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-[#1C1C1C] truncate">{name}</p>
                      <p className="text-xs text-[#6B6B6B] truncate">{app.jobId?.title ?? '—'}</p>
                    </div>
                    {score != null && (
                      <span className="rounded-full px-2 py-0.5 text-xs font-medium bg-[#F0FDFA] text-[#0F766E] flex-shrink-0 tabular-nums">
                        {Math.round(score)}
                      </span>
                    )}
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium flex-shrink-0 ${stageStyle(app.stage)}`}>
                      {cap(app.stage)}
                    </span>
                  </Link>
                )
              })}
            </div>
          )}
          <div className="mt-4 pt-4 border-t border-[#F5F3EF]">
            <Link href="/dashboard/candidates" className="flex items-center gap-1.5 text-sm text-[#0F766E] hover:text-[#115E59] font-medium group">
              View all candidates
              <ArrowRight size={14} strokeWidth={1.5} className="group-hover:translate-x-0.5 transition-transform duration-150" />
            </Link>
          </div>
        </motion.div>

        {/* Active Jobs */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.45 }}
          className="col-span-2 lg:col-span-1 bg-white rounded-xl border border-[#E8E4DD] shadow-sm p-6"
        >
          <div className="flex items-start justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#1C1C1C]">Active Jobs</h2>
              <p className="text-sm text-[#6B6B6B] mt-0.5">Open positions</p>
            </div>
            <div className="w-8 h-8 bg-[#F5F3EF] rounded-lg flex items-center justify-center flex-shrink-0">
              <Briefcase size={16} strokeWidth={1.5} className="text-[#6B6B6B]" />
            </div>
          </div>
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 py-2">
                  <div className="flex-1"><Skeleton className="h-4 w-3/4 mb-1" /><Skeleton className="h-3 w-1/2" /></div>
                  <Skeleton className="h-5 w-12 rounded-full" />
                </div>
              ))}
            </div>
          ) : jobs.length === 0 ? (
            <div className="py-8 flex flex-col items-center text-center">
              <Briefcase size={24} strokeWidth={1.5} className="text-[#9CA3AF] mb-2" />
              <p className="text-sm text-[#6B6B6B]">No active jobs</p>
              <Link href="/dashboard/jobs" className="text-xs text-[#0F766E] font-medium mt-1 hover:underline">
                Post your first job
              </Link>
            </div>
          ) : (
            <div>
              {jobs.map((job, idx) => (
                <div
                  key={job._id}
                  className={[
                    'flex items-center justify-between gap-3 py-3 hover:bg-[#FAF8F5] -mx-2 px-2 rounded-lg transition-colors duration-150',
                    idx < jobs.length - 1 ? 'border-b border-[#F5F3EF]' : '',
                  ].join(' ')}
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-[#1C1C1C] truncate">{job.title}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-xs text-[#6B6B6B] bg-[#F5F3EF] rounded-md px-1.5 py-0.5">{job.department}</span>
                      <span className="text-xs text-[#6B6B6B]">{job.applicantCount} applicants</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${jobStatusStyle(job.status)}`}>
                      {cap(job.status)}
                    </span>
                    <Link href={`/dashboard/jobs/${job._id}`} className="text-xs font-medium text-[#0F766E] hover:text-[#115E59]">
                      View
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="mt-4 pt-4 border-t border-[#F5F3EF]">
            <Link href="/dashboard/jobs" className="flex items-center gap-1.5 text-sm text-[#0F766E] hover:text-[#115E59] font-medium group">
              Manage jobs
              <ArrowRight size={14} strokeWidth={1.5} className="group-hover:translate-x-0.5 transition-transform duration-150" />
            </Link>
          </div>
        </motion.div>

      </div>

      {/* Run AI Screen Modal */}
      <AnimatePresence>
        {screenOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/20 z-50 flex items-center justify-center p-4"
            onClick={e => e.target === e.currentTarget && setScreenOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              className="bg-white rounded-2xl border border-[#E8E4DD] shadow-xl max-w-md w-full p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Brain size={18} className="text-[#0F766E]" />
                  <h2 className="text-base font-semibold text-[#1C1C1C]">Run AI Resume Screening</h2>
                </div>
                <button onClick={() => setScreenOpen(false)} className="p-1.5 hover:bg-[#F5F3EF] rounded-lg cursor-pointer">
                  <X size={16} />
                </button>
              </div>
              <p className="text-xs text-[#6B6B6B]">
                Automatically score unscreened applicants in the <strong className="text-[#1C1C1C]">applied</strong> stage and advance them to <strong className="text-[#1C1C1C]">screened</strong>.
              </p>
              <div>
                <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Job Scope</label>
                <select
                  value={screenJobId}
                  onChange={e => setScreenJobId(e.target.value)}
                  className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm bg-white"
                >
                  <option value="all">All Active Jobs</option>
                  {jobs.map(j => (
                    <option key={j._id} value={j._id}>{j.title}</option>
                  ))}
                </select>
              </div>

              {screenError && (
                <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">{screenError}</p>
              )}

              {screenResults !== null && (
                <div className="bg-[#FAF8F5] border border-[#E8E4DD] rounded-xl p-3 max-h-48 overflow-y-auto space-y-2">
                  {screenResults.length === 0 ? (
                    <p className="text-xs text-[#6B6B6B] text-center py-2">No unscreened applicants in the applied stage.</p>
                  ) : screenResults.map(r => (
                    <Link
                      key={r.applicationId}
                      href={`/dashboard/candidates/${r.applicationId}`}
                      onClick={() => setScreenOpen(false)}
                      className="flex items-center justify-between text-xs bg-white border border-[#E8E4DD] rounded-lg px-3 py-2 hover:border-[#0F766E]/40"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[#1C1C1C] truncate">{r.candidateName}</p>
                        <p className="text-[11px] text-[#6B6B6B] truncate">{r.jobTitle} · {r.recommendation}</p>
                      </div>
                      <span className="font-semibold text-[#0F766E] ml-2 flex-shrink-0">{r.score}/100</span>
                    </Link>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button onClick={() => setScreenOpen(false)} className="px-4 py-2 border border-[#E8E4DD] rounded-lg text-xs font-medium text-[#6B6B6B] cursor-pointer">
                  Close
                </button>
                <button
                  onClick={handleRunAiScreen}
                  disabled={screening}
                  className="px-4 py-2 bg-[#0F766E] hover:bg-[#115E59] text-white rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  {screening ? 'Screening…' : 'Start AI Screening'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
