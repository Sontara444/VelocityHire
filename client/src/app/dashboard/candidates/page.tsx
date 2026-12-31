'use client'

import { useState, useEffect, useCallback, Suspense } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Search, Filter, LayoutGrid, List, Clock, MapPin,
  MoreHorizontal, Users, ArrowRight, X,
} from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { apiFetch } from '@/lib/api'
import { useAutoRefresh } from '@/lib/useAutoRefresh'
import { formatPrefDate } from '@/lib/preferences'

// ─── Types ─────────────────────────────────────────────────────────────────────

interface CandidateJob {
  _id: string
  title: string
  department: string
  location: string
}

interface ApiApplication {
  _id: string
  candidateId: { _id: string; name: string; email: string } | null
  jobId: CandidateJob | null
  stage: string
  assessmentStatus?: 'not_started' | 'in_progress' | 'completed' | null
  scores: { overall?: number; assessment?: number }
  createdAt: string
}

const ASSESSMENT_STATUS_META: Record<
  'not_started' | 'in_progress' | 'completed',
  { label: string; color: string; bg: string }
> = {
  not_started: { label: 'Not Started', color: '#D97706', bg: '#FFFBEB' },
  in_progress: { label: 'In Progress', color: '#2563EB', bg: '#EFF6FF' },
  completed:   { label: 'Completed',   color: '#16A34A', bg: '#F0FDF4' },
}

interface FunnelItem { stage: string; count: number; rate: number }

interface AssessmentOption {
  _id: string
  title: string
  jobId: { _id: string; title: string } | string | null
  isActive: boolean
}

// ─── Static config ─────────────────────────────────────────────────────────────

const STAGES = [
  { id: 'applied',     label: 'Applied',     color: '#6B6B6B', bg: '#F5F3EF' },
  { id: 'screened',    label: 'Screened',    color: '#2563EB', bg: '#EFF6FF' },
  { id: 'assessment',  label: 'Assessment',  color: '#D97706', bg: '#FFFBEB' },
  { id: 'interview',   label: 'Interview',   color: '#7C3AED', bg: '#F5F3FF' },
  { id: 'shortlisted', label: 'Shortlisted', color: '#0F766E', bg: '#F0FDFA' },
  { id: 'hired',       label: 'Hired',       color: '#16A34A', bg: '#F0FDF4' },
]

const ALL_STAGE_OPTIONS = [...STAGES, { id: 'rejected', label: 'Rejected', color: '#DC2626', bg: '#FEF2F2' }]

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getScoreStyle(s: number) {
  if (s >= 80) return 'text-[#16A34A] bg-[#F0FDF4] border border-[#BBF7D0]'
  if (s >= 60) return 'text-[#D97706] bg-[#FFFBEB] border border-[#FDE68A]'
  return 'text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA]'
}

function getScoreTxt(s: number) {
  if (s >= 80) return 'text-[#16A34A]'
  if (s >= 60) return 'text-[#D97706]'
  return 'text-[#DC2626]'
}

const PALETTE = ['#0F766E','#2563EB','#7C3AED','#D97706','#DC2626','#0369A1','#059669','#B45309','#1D4ED8','#6D28D9']
function avatarColor(name: string): string {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) & 0xffffffff
  return PALETTE[Math.abs(h) % PALETTE.length]
}

function initials(name: string): string {
  return name.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase()
}

function fmtDate(d: string): string {
  return formatPrefDate(d, undefined, true)
}

function getStageConfig(id: string) {
  return ALL_STAGE_OPTIONS.find(s => s.id === id) ?? STAGES[0]
}

// ─── Sub-components ────────────────────────────────────────────────────────────

function Skeleton({ className }: { className?: string }) {
  return <div className={`bg-[#F0EDE8] animate-pulse rounded ${className ?? ''}`} />
}

