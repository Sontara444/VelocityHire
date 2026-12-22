'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Briefcase, Search, MapPin, Clock, DollarSign, Building2,
  CheckCircle, ArrowRight, X, Users, Upload, FileText,
} from 'lucide-react'
import { apiFetch, apiUpload } from '@/lib/api'

interface PublicJob {
  _id: string
  title: string
  description: string
  requirements: string[]
  department: string
  location: string
  type: 'full-time' | 'part-time' | 'remote' | 'contract'
  salary: { min: number; max: number; currency: string }
  skills: string[]
  applicantCount: number
  organizationId?: { _id: string; name: string; domain?: string } | null
  createdAt: string
}

interface MyApplication {
  _id: string
  jobId: { _id: string } | string | null
  stage: string
}

function fmtSalary(s?: { min: number; max: number }) {
  if (!s || (!s.min && !s.max)) return 'Competitive'
  const k = (n: number) => (n >= 1000 ? `$${Math.round(n / 1000)}K` : `$${n}`)
  if (s.min && s.max) return `${k(s.min)}–${k(s.max)}`
  return s.min ? `${k(s.min)}+` : `Up to ${k(s.max)}`
}

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export default function CandidateJobsPage() {
  const [jobs, setJobs] = useState<PublicJob[]>([])
  const [appliedByJobId, setAppliedByJobId] = useState<Map<string, MyApplication>>(new Map())
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [deptFilter, setDeptFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')

  // Apply modal state
  const [selectedJob, setSelectedJob] = useState<PublicJob | null>(null)
  const [defaultResumeUrl, setDefaultResumeUrl] = useState('')
  const [defaultResumeFilename, setDefaultResumeFilename] = useState('')
  const [defaultResumeText, setDefaultResumeText] = useState('')
  const [resumeUrl, setResumeUrl] = useState('')
  const [resumeFilename, setResumeFilename] = useState('')
  const [resumeText, setResumeText] = useState('')
  const [uploadingFile, setUploadingFile] = useState(false)
  const [coverLetter, setCoverLetter] = useState('')
  const [source, setSource] = useState('Direct Apply')
  const [applying, setApplying] = useState(false)
  const [applyError, setApplyError] = useState('')
  const [applySuccessAppId, setApplySuccessAppId] = useState('')

  const loadData = useCallback(async () => {
    const [jobsRes, appsRes, meRes] = await Promise.allSettled([
      apiFetch<{ success: boolean; data: PublicJob[] }>('/api/jobs/public?limit=50'),
      apiFetch<{ success: boolean; data: MyApplication[] }>('/api/applications/me'),
      apiFetch<{ success: boolean; user: { resumeUrl?: string; resumeFilename?: string; resumeText?: string } }>('/api/auth/me'),
    ])
    if (jobsRes.status === 'fulfilled') setJobs(jobsRes.value.data)
    if (appsRes.status === 'fulfilled') {
      const m = new Map<string, MyApplication>()
      for (const app of appsRes.value.data) {
        const jid = typeof app.jobId === 'object' && app.jobId ? app.jobId._id : String(app.jobId ?? '')
        if (jid) m.set(jid, app)
      }
      setAppliedByJobId(m)
    }
    if (meRes.status === 'fulfilled' && meRes.value.user) {
      if (meRes.value.user.resumeUrl) setDefaultResumeUrl(meRes.value.user.resumeUrl)
      if (meRes.value.user.resumeFilename) setDefaultResumeFilename(meRes.value.user.resumeFilename)
      if (meRes.value.user.resumeText) setDefaultResumeText(meRes.value.user.resumeText)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const openApplyModal = (job: PublicJob) => {
    setSelectedJob(job)
    setResumeUrl(defaultResumeUrl)
    setResumeFilename(defaultResumeFilename)
    setResumeText(defaultResumeText)
    setCoverLetter('')
    setSource('Direct Apply')
    setApplyError('')
    setApplySuccessAppId('')
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploadingFile(true)
    setApplyError('')
    try {
      const fd = new FormData()
      fd.append('resume', file)
      const res = await apiUpload<{
        success: boolean
        data: { resumeUrl: string; originalName: string; resumeText: string }
      }>('/api/uploads/resume', fd)
      setResumeUrl(res.data.resumeUrl)
      setResumeFilename(res.data.originalName)
      setResumeText(res.data.resumeText)
    } catch (err) {
      setApplyError(err instanceof Error ? err.message : 'Failed to upload resume')
    } finally {
      setUploadingFile(false)
    }
  }

  const handleApplySubmit = async () => {
    if (!selectedJob) return
    setApplying(true)
    setApplyError('')
    try {
      const res = await apiFetch<{ success: boolean; data: MyApplication }>('/api/applications', {
        method: 'POST',
        body: JSON.stringify({
          jobId: selectedJob._id,
          resumeUrl: resumeUrl.trim() || undefined,
          resumeFilename: resumeFilename.trim() || undefined,
          resumeText: resumeText || undefined,
          coverLetter: coverLetter.trim() || undefined,
          source,
        }),
      })
      setApplySuccessAppId(res.data._id)
      await loadData()
    } catch (e) {
      setApplyError(e instanceof Error ? e.message : 'Failed to submit application')
    } finally {
      setApplying(false)
    }
  }

  const departments = Array.from(new Set(jobs.map(j => j.department).filter(Boolean)))

  const filtered = jobs.filter(j => {
    const q = search.toLowerCase()
    const matchesQ =
      j.title.toLowerCase().includes(q) ||
      j.description.toLowerCase().includes(q) ||
      j.skills.some(s => s.toLowerCase().includes(q)) ||
      (j.organizationId?.name?.toLowerCase() ?? '').includes(q)
    const matchesDept = deptFilter === 'all' || j.department === deptFilter
    const matchesType = typeFilter === 'all' || j.type === typeFilter
    return matchesQ && matchesDept && matchesType
  })

  return (
    <div className="bg-[#FAF8F5] min-h-full py-2">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-[#1C1C1C]">Open Positions</h1>
          <p className="text-sm text-[#6B6B6B] mt-1">Explore active roles and apply directly with your profile</p>
        </div>
        <span className="text-xs font-medium bg-white border border-[#E8E4DD] text-[#6B6B6B] px-3 py-1.5 rounded-full w-fit">
          {filtered.length} open role{filtered.length !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search size={15} strokeWidth={1.5} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF]" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by job title, company, or skill..."
            className="w-full bg-white border border-[#E8E4DD] rounded-lg pl-9 pr-4 py-2 text-sm text-[#1C1C1C] placeholder:text-[#9CA3AF]"
          />
        </div>
        <select
          value={deptFilter}
          onChange={e => setDeptFilter(e.target.value)}
          className="bg-white border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm text-[#1C1C1C] cursor-pointer"
        >
          <option value="all">All Departments</option>
          {departments.map(d => <option key={d} value={d}>{d}</option>)}
        </select>
        <select
          value={typeFilter}
          onChange={e => setTypeFilter(e.target.value)}
          className="bg-white border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm text-[#1C1C1C] cursor-pointer"
        >
          <option value="all">All Job Types</option>
          <option value="full-time">Full-time</option>
          <option value="remote">Remote</option>
          <option value="part-time">Part-time</option>
          <option value="contract">Contract</option>
        </select>
      </div>

      {/* List */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map(i => <div key={i} className="h-52 bg-[#F0EDE8] animate-pulse rounded-xl" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-[#E8E4DD] rounded-xl p-16 text-center shadow-sm">
          <Briefcase className="w-10 h-10 text-[#D1C9BB] mx-auto mb-3" strokeWidth={1.5} />
          <p className="font-medium text-[#1C1C1C]">No open roles match your filters</p>
          <p className="text-sm text-[#6B6B6B] mt-1">Try adjusting your search or check back soon</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((job, idx) => {
            const existingApp = appliedByJobId.get(job._id)
            return (
              <motion.div
                key={job._id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.04 }}
                className="bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm flex flex-col justify-between hover:shadow-[0_4px_12px_0_rgba(0,0,0,0.05)] transition-shadow"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <h2 className="text-base font-semibold text-[#1C1C1C]">{job.title}</h2>
                      <div className="flex items-center gap-2 text-xs text-[#6B6B6B] mt-1">
                        <Building2 size={12} strokeWidth={1.5} />
                        <span>{job.organizationId?.name ?? 'VelocityHire Partner'}</span>
                        <span>·</span>
                        <span>{job.department}</span>
                      </div>
                    </div>
                    {existingApp && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium bg-[#F0FDF4] text-[#16A34A] border border-[#BBF7D0] px-2.5 py-0.5 rounded-full capitalize flex-shrink-0">
                        <CheckCircle size={11} />Applied ({existingApp.stage})
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-[#6B6B6B] line-clamp-2 my-3 leading-relaxed">{job.description}</p>

                  <div className="flex flex-wrap gap-1.5 mb-3">
                    {job.skills.slice(0, 5).map(skill => (
                      <span key={skill} className="text-[11px] bg-[#F5F3EF] text-[#1C1C1C] px-2 py-0.5 rounded-md">
                        {skill}
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center gap-4 text-xs text-[#6B6B6B] flex-wrap">
                    <span className="flex items-center gap-1"><MapPin size={12} />{job.location}</span>
                    <span className="flex items-center gap-1 capitalize"><Clock size={12} />{job.type}</span>
                    <span className="flex items-center gap-1"><DollarSign size={12} />{fmtSalary(job.salary)}</span>
                    <span className="flex items-center gap-1"><Users size={12} />{job.applicantCount} applicants</span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-4 mt-4 border-t border-[#F5F3EF]">
                  <span className="text-[11px] text-[#9CA3AF]">Posted {fmtDate(job.createdAt)}</span>
                  {existingApp ? (
                    <Link
                      href={`/candidate/applications/${existingApp._id}`}
                      className="flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:underline"
                    >
                      Track Application <ArrowRight size={12} />
                    </Link>
                  ) : (
                    <button
                      onClick={() => openApplyModal(job)}
                      className="flex items-center gap-1.5 bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-medium px-3.5 py-2 rounded-lg cursor-pointer transition-colors"
                    >
                      View &amp; Apply <ArrowRight size={12} />
                    </button>
                  )}
                </div>
              </motion.div>
            )
          })}
        </div>
      )}

      {/* Apply Modal */}
      <AnimatePresence>
        {selectedJob && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/20 z-50 flex items-center justify-center p-4"
            onClick={e => e.target === e.currentTarget && setSelectedJob(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              className="bg-white rounded-2xl border border-[#E8E4DD] shadow-xl max-w-lg w-full max-h-[90vh] flex flex-col"
            >
              <div className="px-6 py-4 border-b border-[#E8E4DD] flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-[#1C1C1C]">{selectedJob.title}</h2>
                  <p className="text-xs text-[#6B6B6B] mt-0.5">
                    {selectedJob.organizationId?.name ?? 'Partner Company'} · {selectedJob.location} · {fmtSalary(selectedJob.salary)}
                  </p>
                </div>
                <button onClick={() => setSelectedJob(null)} className="p-1.5 hover:bg-[#F5F3EF] rounded-lg cursor-pointer text-[#6B6B6B]">
                  <X size={16} />
                </button>
              </div>

              <div className="p-6 space-y-4 overflow-y-auto flex-1">
                <div>
                  <h3 className="text-xs font-semibold text-[#1C1C1C] uppercase tracking-wide mb-1">Role Description</h3>
                  <p className="text-xs text-[#6B6B6B] leading-relaxed whitespace-pre-line">{selectedJob.description}</p>
                </div>

                {selectedJob.requirements && selectedJob.requirements.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold text-[#1C1C1C] uppercase tracking-wide mb-1">Requirements</h3>
                    <ul className="text-xs text-[#6B6B6B] space-y-1 list-disc list-inside">
                      {selectedJob.requirements.map((r, i) => <li key={i}>{r}</li>)}
                    </ul>
                  </div>
                )}

                {applySuccessAppId ? (
                  <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl p-4 space-y-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#16A34A]">
                      <CheckCircle size={16} />Application Submitted!
                    </div>
                    <p className="text-xs text-[#6B6B6B]">
                      Your application is now in the pipeline. You can track its stage and any assigned assessments on your dashboard.
                    </p>
                    <Link
                      href={`/candidate/applications/${applySuccessAppId}`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:underline"
                    >
                      View Application Status <ArrowRight size={12} />
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-3 pt-2 border-t border-[#E8E4DD]">
                    <div>
                      <label className="block text-xs font-medium text-[#1C1C1C] mb-1.5">Resume (Upload PDF / TXT or paste URL)</label>
                      <div className="flex items-center justify-between gap-2 bg-[#FAF8F5] border border-[#E8E4DD] rounded-lg px-3 py-2 mb-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText size={14} className="text-[#0F766E] flex-shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-[#1C1C1C] truncate">
                              {resumeFilename || (resumeUrl ? 'Resume link attached' : 'No file selected')}
                            </p>
                            {resumeText && (
                              <p className="text-[11px] text-[#16A34A]">
                                {resumeText.length.toLocaleString()} chars extracted
                              </p>
                            )}
                          </div>
                        </div>
                        <label className="inline-flex items-center gap-1 bg-white border border-[#E8E4DD] hover:bg-[#F5F3EF] text-[#1C1C1C] text-xs font-medium px-2.5 py-1.5 rounded-lg cursor-pointer flex-shrink-0">
                          <Upload size={12} />
                          {uploadingFile ? 'Uploading…' : 'Upload PDF'}
                          <input
                            type="file"
                            accept=".pdf,.txt,application/pdf,text/plain"
                            onChange={handleFileUpload}
                            disabled={uploadingFile}
                            className="hidden"
                          />
                        </label>
                      </div>
                      <input
                        value={resumeUrl}
                        onChange={e => setResumeUrl(e.target.value)}
                        placeholder="Or paste resume URL (https://...)"
                        className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Cover Letter / Summary</label>
                      <textarea
                        rows={3}
                        value={coverLetter}
                        onChange={e => setCoverLetter(e.target.value)}
                        placeholder="Briefly highlight your relevant experience and skills..."
                        className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm resize-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Source</label>
                      <select
                        value={source}
                        onChange={e => setSource(e.target.value)}
                        className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm bg-white"
                      >
                        <option value="Direct Apply">Direct Apply</option>
                        <option value="LinkedIn">LinkedIn</option>
                        <option value="Indeed">Indeed</option>
                        <option value="Referral">Referral</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                    {applyError && (
                      <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">{applyError}</p>
                    )}
                  </div>
                )}
              </div>

              <div className="px-6 py-4 border-t border-[#E8E4DD] flex justify-end gap-2">
                <button onClick={() => setSelectedJob(null)} className="px-4 py-2 border border-[#E8E4DD] rounded-lg text-xs font-medium text-[#6B6B6B] cursor-pointer">
                  Close
                </button>
                {!applySuccessAppId && (
                  <button
                    onClick={handleApplySubmit}
                    disabled={applying}
                    className="px-4 py-2 bg-[#0F766E] hover:bg-[#115E59] text-white rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50"
                  >
                    {applying ? 'Submitting…' : 'Submit Application'}
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
