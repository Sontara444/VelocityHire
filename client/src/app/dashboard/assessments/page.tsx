'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ClipboardCheck, Plus, Search, Clock, Award, CheckCircle,
  Users, Sparkles, Trash2, Send, BarChart2, X, Edit3, RotateCcw,
} from 'lucide-react'
import { apiFetch } from '@/lib/api'

interface JobOption {
  _id: string
  title: string
  department: string
  skills?: string[]
}

interface QuestionItem {
  id?: string
  text: string
  options: string[]
  correct: number | string
  starterCode?: string
  expectedKeywords?: string[]
  explanation?: string
  difficulty: 'easy' | 'medium' | 'hard'
  points: number
  tags: string[]
}

interface ApiAssessment {
  _id: string
  title: string
  description: string
  type: 'coding' | 'mcq' | 'aptitude' | 'behavioral'
  jobId: { _id: string; title: string; department: string } | string | null
  timeLimit: number
  passingScore: number
  dueDate?: string
  totalPoints: number
  questionCount?: number
  questions?: QuestionItem[]
  isActive: boolean
  createdAt: string
}

interface CandidateApp {
  _id: string
  candidateId: { _id: string; name: string; email: string } | null
  jobId: { _id: string; title: string } | null
  stage: string
}

interface AssignmentStatusRow {
  applicationId: string
  candidate: { _id: string; name: string; email: string } | null
  job?: { _id: string; title: string } | null
  stage: string
  status: 'not_started' | 'in_progress' | 'completed'
  score: number | null
  passed: boolean | null
  assignedAt?: string
  startedAt?: string | null
  completedAt?: string | null
  emailSent?: boolean
}

interface ResultsResponse {
  assessment: { id: string; title: string; passingScore: number; totalPoints: number }
  results: Array<{
    applicationId?: string
    candidate: { _id: string; name: string; email: string } | null
    score: number
    stage: string
    status?: string
    appliedAt: string
    passed: boolean
  }>
  assignments?: AssignmentStatusRow[]
  summary: {
    total: number
    passed: number
    failed: number
    averageScore: number
    assignedTotal?: number
    notStarted?: number
    inProgress?: number
    completed?: number
  }
}

const STATUS_BADGE: Record<
  'not_started' | 'in_progress' | 'completed',
  { label: string; style: string }
> = {
  not_started: { label: 'Not Started', style: 'bg-[#FFFBEB] text-[#D97706]' },
  in_progress: { label: 'In Progress', style: 'bg-[#EFF6FF] text-[#2563EB]' },
  completed:   { label: 'Completed',   style: 'bg-[#F0FDF4] text-[#16A34A]' },
}

const TYPE_STYLE: Record<string, string> = {
  mcq:        'bg-[#F0FDFA] text-[#0F766E]',
  coding:     'bg-[#EFF6FF] text-[#2563EB]',
  aptitude:   'bg-[#FFFBEB] text-[#D97706]',
  behavioral: 'bg-[#F5F3FF] text-[#7C3AED]',
}

function emptyQuestion(forType: 'mcq' | 'coding' | 'aptitude' | 'behavioral' = 'mcq'): QuestionItem {
  if (forType === 'coding') {
    return {
      text: '',
      options: [],
      correct: '',
      starterCode: 'function solve(input) {\n  // Write your solution here\n  return input\n}',
      expectedKeywords: [],
      explanation: '',
      difficulty: 'medium',
      points: 15,
      tags: [],
    }
  }
  return {
    text: '',
    options: ['', '', '', ''],
    correct: 0,
    explanation: '',
    difficulty: 'medium',
    points: 10,
    tags: [],
  }
}