function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' }) {
  const sz = size === 'sm' ? 'w-8 h-8 text-xs' : 'w-9 h-9 text-xs'
  return (
    <div className={`${sz} rounded-full flex items-center justify-center text-white font-semibold flex-shrink-0`}
      style={{ backgroundColor: avatarColor(name) }}>
      {initials(name)}
    </div>
  )
}

function KanbanCard({ app }: { app: ApiApplication }) {
  const name = app.candidateId?.name ?? 'Unknown'
  const role = app.jobId?.title ?? '—'
  const score = app.scores?.overall ?? 0
  return (
    <Link href={`/dashboard/candidates/${app._id}`}>
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white border border-[#E8E4DD] rounded-xl p-4 mb-2.5 hover:shadow-[0_2px_8px_0_rgba(0,0,0,0.06)] transition-shadow cursor-pointer"
      >
        <div className="flex items-center gap-2.5 mb-2">
          <Avatar name={name} />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-[#1C1C1C] truncate">{name}</p>
          </div>
          {score > 0 && (
            <span className={`text-xs font-mono font-semibold px-2 py-0.5 rounded-md flex-shrink-0 ${getScoreStyle(score)}`}>
              {score}
            </span>
          )}
        </div>
        <p className="text-xs text-[#6B6B6B] truncate mb-2.5">{role}</p>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1 text-[#9CA3AF] text-[10px]">
            <Clock className="w-3 h-3" strokeWidth={1.5} />
            {fmtDate(app.createdAt)}
          </span>
          {app.jobId?.location && (
            <span className="flex items-center gap-1 text-[#9CA3AF] text-[10px]">
              <MapPin className="w-3 h-3" strokeWidth={1.5} />
              {app.jobId.location}
            </span>
          )}
        </div>
        {app.assessmentStatus && (
          <div className="mt-2">
            <span
              className="inline-block text-[10px] font-medium px-2 py-0.5 rounded-full"
              style={{
                color: ASSESSMENT_STATUS_META[app.assessmentStatus].color,
                backgroundColor: ASSESSMENT_STATUS_META[app.assessmentStatus].bg,
              }}
            >
              Assessment: {ASSESSMENT_STATUS_META[app.assessmentStatus].label}
            </span>
          </div>
        )}
      </motion.div>
    </Link>
  )
}

function KanbanColumn({ label, color, count, apps }: {
  stageId: string; label: string; color: string; count: number; apps: ApiApplication[]
}) {
  return (
    <div className="min-w-[260px] flex-shrink-0">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: color }} />
          <span className="text-sm font-medium text-[#1C1C1C]">{label}</span>
        </div>
        <span className="bg-[#F5F3EF] text-[#6B6B6B] text-xs font-medium rounded-full px-2 py-0.5">{count}</span>
      </div>
      <div>
        {apps.map(app => <KanbanCard key={app._id} app={app} />)}
        {apps.length === 0 && (
          <div className="border-2 border-dashed border-[#E8E4DD] rounded-xl py-8 flex flex-col items-center justify-center gap-1.5">
            <Users className="w-4 h-4 text-[#9CA3AF]" strokeWidth={1.5} />
            <span className="text-xs text-[#9CA3AF]">No candidates</span>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Main Content ─────────────────────────────────────────────────────────────

function CandidatesContent() {
  const searchParams = useSearchParams()
  const initialJob = searchParams.get('job') ?? 'all'
  const initialQ = searchParams.get('q') ?? ''

  const [view, setView] = useState<'kanban' | 'list'>('kanban')
  const [search, setSearch] = useState(initialQ)
  const [stageFilter, setStageFilter] = useState('all')
  const [jobFilter, setJobFilter] = useState(initialJob)
  const [minScoreFilter, setMinScoreFilter] = useState('')
  const [filterOpen, setFilterOpen] = useState(false)
  const [activeRowMenu, setActiveRowMenu] = useState<string | null>(null)
  const [candidates, setCandidates] = useState<ApiApplication[]>([])
  const [jobsList, setJobsList] = useState<CandidateJob[]>([])
  const [assessmentsList, setAssessmentsList] = useState<AssessmentOption[]>([])
  const [stageCounts, setStageCounts] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [limit, setLimit] = useState(50)

  // Action modals
  const [stageTarget, setStageTarget] = useState<ApiApplication | null>(null)
  const [selectedStage, setSelectedStage] = useState('screened')
  const [interviewTarget, setInterviewTarget] = useState<ApiApplication | null>(null)
  const [ivType, setIvType] = useState<'ai' | 'human' | 'panel'>('ai')
  const [ivDate, setIvDate] = useState('')
  const [ivTime, setIvTime] = useState('10:00')
  const [assessTarget, setAssessTarget] = useState<ApiApplication | null>(null)
  const [selectedAssessId, setSelectedAssessId] = useState('')
  const [actionBusy, setActionBusy] = useState(false)
  const [actionNotice, setActionNotice] = useState('')
  const [devAssessUrl, setDevAssessUrl] = useState('')

  useEffect(() => {
    setJobFilter(searchParams.get('job') ?? 'all')
    setSearch(searchParams.get('q') ?? '')
  }, [searchParams])

  const loadData = useCallback(async (fetchLimit = limit) => {
    const [appsRes, funnelRes, jobsRes, assessRes] = await Promise.allSettled([
      apiFetch<{ success: boolean; data: ApiApplication[] }>(`/api/candidates?limit=${fetchLimit}`),
      apiFetch<{ success: boolean; data: FunnelItem[] }>('/api/analytics/funnel'),
      apiFetch<{ success: boolean; data: CandidateJob[] }>('/api/jobs?limit=50'),
      apiFetch<{ success: boolean; data: AssessmentOption[] }>('/api/assessments?limit=50'),
    ])
    if (appsRes.status === 'fulfilled') setCandidates(appsRes.value.data)
    if (funnelRes.status === 'fulfilled') {
      const m: Record<string, number> = {}
      funnelRes.value.data.forEach(f => { m[f.stage] = f.count })
      setStageCounts(m)
    }
    if (jobsRes.status === 'fulfilled') setJobsList(jobsRes.value.data)
    if (assessRes.status === 'fulfilled') {
      const active = assessRes.value.data.filter(a => a.isActive)
      setAssessmentsList(active)
      if (active[0]) setSelectedAssessId(active[0]._id)
    }
    setLoading(false)
  }, [limit])

  useEffect(() => {
    loadData()
  }, [loadData])

  useAutoRefresh(loadData)

  useEffect(() => {
    if (!activeRowMenu) return
    const handleOutside = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('[data-action-menu]')) {
        setActiveRowMenu(null)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [activeRowMenu])

  const handleStageUpdate = async (appId: string, nextStage: string) => {
    setActionBusy(true)
    setActiveRowMenu(null)
    try {
      await apiFetch(`/api/candidates/${appId}/stage`, {
        method: 'PATCH',
        body: JSON.stringify({ stage: nextStage }),
      })
      setStageTarget(null)
      setActionNotice(`Stage updated to ${nextStage}`)
      await loadData()
    } catch (e) {
      setActionNotice(e instanceof Error ? e.message : 'Failed to update stage')
    } finally {
      setActionBusy(false)
    }
  }

  const handleScheduleInterview = async () => {
    if (!interviewTarget || !interviewTarget.candidateId || !interviewTarget.jobId) return
    setActionBusy(true)
    try {
      const scheduledAt = ivDate
        ? new Date(`${ivDate}T${ivTime || '10:00'}:00`).toISOString()
        : undefined
      await apiFetch('/api/interviews', {
        method: 'POST',
        body: JSON.stringify({
          applicationId: interviewTarget._id,
          candidateId: interviewTarget.candidateId._id,
          jobId: interviewTarget.jobId._id,
          type: ivType,
          scheduledAt,
        }),
      })
      setInterviewTarget(null)
      setActionNotice('Interview scheduled')
      await loadData()
    } catch (e) {
      setActionNotice(e instanceof Error ? e.message : 'Failed to schedule interview')
    } finally {
      setActionBusy(false)
    }
  }

  const handleSendAssessment = async () => {
    if (!assessTarget || !selectedAssessId) return
    setActionBusy(true)
    setDevAssessUrl('')
    try {
      const res = await apiFetch<{
        success: boolean
        data?: { emailSent?: boolean; alreadyInvited?: boolean; devAssessmentUrl?: string }
      }>(`/api/assessments/${selectedAssessId}/assign`, {
        method: 'POST',
        body: JSON.stringify({ applicationId: assessTarget._id }),
      })
      setAssessTarget(null)
      if (res.data?.alreadyInvited) {
        setActionNotice('Assessment invitation was already emailed to this candidate')
      } else if (res.data?.emailSent) {
        setActionNotice('Assessment assigned and invite email sent to candidate')
      } else {
        setActionNotice('Assessment assigned')
        if (res.data?.devAssessmentUrl) setDevAssessUrl(res.data.devAssessmentUrl)
      }
      await loadData()
    } catch (e) {
      setActionNotice(e instanceof Error ? e.message : 'Failed to assign assessment')
    } finally {
      setActionBusy(false)
    }
  }

  const filtered = candidates.filter(app => {
    const q = search.toLowerCase()
    const matchesQ =
      (app.candidateId?.name?.toLowerCase() ?? '').includes(q) ||
      (app.candidateId?.email?.toLowerCase() ?? '').includes(q) ||
      (app.jobId?.title?.toLowerCase() ?? '').includes(q)
    const matchesStage = stageFilter === 'all' || app.stage === stageFilter
    const matchesJob = jobFilter === 'all' || app.jobId?._id === jobFilter
    const minScore = minScoreFilter ? Number(minScoreFilter) : 0
    const matchesScore = minScore <= 0 || (app.scores?.overall ?? 0) >= minScore
    return matchesQ && matchesStage && matchesJob && matchesScore
  })

  const byStage = STAGES.reduce((acc, s) => {
    acc[s.id] = filtered.filter(a => a.stage === s.id)
    return acc
  }, {} as Record<string, ApiApplication[]>)

  const hasActiveFilters = stageFilter !== 'all' || jobFilter !== 'all' || minScoreFilter !== '' || search !== ''

  return (
    <div className="bg-[#FAF8F5] min-h-full p-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#1C1C1C] tracking-tight">Candidate Pipeline</h1>
          <p className="text-[#6B6B6B] text-sm mt-1">Manage and track candidates across all hiring stages</p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9CA3AF]" strokeWidth={1.5} />
            <input
              type="text"
              placeholder="Search candidates..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="bg-white border border-[#E8E4DD] rounded-lg pl-9 pr-4 py-2 text-sm text-[#1C1C1C] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] transition-colors w-52"
            />
          </div>
          <button
            onClick={() => setFilterOpen(p => !p)}
            className={`flex items-center gap-1.5 border rounded-lg px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
              filterOpen || hasActiveFilters
                ? 'bg-[#F0FDFA] border-[#0F766E]/40 text-[#0F766E]'
                : 'bg-white border-[#E8E4DD] text-[#6B6B6B] hover:text-[#1C1C1C]'
            }`}
          >
            <Filter className="w-4 h-4" strokeWidth={1.5} />Filter
          </button>
          <div className="bg-white border border-[#E8E4DD] rounded-lg p-0.5 flex">
            {(['kanban', 'list'] as const).map(v => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors cursor-pointer ${
                  view === v ? 'bg-[#F0FDFA] text-[#0F766E]' : 'text-[#6B6B6B] hover:text-[#1C1C1C]'
                }`}
              >
                {v === 'kanban' ? <LayoutGrid className="w-4 h-4" strokeWidth={1.5} /> : <List className="w-4 h-4" strokeWidth={1.5} />}
                {v.charAt(0).toUpperCase() + v.slice(1)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Filter Panel */}
      {filterOpen && (
        <div className="bg-white border border-[#E8E4DD] rounded-xl p-4 mb-4 flex flex-wrap items-end gap-3 shadow-sm">
          <div>
            <label className="block text-[11px] font-medium text-[#6B6B6B] mb-1">Job Role</label>
            <select value={jobFilter} onChange={e => setJobFilter(e.target.value)}
              className="border border-[#E8E4DD] rounded-lg px-3 py-1.5 text-xs bg-white">
              <option value="all">All Jobs</option>
              {jobsList.map(j => <option key={j._id} value={j._id}>{j.title}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#6B6B6B] mb-1">Stage</label>
            <select value={stageFilter} onChange={e => setStageFilter(e.target.value)}
              className="border border-[#E8E4DD] rounded-lg px-3 py-1.5 text-xs bg-white">
              <option value="all">All Stages</option>
              {ALL_STAGE_OPTIONS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#6B6B6B] mb-1">Min AI Score</label>
            <input type="number" min={0} max={100} value={minScoreFilter} onChange={e => setMinScoreFilter(e.target.value)}
              placeholder="e.g. 75" className="w-24 border border-[#E8E4DD] rounded-lg px-3 py-1.5 text-xs bg-white" />
          </div>
          {hasActiveFilters && (
            <button
              onClick={() => { setStageFilter('all'); setJobFilter('all'); setMinScoreFilter(''); setSearch('') }}
              className="text-xs text-[#0F766E] hover:underline px-2 py-1.5 cursor-pointer"
            >
              Reset filters
            </button>
          )}
        </div>
      )}

      {actionNotice && (
        <div className="mb-4 flex items-center justify-between gap-3 bg-[#F0FDFA] border border-[#99F6E4] text-[#0F766E] rounded-lg px-4 py-2 text-xs">
          <div className="flex items-center gap-3 flex-wrap">
            <span>{actionNotice}</span>
            {devAssessUrl && (
              <a
                href={devAssessUrl}
                target="_blank"
                rel="noreferrer"
                className="font-medium underline text-[#0F766E]"
              >
                Open Start Assessment Link →
              </a>
            )}
          </div>
          <button onClick={() => { setActionNotice(''); setDevAssessUrl('') }} className="cursor-pointer"><X size={13} /></button>
        </div>
      )}

      {/* Stage pills */}
      <div className="flex gap-2 mt-4 mb-6 flex-wrap">
        {loading
          ? Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-7 w-24 rounded-full" />)
          : STAGES.map(stage => {
            const active = stageFilter === stage.id
            return (
              <button
                key={stage.id}
                onClick={() => setStageFilter(active ? 'all' : stage.id)}
                className={`border rounded-full px-3 py-1 text-xs flex items-center gap-1.5 cursor-pointer transition-colors ${
                  active ? 'bg-[#F0FDFA] border-[#0F766E]' : 'bg-white border-[#E8E4DD] hover:border-[#C8C4BD]'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: stage.color }} />
                <span className="text-[#6B6B6B]">{stage.label}</span>
                <span className="font-semibold" style={{ color: stage.color }}>{stageCounts[stage.id] ?? 0}</span>
              </button>
            )
          })
        }
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="min-w-[260px]">
              <Skeleton className="h-6 w-32 mb-3" />
              {[0, 1].map(j => (
                <div key={j} className="bg-white border border-[#E8E4DD] rounded-xl p-4 mb-2.5">
                  <Skeleton className="h-4 w-3/4 mb-2" />
                  <Skeleton className="h-3 w-1/2 mb-2" />
                  <Skeleton className="h-3 w-2/3" />
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : candidates.length === 0 ? (
        <div className="bg-white border border-[#E8E4DD] rounded-xl p-16 text-center shadow-sm">
          <Users className="w-10 h-10 text-[#D1C9BB] mx-auto mb-3" strokeWidth={1.5} />
          <p className="font-medium text-[#1C1C1C]">No candidates yet</p>
          <p className="text-sm text-[#6B6B6B] mt-1">Candidates will appear here once they apply to your jobs</p>
        </div>
      ) : (
        <>
          {/* Kanban */}
          {view === 'kanban' && (
            <div className="flex gap-4 overflow-x-auto pb-4">
              {STAGES.map(stage => (
                <KanbanColumn
                  key={stage.id}
                  stageId={stage.id}
                  label={stage.label}
                  color={stage.color}
                  count={byStage[stage.id]?.length ?? 0}
                  apps={byStage[stage.id] ?? []}
                />
              ))}
            </div>
          )}

          {/* List */}
          {view === 'list' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.15 }}
              className="bg-white border border-[#E8E4DD] rounded-xl overflow-visible shadow-sm">
              <div className="grid grid-cols-[2fr_2fr_80px_140px_100px_90px_80px] gap-4 px-5 py-3 bg-[#F5F3EF] border-b border-[#E8E4DD] rounded-t-xl">
                {['Candidate','Role','AI Score','Stage','Location','Applied','Actions'].map(h => (
                  <span key={h} className="text-xs font-medium text-[#6B6B6B] uppercase tracking-wide">{h}</span>
                ))}
              </div>
              {filtered.map((app, idx) => {
                const name = app.candidateId?.name ?? 'Unknown'
                const role = app.jobId?.title ?? '—'
                const score = app.scores?.overall ?? 0
                const location = app.jobId?.location ?? '—'
                const sc = getStageConfig(app.stage)
                return (
                  <motion.div
                    key={app._id}
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                    transition={{ delay: idx * 0.03 }}
                    className="grid grid-cols-[2fr_2fr_80px_140px_100px_90px_80px] gap-4 px-5 py-3.5 border-b border-[#F5F3EF] last:border-0 hover:bg-[#FAFAFA] transition-colors items-center"
                  >
                    <div className="flex items-center gap-2.5">
                      <Avatar name={name} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#1C1C1C] truncate">{name}</p>
                        <p className="text-xs text-[#9CA3AF] mt-0.5 truncate">{app.candidateId?.email ?? ''}</p>
                      </div>
                    </div>
                    <p className="text-sm text-[#6B6B6B] truncate">{role}</p>
                    <span className={`text-sm font-semibold font-mono ${score > 0 ? getScoreTxt(score) : 'text-[#9CA3AF]'}`}>
                      {score > 0 ? score : '—'}
                    </span>
                    <div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full"
                        style={{ color: sc.color, backgroundColor: sc.bg }}>
                        <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: sc.color }} />
                        {sc.label}
                      </span>
                      {app.assessmentStatus && (
                        <p
                          className="text-[10px] font-medium mt-1"
                          style={{ color: ASSESSMENT_STATUS_META[app.assessmentStatus].color }}
                        >
                          Assessment: {ASSESSMENT_STATUS_META[app.assessmentStatus].label}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 text-xs text-[#6B6B6B]">
                      <MapPin className="w-3 h-3 text-[#9CA3AF] flex-shrink-0" strokeWidth={1.5} />
                      {location}
                    </div>
                    <div className="flex items-center gap-1 text-xs text-[#9CA3AF]">
                      <Clock className="w-3 h-3 flex-shrink-0" strokeWidth={1.5} />
                      {fmtDate(app.createdAt)}
                    </div>
                    <div data-action-menu className="flex items-center gap-2 relative">
                      <Link href={`/dashboard/candidates/${app._id}`}
                        className="text-xs text-[#0F766E] font-medium hover:text-[#115E59] transition-colors cursor-pointer">
                        View
                      </Link>
                      <button
                        onClick={() => setActiveRowMenu(activeRowMenu === app._id ? null : app._id)}
                        className="text-[#9CA3AF] hover:text-[#1C1C1C] transition-colors cursor-pointer p-0.5 rounded"
                      >
                        <MoreHorizontal className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                      {activeRowMenu === app._id && (
                        <div className="absolute right-0 top-full mt-1 z-50 w-44 bg-white border border-[#E8E4DD] rounded-xl shadow-lg py-1 overflow-hidden">
                          <button
                            onClick={() => { setActiveRowMenu(null); setSelectedStage(app.stage); setStageTarget(app) }}
                            className="w-full text-left px-3 py-2 text-xs text-[#1C1C1C] hover:bg-[#F5F3EF] cursor-pointer">
                            Move Stage
                          </button>
                          <button
                            onClick={() => { setActiveRowMenu(null); setInterviewTarget(app) }}
                            className="w-full text-left px-3 py-2 text-xs text-[#1C1C1C] hover:bg-[#F5F3EF] cursor-pointer">
                            Schedule Interview
                          </button>
                          <button
                            onClick={() => {
                              setActiveRowMenu(null)
                              const matched = assessmentsList.find(a => {
                                const linked = typeof a.jobId === 'object' && a.jobId ? a.jobId._id : a.jobId
                                return linked === app.jobId?._id
                              })
                              setSelectedAssessId(matched?._id ?? assessmentsList[0]?._id ?? '')
                              setAssessTarget(app)
                            }}
                            className="w-full text-left px-3 py-2 text-xs text-[#1C1C1C] hover:bg-[#F5F3EF] cursor-pointer">
                            Send Assessment
                          </button>
                          <button
                            onClick={() => handleStageUpdate(app._id, 'rejected')}
                            className="w-full text-left px-3 py-2 text-xs text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer">
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )
              })}
              {filtered.length === 0 && (
                <div className="py-16 text-center">
                  <Users className="w-8 h-8 text-[#D1C9BB] mx-auto mb-3" strokeWidth={1.5} />
                  <p className="text-[#6B6B6B] text-sm">No candidates match your search</p>
                </div>
              )}
              <div className="px-5 py-3 flex items-center justify-between border-t border-[#F5F3EF] bg-[#FAFAFA] rounded-b-xl">
                <span className="text-xs text-[#9CA3AF]">Showing {filtered.length} of {candidates.length} candidates</span>
                <button
                  onClick={() => {
                    setStageFilter('all'); setJobFilter('all'); setMinScoreFilter(''); setSearch('')
                    setLimit(100); loadData(100)
                  }}
                  className="flex items-center gap-1 text-[#0F766E] text-xs hover:text-[#115E59] transition-colors cursor-pointer font-medium"
                >
                  View all <ArrowRight className="w-3 h-3" strokeWidth={1.5} />
                </button>
              </div>
            </motion.div>
          )}
        </>
      )}

      {/* Move Stage Modal */}
      <AnimatePresence>
        {stageTarget && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/20 z-50 flex items-center justify-center p-4"
            onClick={e => e.target === e.currentTarget && setStageTarget(null)}>
            <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }}
              className="bg-white rounded-2xl border border-[#E8E4DD] shadow-xl max-w-sm w-full p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#1C1C1C]">Move Stage</h2>
                <button onClick={() => setStageTarget(null)} className="p-1 hover:bg-[#F5F3EF] rounded cursor-pointer"><X size={16} /></button>
              </div>
              <p className="text-xs text-[#6B6B6B]">
                Update pipeline stage for <strong>{stageTarget.candidateId?.name ?? 'Candidate'}</strong>:
              </p>
              <select value={selectedStage} onChange={e => setSelectedStage(e.target.value)}
                className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm bg-white">
                {ALL_STAGE_OPTIONS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
              <div className="flex justify-end gap-2">
                <button onClick={() => setStageTarget(null)} className="px-4 py-2 border border-[#E8E4DD] rounded-lg text-xs text-[#6B6B6B] cursor-pointer">Cancel</button>
                <button onClick={() => handleStageUpdate(stageTarget._id, selectedStage)} disabled={actionBusy}
                  className="px-4 py-2 bg-[#0F766E] text-white rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50">
                  {actionBusy ? 'Saving…' : 'Update Stage'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Schedule Interview Modal */}
      <AnimatePresence>
        {interviewTarget && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/20 z-50 flex items-center justify-center p-4"
            onClick={e => e.target === e.currentTarget && setInterviewTarget(null)}>
            <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }}
              className="bg-white rounded-2xl border border-[#E8E4DD] shadow-xl max-w-sm w-full p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#1C1C1C]">Schedule Interview</h2>
                <button onClick={() => setInterviewTarget(null)} className="p-1 hover:bg-[#F5F3EF] rounded cursor-pointer"><X size={16} /></button>
              </div>
              <p className="text-xs text-[#6B6B6B]">
                {interviewTarget.candidateId?.name ?? 'Candidate'} · {interviewTarget.jobId?.title ?? 'Role'}
              </p>
              <div>
                <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Type</label>
                <select value={ivType} onChange={e => setIvType(e.target.value as typeof ivType)}
                  className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm bg-white">
                  <option value="ai">AI Interview</option>
                  <option value="human">HR Screen</option>
                  <option value="panel">Technical Panel</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Date</label>
                  <input type="date" value={ivDate} onChange={e => setIvDate(e.target.value)}
                    className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Time</label>
                  <input type="time" value={ivTime} onChange={e => setIvTime(e.target.value)}
                    className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm" />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button onClick={() => setInterviewTarget(null)} className="px-4 py-2 border border-[#E8E4DD] rounded-lg text-xs text-[#6B6B6B] cursor-pointer">Cancel</button>
                <button onClick={handleScheduleInterview} disabled={actionBusy}
                  className="px-4 py-2 bg-[#0F766E] text-white rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50">
                  {actionBusy ? 'Scheduling…' : 'Schedule'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Send Assessment Modal */}
      <AnimatePresence>
        {assessTarget && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/20 z-50 flex items-center justify-center p-4"
            onClick={e => e.target === e.currentTarget && setAssessTarget(null)}>
            <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }}
              className="bg-white rounded-2xl border border-[#E8E4DD] shadow-xl max-w-sm w-full p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#1C1C1C]">Send Assessment</h2>
                <button onClick={() => setAssessTarget(null)} className="p-1 hover:bg-[#F5F3EF] rounded cursor-pointer"><X size={16} /></button>
              </div>
              <p className="text-xs text-[#6B6B6B]">
                Assign an assessment to <strong>{assessTarget.candidateId?.name ?? 'Candidate'}</strong>:
              </p>
              <select value={selectedAssessId} onChange={e => setSelectedAssessId(e.target.value)}
                className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm bg-white">
                {assessmentsList.length === 0 && <option value="">No active assessments — create one first</option>}
                {assessmentsList.map(a => <option key={a._id} value={a._id}>{a.title}</option>)}
              </select>
              <div className="flex justify-end gap-2">
                <button onClick={() => setAssessTarget(null)} className="px-4 py-2 border border-[#E8E4DD] rounded-lg text-xs text-[#6B6B6B] cursor-pointer">Cancel</button>
                <button onClick={handleSendAssessment} disabled={actionBusy || !selectedAssessId}
                  className="px-4 py-2 bg-[#0F766E] text-white rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50">
                  {actionBusy ? 'Sending…' : 'Assign Assessment'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default function CandidatesPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-[#6B6B6B]">Loading pipeline…</div>}>
      <CandidatesContent />
    </Suspense>
  )
}
