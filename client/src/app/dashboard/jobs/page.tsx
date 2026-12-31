'use client'

import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Plus, Search, MapPin, Clock, Users, MoreHorizontal, Briefcase,
  X, ChevronRight, ChevronLeft, FileText, DollarSign, Building2,
  CheckCircle, Sparkles, Eye, ChevronDown,
} from 'lucide-react'
import Link from 'next/link'
import { apiFetch } from '@/lib/api'
import { formatPrefDate } from '@/lib/preferences'

// ─── Types ─────────────────────────────────────────────────────────────────────

interface ApiJob {
  _id: string
  title: string
  description: string
  requirements?: string[]
  department: string
  location: string
  type: 'full-time' | 'part-time' | 'remote' | 'contract'
  salary: { min: number; max: number; currency: string }
  status: 'draft' | 'active' | 'closed' | 'paused'
  applicantCount: number
  screenedCount: number
  shortlistedCount: number
  skills: string[]
  aiConfig?: { minScore: number; autoScreen: boolean; autoAssessment: boolean }
  createdAt: string
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtSalary(job: ApiJob): string {
  const { min, max } = job.salary
  if (!min && !max) return 'Not specified'
  const k = (n: number) => n >= 1000 ? `$${Math.round(n / 1000)}K` : `$${n}`
  if (min && max) return `${k(min)}–${k(max)}`
  if (min) return `${k(min)}+`
  return `Up to ${k(max)}`
}

function fmtType(t: string): string {
  return t.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join('-')
}

function fmtDate(d: string): string {
  return formatPrefDate(d)
}

const DEPT_COLORS: Record<string, string> = {
  Engineering: 'bg-blue-50 text-blue-700',
  Product: 'bg-purple-50 text-purple-700',
  Infrastructure: 'bg-cyan-50 text-cyan-700',
  Data: 'bg-emerald-50 text-emerald-700',
  Design: 'bg-amber-50 text-amber-700',
}

const STATUS_CONFIG: Record<string, { label: string; style: string }> = {
  active:  { label: 'Active',  style: 'bg-emerald-50 text-[#16A34A]' },
  draft:   { label: 'Draft',   style: 'bg-amber-50 text-[#D97706]' },
  closed:  { label: 'Closed',  style: 'bg-[#F5F3EF] text-[#6B6B6B]' },
  paused:  { label: 'Paused',  style: 'bg-[#F5F3EF] text-[#6B6B6B]' },
}

const AI_OPTIONS = [
  { id: 'autoScreen',     label: 'Auto AI Screening',       desc: 'Automatically screen resumes against job requirements' },
  { id: 'autoAssessment', label: 'Auto-assign Assessments', desc: 'Assign skill assessments to qualified candidates automatically' },
]

const IN = 'w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm text-[#1C1C1C] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] transition-colors placeholder:text-[#9CA3AF]'
const SEL = 'bg-white border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm text-[#1C1C1C] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] transition-colors cursor-pointer appearance-none'

function Skeleton({ className }: { className?: string }) {
  return <div className={`bg-[#F0EDE8] animate-pulse rounded ${className ?? ''}`} />
}

const TYPE_MAP: Record<string, string> = {
  'Full-time': 'full-time', 'Part-time': 'part-time', 'Contract': 'contract', 'Internship': 'contract',
}
const REVERSE_TYPE_MAP: Record<string, string> = {
  'full-time': 'Full-time', 'part-time': 'Part-time', 'contract': 'Contract', 'remote': 'Full-time',
}

export default function JobsPage() {
  const [jobs, setJobs] = useState<ApiJob[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editingJobId, setEditingJobId] = useState<string | null>(null)
  const [posting, setPosting] = useState(false)
  const [generatingAi, setGeneratingAi] = useState(false)
  const [postError, setPostError] = useState('')
  const [actionError, setActionError] = useState('')
  const [step, setStep] = useState(1)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [deptFilter, setDeptFilter] = useState('all')
  const [openMenu, setOpenMenu] = useState<string | null>(null)
  const [aiOptions, setAiOptions] = useState<string[]>(['autoScreen'])
  const [minScore, setMinScore] = useState(70)
  const [form, setForm] = useState({
    title: '', dept: '', location: '', type: 'Full-time',
    salaryMin: '', salaryMax: '', description: '', skills: '', experience: '3+ years',
  })

  useEffect(() => {
    apiFetch<{ success: boolean; data: ApiJob[] }>('/api/jobs?limit=50')
      .then(r => setJobs(r.data))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (!openMenu) return
    const handleOutside = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('[data-action-menu]')) {
        setOpenMenu(null)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [openMenu])

  const filtered = jobs.filter(j => {
    const q = search.toLowerCase()
    return (
      (j.title.toLowerCase().includes(q) || j.department.toLowerCase().includes(q)) &&
      (statusFilter === 'all' || j.status === statusFilter) &&
      (deptFilter === 'all' || j.department === deptFilter)
    )
  })

  const stats = {
    total: jobs.length,
    active: jobs.filter(j => j.status === 'active').length,
    draft: jobs.filter(j => j.status === 'draft').length,
    applicants: jobs.reduce((s, j) => s + j.applicantCount, 0),
  }

  const toggleAI = (id: string) => setAiOptions(p => p.includes(id) ? p.filter(x => x !== id) : [...p, id])

  const resetModal = () => {
    setShowModal(false); setEditingJobId(null); setStep(1); setPostError('')
    setForm({ title: '', dept: '', location: '', type: 'Full-time', salaryMin: '', salaryMax: '', description: '', skills: '', experience: '3+ years' })
    setAiOptions(['autoScreen']); setMinScore(70)
  }

  const openEditJob = (job: ApiJob) => {
    setOpenMenu(null)
    setEditingJobId(job._id)
    setStep(1)
    setPostError('')
    setForm({
      title: job.title,
      dept: job.department,
      location: job.location,
      type: REVERSE_TYPE_MAP[job.type] ?? 'Full-time',
      salaryMin: job.salary?.min ? String(job.salary.min) : '',
      salaryMax: job.salary?.max ? String(job.salary.max) : '',
      description: job.description || '',
      skills: (job.skills ?? []).join(', '),
      experience: job.requirements?.[0] ?? '3+ years',
    })
    const opts: string[] = []
    if (job.aiConfig?.autoScreen) opts.push('autoScreen')
    if (job.aiConfig?.autoAssessment) opts.push('autoAssessment')
    setAiOptions(opts.length > 0 ? opts : ['autoScreen'])
    setMinScore(job.aiConfig?.minScore ?? 70)
    setShowModal(true)
  }

  const handleDuplicateJob = async (job: ApiJob) => {
    setOpenMenu(null)
    setActionError('')
    try {
      const res = await apiFetch<{ success: boolean; data: ApiJob }>('/api/jobs', {
        method: 'POST',
        body: JSON.stringify({
          title: `${job.title} (Copy)`,
          description: job.description,
          requirements: job.requirements ?? [],
          department: job.department,
          location: job.location,
          type: job.type,
          salary: job.salary,
          skills: job.skills ?? [],
          aiConfig: job.aiConfig ?? { minScore: 60, autoScreen: false, autoAssessment: false },
        }),
      })
      setJobs(prev => [res.data, ...prev])
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Failed to duplicate job')
    }
  }

  const handleJobStatusAction = async (job: ApiJob, action: 'publish' | 'pause' | 'close') => {
    setOpenMenu(null)
    setActionError('')
    try {
      if (action === 'publish') {
        const res = await apiFetch<{ success: boolean; data: ApiJob }>(`/api/jobs/${job._id}/publish`, { method: 'POST' })
        setJobs(prev => prev.map(j => j._id === job._id ? res.data : j))
      } else if (action === 'pause') {
        const res = await apiFetch<{ success: boolean; data: ApiJob }>(`/api/jobs/${job._id}`, {
          method: 'PUT',
          body: JSON.stringify({ status: 'paused' }),
        })
        setJobs(prev => prev.map(j => j._id === job._id ? res.data : j))
      } else {
        const res = await apiFetch<{ success: boolean; data: ApiJob }>(`/api/jobs/${job._id}`, { method: 'DELETE' })
        setJobs(prev => prev.map(j => j._id === job._id ? res.data : j))
      }
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Failed to update job status')
    }
  }

  const handleGenerateWithAI = async () => {
    if (!form.title.trim()) {
      setPostError('Please enter a Job Title first')
      return
    }
    setGeneratingAi(true)
    setPostError('')
    try {
      const res = await apiFetch<{ success: boolean; data: { description: string; skills: string[] } }>(
        '/api/jobs/generate-description',
        {
          method: 'POST',
          body: JSON.stringify({
            title: form.title,
            department: form.dept || 'General',
            experience: form.experience,
            skills: form.skills.split(',').map(s => s.trim()).filter(Boolean),
          }),
        }
      )
      setForm(prev => ({
        ...prev,
        description: res.data.description,
        skills: prev.skills.trim() ? prev.skills : res.data.skills.join(', '),
      }))
    } catch (e) {
      setPostError(e instanceof Error ? e.message : 'Failed to generate description')
    } finally {
      setGeneratingAi(false)
    }
  }

  const handlePost = async () => {
    setPosting(true); setPostError('')
    try {
      const body = {
        title: form.title,
        description: form.description || `${form.title} role`,
        requirements: form.experience ? [form.experience] : [],
        department: form.dept,
        location: form.location || 'Remote',
        type: TYPE_MAP[form.type] ?? 'full-time',
        salary: {
          min: form.salaryMin ? parseInt(form.salaryMin.replace(/,/g, ''), 10) : 0,
          max: form.salaryMax ? parseInt(form.salaryMax.replace(/,/g, ''), 10) : 0,
          currency: 'USD',
        },
        skills: form.skills.split(',').map(s => s.trim()).filter(Boolean),
        aiConfig: { minScore, autoScreen: aiOptions.includes('autoScreen'), autoAssessment: aiOptions.includes('autoAssessment') },
      }
      if (editingJobId) {
        const res = await apiFetch<{ success: boolean; data: ApiJob }>(`/api/jobs/${editingJobId}`, {
          method: 'PUT',
          body: JSON.stringify(body),
        })
        setJobs(prev => prev.map(j => j._id === editingJobId ? res.data : j))
      } else {
        const res = await apiFetch<{ success: boolean; data: ApiJob }>('/api/jobs', {
          method: 'POST',
          body: JSON.stringify({ ...body, status: 'active' }),
        })
        setJobs(prev => [res.data, ...prev])
      }
      resetModal()
    } catch (err) {
      setPostError(err instanceof Error ? err.message : 'Failed to post job')
    } finally {
      setPosting(false)
    }
  }

  return (
    <div className="min-h-full bg-[#FAF8F5] p-8">
      {/* Header */}
      <div className="flex items-start justify-between mb-8">
        <div>
          <h1 className="text-2xl font-semibold text-[#1C1C1C] tracking-tight">Job Listings</h1>
          <p className="text-sm text-[#6B6B6B] mt-1">Manage and track all your open positions</p>
        </div>
        <button onClick={() => setShowModal(true)}
          className="flex items-center gap-2 bg-[#0F766E] text-white hover:bg-[#115E59] rounded-lg px-4 py-2 text-sm font-medium transition-colors cursor-pointer">
          <Plus size={16} strokeWidth={1.5} />Post New Job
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
        {loading ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16 rounded-xl" />) :
          [
            { label: 'Total Jobs',       value: stats.total,                     icon: Briefcase,     color: '#0F766E' },
            { label: 'Active',           value: stats.active,                    icon: CheckCircle,   color: '#16A34A' },
            { label: 'Draft',            value: stats.draft,                     icon: FileText,      color: '#D97706' },
            { label: 'Total Applicants', value: stats.applicants.toLocaleString(), icon: Users,        color: '#0F766E' },
          ].map(s => (
            <div key={s.label} className="bg-white border border-[#E8E4DD] rounded-xl px-4 py-3 flex items-center gap-3 shadow-sm">
              <div className="p-2 rounded-lg bg-[#F5F3EF]">
                <s.icon size={16} strokeWidth={1.5} style={{ color: s.color }} />
              </div>
              <div>
                <p className="text-xl font-semibold text-[#1C1C1C]">{s.value}</p>
                <p className="text-xs text-[#6B6B6B]">{s.label}</p>
              </div>
            </div>
          ))
        }
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search size={15} strokeWidth={1.5} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF]" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by title or department..."
            className="w-full bg-white border border-[#E8E4DD] rounded-lg pl-9 pr-4 py-2 text-sm text-[#1C1C1C] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] transition-colors" />
        </div>
        <div className="relative">
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className={SEL + ' pr-8 pl-3'}>
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="draft">Draft</option>
            <option value="closed">Closed</option>
          </select>
          <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9CA3AF] pointer-events-none" strokeWidth={1.5} />
        </div>
        <div className="relative">
          <select value={deptFilter} onChange={e => setDeptFilter(e.target.value)} className={SEL + ' pr-8 pl-3'}>
            <option value="all">All Departments</option>
            {['Engineering','Product','Infrastructure','Data','Design','Sales','Marketing'].map(d => <option key={d} value={d}>{d}</option>)}
          </select>
          <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9CA3AF] pointer-events-none" strokeWidth={1.5} />
        </div>
      </div>