export default function DashboardAssessmentsPage() {
  const [assessments, setAssessments] = useState<ApiAssessment[]>([])
  const [jobs, setJobs] = useState<JobOption[]>([])
  const [candidates, setCandidates] = useState<CandidateApp[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [actionError, setActionError] = useState('')

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [type, setType] = useState<'mcq' | 'coding' | 'aptitude' | 'behavioral'>('mcq')
  const [jobId, setJobId] = useState('')
  const [timeLimit, setTimeLimit] = useState(30)
  const [passingScore, setPassingScore] = useState(70)
  const [dueDate, setDueDate] = useState('')
  const [questions, setQuestions] = useState<QuestionItem[]>([emptyQuestion()])
  const [saving, setSaving] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [formError, setFormError] = useState('')

  // Assign Modal
  const [assignTarget, setAssignTarget] = useState<ApiAssessment | null>(null)
  const [selectedAppId, setSelectedAppId] = useState('')
  const [assigning, setAssigning] = useState(false)
  const [assignMsg, setAssignMsg] = useState('')
  const [devAssessmentUrl, setDevAssessmentUrl] = useState('')

  // Results Modal
  const [resultsData, setResultsData] = useState<ResultsResponse | null>(null)
  const [loadingResults, setLoadingResults] = useState(false)
  const [resultsOpen, setResultsOpen] = useState(false)

  const loadAll = useCallback(async () => {
    const [aRes, jRes, cRes] = await Promise.allSettled([
      apiFetch<{ success: boolean; data: ApiAssessment[] }>('/api/assessments?limit=50'),
      apiFetch<{ success: boolean; data: JobOption[] }>('/api/jobs?limit=50'),
      apiFetch<{ success: boolean; data: CandidateApp[] }>('/api/candidates?limit=100'),
    ])
    if (aRes.status === 'fulfilled') setAssessments(aRes.value.data)
    if (jRes.status === 'fulfilled') setJobs(jRes.value.data)
    if (cRes.status === 'fulfilled') setCandidates(cRes.value.data)
    setLoading(false)
  }, [])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const openCreate = () => {
    setEditingId(null)
    setTitle('')
    setDescription('')
    setType('mcq')
    setJobId(jobs[0]?._id ?? '')
    setTimeLimit(30)
    setPassingScore(70)
    setDueDate('')
    setQuestions([emptyQuestion()])
    setFormError('')
    setModalOpen(true)
  }

  const openEdit = async (a: ApiAssessment) => {
    setFormError('')
    setEditingId(a._id)
    setTitle(a.title)
    setDescription(a.description)
    setType(a.type)
    setJobId(typeof a.jobId === 'object' && a.jobId ? a.jobId._id : String(a.jobId ?? ''))
    setTimeLimit(a.timeLimit)
    setPassingScore(a.passingScore)
    setDueDate(a.dueDate ? a.dueDate.slice(0, 10) : '')
    setModalOpen(true)
    try {
      const full = await apiFetch<{ success: boolean; data: ApiAssessment }>(`/api/assessments/${a._id}`)
      setQuestions(
        full.data.questions && full.data.questions.length > 0
          ? full.data.questions
          : [emptyQuestion()]
      )
    } catch {
      setQuestions([emptyQuestion()])
    }
  }

  const handleGenerateQuestions = async () => {
    const selectedJob = jobs.find(j => j._id === jobId)
    setGenerating(true)
    setFormError('')
    try {
      const res = await apiFetch<{ success: boolean; data: QuestionItem[] }>('/api/assessments/generate', {
        method: 'POST',
        body: JSON.stringify({
          jobTitle: selectedJob?.title || title || 'Software Engineer',
          skills: selectedJob?.skills ?? [],
          count: 5,
          type,
        }),
      })
      setQuestions(res.data)
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Failed to generate questions')
    } finally {
      setGenerating(false)
    }
  }

  const handleSaveAssessment = async () => {
    if (!title.trim() || !description.trim()) {
      setFormError('Title and description are required.')
      return
    }
    const cleanQuestions = questions
      .filter(q => q.text.trim())
      .map(q => ({
        ...q,
        text: q.text.trim(),
        options: q.options.map(o => o.trim()).filter(Boolean),
      }))
    setSaving(true)
    setFormError('')
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        type,
        jobId: jobId || null,
        timeLimit,
        passingScore,
        dueDate: dueDate || null,
        questions: cleanQuestions,
      }
      if (editingId) {
        await apiFetch(`/api/assessments/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        })
      } else {
        await apiFetch('/api/assessments', {
          method: 'POST',
          body: JSON.stringify(payload),
        })
      }
      setModalOpen(false)
      await loadAll()
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Failed to save assessment')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleActive = async (a: ApiAssessment) => {
    setActionError('')
    try {
      if (a.isActive) {
        await apiFetch(`/api/assessments/${a._id}`, { method: 'DELETE' })
      } else {
        await apiFetch(`/api/assessments/${a._id}`, {
          method: 'PUT',
          body: JSON.stringify({ isActive: true }),
        })
      }
      await loadAll()
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Failed to update assessment status')
    }
  }

  const handleOpenAssign = (a: ApiAssessment) => {
    setAssignTarget(a)
    setAssignMsg('')
    setDevAssessmentUrl('')
    const linkedJobId = typeof a.jobId === 'object' && a.jobId ? a.jobId._id : String(a.jobId ?? '')
    const jobMatch = linkedJobId
      ? candidates.find(c => c.jobId?._id === linkedJobId)
      : undefined
    setSelectedAppId(jobMatch?._id ?? candidates[0]?._id ?? '')
  }

  const handleAssignSubmit = async () => {
    if (!assignTarget || !selectedAppId) return
    setAssigning(true)
    setAssignMsg('')
    setDevAssessmentUrl('')
    try {
      const res = await apiFetch<{
        success: boolean
        data?: { emailSent?: boolean; alreadyInvited?: boolean; devAssessmentUrl?: string }
      }>(`/api/assessments/${assignTarget._id}/assign`, {
        method: 'POST',
        body: JSON.stringify({ applicationId: selectedAppId }),
      })
      if (res.data?.alreadyInvited) {
        setAssignMsg('Assessment invitation was already emailed to this candidate.')
      } else if (res.data?.emailSent) {
        setAssignMsg('Assessment assigned and invitation email sent to candidate.')
      } else {
        setAssignMsg('Assessment assigned and candidate moved to Assessment stage.')
        if (res.data?.devAssessmentUrl) setDevAssessmentUrl(res.data.devAssessmentUrl)
      }
      await loadAll()
    } catch (e) {
      setAssignMsg(e instanceof Error ? e.message : 'Failed to assign')
    } finally {
      setAssigning(false)
    }
  }

  const handleViewResults = async (a: ApiAssessment) => {
    setResultsOpen(true)
    setLoadingResults(true)
    setResultsData(null)
    try {
      const res = await apiFetch<{ success: boolean; data: ResultsResponse }>(`/api/assessments/${a._id}/results`)
      setResultsData(res.data)
    } catch (e) {
      setResultsOpen(false)
      setActionError(e instanceof Error ? e.message : 'Failed to load assessment results')
    } finally {
      setLoadingResults(false)
    }
  }

  const filtered = assessments.filter(a => {
    const q = search.toLowerCase()
    const matchesSearch = a.title.toLowerCase().includes(q) || a.description.toLowerCase().includes(q)
    const matchesType = typeFilter === 'all' || a.type === typeFilter
    return matchesSearch && matchesType
  })

  const activeCount = assessments.filter(a => a.isActive).length
  const totalQ = assessments.reduce((s, a) => s + (a.questionCount ?? 0), 0)
  const avgPass = assessments.length > 0
    ? Math.round(assessments.reduce((s, a) => s + a.passingScore, 0) / assessments.length)
    : 0

  return (
    <div className="min-h-full bg-[#FAF8F5] p-8">
      <div className="flex items-start justify-between gap-4 mb-8 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold text-[#1C1C1C] tracking-tight">Assessments</h1>
          <p className="text-sm text-[#6B6B6B] mt-1">Create, assign, and review candidate skill assessments</p>
        </div>
        <button
          onClick={openCreate}
          className="flex items-center gap-2 bg-[#0F766E] hover:bg-[#115E59] text-white px-4 py-2 rounded-lg text-sm font-medium cursor-pointer transition-colors"
        >
          <Plus size={16} strokeWidth={1.5} />Create Assessment
        </button>
      </div>

      {actionError && (
        <div className="mb-4 flex items-center justify-between gap-2 bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] rounded-lg px-4 py-2 text-xs">
          <span>{actionError}</span>
          <button onClick={() => setActionError('')} className="cursor-pointer"><X size={13} /></button>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        {[
          { label: 'Total Assessments', value: assessments.length, icon: ClipboardCheck, color: '#0F766E' },
          { label: 'Active',            value: activeCount,        icon: CheckCircle,    color: '#16A34A' },
          { label: 'Total Questions',   value: totalQ,             icon: Award,          color: '#2563EB' },
          { label: 'Avg Passing Score', value: `${avgPass}%`,      icon: BarChart2,      color: '#D97706' },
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

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search size={15} strokeWidth={1.5} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF]" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search assessments..."
            className="w-full bg-white border border-[#E8E4DD] rounded-lg pl-9 pr-4 py-2 text-sm text-[#1C1C1C] placeholder:text-[#9CA3AF]"
          />
        </div>
        <select
          value={typeFilter}
          onChange={e => setTypeFilter(e.target.value)}
          className="bg-white border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm text-[#1C1C1C] cursor-pointer"
        >
          <option value="all">All Types</option>
          <option value="mcq">MCQ</option>
          <option value="coding">Coding</option>
          <option value="aptitude">Aptitude</option>
          <option value="behavioral">Behavioral</option>
        </select>
      </div>

      {/* List */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map(i => <div key={i} className="h-44 bg-[#F0EDE8] animate-pulse rounded-xl" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-[#E8E4DD] rounded-xl p-16 text-center shadow-sm">
          <ClipboardCheck className="w-10 h-10 text-[#D1C9BB] mx-auto mb-3" strokeWidth={1.5} />
          <p className="font-medium text-[#1C1C1C]">No assessments found</p>
          <p className="text-sm text-[#6B6B6B] mt-1">Create an assessment to evaluate candidates</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((a, idx) => {
            const jobTitle = typeof a.jobId === 'object' && a.jobId ? a.jobId.title : 'General / Any Role'
            return (
              <motion.div
                key={a._id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.05 }}
                className="bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <h3 className="text-base font-semibold text-[#1C1C1C]">{a.title}</h3>
                      <p className="text-xs text-[#6B6B6B] mt-0.5">{jobTitle}</p>
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <span className={`text-xs px-2 py-0.5 rounded-md font-medium uppercase ${TYPE_STYLE[a.type] ?? 'bg-[#F5F3EF] text-[#6B6B6B]'}`}>
                        {a.type}
                      </span>
                      {!a.isActive && (
                        <span className="text-xs px-2 py-0.5 rounded-md bg-[#FEF2F2] text-[#DC2626] font-medium">Inactive</span>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-[#6B6B6B] line-clamp-2 mb-4">{a.description}</p>
                  <div className="flex items-center gap-4 text-xs text-[#6B6B6B] mb-4 flex-wrap">
                    <span className="flex items-center gap-1"><Clock size={12} />{a.timeLimit} min</span>
                    <span className="flex items-center gap-1"><Award size={12} />Pass: {a.passingScore}%</span>
                    <span>{a.questionCount ?? 0} questions · {a.totalPoints} pts</span>
                    {a.dueDate && (
                      <span className={`px-2 py-0.5 rounded font-medium ${
                        new Date(a.dueDate) < new Date()
                          ? 'bg-[#FEF2F2] text-[#DC2626]'
                          : 'bg-[#FFFBEB] text-[#D97706]'
                      }`}>
                        {new Date(a.dueDate) < new Date() ? 'Expired ' : 'Due '}
                        {new Date(a.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#E8E4DD] flex-wrap">
                  <div className="flex items-center gap-2">
                    <button onClick={() => handleViewResults(a)}
                      className="flex items-center gap-1 text-xs border border-[#E8E4DD] hover:bg-[#F5F3EF] text-[#1C1C1C] px-2.5 py-1.5 rounded-lg cursor-pointer font-medium">
                      <BarChart2 size={12} />Results
                    </button>
                    <button onClick={() => openEdit(a)}
                      className="flex items-center gap-1 text-xs border border-[#E8E4DD] hover:bg-[#F5F3EF] text-[#6B6B6B] px-2.5 py-1.5 rounded-lg cursor-pointer">
                      <Edit3 size={12} />Edit
                    </button>
                    <button onClick={() => handleToggleActive(a)}
                      className={`flex items-center gap-1 text-xs border px-2.5 py-1.5 rounded-lg cursor-pointer ${
                        a.isActive
                          ? 'border-[#FECACA] hover:bg-[#FEF2F2] text-[#DC2626]'
                          : 'border-[#BBF7D0] hover:bg-[#F0FDF4] text-[#16A34A]'
                      }`}>
                      {a.isActive ? <><Trash2 size={12} />Deactivate</> : <><RotateCcw size={12} />Reactivate</>}
                    </button>
                  </div>
                  <button onClick={() => handleOpenAssign(a)} disabled={!a.isActive}
                    className="flex items-center gap-1.5 bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-40 text-white text-xs px-3 py-1.5 rounded-lg cursor-pointer font-medium">
                    <Send size={12} />Assign
                  </button>
                </div>
              </motion.div>
            )
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      <AnimatePresence>
        {modalOpen && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/20 z-50 flex items-center justify-center p-4"
            onClick={e => e.target === e.currentTarget && setModalOpen(false)}>
            <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }}
              className="bg-white rounded-2xl border border-[#E8E4DD] shadow-xl max-w-2xl w-full max-h-[90vh] flex flex-col">
              <div className="px-6 py-4 border-b border-[#E8E4DD] flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#1C1C1C]">
                  {editingId ? 'Edit Assessment' : 'Create Assessment'}
                </h2>
                <button onClick={() => setModalOpen(false)} className="p-1.5 hover:bg-[#F5F3EF] rounded-lg cursor-pointer text-[#6B6B6B]"><X size={16} /></button>
              </div>

              <div className="p-6 space-y-4 overflow-y-auto flex-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Title</label>
                    <input value={title} onChange={e => setTitle(e.target.value)} placeholder="React & TypeScript Test"
                      className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Job Role (Optional)</label>
                    <select value={jobId} onChange={e => setJobId(e.target.value)}
                      className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm bg-white">
                      <option value="">{jobs.length === 0 ? 'General / Any Role (No jobs posted yet)' : 'General / Any Role'}</option>
                      {jobs.map(j => <option key={j._id} value={j._id}>{j.title}</option>)}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Description</label>
                  <textarea rows={2} value={description} onChange={e => setDescription(e.target.value)} placeholder="Brief assessment overview..."
                    className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm resize-none" />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Type</label>
                    <select
                      value={type}
                      onChange={e => {
                        const nextType = e.target.value as typeof type
                        setType(nextType)
                        if (!editingId && questions.length === 1 && !questions[0].text.trim()) {
                          setQuestions([emptyQuestion(nextType)])
                        }
                      }}
                      className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm bg-white"
                    >
                      <option value="mcq">MCQ</option>
                      <option value="aptitude">Aptitude</option>
                      <option value="behavioral">Behavioral</option>
                      <option value="coding">Coding</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Time Limit (min)</label>
                    <input type="number" min={5} value={timeLimit} onChange={e => setTimeLimit(Number(e.target.value))}
                      className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Passing Score (%)</label>
                    <input type="number" min={0} max={100} value={passingScore} onChange={e => setPassingScore(Number(e.target.value))}
                      className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Due Date (Optional)</label>
                    <input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)}
                      className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm" />
                  </div>
                </div>

                {/* Questions */}
                <div className="pt-2 border-t border-[#E8E4DD]">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-sm font-semibold text-[#1C1C1C]">Questions ({questions.length})</span>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={handleGenerateQuestions} disabled={generating}
                        className="flex items-center gap-1 text-xs font-medium text-[#0F766E] bg-[#F0FDFA] border border-[#99F6E4] px-2.5 py-1.5 rounded-lg cursor-pointer disabled:opacity-50">
                        <Sparkles size={12} />{generating ? 'Generating…' : 'Generate with AI'}
                      </button>
                      <button type="button" onClick={() => setQuestions(p => [...p, emptyQuestion(type)])}
                        className="flex items-center gap-1 text-xs font-medium border border-[#E8E4DD] px-2.5 py-1.5 rounded-lg cursor-pointer hover:bg-[#F5F3EF]">
                        <Plus size={12} />Add Question
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {questions.map((q, qi) => (
                      <div key={qi} className="border border-[#E8E4DD] rounded-xl p-3 bg-[#FAF8F5] space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#6B6B6B]">Q{qi + 1}</span>
                          <div className="flex items-center gap-2">
                            <input type="number" min={1} value={q.points}
                              onChange={e => setQuestions(prev => prev.map((item, idx) => idx === qi ? { ...item, points: Number(e.target.value) } : item))}
                              className="w-16 bg-white border border-[#E8E4DD] rounded px-2 py-1 text-xs" title="Points" />
                            {questions.length > 1 && (
                              <button onClick={() => setQuestions(prev => prev.filter((_, idx) => idx !== qi))}
                                className="text-xs text-[#DC2626] hover:underline cursor-pointer">Remove</button>
                            )}
                          </div>
                        </div>
                        <input
                          value={q.text}
                          onChange={e => setQuestions(prev => prev.map((item, idx) => idx === qi ? { ...item, text: e.target.value } : item))}
                          placeholder={type === 'coding' ? 'Describe coding challenge & expected function...' : 'Enter question prompt...'}
                          className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-1.5 text-xs"
                        />
                        {type === 'coding' || q.options.length === 0 ? (
                          <div className="space-y-2">
                            <textarea
                              rows={3}
                              value={q.starterCode ?? ''}
                              onChange={e => setQuestions(prev => prev.map((item, idx) => idx === qi ? { ...item, starterCode: e.target.value } : item))}
                              placeholder="Starter code (optional, e.g. function solve(input) { ... })"
                              className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2 text-xs font-mono resize-y"
                            />
                            <input
                              value={(q.expectedKeywords ?? []).join(', ')}
                              onChange={e => setQuestions(prev => prev.map((item, idx) => idx === qi ? {
                                ...item,
                                expectedKeywords: e.target.value.split(',').map(s => s.trim()).filter(Boolean),
                                correct: e.target.value,
                              } : item))}
                              placeholder="Expected concepts / keywords (comma separated, e.g. split, reverse, join)"
                              className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-1.5 text-xs"
                            />
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-2">
                            {[0, 1, 2, 3].map(oi => (
                              <div key={oi} className="flex items-center gap-1.5">
                                <input
                                  type="radio"
                                  name={`correct-${qi}`}
                                  checked={Number(q.correct) === oi}
                                  onChange={() => setQuestions(prev => prev.map((item, idx) => idx === qi ? { ...item, correct: oi } : item))}
                                  title="Mark as correct option"
                                />
                                <input
                                  value={q.options[oi] ?? ''}
                                  onChange={e => setQuestions(prev => prev.map((item, idx) => {
                                    if (idx !== qi) return item
                                    const nextOpts = [...item.options]
                                    nextOpts[oi] = e.target.value
                                    return { ...item, options: nextOpts }
                                  }))}
                                  placeholder={`Option ${String.fromCharCode(65 + oi)}`}
                                  className="flex-1 bg-white border border-[#E8E4DD] rounded px-2 py-1 text-xs"
                                />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {formError && <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">{formError}</p>}
              </div>

              <div className="px-6 py-4 border-t border-[#E8E4DD] flex justify-end gap-2">
                <button onClick={() => setModalOpen(false)} className="px-4 py-2 border border-[#E8E4DD] rounded-lg text-xs font-medium text-[#6B6B6B] cursor-pointer">Cancel</button>
                <button onClick={handleSaveAssessment} disabled={saving}
                  className="px-4 py-2 bg-[#0F766E] hover:bg-[#115E59] text-white rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50">
                  {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Create Assessment'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Assign Modal */}
      <AnimatePresence>
        {assignTarget && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/20 z-50 flex items-center justify-center p-4"
            onClick={e => e.target === e.currentTarget && setAssignTarget(null)}>
            <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }}
              className="bg-white rounded-2xl border border-[#E8E4DD] shadow-xl max-w-md w-full p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#1C1C1C]">Assign Assessment</h2>
                <button onClick={() => setAssignTarget(null)} className="p-1.5 hover:bg-[#F5F3EF] rounded-lg cursor-pointer"><X size={16} /></button>
              </div>
              <p className="text-xs text-[#6B6B6B]">Select a candidate application to assign <strong>{assignTarget.title}</strong>:</p>
              <select value={selectedAppId} onChange={e => setSelectedAppId(e.target.value)}
                className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm bg-white">
                {candidates.length === 0 && <option value="">No applications available</option>}
                {candidates.map(c => (
                  <option key={c._id} value={c._id}>
                    {c.candidateId?.name ?? 'Unknown'} — {c.jobId?.title ?? 'Role'} ({c.stage})
                  </option>
                ))}
              </select>
              {assignMsg && (
                <div className="text-xs bg-[#F0FDFA] text-[#0F766E] border border-[#99F6E4] rounded-lg px-3 py-2 space-y-1.5">
                  <p>{assignMsg}</p>
                  {devAssessmentUrl && (
                    <a
                      href={devAssessmentUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-block font-medium underline text-[#0F766E]"
                    >
                      Open Email Start Assessment Link →
                    </a>
                  )}
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button onClick={() => setAssignTarget(null)} className="px-4 py-2 border border-[#E8E4DD] rounded-lg text-xs font-medium text-[#6B6B6B] cursor-pointer">Close</button>
                <button onClick={handleAssignSubmit} disabled={assigning || !selectedAppId}
                  className="px-4 py-2 bg-[#0F766E] hover:bg-[#115E59] text-white rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50">
                  {assigning ? 'Assigning…' : 'Assign Candidate'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Results Modal */}
      <AnimatePresence>
        {resultsOpen && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/20 z-50 flex items-center justify-center p-4"
            onClick={e => e.target === e.currentTarget && setResultsOpen(false)}>
            <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }}
              className="bg-white rounded-2xl border border-[#E8E4DD] shadow-xl max-w-lg w-full p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#1C1C1C]">
                  {resultsData ? `Results — ${resultsData.assessment.title}` : 'Assessment Results'}
                </h2>
                <button onClick={() => setResultsOpen(false)} className="p-1.5 hover:bg-[#F5F3EF] rounded-lg cursor-pointer"><X size={16} /></button>
              </div>
              {loadingResults ? (
                <div className="py-10 text-center text-xs text-[#6B6B6B]">Loading results…</div>
              ) : !resultsData || ((resultsData.assignments?.length ?? 0) === 0 && resultsData.results.length === 0) ? (
                <div className="py-10 text-center">
                  <Users className="w-8 h-8 text-[#D1C9BB] mx-auto mb-2" strokeWidth={1.5} />
                  <p className="text-sm text-[#6B6B6B]">No candidates assigned yet</p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-4 gap-2 text-center">
                    {[
                      ['Assigned', resultsData.summary.assignedTotal ?? resultsData.summary.total],
                      ['Not Started', resultsData.summary.notStarted ?? 0],
                      ['In Progress', resultsData.summary.inProgress ?? 0],
                      ['Completed', resultsData.summary.completed ?? resultsData.summary.total],
                    ].map(([label, val]) => (
                      <div key={String(label)} className="bg-[#FAF8F5] border border-[#E8E4DD] rounded-lg p-2.5">
                        <p className="text-base font-semibold text-[#1C1C1C]">{val}</p>
                        <p className="text-[11px] text-[#6B6B6B]">{label}</p>
                      </div>
                    ))}
                  </div>
                  {resultsData.summary.total > 0 && (
                    <div className="flex items-center justify-between text-xs text-[#6B6B6B] bg-[#F5F3EF] rounded-lg px-3 py-2">
                      <span>Passed: <strong className="text-[#16A34A]">{resultsData.summary.passed}</strong></span>
                      <span>Failed: <strong className="text-[#DC2626]">{resultsData.summary.failed}</strong></span>
                      <span>Avg Score: <strong className="text-[#1C1C1C]">{resultsData.summary.averageScore}%</strong></span>
                    </div>
                  )}
                  <div className="divide-y divide-[#F5F3EF] max-h-64 overflow-y-auto">
                    {(resultsData.assignments && resultsData.assignments.length > 0
                      ? resultsData.assignments
                      : resultsData.results.map((r, i) => ({
                          applicationId: r.applicationId ?? String(i),
                          candidate: r.candidate,
                          status: 'completed' as const,
                          score: r.score,
                          passed: r.passed,
                          emailSent: false,
                        }))
                    ).map((row, i) => {
                      const badge = STATUS_BADGE[row.status] ?? STATUS_BADGE.not_started
                      return (
                        <div key={row.applicationId ?? i} className="flex items-center justify-between py-2.5 text-xs gap-2">
                          <div className="min-w-0">
                            <p className="font-medium text-[#1C1C1C] truncate">{row.candidate?.name ?? 'Candidate'}</p>
                            <p className="text-[#9CA3AF] truncate">{row.candidate?.email ?? ''}</p>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <span className={`px-2 py-0.5 rounded-full font-medium ${badge.style}`}>
                              {badge.label}
                            </span>
                            {row.status === 'completed' && row.score != null && (
                              <>
                                <span className="font-semibold text-[#1C1C1C]">{row.score}%</span>
                                <span className={`px-2 py-0.5 rounded-full font-medium ${row.passed ? 'bg-[#F0FDF4] text-[#16A34A]' : 'bg-[#FEF2F2] text-[#DC2626]'}`}>
                                  {row.passed ? 'Passed' : 'Failed'}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </>
              )}
              <div className="flex justify-end">
                <Link href="/dashboard/candidates" onClick={() => setResultsOpen(false)} className="text-xs font-medium text-[#0F766E] hover:underline mr-auto self-center">
                  View Candidate Pipeline →
                </Link>
                <button onClick={() => setResultsOpen(false)} className="px-4 py-2 border border-[#E8E4DD] rounded-lg text-xs font-medium text-[#6B6B6B] cursor-pointer">Close</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
