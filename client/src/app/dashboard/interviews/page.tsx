'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Calendar, Clock, Video, CheckCircle, AlertCircle,
  Play, FileText, Plus, X, ChevronRight,
  BarChart3, MessageSquare, Star, Shield, Sparkles,
} from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { useAutoRefresh } from '@/lib/useAutoRefresh'
import { formatPrefDate } from '@/lib/preferences'

// ─── Types ─────────────────────────────────────────────────────────────────────

interface ApiInterview {
  _id: string
  applicationId?: string
  candidateId: { _id: string; name: string; email: string } | null
  jobId: { _id: string; title: string; department: string } | null
  type: 'ai' | 'human' | 'panel'
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled'
  scheduledAt?: string
  duration?: number
  recordingUrl?: string
  transcriptUrl?: string
  feedback?: string
  questions?: Array<{ id: string; text: string; answer?: string; score?: number }>
  aiScores?: { communication: number; technical: number; behavioral: number; overall: number; confidence: number }
  proctoringStatus?: string
  completedAt?: string
}

interface CandidateAppOption {
  _id: string
  candidateId: { _id: string; name: string; email: string } | null
  jobId: { _id: string; title: string } | null
  stage: string
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const TYPE_LABEL: Record<string, string> = { ai: 'AI Interview', human: 'HR Screen', panel: 'Panel' }
const TYPE_STYLE: Record<string, string> = {
  'AI Interview': 'bg-[#F0FDFA] text-[#0F766E]',
  'HR Screen': 'bg-blue-50 text-blue-700',
  'Panel': 'bg-purple-50 text-purple-700',
}

function scoreColor(s: number) {
  if (s >= 85) return '#16A34A'
  if (s >= 70) return '#D97706'
  return '#DC2626'
}

function fmtScheduled(dt: string): string {
  const d = new Date(dt)
  const now = new Date()
  const tom = new Date(now); tom.setDate(tom.getDate() + 1)
  if (d.toDateString() === now.toDateString()) return `Today, ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`
  if (d.toDateString() === tom.toDateString()) return `Tomorrow, ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) + `, ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`
}

function fmtDate(dt: string): string {
  return formatPrefDate(dt)
}

function isToday(dt: string): boolean { return new Date(dt).toDateString() === new Date().toDateString() }
function isTomorrow(dt: string): boolean {
  const t = new Date(); t.setDate(t.getDate() + 1)
  return new Date(dt).toDateString() === t.toDateString()
}

function nameInitials(name: string): string { return name.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase() }

const PAL = ['#0F766E','#7C3AED','#D97706','#16A34A','#2563EB','#DC2626']
function avatarBg(name: string): string {
  let h = 0; for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) & 0xffffffff
  return PAL[Math.abs(h) % PAL.length]
}

function Skeleton({ className }: { className?: string }) {
  return <div className={`bg-[#F0EDE8] animate-pulse rounded ${className ?? ''}`} />
}

type Tab = 'upcoming' | 'completed' | 'pending'

export default function InterviewsPage() {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<Tab>('upcoming')
  const [interviews, setInterviews] = useState<ApiInterview[]>([])
  const [candidates, setCandidates] = useState<CandidateAppOption[]>([])
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState('')

  // Schedule modal state
  const [showScheduleModal, setShowScheduleModal] = useState(false)
  const [candSearch, setCandSearch] = useState('')
  const [selectedAppId, setSelectedAppId] = useState('')
  const [schedType, setSchedType] = useState<'ai' | 'human' | 'panel'>('ai')
  const [schedDate, setSchedDate] = useState('')
  const [schedTime, setSchedTime] = useState('10:00')
  const [scheduling, setScheduling] = useState(false)
  const [schedError, setSchedError] = useState('')

  // Reschedule modal state
  const [reschedTarget, setReschedTarget] = useState<ApiInterview | null>(null)
  const [reschedDate, setReschedDate] = useState('')
  const [reschedTime, setReschedTime] = useState('10:00')
  const [reschedType, setReschedType] = useState<'ai' | 'human' | 'panel'>('ai')
  const [rescheduling, setRescheduling] = useState(false)

  // Report & Recording modals
  const [reportTarget, setReportTarget] = useState<ApiInterview | null>(null)
  const [recordingTarget, setRecordingTarget] = useState<ApiInterview | null>(null)

  // Pending Review modal
  const [reviewTarget, setReviewTarget] = useState<ApiInterview | null>(null)
  const [revScores, setRevScores] = useState({
    communication: 82,
    technical: 84,
    behavioral: 80,
    confidence: 83,
  })
  const [revFeedback, setRevFeedback] = useState('')
  const [submittingReview, setSubmittingReview] = useState(false)
  const [aiGradingId, setAiGradingId] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    const [ivRes, candRes] = await Promise.allSettled([
      apiFetch<{ success: boolean; data: ApiInterview[] }>('/api/interviews?limit=50'),
      apiFetch<{ success: boolean; data: CandidateAppOption[] }>('/api/candidates?limit=100'),
    ])
    if (ivRes.status === 'fulfilled') setInterviews(ivRes.value.data)
    if (candRes.status === 'fulfilled') {
      setCandidates(candRes.value.data)
      if (!selectedAppId && candRes.value.data[0]) setSelectedAppId(candRes.value.data[0]._id)
    }
    setLoading(false)
  }, [selectedAppId])

