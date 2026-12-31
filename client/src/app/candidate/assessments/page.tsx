'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import {
  Clock, BookOpen, CheckCircle, Lock, Code2, ListChecks,
  BrainCircuit, BarChart2, Zap,
} from 'lucide-react'
import { apiFetch } from '@/lib/api'

// ─── Types ─────────────────────────────────────────────────────────────────────

interface PendingAssessment {
  _id: string
  assessmentId: string | null
  applicationId: string
  title: string
  type: string
  timeLimit: number
  passingScore: number
  dueDate?: string
  company: string
  jobDepartment: string
  status: 'pending'
}

interface ExpiredAssessment {
  _id: string
  assessmentId: string | null
  applicationId: string
  title: string
  type: string
  timeLimit: number
  passingScore: number
  dueDate?: string
  company: string
  jobDepartment: string
  status: 'expired'
}

interface CompletedAssessment {
  _id: string
  assessmentId: string | null
  applicationId: string
  title: string
  type: string
  timeLimit: number
  passingScore: number
  company: string
  jobDepartment: string
  status: 'completed'
  score: number
  completedAt: string
}

type Assessment = PendingAssessment | CompletedAssessment | ExpiredAssessment

type TabType = 'all' | 'pending' | 'completed' | 'expired'

// ─── Helpers ──────────────────────────────────────────────────────────────────

const TYPE_ICON: Record<string, React.ElementType> = {
  coding: Code2, aptitude: BrainCircuit, mcq: ListChecks, behavioral: ListChecks,
}

function Skeleton({ className }: { className?: string }) {
  return <div className={`bg-[#F0EDE8] animate-pulse rounded ${className ?? ''}`} />
}

function compInitials(name: string): string {
  return name.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase().slice(0, 2)
}

