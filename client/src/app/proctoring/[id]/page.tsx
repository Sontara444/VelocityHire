'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import {
  ArrowLeft, CheckCircle, AlertTriangle, Shield, Download,
  Flag, ChevronRight, Clock, Video, Camera, Eye, Monitor, User,
} from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { getToken, getUser, clearAuth } from '@/lib/auth'

interface ProctoringEvent {
  time: number
  event: string
  severity: 'low' | 'medium' | 'high'
}

interface ApiInterviewDetail {
  _id: string
  applicationId?: { _id: string; stage: string } | string | null
  candidateId?: { _id: string; name: string; email: string } | null
  jobId?: { _id: string; title: string; department: string } | null
  type: string
  status: string
  duration?: number
  completedAt?: string
  scheduledAt?: string
  feedback?: string
  proctoringStatus?: 'pending' | 'cleared' | 'flagged'
  proctoringReport?: {
    riskScore: number
    riskLevel: 'low' | 'medium' | 'high'
    faceDetectionRate: number
    tabSwitches: number
    events: ProctoringEvent[]
    identityVerified: boolean
  }
}

type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH'
type StatusType = 'good' | 'warning' | 'bad'

function initials(name: string): string {
  return name.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase()
}

function fmtDate(d?: string): string {
  if (!d) return 'Not completed'
  return new Date(d).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
}

function fmtOffset(sec: number): string {
  const m = Math.floor(sec / 60).toString().padStart(2, '0')
  const s = (sec % 60).toString().padStart(2, '0')
  return `${m}:${s}`
}

function RiskBadge({ level }: { level: RiskLevel }) {
  const styles: Record<RiskLevel, string> = {
    LOW: 'bg-[#F0FDF4] text-[#16A34A] border border-[#BBF7D0]',
    MEDIUM: 'bg-[#FFFBEB] text-[#D97706] border border-[#FDE68A]',
    HIGH: 'bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]',
  }
  return (
    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-semibold ${styles[level]}`}>
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          level === 'LOW' ? 'bg-[#16A34A]' : level === 'MEDIUM' ? 'bg-[#D97706]' : 'bg-[#DC2626]'
        }`}
      />
      {level} RISK
    </span>
  )
}

function StatusBadge({ status, label }: { status: StatusType; label: string }) {
  if (status === 'good') return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#16A34A] bg-[#F0FDF4] border border-[#BBF7D0] px-2.5 py-0.5 rounded-full">
      <CheckCircle className="w-3 h-3" strokeWidth={1.5} /> {label}
    </span>
  )
  if (status === 'warning') return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#D97706] bg-[#FFFBEB] border border-[#FDE68A] px-2.5 py-0.5 rounded-full">
      <AlertTriangle className="w-3 h-3" strokeWidth={1.5} /> {label}
    </span>
  )
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] px-2.5 py-0.5 rounded-full">
      {label}
    </span>
  )
}