      {/* Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-56 rounded-xl" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-[#E8E4DD] rounded-xl p-16 text-center shadow-sm">
          <Briefcase className="w-10 h-10 text-[#D1C9BB] mx-auto mb-3" strokeWidth={1.5} />
          <p className="font-medium text-[#1C1C1C]">{jobs.length === 0 ? 'No jobs posted yet' : 'No jobs match your filters'}</p>
          <p className="text-sm text-[#6B6B6B] mt-1">{jobs.length === 0 ? 'Click "Post New Job" to create your first position' : 'Try adjusting your search or filters'}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((job, i) => {
            const progress = job.applicantCount > 0 ? Math.round((job.screenedCount / job.applicantCount) * 100) : 0
            const sc = STATUS_CONFIG[job.status] ?? STATUS_CONFIG.draft
            return (
              <motion.div key={job._id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.06 }}
                className="bg-white border border-[#E8E4DD] rounded-xl p-5 hover:shadow-[0_4px_12px_0_rgba(0,0,0,0.06)] transition-shadow relative cursor-default">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex-1 min-w-0 pr-2">
                    <Link href={`/dashboard/jobs/${job._id}`} className="font-semibold text-[#1C1C1C] hover:text-[#0F766E] text-base leading-snug block truncate transition-colors">
                      {job.title}
                    </Link>
                    <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                      <span className={`text-xs px-2 py-0.5 rounded-md font-medium ${DEPT_COLORS[job.department] || 'bg-[#F5F3EF] text-[#6B6B6B]'}`}>{job.department}</span>
                      <span className={`text-xs px-2 py-0.5 rounded-md font-medium ${sc.style}`}>{sc.label}</span>
                    </div>
                  </div>
                  <div data-action-menu className="relative">
                    <button onClick={() => setOpenMenu(openMenu === job._id ? null : job._id)}
                      className="p-1.5 rounded-lg hover:bg-[#F5F3EF] transition-colors cursor-pointer text-[#6B6B6B] hover:text-[#1C1C1C]">
                      <MoreHorizontal size={16} strokeWidth={1.5} />
                    </button>
                    <AnimatePresence>
                      {openMenu === job._id && (
                        <motion.div initial={{ opacity: 0, scale: 0.96, y: -4 }} animate={{ opacity: 1, scale: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.96, y: -4 }} transition={{ duration: 0.12 }}
                          className="absolute right-0 top-9 bg-white border border-[#E8E4DD] rounded-xl p-1 z-20 min-w-[150px] shadow-[0_8px_24px_0_rgba(0,0,0,0.08)]">
                          <Link href={`/dashboard/jobs/${job._id}`} onClick={() => setOpenMenu(null)}
                            className="block w-full text-left text-sm text-[#1C1C1C] hover:bg-[#F5F3EF] px-3 py-2 rounded-lg transition-colors">
                            View Details
                          </Link>
                          <button onClick={() => openEditJob(job)}
                            className="w-full text-left text-sm text-[#1C1C1C] hover:bg-[#F5F3EF] px-3 py-2 rounded-lg transition-colors cursor-pointer">
                            Edit Job
                          </button>
                          <button onClick={() => handleDuplicateJob(job)}
                            className="w-full text-left text-sm text-[#1C1C1C] hover:bg-[#F5F3EF] px-3 py-2 rounded-lg transition-colors cursor-pointer">
                            Duplicate
                          </button>
                          {(job.status === 'draft' || job.status === 'paused') && (
                            <button onClick={() => handleJobStatusAction(job, 'publish')}
                              className="w-full text-left text-sm text-[#0F766E] hover:bg-[#F0FDFA] px-3 py-2 rounded-lg transition-colors cursor-pointer">
                              Publish
                            </button>
                          )}
                          {job.status === 'active' && (
                            <button onClick={() => handleJobStatusAction(job, 'pause')}
                              className="w-full text-left text-sm text-[#D97706] hover:bg-[#FFFBEB] px-3 py-2 rounded-lg transition-colors cursor-pointer">
                              Pause
                            </button>
                          )}
                          {job.status !== 'closed' && (
                            <button onClick={() => handleJobStatusAction(job, 'close')}
                              className="w-full text-left text-sm text-[#DC2626] hover:bg-[#FEF2F2] px-3 py-2 rounded-lg transition-colors cursor-pointer">
                              Close Job
                            </button>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                <div className="flex items-center gap-3 mb-2 flex-wrap">
                  <div className="flex items-center gap-1 text-xs text-[#6B6B6B]"><MapPin size={12} strokeWidth={1.5} />{job.location}</div>
                  <div className="flex items-center gap-1 text-xs text-[#6B6B6B]"><Clock size={12} strokeWidth={1.5} />{fmtType(job.type)}</div>
                </div>

                <p className="text-sm font-medium text-[#1C1C1C] mb-3 flex items-center gap-1">
                  <DollarSign size={13} strokeWidth={1.5} className="text-[#6B6B6B]" />{fmtSalary(job)}
                </p>

                <div className="flex items-center gap-4 mb-3 text-xs text-[#6B6B6B]">
                  <div className="flex items-center gap-1"><Users size={12} strokeWidth={1.5} /><span className="font-medium text-[#1C1C1C]">{job.applicantCount}</span> applicants</div>
                  <div className="flex items-center gap-1"><CheckCircle size={12} strokeWidth={1.5} /><span className="font-medium text-[#1C1C1C]">{job.screenedCount}</span> screened</div>
                  <div className="flex items-center gap-1"><Eye size={12} strokeWidth={1.5} /><span className="font-medium text-[#1C1C1C]">{job.shortlistedCount}</span> shortlisted</div>
                </div>

                {job.applicantCount > 0 ? (
                  <div className="mb-4"><div className="h-1 bg-[#F5F3EF] rounded-full overflow-hidden">
                    <div className="h-full bg-[#0F766E] rounded-full transition-all duration-700" style={{ width: `${progress}%` }} />
                  </div></div>
                ) : <div className="mb-4" />}

                <div className="flex items-center justify-between pt-3 border-t border-[#E8E4DD]">
                  <span className="text-xs text-[#9CA3AF]">Posted {fmtDate(job.createdAt)}</span>
                  <div className="flex items-center gap-3">
                    {job.status === 'draft' && (
                      <button
                        onClick={() => handleJobStatusAction(job, 'publish')}
                        className="text-xs font-medium text-[#0F766E] hover:underline cursor-pointer"
                      >
                        Publish
                      </button>
                    )}
                    <Link href={`/dashboard/candidates?job=${job._id}`}
                      className="flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:text-[#115E59] transition-colors cursor-pointer">
                      View Applicants<ChevronRight size={12} strokeWidth={1.5} />
                    </Link>
                  </div>
                </div>
              </motion.div>
            )
          })}
        </div>
      )}

      {/* Modal */}
      <AnimatePresence>
        {showModal && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/20 z-50 flex items-center justify-center p-4"
            onClick={e => e.target === e.currentTarget && resetModal()}>
            <motion.div initial={{ opacity: 0, scale: 0.97, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 12 }} transition={{ duration: 0.18 }}
              className="bg-white rounded-2xl border border-[#E8E4DD] shadow-[0_20px_60px_0_rgba(0,0,0,0.12)] max-w-2xl w-full flex flex-col max-h-[90vh]">

              <div className="flex items-center justify-between px-6 py-5 border-b border-[#E8E4DD]">
                <div>
                  <h2 className="text-lg font-semibold text-[#1C1C1C]">{editingJobId ? 'Edit Job' : 'Post New Job'}</h2>
                  <div className="flex items-center gap-1.5 mt-1 text-xs text-[#6B6B6B]">
                    {['Basic Info','Requirements','AI Config'].map((label, i) => (
                      <span key={label} className="flex items-center gap-1.5">
                        <span className={`font-medium ${step === i+1 ? 'text-[#0F766E]' : step > i+1 ? 'text-[#1C1C1C]' : 'text-[#9CA3AF]'}`}>{i+1} {label}</span>
                        {i < 2 && <ChevronRight size={12} strokeWidth={1.5} className="text-[#D1D5DB]" />}
                      </span>
                    ))}
                  </div>
                </div>
                <button onClick={resetModal} className="p-2 hover:bg-[#F5F3EF] rounded-lg transition-colors cursor-pointer text-[#6B6B6B] hover:text-[#1C1C1C]">
                  <X size={18} strokeWidth={1.5} />
                </button>
              </div>

              <div className="px-6 pt-4 flex items-center gap-1">
                {[1,2,3].map(s => <div key={s} className={`h-1 flex-1 rounded-full transition-colors ${s <= step ? 'bg-[#0F766E]' : 'bg-[#E8E4DD]'}`} />)}
              </div>

              <div className="flex-1 overflow-y-auto px-6 py-5">
                {step === 1 && (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-[#1C1C1C] mb-1.5">Job Title <span className="text-[#DC2626]">*</span></label>
                      <input value={form.title} onChange={e => setForm({...form, title: e.target.value})} placeholder="e.g. Senior React Developer" className={IN} />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-[#1C1C1C] mb-1.5">Department <span className="text-[#DC2626]">*</span></label>
                        <div className="relative">
                          <Building2 size={14} strokeWidth={1.5} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] pointer-events-none" />
                          <select value={form.dept} onChange={e => setForm({...form, dept: e.target.value})} className={SEL + ' w-full pl-8 pr-8'}>
                            <option value="">Select department</option>
                            {['Engineering','Product','Design','Data','Infrastructure','Sales','Marketing'].map(d => <option key={d} value={d}>{d}</option>)}
                          </select>
                          <ChevronDown size={14} strokeWidth={1.5} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9CA3AF] pointer-events-none" />
                        </div>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-[#1C1C1C] mb-1.5">Job Type</label>
                        <div className="relative">
                          <select value={form.type} onChange={e => setForm({...form, type: e.target.value})} className={SEL + ' w-full pr-8'}>
                            {['Full-time','Part-time','Contract','Internship'].map(t => <option key={t} value={t}>{t}</option>)}
                          </select>
                          <ChevronDown size={14} strokeWidth={1.5} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9CA3AF] pointer-events-none" />
                        </div>
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-[#1C1C1C] mb-1.5">Location</label>
                      <div className="relative">
                        <MapPin size={14} strokeWidth={1.5} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] pointer-events-none" />
                        <input value={form.location} onChange={e => setForm({...form, location: e.target.value})} placeholder="Remote / City, State / Hybrid" className={IN + ' pl-8'} />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      {(['salaryMin','salaryMax'] as const).map((field, i) => (
                        <div key={field}>
                          <label className="block text-sm font-medium text-[#1C1C1C] mb-1.5">Salary {i === 0 ? 'Min' : 'Max'}</label>
                          <div className="relative">
                            <DollarSign size={14} strokeWidth={1.5} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] pointer-events-none" />
                            <input value={form[field]} onChange={e => setForm({...form, [field]: e.target.value})} placeholder={i === 0 ? 'e.g. 120,000' : 'e.g. 180,000'} className={IN + ' pl-8'} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {step === 2 && (
                  <div className="space-y-4">
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-sm font-medium text-[#1C1C1C]">Job Description</label>
                        <button
                          type="button"
                          onClick={handleGenerateWithAI}
                          disabled={generatingAi}
                          className="flex items-center gap-1 text-xs text-[#0F766E] hover:text-[#115E59] transition-colors cursor-pointer font-medium disabled:opacity-50"
                        >
                          <Sparkles size={12} strokeWidth={1.5} />
                          {generatingAi ? 'Generating…' : 'Generate with AI'}
                        </button>
                      </div>
                      <textarea value={form.description} onChange={e => setForm({...form, description: e.target.value})}
                        placeholder="Describe the role, responsibilities, and what success looks like..." rows={4} className={IN + ' resize-none'} />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-[#1C1C1C] mb-1.5">Required Skills</label>
                      <input value={form.skills} onChange={e => setForm({...form, skills: e.target.value})} placeholder="e.g. React, TypeScript, Node.js (comma separated)" className={IN} />
                      <p className="text-xs text-[#9CA3AF] mt-1">Separate skills with commas</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-[#1C1C1C] mb-1.5">Required Experience</label>
                      <div className="relative">
                        <select value={form.experience} onChange={e => setForm({...form, experience: e.target.value})} className={SEL + ' w-full pr-8'}>
                          {['0–1 year','1–2 years','2–4 years','3+ years','5+ years','7+ years'].map(e => <option key={e} value={e}>{e}</option>)}
                        </select>
                        <ChevronDown size={14} strokeWidth={1.5} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9CA3AF] pointer-events-none" />
                      </div>
                    </div>
                  </div>
                )}

                {step === 3 && (
                  <div className="space-y-4">
                    <div className="bg-[#F0FDFA] border border-[#0F766E]/20 rounded-xl p-4 mb-2">
                      <div className="flex items-center gap-2 mb-0.5">
                        <Sparkles size={15} strokeWidth={1.5} className="text-[#0F766E]" />
                        <span className="text-sm font-medium text-[#0F766E]">AI Screening Configuration</span>
                      </div>
                      <p className="text-xs text-[#6B6B6B]">Enable AI-powered features to streamline your hiring process</p>
                    </div>
                    {AI_OPTIONS.map(opt => {
                      const on = aiOptions.includes(opt.id)
                      return (
                        <div key={opt.id} onClick={() => toggleAI(opt.id)}
                          className="flex items-center justify-between p-4 rounded-xl border border-[#E8E4DD] hover:border-[#0F766E]/30 hover:bg-[#F0FDFA]/50 cursor-pointer transition-all">
                          <div>
                            <p className="text-sm font-medium text-[#1C1C1C]">{opt.label}</p>
                            <p className="text-xs text-[#6B6B6B] mt-0.5">{opt.desc}</p>
                          </div>
                          <div className="rounded-full flex items-center transition-colors relative" style={{ width: 40, height: 22, backgroundColor: on ? '#0F766E' : '#E8E4DD' }}>
                            <div className={`w-4 h-4 bg-white rounded-full shadow-sm transition-transform absolute ${on ? 'translate-x-5' : 'translate-x-1'}`} />
                          </div>
                        </div>
                      )
                    })}
                    <div className="p-4 rounded-xl border border-[#E8E4DD]">
                      <div className="flex items-center justify-between mb-2">
                        <label className="text-sm font-medium text-[#1C1C1C]">Minimum AI Score</label>
                        <span className="text-sm font-semibold text-[#0F766E]">{minScore}</span>
                      </div>
                      <input type="range" min={0} max={100} value={minScore} onChange={e => setMinScore(Number(e.target.value))} className="w-full accent-[#0F766E] cursor-pointer" />
                      <div className="flex justify-between text-xs text-[#9CA3AF] mt-1">
                        <span>0</span><span>Candidates below this score are auto-filtered</span><span>100</span>
                      </div>
                    </div>
                    {postError && <p className="text-sm text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">{postError}</p>}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between px-6 py-4 border-t border-[#E8E4DD]">
                <button onClick={() => step > 1 ? setStep(step - 1) : resetModal()}
                  className="flex items-center gap-2 border border-[#E8E4DD] text-[#6B6B6B] hover:text-[#1C1C1C] hover:bg-[#F5F3EF] px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer">
                  <ChevronLeft size={15} strokeWidth={1.5} />{step === 1 ? 'Cancel' : 'Back'}
                </button>
                <button
                  onClick={() => step < 3 ? setStep(step + 1) : handlePost()}
                  disabled={posting || (step === 1 && (!form.title || !form.dept))}
                  className="flex items-center gap-2 bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer">
                  {step === 3 ? (posting ? (editingJobId ? 'Saving…' : 'Posting…') : (editingJobId ? 'Save Changes' : 'Post Job')) : 'Next'}
                  {step < 3 && <ChevronRight size={15} strokeWidth={1.5} />}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
