'use client'

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ArrowLeft, Briefcase, MapPin, Clock, CheckCircle,
  AlertCircle, Calendar, FileText, Activity, ChevronRight,
  Award, Video, ExternalLink,
} from 'lucide-react'
import Link from 'next/link'
import { apiFetch } from '@/lib/api'
import { useAutoRefresh } from '@/lib/useAutoRefresh'

// ─── Types ────────────────────────────────────────────────────────────────────

interface AppDetail {
  _id: string
  jobId: {
    _id: string
    title: string
    department: string
    location: string
    type: string
    status: string
    skills?: string[]
    description?: string
    requirements?: string[]
  } | null
  stage: string
  scores: { overall?: number; resume?: number; assessment?: number; interview?: number }
  aiAnalysis?: { recommendation: string; strengths: string[]; weaknesses: string[]; fitScore: number }
  notes: { _id: string; recruiterId: { name: string } | null; content: string; createdAt: string }[]
  stageHistory: { stage: string; changedAt: string; changedBy: { name: string } | null }[]
  resumeUrl?: string
  createdAt: string
  updatedAt: string
}

// ─── Constants ────────────────────────────────────────────────────────────────

const PIPELINE_STAGES = [
  { key: 'applied',     label: 'Applied',     icon: FileText  },
  { key: 'screened',    label: 'Screened',    icon: CheckCircle },
  { key: 'assessment',  label: 'Assessment',  icon: Award     },
  { key: 'interview',   label: 'Interview',   icon: Video     },
  { key: 'shortlisted', label: 'Shortlisted', icon: CheckCircle },
]