  useEffect(() => {
    loadData()
  }, [loadData])

  useAutoRefresh(loadData)

  const openSchedule = () => {
    setCandSearch('')
    setSchedError('')
    setSchedType('ai')
    if (!selectedAppId && candidates[0]) setSelectedAppId(candidates[0]._id)
    setShowScheduleModal(true)
  }

  const handleScheduleSubmit = async () => {
    const app = candidates.find(c => c._id === selectedAppId)
    if (!app || !app.candidateId || !app.jobId) {
      setSchedError('Please select a candidate application.')
      return
    }
    setScheduling(true)
    setSchedError('')
    try {
      const scheduledAt = schedDate
        ? new Date(`${schedDate}T${schedTime || '10:00'}:00`).toISOString()
        : undefined
      await apiFetch('/api/interviews', {
        method: 'POST',
        body: JSON.stringify({
          applicationId: app._id,
          candidateId: app.candidateId._id,
          jobId: app.jobId._id,
          type: schedType,
          scheduledAt,
        }),
      })
      setShowScheduleModal(false)
      setNotice('Interview scheduled successfully')
      await loadData()
    } catch (e) {
      setSchedError(e instanceof Error ? e.message : 'Failed to schedule interview')
    } finally {
      setScheduling(false)
    }
  }

  const openReschedule = (iv: ApiInterview) => {
    setReschedTarget(iv)
    setReschedType(iv.type)
    if (iv.scheduledAt) {
      const d = new Date(iv.scheduledAt)
      setReschedDate(d.toISOString().slice(0, 10))
      setReschedTime(d.toTimeString().slice(0, 5))
    } else {
      setReschedDate('')
      setReschedTime('10:00')
    }
  }

  const handleRescheduleSave = async () => {
    if (!reschedTarget) return
    setRescheduling(true)
    try {
      const scheduledAt = reschedDate
        ? new Date(`${reschedDate}T${reschedTime || '10:00'}:00`).toISOString()
        : undefined
      await apiFetch(`/api/interviews/${reschedTarget._id}`, {
        method: 'PUT',
        body: JSON.stringify({
          type: reschedType,
          ...(scheduledAt ? { scheduledAt } : {}),
        }),
      })
      setReschedTarget(null)
      setNotice('Interview rescheduled')
      await loadData()
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Failed to reschedule interview')
    } finally {
      setRescheduling(false)
    }
  }

  const handleCancelInterview = async () => {
    if (!reschedTarget) return
    setRescheduling(true)
    try {
      await apiFetch(`/api/interviews/${reschedTarget._id}`, { method: 'DELETE' })
      setReschedTarget(null)
      setNotice('Interview cancelled')
      await loadData()
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Failed to cancel interview')
    } finally {
      setRescheduling(false)
    }
  }

  const handleJoinInterview = async (iv: ApiInterview) => {
    if (iv.status === 'scheduled') {
      await apiFetch(`/api/interviews/${iv._id}/start`, { method: 'POST' }).catch(() => {})
    }
    router.push(`/candidate/interview/${iv._id}`)
  }

  const openReviewModal = (iv: ApiInterview) => {
    setReviewTarget(iv)
    setRevScores({
      communication: iv.aiScores?.communication ?? 82,
      technical: iv.aiScores?.technical ?? 84,
      behavioral: iv.aiScores?.behavioral ?? 80,
      confidence: iv.aiScores?.confidence ?? 83,
    })
    setRevFeedback(iv.feedback ?? '')
  }

  const handleAiGrade = async (iv: ApiInterview) => {
    setAiGradingId(iv._id)
    try {
      const res = await apiFetch<{
        success: boolean
        data: { interview: ApiInterview; evaluation: { recommendation: string; scores: { overall: number } } }
      }>(`/api/interviews/${iv._id}/ai-evaluate`, { method: 'POST' })
      setNotice(`AI graded ${iv.candidateId?.name ?? 'interview'}: ${res.data.evaluation.scores.overall}/100 (${res.data.evaluation.recommendation})`)
      if (reviewTarget?._id === iv._id) setReviewTarget(null)
      await loadData()
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Failed to run AI evaluation')
    } finally {
      setAiGradingId(null)
    }
  }

  const handleReviewSubmit = async () => {
    if (!reviewTarget) return
    setSubmittingReview(true)
    const overall = Math.round(
      (revScores.communication + revScores.technical + revScores.behavioral + revScores.confidence) / 4
    )
    try {
      await apiFetch(`/api/interviews/${reviewTarget._id}/complete`, {
        method: 'POST',
        body: JSON.stringify({
          aiScores: { ...revScores, overall },
          feedback: revFeedback.trim() || 'Reviewed by recruiter.',
          duration: reviewTarget.duration ?? 40,
        }),
      })
      setReviewTarget(null)
      setNotice('Interview review saved')
      await loadData()
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Failed to save interview review')
    } finally {
      setSubmittingReview(false)
    }
  }

