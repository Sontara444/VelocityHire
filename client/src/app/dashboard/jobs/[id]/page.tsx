'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ArrowLeft, MapPin, Clock, DollarSign, Users, CheckCircle,
  Eye, Brain, Edit3, PauseCircle, PlayCircle, XCircle,
  Sparkles, X, ChevronRight, Award,
} from 'lucide-react'
import { apiFetch } from '@/lib/api'

interface JobDetail {
  _id: string
  title: string
  description: string
  requirements: string[]
  department: string
  location: string
  type: 'full-time' | 'part-time' | 'remote' | 'contract'
  salary: { min: number; max: number; currency: string }
  status: 'draft' | 'active' | 'closed' | 'paused'
  applicantCount: number
  screenedCount: number
  shortlistedCount: number
  skills: string[]
  aiConfig: { minScore: number; autoScreen: boolean; autoAssessment: boolean }
  recruiterId?: { name: string; email: string } | null
  createdAt: string
}

interface JobApplication {
  _id: string
  candidateId: { _id: string; name: string; email: string } | null
  stage: string
  assessmentStatus?: 'not_started' | 'in_progress' | 'completed' | null
  scores: { resume?: number; assessment?: number; interview?: number; overall?: number }
  createdAt: string
}

const ASSESSMENT_BADGE: Record<
  'not_started' | 'in_progress' | 'completed',
  { label: string; style: string }
> = {
  not_started: { label: 'Not Started', style: 'bg-[#FFFBEB] text-[#D97706]' },
  in_progress: { label: 'In Progress', style: 'bg-[#EFF6FF] text-[#2563EB]' },
  completed:   { label: 'Completed',   style: 'bg-[#F0FDF4] text-[#16A34A]' },
}

interface RankedItem {
  rank: number
  applicationId: string
  candidateId: string
  candidateName: string
  candidateEmail: string
  stage: string
  fitScore: number
  reasoning: string
  strengths: string[]
  concerns: string[]
}

const STATUS_STYLE: Record<string, string> = {
  active: 'bg-emerald-50 text-[#16A34A]',
  draft:  'bg-amber-50 text-[#D97706]',
  paused: 'bg-[#F5F3EF] text-[#6B6B6B]',
  closed: 'bg-[#FEF2F2] text-[#DC2626]',
}

const STAGE_STYLE: Record<string, string> = {
  applied:     'bg-[#F5F3EF] text-[#6B6B6B]',
  screened:    'bg-[#EFF6FF] text-[#2563EB]',
  assessment:  'bg-[#FFFBEB] text-[#D97706]',
  interview:   'bg-[#F5F3FF] text-[#7C3AED]',
  shortlisted: 'bg-[#F0FDFA] text-[#0F766E]',
  hired:       'bg-[#F0FDF4] text-[#16A34A]',
  rejected:    'bg-[#FEF2F2] text-[#DC2626]',
}