export default function ProctoringReportPage({ params }: { params: { id: string } }) {
  const router = useRouter()
  const [interview, setInterview] = useState<ApiInterviewDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [updating, setUpdating] = useState(false)
  const [actionStatus, setActionStatus] = useState<'pending' | 'cleared' | 'flagged'>('pending')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const token = getToken()
    const user = getUser()
    if (!token || !user) {
      clearAuth()
      router.replace('/login')
      return
    }
    if (user.role === 'candidate') {
      router.replace('/candidate')
      return
    }
    apiFetch<{ success: boolean; data: ApiInterviewDetail }>(`/api/interviews/${params.id}`)
      .then(r => {
        setInterview(r.data)
        setActionStatus(r.data.proctoringStatus ?? 'pending')
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [params.id, router])

  const handleProctoringDecision = async (status: 'flagged' | 'cleared') => {
    if (!interview || updating) return
    setUpdating(true)
    setNotice('')
    try {
      const res = await apiFetch<{
        success: boolean
        stageUpdated?: boolean
        currentStage?: string
      }>(`/api/interviews/${interview._id}/proctoring`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          ...(status === 'cleared' ? { advanceStage: 'shortlisted' } : {}),
        }),
      })
      setActionStatus(status)
      if (status === 'cleared') {
        setNotice(
          res.stageUpdated === false && res.currentStage
            ? `Proctoring cleared (candidate remains in ${res.currentStage} stage).`
            : 'Cleared and candidate moved to Shortlisted stage.'
        )
      } else {
        setNotice('Interview flagged for manual review.')
      }
    } finally {
      setUpdating(false)
    }
  }

  if (loading) {
    return (
      <div className="bg-[#FAF8F5] min-h-screen p-8">
        <div className="max-w-5xl mx-auto space-y-4">
          <div className="h-6 w-36 bg-[#F0EDE8] animate-pulse rounded" />
          <div className="h-28 bg-[#F0EDE8] animate-pulse rounded-xl" />
          <div className="h-64 bg-[#F0EDE8] animate-pulse rounded-xl" />
        </div>
      </div>
    )
  }

  if (!interview) {
    return (
      <div className="bg-[#FAF8F5] min-h-screen flex items-center justify-center p-8">
        <div className="text-center">
          <Shield className="w-10 h-10 text-[#D1C9BB] mx-auto mb-3" strokeWidth={1.5} />
          <p className="font-semibold text-[#1C1C1C]">Proctoring report not found</p>
          <Link href="/dashboard/interviews" className="text-sm text-[#0F766E] hover:underline mt-2 inline-block">
            ← Back to Interviews
          </Link>
        </div>
      </div>
    )
  }

  const candName = interview.candidateId?.name ?? 'Candidate'
  const appId = typeof interview.applicationId === 'object' && interview.applicationId
    ? interview.applicationId._id
    : typeof interview.applicationId === 'string'
      ? interview.applicationId
      : null
  const pr = interview.proctoringReport
  const riskLevel = (pr?.riskLevel?.toUpperCase() ?? 'LOW') as RiskLevel

  const monitoringItems: {
    icon: React.ElementType
    label: string
    status: StatusType
    statusLabel: string
  }[] = pr
    ? [
        {
          icon: User,
          label: 'Identity Verification',
          status: pr.identityVerified ? 'good' : 'bad',
          statusLabel: pr.identityVerified ? 'PASSED' : 'UNVERIFIED',
        },
        {
          icon: Eye,
          label: 'Continuous Camera Presence',
          status: pr.faceDetectionRate >= 85 ? 'good' : 'warning',
          statusLabel: `${pr.faceDetectionRate}%`,
        },
        {
          icon: Monitor,
          label: 'Tab Switching',
          status: pr.tabSwitches === 0 ? 'good' : pr.tabSwitches <= 2 ? 'warning' : 'bad',
          statusLabel: `${pr.tabSwitches} Events`,
        },
        {
          icon: Video,
          label: 'Session Recording',
          status: 'good',
          statusLabel: interview.duration ? `${interview.duration} min` : 'Logged',
        },
      ]
    : []

  return (
    <div className="bg-[#FAF8F5] min-h-screen p-8">
      <div className="max-w-5xl mx-auto">
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <Link
            href={appId ? `/dashboard/candidates/${appId}` : '/dashboard/candidates'}
            className="inline-flex items-center gap-2 text-sm text-[#6B6B6B] hover:text-[#1C1C1C] transition-colors mb-4"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
            {appId ? 'Back to Candidate Profile' : 'Back to Candidates'}
          </Link>

          <div className="flex items-start justify-between flex-wrap gap-4">
            <div>
              <div className="flex items-center gap-3 flex-wrap">
                <h1 className="text-2xl font-semibold text-[#1C1C1C]">Proctoring Report</h1>
                {pr && <RiskBadge level={riskLevel} />}
              </div>
              <div className="flex items-center gap-3 mt-2 flex-wrap text-sm text-[#6B6B6B]">
                <span>{candName}</span>
                {interview.jobId?.title && (
                  <>
                    <span className="text-[#E8E4DD]">·</span>
                    <span>{interview.jobId.title}</span>
                  </>
                )}
                <span className="text-[#E8E4DD]">·</span>
                <span className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" strokeWidth={1.5} />
                  {fmtDate(interview.completedAt ?? interview.scheduledAt)}
                </span>
                {interview.duration && (
                  <>
                    <span className="text-[#E8E4DD]">·</span>
                    <span className="flex items-center gap-1.5">
                      <Video className="w-3.5 h-3.5" strokeWidth={1.5} />
                      {interview.duration} minutes
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3 bg-white border border-[#E8E4DD] rounded-xl px-4 py-3 shadow-sm">
              <div className="w-10 h-10 rounded-full bg-[#F0FDFA] flex items-center justify-center text-[#0F766E] font-bold text-sm">
                {initials(candName)}
              </div>
              <div>
                <p className="text-sm font-medium text-[#1C1C1C]">{candName}</p>
                <p className="text-xs text-[#6B6B6B] capitalize">{interview.type} interview</p>
              </div>
            </div>
          </div>
        </motion.div>

        {!pr ? (
          <div className="bg-white border border-[#E8E4DD] rounded-xl p-14 text-center shadow-sm mb-6">
            <Shield className="w-10 h-10 text-[#D1C9BB] mx-auto mb-3" strokeWidth={1.5} />
            <p className="font-semibold text-[#1C1C1C]">No proctoring telemetry recorded yet</p>
            <p className="text-sm text-[#6B6B6B] mt-1">
              Proctoring signals appear once an AI-proctored interview is completed.
            </p>
          </div>
        ) : (
          <>
            {/* Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              <div className="bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm">
                <div className="flex items-center gap-2 mb-3">
                  <Shield className="w-4 h-4 text-[#6B6B6B]" strokeWidth={1.5} />
                  <span className="text-xs text-[#6B6B6B] uppercase tracking-wide">Risk Score</span>
                </div>
                <p className="text-2xl font-bold text-[#16A34A]">{pr.riskScore}<span className="text-sm text-[#6B6B6B] font-normal">/100</span></p>
                <p className="text-xs text-[#16A34A] font-medium mt-1">{riskLevel} RISK</p>
              </div>
              <div className="bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm">
                <div className="flex items-center gap-2 mb-3">
                  <Eye className="w-4 h-4 text-[#6B6B6B]" strokeWidth={1.5} />
                  <span className="text-xs text-[#6B6B6B] uppercase tracking-wide">Camera Presence</span>
                </div>
                <p className="text-2xl font-bold text-[#0F766E]">{pr.faceDetectionRate}%</p>
                <p className="text-xs text-[#6B6B6B] mt-1">of session</p>
              </div>
              <div className="bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm">
                <div className="flex items-center gap-2 mb-3">
                  <Monitor className="w-4 h-4 text-[#6B6B6B]" strokeWidth={1.5} />
                  <span className="text-xs text-[#6B6B6B] uppercase tracking-wide">Tab Switches</span>
                </div>
                <p className="text-2xl font-bold text-[#16A34A]">{pr.tabSwitches}</p>
                <p className="text-xs text-[#6B6B6B] mt-1">{pr.tabSwitches === 0 ? 'None detected' : 'Detected'}</p>
              </div>
              <div className="bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm">
                <div className="flex items-center gap-2 mb-3">
                  <Camera className="w-4 h-4 text-[#6B6B6B]" strokeWidth={1.5} />
                  <span className="text-xs text-[#6B6B6B] uppercase tracking-wide">Events</span>
                </div>
                <p className="text-2xl font-bold text-[#D97706]">{pr.events.length}</p>
                <p className="text-xs text-[#6B6B6B] mt-1">Logged signals</p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
              <div className="bg-white border border-[#E8E4DD] rounded-xl p-6 shadow-sm">
                <div className="flex items-center gap-3 mb-4">
                  <CheckCircle className={`w-5 h-5 ${pr.identityVerified ? 'text-[#16A34A]' : 'text-[#DC2626]'}`} strokeWidth={1.5} />
                  <div>
                    <h3 className="text-sm font-semibold text-[#1C1C1C]">
                      {pr.identityVerified ? 'Identity Verified' : 'Identity Not Verified'}
                    </h3>
                    <p className="text-xs text-[#6B6B6B]">Pre-interview verification status</p>
                  </div>
                </div>
                <p className="text-xs text-[#6B6B6B] leading-relaxed">
                  {interview.feedback || (riskLevel === 'LOW'
                    ? 'Candidate maintained consistent presence with low integrity risk.'
                    : 'Review flagged session events before advancing.')}
                </p>
              </div>

              <div className="bg-white border border-[#E8E4DD] rounded-xl p-6 shadow-sm">
                <h3 className="text-sm font-semibold text-[#1C1C1C] mb-4">Monitoring Report</h3>
                <div className="divide-y divide-[#E8E4DD]">
                  {monitoringItems.map(item => {
                    const Icon = item.icon
                    return (
                      <div key={item.label} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                        <div className="w-7 h-7 rounded-lg bg-[#F5F3EF] flex items-center justify-center flex-shrink-0">
                          <Icon className="w-3.5 h-3.5 text-[#6B6B6B]" strokeWidth={1.5} />
                        </div>
                        <span className="flex-1 text-sm text-[#1C1C1C]">{item.label}</span>
                        <StatusBadge status={item.status} label={item.statusLabel} />
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>

            {pr.events.length > 0 && (
              <div className="bg-white border border-[#E8E4DD] rounded-xl p-6 shadow-sm mb-6">
                <h3 className="text-sm font-semibold text-[#1C1C1C] mb-5">Session Timeline</h3>
                <div className="relative pl-5">
                  <div className="absolute left-0 top-2 bottom-2 w-0.5 bg-[#E8E4DD]" />
                  <div className="space-y-4">
                    {pr.events.map((ev, i) => (
                      <div key={i} className="flex items-start gap-4 relative">
                        <div className={`absolute -left-5 w-2.5 h-2.5 rounded-full border-2 border-white mt-1 -translate-x-1/2 ${
                          ev.severity === 'high' ? 'bg-[#DC2626]' : ev.severity === 'medium' ? 'bg-[#D97706]' : 'bg-[#0F766E]'
                        }`} />
                        <span className="text-xs font-mono text-[#6B6B6B] w-12 flex-shrink-0">{fmtOffset(ev.time)}</span>
                        <p className="text-sm text-[#1C1C1C] flex-1">{ev.event}</p>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase bg-[#F5F3EF] text-[#6B6B6B]">
                          {ev.severity}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* Action Buttons */}
        <div className="flex items-center gap-3 flex-wrap print:hidden">
          <button
            onClick={() => window.print()}
            className="flex items-center gap-2 bg-white border border-[#E8E4DD] text-[#1C1C1C] px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-[#F5F3EF] transition-colors cursor-pointer shadow-sm"
          >
            <Download className="w-4 h-4 text-[#6B6B6B]" strokeWidth={1.5} />
            Download PDF Report
          </button>

          <button
            onClick={() => handleProctoringDecision('flagged')}
            disabled={updating}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer border shadow-sm disabled:opacity-50 ${
              actionStatus === 'flagged'
                ? 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                : 'bg-white border-[#FECACA] text-[#DC2626] hover:bg-[#FEF2F2]'
            }`}
          >
            <Flag className="w-4 h-4" strokeWidth={1.5} />
            {actionStatus === 'flagged' ? 'Flagged for Review' : 'Flag for Review'}
          </button>

          <button
            onClick={() => handleProctoringDecision('cleared')}
            disabled={updating}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer shadow-sm disabled:opacity-50 ${
              actionStatus === 'cleared'
                ? 'bg-[#F0FDF4] border border-[#BBF7D0] text-[#16A34A]'
                : 'bg-[#0F766E] hover:bg-[#115E59] text-white'
            }`}
          >
            <CheckCircle className="w-4 h-4" strokeWidth={1.5} />
            {actionStatus === 'cleared' ? 'Cleared for Next Stage' : 'Clear for Next Stage'}
            {actionStatus !== 'cleared' && <ChevronRight className="w-4 h-4" strokeWidth={1.5} />}
          </button>

          {notice && (
            <p className="text-sm text-[#0F766E] flex items-center gap-1.5">
              <CheckCircle className="w-3.5 h-3.5" strokeWidth={1.5} />
              {notice}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