  const upcoming = interviews.filter(i => i.status === 'scheduled' || i.status === 'in_progress')
  const completed = interviews.filter(i => i.status === 'completed')
  const pending = completed.filter(i => !i.aiScores)

  const todayList = upcoming.filter(i => i.scheduledAt && isToday(i.scheduledAt))
  const tomorrowList = upcoming.filter(i => i.scheduledAt && isTomorrow(i.scheduledAt))
  const laterList = upcoming.filter(i => i.scheduledAt && !isToday(i.scheduledAt) && !isTomorrow(i.scheduledAt))
  const noDate = upcoming.filter(i => !i.scheduledAt)

  const scoredCompleted = completed.filter(i => i.aiScores)
  const avgScore = scoredCompleted.length > 0
    ? Math.round(scoredCompleted.reduce((s, i) => s + (i.aiScores?.overall ?? 0), 0) / scoredCompleted.length)
    : 0

  const dateGroups: [string, ApiInterview[]][] = [
    ['Today', todayList], ['Tomorrow', tomorrowList], ['This Week', laterList], ['Unscheduled', noDate],
  ]

  const filteredCandidates = candidates.filter(c => {
    const q = candSearch.toLowerCase()
    return (
      (c.candidateId?.name?.toLowerCase() ?? '').includes(q) ||
      (c.jobId?.title?.toLowerCase() ?? '').includes(q)
    )
  })

