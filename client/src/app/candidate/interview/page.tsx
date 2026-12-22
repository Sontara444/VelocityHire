'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import {
  Calendar, Clock, Video, CheckCircle, Play,
  ChevronRight, AlertCircle, Zap,
} from 'lucide-react'
import { apiFetch } from '@/lib/api'

// ─── Types ─────────────────────────────────────────────────────────────────────

interface ApiInterview {
  _id: string
  jobId: { _id: string; title: string; department: string; location?: string } | null
  type: 'ai' | 'human' | 'panel'
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled'
  scheduledAt?: string
  duration?: number
  aiScores?: { communication: number; technical: number; behavioral: number; overall: number; confidence: number }
  completedAt?: string
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const TYPE_LABEL: Record<string, string> = {
  ai: 'AI Interview', human: 'HR Screen', panel: 'Panel'
}
const TYPE_STYLE: Record<string, string> = {
  ai: 'bg-[#F0FDFA] text-[#0F766E]',
  human: 'bg-blue-50 text-blue-700',
  panel: 'bg-purple-50 text-purple-700',
}

function fmtDate(d: string): string {
  const date = new Date(d)
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) +
    ' at ' + date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

function fmtDateShort(d: string): string {
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function isUpcoming(iv: ApiInterview): boolean {
  return iv.status === 'scheduled' || iv.status === 'in_progress'
}

function scoreColor(s: number): string {
  if (s >= 85) return '#16A34A'
  if (s >= 70) return '#D97706'
  return '#DC2626'
}

function Skeleton({ className }: { className?: string }) {
  return <div className={`bg-[#F0EDE8] animate-pulse rounded ${className ?? ''}`} />
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function CandidateInterviewsPage() {
  const [interviews, setInterviews] = useState<ApiInterview[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming')

  useEffect(() => {
    apiFetch<{ success: boolean; data: ApiInterview[] }>('/api/interviews?limit=50')
      .then(r => setInterviews(r.data))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const upcoming = interviews.filter(isUpcoming)
  const past = interviews.filter(i => i.status === 'completed' || i.status === 'cancelled')

  const displayed = tab === 'upcoming' ? upcoming : past

  return (
    <div className="bg-[#FAF8F5] min-h-full py-2">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
        <h1 className="text-2xl font-semibold text-[#1C1C1C]">My Interviews</h1>
        <p className="text-sm text-[#6B6B6B] mt-1">Manage and join your scheduled interviews</p>
      </motion.div>

      {/* Stats */}
      {!loading && (
        <div className="grid grid-cols-3 gap-3 mt-6">
          {[
            { label: 'Upcoming', value: upcoming.length, icon: Calendar, color: '#0F766E' },
            { label: 'Completed', value: past.filter(i => i.status === 'completed').length, icon: CheckCircle, color: '#16A34A' },
            { label: 'AI Interviews', value: interviews.filter(i => i.type === 'ai').length, icon: Zap, color: '#0F766E' },
          ].map(s => (
            <div key={s.label} className="bg-white border border-[#E8E4DD] rounded-xl p-4 shadow-sm flex items-center gap-3">
              <div className="p-2 rounded-lg bg-[#F5F3EF]"><s.icon size={16} strokeWidth={1.5} style={{ color: s.color }} /></div>
              <div><p className="text-xl font-semibold text-[#1C1C1C]">{s.value}</p><p className="text-xs text-[#6B6B6B]">{s.label}</p></div>
            </div>
          ))}
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1 bg-white border border-[#E8E4DD] rounded-lg p-0.5 mt-6 mb-5 w-fit shadow-sm">
        {([['upcoming', 'Upcoming'], ['past', 'Past']] as const).map(([key, label]) => (
          <button key={key} onClick={() => setTab(key)}
            className={`px-5 py-1.5 rounded-md text-sm font-medium transition-all duration-150 cursor-pointer ${tab === key ? 'bg-[#F0FDFA] text-[#0F766E]' : 'text-[#6B6B6B] hover:text-[#1C1C1C]'}`}>
            {label}
          </button>
        ))}
      </div>

      {/* List */}
      {loading ? (
        <div className="space-y-3">{[1, 2].map(i => <Skeleton key={i} className="h-28 rounded-xl" />)}</div>
      ) : displayed.length === 0 ? (
        <div className="bg-white border border-[#E8E4DD] rounded-xl p-16 text-center shadow-sm">
          {tab === 'upcoming' ? (
            <>
              <Calendar size={36} strokeWidth={1.5} className="text-[#D1C9BB] mx-auto mb-3" />
              <p className="font-semibold text-[#1C1C1C]">No upcoming interviews</p>
              <p className="text-sm text-[#6B6B6B] mt-1">When a recruiter schedules an interview, it will appear here</p>
            </>
          ) : (
            <>
              <CheckCircle size={36} strokeWidth={1.5} className="text-[#D1C9BB] mx-auto mb-3" />
              <p className="font-semibold text-[#1C1C1C]">No past interviews yet</p>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {displayed.map((iv, i) => {
            const role = iv.jobId?.title ?? 'Position'
            const dept = iv.jobId?.department ?? ''
            const typeLabel = TYPE_LABEL[iv.type] ?? iv.type
            const score = iv.aiScores?.overall ?? 0

            return (
              <motion.div key={iv._id}
                initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}
                className="bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm hover:shadow-[0_2px_8px_0_rgba(0,0,0,0.05)] transition-shadow">
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <h3 className="font-semibold text-[#1C1C1C] text-sm">{role}</h3>
                      <span className={`text-xs px-2 py-0.5 rounded-md font-medium ${TYPE_STYLE[iv.type] || 'bg-[#F5F3EF] text-[#6B6B6B]'}`}>{typeLabel}</span>
                      {iv.status === 'in_progress' && (
                        <span className="text-xs font-semibold text-[#DC2626] bg-red-50 px-2 py-0.5 rounded-md animate-pulse">LIVE</span>
                      )}
                    </div>
                    {dept && <p className="text-xs text-[#6B6B6B]">{dept}</p>}
                    <div className="flex items-center gap-4 mt-2 text-xs text-[#6B6B6B] flex-wrap">
                      {iv.scheduledAt && isUpcoming(iv) && (
                        <span className="flex items-center gap-1">
                          <Calendar size={11} strokeWidth={1.5} />{fmtDate(iv.scheduledAt)}
                        </span>
                      )}
                      {iv.completedAt && !isUpcoming(iv) && (
                        <span className="flex items-center gap-1">
                          <CheckCircle size={11} strokeWidth={1.5} className="text-[#16A34A]" />Completed {fmtDateShort(iv.completedAt)}
                        </span>
                      )}
                      {iv.duration && (
                        <span className="flex items-center gap-1"><Clock size={11} strokeWidth={1.5} />{iv.duration} min</span>
                      )}
                    </div>
                  </div>

                  {/* Action / Score */}
                  <div className="flex flex-col items-end gap-2 flex-shrink-0">
                    {isUpcoming(iv) ? (
                      <>
                        {iv.scheduledAt && new Date(iv.scheduledAt) > new Date() && (
                          <p className="text-xs text-[#6B6B6B]">Prepare your setup</p>
                        )}
                        <Link href={`/candidate/interview/${iv._id}`}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                            iv.status === 'in_progress'
                              ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
                              : 'bg-[#0F766E] hover:bg-[#115E59] text-white'
                          }`}>
                          <Play size={11} strokeWidth={1.5} />
                          {iv.status === 'in_progress' ? 'Rejoin Interview' : 'Join Interview'}
                        </Link>
                      </>
                    ) : iv.status === 'completed' ? (
                      <div className="text-right">
                        {score > 0 ? (
                          <p className="text-lg font-bold" style={{ color: scoreColor(score) }}>{score}<span className="text-xs text-[#9CA3AF] font-normal">/100</span></p>
                        ) : (
                          <p className="text-xs text-[#9CA3AF]">Results pending</p>
                        )}
                        <Link href={`/candidate/interview/${iv._id}`}
                          className="flex items-center gap-1 text-xs text-[#0F766E] hover:text-[#115E59] mt-1">
                          View Report<ChevronRight size={11} strokeWidth={1.5} />
                        </Link>
                      </div>
                    ) : (
                      <span className="text-xs text-[#9CA3AF] bg-[#F5F3EF] px-2 py-1 rounded-md">Cancelled</span>
                    )}
                  </div>
                </div>

                {/* Tips for upcoming AI interview */}
                {isUpcoming(iv) && iv.type === 'ai' && (
                  <div className="mt-3 flex items-start gap-2 bg-[#F0FDFA] rounded-lg px-3 py-2 border border-[#CCFBF1]">
                    <AlertCircle size={13} className="text-[#0F766E] flex-shrink-0 mt-0.5" strokeWidth={1.5} />
                    <p className="text-xs text-[#0F766E]">
                      This is an AI-proctored interview. Ensure you&apos;re in a quiet, well-lit space with a stable internet connection.
                    </p>
                  </div>
                )}

                {/* Score breakdown for completed with AI scores */}
                {iv.status === 'completed' && iv.aiScores && (
                  <div className="mt-3 grid grid-cols-4 gap-2 pt-3 border-t border-[#F5F3EF]">
                    {[
                      ['Communication', iv.aiScores.communication],
                      ['Technical', iv.aiScores.technical],
                      ['Behavioral', iv.aiScores.behavioral],
                      ['Confidence', iv.aiScores.confidence],
                    ].map(([label, val]) => (
                      <div key={label as string} className="text-center">
                        <p className="text-sm font-semibold" style={{ color: scoreColor(val as number) }}>{val as number}</p>
                        <p className="text-[10px] text-[#9CA3AF] mt-0.5">{label as string}</p>
                      </div>
                    ))}
                  </div>
                )}
              </motion.div>
            )
          })}
        </div>
      )}

      {/* Tip card */}
      {!loading && upcoming.some(i => i.type === 'ai') && (
        <div className="mt-6 bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-[#F0FDFA]"><Video size={16} strokeWidth={1.5} className="text-[#0F766E]" /></div>
            <div>
              <p className="text-sm font-semibold text-[#1C1C1C]">Tips for AI Interviews</p>
              <ul className="mt-2 space-y-1 text-xs text-[#6B6B6B] list-disc list-inside">
                <li>Find a quiet space with good lighting</li>
                <li>Look at the camera when answering</li>
                <li>Speak clearly and at a moderate pace</li>
                <li>Have your ID ready for verification</li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
