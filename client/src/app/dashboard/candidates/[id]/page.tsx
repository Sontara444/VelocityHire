'use client'

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ArrowLeft, Mail, Briefcase, Download,
  Calendar, CheckCircle, AlertTriangle, FileText, Video,
  Shield, MessageSquare, Play, Clock,
  GraduationCap, Activity, TrendingUp, Award,
  XCircle, Star, ChevronDown, X, Send,
} from 'lucide-react'
import Link from 'next/link'
import {
  RadarChart, Radar, PolarGrid, PolarAngleAxis,
  ResponsiveContainer,
} from 'recharts'
import { apiFetch } from '@/lib/api'
import { useAutoRefresh } from '@/lib/useAutoRefresh'
import { formatPrefDate } from '@/lib/preferences'

// ─── Types ─────────────────────────────────────────────────────────────────────

interface ApiReport {
  application: {
    _id: string
    candidateId: { _id: string; name: string; email: string; avatar?: string; createdAt: string }
    jobId: { _id: string; title: string; department: string; location: string; type: string; skills?: string[] }
    assessmentId?: { _id: string; title: string; type: string; passingScore: number; timeLimit: number } | null
    stage: string
    assessmentStatus?: 'not_started' | 'in_progress' | 'completed' | null
    assessmentAssignedAt?: string
    assessmentStartedAt?: string
    assessmentCompletedAt?: string
    scores: { resume?: number; assessment?: number; interview?: number; overall?: number }
    aiAnalysis?: { recommendation: string; strengths: string[]; weaknesses: string[]; risks: string[]; fitScore: number }
    notes: { _id: string; recruiterId: { _id: string; name: string } | null; content: string; createdAt: string }[]
    stageHistory: { stage: string; changedAt: string; changedBy: { name: string } | null }[]
    resumeUrl?: string
    resumeText?: string
    resumeFilename?: string
    coverLetter?: string
    createdAt: string
    updatedAt: string
  }
  assessmentStatus?: 'not_started' | 'in_progress' | 'completed' | null
  scores: { resume?: number; assessment?: number; interview?: number; overall?: number }
  aiAnalysis?: { recommendation: string; strengths: string[]; weaknesses: string[]; risks: string[]; fitScore: number }
  stageHistory: { stage: string; changedAt: string; changedBy: { name: string } | null }[]
  interview?: {
    _id: string
    type: string
    status: string
    scheduledAt?: string
    duration?: number
    recordingUrl?: string
    transcriptUrl?: string
    feedback?: string
    questions?: Array<{ id: string; text: string; answer?: string; score?: number }>
    aiScores?: { communication: number; technical: number; behavioral: number; overall: number; confidence: number }
    proctoringReport?: {
      riskScore: number; riskLevel: string; faceDetectionRate: number
      tabSwitches: number; events: { time: number; event: string; severity: string }[]
      identityVerified: boolean
    }
    proctoringStatus?: string
    completedAt?: string
  } | null
}

// ─── Constants ─────────────────────────────────────────────────────────────────

const STAGE_COLORS: Record<string, { color: string; bg: string }> = {
  applied:     { color: '#6B6B6B', bg: '#F5F3EF' },
  screened:    { color: '#2563EB', bg: '#EFF6FF' },
  assessment:  { color: '#D97706', bg: '#FFFBEB' },
  interview:   { color: '#7C3AED', bg: '#F5F3FF' },
  shortlisted: { color: '#0F766E', bg: '#F0FDFA' },
  hired:       { color: '#16A34A', bg: '#F0FDF4' },
  rejected:    { color: '#DC2626', bg: '#FEF2F2' },
}

const STAGE_ORDER = ['applied','screened','assessment','interview','shortlisted','hired']

const TABS = [
  { id: 'overview',   label: 'Overview',    icon: TrendingUp  },
  { id: 'assessment', label: 'Assessment',  icon: Award       },
  { id: 'interview',  label: 'Interview',   icon: Video       },
  { id: 'proctoring', label: 'Proctoring',  icon: Shield      },
  { id: 'notes',      label: 'Notes',       icon: MessageSquare},
]

// ─── Helpers ──────────────────────────────────────────────────────────────────

function nameInitials(name: string) {
  return name.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase()
}
function fmtDate(d: string) {
  return formatPrefDate(d)
}
function scoreColor(s: number) {
  if (s >= 80) return '#16A34A'; if (s >= 60) return '#D97706'; return '#DC2626'
}

function Skeleton({ className }: { className?: string }) {
  return <div className={`bg-[#F0EDE8] animate-pulse rounded ${className ?? ''}`} />
}