const STAGE_COLORS: Record<string, { text: string; bg: string; border: string }> = {
  applied:     { text: '#6B6B6B', bg: '#F5F3EF', border: '#E8E4DD' },
  screened:    { text: '#2563EB', bg: '#EFF6FF', border: '#BFDBFE' },
  assessment:  { text: '#D97706', bg: '#FFFBEB', border: '#FDE68A' },
  interview:   { text: '#7C3AED', bg: '#F5F3FF', border: '#DDD6FE' },
  shortlisted: { text: '#0F766E', bg: '#F0FDFA', border: '#99F6E4' },
  hired:       { text: '#16A34A', bg: '#F0FDF4', border: '#BBF7D0' },
  rejected:    { text: '#DC2626', bg: '#FEF2F2', border: '#FECACA' },
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function scoreColor(s: number) {
  if (s >= 80) return '#16A34A'
  if (s >= 60) return '#D97706'
  return '#DC2626'
}

function stageIndex(stage: string) {
  const idx = PIPELINE_STAGES.findIndex(s => s.key === stage)
  return idx === -1 ? (stage === 'hired' ? PIPELINE_STAGES.length : 0) : idx
}

function Skeleton({ className }: { className?: string }) {
  return <div className={`bg-[#F0EDE8] animate-pulse rounded ${className ?? ''}`} />
}

function nextAction(stage: string, jobTitle: string): { text: string; color: string; icon: React.ElementType } {
  switch (stage) {
    case 'applied':
      return { text: 'Your application is under review by the recruiter team.', color: '#6B6B6B', icon: Clock }
    case 'screened':
      return { text: 'AI screening is complete. You may be invited to an assessment soon.', color: '#2563EB', icon: CheckCircle }
    case 'assessment':
      return { text: `Complete your assessment for ${jobTitle}. Check the Assessments tab.`, color: '#D97706', icon: Award }
    case 'interview':
      return { text: `Your interview for ${jobTitle} is ready. Go to the Interviews tab.`, color: '#7C3AED', icon: Video }
    case 'shortlisted':
      return { text: "You've been shortlisted! The team will reach out with next steps.", color: '#0F766E', icon: CheckCircle }
    case 'hired':
      return { text: 'Congratulations! You have been selected for this role.', color: '#16A34A', icon: CheckCircle }
    case 'rejected':
      return { text: 'This application was not selected to move forward. Thank you for your interest.', color: '#DC2626', icon: AlertCircle }
    default:
      return { text: 'Check back for updates on your application.', color: '#6B6B6B', icon: Clock }
  }
}

// ─── Score Bar ────────────────────────────────────────────────────────────────

function ScoreBar({ label, score }: { label: string; score: number }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-xs text-[#6B6B6B]">{label}</span>
        <span className="text-xs font-semibold" style={{ color: scoreColor(score) }}>{score}/100</span>
      </div>
      <div className="h-2 bg-[#F5F3EF] rounded-full overflow-hidden">
        <motion.div
          className="h-full rounded-full"
          style={{ backgroundColor: scoreColor(score) }}
          initial={{ width: 0 }}
          animate={{ width: `${score}%` }}
          transition={{ duration: 0.8, ease: 'easeOut', delay: 0.2 }}
        />
      </div>
    </div>
  )
}

// ─── Pipeline Progress ────────────────────────────────────────────────────────

function PipelineProgress({ stage }: { stage: string }) {
  const current = stageIndex(stage)
  const isRejected = stage === 'rejected'
  const isHired = stage === 'hired'

  return (
    <div className="bg-white border border-[#E8E4DD] rounded-2xl p-6 shadow-sm">
      <h2 className="text-sm font-semibold text-[#1C1C1C] mb-5">Application Progress</h2>
      <div className="flex items-center justify-between relative">
        <div className="absolute top-4 left-0 right-0 h-0.5 bg-[#E8E4DD] z-0" />
        <div
          className="absolute top-4 left-0 h-0.5 bg-[#0F766E] z-0 transition-all duration-700"
          style={{ width: isHired ? '100%' : isRejected ? '0%' : `${(current / (PIPELINE_STAGES.length - 1)) * 100}%` }}
        />
        {PIPELINE_STAGES.map((s, i) => {
          const done = i < current || isHired
          const active = i === current && !isHired && !isRejected
          return (
            <div key={s.key} className="flex flex-col items-center gap-2 z-10">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center border-2 transition-all duration-500 ${
                done  ? 'bg-[#0F766E] border-[#0F766E]' :
                active ? 'bg-white border-[#0F766E]' :
                         'bg-white border-[#E8E4DD]'
              }`}>
                <s.icon
                  className={`w-3.5 h-3.5 ${done ? 'text-white' : active ? 'text-[#0F766E]' : 'text-[#D1C9BB]'}`}
                  strokeWidth={1.5}
                />
              </div>
              <span className={`text-[10px] font-medium text-center leading-tight ${
                done || active ? 'text-[#1C1C1C]' : 'text-[#9CA3AF]'
              }`}>{s.label}</span>
            </div>
          )
        })}
      </div>

      {isRejected && (
        <div className="mt-4 p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-xs text-[#DC2626] text-center">
          This application was not selected to move forward
        </div>
      )}
      {isHired && (
        <div className="mt-4 p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg text-xs text-[#16A34A] text-center font-medium">
          Hired — Congratulations!
        </div>
      )}
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function CandidateApplicationDetail({ params }: { params: { id: string } }) {
  const [app, setApp] = useState<AppDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'overview' | 'job' | 'history'>('overview')

  const loadApplication = useCallback(() => {
    apiFetch<{ success: boolean; data: AppDetail }>(`/api/applications/${params.id}`)
      .then(r => setApp(r.data))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [params.id])

  useEffect(() => {
    loadApplication()
  }, [loadApplication])

  useAutoRefresh(loadApplication)

  if (loading) {
    return (
      <div className="bg-[#FAF8F5] min-h-full p-6 max-w-3xl mx-auto space-y-4">
        <Skeleton className="h-5 w-36" />
        <Skeleton className="h-32 rounded-2xl" />
        <Skeleton className="h-48 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    )
  }

  if (!app) {
    return (
      <div className="bg-[#FAF8F5] min-h-full flex items-center justify-center">
        <div className="text-center">
          <AlertCircle className="w-10 h-10 text-[#D1C9BB] mx-auto mb-3" strokeWidth={1.5} />
          <p className="font-semibold text-[#1C1C1C]">Application not found</p>
          <Link href="/candidate" className="text-sm text-[#0F766E] mt-2 block hover:underline">
            ← Back to Dashboard
          </Link>
        </div>
      </div>
    )
  }

  const job = app.jobId
  const jobTitle = job?.title ?? 'Position'
  const jobInitials = jobTitle.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'JB'
  const stageStyle = STAGE_COLORS[app.stage] ?? STAGE_COLORS['applied']
  const action = nextAction(app.stage, jobTitle)
  const scores = app.scores ?? {}
  const hasScores = scores.overall != null || scores.resume != null || scores.assessment != null || scores.interview != null

  return (
    <div className="bg-[#FAF8F5] min-h-full p-6">
      <div className="max-w-3xl mx-auto space-y-4">

        {/* Back */}
        <Link href="/candidate" className="inline-flex items-center gap-1.5 text-sm text-[#6B6B6B] hover:text-[#1C1C1C] transition-colors cursor-pointer">
          <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />Back to Dashboard
        </Link>

        {/* Header card */}
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}
          className="bg-white border border-[#E8E4DD] rounded-2xl p-6 shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-[#0F766E] text-white text-lg font-bold flex items-center justify-center flex-shrink-0">
                {jobInitials}
              </div>
              <div>
                <h1 className="text-xl font-semibold text-[#1C1C1C]">{jobTitle}</h1>
                <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-[#6B6B6B]">
                  <span className="flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5" strokeWidth={1.5} />{job?.department ?? '—'}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" strokeWidth={1.5} />{job?.location ?? 'Remote'}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" strokeWidth={1.5} />{job?.type ?? 'full-time'}
                  </span>
                </div>
              </div>
            </div>
            <span className="flex-shrink-0 text-xs font-medium px-3 py-1.5 rounded-full border capitalize"
              style={{ color: stageStyle.text, backgroundColor: stageStyle.bg, borderColor: stageStyle.border }}>
              {app.stage}
            </span>
          </div>

          <div className="mt-4 pt-4 border-t border-[#F5F3EF] flex items-center justify-between text-xs text-[#9CA3AF]">
            <span>Applied {fmtDate(app.createdAt)}</span>
            <span>Last updated {fmtDate(app.updatedAt)}</span>
          </div>
        </motion.div>

        {/* Next action banner */}
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, delay: 0.05 }}
          className="rounded-2xl p-4 border flex items-start gap-3"
          style={{ backgroundColor: `${stageStyle.bg}`, borderColor: stageStyle.border }}>
          <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0" style={{ backgroundColor: `${stageStyle.text}18`, border: `1px solid ${stageStyle.border}` }}>
            <action.icon className="w-4 h-4" strokeWidth={1.5} style={{ color: action.color }} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium" style={{ color: action.color }}>
              {app.stage === 'assessment' ? 'Action Required' : app.stage === 'interview' ? 'Action Required' : 'Status Update'}
            </p>
            <p className="text-xs text-[#6B6B6B] mt-0.5 leading-relaxed">{action.text}</p>
          </div>
          {(app.stage === 'assessment') && (
            <Link href="/candidate/assessments" className="flex-shrink-0 flex items-center gap-1 text-xs font-medium text-[#D97706] hover:underline">
              Go to Assessment <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.5} />
            </Link>
          )}
          {app.stage === 'interview' && (
            <Link href="/candidate/interview" className="flex-shrink-0 flex items-center gap-1 text-xs font-medium text-[#7C3AED] hover:underline">
              Go to Interview <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.5} />
            </Link>
          )}
        </motion.div>

        {/* Pipeline */}
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, delay: 0.1 }}>
          <PipelineProgress stage={app.stage} />
        </motion.div>

        {/* Tabs */}
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, delay: 0.15 }}
          className="bg-white border border-[#E8E4DD] rounded-2xl shadow-sm overflow-hidden">
          <div className="flex border-b border-[#E8E4DD]">
            {([
              { id: 'overview', label: 'Overview'  },
              { id: 'job',      label: 'Job Details'},
              { id: 'history',  label: 'Timeline'  },
            ] as const).map(tab => (
              <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                className={`flex-1 py-3 text-sm font-medium transition-colors cursor-pointer border-b-2 -mb-px ${
                  activeTab === tab.id
                    ? 'border-[#0F766E] text-[#0F766E]'
                    : 'border-transparent text-[#6B6B6B] hover:text-[#1C1C1C]'
                }`}>
                {tab.label}
              </button>
            ))}
          </div>

          <AnimatePresence mode="wait">
            <motion.div key={activeTab} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.15 }}
              className="p-6">

              {/* Overview tab */}
              {activeTab === 'overview' && (
                <div className="space-y-5">
                  {hasScores ? (
                    <div>
                      <h3 className="text-sm font-semibold text-[#1C1C1C] mb-4">Your Scores</h3>
                      <div className="space-y-3.5">
                        {scores.overall     != null && <ScoreBar label="Overall Score"     score={scores.overall} />}
                        {scores.resume      != null && <ScoreBar label="Resume Match"      score={scores.resume} />}
                        {scores.assessment  != null && <ScoreBar label="Assessment Score"  score={scores.assessment} />}
                        {scores.interview   != null && <ScoreBar label="Interview Score"   score={scores.interview} />}
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-6">
                      <Activity className="w-8 h-8 text-[#D1C9BB] mx-auto mb-2" strokeWidth={1.5} />
                      <p className="text-sm text-[#9CA3AF]">Scores will appear as your application progresses</p>
                    </div>
                  )}

                  {app.aiAnalysis && typeof app.aiAnalysis.fitScore === 'number' && (
                    <>
                      <div className="border-t border-[#F5F3EF] pt-5">
                        <h3 className="text-sm font-semibold text-[#1C1C1C] mb-2">AI Fit Score</h3>
                        <div className="flex items-center gap-3">
                          <span className="text-3xl font-bold text-[#0F766E]">{app.aiAnalysis.fitScore}</span>
                          <span className="text-sm text-[#9CA3AF]">/ 100</span>
                          <span className={`text-xs font-medium px-2.5 py-1 rounded-full border ml-1 ${
                            app.aiAnalysis.fitScore >= 75
                              ? 'text-[#16A34A] bg-[#F0FDF4] border-[#BBF7D0]'
                              : 'text-[#D97706] bg-[#FFFBEB] border-[#FDE68A]'
                          }`}>
                            {app.aiAnalysis.fitScore >= 85 ? 'Excellent Match' : app.aiAnalysis.fitScore >= 70 ? 'Good Match' : 'Partial Match'}
                          </span>
                        </div>
                      </div>

                      {app.aiAnalysis.strengths?.length > 0 && (
                        <div>
                          <h3 className="text-sm font-semibold text-[#1C1C1C] mb-2.5">Your Strengths</h3>
                          <ul className="space-y-1.5">
                            {app.aiAnalysis.strengths.map((s, i) => (
                              <li key={i} className="flex items-start gap-2 text-xs text-[#6B6B6B]">
                                <CheckCircle className="w-3.5 h-3.5 text-[#16A34A] flex-shrink-0 mt-0.5" strokeWidth={1.5} />{s}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </>
                  )}

                  {!hasScores && !(app.aiAnalysis && typeof app.aiAnalysis.fitScore === 'number') && (
                    <div className="bg-[#F5F3EF] rounded-xl p-4 text-xs text-[#6B6B6B] leading-relaxed">
                      <p className="font-medium text-[#1C1C1C] mb-1">What happens next?</p>
                      Our team reviews applications in the order received. If you match the role requirements, you&apos;ll be moved to the assessment stage. You&apos;ll receive an email notification at each step.
                    </div>
                  )}
                </div>
              )}

              {/* Job details tab */}
              {activeTab === 'job' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap gap-2">
                    {[job?.type, job?.department, job?.location].filter(Boolean).map(tag => (
                      <span key={tag} className="text-xs bg-[#F5F3EF] border border-[#E8E4DD] text-[#6B6B6B] px-3 py-1.5 rounded-full">{tag}</span>
                    ))}
                  </div>

                  {job?.description && (
                    <div>
                      <h3 className="text-sm font-semibold text-[#1C1C1C] mb-2">About the Role</h3>
                      <p className="text-sm text-[#6B6B6B] leading-relaxed">{job.description}</p>
                    </div>
                  )}

                  {job?.requirements && job.requirements.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold text-[#1C1C1C] mb-2">Requirements</h3>
                      <ul className="space-y-1.5">
                        {job.requirements.map((r, i) => (
                          <li key={i} className="flex items-start gap-2 text-sm text-[#6B6B6B]">
                            <ChevronRight className="w-3.5 h-3.5 text-[#0F766E] flex-shrink-0 mt-0.5" strokeWidth={1.5} />{r}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {job?.skills && job.skills.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold text-[#1C1C1C] mb-2">Skills</h3>
                      <div className="flex flex-wrap gap-2">
                        {job.skills.map(s => (
                          <span key={s} className="text-xs bg-[#EFF6FF] border border-[#BFDBFE] text-[#2563EB] px-2.5 py-1 rounded-full">{s}</span>
                        ))}
                      </div>
                    </div>
                  )}

                  {!job?.description && !job?.requirements?.length && !job?.skills?.length && (
                    <p className="text-sm text-[#9CA3AF] text-center py-4">No additional job details available</p>
                  )}
                </div>
              )}

              {/* Timeline tab */}
              {activeTab === 'history' && (
                <div>
                  {app.stageHistory.length === 0 ? (
                    <p className="text-sm text-[#9CA3AF] text-center py-4">No history yet</p>
                  ) : (
                    <div className="relative pl-5 border-l border-[#E8E4DD] space-y-4">
                      {[...app.stageHistory].reverse().map((h, i) => {
                        const s = STAGE_COLORS[h.stage] ?? STAGE_COLORS['applied']
                        return (
                          <div key={i} className="relative">
                            <div className="absolute -left-[21px] top-1 w-3 h-3 rounded-full border-2 border-white"
                              style={{ backgroundColor: s.text }} />
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-medium text-[#1C1C1C] capitalize px-2.5 py-0.5 rounded-full border"
                                style={{ color: s.text, backgroundColor: s.bg, borderColor: s.border }}>
                                {h.stage}
                              </span>
                              <span className="text-xs text-[#9CA3AF]">{fmtDate(h.changedAt)}</span>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}

            </motion.div>
          </AnimatePresence>
        </motion.div>

      </div>
    </div>
  )
}
