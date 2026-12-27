'use client'

import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import {
  User, Mail, Shield, Calendar, Edit3, Save, X,
  CheckCircle, Briefcase, Clock, Upload, FileText, ExternalLink,
} from 'lucide-react'
import { apiFetch, apiUpload } from '@/lib/api'
import { getUser, saveAuth } from '@/lib/auth'

// ─── Types ─────────────────────────────────────────────────────────────────────

interface ApiUser {
  _id: string
  name: string
  email: string
  role: 'recruiter' | 'candidate' | 'admin'
  authProvider?: 'local' | 'google'
  avatar?: string
  headline?: string
  skills?: string[]
  resumeUrl?: string
  resumeText?: string
  resumeFilename?: string
  bio?: string
  lastLogin?: string
  isActive: boolean
  createdAt: string
  organizationId?: { _id: string; name: string } | null
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(d: string): string {
  return new Date(d).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
}

function fmtRelative(d: string): string {
  const diff = Date.now() - new Date(d).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days < 7) return `${days}d ago`
  return fmtDate(d)
}

function nameInitials(name: string): string {
  return name.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase()
}

function Skeleton({ className }: { className?: string }) {
  return <div className={`bg-[#F0EDE8] animate-pulse rounded ${className ?? ''}`} />
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ProfilePage() {
  const [user, setUser] = useState<ApiUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [editName, setEditName] = useState('')
  const [editHeadline, setEditHeadline] = useState('')
  const [editSkills, setEditSkills] = useState('')
  const [editResumeUrl, setEditResumeUrl] = useState('')
  const [editBio, setEditBio] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [saved, setSaved] = useState(false)
  const [uploadingResume, setUploadingResume] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [showParsedText, setShowParsedText] = useState(false)

  // Password form state
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [pwSaving, setPwSaving] = useState(false)
  const [pwError, setPwError] = useState('')
  const [pwSaved, setPwSaved] = useState(false)

  useEffect(() => {
    apiFetch<{ success: boolean; user: ApiUser }>('/api/auth/me')
      .then(r => {
        setUser(r.user)
        setEditName(r.user.name)
        setEditHeadline(r.user.headline ?? '')
        setEditSkills((r.user.skills ?? []).join(', '))
        setEditResumeUrl(r.user.resumeUrl ?? '')
        setEditBio(r.user.bio ?? '')
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const handleStartEdit = () => {
    if (user) {
      setEditName(user.name)
      setEditHeadline(user.headline ?? '')
      setEditSkills((user.skills ?? []).join(', '))
      setEditResumeUrl(user.resumeUrl ?? '')
      setEditBio(user.bio ?? '')
    }
    setEditing(true)
    setSaveError('')
    setSaved(false)
  }

  const handleCancel = () => {
    setEditing(false)
    setSaveError('')
    if (user) {
      setEditName(user.name)
      setEditHeadline(user.headline ?? '')
      setEditSkills((user.skills ?? []).join(', '))
      setEditResumeUrl(user.resumeUrl ?? '')
      setEditBio(user.bio ?? '')
    }
  }

  const handleResumeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploadingResume(true)
    setUploadError('')
    try {
      const fd = new FormData()
      fd.append('resume', file)
      const res = await apiUpload<{
        success: boolean
        data: { resumeUrl: string; originalName: string; resumeText: string }
      }>('/api/uploads/resume?saveToProfile=true', fd)
      setUser(prev =>
        prev
          ? {
              ...prev,
              resumeUrl: res.data.resumeUrl,
              resumeFilename: res.data.originalName,
              resumeText: res.data.resumeText,
            }
          : prev
      )
      setEditResumeUrl(res.data.resumeUrl)
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Resume upload failed')
    } finally {
      setUploadingResume(false)
    }
  }

  const handleSave = async () => {
    if (!editName.trim() || editName.trim().length < 2) {
      setSaveError('Name must be at least 2 characters')
      return
    }
    setSaving(true)
    setSaveError('')
    try {
      const res = await apiFetch<{ success: boolean; user: ApiUser }>('/api/auth/me', {
        method: 'PUT',
        body: JSON.stringify({
          name: editName.trim(),
          headline: editHeadline.trim(),
          skills: editSkills.split(',').map(s => s.trim()).filter(Boolean),
          resumeUrl: editResumeUrl.trim(),
          bio: editBio.trim(),
        }),
      })
      setUser(res.user)
      setEditing(false)
      setSaved(true)
      const current = getUser()
      if (current) saveAuth(localStorage.getItem('vh_token') ?? '', { ...current, name: res.user.name })
      setTimeout(() => setSaved(false), 3000)
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  const isGoogleOnly = user?.authProvider === 'google'

  const handleChangePassword = async () => {
    setPwError('')
    setPwSaved(false)
    if ((!isGoogleOnly && !currentPassword) || newPassword.length < 8) {
      setPwError(
        isGoogleOnly
          ? 'Enter a new password of at least 8 characters.'
          : 'Enter current password and a new password of at least 8 characters.'
      )
      return
    }
    if (newPassword !== confirmPassword) {
      setPwError('New passwords do not match.')
      return
    }
    setPwSaving(true)
    try {
      await apiFetch('/api/auth/password', {
        method: 'PUT',
        body: JSON.stringify({
          ...(isGoogleOnly ? {} : { currentPassword }),
          newPassword,
        }),
      })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setUser(prev => (prev ? { ...prev, authProvider: 'local' } : prev))
      setPwSaved(true)
      setTimeout(() => setPwSaved(false), 3000)
    } catch (e) {
      setPwError(e instanceof Error ? e.message : 'Failed to update password')
    } finally {
      setPwSaving(false)
    }
  }

  return (
    <div className="bg-[#FAF8F5] min-h-full py-2">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
        <h1 className="text-2xl font-semibold text-[#1C1C1C]">My Profile</h1>
        <p className="text-sm text-[#6B6B6B] mt-1">Manage your account information</p>
      </motion.div>

      <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-6">

        {/* Left: Avatar + quick info */}
        <div className="md:col-span-1 flex flex-col gap-4">
          {/* Avatar card */}
          <div className="bg-white border border-[#E8E4DD] rounded-xl p-6 shadow-sm flex flex-col items-center text-center">
            {loading ? (
              <>
                <Skeleton className="w-20 h-20 rounded-full mx-auto mb-3" />
                <Skeleton className="h-5 w-32 mb-2" />
                <Skeleton className="h-4 w-24" />
              </>
            ) : user ? (
              <>
                <div className="w-20 h-20 rounded-full bg-[#0F766E] flex items-center justify-center text-white text-2xl font-bold mb-3 flex-shrink-0">
                  {nameInitials(user.name)}
                </div>
                <p className="text-base font-semibold text-[#1C1C1C]">{user.name}</p>
                <p className="text-sm text-[#6B6B6B] mt-0.5">{user.email}</p>
                <span className="mt-3 inline-block bg-[#F0FDFA] text-[#0F766E] text-xs font-medium px-3 py-1 rounded-full capitalize">
                  {user.role}
                </span>
              </>
            ) : null}
          </div>

          {/* Account stats */}
          {!loading && user && (
            <div className="bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm space-y-3">
              <h3 className="text-sm font-semibold text-[#1C1C1C]">Account Details</h3>
              <div className="space-y-2.5">
                <div className="flex items-center gap-2.5 text-sm">
                  <Calendar size={14} strokeWidth={1.5} className="text-[#6B6B6B] flex-shrink-0" />
                  <div>
                    <p className="text-xs text-[#6B6B6B]">Member since</p>
                    <p className="font-medium text-[#1C1C1C]">{fmtDate(user.createdAt)}</p>
                  </div>
                </div>
                {user.lastLogin && (
                  <div className="flex items-center gap-2.5 text-sm">
                    <Clock size={14} strokeWidth={1.5} className="text-[#6B6B6B] flex-shrink-0" />
                    <div>
                      <p className="text-xs text-[#6B6B6B]">Last login</p>
                      <p className="font-medium text-[#1C1C1C]">{fmtRelative(user.lastLogin)}</p>
                    </div>
                  </div>
                )}
                <div className="flex items-center gap-2.5 text-sm">
                  <Shield size={14} strokeWidth={1.5} className="text-[#6B6B6B] flex-shrink-0" />
                  <div>
                    <p className="text-xs text-[#6B6B6B]">Account status</p>
                    <p className="font-medium text-[#16A34A]">{user.isActive ? 'Active' : 'Inactive'}</p>
                  </div>
                </div>
                {user.organizationId && (
                  <div className="flex items-center gap-2.5 text-sm">
                    <Briefcase size={14} strokeWidth={1.5} className="text-[#6B6B6B] flex-shrink-0" />
                    <div>
                      <p className="text-xs text-[#6B6B6B]">Organization</p>
                      <p className="font-medium text-[#1C1C1C]">{user.organizationId.name}</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right: Edit form */}
        <div className="md:col-span-2 flex flex-col gap-4">
          <div className="bg-white border border-[#E8E4DD] rounded-xl p-6 shadow-sm">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-base font-semibold text-[#1C1C1C]">Personal Information</h2>
              {!editing && !loading && (
                <button onClick={handleStartEdit}
                  className="flex items-center gap-1.5 text-xs font-medium text-[#0F766E] hover:text-[#115E59] border border-[#E8E4DD] hover:bg-[#F0FDFA] px-3 py-1.5 rounded-lg transition-colors cursor-pointer">
                  <Edit3 size={13} strokeWidth={1.5} />Edit
                </button>
              )}
            </div>

            {loading ? (
              <div className="space-y-4">
                <Skeleton className="h-14 rounded-lg" />
                <Skeleton className="h-14 rounded-lg" />
                <Skeleton className="h-14 rounded-lg" />
              </div>
            ) : user ? (
              <div className="space-y-4">
                {/* Name field */}
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-medium text-[#6B6B6B] uppercase tracking-wide mb-1.5">
                    <User size={12} strokeWidth={1.5} />Full Name
                  </label>
                  {editing ? (
                    <input
                      value={editName}
                      onChange={e => { setEditName(e.target.value); setSaveError('') }}
                      className="w-full bg-white border border-[#0F766E] rounded-lg px-3 py-2.5 text-sm text-[#1C1C1C] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 transition-colors"
                      placeholder="Your full name"
                      autoFocus
                    />
                  ) : (
                    <div className="flex items-center gap-2 bg-[#F5F3EF] rounded-lg px-3 py-2.5">
                      <span className="text-sm text-[#1C1C1C]">{user.name}</span>
                    </div>
                  )}
                </div>

                {/* Email — read only */}
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-medium text-[#6B6B6B] uppercase tracking-wide mb-1.5">
                    <Mail size={12} strokeWidth={1.5} />Email Address
                  </label>
                  <div className="flex items-center gap-2 bg-[#F5F3EF] rounded-lg px-3 py-2.5">
                    <span className="text-sm text-[#1C1C1C] flex-1">{user.email}</span>
                    <span className="text-[10px] text-[#9CA3AF] flex-shrink-0">Cannot be changed</span>
                  </div>
                </div>

                {/* Role — read only */}
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-medium text-[#6B6B6B] uppercase tracking-wide mb-1.5">
                    <Shield size={12} strokeWidth={1.5} />Role
                  </label>
                  <div className="flex items-center gap-2 bg-[#F5F3EF] rounded-lg px-3 py-2.5">
                    <span className="text-sm text-[#1C1C1C] capitalize flex-1">{user.role}</span>
                    <span className="text-[10px] text-[#9CA3AF] flex-shrink-0">Assigned by platform</span>
                  </div>
                </div>

                {/* Headline */}
                <div>
                  <label className="block text-xs font-medium text-[#6B6B6B] uppercase tracking-wide mb-1.5">
                    Professional Headline
                  </label>
                  {editing ? (
                    <input
                      value={editHeadline}
                      onChange={e => setEditHeadline(e.target.value)}
                      className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2.5 text-sm text-[#1C1C1C]"
                      placeholder="e.g. Senior Frontend Engineer · React & TypeScript"
                    />
                  ) : (
                    <div className="bg-[#F5F3EF] rounded-lg px-3 py-2.5 text-sm text-[#1C1C1C]">
                      {user.headline || <span className="text-[#9CA3AF]">Not set</span>}
                    </div>
                  )}
                </div>

                {/* Skills */}
                <div>
                  <label className="block text-xs font-medium text-[#6B6B6B] uppercase tracking-wide mb-1.5">
                    Skills (comma separated)
                  </label>
                  {editing ? (
                    <input
                      value={editSkills}
                      onChange={e => setEditSkills(e.target.value)}
                      className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2.5 text-sm text-[#1C1C1C]"
                      placeholder="React, TypeScript, Node.js"
                    />
                  ) : (
                    <div className="bg-[#F5F3EF] rounded-lg px-3 py-2.5 flex flex-wrap gap-1.5">
                      {user.skills && user.skills.length > 0
                        ? user.skills.map(s => (
                          <span key={s} className="text-xs bg-white border border-[#E8E4DD] text-[#1C1C1C] px-2 py-0.5 rounded-md">{s}</span>
                        ))
                        : <span className="text-sm text-[#9CA3AF]">No skills added</span>}
                    </div>
                  )}
                </div>

                {/* Resume Upload & URL */}
                <div>
                  <label className="block text-xs font-medium text-[#6B6B6B] uppercase tracking-wide mb-1.5">
                    Resume (PDF / TXT) &amp; Link
                  </label>
                  <div className="bg-[#FAF8F5] border border-[#E8E4DD] rounded-xl p-3.5 space-y-2.5 mb-2">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText size={16} className="text-[#0F766E] flex-shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[#1C1C1C] truncate">
                            {user.resumeFilename || (user.resumeUrl ? 'Saved Resume Link' : 'No resume uploaded yet')}
                          </p>
                          {user.resumeText && (
                            <p className="text-[11px] text-[#16A34A]">
                              Parsed {user.resumeText.length.toLocaleString()} characters for AI screening
                            </p>
                          )}
                        </div>
                      </div>
                      <label className="inline-flex items-center gap-1.5 bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-medium px-3 py-1.5 rounded-lg cursor-pointer transition-colors">
                        <Upload size={12} />
                        {uploadingResume ? 'Uploading…' : 'Upload PDF'}
                        <input
                          type="file"
                          accept=".pdf,.txt,application/pdf,text/plain"
                          onChange={handleResumeUpload}
                          disabled={uploadingResume}
                          className="hidden"
                        />
                      </label>
                    </div>

                    {uploadError && (
                      <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-2.5 py-1.5">{uploadError}</p>
                    )}

                    {(user.resumeUrl || user.resumeText) && (
                      <div className="flex items-center gap-3 text-xs pt-1">
                        {user.resumeUrl && (
                          <a href={user.resumeUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#0F766E] hover:underline">
                            <ExternalLink size={11} />View File
                          </a>
                        )}
                        {user.resumeText && (
                          <button type="button" onClick={() => setShowParsedText(p => !p)} className="text-[#6B6B6B] hover:text-[#1C1C1C] cursor-pointer underline">
                            {showParsedText ? 'Hide parsed text' : 'Preview parsed text'}
                          </button>
                        )}
                      </div>
                    )}

                    {showParsedText && user.resumeText && (
                      <pre className="text-[11px] text-[#6B6B6B] bg-white border border-[#E8E4DD] rounded-lg p-3 max-h-40 overflow-y-auto whitespace-pre-wrap font-sans leading-relaxed">
                        {user.resumeText}
                      </pre>
                    )}
                  </div>

                  {editing && (
                    <input
                      value={editResumeUrl}
                      onChange={e => setEditResumeUrl(e.target.value)}
                      className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm text-[#1C1C1C]"
                      placeholder="Or paste external resume / portfolio URL"
                    />
                  )}
                </div>

                {/* Bio */}
                <div>
                  <label className="block text-xs font-medium text-[#6B6B6B] uppercase tracking-wide mb-1.5">
                    Summary / Bio
                  </label>
                  {editing ? (
                    <textarea
                      rows={3}
                      value={editBio}
                      onChange={e => setEditBio(e.target.value)}
                      className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2.5 text-sm text-[#1C1C1C] resize-none"
                      placeholder="Briefly describe your background and target roles..."
                    />
                  ) : (
                    <div className="bg-[#F5F3EF] rounded-lg px-3 py-2.5 text-sm text-[#1C1C1C] whitespace-pre-line">
                      {user.bio || <span className="text-[#9CA3AF]">No summary added</span>}
                    </div>
                  )}
                </div>

                {/* Error */}
                {saveError && (
                  <div className="flex items-center gap-2 bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] px-3 py-2 rounded-lg text-xs">
                    <X size={13} strokeWidth={1.5} className="flex-shrink-0" />{saveError}
                  </div>
                )}

                {/* Edit actions */}
                {editing && (
                  <div className="flex gap-3 pt-1">
                    <button onClick={handleCancel} disabled={saving}
                      className="flex items-center gap-1.5 border border-[#E8E4DD] text-[#6B6B6B] hover:bg-[#F5F3EF] px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer disabled:opacity-40">
                      <X size={14} strokeWidth={1.5} />Cancel
                    </button>
                    <button onClick={handleSave} disabled={saving || editName.trim().length < 2}
                      className="flex items-center gap-1.5 bg-[#0F766E] hover:bg-[#115E59] text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer disabled:opacity-40">
                      {saving ? (
                        <><div className="w-3.5 h-3.5 rounded-full border-2 border-white/30 border-t-white animate-spin" />Saving…</>
                      ) : (
                        <><Save size={14} strokeWidth={1.5} />Save Changes</>
                      )}
                    </button>
                  </div>
                )}

                {/* Success toast */}
                {saved && !editing && (
                  <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
                    className="flex items-center gap-2 bg-[#F0FDF4] border border-[#BBF7D0] text-[#16A34A] px-3 py-2 rounded-lg text-xs">
                    <CheckCircle size={13} strokeWidth={1.5} className="flex-shrink-0" />Profile updated successfully
                  </motion.div>
                )}
              </div>
            ) : (
              <div className="text-center py-8">
                <p className="text-sm text-[#9CA3AF]">Failed to load profile. Please refresh.</p>
              </div>
            )}
          </div>

          {/* Password section */}
          <div className="bg-white border border-[#E8E4DD] rounded-xl p-6 shadow-sm">
            <h2 className="text-base font-semibold text-[#1C1C1C] mb-1">Password &amp; Security</h2>
            <p className="text-sm text-[#6B6B6B] mb-4">
              {isGoogleOnly
                ? 'Signed in with Google — set a local password if you also want to sign in with email'
                : 'Keep your account secure with a strong password'}
            </p>
            <div className="space-y-3">
              {!isGoogleOnly && (
                <div>
                  <label className="block text-xs font-medium text-[#6B6B6B] uppercase tracking-wide mb-1.5">Current Password</label>
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={e => setCurrentPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2.5 text-sm text-[#1C1C1C]"
                  />
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6B6B6B] uppercase tracking-wide mb-1.5">New Password</label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    placeholder="Min. 8 characters"
                    className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2.5 text-sm text-[#1C1C1C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6B6B6B] uppercase tracking-wide mb-1.5">Confirm Password</label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2.5 text-sm text-[#1C1C1C]"
                  />
                </div>
              </div>
              {pwError && (
                <div className="flex items-center gap-2 bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] px-3 py-2 rounded-lg text-xs">
                  <X size={13} strokeWidth={1.5} />{pwError}
                </div>
              )}
              {pwSaved && (
                <div className="flex items-center gap-2 bg-[#F0FDF4] border border-[#BBF7D0] text-[#16A34A] px-3 py-2 rounded-lg text-xs">
                  <CheckCircle size={13} strokeWidth={1.5} />Password updated successfully
                </div>
              )}
              <button
                onClick={handleChangePassword}
                disabled={pwSaving || (!isGoogleOnly && !currentPassword) || newPassword.length < 8}
                className="bg-[#0F766E] hover:bg-[#115E59] text-white px-4 py-2 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {pwSaving ? 'Updating…' : isGoogleOnly ? 'Set Password' : 'Update Password'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