function ScoreMiniBar({ label, score }: { label: string; score: number }) {
  return (
    <div className="mb-3">
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs text-[#6B6B6B]">{label}</span>
        <span className="text-xs font-medium text-[#1C1C1C]">{score}/100</span>
      </div>
      <div className="h-1.5 bg-[#F5F3EF] rounded-full overflow-hidden">
        <div className="h-full bg-[#0F766E] rounded-full transition-all duration-700" style={{ width: `${score}%` }} />
      </div>
    </div>
  )
}

// ─── Stage Actions ─────────────────────────────────────────────────────────────

interface ActiveAssessmentOption {
  _id: string
  title: string
  type: string
  jobId?: { _id: string } | string | null
  isActive: boolean
}

function StageActions({
  appId,
  candidateId,
  candidateName,
  jobId,
  jobTitle,
  currentStage,
  onActionComplete,
}: {
  appId: string
  candidateId: string
  candidateName: string
  jobId: string
  jobTitle: string
  currentStage: string
  onActionComplete: (stage: string, notice?: string, devLink?: string) => void
}) {
  const [loading, setLoading] = useState<string | null>(null)
  const [actionError, setActionError] = useState('')

  // Send Assessment modal state
  const [assessOpen, setAssessOpen] = useState(false)
  const [assessments, setAssessments] = useState<ActiveAssessmentOption[]>([])
  const [loadingAssessments, setLoadingAssessments] = useState(false)
  const [selectedAssessId, setSelectedAssessId] = useState('')

  // Schedule Interview modal state
  const [ivOpen, setIvOpen] = useState(false)
  const [ivType, setIvType] = useState<'ai' | 'human' | 'panel'>('ai')
  const [ivDate, setIvDate] = useState('')
  const [ivTime, setIvTime] = useState('10:00')

  const changeStage = async (stage: string) => {
    setLoading(stage)
    setActionError('')
    try {
      await apiFetch(`/api/candidates/${appId}/stage`, {
        method: 'PATCH',
        body: JSON.stringify({ stage }),
      })
      onActionComplete(stage)
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Failed to update stage')
    } finally {
      setLoading(null)
    }
  }

  const openAssessmentModal = async () => {
    setActionError('')
    setAssessOpen(true)
    setLoadingAssessments(true)
    try {
      const res = await apiFetch<{ success: boolean; data: ActiveAssessmentOption[] }>('/api/assessments?limit=50')
      const active = res.data.filter(a => a.isActive)
      setAssessments(active)
      const jobMatch = active.find(a => {
        const linkedId = typeof a.jobId === 'object' && a.jobId ? a.jobId._id : a.jobId
        return linkedId === jobId
      })
      setSelectedAssessId(jobMatch?._id ?? active[0]?._id ?? '')
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Failed to load assessments')
    } finally {
      setLoadingAssessments(false)
    }
  }

  const handleAssignSubmit = async () => {
    if (!selectedAssessId) return
    setLoading('assessment')
    setActionError('')
    try {
      const res = await apiFetch<{
        success: boolean
        data?: { emailSent?: boolean; alreadyInvited?: boolean; devAssessmentUrl?: string }
      }>(`/api/assessments/${selectedAssessId}/assign`, {
        method: 'POST',
        body: JSON.stringify({ applicationId: appId }),
      })
      setAssessOpen(false)
      const msg = res.data?.alreadyInvited
        ? 'Assessment invitation was already emailed to this candidate.'
        : res.data?.emailSent
          ? 'Assessment assigned and invitation email sent.'
          : 'Assessment assigned.'
      onActionComplete('assessment', msg, res.data?.devAssessmentUrl)
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Failed to assign assessment')
    } finally {
      setLoading(null)
    }
  }

  const handleScheduleInterview = async () => {
    setLoading('interview')
    setActionError('')
    try {
      const scheduledAt = ivDate
        ? new Date(`${ivDate}T${ivTime || '10:00'}:00`).toISOString()
        : undefined
      await apiFetch('/api/interviews', {
        method: 'POST',
        body: JSON.stringify({
          applicationId: appId,
          candidateId,
          jobId,
          type: ivType,
          ...(scheduledAt ? { scheduledAt } : {}),
        }),
      })
      setIvOpen(false)
      onActionComplete('interview', 'Interview scheduled and invite email sent.')
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Failed to schedule interview')
    } finally {
      setLoading(null)
    }
  }

  const idx = STAGE_ORDER.indexOf(currentStage)
  const nextStage = idx >= 0 && idx < STAGE_ORDER.length - 1 ? STAGE_ORDER[idx + 1] : null

  const STAGE_LABELS: Record<string, string> = {
    screened: 'Mark Screened', assessment: 'Send Assessment',
    interview: 'Schedule Interview', shortlisted: 'Move to Shortlist',
    hired: 'Mark Hired',
  }

  const handlePrimaryClick = () => {
    if (nextStage === 'assessment') {
      void openAssessmentModal()
      return
    }
    if (nextStage === 'interview') {
      setActionError('')
      setIvOpen(true)
      return
    }
    if (nextStage) {
      void changeStage(nextStage)
    }
  }

  return (
    <div className="space-y-2">
      {nextStage && nextStage !== 'hired' && (
        <button
          onClick={handlePrimaryClick}
          disabled={!!loading}
          className="w-full bg-[#0F766E] text-white hover:bg-[#115E59] rounded-lg py-2 text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
        >
          {loading === nextStage
            ? <div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
            : nextStage === 'assessment'
              ? <Send className="w-4 h-4" strokeWidth={1.5} />
              : <Calendar className="w-4 h-4" strokeWidth={1.5} />}
          {STAGE_LABELS[nextStage] ?? `Move to ${nextStage}`}
        </button>
      )}
      {currentStage === 'shortlisted' && (
        <button
          onClick={() => changeStage('hired')}
          disabled={!!loading}
          className="w-full bg-[#16A34A] text-white hover:bg-[#15803D] rounded-lg py-2 text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
        >
          {loading === 'hired'
            ? <div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
            : <Award className="w-4 h-4" strokeWidth={1.5} />}
          Mark as Hired
        </button>
      )}
      {currentStage !== 'rejected' && (
        <button
          onClick={() => changeStage('rejected')}
          disabled={!!loading}
          className="w-full bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] rounded-lg py-2 text-sm font-medium flex items-center justify-center gap-2 hover:bg-[#FEE2E2] transition-colors cursor-pointer disabled:opacity-50"
        >
          {loading === 'rejected'
            ? <div className="w-4 h-4 rounded-full border-2 border-red-200 border-t-[#DC2626] animate-spin" />
            : <XCircle className="w-4 h-4" strokeWidth={1.5} />}
          Reject
        </button>
      )}
      {actionError && !assessOpen && !ivOpen && (
        <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-2.5 py-1.5">
          {actionError}
        </p>
      )}

      {/* Send Assessment Modal */}
      <AnimatePresence>
        {assessOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/25 z-50 flex items-center justify-center p-4"
            onClick={e => e.target === e.currentTarget && setAssessOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              className="bg-white rounded-2xl border border-[#E8E4DD] shadow-xl max-w-sm w-full p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#1C1C1C]">Send Assessment</h3>
                <button onClick={() => setAssessOpen(false)} className="p-1 hover:bg-[#F5F3EF] rounded cursor-pointer">
                  <X size={16} />
                </button>
              </div>
              <p className="text-xs text-[#6B6B6B]">
                Assign an assessment to <strong>{candidateName}</strong> ({jobTitle}). An invitation email with a Start Assessment link will be sent.
              </p>
              {loadingAssessments ? (
                <div className="py-4 text-center text-xs text-[#6B6B6B]">Loading assessments…</div>
              ) : assessments.length === 0 ? (
                <div className="bg-[#FAF8F5] border border-[#E8E4DD] rounded-lg p-3 text-xs text-[#6B6B6B] space-y-2">
                  <p>No active assessments found. Create one first to send an invitation email.</p>
                  <Link href="/dashboard/assessments" className="inline-block font-medium text-[#0F766E] hover:underline">
                    Go to Assessments →
                  </Link>
                </div>
              ) : (
                <select
                  value={selectedAssessId}
                  onChange={e => setSelectedAssessId(e.target.value)}
                  className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm bg-white"
                >
                  {assessments.map(a => (
                    <option key={a._id} value={a._id}>
                      {a.title} ({a.type.toUpperCase()})
                    </option>
                  ))}
                </select>
              )}
              {actionError && (
                <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                  {actionError}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setAssessOpen(false)}
                  className="px-4 py-2 border border-[#E8E4DD] rounded-lg text-xs text-[#6B6B6B] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAssignSubmit}
                  disabled={loading === 'assessment' || !selectedAssessId || loadingAssessments}
                  className="px-4 py-2 bg-[#0F766E] hover:bg-[#115E59] text-white rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  {loading === 'assessment' ? 'Sending…' : 'Assign & Send Email'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Schedule Interview Modal */}
      <AnimatePresence>
        {ivOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/25 z-50 flex items-center justify-center p-4"
            onClick={e => e.target === e.currentTarget && setIvOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              className="bg-white rounded-2xl border border-[#E8E4DD] shadow-xl max-w-sm w-full p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#1C1C1C]">Schedule Interview</h3>
                <button onClick={() => setIvOpen(false)} className="p-1 hover:bg-[#F5F3EF] rounded cursor-pointer">
                  <X size={16} />
                </button>
              </div>
              <p className="text-xs text-[#6B6B6B]">
                {candidateName} · {jobTitle}
              </p>
              <div>
                <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Type</label>
                <select
                  value={ivType}
                  onChange={e => setIvType(e.target.value as typeof ivType)}
                  className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm bg-white"
                >
                  <option value="ai">AI Interview</option>
                  <option value="human">HR Screen</option>
                  <option value="panel">Technical Panel</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Date</label>
                  <input
                    type="date"
                    value={ivDate}
                    onChange={e => setIvDate(e.target.value)}
                    className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Time</label>
                  <input
                    type="time"
                    value={ivTime}
                    onChange={e => setIvTime(e.target.value)}
                    className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>
              {actionError && (
                <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                  {actionError}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setIvOpen(false)}
                  className="px-4 py-2 border border-[#E8E4DD] rounded-lg text-xs text-[#6B6B6B] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleScheduleInterview}
                  disabled={loading === 'interview'}
                  className="px-4 py-2 bg-[#0F766E] hover:bg-[#115E59] text-white rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  {loading === 'interview' ? 'Scheduling…' : 'Schedule'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Tab: Overview ─────────────────────────────────────────────────────────────

function OverviewTab({ report }: { report: ApiReport }) {
  const ai = report.aiAnalysis
  const hasAi = Boolean(ai && typeof ai.fitScore === 'number')
  const scores = report.scores

  const radarData = [
    { skill: 'Resume',      score: scores.resume      ?? 0 },
    { skill: 'Assessment',  score: scores.assessment  ?? 0 },
    { skill: 'Interview',   score: scores.interview   ?? 0 },
    { skill: 'Comm.',       score: report.interview?.aiScores?.communication ?? 0 },
    { skill: 'Behavioral',  score: report.interview?.aiScores?.behavioral    ?? 0 },
    { skill: 'Technical',   score: report.interview?.aiScores?.technical     ?? 0 },
  ].filter(d => d.score > 0)

  return (
    <div className="space-y-4">
      {hasAi && ai ? (
        <div className={`border rounded-xl p-5 ${ai.fitScore >= 75 ? 'bg-[#F0FDFA] border-[#99F6E4]' : 'bg-[#FFFBEB] border-[#FDE68A]'}`}>
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className={`text-sm font-medium mb-1 ${ai.fitScore >= 75 ? 'text-[#0F766E]' : 'text-[#D97706]'}`}>
                AI Recommendation
              </p>
              <p className="text-[#6B6B6B] text-xs leading-relaxed">
                {ai.recommendation || 'AI evaluation score updated from screening/ranking.'}
              </p>
            </div>
            <span className={`flex-shrink-0 text-xs font-semibold px-3 py-1.5 bg-white border rounded-full whitespace-nowrap ${ai.fitScore >= 75 ? 'border-[#99F6E4] text-[#0F766E]' : 'border-[#FDE68A] text-[#D97706]'}`}>
              AI Fit: {ai.fitScore}/100
            </span>
          </div>
        </div>
      ) : (
        <div className="bg-[#F5F3EF] border border-[#E8E4DD] rounded-xl p-4 text-sm text-[#6B6B6B]">
          AI resume screening has not been run for this candidate yet.
        </div>
      )}

      {hasAi && ai && (ai.strengths?.length > 0 || ai.weaknesses?.length > 0) && (
        <div className="grid grid-cols-2 gap-4">
          {ai.strengths.length > 0 && (
            <div className="bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm">
              <h3 className="text-sm font-semibold text-[#1C1C1C] mb-3 flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-[#16A34A]" strokeWidth={1.5} />Strengths
              </h3>
              <ul className="space-y-2">
                {ai.strengths.map((s, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <CheckCircle className="w-3.5 h-3.5 text-[#16A34A] mt-0.5 flex-shrink-0" strokeWidth={1.5} />
                    <span className="text-xs text-[#6B6B6B] leading-relaxed">{s}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {ai.weaknesses.length > 0 && (
            <div className="bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm">
              <h3 className="text-sm font-semibold text-[#1C1C1C] mb-3 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#D97706]" strokeWidth={1.5} />Areas to Explore
              </h3>
              <ul className="space-y-2">
                {ai.weaknesses.map((w, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 text-[#D97706] mt-0.5 flex-shrink-0" strokeWidth={1.5} />
                    <span className="text-xs text-[#6B6B6B] leading-relaxed">{w}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {radarData.length >= 3 && (
        <div className="bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-[#1C1C1C] mb-4">Score Breakdown</h3>
          <ResponsiveContainer width="100%" height={240}>
            <RadarChart data={radarData} margin={{ top: 10, right: 30, bottom: 10, left: 30 }}>
              <PolarGrid stroke="#E8E4DD" />
              <PolarAngleAxis dataKey="skill" tick={{ fill: '#6B6B6B', fontSize: 11 }} />
              <Radar name="Score" dataKey="score" stroke="#0F766E" fill="#0F766E" fillOpacity={0.12} strokeWidth={1.5} />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Parsed Resume / Cover Letter */}
      {(report.application.resumeText || report.application.coverLetter) && (
        <div className="bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#1C1C1C] flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#0F766E]" strokeWidth={1.5} />
              {report.application.resumeFilename
                ? `Resume — ${report.application.resumeFilename}`
                : 'Resume & Application Summary'}
            </h3>
            {report.application.resumeUrl && (
              <a
                href={report.application.resumeUrl}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-medium text-[#0F766E] hover:underline"
              >
                Open File →
              </a>
            )}
          </div>
          {report.application.coverLetter && (
            <div className="bg-[#FAF8F5] border border-[#E8E4DD] rounded-lg p-3">
              <p className="text-[11px] font-medium text-[#6B6B6B] uppercase tracking-wide mb-1">Cover Letter</p>
              <p className="text-xs text-[#1C1C1C] leading-relaxed whitespace-pre-line">{report.application.coverLetter}</p>
            </div>
          )}
          {report.application.resumeText && (
            <div>
              <p className="text-[11px] font-medium text-[#6B6B6B] uppercase tracking-wide mb-1">Extracted Resume Text</p>
              <pre className="text-xs text-[#6B6B6B] bg-[#FAF8F5] border border-[#E8E4DD] rounded-lg p-3 max-h-64 overflow-y-auto whitespace-pre-wrap font-sans leading-relaxed">
                {report.application.resumeText}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* Stage History */}
      {report.stageHistory.length > 0 && (
        <div className="bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-[#1C1C1C] mb-4 flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#0F766E]" strokeWidth={1.5} />Stage History
          </h3>
          <div className="relative pl-4 border-l border-[#E8E4DD] space-y-3">
            {report.stageHistory.map((h, i) => (
              <div key={i} className="relative">
                <div className="absolute -left-[17px] top-1 w-2.5 h-2.5 rounded-full bg-[#0F766E] border-2 border-white" />
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-medium text-[#1C1C1C] capitalize">{h.stage}</span>
                  <span className="text-xs text-[#9CA3AF]">·</span>
                  <span className="text-xs text-[#9CA3AF]">{fmtDate(h.changedAt)}</span>
                  {h.changedBy && <span className="text-xs text-[#9CA3AF]">by {h.changedBy.name}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Tab: Assessment ───────────────────────────────────────────────────────────

function AssessmentTab({ report }: { report: ApiReport }) {
  const score = report.scores.assessment
  const status = report.assessmentStatus ?? report.application.assessmentStatus
  const assignedAssessment = report.application.assessmentId
  const passingScore = assignedAssessment?.passingScore ?? 70

  if (score == null) {
    const isInProgress = status === 'in_progress'
    const isNotStarted = status === 'not_started' || report.application.stage === 'assessment'
    const badgeStyle = isInProgress
      ? 'bg-[#EFF6FF] text-[#2563EB] border-[#BFDBFE]'
      : isNotStarted
        ? 'bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]'
        : 'bg-[#F5F3EF] text-[#6B6B6B] border-[#E8E4DD]'
    const badgeLabel = isInProgress
      ? 'In Progress'
      : isNotStarted
        ? 'Not Started'
        : 'Not Assigned'

    return (
      <div className="bg-white border border-[#E8E4DD] rounded-xl p-10 text-center shadow-sm">
        <Award className="w-10 h-10 text-[#D1C9BB] mx-auto mb-3" strokeWidth={1.5} />
        <div className="mb-2">
          <span className={`inline-block text-xs font-medium px-2.5 py-1 rounded-full border ${badgeStyle}`}>
            {badgeLabel}
          </span>
        </div>
        <p className="font-semibold text-[#1C1C1C]">
          {isInProgress
            ? 'Candidate has started the assessment'
            : isNotStarted
              ? 'Assessment assigned — waiting for candidate'
              : 'Assessment not yet assigned'}
        </p>
        {assignedAssessment && (
          <p className="text-xs text-[#6B6B6B] mt-1">
            {assignedAssessment.title} · {assignedAssessment.type.toUpperCase()} · {assignedAssessment.timeLimit} min
          </p>
        )}
        <p className="text-xs text-[#9CA3AF] mt-2">
          {isInProgress && report.application.assessmentStartedAt
            ? `Started ${fmtDate(report.application.assessmentStartedAt)}`
            : isNotStarted && report.application.assessmentAssignedAt
              ? `Sent ${fmtDate(report.application.assessmentAssignedAt)}`
              : 'Assign an assessment from Assessments or the Candidates pipeline'}
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm">
        <div className="flex items-center justify-between mb-5 flex-wrap gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#1C1C1C] flex items-center gap-2">
              <Award className="w-4 h-4 text-[#0F766E]" strokeWidth={1.5} />
              {assignedAssessment?.title ?? 'Assessment Results'}
            </h3>
            {report.application.assessmentCompletedAt && (
              <p className="text-[11px] text-[#9CA3AF] mt-0.5">
                Completed {fmtDate(report.application.assessmentCompletedAt)}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-[#F0FDF4] text-[#16A34A] border border-[#BBF7D0]">
              Completed
            </span>
            <span className={`flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border ${score >= passingScore ? 'text-[#16A34A] bg-[#F0FDF4] border-[#BBF7D0]' : 'text-[#DC2626] bg-[#FEF2F2] border-[#FECACA]'}`}>
              <CheckCircle className="w-3.5 h-3.5" strokeWidth={1.5} />
              {score >= passingScore ? 'Passed' : 'Did not pass'}
            </span>
          </div>
        </div>
        <div className="flex items-stretch gap-0 bg-[#F5F3EF] rounded-xl overflow-hidden border border-[#E8E4DD]">
          <div className="flex-1 text-center p-5">
            <p className="text-3xl font-bold" style={{ color: scoreColor(score) }}>{score}</p>
            <p className="text-xs text-[#6B6B6B] mt-1">Score</p>
          </div>
          <div className="w-px bg-[#E8E4DD]" />
          <div className="flex-1 text-center p-5">
            <p className="text-2xl font-bold text-[#1C1C1C]">{passingScore}%</p>
            <p className="text-xs text-[#6B6B6B] mt-1">Passing Score</p>
          </div>
          <div className="w-px bg-[#E8E4DD]" />
          <div className="flex-1 text-center p-5">
            <p className="text-2xl font-bold text-[#1C1C1C]">{score >= passingScore ? 'Pass' : 'Fail'}</p>
            <p className="text-xs text-[#6B6B6B] mt-1">Result</p>
          </div>
        </div>
      </div>
      <div className="bg-[#F0FDFA] border border-[#CCFBF1] rounded-xl p-4">
        <p className="text-sm text-[#0F766E]">Assessment completed for <strong>{report.application.jobId.title}</strong></p>
      </div>
    </div>
  )
}

// ─── Tab: Interview ────────────────────────────────────────────────────────────

function InterviewTab({ report }: { report: ApiReport }) {
  const iv = report.interview

  if (!iv || iv.status !== 'completed') {
    return (
      <div className="bg-white border border-[#E8E4DD] rounded-xl p-12 text-center shadow-sm">
        <Video className="w-10 h-10 text-[#D1C9BB] mx-auto mb-3" strokeWidth={1.5} />
        <p className="font-semibold text-[#1C1C1C]">
          {iv ? 'Interview scheduled — not yet completed' : 'No interview completed yet'}
        </p>
        <p className="text-sm text-[#6B6B6B] mt-1">Results will appear here after the interview is finished</p>
      </div>
    )
  }

  const scores = iv.aiScores
  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-[#1C1C1C] flex items-center gap-2">
            <Video className="w-4 h-4 text-[#0F766E]" strokeWidth={1.5} />Interview Recording &amp; Summary
          </h3>
          <Link href={`/proctoring/${iv._id}`} className="text-xs font-medium text-[#0F766E] hover:underline">
            Proctoring Report →
          </Link>
        </div>
        {iv.recordingUrl ? (
          <video controls src={iv.recordingUrl} className="w-full rounded-xl bg-black aspect-video mb-3" />
        ) : (
          <div className="relative bg-[#1C1C1C] rounded-xl overflow-hidden aspect-video flex flex-col items-center justify-center mb-3 text-center px-6">
            <div className="w-12 h-12 rounded-full bg-white/10 border border-white/20 flex items-center justify-center mb-2">
              <Play className="w-5 h-5 text-white/70 ml-0.5" strokeWidth={1.5} />
            </div>
            <p className="text-xs text-white/80 font-medium">No external video recording URL attached</p>
            <p className="text-[11px] text-white/50 mt-0.5">Review AI scores and interviewer feedback below</p>
          </div>
        )}
        <div className="flex items-center gap-4 text-xs text-[#6B6B6B]">
          {iv.duration && <span className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5 text-[#9CA3AF]" strokeWidth={1.5} />{iv.duration} min</span>}
          {iv.completedAt && <span className="flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5 text-[#9CA3AF]" strokeWidth={1.5} />{fmtDate(iv.completedAt)}</span>}
          <span className="capitalize text-[#6B6B6B]">{iv.type} interview</span>
        </div>
        {iv.feedback && (
          <div className="mt-4 pt-4 border-t border-[#F5F3EF]">
            <p className="text-xs font-semibold text-[#1C1C1C] mb-1">Interviewer Feedback</p>
            <p className="text-xs text-[#6B6B6B] leading-relaxed">{iv.feedback}</p>
          </div>
        )}
      </div>

      {scores && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            ['Communication', scores.communication],
            ['Technical',     scores.technical],
            ['Behavioral',    scores.behavioral],
            ['Confidence',    scores.confidence],
          ].map(([label, val]) => (
            <div key={label as string} className="bg-white border border-[#E8E4DD] rounded-xl p-4 shadow-sm text-center">
              <p className="text-2xl font-bold" style={{ color: scoreColor(val as number) }}>{val as number}</p>
              <p className="text-xs text-[#6B6B6B] mt-1">{label as string}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Tab: Proctoring ───────────────────────────────────────────────────────────

function ProctoringTab({ report }: { report: ApiReport }) {
  const pr = report.interview?.proctoringReport

  if (!pr) {
    return (
      <div className="bg-white border border-[#E8E4DD] rounded-xl p-12 text-center shadow-sm">
        <Shield className="w-10 h-10 text-[#D1C9BB] mx-auto mb-3" strokeWidth={1.5} />
        <p className="font-semibold text-[#1C1C1C]">No proctoring data available</p>
        <p className="text-sm text-[#6B6B6B] mt-1">Proctoring data is generated after an AI interview completes</p>
      </div>
    )
  }

  const isLowRisk = pr.riskLevel === 'low'
  return (
    <div className="space-y-4">
      <div className={`border rounded-xl p-5 ${isLowRisk ? 'bg-[#F0FDF4] border-[#BBF7D0]' : 'bg-[#FFFBEB] border-[#FDE68A]'}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${isLowRisk ? 'bg-[#DCFCE7] border border-[#86EFAC]' : 'bg-[#FEF3C7] border border-[#FCD34D]'}`}>
              <Shield className={`w-5 h-5 ${isLowRisk ? 'text-[#16A34A]' : 'text-[#D97706]'}`} strokeWidth={1.5} />
            </div>
            <div>
              <p className={`text-sm font-semibold ${isLowRisk ? 'text-[#16A34A]' : 'text-[#D97706]'}`}>
                {isLowRisk ? 'No Integrity Concerns Detected' : 'Some concerns flagged'}
              </p>
              <p className="text-xs text-[#6B6B6B] mt-0.5">Identity verified: {pr.identityVerified ? 'Yes' : 'No'}</p>
            </div>
          </div>
          <span className={`text-xs font-semibold px-3 py-1.5 bg-white border rounded-full uppercase tracking-wide ${isLowRisk ? 'border-[#BBF7D0] text-[#16A34A]' : 'border-[#FDE68A] text-[#D97706]'}`}>
            {pr.riskLevel.toUpperCase()} RISK
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {[
          { label: 'Camera Presence', value: `${pr.faceDetectionRate}%`, icon: Activity,   color: pr.faceDetectionRate >= 85 ? '#16A34A' : '#D97706' },
          { label: 'Tab Switches',    value: String(pr.tabSwitches),     icon: Activity,   color: pr.tabSwitches === 0 ? '#16A34A' : '#D97706' },
          { label: 'Risk Score',      value: `${pr.riskScore}/100`,      icon: Shield,     color: pr.riskScore <= 20 ? '#16A34A' : '#D97706' },
          { label: 'Identity',        value: pr.identityVerified ? 'Verified' : 'Not verified', icon: CheckCircle, color: pr.identityVerified ? '#16A34A' : '#DC2626' },
        ].map(m => (
          <div key={m.label} className="bg-white border border-[#E8E4DD] rounded-xl p-4 shadow-sm flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: `${m.color}18`, border: `1px solid ${m.color}30` }}>
              <m.icon className="w-5 h-5" strokeWidth={1.5} style={{ color: m.color }} />
            </div>
            <div>
              <p className="text-xl font-bold text-[#1C1C1C]">{m.value}</p>
              <p className="text-xs text-[#6B6B6B] mt-0.5">{m.label}</p>
            </div>
          </div>
        ))}
      </div>

      {pr.events.length > 0 && (
        <div className="bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-[#1C1C1C] mb-4 flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#0F766E]" strokeWidth={1.5} />Event Timeline
          </h3>
          <div className="relative pl-4 border-l border-[#E8E4DD] space-y-3">
            {pr.events.map((ev, i) => (
              <div key={i} className="relative">
                <div className="absolute -left-[17px] top-1 w-2.5 h-2.5 rounded-full border-2 border-white" style={{ backgroundColor: ev.severity === 'low' ? '#16A34A' : '#D97706' }} />
                <div className="flex items-start gap-2">
                  <span className="text-[#9CA3AF] text-xs font-mono flex-shrink-0">t+{ev.time}s</span>
                  <span className="text-sm text-[#6B6B6B]">{ev.event}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {report.interview && (
        <div className="bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-[#1C1C1C]">Full Proctoring Report</h3>
            <p className="text-xs text-[#6B6B6B] mt-0.5">
              Review detailed monitoring logs, flag concerns, clear candidate, or print PDF report.
            </p>
          </div>
          <Link
            href={`/proctoring/${report.interview._id}`}
            className="flex-shrink-0 bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-medium px-4 py-2 rounded-lg transition-colors"
          >
            Open Full Report →
          </Link>
        </div>
      )}
    </div>
  )
}

// ─── Tab: Notes ────────────────────────────────────────────────────────────────

function NotesTab({ appId, initialNotes }: {
  appId: string
  initialNotes: ApiReport['application']['notes']
}) {
  const [notes, setNotes] = useState(initialNotes)
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)

  const handleSave = async () => {
    if (!text.trim()) return
    setSaving(true)
    try {
      const res = await apiFetch<{ success: boolean; data: { notes: ApiReport['application']['notes'] } }>(
        `/api/candidates/${appId}/notes`,
        { method: 'POST', body: JSON.stringify({ content: text.trim() }) }
      )
      setNotes(res.data.notes)
      setText('')
    } catch {}
    finally { setSaving(false) }
  }

  return (
    <div className="space-y-4">
      {notes.length === 0 && (
        <div className="bg-white border border-[#E8E4DD] rounded-xl p-8 text-center shadow-sm">
          <MessageSquare className="w-8 h-8 text-[#D1C9BB] mx-auto mb-2" strokeWidth={1.5} />
          <p className="text-sm text-[#9CA3AF]">No notes yet. Add the first one below.</p>
        </div>
      )}
      {notes.map((note, i) => (
        <div key={note._id ?? i} className="bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm">
          <div className="flex items-center gap-2.5 mb-3">
            <div className="w-8 h-8 rounded-full bg-[#0F766E] flex items-center justify-center text-white text-xs font-semibold flex-shrink-0">
              {note.recruiterId ? nameInitials(note.recruiterId.name) : '?'}
            </div>
            <div>
              <p className="text-sm font-medium text-[#1C1C1C]">{note.recruiterId?.name ?? 'Recruiter'}</p>
              <p className="text-xs text-[#9CA3AF]">{fmtDate(note.createdAt)}</p>
            </div>
          </div>
          <p className="text-sm text-[#6B6B6B] leading-relaxed">{note.content}</p>
        </div>
      ))}

      <div className="bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-[#1C1C1C] mb-3">Add a Note</h3>
        <textarea
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder="Add your notes about this candidate..."
          rows={4}
          className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm text-[#1C1C1C] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] resize-none transition-colors"
        />
        <div className="flex justify-end mt-3">
          <button onClick={handleSave} disabled={!text.trim() || saving}
            className="bg-[#0F766E] text-white hover:bg-[#115E59] rounded-lg px-4 py-2 text-sm font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2">
            {saving && <div className="w-3.5 h-3.5 rounded-full border-2 border-white/30 border-t-white animate-spin" />}
            Save Note
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Main Page ─────────────────────────────────────────────────────────────────

export default function CandidateProfilePage({ params }: { params: { id: string } }) {
  const [activeTab, setActiveTab] = useState('overview')
  const [report, setReport] = useState<ApiReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [stage, setStage] = useState('')
  const [actionNotice, setActionNotice] = useState('')
  const [devAssessUrl, setDevAssessUrl] = useState('')

  const loadReport = useCallback(() => {
    apiFetch<{ success: boolean; data: ApiReport }>(`/api/candidates/${params.id}/report`)
      .then(r => { setReport(r.data); setStage(r.data.application.stage) })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [params.id])

  useEffect(() => {
    loadReport()
  }, [loadReport])

  useAutoRefresh(loadReport)

  if (loading) {
    return (
      <div className="bg-[#FAF8F5] min-h-full flex items-start">
        <div className="bg-white border-r border-[#E8E4DD] w-80 flex-shrink-0 h-screen p-6 space-y-4">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="w-16 h-16 rounded-2xl mx-auto mt-4" />
          <Skeleton className="h-5 w-32 mx-auto" />
          <Skeleton className="h-4 w-24 mx-auto" />
          <div className="pt-4 space-y-3">
            {[1,2,3,4].map(i => <Skeleton key={i} className="h-4" />)}
          </div>
        </div>
        <div className="flex-1 p-8 space-y-4">
          <Skeleton className="h-8 w-64" />
          {[1,2].map(i => <Skeleton key={i} className="h-32 rounded-xl" />)}
        </div>
      </div>
    )
  }

  if (!report) {
    return (
      <div className="bg-[#FAF8F5] min-h-full flex items-center justify-center">
        <div className="text-center">
          <p className="text-[#1C1C1C] font-semibold">Candidate not found</p>
          <Link href="/dashboard/candidates" className="text-sm text-[#0F766E] mt-2 block">← Back to Pipeline</Link>
        </div>
      </div>
    )
  }

  const { application } = report
  const cand = application.candidateId
  const job = application.jobId
  const stageStyle = STAGE_COLORS[stage] ?? STAGE_COLORS['applied']
  const scores = report.scores

  return (
    <div className="bg-[#FAF8F5] min-h-full flex flex-col lg:flex-row lg:items-start">

      {/* ── Left Sidebar ── */}
      <div className="bg-white border-b lg:border-b-0 lg:border-r border-[#E8E4DD] w-full lg:w-80 flex-shrink-0 lg:sticky lg:top-0 lg:h-screen overflow-y-auto p-6">
        <Link href="/dashboard/candidates" className="flex items-center gap-1 text-[#6B6B6B] text-sm hover:text-[#1C1C1C] transition-colors mb-6 cursor-pointer">
          <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />Back to Pipeline
        </Link>

        <div className="flex flex-col items-center text-center mb-5">
          <div className="w-16 h-16 rounded-2xl bg-[#0F766E] text-white text-xl font-bold flex items-center justify-center mb-4">
            {nameInitials(cand.name)}
          </div>
          <h2 className="text-xl font-semibold text-[#1C1C1C]">{cand.name}</h2>
          <p className="text-sm text-[#6B6B6B] mt-0.5">{job.title}</p>
          <div className="mt-2">
            <span className="inline-block text-xs font-medium px-2.5 py-1 rounded-full capitalize"
              style={{ color: stageStyle.color, backgroundColor: stageStyle.bg }}>
              {stage}
            </span>
          </div>
        </div>

        <div className="border-t border-[#E8E4DD] my-4" />

        <div className="space-y-2.5 mb-4">
          {[
            { icon: Mail,      value: cand.email },
            { icon: Briefcase, value: job.department },
            { icon: GraduationCap, value: job.location },
            { icon: Calendar,  value: `Applied ${fmtDate(application.createdAt)}` },
          ].map((item, i) => (
            <div key={i} className="flex items-center gap-2.5">
              <item.icon className="w-4 h-4 text-[#9CA3AF] flex-shrink-0" strokeWidth={1.5} />
              <span className="text-xs text-[#6B6B6B] truncate">{item.value}</span>
            </div>
          ))}
        </div>

        <div className="border-t border-[#E8E4DD] my-4" />

        <div className="mb-4">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-medium text-[#6B6B6B]">AI Score</span>
            {scores.overall && (
              <span className="text-xs text-[#9CA3AF]">
                {scores.overall >= 85 ? 'Highly Recommended' : scores.overall >= 70 ? 'Recommended' : 'Needs Review'}
              </span>
            )}
          </div>
          {scores.overall ? (
            <>
              <div className="flex items-end gap-1 mb-3">
                <span className="text-4xl font-bold text-[#0F766E] leading-none">{scores.overall}</span>
                <span className="text-sm text-[#9CA3AF] mb-0.5">/100</span>
              </div>
              {scores.resume     != null && <ScoreMiniBar label="Resume"     score={scores.resume} />}
              {scores.assessment != null && <ScoreMiniBar label="Assessment" score={scores.assessment} />}
              {scores.interview  != null && <ScoreMiniBar label="Interview"  score={scores.interview} />}
            </>
          ) : (
            <p className="text-xs text-[#9CA3AF] mt-1">Scores will appear as the candidate progresses</p>
          )}
        </div>

        <div className="border-t border-[#E8E4DD] my-4" />

        <StageActions
          appId={params.id}
          candidateId={cand._id}
          candidateName={cand.name}
          jobId={job._id}
          jobTitle={job.title}
          currentStage={stage}
          onActionComplete={(nextStage, notice, devLink) => {
            setStage(nextStage)
            setActionNotice(notice ?? '')
            setDevAssessUrl(devLink ?? '')
            loadReport()
          }}
        />

        {actionNotice && (
          <div className="mt-3 bg-[#F0FDFA] border border-[#99F6E4] text-[#0F766E] rounded-lg p-2.5 text-xs space-y-1">
            <div className="flex items-start justify-between gap-2">
              <span>{actionNotice}</span>
              <button onClick={() => { setActionNotice(''); setDevAssessUrl('') }} className="cursor-pointer flex-shrink-0">
                <X size={12} />
              </button>
            </div>
            {devAssessUrl && (
              <a href={devAssessUrl} target="_blank" rel="noreferrer" className="block underline font-medium">
                Open Start Assessment Link →
              </a>
            )}
          </div>
        )}

        {application.resumeUrl && (
          <a href={application.resumeUrl} target="_blank" rel="noreferrer"
            className="mt-3 w-full flex items-center justify-center gap-2 bg-white border border-[#E8E4DD] text-[#6B6B6B] hover:text-[#1C1C1C] hover:border-[#C8C4BD] rounded-lg py-2 px-3 text-sm font-medium transition-colors cursor-pointer">
            <Download className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />
            <span className="truncate">
              {application.resumeFilename ? `Resume (${application.resumeFilename})` : 'Download Resume'}
            </span>
          </a>
        )}
      </div>

      {/* ── Main Content ── */}
      <div className="flex-1 p-8 min-w-0">
        <div className="border-b border-[#E8E4DD] mb-6 flex gap-0">
          {TABS.map(tab => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-3 text-sm font-medium transition-colors cursor-pointer border-b-2 -mb-px ${
                activeTab === tab.id
                  ? 'border-[#0F766E] text-[#0F766E]'
                  : 'border-transparent text-[#6B6B6B] hover:text-[#1C1C1C] hover:border-[#E8E4DD]'
              }`}>
              <tab.icon className="w-4 h-4" strokeWidth={1.5} />{tab.label}
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait">
          <motion.div key={activeTab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }}>
            {activeTab === 'overview'   && <OverviewTab   report={report} />}
            {activeTab === 'assessment' && <AssessmentTab report={report} />}
            {activeTab === 'interview'  && <InterviewTab  report={report} />}
            {activeTab === 'proctoring' && <ProctoringTab report={report} />}
            {activeTab === 'notes'      && <NotesTab appId={params.id} initialNotes={application.notes} />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}