function fmtDate(d: string): string {
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

// ─── Sub-components ────────────────────────────────────────────────────────────

function PendingCard({ a }: { a: PendingAssessment }) {
  const TypeIcon = TYPE_ICON[a.type] ?? ListChecks
  const href = a.assessmentId ? `/candidate/assessments/${a.assessmentId}?applicationId=${a.applicationId}` : ''
  return (
    <div className="bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-full bg-[#F0FDFA] flex items-center justify-center text-[#0F766E] font-bold text-xs">
            {compInitials(a.company)}
          </div>
          <span className="text-xs text-[#6B6B6B] truncate max-w-[140px]">{a.company}</span>
        </div>
        <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-[#FFFBEB] text-[#D97706] border border-[#FDE68A] flex-shrink-0">
          Pending
        </span>
      </div>
      <h3 className="text-base font-semibold text-[#1C1C1C] leading-snug">{a.title}</h3>
      <div className="flex flex-wrap gap-2">
        <span className="inline-flex items-center gap-1.5 bg-[#F5F3EF] text-[#6B6B6B] text-xs px-2.5 py-1 rounded-full">
          <TypeIcon className="w-3.5 h-3.5" strokeWidth={1.5} />{a.type.charAt(0).toUpperCase() + a.type.slice(1)}
        </span>
        <span className="bg-[#F5F3EF] text-[#6B6B6B] text-xs px-2.5 py-1 rounded-full">Pass: {a.passingScore}%</span>
        <span className="inline-flex items-center gap-1 bg-[#F5F3EF] text-[#6B6B6B] text-xs px-2.5 py-1 rounded-full">
          <Clock className="w-3 h-3" strokeWidth={1.5} />{a.timeLimit} min
        </span>
        {a.dueDate && (
          <span className="bg-[#FFFBEB] text-[#D97706] text-xs px-2.5 py-1 rounded-full">
            Due {fmtDate(a.dueDate)}
          </span>
        )}
      </div>
      <div className="bg-[#F5F3EF] h-1 rounded-full overflow-hidden mt-1">
        <div className="h-full w-0 bg-[#0F766E] rounded-full" />
      </div>
      {href ? (
        <Link href={href}
          className="w-full flex items-center justify-center gap-2 bg-[#0F766E] hover:bg-[#115E59] text-white rounded-lg py-2.5 text-sm font-medium transition-colors duration-200 cursor-pointer">
          <Zap className="w-4 h-4" strokeWidth={1.5} />Start Assessment
        </Link>
      ) : (
        <div className="w-full flex items-center justify-center gap-2 bg-[#F5F3EF] text-[#6B6B6B] rounded-lg py-2.5 text-xs font-medium">
          <Clock className="w-3.5 h-3.5" strokeWidth={1.5} />Assessment link pending — awaiting recruiter
        </div>
      )}
    </div>
  )
}

function ExpiredCard({ a }: { a: ExpiredAssessment }) {
  return (
    <div className="bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm flex flex-col gap-4 opacity-75">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-full bg-[#F5F3EF] flex items-center justify-center text-[#6B6B6B] font-bold text-xs">
            {compInitials(a.company)}
          </div>
          <span className="text-xs text-[#6B6B6B] truncate max-w-[140px]">{a.company}</span>
        </div>
        <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA] flex-shrink-0">
          Expired
        </span>
      </div>
      <h3 className="text-base font-semibold text-[#1C1C1C] leading-snug">{a.title}</h3>
      <div className="flex flex-wrap gap-2">
        <span className="bg-[#F5F3EF] text-[#6B6B6B] text-xs px-2.5 py-1 rounded-full">
          {a.dueDate ? `Closed ${fmtDate(a.dueDate)}` : 'Deadline passed'}
        </span>
      </div>
      <div className="w-full flex items-center justify-center gap-2 bg-[#F5F3EF] text-[#9CA3AF] rounded-lg py-2.5 text-sm font-medium">
        <Lock className="w-4 h-4" strokeWidth={1.5} />Submission Closed
      </div>
    </div>
  )
}

function CompletedCard({ a }: { a: CompletedAssessment }) {
  const score = a.score ?? 0
  const scoreColor = score >= 80 ? 'text-[#16A34A]' : score >= 60 ? 'text-[#D97706]' : 'text-[#DC2626]'
  return (
    <div className="bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <div className="w-7 h-7 rounded-full bg-[#F0FDFA] flex items-center justify-center text-[#0F766E] font-bold text-xs flex-shrink-0">
          {compInitials(a.company)}
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-base font-semibold text-[#1C1C1C] leading-snug">{a.title}</h3>
          <p className="text-xs text-[#6B6B6B] mt-0.5">{a.company}</p>
        </div>
        <CheckCircle className="w-4 h-4 text-[#16A34A] flex-shrink-0" strokeWidth={1.5} />
      </div>
      <div className="flex items-end justify-between">
        <div>
          <p className="text-xs text-[#6B6B6B] mb-1">Score</p>
          <span className={`text-2xl font-bold ${scoreColor}`}>
            {score}<span className="text-sm text-[#6B6B6B] font-normal">/100</span>
          </span>
        </div>
        <p className="text-xs text-[#6B6B6B]">Completed {fmtDate(a.completedAt)}</p>
      </div>
      <div className="space-y-2">
        <div>
          <div className="flex justify-between mb-1">
            <span className="text-xs text-[#6B6B6B] flex items-center gap-1"><BarChart2 className="w-3 h-3" strokeWidth={1.5} /> Score</span>
            <span className="text-xs text-[#6B6B6B]">{score}%</span>
          </div>
          <div className="bg-[#F5F3EF] h-1.5 rounded-full overflow-hidden">
            <div className="h-full bg-[#0F766E] rounded-full" style={{ width: `${score}%` }} />
          </div>
        </div>
        <div>
          <div className="flex justify-between mb-1">
            <span className="text-xs text-[#6B6B6B]">Passing score</span>
            <span className="text-xs text-[#6B6B6B]">{a.passingScore}%</span>
          </div>
          <div className="bg-[#F5F3EF] h-1.5 rounded-full overflow-hidden">
            <div className={`h-full rounded-full ${score >= a.passingScore ? 'bg-[#16A34A]' : 'bg-[#DC2626]'}`} style={{ width: `${a.passingScore}%` }} />
          </div>
        </div>
      </div>
      <div className={`text-xs font-medium px-3 py-2 rounded-lg ${score >= a.passingScore ? 'bg-emerald-50 text-[#16A34A]' : 'bg-[#FEF2F2] text-[#DC2626]'}`}>
        {score >= a.passingScore ? '✓ Passed' : '✗ Did not pass'}
      </div>
    </div>
  )
}

// ─── Main Page ─────────────────────────────────────────────────────────────────

export default function AssessmentsPage() {
  const [activeTab, setActiveTab] = useState<TabType>('all')
  const [pending, setPending] = useState<PendingAssessment[]>([])
  const [completed, setCompleted] = useState<CompletedAssessment[]>([])
  const [expired, setExpired] = useState<ExpiredAssessment[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    apiFetch<{
      success: boolean
      data: { pending: PendingAssessment[]; completed: CompletedAssessment[]; expired?: ExpiredAssessment[] }
    }>('/api/assessments/me')
      .then(r => {
        setPending(r.data.pending)
        setCompleted(r.data.completed)
        setExpired(r.data.expired ?? [])
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const all: Assessment[] = [...pending, ...completed, ...expired]

  const displayed: Assessment[] =
    activeTab === 'pending' ? pending :
    activeTab === 'completed' ? completed :
    activeTab === 'expired' ? expired :
    all

  const tabs: { key: TabType; label: string; count: number }[] = [
    { key: 'all',       label: 'All',       count: all.length },
    { key: 'pending',   label: 'Pending',   count: pending.length },
    { key: 'completed', label: 'Completed', count: completed.length },
    { key: 'expired',   label: 'Expired',   count: expired.length },
  ]

  return (
    <div className="bg-[#FAF8F5] min-h-full px-6 py-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-[#1C1C1C]">Assessments</h1>
          <p className="text-sm text-[#6B6B6B] mt-1">Track and complete your assigned assessments</p>
        </div>
      </div>

      <div className="border-b border-[#E8E4DD] mb-6 flex items-center gap-6 overflow-x-auto">
        {tabs.map(tab => (
          <button key={tab.key} onClick={() => setActiveTab(tab.key)}
            className={`flex items-center gap-1.5 pb-3 text-sm font-medium whitespace-nowrap transition-colors duration-200 cursor-pointer border-b-2 -mb-px ${
              activeTab === tab.key ? 'text-[#0F766E] border-[#0F766E]' : 'text-[#6B6B6B] border-transparent hover:text-[#1C1C1C]'
            }`}>
            {tab.label}
            <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${activeTab === tab.key ? 'bg-[#F0FDFA] text-[#0F766E]' : 'bg-[#F5F3EF] text-[#6B6B6B]'}`}>
              {loading ? '…' : tab.count}
            </span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[0, 1].map(i => (
            <div key={i} className="bg-white border border-[#E8E4DD] rounded-xl p-5">
              <Skeleton className="h-5 w-3/4 mb-3" />
              <Skeleton className="h-4 w-1/2 mb-3" />
              <Skeleton className="h-8 w-full rounded-lg" />
            </div>
          ))}
        </div>
      ) : displayed.length === 0 ? (
        <div className="text-center py-16">
          <BookOpen className="w-10 h-10 text-[#E8E4DD] mx-auto mb-3" strokeWidth={1.5} />
          {all.length === 0 ? (
            <>
              <p className="text-sm font-medium text-[#1C1C1C]">No assessments assigned yet</p>
              <p className="text-sm text-[#6B6B6B] mt-1">When a recruiter assigns you an assessment, it will appear here</p>
            </>
          ) : (
            <>
              <p className="text-sm font-medium text-[#1C1C1C]">No assessments in this category</p>
              <p className="text-sm text-[#6B6B6B] mt-1">Check back later or switch tabs</p>
            </>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {displayed.map(a => {
            if (a.status === 'pending') return <PendingCard key={`${a.applicationId}-${a._id}`} a={a as PendingAssessment} />
            if (a.status === 'completed') return <CompletedCard key={`${a.applicationId}-${a._id}`} a={a as CompletedAssessment} />
            return <ExpiredCard key={`${a.applicationId}-${a._id}`} a={a as ExpiredAssessment} />
          })}
        </div>
      )}
    </div>
  )
}