function fmtSalary(salary?: { min: number; max: number }) {
  if (!salary || (!salary.min && !salary.max)) return 'Not specified'
  const k = (n: number) => (n >= 1000 ? `$${Math.round(n / 1000)}K` : `$${n}`)
  if (salary.min && salary.max) return `${k(salary.min)}–${k(salary.max)}`
  return salary.min ? `${k(salary.min)}+` : `Up to ${k(salary.max)}`
}

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export default function JobDetailPage({ params }: { params: { id: string } }) {
  const [job, setJob] = useState<JobDetail | null>(null)
  const [apps, setApps] = useState<JobApplication[]>([])
  const [loading, setLoading] = useState(true)
  const [stageFilter, setStageFilter] = useState('all')
  const [actionBusy, setActionBusy] = useState(false)
  const [screeningMsg, setScreeningMsg] = useState('')
  const [ranking, setRanking] = useState(false)
  const [rankedList, setRankedList] = useState<RankedItem[] | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [editForm, setEditForm] = useState({
    title: '',
    department: '',
    location: '',
    type: 'full-time',
    salaryMin: '',
    salaryMax: '',
    description: '',
    skills: '',
    minScore: 60,
  })
  const [savingEdit, setSavingEdit] = useState(false)
  const [editError, setEditError] = useState('')

  const loadData = useCallback(async () => {
    const [jobRes, appsRes] = await Promise.allSettled([
      apiFetch<{ success: boolean; data: JobDetail }>(`/api/jobs/${params.id}`),
      apiFetch<{ success: boolean; data: JobApplication[] }>(`/api/jobs/${params.id}/applications?limit=50`),
    ])
    if (jobRes.status === 'fulfilled') setJob(jobRes.value.data)
    if (appsRes.status === 'fulfilled') setApps(appsRes.value.data)
    setLoading(false)
  }, [params.id])

  useEffect(() => {
    loadData()
  }, [loadData])

  const openEditModal = () => {
    if (!job) return
    setEditForm({
      title: job.title,
      department: job.department,
      location: job.location,
      type: job.type,
      salaryMin: job.salary?.min ? String(job.salary.min) : '',
      salaryMax: job.salary?.max ? String(job.salary.max) : '',
      description: job.description,
      skills: (job.skills ?? []).join(', '),
      minScore: job.aiConfig?.minScore ?? 60,
    })
    setEditError('')
    setEditOpen(true)
  }

  const handleStatusChange = async (action: 'publish' | 'pause' | 'close') => {
    if (!job || actionBusy) return
    setActionBusy(true)
    setScreeningMsg('')
    try {
      if (action === 'publish') {
        const res = await apiFetch<{ success: boolean; data: JobDetail }>(`/api/jobs/${job._id}/publish`, { method: 'POST' })
        setJob(res.data)
      } else if (action === 'pause') {
        const res = await apiFetch<{ success: boolean; data: JobDetail }>(`/api/jobs/${job._id}`, {
          method: 'PUT',
          body: JSON.stringify({ status: 'paused' }),
        })
        setJob(res.data)
      } else {
        const res = await apiFetch<{ success: boolean; data: JobDetail }>(`/api/jobs/${job._id}`, { method: 'DELETE' })
        setJob(res.data)
      }
    } catch (e) {
      setScreeningMsg(e instanceof Error ? e.message : 'Failed to update job status')
    } finally {
      setActionBusy(false)
    }
  }

  const handleRunAiScreen = async () => {
    if (!job || actionBusy) return
    setActionBusy(true)
    setScreeningMsg('')
    try {
      const res = await apiFetch<{ success: boolean; data: { screenedCount: number } }>('/api/candidates/ai-screen', {
        method: 'POST',
        body: JSON.stringify({ jobId: job._id }),
      })
      setScreeningMsg(
        res.data.screenedCount > 0
          ? `Screened ${res.data.screenedCount} candidate(s)`
          : 'No unscreened applicants in applied stage'
      )
      await loadData()
    } catch (e) {
      setScreeningMsg(e instanceof Error ? e.message : 'Failed to run AI screening')
    } finally {
      setActionBusy(false)
    }
  }

  const handleRankCandidates = async () => {
    if (!job || ranking) return
    setRanking(true)
    setScreeningMsg('')
    try {
      const res = await apiFetch<{ success: boolean; data: RankedItem[] }>('/api/candidates/rank', {
        method: 'POST',
        body: JSON.stringify({ jobId: job._id }),
      })
      setRankedList(res.data)
      await loadData()
    } catch (e) {
      setScreeningMsg(e instanceof Error ? e.message : 'Failed to rank candidates')
    } finally {
      setRanking(false)
    }
  }

  const handleSaveEdit = async () => {
    if (!job) return
    setSavingEdit(true)
    setEditError('')
    try {
      const res = await apiFetch<{ success: boolean; data: JobDetail }>(`/api/jobs/${job._id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: editForm.title.trim(),
          department: editForm.department.trim(),
          location: editForm.location.trim(),
          type: editForm.type,
          salary: {
            min: editForm.salaryMin ? parseInt(editForm.salaryMin.replace(/,/g, ''), 10) : 0,
            max: editForm.salaryMax ? parseInt(editForm.salaryMax.replace(/,/g, ''), 10) : 0,
            currency: 'USD',
          },
          description: editForm.description,
          skills: editForm.skills.split(',').map(s => s.trim()).filter(Boolean),
          aiConfig: {
            ...job.aiConfig,
            minScore: editForm.minScore,
          },
        }),
      })
      setJob(res.data)
      setEditOpen(false)
    } catch (e) {
      setEditError(e instanceof Error ? e.message : 'Failed to update job')
    } finally {
      setSavingEdit(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-full bg-[#FAF8F5] p-8 space-y-4">
        <div className="h-5 w-32 bg-[#F0EDE8] animate-pulse rounded" />
        <div className="h-24 bg-[#F0EDE8] animate-pulse rounded-xl" />
        <div className="h-64 bg-[#F0EDE8] animate-pulse rounded-xl" />
      </div>
    )
  }

  if (!job) {
    return (
      <div className="min-h-full bg-[#FAF8F5] p-8 flex items-center justify-center">
        <div className="text-center">
          <p className="text-base font-semibold text-[#1C1C1C]">Job not found</p>
          <Link href="/dashboard/jobs" className="text-sm text-[#0F766E] hover:underline mt-2 inline-block">
            ← Back to Job Listings
          </Link>
        </div>
      </div>
    )
  }

  const filteredApps = stageFilter === 'all' ? apps : apps.filter(a => a.stage === stageFilter)

  return (
    <div className="min-h-full bg-[#FAF8F5] p-8">
      <Link href="/dashboard/jobs" className="inline-flex items-center gap-1.5 text-sm text-[#6B6B6B] hover:text-[#1C1C1C] mb-5">
        <ArrowLeft size={15} strokeWidth={1.5} />Back to Job Listings
      </Link>

      {/* Header */}
      <div className="bg-white border border-[#E8E4DD] rounded-xl p-6 shadow-sm mb-6">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl font-semibold text-[#1C1C1C] tracking-tight">{job.title}</h1>
              <span className={`text-xs px-2.5 py-0.5 rounded-full font-medium capitalize ${STATUS_STYLE[job.status] ?? ''}`}>
                {job.status}
              </span>
            </div>
            <div className="flex items-center gap-4 mt-2 text-xs text-[#6B6B6B] flex-wrap">
              <span className="bg-[#F5F3EF] px-2 py-0.5 rounded font-medium text-[#1C1C1C]">{job.department}</span>
              <span className="flex items-center gap-1"><MapPin size={12} strokeWidth={1.5} />{job.location}</span>
              <span className="flex items-center gap-1 capitalize"><Clock size={12} strokeWidth={1.5} />{job.type}</span>
              <span className="flex items-center gap-1"><DollarSign size={12} strokeWidth={1.5} />{fmtSalary(job.salary)}</span>
              <span>Posted {fmtDate(job.createdAt)}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button onClick={openEditModal}
              className="flex items-center gap-1.5 border border-[#E8E4DD] bg-white hover:bg-[#F5F3EF] text-[#1C1C1C] px-3 py-2 rounded-lg text-xs font-medium cursor-pointer">
              <Edit3 size={13} strokeWidth={1.5} />Edit
            </button>
            {(job.status === 'draft' || job.status === 'paused') && (
              <button onClick={() => handleStatusChange('publish')} disabled={actionBusy}
                className="flex items-center gap-1.5 bg-[#0F766E] hover:bg-[#115E59] text-white px-3 py-2 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50">
                <PlayCircle size={13} strokeWidth={1.5} />Publish
              </button>
            )}
            {job.status === 'active' && (
              <button onClick={() => handleStatusChange('pause')} disabled={actionBusy}
                className="flex items-center gap-1.5 border border-[#E8E4DD] bg-white hover:bg-[#F5F3EF] text-[#D97706] px-3 py-2 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50">
                <PauseCircle size={13} strokeWidth={1.5} />Pause
              </button>
            )}
            {job.status !== 'closed' && (
              <button onClick={() => handleStatusChange('close')} disabled={actionBusy}
                className="flex items-center gap-1.5 border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#DC2626] px-3 py-2 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50">
                <XCircle size={13} strokeWidth={1.5} />Close Job
              </button>
            )}
            <button onClick={handleRunAiScreen} disabled={actionBusy}
              className="flex items-center gap-1.5 bg-[#0F766E] hover:bg-[#115E59] text-white px-3 py-2 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50">
              <Brain size={13} strokeWidth={1.5} />Run AI Screen
            </button>
            <button onClick={handleRankCandidates} disabled={ranking}
              className="flex items-center gap-1.5 border border-[#0F766E] text-[#0F766E] bg-[#F0FDFA] hover:bg-[#CCFBF1] px-3 py-2 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50">
              <Award size={13} strokeWidth={1.5} />{ranking ? 'Ranking…' : 'Rank Candidates'}
            </button>
          </div>
        </div>

        {screeningMsg && (
          <div className="mt-4 text-xs bg-[#F0FDFA] border border-[#99F6E4] text-[#0F766E] px-3 py-2 rounded-lg">
            {screeningMsg}
          </div>
        )}
      </div>

      {/* AI Ranked Leaderboard */}
      {rankedList && (
        <div className="bg-white border border-[#E8E4DD] rounded-xl shadow-sm p-5 mb-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Award size={16} className="text-[#0F766E]" />
              <h2 className="text-sm font-semibold text-[#1C1C1C]">AI Candidate Leaderboard ({rankedList.length})</h2>
            </div>
            <button onClick={() => setRankedList(null)} className="text-xs text-[#6B6B6B] hover:text-[#1C1C1C] cursor-pointer">
              Dismiss
            </button>
          </div>
          {rankedList.length === 0 ? (
            <p className="text-xs text-[#6B6B6B]">No active applicants to rank for this job yet.</p>
          ) : (
            <div className="space-y-2.5">
              {rankedList.map(item => (
                <Link
                  key={item.applicationId}
                  href={`/dashboard/candidates/${item.applicationId}`}
                  className="flex items-start justify-between gap-4 border border-[#E8E4DD] rounded-xl p-3.5 hover:border-[#0F766E]/40 hover:bg-[#FAF8F5] transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-[#0F766E] text-white text-xs font-bold flex items-center justify-center flex-shrink-0">
                      #{item.rank}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#1C1C1C]">{item.candidateName}</p>
                      <p className="text-xs text-[#6B6B6B] mt-0.5">{item.reasoning}</p>
                      {item.strengths.length > 0 && (
                        <p className="text-[11px] text-[#16A34A] mt-1">Strengths: {item.strengths.join(' · ')}</p>
                      )}
                      {item.concerns.length > 0 && (
                        <p className="text-[11px] text-[#D97706] mt-0.5">Note: {item.concerns.join(' · ')}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className="text-xs font-semibold bg-[#F0FDFA] text-[#0F766E] border border-[#99F6E4] px-2.5 py-1 rounded-full">
                      Fit: {item.fitScore}/100
                    </span>
                    <ChevronRight size={14} className="text-[#9CA3AF]" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        {[
          { label: 'Applicants',  value: apps.length || job.applicantCount, icon: Users,       color: '#0F766E' },
          { label: 'Screened',    value: job.screenedCount,                 icon: CheckCircle, color: '#2563EB' },
          { label: 'Shortlisted', value: job.shortlistedCount,              icon: Eye,         color: '#16A34A' },
          { label: 'Min AI Score',value: `${job.aiConfig?.minScore ?? 60}`, icon: Sparkles,    color: '#D97706' },
        ].map(s => (
          <div key={s.label} className="bg-white border border-[#E8E4DD] rounded-xl px-4 py-3 flex items-center gap-3 shadow-sm">
            <div className="p-2 rounded-lg bg-[#F5F3EF]"><s.icon size={16} strokeWidth={1.5} style={{ color: s.color }} /></div>
            <div>
              <p className="text-xl font-semibold text-[#1C1C1C]">{s.value}</p>
              <p className="text-xs text-[#6B6B6B]">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Job Details */}
        <div className="space-y-4">
          <div className="bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-[#1C1C1C] mb-2">Role Description</h2>
            <p className="text-xs text-[#6B6B6B] leading-relaxed whitespace-pre-line">{job.description}</p>
          </div>

          {job.skills && job.skills.length > 0 && (
            <div className="bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm">
              <h2 className="text-sm font-semibold text-[#1C1C1C] mb-3">Skills</h2>
              <div className="flex flex-wrap gap-1.5">
                {job.skills.map(skill => (
                  <span key={skill} className="text-xs bg-[#F0FDFA] text-[#0F766E] px-2.5 py-1 rounded-md font-medium">{skill}</span>
                ))}
              </div>
            </div>
          )}

          {job.requirements && job.requirements.length > 0 && (
            <div className="bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm">
              <h2 className="text-sm font-semibold text-[#1C1C1C] mb-3">Requirements</h2>
              <ul className="space-y-1.5 text-xs text-[#6B6B6B] list-disc list-inside">
                {job.requirements.map((r, i) => <li key={i}>{r}</li>)}
              </ul>
            </div>
          )}
        </div>

        {/* Right: Applications */}
        <div className="lg:col-span-2 bg-white border border-[#E8E4DD] rounded-xl shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E8E4DD] flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-sm font-semibold text-[#1C1C1C]">Applicants ({filteredApps.length})</h2>
              <p className="text-xs text-[#6B6B6B]">Candidates who applied for this position</p>
            </div>
            <select
              value={stageFilter}
              onChange={e => setStageFilter(e.target.value)}
              className="bg-white border border-[#E8E4DD] rounded-lg px-3 py-1.5 text-xs text-[#1C1C1C] cursor-pointer"
            >
              <option value="all">All Stages</option>
              {['applied', 'screened', 'assessment', 'interview', 'shortlisted', 'hired', 'rejected'].map(st => (
                <option key={st} value={st} className="capitalize">{st}</option>
              ))}
            </select>
          </div>

          {filteredApps.length === 0 ? (
            <div className="p-12 text-center">
              <Users className="w-8 h-8 text-[#D1C9BB] mx-auto mb-2" strokeWidth={1.5} />
              <p className="text-sm text-[#6B6B6B]">No applicants match this filter</p>
            </div>
          ) : (
            <div className="divide-y divide-[#F5F3EF]">
              {filteredApps.map(app => (
                <Link
                  key={app._id}
                  href={`/dashboard/candidates/${app._id}`}
                  className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-[#FAF8F5] transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#1C1C1C] truncate">{app.candidateId?.name ?? 'Unknown'}</p>
                    <p className="text-xs text-[#9CA3AF] truncate">{app.candidateId?.email ?? ''} · Applied {fmtDate(app.createdAt)}</p>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0 flex-wrap justify-end">
                    {app.scores?.overall != null && (
                      <span className="text-xs font-mono font-semibold text-[#0F766E] bg-[#F0FDFA] px-2 py-0.5 rounded-md">
                        {Math.round(app.scores.overall)}/100
                      </span>
                    )}
                    {app.assessmentStatus && (
                      <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${ASSESSMENT_BADGE[app.assessmentStatus].style}`}>
                        Assessment: {ASSESSMENT_BADGE[app.assessmentStatus].label}
                      </span>
                    )}
                    <span className={`text-xs px-2.5 py-0.5 rounded-full font-medium capitalize ${STAGE_STYLE[app.stage] ?? 'bg-[#F5F3EF] text-[#6B6B6B]'}`}>
                      {app.stage}
                    </span>
                    <ChevronRight size={14} className="text-[#9CA3AF]" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Edit Job Modal */}
      <AnimatePresence>
        {editOpen && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/20 z-50 flex items-center justify-center p-4"
            onClick={e => e.target === e.currentTarget && setEditOpen(false)}>
            <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }}
              className="bg-white rounded-2xl border border-[#E8E4DD] shadow-xl max-w-lg w-full max-h-[90vh] flex flex-col">
              <div className="px-6 py-4 border-b border-[#E8E4DD] flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#1C1C1C]">Edit Job</h2>
                <button onClick={() => setEditOpen(false)} className="p-1.5 rounded-lg hover:bg-[#F5F3EF] text-[#6B6B6B] cursor-pointer"><X size={16} /></button>
              </div>
              <div className="p-6 space-y-3 overflow-y-auto">
                <div>
                  <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Job Title</label>
                  <input value={editForm.title} onChange={e => setEditForm({ ...editForm, title: e.target.value })}
                    className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Department</label>
                    <input value={editForm.department} onChange={e => setEditForm({ ...editForm, department: e.target.value })}
                      className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Type</label>
                    <select value={editForm.type} onChange={e => setEditForm({ ...editForm, type: e.target.value })}
                      className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm">
                      {['full-time', 'part-time', 'remote', 'contract'].map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Location</label>
                  <input value={editForm.location} onChange={e => setEditForm({ ...editForm, location: e.target.value })}
                    className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Salary Min</label>
                    <input value={editForm.salaryMin} onChange={e => setEditForm({ ...editForm, salaryMin: e.target.value })}
                      className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Salary Max</label>
                    <input value={editForm.salaryMax} onChange={e => setEditForm({ ...editForm, salaryMax: e.target.value })}
                      className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Skills (comma separated)</label>
                  <input value={editForm.skills} onChange={e => setEditForm({ ...editForm, skills: e.target.value })}
                    className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Description</label>
                  <textarea rows={4} value={editForm.description} onChange={e => setEditForm({ ...editForm, description: e.target.value })}
                    className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm resize-none" />
                </div>
                {editError && <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">{editError}</p>}
              </div>
              <div className="px-6 py-4 border-t border-[#E8E4DD] flex justify-end gap-2">
                <button onClick={() => setEditOpen(false)} className="px-4 py-2 border border-[#E8E4DD] rounded-lg text-xs font-medium text-[#6B6B6B] cursor-pointer">Cancel</button>
                <button onClick={handleSaveEdit} disabled={savingEdit}
                  className="px-4 py-2 bg-[#0F766E] hover:bg-[#115E59] text-white rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50">
                  {savingEdit ? 'Saving…' : 'Save Changes'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