  return (
    <div className="min-h-full bg-[#FAF8F5] p-8">
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-[#1C1C1C] tracking-tight">Interviews</h1>
          {!loading && (
            <div className="flex items-center gap-4 mt-2">
              <span className="text-sm text-[#6B6B6B]">Today: <span className="font-semibold text-[#1C1C1C]">{todayList.length}</span></span>
              <span className="text-[#E8E4DD]">|</span>
              <span className="text-sm text-[#6B6B6B]">Upcoming: <span className="font-semibold text-[#1C1C1C]">{upcoming.length}</span></span>
              <span className="text-[#E8E4DD]">|</span>
              <span className="text-sm text-[#6B6B6B]">Pending Review: <span className="font-semibold text-[#D97706]">{pending.length}</span></span>
            </div>
          )}
        </div>
        <button onClick={openSchedule}
          className="flex items-center gap-2 bg-[#0F766E] text-white hover:bg-[#115E59] rounded-lg px-4 py-2 text-sm font-medium transition-colors cursor-pointer">
          <Plus size={16} strokeWidth={1.5} />Schedule Interview
        </button>
      </div>

      {notice && (
        <div className="mb-4 flex items-center justify-between bg-[#F0FDFA] border border-[#99F6E4] text-[#0F766E] rounded-lg px-4 py-2 text-xs">
          <span>{notice}</span>
          <button onClick={() => setNotice('')} className="cursor-pointer"><X size={13} /></button>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        {loading ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16 rounded-xl" />) :
          [
            { label: 'Scheduled Today', value: todayList.length,                    icon: Calendar,     color: '#0F766E' },
            { label: 'Total Upcoming',  value: upcoming.length,                     icon: CheckCircle,  color: '#16A34A' },
            { label: 'Pending Review',  value: pending.length,                      icon: AlertCircle,  color: '#D97706' },
            { label: 'Avg AI Score',    value: avgScore > 0 ? String(avgScore) : '—', icon: Star,        color: '#0F766E' },
          ].map(s => (
            <div key={s.label} className="bg-white border border-[#E8E4DD] rounded-xl px-4 py-3 flex items-center gap-3 shadow-sm">
              <div className="p-2 rounded-lg bg-[#F5F3EF]"><s.icon size={16} strokeWidth={1.5} style={{ color: s.color }} /></div>
              <div><p className="text-xl font-semibold text-[#1C1C1C]">{s.value}</p><p className="text-xs text-[#6B6B6B]">{s.label}</p></div>
            </div>
          ))
        }
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 bg-white border border-[#E8E4DD] rounded-lg p-0.5 mb-6 w-fit shadow-sm">
        {([['upcoming','Upcoming'],['completed','Completed'],['pending','Pending Review']] as [Tab, string][]).map(([tab, label]) => (
          <button key={tab} onClick={() => setActiveTab(tab)}
            className={`flex items-center gap-1.5 px-4 py-1.5 rounded-md text-sm font-medium transition-all duration-150 cursor-pointer ${activeTab === tab ? 'bg-[#F0FDFA] text-[#0F766E]' : 'text-[#6B6B6B] hover:text-[#1C1C1C]'}`}>
            {label}
            {tab === 'pending' && !loading && pending.length > 0 && (
              <span className="bg-[#D97706] text-white text-xs font-bold px-1.5 py-0.5 rounded-full leading-none">{pending.length}</span>
            )}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-xl" />)}</div>
      ) : (
        <>
          {/* Upcoming */}
          {activeTab === 'upcoming' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
              {upcoming.length === 0 ? (
                <div className="bg-white border border-[#E8E4DD] rounded-xl p-16 text-center shadow-sm">
                  <Calendar size={36} strokeWidth={1.5} className="text-[#D1C9BB] mx-auto mb-3" />
                  <p className="font-semibold text-[#1C1C1C]">No upcoming interviews</p>
                  <p className="text-sm text-[#6B6B6B] mt-1">Click &quot;Schedule Interview&quot; to book a session</p>
                </div>
              ) : (
                dateGroups.map(([group, items]) => {
                  if (items.length === 0) return null
                  return (
                    <div key={group}>
                      <div className="flex items-center gap-3 mb-3">
                        <h3 className="text-sm font-semibold text-[#1C1C1C]">{group}</h3>
                        <div className="flex-1 h-px bg-[#E8E4DD]" />
                        <span className="text-xs text-[#9CA3AF]">{items.length} interview{items.length !== 1 ? 's' : ''}</span>
                      </div>
                      <div className="space-y-2">
                        {items.map((iv, i) => {
                          const name = iv.candidateId?.name ?? 'Unknown'
                          const typeLabel = TYPE_LABEL[iv.type] ?? iv.type
                          return (
                            <motion.div key={iv._id} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06 }}
                              className="bg-white border border-[#E8E4DD] rounded-xl p-4 flex items-center gap-4 hover:shadow-[0_2px_8px_0_rgba(0,0,0,0.05)] transition-shadow">
                              <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white text-sm font-semibold flex-shrink-0" style={{ backgroundColor: avatarBg(name) }}>
                                {nameInitials(name)}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-medium text-[#1C1C1C] text-sm">{name}</span>
                                  <span className={`text-xs px-2 py-0.5 rounded-md font-medium ${TYPE_STYLE[typeLabel] || 'bg-[#F5F3EF] text-[#6B6B6B]'}`}>{typeLabel}</span>
                                </div>
                                <p className="text-xs text-[#6B6B6B] mt-0.5">{iv.jobId?.title ?? '—'}</p>
                                <div className="flex items-center gap-3 mt-1 text-xs text-[#6B6B6B]">
                                  <div className="flex items-center gap-1">
                                    <Clock size={11} strokeWidth={1.5} />{iv.scheduledAt ? fmtScheduled(iv.scheduledAt) : 'Not scheduled'}
                                  </div>
                                  {iv.duration && <div className="flex items-center gap-1"><Video size={11} strokeWidth={1.5} />{iv.duration} min</div>}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 flex-shrink-0">
                                <button onClick={() => openReschedule(iv)}
                                  className="text-xs text-[#6B6B6B] hover:text-[#1C1C1C] px-2.5 py-1.5 rounded-lg hover:bg-[#F5F3EF] transition-colors cursor-pointer">
                                  Reschedule
                                </button>
                                <button onClick={() => handleJoinInterview(iv)}
                                  className="flex items-center gap-1.5 bg-[#0F766E] hover:bg-[#115E59] text-white text-xs px-3 py-1.5 rounded-lg transition-colors cursor-pointer font-medium">
                                  <Play size={11} strokeWidth={1.5} />Join Interview
                                </button>
                              </div>
                            </motion.div>
                          )
                        })}
                      </div>
                    </div>
                  )
                })
              )}
            </motion.div>
          )}

          {/* Completed */}
          {activeTab === 'completed' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
              {completed.length === 0 ? (
                <div className="bg-white border border-[#E8E4DD] rounded-xl p-16 text-center shadow-sm">
                  <BarChart3 size={36} strokeWidth={1.5} className="text-[#D1C9BB] mx-auto mb-3" />
                  <p className="font-semibold text-[#1C1C1C]">No completed interviews yet</p>
                  <p className="text-sm text-[#6B6B6B] mt-1">Completed interviews will appear here with AI analysis</p>
                </div>
              ) : (
                <>
                  <div className="bg-white border border-[#E8E4DD] rounded-xl overflow-hidden shadow-sm">
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead>
                          <tr className="bg-[#F5F3EF]">
                            {['Candidate','Role','Date','Duration','AI Score','Actions'].map(h => (
                              <th key={h} className="text-left text-xs font-medium text-[#6B6B6B] uppercase tracking-wide px-5 py-3">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {completed.map(iv => {
                            const name = iv.candidateId?.name ?? 'Unknown'
                            const score = iv.aiScores?.overall ?? 0
                            return (
                              <tr key={iv._id} className="border-t border-[#E8E4DD] hover:bg-[#FAFAFA] transition-colors">
                                <td className="px-5 py-3.5">
                                  <div className="flex items-center gap-3">
                                    <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs font-semibold flex-shrink-0" style={{ backgroundColor: avatarBg(name) }}>
                                      {nameInitials(name)}
                                    </div>
                                    <span className="font-medium text-[#1C1C1C] text-sm">{name}</span>
                                  </div>
                                </td>
                                <td className="px-4 py-3.5 text-sm text-[#6B6B6B]">{iv.jobId?.title ?? '—'}</td>
                                <td className="px-4 py-3.5 text-sm text-[#6B6B6B]">{iv.completedAt ? fmtDate(iv.completedAt) : '—'}</td>
                                <td className="px-4 py-3.5 text-sm text-[#6B6B6B]">{iv.duration ? `${iv.duration} min` : '—'}</td>
                                <td className="px-4 py-3.5">
                                  {score > 0 ? (
                                    <><span className="text-sm font-semibold" style={{ color: scoreColor(score) }}>{score}</span><span className="text-xs text-[#9CA3AF]">/100</span></>
                                  ) : <span className="text-sm text-[#9CA3AF]">—</span>}
                                </td>
                                <td className="px-4 py-3.5">
                                  <div className="flex items-center gap-2">
                                    <button onClick={() => setReportTarget(iv)}
                                      className="flex items-center gap-1 text-xs border border-[#E8E4DD] text-[#6B6B6B] hover:text-[#1C1C1C] hover:bg-[#F5F3EF] px-2.5 py-1 rounded-lg transition-colors cursor-pointer">
                                      <FileText size={11} strokeWidth={1.5} />Report
                                    </button>
                                    <button onClick={() => setRecordingTarget(iv)}
                                      className="flex items-center gap-1 text-xs border border-[#E8E4DD] text-[#6B6B6B] hover:text-[#1C1C1C] hover:bg-[#F5F3EF] px-2.5 py-1 rounded-lg transition-colors cursor-pointer">
                                      <Play size={11} strokeWidth={1.5} />Recording
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Analysis card for latest scored interview */}
                  {(() => {
                    const latest = completed.find(i => i.aiScores)
                    if (!latest?.aiScores) return null
                    const name = latest.candidateId?.name ?? 'Unknown'
                    const sc = latest.aiScores
                    const scores = [
                      { label: 'Communication', score: sc.communication },
                      { label: 'Technical',      score: sc.technical },
                      { label: 'Behavioral',     score: sc.behavioral },
                      { label: 'Confidence',     score: sc.confidence },
                    ]
                    return (
                      <div className="bg-white border border-[#E8E4DD] rounded-xl p-6 shadow-sm">
                        <div className="flex items-start justify-between mb-6">
                          <div>
                            <h3 className="text-base font-semibold text-[#1C1C1C]">Interview Analysis — {name}</h3>
                            <p className="text-xs text-[#6B6B6B] mt-0.5">{latest.jobId?.title ?? '—'}{latest.completedAt ? ` · ${fmtDate(latest.completedAt)}` : ''}</p>
                          </div>
                          <button onClick={() => setReportTarget(latest)}
                            className="flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:text-[#115E59] transition-colors cursor-pointer">
                            View Full Report<ChevronRight size={12} strokeWidth={1.5} />
                          </button>
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
                          {scores.map(s => (
                            <div key={s.label} className="bg-[#F5F3EF] rounded-xl p-4 text-center">
                              <p className="text-2xl font-semibold text-[#0F766E]">{s.score}</p>
                              <p className="text-xs text-[#9CA3AF] mt-0.5">/ 100</p>
                              <p className="text-xs font-medium text-[#6B6B6B] mt-1">{s.label}</p>
                            </div>
                          ))}
                        </div>
                        <div className="space-y-2 mb-4">
                          {scores.map(s => (
                            <div key={s.label} className="flex items-center gap-3">
                              <div className="w-28 text-xs text-[#6B6B6B] text-right">{s.label}</div>
                              <div className="flex-1 h-1.5 bg-[#F5F3EF] rounded-full overflow-hidden">
                                <div className="h-full bg-[#0F766E] rounded-full transition-all duration-700" style={{ width: `${s.score}%` }} />
                              </div>
                              <div className="w-10 text-xs font-medium text-[#1C1C1C]">{s.score}%</div>
                            </div>
                          ))}
                        </div>
                        <div className="flex items-center gap-2 text-xs text-[#6B6B6B] pt-4 border-t border-[#E8E4DD]">
                          <MessageSquare size={13} strokeWidth={1.5} />
                          <span>Overall: <span className="font-semibold" style={{ color: scoreColor(sc.overall) }}>{sc.overall}/100</span></span>
                          {latest.duration && <><span className="mx-2">·</span><span>{latest.duration} min</span></>}
                        </div>
                      </div>
                    )
                  })()}
                </>
              )}
            </motion.div>
          )}

          {/* Pending Review */}
          {activeTab === 'pending' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-3">
              {pending.length === 0 ? (
                <div className="bg-white border border-[#E8E4DD] rounded-xl p-12 text-center shadow-sm">
                  <CheckCircle size={36} strokeWidth={1.5} className="text-[#16A34A] mx-auto mb-3" />
                  <p className="font-semibold text-[#1C1C1C]">All caught up!</p>
                  <p className="text-sm text-[#6B6B6B] mt-1">No interviews pending review</p>
                </div>
              ) : (
                pending.map((iv, i) => {
                  const name = iv.candidateId?.name ?? 'Unknown'
                  return (
                    <motion.div key={iv._id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.07 }}
                      className="bg-white border border-[#E8E4DD] rounded-xl p-5 hover:shadow-[0_2px_8px_0_rgba(0,0,0,0.05)] transition-shadow">
                      <div className="flex items-center justify-between gap-4 flex-wrap">
                        <div className="flex items-center gap-4">
                          <div className="w-11 h-11 rounded-xl flex items-center justify-center text-white text-sm font-semibold" style={{ backgroundColor: avatarBg(name) }}>
                            {nameInitials(name)}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-[#1C1C1C] text-sm">{name}</span>
                              <span className="text-xs bg-amber-50 text-[#D97706] px-2 py-0.5 rounded-md font-medium">Pending Review</span>
                            </div>
                            <p className="text-xs text-[#6B6B6B] mt-0.5">
                              {iv.jobId?.title ?? '—'}{iv.completedAt ? ` · ${fmtDate(iv.completedAt)}` : ''}{iv.duration ? ` · ${iv.duration} min` : ''}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-col gap-2">
                          <button
                            onClick={() => handleAiGrade(iv)}
                            disabled={aiGradingId === iv._id}
                            className="flex items-center gap-1.5 bg-[#F0FDFA] border border-[#99F6E4] text-[#0F766E] hover:bg-[#CCFBF1] px-3 py-1.5 rounded-lg transition-colors cursor-pointer text-xs font-medium disabled:opacity-50"
                          >
                            <Sparkles size={13} strokeWidth={1.5} />
                            {aiGradingId === iv._id ? 'Grading…' : 'AI Auto-Grade'}
                          </button>
                          <button onClick={() => openReviewModal(iv)}
                            className="flex items-center gap-1.5 bg-[#0F766E] hover:bg-[#115E59] text-white px-3 py-1.5 rounded-lg transition-colors cursor-pointer text-xs font-medium">
                            <FileText size={13} strokeWidth={1.5} />Review Report
                          </button>
                          <button onClick={() => setRecordingTarget(iv)}
                            className="flex items-center gap-1.5 border border-[#E8E4DD] text-[#6B6B6B] hover:bg-[#F5F3EF] px-3 py-1.5 rounded-lg transition-colors cursor-pointer text-xs">
                            <Play size={13} strokeWidth={1.5} />View Recording
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  )
                })
              )}
            </motion.div>
          )}
        </>
      )}

      {/* Schedule Modal */}
      <AnimatePresence>
        {showScheduleModal && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/20 z-50 flex items-center justify-center p-4"
            onClick={e => e.target === e.currentTarget && setShowScheduleModal(false)}>
            <motion.div initial={{ opacity: 0, scale: 0.97, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 12 }} transition={{ duration: 0.18 }}
              className="bg-white rounded-2xl border border-[#E8E4DD] shadow-[0_20px_60px_0_rgba(0,0,0,0.12)] w-full max-w-md">
              <div className="flex items-center justify-between px-6 py-5 border-b border-[#E8E4DD]">
                <h2 className="text-lg font-semibold text-[#1C1C1C]">Schedule Interview</h2>
                <button onClick={() => setShowScheduleModal(false)} className="p-2 hover:bg-[#F5F3EF] rounded-lg transition-colors cursor-pointer text-[#6B6B6B] hover:text-[#1C1C1C]">
                  <X size={18} strokeWidth={1.5} />
                </button>
              </div>
              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-[#1C1C1C] mb-1.5">Search Candidate</label>
                  <input value={candSearch} onChange={e => setCandSearch(e.target.value)} placeholder="Filter by name or job..."
                    className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm mb-2" />
                  <select value={selectedAppId} onChange={e => setSelectedAppId(e.target.value)}
                    className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm">
                    {filteredCandidates.length === 0 && <option value="">No candidate applications found</option>}
                    {filteredCandidates.map(c => (
                      <option key={c._id} value={c._id}>
                        {c.candidateId?.name ?? 'Unknown'} — {c.jobId?.title ?? 'Role'} ({c.stage})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#1C1C1C] mb-1.5">Interview Type</label>
                  <select value={schedType} onChange={e => setSchedType(e.target.value as typeof schedType)}
                    className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm text-[#1C1C1C]">
                    <option value="ai">AI Interview</option>
                    <option value="panel">Technical Panel</option>
                    <option value="human">HR Screen</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-[#1C1C1C] mb-1.5">Date</label>
                    <input type="date" value={schedDate} onChange={e => setSchedDate(e.target.value)}
                      className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm text-[#1C1C1C]" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#1C1C1C] mb-1.5">Time</label>
                    <input type="time" value={schedTime} onChange={e => setSchedTime(e.target.value)}
                      className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm text-[#1C1C1C]" />
                  </div>
                </div>
                {schedError && <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">{schedError}</p>}
                <div className="flex gap-3 pt-1">
                  <button onClick={() => setShowScheduleModal(false)} className="flex-1 border border-[#E8E4DD] text-[#6B6B6B] hover:bg-[#F5F3EF] py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer">Cancel</button>
                  <button onClick={handleScheduleSubmit} disabled={scheduling || !selectedAppId}
                    className="flex-1 bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer">
                    {scheduling ? 'Scheduling…' : 'Schedule'}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Reschedule Modal */}
      <AnimatePresence>
        {reschedTarget && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/20 z-50 flex items-center justify-center p-4"
            onClick={e => e.target === e.currentTarget && setReschedTarget(null)}>
            <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }}
              className="bg-white rounded-2xl border border-[#E8E4DD] shadow-xl w-full max-w-md p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#1C1C1C]">Reschedule Interview</h2>
                <button onClick={() => setReschedTarget(null)} className="p-1 hover:bg-[#F5F3EF] rounded cursor-pointer"><X size={16} /></button>
              </div>
              <p className="text-xs text-[#6B6B6B]">
                {reschedTarget.candidateId?.name ?? 'Candidate'} · {reschedTarget.jobId?.title ?? 'Role'}
              </p>
              <div>
                <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Interview Type</label>
                <select value={reschedType} onChange={e => setReschedType(e.target.value as typeof reschedType)}
                  className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm bg-white">
                  <option value="ai">AI Interview</option>
                  <option value="panel">Technical Panel</option>
                  <option value="human">HR Screen</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Date</label>
                  <input type="date" value={reschedDate} onChange={e => setReschedDate(e.target.value)}
                    className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Time</label>
                  <input type="time" value={reschedTime} onChange={e => setReschedTime(e.target.value)}
                    className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm" />
                </div>
              </div>
              <div className="flex items-center justify-between pt-2">
                <button onClick={handleCancelInterview} disabled={rescheduling}
                  className="text-xs font-medium text-[#DC2626] hover:underline cursor-pointer disabled:opacity-50">
                  Cancel Interview
                </button>
                <div className="flex gap-2">
                  <button onClick={() => setReschedTarget(null)} className="px-4 py-2 border border-[#E8E4DD] rounded-lg text-xs text-[#6B6B6B] cursor-pointer">Close</button>
                  <button onClick={handleRescheduleSave} disabled={rescheduling}
                    className="px-4 py-2 bg-[#0F766E] text-white rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50">
                    {rescheduling ? 'Saving…' : 'Save Schedule'}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Report Modal */}
      <AnimatePresence>
        {reportTarget && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/20 z-50 flex items-center justify-center p-4"
            onClick={e => e.target === e.currentTarget && setReportTarget(null)}>
            <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }}
              className="bg-white rounded-2xl border border-[#E8E4DD] shadow-xl w-full max-w-lg max-h-[85vh] flex flex-col">
              <div className="px-6 py-4 border-b border-[#E8E4DD] flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-[#1C1C1C]">Interview Report — {reportTarget.candidateId?.name ?? 'Candidate'}</h2>
                  <p className="text-xs text-[#6B6B6B]">{reportTarget.jobId?.title ?? 'Role'}</p>
                </div>
                <button onClick={() => setReportTarget(null)} className="p-1.5 hover:bg-[#F5F3EF] rounded-lg cursor-pointer"><X size={16} /></button>
              </div>
              <div className="p-6 space-y-4 overflow-y-auto flex-1">
                {reportTarget.aiScores && (
                  <div className="grid grid-cols-5 gap-2 text-center">
                    {[
                      ['Overall', reportTarget.aiScores.overall],
                      ['Comm.', reportTarget.aiScores.communication],
                      ['Tech', reportTarget.aiScores.technical],
                      ['Behav.', reportTarget.aiScores.behavioral],
                      ['Conf.', reportTarget.aiScores.confidence],
                    ].map(([label, val]) => (
                      <div key={String(label)} className="bg-[#FAF8F5] border border-[#E8E4DD] rounded-lg p-2.5">
                        <p className="text-base font-bold text-[#0F766E]">{val}</p>
                        <p className="text-[11px] text-[#6B6B6B]">{label}</p>
                      </div>
                    ))}
                  </div>
                )}
                {reportTarget.feedback && (
                  <div className="bg-[#F0FDFA] border border-[#CCFBF1] rounded-xl p-4">
                    <p className="text-xs font-semibold text-[#0F766E] mb-1">Interviewer Feedback</p>
                    <p className="text-xs text-[#1C1C1C] leading-relaxed">{reportTarget.feedback}</p>
                  </div>
                )}
                {reportTarget.questions && reportTarget.questions.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-[#1C1C1C] mb-2">Questions Asked</p>
                    <div className="space-y-2">
                      {reportTarget.questions.map((q, idx) => (
                        <div key={q.id || idx} className="bg-[#FAF8F5] border border-[#E8E4DD] rounded-lg p-3 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-medium text-[#1C1C1C]">{idx + 1}. {q.text}</p>
                            {typeof q.score === 'number' && (
                              <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-white border border-[#E8E4DD] flex-shrink-0" style={{ color: scoreColor(q.score) }}>
                                {q.score}/100
                              </span>
                            )}
                          </div>
                          {q.answer && <p className="text-[#6B6B6B] mt-1">{q.answer}</p>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <div className="px-6 py-4 border-t border-[#E8E4DD] flex items-center justify-between gap-2">
                <Link href={`/proctoring/${reportTarget._id}`}
                  className="flex items-center gap-1.5 text-xs font-medium text-[#0F766E] hover:underline">
                  <Shield size={13} />Open Proctoring Report
                </Link>
                <button onClick={() => setReportTarget(null)} className="px-4 py-2 border border-[#E8E4DD] rounded-lg text-xs font-medium text-[#6B6B6B] cursor-pointer">Close</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Recording Modal */}
      <AnimatePresence>
        {recordingTarget && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/20 z-50 flex items-center justify-center p-4"
            onClick={e => e.target === e.currentTarget && setRecordingTarget(null)}>
            <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }}
              className="bg-white rounded-2xl border border-[#E8E4DD] shadow-xl w-full max-w-lg p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#1C1C1C]">Interview Recording — {recordingTarget.candidateId?.name ?? 'Candidate'}</h2>
                <button onClick={() => setRecordingTarget(null)} className="p-1.5 hover:bg-[#F5F3EF] rounded-lg cursor-pointer"><X size={16} /></button>
              </div>
              {recordingTarget.recordingUrl ? (
                <video controls src={recordingTarget.recordingUrl} className="w-full rounded-xl bg-black aspect-video" />
              ) : (
                <div className="aspect-video bg-[#1C1C1C] rounded-xl flex flex-col items-center justify-center text-white/70 p-6 text-center">
                  <Video size={32} className="mb-2 text-white/40" />
                  <p className="text-sm font-medium text-white">No video file attached</p>
                  <p className="text-xs text-white/60 mt-1">
                    Session duration: {recordingTarget.duration ? `${recordingTarget.duration} min` : 'Not recorded'}
                  </p>
                </div>
              )}
              {recordingTarget.feedback && (
                <p className="text-xs text-[#6B6B6B] bg-[#FAF8F5] border border-[#E8E4DD] rounded-lg p-3">{recordingTarget.feedback}</p>
              )}
              <div className="flex justify-end">
                <button onClick={() => setRecordingTarget(null)} className="px-4 py-2 border border-[#E8E4DD] rounded-lg text-xs font-medium text-[#6B6B6B] cursor-pointer">Close</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Review & Score Modal */}
      <AnimatePresence>
        {reviewTarget && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/20 z-50 flex items-center justify-center p-4"
            onClick={e => e.target === e.currentTarget && setReviewTarget(null)}>
            <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }}
              className="bg-white rounded-2xl border border-[#E8E4DD] shadow-xl w-full max-w-md p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#1C1C1C]">Review Interview</h2>
                <button onClick={() => setReviewTarget(null)} className="p-1.5 hover:bg-[#F5F3EF] rounded-lg cursor-pointer"><X size={16} /></button>
              </div>
              <p className="text-xs text-[#6B6B6B]">
                Score <strong>{reviewTarget.candidateId?.name ?? 'Candidate'}</strong> for {reviewTarget.jobId?.title ?? 'Role'}
              </p>
              <div className="space-y-3">
                {(['communication', 'technical', 'behavioral', 'confidence'] as const).map(key => (
                  <div key={key}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="capitalize text-[#1C1C1C] font-medium">{key}</span>
                      <span className="font-semibold text-[#0F766E]">{revScores[key]}/100</span>
                    </div>
                    <input type="range" min={0} max={100} value={revScores[key]}
                      onChange={e => setRevScores(p => ({ ...p, [key]: Number(e.target.value) }))}
                      className="w-full accent-[#0F766E] cursor-pointer" />
                  </div>
                ))}
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Feedback</label>
                <textarea rows={3} value={revFeedback} onChange={e => setRevFeedback(e.target.value)}
                  placeholder="Enter interview evaluation notes..."
                  className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-xs resize-none" />
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  onClick={() => reviewTarget && handleAiGrade(reviewTarget)}
                  disabled={aiGradingId === reviewTarget._id}
                  className="flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:underline cursor-pointer disabled:opacity-50"
                >
                  <Sparkles size={12} />{aiGradingId === reviewTarget._id ? 'AI Grading…' : 'AI Auto-Grade'}
                </button>
                <div className="flex gap-2">
                  <button onClick={() => setReviewTarget(null)} className="px-4 py-2 border border-[#E8E4DD] rounded-lg text-xs text-[#6B6B6B] cursor-pointer">Cancel</button>
                  <button onClick={handleReviewSubmit} disabled={submittingReview}
                    className="px-4 py-2 bg-[#0F766E] text-white rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50">
                    {submittingReview ? 'Saving…' : 'Submit Review'}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
